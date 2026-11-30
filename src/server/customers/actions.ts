"use server";

import type { CustomerActionResult } from "@/lib/customers-messages";

import { resolveCustomerActor } from "./actor";
import { readCustomerForm, readTargetId } from "./form";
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
 *
 * ## L'encaissement d'un remboursement n'est **pas ici** (`AN-P6.2BIS-1`)
 *
 * L'action d'encaissement d'un remboursement de dette vit dans le module
 * `"use server"` **dédié** `src/server/customers/debt-payment-actions.ts` :
 * elle est **injectée** par les **pages** `/customers` et `/debts`, et
 * **aucun composant client du module clients** n'importe un module
 * `"use server"`. Voir ce module pour le fond du découpage.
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
