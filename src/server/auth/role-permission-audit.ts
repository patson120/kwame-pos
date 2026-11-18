import type { Prisma } from "@prisma/client";

import type { AppRole } from "./roles";
import type { Capability } from "./capabilities";

/**
 * Journal d'audit de la matrice des permissions — `FCT-118`, `SEC-01`.
 *
 * ## Actions tracées
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `ROLE_PERMISSION_UPDATE` | Octroi ou retrait **effectif** d'une permission |
 * | `ROLE_PERMISSION_UPDATE_REJECTED` | Modification **refusée** par le garde-fou d'auto-protection (`FCT-117`) |
 *
 * Les actions sont des **constantes** : elles ne sont jamais construites
 * dynamiquement et ne dépendent d'aucune saisie de l'utilisateur.
 *
 * ## Pourquoi deux actions — `FCT-117`, `FCT-118`
 *
 * Un refus et un octroi portent la **même liste blanche** de détails
 * (`{role, capability, granted}`, où `granted` est l'**état effectif** après
 * l'opération). C'est donc l'**action** qui distingue les deux natures
 * d'entrée : sans elle, une entrée de refus serait indiscernable d'une
 * entrée d'octroi — et le journal d'audit serait trompeur.
 *
 * ## Append-only — `SEC-01`
 *
 * Le journal est **strictement append-only** : ce module n'expose qu'une
 * opération d'**écriture** (`appendRolePermissionAuditEntry`). Aucune
 * fonction de mise à jour ni de suppression n'existe, et l'interface
 * n'expose aucun contrôle d'édition sur les entrées.
 *
 * ## Aucun secret dans le journal
 *
 * Le contenu de `details` est construit à partir de **trois** champs, et
 * rien d'autre : ni nom de compte, ni adresse e-mail, ni secret d'aucune
 * sorte ne peut donc y figurer.
 */

/** Actions du journal d'audit de la matrice des permissions — `FCT-118`. */
export const ROLE_PERMISSION_AUDIT_ACTIONS = {
  /** Octroi ou retrait effectif d'une permission. */
  UPDATE: "ROLE_PERMISSION_UPDATE",
  /** Refus d'une modification par le garde-fou d'auto-protection. */
  REJECTED: "ROLE_PERMISSION_UPDATE_REJECTED",
} as const;

/** Action du journal d'audit de la matrice des permissions. */
export type RolePermissionAuditAction =
  (typeof ROLE_PERMISSION_AUDIT_ACTIONS)[keyof typeof ROLE_PERMISSION_AUDIT_ACTIONS];

/** Liste des actions du journal, pour filtrage et affichage. */
export const ROLE_PERMISSION_AUDIT_ACTION_LIST: readonly RolePermissionAuditAction[] =
  [
    ROLE_PERMISSION_AUDIT_ACTIONS.UPDATE,
    ROLE_PERMISSION_AUDIT_ACTIONS.REJECTED,
  ];

/**
 * Vérifie qu'une chaîne est une action du journal de la matrice.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est une action connue.
 */
export function isRolePermissionAuditAction(
  value: string,
): value is RolePermissionAuditAction {
  return (ROLE_PERMISSION_AUDIT_ACTION_LIST as readonly string[]).includes(value);
}

/**
 * Détail d'une entrée du journal — **liste blanche** de trois champs.
 */
export interface RolePermissionAuditDetails {
  /** Rôle dont la permission a été modifiée. */
  readonly role: AppRole;
  /** Permission concernée. */
  readonly capability: Capability;
  /** État effectif de la permission après l'opération. */
  readonly granted: boolean;
}

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une entrée.
 *
 * @param details Détail de l'action (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildRolePermissionAuditDetails(
  details: RolePermissionAuditDetails,
): string {
  return JSON.stringify({
    role: details.role,
    capability: details.capability,
    granted: details.granted,
  });
}

/**
 * Ajoute une entrée au journal — **append-only** (`SEC-01`).
 *
 * L'écriture passe par le client de transaction fourni par l'appelant :
 * l'entrée de journal est donc **atomique** avec l'écriture métier qu'elle
 * trace (une modification de la matrice qui n'écrirait pas son entrée de
 * journal serait **annulée** par le rollback).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de l'action.
 * @param action Action tracée (octroi/retrait ou refus).
 * @param details Détail de l'action (liste blanche, sans secret).
 */
export async function appendRolePermissionAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: RolePermissionAuditAction,
  details: RolePermissionAuditDetails,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      details: buildRolePermissionAuditDetails(details),
    },
  });
}
