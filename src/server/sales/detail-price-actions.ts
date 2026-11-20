"use server";

import type { TicketActionResult } from "@/lib/pos-ticket";
import { resolveActor } from "@/server/users/actor";

import {
  authorizeLineDetailPrice,
  type PosLineDetailPriceData,
} from "./detail-price";

/**
 * Server Action du **retour au prix de détail autorisé** — `RG-008`
 * (dernière clause), `SEC-02`.
 *
 * ## Règles
 *
 * - le geste **exige** une autorisation du PIN Manager (portée
 *   `DETAIL_PRICE`) : sans jeton, l'action est **refusée**
 *   (`detail-price-requires-pin`) ;
 * - l'autorisation est **liée à la ligne** visée : un jeton rejoué, d'une
 *   autre portée, expiré ou lié à une autre ligne est **refusé** ;
 * - l'action est **en lecture seule** : elle n'écrit **rien** — ni vente, ni
 *   mouvement de stock, ni trace. La trace est écrite à la **suspension**,
 *   dans la transaction qui écrit la vente (`SEC-01`) ;
 * - la permission **`checkout`** est exigée : c'est celle qui protège la
 *   route `/pos` (§16.11), appliquée ici **en défense de profondeur**.
 */

/**
 * Autorise le retour au prix de détail d'une ligne.
 *
 * @param input Ligne visée, jeton signé et motif signé.
 * @returns Le prix de détail à appliquer, ou le code du refus.
 */
export async function authorizePosLineDetailPriceAction(input: {
  readonly productId: string;
  readonly quantityMilli: number;
  readonly reason: string;
  readonly token: string | null;
}): Promise<TicketActionResult<PosLineDetailPriceData>> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", data: null };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden", data: null };
  }

  return authorizeLineDetailPrice(input);
}
