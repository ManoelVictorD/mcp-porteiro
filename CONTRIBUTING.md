# Contribuindo — mcp-porteiro

## Como contribuir

1. Abra uma issue descrevendo a mudança (bug, nova defesa, nova política).
2. Faça um fork, crie um branch e implemente com testes.
3. Rode antes de abrir o PR:
   ```bash
   npm install
   npm test
   npm run lint
   npm run typecheck
   npm run build
   npm run check:console
   ```
4. Abra o PR com a descrição do que muda e dos testes que cobrem a mudança.

## Regras

- **Nada de segredo no código.** O CI roda Gitleaks com histórico completo e falha em qualquer achado.
- **Falha fechada sempre.** Nova defesa que não souber decidir, nega. Nenhum caminho novo pode liberar em caso de erro (OWASP A10:2025).
- **Todo vetor novo vira teste.** Achou um bypass? Escreva primeiro o teste que prova o bypass, depois a correção (`docs/TESTE-ADVERSARIO.md` registra o vetor).
- **Sem dependência paga.** Só open-source e free tier.
- **Commits convencionais** (`tipo(escopo): descrição`) e CHANGELOG atualizado no mesmo PR.
- **Nunca commitar `audit.jsonl` nem `.env`.** O log de auditoria é local.
- **Console silencioso.** Mudança no painel ou na demo não pode introduzir nenhuma mensagem no console do navegador (regra 24 / A39).
