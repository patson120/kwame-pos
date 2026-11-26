import "dotenv/config";

import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Tests de **service** de la synchronisation hors-ligne — sous-lot `P5.2`
 * (`FCT-903`, `NFR-02`, `RG-001`, `RG-003`, `SEC-01`, `D2`, `D4`, `D5`,
 * `D6`, `D9`, `D11`, `D13`, `D15`).
 *
 * ## Le test s'exécute dans un **schéma PostgreSQL isolé**
 *
 * Les fichiers de test s'exécutent **en parallèle** sur la même base, et
 * plusieurs tests de régression comparent des **comptages globaux** : le
 * test de synchronisation s'exécute donc dans un **schéma dédié**, dont les
 * tables sont créées par les migrations du projet. Aucun code de production
 * n'est modifié.
 *
 * ## Le poste et le serveur sont **le même code**
 *
 * Le service de synchronisation (`src/lib/offline/offline-sync-service.ts`)
 * ne connaît pas le serveur : il pousse par un **adaptateur**. Le test
 * injecte un adaptateur qui appelle le **vrai** service de vente
 * (`validatePosSale`) : les règles vérifiées ici sont donc exactement celles
 * qui s'appliquent sur le poste.
 */

/**
 * Client Prisma du schéma isolé et URL de connexion correspondante.
 */
const { testDatabaseUrl } = vi.hoisted(() => {
  const base = new URL(
    process.env["DATABASE_URL"] ??
      "postgresql://kwame:kwame_dev_2026@127.0.0.1:5432/kwame?schema=public",
  );

  base.searchParams.set("schema", "p52_isolated");

  return { testDatabaseUrl: base.toString() };
});

/**
 * Le client du schéma isolé **remplace** le client partagé pour ce fichier.
 */
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");

  return {
    prisma: new PrismaClient({ datasourceUrl: testDatabaseUrl }),
  };
});

const { prisma: testClient } = await import("@/lib/db");
const { createOfflineSyncLock } = await import("@/lib/offline/offline-sync");
const { createMemoryOfflineStore } = await import(
  "@/lib/offline/memory-store"
);
const {
  pushOfflinePendingSales,
  recoverInterruptedOfflineSends,
} = await import("@/lib/offline/offline-sync-service");
const { validatePosSale } = await import("@/server/sales/sale-service");

import type { OfflineSyncAdapter } from "@/lib/offline/offline-sync-service";

/** Type de la vente transmise au service. */
type ValidateSaleInput = Parameters<typeof validatePosSale>[1];

/** Prix de vente du produit vendu, en centimes (3 800 FCFA). */
const PRICE_CENTS = 380_000;

/** Coût unitaire du produit vendu, en centimes (3 200 FCFA). */
const COST_CENTS = 320_000;

/** Stock initial des produits vendus. */
const STOCK = 10;

/**
 * Instant de référence du test — les ventes hors-ligne sont datées **par
 * rapport à lui**, et non à une date fixe : un instant figé pourrait tomber
 * dans le futur selon l'heure d'exécution.
 */
const BASE_TIME = Date.now();

/**
 * Calcule un instant situé dans le passé, en minutes.
 *
 * @param minutes Nombre de minutes avant l'instant de référence.
 * @returns L'instant, en ISO 8601.
 */
function minutesAgo(minutes: number): string {
  return new Date(BASE_TIME - minutes * 60_000).toISOString();
}

/** Identifiant de la caisse créée par le test. */
let registerId = "";

/** Identifiant du shift ouvert créé par le test. */
let shiftId = "";

/** Identifiant du shift **clos** créé par le test. */
let closedShiftId = "";

/** Identifiant du produit vendu. */
let productId = "";

/** Identifiant du second produit vendu. */
let otherProductId = "";

/**
 * Auteur des ventes du test — un caissier créé pour la preuve.
 */
const actor: { id: string; name: string } = { id: "", name: "Caissier P5.2" };

/**
 * Convertit un montant en centimes entiers en chaîne décimale exacte.
 *
 * @param cents Montant en centimes entiers.
 * @returns La chaîne décimale correspondante.
 */
