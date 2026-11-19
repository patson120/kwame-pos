import type { Prisma } from "@prisma/client";

import type { Locale } from "@/i18n/config";
import { categoryLabel } from "@/lib/category";
import { prisma } from "@/lib/db";
import { normalizePosSearchTerm } from "@/lib/pos-query";
import type {
  PosCatalogPage,
  PosCatalogQuery,
  PosCategoryOption,
  PosProductTile,
  PosSearchMatchMode,
} from "@/lib/pos-types";
import { computeStockLevel } from "@/lib/stock-level";

/**
 * Lecture du catalogue destiné à la **grille du terminal POS** — `FCT-302`,
 * `FCT-303`, `RG-003`, `I18N-04`.
 *
 * ## Deux chemins de recherche, et pourquoi
 *
 * | Chemin | Déclencheur | Implémentation | Coût |
 * | :--- | :--- | :--- | :--- |
 * | **code-barres** | scan (caméra ou douchette), ou saisie d'un code complet | `findUnique` sur l'index unique `Product.barcode` | **O(1)** |
 * | **préfixe du nom** | recherche texte | `ILIKE 'terme%'` | séquentiel, borné par le catalogue |
 * | **repli « contient »** | recherche texte sans résultat en préfixe | `ILIKE '%terme%'` sur le nom **ou** le code-barres | séquentiel |
 *
 * Le chemin **code-barres** est vérifié **en premier** : un code-barres
 * identifie un produit unique, la correspondance est donc certaine et
 * immédiate — c'est le chemin du scan (`FCT-303`).
 *
 * Le chemin **préfixe** précède le repli « contient » : il est plus rapide
 * (le motif anchored est plus sélectif) et plus prévisible (le caissier voit
 * d'abord les produits dont le nom **commence** par ce qu'il a tapé). Le repli
 * « contient » n'est emprunté que lorsque le préfixe ne donne **rien** : il
 * est plus coûteux et plus permissif.
 *
 * ## Le filtre catégorie est cumulable avec la recherche
 *
 * Le filtre catégorie est appliqué **en plus** de la recherche (ET logique),
 * pour les chemins **préfixe** et **contient**. Le chemin **code-barres** en
 * est exempt : un code-barres désigne un produit unique, et le masquer
 * parce qu'un filtre de navigation est actif serait un défaut à la caisse
 * (le scan doit **toujours** aboutir).
 *
 * ## Les montants restent en `Decimal`
 *
 * Les prix sont lus en `Decimal` (`RG-014`) et sérialisés en **chaîne
 * décimale exacte** : aucun `Float` n'intervient, ni en base ni dans le
 * transport.
 */

/**
 * Couleur de repli d'une catégorie sans couleur renseignée.
 *
 * Valeur du jeton de marque `UI-03` (vert émeraude).
 */
const DEFAULT_CATEGORY_COLOR = "#059669";

/**
 * Ligne de produit lue avec sa catégorie.
 */
type PosProductRow = Prisma.ProductGetPayload<{
  include: { category: true };
}>;

/**
 * Convertit une ligne de produit en tuile de la grille — `FCT-302`.
 *
 * @param row Ligne lue en base, avec sa catégorie.
 * @param locale Locale active — résout le libellé de catégorie (`I18N-04`).
 * @returns La tuile.
 */
function toTile(row: PosProductRow, locale: Locale): PosProductTile {
  return {
    id: row.id,
    name: row.name,
    barcode: row.barcode,
    categoryId: row.categoryId,
    categoryLabel: categoryLabel(row.category, locale),
    categoryColor: row.category.color ?? DEFAULT_CATEGORY_COLOR,
    sellPrice: row.sellPrice.toString(),
    wholesalePrice:
      row.wholesalePrice === null ? null : row.wholesalePrice.toString(),
    wholesaleMinQty: row.wholesaleMinQty,
    unit: row.unit,
    currentStock: row.currentStock,
    alertThreshold: row.alertThreshold,
    stockLevel: computeStockLevel(row.currentStock, row.alertThreshold),
    image3dUrl: row.image3dUrl,
  };
}

/**
 * Liste les catégories proposées par le filtre de la grille — `FCT-302`.
 *
 * Le libellé est résolu par `categoryLabel()` : il suit donc la langue active
 * (`I18N-04`). La **couleur** est conservée telle que stockée : elle habille
 * la tuile claymorphic et la puce de filtre. Le **visuel 3D**
 * (`Category.image3dUrl`) est transmis tel quel : la puce l'affiche lorsqu'il
 * existe, et se rabat sur la pastille de couleur sinon (`CTX-08`, `UI-01`).
 *
 * @param locale Locale active.
 * @returns Les catégories, triées par libellé français.
 */
