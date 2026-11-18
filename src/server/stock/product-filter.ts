import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import type { ProductStockFilter } from "@/lib/product-options";

/**
 * Filtres de lecture du catalogue produit — `FCT-501`.
 *
 * ## Un filtre, deux rendus
 *
 * Le filtre est décrit **une seule fois** (`ProductFilter`) puis rendu dans
 * deuxialectes techniques :
 *
 * - `toPrismaWhere()` — filtre Prisma (`count`, tris natifs) ;
 * - `toSqlWhere()` — prédicat SQL (tri par marge).
 *
 * Les deux rendus expriment **exactement** la même sémantique : c'est
 * l'invariant vérifié par le test `src/lib/__tests__/product-catalog.test.ts`,
 * qui compare les deux chemins sur la base réelle. Aucune divergence de
 * filtrage ne peut donc passer inaperçue.
 *
 * Le terme de recherche est **normalisé une seule fois**
 * (`normalizeSearchTerm()`) : les jokers SQL `%` et `_` en sont retirés, de
 * sorte que le terme soit cherché **literalement** par les deux rendus — y
 * compris par le filtre Prisma, dont `contains` ne sait pas échapper un
 * joker.
 *
 * ## Pourquoi une prédicat SQL pour le tri par rentabilité
 *
 * Prisma sait ordonner une **colonne**, pas une **expression**. La marge
 * unitaire (`prix de vente − prix d'achat`) est une expression : sans SQL, le
 * tri ne pourrait être appliqué qu'en chargeant tout le catalogue en mémoire
 * — ce que le cahier des charges exclut (« pagination côté serveur, pas de
 * chargement intégral en mémoire »).
 *
 * La prédicat SQL est donc écrite ici, mais **jamais** en SQL artisanal :
 *
 * - elle est composée avec `Prisma.sql`, donc **paramétrée** — aucune valeur
 *   utilisateur n'est concaténée dans la requête ;
 * - les **écritures** ne passent pas par ce module : elles restent exclusivement
 *   des Server Actions Prisma (`NFR-03`).
 *
 * L'arithmétique est faite par PostgreSQL en `numeric` : l'ordre est donc
 * **exact**, jamais un ordre issu d'un `Float` (`RG-014`).
 */

/** Filtre de lecture du catalogue produit — `FCT-501`. */
export interface ProductFilter {
  /** Recherche libre sur le nom ou le code-barres (insensible à la casse). */
  readonly search: string;
  /** Catégorie filtrée (`null` = toutes les catégories). */
  readonly categoryId: string | null;
  /** Filtre d'état de stock (`RG-003`). */
  readonly stockFilter: ProductStockFilter;
}

/**
 * Caractère d'échappement des jokers `LIKE` / `ILIKE`.
 *
 * Le caractère `!` est choisi parce qu'il n'est pas un caractère d'échappement
 * usuel de PostgreSQL : la prédicat reste lisible, sans ambiguïté avec les
 * antislashs.
 */
const LIKE_ESCAPE = "!";

/**
 * Jokers d'une recherche `LIKE` / `ILIKE`.
 *
 * `%` (« n'importe quoi ») et `_` (« un caractère quelconque ») sont des
 * **motifs**, pas des caractères : un terme de recherche qui les contient
 * chercherait un motif et non une chaîne.
 */
const LIKE_WILDCARDS_PATTERN = /[%_]/g;

/**
 * Normalise le terme de recherche — `FCT-501`.
 *
 * ## Pourquoi les jokers sont retirés
 *
 * Le terme de recherche est **littéral** : il doit être cherché tel quel dans
 * le nom et le code-barres. Or `%` et `_` sont des jokers SQL : le filtre
 * rendu par Prisma (`contains`) **ne sait pas les échapper**, tandis que le
 * filtre rendu en SQL le peut.
 *
 * Retirer ces deux caractères **à la source** — c'est-à-dire une seule fois,
 * avant tout rendu — rend les deux rendus **strictement équivalents** : les
 * deux cherchent alors la même chaîne, littéralement. Sans cette
 * normalisation, une recherche contenant `%` retiendrait plus de produits par
 * le chemin Prisma que par le chemin SQL : l'invariant d'équivalence des deux
 * rendus serait rompu.
 *
 * Un terme composé **uniquement** de jokers (`%`) se réduit à un terme vide :
 * il est alors traité comme une **recherche vide** (aucun filtre), de la même
 * façon qu'un champ de recherche laissé vide. Le comportement est ainsi
 * explicite et identique sur les deux chemins de rendu.
 *
 * @param value Terme de recherche brut.
 * @returns Le terme normalisé, sans joker.
 */
