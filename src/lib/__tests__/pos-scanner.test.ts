import { describe, expect, it } from "vitest";

import {
  SCANNER_MAX_KEY_INTERVAL_MS,
  SCANNER_MIN_CODE_LENGTH,
  detectScannerBurst,
  isEditableTarget,
  shouldCaptureScannerBurst,
  type ScannerKeyEvent,
} from "@/lib/pos-scanner";

/**
 * Preuve de la détection de **douchette USB** — `FCT-303`.
 *
 * ## Ce que le test prouve
 *
 * La détection est **pure** : elle est donc testable **sans matériel**. Le
 * test rejoue des séquences de frappes représentatives :
 *
 * - une **rafale** de douchette (10–50 ms entre frappes) terminée par
 *   `Entrée` : elle **est** captée, et le code est restitué ;
 * - une **saisie lente** (frappe humaine) : elle **n'est pas** captée ;
 * - une rafale **trop courte** : elle n'est pas captée ;
 * - une rafale **non terminée** par `Entrée` : elle n'est pas captée ;
 * - une saisie humaine **précédant** un scan : le scan reste capté ;
 * - une frappe dans un **champ focalisé** : elle n'est **jamais** captée.
 *
 * Les cas « à ne pas capter » sont donc couverts explicitement, comme le
 * demande le cahier des charges : une douchette **est** un clavier, la
 * saisie manuelle doit rester possible (`NFR-07`).
 */

/**
 * Construit une séquence de frappes espacées d'un intervalle constant.
 *
 * @param text Texte frappé.
 * @param intervalMs Intervalle entre deux frappes (ms).
 * @param startAt Horodatage de la première frappe (ms).
 * @returns La séquence de frappes.
 */
function burst(text: string, intervalMs: number, startAt = 1000): ScannerKeyEvent[] {
  return Array.from(text).map((key, index) => ({
    key,
    timeStamp: startAt + index * intervalMs,
  }));
}

/**
 * Ajoute la frappe `Entrée` qui termine une rafale.
 *
 * @param events Séquence de frappes.
 * @param delayAfterLast Délai après la dernière frappe (ms).
 * @returns La séquence terminée.
 */
function terminate(
  events: readonly ScannerKeyEvent[],
  delayAfterLast = 5,
): ScannerKeyEvent[] {
  const last = events[events.length - 1];

  return [
    ...events,
    { key: "Enter", timeStamp: (last?.timeStamp ?? 0) + delayAfterLast },
  ];
}

describe("douchette USB — détection de rafale (FCT-303)", () => {
  it("capte une rafale rapide terminée par Entrée", () => {
    const events = terminate(burst("6134001234501", 20));
    const outcome = detectScannerBurst(events);

    expect(outcome.detected).toBe(true);
    expect(outcome.reason).toBe("detected");
    expect(outcome.code).toBe("6134001234501");
  });

  it("capte une rafale à la limite haute de la plage des douchettes", () => {
    const events = terminate(burst("6134001234501", SCANNER_MAX_KEY_INTERVAL_MS));
    const outcome = detectScannerBurst(events);

    expect(outcome.detected).toBe(true);
    expect(outcome.code).toBe("6134001234501");
  });

  it("ne capte pas une saisie lente (frappe humaine)", () => {
    const events = terminate(burst("6134001234501", 220));
    const outcome = detectScannerBurst(events);

    expect(outcome.detected).toBe(false);
    expect(outcome.code).toBeNull();
    expect(outcome.reason).toBe("too-slow");
  });

  it("ne capte pas une rafale trop courte", () => {
    const events = terminate(burst("1234", 15));
    const outcome = detectScannerBurst(events);

    expect(outcome.detected).toBe(false);
    expect(outcome.reason).toBe("too-short");
  });

  it("ne capte pas une rafale non terminée par Entrée", () => {
    const outcome = detectScannerBurst(burst("6134001234501", 15));

    expect(outcome.detected).toBe(false);
    expect(outcome.reason).toBe("not-terminated");
  });

  it("ne capte pas une séquence vide", () => {
    const outcome = detectScannerBurst([]);

    expect(outcome.detected).toBe(false);
    expect(outcome.reason).toBe("not-terminated");
  });

  it("ne capte pas une frappe isolée suivie d'Entrée", () => {
    const outcome = detectScannerBurst(terminate(burst("a", 10)));

    expect(outcome.detected).toBe(false);
    expect(outcome.reason).toBe("too-short");
  });

  it("capte le scan même si une saisie humaine le précède", () => {
    // Saisie humaine lente, puis rafale de douchette.
    const human = burst("Riz", 300, 1000);
    const scan = burst("6134001234501", 20, 2000);
    const outcome = detectScannerBurst(terminate([...human, ...scan]));

    expect(outcome.detected).toBe(true);
    expect(outcome.code).toBe("6134001234501");
  });

  it("reprend la rafale après une touche de contrôle", () => {
    const before = burst("Riz", 300, 1000);
    const control: ScannerKeyEvent = { key: "Shift", timeStamp: 1500 };
    const scan = burst("6134001234501", 20, 2000);
    const outcome = detectScannerBurst(
      terminate([...before, control, ...scan]),
    );

    expect(outcome.detected).toBe(true);
    expect(outcome.code).toBe("6134001234501");
  });

  it("refuse une rafale dont l'Entrée arrive trop tard", () => {
    const events = terminate(burst("6134001234501", 20), 900);
    const outcome = detectScannerBurst(events);

    expect(outcome.detected).toBe(false);
    expect(outcome.reason).toBe("too-slow");
  });

  it("respecte une longueur minimale supérieure", () => {
    const events = terminate(burst("6134001234501", 20));
    const outcome = detectScannerBurst(events, { minLength: 20 });

    expect(outcome.detected).toBe(false);
    expect(outcome.reason).toBe("too-short");
  });

  it("exige la longueur minimale par défaut", () => {
    expect(SCANNER_MIN_CODE_LENGTH).toBe(6);
  });
});

describe("douchette USB — champs de saisie (FCT-303, NFR-07)", () => {
  it("reconnaît les cibles éditables", () => {
    expect(isEditableTarget({ tagName: "INPUT" })).toBe(true);
    expect(isEditableTarget({ tagName: "TEXTAREA" })).toBe(true);
    expect(isEditableTarget({ tagName: "SELECT" })).toBe(true);
    expect(isEditableTarget({ tagName: "input" })).toBe(true);
    expect(isEditableTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  it("ne reconnaît pas les cibles non éditables", () => {
    expect(isEditableTarget(null)).toBe(false);
    expect(isEditableTarget({ tagName: "DIV" })).toBe(false);
    expect(isEditableTarget({ tagName: "BUTTON" })).toBe(false);
  });

  it("ne capture pas la frappe dans un champ focalisé", () => {
    expect(
      shouldCaptureScannerBurst({
        target: { tagName: "INPUT" },
        disabled: false,
      }),
    ).toBe(false);

    expect(
      shouldCaptureScannerBurst({
        target: { tagName: "TEXTAREA" },
        disabled: false,
      }),
    ).toBe(false);
  });

  it("capture la frappe hors champ de saisie", () => {
    expect(
      shouldCaptureScannerBurst({
        target: { tagName: "BODY" },
        disabled: false,
      }),
    ).toBe(true);

    expect(
      shouldCaptureScannerBurst({ target: null, disabled: false }),
    ).toBe(true);
  });

  it("ne capture pas quand la capture est désactivée (scanner caméra actif)", () => {
    expect(
      shouldCaptureScannerBurst({
        target: { tagName: "BODY" },
        disabled: true,
      }),
    ).toBe(false);
  });
});
