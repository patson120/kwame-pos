import type { Prisma } from "@prisma/client";

/**
 * Journal d'audit des **décompositions de carton** — `SEC-01`, `FCT-503`,
 * `RG-002`, `RG-001`, `NFR-03`.
 *
 * ## Pourquoi ce module existe
 *
 * La décomposition de carton **transforme la composition du stock** : un
 * carton-parent devient des unités détail, dans **un autre lot**, avec
 * **un autre stock**. La marchandise **bouge** sans que la valeur totale du
 * stock ne change (CDC v2.28 : la décomposition n'est **pas** une entrée de
 * valeur — elle n'appelle donc **pas** d'entrée `STOCK_IN`).
 *
 * Les **mouvements** `PACK_BREAKDOWN` portent déjà l'auteur et l'horodatage,
 * mais ils **n'apparaissent pas** dans le **journal d'audit** — l'écran
 * `/admin/audit`, qui est la seule source de réponse à la question « *qui a
 * décomposé quoi, quand et pourquoi ?* ». C'était le **dernier** écart de
 * l'inventaire anti-fraude : toutes les autres opérations sensibles étaient
 * tracées.
 *
 * ## Le style d'écriture est **celui du dépôt**
 *
 * Le module reprend le modèle de `stock-in-audit.ts` (sous-lot `P7.1`) : une
 * fonction de **construction** du détail (`buildPackBreakdownAuditDetails`)
 * et une fonction d'**écriture** (`appendPackBreakdownAuditEntry`). Il
 * n'existe donc qu'un seul style d'écriture d'audit dans le dépôt.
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
 * d'authentification n'y figure.
 *
 * ## La trace est **atomique** avec les mouvements de stock
 *
 * L'écriture passe par le client de transaction fourni par l'appelant :
 * l'entrée de journal est donc écrite **dans la même transaction** que les
 * stocks, les lots et les mouvements `PACK_BREAKDOWN` (`RG-001`, `NFR-03`).
 * Une décomposition refusée ne laisse **ni** mouvement **ni** trace.
 */

/**
 * Action du journal d'audit tracée par la **décomposition de carton** —
 * `SEC-01`.
 *
 * `STOCK_PACK_BREAKDOWN` appartient à la famille `STOCK_*` déjà ouverte
 * (`CDC v2.12`) : le vocabulaire des actions d'audit est **ouvert**, aucune
 * modification du modèle `AuditLog` n'est nécessaire.
 */
export const STOCK_PACK_BREAKDOWN_AUDIT_ACTION = "STOCK_PACK_BREAKDOWN";

/**
 * Champs du détail d'une **décomposition de carton** — **liste blanche**
 * (`SEC-01`).
 *
 * La liste est **explicite** : elle est vérifiée par la preuve
 * `src/lib/__tests__/p84-pack-breakdown-proof.test.ts`, qui échoue si une
 * décomposition écrit un champ **en dehors** de cette liste.
 */
export const PACK_BREAKDOWN_AUDIT_DETAIL_FIELDS = [
  "parentProductId",
  "parentName",
  "parentBatchNumber",
  "childProductId",
  "childName",
  "childBatchNumber",
  "packCount",
  "packSize",
  "unitsAdded",
  "parentStockBefore",
  "parentStockAfter",
  "childStockBefore",
  "childStockAfter",
  "reason",
  "actorId",
  "saleId",
] as const;

/**
 * Détail d'une **décomposition de carton** — `SEC-01`, `FCT-503`.
 *
 * Les champs sont ceux d'une **opération** : une décomposition de **N**
 * cartons produit **une** seule entrée, dont `packCount` vaut `N` (règle
 * normative de l'amendement CDC v2.29).
 */
export interface PackBreakdownAuditDetails {
  /** Identifiant du carton parent décomposé. */
  readonly parentProductId: string;
  /** Nom du carton parent, tel que stocké (`I18N-04`). */
  readonly parentName: string;
  /**
   * Numéro du lot parent prélevé (`null` si le carton parent n'est pas suivi
   * en stock).
   */
  readonly parentBatchNumber: string | null;
  /** Identifiant du produit détail crédité. */
  readonly childProductId: string;
  /** Nom du produit détail, tel que stocké (`I18N-04`). */
  readonly childName: string;
  /**
   * Numéro du lot créé ou incrémenté sur le détail (`null` si le produit
   * détail n'est pas suivi en stock).
   */
  readonly childBatchNumber: string | null;
  /** Nombre de cartons décomposés par l'opération. */
  readonly packCount: number;
  /** Nombre d'unités détail contenues dans un carton. */
  readonly packSize: number;
  /** Nombre d'unités détail créditées au produit détail. */
  readonly unitsAdded: number;
  /** Stock du carton parent avant l'opération. */
  readonly parentStockBefore: number;
  /** Stock du carton parent après l'opération. */
  readonly parentStockAfter: number;
  /** Stock du produit détail avant l'opération. */
  readonly childStockBefore: number;
  /** Stock du produit détail après l'opération. */
  readonly childStockAfter: number;
  /** Motif retenu pour les mouvements `PACK_BREAKDOWN`. */
  readonly reason: string;
  /** Identifiant de l'auteur de la décomposition. */
  readonly actorId: string;
  /**
   * Vente rattachée à la décomposition (`null` pour une décomposition
   * manuelle).
   */
  readonly saleId: string | null;
}

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une **décomposition de
 * carton** — la **liste blanche** est appliquée champ par champ.
 *
 * @param details Détail de la décomposition (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildPackBreakdownAuditDetails(
  details: PackBreakdownAuditDetails,
): string {
  return JSON.stringify({
    parentProductId: details.parentProductId,
    parentName: details.parentName,
    parentBatchNumber: details.parentBatchNumber,
    childProductId: details.childProductId,
    childName: details.childName,
    childBatchNumber: details.childBatchNumber,
    packCount: details.packCount,
    packSize: details.packSize,
    unitsAdded: details.unitsAdded,
    parentStockBefore: details.parentStockBefore,
    parentStockAfter: details.parentStockAfter,
    childStockBefore: details.childStockBefore,
    childStockAfter: details.childStockAfter,
    reason: details.reason,
    actorId: details.actorId,
    saleId: details.saleId,
  });
}

/**
 * Ajoute une entrée au journal — **append-only** (`SEC-01`).
 *
 * L'écriture passe par le client de transaction fourni par l'appelant :
 * l'entrée de journal est donc **atomique** avec l'écriture métier qu'elle
 * trace (une décomposition qui n'écrirait pas son entrée de journal — ou
 * dont l'entrée échouerait — est **annulée** par le rollback, `RG-001`).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de la décomposition.
 * @param action Action tracée.
 * @param details Contenu JSON de l'entrée.
 */
export async function appendPackBreakdownAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: typeof STOCK_PACK_BREAKDOWN_AUDIT_ACTION,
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
