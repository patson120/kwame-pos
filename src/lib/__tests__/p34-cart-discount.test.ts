import { describe, expect, it } from "vitest";

import {
  addProductToCart,
  applyLineDiscount,
  applyTicketDiscount,
  buildCartFromSuspendedTicket,
  computeCartTicketDiscountCents,
  computeCartTotals,
  removeTicketDiscount,
  type CartProductInput,
  type CartState,
  type PinManagerAuthorization,
} from "@/lib/pos-cart";
import {
  parseCartPayload,
  serializeCart,
} from "@/lib/pos-cart-storage";

/**
 * Tests du domaine **pur** de la remise de ticket — sous-lot `P3.4`
 * (`FCT-308`, `RG-009`, `A4`, `A5`).
 *
 * Le test couvre :
 *
 * - la remise de ticket **limitée à 10 %** sans validation du PIN Manager ;
 * - son **application après** les remises de ligne ;
 * - son **bornage** au total : le total ne peut jamais devenir négatif ;
 * - le **déblocage** par une autorisation du PIN Manager ;
 * - la **persistance** de la remise (suspension / reprise) ;
 * - la remise de **ligne** au-delà de 10 % (`A5`).
 */

/** Produit de test : 3 800 FCFA, sans prix de gros. */
const RIZ: CartProductInput = {
  productId: "prod-riz",
  name: "Riz Dinor 5kg",
  unit: "sac",
  barcode: "6134001234501",
  unitPriceCents: 380_000,
  stockLevel: "in-stock",
};

/** Second produit de test : 1 100 FCFA. */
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

describe("remise de ticket — saisie (FCT-308)", () => {
  it("applique une remise en pourcentage sans PIN tant qu'elle reste sous 10 %", () => {
    const cart = cartOf(RIZ);

    const result = applyTicketDiscount(cart, { kind: "percent", value: "10" });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const totals = computeCartTotals(result.state);

    expect(totals.subtotalCents).toBe(380_000);
    expect(totals.ticketDiscountCents).toBe(38_000);
    expect(totals.discountCents).toBe(38_000);
    expect(totals.totalCents).toBe(342_000);
  });

  it("applique une remise en FCFA", () => {
    const cart = cartOf(RIZ);

    // 300 FCFA = 30 000 centimes, soit 7,9 % du total de 3 800 FCFA.
    const result = applyTicketDiscount(cart, { kind: "amount", value: "300" });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const totals = computeCartTotals(result.state);

    expect(totals.ticketDiscountCents).toBe(30_000);
    expect(totals.totalCents).toBe(350_000);
  });

  it("refuse une remise illisible", () => {
    const cart = cartOf(RIZ);

    const result = applyTicketDiscount(cart, { kind: "amount", value: "abc" });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.error).toBe("invalid-ticket-discount");
  });

  it("retire la remise lorsque la valeur vaut zéro", () => {
    const cart = cartOf(RIZ);
    const applied = applyTicketDiscount(cart, { kind: "percent", value: "5" });

    expect(applied.ok).toBe(true);

    if (!applied.ok) {
      return;
    }

    const cleared = applyTicketDiscount(applied.state, {
      kind: "percent",
      value: "0",
    });

    expect(cleared.ok).toBe(true);

    if (!cleared.ok) {
      return;
    }

    expect(cleared.state.ticketDiscount).toBeNull();
    expect(computeCartTotals(cleared.state).totalCents).toBe(380_000);
  });

  it("retire la remise globale à la demande", () => {
    const cart = cartOf(RIZ);
    const applied = applyTicketDiscount(cart, { kind: "percent", value: "5" });

    expect(applied.ok).toBe(true);

    if (!applied.ok) {
      return;
    }

    const cleared = removeTicketDiscount(applied.state);

    expect(cleared.ticketDiscount).toBeNull();
    expect(computeCartTotals(cleared).totalCents).toBe(380_000);
  });
});

