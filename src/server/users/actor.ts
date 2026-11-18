import { auth } from "@/server/auth/config";

import type { UserActor } from "./service";

/**
 * Résolution de l'auteur d'une action de gestion de compte — `FCT-107`,
 * `FCT-112`.
 *
 * L'auteur est lu **exclusivement** de la session authentifiée : il ne peut
 * pas être choisi par l'appelant. Une Server Action reçoit donc toujours
 * l'acteur réel, et le rôle utilisé par les garde-fous (`FCT-112`) est celui
 * porté par la session — donc celui attribué **au moment de l'émission** du
 * jeton (`FCT-113`).
 *
 * Les **permissions** employées par les garde-fous (`FCT-116`) proviennent
 * elles aussi de la session : elles sont le snapshot de la matrice au moment
 * de la connexion et ne peuvent jamais être fournies par l'appelant.
 */

/**
 * Lit l'auteur de l'action courante.
 *
 * @returns L'acteur, ou `null` si aucune session authentifiée n'est active.
 */
export async function resolveActor(): Promise<UserActor | null> {
  const session = await auth();
  const user = session?.user;

  if (!user || typeof user.id !== "string" || user.id.length === 0) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    role: user.role,
    capabilities: user.capabilities,
  };
}
