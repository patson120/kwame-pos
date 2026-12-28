"use server";

import type { CsvExportResult } from "@/lib/audit-types";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import type { PurchaseActionResult } from "@/lib/purchase-messages";
import type { ReferenceImportActionResult } from "@/server/stock/reference-csv";

import { resolvePurchaseActor } from "./actor";
import { readFormValue } from "../stock/product-form";
import { paySupplierDebt } from "./debts";
import {
  readPurchaseOrderForm,
  readPurchaseOrderPaymentForm,
  readPurchaseOrderReceiptForm,
  readSupplierDebtPaymentForm,
  readSupplierForm,
} from "./forms";
import {
  createPurchaseOrder,
  payPurchaseOrder,
  receivePurchaseOrder,
} from "./orders";
import {
  exportPurchaseOrdersCsv,
  exportSupplierDebtsCsv,
} from "./purchase-reports";
import {
  analyseSupplierCsvFile,
  applySupplierCsv,
} from "./supplier-csv-import";
import { exportSuppliersCsv } from "./supplier-csv-export";
import { createSupplier, deleteSupplier, updateSupplier } from "./suppliers";

/**
 * Server Actions du module **achats** — `FCT-601`, `FCT-602`, `FCT-603`,
 * `NFR-03`.
 *
 * ## Règles
 *
 * - **Toutes** les écritures passent par ces Server Actions (`NFR-03`) : aucun
 *   composant client n'accède à la base, aucun SQL n'est écrit à la main ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - l'écriture exige la permission **`purchases`** : c'est la même permission
 *   que celle qui protège la route `/suppliers` (§16.11), appliquée ici en
 *   défense de profondeur ;
 * - chaque opération est **atomique** : tout ou rien (`RG-001`) ;
 * - aucune réponse ne contient de donnée sensible : uniquement un code
 *   d'erreur applicatif, traduit par l'interface.
 */

/**
 * Lit l'identifiant de la ressource visée par le formulaire.
 *
 * @param formData Données du formulaire.
 * @returns L'identifiant, ou une chaîne vide.
 */
function readTargetId(formData: FormData): string {
  const value = formData.get("targetId");

  return typeof value === "string" ? value.trim() : "";
}

/**
 * Crée un fournisseur — `FCT-601`.
 *
 * @param formData Données du formulaire de création.
 * @returns Le résultat de l'opération.
 */
export async function createSupplierAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const form = readSupplierForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return createSupplier(resolution.actor, form.value);
}

/**
 * Modifie un fournisseur — `FCT-601`, `SEC-01`.
 *
 * @param formData Données du formulaire de modification (`targetId` inclus).
 * @returns Le résultat de l'opération.
 */
export async function updateSupplierAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found", targetId: null };
  }

  const form = readSupplierForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return updateSupplier(resolution.actor, targetId, form.value);
}

/**
 * Supprime un fournisseur — `FCT-601`, `SEC-01`.
 *
 * La suppression est refusée si le fournisseur porte un historique (bons de
 * commande ou produits) : la traçabilité des achats et des dettes doit rester
 * intacte.
 *
 * @param formData Données du formulaire (`targetId`).
 * @returns Le résultat de l'opération.
 */
export async function deleteSupplierAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found", targetId: null };
  }

  return deleteSupplier(resolution.actor, targetId);
}

/**
 * Crée un bon de commande — `FCT-602`.
 *
 * @param formData Données du formulaire de création.
 * @returns Le résultat de l'opération.
 */
export async function createPurchaseOrderAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const form = readPurchaseOrderForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return createPurchaseOrder(resolution.actor, form.value);
}

/**
 * Reçoit un bon de commande — `FCT-602`, `RG-001`.
 *
 * @param formData Données du formulaire de réception.
 * @returns Le résultat de l'opération.
 */
export async function receivePurchaseOrderAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const form = readPurchaseOrderReceiptForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return receivePurchaseOrder(
    resolution.actor,
    form.value.purchaseOrderId,
    form.value.lines,
  );
}

/**
 * Paie un bon de commande — `FCT-603`, `RG-030`.
 *
 * Le flux est un **cas particulier** du règlement d'une dette : la dette du
 * bon est résolue dans le grand livre, puis réglée.
 *
 * @param formData Données du formulaire de paiement.
 * @returns Le résultat de l'opération.
 */
export async function payPurchaseOrderAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const form = readPurchaseOrderPaymentForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return payPurchaseOrder(
    resolution.actor,
    form.value.purchaseOrderId,
    form.value.amount,
    form.value.method,
    form.value.reference,
  );
}

/**
 * Règle une dette fournisseur — `FCT-603`, `RG-030`.
 *
 * Le règlement peut viser **n'importe quelle dette** du grand livre : le
 * solde d'ouverture ou la dette d'un bon de commande.
 *
 * @param formData Données du formulaire de règlement.
 * @returns Le résultat de l'opération.
 */
