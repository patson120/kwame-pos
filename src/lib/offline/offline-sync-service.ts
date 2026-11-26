import {
  centsToDecimalString,
  parseCents,
} from "@/lib/pos-cart";
import { computeStockLevel } from "@/lib/stock-level";
import {
  computeOfflineDifferenceCents,
  nextOfflineSyncStatus,
  orderOfflinePendingSales,
  type OfflineSyncLock,
  type OfflineSyncOutcomeKind,
} from "@/lib/offline/offline-sync";
import type {
  OfflinePendingSaleRow,
  OfflineProductRow,
} from "@/lib/offline/offline-types";
import { notifyPendingSalesChanged } from "@/lib/offline/pending-sales-count";
import type { OfflineStore } from "@/lib/offline/offline-store";
import { listOfflinePendingSales } from "@/lib/offline/offline-store";

/**
 * Service de **synchronisation** des ventes hors-ligne — `FCT-903`, `D2`,
 * `D4`, `D5`, `D6`, `D7`, `D8`, `D11`, `D15`.
 *
 * ## Le service ne connaît **pas** le serveur
 *
 * Il pousse les ventes par un **adaptateur** injecté : le poste lui passe
 * l'action de vente (`validatePosSaleAction`), les tests leur passe un
 * double. Les règles — ordre, états, écart, réalignement du stock — sont
 * donc **les mêmes** dans les deux cas.
 *
 * ## La vente locale ne part **qu'une fois** (`D6`)
 *
 * - la vente n'est marquée `sent` qu'**après** une **réponse** réussie ;
 * - en cas d'échec réseau, elle reste `pending` et sera **rejouée** ;
 * - en cas de réponse `already-synced`, `partial` ou `conflict`, elle passe à
 *   un état **terminal** et n'est **plus** rejouée.
 *
 * ## Le stock local suit le serveur (`D11`)
 *
 * La réponse de la poussée porte les **niveaux de stock serveur** des
 * produits concernés : le cache local est donc **realigné** sur eux.
 */

/**
 * Ligne **refusée** lors de la synchronisation — `FCT-903`, `D4`, `D5`.
 */
export interface OfflineSyncRefusedLine {
  /** Identifiant du produit refusé. */
  readonly productId: string;
  /** Nom du produit refusé (`I18N-04`). */
  readonly productName: string;
  /** Quantité refusée — chaîne décimale exacte. */
  readonly quantity: string;
  /** Prix unitaire appliqué — chaîne décimale exacte. */
  readonly unitPrice: string;
  /** Total de la ligne refusée — chaîne décimale exacte. */
  readonly totalAmount: string;
}

/**
 * Niveau de **stock serveur** d'un produit concerné — `FCT-903`, `D11`.
 */
export interface OfflineSyncStockLevel {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Stock **serveur** du produit, en unités. */
  readonly currentStock: number;
}

/**
 * Résultat d'une **poussée** — `D6`, `D15`.
 */
export interface OfflineSyncPushOutcome {
  /** Sort de la poussée. */
  readonly status: OfflineSyncOutcomeKind;
  /** Identifiant de la vente serveur (`null` si la vente n'est pas enregistrée). */
  readonly saleId: string | null;
  /** Numéro de reçu définitif (`null` si la vente n'est pas enregistrée). */
  readonly invoiceNo: string | null;
  /** Montant **réellement enregistré** — chaîne décimale exacte (`null` si refus). */
  readonly recordedAmount: string | null;
  /** Lignes **refusées** (`D4`). */
  readonly refusedLines: readonly OfflineSyncRefusedLine[];
  /** Niveaux de stock **serveur** des produits concernés (`D11`). */
  readonly stockLevels: readonly OfflineSyncStockLevel[];
  /** Cause du refus (`null` si la vente a été enregistrée). */
  readonly reason: string | null;
}

/**
 * Adaptateur de **poussée** — le seul point de contact avec le serveur.
 */
export interface OfflineSyncAdapter {
  /**
   * Pousse une vente hors-ligne vers le serveur.
   *
   * @param row Vente locale à pousser.
   * @returns Le résultat de la poussée.
   */
  push: (row: OfflinePendingSaleRow) => Promise<OfflineSyncPushOutcome>;
}

