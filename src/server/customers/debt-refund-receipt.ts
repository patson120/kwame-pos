import { getTranslations } from "next-intl/server";

import { resolveActiveLocale } from "@/i18n/active-locale";
import type { Locale } from "@/i18n/config";
import { prisma } from "@/lib/db";
import {
  formatDebtRefundCents,
  parseDebtRefundCents,
  type DebtRefundMethod,
} from "@/lib/customers-debt-refund";
import {
  renderDebtRefundReceiptText,
  RECEIPT_WIDTH_58MM,
  type DebtRefundReceiptBundle,
  type DebtRefundReceiptInput,
  type DebtRefundReceiptLabels,
  type ReceiptWidth,
} from "@/lib/customers-debt-receipt";

/**
 * Service du **reçu de remboursement** — `FCT-704`, `§13.4`, `I18N-03`,
 * `I18N-04`, `RG-029`, et les décisions `D13` et `D14` de l'architecte
 * (sous-lot `P4.2a`, CDC v2.22).
 *
 * ## Le reçu est une **donnée serveur** (`D13`)
 *
 * Le texte du reçu est produit par une **fonction pure** à partir du
 * remboursement **écrit en base** : le remboursement, la dette, le client, le
 * caissier et les paramètres de la boutique sont **relus** ici. Aucun montant
 * n'est transmis par le client : le reçu affiché juste après l'encaissement
 * et le reçu **réimprimé** plus tard sont donc **strictement identiques**.
 *
 * ## Le **solde restant dû** est **figé** (`CDC v2.22`)
 *
 * Le solde imprimé est celui **figé à l'écriture** du remboursement
 * (`DebtPayment.remainingAfter`) : il n'est **jamais** recalculé à
 * l'affichage. Une réimpression reste donc **rigoureusement identique**,
 * même si le client a remboursé depuis.
 *
 * ## L'impression est **non bloquante** (`FCT-406`, `§13.4` règle 5)
 *
 * Ce service ne fait **aucune** écriture : il ne peut donc pas annuler un
 * remboursement. Le remboursement est déjà écrit (transaction unique, `D8`)
 * avant que l'interface ne propose l'impression.
 *
 * ## Le **caissier** est **figé** sur la pièce comptable (`CDC v2.22`)
 *
 * Le champ `DebtPayment.userId` (§12, schéma v2.14) porte le **caissier qui
 * a encaissé** le remboursement : il est écrit dans la **même** transaction
 * que le remboursement (`D8`) et relu ici par la **relation** `user`.
 *
 * Le reçu ne lit donc **jamais** le journal d'audit — qui est le journal de
 * **sécurité** (`SEC-01`), et dont une purge priverait la pièce comptable de
 * son caissier — ni le **shift**, qui n'est pas l'auteur du geste lorsque
 * le remboursement est enregistré par un autre profil.
 *
 * C'est la même démarche que le reçu de **vente**, dont le caissier est
 * porté par `Sale.cashierId` (§12).
 */

/**
 * Traduit le mode stocké en mode de remboursement — `D5`.
 *
 * @param method Mode stocké.
 * @returns Le mode de remboursement, ou `null` s'il n'est pas affichable.
 */
function toRefundMethod(method: string): DebtRefundMethod | null {
  switch (method) {
    case "CASH":
    case "MOMO":
    case "ORANGE_MONEY":
      return method;
    default:
      return null;
  }
}

/**
 * Lit les **libellés** du reçu de remboursement dans une langue — `D14`.
 *
 * @param locale Locale des libellés.
 * @param area Quartier de la boutique (peut être absent).
 * @param phone Téléphone de la boutique (peut être absent).
 * @returns Les libellés du reçu.
 */
