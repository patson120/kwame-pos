import { prisma } from "@/lib/db";
import {
  centsToDecimalString,
  decimalToCents,
  toDecimal,
  toDecimalString,
} from "@/lib/analytics-money";
import {
  accumulateProductMargins,
  computeSaleGrossMargin,
  computeSaleNetMargin,
  rankProductsByMargin,
  toQuantityString,
  type RankedMarginLine,
  type SaleMarginInput,
} from "@/lib/analytics-margin";
import type {
  AnalyticsPaymentMethod,
  PaymentMethodSummary,
  RevenuePeriodSummary,
  TopProductSummary,
} from "@/lib/analytics-types";
import type { AnalyticsPeriod } from "@/lib/analytics-periods";

/**
 * Lecture des **agrégats de vente** du tableau de bord — `FCT-802`, `RG-026`,
 * `D7`, `D11` et `D12` de l'architecte (sous-lot `P4.3`).
 *
 * ## Seules les ventes **`PAID`** entrent dans les agrégats (`D7`)
 *
 * - un ticket **`OPEN`** (suspendu) n'est **pas** encaissé : il n'entre dans
 *   aucun agrégat (`P3.3`) ;
 * - une vente **`REFUNDED`** est **sortie** du chiffre d'affaires (CDC
 *   v2.19) : elle a été annulée, elle ne produit pas de marge.
 *
 * ## La date retenue est la **date de vente** (`Sale.soldAt`)
 *
 * C'est elle qui porte l'instant de l'encaissement : un ticket suspendu puis
 * repris le lendemain est compté **le jour de la reprise**, pas le jour de
 * sa création.
 *
 * ## Les ventes par mode de paiement viennent des **`PaymentDetail`** (`D11`)
 *
 * `Sale.paymentMethod` ne porte que le mode **principal** : un ticket payé
 * en espèces puis en MoMo par exemple n'y figure qu'une fois. Les
 * **paiements fractionnés** sont donc lus ligne par ligne dans
 * `PaymentDetail`. Le repli documenté : une vente `PAID` **sans** détail de
 * paiement est comptée sur `Sale.paymentMethod` et son `totalAmount`.
 *
 * ## L'arithmétique est **exacte** (`RG-014`)
 *
 * Les montants sont lus en `Decimal` et ramenés en **centimes entiers** par
 * la représentation **textuelle** du `Decimal` : aucun `Float` ne traverse
 * l'agrégation.
 */

/** Nombre de produits du classement (top 5) — `D12`. */
export const TOP_PRODUCTS_LIMIT = 5;

/** Agrégats de vente d'une période. */
export interface SalesAggregate {
  /**
   * Chiffre d'affaires — somme des ventes **validées** (`PAID`), y compris
   * les ventes à crédit (`D7`).
   */
  readonly revenue: string;
  /** Nombre de ventes **validées** (`PAID`). */
  readonly saleCount: number;
  /** Marge brute. */
  readonly grossMargin: string;
  /** Remises de ticket. */
  readonly discount: string;
  /** Coût de revient. */
  readonly costOfGoods: string;
  /** Marge nette. */
  readonly netMargin: string;
  /** Classement des produits par marge. */
  readonly topProducts: readonly TopProductSummary[];
  /** Ventes par mode de paiement. */
  readonly paymentMethods: readonly PaymentMethodSummary[];
}

/**
 * Calcule les agrégats de vente d'une **période**.
 *
 * @param period Période à couvrir.
 * @returns Les agrégats.
 */
