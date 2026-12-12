import { MovementType } from "@prisma/client";
import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import type { PackErrorCode } from "@/lib/pack-messages";
import { PACK_BREAKDOWN_REASON_CODE } from "@/lib/pack-reason";

import {
  appendPackBreakdownAuditEntry,
  buildPackBreakdownAuditDetails,
  STOCK_PACK_BREAKDOWN_AUDIT_ACTION,
} from "./pack-breakdown-audit";

/**
 * Moteur de décomposition **carton → détail** — `FCT-503`, `RG-002`,
 * `CTX-06`, `RG-001`.
 *
 * ## Ce que fait ce module
 *
 * Il décompose **un carton parent** en unités détail, dans **une seule
 * transaction** :
 *
 * 1. `-1 carton` sur le stock du parent (`Product.currentStock`) ;
 * 2. `-1 carton` sur le lot du parent (`ProductBatch.quantity`), lot choisi à
 *    **péremption la plus proche** (FEFO **minimal** — la sélection FEFO
 *    complète et l'alerte J-30 relèvent de `P2.3`) ;
 * 3. `+packSize unités` sur le stock du produit détail ;
 * 4. **deux** mouvements `StockMovement` de type `PACK_BREAKDOWN` : l'un pour
 *    le parent (quantité **négative**), l'autre pour le détail (quantité
 *    **positive**) ;
 * 5. le lot du détail, **créé ou incrémenté**, qui **hérite du numéro et de la
 *    date de péremption du lot parent** (CDC §14.5 : « les 24 boîtes loose qui
 *    héritent de sa date de péremption »).
 *
 * Si **une seule** de ces écritures échoue, la transaction est **annulée** en
 * entier : aucun stock modifié, aucun lot modifié, aucun mouvement écrit
 * (`RG-001`).
 *
 * ## Vérifications symétriques — parent **et** détail (§14.5)
 *
 * Avant **toute** écriture, la décomposition vérifie les **deux** côtés :
 *
 * | Côté | Vérification | Refus |
 * | :--- | :--- | :--- |
 * | **parent** | carton suivi en stock **sans lot exploitable** | `parent-has-no-batch` |
 * | **détail** | détail suivi en stock, au stock **non nul**, **sans aucun lot** | `detail-has-no-batch` |
 *
 * Le refus du côté détail protège l'invariant du §14.5 — « Tout produit
 * portant un lot vérifie `Σ (quantités des lots) = currentStock` » : la
 * décomposition crédite le stock du détail de `packSize` unités **et** un lot
 * du détail de `packSize` unités ; un stock préalable **non loté** ne serait
 * pas couvert et l'invariant serait rompu. Le stock du détail doit donc être
 * **réconcilié** avant toute décomposition (réception avec lot d'ouverture ou
 * inventaire physique).
 *
 * Le cas du §14 — `Lait Nido (boîte)` au stock **0** et **sans lot** — reste
 * **autorisé** : le lot de `packSize` unités qui est créé couvre alors
 * exactement le stock du détail.
 *
 * ## Convention des quantités signées
 *
 * | Sens | Signe | Exemple |
 * | :--- | :---: | :--- |
 * | **Entrée** en stock | `> 0` | détail `+24` (unités libérées) |
 * | **Sortie** de stock | `< 0` | parent `-1` (carton consommé) |
 *
 * Cette convention est celle du module : un mouvement `PACK_BREAKDOWN` est
 * **toujours** signé, et le signe exprime le sens de l'effet sur le stock du
 * produit concerné.
 *
 * ## Contrat d'appel (réutilisation par la caisse — `P3`)
 *
 * Les fonctions de ce module sont **des services**, pas des Server Actions :
 * elles reçoivent un **client de transaction** et s'exécutent donc **à
 * l'intérieur** de la transaction de l'appelant. Une vente peut donc
 * décomposer un carton, écrire la vente, ses lignes et ses mouvements de
 * sortie **dans une transaction unique** (`RG-001`).
 *
 * - `tx` : le client de transaction (`Prisma.TransactionClient`) — **jamais**
 *   `prisma` directement : l'appelant décide de la transaction ;
 * - `actorId` : l'auteur de l'opération (`StockMovement.userId`) ;
 * - `saleId` : la vente rattachée aux mouvements (`StockMovement.saleId`), le
 *   cas échéant ;
 * - `reason` : le motif porté par les mouvements — **identifiant métier**
 *   stable quand l'opérateur ne saisit rien, **saisie libre** conservée
 *   telle quelle sinon (voir `src/lib/pack-reason.ts`).
 *
 * ## La décomposition est **tracée** — `SEC-01`, `FCT-503`
 *
 * La décomposition écrit **une** entrée `AuditLog` `STOCK_PACK_BREAKDOWN` par
 * **opération** (c'est-à-dire par appel de `breakdownPacks`) : le détail est
 * une **liste blanche** (`src/server/stock/pack-breakdown-audit.ts`) et
 * l'écriture se fait **dans la transaction fournie par l'appelant** — donc
 * **atomique** avec les stocks, les lots et les mouvements `PACK_BREAKDOWN`
 * (`RG-001`, `NFR-03`). Une décomposition refusée ne laisse **ni** mouvement
 * **ni** trace.
 *
 * La décomposition **n'est pas** une **entrée de valeur** (CDC v2.28) : elle
 * ne modifie pas la valeur totale du stock et n'appelle donc **pas** d'entrée
 * `STOCK_IN` — elle porte **sa propre** action.
 *
 * Le `StockMovement` (`PACK_BREAKDOWN`, quantité signée, coût unitaire,
 * acteur, horodatage) reste la trace de référence **au niveau du mouvement** ;
 * l'`AuditLog` est la trace **au niveau de l'opération**, celle que le
 * gérant consulte dans `/admin/audit`.
 */

