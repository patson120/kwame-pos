import { describe, expect, it } from "vitest";

import {
  buildManagerAuthorizationPayload,
  isLineBoundManagerAuthorizationScope,
  isManagerAuthorizationLineBinding,
  isManagerAuthorizationLineIdentical,
  isManagerAuthorizationPayload,
  isManagerAuthorizationScope,
  managerAuthorizationScopeRequiresLineBinding,
  MANAGER_AUTHORIZATION_SCOPES,
} from "@/lib/manager-authorization";
import {
  addProductToCart,
  isDetailPriceAuthorizationApplicable,
  requestDetailUnitPrice,
  setLineQuantity,
  type CartLine,
  type CartState,
  type DetailPriceAuthorization,
} from "@/lib/pos-cart";
import { resolveLinePricing } from "@/lib/pos-wholesale";

/**
 * Tests du **domaine** du retour au prix de détail autorisé — sous-lot
 * `P3.4 bis` (`RG-008` dernière clause, `FCT-309`, `B1`, `B2`, `B3`).
 *
 * Le test couvre :
 *
 * - le **vocabulaire** de la portée `DETAIL_PRICE` et la **liaison** de
 *   l'autorisation à sa ligne (`B1`) ;
 * - la **résolution** du prix d'une ligne dérogée (`B2`) ;
 * - l'**invalidation** de la dérogation par un changement de quantité (`B3`).
 */

/** Identifiant du produit de la ligne de test. */
const PRODUCT_ID = "produit-de-test";

/**
 * Construit une ligne de panier au prix de gros.
 *
 * @param quantityMilli Quantité de la ligne, en milli-unités.
 * @returns La ligne.
 */
function wholesaleLine(quantityMilli = 10_000): CartLine {
  const state: CartState = addProductToCart(
    { lines: [] },
    {
      productId: PRODUCT_ID,
      name: "Lait Nido (boîte)",
      unit: "boîte",
      barcode: "6134001234503",
      unitPriceCents: 35_000,
      wholesaleUnitPriceCents: 32_000,
      wholesaleMinQtyMilli: 10_000,
      stockLevel: null,
    },
  );

  const result = setLineQuantity(state, PRODUCT_ID, quantityMilli);

  if (!result.ok) {
    throw new Error("ligne de test inexploitable");
  }

  const line = result.state.lines[0];

  if (line === undefined) {
    throw new Error("ligne de test absente");
  }

  return line;
}

/**
 * Construit une autorisation de retour au prix de détail.
 *
 * @param productId Produit visé.
 * @param quantityMilli Quantité visée.
 * @returns L'autorisation.
 */
function authorization(
  productId: string,
  quantityMilli: number,
): DetailPriceAuthorization {
  return {
    managerId: "Responsable de test",
    reason: "Accord commercial",
    token: "v1.charge-utilise.signature",
    productId,
    quantityMilli,
    detailUnitPriceCents: 35_000,
  };
}

