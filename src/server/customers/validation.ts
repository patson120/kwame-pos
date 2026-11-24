import { normalizeCameroonPhone } from "@/lib/customers-phone";
import {
  isCustomerPreferredLang,
  type CustomerPreferredLang,
} from "@/lib/customers-types";
import type { CustomerErrorCode } from "@/lib/customers-messages";
import { parseMoneyInput } from "@/lib/money-input";

/**
 * Validation de la **saisie client** — `FCT-701`, décisions `D2` et `D3` de
 * l'architecte (sous-lot `P4.1`).
 *
 * ## Les règles
 *
 * | Champ | Règle | Motif de refus |
 * | :--- | :--- | :--- |
 * | `name` | obligatoire, 2 à 80 caractères | `invalid-name` |
 * | `phone` | **numéro camerounais canonique** | `invalid-phone` |
 * | `address` | facultatif, 120 caractères au plus | `invalid-address` |
 * | `preferredLang` | `FR` ou `EN` | `invalid-language` |
 * | `creditLimit` | `Decimal(12, 2)`, au moins 0 | `invalid-credit-limit` |
 *
 * ## Les points de fidélité ne sont **pas** saisis (`D2`)
 *
 * Les points se gagnent par les **ventes** : aucune écriture manuelle n'est
 * possible, et le champ n'existe donc pas dans la saisie. Seule la
 * **conversion** en remise les consomme (`D5`).
 *
 * Module **pur** : aucune dépendance à Prisma, à `next/*` ou à `next-intl`.
 */

/**
 * Longueur **minimale** du nom du client — `D2`.
 */
export const CUSTOMER_NAME_MIN_LENGTH = 2;

/**
 * Longueur **maximale** du nom du client — `D2`.
 */
export const CUSTOMER_NAME_MAX_LENGTH = 80;

/**
 * Longueur **maximale** du quartier du client — `D2`.
 */
export const CUSTOMER_ADDRESS_MAX_LENGTH = 120;

/**
 * Nombre de chiffres **entiers** acceptés pour un plafond de crédit.
 *
 * `Decimal(12, 2)` : 10 chiffres entiers et 2 décimales.
 */
export const CREDIT_LIMIT_MAX_INTEGER_DIGITS = 10;

/**
 * Saisie **brute** du formulaire client.
 */
export interface RawCustomerInput {
  /** Nom du client. */
  readonly name: string;
  /** Téléphone saisi (format libre). */
  readonly phone: string;
  /** Quartier / adresse. */
  readonly address: string;
  /** Langue préférée (`FR` ou `EN`). */
  readonly preferredLang: string;
  /** Plafond de crédit saisi (chaîne décimale). */
  readonly creditLimit: string;
}

/**
 * Client **normalisé** — prêt à être écrit.
 */
export interface NormalizedCustomer {
  /** Nom du client (non vide). */
  readonly name: string;
  /** Téléphone **canonique** (9 chiffres). */
  readonly phone: string;
  /** Quartier (`null` si vide). */
  readonly address: string | null;
  /** Langue préférée. */
  readonly preferredLang: CustomerPreferredLang;
  /** Plafond de crédit (chaîne décimale exacte). */
  readonly creditLimit: string;
}

/**
 * Résultat de la validation d'un client.
 */
export type CustomerValidationResult =
  | { readonly ok: true; readonly value: NormalizedCustomer }
  | { readonly ok: false; readonly code: CustomerErrorCode };

/**
 * Vérifie qu'un plafond de crédit tient dans `Decimal(12, 2)`.
 *
 * @param amount Chaîne décimale normalisée.
 * @returns `true` si le plafond est représentable en base.
 */
function fitsCreditLimitColumn(amount: string): boolean {
  const [integerPart = ""] = amount.split(".");

  return integerPart.length <= CREDIT_LIMIT_MAX_INTEGER_DIGITS;
}

/**
 * Normalise et valide la saisie d'un client.
 *
 * @param input Saisie brute du formulaire.
 * @returns Le client normalisé, ou le motif du refus.
 */
export function validateCustomerInput(
  input: RawCustomerInput,
): CustomerValidationResult {
  const name = input.name.trim();

  if (
    name.length < CUSTOMER_NAME_MIN_LENGTH ||
    name.length > CUSTOMER_NAME_MAX_LENGTH
  ) {
    return { ok: false, code: "invalid-name" };
  }

  const address = input.address.trim();

  if (address.length > CUSTOMER_ADDRESS_MAX_LENGTH) {
    return { ok: false, code: "invalid-address" };
  }

  const phone = normalizeCameroonPhone(input.phone);

  if (!phone.ok) {
    return { ok: false, code: "invalid-phone" };
  }

  if (!isCustomerPreferredLang(input.preferredLang)) {
    return { ok: false, code: "invalid-language" };
  }

  /*
   * Le plafond est **facultatif** : un client créé sans plafond est un client
   * **sans crédit** (`D8` — la jauge affiche alors « aucun plafond »). Une
   * saisie vide vaut donc **zéro**, et non un refus.
   */
  const rawCreditLimit = input.creditLimit.trim();
  const creditLimit =
    rawCreditLimit.length === 0
      ? "0.00"
      : parseMoneyInput(rawCreditLimit);

  if (creditLimit === null || !fitsCreditLimitColumn(creditLimit)) {
    return { ok: false, code: "invalid-credit-limit" };
  }

  return {
    ok: true,
    value: {
      name,
      phone: phone.value,
      address: address.length > 0 ? address : null,
      preferredLang: input.preferredLang,
      creditLimit,
    },
  };
}
