import {
  buildCsvDocument,
  buildCsvFileName,
  CSV_CURRENCY,
  formatCsvAmount,
  type CsvFile,
} from "@/lib/audit-csv";
import type {
  PurchaseOrderListItem,
  SupplierDebtsResult,
} from "@/lib/purchase-types";

import { listPurchaseOrders } from "./orders";
import { listSupplierDebts } from "./debts";

/**
 * **Achats** — export **CSV** des bons de commande et des dettes
 * fournisseurs — `FCT-604`, `FCT-602`, `FCT-603`, `RG-030`, décisions `D4` et
 * `D5` de l'architecte.
 *
 * ## L'export est **en lecture seule** (`D5`)
 *
 * Il n'écrit **rien** : ni ligne, ni entrée de journal, ni log. L'export est
 * donc produit **sans** trace d'audit.
 *
 * ## Les dettes fournisseurs sont **distinctes** des dettes clients (`RG-030`)
 *
 * Ce module ne lit que les modèles `Supplier`, `PurchaseOrder`,
 * `SupplierDebt` et `SupplierDebtPayment` : **aucune** donnée du modèle
 * `Debt` — qui porte les dettes **clients** — n'y figure. La séparation est
 * donc structurelle, et pas seulement visuelle.
 *
 * ## Les en-têtes sont **stables** et **techniques**
 *
 * Comme le catalogue produit (`FCT-509`), les en-têtes sont des
 * **identifiants techniques** dans un **ordre fixe**, et les statuts sont des
 * **identifiants stables** (`PENDING`, `PARTIAL`, `PAID`…). Leur libellé
 * humain est **dérivé à la lecture** par l'interface.
 */

/** Slug du rapport « bons de commande » (`D4`). */
const PURCHASE_ORDER_CSV_SLUG = "bons-commande";

/** Slug du rapport « dettes fournisseurs » (`D4`). */
const SUPPLIER_DEBT_CSV_SLUG = "dettes-fournisseurs";

/**
 * En-têtes du fichier des **bons de commande** — **fixes** et **ordonnés**.
 *
 * Le fichier porte **une ligne par ligne de bon** : les montants du bon
 * (total, payé, reste dû) y sont répétés, ce qui permet de filtrer le bon
 * dans un tableur sans avoir à le reconstituer.
 */
export const PURCHASE_ORDER_CSV_HEADERS: readonly string[] = [
  "reference",
  "fournisseur",
  "date",
  "produit",
  "quantite",
  "cout-unitaire",
  "montant-ligne",
  "total-bon",
  "montant-paye",
  "reste-du",
  "statut",
  "devise",
];

/**
 * En-têtes du fichier des **dettes fournisseurs** — **fixes** et **ordonnés**.
 */
export const SUPPLIER_DEBT_CSV_HEADERS: readonly string[] = [
  "fournisseur",
  "telephone",
  "societe",
  "reference-bon",
  "libelle",
  "type",
  "montant-total",
  "montant-paye",
  "reste-du",
  "statut",
  "devise",
];

/**
 * Statut d'un bon de commande dans le fichier CSV — **identifiant stable**.
 *
 * | Valeur | Signification |
 * | :--- | :--- |
 * | `PAID` | le bon est **entièrement payé** |
 * | `UNPAID` | le bon est impayé et **reçu** (une dette existe) |
 * | `PENDING_RECEIPT` | le bon n'est **pas encore reçu** (aucune dette) |
 */
export type PurchaseOrderStatus = "PAID" | "UNPAID" | "PENDING_RECEIPT";

/**
 * Détermine le **statut** d'un bon de commande.
 *
 * @param order Bon de commande.
 * @returns Le statut stable du bon.
 */
function toPurchaseOrderStatus(order: PurchaseOrderListItem): PurchaseOrderStatus {
  if (order.isFullyPaid) {
    return "PAID";
  }

  return order.isReceived ? "UNPAID" : "PENDING_RECEIPT";
}

/**
 * Convertit les bons de commande en **lignes CSV**, dans l'ordre des
 * en-têtes.
 *
 * @param orders Bons de commande exportés.
 * @returns Les lignes CSV (une par ligne de bon).
 */
export function toPurchaseOrderCsvRows(
  orders: readonly PurchaseOrderListItem[],
): readonly (readonly string[])[] {
  return orders.flatMap((order) => {
    const status = toPurchaseOrderStatus(order);

    return order.lines.map((line) => [
      order.reference,
      order.supplierName,
      order.createdAt,
      line.productName,
      String(line.quantity),
      formatCsvAmount(line.unitCost),
      formatCsvAmount(line.lineTotal),
      formatCsvAmount(order.totalAmount),
      formatCsvAmount(order.paidAmount),
      formatCsvAmount(order.remainingAmount),
      status,
      CSV_CURRENCY,
    ]);
  });
}

/**
 * Convertit les dettes fournisseurs en **lignes CSV**, dans l'ordre des
 * en-têtes.
 *
 * @param debts Dettes fournisseurs lues dans le grand livre.
 * @returns Les lignes CSV (une par dette).
 */
export function toSupplierDebtCsvRows(
  debts: SupplierDebtsResult,
): readonly (readonly string[])[] {
  return debts.suppliers.flatMap((supplier) =>
    supplier.debts.map((debt) => [
      supplier.supplierName,
      supplier.phone,
      supplier.company ?? "",
      debt.purchaseOrderReference ?? "",
      debt.label,
      debt.isOpening ? "OPENING" : "PURCHASE_ORDER",
      formatCsvAmount(debt.totalAmount),
      formatCsvAmount(debt.paidAmount),
      formatCsvAmount(debt.remainingAmount),
      debt.status,
      CSV_CURRENCY,
    ]),
  );
}

/**
 * Construit le **fichier CSV** des bons de commande.
 *
 * @param rows Lignes CSV des bons de commande.
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export function buildPurchaseOrderCsv(
  rows: readonly (readonly string[])[],
  civilDate: string,
): CsvFile {
  return {
    filename: buildCsvFileName(PURCHASE_ORDER_CSV_SLUG, civilDate),
    content: buildCsvDocument(PURCHASE_ORDER_CSV_HEADERS, rows),
  };
}

/**
 * Construit le **fichier CSV** des dettes fournisseurs.
 *
 * @param rows Lignes CSV des dettes fournisseurs.
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export function buildSupplierDebtCsv(
  rows: readonly (readonly string[])[],
  civilDate: string,
): CsvFile {
  return {
    filename: buildCsvFileName(SUPPLIER_DEBT_CSV_SLUG, civilDate),
    content: buildCsvDocument(SUPPLIER_DEBT_CSV_HEADERS, rows),
  };
}

/**
 * Lit les **bons de commande** et produit leur fichier CSV.
 *
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export async function exportPurchaseOrdersCsv(civilDate: string): Promise<CsvFile> {
  const orders = await listPurchaseOrders();

  return buildPurchaseOrderCsv(toPurchaseOrderCsvRows(orders), civilDate);
}

/**
 * Lit les **dettes fournisseurs** et produit leur fichier CSV.
 *
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export async function exportSupplierDebtsCsv(civilDate: string): Promise<CsvFile> {
  const debts = await listSupplierDebts();

  return buildSupplierDebtCsv(toSupplierDebtCsvRows(debts), civilDate);
}