describe("portée DETAIL_PRICE — vocabulaire (B1)", () => {
  it("déclare les quatre portées dans le catalogue unique", () => {
    // Le catalogue est la **seule** source de vérité : il réunit les
    // deux portées de `P3.4`, la portée du retour au prix de détail et la
    // portée du remboursement (`FCT-408`, `P3.8c`).
    expect(MANAGER_AUTHORIZATION_SCOPES).toEqual([
      "DISCOUNT",
      "CANCEL_ITEM",
      "DETAIL_PRICE",
      "REFUND",
    ]);
  });

  it("reconnaît la portée DETAIL_PRICE et rejette les portées inconnues", () => {
    expect(isManagerAuthorizationScope("DETAIL_PRICE")).toBe(true);
    expect(isManagerAuthorizationScope("DISCOUNT")).toBe(true);
    expect(isManagerAuthorizationScope("CANCEL_ITEM")).toBe(true);
    expect(isManagerAuthorizationScope("CANCEL_SALE")).toBe(false);
    expect(isManagerAuthorizationScope("")).toBe(false);
    expect(isManagerAuthorizationScope(null)).toBe(false);
  });

  it("exige une ligne exploitable pour la portée DETAIL_PRICE", () => {
    const payload = buildManagerAuthorizationPayload({
      sub: "responsable-1",
      scope: "DETAIL_PRICE",
      jti: "jti-1",
      exp: 4_102_444_800,
      reason: "Accord commercial",
      line: { productId: PRODUCT_ID, quantityMilli: 10_000 },
    });

    expect(payload.line?.productId).toBe(PRODUCT_ID);
    expect(payload.line?.quantityMilli).toBe(10_000);
    expect(isManagerAuthorizationPayload(payload)).toBe(true);

    // Sans ligne, la charge utile est **invalide** : le système échoue du
    // côté sûr.
    expect(
      isManagerAuthorizationPayload({
        ...payload,
        line: undefined,
      }),
    ).toBe(false);

    // Une ligne inexploitable est refusée également.
    expect(
      isManagerAuthorizationPayload({
        ...payload,
        line: { productId: "", quantityMilli: 0 },
      }),
    ).toBe(false);
  });

  it("ne lie aucune ligne aux deux autres portées", () => {
    const payload = buildManagerAuthorizationPayload({
      sub: "responsable-1",
      scope: "DISCOUNT",
      jti: "jti-2",
      exp: 4_102_444_800,
      reason: "Accord commercial",
    });

    expect(payload.line).toBeUndefined();
    expect(Object.keys(payload).sort()).toEqual([
      "exp",
      "jti",
      "reason",
      "scope",
      "sub",
    ]);
  });

  it("déduit la liaison de ligne du catalogue unique", () => {
    // La propriété n'est **pas** décidée par un cas particulier : elle est
    // lue dans la table de propriétés, elle-même adossée au catalogue.
    expect(managerAuthorizationScopeRequiresLineBinding("DETAIL_PRICE")).toBe(
      true,
    );
    expect(managerAuthorizationScopeRequiresLineBinding("DISCOUNT")).toBe(false);
    expect(managerAuthorizationScopeRequiresLineBinding("CANCEL_ITEM")).toBe(
      false,
    );

    expect(isLineBoundManagerAuthorizationScope("DETAIL_PRICE")).toBe(true);
    expect(isLineBoundManagerAuthorizationScope("DISCOUNT")).toBe(false);
    expect(isLineBoundManagerAuthorizationScope("CANCEL_ITEM")).toBe(false);
  });

  it("compare exactement la ligne scellée et la ligne visée", () => {
    expect(
      isManagerAuthorizationLineIdentical(
        { productId: PRODUCT_ID, quantityMilli: 10_000 },
        PRODUCT_ID,
        10_000,
      ),
    ).toBe(true);

    // Un autre produit : refus.
    expect(
      isManagerAuthorizationLineIdentical(
        { productId: PRODUCT_ID, quantityMilli: 10_000 },
        "autre-produit",
        10_000,
      ),
    ).toBe(false);

    // Une autre quantité : refus.
    expect(
      isManagerAuthorizationLineIdentical(
        { productId: PRODUCT_ID, quantityMilli: 10_000 },
        PRODUCT_ID,
        11_000,
      ),
    ).toBe(false);
  });

  it("refuse une ligne brute inexploitable", () => {
    expect(isManagerAuthorizationLineBinding(null)).toBe(false);
    expect(isManagerAuthorizationLineBinding([])).toBe(false);
    expect(
      isManagerAuthorizationLineBinding({
        productId: PRODUCT_ID,
        quantityMilli: 10_000,
      }),
    ).toBe(true);
  });
});

