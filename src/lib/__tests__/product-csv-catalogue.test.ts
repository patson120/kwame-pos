import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { PRODUCT_CSV_COLUMNS } from "@/server/stock/product-csv";
import {
  analyseCatalogueCsv,
  analyseProductCatalogueCsv,
  applyProductCatalogueCsv,
  buildCatalogueImportAuditDetails,
  loadCatalogueReferences,
  PRODUCT_CSV_IMPORT_AUDIT_ACTION,
} from "@/server/stock/product-csv-import";
import {
  buildProductCatalogueCsv,
  toProductCatalogueCsvFields,
  toProductCatalogueCsvRow,
  type ProductCatalogueCsvRow,
} from "@/server/stock/product-csv-export";

/**
 * Preuve de l'**import / export CSV** du catalogue produit — `FCT-508`,
 * `FCT-509`, `FCT-502`, `RG-001`, `RG-014`, `SEC-01`.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | L'**export** produit un document CSV dont l'**en-tête est stable** et dont le contenu suit l'**ordre documenté** des colonnes |
 * | (b) | L'**analyse** d'un CSV **valide** n'**écrit rien** en base (dry-run) et rend un rapport **ligne par ligne** |
 * | (c) | L'**analyse** d'un CSV **invalide** refuse **la ligne** et rend **le motif** du refus |
 * | (d) | L'**application** écrit les lignes valides **et rien d'autre** (upsert par code-barres : création **et** mise à jour) |
 * | (e) | L'import n'écrit **aucun mouvement de stock** et **ignore** la colonne de stock |
 * | (f) | L'import écrit **une** trace `AuditLog`, **dans la transaction** de l'écriture (`SEC-01`) |
 *
 * ## Méthode
 *
 * Les preuves s'appuient sur l'**exécution** des fonctions de domaine
 * (`buildProductCatalogueCsv`, `analyseProductCatalogueCsv`,
 * `applyProductCatalogueCsv`) et sur des **comptages** lus en base : le
 * dry-run est vérifié par le **nombre de produits** avant et après, l'absence
 * de mouvement par le **nombre de mouvements de stock**, et la trace
 * d'audit par le **nombre d'entrées** portant l'action de l'import.
 *
 * ## Fixtures et nettoyage
 *
 * Les produits de recette sont créés pour l'occasion (jamais sur les produits
 * du seed) et supprimés en fin de fichier, traces d'audit comprises. La base
 * reste donc conforme au §14 du CDC — contrôle vérifié par `npm run
 * db:verify`.
 */

/** Préfixe des codes-barres des produits de recette. */
const FIXTURE_BARCODE_PREFIX = "999000777";

/** Code-barres du produit de recette **déjà** dans le catalogue. */
const EXISTING_BARCODE = `${FIXTURE_BARCODE_PREFIX}0001`;

/** Code-barres du produit de recette **créé** par l'import. */
const CREATED_BARCODE = `${FIXTURE_BARCODE_PREFIX}0002`;

/** Code-barres du produit de recette **refusé** par l'import. */
const REJECTED_BARCODE = `${FIXTURE_BARCODE_PREFIX}0003`;

/** Prix d'achat du produit de recette. */
const FIXTURE_COST_PRICE = "1000";

/** Prix de vente du produit de recette. */
const FIXTURE_SELL_PRICE = "1500";

/** Nom du fichier de recette (présent dans la trace d'audit). */
const FIXTURE_FILE_NAME = "catalogue-recette.csv";

/** Catégorie de recette (nom français). */
let categoryName = "";

/** Catégorie de recette (identifiant). */
let categoryId = "";

/** Auteur de recette (identifiant d'un compte réel). */
let actorId = "";

/** Nom de l'auteur de recette. */
let actorName = "";

/**
 * Construit un document CSV à partir des colonnes canoniques.
 *
 * @param rows Lignes de données (dans l'ordre des colonnes canoniques).
 * @returns Le contenu du fichier.
 */
function buildCsv(rows: readonly (readonly string[])[]): string {
  const header = PRODUCT_CSV_COLUMNS.map((column) => column.header).join(";");

  return [header, ...rows.map((row) => row.join(";"))].join("\r\n") + "\r\n";
}

