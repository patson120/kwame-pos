"use server";

import { prisma } from "@/lib/db";
import { POS_LOYALTY_DEFAULT_POINT_VALUE } from "@/lib/pos-loyalty";
import { resolveActor } from "@/server/users/actor";

import { canConvertLoyaltyPoints } from "../customers/guards";

/**
 * Server Action de **lecture des paramètres de fidélité** — `FCT-702`,
 * `D1`, `NFR-03`.
 *
 * ## Règles
 *
 * - **toute** la communication client → serveur passe par cette Server Action
 *   (`NFR-03`) : aucun composant client n'accède à la base ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - la permission **`checkout`** est exigée : c'est la permission qui protège
 *   la route `/pos` (§16.11), appliquée ici **en défense de profondeur** ;
 * - l'opération est **en lecture seule** (`A9`) : elle ne consomme **aucun**
 *   point et n'écrit **rien**. La **consommation** des points est un effet de
 *   la **vente**, écrit dans la transaction unique (`RG-001`, `D5`).
 *
 * ## Pourquoi la caisse a besoin de la valeur du point (`D1`)
 *
 * L'entrée de conversion n'est affichée que si la valeur du point en vigueur
 * est **supérieure à zéro** : le caissier ne doit pas se voir proposer une
 * conversion qui ne vaudrait rien. La valeur est donc lue **par le serveur** —
 * elle n'est **jamais** devinée par l'interface.
 */

/**
 * Résultat de la lecture des paramètres de fidélité.
 */
export type PosLoyaltySettingsResult =
  | {
      readonly ok: true;
      /** Valeur d'un point de fidélité, en FCFA. */
      readonly pointValue: number;
      /**
       * `true` si le profil **peut** convertir des points en remise.
       *
       * La conversion exige les permissions **`checkout`** **et**
       * **`discounts`** (`D12`) : l'interface ne propose donc **pas** une
       * conversion qu'elle refuse ensuite.
       */
      readonly canConvert: boolean;
    }
  | { readonly ok: false; readonly code: "unauthenticated" | "forbidden" };

/**
 * Lit la **valeur du point de fidélité** en vigueur — `FCT-702`, `D1`.
 *
 * @returns La valeur du point, ou le code de refus.
 */
export async function readPosLoyaltySettingsAction(): Promise<PosLoyaltySettingsResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden" };
  }

  const settings = await prisma.shopSettings.findFirst({
    select: { loyaltyPointValue: true },
  });

  return {
    ok: true,
    pointValue:
      settings === null
        ? POS_LOYALTY_DEFAULT_POINT_VALUE
        : settings.loyaltyPointValue,
    canConvert: canConvertLoyaltyPoints(actor.capabilities),
  };
}
