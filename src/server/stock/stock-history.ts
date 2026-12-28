import { Prisma } from "@prisma/client";

import {
  buildCsvDocument,
  buildCsvFileName,
  CSV_CURRENCY,
  formatCsvAmount,
  type CsvFile,
} from "@/lib/audit-csv";
import { prisma } from "@/lib/db";
import {
  toMovementTypeKey,
  type MovementTypeKey,
} from "@/lib/movement-types";

import { daysUntil } from "./fefo";
import { suggestExpiryDiscount } from "./expiry";
import {
  buildStockMovementWhere,
  type StockMovementFilter,
} from "./movements";

/**
 * **Historique de stock** — export **CSV** des mouvements, des lots et des
 * alertes de péremption — `FCT-510`, `FCT-506`, `RG-005`, `RG-006`, `RG-007`,
 * décisions `D4` et `D5` de l'architecte.
 *
 * ## L'export est **en lecture seule** (`D5`)
 *
 * Il n'écrit **rien** : ni ligne, ni entrée de journal, ni log. L'export est
 * donc produit **sans** trace d'audit.
 *
 * ## Le fichier est produit **côté serveur** (`D6`)
 *
 * L'historique complet ne transite jamais par une page : la Server Action
 * renvoie le contenu du fichier, et le client ne fait que le télécharger.
 *
 * ## Les en-têtes sont **stables** et **techniques**
 *
 * Comme le catalogue produit (`FCT-509`), les en-têtes sont des
 * **identifiants techniques** dans un **ordre fixe** : le fichier se lit dans
 * n'importe quel tableur, se compare d'un export à l'autre, et reste
 * exploitable par un script. Les **valeurs** des statuts et des types sont,
 * de même, des **identifiants stables** (`PURCHASE_IN`, `PAID`, `PENDING`…) :
 * leur libellé humain est **dérivé à la lecture** par l'interface.
 *
 * ## Les montants sont **formatés**, jamais flottants (`RG-014`)
 *
 * Les montants sont des `Decimal` : ils passent par `formatCsvAmount()` (FCFA
 * sans décimales, séparateur de milliers insécable) et la devise occupe une
 * **colonne séparée**.
 */

/** Slug du rapport « mouvements de stock » (`D4`). */
const STOCK_MOVEMENT_CSV_SLUG = "mouvements-stock";

/** Slug du rapport « lots de stock » (`D4`). */
const STOCK_BATCH_CSV_SLUG = "lots-stock";

/** Slug du rapport « alertes de péremption » (`D4`). */
const EXPIRY_ALERT_CSV_SLUG = "alertes-peremption";

/**
 * En-têtes du fichier des **mouvements de stock** — **fixes** et **ordonnés**.
 */
export const STOCK_MOVEMENT_CSV_HEADERS: readonly string[] = [
  "date",
  "produit",
  "code-barres",
  "type",
  "quantite",
  "unite",
  "cout-unitaire",
  "montant",
  "devise",
  "motif",
  "auteur",
  "ticket",
];

/**
 * En-têtes du fichier des **lots** — **fixes** et **ordonnés**.
 */
export const STOCK_BATCH_CSV_HEADERS: readonly string[] = [
  "produit",
  "unite",
  "numero-lot",
  "quantite",
  "peremption",
  "jours-restants",
  "statut",
  "remise-conseillee",
  "prix-conseille",
  "devise",
];

/**
 * En-têtes du fichier des **alertes de péremption** — **fixes** et **ordonnés**.
 */
export const EXPIRY_ALERT_CSV_HEADERS: readonly string[] = [
  "produit",
  "unite",
  "numero-lot",
  "quantite",
  "peremption",
  "jours-restants",
  "statut",
  "remise-conseillee",
  "prix-conseille",
  "prix-vente",
  "prix-achat",
  "devise",
];

