import type { AppRole } from "@/server/auth/permissions";
import type { Capability } from "@/server/auth/capabilities";
import {
  ROLE_PERMISSION_AUDIT_ACTIONS,
  type RolePermissionAuditAction,
} from "@/server/auth/role-permission-audit";

/**
 * Codes d'erreur et clés de traduction du module « permissions de rôle » —
 * `FCT-114` → `FCT-119`.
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
 * | `forbidden` | Action réservée à l'`ADMIN` porteur de `users` (`FCT-119`) |
 * | `invalid-input` | Rôle ou permission inconnu du catalogue (`FCT-114`) |
 * | `last-admin-permission` | Retrait de `management`/`users` au rôle `ADMIN` refusé (`FCT-117`) |
 * | `unknown` | Échec inattendu |
 */

/** Codes d'erreur du module de gestion des permissions de rôle. */
export type RolePermissionErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "invalid-input"
  | "last-admin-permission"
  | "unknown";

/**
 * Résultat d'une Server Action de la matrice des permissions.
 *
 * Le résultat ne porte **jamais** de donnée sensible : il ne contient qu'un
 * code d'erreur applicatif, traduit par l'interface.
 */
export interface RolePermissionActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: RolePermissionErrorCode | null;
}

/**
 * Correspondance code d'erreur → clé de traduction (namespace `roles`).
 */
export const ROLE_PERMISSION_ERROR_MESSAGE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "invalid-input": "errors.invalidInput",
  "last-admin-permission": "errors.lastAdminPermission",
  unknown: "errors.unknown",
} as const satisfies Record<RolePermissionErrorCode, string>;

/**
 * Matrice des permissions telle qu'affichée par l'interface : pour chaque
 * rôle, les permissions **accordées**.
 */
export type RoleCapabilityMatrixView = Readonly<
  Record<AppRole, readonly Capability[]>
>;

/**
 * Routes concernées par chaque permission — rattachement **structurel**
 * (§16.11), affiché en lecture seule pour que l'`ADMIN` comprenne l'effet de
 * chaque case.
 */
export type CapabilityRoutesView = Readonly<
  Record<Capability, readonly string[]>
>;

/**
 * Entrée du journal d'audit de la matrice, prête pour l'affichage.
 */
export interface RoleAuditEntryView {
  /** Identifiant de l'entrée. */
  readonly id: string;
  /**
   * Action tracée : octroi/retrait effectif ou refus du garde-fou
   * (`FCT-117`, `FCT-118`).
   */
  readonly action: RolePermissionAuditAction;
  /** Horodatage formaté dans la langue active. */
  readonly createdAtLabel: string;
  /** Nom de l'auteur de l'action. */
  readonly actorName: string;
  /** Rôle concerné (`null` si l'entrée est illisible). */
  readonly role: AppRole | null;
  /** Permission concernée (`null` si l'entrée est illisible). */
  readonly capability: Capability | null;
  /** État effectif de la permission (`null` si l'entrée est illisible). */
  readonly granted: boolean | null;
}

/**
 * Correspondance permission métier → clé de traduction de son libellé
 * (namespace `roles`).
 */
export const ROLE_CAPABILITY_LABEL_KEYS = {
  checkout: "capabilities.checkout",
  debts: "capabilities.debts",
  stock: "capabilities.stock",
  purchases: "capabilities.purchases",
  discounts: "capabilities.discounts",
  cashClose: "capabilities.cashClose",
  reports: "capabilities.reports",
  management: "capabilities.management",
  users: "capabilities.users",
  settings: "capabilities.settings",
  cashRegisters: "capabilities.cashRegisters",
} as const satisfies Record<Capability, string>;

/**
 * Correspondance permission métier → clé de traduction de la description de
 * son droit métier (namespace `roles`).
 */
export const ROLE_CAPABILITY_DESCRIPTION_KEYS = {
  checkout: "capabilityDescriptions.checkout",
  debts: "capabilityDescriptions.debts",
  stock: "capabilityDescriptions.stock",
  purchases: "capabilityDescriptions.purchases",
  discounts: "capabilityDescriptions.discounts",
  cashClose: "capabilityDescriptions.cashClose",
  reports: "capabilityDescriptions.reports",
  management: "capabilityDescriptions.management",
  users: "capabilityDescriptions.users",
  settings: "capabilityDescriptions.settings",
  cashRegisters: "capabilityDescriptions.cashRegisters",
} as const satisfies Record<Capability, string>;

/**
 * Clé de traduction de l'**état** d'une entrée du journal (namespace
 * `roles`).
 */
export type RolePermissionAuditStateKey =
  | "audit.granted"
  | "audit.revoked"
  | "audit.rejected";

/**
 * Détermine l'état affiché d'une entrée du journal.
 *
 * L'**action** distingue un octroi ou un retrait d'un **refus** : le journal
 * ne peut donc pas présenter un refus comme un accord (`FCT-117`). L'état
 * effectif (`granted`) n'est lu que pour les opérations **effectives**.
 *
 * @param action Action tracée.
 * @param granted État effectif de la permission (`null` si illisible).
 * @returns La clé de traduction de l'état.
 */
export function rolePermissionAuditStateKey(
  action: RolePermissionAuditAction,
  granted: boolean | null,
): RolePermissionAuditStateKey {
  if (action === ROLE_PERMISSION_AUDIT_ACTIONS.REJECTED) {
    return "audit.rejected";
  }

  return granted === true ? "audit.granted" : "audit.revoked";
}

/**
 * Correspondance rôle applicatif → clé de traduction de son libellé
 * (namespace `roles`).
 */
export const ROLE_LABEL_KEYS = {
  ADMIN: "roleLabels.ADMIN",
  MANAGER: "roleLabels.MANAGER",
  CASHIER: "roleLabels.CASHIER",
} as const satisfies Record<AppRole, string>;
