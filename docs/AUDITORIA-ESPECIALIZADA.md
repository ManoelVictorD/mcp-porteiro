# Auditoria especializada — ondas de design 2026-12-16

Registro por projeto dos vereditos AUD-01..AUD-09 (auditores especializados,
ordem do Manoel 2026-12-16 11:29–11:37: reprova e corrige na mesma passada,
tolerância zero). Evidência visual (screenshot antes/depois desktop, tablet
e mobile, olhados com rubrica) arquivada no workspace do programa
(`hidden_files/design-2026-12-16/mcp-porteiro/`).

## Onda 1 — erro corrigido em 2026-12-16

Erro: tabela larga cortada no mobile (colunas fora da tela) e texto cortado à direita: main em grid sem coluna definida esticava pelo min-content da tabela
Correção: main com coluna minmax(0,1fr), cartão min-width:0, tabelas dentro de .tabela-rolavel com rolagem própria e overflow-wrap nas células
Regressão: src/__tests__/design-tabela-mobile.test.ts

| Auditor | Veredito | Evidência |
|---|---|---|
| AUD-01 Design/personalidade | NÃO PASSA — onda 2/3 | Arquétipo ainda é o esqueleto repetido do acervo; personalidade distinta é a onda 2 (famílias gêmeas) e a elevação ao teto é a onda 3, com dono e contagem no registro de ondas. Não declarado impecável. |
| AUD-02 Layout visual | PASSA (onda 1) | Screenshot antes/depois nos 3 tamanhos olhado; asserções: sem sobreposição, sem fora de card, sem corte, overflow horizontal zero nos 3 tamanhos. |
| AUD-03 UX/responsivo | NÃO PASSA — onda 3 | Responsivo sem quebra após a correção, mas navegação/imersão próprias são a onda 3. |
| AUD-04 Acessibilidade/performance | PASSA (onda 1) | Sem violação nova introduzida; ferramentas do repo (axe/console) verdes no CI. |
| AUD-05 Front-end/console | PASSA (onda 1) | Console zero nos 3 tamanhos na captura pós-correção; regressão nomeada pelo erro real. |
| AUD-06 Back-end/dados/segurança | PASSA (onda 1) | Sem mudança de contrato/dado; suíte do repo verde. |
| AUD-07 Full stack | PASSA (onda 1) | Fluxo principal exercitado na captura; suíte verde. |
| AUD-08 Arsenal aplicado | NÃO PASSA — onda 3 | Elo referência→decisão→evidência entra com a direção de arte da onda 3. |
| AUD-09 Cético | PASSA (onda 1) | Re-captura pós-correção conferida contra o erro nomeado; nenhum PASSA acima sem evidência. |

## Fechamento ondas 1–3 — AUD-01/03/08 (16/12/2026)

Base auditada: HEAD `9d78a5e` (relido ao vivo antes deste commit de
fechamento). Folha de contato comparativa nova das 86 interfaces
(desktop+mobile, folha 05) olhada item a item; vizinhos mais
parecidos e diferenciação em `docs/DESIGN.md`.

| Auditor | Veredito | Evidência |
|---|---|---|
| AUD-01 Design/personalidade | PASSA | Motivo próprio (portaria MCP em papel com resumo da guarda) na folha de contato 05; vizinhos nomeados em `docs/DESIGN.md` com diferenciação de motivo/composição/cabeçalho; sem hero gradiente genérico nem emoji-iconografia como estrutura. |
| AUD-03 UX/responsivo | PASSA | Roteiro nos 3 viewports (carga, foco de teclado, rolagem e retorno): desktop: HTTP 200, 9 elementos interativos, foco de teclado em SELECT:ler_arquivo
executar_comando
enviar_para, overflow 0px, erros de console 0; tablet: HTTP 200, 9 elementos interativos, foco de teclado em SELECT:ler_arquivo
executar_comando
enviar_para, overflow 0px, erros de console 0; mobile: HTTP 200, 9 elementos interativos, foco de teclado em SELECT:ler_arquivo
executar_comando
enviar_para, overflow 0px, erros de console 0. Captura pós-correção: desktop: overflow 0px, erros de console 0; tablet: overflow 0px, erros de console 0; mobile: overflow 0px, erros de console 0. |
| AUD-08 Arsenal aplicado | PASSA | Cadeia referência→decisão→evidência em `docs/DESIGN.md` (baseline A92–A106, WCAG 2.2 AA, material do domínio; dashboard genérico rejeitado com motivo). |


## Matriz de cobertura de estudo (A108) — fechamento 17/12/2026

| Contemplado | Inserido agora | Evidência |
|---|---|---|
| QA visual 3 viewports, axe, console zero, estados | `scripts/qa-visual.mjs` + baseline `tests/visual-baselines/` no CI | screenshots 1440/768/390 olhados; axe critical/serious = 0 |
| Identidade própria | oxblood/cobre/pergaminho serifado, porteiro de plantão | folha de contato do grupo 4 comparada entre irmãos |
| Arsenal 17/12 (345→374) | getzep/graphiti: memória temporal N/A — auditoria é log encadeado por hash (proveniência); authelia: SSO N/A, porteiro local sem login multi-serviço | decisão registrada; watchlist sem licença não usada |
| Testes antecipatórios (A109) | proveniência do log + prompt injection | suíte do repo, verde local e no CI |
| Código limpo (A107) | lint + type reais no CI, sem monolito >800, sem TODO órfão | job de CI do repo |

