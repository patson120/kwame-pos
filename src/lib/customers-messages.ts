/**
 * Vocabulaire d'erreur et journal d'audit du module **clients** —
 * `FCT-701`, `FCT-702`, `FCT-703`, `SEC-01`, décisions `D2`, `D3`, `D9` et
 * `D10` de l'architecte (sous-lot `P4.1`).
 *
 * Module **pur et partagé** (serveur + client) : il porte le vocabulaire
 * d'erreur, la correspondance code → **clé de traduction** et la **liste
 * blanche** des actions d'audit.
 *
 * ## Aucun code ne divulgue d'information sensible
 *
 * Les refus sont **explicites** (garde-fou d'interface attendu) et ne
 * contiennent jamais de donnée technique (clé étrangère, trace SQL,
 * hachage).
 */

/**
 * Codes d'erreur du module clients — `FCT-701`…`FCT-703`.
 */
export type CustomerErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission requise. */
  | "forbidden"
  /**
   * La requête a été **refusée par le middleware** avant d'atteindre la
   * Server Action : celle-ci ne renvoie alors aucun résultat, et l'interface
   * affiche ce refus de protocole — traduit (`FCT-105`, `SEC-05`).
   */
  | "access-denied"
  /** Le client visé n'existe pas. */
  | "not-found"
  /** Le nom du client est vide ou trop court. */
  | "invalid-name"
  /**
   * Le quartier saisi est trop long : le refus est **distinct** de celui du
   * nom, pour que le message ne désigne pas le mauvais champ.
   */
  | "invalid-address"
  /**
   * Le téléphone saisi n'est pas un **numéro camerounais** : la forme
   * canonique est 9 chiffres commençant par `6` ou `2` (`D3`).
   */
  | "invalid-phone"
  /**
   * Le téléphone **normalisé** est déjà porté par un autre client : deux
   * saisies du même numéro, dans deux formats différents, sont un
   * **doublon** (`D3`).
   */
  | "duplicate-phone"
  /** La langue préférée saisie n'est pas `FR` ou `EN`. */
  | "invalid-language"
  /** Le plafond de crédit saisi est invalide (négatif, illisible, hors borne). */
  | "invalid-credit-limit"
  /**
   * Le client porte un **historique** (ventes ou dettes) : sa suppression est
   * **refusée** (`D2`, précédent `FCT-601`).
   */
  | "has-history"
  /** Le nombre de points à convertir est invalide. */
  | "invalid-points"
  /** Le client ne porte **pas assez** de points pour la conversion demandée. */
  | "insufficient-points"
  /** La valeur du point de fidélité est invalide. */
  | "invalid-point-value"
  /** Échec inattendu. */
  | "unknown";

/**
 * Correspondance code d'erreur → clé de traduction (namespace `customers`).
 *
 * Les clés sont **relatives** au namespace `customers` : l'interface les
 * résout avec `useTranslations("customers")`.
 */
export const CUSTOMER_ERROR_MESSAGE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "access-denied": "errors.accessDenied",
  "not-found": "errors.notFound",
  "invalid-name": "errors.invalidName",
  "invalid-address": "errors.invalidAddress",
  "invalid-phone": "errors.invalidPhone",
  "duplicate-phone": "errors.duplicatePhone",
  "invalid-language": "errors.invalidLanguage",
  "invalid-credit-limit": "errors.invalidCreditLimit",
  "has-history": "errors.hasHistory",
  "invalid-points": "errors.invalidPoints",
  "insufficient-points": "errors.insufficientPoints",
  "invalid-point-value": "errors.invalidPointValue",
  unknown: "errors.unknown",
} as const satisfies Record<CustomerErrorCode, string>;

/**
 * Actions du journal d'audit tracées par le module clients — `SEC-01`,
 * `D10`.
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `CUSTOMER_CREATE` | Création d'un client |
 * | `CUSTOMER_UPDATE` | Modification d'un client (identité, plafond, points) |
 * | `CUSTOMER_DELETE` | Suppression d'un client — **ou refus** de suppression |
 * | `SETTINGS_UPDATE` | Modification des paramètres de la boutique |
 * | `DEBT_PAYMENT_RECORDED` | Encaissement d'un **remboursement de dette** (`FCT-704`, CDC v2.22) |
 *
 * ## La liste blanche est **stricte**
 *
 * Aucune autre action n'est écrite par ce sous-lot : le vocabulaire est
 * **figé** dans cette constante, et le journal d'audit est **append-only**
 * (`SEC-01`) — aucune route ni action ne permet de modifier ou de supprimer
 * une entrée.
 */
export const CUSTOMER_AUDIT_ACTIONS = {
  create: "CUSTOMER_CREATE",
  update: "CUSTOMER_UPDATE",
  delete: "CUSTOMER_DELETE",
  settingsUpdate: "SETTINGS_UPDATE",
  debtPayment: "DEBT_PAYMENT_RECORDED",
} as const;

/**
 * Action d'audit du module clients et paramètres.
 */
export type CustomerAuditAction =
  (typeof CUSTOMER_AUDIT_ACTIONS)[keyof typeof CUSTOMER_AUDIT_ACTIONS];

/**
 * Liste des actions d'audit autorisées — **liste blanche** (`D10`).
 */
export const CUSTOMER_AUDIT_ACTION_LIST: readonly CustomerAuditAction[] = [
  CUSTOMER_AUDIT_ACTIONS.create,
  CUSTOMER_AUDIT_ACTIONS.update,
  CUSTOMER_AUDIT_ACTIONS.delete,
  CUSTOMER_AUDIT_ACTIONS.settingsUpdate,
  CUSTOMER_AUDIT_ACTIONS.debtPayment,
];

/**
 * Motif du **refus** de suppression d'un client — `D10`.
 *
 * Le refus est **tracé** avec son motif : la trace dit *ce qui a empêché* la
 * suppression, et pas seulement *qui* a tenté l'opération.
 */
export type CustomerDeletionRefusalReason = "has-sales" | "has-debts";

/**
 * Résultat d'une Server Action du module clients.
 *
 * Le résultat ne porte **aucune** donnée sensible : uniquement un code
 * d'erreur applicatif, traduit par l'interface.
 */
export interface CustomerActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: CustomerErrorCode | null;
  /** Identifiant du client créé ou modifié (`null` si non pertinent). */
  readonly targetId: string | null;
}
