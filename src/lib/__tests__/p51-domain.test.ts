import { describe, expect, it } from "vitest";

import { POS_PAGE_SIZE, POS_SEARCH_MAX_LENGTH } from "@/lib/pos-query";
import type { PosProductTile } from "@/lib/pos-types";
import { searchOfflineCatalog } from "@/lib/offline/offline-catalog";
import { computeStockLevel } from "@/lib/stock-level";

import {
  buildOfflineDexieSchema,
  OFFLINE_CATALOG_BATCH_SIZE,
  OFFLINE_CATALOG_FRESHNESS_MS,
  OFFLINE_DATABASE_NAME,
  OFFLINE_DATABASE_VERSION,
  OFFLINE_DRAFT_ID,
  OFFLINE_TABLE_SPECS,
} from "@/lib/offline/offline-schema";
import {
  buildOfflineInvoiceNo,
  buildOfflineLocalSale,
  buildOfflinePendingSale,
  checkOfflinePaymentPlan,
  createOfflineLocalId,
} from "@/lib/offline/offline-sale";
import {
  applyOfflineStockToTiles,
  checkOfflineStockAvailability,
  computeOfflineAvailableStock,
  computeOfflineReservedQuantities,
} from "@/lib/offline/offline-stock";
import {
  fromOfflineDraftCart,
  toOfflineDraftCart,
} from "@/lib/offline/offline-draft";
import { isOfflineCatalogFresh } from "@/lib/offline/offline-freshness";
import type {
  OfflineDraftCart,
  OfflinePendingSaleRow,
  OfflineProductRow,
  OfflineSalePayload,
} from "@/lib/offline/offline-types";

/**
 * Tests du **domaine** de la base locale — sous-lot `P5.1` (`FCT-902`,
 * `NFR-02`, `CTX-03`, `RG-003`, `RG-014`, `RG-029`, `D3`, `D4`, `D5`, `D7`,
 * `D9`, `D10`, `D11`, `D12`).
 *
 * Ces tests sont **purement fonctionnels** : ils ne touchent ni à la base
 * serveur, ni au navigateur. Le schéma Dexie, les règles de recherche locale,
 * le décrément de stock, la sérialisation d'une vente locale, la fraîcheur du
 * cache et l'idempotence sont donc vérifiés **sans** dépendance à IndexedDB.
 */

/**
 * Construit une tuile de catalogue pour les fixtures.
 *
 * @param overrides Champs à surcharger.
 * @returns La tuile.
 */
function tile(overrides: Partial<PosProductTile> = {}): OfflineProductRow {
  return {
    id: "product-1",
    name: "Riz Dinor 5kg",
    barcode: "6134001234501",
    categoryId: "epicerie",
    categoryLabel: "Épicerie",
    categoryColor: "#059669",
    sellPrice: "3800.00",
    wholesalePrice: "3500.00",
    wholesaleMinQty: 10,
    unit: "sac",
    currentStock: 25,
    alertThreshold: 5,
    stockLevel: "in-stock",
    image3dUrl: null,
    ...overrides,
  };
}

/**
 * Catalogue local de fixture — trois produits, deux catégories.
 *
 * @returns Les produits.
 */
function catalogFixture(): OfflineProductRow[] {
  return [
    tile({ id: "p-riz", name: "Riz Dinor 5kg", barcode: "6134001234501" }),
    tile({
      id: "p-riz-2",
      name: "Riz parfumé 5kg",
      barcode: "6134001234502",
      currentStock: 3,
    }),
    tile({
      id: "p-huile",
      name: "Huile Palme 1L",
      barcode: "6134001234503",
      categoryId: "boissons",
      categoryLabel: "Boissons",
      currentStock: 0,
      alertThreshold: 5,
      stockLevel: "out-of-stock",
    }),
  ];
}

