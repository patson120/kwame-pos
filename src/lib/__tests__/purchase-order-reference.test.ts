import "dotenv/config";

import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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
 * ## Le test s'exécute dans un **schéma PostgreSQL isolé**
 *
 * Le rang du jour est alloué par **comptage** (`nombre de bons du jour + 1`,
 * `src/server/purchase/order-reference.ts`) : sur la base de développement, ce
 * comptage est **partagé** avec les autres fichiers de test, qui créent des
 * bons **en parallèle**. La preuve (d), qui vérifie le rang **exact** de la
 * reprise sur conflit, était donc **instable** — un bon créé par un autre
 * fichier entre le comptage et la création suffisait à faire échouer le
 * test.
 *
 * Le test s'exécute donc dans un **schéma dédié**, dont les tables sont
 * créées par les migrations du projet et peuplées par le seed du §14 : le
 * comptage du jour n'y est partagé avec **aucun** autre fichier. Aucun code
 * de production n'est modifié — le client Prisma du schéma isolé **remplace**
 * le client partagé (`@/lib/db`) pour la seule durée de ce fichier.
 *
 * ## Fixtures et nettoyage
 *
 * Le fournisseur de recette et le produit commandé n'existent pas dans le
 * seed : ils sont supprimés en fin de fichier, bons de commande et lignes
 * compris. Les traces d'audit qu'ils produisent restent **dans le schéma
 * isolé** : la base de développement reste dans l'état du seed du §14.
 */

/**
 * Client Prisma du schéma isolé et URL de connexion correspondante.
 *
 * Le client est instancié **avant** l'import des modules : la connexion est
 * paresseuse, le schéma n'existe donc pas encore — il est créé par les
 * migrations, dans `beforeAll`.
 */
const { testDatabaseUrl } = vi.hoisted(() => {
  const base = new URL(
    process.env["DATABASE_URL"] ??
      "postgresql://kwame:kwame_dev_2026@127.0.0.1:5432/kwame?schema=public",
  );

  base.searchParams.set("schema", "purchase_ref_isolated");

  return { testDatabaseUrl: base.toString() };
});

/**
 * Le client du schéma isolé **remplace** le client partagé pour ce fichier.
 *
 * Tous les modules applicatifs importent `{ prisma }` de `@/lib/db` : le
 * remplacement est donc total, sans modification du code de production.
 */
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");

  return {
    prisma: new PrismaClient({ datasourceUrl: testDatabaseUrl }),
  };
});

const { prisma } = await import("@/lib/db");
const { businessDayBounds, formatPurchaseOrderReference } = await import(
  "@/lib/purchase-reference"
);
const { createPurchaseOrder, listPurchaseOrders } = await import(
  "@/server/purchase/orders"
);
const { createSupplier } = await import("@/server/purchase/suppliers");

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
 * Applique les **migrations** au schéma isolé, si elles manquent.
 *
 * Le schéma isolé **persiste** entre les exécutions : les migrations ne sont
 * donc appliquées que lorsqu'elles sont **manquantes** — le moteur de
 * migration est trop lent pour être relancé à chaque exécution.
 */
async function ensureIsolatedSchema(): Promise<void> {
  const migrationsDirectory = resolve(process.cwd(), "prisma/migrations");
  const expected = readdirSync(migrationsDirectory, {
    withFileTypes: true,
  }).filter((entry) => entry.isDirectory()).length;

  let applied = 0;

  try {
    const rows = await prisma.$queryRaw<readonly { readonly count: bigint }[]>(
      Prisma.sql`SELECT count(*)::bigint AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
    );

    applied = Number(rows[0]?.count ?? 0);
  } catch {
    // Le schéma n'existe pas encore : les migrations vont le créer.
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

/**
 * Peuple le schéma isolé avec le **seed** du §14, s'il est vide.
 *
 * La preuve a besoin de l'`ADMIN` du seed (auteur des écritures) et de la
 * catégorie « Frais » (catégorie du produit commandé). Le seed est
 * **idempotent** : le relancer ne duplique aucune ligne — il n'est donc
 * relancé que si le schéma est réellement vide.
 */
function seedIsolatedSchema(): void {
  execFileSync(
    resolve(process.cwd(), "node_modules/.bin/prisma"),
    ["db", "seed"],
    {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: testDatabaseUrl },
      stdio: "ignore",
    },
  );
}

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
  await ensureIsolatedSchema();

  // Le schéma isolé n'est peuplé que s'il est **vide** : le seed du §14 est
  // idempotent, mais le relancer à chaque exécution coûte plusieurs
  // secondes pour rien.
  const seeded = await prisma.user.findUnique({
    where: { email: "admin@kwame.cm" },
    select: { id: true },
  });

  if (seeded === null) {
    seedIsolatedSchema();
  }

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
