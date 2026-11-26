import type { OfflineStore, OfflineTable } from "@/lib/offline/offline-store";
import type {
  OfflineCategoryRow,
  OfflineCustomerRow,
  OfflineDraftRow,
  OfflineMetaRow,
  OfflinePendingSaleRow,
  OfflineProductRow,
} from "@/lib/offline/offline-types";

/**
 * Implémentation **en mémoire** de la base locale — `D18`.
 *
 * ## Pourquoi elle existe
 *
 * Les tests unitaires s'exécutent dans Node (`vitest`, environnement
 * `node`) : **IndexedDB n'y existe pas**. Les règles de la base locale
 * (lecture du catalogue, écriture d'une vente en attente, persistance
 * immédiate du panier) sont donc vérifiées contre cette implémentation, qui
 * respecte **exactement** le contrat {@link OfflineStore}.
 *
 * Le navigateur, lui, utilise l'implémentation **Dexie**
 * (`src/lib/offline/dexie-store.ts`) : les deux implémentations sont
 * interchangeables, et les mêmes tests les couvrent.
 */

/**
 * Table **en mémoire** — le contrat de l'interface {@link OfflineTable}.
 *
 * @typeParam T Type de la ligne stockée.
 */
class MemoryOfflineTable<T> implements OfflineTable<T> {
  /** Lignes stockées, indexées par clé primaire. */
  private readonly rows = new Map<string, T>();

  /**
   * Extrait la clé primaire d'une ligne.
   *
   * @param row Ligne stockée.
   * @returns La clé primaire.
   */
  private static keyOf(row: unknown): string {
    const record = row as { readonly id?: unknown; readonly key?: unknown };

    if (typeof record.id === "string") {
      return record.id;
    }

    if (typeof record.key === "string") {
      return record.key;
    }

    throw new Error("ligne sans clé primaire.");
  }

  /**
   * Lit une ligne par sa clé primaire.
   *
   * @param key Clé primaire.
   * @returns La ligne, ou `undefined` si elle est absente.
   */
  get(key: string): Promise<T | undefined> {
    return Promise.resolve(this.rows.get(key));
  }

  /**
   * Lit toutes les lignes de la table.
   *
   * @returns Les lignes de la table.
   */
  getAll(): Promise<T[]> {
    return Promise.resolve([...this.rows.values()]);
  }

  /**
   * Écrit une ligne.
   *
   * @param value Ligne à écrire.
   */
  put(value: T): Promise<void> {
    this.rows.set(MemoryOfflineTable.keyOf(value), value);

    return Promise.resolve();
  }

  /**
   * Écrit un lot de lignes.
   *
   * @param values Lignes à écrire.
   */
  putMany(values: readonly T[]): Promise<void> {
    for (const value of values) {
      this.rows.set(MemoryOfflineTable.keyOf(value), value);
    }

    return Promise.resolve();
  }

  /**
   * Supprime une ligne.
   *
   * @param key Clé primaire.
   */
  delete(key: string): Promise<void> {
    this.rows.delete(key);

    return Promise.resolve();
  }

  /**
   * Compte les lignes de la table.
   *
   * @returns Le nombre de lignes.
   */
  count(): Promise<number> {
    return Promise.resolve(this.rows.size);
  }
}

/**
 * Crée une base locale **en mémoire** — `D18`.
 *
 * @returns Une base locale vide, conforme au contrat {@link OfflineStore}.
 */
export function createMemoryOfflineStore(): OfflineStore {
  return {
    products: new MemoryOfflineTable<OfflineProductRow>(),
    categories: new MemoryOfflineTable<OfflineCategoryRow>(),
    customers: new MemoryOfflineTable<OfflineCustomerRow>(),
    pendingSales: new MemoryOfflineTable<OfflinePendingSaleRow>(),
    drafts: new MemoryOfflineTable<OfflineDraftRow>(),
    meta: new MemoryOfflineTable<OfflineMetaRow>(),
  };
}
