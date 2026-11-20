import type { Prisma } from "@prisma/client";

import { TICKET_AUDIT_ACTIONS, type TicketAuditAction } from "@/lib/pos-ticket";

/**
 * Journal d'audit du module **tickets suspendus** — `SEC-01`, `AD-18.6`.
 *
 * ## Ce qui est tracé
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `TICKET_SUSPEND` | Suspension d'un ticket (création d'une vente `OPEN`) |
 * | `TICKET_RESUME` | Reprise d'un ticket suspendu par le panier |
 * | `TICKET_MERGE` | Fusion de deux tickets suspendus |
 * | `TICKET_DELETE` | Suppression d'un ticket suspendu |
 * | `TICKET_DISCOUNT_APPLIED` | Remise globale du ticket au-delà de 10 % |
 * | `LINE_DISCOUNT_AUTHORIZED` | Remise de ligne au-delà de 10 % |
 * | `LINE_DETAIL_PRICE_AUTHORIZED` | Retour au prix de détail autorisé (`RG-008`) |
 * | `TICKET_ITEM_CANCELLED` | Annulation d'un article d'un ticket suspendu |
 *
 * ## Append-only — `SEC-01`
 *
 * Ce module n'expose **qu'une** opération d'écriture (`appendTicketAuditEntry`).
 * Il n'existe aucune fonction de mise à jour ni de suppression : le journal
 * d'audit ne peut donc pas être altéré par le code applicatif.
 *
 * ## Liste blanche — aucun secret
 *
 * Le contenu de `details` est construit à partir d'une **liste blanche** de
 * champs non sensibles (identité du ticket, du shift et de la caisse, nom du
 * ticket, totaux, horodatage). Aucun PIN, aucun mot de passe et aucun hachage
 * ne peuvent y figurer : ils ne sont jamais passés à ce module.
 */

