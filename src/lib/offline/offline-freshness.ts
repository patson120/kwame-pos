import { OFFLINE_CATALOG_FRESHNESS_MS } from "@/lib/offline/offline-schema";

/**
 * Fraîcheur du **catalogue local** — `D5`.
 *
 * ## La fenêtre est de **vingt-quatre heures**
 *
 * Le catalogue est retéléchargé lorsqu'il est **absent** ou lorsqu'il a plus
 * de vingt-quatre heures : un poste ouvert toute la journée ne retélécharge
 * donc pas son catalogue à chaque ouverture d'écran, et un poste fermé
 * plusieurs jours retrouve un catalogue à jour.
 *
 * La fonction est **pure** : elle reçoit l'instant de référence, elle ne lit
 * donc pas l'horloge — les tests ne dépendent ainsi pas d'« aujourd'hui ».
 */

/**
 * Indique si le catalogue local est **frais** — `D5`.
 *
 * @param syncedAt Date du dernier téléchargement (ISO 8601), ou `null`.
 * @param now Instant de référence (millisecondes depuis l'époque Unix).
 * @returns `true` si le catalogue est frais.
 */
export function isOfflineCatalogFresh(
  syncedAt: string | null,
  now: number,
): boolean {
  if (syncedAt === null) {
    return false;
  }

  const timestamp = Date.parse(syncedAt);

  if (!Number.isFinite(timestamp)) {
    return false;
  }

  return now - timestamp < OFFLINE_CATALOG_FRESHNESS_MS;
}
