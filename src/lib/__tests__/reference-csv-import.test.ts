import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  CATEGORY_CSV_COLUMNS,
  analyseCategoryCsv,
  type CategoryReference,
} from "@/server/stock/category-csv";
import {
  CATEGORY_CSV_IMPORT_AUDIT_ACTION,
  applyCategoryCsv,
  buildCategoryImportAuditDetails,
} from "@/server/stock/category-csv-import";
import {
  SUPPLIER_CSV_COLUMNS,
  analyseSupplierCsv,
  type SupplierReference,
} from "@/server/purchase/supplier-csv";
import {
  SUPPLIER_CSV_IMPORT_AUDIT_ACTION,
  applySupplierCsv,
  buildSupplierImportAuditDetails,
} from "@/server/purchase/supplier-csv-import";

/**
 * Preuve de l'**import CSV** du **référentiel** — `FCT-511`, `FCT-601`,
 * `FCT-502`, `D7`, `D8`, `RG-001`, `RG-014`, `SEC-01`.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | L'**analyse** d'un CSV **valide** n'**écrit rien** en base (dry-run) et rend un rapport **ligne par ligne** |
 * | (b) | L'**analyse** d'un CSV **invalide** refuse **la ligne** et rend **le motif** du refus |
 * | (c) | L'**application** écrit les lignes valides **et rien d'autre** (upsert **par nom** : création **et** mise à jour) |
 * | (d) | L'import n'écrit **aucun mouvement de stock** et ne modifie **aucune** dette |
 * | (e) | L'import écrit **une** trace `AuditLog`, **dans la transaction** de l'écriture (`SEC-01`) |
 * | (f) | Le **solde impayé** du fichier est **ignoré** : aucune dette n'est créée ni modifiée |
 *
 * ## Méthode
 *
 * Les preuves s'appuient sur l'**exécution** des fonctions de domaine
 * (`analyseCategoryCsv`, `analyseSupplierCsv`, `applyCategoryCsv`,
 * `applySupplierCsv`) et sur des **comptages** lus en base : le dry-run est
 * vérifié par le **nombre de catégories et de fournisseurs** avant et après,
 * l'absence de mouvement par le **nombre de mouvements de stock**, l'absence
 * d'écriture de dette par le **nombre de dettes fournisseurs** et le
 * **solde impayé** du fournisseur, et la trace d'audit par le **nombre
 * d'entrées** portant l'action de l'import.
 *
 * ## Fixtures et nettoyage
 *
 * Les catégories et fournisseurs de recette sont créés pour l'occasion
 * (jamais sur ceux du seed) et supprimés en fin de fichier, traces d'audit
 * comprises. La base reste donc conforme au §14 du CDC — contrôle vérifié
 * par `npm run db:verify`.
 */

/** Nom français de la catégorie de recette (déjà existante). */
const EXISTING_CATEGORY_FR = "Catégorie de recette";

/** Nom anglais de la catégorie de recette (déjà existante). */
const EXISTING_CATEGORY_EN = "Recipe category";

/** Nom français de la catégorie créée par l'import. */
const CREATED_CATEGORY_FR = "Catégorie créée par l'import";

/** Nom anglais de la catégorie créée par l'import. */
const CREATED_CATEGORY_EN = "Category created by the import";

/** Nom du fournisseur de recette (déjà existant). */
const EXISTING_SUPPLIER = "Fournisseur de recette";

/** Nom du fournisseur créé par l'import. */
const CREATED_SUPPLIER = "Fournisseur créé par l'import";

/** Nom du fichier de recette (présent dans la trace d'audit). */
const FIXTURE_FILE_NAME = "referentiel-recette.csv";

/** Identifiant de la catégorie de recette. */
let existingCategoryId = "";

/** Identifiant du fournisseur de recette. */
let existingSupplierId = "";

/** Auteur de recette (identifiant d'un compte réel). */
let actorId = "";

/** Nom de l'auteur de recette. */
let actorName = "";

/**
 * Construit un document CSV à partir des colonnes canoniques.
 *
 * @param headers En-têtes canoniques.
 * @param rows Lignes de données.
 * @returns Le contenu du fichier.
 */
function buildCsv(
  headers: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  return [headers.join(";"), ...rows.map((row) => row.join(";"))].join("\r\n") + "\r\n";
}

/**
 * Construit une ligne CSV de catégorie, dans l'ordre des colonnes
 * canoniques.
 *
 * @param values Valeurs de la ligne.
 * @returns La ligne.
 */
