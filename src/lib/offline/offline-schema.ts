/**
 * Schéma de la **base locale** — `FCT-902`, `D3`, `D5`.
 *
 * ## Les six tables
 *
 * | Table | Contenu | Décision |
 * | :--- | :--- | :--- |
 * | `products` | catalogue **complet** (produits) | `D4` |
 * | `categories` | catalogue **complet** (catégories) | `D4` |
 * | `customers` | carnet **complet** (clients) | `D4`, `D14` |
 * | `pendingSales` | ventes **en attente** de synchronisation | `D3`, `D9` |
 * | `drafts` | panier en cours (persistance immédiate) | `D3`, `D8` |
 * | `meta` | état de synchronisation et paramètres de la boutique | `D3`, `D5` |
 *
 * ## Le schéma est déclaré **une seule fois**
 *
 * La spécification ci-dessous est l'unique source de vérité : elle est
 * utilisée pour construire la base Dexie (au build) **et** vérifiée par le
 * test du domaine (`D18`). Une table ajoutée à la spécification est donc
 * automatiquement créée dans le navigateur.
 */

/**
 * Nom de la base locale — `D3`.
 *
 * Le nom porte le préfixe de l'application : la base est donc identifiable
 * parmi celles qui partagent l'origine.
 */
export const OFFLINE_DATABASE_NAME = "kwame-offline";

/**
 * Version du schéma de la base locale — `D3`.
 *
 * Dexie applique les migrations de schéma automatiquement : une version
 * supérieure supprime les tables obsolètes et crée les nouvelles.
 */
export const OFFLINE_DATABASE_VERSION = 1;

/**
 * Taille d'un **lot** de téléchargement du catalogue — `D4`.
 *
 * Le catalogue est téléchargé par lots, pour ne jamais faire porter à une
 * seule requête la lecture de tout le catalogue : la taille d'un lot est
 * celle d'une page de grille (`POS_PAGE_SIZE` = 24) multipliée par huit, soit
 * **192 produits** — assez pour saturer le réseau en une requête, assez peu
 * pour rester mémoireux sur un téléphone d'entrée de gamme.
 *
 * La lecture réutilise la **pagination existante** du serveur
 * (`listPosProducts`) : aucune requête Prisma n'est dupliquée (`D4`).
 */
export const OFFLINE_CATALOG_BATCH_SIZE = 192;

/**
 * Fenêtre de **fraîcheur** du catalogue local — `D5`.
 *
 * Le catalogue est retéléchargé lorsqu'il est **absent** ou lorsqu'il a plus
 * de **24 heures**. La date du dernier téléchargement est portée par la
 * table `meta`.
 */
export const OFFLINE_CATALOG_FRESHNESS_MS = 24 * 60 * 60 * 1000;

/**
 * Identifiant du **brouillon** du panier en cours — `D8`.
 *
 * Un seul brouillon est conservé : le panier en cours du poste.
 */
export const OFFLINE_DRAFT_ID = "current";

/**
 * Clé d'état « catalogue téléchargé » dans la table `meta` — `D5`.
 */
export const OFFLINE_META_CATALOG_SYNCED_AT = "catalog.syncedAt";

/**
 * Clé d'état « paramètres de la boutique » dans la table `meta` — `D13`.
 */
export const OFFLINE_META_SHOP = "shop.info";

/**
 * Clé d'état «total de produits téléchargés » dans la table `meta` — `D5`.
 */
export const OFFLINE_META_CATALOG_TOTAL = "catalog.total";

/**
 * Clé d'état « compteur des reçus **provisoires** » — `D13`.
 *
 * Le compteur est **monotone** : deux ventes hors ligne ne peuvent donc
 * jamais porter le même numéro de reçu provisoire, même après une
 * synchronisation qui retire une vente de la file.
 */
export const OFFLINE_META_INVOICE_SEQUENCE = "offline.invoiceSequence";

/**
 * Clé d'état « acquittement de l'**historique local** des refus » — `FCT-903`.
 *
 * L'instant d'acquittement est conservé en base locale : au redémarrage du
 * poste, les refus **déjà vus** ne sont pas resservis, et ceux qui n'ont pas
 * été vus le **sont** — un refus ne disparaît jamais en silence.
 */
export const OFFLINE_META_SYNC_HISTORY_ACK = "sync.history.acknowledgedAt";

/**
 * Spécification d'une table de la base locale — `D3`.
 */
export interface OfflineTableSpec {
  /** Nom de la table dans la base locale. */
  readonly name: string;
  /**
   * Schéma Dexie de la table — `id` est la **clé primaire**, les autres
   * entrées sont des **index**.
   */
  readonly schema: string;
}

/**
 * Spécification des **six tables** de la base locale — `D3`.
 *
 * L'ordre est celui du CDC : catalogue, clients, ventes en attente, panier,
 * état.
 */
export const OFFLINE_TABLE_SPECS: readonly OfflineTableSpec[] = [
  { name: "products", schema: "id, name, categoryId, barcode" },
  { name: "categories", schema: "id, name" },
  { name: "customers", schema: "id, name, phone" },
  { name: "pendingSales", schema: "id, status, createdAt" },
  { name: "drafts", schema: "id, updatedAt" },
  { name: "meta", schema: "key" },
];

/**
 * Construit le **schéma Dexie** de la base locale — `D3`.
 *
 * @returns Le schéma, prêt à être passé à Dexie.
 */
export function buildOfflineDexieSchema(): Record<string, string> {
  const schema: Record<string, string> = {};

  for (const spec of OFFLINE_TABLE_SPECS) {
    schema[spec.name] = spec.schema;
  }

  return schema;
}
