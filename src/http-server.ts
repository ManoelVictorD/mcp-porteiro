#!/usr/bin/env node
/**
 * Transporte Streamable HTTP + painel web (`/`) + ponte de demonstração (`/api/*`).
 *
 * ATENÇÃO — uso local ou rede confiável apenas. Sem auth, qualquer um que
 * alcance a porta pode chamar as ferramentas da allowlist (que são, por
 * desenho, só as liberadas na política). Por isso o servidor escuta em
 * 127.0.0.1 por padrão; para ouvir em outra interface, defina HOST
 * explicitamente. Auth é uma evolução documentada (ver docs/architecture.md).
 *
 * Controles deste servidor (baseline, seção MCP):
 * - M5: CORS restrito — só origem local (localhost/127.0.0.1) ou ausência
 *   de Origin (curl, mesmo host); outra origem → 403.
 * - A7: security headers em TODA resposta (CSP restritiva via header,
 *   HSTS, X-Content-Type-Options, Referrer-Policy, frame-ancestors 'none',
 *   Permissions-Policy). O painel usa CSS/JS em arquivos separados, nunca
 *   inline — por isso o CSP não precisa de `unsafe-inline`.
 * - M2: rate limiting por IP (120/min) com 429 + Retry-After.
 * - A20: timeout de 30 s e limite de payload de 1 MB (413 acima disso).
 * - A8: erro sem vazar informação — respostas de erro são genéricas.
 *
 * A ponte `/api/call` existe só para o painel: ela chama o MESMO núcleo
 * do proxy (mesma allowlist, mesma validação, mesma auditoria). Não é
 * uma API pública — é local, e o caminho canônico continua sendo o
 * protocolo MCP em `/mcp`.
 */

import { createServer as createHttpServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { AuditLog, computeMetrics } from "./audit.js";
import { SdkBackend, type UpstreamTarget } from "./backend.js";
import { PorteiraCore } from "./core.js";
import { loadPolicyFile } from "./policy.js";
import { createProxyServer } from "./proxy-server.js";
import { parseUpstreamCommand, parseUpstreamUrl } from "./command.js";
import { SERVER_NAME, VERSION } from "./version.js";

const PORT = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65_535) {
  console.error("[mcp-porteiro] PORT inválida: informe um inteiro entre 1 e 65535.");
  process.exit(1);
}
// Token local opcional p/ /api/* (14/12): se PORTEIRO_TOKEN estiver
// definido, /api/* exige Authorization: Bearer <token> ou o header
// x-porteiro-token. Sem token, /api/policy não expõe caminhos absolutos.
const API_TOKEN = process.env.PORTEIRO_TOKEN ?? "";
const HOST = process.env.HOST ?? "127.0.0.1";
const MAX_BODY_BYTES = 1 * 1024 * 1024;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 120;
const REQUEST_TIMEOUT_MS = 30_000;

const POLICY_PATH = process.env.PORTEIRO_POLICY ?? "examples/porteiro.policy.json";
const AUDIT_FILE = process.env.PORTEIRO_AUDIT_FILE ?? undefined;
const UPSTREAM_COMMAND = process.env.PORTEIRO_UPSTREAM ?? "node examples/servidor-inseguro.mjs";
const UPSTREAM_URL = process.env.PORTEIRO_UPSTREAM_URL ?? undefined;

const PUBLIC_DIR = new URL("./public/", import.meta.url);

const STATIC_FILES: Record<string, { file: string; contentType: string }> = {
  "/": { file: "index.html", contentType: "text/html; charset=utf-8" },
  "/styles.css": { file: "styles.css", contentType: "text/css" },
  "/elevacao-a11y.css": { file: "elevacao-a11y.css", contentType: "text/css" },
  "/app.js": { file: "app.js", contentType: "text/javascript" },
  "/favicon.svg": { file: "favicon.svg", contentType: "image/svg+xml" },
};

const ipHits = new Map<string, number[]>();

function securityHeaders(res: ServerResponse): void {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  );
  res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()",
  );
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  securityHeaders(res);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function sendError(res: ServerResponse, status: number): void {
  sendJson(res, status, { error: "requisição inválida" });
}

function originAllowed(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  try {
    const url = new URL(origin);
    if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1" && url.hostname !== "[::1]" && url.hostname !== "::1") return false;
    // Só a porta do PRÓPRIO servidor (14/12): outra app local não chama.
    const effectivePort = url.port === "" ? (url.protocol === "https:" ? 443 : 80) : Number(url.port);
    return effectivePort === PORT;
  } catch {
    return false;
  }
}

