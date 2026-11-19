import { PaymentMethod, Prisma } from "@prisma/client";

/**
 * Arithmétique de caisse — `RG-022`, `RG-024`, `AD-13`.
 *
 * ## Les montants sont des `Decimal`, jamais des `Float`
 *
 * Tous les calculs (montant attendu, écart) sont faits en `Prisma.Decimal` :
 * la base stocke les montants en `Decimal(12, 2)` (§12) et un calcul en
 * arithmétique flottante produirait des écarts de centimes sur les sommes
 * de caisse — un écart de centimes étant précisément ce que le Blind Close
 * cherche à détecter (`RG-023`), il ne peut pas être lui-même entaché
 * d'arrondi binaire (`AD-13`).
 *
 * ## La formule de `RG-022`
 *
 * ```text
 * expectedCash = startingCash + Σ(ventes Cash) + Σ(Pay-In) − Σ(Pay-Out)
 * ```
 *
 * Les ventes retenues sont les ventes **payées** du shift (`status = PAID`).
 * Le cash compté dans le tiroir est l'**encaissement effectif** :
 *
 * - vente `CASH` : `amountTendered − changeGiven` (le rendu de monnaie est
 *   sorti du tiroir, il ne s'y ajoute donc pas) ;
 * - vente `SPLIT` : somme des composantes `CASH` du fractionnement ;
 * - toute autre modalité (`MOMO`, `ORANGE_MONEY`, `CREDIT`) : **rien** — les
 *   espèces de la boutique et les soldes Mobile Money sont suivis **separément**
 *   (`RG-025`).
 */

/** Montant nul, dans la représentation exacte de la base. */
function zero(): Prisma.Decimal {
  return new Prisma.Decimal(0);
}

/**
 * Vente lue pour le calcul du cash encaissé d'un shift.
 */
export interface ShiftSaleCashInput {
  /** Modalité principale de la vente. */
  readonly paymentMethod: PaymentMethod;
  /** Montant remis par le client. */
  readonly amountTendered: Prisma.Decimal;
  /** Monnaie rendue (sortie du tiroir). */
  readonly changeGiven: Prisma.Decimal;
  /** Détail du fractionnement (ventes `SPLIT`). */
  readonly payments: readonly {
    /** Modalité de la composante. */
    readonly method: PaymentMethod;
    /** Montant de la composante. */
    readonly amount: Prisma.Decimal;
  }[];
}

/**
 * Cash effectivement encaissé sur une vente.
 *
 * @param sale Vente lue.
 * @returns Le montant d'espèces entrées dans le tiroir.
 */
export function saleCashReceived(sale: ShiftSaleCashInput): Prisma.Decimal {
  if (sale.paymentMethod === PaymentMethod.CASH) {
    return sale.amountTendered.minus(sale.changeGiven);
  }

  if (sale.paymentMethod === PaymentMethod.SPLIT) {
    return sale.payments
      .filter((payment) => payment.method === PaymentMethod.CASH)
      .reduce((total, payment) => total.plus(payment.amount), zero());
  }

  return zero();
}

/**
 * Somme le cash encaissé sur un ensemble de ventes payées.
 *
 * @param sales Ventes payées du shift.
 * @returns Le total des espèces entrées dans le tiroir.
 */
export function sumCashReceived(
  sales: readonly ShiftSaleCashInput[],
): Prisma.Decimal {
  return sales.reduce(
    (total, sale) => total.plus(saleCashReceived(sale)),
    zero(),
  );
}

/**
 * Somme une liste de montants décimaux.
 *
 * @param values Montants à sommer.
 * @returns La somme exacte.
 */
export function sumDecimals(values: readonly Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce((total, value) => total.plus(value), zero());
}

/**
 * Éléments du calcul du montant attendu — `RG-022`.
 */
export interface ExpectedCashInput {
  /** Fond de caisse déclaré à l'ouverture. */
  readonly startingCash: Prisma.Decimal;
  /** Cash encaissé par les ventes payées du shift. */
  readonly cashReceived: Prisma.Decimal;
  /** Total des Pay-In du shift. */
  readonly payInTotal: Prisma.Decimal;
  /** Total des Pay-Out du shift. */
  readonly payOutTotal: Prisma.Decimal;
}

/**
 * Calcule le **montant attendu** en caisse — `RG-022`.
 *
 * ```text
 * expectedCash = startingCash + Σ(ventes Cash) + Σ(Pay-In) − Σ(Pay-Out)
 * ```
 *
 * @param input Éléments du calcul.
 * @returns Le montant attendu, en `Decimal` exact.
 */
export function computeExpectedCash(input: ExpectedCashInput): Prisma.Decimal {
  return input.startingCash
    .plus(input.cashReceived)
    .plus(input.payInTotal)
    .minus(input.payOutTotal);
}

/**
 * Calcule l'**écart** de caisse — `RG-023`.
 *
 * ```text
 * écart = actualCash − expectedCash
 * ```
 *
 * L'écart est **positif** quand le tiroir contient plus que l'attendu, et
 * **négatif** quand il contient moins.
 *
 * @param expected Montant attendu.
 * @param actual Montant compté.
 * @returns L'écart, en `Decimal` exact.
 */
export function computeCashDifference(
  expected: Prisma.Decimal,
  actual: Prisma.Decimal,
): Prisma.Decimal {
  return actual.minus(expected);
}

/**
 * Indique si un écart de caisse est constatable.
 *
 * @param difference Écart calculé.
 * @returns `true` si l'écart est non nul.
 */
export function hasCashDifference(difference: Prisma.Decimal): boolean {
  return !difference.isZero();
}
