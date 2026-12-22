"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

import {
  getServerReachabilitySnapshot,
  probeServerReachability,
  publishServerReachability,
  subscribeServerReachability,
  type ServerReachability,
} from "@/lib/offline/server-reachability";

import { useNetworkStatus } from "./use-network-status";

/**
 * **Sonde de joignabilité** du serveur — `FCT-904`, `D2`, `D15`.
 *
 * ## Pourquoi une **sonde**, et pas seulement `navigator.onLine`
 *
 * `navigator.onLine` décrit l'**interface réseau** : un serveur arrêté, un
 * tunnel coupé ou un DNS mort le laissent à `true`. L'indicateur ne peut
 * donc pas dire « En ligne » sur cette seule preuve : il lui faut savoir si
 * l'application **répond**. La sonde est ce second fondement.
 *
 * ## La sonde est **discrète** et **jamais bloquante**
 *
 * - elle n'est émise **que si le réseau est présent** : hors ligne, le poste
 *   n'émet **aucune** requête (`D3`, `D13`) ;
 * - elle est **bornée** (4 s) et son annulation est **explicite** : elle
 *   ne laisse jamais de requête pendante ;
 * - elle est **periodique** (60 s) : un serveur qui tombe en panne est donc
 *   constaté en moins d'une minute, sans action du caissier.
 *
 * ## L'état est **partagé**
 *
 * L'indicateur vit dans l'**en-tête** du shell, la synchronisation dans
 * l'écran de caisse : les deux ont besoin du même état. Il est donc
 * **publié** dans un module partagé (`src/lib/offline/server-reachability.ts`),
 * et non stocké dans un contexte React.
 */

/**
 * Intervalle entre deux sondes de joignabilité, en millisecondes — `FCT-904`.
 *
 * Une minute est un compromis : la panne d'un serveur est constatée assez
 * vite pour que le caissier comprenne l'écran, et assez lentement pour que
 * le poste n'interroge pas le serveur sans raison.
 */
export const OFFLINE_SERVER_PROBE_INTERVAL_MS = 60_000;

/**
 * Valeur exposée par le hook — `FCT-904`.
 */
export interface ServerReachabilityState {
  /**
   * État de joignabilité **connu** (`unknown` avant la première sonde).
   */
  readonly reachability: ServerReachability;
  /**
   * `false` **seulement** quand le serveur a été constaté **injoignable**.
   *
   * L'état `unknown` n'est jamais présenté comme une panne : le poste
   * n'affirme donc rien qu'il n'a pas constaté.
   */
  readonly isServerReachable: boolean;
  /** Instant de la **dernière** constatation (ISO 8601), `null` si aucune. */
  readonly lastCheckedAt: string | null;
  /** Force une **nouvelle** sonde. */
  readonly refresh: () => Promise<void>;
}

/**
 * Sonde la joignabilité du serveur et publie le constat — `FCT-904`.
 *
 * @returns Le constat publié.
 */
export function useServerReachability(): ServerReachabilityState {
  const isOnline = useNetworkStatus();

  const snapshot = useSyncExternalStore(
    subscribeServerReachability,
    getServerReachabilitySnapshot,
    getServerReachabilitySnapshot,
  );

  const refresh = useCallback(async (): Promise<void> => {
    const reachability = await probeServerReachability();

    publishServerReachability(reachability);
  }, []);

  /*
   * La sonde est **refaite** à chaque changement d'état du réseau : le retour
   * du réseau est le moment où le serveur redevient joignable — ou reste
   * muet.
   */
  useEffect(() => {
    if (!isOnline) {
      /*
       * Hors ligne, le serveur est **injoignable** par définition : le constat
       * est donc publié **sans** émettre la moindre requête.
       */
      publishServerReachability("unreachable");

      return;
    }

    void refresh();
  }, [isOnline, refresh]);

  /* Sonde **périodique** — un serveur qui tombe est constaté en 1 minute. */
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!navigator.onLine) {
        return;
      }

      void refresh();
    }, OFFLINE_SERVER_PROBE_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [refresh]);

  return {
    reachability: snapshot.reachability,
    isServerReachable: snapshot.reachability !== "unreachable",
    lastCheckedAt: snapshot.checkedAt,
    refresh,
  };
}
