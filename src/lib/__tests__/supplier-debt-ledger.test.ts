import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  PURCHASE_ERROR_MESSAGE_KEYS,
  SUPPLIER_AUDIT_ACTIONS,
} from "@/lib/purchase-messages";
import type { SupplierPaymentMethodValue } from "@/lib/supplier-debt-types";
import {
  getSupplierDebtTotals,
  listSupplierDebts,
  paySupplierDebt,
} from "@/server/purchase/debts";
import {
  readSupplierDebtPaymentForm,
  readSupplierForm,
} from "@/server/purchase/forms";
import {
  createPurchaseOrder,
  listPurchaseOrders,
  payPurchaseOrder,
  receivePurchaseOrder,
} from "@/server/purchase/orders";
import {
  createSupplier,
  deleteSupplier,
  updateSupplier,
} from "@/server/purchase/suppliers";

/**
 * Preuve du **grand livre** des dettes fournisseurs — `FCT-601`, `FCT-602`,
 * `FCT-603`, `RG-030`, `RG-001`, `RG-014`, `SEC-01`.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | **Réception** : une dette est ouverte pour le bon (montant, libellé = référence, statut `PENDING`), l'agrégat est réconcilié |
 * | (b) | **Règlements** : partiels puis solde — le statut passe de `PENDING` à `PARTIAL` puis à `PAID`, l'agrégat suit |
 * | (c) | **Refus** d'un montant supérieur au reste dû de la dette |
 * | (d) | **Refus** des modes `CREDIT` et `SPLIT` (modes de la **vente**) |
 * | (e) | **Référence obligatoire** pour `MOMO` et `ORANGE_MONEY` |
 * | (f) | **Atomicité** : l'échec d'une écriture annule le règlement **entier** |
 * | (g) | **Invariant d'agrégat** : `Supplier.unpaidBalance` = somme des dettes ouvertes, après **chaque** opération |
 * | (h) | **Formulaire fournisseur** : la variation du solde impayé est absorbée par la **dette d'ouverture** ; le passage sous le montant déjà réglé est **refusé** |
 * | (i) | **Suppression refusée** dès qu'un historique de dettes existe |
 * | (j) | **Idempotence** : une réception est refusée si une dette existe déjà pour le bon |
 * | (k) | **Référence gelée** : la référence du bon est écrite à la création et ne change plus quand un autre bon est créé le même jour |
 *
 * ## Fixtures et nettoyage
 *
 * Les fixtures (fournisseurs, produit) n'existent pas dans le seed : elles
 * sont supprimées en fin de fichier, dettes, règlements, bons de commande,
 * lots, mouvements et écritures de journal compris.
 */

/**
 * Code-barres du produit commandé.
 *
 * La recette utilise un produit du **seed** (« Pommes de terre ») et non un
 * produit neuf : la liste des produits reste ainsi **stable** pendant les
 * tests (aucun produit n'est cree ni supprime), et le stock du produit reste
 * **au-dessus** de son seuil d'alerte (il ne change donc ni le filtre «
 * stock faible » ni le filtre « rupture » du catalogue).
 */
const PRODUCT_BARCODE = "6134001234516";

/** Nom du fournisseur de recette (dettes de bons de commande). */
const ORDER_SUPPLIER_NAME = "Fournisseur de recette — grand livre";

/** Téléphone du fournisseur de recette (dettes de bons de commande). */
const ORDER_SUPPLIER_PHONE = "699000555001";

/** Nom du fournisseur de recette (dette d'ouverture). */
const OPENING_SUPPLIER_NAME = "Fournisseur de recette — solde d'ouverture";

/** Téléphone du fournisseur de recette (dette d'ouverture). */
const OPENING_SUPPLIER_PHONE = "699000555002";

/** Solde d'ouverture du fournisseur de recette. */
const OPENING_SUPPLIER_BALANCE = "5000.00";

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

/** Auteur des écritures de recette (ADMIN du seed). */
const actor = {
  id: "",
  name: "Administrateur de recette",
};

/**
 * Auteur d'une action du module achats (auteur **inexistant** : la clé
 * étrangère de la table de journal le fait échouer).
 */
