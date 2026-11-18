import { cookies } from "next/headers";

import {
  LOCALE_COOKIE_MAX_AGE_SECONDS,
  LOCALE_COOKIE_NAME,
  type Locale,
} from "@/i18n/config";

/**
 * Lecture et écriture du cookie de langue `KWAME_LOCALE` — `I18N-02`.
 *
 * ## Pourquoi ce module existe
 *
 * La cookie de langue est écrite **côté serveur** uniquement (le cookie est
 * `httpOnly` : le client ne doit pas pouvoir le modifier). Deux Writers
 * cohabitent dans l'application :
 *
 *  - la Server Action `setLocaleAction` (`src/i18n/actions.ts`) — choix
 *    **explicite** de l'utilisateur via le `LanguageSwitcher` ;
 *  - l'amorçage à la connexion (`src/server/auth/session-locale.ts`) — le
 *    cookie est initialisé depuis `User.language` **uniquement s'il est
 *    absent**, afin de ne jamais écraser un choix explicite déjà posé.
 *
 * Les deux écrivent donc **exactement les mêmes attributs** : ce module
 * factoringise l'écriture (`writeLocaleCookie`) et la lecture
 * (`readLocaleCookie` / `hasLocaleCookie`) afin qu'aucune des deux voies ne
 * diverge sur le nom, la durée de vie, le `path` ou les drapeaux de sécurité.
 *
 * Module **serveur uniquement** : il dépend de `next/headers`.
 */

/**
 * Indique si le cookie de langue est déjà présent sur la requête courante.
 *
 * @returns `true` si l'utilisateur a déjà exprimé un choix de langue.
 */
export function hasLocaleCookie(): boolean {
  return cookies().get(LOCALE_COOKIE_NAME) !== undefined;
}

/**
 * Lit la valeur brute du cookie de langue.
 *
 * @returns La valeur du cookie, ou `null` si le cookie est absent.
 */
export function readLocaleCookie(): string | null {
  return cookies().get(LOCALE_COOKIE_NAME)?.value ?? null;
}

/**
 * Écrit le cookie de langue — attributs identiques à ceux de la Server Action
 * `setLocaleAction`.
 *
 * @param locale Locale à écrire (`fr` ou `en`).
 */
export function writeLocaleCookie(locale: Locale): void {
  cookies().set({
    name: LOCALE_COOKIE_NAME,
    value: locale,
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    sameSite: "lax",
    httpOnly: true,
  });
}
