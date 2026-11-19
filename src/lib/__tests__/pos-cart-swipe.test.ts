import { describe, expect, it } from "vitest";

import {
  DEFAULT_SWIPE_OPTIONS,
  isHorizontalGestureCandidate,
  QUICK_DISCOUNT_BASIS_POINTS,
  resolveSwipeDirection,
} from "@/lib/pos-cart-swipe";

/**
 * Tests des **gestes du panier** — sous-lot `P3.2` (`FCT-306`, `UI-07`).
 *
 * ## Ce que ces tests verrouillent
 *
 * 1. le **swipe gauche** supprime, le **swipe droit** applique une remise
 *    rapide (`FCT-306`) ;
 * 2. un geste **vertical** (défilement) n'est **jamais** confisqué ;
 * 3. un déplacement **trop court** ou **trop lent** ne déclenche **rien** ;
 * 4. les deux remises rapides du CDC (−5 %, −10 %) sont **dans la limite**
 *    de `RG-009` (10 %) : le geste ne peut donc pas déclencher le garde-fou
 *    `AD-04`.
 */

describe("gestes du panier — détection du swipe (FCT-306)", () => {
  it("reconnaît le swipe gauche (suppression)", () => {
    expect(
      resolveSwipeDirection({ deltaX: -120, deltaY: 4, durationMs: 220 }),
    ).toBe("left");
  });

  it("reconnaît le swipe droit (remise rapide)", () => {
    expect(
      resolveSwipeDirection({ deltaX: 120, deltaY: -4, durationMs: 220 }),
    ).toBe("right");
  });

  it("ignore un déplacement trop court", () => {
    expect(
      resolveSwipeDirection({
        deltaX: DEFAULT_SWIPE_OPTIONS.thresholdPx - 1,
        deltaY: 0,
        durationMs: 200,
      }),
    ).toBe("none");
  });

  it("ignore un geste trop lent", () => {
    expect(
      resolveSwipeDirection({
        deltaX: 200,
        deltaY: 0,
        durationMs: DEFAULT_SWIPE_OPTIONS.maxDurationMs + 1,
      }),
    ).toBe("none");
  });

  it("ne confisque jamais le défilement vertical", () => {
    expect(
      resolveSwipeDirection({ deltaX: 40, deltaY: -180, durationMs: 300 }),
    ).toBe("none");
    expect(
      resolveSwipeDirection({ deltaX: -40, deltaY: 180, durationMs: 300 }),
    ).toBe("none");
  });

  it("distingue le geste horizontal du défilement vertical pendant le mouvement", () => {
    // Déplacement horizontal dominant : le geste reste envisageable.
    expect(isHorizontalGestureCandidate(60, 20)).toBe(true);
    expect(isHorizontalGestureCandidate(-60, 20)).toBe(true);

    // Déplacement vertical dominant : le geste est abandonné.
    expect(isHorizontalGestureCandidate(20, 60)).toBe(false);
    expect(isHorizontalGestureCandidate(-20, -60)).toBe(false);
  });

  it("propose les deux remises rapides du CDC, dans la limite de 10 %", () => {
    expect(QUICK_DISCOUNT_BASIS_POINTS.five).toBe(500);
    expect(QUICK_DISCOUNT_BASIS_POINTS.ten).toBe(1_000);
    expect(QUICK_DISCOUNT_BASIS_POINTS.ten).toBeLessThanOrEqual(1_000);
  });
});
