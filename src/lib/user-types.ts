import type { AppRole } from "@/server/auth/permissions";

import type { UserLanguage } from "@/server/users/validation";

/**
 * Types de vue partagés entre le serveur et l'interface — `FCT-107`,
 * `FCT-111`.
 *
 * Module **pur** : il ne contient que des types, aucune dépendance à Prisma
 * ni à `next-auth`. Il permet aux composants clients de typer les données
 * reçues du serveur **sans** importer le moindre module serveur.
 */

/** Actions du journal d'audit de la gestion des comptes — `FCT-111`. */
export const USER_AUDIT_ACTIONS = {
  /** Création d'un compte. */
  CREATE: "USER_CREATE",
  /** Modification d'un compte. */
  UPDATE: "USER_UPDATE",
  /** Désactivation d'un compte. */
  DEACTIVATE: "USER_DEACTIVATE",
  /** Réactivation d'un compte désactivé. */
  REACTIVATE: "USER_REACTIVATE",
  /** Réinitialisation du code PIN. */
  PIN_RESET: "USER_PIN_RESET",
  /** Réinitialisation du mot de passe. */
  PASSWORD_RESET: "USER_PASSWORD_RESET",
} as const;

/** Action du journal d'audit de la gestion des comptes. */
export type UserAuditAction =
  (typeof USER_AUDIT_ACTIONS)[keyof typeof USER_AUDIT_ACTIONS];

/** Liste des actions du journal, pour filtrage et affichage. */
export const USER_AUDIT_ACTION_LIST: readonly UserAuditAction[] = [
  USER_AUDIT_ACTIONS.CREATE,
  USER_AUDIT_ACTIONS.UPDATE,
  USER_AUDIT_ACTIONS.DEACTIVATE,
  USER_AUDIT_ACTIONS.REACTIVATE,
  USER_AUDIT_ACTIONS.PIN_RESET,
  USER_AUDIT_ACTIONS.PASSWORD_RESET,
];

/**
 * Vérifie qu'une chaîne est une action du journal de gestion des comptes.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est une action connue.
 */
export function isUserAuditAction(value: string): value is UserAuditAction {
  return (USER_AUDIT_ACTION_LIST as readonly string[]).includes(value);
}

/** Compte utilisateur tel qu'affiché dans l'interface de gestion. */
export interface ManagedUser {
  /** Identifiant interne du compte. */
  readonly id: string;
  /** Nom du compte. */
  readonly name: string;
  /** Adresse e-mail (`null` si le compte n'en a pas). */
  readonly email: string | null;
  /** Numéro de téléphone (`null` si le compte n'en a pas). */
  readonly phone: string | null;
  /** Rôle du compte. */
  readonly role: AppRole;
  /** Langue de profil du compte. */
  readonly language: UserLanguage;
  /** Statut actif du compte. */
  readonly active: boolean;
  /**
   * `true` si le compte dispose d'un mot de passe (rôles `ADMIN` et
   * `MANAGER`).
   *
   * L'interface a besoin de cette **information** — pour savoir si elle doit
   * demander un mot de passe lors d'une modification (`FCT-109`) — mais
   **jamais** du hachage : `passwordHash` ne quitte jamais le serveur.
   */
  readonly hasPassword: boolean;
  /** Date de création (ISO 8601). */
  readonly createdAt: string;
}

/** Entrée du journal d'audit affichée dans l'interface. */
export interface UserAuditEntry {
  /** Identifiant de l'entrée. */
  readonly id: string;
  /** Action tracée. */
  readonly action: UserAuditAction;
  /** Contenu brut de l'entrée. */
  readonly details: string;
  /** Horodatage de l'entrée (ISO 8601). */
  readonly createdAt: string;
  /** Identifiant de l'auteur de l'action. */
  readonly actorId: string;
  /** Nom de l'auteur de l'action. */
  readonly actorName: string;
  /** Nom du compte visé (extrait du détail, à vide si absent). */
  readonly targetName: string | null;
}

/**
 * Entrée du journal d'audit prête pour l'affichage : l'horodatage est
 * formaté côté serveur (locale de la requête), afin d'éviter toute
 * divergence d'hydratation entre le serveur et le client.
 */
export interface DisplayedAuditEntry extends UserAuditEntry {
  /** Horodatage formaté dans la langue active. */
  readonly createdAtLabel: string;
}
