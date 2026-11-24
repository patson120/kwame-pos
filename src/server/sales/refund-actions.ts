"use server";

import type { RefundErrorCode, RefundSummary } from "@/lib/pos-refund";
import { resolveActor } from "@/server/users/actor";

import { refundSale } from "./refund-service";

/**
 * Server Action du **remboursement** — `FCT-408`, `SEC-02`, `NFR-03`.
 *
 * ## Règles
 *
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - l'écriture exige la permission **`checkout`** — la même que celle qui
 *   protège la route `/pos/refunds` (§16.11) — appliquée ici **en défense de
 *   profondeur** ;
 * - le **PIN Manager** est vérifié **côté serveur** : l'action ne reçoit
 *   qu'un **jeton**, jamais un drapeau d'autorisation ;
 * - l'opération est **atomique** : tout ou rien (`RG-001`) ;
 * - aucune réponse ne contient de donnée sensible : ni PIN, ni hachage, ni
 *   référence de transaction mobile.
 */

/**
 * Résultat du remboursement — chargé au client.
 */
export interface RefundActionResult {
  /** `true` si le remboursement a réussi. */
  readonly ok: boolean;
  /** Code d'erreur applicatif (`null` en cas de succès). */
  readonly code: RefundErrorCode | null;
  /** Récapitulatif du remboursement (`null` en cas d'échec). */
  readonly data: RefundSummary | null;
}

/**
 * Rembourse **totalement** une vente — `FCT-408`.
 *
 * @param input Vente visée, motif, jeton du PIN Manager et péremptions des
 *              lots de restitution.
 * @returns Le récapitulatif du remboursement, ou le code de refus.
 */
export async function refundSaleAction(input: {
  readonly saleId: string;
  readonly reason: string;
  readonly token: string;
  readonly restockExpirations: readonly {
    readonly productId: string;
    readonly expirationDate: string;
  }[];
}): Promise<RefundActionResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", data: null };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden", data: null };
  }

  const result = await refundSale(
    { id: actor.id, name: actor.name },
    {
      saleId: input.saleId,
      reason: input.reason,
      token: input.token,
      restockExpirations: input.restockExpirations,
    },
  );

  if (!result.ok) {
    return { ok: false, code: result.code, data: null };
  }

  return { ok: true, code: null, data: result.data };
}
