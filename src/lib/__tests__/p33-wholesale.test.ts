import { describe, expect, it } from "vitest";

import {
  addProductToCart,
  buildCartFromSuspendedTicket,
  compareAppliedPrices,
  lineTotalCents,
  requestDetailUnitPrice,
  setLineQuantity,
  type CartProductInput,
  type CartState,
} from "@/lib/pos-cart";
import { readCart, writeCart } from "@/lib/pos-cart-storage";
import type { ResumedTicket } from "@/lib/pos-ticket";
import {
  applyRetailPricing,
  isWholesaleIndicatorCoherent,
  resolveWholesalePricing,
  toWholesaleMinQtyMilli,
} from "@/lib/pos-wholesale";

/**
 * Tests du **prix de gros** du terminal POS — sous-lot `P3.3` (`RG-008`,
 * `FCT-309`, `CTX-09`, `AD-17`).
 *
 * ## Ce que ces tests verrouillent
 *
 * 1. la **bascule** automatique au seuil de quantité, seuil **inclusif** ;
 * 2. l'**absence** de bascule sans prix de gros ou sans seuil ;
 * 3. la **re-tarification** de la ligne quand la quantité change ;
 * 4. le **refus explicite** du retour au prix de détail (PIN Manager requis) ;
 * 5. la **restitution** du prix figé et du badge « Prix gros » à la reprise
 *    d'un ticket suspendu (`AD-21`).
 */

/** Produit de test : 350 FCFA au détail, 320 FCFA en gros dès 10 unités. */
const LAIT: CartProductInput = {
  productId: "prod-lait",
  name: "Lait Nido (boîte)",
  unit: "boîte",
  barcode: "6134001234503",
  unitPriceCents: 35_000,
  wholesaleUnitPriceCents: 32_000,
  wholesaleMinQtyMilli: 10_000,
  stockLevel: "in-stock",
};

/** Produit de test : sans prix de gros. */
const RIZ: CartProductInput = {
  productId: "prod-riz",
  name: "Riz Dinor 5kg",
  unit: "sac",
  barcode: "6134001234501",
  unitPriceCents: 380_000,
  wholesaleUnitPriceCents: null,
  wholesaleMinQtyMilli: null,
  stockLevel: "in-stock",
};

/** Construit un panier à partir d'une liste de produits. */
function cartOf(...products: readonly CartProductInput[]): CartState {
  return products.reduce(addProductToCart, { lines: [] });
}

/** Magasin mémoire minimal, pour éprouver la persistance du panier. */
class MemoryStorage implements Storage {
  /** Entrées du magasin. */
  private readonly entries = new Map<string, string>();

  /** @returns Le nombre d'entrées. */
  get length(): number {
    return this.entries.size;
  }

  /**
   * @param key Clé de l'entrée.
   * @returns La valeur stockée, ou `null`.
   */
  getItem(key: string): string | null {
    return this.entries.get(key) ?? null;
  }

  /**
   * @param key Clé de l'entrée.
   * @param value Valeur stockée.
   */
  setItem(key: string, value: string): void {
    this.entries.set(key, value);
  }

  /**
   * @param key Clé de l'entrée à retirer.
   */
  removeItem(key: string): void {
    this.entries.delete(key);
  }

  /**
   * @param key Clé de l'entrée à vider.
   */
  clear(): void {
    this.entries.clear();
  }

  /**
   * @param index Position de l'entrée demandée.
   * @returns La clé de l'entrée.
   */
  key(index: number): string | null {
    return [...this.entries.keys()][index] ?? null;
  }
}

