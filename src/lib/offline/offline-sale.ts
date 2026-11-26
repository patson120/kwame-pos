import {
  centsToDecimalString,
  lineSubtotalCents,
  lineTotalCents,
  type CartLine,
} from "@/lib/pos-cart";
import {
  validatePaymentPlan,
  type PosPlanMethod,
} from "@/lib/pos-payment";
import type {
  OfflineLocalSale,
  OfflineLocalSaleLine,
  OfflinePendingSaleRow,
} from "@/lib/offline/offline-types";

/**
 * Vente **hors ligne** — `D9`, `D12`, `D13`.
 *
 * ## La vente hors ligne est une **écriture locale**
 *
 * Aucune écriture serveur n'est produite : la vente est enregistrée dans la
 * table `pendingSales` de la base locale, avec un `localId` (UUID) qui est sa
 * **clé d'idempotence** (`D10`). La synchronisation (`P5.2`) la poussera au
 * serveur au retour du réseau.
 *
 * ## Hors ligne, le paiement est **en espèces seul** (`D12`)
 *
 * - le terminal **MoMo / Orange Money** est un terminal **réseau** : il est
 *   indisponible hors ligne ;
 * - le **crédit** est **refusé** : `RG-015` impose le contrôle du plafond de
 *   crédit, qui exige le serveur — le refus est donc la seule lecture
 *   **sûre**.
 *
 * Ces refus sont **explicites** : ils sont annoncés dans l'interface, et
 * jamais « silencieusement absents ».
 *
 * ## Les règles de vente sont **celles du serveur** (`RG-011`)
 *
 * Panier vide, paiement absent, paiement incomplet : ces trois refus sont
 * vérifiés par le **même validateur pur** que le serveur
 * (`validatePaymentPlan`) : les règles ne sont pas réécrites, elles sont
 * **réutilisées** — la vente hors ligne est donc une vraie vente, pas une
 * écriture de convenance.
 */

/**
 * Motif de **refus** d'une vente hors ligne — `D12`, `D11`, `RG-011`.
 */
export type OfflineSaleRefusal =
  /** Le panier est **vide** : une vente doit porter au moins un article (`RG-011`). */
  | "empty-cart"
  /** Aucune ligne de paiement n'a été saisie (`RG-011`). */
  | "no-payment"
  /** La somme des paiements est inférieure au total du ticket (`RG-011`). */
  | "payment-incomplete"
  /** Le plan comporte une ligne de **crédit** (`RG-015`, `RG-016`). */
  | "credit-not-allowed-offline"
  /** Le plan comporte un mode de paiement **non espèces** (terminal réseau). */
  | "payment-not-allowed-offline"
  /** Le **stock local** d'une ligne est insuffisant (`RG-003`). */
  | "stock-unavailable"
  /**
   * Le plan demande une **conversion de fidélité** (`FCT-702`).
   *
   * La valeur du point et le solde du client sont des faits **serveur**, et le
   * serveur recalcule la remise : l'appliquer hors ligne pourrait faire
   * payer au client le montant plein.
   */
  | "loyalty-not-allowed-offline"
  /** Écriture locale impossible (base locale indisponible). */
  | "unknown";

/**
 * Marque des numéros de reçus **provisoires** — `D13`.
 *
 * Le numéro définitif (`REC-YYYYMMDD-XXXX`) est attribué par le serveur à la
 * synchronisation : le reçu provisoire porte donc une marque qui **ne peut
 * pas** entrer en collision avec un numéro définitif.
 */
export const OFFLINE_INVOICE_MARKER = "OFFLINE";

/**
 * Vérifie qu'un plan de paiement est **acceptable hors ligne** — `D12`,
 * `RG-011`.
 *
 * ## Les règles sont **celles du serveur**
 *
 * La complétude du plan (`RG-011` : au moins un article, un paiement
 * complet) est vérifiée par le **même validateur pur** que le serveur
 * (`validatePaymentPlan`, `src/lib/pos-payment.ts`) : les règles ne sont donc
 * pas réécrites, elles sont **réutilisées**.
 *
 * ## Les deux refus **propres au hors ligne**
 *
 * - le **crédit** est refusé : le contrôle du plafond (`RG-015`) exige le
 *   serveur, et aucune dette locale n'est gérée en `P5.1` (`D14`) ;
 * - les **modes mobiles** sont refusés : le terminal MoMo / Orange Money est
 *   un terminal réseau, il est indisponible hors ligne.
 *
 * Ces refus sont **explicites** : ils sont annoncés dans l'interface, et
 * jamais « silencieusement absents ».
 *
 * @param input Plan de paiement (lignes, bloc de crédit, panier et total).
 * @returns Le motif du refus, ou `null` si le plan est acceptable.
 */
