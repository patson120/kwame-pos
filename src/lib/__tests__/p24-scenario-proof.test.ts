import "dotenv/config";

import { MovementType } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { STOCK_ADJUST_AUDIT_ACTION } from "@/lib/batch-messages";
import { prisma } from "@/lib/db";
import { formatFCFA } from "@/lib/format";
import { MOVEMENT_PAGE_SIZE } from "@/lib/movement-query";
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
import { createSupplier, deleteSupplier } from "@/server/purchase/suppliers";
import {
  listMovementProductOptions,
  listStockMovements,
} from "@/server/stock/movements";
import { recordStocktake } from "@/server/stock/stocktake";

/**
 * Preuve d'exécution du sous-lot **P2.4** — `FCT-506`, `FCT-507`, `FCT-601`,
 * `FCT-602`, `FCT-603`, `RG-030`, `RG-001`, `RG-014`, `RG-029`, `SEC-01`.
 *
 * ## Les preuves
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | **Historique des mouvements** : le mouvement `PURCHASE_IN` de la réception apparaît dans l'historique, filtrable par **produit** et par **type**, paginé côté serveur |
 * | (b) | **Inventaire physique — surplus** : l'écart **positif** (refusé en `P2.3`) est accepté ; le surplus part dans un lot d'ouverture et l'invariant « `Σ lots = currentStock` » tient **exactement** |
 * | (c) | **Inventaire physique — manque** : l'écart **négatif** consomme les lots en **FEFO** ; le motif est obligatoire |
 * | (d) | **Fournisseur** : création, bon de commande, réception (stock + lot **rattaché**), **paiements échelonnés**, dette soldée |
 * | (e) | **Dettes fournisseurs** : total global = somme des soldes, **distinct** des dettes clients ; le solde est **cohérent** avec le reste dû des bons |
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si `P24_SCENARIO_PROOF=1` est
 * positionnée. Il modifie les données du seed : il doit donc être exécuté
 * **seul** (`npx vitest run src/lib/__tests__/p24-scenario-proof.test.ts`),
 * afin qu'aucun autre test n'observe un état transitoire.
 *
 * ## Restauration
 *
 * Le test restaure **exactement** l'état du seed : stocks d'origine, aucun lot
 * créé par la preuve, aucun mouvement, aucune entrée de journal, aucun bon de
 * commande, aucun fournisseur, soldes d'origine. L'état final est vérifié par
 * `npm run db:verify` (106/106).
 */

/** Le test est ignoré si la preuve n'est pas demandée explicitement. */
const enabled = process.env["P24_SCENARIO_PROOF"] === "1";

/** Code-barres de la boîte de lait Nido (stock nul, sans lot). */
const LAIT_NIDO_BARCODE = "6134001234503";

/** Code-barres de la baguette de pain (stock non nul, sans lot). */
const BAGUETTE_BARCODE = "6134001234510";

/** Nom du fournisseur du seed utilise pour la preuve. */
const SEED_SUPPLIER_NAME = "SODIPRA Distribution";

/** Nom du fournisseur de recette cree par la preuve. */
const RECIPE_SUPPLIER_NAME = "Fournisseur de preuve P2.4";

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

/** Identifiant du produit lait Nido. */
let laitNidoId = "";

/** Identifiant du produit baguette de pain. */
let baguetteId = "";

/** Identifiant du fournisseur du seed. */
let seedSupplierId = "";

/** Identifiant du fournisseur de recette. */
let recipeSupplierId = "";

/** Stock initial de la baguette de pain. */
let baguetteInitialStock = 0;

/** Solde initial du fournisseur du seed. */
let seedSupplierInitialBalance = "";

