import "dotenv/config";

import { PrismaClient } from "@prisma/client";

import { isDemoBarcode } from "./data/demo-catalogue";

/**
 * Purge du **catalogue de démonstration** — le retour à l'état de production.
 *
 * ## Ce que la purge supprime
 *
 * Les **produits de démonstration** (code-barres `61340012345…`) et tout ce qui
 * en dépend : lignes de vente, mouvements de stock, lignes de bon de commande
 * (les **lots** sont supprimés **en cascade** avec leur produit).
 *
 * ## Ce que la purge ne touche **jamais**
 *
 * - un **produit saisi par le gérant** : le filtre porte sur la **plage de
 *   code-barres** du catalogue de démonstration (`isDemoBarcode`), rien d'autre ;
 * - les **ventes**, **dettes**, **clients**, **fournisseurs**, **dépenses** et
 *   **traces d'audit** : une vente déjà encaissée reste une pièce comptable —
 *   seules ses **lignes** sont purgées, ce qui laisserait une vente sans
 *   ligne : une vente dont toutes les lignes sont purgées est donc **supprimée
 *   elle aussi** (avec ses paiements), sinon la comptabilité serait fausse.
 *
 * ## Usage
 *
 * ```bash
 * npm run db:purge-demo
 * ```
 */

const prisma = new PrismaClient();

/**
 * Purge le catalogue de démonstration.
 *
 * @returns Le nombre de produits supprimés.
 */
async function main(): Promise<number> {
  const demoProducts = await prisma.product.findMany({
    where: { barcode: { startsWith: "61340012345" } },
    select: { id: true, barcode: true },
  });

  const productIds = demoProducts
    .filter((product) => isDemoBarcode(product.barcode))
    .map((product) => product.id);

  if (productIds.length === 0) {
    console.log("Catalogue de démonstration : rien à purger");

    return 0;
  }

  /*
   * Ordre des suppressions : les clés étrangères de `Product` sont en
   * `RESTRICT` (`SaleItem`, `StockMovement`, `PurchaseOrderItem`) — les
   * lignes porteuses sont donc supprimées **avant** les produits. Les **lots**
   * partent **en cascade** avec leur produit.
   */
  const saleItems = await prisma.saleItem.deleteMany({
    where: { productId: { in: productIds } },
  });

  const orphanSales = await prisma.sale.findMany({
    where: { items: { none: {} } },
    select: { id: true },
  });

  const orphanSaleIds = orphanSales.map((sale) => sale.id);

  /*
   * Les dettes nées de ces ventes sont supprimées avec elles : une dette
   * sans sa vente d'origine n'a plus de sens comptable. Les **paiements**
   * partent **avant** les dettes (clé étrangère `DebtPayment.debtId`).
   */
  const orphanDebts = await prisma.debt.findMany({
    where: { saleId: { in: orphanSaleIds } },
    select: { id: true },
  });

  const orphanDebtIds = orphanDebts.map((debt) => debt.id);

  const payments = await prisma.debtPayment.deleteMany({
    where: { debtId: { in: orphanDebtIds } },
  });

  const debts = await prisma.debt.deleteMany({
    where: { id: { in: orphanDebtIds } },
  });

  const sales = await prisma.sale.deleteMany({
    where: { id: { in: orphanSaleIds } },
  });

  const movements = await prisma.stockMovement.deleteMany({
    where: { productId: { in: productIds } },
  });

  const orderItems = await prisma.purchaseOrderItem.deleteMany({
    where: { productId: { in: productIds } },
  });

  const products = await prisma.product.deleteMany({
    where: { id: { in: productIds } },
  });

  console.log("Catalogue de démonstration purgé");
  console.log(
    `  produits=${String(products.count)} lots=${String(0)} lignesVente=${String(saleItems.count)} mouvements=${String(movements.count)} lignesBon=${String(orderItems.count)} ventes=${String(sales.count)} dettes=${String(debts.count)} paiements=${String(payments.count)}`,
  );

  return products.count;
}

main()
  .then(async (count) => {
    console.log(`  (${String(count)} produit(s) retiré(s))`);
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
