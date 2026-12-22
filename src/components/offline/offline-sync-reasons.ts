/**
 * **Motifs de refus** de synchronisation — `FCT-903`, `D15`.
 *
 * ## Un motif **connu** est **traduit**, un motif **inconnu** aussi
 *
 * Un refus porte toujours une **raison** : le stock modifié pendant la
 * coupure, la caisse close, le crédit refusé hors-ligne… Un motif inconnu
 * est traduit par le motif **générique** : le caissier lit donc toujours
 * une phrase, jamais un code brut (`D15`).
 *
 * Le mapping est **partagé** par l'écran de synchronisation et par
 * l'historique local des refus : les deux doivent dire **la même chose** du
 * même refus.
 */

/**
 * Clés de traduction des motifs de refus — `FCT-903`, `D15`.
 */
export const OFFLINE_SYNC_REASON_KEYS = {
  "shift-outside-window": "sync.reasons.shift-outside-window",
  "stock-conflict": "sync.reasons.stock-conflict",
  "credit-not-allowed-offline": "sync.reasons.credit-not-allowed-offline",
  "payment-not-allowed-offline": "sync.reasons.payment-not-allowed-offline",
  "invalid-local-id": "sync.reasons.invalid-local-id",
  "invalid-sold-at": "sync.reasons.invalid-sold-at",
  "server-refused": "sync.reasons.server-refused",
  "network-error": "sync.reasons.network-error",
  "sale-conflict": "sync.reasons.sale-conflict",
  "shift-closed": "sync.reasons.shift-closed",
  unknown: "sync.reasons.unknown",
} as const satisfies Record<string, string>;

/**
 * Clé de traduction d'un motif de refus — `FCT-903`, `D15`.
 */
export type OfflineSyncReasonKey =
  (typeof OFFLINE_SYNC_REASON_KEYS)[keyof typeof OFFLINE_SYNC_REASON_KEYS];

/**
 * Résout la clé de traduction d'un motif de refus — `FCT-903`, `D15`.
 *
 * Un motif **inconnu** est traduit par le motif générique : le caissier ne
 * lit donc jamais un code brut.
 *
 * @param reason Motif du refus.
 * @returns La clé de traduction.
 */
export function resolveOfflineSyncReasonKey(
  reason: string,
): OfflineSyncReasonKey {
  const known = (
    OFFLINE_SYNC_REASON_KEYS as Readonly<Record<string, OfflineSyncReasonKey>>
  )[reason];

  return known ?? OFFLINE_SYNC_REASON_KEYS.unknown;
}
