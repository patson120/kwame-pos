import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

import {
  PRODUCT_CSV_DEFAULT_UNIT,
  PRODUCT_CSV_MAX_BYTES,
  PRODUCT_CSV_MAX_LINES,
  parseProductCsv,
  parseProductCsvBoolean,
  resolveProductCsvMapping,
  type CatalogueImportLineReport,
  type CatalogueImportLineStatus,
  type CatalogueImportReport,
  type ProductCsvColumnKey,
  type ProductCsvFileErrorCode,
  type ProductCsvLineErrorCode,
} from "./product-csv";
import {
  validateProductInput,
  type NormalizedProductInput,
  type RawProductInput,
} from "./product-validation";

/**
 * **Import CSV** du catalogue produit — `FCT-508`, `FCT-502`, `RG-001`,
 * `SEC-01`.
 *
 * ## Le parcours est en **deux temps**
 *
 * 1. **Analyse** (`analyseCatalogueCsv`) : le fichier est lu et **rien** n'est
 *    écrit. Le rapport rendu ligne par ligne indique, pour chaque ligne, son
 *    état (créée, mise à jour) ou son **motif de refus** ;
 * 2. **Application** (`applyProductCatalogueCsv`) : les lignes valides sont
 *    écrites **en une seule transaction** (`RG-001`, `NFR-03`), et **une**
 *    trace `AuditLog` est écrite **dans cette transaction** (`SEC-01`).
 *
 * L'application **relit** et **revalide** le fichier : l'analyse n'est jamais
 * une autorisation, seulement un rapport.
 *
 * ## L'import est un **upsert par code-barres**
 *
 * Un code-barres existant → **mise à jour** ; un code-barres nouveau →
 * **création**. Le code-barres est donc **obligatoire** : sans lui, la ligne
 * est refusée — l'import n'a pas d'autre clé.
 *
 * ## La validation est **celle du formulaire produit** (`FCT-502`)
 *
 * Chaque ligne passe par `validateProductInput()` : l'import ne dispose
 * d'aucun chemin de validation plus laxiste. Les contrôles **référentiels**
 * (catégorie inconnue, fournisseur inconnu, détail introuvable ou ambigu)
 * complètent cette validation — ils portent sur des données que le
 * formulaire choisit dans des listes, et que le fichier **nome**.
 *
 * ## Le stock n'est **jamais** importé
 *
 * Le stock entre par un **mouvement** (`FCT-504`, `FCT-505`) : la colonne
 * `stock` du fichier est **ignorée**, et le rapport le dit. Aucun mouvement
 * n'est écrit par l'import, et le stock d'un produit existant n'est jamais
 * modifié.
 */

/** Action d'audit tracée par l'import du catalogue — `SEC-01`. */
export const PRODUCT_CSV_IMPORT_AUDIT_ACTION = "PRODUCT_CSV_IMPORT";

/** Auteur de l'import du catalogue. */
export interface CatalogueImportActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/** Catégorie lue en base (référence de l'import). */
export interface CatalogueCategoryReference {
  /** Identifiant de la catégorie. */
  readonly id: string;
  /** Libellé français. */
  readonly nameFr: string;
  /** Libellé anglais. */
  readonly nameEn: string;
}

/** Fournisseur lu en base (référence de l'import). */
export interface CatalogueSupplierReference {
  /** Identifiant du fournisseur. */
  readonly id: string;
  /** Nom du fournisseur. */
  readonly name: string;
}

/** Produit lu en base (référence de l'import). */
export interface CatalogueProductReference {
  /** Identifiant du produit. */
  readonly id: string;
  /** Nom du produit, tel que stocké. */
  readonly name: string;
  /** Code-barres (`null` si absent). */
  readonly barcode: string | null;
  /** `true` si le produit est un carton parent. */
  readonly isParentPack: boolean;
  /** Identifiants des cartons parents qui pointent vers ce produit. */
  readonly parentPackIds: readonly string[];
}

