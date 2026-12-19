/**
 * Regressão design 16/12/2026: tabela larga cortada no mobile e texto
 * cortado à direita. Causa: <main> em grid sem coluna definida esticava
 * pelo min-content da tabela. Correção: coluna minmax(0,1fr), cartão
 * min-width:0 e tabela com rolagem própria (.tabela-rolavel).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../docs/styles.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../../docs/index.html", import.meta.url), "utf8");

describe("design: tabela mobile sem corte", () => {
  it("main tem coluna minmax(0, 1fr)", () => {
    expect(css).toContain("grid-template-columns: minmax(0, 1fr)");
  });
  it("toda tabela está dentro de .tabela-rolavel", () => {
    const tabelas = html.match(/<table>/g) ?? [];
    const envoltas = html.match(/<div class="tabela-rolavel"[^>]*><table>/g) ?? [];
    expect(tabelas.length).toBeGreaterThan(0);
    expect(envoltas.length).toBe(tabelas.length);
    expect(css).toContain(".tabela-rolavel { overflow-x: auto;");
  });
});
