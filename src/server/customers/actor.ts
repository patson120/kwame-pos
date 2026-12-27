import type { Capability } from "@/server/auth/capabilities";
import { resolveSessionUser } from "@/server/users/actor";

/**
 * Résolution de l'auteur d'une action du module **clients** — `D9`.
 *
 * L'auteur est lu **exclusivement** de la session authentifiée : il ne peut
 * pas être choisi par l'appelant. Les **permissions** employées par les
 * garde-fous proviennent elles aussi de la session (`FCT-116`) : elles
 * constituent le snapshot de la matrice au moment de la connexion et ne
 * peuvent jamais être fournies par l'appelant.
 *
 * ## La défense en profondeur (`D9`, `D10`)
 *
 * Le **middleware** protège déjà la route (`/customers` → permission
 * `debts`, `/admin/settings` → permission `settings`, §16.11 v2.20) : la page
 * revérifie la permission, et la **Server Action** la revérifie **encore**,
 * côté serveur. Un appel direct à l'action — sans passer par la page — est
 * donc refusé si la session ne porte pas la permission requise.
 */

/**
 * Auteur d'une action du module clients.
 */
export interface CustomerActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
  /** Permissions portées par la session (`FCT-116`). */
  readonly capabilities: readonly Capability[];
}

/**
 * Lit l'auteur de l'action courante.
 *
 * Le résolveur **commun** (`resolveSessionUser`) est utilisé : il vérifie que
 * le compte de la session existe encore, de sorte qu'une session périmée est
 * refusée explicitement (code `unauthenticated`) au lieu de produire un échec
 * opaque.
 *
 * @returns L'acteur, ou `null` si aucune session authentifiée n'est active —
 *          ou si le compte de la session n'existe plus (session périmée).
 */
export async function resolveCustomerActor(): Promise<CustomerActor | null> {
  const user = await resolveSessionUser();

  if (user === null) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    capabilities: user.capabilities,
  };
}
