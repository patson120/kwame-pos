/**
 * Helper de formatage monétaire en FCFA — exigence `RG-029`.
 *
 * Format de sortie : `15 000 FCFA`
 *  - aucun centime affiché (arrondi à l'unité, mode commercial « half-up » symétrique) ;
 *  - séparateur de milliers : espace insécable U+00A0 (`15 000`) ;
 *  - suffixe devise : `FCFA`, précédé d'une espace normale.
 *
 * Précision : aucun montant n'est converti en `Float`. Les valeurs issues de Prisma
 * (`Decimal @db.Decimal(12, 2)`) sont converties via leur représentation décimale
 * exacte (`toString()`), jamais via `toNumber()`. Les entrées `number` sont traitées
 * comme des décimales textuelles (`String(value)`), ce qui évite les artefacts de
 * la représentation binaire flottante (ex. `0.1 + 0.2`).
 */

/** Symbole de la devise affichée. */
export const FCFA_CURRENCY = "FCFA";

/** Séparateur de milliers : espace insécable (U+00A0). */
export const FCFA_THOUSANDS_SEPARATOR = "\u00A0";

/**
 * Descripteur structurel d'un `Prisma.Decimal`.
 *
 * `Prisma.Decimal` (wrapper de `decimal.js`) expose `toString()` : il satisfait donc
 * ce contrat sans créer de dépendance runtime entre le design system et Prisma.
 */
export interface DecimalLike {
  toString(): string;
}

/** Montants acceptés par {@link formatFCFA}. */
export type FCFAAmount = DecimalLike | number | string;

/** Options de rendu de {@link formatFCFA}. */
export interface FormatFCFAOptions {
  /**
   * Ajoute le suffixe ` FCFA`.
   *
   * @defaultValue `true`
   */
  readonly withCurrency?: boolean;
}