describe("prix de gros — règle de bascule (RG-008, CTX-09)", () => {
  it("convertit le seuil stocké en milli-unités entières", () => {
    expect(toWholesaleMinQtyMilli(10)).toBe(10_000);
    expect(toWholesaleMinQtyMilli(0.5)).toBe(500);
    expect(toWholesaleMinQtyMilli(0)).toBeNull();
    expect(toWholesaleMinQtyMilli(null)).toBeNull();
    expect(toWholesaleMinQtyMilli(undefined)).toBeNull();
  });

  it("n'applique pas le prix de gros sous le seuil", () => {
    const pricing = resolveWholesalePricing({
      detailUnitPriceCents: 35_000,
      wholesaleUnitPriceCents: 32_000,
      wholesaleMinQtyMilli: 10_000,
      quantityMilli: 9_999,
    });

    expect(pricing.isWholesale).toBe(false);
    expect(pricing.appliedUnitPriceCents).toBe(35_000);
  });

  it("applique le prix de gros à l'égalité exacte du seuil", () => {
    const pricing = resolveWholesalePricing({
      detailUnitPriceCents: 35_000,
      wholesaleUnitPriceCents: 32_000,
      wholesaleMinQtyMilli: 10_000,
      quantityMilli: 10_000,
    });

    expect(pricing.isWholesale).toBe(true);
    expect(pricing.appliedUnitPriceCents).toBe(32_000);
  });

  it("applique le prix de gros au-dessus du seuil", () => {
    const pricing = resolveWholesalePricing({
      detailUnitPriceCents: 35_000,
      wholesaleUnitPriceCents: 32_000,
      wholesaleMinQtyMilli: 10_000,
      quantityMilli: 10_001,
    });

    expect(pricing.isWholesale).toBe(true);
    expect(pricing.appliedUnitPriceCents).toBe(32_000);
  });

  it("ne bascule jamais sans prix de gros", () => {
    const pricing = resolveWholesalePricing({
      detailUnitPriceCents: 38_000,
      wholesaleUnitPriceCents: null,
      wholesaleMinQtyMilli: 10_000,
      quantityMilli: 100_000,
    });

    expect(pricing.isWholesale).toBe(false);
    expect(pricing.appliedUnitPriceCents).toBe(38_000);
  });

  it("ne bascule jamais sans seuil", () => {
    const pricing = resolveWholesalePricing({
      detailUnitPriceCents: 35_000,
      wholesaleUnitPriceCents: 32_000,
      wholesaleMinQtyMilli: null,
      quantityMilli: 100_000,
    });

    expect(pricing.isWholesale).toBe(false);
    expect(pricing.appliedUnitPriceCents).toBe(35_000);
  });
});

describe("prix de gros — contrôle de cohérence de l'indicateur figé (CDC v2.10)", () => {
  it("valide un indicateur « gros » cohérent avec le prix appliqué", () => {
    expect(isWholesaleIndicatorCoherent(true, 32_000, 32_000)).toBe(true);
  });

  it("valide une ligne au détail, quel que soit le tarif du catalogue", () => {
    expect(isWholesaleIndicatorCoherent(false, 35_000, 32_000)).toBe(true);
    expect(isWholesaleIndicatorCoherent(false, 32_000, 32_000)).toBe(true);
  });

  it("signale un indicateur « gros » contredit par le tarif courant", () => {
    // Changement de tarif du catalogue entre la suspension et la reprise.
    expect(isWholesaleIndicatorCoherent(true, 32_000, 33_000)).toBe(false);
  });

  it("ne signale pas l'absence de prix de gros au catalogue", () => {
    // Le contrôle de base (`scripts/verify-db.ts`) ne signale pas ce cas :
    // le contrôle applicatif doit suivre **exactement** le même prédicat.
    expect(isWholesaleIndicatorCoherent(true, 32_000, null)).toBe(true);
  });
});

describe("prix de gros — cœur du retour au prix de détail (RG-008)", () => {
  it("remplace le prix appliqué par le prix de détail", () => {
    const repriced = applyRetailPricing({
      unitPriceCents: 32_000,
      detailUnitPriceCents: 35_000,
      isWholesale: true,
    });

    expect(repriced.unitPriceCents).toBe(35_000);
    expect(repriced.isWholesale).toBe(false);
  });

  it("laisse une ligne déjà au détail inchangée", () => {
    const repriced = applyRetailPricing({
      unitPriceCents: 35_000,
      detailUnitPriceCents: 35_000,
      isWholesale: false,
    });

    expect(repriced.unitPriceCents).toBe(35_000);
    expect(repriced.isWholesale).toBe(false);
  });
});

