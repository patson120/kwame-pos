/**
 * Options du catalogue produit — `FCT-501`, `FCT-502`.
 *
 * Module **pur** : il ne contient que des **constantes** et des fonctions de
 * reconnaissance. Il est donc importable à la fois par la validation
 * **côté serveur** (`src/server/stock/`) et par les composants **clients**
 * (`src/components/inventory/`) : la liste blanche des unités et des visuels
 * est ainsi **unique**, et le formulaire ne peut pas proposer une valeur que
 * le serveur refuserait.
 */

/**
 * Clés de traduction des libellés d'unité (namespace `products`).
 *
 * Le type est **littéral** : il est vérifié à la compilation par
 * `next-intl`, une clé de traduction inexistante ne peut donc pas passer
 * inaperçue (`I18N-03`).
 */
export type ProductUnitLabelKey =
  | "units.piece"
  | "units.sac"
  | "units.kilogram"
  | "units.liter"
  | "units.carton"
  | "units.tin"
  | "units.pack"
  | "units.pot"
  | "units.sachet"
  | "units.bottle"
  | "units.jerrycan";

/**
 * Unité de vente d'un produit (`Product.unit`).
 *
 * La valeur **stockée** est la chaîne libre du schéma (`String`) : elle est
 * reprise telle quelle par le reçu (§13.1) et par le ticket. Le vocabulaire
 * ci-dessous est donc **aligné sur celui du seed** (§14.5) : `sac`, `L`,
 * `boîte`, `carton`, `paquet`, `kg`, `pièce`, `bidon`, `pot`, `sachet`,
 * `bouteille`.
 */
export interface ProductUnitOption {
  /** Valeur **stockée** en base (`Product.unit`). */
  readonly value: string;
  /** Clé de traduction du libellé (namespace `products`). */
  readonly labelKey: ProductUnitLabelKey;
}

/** Unités proposées par le formulaire produit — `FCT-502`. */
export const PRODUCT_UNITS: readonly ProductUnitOption[] = [
  { value: "pièce", labelKey: "units.piece" },
  { value: "sac", labelKey: "units.sac" },
  { value: "kg", labelKey: "units.kilogram" },
  { value: "L", labelKey: "units.liter" },
  { value: "carton", labelKey: "units.carton" },
  { value: "boîte", labelKey: "units.tin" },
  { value: "paquet", labelKey: "units.pack" },
  { value: "pot", labelKey: "units.pot" },
  { value: "sachet", labelKey: "units.sachet" },
  { value: "bouteille", labelKey: "units.bottle" },
  { value: "bidon", labelKey: "units.jerrycan" },
];

/**
 * Vérifie qu'une unité fait partie du vocabulaire proposé — `FCT-502`.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si l'unité est connue.
 */
export function isProductUnit(value: string): boolean {
  return PRODUCT_UNITS.some((unit) => unit.value === value);
}

/**
 * Clés de traduction des libellés de visuel (namespace `products`).
 */
export type ProductVisualLabelKey = "visuals.orb" | "visuals.coin";

/**
 * Visuel 3D proposé pour un produit (`Product.image3dUrl`).
 *
 * `UI-01` réserve le **WebP** aux visuels 3D in-app : les seuls visuels
 * disponibles à ce jour sont les deux fichiers de `public/visuals/`. Aucun
 * autre format n'est accepté — le serveur **refuse** toute URL hors de cette
 * liste blanche.
 */
export interface ProductVisualOption {
  /** Valeur **stockée** en base (`Product.image3dUrl`). */
  readonly value: string;
  /** Clé de traduction du libellé (namespace `products`). */
  readonly labelKey: ProductVisualLabelKey;
}

/** Visuels 3D proposés par le formulaire produit — `FCT-502`, `UI-01`. */
export const PRODUCT_VISUALS: readonly ProductVisualOption[] = [
  { value: "/visuals/clay-orb-emerald.webp", labelKey: "visuals.orb" },
  { value: "/visuals/clay-coin-amber.webp", labelKey: "visuals.coin" },
];

/**
 * Vérifie qu'un visuel fait partie de la liste blanche — `UI-01`.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si le visuel est proposé par l'application.
 */
export function isProductVisual(value: string): boolean {
  return PRODUCT_VISUALS.some((visual) => visual.value === value);
}

/**
 * Clé de tri du catalogue produit — `FCT-501`.
 *
 * Le tri est **appliqué côté serveur** (requête ordonnée) : la clé est donc
 * un paramètre d'URL, interprété par le service de liste.
 */
export const PRODUCT_SORT_KEYS = [
  "name-asc",
  "name-desc",
  "margin-desc",
  "margin-asc",
  "stock-asc",
  "stock-desc",
  "price-desc",
  "price-asc",
] as const;

/** Clé de tri du catalogue produit — `FCT-501`. */
export type ProductSortKey = (typeof PRODUCT_SORT_KEYS)[number];

/**
 * Correspondance clé de tri → clé de traduction de son libellé
 * (namespace `products`).
 */
export const PRODUCT_SORT_LABEL_KEYS = {
  "name-asc": "sort.nameAsc",
  "name-desc": "sort.nameDesc",
  "margin-desc": "sort.marginDesc",
  "margin-asc": "sort.marginAsc",
  "stock-asc": "sort.stockAsc",
  "stock-desc": "sort.stockDesc",
  "price-desc": "sort.priceDesc",
  "price-asc": "sort.priceAsc",
} as const satisfies Record<ProductSortKey, string>;

/**
 * Tri appliqué par défaut : ordre alphabétique du nom du produit.
 *
 * Le tri par rentabilité est **proposé** (`margin-desc` / `margin-asc`), mais
 * n'est pas l'ordre par défaut : l'ordre alphabétique est l'ordre de lecture
 * naturel d'un catalogue.
 */
export const DEFAULT_PRODUCT_SORT: ProductSortKey = "name-asc";

/**
 * Vérifie qu'une valeur est une clé de tri connue — `FCT-501`.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la clé de tri est connue.
 */
export function isProductSortKey(value: string): value is ProductSortKey {
  return (PRODUCT_SORT_KEYS as readonly string[]).includes(value);
}

/**
 * Filtre de stock du catalogue produit — `FCT-501`, `RG-003`.
 *
 * - `all` : aucun filtre ;
 * - `low` : stock **non nul** et `≤ seuil d'alerte` (« stock limite ») ;
 * - `out` : stock nul (« rupture »).
 */
export const PRODUCT_STOCK_FILTERS = ["all", "low", "out"] as const;

/** Filtre de stock du catalogue produit — `FCT-501`. */
export type ProductStockFilter = (typeof PRODUCT_STOCK_FILTERS)[number];

/**
 * Correspondance filtre de stock → clé de traduction de son libellé
 * (namespace `products`).
 */
export const PRODUCT_STOCK_FILTER_LABEL_KEYS = {
  all: "filters.allStock",
  low: "filters.lowStock",
  out: "filters.outOfStock",
} as const satisfies Record<ProductStockFilter, string>;

/**
 * Vérifie qu'une valeur est un filtre de stock connu — `FCT-501`.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si le filtre est connu.
 */
export function isProductStockFilter(
  value: string,
): value is ProductStockFilter {
  return (PRODUCT_STOCK_FILTERS as readonly string[]).includes(value);
}
