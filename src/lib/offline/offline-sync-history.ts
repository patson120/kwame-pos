import {
  OFFLINE_META_SYNC_HISTORY_ACK,
} from "@/lib/offline/offline-schema";
import type { OfflineStore } from "@/lib/offline/offline-store";
import {
  listOfflinePendingSales,
  readOfflineMetaValue,
  writeOfflineMetaValue,
} from "@/lib/offline/offline-store";

/**
 * **Historique local des refus** de synchronisation — `FCT-903`, `D5`, `D6`.
 *
 * ## Pourquoi un historique **local**
 *
 * Le rapport de synchronisation ne porte que le **dernier** rapport : une
 * vente refusée la veille était donc **invisible** dans le poste, et ne se
 * retrouvait que dans le journal d'audit du serveur — sur un écran de
 * gestion, lui-même hors-ligne-hostile. Les ventes en attente **sont**
 * conservées en base locale : leurs lignes en état **terminal** (`partial`,
 * `conflict`) portent le motif du refus, le reçu définitif et l'instant du
 * fait. L'historique est donc **lu sur place**, sans requête et sans
 * écriture serveur (`D3`, `D13`).
 *
 * ## Le refus est **nommé**, pas seulement compté
 *
 * Chaque entrée porte son **motif** (`failureReason`), son **instant** et son
 * **montant** : le caissier sait *pourquoi* la vente n'a pas été enregistrée,
 * et non seulement qu'une vente ne l'a pas été.
 *
 * ## L'historique est **acquis** (`FCT-903`)
 *
 * L'**acquittement** est daté et conservé en base locale : au redémarrage du
 * poste, les refus déjà vus ne sont donc **pas** resservis, et ceux qui n'ont
 * pas été vus le **sont** — ils ne disparaissent jamais en silence.
 */

/**
 * Nature d'un refus de synchronisation — `D6`.
 *
 * - `partial` : la vente a été enregistrée **partiellement** (des lignes ont
 *   été refusées) ;
 * - `conflict` : la vente a été **refusée** par le serveur.
 */
export type OfflineSyncHistoryKind = "partial" | "conflict";

/**
 * Entrée de l'**historique local** des refus — `FCT-903`, `D5`.
 */
export interface OfflineSyncHistoryEntry {
  /** Identifiant local de la vente (`localId`, clé d'idempotence). */
  readonly localId: string;
  /** Numéro de reçu définitif (`null` si la vente n'a pas été enregistrée). */
  readonly invoiceNo: string | null;
  /** Motif du refus (`null` si le serveur n'en a pas donné). */
  readonly reason: string | null;
  /** Total de la vente, en chaîne décimale exacte. */
  readonly total: string;
  /** Instant du fait (ISO 8601). */
  readonly occurredAt: string;
  /** Nature du refus. */
  readonly kind: OfflineSyncHistoryKind;
}

/**
 * Lit l'**historique local** des refus — `FCT-903`, `D5`.
 *
 * Les entrées sont rendues du **plus récent** au plus ancien : le refus qui
 * vient d'arriver est donc en tête de liste.
 *
 * @param store Base locale.
 * @returns Les refus enregistrés localement.
 */
export async function listOfflineSyncHistory(
  store: OfflineStore,
): Promise<OfflineSyncHistoryEntry[]> {
  const rows = await listOfflinePendingSales(store);
  const entries: OfflineSyncHistoryEntry[] = [];

  for (const row of rows) {
    if (row.status !== "partial" && row.status !== "conflict") {
      continue;
    }

    entries.push({
      localId: row.id,
      invoiceNo: row.invoiceNo ?? null,
      reason: row.failureReason ?? null,
      total: row.total,
      occurredAt: row.updatedAt ?? row.createdAt,
      kind: row.status,
    });
  }

  return entries.sort((left, right) =>
    left.occurredAt < right.occurredAt
      ? 1
      : left.occurredAt > right.occurredAt
        ? -1
        : left.localId < right.localId
          ? 1
          : left.localId > right.localId
            ? -1
            : 0,
  );
}

/**
 * Lit l'instant d'**acquittement** de l'historique — `FCT-903`.
 *
 * @param store Base locale.
 * @returns L'instant d'acquittement (ISO 8601), `null` si l'historique n'a
 *   jamais été acquitté.
 */
export async function readOfflineSyncHistoryAcknowledgement(
  store: OfflineStore,
): Promise<string | null> {
  return readOfflineMetaValue<string>(store, OFFLINE_META_SYNC_HISTORY_ACK);
}

/**
 * **Acquitte** l'historique local des refus — `FCT-903`.
 *
 * @param store Base locale.
 * @param acknowledgedAt Instant d'acquittement (ISO 8601).
 */
export async function acknowledgeOfflineSyncHistory(
  store: OfflineStore,
  acknowledgedAt: string,
): Promise<void> {
  await writeOfflineMetaValue(
    store,
    OFFLINE_META_SYNC_HISTORY_ACK,
    acknowledgedAt,
  );
}

/**
 * Compte les refus **non acquittés** — `FCT-903`.
 *
 * Un refus antérieur à l'acquittement a déjà été vu : il ne doit donc plus
 * être resservi au caissier.
 *
 * @param store Base locale.
 * @param entries Historique local des refus.
 * @param acknowledgedAt Instant du dernier acquittement (`null` si aucun).
 * @returns Le nombre de refus non acquittés.
 */
export function countUnacknowledgedSyncHistory(
  entries: readonly OfflineSyncHistoryEntry[],
  acknowledgedAt: string | null,
): number {
  if (acknowledgedAt === null) {
    return entries.length;
  }

  return entries.filter((entry) => entry.occurredAt > acknowledgedAt).length;
}
