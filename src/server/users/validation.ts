import {
  isValidEmail,
  isValidPasswordShape,
  isValidPin,
  normalizeEmail,
  MIN_PASSWORD_LENGTH,
  PIN_MAX_LENGTH,
  PIN_MIN_LENGTH,
} from "@/server/auth/credentials";
import { APP_ROLES, type AppRole } from "@/server/auth/permissions";
import type { UserErrorCode } from "@/lib/user-messages";

/**
 * Validation des données d'un compte utilisateur — `FCT-107`, `FCT-108`,
 * `FCT-109`.
 *
 * Module **pur** : aucune base de données, aucun hachage, aucun effet de bord.
 * Toutes les règles de saisie sont donc concentrées ici et **vérifiées côté
 * serveur** : l'interface ne fait que refléter les messages d'erreur renvoyés
 * par la Server Action.
 *
 * ## Règles appliquées
 *
 * | Champ | Règle |
 * | :--- | :--- |
 * | Nom | 2 à 80 caractères, au moins une lettre |
 * | E-mail | facultatif, format contrôlé, normalisé en minuscules, **unique** |
 * | Téléphone | facultatif, 6 à 20 caractères (`+`, chiffres, espaces, `.`, `-`, `(`, `)`) |
 * | Rôle | `ADMIN`, `MANAGER` ou `CASHIER` |
 * | Langue | `FR` ou `EN` |
 * | PIN | 4 à 6 chiffres (`FCT-108`) |
 * | Mot de passe | au moins 8 caractères (`FCT-109`), réservé à `ADMIN`/`MANAGER` |
 */

/** Langues de profil acceptées (`FCT-107`). */
export const USER_LANGUAGES = ["FR", "EN"] as const;

/** Langue de profil acceptée. */
export type UserLanguage = (typeof USER_LANGUAGES)[number];

/** Longueur maximale du nom d'un compte. */
export const NAME_MAX_LENGTH = 80;

/** Longueur minimale du nom d'un compte. */
export const NAME_MIN_LENGTH = 2;

/** Motif d'un nom : au moins une lettre (accentuée ou non). */
const LETTER_PATTERN = /\p{L}/u;

/** Motif d'un numéro de téléphone. */
const PHONE_PATTERN = /^\+?[0-9][0-9\s().-]{4,19}$/;

/**
 * Vérifie qu'une valeur est une langue de profil supportée.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est `FR` ou `EN`.
 */
export function isUserLanguage(value: unknown): value is UserLanguage {
  return (
    typeof value === "string" &&
    (USER_LANGUAGES as readonly string[]).includes(value)
  );
}

/**
 * Vérifie qu'une valeur est un rôle applicatif connu.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est l'un des trois rôles de `FCT-104`.
 */
export function isUserRole(value: unknown): value is AppRole {
  return (
    typeof value === "string" && (APP_ROLES as readonly string[]).includes(value)
  );
}

/**
 * Saisie brute d'un compte, telle que reçue d'un formulaire.
 */
export interface RawUserInput {
  /** Nom complet saisi. */
  readonly name: string;
  /** Adresse e-mail saisie (peut être vide). */
  readonly email: string;
  /** Numéro de téléphone saisi (peut être vide). */
  readonly phone: string;
  /** Rôle saisi. */
  readonly role: string;
  /** Langue saisie. */
  readonly language: string;
  /** Code PIN saisi (jamais journalisé, jamais renvoyé). */
  readonly pin: string;
  /** Mot de passe saisi (jamais journalisé, jamais renvoyé). */
  readonly password: string;
}

/**
 * Données de profil normalisées, prêtes pour la persistance.
 */
export interface NormalizedUserProfile {
  /** Nom complet normalisé (espaces de début et de fin retirés). */
  readonly name: string;
  /**
   * Adresse e-mail normalisée, ou `null` lorsque le compte n'en a pas.
   *
   * `User.email` est `String? @unique` : un compte sans e-mail doit être
   * enregistré avec `null` — **jamais** la chaîne vide, qui violerait
   * l'unicité (deux comptes sans e-mail ne pourraient pas coexister).
   */
  readonly email: string | null;
  /** Numéro de téléphone normalisé, ou `null`. */
  readonly phone: string | null;
  /** Rôle validé. */
  readonly role: AppRole;
  /** Langue validée. */
  readonly language: UserLanguage;
}

/**
 * Résultat de la validation du profil d'un compte.
 */
export type ProfileValidationResult =
  | { readonly ok: true; readonly value: NormalizedUserProfile }
  | { readonly ok: false; readonly code: UserErrorCode };

/**
 * Valide et normalise les données de profil d'un compte.
 *
 * @param input Saisie brute du formulaire.
 * @returns Le profil normalisé, ou le code d'erreur correspondant.
 */
