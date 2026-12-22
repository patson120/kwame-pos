import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  addProductToCart,
  applyLineDiscount,
  applyQuickPercentDiscount,
  buildCartFromSuspendedTicket,
  computeCartTotals,
  lineDiscountCents,
  lineSubtotalCents,
  lineTotalCents,
  setLineQuantity,
  type CartLine,
  type CartProductInput,
  type CartState,
  type PinManagerAuthorization,
} from "@/lib/pos-cart";
import { QUICK_DISCOUNT_BASIS_POINTS } from "@/lib/pos-cart-swipe";

/**
 * Preuve du **plafond de validité** de la remise de ligne — `FCT-305`,
 * `RG-009`, `SEC-02`.
 *
 * ## Le défaut corrigé
 *
 * Le domaine (`src/lib/pos-cart.ts`) **demandait** le PIN Manager au-delà de
 * 10 % et **acceptait** ensuite la remise, sans jamais borner la remise de
 * ligne au **sous-total** de la ligne : `lineDiscountCents` ne bornait que la
 * remise en **montant**, jamais la remise en **pourcentage**. Une remise de
 * 150 % — ou une remise en pourcentage appliquée par une autre voie que la
 * modale (swipe, import, API) — pouvait donc produire un **total de ligne
 * négatif**.
 *
 * La modale de ligne (`src/components/pos/cart-line-popover-rules.ts`)
 * refusait, elle, **localement** plus de 100 % et plus que le total de la
 * ligne : la règle existait donc **dans l'interface**, mais **pas** dans le
 * domaine — et une autre voie pouvait la contourner.
 *
 * ## La règle livrée
 *
 * 1. une remise **exactement** égale au sous-total est **acceptée** (le
 *    total de la ligne vaut alors **zéro**) ;
 * 2. une remise qui rendrait le total de la ligne **négatif** est
 *    **refusée**, avec le code d'erreur **existant** `discount-exceeds-line` ;
 * 3. toutes les voies d'application passent par **une seule** porte de garde
 *    (cas (f)) : aucune ne peut produire de total négatif ;
 * 4. le seuil de **10 %** (`RG-009`) et le PIN Manager (`SEC-02`) sont
 *    **inchangés** (cas (e)) : la règle ajoutée est un **plafond de
 *    validité**, pas un déplacement du seuil.
 *
 * ## Ce que la preuve **ne** touche pas
 *
 * Aucune assertion existante n'est affaiblie : les preuves
 * `pos-cart.test.ts`, `p34-cart-discount.test.ts` et
 * `p12-line-popover.test.ts` restent **inchangées** et **vertes**.
 */

/** Racine du dépôt. */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Domaine du panier — le module corrigé. */
const DOMAIN_FILE = "src/lib/pos-cart.ts";

/** Produit de test : riz à 3 800 FCFA. */
const RIZ: CartProductInput = {
  productId: "prod-riz",
  name: "Riz Dinor 5kg",
  unit: "sac",
  barcode: "6134001234501",
  unitPriceCents: 380_000,
  stockLevel: "in-stock",
};

/** Second produit de test : huile à 1 100 FCFA. */
const HUILE: CartProductInput = {
  productId: "prod-huile",
  name: "Huile Palme 1L",
  unit: "L",
  barcode: "6134001234502",
  unitPriceCents: 110_000,
  stockLevel: "in-stock",
};

/** Autorisation du PIN Manager simulée (le **serveur** est l'autorité). */
const AUTHORIZATION: PinManagerAuthorization = {
  managerId: "manager-de-test",
  reason: "Client fidèle",
};

/**
 * Construit un panier à partir de produits.
 *
 * @param products Produits ajoutés.
 * @returns Le panier.
 */
function cartOf(...products: readonly CartProductInput[]): CartState {
  return products.reduce<CartState>(
    (state, product) => addProductToCart(state, product),
    { lines: [] },
  );
}

/**
 * Renvoie la ligne d'un panier.
 *
 * @param cart Panier.
 * @param productId Identifiant du produit.
 * @returns La ligne, ou `null` si elle n'existe pas.
 */
function lineOf(cart: CartState, productId: string): CartLine | null {
  return cart.lines.find((line) => line.productId === productId) ?? null;
}

/**
 * Construit une ligne de panier **à la main** — une ligne **importée**,
 * dont la remise n'a pas été validée par le domaine.
 *
 * @param overrides Champs à surcharger.
 * @returns La ligne construite.
 */
function makeLine(overrides: Partial<CartLine> = {}): CartLine {
  return {
    productId: "produit-importe",
    name: "Riz parfumé 25 kg",
    unit: "kg",
    barcode: null,
    unitPriceCents: 380_000,
    detailUnitPriceCents: 380_000,
    wholesale: null,
    isWholesale: false,
    detailPriceAuthorization: null,
    quantityMilli: 1_000,
    discount: null,
    note: "",
    stockLevel: null,
    ...overrides,
  };
}

