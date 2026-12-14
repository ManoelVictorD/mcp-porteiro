/**
 * Auditoria evidente a adulteração (não "imutável": quem escreve no
 * arquivo pode recalcular a cadeia — ver THREAT-MODEL) — o registro de
 * tudo que o porteiro decidiu.
 *
 * Cada decisão (permitida ou bloqueada) vira uma entrada JSONL com
 * hash SHA-256 encadeado: o hash de uma entrada cobre o hash da anterior.
 * Adulterar uma entrada antiga quebra a cadeia — `verifyAuditChain`
 * detecta. O log NUNCA registra valores de argumentos, só as chaves e
 * os tamanhos (A11: log sem dado sensível).
 */

import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";

export type AuditDecision = "permitido" | "bloqueado";
export type AuditEvent =
  | "chamada"
  | "lista-ferramentas"
  | "politica-carregada"
  | "upstream-conectado"
  | "erro";

export interface AuditEntry {
  seq: number;
  id: string;
  ts: string;
  event: AuditEvent;
  decision: AuditDecision;
  tool: string | null;
  reason: string;
  /** Chaves dos argumentos (nunca os valores). */
  argKeys: string[];
  /** Tamanho serializado dos argumentos, em bytes. */
  argBytes: number;
  /** Duração da chamada ao upstream, em ms (0 quando bloqueada antes). */
  durationMs: number;
  /** Hash da entrada anterior ("GENESIS" na primeira). */
  prevHash: string;
  /** Hash desta entrada (cobre todos os campos acima + prevHash). */
  hash: string;
}

const GENESIS = "GENESIS";

export function hashEntry(entry: Omit<AuditEntry, "hash">): string {
  const canonical = JSON.stringify({
    seq: entry.seq,
    id: entry.id,
    ts: entry.ts,
    event: entry.event,
    decision: entry.decision,
    tool: entry.tool,
    reason: entry.reason,
    argKeys: entry.argKeys,
    argBytes: entry.argBytes,
    durationMs: entry.durationMs,
    prevHash: entry.prevHash,
  });
  return createHash("sha256").update(canonical, "utf-8").digest("hex");
}

/** Log de auditoria em memória + arquivo (append-only). */
export class AuditLog {
  private entries: AuditEntry[] = [];
  private readonly filePath: string | null;

  constructor(filePath?: string) {
    this.filePath = filePath ?? null;
    if (this.filePath !== null && existsSync(this.filePath)) {
      this.loadFromFile();
    }
  }

  private loadFromFile(): void {
    if (this.filePath === null) return;
    // Teto de leitura: arquivo de auditoria gigante não estoura a
    // memória na subida (14/12, melhoria 11). Acima do teto, falha
    // fechada com erro nomeado — rotacione/arquive o JSONL.
    const raw = readFileSync(this.filePath, "utf-8");
    if (raw.length > 64 * 1024 * 1024) {
      throw new Error("arquivo de auditoria acima de 64 MB — rotacione o JSONL antes de subir");
    }
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (trimmed.length === 0) continue;
      try {
        const entry = JSON.parse(trimmed) as AuditEntry;
        if (typeof entry.seq === "number" && typeof entry.hash === "string") {
          this.entries.push(entry);
        }
      } catch {
        // Linha corrompida: não quebra o carregamento; a verificação
        // posterior (verify) sinaliza a quebra da cadeia.
        continue;
      }
    }
  }

  /** Registra uma decisão. Devolve a entrada criada. */
  record(input: {
    event: AuditEvent;
    decision: AuditDecision;
    tool?: string | null;
    reason: string;
    argKeys?: string[];
    argBytes?: number;
    durationMs?: number;
  }): AuditEntry {
    const prev = this.entries[this.entries.length - 1];
    const base: Omit<AuditEntry, "hash"> = {
      seq: this.entries.length + 1,
      id: randomUUID(),
      ts: new Date().toISOString(),
      event: input.event,
      decision: input.decision,
      tool: input.tool ?? null,
      reason: input.reason,
      argKeys: input.argKeys ?? [],
      argBytes: input.argBytes ?? 0,
      durationMs: input.durationMs ?? 0,
      prevHash: prev?.hash ?? GENESIS,
    };
    const entry: AuditEntry = { ...base, hash: hashEntry(base) };
    this.entries.push(entry);
    if (this.filePath !== null) {
      appendFileSync(this.filePath, `${JSON.stringify(entry)}\n`, "utf-8");
    }
    return entry;
  }

  /** Todas as entradas (cópia). */
  all(): AuditEntry[] {
    return [...this.entries];
  }

  /** Últimas N entradas (para o painel), com clamp finito 1..200. */
  last(n: number): AuditEntry[] {
    const limit = Number.isFinite(n) ? Math.min(200, Math.max(1, Math.floor(n))) : 100;
    return this.entries.slice(-limit);
  }

  get length(): number {
    return this.entries.length;
  }

  /** Verifica a cadeia de hashes. Devolve o resultado e o primeiro erro. */
  verify(): { ok: boolean; checked: number; error?: string } {
    let prevHash = GENESIS;
    for (const entry of this.entries) {
      if (entry.prevHash !== prevHash) {
        return { ok: false, checked: entry.seq, error: `quebra de encadeamento na entrada ${String(entry.seq)}` };
      }
      const { hash, ...rest } = entry;
      if (hashEntry(rest) !== hash) {
        return { ok: false, checked: entry.seq, error: `hash inválido na entrada ${String(entry.seq)}` };
      }
      prevHash = hash;
    }
    return { ok: true, checked: this.entries.length };
  }
}

/** Métricas agregadas do log (para o painel). */
export interface AuditMetrics {
  total: number;
  permitidos: number;
  bloqueados: number;
  porFerramenta: Record<string, { permitidos: number; bloqueados: number }>;
  porMotivo: Record<string, number>;
  bloqueiosUltimaHora: number;
}

export function computeMetrics(entries: AuditEntry[]): AuditMetrics {
  const metrics: AuditMetrics = {
    total: entries.length,
    permitidos: 0,
    bloqueados: 0,
    // Objetos sem protótipo: tool "__proto__" não polui Object.prototype
    // (auditoria 12/12).
    porFerramenta: Object.create(null) as AuditMetrics["porFerramenta"],
    porMotivo: Object.create(null) as AuditMetrics["porMotivo"],
    bloqueiosUltimaHora: 0,
  };
  const umaHoraAtras = Date.now() - 3_600_000;
  for (const entry of entries) {
    if (entry.event !== "chamada") continue;
    const bucket = (metrics.porFerramenta[entry.tool ?? "(sem ferramenta)"] ??= {
      permitidos: 0,
      bloqueados: 0,
    });
    if (entry.decision === "permitido") {
      metrics.permitidos += 1;
      bucket.permitidos += 1;
    } else {
      metrics.bloqueados += 1;
      bucket.bloqueados += 1;
      metrics.porMotivo[entry.reason] = (metrics.porMotivo[entry.reason] ?? 0) + 1;
      if (Date.parse(entry.ts) >= umaHoraAtras) metrics.bloqueiosUltimaHora += 1;
    }
  }
  return metrics;
}

/** Persiste um relatório de verificação (uso do CLI `audit verify`). */
export function writeVerificationReport(path: string, result: { ok: boolean; checked: number; error?: string }): void {
  writeFileSync(
    path,
    JSON.stringify({ ...result, verifiedAt: new Date().toISOString() }, null, 2),
    "utf-8",
  );
}
