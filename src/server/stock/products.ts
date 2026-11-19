import { Prisma } from "@prisma/client";

import { categoryLabel } from "@/lib/category";
import type { ExpiryBadgeView } from "@/lib/batch-types";
import { prisma } from "@/lib/db";
import type {
  ProductCategoryOption,
  ProductChildOption,
  ProductListItem,
  ProductListQuery,
  ProductListResult,
} from "@/lib/product-types";
import type { ProductErrorCode } from "@/lib/product-messages";
import { computeStockLevel } from "@/lib/stock-level";

import { computeExpiryBadges } from "./expiry";
import {
  appendProductAuditEntry,
  buildPriceChangeAuditDetails,
  buildProductAuditDetails,
  type ProductPriceField,
} from "./product-audit";
import {
  toPrismaWhere,
  toSqlWhere,
  type ProductFilter,
} from "./product-filter";
import { computeUnitMargin, sameAmount } from "./product-margin";
import {
  validateProductInput,
  type NormalizedProductInput,
  type RawProductInput,
} from "./product-validation";

/**
 * Service du catalogue produit — `FCT-501`, `FCT-502`, `RG-003`, `SEC-01`.
 *
 * ## Règles d'architecture
 *
 * - **Toutes** les écritures passent par ce module, appelé **exclusivement**
 *   depuis des Server Actions (`NFR-03`) : aucun composant client n'accède à
 *   la base, aucun SQL n'est écrit à la main ;
 * - chaque écriture métier et ses entrées de journal sont **atomiques** :
 *   elles partagent la même transaction Prisma (`SEC-01`) ;
 * - la lecture du catalogue est **paginée et ordonnée côté serveur** : le
 *   client ne reçoit jamais le catalogue entier (`FCT-501`) ;
 * - les montants sont manipulés en `Decimal` : **jamais** de `Float`
 *   (`RG-014`).
 */

/** Auteur d'une action sur le catalogue produit. */
export interface ProductActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/**
 * Erreur métier du module produits.
 *
 * Elle est levée **à l'intérieur** de la transaction : son traitement
 * provoque le **rollback** de l'intégralité de l'opération (aucune écriture
 * partielle, aucune entrée de journal orpheline).
 */
class ProductOperationError extends Error {
  /**
   * @param code Code d'erreur applicatif renvoyé à l'interface.
   */
  constructor(readonly code: ProductErrorCode) {
    super(code);
    this.name = "ProductOperationError";
  }
}

/** Réponse de succès. */
const SUCCESS = { ok: true, code: null } as const;

/**
 * Vérifie si une erreur Prisma correspond à une violation d'unicité.
 *
 * @param error Erreur capturée.
 * @returns `true` si l'erreur est une violation de contrainte unique (`P2002`).
 */
function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Construit le filtre de lecture du catalogue — `FCT-501`.
 *
 * - **recherche** : nom **ou** code-barres, insensible à la casse ;
 * - **catégorie** : filtrage exact ;
 * - **stock faible** : `0 < currentStock ≤ alertThreshold` — la comparaison
 *   **entre deux colonnes de la même ligne** est exprimée par une *référence
 *   de champ* Prisma (`prisma.product.fields.alertThreshold`), ce qui évite
 *   toute charge de filtrage en mémoire ;
 * - **rupture** : `currentStock = 0`.
 *
 * @param query Paramètres de lecture.
 * @returns Le filtre de lecture.
 */
function toProductFilter(query: ProductListQuery): ProductFilter {
  return {
    search: query.search,
    categoryId: query.categoryId,
    stockFilter: query.stockFilter,
  };
}

/**
 * Sélectionne les identifiants de la page, **triés par marge unitaire** —
 * `FCT-501`.
 *
 * ## Pourquoi une requête SQL ordonnée
 *
 * Le tri par rentabilité porte sur la **marge unitaire**
 * (`prix de vente − prix d'achat`), qui est une **expression** et non une
 * colonne : Prisma sait ordonner une colonne, pas une expression. Le tri est
 * donc confié à PostgreSQL, qui calcule la marge en `numeric` — **exact**,
 * jamais un `Float` (`RG-014`).
 *
 * La requête est **paramétrée** (`Prisma.sql`) : aucune valeur utilisateur
 * n'y est concaténée. Elle ne renvoie que les **identifiants** de la page :
 * les lignes complètes ne sont chargées qu'**après** pagination, et jamais
 * pour l'ensemble du catalogue.
 *
 * @param filter Filtre de lecture.
 * @param descending `true` pour une marge décroissante.
 * @param limit Taille de page.
 * @param offset Décalage de page.
 * @returns Les identifiants de la page, dans l'ordre de tri.
 */