/**
 * Erreur métier du moteur de stock.
 *
 * Elle est levée **à l'intérieur** de la transaction : son traitement
 * provoque le **rollback** de l'intégralité de l'opération (aucune écriture
 * partielle, aucun mouvement orphelin).
 */
export class StockOperationError extends Error {
  /**
   * @param code Code d'erreur applicatif renvoyé à l'interface.
   */
  constructor(readonly code: PackErrorCode) {
    super(code);
    this.name = "StockOperationError";
  }
}

/**
 * Contexte d'appel du moteur de stock — auteur, vente rattachée et motif.
 *
 * Il est **explicite** : aucune de ces informations n'est devinée, et aucune
 * n'est transmise par l'appelant final (le serveur la renseigne depuis la
 * session authentifiée).
 */
export interface StockOperationContext {
  /**
   * Auteur de l'opération (`StockMovement.userId`).
   *
   * L'auteur est **obligatoire** : la décomposition est **tracée**
   * (`SEC-01`), et le journal d'audit porte un auteur **obligatoire**
   * (`AuditLog.userId`). Une décomposition sans auteur ne serait donc pas
   * traçable : elle est refusée.
   */
  readonly actorId: string;
  /** Vente rattachée aux mouvements (`StockMovement.saleId`), le cas échéant. */
  readonly saleId?: string | null;
  /** Motif porté par les mouvements générés — identifiant métier ou saisie. */
  readonly reason?: string | null;
}

/**
 * Bilan d'une décomposition — `RG-002`.
 */
export interface PackBreakdownOutcome {
  /** Identifiant du carton parent. */
  readonly parentProductId: string;
  /** Nom du carton parent, tel que stocké (`I18N-04`). */
  readonly parentName: string;
  /** Unité de vente du carton parent. */
  readonly parentUnit: string;
  /** Identifiant du produit détail. */
  readonly childProductId: string;
  /** Nom du produit détail, tel que stocké (`I18N-04`). */
  readonly childName: string;
  /** Unité de vente du produit détail. */
  readonly childUnit: string;
  /** Nombre d'unités détail contenues dans un carton (`packSize`). */
  readonly packSize: number;
  /** Stock du carton parent avant l'opération. */
  readonly parentStockBefore: number;
  /** Stock du carton parent après l'opération. */
  readonly parentStockAfter: number;
  /** Stock du produit détail avant l'opération. */
  readonly childStockBefore: number;
  /** Stock du produit détail après l'opération. */
  readonly childStockAfter: number;
  /** Coût unitaire du carton parent (`Decimal`). */
  readonly parentUnitCost: Prisma.Decimal;
  /** Coût unitaire du produit détail (`Decimal`). */
  readonly childUnitCost: Prisma.Decimal;
  /** Numéro du lot parent prélevé (`null` si le parent n'est pas suivi en stock). */
  readonly batchNumber: string | null;
  /** Quantité du lot parent avant l'opération (`null` si aucun lot). */
  readonly batchQuantityBefore: number | null;
  /** Quantité du lot parent après l'opération (`null` si aucun lot). */
  readonly batchQuantityAfter: number | null;
  /** Numéro du lot créé ou incrémenté sur le détail (`null` si aucun lot). */
  readonly childBatchNumber: string | null;
  /** Identifiants des mouvements écrits (2 par décomposition). */
  readonly movementIds: readonly string[];
  /**
   * Motif retenu pour les mouvements — **identifiant métier** stable quand
   * l'opérateur ne saisit rien, **saisie libre** conservée telle quelle
   * sinon.
   */
  readonly reason: string;
}

