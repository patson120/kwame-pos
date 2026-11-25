/**
 * Domaine **pur** de l'**historique complet d'un client** — `FCT-706`,
 * `RG-018`, `RG-019`, `RG-029`, `I18N-03`, `I18N-04`, `SEC-01`, `CTX-04`, et
 * les décisions `D2` à `D18` de l'architecte (sous-lot `P4.2c`).
 *
 * ## Ce que ce module contient
 *
 * - le **vocabulaire** de l'historique : une vente, une ligne de vente, une
 *   dette, un remboursement de dette ;
 * - les **agrégats** du client (achats, remboursements, encours, points) ;
 * - le **statut calculé** d'une dette (`PENDING` / `PARTIAL` / `PAID` /
 *   `OVERDUE`) ;
 * - le **formatage** des montants, des dates et des quantités ;
 * - les **bornes de pagination**.
 *
 * ## Les règles de fidélité sont **lues**, jamais réécrites (`D8`)
 *
 * Les points d'une vente sont **figés** sur la vente (`loyaltyPointsEarned`,
 * `loyaltyPointsRedeemed`, `loyaltyPointsBalanceAfter`) : ce module ne
 * recalcule **rien**. La règle de conversion vit dans
 * `src/lib/customers-loyalty.ts` — elle n'est pas réécrite ici.
 *
 * ## Les statuts de dette sont **calculés** (`D6`, `RG-018`)
 *
 * `OVERDUE` n'est **jamais** écrit en base : c'est un état **calculé** à
 * partir de l'échéance et de la date du jour. La consultation d'un
 * historique ne modifie donc **aucune** ligne (`D10`).
 *
 * ## Les montants ne transitent **jamais** par un `Float` (`RG-014`, `D13`)
 *
 * Les sommes sont manipulées en **centimes entiers** dans le domaine, et
 * sérialisées en **chaîne décimale exacte** (`"15000.00"`) à la frontière.
 * Les seules quantités — celles de `SaleItem.quantity` — sont des `Float`
 * dans le schéma : elles sont formatées **localement**, jamais reconverties
 * en montant.
 *
 * Module **pur** : aucune dépendance à Prisma, à `next/*` ou à `next-intl`.
 */

import {
  formatDebtRefundCents,
  parseDebtRefundCents,
} from "@/lib/customers-debt-refund";
import {
  computeCustomerOutstandingCents,
  computeDebtDaysLate,
  computeDebtLevel,
  isUrgentDebt,
  type CustomerDebtLevel,
  type OutstandingDebtSnapshot,
} from "@/lib/customers-debts";

/**
 * Taille de page de l'historique (ventes **et** dettes) — `D9`.
 */
export const CUSTOMER_HISTORY_PAGE_SIZE = 20;

/**
 * Langue d'affichage de l'historique — `I18N-03`.
 *
 * Elle est **distincte** de la langue préférée du client : l'historique est
 * un écran de l'application, il s'affiche donc dans la **langue de
 * l'interface**. La langue du client ne sert qu'à la **relance WhatsApp**
 * (`FCT-705`), qui n'est pas portée par cet écran.
 */
export type CustomerHistoryLocale = "fr" | "en";

/**
 * Statut d'une vente **comptée** dans l'historique — `D3`.
 *
 * | Valeur | Affichage | Règle |
 * | :--- | :--- | :--- |
 * | `PAID` | Payée | compte dans le **total des achats** |
 * | `REFUNDED` | Remboursée | **affichée**, **exclue** du total des achats |
 *
 * `OPEN` (ticket suspendu) et `CANCELLED` ne sont **pas** des ventes
 * comptées : ils sont **exclus** de la liste et signalés à l'écran
 * (`D3` — « jamais de silence trompeur »).
 */
export type CustomerHistorySaleStatus = "PAID" | "REFUNDED";

/**
 * Statut **calculé** d'une dette — `D6`, `RG-018`.
 */
export type CustomerHistoryDebtStatus = "PENDING" | "PARTIAL" | "PAID" | "OVERDUE";

/**
 * Ligne d'une vente — `D5`.
 */
