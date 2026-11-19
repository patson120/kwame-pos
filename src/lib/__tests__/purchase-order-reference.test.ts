import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  businessDayBounds,
  formatPurchaseOrderReference,
} from "@/lib/purchase-reference";
import {
  createPurchaseOrder,
  listPurchaseOrders,
} from "@/server/purchase/orders";
import { createSupplier } from "@/server/purchase/suppliers";

/**
 * Preuve de la **référence stockée** d'un bon de commande — `FCT-602`.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | ** unicité sous concurrence** : des créations **simultanées** obtiennent des références **distinctes** (la base arbitre, l'application réessaie) |
 * | (b) | **Stabilité** : la référence d'un bon est **gelée** — la création d'un bon ultérieur ne la modifie pas |
 * | (c) | **Reprise après suppression** : un bon supprimé ne bloque pas la création d'un nouveau bon (le rang libre est repris) |
 * | (d) | **Reprise sur conflit** : quand la référence consécutive est **déjà occupée**, la création est **reprise avec le rang suivant** — sans échec ni saut de rang inutile |
 *
 * ## Aucun rang n'est codé en dur
 *
 * Les autres fichiers de recette créent des bons **en parallèle** : le rang
 * d'un bon dépend donc du **contexte**. Les contrôles portent donc sur le
 * **motif** de la référence et sur son **unicité**, jamais sur une valeur
 * chiffrée.
 *
 * ## Fixtures et nettoyage
 *
 * Le fournisseur de recette et le produit commandé n'existent pas dans le
 * seed : ils sont supprimés en fin de fichier, bons de commande et lignes
 * compris.
 */

/** Code-barres du produit commandé (recette). */
const PRODUCT_BARCODE = "9990007773301";

/** Nom du fournisseur de recette. */
const SUPPLIER_NAME = "Fournisseur de recette — référence";

/** Téléphone du fournisseur de recette. */
const SUPPLIER_PHONE = "699000777001";

/** Nombre de bons créés **simultanément** par la preuve (a). */
const CONCURRENT_ORDERS = 8;

/** Identifiant du fournisseur de recette. */
let supplierId = "";

/** Identifiant du produit commandé. */
let productId = "";

/** Auteur des écritures de recette (ADMIN du seed). */
const actor = {
  id: "",
  name: "Administrateur de recette",
};

/**
 * Supprime les bons de commande du fournisseur de recette.
 */
async function clearOrders(): Promise<void> {
  await prisma.purchaseOrderItem.deleteMany({
    where: { purchaseOrder: { supplierId } },
  });

  await prisma.purchaseOrder.deleteMany({ where: { supplierId } });
}

