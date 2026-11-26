import type {
  OfflineCategoryRow,
  OfflineCustomerRow,
  OfflineDraftRow,
  OfflineMetaRow,
  OfflinePendingSaleRow,
  OfflineProductRow,
} from "@/lib/offline/offline-types";
import { notifyPendingSalesChanged } from "@/lib/offline/pending-sales-count";

/**
 * Accès **typé** aux tables de la base locale — `D3`, `D18`.
 *
 * ## Pourquoi une interface plutôt que Dexie directement
 *
 * La base locale est ouverte par **Dexie** dans le navigateur
 * (`src/lib/offline/dexie-store.ts`), mais les **règles** qui l'utilisent
 * (lecture du catalogue, écriture d'une vente en attente, persistance du
 * panier) ne dépendent **ni** de Dexie, ni d'IndexedDB.
 *
 * L'interface ci-dessous est donc le **contrat** entre les deux : le
 * navigateur fournit l'implémentation IndexedDB, et les tests fournissent une
 * implémentation **en mémoire** (`src/lib/offline/memory-store.ts`). Les
 * mêmes règles sont donc vérifiées dans les deux cas.
 *
 * ## Les opérations sont **minimales**
 *
 * Aucune transaction n'est exposée : l'écriture d'un lot est **idempotente**
 * par construction (`putMany` puis suppression des lignes absentes du lot),
 * ce qui évite qu'une coupure laisse un catalogue à moitié écrit.
 */

/**
 * Table de la base locale — `D3`.
 *
 * @typeParam T Type de la ligne stockée.
 */
export interface OfflineTable<T> {
  /**
   * Lit une ligne par sa clé primaire.
   *
   * @param key Clé primaire.
   * @returns La ligne, ou `undefined` si elle est absente.
   */
  get(key: string): Promise<T | undefined>;
  /**
   * Lit **toutes** les lignes de la table.
   *
   * @returns Les lignes de la table.
   */
  getAll(): Promise<T[]>;
  /**
   * Écrit une ligne (remplacement si la clé existe déjà).
   *
   * @param value Ligne à écrire.
   */
  put(value: T): Promise<void>;
  /**
   * Écrit **un lot** de lignes (remplacement si les clés existent déjà).
   *
   * @param values Lignes à écrire.
   */
  putMany(values: readonly T[]): Promise<void>;
  /**
   * Supprime une ligne par sa clé primaire.
   *
   * @param key Clé primaire.
   */
  delete(key: string): Promise<void>;
  /**
   * Compte les lignes de la table.
   *
   * @returns Le nombre de lignes.
   */
  count(): Promise<number>;
}

/**
 * Base locale — `D3`.
 */
export interface OfflineStore {
  /** Catalogue produits (complet). */
  readonly products: OfflineTable<OfflineProductRow>;
  /** Catalogue catégories (complet). */
  readonly categories: OfflineTable<OfflineCategoryRow>;
  /** Carnet clients (complet). */
  readonly customers: OfflineTable<OfflineCustomerRow>;
  /** Ventes en attente de synchronisation. */
  readonly pendingSales: OfflineTable<OfflinePendingSaleRow>;
  /** Panier en cours (brouillon). */
  readonly drafts: OfflineTable<OfflineDraftRow>;
  /** État de synchronisation et paramètres de la boutique. */
  readonly meta: OfflineTable<OfflineMetaRow>;
}

/**
 * Extrait la **clé primaire** d'une ligne — `D3`.
 *
 * @typeParam T Type de la ligne.
 * @param row Ligne dont la clé est extraite.
 * @returns La clé primaire.
 */
export type OfflineRowKey<T> = (row: T) => string;

/**
 * Remplace **tout** le contenu d'une table par un lot de lignes — `D4`.
 *
 * ## L'ordre des opérations est **sûr**
 *
 * 1. le lot est **écrit** (les lignes déjà présentes sont remplacées) ;
 * 2. les lignes **absentes** du lot sont **supprimées**.
 *
 * Une coupure au milieu de l'opération laisse donc au pire un catalogue
 * **plus complet** que prévu — jamais un catalogue amputé : le poste peut
 * encore vendre avec ce qu'il a.
 *
 * @param table Table visée.
 * @param rows Lignes du nouveau contenu.
 * @param keyOf Extracteur de clé primaire.
 */