const ghostActor = {
  id: "utilisateur-supprime",
  name: "Auteur supprime",
};

/** Identifiant du fournisseur de recette (dettes de bons). */
let orderSupplierId = "";

/** Identifiant du fournisseur de recette (dette d'ouverture). */
let openingSupplierId = "";

/** Identifiant du produit commandé. */
let productId = "";

/** Stock initial du produit commandé. */
let productInitialStock = 0;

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

  return supplier.unpaidBalance.toDecimalPlaces(2).toString();
}

/**
 * Vérifie l'**invariant d'agrégat** du grand livre : le solde impayé du
 * fournisseur est **exactement** la somme des restes dus de ses dettes
 * ouvertes.
 *
 * @param id Identifiant du fournisseur.
 */
async function expectAggregateReconciled(id: string): Promise<void> {
  const balance = new Prisma.Decimal(await readBalance(id));

  const debts = await prisma.supplierDebt.findMany({
    where: { supplierId: id },
    select: { totalAmount: true, paidAmount: true },
  });

  const openTotal = debts
    .map((debt) => debt.totalAmount.minus(debt.paidAmount))
    .filter((amount) => amount.gt(0))
    .reduce((total, amount) => total.plus(amount), new Prisma.Decimal(0))
    .toDecimalPlaces(2);

  expect(balance.toString()).toBe(openTotal.toString());
}

/**
 * Crée un bon de commande **reçu** et rend son identifiant.
 *
 * @param supplierId Fournisseur du bon.
 * @param batchNumber Numéro du lot reçu.
 * @returns L'identifiant du bon.
 */
async function receiveOrder(
  supplierId: string,
  batchNumber: string,
): Promise<string> {
  const created = await createPurchaseOrder(actor, {
    supplierId,
    lines: [{ productId, quantity: 3, unitCost: "12.34" }],
  });

  expect(created.ok).toBe(true);

  const orderId = created.targetId ?? "";

  const received = await receivePurchaseOrder(actor, orderId, [
    {
      batchNumber,
      expirationDate: inDays(60),
      openingExpirationDate: null,
    },
  ]);

  expect(received.ok).toBe(true);

  return orderId;
}

/**
 * Remet les fixtures dans leur état initial.
 */
async function resetFixtures(): Promise<void> {
  for (const supplierId of [orderSupplierId, openingSupplierId]) {
    await prisma.supplierDebt.deleteMany({ where: { supplierId } });
  }

  await prisma.purchaseOrderItem.deleteMany({
    where: { purchaseOrder: { supplierId: { in: [orderSupplierId, openingSupplierId] } } },
  });

  await prisma.purchaseOrder.deleteMany({
    where: { supplierId: { in: [orderSupplierId, openingSupplierId] } },
  });

  // Seuls les lots **crees par la recette** sont supprimes : le lot du
  // seed (LOT-POMME-001) fait partie de l'etat de reference.
  await prisma.productBatch.deleteMany({
    where: {
      productId,
      OR: [
        { batchNumber: { startsWith: "LOT-GL-" } },
        { batchNumber: { startsWith: "OUVERTURE-" } },
      ],
    },
  });

  await prisma.stockMovement.deleteMany({ where: { productId } });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { details: { contains: orderSupplierId } },
        { details: { contains: openingSupplierId } },
        { details: { contains: productId } },
      ],
    },
  });

  await prisma.product.update({
    where: { id: productId },
    data: { currentStock: productInitialStock },
  });

  await prisma.supplier.update({
    where: { id: orderSupplierId },
    data: { unpaidBalance: 0 },
  });

  await prisma.supplier.update({
    where: { id: openingSupplierId },
    data: { unpaidBalance: OPENING_SUPPLIER_BALANCE },
  });

  // La dette d'ouverture du fournisseur est **retablie** : elle porte le
  // solde d'ouverture de la fixture (l'invariant d'agregat doit tenir entre
  // deux tests).
  const openingDebtExists = await prisma.supplierDebt.count({
    where: { supplierId: openingSupplierId, purchaseOrderId: null },
  });

  if (openingDebtExists === 0) {
    await prisma.supplierDebt.create({
      data: {
        supplierId: openingSupplierId,
        purchaseOrderId: null,
        label: "Solde d'ouverture",
        totalAmount: new Prisma.Decimal(OPENING_SUPPLIER_BALANCE),
        paidAmount: new Prisma.Decimal(0),
        status: "PENDING",
      },
    });
  }
}

