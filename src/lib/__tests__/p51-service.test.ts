import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { POS_PAGE_SIZE } from "@/lib/pos-query";
import type { CartLine } from "@/lib/pos-cart";
import { searchOfflineCatalog } from "@/lib/offline/offline-catalog";
import { renderOfflineReceipt } from "@/lib/offline/offline-receipt";
import { toOfflineDraftCart } from "@/lib/offline/offline-draft";
import { recordOfflineSale } from "@/lib/offline/offline-sale-service";
import {
  addOfflinePendingSale,
  countOfflinePendingSales,
  listOfflinePendingSales,
  readOfflineMetaValue,
  replaceOfflineRows,
  writeOfflineMetaValue,
} from "@/lib/offline/offline-store";
import {
  OFFLINE_META_CATALOG_SYNCED_AT,
  OFFLINE_META_SHOP,
} from "@/lib/offline/offline-schema";
import type {
  OfflineSalePayload,
} from "@/lib/offline/offline-types";
import { createMemoryOfflineStore } from "@/lib/offline/memory-store";
import { readOfflineCatalogBatch } from "@/server/offline/catalog";
import { listPosProducts } from "@/server/sales/catalog";

/**
 * Tests de **service** de la base locale — sous-lot `P5.1` (`FCT-902`,
 * `NFR-02`, `CTX-03`, `RG-003`, `RG-014`, `D4`, `D7`, `D9`, `D10`, `D11`,
 * `D12`, `D14`).
 *
 * Les tests s'exécutent contre l'implémentation **en mémoire** de la base
 * locale (`src/lib/offline/memory-store.ts`), qui respecte le même contrat
 * que l'implémentation Dexie du navigateur : les règles vérifiées ici sont
 * donc celles qui s'appliquent dans le poste.
 *
 * Le catalogue de référence est, lui, lu dans la **base serveur** : la
 * parité entre la recherche locale et la recherche serveur (`D7`) est donc
 * vérifiée sur les **vraies** données du catalogue.
 */

/**
 * Requête de vente **hors ligne** de fixture — `D9`.
 *
 * @param overrides Champs à surcharger.
 * @returns La requête.
 */
function payloadFixture(
  overrides: Partial<OfflineSalePayload> = {},
): OfflineSalePayload {
  return {
    shiftId: "shift-hors-ligne",
    sourceTicketId: null,
    customerId: null,
    lines: [],
    ticketDiscountCents: 0,
    entries: [{ method: "CASH", amountCents: 380000, reference: null }],
    credit: null,
    managerAuthorizations: [],
    loyaltyPointsToRedeem: 0,
    ...overrides,
  };
}

/**
 * Ligne de panier de fixture.
 *
 * @param overrides Champs à surcharger.
 * @returns La ligne.
 */
