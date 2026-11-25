import { computeLoyaltyDiscount } from "@/lib/customers-loyalty";

/**
 * Domaine **pur** de la **conversion des points de fidélité en remise** —
 * `FCT-702`, `CDC v2.21`, et les décisions de l'architecte `D2`, `D3`, `D7`
 * (sous-lot `P4.1 bis`).
 *
 * ## Ce que ce module contient
 *
 * - le **plafonnement** d'une conversion : par le total du ticket **et** par
 *   le solde de points du client (`D3`) ;
 * - le calcul de la **remise** obtenue — un **multiple exact** de la valeur du
 *   point, donc **jamais** de centime (`RG-014`) ;
 * - la **valeur réglée** d'une vente, base de la fidélité gagnée : argent
 *   encaissé **+** points convertis, **crédit exclu** (`D7`, `RG-019`).
 *
 * ## Ce que ce module ne fait pas
 *
 * Il ne lit ni n'écrit quoi que ce soit : il est **branchable tel quel** par
 * la caisse, par le service de vente et par un test unitaire, sans effet de
 * bord. La **consommation** des points est un **effet de la vente** : elle
 * appartient à la transaction unique de `P3.8a` (`RG-001`) et passe par le
 * service `redeemLoyaltyPointsInTransaction` (`P4.1`), appelé avec le `tx` de
 * la vente (`D5`).
 *
 * ## Le **serveur fait foi** (`D2`)
 *
 * Le caissier ne transmet **jamais** un montant de remise : il demande un
 * nombre de points. Le nombre de points, la valeur du point et le montant de
 * la remise sont **recalculés côté serveur**, dans la transaction de la vente.
 *
 * Module **pur** : aucune dépendance à Prisma, à `next/*` ou à `next-intl`.
 */

/**
 * Valeur **par défaut** d'un point de fidélité, en FCFA — `FCT-702`.
 *
 * Elle correspond à la valeur d'amorçage de `ShopSettings.loyaltyPointValue`
 * (1 000 FCFA = 1 point) et ne sert que de **filet de sécurité**, lorsque les
 * paramètres de la boutique n'ont pas encore été lus.
 */
export const POS_LOYALTY_DEFAULT_POINT_VALUE = 1000;

/**
 * Nombre de centimes par FCFA.
 */
const CENTS_PER_FCFA = 100;

/**
 * Codes de refus de la **conversion de fidélité** — `FCT-702`, `D3`.
 *
 * Aucun de ces codes ne divulgue d'information sensible : ils sont
 * **explicites** et ne contiennent jamais de trace SQL, de code PIN ni de
 * référence de transaction mobile.
 */
export type PosLoyaltyErrorCode =
  /** Aucun client associé à la vente : la conversion n'a pas de destinataire. */
  | "no-customer"
  /** Le client n'a **aucun** point : il n'y a rien à convertir. */
  | "no-points"
  /** Le client n'a **pas assez** de points pour la conversion demandée. */
  | "insufficient-points"
  /** La valeur du point en vigueur est nulle ou illisible. */
  | "invalid-point-value"
  /** Le nombre de points demandé est illisible. */
  | "invalid-points";

/**
 * Conversion de fidélité **résolue** — `D3`.
 */
export interface PosLoyaltyConversion {
  /** Points **effectivement** consommés (`D3`). */
  readonly points: number;
  /** Valeur d'un point, en FCFA. */
  readonly pointValue: number;
  /** Remise obtenue, en **centimes entiers** (multiple exact de la valeur). */
  readonly discountCents: number;
  /** Remise obtenue, en **chaîne décimale exacte** (`"2000.00"`). */
  readonly discountAmount: string;
  /**
   * `true` si le nombre de points a été **réduit** au maximum que le total du
   * ticket peut absorber (`D3`).
   */
  readonly clamped: boolean;
}

/**
 * Résultat de la résolution d'une conversion de fidélité.
 */
export type PosLoyaltyConversionResult =
  | { readonly ok: true; readonly data: PosLoyaltyConversion }
  | { readonly ok: false; readonly code: PosLoyaltyErrorCode };

/**
 * Calcule la **valeur d'un point**, en centimes entiers.
 *
 * @param pointValue Valeur d'un point, en FCFA.
 * @returns La valeur en centimes, ou `null` si elle est invalide.
 */
export function loyaltyPointValueCents(pointValue: number): number | null {
  if (!Number.isSafeInteger(pointValue) || pointValue < 1) {
    return null;
  }

  return pointValue * CENTS_PER_FCFA;
}

