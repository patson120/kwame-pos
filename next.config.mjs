/**
 * Configuration Next.js 14 (App Router).
 *
 * Garde-fous §4.1 du CDC :
 *  - build webpack (comportement par défaut de `next build` sur Next 14 ; Turbopack
 *    n'est jamais activé, aucun flag `--turbo` n'est utilisé dans les scripts npm) ;
 *  - aucun Service Worker n'est déclaré ici : l'intégration Serwist (`injectManifest`)
 *    arrive en P1.5 et n'est pas pré-configurée pour ne pas la contraindre.
 *
 * `eslint.ignoreDuringBuilds` : le runner ESLint embarqué de Next 14 ne sait pas
 * piloter la configuration *flat* d'ESLint 9 (le projet utilise `eslint.config.js`
 * + `typescript-eslint` `strictTypeChecked`). Le lint est donc exécuté séparément
 * et de façon obligatoire via `npm run lint` (`eslint .`), qui est la commande de
 * référence du projet.
 *
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