beforeAll(async () => {
  const author = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@kwame.cm" },
    select: { id: true },
  });

  actor.id = author.id;

  const orderSupplier = await createSupplier(actor, {
    name: ORDER_SUPPLIER_NAME,
    phone: ORDER_SUPPLIER_PHONE,
    company: "Société de recette",
    address: "Douala",
    unpaidBalance: "0.00",
  });

  if (!orderSupplier.ok || orderSupplier.targetId === null) {
    throw new Error("le fournisseur de recette n'a pas pu etre cree");
  }

  orderSupplierId = orderSupplier.targetId;

  const openingSupplier = await createSupplier(actor, {
    name: OPENING_SUPPLIER_NAME,
    phone: OPENING_SUPPLIER_PHONE,
    company: "Société de recette",
    address: "Douala",
    unpaidBalance: OPENING_SUPPLIER_BALANCE,
  });

  if (!openingSupplier.ok || openingSupplier.targetId === null) {
    throw new Error("le fournisseur de recette n'a pas pu etre cree");
  }

  openingSupplierId = openingSupplier.targetId;

  const product = await prisma.product.findUniqueOrThrow({
    where: { barcode: PRODUCT_BARCODE },
    select: { id: true, currentStock: true },
  });

  productId = product.id;
  productInitialStock = product.currentStock;
});

afterAll(async () => {
  await prisma.supplierDebt.deleteMany({
    where: { supplierId: { in: [orderSupplierId, openingSupplierId] } },
  });

  await prisma.purchaseOrderItem.deleteMany({
    where: {
      purchaseOrder: { supplierId: { in: [orderSupplierId, openingSupplierId] } },
    },
  });

  await prisma.purchaseOrder.deleteMany({
    where: { supplierId: { in: [orderSupplierId, openingSupplierId] } },
  });

  await prisma.productBatch.deleteMany({
    where: {
      productId,
      OR: [
        { batchNumber: { startsWith: "LOT-GL-" } },
        { batchNumber: { startsWith: "OUVERTURE-" } },
      ],
    },
  });

  await prisma.stockMovement.deleteMany({ where: { productId } });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { details: { contains: orderSupplierId } },
        { details: { contains: openingSupplierId } },
        { details: { contains: productId } },
      ],
    },
  });

  await prisma.product.update({
    where: { id: productId },
    data: { currentStock: productInitialStock },
  });

  await prisma.supplier.deleteMany({
    where: { id: { in: [orderSupplierId, openingSupplierId] } },
  });

  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetFixtures();
});

