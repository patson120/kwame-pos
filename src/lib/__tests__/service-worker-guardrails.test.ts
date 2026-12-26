import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CACHE_PREFIX,
  NAVIGATION_TIMEOUT_SECONDS,
  SHELL_ROUTE,
  WEBP_CACHE_MAX_AGE_SECONDS,
  WEBP_CACHE_MAX_ENTRIES,
} from "@/lib/pwa/service-worker";
import { serwistConfiguration } from "@/app/serwist";

/**
 * Contrôle des **8 garde-fous du Service Worker** — §4.1 du CDC — et de leur
 * **renfort de build**.
 *
 * Les garde-fous sont vérifiés **dans le code livré** : le Service Worker
 * (`src/app/sw.ts`), sa configuration de build (`src/app/serwist.json`) et les
 * **scripts npm** du projet (`package.json`).
 * Un garde-fou qui disparaît du code fait donc échouer le test.
 *
 * | # | Garde-fou |
 * | :--- | :--- |
 * | 1 | Précache limité au shell, aucun HTML de page métier |
 * | 2 | Navigation `NetworkFirst`, timeout 3 s, repli sur le shell `/pos` en cache |
 * | 3 | Écritures (POST) en `NetworkOnly`, jamais de cache ni de réessai |
 * | 4 | Données métier hors Service Worker |
 * | 5 | Cache versionné par `buildId` + purge des anciens caches |
 * | 6 | Visuels 3D WebP : `CacheFirst`, 60 entrées, 30 jours, jamais précachés |
 * | 7 | Manifest Android (contrôlé par `pwa-manifest.test.ts`) |
 * | 8 | Build webpack (pas de Turbopack) |
 * | 8bis | **Renfort de build** — le client Prisma est généré avant `next build` |
 *
 * `8bis` n'est **pas** un 9ᵉ garde-fou du CDC : c'est un **renfort** de la
 * contrainte « le build produit **toujours** un client Prisma valide », imposé
 * par le **fait mesuré** sur le déploiement **Vercel** (`node_modules` mis en
 * cache → génération automatique non rejouée → `PrismaClientInitializationError`).
 */

/** Code source du Service Worker. */
const SERVICE_WORKER_SOURCE = readFileSync(
  resolve(import.meta.dirname, "../../../src/app/sw.ts"),
  "utf8",
);

/** Configuration de build de Serwist. */
const BUILD_CONFIGURATION = readFileSync(
  resolve(import.meta.dirname, "../../../next.config.mjs"),
  "utf8",
);

/** Scripts npm du projet. */
const packageJson = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../../package.json"), "utf8"),
) as { scripts: Record<string, string> };