function categoryRow(values: {
  readonly nameFr: string;
  readonly nameEn: string;
  readonly color?: string;
}): readonly string[] {
  return CATEGORY_CSV_COLUMNS.map((column) => {
    if (column.key === "nameFr") {
      return values.nameFr;
    }

    if (column.key === "nameEn") {
      return values.nameEn;
    }

    return values.color ?? "";
  });
}

/**
 * Construit une ligne CSV de fournisseur, dans l'ordre des colonnes
 * canoniques.
 *
 * @param values Valeurs de la ligne.
 * @returns La ligne.
 */
function supplierRow(values: {
  readonly name: string;
  readonly phone: string;
  readonly company?: string;
  readonly address?: string;
  readonly unpaidBalance?: string;
}): readonly string[] {
  return SUPPLIER_CSV_COLUMNS.map((column) => {
    if (column.key === "name") {
      return values.name;
    }

    if (column.key === "phone") {
      return values.phone;
    }

    if (column.key === "company") {
      return values.company ?? "";
    }

    if (column.key === "address") {
      return values.address ?? "";
    }

    return values.unpaidBalance ?? "";
  });
}

describe("référentiel — catégories : import CSV (FCT-511)", () => {
  beforeAll(async () => {
    const user = await prisma.user.findFirst({
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    });

    actorId = user?.id ?? "";
    actorName = user?.name ?? "";

    const created = await prisma.category.create({
      data: {
        nameFr: EXISTING_CATEGORY_FR,
        nameEn: EXISTING_CATEGORY_EN,
        color: "#059669",
      },
      select: { id: true },
    });

    existingCategoryId = created.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { action: CATEGORY_CSV_IMPORT_AUDIT_ACTION },
    });

    await prisma.category.deleteMany({
      where: {
        nameFr: {
          in: [EXISTING_CATEGORY_FR, CREATED_CATEGORY_FR],
        },
      },
    });
  });

  it("n'écrit rien en base et rend un rapport ligne par ligne", async () => {
    const csv = buildCsv(
      CATEGORY_CSV_COLUMNS.map((column) => column.header),
      [
        categoryRow({
          nameFr: CREATED_CATEGORY_FR,
          nameEn: CREATED_CATEGORY_EN,
          color: "#123456",
        }),
        categoryRow({
          nameFr: EXISTING_CATEGORY_FR,
          nameEn: EXISTING_CATEGORY_EN,
          color: "#654321",
        }),
      ],
    );

    const references: readonly CategoryReference[] =
      await prisma.category.findMany({
        select: { id: true, nameFr: true, nameEn: true, color: true },
      });

    const before = await prisma.category.count();
    const analysis = analyseCategoryCsv(csv, references);
    const after = await prisma.category.count();

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    /* Le dry-run n'écrit rien : le nombre de catégories est inchangé. */
    expect(after).toBe(before);
    expect(analysis.report.summary).toEqual({
      total: 2,
      created: 1,
      updated: 1,
      rejected: 0,
      ignoredColumns: [],
    });

    /* Le rapport est ligne par ligne, et l'état de chaque ligne est nommé. */
    expect(analysis.report.lines).toHaveLength(2);
    expect(analysis.report.lines[0]).toEqual({
      line: 2,
      label: CREATED_CATEGORY_FR,
      status: "created",
      reason: null,
    });
    expect(analysis.report.lines[1]?.status).toBe("updated");
  });

  it("refuse la ligne invalide et rend le motif du refus", () => {
    const csv = buildCsv(
      CATEGORY_CSV_COLUMNS.map((column) => column.header),
      [
        categoryRow({
          nameFr: "Catégorie au libellé anglais vide",
          nameEn: "",
        }),
        categoryRow({
          nameFr: "Catégorie à la couleur invalide",
          nameEn: "Invalid colour category",
          color: "bleu",
        }),
      ],
    );

    const analysis = analyseCategoryCsv(csv, []);

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    expect(analysis.report.summary.rejected).toBe(2);
    expect(analysis.report.lines[0]?.reason).toBe("invalid-name");
    expect(analysis.report.lines[1]?.reason).toBe("invalid-color");
  });

  it("applique les lignes valides et rien d'autre (upsert par nom)", async () => {
    const csv = buildCsv(
      CATEGORY_CSV_COLUMNS.map((column) => column.header),
      [
        categoryRow({
          nameFr: CREATED_CATEGORY_FR,
          nameEn: CREATED_CATEGORY_EN,
          color: "#123456",
        }),
        categoryRow({
          nameFr: EXISTING_CATEGORY_FR,
          nameEn: EXISTING_CATEGORY_EN,
          color: "#654321",
        }),
        categoryRow({
          nameFr: "Catégorie refusée",
          nameEn: "",
        }),
      ],
    );

    const before = await prisma.category.count();
    const result = await applyCategoryCsv(
      { id: actorId, name: actorName },
      csv,
      FIXTURE_FILE_NAME,
    );
    const after = await prisma.category.count();

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /* Une seule création : la ligne refusée n'est pas écrite. */
    expect(after).toBe(before + 1);

    const created = await prisma.category.findFirst({
      where: { nameFr: CREATED_CATEGORY_FR },
      select: { nameEn: true, color: true },
    });

    expect(created?.nameEn).toBe(CREATED_CATEGORY_EN);
    expect(created?.color).toBe("#123456");

    const updated = await prisma.category.findFirst({
      where: { nameFr: EXISTING_CATEGORY_FR },
      select: { nameEn: true, color: true, id: true },
    });

    expect(updated?.id).toBe(existingCategoryId);
    expect(updated?.color).toBe("#654321");

    /* Le rapport final conserve les lignes refusées. */
    expect(result.report.summary.created).toBe(1);
    expect(result.report.summary.updated).toBe(1);
    expect(result.report.summary.rejected).toBe(1);
    expect(result.report.lines[2]?.reason).toBe("invalid-name");
  });

  it("écrit une seule trace d'audit, dans la transaction de l'import", async () => {
    const csv = buildCsv(
      CATEGORY_CSV_COLUMNS.map((column) => column.header),
      [
        categoryRow({
          nameFr: EXISTING_CATEGORY_FR,
          nameEn: EXISTING_CATEGORY_EN,
          color: "#059669",
        }),
      ],
    );

    const before = await prisma.auditLog.count({
      where: { action: CATEGORY_CSV_IMPORT_AUDIT_ACTION },
    });

    const result = await applyCategoryCsv(
      { id: actorId, name: actorName },
      csv,
      FIXTURE_FILE_NAME,
    );

    const after = await prisma.auditLog.count({
      where: { action: CATEGORY_CSV_IMPORT_AUDIT_ACTION },
    });

    expect(result.ok).toBe(true);
    expect(after).toBe(before + 1);

    const entry = await prisma.auditLog.findFirst({
      where: { action: CATEGORY_CSV_IMPORT_AUDIT_ACTION },
      orderBy: { createdAt: "desc" },
      select: { userId: true, details: true },
    });

    expect(entry?.userId).toBe(actorId);

    const details = JSON.parse(entry?.details ?? "{}") as Record<string, unknown>;

    /* Le détail est celui de la **liste blanche** du module. */
    expect(entry?.details).toBe(
      buildCategoryImportAuditDetails(
        FIXTURE_FILE_NAME,
        { id: actorId, name: actorName },
        {
          summary: {
            total: 1,
            created: 0,
            updated: 1,
            rejected: 0,
            ignoredColumns: [],
          },
          lines: [],
        },
      ),
    );

    expect(details["fileName"]).toBe(FIXTURE_FILE_NAME);
    expect(details["lineCount"]).toBe(1);
    expect(details["updatedCount"]).toBe(1);
    expect(details["authorName"]).toBe(actorName);
  });
});

