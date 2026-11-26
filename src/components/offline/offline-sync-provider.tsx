"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import { useOptionalPosCatalog } from "@/components/offline/offline-catalog-provider";
import { useNetworkStatus } from "@/components/offline/use-network-status";
import { getOfflineStore } from "@/lib/offline/offline-database";
import { createOfflineSyncLock } from "@/lib/offline/offline-sync";
import { offlineSyncAdapter } from "@/lib/offline/offline-sync-client";
import {
  pushOfflinePendingSales,
  type OfflineSyncConflict,
  type OfflineSyncDifference,
  type OfflineSyncReport,
} from "@/lib/offline/offline-sync-service";

/**
 * Fournisseur de la **synchronisation** des ventes hors-ligne — `FCT-903`,
 * `D6`, `D8`, `D15`.
 *
 * ## Quand la synchronisation est **déclenchée** (`D8`)
 *
 * - au **retour du réseau** (événement `online` du navigateur) ;
 * - au **démarrage** de l'application ;
 * - **périodiquement**, tant qu'il reste des ventes en attente.
 *
 * ## Jamais deux poussées **concorrentes** (`D8`)
 *
 * Le verrou est un **drapeau** plus une promesse en cours : une seconde
 * poussée, déclenchée pendant la première, est **ignorée** — elle ne perd
 * aucune vente, elle attendra le tour suivant.
 *
 * ## La vente locale ne part **qu'une fois** (`D6`)
 *
 * Le poste ne marque une vente `sent` qu'**après** une réponse réussie. Une
 * coupure réseau la laisse en attente : elle sera **rejouée**.
 */

/**
 * Intervalle entre deux tentatives de synchronisation, en millisecondes —
 * `D8`.
 */
export const OFFLINE_SYNC_INTERVAL_MS = 30_000;

/**
 * Valeur exposée par le contexte de synchronisation — `FCT-903`, `D15`.
 */
export interface OfflineSyncContextValue {
  /** `true` pendant une synchronisation. */
  readonly isSyncing: boolean;
  /** Rapport de la **dernière** synchronisation (`null` s'il n'y en a pas). */
  readonly report: OfflineSyncReport | null;
  /** Écarts constatés, à rapporter au caissier (`D5`). */
  readonly differences: readonly OfflineSyncDifference[];
  /** Conflits constatés. */
  readonly conflicts: readonly OfflineSyncConflict[];
  /** Lance une synchronisation immédiate. */
  readonly syncNow: () => void;
  /** Referme le rapport affiché. */
  readonly dismiss: () => void;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue | null>(null);

/**
 * Fournisseur de la synchronisation hors-ligne — `FCT-903`, `D8`.
 *
 * @param props Propriétés du fournisseur.
 * @returns L'arbre des enfants, doté du contexte de synchronisation.
 */
export function OfflineSyncProvider({ children }: { readonly children: ReactNode }) {
  const catalog = useOptionalPosCatalog();
  const networkOnline = useNetworkStatus();
  const isOnline = catalog?.isOnline ?? networkOnline;
  const [isSyncing, setIsSyncing] = useState(false);
  const [report, setReport] = useState<OfflineSyncReport | null>(null);
  /*
   * Le **verrou** est conservé dans une référence : il vit au-delà d'un
   * rendu, et ne déclenche donc **aucun** rendu lui-même (`D8`).
   */
  const lockRef = useRef(createOfflineSyncLock());
  const mountedRef = useRef(true);
  /*
   * Le nombre de poussées **en vol** : l'indicateur d'activité est donc
   * exact, même lorsqu'une seconde poussée est **ignorée** parce que le
   * verrou était déjà pris (`D8`).
   */
  const inFlightRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  /**
   * Lance une synchronisation — `D8`.
   */
  const syncNow = useCallback((): void => {
    if (!isOnline) {
      return;
    }

    inFlightRef.current += 1;
    setIsSyncing(true);

    void getOfflineStore()
      .then((store) =>
        pushOfflinePendingSales({
          store,
          adapter: offlineSyncAdapter,
          lock: lockRef.current,
        }),
      )
      .then((pushed) => {
        if (pushed === null || !mountedRef.current) {
          return undefined;
        }

        setReport(pushed);

        /*
         * Le stock local et le compteur de ventes en attente ont changé :
         * le catalogue local est donc rechargé (`D11`).
         */
        return catalog?.reloadLocal();
      })
      .catch(() => undefined)
      .finally(() => {
        inFlightRef.current -= 1;

        if (mountedRef.current) {
          setIsSyncing(inFlightRef.current > 0);
        }
      });
  }, [catalog, isOnline]);

  /* Synchronisation au **démarrage** de l'application (`D8`). */
  useEffect(() => {
    syncNow();
  }, [syncNow]);

  /* Synchronisation au **retour du réseau** (`D8`). */
  useEffect(() => {
    const onOnline = (): void => {
      syncNow();
    };

    window.addEventListener("online", onOnline);

    return () => {
      window.removeEventListener("online", onOnline);
    };
  }, [syncNow]);

  /*
   * Synchronisation **périodique** (`D8`) : elle n'a lieu que **tant qu'il
   * reste des ventes en attente** — le compteur du catalogue ne compte que
   * les ventes `pending` (`D14`, `D15`).
   */
  useEffect(() => {
    if (catalog !== null && catalog.pendingCount === 0) {
      return;
    }

    const timer = window.setInterval(() => {
      syncNow();
    }, OFFLINE_SYNC_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [catalog, syncNow]);

  const dismiss = useCallback((): void => {
    setReport(null);
  }, []);

  const value = useMemo(
    (): OfflineSyncContextValue => ({
      isSyncing,
      report,
      differences: report?.differences ?? [],
      conflicts: report?.conflictDetails ?? [],
      syncNow,
      dismiss,
    }),
    [dismiss, isSyncing, report, syncNow],
  );

  return (
    <OfflineSyncContext.Provider value={value}>
      {children}
    </OfflineSyncContext.Provider>
  );
}

/**
 * Accède au contexte de synchronisation hors-ligne — `FCT-903`.
 *
 * @returns Le contexte de synchronisation, ou `null` s'il est absent.
 */
export function useOptionalOfflineSync(): OfflineSyncContextValue | null {
  return useContext(OfflineSyncContext);
}

/**
 * Accède au contexte de synchronisation hors-ligne — `FCT-903`.
 *
 * @returns Le contexte de synchronisation.
 */
export function useOfflineSync(): OfflineSyncContextValue {
  const context = useContext(OfflineSyncContext);

  if (context === null) {
    throw new Error(
      "useOfflineSync doit être utilisé à l'intérieur d'un OfflineSyncProvider.",
    );
  }

  return context;
}
