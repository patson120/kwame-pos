"use server";

import {
  type MergePreview,
  type ResumedTicket,
  type SuspendedTicketSummary,
  type TicketActionResult,
  type TicketErrorCode,
  type TicketLineInput,
  type TicketManagerAuthorization,
  type TicketSuspendPreview,
  type TicketSuspendResult,
} from "@/lib/pos-ticket";

import { resolveActor } from "@/server/users/actor";

import {
  deleteSuspendedTicket,
  listSuspendedTickets,
  loadResumedTicket,
  mergeSuspendedTickets,
  previewSuspendedTicketMerge,
  previewTicketSuspension,
  suspendTicket,
  traceTicketResume,
  type TicketActor,
} from "./tickets";
import {
  cancelSuspendedTicketItem,
  type CancelTicketItemData,
} from "./ticket-items";

/**
 * Server Actions des **tickets suspendus** — `FCT-307`, `RG-013`, `NFR-03`.
 *
 * ## Règles
 *
 * - **Toutes** les écritures passent par ces Server Actions (`NFR-03`) : aucun
 *   composant client n'accède à la base, aucun SQL n'est écrit à la main ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - la permission **`checkout`** est exigée : c'est la permission qui protège
 *   la route `/pos` (§16.11), appliquée ici **en défense de profondeur** — le
 *   middleware n'est jamais contourné ;
 * - chaque opération est **atomique** : tout ou rien (`AD-20`) ;
 * - aucune réponse ne contient de donnée sensible : uniquement des codes
 *   d'erreur applicatifs et des données **affichables**.
 */

/**
 * Résout l'auteur de l'action et vérifie la permission requise.
 *
 * Les **permissions** de la session sont transmises à l'auteur : c'est le
 * service qui décide, **côté serveur**, de ce qu'un caissier peut faire
 * d'un ticket qui n'est pas le sien (permission `management`).
 *
 * @returns L'auteur, ou le code d'erreur correspondant.
 */
async function resolveTicketActor(): Promise<
  | { readonly ok: true; readonly actor: TicketActor }
  | { readonly ok: false; readonly code: TicketErrorCode }
> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden" };
  }

  return {
    ok: true,
    actor: {
      id: actor.id,
      name: actor.name,
      capabilities: actor.capabilities,
    },
  };
}

/**
 * Suspendre le panier courant — `FCT-307`, `RG-013`.
 *
 * @param input Contenu du panier à suspendre.
 * @returns Le résultat de l'opération.
 */
export async function suspendPosTicketAction(input: {
  readonly shiftId: string;
  readonly ticketName: string;
  readonly customerId: string | null;
  readonly sourceSaleId: string | null;
  readonly lines: readonly TicketLineInput[];
  /**
   * Remise **globale** du ticket, en centimes entiers — `FCT-308`.
   */
  readonly ticketDiscountCents?: number;
  /**
   * Autorisations du **PIN Manager** présentées pour les remises au-delà du
   * seuil de `RG-009` — `A1`.
   */
  readonly managerAuthorizations?: readonly TicketManagerAuthorization[];
}): Promise<TicketSuspendResult> {
  const resolution = await resolveTicketActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, data: null };
  }

  return suspendTicket(resolution.actor, input);
}

/**
 * **Prévisualise** la suspension d'un ticket — correction `D1`.
 *
 * ## Ce que le caissier voit **avant** de confirmer
 *
 * Le prix qui sera **enregistré** pour chaque ligne, son badge « prix de
 * gros », le total de ligne et les totaux du ticket. Si un prix diffère du
 * prix affiché dans le panier, l'interface peut l'**afficher** avant la
 * validation.
 *
 * ## L'opération est **en lecture seule**
 *
 * Aucune écriture, aucune trace d'audit, aucun numéro de ticket consommé :
 * la prévisualisation ne **bloque jamais** la vente.
 *
 * @param input Contenu du panier à suspendre.
 * @returns L'aperçu de la suspension.
 */
export async function previewPosTicketSuspendAction(input: {
  readonly customerId: string | null;
  readonly lines: readonly TicketLineInput[];
  readonly ticketDiscountCents?: number;
  readonly managerAuthorizations?: readonly TicketManagerAuthorization[];
  /**
   * Ticket repris dont le panier est issu (`null` si aucun) — `AD-18.4`.
   *
   * Il est transmis à l'aperçu **comme** à la suspension : les deux opérations
   * lisent donc les **mêmes** dérogations figées, et l'aperçu ne peut pas
   * diverger de l'écriture (correction `D1`).
   */
  readonly sourceSaleId?: string | null;
  /**
   * Shift de l'écriture (`null` si aucune caisse n'est ouverte) — `RG-020`.
   *
   * Il borne la lecture des dérogations figées : seules celles du ticket
   * repris **et** du shift courant sont reportées.
   */
  readonly shiftId?: string | null;
}): Promise<TicketActionResult<TicketSuspendPreview>> {
  const resolution = await resolveTicketActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, data: null };
  }

  return previewTicketSuspension(input);
}