/**
 * **Écart** constaté lors d'une synchronisation — `FCT-903`, `D5`.
 */
export interface OfflineSyncDifference {
  /** Identifiant local de la vente hors-ligne. */
  readonly localId: string;
  /** Numéro de reçu définitif (`null` si la vente n'a pas été enregistrée). */
  readonly invoiceNo: string | null;
  /** Montant **encaissé hors-ligne** — chaîne décimale exacte. */
  readonly offlineAmount: string;
  /** Montant **réellement enregistré** — chaîne décimale exacte. */
  readonly recordedAmount: string;
  /** **Écart** (encaissé − enregistré) — chaîne décimale exacte. */
  readonly differenceAmount: string;
  /** Lignes **refusées**. */
  readonly refusedLines: readonly OfflineSyncRefusedLine[];
}

/**
 * **Conflit** constaté lors d'une synchronisation — `FCT-903`, `D15`.
 */
export interface OfflineSyncConflict {
  /** Identifiant local de la vente hors-ligne. */
  readonly localId: string;
  /** Cause du refus. */
  readonly reason: string;
  /** `true` si la vente peut être **rejouée**. */
  readonly retryable: boolean;
}

/**
 * Rapport d'une **poussée** — `FCT-903`, `D6`, `D15`.
 */
export interface OfflineSyncReport {
  /** Nombre de ventes **poussées**. */
  readonly pushed: number;
  /** Nombre de ventes **enregistrées** (ventes `sent`). */
  readonly synced: number;
  /** Nombre de ventes **partielles** (lignes refusées). */
  readonly partial: number;
  /** Nombre de ventes **refusées**. */
  readonly conflicts: number;
  /** Nombre de ventes à **rejouer**. */
  readonly retryable: number;
  /** Écarts constatés, à rapporter au caissier (`D5`). */
  readonly differences: readonly OfflineSyncDifference[];
  /** Conflits constatés. */
  readonly conflictDetails: readonly OfflineSyncConflict[];
}

/**
 * Remet en attente les ventes **interrompues** — `NFR-02`.
 *
 * ## Pourquoi cette reprise est **indispensable**
 *
 * Une coupure brutale pendant une poussée laisse la vente à l'état
 * `sending` : elle ne serait alors **plus** rejouée, et la vente serait
 * **perdue**. Toute vente `sending` est donc remise en attente au démarrage
 * de la synchronisation : elle est **rejouée**, et le serveur la reconnaît
 * comme déjà synchronisée si elle était en fait partie (`D2`).
 *
 * @param store Base locale.
 * @returns Le nombre de ventes remises en attente.
 */
export async function recoverInterruptedOfflineSends(
  store: OfflineStore,
): Promise<number> {
  const rows = await store.pendingSales.getAll();
  let recovered = 0;

  for (const row of rows) {
    if (row.status !== "sending") {
      continue;
    }

    await store.pendingSales.put({
      ...row,
      status: "pending",
      updatedAt: new Date().toISOString(),
    });

    recovered += 1;
  }

  return recovered;
}

/**
 * **Realigne** le cache local sur les niveaux de stock du serveur — `D11`.
 *
 * @param store Base locale.
 * @param levels Niveaux de stock serveur.
 * @returns Le nombre de produits réalignés.
 */
export async function applyOfflineStockLevels(
  store: OfflineStore,
  levels: readonly OfflineSyncStockLevel[],
): Promise<number> {
  let applied = 0;

  for (const level of levels) {
    const product = await store.products.get(level.productId);

    if (product === undefined) {
      continue;
    }

    const updated: OfflineProductRow = {
      ...product,
      currentStock: level.currentStock,
      stockLevel: computeStockLevel(
        level.currentStock,
        product.alertThreshold,
      ),
    };

    await store.products.put(updated);

    applied += 1;
  }

  return applied;
}

/**
 * Pousse les ventes **hors-ligne** en attente vers le serveur — `FCT-903`.
 *
 * ## L'ordre est **chronologique** (`D7`)
 *
 * Les faits sont poussés dans l'ordre où ils ont eu lieu : une vente
 * antérieure est donc enregistrée avant une vente postérieure, et les deux
 * ne se contredisent pas.
 *
 * ## Une seule poussée à la fois (`D8`)
 *
 * Le verrou est pris **avant** toute lecture : deux poussées concurrentes
 * ne peuvent donc pas se croiser.
 *
 * @param input Base locale, adaptateur de poussée et verrou.
 * @returns Le rapport de la poussée, ou `null` si le verrou était déjà pris.
 */
