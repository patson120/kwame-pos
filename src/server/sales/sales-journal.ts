import type { Prisma, TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { addDaysToCivilDate } from "@/lib/customers-debts";
import { civilDateToInstant } from "@/lib/analytics-periods";

import {
  SALES_JOURNAL_EXPORT_LIMIT,
  SALES_JOURNAL_PAGE_SIZE,
  paginateSalesJournal,
} from "./sales-journal-domain";
import type {
  SalesJournalCustomerOption,
  SalesJournalDetail,
  SalesJournalFilters,
  SalesJournalPage,
  SalesJournalRow,
} from "./sales-journal-domain";

/**
 * Lecture du **journal des ventes** — `FCT-312`, `FCT-311`, `RG-029`,
 * `I18N-03`, décisions `D5`, `D6` et `D7` de l'architecte.
 *
 * ## Le journal est **en lecture seule** (`D5`)
 *
 * Ce module n'expose **aucune écriture** : ni Server Action d'écriture, ni
 * `update`, ni `delete` sur `Sale`. Il ne produit **aucune** trace d'audit :
 * consulter un journal n'est pas un événement métier. Un remboursement ne se
 * fait que par `/pos/refunds`.
 *
 * ## Les filtres sont **appliqués côté serveur** (`D6`)
 *
 * Les six filtres — **période**, **caisse**, **caissier**, **mode de
 * paiement**, **client**, **statut** — sont cumulables et traduits en une
 * clause `where` : la base ne renvoie que la **page** demandée, jamais la
 * liste complète.
 *
 * ## Les montants viennent de la **base**, jamais d'un recalcul (`RG-029`)
 *
 * Le montant affiché est `Sale.totalAmount` — **exactement** la valeur qui
 * entre dans le chiffre d'affaires du tableau de bord et du Rapport Z. Le
 * journal ne recalcule rien : il lit.
 */

/**
 * Construit la clause `where` correspondant aux filtres — `D6`.
 *
 * ## La période porte sur l'instant **de la vente**
 *
 * Une vente encaissée porte `soldAt` ; un ticket suspendu (`OPEN`) n'en porte
 * pas (`CDC v2.11`) : son instant de référence est alors celui de sa
 * **création**. Les deux branches sont donc filtrées, et la période couvre
 * l'instant entier de la journée (`[00 h 00, 24 h 00[` heure camerounaise).
 *
 * @param filters Filtres actifs.
 * @returns La clause de filtrage.
 */
function buildJournalWhere(
  filters: SalesJournalFilters,
): Prisma.SaleWhereInput {
  const where: Prisma.SaleWhereInput = {};

  if (filters.registerId !== null) {
    where.registerId = filters.registerId;
  }

  if (filters.cashierId !== null) {
    where.cashierId = filters.cashierId;
  }

  if (filters.paymentMethod !== null) {
    where.paymentMethod = filters.paymentMethod;
  }

  if (filters.customerId !== null) {
    where.customerId = filters.customerId;
  }

  if (filters.status !== null) {
    where.status = filters.status;
  }

  if (filters.from !== null || filters.to !== null) {
    const range: Prisma.DateTimeFilter = {};

    if (filters.from !== null) {
      range.gte = civilDateToInstant(filters.from);
    }

    if (filters.to !== null) {
      range.lt = civilDateToInstant(addDaysToCivilDate(filters.to, 1));
    }

    where.AND = [
      {
        OR: [
          { soldAt: range },
          { soldAt: null, createdAt: range },
        ],
      },
    ];
  }

  return where;
}

/**
 * Convertit une ligne lue en base en **ligne de journal** — `FCT-312`.
 *
 * @param row Ligne lue en base.
 * @returns La ligne de journal.
 */
function toJournalRow(row: {
  readonly id: string;
  readonly invoiceNo: string;
  readonly soldAt: Date | null;
  readonly createdAt: Date;
  readonly totalAmount: Prisma.Decimal;
  readonly discountAmount: Prisma.Decimal;
  readonly paymentMethod: string | null;
  readonly status: TicketStatus;
  readonly register: { readonly name: string };
  readonly cashier: { readonly name: string };
  readonly customer: { readonly name: string } | null;
  readonly _count: { readonly items: number };
}): SalesJournalRow {
  return {
    id: row.id,
    invoiceNo: row.invoiceNo,
    occurredAt: (row.soldAt ?? row.createdAt).toISOString(),
    registerName: row.register.name,
    cashierName: row.cashier.name,
    customerName: row.customer?.name ?? null,
    totalAmount: row.totalAmount.toFixed(2),
    discountAmount: row.discountAmount.toFixed(2),
    paymentMethod: row.paymentMethod,
    status: row.status,
    itemCount: row._count.items,
  };
}

/** Projection de lecture d'une ligne de journal. */
const JOURNAL_SELECT = {
  id: true,
  invoiceNo: true,
  soldAt: true,
  createdAt: true,
  totalAmount: true,
  discountAmount: true,
  paymentMethod: true,
  status: true,
  register: { select: { name: true } },
  cashier: { select: { name: true } },
  customer: { select: { name: true } },
  _count: { select: { items: true } },
} as const;

/**
 * Lit une **page** du journal des ventes — `FCT-312`, `D6`, `D7`.
 *
 * @param params Filtres actifs et page demandée.
 * @returns La page du journal.
 */
export async function listSalesJournal(params: {
  /** Filtres actifs (`D6`). */
  readonly filters: SalesJournalFilters;
  /** Page demandée (1-based). */
  readonly page: number;
  /** Taille de page (20 par défaut). */
  readonly pageSize?: number;
}): Promise<SalesJournalPage> {
  const where = buildJournalWhere(params.filters);
  const pageSize = params.pageSize ?? SALES_JOURNAL_PAGE_SIZE;

  const total = await prisma.sale.count({ where });
  const bounds = paginateSalesJournal(total, params.page, pageSize);

  const rows = await prisma.sale.findMany({
    where,
    /*
     * L'ordre de lecture est **explicite** et **stable** : les ventes les
     * plus récentes d'abord, les tickets suspendus (`soldAt` nul) **en
     * dernier** — un ticket en attente ne concerne pas le lecteur d'un
     * journal de ventes, et l'identifiant tranche les ex æquo.
     */
    orderBy: [
      { soldAt: { sort: "desc", nulls: "last" } },
      { createdAt: "desc" },
      { id: "desc" },
    ],
    skip: bounds.offset,
    take: bounds.limit,
    select: JOURNAL_SELECT,
  });

  return {
    items: rows.map(toJournalRow),
    total,
    page: bounds.page,
    pageSize: bounds.limit,
    pageCount: bounds.pageCount,
  };
}

/**
 * Liste les ventes du journal **pour l'export** ou l'**impression**.
 *
 * ## Le filtre est **respecté exactement** (`D6`)
 *
 * Les lignes exportées sont celles que le serveur a lues : le fichier ne
 * peut donc pas contenir une vente que l'écran ne montrait pas.
 *
 * @param params Filtres actifs et borne de lecture.
 * @returns Les ventes correspondant aux filtres.
 */
export async function listSalesJournalRows(params: {
  /** Filtres actifs (`D6`). */
  readonly filters: SalesJournalFilters;
  /** Borne de lecture (10 000 par défaut). */
  readonly limit?: number;
}): Promise<SalesJournalRow[]> {
  const where = buildJournalWhere(params.filters);
  const limit = Math.max(1, Math.trunc(params.limit ?? SALES_JOURNAL_EXPORT_LIMIT));

  const rows = await prisma.sale.findMany({
    where,
    orderBy: [
      { soldAt: { sort: "desc", nulls: "last" } },
      { createdAt: "desc" },
      { id: "desc" },
    ],
    take: limit,
    select: JOURNAL_SELECT,
  });

  return rows.map(toJournalRow);
}

/**
 * Liste les **clients** proposés par le filtre « client » — `D6`.
 *
 * Seuls les clients **présents dans le journal** sont proposés : un client
 * sans vente n'a rien à filtrer, et la liste reste courte.
 *
 * @returns Les clients, triés par nom.
 */
export async function listSalesJournalCustomerOptions(): Promise<
  readonly SalesJournalCustomerOption[]
> {
  const customers = await prisma.customer.findMany({
    where: { sales: { some: {} } },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

  return customers.map((customer) => ({
    id: customer.id,
    name: customer.name,
  }));
}

/**
 * Lit la **fiche** d'une vente du journal — `FCT-312`.
 *
 * La fiche est **en lecture seule** : elle porte les lignes, les
 * encaissements, les remises et les totaux. Elle ne propose **aucune**
 * réimpression du reçu ESC/POS — le reçu s'imprime à l'encaissement.
 *
 * @param saleId Identifiant de la vente.
 * @returns La fiche de la vente, ou `null` si elle n'existe pas.
 */
export async function getSalesJournalEntry(
  saleId: string,
): Promise<SalesJournalDetail | null> {
  const sale = await prisma.sale.findUnique({
    where: { id: saleId },
    select: {
      id: true,
      invoiceNo: true,
      soldAt: true,
      createdAt: true,
      status: true,
      subTotal: true,
      discountAmount: true,
      totalAmount: true,
      amountTendered: true,
      changeGiven: true,
      paymentMethod: true,
      loyaltyPointsEarned: true,
      loyaltyPointsRedeemed: true,
      register: { select: { name: true } },
      cashier: { select: { name: true } },
      customer: { select: { name: true, phone: true } },
      items: {
        orderBy: { id: "asc" },
        select: {
          quantity: true,
          unitPrice: true,
          discount: true,
          totalPrice: true,
          isWholesale: true,
          product: { select: { name: true } },
        },
      },
      payments: {
        orderBy: { id: "asc" },
        select: { method: true, amount: true, reference: true },
      },
    },
  });

  if (sale === null) {
    return null;
  }

  return {
    id: sale.id,
    invoiceNo: sale.invoiceNo,
    occurredAt: (sale.soldAt ?? sale.createdAt).toISOString(),
    status: sale.status,
    subTotal: sale.subTotal.toFixed(2),
    discountAmount: sale.discountAmount.toFixed(2),
    totalAmount: sale.totalAmount.toFixed(2),
    amountTendered: sale.amountTendered.toFixed(2),
    changeGiven: sale.changeGiven.toFixed(2),
    paymentMethod: sale.paymentMethod,
    loyaltyPointsEarned: sale.loyaltyPointsEarned,
    loyaltyPointsRedeemed: sale.loyaltyPointsRedeemed,
    registerName: sale.register.name,
    cashierName: sale.cashier.name,
    customerName: sale.customer?.name ?? null,
    customerPhone: sale.customer?.phone ?? null,
    items: sale.items.map((item) => ({
      name: item.product.name,
      quantity: item.quantity.toFixed(3),
      unitPrice: item.unitPrice.toFixed(2),
      discount: item.discount.toFixed(2),
      totalPrice: item.totalPrice.toFixed(2),
      isWholesale: item.isWholesale,
    })),
    payments: sale.payments.map((payment) => ({
      method: payment.method,
      amount: payment.amount.toFixed(2),
      reference: payment.reference,
    })),
  };
}