/**
 * Construit une ligne CSV de produit, dans l'ordre des colonnes
 * canoniques.
 *
 * @param overrides Valeurs à remplacer, par clé de colonne.
 * @returns La ligne.
 */
function buildRow(
  overrides: Partial<Record<(typeof PRODUCT_CSV_COLUMNS)[number]["key"], string>> = {},
): readonly string[] {
  const values: Record<string, string> = {
    name: "",
    barcode: "",
    category: "",
    unit: "sac",
    costPrice: FIXTURE_COST_PRICE,
    sellPrice: FIXTURE_SELL_PRICE,
    wholesalePrice: "",
    wholesaleMinQty: "",
    alertThreshold: "5",
    supplier: "",
    stock: "",
    isParentPack: "0",
    childProduct: "",
    packSize: "",
  };

  for (const [key, value] of Object.entries(overrides)) {
    values[key] = value;
  }

  return PRODUCT_CSV_COLUMNS.map((column) => values[column.key] ?? "");
}

describe("catalogue produit — export CSV (FCT-509, RG-014)", () => {
  it("produit un en-tête stable et un contenu qui suit l'ordre des colonnes", () => {
    const row: ProductCatalogueCsvRow = {
      name: "Riz Dinor 5kg",
      barcode: "6134001234501",
      categoryLabel: "Épicerie",
      unit: "sac",
      costPrice: "3200.00",
      sellPrice: "3800.00",
      wholesalePrice: null,
      wholesaleMinQty: 10,
      alertThreshold: 5,
      supplierName: "Grossiste SA",
      currentStock: 12,
      isParentPack: false,
      childReference: null,
      packSize: null,
    };

    const file = buildProductCatalogueCsv([row], "2026-12-28");
    const lines = file.content.split("\r\n");

    expect(file.filename).toBe("kwame-catalogue-produits-2026-12-28.csv");

    /* Le BOM UTF-8, le séparateur point-virgule et les fins de ligne CRLF. */
    expect(file.content.startsWith("\uFEFF")).toBe(true);
    expect(lines[0]).toBe(
      "\uFEFFnom;code-barres;categorie;unite;prix-achat;prix-vente;prix-gros;seuil-gros;seuil-alerte;fournisseur;stock;carton-parent;produit-detail;taille-pack",
    );

    /* Le contenu suit l'ordre documenté des colonnes. */
    expect(lines[1]).toBe(
      "Riz Dinor 5kg;6134001234501;Épicerie;sac;3\u00A0200;3\u00A0800;;10;5;Grossiste SA;12;0;;",
    );

    /* Le montant est formaté, jamais un Float brut. */
    expect(toProductCatalogueCsvFields(row)[4]).toBe("3\u00A0200");
  });

  it("échappe les valeurs qui contiennent le séparateur ou un guillemet", () => {
    const row: ProductCatalogueCsvRow = {
      name: 'Riz "grand"; 5kg',
      barcode: null,
      categoryLabel: "Épicerie",
      unit: "sac",
      costPrice: "3200.00",
      sellPrice: "3800.00",
      wholesalePrice: null,
      wholesaleMinQty: null,
      alertThreshold: 5,
      supplierName: null,
      currentStock: 0,
      isParentPack: false,
      childReference: null,
      packSize: null,
    };

    const file = buildProductCatalogueCsv([row], "2026-12-28");
    const lines = file.content.split("\r\n");

    expect(lines[1]).toBe(
      '"Riz ""grand""; 5kg";;Épicerie;sac;3\u00A0200;3\u00A0800;;;5;;0;0;;',
    );
  });
});

