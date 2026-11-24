/**
 * Domaine **pur** de la **fidélité** — conversion des points en remise —
 * `FCT-702`, décision `D5` de l'architecte (sous-lot `P4.1`).
 *
 * ## Ce que ce module contient
 *
 * - la **valeur du point** par défaut (`1 000 FCFA = 1 point`) ;
 * - la conversion **points → montant de remise** ;
 * - la conversion inverse **montant → points**, qui **arrondit au multiple
 *   de la valeur du point**.
 *
 * ## L'arithmétique est **entière** (`RG-014`, `AD-05`)
 *
 * Les montants sont manipulés en **centimes entiers** : aucun flottant n'est
 * traversé. La valeur d'un point est un **entier de FCFA** (colonne
 * `ShopSettings.loyaltyPointValue`), la remise obtenue est donc **exacte** et
 * ne porte **jamais** de centime.
 *
 * ## L'arrondi est **au multiple de la valeur du point**
 *
 * Une remise de points est toujours un **nombre entier de points** :
 * convertir un montant en points arrondit donc **par défaut** (au multiple
 * de la valeur du point), jamais à l'unité de FCFA. Un point « perdu » ne
 * constitue donc jamais une remise non entière.
 *
 * ## Aucun effet de bord
 *
 * Ce module ne lit ni n'écrit quoi que ce soit : il est **branchable tel
 * quel** par la caisse (`P4.1 bis`), qui appliquera la conversion **dans la
 * transaction unique** de la vente (`RG-001`).
 *
 * ## La conversion est **uniquement** un effet de vente
 *
 * Une remise de fidélité n'a de sens qu'**appliquée à une vente** : il n'existe
 * donc **aucun** chemin de consommation de points **hors vente** (`RG-001`).
 * Le module ne fait qu'exposer la règle de calcul ; la consommation elle-même
 * est un **effet de la vente**, porté par la transaction de vente.
 *
 * Module **pur** : aucune dépendance à Prisma, à `next/*` ou à `next-intl`.
 */

/**
 * Valeur **par défaut** d'un point de fidélité, en FCFA — `FCT-702`.
 *
 * Le CDC fixe `1 000 FCFA = 1 point` : c'est la valeur d'amorçage de
 * `ShopSettings.loyaltyPointValue`, et la valeur **de repli** du domaine
 * lorsque les paramètres n'ont pas encore été lus.
 */
export const DEFAULT_LOYALTY_POINT_VALUE = 1000;

/**
 * Nombre de centimes par FCFA.
 */
const CENTS_PER_FCFA = 100;

/**
 * Résultat d'une conversion de fidélité.
 */
export type LoyaltyConversionResult =
  | {
      readonly ok: true;
      /** Nombre de points convertis. */
      readonly points: number;
      /** Valeur d'un point, en FCFA. */
      readonly pointValue: number;
      /** Remise obtenue, en centimes (multiple exact de la valeur du point). */
      readonly discountCents: number;
      /** Remise obtenue, en chaîne décimale exacte (`"10000.00"`). */
      readonly discountAmount: string;
    }
  | {
      readonly ok: false;
      /** Motif du refus. */
      readonly code: "invalid-points" | "invalid-point-value";
    };

/**
 * Vérifie qu'un nombre de points est **exploitable**.
 *
 * @param points Nombre de points.
 * @returns `true` si le nombre de points est un entier positif ou nul.
 */
function isValidPointCount(points: number): boolean {
  return Number.isSafeInteger(points) && points >= 0;
}

/**
 * Vérifie qu'une valeur de point est **exploitable** — `D4`.
 *
 * @param pointValue Valeur d'un point, en FCFA.
 * @returns `true` si la valeur est un entier au moins égal à 1.
 */
function isValidPointValue(pointValue: number): boolean {
  return Number.isSafeInteger(pointValue) && pointValue >= 1;
}

