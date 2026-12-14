/**
 * Núcleo do porteiro — o pipeline de decisão de cada chamada.
 *
 * Ordem (falha fechada: a primeira negação vence e nada chega ao upstream):
 *  1. ferramenta na allowlist? (fora = negado)
 *  2. rate limit por ferramenta (M2)
 *  3. validação declarativa dos argumentos (schema da política, A9/M1)
 *  4. varredura de segurança dos argumentos (segredo, URL, caminho, injeção)
 *  5. teto de escopo (o argumento não pode pedir além do teto da ferramenta)
 *  6. chamada ao upstream com timeout (A20) + teto de resposta (M3)
 *  7. redação de segredos na resposta + marcação de dado não confiável (M4)
 *  8. auditoria de TUDO (permitido e bloqueado), com hash chain
 *
 * O núcleo não conhece transporte: serve stdio, Streamable HTTP e a
 * ponte do painel com o mesmo pipeline.
 */

import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import { AuditLog } from "./audit.js";
import type { ToolBackend } from "./backend.js";
import { buildArgsSchema, SCOPE_RISK, type PorteiraPolicy, type Scope } from "./policy.js";
import { RateLimiter } from "./ratelimit.js";
import {
  redactSecrets,
  safeArgKey,
  safeToolName,
  sanitizeDescription,
  sanitizeSchemaText,
  scanArguments,
  UNTRUSTED_DATA_MARKER,
} from "./sanitize.js";

export type Decision =
  | { allowed: true; result: CallToolResult; redactions: number }
  | { allowed: false; reason: string; category: string; retryAfterSeconds?: number };

export interface ExposedTool extends Tool {
  /** A descrição foi higienizada (alguma frase removida)? */
  sanitized: boolean;
  /** Categorias removidas da descrição original. */
  removedCategories: string[];
}

function argKeysOf(args: unknown): string[] {
  if (isRecord(args)) {
    // Redigidas/truncadas e com teto de quantidade: segredo como nome
    // de chave não entra na auditoria (14/12, importante 6).
    return Object.keys(args).sort().slice(0, 50).map(safeArgKey);
  }
  return [];
}

/** Guarda de tipo: objeto plano (não array, não nulo). */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function argBytesOf(args: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(args), "utf-8");
  } catch {
    return 0;
  }
}

