import { Language, type Prisma } from "@prisma/client";
import { getTranslations } from "next-intl/server";

import { resolveActiveLocale } from "@/i18n/active-locale";
import type { Locale } from "@/i18n/config";
import { prisma } from "@/lib/db";
import { formatQuantityMilli, parseCents } from "@/lib/pos-cart";
import { POS_LOYALTY_DEFAULT_POINT_VALUE } from "@/lib/pos-loyalty";
import { SALE_AUDIT_ACTIONS } from "@/lib/pos-sale";
import {
  buildReceiptWhatsAppLink,
  RECEIPT_WIDTH_58MM,
  renderPosReceipt,
  renderReceiptText,
  type ReceiptInput,
  type ReceiptLabels,
  type ReceiptLineInput,
  type ReceiptPaymentInput,
  type ReceiptPaymentMethod,
  type ReceiptWidth,
} from "@/lib/pos-receipt";

/**
 * Service du **reçu de vente** — `FCT-407`, `I18N-03`, `RG-029`, `§13.1`,
 * `§13.2`, et les décisions de l'architecte `B8`, `B10`, `B12`, `B13`
 * (sous-lot `P3.8b`).
 *
 * ## Le reçu est une **donnée serveur** (`B10`)
 *
 * Le texte du reçu est produit par une **fonction pure** à partir de la vente
 * **écrite en base** : la vente, ses lignes, ses paiements, le caissier, le
 * client et les paramètres de la boutique sont **relus** ici. Aucun montant
 * n'est transmis par le client : le reçu affiché après la vente et le reçu
 * **réimprimé** plus tard sont donc **strictement identiques**.
 *
 * ## La langue du reçu et la langue du message WhatsApp (`B12`)
 *
 * - le **reçu imprimé** est dans la langue de la **session** (règle 7 de
 *   `§13.1`) ;
 * - le **message WhatsApp** est dans la langue **préférée du client**
 *   (`Customer.preferredLang`) : le reçu est donc rendu une seconde fois avec
 *   les libellés de cette langue (`§13.2` : « la langue du message n'est
 *   jamais celle de l'interface »).
 *
 * Les deux rendus proviennent de la **même** fonction : ils ne diffèrent que
 * par leurs libellés.
 *
 * ## L'impression est **non bloquante** (`B13`)
 *
 * Ce service ne fait **aucune** écriture : il ne peut donc pas annuler une
 * vente. La vente est déjà écrite (transaction unique de `P3.8a`) avant que
 * l'écran de succès ne propose l'impression.
 *
 * ## Le solde de fidélité est **figé sur la vente** (`CDC v2.18`)
 *
 * Le reçu affiche le solde de fidélité **figé** sur la vente
 * (`Sale.loyaltyPointsBalanceAfter`) : le solde **courant** du client n'est
 * **jamais** relu ici — il ne sert qu'au carnet (`P4.1`) et au tableau de
 * bord (`P4.3`). Un reçu **réimprimé** après une autre vente du même client
 * reste donc **rigoureusement identique** à celui du jour de la vente.
 */

/**
 * Réception du reçu servi au terminal — `FCT-407`.
 */
export interface PosReceiptBundle {
  /** Vente concernée. */
  readonly saleId: string;
  /** Numéro de reçu (`REC-AAAAmmjj-XXXX`). */
  readonly invoiceNo: string;
  /** Largeur du reçu (42 colonnes par défaut). */
  readonly width: ReceiptWidth;
  /** Texte du reçu, dans la langue de la session. */
  readonly text: string;
  /** Flux ESC/POS, encodé en base64. */
  readonly escPosBase64: string;
  /** Taille du flux ESC/POS, en octets. */
  readonly escPosByteLength: number;
  /** Message partagé sur WhatsApp (le reçu, dans la langue du client). */
  readonly whatsappMessage: string | null;
  /** Lien de partage WhatsApp (`null` si aucun numéro n'est disponible). */
  readonly whatsappUrl: string | null;
}

/**
 * Paramètres de boutique lus pour le reçu — `B8`.
 */
interface ReceiptShopRow {
  readonly shopName: string | null;
  readonly shopArea: string | null;
  readonly shopPhone: string | null;
  /**
   * Valeur d'un point de fidélité, en FCFA (`FCT-702`).
   *
   * Elle sert à afficher le **montant** de la conversion : la remise est
   * toujours un **multiple exact** de la valeur du point (`CDC v2.21`).
   */
  readonly loyaltyPointValue: number;
}

