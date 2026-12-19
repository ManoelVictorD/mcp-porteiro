// Regressao 2026-12-19: alerta CodeQL 3 (js/log-injection). O
// check-console imprimia o texto das mensagens do navegador, conteudo
// controlado pela pagina, direto no log. A correcao registra so a
// contagem, como ja faziam os demais repos.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("regressao log injection 2026-12-19", () => {
  it("check-console nao imprime o texto das mensagens da pagina", () => {
    const script = readFileSync(
      new URL("../../scripts/check-console.mjs", import.meta.url),
      "utf8",
    );
    expect(script).not.toMatch(/console\.error\(`\[check-console\] \$\{mensagem\}`\)/);
    expect(script).toContain("mensagem(ns) no console");
  });

  it("docs tem .nojekyll para o build legacy do Pages nao processar Jekyll", () => {
    const nojekyll = readFileSync(
      new URL("../../docs/.nojekyll", import.meta.url),
      "utf8",
    );
    expect(nojekyll.length).toBeGreaterThan(0);
  });
});
