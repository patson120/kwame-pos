/**
 * Configuration **Serwist** du projet — `FCT-901`, garde-fous §4.1 du CDC.
 *
 * ## Source de vérité
 *
 * Les options de build sont décrites dans `src/app/serwist.json` (format
 * **JSON**, lisible par `next.config.mjs` **et** par TypeScript) ; ce module
 * les expose sous forme **typée** et centralise les constantes partagées avec
 * le Service Worker (`src/lib/pwa/service-worker.ts`).
 *
 * Pourquoi un fichier JSON et non un module TypeScript : `next.config.mjs` est
 * chargé par **Node** (Node 20 dans ce projet), qui ne sait pas importer un
 * module TypeScript. Le JSON est donc l'unique format lisible par les deux
 * mondes — il n'existe ainsi **qu'une seule source de vérité**.
 *
 * ## Emplacement du Service Worker
 *
 * Le Service Worker est écrit dans `src/app/sw.ts` et **non** dans `app/sw.ts`
 * : `next@16.4.6` recherche le dossier `app` **à la racine du projet avant**
 * `src/app` (`findDir`, dans
 * `node_modules/next/dist/lib/find-pages-dir.js:30-38` — « prioritize
 * ./${name} over ./src/${name} », ligne 31 ; le comportement est **inchangé**
 * par rapport à `next@14.2.35`). Un dossier
 * `app/` à la racine — même ne contenant que le Service Worker — prendrait
 * donc la place de `src/app/` et **supprimerait toutes les routes App
 * Router** de l'application. Le fichier vit donc à côté des layouts, dans le
 * dossier `src/app` déjà retenu par Next.
 *
 * ## Stratégie : `injectManifest`
 *
 * Le Service Worker est **compilé** au moment du build (`injectManifest`), et
 * non généré par un modèle (`generateSW`) : le développeur contrôle ainsi
 * précisément ce qui est précaché — exigence structurante du garde-fou §4.1
 * n° 1 (« précache limité au shell »).
 *
 * ## Lecture des options
 *
 * | Option | Valeur | Justification |
 * | :--- | :--- | :--- |
 * | `swSrc` | `src/app/sw.ts` | Source TypeScript du Service Worker (§4.1 n° 8) |
 * | `swDest` | `public/sw.js` | Service Worker servi à la racine du site |
 * | `swUrl` | `/sw.js` | URL d'enregistrement du Service Worker |
 * | `scope` | `/` | Portée : toute l'application |
 * | `register` | `true` | Enregistrement automatique (§4.1 n° 8) |
 * | `reloadOnOnline` | `false` | Le retour du réseau ne recharge pas l'écran : la navigation `NetworkFirst` (3 s) suffit et évite de perdre la saisie en cours |
 * | `cacheOnNavigation` | `false` | Le HTML des pages métier n'est **pas** mis en cache à la navigation (garde-fou §4.1 n° 1) |
 * | `globPublicPatterns` | `icons` | Seuls les **icônes d'installation** (shell) sont précachées ; les visuels 3D **WebP** ne le sont **jamais** (garde-fou §4.1 n° 6) |
 *
 * Les constantes **appliquées par le Service Worker** lui-même (préfixe de
 * cache, route shell, bornes de cache) vivent dans
 * `src/lib/pwa/service-worker.ts`.
 */

import rawConfiguration from "./serwist.json";

/** Options Serwist appliquées au build Next.js. */
export interface SerwistConfiguration {
  /** Source TypeScript du Service Worker, relative à la racine du projet. */
  readonly swSrc: string;
  /** Fichier produit, relatif à la racine du projet. */
  readonly swDest: string;
  /** URL d'enregistrement du Service Worker. */
  readonly swUrl: string;
  /** Portée du Service Worker. */
  readonly scope: string;
  /** Enregistrement automatique du Service Worker par le client. */
  readonly register: boolean;
  /** Rechargement de l'application au retour du réseau. */
  readonly reloadOnOnline: boolean;
  /** Mise en cache du HTML lors des navigations `next/link`. */
  readonly cacheOnNavigation: boolean;
  /** Motifs des fichiers de `public/` précachés. */
  readonly globPublicPatterns: readonly string[];
}

/** Configuration Serwist typée du projet. */
export const serwistConfiguration: SerwistConfiguration = rawConfiguration;