/**
 * Lister les **tickets suspendus** — `FCT-307`.
 *
 * @param shiftId Shift courant (`null` si aucune caisse n'est ouverte).
 * @returns La liste des tickets suspendus.
 */
export async function listPosTicketsAction(
  shiftId: string | null,
): Promise<TicketActionResult<readonly SuspendedTicketSummary[]>> {
  const resolution = await resolveTicketActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, data: null };
  }

  return listSuspendedTickets(shiftId);
}

/**
 * Reprendre un **ticket suspendu** — `RG-013`, `AD-21`.
 *
 * @param saleId Identifiant du ticket (`OPEN`).
 * @returns Le ticket, prêt à être restauré dans le panier.
 */
export async function resumePosTicketAction(
  saleId: string,
): Promise<TicketActionResult<ResumedTicket>> {
  const resolution = await resolveTicketActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, data: null };
  }

  const result = await loadResumedTicket(saleId);

  if (!result.ok || result.data === null) {
    return result;
  }

  await traceTicketResume(resolution.actor, result.data);

  return result;
}

/**
 * Fusionner deux **tickets suspendus** — `FCT-307`, `AD-18.5`.
 *
 * @param firstSaleId Ticket conservé.
 * @param secondSaleId Ticket fusionné puis supprimé.
 * @returns Le résultat de l'opération.
 */
export async function mergePosTicketsAction(
  firstSaleId: string,
  secondSaleId: string,
): Promise<
  TicketActionResult<{ readonly invoiceNo: string; readonly lineCount: number }>
> {
  const resolution = await resolveTicketActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, data: null };
  }

  return mergeSuspendedTickets(resolution.actor, firstSaleId, secondSaleId);
}

/**
 * Supprimer un **ticket suspendu** — `FCT-307`, `AD-18.6`.
 *
 * ## Le contrôle de **droit** est fait par le service
 *
 * Le droit de suppression suit le **shift** (correction `D3`) : un ticket du
 * **shift ouvert courant** est supprimable par tout caissier qui travaille
 * dans ce shift ; un ticket d'un shift **clôturé** exige la permission
 * **`management`**. Le contrôle est appliqué **côté serveur** : il ne peut
 * pas être contourné par le client.
 *
 * @param saleId Identifiant du ticket (`OPEN`).
 * @returns Le résultat de l'opération.
 */
export async function deletePosTicketAction(
  saleId: string,
): Promise<TicketActionResult<{ readonly invoiceNo: string }>> {
  const resolution = await resolveTicketActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, data: null };
  }

  return deleteSuspendedTicket(resolution.actor, saleId);
}

/**
 * Prévisualise une **fusion** de tickets suspendus — transparence (`P3.3`).
 *
 * L'aperçu est **calculé par le serveur**, avec **exactement** les mêmes
 * règles que la fusion réelle : il n'y a donc aucune divergence entre ce que
 * le caissier valide et ce qui est écrit.
 *
 * L'opération est **read-only** : elle n'écrit rien et ne trace rien.
 *
 * @param firstSaleId Ticket conservé.
 * @param secondSaleId Ticket fusionné puis supprimé.
 * @returns L'aperçu de la fusion.
 */
export async function previewPosTicketMergeAction(
  firstSaleId: string,
  secondSaleId: string,
): Promise<TicketActionResult<MergePreview>> {
  const resolution = await resolveTicketActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, data: null };
  }

  return previewSuspendedTicketMerge(firstSaleId, secondSaleId);
}

/**
 * Annuler un **article** d'un ticket suspendu — `RG-010`, `SEC-01`,
 * `SEC-02`, `NFR-06`.
 *
 * ## Le PIN Manager est **obligatoire**
 *
 * L'action ne peut aboutir qu'avec une **autorisation valide** du PIN
 * Manager (périmètre `CANCEL_ITEM`) : elle est vérifiée **côté serveur**
 * (signature, expiration, usage unique) et **consommée** (`A1`). Le **motif**
 * est obligatoire : il est écrit dans le journal d'audit (`NFR-06`).
 *
 * ## La vente **encaissée** est **refusée**
 *
 * L'annulation d'une vente encaissée relève d'un **remboursement**
 * (`FCT-408`, `P3.8`) : elle est refusée explicitement, avec un code qui
 * renvoie à l'encaissement. Aucune annulation n'est simulée (`A6`).
 *
 * @param input Ticket, article visé, motif et autorisation.
 * @returns Le résultat de l'opération.
 */
export async function cancelPosTicketItemAction(input: {
  readonly saleId: string;
  readonly productId: string;
  readonly reason: string;
  readonly token: string;
}): Promise<TicketActionResult<CancelTicketItemData>> {
  const resolution = await resolveTicketActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, data: null };
  }

  return cancelSuspendedTicketItem(
    { id: resolution.actor.id, name: resolution.actor.name },
    input,
  );
}