/** Host precisa ser loopback ou o HOST configurado (anti DNS-rebinding). */
function hostAllowed(req: IncomingMessage): boolean {
  const hostHeader = req.headers.host;
  if (hostHeader === undefined) return false;
  const host = hostHeader.startsWith("[")
    ? hostHeader.slice(0, hostHeader.indexOf("]") + 1)
    : (hostHeader.split(":")[0] ?? "");
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1") return true;
  return HOST !== "0.0.0.0" && HOST !== "::" && host === HOST;
}

function apiAuthorized(req: IncomingMessage): boolean {
  if (API_TOKEN === "") return true;
  const auth = req.headers.authorization ?? "";
  const headerToken = req.headers["x-porteiro-token"];
  // Comparação em tempo constante (auditoria 15/12/2026).
  const igual = (a: string, b: string): boolean => {
    const ba = Buffer.from(a); const bb = Buffer.from(b);
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  };
  return igual(auth, `Bearer ${API_TOKEN}`) ||
    (typeof headerToken === "string" && igual(headerToken, API_TOKEN));
}

function rateLimited(ip: string): number | null {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const history = (ipHits.get(ip) ?? []).filter((t) => t > cutoff);
  if (history.length === 0) {
    // Poda (passada 4): IPs sem requisição recente não ficam no mapa —
    // sem isso o mapa cresce com cada IP distinto que já bateu aqui.
    ipHits.delete(ip);
  }
  if (history.length >= RATE_LIMIT_MAX) {
    const oldest = history[0] ?? now;
    ipHits.set(ip, history);
    return Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000));
  }
  history.push(now);
  ipHits.set(ip, history);
  // Teto de segurança: o mapa nunca passa de 1000 IPs distintos (o
  // servidor é localhost por desenho; 1000 já é folga enorme).
  while (ipHits.size > 1000) {
    const first = ipHits.keys().next().value;
    if (first === undefined) break;
    ipHits.delete(first);
  }
  return null;
}

async function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    const fail = (error: Error): void => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        // Pausa o consumo (passada 4): sem isso o servidor fica drenando
        // um upload gigante até o fim só para descartá-lo. O timeout de
        // 30 s e o 413 do handler encerram a conexão; pausar aplica
        // backpressure ao remetente em vez de gastar CPU e banda.
        req.pause();
        fail(new Error("payload-too-large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks).toString("utf-8"));
      }
    });
    req.on("error", fail);
  });
}

function upstreamTarget(): UpstreamTarget {
  if (UPSTREAM_URL !== undefined && UPSTREAM_URL !== "") {
    return parseUpstreamUrl(UPSTREAM_URL);
  }
  return parseUpstreamCommand(UPSTREAM_COMMAND);
}