async function selectMarginOrderedIds(
  filter: ProductFilter,
  descending: boolean,
  limit: number,
  offset: number,
): Promise<readonly string[]> {
  const where = toSqlWhere(filter);
  const direction = descending ? Prisma.sql`DESC` : Prisma.sql`ASC`;

  const rows = await prisma.$queryRaw<ReadonlyArray<{ id: string }>>(
    Prisma.sql`
      SELECT "Product"."id"
      FROM "Product"
      WHERE ${where}
      ORDER BY ("Product"."sellPrice" - "Product"."costPrice") ${direction}, "Product"."id" ASC
      LIMIT ${limit}
      OFFSET ${offset}
    `,
  );

  return rows.map((row) => row.id);
}

/**
 * Convertit une ligne de produit en élément de liste affichable.
 *
 * @param row Ligne lue en base, avec sa catégorie et son éventuel détail.
 * @param locale Locale active — résout le libellé de catégorie (`I18N-04`).
 * @param expiry Badge de péremption du lot le plus proche (`null` si aucun).
 * @returns L'élément de liste.
 */
function toListItem(
  row: ProductListRow,
  locale: ProductListQuery["locale"],
  expiry: ExpiryBadgeView | null,
): ProductListItem {
  const margin = computeUnitMargin(row.costPrice, row.sellPrice);

  return {
    id: row.id,
    name: row.name,
    barcode: row.barcode,
    categoryId: row.categoryId,
    categoryLabel: categoryLabel(row.category, locale),
    unit: row.unit,
    costPrice: row.costPrice.toString(),
    sellPrice: row.sellPrice.toString(),
    wholesalePrice: row.wholesalePrice === null ? null : row.wholesalePrice.toString(),
    wholesaleMinQty: row.wholesaleMinQty,
    currentStock: row.currentStock,
    alertThreshold: row.alertThreshold,
    stockLevel: computeStockLevel(row.currentStock, row.alertThreshold),
    marginAmount: margin.amount.toString(),
    marginRate:
      margin.rate === null ? null : formatMarginRate(margin.rate, locale),
    image3dUrl: row.image3dUrl,
    isParentPack: row.isParentPack,
    childProductId: row.childProductId,
    childProductName: row.childProduct?.name ?? null,
    packSize: row.packSize,
    expiry,
  };
}

/**
 * Formate un taux de marge en pourcentage — `FCT-501`.
 *
 * Le taux est calculé en `Decimal` : il est donc arrondi **exactement**, puis
 * mis en forme **sans passer par un `Float`** (le séparateur décimal suit la
 * langue active : virgule en français, point en anglais).
 *
 * @param rate Taux de marge (`Decimal`).
 * @param locale Locale active.
 * @returns Le taux formaté (par exemple `« 18,4 »` en français).
 */
function formatMarginRate(
  rate: Prisma.Decimal,
  locale: ProductListQuery["locale"],
): string {
  const fixed = rate.toDecimalPlaces(1).toFixed(1);

  return locale === "fr" ? fixed.replace(".", ",") : fixed;
}

/** Ligne de produit lue avec sa catégorie et son éventuel détail. */
type ProductListRow = Prisma.ProductGetPayload<{
  include: {
    category: true;
    childProduct: { select: { id: true; name: true } };
  };
}>;

/**
 * Liste le catalogue produit — `FCT-501`.
 *
 * ## Tri par rentabilité
 *
 * Le tri par rentabilité porte sur la **marge unitaire**
 * (`prix de vente − prix d'achat`), calculée en `Decimal` — **jamais** en
 * `Float` (`RG-014`). Prisma ne sait ordonner une **expression** : le tri est
 * donc appliqué par PostgreSQL (`selectMarginOrderedIds`), qui rend les
 * identifiants de la page **déjà ordonnés**. Les lignes complètes ne sont
 * chargées qu'**après** pagination : le catalogue **complet** n'est jamais
 * chargé.
 *
 * Les autres tris (`nom`, `stock`, `prix`) sont des tris **natifs** : ils
 * sont confiés à PostgreSQL avec `skip`/`take`, donc paginés en base.
 *
 * @param query Paramètres de lecture (recherche, filtres, tri, page).
 * @returns La page de produits et les métadonnées de pagination.
 */
