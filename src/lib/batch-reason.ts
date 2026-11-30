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
 * ni de `next-intl` — il ne porte que l'**identifiant métier** du motif.
 */

/** Identifiant métier stable du motif de réception de lot. */
export const BATCH_RECEIPT_REASON_CODE = "BATCH_RECEIPT";
