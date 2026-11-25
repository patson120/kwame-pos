import { prisma } from "@/lib/db";
import { CART_MAX_QUANTITY_MILLI, parseCents } from "@/lib/pos-cart";
import { formatIsoDate } from "@/lib/pos-credit";
import {
  computeLoyaltyConversion,
  POS_LOYALTY_DEFAULT_POINT_VALUE,
} from "@/lib/pos-loyalty";
import {
  computePaymentFloatIncrements,
  validatePaymentPlan,
  type CreditPlanContext,
  type PaymentEntry,
  type PaymentEntryInput,
  type PaymentErrorCode,
  type PaymentFloatIncrements,
  type PaymentPlanTotals,
  type PaymentValidationResult,
  type PosPlanMethod,
  type ValidatedCredit,
} from "@/lib/pos-payment";
import { priceTicketLine } from "@/lib/pos-ticket";
import { toWholesaleMinQtyMilli } from "@/lib/pos-wholesale";

import { readPosCustomer } from "./customers";

/**
 * Service **serveur** du **plan de paiement** — `FCT-402`, `FCT-403`,
 * `RG-011`, `RG-012`, `RG-025`, `CTX-05`, et les arbitrages `A1` à `A9`
 * (sous-lots `P3.6` et `P3.7`).
 *
 * ## Le serveur fait foi (`A1`, `A2`)
 *
 * Le client ne fait que **composer** un plan : le serveur le **relit**, le
 * **re-tarifie** et le **valide**. Les règles appliquées ici sont **exactement**
 * celles du domaine pur (`src/lib/pos-payment.ts`) : il n'existe donc pas
 * deux implémentations qui pourraient diverger.
 *
 * ## Le total est recalculé **côté serveur** (`AD-17.2`)
 *
 * Le client transmet les **données** des lignes (produit, quantité, remise
 * effective), **jamais** les prix : le serveur relit le catalogue, applique
 * la règle du prix de gros (`RG-008`) et en déduit le total **autoritatif**.
 * Un total erroné transmis par le client ne peut donc pas faire accepter un
 * paiement incomplet.
 *
 * ## Aucune écriture (`A9`)
 *
 * Ce service est **en lecture seule** : il ne crée ni `Sale`, ni
 * `PaymentDetail`, ni `StockMovement`, ni `Debt`, et il ne touche aucun
 * flottant. La **transaction unique** vente + stock + paiement appartient à
 * `P3.8` ; ce service lui fournit le plan **validé** et la **répartition des
 * flottants** à y porter.
 *
 * ## Les flottants sont **séparés** des espèces (`RG-025`, `A4`)
 *
 * {@link PaymentPlanOutcome.floatIncrements} porte trois soldes distincts :
 * `P3.8` incrémente `Shift.momoFloat` avec le solde MoMo et
 * `Shift.orangeFloat` avec le solde Orange Money — **jamais** l'un avec
 * l'autre, **jamais** avec les espèces.
 */

/**
 * Ligne de panier transmise pour la validation du plan — `A1`.
 *
 * Le client transmet les **données** de la ligne, **jamais** son prix : le
 * serveur relit le catalogue et retarifie (`AD-17.2`).
 */
export interface PaymentPlanLineInput {
  /** Produit de la ligne (`Product.id`). */
  readonly productId: string;
  /** Quantité, en **milli-unités entières** (`RG-014`). */
  readonly quantityMilli: number;
  /** Remise effective de la ligne, en **centimes entiers**. */
  readonly discountCents: number;
}

/**
 * Plan de paiement soumis à la validation serveur — `A1`.
 */
