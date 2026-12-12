/**
 * Servidor MCP do porteiro — a face que o agente de IA enxerga.
 *
 * O agente conecta AQUI (stdio ou Streamable HTTP) e só vê as ferramentas
 * da allowlist, com descrições higienizadas. Cada `tools/call` passa
 * pelo pipeline do núcleo (`PorteiraCore`) — o servidor em si não decide
 * nada, só traduz JSON-RPC para o núcleo.
 *
 * Erros para o agente são genéricos, com código e sem detalhe interno
 * (A8). O detalhe vive só na auditoria.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type CallToolResult,
} from "@modelcontextprotocol/sdk/types.js";
import type { PorteiraCore } from "./core.js";
import { SERVER_NAME, VERSION } from "./version.js";

export function createProxyServer(
  core: PorteiraCore,
  // eslint-disable-next-line @typescript-eslint/no-deprecated
): Server {
  // O `Server` de baixo nível é o caso de uso avançado documentado pelo
  // próprio SDK: as ferramentas do proxy são DINÂMICAS (vêm do upstream
  // e da allowlist), então o registro estático do McpServer não serve.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  const server = new Server(
    { name: SERVER_NAME, version: VERSION },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools = await core.listExposedTools();
    return {
      tools: tools.map((tool) => ({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        outputSchema: tool.outputSchema,
        annotations: tool.annotations,
      })),
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const name = request.params.name;
    const args = request.params.arguments ?? {};
    const decision = await core.callTool(name, args);
    if (!decision.allowed) {
      const result: CallToolResult = {
        content: [
          {
            type: "text",
            text: `Chamada bloqueada pelo porteiro: ${decision.reason}`,
          },
        ],
        isError: true,
      };
      return result;
    }
    return decision.result;
  });

  server.onerror = (error) => {
    console.error(`[mcp-porteiro] erro no servidor MCP: ${error.message}`);
  };

  return server;
}
