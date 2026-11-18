import type { Capability } from "@/server/auth/capabilities";
import type { AppRole } from "@/server/auth/permissions";

/**
 * Utilisateur affiché par le shell — `FCT-104`, `FCT-116`.
 *
 * Les informations proviennent **exclusivement** de la session authentifiée
 * (snapshot des permissions au moment de la connexion) : le shell ne reçoit
 * rien du client et ne décide de rien sur la foi d'un paramètre d'URL.
 */
export interface ShellUser {
  /** Nom affiché du caissier ou de l'administrateur connecté. */
  readonly name: string;
  /** Rôle applicatif (`ADMIN`, `MANAGER`, `CASHIER`). */
  readonly role: AppRole;
  /** Permissions portées par la session. */
  readonly capabilities: readonly Capability[];
}