/**
 * Convertit un montant stocké (`Decimal(12, 2)`) en **centimes entiers**.
 *
 * La conversion passe par la **représentation décimale textuelle** du
 * `Decimal` : aucun flottant n'est traversé (`RG-014`).
 *
 * @param value Montant stocké.
 * @returns Le montant en centimes entiers.
 */
function toReceiptCents(value: Prisma.Decimal): bigint {
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(value.toString().trim());

  if (match === null || match[2] === undefined) {
    return 0n;
  }

  const sign = match[1] === "-" ? -1n : 1n;
  const units = BigInt(match[2]);
  const fraction = BigInt((match[3] ?? "").padEnd(2, "0").slice(0, 2));

  return sign * (units * 100n + fraction);
}

/**
 * Convertit une quantité stockée (`Float`, §12) en **milli-unités entières**.
 *
 * @param quantity Quantité stockée.
 * @returns La quantité en milli-unités entières.
 */
function toQuantityMilli(quantity: number): number {
  return Math.round(quantity * 1000);
}

/**
 * Traduit le mode de paiement stocké en mode de **reçu**.
 *
 * `PaymentDetail` ne porte **jamais** `SPLIT` : le fractionnement est porté
 * par la vente, et le détail par mode reste dans les lignes de paiement.
 *
 * @param method Mode stocké.
 * @returns Le mode de reçu, ou `null` si le mode n'est pas affichable.
 */
function toReceiptMethod(method: string): ReceiptPaymentMethod | null {
  switch (method) {
    case "CASH":
    case "MOMO":
    case "ORANGE_MONEY":
    case "CREDIT":
      return method;
    default:
      return null;
  }
}

/**
 * Construit les lignes de paiement **affichées** sur le reçu — `B7`.
 *
 * ## Les espèces sont affichées **en espèces reçues**
 *
 * Le reçu montre ce que le caissier a **reçu**, puis la monnaie rendue à
 * part : « Paiement : Cash 15 000 | Rendu : 3 500 ». La somme des lignes
 * affichées, diminuée de la monnaie, vaut donc **exactement** le total de la
 * vente — comme dans le modèle `TEMPLATE_RECU.md`.
 *
 * Les paiements **mobiles** et le **crédit** n'ont pas de monnaie : leur
 * montant net est donc celui qui est affiché.
 *
 * @param payments Lignes de paiement stockées, dans l'ordre du plan.
 * @param cashTenderedCents Espèces reçues, en centimes.
 * @returns Les lignes de paiement affichées.
 */
function buildDisplayPayments(
  payments: readonly {
    readonly method: string;
    readonly amount: Prisma.Decimal;
  }[],
  cashTenderedCents: bigint,
): ReceiptPaymentInput[] {
  const order: ReceiptPaymentMethod[] = [];
  const totals = new Map<ReceiptPaymentMethod, bigint>();

  for (const payment of payments) {
    const method = toReceiptMethod(payment.method);

    if (method === null) {
      continue;
    }

    if (!totals.has(method)) {
      order.push(method);
      totals.set(method, 0n);
    }

    totals.set(
      method,
      (totals.get(method) ?? 0n) + toReceiptCents(payment.amount),
    );
  }

  return order.map(
    (method): ReceiptPaymentInput => ({
      method,
      amountCents:
        method === "CASH" ? cashTenderedCents : (totals.get(method) ?? 0n),
    }),
  );
}

/**
 * Contexte de résolution des libellés du reçu — `B8`, `B10`.
 */
interface ReceiptLabelContext {
  /** Quartier de la boutique (peut être absent). */
  readonly area: string;
  /** Téléphone de la boutique (peut être absent). */
  readonly phone: string;
  /**
   * Solde de fidélité **figé** sur la vente (`CDC v2.18`), ou `null` si la
   * vente n'en porte pas.
   */
  readonly loyaltyBalance: number | null;
}

/**
 * Lit les **libellés** du reçu dans une langue — `B10`.
 *
 * Les libellés sont résolus **côté serveur** : le domaine pur ne dépend
 * d'aucun moteur i18n (`src/lib/pos-receipt.ts`).
 *
 * @param locale Locale des libellés.
 * @param context Contexte de résolution (boutique, solde de fidélité).
 * @returns Les libellés du reçu.
 */
