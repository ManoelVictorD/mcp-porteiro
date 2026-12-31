# Produto — mcp-porteiro

Proxy MCP com allowlist de ferramentas, teto de escopos, validação de argumentos e auditoria com hash chain — o porteiro entre o agente de IA e os servidores MCP.

## Persona
Quem sente a dor que este projeto resolve, no contexto de uso real
descrito no README. Sem persona inventada além do uso documentado.

## Métrica de sucesso
A tarefa principal conclui sem erro e sem vazamento: suíte verde,
console limpo, demonstração abrindo e fluxo principal executável de
ponta a ponta por um usuário novo seguindo o "Como usar".

## Critérios de aceite
- Fluxo principal funciona como documentado, com estados de erro claros.
- Nenhum dado sai do dispositivo/serviço sem necessidade declarada
  (ver PRIVACY.md quando aplicável).
- Acessível por teclado, com foco visível e movimento reduzido.
- Regressão coberta por teste automatizado no CI.

## ESP-01 Produto: práticas de 19 a 25/12/2026 (passada de 25/12/2026)

Registro de produto sem número inventado: hipótese aparece como hipótese, sem amostra, usuário ou métrica afirmada. Medição é local quando existir, sem telemetria de terceiros.

### Feature toggles com ciclo de vida

Fonte: Hodgson e Fowler, Feature Toggles. Todo toggle admitido tem tipo, dono, prazo ou condição de remoção e teste nos dois estados; experimento só liga com hipótese e métrica de guarda registradas antes.

| Toggle | Tipo | Dono | Remoção | Teste nos dois estados |
|---|---|---|---|---|
| transporte HTTP do proxy | permissão | mantenedor | sem remoção, padrão local declarado e auth no roteiro | stdio sem rede e HTTP local com Host e Origin conferidos |
| servidor de exemplo inseguro | release | mantenedor | remover se a demonstração cobrir o mesmo bloqueio | exemplo só atrás do porteiro, nunca direto ao agente |

### Árvore de oportunidade e solução (OST)

North Star (definição registrada, sem telemetria afirmada): chamadas do agente a servidores MCP impostas por allowlist, teto de escopo e validação de argumentos, com auditoria em hash chain. Definição registrada sem telemetria coletada hoje; medição local, sem inventar dado.

Oportunidades a partir da dor real:
- descrição de ferramenta com instrução escondida comanda o agente
- argumento de ferramenta legítima exfiltra segredo ou caminho sensível
- ferramenta de leitura vira escrita ou exclusão sem teto de escopo
- sem auditoria íntegra ninguém prova o que o agente chamou

Soluções comparadas:

| Solução | Decisão | Motivo |
|---|---|---|
| proxy local com allowlist, teto de escopos, validação de argumentos e hash chain | adotada | impõe o limite que o agente não contorna |
| instrução no prompt pedindo cuidado | descartada | prompt não impõe, só pede |
| auditoria depois do dano sem bloqueio | descartada | registra o prejuízo sem impedir |
| firewall de rede como substituto | descartada | protege TCP, não o protocolo MCP |

Hipótese e teste de suposição com limiar antes de construir: allowlist com teto de escopo faz chamada fora da política parar antes do servidor. Teste: servidor de exemplo inseguro de propósito atrás do porteiro; limiar hipotético de bloquear escrita fora do teto e liberar leitura permitida. Sem amostra coletada.

### Kano (hipótese, sem amostra)

Classificação hipotética nas classes obrigatória, desempenho, atrativa, indiferente e reversa, sem questionário aplicado e sem coeficiente inventado. Regra de decisão: obrigatória incompleta reprova lançamento; indiferente e reversa só permanecem ou são recusadas com a justificativa registrada.

| Funcionalidade | Classe Kano | Justificativa |
|---|---|---|
| allowlist de ferramentas com negação fora da lista | obrigatória | sem lista não há porteiro |
| argumento não declarado negado por schema strict | obrigatória | campo escondido não passa |
| teto de escopo separando leitura de escrita e exclusão | desempenho | teto mais fino impõe sem travar o uso |
| validação de argumentos contra exfiltração | desempenho | mais padrões, menos vazamento |
| auditoria com hash chain verificável | atrativa | prova o que foi chamado e bloqueado |
| demonstração no navegador sem rede | atrativa | vê o bloqueio antes de instalar |
| exportação da auditoria para SIEM em JSON e syslog | indiferente | integração ajuda pouco no bloqueio; mantida no roteiro |
| políticas por agente com allowlists diferentes | indiferente | multiagente é evolução; mantida no roteiro |
| modo permitir tudo com aviso | reversa | aviso sem imposição anula o porteiro; recusado |
| autenticação do agente prometida sem existir | reversa | proxy local não autentica hoje; recusada como promessa |

