import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Tests du retour sensoriel du terminal — `UI-05` (haptique) et `UI-06`
 * (sonore).
 *
 * Le moteur est **ponctuel** (Web Audio API + `navigator.vibrate`) : il est
 * donc testable en remplaçant les deux API du navigateur par des doublures.
 *
 * ## Ce qui est vérifié
 *
 * - les **durées de vibration** imposées par le CDC : **50 ms** sur l'ajout,
 *   **double** vibration sur erreur (`UI-05`) ;
 * - le **respect de l'interrupteur ON/OFF** : son coupé = aucun oscillateur,
 *   vibreur coupé = aucun appel à `navigator.vibrate` (`UI-06`) ;
 * - le **caractère non bloquant** du retour sensoriel : une API défaillante
 *   ne doit jamais faire échouer l'action métier.
 */

/** Doublure d'`AudioContext` — compte les oscillateurs créés. */
class FakeAudioContext {
  /** Nombre d'oscillateurs créés. */
  static created = 0;

  /** État du contexte (`running` : pas de reprise nécessaire). */
  readonly state = "running";

  /** Horloge du contexte. */
  readonly currentTime = 0;

  /** Sortie audio (sans effet). */
  readonly destination = {};

  /**
   * Crée un oscillateur.
   *
   * @returns L'oscillateur doublure.
   */
  createOscillator(): {
    type: string;
    frequency: { setValueAtTime: () => void };
    connect: () => void;
    start: () => void;
    stop: () => void;
  } {
    FakeAudioContext.created += 1;

    return {
      type: "sine",
      frequency: { setValueAtTime: () => undefined },
      connect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
    };
  }

  /**
   * Crée une enveloppe de gain.
   *
   * @returns L'enveloppe doublure.
   */
  createGain(): {
    gain: {
      setValueAtTime: () => void;
      exponentialRampToValueAtTime: () => void;
    };
    connect: () => void;
  } {
    return {
      gain: {
        setValueAtTime: () => undefined,
        exponentialRampToValueAtTime: () => undefined,
      },
      connect: () => undefined,
    };
  }

  /**
   * Reprise du contexte (sans effet).
   *
   * @returns Une promesse résolue.
   */
  resume(): Promise<void> {
    return Promise.resolve();
  }
}

/** Appels de vibration enregistrés. */
let vibrationCalls: number[][] = [];

beforeEach(() => {
  vibrationCalls = [];
  FakeAudioContext.created = 0;

  vi.stubGlobal("navigator", {
    vibrate: (pattern: number[]) => {
      vibrationCalls.push([...pattern]);

      return true;
    },
  });

  vi.stubGlobal("window", {
    AudioContext: FakeAudioContext,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("retour sensoriel du terminal (UI-05, UI-06)", () => {
  it("vibre 50 ms sur l'ajout au panier (`UI-05`)", async () => {
    const { POS_VIBRATION_PATTERNS, playPosFeedback, toVibrationPattern } =
      await import("@/lib/pos-feedback");

    expect(POS_VIBRATION_PATTERNS.add.pulses).toEqual([50]);
    expect(POS_VIBRATION_PATTERNS["scan-success"].pulses).toEqual([50]);
    expect(toVibrationPattern(POS_VIBRATION_PATTERNS.add)).toEqual([50]);

    playPosFeedback("add", { soundEnabled: false, hapticsEnabled: true });

    expect(vibrationCalls).toEqual([[50]]);
  });

  it("vibre **deux fois** sur erreur (`UI-05`)", async () => {
    const { POS_VIBRATION_PATTERNS, playPosFeedback, toVibrationPattern } =
      await import("@/lib/pos-feedback");

    const pattern = POS_VIBRATION_PATTERNS.error;

    // Une **double** vibration : deux impulsions séparées par une pause.
    expect(pattern.pulses).toHaveLength(2);
    expect(pattern.pauseMs).toBeGreaterThan(0);

    // La Web API reçoit bien : impulsion, pause, impulsion.
    expect(toVibrationPattern(pattern)).toEqual([
      pattern.pulses[0],
      pattern.pauseMs,
      pattern.pulses[1],
    ]);

    playPosFeedback("error", { soundEnabled: false, hapticsEnabled: true });

    expect(vibrationCalls).toHaveLength(1);
    expect(vibrationCalls[0]).toEqual(toVibrationPattern(pattern));
  });

  it("joue un bip sur scan et sur ajout (`UI-06`)", async () => {
    const { POS_TONE_RECIPES, playPosFeedback } = await import("@/lib/pos-feedback");

    expect(POS_TONE_RECIPES["scan-success"].frequencies.length).toBe(1);
    expect(POS_TONE_RECIPES.add.frequencies.length).toBe(1);
    // L'alerte d'erreur est un motif **distinct** : le caissier la distingue
    // du bip de succès à l'oreille.
    expect(POS_TONE_RECIPES.error.frequencies.length).toBeGreaterThan(1);

    playPosFeedback("scan-success", {
      soundEnabled: true,
      hapticsEnabled: false,
    });

    expect(FakeAudioContext.created).toBe(1);
    expect(vibrationCalls).toHaveLength(0);
  });

  it("ne joue **ni** bip **ni** vibration quand les deux sont coupés", async () => {
    const { playPosFeedback } = await import("@/lib/pos-feedback");

    playPosFeedback("add", { soundEnabled: false, hapticsEnabled: false });

    expect(FakeAudioContext.created).toBe(0);
    expect(vibrationCalls).toHaveLength(0);
  });

  it("coupe le son sans couper la vibration, et l'inverse", async () => {
    const { playPosFeedback } = await import("@/lib/pos-feedback");

    playPosFeedback("add", { soundEnabled: false, hapticsEnabled: true });

    expect(FakeAudioContext.created).toBe(0);
    expect(vibrationCalls).toEqual([[50]]);

    vi.resetModules();

    const reloaded = await import("@/lib/pos-feedback");

    reloaded.playPosFeedback("add", {
      soundEnabled: true,
      hapticsEnabled: false,
    });

    expect(vibrationCalls).toHaveLength(1);
    expect(FakeAudioContext.created).toBeGreaterThan(0);
  });

  it("ne lève jamais quand l'API de vibration est défaillante (`UI-06`)", async () => {
    vi.stubGlobal("navigator", {
      vibrate: () => {
        throw new Error("vibration indisponible");
      },
    });

    const { playPosFeedback } = await import("@/lib/pos-feedback");

    expect(() => {
      playPosFeedback("error", {
        soundEnabled: true,
        hapticsEnabled: true,
      });
    }).not.toThrow();
  });

  it("ne lève jamais quand le poste n'a pas de sortie sonore", async () => {
    vi.stubGlobal("window", {});

    const { playPosFeedback } = await import("@/lib/pos-feedback");

    expect(() => {
      playPosFeedback("scan-success", {
        soundEnabled: true,
        hapticsEnabled: true,
      });
    }).not.toThrow();

    expect(vibrationCalls).toEqual([[50]]);
  });
});
