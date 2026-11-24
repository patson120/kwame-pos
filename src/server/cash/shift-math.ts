import { PaymentMethod, Prisma, TicketStatus } from "@prisma/client";

/**
 * Arithmétique de caisse — `RG-022`, `RG-024`, `AD-13`, `CDC v2.9`.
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
 * ## La formule de `RG-022` (formule `CDC v2.19`)
 *
 * ```text
 * expectedCash = startingCash + Σ(ventes Cash) + Σ(Pay-In) − Σ(Pay-Out) − Σ(remboursements Cash)
 * ```
 *
 * Les ventes retenues sont les ventes **encaissées dans le tiroir** du
 * shift (`PAID` **ou** `REFUNDED` — voir « Les **deux** agrégats »). Le cash
 * compté dans le tiroir est l'**encaissement effectif** :
 *
 * - vente `CASH` : `amountTendered − changeGiven` (le rendu de monnaie est
 *   sortie du tiroir, il ne s'y ajoute donc pas) ;
 * - vente `SPLIT` : somme des composantes `CASH` du fractionnement ;
 * - toute autre modalité (`MOMO`, `ORANGE_MONEY`, `CREDIT`) : **rien** — les
 *   espèces de la boutique et les soldes Mobile Money sont suivis **separément**
 *   (`RG-025`).
 *
 * ## Les **deux** agrégats (`RG-022`, `CDC v2.19`)
 *
 * Le CDC distingue désormais **deux** grandeurs, qu'il ne faut **jamais**
 * confondre :
 *
 * | Agrégat | Ce qu'il mesure | Ventes `REFUNDED` |
 * | :--- | :--- | :--- |
 * | **caisse** | ce qui est **réellement** entré ou sorti du tiroir | **comptées** (l'argent y est entré) |
 * | **commercial** | le chiffre d'affaires | **exclues** (une vente remboursée n'est pas du CA) |
 *
 * L'agrégat de **caisse** est porté par {@link isCollectedSale} : une vente
 * encaissée reste comptée dans le shift où elle a eu lieu, **même si elle est
 * désormais `REFUNDED`** — l'argent y est entré. Le remboursement est, lui,
 * une **sortie** : un mouvement `ShiftCashMovement` de type `REFUND`, porté
 * par le shift **courant**.
 *
 * L'agrégat **commercial** est porté par {@link isPaidSale} : une vente
 * remboursée **sort** du chiffre d'affaires.
 *
 * Une vente n'est donc **jamais comptée deux fois** : dans un même shift, le
 * reçu d'encaissement et le mouvement de remboursement se **neutralisent**
 * (attendu du tiroir : `0`), et dans deux shifts distincts, l'ancien reste
 * à `+montant` et le nouveau à `−montant`.
 *
 * ## L'invariant « `PAID` ⇒ mode de paiement présent » (CDC v2.9)
 *
 * `Sale.paymentMethod` est **nullable** depuis l'amendement CDC v2.9 : un
 * ticket **suspendu** (`TicketStatus.OPEN`, `FCT-307`) n'est pas encaissé,
 * son mode de paiement n'existe qu'à la validation (`P3.8`). L'invariant
 * métier est donc :
 *
 * - une vente **`PAID`** porte **toujours** un mode de paiement ;
 * - un ticket **`OPEN`** n'en porte **aucun**.
 *
 * Ce module **applique** l'invariant de façon explicite ({@link isPaidSale}) :
 * toute vente qui n'est pas encaissée — ou dont le mode de paiement ferait
 * défaut — est **écartée** des agrégats, plutôt que d'y être imputée à une
 * modalité arbitraire. Aucun `!` ni cast non contrôlé n'est nécessaire.
 */

/** Montant nul, dans la représentation exacte de la base. */
function zero(): Prisma.Decimal {
  return new Prisma.Decimal(0);
}

/**
 * Forme minimale d'une vente lue pour les agrégats de caisse.
 *
 * `paymentMethod` est **nullable** (CDC v2.9) : un ticket suspendu n'est pas
 * encaissé et n'a pas de mode de paiement.
 */
export interface SalePaymentInput {
  /** Statut de la vente (`PAID`, `OPEN`, `CANCELLED`, `REFUNDED`). */
  readonly status: TicketStatus;
  /** Modalité principale de la vente — `null` tant que le ticket n'est pas encaissé. */
  readonly paymentMethod: PaymentMethod | null;
}

/**
 * Une vente **encaissée** : statut `PAID` **et** mode de paiement présent.
 *
 * Ce type est produit par {@link isPaidSale} : il matérialise l'invariant
 * « `PAID` ⇒ mode de paiement présent » (CDC v2.9) dans le système de types.
 */
export interface PaidSaleInput extends SalePaymentInput {
  /** Statut `PAID`. */
  readonly status: typeof TicketStatus.PAID;
  /** Modalité de la vente — jamais `null` pour une vente encaissée. */
  readonly paymentMethod: PaymentMethod;
}

