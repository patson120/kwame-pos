import type { Prisma } from "@prisma/client";

/**
 * Journal d'audit des **réceptions de stock** — `SEC-01`, `FCT-505`,
 * `RG-004`, `NFR-03`.
 *
 * ## Pourquoi ce module existe
 *
 * Une réception de lot **augmente** le stock et **crée** de la valeur : c'est
 * la seule opération qui fait entrer de la marchandise dans la boutique. Elle
 * est **saisie à la main** — donc sujette à l'erreur — et c'est le vecteur
 * du « stock fantôme » : un écart de stock constaté en fin de mois n'est
 * **imputable** que si l'entrée est tracée.
 *
 * Les **sorties** de stock sont toutes tracées (`STOCK_ADJUST`), les réceptions
 * de **bon de commande** le sont (`PURCHASE_ORDER_RECEIVE`) : la réception de
 * lot **manuelle** était la seule entrée de valeur non tracée. Ce module
 * ferme cet écart.
 *
 * ## Le style d'écriture est **celui du dépôt**
 *
 * Le module reprend le modèle de `product-audit.ts` : une fonction de
 * **construction** du détail (`buildStockInAuditDetails`) et une fonction
 * d'**écriture** (`appendStockInAuditEntry`). Il n'existe donc qu'un seul
 * style d'écriture d'audit dans le dépôt.
 *
 * ## Append-only — `SEC-01`
 *
 * Le journal est **strictement append-only** : ce module n'expose qu'une
 * opération d'**écriture**. Aucune fonction de mise à jour ni de suppression
 * n'existe dans le code applicatif.
 *
 * ## Le détail est une **liste blanche**
 *
 * Le contenu de `details` est construit **explicitement**, champ par champ,
 * à partir d'une liste blanche : il n'est **jamais** la sérialisation
 * aveugle d'un objet métier. Aucun secret, aucun champ libre, aucune donnée
 * d'authentification n'y figure. Les montants sont des **chaînes décimales
 * exactes** (`"290.00"`) : ils ne transitent jamais par un `Float` (`RG-014`).
 *
 * ## La trace est **atomique** avec le mouvement de stock
 *
 * L'écriture passe par le client de transaction fourni par l'appelant :
 * l'entrée de journal est donc écrite **dans la même transaction** que le
 * lot, l'incrément de stock et le mouvement `PURCHASE_IN` (`RG-001`,
 * `NFR-03`). Une réception refusée ne laisse **ni** mouvement **ni** trace.
 */

/**
 * Action du journal d'audit tracée par la **réception de stock** — `SEC-01`.
 *
 * `STOCK_IN` appartient à la famille `STOCK_*` déjà ouverte (`CDC v2.12`) :
 * le vocabulaire des actions d'audit est **ouvert**, aucune modification du
 * modèle `AuditLog` n'est nécessaire.
 */
export const STOCK_IN_AUDIT_ACTION = "STOCK_IN";

/**
 * Champs du détail d'une réception de stock — **liste blanche** (`SEC-01`).
 *
 * La liste est **explicite** : elle est vérifiée par la preuve
 * `src/lib/__tests__/p71-stock-in-proof.test.ts`, qui échoue si une
 * réception écrit un champ **en dehors** de cette liste.
 */
export const STOCK_IN_AUDIT_DETAIL_FIELDS = [
  "productId",
  "productName",
  "batchNumber",
  "quantity",
  "unitCost",
  "totalCost",
  "expirationDate",
  "purchaseOrderId",
  "stockBefore",
  "stockAfter",
  "reason",
  "actorId",
] as const;

/**
 * Détail d'une **réception de stock** — `SEC-01`, `FCT-505`.
 */
export interface StockInAuditDetails {
  /** Identifiant du produit reçu. */
  readonly productId: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly productName: string;
  /** Numéro de lot reçu. */
  readonly batchNumber: string;
  /** Quantité reçue. */
  readonly quantity: number;
  /** Coût unitaire de l'entrée (chaîne décimale exacte). */
  readonly unitCost: string;
  /** Montant total de l'entrée (chaîne décimale exacte). */
  readonly totalCost: string;
  /** Date de péremption du lot (format ISO). */
  readonly expirationDate: string;
  /** Bon de commande auquel la réception est rattachée (`null` si réception manuelle). */
  readonly purchaseOrderId: string | null;
  /** Stock du produit **avant** la réception. */
  readonly stockBefore: number;
  /** Stock du produit **après** la réception. */
  readonly stockAfter: number;
  /** Motif retenu pour le mouvement `PURCHASE_IN`. */
  readonly reason: string;
  /** Identifiant de l'auteur de la réception. */
  readonly actorId: string;
}

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une **réception de
 * stock** — la **liste blanche** est appliquée champ par champ.
 *
 * @param details Détail de la réception (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildStockInAuditDetails(details: StockInAuditDetails): string {
  return JSON.stringify({
    productId: details.productId,
    productName: details.productName,
    batchNumber: details.batchNumber,
    quantity: details.quantity,
    unitCost: details.unitCost,
    totalCost: details.totalCost,
    expirationDate: details.expirationDate,
    purchaseOrderId: details.purchaseOrderId,
    stockBefore: details.stockBefore,
    stockAfter: details.stockAfter,
    reason: details.reason,
    actorId: details.actorId,
  });
}

/**
 * Ajoute une entrée au journal — **append-only** (`SEC-01`).
 *
 * L'écriture passe par le client de transaction fourni par l'appelant :
 * l'entrée de journal est donc **atomique** avec l'écriture métier qu'elle
 * trace (une réception qui n'écrirait pas son entrée de journal — ou dont
 * l'entrée échouerait — est **annulée** par le rollback, `RG-001`).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de la réception.
 * @param action Action tracée.
 * @param details Contenu JSON de l'entrée.
 */
export async function appendStockInAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: typeof STOCK_IN_AUDIT_ACTION,
  details: string,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      details,
    },
  });
}
