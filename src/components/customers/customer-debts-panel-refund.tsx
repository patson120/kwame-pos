"use client";

import { useCallback } from "react";

import {
  CustomerDebtsPanel,
  type CustomerDebtsPanelProps,
} from "@/components/customers/customer-debts-panel";
import { callServerAction } from "@/lib/action-result";
import type { DebtRefundActionResult } from "@/lib/customers-debt-refund";
import { recordDebtPaymentAction } from "@/server/customers/actions";

/**
 * **Carnet de dettes avec remboursement** — `FCT-703`, `FCT-704`, `RG-017`.
 *
 * ## Pourquoi ce composant **existe**
 *
 * Le carnet de dettes est rendu par **deux** écrans : `/customers` (le carnet
 * complet, qui propose l'encaissement d'un remboursement) et `/debts` (la vue
 * dettes contractuelle, **écran de lecture** — `D5`, sous-lot `P6.2 bis`).
 *
 * La Server Action d'encaissement est donc **injectée** ici, et non importée
 * par le carnet lui-même : les deux écrans n'atteignent ainsi **pas** le même
 * module `"use server"`. C'est une contrainte **de build** (Next.js extrait
 * dans un chunk commun le module d'actions partagé par deux pages) : sans
 * cette séparation, le manifeste d'actions de `/customers` quittait son bundle
 * et les preuves `P41` et `P42A` — qui lisent l'identifiant de l'action dans
 * le build — ne pouvaient plus s'exécuter (`D3`).
 *
 * ## L'écriture reste **révérifiée côté serveur** (`NFR-03`)
 *
 * Le composant n'apporte qu'un **appel** : la permission `debts` et la caisse
 * ouverte sont revérifiées par le serveur, jamais par l'interface.
 *
 * @see {@link CustomerDebtsPanel}
 */

/** Propriétés du carnet de dettes avec remboursement. */
export type CustomerDebtsPanelWithRefundProps = Omit<
  CustomerDebtsPanelProps,
  "onRefund"
>;

/**
 * Carnet de dettes proposant l'encaissement d'un remboursement.
 *
 * @param props Propriétés du carnet.
 * @returns Le carnet.
 */
export function CustomerDebtsPanelWithRefund(
  props: CustomerDebtsPanelWithRefundProps,
) {
  /**
   * Enregistre le remboursement et renvoie son résultat.
   *
   * @param formData Données du formulaire de remboursement.
   * @returns Le résultat de la Server Action.
   */
  const onRefund = useCallback(
    async (formData: FormData): Promise<DebtRefundActionResult> =>
      callServerAction<DebtRefundActionResult>(
        async () => recordDebtPaymentAction(formData),
        {
          ok: false,
          code: "unknown",
          paymentId: null,
          receipt: null,
        },
      ),
    [],
  );

  return <CustomerDebtsPanel {...props} onRefund={onRefund} />;
}
