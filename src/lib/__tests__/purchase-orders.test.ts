import "dotenv/config";

import { MovementType, Prisma } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db";
import { formatFCFA } from "@/lib/format";
import {
  PURCHASE_ERROR_MESSAGE_KEYS,
  SUPPLIER_AUDIT_ACTIONS,
} from "@/lib/purchase-messages";
import {
  getSupplierDebtTotals,
  listSupplierDebts,
} from "@/server/purchase/debts";
import {
  createPurchaseOrder,
  listPurchaseOrders,
  payPurchaseOrder,
  receivePurchaseOrder,
} from "@/server/purchase/orders";
import {
  createSupplier,
  deleteSupplier,
  listSuppliers,
  updateSupplier,
} from "@/server/purchase/suppliers";
import type { UserActor } from "@/server/users/service";

/**
 * Preuve du module **achats** — `FCT-601`, `FCT-602`, `FCT-603`, `RG-030`,
 * `RG-001`, `RG-014`, `RG-029`, `SEC-01`.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | **Création** d'un bon de commande : total **exact** en `Decimal` (`RG-014`), `paidAmount` à zéro, fournisseur inchangé |
 * | (b) | **Réception** : stock incrémenté, lot créé **rattaché** au bon (`ProductBatch.purchaseOrderId`), mouvement `PURCHASE_IN` valorisé au **coût de la ligne**, dette fournisseur augmentée, audit écrit — **une seule transaction** |
 * | (c) | **Réception avec lot d'ouverture** : la date de péremption du stock existant est **obligatoire** ; l'invariant « `Σ lots = currentStock` » est préservé **exactement** |
 * | (d) | **Paiements échelonnés** : `paidAmount` cumulé, `isFullyPaid` calculé, solde fournisseur décrémenté, journal `SUPPLIER_PAYMENT` exploitable |
 * | (e) | **Cohérence de la dette** : un solde **inférieur** au reste dû des bons est **refusé** (`balance-below-orders`) |
 * | (f) | **Refus** : paiement supérieur au reste dû, paiement d'un bon non reçu, paiement d'un bon déjà soldé |
 * | (g) | **Atomicité** : l'échec d'une écriture **annule** tout (stock, lot, mouvement, solde) |
 * | (h) | **Référence** déterministe, lisible et **sans doublon** (`CMD-AAAA-MM-JJ-NNN`) |
 * | (i) | **Suppression** d'un fournisseur refusée dès qu'un historique existe ; fournisseur libre supprimé |
 * | (j) | Le **téléphone n'est pas unique** (le CDC ne l'exige pas pour le fournisseur) : deux fournisseurs peuvent partager un numéro |
 * | (k) | **Dettes fournisseurs** : total global = somme des soldes, **distinct** des dettes clients (`RG-030`) |
 * | (l) | **Permission** `purchases` : un profil `CASHIER` est **refusé** et **n'écrit rien** (`FCT-116`) |
 *
 * ## Atomicité : le déclencheur
 *
 * Le rollback est prouvé par une **contrainte réelle** de la base : la clé
 * étrangère `AuditLog.userId → User.id` (`ON DELETE RESTRICT`). Un auteur
 * **inexistant** — cas réel d'une session périmée après la suppression du
 * compte — fait échouer l'écriture **après** la modification du stock, des
 * lots, du mouvement et du solde : l'intégralité doit être **annulée**
 * (`RG-001`).
 *
 * ## Fixtures et nettoyage
 *
 * Les tests s'appuient sur des **fixtures de recette** (fournisseur, produits)
 * qui n'existent pas dans le seed : ils sont supprimés en fin de fichier,
 * bons de commande, lots, mouvements et écritures de journal compris.
 */

/** Code-barres du produit commandé (stock nul, sans lot). */
const ORDERED_BARCODE = "9990005552201";

/** Code-barres du produit en stock (stock non nul, sans lot). */
const IN_STOCK_BARCODE = "9990005552202";

/** Nom du fournisseur de recette. */
const SUPPLIER_NAME = "Fournisseur de recette P2.4";

