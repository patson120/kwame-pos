"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";

import { getOfflineStore } from "@/lib/offline/offline-database";
import {
  acknowledgeOfflineSyncHistory,
  countUnacknowledgedSyncHistory,
  listOfflineSyncHistory,
  readOfflineSyncHistoryAcknowledgement,
  type OfflineSyncHistoryEntry,
} from "@/lib/offline/offline-sync-history";
import { formatFCFA } from "@/lib/format";

import { resolveOfflineSyncReasonKey } from "./offline-sync-reasons";

/**
 * **Historique local des refus** de synchronisation — `FCT-903`, `D5`, `D6`.
 *
 * ## Pourquoi il est **local**
 *
 * Les ventes en attente sont conservées en base locale, y compris lorsqu'elles
 * sont **terminales** (`partial`, `conflict`) : le motif du refus, le reçu
 * définitif et l'instant du fait restent donc **sur le poste**. L'historique
 * est ainsi lu **sans requête** et **sans écriture serveur** (`D3`, `D13`).
 *
 * ## Pourquoi il est **visible**
 *
 * Le rapport de synchronisation ne portait que le **dernier** rapport : un
 * refus de la veille était invisible dans le poste, et ne se retrouvait que
 * dans le journal d'audit — sur un écran de gestion, lui-même hors-ligne
 * hostile. L'historique est donc **affiché** dans l'écran de synchronisation,
 * et les refus **non acquittés** le rouvrent : un refus ne disparaît jamais
 * en silence.
 *
 * ## Le design system — `CDC v2.32` § 4.3
 *
 * L'historique est une **liste** dans un **bloc** de rayon `rounded-card` :
 * les mounted comme les dates portent les rôles `type-caption` et
 * `type-body`, et les montants la classe `text-amount` (chiffres
 * tabulaires, `UI-04`). L'information ne repose **jamais** sur la seule
 * couleur : chaque ligne porte son **motif** écrit (`NFR-07`).
 */

/**
 * Nombre maximal d'entités affichées — `FCT-903`.
 *
 * L'historique est **borné** : il reste lisible d'un coup d'œil, et le
 * journal d'audit du serveur conserve la trace **complète** (`SEC-01`).
 */
export const OFFLINE_SYNC_HISTORY_LIMIT = 10;

/**
 * Valeur exposée par le hook d'historique — `FCT-903`.
 */
export interface OfflineSyncHistoryState {
  /** Refus enregistrés localement, du plus récent au plus ancien. */
  readonly entries: readonly OfflineSyncHistoryEntry[];
  /** Nombre de refus **non acquittés**. */
  readonly unacknowledgedCount: number;
  /** **Acquitte** l'historique : les refus affichés ne sont plus resservis. */
  readonly acknowledge: () => Promise<void>;
  /** Relit l'historique. */
  readonly reload: () => Promise<void>;
}

/**
 * Lit et suit l'**historique local** des refus — `FCT-903`.
 *
 * @param reloadKey Clé de relecture (l'identifiant du rapport courant).
 * @returns L'historique et ses actions.
 */
export function useOfflineSyncHistory(reloadKey: string): OfflineSyncHistoryState {
  const [entries, setEntries] = useState<readonly OfflineSyncHistoryEntry[]>([]);
  const [acknowledgedAt, setAcknowledgedAt] = useState<string | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    try {
      const store = await getOfflineStore();

      const [history, acknowledgement] = await Promise.all([
        listOfflineSyncHistory(store),
        readOfflineSyncHistoryAcknowledgement(store),
      ]);

      setEntries(history);
      setAcknowledgedAt(acknowledgement);
    } catch {
      /*
       * La base locale est inaccessible (navigation privée, quota atteint) :
       * l'historique est alors **vide**, et non « sans refus » — l'écran
       * reste discret (`D2`).
       */
      setEntries([]);
      setAcknowledgedAt(null);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, reloadKey]);

  const acknowledge = useCallback(async (): Promise<void> => {
    try {
      const store = await getOfflineStore();
      const instant = new Date().toISOString();

      await acknowledgeOfflineSyncHistory(store, instant);

      setAcknowledgedAt(instant);
    } catch {
      /* La base locale est inaccessible : rien n'est acquitté. */
    }
  }, []);

  const unacknowledgedCount = useMemo(
    (): number => countUnacknowledgedSyncHistory(entries, acknowledgedAt),
    [acknowledgedAt, entries],
  );

  return { entries, unacknowledgedCount, acknowledge, reload };
}

/**
 * Propriétés de l'**historique local** des refus — `FCT-903`.
 */
export interface OfflineSyncHistoryProps {
  /** Refus à afficher (du plus récent au plus ancien). */
  readonly entries: readonly OfflineSyncHistoryEntry[];
}

/**
 * Affiche l'**historique local** des refus — `FCT-903`, `D5`.
 *
 * @param props Propriétés de l'historique.
 * @returns L'historique, ou `null` s'il est vide.
 */
export function OfflineSyncHistory({ entries }: OfflineSyncHistoryProps) {
  const t = useTranslations("offline");
  const locale = useLocale();

  const visible = useMemo(
    (): readonly OfflineSyncHistoryEntry[] =>
      entries.slice(0, OFFLINE_SYNC_HISTORY_LIMIT),
    [entries],
  );

  const dateFormat = useMemo(
    (): Intl.DateTimeFormat =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: "short",
        timeStyle: "short",
      }),
    [locale],
  );

  if (visible.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-2 rounded-card border border-border-subtle px-4 py-3">
      <h4 className="type-heading text-foreground">{t("sync.history.title")}</h4>

      <ul className="flex flex-col gap-2">
        {visible.map((entry) => (
          <li
            key={entry.localId}
            className="flex flex-col gap-1 rounded-control bg-surface-1 px-3 py-2"
          >
            <p className="type-caption text-amount text-muted-foreground">
              {dateFormat.format(new Date(entry.occurredAt))} ·{" "}
              {formatFCFA(entry.total)}
            </p>

            <p className="type-body text-foreground">
              {t(
                entry.kind === "partial"
                  ? "sync.history.partial"
                  : "sync.history.conflict",
                { reason: t(resolveOfflineSyncReasonKey(entry.reason ?? "unknown")) },
              )}
            </p>

            {entry.invoiceNo === null ? null : (
              <p className="type-caption text-muted-foreground">
                {t("sync.invoiceNo", { invoiceNo: entry.invoiceNo })}
              </p>
            )}
          </li>
        ))}
      </ul>

      {entries.length > visible.length ? (
        <p className="type-caption text-muted-foreground">
          {t("sync.history.more", { count: entries.length - visible.length })}
        </p>
      ) : null}
    </section>
  );
}
