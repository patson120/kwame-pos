/**
 * Types de vue du moteur de lots et de pertes — `FCT-504`, `FCT-505`,
 * `RG-004`, `RG-006`, `RG-007`.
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
 * **chaîne décimale exacte** (`"290.00"`), que l'interface formate avec
 * `formatFCFA()` (`RG-029`).
 */

/**
 * Types de sortie par perte proposés par l'interface — `RG-004`, `FCT-504`.
 *
 * Le type `ADJUSTMENT` existe dans le modèle `MovementType` mais **n'est pas
 * proposé** ici : l'inventaire physique (`FCT-507`) relève du sous-lot `P2.4`.
 */
export const LOSS_TYPES = [
  "LOSS_EXPIRED",
  "LOSS_DAMAGED",
  "LOSS_STOLEN",
] as const;

/** Type de sortie par perte proposé par l'interface — `RG-004`. */
export type LossType = (typeof LOSS_TYPES)[number];

/**
 * Types d'écriture de stock proposés par le service de pertes.
 *
 * `ADJUSTMENT` est **supporté par le service** (quantité signée, motif
 * obligatoire) mais **n'est pas exposé** par l'interface : l'inventaire
 * physique (`FCT-507`) arrive en `P2.4`.
 */
export type StockWriteType = LossType | "ADJUSTMENT";

/**
 * Correspondance type de perte → clé de traduction de son libellé
 * (namespace `batches`).
 */
export const LOSS_TYPE_LABEL_KEYS = {
  LOSS_EXPIRED: "lossTypes.expired",
  LOSS_DAMAGED: "lossTypes.damaged",
  LOSS_STOLEN: "lossTypes.stolen",
} as const satisfies Record<LossType, string>;

/**
 * Vérifie qu'une valeur est un type de perte proposé par l'interface.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si le type est connu.
 */
export function isLossType(value: string): value is LossType {
  return (LOSS_TYPES as readonly string[]).includes(value);
}

/**
 * Bilan d'une réception de lot — `RG-005`, `FCT-505`.
 */
export interface BatchOutcomeView {
  /** Identifiant du produit concerné. */
  readonly productId: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly productName: string;
  /** Unité de vente du produit, telle que stockée. */
  readonly unit: string;
  /** Numéro de lot reçu. */
  readonly batchNumber: string;
  /** Quantité reçue. */
  readonly quantity: number;
  /** Date de péremption du lot (format ISO). */
  readonly expirationDate: string;
  /** Stock du produit **avant** la réception. */
  readonly stockBefore: number;
  /** Stock du produit **après** la réception. */
  readonly stockAfter: number;
  /** Coût unitaire d'achat figé sur le mouvement (chaîne décimale exacte). */
  readonly unitCost: string;
  /** Montant de l'entrée de stock (chaîne décimale exacte). */
  readonly totalCost: string;
  /** Motif retenu pour le mouvement. */
  readonly reason: string;
  /** Identifiant du mouvement `PURCHASE_IN` écrit. */
  readonly movementId: string;
  /**
   * Numéro du **lot d'ouverture** créé (`null` si aucun n'a été nécessaire).
   *
   * Le lot d'ouverture couvre le **stock déjà en place** du produit, qui ne
   * portait **aucun lot** : il est créé pour que l'invariant « `Σ lots =
   * currentStock` » (§14.5) tienne **exactement**.
   */
  readonly openingBatchNumber: string | null;
  /** Quantité du lot d'ouverture (stock existant repris), `null` s'il n'y en a pas. */
  readonly openingBatchQuantity: number | null;
  /** Date de péremption du lot d'ouverture (format ISO), `null` s'il n'y en a pas. */
  readonly openingBatchExpirationDate: string | null;
}

/**
 * Lot consommé par une sortie par perte — `RG-004`, `RG-006`.
 */
export interface LossBatchView {
  /** Numéro de lot consommé. */
  readonly batchNumber: string;
  /** Quantité prélevée sur ce lot. */
  readonly quantity: number;
  /** Date de péremption du lot (format ISO). */
  readonly expirationDate: string;
}

/**
 * Bilan d'une sortie par perte — `RG-004`, `FCT-504`, `CTX-02`.
 */
