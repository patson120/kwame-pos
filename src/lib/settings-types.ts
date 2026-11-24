/**
 * Types et vocabulaire du module **paramètres de la boutique** —
 * `FCT-702`, `§1.3`, décision `D4` de l'architecte (sous-lot `P4.1`).
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des
 * types, des listes de constantes et la correspondance code → **clé de
 * traduction**.
 */

/**
 * Codes d'erreur du module paramètres — `FCT-702`.
 */
export type SettingsErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission `settings`. */
  | "forbidden"
  /**
   * La requête a été **refusée par le middleware** avant d'atteindre la
   * Server Action (`FCT-105`, `SEC-05`).
   */
  | "access-denied"
  /** Le nom de la boutique est vide ou trop court. */
  | "invalid-shop-name"
  /** Le quartier saisi est trop long. */
  | "invalid-shop-area"
  /**
   * Le téléphone de la boutique n'est **pas** un numéro client : il n'est
   * soumis à **aucune** contrainte d'unicité. Il est **validé à part**
   * (`C2`) : `null` s'il n'est pas renseigné, un numéro camerounais
   * canonique, ou le **repère masqué du CDC** (`6XX XXX XXX`).
   */
  | "invalid-shop-phone"
  /**
   * La valeur du point de fidélité est invalide : elle doit être un entier
   * **au moins égal à 1** (`D4`).
   */
  | "invalid-point-value"
  /** Échec inattendu. */
  | "unknown";

/**
 * Correspondance code d'erreur → clé de traduction (namespace `settings`).
 */
export const SETTINGS_ERROR_MESSAGE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "access-denied": "errors.accessDenied",
  "invalid-shop-name": "errors.invalidShopName",
  "invalid-shop-area": "errors.invalidShopArea",
  "invalid-shop-phone": "errors.invalidShopPhone",
  "invalid-point-value": "errors.invalidPointValue",
  unknown: "errors.unknown",
} as const satisfies Record<SettingsErrorCode, string>;

/**
 * Paramètres de la boutique affichés à l'écran — `FCT-702`, `§1.3`.
 */
export interface ShopSettingsView {
  /** Nom de la boutique. */
  readonly shopName: string;
  /** Quartier de la boutique (`null` si non renseigné). */
  readonly shopArea: string | null;
  /**
   * Téléphone de la boutique (`null` si non renseigné).
   *
   * Il sert au lien `wa.me` du **reçu** (`B12`) : un numéro réel y est
   * attendu au format **canonique** camerounais (`D4`). La valeur du seed
   * (`6XX XXX XXX`) est le **repère masqué** du CDC (`C2`) : elle vaut
   * « non configuré » et ne produit **aucun** lien de partage.
   */
  readonly shopPhone: string | null;
  /** Valeur d'un point de fidélité, en FCFA (`FCT-702`). */
  readonly loyaltyPointValue: number;
  /** Devise de la boutique (non modifiable par cet écran). */
  readonly currency: string;
  /** Date de dernière mise à jour (format ISO). */
  readonly updatedAt: string;
}

/**
 * Saisie **brute** du formulaire de paramètres.
 */
export interface RawShopSettingsInput {
  /** Nom de la boutique. */
  readonly shopName: string;
  /** Quartier de la boutique. */
  readonly shopArea: string;
  /** Téléphone de la boutique. */
  readonly shopPhone: string;
  /** Valeur d'un point de fidélité, en FCFA. */
  readonly loyaltyPointValue: string;
}

/**
 * Paramètres **normalisés** — prêts à être écrits.
 */
export interface NormalizedShopSettings {
  /** Nom de la boutique (non vide). */
  readonly shopName: string;
  /** Quartier de la boutique (`null` si vide). */
  readonly shopArea: string | null;
  /** Téléphone canonique, repère du CDC conservé tel quel (`null` si vide). */
  readonly shopPhone: string | null;
  /** Valeur d'un point de fidélité (entier ≥ 1). */
  readonly loyaltyPointValue: number;
}

/**
 * Résultat de la validation des paramètres.
 */
export type ShopSettingsValidationResult =
  | { readonly ok: true; readonly value: NormalizedShopSettings }
  | { readonly ok: false; readonly code: SettingsErrorCode };

/**
 * Résultat d'une Server Action de paramètres.
 */
export interface SettingsActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: SettingsErrorCode | null;
}
