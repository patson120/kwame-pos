import { prisma } from "@/lib/db";
import type {
  RolePermissionActionResult,
  RolePermissionErrorCode,
} from "@/lib/role-messages";

import {
  defaultCapabilitiesFor,
  isCapability,
  type Capability,
} from "./capabilities";
import { APP_ROLES, isAppRole, type AppRole } from "./roles";
import {
  appendRolePermissionAuditEntry,
  ROLE_PERMISSION_AUDIT_ACTIONS,
  ROLE_PERMISSION_AUDIT_ACTION_LIST,
  isRolePermissionAuditAction,
  type RolePermissionAuditAction,
} from "./role-permission-audit";
import {
  checkAdminProtection,
  checkCanEditRoleMatrix,
} from "./role-permission-guards";

/**
 * Service de la matrice rôle → permission — `FCT-114` → `FCT-118`.
 *
 * ## Règles d'architecture
 *
 * - **Toutes** les écritures passent par ce module, appelé **exclusivement**
 *   depuis des Server Actions (`NFR-03`) : aucun composant client n'accède à
 *   la base, aucun SQL n'est écrit à la main ;
 * - l'écriture de l'octroi **et** son entrée de journal sont **atomiques**
 *   (même transaction Prisma) — `FCT-118`, `SEC-01` ;
 * - les garde-fous de `FCT-117` sont appliqués **ici**, côté serveur : l'UI
 *   n'est qu'un reflet de ces règles ;
 * - la **lecture** des droits d'un rôle sert à constituer le **snapshot** de
 *   la session JWT au moment de la connexion (`FCT-116`).
 *
 * ## Runtime
 *
 * Ce module utilise Prisma : il est **serveur Node uniquement** et ne doit
 * **jamais** être importé depuis `src/middleware.ts` (Edge Runtime).
 */

/** Auteur d'une modification de la matrice des permissions. */
export interface RolePermissionActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Rôle applicatif de l'utilisateur authentifié. */
  readonly role: AppRole;
  /** Permissions portées par la session de l'utilisateur. */
  readonly capabilities: readonly Capability[];
}

/**
 * Matrice des permissions : pour chaque rôle, les permissions **accordées**.
 */
export type RoleCapabilityMatrix = Readonly<
  Record<AppRole, readonly Capability[]>
>;

/**
 * Entrée du journal d'audit de la matrice, prête pour l'affichage.
 */
