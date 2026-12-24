import type { Prisma } from "@prisma/client";

import {
  SHIFT_AUDIT_ACTIONS,
  type RegisterAuditAction,
  type ShiftAuditAction,
} from "@/lib/pos-shift";

/**
 * Journal d'audit du module **caisse** — `SEC-01`, `SEC-03`, `AD-12`.
 *
 * ## Ce qui est tracé
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `SHIFT_OPEN` | Ouverture du shift (ouverture manuelle du tiroir) |
 * | `SHIFT_CLOSE` | Clôture à l'aveugle du shift |
 * | `CASH_PAY_IN` | Apport de fonds en espèces |
 * | `CASH_PAY_OUT` | Retrait de fonds en espèces |
 * | `CASH_DIFFERENCE` | Écart de caisse constaté à la clôture |
 * | `REGISTER_CREATED` | Création d'une caisse |
 * | `REGISTER_RENAMED` | Renommage d'une caisse |
 * | `REGISTER_DEACTIVATED` | Désactivation d'une caisse |
 * | `REGISTER_REACTIVATED` | Réactivation d'une caisse |
 *
 * L'ouverture du tiroir est donc **tracée** : c'est une entrée de caisse
 * manuelle, elle doit laisser une trace (`SEC-01`).
 *
 * ## Append-only — `SEC-01`
 *
 * Ce module n'expose que des opérations d'**écriture** (`appendShiftAuditEntry`
 * pour les shifts, `appendRegisterAuditEntry` pour le référentiel des
 * caisses). Il n'existe aucune fonction de mise à jour ni de suppression : le
 * journal d'audit ne peut donc pas être altéré par le code applicatif.
 *
 * ## Liste blanche — aucun secret
 *
 * Le contenu de `details` est construit à partir d'une **liste blanche** de
 * champs non sensibles (identité du shift, montants, motif, horodatages). Le
 * PIN, le mot de passe et leurs hachages ne peuvent pas y figurer : ils ne
 * sont jamais passés à ce module.
 *
 * ## L'écart est tracé, mais jamais renvoyé au caissier
 *
 * L'entrée `CASH_DIFFERENCE` porte le montant attendu et l'écart : elle est
 * réservée à l'`Admin` (le journal d'audit n'est pas lisible par le caissier).
 * Elle n'est **jamais** renvoyée par une Server Action au caissier
 * (`AD-10`).
 */

/** Détail d'une entrée du journal de caisse — **liste blanche**. */
export interface ShiftAuditDetails {
  /** Identifiant du shift. */
  readonly shiftId: string;
  /** Identifiant de la caisse. */
  readonly registerId?: string;
  /** Nom de la caisse. */
  readonly registerName?: string;
  /** Nom du caissier. */
  readonly cashierName?: string;
  /** Fond de caisse déclaré. */
  readonly startingCash?: string;
  /** Montant du mouvement (Pay-In / Pay-Out) ou écart. */
  readonly amount?: string;
  /** Type de mouvement (`PAY_IN` / `PAY_OUT`). */
  readonly movementType?: string;
  /** Motif saisi. */
  readonly reason?: string;
  /** Montant attendu (calculé côté serveur, `RG-022`). */
  readonly expectedCash?: string;
  /** Montant compté. */
  readonly actualCash?: string;
  /** Écart de caisse (`RG-023`). */
  readonly cashDifference?: string;
  /** Note de clôture. */
  readonly note?: string;
  /** Ouverture du shift — horodatage ISO 8601. */
  readonly openedAt?: string;
  /** Clôture du shift — horodatage ISO 8601. */
  readonly closedAt?: string;
}

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une entrée de caisse.
 *
 * @param details Détail de l'action (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildShiftAuditDetails(details: ShiftAuditDetails): string {
  const payload: Record<string, string> = {
    shiftId: details.shiftId,
  };

  if (details.registerId !== undefined) {
    payload["registerId"] = details.registerId;
  }

  if (details.registerName !== undefined) {
    payload["registerName"] = details.registerName;
  }

  if (details.cashierName !== undefined) {
    payload["cashierName"] = details.cashierName;
  }

  if (details.startingCash !== undefined) {
    payload["startingCash"] = details.startingCash;
  }

  if (details.amount !== undefined) {
    payload["amount"] = details.amount;
  }

  if (details.movementType !== undefined) {
    payload["movementType"] = details.movementType;
  }

  if (details.reason !== undefined) {
    payload["reason"] = details.reason;
  }

  if (details.expectedCash !== undefined) {
    payload["expectedCash"] = details.expectedCash;
  }

  if (details.actualCash !== undefined) {
    payload["actualCash"] = details.actualCash;
  }

  if (details.cashDifference !== undefined) {
    payload["cashDifference"] = details.cashDifference;
  }

  if (details.note !== undefined) {
    payload["note"] = details.note;
  }

  if (details.openedAt !== undefined) {
    payload["openedAt"] = details.openedAt;
  }

  if (details.closedAt !== undefined) {
    payload["closedAt"] = details.closedAt;
  }

  return JSON.stringify(payload);
}