async function readReceiptLabels(
  locale: Locale,
  context: ReceiptLabelContext,
): Promise<ReceiptLabels> {
  const t = await getTranslations({ locale, namespace: "receipt" });

  let shopLine: string | null = null;

  if (context.area.length > 0 && context.phone.length > 0) {
    shopLine = t("shopLine", {
      area: context.area,
      phone: context.phone,
    });
  } else if (context.phone.length > 0) {
    shopLine = t("shopPhoneLine", { phone: context.phone });
  } else if (context.area.length > 0) {
    shopLine = context.area;
  }

  return {
    appName: t("appName"),
    shopLine,
    ticket: t("ticket"),
    date: t("date"),
    cashier: t("cashier"),
    subtotal: t("subtotal"),
    discount: t("discount"),
    total: t("total"),
    payment: t("payment"),
    change: t("change"),
    loyalty: t("loyalty"),
    /*
     * La ligne **conditionnelle** de conversion de fidélité (`CDC v2.21`) :
     * son libellé et l'unité des points sont **traduits** comme le reste du
     * reçu (`I18N-03`).
     */
    loyaltyRedeemed: t("loyaltyRedeemed"),
    loyaltyPointsUnit: t("loyaltyPointsUnit"),
    /*
     * Le solde affiché est celui **figé sur la vente** (`CDC v2.18`) : il
     * n'est jamais relu « en direct » chez le client. Sans solde figé, le
     * libellé est **nul** — la ligne de fidélité s'affichera alors sans la
     * parenthèse du solde.
     */
    loyaltyTotal:
      context.loyaltyBalance === null
        ? null
        : t("loyaltyTotal", {
            total: String(context.loyaltyBalance),
          }),
    wholesalePrice: t("wholesalePrice"),
    detailPrice: t("detailPrice"),
    creditMarker: t("creditMarker"),
    footer: t("footer"),
    cashMode: t("modes.cash"),
    momoMode: t("modes.momo"),
    orangeMode: t("modes.orange"),
    creditMode: t("modes.credit"),
  };
}

/**
 * Vente **relue en base**, avec tout ce dont le reçu a besoin — `B10`.
 */
interface ReceiptSaleRow {
  readonly id: string;
  readonly invoiceNo: string;
  readonly subTotal: Prisma.Decimal;
  readonly discountAmount: Prisma.Decimal;
  readonly totalAmount: Prisma.Decimal;
  readonly amountTendered: Prisma.Decimal;
  readonly changeGiven: Prisma.Decimal;
  readonly loyaltyPointsEarned: number;
  /**
   * Points de fidélité **consommés** par la conversion en remise, **figés**
   * sur la vente (`CDC v2.21`).
   */
  readonly loyaltyPointsRedeemed: number;
  /**
   * Solde de fidélité **figé** sur la vente (`CDC v2.18`), ou `null` si la
   * vente n'a produit aucun point.
   */
  readonly loyaltyPointsBalanceAfter: number | null;
  readonly cashier: { readonly name: string };
  readonly customer: {
    readonly phone: string;
    readonly preferredLang: Language;
  } | null;
  readonly items: readonly {
    readonly quantity: number;
    readonly unitPrice: Prisma.Decimal;
    readonly totalPrice: Prisma.Decimal;
    readonly isWholesale: boolean;
    readonly detailPriceAuthorized: boolean;
    readonly product: { readonly name: string };
  }[];
  readonly payments: readonly {
    readonly method: string;
    readonly amount: Prisma.Decimal;
  }[];
}

/**
 * Construit l'**entrée** du reçu à partir de la vente relue — `B10`.
 *
 * @param sale Vente relue en base.
 * @param soldAt Date de **vente** (`Sale.soldAt`) — la vente est vérifiée
 *               encaissée avant l'appel : la date est donc **présente**.
 * @param locale Locale du reçu (celle de la session ou celle du client).
 * @param labels Libellés du reçu, dans la langue demandée.
 * @param shopName Nom de la boutique (`B8`).
 * @param width Largeur du reçu (`B9`).
 * @param loyaltyRedeemedAmountCents Montant de la conversion de fidélité,
 *                                    en centimes (`CDC v2.21`).
 * @returns L'entrée du reçu.
 */
