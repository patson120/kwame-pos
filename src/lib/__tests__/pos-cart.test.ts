import { describe, expect, it } from "vitest";

import {
  applyLineDiscount,
  applyQuickPercentDiscount,
  addProductToCart,
  centsToDecimalString,
  computeCartTotals,
  formatQuantityMilli,
  lineDiscountCents,
  lineSubtotalCents,
  lineTotalCents,
  parseBasisPoints,
  parseCents,
  parseQuantityMilli,
  removeLineFromCart,
  setLineNote,
  setLineQuantity,
  type CartProductInput,
  type CartState,
} from "@/lib/pos-cart";
import { QUICK_DISCOUNT_BASIS_POINTS } from "@/lib/pos-cart-swipe";

/**
 * Tests du **panier** du terminal POS — sous-lot `P3.2` (`FCT-304`,
 * `FCT-305`, `FCT-306`, `RG-014`, `RG-009`, `AD-03`, `AD-04`, `AD-05`).
 *
 * ## Ce que ces tests verrouillent
 *
 * 1. l'**ajout** d'un produit et l'**incrémentation** s'il est déjà présent
 *    (`FCT-304`) ;
 * 2. la **quantité décimale** (`RG-014` : `1.5 kg`, `0.5 L`) ;
 * 3. la remise de ligne en **FCFA** et en **%** (`FCT-305`) ;
 * 4. le **refus** d'une remise supérieure à 10 % et l'**autorisation** d'une
 *    remise exactement égale à 10 % (`RG-009`, `AD-04`) ;
 * 5. les **totaux** (sous-total, remises, total) et leur exactitude
 *    arithmétique (`AD-05`) ;
 * 6. les **gestes** : suppression à gauche, remise rapide à droite
 *    (`FCT-306`) ;
 * 7. les **cas limites** : quantité nulle ou négative, remise supérieure au
 *    total de la ligne, produits distincts, décimales.
 */

/** Produit de test : riz à 3 800 FCFA. */
const RIZ: CartProductInput = {
  productId: "prod-riz",
  name: "Riz Dinor 5kg",
  unit: "sac",
  barcode: "6134001234501",
  unitPriceCents: 380_000,
  stockLevel: "in-stock",
};

/** Produit de test : autre produit portant le même nom (2 500 FCFA). */
const HUILE: CartProductInput = {
  productId: "prod-huile",
  name: "Riz Dinor 5kg",
  unit: "bouteille",
  barcode: "6134001234502",
  unitPriceCents: 250_000,
  stockLevel: "low-stock",
};

/** Produit de test : en rupture. */
const RUPTURE: CartProductInput = {
  productId: "prod-rupture",
  name: "Huile 1L",
  unit: "bouteille",
  barcode: null,
  unitPriceCents: 100_000,
  stockLevel: "out-of-stock",
};

/** Construit un panier à partir d'une liste de produits. */
function cartOf(...products: readonly CartProductInput[]): CartState {
  return products.reduce(addProductToCart, { lines: [] });
}

describe("panier — arithmétique monétaire exacte (AD-05)", () => {
  it("convertit un prix décimal en centimes entiers", () => {
    expect(parseCents("3800")).toBe(380_000);
    expect(parseCents("3800.00")).toBe(380_000);
    expect(parseCents("3800,5")).toBe(380_050);
    expect(parseCents("0.01")).toBe(1);
  });

  it("refuse un prix illisible", () => {
    expect(parseCents("")).toBeNull();
    expect(parseCents("abc")).toBeNull();
    expect(parseCents("-100")).toBeNull();
    expect(parseCents("12.345")).toBeNull();
  });

  it("reconvertit les centimes en chaîne décimale exacte", () => {
    expect(centsToDecimalString(380_000)).toBe("3800.00");
    expect(centsToDecimalString(0)).toBe("0.00");
    expect(centsToDecimalString(1)).toBe("0.01");
    expect(centsToDecimalString(-250)).toBe("-2.50");
  });

  it("calcule un total de ligne sans flottant", () => {
    const cart = cartOf(RIZ);
    const line = cart.lines[0];

    expect(line).toBeDefined();

    if (line === undefined) {
      return;
    }

    expect(lineSubtotalCents(line)).toBe(380_000);
    expect(lineTotalCents(line)).toBe(380_000);
  });

  it("arrondit une quantité décimale au centime le plus proche", () => {
    const cart = cartOf(RIZ);
    const result = setLineQuantity(cart, RIZ.productId, 1_500);

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const line = result.state.lines[0];

    expect(line).toBeDefined();

    if (line === undefined) {
      return;
    }

    // 1,5 x 3 800,00 = 5 700,00 FCFA
    expect(lineSubtotalCents(line)).toBe(570_000);
  });
});

