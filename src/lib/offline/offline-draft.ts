import {
  centsToDecimalString,
  parseCents,
  type CartLine,
  type CartState,
} from "@/lib/pos-cart";
import type {
  OfflineDraftCart,
  OfflineDraftDerogation,
  OfflineDraftDiscount,
  OfflineDraftLine,
} from "@/lib/offline/offline-types";

/**
 * Panier ↔ brouillon local — `D3`, `D8`.
 *
 * ## Les montants sont convertis en **chaînes décimales**
 *
 * Le panier manipule des **centimes entiers** (la convention du domaine
 * POS, `AD-05`) ; la base locale stocke des **chaînes décimales exactes**
 * (`RG-014`, `D3`). La conversion est donc explicite, et jamais implicite :
 * un montant ne traverse jamais un flottant.
 *
 * ## La conversion est **fidèle**
 *
 * Le brouillon retient tout ce qui fait l'état du panier : les lignes, les
 * quantités, les prix appliqués, les données de prix de gros, les remises,
 * les notes, les dérogations et la remise globale du ticket. Le panier
 * restauré est donc **identique** au panier d'origine.
 */

/**
 * Convertit une remise du panier en remise **locale** — `D3`.
 *
 * @param discount Remise du panier.
 * @returns La remise locale, ou `null` si le panier n'en porte pas.
 */
function toOfflineDiscount(
  discount: CartLine["discount"],
): OfflineDraftDiscount | null {
  if (discount === null) {
    return null;
  }

  if (discount.kind === "amount") {
    return { kind: "amount", amount: centsToDecimalString(discount.amountCents) };
  }

  return { kind: "percent", basisPoints: discount.basisPoints };
}

/**
 * Convertit une remise **locale** en remise du panier — `D3`.
 *
 * @param discount Remise locale.
 * @returns La remise du panier, ou `null` si elle est absente ou illisible.
 */
function fromOfflineDiscount(
  discount: OfflineDraftDiscount | null,
): CartLine["discount"] {
  if (discount === null) {
    return null;
  }

  if (discount.kind === "percent") {
    if (
      !Number.isSafeInteger(discount.basisPoints) ||
      discount.basisPoints <= 0
    ) {
      return null;
    }

    return { kind: "percent", basisPoints: discount.basisPoints };
  }

  const amountCents = parseCents(discount.amount);

  if (amountCents === null || amountCents <= 0) {
    return null;
  }

  return { kind: "amount", amountCents };
}

/**
 * Convertit une dérogation du panier en dérogation **locale** — `D3`.
 *
 * @param authorization Dérogation du panier.
 * @returns La dérogation locale, ou `null` si la ligne n'est pas dérogée.
 */
function toOfflineDerogation(
  authorization: CartLine["detailPriceAuthorization"],
): OfflineDraftDerogation | null {
  if (authorization === null) {
    return null;
  }

  return {
    token: authorization.token,
    reason: authorization.reason,
    managerName: authorization.managerName,
    productId: authorization.productId,
    quantityMilli: authorization.quantityMilli,
    detailUnitPrice: centsToDecimalString(authorization.detailUnitPriceCents),
  };
}

/**
 * Convertit une dérogation **locale** en dérogation du panier — `D3`.
 *
 * @param derogation Dérogation locale.
 * @returns La dérogation du panier, ou `null` si elle est inexploitable.
 */
function fromOfflineDerogation(
  derogation: OfflineDraftDerogation | null,
): CartLine["detailPriceAuthorization"] {
  if (derogation === null) {
    return null;
  }

  const detailUnitPriceCents = parseCents(derogation.detailUnitPrice);

  if (detailUnitPriceCents === null || detailUnitPriceCents < 0) {
    return null;
  }

  return {
    token: derogation.token,
    reason: derogation.reason,
    managerName: derogation.managerName,
    productId: derogation.productId,
    quantityMilli: derogation.quantityMilli,
    detailUnitPriceCents,
  };
}

