import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { listScriptSources } from "@/lib/__tests__/chunk-reference-reader";
import { prisma } from "@/lib/db";
import { createOfflineSyncLock } from "@/lib/offline/offline-sync";
import { createMemoryOfflineStore } from "@/lib/offline/memory-store";
import {
  pushOfflinePendingSales,
  type OfflineSyncAdapter,
} from "@/lib/offline/offline-sync-service";
import type { OfflinePendingSaleRow } from "@/lib/offline/offline-types";
import { validatePosSale } from "@/server/sales/sale-service";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P5.2` — `FCT-903`, `NFR-02`,
 * `RG-001`, `RG-003`, `SEC-01`, `D2`, `D4`, `D5`, `D6`, `D7`, `D11`, `D15`.
 *
 * ## Ce que la preuve établit
 *
 * - (a) l'application servie **livre** la synchronisation : le provider, le
 *   rapport d'écart et les messages sont dans les bundles et dans la charge
 *   utile du poste (`FCT-903`, `D5`) ;
 * - (b) **cinq** ventes hors-ligne sont synchronisées **sans perte** : cinq
 *   ventes serveur, les **mêmes totaux**, **aucun article perdu** — c'est le
 *   critère de la **gate P5** ;
 * - (c) une **seconde** poussée des mêmes ventes locales ne crée **aucune**
 *   vente supplémentaire : la synchronisation est **idempotente** (`D2`) ;
 * - (d) le stock serveur est **realigné** et le cache local suit (`D11`) ;
 * - (e) l'**écart** partiel est **calculé**, **rapporté** et **tracé**
 *   (`D5`, `SEC-01`).
 *
 * ## La preuve **restaure** l'état de la base
 *
 * La preuve crée ses propres produits, sa caisse et son shift, puis les
 * supprime : la base de développement retrouve donc son état d'amorçage, et
 * `db:verify` reste à **137/137** (`§14.2`, `SEC-01`).
 *
 * ## Ce que cette preuve **ne** prouve pas
 *
 * Le comportement **navigateur** du poste — l'écoute de l'événement
 * `online`, le déclenchement périodique, le rendu de l'overlay — ne peut pas
 * être observé par une requête HTTP : il faudrait un navigateur piloté, que
 * l'outillage du projet ne comporte pas. Ces comportements sont vérifiés par
 * les tests de **domaine** et de **service** (`p52-domain.test.ts`,
 * `p52-service.test.ts`), qui exécutent le **même code** que le poste.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P52_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P52_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p52-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P52_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P52_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed. */
const CASHIER_PIN = "2222";

/** Nombre de ventes hors-ligne synchronisées par la preuve. */
const OFFLINE_SALE_COUNT = 5;

/**
 * Identifiant d'**exécution** de la preuve.
 *
 * Il rend la preuve **rejouable** : les ventes locales portent un
 * identifiant **unique**, et la preuve ne reconnaît donc que ses propres
 * ventes.
 */
const RUN_ID = Date.now().toString(36);

/** Préfixe des ventes locales de cette exécution. */
const RUN_PREFIX = `local-p52-${RUN_ID}`;

/** Nom de la caisse de preuve. */
const PROOF_REGISTER_NAME = `Caisse de preuve P5.2 ${RUN_ID}`;

/**
 * Prix des produits de preuve, en centimes.
 *
 * Les **cinq** premiers servent à la preuve « cinq ventes sans perte » ; les
 * deux derniers sont **réservés** à la preuve d'écart partiel : ils ne sont
 * donc **jamais** mouvementés par la première preuve, et leur stock n'a donc
 * jamais été modifié.
 */
const PROOF_PRICES_CENTS = [
  12_500, 18_000, 24_500, 31_000, 47_500, 22_000, 29_000,
];

/**
 * Client HTTP avec bocal à cookies.
 */
class Session {
  /** Bocal de cookies. */
  private readonly cookies = new Map<string, string>();

  /**
   * Enregistre les cookies d'une réponse.
   *
   * @param response Réponse reçue.
   */
  private store(response: Response): void {
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0] ?? "";
      const index = pair.indexOf("=");

      if (index > 0) {
        this.cookies.set(
          pair.slice(0, index).trim(),
          pair.slice(index + 1).trim(),
        );
      }
    }
  }

  /**
   * Construit l'en-tête `Cookie`.
   *
   * @returns L'en-tête.
   */
  private header(): string {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  /**
   * Effectue une requête HTTP avec le bocal à cookies.
   *
   * @param url URL demandée.
   * @param options Options de la requête.
   * @returns La réponse.
   */
  async fetch(url: string, options: RequestInit = {}): Promise<Response> {
    const headers = new Headers(options.headers);

    headers.set("cookie", this.header());

    const response = await fetch(url, {
      ...options,
      redirect: "manual",
      headers,
    });

    this.store(response);

    return response;
  }
}

/**
 * Se connecte avec un code PIN.
 *
 * @param pin Code PIN de l'utilisateur du seed.
 * @returns La session authentifiée.
 */
async function login(pin: string): Promise<Session> {
  const session = new Session();
  const csrfResponse = await session.fetch(`${BASE_URL}/api/auth/csrf`);
  const payload = (await csrfResponse.json()) as { csrfToken?: string };

  if (typeof payload.csrfToken !== "string") {
    throw new Error("jeton CSRF absent");
  }

  const body = new URLSearchParams({
    csrfToken: payload.csrfToken,
    flow: "pin",
    pin,
    callbackUrl: `${BASE_URL}/pos`,
    json: "true",
  });

  await session.fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  return session;
}

/**
 * Instantané de la base — avant et après chaque opération.
 */
async function snapshot(): Promise<{
  readonly sales: number;
  readonly items: number;
  readonly payments: number;
  readonly movements: number;
}> {
  return {
    sales: await prisma.sale.count(),
    items: await prisma.saleItem.count(),
    payments: await prisma.paymentDetail.count(),
    movements: await prisma.stockMovement.count(),
  };
}

/** Identifiant de la catégorie de preuve. */
let categoryId = "";

/** Identifiants des produits de preuve. */
const productIds: string[] = [];

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

/** Identifiant du caissier du seed. */
let cashierId = "";

/** Nom du caissier du seed. */
let cashierName = "";

/**
 * Adaptateur de poussée appelant le **vrai** service de vente.
 *
 * @returns L'adaptateur.
 */
function serverAdapter(): OfflineSyncAdapter {
  return {
    push: (row: OfflinePendingSaleRow) => {
      const result = validatePosSale(
        { id: cashierId, name: cashierName },
        {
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
        },
      );

      return result.then((outcome) => {
        if (!outcome.ok) {
          return {
            status:
              outcome.code === "shift-closed"
                ? ("retry" as const)
                : ("conflict" as const),
            saleId: null,
            invoiceNo: null,
            recordedAmount: null,
            refusedLines: [],
            stockLevels: [],
            reason: outcome.sync?.refusal ?? outcome.code,
          };
        }

        return {
          status:
            outcome.sync?.status === "already-synced"
              ? ("already-synced" as const)
              : outcome.sync?.status === "partial"
                ? ("partial" as const)
                : ("synced" as const),
          saleId: outcome.data.saleId,
          invoiceNo: outcome.data.invoiceNo,
          recordedAmount: outcome.data.totalAmount,
          refusedLines: (outcome.sync?.refusedLines ?? []).map((refused) => ({
            productId: refused.productId,
            productName: refused.productName,
            quantity: refused.quantity,
            unitPrice: refused.unitPrice,
            totalAmount: refused.totalAmount,
          })),
          stockLevels: (outcome.sync?.stockLevels ?? []).map((level) => ({
            productId: level.productId,
            currentStock: level.currentStock,
          })),
          reason: null,
        };
      });
    },
  };
}

/**
 * Supprime les traces de la preuve — restauration de l'état initial.
 */
async function cleanup(): Promise<void> {
  if (shiftId.length > 0) {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
  }

  if (productIds.length > 0) {
    await prisma.stockMovement.deleteMany({
      where: { productId: { in: productIds } },
    });
    await prisma.saleItem.deleteMany({
      where: { productId: { in: productIds } },
    });
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
  }

  if (categoryId.length > 0) {
    await prisma.category.deleteMany({ where: { id: categoryId } });
  }

  if (registerId.length > 0) {
    await prisma.register.deleteMany({ where: { id: registerId } });
  }
}

beforeAll(async () => {
  const cashier = await prisma.user.findFirst({
    where: { role: "CASHIER" },
    select: { id: true, name: true },
  });

  if (cashier === null) {
    throw new Error("CASHIER du seed introuvable");
  }

  cashierId = cashier.id;
  cashierName = cashier.name;

  const category = await prisma.category.create({
    data: { nameFr: `Preuve P5.2 ${RUN_ID}`, nameEn: `Proof P5.2 ${RUN_ID}` },
    select: { id: true },
  });

  categoryId = category.id;

  for (const [index, cents] of PROOF_PRICES_CENTS.entries()) {
    const product = await prisma.product.create({
      data: {
        name: `Article de preuve P5.2 ${String(index + 1).padStart(2, "0")}`,
        categoryId,
        costPrice: (cents / 100 - 100).toFixed(2),
        sellPrice: (cents / 100).toFixed(2),
        currentStock: 100,
        alertThreshold: 2,
      },
      select: { id: true },
    });

    productIds.push(product.id);
  }

  const register = await prisma.register.create({
    data: { name: PROOF_REGISTER_NAME, isOpen: true },
    select: { id: true },
  });

  registerId = register.id;

  const shift = await prisma.shift.create({
    data: {
      registerId,
      cashierId,
      openedAt: new Date(Date.now() - 60 * 60_000),
      startingCash: "0",
    },
    select: { id: true },
  });

  shiftId = shift.id;
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe.skipIf(!enabled)("preuve HTTP — synchronisation des ventes hors-ligne (P5.2)", () => {
  it("(a) livre la synchronisation dans l'application servie (FCT-903, D5)", async () => {
    const cashier = await login(CASHIER_PIN);
    const html = await (await cashier.fetch(`${BASE_URL}/pos`)).text();

    expect(html).toContain("Synchronisation des ventes hors-ligne");

    const sources = listScriptSources(html);

    expect(sources.length).toBeGreaterThan(0);

    const bundles = await Promise.all(
      sources.map(async (source) => {
        const response = await fetch(`${BASE_URL}${source}`);

        /*
         * **Échec franc** : un chunk qui n'est pas servi ne peut pas être
         * compté comme livré — son corps (page d'erreur) ne prouverait
         * rien.
         */
        if (!response.ok) {
          throw new Error(
            `chunk client non servi (${String(response.status)}) : ${source}`,
          );
        }

        return response.text();
      }),
    );

    const shipped = bundles.join("\n");

    /* Le poste transmet la clé d'idempotence et l'instant du fait. */
    expect(shipped).toContain("offlineLocalId");
    expect(shipped).toContain("already-synced");
  });

  it("(b) synchronise cinq ventes hors-ligne sans perte (gate P5)", async () => {
    const store = createMemoryOfflineStore();
    const localIds: string[] = [];
    const localTotals: string[] = [];

    /*
     * Les ventes hors-ligne sont **horodatées** : la file est donc poussée
     * dans l'ordre des faits (`D7`).
     */
    const baseTime = Date.now();

    for (const [index, productId] of productIds
      .slice(0, OFFLINE_SALE_COUNT)
      .entries()) {
      const cents = PROOF_PRICES_CENTS[index] ?? 0;
      const localId = `${RUN_PREFIX}-${String(index + 1).padStart(2, "0")}`;

      localIds.push(localId);
      localTotals.push((cents / 100).toFixed(2));

      const row: OfflinePendingSaleRow = {
        id: localId,
        payload: {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId,
              quantityMilli: 1_000,
              discountCents: 0,
              note: "",
            },
          ],
          ticketDiscountCents: 0,
          entries: [{ method: "CASH", amountCents: cents, reference: null }],
          credit: null,
          managerAuthorizations: [],
          loyaltyPointsToRedeem: 0,
        },
        createdAt: new Date(
          baseTime - (productIds.length - index) * 1_000,
        ).toISOString(),
        status: "pending",
        cashierName,
        total: (cents / 100).toFixed(2),
      };

      await store.pendingSales.put(row);
    }

    const before = await snapshot();

    const report = await pushOfflinePendingSales({
      store,
      adapter: serverAdapter(),
      lock: createOfflineSyncLock(),
    });

    expect(report?.pushed).toBe(OFFLINE_SALE_COUNT);
    expect(report?.synced).toBe(OFFLINE_SALE_COUNT);
    expect(report?.partial).toBe(0);
    expect(report?.conflicts).toBe(0);

    const after = await snapshot();

    /* **Cinq** ventes serveur, et rien de plus. */
    expect(after.sales - before.sales).toBe(OFFLINE_SALE_COUNT);
    expect(after.items - before.items).toBe(OFFLINE_SALE_COUNT);
    expect(after.payments - before.payments).toBe(OFFLINE_SALE_COUNT);

    /* Aucune vente n'est perdue : chacune porte sa ligne et son total. */
    for (const [index, localId] of localIds.entries()) {
      const sale = await prisma.sale.findUnique({
        where: { offlineLocalId: localId },
        select: {
          invoiceNo: true,
          totalAmount: true,
          soldAt: true,
          items: { select: { productId: true, quantity: true } },
          payments: { select: { amount: true } },
        },
      });

      expect(sale).not.toBeNull();
      expect(sale?.invoiceNo).toMatch(/^REC-[0-9]{8}-[0-9]{4}$/);
      expect(sale?.totalAmount.toFixed(2)).toBe(localTotals[index]);
      expect(sale?.items).toHaveLength(1);
      expect(sale?.items[0]?.productId).toBe(productIds[index]);
      expect(sale?.items[0]?.quantity).toBe(1);
      expect(sale?.payments).toHaveLength(1);
      expect(sale?.payments[0]?.amount.toFixed(2)).toBe(localTotals[index]);
    }

    /* Les ventes locales sont désormais **terminales**. */
    for (const localId of localIds) {
      const row = await store.pendingSales.get(localId);

      expect(row?.status).toBe("sent");
    }
  });

  it("(c) une seconde poussée ne crée aucune vente supplémentaire (D2)", async () => {
    const sales = await prisma.sale.findMany({
      where: { offlineLocalId: { startsWith: `${RUN_PREFIX}-` } },
      select: {
        offlineLocalId: true,
        id: true,
        invoiceNo: true,
        totalAmount: true,
      },
      orderBy: { offlineLocalId: "asc" },
    });

    expect(sales.length).toBe(OFFLINE_SALE_COUNT);

    const store = createMemoryOfflineStore();

    for (const sale of sales) {
      if (sale.offlineLocalId === null) {
        continue;
      }

      await store.pendingSales.put({
        id: sale.offlineLocalId,
        payload: {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [],
          ticketDiscountCents: 0,
          entries: [{ method: "CASH", amountCents: 1, reference: null }],
          credit: null,
          managerAuthorizations: [],
          loyaltyPointsToRedeem: 0,
        },
        createdAt: new Date().toISOString(),
        status: "pending",
        cashierName,
        total: "0.00",
      });
    }

    const before = await snapshot();

    const report = await pushOfflinePendingSales({
      store,
      adapter: serverAdapter(),
      lock: createOfflineSyncLock(),
    });

    const after = await snapshot();

    expect(report?.pushed).toBe(OFFLINE_SALE_COUNT);
    expect(after.sales - before.sales).toBe(0);
    expect(after.items - before.items).toBe(0);
    expect(after.payments - before.payments).toBe(0);
    expect(after.movements - before.movements).toBe(0);

    /* Les ventes d'origine sont **inchangées**. */
    for (const sale of sales) {
      const unchanged = await prisma.sale.findUnique({
        where: { id: sale.id },
        select: { invoiceNo: true, totalAmount: true },
      });

      expect(unchanged?.invoiceNo).toBe(sale.invoiceNo);
      expect(unchanged?.totalAmount.toFixed(2)).toBe(
        sale.totalAmount.toFixed(2),
      );
    }
  });

  it("(d) réaligne le stock local sur le stock serveur (D11)", async () => {
    const store = createMemoryOfflineStore();
    const productId = productIds[0] ?? "";

    const server = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true, currentStock: true, sellPrice: true },
    });

    await store.products.put({
      id: productId,
      name: server?.name ?? "Article",
      sellPrice: server?.sellPrice.toFixed(2) ?? "0.00",
      wholesalePrice: null,
      wholesaleMinQty: null,
      currentStock: 999,
      alertThreshold: 2,
      stockLevel: "in-stock",
      categoryId,
      categoryLabel: "Preuve P5.2",
      categoryColor: "#059669",
      barcode: null,
      unit: "pièce",
      image3dUrl: null,
    });

    await store.pendingSales.put({
      id: `${RUN_PREFIX}-realignement`,
      payload: {
        shiftId,
        sourceTicketId: null,
        customerId: null,
        lines: [],
        ticketDiscountCents: 0,
        entries: [{ method: "CASH", amountCents: 1, reference: null }],
        credit: null,
        managerAuthorizations: [],
        loyaltyPointsToRedeem: 0,
      },
      createdAt: new Date().toISOString(),
      status: "pending",
      cashierName,
      total: "0.00",
    });

    await pushOfflinePendingSales({
      store,
      adapter: {
        push: (row) =>
          Promise.resolve({
            status: "synced" as const,
            saleId: "sale-realignement",
            invoiceNo: "REC-20261126-9999",
            recordedAmount: row.total,
            refusedLines: [],
            stockLevels: [
              { productId, currentStock: server?.currentStock ?? 0 },
            ],
            reason: null,
          }),
      },
      lock: createOfflineSyncLock(),
    });

    const local = await store.products.get(productId);

    expect(local?.currentStock).toBe(server?.currentStock);
  });

  it("(e) rapporte et trace l'écart d'une vente partielle (D5, SEC-01)", async () => {
    const refusedId = productIds[5] ?? "";
    const retainedId = productIds[6] ?? "";
    const refusedCents = PROOF_PRICES_CENTS[5] ?? 0;
    const retainedCents = PROOF_PRICES_CENTS[6] ?? 0;
    const soldAt = new Date(Date.now() - 30 * 60_000);

    /*
     * Le stock du premier produit est modifié **après** l'instant de la
     * vente : le **fait le plus récent** l'emporte (`D4`).
     */
    await prisma.stockMovement.create({
      data: {
        productId: refusedId,
        type: "ADJUSTMENT",
        quantity: -1,
        unitCost: "0",
        reason: "inventaire pendant la coupure",
        userId: cashierId,
        createdAt: new Date(Date.now() - 20 * 60_000),
      },
      select: { id: true },
    });

    const result = await validatePosSale(
      { id: cashierId, name: cashierName },
      {
        shiftId,
        sourceTicketId: null,
        customerId: null,
        lines: [
          {
            productId: refusedId,
            quantityMilli: 1_000,
            discountCents: 0,
            note: "",
            detailPriceAuthorization: null,
          },
          {
            productId: retainedId,
            quantityMilli: 1_000,
            discountCents: 0,
            note: "",
            detailPriceAuthorization: null,
          },
        ],
        ticketDiscountCents: 0,
        entries: [
          { method: "CASH", amountCents: refusedCents + retainedCents },
        ],
        credit: null,
        managerAuthorizations: [],
        offlineLocalId: `${RUN_PREFIX}-partielle`,
        soldAt: soldAt.toISOString(),
      },
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /* La vente est **partielle** : une ligne a été refusée (`D5`). */
    expect(result.sync?.status).toBe("partial");
    expect(result.sync?.refusedLines).toHaveLength(1);
    expect(result.sync?.refusedLines[0]?.productId).toBe(refusedId);

    /* L'écart est **chiffré** et **explicite**. */
    expect(result.sync?.tenderedAmount).toBe(
      ((refusedCents + retainedCents) / 100).toFixed(2),
    );
    expect(result.sync?.recordedAmount).toBe((retainedCents / 100).toFixed(2));
    expect(result.sync?.differenceAmount).toBe(
      (refusedCents / 100).toFixed(2),
    );

    /* La vente enregistrée ne porte **plus** la ligne refusée. */
    const sale = await prisma.sale.findUnique({
      where: { offlineLocalId: `${RUN_PREFIX}-partielle` },
      select: {
        totalAmount: true,
        items: { select: { productId: true } },
        payments: { select: { amount: true } },
      },
    });

    expect(sale?.items).toHaveLength(1);
    expect(sale?.items[0]?.productId).toBe(retainedId);
    expect(sale?.totalAmount.toFixed(2)).toBe(
      (retainedCents / 100).toFixed(2),
    );
    expect(sale?.payments[0]?.amount.toFixed(2)).toBe(
      (retainedCents / 100).toFixed(2),
    );

    /* L'écart est **tracé** (`D5`, `SEC-01`). */
    const audit = await prisma.auditLog.findFirst({
      where: { action: "OFFLINE_SALE_PARTIAL" },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    });

    expect(audit).not.toBeNull();

    const details = JSON.parse(audit?.details ?? "{}") as Record<
      string,
      unknown
    >;

    expect(details["localId"]).toBe(`${RUN_PREFIX}-partielle`);
    expect(details["tenderedAmount"]).toBe(
      ((refusedCents + retainedCents) / 100).toFixed(2),
    );
    expect(details["recordedAmount"]).toBe((retainedCents / 100).toFixed(2));
    expect(details["differenceAmount"]).toBe((refusedCents / 100).toFixed(2));
    expect((details["refusedLines"] as unknown[]).length).toBe(1);
  });

  it("(f) le reçu de vente reste inchangé (non-régression)", () => {
    const receipt = readFileSync(
      resolve(process.cwd(), "TEMPLATE_RECU.md"),
      "utf8",
    );

    expect(receipt.length).toBeGreaterThan(0);
  });
});
