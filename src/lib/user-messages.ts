import type { AppRole } from "@/server/auth/permissions";
import type { UserAuditAction } from "@/lib/user-types";

/**
 * Codes d'erreur du module de gestion des utilisateurs — `FCT-107`…`FCT-113`.
 *
 * Module **pur et partagé** (serveur + client) : il ne dépend ni de Prisma,
 * ni de `next-auth`, ni de `next/headers`. Il porte le vocabulaire d'erreur
 * du module et la correspondance code → **clé de traduction**, afin que
 * l'interface affiche un message traduit (`I18N-03`) sans jamais connaître la
 * logique métier.
 *
 * ## Codes
 *
 * | Code | Signification |
 * | :--- | :--- |
 * | `unauthenticated` | Session absente ou expirée |
 * | `forbidden` | Action réservée à l'`ADMIN` (`FCT-112`) |
 * | `invalid-name` | Nom invalide |
 * | `invalid-email` | Adresse e-mail mal formée |
 * | `invalid-phone` | Numéro de téléphone mal formé |
 * | `invalid-role` | Rôle inconnu |
 * | `invalid-language` | Langue inconnue |
 * | `invalid-pin` | Code PIN hors format (4 à 6 chiffres) |
 * | `invalid-password` | Mot de passe trop court (< 8 caractères) |
 * | `password-not-allowed` | Mot de passe réservé aux rôles `ADMIN`/`MANAGER` (`FCT-109`) |
 * | `not-found` | Compte inexistant |
 * | `duplicate-email` | Adresse e-mail déjà utilisée (`FCT-107`) |
 * | `self-deactivation` | Auto-désactivation refusée (`FCT-112`) |
 * | `last-admin` | Rôle `ADMIN` retiré au dernier administrateur actif (`FCT-112`) |
 * | `already-inactive` | Compte déjà désactivé |
 * | `already-active` | Compte déjà actif (réactivation sans objet) |
 * | `password-required` | Rôle cible exigeant un mot de passe, aucun fourni (`FCT-109`) |
 * | `unknown` | Échec inattendu |
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus de garde-fou
 * sont explicites (c'est le comportement attendu d'un garde-fou d'interface),
 * les échecs d'authentification restent génériques.
 */

/** Codes d'erreur du module de gestion des utilisateurs. */
export type UserErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "invalid-name"
  | "invalid-email"
  | "invalid-phone"
  | "invalid-role"
  | "invalid-language"
  | "invalid-pin"
  | "invalid-password"
  | "password-not-allowed"
  | "not-found"
  | "duplicate-email"
  | "self-deactivation"
  | "last-admin"
  | "already-inactive"
  | "already-active"
  | "password-required"
  | "unknown";

/**
 * Résultat d'une Server Action de gestion des utilisateurs.
 *
 * Le résultat ne porte **jamais** de donnée sensible : ni PIN, ni mot de
 * passe, ni hachage (`FCT-107`, `FCT-108`, `FCT-109`). Il ne contient qu'un
 * code d'erreur applicatif, traduit par l'interface.
 */
export interface UserActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: UserErrorCode | null;
}

/**
 * Correspondance code d'erreur → clé de traduction (namespace `users`).
 *
 * Les clés sont **relatives** au namespace `users` : l'interface les résout
 * avec `useTranslations("users")`.
 */
export const USER_ERROR_MESSAGE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "invalid-name": "errors.invalidName",
  "invalid-email": "errors.invalidEmail",
  "invalid-phone": "errors.invalidPhone",
  "invalid-role": "errors.invalidRole",
  "invalid-language": "errors.invalidLanguage",
  "invalid-pin": "errors.invalidPin",
  "invalid-password": "errors.invalidPassword",
  "password-not-allowed": "errors.passwordNotAllowed",
  "not-found": "errors.notFound",
  "duplicate-email": "errors.duplicateEmail",
  "self-deactivation": "errors.selfDeactivation",
  "last-admin": "errors.lastAdmin",
  "already-inactive": "errors.alreadyInactive",
  "already-active": "errors.alreadyActive",
  "password-required": "errors.passwordRequired",
  unknown: "errors.unknown",
} as const satisfies Record<UserErrorCode, string>;

/**
 * Correspondance rôle applicatif → clé de traduction de son libellé
 * (namespace `users`).
 */
export const USER_ROLE_LABEL_KEYS = {
  ADMIN: "roles.ADMIN",
  MANAGER: "roles.MANAGER",
  CASHIER: "roles.CASHIER",
} as const satisfies Record<AppRole, string>;

/**
 * Correspondance langue de profil → clé de traduction de son libellé
 * (namespace `users`).
 */
export const USER_LANGUAGE_LABEL_KEYS = {
  FR: "languages.FR",
  EN: "languages.EN",
} as const satisfies Record<"FR" | "EN", string>;

/**
 * Correspondance action du journal d'audit → clé de traduction de son
 * libellé (namespace `users`).
 */
export const USER_AUDIT_ACTION_LABEL_KEYS = {
  USER_CREATE: "audit.actions.USER_CREATE",
  USER_UPDATE: "audit.actions.USER_UPDATE",
  USER_DEACTIVATE: "audit.actions.USER_DEACTIVATE",
  USER_REACTIVATE: "audit.actions.USER_REACTIVATE",
  USER_PIN_RESET: "audit.actions.USER_PIN_RESET",
  USER_PASSWORD_RESET: "audit.actions.USER_PASSWORD_RESET",
} as const satisfies Record<UserAuditAction, string>;
