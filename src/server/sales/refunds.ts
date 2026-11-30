import { TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import type {
  RefundableSaleLine,
  RefundableSalePayment,
  RefundableSaleView,
} from "@/lib/pos-refund";

/**
 * Lecture des **ventes remboursables** — `FCT-408`, `P3.8c`.
 *
 * ## Ce module ne **modifie** rien
 *
 * Toutes les écritures passent par `src/server/sales/refund-service.ts`,
 * appelé **exclusivement** depuis des Server Actions (`NFR-03`). Ce module ne
 * fait que lire.
 *
 * ## La fenêtre de **30 jours**
 *
 * Seules les ventes **encaissées** (`PAID`) des **30 derniers jours** sont
 * proposées : le remboursement d'une vente lointaine est un geste
 * d'exception, qui se traite au cas par cas — et pas depuis une liste
 * fugitive. La recherche porte sur le **numéro de reçu** ou sur le
 * **client** (nom, téléphone).
 */

/** Nombre maximal de ventes listées. */
export const REFUNDABLE_SALES_LIMIT = 100;

/** Fenêtre de recherche des ventes remboursables — en jours. */
export const REFUNDABLE_SALES_WINDOW_DAYS = 30;

/**
 * Filtre de recherche des ventes remboursables.
 */
export interface RefundableSalesFilter {
  /** Recherche libre (reçu, nom ou téléphone du client) — `null` = aucune. */
  readonly query: string | null;
}

/**
 * Normalise une recherche libre.
 *
 * @param raw Valeur brute lue dans l'URL.
 * @returns La recherche normalisée, ou `null`.
 */
export function parseRefundSearch(raw: string | undefined): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim();

  return trimmed.length === 0 ? null : trimmed.slice(0, 120);
}

/**
 * Liste les **ventes remboursables** — `FCT-408`.
 *
 * @param filter Filtre de recherche.
 * @returns Les ventes encaissées des 30 derniers jours.
 */
export async function listRefundableSales(
  filter: RefundableSalesFilter,
): Promise<RefundableSaleView[]> {
  const since = new Date(
    Date.now() - REFUNDABLE_SALES_WINDOW_DAYS * 86_400_000,
  );

  const query = filter.query;

  const sales = await prisma.sale.findMany({
    where: {
      status: TicketStatus.PAID,
      soldAt: { not: null, gte: since },
      ...(query === null
        ? {}
        : {
            OR: [
              { invoiceNo: { contains: query, mode: "insensitive" } },
              {
                customer: {
                  is: {
                    OR: [
                      { name: { contains: query, mode: "insensitive" } },
                      { phone: { contains: query, mode: "insensitive" } },
                    ],
                  },
                },
              },
            ],
          }),
    },
    orderBy: { soldAt: "desc" },
    take: REFUNDABLE_SALES_LIMIT,
    select: {
      id: true,
      invoiceNo: true,
      soldAt: true,
      totalAmount: true,
      paymentMethod: true,
      loyaltyPointsEarned: true,
      customer: { select: { name: true, phone: true } },
      items: {
        select: {
          productId: true,
          quantity: true,
          unitPrice: true,
          totalPrice: true,
          product: { select: { name: true, trackStock: true } },
        },
      },
      payments: { select: { method: true, amount: true } },
      debt: { select: { id: true } },
    },
  });

  return sales.map((sale) => {
    const lines: RefundableSaleLine[] = sale.items.map((item) => ({
      productId: item.productId,
      name: item.product.name,
      quantity: item.quantity.toFixed(3),
      unitPrice: item.unitPrice.toFixed(2),
      totalAmount: item.totalPrice.toFixed(2),
      trackStock: item.product.trackStock,
    }));

    const payments: RefundableSalePayment[] = sale.payments.map(
      (payment) => ({
        method: payment.method,
        amount: payment.amount.toFixed(2),
      }),
    );

    return {
      id: sale.id,
      invoiceNo: sale.invoiceNo,
      soldAt: (sale.soldAt ?? new Date(0)).toISOString(),
      totalAmount: sale.totalAmount.toFixed(2),
      customerName: sale.customer?.name ?? null,
      customerPhone: sale.customer?.phone ?? null,
      paymentMethod: sale.paymentMethod ?? "",
      loyaltyPointsEarned: sale.loyaltyPointsEarned,
      hasDebt: sale.debt !== null,
      lines,
      payments,
    };
  });
}

/**
 * Lit le **shift ouvert** du remboursement — `CDC v2.19`.
 *
 * Le remboursement exige un tiroir identifié : l'écran affiche donc le
 * shift dans lequel l'argent sortira. Le shift du caissier est préféré ;
 * à défaut, le premier shift ouvert de la boutique est retenu.
 *
 * @param cashierId Identifiant du caissier demandeur.
 * @returns Le shift ouvert, ou `null`.
 */
export async function getRefundShift(
  cashierId: string,
): Promise<{
  readonly id: string;
  readonly registerName: string;
  readonly openedAt: string;
} | null> {
  const own = await prisma.shift.findFirst({
    where: { closedAt: null, cashierId },
    orderBy: { openedAt: "desc" },
    select: {
      id: true,
      openedAt: true,
      register: { select: { name: true } },
    },
  });

  if (own !== null) {
    return {
      id: own.id,
      registerName: own.register.name,
      openedAt: own.openedAt.toISOString(),
    };
  }

  const openShift = await prisma.shift.findFirst({
    where: { closedAt: null },
    orderBy: { openedAt: "desc" },
    select: {
      id: true,
      openedAt: true,
      register: { select: { name: true } },
    },
  });

  if (openShift === null) {
    return null;
  }

  return {
    id: openShift.id,
    registerName: openShift.register.name,
    openedAt: openShift.openedAt.toISOString(),
  };
}
