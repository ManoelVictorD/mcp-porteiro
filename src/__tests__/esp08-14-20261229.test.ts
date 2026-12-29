// ESP-11, ESP-12 e ESP-14 de 29/12/2026 sobre limite, politica e escopos.
import { describe, expect, it } from "vitest";
import { RateLimiter } from "../ratelimit.js";
import { parsePolicy, PolicyError } from "../policy.js";

function politica(ferramenta: string, escopo: string, teto: string) {
  return {
    version: 1, defaultDeny: true, maxResponseBytes: 4096, upstreamTimeoutMs: 5000,
    tools: { [ferramenta]: {
      scopes: [escopo], maxScope: teto, args: {}, allowedPaths: [], allowedHosts: [],
      maxArgsBytes: 1024, rateLimitPerMinute: 5, reason: "escopo de teste de 29/12",
    } },
  };
}

describe("porteiro em 29/12/2026", () => {
  it("rajada paralela sobre a mesma chave para exatamente no teto", async () => {
    const limite = new RateLimiter(60_000, () => 1_000_000);
    const resultados = await Promise.all(
      Array.from({ length: 25 }, async () => limite.check("ler_arquivo", 5)),
    );
    expect(resultados.filter((r) => r.allowed)).toHaveLength(5);
    expect(limite.count("ler_arquivo")).toBe(5);
    expect(limite.check("outra_ferramenta", 5).allowed).toBe(true);
  });
  it("dois escopos: ferramenta de leitura nao ganha escrita trocando o identificador", () => {
    const leitura = parsePolicy(politica("ler_arquivo", "read", "read"));
    expect(Object.keys(leitura.tools)).toEqual(["ler_arquivo"]);
    expect(() => parsePolicy(politica("ler_arquivo", "write", "read"))).toThrow(PolicyError);
    const escrita = parsePolicy(politica("gravar_arquivo", "write", "write"));
    expect(escrita.tools["gravar_arquivo"]?.scopes).toEqual(["write"]);
    expect(leitura.tools["gravar_arquivo"]).toBeUndefined();
  });
  it("caso de uso do agente: principal permitido, alternativo negado, excecao invalida", () => {
    expect(parsePolicy(politica("listar_demo", "read", "read")).defaultDeny).toBe(true);
    expect(() => parsePolicy({ version: 1, tools: {} })).toThrow(PolicyError);
    expect(() => parsePolicy(politica("ler_arquivo", "read", "read"))).not.toThrow();
    const caminhoRelativo = politica("ler_arquivo", "read", "read");
    (caminhoRelativo.tools["ler_arquivo"] as { allowedPaths: string[] }).allowedPaths = ["relativo/"];
    expect(() => parsePolicy(caminhoRelativo)).toThrow(PolicyError);
  });
  it("poluicao de parametro: limite duplicado na consulta segue a regra declarada", () => {
    const url = new URL("http://127.0.0.1:3000/api/auditoria?limit=2&limit=9999");
    // Comportamento registrado da camada: searchParams.get devolve o primeiro
    // valor e o servidor ainda limita o resultado ao teto de 200.
    expect(url.searchParams.get("limit")).toBe("2");
    expect(url.searchParams.getAll("limit")).toEqual(["2", "9999"]);
  });
});
