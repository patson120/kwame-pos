import { TICKET_AUDIT_ACTIONS } from "@/lib/pos-ticket";

import { REFUND_AUDIT_ACTIONS } from "@/lib/pos-refund";

import type { PaymentEntry } from "@/lib/pos-payment";

import {
  computeSettledValueCents,
  POS_LOYALTY_DEFAULT_POINT_VALUE,
} from "@/lib/pos-loyalty";

/**
 * Domaine **pur** de la **validation d'une vente** — `FCT-406` (volet
 * validation), `FCT-310`, `RG-001`, `RG-020`, `RG-025`, `RG-026`, `SEC-01`,
 * `NFR-03`, et les arbitrages de l'architecte `A1` à `A14` (sous-lot
 * `P3.8a`).
 *
 * ## Ce que ce module contient — et ne contient pas
 *
 * Ce module porte :
 *
 * - le **vocabulaire** de la vente : mode de paiement effectif, codes de
 *   refus, actions de journalisation ;
 * - le calcul des **points de fidélité** gagnés par la vente (`A7`) ;
 * - la résolution du **mode de paiement** de la vente : `SPLIT` si le plan
 *   comporte plusieurs modes distincts, sinon le mode unique (`A5`) ;
 * - la répartition du **montant net** par ligne de paiement : la monnaie à
 *   rendre est déduite des espèces, de sorte que la **somme** des lignes de
 *   paiement soit **exactement** le total de la vente (`FCT-405`, `RG-012`).
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * il est donc importable par un composant client, par un Server Component et
 * par un test unitaire, sans effet de bord. Il ne produit **aucune** écriture :
 * la **transaction unique** vente + stock + paiement + dette + fidélité
 * appartient à `src/server/sales/sale-service.ts` (`RG-001`, `A1`).
 *
 * ## Les montants sont des **centimes entiers** (`AD-05`, `RG-014`)
 *
 * Aucun montant n'est calculé en `number` flottant : le total, la monnaie et
 * les points de fidélité sont manipulés en centimes entiers (`number` sûr).
 *
 * ## La **monnaie** est déduite des espèces (`RG-012`, `A5`)
 *
 * La monnaie à rendre ne peut venir que des **espèces** : le paiement mobile
 * ne rend jamais de monnaie (`G1`) et le crédit n'apporte aucun argent
 * (`RG-019`). La fonction {@link computeSalePaymentLines} retire donc la
 * monnaie des lignes espèces, et les montants restants **somme** exactement
 * au total de la vente : le grand livre des paiements est donc cohérent avec
 * `Sale.totalAmount` (`FCT-405`).
 */

/**
 * Mode de paiement **effectif** d'une vente — `A5`.
 *
 * Il reprend le vocabulaire du §12 : `CASH`, `MOMO`, `ORANGE_MONEY`,
 * `CREDIT` et `SPLIT` (paiement fractionné). `SPLIT` est porté par la vente
 * elle-même ; le détail par mode reste dans `PaymentDetail[]`, qui fait foi.
 */
export type SalePaymentMethod =
  | "CASH"
  | "MOMO"
  | "ORANGE_MONEY"
  | "CREDIT"
  | "SPLIT";

/**
 * Codes de refus de la validation d'une vente.
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * **explicites** (message attendu par le caissier) et ne contiennent jamais
 * de trace SQL, de donnée de clôture (`expectedCash`), de référence mobile
 * ni de code PIN.
 */
