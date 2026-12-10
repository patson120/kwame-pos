import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  discountRateForDays,
  EXPIRY_ALERT_THRESHOLD_DAYS,
  EXPIRY_DISCOUNT_SCALE,
  isWithinExpiryAlertWindow,
} from "@/lib/expiry-discount";
import { suggestExpiryDiscount } from "@/server/stock/expiry";

/**
 * Épinglage de l'**échelle de remise** — sous-lot `P8.2` — `RG-007`.
 *
 * ## Pourquoi ce fichier existe
 *
 * La preuve d'exécution `P23` (`batch-scenario-proof.test.ts`) asserte les
 * taux **relativement à une ancre** : elle prouve que l'échelle est bien
 * appliquée aux lots du seed, mais elle ne **fige** pas les paliers.
 *
 * Or l'échelle est un **choix de l'application** : le CDC impose l'alerte à
 * 30 jours (`RG-007`), pas le taux. Une dérive de l'échelle (un palier
 * déplacé, un taux modifié) ne serait donc vue par **aucune** preuve.
 *
 * Ce fichier la fige par des **valeurs absolues** : chaque frontière de
 * l'échelle est asserte par son **jour** et par son **taux**, en clair.
 * Il ne dépend d'aucune date, d'aucune base et d'aucun horloge : il est
 * vert aujourd'hui et dans six mois.
 *
 * ## L'échelle épinglée
 *
 * | Délai restant | Remise conseillée |
 * | :--- | ---: |
 * | `≤ 7 j` | **30 %** |
 * | `≤ 15 j` | **20 %** |
 * | `≤ 30 j` | **10 %** |
 * | `> 30 j` | aucune suggestion |
 *
 * Les frontières sont vérifiées **des deux côtés** (`7` et `8`, `15` et
 * `16`, `30` et `31`) : un palier qui glisserait d'un jour serait vu.
 */

/** Une frontière de l'échelle : le délai restant et le taux attendu. */
interface ScaleCase {
  /** Délai restant, en jours. */
  readonly days: number;
  /** Taux de remise attendu, en pourcentage (`null` = aucune suggestion). */
  readonly rate: number | null;
}

/**
 * L'échelle, épinglée par ses **frontières**.
 *
 * Les valeurs sont **absolues** : ce tableau est la référence du dépôt.
 */
const PINNED_SCALE: readonly ScaleCase[] = [
  { days: 0, rate: 30 },
  { days: 7, rate: 30 },
  { days: 8, rate: 20 },
  { days: 15, rate: 20 },
  { days: 16, rate: 10 },
  { days: 30, rate: 10 },
  { days: 31, rate: null },
];

/** Prix de vente des calculs de suggestion (FCFA). */
const SELL_PRICE = new Prisma.Decimal(400);

/** Prix d'achat des calculs de suggestion (FCFA) — le plancher. */
const COST_PRICE = new Prisma.Decimal(250);

describe("echelle de remise sur peremption — RG-007 (echelle epinglee)", () => {
  it("fige le seuil d'alerte a 30 jours", () => {
    expect(EXPIRY_ALERT_THRESHOLD_DAYS).toBe(30);
  });

  it("fige les trois paliers de l'echelle", () => {
    expect(EXPIRY_DISCOUNT_SCALE).toEqual([
      { maxDays: 7, rate: 30 },
      { maxDays: 15, rate: 20 },
      { maxDays: 30, rate: 10 },
    ]);
  });

  it.each(PINNED_SCALE)(
    "associe au delai de $days jour(s) un taux de $rate %",
    ({ days, rate }) => {
      expect(discountRateForDays(days)).toBe(rate);
    },
  );

  it.each(PINNED_SCALE)(
    "applique au delai de $days jour(s) la fenetre d'alerte J-30",
    ({ days }) => {
      const withinWindow = days >= 0 && days <= EXPIRY_ALERT_THRESHOLD_DAYS;

      expect(isWithinExpiryAlertWindow(days)).toBe(withinWindow);
    },
  );

  it("refuse tout taux hors echelle", () => {
    expect(discountRateForDays(31)).toBeNull();
    expect(discountRateForDays(365)).toBeNull();
    expect(discountRateForDays(Number.NaN)).toBeNull();
    expect(discountRateForDays(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("calcule un prix conseille exact a chaque palier", () => {
    // 400 x 70 % = 280 · 400 x 80 % = 320 · 400 x 90 % = 360.
    const at7 = suggestExpiryDiscount(7, SELL_PRICE, COST_PRICE);
    const at15 = suggestExpiryDiscount(15, SELL_PRICE, COST_PRICE);
    const at30 = suggestExpiryDiscount(30, SELL_PRICE, COST_PRICE);

    expect(at7.rate).toBe(30);
    expect(at7.isProfitable).toBe(true);
    expect(at7.suggestedPrice).toBe("280");

    expect(at15.rate).toBe(20);
    expect(at15.isProfitable).toBe(true);
    expect(at15.suggestedPrice).toBe("320");

    expect(at30.rate).toBe(10);
    expect(at30.isProfitable).toBe(true);
    expect(at30.suggestedPrice).toBe("360");
  });

  it("ne propose aucun taux hors fenetre d'alerte", () => {
    const beyond = suggestExpiryDiscount(31, SELL_PRICE, COST_PRICE);

    expect(beyond.rate).toBeNull();
    expect(beyond.isProfitable).toBe(false);
    expect(beyond.suggestedPrice).toBeNull();
    expect(beyond.sellPrice).toBe("400");
    expect(beyond.costPrice).toBe("250");
  });

  it("refuse une remise qui ferait passer le prix sous le prix d'achat", () => {
    // Vente 300 FCFA, achat 290 FCFA : la remise de 30 % (210 FCFA) serait
    // une vente a perte.
    const unprofitable = suggestExpiryDiscount(
      7,
      new Prisma.Decimal(300),
      new Prisma.Decimal(290),
    );

    expect(unprofitable.rate).toBeNull();
    expect(unprofitable.isProfitable).toBe(false);
    expect(unprofitable.suggestedPrice).toBeNull();
    expect(unprofitable.costPrice).toBe("290");
  });

  it("accepte une remise qui laisse le prix au-dessus du prix d'achat", () => {
    // Vente 300 FCFA, achat 200 FCFA : la remise de 30 % (210 FCFA) reste
    // rentable.
    const profitable = suggestExpiryDiscount(
      7,
      new Prisma.Decimal(300),
      new Prisma.Decimal(200),
    );

    expect(profitable.rate).toBe(30);
    expect(profitable.isProfitable).toBe(true);
    expect(profitable.suggestedPrice).toBe("210");
  });
});
