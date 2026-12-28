import type { Prisma } from "@prisma/client";

import { buildCsvFileName, type CsvFile } from "@/lib/audit-csv";
import { prisma } from "@/lib/db";

import {
  analyseCategoryCsv,
  buildCategoryCsvDocument,
  toCategoryCsvFields,
  type CategoryImportPayload,
  type CategoryReference,
} from "./category-csv";
import {
  ReferenceImportRefused,
  type ReferenceAnalysisResult,
  type ReferenceApplyResult,
  type ReferenceImportActor,
  type ReferenceImportReport,
} from "./reference-csv";

/**
 * **Import CSV** des **catégories** — `FCT-511`, `FCT-502`, `RG-001`,
 * `SEC-01`, décisions `D7` et `D8` de l'architecte.
 *
 * ## Le parcours est en **deux temps**
 *
 * 1. **Analyse** (`analyseCategoryCsvFile`) : le fichier est lu et **rien**
 *    n'est écrit. Le rapport rendu ligne par ligne indique, pour chaque
 *    ligne, son état (créée, mise à jour) ou son **motif de refus** ;
 * 2. **Application** (`applyCategoryCsv`) : les lignes valides sont écrites
 *    **en une seule transaction** (`RG-001`, `NFR-03`), et **une** trace
 *    `AuditLog` est écrite **dans cette transaction** (`SEC-01`).
 *
 * L'application **relit** et **revalide** le fichier : l'analyse n'est jamais
 * une autorisation, seulement un rapport.
 *
 * ## Ce que l'import **n'écrit pas** (`D8`)
 *
 * - **aucun mouvement de stock** : le stock entre par un mouvement
 *   (`FCT-504`, `FCT-505`), jamais par un fichier de référentiel ;
 * - **aucune dette** : une catégorie n'a pas de dette ;
 * - **aucun produit** : le catalogue n'est pas concerné par cet import.
 */

/** Slug du rapport « catégories » (`D4`). */
const CATEGORY_CSV_SLUG = "categories";

/** Action d'audit tracée par l'import des catégories — `SEC-01`. */
export const CATEGORY_CSV_IMPORT_AUDIT_ACTION = "CATEGORY_CSV_IMPORT";

/**
 * Charge les **catégories** de référence.
 *
 * @param client Client Prisma (transaction ou client simple).
 * @returns Les catégories.
 */
async function loadCategoryReferences(
  client: Prisma.TransactionClient,
): Promise<readonly CategoryReference[]> {
  const rows = await client.category.findMany({
    orderBy: { nameFr: "asc" },
    select: { id: true, nameFr: true, nameEn: true, color: true },
  });

  return rows;
}

/**
 * Analyse un fichier CSV de catégories — **sans écrire** (dry-run).
 *
 * @param text Contenu du fichier.
 * @returns Le rapport, ou le motif du refus.
 */
export async function analyseCategoryCsvFile(
  text: string,
): Promise<ReferenceAnalysisResult<CategoryImportPayload>> {
  const categories = await loadCategoryReferences(prisma);

  return analyseCategoryCsv(text, categories);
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
export function buildCategoryImportAuditDetails(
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
    authorName: actor.name,
  });
}

/**
 * Applique un fichier CSV de catégories — **une seule transaction**
 * (`RG-001`).
 *
 * ## Ce que fait l'application
 *
 * - elle **relit** et **revalide** le fichier (l'analyse n'est pas une
 *   autorisation) ;
 * - elle crée ou met à jour chaque catégorie, **par nom** ;
 * - elle n'écrit **aucun mouvement de stock**, **aucune dette** et **aucun
 *   produit** ;
 * - elle écrit **une** trace `AuditLog` (`SEC-01`), **dans la transaction**.
 *
 * Si une seule écriture échoue, **tout** est annulé : aucune catégorie créée
 * ou modifiée, aucune trace de journal.
 *
 * @param actor Auteur de l'import.
 * @param text Contenu du fichier.
 * @param fileName Nom du fichier importé.
 * @returns Le rapport final, ou le motif du refus.
 */
export async function applyCategoryCsv(
  actor: ReferenceImportActor,
  text: string,
  fileName: string,
): Promise<ReferenceApplyResult> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const categories = await loadCategoryReferences(tx);
        const analysis = analyseCategoryCsv(text, categories);

        if (!analysis.ok) {
          throw new ReferenceImportRefused(
            analysis.code,
            analysis.missingColumns,
          );
        }

        for (const payload of analysis.payloads) {
          const color = payload.color === null ? {} : { color: payload.color };

          if (payload.existingId === null) {
            await tx.category.create({
              data: {
                nameFr: payload.nameFr,
                nameEn: payload.nameEn,
                ...color,
              },
            });

            continue;
          }

          await tx.category.update({
            where: { id: payload.existingId },
            data: {
              nameFr: payload.nameFr,
              nameEn: payload.nameEn,
              ...color,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: CATEGORY_CSV_IMPORT_AUDIT_ACTION,
            details: buildCategoryImportAuditDetails(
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

/**
 * Lit les **catégories** et produit leur fichier CSV.
 *
 * L'export est **en lecture seule** (`D5`) : il n'écrit **rien** et ne
 * produit **aucune** trace d'audit.
 *
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export async function exportCategoriesCsv(civilDate: string): Promise<CsvFile> {
  const categories = await loadCategoryReferences(prisma);

  return {
    filename: buildCsvFileName(CATEGORY_CSV_SLUG, civilDate),
    content: buildCategoryCsvDocument(
      categories.map((category) => toCategoryCsvFields(category)),
    ),
  };
}