/**
 * Lot parent retenu pour la décomposition.
 */
interface SelectedBatch {
  /** Identifiant du lot. */
  readonly id: string;
  /** Numéro de lot. */
  readonly batchNumber: string;
  /** Quantité du lot avant l'opération. */
  readonly quantity: number;
  /** Date de péremption du lot (transmise au lot du détail). */
  readonly expirationDate: Date;
}

/**
 * Parent pack exploitable, sélectionné pour une décomposition.
 */
export interface ParentPack {
  /** Identifiant du carton parent. */
  readonly id: string;
  /** Nom du carton parent, tel que stocké. */
  readonly name: string;
  /** Unité de vente du carton parent. */
  readonly unit: string;
  /** Identifiant du produit détail. */
  readonly childProductId: string;
  /** Nombre d'unités détail contenues dans un carton. */
  readonly packSize: number;
  /** `true` si le carton parent est suivi en stock. */
  readonly trackStock: boolean;
  /** Stock disponible du carton parent. */
  readonly currentStock: number;
  /**
   * Coût d'achat du carton parent (`Decimal`) — valeur **figée** au moment
   * du mouvement (`RG-014`, jamais de `Float`).
   */
  readonly costPrice: Prisma.Decimal;
}

/**
 * Sélectionne le lot parent à **péremption la plus proche** — FEFO minimal.
 *
 * Seuls les lots **non soldés** (`quantity > 0`) sont retenus. Le tri est
 * stabilisé (`expirationDate`, puis `createdAt`, puis `id`) afin que deux
 * décompositions concurrentes portant sur des lots de même péremption
 * repartissent de manière déterministe.
 *
 * @param tx Client de transaction.
 * @param productId Identifiant du produit dont le lot est cherché.
 * @returns Le lot retenu, ou `null` si le produit ne porte aucun lot utilisable.
 */
async function selectClosestBatch(
  tx: Prisma.TransactionClient,
  productId: string,
): Promise<SelectedBatch | null> {
  const batch = await tx.productBatch.findFirst({
    where: { productId, quantity: { gt: 0 } },
    orderBy: [
      { expirationDate: "asc" },
      { createdAt: "asc" },
      { id: "asc" },
    ],
  });

  if (batch === null) {
    return null;
  }

  return {
    id: batch.id,
    batchNumber: batch.batchNumber,
    quantity: batch.quantity,
    expirationDate: batch.expirationDate,
  };
}

/**
 * Résultat de la lecture d'un carton parent.
 */
type ParentRead =
  | { readonly kind: "missing" }
  | { readonly kind: "invalid" }
  | { readonly kind: "pack"; readonly pack: ParentPack };

/**
 * État des lots portés par le produit détail.
 */
interface DetailBatchState {
  /** Nombre de lots portés par le produit détail. */
  readonly batchCount: number;
  /**
   * Identifiant du lot du détail dont le numéro est celui du lot parent
   * (`null` si aucun lot du détail ne porte ce numéro).
   */
  readonly inheritableBatchId: string | null;
}

