import type { Prisma } from "@prisma/client";

import {
  SALE_AUDIT_ACTIONS,
  type SaleAuditAction,
} from "@/lib/pos-sale";

/**
 * Journal d'audit de la **vente** — `SEC-01`, `A12`.
 *
 * ## Ce qui est tracé
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `SALE_VALIDATED` | Validation d'une vente (vente, stock, paiement, dette, fidélité) |
 * | `LINE_DISCOUNT_AUTHORIZED` | Remise de ligne au-delà de 10 % (`RG-009`) |
 * | `TICKET_DISCOUNT_APPLIED` | Remise globale du ticket au-delà de 10 % (`FCT-308`) |
 * | `LINE_DETAIL_PRICE_AUTHORIZED` | Retour au prix de détail autorisé (`RG-008`) |
 * | `SALE_REFUNDED` | Remboursement total d'une vente (`FCT-408`, `P3.8c`) |
 *
 * ## Append-only — `SEC-01`
 *
 * Ce module n'expose **qu'une** opération d'écriture
 * ({@link appendSaleAuditEntry}). Il n'existe aucune fonction de mise à jour
 * ni de suppression : le journal d'audit ne peut donc pas être altéré par le
 * code applicatif.
 *
 * ## Liste blanche — aucun secret (`A12`)
 *
 * Le contenu de `details` est construit à partir d'une **liste blanche** de
 * champs non sensibles. Aucun PIN, aucun mot de passe, aucun hachage et
 * **aucune référence de transaction mobile** ne peuvent y figurer : ils ne
 * sont jamais passés à ce module. Les modes de paiement sont indiqués par
 * leur **nom** seul (`paymentMethods`), jamais par leur référence.
 */
export { SALE_AUDIT_ACTIONS };

/**
 * Détail d'une entrée du journal de la vente — **liste blanche** (`A12`).
 *
 * Les champs non renseignés sont **absents** de l'entrée : ils ne sont
 * jamais sérialisés.
 */
