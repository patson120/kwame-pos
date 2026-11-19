import "dotenv/config";

import { MovementType, Prisma, PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db";
import { STOCK_ADJUST_AUDIT_ACTION } from "@/lib/batch-messages";
import { discountRateForDays } from "@/lib/expiry-discount";
import { receiveBatch, recordStockWrite } from "@/server/stock/batches";
import {
  computeExpiryAlerts,
  suggestExpiryDiscount,
} from "@/server/stock/expiry";
import { allocateFefoBatches } from "@/server/stock/fefo";
import type { UserActor } from "@/server/users/service";

/**
 * Preuve d'exécution du sous-lot **P2.3** — `RG-004`, `RG-005`, `RG-006`,
 * `RG-007`, `FCT-504`, `FCT-505`, `CTX-02`, `SEC-01`, `RG-001`, `NFR-03`.
 *
 * ## Les preuves
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | Alerte **J-30** sur les lots du seed : `LOT-NIDO-001` (J+30), `LOT-YAOURT-001` (J+20), `LOT-FROMAGE-001` (J+12), `LOT-TOMATE-001` (J+7) — J-J exact et remise conforme à l'échelle |
 * | (b) | **Réception d'un lot** : lot créé, stock incrémenté, mouvement `PURCHASE_IN` valorisé au prix d'achat |
 * | (c) | **FEFO** : sur un produit à plusieurs lots, le lot à la péremption la plus proche est consommé **en premier** |
 * | (d) | **Pertes typées** : `LOSS_EXPIRED` (lot périmé), `LOSS_DAMAGED` (coupure ENEO), `LOSS_STOLEN` — stock et lot décrémentés, mouvement valorisé au prix d'achat, **motif obligatoire**, entrée `AuditLog` `STOCK_ADJUST` |
 * | (e) | **Rollback** : une écriture qui échoue au milieu ne laisse **aucune** trace |
 * | (f) | **Permission** : un `CASHIER` est **refusé** et **n'écrit rien** |
 * | (g) | **Plancher de la remise** : une remise qui ferait passer le prix sous le prix d'achat est signalée « non rentable » |
 * | (h) | **Lot d'ouverture** : sur un produit du seed **sans lot** et au stock **non nul** (« Baguette de pain »), la réception crée **deux** lots (ouverture + reçu), respecte l'invariant **exactement** et n'ouvre **qu'un** seul mouvement `PURCHASE_IN` |
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si `P23_SCENARIO_PROOF=1` est
 * positionnée. Il modifie les données du seed : il doit donc être exécuté
 * **seul** (`npx vitest run src/lib/__tests__/batch-scenario-proof.test.ts`),
 * afin qu'aucun autre test n'observe un état transitoire.
 *
 * ## Restauration
 *
 * Le test restaure **exactement** l'état du seed : stocks d'origine, lots
 * d'origine (quantité **et** date de péremption), **aucun** lot créé par la
 * preuve, **aucun** mouvement, **aucune** entrée de journal. L'état final est
 * vérifié par `npm run db:verify` (106/106).
 */

/** Le test est ignoré si la preuve n'est pas demandée explicitement. */
const enabled = process.env["P23_SCENARIO_PROOF"] === "1";

/** Code-barres du carton Nido (lot `LOT-NIDO-001`, J+30). */
const NIDO_CARTON_BARCODE = "6134001234504";

/** Code-barres de la boîte de lait Nido (stock nul, prix d'achat 290). */
const LAIT_NIDO_BARCODE = "6134001234503";

/** Code-barres du yaourt (lot `LOT-YAOURT-001`, J+20). */
const YAOURT_BARCODE = "6134001234513";

/** Code-barres du fromage (lot `LOT-FROMAGE-001`, J+12). */
const FROMAGE_BARCODE = "6134001234514";

/** Code-barres des tomates (lot `LOT-TOMATE-001`, J+7). */
const TOMATE_BARCODE = "6134001234515";

/**
 * Code-barres de la baguette de pain — produit du seed **sans lot** et au
 * stock **non nul** (60) : c'est le cas du **lot d'ouverture**.
 */
const BAGUETTE_BARCODE = "6134001234510";

/** Nombre de millisecondes par jour. */
const DAY_IN_MS = 86_400_000;

/**
 * Calcule une date calendaire située dans un nombre de jours.
 *
 * @param days Nombre de jours (négatif = passé).
 * @returns La date, à minuit local.
 */
function inDays(days: number): Date {
  const today = new Date();
  const midnight = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  return new Date(midnight.getTime() + days * DAY_IN_MS);
}

/**
 * Client Prisma instrumenté : il fait **échouer** l'écriture de l'entrée
 * d'audit, afin de prouver le **rollback** complet d'une sortie par perte.
 */
const failingClient = new PrismaClient().$extends({
  query: {
    auditLog: {
      create() {
        throw new Error("entree d'audit interrompue par la preuve");
      },
    },
  },
}) as unknown as PrismaClient;

/** Résolveur d'auteur simulé — la session est la seule source de l'auteur. */
const { resolveActorMock } = vi.hoisted(() => ({
  resolveActorMock: vi.fn<() => Promise<UserActor | null>>(),
}));

vi.mock("@/server/users/actor", () => ({
  resolveActor: resolveActorMock,
}));

const { recordLossAction } = await import("@/server/stock/actions");

/** Auteur d'une session `CASHIER` : permissions `checkout` et `debts` seulement. */
const cashier: UserActor = {
  id: "utilisateur-caissier",
  name: "Caissier de recette",
  role: "CASHIER",
  capabilities: ["checkout", "debts"],
};

/** Identifiant du carton Nido. */
let nidoCartonId = "";

/** Identifiant de la boîte de lait Nido. */
let laitNidoId = "";

/** Identifiant du yaourt. */
let yaourtId = "";

/** Identifiant du fromage. */
let fromageId = "";

/** Identifiant des tomates. */
let tomateId = "";

/** Identifiant de la baguette de pain (produit sans lot au stock non nul). */
let baguetteId = "";

/** Identifiant de l'utilisateur auteur (ADMIN du seed). */
let actorId = "";

/** État initial des stocks des produits touchés par la preuve. */
const initialStocks = new Map<string, number>();

/** État initial des lots du seed touchés par la preuve. */
interface BatchSnapshot {
  readonly id: string;
  readonly quantity: number;
  readonly expirationDate: Date;
}

/** État initial des lots du seed, par numéro de lot. */
const initialBatches = new Map<string, BatchSnapshot>();

beforeAll(async () => {
  const author = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@kwame.cm" },
    select: { id: true },
  });

  actorId = author.id;

  const barcodes = [
    NIDO_CARTON_BARCODE,
    LAIT_NIDO_BARCODE,
    YAOURT_BARCODE,
    FROMAGE_BARCODE,
    TOMATE_BARCODE,
    BAGUETTE_BARCODE,
  ];

  const products = await prisma.product.findMany({
    where: { barcode: { in: barcodes } },
    select: { id: true, barcode: true, currentStock: true },
  });

  for (const product of products) {
    initialStocks.set(product.id, product.currentStock);
  }

  const findByBarcode = (barcode: string): string => {
    const product = products.find((candidate) => candidate.barcode === barcode);

    if (product === undefined) {
      throw new Error(`produit du seed introuvable : ${barcode}`);
    }

    return product.id;
  };

  nidoCartonId = findByBarcode(NIDO_CARTON_BARCODE);
  laitNidoId = findByBarcode(LAIT_NIDO_BARCODE);
  yaourtId = findByBarcode(YAOURT_BARCODE);
  fromageId = findByBarcode(FROMAGE_BARCODE);
  tomateId = findByBarcode(TOMATE_BARCODE);
  baguetteId = findByBarcode(BAGUETTE_BARCODE);

  const seedBatches = await prisma.productBatch.findMany({
    where: {
      batchNumber: {
        in: [
          "LOT-NIDO-001",
          "LOT-YAOURT-001",
          "LOT-FROMAGE-001",
          "LOT-TOMATE-001",
        ],
      },
    },
    select: { id: true, batchNumber: true, quantity: true, expirationDate: true },
  });

  for (const batch of seedBatches) {
    initialBatches.set(batch.batchNumber, {
      id: batch.id,
      quantity: batch.quantity,
      expirationDate: batch.expirationDate,
    });
  }
});

