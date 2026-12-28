import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  ReferenceImportRefused,
  type ReferenceAnalysisResult,
  type ReferenceApplyResult,
  type ReferenceImportActor,
  type ReferenceImportReport,
} from "@/server/stock/reference-csv";

import {
  analyseSupplierCsv,
  type SupplierImportPayload,
  type SupplierReference,
} from "./supplier-csv";
/**
 * **Import CSV** des **fournisseurs** — `FCT-511`, `FCT-601`, `FCT-603`,
 * `RG-030`, `RG-001`, `SEC-01`, décisions `D7` et `D8` de l'architecte.
 *
 * ## Le parcours est en **deux temps**
 *
 * 1. **Analyse** (`analyseSupplierCsvFile`) : le fichier est lu et **rien**
 *    n'est écrit. Le rapport rendu ligne par ligne indique, pour chaque
 *    ligne, son état (créée, mise à jour) ou son **motif de refus** ;
 * 2. **Application** (`applySupplierCsv`) : les lignes valides sont écrites
 *    **en une seule transaction** (`RG-001`, `NFR-03`), et **une** trace
 *    `AuditLog` est écrite **dans cette transaction** (`SEC-01`).
 *
 * L'application **relit** et **revalide** le fichier : l'analyse n'est jamais
 * une autorisation, seulement un rapport.
 *
 * ## Ce que l'import **n'écrit pas** (`D8`, `RG-030`)
 *
 * - **aucun mouvement de stock** : le stock entre par un mouvement
 *   (`FCT-504`, `FCT-505`), jamais par un fichier de référentiel ;
 * - **aucune dette** : le solde impayé du fichier est **ignoré** — une
 *   fournisseur se solde par le formulaire fournisseur et par les flux de
 *   bons de commande (`FCT-603`), jamais par un import ;
 * - **aucun bon de commande** : les achats ne sont pas concernés par cet
 *   import.
 */

/** Action d'audit tracée par l'import des fournisseurs — `SEC-01`. */
export const SUPPLIER_CSV_IMPORT_AUDIT_ACTION = "SUPPLIER_CSV_IMPORT";

/**
 * Charge les **fournisseurs** de référence.
 *
 * @param client Client Prisma (transaction ou client simple).
 * @returns Les fournisseurs.
 */
async function loadSupplierReferences(
  client: Prisma.TransactionClient,
): Promise<readonly SupplierReference[]> {
  const rows = await client.supplier.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return rows;
}

/**
 * Analyse un fichier CSV de fournisseurs — **sans écrire** (dry-run).
 *
 * @param text Contenu du fichier.
 * @returns Le rapport, ou le motif du refus.
 */
export async function analyseSupplierCsvFile(
  text: string,
): Promise<ReferenceAnalysisResult<SupplierImportPayload>> {
  const suppliers = await loadSupplierReferences(prisma);

  return analyseSupplierCsv(text, suppliers);
}

/**
 * Construit le **détail** d'une trace d'audit d'import — **liste blanche**
 * (`SEC-01`).
 *
 * @param fileName Nom du fichier importé.
 * @param actor Auteur de l'import.
 * @param report Rapport final de l'import.
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildSupplierImportAuditDetails(
  fileName: string,
  actor: ReferenceImportActor,
  report: ReferenceImportReport,
): string {
  return JSON.stringify({
    fileName,
    lineCount: report.summary.total,
    createdCount: report.summary.created,
    updatedCount: report.summary.updated,
    rejectedCount: report.summary.rejected,
    balanceColumnIgnored: report.summary.ignoredColumns.length > 0,
    authorName: actor.name,
  });
}

/**
 * Applique un fichier CSV de fournisseurs — **une seule transaction**
 * (`RG-001`).
 *
 * ## Ce que fait l'application
 *
 * - elle **relit** et **revalide** le fichier (l'analyse n'est pas une
 *   autorisation) ;
 * - elle crée ou met à jour chaque fournisseur, **par nom** ;
 * - elle **n'écrit aucune dette** : le solde impayé d'un fournisseur créé
 *   reste nul, et le solde d'un fournisseur existant n'est **jamais** touché ;
 * - elle n'écrit **aucun mouvement de stock** et **aucun bon de commande** ;
 * - elle écrit **une** trace `AuditLog` (`SEC-01`), **dans la transaction**.
 *
 * Si une seule écriture échoue, **tout** est annulé : aucun fournisseur
 * créé ou modifié, aucune trace de journal.
 *
 * @param actor Auteur de l'import.
 * @param text Contenu du fichier.
 * @param fileName Nom du fichier importé.
 * @returns Le rapport final, ou le motif du refus.
 */
export async function applySupplierCsv(
  actor: ReferenceImportActor,
  text: string,
  fileName: string,
): Promise<ReferenceApplyResult> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const suppliers = await loadSupplierReferences(tx);
        const analysis = analyseSupplierCsv(text, suppliers);

        if (!analysis.ok) {
          throw new ReferenceImportRefused(
            analysis.code,
            analysis.missingColumns,
          );
        }

        for (const payload of analysis.payloads) {
          const coordinates = {
            name: payload.name,
            phone: payload.phone,
            company: payload.company,
            address: payload.address,
          };

          if (payload.existingId === null) {
            /*
             * Un fournisseur créé par l'import porte un solde **nul** : la
             * dette d'ouverture n'est jamais créée par un import (`FCT-603`,
             * `RG-030`). Elle se saisit dans le formulaire fournisseur.
             */
            await tx.supplier.create({
              data: { ...coordinates, unpaidBalance: 0 },
            });

            continue;
          }

          await tx.supplier.update({
            where: { id: payload.existingId },
            data: coordinates,
          });
        }

        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: SUPPLIER_CSV_IMPORT_AUDIT_ACTION,
            details: buildSupplierImportAuditDetails(
              fileName,
              actor,
              analysis.report,
            ),
          },
        });

        return { ok: true, report: analysis.report };
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
  } catch (error) {
    if (error instanceof ReferenceImportRefused) {
      return {
        ok: false,
        code: error.code,
        missingColumns:
          error.code === "missing-column" ? error.missingColumns : [],
      };
    }

    return { ok: false, code: "unknown", missingColumns: [] };
  }
}
