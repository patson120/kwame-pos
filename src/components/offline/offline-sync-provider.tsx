"use client";

import { useTranslations } from "next-intl";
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
import { useToast, type ToastTone } from "@/components/ui/toast";
import { getOfflineStore } from "@/lib/offline/offline-database";
import { publishServerReachability } from "@/lib/offline/server-reachability";
import { createOfflineSyncLock } from "@/lib/offline/offline-sync";
import {
  resolveOfflineSyncNotice,
  type OfflineSyncNoticeKind,
} from "@/lib/offline/offline-sync";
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
 *
 * ## Le retour est **annoncé** (`FCT-903`, `D5`)
 *
 * Une poussée **propre** était **muette** : le caissier n'apprenait jamais
 * que la file s'était vidée, et une vente **refusée** ou **partielle** ne
 * lui apparaissait que dans l'overlay — c'est-à-dire trop tard. Chaque
 * synchronisation produit donc un **toast** : succès, refus, écart partiel
 * ou ventes à rejouer, avec le **nombre** de ventes concernées. Le toast
 * est **non bloquant** : il n'interrompt jamais le geste (`CDC v2.32` § 4.3,
 * pattern « toast »).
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
 * Clés de traduction des **annonces** de fin de synchronisation — `FCT-903`.
 */
const NOTICE_KEYS = {
  synced: "sync.toast.synced",
  partial: "sync.toast.partial",
  conflicts: "sync.toast.conflicts",
  retryable: "sync.toast.retryable",
} as const satisfies Record<OfflineSyncNoticeKind, string>;

/**
 * Ton du toast porté par une annonce — `FCT-903`.
 *
 * - `synced` : la synchronisation est **propre** ;
 * - `partial` et `conflicts` : il y a un **écart de montant** ou un **refus**
 *   — le rapport les détaille ;
 * - `retryable` : le **réseau** a empêché la poussée — les ventes seront
 *   rejouées.
 */
const NOTICE_TONES = {
  synced: "success",
  partial: "error",
  conflicts: "error",
  retryable: "info",
} as const satisfies Record<OfflineSyncNoticeKind, ToastTone>;

/**
 * Fournisseur de la synchronisation hors-ligne — `FCT-903`, `D8`.
 *
 * @param props Propriétés du fournisseur.
 * @returns L'arbre des enfants, doté du contexte de synchronisation.
 */
export function OfflineSyncProvider({ children }: { readonly children: ReactNode }) {
  const t = useTranslations("offline");
  const toast = useToast();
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
   * **Annonce** le résultat d'une synchronisation — `FCT-903`, `D5`.
   *
   * Le toast porte le **nombre** de ventes concernées et la nature de
   * l'anomalie : le caissier sait ce qui s'est passé sans avoir à ouvrir le
   * rapport.
   *
   * @param pushed Rapport de la poussée.
   */
  const announce = useCallback(
    (pushed: OfflineSyncReport): void => {
      const notice = resolveOfflineSyncNotice(pushed);

      if (notice === null) {
        return;
      }

      const message = t(NOTICE_KEYS[notice.kind], { count: notice.count });
      const tone = NOTICE_TONES[notice.kind];

      if (tone === "success") {
        toast.success(message);

        return;
      }

      if (tone === "info") {
        toast.info(message);

        return;
      }

      toast.error(message);
    },
    [t, toast],
  );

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
         * La **joignabilité du serveur** est déduite de la poussée elle-même :
         * un échec de transport (`network-error`) prouve que le serveur ne
         * répond pas, une réponse prouve qu'il répond (`FCT-904`).
         */
        const transportFailure = pushed.conflictDetails.some(
          (conflict) => conflict.reason === "network-error",
        );

        if (transportFailure) {
          publishServerReachability("unreachable");
        } else if (pushed.pushed > 0) {
          publishServerReachability("reachable");
        }

        /* Le retour de la synchronisation est **annoncé** (`FCT-903`). */
        announce(pushed);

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
  }, [announce, catalog, isOnline]);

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
