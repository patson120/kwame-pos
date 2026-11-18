/**
 * Résolution de la locale — fonctions pures, testables sans contexte HTTP.
 *
 * Ordre de priorité (du plus prioritaire au moins prioritaire) :
 *
 *  1. **locale explicite** — fournie par l'appelant, par exemple
 *     `getTranslations({locale: "en"})`. Elle est utilisée pour les documents
 *     produits dans la langue du destinataire (reçu imprimé, message WhatsApp
 *     d'un client dont `preferredLang` vaut `EN`) — jamais la langue de
 *     l'interface (`I18N-03`, §13.2).
 *  2. **cookie de langue** — choix **explicite** de l'utilisateur, posé par
 *     le `LanguageSwitcher` et persistant d'une session à l'autre (`I18N-02`).
 *  3. **locale de session** — `User.language` de l'utilisateur authentifié ;
 *     alimentée en P1.4 via `src/i18n/session-locale.ts`. C'est un **défaut de
 *     profil**, jamais un remplacement du choix explicite.
 *  4. **français** — langue par défaut de l'application (`I18N-01`).
 *
 * ## Pourquoi le cookie passe **avant** la session (`I18N-02`)
 *
 * Le cookie `KWAME_LOCALE` porte le **choix explicite** de l'utilisateur :
 * l'action du `LanguageSwitcher` est immédiate et doit rester visible
 * (`I18N-02`, « bascule instantanée sans rechargement »). `User.language` est
 * un **choix de profil** : il sert de **défaut** — il pré-remplit la langue
 * d'un poste de caisse — et ne doit donc **jamais** neutraliser une bascule
 * faite dans l'interface. L'inverse rendrait la bascule inopérante pour
 * tout utilisateur dont `User.language` est renseigné.
 *
 * Corollaire à réaliser en **P1.4** (hors périmètre de ce sous-lot) : à la
 * connexion, le cookie `KWAME_LOCALE` est **amorcé** depuis `User.language`.
 * Le cookie devient alors le choix explicite de l'utilisateur pour la durée
 * de la session, et un poste de caisse partagé n'hérite pas de la langue du
 * poste précédent.
 */

import { defaultLocale, type Locale } from "./config";

/**
 * Normalise une valeur de locale potentiellement brute (cookie, en-tête, session).
 *
 * Accepte :
 *  - les codes exacts (`fr`, `en`) ;
 *  - les variantes de région (`fr-FR`, `en-GB`) dont la langue de base est
 *    supportée ;
 *  - les majuscules (`FR`, `EN`) — forme du `enum Language { FR, EN }` de
 *    Prisma (`User.language`).
 *
 * @returns La locale normalisée, ou `null` si la valeur n'est pas supportée.
 */
export function normalizeLocale(value: string | null | undefined): Locale | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const lowerCased = trimmed.toLowerCase();
  if (lowerCased === "fr" || lowerCased === "en") {
    return lowerCased;
  }

  const baseLanguage = lowerCased.split(/[-_]/)[0];
  if (baseLanguage === "fr" || baseLanguage === "en") {
    return baseLanguage;
  }

  return null;
}

/** Sources de résolution de la locale active. */
export interface LocaleResolutionSources {
  /** Locale fournie par l'appelant (`getTranslations({locale})`). */
  readonly explicitLocale?: string | null;
  /** Valeur brute du cookie de langue (choix explicite de l'utilisateur). */
  readonly cookieLocale?: string | null;
  /** Locale de session (`User.language`), déjà normalisée. */
  readonly sessionLocale?: Locale | null;
}

/**
 * Résout la locale active à partir de ses sources.
 *
 * Ordre de priorité : locale explicite → cookie (choix explicite) → locale de
 * session (défaut de profil) → français.
 *
 * Fonction **pure** : aucun accès au contexte de requête, afin d'être
 * testable unitairement et réutilisable côté serveur comme côté client.
 */
export function resolveLocale(sources: LocaleResolutionSources): Locale {
  const explicit = normalizeLocale(sources.explicitLocale);
  if (explicit !== null) {
    return explicit;
  }

  const fromCookie = normalizeLocale(sources.cookieLocale);
  if (fromCookie !== null) {
    return fromCookie;
  }

  if (sources.sessionLocale !== null && sources.sessionLocale !== undefined) {
    return sources.sessionLocale;
  }

  return defaultLocale;
}
