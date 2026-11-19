/**
 * Motifs des mouvements de lots — `FCT-505`, `RG-005`.
 *
 * ## Un motif est un **identifiant**, pas une phrase
 *
 * `StockMovement.reason` est une **trace d'audit métier**. Elle ne doit donc
 * **pas** dépendre de la langue de l'interface : deux opérateurs différents
 * ne doivent pas produire deux traces différentes pour la **même** action.
 *
 * | Contenu | Origine | Langue | Stocké |
 * | :--- | :--- | :--- | :--- |
 * | **identifiant métier** (`BATCH_RECEIPT`) | l'application, quand l'opérateur ne saisit rien | **indépendante** | **oui** |
 * | **libellé humain** | **dérivé à la lecture** de l'identifiant | traduite | **non** |
 * | **motif saisi** par l'opérateur | l'opérateur | celle de l'opérateur | **oui**, tel quel |
 *
 * Les **sorties par perte** (`LOSS_EXPIRED`, `LOSS_DAMAGED`, `LOSS_STOLEN`)
 * exigent au contraire un **motif saisi** : il est **obligatoire**
 * (`RG-004`) et n'a donc pas d'identifiant de repli.
 *
 * Module **pur et partagé** (serveur + client) : il ne dépend ni de Prisma,
 * ni de `next-intl` — il ne porte que l'identifiant métier et la
 * correspondance identifiant → **clé de traduction**.
 */

/** Identifiant métier stable du motif de réception de lot. */
export const BATCH_RECEIPT_REASON_CODE = "BATCH_RECEIPT";

/**
 * Correspondance identifiant métier → clé de traduction du libellé humain.
 *
 * Les clés sont **relatives** au namespace `batches` : l'interface les résout
 * avec `useTranslations("batches")`.
 */
export const BATCH_REASON_MESSAGE_KEYS = {
  BATCH_RECEIPT: "movementReasons.batchReceipt",
} as const;

/** Clé de traduction du libellé humain d'un motif de mouvement. */
export type BatchReasonMessageKey =
  (typeof BATCH_REASON_MESSAGE_KEYS)[keyof typeof BATCH_REASON_MESSAGE_KEYS];

/**
 * Retrouve la clé de traduction du libellé humain d'un motif **stocké**.
 *
 * @param reason Motif lu en base.
 * @returns La clé de traduction si le motif est un identifiant connu, `null`
 *          sinon — un motif saisi par l'opérateur s'affiche alors tel quel.
 */
export function batchReasonMessageKey(
  reason: string,
): BatchReasonMessageKey | null {
  switch (reason) {
    case BATCH_RECEIPT_REASON_CODE:
      return BATCH_REASON_MESSAGE_KEYS.BATCH_RECEIPT;
    default:
      return null;
  }
}
