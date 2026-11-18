import type { AppRole } from "@/server/auth/permissions";
import type { UserErrorCode } from "@/lib/user-messages";

/**
 * Garde-fous d'auto-protection — `FCT-112`.
 *
 * Module **pur** : aucune base de données, aucun effet de bord. Les décisions
 * sont donc testables unitairement, et **appliquées côté serveur** — l'UI
 * n'est qu'un reflet de ces règles, jamais leur garde-fou.
 *
 * ## Règles
 *
 * 1. Seuls les **`ADMIN`** modifient des comptes : le `MANAGER` dispose d'un
 *    accès **en lecture seule** (`FCT-112`).
 * 2. Un `ADMIN` ne peut pas **désactiver son propre compte** : un
 *    administrateur ne doit pas pouvoir se verrouiller hors de l'application.
 * 3. Le rôle `ADMIN` ne peut pas être retiré au **dernier administrateur
 *    actif**, et ce dernier administrateur ne peut pas être désactivé : sinon
 *    plus personne ne pourrait administrer l'application.
 * 4. La **réactivation** d'un compte désactivé est toujours autorisée pour un
 *    `ADMIN` : elle **augmente** le nombre d'administrateurs actifs et ne
 *    peut donc pas contourner le garde-fou « dernier `ADMIN` ». Elle est en
 *    revanche refusée à un `MANAGER` (règle 1) et sans objet si le compte est
 *    déjà actif.
 */

/** Motif de refus d'un garde-fou. */
export type GuardFailure =
  | "forbidden"
  | "self-deactivation"
  | "last-admin"
  | "already-active";

/**
 * Décision d'un garde-fou.
 */
export interface GuardDecision {
  /** `true` si l'opération est autorisée. */
  readonly allowed: boolean;
  /** Motif du refus, `null` si l'opération est autorisée. */
  readonly failure: GuardFailure | null;
}

/** Décision d'autorisation. */
const ALLOWED: GuardDecision = { allowed: true, failure: null };

/**
 * Indique si un rôle peut modifier des comptes.
 *
 * @param role Rôle de l'acteur.
 * @returns `true` si le rôle est `ADMIN`.
 */
export function canManageUsers(role: AppRole): boolean {
  return role === "ADMIN";
}

/**
 * Vérifie qu'un acteur dispose du droit de modifier des comptes.
 *
 * @param role Rôle de l'acteur.
 * @returns La décision du garde-fou.
 */
export function checkCanManageUsers(role: AppRole): GuardDecision {
  return canManageUsers(role) ? ALLOWED : { allowed: false, failure: "forbidden" };
}

/**
 * Vérifie qu'un acteur ne désactive pas son propre compte.
 *
 * @param actorId Identifiant de l'acteur.
 * @param targetId Identifiant du compte visé.
 * @returns La décision du garde-fou.
 */
export function checkSelfDeactivation(
  actorId: string,
  targetId: string,
): GuardDecision {
  if (actorId === targetId) {
    return { allowed: false, failure: "self-deactivation" };
  }

  return ALLOWED;
}

/**
 * Paramètres du garde-fou « dernier administrateur actif ».
 */
export interface LastAdminParams {
  /** `true` si le compte visé est un administrateur **actif**. */
  readonly targetIsActiveAdmin: boolean;
  /** Nombre d'autres administrateurs **actifs** dans l'application. */
  readonly otherActiveAdminCount: number;
}

/**
 * Vérifie qu'un administrateur actif n'est pas le dernier.
 *
 * Le garde-fou s'applique aux deux opérations qui supprimeraient le dernier
 * administrateur : le **retrait du rôle `ADMIN`** et la **désactivation** du
 * compte.
 *
 * @param params Paramètres du garde-fou.
 * @returns La décision du garde-fou.
 */
export function checkLastAdmin(params: LastAdminParams): GuardDecision {
  if (!params.targetIsActiveAdmin) {
    return ALLOWED;
  }

  if (params.otherActiveAdminCount > 0) {
    return ALLOWED;
  }

  return { allowed: false, failure: "last-admin" };
}

/**
 * Convertit un motif de refus en code d'erreur applicatif.
 *
 * @param failure Motif du refus.
 * @returns Le code d'erreur correspondant.
 */
export function guardFailureToErrorCode(failure: GuardFailure): UserErrorCode {
  switch (failure) {
    case "forbidden":
      return "forbidden";
    case "self-deactivation":
      return "self-deactivation";
    case "last-admin":
      return "last-admin";
    case "already-active":
      return "already-active";
  }
}

/**
 * Vérifie qu'une réactivation a un objet — `FCT-107`.
 *
 * Un compte déjà actif ne peut pas être « réactivé » : la demande est sans
 * objet et est refusée (idempotence explicite plutôt qu'écriture inutile
 * dans le journal d'audit).
 *
 * @param targetIsActive `true` si le compte visé est déjà actif.
 * @returns La décision du garde-fou.
 */
export function checkReactivation(targetIsActive: boolean): GuardDecision {
  if (targetIsActive) {
    return { allowed: false, failure: "already-active" };
  }

  return ALLOWED;
}