/**
 * Statut d'un lot dans le fichier des lots — **identifiant stable**.
 *
 * | Valeur | Signification |
 * | :--- | :--- |
 * | `EXPIRED` | le lot est **périmé** |
 * | `EXPIRING` | le lot périme dans les 30 jours (`RG-007`) |
 * | `OK` | le lot est hors de la fenêtre d'alerte |
 */
export type StockBatchStatus = "EXPIRED" | "EXPIRING" | "OK";

/** Mouvement de stock exporté en CSV. */
export interface StockMovementHistoryRow {
  /** Identifiant du mouvement (`StockMovement.id`). */
  readonly id: string;
  /** Date du mouvement (format ISO 8601). */
  readonly createdAt: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly productName: string;
  /** Code-barres du produit (`null` si absent). */
  readonly barcode: string | null;
  /** Unité de vente du produit. */
  readonly unit: string;
  /** Type du mouvement — **identifiant stable**. */
  readonly type: MovementTypeKey;
  /** Quantité **signée** du mouvement. */
  readonly quantity: number;
  /** Coût unitaire figé sur le mouvement (chaîne décimale exacte). */
  readonly unitCost: string;
  /** Montant du mouvement, valorisé au coût unitaire (chaîne décimale exacte). */
  readonly amount: string;
  /** Motif du mouvement (`null` si aucun). */
  readonly reason: string | null;
  /** Nom de l'auteur du mouvement (`null` si l'auteur a été supprimé). */
  readonly authorName: string | null;
  /** Référence du ticket de vente lié (`null` hors mouvement de vente). */
  readonly saleReference: string | null;
}

/** Lot de stock exporté en CSV. */
export interface StockBatchHistoryRow {
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly productName: string;
  /** Unité de vente du produit. */
  readonly unit: string;
  /** Numéro de lot. */
  readonly batchNumber: string;
  /** Quantité du lot. */
  readonly quantity: number;
  /** Date de péremption (format ISO 8601). */
  readonly expirationDate: string;
  /** Jours restants avant péremption (négatif si le lot est périmé). */
  readonly daysRemaining: number;
  /** Statut du lot — **identifiant stable**. */
  readonly status: StockBatchStatus;
  /** Taux de remise conseillé (`null` si aucune remise n'est applicable). */
  readonly discountRate: number | null;
  /** Prix de vente conseillé (chaîne décimale exacte, `null` si aucune remise). */
  readonly suggestedPrice: string | null;
  /** Prix de vente courant (chaîne décimale exacte). */
  readonly sellPrice: string;
  /** Prix d'achat du produit (chaîne décimale exacte). */
  readonly costPrice: string;
}

/**
 * Convertit un mouvement exporté en **champs CSV**, dans l'ordre des
 * en-têtes.
 *
 * @param row Mouvement exporté.
 * @returns Les champs CSV.
 */
export function toStockMovementCsvFields(
  row: StockMovementHistoryRow,
): readonly string[] {
  return [
    row.createdAt,
    row.productName,
    row.barcode ?? "",
    row.type,
    String(row.quantity),
    row.unit,
    formatCsvAmount(row.unitCost),
    formatCsvAmount(row.amount),
    CSV_CURRENCY,
    row.reason ?? "",
    row.authorName ?? "",
    row.saleReference ?? "",
  ];
}

/**
 * Convertit un lot exporté en **champs CSV**, dans l'ordre des en-têtes.
 *
 * @param row Lot exporté.
 * @returns Les champs CSV.
 */
export function toStockBatchCsvFields(
  row: StockBatchHistoryRow,
): readonly string[] {
  return [
    row.productName,
    row.unit,
    row.batchNumber,
    String(row.quantity),
    row.expirationDate,
    String(row.daysRemaining),
    row.status,
    row.discountRate === null ? "" : String(row.discountRate),
    row.suggestedPrice === null ? "" : formatCsvAmount(row.suggestedPrice),
    CSV_CURRENCY,
  ];
}