/**
 * Convertit un nombre de points en **montant de remise**.
 *
 * ## La règle
 *
 * ```
 * remise (centimes) = points × valeur du point (FCFA) × 100
 * ```
 *
 * La remise est donc **exacte** : elle est un multiple entier de la valeur
 * du point, et ne porte **jamais** de centime.
 *
 * @param points Nombre de points à convertir.
 * @param pointValue Valeur d'un point, en FCFA.
 * @returns Le résultat de la conversion.
 */
export function convertPointsToDiscount(
  points: number,
  pointValue: number,
): LoyaltyConversionResult {
  if (!isValidPointCount(points)) {
    return { ok: false, code: "invalid-points" };
  }

  if (!isValidPointValue(pointValue)) {
    return { ok: false, code: "invalid-point-value" };
  }

  const discountCents = points * pointValue * CENTS_PER_FCFA;

  if (!Number.isSafeInteger(discountCents)) {
    return { ok: false, code: "invalid-points" };
  }

  return {
    ok: true,
    points,
    pointValue,
    discountCents,
    discountAmount: (discountCents / CENTS_PER_FCFA).toFixed(2),
  };
}

/**
 * Convertit un **montant de remise** en nombre de points.
 *
 * ## L'arrondi
 *
 * Le nombre de points est **arrondi au multiple de la valeur du point** :
 * `points = ⌊montant ÷ valeur du point⌋`. Le montant effectivement
 * convertible est donc toujours un multiple **exact** de la valeur du point
 * — il n'y a jamais de « remainder » de FCFA : appliquer une remise de
 * points à la caisse ne peut donc jamais produire un montant non entier.
 *
 * @param discountCents Montant de la remise, en centimes.
 * @param pointValue Valeur d'un point, en FCFA.
 * @returns Le résultat de la conversion.
 */
export function convertDiscountToPoints(
  discountCents: number,
  pointValue: number,
): LoyaltyConversionResult {
  if (!Number.isSafeInteger(discountCents) || discountCents < 0) {
    return { ok: false, code: "invalid-points" };
  }

  if (!isValidPointValue(pointValue)) {
    return { ok: false, code: "invalid-point-value" };
  }

  const points = Math.floor(discountCents / (pointValue * CENTS_PER_FCFA));

  return {
    ok: true,
    points,
    pointValue,
    discountCents: points * pointValue * CENTS_PER_FCFA,
    discountAmount: ((points * pointValue * CENTS_PER_FCFA) / CENTS_PER_FCFA).toFixed(
      2,
    ),
  };
}

/**
 * Calcule la **remise** correspondant à des points, sous la forme d'un
 * **multiple de la valeur du point**.
 *
 * La fonction est le point d'entrée **unique** de la conversion : elle est
 * utilisée par le service serveur (`src/server/customers/loyalty.ts`) comme
 * par la caisse (`P4.1 bis`).
 *
 * @param points Nombre de points à convertir.
 * @param pointValue Valeur d'un point, en FCFA.
 * @returns La remise (en centimes et en chaîne décimale), ou le motif du
 *          refus.
 */
export function computeLoyaltyDiscount(
  points: number,
  pointValue: number,
): LoyaltyConversionResult {
  return convertPointsToDiscount(points, pointValue);
}

/**
 * Codes d'erreur propres à la **conversion de points** — `FCT-702`, `D5`.
 *
 * ## La conversion est **uniquement** un effet de vente
 *
 * La conversion est un **effet interne** de la vente : elle n'a de sens
 * qu'appliquée à un ticket (`RG-001`). Aucun de ces codes ne correspond
 * donc à un refus de **session** (`unauthenticated`, `access-denied`) : ces
 * refus-là sont traités en amont, par le middleware et par l'appelant.
 */
export type LoyaltyErrorCode =
  /**
   * L'appelant ne porte pas les permissions requises (`checkout` **et**
   * `discounts`) : la conversion produit une remise, elle est donc réservée.
   */
  | "forbidden"
  /** Le client visé n'existe pas. */
  | "not-found"
  /** Le nombre de points demandé est invalide. */
  | "invalid-points"
  /** Le client ne porte pas assez de points. */
  | "insufficient-points"
  /** La valeur du point de fidélité est invalide. */
  | "invalid-point-value";

