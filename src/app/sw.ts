/**
 * **Service Worker** de KWAMÉ POS — `FCT-901` et garde-fous §4.1 du CDC.
 *
 * ## Les 8 garde-fous, un par un
 *
 * | # | Garde-fou | Implémentation |
 * | :--- | :--- | :--- |
 * | 1 | **Précache limité au shell** | `precacheEntries` ne reçoit que le manifeste injecté au build : les chunks du client et les icônes d'installation. Aucun HTML de page métier n'est précaché (le HTML est produit par le serveur, l'application étant rendue dynamiquement). |
 * | 2 | **Navigation `NetworkFirst`, timeout 3 s, repli sur le shell `/pos` en cache** | Route `navigate` servie par `NetworkFirst` (`networkTimeoutSeconds: 3`) ; le gestionnaire d'erreur (`setCatchHandler`) retombe sur le shell `/pos` mis en cache (précache ou cache de navigation), sinon `503`. |
 * | 3 | **Écritures en `NetworkOnly`** | `POST`, `PUT`, `PATCH` et `DELETE` sont tous capturés par `NetworkOnly` : aucun cache, aucun réessai automatique, donc jamais de double encaissement. |
 * | 4 | **Données métier hors Service Worker** | Les API (`/api/**`), les payloads RSC et les préfetchs Next.js sont capturés par `NetworkOnly` : le Service Worker ne sert que la coquille, les données métier restent dans Dexie/IndexedDB (`P5`). |
 * | 5 | **Cache versionné par `buildId` + purge des anciens caches** | Toutes les caches portent le préfixe `kwame-<buildId>-` ; l'activation du Service Worker supprime les caches `kwame-*` qui ne sont plus ceux du build courant. |
 * | 6 | **Visuels 3D WebP : `CacheFirst`, 60 entrées, 30 jours, jamais précachés** | Route dédiée `.webp` en `CacheFirst` avec `ExpirationPlugin` (60 entrées / 30 jours) ; les visuels sont **exclus** du précache (`globPublicPatterns`). |
 * | 7 | **Manifest Android** | `start_url: "/pos"`, `display: "standalone"`, `theme_color` / `background_color` `#09090B`, icônes **PNG** 192/512 + `maskable` (voir `src/app/layout.tsx`). |
 * | 8 | **Build webpack** | `injectManifest` s'exécute pendant `next build` (webpack) ; Turbopack n'est jamais activé (`next.config.mjs`, scripts npm). |
 *
 * ## Le `buildId`
 *
 * La version du cache est l'identifiant de build de Next.js (`buildId`),
 * exposé au bundle par `env` (`next.config.mjs`) : un poste de caisse installé
 * ne conserve donc jamais un bundle périmé — le nouveau build change le nom
 * des caches, et l'ancien est purgé à l'activation.
 *
 * ## Typage
 *
 * Le projet n'embarque pas la bibliothèque de types « webworker » (incompatible
 * avec la bibliothèque « dom » du même programme TypeScript) : les quelques
 * members du `ServiceWorkerGlobalScope` utilisés ici sont donc déclarés
 * localement, de façon minimale et explicite.
 */

import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  cacheNames,
} from "serwist";
import type { PrecacheEntry, RuntimeCaching } from "serwist";

import {
  CACHE_PREFIX,
  NAVIGATION_CACHE_MAX_AGE_SECONDS,
  NAVIGATION_CACHE_MAX_ENTRIES,
  NAVIGATION_TIMEOUT_SECONDS,
  PURGE_NAVIGATION_CACHE_MESSAGE,
  SHELL_ROUTE,
  STATIC_CACHE_MAX_AGE_SECONDS,
  STATIC_CACHE_MAX_ENTRIES,
  WEBP_CACHE_MAX_ENTRIES,
  WEBP_CACHE_MAX_AGE_SECONDS,
} from "../lib/pwa/service-worker";

/**
 * Version du cache : l'identifiant de build de l'application.
 *
 * La valeur est injectée dans le bundle au build (`env` de Next.js, inlining
 * par `DefinePlugin`) : elle est donc directement lisible dans le Service
 * Worker compilé.
 */
