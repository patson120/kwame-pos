import type { ShopSettings } from "@prisma/client";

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
 * ## Lire n'écrit pas (`D3`, sous-lot `P7.4`)
 *
 * Le module sépare **explicitement** les deux chemins :
 *
 * | Chemin | Fonction | Effet |
 * | :--- | :--- | :--- |
 * | **lecture** | `getShopSettings` | **aucune** écriture — la ligne absente est rendue par la **vue par défaut** |
 * | **écriture** | `updateShopSettings` | création **ou** mise à jour de la ligne, dans **une seule** transaction, **tracée** (`SETTINGS_UPDATE`) |
 *
 * Une lecture qui écrit modifierait la boutique **sans trace**, **sans
 * audit** et **sans action du gérant** : c'était le cas avant le sous-lot
 * `P7.4`, qui a isolé l'`upsert` technique de la lecture.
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
 * **Vue par défaut** des paramètres de la boutique — `§12` (schéma) et
 * `§14` (seed).
 *
 * ## Pourquoi une vue par défaut ?
 *
 * La ligne de paramètres est **unique** et le seed du `§14` la crée. Tant
 * qu'elle existe, la lecture renvoie ses valeurs. Tant qu'elle **n'existe
 * pas**, la lecture renvoie **cette** vue — et **n'écrit rien** : une
 * lecture qui écrit modifierait la boutique sans trace, sans audit et sans
 * action du gérant (sous-lot `P7.4`, `D3`).
 *
 * ## Les valeurs sont **celles du schéma**
 *
 * | Champ | Valeur par défaut |
 * | :--- | :--- |
 * | `shopName` | `KWAME POS` |
 * | `shopArea` | `null` |
 * | `shopPhone` | `null` |
 * | `loyaltyPointValue` | `1000` (1 000 FCFA = 1 point) |
 * | `currency` | `FCFA` |
 *
 * `updatedAt` vaut l'**époque** : la ligne n'ayant jamais été écrite, aucune
 * mise à jour n'a eu lieu — la date n'a donc pas d'antériorité à porter.
 */
export const DEFAULT_SHOP_SETTINGS: ShopSettingsView = {
  shopName: "KWAME POS",
  shopArea: null,
  shopPhone: null,
  loyaltyPointValue: 1000,
  currency: "FCFA",
  updatedAt: "1970-01-01T00:00:00.000Z",
};

/**
 * Lit la **ligne brute** des paramètres de la boutique — **sans écriture**.
 *
 * La lecture est une lecture : elle n'**amorce** rien et ne **crée** rien.
 * L'absence de la ligne est un état **légitime** : elle est rendue par
 * {@link getShopSettings} sous la forme de la **vue par défaut**.
 *
 * @returns La ligne de paramètres, ou `null` si elle n'existe pas encore.
 */
async function readShopSettingsRow(): Promise<ShopSettings | null> {
  return prisma.shopSettings.findUnique({ where: { id: SHOP_SETTINGS_ID } });
}

/**
 * Lit les paramètres de la boutique — `FCT-702`.
 *
 * ## La lecture **n'écrit plus** (`D3`, sous-lot `P7.4`)
 *
 * La lecture est **purement lecteur** : elle lit la ligne de paramètres et
 * **n'écrit rien**. Si la ligne **n'existe pas** — boutique neuve, base
 * réamorcée sans le seed — elle renvoie la **vue par défaut**
 * ({@link DEFAULT_SHOP_SETTINGS}), dont les valeurs sont celles du schéma
 * (`§12`) et du seed (`§14`).
 *
 * ## Où la création s'est déplacée
 *
 * La **création** de la ligne appartient désormais au **chemin qui écrit** :
 * {@link updateShopSettings}, action **sensible**, **tracée**
 * (`SETTINGS_UPDATE`) et écrite dans **une seule** transaction (`D4`).
 *
 * @returns Les paramètres en vigueur.
 */
export async function getShopSettings(): Promise<ShopSettingsView> {
  const settings = await readShopSettingsRow();

  if (settings === null) {
    return { ...DEFAULT_SHOP_SETTINGS };
  }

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
 * ## La ligne est **créée** si elle est absente (`D4`, sous-lot `P7.4`)
 *
 * La **lecture** ne crée plus rien : c'est donc cette action — déjà
 * sensible, déjà tracée, déjà écrite dans **une seule** transaction — qui
 * porte la **création** de la ligne de paramètres d'une boutique neuve.
 *
 * Le **diff** des champs modifiés est calculé sur la **ligne brute** : une
 * ligne **absente** signifie que **tous** les champs sont modifiés (leur
 * valeur antérieure est `null`). Le diff ne porterait sinon **aucun**
 * changement pour une boutique neuve qui enregistre les valeurs par
 * défaut.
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
  const current = await readShopSettingsRow();

  /*
   * La trace ne porte que les champs **réellement modifiés** : `changedFields`
   * et `changes` restent **symétriques** (`D10`) — une entrée qui annonce
   * « loyaltyPointValue » doit porter la valeur correspondante, et rien de
   * plus.
   *
   * La comparaison se fait sur la **ligne brute** : une ligne **absente**
   * signifie que **tous** les champs sont modifiés.
   */
  const changes: Record<string, CustomerAuditChange> = {};

  if (current === null || current.shopName !== next.shopName) {
    changes["shopName"] = {
      from: current?.shopName ?? null,
      to: next.shopName,
    };
  }

  if (current === null || current.shopArea !== next.shopArea) {
    changes["shopArea"] = {
      from: current?.shopArea ?? null,
      to: next.shopArea,
    };
  }

  if (current === null || current.shopPhone !== next.shopPhone) {
    changes["shopPhone"] = {
      from: current?.shopPhone ?? null,
      to: next.shopPhone,
    };
  }

  if (current === null || current.loyaltyPointValue !== next.loyaltyPointValue) {
    changes["loyaltyPointValue"] = {
      from: current === null ? null : String(current.loyaltyPointValue),
      to: String(next.loyaltyPointValue),
    };
  }

  const changedFields = Object.keys(changes).sort();

  await prisma.$transaction(async (tx) => {
    /*
     * `upsert` **dans la transaction** : la ligne est **créée** si elle
     * n'existe pas, **mise à jour** sinon. L'écriture métier et l'entrée
     * de journal partagent la **même** transaction (`SEC-01`, `D10`).
     */
    await tx.shopSettings.upsert({
      where: { id: SHOP_SETTINGS_ID },
      update: {
        shopName: next.shopName,
        shopArea: next.shopArea,
        shopPhone: next.shopPhone,
        loyaltyPointValue: next.loyaltyPointValue,
      },
      create: {
        id: SHOP_SETTINGS_ID,
        shopName: next.shopName,
        shopArea: next.shopArea,
        shopPhone: next.shopPhone,
        loyaltyPointValue: next.loyaltyPointValue,
        currency: DEFAULT_SHOP_SETTINGS.currency,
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