/** Téléphone du fournisseur de recette. */
const SUPPLIER_PHONE = "699000424242";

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

/** Résolveur d'auteur simulé — la session est la seule source de l'auteur. */
const { resolveActorMock } = vi.hoisted(() => ({
  resolveActorMock: vi.fn<() => Promise<UserActor | null>>(),
}));

vi.mock("@/server/users/actor", () => ({
  resolveActor: resolveActorMock,
}));

const {
  createPurchaseOrderAction,
  createSupplierAction,
  deleteSupplierAction,
  payPurchaseOrderAction,
  receivePurchaseOrderAction,
} = await import("@/server/purchase/actions");

/** Auteur d'une session `CASHIER` : permissions `checkout` et `debts` seulement. */
const cashier: UserActor = {
  id: "utilisateur-caissier",
  name: "Caissier de recette",
  role: "CASHIER",
  capabilities: ["checkout", "debts"],
};

/** Identifiant du fournisseur de recette. */
let supplierId = "";

/** Identifiant du produit commandé (stock nul). */
let orderedProductId = "";

/** Identifiant du produit en stock (stock non nul, sans lot). */
let inStockProductId = "";

/** Auteur des écritures de recette (ADMIN du seed). */
const actor = {
  id: "",
  name: "Administrateur de recette",
};

/**
 * Auteur d'une action du module achats.
 */
interface SupplierActorFixture {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/**
 * Somme des quantités des lots d'un produit.
 *
 * @param productId Identifiant du produit.
 * @returns La somme des quantités de ses lots.
 */
async function sumBatchQuantities(productId: string): Promise<number> {
  const aggregate = await prisma.productBatch.aggregate({
    where: { productId },
    _sum: { quantity: true },
  });

  return aggregate._sum.quantity ?? 0;
}

/**
 * Stock courant d'un produit.
 *
 * @param productId Identifiant du produit.
 * @returns Le stock du produit.
 */
async function readStock(productId: string): Promise<number> {
  const product = await prisma.product.findUniqueOrThrow({
    where: { id: productId },
    select: { currentStock: true },
  });

  return product.currentStock;
}

/**
 * Solde impayé d'un fournisseur.
 *
 * @param id Identifiant du fournisseur.
 * @returns Le solde, en chaîne décimale exacte.
 */
async function readBalance(id: string): Promise<string> {
  const supplier = await prisma.supplier.findUniqueOrThrow({
    where: { id },
    select: { unpaidBalance: true },
  });

  return supplier.unpaidBalance.toString();
}

/**
 * Remet les fixtures dans leur état initial.
 */
async function resetFixtures(): Promise<void> {
  // Les dettes sont **rattachées** aux bons de commande (`onDelete: Restrict`)
  // : elles sont supprimées **avant** les bons, sinon la clé étrangère
  // refuse la suppression.
  await prisma.supplierDebt.deleteMany({ where: { supplierId } });

  await prisma.purchaseOrderItem.deleteMany({
    where: { purchaseOrder: { supplierId } },
  });

  await prisma.purchaseOrder.deleteMany({ where: { supplierId } });

  await prisma.productBatch.deleteMany({
    where: { productId: { in: [orderedProductId, inStockProductId] } },
  });

  await prisma.stockMovement.deleteMany({
    where: { productId: { in: [orderedProductId, inStockProductId] } },
  });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { details: { contains: supplierId } },
        { details: { contains: orderedProductId } },
        { details: { contains: inStockProductId } },
      ],
    },
  });

  await prisma.product.update({
    where: { id: orderedProductId },
    data: { currentStock: 0 },
  });

  await prisma.product.update({
    where: { id: inStockProductId },
    data: { currentStock: 5 },
  });

  await prisma.supplier.update({
    where: { id: supplierId },
    data: { unpaidBalance: 0 },
  });
}