describe("base locale — schéma Dexie (D3, FCT-902)", () => {
  it("déclare les six tables de la base locale", () => {
    expect(OFFLINE_TABLE_SPECS.map((spec) => spec.name)).toEqual([
      "products",
      "categories",
      "customers",
      "pendingSales",
      "drafts",
      "meta",
    ]);
  });

  it("déclare une clé primaire et des index sur chaque table", () => {
    const schema = buildOfflineDexieSchema();

    expect(schema["products"]).toBe("id, name, categoryId, barcode");
    expect(schema["categories"]).toBe("id, name");
    expect(schema["customers"]).toBe("id, name, phone");
    expect(schema["pendingSales"]).toBe("id, status, createdAt");
    expect(schema["drafts"]).toBe("id, updatedAt");
    expect(schema["meta"]).toBe("key");
  });

  it("nomme et versionne la base locale", () => {
    expect(OFFLINE_DATABASE_NAME).toBe("kwame-offline");
    expect(OFFLINE_DATABASE_VERSION).toBe(1);
    expect(OFFLINE_DRAFT_ID).toBe("current");
  });

  it("télécharge le catalogue par lots bornés", () => {
    expect(OFFLINE_CATALOG_BATCH_SIZE % POS_PAGE_SIZE).toBe(0);
    expect(OFFLINE_CATALOG_BATCH_SIZE).toBeGreaterThan(0);
  });
});

describe("base locale — recherche locale (D7, FCT-302)", () => {
  it("trouve un produit par son code-barres exact", () => {
    const page = searchOfflineCatalog(catalogFixture(), {
      search: "6134001234503",
      categoryId: null,
      page: 1,
      pageSize: POS_PAGE_SIZE,
    });

    expect(page.matchMode).toBe("barcode");
    expect(page.total).toBe(1);
    expect(page.items[0]?.id).toBe("p-huile");
  });

  it("ignore le filtre catégorie sur une correspondance exacte", () => {
    const page = searchOfflineCatalog(catalogFixture(), {
      search: "6134001234503",
      categoryId: "epicerie",
      page: 1,
      pageSize: POS_PAGE_SIZE,
    });

    expect(page.total).toBe(1);
    expect(page.items[0]?.id).toBe("p-huile");
  });

  it("recherche par préfixe de nom, insensible à la casse", () => {
    const page = searchOfflineCatalog(catalogFixture(), {
      search: "riz",
      categoryId: null,
      page: 1,
      pageSize: POS_PAGE_SIZE,
    });

    expect(page.matchMode).toBe("prefix");
    expect(page.total).toBe(2);
    expect(page.items.map((item) => item.name)).toEqual([
      "Riz Dinor 5kg",
      "Riz parfumé 5kg",
    ]);
  });

  it("retombe sur « contient » — nom ou code-barres — quand le préfixe échoue", () => {
    const page = searchOfflineCatalog(catalogFixture(), {
      search: "palme",
      categoryId: null,
      page: 1,
      pageSize: POS_PAGE_SIZE,
    });

    expect(page.matchMode).toBe("contains");
    expect(page.items[0]?.id).toBe("p-huile");

    const byBarcode = searchOfflineCatalog(catalogFixture(), {
      search: "4503",
      categoryId: null,
      page: 1,
      pageSize: POS_PAGE_SIZE,
    });

    expect(byBarcode.matchMode).toBe("contains");
    expect(byBarcode.items[0]?.id).toBe("p-huile");
  });

  it("retire les jokers SQL et borne la longueur du terme", () => {
    const withWildcards = searchOfflineCatalog(catalogFixture(), {
      search: "_iz",
      categoryId: null,
      page: 1,
      pageSize: POS_PAGE_SIZE,
    });

    /*
     * « _iz » devient « iz » : le terme est cherché **literalement**. Le
     * préfixe « iz » ne correspond à aucun nom, et le repli « contient »
     * trouve les deux « Riz ». Sans retrait du joker, la recherche porterait
     * sur le motif « _iz » — qui ne trouve **rien**.
     */
    expect(withWildcards.matchMode).toBe("contains");
    expect(withWildcards.total).toBe(2);

    const tooLong = searchOfflineCatalog(catalogFixture(), {
      search: "a".repeat(POS_SEARCH_MAX_LENGTH + 50),
      categoryId: null,
      page: 1,
      pageSize: POS_PAGE_SIZE,
    });

    expect(tooLong.matchMode).toBe("contains");
    expect(tooLong.total).toBe(0);
  });

  it("filtre par catégorie et trie par nom", () => {
    const page = searchOfflineCatalog(catalogFixture(), {
      search: "",
      categoryId: "boissons",
      page: 1,
      pageSize: POS_PAGE_SIZE,
    });

    expect(page.matchMode).toBe("all");
    expect(page.total).toBe(1);
    expect(page.items[0]?.name).toBe("Huile Palme 1L");
  });

  it("pagine à la taille de la grille et ramène la page hors borne", () => {
    const products = Array.from({ length: 30 }, (_, index) =>
      tile({
        id: `p-${String(index)}`,
        name: `Produit ${String(index).padStart(2, "0")}`,
        barcode: null,
      }),
    );

    const first = searchOfflineCatalog(products, {
      search: "",
      categoryId: null,
      page: 1,
      pageSize: POS_PAGE_SIZE,
    });

    expect(first.total).toBe(30);
    expect(first.pageCount).toBe(2);
    expect(first.items).toHaveLength(POS_PAGE_SIZE);

    const beyond = searchOfflineCatalog(products, {
      search: "",
      categoryId: null,
      page: 9,
      pageSize: POS_PAGE_SIZE,
    });

    expect(beyond.page).toBe(2);
    expect(beyond.items).toHaveLength(6);
  });
});

