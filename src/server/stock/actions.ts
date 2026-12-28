"use server";

import { getLocale } from "next-intl/server";

import type {
  BatchActionResult,
  LossActionResult,
} from "@/lib/batch-messages";
import type { CsvExportResult } from "@/lib/audit-types";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import type { PackActionResult } from "@/lib/pack-messages";
import type { ProductActionResult } from "@/lib/product-messages";
import type { StocktakeActionResult } from "@/lib/stocktake-messages";
import { defaultLocale, isLocale } from "@/i18n/config";
import { resolveStockActor } from "@/server/stock/stock-actor";

import { parseMovementQuery, toMovementDateRange } from "@/lib/movement-query";

import { readBatchForm, readLossForm } from "./batch-form";
import {
  receiveBatchStock,
  recordStockLoss,
} from "./batches";
import { parsePackCount, readPackForm } from "./pack-form";
import { readFormValue, readProductForm, readTargetId } from "./product-form";
import type { ProductCsvImportActionResult } from "./product-csv";
import type { ReferenceImportActionResult } from "./reference-csv";
import {
  analyseCategoryCsvFile,
  applyCategoryCsv,
  exportCategoriesCsv,
} from "./category-csv-import";
import {
  analyseProductCatalogueCsv,
  applyProductCatalogueCsv,
} from "./product-csv-import";
import { exportProductCatalogueCsv } from "./product-csv-export";
import {
  buildExpiryAlertCsv,
  buildStockBatchCsv,
  buildStockMovementCsv,
  listExpiryAlertHistory,
  listStockBatchHistory,
  listStockMovementHistory,
} from "./stock-history";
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

/**
 * Exporte le **catalogue produit** en CSV — `FCT-509`, `RG-014`, `RG-029`.
 *
 * ## Ce que fait l'action
 *
 * - elle produit le **catalogue entier** (pas seulement la page affichée),
 *   dans un fichier **CSV** au format du projet : séparateur point-virgule,
 *   BOM UTF-8, fins de ligne `CRLF` ;
 * - le fichier est **daté** et slugifié (`buildCsvFileName`) ;
 * - elle n'écrit **rien** en base : c'est une **lecture**.
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur** depuis
 * la session : un profil `CASHIER` est **refusé** (`forbidden`) et ne reçoit
 * aucun fichier (`FCT-105`, `FCT-116`).
 *
 * @param _formData Données du formulaire (inutilisées : l'export porte sur le
 *                  catalogue entier).
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportProductCatalogueCsvAction(
  _formData: FormData,
): Promise<CsvExportResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, filename: null, content: null };
  }

  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;

  const file = await exportProductCatalogueCsv(locale, cameroonBusinessDate());

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * **Analyse** un fichier CSV de catalogue — **sans rien écrire** (`FCT-508`).
 *
 * ## Le parcours est en **deux temps**
 *
 * Cette action est le **premier** temps : elle lit le fichier et rend un
 * **rapport ligne par ligne** — pour chaque ligne, son état (créée, mise à
 * jour) ou son **motif de refus**. **Aucune** écriture n'est produite : ni
 * produit, ni mouvement, ni trace de journal.
 *
 * L'application (second temps) est portée par
 * `applyProductCatalogueCsvAction` : elle **relit** et **revalide** le
 * fichier, l'analyse n'est donc jamais une autorisation.
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @param formData Données du formulaire (`csv` : contenu du fichier,
 *                  `fileName` : nom du fichier).
 * @returns Le rapport, ou le motif du refus.
 */
export async function analyseProductCatalogueCsvAction(
  formData: FormData,
): Promise<ProductCsvImportActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return {
      ok: false,
      code: resolution.code,
      report: null,
      missingColumns: [],
    };
  }

  const text = readFormValue(formData, "csv");

  if (text.trim().length === 0) {
    return {
      ok: false,
      code: "empty-file",
      report: null,
      missingColumns: [],
    };
  }

  const analysis = await analyseProductCatalogueCsv(text);

  if (!analysis.ok) {
    return {
      ok: false,
      code: analysis.code,
      report: null,
      missingColumns: analysis.missingColumns,
    };
  }

  return {
    ok: true,
    code: null,
    report: analysis.report,
    missingColumns: [],
  };
}

