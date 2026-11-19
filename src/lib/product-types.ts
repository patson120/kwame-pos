/**
 * Types de vue du catalogue produit — `FCT-501`, `FCT-502`.
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des
 * types, aucune dépendance à Prisma ni à `next-auth`. Les composants clients
 * peuvent donc typer les données reçues du serveur **sans** importer le
 * moindre module serveur.
 *
 * ## Les montants sont transportés en **chaîne**
 *
 * Les prix sont stockés en `Decimal @db.Decimal(12, 2)` (`RG-014`) : ils
 * **jamais** ne transitent par un `Float`. Le serveur les sérialise donc en
 * **chaîne décimale exacte** (`"3800.00"`), que l'interface formate avec
 * `formatFCFA()` / le composant `Amount` (`RG-029`).
 */

import type { Locale } from "@/i18n/config";
import type { ExpiryBadgeView } from "@/lib/batch-types";
import type { StockLevel } from "@/lib/stock-level";
import type { ProductSortKey, ProductStockFilter } from "@/lib/product-options";

/**
 * Catégorie proposée par le filtre du catalogue — `FCT-501`.
 *
 * Le libellé est **déjà résolu** par le serveur via
 * `categoryLabel(category, locale)` (`I18N-04`) : le client n'a donc jamais à
 * choisir la langue d'un libellé de catégorie.
 */
export interface ProductCategoryOption {
  /** Identifiant de la catégorie (`Category.id`). */
  readonly id: string;
  /** Libellé de la catégorie **dans la langue active**. */
  readonly label: string;
}

/**
 * Produit proposé comme **enfant** d'un pack (carton → détail) — `FCT-502`.
 *
 * Le nom du produit est rendu **tel que stocké** (`I18N-04`).
 */
export interface ProductChildOption {
  /** Identifiant du produit (`Product.id`). */
  readonly id: string;
  /** Nom du produit, tel que stocké. */
  readonly name: string;
  /**
   * `true` si le produit est déjà le **détail** d'un carton.
   *
   * Un détail déjà attaché à un carton ne peut pas devenir le détail d'un
   * second carton : la décomposition carton → détail serait alors ambiguë
   * (`RG-002`). L'interface grise donc ces candidats.
   */
  readonly isUsedAsChild: boolean;
}

/**
 * Ligne du catalogue produit affichée dans la liste — `FCT-501`.
 */
export interface ProductListItem {
  /** Identifiant du produit (`Product.id`). */
  readonly id: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Code-barres (`null` si le produit n'en a pas). */
  readonly barcode: string | null;
  /** Identifiant de la catégorie. */
  readonly categoryId: string;
  /** Libellé de la catégorie, dans la langue active (`I18N-04`). */
  readonly categoryLabel: string;
  /** Unité de vente, telle que stockée. */
  readonly unit: string;
  /** Prix d'achat, en chaîne décimale exacte. */
  readonly costPrice: string;
  /** Prix de vente, en chaîne décimale exacte. */
  readonly sellPrice: string;
  /** Prix de gros (`null` si le produit n'a pas de prix de gros). */
  readonly wholesalePrice: string | null;
  /** Seuil de gros (`null` si le produit n'a pas de prix de gros). */
  readonly wholesaleMinQty: number | null;
  /** Stock courant (quantité). */
  readonly currentStock: number;
  /** Seuil d'alerte (quantité). */
  readonly alertThreshold: number;
  /** État de stock calculé — `RG-003`. */
  readonly stockLevel: StockLevel;
  /** Marge unitaire (`prix de vente − prix d'achat`), en chaîne décimale. */
  readonly marginAmount: string;
  /**
   * Taux de marge en pourcentage, **formaté** dans la langue active
   * (`null` si le prix de vente est nul : le taux n'y est pas défini).
   *
   * Le taux est calculé en `Decimal` et mis en forme **sans** passer par un
   * `Float` (`RG-014`).
   */
  readonly marginRate: string | null;
  /** Visuel 3D du produit (`null` si le produit n'en a pas). */
  readonly image3dUrl: string | null;
  /** `true` si le produit est un pack (carton parent). */
  readonly isParentPack: boolean;
  /** Identifiant du produit détail du pack (`null` si le produit n'est pas un pack). */
  readonly childProductId: string | null;
  /** Nom du produit détail du pack (`null` si le produit n'est pas un pack). */
  readonly childProductName: string | null;
  /** Taille du pack (`null` si le produit n'est pas un pack). */
  readonly packSize: number | null;
  /**
   * Badge de péremption du lot le plus proche — `RG-007`.
   *
   * Il est **calculé côté serveur** : l'interface ne redérive jamais le délai
   * restant. Il est `null` si le produit ne porte aucun lot, ou si son lot le
   * plus proche périme dans plus de 30 jours (hors fenêtre d'alerte).
   */
  readonly expiry: ExpiryBadgeView | null;
}

/**
 * Paramètres de lecture du catalogue — `FCT-501`.
 *
 * Ils sont issus de l'**URL** (`?q=…&category=…&stock=…&sort=…&page=…`) :
 * la liste est donc **partageable** et **rechargeable** sans perdre l'état.
 */
export interface ProductListQuery {
  /** Recherche libre sur le **nom** et le **code-barres** (insensible à la casse). */
  readonly search: string;
  /** Filtre par catégorie (`null` = toutes les catégories). */
  readonly categoryId: string | null;
  /** Filtre de stock (`RG-003`). */
  readonly stockFilter: ProductStockFilter;
  /** Clé de tri. */
  readonly sort: ProductSortKey;
  /** Page demandée (1-based). */
  readonly page: number;
  /** Taille de page. */
  readonly pageSize: number;
  /** Langue active — résout les libellés de catégorie (`I18N-04`). */
  readonly locale: Locale;
}

/**
 * Résultat paginé de la lecture du catalogue — `FCT-501`.
 */
export interface ProductListResult {
  /** Produits de la page demandée. */
  readonly items: readonly ProductListItem[];
  /** Nombre **total** de produits correspondant aux filtres. */
  readonly total: number;
  /** Page servie (1-based). */
  readonly page: number;
  /** Taille de page. */
  readonly pageSize: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
}
