"use client";

import type {
  OfflineSyncAdapter,
  OfflineSyncPushOutcome,
} from "@/lib/offline/offline-sync-service";
import type { OfflinePendingSaleRow } from "@/lib/offline/offline-types";
import { validatePosSaleAction } from "@/server/sales/sale-actions";

/**
 * Adaptateur de **poussée** côté poste — `FCT-903`, `D1`, `D2`, `D3`, `D6`.
 *
 * ## Le poste appelle **l'action de vente existante** (`D1`)
 *
 * Il n'existe **aucun** nouveau chemin de vente : la synchronisation appelle
 * `validatePosSaleAction`, celle du terminal, avec la requête **telle
 * qu'elle** a été composée hors-ligne. Le serveur reste le seul maître, et
 * la vente, le stock, les paiements et la trace d'audit sont écrits dans
 * **une seule** transaction (`RG-001`).
 *
 * ## La clé d'idempotence et l'instant du fait sont transmis (`D2`, `D3`)
 *
 * - `offlineLocalId` : le `localId` de la vente locale ;
 * - `soldAt` : l'instant de la vente **hors-ligne** (le `createdAt` local).
 *
 * ## Un échec **technique** n'est **jamais** un refus (`D6`)
 *
 * Une coupure réseau laisse la vente **rejouable** : elle n'est jamais
 * marquée comme refusée par le serveur.
 */

/**
 * Codes de refus **rejouables** — `D6`, `D9`.
 *
 * - `shift-closed` : la vente est **hors** de la fenêtre du shift ; elle
 *   reste donc en attente, avec sa raison affichée (`D9`) ;
 * - `sale-conflict` : conflit de concurrence ; la vente est rejouée.
 */
const RETRYABLE_REFUSALS: readonly string[] = ["shift-closed", "sale-conflict"];

/**
 * Pousse une vente **hors-ligne** vers le serveur — `FCT-903`, `D1`.
 *
 * @param row Vente locale à pousser.
 * @returns Le résultat de la poussée.
 */
export async function pushOfflineSaleToServer(
  row: OfflinePendingSaleRow,
): Promise<OfflineSyncPushOutcome> {
  const result = await validatePosSaleAction({
    shiftId: row.payload.shiftId,
    sourceTicketId: row.payload.sourceTicketId,
    customerId: row.payload.customerId,
    lines: row.payload.lines,
    ticketDiscountCents: row.payload.ticketDiscountCents,
    entries: row.payload.entries,
    credit: row.payload.credit,
    managerAuthorizations: row.payload.managerAuthorizations,
    loyaltyPointsToRedeem: row.payload.loyaltyPointsToRedeem,
    /*
     * La **clé d'idempotence** (`D2`) et l'**instant du fait** (`D3`) : les
     * deux faits sont conservés — la vente serveur porte son instant de
     * vente, et son horodatage de synchronisation.
     */
    offlineLocalId: row.id,
    soldAt: row.createdAt,
  });

  if (!result.ok) {
    const retryable = RETRYABLE_REFUSALS.includes(result.code);

    return {
      status: retryable ? "retry" : "conflict",
      saleId: null,
      invoiceNo: null,
      recordedAmount: null,
      refusedLines: [],
      stockLevels: [],
      reason: result.sync?.refusal ?? result.code,
    };
  }

  const sync = result.sync;

  const hasRefusedLines = (sync?.refusedLines.length ?? 0) > 0;

  return {
    status:
      sync?.status === "already-synced"
        ? "already-synced"
        : sync?.status === "partial" || hasRefusedLines
          ? "partial"
          : "synced",
    saleId: result.data.saleId,
    invoiceNo: result.data.invoiceNo,
    recordedAmount: result.data.totalAmount,
    refusedLines: (sync?.refusedLines ?? []).map((line) => ({
      productId: line.productId,
      productName: line.productName,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      totalAmount: line.totalAmount,
    })),
    stockLevels: (sync?.stockLevels ?? []).map((level) => ({
      productId: level.productId,
      currentStock: level.currentStock,
    })),
    reason: null,
  };
}

/**
 * Adaptateur de **poussée** du poste — `FCT-903`.
 */
export const offlineSyncAdapter: OfflineSyncAdapter = {
  push: pushOfflineSaleToServer,
};
