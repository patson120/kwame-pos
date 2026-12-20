/**
 * Somme **exacte** de montants décimaux — `RG-014`, `AD-13`.
 *
 * ## Pourquoi un calcul à part
 *
 * Les montants du projet sont des **chaînes décimales exactes** (`"15000.00"`) :
 * les additionner en `Float` introduirait une erreur d'arrondi visible au
 * centime près sur un tableau de caisse. La somme est donc faite en
 * **arithmétique entière** (`BigInt`), sur une échelle de **centimes**.
 *
 * ## Ce que le module ne fait pas
 *
 * Il ne dépend ni de Prisma, ni de `next/*`, ni de `next-intl` : il est donc
 * importable par un composant **client** (le tableau d'historique des shifts
 * agrège le chiffre d'affaires des lignes affichées) sans embarquer le
 * client Prisma dans le bundle.
 */

/** Échelle de calcul : **centimes**. */
const DECIMAL_SCALE = 100n;

/**
 * Convertit une chaîne décimale en unités entières (centimes).
 *
 * @param raw Montant décimal, éventuellement négatif.
 * @returns Les centimes, ou `null` si le montant est illisible.
 */
function toScaledUnits(raw: string): bigint | null {
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return null;
  }

  const isNegative = trimmed.startsWith("-");
  const body = isNegative ? trimmed.slice(1) : trimmed;
  const parts = body.split(".");

  const integerPart = parts[0] ?? "";
  const fractionPart = parts[1] ?? "";

  if (!/^\d*$/.test(integerPart) || !/^\d*$/.test(fractionPart)) {
    return null;
  }

  if (fractionPart.length > 2) {
    return null;
  }

  const units =
    BigInt(integerPart.length === 0 ? "0" : integerPart) * DECIMAL_SCALE +
    BigInt(fractionPart.padEnd(2, "0"));

  return isNegative ? -units : units;
}

/**
 * Convertit des centimes entiers en chaîne décimale canonique.
 *
 * @param units Centimes, éventuellement négatifs.
 * @returns La chaîne décimale (`"15000.00"`).
 */
function fromScaledUnits(units: bigint): string {
  const isNegative = units < 0n;
  const absolute = isNegative ? -units : units;

  const integerPart = (absolute / DECIMAL_SCALE).toString();
  const fractionPart = (absolute % DECIMAL_SCALE).toString().padStart(2, "0");

  const text = `${integerPart}.${fractionPart}`;

  return isNegative ? `-${text}` : text;
}

/**
 * Somme une liste de montants décimaux — **exactement**.
 *
 * Un montant illisible est **ignoré** : il ne corrompt pas le total, il
 * n'est simplement pas compté. La valeur retournée est toujours une chaîne
 * décimale à deux décimales, directement exploitable par `formatFCFA()`
 * (`RG-029`).
 *
 * @param values Montants à sommer, en chaînes décimales exactes.
 * @returns La somme, en chaîne décimale exacte.
 */
export function sumDecimalStrings(values: readonly string[]): string {
  let total = 0n;

  for (const value of values) {
    const units = toScaledUnits(value);

    if (units === null) {
      continue;
    }

    total += units;
  }

  return fromScaledUnits(total);
}