export async function paySupplierDebtAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const form = readSupplierDebtPaymentForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return paySupplierDebt(resolution.actor, form.value);
}

/**
 * Exporte les **fournisseurs** en CSV — `FCT-511`, `FCT-604`, `RG-030`.
 *
 * ## Ce que fait l'action
 *
 * - elle produit **tous** les fournisseurs, dans un fichier **réimportable**
 *   (en-têtes fixes et ordonnés) ;
 * - elle n'écrit **rien** en base : c'est une **lecture** (`D5`).
 *
 * ## Permission
 *
 * L'action exige la permission **`purchases`**, revérifiée **côté serveur**
 * depuis la session : un profil `CASHIER` est **refusé** (`forbidden`) et ne
 * reçoit aucun fichier (`FCT-105`, `FCT-116`).
 *
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportSuppliersCsvAction(): Promise<CsvExportResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, filename: null, content: null };
  }

  const file = await exportSuppliersCsv(cameroonBusinessDate());

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * Exporte les **bons de commande** en CSV — `FCT-604`, `FCT-602`.
 *
 * ## Ce que fait l'action
 *
 * - elle produit **tous** les bons de commande, **une ligne par ligne de bon**
 *   ;
 * - elle n'écrit **rien** en base : c'est une **lecture** (`D5`).
 *
 * ## Permission
 *
 * L'action exige la permission **`purchases`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportPurchaseOrdersCsvAction(): Promise<CsvExportResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, filename: null, content: null };
  }

  const file = await exportPurchaseOrdersCsv(cameroonBusinessDate());

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * Exporte les **dettes fournisseurs** en CSV — `FCT-604`, `FCT-603`, `RG-030`.
 *
 * ## Ce que fait l'action
 *
 * - elle produit le **grand livre** des dettes fournisseurs : aucune donnée
 *   du modèle `Debt` (dettes **clients**) n'y figure — les deux dettes sont
 *   distinctes par construction (`RG-030`) ;
 * - elle n'écrit **rien** en base : c'est une **lecture** (`D5`).
 *
 * ## Permission
 *
 * L'action exige la permission **`purchases`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportSupplierDebtsCsvAction(): Promise<CsvExportResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, filename: null, content: null };
  }

  const file = await exportSupplierDebtsCsv(cameroonBusinessDate());

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * **Analyse** un fichier CSV de fournisseurs — **sans rien écrire**
 * (`FCT-511`).
 *
 * ## Le parcours est en **deux temps**
 *
 * Cette action est le **premier** temps : elle lit le fichier et rend un
 * **rapport ligne par ligne** — pour chaque ligne, son état (créée, mise à
 * jour) ou son **motif de refus**. **Aucune** écriture n'est produite : ni
 * fournisseur, ni dette, ni mouvement de stock, ni trace de journal.
 *
 * L'application (second temps) est portée par `applySupplierCsvAction` : elle
 * **relit** et **revalide** le fichier, l'analyse n'est donc jamais une
 * autorisation.
 *
 * ## Permission
 *
 * L'action exige la permission **`purchases`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @param formData Données du formulaire (`csv` : contenu du fichier,
 *                  `fileName` : nom du fichier).
 * @returns Le rapport, ou le motif du refus.
 */
export async function analyseSupplierCsvAction(
  formData: FormData,
): Promise<ReferenceImportActionResult> {
  const resolution = await resolvePurchaseActor();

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

  const analysis = await analyseSupplierCsvFile(text);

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
 * **Applique** un fichier CSV de fournisseurs — en **une seule transaction**
 * (`FCT-511`, `RG-001`, `SEC-01`, `RG-030`).
 *
 * ## Ce que fait l'action
 *
 * - elle relit et **revalide** le fichier (l'analyse n'est pas une
 *   autorisation) ;
 * - elle crée ou met à jour chaque fournisseur, **par nom**, avec la
 *   validation **du formulaire** (`FCT-601`) ;
 * - elle **n'écrit aucune dette** : le solde impayé du fichier est **ignoré**,
 *   et le rapport le dit ;
 * - elle n'écrit **aucun mouvement de stock** et **aucun bon de commande** ;
 * - elle écrit **une** trace `AuditLog` (`SEC-01`), **dans la transaction** :
 *   si une seule écriture échoue, **tout** est annulé (`RG-001`).
 *
 * ## Permission
 *
 * L'action exige la permission **`purchases`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`).
 *
 * @param formData Données du formulaire (`csv` : contenu du fichier,
 *                  `fileName` : nom du fichier).
 * @returns Le rapport final, ou le motif du refus.
 */
export async function applySupplierCsvAction(
  formData: FormData,
): Promise<ReferenceImportActionResult> {
  const resolution = await resolvePurchaseActor();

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
  const result = await applySupplierCsv(
    resolution.actor,
    text,
    fileName.length > 0 ? fileName : "fournisseurs.csv",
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
