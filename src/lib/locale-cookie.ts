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
 * factorise l'écriture (`writeLocaleCookie`) et la lecture
 * (`hasLocaleCookie`) afin qu'aucune des deux voies ne diverge sur le nom,
 * la durée de vie, le `path` ou les drapeaux de sécurité.
 *
 * Module **serveur uniquement** : il dépend de `next/headers`.
 *
 * ## API de requête **asynchrone** (`next@16`)
 *
 * `cookies()` est **asynchrone** : la compatibilité synchrone de `next@15`
 * est retirée en 16 (CDC `v2.30` § 4.2, Règle 1 — « l'accès synchrone est
 * un **défaut de compilation**, jamais un comportement toléré »). Les deux
 * fonctions exportées sont donc **asynchrones**, et leurs appelants
 * les **`await`** — c'est le seul changement de comportement apporté par la
 * migration : la valeur retournée est identique.
 */

/**
 * Indique si le cookie de langue est déjà présent sur la requête courante.
 *
 * @returns `true` si l'utilisateur a déjà exprimé un choix de langue.
 */
export async function hasLocaleCookie(): Promise<boolean> {
  const cookieStore = await cookies();

  return cookieStore.get(LOCALE_COOKIE_NAME) !== undefined;
}

/**
 * Écrit le cookie de langue — attributs identiques à ceux de la Server Action
 * `setLocaleAction`.
 *
 * @param locale Locale à écrire (`fr` ou `en`).
 */
export async function writeLocaleCookie(locale: Locale): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set({
    name: LOCALE_COOKIE_NAME,
    value: locale,
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    sameSite: "lax",
    httpOnly: true,
  });
}