export interface CustomerHistorySaleItem {
  /** Identifiant de la ligne (`SaleItem.id`). */
  readonly id: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly productName: string;
  /** Quantité vendue (`SaleItem.quantity`). */
  readonly quantity: number;
  /** Prix unitaire appliqué (chaîne décimale exacte). */
  readonly unitPrice: string;
  /** Remise de ligne (chaîne décimale exacte). */
  readonly discount: string;
  /** Total de ligne (chaîne décimale exacte). */
  readonly totalPrice: string;
  /** `true` si le **prix gros** a été appliqué (`RG-008`). */
  readonly isWholesale: boolean;
  /**
   * `true` si le prix détail a été appliqué **sur dérogation** validée par
   * le PIN Manager (`RG-008`, CDC v2.10, v2.13).
   */
  readonly detailPriceAuthorized: boolean;
}

/**
 * Vente de l'historique — `D5`.
 */
export interface CustomerHistorySale {
  /** Identifiant de la vente (`Sale.id`). */
  readonly id: string;
  /** Numéro de reçu (`Sale.invoiceNo`). */
  readonly invoiceNo: string;
  /** Date de **vente** (`Sale.soldAt`, format ISO). */
  readonly soldAt: string;
  /** Statut de la vente — `D3`. */
  readonly status: CustomerHistorySaleStatus;
  /** Sous-total (chaîne décimale exacte). */
  readonly subTotal: string;
  /** Remise du ticket (chaîne décimale exacte). */
  readonly discountAmount: string;
  /** Total de la vente (chaîne décimale exacte). */
  readonly totalAmount: string;
  /** Mode de paiement (`null` si la vente n'a pas été encaissée). */
  readonly paymentMethod: string | null;
  /** Nom du caissier (`Sale.cashierId` → `User.name`). */
  readonly cashierName: string;
  /** Points **gagnés** sur la vente, **figés** (`D8`). */
  readonly loyaltyPointsEarned: number;
  /** Points **convertis** sur la vente, **figés** (`D8`). */
  readonly loyaltyPointsRedeemed: number;
  /** Solde de fidélité **après** la vente, **figé** (`D8`). */
  readonly loyaltyPointsBalanceAfter: number | null;
  /** Lignes de la vente. */
  readonly items: readonly CustomerHistorySaleItem[];
}

/**
 * Remboursement d'une dette — `D6`, `RG-017`.
 */
export interface CustomerHistoryDebtPayment {
  /** Identifiant du remboursement (`DebtPayment.id`). */
  readonly id: string;
  /** Montant remboursé (chaîne décimale exacte). */
  readonly amount: string;
  /** Mode du remboursement (`PaymentMethod`). */
  readonly method: string;
  /** Référence de transaction (`null` pour les espèces). */
  readonly reference: string | null;
  /** Date du remboursement (format ISO). */
  readonly createdAt: string;
  /** Nom du caissier (`DebtPayment.userId` → `User.name`). */
  readonly cashierName: string;
  /**
   * Solde restant dû **après** ce remboursement, **figé** à l'écriture
   * (`CDC v2.22`).
   */
  readonly remainingAfter: string;
}

/**
 * Dette de l'historique — `D6`, `D7`.
 */
export interface CustomerHistoryDebt {
  /** Identifiant de la dette (`Debt.id`). */
  readonly id: string;
  /** Montant total de la dette (chaîne décimale exacte). */
  readonly totalAmount: string;
  /** Montant déjà réglé (chaîne décimale exacte). */
  readonly paidAmount: string;
  /** Solde restant dû (chaîne décimale exacte). */
  readonly remainingAmount: string;
  /** Échéance (date civile `AAAA-MM-JJ`). */
  readonly dueDate: string;
  /** Statut **calculé** de la dette (`D6`). */
  readonly status: CustomerHistoryDebtStatus;
  /**
   * Statut **persistant** de la dette (`DebtStatus`).
   *
   * Il est affiché à titre **informatif** : l'état qui fait foi est le
   * statut **calculé** (`status`), qui tient compte de l'échéance.
   */
  readonly persistedStatus: CustomerHistoryDebtStatus;
  /** Niveau calculé 🟢 🟡 🔴 (`D6`). */
  readonly level: CustomerDebtLevel;
  /** Nombre de jours de retard (0 si l'échéance n'est pas dépassée). */
  readonly daysLate: number;
  /** `true` si la dette est **urgente** (plus de 30 jours de retard). */
  readonly isUrgent: boolean;
  /**
   * Numéro de reçu de la vente qui a ouvert la dette (`Debt.saleId`),
   * `null` si la dette ne provient d'aucune vente (`D7`).
   */
  readonly saleInvoiceNo: string | null;
  /** Date de création de la dette (format ISO). */
  readonly createdAt: string;
  /** Remboursements de la dette, du plus ancien au plus récent. */
  readonly payments: readonly CustomerHistoryDebtPayment[];
}