export function normalizeSearchTerm(value: string): string {
  return value.trim().replace(LIKE_WILDCARDS_PATTERN, "");
}

/**
 * Échappe les jokers d'une recherche `LIKE` / `ILIKE`.
 *
 * `%` et `_` sont des jokers : un terme de recherche les contenant doit être
 * cherché **literally**, sans quoi la recherche porterait sur un motif et non
 * sur une chaîne.
 *
 * Cette fonction est une **défense en profondeur** : le terme transmis au
 * SQL est déjà normalisé par `normalizeSearchTerm()`, mais l'échappement
 * garantit que le prédicat reste littéral même si le filtre était construit
 * ailleurs.
 *
 * @param value Terme de recherche brut.
 * @returns Le terme échappé.
 */
function escapeLikePattern(value: string): string {
  return value.replace(/[!%_]/g, (match) => `${LIKE_ESCAPE}${match}`);
}

/**
 * Rend le filtre en **syntaxe Prisma** — `FCT-501`.
 *
 * @param filter Filtre de lecture.
 * @returns Le filtre Prisma correspondant.
 */
export function toPrismaWhere(
  filter: ProductFilter,
): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};
  const search = normalizeSearchTerm(filter.search);

  if (search.length > 0) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { barcode: { contains: search, mode: "insensitive" } },
    ];
  }

  if (filter.categoryId !== null) {
    where.categoryId = filter.categoryId;
  }

  if (filter.stockFilter === "low") {
    // Comparaison **entre deux colonnes de la même ligne** : elle est
    // exprimée par une référence de champ Prisma, ce qui évite tout filtrage
    // en mémoire.
    where.currentStock = {
      gt: 0,
      lte: prisma.product.fields.alertThreshold,
    };
  }

  if (filter.stockFilter === "out") {
    where.currentStock = { equals: 0 };
  }

  return where;
}

/**
 * Rend le filtre en **prédicat SQL** — `FCT-501`.
 *
 * Le prédicat est construit avec `Prisma.sql` : les valeurs utilisateur sont
 * **paramétrées**, jamais concaténées. Les noms de table et de colonne sont
 * des **identifiants SQL** : ils sont écrits en dur dans le gabarit (jamais
 * paramétrés — un paramètre ne peut pas désigner un identifiant), et ne sont
 * donc **jamais** issus d'une entrée utilisateur.
 *
 * @param filter Filtre de lecture.
 * @returns Le prédicat SQL.
 */
export function toSqlWhere(filter: ProductFilter): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  const search = normalizeSearchTerm(filter.search);

  if (search.length > 0) {
    const pattern = `%${escapeLikePattern(search)}%`;

    conditions.push(
      Prisma.sql`("Product"."name" ILIKE ${pattern} ESCAPE '!' OR "Product"."barcode" ILIKE ${pattern} ESCAPE '!')`,
    );
  }

  if (filter.categoryId !== null) {
    conditions.push(Prisma.sql`"Product"."categoryId" = ${filter.categoryId}`);
  }

  if (filter.stockFilter === "low") {
    conditions.push(
      Prisma.sql`"Product"."currentStock" > 0 AND "Product"."currentStock" <= "Product"."alertThreshold"`,
    );
  }

  if (filter.stockFilter === "out") {
    conditions.push(Prisma.sql`"Product"."currentStock" = 0`);
  }

  if (conditions.length === 0) {
    return Prisma.sql`TRUE`;
  }

  return Prisma.sql`(${Prisma.join(conditions, " AND ")})`;
}
