import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { formatFCFA } from "@/lib/format";
import { listSupplierDebts } from "@/server/purchase/debts";
import {
  createPurchaseOrder,
  receivePurchaseOrder,
} from "@/server/purchase/orders";
import { createSupplier } from "@/server/purchase/suppliers";

/**
 * Preuve d'exécution du **grand livre** des dettes fournisseurs — `FCT-601`,
 * `FCT-602`, `FCT-603`, `RG-030`, `RG-001`, `RG-014`, `RG-029`, `SEC-01`.
 *
 * ## Le scénario
 *
 * | # | Étape |
 * | :--- | :--- |
 * | (a) | **Réception** d'un bon de commande : la dette est **créée**, **rattachée** au bon, et l'agrégat est **réconcilié** avec le grand livre |
 * | (b) | **Deux règlements partiels** sur la dette du bon : `PENDING` → `PARTIAL` → `PAID`, agrégat ramené à la dette d'ouverture |
 * | (c) | **Solde d'ouverture** réglé en deux fois : la dette d'ouverture passe de `PENDING` à `PAID`, l'agrégat tombe à **zéro** |
 * | (d) | **Réconciliation** finale : l'agrégat est **exactement** la somme des restes dus des dettes ouvertes |
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si
 * `P25_SUPPLIER_DEBT_PROOF=1` est positionnée. Il modifie les données du
 * seed : il doit donc être exécuté **seul**
 * (`npx vitest run src/lib/__tests__/p25-supplier-debt-proof.test.ts`),
 * afin qu'aucun autre test n'observe un état transitoire.
 *
 * ## Restauration
 *
 * Le test restaure **exactement** l'état du seed : aucun produit, lot,
 * mouvement, entrée de journal, bon de commande, dette ni fournisseur de
 * preuve ne subsiste. L'état final est vérifié par `npm run db:verify`.
 */

/** Le test est ignoré si la preuve n'est pas demandée explicitement. */
const enabled = process.env["P25_SUPPLIER_DEBT_PROOF"] === "1";

/** Code-barres du produit commandé par la preuve. */
const PRODUCT_BARCODE = "9990005557701";

/** Nom du fournisseur de recette créé par la preuve. */
const RECIPE_SUPPLIER_NAME = "Fournisseur de preuve P2.5";

/** Solde d'ouverture du fournisseur de recette. */
const OPENING_BALANCE = "50000.00";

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

/** Auteur des écritures de la preuve (ADMIN du seed). */
const actor = { id: "", name: "Administrateur de preuve" };

/** Identifiant du produit de la preuve. */
let productId = "";

/** Identifiant du fournisseur de la preuve. */
let supplierId = "";

/**
 * Lit l'agrégat et le grand livre d'un fournisseur.
 *
 * @param id Identifiant du fournisseur.
 * @returns L'agrégat, la somme des dettes ouvertes et l'écart entre les deux.
 */
async function readReconciliation(id: string): Promise<{
  readonly aggregate: Prisma.Decimal;
  readonly openTotal: Prisma.Decimal;
  readonly gap: Prisma.Decimal;
}> {
  const supplier = await prisma.supplier.findUniqueOrThrow({
    where: { id },
    select: { unpaidBalance: true },
  });

  const debts = await prisma.supplierDebt.findMany({
    where: { supplierId: id },
    select: { totalAmount: true, paidAmount: true },
  });

  const openTotal = debts
    .map((debt) => debt.totalAmount.minus(debt.paidAmount))
    .filter((amount) => amount.gt(0))
    .reduce((total, amount) => total.plus(amount), new Prisma.Decimal(0))
    .toDecimalPlaces(2);

  const aggregate = supplier.unpaidBalance.toDecimalPlaces(2);

  return {
    aggregate,
    openTotal,
    gap: aggregate.minus(openTotal).toDecimalPlaces(2),
  };
}

