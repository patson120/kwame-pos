"use server";

import type {
  PaymentEntryInput,
  PaymentValidationResult,
} from "@/lib/pos-payment";
import { resolveActor } from "@/server/users/actor";

import {
  validatePosPaymentPlan,
  type PaymentPlanLineInput,
  type PaymentPlanOutcome,
} from "./payments";

/**
 * Server Action de **validation du plan de paiement** — `FCT-402`,
 * `FCT-403`, `RG-011`, `RG-012`, `RG-025`, `NFR-03`, `A1`, `A7`.
 *
 * ## Règles
 *
 * - **toute** la communication client → serveur passe par cette Server Action
 *   (`NFR-03`) : aucun composant client n'accède à la base, aucun SQL n'est
 *   écrit à la main ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - la permission **`checkout`** est exigée : c'est la permission qui protège
 *   la route `/pos` (§16.11), appliquée ici **en défense de profondeur** — le
 *   middleware n'est jamais contourné ;
 * - l'opération est **en lecture seule** (`A7`) : aucune vente, aucun
 *   paiement, aucun mouvement de stock, aucune dette, aucune trace d'audit.
 *
 * ## Pourquoi cette action existe déjà en `P3.6`
 *
 * La vente elle-même est écrite par `P3.8`, dans **une seule** transaction
 * vente + stock + paiement (`RG-001`). Le plan de paiement doit cependant
 * être **validé côté serveur avant** d'être transmis : le serveur recalcule le
 * total du ticket sur le catalogue courant (`AD-17.2`), vérifie la complétude
 * du paiement (`RG-011`), calcule la monnaie à rendre (`RG-012`) et répartit
 * les flottants (`RG-025`).
 */

/**
 * Valide un **plan de paiement** — `RG-011`, `RG-012`, `FCT-402`, `FCT-403`.
 *
 * @param input Lignes du panier, remise globale du ticket et plan de paiement.
 * @returns Le plan validé (avec la monnaie et les flottants), ou le code de
 *          refus.
 */
export async function validatePosPaymentPlanAction(input: {
  readonly lines: readonly PaymentPlanLineInput[];
  readonly ticketDiscountCents?: number;
  readonly entries: readonly PaymentEntryInput[];
}): Promise<PaymentValidationResult<PaymentPlanOutcome>> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden" };
  }

  return validatePosPaymentPlan(input);
}