/**
 * Agrégats du client — `D4`.
 */
export interface CustomerHistoryAggregates {
  /** Nombre de ventes **`PAID`**. */
  readonly paidSaleCount: number;
  /** Nombre de ventes **`REFUNDED`**. */
  readonly refundedSaleCount: number;
  /** Nombre de tickets **`OPEN`** — exclus de l'historique (`D3`). */
  readonly openSaleCount: number;
  /** Nombre de ventes **`CANCELLED`** — exclues de l'historique (`D3`). */
  readonly cancelledSaleCount: number;
  /** Total des achats — Σ `totalAmount` des ventes `PAID`. */
  readonly totalPurchases: string;
  /** Total **remboursé au client** — Σ `totalAmount` des ventes `REFUNDED`. */
  readonly totalRefunded: string;
  /** Encours du client — dettes non soldées (`D4`, `RG-019`). */
  readonly outstanding: string;
  /** Total remboursé **par le client** — Σ `DebtPayment.amount`. */
  readonly totalDebtPayments: string;
  /** Points gagnés sur les achats (figés sur les ventes). */
  readonly pointsEarned: number;
  /** Points convertis sur les achats (figés sur les ventes). */
  readonly pointsRedeemed: number;
  /** Solde de fidélité **courant** (`Customer.loyaltyPoints`). */
  readonly pointsBalance: number;
}

/**
 * Sortie du calcul du **statut d'une dette** — `D6`.
 */
export interface CustomerHistoryDebtStatusResult {
  /** Statut calculé. */
  readonly status: CustomerHistoryDebtStatus;
  /** Niveau 🟢 🟡 🔴. */
  readonly level: CustomerDebtLevel;
  /** Nombre de jours de retard. */
  readonly daysLate: number;
  /** `true` si la dette est urgente (plus de 30 jours). */
  readonly isUrgent: boolean;
  /** Solde restant dû, en centimes. */
  readonly remainingCents: number;
}

/**
 * Calcule le **statut affiché** d'une dette — `D6`, `RG-018`.
 *
 * ## Les règles
 *
 * - dette **soldée** (statut persistant `PAID` ou plus rien à payer) →
 *   `PAID` ;
 * - échéance **dépassée** → `OVERDUE` (état **calculé**, jamais écrit) ;
 * - dette **partiellement** remboursée → `PARTIAL` ;
 * - sinon → `PENDING`.
 *
 * @param input Montants, statut persistant, échéance et date de référence.
 * @returns Le statut calculé et ses indicateurs.
 */
export function computeHistoryDebtStatus(input: {
  /** Montant total de la dette, en centimes. */
  readonly totalCents: number;
  /** Montant déjà réglé, en centimes. */
  readonly paidCents: number;
  /** Statut persistant de la dette. */
  readonly persistedStatus: CustomerHistoryDebtStatus;
  /** Échéance (date civile `AAAA-MM-JJ`). */
  readonly dueDate: string;
  /** Date de référence (`AAAA-MM-JJ`). */
  readonly today: string;
}): CustomerHistoryDebtStatusResult {
  const remainingCents = Math.max(0, input.totalCents - input.paidCents);
  const daysLate = computeDebtDaysLate(input.dueDate, input.today);
  const level = computeDebtLevel(input.dueDate, input.today);
  const isUrgent = isUrgentDebt(daysLate);

  let status: CustomerHistoryDebtStatus;

  if (input.persistedStatus === "PAID" || remainingCents <= 0) {
    status = "PAID";
  } else if (daysLate > 0) {
    status = "OVERDUE";
  } else if (input.paidCents > 0) {
    status = "PARTIAL";
  } else {
    status = "PENDING";
  }

  return { status, level, daysLate, isUrgent, remainingCents };
}

