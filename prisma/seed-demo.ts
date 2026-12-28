import "dotenv/config";

import { PrismaClient } from "@prisma/client";

import {
  DEMO_BATCHES,
  DEMO_CATEGORIES,
  DEMO_PACK_RELATION,
  DEMO_PRODUCTS,
} from "./data/demo-catalogue";

/**
 * Chargeur du **catalogue de démonstration** — `§14.5` du CDC.
 *
 * ## Pourquoi ce script existe
 *
 * Le **seed d'amorçage** (`prisma/seed.ts`) installe l'état de **production** :
 * il ne crée **aucun produit** — le catalogue de la boutique réelle est saisi
 * par le gérant dans l'application. Les **20 produits** de démonstration sont
 * le **référentiel de la recette** (scénario du reçu de référence, § 14.8) :
 * ils sont donc chargés **à la demande**, par ce script.
 *
 * ```bash
 * npm run db:seed:demo     # charge le catalogue de démonstration
 * npm run db:purge-demo    # le repurge (retour à l'état de production)
 * ```
 *
 * ## Idempotence
 *
 * Le chargement est **idempotent** : les produits sont upsertés **par
 * code-barres**, les lots par (produit, n° de lot), les catégories par nom.
 * Rejouer le script ne crée **aucun** doublon.
 *
 * ## L'ancre des lots
 *
 * Le `createdAt` d'un lot vaut le **minuit du jour du chargement** : l'écart
 * entre l'ancre et la péremption est donc **exactement** l'offset prévu par le
 * § 14.5, indépendamment de l'âge de la base (`RG-007`).
 */

const prisma = new PrismaClient();

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/**
 * Minuit du jour courant — l'ancre des lots.
 *
 * @returns L{minuit du jour.
 */
function atMidnight(): Date {
  const now = new Date();

  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Charge le catalogue de démonstration.
 *
 * @returns Le nombre de produits chargés.
 */
async function main(): Promise<void> {
  const anchor = atMidnight();

  const categoryIds = new Map<string, string>();
  for (const category of DEMO_CATEGORIES) {
    const existing = await prisma.category.findFirst({
      where: { nameFr: category.nameFr },
    });

    const categoryId =
      existing === null
        ? (
            await prisma.category.create({
              data: {
                nameFr: category.nameFr,
                nameEn: category.nameEn,
                color: category.color,
              },
            })
          ).id
        : existing.id;

    categoryIds.set(category.nameFr, categoryId);
  }

  const productIds = new Map<string, string>();
  for (const product of DEMO_PRODUCTS) {
    const categoryId = categoryIds.get(product.categoryFr);

    if (categoryId === undefined) {
      throw new Error(`Catégorie inconnue pour le produit ${product.name}`);
    }

    const data = {
      name: product.name,
      categoryId,
      /*
       * Les produits de démonstration sont **sans fournisseur** : le
       * fournisseur est saisi par le gérant (`FCT-601`).
       */
      supplierId: null,
      unit: product.unit,
      costPrice: product.costPrice,
      sellPrice: product.sellPrice,
      wholesalePrice: product.wholesalePrice,
      wholesaleMinQty: product.wholesaleMinQty,
      currentStock: product.currentStock,
      alertThreshold: product.alertThreshold,
      trackStock: true,
    };

    const existing = await prisma.product.findUnique({
      where: { barcode: product.barcode },
    });

    const productId =
      existing === null
        ? (
            await prisma.product.create({
              data: { ...data, barcode: product.barcode },
            })
          ).id
        : (
            await prisma.product.update({
              where: { id: existing.id },
              data,
            })
          ).id;

    productIds.set(product.barcode, productId);
  }

  for (const batch of DEMO_BATCHES) {
    const productId = productIds.get(batch.productBarcode);

    if (productId === undefined) {
      throw new Error(`Produit introuvable pour le lot ${batch.batchNumber}`);
    }

    const expirationDate = new Date(
      anchor.getTime() + batch.expirationOffsetDays * DAY_IN_MS,
    );

    const existing = await prisma.productBatch.findFirst({
      where: { productId, batchNumber: batch.batchNumber },
    });

    if (existing !== null) {
      await prisma.productBatch.update({
        where: { id: existing.id },
        data: { quantity: batch.quantity, expirationDate, createdAt: anchor },
      });
      continue;
    }

    await prisma.productBatch.create({
      data: {
        productId,
        batchNumber: batch.batchNumber,
        quantity: batch.quantity,
        expirationDate,
        createdAt: anchor,
      },
    });
  }

  const parentId = productIds.get(DEMO_PACK_RELATION.parentBarcode);
  const childId = productIds.get(DEMO_PACK_RELATION.childBarcode);

  if (parentId === undefined || childId === undefined) {
    throw new Error("Relation carton → détail introuvable");
  }

  await prisma.product.update({
    where: { id: parentId },
    data: {
      isParentPack: true,
      childProductId: childId,
      packSize: DEMO_PACK_RELATION.packSize,
    },
  });

  console.log("Catalogue de démonstration chargé");
  console.log(
    `  produits=${String(DEMO_PRODUCTS.length)} categories=${String(DEMO_CATEGORIES.length)} lots=${String(DEMO_BATCHES.length)}`,
  );
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