async function readDebtRefundReceiptLabels(
  locale: Locale,
  area: string,
  phone: string,
): Promise<DebtRefundReceiptLabels> {
  const t = await getTranslations({ locale, namespace: "receipt" });

  let shopLine: string | null = null;

  if (area.length > 0 && phone.length > 0) {
    shopLine = t("shopLine", { area, phone });
  } else if (phone.length > 0) {
    shopLine = t("shopPhoneLine", { phone });
  } else if (area.length > 0) {
    shopLine = area;
  }

  return {
    appName: t("appName"),
    shopLine,
    title: t("debtRefund.title"),
    date: t("date"),
    cashier: t("cashier"),
    client: t("debtRefund.client"),
    amount: t("debtRefund.amount"),
    method: t("debtRefund.method"),
    reference: t("debtRefund.reference"),
    remaining: t("debtRefund.remaining"),
    footer: t("footer"),
    cashMode: t("modes.cash"),
    momoMode: t("modes.momo"),
    orangeMode: t("modes.orange"),
  };
}

/**
 * Lit le **reçu de remboursement** — `FCT-704`, `§13.4`, `D13`.
 *
 * @param paymentId Remboursement concerné.
 * @param locale Locale forcée (`null` = langue de la session).
 * @param width Largeur du reçu (`null` = 58 mm).
 * @returns Le reçu, ou `null` si le remboursement n'existe pas.
 */
export async function readDebtRefundReceipt(
  paymentId: string,
  locale: Locale | null = null,
  width: ReceiptWidth | null = null,
): Promise<DebtRefundReceiptBundle | null> {
  const receiptWidth = width ?? RECEIPT_WIDTH_58MM;

  const payment = await prisma.debtPayment.findUnique({
    where: { id: paymentId },
    select: {
      id: true,
      amount: true,
      method: true,
      reference: true,
      remainingAfter: true,
      createdAt: true,
      /*
       * Le **caissier** est relu par la **relation** `user` : le champ
       * `DebtPayment.userId` est **figé** à l'écriture du remboursement
       * (`CDC v2.22`, règle 6 de `§13.4`).
       */
      user: { select: { name: true } },
      debt: {
        select: {
          id: true,
          customer: { select: { name: true } },
        },
      },
    },
  });

  if (payment === null) {
    return null;
  }

  const method = toRefundMethod(payment.method);

  if (method === null) {
    return null;
  }

  const amount = payment.amount.toFixed(2);
  const remaining = payment.remainingAfter.toFixed(2);

  /*
   * Le **caissier** est celui **figé** sur la pièce comptable
   * (`DebtPayment.userId`) : le reçu ne lit **ni** le journal d'audit — le
   * journal de **sécurité** (`SEC-01`) — **ni** le shift, qui n'est pas
   * l'auteur du geste (`CDC v2.22`, règle 6 de `§13.4`).
   */
  const cashierName = payment.user.name;

  const settings = await prisma.shopSettings.findFirst({
    select: { shopName: true, shopArea: true, shopPhone: true },
  });

  const area = (settings?.shopArea ?? "").trim();
  const phone = (settings?.shopPhone ?? "").trim();
  const shopName = settings === null ? null : settings.shopName.trim();

  const sessionLocale = locale ?? (await resolveActiveLocale());
  const labels = await readDebtRefundReceiptLabels(
    sessionLocale,
    area,
    phone,
  );

  const amountCents = parseDebtRefundCents(amount) ?? 0;
  const remainingCents = parseDebtRefundCents(remaining) ?? 0;

  const input: DebtRefundReceiptInput = {
    width: receiptWidth,
    shopName,
    labels,
    paidAt: payment.createdAt,
    cashierName,
    customerName: payment.debt.customer.name,
    amountCents: BigInt(amountCents),
    method,
    reference: payment.reference,
    remainingCents: BigInt(remainingCents),
  };

  return {
    paymentId: payment.id,
    debtId: payment.debt.id,
    customerName: payment.debt.customer.name,
    amount: formatDebtRefundCents(amountCents),
    method,
    reference: payment.reference,
    remaining: formatDebtRefundCents(remainingCents),
    width: input.width,
    text: renderDebtRefundReceiptText(input),
  };
}
