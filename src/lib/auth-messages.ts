/**
 * Catalogue des codes d'erreur d'authentification et correspondance avec les
 * clés de traduction — `FCT-101`, `FCT-102`, `I18N-01`, `I18N-03`.
 * Module **pur** et **partagé** (serveur + client) : il ne dépend ni de
 * `next-auth`, ni de Prisma, ni de `next/headers`.
 *
 * ## Codes
 *
 * | Code | Signification | Message utilisateur |
 * | :--- | :--- | :--- |
 * | `invalid-input` | Format de saisie refusé | `errors.validation` |
 * | `invalid-pin` | Code PIN inconnu ou incorrect | `auth.invalidPin` |
 * | `invalid-credentials` | E-mail ou mot de passe incorrect | `auth.invalidCredentials` |
 * | `rate-limited` | Trop de tentatives | `auth.tooManyAttempts` |
 * | `inactive-account` | Compte désactivé | `auth.accountLocked` |
 * | `unauthenticated` | Session absente ou expirée | `errors.unauthorized` |
 * | `unknown` | Erreur inattendue | `errors.generic` |
 *
 * Les messages de connexion sont **génériques** : ils ne révèlent jamais si
 * une adresse e-mail existe, ni si c'est le mot de passe qui est faux.
 */

import type { AppRole } from "@/server/auth/permissions";

/** Codes d'erreur d'authentification. */
export type AuthErrorCode =
  | "invalid-input"
  | "invalid-pin"
  | "invalid-credentials"
  | "rate-limited"
  | "inactive-account"
  | "unauthenticated"
  | "unknown";

/**
 * Clé de traduction associée à chaque code d'erreur, hors
 * `rate-limited` (dont le message comporte le délai de réessai, passé en
 * variable ICU).
 */
export type AuthErrorMessageKey =
  | "errors.validation"
  | "auth.invalidPin"
  | "auth.invalidCredentials"
  | "auth.accountLocked"
  | "errors.unauthorized"
  | "errors.generic";

/**
 * Correspondance code d'erreur → clé de traduction.
 *
 * `rate-limited` en est absent : son message est rendu séparément avec la
 * variable `{seconds}` (délai avant nouvel essai).
 */
export const AUTH_ERROR_MESSAGE_KEYS: Readonly<
  Record<Exclude<AuthErrorCode, "rate-limited">, AuthErrorMessageKey>
> = {
  "invalid-input": "errors.validation",
  "invalid-pin": "auth.invalidPin",
  "invalid-credentials": "auth.invalidCredentials",
  "inactive-account": "auth.accountLocked",
  unauthenticated: "errors.unauthorized",
  unknown: "errors.generic",
};

/** Clé de traduction du libellé d'un rôle. */
export type RoleLabelKey =
  | "common.role.admin"
  | "common.role.manager"
  | "common.role.cashier";

/**
 * Correspondance rôle applicatif → clé de traduction de son libellé.
 *
 * @see `src/server/auth/permissions.ts` — `AppRole`.
 */
export const ROLE_LABEL_KEYS: Readonly<Record<AppRole, RoleLabelKey>> = {
  ADMIN: "common.role.admin",
  MANAGER: "common.role.manager",
  CASHIER: "common.role.cashier",
};

/**
 * Traduit un code d'erreur Auth.js en code d'erreur applicatif.
 *
 * @param code Code porté par l'erreur `CredentialsSignin`.
 * @returns Le code applicatif correspondant.
 */
export function toAuthErrorCode(code: string): AuthErrorCode {
  switch (code) {
    case "invalid-input":
      return "invalid-input";
    case "invalid-pin":
      return "invalid-pin";
    case "invalid-credentials":
      return "invalid-credentials";
    case "rate-limited":
      return "rate-limited";
    case "inactive-account":
      return "inactive-account";
    default:
      return "unknown";
  }
}
