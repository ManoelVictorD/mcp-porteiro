import { describe, expect, it } from "vitest";
import { RateLimiter } from "../ratelimit.js";

describe("rate limiting por ferramenta", () => {
  it("permite até o teto e nega acima dele", () => {
    const limiter = new RateLimiter(60_000, () => 1_000);
    for (let i = 0; i < 5; i++) {
      expect(limiter.check("ler_arquivo", 5).allowed).toBe(true);
    }
    const denied = limiter.check("ler_arquivo", 5);
    expect(denied.allowed).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("conta por ferramenta, sem contaminar outra", () => {
    const limiter = new RateLimiter(60_000, () => 1_000);
    for (let i = 0; i < 5; i++) limiter.check("a", 5);
    expect(limiter.check("b", 5).allowed).toBe(true);
  });

  it("reabre a janela depois do tempo", () => {
    let now = 1_000;
    const limiter = new RateLimiter(60_000, () => now);
    limiter.check("ler_arquivo", 1);
    expect(limiter.check("ler_arquivo", 1).allowed).toBe(false);
    now = 61_001;
    expect(limiter.check("ler_arquivo", 1).allowed).toBe(true);
  });

  it("informa chamadas restantes", () => {
    const limiter = new RateLimiter(60_000, () => 1_000);
    expect(limiter.check("x", 3).remaining).toBe(2);
    expect(limiter.check("x", 3).remaining).toBe(1);
  });
});