beforeAll(async () => {
  const category = await prisma.category.findFirstOrThrow({
    where: { nameFr: "Frais" },
    select: { id: true },
  });

  const author = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@kwame.cm" },
    select: { id: true, name: true },
  });

  actor.id = author.id;

  const supplier = await createSupplier(actor, {
    name: SUPPLIER_NAME,
    phone: SUPPLIER_PHONE,
    company: "Société de recette",
    address: "Douala",
    unpaidBalance: "0.00",
  });

  if (!supplier.ok || supplier.targetId === null) {
    throw new Error("le fournisseur de recette n'a pas pu etre cree");
  }

  supplierId = supplier.targetId;

  const ordered = await prisma.product.create({
    data: {
      name: "Produit commande de recette",
      barcode: ORDERED_BARCODE,
      categoryId: category.id,
      unit: "piece",
      costPrice: "100.00",
      sellPrice: "150.00",
      trackStock: true,
      currentStock: 0,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  orderedProductId = ordered.id;

  const inStock = await prisma.product.create({
    data: {
      name: "Produit en stock de recette",
      barcode: IN_STOCK_BARCODE,
      categoryId: category.id,
      unit: "piece",
      costPrice: "200.00",
      sellPrice: "260.00",
      trackStock: true,
      currentStock: 5,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  inStockProductId = inStock.id;
});

afterAll(async () => {
  await prisma.supplierDebt.deleteMany({ where: { supplierId } });

  await prisma.purchaseOrderItem.deleteMany({
    where: { purchaseOrder: { supplierId } },
  });

  await prisma.purchaseOrder.deleteMany({ where: { supplierId } });

  await prisma.productBatch.deleteMany({
    where: { productId: { in: [orderedProductId, inStockProductId] } },
  });

  await prisma.stockMovement.deleteMany({
    where: { productId: { in: [orderedProductId, inStockProductId] } },
  });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { details: { contains: supplierId } },
        { details: { contains: orderedProductId } },
        { details: { contains: inStockProductId } },
      ],
    },
  });

  await prisma.product.deleteMany({
    where: { id: { in: [orderedProductId, inStockProductId] } },
  });

  await prisma.supplier.deleteMany({ where: { id: supplierId } });

  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetFixtures();
});