beforeAll(async () => {
  const author = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@kwame.cm" },
    select: { id: true },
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

  const category = await prisma.category.findFirstOrThrow({
    where: { nameFr: "Frais" },
    select: { id: true },
  });

  const product = await prisma.product.create({
    data: {
      name: "Produit de recette — référence",
      barcode: PRODUCT_BARCODE,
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

  productId = product.id;
});

afterAll(async () => {
  await prisma.supplierDebt.deleteMany({ where: { supplierId } });

  await clearOrders();

  await prisma.product.deleteMany({ where: { id: productId } });

  await prisma.supplier.deleteMany({ where: { id: supplierId } });

  await prisma.$disconnect();
});

describe("reference d'un bon de commande — unicite et stabilite — FCT-602", () => {
  it("(a) attribue des references distinctes a des creations simultanees", async () => {
    await clearOrders();

    const results = await Promise.all(
      Array.from({ length: CONCURRENT_ORDERS }, async () =>
        createPurchaseOrder(actor, {
          supplierId,
          lines: [{ productId, quantity: 1, unitCost: "10.00" }],
        }),
      ),
    );

    for (const result of results) {
      expect(result.ok).toBe(true);
    }

    const orders = await prisma.purchaseOrder.findMany({
      where: { supplierId },
      select: { id: true, reference: true },
    });

    expect(orders).toHaveLength(CONCURRENT_ORDERS);

    const references = orders.map((order) => order.reference);

    for (const reference of references) {
      expect(reference).toMatch(/^CMD-\d{8}-\d{3}$/);
    }

    // L'unicite est garantie par la **base** : aucune reference ne peut
    // etre portee par deux bons.
    expect(new Set(references).size).toBe(CONCURRENT_ORDERS);
  }, 30_000);

  it("(b) gele la reference d'un bon cree avant un autre bon", async () => {
    await clearOrders();

    const first = await createPurchaseOrder(actor, {
      supplierId,
      lines: [{ productId, quantity: 1, unitCost: "10.00" }],
    });

    expect(first.ok).toBe(true);

    const firstId = first.targetId ?? "";

    const referenceBefore = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: firstId },
      select: { reference: true },
    });

    const second = await createPurchaseOrder(actor, {
      supplierId,
      lines: [{ productId, quantity: 1, unitCost: "10.00" }],
    });

    expect(second.ok).toBe(true);

    const secondId = second.targetId ?? "";

    const referenceAfter = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: firstId },
      select: { reference: true },
    });

    // La reference du premier bon est **ecrite** : elle ne bouge plus.
    expect(referenceAfter.reference).toBe(referenceBefore.reference);

    // L'affichage reprend exactement la valeur ecrite.
    const listed = await listPurchaseOrders();

    expect(listed.find((order) => order.id === firstId)?.reference).toBe(
      referenceBefore.reference,
    );
    expect(listed.find((order) => order.id === secondId)?.reference).not.toBe(
      referenceBefore.reference,
    );
  }, 30_000);

  it("(c) attribue une reference libre apres la suppression d'un bon", async () => {
    await clearOrders();

    const first = await createPurchaseOrder(actor, {
      supplierId,
      lines: [{ productId, quantity: 1, unitCost: "10.00" }],
    });

    const second = await createPurchaseOrder(actor, {
      supplierId,
      lines: [{ productId, quantity: 1, unitCost: "10.00" }],
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);

    const removedId = first.targetId ?? "";
    const keptId = second.targetId ?? "";

    const kept = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: keptId },
      select: { reference: true },
    });

    // Le premier bon est supprime : son rang est libere, mais le rang du
    // second bon reste occupe.
    await prisma.purchaseOrderItem.deleteMany({
      where: { purchaseOrderId: removedId },
    });

    await prisma.purchaseOrder.delete({ where: { id: removedId } });

    // Le bon suivant est cree : le rang consecutif est deja pris, la creation
    // doit donc **reprendre** avec le rang suivant — sans echouer.
    const next = await createPurchaseOrder(actor, {
      supplierId,
      lines: [{ productId, quantity: 1, unitCost: "10.00" }],
    });

    expect(next.ok).toBe(true);

    const nextReference = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: next.targetId ?? "" },
      select: { reference: true },
    });

    expect(nextReference.reference).toMatch(/^CMD-\d{8}-\d{3}$/);

    // L'unicite reste garantie : la reference du bon conserve n'est pas
    // reattribuee.
    expect(nextReference.reference).not.toBe(kept.reference);
  }, 30_000);

  it("(d) reprend avec le rang suivant quand la reference consecutive est occupee", async () => {
    await clearOrders();

    // Le rang consecutif du jour est **occupe** par un bon cree hors du
    // module : la creation doit donc etre **reprise** avec le rang suivant
    // (l'index unique tranche, l'application retente).
    const now = new Date();
    const day = businessDayBounds(now);

    const existing = await prisma.purchaseOrder.count({
      where: { createdAt: { gte: day.start, lt: day.end } },
    });

    const taken = formatPurchaseOrderReference(day.key, existing + 1);

    await prisma.purchaseOrder.create({
      data: {
        supplierId,
        reference: taken,
        createdAt: now,
        totalAmount: "10.00",
        paidAmount: "0.00",
        isFullyPaid: false,
      },
    });

    const created = await createPurchaseOrder(actor, {
      supplierId,
      lines: [{ productId, quantity: 1, unitCost: "10.00" }],
    });

    // La creation **aboutit** : le conflit ne produit ni erreur brute ni
    // refus applicatif.
    expect(created.ok).toBe(true);
    expect(created.code).toBeNull();

    const reference = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: created.targetId ?? "" },
      select: { reference: true },
    });

    expect(reference.reference).toMatch(/^CMD-\d{8}-\d{3}$/);

    // La reprise ne **saute** aucune valeur : le rang retenu est le suivant
    // du rang consecutif du jour.
    expect(reference.reference).toBe(
      formatPurchaseOrderReference(day.key, existing + 2),
    );
  }, 30_000);
});