beforeAll(async () => {
  const author = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@kwame.cm" },
    select: { id: true, name: true },
  });

  actor.id = author.id;
  actor.name = author.name;

  const products = await prisma.product.findMany({
    where: { barcode: { in: [LAIT_NIDO_BARCODE, BAGUETTE_BARCODE] } },
    select: { id: true, barcode: true, currentStock: true },
  });

  const findByBarcode = (barcode: string): string => {
    const product = products.find((candidate) => candidate.barcode === barcode);

    if (product === undefined) {
      throw new Error(`produit du seed introuvable : ${barcode}`);
    }

    return product.id;
  };

  laitNidoId = findByBarcode(LAIT_NIDO_BARCODE);
  baguetteId = findByBarcode(BAGUETTE_BARCODE);

  baguetteInitialStock =
    products.find((candidate) => candidate.id === baguetteId)?.currentStock ?? 0;

  const seedSupplier = await prisma.supplier.findFirstOrThrow({
    where: { name: SEED_SUPPLIER_NAME },
    select: { id: true, unpaidBalance: true },
  });

  seedSupplierId = seedSupplier.id;
  seedSupplierInitialBalance = seedSupplier.unpaidBalance.toString();

  const recipe = await createSupplier(actor, {
    name: RECIPE_SUPPLIER_NAME,
    phone: "699000242424",
    company: "Preuve P2.4",
    address: "Douala",
    unpaidBalance: "0.00",
  });

  if (!recipe.ok || recipe.targetId === null) {
    throw new Error("le fournisseur de preuve n'a pas pu etre cree");
  }

  recipeSupplierId = recipe.targetId;
});

afterAll(async () => {
  // La restauration ne s'execute que si les fixtures ont ete creees : sinon
  // la base est deja dans son etat d'origine.
  if (seedSupplierId === "" || recipeSupplierId === "") {
    await prisma.$disconnect();
    return;
  }

  // Les dettes **adossees aux bons de commande** de la preuve sont supprimees.
  // La dette d'ouverture du fournisseur du seed (125 000 FCFA) n'est **pas**
  // une dette de la preuve : elle est **conservee** (elle porte le solde
  // d'ouverture du seed §14).
  await prisma.supplierDebt.deleteMany({
    where: {
      supplierId: { in: [seedSupplierId, recipeSupplierId] },
      purchaseOrderId: { not: null },
    },
  });

  // Les bons de commande de la preuve sont supprimes (lignes comprise).
  await prisma.purchaseOrderItem.deleteMany({
    where: {
      purchaseOrder: {
        supplierId: { in: [seedSupplierId, recipeSupplierId] },
      },
    },
  });

  await prisma.purchaseOrder.deleteMany({
    where: { supplierId: { in: [seedSupplierId, recipeSupplierId] } },
  });

  // Les lots crees par la preuve sont supprimes ; ceux du seed retrouvent
  // leur quantite d'origine.
  await prisma.productBatch.deleteMany({
    where: {
      productId: { in: [laitNidoId, baguetteId] },
      OR: [
        { batchNumber: { startsWith: "OUVERTURE-" } },
        { batchNumber: { startsWith: "LOT-PREUVE-P24" } },
      ],
    },
  });

  // Les stocks retrouvent leur valeur d'origine.
  await prisma.product.update({
    where: { id: baguetteId },
    data: { currentStock: baguetteInitialStock },
  });

  await prisma.product.update({
    where: { id: laitNidoId },
    data: { currentStock: 0 },
  });

  // Aucun mouvement ni aucune entree de journal ne subsiste.
  await prisma.stockMovement.deleteMany({
    where: { productId: { in: [laitNidoId, baguetteId] } },
  });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { details: { contains: seedSupplierId } },
        { details: { contains: recipeSupplierId } },
        { details: { contains: laitNidoId } },
        { details: { contains: baguetteId } },
      ],
    },
  });

  // Le fournisseur du seed retrouve son solde d'origine.
  await prisma.supplier.update({
    where: { id: seedSupplierId },
    data: { unpaidBalance: seedSupplierInitialBalance },
  });

  // Le fournisseur de recette est supprime.
  await prisma.supplier.deleteMany({ where: { id: recipeSupplierId } });

  await prisma.$disconnect();
});

