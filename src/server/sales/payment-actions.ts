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
 * `FCT-403`, `FCT-404`, `FCT-405`, `RG-011`, `RG-012`, `RG-015`, `RG-016`,
 * `RG-019`, `NFR-03`, `A1`, `A9`.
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
 * - l'opération est **en lecture seule** (`A9`) : aucune vente, aucun
 *   paiement, aucun mouvement de stock, aucune dette, aucune trace d'audit.
 *
 * ## Pourquoi cette action existe déjà en `P3.6`
 *
 * La vente elle-même est écrite par `P3.8`, dans **une seule** transaction
 * vente + stock + paiement (`RG-001`). Le plan de paiement doit cependant
 * être **validé côté serveur avant** d'être transmis : le serveur recalcule
 * le total du ticket sur le catalogue courant (`AD-17.2`), vérifie la
 * complétude du paiement (`RG-011`), calcule la monnaie à rendre (`RG-012`),
 * répartit les flottants (`RG-025`) et — depuis `P3.7` — **re-resout le
 * client crédité** pour contrôler son plafond (`RG-015`) et l'échéance de la
 * vente (`RG-016`).
 */

/**
 * Valide un **plan de paiement** — `RG-011`, `RG-012`, `RG-015`, `RG-016`,
 * `FCT-402`, `FCT-403`, `FCT-404`, `FCT-405`.
 *
 * @param input Lignes du panier, remise globale du ticket, plan de paiement
 *              et bloc de crédit.
 * @returns Le plan validé (avec la monnaie, les flottants et le crédit), ou
 *          le code de refus.
 */
export async function validatePosPaymentPlanAction(input: {
  readonly lines: readonly PaymentPlanLineInput[];
  readonly ticketDiscountCents?: number;
  readonly entries: readonly PaymentEntryInput[];
  readonly credit?: {
    readonly customerId: string | null;
    readonly dueDate: string | null;
  } | null;
  /** Client associé à la vente (`null` si aucun) — `FCT-310`. */
  readonly customerId?: string | null;
  /**
   * Points de fidélité à **convertir** en remise (`FCT-702`, `D6`).
   *
   * Le serveur **recalcule** la remise : aucun montant n'est accepté de
   * l'interface.
   */
  readonly loyaltyPointsToRedeem?: number | null;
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
