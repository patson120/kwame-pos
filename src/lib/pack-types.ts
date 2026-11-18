/**
 * Types de vue du moteur de décomposition carton → détail — `FCT-503`,
 * `RG-002`.
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des
 * types, aucune dépendance à Prisma ni à `next-auth`. Les composants clients
 * peuvent donc typer les données reçues du serveur **sans** importer le
 * moindre module serveur.
 *
 * ## Les montants sont transportés en **chaîne**
 *
 * Les coûts unitaires sont stockés en `Decimal @db.Decimal(12, 2)` (`RG-014`) :
 * ils **jamais** ne transitent par un `Float`. Le serveur les sérialise donc en
 * **chaîne décimale exacte** (`"6500.00"`), que l'interface formate avec
 * `formatFCFA()` (`RG-029`).
 */

/**
 * Bilan d'une décomposition — `RG-002`.
 *
 * Les montants (coûts unitaires) sont transportés en **chaîne décimale
 * exacte** : ils sont stockés en `Decimal @db.Decimal(12, 2)` (`RG-014`) et ne
 * transitent donc **jamais** par un `Float`.
 */
export interface PackBreakdownOutcomeView {
  /** Identifiant du carton parent décomposé. */
  readonly parentProductId: string;
  /** Nom du carton parent, tel que stocké (`I18N-04`). */
  readonly parentName: string;
  /** Unité de vente du carton parent, telle que stockée. */
  readonly parentUnit: string;
  /** Identifiant du produit détail libéré. */
  readonly childProductId: string;
  /** Nom du produit détail, tel que stocké (`I18N-04`). */
  readonly childName: string;
  /** Unité de vente du produit détail, telle que stockée. */
  readonly childUnit: string;
  /** Nombre d'unités détail contenues dans un carton (`packSize`). */
  readonly packSize: number;
  /** Nombre de cartons décomposés. */
  readonly packCount: number;
  /** Stock du carton parent **avant** l'opération. */
  readonly parentStockBefore: number;
  /** Stock du carton parent **après** l'opération. */
  readonly parentStockAfter: number;
  /** Stock du produit détail **avant** l'opération. */
  readonly childStockBefore: number;
  /** Stock du produit détail **après** l'opération. */
  readonly childStockAfter: number;
  /** Numéro du lot parent prélevé (`null` si le parent n'est pas suivi en stock). */
  readonly batchNumber: string | null;
  /** Quantité du lot parent **avant** l'opération (`null` si aucun lot). */
  readonly batchQuantityBefore: number | null;
  /** Quantité du lot parent **après** l'opération (`null` si aucun lot). */
  readonly batchQuantityAfter: number | null;
  /** Numéro du lot créé sur le produit détail (`null` si aucun lot n'est créé). */
  readonly childBatchNumber: string | null;
  /** Coût unitaire du carton parent, en chaîne décimale exacte. */
  readonly parentUnitCost: string;
  /** Coût unitaire du produit détail, en chaîne décimale exacte. */
  readonly childUnitCost: string;
  /** Nombre de mouvements `PACK_BREAKDOWN` écrits (2 par carton décomposé). */
  readonly movementCount: number;
  /**
   * Motif retenu pour les mouvements — **identifiant métier** stable quand
   * l'opérateur ne saisit rien, **saisie libre** conservée telle quelle
   * sinon. Le libellé humain est **dérivé à la lecture** de cet identifiant
   * (`src/lib/pack-reason.ts`), jamais stocké.
   */
  readonly reason: string;
}

/**
 * Carton parent proposé à la décomposition — `FCT-503`.
 *
 * L'interface `/inventory` propose la décomposition à partir de cette liste :
 * elle affiche le détail associé, la taille du pack et le stock parent
 * disponible avant de confirmer l'opération.
 */
export interface PackCandidate {
  /** Identifiant du carton parent (`Product.id`). */
  readonly id: string;
  /** Nom du carton parent, tel que stocké (`I18N-04`). */
  readonly name: string;
  /** Unité de vente du carton parent, telle que stockée. */
  readonly unit: string;
  /** Identifiant du produit détail. */
  readonly childId: string;
  /** Nom du produit détail, tel que stocké (`I18N-04`). */
  readonly childName: string;
  /** Unité de vente du produit détail, telle que stockée. */
  readonly childUnit: string;
  /** Nombre d'unités détail contenues dans un carton (`packSize`). */
  readonly packSize: number;
  /** Stock disponible du carton parent. */
  readonly parentStock: number;
  /** Stock courant du produit détail. */
  readonly childStock: number;
  /** `true` si le carton parent est suivi en stock (donc doté de lots). */
  readonly trackStock: boolean;
  /** Numéro du lot parent le plus proche de la péremption (`null` si aucun lot). */
  readonly batchNumber: string | null;
  /** Quantité du lot parent le plus proche de la péremption (`null` si aucun lot). */
  readonly batchQuantity: number | null;
  /** Date de péremption du lot parent, au format ISO (`null` si aucun lot). */
  readonly batchExpirationDate: string | null;
}
