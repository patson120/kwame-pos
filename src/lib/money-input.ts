/**
 * Lecture des montants saisis dans les formulaires du module **achats** —
 * `FCT-601`, `FCT-602`, `FCT-603`, `RG-014`.
 *
 * Module **pur et partagé** (serveur + client) : il ne dépend ni de Prisma, ni
 * de `next-intl`.
 *
 * ## Un montant saisi est une **chaîne décimale**, jamais un `Float`
 *
 * Le navigateur transmet une **chaîne** ; elle est validée puis normalisée
 * **ici**, et c'est seulement au moment de l'écriture en base qu'elle devient
 * un `Decimal`. Aucun montant ne transite donc par la représentation binaire
 * d'un `Float` : `0.1 + 0.2` ne peut pas apparaître dans un total de commande
 * (`RG-014`).
 *
 * ## Deux décimales au maximum
 *
 * La base stocke les montants en `Decimal(12, 2)` (§12) : une saisie à plus
 * de deux décimales est **refusée** plutôt que tronquée silencieusement.
 */

/** Motif d'un montant saisi (entier ou deux décimales, séparateur point ou virgule). */
const MONEY_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;

/**
 * Normalise un montant saisi.
 *
 * @param raw Valeur brute.
 * @returns Le montant au format décimal exact (`"25000.50"`), ou `null` si la
 *          saisie est invalide.
 */
export function parseMoneyInput(raw: string): string | null {
  const normalized = raw.trim().replace(",", ".");

  if (!MONEY_PATTERN.test(normalized)) {
    return null;
  }

  const [integerPart, fractionPart] = normalized.split(".");

  // La partie décimale est **complétée à deux chiffres** : `"12.5"` devient
  // `"12.50"`, comme le stocke la base (`Decimal(12, 2)`).
  const fraction = (fractionPart ?? "").padEnd(2, "0").slice(0, 2);

  return `${integerPart ?? "0"}.${fraction}`;
}
