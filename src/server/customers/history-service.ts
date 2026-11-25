import { TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import {
  classifyCustomerHistorySales,
  computeCustomerHistoryAggregates,
  computeHistoryDebtStatus,
  CUSTOMER_HISTORY_PAGE_SIZE,
  historyCentsToDecimalString,
  historyDecimalToCents,
  paginateCustomerHistory,
  type CustomerHistoryAggregates,
  type CustomerHistoryDebt,
  type CustomerHistoryDebtPayment,
  type CustomerHistorySale,
  type CustomerHistorySaleItem,
} from "@/lib/customers-history";
import type { CustomerPreferredLang } from "@/lib/customers-types";

/**
 * Service de l'**historique complet d'un client** — `FCT-706`, `RG-018`,
 * `RG-019`, `RG-029`, `I18N-03`, `I18N-04`, `SEC-01`, `CTX-04`, et les
 * décisions `D1` à `D18` de l'architecte (sous-lot `P4.2c`).
 *
 * ## La consultation est une **lecture pure** (`D10`)
 *
 * Le service n'expose **aucune** écriture : ni Server Action, ni ligne
 * écrite, ni entrée de journal d'audit, ni log. La fiche client est donc
 * relue sans **jamais** modifier l'état de la base — la discipline est celle
 * de `listDebtReminders()` (`P4.2b`).
 *
 * ## La source de vérité est le **grand livre**, pas le journal (`D2`)
 *
 * Tout est relu de `Customer`, `Sale`, `SaleItem`, `Debt` et `DebtPayment`.
 * Le `AuditLog` n'est **jamais** utilisé comme source métier : c'est le
 * journal de **sécurité** (`SEC-01`), consulté à part en `P4.4`.
 *
 * ## Un seul client par écran (`D16`)
 *
 * Toutes les requêtes sont filtrées sur le même `customerId` : les agrégats
 * ne mélangent jamais deux clients.
 *
 * ## Les points sont **figés** (`D8`)
 *
 * Les points d'une vente sont lus sur la vente (`loyaltyPointsEarned`,
 * `loyaltyPointsRedeemed`, `loyaltyPointsBalanceAfter`) : ils ne sont jamais
 * reconstitués. La règle de fidélité vit dans `src/lib/customers-loyalty.ts`
 * — elle n'est ni réécrite ni réappliquée ici.
 */

/**
 * Fiche client affichée dans l'historique.
 */
export interface CustomerHistoryCustomer {
  /** Identifiant du client (`Customer.id`). */
  readonly id: string;
  /** Nom du client, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Téléphone canonique. */
  readonly phone: string;
  /** Quartier / adresse (`null` si non renseigné). */
  readonly address: string | null;
  /** Langue préférée du client (`I18N-03`). */
  readonly preferredLang: CustomerPreferredLang;
  /** Plafond de crédit (chaîne décimale exacte). */
  readonly creditLimit: string;
  /** Solde de fidélité **courant** (points). */
  readonly loyaltyPoints: number;
}

/**
 * Page de données servie par l'historique.
 */
export interface CustomerHistoryPageResult<T> {
  /** Éléments de la page demandée. */
  readonly items: readonly T[];
  /** Nombre total d'éléments correspondant au filtre. */
  readonly total: number;
  /** Page courante (1-based, bornée). */
  readonly page: number;
  /** Taille de page. */
  readonly pageSize: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
}

/**
 * Fiche complète d'un client — `FCT-706`.
 */
export interface CustomerHistoryResult {
  /** Client concerné. */
  readonly customer: CustomerHistoryCustomer;
  /** Agrégats du client (`D4`). */
  readonly aggregates: CustomerHistoryAggregates;
  /** Page des ventes. */
  readonly sales: CustomerHistoryPageResult<CustomerHistorySale>;
  /** Page des dettes. */
  readonly debts: CustomerHistoryPageResult<CustomerHistoryDebt>;
}

/**
 * Sérialise un montant `Decimal(12, 2)` en **chaîne décimale canonique**.
 *
 * @param value Montant de la base.
 * @returns La chaîne décimale canonique (`"50000.00"`).
 */
function toDecimalString(value: { toFixed: (digits: number) => string }): string {
  return value.toFixed(2);
}

/**
 * Convertit un montant `Decimal(12, 2)` en **centimes entiers** — `RG-014`.
 *
 * @param value Montant de la base.
 * @returns Le montant en centimes.
 */
function toCents(value: { toFixed: (digits: number) => string }): number {
  return historyDecimalToCents(value.toFixed(2));
}

/**
 * Construit les **lignes** d'une vente — `D5`.
 *
 * @param items Lignes lues en base.
 * @returns Les lignes de la vente.
 */
function toSaleItems(
  items: readonly {
    readonly id: string;
    readonly quantity: number;
    readonly unitPrice: { toFixed: (digits: number) => string };
    readonly discount: { toFixed: (digits: number) => string };
    readonly totalPrice: { toFixed: (digits: number) => string };
    readonly isWholesale: boolean;
    readonly detailPriceAuthorized: boolean;
    readonly product: { readonly name: string };
  }[],
): CustomerHistorySaleItem[] {
  return items.map((item) => ({
    id: item.id,
    productName: item.product.name,
    quantity: item.quantity,
    unitPrice: toDecimalString(item.unitPrice),
    discount: toDecimalString(item.discount),
    totalPrice: toDecimalString(item.totalPrice),
    isWholesale: item.isWholesale,
    detailPriceAuthorized: item.detailPriceAuthorized,
  }));
}

/**
 * Construit les **remboursements** d'une dette — `D6`.
 *
 * @param payments Remboursements lus en base.
 * @returns Les remboursements de la dette.
 */
function toDebtPayments(
  payments: readonly {
    readonly id: string;
    readonly amount: { toFixed: (digits: number) => string };
    readonly method: string;
    readonly reference: string | null;
    readonly createdAt: Date;
    readonly remainingAfter: { toFixed: (digits: number) => string };
    readonly user: { readonly name: string };
  }[],
): CustomerHistoryDebtPayment[] {
  return payments.map((payment) => ({
    id: payment.id,
    amount: toDecimalString(payment.amount),
    method: payment.method,
    reference: payment.reference,
    createdAt: payment.createdAt.toISOString(),
    cashierName: payment.user.name,
    remainingAfter: toDecimalString(payment.remainingAfter),
  }));
}

/**
 * Lit la **fiche complète** d'un client — `FCT-706`, `D2`, `D3`, `D4`, `D9`.
 *
 * ## Ce que fait le service
 *
 * 1. il relit le client ; un client **inexistant** renvoie `null` — l'appelant
 *    affiche alors une page « client introuvable » (`D11`) ;
 * 2. il calcule les **agrégats** sur **toutes** les ventes et dettes du
 *    client — et non sur la seule page affichée (`D4`) ;
 * 3. il lit **deux pages** : les ventes (les plus récentes d'abord) et les
 *    dettes (par échéance puis création) (`D9`).
 *
 * ## Ce qu'il ne fait pas
 *
 * - il n'écrit **rien** : ni vente, ni dette, ni client, ni journal d'audit
 *   (`D10`) ;
 * - il ne **reconstitue** aucun point de fidélité : les points sont lus sur
 *   les ventes (`D8`) ;
 * - il ne liste **pas** les tickets suspendus (`OPEN`) : ils sont **exclus**
 *   de la liste et **comptés** dans les agrégats, pour que l'écran ne soit
 *   jamais trompeur (`D3`).
 *
 * @param params Identifiant du client, pages demandées et date de référence.
 * @returns La fiche complète, ou `null` si le client n'existe pas.
 */
export async function getCustomerHistory(params: {
  /** Identifiant du client (`Customer.id`). */
  readonly customerId: string;
  /** Page des ventes demandée (1-based). */
  readonly salesPage: number;
  /** Page des dettes demandée (1-based). */
  readonly debtsPage: number;
  /** Taille de page (20 par défaut). */
  readonly pageSize?: number;
  /**
   * Date de référence (`AAAA-MM-JJ`) — par défaut, le jour d'affaires.
   *
   * Elle est **injectée** pour que les tests ne dépendent pas d'« aujourd'hui »
   * (`D9`) : le statut affiché reste toujours celui du jour réel en
   * production.
   */
  readonly today?: string;
}): Promise<CustomerHistoryResult | null> {
  const customerId = params.customerId.trim();

  if (customerId.length === 0) {
    return null;
  }

  const pageSize = params.pageSize ?? CUSTOMER_HISTORY_PAGE_SIZE;
  const today = params.today ?? cameroonBusinessDate();

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      id: true,
      name: true,
      phone: true,
      address: true,
      preferredLang: true,
      creditLimit: true,
      loyaltyPoints: true,
    },
  });

  if (customer === null) {
    return null;
  }

  const [
    saleGroups,
    loyaltyAggregate,
    debtPaymentAggregate,
    debtSnapshots,
    salesTotal,
    debtsTotal,
  ] = await Promise.all([
    /*
     * Les agrégats de ventes sont calculés par **groupement de statut** :
     * le total des achats ne porte que sur les ventes `PAID`, le total
     * remboursé sur les ventes `REFUNDED`, et les tickets `OPEN` et
     * `CANCELLED` sont **comptés sans être comptés** (`D3`).
     */
    prisma.sale.groupBy({
      by: ["status"],
      where: { customerId: customer.id },
      _count: { _all: true },
      _sum: { totalAmount: true },
    }),
    /*
     * Les points des **achats** : les points d'une vente remboursée ont été
     * **restitués** au remboursement (`P3.8c`), ils ne pèsent donc plus sur
     * le solde du client (`D8`).
     */
    prisma.sale.aggregate({
      where: { customerId: customer.id, status: TicketStatus.PAID },
      _sum: { loyaltyPointsEarned: true, loyaltyPointsRedeemed: true },
    }),
    prisma.debtPayment.aggregate({
      where: { debt: { customerId: customer.id } },
      _sum: { amount: true },
    }),
    prisma.debt.findMany({
      where: { customerId: customer.id },
      select: { totalAmount: true, paidAmount: true, status: true },
    }),
    prisma.sale.count({
      where: {
        customerId: customer.id,
        status: { in: [TicketStatus.PAID, TicketStatus.REFUNDED] },
      },
    }),
    prisma.debt.count({ where: { customerId: customer.id } }),
  ]);

  const saleBucket = classifyCustomerHistorySales(
    saleGroups.map((group) => ({
      status: group.status,
      count: group._count._all,
      totalCents:
        group._sum.totalAmount === null ? 0 : toCents(group._sum.totalAmount),
    })),
  );

  const aggregates = computeCustomerHistoryAggregates({
    sales: saleBucket,
    debts: debtSnapshots.map((snapshot) => ({
      totalAmountCents: toCents(snapshot.totalAmount),
      paidAmountCents: toCents(snapshot.paidAmount),
      status: snapshot.status,
    })),
    totalDebtPaymentsCents:
      debtPaymentAggregate._sum.amount === null
        ? 0
        : toCents(debtPaymentAggregate._sum.amount),
    pointsEarned: loyaltyAggregate._sum.loyaltyPointsEarned ?? 0,
    pointsRedeemed: loyaltyAggregate._sum.loyaltyPointsRedeemed ?? 0,
    pointsBalance: customer.loyaltyPoints,
  });

  const salesBounds = paginateCustomerHistory(
    salesTotal,
    params.salesPage,
    pageSize,
  );
  const debtsBounds = paginateCustomerHistory(
    debtsTotal,
    params.debtsPage,
    pageSize,
  );

  const [saleRows, debtRows] = await Promise.all([
    prisma.sale.findMany({
      where: {
        customerId: customer.id,
        status: { in: [TicketStatus.PAID, TicketStatus.REFUNDED] },
      },
      orderBy: [{ soldAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      skip: salesBounds.offset,
      take: salesBounds.limit,
      select: {
        id: true,
        invoiceNo: true,
        soldAt: true,
        createdAt: true,
        status: true,
        subTotal: true,
        discountAmount: true,
        totalAmount: true,
        paymentMethod: true,
        cashier: { select: { name: true } },
        loyaltyPointsEarned: true,
        loyaltyPointsRedeemed: true,
        loyaltyPointsBalanceAfter: true,
        items: {
          orderBy: { id: "asc" },
          select: {
            id: true,
            quantity: true,
            unitPrice: true,
            discount: true,
            totalPrice: true,
            isWholesale: true,
            detailPriceAuthorized: true,
            product: { select: { name: true } },
          },
        },
      },
    }),
    prisma.debt.findMany({
      where: { customerId: customer.id },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      skip: debtsBounds.offset,
      take: debtsBounds.limit,
      select: {
        id: true,
        totalAmount: true,
        paidAmount: true,
        dueDate: true,
        status: true,
        createdAt: true,
        sale: { select: { invoiceNo: true } },
        payments: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            id: true,
            amount: true,
            method: true,
            reference: true,
            createdAt: true,
            remainingAfter: true,
            user: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  const sales: CustomerHistorySale[] = saleRows.map((row) => {
    /*
     * La date affichée est la date de **vente** (`soldAt`) : `createdAt`
     * porte la date de suspension d'un ticket, qui n'est pas la date de
     * l'achat (`D5`, CDC v2.11). Le repli sur `createdAt` ne peut donc
     * concerner qu'une vente payée sans date de vente — une donnée héritée
     * anormale.
     */
    const soldAt = (row.soldAt ?? row.createdAt).toISOString();

    return {
      id: row.id,
      invoiceNo: row.invoiceNo,
      soldAt,
      status: row.status === TicketStatus.REFUNDED ? "REFUNDED" : "PAID",
      subTotal: toDecimalString(row.subTotal),
      discountAmount: toDecimalString(row.discountAmount),
      totalAmount: toDecimalString(row.totalAmount),
      paymentMethod: row.paymentMethod,
      cashierName: row.cashier.name,
      loyaltyPointsEarned: row.loyaltyPointsEarned,
      loyaltyPointsRedeemed: row.loyaltyPointsRedeemed,
      loyaltyPointsBalanceAfter: row.loyaltyPointsBalanceAfter,
      items: toSaleItems(row.items),
    };
  });

  const debts: CustomerHistoryDebt[] = debtRows.map((row) => {
    const totalCents = toCents(row.totalAmount);
    const paidCents = toCents(row.paidAmount);
    const dueDate = cameroonBusinessDate(row.dueDate);
    const computed = computeHistoryDebtStatus({
      totalCents,
      paidCents,
      persistedStatus: row.status,
      dueDate,
      today,
    });

    return {
      id: row.id,
      totalAmount: toDecimalString(row.totalAmount),
      paidAmount: toDecimalString(row.paidAmount),
      remainingAmount: historyCentsToDecimalString(computed.remainingCents),
      dueDate,
      status: computed.status,
      persistedStatus: row.status,
      level: computed.level,
      daysLate: computed.daysLate > 0 ? computed.daysLate : 0,
      isUrgent: computed.isUrgent,
      saleInvoiceNo: row.sale?.invoiceNo ?? null,
      createdAt: row.createdAt.toISOString(),
      payments: toDebtPayments(row.payments),
    };
  });

  return {
    customer: {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      preferredLang: customer.preferredLang,
      creditLimit: toDecimalString(customer.creditLimit),
      loyaltyPoints: customer.loyaltyPoints,
    },
    aggregates,
    sales: {
      items: sales,
      total: salesTotal,
      page: salesBounds.page,
      pageSize: salesBounds.limit,
      pageCount: salesBounds.pageCount,
    },
    debts: {
      items: debts,
      total: debtsTotal,
      page: debtsBounds.page,
      pageSize: debtsBounds.limit,
      pageCount: debtsBounds.pageCount,
    },
  };
}
