import { parseCents } from "@/lib/pos-cart";
import {
  RECEIPT_WIDTH_58MM,
  renderPosReceipt,
  type PosReceiptRender,
  type ReceiptInput,
  type ReceiptLabels,
} from "@/lib/pos-receipt";
import type {
  OfflineLocalSale,
  OfflineShopInfo,
} from "@/lib/offline/offline-types";

/**
 * Reçu **local** — `D13`, `FCT-407`, `§13.1`.
 *
 * ## Le reçu hors ligne est composé par le **même code** que le reçu serveur
 *
 * Le format du reçu (`§13.1`, 42 colonnes) est produit par le module **pur**
 * `src/lib/pos-receipt.ts` : le reçu hors ligne est donc **rigoureusement
 * identique** au reçu serveur — aucune réimplémentation du format, aucune
 * divergence possible.
 *
 * ## Ce que le reçu local ne peut pas dire
 *
 * - le **solde de fidélité** n'est pas affiché : il n'est connu que du
 *   serveur, et il est **figé** sur la vente (`CDC v2.18`) ;
 * - les **points gagnés** sont nuls : la fidélité est calculée par le
 *   serveur au moment de la synchronisation.
 *
 * Le reçu **définitif** est régénéré par le serveur après la
 * synchronisation : c'est lui qui fait foi (`D13`).
 */

/**
 * Convertit une chaîne décimale en **centimes entiers** (`bigint`).
 *
 * @param value Montant en chaîne décimale exacte.
 * @returns Le montant en centimes.
 */
function toCents(value: string): bigint {
  const cents = parseCents(value);

  return BigInt(cents ?? 0);
}

/**
 * Compose l'**entrée du reçu** d'une vente locale — `D13`.
 *
 * @param input Données de la vente, libellés et paramètres de la boutique.
 * @returns L'entrée du reçu, prête à être rendue par le module pur.
 */
export function buildOfflineReceiptInput(input: {
  readonly sale: OfflineLocalSale;
  readonly labels: ReceiptLabels;
  readonly shop: OfflineShopInfo;
  /** Formatage de la quantité affichée (« 2 », « 1,5 »). */
  readonly formatQuantity: (quantityMilli: number) => string;
}): ReceiptInput {
  const { sale } = input;

  return {
    width: RECEIPT_WIDTH_58MM,
    shopName: input.shop.shopName,
    labels: input.labels,
    invoiceNo: sale.invoiceNo,
    soldAt: new Date(sale.soldAt),
    cashierName: sale.cashierName,
    lines: sale.lines.map((line) => ({
      name: line.name,
      quantityLabel: input.formatQuantity(line.quantityMilli),
      unitPriceCents: toCents(line.unitPrice),
      grossTotalCents: toCents(line.grossTotal),
      netTotalCents: toCents(line.netTotal),
      isWholesale: line.isWholesale,
      detailPriceAuthorized: line.detailPriceAuthorized,
    })),
    subTotalCents: toCents(sale.subTotal),
    discountCents: toCents(sale.discountAmount),
    totalCents: toCents(sale.totalAmount),
    payments: [
      {
        method: "CASH",
        amountCents: toCents(sale.amountTendered),
      },
    ],
    changeCents: toCents(sale.changeGiven),
    loyaltyPointsEarned: 0,
    customerLoyaltyPoints: null,
  };
}

/**
 * Rend le **reçu local** — `D13`.
 *
 * Le texte et le flux ESC/POS proviennent du **même** bloc : le reçu
 * affiché et le reçu imprimé sont donc identiques.
 *
 * @param input Données de la vente, libellés et paramètres de la boutique.
 * @returns Le texte du reçu et son flux ESC/POS.
 */
export function renderOfflineReceipt(input: {
  readonly sale: OfflineLocalSale;
  readonly labels: ReceiptLabels;
  readonly shop: OfflineShopInfo;
  readonly formatQuantity: (quantityMilli: number) => string;
}): PosReceiptRender {
  return renderPosReceipt(
    buildOfflineReceiptInput({
      sale: input.sale,
      labels: input.labels,
      shop: input.shop,
      formatQuantity: input.formatQuantity,
    }),
  );
}