/**
 * Calcule le **maximum** de points absorbable par un ticket — `D3`.
 *
 * ## La règle
 *
 * ```
 * max points = min(solde du client, ⌊total du ticket ÷ valeur d'un point⌋)
 * ```
 *
 * La remise ne peut donc jamais dépasser le **total du ticket** (`D3`), et les
 * points consommés ne peuvent jamais dépasser le **solde** du client (`D3`).
 *
 * @param input Total du ticket (en centimes), valeur du point (en FCFA) et
 *              solde de points du client.
 * @returns Le nombre maximal de points absorbables.
 */
export function maxRedeemablePoints(input: {
  /** Total du ticket, en centimes entiers. */
  readonly ticketTotalCents: number;
  /** Valeur d'un point, en FCFA. */
  readonly pointValue: number;
  /** Solde de points du client. */
  readonly customerPoints: number;
}): number {
  const valueCents = loyaltyPointValueCents(input.pointValue);

  if (valueCents === null) {
    return 0;
  }

  if (
    !Number.isSafeInteger(input.ticketTotalCents) ||
    input.ticketTotalCents <= 0
  ) {
    return 0;
  }

  const ticketPoints = Math.floor(input.ticketTotalCents / valueCents);
  const customerPoints =
    Number.isSafeInteger(input.customerPoints) && input.customerPoints > 0
      ? input.customerPoints
      : 0;

  return Math.min(ticketPoints, customerPoints);
}

/**
 * Résout une **conversion de fidélité** — `D2`, `D3`.
 *
 * ## Ce que fait la fonction
 *
 * 1. elle refuse les cas **typés** : pas de client (`no-customer`), solde nul
 *    (`no-points`), solde insuffisant (`insufficient-points`), valeur du point
 *    nulle (`invalid-point-value`), nombre de points illisible
 *    (`invalid-points`) ;
 * 2. elle **plafonne** la conversion au maximum que le **total du ticket** peut
 *    absorber : le serveur **accorde alors le maximum possible** et **rapporte
 *    le nombre de points effectivement consommés** (`D3`) ;
 * 3. elle renvoie la **remise** correspondante : un **multiple exact** de la
 *    valeur du point, donc **jamais** de centime (`RG-014`).
 *
 * ## La remise est **bornée par le ticket**
 *
 * Une conversion ne peut pas rendre le ticket négatif : la remise est donc
 * au plus égale au total du ticket. Aucun point n'est **perdu** : les points
 * consommés correspondent **exactement** à la remise accordée.
 *
 * @param request Conversion demandée (points, solde, valeur du point, total).
 * @returns La conversion résolue, ou le code de refus.
 */
export function computeLoyaltyConversion(request: {
  /** Client visé (`null` si la vente n'a pas de client). */
  readonly customerId: string | null;
  /** Nombre de points demandés par le caissier. */
  readonly requestedPoints: number;
  /** Solde de points du client, **relu en base**. */
  readonly customerPoints: number;
  /** Valeur d'un point, en FCFA. */
  readonly pointValue: number;
  /** Total du ticket **avant** conversion, en centimes entiers. */
  readonly ticketTotalCents: number;
}): PosLoyaltyConversionResult {
  const customerId = (request.customerId ?? "").trim();

  if (customerId === "") {
    return { ok: false, code: "no-customer" };
  }

  if (
    !Number.isSafeInteger(request.requestedPoints) ||
    request.requestedPoints < 0
  ) {
    return { ok: false, code: "invalid-points" };
  }

  if (
    !Number.isSafeInteger(request.customerPoints) ||
    request.customerPoints < 0
  ) {
    return { ok: false, code: "invalid-points" };
  }

  if (loyaltyPointValueCents(request.pointValue) === null) {
    return { ok: false, code: "invalid-point-value" };
  }

  /* Aucun point demandé : il n'y a rien à convertir. */
  if (request.requestedPoints === 0) {
    return {
      ok: true,
      data: {
        points: 0,
        pointValue: request.pointValue,
        discountCents: 0,
        discountAmount: "0.00",
        clamped: false,
      },
    };
  }

  if (request.customerPoints === 0) {
    return { ok: false, code: "no-points" };
  }

  if (request.requestedPoints > request.customerPoints) {
    return { ok: false, code: "insufficient-points" };
  }

  const valueCents = loyaltyPointValueCents(request.pointValue) ?? 0;

  /*
   * Le **plafond** est le maximum que le total du ticket peut absorber : le
   * serveur accorde alors le maximum possible (`D3`).
   */
  const ticketPoints =
    Number.isSafeInteger(request.ticketTotalCents) &&
    request.ticketTotalCents > 0
      ? Math.floor(request.ticketTotalCents / valueCents)
      : 0;

  const points = Math.min(request.requestedPoints, ticketPoints);
  const clamped = points < request.requestedPoints;

  if (points === 0) {
    /*
     * Le ticket ne peut absorber **aucun** point : aucune remise n'est
     * accordée, et aucun point n'est consommé.
     */
    return {
      ok: true,
      data: {
        points: 0,
        pointValue: request.pointValue,
        discountCents: 0,
        discountAmount: "0.00",
        clamped: true,
      },
    };
  }

  const discount = computeLoyaltyDiscount(points, request.pointValue);

  if (!discount.ok) {
    return {
      ok: false,
      code:
        discount.code === "invalid-point-value"
          ? "invalid-point-value"
          : "invalid-points",
    };
  }

  return {
    ok: true,
    data: {
      points: discount.points,
      pointValue: discount.pointValue,
      discountCents: discount.discountCents,
      discountAmount: discount.discountAmount,
      clamped,
    },
  };
}