/**
 * Convertit une ligne de panier en ligne **locale** — `D3`, `D8`.
 *
 * @param line Ligne du panier.
 * @returns La ligne locale.
 */
function toOfflineDraftLine(line: CartLine): OfflineDraftLine {
  return {
    productId: line.productId,
    name: line.name,
    unit: line.unit,
    barcode: line.barcode,
    unitPrice: centsToDecimalString(line.unitPriceCents),
    detailUnitPrice: centsToDecimalString(line.detailUnitPriceCents),
    wholesale:
      line.wholesale === null
        ? null
        : {
            unitPrice: centsToDecimalString(line.wholesale.unitPriceCents),
            minQtyMilli: line.wholesale.minQtyMilli,
          },
    isWholesale: line.isWholesale,
    detailPriceAuthorization: toOfflineDerogation(line.detailPriceAuthorization),
    quantityMilli: line.quantityMilli,
    discount: toOfflineDiscount(line.discount),
    note: line.note,
    stockLevel: line.stockLevel,
  };
}

/**
 * Convertit une ligne **locale** en ligne de panier — `D3`, `D8`.
 *
 * @param line Ligne locale.
 * @returns La ligne du panier, ou `null` si elle est inexploitable.
 */
function fromOfflineDraftLine(line: OfflineDraftLine): CartLine | null {
  const unitPriceCents = parseCents(line.unitPrice);
  const detailUnitPriceCents = parseCents(line.detailUnitPrice);

  if (
    unitPriceCents === null ||
    unitPriceCents < 0 ||
    detailUnitPriceCents === null ||
    detailUnitPriceCents < 0 ||
    !Number.isSafeInteger(line.quantityMilli) ||
    line.quantityMilli <= 0
  ) {
    return null;
  }

  const wholesaleUnitPriceCents =
    line.wholesale === null ? null : parseCents(line.wholesale.unitPrice);

  const wholesale =
    line.wholesale !== null &&
    wholesaleUnitPriceCents !== null &&
    wholesaleUnitPriceCents > 0 &&
    Number.isSafeInteger(line.wholesale.minQtyMilli) &&
    line.wholesale.minQtyMilli > 0
      ? {
          unitPriceCents: wholesaleUnitPriceCents,
          minQtyMilli: line.wholesale.minQtyMilli,
        }
      : null;

  return {
    productId: line.productId,
    name: line.name,
    unit: line.unit,
    barcode: line.barcode,
    unitPriceCents,
    detailUnitPriceCents,
    wholesale,
    isWholesale: line.isWholesale,
    detailPriceAuthorization: fromOfflineDerogation(line.detailPriceAuthorization),
    quantityMilli: line.quantityMilli,
    discount: fromOfflineDiscount(line.discount),
    note: line.note,
    stockLevel: line.stockLevel,
  };
}

/**
 * Convertit un panier en **brouillon local** — `D3`, `D8`.
 *
 * @param state Panier courant.
 * @returns Le brouillon local.
 */
export function toOfflineDraftCart(state: CartState): OfflineDraftCart {
  return {
    lines: state.lines.map((line) => toOfflineDraftLine(line)),
    customerId: state.customerId ?? null,
    sourceTicketId: state.sourceTicketId ?? null,
    ticketDiscount: toOfflineDiscount(state.ticketDiscount ?? null),
  };
}

/**
 * Convertit un **brouillon local** en panier — `D3`, `D8`.
 *
 * Les lignes inexploitables sont **ignorées** : un brouillon corrompu ne
 * peut donc pas empêcher le poste de vendre.
 *
 * @param cart Brouillon local.
 * @returns Le panier correspondant.
 */
export function fromOfflineDraftCart(cart: OfflineDraftCart): CartState {
  const lines: CartLine[] = [];

  for (const line of cart.lines) {
    const restored = fromOfflineDraftLine(line);

    if (restored !== null) {
      lines.push(restored);
    }
  }

  return {
    lines,
    customerId: cart.customerId,
    sourceTicketId: cart.sourceTicketId,
    ticketDiscount: fromOfflineDiscount(cart.ticketDiscount),
  };
}