/**
 * Lit les lots du produit détail — vérification **symétrique** de celle du
 * carton parent.
 *
 * Cette lecture sert **deux** besoins, tous deux satisfaits **avant** toute
 * écriture :
 *
 * 1. **l'invariant du §14.5** — « Tout produit portant un lot vérifie
 *    `Σ (quantités des lots) = currentStock` » : la décomposition ajoute
 *    `packSize` unités au stock du détail et `packSize` unités au lot du
 *    détail ; si le détail portait déjà un stock **non nul** **sans aucun
 *    lot**, le lot créé ne pourrait pas couvrir ce stock préalable et
 *    l'invariant serait rompu. Le détail doit donc être **réconcilié**
 *    avant toute décomposition (réception avec lot d'ouverture ou inventaire
 *    physique) ;
 * 2. **l'héritage du lot parent** — les unités loose reprennent le numéro et
 *    la date de péremption du lot parent (§14.5) : le lot du détail portant
 *    déjà ce numéro est alors **incrémenté** au lieu d'être créé.
 *
 * La lecture est **déterministe** (`createdAt`, puis `id`) : deux décompositions
 * concurrentes portant sur des lots de même numéro se répartissent de la
 * même façon.
 *
 * @param tx Client de transaction.
 * @param childId Identifiant du produit détail.
 * @param parentBatchNumber Numéro du lot parent (`null` si le carton parent
 *                          n'est pas suivi en stock).
 * @returns L'état des lots du détail.
 */
async function readDetailBatches(
  tx: Prisma.TransactionClient,
  childId: string,
  parentBatchNumber: string | null,
): Promise<DetailBatchState> {
  const batches = await tx.productBatch.findMany({
    where: { productId: childId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, batchNumber: true },
  });

  const inheritable = batches.find(
    (batch) => batch.batchNumber === parentBatchNumber,
  );

  return {
    batchCount: batches.length,
    inheritableBatchId: inheritable?.id ?? null,
  };
}

/**
 * Lit un carton parent exploitable — `FCT-503`.
 *
 * Un carton est **exploitable** s'il est marqué `isParentPack`, s'il pointe
 * vers un produit détail (`childProductId`) et si sa taille de pack
 * (`packSize`) est strictement positive. Ces trois conditions sont
 * vérifiées **en base** : la saisie des champs est garantie par `P2.1`, mais
 * le moteur ne fait jamais confiance à la saisie.
 *
 * @param tx Client de transaction.
 * @param parentProductId Identifiant du carton parent.
 * @returns La lecture : produit absent, produit inexploitable, ou carton.
 */
async function readParentPack(
  tx: Prisma.TransactionClient,
  parentProductId: string,
): Promise<ParentRead> {
  const parent = await tx.product.findUnique({
    where: { id: parentProductId },
    select: {
      id: true,
      name: true,
      unit: true,
      isParentPack: true,
      childProductId: true,
      packSize: true,
      trackStock: true,
      currentStock: true,
      costPrice: true,
    },
  });

  if (parent === null) {
    return { kind: "missing" };
  }

  if (
    !parent.isParentPack ||
    parent.childProductId === null ||
    parent.packSize === null ||
    parent.packSize <= 0
  ) {
    return { kind: "invalid" };
  }

  return {
    kind: "pack",
    pack: {
      id: parent.id,
      name: parent.name,
      unit: parent.unit,
      childProductId: parent.childProductId,
      packSize: parent.packSize,
      trackStock: parent.trackStock,
      currentStock: parent.currentStock,
      costPrice: parent.costPrice,
    },
  };
}

/**
 * Cherche le carton parent **disponible** d'un produit détail — `RG-002`.
 *
 * Le carton parent est identifié par le triplet `isParentPack = true`,
 * `childProductId = productId`, `packSize > 0` ; il n'est retenu que s'il
 * dispose d'un stock **strictement positif**.
 *
 * @param tx Client de transaction.
 * @param childProductId Identifiant du produit détail.
 * @returns Le carton parent disponible, ou `null`.
 */
export async function findAvailableParent(
  tx: Prisma.TransactionClient,
  childProductId: string,
): Promise<ParentPack | null> {
  const parent = await tx.product.findFirst({
    where: {
      isParentPack: true,
      childProductId,
      packSize: { gt: 0 },
      currentStock: { gt: 0 },
    },
    orderBy: { id: "asc" },
    select: {
      id: true,
      name: true,
      unit: true,
      childProductId: true,
      packSize: true,
      trackStock: true,
      currentStock: true,
      costPrice: true,
    },
  });

  if (parent === null) {
    return null;
  }

  if (
    parent.childProductId === null ||
    parent.packSize === null ||
    parent.packSize <= 0
  ) {
    return null;
  }

  return {
    id: parent.id,
    name: parent.name,
    unit: parent.unit,
    childProductId: parent.childProductId,
    packSize: parent.packSize,
    trackStock: parent.trackStock,
    currentStock: parent.currentStock,
    costPrice: parent.costPrice,
  };
}

