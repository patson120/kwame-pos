import type { Capability } from "@/server/auth/capabilities";

/**
 * Garde-fous d'accès du module **paramètres** — `FCT-702`, §16.11 v2.20,
 * décision `D9` de l'architecte (sous-lot `P4.1`).
 *
 * Module **pur** : aucune base de données, aucun effet de bord.
 *
 * ## La règle
 *
 * La modification des paramètres de la boutique (nom, quartier, téléphone,
 * valeur du point de fidélité) exige la permission **`settings`** : c'est la
 * permission rattachée à la route `/admin/settings` par le §16.11 (CDC
 * v2.20). Dans la matrice de référence (§14.4), elle n'est portée que par
 * l'`ADMIN` : le `MANAGER` est donc **refusé**.
 */

/**
 * Indique si des permissions permettent de **modifier** les paramètres.
 *
 * @param capabilities Permissions portées par la session.
 * @returns `true` si la permission `settings` est détenue.
 */
export function canEditSettings(
  capabilities: readonly Capability[],
): boolean {
  return capabilities.includes("settings");
}
