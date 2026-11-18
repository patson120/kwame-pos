/**
 * Libellés des catégories et des produits — `I18N-04`.
 *
 * Les **catégories** sont stockées en double dans la base (`Category.nameFr` et
 * `Category.nameEn`) : le libellé affiché dépend de la langue active.
 *
 * Le **nom du produit** (`Product.name`) n'est **pas** traduit : il est rendu
 * tel que stocké, comme dans le reçu de référence (§13.1, règle 8). Les
 * helpers de ce module sont les points d'entrée à utiliser côté interface
 * pour garantir cette règle.
 */

import type {Locale} from "@/i18n/config";

/** Catégorie bilingue (`Category.nameFr` / `Category.nameEn`). */
export interface BilingualCategory {
  /** Libellé français de la catégorie. */
  readonly nameFr: string;
  /** Libellé anglais de la catégorie. */
  readonly nameEn: string;
}

/**
 * Résout le libellé d'une catégorie selon la locale active.
 *
 * @param category Catégorie issues de la base (`nameFr` / `nameEn`).
 * @param locale Locale active de l'interface.
 * @returns `nameEn` pour la locale anglaise, `nameFr` pour la locale française.
 */
export function categoryLabel(category: BilingualCategory, locale: Locale): string {
  return locale === "en" ? category.nameEn : category.nameFr;
}

/** Produit tel que stocké en base (`Product.name`). */
export interface StoredProduct {
  /** Nom du produit, **non traduit**. */
  readonly name: string;
}

/**
 * Renvoie le nom du produit **tel que stocké** — aucune traduction.
 *
 * `I18N-04` : seuls les libellés suivent la langue active ; le nom du produit
 * reste celui saisi par le commerçant (c'est également la règle appliquée au
 * reçu imprimé, §13.1 règle 8).
 */
export function productDisplayName(product: StoredProduct): string {
  return product.name;
}