function fromCentsToString(cents: number): string {
  return new Prisma.Decimal(cents).div(100).toFixed(2);
}

/**
 * Construit une ligne de panier transmise au serveur.
 *
 * @param productId_ Produit de la ligne.
 * @param quantityMilli Quantité en milli-unités.
 * @returns La ligne transmise.
 */
function line(
  productId_: string,
  quantityMilli = 1_000,
): ValidateSaleInput["lines"][number] {
  return {
    productId: productId_,
    quantityMilli,
    discountCents: 0,
    note: "",
    detailPriceAuthorization: null,
  };
}

/**
 * Construit une vente **hors ligne** transmise au serveur — `D2`, `D3`.
 *
 * @param overrides Champs à surcharger.
 * @returns La vente transmise.
 */
function offlineSale(
  overrides: Partial<ValidateSaleInput> = {},
): ValidateSaleInput {
  return {
    shiftId,
    sourceTicketId: null,
    customerId: null,
    lines: [line(productId)],
    ticketDiscountCents: 0,
    entries: [{ method: "CASH", amountCents: PRICE_CENTS }],
    credit: null,
    managerAuthorizations: [],
    ...overrides,
  };
}

/**
 * Construit une vente locale de fixture — `D9`.
 *
 * @param overrides Champs à surcharger.
 * @returns La vente locale.
 */
function localSale(overrides: {
  readonly id: string;
  readonly createdAt: string;
  readonly total: string;
  readonly lines?: readonly {
    readonly productId: string;
    readonly quantityMilli: number;
  }[];
}) {
  const lines = overrides.lines ?? [
    { productId, quantityMilli: 1_000 },
  ];

  return {
    id: overrides.id,
    payload: {
      shiftId,
      sourceTicketId: null,
      customerId: null,
      lines: lines.map((entry) => ({
        productId: entry.productId,
        quantityMilli: entry.quantityMilli,
        discountCents: 0,
        note: "",
      })),
      ticketDiscountCents: 0,
      entries: [
        { method: "CASH" as const, amountCents: PRICE_CENTS, reference: null },
      ],
      credit: null,
      managerAuthorizations: [],
      loyaltyPointsToRedeem: 0,
    },
    createdAt: overrides.createdAt,
    status: "pending" as const,
    cashierName: actor.name,
    total: overrides.total,
  };
}

/**
 * Adaptateur de poussée appelant le **vrai** service de vente.
 *
 * @returns L'adaptateur.
 */
function serverAdapter(): OfflineSyncAdapter {
  return {
    push: async (row) => {
      const result = await validatePosSale(actor, {
        shiftId: row.payload.shiftId,
        sourceTicketId: row.payload.sourceTicketId,
        customerId: row.payload.customerId,
        lines: row.payload.lines,
        ticketDiscountCents: row.payload.ticketDiscountCents,
        entries: row.payload.entries,
        credit: row.payload.credit,
        managerAuthorizations: row.payload.managerAuthorizations,
        loyaltyPointsToRedeem: row.payload.loyaltyPointsToRedeem,
        offlineLocalId: row.id,
        soldAt: row.createdAt,
      });

      if (!result.ok) {
        return {
          status: result.code === "shift-closed" ? "retry" : "conflict",
          saleId: null,
          invoiceNo: null,
          recordedAmount: null,
          refusedLines: [],
          stockLevels: [],
          reason: result.sync?.refusal ?? result.code,
        };
      }

      return {
        status:
          result.sync?.status === "already-synced"
            ? "already-synced"
            : result.sync?.status === "partial"
              ? "partial"
              : "synced",
        saleId: result.data.saleId,
        invoiceNo: result.data.invoiceNo,
        recordedAmount: result.data.totalAmount,
        refusedLines: (result.sync?.refusedLines ?? []).map((refused) => ({
          productId: refused.productId,
          productName: refused.productName,
          quantity: refused.quantity,
          unitPrice: refused.unitPrice,
          totalAmount: refused.totalAmount,
        })),
        stockLevels: (result.sync?.stockLevels ?? []).map((level) => ({
          productId: level.productId,
          currentStock: level.currentStock,
        })),
        reason: null,
      };
    },
  };
}

