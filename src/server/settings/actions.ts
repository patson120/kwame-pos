"use server";

import type { SettingsActionResult } from "@/lib/settings-types";

import { resolveCustomerActor } from "@/server/customers/actor";

import { readShopSettingsForm } from "./form";
import { updateShopSettings } from "./service";

/**
 * Server Action de **modification des paramètres de la boutique** —
 * `FCT-702`, `NFR-03`, `SEC-01`, décision `D9` de l'architecte (sous-lot
 * `P4.1`).
 *
 * ## Règles
 *
 * - l'action exige la permission **`settings`** : elle est revérifiée **côté
 *   serveur**, dans le service (`D9`) ;
 * - l'auteur de l'action est résolu **depuis la session** ;
 * - l'écriture métier et sa trace d'audit partagent la **même** transaction
 *   (`SEC-01`, `D10`) ;
 * - la réponse ne porte qu'un **code d'erreur** applicatif, traduit par
 *   l'interface (`I18N-03`).
 *
 * ## L'effet est **futur** (`D4`)
 *
 * La valeur du point de fidélité ne s'applique qu'aux ventes **à venir** :
 * les points gagnés par les ventes passées restent **figés** et ne sont
 * jamais recalculés.
 */

/**
 * Modifie les paramètres de la boutique — `FCT-702`.
 *
 * @param formData Données du formulaire de paramètres.
 * @returns Le résultat de l'opération.
 */
export async function updateShopSettingsAction(
  formData: FormData,
): Promise<SettingsActionResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  return updateShopSettings(actor, readShopSettingsForm(formData));
}