describe("bons de commande — creation et reception — FCT-602", () => {
  it("(a) cree un bon de commande au total exact, sans toucher au solde du fournisseur", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 3, unitCost: "12.34" },
      ],
    });

    expect(created.ok).toBe(true);
    expect(created.targetId).not.toBeNull();

    const order = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: created.targetId ?? "" },
      select: {
        totalAmount: true,
        paidAmount: true,
        isFullyPaid: true,
        items: { select: { quantity: true, unitCost: true } },
      },
    });

    // 3 × 12,50 = 37,50 : le total est **exact** (`RG-014`).
    expect(order.totalAmount.toString()).toBe("37.02");
    expect(order.totalAmount.toDecimalPlaces(2).toString()).toBe("37.02");
    expect(order.paidAmount.toString()).toBe("0");
    expect(order.isFullyPaid).toBe(false);
    expect(order.items).toHaveLength(1);
    expect(order.items[0]?.quantity).toBe(3);
    expect(order.items[0]?.unitCost.toString()).toBe("12.34");

    // Tant que le stock n'est pas livre, aucune dette n'existe (`RG-030`).
    expect(await readBalance(supplierId)).toBe("0");

    // La creation est tracee. La lecture est **ciblee** sur le fournisseur
    // de la recette : le journal est partage par tous les fournisseurs.
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        action: SUPPLIER_AUDIT_ACTIONS.orderCreate,
        details: { contains: supplierId },
      },
    });

    const details = JSON.parse(audit.details) as Record<string, unknown>;

    expect(details["supplierId"]).toBe(supplierId);
    expect(details["totalAmount"]).toBe("37.02");
  }, 15_000);

  it("(b) recoit le bon : stock, lot rattache, mouvement valorise et dette augmente", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 3, unitCost: "12.34" },
      ],
    });

    const orderId = created.targetId ?? "";

    const received = await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-CMD-001",
        expirationDate: inDays(60),
        openingExpirationDate: null,
      },
    ]);

    expect(received.ok).toBe(true);

    // Le stock est incremente du quantum recu.
    expect(await readStock(orderedProductId)).toBe(3);

    // Le lot est cree et **rattache** au bon de commande.
    const batch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: orderedProductId, batchNumber: "LOT-CMD-001" },
    });

    expect(batch.quantity).toBe(3);
    expect(batch.purchaseOrderId).toBe(orderId);

    // Le mouvement est valorise au **cout de la ligne**, pas au prix du
    // catalogue.
    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { productId: orderedProductId, type: MovementType.PURCHASE_IN },
    });

    expect(movement.quantity).toBe(3);
    expect(movement.unitCost.toString()).toBe("12.34");
    expect(movement.reason).toBe("PURCHASE_ORDER");

    // La dette du fournisseur augmente du montant du bon recu.
    expect(await readBalance(supplierId)).toBe("37.02");

    // La reception est tracee. La lecture est **ciblee** sur le
    // fournisseur de la recette : le journal est partage par tous les
    // fournisseurs.
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        action: SUPPLIER_AUDIT_ACTIONS.orderReceive,
        details: { contains: supplierId },
      },
    });

    const details = JSON.parse(audit.details) as Record<string, unknown>;

    expect(details["purchaseOrderId"]).toBe(orderId);
    expect(details["totalAmount"]).toBe("37.02");
  }, 15_000);

  it("(c) exige la date du stock existant et preserve l'invariant des lots", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: inStockProductId, quantity: 4, unitCost: "200.00" },
      ],
    });

    const orderId = created.targetId ?? "";

    // Le produit porte du stock mais **aucun lot** : la date du stock existant
    // est obligatoire.
    const refused = await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-CMD-002",
        expirationDate: inDays(60),
        openingExpirationDate: null,
      },
    ]);

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("missing-opening-expiration-date");
    expect(await readStock(inStockProductId)).toBe(5);

    const received = await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-CMD-002",
        expirationDate: inDays(60),
        openingExpirationDate: inDays(30),
      },
    ]);

    expect(received.ok).toBe(true);

    // Deux lots : l'ouverture (stock deja en place) et le lot recu.
    const batches = await prisma.productBatch.findMany({
      where: { productId: inStockProductId },
    });

    expect(batches).toHaveLength(2);
    expect(await sumBatchQuantities(inStockProductId)).toBe(
      await readStock(inStockProductId),
    );

    // Le lot d'ouverture n'est **pas** rattache au bon : il ne provient pas
    // de la commande.
    const received_ = batches.find(
      (batch) => batch.batchNumber === "LOT-CMD-002",
    );

    expect(received_?.purchaseOrderId).toBe(orderId);

    const opening = batches.find((batch) =>
      batch.batchNumber.startsWith("OUVERTURE-"),
    );

    expect(opening?.purchaseOrderId).toBeNull();
  }, 15_000);

  it("(h) attribue une reference deterministe, lisible et sans doublon", async () => {
    const first = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 1, unitCost: "10.00" },
      ],
    });

    const second = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 1, unitCost: "10.00" },
      ],
    });

    const orders = await listPurchaseOrders();

    const referenceOf = (id: string): string => {
      const order = orders.find((candidate) => candidate.id === id);

      if (order === undefined) {
        throw new Error(`bon de commande introuvable : ${id}`);
      }

      return order.reference;
    };

    const firstReference = referenceOf(first.targetId ?? "");
    const secondReference = referenceOf(second.targetId ?? "");

    expect(firstReference).toMatch(/^CMD-\d{8}-\d{3}$/);
    expect(secondReference).toMatch(/^CMD-\d{8}-\d{3}$/);
    expect(firstReference).not.toBe(secondReference);

    // Le rang du jour est **monotone** : le second bon porte un rang
    // superieur au premier. L'ecart exact n'est pas verifie : il depend
    // des autres fichiers de recette, qui creent des bons en parallele.
    const rankOf = (reference: string): number =>
      Number(reference.slice(-3));

    expect(rankOf(secondReference)).toBeGreaterThan(rankOf(firstReference));

    // La reference est **ecrite** a la creation : elle est gelee et la
    // meme lecture redonne la meme valeur (determinisme).
    expect(referenceOf(first.targetId ?? "")).toBe(firstReference);
  }, 15_000);
});

