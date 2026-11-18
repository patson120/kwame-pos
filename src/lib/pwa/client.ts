"use client";

import { PURGE_NAVIGATION_CACHE_MESSAGE } from "@/lib/pwa/service-worker";

/**
 * Purge le cache des navigations conservé par le Service Worker.
 *
 * ## Pourquoi
 *
 * Le Service Worker met en cache le HTML des navigations (§4.1 n° 2) afin que
 * l'écran de caisse reste accessible pendant une coupure. Sur un poste de
 * caisse **partagé**, ce cache ne doit pas survivre au changement de
 * caissier : la déconnexion le purge donc (§4.1 n° 5 — purge des caches
 * obsolètes).
 *
 * ## Best effort
 *
 * L'appel n'échoue jamais : un navigateur sans Service Worker, une
 * inscription encore en cours ou un message non traité sont ignorés. La
 * déconnexion ne doit jamais être bloquée par le cache.
 */
export async function purgeServiceWorkerNavigationCache(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();

    const worker =
      registration?.active ?? registration?.waiting ?? registration?.installing;

    worker?.postMessage(PURGE_NAVIGATION_CACHE_MESSAGE);
  } catch {
    // Purge impossible : la déconnexion se poursuit normalement.
  }
}
