/**
 * Rate limiting por ferramenta (baseline M2).
 *
 * Janela deslizante simples em memória: cada ferramenta tem um teto de
 * chamadas por minuto. Acima do teto, a chamada é negada com 429 e o
 * bloqueio é auditado — o agente que dispara em loop não derruba o
 * upstream nem inunda o log.
 */

export interface RateLimitResult {
  allowed: boolean;
  /** Chamadas restantes nesta janela (0 quando negado). */
  remaining: number;
  /** Segundos até a janela reabrir (0 quando permitido). */
  retryAfterSeconds: number;
}

export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(windowMs = 60_000, now: () => number = Date.now) {
    this.windowMs = windowMs;
    this.now = now;
  }

  check(key: string, maxPerWindow: number): RateLimitResult {
    const now = this.now();
    const cutoff = now - this.windowMs;
    const history = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (history.length >= maxPerWindow) {
      const oldest = history[0] ?? now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + this.windowMs - now) / 1000),
      );
      this.hits.set(key, history);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }
    history.push(now);
    this.hits.set(key, history);
    return { allowed: true, remaining: maxPerWindow - history.length, retryAfterSeconds: 0 };
  }

  /** Quantas chamadas da chave estão na janela atual (para testes/painel). */
  count(key: string): number {
    const cutoff = this.now() - this.windowMs;
    return (this.hits.get(key) ?? []).filter((t) => t > cutoff).length;
  }

  reset(): void {
    this.hits.clear();
  }
}