/**
 * Décompose **un** carton parent en unités détail — `RG-002`.
 *
 * ## Atomicité — `RG-001`
 *
 * Toutes les écritures sont effectuées dans la transaction **fournie par
 * l'appelant** : si l'une d'elles échoue, l'appelant annule la transaction et
 * **aucune** trace ne subsiste (ni stock, ni lot, ni mouvement).
 *
 * ## Concurrence
 *
 * La décrémentation du stock du parent est **conditionnelle**
 * (`updateMany` avec garde `currentStock >= 1`) : si la garde n'est pas
 * satisfaite, **zéro ligne** est mise à jour et l'opération est refusée. Le
 * stock ne peut donc jamais devenir négatif, même sur deux caisses
 * simultanées.
 *
 * ## Refus — §14.5
 *
 * Les deux côtés de la décomposition sont vérifiés **dans la même
 * transaction**, **avant** toute écriture :
 *
 * - `parent-has-no-batch` — carton parent suivi en stock **sans lot**
 *   exploitable ;
 * - `detail-has-no-batch` — produit détail suivi en stock, au stock **non
 *   nul**, **sans aucun lot** : son stock doit être réconcilié avant toute
 *   décomposition.
 *
 * Dans les deux cas, l'appelant annule la transaction : **aucune** écriture
 * n'a eu lieu.
 *
 * @param tx Client de transaction — l'appelant en est le propriétaire.
 * @param parentProductId Identifiant du carton parent à décomposer.
 * @param ctx Auteur, vente rattachée et motif des mouvements.
 * @returns Le bilan de la décomposition.
 * @throws StockOperationError si l'opération est refusée (rollback assured).
 */