export async function listPosCategories(
  locale: Locale,
): Promise<PosCategoryOption[]> {
  const categories = await prisma.category.findMany({
    orderBy: { nameFr: "asc" },
    select: { id: true, nameFr: true, nameEn: true, color: true, image3dUrl: true },
  });

  return categories.map((category) => ({
    id: category.id,
    label: categoryLabel(category, locale),
    color: category.color ?? DEFAULT_CATEGORY_COLOR,
    image3dUrl: category.image3dUrl,
  }));
}

/**
 * Résout un produit par son **code-barres exact** — `FCT-303`.
 *
 * La résolution s'appuie sur l'**index unique** de `Product.barcode` : la
 * requête est donc en **O(1)**, quelle que soit la taille du catalogue — c'est
 * la propriété qui rend le scan instantané (`NFR-01`).
 *
 * @param barcode Code-barres lu (caméra, douchette ou saisie manuelle).
 * @param locale Locale active — résout le libellé de catégorie (`I18N-04`).
 * @returns La tuile du produit, ou `null` si le code est inconnu.
 */
export async function findPosProductByBarcode(
  barcode: string,
  locale: Locale,
): Promise<PosProductTile | null> {
  const normalized = barcode.trim();

  if (normalized.length === 0) {
    return null;
  }

  const row = await prisma.product.findUnique({
    where: { barcode: normalized },
    include: { category: true },
  });

  return row === null ? null : toTile(row, locale);
}

/**
 * Construit la clause de filtre par catégorie.
 *
 * @param categoryId Catégorie filtrée (`null` = toutes).
 * @returns La clause Prisma.
 */
function categoryClause(categoryId: string | null): Prisma.ProductWhereInput {
  return categoryId === null ? {} : { categoryId };
}

/**
 * Lit une page de la grille produits — `FCT-302`.
 *
 * Le filtrage est **entièrement appliqué en base** : le client ne reçoit
 * qu'une page de tuiles, jamais le catalogue complet.
 *
 * @param query Paramètres de lecture (recherche, catégorie, page).
 * @returns La page de tuiles et ses métadonnées.
 */
export async function listPosProducts(
  query: PosCatalogQuery,
): Promise<PosCatalogPage> {
  const term = normalizePosSearchTerm(query.search);

  // Chemin « code-barres » : correspondance **exacte**, en O(1). Ce chemin
  // ignore le filtre catégorie (voir l'en-tête du module).
  if (term.length > 0) {
    const exact = await findPosProductByBarcode(term, query.locale);

    if (exact !== null) {
      return {
        items: [exact],
        total: 1,
        page: 1,
        pageCount: 1,
        matchMode: "barcode",
      };
    }
  }

  const category = categoryClause(query.categoryId);
  const pageSize = query.pageSize;

  if (term.length === 0) {
    return readPage(
      { AND: [category] },
      query.page,
      pageSize,
      query.locale,
      "all",
    );
  }

  // Chemin « préfixe » : le nom **commence** par le terme saisi.
  const prefixWhere: Prisma.ProductWhereInput = {
    AND: [category, { name: { startsWith: term, mode: "insensitive" } }],
  };

  const prefixTotal = await prisma.product.count({ where: prefixWhere });

  if (prefixTotal > 0) {
    return readPage(
      prefixWhere,
      query.page,
      pageSize,
      query.locale,
      "prefix",
    );
  }

  // Repli « contient » : le terme apparaît **n'importe où** dans le nom ou
  // dans le code-barres. Il n'est emprunté que si le préfixe n'a rien donné.
  const containsWhere: Prisma.ProductWhereInput = {
    AND: [
      category,
      {
        OR: [
          { name: { contains: term, mode: "insensitive" } },
          { barcode: { contains: term, mode: "insensitive" } },
        ],
      },
    ],
  };

  return readPage(
    containsWhere,
    query.page,
    pageSize,
    query.locale,
    "contains",
  );
}

/**
 * Lit une page de produits pour un filtre donné — `FCT-302`.
 *
 * @param where Filtre Prisma appliqué en base.
 * @param page Page demandée (1-based).
 * @param pageSize Taille de page.
 * @param locale Locale active.
 * @param matchMode Mode de correspondance appliqué.
 * @returns La page de tuiles et ses métadonnées.
 */
async function readPage(
  where: Prisma.ProductWhereInput,
  page: number,
  pageSize: number,
  locale: Locale,
  matchMode: PosSearchMatchMode,
): Promise<PosCatalogPage> {
  const total = await prisma.product.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  // Une page au-delà de la dernière est ramenée sur la dernière page : le
  // compteur « X produits » et la pagination restent cohérents.
  const currentPage = Math.min(page, pageCount);
  const offset = (currentPage - 1) * pageSize;

  const rows = await prisma.product.findMany({
    where,
    orderBy: { name: "asc" },
    skip: offset,
    take: pageSize,
    include: { category: true },
  });

  return {
    items: rows.map((row) => toTile(row, locale)),
    total,
    page: currentPage,
    pageCount,
    matchMode,
  };
}
