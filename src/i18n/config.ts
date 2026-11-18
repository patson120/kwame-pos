/**
 * Configuration i18n du projet — `I18N-01`.
 *
 * - **Français (défaut) + Anglais** : les deux locales supportées sont figées
 *   ici ; aucune autre locale ne peut être demandée par l'URL, le cookie ou la
 *   session.
 * - La langue active est résolue par **cookie** (persistance entre les
 *   sessions et les redémarrages) avec repli sur le français ; le point
 *   d'injection de la langue de session (`User.language`) est documenté dans
 *   `src/i18n/session-locale.ts`.
 *
 * ## Choix technique de routage (point de validation n° 17, ① — en attente
 * d'arbitrage)
 *
 * La langue **n'est pas portée par l'URL** :
 *
 *  - **aucun segment `[locale]`** n'existe dans l'arbre de routes (`src/app/`) ;
 *  - **aucun middleware i18n** n'est installé — `next-intl/navigation` n'est pas
 *    utilisé, et le middleware de `src/middleware.ts` reste entièrement
 *    réservé à l'authentification et aux rôles (sous-lot **P1.4**) ;
 *  - les routes publiques restent stables : `/`, `/pos`, `/inventory`, `/login`…
 *
 * Ce point est un **choix technique** du sous-lot, **soumis à validation
 * humaine** : il n'a pas encore été arbitré. Il est justifié par la
 * préservation du routage prévu par le CDC (§1.5, §1.6) et par la liberté
 * laissée au middleware d'authentification, qui reste exempt de toute
 * logique de langue.
 *
 * Conséquence assumée : la même URL est rendue dans la langue active du
 * poste de caisse (cookie `KWAME_LOCALE` — choix explicite — puis
 * `User.language` de la session — défaut de profil).
 *
 * La bascule de langue est réalisée par la Server Action
 * `setLocaleAction` (`src/i18n/actions.ts`), qui écrit le cookie **côté
 * serveur** puis invalide le cache de rendu.
 */

/** Locales supportées par l'application (ordre d'affichage du sélecteur). */
export const locales = ["fr", "en"] as const;

/** Locale supportée. */
export type Locale = (typeof locales)[number];

/** Locale par défaut de l'application : le français (`I18N-01`). */
export const defaultLocale: Locale = "fr";

/** Nom du cookie de persistance de la langue active. */
export const LOCALE_COOKIE_NAME = "KWAME_LOCALE";

/**
 * Durée de vie du cookie de langue (un an).
 *
 * La préférence de langue est conservée au-delà de la session : le CDC exige
 * une bascule instantanée et persistante (`I18N-02`), y compris après un
 * redémarrage du poste de caisse.
 */
export const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/**
 * Teste si une valeur est une locale supportée.
 *
 * Le test est **exact** (comparaison stricte) : les valeurs venues du cookie
 * ou d'une session sont normalisées au préalable par
 * {@link import("./resolve").normalizeLocale}.
 */
export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" &&
    (locales as readonly string[]).includes(value)
  );
}
