"use server";

import type {
  BatchActionResult,
  LossActionResult,
} from "@/lib/batch-messages";
import type { PackActionResult } from "@/lib/pack-messages";
import type { ProductActionResult } from "@/lib/product-messages";
import type { StocktakeActionResult } from "@/lib/stocktake-messages";
import { resolveStockActor } from "@/server/stock/stock-actor";

import { readBatchForm, readLossForm } from "./batch-form";
import {
  receiveBatchStock,
  recordStockLoss,
} from "./batches";
import { parsePackCount, readPackForm } from "./pack-form";
import { readProductForm, readTargetId } from "./product-form";
import { breakdownParentPack } from "./packs";
import {
  createProduct,
  deleteProduct,
  updateProduct,
} from "./products";
import { readStocktakeForm } from "./stocktake-form";
import { recordStocktakeStock } from "./stocktake";

/**
 * Server Actions du catalogue produit et des cartons parents — `FCT-501`,
 * `FCT-502`, `FCT-503`, `NFR-03`.
 *
 * ## Règles
 *
 * - **Toutes** les écritures passent par ces Server Actions (`NFR-03`) : aucun
 *   composant client n'accède à la base, aucun SQL n'est écrit à la main ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - l'écriture exige la permission **`stock`** (`FCT-116`) : c'est la même
 *   permission que celle qui protège la route `/inventory` (§16.11), appliquée
 *   ici en défense de profondeur ;
 * - aucune réponse ne contient de donnée sensible : uniquement un code
 *   d'erreur applicatif, traduit par l'interface.
 */

/**
 * Crée un produit — `FCT-502`.
 *
 * @param formData Données du formulaire de création.
 * @returns Le résultat de l'opération.
 */
export async function createProductAction(
  formData: FormData,
): Promise<ProductActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code };
  }

  return createProduct(resolution.actor, readProductForm(formData));
}

/**
 * Modifie un produit — `FCT-502`, `SEC-01`.
 *
 * @param formData Données du formulaire de modification (`targetId` inclus).
 * @returns Le résultat de l'opération.
 */
export async function updateProductAction(
  formData: FormData,
): Promise<ProductActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  return updateProduct(resolution.actor, targetId, readProductForm(formData));
}

/**
 * Supprime un produit — `FCT-502`.
 *
 * La suppression est refusée si le produit possède un historique (ventes,
 * mouvements, lots, lignes de commande d'achat) : le message renvoyé est
 * explicite et traduit.
 *
 * @param formData Données du formulaire (`targetId`).
 * @returns Le résultat de l'opération.
 */
export async function deleteProductAction(
  formData: FormData,
): Promise<ProductActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  return deleteProduct(resolution.actor, targetId);
}

/**
 * Décompose un carton parent en unités détail — `FCT-503`, `RG-002`.
 *
 * ## Ce que fait l'action
 *
 * Elle ouvre **une** transaction (`prisma.$transaction`) dans laquelle :
 *
 * - `-1 carton` est prélevé sur le stock du parent **et** sur son lot le plus
 *   proche de la péremption (FEFO minimal) ;
 * - `+packSize` unités sont ajoutées au stock du produit détail (lot du détail
 *   créé ou incrémenté, **héritant** de la péremption du lot parent) ;
 * - **deux** mouvements `PACK_BREAKDOWN` sont écrits (parent : quantité
 *   négative, détail : quantité positive).
 *
 * Si une seule écriture échoue, **tout** est annulé : aucun stock modifié,
 * aucun lot modifié, aucun mouvement écrit (`RG-001`).
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur** depuis
 * la session : un profil `CASHIER` (sans permission `stock`) est **refusé**
 * (`forbidden`), et le middleware n'est jamais contourné (`FCT-105`,
 * `FCT-116`).
 *
 * @param formData Données du formulaire (`targetId`, `packCount`, `reason`).
 * @returns Le résultat de l'opération.
 */
export async function breakdownPackAction(
  formData: FormData,
): Promise<PackActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, outcome: null };
  }

  const form = readPackForm(formData);

  if (form.parentId.length === 0) {
    return { ok: false, code: "not-found", outcome: null };
  }

  const packCount = parsePackCount(form.packCount);

  if (packCount === null) {
    return { ok: false, code: "invalid-quantity", outcome: null };
  }

  return breakdownParentPack(
    resolution.actor,
    form.parentId,
    packCount,
    form.reason,
  );
}

