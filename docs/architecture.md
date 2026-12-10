# Arquitetura — mcp-porteiro

## Visão geral

O mcp-porteiro é um **proxy MCP**: ele é, ao mesmo tempo, um servidor MCP (para o agente) e um cliente MCP (para o servidor upstream). O agente nunca fala direto com o upstream — toda chamada passa pelo pipeline de decisão do núcleo.

```
                    ┌─────────────────────┐
                    │   Agente de IA      │
                    │  (cliente MCP)      │
                    └──────┬──────────────┘
                           │ MCP (stdio ou Streamable HTTP)
                           ▼
┌──────────────────────────────────────────────────────────────┐
│ mcp-porteiro                                                   │
│                                                                │
│  proxy-server.ts  ──▶  PorteiraCore (core.ts)                  │
│    (Server SDK)         1. allowlist                           │
│                         2. rate limit (ratelimit.ts)           │
│                         3. schema de args (policy.ts)          │
│                         4. varredura (sanitize.ts)             │
│                         5. teto de escopo                      │
│                         6. chamada + timeout + teto resposta   │
│                         7. redação + marcador (sanitize.ts)    │
│                         8. auditoria (audit.ts)                │
│                                                                │
│  http-server.ts ──▶ painel web + /api/* (mesmo núcleo)        │
│  stdio.ts ────────▶ transporte stdio                           │
│  cli.ts ──────────▶ serve / policy check / audit verify / init │
└──────────────────────────────────────────────────────────────┘
                           │ MCP (cliente SDK)
                           ▼
                    ┌─────────────────────┐
                    │ Servidor MCP        │
                    │ upstream            │
                    └─────────────────────┘
```

## Decisões (ADRs)

### ADR-1 — SDK oficial v1 (`@modelcontextprotocol/sdk` 1.32.2), não reimplementação de protocolo

**Contexto:** o proxy precisa falar JSON-RPC/MCP dos dois lados (servidor e cliente).
**Decisão:** usar o SDK oficial nas duas pontas. O núcleo nunca fala JSON-RPC diretamente — ele recebe `Tool`/`CallToolResult` do SDK.
**Consequência:** o protocolo evolui com o SDK; o `Server` de baixo nível é necessário (as tools são dinâmicas — o `McpServer` de alto nível só registra tools estáticas). O uso do `Server` está justificado no código (caso avançado documentado pelo próprio SDK).

### ADR-2 — Política como dado (JSON + Zod), não como código

**Contexto:** quem opera o proxy precisa mudar a allowlist sem recompilar.
**Decisão:** a política é um arquivo JSON validado por schema Zod antes de o proxy subir. Política inválida = processo não sobe.
**Consequência:** a política é versionável e auditável; o schema declarativo de argumentos vira Zod em runtime (`buildArgsSchema`).

### ADR-3 — Falha fechada em todos os caminhos

**Contexto:** OWASP A10:2025 — erro em check de autorização nunca pode liberar.
**Decisão:** toda negação é o default; erro de upstream, timeout, resposta inválida ou política ausente resultam em negação + auditoria.
**Consequência:** o proxy pode negar demais (falso positivo), nunca liberar de menos. Falso positivo se corrige ajustando a política.

### ADR-4 — Auditoria com hash chain, sem valores

**Contexto:** o log é a prova do que aconteceu — e pode conter segredo se registrar valores.
**Decisão:** JSONL append-only com SHA-256 encadeado; registra só chaves de argumentos e tamanhos.
**Consequência:** adulteração de entrada antiga é detectada por `audit verify`; reescrita total por quem tem acesso ao host não é detectada (residual registrado no THREAT-MODEL, A7).

### ADR-5 — Higienização por frase, não por bloqueio total

**Contexto:** uma descrição com uma frase maliciosa não deve matar a ferramenta inteira (falso positivo alto).
**Decisão:** dividir em frases e descartar só as que carregam marcador de instrução; se nada sobrar, usar texto neutro.
**Consequência:** descrições legítimas passam intactas; o painel mostra o que foi removido (transparência).

### ADR-6 — Painel e proxy compartilham o núcleo

**Contexto:** a ponte `/api/call` do painel não pode ter regras diferentes do proxy.
**Decisão:** o HTTP server chama o mesmo `PorteiraCore` que o servidor MCP.
**Consequência:** o que o painel simula é o que o proxy faz — sem divergência.

### ADR-7 — Sem autenticação nesta versão (decisão explícita)

**Contexto:** o proxy é local (127.0.0.1) e a auth adicionaria complexidade e risco de falha aberta.
**Decisão:** v1 sem auth, com o servidor escutando só em loopback e CORS restrito. Auth por token + OAuth com registro fechado (M7) é evolução do roadmap.
**Consequência:** **não expor a porta na internet.** Documentado no README, no SECURITY.md e no THREAT-MODEL.

## Módulos

| Módulo | Responsabilidade |
|---|---|
| `policy.ts` | Schema Zod da política, validação fail-closed, construção do schema de args |
| `sanitize.ts` | Higienização de descrição, varredura de argumentos, redação de segredo |
| `audit.ts` | Log JSONL com hash chain, verificação, métricas |
| `ratelimit.ts` | Janela deslizante por tool |
| `backend.ts` | Cliente MCP real contra o upstream (stdio / Streamable HTTP) |
| `core.ts` | Pipeline de decisão (a ordem está documentada no cabeçalho do arquivo) |
| `proxy-server.ts` | Servidor MCP que o agente enxerga |
| `stdio.ts` | Transporte stdio + parsing de upstream |
| `http-server.ts` | Streamable HTTP + painel + `/api/*` + security headers |
| `cli.ts` | `serve`, `policy check`, `audit verify`, `init` |
| `public/` | Painel web (HTML/CSS/JS, sem dependência externa) |
| `docs/` | Demo do GitHub Pages (simulação no navegador) |
| `examples/` | Servidor inseguro de propósito + política de exemplo |

## Fluxo de uma chamada (sequência)

1. Agente chama `tools/call` no proxy.
2. `proxy-server.ts` repassa nome + argumentos ao núcleo.
3. Núcleo: allowlist → rate limit → schema → varredura → teto de escopo.
4. Qualquer negação: auditoria + resposta de erro genérica ao agente.
5. Se passar: chamada ao upstream com timeout → teto de resposta → redação de segredo → marcador de dado externo → auditoria de permitido.

## Testes

- Unitários: política, higienização, auditoria, rate limit.
- Núcleo com backend falso: allowlist, validação, teto de escopo, resposta, falha fechada.
- Adversário (`adversarial.test.ts`): tool poisoning, exfiltração, JWT, rajada.
- E2E manual (smoke): cliente MCP real contra o proxy stdio + servidor inseguro (ver `docs/TESTE-ADVERSARIO.md`).
- Console: `scripts/check-console.mjs` lê o console real do painel (0 mensagens).

## Evoluções documentadas (não implementadas na v1)

- Auth por token no HTTP + OAuth com registro fechado (M7).
- Políticas por agente.
- Aprovação humana para chamadas sensíveis (human-in-the-loop).
- Decodificação de base64 na varredura de argumentos.
- Envio do hash da auditoria para armazenamento externo imutável.
- Suporte a `resources` e `prompts` do MCP.
