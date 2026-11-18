/**
 * Server Action de bascule de la langue — `I18N-02`.
 *
 * ## Remplacement de `setLocale` (`next-intl/navigation`)
 *
 * `next-intl@4.15.1` **n'expose pas** de fonction `setLocale` : la version
 * installée ne fournit ni `createNavigation` avec redirection, ni helper
 * équivalent dans `next-intl/navigation`. Le helper présenté dans la
 * documentation comme « écrire la locale dans un cookie » n'existe pas dans
 * cette version.
 *
 * `setLocaleAction` est donc **notre** Server Action de bascule, écrite pour
 * le besoin applicatif :
 *
 *  1. elle **valide** la locale demandée (`selectLocale` → `normalizeLocale`) et
 *     **refuse** toute valeur non supportée : aucune locale arbitraire ne peut
 *     être injectée dans le cookie ;
 *  2. elle écrit le cookie `KWAME_LOCALE` **côté serveur** (`path=/`,
 *     `max-age` d'un an, `SameSite=Lax`, `httpOnly` — seule la lecture serveur
 *     est nécessaire, `src/i18n/active-locale.ts`) ;
 *  3. elle **invalide le cache de rendu** (`revalidatePath("/", "layout")`)
 *     afin que la bascule soit visible **immédiatement**, sans rechargement
 *     plein écran : le composant client `LanguageSwitcher` termine la mise à
 *     jour par `router.refresh()`.
 *
 * La langue n'étant **pas** portée par l'URL (voir `src/i18n/config.ts`), la
 * Server Action ne redirige pas : elle invalide le rendu courant.
 */

"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  LOCALE_COOKIE_MAX_AGE_SECONDS,
  LOCALE_COOKIE_NAME,
} from "./config";
import {
  selectLocale,
  type LocaleSelectionResult,
} from "./locale-action";

/**
 * Bascule la langue active de l'application.
 *
 * @param requested Locale demandée par l'utilisateur (`fr` ou `en`).
 * @returns Le résultat de la sélection : `ok = false` et
 *          `error = "unsupported-locale"` si la valeur demandée n'est pas
 *          supportée — dans ce cas, **aucun cookie n'est écrit**.
 */
// Le contrat des Server Actions impose une fonction `async` : l'écriture du
// cookie est pourtant synchrone (`cookies().set`), d'où la désactivation
// ponctuelle de `require-await` (la Server Action reste bien `async`).
// eslint-disable-next-line @typescript-eslint/require-await
export async function setLocaleAction(
  requested: string,
): Promise<LocaleSelectionResult> {
  const selection = selectLocale(requested);

  if (!selection.ok || selection.locale === null) {
    return selection;
  }

  cookies().set({
    name: LOCALE_COOKIE_NAME,
    value: selection.locale,
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    sameSite: "lax",
    httpOnly: true,
  });

  // Invalidation globale du rendu mis en cache : la nouvelle langue est
  // prise en compte par le prochain rendu serveur, sans rechargement de page.
  revalidatePath("/", "layout");

  return selection;
}