/**
 * Indique si une vente est **encaissée** — l'invariant de `CDC v2.9`.
 *
 * Une vente l'est si elle est `PAID` **et** porte un mode de paiement :
 *
 * - un ticket **suspendu** (`OPEN`, mode de paiement nul) n'est **pas**
 *   encaissé : il n'entre dans **aucun** agrégat (chiffre d'affaires, caisse,
 *   dette) ;
 * - une vente `PAID` **sans** mode de paiement ne **doit pas exister**
 *   (invariant vérifié par `npm run db:verify`) ; si elle existait, elle
 *   serait écartée des agrégats plutôt que d'y être imputée à une modalité
 *   arbitraire.
 *
 * @param sale Vente lue.
 * @returns `true` si la vente est encaissée.
 */
export function isPaidSale<T extends SalePaymentInput>(
  sale: T,
): sale is T & PaidSaleInput {
  return sale.status === TicketStatus.PAID && sale.paymentMethod !== null;
}

/**
 * Extrait les ventes **encaissées** d'une liste de ventes.
 *
 * @param sales Ventes lues.
 * @returns Les ventes encaissées (mode de paiement garanti non nul).
 */
export function paidSalesOf<T extends SalePaymentInput>(
  sales: readonly T[],
): (T & PaidSaleInput)[] {
  return sales.filter((sale): sale is T & PaidSaleInput => isPaidSale(sale));
}

/**
 * Une vente **encaissée dans le tiroir** : statut `PAID` **ou** `REFUNDED`,
 * mode de paiement présent.
 *
 * ## Pourquoi `REFUNDED` compte dans l'agrégat de **caisse**
 *
 * L'argent d'une vente encaissée **est entré** dans le tiroir du shift où la
 * vente a eu lieu : il y reste compté, même après le remboursement. Le
 * remboursement est une **sortie** distincte (`ShiftCashMovement` type
 * `REFUND`), portée par le shift **courant** (`RG-022`, `CDC v2.19`).
 *
 * Ce type est produit par {@link isCollectedSale} : il matérialise dans le
 * système de types la différence entre l'agrégat de caisse et l'agrégat
 * commercial.
 */
export interface CollectedSaleInput extends SalePaymentInput {
  /** Statut `PAID` ou `REFUNDED`. */
  readonly status:
    | typeof TicketStatus.PAID
    | typeof TicketStatus.REFUNDED;
  /** Modalité de la vente — jamais `null` pour une vente encaissée. */
  readonly paymentMethod: PaymentMethod;
}

/**
 * Indique si une vente a **entré de l'argent** dans son tiroir.
 *
 * Une vente l'est si elle est `PAID` **ou** `REFUNDED` **et** porte un mode
 * de paiement : l'argent y est entré, il en est ressorti au remboursement,
 * mais le **fait** de l'encaissement demeure.
 *
 * @param sale Vente lue.
 * @returns `true` si la vente a été encaissée dans le tiroir.
 */
export function isCollectedSale<T extends SalePaymentInput>(
  sale: T,
): sale is T & CollectedSaleInput {
  return (
    (sale.status === TicketStatus.PAID ||
      sale.status === TicketStatus.REFUNDED) &&
    sale.paymentMethod !== null
  );
}

/**
 * Vente lue pour le calcul du cash encaissé d'un shift.
 */
