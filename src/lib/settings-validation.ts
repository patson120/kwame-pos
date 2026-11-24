/**
 * Validation **pure** des paramètres de la boutique — `FCT-702`, `§1.3`,
 * décision `D4` de l'architecte (sous-lot `P4.1`).
 *
 * ## Ce que le module valide
 *
 * | Champ | Règle |
 * | :--- | :--- |
 * | `shopName` | obligatoire, au moins 2 caractères, au plus 80 |
 * | `shopArea` | facultatif, au plus 80 caractères |
 * | `shopPhone` | facultatif : `null`, **numéro camerounais canonique**, ou **repère masqué du CDC** (`6XX XXX XXX`) — `C2` |
 * | `loyaltyPointValue` | entier **au moins égal à 1** |
 *
 * ## Le téléphone de la boutique est **validé à part** (`C2`)
 *
 * Il n'est **pas** le téléphone d'un client : il n'a **aucune** contrainte
 * d'unicité et il ne suit **pas** la normalisation du client. Sa validation
 * est **dédiée** (`src/lib/settings-phone.ts`) et admet **trois** formes :
 * `null` (non renseigné), un numéro camerounais canonique, ou le
 * **repère masqué du CDC** (`6XX XXX XXX`) — conservé tel quel.
 *
 * ## L'effet est **futur** (`D4`)
 *
 * La valeur du point de fidélité ne s'applique qu'aux **ventes futures** :
 * les points gagnés par les ventes passées sont **figés**
 * (`Sale.loyaltyPointsEarned`, `Sale.loyaltyPointsBalanceAfter` — CDC v2.18)
 * et ne sont **jamais** recalculés. Le module ne fait donc aucune
 * réécriture d'historique : il ne porte que la **valeur en vigueur**.
 *
 * Module **pur** : aucune dépendance à Prisma, à `next/*` ou à `next-intl`.
 */

import { validateShopPhone } from "@/lib/settings-phone";

import type {
  NormalizedShopSettings,
  RawShopSettingsInput,
  ShopSettingsValidationResult,
} from "./settings-types";

/**
 * Longueur **minimale** du nom de la boutique.
 */
export const SHOP_NAME_MIN_LENGTH = 2;

/**
 * Longueur **maximale** du nom de la boutique.
 */
export const SHOP_NAME_MAX_LENGTH = 80;

/**
 * Longueur **maximale** du quartier de la boutique.
 */
export const SHOP_AREA_MAX_LENGTH = 80;

/**
 * Valeur **minimale** d'un point de fidélité, en FCFA — `D4`.
 *
 * Une valeur nulle ou négative rendrait la conversion des points
 * impossible : elle est donc **refusée**.
 */
export const LOYALTY_POINT_VALUE_MIN = 1;

/**
 * Valeur **maximale** d'un point de fidélité, en FCFA.
 *
 * La borne est une **garde-fou** : elle empêche une saisie aberrante
 * (erreur de frappe) de rendre la remise d'un point absurde. Elle reste
 * très au-dessus des usages réels (1 000 FCFA par défaut).
 */
export const LOYALTY_POINT_VALUE_MAX = 1_000_000;

/**
 * Normalise et valide les paramètres de la boutique.
 *
 * @param input Saisie brute du formulaire.
 * @returns Les paramètres normalisés, ou le code d'erreur.
 */
export function validateShopSettings(
  input: RawShopSettingsInput,
): ShopSettingsValidationResult {
  const shopName = input.shopName.trim();

  if (
    shopName.length < SHOP_NAME_MIN_LENGTH ||
    shopName.length > SHOP_NAME_MAX_LENGTH
  ) {
    return { ok: false, code: "invalid-shop-name" };
  }

  const shopArea = input.shopArea.trim();

  if (shopArea.length > SHOP_AREA_MAX_LENGTH) {
    return { ok: false, code: "invalid-shop-area" };
  }

  const phone = validateShopPhone(input.shopPhone);

  if (!phone.ok) {
    return { ok: false, code: phone.code };
  }

  const rawPointValue = input.loyaltyPointValue.trim();

  if (!/^\d+$/.test(rawPointValue)) {
    return { ok: false, code: "invalid-point-value" };
  }

  const loyaltyPointValue = Number.parseInt(rawPointValue, 10);

  if (
    !Number.isSafeInteger(loyaltyPointValue) ||
    loyaltyPointValue < LOYALTY_POINT_VALUE_MIN ||
    loyaltyPointValue > LOYALTY_POINT_VALUE_MAX
  ) {
    return { ok: false, code: "invalid-point-value" };
  }

  const value: NormalizedShopSettings = {
    shopName,
    shopArea: shopArea.length > 0 ? shopArea : null,
    shopPhone: phone.value,
    loyaltyPointValue,
  };

  return { ok: true, value };
}