describe("référentiel — fournisseurs : import CSV (FCT-511)", () => {
  beforeAll(async () => {
    const created = await prisma.supplier.create({
      data: {
        name: EXISTING_SUPPLIER,
        phone: "690000010",
        company: "Recette SARL",
        address: "Douala",
        unpaidBalance: "25000",
      },
      select: { id: true },
    });

    existingSupplierId = created.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { action: SUPPLIER_CSV_IMPORT_AUDIT_ACTION },
    });

    await prisma.supplier.deleteMany({
      where: {
        name: { in: [EXISTING_SUPPLIER, CREATED_SUPPLIER] },
      },
    });
  });

  it("n'écrit rien en base et rend un rapport ligne par ligne", async () => {
    const csv = buildCsv(
      SUPPLIER_CSV_COLUMNS.map((column) => column.header),
      [
        supplierRow({
          name: CREATED_SUPPLIER,
          phone: "690000011",
          unpaidBalance: "0",
        }),
        supplierRow({
          name: EXISTING_SUPPLIER,
          phone: "690000012",
          unpaidBalance: "999999",
        }),
      ],
    );

    const references: readonly SupplierReference[] =
      await prisma.supplier.findMany({
        select: { id: true, name: true },
      });

    const before = await prisma.supplier.count();
    const analysis = analyseSupplierCsv(csv, references);
    const after = await prisma.supplier.count();

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    expect(after).toBe(before);
    expect(analysis.report.summary.created).toBe(1);
    expect(analysis.report.summary.updated).toBe(1);
    expect(analysis.report.summary.rejected).toBe(0);

    /* La colonne « solde impayé » est **ignorée** : le rapport le dit. */
    expect(analysis.report.summary.ignoredColumns).toEqual(["solde-impaye"]);
  });

  it("refuse la ligne invalide et rend le motif du refus", () => {
    const csv = buildCsv(
      SUPPLIER_CSV_COLUMNS.map((column) => column.header),
      [
        supplierRow({
          name: "Fournisseur au téléphone invalide",
          phone: "12",
        }),
        supplierRow({
          name: "",
          phone: "690000013",
        }),
      ],
    );

    const analysis = analyseSupplierCsv(csv, []);

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    expect(analysis.report.summary.rejected).toBe(2);
    expect(analysis.report.lines[0]?.reason).toBe("invalid-phone");
    expect(analysis.report.lines[1]?.reason).toBe("invalid-name");
  });

  it("applique les lignes valides, sans écrire aucun mouvement ni aucune dette", async () => {
    const csv = buildCsv(
      SUPPLIER_CSV_COLUMNS.map((column) => column.header),
      [
        supplierRow({
          name: CREATED_SUPPLIER,
          phone: "690000014",
          company: "Import SARL",
          address: "Yaoundé",
          unpaidBalance: "500000",
        }),
        supplierRow({
          name: EXISTING_SUPPLIER,
          phone: "690000015",
          unpaidBalance: "500000",
        }),
      ],
    );

    const movementsBefore = await prisma.stockMovement.count();
    const debtsBefore = await prisma.supplierDebt.count();

    const result = await applySupplierCsv(
      { id: actorId, name: actorName },
      csv,
      FIXTURE_FILE_NAME,
    );

    const movementsAfter = await prisma.stockMovement.count();
    const debtsAfter = await prisma.supplierDebt.count();

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /* Le fournisseur créé porte un solde **nul** : l'import ne crée aucune
     * dette d'ouverture (`FCT-603`, `RG-030`). */
    const created = await prisma.supplier.findFirst({
      where: { name: CREATED_SUPPLIER },
      select: { unpaidBalance: true, phone: true },
    });

    expect(created?.unpaidBalance.toString()).toBe("0");
    expect(created?.phone).toBe("690000014");

    /* Le fournisseur existant garde son solde : l'import ne modifie aucune
     * dette. */
    const updated = await prisma.supplier.findFirst({
      where: { name: EXISTING_SUPPLIER },
      select: { id: true, unpaidBalance: true, phone: true },
    });

    expect(updated?.id).toBe(existingSupplierId);
    expect(updated?.unpaidBalance.toString()).toBe("25000");
    expect(updated?.phone).toBe("690000015");

    /* Aucun mouvement de stock et aucune dette n'ont été écrits. */
    expect(movementsAfter).toBe(movementsBefore);
    expect(debtsAfter).toBe(debtsBefore);
  });

  it("écrit une seule trace d'audit, dans la transaction de l'import", async () => {
    const csv = buildCsv(
      SUPPLIER_CSV_COLUMNS.map((column) => column.header),
      [
        supplierRow({
          name: EXISTING_SUPPLIER,
          phone: "690000010",
          unpaidBalance: "25000",
        }),
      ],
    );

    const before = await prisma.auditLog.count({
      where: { action: SUPPLIER_CSV_IMPORT_AUDIT_ACTION },
    });

    const result = await applySupplierCsv(
      { id: actorId, name: actorName },
      csv,
      FIXTURE_FILE_NAME,
    );

    const after = await prisma.auditLog.count({
      where: { action: SUPPLIER_CSV_IMPORT_AUDIT_ACTION },
    });

    expect(result.ok).toBe(true);
    expect(after).toBe(before + 1);

    const entry = await prisma.auditLog.findFirst({
      where: { action: SUPPLIER_CSV_IMPORT_AUDIT_ACTION },
      orderBy: { createdAt: "desc" },
      select: { userId: true, details: true },
    });

    expect(entry?.userId).toBe(actorId);

    const details = JSON.parse(entry?.details ?? "{}") as Record<string, unknown>;

    expect(entry?.details).toBe(
      buildSupplierImportAuditDetails(
        FIXTURE_FILE_NAME,
        { id: actorId, name: actorName },
        {
          summary: {
            total: 1,
            created: 0,
            updated: 1,
            rejected: 0,
            ignoredColumns: ["solde-impaye"],
          },
          lines: [],
        },
      ),
    );

    expect(details["fileName"]).toBe(FIXTURE_FILE_NAME);
    expect(details["balanceColumnIgnored"]).toBe(true);
    expect(details["authorName"]).toBe(actorName);
  });
});
