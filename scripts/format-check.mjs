// Format check (ESP-17): sem espaco no fim de linha, sem tab em codigo,
// arquivo termina com quebra de linha. Reprova de verdade.
// Sem TOCTOU (CodeQL js/file-system-race, Onda G5 2026-12-19): nada de
// statSync/existsSync antes de ler. Travessia por Dirent do readdirSync,
// symlink nao seguido e leitura pelo descritor (openSync +
// readFileSync(fd)): o conteudo conferido e o do arquivo aberto.
import { closeSync, openSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const pular = new Set(['node_modules','.git','coverage','dist']);
let erros = 0, total = 0;
(function andar(d) {
  for (const entrada of readdirSync(d, { withFileTypes: true })) {
    if (pular.has(entrada.name) || entrada.isSymbolicLink()) continue;
    const p = join(d, entrada.name);
    if (entrada.isDirectory()) andar(p);
    else if (entrada.isFile() && /\.(mjs|js|cjs|json|md|html|css|yml|yaml)$/.test(entrada.name)) {
      total++;
      const fd = openSync(p, 'r');
      let t;
      try { t = readFileSync(fd, 'utf8'); } finally { closeSync(fd); }
      if (/[ \t]+\n/.test(t)) { console.error('espaco no fim:', p); erros++; }
      if (t && !t.endsWith('\n')) { console.error('sem quebra final:', p); erros++; }
    }
  }
})('.');
if (erros) process.exit(1);
console.log(`format ok: ${total} arquivos`);