export interface PaymentPlanRequest {
  /** Lignes du panier. */
  readonly lines: readonly PaymentPlanLineInput[];
  /**
   * Remise **globale** du ticket, en **centimes entiers** — `FCT-308`.
   *
   * Elle est **bornée** par le serveur au total net des lignes : le total du
   * ticket ne peut donc jamais devenir négatif.
   */
  readonly ticketDiscountCents?: number;
  /** Lignes de paiement composées par le caissier. */
  readonly entries: readonly PaymentEntryInput[];
  /**
   * Bloc de **crédit** du plan — `FCT-404`, `RG-016`, `A2`, `A4`.
   *
   * Le client transmet **seulement** l'identifiant du client et la date
   * d'échéance : l'**encours** et le **plafond** sont **relu par le
   * serveur** (`A3`, `A8`). Un plan sans ligne de crédit ignore ce bloc.
   */
  readonly credit?: {
    /** Client crédité (`Customer.id`). */
    readonly customerId: string | null;
    /** Date d'échéance (`AAAA-MM-JJ`). */
    readonly dueDate: string | null;
  } | null;
  /**
   * Client associé à la vente (`null` si aucun) — `FCT-310`, `FCT-702`.
   *
   * Il est nécessaire à la **conversion de fidélité** : le serveur relit son
   * solde de points pour vérifier la faisabilité de la conversion.
   */
  readonly customerId?: string | null;
  /**
   * Nombre de points de fidélité que le caissier souhaite **convertir** en
   * remise — `FCT-702`, `D6`.
   *
   * Ce n'est **pas** un montant : le serveur **recalcule** la remise à partir
   * du catalogue, du solde du client et de la valeur du point en vigueur.
   */
  readonly loyaltyPointsToRedeem?: number | null;
}

/**
 * Plan de paiement **validé** — `A2`, `A6`.
 *
 * C'est l'objet que `P3.8` consomme **dans** sa transaction unique : il
 * contient les lignes de paiement à écrire (`PaymentDetail[]`), la monnaie à
 * rendre (`Sale.changeGiven`), le mode unique de `Sale.paymentMethod`
 * (`A6`) et la répartition des flottants (`RG-025`).
 */
export interface PaymentPlanOutcome extends PaymentPlanTotals {
  /** Lignes de paiement validées, dans l'ordre de saisie. */
  readonly entries: readonly PaymentEntry[];
  /** Sous-total brut du ticket, en centimes. */
  readonly subTotalCents: number;
  /** Remise totale du ticket (remises de ligne + remise globale), en centimes. */
  readonly discountCents: number;
  /**
   * **Premier** mode enregistré — `A6`.
   *
   * `P3.8` le porte dans `Sale.paymentMethod` : la source de vérité reste
   * `PaymentDetail[]`.
   */
  readonly firstMethod: PosPlanMethod;
  /** Répartition des flottants — `RG-025`, `A4`. */
  readonly floatIncrements: PaymentFloatIncrements;
  /**
   * Crédit du plan (`null` si le plan n'est pas crédité) — `FCT-404`,
   * `RG-015`, `RG-016`.
   *
   * `P3.8` en porte le client et l'échéance dans la `Debt` qu'il crée, **dans**
   * la transaction unique vente + stock + paiement (`RG-001`).
   */
  readonly credit: ValidatedCredit | null;
}

/**
 * Produit lu pour la tarification d'une ligne du plan.
 */
interface PlanProductRow {
  /** Identifiant du produit. */
  readonly id: string;
  /** Prix unitaire de détail. */
  readonly sellPrice: string;
  /** Prix unitaire de gros (`null` si absent). */
  readonly wholesalePrice: string | null;
  /** Seuil de bascule du prix de gros. */
  readonly wholesaleMinQty: number | null;
}

/**
 * Convertit un montant stocké (`Decimal(12, 2)`) en **centimes entiers**.
 *
 * La conversion passe par la **représentation décimale textuelle** de
 * Prisma : aucun flottant n'est traversé, et un montant illisible est
 * signalé par `null` (jamais par un arrondi silencieux).
 *
 * @param value Montant stocké.
 * @returns Le montant en centimes, ou `null` si le montant est illisible.
 */
function toCents(value: string): number | null {
  return parseCents(value);
}

