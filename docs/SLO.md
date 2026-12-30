# SLO e recuperação — mcp-porteiro

- **Objetivo:** demonstração/serviço disponível e íntegro; orçamento
  de erro mensal de 1% das verificações de uptime (quando há uptime).
- **Detecção:** workflow de uptime/console do CI; falha abre alerta e
  só fecha com recuperação verificada, nunca por silêncio.
- **Recuperação:** rollback pela release anterior (docs/ROLLBACK.md);
  dado local do usuário não é tocado pela recuperação.
- **Revisão:** SLO e orçamento revistos a cada rotação de especialistas.

## Capacidade do proxy local (29/12/2026, A190 e A192)

Capacidade declarada pelos limites do código, medidos e não adivinhados:
120 requisições por minuto por IP no transporte HTTP, corpo máximo de 1 MiB,
timeout de requisição de 30 segundos e teto por ferramenta na política, com
rajada paralela provando em 29/12/2026 que o limite por chave para exato.
A demanda é a do agente local de uma pessoa operadora; saturação devolve
recusa auditada em vez de fila infinita, e a perda do processo fecha a porta
sem expor o upstream, que é o estado seguro deste produto. Não há
Kubernetes, Deployment ou réplica no repositório, buscado em 29/12/2026,
logo PodDisruptionBudget é N/A por superfície inexistente.

## Quando chamar uma pessoa (ESP-20, 2026-12-30)

Chamar uma pessoa neste proxy pede três fatos simultâneos. Primeiro, urgência: ferramenta fora da allowlist exposta, argumento perigoso aceito ou trilha de auditoria quebrada enquanto o agente segue chamando. Segundo, ação possível: quem atender consegue fechar a porta, revogar o token, trocar a política ou parar o upstream na hora. Terceiro, impacto visível: o efeito aparece para o dono do agente como ação executada, dado saindo ou registro que não prova mais nada. Recusa correta demais, painel lento e baseline visual divergente não chamam ninguém; são ajuste registrado, porque a fronteira continuou fechada.
