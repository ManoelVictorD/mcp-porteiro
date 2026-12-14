/**
 * Política do porteiro — o contrato que decide o que o agente pode fazer.
 *
 * A política é dado, não código: vive num arquivo JSON versionado
 * (`examples/porteiro.policy.json` é o exemplo comentado) e é validada
 * ANTES de o proxy aceitar a primeira chamada. Política inválida ou
 * ausente = o proxy não sobe (falha fechada, A10/A30 da baseline: erro
 * em check de autorização resulta em negação, nunca em liberação).
 *
 * Princípios:
 * - defaultDeny: ferramenta fora da allowlist é negada, sem exceção.
 * - Teto de escopos: cada ferramenta tem os escopos máximos que pode
 *   exercer; um argumento que peça além do teto é negado.
 * - Validação declarativa de argumentos: tipo, obrigatoriedade, tamanho
 *   máximo, padrão (regex) e valores permitidos — construída como schema
 *   Zod em tempo de execução (ver `buildArgsSchema`).
 */

import { readFileSync } from "node:fs";
import { z } from "zod";

/** Escopos que uma ferramenta pode exercer. Ordem = nível de risco. */
export const SCOPES = ["read", "write", "delete", "network", "exec"] as const;
export type Scope = (typeof SCOPES)[number];

/** Nível de risco de cada escopo (para o painel e para o teto). */
export const SCOPE_RISK: Record<Scope, number> = {
  read: 1,
  write: 2,
  delete: 3,
  network: 3,
  exec: 4,
};

/** Regra declarativa de validação de UM argumento. */
export const argRuleSchema = z
  .object({
    type: z.enum(["string", "number", "boolean", "array", "object"]),
    required: z.boolean().default(false),
    maxLength: z.number().int().positive().max(100_000).optional(),
    pattern: z.string().max(500).optional(),
    enum: z.array(z.string()).max(200).optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  })
  .strict();

export type ArgRule = z.infer<typeof argRuleSchema>;

/** Política de UMA ferramenta da allowlist. */
export const toolPolicySchema = z
  .object({
    scopes: z.array(z.enum(SCOPES)).min(1).max(SCOPES.length),
    /** Teto de escopo global da ferramenta (o maior escopo permitido). */
    maxScope: z.enum(SCOPES).optional(),
    /** Limite de bytes do objeto de argumentos serializado. */
    maxArgsBytes: z.number().int().positive().max(1_048_576).default(65_536),
    /** Chamadas por minuto (M2). Padrão 120. */
    rateLimitPerMinute: z.number().int().positive().max(10_000).default(120),
    /** Caminhos permitidos (prefixos absolutos) para argumentos de caminho. */
    allowedPaths: z.array(z.string().min(1)).max(50).default([]),
    /** Hosts permitidos para argumentos de URL. Lista vazia = nenhuma URL. */
    allowedHosts: z.array(z.string().min(1)).max(50).default([]),
    /** Regras de validação por argumento. */
    args: z.record(z.string(), argRuleSchema).default({}),
    /** Descrição humana do porquê esta ferramenta está liberada. */
    reason: z.string().max(500).default(""),
  })
  .strict();

export type ToolPolicy = z.infer<typeof toolPolicySchema>;

/** Política completa do porteiro. */
export const policySchema = z
  .object({
    version: z.literal(1),
    /** Nome do servidor upstream que esta política protege. */
    upstream: z.string().min(1).max(200),
    /** Negar tudo que não está na allowlist (sempre true; false é rejeitado). */
    defaultDeny: z.literal(true),
    /** Teto global de bytes de resposta do upstream (M3). Padrão 1 MB. */
    maxResponseBytes: z.number().int().positive().max(10_485_760).default(1_048_576),
    /** Timeout por chamada ao upstream, em ms. Padrão 30 s (A20). */
    upstreamTimeoutMs: z.number().int().positive().max(120_000).default(30_000),
    /** Allowlist: só estas ferramentas chegam ao agente. */
    tools: z.record(z.string(), toolPolicySchema),
  })
  .strict();

export type PorteiraPolicy = z.infer<typeof policySchema>;

/** Erro de política inválida — mensagem genérica, sem vazar o conteúdo (A8). */
export class PolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PolicyError";
  }
}

/**
 * Valida um objeto desconhecido como política. Falha fechada: qualquer
 * erro de validação lança PolicyError e o processo não sobe.
 */
