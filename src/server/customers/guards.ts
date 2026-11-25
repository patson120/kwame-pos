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
 * | Encaisser un remboursement de dette | `debts` | `D3`, `FCT-704` |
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

/**
 * Indique si des permissions permettent d'**encaisser un remboursement** de
 * dette client — `FCT-704`, `D3`.
 *
 * ## La permission requise est `debts`
 *
 * Le remboursement de dette est une **opération de caisse** : l'argent du
 * client entre dans un tiroir identifié (`D4`). La permission `debts` —
 * que portent l'`ADMIN`, le `MANAGER` **et** le `CASHIER` (§14.4) — est donc
 * celle qui l'autorise (`D3`).
 *
 * ## Où le garde-fou est appliqué
 *
 * Il est appliqué **dans le service** (`src/server/customers/
 * debt-refund-service.ts`) : une Server Action appelée sans la permission
 * est donc refusée **avant** toute écriture, et l'interface ne fait que
 * refléter la règle (`NFR-03`, défense en profondeur).
 *
 * @param capabilities Permissions portées par la session.
 * @returns `true` si la permission `debts` est détenue.
 */
export function canRecordDebtPayment(
  capabilities: readonly Capability[],
): boolean {
  return capabilities.includes("debts");
}