beforeAll(async () => {
  const author = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@kwame.cm" },
    select: { id: true, name: true },
  });

  actor.id = author.id;
  actor.name = author.name;

  const category = await prisma.category.findFirstOrThrow({
    where: { nameFr: "Frais" },
    select: { id: true },
  });

  const product = await prisma.product.create({
    data: {
      name: "Produit de preuve P2.5",
      barcode: PRODUCT_BARCODE,
      categoryId: category.id,
      unit: "piece",
      costPrice: "295.50",
      sellPrice: "350.00",
      trackStock: true,
      currentStock: 0,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  productId = product.id;

  const supplier = await createSupplier(actor, {
    name: RECIPE_SUPPLIER_NAME,
    phone: "699000770101",
    company: "Preuve P2.5",
    address: "Douala",
    unpaidBalance: OPENING_BALANCE,
  });

  if (!supplier.ok || supplier.targetId === null) {
    throw new Error("le fournisseur de preuve n'a pas pu etre cree");
  }

  supplierId = supplier.targetId;
});

afterAll(async () => {
  if (supplierId === "" || productId === "") {
    await prisma.$disconnect();
    return;
  }

  await prisma.supplierDebt.deleteMany({ where: { supplierId } });

  await prisma.purchaseOrderItem.deleteMany({
    where: { purchaseOrder: { supplierId } },
  });

  await prisma.purchaseOrder.deleteMany({ where: { supplierId } });

  await prisma.productBatch.deleteMany({ where: { productId } });

  await prisma.stockMovement.deleteMany({ where: { productId } });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { details: { contains: supplierId } },
        { details: { contains: productId } },
      ],
    },
  });

  await prisma.product.deleteMany({ where: { id: productId } });

  await prisma.supplier.deleteMany({ where: { id: supplierId } });

  await prisma.$disconnect();
});

