import { CredentialsSignin } from "next-auth";

/**
 * Erreurs d'authentification applicatives — `FCT-101`, `FCT-102`.
 *
 * Chaque erreur porte un **`code`** court, repris tel quel par le
 * `Server Action` qui intercepte l'échec et par l'interface, qui le traduit
 * via `src/lib/auth-messages.ts`.
 *
 * Les codes ne divulguent **aucune** information sensible : un échec de
 * connexion par e-mail est toujours rapporté comme `invalid-credentials`,
 * que l'adresse existe ou non.
 */

/** Format de saisie refusé (PIN mal formé, champ manquant). */
export class InvalidInputAuthError extends CredentialsSignin {
  constructor() {
    super();
    this.code = "invalid-input";
  }
}

/** Code PIN inconnu ou incorrect. */
export class InvalidPinAuthError extends CredentialsSignin {
  constructor() {
    super();
    this.code = "invalid-pin";
  }
}

/** Adresse e-mail ou mot de passe incorrect (message volontairement générique). */
export class InvalidCredentialsAuthError extends CredentialsSignin {
  constructor() {
    super();
    this.code = "invalid-credentials";
  }
}

/** Compte désactivé. */
export class InactiveAccountAuthError extends CredentialsSignin {
  constructor() {
    super();
    this.code = "inactive-account";
  }
}

/**
 * Trop de tentatives de connexion sur la fenêtre glissante.
 *
 * Le délai de réessai est transporté par l'erreur : il permet à l'interface
 * d'afficher un message précis (« Réessayez dans N secondes ») sans jamais
 * révéler si l'identifiant existe.
 */
export class RateLimitedAuthError extends CredentialsSignin {
  /** Secondes restantes avant la levée du blocage. */
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super();
    this.code = "rate-limited";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