export function checkOfflinePaymentPlan(input: {
  readonly entries: readonly {
    readonly method: PosPlanMethod;
    readonly amountCents: number;
    readonly reference: string | null;
  }[];
  readonly credit: { readonly customerId: string } | null;
  /** Nombre d'articles du panier (`RG-011`). */
  readonly lineCount: number;
  /** Total du ticket, en centimes (`RG-011`). */
  readonly totalCents: number;
}): OfflineSaleRefusal | null {
  /*
   * Le panier est **vide** : c'est le premier refus du serveur, et le caissier
   * doit le savoir avant toute autre consideration (`RG-011`).
   */
  if (!Number.isSafeInteger(input.lineCount) || input.lineCount <= 0) {
    return "empty-cart";
  }

  /*
   * Le **crédit** est refusé : le contrôle du plafond (`RG-015`) exige le
   * serveur, et aucune dette locale n'est gérée en `P5.1` (`D14`).
   */
  if (input.credit !== null) {
    return "credit-not-allowed-offline";
  }

  /*
   * Les **modes mobiles** sont refusés : le terminal MoMo / Orange Money est
   * un terminal réseau, il est indisponible hors ligne.
   */
  for (const entry of input.entries) {
    if (entry.method !== "CASH") {
      return "payment-not-allowed-offline";
    }
  }

  /*
   * La **complétude** du plan est vérifiée par le validateur du serveur :
   * aucune ligne de paiement, ou une somme inférieure au total, sont refusées
   * comme en ligne (`RG-011`).
   */
  const validation = validatePaymentPlan({
    entries: input.entries,
    totalCents: input.totalCents,
    lineCount: input.lineCount,
    credit: null,
  });

  if (validation.ok) {
    return null;
  }

  switch (validation.code) {
    case "empty-cart":
      return "empty-cart";
    case "no-payment":
      return "no-payment";
    case "payment-incomplete":
      return "payment-incomplete";
    default:
      return "unknown";
  }
}

/**
 * Compose le **numéro de reçu provisoire** d'une vente locale — `D13`.
 *
 * @param dayKey Jour d'affaires (`AAAA-MM-JJ`).
 * @param sequence Rang de la vente sur le poste (1-based).
 * @returns Le numéro provisoire (`REC-YYYYMMDD-OFFLINE-XXXX`).
 */
export function buildOfflineInvoiceNo(dayKey: string, sequence: number): string {
  const safeSequence =
    Number.isFinite(sequence) && sequence > 0 ? Math.trunc(sequence) : 1;

  return `REC-${dayKey.replaceAll("-", "")}-${OFFLINE_INVOICE_MARKER}-${String(safeSequence).padStart(4, "0")}`;
}

/**
 * Génère le `localId` d'une vente locale — `D10`.
 *
 * L'identifiant est un **UUID** : il est unique sur le poste, et il sert de
 * **clé d'idempotence** — une vente en attente ne peut donc être émise
 * qu'une seule fois.
 *
 * @returns Le `localId` de la vente.
 */
export function createOfflineLocalId(): string {
  return crypto.randomUUID();
}

/**
 * Compose les **lignes** d'une vente locale — `D9`, `D13`.
 *
 * @param lines Lignes du panier.
 * @returns Les lignes de la vente locale.
 */
export function buildOfflineSaleLines(
  lines: readonly CartLine[],
): OfflineLocalSaleLine[] {
  return lines.map((line) => ({
    productId: line.productId,
    name: line.name,
    quantityMilli: line.quantityMilli,
    unitPrice: centsToDecimalString(line.unitPriceCents),
    grossTotal: centsToDecimalString(lineSubtotalCents(line)),
    netTotal: centsToDecimalString(lineTotalCents(line)),
    isWholesale: line.isWholesale,
    detailPriceAuthorized: line.detailPriceAuthorization !== null,
  }));
}

/**
 * Compose une **vente locale** — `D9`.
 *
 * @param input Données de la vente.
 * @returns La vente locale.
 */
export function buildOfflineLocalSale(input: {
  readonly localId: string;
  readonly invoiceNo: string;
  readonly soldAt: string;
  readonly cashierName: string;
  readonly customerId: string | null;
  readonly lines: readonly CartLine[];
  readonly subTotalCents: number;
  readonly discountCents: number;
  readonly totalCents: number;
  readonly tenderedCents: number;
  readonly changeCents: number;
}): OfflineLocalSale {
  return {
    localId: input.localId,
    invoiceNo: input.invoiceNo,
    soldAt: input.soldAt,
    cashierName: input.cashierName,
    customerId: input.customerId,
    lines: buildOfflineSaleLines(input.lines),
    subTotal: centsToDecimalString(input.subTotalCents),
    discountAmount: centsToDecimalString(input.discountCents),
    totalAmount: centsToDecimalString(input.totalCents),
    amountTendered: centsToDecimalString(input.tenderedCents),
    changeGiven: centsToDecimalString(input.changeCents),
  };
}

/**
 * Compose la **ligne de vente en attente** — `D9`, `D10`.
 *
 * @param input Données de la vente en attente.
 * @returns La ligne de la table `pendingSales`.
 */
export function buildOfflinePendingSale(input: {
  readonly localId: string;
  readonly payload: OfflinePendingSaleRow["payload"];
  readonly soldAt: string;
  readonly cashierName: string;
  readonly totalCents: number;
}): OfflinePendingSaleRow {
  return {
    id: input.localId,
    payload: input.payload,
    createdAt: input.soldAt,
    status: "pending",
    cashierName: input.cashierName,
    total: centsToDecimalString(input.totalCents),
  };
}