/**
 * Valide et **re-tarifie** les lignes du panier — `AD-17.2`, `RG-008`.
 *
 * @param lines Lignes transmises par le client.
 * @returns Le total net des lignes et leur sous-total, ou le code de refus.
 */
async function pricePlanLines(
  lines: readonly PaymentPlanLineInput[],
): Promise<
  | {
      readonly ok: true;
      readonly subTotalCents: number;
      readonly netTotalCents: number;
    }
  | { readonly ok: false; readonly code: PaymentErrorCode }
> {
  if (lines.length === 0) {
    return { ok: false, code: "empty-cart" };
  }

  for (const line of lines) {
    if (
      !Number.isSafeInteger(line.quantityMilli) ||
      line.quantityMilli <= 0 ||
      line.quantityMilli > CART_MAX_QUANTITY_MILLI
    ) {
      return { ok: false, code: "invalid-quantity" };
    }

    if (!Number.isSafeInteger(line.discountCents) || line.discountCents < 0) {
      return { ok: false, code: "invalid-discount" };
    }
  }

  const productIds = [...new Set(lines.map((line) => line.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: {
      id: true,
      sellPrice: true,
      wholesalePrice: true,
      wholesaleMinQty: true,
    },
  });

  if (products.length !== productIds.length) {
    return { ok: false, code: "unknown-product" };
  }

  const productsById = new Map<string, PlanProductRow>(
    products.map((product) => [
      product.id,
      {
        id: product.id,
        sellPrice: product.sellPrice.toString(),
        wholesalePrice:
          product.wholesalePrice === null
            ? null
            : product.wholesalePrice.toString(),
        wholesaleMinQty: product.wholesaleMinQty,
      },
    ]),
  );

  let subTotalCents = 0;
  let netTotalCents = 0;

  for (const line of lines) {
    const product = productsById.get(line.productId);

    if (product === undefined) {
      return { ok: false, code: "unknown-product" };
    }

    const detailUnitPriceCents = toCents(product.sellPrice);

    if (detailUnitPriceCents === null) {
      return { ok: false, code: "invalid-amount" };
    }

    const wholesaleUnitPriceCents =
      product.wholesalePrice === null ? null : toCents(product.wholesalePrice);

    if (
      product.wholesalePrice !== null &&
      wholesaleUnitPriceCents === null
    ) {
      return { ok: false, code: "invalid-amount" };
    }

    /*
     * La tarification passe par la **même** fonction pure que la suspension
     * de ticket (`P3.3`) : le total annoncé par le serveur ne peut donc pas
     * diverger de celui qui sera enregistré en `P3.8`.
     */
    const pricing = priceTicketLine({
      detailUnitPriceCents,
      wholesaleUnitPriceCents,
      wholesaleMinQtyMilli: toWholesaleMinQtyMilli(product.wholesaleMinQty),
      quantityMilli: line.quantityMilli,
      discountCents: line.discountCents,
    });

    subTotalCents += pricing.subTotalCents;
    netTotalCents += pricing.totalCents;
  }

  return { ok: true, subTotalCents, netTotalCents };
}

/**
 * Valide un **plan de paiement** côté serveur — `FCT-402`, `FCT-403`,
 * `FCT-404`, `FCT-405`, `RG-011`, `RG-012`, `RG-015`, `RG-016`, `RG-019`,
 * `A1`, `A2`, `A3`, `A4`.
 *
 * ## Ce que fait l'opération
 *
 * 1. le panier est **re-tarifié** côté serveur (`AD-17.2`) : le total
 *    **autoritatif** du ticket est calculé ;
 * 2. la remise globale du ticket est **bornée** au total net des lignes ;
 * 3. le **client crédité** est **relu par le serveur** (`A8`) : l'encours et
 *    le plafond sont recalculés sur les dettes non soldées du client, et le
 *    contrôle de plafond est appliqué à la **part créditée** du plan
 *    (`RG-015`, `A3`) ;
 * 4. le plan est **validé** par les règles du domaine pur : article
 *    obligatoire (`RG-011`), paiement complet (`RG-011`), client crédité
 *    obligatoire (`RG-016`), échéance obligatoire et non passée (`RG-016`),
 *    couverture **exacte** du total (`FCT-405`), montants strictement
 *    positifs, référence obligatoire pour le paiement mobile (`FCT-403`),
 *    monnaie jamais négative (`RG-012`) ;
 * 5. la **répartition des flottants** est calculée (`RG-025`, `A4`) : le
 *    crédit n'y touche **rien** (`RG-019`, `A6`).
 *
 * ## Ce que l'opération ne fait pas
 *
 * Elle n'écrit **rien** (`A9`) : la vente, ses lignes de paiement, ses
 * mouvements de stock et la dette sont écrits par `P3.8`, dans **une seule**
 * transaction.
 *
 * @param request Plan soumis à la validation.
 * @returns Le plan validé, ou le code de refus.
 */
export async function validatePosPaymentPlan(
  request: PaymentPlanRequest,
): Promise<PaymentValidationResult<PaymentPlanOutcome>> {
  const pricing = await pricePlanLines(request.lines);

  if (!pricing.ok) {
    return { ok: false, code: pricing.code };
  }

  /*
   * La remise **globale** du ticket est bornée au total net des lignes : le
   * total ne peut donc jamais devenir négatif (`FCT-308`).
   */
  const requestedTicketDiscount = request.ticketDiscountCents ?? 0;

  if (
    !Number.isSafeInteger(requestedTicketDiscount) ||
    requestedTicketDiscount < 0
  ) {
    return { ok: false, code: "invalid-discount" };
  }

  const ticketDiscountCents = Math.min(
    requestedTicketDiscount,
    pricing.netTotalCents,
  );
  const grossTotalCents = pricing.netTotalCents - ticketDiscountCents;

  /*
   * La **conversion de fidélité** réduit le total à payer (`FCT-702`, `D6`) :
   * elle est donc appliquée **avant** la validation du plan, et le plan doit
   * couvrir le **total réduit**. Le service est **en lecture seule** : il ne
   * consomme **aucun** point — il vérifie seulement la faisabilité.
   */
  const conversion = await resolveLoyaltyConversionPreview(request, grossTotalCents);

  const totalCents = grossTotalCents - conversion.discountCents;

  /*
   * Le **crédit** est résolu **côté serveur** (`A3`, `A8`) : le client ne
   * transmet que l'identifiant du client et la date d'échéance. L'encours
   * et le plafond sont donc **relu** de la base, jamais acceptés tels quels.
   */
  const creditContext = await resolveCreditContext(request);

  if (!creditContext.ok) {
    return { ok: false, code: creditContext.code };
  }

  const validation = validatePaymentPlan({
    entries: request.entries,
    totalCents,
    lineCount: request.lines.length,
    credit: creditContext.data,
  });

  if (!validation.ok) {
    return { ok: false, code: validation.code };
  }

  const plan = validation.data;

  return {
    ok: true,
    data: {
      entries: plan.entries,
      totalCents: plan.totalCents,
      subTotalCents: pricing.subTotalCents,
      discountCents:
        pricing.subTotalCents -
        pricing.netTotalCents +
        ticketDiscountCents +
        conversion.discountCents,
      cashCents: plan.cashCents,
      momoCents: plan.momoCents,
      orangeCents: plan.orangeCents,
      creditCents: plan.creditCents,
      receivedCents: plan.receivedCents,
      coveredCents: plan.coveredCents,
      cashDueCents: plan.cashDueCents,
      changeCents: plan.changeCents,
      firstMethod: plan.firstMethod,
      floatIncrements: planFloatIncrements(plan.entries),
      credit: plan.credit,
    },
  };
}

/**
 * Résout la **conversion de fidélité** en **lecture seule** — `FCT-702`,
 * `D2`, `D6`.
 *
 * Le service **ne consomme aucun point** : il vérifie seulement ce que le
 * serveur accordera, afin que le total annoncé au caissier — et donc le plan
 * de paiement qu'il compose — corresponde au total **réduit**.
 *
 * @param request Plan soumis à la validation.
 * @param grossTotalCents Total du ticket **avant** conversion, en centimes.
 * @returns La remise de fidélité annoncée, en centimes.
 */
async function resolveLoyaltyConversionPreview(
  request: PaymentPlanRequest,
  grossTotalCents: number,
): Promise<{ readonly discountCents: number }> {
  const requested = Number.isSafeInteger(request.loyaltyPointsToRedeem)
    ? (request.loyaltyPointsToRedeem ?? 0)
    : 0;

  if (requested <= 0) {
    return { discountCents: 0 };
  }

  const customerId = (request.customerId ?? "").trim();

  if (customerId === "") {
    return { discountCents: 0 };
  }

  const [settings, customer] = await Promise.all([
    prisma.shopSettings.findFirst({ select: { loyaltyPointValue: true } }),
    prisma.customer.findUnique({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    }),
  ]);

  if (customer === null) {
    return { discountCents: 0 };
  }

  const resolution = computeLoyaltyConversion({
    customerId,
    requestedPoints: requested,
    customerPoints: customer.loyaltyPoints,
    pointValue:
      settings === null
        ? POS_LOYALTY_DEFAULT_POINT_VALUE
        : settings.loyaltyPointValue,
    ticketTotalCents: grossTotalCents,
  });

  if (!resolution.ok) {
    return { discountCents: 0 };
  }

  return { discountCents: resolution.data.discountCents };
}

/**
 * Résout le **contexte de crédit** d'un plan, côté serveur — `A3`, `A8`.
 *
 * ## Ce que fait l'opération
 *
 * - elle **relu le client** demandé : un identifiant inconnu est refusé
 *   (`unknown-customer`) ;
 * - elle **recalcule l'encours** du client sur ses dettes **non soldées**
 *   (`PENDING`, `PARTIAL`, `OVERDUE`) ;
 * - elle **recalcule le plafond** du client ;
 * - elle **fixe la date du jour** du serveur : c'est elle qui juge si
 *   l'échéance est passée (`RG-016`, `A4`).
 *
 * Un plan **sans ligne de crédit** ne résout rien : le contexte renvoyé est
 * `null`, et le domaine n'applique donc aucune règle de crédit.
 *
 * @param request Plan soumis à la validation.
 * @returns Le contexte de crédit, ou le code de refus.
 */
async function resolveCreditContext(
  request: PaymentPlanRequest,
): Promise<PaymentValidationResult<CreditPlanContext | null>> {
  const hasCreditLine = request.entries.some(
    (entry) => entry.method === "CREDIT",
  );

  if (!hasCreditLine) {
    return { ok: true, data: null };
  }

  const customerId = (request.credit?.customerId ?? "").trim();

  if (customerId === "") {
    return { ok: false, code: "credit-customer-required" };
  }

  const customer = await readPosCustomer(customerId);

  if (customer === null) {
    return { ok: false, code: "unknown-customer" };
  }

  return {
    ok: true,
    data: {
      customerId: customer.id,
      dueDate: request.credit?.dueDate ?? null,
      today: formatIsoDate(new Date()),
      outstandingCents: customer.outstandingCents,
      creditLimitCents: customer.creditLimitCents,
    },
  };
}

/**
 * Calcule la **répartition des flottants** d'un plan déjà validé — `RG-025`,
 * `A4`.
 *
 * Cette fonction est le point d'entrée que `P3.8` appelle **dans** sa
 * transaction unique : elle ne fait qu'une addition par mode, et ne touche
 * **jamais** un flottant avec des espèces.
 *
 * @param entries Lignes de paiement validées.
 * @returns Les trois soldes, distincts.
 */
export function planFloatIncrements(
  entries: readonly PaymentEntry[],
): PaymentFloatIncrements {
  return computePaymentFloatIncrements(entries);
}
