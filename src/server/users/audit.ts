import type { Prisma } from "@prisma/client";

import type {
  UserAuditAction,
  UserAuditEntry,
} from "@/lib/user-types";
import type { AppRole } from "@/server/auth/permissions";

import type { UserLanguage } from "./validation";

/**
 * Journal d'audit de la gestion des comptes — `FCT-111`, `SEC-01`.
 *
 * ## Actions tracées
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `USER_CREATE` | Création d'un compte |
 * | `USER_UPDATE` | Modification d'un compte (rôle, langue, identité) |
 * | `USER_DEACTIVATE` | Désactivation d'un compte |
 * | `USER_PIN_RESET` | Réinitialisation du code PIN |
 * | `USER_PASSWORD_RESET` | Réinitialisation du mot de passe |
 *
 * Ces valeurs sont **constantes et documentées** : elles constituent le
 * vocabulaire du journal et ne sont jamais construites dynamiquement.
 *
 * ## Append-only — `SEC-01`
 *
 * Le journal est **strictement append-only** : ce module n'expose qu'une
 * opération d'**écriture** (`appendAuditEntry`). Aucune fonction de mise à
 * jour ni de suppression n'existe dans le code applicatif ; l'interface
 * n'expose aucun contrôle d'édition sur les entrées.
 *
 * ## Aucun secret dans le journal
 *
 * Le contenu de `details` est construit à partir d'une **liste blanche** de
 * champs non sensibles (identité de la cible, champs modifiés, ancien → nouveau
 * rôle / langue, marqueur `passwordSet`). Le PIN, le mot de passe et leurs
 * hachages ne peuvent donc **pas** être journalisés : ils ne sont jamais
 * passés à ce module, et le constructeur n'accepte aucun champ libre.
 *
 * Le marqueur `passwordSet` est le seul champ dont le nom évoque un secret :
 * il n'en porte **que la présence** (`true`), jamais une valeur, une longueur
 * ou un fragment.
 */

/**
 * Champs modifiés, avec leur valeur antérieure et leur nouvelle valeur.
 */
export interface AuditChange {
  /** Valeur antérieure (`null` si le champ n'existait pas). */
  readonly from: string | null;
  /** Nouvelle valeur (`null` si le champ a été vidé). */
  readonly to: string | null;
}

/**
 * Détail d'une entrée du journal — **liste blanche** de champs non
 * sensibles.
 */
export interface AuditDetails {
  /** Identifiant du compte visé. */
  readonly targetId: string;
  /** Nom du compte visé. */
  readonly targetName: string;
  /** Adresse e-mail du compte visé (`null` si le compte n'en a pas). */
  readonly targetEmail: string | null;
  /** Rôle du compte visé au moment de l'action. */
  readonly role?: AppRole;
  /** Langue du compte visé au moment de l'action. */
  readonly language?: UserLanguage;
  /** Statut actif du compte visé au moment de l'action. */
  readonly active?: boolean;
  /** Champs modifiés (triés, pour une lecture stable du journal). */
  readonly changedFields?: readonly string[];
  /** Ancienne → nouvelle valeur des champs modifiés. */
  readonly changes?: Readonly<Record<string, AuditChange>>;
  /**
   * `true` lorsque l'action a **défini ou réinitialisé un mot de passe**.
   *
   * Marqueur **non sensible** : il ne révèle ni le mot de passe, ni son
   * hachage, ni sa longueur, ni aucun fragment de l'un d'eux. Il permet
   * seulement de distinguer, dans le journal, une action qui attribue un mot
   * passe d'une simple retouche (changement de téléphone, de langue…) —
   * deux opérations qui n'ont pas le même niveau de sensibilité (`FCT-111`).
   *
   * Le marqueur n'est écrit que s'il vaut `true` : une entrée d'audit ne
   * contient donc jamais `"passwordSet": false`.
   */
  readonly passwordSet?: boolean;
}

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une entrée.
 *
 * La construction part d'un objet **vide** et n'y ajoute que les champs
 * explicitement listés : aucun PIN, aucun mot de passe, aucun hachage ne
 * peut y figurer.
 *
 * @param details Détail de l'action (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildAuditDetails(details: AuditDetails): string {
  const payload: Record<string, unknown> = {
    targetId: details.targetId,
    targetName: details.targetName,
    targetEmail: details.targetEmail,
  };

  if (details.role !== undefined) {
    payload["role"] = details.role;
  }

  if (details.language !== undefined) {
    payload["language"] = details.language;
  }

  if (details.active !== undefined) {
    payload["active"] = details.active;
  }

  if (details.changedFields !== undefined) {
    payload["changedFields"] = [...details.changedFields].sort();
  }

  if (details.changes !== undefined) {
    const changes: Record<string, { from: string | null; to: string | null }> = {};

    for (const [field, change] of Object.entries(details.changes)) {
      changes[field] = { from: change.from, to: change.to };
    }

    payload["changes"] = changes;
  }

  // Le marqueur n'est écrit que lorsqu'un mot de passe a effectivement été
  // défini par l'action : le journal ne contient donc jamais la clé
  // `passwordSet` avec la valeur `false`.
  if (details.passwordSet === true) {
    payload["passwordSet"] = true;
  }

  return JSON.stringify(payload);
}

/**
 * Extrait le nom de la cible d'une entrée de journal.
 *
 * @param details Contenu brut de l'entrée.
 * @returns Le nom de la cible, ou `null` si l'entrée est illisible.
 */
export function extractAuditTargetName(details: string): string | null {
  try {
    const parsed: unknown = JSON.parse(details);

    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "targetName" in parsed &&
      typeof (parsed as { targetName: unknown }).targetName === "string"
    ) {
      return (parsed as { targetName: string }).targetName;
    }
  } catch {
    // Une entrée au format inattendu reste affichable : seule l'extraction du
    // nom de la cible échoue.
  }

  return null;
}

/**
 * Ajoute une entrée au journal — **append-only** (`SEC-01`).
 *
 * L'écriture passe par le client de transaction fourni par l'appelant :
 * l'entrée de journal est donc **atomique** avec l'écriture métier qu'elle
 * trace (une création de compte qui n'écrirait pas son entrée de journal
 * serait **annulée** par le rollback).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de l'action.
 * @param action Action tracée.
 * @param details Détail de l'action (liste blanche, sans secret).
 */
export async function appendAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: UserAuditAction,
  details: AuditDetails,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      details: buildAuditDetails(details),
    },
  });
}

export type { UserAuditEntry };
