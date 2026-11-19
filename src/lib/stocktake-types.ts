/**
 * Types de vue de l'**inventaire physique** — `FCT-507`.
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des types,
 * aucune dépendance à Prisma ni à `next-auth`.
 *
 * ## L'écart est **calculé par le serveur**
 *
 * L'opérateur saisit la **quantité comptée** ; l'écart (`comptée − stock`) est
 * calculé **côté serveur**, jamais dans le navigateur : le client ne peut donc
 * pas annoncer un écart différent de celui qui sera écrit.
 *
 * ## Les quantités sont **signées**
 *
 * L'écart est signé : négatif pour un **manque**, positif pour un **surplus**.
 * C'est cette valeur qui est écrite dans le mouvement `ADJUSTMENT`.
 */

/**
 * Lot consommé ou créé par un inventaire physique — `FCT-507`.
 */
export interface StocktakeBatchView {
  /** Numéro du lot. */
  readonly batchNumber: string;
  /** Quantité prélevée (ou versée) sur ce lot. */
  readonly quantity: number;
  /** Date de péremption du lot (format ISO). */
  readonly expirationDate: string;
}

/**
 * Bilan d'un inventaire physique — `FCT-507`, `SEC-01`.
 */
export interface StocktakeOutcomeView {
  /** Identifiant du produit inventorié. */
  readonly productId: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly productName: string;
  /** Unité de vente du produit, telle que stockée. */
  readonly unit: string;
  /** Quantité **comptée** par l'opérateur. */
  readonly countedQuantity: number;
  /** Stock du produit **avant** l'inventaire. */
  readonly stockBefore: number;
  /** Stock du produit **après** l'inventaire. */
  readonly stockAfter: number;
  /** Écart constaté (`comptée − stock`), signé. */
  readonly difference: number;
  /** Coût unitaire figé sur le mouvement (chaîne décimale exacte). */
  readonly unitCost: string;
  /** Lots consommés (manque) ou lot d'ouverture créé (surplus). */
  readonly batches: readonly StocktakeBatchView[];
  /** Motif enregistré — **obligatoire**. */
  readonly reason: string;
  /** Identifiant du mouvement `ADJUSTMENT` écrit (`null` si aucun écart). */
  readonly movementId: string | null;
  /** `true` si une entrée `AuditLog` `STOCK_ADJUST` accompagne le mouvement. */
  readonly audited: boolean;
}

/**
 * Produit proposé par le panneau d'inventaire physique — `FCT-507`.
 */
export interface StocktakeProductOption {
  /** Identifiant du produit (`Product.id`). */
  readonly id: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly name: string;
  /** Unité de vente, telle que stockée. */
  readonly unit: string;
  /** Stock courant du produit (quantité). */
  readonly currentStock: number;
  /** `true` si le produit porte au moins un lot. */
  readonly hasBatches: boolean;
}