### CD3: custo de atraso dividido pela duração

Custo de atraso por semana em ordem de grandeza declarada como estimativa de produto, unidade relativa de 1 a 10, sem dado financeiro medido. Duração até resultado utilizável em semanas. Fila ordenada da maior para a menor razão; dependência obrigatória e item de data fixa não são substituídos pela razão.

| Item candidato | Custo de atraso por semana (estimativa) | Duração até utilizável (semanas) | CD3 |
|---|---:|---:|---:|
| modo deny com aprovação humana para chamada sensível | 9 | 3 | 3,00 |
| exportação da auditoria para SIEM | 6 | 2 | 3,00 |
| suporte a resources e prompts além de tools | 8 | 3 | 2,67 |
| auth por token no HTTP com registro de cliente OAuth fechado | 10 | 4 | 2,50 |
| políticas por agente | 7 | 4 | 1,75 |

### Pré-mortem

Premissa: daqui a um ano o produto fracassou de forma espetacular e pública. Causas plausíveis específicas, cada uma convertida em mitigação, sinal de alerta precoce ou decisão registrada, com dono:

- Causa: teto de escopo heurístico deixa passar escrita disfarçada. Resposta: mitigação: limite honesto declarado e schema strict; dono: mantenedor.
- Causa: caminho relativo escapa da conferência de caminho. Resposta: mitigação: caminho relativo negado por regra; dono: mantenedor.
- Causa: painel local aceita Origin de outra porta. Resposta: mitigação: Origin só da porta do próprio servidor e Host conferido; dono: mantenedor.
- Causa: hash chain é lida como prova de que nada foi bloqueado fora dela. Resposta: mitigação: texto limita a prova às entradas registradas; dono: mantenedor.
- Causa: servidor de exemplo inseguro é conectado direto ao agente. Resposta: mitigação: aviso de nunca conectar direto, só atrás do porteiro; dono: mantenedor.

### Mapeamento de suposições

Cada crença classificada em desejabilidade, viabilidade ou factibilidade e posicionada por importância e evidência observável. O quadrante importante e sem evidência é testado primeiro; opinião sem observação conta como ausência de evidência.

| Suposição | Tipo | Importância | Evidência | Teste do quadrante importante sem evidência | Decisão registrada |
|---|---|---|---|---|---|
| dono quer impor limite, não pedir cuidado ao agente | desejabilidade | alta | baixa | demonstração com bloqueio lida por pessoa nova | perseverar se bloqueio e liberação forem distinguidos |
| allowlist e teto seguram o abuso principal | viabilidade | alta | média | servidor de exemplo atrás do porteiro com chamadas plantadas | perseverar com bloqueio provado |
| política é simples de declarar para um servidor | factibilidade | média | média | política de exemplo seguida do zero | pivotar o guia se travar |
| aprovação humana em chamada sensível não trava o fluxo | desejabilidade | média | baixa | chamada sensível simulada aguardando aprovação | entrar se o fluxo seguir |
| hash chain basta para auditar o período | viabilidade | média | média | verificação da cadeia com entrada adulterada plantada | perseverar se adulteração aparecer |
| resources e prompts cabem na mesma política | factibilidade | média | baixa | resource de exemplo sob allowlist | estender se a política cobrir |

### Mapa de impacto

Objetivo mensurável no centro, atores que podem ajudar ou bloquear, impacto como mudança de comportamento observável, entregável ligado a impacto nomeado e suposição testável, sem entrega órfã. Fonte: Gojko Adzic, Impact Mapping. Replanejamento registrado quando o impacto for atingido ou a entrega não mover o comportamento.

Objetivo: chamadas do agente a servidores MCP impostas por allowlist, teto de escopo e validação de argumentos, com auditoria em hash chain.

| Ator | Impacto (comportamento observável) | Entregável | Suposição testável |
|---|---|---|---|
| dono do agente | conecta servidor novo só atrás do porteiro | allowlist e teto de escopo | imposição muda o hábito de conectar |
| agente de IA | tem chamada fora da política bloqueada antes do servidor | validação de argumentos e schema strict | bloqueio prévio evita o dano |
| auditor | verifica a cadeia de auditoria do período | hash chain verificável | cadeia íntegra sustenta o relato |
| mantenedor | testa vetor novo contra a política vigente | docs/TESTE-ADVERSARIO.md com vetores e resultado | vetor registrado vira regressão |

## Teste de porta falsa e sensibilidade de preço, 28/12/2026

