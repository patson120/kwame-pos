"use server";

import type { CustomerActionResult } from "@/lib/customers-messages";
import type { DebtRefundActionResult } from "@/lib/customers-debt-refund";

import { resolveCustomerActor } from "./actor";
import { readDebtRefundReceipt } from "./debt-refund-receipt";
import { recordDebtPayment } from "./debt-refund-service";
import { readCustomerForm, readDebtRefundForm, readTargetId } from "./form";
import { createCustomer, deleteCustomer, updateCustomer } from "./service";

/**
 * Server Actions du **carnet clients** — `FCT-701`, `FCT-702`, `FCT-703`,
 * `NFR-03`, `SEC-01`, décisions `D9` et `D10` de l'architecte (sous-lot
 * `P4.1`).
 *
 * ## Règles
 *
 * - **toutes** les écritures passent par ces Server Actions (`NFR-03`) :
 *   aucun composant client n'accède à la base ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - les permissions sont **revérifiées côté serveur** (`debts` **et**
 *   `management` pour les écritures) : l'interface ne fait que refléter
 *   ces règles, elle ne les applique pas ;
 * - aucune réponse ne contient de donnée sensible : uniquement un **code
 *   d'erreur** applicatif, traduit par l'interface (`I18N-03`).
 *
 * ## Aucune action pour la **relance WhatsApp** (`C1`)
 *
 * La relance est une **lecture** : elle est composée **au rendu** de
 * l'écran `/customers`, côté serveur (`src/server/customers/whatsapp-reminder.ts`).
 * Une Server Action serait un **aller-retour inutile** et du **code mort**
 * (`NFR-05`) : il n'y en a donc pas.
 */

/**
 * Crée un client — `FCT-701`.
 *
 * @param formData Données du formulaire de création.
 * @returns Le résultat de l'opération.
 */
export async function createCustomerAction(
  formData: FormData,
): Promise<CustomerActionResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", targetId: null };
  }

  return createCustomer(actor, readCustomerForm(formData));
}

/**
 * Modifie un client — `FCT-701`.
 *
 * @param formData Données du formulaire de modification (`targetId` inclus).
 * @returns Le résultat de l'opération.
 */
export async function updateCustomerAction(
  formData: FormData,
): Promise<CustomerActionResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", targetId: null };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found", targetId: null };
  }

  return updateCustomer(actor, targetId, readCustomerForm(formData));
}

/**
 * Supprime un client — `FCT-701`, `D2`.
 *
 * La suppression est **refusée** si le client porte un historique (ventes ou
 * dettes) : le refus est **tracé** avec son motif (`D10`).
 *
 * @param formData Données du formulaire (`targetId`).
 * @returns Le résultat de l'opération.
 */
export async function deleteCustomerAction(
  formData: FormData,
): Promise<CustomerActionResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", targetId: null };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found", targetId: null };
  }

  return deleteCustomer(actor, targetId);
}

/**
 * Encaisse un **remboursement partiel** d'une dette client — `FCT-704`,
 * `RG-017`, `CTX-04`, `SEC-01`.
 *
 * ## Ce que fait l'action
 *
 * 1. l'auteur est résolu **depuis la session** — il ne peut pas être choisi
 *    par l'appelant (`NFR-03`) ;
 * 2. le service **relit** la dette en base, **borne** le montant, **déduit**
 *    le statut et écrit **une seule** transaction (`D2`, `D8`) ;
 * 3. le **reçu** est **relu en base** après l'écriture : il porte le solde
 *    restant dû **figé** (`D13`, CDC v2.22). Le composant client ne fait
 *    qu'afficher ce texte et l'imprimer — l'impression est **non
 *    bloquante** (`FCT-406`).
 *
 * @param formData Données du formulaire de remboursement.
 * @returns Le résultat de l'opération.
 */
export async function recordDebtPaymentAction(
  formData: FormData,
): Promise<DebtRefundActionResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return {
      ok: false,
      code: "unauthenticated",
      paymentId: null,
      receipt: null,
    };
  }

  const result = await recordDebtPayment(actor, readDebtRefundForm(formData));

  if (!result.ok || result.paymentId === null) {
    return {
      ok: false,
      code: result.code,
      paymentId: null,
      receipt: null,
    };
  }

  const receipt = await readDebtRefundReceipt(result.paymentId);

  if (receipt === null) {
    return {
      ok: false,
      code: "unknown",
      paymentId: result.paymentId,
      receipt: null,
    };
  }

  return {
    ok: true,
    code: null,
    paymentId: result.paymentId,
    receipt,
  };
}
