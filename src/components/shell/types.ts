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
  /**
   * Identifiant interne de l'utilisateur connecté — `FCT-104`.
   *
   * La session expose déjà cette valeur (`src/server/auth/config.ts`,
   * callback `session()`) : elle **descend** par la session jusqu'au shell,
   * afin que le badge de caisse courante puisse désigner le caissier sans
   * **relire** la session une seconde fois.
   */
  readonly id: string;
  /** Nom affiché du caissier ou de l'administrateur connecté. */
  readonly name: string;
  /** Rôle applicatif (`ADMIN`, `MANAGER`, `CASHIER`). */
  readonly role: AppRole;
  /** Permissions portées par la session. */
  readonly capabilities: readonly Capability[];
}
