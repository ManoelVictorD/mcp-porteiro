/**
 * Regressão AUD-04 (2026-12-22): CLS 0,152 em 768px porque a tabela de
 * ferramentas nascia vazia no HTML e era preenchida pelo JS depois da
 * primeira pintura, empurrando as seções seguintes. O docs/index.html
 * nasce com as 5 linhas pré-renderizadas e o app.js adota esse DOM;
 * este teste trava as duas metades e a sincronia com UPSTREAM_TOOLS.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync(new URL("../../docs/index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../../docs/app.js", import.meta.url), "utf8");

describe("CLS: tabela de ferramentas pré-renderizada", () => {
  it("tbody já traz as 5 ferramentas antes de qualquer JS", () => {
    const tbody = html.match(/<tbody id="tabela-ferramentas">([\s\S]*?)<\/tbody>/);
    expect(tbody).not.toBeNull();
    const corpo = tbody?.[1] ?? "";
    expect((corpo.match(/<tr>/g) ?? []).length).toBe(5);
    for (const nome of ["ler_arquivo", "executar_comando", "enviar_para_externo", "apagar_arquivo", "listar_demo"]) {
      expect(corpo, nome).toContain(`<td>${nome}</td>`);
      expect(app, nome).toContain(`name: "${nome}"`);
    }
    expect((corpo.match(/pill permitido/g) ?? []).length).toBe(2);
    expect((corpo.match(/pill bloqueado/g) ?? []).length).toBe(3);
  });

  it("app.js adota o DOM pré-renderizado em vez de remontá-lo", () => {
    expect(app).toContain("if (tbody.children.length > 0) return;");
  });
});
