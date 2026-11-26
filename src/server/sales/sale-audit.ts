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
 * | `OFFLINE_SALE_PARTIAL` | Vente hors-ligne enregistrée **partiellement** (`FCT-903`) |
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
 * Actions de journalisation de la **synchronisation hors ligne** —
 * `FCT-903`, `D5`, `SEC-01`.
 *
 * ## Pourquoi ces actions sont **à part**
 *
 * Le vocabulaire de la vente (`SALE_AUDIT_ACTIONS`) est celui du module
 * `src/lib/pos-sale.ts`, dépôt du sous-lot `P3.8` : il n'est donc **pas**
 * modifié ici. La synchronisation hors ligne porte **son propre** vocabulaire,
 * ce qui évite d'élargir un contrat figé pour un geste qui lui est étranger.
 *
 * ## La convention du vocabulaire est **inchangée** (`CDC v2.12`)
 *
 * Le journal d'audit porte un vocabulaire ouvert, convention
 * `<DOMAINE>_<ACTION>` : `OFFLINE_SALE_PARTIAL` s'y conforme.
 */
export const OFFLINE_SALE_AUDIT_ACTIONS = {
  /**
   * Vente hors-ligne enregistrée **partiellement** — `FCT-903`, `D5`.
   *
   * Une ligne a été **refusée** (conflit de stock) : la vente est enregistrée
   * sans elle, avec le total **réellement** enregistré. L'**écart** entre le
   * montant encaissé hors-ligne et le montant enregistré est porté par le
   * détail : il ne doit **jamais** être absorbé en silence.
   */
  PARTIAL: "OFFLINE_SALE_PARTIAL",
} as const;

/**
 * Action de journalisation de la **synchronisation hors ligne**.
 */
export type OfflineSaleAuditAction =
  (typeof OFFLINE_SALE_AUDIT_ACTIONS)[keyof typeof OFFLINE_SALE_AUDIT_ACTIONS];

/**
 * Ligne **refusée** lors de la synchronisation d'une vente hors ligne —
 * `FCT-903`, `D4`, `D5`.
 *
 * Le motif est toujours `stock-conflict` : le stock du produit a été modifié
 * **après** l'instant de la vente hors-ligne, et le **fait le plus récent**
 * l'emporte (`RG-003`).
 */
export interface SaleAuditRefusedLine {
  /** Identifiant du produit refusé. */
  readonly productId: string;
  /** Nom du produit refusé (`I18N-04`). */
  readonly productName: string;
  /** Quantité refusée — chaîne décimale exacte. */
  readonly quantity: string;
  /** Prix unitaire appliqué — chaîne décimale exacte. */
  readonly unitPrice: string;
  /** Total de la ligne refusée — chaîne décimale exacte. */
  readonly totalAmount: string;
  /** Motif du refus. */
  readonly reason: "stock-conflict";
}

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
  /**
   * Identifiant **local** de la vente hors-ligne — `FCT-903`, `D2`.
   *
   * Il est la clé d'idempotence de la synchronisation : la trace relie donc
   * la vente serveur à la vente du poste, sans jointure.
   */
  readonly localId?: string;
  /**
   * Montant **encaissé hors-ligne** — chaîne décimale exacte (`FCT-903`,
   * `D5`).
   *
   * Il est valorisé aux **prix du serveur** : le poste hors-ligne n'est pas
   * maître des prix (`D10`), et l'écart annoncé au caissier doit donc
   * reposer sur la même base que la vente enregistrée.
   */
  readonly tenderedAmount?: string;
  /**
   * Montant **réellement enregistré** — chaîne décimale exacte (`FCT-903`,
   * `D5`).
   */
  readonly recordedAmount?: string;
  /**
   * **Écart** entre le montant encaissé hors-ligne et le montant enregistré —
   * chaîne décimale exacte (`FCT-903`, `D5`).
   *
   * Il est **explicite** : un conflit de stock ne doit jamais être absorbé en
   * silence.
   */
  readonly differenceAmount?: string;
  /**
   * Lignes **refusées** de la vente hors-ligne (`FCT-903`, `D4`, `D5`).
   */
  readonly refusedLines?: readonly SaleAuditRefusedLine[];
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
  | string
  | number
  | boolean
  | readonly string[]
  | readonly SaleAuditRefusedLine[]
  | null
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

  if (details.localId !== undefined) {
    payload["localId"] = details.localId;
  }

  if (details.tenderedAmount !== undefined) {
    payload["tenderedAmount"] = details.tenderedAmount;
  }

  if (details.recordedAmount !== undefined) {
    payload["recordedAmount"] = details.recordedAmount;
  }

  if (details.differenceAmount !== undefined) {
    payload["differenceAmount"] = details.differenceAmount;
  }

  if (details.refusedLines !== undefined) {
    payload["refusedLines"] = [...details.refusedLines];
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
  action: SaleAuditAction | OfflineSaleAuditAction,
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
