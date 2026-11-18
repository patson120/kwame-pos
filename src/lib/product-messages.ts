/**
 * Vocabulaire d'erreur et d'audit du module produits — `FCT-501`, `FCT-502`,
 * `SEC-01`.
 *
 * Module **pur et partagé** (serveur + client) : il ne dépend ni de Prisma,
 * ni de `next-auth`, ni de `next/headers`. Il porte le vocabulaire d'erreur du
 * module et la correspondance code → **clé de traduction**, afin que
 * l'interface affiche un message traduit (`I18N-03`) sans jamais connaître la
 * logique métier.
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * explicites (c'est le comportement attendu d'un garde-fou d'interface) et ne
 * contiennent jamais de donnée technique (clé étrangère, trace SQL, hachage).
 */

/** Codes d'erreur du module produits — `FCT-502`. */
export type ProductErrorCode =
  | "unauthenticated"
  | "forbidden"
  /**
   * La requête a été **refusée par le middleware** avant d'atteindre la
   * Server Action : celle-ci ne renvoie alors aucun résultat, et l'interface
   * affiche ce refus de protocole — traduit (`FCT-105`, `SEC-05`).
   */
  | "access-denied"
  | "not-found"
  | "invalid-name"
  | "invalid-barcode"
  | "duplicate-barcode"
  | "invalid-category"
  | "invalid-unit"
  | "invalid-cost-price"
  | "invalid-sell-price"
  | "invalid-wholesale-price"
  | "invalid-wholesale-min-qty"
  | "wholesale-inconsistent"
  | "invalid-alert-threshold"
  | "invalid-visual"
  | "invalid-pack-size"
  | "invalid-child"
  | "pack-incomplete"
  | "used-as-child"
  | "has-history"
  | "unknown";

/**
 * Correspondance code d'erreur → clé de traduction (namespace `products`).
 *
 * Les clés sont **relatives** au namespace `products` : l'interface les résout
 * avec `useTranslations("products")`.
 */
export const PRODUCT_ERROR_MESSAGE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "access-denied": "errors.accessDenied",
  "not-found": "errors.notFound",
  "invalid-name": "errors.invalidName",
  "invalid-barcode": "errors.invalidBarcode",
  "duplicate-barcode": "errors.duplicateBarcode",
  "invalid-category": "errors.invalidCategory",
  "invalid-unit": "errors.invalidUnit",
  "invalid-cost-price": "errors.invalidCostPrice",
  "invalid-sell-price": "errors.invalidSellPrice",
  "invalid-wholesale-price": "errors.invalidWholesalePrice",
  "invalid-wholesale-min-qty": "errors.invalidWholesaleMinQty",
  "wholesale-inconsistent": "errors.wholesaleInconsistent",
  "invalid-alert-threshold": "errors.invalidAlertThreshold",
  "invalid-visual": "errors.invalidVisual",
  "invalid-pack-size": "errors.invalidPackSize",
  "invalid-child": "errors.invalidChild",
  "pack-incomplete": "errors.packIncomplete",
  "used-as-child": "errors.usedAsChild",
  "has-history": "errors.hasHistory",
  unknown: "errors.unknown",
} as const satisfies Record<ProductErrorCode, string>;

/**
 * Résultat d'une Server Action de gestion du catalogue produit.
 *
 * Le résultat ne porte **aucune** donnée sensible : uniquement un code
 * d'erreur applicatif, traduit par l'interface.
 */
export interface ProductActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: ProductErrorCode | null;
}

/**
 * Actions du journal d'audit tracées par le module produits — `SEC-01`.
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `PRODUCT_CREATE` | Création d'un produit |
 * | `PRODUCT_UPDATE` | Modification d'un produit (champs non tarifaires) |
 * | `PRICE_CHANGE` | Modification d'un prix (achat, vente, gros) |
 * | `PRODUCT_DELETE` | Suppression d'un produit |
 *
 * `PRICE_CHANGE` est **explicitement prévue** par le commentaire du modèle
 * `AuditLog` (§12) : toute modification de prix est donc tracée **une ligne
 * par prix modifié**, avec l'ancien et le nouveau montant.
 *
 * Ces valeurs sont **constantes et documentées** : elles constituent le
 * vocabulaire du journal et ne sont jamais construites dynamiquement.
 */
export const PRODUCT_AUDIT_ACTIONS = {
  /** Création d'un produit. */
  CREATE: "PRODUCT_CREATE",
  /** Modification d'un produit. */
  UPDATE: "PRODUCT_UPDATE",
  /** Modification d'un prix. */
  PRICE_CHANGE: "PRICE_CHANGE",
  /** Suppression d'un produit. */
  DELETE: "PRODUCT_DELETE",
} as const;

/** Action du journal d'audit du module produits. */
export type ProductAuditAction =
  (typeof PRODUCT_AUDIT_ACTIONS)[keyof typeof PRODUCT_AUDIT_ACTIONS];