export interface LossOutcomeView {
  /** Identifiant du produit concerné. */
  readonly productId: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly productName: string;
  /** Unité de vente du produit, telle que stockée. */
  readonly unit: string;
  /** Type de sortie appliqué. */
  readonly type: StockWriteType;
  /** Quantité sortie (magnitude). */
  readonly quantity: number;
  /** Stock du produit **avant** la sortie. */
  readonly stockBefore: number;
  /** Stock du produit **après** la sortie. */
  readonly stockAfter: number;
  /** Coût unitaire d'achat figé au moment de la perte (chaîne décimale). */
  readonly unitCost: string;
  /** Valeur de la perte au prix d'achat (chaîne décimale exacte). */
  readonly lossAmount: string;
  /** Lots consommés (vide si le produit n'est pas suivi en lot). */
  readonly batches: readonly LossBatchView[];
  /** Motif enregistré — **obligatoire** (`RG-004`). */
  readonly reason: string;
  /** Identifiant du mouvement de stock écrit. */
  readonly movementId: string;
  /** `true` si une entrée `AuditLog` `STOCK_ADJUST` accompagne le mouvement. */
  readonly audited: boolean;
}

/**
 * Suggestion de remise pour écouler un lot — `RG-007`.
 *
 * ## Le plancher
 *
 * `isProfitable` vaut `false` lorsque la remise faisant passer le prix de
 * vente **sous le prix d'achat** (`costPrice`) : la suggestion indique alors
 * « remise non rentable » **au lieu** d'un pourcentage (`rate = null`).
 */
export interface DiscountSuggestionView {
  /** Taux de remise conseillé, en pourcentage (`null` si non rentable). */
  readonly rate: number | null;
  /** `false` si la remise fait descendre le prix sous le prix d'achat. */
  readonly isProfitable: boolean;
  /** Prix de vente conseillé (chaîne décimale exacte, `null` si non rentable). */
  readonly suggestedPrice: string | null;
  /** Prix de vente courant (chaîne décimale exacte). */
  readonly sellPrice: string;
  /** Prix d'achat — plancher de la suggestion (chaîne décimale exacte). */
  readonly costPrice: string;
}

/**
 * Statut de péremption d'un lot — `RG-007`.
 *
 * - `expiring` : la péremption tombe dans les 30 jours (inclus) ;
 * - `expired` : la péremption est **dépassée** (statut « périmé »).
 */
export type ExpiryStatus = "expired" | "expiring";

/**
 * Alerte de péremption d'un lot — `RG-007`, `FCT-505`.
 *
 * Le calcul est effectué **côté serveur** : l'interface ne redérive jamais le
 * délai restant.
 */
export interface ExpiryAlertView {
  /** Identifiant du produit concerné. */
  readonly productId: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly productName: string;
  /** Unité de vente du produit, telle que stockée. */
  readonly unit: string;
  /** Numéro de lot. */
  readonly batchNumber: string;
  /** Quantité **non soldée** du lot. */
  readonly quantity: number;
  /** Date de péremption du lot (format ISO). */
  readonly expirationDate: string;
  /** Jours restants avant péremption (négatif si le lot est périmé). */
  readonly daysRemaining: number;
  /** Statut de péremption du lot. */
  readonly status: ExpiryStatus;
  /** Seuil d'alerte appliqué, en jours (30). */
  readonly thresholdDays: number;
  /**
   * Suggestion de remise (`null` pour un lot déjà périmé : une remise n'a de
   * sens que sur un lot encore vendable).
   */
  readonly discount: DiscountSuggestionView | null;
}

/**
 * Badge de péremption affiché sur la fiche produit — `RG-007`.
 */
export interface ExpiryBadgeView {
  /** Jours restants avant péremption (négatif si le lot est périmé). */
  readonly daysRemaining: number;
  /** Statut de péremption. */
  readonly status: ExpiryStatus;
  /** Numéro de lot le plus proche de la péremption. */
  readonly batchNumber: string;
}

/**
 * Produit proposé par les panneaux « Réception de lot » et « Sorties par
 * perte » — `FCT-504`, `FCT-505`.
 */
export interface BatchProductOption {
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
  /**
   * `true` si une réception de lot est possible sur ce produit.
   *
   * Elle l'est pour tout produit **suivi en stock** : un produit qui ne
   * porte encore aucun lot mais possède du stock reçoit alors un **lot
   * d'ouverture** (quantité = stock exact, péremption fournie par
   * l'opérateur), qui préserve l'invariant « `Σ lots = currentStock` »
   * (§14.5) au lieu de l'interdire.
   */
  readonly canReceiveBatch: boolean;
  /**
   * `true` si la réception exige la **date de péremption du stock existant**.
   *
   * C'est le cas — et **seulement** ce cas — d'un produit **sans lot** dont le
   * stock est **non nul** : la date de péremption de ce stock n'est connue que
   * de l'opérateur, l'application n'en invente aucune.
   */
  readonly requiresOpeningExpirationDate: boolean;
}