export type SaleErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission requise (`checkout`). */
  | "forbidden"
  /**
   * Aucune **caisse ouverte** : la vente est impossible (`RG-020`).
   *
   * Le refus est porté par l'écran de caisse : le caissier doit ouvrir son
   * shift avant d'encaisser.
   */
  | "shift-closed"
  /** Le panier est vide : une vente doit porter au moins un article (`RG-011`). */
  | "empty-cart"
  /** Aucune ligne de paiement n'a été saisie (`RG-011`). */
  | "no-payment"
  /** La somme des paiements est inférieure au total du ticket (`RG-011`). */
  | "payment-incomplete"
  /**
   * Le paiement **mobile** dépasse la part qui lui revient (`G1`).
   *
   * Seules les espèces peuvent créer de la monnaie : un excédent mobile est
   * refusé, et aucune écriture ne le retrace.
   */
  | "mobile-overpayment"
  /**
   * La **part créditée** dépasse la part du total qui lui revient
   * (`FCT-405`).
   */
  | "credit-overpayment"
  /**
   * Une vente à crédit **sans client identifié** (`RG-016`).
   *
   * Le crédit de quartier est un crédit **nominatif** : il n'existe pas de
   * crédit anonyme.
   */
  | "credit-customer-required"
  /** Le **client** choisi n'existe plus (`A8`). */
  | "unknown-customer"
  /**
   * Le plan comporte des lignes de crédit pour **deux clients** (`A2`).
   *
   * Une vente n'ouvre qu'**une** dette : le plan ne peut donc pas créditer
   * deux clients à la fois, ni créditer un client différent de celui associé
   * à la vente.
   */
  | "credit-customer-mismatch"
  /**
   * L'**encours** du client dépasse son **plafond** (`RG-015`).
   */
  | "credit-limit-exceeded"
  /** Une **date d'échéance** illisible ou **déjà passée** (`RG-016`). */
  | "credit-due-date-invalid"
  /**
   * Le **stock** d'une ligne a disparu entre la constitution du panier et la
   * vente (`A13`).
   *
   * La vente est refusée **en entier** : aucune écriture n'est produite.
   */
  | "stock-unavailable"
  /**
   * La vente n'a pas pu être écrite à la suite d'un conflit de concurrence
   * (`A3`).
   *
   * Le numéro de reçu est attribué par **tentative** : un conflit d'unicité
   * est relancé dans une transaction neuve, et épuisé, il est refusé.
   */
  | "sale-conflict"
  /** Une quantité de ligne est illisible ou hors plafond. */
  | "invalid-quantity"
  /** Une remise de ligne ou de ticket est illisible ou supérieure au total. */
  | "invalid-discount"
  /** Un montant du plan de paiement est illisible, nul ou hors plafond. */
  | "invalid-amount"
  /** Le mode de paiement demandé n'existe pas. */
  | "invalid-method"
  /** La **référence de transaction** est obligatoire (`FCT-403`). */
  | "reference-required"
  /** La **référence de transaction** est illisible ou trop longue (`FCT-403`). */
  | "invalid-reference"
  /** Une vente à crédit **sans date d'échéance** (`RG-016`). */
  | "credit-due-date-required"
  /**
   * Une ligne de crédit **porte une référence** (`FCT-404`).
   *
   * Le crédit n'est pas un paiement mobile : il n'a pas de référence de
   * transaction.
   */
  | "credit-reference-forbidden"
  /**
   * Une remise **supérieure à 10 %** exige la validation du **PIN Manager**
   * (`RG-009`).
   */
  | "discount-requires-pin"
  /**
   * Le retour au **prix de détail** d'une ligne exige la validation du PIN
   * Manager (`RG-008`, dernière clause).
   */
  | "detail-price-requires-pin"
  /** Un article du panier n'existe plus au catalogue. */
  | "unknown-product"
  /** Le ticket repris n'existe plus (ou n'est plus repris). */
  | "ticket-not-found"
  /**
   * La **conversion des points de fidélité** a été demandée, mais l'acteur ne
   * porte pas les permissions requises (`checkout` **et** `discounts`) —
   * `FCT-702`, `D12`.
   *
   * La vente est **refusée en entier** : le caissier ne peut pas encaisser un
   * ticket dont il a appliqué une remise de fidélité que le serveur refuse
   * d'accorder — le client ne paierait pas le montant annoncé.
   */
  | "loyalty-conversion-forbidden"
  /**
   * La **conversion des points de fidélité** demandée a été **refusée** par
   * le serveur — `FCT-702`, `D3`, `C3`.
   *
   * Le refus porte sa **cause** (solde de points insuffisant, valeur du point
   * invalide, client absent…) : elle est transmise à part, dans
   * `SaleValidationResult.loyaltyConversionRefusal`.
   *
   * La vente est **refusée en entier** : elle n'est **jamais** encaissée au
   * total **plein** après l'annulation silencieuse d'une conversion que le
   * caissier avait annoncée au client.
   */
  | "loyalty-conversion-refused"
  /** Échec inattendu. */
  | "unknown";

/**
 * Vocabulaire **figé** des refus de la validation d'une vente.
 *
 * Ces chaînes constituent le contrat du module : l'interface les traduit
 * (`I18N-03`), et le test du sous-lot les verrouille.
 */
