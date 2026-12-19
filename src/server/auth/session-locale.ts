import { headers } from "next/headers";

import type { Locale } from "@/i18n/config";
import { setSessionLocaleProvider } from "@/i18n/session-locale";
import { hasLocaleCookie, writeLocaleCookie } from "@/lib/locale-cookie";

import { readSessionClaims } from "./session-token";

/**
 * Pont entre la session authentifiée et la résolution de la langue — `I18N-01`,
 * `I18N-02`.
 *
 * ## Le corollaire acté (arbitrage n° 19 / #20)
 *
 * À la connexion, le cookie `KWAME_LOCALE` est **amorcé** depuis
 * `User.language` — mais **uniquement si le cookie est absent** : un choix
 * explicite déjà posé par l'utilisateur (via le `LanguageSwitcher`) ne doit
 * jamais être écrasé par la langue de profil d'un autre utilisateur, sur un
 * poste de caisse partagé.
 *
 * Deux mécanismes complémentaires sont donc livrés :
 *
 *  1. {@link primeLocaleCookie} — amorçage du cookie au moment de la
 *     connexion (appelé depuis le callback `signIn` de la configuration
 *     Auth.js) ;
 *  2. {@link registerSessionLocaleProvider} — câblage du fournisseur de locale
 *     de session déjà livré par `src/i18n/session-locale.ts`, qui permet à
 *     `resolveActiveLocale()` de retomber sur `User.language` lorsqu'aucun
 *     cookie n'est présent.
 */

/**
 * Enregistre le fournisseur de locale de session.
 *
 * Le fournisseur lit le jeton de session de la requête courante (runtime
 * Node : `next/headers`) et renvoie la langue de profil de l'utilisateur
 * authentifié, ou `null` si aucune session n'est active.
 *
 * `headers()` est **asynchrone** en `next@16` (CDC `v2.30` § 4.2, Règle 1) :
 * le fournisseur l'attend. Le fournisseur reste **synchrone** du point de vue
 * de son installation (`setSessionLocaleProvider` est inchangé) — seule la
 * *lecture* des en-têtes est devenue asynchrone.
 *
 * L'enregistrement est **idempotent** : il peut être appelé plusieurs fois
 * (le module de configuration Auth.js est chargé à chaque requête serveur).
 */
export function registerSessionLocaleProvider(): void {
  setSessionLocaleProvider(async () => {
    const requestHeaders = await headers();
    const claims = await readSessionClaims({ headers: requestHeaders });

    return claims?.language ?? null;
  });
}

/**
 * Amorce le cookie de langue depuis la langue de profil de l'utilisateur.
 *
 * Le cookie n'est écrit que s'il est **absent** : un choix explicite de
 * langue posé par l'utilisateur est conservé.
 *
 * @param language Langue de profil (`User.language`).
 */
export async function primeLocaleCookie(language: Locale): Promise<void> {
  if (await hasLocaleCookie()) {
    return;
  }

  await writeLocaleCookie(language);
}
