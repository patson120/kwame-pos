/**
 * Motif des mouvements de décomposition carton → détail — `FCT-503`, `RG-002`.
 *
 * ## Un motif est un **identifiant**, pas une phrase
 *
 * `StockMovement.reason` est une **trace d'audit métier**. Elle ne doit donc
 * **pas** dépendre de la langue de l'interface : deux administrateurs
 * différents ne doivent pas produire deux traces différentes pour la **même**
 * action — sinon l'historique du stock devient illisible.
 *
 * | Contenu | Origine | Langue | Stocké |
 * | :--- | :--- | :--- | :--- |
 * | **identifiant métier** (`PACK_BREAKDOWN`) | l'application, quand l'opérateur ne saisit rien | **indépendante** | **oui** |
 * | **libellé humain** | **dérivé à la lecture** de l'identifiant | traduite | **non** |
 * | **motif saisi** par l'opérateur | l'opérateur | celle de l'opérateur | **oui**, tel quel |
 *
 * Le libellé humain n'est donc **jamais stocké** : il est **dérivé** de
 * l'identifiant au moment de l'affichage, et traduit dans la langue active
 * (`I18N-03`). Le motif saisi par l'opérateur est, lui, conservé **tel quel** :
 * c'est sa saisie, et l'application ne l'interprète pas.
 *
 * Module **pur et partagé** (serveur + client) : il ne dépend ni de Prisma,
 * ni de `next-intl` — il ne porte que l'identifiant métier et la
 * correspondance identifiant → **clé de traduction**.
 */

/** Identifiant métier stable du motif de décomposition carton → détail. */
export const PACK_BREAKDOWN_REASON_CODE = "PACK_BREAKDOWN";

/**
 * Correspondance identifiant métier → clé de traduction du libellé humain.
 *
 * Les clés sont **relatives** au namespace `packs` : l'interface les résout
 * avec `useTranslations("packs")`.
 */
export const PACK_REASON_MESSAGE_KEYS = {
  PACK_BREAKDOWN: "movementReasons.packBreakdown",
} as const;

/** Clé de traduction du libellé humain d'un motif de mouvement. */
export type PackReasonMessageKey =
  (typeof PACK_REASON_MESSAGE_KEYS)[keyof typeof PACK_REASON_MESSAGE_KEYS];

/**
 * Retrouve la clé de traduction du libellé humain d'un motif **stocké**.
 *
 * @param reason Motif lu en base.
 * @returns La clé de traduction si le motif est un identifiant connu, `null`
 *          sinon — un motif saisi par l'opérateur s'affiche alors tel quel.
 */
export function packReasonMessageKey(
  reason: string,
): PackReasonMessageKey | null {
  switch (reason) {
    case PACK_BREAKDOWN_REASON_CODE:
      return PACK_REASON_MESSAGE_KEYS.PACK_BREAKDOWN;
    default:
      return null;
  }
}