export interface RolePermissionAuditEntry {
  /** Identifiant de l'entrée. */
  readonly id: string;
  /** Action tracée : octroi/retrait effectif ou refus. */
  readonly action: RolePermissionAuditAction;
  /** Horodatage de l'entrée (ISO 8601). */
  readonly createdAt: string;
  /** Identifiant de l'auteur de l'action. */
  readonly actorId: string;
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
 * Construit une réponse d'échec.
 *
 * @param code Code d'erreur applicatif.
 * @returns La réponse d'échec.
 */
function failure(code: RolePermissionErrorCode): RolePermissionActionResult {
  return { ok: false, code };
}

/**
 * Permissions accordées à un rôle — `FCT-115`, `FCT-116`.
 *
 * La lecture se fait dans la table `RolePermission` (§12 v2.4). Si le rôle ne
 * porte **aucune** ligne (base non amorcée, ou rôle créé après l'amorçage
 * sans matrice), la fonction **replie** sur la matrice de référence du code
 * (§14.4) : l'application reste utilisable même sans amorçage.
 *
 * Les valeurs `capability` inconnues du catalogue sont **ignorées** : le
 * catalogue fait autorité (`FCT-114`).
 *
 * @param role Rôle considéré.
 * @returns Les permissions accordées au rôle.
 */
export async function getRoleCapabilities(
  role: AppRole,
): Promise<readonly Capability[]> {
  const rows = await prisma.rolePermission.findMany({
    where: { role },
    select: { capability: true, granted: true },
  });

  if (rows.length === 0) {
    return defaultCapabilitiesFor(role);
  }

  const capabilities: Capability[] = [];

  for (const row of rows) {
    const capability = row.capability;

    // Le catalogue fait autorité : une permission inconnue est ignorée.
    if (row.granted && isCapability(capability)) {
      capabilities.push(capability);
    }
  }

  return capabilities;
}

/**
 * Matrice complète des permissions — `FCT-115`, `FCT-119`.
 *
 * @returns Pour chaque rôle, la liste des permissions accordées.
 */
export async function listRoleCapabilityMatrix(): Promise<RoleCapabilityMatrix> {
  const rows = await prisma.rolePermission.findMany({
    select: { role: true, capability: true, granted: true },
  });

  const matrix: Record<AppRole, Capability[]> = {
    ADMIN: [],
    MANAGER: [],
    CASHIER: [],
  };

  const rolesWithRows = new Set<AppRole>();

  for (const row of rows) {
    rolesWithRows.add(row.role);

    if (!row.granted) {
      continue;
    }

    const capability = row.capability;

    // Le catalogue fait autorité : une permission inconnue est ignorée.
    if (isCapability(capability)) {
      matrix[row.role].push(capability);
    }
  }

  for (const role of APP_ROLES) {
    if (!rolesWithRows.has(role)) {
      matrix[role] = [...defaultCapabilitiesFor(role)];
    }
  }

  return matrix;
}

/**
 * État courant d'une permission pour un rôle — `FCT-117`.
 *
 * @param role Rôle considéré.
 * @param capability Permission considérée.
 * @returns `true` si la permission est accordée au rôle.
 */
export async function getRoleCapabilityState(
  role: AppRole,
  capability: Capability,
): Promise<boolean> {
  const row = await prisma.rolePermission.findUnique({
    where: { role_capability: { role, capability } },
    select: { granted: true },
  });

  if (row !== null) {
    return row.granted;
  }

  const rowCount = await prisma.rolePermission.count({ where: { role } });

  return rowCount === 0 ? defaultCapabilitiesFor(role).includes(capability) : false;
}

/**
 * Accorde ou retire une permission à un rôle — `FCT-115`, `FCT-117`,
 * `FCT-118`.
 *
 * ## Garde-fou d'auto-protection — `FCT-117`
 *
 * La modification est **refusée** si elle retire au rôle `ADMIN` la
 * permission `management` ou la permission `users` : les permissions étant
 * portées par le **rôle**, ce retrait priverait **tous** les administrateurs
 * de l'administration et de la gestion des comptes, et l'application
 * deviendrait ingérable. Le refus est **tracé** dans `AuditLog`.
 *
 * ## Journal — `FCT-118`
 *
 * Chaque octroi ou retrait effectif est inscrit dans `AuditLog` avec l'action
 * `ROLE_PERMISSION_UPDATE` et un détail **liste blanche**
 * (`{role, capability, granted}`). Le journal est **append-only**
 * (`SEC-01`).
 *
 * @param actor Auteur de la modification (doit être un `ADMIN` porteur de
 *               la permission `users`).
 * @param role Rôle visé.
 * @param capability Permission visée.
 * @param requestedGranted État demandé (`true` : accordée).
 * @returns Le résultat de l'opération.
 */
export async function applyRoleCapabilityChange(
  actor: RolePermissionActor,
  role: AppRole,
  capability: Capability,
  requestedGranted: boolean,
): Promise<RolePermissionActionResult> {
  const permission = checkCanEditRoleMatrix(actor.role, actor.capabilities);

  if (!permission.allowed) {
    return failure(permission.failure ?? "forbidden");
  }

  const currentGranted = await getRoleCapabilityState(role, capability);

  const protection = checkAdminProtection({
    role,
    capability,
    requestedGranted,
    currentGranted,
  });

  if (!protection.allowed) {
    // Refus tracé (`FCT-117`) : l'état effectif de la permission est
    // **inchangé**, c'est donc lui qui est inscrit au journal. L'**action**
    // distingue le refus de l'octroi (`ROLE_PERMISSION_UPDATE_REJECTED`).
    await prisma.$transaction(async (tx) => {
      await appendRolePermissionAuditEntry(
        tx,
        actor.id,
        ROLE_PERMISSION_AUDIT_ACTIONS.REJECTED,
        {
          role,
          capability,
          granted: currentGranted,
        },
      );
    });

    return failure(protection.failure ?? "last-admin-permission");
  }

  if (currentGranted === requestedGranted) {
    // Aucun changement : aucune écriture, aucune entrée de journal
    // (l'octroi ou le retrait n'a pas eu lieu).
    return { ok: true, code: null };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.upsert({
        where: { role_capability: { role, capability } },
        create: { role, capability, granted: requestedGranted },
        update: { granted: requestedGranted },
      });

      await appendRolePermissionAuditEntry(
        tx,
        actor.id,
        ROLE_PERMISSION_AUDIT_ACTIONS.UPDATE,
        {
          role,
          capability,
          granted: requestedGranted,
        },
      );
    });
  } catch {
    return failure("unknown");
  }

  return { ok: true, code: null };
}

/**
 * Extrait les champs de liste blanche d'une entrée de journal.
 *
 * @param details Contenu brut de l'entrée.
 * @returns Le rôle, la permission et l'état inscrits, ou des `null` si
 *          l'entrée est illisible.
 */
function parseAuditDetails(details: string): {
  readonly role: AppRole | null;
  readonly capability: Capability | null;
  readonly granted: boolean | null;
} {
  try {
    const parsed: unknown = JSON.parse(details);

    if (typeof parsed !== "object" || parsed === null) {
      return { role: null, capability: null, granted: null };
    }

    const record = parsed as Record<string, unknown>;
    const role = record["role"];
    const capability = record["capability"];
    const granted = record["granted"];

    return {
      role: isAppRole(role) ? role : null,
      capability: isCapability(capability) ? capability : null,
      granted: typeof granted === "boolean" ? granted : null,
    };
  } catch {
    return { role: null, capability: null, granted: null };
  }
}

/**
 * Liste les entrées du journal relatives à la matrice des permissions —
 * `FCT-118`.
 *
 * La lecture est **strictement en lecture seule** : le journal est append-only
 * (`SEC-01`), aucune modification ni suppression n'est possible depuis
 * l'application.
 *
 * @param limit Nombre maximal d'entrées renvoyées.
 * @returns Les entrées, de la plus récente à la plus ancienne.
 */
export async function listRolePermissionAuditEntries(
  limit = 50,
): Promise<RolePermissionAuditEntry[]> {
  const entries = await prisma.auditLog.findMany({
    where: { action: { in: [...ROLE_PERMISSION_AUDIT_ACTION_LIST] } },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      action: true,
      details: true,
      createdAt: true,
      userId: true,
      user: { select: { name: true } },
    },
  });

  return entries.map((entry) => {
    const parsed = parseAuditDetails(entry.details);

    return {
      id: entry.id,
      // La requête ne ramène que les actions de la liste : le repli n'est
      // jamais atteint, il protège l'exhaustivité du type.
      action: isRolePermissionAuditAction(entry.action)
        ? entry.action
        : ROLE_PERMISSION_AUDIT_ACTIONS.UPDATE,
      createdAt: entry.createdAt.toISOString(),
      actorId: entry.userId,
      actorName: entry.user.name,
      role: parsed.role,
      capability: parsed.capability,
      granted: parsed.granted,
    };
  });
}
