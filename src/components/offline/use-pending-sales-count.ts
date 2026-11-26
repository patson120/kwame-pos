"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { getOfflineStore } from "@/lib/offline/offline-database";
import {
  getPendingSalesCount,
  publishPendingSalesCount,
  subscribePendingSalesChanges,
  subscribePendingSalesCount,
} from "@/lib/offline/pending-sales-count";
import { countOfflinePendingSales } from "@/lib/offline/offline-store";

import { useNetworkStatus } from "./use-network-status";

/**
 * Nombre de ventes locales **en attente** de synchronisation — `FCT-904`,
 * `D2`, `D3`.
 *
 * ## La lecture est **locale**, elle n'écrit rien
 *
 * Le compteur vient de la **base locale** (`pendingSales`) : aucune requête
 * n'est émise, aucune écriture n'est produite (`D3`, `D13`). Le compteur est
 * **inconnu** (`null`) tant qu'il n'a pas été lu : l'indicateur n'affiche
 * donc jamais un « 0 » qui serait un mensonge.
 *
 * ## Le compteur **suit** la file
 *
 * La file est relue au montage, à chaque changement d'état du réseau et à
 * chaque modification de la file elle-même (nouvelle vente hors-ligne,
 * synchronisation) : le nombre affiché est donc **exact** (`D2`).
 */

/**
 * Valeur exposée par le hook — `FCT-904`.
 */
export interface PendingSalesCount {
  /**
   * Nombre **exact** de ventes en attente, ou `null` s'il n'a pas encore été
   * lu.
   */
  readonly count: number | null;
  /**
   * `true` si la base locale est **inaccessible** (navigation privée, quota
   * atteint) : le nombre est alors **inconnu**, et non nul (`D2`).
   */
  readonly isUnavailable: boolean;
  /**
   * Relit la file locale et publie le compteur — `D3`.
   */
  readonly refresh: () => Promise<void>;
}

/**
 * Lit et suit le nombre de ventes en attente — `FCT-904`, `D3`.
 *
 * @returns Le compteur et la fonction de relecture.
 */
export function usePendingSalesCount(): PendingSalesCount {
  const isOnline = useNetworkStatus();
  const [isUnavailable, setIsUnavailable] = useState(false);

  const count = useSyncExternalStore(
    subscribePendingSalesCount,
    getPendingSalesCount,
    getPendingSalesCount,
  );

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const store = await getOfflineStore();

      publishPendingSalesCount(await countOfflinePendingSales(store));
      setIsUnavailable(false);
    } catch {
      /*
       * La base locale est indisponible (navigation privée, quota atteint) :
       * le compteur reste **inconnu** — l'indicateur affiche alors l'état
       * du réseau sans nombre, plutôt qu'un « 0 » faux (`D2`).
       */
      setIsUnavailable(true);
    }
  }, []);

  /* Lecture initiale — le compteur n'est connu qu'après cette lecture. */
  useEffect(() => {
    void refresh();
  }, [refresh]);

  /* Le réseau qui revient vide la file : le compteur est donc relu. */
  useEffect(() => {
    void refresh();
  }, [isOnline, refresh]);

  /* La file change : le compteur est relu (vente hors-ligne, synchronisation). */
  useEffect(
    () =>
      subscribePendingSalesChanges(() => {
        void refresh();
      }),
    [refresh],
  );

  return { count, isUnavailable, refresh };
}