/**
 * Reçoit un lot — `FCT-505`, `RG-005`.
 *
 * ## Ce que fait l'action
 *
 * Elle ouvre **une** transaction dans laquelle :
 *
 * - le `ProductBatch` est créé (**numéro de lot** + **date de péremption**) ;
 * - lorsqu'un **lot d'ouverture** est nécessaire (produit sans lot et stock
 *   non nul), un second lot est créé pour le stock **déjà en place**, avec la
 *   **date de péremption du stock existant** fournie par l'opérateur :
 *   l'invariant « `Σ lots = currentStock` » (§14.5) reste ainsi respecté
 *   **exactement** ;
 * - le stock du produit est **incrémenté** du **seul** quantum reçu ;
 * - un mouvement `PURCHASE_IN` est écrit, **valorisé au prix d'achat**.
 *
 * Si une seule écriture échoue, **tout** est annulé : aucun stock modifié,
 * aucun lot créé, aucun mouvement écrit (`RG-001`).
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur** depuis
 * la session : un profil `CASHIER` (sans permission `stock`) est **refusé**
 * (`forbidden`), et le middleware n'est jamais contourné (`FCT-105`,
 * `FCT-116`).
 *
 * @param formData Données du formulaire (`productId`, `quantity`,
 *                 `batchNumber`, `expirationDate`, `openingExpirationDate`,
 *                 `reason`).
 * @returns Le résultat de l'opération.
 */
export async function receiveBatchAction(
  formData: FormData,
): Promise<BatchActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, outcome: null };
  }

  const form = readBatchForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, outcome: null };
  }

  return receiveBatchStock(resolution.actor, form.value);
}

/**
 * Enregistre une sortie par perte — `FCT-504`, `RG-004`, `CTX-02`,
 * `SEC-01`.
 *
 * ## Ce que fait l'action
 *
 * Elle ouvre **une** transaction dans laquelle :
 *
 * - le **motif obligatoire** est vérifié (`RG-004`) ;
 * - le stock et le(s) lot(s) concerné(s) sont **décrémentés** de façon
 *   **conditionnelle** (le stock ne peut pas devenir négatif) ;
 * - un mouvement `LOSS_*` est écrit, **valorisé au prix d'achat** ;
 * - une entrée `AuditLog` `STOCK_ADJUST` est écrite, en **liste blanche**
 *   (`SEC-01`).
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur** : un
 * profil `CASHIER` est **refusé** (`forbidden`) et **n'écrit rien**
 * (`FCT-105`, `FCT-116`).
 *
 * @param formData Données du formulaire (`productId`, `quantity`, `type`,
 *                 `reason`).
 * @returns Le résultat de l'opération.
 */
export async function recordLossAction(
  formData: FormData,
): Promise<LossActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, outcome: null };
  }

  const form = readLossForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, outcome: null };
  }

  return recordStockLoss(resolution.actor, form.value);
}

/**
 * Enregistre un **inventaire physique** — `FCT-507`, `RG-001`, `SEC-01`.
 *
 * ## Ce que fait l'action
 *
 * Elle ouvre **une** transaction dans laquelle :
 *
 * - l'écart entre la **quantité comptée** et le **stock en base** est
 *   calculé **côté serveur** ;
 * - un **écart négatif** (manque) consomme les lots en **FEFO** ;
 * - un **écart positif** (surplus) verse le surplus dans un **lot
 *   d'ouverture**, dont la **date de péremption est fournie par
 *   l'opérateur** ;
 * - un mouvement `ADJUSTMENT` de quantité **signée** est écrit, **valorisé au
 *   prix d'achat** ;
 * - une entrée `AuditLog` `STOCK_ADJUST` est écrite, en **liste blanche**
 *   (`SEC-01`).
 *
 * Si une seule écriture échoue, **tout** est annulé : aucun stock modifié,
 * aucun lot modifié, aucun mouvement écrit (`RG-001`).
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur** : un
 * profil `CASHIER` est **refusé** (`forbidden`) et **n'écrit rien**
 * (`FCT-105`, `FCT-116`).
 *
 * @param formData Données du formulaire (`productId`, `countedQuantity`,
 *                 `reason`, `surplusExpirationDate`).
 * @returns Le résultat de l'opération.
 */
export async function recordStocktakeAction(
  formData: FormData,
): Promise<StocktakeActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, outcome: null };
  }

  const form = readStocktakeForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, outcome: null };
  }

  return recordStocktakeStock(resolution.actor, form.value);
}