/**
 * Garantit que le schéma isolé porte **exactement** les migrations du
 * projet.
 */
async function ensureIsolatedSchema(): Promise<void> {
  const migrationsDirectory = resolve(process.cwd(), "prisma/migrations");
  const expected = readdirSync(migrationsDirectory, {
    withFileTypes: true,
  }).filter((entry) => entry.isDirectory()).length;

  let applied = 0;

  try {
    const rows = await testClient.$queryRaw<readonly { readonly count: bigint }[]>(
      Prisma.sql`SELECT count(*)::bigint AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
    );

    applied = Number(rows[0]?.count ?? 0);
  } catch {
    applied = 0;
  }

  if (applied > 0 && applied >= expected) {
    return;
  }

  execFileSync(
    resolve(process.cwd(), "node_modules/.bin/prisma"),
    ["migrate", "deploy"],
    {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: testDatabaseUrl },
      stdio: "ignore",
    },
  );
}

beforeAll(async () => {
  await ensureIsolatedSchema();

  await testClient.auditLog.deleteMany({});
  await testClient.stockMovement.deleteMany({});
  await testClient.paymentDetail.deleteMany({});
  await testClient.debt.deleteMany({});
  await testClient.saleItem.deleteMany({});
  await testClient.sale.deleteMany({});
  await testClient.shift.deleteMany({});
  await testClient.register.deleteMany({});
  await testClient.customer.deleteMany({});
  await testClient.product.deleteMany({});
  await testClient.category.deleteMany({});
  await testClient.shopSettings.deleteMany({});
  await testClient.user.deleteMany({});

  const category = await testClient.category.create({
    data: { nameFr: "Preuve P5.2", nameEn: "Proof P5.2" },
    select: { id: true },
  });

  const cashier = await testClient.user.create({
    data: {
      name: actor.name,
      email: "p52-cashier@example.test",
      pinCode: bcrypt.hashSync("2222", 10),
      role: "CASHIER",
    },
    select: { id: true },
  });

  actor.id = cashier.id;

  await testClient.shopSettings.create({
    data: {
      id: "shop-default",
      shopName: "KWAMÉ POS Super-App",
      loyaltyPointValue: 1000,
    },
    select: { id: true },
  });

  const register = await testClient.register.create({
    data: { name: "Caisse de test P5.2", isOpen: true },
    select: { id: true },
  });

  registerId = register.id;

  const product = await testClient.product.create({
    data: {
      name: "Article de test P5.2",
      barcode: "P52-0001",
      categoryId: category.id,
      costPrice: fromCentsToString(COST_CENTS),
      sellPrice: fromCentsToString(PRICE_CENTS),
      currentStock: STOCK,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  productId = product.id;

  const other = await testClient.product.create({
    data: {
      name: "Second article de test P5.2",
      barcode: "P52-0002",
      categoryId: category.id,
      costPrice: fromCentsToString(COST_CENTS),
      sellPrice: fromCentsToString(PRICE_CENTS),
      currentStock: STOCK,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  otherProductId = other.id;

  const shift = await testClient.shift.create({
    data: {
      registerId,
      cashierId: actor.id,
      openedAt: new Date(BASE_TIME - 120 * 60_000),
      startingCash: fromCentsToString(0),
    },
    select: { id: true },
  });

  shiftId = shift.id;

  /*
   * Un shift **clos** : sa fenêtre est comprise entre l'ouverture et la
   * clôture. Une vente hors-ligne faite **pendant** cette fenêtre lui est
   * rattachée (`D9`) ; une vente faite **avant** l'ouverture est refusée.
   */
  const closedShift = await testClient.shift.create({
    data: {
      registerId,
      cashierId: actor.id,
      openedAt: new Date(BASE_TIME - 60 * 60_000),
      closedAt: new Date(BASE_TIME - 10 * 60_000),
      startingCash: fromCentsToString(0),
    },
    select: { id: true },
  });

  closedShiftId = closedShift.id;
});

afterAll(async () => {
  await testClient.$disconnect();
});

describe("synchronisation — une vente, une vente serveur (D2, D6)", () => {
  it("pousse une vente hors-ligne et n'écrit qu'une seule vente serveur", async () => {
    const store = createMemoryOfflineStore();
    const localId = "local-p52-unique";

    await store.pendingSales.put(
      localSale({
        id: localId,
        createdAt: minutesAgo(50),
        total: "3800.00",
      }),
    );

    const before = await testClient.sale.count();

    const report = await pushOfflinePendingSales({
      store,
      adapter: serverAdapter(),
      lock: createOfflineSyncLock(),
    });

    expect(report?.synced).toBe(1);
    expect(report?.partial).toBe(0);
    expect(report?.conflicts).toBe(0);

    const after = await testClient.sale.count();

    expect(after - before).toBe(1);

    const sale = await testClient.sale.findUnique({
      where: { offlineLocalId: localId },
      select: {
        id: true,
        invoiceNo: true,
        soldAt: true,
        createdAt: true,
        totalAmount: true,
        offlineLocalId: true,
        items: { select: { productId: true, quantity: true } },
        payments: { select: { method: true, amount: true } },
      },
    });

    expect(sale).not.toBeNull();
    expect(sale?.invoiceNo).toMatch(/^REC-[0-9]{8}-[0-9]{4}$/);
    expect(sale?.totalAmount.toFixed(2)).toBe("3800.00");
    expect(sale?.items).toHaveLength(1);
    expect(sale?.items[0]?.productId).toBe(productId);
    expect(sale?.payments).toHaveLength(1);
    expect(sale?.payments[0]?.amount.toFixed(2)).toBe("3800.00");

    /* La vente locale passe à l'état terminal « sent ». */
    const row = await store.pendingSales.get(localId);

    expect(row?.status).toBe("sent");
    expect(row?.invoiceNo).toBe(sale?.invoiceNo);
  });

  it("reconnaît une vente déjà synchronisée et n'en crée pas de seconde", async () => {
    const store = createMemoryOfflineStore();
    const localId = "local-p52-idempotent";

    await store.pendingSales.put(
      localSale({
        id: localId,
        createdAt: minutesAgo(45),
        total: "3800.00",
      }),
    );

    const adapter = serverAdapter();

    const first = await pushOfflinePendingSales({
      store,
      adapter,
      lock: createOfflineSyncLock(),
    });

    expect(first?.synced).toBe(1);

    const created = await testClient.sale.findUnique({
      where: { offlineLocalId: localId },
      select: { id: true, invoiceNo: true, totalAmount: true },
    });

    /*
     * La vente locale est **remise** en attente : le poste ne fait donc pas
     * confiance à son état local, il **rejoue** la vente.
     */
    const row = await store.pendingSales.get(localId);

    expect(row?.status).toBe("sent");

    await store.pendingSales.put({
      ...(row ?? localSale({
        id: localId,
        createdAt: minutesAgo(45),
        total: "3800.00",
      })),
      status: "pending",
    });

    const before = await testClient.sale.count();

    const second = await pushOfflinePendingSales({
      store,
      adapter,
      lock: createOfflineSyncLock(),
    });

    const after = await testClient.sale.count();

    expect(second?.synced).toBe(1);
    expect(after - before).toBe(0);

    const unchanged = await testClient.sale.findUnique({
      where: { offlineLocalId: localId },
      select: { id: true, invoiceNo: true, totalAmount: true },
    });

    expect(unchanged?.id).toBe(created?.id);
    expect(unchanged?.invoiceNo).toBe(created?.invoiceNo);
    expect(unchanged?.totalAmount.toFixed(2)).toBe(
      created?.totalAmount.toFixed(2),
    );
  });

  it("conserve l'instant local comme date de vente et l'instant serveur comme horodatage", async () => {
    const localId = "local-p52-dates";
    const soldAt = minutesAgo(40);

    const result = await validatePosSale(actor, {
      ...offlineSale(),
      offlineLocalId: localId,
      soldAt,
    });

    expect(result.ok).toBe(true);

    const sale = await testClient.sale.findUnique({
      where: { offlineLocalId: localId },
      select: { soldAt: true, createdAt: true },
    });

    expect(sale?.soldAt?.toISOString()).toBe(soldAt);
    expect(sale?.createdAt.getTime()).toBeGreaterThan(
      Date.parse(soldAt) - 60_000,
    );
  });
});

describe("synchronisation — conflit de stock tranché par le fait le plus récent (D4, D5)", () => {
  it("refuse la ligne dont le stock a été modifié après la vente, et trace l'écart", async () => {
    const localId = "local-p52-conflit";
    const soldAt = minutesAgo(35);

    /*
     * Le stock du produit est modifié **après** l'instant de la vente
     * hors-ligne : le **fait le plus récent** l'emporte (`D4`).
     */
    await testClient.stockMovement.create({
      data: {
        productId,
        type: "ADJUSTMENT",
        quantity: -1,
        unitCost: fromCentsToString(COST_CENTS),
        reason: "inventaire pendant la coupure",
        userId: actor.id,
        createdAt: new Date(BASE_TIME - 30 * 60_000),
      },
      select: { id: true },
    });

    /*
     * La vente porte **deux** lignes : une seule est refusée. La vente est
     * donc enregistrée **partiellement**, avec le total **réellement**
     * enregistré (`D5`).
     */
    const result = await validatePosSale(actor, {
      ...offlineSale({ lines: [line(productId), line(otherProductId)] }),
      offlineLocalId: localId,
      soldAt,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.sync?.status).toBe("partial");
    expect(result.sync?.refusedLines).toHaveLength(1);
    expect(result.sync?.refusedLines[0]?.productId).toBe(productId);
    expect(result.sync?.refusedLines[0]?.reason).toBe("stock-conflict");
    expect(result.sync?.differenceAmount).toBe("3800.00");
    expect(result.sync?.tenderedAmount).toBe("7600.00");
    expect(result.sync?.recordedAmount).toBe("3800.00");

    /* La vente enregistrée ne porte **plus** la ligne refusée. */
    const sale = await testClient.sale.findUnique({
      where: { offlineLocalId: localId },
      select: {
        totalAmount: true,
        subTotal: true,
        items: { select: { productId: true } },
        payments: { select: { amount: true } },
      },
    });

    expect(sale?.items).toHaveLength(1);
    expect(sale?.items[0]?.productId).toBe(otherProductId);
    expect(sale?.totalAmount.toFixed(2)).toBe("3800.00");
    expect(sale?.subTotal.toFixed(2)).toBe("3800.00");

    /* La somme des lignes de paiement vaut **exactement** le total. */
    expect(sale?.payments).toHaveLength(1);
    expect(sale?.payments[0]?.amount.toFixed(2)).toBe("3800.00");

    /* L'écart est **tracé** (`D5`, `SEC-01`). */
    const audit = await testClient.auditLog.findFirst({
      where: { action: "OFFLINE_SALE_PARTIAL" },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    });

    expect(audit).not.toBeNull();

    const details = JSON.parse(audit?.details ?? "{}") as Record<
      string,
      unknown
    >;

    expect(details["localId"]).toBe(localId);
    expect(details["tenderedAmount"]).toBe("7600.00");
    expect(details["recordedAmount"]).toBe("3800.00");
    expect(details["differenceAmount"]).toBe("3800.00");
    expect(Array.isArray(details["refusedLines"])).toBe(true);
    expect((details["refusedLines"] as unknown[]).length).toBe(1);
  });

  it("refuse la vente entière quand toutes ses lignes sont en conflit", async () => {
    const localId = "local-p52-conflit-total";

    await testClient.stockMovement.create({
      data: {
        productId: otherProductId,
        type: "ADJUSTMENT",
        quantity: -1,
        unitCost: fromCentsToString(COST_CENTS),
        reason: "inventaire pendant la coupure",
        userId: actor.id,
        createdAt: new Date(BASE_TIME - 20 * 60_000),
      },
      select: { id: true },
    });

    const result = await validatePosSale(actor, {
      ...offlineSale({ lines: [line(otherProductId)] }),
      offlineLocalId: localId,
      soldAt: minutesAgo(25),
    });

    expect(result.ok).toBe(false);
    expect(result.sync?.refusal).toBe("stock-conflict");

    const sale = await testClient.sale.findUnique({
      where: { offlineLocalId: localId },
      select: { id: true },
    });

    expect(sale).toBeNull();
  });
});

describe("synchronisation — shift clos (D9)", () => {
  it("rattache au shift clos une vente faite pendant son ouverture", async () => {
    const localId = "local-p52-shift-apres";

    const result = await validatePosSale(actor, {
      ...offlineSale({ shiftId: closedShiftId }),
      offlineLocalId: localId,
      soldAt: minutesAgo(30),
    });

    expect(result.ok).toBe(true);

    const sale = await testClient.sale.findUnique({
      where: { offlineLocalId: localId },
      select: { shiftId: true },
    });

    expect(sale?.shiftId).toBe(closedShiftId);
  });

  it("refuse une vente faite hors de la fenêtre du shift clos", async () => {
    const localId = "local-p52-shift-avant";

    const result = await validatePosSale(actor, {
      ...offlineSale({ shiftId: closedShiftId }),
      offlineLocalId: localId,
      soldAt: minutesAgo(90),
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("shift-closed");
    expect(result.sync?.refusal).toBe("shift-outside-window");

    const sale = await testClient.sale.findUnique({
      where: { offlineLocalId: localId },
      select: { id: true },
    });

    expect(sale).toBeNull();
  });
});

describe("synchronisation — flottants et caisse inchangés (D13)", () => {
  it("n'incrémente ni le flottant mobile ni la caisse", async () => {
    const localId = "local-p52-flotants";

    const before = await testClient.shift.findUnique({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    const movementsBefore = await testClient.shiftCashMovement.count({
      where: { shiftId },
    });

    const result = await validatePosSale(actor, {
      ...offlineSale(),
      offlineLocalId: localId,
      soldAt: minutesAgo(15),
    });

    expect(result.ok).toBe(true);

    const after = await testClient.shift.findUnique({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    const movementsAfter = await testClient.shiftCashMovement.count({
      where: { shiftId },
    });

    expect(after?.momoFloat.toFixed(2)).toBe(before?.momoFloat.toFixed(2));
    expect(after?.orangeFloat.toFixed(2)).toBe(
      before?.orangeFloat.toFixed(2),
    );
    expect(movementsAfter).toBe(movementsBefore);
  });

  it("n'ouvre aucune dette hors-ligne (D12)", async () => {
    const localId = "local-p52-dette";

    await validatePosSale(actor, {
      ...offlineSale(),
      offlineLocalId: localId,
      soldAt: minutesAgo(12),
    });

    const debts = await testClient.debt.count({
      where: { sale: { offlineLocalId: localId } },
    });

    expect(debts).toBe(0);
  });
});

describe("service de synchronisation — états, ordre et reprise (D6, D7, D15)", () => {
  it("pousse les ventes dans l'ordre chronologique", async () => {
    const store = createMemoryOfflineStore();
    const pushed: string[] = [];

    await store.pendingSales.put(
      localSale({
        id: "local-p52-b",
        createdAt: minutesAgo(20),
        total: "3800.00",
      }),
    );
    await store.pendingSales.put(
      localSale({
        id: "local-p52-a",
        createdAt: minutesAgo(30),
        total: "3800.00",
      }),
    );

    const report = await pushOfflinePendingSales({
      store,
      adapter: {
        push: (row) => {
          pushed.push(row.id);

          return Promise.resolve({
            status: "synced" as const,
            saleId: `sale-${row.id}`,
            invoiceNo: `REC-20261126-${String(pushed.length).padStart(4, "0")}`,
            recordedAmount: row.total,
            refusedLines: [],
            stockLevels: [],
            reason: null,
          });
        },
      },
      lock: createOfflineSyncLock(),
    });

    expect(pushed).toEqual(["local-p52-a", "local-p52-b"]);
    expect(report?.pushed).toBe(2);
    expect(report?.synced).toBe(2);
  });

  it("laisse la vente rejouable après un échec réseau", async () => {
    const store = createMemoryOfflineStore();
    const localId = "local-p52-reseau";

    await store.pendingSales.put(
      localSale({
        id: localId,
        createdAt: minutesAgo(40),
        total: "3800.00",
      }),
    );

    const report = await pushOfflinePendingSales({
      store,
      adapter: {
        push: () => Promise.reject(new Error("réseau coupé")),
      },
      lock: createOfflineSyncLock(),
    });

    expect(report?.retryable).toBe(1);

    const row = await store.pendingSales.get(localId);

    expect(row?.status).toBe("pending");
    expect(row?.failureReason).toBe("network-error");
  });

  it("ne pousse qu'une fois à la fois (D8)", async () => {
    const store = createMemoryOfflineStore();
    const lock = createOfflineSyncLock();
    let concurrent = 0;
    let maximum = 0;

    await store.pendingSales.put(
      localSale({
        id: "local-p52-verrou",
        createdAt: minutesAgo(50),
        total: "3800.00",
      }),
    );

    const adapter: OfflineSyncAdapter = {
      push: async (row) => {
        concurrent += 1;
        maximum = Math.max(maximum, concurrent);

        await new Promise<void>((resolve) => {
          setTimeout(resolve, 10);
        });

        concurrent -= 1;

        return {
          status: "synced",
          saleId: "sale-1",
          invoiceNo: "REC-20261126-0001",
          recordedAmount: row.total,
          refusedLines: [],
          stockLevels: [],
          reason: null,
        };
      },
    };

    const [first, second] = await Promise.all([
      pushOfflinePendingSales({ store, adapter, lock }),
      pushOfflinePendingSales({ store, adapter, lock }),
    ]);

    expect(maximum).toBe(1);
    expect([first, second].filter((report) => report !== null)).toHaveLength(1);
  });

  it("remet en attente une vente interrompue (NFR-02)", async () => {
    const store = createMemoryOfflineStore();
    const localId = "local-p52-interrompue";

    await store.pendingSales.put({
      ...localSale({
        id: localId,
        createdAt: minutesAgo(60),
        total: "3800.00",
      }),
      status: "sending",
    });

    const recovered = await recoverInterruptedOfflineSends(store);

    expect(recovered).toBe(1);

    const row = await store.pendingSales.get(localId);

    expect(row?.status).toBe("pending");
  });

  it("realigne le stock local sur les niveaux serveur (D11)", async () => {
    const store = createMemoryOfflineStore();
    const localId = "local-p52-stock";

    await store.products.put({
      id: productId,
      name: "Article de test P5.2",
      sellPrice: "3800.00",
      wholesalePrice: null,
      wholesaleMinQty: null,
      currentStock: STOCK,
      alertThreshold: 2,
      stockLevel: "in-stock",
      categoryId: "categorie-1",
      categoryLabel: "Preuve P5.2",
      categoryColor: "#059669",
      barcode: "P52-0001",
      unit: "pièce",
      image3dUrl: null,
    });

    await store.pendingSales.put(
      localSale({
        id: localId,
        createdAt: minutesAgo(70),
        total: "3800.00",
      }),
    );

    const report = await pushOfflinePendingSales({
      store,
      adapter: {
        push: (row) =>
          Promise.resolve({
            status: "synced" as const,
            saleId: "sale-1",
            invoiceNo: "REC-20261126-0001",
            recordedAmount: row.total,
            refusedLines: [],
            stockLevels: [{ productId, currentStock: 4 }],
            reason: null,
          }),
      },
      lock: createOfflineSyncLock(),
    });

    expect(report?.synced).toBe(1);

    const product = await store.products.get(productId);

    expect(product?.currentStock).toBe(4);
  });
});
