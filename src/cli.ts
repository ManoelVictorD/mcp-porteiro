#!/usr/bin/env node
/**
 * CLI do mcp-porteiro.
 *
 *   mcp-porteiro serve --policy ./porteiro.policy.json --upstream "node examples/servidor-inseguro.mjs"
 *   mcp-porteiro serve --policy ./porteiro.policy.json --upstream-url http://127.0.0.1:4000/mcp
 *   mcp-porteiro policy check --policy ./porteiro.policy.json
 *   mcp-porteiro audit verify --file ./audit.jsonl
 *   mcp-porteiro init --policy ./porteiro.policy.json
 *
 * Sem `--policy`, o serve procura `examples/porteiro.policy.json`.
 * O audit log vai para PORTEIRO_AUDIT_FILE ou `./audit.jsonl` quando
 * passado com `--audit`.
 */

import { writeFileSync } from "node:fs";
import { AuditLog, writeVerificationReport } from "./audit.js";
import { examplePolicy, loadPolicyFile, parsePolicy, PolicyError } from "./policy.js";
import { parseUpstreamCommand, parseUpstreamUrl } from "./command.js";
import { serveStdio } from "./stdio.js";

function usage(): string {
  return [
    "mcp-porteiro — o porteiro entre o agente de IA e os servidores MCP",
    "",
    "  mcp-porteiro serve --policy <arquivo> --upstream \"<comando>\" [--audit <arquivo>]",
    "  mcp-porteiro serve --policy <arquivo> --upstream-url <https://host/mcp>",
    "  mcp-porteiro policy check --policy <arquivo>",
    "  mcp-porteiro audit verify --file <arquivo>",
    "  mcp-porteiro init --policy <arquivo>",
    "",
  ].join("\n");
}

function flagValue(argv: string[], flag: string): string | undefined {
  const index = argv.indexOf(flag);
  if (index === -1 || index + 1 >= argv.length) return undefined;
  return argv[index + 1];
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const [command, subcommand] = argv;

  if (command === "serve") {
    const policyPath = flagValue(argv, "--policy") ?? "examples/porteiro.policy.json";
    const auditFile = flagValue(argv, "--audit");
    const upstreamUrl = flagValue(argv, "--upstream-url");
    const upstreamCommand = flagValue(argv, "--upstream");
    if (upstreamUrl === undefined && upstreamCommand === undefined) {
      console.error("[mcp-porteiro] informe --upstream \"<comando>\" ou --upstream-url <url>.");
      process.exitCode = 2;
      return;
    }
    try {
      const upstream =
        upstreamUrl !== undefined
          ? parseUpstreamUrl(upstreamUrl)
          : parseUpstreamCommand(upstreamCommand ?? "");
      await serveStdio({ policyPath, upstream, auditFile });
    } catch (error) {
      if (error instanceof PolicyError) {
        console.error(`[mcp-porteiro] ${error.message}`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }

  if (command === "policy" && subcommand === "check") {
    const policyPath = flagValue(argv, "--policy");
    if (policyPath === undefined) {
      console.error("[mcp-porteiro] informe --policy <arquivo>.");
      process.exitCode = 2;
      return;
    }
    try {
      const policy = loadPolicyFile(policyPath);
      console.error(
        `[mcp-porteiro] política válida: ${String(Object.keys(policy.tools).length)} ferramenta(s) na allowlist, upstream "${policy.upstream}".`,
      );
    } catch (error) {
      if (error instanceof PolicyError) {
        console.error(`[mcp-porteiro] ${error.message}`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }

  if (command === "audit" && subcommand === "verify") {
    const file = flagValue(argv, "--file");
    if (file === undefined) {
      console.error("[mcp-porteiro] informe --file <arquivo>.");
      process.exitCode = 2;
      return;
    }
    const audit = new AuditLog(file);
    const result = audit.verify();
    if (result.ok) {
      console.error(`[mcp-porteiro] cadeia de auditoria íntegra: ${String(result.checked)} entrada(s) verificada(s).`);
    } else {
      console.error(`[mcp-porteiro] cadeia QUEBRADA: ${result.error ?? "erro desconhecido"}`);
      process.exitCode = 1;
    }
    const report = flagValue(argv, "--report");
    if (report !== undefined) writeVerificationReport(report, result);
    return;
  }

  if (command === "init") {
    const policyPath = flagValue(argv, "--policy") ?? "porteiro.policy.json";
    const policy = examplePolicy();
    writeFileSync(policyPath, `${JSON.stringify(parsePolicy(policy), null, 2)}\n`, "utf-8");
    console.error(`[mcp-porteiro] política de exemplo escrita em ${policyPath}. Edite a allowlist antes de usar.`);
    return;
  }

  console.error(usage());
  process.exitCode = 2;
}

main().catch((error: unknown) => {
  console.error(`[mcp-porteiro] erro: ${error instanceof Error ? error.message : "erro desconhecido"}`);
  process.exitCode = 1;
});