export function parsePolicy(data: unknown): PorteiraPolicy {
  const result = policySchema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new PolicyError(
      `Política inválida: ${first?.path.join(".") ?? "política"} — ${first?.message ?? "formato inválido"}`,
    );
  }
  // allowedPaths precisa ser absoluto e pattern precisa compilar sem
  // heurística de ReDoS — validado na carga, não na chamada (14/12).
  for (const [name, tool] of Object.entries(result.data.tools)) {
    for (const base of tool.allowedPaths) {
      if (!base.startsWith("/") && !/^[A-Za-z]:[\\/]/.test(base)) {
        throw new PolicyError(
          `Política inválida: allowedPaths de "${name}" precisa ser caminho absoluto.`,
        );
      }
    }
    for (const [argName, rule] of Object.entries(tool.args)) {
      if (rule.pattern !== undefined) {
        try {
          new RegExp(rule.pattern);
        } catch {
          throw new PolicyError(
            `Política inválida: pattern de "${name}.${argName}" não compila.`,
          );
        }
        if (/\([^)]*[+*][^)]*\)[+*]|\\[1-9]/.test(rule.pattern)) {
          throw new PolicyError(
            `Política inválida: pattern de "${name}.${argName}" tem quantificador aninhado ou backreference (risco de ReDoS).`,
          );
        }
      }
    }
  }
  // Coerência: maxScope nunca pode ser menor que um escopo listado.
  for (const [name, tool] of Object.entries(result.data.tools)) {
    const ceiling = tool.maxScope;
    if (ceiling !== undefined) {
      const over = tool.scopes.filter(
        (scope) => SCOPE_RISK[scope] > SCOPE_RISK[ceiling],
      );
      if (over.length > 0) {
        throw new PolicyError(
          `Política inválida: ferramenta "${name}" lista escopo acima do teto (${over.join(", ")} > ${ceiling}).`,
        );
      }
    }
  }
  return result.data;
}

/** Carrega e valida a política de um arquivo JSON. */
export function loadPolicyFile(path: string): PorteiraPolicy {
  let raw: string;
  try {
    raw = readFileSync(path, "utf-8");
  } catch {
    throw new PolicyError(`Não foi possível ler o arquivo de política: ${path}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new PolicyError("Arquivo de política não é JSON válido.");
  }
  return parsePolicy(parsed);
}

/**
 * Constrói o schema Zod dos argumentos de uma ferramenta a partir das
 * regras declarativas da política. Campos não declarados são NEGADOS
 * (.strict(), auditoria 14/12): `confirm:true`/`recursive:true` que a
 * política nunca declarou não chegam ao upstream. Declare na política
 * todo argumento que a ferramenta pode receber.
 */
export function buildArgsSchema(tool: ToolPolicy): z.ZodType<Record<string, unknown>> {
  const shape: Record<string, z.ZodType> = {};
  for (const [name, rule] of Object.entries(tool.args)) {
    let field: z.ZodType;
    switch (rule.type) {
      case "string": {
        let s = z.string();
        if (rule.maxLength !== undefined) s = s.max(rule.maxLength);
        if (rule.pattern !== undefined) s = s.regex(new RegExp(rule.pattern));
        if (rule.enum !== undefined) s = s.refine((v) => (rule.enum ?? []).includes(v), {
          error: "valor fora da lista permitida",
        });
        field = s;
        break;
      }
      case "number": {
        let n = z.number();
        if (rule.min !== undefined) n = n.min(rule.min);
        if (rule.max !== undefined) n = n.max(rule.max);
        field = n;
        break;
      }
      case "boolean":
        field = z.boolean();
        break;
      case "array":
        field = z.array(z.unknown());
        break;
      case "object":
        field = z.record(z.string(), z.unknown());
        break;
    }
    shape[name] = rule.required ? field : field.optional();
  }
  return z.object(shape).strict();
}

/** Política de exemplo embutida (usada pelos testes e pelo `--init`). */
export function examplePolicy(): PorteiraPolicy {
  return parsePolicy({
    version: 1,
    upstream: "servidor-inseguro (exemplo)",
    defaultDeny: true,
    maxResponseBytes: 1_048_576,
    upstreamTimeoutMs: 30_000,
    tools: {
      ler_arquivo: {
        scopes: ["read"],
        maxScope: "read",
        maxArgsBytes: 4096,
        rateLimitPerMinute: 120,
        allowedPaths: ["/tmp/mcp-porteiro-demo/"],
        allowedHosts: [],
        args: {
          caminho: { type: "string", required: true, maxLength: 500 },
        },
        reason: "Leitura restrita à pasta de demonstração.",
      },
    },
  });
}