export async function breakdownPack(
  tx: Prisma.TransactionClient,
  parentProductId: string,
  ctx: StockOperationContext,
): Promise<PackBreakdownOutcome> {
  const read = await readParentPack(tx, parentProductId);

  if (read.kind === "missing") {
    throw new StockOperationError("not-found");
  }

  if (read.kind === "invalid") {
    throw new StockOperationError("not-a-pack");
  }

  const parent = read.pack;

  const child = await tx.product.findUnique({
    where: { id: parent.childProductId },
    select: {
      id: true,
      name: true,
      unit: true,
      trackStock: true,
      currentStock: true,
      costPrice: true,
    },
  });

  if (child === null) {
    throw new StockOperationError("not-a-pack");
  }

  // Lot du parent : FEFO minimal (péremption la plus proche). Un parent suivi
  // en stock mais dépourvu de lot est **refusé** : sans lot, le stock deviendrait
  // incohérent (le carton consommé ne serait rattaché à aucune péremption).
  let batch: SelectedBatch | null = null;

  if (parent.trackStock) {
    const selected = await selectClosestBatch(tx, parent.id);

    if (selected === null) {
      throw new StockOperationError("parent-has-no-batch");
    }

    batch = selected;
  }

  // Vérification **symétrique** du côté détail : le stock du détail doit
  // être **réconcilié** avec ses lots (§14.5).
  //
  // La décomposition ajoute `packSize` unités au stock du détail **et**
  // `packSize` unités à un lot du détail. Si le détail portait déjà un stock
  // **non nul** **sans aucun lot**, le lot créé ne pourrait pas couvrir ce
  // stock préalable : l'invariant « Σ (quantités des lots) = currentStock »
  // serait rompu. La décomposition est donc **refusée** — le stock du détail
  // doit d'abord être réconcilié (réception avec lot d'ouverture ou inventaire
  // physique, `P2.4`).
  //
  // Cette vérification est **symétrique** de celle du carton parent : les
  // deux portent sur la **même transaction** et précèdent **toute** écriture.
  const detailBatches = await readDetailBatches(
    tx,
    child.id,
    batch?.batchNumber ?? null,
  );

  if (
    child.trackStock &&
    child.currentStock > 0 &&
    detailBatches.batchCount === 0
  ) {
    throw new StockOperationError("detail-has-no-batch");
  }

  // Sortie du carton parent : décrémentation **conditionnelle**.
  const parentUpdate = await tx.product.updateMany({
    where: { id: parent.id, currentStock: { gte: 1 } },
    data: { currentStock: { decrement: 1 } },
  });

  if (parentUpdate.count === 0) {
    throw new StockOperationError("parent-unavailable");
  }

  // Sortie du lot parent : décrémentation **conditionnelle** du lot retenu.
  let batchQuantityAfter: number | null = null;

  if (batch !== null) {
    const batchUpdate = await tx.productBatch.updateMany({
      where: { id: batch.id, quantity: { gte: 1 } },
      data: { quantity: { decrement: 1 } },
    });

    if (batchUpdate.count === 0) {
      throw new StockOperationError("stock-changed");
    }

    batchQuantityAfter = batch.quantity - 1;
  }

  // Entrée des unités détail : `+packSize`.
  await tx.product.update({
    where: { id: child.id },
    data: { currentStock: { increment: parent.packSize } },
  });

  // Lot du détail : les unités loose **héritent** du lot parent (numéro et
  // date de péremption) — CDC §14.5. L'invariant « Σ lots = currentStock »
  // reste donc vérifié sur le produit détail : le lot du détail porte le
  // même nombre d'unités que le gain de stock du détail.
  let childBatchNumber: string | null = null;

  if (batch !== null && child.trackStock) {
    if (detailBatches.inheritableBatchId === null) {
      const created = await tx.productBatch.create({
        data: {
          productId: child.id,
          batchNumber: batch.batchNumber,
          quantity: parent.packSize,
          expirationDate: batch.expirationDate,
        },
        select: { batchNumber: true },
      });

      childBatchNumber = created.batchNumber;
    } else {
      await tx.productBatch.update({
        where: { id: detailBatches.inheritableBatchId },
        data: { quantity: { increment: parent.packSize } },
      });

      childBatchNumber = batch.batchNumber;
    }
  }

  // Les deux mouvements de la décomposition : sortie du carton, entrée des
  // unités. Les quantités sont **signées** (convention du module).
  //
  // Le motif est un **identifiant métier** stable lorsque l'opérateur ne saisit
  // rien ; une saisie libre est conservée **telle quelle**.
  const reason =
    ctx.reason !== null &&
    ctx.reason !== undefined &&
    ctx.reason.trim().length > 0
      ? ctx.reason
      : PACK_BREAKDOWN_REASON_CODE;

  const parentMovement = await tx.stockMovement.create({
    data: {
      productId: parent.id,
      saleId: ctx.saleId ?? null,
      type: MovementType.PACK_BREAKDOWN,
      quantity: -1,
      unitCost: parent.costPrice,
      reason,
      userId: ctx.actorId,
    },
    select: { id: true },
  });

  const childMovement = await tx.stockMovement.create({
    data: {
      productId: child.id,
      saleId: ctx.saleId ?? null,
      type: MovementType.PACK_BREAKDOWN,
      quantity: parent.packSize,
      unitCost: child.costPrice,
      reason,
      userId: ctx.actorId,
    },
    select: { id: true },
  });

  const parentAfter = await tx.product.findUniqueOrThrow({
    where: { id: parent.id },
    select: { currentStock: true },
  });

  const childAfter = await tx.product.findUniqueOrThrow({
    where: { id: child.id },
    select: { currentStock: true },
  });

  return {
    parentProductId: parent.id,
    parentName: parent.name,
    parentUnit: parent.unit,
    childProductId: child.id,
    childName: child.name,
    childUnit: child.unit,
    packSize: parent.packSize,
    parentStockBefore: parent.currentStock,
    parentStockAfter: parentAfter.currentStock,
    childStockBefore: child.currentStock,
    childStockAfter: childAfter.currentStock,
    parentUnitCost: parent.costPrice,
    childUnitCost: child.costPrice,
    batchNumber: batch?.batchNumber ?? null,
    batchQuantityBefore: batch?.quantity ?? null,
    batchQuantityAfter,
    childBatchNumber,
    movementIds: [parentMovement.id, childMovement.id],
    reason,
  };
}