/** Références du catalogue lues pour l'analyse d'un fichier. */
export interface CatalogueReferences {
  /** Catégories du catalogue. */
  readonly categories: readonly CatalogueCategoryReference[];
  /** Fournisseurs du catalogue. */
  readonly suppliers: readonly CatalogueSupplierReference[];
  /** Produits du catalogue. */
  readonly products: readonly CatalogueProductReference[];
}

/**
 * Données d'une ligne acceptée, prêtes à être écrites.
 *
 * Ce type est **interne** au module : il porte des `Decimal` et n'est donc
 * jamais renvoyé à l'interface (qui ne reçoit que le rapport, sérialisable).
 */
export interface CatalogueImportPayload {
  /** Numéro de la ligne dans le fichier. */
  readonly line: number;
  /** Code-barres de la ligne (clé de l'upsert). */
  readonly barcode: string;
  /** État de la ligne (`created` ou `updated`). */
  readonly status: Exclude<CatalogueImportLineStatus, "rejected">;
  /** Identifiant du produit existant (`null` en création). */
  readonly existingId: string | null;
  /** Données produit validées. */
  readonly values: NormalizedProductInput;
  /** Fournisseur résolu (`null` si le fichier n'en nomme aucun). */
  readonly supplierId: string | null;
  /** `true` si le fichier portait une colonne « fournisseur ». */
  readonly hasSupplierColumn: boolean;
  /** `true` si le fichier portait une colonne « unite ». */
  readonly hasUnitColumn: boolean;
  /** `true` si le fichier parlait du **prix de gros** (l'un ou l'autre). */
  readonly hasWholesaleColumn: boolean;
  /** `true` si le fichier portait une colonne « carton-parent ». */
  readonly hasPackColumn: boolean;
  /** Identifiant du produit détail (`null` si le détail est créé par l'import). */
  readonly childId: string | null;
  /** Code-barres du détail créé par le présent import (`null` sinon). */
  readonly deferredChildBarcode: string | null;
}

/** Résultat de l'analyse d'un fichier d'import. */
export type CatalogueAnalysisResult =
  | {
      readonly ok: true;
      /** Rapport ligne par ligne. */
      readonly report: CatalogueImportReport;
      /** Données prêtes à être écrites (une par ligne acceptée). */
      readonly payloads: readonly CatalogueImportPayload[];
    }
  | {
      readonly ok: false;
      /** Motif du refus du fichier entier. */
      readonly code: ProductCsvFileErrorCode;
      /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
      readonly missingColumns: readonly string[];
    };

/** Résultat de l'application d'un fichier d'import. */
export type CatalogueApplyResult =
  | {
      readonly ok: true;
      /** Rapport final (les lignes refusées y restent listées). */
      readonly report: CatalogueImportReport;
    }
  | {
      readonly ok: false;
      /** Motif du refus. */
      readonly code: ProductCsvFileErrorCode;
      /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
      readonly missingColumns: readonly string[];
    };

/**
 * Charge les **références** du catalogue (catégories, fournisseurs,
 * produits).
 *
 * @param client Client Prisma (transaction ou client simple).
 * @returns Les références.
 */
export async function loadCatalogueReferences(
  client: Prisma.TransactionClient,
): Promise<CatalogueReferences> {
  const [categories, suppliers, products] = await Promise.all([
    client.category.findMany({
      select: { id: true, nameFr: true, nameEn: true },
    }),
    client.supplier.findMany({ select: { id: true, name: true } }),
    client.product.findMany({
      select: {
        id: true,
        name: true,
        barcode: true,
        isParentPack: true,
        parentPacks: { select: { id: true } },
      },
    }),
  ]);

  return {
    categories,
    suppliers,
    products: products.map((product) => ({
      id: product.id,
      name: product.name,
      barcode: product.barcode,
      isParentPack: product.isParentPack,
      parentPackIds: product.parentPacks.map((parent) => parent.id),
    })),
  };
}

/**
 * Normalise un libellé pour une recherche insensible à la casse et aux
 * espaces superflus.
 *
 * @param value Libellé lu.
 * @returns Le libellé normalisé.
 */