describe("panier — ajout et incrémentation (FCT-304)", () => {
  it("ajoute une ligne à la première sélection", () => {
    const cart = cartOf(RIZ);

    expect(cart.lines).toHaveLength(1);
    expect(computeCartTotals(cart).lineCount).toBe(1);

    const line = cart.lines[0];

    expect(line?.productId).toBe(RIZ.productId);
    expect(line?.name).toBe("Riz Dinor 5kg");
    expect(line?.quantityMilli).toBe(1_000);
    expect(line?.discount).toBeNull();
    expect(line?.note).toBe("");
  });

  it("incrémente la quantité quand le produit est déjà présent", () => {
    const cart = cartOf(RIZ, RIZ);

    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]?.quantityMilli).toBe(2_000);

    const totals = computeCartTotals(cart);

    expect(totals.subtotalCents).toBe(760_000);
    expect(totals.totalCents).toBe(760_000);
    expect(totals.lineCount).toBe(1);
  });

  it("conserve deux lignes distinctes pour deux produits distincts", () => {
    const cart = cartOf(RIZ, HUILE);

    expect(cart.lines).toHaveLength(2);
    expect(cart.lines[0]?.productId).toBe("prod-riz");
    expect(cart.lines[1]?.productId).toBe("prod-huile");

    const totals = computeCartTotals(cart);

    expect(totals.subtotalCents).toBe(630_000);
  });

  it("retire la ligne demandée", () => {
    const cart = removeLineFromCart(cartOf(RIZ, HUILE), "prod-riz");

    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]?.productId).toBe("prod-huile");
  });
});

describe("panier — quantités décimales (RG-014)", () => {
  it("lit une quantité décimale avec point ou virgule", () => {
    expect(parseQuantityMilli("1.5")).toBe(1_500);
    expect(parseQuantityMilli("1,5")).toBe(1_500);
    expect(parseQuantityMilli("0.5")).toBe(500);
    expect(parseQuantityMilli("2")).toBe(2_000);
    expect(parseQuantityMilli("0.125")).toBe(125);
  });

  it("refuse une quantité illisible ou hors plafond", () => {
    expect(parseQuantityMilli("")).toBeNull();
    expect(parseQuantityMilli("abc")).toBeNull();
    expect(parseQuantityMilli("-1")).toBeNull();
    expect(parseQuantityMilli("1000000")).toBeNull();
  });

  it("applique une quantité décimale sur une ligne", () => {
    const result = setLineQuantity(cartOf(RIZ), RIZ.productId, 1_500);

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.state.lines[0]?.quantityMilli).toBe(1_500);
    expect(computeCartTotals(result.state).totalCents).toBe(570_000);
  });

  it("formate la quantité selon la langue active", () => {
    expect(formatQuantityMilli(1_500, "fr")).toBe("1,5");
    expect(formatQuantityMilli(1_500, "en")).toBe("1.5");
    expect(formatQuantityMilli(500, "fr")).toBe("0,5");
    expect(formatQuantityMilli(1_000, "fr")).toBe("1");
  });

  it("retire la ligne quand la quantité vaut zéro", () => {
    const result = setLineQuantity(cartOf(RIZ), RIZ.productId, 0);

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.state.lines).toHaveLength(0);
  });

  it("refuse une quantité négative", () => {
    const result = setLineQuantity(cartOf(RIZ), RIZ.productId, -1_000);

    expect(result).toEqual({ ok: false, error: "invalid-quantity" });
  });

  it("refuse une quantité portant sur une ligne inconnue", () => {
    const result = setLineQuantity(cartOf(RIZ), "inconnu", 1_000);

    expect(result).toEqual({ ok: false, error: "unknown-line" });
  });
});

