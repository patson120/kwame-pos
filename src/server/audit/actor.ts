import { auth } from "@/server/auth/config";
import type { Capability } from "@/server/auth/capabilities";

/**
 * Résolution de l'auteur d'une action du module **audit** — `D4`, `D5` de
 * l'architecte (sous-lot `P4.4`).
 *
 * L'auteur et ses permissions sont lus **exclusivement** de la session
 * authentifiée : ils ne peuvent pas être choisis par l'appelant. La
 * **permission** est revérifiée côté serveur, comme partout ailleurs
 * (`FCT-116`).
 */

/**
 * Auteur d'une action du module **audit**.
 */
export interface AuditActor {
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
 * @returns L'acteur, ou `null` si aucune session authentifiée n'est active.
 */
export async function resolveAuditActor(): Promise<AuditActor | null> {
  const session = await auth();
  const user = session?.user;

  if (!user || typeof user.id !== "string" || user.id.length === 0) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    capabilities: user.capabilities,
  };
}