export const SALE_ERROR_CODES: readonly SaleErrorCode[] = [
  "unauthenticated",
  "forbidden",
  "shift-closed",
  "empty-cart",
  "no-payment",
  "payment-incomplete",
  "mobile-overpayment",
  "credit-overpayment",
  "credit-customer-required",
  "unknown-customer",
  "credit-customer-mismatch",
  "credit-limit-exceeded",
  "credit-due-date-invalid",
  "stock-unavailable",
  "sale-conflict",
  "invalid-quantity",
  "invalid-discount",
  "invalid-amount",
  "invalid-method",
  "reference-required",
  "invalid-reference",
  "credit-due-date-required",
  "credit-reference-forbidden",
  "discount-requires-pin",
  "detail-price-requires-pin",
  "unknown-product",
  "ticket-not-found",
  "loyalty-conversion-forbidden",
  "loyalty-conversion-refused",
  "unknown",
];

/**
 * Actions de journalisation de la **vente** — `SEC-01`, `A12`.
 *
 * Le vocabulaire est **figé** : ces chaînes constituent le journal d'audit et
 * ne sont jamais construites dynamiquement. Les trois actions relatives aux
 * remises et au prix de détail reprennent celles du module des tickets
 * suspendus : le CDC n'a qu'**un** vocabulaire pour ces gestes sensibles
 * (`RG-008`, `RG-009`).
 */
export const SALE_AUDIT_ACTIONS = {
  /** Validation d'une vente : la vente, le stock et le paiement sont écrits. */
  VALIDATED: "SALE_VALIDATED",
  /**
   * Remise de **ligne** au-delà du seuil de `RG-009`, autorisée par le PIN
   * Manager — `RG-009`, `SEC-01`.
   */
  LINE_DISCOUNT_AUTHORIZED: TICKET_AUDIT_ACTIONS.LINE_DISCOUNT_AUTHORIZED,
  /**
   * Remise **globale** du ticket au-delà du seuil de `RG-009` — `FCT-308`,
   * `SEC-01`.
   */
  TICKET_DISCOUNT_APPLIED: TICKET_AUDIT_ACTIONS.TICKET_DISCOUNT_APPLIED,
  /**
   * Retour au **prix de détail** d'une ligne, autorisé par le PIN Manager —
   * `RG-008` (dernière clause), `SEC-01`.
   */
  LINE_DETAIL_PRICE_AUTHORIZED:
    TICKET_AUDIT_ACTIONS.LINE_DETAIL_PRICE_AUTHORIZED,
  /**
   * Remboursement **total** d'une vente (`FCT-408`, `P3.8c`).
   *
   * Le remboursement sort de l'argent du tiroir, restitue du stock, de la
   * fidélité et solde une dette : c'est un geste **sensible**, tracé comme
   * les autres (`SEC-01`).
   */
  SALE_REFUNDED: REFUND_AUDIT_ACTIONS.REFUNDED,
  /**
   * **Conversion de fidélité appliquée** — `FCT-702`, `D4`.
   *
   * La conversion des points en remise est **exemptée** de la validation du
   * PIN Manager (`RG-009`) : les points sont un avantage **déjà acquis** par
   * le client, non une remise commerciale discrétionnaire. Elle est en
   * revanche **tracée** : cette action est écrite dans la **même** transaction
   * que la vente (`RG-001`).
   */
  LOYALTY_CONVERSION_APPLIED: "LOYALTY_CONVERSION_APPLIED",
} as const;

/** Action de journalisation de la vente. */
export type SaleAuditAction =
  (typeof SALE_AUDIT_ACTIONS)[keyof typeof SALE_AUDIT_ACTIONS];

/**
 * Valeur **par défaut** d'un point de fidélité, en **centimes** — `FCT-702`.
 *
 * Elle correspond à 1 000 FCFA par point. La valeur effective est lue dans
 * `ShopSettings.loyaltyPointValue` : cette constante n'est qu'un **filet de
 * sécurité**, jamais la source de vérité.
 */
export const LOYALTY_POINT_VALUE_FALLBACK_CENTS =
  POS_LOYALTY_DEFAULT_POINT_VALUE * 100;