/**
 * Convertit une alerte exportée en **champs CSV**, dans l'ordre des en-têtes.
 *
 * @param row Alerte exportée.
 * @returns Les champs CSV.
 */
export function toExpiryAlertCsvFields(
  row: StockBatchHistoryRow,
): readonly string[] {
  return [
    row.productName,
    row.unit,
    row.batchNumber,
    String(row.quantity),
    row.expirationDate,
    String(row.daysRemaining),
    row.status,
    row.discountRate === null ? "" : String(row.discountRate),
    row.suggestedPrice === null ? "" : formatCsvAmount(row.suggestedPrice),
    formatCsvAmount(row.sellPrice),
    formatCsvAmount(row.costPrice),
    CSV_CURRENCY,
  ];
}

/**
 * Construit le **fichier CSV** des mouvements de stock.
 *
 * @param rows Mouvements exportés.
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export function buildStockMovementCsv(
  rows: readonly StockMovementHistoryRow[],
  civilDate: string,
): CsvFile {
  return {
    filename: buildCsvFileName(STOCK_MOVEMENT_CSV_SLUG, civilDate),
    content: buildCsvDocument(
      STOCK_MOVEMENT_CSV_HEADERS,
      rows.map((row) => toStockMovementCsvFields(row)),
    ),
  };
}

/**
 * Construit le **fichier CSV** des lots de stock.
 *
 * @param rows Lots exportés.
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export function buildStockBatchCsv(
  rows: readonly StockBatchHistoryRow[],
  civilDate: string,
): CsvFile {
  return {
    filename: buildCsvFileName(STOCK_BATCH_CSV_SLUG, civilDate),
    content: buildCsvDocument(
      STOCK_BATCH_CSV_HEADERS,
      rows.map((row) => toStockBatchCsvFields(row)),
    ),
  };
}

/**
 * Construit le **fichier CSV** des alertes de péremption.
 *
 * @param rows Alertes exportées.
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export function buildExpiryAlertCsv(
  rows: readonly StockBatchHistoryRow[],
  civilDate: string,
): CsvFile {
  return {
    filename: buildCsvFileName(EXPIRY_ALERT_CSV_SLUG, civilDate),
    content: buildCsvDocument(
      EXPIRY_ALERT_CSV_HEADERS,
      rows.map((row) => toExpiryAlertCsvFields(row)),
    ),
  };
}

/**
 * Lit l'**historique des mouvements** filtré, **sans pagination**.
 *
 * Les filtres sont ceux de l'écran `/inventory/movements` : **produit**,
 * **recherche**, **type** et **période**. Ils sont appliqués **en base** par
 * `buildStockMovementWhere()` : l'export porte donc exactement le même
 * périmètre que l'écran affiché.
 *
 * @param filter Filtres de l'historique.
 * @returns Les mouvements, du plus récent au plus ancien.
 */
export async function listStockMovementHistory(
  filter: StockMovementFilter,
): Promise<readonly StockMovementHistoryRow[]> {
  const rows = await prisma.stockMovement.findMany({
    where: buildStockMovementWhere(filter),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      type: true,
      quantity: true,
      unitCost: true,
      reason: true,
      createdAt: true,
      product: { select: { name: true, barcode: true, unit: true } },
      user: { select: { name: true } },
      sale: { select: { invoiceNo: true } },
    },
  });

  return rows.flatMap((row) => {
    const type = toMovementTypeKey(row.type);

    if (type === null) {
      return [];
    }

    const unitCost = row.unitCost.toDecimalPlaces(2);
    const amount = unitCost
      .mul(new Prisma.Decimal(row.quantity))
      .toDecimalPlaces(2);

    return [
      {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        productName: row.product.name,
        barcode: row.product.barcode,
        unit: row.product.unit,
        type,
        quantity: row.quantity,
        unitCost: unitCost.toString(),
        amount: amount.toString(),
        reason: row.reason,
        authorName: row.user === null ? null : row.user.name,
        saleReference: row.sale === null ? null : row.sale.invoiceNo,
      },
    ];
  });
}

