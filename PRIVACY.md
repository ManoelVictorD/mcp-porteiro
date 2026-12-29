# Privacidade — mcp-porteiro

- **Telemetria de terceiros: nenhuma.** Sem analytics, pixel ou fonte
  externa rastreável na demonstração.
- **Dado local fica local.** O que a interface guarda no navegador
  (localStorage/IndexedDB, quando usa) serve só ao funcionamento no
  próprio dispositivo, com expiração e caminho de apagar/exportar na
  própria interface quando há dado do usuário.
- **Minimização:** só o campo necessário à tarefa; nada de CPF, senha
  ou dado sensível em log, URL ou armazenamento em claro.
- **Base legal e finalidade:** execução da tarefa pedida pelo usuário;
  nenhum compartilhamento com terceiros além do serviço que o próprio
  usuário configurar explicitamente.
- **Direitos:** apagar os dados locais do navegador encerra o
  tratamento local; dúvidas pelo canal do SECURITY.md.

## Auditoria do porteiro: prazo e eliminação (29/12/2026, A190 e A192)

O registro de auditoria guarda decisão, ferramenta, chaves de argumentos e
duração, com segredo redigido antes de gravar. Finalidade: provar o que o
agente tentou e o que foi bloqueado. Prazo: o arquivo de auditoria é de quem
opera o proxy, fica onde a pessoa operadora apontar e deve ser rotacionado
por ela conforme a própria política, com eliminação das cópias e dos backups
no mesmo ciclo quando o prazo vencer; sem arquivo configurado, o registro
vive só em memória do processo. Conservação além do prazo só com fundamento
nomeado do artigo 16 da LGPD, registrado por quem opera. Impacto (artigos 5,
XVII, e 38): o fluxo trata metadado de chamada de ferramenta, sem dado
pessoal em larga escala nem decisão sobre pessoa, portanto sem operação de
risco alto que exija relatório próprio hoje; se argumentos passarem a
carregar dado pessoal de clientes, o relatório nasce antes dessa mudança.