export async function listProducts(
  query: ProductListQuery,
): Promise<ProductListResult> {
  const filter = toProductFilter(query);
  const where = toPrismaWhere(filter);
  const total = await prisma.product.count({ where });
  const pageSize = query.pageSize;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  // Une page au-delà de la dernière est ramenée sur la dernière page : le
  // compteur « X produits » et la pagination restent cohérents.
  const page = Math.min(query.page, pageCount);
  const offset = (page - 1) * pageSize;

  if (query.sort === "margin-desc" || query.sort === "margin-asc") {
    const pageIds = await selectMarginOrderedIds(
      filter,
      query.sort === "margin-desc",
      pageSize,
      offset,
    );

    if (pageIds.length === 0) {
      return { items: [], total, page, pageSize, pageCount };
    }

    const rows = await prisma.product.findMany({
      where: { id: { in: [...pageIds] } },
      include: {
        category: true,
        childProduct: { select: { id: true, name: true } },
      },
    });

    const rowsById = new Map(rows.map((row) => [row.id, row]));
    const expiryBadges = await computeExpiryBadges(
      rows.map((row) => row.id),
    );

    const items = pageIds.flatMap((id) => {
      const row = rowsById.get(id);

      return row === undefined
        ? []
        : [
            toListItem(
              row,
              query.locale,
              expiryBadges.get(row.id) ?? null,
            ),
          ];
    });

    return { items, total, page, pageSize, pageCount };
  }

  const orderBy: Prisma.ProductOrderByWithRelationInput =
    query.sort === "name-asc"
      ? { name: "asc" }
      : query.sort === "name-desc"
        ? { name: "desc" }
        : query.sort === "stock-asc"
          ? { currentStock: "asc" }
          : query.sort === "stock-desc"
            ? { currentStock: "desc" }
            : query.sort === "price-asc"
              ? { sellPrice: "asc" }
              : { sellPrice: "desc" };

  const rows = await prisma.product.findMany({
    where,
    orderBy,
    skip: offset,
    take: pageSize,
    include: {
      category: true,
      childProduct: { select: { id: true, name: true } },
    },
  });

  const expiryBadges = await computeExpiryBadges(rows.map((row) => row.id));

  return {
    items: rows.map((row) =>
      toListItem(row, query.locale, expiryBadges.get(row.id) ?? null),
    ),
    total,
    page,
    pageSize,
    pageCount,
  };
}

/**
 * Liste les catégories proposées par le filtre du catalogue — `FCT-501`.
 *
 * Le libellé est résolu par `categoryLabel()` : il suit donc la langue active
 * (`I18N-04`).
 *
 * @param locale Locale active.
 * @returns Les catégories, triées par libellé.
 */
export async function listProductCategories(
  locale: ProductListQuery["locale"],
): Promise<ProductCategoryOption[]> {
  const categories = await prisma.category.findMany({
    orderBy: { nameFr: "asc" },
    select: { id: true, nameFr: true, nameEn: true },
  });

  return categories.map((category) => ({
    id: category.id,
    label: categoryLabel(category, locale),
  }));
}

/**
 * Liste les produits proposés comme **détail** d'un pack — `FCT-502`.
 *
 * Un pack pointe vers un produit **détail** : celui-ci ne peut donc pas être
 * lui-même un pack (sinon la décomposition carton → détail (`RG-002`) formerait
 * une chaîne de packs). Seuls les produits qui ne sont pas des packs sont
 * proposés.
 *
 * Un produit déjà détaillé d'un carton est signalé (`isUsedAsChild`) : il ne
 * peut pas devenir le détail d'un **second** carton, sans quoi la
 * décomposition serait ambiguë.
 *
 * @param excludeId Identifiant du produit en cours d'édition (exclu).
 * @returns Les produits candidats, triés par nom.
 */
export async function listChildCandidates(
  excludeId?: string,
): Promise<ProductChildOption[]> {
  const products = await prisma.product.findMany({
    where: {
      isParentPack: false,
      ...(excludeId === undefined ? {} : { id: { not: excludeId } }),
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      _count: { select: { parentPacks: true } },
    },
  });

  return products.map((product) => ({
    id: product.id,
    name: product.name,
    isUsedAsChild: product._count.parentPacks > 0,
  }));
}