/**
 * **Applique** un fichier CSV de catalogue — en **une seule transaction**
 * (`FCT-508`, `RG-001`, `SEC-01`).
 *
 * ## Ce que fait l'action
 *
 * - elle relit et **revalide** le fichier (l'analyse n'est pas une
 *   autorisation) ;
 * - elle crée ou met à jour chaque ligne acceptée, **par code-barres** ;
 * - elle n'écrit **aucun mouvement de stock** et ne touche **jamais** au
 *   stock d'un produit existant (`FCT-504`, `FCT-505`) ;
 * - elle écrit **une** trace `AuditLog` (`SEC-01`), **dans la transaction** :
 *   si une seule écriture échoue, **tout** est annulé (`RG-001`).
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @param formData Données du formulaire (`csv` : contenu du fichier,
 *                  `fileName` : nom du fichier).
 * @returns Le rapport final, ou le motif du refus.
 */
export async function applyProductCatalogueCsvAction(
  formData: FormData,
): Promise<ProductCsvImportActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return {
      ok: false,
      code: resolution.code,
      report: null,
      missingColumns: [],
    };
  }

  const text = readFormValue(formData, "csv");

  if (text.trim().length === 0) {
    return {
      ok: false,
      code: "empty-file",
      report: null,
      missingColumns: [],
    };
  }

  const fileName = readFormValue(formData, "fileName").trim();
  const result = await applyProductCatalogueCsv(
    resolution.actor,
    text,
    fileName.length > 0 ? fileName : "catalogue-produits.csv",
  );

  if (!result.ok) {
    return {
      ok: false,
      code: result.code,
      report: null,
      missingColumns: result.missingColumns,
    };
  }

  return {
    ok: true,
    code: null,
    report: result.report,
    missingColumns: [],
  };
}

/**
 * Exporte l'**historique des mouvements de stock** en CSV — `FCT-510`,
 * `FCT-506`, `RG-014`, `RG-029`.
 *
 * ## Ce que fait l'action
 *
 * - elle applique **exactement** les filtres de l'écran `/inventory/movements`
 *   (produit, recherche, type, période) : le fichier porte donc le même
 *   périmètre que l'historique affiché ;
 * - elle produit le fichier **côté serveur** : l'historique complet ne
 *   transite jamais par une page ;
 * - elle n'écrit **rien** en base : c'est une **lecture** (`D5`).
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur** depuis
 * la session : un profil `CASHIER` est **refusé** (`forbidden`) et ne reçoit
 * aucun fichier (`FCT-105`, `FCT-116`).
 *
 * @param formData Données du formulaire (filtres de l'historique).
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportStockMovementsCsvAction(
  formData: FormData,
): Promise<CsvExportResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, filename: null, content: null };
  }

  const state = parseMovementQuery({
    product: readFormValue(formData, "product"),
    q: readFormValue(formData, "q"),
    type: readFormValue(formData, "type"),
    from: readFormValue(formData, "from"),
    to: readFormValue(formData, "to"),
  });

  const range = toMovementDateRange(state);

  const rows = await listStockMovementHistory({
    productId: state.productId,
    search: state.search,
    type: state.type,
    from: range.from,
    to: range.to,
  });

  const file = buildStockMovementCsv(rows, cameroonBusinessDate());

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * Exporte les **lots de stock** en CSV — `FCT-510`, `RG-005`, `RG-006`.
 *
 * ## Ce que fait l'action
 *
 * - elle produit **tous** les lots, triés par **FEFO** (du plus proche de la
 *   péremption au plus lointain) ;
 * - elle n'écrit **rien** en base : c'est une **lecture** (`D5`).
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportStockBatchesCsvAction(): Promise<CsvExportResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, filename: null, content: null };
  }

  const rows = await listStockBatchHistory();
  const file = buildStockBatchCsv(rows, cameroonBusinessDate());

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * Exporte les **alertes de péremption** en CSV — `FCT-510`, `RG-007`.
 *
 * ## Ce que fait l'action
 *
 * - elle produit les alertes **J-30** et les lots **périmés**, avec la
 *   **suggestion de remise** calculée **côté serveur** (`RG-007`) ;
 * - elle n'écrit **rien** en base : c'est une **lecture** (`D5`).
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportExpiryAlertsCsvAction(): Promise<CsvExportResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, filename: null, content: null };
  }

  const rows = await listExpiryAlertHistory();
  const file = buildExpiryAlertCsv(rows, cameroonBusinessDate());

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * Exporte les **catégories** de produits en CSV — `FCT-511`, `FCT-502`.
 *
 * ## Ce que fait l'action
 *
 * - elle produit **toutes** les catégories, dans un fichier **réimportable**
 *   (en-têtes fixes et ordonnés) ;
 * - elle n'écrit **rien** en base : c'est une **lecture** (`D5`).
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportCategoriesCsvAction(): Promise<CsvExportResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, filename: null, content: null };
  }

  const file = await exportCategoriesCsv(cameroonBusinessDate());

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * **Analyse** un fichier CSV de catégories — **sans rien écrire** (`FCT-511`).
 *
 * ## Le parcours est en **deux temps**
 *
 * Cette action est le **premier** temps : elle lit le fichier et rend un
 * **rapport ligne par ligne** — pour chaque ligne, son état (créée, mise à
 * jour) ou son **motif de refus**. **Aucune** écriture n'est produite : ni
 * catégorie, ni mouvement, ni trace de journal.
 *
 * L'application (second temps) est portée par `applyCategoryCsvAction` : elle
 * **relit** et **revalide** le fichier, l'analyse n'est donc jamais une
 * autorisation.
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @param formData Données du formulaire (`csv` : contenu du fichier,
 *                  `fileName` : nom du fichier).
 * @returns Le rapport, ou le motif du refus.
 */
