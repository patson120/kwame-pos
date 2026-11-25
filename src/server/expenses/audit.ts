import type { Prisma } from "@prisma/client";

import { type ExpenseAuditAction } from "@/lib/expenses-types";
/**
 * Journal d'audit du module **dépenses** — `SEC-01`, `NFR-06`, décision `D5`
 * de l'architecte (sous-lot `P4.3`) et `D8`, `D14` du sous-lot `P4.3 bis`
 * (contre-passation, CDC v2.25).
 *
 * ## Les actions tracées — **liste blanche**
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `EXPENSE_RECORDED` | Enregistrement d'une dépense |
 * | `EXPENSE_COUNTERPASSED` | Contre-passation d'une dépense |
 *
 * Le vocabulaire est **figé** dans `EXPENSE_AUDIT_ACTIONS` : aucune autre
 * action n'est écrite par ce module.
 *
 * ## Le détail est une **liste blanche** (`D5`, `NFR-06`)
 *
 * | Action | Champs |
 * | :--- | :--- |
 * | `EXPENSE_RECORDED` | `title`, `category`, `amount`, `date` |
 * | `EXPENSE_COUNTERPASSED` | `expenseId`, `expenseTitle`, `amount`, `reason`, `date` |
 *
 * Rien d'autre n'y figure : ni téléphone, ni référence de paiement, ni
 * identifiant technique hors l'identifiant de la dépense annulée. La trace
 * dit **ce qui a été enregistré** ou **ce qui a été annulé**, pas **à qui**
 * ni **avec quel moyen de paiement** — le journal d'audit est un journal de
 * **sécurité** (`SEC-01`).
 *
 * ## Append-only — `SEC-01`
 *
 * Ce module n'expose qu'une opération d'**écriture**
 * (`appendExpenseAuditEntry`). Aucune fonction de mise à jour ni de
 * suppression n'existe dans le code applicatif : le journal est donc
 * strictement **append-only**.
 */

/**
 * Détail de l'**enregistrement** d'une dépense — liste blanche de champs non
 * sensibles.
 */
export interface ExpenseRecordedAuditDetails {
  /** Titre de la dépense enregistrée. */
  readonly title: string;
  /** Catégorie de la dépense (clé canonique). */
  readonly category: string;
  /** Montant de la dépense (chaîne décimale exacte). */
  readonly amount: string;
  /** Date de la dépense (date civile `AAAA-MM-JJ`). */
  readonly date: string;
}

/**
 * Détail de la **contre-passation** d'une dépense — liste blanche de champs
 * non sensibles (`D8`).
 */
export interface ExpenseCounterpassedAuditDetails {
  /** Identifiant de la dépense annulée. */
  readonly expenseId: string;
  /** Titre de la dépense annulée. */
  readonly expenseTitle: string;
  /** Montant annulé (chaîne décimale exacte). */
  readonly amount: string;
  /** Motif de l'annulation. */
  readonly reason: string;
  /** Date de l'annulation (date civile `AAAA-MM-JJ`). */
  readonly date: string;
}

/**
 * Détail d'une entrée du journal — **liste blanche** de champs non
 * sensibles.
 */
export type ExpenseAuditDetails =
  | ExpenseRecordedAuditDetails
  | ExpenseCounterpassedAuditDetails;

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une entrée.
 *
 * La construction part d'un objet **vide** et n'y ajoute que les champs
 * explicitement listés : rien d'autre ne peut y figurer.
 *
 * @param details Détail de l'action (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildExpenseAuditDetails(details: ExpenseAuditDetails): string {
  if ("expenseId" in details) {
    const payload: Record<string, unknown> = {
      expenseId: details.expenseId,
      expenseTitle: details.expenseTitle,
      amount: details.amount,
      reason: details.reason,
      date: details.date,
    };

    return JSON.stringify(payload);
  }

  const payload: Record<string, unknown> = {
    title: details.title,
    category: details.category,
    amount: details.amount,
    date: details.date,
  };

  return JSON.stringify(payload);
}

/**
 * Ajoute une entrée au journal — **append-only** (`SEC-01`).
 *
 * L'écriture passe par le client de transaction fourni par l'appelant :
 * l'entrée de journal est donc **atomique** avec l'écriture métier qu'elle
 * trace — une dépense enregistrée sans son entrée de journal serait
 * **annulée** par le rollback (`D5`).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de l'action.
 * @param action Action tracée (**liste blanche**).
 * @param details Détail de l'action (liste blanche, sans secret).
 */
export async function appendExpenseAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: ExpenseAuditAction,
  details: ExpenseAuditDetails,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      details: buildExpenseAuditDetails(details),
    },
  });
}
