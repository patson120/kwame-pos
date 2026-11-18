import { describe, expect, it } from "vitest";

import {
  AttemptLimiter,
  LOGIN_MAX_ATTEMPTS,
  LOGIN_WINDOW_MS,
} from "@/server/auth/rate-limit";

/**
 * Tests unitaires du limiteur de tentatives — anti-force brute.
 *
 * L'horloge est injectée : le comportement de la fenêtre glissante est donc
 * vérifié de façon déterministe, sans attente réelle.
 */
describe("auth — limiteur de tentatives", () => {
  it("autorise les tentatives tant que le seuil n'est pas atteint", () => {
    let now = 1_000_000;
    const limiter = new AttemptLimiter({
      maxAttempts: 3,
      windowMs: 60_000,
      now: () => now,
    });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect(limiter.check("pin:2222").allowed).toBe(true);
      limiter.recordFailure("pin:2222");
    }

    expect(limiter.check("pin:2222").allowed).toBe(false);
    now += 1;
  });

  it("indique le délai restant avant la levée du blocage", () => {
    let now = 1_000_000;
    const limiter = new AttemptLimiter({
      maxAttempts: 2,
      windowMs: 60_000,
      now: () => now,
    });

    limiter.recordFailure("a");
    limiter.recordFailure("a");

    const blocked = limiter.check("a");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(60);

    now += 20_000;
    expect(limiter.check("a").retryAfterSeconds).toBe(40);
  });

  it("libère l'identifiant quand les échecs sortent de la fenêtre", () => {
    let now = 1_000_000;
    const limiter = new AttemptLimiter({
      maxAttempts: 2,
      windowMs: 60_000,
      now: () => now,
    });

    limiter.recordFailure("a");
    limiter.recordFailure("a");
    expect(limiter.check("a").allowed).toBe(false);

    now += 60_001;
    expect(limiter.check("a").allowed).toBe(true);
  });

  it("compte chaque identifiant séparément", () => {
    const limiter = new AttemptLimiter({
      maxAttempts: 1,
      windowMs: 60_000,
      now: () => 1_000_000,
    });

    limiter.recordFailure("a");
    expect(limiter.check("a").allowed).toBe(false);
    expect(limiter.check("b").allowed).toBe(true);
  });

  it("réinitialise le compteur après une connexion réussie", () => {
    let now = 1_000_000;
    const limiter = new AttemptLimiter({
      maxAttempts: 2,
      windowMs: 60_000,
      now: () => now,
    });

    limiter.recordFailure("a");
    limiter.recordFailure("a");
    expect(limiter.check("a").allowed).toBe(false);

    limiter.reset("a");
    expect(limiter.check("a").allowed).toBe(true);

    now += 1;
  });

  it("expose les seuils retenus par le CDC (5 échecs par minute)", () => {
    expect(LOGIN_MAX_ATTEMPTS).toBe(5);
    expect(LOGIN_WINDOW_MS).toBe(60_000);
  });
});