describe("dettes fournisseurs — paiements echelonnes et coherence — FCT-603, RG-030", () => {
  it("(d) accepte des paiements partiels successifs et solde le bon", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 3, unitCost: "12.34" },
      ],
    });

    const orderId = created.targetId ?? "";

    await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-CMD-003",
        expirationDate: inDays(60),
        openingExpirationDate: null,
      },
    ]);

    // Premier paiement partiel.
    const first = await payPurchaseOrder(actor, orderId, "10.00");

    expect(first.ok).toBe(true);

    let order = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: orderId },
      select: { paidAmount: true, isFullyPaid: true },
    });

    expect(order.paidAmount.toString()).toBe("10");
    expect(order.isFullyPaid).toBe(false);
    expect(await readBalance(supplierId)).toBe("27.02");

    // Second paiement : le bon est solde.
    const second = await payPurchaseOrder(actor, orderId, "27.02");

    expect(second.ok).toBe(true);

    order = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: orderId },
      select: { paidAmount: true, isFullyPaid: true },
    });

    expect(order.paidAmount.toDecimalPlaces(2).toString()).toBe("37.02");
    expect(order.isFullyPaid).toBe(true);
    expect(await readBalance(supplierId)).toBe("0");

    // Le **grand livre** porte les règlements (mode, montant, référence) :
    // le journal d'audit n'est plus leur support métier (`SEC-01`).
    const payments = await prisma.supplierDebtPayment.findMany({
      where: { debt: { supplierId } },
      orderBy: { createdAt: "asc" },
    });

    expect(payments).toHaveLength(2);
    expect(payments[0]?.amount.toString()).toBe("10");
    expect(payments[0]?.method).toBe("CASH");
    expect(payments[1]?.amount.toString()).toBe("27.02");
    expect(payments[1]?.method).toBe("CASH");

    const debt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId },
      select: {
        id: true,
        paidAmount: true,
        totalAmount: true,
        status: true,
      },
    });

    expect(debt.status).toBe("PAID");
    expect(debt.paidAmount.toString()).toBe("37.02");
    expect(debt.totalAmount.toString()).toBe("37.02");

    // La **trace** d'action reste écrite, en `liste blanche` (`SEC-01`).
    const audits = await prisma.auditLog.findMany({
      where: {
        action: SUPPLIER_AUDIT_ACTIONS.payment,
        details: { contains: supplierId },
      },
      orderBy: { createdAt: "asc" },
    });

    expect(audits).toHaveLength(2);

    const details = JSON.parse(audits[0]?.details ?? "{}") as Record<
      string,
      unknown
    >;

    expect(details["amount"]).toBe("10");
    expect(details["method"]).toBe("CASH");
    expect(details["debtId"]).toBe(debt.id);
  }, 15_000);

  it("(e) refuse un solde inferieur au reste du des bons de commande", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 3, unitCost: "12.34" },
      ],
    });

    const orderId = created.targetId ?? "";

    await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-CMD-004",
        expirationDate: inDays(60),
        openingExpirationDate: null,
      },
    ]);

    // Le reste du est de 37,50 : un solde de 10 romptrait l'invariant.
    const refused = await updateSupplier(actor, supplierId, {
      name: SUPPLIER_NAME,
      phone: SUPPLIER_PHONE,
      company: "Société de recette",
      address: "Douala",
      unpaidBalance: "10.00",
    });

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("balance-below-orders");
    expect(await readBalance(supplierId)).toBe("37.02");

    // Un solde **egal** au reste du est accepte : l'invariant tient.
    const accepted = await updateSupplier(actor, supplierId, {
      name: SUPPLIER_NAME,
      phone: SUPPLIER_PHONE,
      company: "Société de recette",
      address: "Douala",
      unpaidBalance: "37.02",
    });

    expect(accepted.ok).toBe(true);
    expect(await readBalance(supplierId)).toBe("37.02");
  }, 15_000);

  it("(f) refuse les paiements hors regle", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 3, unitCost: "12.34" },
      ],
    });

    const orderId = created.targetId ?? "";

    // Un bon **non recu** ne porte aucune dette : rien n'est a payer.
    const notReceived = await payPurchaseOrder(actor, orderId, "10.00");

    expect(notReceived.ok).toBe(false);
    expect(notReceived.code).toBe("not-received");

    await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-CMD-005",
        expirationDate: inDays(60),
        openingExpirationDate: null,
      },
    ]);

    // Un paiement superieur au reste du est refuse.
    const tooMuch = await payPurchaseOrder(actor, orderId, "50.00");

    expect(tooMuch.ok).toBe(false);
    expect(tooMuch.code).toBe("amount-exceeds-balance");

    // Un montant nul ou negatif est refuse.
    const empty = await payPurchaseOrder(actor, orderId, "0.00");

    expect(empty.ok).toBe(false);
    expect(empty.code).toBe("invalid-amount");

    await payPurchaseOrder(actor, orderId, "37.02");

    // Un bon deja solde ne peut plus etre paye.
    const alreadyPaid = await payPurchaseOrder(actor, orderId, "1.00");

    expect(alreadyPaid.ok).toBe(false);
    expect(alreadyPaid.code).toBe("already-paid");
  }, 15_000);

  it("(k) expose un total global distinct des dettes clients", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 3, unitCost: "12.34" },
      ],
    });

    await receivePurchaseOrder(actor, created.targetId ?? "", [
      {
        batchNumber: "LOT-CMD-006",
        expirationDate: inDays(60),
        openingExpirationDate: null,
      },
    ]);

    // Les totaux et le detail sont lus dans **une seule** transaction
    // (`RepeatableRead`) : les trois lectures partagent le meme instant, donc
    // l'egalite verifiee ici ne depend pas d'une ecriture concurrente.
    const { totals, debts, balances } = await prisma.$transaction(
      async (tx) => {
        const totals = await getSupplierDebtTotals(tx);
        const debts = await listSupplierDebts(tx);
        const balances = await tx.supplier.aggregate({
          _sum: { unpaidBalance: true },
        });

        return { totals, debts, balances };
      },
      { isolationLevel: "RepeatableRead" },
    );

    // Le total global est la **somme des soldes** de tous les fournisseurs.
    const supplier = debts.suppliers.find(
      (candidate) => candidate.supplierId === supplierId,
    );

    expect(totals.supplierDebtTotal).toBe(
      (balances._sum.unpaidBalance ?? new Prisma.Decimal(0))
        .toDecimalPlaces(2)
        .toString(),
    );

    // La part de ce fournisseur est coherente avec son detail.
    expect(supplier?.balance).toBe("37.02");
    // Les totaux du module sont **globaux** : ils agregent tous les
    // fournisseurs (y compris la dette d'ouverture du seed).
    const openingSum = debts.suppliers.reduce(
      (total, candidate) =>
        total.plus(new Prisma.Decimal(candidate.openingBalance)),
      new Prisma.Decimal(0),
    );

    const unpaidSum = debts.suppliers.reduce(
      (total, candidate) =>
        total.plus(new Prisma.Decimal(candidate.unpaidOrderTotal)),
      new Prisma.Decimal(0),
    );

    expect(totals.unpaidOrderTotal).toBe(unpaidSum.toDecimalPlaces(2).toString());
    expect(totals.openingBalanceTotal).toBe(
      openingSum.toDecimalPlaces(2).toString(),
    );
    expect(totals.supplierCount).toBeGreaterThanOrEqual(1);

    // Le total est affiche en FCFA, sans decimale (`RG-029`).
    expect(formatFCFA(supplier?.balance ?? "0")).toBe("37 FCFA");

    // **Aucune** donnee du modele `Debt` (dettes clients) n'est lue ici :
    // les deux dettes sont distinctes par construction (`RG-030`).
    const customerDebtTotal = await prisma.debt.aggregate({
      _sum: { totalAmount: true },
    });

    expect(
      totals.supplierDebtTotal ===
        (customerDebtTotal._sum.totalAmount?.toString() ?? null),
    ).toBe(false);
  }, 15_000);
});

