import "dotenv/config";

import { PrismaClient } from "@prisma/client";

/**
 * Vérification du **catalogue de démonstration** — `§14.5` du CDC.
 *
 * ## Pourquoi un script **distinct** de `scripts/verify-db.ts`
 *
 * `scripts/verify-db.ts` vérifie l'état de **production** d'une boutique : les
 * catégories, les comptes, les permissions, la caisse, les réglages — et
 * **aucun produit** (le catalogue est saisi par le gérant). Le catalogue de
 * démonstration, lui, est le **référentiel de la recette** : il est chargé à
 * la demande (`npm run db:seed:demo`) et vérifié par **ce** script.
 *
 * ```bash
 * npm run db:seed:demo        # charge le catalogue
 * npm run db:verify:demo      # le vérifie
 * npm run db:purge-demo       # le purge (retour à l'état de production)
 * ```
 *
 * ## Ce qui est vérifié
 *
 * - les **20 produits**, les **5 catégories** et les **7 lots** du § 14.5 ;
 * - la relation **carton → détail** (`RG-002`, `FCT-503`) : le carton #4
 *   porte la boîte #3, `packSize = 24` ;
 * - l'invariant `Σ (quantités des lots) = currentStock` (`RG-005`) ;
 * - le lot **`LOT-NIDO-001` à J-30** de son ancre — et **encore dans la fenêtre
 *   d'alerte** (`≤ 30 j`), condition pour que l'alerte J-30 soit **visible**
 *   dans l'application (`RG-007`) ;
 * - le lot **`LOT-TOMATE-001` à J+7** : le FEFO vend donc la tomate **en
 *   premier** (`RG-006`) ;
 * - la boîte #3 est **en rupture** (`currentStock = 0`) et ne porte **pas** de
 *   lot propre : ses 24 boîtes sont dans les cartons (`RG-002`) ;
 * - les produits de démonstration sont **sans fournisseur** (`§14.10`).
 */

const prisma = new PrismaClient();

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const failures: string[] = [];
const checks: string[] = [];

/**
 * Enregistre un contrôle réussi.
 *
 * @param label Libellé du contrôle.
 * @param condition Condition vérifiée.
 * @param detail Détail en cas d'échec.
 */
function check(label: string, condition: boolean, detail = ""): void {
  if (condition) {
    checks.push(label);
    return;
  }
  failures.push(detail ? `${label} — ${detail}` : label);
}

/**
 * Compare deux valeurs.
 *
 * @param label Libellé du contrôle.
 * @param actual Valeur observée.
 * @param expected Valeur attendue.
 */
function checkEqual(label: string, actual: unknown, expected: unknown): void {
  check(label, actual === expected, `attendu ${String(expected)}, obtenu ${String(actual)}`);
}

/**
 * Nombre de **jours pleins** restants avant une date.
 *
 * @param date Date cible.
 * @returns L'écart en jours (positif si la date est postérieure).
 */
function daysUntil(date: Date): number {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

  return Math.round((target - start) / DAY_IN_MS);
}

/**
 * Début de la journée **locale** d'une date.
 *
 * @param date Date à borner.
 * @returns Le minuit local de cette date.
 */
function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Nombre de **jours pleins** entre deux dates, à la journée locale près.
 *
 * L'ancre d'un lot est son `createdAt` (le minuit du jour du chargement) :
 * l'écart entre l'ancre et la péremption est donc **exactement** l'offset
 * prévu par le § 14.5, quel que soit l'âge de la base.
 *
 * @param from Ancre (date de référence).
 * @param to Date mesurée.
 * @returns L'écart en jours pleins (positif si `to` est postérieure).
 */
function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_IN_MS);
}

/**
 * Vérifie le catalogue de démonstration.
 */
async function main(): Promise<void> {
  const [products, categories, batches] = await Promise.all([
    prisma.product.count(),
    prisma.category.count(),
    prisma.productBatch.count(),
  ]);

  checkEqual("§14.5 · 20 produits", products, 20);
  checkEqual("§14.3 · 5 catégories", categories, 5);
  checkEqual("§14.5 · 7 lots de départ", batches, 7);

  const carton = await prisma.product.findUniqueOrThrow({
    where: { barcode: "6134001234504" },
  });
  const nido = await prisma.product.findUniqueOrThrow({
    where: { barcode: "6134001234503" },
  });

  checkEqual("§14.5 · carton parent isParentPack", carton.isParentPack, true);
  checkEqual("§14.5 · carton → enfant Lait Nido", carton.childProductId, nido.id);
  checkEqual("§14.5 · packSize = 24", carton.packSize, 24);
  checkEqual("§14.5 · Lait Nido en rupture (stock 0)", nido.currentStock, 0);
  checkEqual(
    "§14.5 · Lait Nido ne porte pas de lot propre",
    await prisma.productBatch.count({ where: { productId: nido.id } }),
    0,
  );

  const productsWithBatches = await prisma.product.findMany({
    where: { batches: { some: {} } },
    include: { batches: true },
  });
  for (const product of productsWithBatches) {
    const sum = product.batches.reduce((total, batch) => total + batch.quantity, 0);
    checkEqual(
      `§14.5 · invariant Σ lots = currentStock (${product.name})`,
      sum,
      product.currentStock,
    );
  }

  const lotNido = await prisma.productBatch.findFirstOrThrow({
    where: { batchNumber: "LOT-NIDO-001" },
  });
  checkEqual("§14.5 · LOT-NIDO-001 sur Carton Nido", lotNido.productId, carton.id);
  checkEqual("§14.5 · LOT-NIDO-001 quantité 12", lotNido.quantity, 12);

  /*
   * `RG-007` : le lot témoin est **à J-30** de son ancre, et il reste
   * **dans la fenêtre d'alerte** (`≤ 30 j`) à la date du jour — condition
   * nécessaire pour que l'alerte J-30 soit **visible** dans l'application.
   */
  const nidoOffset = daysBetween(lotNido.createdAt, lotNido.expirationDate);
  const nidoRemaining = daysUntil(lotNido.expirationDate);
  check(
    "RG-007 · LOT-NIDO-001 à J-30",
    nidoOffset === 30 && nidoRemaining <= 30,
    `offset ${String(nidoOffset)} j (attendu 30), reste ${String(nidoRemaining)} j — recharger le catalogue si la base est datée`,
  );

  const lotTomate = await prisma.productBatch.findFirstOrThrow({
    where: { batchNumber: "LOT-TOMATE-001" },
  });
  checkEqual(
    "RG-006 · lot FEFO le plus proche à J+7",
    daysBetween(lotTomate.createdAt, lotTomate.expirationDate),
    7,
  );

  const demoProducts = await prisma.product.findMany({
    where: { barcode: { startsWith: "61340012345" } },
    select: { id: true, supplierId: true },
  });
  checkEqual(
    "§14.10 · aucun produit de démonstration n'est rattaché à un fournisseur",
    demoProducts.filter((product) => product.supplierId !== null).length,
    0,
  );

  console.log(`Contrôles réussis : ${String(checks.length)}`);
  for (const label of checks) {
    console.log(`  ✓ ${label}`);
  }
  if (failures.length > 0) {
    console.error(`\nContrôles en échec : ${String(failures.length)}`);
    for (const failure of failures) {
      console.error(`  ✗ ${failure}`);
    }
    process.exitCode = 1;
  }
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