export interface SaleAuditDetails {
  /** Identifiant de la vente validée. */
  readonly saleId: string;
  /** Numéro de reçu (`REC-YYYYMMDD-XXXX`). */
  readonly invoiceNo: string;
  /**
   * Identifiant du shift qui porte la vente (`RG-020`).
   *
   * Il est **absent** du remboursement (`FCT-408`) : l'argent du
   * remboursement sort du shift **courant**, qui n'est pas celui de la vente
   * d'origine.
   */
  readonly shiftId?: string;
  /** Identifiant de la caisse. */
  readonly registerId?: string;
  /** Nom de la caisse. */
  readonly registerName?: string;
  /** Nom du caissier. */
  readonly cashierName?: string;
  /** Total de la vente — chaîne décimale exacte. */
  readonly total?: string;
  /**
   * Modes de paiement de la vente, **par leur nom seul** — `A5`.
   *
   * Aucune référence de transaction n'y figure : elle n'a pas sa place dans
   * une trace d'audit (`CTX-05`, `A12`).
   */
  readonly paymentMethods?: readonly string[];
  /**
   * Montant **crédité** de la vente — chaîne décimale exacte (`RG-019`).
   *
   * Il vaut `null` pour une vente sans crédit : le crédit ne rapporte aucun
   * argent à la caisse.
   */
  readonly credit?: string | null;
  /** Client associé à la vente (`null` si la vente n'a pas de client). */
  readonly customerId?: string | null;
  /** Points de fidélité gagnés par la vente (`FCT-702`). */
  readonly loyaltyPointsEarned?: number;
  /**
   * Points de fidélité **consommés** par la conversion en remise
   * (`FCT-702`, `CDC v2.21`, `D4`).
   *
   * Le champ est **absent** de la trace d'une vente sans conversion.
   */
  readonly loyaltyPointsRedeemed?: number;
  /**
   * Remise obtenue par la **conversion de fidélité** — chaîne décimale
   * exacte (`CDC v2.21`, `D4`).
   */
  readonly loyaltyConversionAmount?: string;
  /**
   * Solde de fidélité du client **après** la vente — **figé** (`CDC v2.18`).
   */
  readonly loyaltyPointsBalanceAfter?: number;
  /** Nombre de lignes de la vente. */
  readonly lineCount?: number;
  /** Produit concerné par l'action (remise de ligne, dérogation). */
  readonly productId?: string;
  /** Nom du produit concerné par l'action. */
  readonly productName?: string;
  /** Remise effective de la ligne — chaîne décimale exacte. */
  readonly discountAmount?: string;
  /**
   * Motif **signé** de l'action sensible — obligatoire (`NFR-06`).
   *
   * C'est le motif scellé dans le jeton du PIN Manager (`E1`) : la trace
   * prouve donc **ce qui a été demandé** par le responsable.
   */
  readonly reason?: string;
  /** Nom du **responsable** qui a validé le geste. */
  readonly managerName?: string;
  /** Quantité de la ligne — chaîne décimale exacte. */
  readonly quantity?: string;
  /** Prix unitaire appliqué à la ligne — chaîne décimale exacte. */
  readonly unitPrice?: string;
  /** Prix de gros de référence — chaîne décimale exacte. */
  readonly wholesalePrice?: string;
  /**
   * `true` si la ligne est **figée comme dérogée** (`RG-008`).
   *
   * La trace consigne ainsi le **fait** écrit en base
   * (`SaleItem.detailPriceAuthorized`).
   */
  readonly detailPriceAuthorized?: boolean;
  /**
   * Total de la vente — chaîne décimale exacte.
   *
   * Dans le **remboursement** (`FCT-408`), le champ porte le total
   * **remboursé**.
   */
  readonly totalAmount?: string;
  /** Part **espèces** remboursée — chaîne décimale exacte (`FCT-408`). */
  readonly cashAmount?: string;
  /** Part **MTN MoMo** remboursée — chaîne décimale exacte (`FCT-408`). */
  readonly momoAmount?: string;
  /** Part **Orange Money** remboursée — chaîne décimale exacte (`FCT-408`). */
  readonly orangeAmount?: string;
  /** Part **crédit** soldée — chaîne décimale exacte (`FCT-408`). */
  readonly creditAmount?: string;
  /**
   * Points de fidélité **restitués** par le remboursement (`FCT-408`).
   */
  readonly loyaltyPointsRestored?: number;
  /**
   * Points de fidélité **consommés** et **restitués** par le remboursement
   * (`FCT-408`, `CDC v2.21`).
   *
   * Le champ est **absent** de la trace d'un remboursement sans conversion.
   */
  readonly loyaltyPointsRedeemedRestored?: number;
  /**
   * Quantité de stock **réintégrée** par le remboursement — chaîne
   * décimale exacte (`FCT-408`).
   */
  readonly stockRestored?: string;
  /**
   * Identifiant de l'**auteur** du geste (`FCT-408`).
   *
   * Le journal d'audit porte déjà `userId` : ce champ rend la trace
   * **autonome**, lisible sans jointure.
   */
  readonly authorId?: string;
  /** Horodatage ISO 8601 de l'opération. */
  readonly occurredAt?: string;
}

/**
 * Charge utile sérialisée d'une entrée de journal de la vente.
 *
 * Seuls des **types simples** y sont admis : une référence de transaction,
 * un PIN ou un hachage ne peuvent pas y trouver de place.
 */
type SaleAuditPayload = Record<
  string,
  string | number | boolean | readonly string[] | null
