import { Language, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { normalizeCameroonPhoneOrNull } from "@/lib/customers-phone";
import type { CustomerErrorCode } from "@/lib/customers-messages";
import type { CustomerPreferredLang } from "@/lib/customers-types";
import type { CustomerActor } from "./actor";

import {
  CUSTOMER_CSV_COLUMNS,
  CUSTOMER_CSV_DEFAULT_LANG,
  CUSTOMER_CSV_IGNORED_COLUMNS,
  CUSTOMER_CSV_MAX_BYTES,
  CUSTOMER_CSV_MAX_LINES,
  parseCustomerCsv,
  resolveCustomerCsvMapping,
  type CustomerCsvColumnKey,
  type CustomerCsvFileErrorCode,
  type CustomerCsvLineErrorCode,
  type CustomerImportLineReport,
  type CustomerImportReport,
} from "./customer-csv";
import {
  validateCustomerInput,
  type NormalizedCustomer,
} from "./validation";

/**
 * **Import CSV** du carnet clients — `FCT-707`, `FCT-701`, `RG-001`,
 * `SEC-01`, décisions `D7` et `D8` de l'architecte.
 *
 * ## Le parcours est en **deux temps**
 *
 * 1. **Analyse** (`analyseCustomerCsv`) : le fichier est lu et **rien** n'est
 *    écrit. Le rapport rendu ligne par ligne indique, pour chaque ligne, son
 *    état (créée, mise à jour) ou son **motif de refus** ;
 * 2. **Application** (`applyCustomerCsv`) : les lignes valides sont écrites
 *    **en une seule transaction** (`RG-001`, `NFR-03`), et **une** trace
 *    `AuditLog` est écrite **dans cette transaction** (`SEC-01`).
 *
 * L'application **relit** et **revalide** le fichier : l'analyse n'est jamais
 * une autorisation, seulement un rapport.
 *
 * ## L'import est un **upsert par téléphone**
 *
 * Le téléphone est **unique** (`FCT-701`) et **canonique** : c'est donc la
 * clé de l'upsert. Un téléphone connu → **mise à jour** ; un téléphone
 * inconnu → **création**. La clé est le téléphone **normalisé** : `678123456`
 * et `+237 6 78 12 34 56` désignent donc le même client.
 *
 * ## La validation est **celle du formulaire client** (`FCT-701`)
 *
 * Chaque ligne passe par `validateCustomerInput()` : l'import ne dispose
 * d'aucun chemin de validation plus laxiste.
 *
 * ## L'import ne crée **aucune** dette et ne modifie **aucun** encours
 *
 * L'encours se déduit des dettes non soldées (`D6` de `P4.1`) et les points
 * de fidélité se gagnent par les ventes (`D2` de `P4.1`) : l'import n'écrit
 * **jamais** ces colonnes — il n'écrit que l'identité du client (nom,
 * téléphone, quartier, langue préférée, plafond de crédit).
 *
 * ## Une **cellule vide** ne nomme **rien**
 *
 * Une cellule vide n'est **pas** une valeur : elle ne conteste rien. Sur une
 * **mise à jour**, la valeur existante est donc **préservée** ; sur une
 * **création**, la valeur par défaut du formulaire s'applique (sans quartier,
 * langue `FR`, plafond à zéro).
 */

/** Action d'audit tracée par l'import du carnet clients — `SEC-01`. */
export const CUSTOMER_CSV_IMPORT_AUDIT_ACTION = "CUSTOMER_CSV_IMPORT";

/** Client lu en base (référence de l'import). */
export interface CustomerReference {
  /** Identifiant du client. */
  readonly id: string;
  /** Nom du client, tel que stocké. */
  readonly name: string;
  /** Téléphone canonique. */
  readonly phone: string;
  /** Quartier (`null` si non renseigné). */
  readonly address: string | null;
  /** Langue préférée du client. */
  readonly preferredLang: string;
  /** Plafond de crédit (chaîne décimale exacte). */
  readonly creditLimit: string;
}

/**
 * Données d'une ligne acceptée, prêtes à être écrites.
 *
 * Les champs `null` signifient « **non nommé** par le fichier » : ils sont
 * préservés sur une mise à jour, et prennent leur valeur par défaut sur une
 * création.
 */
export interface CustomerImportPayload {
  /** Numéro de la ligne dans le fichier. */
  readonly line: number;
  /** Nom du client. */
  readonly name: string;
  /** Téléphone canonique (clé de l'upsert). */
  readonly phone: string;
  /** Quartier (`null` si non nommé). */
  readonly address: string | null;
  /** Langue préférée (`null` si non nommée). */
  readonly preferredLang: CustomerPreferredLang | null;
  /** Plafond de crédit (`null` si non nommé). */
  readonly creditLimit: string | null;
  /** Identifiant du client existant (`null` en création). */
  readonly existingId: string | null;
  /** État de la ligne (`created` ou `updated`). */
  readonly status: Exclude<CustomerImportLineReport["status"], "rejected">;
}

/** Résultat de l'analyse d'un fichier d'import. */
export type CustomerAnalysisResult =
  | {
      readonly ok: true;
      /** Rapport ligne par ligne. */
      readonly report: CustomerImportReport;
      /** Données prêtes à être écrites (une par ligne acceptée). */
      readonly payloads: readonly CustomerImportPayload[];
    }
  | {
      readonly ok: false;
      /** Motif du refus du fichier entier. */
      readonly code: CustomerCsvFileErrorCode;
      /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
      readonly missingColumns: readonly string[];
    };

/** Résultat de l'application d'un fichier d'import. */
export type CustomerApplyResult =
  | {
      readonly ok: true;
      /** Rapport final (les lignes refusées y restent listées). */
      readonly report: CustomerImportReport;
    }
  | {
      readonly ok: false;
      /** Motif du refus. */
      readonly code: CustomerCsvFileErrorCode;
      /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
      readonly missingColumns: readonly string[];
    };

/**
 * Convertit une langue préférée en **valeur d'énumération** Prisma.
 *
 * La langue est validée par le formulaire client : elle ne peut donc être
 * que `FR` ou `EN`. La conversion reste **explicite** — aucune valeur
 * arbitraire n'atteint la base.
 *
 * @param language Langue préférée validée.
 * @returns La valeur d'énumération correspondante.
 */
function toPrismaLanguage(language: CustomerPreferredLang): Language {
  return language === "EN" ? Language.EN : Language.FR;
}

/**
 * Charge les **références** du carnet clients (identité des clients connus).
 *
 * @param client Client Prisma (transaction ou client simple).
 * @returns Les références.
 */
export async function loadCustomerReferences(
  client: Prisma.TransactionClient,
): Promise<CustomerReference[]> {
  const customers = await client.customer.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      phone: true,
      address: true,
      preferredLang: true,
      creditLimit: true,
    },
  });

  return customers.map((customer) => ({
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    address: customer.address,
    preferredLang: customer.preferredLang,
    creditLimit: customer.creditLimit.toFixed(2),
  }));
}

