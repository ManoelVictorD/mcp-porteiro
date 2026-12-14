import { describe, expect, it } from "vitest";
import {
  buildArgsSchema,
  examplePolicy,
  parsePolicy,
  PolicyError,
} from "../policy.js";

describe("política do porteiro", () => {
  it("aceita a política de exemplo", () => {
    const policy = examplePolicy();
    expect(policy.defaultDeny).toBe(true);
    expect(Object.keys(policy.tools)).toContain("ler_arquivo");
  });

  it("rejeita defaultDeny false (falha fechada)", () => {
    expect(() =>
      parsePolicy({
        version: 1,
        upstream: "x",
        defaultDeny: false,
        tools: {},
      }),
    ).toThrow(PolicyError);
  });

  it("rejeita versão diferente de 1", () => {
    expect(() =>
      parsePolicy({ version: 2, upstream: "x", defaultDeny: true, tools: {} }),
    ).toThrow(PolicyError);
  });

  it("rejeita ferramenta sem escopo", () => {
    expect(() =>
      parsePolicy({
        version: 1,
        upstream: "x",
        defaultDeny: true,
        tools: { ler: { scopes: [] } },
      }),
    ).toThrow(PolicyError);
  });

  it("rejeita escopo acima do teto declarado", () => {
    expect(() =>
      parsePolicy({
        version: 1,
        upstream: "x",
        defaultDeny: true,
        tools: {
          apagar: { scopes: ["delete"], maxScope: "read" },
        },
      }),
    ).toThrow(PolicyError);
  });

  it("rejeita maxArgsBytes acima do limite", () => {
    expect(() =>
      parsePolicy({
        version: 1,
        upstream: "x",
        defaultDeny: true,
        tools: { ler: { scopes: ["read"], maxArgsBytes: 2_000_000 } },
      }),
    ).toThrow(PolicyError);
  });

  it("schema de argumentos valida tipo, obrigatoriedade e tamanho", () => {
    const policy = examplePolicy();
    const tool = policy.tools.ler_arquivo;
    expect(tool).toBeDefined();
    if (tool === undefined) throw new Error("sem ferramenta na política de exemplo");
    const schema = buildArgsSchema(tool);
    expect(schema.safeParse({ caminho: "/tmp/mcp-porteiro-demo/a.txt" }).success).toBe(true);
    expect(schema.safeParse({}).success).toBe(false); // caminho obrigatório
    expect(schema.safeParse({ caminho: 42 }).success).toBe(false);
    expect(schema.safeParse({ caminho: "x".repeat(501) }).success).toBe(false);
  });

  it("schema de argumentos NEGA campo extra não declarado (strict, 14/12)", () => {
    const policy = examplePolicy();
    const tool = policy.tools.ler_arquivo;
    expect(tool).toBeDefined();
    if (tool === undefined) throw new Error("sem ferramenta na política de exemplo");
    const schema = buildArgsSchema(tool);
    expect(
      schema.safeParse({ caminho: "/tmp/mcp-porteiro-demo/a.txt", extra: "ok" }).success,
    ).toBe(false);
    expect(
      schema.safeParse({ caminho: "/tmp/mcp-porteiro-demo/a.txt", confirm: true }).success,
    ).toBe(false);
  });
});
