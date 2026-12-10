/**
 * Backend de ferramentas — a abstração entre o núcleo do porteiro e o
 * servidor MCP upstream. A implementação real (`SdkBackend`) fala o
 * protocolo de verdade via SDK oficial; os testes injetam um backend
 * falso. O núcleo nunca fala JSON-RPC diretamente.
 */

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import { UPSTREAM_CLIENT_NAME, VERSION } from "./version.js";

export interface ToolBackend {
  listTools(): Promise<Tool[]>;
  callTool(name: string, args: Record<string, unknown>): Promise<CallToolResult>;
  close(): Promise<void>;
}

export type UpstreamTarget =
  | { kind: "stdio"; command: string; args: string[] }
  | { kind: "http"; url: string };

/** Timeout da conexão inicial com o upstream (ms). */
export const CONNECT_TIMEOUT_MS = 10_000;

/** Backend real: cliente MCP oficial contra o servidor upstream. */
export class SdkBackend implements ToolBackend {
  private readonly client: Client;
  private readonly target: UpstreamTarget;

  constructor(target: UpstreamTarget) {
    this.target = target;
    this.client = new Client(
      { name: UPSTREAM_CLIENT_NAME, version: VERSION },
      { capabilities: {} },
    );
  }

  async connect(): Promise<void> {
    const transport =
      this.target.kind === "stdio"
        ? new StdioClientTransport({
            command: this.target.command,
            args: this.target.args,
            stderr: "pipe",
          })
        : new StreamableHTTPClientTransport(new URL(this.target.url));
    const timeout = new Promise<never>((_resolve, reject) => {
      setTimeout(() => {
        reject(new Error("Tempo esgotado ao conectar ao servidor MCP upstream."));
      }, CONNECT_TIMEOUT_MS);
    });
    await Promise.race([this.client.connect(transport), timeout]);
  }

  async listTools(): Promise<Tool[]> {
    const result = await this.client.listTools();
    return result.tools;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<CallToolResult> {
    // O SDK 1.32 devolve um tipo inline (união com o resultado de task);
    // normalizamos para CallToolResult e rejeitamos resposta sem conteúdo
    // (falha fechada — nunca repassar ao agente algo que não entendemos).
    const result = await this.client.callTool({ name, arguments: args });
    if (!("content" in result) || !Array.isArray(result.content)) {
      throw new Error("Resposta do upstream sem conteúdo de ferramenta.");
    }
    const out: CallToolResult = {
      content: result.content as CallToolResult["content"],
    };
    if ("isError" in result && typeof result.isError === "boolean") {
      out.isError = result.isError;
    }
    return out;
  }

  async close(): Promise<void> {
    await this.client.close();
  }
}