>;

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une entrée de vente.
 *
 * @param details Détail de l'action (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildSaleAuditDetails(details: SaleAuditDetails): string {
  const payload: SaleAuditPayload = {
    saleId: details.saleId,
    invoiceNo: details.invoiceNo,
  };

  if (details.shiftId !== undefined) {
    payload["shiftId"] = details.shiftId;
  }

  if (details.registerId !== undefined) {
    payload["registerId"] = details.registerId;
  }

  if (details.registerName !== undefined) {
    payload["registerName"] = details.registerName;
  }

  if (details.cashierName !== undefined) {
    payload["cashierName"] = details.cashierName;
  }

  if (details.total !== undefined) {
    payload["total"] = details.total;
  }

  if (details.paymentMethods !== undefined) {
    payload["paymentMethods"] = [...details.paymentMethods];
  }

  if (details.credit !== undefined) {
    payload["credit"] = details.credit;
  }

  if (details.customerId !== undefined) {
    payload["customerId"] = details.customerId;
  }

  if (details.loyaltyPointsEarned !== undefined) {
    payload["loyaltyPointsEarned"] = details.loyaltyPointsEarned;
  }

  if (details.loyaltyPointsRedeemed !== undefined) {
    payload["loyaltyPointsRedeemed"] = details.loyaltyPointsRedeemed;
  }

  if (details.loyaltyConversionAmount !== undefined) {
    payload["loyaltyConversionAmount"] = details.loyaltyConversionAmount;
  }

  if (details.loyaltyPointsBalanceAfter !== undefined) {
    payload["loyaltyPointsBalanceAfter"] = details.loyaltyPointsBalanceAfter;
  }

  if (details.lineCount !== undefined) {
    payload["lineCount"] = details.lineCount;
  }

  if (details.productId !== undefined) {
    payload["productId"] = details.productId;
  }

  if (details.productName !== undefined) {
    payload["productName"] = details.productName;
  }

  if (details.discountAmount !== undefined) {
    payload["discountAmount"] = details.discountAmount;
  }

  if (details.reason !== undefined) {
    payload["reason"] = details.reason;
  }

  if (details.managerName !== undefined) {
    payload["managerName"] = details.managerName;
  }

  if (details.quantity !== undefined) {
    payload["quantity"] = details.quantity;
  }

  if (details.unitPrice !== undefined) {
    payload["unitPrice"] = details.unitPrice;
  }

  if (details.wholesalePrice !== undefined) {
    payload["wholesalePrice"] = details.wholesalePrice;
  }

  if (details.detailPriceAuthorized !== undefined) {
    payload["detailPriceAuthorized"] = details.detailPriceAuthorized;
  }

  if (details.totalAmount !== undefined) {
    payload["totalAmount"] = details.totalAmount;
  }

  if (details.cashAmount !== undefined) {
    payload["cashAmount"] = details.cashAmount;
  }

  if (details.momoAmount !== undefined) {
    payload["momoAmount"] = details.momoAmount;
  }

  if (details.orangeAmount !== undefined) {
    payload["orangeAmount"] = details.orangeAmount;
  }

  if (details.creditAmount !== undefined) {
    payload["creditAmount"] = details.creditAmount;
  }

  if (details.loyaltyPointsRestored !== undefined) {
    payload["loyaltyPointsRestored"] = details.loyaltyPointsRestored;
  }

  if (details.loyaltyPointsRedeemedRestored !== undefined) {
    payload["loyaltyPointsRedeemedRestored"] =
      details.loyaltyPointsRedeemedRestored;
  }

  if (details.stockRestored !== undefined) {
    payload["stockRestored"] = details.stockRestored;
  }

  if (details.authorId !== undefined) {
    payload["authorId"] = details.authorId;
  }

  if (details.occurredAt !== undefined) {
    payload["occurredAt"] = details.occurredAt;
  }

  return JSON.stringify(payload);
}

/**
 * Ajoute une entrée au journal de la vente — **append-only** (`SEC-01`).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de l'action.
 * @param action Action tracée.
 * @param details Détail de l'action (liste blanche, sans secret).
 */
export async function appendSaleAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: SaleAuditAction,
  details: SaleAuditDetails,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      details: buildSaleAuditDetails(details),
    },
  });
}