describe("prix de gros — panier (FCT-309)", () => {
  it("porte le prix de détail tant que le seuil n'est pas atteint", () => {
    const cart = cartOf(LAIT);
    const line = cart.lines[0];

    expect(line?.unitPriceCents).toBe(35_000);
    expect(line?.isWholesale).toBe(false);
    expect(line?.detailUnitPriceCents).toBe(35_000);
    expect(line?.wholesale?.unitPriceCents).toBe(32_000);
    expect(line?.wholesale?.minQtyMilli).toBe(10_000);
  });

  it("bascule au prix de gros dès que la quantité atteint le seuil", () => {
    const cart = cartOf(LAIT);
    const result = setLineQuantity(cart, LAIT.productId, 10_000);

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const line = result.state.lines[0];

    expect(line).toBeDefined();

    if (line === undefined) {
      return;
    }

    expect(line.unitPriceCents).toBe(32_000);
    expect(line.isWholesale).toBe(true);
    // Le total de la ligne suit le prix appliqué : 10 x 320 = 3 200 FCFA.
    expect(lineTotalCents(line)).toBe(320_000);
  });

  it("re-tarifie la ligne quand la quantité redescend", () => {
    const cart = cartOf(LAIT);
    const gross = setLineQuantity(cart, LAIT.productId, 12_000);

    expect(gross.ok).toBe(true);

    if (!gross.ok) {
      return;
    }

    expect(gross.state.lines[0]?.isWholesale).toBe(true);

    const detail = setLineQuantity(gross.state, LAIT.productId, 9_000);

    expect(detail.ok).toBe(true);

    if (!detail.ok) {
      return;
    }

    expect(detail.state.lines[0]?.isWholesale).toBe(false);
    expect(detail.state.lines[0]?.unitPriceCents).toBe(35_000);
  });

  it("re-tarifie la ligne à l'incrémentation", () => {
    const cart = cartOf(LAIT, LAIT, LAIT, LAIT, LAIT, LAIT, LAIT, LAIT, LAIT);
    const line = cart.lines[0];

    expect(line?.quantityMilli).toBe(9_000);
    expect(line?.isWholesale).toBe(false);

    const tenth = addProductToCart(cart, LAIT);

    expect(tenth.lines[0]?.quantityMilli).toBe(10_000);
    expect(tenth.lines[0]?.isWholesale).toBe(true);
    expect(tenth.lines[0]?.unitPriceCents).toBe(32_000);
  });

  it("ne bascule jamais pour un produit sans prix de gros", () => {
    const cart = cartOf(RIZ);
    const result = setLineQuantity(cart, RIZ.productId, 50_000);

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.state.lines[0]?.isWholesale).toBe(false);
    expect(result.state.lines[0]?.unitPriceCents).toBe(380_000);
  });
});

describe("prix de gros — retour au prix de détail (RG-008, AD-17.4)", () => {
  it("refuse le retour au prix de détail tant que le PIN Manager est absent", () => {
    const cart = cartOf(LAIT);
    const gross = setLineQuantity(cart, LAIT.productId, 10_000);

    expect(gross.ok).toBe(true);

    if (!gross.ok) {
      return;
    }

    const refusal = requestDetailUnitPrice(gross.state, LAIT.productId, null);

    expect(refusal.ok).toBe(false);

    if (refusal.ok) {
      return;
    }

    expect(refusal.error).toBe("detail-price-requires-pin");
  });

  it("applique le prix de détail quand le PIN Manager a validé le geste", () => {
    const cart = cartOf(LAIT);
    const gross = setLineQuantity(cart, LAIT.productId, 10_000);

    expect(gross.ok).toBe(true);

    if (!gross.ok) {
      return;
    }

    const authorized = requestDetailUnitPrice(
      gross.state,
      LAIT.productId,
      { managerId: "manager-1", reason: "Accord commercial" },
    );

    expect(authorized.ok).toBe(true);

    if (!authorized.ok) {
      return;
    }

    const line = authorized.state.lines[0];

    expect(line?.unitPriceCents).toBe(35_000);
    expect(line?.isWholesale).toBe(false);
    // Les données de gros sont conservées : la règle reprend la main au
    // prochain changement de quantité.
    expect(line?.wholesale?.unitPriceCents).toBe(32_000);
  });

  it("laisse la ligne au prix de gros après le refus", () => {
    const cart = cartOf(LAIT);
    const gross = setLineQuantity(cart, LAIT.productId, 10_000);

    expect(gross.ok).toBe(true);

    if (!gross.ok) {
      return;
    }

    requestDetailUnitPrice(gross.state, LAIT.productId, null);

    expect(gross.state.lines[0]?.unitPriceCents).toBe(32_000);
    expect(gross.state.lines[0]?.isWholesale).toBe(true);
  });

  it("est sans effet sur une ligne déjà au prix de détail", () => {
    const cart = cartOf(LAIT);
    const result = requestDetailUnitPrice(cart, LAIT.productId, null);

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.state.lines[0]?.unitPriceCents).toBe(35_000);
  });

  it("signale une ligne inconnue", () => {
    const cart = cartOf(LAIT);
    const result = requestDetailUnitPrice(cart, "prod-inconnu", null);

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.error).toBe("unknown-line");
  });
});

