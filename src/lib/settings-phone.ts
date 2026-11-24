/**
 * Validation **dédiée** du **téléphone de la boutique** — `FCT-702`,
 * `§14.4` (seed), `§13.1` (reçu), décision `D4` de l'architecte (sous-lot
 * `P4.1`), corrigé `C2`.
 *
 * ## Le téléphone de la boutique n'est **pas** le téléphone d'un client
 *
 * | | Téléphone **client** | Téléphone **boutique** |
 * | :--- | :--- | :--- |
 * | Unicité | **obligatoire** (`Customer.phone @unique`, `FCT-701`) | **aucune** |
 * | Normalisation | `normalizeCameroonPhone()` (`src/lib/customers-phone.ts`) | **validation dédiée** (ce module) |
 * | Rôle | contact du client | contact de la boutique (reçu, `wa.me`) |
 *
 * Le téléphone de la boutique est donc validé par **ce module**, qui porte
 * ses **propres** règles : il n'emprunte pas la normalisation du client,
 * dont le contrat (unicité, forme canonique stricte) ne s'applique pas à la
 * boutique.
 *
 * ## Les trois formes acceptées (`C2`)
 *
 * 1. **non renseigné** — la saisie est vide : le téléphone vaut `null` ;
 * 2. **numéro camerounais canonique** — 9 chiffres commençant par `6`
 *    (mobile) ou `2` (fixe) ; la saisie est normalisée dans cette forme
 *    canonique, comme par le passé ;
 * 3. **repère masqué du CDC** — `6XX XXX XXX` (`§14.4`, seed) et ses
 *    variantes de casse, d'espacement et de **notation** (`6xx xxx xxx`,
 *    `[6XX XXX XXX]` — la forme du modèle de reçu, `§13.1`). Cette valeur
 *    vaut « non configuré » : elle est **conservée telle quelle** dans la
 *    base, **jamais** normalisée et **jamais** amputée.
 *
 * Toute autre forme est **refusée** avec le code `invalid-shop-phone`.
 *
 * ## Le repère ne produit **aucun** lien `wa.me`
 *
 * Le lien de partage est construit par `normalizeReceiptPhone()` puis
 * `buildReceiptWhatsAppLink()` (`src/lib/pos-receipt.ts`, dépôt
 * `p3-caisse`) : ces fonctions ne sont **pas** modifiées par ce module. Le
 * repère n'y est **pas** un numéro : il ne produit donc **aucun**
 * lien — ce qui est vérifié par les tests du sous-lot.
 *
 * Module **pur** : aucune dépendance à Prisma, à `next/*` ou à `next-intl`.
 */

/**
 * Longueur du numéro national camerounais (9 chiffres).
 */
const SHOP_PHONE_LENGTH = 9;

/**
 * Indicatif pays du Cameroun, sans `+`.
 */
const SHOP_PHONE_COUNTRY_CODE = "237";

/**
 * Format **canonique** d'un numéro camerounais : 9 chiffres, `6` ou `2`.
 *
 * Le motif est **strict** : il ne tolère ni séparateur, ni indicatif pays —
 * la forme stockée est la forme locale.
 */
const SHOP_PHONE_CANONICAL_PATTERN = /^[26]\d{8}$/;

/**
 * Forme **masquée** du téléphone de la boutique — `§14.4` (seed), `§13.1`
 * (reçu : « `[Quartier] — Tél : [6XX XXX XXX]` »).
 *
 * La forme est celle d'un numéro camerounais dont **tous** les chiffres
 * sont masqués par un `X` : `6` puis **huit** `X`. Les espaces et la casse
 * sont **tolérés** : la comparaison se fait sur la forme compacte.
 */
const SHOP_PHONE_MASKED_PATTERN = /^6x{8}$/i;

/**
 * Résultat de la validation du téléphone de la boutique.
 */
export type ShopPhoneValidationResult =
  | {
      readonly ok: true;
      /**
       * Valeur à écrire : `null` si le téléphone n'est pas renseigné,
       * canonique pour un numéro, ou le repère **conservé tel quel**.
       */
      readonly value: string | null;
    }
  | { readonly ok: false; readonly code: "invalid-shop-phone" };

