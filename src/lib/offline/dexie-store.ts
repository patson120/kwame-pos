import type { Table } from "dexie";

import {
  buildOfflineDexieSchema,
  OFFLINE_DATABASE_NAME,
  OFFLINE_DATABASE_VERSION,
} from "@/lib/offline/offline-schema";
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
 * Implémentation **Dexie** de la base locale — `D3`, `FCT-902`.
 *
 * ## Le module n'est chargé **que dans le navigateur**
 *
 * `dexie` n'est importé **dynamiquement**, à l'ouverture de la base : le
 * bundle serveur ne contient donc jamais la base locale, et l'ouverture
 * n'est tentée **que** dans un navigateur (`typeof window !== "undefined"`).
 *
 * ## L'adaptateur est **mince**
 *
 * Il ne fait que traduire l'interface {@link OfflineTable} en opérations
 * Dexie. Toutes les règles (lecture du catalogue, file de synchronisation,
 * persistance du panier) vivent dans les modules **purs** de
 * `src/lib/offline/`.
 */

/**
 * Table Dexie **typée** — le contrat de l'interface {@link OfflineTable}.
 */
type DexieTable<T> = Table<T, string>;

/**
 * Adaptateur Dexie d'une table — `D3`.
 *
 * @param table Table Dexie sous-jacente.
 * @returns L'implémentation de l'interface {@link OfflineTable}.
 */
function adaptDexieTable<T>(table: DexieTable<T>): OfflineTable<T> {
  return {
    get: async (key: string): Promise<T | undefined> => table.get(key),
    getAll: async (): Promise<T[]> => table.toArray(),
    put: async (value: T): Promise<void> => {
      await table.put(value);
    },
    putMany: async (values: readonly T[]): Promise<void> => {
      if (values.length === 0) {
        return;
      }

      await table.bulkPut([...values]);
    },
    delete: async (key: string): Promise<void> => {
      await table.delete(key);
    },
    count: async (): Promise<number> => table.count(),
  };
}

/**
 * Ouvre la base locale **Dexie** — `D3`.
 *
 * La base n'est ouverte que dans un navigateur : l'appel hors navigateur est
 * une **erreur explicite**, jamais un silence — l'appelant doit savoir que
 * la base locale n'est pas disponible.
 *
 * @returns La base locale ouverte.
 */
export async function openDexieOfflineStore(): Promise<OfflineStore> {
  if (typeof window === "undefined") {
    throw new Error("la base locale n'est disponible que dans un navigateur.");
  }

  const { default: DexieBase } = await import("dexie");

  const database = new DexieBase(OFFLINE_DATABASE_NAME);

  database
    .version(OFFLINE_DATABASE_VERSION)
    .stores(buildOfflineDexieSchema());

  await database.open();

  return {
    products: adaptDexieTable(database.table<OfflineProductRow, string>("products")),
    categories: adaptDexieTable(
      database.table<OfflineCategoryRow, string>("categories"),
    ),
    customers: adaptDexieTable(
      database.table<OfflineCustomerRow, string>("customers"),
    ),
    pendingSales: adaptDexieTable(
      database.table<OfflinePendingSaleRow, string>("pendingSales"),
    ),
    drafts: adaptDexieTable(database.table<OfflineDraftRow, string>("drafts")),
    meta: adaptDexieTable(database.table<OfflineMetaRow, string>("meta")),
  };
}
