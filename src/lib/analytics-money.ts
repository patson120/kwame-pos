import { Prisma } from "@prisma/client";

/**
 * Helpers **purs** de manipulation des montants — `RG-014`, `RG-029`,
 * sous-lot `P4.3` (décisions `D7` et `D19` de l'architecte).
 *
 * ## Pourquoi un module dédié
 *
 * Le tableau de bord (`P4.3`) agrège des montants venus de quatre sources
 * différentes — ventes, lignes de vente, mouvements de stock, dépenses — et
 * les compare entre eux (marge brute, marge nette, seuil de rentabilité,
 * bénéfice net). Ces comparaisons ne doivent **jamais** traverser un `Float` :
 * un arrondi binaire Silentement afficherait une marge fausse (`RG-014`).
 *
 * Ce module offre donc **deux** représentations exactes :
 *
 * - la **chaîne décimale** (`"12500.00"`), telle qu'elle est stockée en base
 *   (`Decimal @db.Decimal(12, 2)`) et telle qu'elle circule vers l'interface ;
 * - l'**entier de centimes** (`1250000`), qui permet de comparer et de
 *   sommer des montants sans jamais approcher.
 *
 * La conversion entre les deux passe **toujours** par la représentation
 * textuelle du `Decimal` : `toNumber()` n'est jamais appelé sur un montant.
 *
 * Module **pur** : aucune base de données, aucun `next/*`, aucun `next-intl`.
 */

/** Nombre de centimes par unité monétaire (FCFA). */
export const CENTS_PER_UNIT = 100;

/**
 * Nombre de chiffres **entiers** admissibles pour un montant.
 *
 * La colonne `Decimal(12, 2)` admet **dix** chiffres entiers : un montant
 * supérieur serait tronqué par la base. La borne est donc appliquée **avant**
 * l'écriture, et non par la base.
 */
export const MONEY_INTEGER_DIGITS = 10;

/**
 * Motif d'un montant : signe optionnel, chiffres entiers, puis au plus deux
 * décimales.
 *
 * Le **signe** est accepté : un écart de caisse peut être **négatif**
 * (manquant de caisse) et une marge peut l'être aussi (vente sous le coût de
 * revient). Un montant qui ne serait lu que dans son sens positif
 * ramènerait ces valeurs à zéro — un défaut **silencieux**, puisque le
 * résultat resterait un nombre plausible.
 */
const MONEY_PATTERN = new RegExp(
  `^-?\\d{1,${String(MONEY_INTEGER_DIGITS)}}(\\.\\d{1,2})?$`,
);

/**
 * Séparateurs de milliers tolérés dans une saisie.
 *
 * L'espace (`\s` — qui couvre déjà l'espace insécable `U+00A0` et l'espace
 * fine insécable `U+202F`), l'espace insécable, l'espace fine insécable et
 * l'apostrophe sont acceptés. Les deux caractères exotiques sont écrits en
 * **échappement** : un caractère insécable écrit en clair dans la source est
 * illisible et peut être altéré par un éditeur sans que la diff ne le montre.
 */
const THOUSANDS_SEPARATOR_PATTERN = /[\s\u00A0\u202F']/g;

/**
 * Convertit une saisie de montant en **centimes entiers**.
 *
 * Les séparateurs de milliers (espace ordinaire, espace insécable `U+00A0`,
 * espace fine insécable `U+202F`, apostrophe) et la **virgule**
 * décimale (`12500,50`) sont tolérés : la saisie d'un montant sur un clavier
 * de caisse ne suit pas toujours la convention locale.
 *
 * Le signe `-` est conservé : un écart de caisse manquant (`-500`) ou une
 * marge négative doivent rester **négatifs**, jamais ramenés à zéro.
 *
 * @param raw Saisie brute.
 * @returns Le montant en centimes, ou `null` si la saisie est illisible.
 */
export function parseMoneyToCents(raw: string): number | null {
  const normalized = raw
    .trim()
    .replace(THOUSANDS_SEPARATOR_PATTERN, "")
    .replace(",", ".");

  if (!MONEY_PATTERN.test(normalized)) {
    return null;
  }

  const negative = normalized.startsWith("-");
  const unsigned = negative ? normalized.slice(1) : normalized;

  const separatorIndex = unsigned.indexOf(".");
  const integerPart =
    separatorIndex === -1 ? unsigned : unsigned.slice(0, separatorIndex);
  const fractionPart =
    separatorIndex === -1 ? "" : unsigned.slice(separatorIndex + 1);

  const units = Number.parseInt(integerPart, 10);
  const cents = Number.parseInt(fractionPart.padEnd(2, "0").slice(0, 2), 10);

  const total = units * CENTS_PER_UNIT + cents;
  const signed = negative ? -total : total;

  return Number.isSafeInteger(signed) ? signed : null;
}

/**
 * Convertit un nombre de centimes en **chaîne décimale canonique**.
 *
 * @param cents Montant en centimes.
 * @returns La chaîne décimale (`"12500.00"`, `"-400.50"`).
 */
export function centsToDecimalString(cents: number): string {
  const truncated = Math.trunc(cents);
  const sign = truncated < 0 ? "-" : "";
  const absolute = Math.abs(truncated);

  const units = Math.floor(absolute / CENTS_PER_UNIT);
  const fraction = absolute % CENTS_PER_UNIT;

  return `${sign}${String(units)}.${String(fraction).padStart(2, "0")}`;
}

/**
 * Convertit un `Decimal` de la base en **centimes entiers**.
 *
 * La conversion passe par la représentation **textuelle** du `Decimal` :
 * aucune approximation binaire n'intervient (`RG-014`).
 *
 * @param value Montant de la base.
 * @returns Le montant en centimes.
 */
export function decimalToCents(value: Prisma.Decimal): number {
  return parseMoneyToCents(value.toFixed(2)) ?? 0;
}

/**
 * Convertit une valeur en `Decimal` exact.
 *
 * @param value Valeur d'entrée (`Decimal`, chaîne décimale ou nombre).
 * @returns Le `Decimal` correspondant.
 */
export function toDecimal(
  value: Prisma.Decimal | string | number,
): Prisma.Decimal {
  if (value instanceof Prisma.Decimal) {
    return value;
  }

  return new Prisma.Decimal(typeof value === "number" ? String(value) : value);
}

/**
 * Canonicalise un `Decimal` en **chaîne décimale** à deux décimales.
 *
 * Prisma sérialise un `Decimal` sans zéros inutiles (`"12500"`) : la forme
 * canonique (`"12500.00"`) est la seule comparable d'un agrégat à l'autre.
 *
 * @param value Montant.
 * @returns La chaîne décimale canonique.
 */
export function toDecimalString(value: Prisma.Decimal): string {
  return value.toFixed(2);
}

/**
 * Somme une liste de montants — **exactement**.
 *
 * @param values Montants à sommer.
 * @returns La somme.
 */
export function sumDecimals(
  values: readonly Prisma.Decimal[],
): Prisma.Decimal {
  let total = new Prisma.Decimal(0);

  for (const value of values) {
    total = total.plus(value);
  }

  return total;
}
