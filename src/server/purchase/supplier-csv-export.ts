import { buildCsvFileName, type CsvFile } from "@/lib/audit-csv";
import { prisma } from "@/lib/db";

import {
  buildSupplierCsvDocument,
  toSupplierCsvFields,
} from "./supplier-csv";

/**
 * **Export CSV** des **fournisseurs** — `FCT-511`, `FCT-604`, `RG-030`.
 *
 * ## Le fichier est **réimportable**
 *
 * Les en-têtes sont **fixes** (identifiants techniques) et leur **ordre** est
 * garanti : le fichier produit par l'export peut donc être réimporté tel quel
 * par l'import du référentiel (`FCT-511`).
 *
 * ## La dette figure dans le fichier, mais n'est **jamais** importée
 *
 * La colonne `solde-impaye` permet au gérant de **constater** la dette ; à
 * l'import, elle est **ignorée**, et le rapport le dit. Une dette ne se
 * modifie que par le formulaire fournisseur et par les flux de bons de
 * commande (`FCT-603`, `RG-030`).
 *
 * ## L'export est **en lecture seule** (`D5`)
 *
 * Il n'écrit **rien** : ni ligne, ni entrée de journal, ni log.
 */

/** Slug du rapport « fournisseurs » (`D4`). */
const SUPPLIER_CSV_SLUG = "fournisseurs";

/**
 * Lit les **fournisseurs** et produit leur fichier CSV.
 *
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export async function exportSuppliersCsv(civilDate: string): Promise<CsvFile> {
  const suppliers = await prisma.supplier.findMany({
    orderBy: { name: "asc" },
    select: {
      name: true,
      phone: true,
      company: true,
      address: true,
      unpaidBalance: true,
    },
  });

  const rows = suppliers.map((supplier) =>
    toSupplierCsvFields({
      name: supplier.name,
      phone: supplier.phone,
      company: supplier.company,
      address: supplier.address,
      unpaidBalance: supplier.unpaidBalance.toString(),
    }),
  );

  return {
    filename: buildCsvFileName(SUPPLIER_CSV_SLUG, civilDate),
    content: buildSupplierCsvDocument(rows),
  };
}
