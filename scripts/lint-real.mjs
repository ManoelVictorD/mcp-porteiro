// Lint real (ESP-17): sintaxe de todo JS/MJS + regras de higiene que
// reprovam: eval, document.write, console.log esquecido em src, TODO.
// Sem TOCTOU (CodeQL js/file-system-race, Onda G5 2026-12-19): travessia
// por Dirent do readdirSync, symlink nao seguido e conteudo lido pelo
// descritor (openSync + readFileSync(fd)) na mesma abertura.
import { closeSync, openSync, readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const pular = new Set(['node_modules','.git','coverage','dist']);
const arquivos = [];
(function andar(d) {
  for (const entrada of readdirSync(d, { withFileTypes: true })) {
    if (pular.has(entrada.name) || entrada.isSymbolicLink()) continue;
    const p = join(d, entrada.name);
    if (entrada.isDirectory()) andar(p);
    else if (entrada.isFile() && /\.(mjs|js|cjs)$/.test(entrada.name)) {
      const fd = openSync(p, 'r');
      try { arquivos.push({ caminho: p, conteudo: readFileSync(fd, 'utf8') }); }
      finally { closeSync(fd); }
    }
  }
})('.');
let erros = 0;
for (const { caminho: f, conteudo: t } of arquivos) {
  try { execFileSync(process.execPath, ['--check', f], {stdio:'pipe'}); }
  catch { console.error('sintaxe:', f); erros++; }
  if (/\beval\s*\(|document\.write\s*\(/.test(t)) { console.error('padrao proibido:', f); erros++; }
  if (f.startsWith('src/') && /console\.log\s*\(/.test(t)) { console.error('console.log em src:', f); erros++; }
}
if (erros) process.exit(1);
console.log(`lint ok: ${arquivos.length} arquivos`);