/**
 * Groupe de ventes partageant le **même statut** — `D3`.
 *
 * Le regroupement est fait **en base** (`groupBy`) : le domaine n'a donc
 * jamais à charger l'historique complet d'un client en mémoire (`NFR-01`).
 */
export interface CustomerHistorySaleGroup {
  /** Statut des ventes du groupe (`TicketStatus`). */
  readonly status: string;
  /** Nombre de ventes du groupe. */
  readonly count: number;
  /** Somme des montants du groupe, en centimes. */
  readonly totalCents: number;
}

/**
 * Répartition des ventes du client — `D3`.
 */
export interface CustomerHistorySaleBucket {
  /** Nombre de ventes `PAID`. */
  readonly paidSaleCount: number;
  /** Nombre de ventes `REFUNDED`. */
  readonly refundedSaleCount: number;
  /** Nombre de tickets `OPEN` — exclus de l'historique. */
  readonly openSaleCount: number;
  /** Nombre de ventes `CANCELLED` — exclues de l'historique. */
  readonly cancelledSaleCount: number;
  /** Total des achats — Σ des ventes `PAID`, en centimes. */
  readonly totalPurchasesCents: number;
  /** Total remboursé au client — Σ des ventes `REFUNDED`, en centimes. */
  readonly totalRefundedCents: number;
}

/**
 * Répartit les ventes du client par statut — `D3`.
 *
 * ## Ce qu'est un « achat » (`D3`)
 *
 * - une vente **`PAID`** est un achat : elle compte dans le **total des
 *   achats** ;
 * - une vente **`REFUNDED`** est **affichée** mais **exclue** du total des
 *   achats : la vente remboursée sort du chiffre d'affaires (CDC v2.19) ;
 * - un ticket **`OPEN`** (suspendu) et une vente **`CANCELLED`** sont
 *   **exclus** de l'historique : ils sont **comptés**, pour que leur
 *   exclusion soit **visible** à l'écran — jamais de silence trompeur.
 *
 * @param groups Ventes du client, regroupées par statut.
 * @returns La répartition des ventes.
 */
export function classifyCustomerHistorySales(
  groups: readonly CustomerHistorySaleGroup[],
): CustomerHistorySaleBucket {
  let paidSaleCount = 0;
  let refundedSaleCount = 0;
  let openSaleCount = 0;
  let cancelledSaleCount = 0;
  let totalPurchasesCents = 0;
  let totalRefundedCents = 0;

  for (const group of groups) {
    switch (group.status) {
      case "PAID":
        paidSaleCount += group.count;
        totalPurchasesCents += group.totalCents;
        break;
      case "REFUNDED":
        refundedSaleCount += group.count;
        totalRefundedCents += group.totalCents;
        break;
      case "OPEN":
        openSaleCount += group.count;
        break;
      case "CANCELLED":
        cancelledSaleCount += group.count;
        break;
    }
  }

  return {
    paidSaleCount,
    refundedSaleCount,
    openSaleCount,
    cancelledSaleCount,
    totalPurchasesCents,
    totalRefundedCents,
  };
}

/**
 * Entrées du calcul des **agrégats** du client — `D4`.
 */
export interface CustomerHistoryAggregateInput {
  /** Répartition des ventes — `classifyCustomerHistorySales()`. */
  readonly sales: CustomerHistorySaleBucket;
  /** Dettes du client, ramenées à des centimes entiers. */
  readonly debts: readonly OutstandingDebtSnapshot[];
  /** Total remboursé par le client, en centimes. */
  readonly totalDebtPaymentsCents: number;
  /** Points gagnés sur les achats. */
  readonly pointsEarned: number;
  /** Points convertis sur les achats. */
  readonly pointsRedeemed: number;
  /** Solde de fidélité courant. */
  readonly pointsBalance: number;
}

