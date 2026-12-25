# Changelog — mcp-porteiro

Formato: `tipo(escopo): descrição` (commits convencionais). Versão SemVer.

## Não lançado

- Fechamento da auditoria quíntupla de 2026-12-25: a afirmação do estado
  carregando no QA visual passa a esperar o texto vigente da interface,
  com vírgula, sem reverter a remoção do travessão e sem afrouxar o gate.

## Não lançado — auditoria quíntupla 14/12/2026
### Segurança
- hono atualizado para a linha corrigida (override `^4.13.26`, GHSA-fchq-xxfc-3c5m), fechando o alerta do Dependabot.

- Acessibilidade (20/12/2026): skip link real no HTML servido, com âncora para o conteúdo principal focável; a verificação de teclado agora exige a âncora e o alvo, não só a classe no CSS.
- `allowedPaths` com realpath (symlink interno→externo negado) e caminho relativo negado; argumento não declarado negado (strict); teto de escopo amarrado a annotations do upstream; Origin só da porta própria + Host loopback + token opcional p/ `/api/*` sem expor caminhos; auditoria com chaves redigidas; `limit` com clamp; catálogo de ameaças reescrito por superfície real.

## [1.0.0] — 2026-12-10

Primeira versão pública (lote noturno 10/12/2026).

### Adicionado

- Proxy MCP (stdio + Streamable HTTP) com allowlist de ferramentas, teto de escopos, validação declarativa de argumentos e auditoria com hash chain (SHA-256).
- Higienização de descrição de ferramenta contra tool poisoning (marcadores PT-BR e EN, incluindo "você deve…").
- Varredura de argumentos: segredo (AWS key, GitHub token, `sk-`, chave privada, JWT, senha), URL para host não liberado, caminho fora de `allowedPaths`, injeção de comando.
- Teto de resposta (1 MB) + redação de segredo na resposta + marcador de dado externo não confiável.
- Rate limiting por tool (120/min) e por IP no HTTP (120/min, 429 + Retry-After).
- Painel web de políticas e auditoria (política em vigor, ferramentas expostas, simulação de chamada, auditoria com verificação de cadeia).
- Servidor MCP inseguro de propósito (`examples/servidor-inseguro.mjs`) + política de exemplo para demonstração do bloqueio.
- Demo interativa no GitHub Pages (`docs/`, simulação no navegador, sem rede).
- CLI: `serve`, `policy check`, `audit verify`, `init`.
- 60 testes (vitest), incluindo teste adversário (A21).
- CI: Gitleaks (histórico completo), `npm audit` (HIGH/CRITICAL), CodeQL `security-extended` + SARIF, dependency review, SBOM, `actions.lock` verificado, OSSF Scorecard, verificação de console silencioso (A39).
- `SECURITY.md`, `THREAT-MODEL.md`, `docs/architecture.md`, `docs/TESTE-ADVERSARIO.md`, `docs/INCIDENT-RESPONSE.md`.