describe.skipIf(!enabled)("preuve d'execution — grand livre des dettes fournisseurs (FCT-603)", () => {
  it("(a) reception : la dette est creee, rattachee au bon et reconciliee", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [{ productId, quantity: 4, unitCost: "295.50" }],
    });

    expect(created.ok).toBe(true);

    const orderId = created.targetId ?? "";

    const received = await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-PREUVE-P25-001",
        expirationDate: inDays(120),
        openingExpirationDate: null,
      },
    ]);

    expect(received.ok).toBe(true);

    const debt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId, purchaseOrderId: orderId },
      select: {
        label: true,
        totalAmount: true,
        paidAmount: true,
        status: true,
      },
    });

    expect(debt.totalAmount.toString()).toBe("1182");
    expect(debt.paidAmount.toString()).toBe("0");
    expect(debt.status).toBe("PENDING");

    const reconciliation = await readReconciliation(supplierId);

    // L'agregat vaut la dette d'ouverture + la dette du bon.
    expect(reconciliation.aggregate.toString()).toBe("51182");
    expect(reconciliation.openTotal.toString()).toBe("51182");
    expect(reconciliation.gap.toString()).toBe("0");

    console.log(
      [
        "Preuve (a) — reception d'un bon (FCT-602, FCT-603) :",
        `  dette du bon : ${debt.label} · total ${formatFCFA(debt.totalAmount.toString())} · statut ${debt.status}`,
        `  solde d'ouverture : ${formatFCFA(OPENING_BALANCE)}`,
        `  agregat : ${formatFCFA(reconciliation.aggregate.toString())} = somme des dettes ouvertes ${formatFCFA(reconciliation.openTotal.toString())} (ecart ${reconciliation.gap.toString()})`,
      ].join("\n"),
    );
  }, 30_000);

  it("(b) deux reglements partiels soldent la dette du bon", async () => {
    const order = await prisma.purchaseOrder.findFirstOrThrow({
      where: { supplierId },
      select: { id: true },
    });

    const debt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId, purchaseOrderId: order.id },
      select: { id: true },
    });

    const { paySupplierDebt } = await import("@/server/purchase/debts");

    const first = await paySupplierDebt(actor, {
      debtId: debt.id,
      amount: "500.00",
      method: "CASH",
      reference: null,
    });

    expect(first.ok).toBe(true);

    const partial = await prisma.supplierDebt.findUniqueOrThrow({
      where: { id: debt.id },
      select: { status: true, paidAmount: true },
    });

    expect(partial.status).toBe("PARTIAL");
    expect(partial.paidAmount.toString()).toBe("500");

    const afterFirst = await readReconciliation(supplierId);

    expect(afterFirst.aggregate.toString()).toBe("50682");
    expect(afterFirst.gap.toString()).toBe("0");

    const second = await paySupplierDebt(actor, {
      debtId: debt.id,
      amount: "682.00",
      method: "MOMO",
      reference: "MP-P2.5-0001",
    });

    expect(second.ok).toBe(true);

    const settled = await prisma.supplierDebt.findUniqueOrThrow({
      where: { id: debt.id },
      select: { status: true, paidAmount: true },
    });

    expect(settled.status).toBe("PAID");
    expect(settled.paidAmount.toString()).toBe("1182");

    const orderAfter = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: { paidAmount: true, isFullyPaid: true },
    });

    expect(orderAfter.paidAmount.toString()).toBe("1182");
    expect(orderAfter.isFullyPaid).toBe(true);

    const afterSecond = await readReconciliation(supplierId);

    expect(afterSecond.aggregate.toString()).toBe("50000");
    expect(afterSecond.gap.toString()).toBe("0");

    console.log(
      [
        "Preuve (b) — reglements partiels de la dette du bon (FCT-603) :",
        `  reglement 1 : ${formatFCFA("500.00")} → statut ${partial.status} · reste du bon ${formatFCFA(afterFirst.aggregate.toString())}`,
        `  reglement 2 : ${formatFCFA("682.00")} (MoMo, ref. MP-P2.5-0001) → statut ${settled.status} · bon entierement paye : ${String(orderAfter.isFullyPaid)}`,
        `  agregat : ${formatFCFA(afterSecond.aggregate.toString())} = somme des dettes ouvertes ${formatFCFA(afterSecond.openTotal.toString())} (ecart ${afterSecond.gap.toString()})`,
      ].join("\n"),
    );
  }, 30_000);

  it("(c) le solde d'ouverture se regle et l'agregat tombe a zero", async () => {
    const openingDebt = await prisma.supplierDebt.findFirstOrThrow({
      where: { supplierId, purchaseOrderId: null },
      select: { id: true, totalAmount: true },
    });

    expect(openingDebt.totalAmount.toString()).toBe("50000");

    const { paySupplierDebt } = await import("@/server/purchase/debts");

    const first = await paySupplierDebt(actor, {
      debtId: openingDebt.id,
      amount: "20000.00",
      method: "CASH",
      reference: null,
    });

    expect(first.ok).toBe(true);

    const partial = await prisma.supplierDebt.findUniqueOrThrow({
      where: { id: openingDebt.id },
      select: { status: true, paidAmount: true },
    });

    expect(partial.status).toBe("PARTIAL");
    expect(partial.paidAmount.toString()).toBe("20000");

    const afterFirst = await readReconciliation(supplierId);

    expect(afterFirst.aggregate.toString()).toBe("30000");
    expect(afterFirst.gap.toString()).toBe("0");

    const second = await paySupplierDebt(actor, {
      debtId: openingDebt.id,
      amount: "30000.00",
      method: "ORANGE_MONEY",
      reference: "OM-P2.5-0001",
    });

    expect(second.ok).toBe(true);

    const settled = await prisma.supplierDebt.findUniqueOrThrow({
      where: { id: openingDebt.id },
      select: { status: true, paidAmount: true },
    });

    expect(settled.status).toBe("PAID");
    expect(settled.paidAmount.toString()).toBe("50000");

    const final = await readReconciliation(supplierId);

    expect(final.aggregate.toString()).toBe("0");
    expect(final.openTotal.toString()).toBe("0");
    expect(final.gap.toString()).toBe("0");

    // La vue du grand livre est coherente avec la base.
    const view = (await listSupplierDebts()).suppliers.find(
      (supplier) => supplier.supplierId === supplierId,
    );

    expect(view?.balance).toBe("0");
    expect(view?.isReconciled).toBe(true);
    expect(view?.hasDebt).toBe(false);
    expect(view?.debts).toHaveLength(2);
    expect(view?.debts.every((debt) => debt.status === "PAID")).toBe(true);
    expect(
      view?.debts.every((debt) => debt.payments.length > 0),
    ).toBe(true);

    console.log(
      [
        "Preuve (c) — reglement du solde d'ouverture (FCT-603) :",
        `  reglement 1 : ${formatFCFA("20000.00")} → statut ${partial.status}`,
        `  reglement 2 : ${formatFCFA("30000.00")} (Orange Money, ref. OM-P2.5-0001) → statut ${settled.status}`,
        `  agregat final : ${formatFCFA(final.aggregate.toString())} · dettes ouvertes : ${formatFCFA(final.openTotal.toString())} · ecart : ${final.gap.toString()}`,
        `  vue du grand livre : ${String(view?.debts.length ?? 0)} dettes, toutes soldees : ${String(view?.isReconciled ?? false)}`,
      ].join("\n"),
    );
  }, 30_000);
});