function normaliseLabel(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Index des références du catalogue, pour une recherche rapide.
 */
interface CatalogueIndex {
  /** Produits par code-barres. */
  readonly byBarcode: Map<string, CatalogueProductReference>;
  /** Produits par nom normalisé. */
  readonly byName: Map<string, CatalogueProductReference[]>;
  /** Catégories par libellé normalisé. */
  readonly byCategoryLabel: Map<string, CatalogueCategoryReference[]>;
  /** Fournisseurs par nom normalisé. */
  readonly bySupplierName: Map<string, CatalogueSupplierReference>;
}

/**
 * Construit l'index des références du catalogue.
 *
 * @param references Références lues en base.
 * @returns L'index.
 */
function buildCatalogueIndex(
  references: CatalogueReferences,
): CatalogueIndex {
  const byBarcode = new Map<string, CatalogueProductReference>();
  const byName = new Map<string, CatalogueProductReference[]>();
  const byCategoryLabel = new Map<string, CatalogueCategoryReference[]>();
  const bySupplierName = new Map<string, CatalogueSupplierReference>();

  for (const product of references.products) {
    if (product.barcode !== null) {
      byBarcode.set(product.barcode, product);
    }

    const nameKey = normaliseLabel(product.name);
    const sameName = byName.get(nameKey);

    if (sameName === undefined) {
      byName.set(nameKey, [product]);
    } else {
      sameName.push(product);
    }
  }

  for (const category of references.categories) {
    for (const label of [category.nameFr, category.nameEn]) {
      const key = normaliseLabel(label);
      const sameLabel = byCategoryLabel.get(key);

      if (sameLabel === undefined) {
        byCategoryLabel.set(key, [category]);
      } else if (!sameLabel.some((entry) => entry.id === category.id)) {
        sameLabel.push(category);
      }
    }
  }

  for (const supplier of references.suppliers) {
    bySupplierName.set(normaliseLabel(supplier.name), supplier);
  }

  return { byBarcode, byName, byCategoryLabel, bySupplierName };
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
  indexes: ReadonlyMap<ProductCsvColumnKey, number>,
  key: ProductCsvColumnKey,
): string {
  const index = indexes.get(key);

  if (index === undefined) {
    return "";
  }

  return cells[index] ?? "";
}

/**
 * Issue de la **première passe** d'analyse d'une ligne.
 *
 * | Variante | Signification |
 * | :--- | :--- |
 * | `rejected` | la ligne est refusée, son motif est connu |
 * | `accepted` | la ligne est valide au sens du formulaire produit |
 */
type RowOutcome =
  | {
      readonly kind: "rejected";
      readonly reason: ProductCsvLineErrorCode;
    }
  | {
      readonly kind: "accepted";
      /** Nom lu dans le fichier. */
      readonly name: string;
      /** Code-barres lu dans le fichier. */
      readonly barcode: string;
      /** Produit existant portant ce code-barres (`null` en création). */
      readonly existing: CatalogueProductReference | null;
      /** Données validées par le formulaire produit. */
      readonly values: NormalizedProductInput;
      /** Fournisseur résolu (`null` si le fichier n'en nomme aucun). */
      readonly supplierId: string | null;
      /** `true` si le fichier portait une colonne « fournisseur ». */
      readonly hasSupplierColumn: boolean;
      /** `true` si le fichier portait une colonne « unite ». */
      readonly hasUnitColumn: boolean;
      /** `true` si le fichier parlait du **prix de gros** (l'un ou l'autre). */
      readonly hasWholesaleColumn: boolean;
      /** `true` si le fichier portait une colonne « carton-parent ». */
      readonly hasPackColumn: boolean;
      /** Référence du produit détail lue dans le fichier. */
      readonly childReference: string;
      /** Saisie brute, pour une revalidation avec le détail résolu. */
      readonly raw: RawProductInput;
    };

/**
 * Analyse un fichier CSV de catalogue — **dry-run**, aucune écriture.
 *
 * ## Les deux passes
 *
 * 1. **Première passe** : chaque ligne est lue, sa catégorie et son
 *    fournisseur sont résolus, et elle est validée par
 *    `validateProductInput()` ;
 * 2. **Deuxième passe** : le **produit détail** de chaque carton est
 *    résolu. Cette passe ne peut pas précéder la première : un carton peut
 *    viser un produit **créé par le présent import**, et ce produit n'est
 *    connu qu'une fois la première passe terminée.
 *
 * @param text Contenu du fichier.
 * @param references Références du catalogue lues en base.
 * @returns Le rapport ligne par ligne et les données à écrire, ou le motif du
 *          refus du fichier.
 */
export function analyseCatalogueCsv(
  text: string,
  references: CatalogueReferences,
): CatalogueAnalysisResult {
  if (new TextEncoder().encode(text).length > PRODUCT_CSV_MAX_BYTES) {
    return { ok: false, code: "file-too-large", missingColumns: [] };
  }

  const parsed = parseProductCsv(text);

  if (!parsed.ok) {
    return { ok: false, code: parsed.code, missingColumns: [] };
  }

  if (parsed.rows.length > PRODUCT_CSV_MAX_LINES) {
    return { ok: false, code: "too-many-lines", missingColumns: [] };
  }

  const mapping = resolveProductCsvMapping(parsed.headers);

  if (!mapping.ok) {
    return {
      ok: false,
      code: "missing-column",
      missingColumns: mapping.missing,
    };
  }

  const index = buildCatalogueIndex(references);
  const stockColumnIgnored = mapping.indexes.has("stock");

  /** Première passe : état de chaque ligne. */
  const analysedRows = parsed.rows.map((cells) =>
    analyseRow(cells, parsed.headers.length, mapping.indexes, index),
  );

  /*
   * Un code-barres ne peut apparaître **qu'une fois** dans le fichier : la
   * clé de l'upsert serait ambiguë. La première occurrence est retenue, les
   * suivantes sont refusées.
   */
  const seenBarcodes = new Set<string>();
  const outcomes: RowOutcome[] = analysedRows.map((outcome) => {
    if (outcome.kind === "rejected") {
      return outcome;
    }

    if (seenBarcodes.has(outcome.barcode)) {
      return { kind: "rejected", reason: "duplicate-barcode" };
    }

    seenBarcodes.add(outcome.barcode);

    return outcome;
  });

  /** Positions des lignes du fichier, par code-barres. */
  const fileBarcodes = new Map<string, number>();
  /** Positions des lignes du fichier, par nom normalisé. */
  const fileNames = new Map<string, number>();

  outcomes.forEach((outcome, position) => {
    if (outcome.kind === "rejected") {
      return;
    }

    if (!fileBarcodes.has(outcome.barcode)) {
      fileBarcodes.set(outcome.barcode, position);
    }

    const nameKey = normaliseLabel(outcome.name);

    if (!fileNames.has(nameKey)) {
      fileNames.set(nameKey, position);
    }
  });

  /** Détails déjà attachés à un carton dans le présent fichier. */
  const attachedChildren = new Set<string>();
  /** Lignes résolues (résultat mémoïsé de la deuxième passe). */
  const resolvedRows = new Map<
    number,
    { readonly outcome: RowOutcome; readonly payload: CatalogueImportPayload | null }
  >();
  /** Lignes en cours de résolution (détection de cycle). */
  const visiting = new Set<number>();

  /**
   * Résout une ligne et son produit détail — **deuxième passe**.
   *
   * @param position Position de la ligne dans le fichier.
   * @returns L'issue de la ligne et les données à écrire.
   */
  function resolveRow(position: number): {
    readonly outcome: RowOutcome;
    readonly payload: CatalogueImportPayload | null;
  } {
    const cached = resolvedRows.get(position);

    if (cached !== undefined) {
      return cached;
    }

    const outcome = outcomes[position];

    if (outcome === undefined || outcome.kind === "rejected") {
      const refused: RowOutcome =
        outcome ?? { kind: "rejected", reason: "invalid-format" };
      const result = { outcome: refused, payload: null };

      resolvedRows.set(position, result);

      return result;
    }

    if (visiting.has(position)) {
      /* Cycle de détails : le lien ne peut pas être établi. */
      const result = {
        outcome: { kind: "rejected", reason: "invalid-child" } as RowOutcome,
        payload: null,
      };

      resolvedRows.set(position, result);

      return result;
    }

    visiting.add(position);

    let result: {
      readonly outcome: RowOutcome;
      readonly payload: CatalogueImportPayload | null;
    };

    if (outcome.childReference.length === 0) {
      result = {
        outcome,
        payload: buildPayload(outcome, null, null),
      };
    } else {
      const child = resolveChild(outcome);

      if (child === null || attachedChildren.has(child.key)) {
        result = {
          outcome: { kind: "rejected", reason: "invalid-child" },
          payload: null,
        };
      } else {
        /*
         * Un détail ne peut être le produit détail que d'**un seul** carton :
         * la décomposition carton → détail resterait sinon ambiguë (`RG-002`).
         */
        attachedChildren.add(child.key);

        const validation = validateProductInput(
          { ...outcome.raw, childProductId: child.validationId },
          { selfId: outcome.existing === null ? null : outcome.existing.id },
        );

        if (!validation.ok) {
          result = {
            outcome: { kind: "rejected", reason: validation.code },
            payload: null,
          };
        } else {
          result = {
            outcome,
            payload: buildPayload(
              outcome,
              child.id,
              child.deferredBarcode,
              validation.value,
            ),
          };
        }
      }
    }

    visiting.delete(position);
    resolvedRows.set(position, result);

    return result;
  }

  /**
   * Résout le **produit détail** nommé par une ligne.
   *
   * @param outcome Issue de la première passe.
   * @returns Le détail résolu, ou `null` s'il est introuvable ou incohérent.
   */
  function resolveChild(
    outcome: Extract<RowOutcome, { kind: "accepted" }>,
  ): {
    readonly id: string | null;
    readonly deferredBarcode: string | null;
    readonly validationId: string;
    /** Clé d'unicité du détail dans le fichier. */
    readonly key: string;
  } | null {
    const reference = outcome.childReference;
    const selfId = outcome.existing === null ? null : outcome.existing.id;

    const byBarcode = index.byBarcode.get(reference);

    if (byBarcode !== undefined) {
      if (byBarcode.isParentPack || byBarcode.id === selfId) {
        return null;
      }

      if (byBarcode.parentPackIds.some((parentId) => parentId !== selfId)) {
        return null;
      }

      return {
        id: byBarcode.id,
        deferredBarcode: null,
        validationId: byBarcode.id,
        key: `id:${byBarcode.id}`,
      };
    }

    const byName = index.byName.get(normaliseLabel(reference)) ?? [];

    if (byName.length === 1) {
      const product = byName[0];

      if (product === undefined) {
        return null;
      }

      if (product.isParentPack || product.id === selfId) {
        return null;
      }

      if (product.parentPackIds.some((parentId) => parentId !== selfId)) {
        return null;
      }

      return {
        id: product.id,
        deferredBarcode: null,
        validationId: product.id,
        key: `id:${product.id}`,
      };
    }

    const deferredPosition = fileBarcodes.get(reference);

    if (deferredPosition !== undefined) {
      const deferred = resolveRow(deferredPosition);

      if (deferred.payload === null) {
        return null;
      }

      return {
        id: null,
        deferredBarcode: reference,
        validationId: `pending:${reference}`,
        key: `barcode:${reference}`,
      };
    }

    const deferredByName = fileNames.get(normaliseLabel(reference));

    if (deferredByName !== undefined) {
      const deferred = resolveRow(deferredByName);

      if (deferred.payload === null) {
        return null;
      }

      const childBarcode = deferred.payload.barcode;

      return {
        id: null,
        deferredBarcode: childBarcode,
        validationId: `pending:${childBarcode}`,
        key: `barcode:${childBarcode}`,
      };
    }

    return null;
  }

  /**
   * Construit les données à écrire pour une ligne acceptée.
   *
   * @param outcome Issue de la première passe.
   * @param childId Identifiant du produit détail (`null` si différé).
   * @param deferredChildBarcode Code-barres du détail créé par l'import.
   * @param values Données validées (avec le détail résolu).
   * @returns Les données à écrire.
   */
  function buildPayload(
    outcome: Extract<RowOutcome, { kind: "accepted" }>,
    childId: string | null,
    deferredChildBarcode: string | null,
    values?: NormalizedProductInput,
  ): CatalogueImportPayload {
    return {
      line: 0,
      barcode: outcome.barcode,
      status: outcome.existing === null ? "created" : "updated",
      existingId: outcome.existing === null ? null : outcome.existing.id,
      values: {
        ...(values ?? outcome.values),
        childProductId: childId,
      },
      supplierId: outcome.supplierId,
      hasSupplierColumn: outcome.hasSupplierColumn,
      hasUnitColumn: outcome.hasUnitColumn,
      hasWholesaleColumn: outcome.hasWholesaleColumn,
      hasPackColumn: outcome.hasPackColumn,
      childId,
      deferredChildBarcode,
    };
  }

  const lines: CatalogueImportLineReport[] = [];
  const payloads: CatalogueImportPayload[] = [];

  outcomes.forEach((outcome, position) => {
    const resolved = resolveRow(position);
    const name =
      outcome.kind === "accepted"
        ? outcome.name
        : readCell(
            parsed.rows[position] ?? [],
            mapping.indexes,
            "name",
          );
    const barcodeCell = readCell(
      parsed.rows[position] ?? [],
      mapping.indexes,
      "barcode",
    ).trim();

    if (resolved.payload === null) {
      const reason =
        resolved.outcome.kind === "rejected"
          ? resolved.outcome.reason
          : "invalid-format";

      lines.push({
        line: position + 2,
        name,
        barcode: barcodeCell.length > 0 ? barcodeCell : null,
        status: "rejected",
        reason,
      });

      return;
    }

    lines.push({
      line: position + 2,
      name,
      barcode: barcodeCell.length > 0 ? barcodeCell : null,
      status: resolved.payload.status,
      reason: null,
    });

    payloads.push({ ...resolved.payload, line: position + 2 });
  });

  const created = payloads.filter(
    (payload) => payload.status === "created",
  ).length;
  const updated = payloads.filter(
    (payload) => payload.status === "updated",
  ).length;
  const rejected = lines.filter((line) => line.status === "rejected").length;

  return {
    ok: true,
    report: {
      summary: {
        total: lines.length,
        created,
        updated,
        rejected,
        stockColumnIgnored,
      },
      lines,
    },
    payloads,
  };
}

/**
 * Analyse une ligne du fichier — **première passe**.
 *
 * @param cells Ligne lue dans le fichier.
 * @param columnCount Nombre de colonnes de l'en-tête.
 * @param indexes Index des colonnes reconnues.
 * @param index Index des références du catalogue.
 * @returns L'issue de la ligne.
 */
function analyseRow(
  cells: readonly string[],
  columnCount: number,
  indexes: ReadonlyMap<ProductCsvColumnKey, number>,
  index: CatalogueIndex,
): RowOutcome {
  const name = readCell(cells, indexes, "name");
  const barcode = readCell(cells, indexes, "barcode").trim();

  if (cells.length !== columnCount) {
    return { kind: "rejected", reason: "invalid-format" };
  }

  if (barcode.length === 0) {
    return { kind: "rejected", reason: "invalid-barcode" };
  }

  const existing = index.byBarcode.get(barcode) ?? null;

  const categoryMatches =
    index.byCategoryLabel.get(
      normaliseLabel(readCell(cells, indexes, "category")),
    ) ?? [];
  const category = categoryMatches[0];

  if (category === undefined) {
    return { kind: "rejected", reason: "invalid-category" };
  }

  const supplierCell = readCell(cells, indexes, "supplier").trim();
  let supplierId: string | null = null;

  if (supplierCell.length > 0) {
    const supplier = index.bySupplierName.get(normaliseLabel(supplierCell));

    if (supplier === undefined) {
      return { kind: "rejected", reason: "unknown-supplier" };
    }

    supplierId = supplier.id;
  }

  const packCell = readCell(cells, indexes, "isParentPack").trim();
  const isParentPack = parseProductCsvBoolean(packCell);

  if (isParentPack === null) {
    return { kind: "rejected", reason: "invalid-format" };
  }

  const unit = readCell(cells, indexes, "unit").trim();
  const childReference = readCell(cells, indexes, "childProduct").trim();

  if (!isParentPack && childReference.length > 0) {
    /* Un produit détail sans carton parent : relation incohérente. */
    return { kind: "rejected", reason: "invalid-child" };
  }

  const raw: RawProductInput = {
    name,
    barcode,
    categoryId: category.id,
    unit: unit.length > 0 ? unit : PRODUCT_CSV_DEFAULT_UNIT,
    costPrice: readCell(cells, indexes, "costPrice").trim(),
    sellPrice: readCell(cells, indexes, "sellPrice").trim(),
    wholesalePrice: readCell(cells, indexes, "wholesalePrice").trim(),
    wholesaleMinQty: readCell(cells, indexes, "wholesaleMinQty").trim(),
    alertThreshold: readCell(cells, indexes, "alertThreshold").trim(),
    image3dUrl: "",
    isParentPack,
    childProductId: "",
    packSize: readCell(cells, indexes, "packSize").trim(),
  };

  const validation = validateProductInput(raw, {
    selfId: existing === null ? null : existing.id,
  });

  if (!validation.ok) {
    return { kind: "rejected", reason: validation.code };
  }

  /*
   * Le produit ne peut pas être le détail d'un **autre** carton : la
   * relation carton → détail resterait ambiguë (`RG-002`).
   */
  if (
    existing !== null &&
    existing.parentPackIds.some((parentId) => parentId !== existing.id)
  ) {
    return { kind: "rejected", reason: "invalid-child" };
  }

  return {
    kind: "accepted",
    name,
    barcode,
    existing,
    values: validation.value,
    supplierId,
    hasSupplierColumn: indexes.has("supplier"),
    hasUnitColumn: indexes.has("unit"),
    hasWholesaleColumn:
      indexes.has("wholesalePrice") || indexes.has("wholesaleMinQty"),
    hasPackColumn: indexes.has("isParentPack"),
    childReference,
    raw,
  };
}

/**
 * Analyse un fichier CSV de catalogue **sans écrire** — dry-run.
 *
 * @param text Contenu du fichier.
 * @returns Le rapport, ou le motif du refus.
 */
export async function analyseProductCatalogueCsv(
  text: string,
): Promise<CatalogueAnalysisResult> {
  const references = await loadCatalogueReferences(prisma);

  return analyseCatalogueCsv(text, references);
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
export function buildCatalogueImportAuditDetails(
  fileName: string,
  actor: CatalogueImportActor,
  report: CatalogueImportReport,
): string {
  return JSON.stringify({
    fileName,
    lineCount: report.summary.total,
    createdCount: report.summary.created,
    updatedCount: report.summary.updated,
    rejectedCount: report.summary.rejected,
    stockColumnIgnored: report.summary.stockColumnIgnored,
    authorName: actor.name,
  });
}

/**
 * Refus **interne** d'un import : il est levé **dans** la transaction, de
 * sorte que son traitement provoque le **rollback** intégral (`RG-001`).
 */
class CatalogueImportRefused extends Error {
  /**
   * @param code Motif du refus.
   * @param missingColumns Colonnes obligatoires manquantes.
   */
  constructor(
    readonly code: ProductCsvFileErrorCode,
    readonly missingColumns: readonly string[] = [],
  ) {
    super(code);
    this.name = "CatalogueImportRefused";
  }
}

/**
 * Applique un fichier CSV de catalogue — **une seule transaction** (`RG-001`).
 *
 * ## Ce que fait l'application
 *
 * - elle **relit** et **revalide** le fichier (l'analyse n'est pas une
 *   autorisation) ;
 * - elle crée ou met à jour chaque ligne acceptée, **par code-barres** ;
 * - elle n'écrit **aucun mouvement de stock** et ne touche **jamais** au
 *   stock d'un produit existant (`FCT-504`, `FCT-505`) ;
 * - elle écrit **une** trace `AuditLog` (`SEC-01`), **dans la transaction**.
 *
 * Si une seule écriture échoue, **tout** est annulé : aucun produit créé ou
 * modifié, aucune trace de journal.
 *
 * @param actor Auteur de l'import.
 * @param text Contenu du fichier.
 * @param fileName Nom du fichier importé.
 * @returns Le rapport final, ou le motif du refus.
 */
export async function applyProductCatalogueCsv(
  actor: CatalogueImportActor,
  text: string,
  fileName: string,
): Promise<CatalogueApplyResult> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const references = await loadCatalogueReferences(tx);
        const analysis = analyseCatalogueCsv(text, references);

        if (!analysis.ok) {
          throw new CatalogueImportRefused(
            analysis.code,
            analysis.missingColumns,
          );
        }

        /** Identifiants des produits, par code-barres. */
        const idsByBarcode = new Map<string, string>();

        for (const product of references.products) {
          if (product.barcode !== null) {
            idsByBarcode.set(product.barcode, product.id);
          }
        }

        /** Liens de détail différés (le détail est créé par l'import). */
        const deferredLinks: {
          readonly parentId: string;
          readonly childBarcode: string;
        }[] = [];

        for (const payload of analysis.payloads) {
          /*
           * Les champs **que le fichier nomme** sont écrits ; ceux qu'il ne
           * nomme pas sont **préservés** sur un produit existant : l'import
           * ne retire jamais une information que le fichier ne conteste pas.
           * Sur une **création**, les champs absents prennent leur valeur
           * par défaut (unité « pièce », pas de prix de gros, pas de
           * fournisseur, pas de relation carton → détail).
           */
          const common = {
            name: payload.values.name,
            barcode: payload.barcode,
            categoryId: payload.values.categoryId,
            costPrice: payload.values.costPrice,
            sellPrice: payload.values.sellPrice,
            alertThreshold: payload.values.alertThreshold,
          };

          const optional = {
            ...(payload.hasUnitColumn ? { unit: payload.values.unit } : {}),
            ...(payload.hasWholesaleColumn
              ? {
                  wholesalePrice: payload.values.wholesalePrice,
                  wholesaleMinQty: payload.values.wholesaleMinQty,
                }
              : {}),
            ...(payload.hasSupplierColumn
              ? { supplierId: payload.supplierId }
              : {}),
            ...(payload.hasPackColumn
              ? {
                  isParentPack: payload.values.isParentPack,
                  childProductId: payload.childId,
                  packSize: payload.values.packSize,
                }
              : {}),
          };

          if (payload.existingId === null) {
            const created = await tx.product.create({
              data: {
                ...common,
                unit: payload.values.unit,
                wholesalePrice: payload.values.wholesalePrice,
                wholesaleMinQty: payload.values.wholesaleMinQty,
                supplierId: payload.supplierId,
                isParentPack: payload.values.isParentPack,
                childProductId: payload.childId,
                packSize: payload.values.packSize,
                image3dUrl: null,
              },
              select: { id: true },
            });

            idsByBarcode.set(payload.barcode, created.id);

            if (payload.deferredChildBarcode !== null) {
              deferredLinks.push({
                parentId: created.id,
                childBarcode: payload.deferredChildBarcode,
              });
            }

            continue;
          }

          await tx.product.update({
            where: { id: payload.existingId },
            data: { ...common, ...optional },
          });

          if (payload.deferredChildBarcode !== null) {
            deferredLinks.push({
              parentId: payload.existingId,
              childBarcode: payload.deferredChildBarcode,
            });
          }
        }

        /*
         * Les liens différés sont posés **après** la création des produits :
         * le détail n'a d'identifiant qu'une fois créé.
         */
        for (const link of deferredLinks) {
          const childId = idsByBarcode.get(link.childBarcode);

          if (childId === undefined) {
            throw new CatalogueImportRefused("unknown");
          }

          await tx.product.update({
            where: { id: link.parentId },
            data: { childProductId: childId },
          });
        }

        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: PRODUCT_CSV_IMPORT_AUDIT_ACTION,
            details: buildCatalogueImportAuditDetails(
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
    if (error instanceof CatalogueImportRefused) {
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