/**
 * Vérifie l'intégrité de la relation pack → détail — `FCT-502`, `RG-002`.
 *
 * Règles vérifiées **en base** (les règles de forme sont déjà vérifiées par
 * `validateProductInput`) :
 *
 * - le détail doit **exister** ;
 * - le détail ne peut pas être un **pack** lui-même (pas de chaîne de packs) ;
 * - le détail ne peut pas être déjà le détail d'un **autre** carton (la
 *   décomposition carton → détail serait ambiguë) ;
 * - le produit ne peut pas être le détail d'un **autre** pack (pas de cycle).
 *
 * @param tx Client de transaction Prisma.
 * @param value Données produit normalisées.
 * @param selfId Identifiant du produit en cours d'édition (`null` en création).
 * @throws ProductOperationError si la relation n'est pas intègre.
 */
async function assertChildIntegrity(
  tx: Prisma.TransactionClient,
  value: NormalizedProductInput,
  selfId: string | null,
): Promise<void> {
  if (value.childProductId === null) {
    return;
  }

  const child = await tx.product.findUnique({
    where: { id: value.childProductId },
    select: { id: true, isParentPack: true },
  });

  if (child === null) {
    throw new ProductOperationError("invalid-child");
  }

  if (child.isParentPack) {
    throw new ProductOperationError("invalid-child");
  }

  const otherParents = await tx.product.count({
    where: {
      childProductId: value.childProductId,
      ...(selfId === null ? {} : { id: { not: selfId } }),
    },
  });

  if (otherParents > 0) {
    throw new ProductOperationError("invalid-child");
  }

  if (selfId !== null) {
    const parentRefs = await tx.product.count({
      where: { childProductId: selfId, id: { not: selfId } },
    });

    if (parentRefs > 0) {
      throw new ProductOperationError("invalid-child");
    }
  }
}

/**
 * Vérifie qu'une catégorie existe — `FCT-502`.
 *
 * @param tx Client de transaction Prisma.
 * @param categoryId Identifiant de la catégorie.
 * @throws ProductOperationError si la catégorie n'existe pas.
 */
async function assertCategoryExists(
  tx: Prisma.TransactionClient,
  categoryId: string,
): Promise<void> {
  const category = await tx.category.findUnique({
    where: { id: categoryId },
    select: { id: true },
  });

  if (category === null) {
    throw new ProductOperationError("invalid-category");
  }
}

/**
 * Vérifie qu'un code-barres n'est pas déjà utilisé — `FCT-502`.
 *
 * @param tx Client de transaction Prisma.
 * @param barcode Code-barres (`null` : rien à vérifier).
 * @param excludeId Identifiant du produit en cours d'édition (exclu).
 * @throws ProductOperationError si le code-barres est déjà pris.
 */
async function assertBarcodeIsFree(
  tx: Prisma.TransactionClient,
  barcode: string | null,
  excludeId: string | null,
): Promise<void> {
  if (barcode === null) {
    return;
  }

  const existing = await tx.product.findUnique({
    where: { barcode },
    select: { id: true },
  });

  if (existing !== null && existing.id !== excludeId) {
    throw new ProductOperationError("duplicate-barcode");
  }
}

/**
 * Crée un produit — `FCT-502`.
 *
 * L'écriture du produit et son entrée de journal (`PRODUCT_CREATE`) sont
 * **atomiques** : elles partagent la même transaction (`SEC-01`).
 *
 * @param actor Auteur de l'action.
 * @param raw Saisie brute du formulaire.
 * @returns Le résultat de l'opération.
 */