export async function readSalesAggregate(
  period: AnalyticsPeriod,
): Promise<SalesAggregate> {
  const sales = await prisma.sale.findMany({
    where: {
      status: "PAID",
      soldAt: { gte: period.start, lt: period.end },
    },
    /*
     * L'ordre de lecture est **explicite** : les agrégats sont insensibles à
     * l'ordre, mais un ordre stable rend la lecture **reproductible** — deux
     * exécutions successives du tableau de bord produisent exactement les
     * mêmes listes (`D11`, `D12`).
     */
    orderBy: [{ soldAt: "asc" }, { id: "asc" }],
    select: {
      totalAmount: true,
      discountAmount: true,
      paymentMethod: true,
      items: {
        select: {
          productId: true,
          quantity: true,
          unitPrice: true,
          unitCost: true,
          product: { select: { name: true } },
        },
      },
      payments: {
        select: { method: true, amount: true },
      },
    },
  });

  let revenueCents = 0;
  let discountCents = 0;
  let costOfGoodsCents = 0;
  let grossMarginCents = 0;
  let netMarginCents = 0;

  const marginInputs: SaleMarginInput[] = [];
  const paymentTotals = new Map<
    AnalyticsPaymentMethod,
    { amount: number; count: number }
  >();

  /**
   * Ajoute un encaissement au cumul d'un mode de paiement.
   *
   * @param method Mode de paiement.
   * @param cents Montant encaissé, en centimes.
   */
  const addPayment = (
    method: AnalyticsPaymentMethod,
    cents: number,
  ): void => {
    const existing = paymentTotals.get(method);

    if (existing === undefined) {
      paymentTotals.set(method, { amount: cents, count: 1 });
      return;
    }

    existing.amount += cents;
    existing.count += 1;
  };

  for (const sale of sales) {
    revenueCents += decimalToCents(sale.totalAmount);
    discountCents += decimalToCents(sale.discountAmount);

    const lines: RankedMarginLine[] = sale.items.map((item) => ({
      productId: item.productId,
      productName: item.product.name,
      unitPrice: item.unitPrice.toFixed(2),
      unitCost: item.unitCost.toFixed(2),
      quantity: toQuantityString(item.quantity),
    }));

    grossMarginCents += decimalToCents(computeSaleGrossMargin(lines));
    netMarginCents += decimalToCents(
      computeSaleNetMargin(lines, sale.discountAmount.toFixed(2)),
    );

    for (const line of lines) {
      costOfGoodsCents += decimalToCents(
        toDecimal(line.unitCost).times(toDecimal(line.quantity)),
      );
    }

    marginInputs.push({
      discount: sale.discountAmount.toFixed(2),
      lines,
    });

    if (sale.payments.length > 0) {
      for (const payment of sale.payments) {
        addPayment(
          payment.method as AnalyticsPaymentMethod,
          decimalToCents(payment.amount),
        );
      }

      continue;
    }

    /*
     * Repli documenté (`D11`) : une vente payée **sans** détail de paiement
     * est comptée sur le mode principal de la vente.
     */
    if (sale.paymentMethod !== null) {
      addPayment(
        sale.paymentMethod as AnalyticsPaymentMethod,
        decimalToCents(sale.totalAmount),
      );
    }
  }

  const topProducts: TopProductSummary[] = rankProductsByMargin(
    accumulateProductMargins(marginInputs),
    TOP_PRODUCTS_LIMIT,
  ).map((product) => ({
    productId: product.productId,
    name: product.productName,
    quantity: product.quantity.toString(),
    margin: toDecimalString(product.margin),
  }));

  /*
   * Le tri se fait sur le **montant en centimes** — jamais sur la chaîne
   * décimale : `"1000.00"` se compare lexicographiquement **avant**
   * `"900.00"`, ce qui inverserait l'ordre des montants. L'égalité est
   * tranchée par le **nom du mode de paiement** : le classement est donc
   * déterministe (`D11`).
   */
  const paymentMethods: PaymentMethodSummary[] = [...paymentTotals.entries()]
    .map(([method, totals]) => ({
      method,
      amountCents: totals.amount,
      count: totals.count,
    }))
    .sort((left, right) => {
      if (left.amountCents !== right.amountCents) {
        return right.amountCents - left.amountCents;
      }

      return left.method.localeCompare(right.method);
    })
    .map((entry) => ({
      method: entry.method,
      amount: centsToDecimalString(entry.amountCents),
      count: entry.count,
    }));

  return {
    revenue: centsToDecimalString(revenueCents),
    saleCount: sales.length,
    grossMargin: centsToDecimalString(grossMarginCents),
    discount: centsToDecimalString(discountCents),
    costOfGoods: centsToDecimalString(costOfGoodsCents),
    netMargin: centsToDecimalString(netMarginCents),
    topProducts,
    paymentMethods,
  };
}

/**
 * Construit la synthèse d'une période (chiffre d'affaires + marges).
 *
 * @param period Période.
 * @param aggregate Agrégats de la période.
 * @returns La synthèse affichable.
 */
export function toRevenuePeriodSummary(
  period: AnalyticsPeriod,
  aggregate: SalesAggregate,
): RevenuePeriodSummary {
  return {
    period,
    revenue: aggregate.revenue,
    saleCount: aggregate.saleCount,
    grossMargin: aggregate.grossMargin,
    discount: aggregate.discount,
    costOfGoods: aggregate.costOfGoods,
    netMargin: aggregate.netMargin,
  };
}
