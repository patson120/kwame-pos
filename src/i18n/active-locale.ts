/**
 * Résolution de la langue active côté serveur — **point d'injection unique**.
 *
 * `resolveActiveLocale()` est la **seule** fonction qui décide de la langue
 * d'une requête. Toute la chaîne i18n y passe :
 *
 * ```
 *  cookie (KWAME_LOCALE)    ─┐  choix explicite de l'utilisateur
 *  session (User.language)  ─┼─► resolveActiveLocale() ─► locale + messages
 *  défaut : français         ─┘  (ni cookie, ni profil)
 * ```
 *
 * ## Lecture du cookie — discipline d'implémentation
 * (point de validation n° 17, ④ — en attente d'arbitrage)
 *
 * La lecture du cookie se fait via `cookies()` de `next/headers` et **uniquement
 * ici** : aucun composant, aucune page, aucune Server Action ne lit
 * `KWAME_LOCALE` directement. C'est cette discipline qui permet de changer un
 * jour la source de la langue (en-tête injecté par le middleware de P1.4,
 * par exemple) sans toucher au reste du code.
 *
 * `cookies()` est **asynchrone** en `next@16` (CDC `v2.30` § 4.2, Règle 1) :
 * `resolveActiveLocale()` l'attend — sa signature était déjà `async` avant la
 * migration, donc **aucun appelant** n'a eu à changer.
 *
 * La **seule** écriture du cookie est effectuée par la Server Action
 * `setLocaleAction` (`src/i18n/actions.ts`), côté serveur.
 *
 * La langue de session (`User.language`) est lue via le fournisseur enregistré
 * dans `src/i18n/session-locale.ts` : tant que l'authentification (P1.4) n'est
 * pas livrée, ce fournisseur est absent et la résolution retombe sur le cookie
 * puis sur le français.
 *
 * Conséquence assumée : la lecture des cookies rend le rendu **dynamique**
 * (voir `export const dynamic = "force-dynamic"` dans `src/app/layout.tsx`).
 */

import { cookies } from "next/headers";

import { LOCALE_COOKIE_NAME, type Locale } from "./config";
import { resolveLocale } from "./resolve";
import { readSessionLocale } from "./session-locale";

/**
 * Détermine la langue active de la requête courante.
 *
 * Ordre de priorité : cookie de langue (choix explicite, `I18N-02`) → locale
 * de session (`User.language`, défaut de profil — P1.4) → français (langue par
 * défaut, `I18N-01`).
 */
export async function resolveActiveLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get(LOCALE_COOKIE_NAME)?.value ?? null;
  const sessionLocale = await readSessionLocale();

  return resolveLocale({ cookieLocale, sessionLocale });
}