describe("grand livre des dettes fournisseurs — reception et reglement — FCT-602, FCT-603", () => {
  it("(a) ouvre une dette pour le bon a la reception et reconcilie l'agregat", async () => {
    const orderId = await receiveOrder(orderSupplierId, "LOT-GL-001");

    const debt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId: orderSupplierId },
      select: {
        purchaseOrderId: true,
        label: true,
        totalAmount: true,
        paidAmount: true,
        status: true,
      },
    });

    // La dette est **rattachee** au bon et porte son montant.
    expect(debt.purchaseOrderId).toBe(orderId);
    expect(debt.totalAmount.toString()).toBe("37.02");
    expect(debt.paidAmount.toString()).toBe("0");
    expect(debt.status).toBe("PENDING");

    // La reference du bon est **ecrite** a sa creation : elle est gelee.
    const order = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: orderId },
      select: { reference: true },
    });

    expect(order.reference).toMatch(/^CMD-\d{8}-\d{3}$/);

    // Le libelle est la **reference** du bon, a l'identique.
    expect(debt.label).toBe(order.reference);

    // L'agregat est reconcilie avec le grand livre.
    expect(await readBalance(orderSupplierId)).toBe("37.02");
    await expectAggregateReconciled(orderSupplierId);

    const view = (await listSupplierDebts()).suppliers.find(
      (supplier) => supplier.supplierId === orderSupplierId,
    );

    expect(view?.unpaidOrderCount).toBe(1);
    expect(view?.unpaidOrderTotal).toBe("37.02");
    expect(view?.openingBalance).toBe("0");
    expect(view?.isReconciled).toBe(true);
    expect(view?.debts).toHaveLength(1);

    // La reference affichee est **exactement** celle du bon : elle ne peut
    // pas diverger du libelle de la dette (aucun rang n'est code en dur :
    // le rang depend des autres fichiers de recette).
    expect(view?.debts[0]?.purchaseOrderReference).toBe(order.reference);
    expect(view?.debts[0]?.purchaseOrderReference).toBe(debt.label);
    expect(view?.debts[0]?.purchaseOrderReference).toMatch(/^CMD-\d{8}-\d{3}$/);
    expect(view?.debts[0]?.isOpening).toBe(false);
    expect(view?.debts[0]?.isOpen).toBe(true);
  }, 20_000);

  it("(b) accepte des reglements partiels puis solde la dette", async () => {
    const orderId = await receiveOrder(orderSupplierId, "LOT-GL-002");

    const debt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId: orderSupplierId },
      select: { id: true },
    });

    // Premier reglement partiel : la dette passe de PENDING a PARTIAL.
    const first = await paySupplierDebt(actor, {
      debtId: debt.id,
      amount: "10.00",
      method: "CASH",
      reference: null,
    });

    expect(first.ok).toBe(true);

    let state = await prisma.supplierDebt.findUniqueOrThrow({
      where: { id: debt.id },
      select: { paidAmount: true, status: true },
    });

    expect(state.paidAmount.toString()).toBe("10");
    expect(state.status).toBe("PARTIAL");
    expect(await readBalance(orderSupplierId)).toBe("27.02");
    await expectAggregateReconciled(orderSupplierId);

    // Second reglement : la dette est soldee.
    const second = await paySupplierDebt(actor, {
      debtId: debt.id,
      amount: "27.02",
      method: "CASH",
      reference: null,
    });

    expect(second.ok).toBe(true);

    state = await prisma.supplierDebt.findUniqueOrThrow({
      where: { id: debt.id },
      select: { paidAmount: true, status: true },
    });

    expect(state.paidAmount.toString()).toBe("37.02");
    expect(state.status).toBe("PAID");
    expect(await readBalance(orderSupplierId)).toBe("0");
    await expectAggregateReconciled(orderSupplierId);

    // Le bon de commande lie porte la **part adossee au bon**.
    const order = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: orderId },
      select: { paidAmount: true, isFullyPaid: true },
    });

    expect(order.paidAmount.toString()).toBe("37.02");
    expect(order.isFullyPaid).toBe(true);

    // Les reglements sont portes par le **grand livre**, pas par le journal.
    const payments = await prisma.supplierDebtPayment.findMany({
      where: { debtId: debt.id },
      orderBy: { createdAt: "asc" },
      select: { amount: true, method: true, reference: true },
    });

    expect(payments).toHaveLength(2);
    expect(payments[0]?.amount.toString()).toBe("10");
    expect(payments[0]?.method).toBe("CASH");
    expect(payments[1]?.amount.toString()).toBe("27.02");

    // Le journal ne conserve que la **trace** de l'action (`SEC-01`).
    const audits = await prisma.auditLog.findMany({
      where: {
        action: SUPPLIER_AUDIT_ACTIONS.payment,
        details: { contains: debt.id },
      },
      select: { details: true },
    });

    expect(audits.length).toBeGreaterThanOrEqual(2);

    const details = JSON.parse(audits[0]?.details ?? "{}") as Record<
      string,
      unknown
    >;

    expect(details["debtId"]).toBe(debt.id);
    expect(details["method"]).toBe("CASH");
  }, 20_000);

  it("(c) refuse un montant superieur au reste du", async () => {
    await receiveOrder(orderSupplierId, "LOT-GL-003");

    const debt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId: orderSupplierId },
      select: { id: true },
    });

    const refused = await paySupplierDebt(actor, {
      debtId: debt.id,
      amount: "50.00",
      method: "CASH",
      reference: null,
    });

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("amount-exceeds-balance");

    // Aucune ecriture.
    expect(
      await prisma.supplierDebtPayment.count({ where: { debtId: debt.id } }),
    ).toBe(0);
    expect(await readBalance(orderSupplierId)).toBe("37.02");
    await expectAggregateReconciled(orderSupplierId);
  }, 20_000);

  it("(d) refuse les modes CREDIT et SPLIT, qui appartiennent a la vente", async () => {
    await receiveOrder(orderSupplierId, "LOT-GL-004");

    const debt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId: orderSupplierId },
      select: { id: true },
    });

    for (const forbidden of ["CREDIT", "SPLIT"]) {
      const refused = await paySupplierDebt(actor, {
        debtId: debt.id,
        amount: "10.00",
        method: forbidden as unknown as SupplierPaymentMethodValue,
        reference: null,
      });

      expect(refused.ok).toBe(false);
      expect(refused.code).toBe("invalid-payment-method");
    }

    expect(
      await prisma.supplierDebtPayment.count({ where: { debtId: debt.id } }),
    ).toBe(0);
    expect(await readBalance(orderSupplierId)).toBe("37.02");

    // Le **formulaire** refuse aussi ces modes : ils ne sont jamais exposés.
    for (const forbidden of ["CREDIT", "SPLIT"]) {
      const formData = new FormData();
      formData.set("debtId", debt.id);
      formData.set("amount", "10.00");
      formData.set("method", forbidden);

      const read = readSupplierDebtPaymentForm(formData);

      expect(read.ok).toBe(false);
      expect(read.ok ? null : read.code).toBe(
        "invalid-payment-method",
      );
    }
  }, 20_000);

  it("(e) exige la reference d'une transaction Mobile Money", async () => {
    await receiveOrder(orderSupplierId, "LOT-GL-005");

    const debt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId: orderSupplierId },
      select: { id: true },
    });

    for (const method of ["MOMO", "ORANGE_MONEY"] as const) {
      const refused = await paySupplierDebt(actor, {
        debtId: debt.id,
        amount: "10.00",
        method,
        reference: null,
      });

      expect(refused.ok).toBe(false);
      expect(refused.code).toBe("missing-payment-reference");

      const formData = new FormData();
      formData.set("debtId", debt.id);
      formData.set("amount", "10.00");
      formData.set("method", method);

      const read = readSupplierDebtPaymentForm(formData);

      expect(read.ok).toBe(false);
      expect(read.ok ? null : read.code).toBe(
        "missing-payment-reference",
      );
    }

    // Avec une reference, le reglement est accepte et la reference est
    // conservee dans le grand livre.
    const accepted = await paySupplierDebt(actor, {
      debtId: debt.id,
      amount: "10.00",
      method: "MOMO",
      reference: "MP-260119-0001",
    });

    expect(accepted.ok).toBe(true);

    const payment = await prisma.supplierDebtPayment.findFirstOrThrow({
      where: { debtId: debt.id },
      select: { method: true, reference: true },
    });

    expect(payment.method).toBe("MOMO");
    expect(payment.reference).toBe("MP-260119-0001");
    await expectAggregateReconciled(orderSupplierId);
  }, 20_000);

  it("(f) annule tout si l'ecriture du reglement echoue", async () => {
    await receiveOrder(orderSupplierId, "LOT-GL-006");

    const debt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId: orderSupplierId },
      select: { id: true, paidAmount: true, status: true },
    });

    const balanceBefore = await readBalance(orderSupplierId);

    // Un auteur **inexistant** fait echouer la cle etrangere du journal
    // **apres** l'ecriture du reglement : l'integralite doit etre annulee.
    const refused = await paySupplierDebt(ghostActor, {
      debtId: debt.id,
      amount: "10.00",
      method: "CASH",
      reference: null,
    });

    expect(refused.ok).toBe(false);

    const state = await prisma.supplierDebt.findUniqueOrThrow({
      where: { id: debt.id },
      select: { paidAmount: true, status: true },
    });

    expect(state.paidAmount.toString()).toBe(debt.paidAmount.toString());
    expect(state.status).toBe(debt.status);
    expect(await readBalance(orderSupplierId)).toBe(balanceBefore);
    expect(
      await prisma.supplierDebtPayment.count({ where: { debtId: debt.id } }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: {
          action: SUPPLIER_AUDIT_ACTIONS.payment,
          details: { contains: debt.id },
        },
      }),
    ).toBe(0);

    await expectAggregateReconciled(orderSupplierId);
  }, 20_000);

  it("(j) refuse une reception lorsqu'une dette existe deja pour le bon", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId: orderSupplierId,
      lines: [{ productId, quantity: 3, unitCost: "12.34" }],
    });

    const orderId = created.targetId ?? "";

    // Une dette preexistante (donnee anormale) : la reception est refusee.
    await prisma.supplierDebt.create({
      data: {
        supplierId: orderSupplierId,
        purchaseOrderId: orderId,
        label: "CMD-ANORMAL-001",
        totalAmount: new Prisma.Decimal(37.02),
        paidAmount: new Prisma.Decimal(0),
        status: "PENDING",
      },
    });

    const refused = await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-GL-007",
        expirationDate: inDays(60),
        openingExpirationDate: null,
      },
    ]);

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("already-received");
  }, 20_000);

  it("(k) gele la reference du bon : un bon cree plus tard ne la modifie pas", async () => {
    const first = await createPurchaseOrder(actor, {
      supplierId: orderSupplierId,
      lines: [{ productId, quantity: 1, unitCost: "10.00" }],
    });

    expect(first.ok).toBe(true);

    const firstId = first.targetId ?? "";

    const referenceBefore = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: firstId },
      select: { reference: true },
    });

    // Un second bon est cree **le meme jour d'affaires** : il ne doit pas
    // modifier la reference du premier (elle est ecrite, pas derivee).
    const second = await createPurchaseOrder(actor, {
      supplierId: orderSupplierId,
      lines: [{ productId, quantity: 1, unitCost: "10.00" }],
    });

    expect(second.ok).toBe(true);

    const secondId = second.targetId ?? "";

    const referenceAfter = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: firstId },
      select: { reference: true },
    });

    const secondReference = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: secondId },
      select: { reference: true },
    });

    // La reference du premier bon est **gelee**.
    expect(referenceAfter.reference).toBe(referenceBefore.reference);
    expect(referenceAfter.reference).toMatch(/^CMD-\d{8}-\d{3}$/);

    // Les deux references sont distinctes et lisibles (aucun rang n'est
    // code en dur : il depend des autres fichiers de recette).
    expect(secondReference.reference).toMatch(/^CMD-\d{8}-\d{3}$/);
    expect(secondReference.reference).not.toBe(referenceAfter.reference);

    // L'affichage des bons reprend **exactement** la valeur ecrite.
    const orders = await listPurchaseOrders();

    expect(orders.find((order) => order.id === firstId)?.reference).toBe(
      referenceBefore.reference,
    );
    expect(orders.find((order) => order.id === secondId)?.reference).toBe(
      secondReference.reference,
    );
  }, 20_000);
});

