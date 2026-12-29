# Política de Segurança — mcp-porteiro

## Como reportar uma vulnerabilidade

**Não abra uma issue pública** para vulnerabilidades de segurança.

Reporte por e-mail para **victorduarterabelo@gmail.com** com o assunto
`[mcp-porteiro] SECURITY: <resumo curto>`, incluindo:

1. Descrição da vulnerabilidade e o impacto esperado.
2. Passos para reproduzir (comando, política e versão).
3. Se houver, sugestão de correção ou mitigação.

**Prazo de resposta:** confirmação de recebimento em até 3 dias úteis;
avaliação e plano de correção em até 7 dias úteis. Vulnerabilidades
críticas (execução remota, bypass da allowlist, vazamento de segredo)
têm correção priorizada em até 24h após a confirmação.

## O que este projeto faz com dados

- **Local por desenho.** O proxy roda na sua máquina (127.0.0.1 por
  padrão). Nada é enviado para servidor externo pelo porteiro.
- **Auditoria sem dado sensível.** O log registra só as chaves dos
  argumentos e o tamanho serializado — nunca os valores. Respostas do
  upstream passam por redação de segredo antes de chegar ao agente.
- **Sem conta, sem telemetria, sem analytics.** Não há coleta de dado
  pessoal.
- **Servidor de exemplo inseguro.** O `examples/servidor-inseguro.mjs`
  existe só para demonstrar o bloqueio. Ele nunca faz requisição externa
  real (o "envio" é fingido) e só opera dentro de
  `/tmp/mcp-porteiro-demo/`. Nunca conecte um agente diretamente a ele.

## Escopo da política

- A allowlist é o controle principal: ferramenta fora dela é negada e
  nem aparece para o agente.
- A política é validada antes do proxy subir; política inválida impede
  a inicialização (falha fechada).
- O transporte HTTP escuta em 127.0.0.1 por padrão e só aceita origem
  local (CORS restrito). Expor a porta na internet sem auth é uso
  incorreto e está documentado como tal no `THREAT-MODEL.md`.

## Versões suportadas

| Versão | Suporte |
|--------|---------|
| 1.x    | ✅ Suportada (versão atual) |

## Divulgação coordenada

A correção é publicada junto com o aviso. Quem reporta é creditado no
`CHANGELOG.md`, salvo pedido em contrário.

## Verificação da versão do porteiro (29/12/2026, SSDF PS.2)

Cada release por tag SemVer acompanha `sbom.spdx.json` atestado no workflow
de release. Antes de colocar o proxy entre agente e servidor, confira:
`gh attestation verify sbom.spdx.json --repo ManoelVictorD/mcp-porteiro`.
Falha de atestação significa não instalar. O processo de assinatura é
revisto a cada rotação, incluindo quem pode disparar a release por tag.
