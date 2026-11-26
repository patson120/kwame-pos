import { openDexieOfflineStore } from "@/lib/offline/dexie-store";
import type { OfflineStore } from "@/lib/offline/offline-store";

/**
 * Accès à la **base locale** du poste — `D3`, `FCT-902`.
 *
 * ## La base est **ouverte une seule fois**
 *
 * L'ouverture d'une base IndexedDB est **asynchrone** : l'ouvrir à chaque
 * lecture multiplierait les transactions. L'instance est donc mémorisée, et
 * une ouverture **en échec** n'est pas mémorisée — la tentative suivante
 * repart à zéro (une base verrouillée par une autre version de
 * l'application ne doit pas figer le poste).
 *
 * ## La base n'existe **que dans un navigateur**
 *
 * Sur le serveur, `getOfflineStore()` **échoue explicitement** : une donnée
 * métier ne doit jamais être lue depuis une base absente en silence.
 */

/** Instance de la base locale, une fois ouverte. */
let storePromise: Promise<OfflineStore> | null = null;

/**
 * Ouvre (ou restitue) la base locale — `D3`.
 *
 * @returns La base locale.
 */
export async function getOfflineStore(): Promise<OfflineStore> {
  if (storePromise === null) {
    storePromise = openDexieOfflineStore().catch((error: unknown) => {
      storePromise = null;

      throw error;
    });
  }

  return storePromise;
}
