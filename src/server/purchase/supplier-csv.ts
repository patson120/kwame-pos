import { buildCsvDocument, formatCsvAmount } from "@/lib/audit-csv";

import { type CsvColumnDefinition } from "@/server/stock/csv-records";
import {
  normaliseReferenceLabel,
  readReferenceCell,
  readReferenceCsvFile,
  type ReferenceAnalysisResult,
  type ReferenceCsvLineErrorCode,
  type ReferenceImportLineReport,
} from "@/server/stock/reference-csv";

import { validateSupplierIdentity } from "./supplier-validation";

/**
 * Import / export **CSV** des **fournisseurs** — `FCT-511`, `FCT-601`,
 * `FCT-603`, `RG-030`, décisions `D7` et `D8` de l'architecte.
 *
 * ## Le fichier est **réimportable**
 *
 * Les en-têtes sont **fixes** (identifiants techniques, non traduits) et leur
 * **ordre** est garanti : le fichier produit par l'export peut donc être
 * réimporté tel quel, dans n'importe quelle langue de l'interface.
 *
 * ## L'import est un **upsert par nom**
 *
 * - un fournisseur dont le nom est déjà connu est **mis à jour** ;
 * - un fournisseur inconnu est **créé**.
 *
 * La comparaison est **insensible à la casse** : c'est celle du formulaire
 * fournisseur (`assertSupplierNameIsFree`, `src/server/purchase/suppliers.ts`).
 *
 * ## La validation est **celle du formulaire** (`FCT-601`)
 *
 * Chaque ligne passe par `validateSupplierIdentity()` — exactement la même
 * règle que la saisie manuelle : l'import ne dispose donc **d'aucun** chemin
 * de validation plus laxiste.
 *
 * ## La dette n'est **jamais** importée (`FCT-603`, `RG-030`)
 *
 * Le solde impayé figure dans le fichier — pour que le gérant **constate**
 * l'état de la dette — mais il est **ignoré** à l'import, et le rapport le
 * dit explicitement. Une dette ne se modifie que par le **formulaire**
 * fournisseur et par les flux de **bons de commande** : l'import n'en écrit
 * aucune, et ne crée **aucune** dette d'ouverture.
 *
 * Module **pur** : aucune base de données, aucun `next/*`.
 */

/** Clé logique d'une colonne du fichier des fournisseurs. */
export type SupplierCsvColumnKey =
  | "name"
  | "phone"
  | "company"
  | "address"
  | "unpaidBalance";

/**
 * Colonnes du fichier des fournisseurs, **dans l'ordre canonique**.
 *
 * L'ordre est celui du formulaire fournisseur (`FCT-601`), puis le solde
 * impayé — colonne **ignorée** à l'import, mais présente dans le fichier
 * pour que le gérant constate la dette.
 */
export const SUPPLIER_CSV_COLUMNS: readonly CsvColumnDefinition<SupplierCsvColumnKey>[] =
  [
    {
      key: "name",
      header: "nom",
      required: true,
      aliases: ["name", "fournisseur", "nom-fournisseur"],
    },
    {
      key: "phone",
      header: "telephone",
      required: true,
      aliases: ["phone", "tel", "telephone-fournisseur"],
    },
    {
      key: "company",
      header: "societe",
      required: false,
      aliases: ["company", "societe-fournisseur"],
    },
    {
      key: "address",
      header: "adresse",
      required: false,
      aliases: ["address", "adresse-fournisseur"],
    },
    {
      key: "unpaidBalance",
      header: "solde-impaye",
      required: false,
      aliases: ["solde", "unpaid-balance", "dette", "solde-du"],
    },
  ];

/** Fournisseur lu en base (référence de l'import). */
export interface SupplierReference {
  /** Identifiant du fournisseur. */
  readonly id: string;
  /** Nom du fournisseur. */
  readonly name: string;
}

/**
 * Données d'une ligne acceptée, prêtes à être écrites.
 *
 * Ce type ne porte que des chaînes : il est donc **sérialisable** et
 * traversable par la frontière serveur → client sans conversion.
 */
export interface SupplierImportPayload {
  /** Numéro de la ligne dans le fichier. */
  readonly line: number;
  /** Nom du fournisseur. */
  readonly name: string;
  /** Téléphone du fournisseur. */
  readonly phone: string;
  /** Société du fournisseur (`null` si vide). */
  readonly company: string | null;
  /** Adresse du fournisseur (`null` si vide). */
  readonly address: string | null;
  /** Identifiant du fournisseur existant (`null` en création). */
  readonly existingId: string | null;
  /** État de la ligne (`created` ou `updated`). */
  readonly status: "created" | "updated";
}

