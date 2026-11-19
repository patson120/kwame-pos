import { resolveActor } from "@/server/users/actor";

/**
 * Auteur d'une opération du module **achats** et garde-fou de permission —
 * `FCT-105`, `FCT-116`, `SEC-05`.
 *
 * ## Règles
 *
 * - l'auteur est lu **exclusivement** de la session authentifiée : il ne peut
 *   pas être choisi par l'appelant ;
 * - les permissions employées proviennent **de la session** : elles sont le
 *   snapshot de la matrice au moment de la connexion (`FCT-113`) ;
 * - l'écriture exige la permission **`purchases`** : c'est la permission qui
 *   protège la route `/suppliers` (§16.11), appliquée ici **en défense de
 *   profondeur** — le middleware n'est jamais contourné.
 *
 * Un profil `CASHIER` (qui ne porte ni `stock` ni `purchases`) est donc
 * **refusé** : il n'écrit **rien** (`FCT-105`, `SEC-05`).
 */

/**
 * Auteur d'une opération du module achats.
 */
export interface PurchaseActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/**
 * Résultat de la résolution de l'auteur d'une opération du module achats.
 */
export type PurchaseActorResolution =
  | { readonly ok: true; readonly actor: PurchaseActor }
  | { readonly ok: false; readonly code: "unauthenticated" | "forbidden" };

/**
 * Résout l'auteur de l'action et vérifie sa permission d'écriture.
 *
 * @returns L'auteur, ou le code d'erreur correspondant.
 */
export async function resolvePurchaseActor(): Promise<PurchaseActorResolution> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  if (!actor.capabilities.includes("purchases")) {
    return { ok: false, code: "forbidden" };
  }

  return { ok: true, actor: { id: actor.id, name: actor.name } };
}
