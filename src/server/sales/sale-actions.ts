"use server";

import type { PaymentEntryInput } from "@/lib/pos-payment";
import type { SaleLineInput, ValidatedSaleData } from "@/lib/pos-sale";
import type { TicketManagerAuthorization } from "@/lib/pos-ticket";
import { resolveActor } from "@/server/users/actor";

import {
  validatePosSale,
  type SaleValidationResult,
} from "./sale-service";

/**
 * Server Action de **validation d'une vente** — `FCT-406` (volet
 * validation), `FCT-310`, `RG-001`, `RG-020`, `RG-025`, `RG-026`, `SEC-01`,
 * `NFR-03`, `A1`, `A2`, `A11`.
 *
 * ## Règles
 *
 * - **toute** la communication client → serveur passe par cette Server Action
 *   (`NFR-03`) : aucun composant client n'accède à la base, aucun SQL n'est
 *   écrit à la main ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - la permission **`checkout`** est exigée : c'est la permission qui protège
 *   la route `/pos` (§16.11), appliquée ici **en défense de profondeur** ;
 * - le client ne transmet **jamais** de montant : le serveur relit le
 *   catalogue, recalcule les totaux et valide le plan de paiement **contre
 *   le total qu'il a lui-même calculé** (`A2`) ;
 * - la vente, le stock, les paiements, la dette, la fidélité, les flottants et
 *   la trace d'audit sont écrits dans **une seule** transaction (`RG-001`).
 */

/**
 * Valide une vente — la transaction unique de `P3.8a` (`RG-001`).
 *
 * @param input Lignes du panier, remise globale du ticket, plan de paiement,
 *              bloc de crédit, client optionnel et ticket repris.
 * @returns La vente validée, ou le code de refus.
 */
export async function validatePosSaleAction(input: {
  /** Shift courant (`RG-020`). */
  readonly shiftId: string;
  /**
   * Ticket **repris** dont le panier est issu (`null` si le panier a été
   * composé normalement) — `CDC v2.11`.
   */
  readonly sourceTicketId: string | null;
  /** Client associé à la vente (`null` si aucun) — `FCT-310`. */
  readonly customerId: string | null;
  /** Lignes du panier (données seules : le serveur retarifie). */
  readonly lines: readonly SaleLineInput[];
  /** Remise **globale** du ticket, en centimes entiers — `FCT-308`. */
  readonly ticketDiscountCents?: number;
  /** Lignes de paiement composées par le caissier. */
  readonly entries: readonly PaymentEntryInput[];
  /** Bloc de **crédit** du plan — `FCT-404`, `RG-016`. */
  readonly credit?: {
    /** Client crédité (`Customer.id`). */
    readonly customerId: string | null;
    /** Date d'échéance (`AAAA-MM-JJ`). */
    readonly dueDate: string | null;
  } | null;
  /**
   * Autorisations du **PIN Manager** présentées pour les remises au-delà du
   * seuil de `RG-009` — `A1`.
   */
  readonly managerAuthorizations?: readonly TicketManagerAuthorization[];
  /**
   * Nombre de points de fidélité que le caissier souhaite **convertir** en
   * remise — `FCT-702`, `D2`.
   *
   * Ce n'est **pas** un montant : le serveur **recalcule** la remise dans la
   * transaction, à partir du catalogue, du solde du client et de la valeur du
   * point en vigueur.
   */
  readonly loyaltyPointsToRedeem?: number | null;
  /**
   * Identifiant **local** de la vente hors-ligne — `FCT-903`, `D2`.
   *
   * C'est la **clé d'idempotence** de la synchronisation : le serveur écrit
   * cette valeur sur la vente (`Sale.offlineLocalId`) et **reconnaît** une
   * vente déjà synchronisée au lieu d'en créer une seconde.
   *
   * Son absence signifie que la vente est **en ligne** : le comportement est
   * alors **strictement** celui d'aujourd'hui (`D16`).
   */
  readonly offlineLocalId?: string | null;
  /**
   * **Instant de la vente hors-ligne** (ISO 8601) — `FCT-903`, `D3`.
   *
   * C'est l'instant **du fait** : il est écrit dans `Sale.soldAt`. L'horodatage
   * **serveur** de l'enregistrement reste dans `Sale.createdAt` : les deux
   * faits sont distincts et **tous deux** conservés.
   */
  readonly soldAt?: string | null;
}): Promise<SaleValidationResult<ValidatedSaleData>> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", data: null };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden", data: null };
  }

  return validatePosSale(
    {
      id: actor.id,
      name: actor.name,
      /*
       * Les **permissions** sont transmises au service : la conversion de
       * fidélité exige `checkout` **et** `discounts` (`D12`). Elles sont
       * relues **côté serveur** — le client ne peut pas les élargir.
       */
      capabilities: actor.capabilities,
    },
    {
      shiftId: input.shiftId,
      sourceTicketId: input.sourceTicketId,
      customerId: input.customerId,
      lines: input.lines,
      ticketDiscountCents: input.ticketDiscountCents,
      entries: input.entries,
      credit: input.credit ?? null,
      managerAuthorizations: input.managerAuthorizations ?? [],
      loyaltyPointsToRedeem: input.loyaltyPointsToRedeem ?? 0,
      /*
       * La **synchronisation hors-ligne** (`FCT-903`) : la clé d'idempotence
       * et l'instant du fait sont transmis **tels quels**. En leur absence,
       * le service suit **exactement** le chemin en ligne (`D16`).
       */
      offlineLocalId: input.offlineLocalId ?? null,
      soldAt: input.soldAt ?? null,
    },
  );
}