/**
 * Ligne de paiement **écrite** en base — `A1`, `FCT-405`.
 *
 * Le montant est **net** : la monnaie à rendre a déjà été déduite des
 * espèces. La somme des lignes est donc **exactement** le total de la vente.
 */
export interface SalePaymentLine {
  /** Mode de paiement de la ligne. */
  readonly method: PaymentEntry["method"];
  /** Montant **net** de la ligne, en centimes entiers. */
  readonly amountCents: number;
  /** Référence de transaction (`null` pour les espèces et le crédit). */
  readonly reference: string | null;
}

/**
 * Calcule les **points de fidélité** crédités par une vente — `A7`, `FCT-702`.
 *
 * ## La règle
 *
 * ```
 * points crédités = ⌊ montant encaissé ÷ valeur d'un point ⌋
 * ```
 *
 * La valeur d'un point est lue dans `ShopSettings.loyaltyPointValue` (1 000
 * FCFA par défaut). Le montant et la valeur sont manipulés en **centimes
 * entiers** : aucun flottant n'est traversé, et l'arrondi est **plancher**
 * (un encaissement de 999 FCFA n'attribue aucun point).
 *
 * ## La fidélité se gagne sur la **valeur réglée**
 *
 * La base du calcul est la **valeur réglée** : la somme des lignes de
 * paiement **cash + MoMo + Orange Money**, montants **nets** (la monnaie
 * rendue est déjà déduite des espèces), **plus** les **points convertis** en
 * remise (`D7`).
 *
 * La part **créditée** en est **exclue** : le crédit n'est pas un paiement,
 * c'est une **dette** (`Debt`), et il ne rapporte rien à la caisse
 * (`RG-019`) — il ne produit donc **pas** davantage de fidélité. Sans cette
 * règle, un client en distress pourrait accumuler des points sur des ventes
 * qui ne sont jamais payées.
 *
 * Conséquences :
 *
 * - une vente **100 % créditée** ne rapporte **aucun** point ;
 * - une vente **100 % espèces** rapporte les points habituels ;
 * - une vente **fractionnée** cash + crédit ne rapporte que les points du
 *   cash ; cash + MoMo, que ceux de l'ensemble encaissé ;
 * - une vente qui **convertit** des points ne perd pas de points : la remise
 *   obtenue est **comptée** dans la valeur réglée (`D7`).
 *
 * ## Une vente **sans client** ne crédite **aucun** point
 *
 * Les points de fidélité sont un attribut du **client** : une vente qui n'est
 * rattachée à aucun client ne crédite donc **rien**, et le nombre de points
 * qu'elle porte vaut **zéro**.
 *
 * ## L'invariant
 *
 * ```
 * Sale.loyaltyPointsEarned = points crédités à Customer.loyaltyPoints
 * ```
 *
 * Le nombre porté par la vente est ainsi **exactement** le nombre de points
 * crédités : ni le journal d'audit (`SALE_VALIDATED`, `A12`) ni le tableau de
 * bord de `P4.3` ne peuvent annoncer des points « gagnés » par une vente qui
 * n'en a crédité aucun.
 *
 * @param input Montant encaissé, points convertis, valeur d'un point et client
 *              associé.
 * @returns Le nombre de points crédités par la vente.
 */
export function computeLoyaltyPointsEarned(input: {
  /**
   * Montant **encaissé** par la vente, en centimes.
   *
   * C'est la somme des lignes de paiement **cash + MoMo + Orange Money**,
   * montants nets : la part **créditée** en est exclue.
   */
  readonly collectedCents: number;
  /**
   * Remise obtenue par **conversion de points**, en centimes (`D7`).
   *
   * Elle est **comptée** dans la valeur réglée : convertir ses points ne
   * coûte donc pas de points au client sur la même vente.
   */
  readonly redeemedPointsCents?: number;
  /** Valeur d'un point, en centimes. */
  readonly pointValueCents: number;
  /** Client associé à la vente (`null` si la vente n'a pas de client). */
  readonly customerId: string | null;
}): number {
  if (input.customerId === null || input.customerId.trim().length === 0) {
    return 0;
  }

  const { pointValueCents } = input;

  if (
    !Number.isSafeInteger(pointValueCents) ||
    pointValueCents <= 0
  ) {
    return 0;
  }

  const settledCents = computeSettledValueCents({
    collectedCents: input.collectedCents,
    redeemedPointsCents: input.redeemedPointsCents ?? 0,
  });

  if (settledCents <= 0) {
    return 0;
  }

  return Math.floor(settledCents / pointValueCents);
}

