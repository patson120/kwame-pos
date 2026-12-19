/**
 * Point d'injection de la **locale de session** (`User.language`).
 *
 * `User.language` (enum Prisma `Language { FR, EN }`) décrit la langue
 * personnelle du caissier ou de l'administrateur. C'est un **choix de profil**,
 * utilisé comme **défaut** : il pré-remplit la langue du poste de caisse et
 * sert de repli lorsque aucun choix explicite n'a été exprimé par
 * l'utilisateur.
 *
 * Il ne **prime jamais** sur le cookie `KWAME_LOCALE`, qui porte le **choix
 * explicite** posé par le `LanguageSwitcher` (`I18N-02`) : la bascule de langue
 * doit rester effective même si `User.language` est renseigné. L'ordre de
 * résolution complet (locale explicite → cookie → locale de session →
 * français) est défini dans `src/i18n/resolve.ts`.
 *
 * L'authentification est livrée en **P1.4** : à ce jour, aucun fournisseur
 * n'est enregistré et la résolution retombe donc sur le cookie puis sur le
 * français. P1.4 a deux choses à écrire — enregistrer un fournisseur, et
 * amorcer le cookie à la connexion :
 *
 * ```ts
 * import {setSessionLocaleProvider} from "@/i18n/session-locale";
 *
 * setSessionLocaleProvider(() => session?.user.language === "EN" ? "en" : "fr");
 * ```
 *
 * ## Corollaire à réaliser en P1.4
 *
 * À la connexion, P1.4 doit **amorcer** le cookie `KWAME_LOCALE` depuis
 * `User.language` (écriture serveur, via la même Server Action ou l'API de
 * session). Depuis la migration `next@16`, `cookies()` est **asynchrone**
 * (CDC `v2.30` § 4.2, Règle 1) : l'écriture est donc **attendue** —
 *
 * ```ts
 * import { cookies } from "next/headers";
 *
 * import {
 *   LOCALE_COOKIE_MAX_AGE_SECONDS,
 *   LOCALE_COOKIE_NAME,
 * } from "@/i18n/config";
 *
 * const cookieStore = await cookies();
 *
 * cookieStore.set({
 *   name: LOCALE_COOKIE_NAME,
 *   value: session.user.language === "EN" ? "en" : "fr",
 *   path: "/",
 *   maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
 *   sameSite: "lax",
 *   httpOnly: true,
 * });
 * ```
 *
 * (C'est exactement ce que fait le module livré `src/lib/locale-cookie.ts`,
 * via `writeLocaleCookie(locale)` — également asynchrone.)
 *
 * Le cookie devient alors le choix explicite de l'utilisateur pour la durée de
 * la session : sur un poste de caisse partagé, la langue du poste précédent
 * n'est pas héritée.
 *
 * Le module reste utilisable côté client : il ne dépend ni de `next/headers`
 * ni de Prisma.
 */

import type { Locale } from "./config";

/**
 * Fournisseur de locale de session.
 *
 * Renvoie `null` lorsqu'aucune session authentifiée n'est active (ou que la
 * session ne porte pas de préférence de langue).
 */
export type SessionLocaleProvider = () =>
  | Locale
  | null
  | undefined
  | Promise<Locale | null | undefined>;

let sessionLocaleProvider: SessionLocaleProvider | null = null;

/**
 * Enregistre le fournisseur de locale de session.
 *
 * @param provider Fournisseur à installer, ou `null` pour le retirer.
 */
export function setSessionLocaleProvider(provider: SessionLocaleProvider | null): void {
  sessionLocaleProvider = provider;
}

/**
 * Lit la locale de session fournie par le fournisseur enregistré.
 *
 * @returns La locale de session (**défaut de profil**), ou `null` si aucune
 *          session n'est active.
 */
export async function readSessionLocale(): Promise<Locale | null> {
  if (sessionLocaleProvider === null) {
    return null;
  }

  const locale = await sessionLocaleProvider();
  return locale ?? null;
}