describe("base locale — décrément local du stock (D11, RG-003)", () => {
  it("décompte les ventes en attente par produit", () => {
    const payload: OfflineSalePayload = {
      shiftId: "shift-1",
      sourceTicketId: null,
      customerId: null,
      lines: [
        { productId: "p-riz", quantityMilli: 2000, discountCents: 0, note: "" },
        { productId: "p-riz", quantityMilli: 1000, discountCents: 0, note: "" },
      ],
      ticketDiscountCents: 0,
      entries: [{ method: "CASH", amountCents: 1000, reference: null }],
      credit: null,
      managerAuthorizations: [],
      loyaltyPointsToRedeem: 0,
    };

    const pending: OfflinePendingSaleRow = {
      id: "local-1",
      payload,
      createdAt: "2026-11-26T08:00:00.000Z",
      status: "pending",
      cashierName: "Caissier",
      total: "10.00",
    };

    const reserved = computeOfflineReservedQuantities([pending]);

    expect(reserved.get("p-riz")).toBe(3000);
    expect(computeOfflineAvailableStock(tile(), 3000)).toBe(22);
  });

  it("recalcule l'état de stock des tuiles servies", () => {
    const tiles = applyOfflineStockToTiles(
      [tile({ currentStock: 4, alertThreshold: 5 })],
      new Map([["product-1", 1000]]),
    );

    expect(tiles[0]?.currentStock).toBe(3);
    expect(tiles[0]?.stockLevel).toBe(computeStockLevel(3, 5));
    expect(tiles[0]?.stockLevel).toBe("low-stock");
  });

  it("refuse une vente dont le stock local est insuffisant", () => {
    const products = new Map([["p-riz", tile({ currentStock: 1 })]]);

    const refusal = checkOfflineStockAvailability(
      [{ productId: "p-riz", quantityMilli: 2000 }],
      products,
      new Map(),
    );

    expect(refusal.ok).toBe(false);

    if (!refusal.ok) {
      expect(refusal.productId).toBe("p-riz");
      expect(refusal.availableMilli).toBe(1000);
    }
  });

  it("refuse un produit absent du catalogue local", () => {
    const refusal = checkOfflineStockAvailability(
      [{ productId: "inconnu", quantityMilli: 1000 }],
      new Map(),
      new Map(),
    );

    expect(refusal.ok).toBe(false);
  });
});