describe("tarification d'une ligne dérogée (B2)", () => {
  it("applique le prix de gros automatique sans dérogation", () => {
    const pricing = resolveLinePricing({
      detailUnitPriceCents: 35_000,
      wholesaleUnitPriceCents: 32_000,
      wholesaleMinQtyMilli: 10_000,
      quantityMilli: 10_000,
      derogation: null,
    });

    expect(pricing.isWholesale).toBe(true);
    expect(pricing.isDerogated).toBe(false);
    expect(pricing.appliedUnitPriceCents).toBe(32_000);
  });

  it("applique le prix de détail quand la dérogation vaut encore", () => {
    const pricing = resolveLinePricing({
      detailUnitPriceCents: 35_000,
      wholesaleUnitPriceCents: 32_000,
      wholesaleMinQtyMilli: 10_000,
      quantityMilli: 10_000,
      derogation: { quantityMilli: 10_000, detailUnitPriceCents: 35_000 },
    });

    expect(pricing.isWholesale).toBe(false);
    expect(pricing.isDerogated).toBe(true);
    expect(pricing.appliedUnitPriceCents).toBe(35_000);
  });

  it("annule la dérogation dès que la quantité change (B3)", () => {
    const pricing = resolveLinePricing({
      detailUnitPriceCents: 35_000,
      wholesaleUnitPriceCents: 32_000,
      wholesaleMinQtyMilli: 10_000,
      quantityMilli: 11_000,
      derogation: { quantityMilli: 10_000, detailUnitPriceCents: 35_000 },
    });

    // La ligne retombe sur le prix de gros automatique.
    expect(pricing.isDerogated).toBe(false);
    expect(pricing.isWholesale).toBe(true);
    expect(pricing.appliedUnitPriceCents).toBe(32_000);
  });
});

describe("panier — dérogation « prix détail autorisé » (B2, B3)", () => {
  it("refuse le retour au prix de détail sans validation du PIN Manager", () => {
    const line = wholesaleLine();

    expect(line.isWholesale).toBe(true);

    const refusal = requestDetailUnitPrice(
      { lines: [line] },
      PRODUCT_ID,
      null,
    );

    expect(refusal.ok).toBe(false);

    if (refusal.ok) {
      return;
    }

    expect(refusal.error).toBe("detail-price-requires-pin");
  });

  it("applique le prix de détail quand l'autorisation est valide", () => {
    const line = wholesaleLine();

    const result = requestDetailUnitPrice(
      { lines: [line] },
      PRODUCT_ID,
      authorization(PRODUCT_ID, 10_000),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const authorized = result.state.lines[0];

    expect(authorized?.unitPriceCents).toBe(35_000);
    expect(authorized?.isWholesale).toBe(false);
    expect(authorized?.detailPriceAuthorization).not.toBeNull();
    expect(isDetailPriceAuthorizationApplicable(authorized ?? line)).toBe(true);
  });

  it("refuse une autorisation liée à une autre quantité", () => {
    const line = wholesaleLine();

    const result = requestDetailUnitPrice(
      { lines: [line] },
      PRODUCT_ID,
      authorization(PRODUCT_ID, 12_000),
    );

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.error).toBe("detail-price-authorization-invalid");
  });

  it("refuse une autorisation liée à un autre produit", () => {
    const line = wholesaleLine();

    const result = requestDetailUnitPrice(
      { lines: [line] },
      PRODUCT_ID,
      authorization("autre-produit", 10_000),
    );

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.error).toBe("detail-price-authorization-invalid");
  });

  it("annule la dérogation et revient au prix de gros après un changement de quantité", () => {
    const line = wholesaleLine();

    const authorized = requestDetailUnitPrice(
      { lines: [line] },
      PRODUCT_ID,
      authorization(PRODUCT_ID, 10_000),
    );

    expect(authorized.ok).toBe(true);

    if (!authorized.ok) {
      return;
    }

    const changed = setLineQuantity(authorized.state, PRODUCT_ID, 12_000);

    expect(changed.ok).toBe(true);

    if (!changed.ok) {
      return;
    }

    const updated = changed.state.lines[0];

    // La dérogation **cesse** d'être valable : le prix de gros automatique
    // revient, et l'interface peut le signaler.
    expect(updated?.unitPriceCents).toBe(32_000);
    expect(updated?.isWholesale).toBe(true);
    expect(isDetailPriceAuthorizationApplicable(updated ?? line)).toBe(false);
    expect(updated?.detailPriceAuthorization).not.toBeNull();
  });
});