export function validateUserProfile(input: RawUserInput): ProfileValidationResult {
  const name = input.name.trim();

  if (
    name.length < NAME_MIN_LENGTH ||
    name.length > NAME_MAX_LENGTH ||
    !LETTER_PATTERN.test(name)
  ) {
    return { ok: false, code: "invalid-name" };
  }

  const rawEmail = input.email.trim();

  if (rawEmail.length > 0 && !isValidEmail(rawEmail)) {
    return { ok: false, code: "invalid-email" };
  }

  const email = rawEmail.length > 0 ? normalizeEmail(rawEmail) : null;

  const rawPhone = input.phone.trim();

  if (rawPhone.length > 0 && !PHONE_PATTERN.test(rawPhone)) {
    return { ok: false, code: "invalid-phone" };
  }

  const phone = rawPhone.length > 0 ? rawPhone : null;

  if (!isUserRole(input.role)) {
    return { ok: false, code: "invalid-role" };
  }

  if (!isUserLanguage(input.language)) {
    return { ok: false, code: "invalid-language" };
  }

  return {
    ok: true,
    value: { name, email, phone, role: input.role, language: input.language },
  };
}

/**
 * Vérifie qu'un code PIN respecte le format attendu — `FCT-108`.
 *
 * @param pin Code PIN saisi.
 * @returns `true` si le PIN compte 4 à 6 chiffres.
 */
export function isValidUserPin(pin: string): boolean {
  return isValidPin(pin.trim());
}

/**
 * Vérifie qu'un mot de passe respecte la politique minimale — `FCT-109`.
 *
 * @param password Mot de passe saisi.
 * @returns `true` si le mot de passe compte au moins 8 caractères.
 */
export function isValidUserPassword(password: string): boolean {
  return isValidPasswordShape(password);
}

/**
 * Détermine si un rôle peut disposer d'un mot de passe — `FCT-109`.
 *
 * Le mot de passe (connexion administrateur) est réservé aux rôles `ADMIN`
 * et `MANAGER` : un `CASHIER` se connecte par code PIN.
 *
 * @param role Rôle du compte.
 * @returns `true` si le rôle accepte un mot de passe.
 */
export function roleAcceptsPassword(role: AppRole): boolean {
  return role === "ADMIN" || role === "MANAGER";
}

/**
 * Bornes de saisie exposées à l'interface (indices sous les champs).
 */
export const USER_INPUT_BOUNDS = {
  /** Longueur minimale du code PIN. */
  pinMinLength: PIN_MIN_LENGTH,
  /** Longueur maximale du code PIN. */
  pinMaxLength: PIN_MAX_LENGTH,
  /** Longueur minimale du mot de passe. */
  passwordMinLength: MIN_PASSWORD_LENGTH,
} as const;

/**
 * Paramètres de la règle « mot de passe obligatoire » — `FCT-109`.
 */
export interface PasswordUpdateParams {
  /** Rôle **cible** du compte après la modification. */
  readonly targetRole: AppRole;
  /** `true` si le compte possède déjà un mot de passe. */
  readonly accountHasPassword: boolean;
  /** Mot de passe saisi dans la même action de modification (éventuellement vide). */
  readonly submittedPassword: string;
}

/**
 * Résultat de la règle « mot de passe obligatoire ».
 */
export type PasswordUpdateResult =
  | { readonly ok: true; readonly passwordToSet: string | null }
  | { readonly ok: false; readonly code: UserErrorCode };

/**
 * Détermine le mot de passe à enregistrer lors d'une modification de compte —
 * `FCT-109`.
 *
 * ## Règle
 *
 * Les rôles `ADMIN` et `MANAGER` se connectent **par e-mail et mot de passe** :
 * un compte de ce rôle **sans mot de passe** est dans un état incohérent (il
 * ne peut pas se connecter par e-mail) et la promotion d'un `CASHIER` vers l'un
 * de ces rôles crée précisément cet état.
 *
 * La règle est donc la suivante :
 *
 * - si le rôle cible **accepte** un mot de passe et que le compte n'en
 *   possède pas, le mot de passe est **exigé dans la même action** ; son
 *   absence fait échouer la modification (`password-required`) ;
 * - si le compte possède **déjà** un mot de passe, le mot de passe ne se
 *   modifie **que** via l'action dédiée « Réinitialiser le mot de passe » :
 *   une valeur éventuellement transmise avec la modification est **ignorée** ;
 * - si le rôle cible n'accepte pas de mot de passe (`CASHIER`), aucun mot de
 *   passe n'est enregistré.
 *
 * Module **pur** : la décision est prise sans base de données, et le refus est
 * ainsi décidé **côté serveur** — l'interface n'est qu'un reflet.
 *
 * @param params Paramètres de la règle.
 * @returns Le mot de passe à enregistrer (`null` si aucun n'est à écrire),
 *          ou le code d'erreur du refus.
 */
export function resolvePasswordUpdate(
  params: PasswordUpdateParams,
): PasswordUpdateResult {
  if (!roleAcceptsPassword(params.targetRole)) {
    return { ok: true, passwordToSet: null };
  }

  if (params.accountHasPassword) {
    return { ok: true, passwordToSet: null };
  }

  if (params.submittedPassword.length === 0) {
    return { ok: false, code: "password-required" };
  }

  if (!isValidUserPassword(params.submittedPassword)) {
    return { ok: false, code: "invalid-password" };
  }

  return { ok: true, passwordToSet: params.submittedPassword };
}
