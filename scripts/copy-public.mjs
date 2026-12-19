#!/usr/bin/env node
/** Copia os arquivos estáticos do painel para dist/ (o build TS não os move). */
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync(new URL("../dist/public/", import.meta.url), { recursive: true });
for (const file of ["index.html", "styles.css", "elevacao-a11y.css", "app.js", "favicon.svg"]) {
  copyFileSync(
    new URL(`../src/public/${file}`, import.meta.url),
    new URL(`../dist/public/${file}`, import.meta.url),
  );
}
