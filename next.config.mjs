/**
 * Configuration Next.js 14 (App Router).
 *
 * Garde-fous §4.1 du CDC :
 *  - build webpack (comportement par défaut de `next build` sur Next 14 ; Turbopack
 *    n'est jamais activé, aucun flag `--turbo` n'est utilisé dans les scripts npm) ;
 *  - le Service Worker est **compilé** au build par `@serwist/next` en stratégie
 *    `injectManifest` (`src/app/sw.ts`) : le précache est donc maîtrisé, exigence
 *    structurante du garde-fou §4.1 n° 1.
 *
 * `eslint.ignoreDuringBuilds` : le runner ESLint embarqué de Next 14 ne sait pas
 * piloter la configuration *flat* d'ESLint 9 (le projet utilise `eslint.config.js`
 * + `typescript-eslint` `strictTypeChecked`). Le lint est donc exécuté séparément
 * et de façon obligatoire via `npm run lint` (`eslint .`), qui est la commande de
 * référence du projet.
 *
 * `createNextIntlPlugin` (P1.3) : le plugin publie la configuration de requête
 * i18n (`src/i18n/request.ts`) sous l'alias `next-intl/config`, ce qui permet à
 * `getTranslations`, `getLocale`, `getMessages` et `getFormatter` de connaître la
 * langue active et les messages correspondants. Le chemin est explicite pour ne
 * pas dépendre de la détection automatique du plugin.
 *
 * @type {import('next').NextConfig}
 */
import { randomUUID } from "node:crypto";
import process from "node:process";

import withSerwistInit from "@serwist/next";
import createNextIntlPlugin from "next-intl/plugin";

/**
 * Configuration Serwist — source de vérité : `src/app/serwist.json`.
 *
 * Le fichier est importé (et non recopié) parce que `next.config.mjs` est
 * évalué par **Node**, qui ne sait pas importer un module TypeScript : le JSON
 * est le seul format lisible à la fois par Node et par TypeScript, ce qui
 * évite toute duplication de la configuration.
 */
const { default: serwistConfiguration } = await import(
  "./src/app/serwist.json",
  { with: { type: "json" } }
);

/**
 * Intégration Serwist — stratégie `injectManifest` (§4.1 n° 8).
 *
 * Le Service Worker est **désactivé en développement** : en mode `dev`, le
 * bundle est reconstruit à chaque changement et un Service Worker actif
 * servirait un shell périmé — exactement le risque que le CDC veut éviter.
 */
const withSerwist = withSerwistInit({
  ...serwistConfiguration,
  disable: process.env.NODE_ENV !== "production",
});

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Identifiant de **build** de l'application.
 *
 * Il est régénéré à chaque build (comme l'identifiant par défaut de Next.js)
 * et sert à **versionner les caches du Service Worker** (§4.1 n° 5) : un poste
 * de caisse installé ne conserve jamais un bundle périmé.
 *
 * La valeur est exposée au bundle par `env` (inlining par `DefinePlugin`), ce
 * qui la rend lisible dans le Service Worker compilé.
 */
const buildId = randomUUID();

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: {
    ignoreDuringBuilds: true,
  },
  generateBuildId: () => buildId,
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
};

export default withSerwist(withNextIntl(nextConfig));