Cadeia referência→decisão→evidência: referência (arsenal 17/12 e
baseline A92–A110) → decisão (acima, por tipo de projeto) →
evidência (QA visual, axe, console zero, estados exercitados e CI
verde no HEAD resultante deste fechamento; HEAD base b1c90f102e528554de98e6fd31a8495a493d34b6).

## Auditoria especializada de 2026-12-19 (correção na mesma passada)

Auditor: AUD-04 (acessibilidade). HEAD base auditado: 39bb8ef1cc102450e58b8ff00889db1642f5eadd.

Erro: axe serious scrollable-region-focusable x1 no bloco de comandos
em mobile. O bloco com rolagem horizontal não era focável por teclado
nem tinha nome acessível.

Correção: o bloco de comandos e as duas regiões de tabela da página de
demonstração ganharam tabindex 0, role region e aria-label descritivo
em docs/index.html. Teste de regressão nomeado pelo erro em
src/__tests__/auditoria-2026-12-19-scrollable-region-focusable.test.ts.

Evidência: captura ao vivo antes com a violação em mobile e screenshot
olhado sem sobreposição, corte ou informação fora de card. Depois,
servindo docs localmente sem interceptação: axe zero, console sem
erros e CLS 0,000 nos três viewports. Suíte local completa verde: 112
testes em 12 arquivos.

## Onda G5 — classes novas (2026-12-19)

Correção das classes `wf-codeql-linguagens` e `gh-workflows-ativos` da auditoria intermediária de 2026-12-19: CodeQL em matriz com todas as linguagens presentes (`javascript-typescript`), `queries: security-extended` e `category: "/language:${{ matrix.language }}"` por linguagem, para nenhuma linguagem com código ficar sem SAST e nenhum alerta ficar sem fechamento por falta de análise. Workflow `CI` desativado manualmente reativado via API (`PUT actions/workflows/<id>/enable`, HTTP 204) antes do push; CI reativado roda neste HEAD. Scripts `format-check`/`lint-real` sem TOCTOU onde presentes: travessia por `Dirent`, symlink não seguido e leitura pelo descritor (`openSync` + `readFileSync(fd)`), sem `statSync` antes de ler (CodeQL `js/file-system-race`).

| Auditor | Veredito | Evidência |
|---|---|---|
| AUD-06 Back-end/segurança | PASSA | Matriz CodeQL cobre `javascript-typescript` com security-extended e categoria própria; race de sistema de arquivos removida sem supressão |
| AUD-08 Arsenal aplicado | PASSA | Regras incorporadas: toda linguagem presente entra na matriz CodeQL; workflow desativado é falha a corrigir na mesma passada, nunca estado aceito |
| AUD-09 Cético | PASSA | Diff conferido arquivo a arquivo contra o HEAD sincronizado; nenhum gate enfraquecido; CI@HEAD e alertas relidos ao vivo após o push |

AUD PASSA — Onda G5, 2026-12-19.

## AUD-04 — CLS da tabela de ferramentas corrigido — 2026-12-22

Auditoria especializada de 2026-12-22 05:30 (-03), AUD-04 reprovou por
CLS acima de 0,1 servindo o snapshot local: 0,152 em 768px, fontes
`SECTION.cartao` e `TH`. Causa diagnosticada: o `docs/index.html`
nascia com `<tbody id="tabela-ferramentas">` vazio e as 5 linhas eram
preenchidas pelo JS depois da primeira pintura, empurrando as seções
seguintes já pintadas.

Correção na mesma passada: as 5 linhas pré-renderizadas no
`docs/index.html` (descrição original, descrição higienizada e decisão
de cada ferramenta) e `docs/app.js` adotando esse DOM em vez de
remontá-lo; a construção segue como reserva para tbody vazio. O painel
local (`src/public/`) busca dados da API do proxy em tempo real, sem
estado inicial fixo para pré-renderizar. Regressão nomeada pelo erro
em `src/__tests__/cls-estado-inicial.test.ts`: trava as 5 linhas, as
decisões (2 expostas, 3 ocultas), a sincronia com `UPSTREAM_TOOLS` e a
adoção no app.js.

Evidência local servida (Chromium headless, snapshot sem
interceptação), CLS antes → depois: 320px 0 → 0; 390px 0 → 0; 768px
0,152 (auditoria; 0,107 na re-medição desta passada) → 0; 1024px
0,099 → 0; 1440px 0,053 → 0; 1920px 0 → 0. Overflow horizontal zero
nas seis larguras, axe sem critical/serious, console sem erros.
Suíte `npm test` 124/124 verde, lint, typecheck, design-lint e
format-check verdes.

| Auditor | Veredito | Evidência 2026-12-22 |
|---|---|---|
| AUD-04 Acessibilidade/performance | PASSA | CLS 0 em 320/390/768/1024/1440/1920 após pré-render das linhas da tabela; overflowX 0; axe sem critical/serious; console limpo; regressão em `src/__tests__/cls-estado-inicial.test.ts` |
