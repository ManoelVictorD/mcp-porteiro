#!/usr/bin/env node
/**
 * Transporte stdio — o modo padrão do porteiro.
 *
 * O cliente MCP (o agente) inicia este processo e fala JSON-RPC por
 * stdin/stdout. Nada é escrito em stdout além do protocolo — logs vão
 * para stderr. Uso:
 *
 *   mcp-porteiro serve --policy ./porteiro.policy.json \
 *     --upstream "node examples/servidor-inseguro.mjs"
 *
 * Variáveis: PORTEIRO_AUDIT_FILE (arquivo JSONL de auditoria).
 */

import { AuditLog } from "./audit.js";
import { SdkBackend, type UpstreamTarget } from "./backend.js";
import { PorteiraCore } from "./core.js";
import { loadPolicyFile, PolicyError } from "./policy.js";
import { createProxyServer } from "./proxy-server.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

export interface ServeOptions {
  policyPath: string;
  upstream: UpstreamTarget;
  auditFile?: string | undefined;
}

export async function serveStdio(options: ServeOptions): Promise<void> {
  const policy = loadPolicyFile(options.policyPath);
  const audit = new AuditLog(
    options.auditFile ?? process.env.PORTEIRO_AUDIT_FILE ?? undefined,
  );
  audit.record({
    event: "politica-carregada",
    decision: "permitido",
    reason: `política carregada: ${String(Object.keys(policy.tools).length)} ferramenta(s) na allowlist`,
  });
  const backend = new SdkBackend(options.upstream);
  try {
    await backend.connect();
  } catch (error) {
    console.error(
      `[mcp-porteiro] não foi possível conectar ao upstream: ${error instanceof Error ? error.message : "erro desconhecido"}`,
    );
    process.exitCode = 1;
    return;
  }
  audit.record({
    event: "upstream-conectado",
    decision: "permitido",
    reason: `upstream ${options.upstream.kind} conectado`,
  });
  const core = new PorteiraCore(policy, backend, audit);
  const server = createProxyServer(core);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

export function parseUpstreamCommand(commandLine: string): UpstreamTarget {
  const parts = commandLine.trim().split(/\s+/).filter((p) => p.length > 0);
  if (parts.length === 0) {
    throw new PolicyError("Comando do upstream vazio.");
  }
  const [command, ...args] = parts as [string, ...string[]];
  return { kind: "stdio", command, args };
}

export function parseUpstreamUrl(url: string): UpstreamTarget {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new PolicyError("URL do upstream inválida.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new PolicyError("URL do upstream deve ser http(s).");
  }
  return { kind: "http", url };
}