afterAll(async () => {
  const productIds = [
    nidoCartonId,
    laitNidoId,
    yaourtId,
    fromageId,
    tomateId,
    baguetteId,
  ];

  // Les lots crees par la preuve sont supprimes : ceux de la preuve et le
  // **lot d'ouverture** (prefixe `OUVERTURE-`).
  await prisma.productBatch.deleteMany({
    where: {
      productId: { in: productIds },
      OR: [
        { batchNumber: { startsWith: "LOT-PREUVE" } },
        { batchNumber: { startsWith: "OUVERTURE-" } },
      ],
    },
  });

  // Les lots du seed retrouvent leur quantité et leur date de péremption.
  for (const snapshot of initialBatches.values()) {
    await prisma.productBatch.update({
      where: { id: snapshot.id },
      data: {
        quantity: snapshot.quantity,
        expirationDate: snapshot.expirationDate,
      },
    });
  }

  // Les stocks retrouvent leur valeur d'origine.
  for (const [productId, stock] of initialStocks) {
    await prisma.product.update({
      where: { id: productId },
      data: { currentStock: stock },
    });
  }

  // Aucun mouvement ni aucune entrée de journal ne subsiste.
  await prisma.stockMovement.deleteMany({
    where: { productId: { in: productIds } },
  });

  await prisma.auditLog.deleteMany({
    where: {
      OR: productIds.map((productId) => ({
        details: { contains: productId },
      })),
    },
  });

  await failingClient.$disconnect();
  await prisma.$disconnect();
});

