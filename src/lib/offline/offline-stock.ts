import type {
  OfflinePendingSaleRow,
  OfflineProductRow,
} from "@/lib/offline/offline-types";
import { computeStockLevel } from "@/lib/stock-level";

/**
 * Stock **local** — `D11`, `RG-003`.
 *
 * ## Le stock affiché est celui du cache, **décrémenté localement**
 *
 * Hors ligne, le stock d'un produit vient du catalogue mis en cache. Les
 * ventes **en attente** consomment déjà du stock : le poste doit donc le
 * **décompter lui-même**, sinon il pourrait vendre plus que ce qui reste
 * réellement en rayon.
 *
 * ## La décomposition carton et le FEFO ne sont **pas** rejoués
 *
 * Ces règles-là exigent le serveur (lots, péremption, dates de sortie) :
 * elles ne sont donc **pas** rejouées hors ligne. La réconciliation se fait
 * à la synchronisation (`P5.2`), selon la règle « dernier horodatage gagne ».
 *
 * ## Les quantités sont des **milli-unités entières**
 *
 * Le stock du catalogue est une quantité en unités (`Float` au §12) ; les
 * ventes portent des milli-unités (`AD-19`). La comparaison se fait donc
 * **en milli-unités**, sans jamais traverser de flottant pour un montant.
 */

/**
 * Échelle des quantités : milli-unités (`AD-19`).
 */
export const OFFLINE_QUANTITY_SCALE = 1000;

/**
 * Quantités **réservées** par les ventes en attente, par produit — `D11`.
 *
 * ## Seules les ventes **encore à pousser** réservent du stock
 *
 * Une vente `sent`, `partial` ou `conflict` est **terminale** (`D15`) : son
 * stock est déjà celui du **serveur** (`D11`), et la décompter encore
 * ferait croire au caissier que le poste retient des articles qui sont
 * précisément ceux que le serveur a refusé ou déjà consommés.
 *
 * @param pendingSales Ventes en attente de synchronisation.
 * @returns Les milli-unités réservées, indexées par produit.
 */
export function computeOfflineReservedQuantities(
  pendingSales: readonly OfflinePendingSaleRow[],
): Map<string, number> {
  const reserved = new Map<string, number>();

  for (const sale of pendingSales) {
    if (sale.status !== "pending" && sale.status !== "sending") {
      continue;
    }

    for (const line of sale.payload.lines) {
      const previous = reserved.get(line.productId) ?? 0;

      reserved.set(line.productId, previous + line.quantityMilli);
    }
  }

  return reserved;
}

/**
 * Calcule le **stock disponible** d'un produit — `D11`.
 *
 * @param product Produit du catalogue local.
 * @param reservedMilli Quantité réservée par les ventes en attente (milli-unités).
 * @returns Le stock disponible, en milli-unités.
 */
export function computeOfflineAvailableMilli(
  product: OfflineProductRow,
  reservedMilli: number,
): number {
  const baseMilli = Math.round(product.currentStock * OFFLINE_QUANTITY_SCALE);

  return Math.max(0, baseMilli - reservedMilli);
}

/**
 * Calcule le **stock disponible** d'un produit, en unités — `D11`.
 *
 * @param product Produit du catalogue local.
 * @param reservedMilli Quantité réservée par les ventes en attente (milli-unités).
 * @returns Le stock disponible, en unités.
 */
export function computeOfflineAvailableStock(
  product: OfflineProductRow,
  reservedMilli: number,
): number {
  return computeOfflineAvailableMilli(product, reservedMilli) / OFFLINE_QUANTITY_SCALE;
}

/**
 * Applique le **décrément local** aux tuiles du catalogue — `D11`.
 *
 * La tuile affichée porte le stock **disponible** (catalogue moins ventes en
 * attente) et l'état de stock correspondant : le caissier voit donc, hors
 * ligne, ce qu'il peut réellement vendre.
 *
 * @param items Tuiles du catalogue local.
 * @param reservedMilli Quantités réservées, indexées par produit.
 * @returns Les tuiles, stock décrémenté.
 */
export function applyOfflineStockToTiles(
  items: readonly OfflineProductRow[],
  reservedMilli: ReadonlyMap<string, number>,
): OfflineProductRow[] {
  return items.map((item) => {
    const available = computeOfflineAvailableStock(
      item,
      reservedMilli.get(item.id) ?? 0,
    );

    return {
      ...item,
      currentStock: available,
      stockLevel: computeStockLevel(available, item.alertThreshold),
    };
  });
}

/**
 * Résultat du **contrôle de stock local** — `D11`.
 */
export type OfflineStockCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly productId: string; readonly availableMilli: number };

/**
 * Vérifie qu'un panier **tient** dans le stock local — `D11`.
 *
 * Une ligne dont le stock local est insuffisant **refuse** la vente
 * (`stock-unavailable`) : mieux vaut refuser une vente que d'encaisser un
 * article qui n'existe plus en rayon.
 *
 * @param lines Lignes du panier (produit et quantité).
 * @param products Catalogue local, indexé par produit.
 * @param reservedMilli Quantités réservées, indexées par produit.
 * @returns Le résultat du contrôle.
 */
export function checkOfflineStockAvailability(
  lines: readonly { readonly productId: string; readonly quantityMilli: number }[],
  products: ReadonlyMap<string, OfflineProductRow>,
  reservedMilli: ReadonlyMap<string, number>,
): OfflineStockCheck {
  for (const line of lines) {
    const product = products.get(line.productId);

    /*
     * Un produit **absent** du cache local ne peut pas être vendu : le poste
     * n'en connaît ni le prix ni le stock. La vente est donc refusée, comme
     * le fait le serveur pour un produit inconnu (`unknown-product`).
     */
    if (product === undefined) {
      return { ok: false, productId: line.productId, availableMilli: 0 };
    }

    const available = computeOfflineAvailableMilli(
      product,
      reservedMilli.get(line.productId) ?? 0,
    );

    if (line.quantityMilli > available) {
      return {
        ok: false,
        productId: line.productId,
        availableMilli: available,
      };
    }
  }

  return { ok: true };
}