export async function createProduct(
  actor: ProductActor,
  raw: RawProductInput,
): Promise<{ ok: boolean; code: ProductErrorCode | null }> {
  const parsed = validateProductInput(raw);

  if (!parsed.ok) {
    return { ok: false, code: parsed.code };
  }

  const value = parsed.value;

  try {
    return await prisma.$transaction(async (tx) => {
      await assertCategoryExists(tx, value.categoryId);
      await assertBarcodeIsFree(tx, value.barcode, null);
      await assertChildIntegrity(tx, value, null);

      const created = await tx.product.create({
        data: {
          name: value.name,
          barcode: value.barcode,
          categoryId: value.categoryId,
          unit: value.unit,
          costPrice: value.costPrice,
          sellPrice: value.sellPrice,
          wholesalePrice: value.wholesalePrice,
          wholesaleMinQty: value.wholesaleMinQty,
          alertThreshold: value.alertThreshold,
          image3dUrl: value.image3dUrl,
          isParentPack: value.isParentPack,
          childProductId: value.childProductId,
          packSize: value.packSize,
        },
        select: { id: true },
      });

      await appendProductAuditEntry(
        tx,
        actor.id,
        "PRODUCT_CREATE",
        buildProductAuditDetails({
          productId: created.id,
          productName: value.name,
          barcode: value.barcode,
          categoryId: value.categoryId,
          unit: value.unit,
          costPrice: value.costPrice.toString(),
          sellPrice: value.sellPrice.toString(),
          wholesalePrice:
            value.wholesalePrice === null ? null : value.wholesalePrice.toString(),
          alertThreshold: value.alertThreshold,
          image3dUrl: value.image3dUrl,
          isParentPack: value.isParentPack,
          packSize: value.packSize,
          childProductId: value.childProductId,
        }),
      );

      return SUCCESS;
    });
  } catch (error) {
    if (error instanceof ProductOperationError) {
      return { ok: false, code: error.code };
    }

    if (isUniqueConstraintViolation(error)) {
      return { ok: false, code: "duplicate-barcode" };
    }

    return { ok: false, code: "unknown" };
  }
}

/**
 * Modifie un produit — `FCT-502`, `SEC-01`.
 *
 * - les champs **non tarifaires** modifiés sont tracés par une entrée
 *   `PRODUCT_UPDATE` ;
 * - chaque **prix** modifié (achat, vente, gros) est tracé par une entrée
 *   `PRICE_CHANGE` **distincte**, qui porte l'ancien et le nouveau montant ;
 * - l'écriture du produit et ses entrées de journal sont **atomiques**.
 *
 * @param actor Auteur de l'action.
 * @param id Identifiant du produit modifié.
 * @param raw Saisie brute du formulaire.
 * @returns Le résultat de l'opération.
 */
export async function updateProduct(
  actor: ProductActor,
  id: string,
  raw: RawProductInput,
): Promise<{ ok: boolean; code: ProductErrorCode | null }> {
  const parsed = validateProductInput(raw, { selfId: id });

  if (!parsed.ok) {
    return { ok: false, code: parsed.code };
  }

  const value = parsed.value;

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.product.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          barcode: true,
          categoryId: true,
          unit: true,
          costPrice: true,
          sellPrice: true,
          wholesalePrice: true,
          wholesaleMinQty: true,
          alertThreshold: true,
          image3dUrl: true,
          isParentPack: true,
          childProductId: true,
          packSize: true,
        },
      });

      if (existing === null) {
        throw new ProductOperationError("not-found");
      }

      await assertCategoryExists(tx, value.categoryId);
      await assertBarcodeIsFree(tx, value.barcode, id);
      await assertChildIntegrity(tx, value, id);

      const changedFields: string[] = [];

      if (existing.name !== value.name) {
        changedFields.push("name");
      }

      if (existing.barcode !== value.barcode) {
        changedFields.push("barcode");
      }

      if (existing.categoryId !== value.categoryId) {
        changedFields.push("categoryId");
      }

      if (existing.unit !== value.unit) {
        changedFields.push("unit");
      }

      if (!sameAmount(existing.costPrice, value.costPrice)) {
        changedFields.push("costPrice");
      }

      if (!sameAmount(existing.sellPrice, value.sellPrice)) {
        changedFields.push("sellPrice");
      }

      if (!sameAmount(existing.wholesalePrice, value.wholesalePrice)) {
        changedFields.push("wholesalePrice");
      }

      if (existing.wholesaleMinQty !== value.wholesaleMinQty) {
        changedFields.push("wholesaleMinQty");
      }

      if (existing.alertThreshold !== value.alertThreshold) {
        changedFields.push("alertThreshold");
      }

      if (existing.image3dUrl !== value.image3dUrl) {
        changedFields.push("image3dUrl");
      }

      if (existing.isParentPack !== value.isParentPack) {
        changedFields.push("isParentPack");
      }

      if (existing.childProductId !== value.childProductId) {
        changedFields.push("childProductId");
      }

      if (existing.packSize !== value.packSize) {
        changedFields.push("packSize");
      }

      await tx.product.update({
        where: { id },
        data: {
          name: value.name,
          barcode: value.barcode,
          categoryId: value.categoryId,
          unit: value.unit,
          costPrice: value.costPrice,
          sellPrice: value.sellPrice,
          wholesalePrice: value.wholesalePrice,
          wholesaleMinQty: value.wholesaleMinQty,
          alertThreshold: value.alertThreshold,
          image3dUrl: value.image3dUrl,
          isParentPack: value.isParentPack,
          childProductId: value.childProductId,
          packSize: value.packSize,
        },
      });

      await appendProductAuditEntry(
        tx,
        actor.id,
        "PRODUCT_UPDATE",
        buildProductAuditDetails({
          productId: id,
          productName: value.name,
          changedFields,
        }),
      );

      const priceChanges: ReadonlyArray<{
        readonly field: ProductPriceField;
        readonly from: Prisma.Decimal | null;
        readonly to: Prisma.Decimal | null;
      }> = [
        { field: "costPrice", from: existing.costPrice, to: value.costPrice },
        { field: "sellPrice", from: existing.sellPrice, to: value.sellPrice },
        {
          field: "wholesalePrice",
          from: existing.wholesalePrice,
          to: value.wholesalePrice,
        },
      ];

      for (const change of priceChanges) {
        if (sameAmount(change.from, change.to)) {
          continue;
        }

        await appendProductAuditEntry(
          tx,
          actor.id,
          "PRICE_CHANGE",
          buildPriceChangeAuditDetails({
            productId: id,
            productName: value.name,
            field: change.field,
            from: change.from === null ? null : change.from.toString(),
            to: change.to === null ? null : change.to.toString(),
          }),
        );
      }

      return SUCCESS;
    });
  } catch (error) {
    if (error instanceof ProductOperationError) {
      return { ok: false, code: error.code };
    }

    if (isUniqueConstraintViolation(error)) {
      return { ok: false, code: "duplicate-barcode" };
    }

    return { ok: false, code: "unknown" };
  }
}