/**
 * Détermine le **statut** d'un lot à partir de son délai restant.
 *
 * @param daysRemaining Jours restants avant péremption.
 * @returns Le statut stable du lot.
 */
function toBatchStatus(daysRemaining: number): StockBatchStatus {
  if (daysRemaining < 0) {
    return "EXPIRED";
  }

  if (daysRemaining <= 30) {
    return "EXPIRING";
  }

  return "OK";
}

/**
 * Lit les **lots** de stock, **sans pagination**.
 *
 * Les lots sont triés **du plus proche de la péremption au plus lointain** :
 * c'est l'ordre **FEFO** (`RG-006`), celui dans lequel ils seront consommés.
 *
 * @param reference Date de référence (par défaut, maintenant).
 * @returns Les lots.
 */
export async function listStockBatchHistory(
  reference: Date = new Date(),
): Promise<readonly StockBatchHistoryRow[]> {
  const rows = await prisma.productBatch.findMany({
    orderBy: [
      { expirationDate: "asc" },
      { createdAt: "asc" },
      { id: "asc" },
    ],
    select: {
      batchNumber: true,
      quantity: true,
      expirationDate: true,
      product: {
        select: {
          name: true,
          unit: true,
          sellPrice: true,
          costPrice: true,
        },
      },
    },
  });

  return rows.map((row) => {
    const daysRemaining = daysUntil(row.expirationDate, reference);
    const discount = suggestExpiryDiscount(
      daysRemaining,
      row.product.sellPrice,
      row.product.costPrice,
    );

    return {
      productName: row.product.name,
      unit: row.product.unit,
      batchNumber: row.batchNumber,
      quantity: row.quantity,
      expirationDate: row.expirationDate.toISOString(),
      daysRemaining,
      status: toBatchStatus(daysRemaining),
      discountRate: discount.rate,
      suggestedPrice: discount.suggestedPrice,
      sellPrice: discount.sellPrice,
      costPrice: discount.costPrice,
    };
  });
}

/**
 * Lit les **alertes de péremption** (`RG-007`).
 *
 * Seules sont retenues les alertes de l'écran : lots **non soldés** dont la
 * péremption tombe dans les **30 jours**, et lots **déjà périmés** (signalés
 * à part). Un lot périmé ne relève pas de la remise : il se sort.
 *
 * @param reference Date de référence (par défaut, maintenant).
 * @returns Les alertes, de la plus urgente à la moins urgente.
 */
export async function listExpiryAlertHistory(
  reference: Date = new Date(),
): Promise<readonly StockBatchHistoryRow[]> {
  const rows = await prisma.productBatch.findMany({
    where: { quantity: { gt: 0 } },
    orderBy: [
      { expirationDate: "asc" },
      { createdAt: "asc" },
      { id: "asc" },
    ],
    select: {
      batchNumber: true,
      quantity: true,
      expirationDate: true,
      product: {
        select: {
          name: true,
          unit: true,
          sellPrice: true,
          costPrice: true,
        },
      },
    },
  });

  return rows.flatMap((row) => {
    const daysRemaining = daysUntil(row.expirationDate, reference);

    if (daysRemaining > 30) {
      return [];
    }

    const discount = suggestExpiryDiscount(
      daysRemaining,
      row.product.sellPrice,
      row.product.costPrice,
    );

    return [
      {
        productName: row.product.name,
        unit: row.product.unit,
        batchNumber: row.batchNumber,
        quantity: row.quantity,
        expirationDate: row.expirationDate.toISOString(),
        daysRemaining,
        status: toBatchStatus(daysRemaining),
        discountRate: discount.rate,
        suggestedPrice: discount.suggestedPrice,
        sellPrice: discount.sellPrice,
        costPrice: discount.costPrice,
      },
    ];
  });
}