describe("catalogue produit — analyse CSV sans écriture (FCT-508)", () => {
  beforeAll(async () => {
    const category = await prisma.category.findFirst({
      orderBy: { nameFr: "asc" },
      select: { id: true, nameFr: true },
    });

    categoryName = category?.nameFr ?? "";
    categoryId = category?.id ?? "";

    const user = await prisma.user.findFirst({
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    });

    actorId = user?.id ?? "";
    actorName = user?.name ?? "";

    await prisma.product.create({
      data: {
        name: "Produit de recette",
        barcode: EXISTING_BARCODE,
        category: { connect: { id: categoryId } },
        unit: "sac",
        costPrice: FIXTURE_COST_PRICE,
        sellPrice: FIXTURE_SELL_PRICE,
        alertThreshold: 5,
      },
    });
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { action: PRODUCT_CSV_IMPORT_AUDIT_ACTION },
    });

    await prisma.product.deleteMany({
      where: { barcode: { startsWith: FIXTURE_BARCODE_PREFIX } },
    });
  });

  it("n'écrit rien en base et rend un rapport ligne par ligne", async () => {
    const csv = buildCsv([
      buildRow({
        name: "Produit créé par l'import",
        barcode: CREATED_BARCODE,
        category: categoryName,
      }),
      buildRow({
        name: "Produit mis à jour",
        barcode: EXISTING_BARCODE,
        category: categoryName,
        sellPrice: "1700",
      }),
    ]);

    const before = await prisma.product.count();
    const analysis = await analyseProductCatalogueCsv(csv);
    const after = await prisma.product.count();

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    /* Le dry-run n'écrit rien : le nombre de produits est inchangé. */
    expect(after).toBe(before);
    expect(analysis.report.summary).toEqual({
      total: 2,
      created: 1,
      updated: 1,
      rejected: 0,
      stockColumnIgnored: true,
    });

    /* Le rapport est ligne par ligne, et l'état de chaque ligne est nommé. */
    expect(analysis.report.lines).toHaveLength(2);
    expect(analysis.report.lines[0]).toEqual({
      line: 2,
      name: "Produit créé par l'import",
      barcode: CREATED_BARCODE,
      status: "created",
      reason: null,
    });
    expect(analysis.report.lines[1]?.status).toBe("updated");
  });

  it("refuse la ligne invalide et rend le motif du refus", async () => {
    const csv = buildCsv([
      buildRow({
        name: "Produit au prix invalide",
        barcode: REJECTED_BARCODE,
        category: categoryName,
        sellPrice: "abc",
      }),
      buildRow({
        name: "Produit de catégorie inconnue",
        barcode: `${FIXTURE_BARCODE_PREFIX}0004`,
        category: "Catégorie qui n'existe pas",
      }),
    ]);

    const analysis = await analyseProductCatalogueCsv(csv);

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    expect(analysis.report.summary.rejected).toBe(2);
    expect(analysis.report.lines[0]?.status).toBe("rejected");
    expect(analysis.report.lines[0]?.reason).toBe("invalid-sell-price");
    expect(analysis.report.lines[1]?.reason).toBe("invalid-category");
  });

  it("applique les lignes valides et rien d'autre (upsert par code-barres)", async () => {
    const csv = buildCsv([
      buildRow({
        name: "Produit créé par l'import",
        barcode: CREATED_BARCODE,
        category: categoryName,
      }),
      buildRow({
        name: "Produit mis à jour",
        barcode: EXISTING_BARCODE,
        category: categoryName,
        sellPrice: "1700",
      }),
      buildRow({
        name: "Produit refusé",
        barcode: REJECTED_BARCODE,
        category: categoryName,
        sellPrice: "abc",
      }),
    ]);

    const before = await prisma.product.count();
    const result = await applyProductCatalogueCsv(
      { id: actorId, name: actorName },
      csv,
      FIXTURE_FILE_NAME,
    );
    const after = await prisma.product.count();

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /* Une seule création : la ligne refusée n'est pas écrite. */
    expect(after).toBe(before + 1);

    const created = await prisma.product.findUnique({
      where: { barcode: CREATED_BARCODE },
      select: { name: true, sellPrice: true, currentStock: true },
    });

    expect(created?.name).toBe("Produit créé par l'import");
    expect(created?.sellPrice.toString()).toBe("1500");

    const updated = await prisma.product.findUnique({
      where: { barcode: EXISTING_BARCODE },
      select: { name: true, sellPrice: true },
    });

    expect(updated?.name).toBe("Produit mis à jour");
    expect(updated?.sellPrice.toString()).toBe("1700");

    /* La ligne refusée n'a produit aucun produit. */
    const rejected = await prisma.product.findUnique({
      where: { barcode: REJECTED_BARCODE },
      select: { id: true },
    });

    expect(rejected).toBeNull();

    /* Le rapport final conserve les lignes refusées. */
    expect(result.report.summary.created).toBe(1);
    expect(result.report.summary.updated).toBe(1);
    expect(result.report.summary.rejected).toBe(1);
    expect(result.report.lines[2]?.reason).toBe("invalid-sell-price");
  });

  it("ignore la colonne de stock et n'écrit aucun mouvement de stock", async () => {
    const barcode = `${FIXTURE_BARCODE_PREFIX}0005`;
    const csv = buildCsv([
      buildRow({
        name: "Produit avec un stock dans le fichier",
        barcode,
        category: categoryName,
        stock: "99",
      }),
    ]);

    const movementsBefore = await prisma.stockMovement.count();
    const result = await applyProductCatalogueCsv(
      { id: actorId, name: actorName },
      csv,
      FIXTURE_FILE_NAME,
    );
    const movementsAfter = await prisma.stockMovement.count();

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /* La colonne « stock » est signalée comme ignorée… */
    expect(result.report.summary.stockColumnIgnored).toBe(true);

    /* … et le stock du produit créé reste nul : le stock est un mouvement. */
    const created = await prisma.product.findUnique({
      where: { barcode },
      select: { currentStock: true },
    });

    expect(created?.currentStock).toBe(0);

    /* Aucun mouvement de stock n'a été écrit. */
    expect(movementsAfter).toBe(movementsBefore);
  });

  it("écrit une seule trace d'audit, dans la transaction de l'import", async () => {
    const barcode = `${FIXTURE_BARCODE_PREFIX}0006`;
    const csv = buildCsv([
      buildRow({
        name: "Produit tracé",
        barcode,
        category: categoryName,
      }),
    ]);

    const before = await prisma.auditLog.count({
      where: { action: PRODUCT_CSV_IMPORT_AUDIT_ACTION },
    });

    const result = await applyProductCatalogueCsv(
      { id: actorId, name: actorName },
      csv,
      FIXTURE_FILE_NAME,
    );

    const after = await prisma.auditLog.count({
      where: { action: PRODUCT_CSV_IMPORT_AUDIT_ACTION },
    });

    expect(result.ok).toBe(true);
    expect(after).toBe(before + 1);

    const entry = await prisma.auditLog.findFirst({
      where: { action: PRODUCT_CSV_IMPORT_AUDIT_ACTION },
      orderBy: { createdAt: "desc" },
      select: { userId: true, details: true },
    });

    expect(entry?.userId).toBe(actorId);

    const details = JSON.parse(entry?.details ?? "{}") as Record<string, unknown>;

    /* Le détail est celui de la **liste blanche** du module. */
    expect(entry?.details).toBe(
      buildCatalogueImportAuditDetails(
        FIXTURE_FILE_NAME,
        { id: actorId, name: actorName },
        {
          summary: {
            total: 1,
            created: 1,
            updated: 0,
            rejected: 0,
            stockColumnIgnored: true,
          },
          lines: [],
        },
      ),
    );

    expect(details["fileName"]).toBe(FIXTURE_FILE_NAME);
    expect(details["lineCount"]).toBe(1);
    expect(details["createdCount"]).toBe(1);
    expect(details["updatedCount"]).toBe(0);
    expect(details["rejectedCount"]).toBe(0);
    expect(details["authorName"]).toBe(actorName);
  });

  it("relie un carton à un détail créé par le même import", async () => {
    const packBarcode = `${FIXTURE_BARCODE_PREFIX}0008`;
    const childBarcode = `${FIXTURE_BARCODE_PREFIX}0009`;
    const csv = buildCsv([
      buildRow({
        name: "Carton de recette",
        barcode: packBarcode,
        category: categoryName,
        isParentPack: "1",
        childProduct: childBarcode,
        packSize: "12",
      }),
      buildRow({
        name: "Détail de recette",
        barcode: childBarcode,
        category: categoryName,
      }),
    ]);

    const result = await applyProductCatalogueCsv(
      { id: actorId, name: actorName },
      csv,
      FIXTURE_FILE_NAME,
    );

    expect(result.ok).toBe(true);

    const child = await prisma.product.findUnique({
      where: { barcode: childBarcode },
      select: { id: true },
    });

    const pack = await prisma.product.findUnique({
      where: { barcode: packBarcode },
      select: { childProductId: true, packSize: true, isParentPack: true },
    });

    expect(child).not.toBeNull();
    expect(pack?.childProductId).toBe(child?.id);
    expect(pack?.packSize).toBe(12);
    expect(pack?.isParentPack).toBe(true);
  });

  it("réimporte son propre export sans modifier le produit (aller-retour)", async () => {
    const product = await prisma.product.findUnique({
      where: { barcode: EXISTING_BARCODE },
      include: {
        category: { select: { nameFr: true, nameEn: true } },
        supplier: { select: { name: true } },
        childProduct: { select: { name: true, barcode: true } },
      },
    });

    expect(product).not.toBeNull();

    if (product === null) {
      return;
    }

    const file = buildProductCatalogueCsv(
      [toProductCatalogueCsvRow(product, "fr")],
      "2026-12-28",
    );

    const result = await applyProductCatalogueCsv(
      { id: actorId, name: actorName },
      file.content,
      "aller-retour.csv",
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /* L'export est réimportable : une mise à jour, aucune création. */
    expect(result.report.summary.created).toBe(0);
    expect(result.report.summary.updated).toBe(1);
    expect(result.report.summary.rejected).toBe(0);

    const unchanged = await prisma.product.findUnique({
      where: { barcode: EXISTING_BARCODE },
      select: { name: true, sellPrice: true, unit: true, alertThreshold: true },
    });

    /* Le produit est **inchangé** : l'export est le miroir du catalogue. */
    expect(unchanged?.name).toBe(product.name);
    expect(unchanged?.sellPrice.toString()).toBe(product.sellPrice.toString());
    expect(unchanged?.unit).toBe(product.unit);
    expect(unchanged?.alertThreshold).toBe(5);
  });

  it("préserve les champs que le fichier ne nomme pas", async () => {
    const packBarcode = `${FIXTURE_BARCODE_PREFIX}0010`;
    const child = await prisma.product.findUnique({
      where: { barcode: EXISTING_BARCODE },
      select: { id: true },
    });

    expect(child).not.toBeNull();

    if (child === null) {
      return;
    }

    await prisma.product.create({
      data: {
        name: "Carton préservé",
        barcode: packBarcode,
        category: { connect: { id: categoryId } },
        unit: "carton",
        costPrice: FIXTURE_COST_PRICE,
        sellPrice: FIXTURE_SELL_PRICE,
        alertThreshold: 5,
        isParentPack: true,
        childProduct: { connect: { id: child.id } },
        packSize: 12,
      },
    });

    /* Un fichier **minimal** : il ne parle ni du carton, ni du fournisseur. */
    const csv = [
      "nom;code-barres;categorie;prix-achat;prix-vente;seuil-alerte",
      `Carton préservé;${packBarcode};${categoryName};${FIXTURE_COST_PRICE};${FIXTURE_SELL_PRICE};5`,
    ].join("\r\n");

    const result = await applyProductCatalogueCsv(
      { id: actorId, name: actorName },
      csv,
      "minimal.csv",
    );

    expect(result.ok).toBe(true);

    const pack = await prisma.product.findUnique({
      where: { barcode: packBarcode },
      select: { isParentPack: true, childProductId: true, packSize: true },
    });

    /* La relation carton → détail n'est pas retirée par un fichier muet. */
    expect(pack?.isParentPack).toBe(true);
    expect(pack?.childProductId).toBe(child.id);
    expect(pack?.packSize).toBe(12);
  });

  it("refuse un fichier dont une colonne obligatoire est absente", async () => {
    const csv = "nom;code-barres\r\nProduit;12345678\r\n";
    const analysis = await analyseProductCatalogueCsv(csv);

    expect(analysis.ok).toBe(false);

    if (analysis.ok) {
      return;
    }

    expect(analysis.code).toBe("missing-column");
    expect(analysis.missingColumns).toContain("categorie");
  });

  it("analyse un fichier sans l'écrire (analyse pure)", async () => {
    const references = await loadCatalogueReferences(prisma);
    const csv = buildCsv([
      buildRow({
        name: "Produit analysé",
        barcode: `${FIXTURE_BARCODE_PREFIX}0007`,
        category: categoryName,
      }),
    ]);

    const before = await prisma.product.count();
    const analysis = analyseCatalogueCsv(csv, references);
    const after = await prisma.product.count();

    expect(after).toBe(before);
    expect(references.products.length).toBeGreaterThan(0);
    expect(analysis.ok).toBe(true);
  });
});
