import type { Capability } from "@/server/auth/capabilities";

/**
 * Garde-fous d'accès du module **dépenses** — `FCT-801`, `D2` de
 * l'architecte (sous-lot `P4.3`).
 *
 * Module **pur** : aucune base de données, aucun effet de bord. Les
 * décisions sont donc testables unitairement, et **appliquées côté serveur** —
 * l'interface n'est qu'un reflet de ces règles, jamais leur garde-fou.
 *
 * ## La permission requise est `management`
 *
 * La saisie des charges est une fonction de **gestion** : la route
 * `/admin/expenses` est sous `/admin/*`, que le middleware rattache à la
 * permission `management` (§16.11). Dans la matrice de référence (§14.4),
 * cette permission est portée par l'`ADMIN` **et** le `MANAGER` : le
 * `CASHIER` ne saisit donc pas de dépense.
 *
 * Le garde-fou est appliqué **dans le service**
 * (`src/server/expenses/service.ts`) : une Server Action appelée sans la
 * permission est refusée **avant** toute écriture.
 */

/**
 * Indique si des permissions permettent de **saisir une dépense**.
 *
 * @param capabilities Permissions portées par la session.
 * @returns `true` si la permission `management` est détenue.
 */
export function canManageExpenses(
  capabilities: readonly Capability[],
): boolean {
  return capabilities.includes("management");
}