/**
 * Borne la **saisie** du nombre de points à convertir — `C4`.
 *
 * ## La règle
 *
 * La saisie ne peut jamais porter **plus** de points que le maximum
 * convertible (`D3`) : elle est donc ramenée à ce maximum.
 *
 * ## Ce que la fonction ne décide **pas**
 *
 * Elle ne porte **aucune** règle métier : le serveur reste le **seul
 * maître** (`D2`). C'est une simple **ergonomie** — le caissier ne tombe pas
 * dans un refus du serveur pour une saisie impossible, et le bouton
 * « maximum » reste cohérent avec la borne.
 *
 * @param input Saisie brute du caissier et maximum convertible.
 * @returns La saisie bornée.
 */
export function boundLoyaltyPointsInput(input: {
  /** Saisie brute du caissier. */
  readonly value: string;
  /** Maximum convertible annoncé (`D3`). */
  readonly maxPoints: number;
}): string {
  const digits = input.value.replace(/\D/g, "");

  if (digits === "") {
    return "";
  }

  const parsed = Number.parseInt(digits, 10);

  if (!Number.isSafeInteger(parsed) || parsed <= input.maxPoints) {
    return digits;
  }

  return String(Math.max(0, input.maxPoints));
}

/**
 * Indique si l'**entrée de conversion** doit être affichée — `D1`.
 *
 * ## Les trois conditions
 *
 * 1. un **client est sélectionné** ;
 * 2. son **solde de points est strictement positif** ;
 * 3. la **valeur du point en vigueur est strictement positive**.
 *
 * Ce qui n'est pas applicable **n'est pas rendu** : aucun bouton désactivé
 * hors opération en cours (`AD-08`).
 *
 * @param input Client sélectionné, valeur du point en vigueur.
 * @returns `true` si l'entrée de conversion doit être affichée.
 */
export function isLoyaltyConversionAvailable(input: {
  /** Client sélectionné (`null` si aucun). */
  readonly customerId: string | null;
  /** Solde de points du client. */
  readonly customerPoints: number;
  /** Valeur d'un point, en FCFA (`null` si elle n'a pas encore été lue). */
  readonly pointValue: number | null;
}): boolean {
  if ((input.customerId ?? "").trim() === "") {
    return false;
  }

  if (
    !Number.isSafeInteger(input.customerPoints) ||
    input.customerPoints <= 0
  ) {
    return false;
  }

  if (input.pointValue === null || input.pointValue <= 0) {
    return false;
  }

  return true;
}

/**
 * Calcule la **valeur réglée** d'une vente — base de la fidélité gagnée
 * (`D7`, `RG-019`).
 *
 * ## La règle
 *
 * ```
 * valeur réglée = argent encaissé (espèces + MoMo + OM, montants nets)
 *                + points convertis
 * ```
 *
 * Le **crédit** en est **exclu** (`RG-019`) : une vente 100 % créditée vaut
 * toujours **zéro** point.
 *
 * ## Pourquoi les points convertis **comptent** (`D7`)
 *
 * Sans cette extension, un client qui convertit ses points **perdrait** des
 * points sur la même vente : la réduction du total amoindrirait la base du
 * calcul. Les points convertis sont donc **comptés** dans la valeur réglée :
 * la conversion est alors **neutre** pour la fidélité gagnée.
 *
 * @param input Montant encaissé et montant des points convertis, en centimes.
 * @returns La valeur réglée, en centimes entiers.
 */
export function computeSettledValueCents(input: {
  /** Argent encaissé, en centimes entiers (crédit exclu). */
  readonly collectedCents: number;
  /** Remise obtenue par conversion de points, en centimes entiers. */
  readonly redeemedPointsCents: number;
}): number {
  const collected =
    Number.isSafeInteger(input.collectedCents) && input.collectedCents > 0
      ? input.collectedCents
      : 0;

  const redeemed =
    Number.isSafeInteger(input.redeemedPointsCents) &&
    input.redeemedPointsCents > 0
      ? input.redeemedPointsCents
      : 0;

  return collected + redeemed;
}
