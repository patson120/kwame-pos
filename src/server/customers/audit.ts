import type { Prisma } from "@prisma/client";

import {
  type CustomerAuditAction,
  type CustomerDeletionRefusalReason,
} from "@/lib/customers-messages";

/**
 * Journal d'audit du module **clients** et **paramètres** — `SEC-01`,
 * décision `D10` de l'architecte (sous-lot `P4.1`).
 *
 * ## Les actions tracées — **liste blanche**
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `CUSTOMER_CREATE` | Création d'un client |
 * | `CUSTOMER_UPDATE` | Modification d'un client |
 * | `CUSTOMER_DELETE` | Suppression d'un client — **ou refus** de suppression |
 * | `SETTINGS_UPDATE` | Modification des paramètres de la boutique |
 * | `DEBT_PAYMENT_RECORDED` | Encaissement d'un remboursement de dette (`FCT-704`) |
 *
 * Le vocabulaire est **figé** dans `CUSTOMER_AUDIT_ACTIONS` : aucune autre
 * action n'est écrite par ce sous-lot.
 *
 * ## Le refus de suppression est **tracé avec son motif** (`D10`)
 *
 * Une suppression refusée (le client porte un historique) écrit une entrée
 * `CUSTOMER_DELETE` portant le **motif** du refus : la trace dit *ce qui a
 * empêché* la suppression, et pas seulement *qui* a tenté l'opération.
 *
 * ## Append-only — `SEC-01`
 *
 * Ce module n'expose qu'une opération d'**écriture**
 * (`appendCustomerAuditEntry`). Aucune fonction de mise à jour ni de
 * suppression n'existe dans le code applicatif : le journal est donc
 * strictement **append-only**.
 *
 * ## Aucun secret dans le journal
 *
 * Le contenu de `details` est construit à partir d'une **liste blanche** de
 * champs non sensibles : identité du client, champs modifiés, anciennes et
 * nouvelles valeurs, motif d'un refus. Aucun hash, aucun identifiant
 * technique, aucune donnée de paiement n'y figure.
 */

/**
 * Champ modifié, avec sa valeur antérieure et sa nouvelle valeur.
 */
export interface CustomerAuditChange {
  /** Valeur antérieure (`null` si le champ n'existait pas). */
  readonly from: string | null;
  /** Nouvelle valeur (`null` si le champ a été vidé). */
  readonly to: string | null;
}

/**
 * Détail d'une entrée du journal — **liste blanche** de champs non
 * sensibles.
 */
export interface CustomerAuditDetails {
  /** Identifiant du client visé. */
  readonly targetId: string;
  /** Nom du client visé. */
  readonly targetName: string;
  /** Champs modifiés (triés, pour une lecture stable du journal). */
  readonly changedFields?: readonly string[];
  /** Ancienne → nouvelle valeur des champs modifiés. */
  readonly changes?: Readonly<Record<string, CustomerAuditChange>>;
  /**
   * Issue de l'opération : `applied` (écriture faite) ou `refused` (refus
   * motivé).
   */
  readonly outcome?: "applied" | "refused";
  /**
   * Motif d'un **refus** — renseigné **uniquement** lorsque `outcome` vaut
   * `refused`.
   */
  readonly refusalReason?: CustomerDeletionRefusalReason;
  /**
   * Dette concernée par un remboursement — `D12`.
   *
   * Ce champ est renseigné **uniquement** pour l'action
   * `DEBT_PAYMENT_RECORDED`.
   */
  readonly debtId?: string;
  /**
   * Montant remboursé (chaîne décimale exacte) — `D12`.
   */
  readonly amount?: string;
  /**
   * Mode de remboursement — `D12`.
   */
  readonly method?: string;
  /**
   * Solde restant dû **après** le remboursement (chaîne décimale exacte) —
   * `D12`.
   */
  readonly remainingAfter?: string;
  /**
   * Shift dans lequel l'argent a été encaissé — `D12`.
   */
  readonly shiftId?: string;
}

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une entrée.
 *
 * La construction part d'un objet **vide** et n'y ajoute que les champs
 * explicitement listés : rien d'autre ne peut y figurer.
 *
 * @param details Détail de l'action (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildCustomerAuditDetails(details: CustomerAuditDetails): string {
  const payload: Record<string, unknown> = {
    targetId: details.targetId,
    targetName: details.targetName,
  };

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

  if (details.outcome !== undefined) {
    payload["outcome"] = details.outcome;
  }

  if (details.refusalReason !== undefined) {
    payload["refusalReason"] = details.refusalReason;
  }

  /*
   * Le **remboursement d'une dette** (`D12`) porte sa **propre** liste
   * blanche : dette, montant, mode, solde restant dû et shift. La
   * **référence mobile** et le **numéro de téléphone** n'y figurent
   * **jamais** : la référence vit dans `DebtPayment.reference`, et le
   * journal d'audit reste un journal de **sécurité** (`SEC-01`).
   */
  if (details.debtId !== undefined) {
    payload["debtId"] = details.debtId;
  }

  if (details.amount !== undefined) {
    payload["amount"] = details.amount;
  }

  if (details.method !== undefined) {
    payload["method"] = details.method;
  }

  if (details.remainingAfter !== undefined) {
    payload["remainingAfter"] = details.remainingAfter;
  }

  if (details.shiftId !== undefined) {
    payload["shiftId"] = details.shiftId;
  }

  return JSON.stringify(payload);
}

/**
 * Extrait le nom de la cible d'une entrée de journal.
 *
 * @param details Contenu brut de l'entrée.
 * @returns Le nom de la cible, ou `null` si l'entrée est illisible.
 */
export function extractCustomerAuditTargetName(details: string): string | null {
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
 * trace (une création de client qui n'écrirait pas son entrée de journal
 * serait **annulée** par le rollback — `D10`).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de l'action.
 * @param action Action tracée (**liste blanche**).
 * @param details Détail de l'action (liste blanche, sans secret).
 */
export async function appendCustomerAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: CustomerAuditAction,
  details: CustomerAuditDetails,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      details: buildCustomerAuditDetails(details),
    },
  });
}