### Teste de porta falsa

Funcionalidade candidata, ainda sem demanda provada: política pronta por perfil, com allowlist e teto de escopo sugeridos para servidor de arquivos, de banco e de rede. Ponto de entrada real, no lugar onde a necessidade aparece: demonstração interativa no navegador, onde a política é montada à mão, sugerindo disponibilidade sem afirmar que já existe. Hipótese declarada antes de qualquer exposição: quem instala o porteiro quer começar de um perfil revisado em vez da página em branco. Limiar de decisão definido antes da exposição: construir só se, numa janela de 14 dias, os pedidos de aviso forem pelo menos 20 e superarem metade dos cliques registrados, com expostos, cliques e pedidos de aviso contados na janela e anotados nesta seção antes de decidir. O clique leva a aviso honesto de que ainda não existe, com pedido de aviso opcional, sem cobrar por algo inexistente e sem coletar dado além do pedido. Registro do resultado: não executado até 28/12/2026, nenhum número de expostos, cliques ou pedidos é afirmado; quando a janela rodar, hipótese, limiar, contagens e decisão tomada entram nesta seção. Retirada: a porta sai do lugar de exposição ao fim da janela, construída ou não a funcionalidade, e não fica no ar como promessa.

### Sensibilidade de preço de Van Westendorp

Decisão de preço ainda sem faixa provada. Conceito precificado, declarado antes da coleta: plano de equipe com política versionada compartilhada e revisão da cadeia de auditoria por período. Unidade de cobrança: reais por mês, por equipe que opera agentes ligados a ferramentas MCP. Perfil de quem responde: equipe que opera agente em produção com ferramentas de escrita. Tamanho da amostra planejado: estimativa de planejamento: 30 respostas válidas antes de ler qualquer faixa. As quatro perguntas abertas, nesta ordem de leitura: a que preço seria barato demais, a ponto de duvidar da qualidade; a que preço seria barato; a que preço seria caro; a que preço seria caro demais para considerar. Resposta fora da ordem crescente entre as quatro é contada como inválida, registrada com o motivo e fora das curvas, pelo critério declarado aqui antes da coleta. Com as respostas válidas, as curvas acumuladas das quatro respostas definem a faixa aceitável entre o ponto de barateza marginal e o ponto de encarecimento marginal; o ponto de indiferença e o ponto ótimo entram só como referência de percepção, nunca como demanda provada. A decisão final cruza a faixa com custo, margem e teste real de compra antes de qualquer preço publicado. Registro: coleta não executada até 28/12/2026; conceito, unidade, perfil e amostra planejada ficam registrados aqui, e respostas inválidas, curvas, os quatro pontos e a decisão tomada entram nesta seção quando a coleta rodar. Nenhum preço, demanda ou resultado é afirmado sem essa prova.

## Análise conjunta de escolha, 30/12/2026
Para desenhar o plano de equipe do proxy que limita o agente sem adivinhar se quem opera paga pela política pronta, pela política compartilhada ou pela revisão da auditoria, fica registrado o desenho da análise conjunta de escolha: perfis completos combinados a partir dos atributos abaixo, apresentados lado a lado para escolha, com a opção de não escolher nenhum.
Quem escolhe: equipe que opera agente em produção com ferramentas de escrita ligadas a servidores MCP. Só entra na amostra quem vive a situação descrita, e a triagem é registrada junto das respostas.
Atributos e níveis, todos tirados do produto real e das candidatas já registradas neste documento:
- ponto de partida da política: perfil pronto revisado para servidor de arquivos, de banco e de rede, ajustável; ou página em branco com lista permitida e teto de escopo à mão; ou perfil pronto sem ajuste permitido.
- política entre a equipe: política versionada e compartilhada, com mudança revisada antes de valer; ou política por máquina, sem versão comum; ou política compartilhada sem revisão de mudança.
- auditoria das chamadas: cadeia de auditoria com hash revisável por período, com relatório do período; ou registro guardado sem revisão assistida; ou só as chamadas recusadas registradas.
- validação dos argumentos: validação de argumentos por ferramenta com recusa explicada ao agente; ou só lista permitida de ferramentas; ou validação só nas ferramentas de escrita.
- preço por equipe que opera agentes: menor, intermediário ou maior dentro da faixa que a coleta de sensibilidade de preço vier a indicar, sem valor fechado antes dela.
Proibição declarada antes de montar os perfis: nenhum perfil permite contornar a lista permitida nem o teto de escopos por pedido do próprio agente, porque o porteiro é o limite que o agente não pode contornar e perfil pronto não afrouxa esse limite. Combinação proibida não entra em perfil nenhum, nem para testar limite.
Desenho da tarefa: perfis completos em conjuntos pequenos, escolha de um ou de nenhum, estimativa de planejamento: 10 tarefas por pessoa, posição dos perfis variando entre pessoas e tarefa de conferência repetida para separar resposta apressada de preferência firme.
Hipótese declarada antes da coleta: o perfil pronto revisado pesa mais que a política compartilhada no começo, e a revisão da cadeia de auditoria só decide para equipe com obrigação de prestar contas do que o agente fez. Hipótese é aposta registrada, não resultado.
Amostra alvo: estimativa de planejamento: 30 pessoas válidas do perfil acima, antes de ler qualquer utilidade. É estimativa de planejamento declarada como estimativa, não contagem de gente já ouvida.
Leitura, só depois da coleta: utilidades parciais por nível de cada atributo e importância relativa de cada atributo calculadas das escolhas, com a incerteza declarada ao lado. Simulação de perfil novo só dentro dos níveis testados, nunca extrapolando nível que ninguém escolheu. A decisão final cruza utilidade e importância com custo de construir e manter cada nível e com teste real de compra, porque escolha declarada em tarefa não é compra.
Registro: análise NÃO executada até 30/12/2026, sem coleta, sem respondente e sem utilidade calculada. Nenhum número de demanda, preferência ou preço é afirmado aqui. Quando a coleta rodar, amostra real, tarefas aplicadas, utilidades parciais, importância relativa, simulações dentro dos níveis testados e a decisão tomada entram nesta seção, e a hipótese acima é conferida contra o resultado.

