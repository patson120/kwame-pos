import { BATCH_RECEIPT_REASON_CODE } from "@/lib/batch-reason";
import { PACK_BREAKDOWN_REASON_CODE } from "@/lib/pack-reason";

/**
 * Vocabulaire et types de vue de l'**historique des mouvements de stock** —
 * `FCT-506`.
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des types
 * et des constantes, sans dépendance à Prisma ni à `next-intl`. Les composants
 * clients peuvent donc typer les données reçues du serveur **sans** importer
 * le moindre module serveur.
 *
 * ## Les mouvements sont **immuables** — `SEC-01`
 *
 * `StockMovement` est le **grand livre** du stock : il n'est jamais modifié ni
 * supprimé. L'historique est donc une lecture **pure** : aucune Server Action
 * d'écriture n'est exposée pour ce module (`FCT-506`, `SEC-01`).
 *
 * ## Les quantités sont **signées** — `RG-001`
 *
 * La quantité d'un mouvement est **signée** : positive pour une entrée
 * (`PURCHASE_IN`, `PACK_BREAKDOWN` sur le détail), négative pour une sortie
 * (`SALE_OUT`, `LOSS_*`, `PACK_BREAKDOWN` sur le parent, `ADJUSTMENT` négatif).
 * L'interface affiche donc la quantité **telle qu'elle est stockée** : aucune
 * reconstruction du signe n'est faite à la lecture.
 *
 * ## Les motifs sont des **identifiants** — `I18N-03`
 *
 * Certains motifs sont des **identifiants métier** indépendants de la langue
 * (`BATCH_RECEIPT`, `PACK_BREAKDOWN`) : leur libellé humain est **dérivé à la
 * lecture**. Les motifs saisis par l'opérateur (pertes, inventaire) sont
 * affichés **tels quels** : l'application ne les interprète pas.
 */

/**
 * Types de mouvement de l'historique — `FCT-506`.
 *
 * La liste reprend **exactement** l'énumération `MovementType` du modèle
 * `StockMovement` (§12) : un mouvement écrit par un autre sous-lot (vente
 * `P3`, perte `P2.3`) est donc affiché ici sans traitement particulier.
 */
export const MOVEMENT_TYPES = [
  "PURCHASE_IN",
  "SALE_OUT",
  "LOSS_EXPIRED",
  "LOSS_DAMAGED",
  "LOSS_STOLEN",
  "PACK_BREAKDOWN",
  "ADJUSTMENT",
] as const;

/** Type de mouvement — union de littéraux, jamais `string`. */
export type MovementTypeKey = (typeof MOVEMENT_TYPES)[number];

/**
 * Correspondance type de mouvement → clé de traduction de son libellé
 * (namespace `movements`).
 */
export const MOVEMENT_TYPE_LABEL_KEYS = {
  PURCHASE_IN: "types.purchaseIn",
  SALE_OUT: "types.saleOut",
  LOSS_EXPIRED: "types.lossExpired",
  LOSS_DAMAGED: "types.lossDamaged",
  LOSS_STOLEN: "types.lossStolen",
  PACK_BREAKDOWN: "types.packBreakdown",
  ADJUSTMENT: "types.adjustment",
} as const satisfies Record<MovementTypeKey, string>;

/**
 * Vérifie qu'une valeur est un type de mouvement connu — `FCT-506`.
 *
 * La valeur provient du filtre d'URL : elle est donc **revalidée** avant
 * d'atteindre la base (`NFR-03`).
 *
 * @param value Valeur à vérifier.
 * @returns `true` si le type est connu.
 */
export function isMovementType(value: string): value is MovementTypeKey {
  return (MOVEMENT_TYPES as readonly string[]).includes(value);
}

/**
 * Revalide un type de mouvement **lu en base** — `FCT-506`.
 *
 * La colonne `StockMovement.type` est une énumération PostgreSQL : la valeur
 * relue appartient donc déjà à l'ensemble des sept types. La revalidation
 * reste **explicite** : elle protège l'interface d'une valeur inattendue
 * (base migrée à la main, fixture importée) **sans** faire confiance au typage
 * TypeScript, et elle évite tout cast non contrôlé.
 *
 * @param value Valeur lue en base.
 * @returns Le type applicatif, ou `null` si la valeur est inconnue.
 */
export function toMovementTypeKey(value: string): MovementTypeKey | null {
  return isMovementType(value) ? value : null;
}