export async function replaceOfflineRows<T>(
  table: OfflineTable<T>,
  rows: readonly T[],
  keyOf: OfflineRowKey<T>,
): Promise<void> {
  await table.putMany(rows);

  const kept = new Set(rows.map((row) => keyOf(row)));
  const existing = await table.getAll();

  for (const row of existing) {
    const key = keyOf(row);

    if (kept.has(key)) {
      continue;
    }

    await table.delete(key);
  }
}

/**
 * Lit une entrée de la table `meta` — `D5`.
 *
 * @param store Base locale.
 * @param key Clé de l'entrée.
 * @returns La valeur, ou `null` si l'entrée est absente ou illisible.
 */
export async function readOfflineMeta(
  store: OfflineStore,
  key: string,
): Promise<string | null> {
  const row = await store.meta.get(key);

  return row === undefined ? null : row.value;
}

/**
 * Écrit une entrée dans la table `meta` — `D5`.
 *
 * @param store Base locale.
 * @param key Clé de l'entrée.
 * @param value Valeur sérialisée en JSON.
 */
export async function writeOfflineMeta(
  store: OfflineStore,
  key: string,
  value: string,
): Promise<void> {
  await store.meta.put({ key, value });
}

/**
 * Lit une valeur **typée** de la table `meta` — `D5`.
 *
 * @param store Base locale.
 * @param key Clé de l'entrée.
 * @returns La valeur désérialisée, ou `null` si l'entrée est absente ou illisible.
 */
export async function readOfflineMetaValue<T>(
  store: OfflineStore,
  key: string,
): Promise<T | null> {
  const raw = await readOfflineMeta(store, key);

  if (raw === null) {
    return null;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Écrit une valeur **typée** dans la table `meta` — `D5`.
 *
 * @param store Base locale.
 * @param key Clé de l'entrée.
 * @param value Valeur à sérialiser.
 */
export async function writeOfflineMetaValue(
  store: OfflineStore,
  key: string,
  value: unknown,
): Promise<void> {
  await writeOfflineMeta(store, key, JSON.stringify(value));
}

/**
 * Liste les ventes **en attente** de synchronisation — `D9`.
 *
 * Les ventes sont rendues dans l'ordre **chronologique** : la file de
 * synchronisation (`P5.2`) les traitera donc dans l'ordre où elles ont été
 * enregistrées.
 *
 * @param store Base locale.
 * @returns Les ventes en attente.
 */
export async function listOfflinePendingSales(
  store: OfflineStore,
): Promise<OfflinePendingSaleRow[]> {
  const rows = await store.pendingSales.getAll();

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
 * Enregistre une vente **en attente** — `D9`, `D10`.
 *
 * ## L'écriture est **idempotente**
 *
 * La clé primaire est le `localId` de la vente : réécrire la même vente
 * **met à jour** la ligne au lieu d'en créer une seconde. Une vente en
 * attente ne peut donc pas être **émise** deux fois (`D10`).
 *
 * @param store Base locale.
 * @param sale Vente à enregistrer.
 */
export async function addOfflinePendingSale(
  store: OfflineStore,
  sale: OfflinePendingSaleRow,
): Promise<void> {
  await store.pendingSales.put(sale);

  /*
   * La file a changé : les lecteurs du compteur « N ventes en attente »
   * (`FCT-904`) doivent donc le relire. La notification ne porte aucune
   * valeur : elle ne fait que demander une relecture.
   */
  notifyPendingSalesChanged();
}

/**
 * Compte les ventes **encore à pousser** — `D14`, `D15`.
 *
 * ## L'indicateur « N ventes en attente » ne compte que `pending`
 *
 * Une vente `sent`, `partial` ou `conflict` est **terminale** : elle n'est
 * plus en attente de synchronisation, et le compteur ne doit donc pas
 * l'annoncer comme telle.
 *
 * @param store Base locale.
 * @returns Le nombre de ventes en attente.
 */
export async function countOfflinePendingSales(
  store: OfflineStore): Promise<number> {
  const rows = await store.pendingSales.getAll();

  return rows.filter((row) => row.status === "pending").length;
}