function buildReceiptInput(
  sale: ReceiptSaleRow,
  soldAt: Date,
  locale: Locale,
  labels: ReceiptLabels,
  shopName: string | null,
  width: ReceiptWidth,
  loyaltyRedeemedAmountCents: bigint,
): ReceiptInput {
  const lines: ReceiptLineInput[] = sale.items.map((item) => {
    const quantityMilli = toQuantityMilli(item.quantity);
    const unitPriceCents = toReceiptCents(item.unitPrice);

    return {
      name: item.product.name,
      quantityLabel: formatQuantityMilli(quantityMilli, locale),
      unitPriceCents,
      // Le montant de ligne est le montant **brut** (`B4`).
      grossTotalCents: (unitPriceCents * BigInt(quantityMilli) + 500n) / 1000n,
      /*
       * La part **réelle** de la ligne dans le total : le total brut diminué
       * de la remise de ligne (`SaleItem.totalPrice`). C'est cette part qui
       * sert de base à la répartition du crédit (`B5`).
       */
      netTotalCents: toReceiptCents(item.totalPrice),
      isWholesale: item.isWholesale,
      detailPriceAuthorized: item.detailPriceAuthorized,
    };
  });

  return {
    width,
    shopName,
    labels,
    invoiceNo: sale.invoiceNo,
    soldAt,
    cashierName: sale.cashier.name,
    lines,
    subTotalCents: toReceiptCents(sale.subTotal),
    discountCents: toReceiptCents(sale.discountAmount),
    totalCents: toReceiptCents(sale.totalAmount),
    payments: buildDisplayPayments(
      sale.payments,
      toReceiptCents(sale.amountTendered),
    ),
    changeCents: toReceiptCents(sale.changeGiven),
    loyaltyPointsEarned: sale.loyaltyPointsEarned,
    /*
     * Les points **consommés** par la conversion et la remise correspondante
     * (`CDC v2.21`). La remise est un **multiple exact** de la valeur du
     * point : elle ne porte donc **jamais** de centime.
     */
    loyaltyPointsRedeemed: sale.loyaltyPointsRedeemed,
    loyaltyRedeemedAmountCents,
    /*
     * Le solde de fidélité est celui **figé sur la vente** (`CDC v2.18`) :
     * le solde **courant** du client n'est jamais relu ici — il ne sert
     * qu'au carnet (`P4.1`) et au dashboard (`P4.3`).
     */
    customerLoyaltyPoints: sale.loyaltyPointsBalanceAfter,
  };
}

/**
 * Relit le **montant** de la conversion de fidélité appliquée à une vente —
 * `CDC v2.21`, `D9`.
 *
 * ## Pourquoi la trace d'audit fait foi
 *
 * Le montant de la conversion n'est pas **figé** dans une colonne de la
 * vente : il est porté par la **trace d'audit** de la conversion
 * (`LOYALTY_CONVERSION_APPLIED`), écrite dans la **transaction unique** de la
 * vente (`RG-001`) avec le **montant exact** de la remise accordée.
 *
 * Le recalculer à partir de la valeur du point **en vigueur** serait faux :
 * si la boutique change la valeur du point après la vente, le reçu
 * **réimprimé** afficherait un montant différent de celui qui a été
 * appliqué — ce que la correction `v2.18` a précisément interdit pour le
 * solde de fidélité.
 *
 * @param saleId Vente concernée.
 * @param points Points consommés par la vente.
 * @param pointValue Valeur du point **en vigueur**, en FCFA — filet de
 *                    sécurité si la trace est absente.
 * @returns Le montant de la conversion, en centimes.
 */
async function readLoyaltyConversionAmountCents(
  saleId: string,
  points: number,
  pointValue: number,
): Promise<bigint> {
  if (points <= 0) {
    return 0n;
  }

  const entry = await prisma.auditLog.findFirst({
    where: {
      action: SALE_AUDIT_ACTIONS.LOYALTY_CONVERSION_APPLIED,
      details: { contains: saleId },
    },
    orderBy: { createdAt: "asc" },
    select: { details: true },
  });

  if (entry !== null) {
    const amount = parseLoyaltyConversionAmount(entry.details);

    if (amount !== null) {
      return amount;
    }
  }

  return BigInt(points) * BigInt(pointValue) * 100n;
}

/**
 * Extrait le **montant** de la conversion d'une entrée de journal d'audit.
 *
 * @param details Contenu textuel de l'entrée (`AuditLog.details`).
 * @returns Le montant, en centimes, ou `null` si l'entrée est illisible.
 */
function parseLoyaltyConversionAmount(details: string): bigint | null {
  let payload: unknown;

  try {
    payload = JSON.parse(details);
  } catch {
    return null;
  }

  if (typeof payload !== "object" || payload === null) {
    return null;
  }

  const amount = (payload as Record<string, unknown>)["loyaltyConversionAmount"];

  if (typeof amount !== "string") {
    return null;
  }

  const cents = parseCents(amount);

  return cents === null ? null : BigInt(cents);
}

/**
 * Lit le **reçu** d'une vente — `FCT-407`, `B9`, `B10`, `B12`.
 *
 * @param saleId Vente concernée.
 * @param locale Locale forcée (`null` = langue de la session).
 * @param width Largeur du reçu (`null` = 58 mm, `B9`).
 * @returns Le reçu, ou `null` si la vente n'existe pas ou n'est pas encaissée.
 */