export interface ShiftSaleCashInput extends SalePaymentInput {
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
 * Vente lue pour la répartition des encaissements par mode — bloc 3 du
 * Rapport Z (`§13.3`).
 */
export interface SaleAggregateInput extends SalePaymentInput {
  /** Montant total de la vente. */
  readonly totalAmount: Prisma.Decimal;
  /** Détail du fractionnement (ventes `SPLIT`). */
  readonly payments: readonly {
    /** Modalité de la composante. */
    readonly method: PaymentMethod;
    /** Montant de la composante. */
    readonly amount: Prisma.Decimal;
  }[];
}

/**
 * Répartition des encaissements par mode — bloc 3 du Rapport Z (`§13.3`).
 */
export interface PaymentsByMethod {
  /** Espèces. */
  readonly cash: Prisma.Decimal;
  /** MTN MoMo. */
  readonly momo: Prisma.Decimal;
  /** Orange Money. */
  readonly orangeMoney: Prisma.Decimal;
  /** Crédit. */
  readonly credit: Prisma.Decimal;
  /** Total des ventes en paiement fractionné. */
  readonly split: Prisma.Decimal;
}

/**
 * Cash effectivement encaissé sur une vente.
 *
 * ## L'agrégat de **caisse** (`RG-022`, `CDC v2.19`)
 *
 * La fonction retient les ventes **encaissées** (`PAID` **ou** `REFUNDED`,
 * mode de paiement présent) : une vente remboursée a bien fait entrer son
 * argent dans le tiroir de son shift, elle y reste comptée. La **sortie**
 * correspondante est un mouvement `REFUND`, compté ailleurs.
 *
 * @param sale Vente lue.
 * @returns Le montant d'espèces entrées dans le tiroir.
 */
export function saleCashReceived(sale: ShiftSaleCashInput): Prisma.Decimal {
  // Un ticket suspendu (`OPEN`) n'est pas encaissé, et une vente `PAID` sans
  // mode de paiement ne doit pas exister : dans les deux cas, aucune espèce
  // n'est entrée dans le tiroir (invariant `CDC v2.9`).
  if (!isCollectedSale(sale)) {
    return zero();
  }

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
 * Répartit les encaissements par mode de paiement — bloc 3 du Rapport Z
 * (`§13.3`).
 *
 * ## C'est l'agrégat **commercial**
 *
 * Seules les ventes **encaissées et non remboursées** sont retenues
 * (`PAID` **et** mode de paiement présent — invariant `CDC v2.9`) : une
 * vente remboursée **sort** du chiffre d'affaires, elle n'est donc pas
 * imputée à une modalité ici. L'agrégat de **caisse** — qui, lui, compte
 * les ventes remboursées — est porté par {@link saleCashReceived}.
 *
 * - une vente simple (`CASH`, `MOMO`, `ORANGE_MONEY`, `CREDIT`) est imputée
 *   à sa modalité pour son montant total ;
 * - une vente `SPLIT` est imputée à **chaque** composante de son
 *   fractionnement, et son montant total est reporté dans la colonne
 *   « paiement fractionné » (colonne informative : ses composantes sont
 *   déjà comptées dans les autres colonnes).
 *
 * @param sales Ventes lues.
 * @returns Les totaux par mode.
 */
export function splitPaymentsByMethod(
  sales: readonly SaleAggregateInput[],
): PaymentsByMethod {
  let cash = zero();
  let momo = zero();
  let orangeMoney = zero();
  let credit = zero();
  let split = zero();

  for (const sale of sales) {
    if (!isPaidSale(sale)) {
      continue;
    }

    if (sale.paymentMethod === PaymentMethod.SPLIT) {
      split = split.plus(sale.totalAmount);

      for (const payment of sale.payments) {
        switch (payment.method) {
          case PaymentMethod.CASH:
            cash = cash.plus(payment.amount);
            break;
          case PaymentMethod.MOMO:
            momo = momo.plus(payment.amount);
            break;
          case PaymentMethod.ORANGE_MONEY:
            orangeMoney = orangeMoney.plus(payment.amount);
            break;
          case PaymentMethod.CREDIT:
            credit = credit.plus(payment.amount);
            break;
        }
      }

      continue;
    }

    switch (sale.paymentMethod) {
      case PaymentMethod.CASH:
        cash = cash.plus(sale.totalAmount);
        break;
      case PaymentMethod.MOMO:
        momo = momo.plus(sale.totalAmount);
        break;
      case PaymentMethod.ORANGE_MONEY:
        orangeMoney = orangeMoney.plus(sale.totalAmount);
        break;
      case PaymentMethod.CREDIT:
        credit = credit.plus(sale.totalAmount);
        break;
    }
  }

  return { cash, momo, orangeMoney, credit, split };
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
  /**
   * Total des **remboursements** en espèces du shift — `CDC v2.19`.
   *
   * Le remboursement est une **sortie** du tiroir : il est porté par un
   * mouvement `ShiftCashMovement` de type `REFUND`. Le champ est
   * **optionnel** : à défaut, il vaut zéro — le comportement d'un shift sans
   * remboursement est donc inchangé.
   */
  readonly refundTotal?: Prisma.Decimal;
}

/**
 * Calcule le **montant attendu** en caisse — `RG-022` (formule `CDC v2.19`).
 *
 * ```text
 * expectedCash = startingCash + Σ(ventes Cash) + Σ(Pay-In) − Σ(Pay-Out) − Σ(remboursements Cash)
 * ```
 *
 * Les ventes retenues sont celles **encaissées dans le tiroir** (`PAID` ou
 * `REFUNDED`) : l'argent d'une vente encaissée y est entré, il y reste
 * compté même si la vente a été remboursée depuis. La **sortie** produite par
 * le remboursement est, elle, portée par le mouvement `REFUND` du shift
 * **courant** (`refundTotal`).
 *
 * @param input Éléments du calcul.
 * @returns Le montant attendu, en `Decimal` exact.
 */
export function computeExpectedCash(input: ExpectedCashInput): Prisma.Decimal {
  return input.startingCash
    .plus(input.cashReceived)
    .plus(input.payInTotal)
    .minus(input.payOutTotal)
    .minus(input.refundTotal ?? zero());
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