const DECIMAL_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const EXPONENT_PATTERN = /^([+-]?)(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/;
const THOUSANDS_SEPARATORS_PATTERN = /[\s\u00A0\u202F']/g;
const LEADING_ZEROS_PATTERN = /^0+(?=\d)/;
const GROUPING_PATTERN = /\B(?=(\d{3})+(?!\d))/g;

interface ParsedAmount {
  readonly negative: boolean;
  readonly integerDigits: string;
  readonly fractionDigits: string;
}

interface RoundedAmount {
  readonly negative: boolean;
  readonly units: string;
}

/**
 * Étend une notation exponentielle (`1e+21`) en notation décimale plate.
 */
function expandExponentialNotation(raw: string): string {
  const match = EXPONENT_PATTERN.exec(raw);
  if (match === null) {
    return raw;
  }

  const sign = match[1] ?? "";
  const integerPart = match[2] ?? "0";
  const fractionPart = match[3] ?? "";
  const exponent = Number(match[4] ?? "0");
  const digits = `${integerPart}${fractionPart}`;
  const decimalIndex = integerPart.length + exponent;

  if (decimalIndex <= 0) {
    return `${sign}0.${"0".repeat(-decimalIndex)}${digits}`;
  }
  if (decimalIndex >= digits.length) {
    return `${sign}${digits}${"0".repeat(decimalIndex - digits.length)}`;
  }
  return `${sign}${digits.slice(0, decimalIndex)}.${digits.slice(decimalIndex)}`;
}

/**
 * Normalise une chaîne numérique : suppression des séparateurs de milliers (espace,
 * espace insécable, apostrophe), gestion de la virgule décimale, expansion exponentielle.
 */
function sanitizeNumericString(raw: string): string {
  const withoutSeparators = raw.replace(THOUSANDS_SEPARATORS_PATTERN, "");

  if (withoutSeparators.includes(",") && withoutSeparators.includes(".")) {
    return expandExponentialNotation(withoutSeparators.replace(/,/g, ""));
  }
  return expandExponentialNotation(withoutSeparators.replace(",", "."));
}

/**
 * Extrait la représentation décimale textuelle d'un montant.
 */
function toNumericString(value: FCFAAmount | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? sanitizeNumericString(String(value)) : null;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : sanitizeNumericString(trimmed);
  }

  const fromDecimal = value.toString().trim();
  return fromDecimal.length === 0 ? null : sanitizeNumericString(fromDecimal);
}

/**
 * Découpe la représentation décimale normalisée en signe, partie entière et décimales.
 */
function parseAmount(value: FCFAAmount | null | undefined): ParsedAmount | null {
  const raw = toNumericString(value);
  if (raw === null || !DECIMAL_PATTERN.test(raw)) {
    return null;
  }

  const negative = raw.startsWith("-");
  const unsigned = raw.replace(/^[+-]/, "");
  const dotIndex = unsigned.indexOf(".");
  const integerDigits = dotIndex === -1 ? unsigned : unsigned.slice(0, dotIndex);
  const fractionDigits = dotIndex === -1 ? "" : unsigned.slice(dotIndex + 1);

  if (integerDigits.length === 0 && fractionDigits.length === 0) {
    return null;
  }

  return {
    negative,
    integerDigits: integerDigits.length === 0 ? "0" : integerDigits,
    fractionDigits,
  };
}

/**
 * Incrémente une chaîne de chiffres décimaux (`"999"` → `"1000"`).
 */
function incrementDigits(digits: string): string {
  const characters = digits.split("");
  let index = characters.length - 1;

  while (index >= 0) {
    const current = characters[index];
    if (current === undefined) {
      break;
    }
    if (current !== "9") {
      characters[index] = String(Number(current) + 1);
      return characters.join("");
    }
    characters[index] = "0";
    index -= 1;
  }

  return `1${characters.join("")}`;
}

/**
 * Arrondi commercial « half-up » symétrique vers l'unité la plus proche :
 * `1.5` → `2`, `2.5` → `3`, `-1.5` → `-2`, `-2.5` → `-3`.
 *
 * Le signe `-` n'est conservé que si le résultat est non nul (pas de « -0 »).
 */
function roundToUnits(parsed: ParsedAmount): RoundedAmount {
  const units = parsed.integerDigits.replace(LEADING_ZEROS_PATTERN, "");
  const firstFractionDigit = parsed.fractionDigits.charAt(0);
  const shouldRoundUp = firstFractionDigit >= "5";
  const roundedUnits = shouldRoundUp ? incrementDigits(units) : units;
  const isZero = /^0+$/.test(roundedUnits);

  return {
    negative: parsed.negative && !isZero,
    units: roundedUnits,
  };
}

/**
 * Insère le séparateur de milliers (espace insécable) tous les trois chiffres.
 */
function groupThousands(units: string): string {
  return units.replace(GROUPING_PATTERN, FCFA_THOUSANDS_SEPARATOR);
}

/**
 * Formate un montant en FCFA — `RG-029`.
 *
 * @param value Montant d'entrée : `Prisma.Decimal`, `number` ou `string`.
 * @param options Options de rendu (suffixe devise).
 * @returns Montant arrondi à l'unité, séparateurs de milliers insécables et suffixe `FCFA`.
 *
 * Comportement documenté :
 *  - arrondi commercial « half-up » symétrique (demi-unité arrondie à l'unité supérieure
 *    en magnitude : `1.5` → `2`, `-1.5` → `-2`), choisi parce que les montants FCFA
 *    sont comptés en unités entières (pas de centime en usage) et que l'arrondi
 *    « away from zero » est le mode attendu en comptabilité de caisse ;
 *  - `null`, `undefined`, `NaN`, `Infinity` et les chaînes non numériques renvoient la
 *    valeur neutre `0 FCFA` : le point de vente ne doit jamais interrompre l'impression
 *    d'un ticket pour une donnée absente ;
 *  - le signe négatif est conservé (remboursements, debts) sauf si le montant arrondi
 *    vaut zéro.
 */
export function formatFCFA(
  value: FCFAAmount | null | undefined,
  options: FormatFCFAOptions = {},
): string {
  const withCurrency = options.withCurrency ?? true;
  const parsed = parseAmount(value);

  if (parsed === null) {
    return withCurrency ? `0 ${FCFA_CURRENCY}` : "0";
  }

  const { negative, units } = roundToUnits(parsed);
  const sign = negative ? "-" : "";
  const grouped = groupThousands(units);

  return withCurrency ? `${sign}${grouped} ${FCFA_CURRENCY}` : `${sign}${grouped}`;
}