/**
 * Analyse un fichier CSV de fournisseurs — **dry-run**, aucune écriture.
 *
 * @param text Contenu du fichier.
 * @param suppliers Fournisseurs lus en base.
 * @returns Le rapport ligne par ligne et les données à écrire, ou le motif du
 *          refus du fichier.
 */
export function analyseSupplierCsv(
  text: string,
  suppliers: readonly SupplierReference[],
): ReferenceAnalysisResult<SupplierImportPayload> {
  const file = readReferenceCsvFile(text, SUPPLIER_CSV_COLUMNS);

  if (!file.ok) {
    return {
      ok: false,
      code: file.code,
      missingColumns: file.missingColumns,
    };
  }

  const byName = new Map<string, SupplierReference>();

  for (const supplier of suppliers) {
    byName.set(normaliseReferenceLabel(supplier.name), supplier);
  }

  const lines: ReferenceImportLineReport[] = [];
  const payloads: SupplierImportPayload[] = [];
  /** Noms déjà rencontrés dans le fichier (clé de l'upsert). */
  const seenNames = new Set<string>();
  /*
   * Le solde impayé est **lu** (le fichier exporté le porte) mais **jamais
   * écrit** : une dette ne se modifie que par le formulaire fournisseur et
   * par les flux de bons de commande (`FCT-603`, `RG-030`). Le rapport nomme
   * donc la colonne ignorée — elle n'est jamais silencieuse.
   */
  const ignoredColumns = file.indexes.has("unpaidBalance")
    ? ["solde-impaye"]
    : [];

  file.rows.forEach((cells, position) => {
    const line = position + 2;
    const name = readReferenceCell(cells, file.indexes, "name").trim();

    /**
     * Refuse la ligne et l'inscrit au rapport.
     *
     * @param reason Motif du refus.
     */
    const reject = (reason: ReferenceCsvLineErrorCode): void => {
      lines.push({
        line,
        label: name,
        status: "rejected",
        reason,
      });
    };

    if (cells.length !== file.headers.length) {
      reject("invalid-format");
      return;
    }

    const identity = validateSupplierIdentity({
      name,
      phone: readReferenceCell(cells, file.indexes, "phone"),
      company: readReferenceCell(cells, file.indexes, "company"),
      address: readReferenceCell(cells, file.indexes, "address"),
    });

    if (!identity.ok) {
      reject(identity.code === "invalid-phone" ? "invalid-phone" : "invalid-name");
      return;
    }

    const nameKey = normaliseReferenceLabel(identity.value.name);

    if (seenNames.has(nameKey)) {
      reject("duplicate-name");
      return;
    }

    seenNames.add(nameKey);

    const existing = byName.get(nameKey) ?? null;

    lines.push({
      line,
      label: identity.value.name,
      status: existing === null ? "created" : "updated",
      reason: null,
    });

    payloads.push({
      line,
      name: identity.value.name,
      phone: identity.value.phone,
      company: identity.value.company,
      address: identity.value.address,
      existingId: existing === null ? null : existing.id,
      status: existing === null ? "created" : "updated",
    });
  });

  return {
    ok: true,
    report: {
      summary: {
        total: lines.length,
        created: payloads.filter((payload) => payload.status === "created").length,
        updated: payloads.filter((payload) => payload.status === "updated").length,
        rejected: lines.filter((line) => line.status === "rejected").length,
        ignoredColumns,
      },
      lines,
    },
    payloads,
  };
}

/**
 * Convertit un fournisseur en **champs CSV**, dans l'ordre canonique.
 *
 * @param supplier Fournisseur exporté (solde compris).
 * @returns Les champs CSV.
 */
export function toSupplierCsvFields(supplier: {
  readonly name: string;
  readonly phone: string;
  readonly company: string | null;
  readonly address: string | null;
  readonly unpaidBalance: string;
}): readonly string[] {
  return [
    supplier.name,
    supplier.phone,
    supplier.company ?? "",
    supplier.address ?? "",
    formatCsvAmount(supplier.unpaidBalance),
  ];
}

/**
 * Construit le **document CSV** des fournisseurs à partir de ses lignes.
 *
 * @param rows Lignes de données (dans l'ordre des colonnes canoniques).
 * @returns Le contenu du fichier (BOM UTF-8, séparateur point-virgule, CRLF).
 */
export function buildSupplierCsvDocument(
  rows: readonly (readonly string[])[],
): string {
  return buildCsvDocument(
    SUPPLIER_CSV_COLUMNS.map((column) => column.header),
    rows,
  );
}
