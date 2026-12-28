import type { Prisma } from "@prisma/client";

import { categoryLabel } from "@/lib/category";
import {
  buildCsvFileName,
  formatCsvAmount,
  type CsvFile,
} from "@/lib/audit-csv";
import { prisma } from "@/lib/db";
import type { Locale } from "@/i18n/config";

import { buildProductCsvDocument } from "./product-csv";

/**
 * **Export CSV** du catalogue produit — `FCT-509`, `RG-014`, `RG-029`.
 *
 * ## Le catalogue **entier** est exporté
 *
 * L'export ne porte **pas** la page affichée : il porte **tout** le
 * catalogue, dans un ordre **stable** (nom, puis identifiant). Un catalogue
 * exporté puis réimporté produit donc **le même catalogue**.
 *
 * ## Le fichier est produit **côté serveur**
 *
 * Le catalogue complet ne transite donc jamais par une page : la Server
 * Action renvoie le contenu du fichier, et le client ne fait que le
 * télécharger.
 *
 * ## Les montants sont **formatés**, jamais flottants
 *
 * Les prix sont des `Decimal` (`RG-014`) : ils sont mis en forme par
 * `formatCsvAmount()` (FCFA sans décimales, séparateur de milliers
 * insécable). Aucune valeur ne transite par un `Float`.
 *
 * ## Le stock figure dans le fichier, mais n'est **jamais** importé
 *
 * La colonne `stock` permet au gérant de **constater** l'état du catalogue
 * au moment de l'export ; à l'import, elle est **ignorée** (`FCT-504`,
 * `FCT-505`).
 */

/** Slug du rapport, utilisé dans le nom du fichier (`D9`). */
const PRODUCT_CATALOGUE_CSV_SLUG = "catalogue-produits";

/** Ligne du catalogue exportée en CSV. */
export interface ProductCatalogueCsvRow {
  /** Nom du produit, tel que stocké. */
  readonly name: string;
  /** Code-barres (`null` si absent). */
  readonly barcode: string | null;
  /** Libellé de la catégorie (langue active). */
  readonly categoryLabel: string;
  /** Unité de vente. */
  readonly unit: string;
  /** Prix d'achat (chaîne décimale exacte). */
  readonly costPrice: string;
  /** Prix de vente (chaîne décimale exacte). */
  readonly sellPrice: string;
  /** Prix de gros (chaîne décimale exacte, `null` si absent). */
  readonly wholesalePrice: string | null;
  /** Seuil de gros (`null` si absent). */
  readonly wholesaleMinQty: number | null;
  /** Seuil d'alerte. */
  readonly alertThreshold: number;
  /** Nom du fournisseur (`null` si absent). */
  readonly supplierName: string | null;
  /** Stock courant (quantité). */
  readonly currentStock: number;
  /** `true` si le produit est un carton parent. */
  readonly isParentPack: boolean;
  /** Référence du produit détail (code-barres ou nom). */
  readonly childReference: string | null;
  /** Taille du pack (`null` si absent). */
  readonly packSize: number | null;
}

/** Produit lu en base avec sa catégorie, son fournisseur et son détail. */
type CatalogueProductRow = Prisma.ProductGetPayload<{
  include: {
    category: { select: { nameFr: true; nameEn: true } };
    supplier: { select: { name: true } };
    childProduct: { select: { name: true; barcode: true } };
  };
}>;

/**
 * Convertit un produit lu en base en ligne de catalogue exportable.
 *
 * @param row Produit lu en base.
 * @param locale Locale active (libellé de catégorie).
 * @returns La ligne exportable.
 */
export function toProductCatalogueCsvRow(
  row: CatalogueProductRow,
  locale: Locale,
): ProductCatalogueCsvRow {
  return {
    name: row.name,
    barcode: row.barcode,
    categoryLabel: categoryLabel(row.category, locale),
    unit: row.unit,
    costPrice: row.costPrice.toString(),
    sellPrice: row.sellPrice.toString(),
    wholesalePrice:
      row.wholesalePrice === null ? null : row.wholesalePrice.toString(),
    wholesaleMinQty: row.wholesaleMinQty,
    alertThreshold: row.alertThreshold,
    supplierName: row.supplier?.name ?? null,
    currentStock: row.currentStock,
    isParentPack: row.isParentPack,
    childReference:
      row.childProduct === null
        ? null
        : (row.childProduct.barcode ?? row.childProduct.name),
    packSize: row.packSize,
  };
}

/**
 * Convertit une ligne de catalogue en **champs CSV**, dans l'ordre
 * canonique des colonnes.
 *
 * @param row Ligne de catalogue.
 * @returns Les champs CSV.
 */
export function toProductCatalogueCsvFields(
  row: ProductCatalogueCsvRow,
): readonly string[] {
  return [
    row.name,
    row.barcode ?? "",
    row.categoryLabel,
    row.unit,
    formatCsvAmount(row.costPrice),
    formatCsvAmount(row.sellPrice),
    row.wholesalePrice === null ? "" : formatCsvAmount(row.wholesalePrice),
    row.wholesaleMinQty === null ? "" : String(row.wholesaleMinQty),
    String(row.alertThreshold),
    row.supplierName ?? "",
    String(row.currentStock),
    row.isParentPack ? "1" : "0",
    row.childReference ?? "",
    row.packSize === null ? "" : String(row.packSize),
  ];
}

/**
 * Construit le **fichier CSV** du catalogue à partir de ses lignes.
 *
 * @param rows Lignes du catalogue.
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export function buildProductCatalogueCsv(
  rows: readonly ProductCatalogueCsvRow[],
  civilDate: string,
): CsvFile {
  return {
    filename: buildCsvFileName(PRODUCT_CATALOGUE_CSV_SLUG, civilDate),
    content: buildProductCsvDocument(
      rows.map((row) => toProductCatalogueCsvFields(row)),
    ),
  };
}

/**
 * Lit le catalogue **entier** et produit son fichier CSV.
 *
 * @param locale Locale active (libellé de catégorie).
 * @param civilDate Date civile de référence du nom de fichier.
 * @returns Le fichier CSV.
 */
export async function exportProductCatalogueCsv(
  locale: Locale,
  civilDate: string,
): Promise<CsvFile> {
  const products = await prisma.product.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    include: {
      category: { select: { nameFr: true, nameEn: true } },
      supplier: { select: { name: true } },
      childProduct: { select: { name: true, barcode: true } },
    },
  });

  const rows = products.map((product) =>
    toProductCatalogueCsvRow(product, locale),
  );

  return buildProductCatalogueCsv(rows, civilDate);
}