/**
 * Identifiant métier stable du motif de **réception d'un bon de commande** —
 * `FCT-602`.
 *
 * Comme `BATCH_RECEIPT` et `PACK_BREAKDOWN`, c'est un **identifiant**
 * indépendant de la langue : le libellé humain est **dérivé à la lecture**.
 */
export const PURCHASE_ORDER_RECEIPT_REASON_CODE = "PURCHASE_ORDER";

/**
 * Correspondance identifiant métier de motif → clé de traduction du libellé
 * humain (namespace `movements`).
 */
export const MOVEMENT_REASON_MESSAGE_KEYS = {
  BATCH_RECEIPT: "reasons.batchReceipt",
  PACK_BREAKDOWN: "reasons.packBreakdown",
  PURCHASE_ORDER: "reasons.purchaseOrder",
} as const satisfies Record<string, string>;

/**
 * Clé de traduction du libellé humain d'un motif de mouvement.
 *
 * Le type est **restreint** aux clés réellement présentes dans le namespace
 * `movements` : une clé de traduction inexistante est donc une **erreur de
 * compilation**, et non un libellé vide affiché à l'écran.
 */
export type MovementReasonMessageKey =
  (typeof MOVEMENT_REASON_MESSAGE_KEYS)[keyof typeof MOVEMENT_REASON_MESSAGE_KEYS];

/**
 * Retrouve la clé de traduction du libellé humain d'un motif **stocké**.
 *
 * @param reason Motif lu en base.
 * @returns La clé de traduction si le motif est un identifiant connu, `null`
 *          sinon — un motif saisi par l'opérateur s'affiche alors tel quel.
 */
export function movementReasonMessageKey(
  reason: string,
): MovementReasonMessageKey | null {
  switch (reason) {
    case BATCH_RECEIPT_REASON_CODE:
      return MOVEMENT_REASON_MESSAGE_KEYS.BATCH_RECEIPT;
    case PACK_BREAKDOWN_REASON_CODE:
      return MOVEMENT_REASON_MESSAGE_KEYS.PACK_BREAKDOWN;
    case PURCHASE_ORDER_RECEIPT_REASON_CODE:
      return MOVEMENT_REASON_MESSAGE_KEYS.PURCHASE_ORDER;
    default:
      return null;
  }
}

/**
 * Mouvement de stock affiché dans l'historique — `FCT-506`.
 */
export interface StockMovementItem {
  /** Identifiant du mouvement. */
  readonly id: string;
  /** Identifiant du produit concerné. */
  readonly productId: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly productName: string;
  /** Unité de vente du produit, telle que stockée. */
  readonly unit: string;
  /** Type du mouvement. */
  readonly type: MovementTypeKey;
  /** Quantité **signée** (positive : entrée, négative : sortie). */
  readonly quantity: number;
  /** Coût unitaire figé sur le mouvement (chaîne décimale exacte). */
  readonly unitCost: string;
  /** Motif du mouvement (`null` si aucun). */
  readonly reason: string | null;
  /** Nom de l'auteur du mouvement (`null` si l'auteur a été supprimé). */
  readonly authorName: string | null;
  /** Identifiant de la vente liée (`null` hors mouvement de vente). */
  readonly saleId: string | null;
  /**
   * Référence de la vente liée (`null` hors mouvement de vente).
   *
   * Le CDC exige que l'historique conserve la **trace `saleId`**
   * (§16.4, livrable 2.7) : la référence de ticket (`REC-…`) est affichée
   * pour que l'opérateur puisse rapprocher le mouvement d'une vente.
   */
  readonly saleReference: string | null;
  /** Date du mouvement (format ISO). */
  readonly createdAt: string;
}

/**
 * Page de l'historique des mouvements — `FCT-506`.
 */
export interface MovementListResult {
  /** Mouvements de la page courante. */
  readonly items: readonly StockMovementItem[];
  /** Nombre total de mouvements correspondant aux filtres. */
  readonly total: number;
  /** Page courante (1-based). */
  readonly page: number;
  /** Taille de page. */
  readonly pageSize: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
}

/**
 * Produit proposé par le filtre « produit » de l'historique — `FCT-506`.
 */
export interface MovementProductOption {
  /** Identifiant du produit (`Product.id`). */
  readonly id: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly name: string;
}
