"use server";

import type { DebtRefundActionResult } from "@/lib/customers-debt-refund";

import { resolveCustomerActor } from "./actor";
import { readDebtRefundReceipt } from "./debt-refund-receipt";
import { recordDebtPayment } from "./debt-refund-service";
import { readDebtRefundForm } from "./form";

/**
 * **Module d'actions dédié** à l'encaissement d'un remboursement de dette —
 * `FCT-704`, `RG-017`, `CTX-04`, `SEC-01`, `NFR-03`, sous-lot `P7.2`.
 *
 * ## Pourquoi ce module est **séparé** (`AN-P6.2BIS-1`)
 *
 * Le carnet de dettes est rendu par **deux** écrans : `/customers` (le carnet
 * complet) et `/debts` (la vue dettes). L'action d'encaissement ne pouvait
 * donc **pas** rester dans le module `"use server"` du carnet
 * (`src/server/customers/actions.ts`) : ce module était alors atteint par un
 * **composant client** (`customer-debts-panel-refund.tsx`), et Next.js
 * **extrait le manifeste d'actions dans un chunk commun** aux deux écrans. Le
 * manifeste de `/customers` quittait son bundle, et les preuves `P41` et
 * `P42A` — qui lisent l'identifiant de l'action **dans le build** — ne
 * pouvaient plus s'exécuter.
 *
 * Le découpage est donc :
 *
 * - ce module `"use server"` **dédié** ne porte **que** l'encaissement ;
 * - il est importé **uniquement par les pages** (`/customers` et `/debts`),
 *   qui sont des **composants serveur** ;
 * - l'action est **injectée** dans le carnet par la page, via la prop
 *   `onRefund` — **aucun composant client du module clients** n'importe un
 *   module `"use server"`.
 *
 * Les trois actions du carnet (`createCustomerAction`,
 * `updateCustomerAction`, `deleteCustomerAction`) **restent** dans
 * `src/server/customers/actions.ts` : rien de ce qui est livré ici ne les
 * concerne.
 *
 * ## L'écriture reste **revérifiée côté serveur** (`NFR-03`)
 *
 * L'interface n'est **jamais** le garde-fou : la permission `debts`
 * (`canRecordDebtPayment`), la caisse ouverte, le mode de paiement, la
 * référence obligatoire pour les modes mobiles, le **bornage** du montant au
 * solde restant dû et l'écriture **atomique** (`RG-001`) sont appliqués par
 * le service `recordDebtPayment` (`src/server/customers/debt-refund-service.ts`).
 */

/**
 * Encaisse un **remboursement partiel** d'une dette client — `FCT-704`,
 * `RG-017`, `CTX-04`, `SEC-01`.
 *
 * ## Ce que fait l'action
 *
 * 1. l'auteur est résolu **depuis la session** — il ne peut pas être choisi
 *    par l'appelant (`NFR-03`) ;
 * 2. le service **relit** la dette en base, **borne** le montant, **déduit**
 *    le statut et écrit **une seule** transaction (`RG-001`) ;
 * 3. le **reçu** est **relu en base** après l'écriture : il porte le solde
 *    restant dû **figé** (`CDC v2.22`). Le composant client ne fait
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
