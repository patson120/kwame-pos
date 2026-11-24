import { prisma } from "@/lib/db";
import { CUSTOMER_AUDIT_ACTIONS } from "@/lib/customers-messages";
import type {
  RawShopSettingsInput,
  SettingsActionResult,
  ShopSettingsView,
} from "@/lib/settings-types";
import { validateShopSettings } from "@/lib/settings-validation";
import type { CustomerActor } from "@/server/customers/actor";
import {
  appendCustomerAuditEntry,
  type CustomerAuditChange,
} from "@/server/customers/audit";

import { canEditSettings } from "./guards";

/**
 * Service des **paramètres de la boutique** — `FCT-702`, `§1.3`, décision
 * `D4` de l'architecte (sous-lot `P4.1`).
 *
 * ## Règles d'architecture
 *
 * - **toute** écriture passe par ce module, appelé **exclusivement** depuis
 *   des Server Actions (`NFR-03`) ;
 * - l'écriture métier et son entrée de journal partagent la **même**
 *   transaction Prisma (`SEC-01`, `D10`) ;
 * - la permission `settings` est revérifiée **ici**, côté serveur (`D9`) :
 *   l'interface n'est qu'un reflet de la règle.
 *
 * ## L'effet est **futur** (`D4`)
 *
 * La valeur du point de fidélité ne s'applique qu'aux **ventes futures** :
 * les points gagnés par les ventes passées sont **figés**
 * (`Sale.loyaltyPointsEarned`, `Sale.loyaltyPointsBalanceAfter`) et ne sont
 * **jamais** recalculés. Ce service ne réécrit donc **aucun** historique : il
 * ne porte que la **valeur en vigueur**.
 */

/**
 * Identifiant de la **ligne unique** de paramètres — `ShopSettings.id`.
 *
 * L'application ne porte qu'**une** boutique : la ligne porte cet
 * identifiant fixe, comme dans le seed du §14.
 */
export const SHOP_SETTINGS_ID = "shop-default";

/**
 * Lit les paramètres de la boutique — `FCT-702`.
 *
 * La ligne de paramètres est **créée** au premier accès si elle n'existe
 * pas : la boutique est alors initialisée avec les valeurs par défaut du
 * CDC (`1 000 FCFA = 1 point`). L'écriture est **atomique** (`upsert`) : deux
 * lectures simultanées ne peuvent pas provoquer de violation d'unicité.
 *
 * @returns Les paramètres en vigueur.
 */
export async function getShopSettings(): Promise<ShopSettingsView> {
  const settings = await prisma.shopSettings.upsert({
    where: { id: SHOP_SETTINGS_ID },
    update: {},
    create: { id: SHOP_SETTINGS_ID },
  });

  return {
    shopName: settings.shopName,
    shopArea: settings.shopArea,
    shopPhone: settings.shopPhone,
    loyaltyPointValue: settings.loyaltyPointValue,
    currency: settings.currency,
    updatedAt: settings.updatedAt.toISOString(),
  };
}

/**
 * Modifie les paramètres de la boutique — `FCT-702`, `D4`, `D9`, `D10`.
 *
 * ## Ce qui est tracé
 *
 * L'entrée de journal `SETTINGS_UPDATE` porte les **champs modifiés** et
 * leurs anciennes et nouvelles valeurs : la trace permet de savoir quand la
 * valeur du point de fidélité a changé, et donc **à partir de quelle vente**
 * la nouvelle règle s'applique. Aucune valeur n'est jamais réécrite dans
 * l'historique (`D4`).
 *
 * @param actor Auteur de l'action (session).
 * @param input Saisie brute du formulaire.
 * @returns Le résultat de l'opération.
 */
export async function updateShopSettings(
  actor: CustomerActor,
  input: RawShopSettingsInput,
): Promise<SettingsActionResult> {
  if (!canEditSettings(actor.capabilities)) {
    return { ok: false, code: "forbidden" };
  }

  const validation = validateShopSettings(input);

  if (!validation.ok) {
    return { ok: false, code: validation.code };
  }

  const next = validation.value;
  const current = await getShopSettings();

  /*
   * La trace ne porte que les champs **réellement modifiés** : `changedFields`
   * et `changes` restent **symétriques** (`D10`) — une entrée qui annonce
   * « loyaltyPointValue » doit porter la valeur correspondante, et rien de
   * plus.
   */
  const changes: Record<string, CustomerAuditChange> = {};

  if (current.shopName !== next.shopName) {
    changes["shopName"] = { from: current.shopName, to: next.shopName };
  }

  if (current.shopArea !== next.shopArea) {
    changes["shopArea"] = { from: current.shopArea, to: next.shopArea };
  }

  if (current.shopPhone !== next.shopPhone) {
    changes["shopPhone"] = { from: current.shopPhone, to: next.shopPhone };
  }

  if (current.loyaltyPointValue !== next.loyaltyPointValue) {
    changes["loyaltyPointValue"] = {
      from: String(current.loyaltyPointValue),
      to: String(next.loyaltyPointValue),
    };
  }

  const changedFields = Object.keys(changes).sort();

  await prisma.$transaction(async (tx) => {
    await tx.shopSettings.update({
      where: { id: SHOP_SETTINGS_ID },
      data: {
        shopName: next.shopName,
        shopArea: next.shopArea,
        shopPhone: next.shopPhone,
        loyaltyPointValue: next.loyaltyPointValue,
      },
    });

    await appendCustomerAuditEntry(
      tx,
      actor.id,
      CUSTOMER_AUDIT_ACTIONS.settingsUpdate,
      {
        targetId: SHOP_SETTINGS_ID,
        targetName: next.shopName,
        changedFields,
        changes,
        outcome: "applied",
      },
    );
  });

  return { ok: true, code: null };
}
