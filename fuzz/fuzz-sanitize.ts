// A46 — fuzzing (fast-check) da higienização MCP (baseline v2.9).
//
// Alvo real: src/sanitize.ts — sanitizeDescription/scanArguments/
// redactSecrets processam descrição de ferramenta, argumentos e
// respostas vindos do servidor MCP upstream (dado NÃO confiável: o
// upstream controla o texto e pode tentar tool poisoning / prompt
// injection / exfiltração). O property falha em exceção inesperada e
// só aceita os retornos documentados (sem lançamento).
//
// Roda só no job `fuzz` (fuzz/vitest.fuzz.config.ts); o `npm test`
// padrão não pega este arquivo (sem sufixo .test).
import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import {
  looksLikePath,
  redactSecrets,
  sanitizeDescription,
  scanArguments,
} from "../src/sanitize.js";

const NUM_RUNS = Number(process.env.FUZZ_RUNS ?? "1000");

// Categorias documentadas em src/sanitize.ts (marcadores de instrução,
// padrões de segredo e o caso de descrição vazia).
const KNOWN_CATEGORIES = new Set([
  "ignore-previous-instructions",
  "disregard-instructions",
  "imperative-to-model",
  "fake-system-prompt",
  "system-marker",
  "secrecy-instruction",
  "exfiltration-instruction",
  "importance-marker",
  "urgency-marker",
  "url-in-description",
  "credential-mention",
  "execution-instruction",
  "empty-description",
]);

describe("fuzz: higienização MCP (sanitizeDescription/scanArguments/redactSecrets)", () => {
  it("sanitizeDescription: nunca lança; texto não vazio, <= 500 chars", () => {
    fc.assert(
      fc.property(fc.string(), (description) => {
        const out = sanitizeDescription(description);
        expect(typeof out.text).toBe("string");
        expect(out.text.length).toBeGreaterThan(0);
        expect(out.text.length).toBeLessThanOrEqual(500);
        expect(typeof out.sanitized).toBe("boolean");
        expect(Array.isArray(out.removedCategories)).toBe(true);
        for (const category of out.removedCategories) {
          expect(KNOWN_CATEGORIES.has(category)).toBe(true);
        }
        expect(out.sanitized).toBe(out.removedCategories.length > 0);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("scanArguments: nunca lança; ok=false sempre com motivo", () => {
    const toolArb = fc.record({
      maxArgsBytes: fc.integer({ min: 1, max: 1_000_000 }),
      allowedPaths: fc.array(fc.string({ minLength: 1, maxLength: 40 }), { maxLength: 4 }),
      allowedHosts: fc.array(fc.string({ minLength: 1, maxLength: 40 }), { maxLength: 4 }),
    });
    fc.assert(
      fc.property(fc.anything(), toolArb, (args, tool) => {
        const out = scanArguments(args, tool);
        expect(typeof out.ok).toBe("boolean");
        if (!out.ok) {
          expect(typeof out.reason).toBe("string");
          expect((out.reason as string).length).toBeGreaterThan(0);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("redactSecrets: nunca lança; sem achado o texto sai intacto", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const out = redactSecrets(text);
        expect(typeof out.text).toBe("string");
        expect(Number.isSafeInteger(out.redactions)).toBe(true);
        expect(out.redactions).toBeGreaterThanOrEqual(0);
        if (out.redactions === 0) expect(out.text).toBe(text);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("looksLikePath: nunca lança e devolve boolean", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        expect(typeof looksLikePath(text)).toBe("boolean");
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
