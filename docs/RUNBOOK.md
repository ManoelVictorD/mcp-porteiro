# Runbook de operacao: mcp-porteiro

Procedimento derivado do README, dos workflows em `.github/workflows/`
e de `docs/SLO.md` e `docs/ROLLBACK.md` deste repositorio. Nada aqui
foi inventado: sem endpoint, contato ou etapa que o repositorio nao
tenha.

## Escopo

Proxy MCP local entre o agente de IA e os servidores MCP, com
allowlist de ferramentas, teto de escopos, validacao de argumentos
e auditoria com hash chain. Demonstracao interativa publicada no
GitHub Pages, como simulacao no navegador, sem rede.

## Subida local

Comandos do README, na raiz do repositorio:

```bash
npm ci --ignore-scripts
npm start
```

`npm start` sobe o proxy (`node dist/cli.js serve`, apos o build).
`npm run demo` compila e sobe o servidor HTTP local da
demonstracao; `npm run start:http` sobe so o HTTP.

## Publicacao

A demonstracao publica pelo GitHub Pages a partir da branch
principal. A release do proxy segue o workflow `release.yml`, com
`ci.yml` verde no commit. Politica de allowlist nunca e afrouxada
para publicar: mudanca de politica e mudanca revisada no
repositorio.

## Saude e verificacao

- Uptime da demonstracao: `uptime.yml`. DAST: `zap.yml`.
- CI de push: `ci.yml`, `fuzz.yml`, `secret-scan.yml`,
  `scorecard.yml`, `socket.yml` e `pre-commit.yml`.
- Mutacao agendada: `mutacao.yml`.
- Auditoria do proxy: o arquivo `audit.jsonl` e a trilha com hash
  chain; confira a integridade da cadeia antes de confiar no
  registro.
- Objetivo de `docs/SLO.md`: demonstracao ou servico disponivel e
  integro, com orcamento de erro mensal de 1% das verificacoes de
  uptime quando ha uptime. Falha de deteccao so fecha com recuperacao
  verificada, nunca por silencio.
- Nunca acesse a URL do canario A49, em nenhuma hipotese: ela existe
  para detectar acesso indevido, nao para teste.

## Incidente

- Bypass da allowlist descoberto, com tool fora da politica
  executada: pare o proxy na hora, nao reinicie ate a correcao e
  preserve `audit.jsonl`, como manda `docs/INCIDENT-RESPONSE.md`.
- Reporte de seguranca: e-mail publicado em `SECURITY.md`, com
  confirmacao em ate 3 dias uteis e avaliacao em ate 7 dias uteis.
- Tool poisoning ou injecao via descricao: trate a descricao como
  dado nao confiavel, registre a tool e a politica vigente e
  corrija a validacao, nunca a excecao manual.
- Registre o observado, o commit em producao e o horario antes de
  corrigir. Correcao entra pelo fluxo normal, com CI verde, nunca por
  edicao direta no artefato publicado.
- Vulnerabilidade ou segredo exposto nunca vai para issue publica:
  siga o canal privado de `SECURITY.md`. Duvida de uso e bug sem
  detalhe exploravel seguem os templates citados em `SUPPORT.md`.

## Rollback

1. Identifique a ultima release ou tag boa em GitHub Releases.
2. Restaure o artefato dela sem tocar dado do usuario.
3. Verifique a demonstracao abrindo, o console limpo e a suite verde
   no commit restaurado.
4. Registre causa e correcao no CHANGELOG antes de nova release.
Proxy local: voltar para a release anterior, manter a politica e
o `audit.jsonl` existentes e reiniciar o processo.
Drill: exercitar este roteiro a cada release maior, como manda
`docs/ROLLBACK.md`.