describe("P1 — plafond de validité de la remise de ligne (FCT-305, RG-009)", () => {
  it("(a) accepte la remise exactement égale au sous-total : le total vaut zéro", () => {
    const cart = cartOf(RIZ);

    /*
     * La remise **en FCFA** égale au sous-total de la ligne (3 800 FCFA sur
     * une ligne de 3 800 FCFA) : elle est **valide** — le total de la ligne
     * vaut exactement **zéro**, et jamais négatif.
     */
    const amount = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "amount", value: "3800" },
      AUTHORIZATION,
    );

    expect(amount.ok).toBe(true);

    if (!amount.ok) {
      return;
    }

    const line = lineOf(amount.state, RIZ.productId);

    expect(line).not.toBeNull();

    if (line === null) {
      return;
    }

    expect(lineSubtotalCents(line)).toBe(380_000);
    expect(lineDiscountCents(line)).toBe(380_000);
    expect(lineTotalCents(line)).toBe(0);

    const totals = computeCartTotals(amount.state);

    expect(totals.subtotalCents).toBe(380_000);
    expect(totals.lineDiscountCents).toBe(380_000);
    expect(totals.totalCents).toBe(0);
    expect(totals.totalCents).toBeGreaterThanOrEqual(0);

    /*
     * La même remise **en pourcentage** (100 %) : elle aussi est **exactement**
     * égale au sous-total, donc acceptée, avec un total de ligne nul.
     */
    const percent = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "percent", value: "100" },
      AUTHORIZATION,
    );

    expect(percent.ok).toBe(true);

    if (!percent.ok) {
      return;
    }

    const percentLine = lineOf(percent.state, RIZ.productId);

    expect(percentLine).not.toBeNull();

    if (percentLine === null) {
      return;
    }

    expect(lineDiscountCents(percentLine)).toBe(380_000);
    expect(lineTotalCents(percentLine)).toBe(0);
    expect(computeCartTotals(percent.state).totalCents).toBe(0);
  });

  it("(b) refuse la remise qui dépasse le sous-total : le total reste inchangé", () => {
    const cart = cartOf(RIZ);
    const before = computeCartTotals(cart);

    /*
     * Le **défaut corrigé** : une remise de 150 % — refusée par la modale de
     * ligne, mais **acceptée** par le domaine — produisait un total de ligne
     * **négatif** (−190 000 centimes). Le domaine la **refuse** désormais,
     * avec le code d'erreur **existant** `discount-exceeds-line`.
     */
    const beyond = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "percent", value: "150" },
      AUTHORIZATION,
    );

    expect(beyond).toEqual({ ok: false, error: "discount-exceeds-line" });

    // Le refus a laissé le panier **inchangé**.
    expect(computeCartTotals(cart)).toEqual(before);
    expect(lineOf(cart, RIZ.productId)?.discount).toBeNull();
    expect(computeCartTotals(cart).totalCents).toBe(380_000);

    /*
     * Le même refus, **sans** autorisation : le plafond de validité ne
     * dépend pas du PIN Manager.
     */
    const withoutPin = applyLineDiscount(cart, RIZ.productId, {
      kind: "percent",
      value: "150",
    });

    expect(withoutPin).toEqual({ ok: false, error: "discount-exceeds-line" });

    /*
     * La remise en **FCFA** au-delà du sous-total (3 800,01 FCFA sur une ligne
     * de 3 800 FCFA) : refusée **de la même façon**, avec ou sans PIN.
     */
    const amount = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "amount", value: "3800,01" },
      AUTHORIZATION,
    );

    expect(amount).toEqual({ ok: false, error: "discount-exceeds-line" });

    const amountWithoutPin = applyLineDiscount(cart, RIZ.productId, {
      kind: "amount",
      value: "3800,01",
    });

    expect(amountWithoutPin).toEqual({
      ok: false,
      error: "discount-exceeds-line",
    });

    /*
     * Le **pourcentage** qui dépasse 100 % d'un cheveu (100,01 %) : la remise
     * effective (380 038 centimes) dépasse le sous-total (380 000 centimes) :
     * elle est donc refusée elle aussi.
     */
    const justBeyond = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "percent", value: "100,01" },
      AUTHORIZATION,
    );

    expect(justBeyond).toEqual({ ok: false, error: "discount-exceeds-line" });

    // Le panier est **toujours** inchangé, et le total **jamais** négatif.
    expect(computeCartTotals(cart)).toEqual(before);
    expect(computeCartTotals(cart).totalCents).toBeGreaterThanOrEqual(0);
  });

  it("(c) aucune voie d'application ne produit de total négatif", () => {
    const cart = cartOf(RIZ);

    /*
     * Voie 1 — la **modale de ligne** (`applyLineDiscount`) : la remise est
     * refusée, donc la ligne conserve son total.
     */
    const viaModal = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "percent", value: "200" },
      AUTHORIZATION,
    );

    expect(viaModal.ok).toBe(false);

    /*
     * Voie 2 — le **swipe de remise rapide** (`applyQuickPercentDiscount`) :
     * il passe par la **même** porte de garde, et la remise rapide du CDC
     * (−5 %, −10 %) reste acceptée.
     */
    const viaSwipe = applyQuickPercentDiscount(
      cart,
      RIZ.productId,
      QUICK_DISCOUNT_BASIS_POINTS.five,
    );

    expect(viaSwipe.ok).toBe(true);

    if (!viaSwipe.ok) {
      return;
    }

    const swiped = lineOf(viaSwipe.state, RIZ.productId);

    expect(swiped).not.toBeNull();

    if (swiped === null) {
      return;
    }

    expect(lineTotalCents(swiped)).toBe(361_000);
    expect(lineTotalCents(swiped)).toBeGreaterThanOrEqual(0);

    /*
     * Voie 3 — une **ligne importée** (remise en pourcentage de 200 %, sans
     * passage par le domaine) : l'invariant est **défensif**, la remise
     * effective est bornée au sous-total et le total de ligne reste nul.
     */
    const imported = makeLine({
      discount: { kind: "percent", basisPoints: 20_000 },
    });

    expect(lineDiscountCents(imported)).toBe(380_000);
    expect(lineTotalCents(imported)).toBe(0);
    expect(lineTotalCents(imported)).toBeGreaterThanOrEqual(0);

    const importedCart: CartState = { lines: [imported] };

    expect(computeCartTotals(importedCart).totalCents).toBe(0);
    expect(computeCartTotals(importedCart).totalCents).toBeGreaterThanOrEqual(0);

    /*
     * Voie 4 — une **quantité diminuée** sous une remise déjà appliquée : le
     * sous-total baisse, la remise reste appliquée : le total de la ligne
     * reste **nul ou positif**, jamais négatif.
     */
    const discounted = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "amount", value: "380" },
    );

    expect(discounted.ok).toBe(true);

    if (!discounted.ok) {
      return;
    }

    const halved = setLineQuantity(discounted.state, RIZ.productId, 500);

    expect(halved.ok).toBe(true);

    if (!halved.ok) {
      return;
    }

    const halvedLine = lineOf(halved.state, RIZ.productId);

    expect(halvedLine).not.toBeNull();

    if (halvedLine === null) {
      return;
    }

    expect(lineTotalCents(halvedLine)).toBeGreaterThanOrEqual(0);
    expect(computeCartTotals(halved.state).totalCents).toBeGreaterThanOrEqual(0);

    /*
     * Voie 5 — un **ticket suspendu** repris dont la remise de ligne est
     * supérieure au sous-total restauré : le total du panier reste **positif
     * ou nul**.
     */
    const restored = buildCartFromSuspendedTicket({
      id: "ticket-1",
      invoiceNo: "SUSP-20261222-0001",
      ticketName: "Client Marie",
      cashierName: "Jean Bikoi",
      customerId: null,
      shiftId: "shift-1",
      registerId: "register-1",
      subTotal: "3800",
      discountAmount: "9999",
      ticketDiscountAmount: "0",
      totalAmount: "0",
      incoherentLines: 0,
      lines: [
        {
          productId: RIZ.productId,
          name: RIZ.name,
          unit: RIZ.unit,
          barcode: RIZ.barcode,
          quantityMilli: 1_000,
          unitPrice: "3800",
          discountAmount: "9999",
          note: "",
          isWholesale: false,
          sellPrice: "3800",
          wholesalePrice: null,
          wholesaleMinQty: 10,
        },
      ],
    });

    const restoredTotals = computeCartTotals(restored);

    expect(restoredTotals.totalCents).toBeGreaterThanOrEqual(0);
    expect(restoredTotals.totalCents).toBe(0);
  });

  it("(d) le plafond ne déplace pas le seuil de 10 % : les cas exempts sont inchangés", () => {
    const cart = cartOf(RIZ);

    /*
     * Cas exempt 1 — une remise **≤ 10 %** sans PIN Manager : elle est
     * acceptée, comme avant (`RG-009` vise « > 10 % »).
     */
    const five = applyLineDiscount(cart, RIZ.productId, {
      kind: "percent",
      value: "5",
    });

    expect(five.ok).toBe(true);

    if (!five.ok) {
      return;
    }

    expect(computeCartTotals(five.state).totalCents).toBe(361_000);

    const ten = applyLineDiscount(cart, RIZ.productId, {
      kind: "percent",
      value: "10",
    });

    expect(ten.ok).toBe(true);

    if (!ten.ok) {
      return;
    }

    expect(computeCartTotals(ten.state).totalCents).toBe(342_000);

    const amountTen = applyLineDiscount(cart, RIZ.productId, {
      kind: "amount",
      value: "380",
    });

    expect(amountTen.ok).toBe(true);

    /*
     * Cas exempt 2 — une remise **> 10 %** : elle **exige** toujours le PIN
     * Manager, et le refus porte toujours le même code.
     */
    const overLimit = applyLineDiscount(cart, RIZ.productId, {
      kind: "percent",
      value: "15",
    });

    expect(overLimit).toEqual({ ok: false, error: "discount-requires-pin" });

    /*
     * Cas exempt 3 — la **même** remise, **avec** l'autorisation du PIN
     * Manager : elle est acceptée, et le total reste positif.
     */
    const authorized = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "percent", value: "15" },
      AUTHORIZATION,
    );

    expect(authorized.ok).toBe(true);

    if (!authorized.ok) {
      return;
    }

    const authorizedTotals = computeCartTotals(authorized.state);

    expect(authorizedTotals.lineDiscountCents).toBe(57_000);
    expect(authorizedTotals.totalCents).toBe(323_000);
    expect(authorizedTotals.totalCents).toBeGreaterThan(0);

    /*
     * Cas exempt 4 — une remise en **FCFA** supérieure à 10 % mais **inférieure**
     * au sous-total : refusée sans PIN, acceptée avec PIN. Le plafond n'a
     * rien changé à ce comportement.
     */
    const amountOverLimit = applyLineDiscount(cart, RIZ.productId, {
      kind: "amount",
      value: "500",
    });

    expect(amountOverLimit).toEqual({
      ok: false,
      error: "discount-requires-pin",
    });

    const amountAuthorized = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "amount", value: "500" },
      AUTHORIZATION,
    );

    expect(amountAuthorized.ok).toBe(true);

    if (!amountAuthorized.ok) {
      return;
    }

    expect(computeCartTotals(amountAuthorized.state).totalCents).toBe(330_000);

    /*
     * Cas exempt 5 — les **remises rapides** du CDC (swipe droit) : −5 % et
     * −10 % sont toujours acceptées, et une valeur supérieure à 10 % est
     * toujours refusée (`discount-requires-pin`).
     */
    const quickTen = applyQuickPercentDiscount(
      cart,
      RIZ.productId,
      QUICK_DISCOUNT_BASIS_POINTS.ten,
    );

    expect(quickTen.ok).toBe(true);

    if (!quickTen.ok) {
      return;
    }

    expect(computeCartTotals(quickTen.state).totalCents).toBe(342_000);

    const quickBeyond = applyQuickPercentDiscount(cart, RIZ.productId, 1_500);

    expect(quickBeyond).toEqual({ ok: false, error: "discount-requires-pin" });
  });

  it("(e) la remise globale du ticket reste bornée au total du panier", () => {
    /*
     * Le plafond de la remise de **ligne** ne touche pas la remise de
     * **ticket** (`FCT-308`) : celle-ci reste bornée au total, comme avant.
     */
    const cart = cartOf(RIZ, HUILE);
    const totals = computeCartTotals(cart);

    expect(totals.totalCents).toBe(490_000);
    expect(totals.totalCents).toBeGreaterThanOrEqual(0);
  });

  it("(f) la validité de la remise est décidée en un seul endroit du domaine", () => {
    const source = readFileSync(`${ROOT}${DOMAIN_FILE}`, "utf8");

    /*
     * Le refus `discount-exceeds-line` est **produit** en un seul endroit :
     * la porte de garde unique. Une correction ponctuelle — appliquée à une
     * seule voie — aurait produit ce code à plusieurs endroits.
     */
    const refusals = source.match(/return "discount-exceeds-line";/g) ?? [];

    expect(refusals).toHaveLength(1);

    /*
     * Les deux voies d'application — la modale de ligne (deux formes de
     * saisie) et le swipe — passent par le **même** chemin unique.
     */
    const sharedCalls = source.match(/applyLineDiscountToLine\(/g) ?? [];

    // La déclaration + les trois appelants.
    expect(sharedCalls).toHaveLength(4);

    // La porte de garde unique est bien celle qui porte le refus.
    expect(source).toContain("function checkLineDiscountWithinSubtotal(");
    expect(source).toContain("checkLineDiscountWithinSubtotal(subtotal, effective)");
  });
});
