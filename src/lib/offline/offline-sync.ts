import type { OfflinePendingSaleStatus } from "@/lib/offline/offline-types";

/**
 * Domaine **pur** de la **synchronisation hors ligne** — `FCT-903`, `D2`,
 * `D4`, `D5`, `D7`, `D8`, `D15`.
 *
 * ## Ce module ne fait **rien** — il décide
 *
 * Il ne lit aucune base, n'écrit rien, et ne dépend ni de `next/*`, ni de
 * Prisma, ni du navigateur : les mêmes règles s'appliquent donc au poste,
 * aux tests et au serveur.
 *
 * ## Les règles qu'il porte
 *
 * | Règle | Décision |
 * | :--- | :--- |
 * | conflit de stock | le **fait le plus récent** l'emporte (`D4`) |
 * | écart de synchronisation | montant encaissé − montant enregistré (`D5`) |
 * | état d'une vente locale | une seule transition par résultat (`D15`) |
 * | ordre de la file | **chronologique** (`D7`) |
 * | concurrence de poussée | **jamais** deux poussées (`D8`) |
 */

/**
 * Sort d'une ligne au regard du **conflit de stock** — `D4`, `RG-003`.
 *
 * - `apply` : la ligne est appliquée normalement ;
 * - `refuse` : le stock a été modifié **après** l'instant de la vente, le
 *   serveur gagne et la ligne est **retirée** de la vente enregistrée.
 */
export type OfflineStockConflictDecision = "apply" | "refuse";

/**
 * Décide du sort d'une ligne au regard du **conflit de stock** — `D4`.
 *
 * ## La règle est **strictement** temporelle
 *
 * L'écriture de stock **postérieure** à l'instant de la vente hors-ligne
 * l'emporte ; une écriture **antérieure ou simultanée** ne trouble donc rien.
 *
 * @param input Instants comparés (en millisecondes).
 * @returns Le sort de la ligne.
 */
export function decideOfflineStockConflict(input: {
  /** Instant de la vente hors-ligne (ms). */
  readonly soldAtMs: number;
  /** Dernière écriture de stock du produit (`null` s'il n'y en a pas). */
  readonly lastStockWriteAtMs: number | null;
}): OfflineStockConflictDecision {
  if (input.lastStockWriteAtMs === null) {
    return "apply";
  }

  return input.lastStockWriteAtMs > input.soldAtMs ? "refuse" : "apply";
}

/**
 * Calcule l'**écart** de la synchronisation — `D5`.
 *
 * L'écart est la différence entre le montant **encaissé hors-ligne** et le
 * montant **réellement enregistré** : il est positif quand le caissier a
 * encaissé plus que ce qui a été enregistré (à rembourser), négatif quand il
 * a encaissé moins (à collecter).
 *
 * @param input Montants comparés, en centimes entiers.
 * @returns L'écart, en centimes entiers.
 */
export function computeOfflineDifferenceCents(input: {
  /** Montant encaissé hors-ligne, en centimes entiers. */
  readonly offlineTotalCents: number;
  /** Montant réellement enregistré, en centimes entiers. */
  readonly recordedTotalCents: number;
}): number {
  return input.offlineTotalCents - input.recordedTotalCents;
}

/**
 * Résultat d'une **poussée** de vente hors-ligne — `D6`, `D15`.
 *
 * - `synced` : la vente a été enregistrée ;
 * - `already-synced` : la vente existait déjà — elle est renvoyée, jamais
 *   dupliquée (`D2`) ;
 * - `partial` : la vente a été enregistrée **sans** les lignes refusées
 *   (`D5`) ;
 * - `conflict` : le serveur a **refusé** la vente ;
 * - `retry` : la vente **n'a pas** abouti (réseau, shift hors fenêtre) : elle
 *   reste **rejouable**.
 */
export type OfflineSyncOutcomeKind =
  | "synced"
  | "already-synced"
  | "partial"
  | "conflict"
  | "retry";

/**
 * Détermine l'**état** d'une vente locale après une poussée — `D15`.
 *
 * ## Les états sont **terminaux** — sauf `pending`
 *
 * Une vente `sent`, `partial` ou `conflict` **n'est plus rejouée** (`D6`) :
 * seul un échec technique (`retry`) ramène la vente en attente.
 *
 * @param kind Résultat de la poussée.
 * @returns L'état de la vente locale.
 */
export function nextOfflineSyncStatus(
  kind: OfflineSyncOutcomeKind,
): OfflinePendingSaleStatus {
  switch (kind) {
    case "synced":
    case "already-synced":
      return "sent";
    case "partial":
      return "partial";
    case "conflict":
      return "conflict";
    case "retry":
      return "pending";
  }
}