/**
 * Détermine le **mode de paiement effectif** d'une vente — `A5`.
 *
 * ## La règle
 *
 * - un plan qui ne comporte **qu'un** mode porte ce mode (`CASH`, `MOMO`,
 *   `ORANGE_MONEY` ou `CREDIT`) ;
 * - un plan qui comporte **plusieurs modes distincts** porte `SPLIT` : le
 *   détail par mode reste dans `PaymentDetail[]`, qui fait foi.
 *
 * @param entries Lignes de paiement validées.
 * @returns Le mode effectif de la vente, ou `null` si le plan est vide.
 */
export function resolveSalePaymentMethod(
  entries: readonly PaymentEntry[],
): SalePaymentMethod | null {
  const distinct = new Set(entries.map((entry) => entry.method));

  if (distinct.size === 0) {
    return null;
  }

  if (distinct.size === 1) {
    const [only] = [...distinct];

    return only ?? null;
  }

  return "SPLIT";
}

/**
 * Répartit le **montant net** d'un plan sur ses lignes de paiement — `A5`,
 * `FCT-405`, `RG-012`.
 *
 * ## La monnaie est déduite des **espèces**
 *
 * La monnaie à rendre ne peut venir que des espèces (`RG-012`) : elle est
 * donc retirée des lignes espèces, de la **dernière** à la **première**. Le
 * plan reste ainsi traçable ligne par ligne — chaque paiement mobile garde
 * sa référence (`CTX-05`) — et la **somme** des lignes vaut **exactement** le
 * total de la vente (`FCT-405`).
 *
 * ## La somme vaut le total
 *
 * ```
 * Σ lignes = Σ plan − monnaie = total de la vente
 * ```
 *
 * car un plan complet couvre le ticket et son seul excédent possible est la
 * monnaie (`RG-012`, `FCT-405`).
 *
 * @param entries Lignes de paiement validées.
 * @param changeCents Monnaie à rendre, en centimes entiers.
 * @returns Les lignes de paiement nettes, dans l'ordre du plan.
 */
export function computeSalePaymentLines(
  entries: readonly PaymentEntry[],
  changeCents: number,
): SalePaymentLine[] {
  const lines: SalePaymentLine[] = entries.map((entry) => ({
    method: entry.method,
    amountCents: entry.amountCents,
    reference: entry.reference,
  }));

  if (!Number.isSafeInteger(changeCents) || changeCents <= 0) {
    return lines;
  }

  let remaining = changeCents;

  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];

    if (line === undefined || line.method !== "CASH" || remaining <= 0) {
      continue;
    }

    const deducted = Math.min(line.amountCents, remaining);

    lines[index] = {
      ...line,
      amountCents: line.amountCents - deducted,
    };

    remaining -= deducted;
  }

  return lines;
}

/**
 * Somme les montants d'un plan de paiement — `FCT-405`.
 *
 * @param lines Lignes de paiement nettes.
 * @returns La somme, en centimes entiers.
 */
export function sumSalePaymentLines(
  lines: readonly SalePaymentLine[],
): number {
  return lines.reduce((total, line) => total + line.amountCents, 0);
}

/**
 * Dérogation « prix détail autorisé » présentée pour une ligne — `RG-008`.
 *
 * Le jeton est **signé par le serveur** : il est vérifié et consommé côté
 * serveur, jamais accepté tel quel.
 */
export interface SaleLineDetailPriceAuthorization {
  /** Jeton signé (`v1.<charge utile>.<signature>`). */
  readonly token: string;
  /** Motif **signé** de la validation. */
  readonly reason: string;
}

/**
 * Ligne de panier transmise pour la validation d'une vente — `A2`.
 *
 * Le client transmet les **données** de la ligne, **jamais** son prix : le
 * serveur relit le catalogue et retarifie (`AD-17.2`).
 */
export interface SaleLineInput {
  /** Identifiant du produit (`Product.id`). */
  readonly productId: string;
  /** Quantité, en **milli-unités entières**. */
  readonly quantityMilli: number;
  /** Remise effective de la ligne, en **centimes entiers**. */
  readonly discountCents: number;
  /** Note libre de la ligne (`FCT-305`). */
  readonly note: string;
  /**
   * Dérogation « prix détail autorisé » de la ligne — `RG-008`.
   *
   * Elle est absente (ou `null`) lorsque la ligne n'est pas dérogée.
   */
  readonly detailPriceAuthorization?: SaleLineDetailPriceAuthorization | null;
}

