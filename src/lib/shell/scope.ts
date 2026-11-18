/**
 * Portée du **shell** applicatif — communication entre le middleware et le
 * layout racine.
 *
 * ## Pourquoi un en-tête de requête
 *
 * Le layout racine (`src/app/layout.tsx`) doit savoir s'il doit **habiller**
 * la page de la **charpente du shell** (barre latérale, navigation basse,
 * sélecteur de langue, bouton « Changer de caissier ») ou la laisser **nue**
 * (écrans d'authentification : connexion, changement de caissier, accès
 * refusé).
 *
 * Le layout racine ne connaît pas l'URL demandée ; le **middleware**, lui, la
 * connaît. Il publishes donc un en-tête de requête (`x-kwame-shell-scope`) que
 * le layout lit ensuite. La décision reste ainsi **côté serveur** : aucun
 * paramètre d'URL ne peut faire apparaître une zone sensible (`FCT-105`,
 * `SEC-05`).
 */

/** Nom de l'en-tête de requête publié par le middleware. */
export const SHELL_SCOPE_HEADER = "x-kwame-shell-scope";

/** Valeur : la page est rendue **hors shell** (écrans d'authentification). */
export const SHELL_SCOPE_BARE = "bare";

/** Valeur : la page est rendue **dans le shell** (application). */
export const SHELL_SCOPE_APP = "app";

/**
 * Routes rendues **hors shell**.
 *
 * Ce sont les trois routes du groupe `(auth)` : la connexion (avant toute
 * session), le changement de caissier (action ponctuelle) et l'accès refusé
 * (page 403 technique).
 */
export const SHELL_BARE_PATHS: readonly string[] = [
  "/login",
  "/switch-cashier",
  "/unauthorized",
];

/**
 * Indique si une route doit être rendue hors du shell.
 *
 * @param pathname Chemin de la requête (sans query string).
 * @returns `true` si la route est rendue hors shell.
 */
export function isShellBarePath(pathname: string): boolean {
  return SHELL_BARE_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}