/**
 * Ordonne la file de synchronisation **chronologiquement** — `D7`.
 *
 * Les faits sont poussés dans l'ordre où ils ont eu lieu : deux ventes
 * hors-ligne du même produit ne se contredisent donc pas.
 *
 * @param rows Ventes en attente.
 * @returns Les ventes, ordonnées.
 */
export function orderOfflinePendingSales<
  T extends { readonly createdAt: string; readonly id: string },
>(rows: readonly T[]): T[] {
  return [...rows].sort((left, right) =>
    left.createdAt < right.createdAt
      ? -1
      : left.createdAt > right.createdAt
        ? 1
        : left.id < right.id
          ? -1
          : left.id > right.id
            ? 1
            : 0,
  );
}

/**
 * Nature de l'**annonce** de fin de synchronisation — `FCT-903`, `D5`.
 *
 * - `synced` : toutes les ventes poussées ont été enregistrées ;
 * - `partial` : au moins une vente a été enregistrée **partiellement** ;
 * - `conflicts` : au moins une vente a été **refusée** par le serveur ;
 * - `retryable` : au moins une vente **n'a pas pu** être poussée.
 */
export type OfflineSyncNoticeKind =
  | "synced"
  | "partial"
  | "conflicts"
  | "retryable";

/**
 * Annonce de fin de synchronisation — `FCT-903`, `D5`.
 */
export interface OfflineSyncNotice {
  /** Nature de l'annonce. */
  readonly kind: OfflineSyncNoticeKind;
  /** Nombre de ventes concernées. */
  readonly count: number;
}

/**
 * Détermine l'**annonce** de fin de synchronisation — `FCT-903`, `D5`.
 *
 * ## La règle
 *
 * Une seule annonce est produite par synchronisation, et elle porte le
 * **nombre** de ventes concernées :
 *
 * | Priorité | Condition | Annonce |
 * | :--- | :--- | :--- |
 * | 1 | des ventes **n'ont pas pu** être poussées | `retryable` |
 * | 2 | des ventes ont été enregistrées **partiellement** | `partial` |
 * | 3 | des ventes ont été **refusées** par le serveur | `conflicts` |
 * | 4 | des ventes ont été **enregistrées** | `synced` |
 *
 * L'ordre est celui de l'**urgence** pour le caissier : une file qui n'a pas
 * été vidée est bloquante, un écart de montant doit être traité, un refus
 * doit être compris, et une synchronisation propre n'appelle qu'un accusé de
 * réception.
 *
 * Une synchronisation **sans rien poussé** ne produit **aucune** annonce : le
 * poste ne signale pas une absence de fait (`D2`).
 *
 * @param report Rapport de la poussée.
 * @returns L'annonce, ou `null` s'il n'y a rien à annoncer.
 */
export function resolveOfflineSyncNotice(report: {
  /** Nombre de ventes **poussées**. */
  readonly pushed: number;
  /** Nombre de ventes **enregistrées**. */
  readonly synced: number;
  /** Nombre de ventes **partielles**. */
  readonly partial: number;
  /** Nombre de ventes **refusées**. */
  readonly conflicts: number;
  /** Nombre de ventes à **rejouer**. */
  readonly retryable: number;
}): OfflineSyncNotice | null {
  if (report.pushed === 0) {
    return null;
  }

  if (report.retryable > 0) {
    return { kind: "retryable", count: report.retryable };
  }

  if (report.partial > 0) {
    return { kind: "partial", count: report.partial };
  }

  if (report.conflicts > 0) {
    return { kind: "conflicts", count: report.conflicts };
  }

  if (report.synced > 0) {
    return { kind: "synced", count: report.synced };
  }

  return null;
}

/**
 * Verrou de **poussée** — `D8`.
 *
 * ## Jamais deux poussées **concorrentes**
 *
 * Le poste ne pousse jamais deux ventes en même temps : une vente ne peut
 * donc pas être émise pendant qu'une autre est en vol, et l'ordre
 * chronologique (`D7`) est garanti.
 */
export interface OfflineSyncLock {
  /** `true` si une poussée est **en cours**. */
  readonly isLocked: () => boolean;
  /**
   * Exécute une tâche sous le verrou.
   *
   * @param task Tâche à exécuter.
   * @returns Le résultat de la tâche, ou `null` si le verrou était déjà
   *          pris (la tâche n'a alors **pas** été exécutée).
   */
  readonly run: <T>(task: () => Promise<T>) => Promise<T | null>;
}

/**
 * Crée un **verrou de poussée** — `D8`.
 *
 * @returns Le verrou.
 */
export function createOfflineSyncLock(): OfflineSyncLock {
  let current: Promise<unknown> | null = null;

  return {
    isLocked: (): boolean => current !== null,
    run: async <T>(task: () => Promise<T>): Promise<T | null> => {
      if (current !== null) {
        return null;
      }

      const promise = task();

      current = promise;

      try {
        return await promise;
      } finally {
        current = null;
      }
    },
  };
}
