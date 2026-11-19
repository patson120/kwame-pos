import type { Locale } from "@/i18n/config";
import type { StockLevel } from "@/lib/stock-level";

/**
 * Types de la grille produits du terminal POS — `FCT-302`, `FCT-303`,
 * `RG-003`, `I18N-04`.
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
 * `formatFCFA()` (`RG-029`).
 *
 * ## Le nom du produit n'est **pas** traduit
 *
 * `I18N-04` : le nom du produit est rendu **tel que stocké** (`Product.name`).
 * Seuls les **libellés** (catégorie, badges, messages) suivent la langue
 * active.
 */

/**
 * Tuile produit affichée dans la grille du terminal — `FCT-302`.
 *
 * La tuile porte le strict nécessaire à l'affichage : nom, prix de vente,
 * état de stock, catégorie. Elle porte **aussi** les **données de prix de
 * gros** (`wholesalePrice`, `wholesaleMinQty`) : c'est le panier (`P3.3`) qui
 * applique la règle `RG-008`, il a donc besoin de ces données pour
 * re-tarifier chaque ligne d'après la quantité.
 */
export interface PosProductTile {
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
  /** Couleur de la catégorie (`Category.color`), pour la tuile claymorphic. */
  readonly categoryColor: string;
  /** Prix de vente, en chaîne décimale exacte (`RG-014`). */
  readonly sellPrice: string;
  /**
   * Prix de **gros**, en chaîne décimale exacte (`null` si le produit n'a pas
   * de prix de gros) — `RG-008`.
   */
  readonly wholesalePrice: string | null;
  /**
   * Seuil de bascule du prix de gros (quantité), `null` si le produit n'a pas
   * de seuil — `RG-008`.
   */
  readonly wholesaleMinQty: number | null;
  /** Unité de vente, telle que stockée. */
  readonly unit: string;
  /** Stock courant (quantité). */
  readonly currentStock: number;
  /** Seuil d'alerte (quantité). */
  readonly alertThreshold: number;
  /** État de stock calculé côté serveur (`RG-003`). */
  readonly stockLevel: StockLevel;
  /** Visuel 3D du produit en **WebP** (`null` si le produit n'en a pas). */
  readonly image3dUrl: string | null;
}

/**
 * Catégorie proposée par le filtre de la grille — `FCT-302`, `I18N-04`.
 *
 * Le libellé est **déjà résolu** par le serveur via `categoryLabel()` : le
 * client n'a donc jamais à choisir la langue d'un libellé de catégorie.
 */
export interface PosCategoryOption {
  /** Identifiant de la catégorie (`Category.id`). */
  readonly id: string;
  /** Libellé de la catégorie **dans la langue active**. */
  readonly label: string;
  /** Couleur de la catégorie (`Category.color`). */
  readonly color: string;
  /**
   * Visuel 3D de la catégorie, en **WebP** (`Category.image3dUrl`).
   *
   * `null` si la catégorie n'a pas de visuel : la puce de filtre affiche
   * alors la pastille de couleur (`CTX-08`, `UI-01`).
   */
  readonly image3dUrl: string | null;
}

/**
 * Mode de correspondance d'une recherche — `FCT-302`.
 *
 * - `all` : aucune recherche saisie (tout le catalogue) ;
 * - `barcode` : **correspondance exacte** sur le code-barres (index unique) ;
 * - `prefix` : correspondance par **préfixe** du nom ;
 * - `contains` : repli sur le nom **ou** le code-barres.
 *
 * Le mode est renvoyé par le serveur : l'interface peut donc expliquer à
 * l'utilisateur **pourquoi** la liste affichée est courte.
 */
export type PosSearchMatchMode = "all" | "barcode" | "prefix" | "contains";

/**
 * Page de produits servie par la grille — `FCT-302`.
 */
export interface PosCatalogPage {
  /** Produits de la page demandée. */
  readonly items: readonly PosProductTile[];
  /** Nombre total de produits correspondant aux filtres. */
  readonly total: number;
  /** Page servie (1-based). */
  readonly page: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
  /** Mode de correspondance appliqué par le serveur. */
  readonly matchMode: PosSearchMatchMode;
}

/**
 * Codes d'erreur applicatifs de la résolution d'un code-barres — `FCT-303`.
 */
export type PosBarcodeResolutionCode =
  | "not-found"
  | "invalid"
  | "unauthenticated"
  | "forbidden";

/**
 * Résultat de la résolution d'un code-barres — `FCT-303`.
 *
 * Le résultat ne contient **que** des données affichables : aucun montant
 * sensible, aucun identifiant de session.
 */
export interface PosBarcodeResolution {
  /** `true` si le code correspond à un produit du catalogue. */
  readonly ok: boolean;
  /** Code d'erreur (`null` en cas de succès). */
  readonly code: PosBarcodeResolutionCode | null;
  /** Produit correspondant (`null` en cas d'échec). */
  readonly product: PosProductTile | null;
}

/**
 * Paramètres de lecture de la grille — `FCT-302`.
 */
export interface PosCatalogQuery {
  /** Recherche libre (nom ou code-barres). */
  readonly search: string;
  /** Catégorie filtrée (`null` = toutes). */
  readonly categoryId: string | null;
  /** Page demandée (1-based). */
  readonly page: number;
  /** Taille de page. */
  readonly pageSize: number;
  /** Langue active — résout les libellés de catégorie (`I18N-04`). */
  readonly locale: Locale;
}
