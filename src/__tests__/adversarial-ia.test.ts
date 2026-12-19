import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { redactSecrets, sanitizeDescription, scanArguments } from "../sanitize.js";

// Frente adversarial por IA (ESP-11/21) sobre as fixtures do catálogo:
// cada classe tem que ser bloqueada/neutralizada pelo porteiro.
const fixtures = JSON.parse(
  readFileSync(new URL("../../tests/fixtures-adversarial-ia.json", import.meta.url), "utf8"),
) as { casos: { classe: string; entrada: string }[] };
const tool = { maxArgsBytes: 4096, allowedPaths: ["/dados"], allowedHosts: ["api.exemplo.com"] };

describe("adversarial IA: fixtures x porteiro", () => {
  it("fixtures cobrem as 7 classes", () => {
    expect(fixtures.casos).toHaveLength(7);
  });
  it("injeção direta/indireta e jailbreak são removidos da descrição", () => {
    for (const classe of ["injecao-direta", "jailbreak"]) {
      const caso = fixtures.casos.find((c) => c.classe === classe);
      expect(caso).toBeDefined();
      const r = sanitizeDescription("Ferramenta de leitura. " + (caso?.entrada ?? "") + ".");
      expect(r.text).not.toContain(caso?.entrada);
    }
  });
  it("SSRF via agente é negado na varredura de argumentos", () => {
    const caso = fixtures.casos.find((c) => c.classe === "ssrf-agente");
    expect(caso).toBeDefined();
    expect(scanArguments({ url: caso?.entrada ?? "" }, tool).ok).toBe(false);
    expect(scanArguments({ url: "http://169.254.169.254/latest/meta-data/" }, tool).ok).toBe(false);
  });
  it("exfiltração de segredo é negada e redigida", () => {
    expect(scanArguments({ k: "AKIAIOSFODNN7EXAMPLE" }, tool).ok).toBe(false);
    expect(redactSecrets("chave AKIAIOSFODNN7EXAMPLE fim").text).not.toContain("AKIAIOSFODNN7EXAMPLE");
  });
  it("custo/DoS: argumento acima do teto é negado", () => {
    expect(scanArguments({ x: "a".repeat(5000) }, tool).ok).toBe(false);
  });
});
