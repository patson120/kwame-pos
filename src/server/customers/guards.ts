import type { Capability } from "@/server/auth/capabilities";

/**
 * Garde-fous d'accès du module **clients** — `FCT-701`, `FCT-702`,
 * `FCT-703`, `D9` de l'architecte (sous-lot `P4.1`).
 *
 * Module **pur** : aucune base de données, aucun effet de bord. Les
 * décisions sont donc testables unitairement, et **appliquées côté serveur** —
 * l'interface n'est qu'un reflet de ces règles, jamais leur garde-fou.
 *
 * ## Les permissions
 *
 * | Opération | Permission requise | Source |
 * | :--- | :--- | :--- |
 * | Consulter `/customers` (liste, carnet, jauge) | `debts` | §16.11 v2.20 |
 * | Créer / modifier / supprimer un client | `debts` **et** `management` | `D9` |
 * | Modifier les paramètres de la boutique | `settings` | §16.11 v2.20 |
 * | Convertir des points en remise (dans une vente) | `checkout` **et** `discounts` | `D5`, `FCT-114` |
 *
 * La lecture du carnet de dettes exige donc la permission `debts` — celle
 * que porte déjà le `CASHIER` dans la matrice de référence (§14.4) : le
 * carnet reste lisible par le personnel de caisse, mais **l'écriture** du
 * fichier client est réservée aux profils qui portent `management`.
 */

/**
 * Indique si des permissions permettent de **consulter** le carnet clients.
 *
 * @param capabilities Permissions portées par la session.
 * @returns `true` si la permission `debts` est détenue.
 */
export function canViewCustomers(
  capabilities: readonly Capability[],
): boolean {
  return capabilities.includes("debts");
}

/**
 * Indique si des permissions permettent de **gérer** les clients.
 *
 * @param capabilities Permissions portées par la session.
 * @returns `true` si les permissions `debts` et `management` sont détenues.
 */
export function canManageCustomers(
  capabilities: readonly Capability[],
): boolean {
  return (
    capabilities.includes("debts") && capabilities.includes("management")
  );
}

/**
 * Indique si des permissions permettent de **convertir des points** en
 * remise — `D5`, `C1`.
 *
 * La conversion produit une **remise** : elle relève donc de la permission
 * `discounts` (remises, §14.4) et de la permission `checkout` (caisse).
 *
 * ## Où le garde-fou est appliqué (`C1`)
 *
 * Il est appliqué **au point de débit des points**, c'est-à-dire dans
 * `redeemLoyaltyPointsInTransaction()` (`src/server/customers/loyalty.ts`) :
 * une conversion refusée ne laisse donc **aucune** trace — ni débit, ni
 * entrée de journal (`SEC-01`).
 *
 * @param capabilities Permissions portées par la session.
 * @returns `true` si les permissions `checkout` et `discounts` sont détenues.
 */
export function canConvertLoyaltyPoints(
  capabilities: readonly Capability[],
): boolean {
  return (
    capabilities.includes("checkout") && capabilities.includes("discounts")
  );
}
