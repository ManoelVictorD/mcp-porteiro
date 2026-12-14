/**
 * Parse do alvo upstream (comando com aspas ou URL) — módulo puro,
 * testável sem o SDK MCP.
 */
import type { UpstreamTarget } from "./backend.js";
import { PolicyError } from "./policy.js";

export function parseUpstreamCommand(commandLine: string): UpstreamTarget {
  // Parser com aspas simples/duplas e escape por barra invertida fora de
  // aspas simples (14/12, melhoria 12): caminho com espaço funciona.
  const parts: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  let hasCurrent = false;
  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i] ?? "";
    if (quote !== null) {
      if (ch === quote) quote = null;
      else if (ch === "\\" && quote === '"' && i + 1 < commandLine.length) { i += 1; current += commandLine[i] ?? ""; }
      else current += ch;
      continue;
    }
    if (ch === "'" || ch === '"') { quote = ch; hasCurrent = true; continue; }
    if (ch === "\\" && i + 1 < commandLine.length) { i += 1; current += commandLine[i] ?? ""; hasCurrent = true; continue; }
    if (/\s/.test(ch)) {
      if (hasCurrent || current.length > 0) { parts.push(current); current = ""; hasCurrent = false; }
      continue;
    }
    current += ch; hasCurrent = true;
  }
  if (quote !== null) throw new PolicyError("Comando do upstream com aspas não fechadas.");
  if (hasCurrent || current.length > 0) parts.push(current);
  if (parts.length === 0 || (parts[0] ?? "").length === 0) {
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
