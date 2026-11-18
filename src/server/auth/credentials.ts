/**
 * Validation des identifiants de connexion — `FCT-101`, `FCT-102`, `FCT-106`.
 *
 * Module **pur** : aucune base de données, aucun hachage, aucun effet de
 * bord. Il Concentre les **formats** acceptés par l'application, afin que la
 * Server Action, le fournisseur `Credentials` et le pavé tactile appliquent
 * exactement la même règle.
 *
 * ## PIN — `FCT-101` / `FCT-106`
 *
 * Le PIN est une suite de **4 à 6 chiffres**. Il n'est jamais stocké en
 * clair : seul son hachage bcrypt (`User.pinCode`) est persisté. La
 * validation du format est faite **côté serveur** (la seule barrière
 * fiable) ; le pavé tactile ne fait que limiter la saisie à 6 chiffres.
 */

/** Longueur minimale d'un code PIN. */
export const PIN_MIN_LENGTH = 4;

/** Longueur maximale d'un code PIN. */
export const PIN_MAX_LENGTH = 6;

/** Longueur minimale d'un mot de passe (politique minimale, `FCT-102`). */
export const MIN_PASSWORD_LENGTH = 8;

/** Motif strict d'un code PIN : 4 à 6 chiffres, sans séparateur. */
export const PIN_PATTERN = /^\d{4,6}$/;

/** Motif minimal d'une adresse e-mail (contrôle de forme, pas de RFC complet). */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Flux de connexion gérés par le fournisseur `Credentials`. */
export type SignInFlow = "pin" | "email";

/**
 * Vérifie qu'une valeur est un code PIN au format attendu.
 *
 * @param value Valeur saisie.
 * @returns `true` si la valeur est une suite de 4 à 6 chiffres.
 */
export function isValidPin(value: string): boolean {
  return PIN_PATTERN.test(value);
}

/**
 * Vérifie qu'une valeur a la forme d'une adresse e-mail.
 *
 * @param value Valeur saisie.
 * @returns `true` si la valeur ressemble à une adresse e-mail.
 */
export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value);
}

/**
 * Vérifie qu'un mot de passe respecte la politique minimale.
 *
 * La politique est volontairement minimale : **8 caractères minimum**. Elle est
 * exposée dans l'interface (indice sous le champ) et vérifiée à la saisie.
 *
 * @param value Valeur saisie.
 * @returns `true` si le mot de passe respecte la politique.
 */
export function isValidPasswordShape(value: string): boolean {
  return value.length >= MIN_PASSWORD_LENGTH;
}

/**
 * Lit le flux de connexion demandé.
 *
 * @param value Valeur brute du champ `flow`.
 * @returns Le flux demandé, ou `null` si la valeur est inconnue.
 */
export function parseSignInFlow(value: unknown): SignInFlow | null {
  if (value === "pin" || value === "email") {
    return value;
  }

  return null;
}

/**
 * Normalise une adresse e-mail saisie (casse et espaces superflus).
 *
 * @param value Valeur brute saisie.
 * @returns L'adresse normalisée.
 */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Assainit une URL de retour (`callbackUrl`).
 *
 * Seules les URL **internes** sont acceptées : le chemin doit commencer par
 * `/` et ne pas commencer par `//` (protocole relatif), afin d'empêcher toute
 * redirection ouverte vers un site tiers.
 *
 * @param value Valeur brute reçue (query string ou champ de formulaire).
 * @returns Le chemin interne retenu, ou `/` par défaut.
 */
export function sanitizeCallbackUrl(value: string | null | undefined): string {
  if (typeof value !== "string") {
    return "/";
  }

  const trimmed = value.trim();

  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }

  return trimmed;
}
