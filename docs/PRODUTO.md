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