/**
 * Calcule les **agrégats** du client — `D4`.
 *
 * L'**encours** est celui du carnet de dettes (`RG-019`) : il est recalculé
 * par `computeCustomerOutstandingCents()`, sur les dettes **non soldées**.
 * Les dettes clients ne sont **jamais** comptabilisées en trésorerie
 * disponible : cet agrégat est un **encours**, pas une recette.
 *
 * @param input Entrées du calcul.
 * @returns Les agrégats, sérialisés en chaînes décimales exactes.
 */
export function computeCustomerHistoryAggregates(
  input: CustomerHistoryAggregateInput,
): CustomerHistoryAggregates {
  return {
    paidSaleCount: input.sales.paidSaleCount,
    refundedSaleCount: input.sales.refundedSaleCount,
    openSaleCount: input.sales.openSaleCount,
    cancelledSaleCount: input.sales.cancelledSaleCount,
    totalPurchases: formatDebtRefundCents(input.sales.totalPurchasesCents),
    totalRefunded: formatDebtRefundCents(input.sales.totalRefundedCents),
    outstanding: formatDebtRefundCents(
      computeCustomerOutstandingCents(input.debts),
    ),
    totalDebtPayments: formatDebtRefundCents(input.totalDebtPaymentsCents),
    pointsEarned: input.pointsEarned,
    pointsRedeemed: input.pointsRedeemed,
    pointsBalance: input.pointsBalance,
  };
}

/**
 * Correspondance mode de paiement → **clé de traduction** (namespace
 * `customers`).
 *
 * Le mode est un **identifiant métier** enregistré en base : il n'est jamais
 * traduit *dans* la base (`I18N-03`). Son libellé humain est **dérivé à la
 * lecture**.
 */
const PAYMENT_METHOD_LABEL_KEYS = {
  CASH: "history.methods.CASH",
  MOMO: "history.methods.MOMO",
  ORANGE_MONEY: "history.methods.ORANGE_MONEY",
  CREDIT: "history.methods.CREDIT",
  SPLIT: "history.methods.SPLIT",
} as const;

/**
 * Union des **clés de traduction** des modes de paiement.
 */
export type CustomerHistoryMethodLabelKey =
  (typeof PAYMENT_METHOD_LABEL_KEYS)[keyof typeof PAYMENT_METHOD_LABEL_KEYS];

/**
 * Correspondance statut de vente → **clé de traduction** (namespace
 * `customers`).
 */
export const CUSTOMER_HISTORY_SALE_STATUS_LABEL_KEYS = {
  PAID: "history.sales.status.PAID",
  REFUNDED: "history.sales.status.REFUNDED",
} as const satisfies Record<CustomerHistorySaleStatus, string>;

/**
 * Correspondance statut calculé de dette → **clé de traduction** (namespace
 * `customers`).
 */
export const CUSTOMER_HISTORY_DEBT_STATUS_LABEL_KEYS = {
  PENDING: "history.debts.status.PENDING",
  PARTIAL: "history.debts.status.PARTIAL",
  PAID: "history.debts.status.PAID",
  OVERDUE: "history.debts.status.OVERDUE",
} as const satisfies Record<CustomerHistoryDebtStatus, string>;

/**
 * Détermine la **clé de traduction** d'un mode de paiement.
 *
 * @param method Mode de paiement (`null` si la vente n'a pas été encaissée).
 * @returns La clé de traduction, ou `null` si le mode est inconnu.
 */
export function customerHistoryMethodLabelKey(
  method: string | null,
): CustomerHistoryMethodLabelKey | null {
  switch (method) {
    case "CASH":
      return PAYMENT_METHOD_LABEL_KEYS.CASH;
    case "MOMO":
      return PAYMENT_METHOD_LABEL_KEYS.MOMO;
    case "ORANGE_MONEY":
      return PAYMENT_METHOD_LABEL_KEYS.ORANGE_MONEY;
    case "CREDIT":
      return PAYMENT_METHOD_LABEL_KEYS.CREDIT;
    case "SPLIT":
      return PAYMENT_METHOD_LABEL_KEYS.SPLIT;
    default:
      return null;
  }
}

/**
 * Bornes de pagination — `D9`.
 */