describe("base locale — vente locale (D9, D10, D12)", () => {
  it("sérialise les montants en chaînes décimales et les dates en ISO", () => {
    const sale = buildOfflineLocalSale({
      localId: "local-1",
      invoiceNo: "REC-20261126-OFFLINE-0001",
      soldAt: "2026-11-26T08:00:00.000Z",
      cashierName: "Caissier",
      customerId: null,
      lines: [],
      subTotalCents: 380000,
      discountCents: 0,
      totalCents: 380000,
      tenderedCents: 400000,
      changeCents: 20000,
    });

    expect(sale.subTotal).toBe("3800.00");
    expect(sale.totalAmount).toBe("3800.00");
    expect(sale.amountTendered).toBe("4000.00");
    expect(sale.changeGiven).toBe("200.00");
    expect(sale.soldAt).toBe("2026-11-26T08:00:00.000Z");
    expect(Number.isNaN(Number(sale.totalAmount))).toBe(false);
  });

  it("compose un numéro de reçu provisoire qui ne peut pas entrer en collision", () => {
    const invoiceNo = buildOfflineInvoiceNo("2026-11-26", 3);

    expect(invoiceNo).toBe("REC-20261126-OFFLINE-0003");
    expect(invoiceNo).not.toMatch(/^REC-[0-9]{8}-[0-9]{4}$/);
  });

  it("refuse hors ligne le crédit et les paiements non espèces", () => {
    expect(
      checkOfflinePaymentPlan({
        entries: [{ method: "CASH", amountCents: 1000, reference: null }],
        credit: { customerId: "client-1" },
        lineCount: 1,
        totalCents: 1000,
      }),
    ).toBe("credit-not-allowed-offline");

    expect(
      checkOfflinePaymentPlan({
        entries: [{ method: "MOMO", amountCents: 1000, reference: null }],
        credit: null,
        lineCount: 1,
        totalCents: 1000,
      }),
    ).toBe("payment-not-allowed-offline");

    expect(
      checkOfflinePaymentPlan({
        entries: [{ method: "CASH", amountCents: 1000, reference: null }],
        credit: null,
        lineCount: 1,
        totalCents: 1000,
      }),
    ).toBeNull();
  });

  it("applique les règles de vente du serveur hors ligne (RG-011)", () => {
    /* Panier vide : le refus est le même qu'en ligne. */
    expect(
      checkOfflinePaymentPlan({
        entries: [{ method: "CASH", amountCents: 1000, reference: null }],
        credit: null,
        lineCount: 0,
        totalCents: 1000,
      }),
    ).toBe("empty-cart");

    /* Aucune ligne de paiement. */
    expect(
      checkOfflinePaymentPlan({
        entries: [],
        credit: null,
        lineCount: 1,
        totalCents: 1000,
      }),
    ).toBe("no-payment");

    /* Paiement incomplet : le reçu ne couvre pas le total. */
    expect(
      checkOfflinePaymentPlan({
        entries: [{ method: "CASH", amountCents: 900, reference: null }],
        credit: null,
        lineCount: 1,
        totalCents: 1000,
      }),
    ).toBe("payment-incomplete");

    /* Paiement complet : la vente est enregistrable. */
    expect(
      checkOfflinePaymentPlan({
        entries: [{ method: "CASH", amountCents: 1500, reference: null }],
        credit: null,
        lineCount: 1,
        totalCents: 1000,
      }),
    ).toBeNull();
  });

  it("donne à chaque vente locale un identifiant stable et unique", () => {
    const first = createOfflineLocalId();
    const second = createOfflineLocalId();

    expect(first).not.toBe(second);
    expect(first).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("porte la clé d'idempotence et le total de la vente en attente", () => {
    const pending = buildOfflinePendingSale({
      localId: "local-1",
      payload: {
        shiftId: "shift-1",
        sourceTicketId: null,
        customerId: null,
        lines: [],
        ticketDiscountCents: 0,
        entries: [],
        credit: null,
        managerAuthorizations: [],
        loyaltyPointsToRedeem: 0,
      },
      soldAt: "2026-11-26T08:00:00.000Z",
      cashierName: "Caissier",
      totalCents: 2500000,
    });

    expect(pending.id).toBe("local-1");
    expect(pending.status).toBe("pending");
    expect(pending.total).toBe("25000.00");
    expect(pending.createdAt).toBe("2026-11-26T08:00:00.000Z");
  });
});

describe("base locale — brouillon du panier (D3, D8)", () => {
  it("convertit le panier en brouillon à montants décimaux", () => {
    const cart: OfflineDraftCart = {
      lines: [
        {
          productId: "p-riz",
          name: "Riz Dinor 5kg",
          unit: "sac",
          barcode: "6134001234501",
          unitPrice: "3800.00",
          detailUnitPrice: "3800.00",
          wholesale: { unitPrice: "3500.00", minQtyMilli: 10000 },
          isWholesale: false,
          detailPriceAuthorization: null,
          quantityMilli: 2000,
          discount: { kind: "amount", amount: "100.00" },
          note: "Livraison",
          stockLevel: "in-stock",
        },
      ],
      customerId: "client-1",
      sourceTicketId: null,
      ticketDiscount: { kind: "percent", basisPoints: 500 },
    };

    const restored = fromOfflineDraftCart(cart);

    expect(restored.lines[0]?.unitPriceCents).toBe(380000);
    expect(restored.lines[0]?.quantityMilli).toBe(2000);
    expect(restored.lines[0]?.discount).toEqual({
      kind: "amount",
      amountCents: 10000,
    });
    expect(restored.lines[0]?.note).toBe("Livraison");
    expect(restored.ticketDiscount).toEqual({
      kind: "percent",
      basisPoints: 500,
    });
    expect(restored.customerId).toBe("client-1");
  });

  it("conserve les prix en chaînes décimales dans le brouillon", () => {
    const draft = toOfflineDraftCart({
      lines: [
        {
          productId: "p-riz",
          name: "Riz Dinor 5kg",
          unit: "sac",
          barcode: null,
          unitPriceCents: 380000,
          detailUnitPriceCents: 380000,
          wholesale: null,
          isWholesale: false,
          detailPriceAuthorization: null,
          quantityMilli: 1000,
          discount: null,
          note: "",
          stockLevel: null,
        },
      ],
    });

    expect(draft.lines[0]?.unitPrice).toBe("3800.00");
    expect(draft.lines[0]?.detailUnitPrice).toBe("3800.00");
  });

  it("ignore une ligne de brouillon inexploitable", () => {
    const restored = fromOfflineDraftCart({
      lines: [
        {
          productId: "p-riz",
          name: "Riz Dinor 5kg",
          unit: "sac",
          barcode: null,
          unitPrice: "illisible",
          detailUnitPrice: "3800.00",
          wholesale: null,
          isWholesale: false,
          detailPriceAuthorization: null,
          quantityMilli: 1000,
          discount: null,
          note: "",
          stockLevel: null,
        },
      ],
      customerId: null,
      sourceTicketId: null,
      ticketDiscount: null,
    });

    expect(restored.lines).toHaveLength(0);
  });
});

describe("base locale — fraîcheur du cache (D5)", () => {
  it("considère le cache frais pendant vingt-quatre heures", () => {
    const now = Date.parse("2026-11-26T12:00:00.000Z");

    expect(
      isOfflineCatalogFresh("2026-11-26T11:59:00.000Z", now),
    ).toBe(true);
    expect(OFFLINE_CATALOG_FRESHNESS_MS).toBe(24 * 60 * 60 * 1000);
  });

  it("considère le cache périmé au-delà de la fenêtre, ou absent", () => {
    const now = Date.parse("2026-11-26T12:00:00.000Z");

    expect(isOfflineCatalogFresh("2026-11-25T11:59:00.000Z", now)).toBe(false);
    expect(isOfflineCatalogFresh(null, now)).toBe(false);
    expect(isOfflineCatalogFresh("illisible", now)).toBe(false);
  });
});