function readBuildId(): string {
  try {
    return process.env.NEXT_PUBLIC_BUILD_ID ?? "0";
  } catch {
    // L'identifiant de build n'a pas été injecté : le cache reste
    // fonctionnel, mais il n'est plus versionné.
    return "0";
  }
}

const BUILD_ID: string = readBuildId();

/** Cache des navigations (HTML du shell), versionné par `buildId`. */
const NAVIGATION_CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}-navigations`;

/** Cache des visuels 3D WebP, versionné par `buildId`. */
const WEBP_CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}-visuals`;

/** Cache des ressources statiques non précachées, versionné par `buildId`. */
const STATIC_CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}-assets`;

/** Entrées du manifeste de précache, injectées par le plugin au build. */
type PrecacheManifest = (PrecacheEntry | string)[] | undefined;

/** Événement prolongable du Service Worker (activation). */
interface ExtendableWorkerEvent {
  /** Prolonge la durée de vie de l'événement. */
  waitUntil(promise: Promise<unknown>): void;
}

/** Événement de message reçu par le Service Worker. */
interface MessageWorkerEvent extends ExtendableWorkerEvent {
  /** Charge utile du message. */
  readonly data: unknown;
}

/** Members du `ServiceWorkerGlobalScope` utilisés par ce fichier. */
interface ServiceWorkerScope {
  /** Manifeste de précache injecté au build. */
  readonly __SW_MANIFEST?: PrecacheManifest;
  /** Activation immédiate du nouveau Service Worker. */
  skipWaiting(): Promise<void>;
  /** Clients contrôlés par le Service Worker. */
  readonly clients: { claim(): Promise<void> };
  /** Écoute d'un événement du Service Worker. */
  addEventListener(
    type: "activate",
    listener: (event: ExtendableWorkerEvent) => void,
  ): void;
  /** Écoute d'un message. */
  addEventListener(
    type: "message",
    listener: (event: MessageWorkerEvent) => void,
  ): void;
}

declare const self: ServiceWorkerScope;

/**
 * Stratégies de cache à l'exécution — garde-fous §4.1 n° 2, 3, 4 et 6.
 *
 * L'ordre est significatif : la **première** règle satisfaite l'emporte.
 */
const RUNTIME_CACHING: readonly RuntimeCaching[] = [
  // §4.1 n° 3 — écritures (Server Actions, POST) : jamais de cache, jamais
  // de réessai automatique. Un double encaissement est impossible.
  { method: "POST", matcher: /.*/i, handler: new NetworkOnly() },
  { method: "PUT", matcher: /.*/i, handler: new NetworkOnly() },
  { method: "PATCH", matcher: /.*/i, handler: new NetworkOnly() },
  { method: "DELETE", matcher: /.*/i, handler: new NetworkOnly() },

  // §4.1 n° 4 — données métier : jamais servies par le Service Worker.
  {
    matcher: ({ url, sameOrigin }) =>
      sameOrigin && url.pathname.startsWith("/api/"),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ request, sameOrigin }) =>
      sameOrigin && request.headers.get("RSC") === "1",
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ request, sameOrigin }) =>
      sameOrigin && request.headers.get("Next-Router-Prefetch") === "1",
    handler: new NetworkOnly(),
  },

  // §4.1 n° 2 — navigation : `NetworkFirst`, timeout 3 s, repli sur le shell.
  {
    matcher: ({ request }) => request.mode === "navigate",
    handler: new NetworkFirst({
      cacheName: NAVIGATION_CACHE_NAME,
      networkTimeoutSeconds: NAVIGATION_TIMEOUT_SECONDS,
      plugins: [
        new ExpirationPlugin({
          maxEntries: NAVIGATION_CACHE_MAX_ENTRIES,
          maxAgeSeconds: NAVIGATION_CACHE_MAX_AGE_SECONDS,
          maxAgeFrom: "last-used",
        }),
      ],
    }),
  },

  // §4.1 n° 6 — visuels 3D WebP : `CacheFirst`, 60 entrées, 30 jours.
  {
    matcher: ({ url }) => url.pathname.endsWith(".webp"),
    handler: new CacheFirst({
      cacheName: WEBP_CACHE_NAME,
      plugins: [
        new ExpirationPlugin({
          maxEntries: WEBP_CACHE_MAX_ENTRIES,
          maxAgeSeconds: WEBP_CACHE_MAX_AGE_SECONDS,
          maxAgeFrom: "last-used",
        }),
      ],
    }),
  },

  // Ressources statiques servies par le serveur mais non précachées
  // (polices, images PNG, feuilles de style CDN éventuelles).
  {
    matcher: ({ request, sameOrigin }) =>
      sameOrigin &&
      (request.destination === "font" ||
        request.destination === "image" ||
        request.destination === "style"),
    handler: new CacheFirst({
      cacheName: STATIC_CACHE_NAME,
      plugins: [
        new ExpirationPlugin({
          maxEntries: STATIC_CACHE_MAX_ENTRIES,
          maxAgeSeconds: STATIC_CACHE_MAX_AGE_SECONDS,
          maxAgeFrom: "last-used",
        }),
      ],
    }),
  },

  // Tout le reste : réseau direct, sans mise en cache.
  { method: "GET", matcher: /.*/i, handler: new NetworkOnly() },
];

const serwist = new Serwist({
  // §4.1 n° 1 — le manifeste de précache est injecté par le plugin au build :
  // il ne contient que les chunks du client et les icônes d'installation.
  precacheEntries: self.__SW_MANIFEST,
  // §4.1 n° 5 — toutes les caches du Service Worker portent le `buildId`.
  cacheId: `${CACHE_PREFIX}${BUILD_ID}`,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [...RUNTIME_CACHING],
});

/**
 * Caches autorisés pour le build courant.
 *
 * Toute cache `kwame-*` absente de cette liste appartient à un build
 * antérieur : elle est purgée à l'activation (§4.1 n° 5).
 */
const CURRENT_CACHES: ReadonlySet<string> = new Set([
  cacheNames.precache,
  NAVIGATION_CACHE_NAME,
  WEBP_CACHE_NAME,
  STATIC_CACHE_NAME,
]);

/**
 * Purge les caches des builds antérieurs — garde-fou §4.1 n° 5.
 *
 * Seules les caches préfixées par `kwame-` sont considérées : le Service
 * Worker ne touche jamais au cache d'une autre application hébergée sur la
 * même origine.
 */
async function purgeOutdatedCaches(): Promise<void> {
  const names = await caches.keys();

  await Promise.all(
    names
      .filter(
        (name) => name.startsWith(CACHE_PREFIX) && !CURRENT_CACHES.has(name),
      )
      .map(async (name) => {
        await caches.delete(name);
      }),
  );
}

/**
 * Retrouve le shell mis en cache — garde-fou §4.1 n° 2.
 *
 * Deux sources sont consultées, dans cet ordre :
 *
 *  1. le **précache** (clé de cache versionnée par le `buildId`) ;
 *  2. le **cache de navigation** (HTML servi précédemment par le serveur).
 *
 * @returns La réponse du shell, ou `null` si aucun shell n'est disponible.
 */
async function findCachedShell(): Promise<Response | null> {
  const precacheKey = serwist.getPrecacheKeyForUrl(SHELL_ROUTE);

  if (precacheKey !== undefined) {
    const precached = await caches.match(precacheKey);

    if (precached !== undefined) {
      return precached;
    }
  }

  const cachedNavigation = await caches.match(SHELL_ROUTE);

  return cachedNavigation ?? null;
}

serwist.setCatchHandler(async ({ request }) => {
  if (request.destination === "document") {
    const shell = await findCachedShell();

    if (shell !== null) {
      return shell;
    }
  }

  // Aucun shell disponible (route `/pos` non encore livrée) : le Service
  // Worker répond explicitement, plutôt que de laisser la requête échouer.
  return new Response(null, {
    status: 503,
    statusText: "Service Unavailable",
    headers: { "Retry-After": "30" },
  });
});

self.addEventListener("activate", (event) => {
  event.waitUntil(purgeOutdatedCaches());
});

self.addEventListener("message", (event) => {
  if (event.data === PURGE_NAVIGATION_CACHE_MESSAGE) {
    event.waitUntil(caches.delete(NAVIGATION_CACHE_NAME));
  }
});

serwist.addEventListeners();