## Priorização MoSCoW por prazo fixo, 31/12/2026

Prazo fechado nomeado: o proxy local entre agente e servidores MCP impondo a política em tempo de chamada, com demonstração conferível, fechado em cinco semanas contadas da abertura do ciclo de entrega. A data desse marco não se move quando o trabalho aperta; quem cede é o escopo, rebaixando ou cortando requisito pelas categorias abaixo. Nenhuma data de cliente, demanda, usuário, métrica ou preço é afirmada aqui como fato: o marco é a entrega do próprio produto, e a classificação vale para esse prazo.

Repartição do esforço do prazo: Must Have com 57 por cento, abaixo do teto de sessenta por cento; Should Have com 23 por cento; Could Have com 20 por cento, em torno de vinte por cento como contingência que absorve atraso sem tocar no núcleo. Must Have só entra quando, sem o item, a entrega perde o sentido ou fica ilegal, insegura ou inviável.

### Must Have, sem o qual a entrega não sai neste prazo

- lista de ferramentas permitidas com negação por padrão, fora da lista o agente nem enxerga a ferramenta: sem negação por padrão qualquer ferramenta nova do servidor entra sem aprovação, e o porteiro vira enfeite.
- validação de argumentos e varredura de segredo, caminho sensível e endereço externo antes de repassar a chamada: é por argumento legítimo que o segredo sai; sem essa conferência o vazamento passa pela porta da frente.
- auditoria das chamadas negadas e permitidas com cadeia de hashes evidente a adulteração: sem registro íntegro ninguém prova depois o que o agente tentou fazer, e a imposição perde a prova.

### Should Have, importante e cortável se o prazo apertar

- higienização da descrição da ferramenta removendo instrução escondida antes de o agente ler: fecha o envenenamento de descrição, embora a lista permitida já limite o estrago.
- teto de escopo declarado por ferramenta, separando leitura de escrita e de execução: impede leitura virar deleção, sem ser condição para a negação básica funcionar.

### Could Have, contingência em torno de vinte por cento do esforço

- limite de chamadas por ferramenta por minuto com negação registrada: contém abuso em laço do agente e usa a contingência do prazo se sobrar folga.
- política de partida pronta para equipe copiar e ajustar: acelera a adoção, mas a política escrita à mão já impõe o limite.

### Won't Have this time, exclusão registrada para este prazo

- proxy hospedado em nuvem recebendo as chamadas de agentes de terceiros: exclusão registrada para este prazo: concentrar chamada alheia em nuvem cria alvo e responsabilidade que o ciclo não comporta, e o porteiro é local por desenho.
- decisão automática de liberar ferramenta nova sem registro de quem aprovou: exclusão registrada para este prazo: liberar sem dono apaga a responsabilidade pela aprovação, que é o coração da política.

Se a validação de argumentos consumir o ciclo, saem limite de chamadas e política pronta antes de qualquer corte na negação por padrão, com a data do marco intacta. Reclassificação exige registro datado nesta seção, e item excluído não retorna de forma informal.