describe("prix de gros — reprise d'un ticket suspendu (RG-013, AD-21)", () => {
  it("restaure le prix figé et le badge « prix de gros »", () => {
    const ticket: ResumedTicket = {
      id: "sale-1",
      invoiceNo: "SUSP-20260119-0001",
      ticketName: "Client Marie",
      cashierName: "Jean Bikoi",
      customerId: null,
      shiftId: "shift-1",
      registerId: "register-1",
      subTotal: "3200.00",
      discountAmount: "0.00",
      totalAmount: "3200.00",
      incoherentLines: 0,
      lines: [
        {
          productId: "prod-lait",
          name: "Lait Nido (boîte)",
          unit: "boîte",
          barcode: "6134001234503",
          quantityMilli: 10_000,
          unitPrice: "320.00",
          discountAmount: "0.00",
          note: "Livraison",
          isWholesale: true,
          sellPrice: "350.00",
          wholesalePrice: "320.00",
          wholesaleMinQty: 10,
        },
      ],
    };

    const cart = buildCartFromSuspendedTicket(ticket);
    const line = cart.lines[0];

    expect(line?.unitPriceCents).toBe(32_000);
    expect(line?.isWholesale).toBe(true);
    expect(line?.quantityMilli).toBe(10_000);
    expect(line?.note).toBe("Livraison");
    expect(line?.discount).toBeNull();
  });

  it("restaure l'indicateur figé malgré un changement de tarif du catalogue (CDC v2.10)", () => {
    /*
     * Le gérant a renégocié le prix de gros **après** la suspension :
     * le catalogue affiche 330 FCFA, la ligne a été facturée 320 FCFA.
     *
     * L'indicateur **figé** fait foi : le badge « Prix gros appliqué » doit
     * être conservé, sinon la vente perdrait son indicateur (RG-008,
     * FCT-309) — c'est précisément le défaut corrigé par l'amendement.
     */
    const ticket: ResumedTicket = {
      id: "sale-3",
      invoiceNo: "SUSP-20260119-0003",
      ticketName: "Client renegocie",
      cashierName: "Jean Bikoi",
      customerId: null,
      shiftId: "shift-1",
      registerId: "register-1",
      subTotal: "3200.00",
      discountAmount: "0.00",
      totalAmount: "3200.00",
      incoherentLines: 1,
      lines: [
        {
          productId: "prod-lait",
          name: "Lait Nido (boîte)",
          unit: "boîte",
          barcode: "6134001234503",
          quantityMilli: 10_000,
          unitPrice: "320.00",
          discountAmount: "0.00",
          note: "",
          isWholesale: true,
          sellPrice: "350.00",
          wholesalePrice: "330.00",
          wholesaleMinQty: 10,
        },
      ],
    };

    const cart = buildCartFromSuspendedTicket(ticket);
    const line = cart.lines[0];

    expect(line?.isWholesale).toBe(true);
    expect(line?.unitPriceCents).toBe(32_000);
    expect(ticket.incoherentLines).toBe(1);
  });

  it("conserve l'indicateur figé au rechargement du panier (CDC v2.10)", () => {
    /*
     * Le gérant a **retiré** le prix de gros du catalogue après la
     * suspension : l'indicateur figé doit **survivre** au rechargement de la
     * page, sans les données de gros du catalogue.
     */
    const ticket: ResumedTicket = {
      id: "sale-5",
      invoiceNo: "SUSP-20260119-0005",
      ticketName: "Client sans prix de gros",
      cashierName: "Jean Bikoi",
      customerId: null,
      shiftId: "shift-1",
      registerId: "register-1",
      subTotal: "3200.00",
      discountAmount: "0.00",
      totalAmount: "3200.00",
      incoherentLines: 0,
      lines: [
        {
          productId: "prod-lait",
          name: "Lait Nido (boîte)",
          unit: "boîte",
          barcode: "6134001234503",
          quantityMilli: 10_000,
          unitPrice: "320.00",
          discountAmount: "0.00",
          note: "",
          isWholesale: true,
          sellPrice: "350.00",
          wholesalePrice: null,
          wholesaleMinQty: 10,
        },
      ],
    };

    const storage = new MemoryStorage() as unknown as Storage;

    writeCart(buildCartFromSuspendedTicket(ticket), storage);

    const restored = readCart(storage);

    expect(restored.lines[0]?.isWholesale).toBe(true);
    expect(restored.lines[0]?.unitPriceCents).toBe(32_000);
    expect(restored.lines[0]?.wholesale).toBeNull();
  });

  it("ne fabrique pas l'indicateur « prix de gros » sur une ligne au détail", () => {
    const ticket: ResumedTicket = {
      id: "sale-4",
      invoiceNo: "SUSP-20260119-0004",
      ticketName: "Client détail",
      cashierName: "Jean Bikoi",
      customerId: null,
      shiftId: "shift-1",
      registerId: "register-1",
      subTotal: "350.00",
      discountAmount: "0.00",
      totalAmount: "350.00",
      incoherentLines: 0,
      lines: [
        {
          productId: "prod-lait",
          name: "Lait Nido (boîte)",
          unit: "boîte",
          barcode: "6134001234503",
          quantityMilli: 1_000,
          unitPrice: "350.00",
          discountAmount: "0.00",
          note: "",
          isWholesale: false,
          sellPrice: "350.00",
          wholesalePrice: "320.00",
          wholesaleMinQty: 10,
        },
      ],
    };

    const cart = buildCartFromSuspendedTicket(ticket);

    expect(cart.lines[0]?.isWholesale).toBe(false);
    expect(cart.lines[0]?.unitPriceCents).toBe(35_000);
  });

  it("re-tarifie la ligne reprise si la quantité change", () => {
    const ticket: ResumedTicket = {
      id: "sale-2",
      invoiceNo: "SUSP-20260119-0002",
      ticketName: "Client Paul",
      cashierName: "Jean Bikoi",
      customerId: null,
      shiftId: "shift-1",
      registerId: "register-1",
      subTotal: "3200.00",
      discountAmount: "0.00",
      totalAmount: "3200.00",
      incoherentLines: 0,
      lines: [
        {
          productId: "prod-lait",
          name: "Lait Nido (boîte)",
          unit: "boîte",
          barcode: "6134001234503",
          quantityMilli: 10_000,
          unitPrice: "320.00",
          discountAmount: "0.00",
          note: "",
          isWholesale: true,
          sellPrice: "350.00",
          wholesalePrice: "320.00",
          wholesaleMinQty: 10,
        },
      ],
    };

    const cart = buildCartFromSuspendedTicket(ticket);
    const reduced = setLineQuantity(cart, "prod-lait", 5_000);

    expect(reduced.ok).toBe(true);

    if (!reduced.ok) {
      return;
    }

    expect(reduced.state.lines[0]?.isWholesale).toBe(false);
    expect(reduced.state.lines[0]?.unitPriceCents).toBe(35_000);
  });

  it("cumule les lignes d'un même produit et les re-tarifie", () => {
    /*
     * Un ticket **fusionné** porte une seule ligne par produit : la
     * quantité y est cumulée et le prix y est re-tarifié par la règle
     * `RG-008` (8 boîtes < 10 → prix de détail).
     */
    const ticket: ResumedTicket = {
      id: "sale-6",
      invoiceNo: "SUSP-20260119-0006",
      ticketName: "Ticket fusionné",
      cashierName: "Jean Bikoi",
      customerId: null,
      shiftId: "shift-1",
      registerId: "register-1",
      subTotal: "2800.00",
      discountAmount: "0.00",
      totalAmount: "2800.00",
      incoherentLines: 0,
      lines: [
        {
          productId: "prod-lait",
          name: "Lait Nido (boîte)",
          unit: "boîte",
          barcode: "6134001234503",
          quantityMilli: 8_000,
          unitPrice: "350.00",
          discountAmount: "0.00",
          note: "",
          isWholesale: false,
          sellPrice: "350.00",
          wholesalePrice: "320.00",
          wholesaleMinQty: 10,
        },
      ],
    };

    const cart = buildCartFromSuspendedTicket(ticket);

    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]?.quantityMilli).toBe(8_000);
    expect(cart.lines[0]?.unitPriceCents).toBe(35_000);
    expect(cart.lines[0]?.isWholesale).toBe(false);
  });

  it("cumule des lignes homonymes aux prix différents", () => {
    /*
     * Deux lignes du même produit, l'une au prix de gros et l'autre au prix
     * de détail : le panier les regroupe en **une** ligne (invariant
     * d'unicité du produit) et la re-tarifie sur la quantité cumulée.
     */
    const ticket: ResumedTicket = {
      id: "sale-7",
      invoiceNo: "SUSP-20260119-0007",
      ticketName: "Ticket fusionné à prix mixtes",
      cashierName: "Jean Bikoi",
      customerId: null,
      shiftId: "shift-1",
      registerId: "register-1",
      subTotal: "3200.00",
      discountAmount: "0.00",
      totalAmount: "3200.00",
      incoherentLines: 0,
      lines: [
        {
          productId: "prod-lait",
          name: "Lait Nido (boîte)",
          unit: "boîte",
          barcode: "6134001234503",
          quantityMilli: 10_000,
          unitPrice: "320.00",
          discountAmount: "0.00",
          note: "",
          isWholesale: true,
          sellPrice: "350.00",
          wholesalePrice: "320.00",
          wholesaleMinQty: 10,
        },
        {
          productId: "prod-lait",
          name: "Lait Nido (boîte)",
          unit: "boîte",
          barcode: "6134001234503",
          quantityMilli: 3_000,
          unitPrice: "350.00",
          discountAmount: "0.00",
          note: "",
          isWholesale: false,
          sellPrice: "350.00",
          wholesalePrice: "320.00",
          wholesaleMinQty: 10,
        },
      ],
    };

    const cart = buildCartFromSuspendedTicket(ticket);

    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]?.quantityMilli).toBe(13_000);
    // 13 boîtes ≥ 10 → le prix de gros s'applique de nouveau.
    expect(cart.lines[0]?.unitPriceCents).toBe(32_000);
    expect(cart.lines[0]?.isWholesale).toBe(true);
  });
});