/**
 * Lit la cellule d'une colonne dans une ligne.
 *
 * @param cells Ligne lue dans le fichier.
 * @param indexes Index des colonnes reconnues.
 * @param key Colonne recherchée.
 * @returns La cellule (chaîne vide si la colonne est absente).
 */
function readCell(
  cells: readonly string[],
  indexes: ReadonlyMap<CustomerCsvColumnKey, number>,
  key: CustomerCsvColumnKey,
): string {
  const index = indexes.get(key);

  if (index === undefined) {
    return "";
  }

  return cells[index] ?? "";
}

/**
 * Séparateurs de milliers acceptés en saisie (espace, insécable, apostrophe).
 *
 * L'export du carnet écrit les montants avec le **séparateur de milliers
 * insécable** du projet (`formatCsvAmount`) : le fichier produit par l'export
 * est donc relisible tel quel. Le separateur est retiré **avant** la
 * validation — il ne porte **aucune** information : « 50 000 » et « 50000 »
 * désignent le même plafond.
 */
const THOUSANDS_SEPARATORS_PATTERN = /[\s\u00A0\u202F']/g;

/**
 * Restreint un code d'erreur du formulaire à un code d'erreur **de ligne**.
 *
 * La validation d'un client ne peut produire que cinq motifs de refus
 * (`invalid-name`, `invalid-address`, `invalid-phone`, `invalid-language`,
 * `invalid-credit-limit`) : les autres codes du formulaire concernent
 * l'**authentification**, la **suppression** et la **fidélité**, qui ne
 * passent pas par cette voie. Le repli est donc un refus de format — un
 * motif **motivé**, jamais un silence.
 *
 * @param code Code d'erreur du formulaire client.
 * @returns Le code d'erreur de ligne correspondant.
 */
function toCustomerCsvLineError(
  code: CustomerErrorCode,
): CustomerCsvLineErrorCode {
  switch (code) {
    case "invalid-name":
      return "invalid-name";
    case "invalid-address":
      return "invalid-address";
    case "invalid-phone":
      return "invalid-phone";
    case "invalid-language":
      return "invalid-language";
    case "invalid-credit-limit":
      return "invalid-credit-limit";
    default:
      return "invalid-format";
  }
}

/**
 * Analyse une ligne du fichier — **dry-run**.
 *
 * @param cells Ligne lue dans le fichier.
 * @param columnCount Nombre de colonnes de l'en-tête.
 * @param indexes Index des colonnes reconnues.
 * @param byPhone Clients connus, indexés par téléphone canonique.
 * @returns Les données à écrire, ou le motif du refus.
 */
function analyseRow(
  cells: readonly string[],
  columnCount: number,
  indexes: ReadonlyMap<CustomerCsvColumnKey, number>,
  byPhone: ReadonlyMap<string, CustomerReference>,
):
  | { readonly kind: "accepted"; readonly payload: CustomerImportPayload }
  | { readonly kind: "rejected"; readonly reason: CustomerCsvLineErrorCode } {
  if (cells.length !== columnCount) {
    return { kind: "rejected", reason: "invalid-format" };
  }

  const name = readCell(cells, indexes, "name");
  const phoneRaw = readCell(cells, indexes, "phone");
  const addressCell = readCell(cells, indexes, "address").trim();
  const langCell = readCell(cells, indexes, "preferredLang").trim();
  const creditCell = readCell(cells, indexes, "creditLimit").trim();

  /*
   * Une **cellule vide** ne nomme rien : la validation porte donc sur la
   * valeur par défaut du formulaire (langue `FR`, plafond nul), et le champ
   * reste marqué « non nommé » pour la mise à jour.
   */
  const validation = validateCustomerInput({
    name,
    phone: phoneRaw,
    address: addressCell,
    preferredLang:
      langCell.length > 0 ? langCell : CUSTOMER_CSV_DEFAULT_LANG,
    creditLimit: creditCell.replace(THOUSANDS_SEPARATORS_PATTERN, ""),
  });

  if (!validation.ok) {
    return { kind: "rejected", reason: toCustomerCsvLineError(validation.code) };
  }

  const customer: NormalizedCustomer = validation.value;
  const existing = byPhone.get(customer.phone) ?? null;

  return {
    kind: "accepted",
    payload: {
      line: 0,
      name: customer.name,
      phone: customer.phone,
      address: addressCell.length > 0 ? customer.address : null,
      preferredLang: langCell.length > 0 ? customer.preferredLang : null,
      creditLimit: creditCell.length > 0 ? customer.creditLimit : null,
      existingId: existing === null ? null : existing.id,
      status: existing === null ? "created" : "updated",
    },
  };
}

/**
 * Analyse un fichier CSV de clients — **dry-run**, aucune écriture.
 *
 * @param text Contenu du fichier.
 * @param references Clients connus, lus en base.
 * @returns Le rapport ligne par ligne et les données à écrire, ou le motif du
 *          refus du fichier.
 */
export function analyseCustomerCsv(
  text: string,
  references: readonly CustomerReference[],
): CustomerAnalysisResult {
  if (new TextEncoder().encode(text).length > CUSTOMER_CSV_MAX_BYTES) {
    return { ok: false, code: "file-too-large", missingColumns: [] };
  }

  const parsed = parseCustomerCsv(text);

  if (!parsed.ok) {
    return { ok: false, code: parsed.code, missingColumns: [] };
  }

  if (parsed.rows.length > CUSTOMER_CSV_MAX_LINES) {
    return { ok: false, code: "too-many-lines", missingColumns: [] };
  }

  const mapping = resolveCustomerCsvMapping(parsed.headers);

  if (!mapping.ok) {
    return {
      ok: false,
      code: "missing-column",
      missingColumns: mapping.missing,
    };
  }

  /** Clients connus, indexés par téléphone canonique. */
  const byPhone = new Map<string, CustomerReference>();

  for (const reference of references) {
    byPhone.set(reference.phone, reference);
  }

  /*
   * Les colonnes **ignorées** sont nommées dans le rapport : une colonne lue
   * mais non appliquée ne doit jamais être silencieuse (`D8`). Le rapport
   * porte l'**en-tête canonique** de la colonne — le même libellé que dans
   * le fichier, donc réutilisable par le tableur du gérant.
   */
  const ignoredHeaders: string[] = [];

  for (const key of CUSTOMER_CSV_IGNORED_COLUMNS) {
    if (!mapping.indexes.has(key)) {
      continue;
    }

    const column = CUSTOMER_CSV_COLUMNS.find(
      (candidate) => candidate.key === key,
    );

    if (column !== undefined) {
      ignoredHeaders.push(column.header);
    }
  }

  const lines: CustomerImportLineReport[] = [];
  const payloads: CustomerImportPayload[] = [];
  /** Téléphones déjà rencontrés dans le fichier (clé de l'upsert). */
  const seenPhones = new Set<string>();

  parsed.rows.forEach((cells, position) => {
    const line = position + 2;
    const rawName = readCell(cells, mapping.indexes, "name");
    const rawPhone = readCell(cells, mapping.indexes, "phone").trim();
    const normalizedPhone = normalizeCameroonPhoneOrNull(rawPhone);

    /**
     * Refuse la ligne et l'inscrit au rapport.
     *
     * @param reason Motif du refus.
     */
    const reject = (reason: CustomerCsvLineErrorCode): void => {
      lines.push({
        line,
        name: rawName,
        phone: normalizedPhone,
        status: "rejected",
        reason,
      });
    };

    const outcome = analyseRow(
      cells,
      parsed.headers.length,
      mapping.indexes,
      byPhone,
    );

    if (outcome.kind === "rejected") {
      reject(outcome.reason);
      return;
    }

    /*
     * Un téléphone ne peut apparaître **qu'une fois** dans le fichier : la clé
     * de l'upsert serait ambiguë. La première occurrence est retenue, les
     * suivantes sont refusées.
     */
    if (seenPhones.has(outcome.payload.phone)) {
      reject("duplicate-phone");
      return;
    }

    seenPhones.add(outcome.payload.phone);

    lines.push({
      line,
      name: outcome.payload.name,
      phone: outcome.payload.phone,
      status: outcome.payload.status,
      reason: null,
    });

    payloads.push({ ...outcome.payload, line });
  });

  const created = payloads.filter((payload) => payload.status === "created")
    .length;
  const updated = payloads.filter((payload) => payload.status === "updated")
    .length;
  const rejected = lines.filter((line) => line.status === "rejected").length;

  return {
    ok: true,
    report: {
      summary: {
        total: lines.length,
        created,
        updated,
        rejected,
        ignoredColumns: ignoredHeaders,
      },
      lines,
    },
    payloads,
  };
}

/**
 * Analyse un fichier CSV de clients **sans écrire** — dry-run.
 *
 * @param text Contenu du fichier.
 * @returns Le rapport, ou le motif du refus.
 */
export async function analyseCustomerCsvFile(
  text: string,
): Promise<CustomerAnalysisResult> {
  const references = await loadCustomerReferences(prisma);

  return analyseCustomerCsv(text, references);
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
export function buildCustomerImportAuditDetails(
  fileName: string,
  actor: CustomerActor,
  report: CustomerImportReport,
): string {
  return JSON.stringify({
    fileName,
    lineCount: report.summary.total,
    createdCount: report.summary.created,
    updatedCount: report.summary.updated,
    rejectedCount: report.summary.rejected,
    ignoredColumns: [...report.summary.ignoredColumns],
    authorName: actor.name,
  });
}

/**
 * Refus **interne** d'un import : il est levé **dans** la transaction, de
 * sorte que son traitement provoque le **rollback** intégral (`RG-001`).
 */
class CustomerImportRefused extends Error {
  /**
   * @param code Motif du refus.
   * @param missingColumns Colonnes obligatoires manquantes.
   */
  constructor(
    readonly code: CustomerCsvFileErrorCode,
    readonly missingColumns: readonly string[] = [],
  ) {
    super(code);
    this.name = "CustomerImportRefused";
  }
}

/**
 * Applique un fichier CSV de clients — **une seule transaction** (`RG-001`).
 *
 * ## Ce que fait l'application
 *
 * - elle **relit** et **revalide** le fichier (l'analyse n'est pas une
 *   autorisation) ;
 * - elle crée ou met à jour chaque ligne acceptée, **par téléphone** ;
 * - elle n'écrit **aucune dette** et ne modifie **aucun encours** : les
 *   points de fidélité et l'encours restent **dérivés** ;
 * - elle écrit **une** trace `AuditLog` (`SEC-01`), **dans la transaction**.
 *
 * Si une seule écriture échoue, **tout** est annulé : aucun client créé ou
 * modifié, aucune trace de journal.
 *
 * @param actor Auteur de l'import.
 * @param text Contenu du fichier.
 * @param fileName Nom du fichier importé.
 * @returns Le rapport final, ou le motif du refus.
 */
export async function applyCustomerCsv(
  actor: CustomerActor,
  text: string,
  fileName: string,
): Promise<CustomerApplyResult> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const references = await loadCustomerReferences(tx);
        const analysis = analyseCustomerCsv(text, references);

        if (!analysis.ok) {
          throw new CustomerImportRefused(
            analysis.code,
            analysis.missingColumns,
          );
        }

        for (const payload of analysis.payloads) {
          if (payload.existingId === null) {
            await tx.customer.create({
              data: {
                name: payload.name,
                phone: payload.phone,
                address: payload.address,
                preferredLang: toPrismaLanguage(
                  payload.preferredLang ?? CUSTOMER_CSV_DEFAULT_LANG,
                ),
                creditLimit: payload.creditLimit ?? "0.00",
              },
              select: { id: true },
            });

            continue;
          }

          /*
           * Les champs **que le fichier nomme** sont écrits ; ceux qu'il ne
           * nomme pas sont **préservés** : l'import ne retire jamais une
           * information que le fichier ne conteste pas.
           */
          await tx.customer.update({
            where: { id: payload.existingId },
            data: {
              name: payload.name,
              ...(payload.address === null ? {} : { address: payload.address }),
              ...(payload.preferredLang === null
                ? {}
                : { preferredLang: toPrismaLanguage(payload.preferredLang) }),
              ...(payload.creditLimit === null
                ? {}
                : { creditLimit: payload.creditLimit }),
            },
          });
        }

        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: CUSTOMER_CSV_IMPORT_AUDIT_ACTION,
            details: buildCustomerImportAuditDetails(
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
    if (error instanceof CustomerImportRefused) {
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
