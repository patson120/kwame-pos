import type { Capability } from "@/server/auth/capabilities";
import { resolveActor } from "@/server/users/actor";

/**
 * Auteur d'une opération du module **caisse** et garde-fou de permission —
 * `FCT-105`, `FCT-116`, `SEC-05`, `AD-09`.
 *
 * ## Règles
 *
 * - l'auteur est lu **exclusivement** de la session authentifiée : il ne peut
 *   pas être choisi par l'appelant ;
 * - les permissions employées proviennent **de la session** : elles sont le
 *   snapshot de la matrice au moment de la connexion (`FCT-113`) ;
 * - l'écriture exige la permission **`cashClose`** (ouverture, Pay-In/Out,
 *   clôture) : c'est la permission qui protège la route `/pos/shift` (§16.11),
 *   appliquée ici **en défense de profondeur** — le middleware n'est jamais
 *   contourné ;
 * - la lecture des rapports exige la permission **`reports`** : c'est la
 *   permission qui protège la route `/reports/shifts` (§16.11).
 */

/** Auteur d'une opération du module caisse. */
export interface CashActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
  /** Permissions portées par la session (`FCT-116`). */
  readonly capabilities: readonly Capability[];
}

/** Résultat de la résolution de l'auteur d'une opération de caisse. */
export type CashActorResolution =
  | { readonly ok: true; readonly actor: CashActor }
  | { readonly ok: false; readonly code: "unauthenticated" | "forbidden" };

/**
 * Résout l'auteur de l'action et vérifie la permission requise.
 *
 * @param required Permission exigée par l'opération.
 * @returns L'auteur, ou le code d'erreur correspondant.
 */
export async function resolveCashActor(
  required: Capability,
): Promise<CashActorResolution> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  if (!actor.capabilities.includes(required)) {
    return { ok: false, code: "forbidden" };
  }

  return {
    ok: true,
    actor: {
      id: actor.id,
      name: actor.name,
      capabilities: actor.capabilities,
    },
  };
}