/**
 * Décompose **plusieurs** cartons du même parent — `RG-002`.
 *
 * Les décompositions sont **successives et atomiques** : si l'une d'elles
 * échoue, l'ensemble est annulé (le même lot, le même stock, les mêmes
 * mouvements).
 *
 * ## La trace — **une** entrée par **opération** (`SEC-01`)
 *
 * L'appel est **une opération** : il produit **une seule** entrée
 * `AuditLog` `STOCK_PACK_BREAKDOWN`, dont `packCount` porte le nombre de
 * cartons décomposés (règle normative de l'amendement CDC v2.29 : « une
 * décomposition manuelle de **N** cartons produit **une** entrée
 * (`packCount = N`), pas N entrées »).
 *
 * L'entrée est écrite **dans la transaction fournie par l'appelant** : elle
 * est donc **atomique** avec les stocks, les lots et les mouvements
 * `PACK_BREAKDOWN` (`RG-001`, `NFR-03`). Une décomposition refusée ne
 * laisse **ni** mouvement **ni** trace.
 *
 * Le `saleId` du contexte alimente le champ `saleId` de la trace : c'est ce
 * qui permet de relier la décomposition à la **vente** qui l'a provoquée
 * (`null` pour une décomposition manuelle).
 *
 * @param tx Client de transaction.
 * @param parentProductId Identifiant du carton parent.
 * @param count Nombre de cartons à décomposer (au moins 1).
 * @param ctx Auteur, vente rattachée et motif des mouvements.
 * @returns Les bilans successifs, dans l'ordre d'exécution.
 * @throws StockOperationError si l'une des décompositions est refusée.
 */
export async function breakdownPacks(
  tx: Prisma.TransactionClient,
  parentProductId: string,
  count: number,
  ctx: StockOperationContext,
): Promise<readonly PackBreakdownOutcome[]> {
  if (!Number.isFinite(count) || count < 1) {
    throw new StockOperationError("invalid-quantity");
  }

  const outcomes: PackBreakdownOutcome[] = [];

  for (let index = 0; index < count; index += 1) {
    outcomes.push(await breakdownPack(tx, parentProductId, ctx));
  }

  const first = outcomes[0];
  const last = outcomes[outcomes.length - 1];

  if (first === undefined || last === undefined) {
    throw new StockOperationError("invalid-quantity");
  }

  // La trace de l'opération : **une** entrée, écrite **dans la transaction**
  // de l'appelant — donc annulée avec les mouvements si l'opération échoue
  // (`RG-001`, `NFR-03`).
  await appendPackBreakdownAuditEntry(
    tx,
    ctx.actorId,
    STOCK_PACK_BREAKDOWN_AUDIT_ACTION,
    buildPackBreakdownAuditDetails({
      parentProductId: first.parentProductId,
      parentName: first.parentName,
      parentBatchNumber: first.batchNumber,
      childProductId: first.childProductId,
      childName: first.childName,
      childBatchNumber: last.childBatchNumber,
      packCount: outcomes.length,
      packSize: first.packSize,
      unitsAdded: outcomes.length * first.packSize,
      parentStockBefore: first.parentStockBefore,
      parentStockAfter: last.parentStockAfter,
      childStockBefore: first.childStockBefore,
      childStockAfter: last.childStockAfter,
      reason: first.reason,
      actorId: ctx.actorId,
      saleId: ctx.saleId ?? null,
    }),
  );

  return outcomes;
}

/**
 * Décompose des cartons parents dans **sa propre transaction** — service de
 * l'**action manuelle** (`FCT-503`, `RG-002`).
 *
 * ## Pourquoi la transaction est **ici**
 *
 * Le moteur (`breakdownPack`, `breakdownPacks`) est un **service** : il
 * s'exécute dans la transaction de l'appelant, pour que la décomposition
 * puisse être **atomique** avec la vente qui l'a déclenchée (`RG-001`).
 *
 * L'**action manuelle**, elle, n'a pas d'appelant métier : elle est
 * autonome. Le service qui l'exécute est donc placé **ici**, dans le module
 * qui porte **la trace** (`SEC-01`) : l'entrée de journal, les stocks, les
 * lots et les mouvements `PACK_BREAKDOWN` sont alors écrits dans **une seule
 * transaction** — propriété vérifiable par le garde-fou
 * `npm run quality:security` (contrôle 2 — « toute entrée de journal est
 * écrite dans une transaction »).
 *
 * @param actorId Auteur de l'opération.
 * @param parentProductId Identifiant du carton parent.
 * @param count Nombre de cartons à décomposer (au moins 1).
 * @param reason Motif saisi par l'opérateur — conservé tel quel.
 * @returns Les bilans successifs, dans l'ordre d'exécution.
 * @throws StockOperationError si l'une des décompositions est refusée.
 */
export async function breakdownParentPacks(
  actorId: string,
  parentProductId: string,
  count: number,
  reason: string | null,
): Promise<readonly PackBreakdownOutcome[]> {
  return prisma.$transaction(async (tx) =>
    breakdownPacks(tx, parentProductId, count, { actorId, reason }),
  );
}