describe("panier — remise de ligne (FCT-305, RG-009, AD-04)", () => {
  it("applique une remise en FCFA", () => {
    const result = applyLineDiscount(cartOf(RIZ), RIZ.productId, {
      kind: "amount",
      value: "300",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const line = result.state.lines[0];

    expect(line?.discount).toEqual({ kind: "amount", amountCents: 30_000 });

    const totals = computeCartTotals(result.state);

    expect(totals.subtotalCents).toBe(380_000);
    expect(totals.discountCents).toBe(30_000);
    expect(totals.totalCents).toBe(350_000);
  });

  it("applique une remise en pourcentage", () => {
    const result = applyLineDiscount(cartOf(RIZ), RIZ.productId, {
      kind: "percent",
      value: "5",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const line = result.state.lines[0];

    expect(line?.discount).toEqual({ kind: "percent", basisPoints: 500 });

    const totals = computeCartTotals(result.state);

    expect(totals.discountCents).toBe(19_000);
    expect(totals.totalCents).toBe(361_000);
  });

  it("lit un pourcentage décimal", () => {
    expect(parseBasisPoints("7.5")).toBe(750);
    expect(parseBasisPoints("7,5")).toBe(750);
    expect(parseBasisPoints("10")).toBe(1_000);
    expect(parseBasisPoints("abc")).toBeNull();
  });

  it("refuse une remise supérieure à 10 % (`RG-009`, `AD-04`)", () => {
    const percent = applyLineDiscount(cartOf(RIZ), RIZ.productId, {
      kind: "percent",
      value: "15",
    });

    expect(percent).toEqual({ ok: false, error: "discount-requires-pin" });

    const amount = applyLineDiscount(cartOf(RIZ), RIZ.productId, {
      kind: "amount",
      value: "500",
    });

    expect(amount).toEqual({ ok: false, error: "discount-requires-pin" });
  });

  it("autorise une remise exactement égale à 10 %", () => {
    const percent = applyLineDiscount(cartOf(RIZ), RIZ.productId, {
      kind: "percent",
      value: "10",
    });

    expect(percent.ok).toBe(true);

    const amount = applyLineDiscount(cartOf(RIZ), RIZ.productId, {
      kind: "amount",
      value: "380",
    });

    expect(amount.ok).toBe(true);

    if (!amount.ok) {
      return;
    }

    const totals = computeCartTotals(amount.state);

    expect(totals.discountCents).toBe(38_000);
    expect(totals.totalCents).toBe(342_000);
  });

  it("refuse une remise supérieure au total de la ligne", () => {
    const result = applyLineDiscount(cartOf(RIZ), RIZ.productId, {
      kind: "amount",
      value: "5000",
    });

    expect(result).toEqual({ ok: false, error: "discount-exceeds-line" });
  });

  it("refuse une remise illisible", () => {
    const result = applyLineDiscount(cartOf(RIZ), RIZ.productId, {
      kind: "amount",
      value: "abc",
    });

    expect(result).toEqual({ ok: false, error: "invalid-discount" });
  });

  it("conserve la note libre de la ligne", () => {
    const cart = setLineNote(cartOf(RIZ), RIZ.productId, "  Livrer à 15 h  ");

    expect(cart.lines[0]?.note).toBe("Livrer à 15 h");
  });
});

describe("panier — gestes et remises rapides (FCT-306, AD-03)", () => {
  it("applique la remise rapide de 5 % au swipe droit", () => {
    const result = applyQuickPercentDiscount(
      cartOf(RIZ),
      RIZ.productId,
      QUICK_DISCOUNT_BASIS_POINTS.five,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.state.lines[0]?.discount).toEqual({
      kind: "percent",
      basisPoints: 500,
    });
    expect(computeCartTotals(result.state).totalCents).toBe(361_000);
  });

  it("applique la remise rapide de 10 %", () => {
    const result = applyQuickPercentDiscount(
      cartOf(RIZ),
      RIZ.productId,
      QUICK_DISCOUNT_BASIS_POINTS.ten,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(computeCartTotals(result.state).totalCents).toBe(342_000);
  });

  it("n'augmente jamais le prix : une remise supérieure est conservée", () => {
    const withTen = applyQuickPercentDiscount(
      cartOf(RIZ),
      RIZ.productId,
      QUICK_DISCOUNT_BASIS_POINTS.ten,
    );

    expect(withTen.ok).toBe(true);

    if (!withTen.ok) {
      return;
    }

    const result = applyQuickPercentDiscount(
      withTen.state,
      RIZ.productId,
      QUICK_DISCOUNT_BASIS_POINTS.five,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.state.lines[0]?.discount).toEqual({
      kind: "percent",
      basisPoints: 1_000,
    });
    expect(computeCartTotals(result.state).totalCents).toBe(342_000);
  });

  it("refuse une remise rapide supérieure à 10 %", () => {
    const result = applyQuickPercentDiscount(cartOf(RIZ), RIZ.productId, 1_500);

    expect(result).toEqual({ ok: false, error: "discount-requires-pin" });
  });

  it("supprime la ligne sans aucune validation PIN (`AD-03`)", () => {
    const cart = removeLineFromCart(cartOf(RIZ, HUILE), RIZ.productId);

    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]?.productId).toBe("prod-huile");
  });

  it("calcule la remise effective d'une ligne", () => {
    const result = applyLineDiscount(cartOf(RIZ), RIZ.productId, {
      kind: "percent",
      value: "5",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const line = result.state.lines[0];

    expect(line).toBeDefined();

    if (line === undefined) {
      return;
    }

    expect(lineDiscountCents(line)).toBe(19_000);
  });
});

describe("panier — totaux et ruptures (RG-003)", () => {
  it("cumule les totaux de plusieurs lignes", () => {
    const cart = cartOf(RIZ, HUILE);
    const totals = computeCartTotals(cart);

    expect(totals.lineCount).toBe(2);
    expect(totals.subtotalCents).toBe(630_000);
    expect(totals.discountCents).toBe(0);
    expect(totals.totalCents).toBe(630_000);
  });

  it("porte l'état de stock de la ligne (rupture signalée)", () => {
    const cart = cartOf(RUPTURE);

    expect(cart.lines[0]?.stockLevel).toBe("out-of-stock");
    // La ligne reste utilisable : le stock n'est décrémenté qu'en `P3.8`.
    expect(computeCartTotals(cart).totalCents).toBe(100_000);
  });
});

describe("panier — fluidité de l'ajout (NFR-01, CTX-08)", () => {
  it("ajoute au panier en moins de 100 ms", () => {
    const durations: number[] = [];

    for (let index = 0; index < 200; index += 1) {
      const startedAt = performance.now();
      const cart = addProductToCart({ lines: [] }, RIZ);
      durations.push(performance.now() - startedAt);

      expect(cart.lines).toHaveLength(1);
    }

    const sorted = [...durations].sort((left, right) => left - right);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;

    // Budget du CDC : l'ajout au panier doit rester **sous 100 ms** (`NFR-01`).
    expect(median).toBeLessThan(100);
  });
});