describe("remise de ticket — seuil de RG-009 (A4)", () => {
  it("refuse une remise supérieure à 10 % sans validation du PIN Manager", () => {
    const cart = cartOf(RIZ);

    const result = applyTicketDiscount(cart, { kind: "percent", value: "15" });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.error).toBe("discount-requires-pin");
  });

  it("accepte la même remise lorsqu'une autorisation est produite", () => {
    const cart = cartOf(RIZ);

    const result = applyTicketDiscount(
      cart,
      { kind: "percent", value: "15" },
      AUTHORIZATION,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const totals = computeCartTotals(result.state);

    expect(totals.ticketDiscountCents).toBe(57_000);
    expect(totals.totalCents).toBe(323_000);
  });

  it("borne la remise au total : le total ne devient jamais négatif", () => {
    const cart = cartOf(RIZ);

    const result = applyTicketDiscount(
      cart,
      { kind: "amount", value: "100000" },
      AUTHORIZATION,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const totals = computeCartTotals(result.state);

    expect(totals.ticketDiscountCents).toBe(380_000);
    expect(totals.totalCents).toBe(0);
  });
});

describe("remise de ticket — ordre d'application (A4)", () => {
  it("s'applique après les remises de ligne", () => {
    const cart = cartOf(RIZ);

    const lineDiscount = applyLineDiscount(cart, RIZ.productId, {
      kind: "percent",
      value: "10",
    });

    expect(lineDiscount.ok).toBe(true);

    if (!lineDiscount.ok) {
      return;
    }

    const ticketDiscount = applyTicketDiscount(
      lineDiscount.state,
      { kind: "percent", value: "10" },
    );

    expect(ticketDiscount.ok).toBe(true);

    if (!ticketDiscount.ok) {
      return;
    }

    const totals = computeCartTotals(ticketDiscount.state);

    // 3 800 bruts − 380 (ligne) − 342 (ticket, 10 % du net) = 3 078.
    expect(totals.subtotalCents).toBe(380_000);
    expect(totals.lineDiscountCents).toBe(38_000);
    expect(totals.ticketDiscountCents).toBe(34_200);
    expect(totals.discountCents).toBe(72_200);
    expect(totals.totalCents).toBe(307_800);
  });

  it("mesure le seuil sur le total net des lignes", () => {
    const cart = cartOf(RIZ);

    const lineDiscount = applyLineDiscount(cart, RIZ.productId, {
      kind: "percent",
      value: "10",
    });

    expect(lineDiscount.ok).toBe(true);

    if (!lineDiscount.ok) {
      return;
    }

    // 10 % du net (342 000 centimes) = 34 200 centimes : la remise reste
    // dans la limite.
    const accepted = applyTicketDiscount(lineDiscount.state, {
      kind: "amount",
      value: "342",
    });

    expect(accepted.ok).toBe(true);

    // 34 201 centimes : la remise dépasse 10 % du net → PIN Manager exigé.
    const refused = applyTicketDiscount(lineDiscount.state, {
      kind: "amount",
      value: "342.01",
    });

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.error).toBe("discount-requires-pin");
  });
});

describe("remise de ligne au-delà de 10 % (A5)", () => {
  it("refuse une remise de ligne supérieure à 10 % sans autorisation", () => {
    const cart = cartOf(RIZ);

    const result = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "percent", value: "15" },
    );

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.error).toBe("discount-requires-pin");
  });

  it("accepte la remise de ligne lorsqu'une autorisation est produite", () => {
    const cart = cartOf(RIZ);

    const result = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "percent", value: "15" },
      AUTHORIZATION,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const totals = computeCartTotals(result.state);

    expect(totals.lineDiscountCents).toBe(57_000);
    expect(totals.totalCents).toBe(323_000);
  });

  it("refuse toujours une remise supérieure au total de la ligne", () => {
    const cart = cartOf(RIZ);

    const result = applyLineDiscount(
      cart,
      RIZ.productId,
      { kind: "amount", value: "5000" },
      AUTHORIZATION,
    );

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.error).toBe("discount-exceeds-line");
  });
});

describe("remise de ticket — persistance (A4)", () => {
  it("survit à la sérialisation du panier", () => {
    const cart = cartOf(RIZ, HUILE);

    const applied = applyTicketDiscount(cart, {
      kind: "amount",
      value: "100",
    });

    expect(applied.ok).toBe(true);

    if (!applied.ok) {
      return;
    }

    const restored = parseCartPayload(serializeCart(applied.state));

    expect(restored.ticketDiscount).toEqual({
      kind: "amount",
      amountCents: 10_000,
    });
    expect(computeCartTicketDiscountCents(restored)).toBe(10_000);
    expect(computeCartTotals(restored).totalCents).toBe(480_000);
  });

  it("ignore une charge utile corrompue", () => {
    const restored = parseCartPayload("{pas-du-json");

    expect(restored.ticketDiscount).toBeNull();
  });

  it("est restaurée à la reprise d'un ticket suspendu (RG-013)", () => {
    const restored = buildCartFromSuspendedTicket({
      id: "ticket-1",
      invoiceNo: "SUSP-20261119-0001",
      ticketName: "Client Marie",
      cashierName: "Jean Bikoi",
      customerId: null,
      shiftId: "shift-1",
      registerId: "register-1",
      subTotal: "3800",
      discountAmount: "680",
      ticketDiscountAmount: "300",
      totalAmount: "3120",
      incoherentLines: 0,
      lines: [
        {
          productId: "prod-riz",
          name: "Riz Dinor 5kg",
          unit: "sac",
          barcode: "6134001234501",
          quantityMilli: 1_000,
          unitPrice: "3800",
          discountAmount: "380",
          note: "",
          isWholesale: false,
          sellPrice: "3800",
          wholesalePrice: null,
          wholesaleMinQty: 10,
        },
      ],
    });

    // La remise **globale** est restaurée avec le reste de l'état.
    expect(restored.ticketDiscount).toEqual({
      kind: "amount",
      amountCents: 30_000,
    });

    const totals = computeCartTotals(restored);

    // 3 800 bruts − 380 (ligne) − 300 (ticket) = 3 120.
    expect(totals.lineDiscountCents).toBe(38_000);
    expect(totals.ticketDiscountCents).toBe(30_000);
    expect(totals.totalCents).toBe(312_000);
  });
});
