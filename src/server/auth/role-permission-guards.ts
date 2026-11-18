import { isAppRole, type AppRole } from "./roles";
import { isCapability, type Capability } from "./capabilities";

/**
 * Garde-fous de la matrice rôle → permission — `FCT-117`.
 *
 * Module **pur** : aucune base de données, aucun effet de bord. Les décisions
 * sont donc testables unitairement et **appliquées côté serveur** — l'UI
 * n'est qu'un reflet de ces règles, jamais leur garde-fou.
 *
 * ## Règles
 *
 * 1. **Droit de modification** : la matrice est modifiée par l'`ADMIN`
 *    porteur de la permission `users` (`FCT-115`, `FCT-119`). Aucun autre
 *    rôle ne peut l'éditer, même s'il détient la permission `users` : la
 *    matrice est la définition des droits de toute l'application, son
 *    édition ne peut donc pas être déléguée à un rôle subalterne.
 * 2. **Auto-protection** (`FCT-117`) : les permissions sont portées par le
 *    **rôle**, non par les comptes. Retirer `management` ou `users` au rôle
 *    `ADMIN` priverait **tous** les administrateurs de l'administration et de
 *    la gestion des comptes : l'application deviendrait ingérable. La
 *    modification est donc **refusée**, avec un motif explicite.
 * 3. Les rôles `MANAGER` et `CASHIER` ne sont **pas** constraintés : le
 *    gerant d'une boutique doit pouvoir adapter les droits de son personnel.
 */

/** Motif de refus d'un garde-fou de la matrice. */
export type RolePermissionGuardFailure =
  | "forbidden"
  | "last-admin-permission"
  | "invalid-input";

/**
 * Décision d'un garde-fou.
 */
export interface RolePermissionGuardDecision {
  /** `true` si l'opération est autorisée. */
  readonly allowed: boolean;
  /** Motif du refus, `null` si l'opération est autorisée. */
  readonly failure: RolePermissionGuardFailure | null;
}

/** Décision d'autorisation. */
const ALLOWED: RolePermissionGuardDecision = { allowed: true, failure: null };

/**
 * Permissions que le rôle `ADMIN` doit **toujours** conserver — `FCT-117`.
 *
 * - `management` : accès à l'administration (`/admin/*`), validations ;
 * - `users` : gestion des utilisateurs / employés (écriture).
 *
 * Sans les **deux**, aucun administrateur ne pourrait administrer l'application
 * ni ses comptes : le refus est donc systématique.
 */
export const PROTECTED_ADMIN_CAPABILITIES: readonly Capability[] = [
  "management",
  "users",
];

/**
 * Indique si un acteur peut éditer la matrice des permissions.
 *
 * @param role Rôle de l'acteur.
 * @param capabilities Permissions portées par la session de l'acteur.
 * @returns `true` si l'acteur est un `ADMIN` porteur de `users`.
 */
export function canEditRoleMatrix(
  role: AppRole,
  capabilities: readonly Capability[],
): boolean {
  return role === "ADMIN" && capabilities.includes("users");
}

/**
 * Vérifie qu'un acteur peut éditer la matrice des permissions.
 *
 * @param role Rôle de l'acteur.
 * @param capabilities Permissions portées par la session de l'acteur.
 * @returns La décision du garde-fou.
 */
export function checkCanEditRoleMatrix(
  role: AppRole,
  capabilities: readonly Capability[],
): RolePermissionGuardDecision {
  return canEditRoleMatrix(role, capabilities)
    ? ALLOWED
    : { allowed: false, failure: "forbidden" };
}

/**
 * Paramètres du garde-fou d'auto-protection.
 */
export interface AdminProtectionParams {
  /** Rôle visé par la modification. */
  readonly role: AppRole;
  /** Permission visée par la modification. */
  readonly capability: Capability;
  /** État demandé pour la permission (`true` : accordée). */
  readonly requestedGranted: boolean;
  /** État actuellement enregistré pour cette permission. */
  readonly currentGranted: boolean;
}

/**
 * Vérifie que la modification ne prive pas l'`ADMIN` de ses droits vitaux.
 *
 * @param params Paramètres du garde-fou.
 * @returns La décision du garde-fou.
 */
export function checkAdminProtection(
  params: AdminProtectionParams,
): RolePermissionGuardDecision {
  if (params.role !== "ADMIN") {
    return ALLOWED;
  }

  if (params.requestedGranted) {
    return ALLOWED;
  }

  if (!PROTECTED_ADMIN_CAPABILITIES.includes(params.capability)) {
    return ALLOWED;
  }

  // Le retrait est refusé : l'application deviendrait ingérable.
  return { allowed: false, failure: "last-admin-permission" };
}

/**
 * Vérifie qu'une saisie de la matrice est exploitable.
 *
 * @param role Rôle saisi.
 * @param capability Permission saisie.
 * @returns La décision du garde-fou.
 */
export function checkRoleCapabilityInput(
  role: unknown,
  capability: unknown,
): RolePermissionGuardDecision {
  if (!isAppRole(role) || !isCapability(capability)) {
    return { allowed: false, failure: "invalid-input" };
  }

  return ALLOWED;
}