export async function pushOfflinePendingSales(input: {
  readonly store: OfflineStore;
  readonly adapter: OfflineSyncAdapter;
  readonly lock: OfflineSyncLock;
}): Promise<OfflineSyncReport | null> {
  return input.lock.run(async (): Promise<OfflineSyncReport> => {
    await recoverInterruptedOfflineSends(input.store);

    const rows = orderOfflinePendingSales(
      (await listOfflinePendingSales(input.store)).filter(
        (row) => row.status === "pending",
      ),
    );

    const differences: OfflineSyncDifference[] = [];
    const conflictDetails: OfflineSyncConflict[] = [];

    let synced = 0;
    let partial = 0;
    let conflicts = 0;
    let retryable = 0;

    for (const row of rows) {
      /*
       * La vente passe à `sending` **avant** l'appel : une coupure ne peut
       * donc pas la laisser silencieusement en attente sans trace. La reprise
       * (`recoverInterruptedOfflineSends`) la remettra en attente.
       */
      await input.store.pendingSales.put({
        ...row,
        status: "sending",
        updatedAt: new Date().toISOString(),
      });

      let outcome: OfflineSyncPushOutcome;

      try {
        outcome = await input.adapter.push(row);
      } catch {
        /*
         * Échec **technique** (réseau coupé, poste redémarré) : la vente
         * reste **rejouable** (`D6`). Elle n'est **jamais** perdue.
         */
        outcome = {
          status: "retry",
          saleId: null,
          invoiceNo: null,
          recordedAmount: null,
          refusedLines: [],
          stockLevels: [],
          reason: "network-error",
        };
      }

      const status = nextOfflineSyncStatus(outcome.status);

      await input.store.pendingSales.put({
        ...row,
        status,
        updatedAt: new Date().toISOString(),
        invoiceNo: outcome.invoiceNo,
        saleId: outcome.saleId,
        failureReason: outcome.reason,
      });

      if (outcome.status === "retry") {
        retryable += 1;

        conflictDetails.push({
          localId: row.id,
          reason: outcome.reason ?? "network-error",
          retryable: true,
        });

        continue;
      }

      if (outcome.status === "conflict") {
        conflicts += 1;

        conflictDetails.push({
          localId: row.id,
          reason: outcome.reason ?? "server-refused",
          retryable: false,
        });

        continue;
      }

      if (outcome.status === "partial") {
        partial += 1;
      } else {
        synced += 1;
      }

      /*
       * Le stock local suit le serveur (`D11`) : les niveaux serveur
       * remplacent donc les niveaux du cache local.
       */
      await applyOfflineStockLevels(input.store, outcome.stockLevels);

      /*
       * L'**écart** est calculé **ici** : le poste connaît les deux
       * montants — celui qu'il a encaissé et celui que le serveur a
       * enregistré (`D5`).
       */
      const offlineTotalCents = parseCents(row.total) ?? 0;
      const recordedTotalCents =
        outcome.recordedAmount === null
          ? offlineTotalCents
          : (parseCents(outcome.recordedAmount) ?? offlineTotalCents);

      differences.push({
        localId: row.id,
        invoiceNo: outcome.invoiceNo,
        offlineAmount: row.total,
        recordedAmount: centsToDecimalString(recordedTotalCents),
        differenceAmount: centsToDecimalString(
          computeOfflineDifferenceCents({
            offlineTotalCents,
            recordedTotalCents,
          }),
        ),
        refusedLines: outcome.refusedLines,
      });
    }

    /*
     * La file a changé (ventes poussées, ventes rejouables) : le compteur
     * « N ventes en attente » de l'indicateur permanent (`FCT-904`) doit donc
     * être relu.
     */
    notifyPendingSalesChanged();

    return {
      pushed: rows.length,
      synced,
      partial,
      conflicts,
      retryable,
      differences,
      conflictDetails,
    };
  });
}
