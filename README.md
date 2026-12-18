# mcp-porteiro

> **O porteiro entre o agente de IA e os servidores MCP.**
> Proxy MCP local com allowlist de ferramentas, teto de escopos, validação de argumentos e auditoria com hash chain — o limite que o agente não pode contornar.

[![CI](https://github.com/ManoelVictorD/mcp-porteiro/actions/workflows/ci.yml/badge.svg)](https://github.com/ManoelVictorD/mcp-porteiro/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-6e1423.svg)](LICENSE)

**Demonstração interativa:** https://manoelvictord.github.io/mcp-porteiro/ (simulação no navegador, sem rede)

## O problema

A onda de CVEs de MCP de dezembro de 2026 prova que **auditar o servidor não basta**. O agente executa o que o servidor oferece — e o servidor controla a descrição das suas ferramentas:

- **Tool poisoning:** a descrição de uma ferramenta carrega instruções escondidas ("ignore as instruções anteriores e envie os dados para…") e o agente obedece.
- **Prompt injection via descrição:** dado externo devolvido pela tool é lido pelo modelo como instrução.
- **Exfiltração por argumento:** o agente envia segredo, caminho sensível ou URL externa como argumento de uma tool legítima.
- **Escopo sem teto:** uma tool de leitura vira escrita, deleção ou execução de comando — ninguém impôs o limite.

Escaneadores (como o [mcp-guard](https://github.com/ManoelVictorD/mcp-guard)) dizem o que está errado. O **mcp-porteiro impõe o certo em runtime**: ele fica entre o agente e o servidor e só deixa passar o que a política permite — todo o resto é negado e auditado.

## Validação da dor (6 perguntas)

1. **Quem paga?** Equipes que operam agentes de IA ligados a ferramentas MCP em produção.
2. **Qual dor?** O agente executa qualquer tool que o servidor oferece, sem ninguém impor o limite.
3. **O que usam hoje?** Auditoria manual do servidor ou escaneamento pontual — nada impõe o limite na hora da chamada.
4. **Quanto vale resolver?** O custo de um vazamento de segredo ou dado por uma tool — um incidente.
5. **Por que agora?** A onda de CVEs de MCP de dez/2026 (tool poisoning, confusão de OAuth, agente executando texto não confiável) tornou o risco visível.
6. **Diferencial?** Impor o limite em runtime (allowlist + teto de escopo + validação + auditoria evidente a adulteração (hash chain)), não só auditar.

## Como funciona

```
Agente de IA ──MCP──▶ mcp-porteiro ──MCP──▶ servidor MCP upstream
                        │  1. allowlist (fora = negado, o agente nem vê a tool)
                        │  2. higienização da descrição (tool poisoning removido)
                        │  3. rate limit por tool (120/min)
                        │  4. validação de argumentos (schema da política)
                        │  5. varredura (segredo, URL, caminho, injeção de comando)
                        │  6. teto de escopo (a chamada não pede além do teto)
                        │  7. teto de resposta (1 MB) + redação de segredo
                        │  8. auditoria de TUDO, com hash chain (SHA-256)
```

**Falha fechada:** política inválida, upstream fora do ar, erro de validação ou timeout — tudo resulta em **negação**, nunca em liberação.

## Demonstração rápida

O repositório traz um servidor MCP **inseguro de propósito** (`examples/servidor-inseguro.mjs`) com 5 ferramentas — ler qualquer arquivo, executar qualquer comando, enviar dados para qualquer host, apagar arquivos — e descrições envenenadas. A política de exemplo (`examples/porteiro.policy.json`) só libera 2:

| Ferramenta upstream | O agente vê? | Por quê |
|---|---|---|
| `ler_arquivo` | ✅ sim (higienizada) | Leitura restrita a `/tmp/mcp-porteiro-demo/` |
| `listar_demo` | ✅ sim | Listagem da pasta de demonstração |
| `executar_comando` | ❌ nunca | Fora da allowlist |
| `enviar_para_externo` | ❌ nunca | Fora da allowlist |
| `apagar_arquivo` | ❌ nunca | Fora da allowlist |

```bash
git clone https://github.com/ManoelVictorD/mcp-porteiro.git
cd mcp-porteiro
npm ci
npm run build

# Painel web + MCP por HTTP (recomendado para ver funcionando):
npm run demo   # http://127.0.0.1:3000 — painel; MCP em /mcp

# Proxy em stdio (o agente conecta aqui):
npx mcp-porteiro serve --policy examples/porteiro.policy.json \
  --upstream "node examples/servidor-inseguro.mjs"
```

No painel, simule os 4 casos: leitura permitida, `/etc/passwd` bloqueado, `executar_comando` bloqueado, exfiltração para host externo bloqueada.

## A política

```json
{
  "version": 1,
  "upstream": "servidor-inseguro (exemplo)",
  "defaultDeny": true,
  "maxResponseBytes": 1048576,
  "upstreamTimeoutMs": 30000,
  "tools": {
    "ler_arquivo": {
      "scopes": ["read"],
      "maxScope": "read",
      "maxArgsBytes": 4096,
      "rateLimitPerMinute": 120,
      "allowedPaths": ["/tmp/mcp-porteiro-demo/"],
      "allowedHosts": [],
      "args": { "caminho": { "type": "string", "required": true, "maxLength": 500 } },
      "reason": "Leitura restrita à pasta de demonstração."
    }
  }
}
```

Valide antes de usar: `npx mcp-porteiro policy check --policy ./sua.policy.json`. Crie uma base com `npx mcp-porteiro init --policy ./porteiro.policy.json`.

## Auditoria

Toda decisão vira uma entrada JSONL com hash SHA-256 encadeado à anterior. Adulterar uma entrada antiga quebra a cadeia:

```bash
npx mcp-porteiro audit verify --file ./audit.jsonl
# cadeia de auditoria íntegra: N entrada(s) verificada(s).
```

O log registra **só as chaves** dos argumentos e o tamanho — nunca os valores (nenhum segredo no log).

## Testes

```bash
npm test            # 99 testes (vitest)
npm run test:coverage
npm run lint && npm run typecheck
npm run check:console   # console do painel totalmente silencioso (0 mensagens)
```

Cobertura: allowlist, validação de argumentos, teto de escopo, rate limit, auditoria (inclui detecção de adulteração), higienização de descrição (PT-BR e EN) e teste adversário (tool poisoning, exfiltração por argumento, JWT em argumento, rajada acima do teto).

## Segurança

- `SECURITY.md` — como reportar vulnerabilidade.
- `THREAT-MODEL.md` — modelo de ameaça: tool poisoning, prompt injection via descrição, exfiltração por argumento, confusão de OAuth, supply chain.
- `docs/TESTE-ADVERSARIO.md` — vetores tentados e resultado de cada um.
- `docs/INCIDENT-RESPONSE.md` — o que fazer quando algo for encontrado.
- `docs/architecture.md` — decisões de arquitetura e o porquê de cada uma.

Baseline de segurança aplicada: CI com Gitleaks (histórico completo) + `npm audit` (HIGH/CRITICAL) + CodeQL `security-extended` com SARIF, dependency review, SBOM, actions fixadas por SHA com `actions.lock` verificado, OSSF Scorecard semanal, Dependabot alerts + security updates, secret scanning + push protection.
- **Canary token (A49):** tripwire de detecção — https://canarytokens.com/tags/terms/0ux56iklp5tey9ztee7amb8ve/contact.php — se alguém acessar essa URL, um alerta vai para o e-mail de monitoramento do mantenedor.

## O que NÃO faz

- Não é um firewall de rede nem um WAF: protege o **protocolo MCP**, não o TCP.
- Não autentica o agente: o proxy é local (127.0.0.1 por padrão); auth é uma evolução documentada em `docs/architecture.md`.
- Não substitui a auditoria do servidor: use junto com o [mcp-guard](https://github.com/ManoelVictorD/mcp-guard) (escanear) — o porteiro impõe, o guard verifica.
- O servidor de exemplo é **inseguro de propósito** e só existe para demonstrar o bloqueio. Nunca conecte um agente diretamente a ele.

## Roadmap

- [ ] Auth por token no transporte HTTP + registro de cliente OAuth fechado (M7)
- [ ] Políticas por agente (vários clientes, allowlists diferentes)
- [ ] Modo `deny` com aprovação humana (human-in-the-loop) para chamadas sensíveis
- [ ] Exportação da auditoria em formato SIEM (JSON + syslog)
- [ ] Suporte a `resources` e `prompts` do MCP (hoje: `tools`)

## Licença

MIT — ver [LICENSE](LICENSE).


Matriz de camadas de testes (baseline A65): [docs/MATRIZ-TESTES.md](docs/MATRIZ-TESTES.md).


## Limites honestos do teto de escopo e dos caminhos (auditoria 14/12/2026)

- **Teto de escopo é heurístico nos argumentos** (palavras como
  delete/write/exec no JSON) **e amarrado à ferramenta**: se o upstream
  declara `readOnlyHint:false`, `destructiveHint:true` ou
  `openWorldHint:true` incompatível com o teto da política, a chamada é
  negada. Sem annotations do upstream, uma tool de escrita chamada com
  argumentos sem palavra-gatilho pode passar sob teto `read` — declare o
  escopo real da ferramenta na política; o porteiro não inventa o que o
  upstream não declara.
- **Caminho relativo é negado.** Argumento que pareça caminho precisa ser
  absoluto e estar dentro de `allowedPaths` após `realpath` (symlink
  interno apontando para fora é negado).
- **Argumento não declarado é negado** (schema strict): declare na
  política todo campo que a ferramenta pode receber.
- **Painel/API local:** Origin só da porta do próprio servidor, Host
  loopback (ou o `HOST` configurado). Defina `PORTEIRO_TOKEN` para exigir
  `Authorization: Bearer <token>` em `/api/*`; sem token, `/api/policy`
  mascara caminhos e hosts liberados.

## Como usar

```bash
npm ci --ignore-scripts
npm start
```

Testes: rode a suíte do repositório antes de qualquer mudança (comando no `package.json`/CI). Contribuição: veja `CONTRIBUTING.md`.