describe("fournisseurs — CRUD et garde-fous — FCT-601", () => {
  it("(i) refuse la suppression d'un fournisseur qui porte un historique", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 1, unitCost: "10.00" },
      ],
    });

    expect(created.ok).toBe(true);

    const refused = await deleteSupplier(actor, supplierId);

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("has-purchase-orders");

    // La suppression est **physique** : le fournisseur existe encore.
    const still = await prisma.supplier.findUnique({
      where: { id: supplierId },
      select: { id: true },
    });

    expect(still).not.toBeNull();
  }, 15_000);

  it("(j) n'impose pas l'unicite du telephone", async () => {
    const first = await createSupplier(actor, {
      name: "Fournisseur partageant le telephone A",
      phone: "699000999999",
      company: null,
      address: null,
      unpaidBalance: "0.00",
    });

    const second = await createSupplier(actor, {
      name: "Fournisseur partageant le telephone B",
      phone: "699000999999",
      company: null,
      address: null,
      unpaidBalance: "0.00",
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);

    // Le CDC n'exige pas l'unicite du telephone pour le fournisseur
    // (contrairement au client, `FCT-701`) : les deux fournisseurs coexistent.
    const shared = await prisma.supplier.count({
      where: { phone: "699000999999" },
    });

    expect(shared).toBe(2);

    // Les fournisseurs de recette et leurs ecritures de journal sont
    // supprimes : la base reste dans l'etat du seed.
    await prisma.auditLog.deleteMany({
      where: { details: { contains: "699000999999" } },
    });

    await prisma.supplier.deleteMany({
      where: { phone: "699000999999" },
    });
  }, 15_000);

  it("liste les fournisseurs avec leur position et leur dette", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 3, unitCost: "12.34" },
      ],
    });

    await receivePurchaseOrder(actor, created.targetId ?? "", [
      {
        batchNumber: "LOT-CMD-007",
        expirationDate: inDays(60),
        openingExpirationDate: null,
      },
    ]);

    const suppliers = await listSuppliers();

    const supplier = suppliers.find((candidate) => candidate.id === supplierId);

    expect(supplier?.name).toBe(SUPPLIER_NAME);
    expect(supplier?.phone).toBe(SUPPLIER_PHONE);
    expect(supplier?.company).toBe("Société de recette");
    expect(supplier?.balance).toBe("37.02");
    expect(supplier?.unpaidOrderCount).toBe(1);
    expect(supplier?.unpaidOrderTotal).toBe("37.02");
    expect(supplier?.openingBalance).toBe("0");
  }, 15_000);
});