export interface CustomerHistoryPage {
  /** Page courante (1-based), **bornée**. */
  readonly page: number;
  /** Nombre total de pages (au moins 1). */
  readonly pageCount: number;
  /** Nombre d'éléments à sauter (décalage en base). */
  readonly offset: number;
  /** Nombre d'éléments à lire. */
  readonly limit: number;
}

/**
 * Calcule les bornes de pagination — `D9`, `NFR-01`.
 *
 * ## La page demandée est **bornée**
 *
 * Une page **hors borne** (supérieure au nombre de pages) est ramenée à la
 * **dernière page** : l'écran affiche donc toujours une page valide, et
 * jamais une page vide qui laisserait croire à un historique absent.
 *
 * @param total Nombre total d'éléments.
 * @param page Page demandée (1-based).
 * @param pageSize Taille de page.
 * @returns Les bornes de pagination.
 */
export function paginateCustomerHistory(
  total: number,
  page: number,
  pageSize: number = CUSTOMER_HISTORY_PAGE_SIZE,
): CustomerHistoryPage {
  const safeTotal = Math.max(0, Math.trunc(total));
  const safeSize = Math.max(1, Math.trunc(pageSize));
  const pageCount = Math.max(1, Math.ceil(safeTotal / safeSize));
  const requested = Math.max(1, Math.trunc(page));
  const bounded = Math.min(requested, pageCount);

  return {
    page: bounded,
    pageCount,
    offset: (bounded - 1) * safeSize,
    limit: safeSize,
  };
}

/**
 * Formate une **date civile** (`AAAA-MM-JJ`) dans la langue de l'écran.
 *
 * Le format reprend celui du carnet de dettes : `JJ/MM/AAAA` en français,
 * `AAAA-MM-JJ` en anglais.
 *
 * @param civilDate Date civile (`AAAA-MM-JJ`).
 * @param locale Langue d'affichage.
 * @returns La date formatée.
 */
export function formatHistoryCivilDate(
  civilDate: string,
  locale: CustomerHistoryLocale,
): string {
  if (locale === "en") {
    return civilDate;
  }

  const year = civilDate.slice(0, 4);
  const month = civilDate.slice(5, 7);
  const day = civilDate.slice(8, 10);

  return `${day}/${month}/${year}`;
}

/**
 * Formate un **instant** (date et heure) dans la langue de l'écran.
 *
 * L'heure est celle du **jour d'affaires camerounais** (`Africa/Douala`) : la
 * date affichée est donc celle que le caissier a vue au moment de la vente.
 *
 * @param instant Instant à formater (format ISO).
 * @param locale Langue d'affichage.
 * @returns La date et l'heure formatées.
 */
export function formatHistoryInstant(
  instant: string,
  locale: CustomerHistoryLocale,
): string {
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
    timeZone: "Africa/Douala",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(instant));
}

/**
 * Formate une **quantité** (`SaleItem.quantity`) — `RG-014`, `D13`.
 *
 * Les quantités sont les **seules** valeurs `Float` du modèle : elles sont
 * formatées **localement** (séparateur décimal de la langue) et ne sont
 * jamais converties en montant.
 *
 * @param quantity Quantité à formater.
 * @param locale Langue d'affichage.
 * @returns La quantité formatée.
 */
export function formatHistoryQuantity(
  quantity: number,
  locale: CustomerHistoryLocale,
): string {
  return new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", {
    maximumFractionDigits: 3,
  }).format(quantity);
}

/**
 * Convertit un montant stocké (`Decimal(12, 2)`) en **centimes entiers**.
 *
 * @param decimalString Montant sérialisé en chaîne décimale.
 * @returns Le montant en centimes, ou `0` si le montant est illisible.
 */
export function historyDecimalToCents(decimalString: string): number {
  return parseDebtRefundCents(decimalString) ?? 0;
}

/**
 * Convertit des **centimes entiers** en **chaîne décimale exacte** — `RG-014`.
 *
 * @param cents Montant en centimes.
 * @returns Le montant, en chaîne décimale exacte (`"15000.00"`).
 */
export function historyCentsToDecimalString(cents: number): string {
  return formatDebtRefundCents(cents);
}