async function main(): Promise<void> {
  const policy = loadPolicyFile(POLICY_PATH);
  const audit = new AuditLog(AUDIT_FILE);
  audit.record({
    event: "politica-carregada",
    decision: "permitido",
    reason: `política carregada: ${String(Object.keys(policy.tools).length)} ferramenta(s) na allowlist`,
  });
  const backend = new SdkBackend(upstreamTarget());
  try {
    await backend.connect();
  } catch {
    console.error("[mcp-porteiro] não foi possível conectar ao upstream; o painel sobe sem ferramentas.");
  }
  const core = new PorteiraCore(policy, backend, audit);

  const server = createHttpServer((req, res) => {
    void handle(req, res).catch(() => {
      if (!res.writableEnded) sendError(res, 500);
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const rid = req.headers["x-request-id"]; // ESP-20 request-id
    res.setHeader("x-request-id", typeof rid === "string" && /^[A-Za-z0-9-]{1,64}$/.test(rid) ? rid : Math.random().toString(36).slice(2, 10));
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);
    const path = url.pathname;
    const ip = req.socket.remoteAddress ?? "desconhecido";

    if (!hostAllowed(req)) {
      sendJson(res, 403, { error: "host não permitido" });
      return;
    }
    if (!originAllowed(req)) {
      sendJson(res, 403, { error: "origem não permitida" });
      return;
    }
    if (path.startsWith("/api/") && !apiAuthorized(req)) {
      sendJson(res, 401, { error: "não autorizado" });
      return;
    }
    const retryAfter = rateLimited(ip);
    if (retryAfter !== null) {
      securityHeaders(res);
      res.writeHead(429, { "Content-Type": "application/json; charset=utf-8", "Retry-After": String(retryAfter) });
      res.end(JSON.stringify({ error: "muitas requisições" }));
      return;
    }
    res.setTimeout(REQUEST_TIMEOUT_MS);

    if (path === "/mcp") {
      // Modo stateless (sem sessão): o SDK documenta `sessionIdGenerator:
      // undefined` para isso, mas o tipo não aceita `undefined` explícito
      // com exactOptionalPropertyTypes — o cast preserva o runtime.
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined as unknown as () => string,
      });
      const proxy = createProxyServer(core);
      await proxy.connect(transport);
      // Teto de payload também no /mcp (auditoria 12/12): lê com limite
      // de 1 MB e entrega o corpo já parseado ao transporte.
      if (req.method === "POST") {
        let parsedBody: unknown;
        try {
          const raw = await readBody(req);
          parsedBody = raw.length > 0 ? (JSON.parse(raw) as unknown) : undefined;
        } catch {
          sendJson(res, 413, { error: "payload acima do teto ou JSON inválido" });
          return;
        }
        await transport.handleRequest(req, res, parsedBody);
      } else {
        await transport.handleRequest(req, res, undefined);
      }
      return;
    }

    if (path === "/health") {
      sendJson(res, 200, { status: "ok", name: SERVER_NAME, version: VERSION });
      return;
    }

    if (path === "/api/policy" && req.method === "GET") {
      sendJson(res, 200, {
        upstream: policy.upstream,
        defaultDeny: policy.defaultDeny,
        maxResponseBytes: policy.maxResponseBytes,
        upstreamTimeoutMs: policy.upstreamTimeoutMs,
        tools: Object.fromEntries(
          Object.entries(policy.tools).map(([name, tool]) => [
            name,
            {
              scopes: tool.scopes,
              maxScope: tool.maxScope ?? null,
              maxArgsBytes: tool.maxArgsBytes,
              rateLimitPerMinute: tool.rateLimitPerMinute,
              // Sem token configurado, não expõe caminho absoluto nem
              // host liberado: só a contagem (14/12, importante 5).
              allowedPaths: API_TOKEN === "" ? tool.allowedPaths.map(() => "[pasta liberada]") : tool.allowedPaths,
              allowedHosts: API_TOKEN === "" ? tool.allowedHosts.map(() => "[host liberado]") : tool.allowedHosts,
              args: tool.args,
              reason: tool.reason,
            },
          ]),
        ),
      });
      return;
    }

    if (path === "/api/tools" && req.method === "GET") {
      try {
        const tools = await core.listExposedTools();
        sendJson(res, 200, {
          tools: tools.map((t) => ({
            name: t.name,
            description: t.description,
            sanitized: t.sanitized,
            removedCategories: t.removedCategories,
          })),
        });
      } catch {
        sendError(res, 502);
      }
      return;
    }

    if (path === "/api/audit" && req.method === "GET") {
      const rawLimit = Number(url.searchParams.get("limit") ?? 100);
      const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.floor(rawLimit))) : 100;
      sendJson(res, 200, { entries: audit.last(limit), chain: audit.verify() });
      return;
    }

    if (path === "/api/metrics" && req.method === "GET") {
      sendJson(res, 200, computeMetrics(audit.all()));
      return;
    }

    if (path === "/api/call" && req.method === "POST") {
      let raw: string;
      try {
        raw = await readBody(req);
      } catch {
        sendJson(res, 413, { error: "payload acima do limite" });
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw) as unknown;
      } catch {
        sendError(res, 400);
        return;
      }
      if (
        parsed === null ||
        typeof parsed !== "object" ||
        Array.isArray(parsed) ||
        typeof (parsed as Record<string, unknown>).tool !== "string"
      ) {
        sendError(res, 400);
        return;
      }
      const { tool, arguments: args } = parsed as { tool: string; arguments?: unknown };
      const decision = await core.callTool(tool, args ?? {});
      if (!decision.allowed) {
        sendJson(res, 200, {
          allowed: false,
          reason: decision.reason,
          category: decision.category,
          retryAfterSeconds: decision.retryAfterSeconds ?? 0,
        });
        return;
      }
      sendJson(res, 200, { allowed: true, result: decision.result, redactions: decision.redactions });
      return;
    }

    const staticFile = STATIC_FILES[path];
    if (staticFile !== undefined && req.method === "GET") {
      try {
        const content = readFileSync(new URL(staticFile.file, PUBLIC_DIR), "utf-8");
        securityHeaders(res);
        res.writeHead(200, { "Content-Type": staticFile.contentType });
        res.end(content);
      } catch {
        sendError(res, 404);
      }
      return;
    }

    sendError(res, 404);
  }

  server.listen(PORT, HOST, () => {
    console.error(`[mcp-porteiro] painel em http://${HOST}:${String(PORT)} — MCP em /mcp`);
  });
}

main().catch((error: unknown) => {
  console.error(`[mcp-porteiro] falha ao subir: ${error instanceof Error ? error.message : "erro desconhecido"}`);
  process.exitCode = 1;
});