/**
 * Indique si une valeur est le **repère masqué** du CDC.
 *
 * ## Ce qui est reconnu
 *
 * - `6XX XXX XXX` — la forme du seed (`§14.4`) ;
 * - `6xx xxx xxx` — la variante en minuscules ;
 * - `6XXXXXXXX` — la variante sans espace ;
 * - `[6XX XXX XXX]` — la **notation du modèle de reçu** (`§13.1` :
 *   « `[Quartier] — Tél : [6XX XXX XXX]` »), que le CDC emploie aussi pour
 *   le quartier.
 *
 * ## Ce qui n'est **pas** reconnu
 *
 * - toute forme dont le premier caractère n'est pas `6` (le CDC ne
 *   masquise que le **mobile**) ;
 * - toute forme contenant un chiffre réel : elle n'est alors **pas** un
 *   repère, et suit la règle du numéro canonique.
 *
 * @param raw Valeur à examiner.
 * @returns `true` si la valeur est le repère masqué du CDC.
 */
export function isMaskedShopPhone(raw: string): boolean {
  const compact = raw.replace(/\s/g, "");
  /*
   * La notation du modèle de reçu (`[6XX XXX XXX]`) est acceptée : les
   * crochets sont **retirés** pour la **comparaison** seulement — la valeur
   * **conservée** reste celle saisie, crochets compris.
   */
  const unwrapped =
    compact.startsWith("[") && compact.endsWith("]")
      ? compact.slice(1, -1)
      : compact;

  return SHOP_PHONE_MASKED_PATTERN.test(unwrapped);
}

/**
 * Normalise une saisie de numéro camerounais — **règle de la boutique**.
 *
 * ## L'algorithme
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
 * @returns Le numéro canonique, ou `null` si la saisie est illisible.
 */
function normalizeShopPhoneDigits(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");

  let candidate = digits;

  if (candidate.startsWith("00")) {
    candidate = candidate.slice(2);
  }

  if (
    candidate.length ===
      SHOP_PHONE_LENGTH + SHOP_PHONE_COUNTRY_CODE.length &&
    candidate.startsWith(SHOP_PHONE_COUNTRY_CODE)
  ) {
    candidate = candidate.slice(SHOP_PHONE_COUNTRY_CODE.length);
  }

  if (
    candidate.length !== SHOP_PHONE_LENGTH ||
    !SHOP_PHONE_CANONICAL_PATTERN.test(candidate)
  ) {
    return null;
  }

  return candidate;
}

/**
 * Valide et normalise le téléphone de la boutique — `C2`.
 *
 * ## Les trois formes acceptées
 *
 * | Saisie | Valeur écrite |
 * | :--- | :--- |
 * | `""` (vide) | `null` — non renseigné |
 * | `+237 6 99 00 00 01` | `699000001` — forme canonique |
 * | `6XX XXX XXX` | `6XX XXX XXX` — repère **conservé tel quel** |
 * | `6xx xxx xxx` | `6xx xxx xxx` — repère **conservé tel quel** |
 * | `[6XX XXX XXX]` | `[6XX XXX XXX]` — repère **conservé tel quel** |
 *
 * Toute autre forme est **refusée** (`invalid-shop-phone`).
 *
 * @param raw Saisie brute du téléphone de la boutique.
 * @returns La valeur à écrire, ou le motif du refus.
 */
export function validateShopPhone(raw: string): ShopPhoneValidationResult {
  const trimmed = raw.trim();

  /* Non renseigné : la boutique n'a pas de téléphone. */
  if (trimmed.length === 0) {
    return { ok: true, value: null };
  }

  /*
   * Le repère du CDC vaut « non configuré » : il est **conservé tel
   * quel** — jamais normalisé, jamais amputé, jamais converti en `null`.
   */
  if (isMaskedShopPhone(trimmed)) {
    return { ok: true, value: trimmed };
  }

  const canonical = normalizeShopPhoneDigits(trimmed);

  if (canonical === null) {
    return { ok: false, code: "invalid-shop-phone" };
  }

  return { ok: true, value: canonical };
}
