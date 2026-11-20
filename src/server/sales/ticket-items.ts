import { Prisma, TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { normalizeManagerAuthorizationReason } from "@/lib/manager-authorization";
import {
  TICKET_AUDIT_ACTIONS,
  type TicketActionResult,
  type TicketErrorCode,
} from "@/lib/pos-ticket";

import {
  readManagerAuthorizationSecret,
  verifyManagerAuthorizations,
} from "./manager-authorization";
import { appendTicketAuditEntry } from "./ticket-audit";

/**
 * Service d'**annulation d'un article** d'un ticket suspendu — `RG-010`,
 * `SEC-01`, `SEC-02`, `NFR-06`, et l'arbitrage `A6` de l'architecte.
 *
 * ## Ce qui est livré ici
 *
 * L'annulation d'un article **déjà saisi** — c'est-à-dire d'une ligne d'un
 * **ticket suspendu** (`Sale.status = OPEN`) :
 *
 * 1. la validation du **PIN Manager** est **obligatoire** (`SEC-02`) ;
 * 2. le **motif** est **obligatoire** (`NFR-06`) ;
 * 3. l'entrée de journal `TICKET_ITEM_CANCELLED` est écrite **dans la même
 *    transaction** que l'écriture métier (`SEC-01`) ;
 * 4. les **totaux** du ticket sont **recalculés** ;
 * 5. l'opération est **atomique** : tout ou rien.
 *
 * ## Ce qui n'est **pas** livré ici — et pourquoi (`A6`)
 *
 * L'annulation d'une **vente encaissée** (`Sale.status = PAID`) n'est **pas**
 * simulée : elle relève d'un **remboursement** (`FCT-408`, `P3.8`), qui
 * suppose une **restauration de stock** et donc un **nouveau type de
 * mouvement** que le schéma du §12 ne prévoit pas encore. Le service
 * **refuse donc explicitement** ce cas, avec un message qui renvoie à
 * l'encaissement : aucune fausse promesse n'est faite au caissier.
 *
 * ## Le panier **ouvert** n'est pas concerné (`AD-03`)
 *
 * La suppression d'une ligne du panier **non persisté** reste **sans PIN** :
 * rien n'est écrit, aucun stock n'est décrémenté, aucune vente n'existe.
 * Ce service ne s'applique qu'aux lignes **persistées**.
 */

/** Auteur d'une opération du module tickets. */
export interface TicketItemActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/** Entrée d'une annulation d'article. */
export interface CancelTicketItemInput {
  /** Identifiant du ticket suspendu (`OPEN`). */
  readonly saleId: string;
  /** Identifiant du produit à annuler. */
  readonly productId: string;
  /** Motif de l'annulation — **obligatoire** (`NFR-06`). */
  readonly reason: string;
  /** Jeton d'autorisation du PIN Manager (`CANCEL_ITEM`). */
  readonly token: string;
}

/** Résultat de l'annulation d'un article. */
export interface CancelTicketItemData {
  /** Numéro du ticket touché. */
  readonly invoiceNo: string;
  /** Nom du produit annulé. */
  readonly productName: string;
  /** Nombre de lignes retirées. */
  readonly removedLines: number;
  /** Montant retiré du ticket (brut), en chaîne décimale exacte. */
  readonly removedAmount: string;
  /** Nouveau sous-total du ticket. */
  readonly subTotal: string;
  /** Nouvelle remise totale du ticket. */
  readonly discountAmount: string;
  /** Nouveau total du ticket. */
  readonly totalAmount: string;
}

/**
 * Erreur métier du module, porteuse d'un code applicatif.
 */
class TicketItemOperationError extends Error {
  /**
   * @param code Code applicatif renvoyé à l'interface.
   */
  constructor(readonly code: TicketErrorCode) {
    super(code);
    this.name = "TicketItemOperationError";
  }
}

/**
 * Traduit une exception technique en code applicatif.
 *
 * @param error Exception capturée.
 * @returns Le code applicatif correspondant.
 */
function mapTicketItemError(error: unknown): TicketErrorCode {
  if (error instanceof TicketItemOperationError) {
    return error.code;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2025") {
      return "ticket-not-found";
    }
  }

  return "unknown";
}

/**
 * Annule un **article** d'un ticket suspendu — `RG-010`, `SEC-01`.
 *
 * ## Les totaux sont **recalculés** (`A6`)
 *
 * Le sous-total, la remise totale et le total du ticket sont recalculés à
 * partir des **lignes restantes** : la remise **globale** du ticket est
 * conservée, mais **bornée** au nouveau total — le total ne peut jamais
 * devenir négatif.
 *
 * ## La trace est **atomique** (`SEC-01`)
 *
 * L'entrée de journal `TICKET_ITEM_CANCELLED` porte le **motif**, le produit
 * annulé, le montant retiré et le nom du responsable. Elle est écrite dans la
 * **même** transaction que la suppression de la ligne : une trace
 * impossible annule l'opération entière.
 *
 * ## Le motif est **scellé** dans l'autorisation (`E1`)
 *
 * Le motif reçu par l'annulation est comparé **exactement** au motif
 * **signé** dans le jeton du PIN Manager : s'il diffère, l'annulation est
 * **refusée** et **aucune écriture** n'est faite. La trace porte donc le
 * **motif signé** — elle prouve **ce qui a été demandé**, et non seulement
 * **qui a validé**.
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param input Article visé, motif et autorisation du PIN Manager.
 * @returns Le résultat de l'opération.
 */