function cartLineFixture(overrides: Partial<CartLine> = {}): CartLine {
  return {
    productId: "produit-1",
    name: "Produit de fixture",
    unit: "pièce",
    barcode: null,
    unitPriceCents: 380000,
    detailUnitPriceCents: 380000,
    wholesale: null,
    isWholesale: false,
    detailPriceAuthorization: null,
    quantityMilli: 1000,
    discount: null,
    note: "",
    stockLevel: "in-stock",
    ...overrides,
  };
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("base locale — écriture et relecture des tables (D3, D4)", () => {
  it("écrit et relit le catalogue, les clients, les ventes et le panier", async () => {
    const store = createMemoryOfflineStore();
    const batch = await readOfflineCatalogBatch(1, "fr");

    await replaceOfflineRows(store.products, batch.products, (product) => product.id);
    await replaceOfflineRows(
      store.categories,
      batch.categories,
      (category) => category.id,
    );

    expect(await store.products.count()).toBe(batch.products.length);
    expect(await store.categories.count()).toBe(batch.categories.length);

    const products = await store.products.getAll();

    expect(products.length).toBeGreaterThan(0);
    /* Le prix est une **chaîne décimale exacte** — jamais un flottant. */
    expect(products[0]?.sellPrice).toMatch(/^[0-9]+([.,][0-9]{1,2})?$/);

    /* Le panier est écrit puis relu. */
    const draft = toOfflineDraftCart({ lines: [cartLineFixture()] });

    await store.drafts.put({
      id: "current",
      updatedAt: "2026-11-26T08:00:00.000Z",
      cart: draft,
    });

    const stored = await store.drafts.get("current");

    expect(stored?.cart.lines).toHaveLength(1);
    expect(stored?.cart.lines[0]?.unitPrice).toBe("3800.00");
  });

  it("remplace le catalogue sans laisser de ligne obsolète", async () => {
    const store = createMemoryOfflineStore();
    const batch = await readOfflineCatalogBatch(1, "fr");

    await replaceOfflineRows(store.products, batch.products, (product) => product.id);

    const reduced = batch.products.slice(0, 2);

    await replaceOfflineRows(store.products, reduced, (product) => product.id);

    expect(await store.products.count()).toBe(2);
  });

  it("porte l'état de synchronisation dans la table meta", async () => {
    const store = createMemoryOfflineStore();

    await writeOfflineMetaValue(store, OFFLINE_META_CATALOG_SYNCED_AT, "2026-11-26T08:00:00.000Z");
    await writeOfflineMetaValue(store, OFFLINE_META_SHOP, { shopName: "Boutique" });

    expect(
      await readOfflineMetaValue<string>(store, OFFLINE_META_CATALOG_SYNCED_AT),
    ).toBe("2026-11-26T08:00:00.000Z");
    expect(await readOfflineMetaValue(store, OFFLINE_META_SHOP)).toEqual({
      shopName: "Boutique",
    });
  });
});

describe("base locale — persistance immédiate du panier (D8, NFR-02)", () => {
  it("écrit le panier à chaque modification et le relit", async () => {
    const store = createMemoryOfflineStore();

    /* Première modification : une ligne. */
    await store.drafts.put({
      id: "current",
      updatedAt: "2026-11-26T08:00:00.000Z",
      cart: toOfflineDraftCart({ lines: [cartLineFixture()] }),
    });

    expect((await store.drafts.get("current"))?.cart.lines).toHaveLength(1);

    /* Deuxième modification : deux lignes. */
    await store.drafts.put({
      id: "current",
      updatedAt: "2026-11-26T08:01:00.000Z",
      cart: toOfflineDraftCart({
        lines: [
          cartLineFixture(),
          cartLineFixture({ productId: "produit-2", quantityMilli: 2000 }),
        ],
      }),
    });

    const stored = await store.drafts.get("current");

    expect(stored?.cart.lines).toHaveLength(2);
    expect(stored?.updatedAt).toBe("2026-11-26T08:01:00.000Z");
  });
});

describe("base locale — parité de la source de catalogue (D6, D7)", () => {
  it("retrouve exactement les produits du serveur, pour chaque recherche", async () => {
    const store = createMemoryOfflineStore();
    const batch = await readOfflineCatalogBatch(1, "fr");

    await replaceOfflineRows(store.products, batch.products, (product) => product.id);

    const local = await store.products.getAll();
    const terms = ["", "riz", "huile", "6134001234501", "zzz", "maggi"];

    for (const term of terms) {
      const server = await listPosProducts({
        search: term,
        categoryId: null,
        page: 1,
        pageSize: POS_PAGE_SIZE,
        locale: "fr",
      });

      const offline = searchOfflineCatalog(local, {
        search: term,
        categoryId: null,
        page: 1,
        pageSize: POS_PAGE_SIZE,
      });

      expect(offline.total).toBe(server.total);
      expect(offline.matchMode).toBe(server.matchMode);
      expect(offline.items.map((item) => item.id)).toEqual(
        server.items.map((item) => item.id),
      );
    }
  });

  it("retrouve exactement les produits du serveur, par catégorie", async () => {
    const store = createMemoryOfflineStore();
    const batch = await readOfflineCatalogBatch(1, "fr");

    await replaceOfflineRows(store.products, batch.products, (product) => product.id);
    await replaceOfflineRows(
      store.categories,
      batch.categories,
      (category) => category.id,
    );

    const local = await store.products.getAll();
    const category = batch.categories[0];

    expect(category).toBeDefined();

    if (category === undefined) {
      return;
    }

    const server = await listPosProducts({
      search: "",
      categoryId: category.id,
      page: 1,
      pageSize: POS_PAGE_SIZE,
      locale: "fr",
    });

    const offline = searchOfflineCatalog(local, {
      search: "",
      categoryId: category.id,
      page: 1,
      pageSize: POS_PAGE_SIZE,
    });

    expect(offline.total).toBe(server.total);
    expect(offline.items.map((item) => item.id)).toEqual(
      server.items.map((item) => item.id),
    );
  });
});

describe("base locale — reçu local (D13, FCT-407, §13.1)", () => {
  it("produit le reçu du modèle, à l'identique", () => {
    const catalogs = JSON.parse(
      readFileSync(resolve(process.cwd(), "locales/fr.json"), "utf8"),
    ) as {
      readonly receipt: {
        readonly appName: string;
        readonly shopLine: string;
        readonly ticket: string;
        readonly date: string;
        readonly cashier: string;
        readonly subtotal: string;
        readonly discount: string;
        readonly total: string;
        readonly payment: string;
        readonly change: string;
        readonly loyalty: string;
        readonly loyaltyRedeemed: string;
        readonly loyaltyPointsUnit: string;
        readonly wholesalePrice: string;
        readonly detailPrice: string;
        readonly creditMarker: string;
        readonly footer: string;
        readonly modes: {
          readonly cash: string;
          readonly momo: string;
          readonly orange: string;
          readonly credit: string;
        };
      };
    };

    const receipt = catalogs.receipt;

    const rendered = renderOfflineReceipt({
      sale: {
        localId: "local-preuve",
        invoiceNo: "REC-20250601-0042",
        soldAt: "2025-06-01T17:34:00.000Z",
        cashierName: "Marie",
        customerId: null,
        lines: [
          {
            productId: "riz",
            name: "Riz Dinor 5kg",
            quantityMilli: 2000,
            unitPrice: "3800.00",
            grossTotal: "7600.00",
            netTotal: "7600.00",
            isWholesale: false,
            detailPriceAuthorized: false,
          },
          {
            productId: "huile",
            name: "Huile 1L",
            quantityMilli: 1000,
            unitPrice: "1100.00",
            grossTotal: "1100.00",
            netTotal: "1100.00",
            isWholesale: false,
            detailPriceAuthorized: false,
          },
          {
            productId: "lait",
            name: "Lait Nido",
            quantityMilli: 10000,
            unitPrice: "320.00",
            grossTotal: "3200.00",
            netTotal: "3200.00",
            isWholesale: true,
            detailPriceAuthorized: false,
          },
        ],
        subTotal: "11900.00",
        discountAmount: "400.00",
        totalAmount: "11500.00",
        amountTendered: "15000.00",
        changeGiven: "3500.00",
      },
      labels: {
        appName: receipt.appName,
        shopLine: receipt.shopLine
          .replace("{area}", "[Quartier]")
          .replace("{phone}", "[6XX XXX XXX]"),
        ticket: receipt.ticket,
        date: receipt.date,
        cashier: receipt.cashier,
        subtotal: receipt.subtotal,
        discount: receipt.discount,
        total: receipt.total,
        payment: receipt.payment,
        change: receipt.change,
        loyalty: receipt.loyalty,
        loyaltyRedeemed: receipt.loyaltyRedeemed,
        loyaltyPointsUnit: receipt.loyaltyPointsUnit,
        loyaltyTotal: null,
        wholesalePrice: receipt.wholesalePrice,
        detailPrice: receipt.detailPrice,
        creditMarker: receipt.creditMarker,
        footer: receipt.footer,
        cashMode: receipt.modes.cash,
        momoMode: receipt.modes.momo,
        orangeMode: receipt.modes.orange,
        creditMode: receipt.modes.credit,
      },
      shop: {
        shopName: null,
        shopArea: "[Quartier]",
        shopPhone: "[6XX XXX XXX]",
      },
      formatQuantity: (quantityMilli: number): string =>
        String(quantityMilli / 1000),
    });

    /*
     * Le modèle est la **source unique** du format : le reçu local lui est
     * identique — à la **ligne de fidélité** près, que le reçu local ne
     * porte pas (les points sont calculés par le serveur) et au **numéro de
     * reçu** près, qui est provisoire.
     */
    const template = readFileSync(
      resolve(process.cwd(), "TEMPLATE_RECU.md"),
      "utf8",
    )
      .replace(/\n$/, "")
      .split("\n")
      .filter((line) => !line.startsWith("Points fidélité :"));

    expect(rendered.text.split("\n")).toEqual(template);

    /* Aucune ligne ne dépasse les 42 colonnes (`§13.1`, règle 2). */
    for (const line of rendered.text.split("\n")) {
      expect(line.length).toBeLessThanOrEqual(42);
    }
  });
});

describe("base locale — vente hors ligne (D9, D10, D11, D12)", () => {
  it("enregistre la vente localement, sans aucune écriture serveur", async () => {
    const store = createMemoryOfflineStore();
    const batch = await readOfflineCatalogBatch(1, "fr");

    await replaceOfflineRows(store.products, batch.products, (product) => product.id);

    const product = batch.products[0];

    expect(product).toBeDefined();

    if (product === undefined) {
      return;
    }

    const before = {
      sales: await prisma.sale.count(),
      saleItems: await prisma.saleItem.count(),
      payments: await prisma.paymentDetail.count(),
      movements: await prisma.stockMovement.count(),
      audits: await prisma.auditLog.count(),
    };

    const outcome = await recordOfflineSale({
      store,
      payload: payloadFixture({
        lines: [
          {
            productId: product.id,
            quantityMilli: 1000,
            discountCents: 0,
            note: "",
          },
        ],
      }),
      lines: [
        cartLineFixture({
          productId: product.id,
          name: product.name,
          unitPriceCents: 380000,
        }),
      ],
      cashierName: "Caissier de la preuve",
      subTotalCents: 380000,
      discountCents: 0,
      totalCents: 380000,
      tenderedCents: 400000,
      changeCents: 20000,
      now: new Date("2026-11-26T08:00:00.000Z"),
    });

    expect(outcome.ok).toBe(true);

    if (outcome.ok) {
      expect(outcome.sale.totalAmount).toBe("3800.00");
      expect(outcome.sale.invoiceNo).toContain("OFFLINE");
      expect(outcome.pending.status).toBe("pending");
      expect(outcome.pending.total).toBe("3800.00");
    }

    const after = {
      sales: await prisma.sale.count(),
      saleItems: await prisma.saleItem.count(),
      payments: await prisma.paymentDetail.count(),
      movements: await prisma.stockMovement.count(),
      audits: await prisma.auditLog.count(),
    };

    /* **Aucune** écriture serveur : ni vente, ni ligne, ni paiement, ni
     * mouvement de stock, ni trace d'audit. */
    expect(after).toEqual(before);
    expect(await countOfflinePendingSales(store)).toBe(1);
  });

  it("refuse hors ligne le crédit et les paiements non espèces", async () => {
    const store = createMemoryOfflineStore();

    const credit = await recordOfflineSale({
      store,
      payload: payloadFixture({
        lines: [
          {
            productId: "produit-1",
            quantityMilli: 1000,
            discountCents: 0,
            note: "",
          },
        ],
        credit: { customerId: "client-1", dueDate: "2026-12-26" },
      }),
      lines: [cartLineFixture()],
      cashierName: "Caissier",
      subTotalCents: 380000,
      discountCents: 0,
      totalCents: 380000,
      tenderedCents: 0,
      changeCents: 0,
      now: new Date("2026-11-26T08:00:00.000Z"),
    });

    expect(credit.ok).toBe(false);

    if (!credit.ok) {
      expect(credit.refusal).toBe("credit-not-allowed-offline");
    }

    const mobile = await recordOfflineSale({
      store,
      payload: payloadFixture({
        lines: [
          {
            productId: "produit-1",
            quantityMilli: 1000,
            discountCents: 0,
            note: "",
          },
        ],
        entries: [{ method: "MOMO", amountCents: 380000, reference: "REF-1" }],
      }),
      lines: [cartLineFixture()],
      cashierName: "Caissier",
      subTotalCents: 380000,
      discountCents: 0,
      totalCents: 380000,
      tenderedCents: 0,
      changeCents: 0,
      now: new Date("2026-11-26T08:00:00.000Z"),
    });

    expect(mobile.ok).toBe(false);

    if (!mobile.ok) {
      expect(mobile.refusal).toBe("payment-not-allowed-offline");
    }

    expect(await countOfflinePendingSales(store)).toBe(0);
  });

  it("applique hors ligne les règles de vente du serveur (RG-011)", async () => {
    const store = createMemoryOfflineStore();
    const batch = await readOfflineCatalogBatch(1, "fr");
    const product = batch.products[0];

    expect(product).toBeDefined();

    if (product === undefined) {
      return;
    }

    await replaceOfflineRows(store.products, batch.products, (row) => row.id);

    const line = {
      productId: product.id,
      quantityMilli: 1000,
      discountCents: 0,
      note: "",
    };

    /* Panier vide : refus `empty-cart`, comme en ligne. */
    const empty = await recordOfflineSale({
      store,
      payload: payloadFixture({ lines: [] }),
      lines: [],
      cashierName: "Caissier",
      subTotalCents: 0,
      discountCents: 0,
      totalCents: 0,
      tenderedCents: 0,
      changeCents: 0,
      now: new Date("2026-11-26T08:00:00.000Z"),
    });

    expect(empty.ok).toBe(false);

    if (!empty.ok) {
      expect(empty.refusal).toBe("empty-cart");
    }

    /* Aucune ligne de paiement : refus `no-payment`. */
    const noPayment = await recordOfflineSale({
      store,
      payload: payloadFixture({ lines: [line], entries: [] }),
      lines: [cartLineFixture({ productId: product.id })],
      cashierName: "Caissier",
      subTotalCents: 380000,
      discountCents: 0,
      totalCents: 380000,
      tenderedCents: 0,
      changeCents: 0,
      now: new Date("2026-11-26T08:00:00.000Z"),
    });

    expect(noPayment.ok).toBe(false);

    if (!noPayment.ok) {
      expect(noPayment.refusal).toBe("no-payment");
    }

    /* Paiement incomplet : refus `payment-incomplete`. */
    const incomplete = await recordOfflineSale({
      store,
      payload: payloadFixture({
        lines: [line],
        entries: [{ method: "CASH", amountCents: 1000, reference: null }],
      }),
      lines: [cartLineFixture({ productId: product.id })],
      cashierName: "Caissier",
      subTotalCents: 380000,
      discountCents: 0,
      totalCents: 380000,
      tenderedCents: 1000,
      changeCents: 0,
      now: new Date("2026-11-26T08:00:00.000Z"),
    });

    expect(incomplete.ok).toBe(false);

    if (!incomplete.ok) {
      expect(incomplete.refusal).toBe("payment-incomplete");
    }

    /* Aucune de ces ventes n'a été écrite localement. */
    expect(await countOfflinePendingSales(store)).toBe(0);
  });

  it("refuse une vente dont le stock local est insuffisant", async () => {
    const store = createMemoryOfflineStore();
    const batch = await readOfflineCatalogBatch(1, "fr");
    const product = batch.products[0];

    expect(product).toBeDefined();

    if (product === undefined) {
      return;
    }

    await replaceOfflineRows(
      store.products,
      [{ ...product, currentStock: 1 }],
      (row) => row.id,
    );

    const outcome = await recordOfflineSale({
      store,
      payload: payloadFixture({
        lines: [
          {
            productId: product.id,
            quantityMilli: 5000,
            discountCents: 0,
            note: "",
          },
        ],
        entries: [{ method: "CASH", amountCents: 1900000, reference: null }],
      }),
      lines: [cartLineFixture({ productId: product.id, quantityMilli: 5000 })],
      cashierName: "Caissier",
      subTotalCents: 1900000,
      discountCents: 0,
      totalCents: 1900000,
      tenderedCents: 1900000,
      changeCents: 0,
      now: new Date("2026-11-26T08:00:00.000Z"),
    });

    expect(outcome.ok).toBe(false);

    if (!outcome.ok) {
      expect(outcome.refusal).toBe("stock-unavailable");
    }

    expect(await countOfflinePendingSales(store)).toBe(0);
  });

  it("décompte le stock des ventes en attente", async () => {
    const store = createMemoryOfflineStore();
    const batch = await readOfflineCatalogBatch(1, "fr");
    const product = batch.products[0];

    expect(product).toBeDefined();

    if (product === undefined) {
      return;
    }

    await replaceOfflineRows(
      store.products,
      [{ ...product, currentStock: 10 }],
      (row) => row.id,
    );

    const outcome = await recordOfflineSale({
      store,
      payload: payloadFixture({
        lines: [
          {
            productId: product.id,
            quantityMilli: 4000,
            discountCents: 0,
            note: "",
          },
        ],
        entries: [{ method: "CASH", amountCents: 1520000, reference: null }],
      }),
      lines: [cartLineFixture({ productId: product.id, quantityMilli: 4000 })],
      cashierName: "Caissier",
      subTotalCents: 1520000,
      discountCents: 0,
      totalCents: 1520000,
      tenderedCents: 1520000,
      changeCents: 0,
      now: new Date("2026-11-26T08:00:00.000Z"),
    });

    expect(outcome.ok).toBe(true);

    /* Une seconde vente du même produit est refusée : le stock local est
     * décrémenté par la première. */
    const second = await recordOfflineSale({
      store,
      payload: payloadFixture({
        lines: [
          {
            productId: product.id,
            quantityMilli: 7000,
            discountCents: 0,
            note: "",
          },
        ],
        entries: [{ method: "CASH", amountCents: 2660000, reference: null }],
      }),
      lines: [cartLineFixture({ productId: product.id, quantityMilli: 7000 })],
      cashierName: "Caissier",
      subTotalCents: 2660000,
      discountCents: 0,
      totalCents: 2660000,
      tenderedCents: 2660000,
      changeCents: 0,
      now: new Date("2026-11-26T08:01:00.000Z"),
    });

    expect(second.ok).toBe(false);

    if (!second.ok) {
      expect(second.refusal).toBe("stock-unavailable");
    }
  });

  it("n'émet une vente en attente qu'une seule fois (idempotence)", async () => {
    const store = createMemoryOfflineStore();
    const pending = {
      id: "local-idempotent",
      payload: payloadFixture(),
      createdAt: "2026-11-26T08:00:00.000Z",
      status: "pending" as const,
      cashierName: "Caissier",
      total: "3800.00",
    };

    await addOfflinePendingSale(store, pending);
    await addOfflinePendingSale(store, pending);

    expect(await countOfflinePendingSales(store)).toBe(1);

    const sales = await listOfflinePendingSales(store);

    expect(sales[0]?.id).toBe("local-idempotent");
  });

  it("attribue un numéro de reçu provisoire unique à chaque vente (D13)", async () => {
    const store = createMemoryOfflineStore();
    const batch = await readOfflineCatalogBatch(1, "fr");
    const product = batch.products[0];

    expect(product).toBeDefined();

    if (product === undefined) {
      return;
    }

    await replaceOfflineRows(store.products, batch.products, (row) => row.id);

    const numbers: string[] = [];

    for (let index = 0; index < 3; index += 1) {
      const outcome = await recordOfflineSale({
        store,
        payload: payloadFixture({
          lines: [
            {
              productId: product.id,
              quantityMilli: 1000,
              discountCents: 0,
              note: "",
            },
          ],
          entries: [{ method: "CASH", amountCents: 380000, reference: null }],
        }),
        lines: [cartLineFixture({ productId: product.id })],
        cashierName: "Caissier",
        subTotalCents: 380000,
        discountCents: 0,
        totalCents: 380000,
        tenderedCents: 380000,
        changeCents: 0,
        now: new Date("2026-11-26T08:00:00.000Z"),
      });

      expect(outcome.ok).toBe(true);

      if (outcome.ok) {
        numbers.push(outcome.sale.invoiceNo);
      }
    }

    /* Les trois reçus provisoires sont **distincts** et numérotés. */
    expect(new Set(numbers).size).toBe(3);
    expect(numbers[0]).toBe("REC-20261126-OFFLINE-0001");
    expect(numbers[1]).toBe("REC-20261126-OFFLINE-0002");
    expect(numbers[2]).toBe("REC-20261126-OFFLINE-0003");

    /* Aucun de ces numéros ne peut entrer en collision avec un définitif. */
    for (const number of numbers) {
      expect(number).not.toMatch(/^REC-[0-9]{8}-[0-9]{4}$/);
    }
  });

  it("ordonne la file de synchronisation par horodatage", async () => {
    const store = createMemoryOfflineStore();

    await addOfflinePendingSale(store, {
      id: "local-2",
      payload: payloadFixture(),
      createdAt: "2026-11-26T09:00:00.000Z",
      status: "pending",
      cashierName: "Caissier",
      total: "3800.00",
    });

    await addOfflinePendingSale(store, {
      id: "local-1",
      payload: payloadFixture(),
      createdAt: "2026-11-26T08:00:00.000Z",
      status: "pending",
      cashierName: "Caissier",
      total: "3800.00",
    });

    const sales = await listOfflinePendingSales(store);

    expect(sales.map((sale) => sale.id)).toEqual(["local-1", "local-2"]);
  });
});