describe("achats — atomicite et permission — RG-001, FCT-116", () => {
  it("(g) annule tout si une ecriture echoue au milieu de l'operation", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [
        { productId: orderedProductId, quantity: 3, unitCost: "12.34" },
      ],
    });

    const orderId = created.targetId ?? "";

    const stockBefore = await readStock(orderedProductId);
    const balanceBefore = await readBalance(supplierId);

    // Un auteur **inexistant** fait echouer la cle etrangere
    // `StockMovement.userId → User.id` **apres** la creation des lots et
    // l'increment du stock : l'integralite doit etre annulee.
    const ghost: SupplierActorFixture = {
      id: "utilisateur-supprime",
      name: "Auteur supprime",
    };

    const result = await receivePurchaseOrder(ghost, orderId, [
      {
        batchNumber: "LOT-CMD-008",
        expirationDate: inDays(60),
        openingExpirationDate: null,
      },
    ]);

    expect(result.ok).toBe(false);

    // Ni stock, ni lot, ni mouvement, ni solde, ni audit.
    expect(await readStock(orderedProductId)).toBe(stockBefore);
    expect(await readBalance(supplierId)).toBe(balanceBefore);
    expect(
      await prisma.productBatch.count({
        where: { productId: orderedProductId },
      }),
    ).toBe(0);
    expect(
      await prisma.stockMovement.count({
        where: { productId: orderedProductId },
      }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: {
          action: SUPPLIER_AUDIT_ACTIONS.orderReceive,
          details: { contains: supplierId },
        },
      }),
    ).toBe(0);

    // Le paiement echoue apres l'ecriture du `paidAmount` : ce dernier est
    // annule, et le solde du fournisseur reste intact.
    await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-CMD-009",
        expirationDate: inDays(60),
        openingExpirationDate: null,
      },
    ]);

    const balanceBeforePayment = await readBalance(supplierId);

    const payment = await payPurchaseOrder(ghost, orderId, "10.00");

    expect(payment.ok).toBe(false);

    const order = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: orderId },
      select: { paidAmount: true },
    });

    expect(order.paidAmount.toString()).toBe("0");
    expect(await readBalance(supplierId)).toBe(balanceBeforePayment);
    expect(
      await prisma.auditLog.count({
        where: {
          action: SUPPLIER_AUDIT_ACTIONS.payment,
          details: { contains: supplierId },
        },
      }),
    ).toBe(0);
  }, 20_000);

  it("(l) refuse un caissier : aucune ecriture", async () => {
    resolveActorMock.mockResolvedValue(cashier);

    const supplierForm = new FormData();
    supplierForm.set("name", "Fournisseur interdit");
    supplierForm.set("phone", "699000111111");
    supplierForm.set("unpaidBalance", "0");

    const created = await createSupplierAction(supplierForm);

    expect(created.ok).toBe(false);
    expect(created.code).toBe("forbidden");

    const orderForm = new FormData();
    orderForm.set("supplierId", supplierId);
    orderForm.set("lineCount", "1");
    orderForm.set("productId_0", orderedProductId);
    orderForm.set("quantity_0", "1");
    orderForm.set("unitCost_0", "10.00");

    const order = await createPurchaseOrderAction(orderForm);

    expect(order.ok).toBe(false);
    expect(order.code).toBe("forbidden");

    const paymentForm = new FormData();
    paymentForm.set("purchaseOrderId", "bon-inexistant");
    paymentForm.set("amount", "10.00");

    const payment = await payPurchaseOrderAction(paymentForm);

    expect(payment.ok).toBe(false);
    expect(payment.code).toBe("forbidden");

    const receiptForm = new FormData();
    receiptForm.set("purchaseOrderId", "bon-inexistant");
    receiptForm.set("lineCount", "1");
    receiptForm.set("batchNumber_0", "LOT-INTERDIT");
    receiptForm.set("expirationDate_0", "2099-01-01");

    const receipt = await receivePurchaseOrderAction(receiptForm);

    expect(receipt.ok).toBe(false);
    expect(receipt.code).toBe("forbidden");

    const deletionForm = new FormData();
    deletionForm.set("targetId", supplierId);

    const deletion = await deleteSupplierAction(deletionForm);

    expect(deletion.ok).toBe(false);
    expect(deletion.code).toBe("forbidden");

    // Aucune trace : ni fournisseur cree, ni bon de commande, ni ecriture.
    expect(
      await prisma.supplier.count({ where: { name: "Fournisseur interdit" } }),
    ).toBe(0);
    expect(await prisma.purchaseOrder.count({ where: { supplierId } })).toBe(0);
    expect(
      await prisma.stockMovement.count({
        where: { productId: { in: [orderedProductId, inStockProductId] } },
      }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: {
          action: SUPPLIER_AUDIT_ACTIONS.orderCreate,
          details: { contains: supplierId },
        },
      }),
    ).toBe(0);

    resolveActorMock.mockResolvedValue(null);
  }, 20_000);

  it("expose un code d'erreur traduit pour chaque refus", () => {
    expect(PURCHASE_ERROR_MESSAGE_KEYS["balance-below-orders"]).toBe(
      "errors.balanceBelowOrders",
    );
    expect(PURCHASE_ERROR_MESSAGE_KEYS["not-received"]).toBe(
      "errors.notReceived",
    );
    expect(PURCHASE_ERROR_MESSAGE_KEYS["already-paid"]).toBe("errors.alreadyPaid");
  });
});