describe.skipIf(!enabled)("preuve d'execution P2.3 — RG-004 a RG-007", () => {
  it("(a) signale les lots du seed perimes dans les 30 jours, avec le J-J et la remise", async () => {
    const alerts = await computeExpiryAlerts();

    const nido = alerts.find(
      (alert) => alert.batchNumber === "LOT-NIDO-001",
    );

    expect(nido?.daysRemaining).toBe(30);
    expect(nido?.status).toBe("expiring");
    expect(nido?.thresholdDays).toBe(30);
    // Echelle documentee : « <= 7 j » → 30 %, « <= 15 j » → 20 %,
    // « <= 30 j » → 10 %.
    // L'echelle prescribe 10 % a J-30, mais le **plancher** (prix d'achat
    // 6 500 FCFA) est atteint : 6 480 FCFA serait une vente a perte. La
    // suggestion affiche donc « remise non rentable » (voir la preuve (g)).
    expect(nido?.discount?.rate).toBeNull();
    expect(nido?.discount?.isProfitable).toBe(false);
    expect(nido?.discount?.suggestedPrice).toBeNull();
    expect(nido?.discount?.costPrice).toBe("6500");
    expect(nido?.quantity).toBe(12);

    const yaourt = alerts.find(
      (alert) => alert.batchNumber === "LOT-YAOURT-001",
    );

    expect(yaourt?.daysRemaining).toBe(20);
    expect(yaourt?.discount?.rate).toBe(10);
    expect(yaourt?.discount?.isProfitable).toBe(true);
    expect(yaourt?.discount?.suggestedPrice).toBe("360");

    const fromage = alerts.find(
      (alert) => alert.batchNumber === "LOT-FROMAGE-001",
    );

    expect(fromage?.daysRemaining).toBe(12);
    expect(fromage?.discount?.rate).toBe(20);
    expect(fromage?.discount?.isProfitable).toBe(true);
    expect(fromage?.discount?.suggestedPrice).toBe("1120");

    const tomate = alerts.find(
      (alert) => alert.batchNumber === "LOT-TOMATE-001",
    );

    expect(tomate?.daysRemaining).toBe(7);
    expect(tomate?.discount?.rate).toBe(30);
    expect(tomate?.discount?.isProfitable).toBe(true);
    expect(tomate?.discount?.suggestedPrice).toBe("280");

    // Aucun lot au-dela de la fenetre J-30 n'est signale.
    expect(
      alerts.some((alert) => alert.batchNumber === "LOT-POMME-001"),
    ).toBe(false);
    expect(
      alerts.some((alert) => alert.batchNumber === "LOT-DINOR-001"),
    ).toBe(false);

    console.log(
      [
        "Preuve (a) — alertes J-30 sur le seed :",
        ...alerts
          .filter((alert) =>
            [
              "LOT-NIDO-001",
              "LOT-YAOURT-001",
              "LOT-FROMAGE-001",
              "LOT-TOMATE-001",
            ].includes(alert.batchNumber),
          )
          .map(
            (alert) =>
              `  ${alert.batchNumber} (${alert.productName}) : J-${String(alert.daysRemaining)} — ${
                alert.discount === null
                  ? "aucune suggestion"
                  : alert.discount.isProfitable
                    ? `remise ${String(alert.discount.rate)} % — prix conseille ${alert.discount.suggestedPrice ?? "-"}`
                    : "remise NON RENTABLE (plancher atteint)"
              } — plancher ${alert.discount?.costPrice ?? "-"}`,
          ),
      ].join("\n"),
    );
  }, 30_000);

  it("(b) recoit un lot : lot cree, stock incremente, mouvement PURCHASE_IN au prix d'achat", async () => {
    const before = await prisma.product.findUniqueOrThrow({
      where: { id: laitNidoId },
      select: { currentStock: true },
    });

    const outcome = await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: laitNidoId,
        quantity: 6,
        batchNumber: "LOT-PREUVE-001",
        expirationDate: inDays(60),
        reason: "Reapprovisionnement de la preuve P2.3",
        actorId,
      }),
    );

    expect(outcome.stockBefore).toBe(before.currentStock);
    expect(outcome.stockAfter).toBe(before.currentStock + 6);
    expect(outcome.unitCost).toBe("290");
    expect(outcome.totalCost).toBe("1740");

    const batch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: laitNidoId, batchNumber: "LOT-PREUVE-001" },
    });

    expect(batch.quantity).toBe(6);

    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { productId: laitNidoId, type: MovementType.PURCHASE_IN },
    });

    expect(movement.quantity).toBe(6);
    expect(movement.unitCost.toString()).toBe("290");
    expect(movement.userId).toBe(actorId);

    console.log(
      [
        "Preuve (b) — reception de lot :",
        `  produit : ${outcome.productName}`,
        `  stock : ${String(outcome.stockBefore)} → ${String(outcome.stockAfter)} ${outcome.unit}`,
        `  lot ${outcome.batchNumber} × ${String(outcome.quantity)} — peremption ${outcome.expirationDate.slice(0, 10)}`,
        `  mouvement PURCHASE_IN : +${String(movement.quantity)} @ ${movement.unitCost.toString()} (${outcome.totalCost} FCFA)`,
      ].join("\n"),
    );
  }, 30_000);

  it("(c) consomme les lots en FEFO : le lot le plus proche de la peremption part en premier", async () => {
    await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: yaourtId,
        quantity: 5,
        batchNumber: "LOT-PREUVE-FEFO",
        expirationDate: inDays(10),
        reason: "Lot proche de la peremption (preuve FEFO)",
        actorId,
      }),
    );

    const allocations = await prisma.$transaction((tx) =>
      allocateFefoBatches(tx, yaourtId, 3),
    );

    expect(allocations).toHaveLength(1);
    expect(allocations[0]?.batchNumber).toBe("LOT-PREUVE-FEFO");
    expect(allocations[0]?.quantity).toBe(3);
    expect(allocations[0]?.unitCost.toString()).toBe("300");

    const outcome = await prisma.$transaction((tx) =>
      recordStockWrite(tx, {
        productId: yaourtId,
        quantity: 3,
        type: "LOSS_DAMAGED",
        reason: "Coupure ENEO : decongelation du yaourt",
        actorId,
      }),
    );

    expect(outcome.batches).toHaveLength(1);
    expect(outcome.batches[0]?.batchNumber).toBe("LOT-PREUVE-FEFO");
    expect(outcome.batches[0]?.quantity).toBe(3);

    const closest = await prisma.productBatch.findFirstOrThrow({
      where: { productId: yaourtId, batchNumber: "LOT-PREUVE-FEFO" },
    });

    const farthest = await prisma.productBatch.findFirstOrThrow({
      where: { productId: yaourtId, batchNumber: "LOT-YAOURT-001" },
    });

    expect(closest.quantity).toBe(2);
    expect(farthest.quantity).toBe(22);

    console.log(
      [
        "Preuve (c) — consommation FEFO du yaourt :",
        `  lots : LOT-PREUVE-FEFO (J+10) et LOT-YAOURT-001 (J+20)`,
        `  allocation FEFO de 3 : ${String(allocations[0]?.batchNumber)} × ${String(allocations[0]?.quantity)}`,
        `  apres sortie : LOT-PREUVE-FEFO = ${String(closest.quantity)} · LOT-YAOURT-001 = ${String(farthest.quantity)} (non touche)`,
      ].join("\n"),
    );
  }, 30_000);

  it("(d) enregistre les pertes typees : stock, lot, mouvement au prix d'achat et audit", async () => {
    // Un lot perime est simule par une reception puis un depassement de la
    // date : le stock et l'invariant « Somme lots = currentStock » restent
    // exacts.
    await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: tomateId,
        quantity: 4,
        batchNumber: "LOT-PREUVE-EXPIRE",
        expirationDate: inDays(60),
        reason: "Reapprovisionnement de tomates (preuve)",
        actorId,
      }),
    );

    const expiredBatch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: tomateId, batchNumber: "LOT-PREUVE-EXPIRE" },
    });

    await prisma.productBatch.update({
      where: { id: expiredBatch.id },
      data: { expirationDate: inDays(-3) },
    });

    // (d1) Peremption : le lot perime est consomme, pas le lot encore valide.
    const expired = await prisma.$transaction((tx) =>
      recordStockWrite(tx, {
        productId: tomateId,
        quantity: 2,
        type: "LOSS_EXPIRED",
        reason: "Duree de consommation depassee",
        actorId,
      }),
    );

    expect(expired.batches).toHaveLength(1);
    expect(expired.batches[0]?.batchNumber).toBe("LOT-PREUVE-EXPIRE");
    expect(expired.batches[0]?.quantity).toBe(2);
    expect(expired.stockBefore).toBe(22);
    expect(expired.stockAfter).toBe(20);
    expect(expired.unitCost).toBe("250");
    expect(expired.lossAmount).toBe("500");
    expect(expired.audited).toBe(true);

    const expiredMovement = await prisma.stockMovement.findFirstOrThrow({
      where: { productId: tomateId, type: MovementType.LOSS_EXPIRED },
    });

    expect(expiredMovement.quantity).toBe(-2);
    expect(expiredMovement.unitCost.toString()).toBe("250");
    expect(expiredMovement.reason).toBe("Duree de consommation depassee");
    expect(expiredMovement.userId).toBe(actorId);

    // (d2) Abime (coupure ENEO) : mouvement dedie LOSS_DAMAGED.
    const damaged = await prisma.$transaction((tx) =>
      recordStockWrite(tx, {
        productId: yaourtId,
        quantity: 2,
        type: "LOSS_DAMAGED",
        reason: "Coupure ENEO : decongelation du yaourt",
        actorId,
      }),
    );

    expect(damaged.type).toBe("LOSS_DAMAGED");
    // Le yaourt est a 24 (22 du seed + 5 recus - 3 consommes par la preuve
    // FEFO) : la sortie de 2 le ramene a 22.
    expect(damaged.stockBefore).toBe(24);
    expect(damaged.stockAfter).toBe(22);
    expect(damaged.lossAmount).toBe("600");

    const damagedMovement = await prisma.stockMovement.findFirstOrThrow({
      where: { productId: yaourtId, type: MovementType.LOSS_DAMAGED },
      orderBy: { createdAt: "desc" },
    });

    expect(damagedMovement.quantity).toBe(-2);
    expect(damagedMovement.unitCost.toString()).toBe("300");

    // (d3) Vol : consommation FEFO du lot encore valide.
    const stolen = await prisma.$transaction((tx) =>
      recordStockWrite(tx, {
        productId: fromageId,
        quantity: 2,
        type: "LOSS_STOLEN",
        reason: "Vol interne constate en fin de shift",
        actorId,
      }),
    );

    expect(stolen.batches[0]?.batchNumber).toBe("LOT-FROMAGE-001");
    expect(stolen.stockBefore).toBe(9);
    expect(stolen.stockAfter).toBe(7);
    expect(stolen.unitCost).toBe("1100");
    expect(stolen.lossAmount).toBe("2200");

    const stolenMovement = await prisma.stockMovement.findFirstOrThrow({
      where: { productId: fromageId, type: MovementType.LOSS_STOLEN },
    });

    expect(stolenMovement.quantity).toBe(-2);
    expect(stolenMovement.unitCost.toString()).toBe("1100");

    // (d4) Le motif est obligatoire : une saisie vide est refusee, sans ecriture.
    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: fromageId },
    });

    const auditsBefore = await prisma.auditLog.count({
      where: { action: STOCK_ADJUST_AUDIT_ACTION },
    });

    await expect(
      prisma.$transaction((tx) =>
        recordStockWrite(tx, {
          productId: fromageId,
          quantity: 1,
          type: "LOSS_STOLEN",
          reason: "   ",
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "missing-reason" });

    const movementsAfter = await prisma.stockMovement.count({
      where: { productId: fromageId },
    });

    const auditsAfter = await prisma.auditLog.count({
      where: { action: STOCK_ADJUST_AUDIT_ACTION },
    });

    expect(movementsAfter).toBe(movementsBefore);
    expect(auditsAfter).toBe(auditsBefore);

    // (d5) La double trace : mouvement de stock + entree d'audit.
    const audits = await prisma.auditLog.findMany({
      where: { action: STOCK_ADJUST_AUDIT_ACTION },
      orderBy: { createdAt: "asc" },
    });

    expect(audits.length).toBeGreaterThanOrEqual(3);

    const types = audits.map((audit) => {
      const details = JSON.parse(audit.details) as Record<string, unknown>;

      return String(details["type"]);
    });

    expect(types).toContain("LOSS_EXPIRED");
    expect(types).toContain("LOSS_DAMAGED");
    expect(types).toContain("LOSS_STOLEN");

    console.log(
      [
        "Preuve (d) — pertes typees :",
        `  LOSS_EXPIRED (tomates) : stock ${String(expired.stockBefore)} → ${String(expired.stockAfter)} · lot ${String(expired.batches[0]?.batchNumber)} · ${expired.lossAmount} FCFA @ ${expired.unitCost}`,
        `  LOSS_DAMAGED (yaourt, ENEO) : stock → ${String(damaged.stockAfter)} · ${damaged.lossAmount} FCFA @ ${damaged.unitCost}`,
        `  LOSS_STOLEN (fromage) : stock ${String(stolen.stockBefore)} → ${String(stolen.stockAfter)} · lot ${String(stolen.batches[0]?.batchNumber)} · ${stolen.lossAmount} FCFA @ ${stolen.unitCost}`,
        `  motif vide : refus (missing-reason), 0 mouvement, 0 audit`,
        `  entrees AuditLog STOCK_ADJUST : ${String(audits.length)}`,
      ].join("\n"),
    );
  }, 30_000);

  it("(e) annule tout en cas d'echec : ni stock, ni lot, ni mouvement, ni audit", async () => {
    const stockBefore = await prisma.product.findUniqueOrThrow({
      where: { id: fromageId },
      select: { currentStock: true },
    });

    const batchBefore = await prisma.productBatch.findFirstOrThrow({
      where: { productId: fromageId, batchNumber: "LOT-FROMAGE-001" },
    });

    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: fromageId },
    });

    const auditsBefore = await prisma.auditLog.count({
      where: { action: STOCK_ADJUST_AUDIT_ACTION },
    });

    await expect(
      failingClient.$transaction((tx) =>
        recordStockWrite(tx, {
          productId: fromageId,
          quantity: 3,
          type: "LOSS_STOLEN",
          reason: "Vol interne constate en fin de shift",
          actorId,
        }),
      ),
    ).rejects.toThrow();

    const stockAfter = await prisma.product.findUniqueOrThrow({
      where: { id: fromageId },
      select: { currentStock: true },
    });

    const batchAfter = await prisma.productBatch.findFirstOrThrow({
      where: { productId: fromageId, batchNumber: "LOT-FROMAGE-001" },
    });

    const movementsAfter = await prisma.stockMovement.count({
      where: { productId: fromageId },
    });

    const auditsAfter = await prisma.auditLog.count({
      where: { action: STOCK_ADJUST_AUDIT_ACTION },
    });

    expect(stockAfter.currentStock).toBe(stockBefore.currentStock);
    expect(batchAfter.quantity).toBe(batchBefore.quantity);
    expect(movementsAfter).toBe(movementsBefore);
    expect(auditsAfter).toBe(auditsBefore);

    console.log(
      [
        "Preuve (e) — rollback :",
        `  stock : ${String(stockBefore.currentStock)} → ${String(stockAfter.currentStock)} (inchange)`,
        `  lot : ${String(batchBefore.quantity)} → ${String(batchAfter.quantity)} (inchange)`,
        `  mouvements : ${String(movementsBefore)} → ${String(movementsAfter)}`,
        `  entrees d'audit : ${String(auditsBefore)} → ${String(auditsAfter)}`,
      ].join("\n"),
    );
  }, 30_000);

  it("(f) refuse un caissier : aucune ecriture", async () => {
    const stockBefore = await prisma.product.findUniqueOrThrow({
      where: { id: fromageId },
      select: { currentStock: true },
    });

    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: fromageId },
    });

    const auditsBefore = await prisma.auditLog.count({
      where: { action: STOCK_ADJUST_AUDIT_ACTION },
    });

    resolveActorMock.mockResolvedValue(cashier);

    const formData = new FormData();
    formData.set("productId", fromageId);
    formData.set("type", "LOSS_STOLEN");
    formData.set("quantity", "1");
    formData.set("reason", "Tentative interdite");

    const result = await recordLossAction(formData);

    expect(result.ok).toBe(false);
    expect(result.code).toBe("forbidden");
    expect(result.outcome).toBeNull();

    const stockAfter = await prisma.product.findUniqueOrThrow({
      where: { id: fromageId },
      select: { currentStock: true },
    });

    const movementsAfter = await prisma.stockMovement.count({
      where: { productId: fromageId },
    });

    const auditsAfter = await prisma.auditLog.count({
      where: { action: STOCK_ADJUST_AUDIT_ACTION },
    });

    expect(stockAfter.currentStock).toBe(stockBefore.currentStock);
    expect(movementsAfter).toBe(movementsBefore);
    expect(auditsAfter).toBe(auditsBefore);

    console.log(
      [
        "Preuve (f) — permission :",
        `  CASHIER : ${String(result.code)} · stock ${String(stockBefore.currentStock)} → ${String(stockAfter.currentStock)} · mouvements ${String(movementsBefore)} → ${String(movementsAfter)} · audit ${String(auditsBefore)} → ${String(auditsAfter)}`,
      ].join("\n"),
    );
  }, 30_000);

  it("(g) signale une remise non rentable lorsque le prix passe sous le prix d'achat", async () => {
    // Le carton Nido (achat 6 500 / vente 7 200) ne supporte pas meme la
    // remise de 10 % de l'echelle J-30 : 6 480 FCFA serait une vente a perte.
    const suggestion = suggestExpiryDiscount(
      30,
      new Prisma.Decimal(7200),
      new Prisma.Decimal(6500),
    );

    expect(discountRateForDays(30)).toBe(10);
    expect(suggestion.rate).toBeNull();
    expect(suggestion.isProfitable).toBe(false);
    expect(suggestion.suggestedPrice).toBeNull();
    expect(suggestion.costPrice).toBe("6500");

    const alerts = await computeExpiryAlerts();
    const nido = alerts.find(
      (alert) => alert.batchNumber === "LOT-NIDO-001",
    );

    expect(nido?.discount?.isProfitable).toBe(false);
    expect(nido?.discount?.rate).toBeNull();

    console.log(
      [
        "Preuve (g) — plancher de la suggestion :",
        `  echelle a J-30 : ${String(discountRateForDays(30))} %`,
        `  carton Nido : vente 7 200 → 6 480 (sous le prix d'achat 6 500)`,
        `  suggestion : non rentable (taux null, prix conseille null)`,
      ].join("\n"),
    );
  }, 30_000);

  it("(h) cree un lot d'ouverture sur un produit du seed sans lot et au stock non nul", async () => {
    // La baguette de pain est un produit du seed **sans lot** et au stock
    // **non nul** (60) : c'est exactement le cas que la correction débloque.
    const batchesBefore = await prisma.productBatch.count({
      where: { productId: baguetteId },
    });

    expect(batchesBefore).toBe(0);

    const openingExpiration = inDays(25);

    const outcome = await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: baguetteId,
        quantity: 24,
        batchNumber: "LOT-PREUVE-OUVERTURE",
        expirationDate: inDays(60),
        openingExpirationDate: openingExpiration,
        reason: "Reapprovisionnement de la baguette (preuve du lot d'ouverture)",
        actorId,
      }),
    );

    // Le stock n'est incremente que du quantum recu.
    expect(outcome.stockBefore).toBe(60);
    expect(outcome.stockAfter).toBe(84);
    expect(outcome.openingBatchNumber).toBe("OUVERTURE-6134001234510");
    expect(outcome.openingBatchQuantity).toBe(60);
    expect(outcome.openingBatchExpirationDate).toBe(
      openingExpiration.toISOString(),
    );

    // Deux lots : l'ouverture (60) et le lot recu (24).
    const batches = await prisma.productBatch.findMany({
      where: { productId: baguetteId },
    });

    expect(batches).toHaveLength(2);

    const sum = batches.reduce(
      (total, batch) => total + batch.quantity,
      0,
    );

    // L'invariant « somme des lots = currentStock » tient exactement.
    expect(sum).toBe(84);

    const stock = await prisma.product.findUniqueOrThrow({
      where: { id: baguetteId },
      select: { currentStock: true },
    });

    expect(sum).toBe(stock.currentStock);

    // Un seul mouvement PURCHASE_IN.
    const movements = await prisma.stockMovement.findMany({
      where: { productId: baguetteId, type: MovementType.PURCHASE_IN },
    });

    expect(movements).toHaveLength(1);
    expect(movements[0]?.quantity).toBe(24);
    expect(movements[0]?.unitCost.toString()).toBe("100");

    // Une seconde reception ne cree aucun second lot d'ouverture.
    const second = await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: baguetteId,
        quantity: 6,
        batchNumber: "LOT-PREUVE-OUVERTURE-2",
        expirationDate: inDays(70),
        reason: "Second reapprovisionnement de la baguette (preuve)",
        actorId,
      }),
    );

    expect(second.openingBatchNumber).toBeNull();

    const openings = await prisma.productBatch.findMany({
      where: {
        productId: baguetteId,
        batchNumber: { startsWith: "OUVERTURE-" },
      },
    });

    expect(openings).toHaveLength(1);

    const finalSum = await prisma.productBatch.aggregate({
      where: { productId: baguetteId },
      _sum: { quantity: true },
    });

    const finalStock = await prisma.product.findUniqueOrThrow({
      where: { id: baguetteId },
      select: { currentStock: true },
    });

    expect(finalSum._sum.quantity).toBe(finalStock.currentStock);

    console.log(
      [
        "Preuve (h) — lot d'ouverture sur un produit du seed sans lot :",
        `  produit : ${outcome.productName} — stock ${String(outcome.stockBefore)} → ${String(outcome.stockAfter)} ${outcome.unit}`,
        `  lot d'ouverture : ${String(outcome.openingBatchNumber)} × ${String(outcome.openingBatchQuantity)} (peremption ${String(outcome.openingBatchExpirationDate).slice(0, 10)})`,
        `  lot recu : ${outcome.batchNumber} × ${String(outcome.quantity)}`,
        `  somme des lots = ${String(sum)} = stock (invariant exact)`,
        `  mouvements PURCHASE_IN : 1 (+${String(movements[0]?.quantity)})`,
        `  seconde reception : aucun second lot d'ouverture (${String(openings.length)})`,
      ].join("\n"),
    );
  }, 30_000);
});
