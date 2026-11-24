/**
 * Normalisation du **téléphone camerounais** — `FCT-701`, décision `D3` de
 * l'architecte (sous-lot `P4.1`).
 *
 * ## Le format **canonique**
 *
 * Un téléphone client est stocké sous sa forme **canonique locale** :
 *
 * - **9 chiffres** ;
 * - commençant par **`6`** (mobile) ou **`2`** (fixe) ;
 * - **sans** espace, point, tiret, parenthèse ni `+`.
 *
 * Exemple : `677112233`.
 *
 * ## Pourquoi normaliser
 *
 * `Customer.phone` porte une contrainte d'**unicité** (§12) : elle n'est
 * réelle que si **deux écritures du même numéro aboutissent à la même
 * valeur**. Sans normalisation, `+237 6 77 12 23 33` et `677112233` seraient
 * deux clients différents pour le même numéro — l'unicité serait alors
 * **illusoire**.
 *
 * La normalisation est donc appliquée **avant** l'écriture, et le contrôle
 * d'unicité porte sur la valeur **normalisée** : deux saisies du même
 * numéro, dans deux formats différents, sont **refusées** comme doublon.
 *
 * ## Les formes acceptées à la saisie
 *
 * | Saisie | Valeur normalisée |
 * | :--- | :--- |
 * | `677112233` | `677112233` |
 * | `6 77 12 23 33` | `677112233` |
 * | `6-77-12-23-33` | `677112233` |
 * | `+237 6 77 12 23 33` | `677112233` |
 * | `00237 6 77 12 23 33` | `677112233` |
 * | `237677112233` | `677112233` |
 * | `233 42 01 23` | `233420123` |
 *
 * Toute autre forme est **refusée** avec un message explicite : un numéro
 * illisible n'est jamais « interprété au mieux ».
 *
 * ## Ce que ce module ne fait pas
 *
 * Il ne produit **aucun lien `wa.me`** : le lien du reçu et de la relance
 * WhatsApp continue d'utiliser `normalizeReceiptPhone()` (format E.164
 * `237…`), dont le comportement **n'est pas modifié** par ce sous-lot
 * (décision `D3`).
 *
 * Module **pur** : aucune dépendance à Prisma, à `next/*` ou à `next-intl`.
 */

/**
 * Format **canonique** d'un téléphone camerounais : 9 chiffres, `6` ou `2`.
 *
 * Le motif est **strict** : il ne tolère ni séparateur, ni indicatif
 * pays — la forme stockée est la forme locale.
 */
export const CAMEROUN_PHONE_PATTERN = /^[26]\d{8}$/;

/**
 * Longueur du numéro national camerounais (9 chiffres).
 */
export const CAMEROUN_PHONE_LENGTH = 9;

/**
 * Indicatif pays du Cameroun, sans `+`.
 */
export const CAMEROUN_COUNTRY_CODE = "237";

/**
 * Résultat de la normalisation d'un téléphone.
 *
 * L'échec porte un **code** — jamais le numéro saisi lui-même : un message
 * d'erreur ne doit pas ré-écrire la donnée refusée.
 */
export type PhoneNormalizationResult =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly code: "invalid-phone" };

/**
 * Normalise un téléphone camerounais.
 *
 * ## Algorithme
 *
 * 1. tous les caractères qui ne sont **pas** des chiffres sont supprimés
 *    (espaces, points, tirets, parenthèses, `+`) ;
 * 2. un préfixe international `00` est retiré ;
 * 3. l'indicatif pays `237` n'est retiré **que** s'il est suivi
 *    **exactement de 9 chiffres** : un numéro local commençant par `237`
 *    (`237 42 01 23`, un fixe valide) n'est ainsi **jamais** amputé ;
 * 4. le reste doit être **exactement** le format canonique.
 *
 * @param raw Saisie brute du téléphone.
 * @returns Le résultat de la normalisation.
 */
export function normalizeCameroonPhone(
  raw: string,
): PhoneNormalizationResult {
  const digits = raw.replace(/\D/g, "");

  let candidate = digits;

  if (candidate.startsWith("00")) {
    candidate = candidate.slice(2);
  }

  if (
    candidate.length === CAMEROUN_PHONE_LENGTH + CAMEROUN_COUNTRY_CODE.length &&
    candidate.startsWith(CAMEROUN_COUNTRY_CODE)
  ) {
    candidate = candidate.slice(CAMEROUN_COUNTRY_CODE.length);
  }

  if (
    candidate.length !== CAMEROUN_PHONE_LENGTH ||
    !CAMEROUN_PHONE_PATTERN.test(candidate)
  ) {
    return { ok: false, code: "invalid-phone" };
  }

  return { ok: true, value: candidate };
}

/**
 * Normalise un téléphone camerounais et renvoie sa valeur, ou `null`.
 *
 * @param raw Saisie brute du téléphone.
 * @returns La valeur canonique, ou `null` si la saisie est illisible.
 */
export function normalizeCameroonPhoneOrNull(raw: string): string | null {
  const result = normalizeCameroonPhone(raw);

  return result.ok ? result.value : null;
}

/**
 * Indique si une valeur est **déjà** au format canonique.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est un téléphone camerounais canonique.
 */
export function isCanonicalCameroonPhone(value: string): boolean {
  return CAMEROUN_PHONE_PATTERN.test(value);
}

/**
 * Extrait les **chiffres** d'une saisie de téléphone.
 *
 * La recherche de client accepte une saisie partiellement formatée
 * (`6 77 12`) : les chiffres sont donc comparés à la valeur **stockée**,
 * qui ne contient que des chiffres.
 *
 * @param raw Saisie brute.
 * @returns La suite de chiffres de la saisie (vide si elle n'en contient pas).
 */
export function extractPhoneDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}
