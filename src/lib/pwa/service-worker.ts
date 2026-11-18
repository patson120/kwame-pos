/**
 * Constantes partagées du **Service Worker** — garde-fous §4.1 du CDC.
 *
 * Ce module est **pur** (aucune dépendance, aucun effet de bord) : il est
 * importé à la fois par le Service Worker lui-même (`app/sw.ts`) et par la
 * configuration de build (`src/app/serwist.ts`), de sorte que les valeurs
 * appliquées ne puissent pas diverger.
 */

/** Préfixe de tous les caches du Service Worker (garde-fou §4.1 n° 5). */
export const CACHE_PREFIX = "kwame-";

/**
 * Route **shell** de repli hors ligne (garde-fou §4.1 n° 2).
 *
 * Le CDC impose que la navigation hors ligne retombe sur l'écran de caisse
 * (`/pos`). La route est livrée par la phase 3 (`P3.1`) : tant qu'elle
 * n'existe pas, le Service Worker ne trouve aucun shell en cache et répond
 * `503` (voir `app/sw.ts`).
 */
export const SHELL_ROUTE = "/pos";

/** Timeout réseau de la navigation, en secondes (garde-fou §4.1 n° 2). */
export const NAVIGATION_TIMEOUT_SECONDS = 3;

/** Nombre maximal de navigations conservées en cache (garde-fou §4.1 n° 2). */
export const NAVIGATION_CACHE_MAX_ENTRIES = 16;

/** Durée de vie d'une navigation en cache, en secondes (24 h). */
export const NAVIGATION_CACHE_MAX_AGE_SECONDS = 24 * 60 * 60;

/**
 * Nombre maximal de visuels 3D **WebP** conservés (garde-fou §4.1 n° 6).
 *
 * Le CDC fixe une valeur « ≈ 60 » : les visuels ne sont jamais précachés et
 * le cache est donc borné pour ne pas saturer le stockage du smartphone.
 */
export const WEBP_CACHE_MAX_ENTRIES = 60;

/** Durée de vie d'un visuel 3D WebP en cache, en secondes (30 jours). */
export const WEBP_CACHE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

/** Nombre maximal de ressources statiques non précachées. */
export const STATIC_CACHE_MAX_ENTRIES = 64;

/** Durée de vie d'une ressource statique non précachée, en secondes (7 jours). */
export const STATIC_CACHE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

/**
 * Message émis par le client pour **purger les navigations en cache**.
 *
 * La purge est déclenchée à la déconnexion : le poste de caisse est partagé
 * entre plusieurs caissiers, le HTML mis en cache ne doit donc pas survivre
 * au changement de session.
 */
export const PURGE_NAVIGATION_CACHE_MESSAGE = "KWAME_PURGE_NAVIGATION_CACHE";