/** Ligne de vente **appliquée** par le serveur — `A2`. */
export interface ValidatedSaleLine {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Quantité, en **milli-unités entières**. */
  readonly quantityMilli: number;
  /** Prix unitaire **appliqué**, en chaîne décimale exacte. */
  readonly unitPrice: string;
  /** Remise effective de la ligne, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Total net de la ligne, en chaîne décimale exacte. */
  readonly totalAmount: string;
  /** `true` si le prix de gros a été appliqué (`RG-008`). */
  readonly isWholesale: boolean;
  /** `true` si la ligne a été vendue au prix de détail sur dérogation. */
  readonly detailPriceAuthorized: boolean;
}

/** Ligne de paiement **écrite** — `FCT-405`. */
export interface ValidatedSalePayment {
  /** Mode de paiement de la ligne. */
  readonly method: SalePaymentMethod;
  /** Montant **net** de la ligne, en chaîne décimale exacte. */
  readonly amount: string;
  /** Référence de transaction (`null` pour les espèces et le crédit). */
  readonly reference: string | null;
}

/** Dette ouverte par la vente — `RG-016`, `A6`. */
export interface ValidatedSaleDebt {
  /** Client crédité. */
  readonly customerId: string;
  /** Montant crédité, en chaîne décimale exacte. */
  readonly amount: string;
  /** Date d'échéance (`AAAA-MM-JJ`). */
  readonly dueDate: string;
}

/** Données de la vente validée — `FCT-406`, `FCT-310`. */
export interface ValidatedSaleData {
  /** Identifiant de la vente. */
  readonly saleId: string;
  /** Numéro de reçu (`REC-YYYYMMDD-XXXX`). */
  readonly invoiceNo: string;
  /** Date de la vente (ISO 8601) — `soldAt` (`CDC v2.11`). */
  readonly soldAt: string;
  /** Sous-total brut du ticket, en chaîne décimale exacte. */
  readonly subTotal: string;
  /** Remise totale du ticket, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Total de la vente, en chaîne décimale exacte. */
  readonly totalAmount: string;
  /** Espèces reçues, en chaîne décimale exacte. */
  readonly amountTendered: string;
  /** Monnaie rendue, en chaîne décimale exacte. */
  readonly changeGiven: string;
  /** Mode de paiement effectif de la vente — `A5`. */
  readonly paymentMethod: SalePaymentMethod;
  /** Points de fidélité gagnés par la vente (`FCT-702`). */
  readonly loyaltyPointsEarned: number;
  /**
   * Points de fidélité **consommés** par la conversion en remise, **figés**
   * sur la vente (`FCT-702`, `CDC v2.21`).
   *
   * La valeur est **zéro** si aucune conversion n'a été appliquée : le champ
   * est donc toujours renseigné.
   */
  readonly loyaltyPointsRedeemed: number;
  /**
   * Remise obtenue par la **conversion de fidélité**, en chaîne décimale
   * exacte (`CDC v2.21`).
   *
   * Elle est **incluse** dans {@link ValidatedSaleData.discountAmount} : une
   * conversion **est** une remise.
   */
  readonly loyaltyConversionAmount: string;
  /**
   * Solde de fidélité du client **après** cette vente, **figé** sur la vente
   * (`CDC v2.18`).
   *
   * Le champ est **nul** tant que la vente n'a produit **aucun** point (pas
   * de client, ou fidélité nulle) : il ne sert qu'au **reçu**, qui affiche
   * un solde **jamais** relu « en direct » chez le client.
   */
  readonly loyaltyPointsBalanceAfter: number | null;
  /** Client associé à la vente (`null` si aucun) — `FCT-310`. */
  readonly customerId: string | null;
  /** Lignes de la vente, telles qu'enregistrées. */
  readonly lines: readonly ValidatedSaleLine[];
  /** Lignes de paiement, telles qu'enregistrées. */
  readonly payments: readonly ValidatedSalePayment[];
  /** Dette ouverte par la vente (`null` si la vente n'est pas créditée). */
  readonly debt: ValidatedSaleDebt | null;
}
