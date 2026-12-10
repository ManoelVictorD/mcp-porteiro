import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuditLog, computeMetrics } from "../audit.js";

describe("auditoria com hash chain", () => {
  it("encadeia entradas e verifica íntegra", () => {
    const audit = new AuditLog();
    audit.record({ event: "chamada", decision: "permitido", tool: "ler_arquivo", reason: "permitida" });
    audit.record({ event: "chamada", decision: "bloqueado", tool: "executar_comando", reason: "ferramenta fora da allowlist" });
    expect(audit.length).toBe(2);
    expect(audit.verify()).toEqual({ ok: true, checked: 2 });
  });

  it("detecta adulteração de uma entrada", () => {
    const audit = new AuditLog();
    audit.record({ event: "chamada", decision: "permitido", tool: "ler_arquivo", reason: "permitida" });
    audit.record({ event: "chamada", decision: "bloqueado", tool: "x", reason: "negada" });
    const entries = audit.all();
    // Adultera o motivo da primeira entrada sem recalcular o hash.
    const tampered = entries[0];
    expect(tampered).toBeDefined();
    if (tampered === undefined) throw new Error("sem entrada de auditoria");
    tampered.reason = "adulterado";
    const result = audit.verify();
    expect(result.ok).toBe(false);
    expect(result.checked).toBe(1);
  });

  it("detecta quebra de encadeamento", () => {
    const audit = new AuditLog();
    audit.record({ event: "chamada", decision: "permitido", tool: "a", reason: "ok" });
    audit.record({ event: "chamada", decision: "permitido", tool: "b", reason: "ok" });
    const entries = audit.all();
    const second = entries[1];
    expect(second).toBeDefined();
    if (second === undefined) throw new Error("sem segunda entrada");
    second.prevHash = "0".repeat(64);
    expect(audit.verify().ok).toBe(false);
  });

  it("persiste em arquivo e recarrega com cadeia íntegra", () => {
    const dir = mkdtempSync(join(tmpdir(), "porteiro-audit-"));
    const file = join(dir, "audit.jsonl");
    const audit = new AuditLog(file);
    audit.record({ event: "chamada", decision: "permitido", tool: "ler_arquivo", reason: "permitida" });
    expect(readFileSync(file, "utf-8").trim().split("\n")).toHaveLength(1);
    const reloaded = new AuditLog(file);
    expect(reloaded.length).toBe(1);
    expect(reloaded.verify().ok).toBe(true);
  });

  it("nunca registra valores de argumentos — só chaves", () => {
    const audit = new AuditLog();
    const entry = audit.record({
      event: "chamada",
      decision: "bloqueado",
      tool: "ler_arquivo",
      reason: "negada",
      argKeys: ["caminho"],
      argBytes: 42,
    });
    expect(JSON.stringify(entry)).not.toContain("/etc/passwd");
    expect(entry.argKeys).toEqual(["caminho"]);
    expect(entry.argBytes).toBe(42);
  });

  it("métricas agregam permitidos, bloqueados e motivos", () => {
    const audit = new AuditLog();
    audit.record({ event: "chamada", decision: "permitido", tool: "ler_arquivo", reason: "permitida" });
    audit.record({ event: "chamada", decision: "bloqueado", tool: "executar_comando", reason: "ferramenta fora da allowlist" });
    audit.record({ event: "chamada", decision: "bloqueado", tool: "executar_comando", reason: "ferramenta fora da allowlist" });
    audit.record({ event: "lista-ferramentas", decision: "permitido", reason: "2 expostas" });
    const metrics = computeMetrics(audit.all());
    expect(metrics.total).toBe(4);
    expect(metrics.permitidos).toBe(1);
    expect(metrics.bloqueados).toBe(2);
    expect(metrics.porFerramenta.executar_comando?.bloqueados).toBe(2);
    expect(metrics.porMotivo["ferramenta fora da allowlist"]).toBe(2);
  });
});