describe("Service Worker — garde-fous §4.1 du CDC", () => {
  it("n° 1 — ne précache que le manifeste injecté au build", () => {
    expect(SERVICE_WORKER_SOURCE).toContain(
      "precacheEntries: self.__SW_MANIFEST",
    );
  });

  it("n° 1 — ne précache aucun visuel 3D WebP", () => {
    expect(
      serwistConfiguration.globPublicPatterns.some((pattern) =>
        pattern.includes("visuals"),
      ),
    ).toBe(false);
  });

  it("n° 2 — sert la navigation en NetworkFirst avec un timeout de 3 s", () => {
    expect(NAVIGATION_TIMEOUT_SECONDS).toBe(3);
    expect(SERVICE_WORKER_SOURCE).toContain("new NetworkFirst({");
    expect(SERVICE_WORKER_SOURCE).toContain(
      "networkTimeoutSeconds: NAVIGATION_TIMEOUT_SECONDS",
    );
    expect(SERVICE_WORKER_SOURCE).toContain('request.mode === "navigate"');
  });

  it("n° 2 — replie la navigation hors ligne sur le shell en cache", () => {
    expect(SHELL_ROUTE).toBe("/pos");
    expect(SERVICE_WORKER_SOURCE).toContain("serwist.setCatchHandler");
    expect(SERVICE_WORKER_SOURCE).toContain("findCachedShell");
    expect(SERVICE_WORKER_SOURCE).toContain(
      "serwist.getPrecacheKeyForUrl(SHELL_ROUTE)",
    );
  });

  it("n° 3 — sert les écritures en NetworkOnly, sans cache ni réessai", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(SERVICE_WORKER_SOURCE).toContain(
        `{ method: "${method}", matcher: /.*/i, handler: new NetworkOnly() }`,
      );
    }
  });

  it("n° 4 — ne sert aucune donnée métier depuis le cache", () => {
    expect(SERVICE_WORKER_SOURCE).toContain(
      'url.pathname.startsWith("/api/")',
    );
    expect(SERVICE_WORKER_SOURCE).toContain(
      'request.headers.get("RSC") === "1"',
    );
  });

  it("n° 5 — versionne les caches par buildId et purge les anciens", () => {
    expect(SERVICE_WORKER_SOURCE).toContain(
      "cacheId: `${CACHE_PREFIX}${BUILD_ID}`",
    );
    expect(SERVICE_WORKER_SOURCE).toContain("purgeOutdatedCaches");
    expect(SERVICE_WORKER_SOURCE).toContain(
      "name.startsWith(CACHE_PREFIX) && !CURRENT_CACHES.has(name)",
    );
    expect(SERVICE_WORKER_SOURCE).toContain(
      'self.addEventListener("activate"',
    );
  });

  it("n° 6 — met les visuels WebP en CacheFirst, bornés à 60 entrées / 30 jours", () => {
    expect(WEBP_CACHE_MAX_ENTRIES).toBe(60);
    expect(WEBP_CACHE_MAX_AGE_SECONDS).toBe(30 * 24 * 60 * 60);
    expect(SERVICE_WORKER_SOURCE).toContain(
      'url.pathname.endsWith(".webp")',
    );
    expect(SERVICE_WORKER_SOURCE).toContain("new CacheFirst({");
    expect(SERVICE_WORKER_SOURCE).toContain(
      "maxEntries: WEBP_CACHE_MAX_ENTRIES",
    );
    expect(SERVICE_WORKER_SOURCE).toContain(
      "maxAgeSeconds: WEBP_CACHE_MAX_AGE_SECONDS",
    );
  });

  it("n° 7 — le préfixe de cache identifie le build courant", () => {
    expect(CACHE_PREFIX).toBe("kwame-");
    expect(SERVICE_WORKER_SOURCE).toContain(
      "process.env.NEXT_PUBLIC_BUILD_ID",
    );
  });

  it("n° 8 — compile le Service Worker en webpack, sans Turbopack", () => {
    expect(serwistConfiguration.swSrc).toBe("src/app/sw.ts");
    expect(serwistConfiguration.swDest).toBe("public/sw.js");
    expect(BUILD_CONFIGURATION).toContain("@serwist/next");
    expect(BUILD_CONFIGURATION).toContain("withSerwistInit");
  });

  it("n° 8 — n'active jamais Turbopack dans les scripts npm", () => {
    const scripts = Object.values(packageJson.scripts);

    expect(scripts.some((script) => script.includes("turbo"))).toBe(false);
    // CDC v2.30 § 4.1 n° 8 et § 4.2 Règle 4 : sous `next@16`, Turbopack est le
    // moteur par défaut et ne produit pas le Service Worker (le pipeline PWA
    // `injectManifest` s'exécute au build) — le drapeau `--webpack` porté par
    // les scripts npm est la garantie explicite de ce garde-fou.
    //
    // Le script `build` n'est **pas** une chaîne figée : il peut porter des
    // étapes supplémentaires (génération du client Prisma — voir le renfort
    // « 8bis »). Ce qui est vérifié ici est donc **l'intention** du garde-fou,
    // pas sa rédaction : le build invoque bien `next build --webpack` et
    // n'active jamais Turbopack.
    expect(packageJson.scripts.build).toContain("next build --webpack");
    expect(packageJson.scripts.build).not.toContain("turbo");
    expect(packageJson.scripts.dev).toBe("next dev --webpack");
    // Renfort : tout script invoquant `next build` ou `next dev` porte le drapeau.
    for (const script of scripts) {
      if (script.includes("next build") || script.includes("next dev")) {
        expect(script).toContain("--webpack");
      }
    }
  });

  it("n° 8bis — génère le client Prisma avant le build, car Vercel met node_modules en cache", () => {
    // Fait mesuré sur le déploiement **Vercel** : `node_modules` y est **mis en
    // cache**, la génération automatique du client par `@prisma/client` n'est
    // donc pas rejouée au build, et Prisma refuse de s'initialiser
    // (« run the `prisma generate` command during the build process »).
    //
    // Le script de build doit donc invoquer `prisma generate` **explicitement**,
    // sans quoi le client Prisma peut manquer au moment de la compilation et
    // le runtime échoue sur `PrismaClientInitializationError`.
    const buildScript = packageJson.scripts.build ?? "";

    expect(buildScript).toContain("prisma generate");
    // La génération doit **précéder** la compilation : `next build` a besoin du
    // client généré pour produire le bundle serveur et les types.
    expect(buildScript.indexOf("prisma generate")).toBeLessThan(
      buildScript.indexOf("next build"),
    );
  });

  it("n° 8 — n'enregistre pas le Service Worker en développement", () => {
    expect(BUILD_CONFIGURATION).toContain(
      'disable: process.env.NODE_ENV !== "production"',
    );
  });
});