/**
 * Supprime un produit — `FCT-502`.
 *
 * ## Suppression **physique**, refusée si le produit a un historique
 *
 * Le modèle `Product` ne porte **aucun** champ d'activation : la suppression
 * est donc **physique**. Elle est **refusée** dès que le produit possède un
 * historique — ventes (`SaleItem`), mouvements (`StockMovement`), lots
 * (`ProductBatch`) ou lignes de commande d'achat (`PurchaseOrderItem`) — car
 * ces écritures pointeraient alors vers un produit inexistant.
 *
 * Un produit **sans** historique est supprimé : son entrée de journal
 * (`PRODUCT_DELETE`) est écrite **dans la même transaction** que la
 * suppression (`SEC-01`).
 *
 * Un produit utilisé comme **détail** d'un pack est également protégé : sa
 * suppression romprait silencieusement la relation carton → détail (`RG-002`).
 *
 * @param actor Auteur de l'action.
 * @param id Identifiant du produit supprimé.
 * @returns Le résultat de l'opération.
 */
export async function deleteProduct(
  actor: ProductActor,
  id: string,
): Promise<{ ok: boolean; code: ProductErrorCode | null }> {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.product.findUnique({
        where: { id },
        select: { id: true, name: true, barcode: true },
      });

      if (existing === null) {
        throw new ProductOperationError("not-found");
      }

      const [saleItems, movements, batches, purchaseOrderItems, parentPacks] =
        await Promise.all([
          tx.saleItem.count({ where: { productId: id } }),
          tx.stockMovement.count({ where: { productId: id } }),
          tx.productBatch.count({ where: { productId: id } }),
          tx.purchaseOrderItem.count({ where: { productId: id } }),
          tx.product.count({ where: { childProductId: id } }),
        ]);

      if (
        saleItems > 0 ||
        movements > 0 ||
        batches > 0 ||
        purchaseOrderItems > 0
      ) {
        throw new ProductOperationError("has-history");
      }

      if (parentPacks > 0) {
        throw new ProductOperationError("used-as-child");
      }

      await tx.product.delete({ where: { id } });

      await appendProductAuditEntry(
        tx,
        actor.id,
        "PRODUCT_DELETE",
        buildProductAuditDetails({
          productId: existing.id,
          productName: existing.name,
          barcode: existing.barcode,
        }),
      );

      return SUCCESS;
    });
  } catch (error) {
    if (error instanceof ProductOperationError) {
      return { ok: false, code: error.code };
    }

    return { ok: false, code: "unknown" };
  }
}