describe("prix de gros — transparence du prix figé à la suspension (P3.3)", () => {
  it("ne signale aucun écart quand le tarif n'a pas changé", () => {
    const cart = cartOf(LAIT, RIZ);
    const gross = setLineQuantity(cart, LAIT.productId, 10_000);

    expect(gross.ok).toBe(true);

    if (!gross.ok) {
      return;
    }

    const changes = compareAppliedPrices(gross.state.lines, [
      {
        productId: LAIT.productId,
        name: LAIT.name,
        quantityMilli: 10_000,
        unitPrice: "320.00",
        isWholesale: true,
        discountAmount: "0.00",
        subTotal: "3200.00",
        totalAmount: "3200.00",
      },
      {
        productId: RIZ.productId,
        name: RIZ.name,
        quantityMilli: 1_000,
        unitPrice: "3800.00",
        isWholesale: false,
        discountAmount: "0.00",
        subTotal: "3800.00",
        totalAmount: "3800.00",
      },
    ]);

    expect(changes).toHaveLength(0);
  });

  it("signale explicitement le changement de tarif du catalogue", () => {
    const cart = cartOf(LAIT);
    const gross = setLineQuantity(cart, LAIT.productId, 10_000);

    expect(gross.ok).toBe(true);

    if (!gross.ok) {
      return;
    }

    /*
     * Le gérant renégocie le prix de gros **après** l'ajout au panier :
     * le panier affiche 320, le serveur appliquera 330. L'écart doit être
     * **visible**, jamais passé inaperçu.
     */
    const changes = compareAppliedPrices(gross.state.lines, [
      {
        productId: LAIT.productId,
        name: LAIT.name,
        quantityMilli: 10_000,
        unitPrice: "330.00",
        isWholesale: true,
        discountAmount: "0.00",
        subTotal: "3300.00",
        totalAmount: "3300.00",
      },
    ]);

    expect(changes).toHaveLength(1);

    const change = changes[0];

    expect(change?.productId).toBe(LAIT.productId);
    expect(change?.name).toBe(LAIT.name);
    // Le prix **affiché** dans le panier…
    expect(change?.displayedUnitPrice).toBe("320.00");
    // … et le prix **appliqué** par le serveur.
    expect(change?.appliedUnitPrice).toBe("330.00");
    expect(change?.isWholesale).toBe(true);
  });

  it("ignore une ligne appliquée qui n'est pas dans le panier", () => {
    const changes = compareAppliedPrices([], [
      {
        productId: "prod-inconnu",
        name: "Produit inconnu",
        quantityMilli: 1_000,
        unitPrice: "100.00",
        isWholesale: false,
        discountAmount: "0.00",
        subTotal: "100.00",
        totalAmount: "100.00",
      },
    ]);

    expect(changes).toHaveLength(0);
  });
});
