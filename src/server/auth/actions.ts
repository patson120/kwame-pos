"use server";

import { AuthError, CredentialsSignin } from "next-auth";

import { toAuthErrorCode } from "@/lib/auth-messages";

import type { AuthActionResult } from "./action-result";
import { auth, signIn, signOut } from "./config";
import {
  isValidEmail,
  isValidPin,
  normalizeEmail,
  sanitizeCallbackUrl,
} from "./credentials";
import { RateLimitedAuthError } from "./errors";

/**
 * Server Actions d'authentification — `FCT-101`, `FCT-102`, `FCT-103`,
 * `NFR-04`.
 *
 * ## Un seul chemin de vérification
 *
 * Les Server Actions ne **dupliquent pas** la vérification des identifiants :
 * elles valident le *format* de la saisie, puis délèguent la vérification au
 * fournisseur `Credentials` d'Auth.js via `signIn("credentials", …)`. Le
 * hachage bcrypt, le limiteur de tentatives et l'émission du jeton de session
 * ont donc **un seul** point d'implémentation.
 *
 * ## Le PIN en clair ne transite que d'ici vers le serveur
 *
 * Le PIN saisi sur le pavé tactile est transmis dans le `FormData` de la
 * Server Action ; il n'est **jamais** journalisé, stocké ni renvoyé dans une
 * réponse. Les réponses des Server Actions ne portent qu'un code d'erreur
 * applicatif (jamais le PIN, jamais le hachage).
 */

/**
 * Lit une valeur textuelle d'un `FormData`.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns La valeur, ou une chaîne vide si le champ est absent ou n'est pas
 *          textuel.
 */
function readFormValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Soumet les identifiants au fournisseur `Credentials`.
 *
 * En cas de succès, `signIn` émet la session (cookie JWT) puis **redirige**
 * l'utilisateur : la Server Action ne rend donc jamais la main dans ce cas.
 *
 * @param payload Identifiants à soumettre (`flow`, `pin` ou `email` +
 *                `password`, `redirectTo`).
 * @returns Le résultat de l'authentification.
 */
async function submitCredentials(
  payload: FormData,
): Promise<AuthActionResult> {
  try {
    // `signIn` redirige en cas de succès : la promesse est typée `void` pour
    // que le code suivant reste accessible au contrôle de flux.
    const pending: Promise<void> = signIn("credentials", payload);
    await pending;

    return { ok: true, code: null, retryAfterSeconds: null };
  } catch (error) {
    if (error instanceof CredentialsSignin) {
      const retryAfterSeconds =
        error instanceof RateLimitedAuthError ? error.retryAfterSeconds : null;

      return {
        ok: false,
        code: toAuthErrorCode(error.code),
        retryAfterSeconds,
      };
    }

    if (error instanceof AuthError) {
      return { ok: false, code: "unknown", retryAfterSeconds: null };
    }

    throw error;
  }
}

/**
 * Connexion caissier par code PIN — `FCT-101`, `FCT-106`.
 *
 * @param formData Données du formulaire (`pin`, `callbackUrl`).
 * @returns Le résultat de l'authentification.
 */
export async function signInWithPinAction(
  formData: FormData,
): Promise<AuthActionResult> {
  const pin = readFormValue(formData, "pin");

  if (!isValidPin(pin)) {
    return { ok: false, code: "invalid-input", retryAfterSeconds: null };
  }

  const payload = new FormData();
  payload.set("flow", "pin");
  payload.set("pin", pin);
  payload.set(
    "redirectTo",
    sanitizeCallbackUrl(readFormValue(formData, "callbackUrl")),
  );

  return submitCredentials(payload);
}

/**
 * Connexion administrateur par adresse e-mail et mot de passe — `FCT-102`.
 *
 * @param formData Données du formulaire (`email`, `password`, `callbackUrl`).
 * @returns Le résultat de l'authentification.
 */
export async function signInWithEmailAction(
  formData: FormData,
): Promise<AuthActionResult> {
  const email = normalizeEmail(readFormValue(formData, "email"));
  const password = readFormValue(formData, "password");

  if (!isValidEmail(email) || password.length === 0) {
    return { ok: false, code: "invalid-input", retryAfterSeconds: null };
  }

  const payload = new FormData();
  payload.set("flow", "email");
  payload.set("email", email);
  payload.set("password", password);
  payload.set(
    "redirectTo",
    sanitizeCallbackUrl(readFormValue(formData, "callbackUrl")),
  );

  return submitCredentials(payload);
}

/**
 * Bascule rapide de caissier — `FCT-103`.
 *
 * ## Aucun shift n'est touché
 *
 * Le shift de caisse appartient à l'enregistrement `Shift`, **pas** à la
 * session : la bascule ré-authentifie l'utilisateur et ré-émet le jeton de
 * session pour le nouveau caissier, sans lire, modifier ni clôturer le
 * moindre shift. La session de caisse reste ouverte, la caisse continue de
 * tourner.
 *
 * @param formData Données du formulaire (`pin`, `callbackUrl`).
 * @returns Le résultat de la bascule.
 */
export async function switchCashierAction(
  formData: FormData,
): Promise<AuthActionResult> {
  const session = await auth();

  if (!session?.user) {
    return { ok: false, code: "unauthenticated", retryAfterSeconds: null };
  }

  const pin = readFormValue(formData, "pin");

  if (!isValidPin(pin)) {
    return { ok: false, code: "invalid-input", retryAfterSeconds: null };
  }

  const payload = new FormData();
  payload.set("flow", "pin");
  payload.set("pin", pin);
  payload.set(
    "redirectTo",
    sanitizeCallbackUrl(readFormValue(formData, "callbackUrl")),
  );

  return submitCredentials(payload);
}

/**
 * Déconnexion — `NFR-04`.
 *
 * Le cookie de session est invalidé et l'utilisateur revient à l'écran de
 * connexion.
 */
export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}