/** Détail d'une entrée du journal des tickets — **liste blanche**. */
export interface TicketAuditDetails {
  /** Identifiant du ticket (vente `OPEN`). */
  readonly ticketId: string;
  /** Numéro du ticket (`SUSP-YYYYMMDD-XXXX`, `CDC v2.11`). */
  readonly invoiceNo: string;
  /** Nom du ticket. */
  readonly ticketName: string;
  /** Identifiant du shift. */
  readonly shiftId: string;
  /** Identifiant de la caisse. */
  readonly registerId?: string;
  /** Nom de la caisse. */
  readonly registerName?: string;
  /** Nom du caissier. */
  readonly cashierName?: string;
  /**
   * Nom du caissier qui **reprend** le ticket (`TICKET_RESUME`).
   *
   * La reprise est tracée : la trace nomme donc explicitement **qui**
   * reprend, et non seulement **quel** ticket est repris.
   */
  readonly resumedByName?: string;
  /**
   * Nom du caissier **d'origine**, qui avait suspendu le ticket
   * (`TICKET_RESUME`).
   */
  readonly originCashierName?: string;
  /** Nombre de lignes du ticket. */
  readonly lineCount?: number;
  /** Sous-total du ticket — chaîne décimale exacte. */
  readonly subTotal?: string;
  /** Remise totale du ticket — chaîne décimale exacte. */
  readonly discountAmount?: string;
  /** Total du ticket — chaîne décimale exacte. */
  readonly totalAmount?: string;
  /** Numéro du ticket d'origine (fusion, reprise). */
  readonly sourceInvoiceNo?: string;
  /** Numéro du ticket fusionné (fusion). */
  readonly mergedInvoiceNo?: string;
  /**
   * Motif de l'action sensible — **obligatoire** (`NFR-06`, `RG-010`).
   *
   * Le motif est saisi par le caissier dans la modale du PIN Manager : il
   * est ce qui rend la trace exploitable. C'est le motif **signé** dans
   * l'autorisation du PIN Manager (`E1`) : la trace prouve donc **ce qui a
   * été demandé** par le responsable, et non seulement **qui a validé**.
   */
  readonly reason?: string;
  /**
   * Nom du **responsable** qui a validé le geste (`RG-009`, `RG-010`).
   *
   * Son identifiant n'est pas journalisé ici : c'est le **responsable**
   * lui-même qui est inscrit dans la charge utile signée du jeton, et c'est
   * le caissier qui est l'auteur (`userId`) de l'entrée de journal.
   */
  readonly managerName?: string;
  /** Produit concerné par l'action (annulation d'un article). */
  readonly productId?: string;
  /** Nom du produit concerné par l'action. */
  readonly productName?: string;
  /**
   * Montant **retiré** du ticket par l'annulation d'un article — en chaîne
   * décimale exacte.
   */
  readonly removedAmount?: string;
  /**
   * Quantité de la ligne — chaîne décimale exacte (`RG-008`).
   *
   * Elle est écrite pour le retour au prix de détail autorisé : la trace
   * prouve la **quantité** pour laquelle le responsable a validé la
   * dérogation.
   */
  readonly quantity?: string;
  /**
   * Prix unitaire **appliqué** à la ligne — chaîne décimale exacte
   * (`RG-008`).
   */
  readonly unitPrice?: string;
  /**
   * Prix de gros **de référence** — chaîne décimale exacte (`RG-008`).
   *
   * Il documente le prix que la dérogation a **remplacé** : la trace montre
   * donc l'écart réel entre le prix de gros et le prix de détail appliqué.
   */
  readonly wholesalePrice?: string;
  /**
   * `true` si la ligne est **figée comme dérogée** (`CDC v2.13`).
   *
   * La trace consigne ainsi le **fait** écrit en base
   * (`SaleItem.detailPriceAuthorized`) : la dérogation est donc **auditable**
   * et **reconstituable**, même après la reprise du ticket.
   */
  readonly detailPriceAuthorized?: boolean;
  /** Horodatage ISO 8601 de l'opération. */
  readonly occurredAt?: string;
}

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une entrée de ticket.
 *
 * @param details Détail de l'action (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildTicketAuditDetails(details: TicketAuditDetails): string {
  const payload: Record<string, string> = {
    ticketId: details.ticketId,
    invoiceNo: details.invoiceNo,
    ticketName: details.ticketName,
    shiftId: details.shiftId,
  };

  if (details.registerId !== undefined) {
    payload["registerId"] = details.registerId;
  }

  if (details.registerName !== undefined) {
    payload["registerName"] = details.registerName;
  }

  if (details.cashierName !== undefined) {
    payload["cashierName"] = details.cashierName;
  }

  if (details.resumedByName !== undefined) {
    payload["resumedByName"] = details.resumedByName;
  }

  if (details.originCashierName !== undefined) {
    payload["originCashierName"] = details.originCashierName;
  }

  if (details.lineCount !== undefined) {
    payload["lineCount"] = String(details.lineCount);
  }

  if (details.subTotal !== undefined) {
    payload["subTotal"] = details.subTotal;
  }

  if (details.discountAmount !== undefined) {
    payload["discountAmount"] = details.discountAmount;
  }

  if (details.totalAmount !== undefined) {
    payload["totalAmount"] = details.totalAmount;
  }

  if (details.sourceInvoiceNo !== undefined) {
    payload["sourceInvoiceNo"] = details.sourceInvoiceNo;
  }

  if (details.mergedInvoiceNo !== undefined) {
    payload["mergedInvoiceNo"] = details.mergedInvoiceNo;
  }

  if (details.reason !== undefined) {
    payload["reason"] = details.reason;
  }

  if (details.managerName !== undefined) {
    payload["managerName"] = details.managerName;
  }

  if (details.productId !== undefined) {
    payload["productId"] = details.productId;
  }

  if (details.productName !== undefined) {
    payload["productName"] = details.productName;
  }

  if (details.removedAmount !== undefined) {
    payload["removedAmount"] = details.removedAmount;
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
    payload["detailPriceAuthorized"] = String(details.detailPriceAuthorized);
  }

  if (details.occurredAt !== undefined) {
    payload["occurredAt"] = details.occurredAt;
  }

  return JSON.stringify(payload);
}

/**
 * Ajoute une entrée au journal des tickets — **append-only** (`SEC-01`).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de l'action.
 * @param action Action tracée.
 * @param details Détail de l'action (liste blanche, sans secret).
 */
export async function appendTicketAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: TicketAuditAction,
  details: TicketAuditDetails,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      details: buildTicketAuditDetails(details),
    },
  });
}

export { TICKET_AUDIT_ACTIONS };