describe("grand livre des dettes fournisseurs — formulaire fournisseur et suppression — FCT-601", () => {
  it("(h) ajuste la dette d'ouverture et refuse de violer l'invariant", async () => {
    // La creation du fournisseur ouvre sa dette d'ouverture.
    const openingDebt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId: openingSupplierId, purchaseOrderId: null },
      select: { id: true, totalAmount: true, paidAmount: true, status: true },
    });

    expect(openingDebt.totalAmount.toString()).toBe("5000");
    expect(openingDebt.paidAmount.toString()).toBe("0");
    expect(openingDebt.status).toBe("PENDING");
    await expectAggregateReconciled(openingSupplierId);

    // Une hausse du solde impayé est absorbee par la dette d'ouverture.
    const raised = await updateSupplier(actor, openingSupplierId, {
      name: OPENING_SUPPLIER_NAME,
      phone: OPENING_SUPPLIER_PHONE,
      company: "Société de recette",
      address: "Douala",
      unpaidBalance: "8000.00",
    });

    expect(raised.ok).toBe(true);
    expect(await readBalance(openingSupplierId)).toBe("8000");

    const afterRaise = await prisma.supplierDebt.findUniqueOrThrow({
      where: { id: openingDebt.id },
      select: { totalAmount: true },
    });

    expect(afterRaise.totalAmount.toString()).toBe("8000");
    await expectAggregateReconciled(openingSupplierId);

    // Une baisse du solde impayé est, elle aussi, absorbee.
    const lowered = await updateSupplier(actor, openingSupplierId, {
      name: OPENING_SUPPLIER_NAME,
      phone: OPENING_SUPPLIER_PHONE,
      company: "Société de recette",
      address: "Douala",
      unpaidBalance: "2000.00",
    });

    expect(lowered.ok).toBe(true);
    expect(await readBalance(openingSupplierId)).toBe("2000");

    const afterLower = await prisma.supplierDebt.findUniqueOrThrow({
      where: { id: openingDebt.id },
      select: { totalAmount: true },
    });

    expect(afterLower.totalAmount.toString()).toBe("2000");
    await expectAggregateReconciled(openingSupplierId);

    // Un reglement partiel de la dette d'ouverture.
    const payment = await paySupplierDebt(actor, {
      debtId: openingDebt.id,
      amount: "1500.00",
      method: "CASH",
      reference: null,
    });

    expect(payment.ok).toBe(true);
    expect(await readBalance(openingSupplierId)).toBe("500");
    await expectAggregateReconciled(openingSupplierId);

    // Une baisse **sous** le montant deja regle est refusee : l'invariant du
    // grand livre serait rompu.
    const refused = await updateSupplier(actor, openingSupplierId, {
      name: OPENING_SUPPLIER_NAME,
      phone: OPENING_SUPPLIER_PHONE,
      company: "Société de recette",
      address: "Douala",
      unpaidBalance: "100.00",
    });

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("opening-below-paid");
    expect(await readBalance(openingSupplierId)).toBe("500");
    await expectAggregateReconciled(openingSupplierId);

    // Un solde egal au montant deja regle est accepte.
    const accepted = await updateSupplier(actor, openingSupplierId, {
      name: OPENING_SUPPLIER_NAME,
      phone: OPENING_SUPPLIER_PHONE,
      company: "Société de recette",
      address: "Douala",
      unpaidBalance: "1500.00",
    });

    expect(accepted.ok).toBe(true);
    expect(await readBalance(openingSupplierId)).toBe("1500");
    await expectAggregateReconciled(openingSupplierId);
  }, 30_000);

  it("(h) cree la dette d'ouverture absente et la supprime quand elle est nulle", async () => {
    // Le fournisseur de recette des bons de commande n'a **pas** de dette
    // d'ouverture : son solde est nul.
    expect(
      await prisma.supplierDebt.count({
        where: { supplierId: orderSupplierId, purchaseOrderId: null },
      }),
    ).toBe(0);

    // Un solde positif **cree** la dette d'ouverture.
    const raised = await updateSupplier(actor, orderSupplierId, {
      name: ORDER_SUPPLIER_NAME,
      phone: ORDER_SUPPLIER_PHONE,
      company: "Société de recette",
      address: "Douala",
      unpaidBalance: "1000.00",
    });

    expect(raised.ok).toBe(true);

    const openingDebt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId: orderSupplierId, purchaseOrderId: null },
      select: { id: true, totalAmount: true, paidAmount: true, status: true },
    });

    expect(openingDebt.totalAmount.toString()).toBe("1000");
    expect(openingDebt.paidAmount.toString()).toBe("0");
    expect(openingDebt.status).toBe("PENDING");
    await expectAggregateReconciled(orderSupplierId);

    // Un solde nul **supprime** la dette d'ouverture : elle ne porte aucun
    // reglement.
    const cleared = await updateSupplier(actor, orderSupplierId, {
      name: ORDER_SUPPLIER_NAME,
      phone: ORDER_SUPPLIER_PHONE,
      company: "Société de recette",
      address: "Douala",
      unpaidBalance: "0.00",
    });

    expect(cleared.ok).toBe(true);
    expect(await readBalance(orderSupplierId)).toBe("0");
    expect(
      await prisma.supplierDebt.count({
        where: { supplierId: orderSupplierId, purchaseOrderId: null },
      }),
    ).toBe(0);
    await expectAggregateReconciled(orderSupplierId);
  }, 20_000);

  it("(h) refuse un solde inferieur au reste du des dettes de bons", async () => {
    await receiveOrder(orderSupplierId, "LOT-GL-008");

    const refused = await updateSupplier(actor, orderSupplierId, {
      name: ORDER_SUPPLIER_NAME,
      phone: ORDER_SUPPLIER_PHONE,
      company: "Société de recette",
      address: "Douala",
      unpaidBalance: "10.00",
    });

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("balance-below-orders");
    expect(await readBalance(orderSupplierId)).toBe("37.02");
    await expectAggregateReconciled(orderSupplierId);
  }, 20_000);

  it("(i) refuse la suppression d'un fournisseur qui porte un historique de dettes", async () => {
    const openingDebt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId: openingSupplierId, purchaseOrderId: null },
      select: { id: true },
    });

    // La dette est soldee : le solde impayé est nul, mais l'historique reste.
    const settled = await paySupplierDebt(actor, {
      debtId: openingDebt.id,
      amount: "5000.00",
      method: "CASH",
      reference: null,
    });

    expect(settled.ok).toBe(true);
    expect(await readBalance(openingSupplierId)).toBe("0");

    const refused = await deleteSupplier(actor, openingSupplierId);

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("has-debt-history");

    const still = await prisma.supplier.findUnique({
      where: { id: openingSupplierId },
      select: { id: true },
    });

    expect(still).not.toBeNull();
  }, 20_000);

  it("expose un code d'erreur traduit pour chaque refus du grand livre", () => {
    expect(PURCHASE_ERROR_MESSAGE_KEYS["debt-not-found"]).toBe(
      "errors.debtNotFound",
    );
    expect(PURCHASE_ERROR_MESSAGE_KEYS["debt-already-settled"]).toBe(
      "errors.debtAlreadySettled",
    );
    expect(PURCHASE_ERROR_MESSAGE_KEYS["invalid-payment-method"]).toBe(
      "errors.invalidPaymentMethod",
    );
    expect(PURCHASE_ERROR_MESSAGE_KEYS["missing-payment-reference"]).toBe(
      "errors.missingPaymentReference",
    );
    expect(PURCHASE_ERROR_MESSAGE_KEYS["opening-below-paid"]).toBe(
      "errors.openingBelowPaid",
    );
    expect(PURCHASE_ERROR_MESSAGE_KEYS["has-debt-history"]).toBe(
      "errors.hasDebtHistory",
    );
  });

  it("expose un total global coherent avec le grand livre", async () => {
    await receiveOrder(orderSupplierId, "LOT-GL-009");

    const totals = await getSupplierDebtTotals();

    expect(Number(totals.supplierDebtTotal)).toBeGreaterThanOrEqual(37.02);
    expect(Number(totals.unpaidOrderTotal)).toBeGreaterThanOrEqual(37.02);
    expect(Number(totals.openingBalanceTotal)).toBeGreaterThanOrEqual(5000);
    expect(totals.supplierCount).toBeGreaterThanOrEqual(2);
    expect(totals.supplierCountWithOrders).toBeGreaterThanOrEqual(1);
  }, 20_000);

  it("lit le formulaire fournisseur sans modifier le grand livre", () => {
    const formData = new FormData();
    formData.set("name", OPENING_SUPPLIER_NAME);
    formData.set("phone", OPENING_SUPPLIER_PHONE);
    formData.set("unpaidBalance", "1234.50");

    const read = readSupplierForm(formData);

    expect(read.ok).toBe(true);
    expect(read.ok ? read.value.unpaidBalance : null).toBe("1234.50");
  });

  it("paye un bon de commande par le flux historique", async () => {
    const orderId = await receiveOrder(orderSupplierId, "LOT-GL-010");

    const paid = await payPurchaseOrder(actor, orderId, "37.02");

    expect(paid.ok).toBe(true);
    expect(await readBalance(orderSupplierId)).toBe("0");
    await expectAggregateReconciled(orderSupplierId);

    const order = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: orderId },
      select: { isFullyPaid: true },
    });

    expect(order.isFullyPaid).toBe(true);
  }, 20_000);
});