export async function analyseCategoryCsvAction(
  formData: FormData,
): Promise<ReferenceImportActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return {
      ok: false,
      code: resolution.code,
      report: null,
      missingColumns: [],
    };
  }

  const text = readFormValue(formData, "csv");

  if (text.trim().length === 0) {
    return {
      ok: false,
      code: "empty-file",
      report: null,
      missingColumns: [],
    };
  }

  const analysis = await analyseCategoryCsvFile(text);

  if (!analysis.ok) {
    return {
      ok: false,
      code: analysis.code,
      report: null,
      missingColumns: analysis.missingColumns,
    };
  }

  return {
    ok: true,
    code: null,
    report: analysis.report,
    missingColumns: [],
  };
}

/**
 * **Applique** un fichier CSV de catégories — en **une seule transaction**
 * (`FCT-511`, `RG-001`, `SEC-01`).
 *
 * ## Ce que fait l'action
 *
 * - elle relit et **revalide** le fichier (l'analyse n'est pas une
 *   autorisation) ;
 * - elle crée ou met à jour chaque catégorie, **par nom** ;
 * - elle n'écrit **aucun mouvement de stock**, **aucune dette** et **aucun
 *   produit** (`D8`) ;
 * - elle écrit **une** trace `AuditLog` (`SEC-01`), **dans la transaction** :
 *   si une seule écriture échoue, **tout** est annulé (`RG-001`).
 *
 * ## Permission
 *
 * L'action exige la permission **`stock`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @param formData Données du formulaire (`csv` : contenu du fichier,
 *                  `fileName` : nom du fichier).
 * @returns Le rapport final, ou le motif du refus.
 */
export async function applyCategoryCsvAction(
  formData: FormData,
): Promise<ReferenceImportActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return {
      ok: false,
      code: resolution.code,
      report: null,
      missingColumns: [],
    };
  }

  const text = readFormValue(formData, "csv");

  if (text.trim().length === 0) {
    return {
      ok: false,
      code: "empty-file",
      report: null,
      missingColumns: [],
    };
  }

  const fileName = readFormValue(formData, "fileName").trim();
  const result = await applyCategoryCsv(
    resolution.actor,
    text,
    fileName.length > 0 ? fileName : "categories.csv",
  );

  if (!result.ok) {
    return {
      ok: false,
      code: result.code,
      report: null,
      missingColumns: result.missingColumns,
    };
  }

  return {
    ok: true,
    code: null,
    report: result.report,
    missingColumns: [],
  };
}