export async function readPosReceipt(
  saleId: string,
  locale: Locale | null = null,
  width: ReceiptWidth | null = null,
): Promise<PosReceiptBundle | null> {
  const receiptWidth = width ?? RECEIPT_WIDTH_58MM;

  const sale = await prisma.sale.findUnique({
    where: { id: saleId },
    select: {
      id: true,
      invoiceNo: true,
      soldAt: true,
      subTotal: true,
      discountAmount: true,
      totalAmount: true,
      amountTendered: true,
      changeGiven: true,
      loyaltyPointsEarned: true,
      loyaltyPointsRedeemed: true,
      loyaltyPointsBalanceAfter: true,
      cashier: { select: { name: true } },
      customer: {
        select: { phone: true, preferredLang: true },
      },
      items: {
        orderBy: { id: "asc" },
        select: {
          quantity: true,
          unitPrice: true,
          totalPrice: true,
          isWholesale: true,
          detailPriceAuthorized: true,
          product: { select: { name: true } },
        },
      },
      payments: {
        orderBy: { id: "asc" },
        select: { method: true, amount: true },
      },
    },
  });

  if (sale === null || sale.soldAt === null) {
    return null;
  }

  const settings: ReceiptShopRow | null = await prisma.shopSettings.findFirst({
    select: {
      shopName: true,
      shopArea: true,
      shopPhone: true,
      loyaltyPointValue: true,
    },
  });

  const area = (settings?.shopArea ?? "").trim();
  const phone = (settings?.shopPhone ?? "").trim();
  const shopName =
    settings === null || settings.shopName === null
      ? null
      : settings.shopName.trim();

  const sessionLocale = locale ?? (await resolveActiveLocale());
  /*
   * Le solde de fidélité du reçu est celui **figé sur la vente**
   * (`CDC v2.18`) : il ne bouge pas, même si le client a été crédité depuis
   * par une autre vente.
   */
  const loyaltyBalance = sale.loyaltyPointsBalanceAfter;
  const labels = await readReceiptLabels(sessionLocale, {
    area,
    phone,
    loyaltyBalance,
  });

  const pointValue =
    settings === null
      ? POS_LOYALTY_DEFAULT_POINT_VALUE
      : settings.loyaltyPointValue;

  /*
   * Le montant de la conversion est **relu de la trace d'audit** : c'est le
   * montant **exactement** appliqué le jour de la vente (`CDC v2.21`, `D9`).
   */
  const loyaltyRedeemedAmountCents = await readLoyaltyConversionAmountCents(
    sale.id,
    sale.loyaltyPointsRedeemed,
    pointValue,
  );

  const input = buildReceiptInput(
    sale,
    sale.soldAt,
    sessionLocale,
    labels,
    shopName,
    receiptWidth,
    loyaltyRedeemedAmountCents,
  );

  /*
   * Le texte et le flux ESC/POS proviennent de la **même** fonction : ils ne
   * peuvent donc pas diverger (`B11`).
   */
  const rendered = renderPosReceipt(input);
  const text = rendered.text;
  const escPos = rendered.escPos;

  /*
   * Le message WhatsApp est le **reçu**, mais dans la langue **du client**
   * (`B12`) : le reçu est donc rendu une seconde fois avec les libellés de
   * cette langue.
   */
  const customerLocale: Locale | null =
    sale.customer === null
      ? null
      : sale.customer.preferredLang === Language.EN
        ? "en"
        : "fr";

  let whatsappMessage = text;

  if (customerLocale !== null && customerLocale !== sessionLocale) {
    const customerLabels = await readReceiptLabels(customerLocale, {
      area,
      phone,
      loyaltyBalance,
    });

    whatsappMessage = renderReceiptText(
      buildReceiptInput(
        sale,
        sale.soldAt,
        customerLocale,
        customerLabels,
        shopName,
        receiptWidth,
        loyaltyRedeemedAmountCents,
      ),
    );
  }

  /*
   * Le numéro est celui du **client** ; à défaut de client, celui de la
   * boutique ; à défaut des deux, aucun lien n'est construit et l'interface
   * propose la copie dans le presse-papiers (`B12`).
   */
  const recipient =
    sale.customer === null ? (phone.length > 0 ? phone : null) : sale.customer.phone;

  const whatsappUrl = buildReceiptWhatsAppLink(recipient, whatsappMessage);

  return {
    saleId: sale.id,
    invoiceNo: sale.invoiceNo,
    width: input.width,
    text,
    escPosBase64: Buffer.from(escPos).toString("base64"),
    escPosByteLength: escPos.byteLength,
    whatsappMessage,
    whatsappUrl,
  };
}