/**
 * Ajoute une entrée au journal de caisse — **append-only** (`SEC-01`).
 *
 * L'écriture passe par le client de transaction fourni par l'appelant :
 * l'entrée de journal est donc **atomique** avec l'écriture métier qu'elle
 * trace — une ouverture de shift qui n'écrirait pas son entrée de journal
 * serait annulée par le rollback (`AD-11`).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de l'action.
 * @param action Action tracée.
 * @param details Détail de l'action (liste blanche, sans secret).
 */
export async function appendShiftAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: ShiftAuditAction,
  details: ShiftAuditDetails,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      details: buildShiftAuditDetails(details),
    },
  });
}

export { SHIFT_AUDIT_ACTIONS };

/**
 * Détail d'une entrée du journal du **référentiel des caisses** — **liste
 * blanche** — `FCT-209`, `SEC-01`.
 *
 * ## La liste blanche est **stricte**
 *
 * Seuls cinq champs sont acceptés : l'identifiant de la caisse, son nom,
 * l'ancien nom (renommage), le motif (désactivation) et l'identifiant de
 * l'auteur. Aucun secret — PIN, mot de passe, hachage — ne peut y figurer :
 * ces champs ne sont jamais passés à ce module.
 */
export interface RegisterAuditDetails {
  /** Identifiant de la caisse. */
  readonly registerId: string;
  /** Nom de la caisse (après renommage, le nouveau nom). */
  readonly registerName?: string;
  /** Nom **avant** renommage. */
  readonly previousName?: string;
  /** Motif de la désactivation. */
  readonly reason?: string;
  /** Identifiant de l'auteur de l'action. */
  readonly actorId?: string;
}

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une entrée du journal
 * du référentiel des caisses.
 *
 * @param details Détail de l'action (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildRegisterAuditDetails(details: RegisterAuditDetails): string {
  const payload: Record<string, string> = {
    registerId: details.registerId,
  };

  if (details.registerName !== undefined) {
    payload["registerName"] = details.registerName;
  }

  if (details.previousName !== undefined) {
    payload["previousName"] = details.previousName;
  }

  if (details.reason !== undefined) {
    payload["reason"] = details.reason;
  }

  if (details.actorId !== undefined) {
    payload["actorId"] = details.actorId;
  }

  return JSON.stringify(payload);
}

/**
 * Ajoute une entrée au journal du **référentiel des caisses** — append-only
 * (`SEC-01`, `FCT-209`).
 *
 * L'écriture passe par le client de transaction fourni par l'appelant :
 * l'entrée de journal est donc **atomique** avec l'écriture métier qu'elle
 * trace — une création de caisse qui n'écrirait pas son entrée de journal
 * serait annulée par le rollback (`AD-11`).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de l'action.
 * @param action Action tracée.
 * @param details Détail de l'action (liste blanche, sans secret).
 */
export async function appendRegisterAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: RegisterAuditAction,
  details: RegisterAuditDetails,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      details: buildRegisterAuditDetails(details),
    },
  });
}