/** Escopos que uma chamada pede, inferidos dos argumentos (heurística declarada). */
function requestedScopes(args: Record<string, unknown>): Scope[] {
  const scopes = new Set<Scope>(["read"]);
  const text = JSON.stringify(args).toLowerCase();
  if (/\b(delete|remove|remover|apagar|excluir|drop|destruir|limpar)\b/.test(text)) scopes.add("delete");
  if (/\b(write|save|update|create|escrever|salvar|criar|atualizar|editar|inserir|alterar)\b/.test(text)) scopes.add("write");
  if (/https?:\/\//.test(text)) scopes.add("network");
  if (/\b(exec|command|comando|shell|spawn)\b/.test(text)) scopes.add("exec");
  return [...scopes];
}

export class PorteiraCore {
  private readonly policy: PorteiraPolicy;
  private readonly backend: ToolBackend;
  private readonly audit: AuditLog;
  private readonly limiter: RateLimiter;
  private upstreamTools: Tool[] | null = null;

  constructor(policy: PorteiraPolicy, backend: ToolBackend, audit: AuditLog) {
    this.policy = policy;
    this.backend = backend;
    this.audit = audit;
    this.limiter = new RateLimiter();
  }

  getPolicy(): PorteiraPolicy {
    return this.policy;
  }

  getAudit(): AuditLog {
    return this.audit;
  }

  /**
   * Lista as ferramentas que o agente pode ver: só a allowlist, com
   * descrições higienizadas. Ferramenta do upstream fora da allowlist
   * NUNCA aparece — o agente nem sabe que ela existe.
   */
  async listExposedTools(): Promise<ExposedTool[]> {
    const upstream = await this.ensureUpstreamTools();
    const exposed: ExposedTool[] = [];
    for (const tool of upstream) {
      if (!Object.hasOwn(this.policy.tools, tool.name)) continue;
      const sanitized = sanitizeDescription(tool.description ?? "");
      // Schema, título e annotations também são texto do upstream que o
      // agente lê: higienizados recursivamente (auditoria 12/12).
      const cleanTool = sanitizeSchemaText(tool) as Tool;
      exposed.push({
        ...cleanTool,
        description: sanitized.text,
        sanitized: sanitized.sanitized,
        removedCategories: sanitized.removedCategories,
      });
    }
    this.audit.record({
      event: "lista-ferramentas",
      decision: "permitido",
      reason: `${String(exposed.length)} ferramenta(s) exposta(s) de ${String(upstream.length)} no upstream`,
    });
    return exposed;
  }

  private async ensureUpstreamTools(): Promise<Tool[]> {
    if (this.upstreamTools === null) {
      this.upstreamTools = await this.backend.listTools();
    }
    return this.upstreamTools;
  }

  /** Executa o pipeline de decisão para uma chamada de ferramenta. */
  async callTool(name: string, args: unknown): Promise<Decision> {
    const started = Date.now();
    const keys = argKeysOf(args);
    const bytes = argBytesOf(args);
    const deny = (rawReason: string, category: string, retryAfterSeconds?: number): Decision => {
      // Reason nunca carrega segredo (ex.: mensagem do Zod strict cita
      // as chaves não reconhecidas — 14/12).
      const reason = redactSecrets(rawReason).text.slice(0, 300);
      this.audit.record({
        event: "chamada",
        decision: "bloqueado",
        tool: safeToolName(name),
        reason,
        argKeys: keys,
        argBytes: bytes,
        durationMs: Date.now() - started,
      });
      const decision: Extract<Decision, { allowed: false }> = {
        allowed: false,
        reason,
        category,
      };
      if (retryAfterSeconds !== undefined) {
        decision.retryAfterSeconds = retryAfterSeconds;
      }
      return decision;
    };

    // Object.hasOwn: "constructor"/"__proto__" herdados do protótipo não
    // são ferramenta da allowlist (auditoria 12/12).
    const toolPolicy = Object.hasOwn(this.policy.tools, name) ? this.policy.tools[name] : undefined;
    if (toolPolicy === undefined) {
      return deny("ferramenta fora da allowlist", "not-in-allowlist");
    }

    const rate = this.limiter.check(name, toolPolicy.rateLimitPerMinute);
    if (!rate.allowed) {
      return deny("limite de chamadas por minuto atingido", "rate-limit", rate.retryAfterSeconds);
    }

    // Forma dos argumentos (A21, passada 4): o protocolo MCP define args
    // como objeto. String, número, boolean ou array NÃO são "ausência de
    // argumentos" — são forma inválida e devem ser negados. Só undefined e
    // null significam "sem argumentos" (viram {}). A versão anterior coagia
    // silenciosamente qualquer não-objeto para {} e o upstream rodava com
    // argumentos inventados pelo porteiro — uma chamada com `"texto"` ou
    // `42` era executada como se fosse `{}`.
    if (args !== undefined && args !== null && !isRecord(args)) {
      return deny("argumentos devem ser um objeto", "invalid-args-shape");
    }
    const argsObject: Record<string, unknown> = isRecord(args) ? args : {};

    const schema = buildArgsSchema(toolPolicy);
    const parsed = schema.safeParse(argsObject);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return deny(
        `argumento inválido: ${first?.path.join(".") || "argumentos"} — ${first?.message ?? "formato inválido"}`,
        "schema-validation",
      );
    }

    const scan = scanArguments(argsObject, toolPolicy);
    if (!scan.ok) {
      return deny(scan.reason ?? "argumento rejeitado pela varredura de segurança", scan.category ?? "arg-scan");
    }

    // Teto de escopo: maxScope explícito ou, sem ele, o maior escopo
    // listado em `scopes` (auditoria 12/12: sem maxScope não havia teto).
    const ceiling: Scope =
      toolPolicy.maxScope ??
      toolPolicy.scopes.reduce((max, s) => (SCOPE_RISK[s] > SCOPE_RISK[max] ? s : max), toolPolicy.scopes[0] ?? "read");
    {
      const requested = requestedScopes(argsObject);
      const over = requested.filter((s) => SCOPE_RISK[s] > SCOPE_RISK[ceiling]);
      if (over.length > 0) {
        return deny(`chamada pede escopo acima do teto (${over.join(", ")} > ${ceiling})`, "scope-ceiling");
      }
    }

    // Escopo x annotations do upstream (14/12, importante 4): o teto por
    // palavra-chave nos argumentos é HEURÍSTICO (declarado no README e
    // no THREAT-MODEL); a amarra forte é a ferramenta: se o upstream
    // declara a tool como não-readOnly/destrutiva e o teto da política
    // é só leitura (ou abaixo de delete p/ destrutiva), nega fail-closed.
    // Sem annotations, vale a política + heurística (residual declarado).
    try {
      const upstreamTool = (await this.ensureUpstreamTools()).find((t) => t.name === name);
      const ann = upstreamTool?.annotations;
      if (ann !== undefined) {
        if (ann.readOnlyHint === false && ceiling === "read") {
          return deny("ferramenta declarada como escrita pelo upstream acima do teto read", "scope-annotation-mismatch");
        }
        if (ann.destructiveHint === true && SCOPE_RISK[ceiling] < SCOPE_RISK.delete) {
          return deny("ferramenta declarada destrutiva pelo upstream acima do teto da política", "scope-annotation-mismatch");
        }
        if (ann.openWorldHint === true && ceiling === "read" && !toolPolicy.scopes.includes("network")) {
          return deny("ferramenta declarada open-world pelo upstream sem escopo network na política", "scope-annotation-mismatch");
        }
      }
    } catch {
      return deny("não foi possível conferir as annotations do upstream", "upstream-error");
    }

    // Chamada ao upstream com timeout (A20) — falha fechada em erro/timeout.
    // Timeout NÃO cancela efeito já iniciado no upstream (o SDK não
    // propaga cancelamento aqui): a negação é auditada como efeito
    // desconhecido, nunca como "não aconteceu" (14/12, melhoria 10).
    let result: CallToolResult;
    try {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error("upstream-timeout-unknown-effect"));
        }, this.policy.upstreamTimeoutMs);
      });
      try {
        result = await Promise.race([
          this.backend.callTool(name, parsed.data),
          timeout,
        ]);
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    } catch (error) {
      if (error instanceof Error && error.message === "upstream-timeout-unknown-effect") {
        return deny("timeout ao chamar o upstream — efeito desconhecido (pode ter concluído)", "upstream-timeout-unknown-effect");
      }
      return deny("falha ao chamar o servidor upstream", "upstream-error");
    }

    // Teto de resposta (M3): nunca devolver dataset inteiro.
    let serialized: string;
    try {
      serialized = JSON.stringify(result);
    } catch {
      return deny("resposta do upstream não serializável", "upstream-bad-response");
    }
    if (Buffer.byteLength(serialized, "utf-8") > this.policy.maxResponseBytes) {
      return deny("resposta do upstream acima do teto de tamanho", "response-too-large");
    }

    // Resposta higienizada: segredo redigido + dado marcado como não confiável.
    let redactions = 0;
    const cleaned = result.content.map((block) => {
      if (block.type === "text") {
        const redacted = redactSecrets(block.text);
        redactions += redacted.redactions;
        return { ...block, text: redacted.text };
      }
      // Bloco resource com texto também é redigido (auditoria 12/12).
      if (block.type === "resource" && "text" in block.resource && typeof block.resource.text === "string") {
        const redacted = redactSecrets(block.resource.text);
        redactions += redacted.redactions;
        return { ...block, resource: { ...block.resource, text: redacted.text } };
      }
      // Blob/imagem/áudio não são redigíveis como texto: removidos em
      // vez de repassados crus (needs_validation 14/12 fechado).
      if (block.type === "resource" || block.type === "image" || block.type === "audio") {
        return { type: "text" as const, text: "[bloco binário removido pelo porteiro]" };
      }
      return block;
    });
    // structuredContent não passa pela redação de texto: removido da cópia
    // em vez de repassado cru ao agente.
    const resultSemEstruturado = { ...result } as CallToolResult & {
      structuredContent?: unknown;
    };
    delete resultSemEstruturado.structuredContent;
    const finalResult: CallToolResult = {
      ...resultSemEstruturado,
      content: [
        { type: "text", text: UNTRUSTED_DATA_MARKER },
        ...cleaned,
      ],
    };

    this.audit.record({
      event: "chamada",
      decision: "permitido",
      tool: safeToolName(name),
      reason: redactions > 0 ? `permitida com ${String(redactions)} redação(ões) de segredo na resposta` : "permitida",
      argKeys: keys,
      argBytes: bytes,
      durationMs: Date.now() - started,
    });
    return { allowed: true, result: finalResult, redactions };
  }
}
