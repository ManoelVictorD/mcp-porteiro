/**
 * Regressão auditoria especializada 19/12/2026 (AUD-04): axe serious
 * scrollable-region-focusable no bloco <pre> de comandos em mobile.
 * Região rolável precisa ser focável por teclado e ter nome acessível.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync(new URL("../../docs/index.html", import.meta.url), "utf8");

describe("auditoria 19/12/2026: scrollable-region-focusable", () => {
  it("pre rolável é focável, região nomeada", () => {
    expect(html).toMatch(/<pre tabindex="0" role="region" aria-label="[^"]+">/);
  });
  it("tabelas roláveis são focáveis, regiões nomeadas", () => {
    const regioes = html.match(/<div class="tabela-rolavel"[^>]*>/g) ?? [];
    expect(regioes.length).toBeGreaterThan(0);
    for (const r of regioes) {
      expect(r).toContain('tabindex="0"');
      expect(r).toContain('role="region"');
      expect(r).toContain("aria-label=");
    }
  });
});