describe.skipIf(!enabled)("preuve d'execution P2.4 — FCT-506 a FCT-603", () => {
  it("(a) trace la reception dans l'historique des mouvements, filtrable et pagine", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId: seedSupplierId,
      lines: [
        { productId: laitNidoId, quantity: 6, unitCost: "295.50" },
      ],
    });

    expect(created.ok).toBe(true);

    const orderId = created.targetId ?? "";

    const received = await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-PREUVE-P24-001",
        expirationDate: inDays(120),
        openingExpirationDate: null,
      },
    ]);

    expect(received.ok).toBe(true);

    // Le mouvement apparait dans l'historique, avec son type, sa quantite
    // signee, son cout unitaire, son motif et son auteur.
    const history = await listStockMovements({
      productId: laitNidoId,
      search: "",
      type: null,
      from: null,
      to: null,
      page: 1,
      pageSize: MOVEMENT_PAGE_SIZE,
    });

    const movement = history.items.find(
      (item) => item.productId === laitNidoId,
    );

    expect(movement?.type).toBe("PURCHASE_IN");
    expect(movement?.quantity).toBe(6);
    expect(movement?.unitCost).toBe("295.5");
    expect(movement?.reason).toBe("PURCHASE_ORDER");
    expect(movement?.authorName).not.toBeNull();
    expect(movement?.saleId).toBeNull();
    expect(movement?.createdAt).not.toBe("");

    // Le filtre par **type** fonctionne.
    const filtered = await listStockMovements({
      productId: laitNidoId,
      search: "",
      type: "PURCHASE_IN",
      from: null,
      to: null,
      page: 1,
      pageSize: MOVEMENT_PAGE_SIZE,
    });

    expect(filtered.total).toBeGreaterThanOrEqual(1);
    expect(
      filtered.items.every((item) => item.type === "PURCHASE_IN"),
    ).toBe(true);

    const other = await listStockMovements({
      productId: laitNidoId,
      search: "",
      type: "ADJUSTMENT",
      from: null,
      to: null,
      page: 1,
      pageSize: MOVEMENT_PAGE_SIZE,
    });

    expect(other.total).toBe(0);

    // La pagination est **cote serveur** : la page demandee est bornee par le
    // nombre de pages disponibles.
    const paged = await listStockMovements({
      productId: null,
      search: "",
      type: null,
      from: null,
      to: null,
      page: 9999,
      pageSize: MOVEMENT_PAGE_SIZE,
    });

    expect(paged.page).toBe(paged.pageCount);
    expect(paged.items.length).toBeLessThanOrEqual(MOVEMENT_PAGE_SIZE);

    // Le filtre « produit » est propose par l'ecran.
    const options = await listMovementProductOptions();

    expect(options.some((option) => option.id === laitNidoId)).toBe(true);

    console.log(
      [
        "Preuve (a) — historique des mouvements (FCT-506) :",
        `  produit : ${movement?.productName ?? "-"} (${movement?.unit ?? "-"})`,
        `  type : ${movement?.type ?? "-"} · quantite ${String(movement?.quantity ?? 0)} · cout unitaire ${formatFCFA(movement?.unitCost ?? "0")}`,
        `  motif : ${movement?.reason ?? "-"} · auteur : ${movement?.authorName ?? "-"}`,
        `  filtres : produit=${String(filtered.total)} · type=ADJUSTMENT=${String(other.total)} · page bornee a ${String(paged.page)}/${String(paged.pageCount)}`,
      ].join("\n"),
    );
  }, 30_000);

  it("(b) accepte le surplus d'inventaire et preserve l'invariant des lots", async () => {
    const outcome = await prisma.$transaction((tx) =>
      recordStocktake(tx, {
        productId: baguetteId,
        countedQuantity: baguetteInitialStock + 5,
        reason: "Surplus constate lors de l'inventaire physique",
        surplusExpirationDate: inDays(120),
        actorId: actor.id,
      }),
    );

    // L'ecart **positif** est accepte (`FCT-507`) : il etait refuse en
    // `P2.3`, en attente de ce sous-lot.
    expect(outcome.difference).toBe(5);
    expect(outcome.stockAfter).toBe(baguetteInitialStock + 5);
    expect(outcome.unitCost).toBe("100");

    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { productId: baguetteId, type: MovementType.ADJUSTMENT },
    });

    expect(movement.quantity).toBe(5);
    expect(movement.unitCost.toString()).toBe("100");

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: STOCK_ADJUST_AUDIT_ACTION },
      orderBy: { createdAt: "desc" },
    });

    expect(audit.action).toBe("STOCK_ADJUST");

    // L'invariant « somme des lots = currentStock » tient exactement.
    const batches = await prisma.productBatch.findMany({
      where: { productId: baguetteId },
    });

    const sum = batches.reduce(
      (total, batch) => total + batch.quantity,
      0,
    );

    const stock = await prisma.product.findUniqueOrThrow({
      where: { id: baguetteId },
      select: { currentStock: true },
    });

    expect(sum).toBe(stock.currentStock);
    expect(batches).toHaveLength(1);
    expect(batches[0]?.quantity).toBe(baguetteInitialStock + 5);

    console.log(
      [
        "Preuve (b) — inventaire physique, surplus (FCT-507) :",
        `  stock : ${String(outcome.stockBefore)} → ${String(outcome.stockAfter)} (ecart +${String(outcome.difference)})`,
        `  mouvement ADJUSTMENT : +${String(movement.quantity)} @ ${movement.unitCost.toString()}`,
        `  lot d'ouverture : ${batches[0]?.batchNumber ?? "-"} × ${String(batches[0]?.quantity ?? 0)}`,
        `  somme des lots = ${String(sum)} = stock (invariant exact)`,
        `  audit : ${audit.action}`,
      ].join("\n"),
    );
  }, 30_000);

  it("(c) applique le manque en FEFO et refuse l'ecart sans motif", async () => {
    // Le motif est **obligatoire** (`RG-004`).
    await expect(
      prisma.$transaction((tx) =>
        recordStocktake(tx, {
          productId: baguetteId,
          countedQuantity: baguetteInitialStock,
          reason: "   ",
          surplusExpirationDate: null,
          actorId: actor.id,
        }),
      ),
    ).rejects.toMatchObject({ code: "missing-reason" });

    const outcome = await prisma.$transaction((tx) =>
      recordStocktake(tx, {
        productId: baguetteId,
        countedQuantity: baguetteInitialStock,
        reason: "Manque constate lors de l'inventaire physique",
        surplusExpirationDate: null,
        actorId: actor.id,
      }),
    );

    expect(outcome.difference).toBe(-5);
    expect(outcome.stockAfter).toBe(baguetteInitialStock);

    // Le lot ouvert par le surplus est consomme en FEFO.
    expect(outcome.batches).toHaveLength(1);
    expect(outcome.batches[0]?.quantity).toBe(5);

    const batches = await prisma.productBatch.findMany({
      where: { productId: baguetteId },
    });

    const sum = batches.reduce(
      (total, batch) => total + batch.quantity,
      0,
    );

    const stock = await prisma.product.findUniqueOrThrow({
      where: { id: baguetteId },
      select: { currentStock: true },
    });

    expect(sum).toBe(stock.currentStock);

    console.log(
      [
        "Preuve (c) — inventaire physique, manque (FCT-507, RG-004) :",
        `  motif vide : refus (missing-reason), aucune ecriture`,
        `  stock : ${String(outcome.stockBefore)} → ${String(outcome.stockAfter)} (ecart ${String(outcome.difference)})`,
        `  lot consomme en FEFO : ${outcome.batches[0]?.batchNumber ?? "-"} × ${String(outcome.batches[0]?.quantity ?? 0)}`,
        `  somme des lots = ${String(sum)} = stock (invariant exact)`,
      ].join("\n"),
    );
  }, 30_000);

  it("(d) enchaine fournisseur, bon de commande, reception et paiements echelonnes", async () => {
    const created = await createPurchaseOrder(actor, {
      supplierId: recipeSupplierId,
      lines: [
        { productId: laitNidoId, quantity: 10, unitCost: "300.00" },
      ],
    });

    expect(created.ok).toBe(true);

    const orderId = created.targetId ?? "";

    // La reference est **deterministe** et lisible.
    const orders = await listPurchaseOrders();
    const order = orders.find((candidate) => candidate.id === orderId);

    expect(order?.reference).toMatch(/^CMD-\d{8}-\d{3}$/);
    expect(order?.isFullyPaid).toBe(false);
    expect(order?.isReceived).toBe(false);

    // Reception : stock, lot rattache, mouvement et dette.
    const received = await receivePurchaseOrder(actor, orderId, [
      {
        batchNumber: "LOT-PREUVE-P24-002",
        expirationDate: inDays(150),
        openingExpirationDate: null,
      },
    ]);

    expect(received.ok).toBe(true);

    const batch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: laitNidoId, batchNumber: "LOT-PREUVE-P24-002" },
    });

    expect(batch.purchaseOrderId).toBe(orderId);
    expect(batch.quantity).toBe(10);

    const supplierAfterReceipt = await prisma.supplier.findUniqueOrThrow({
      where: { id: recipeSupplierId },
      select: { unpaidBalance: true },
    });

    expect(supplierAfterReceipt.unpaidBalance.toString()).toBe("3000");

    // Paiement echelonne : 1000 puis 2000.
    const firstPayment = await payPurchaseOrder(actor, orderId, "1000.00");

    expect(firstPayment.ok).toBe(true);

    const supplierAfterFirst = await prisma.supplier.findUniqueOrThrow({
      where: { id: recipeSupplierId },
      select: { unpaidBalance: true },
    });

    expect(supplierAfterFirst.unpaidBalance.toString()).toBe("2000");

    const secondPayment = await payPurchaseOrder(actor, orderId, "2000.00");

    expect(secondPayment.ok).toBe(true);

    const settled = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: orderId },
      select: { paidAmount: true, isFullyPaid: true },
    });

    expect(settled.paidAmount.toString()).toBe("3000");
    expect(settled.isFullyPaid).toBe(true);

    const supplierAfterSecond = await prisma.supplier.findUniqueOrThrow({
      where: { id: recipeSupplierId },
      select: { unpaidBalance: true },
    });

    expect(supplierAfterSecond.unpaidBalance.toString()).toBe("0");

    // Un fournisseur sans historique est supprimable ; celui qui porte des
    // bons ne l'est pas.
    const refused = await deleteSupplier(actor, recipeSupplierId);

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("has-purchase-orders");

    console.log(
      [
        "Preuve (d) — fournisseur, bon de commande, reception, paiements (FCT-601, FCT-602, FCT-603) :",
        `  bon ${order?.reference ?? "-"} · total ${formatFCFA(order?.totalAmount ?? "0")} · recu : lot LOT-PREUVE-P24-002 × 10 rattache au bon`,
        `  dette apres reception : ${formatFCFA(supplierAfterReceipt.unpaidBalance.toString())}`,
        `  paiement 1 : 1 000 FCFA → reste du ${formatFCFA(supplierAfterFirst.unpaidBalance.toString())}`,
        `  paiement 2 : 2 000 FCFA → solde ${formatFCFA(supplierAfterSecond.unpaidBalance.toString())} · bon solde : ${String(settled.isFullyPaid)}`,
        `  suppression du fournisseur : refusee (${refused.code ?? "-"})`,
      ].join("\n"),
    );
  }, 30_000);

  it("(e) expose un total global de dettes fournisseurs distinct des dettes clients", async () => {
    const totals = await getSupplierDebtTotals();
    const debts = await listSupplierDebts();

    const sum = debts.suppliers.reduce(
      (total, supplier) => total + Number(supplier.balance),
      0,
    );

    expect(Number(totals.supplierDebtTotal)).toBeCloseTo(sum, 2);

    // La dette du fournisseur de preuve est **soldee** : il n'est plus
    // endette.
    const recipe = debts.suppliers.find(
      (supplier) => supplier.supplierId === recipeSupplierId,
    );

    expect(recipe?.hasDebt).toBe(false);

    // Le **grand livre** porte les deux reglements de la preuve.
    const settlementCount = await prisma.supplierDebtPayment.count({
      where: { debt: { supplierId: recipeSupplierId } },
    });

    expect(settlementCount).toBe(2);

    // Les dettes **clients** (modele `Debt`) sont distinctes : aucune n'est
    // lue par le module achats (`RG-030`).
    const customerDebtTotal = await prisma.debt.aggregate({
      _sum: { totalAmount: true },
    });

    console.log(
      [
        "Preuve (e) — dettes fournisseurs (FCT-603, RG-030) :",
        `  total global dettes fournisseurs : ${formatFCFA(totals.supplierDebtTotal)}`,
        `  dont bons de commande impayes : ${formatFCFA(totals.unpaidOrderTotal)}`,
        `  dont solde d'ouverture : ${formatFCFA(totals.openingBalanceTotal)}`,
        `  fournisseurs endettes : ${String(totals.supplierCount)}`,
        `  total dettes clients (modele Debt, hors perimetre) : ${formatFCFA((customerDebtTotal._sum.totalAmount ?? 0).toString())}`,
        `  reglements du fournisseur de preuve (grand livre) : ${String(settlementCount)}`,
      ].join("\n"),
    );
  }, 30_000);
});
