# Resposta a Incidente — mcp-porteiro

> Plano curto (baseline A26): quem age, como conter, prazo, como
> comunicar e como registrar.

## 1. Quem age

- **Operador do proxy** (quem roda o `mcp-porteiro`): primeira resposta.
- **Mantenedor** (Manoel Victor Duarte): decisão de correção e publicação.

## 2. Cenários e contenção

| Cenário | Contenção imediata | Prazo |
|---|---|---|
| Bypass da allowlist descoberto (tool fora da política foi executada) | Parar o proxy (`Ctrl+C` / matar o processo pelo PID exato). Não reiniciar até a correção. Preservar `audit.jsonl`. | P0 — até 24h |
| Segredo vazado via resposta do upstream | Revogar/rotacionar o segredo na origem (o porteiro redige, mas o upstream pode tê-lo exposto por outro caminho). Verificar a auditoria para o alcance. | P0 — até 24h |
| Descrição envenenada nova (marcador desconhecido) | Remover a tool da allowlist (editar a política) e reiniciar o proxy. Registrar o vetor no `THREAT-MODEL.md` e no `TESTE-ADVERSARIO.md`. | P1 — próxima janela |
| Cadeia de auditoria quebrada (`audit verify` falha) | Não apagar o arquivo. Copiar o `audit.jsonl` para análise. Investigar quem teve acesso ao host. | P0 — até 24h |
| Dependência comprometida (alerta Dependabot / MAL-*) | Pinar na última versão anterior ao incidente; não atualizar sem conferir tag + changelog + checksum. | P0 — até 24h |
| Exposição indevida do painel na rede | Fechar a porta / firewall; verificar a auditoria por chamadas de origem desconhecida. | P0 — até 24h |

## 3. Comunicação

- Vulnerabilidade confirmada: aviso no `CHANGELOG.md` + `SECURITY.md` na correção; reporte original recebe resposta com o plano.
- Segredo de usuário afetado: avisar o usuário afetado diretamente (o porteiro não tem canal próprio — a comunicação é do operador).

## 4. Registro (post-mortem)

Toda contenção gera uma entrada no `CHANGELOG.md` e, quando aplicável, no
`THREAT-MODEL.md` (nova ameaça) e no `docs/TESTE-ADVERSARIO.md` (novo
vetor + teste). A correção entra na mesma passada (regra 23).

## 5. Evidências a preservar

- `audit.jsonl` (copiar antes de qualquer ação destrutiva).
- A política em vigor no momento do incidente.
- A saída do `audit verify` e do `policy check`.
- Versão do proxy (`mcp-porteiro --version` — ver `src/version.ts`) e do upstream.