export async function cancelSuspendedTicketItem(
  actor: TicketItemActor,
  input: CancelTicketItemInput,
): Promise<TicketActionResult<CancelTicketItemData>> {
  const reason = normalizeManagerAuthorizationReason(input.reason);

  if (reason.length === 0) {
    return { ok: false, code: "reason-required", data: null };
  }

  try {
    const data = await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({
        where: { id: input.saleId },
        select: {
          id: true,
          invoiceNo: true,
          ticketName: true,
          status: true,
          subTotal: true,
          discountAmount: true,
          totalAmount: true,
          shift: {
            select: { id: true, closedAt: true, registerId: true },
          },
          items: {
            select: {
              id: true,
              productId: true,
              discount: true,
              totalPrice: true,
              product: { select: { name: true } },
            },
          },
        },
      });

      if (sale === null) {
        throw new TicketItemOperationError("ticket-not-found");
      }

      /*
       * Une vente **encaissée** ne s'annule pas : elle se **rembourse**
       * (`FCT-408`, `P3.8`). Le refus est explicite et renvoie à
       * l'encaissement — aucune annulation n'est simulée (`A6`).
       */
      if (sale.status === TicketStatus.PAID) {
        throw new TicketItemOperationError(
          "sale-cancellation-requires-refund",
        );
      }

      if (sale.status !== TicketStatus.OPEN) {
        throw new TicketItemOperationError("ticket-not-found");
      }

      if (sale.shift.closedAt !== null) {
        throw new TicketItemOperationError("ticket-not-resumable");
      }

      /*
       * Le PIN Manager est **obligatoire** (`RG-010`, `SEC-02`) : le jeton
       * est vérifié **côté serveur** (signature, périmètre `CANCEL_ITEM`,
       * expiration, usage unique) et **consommé** (`A1`).
       */
      const verification = await verifyManagerAuthorizations({
        entries: [{ token: input.token, reason }],
        scope: "CANCEL_ITEM",
        consume: true,
        secret: readManagerAuthorizationSecret(),
      });

      const grant = verification.grants[0];

      if (grant === undefined) {
        throw new TicketItemOperationError("manager-authorization-invalid");
      }

      const removed = sale.items.filter(
        (item) => item.productId === input.productId,
      );

      if (removed.length === 0) {
        throw new TicketItemOperationError("ticket-item-not-found");
      }

      const removedAmount = removed.reduce(
        (total, item) => total.plus(item.totalPrice).plus(item.discount),
        new Prisma.Decimal(0),
      );

      await tx.saleItem.deleteMany({ where: { id: { in: removed.map((i) => i.id) } } });

      const remaining = sale.items.filter(
        (item) => item.productId !== input.productId,
      );

      const lineTotal = remaining.reduce(
        (total, item) => total.plus(item.totalPrice),
        new Prisma.Decimal(0),
      );
      const lineDiscount = remaining.reduce(
        (total, item) => total.plus(item.discount),
        new Prisma.Decimal(0),
      );

      /*
       * La remise **globale** du ticket est conservée : elle est la part de
       * `Sale.discountAmount` qui n'est pas portée par les lignes. Elle est
       * **bornée** au nouveau total net : le total ne peut pas devenir
       * négatif.
       */
      const allLineDiscounts = sale.items.reduce(
        (total, item) => total.plus(item.discount),
        new Prisma.Decimal(0),
      );
      const globalDiscount = sale.discountAmount.minus(allLineDiscounts);
      const ticketDiscount = globalDiscount.lessThanOrEqualTo(lineTotal)
        ? globalDiscount
        : lineTotal;

      const subTotal = lineTotal.plus(lineDiscount);
      const discountAmount = lineDiscount.plus(ticketDiscount);
      const totalAmount = lineTotal.minus(ticketDiscount);

      await tx.sale.update({
        where: { id: sale.id },
        data: {
          subTotal,
          discountAmount,
          totalAmount,
        },
      });

      const productName = removed[0]?.product.name ?? "";

      await appendTicketAuditEntry(
        tx,
        actor.id,
        TICKET_AUDIT_ACTIONS.TICKET_ITEM_CANCELLED,
        {
          ticketId: sale.id,
          invoiceNo: sale.invoiceNo,
          ticketName: sale.ticketName ?? "",
          shiftId: sale.shift.id,
          cashierName: actor.name,
          productId: input.productId,
          productName,
          removedAmount: removedAmount.toString(),
          reason: grant.reason,
          managerName: grant.managerName,
          occurredAt: new Date().toISOString(),
        },
      );

      return {
        invoiceNo: sale.invoiceNo,
        productName,
        removedLines: removed.length,
        removedAmount: removedAmount.toString(),
        subTotal: subTotal.toString(),
        discountAmount: discountAmount.toString(),
        totalAmount: totalAmount.toString(),
      };
    });

    return { ok: true, code: null, data };
  } catch (error) {
    return { ok: false, code: mapTicketItemError(error), data: null };
  }
}
