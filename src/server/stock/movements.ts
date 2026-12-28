import { MovementType as PrismaMovementType, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  toMovementTypeKey,
  type MovementListResult,
  type MovementProductOption,
  type MovementTypeKey,
  type StockMovementItem,
} from "@/lib/movement-types";

/**
 * Service de lecture de l'**historique des mouvements de stock** — `FCT-506`.
 *
 * ## Lecture **seule** — `SEC-01`
 *
 * `StockMovement` est le grand livre du stock : ce module n'expose **aucune**
 * écriture. Il n'y a donc **pas** de Server Action d'écriture dans ce fichier,
 * et aucun moyen, depuis l'interface, de modifier ou supprimer un mouvement.
 *
 * ## La pagination et les filtres sont **côté serveur** — `FCT-506`
 *
 * Le client ne reçoit jamais l'historique complet : il reçoit **une page**,
 * filtrée par **produit**, **type** et **période** (début / fin). Les filtres
 * sont **cumulables** : un mouvement n'est affiché que s'il satisfait tous les
 * filtres actifs.
 */

/** Paramètres de lecture de l'historique. */
export interface MovementListQuery {
  /** Produit filtré (`null` = tous les produits). */
  readonly productId: string | null;
  /** Recherche libre sur le nom du produit (vide = aucune recherche). */
  readonly search: string;
  /** Type de mouvement filtré (`null` = tous les types). */
  readonly type: MovementTypeKey | null;
  /** Début de période (inclus), `null` = aucune borne. */
  readonly from: Date | null;
  /** Fin de période (incluse), `null` = aucune borne. */
  readonly to: Date | null;
  /** Page demandée (1-based). */
  readonly page: number;
  /** Taille de page. */
  readonly pageSize: number;
}

/**
 * Convertit un type de mouvement applicatif en type Prisma.
 *
 * Les deux listes sont **strictement identiques** (§12) : la conversion reste
 * néanmoins explicite, pour qu'une divergence future soit **visible** à la
 * compilation plutôt qu'à l'exécution.
 *
 * @param type Type de mouvement applicatif.
 * @returns Le type Prisma correspondant.
 */
function toPrismaMovementType(type: MovementTypeKey): PrismaMovementType {
  return PrismaMovementType[type];
}

/**
 * Filtres de l'**historique des mouvements** — les quatre filtres de l'écran
 * `/inventory/movements`, sans la pagination.
 *
 * L'export CSV de l'historique (`FCT-510`) applique **exactement** les mêmes
 * filtres : le filtre est donc construit **une seule fois**, par
 * {@link buildStockMovementWhere}, et partagé par l'écran et l'export.
 */
export interface StockMovementFilter {
  /** Produit filtré (`null` = tous les produits). */
  readonly productId: string | null;
  /** Recherche libre sur le nom du produit (vide = aucune recherche). */
  readonly search: string;
  /** Type de mouvement filtré (`null` = tous les types). */
  readonly type: MovementTypeKey | null;
  /** Début de période (inclus), `null` = aucune borne. */
  readonly from: Date | null;
  /** Fin de période (incluse), `null` = aucune borne. */
  readonly to: Date | null;
}

/**
 * Construit la **clause de filtrage** des mouvements — `FCT-506`.
 *
 * Les filtres sont **cumulables** : un mouvement n'est retenu que s'il
 * satisfait **tous** les filtres actifs.
 *
 * @param filter Filtres de l'historique.
 * @returns La clause Prisma.
 */
export function buildStockMovementWhere(
  filter: StockMovementFilter,
): Prisma.StockMovementWhereInput {
  const search = filter.search.trim();

  return {
    ...(filter.productId === null ? {} : { productId: filter.productId }),
    ...(search.length === 0
      ? {}
      : {
          product: {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { barcode: { contains: search } },
            ],
          },
        }),
    ...(filter.type === null
      ? {}
      : { type: toPrismaMovementType(filter.type) }),
    ...(filter.from === null && filter.to === null
      ? {}
      : {
          createdAt: {
            ...(filter.from === null ? {} : { gte: filter.from }),
            ...(filter.to === null ? {} : { lte: filter.to }),
          },
        }),
  };
}

/**
 * Liste une page de l'historique des mouvements — `FCT-506`.
 *
 * Les mouvements sont triés du **plus récent** au plus ancien : l'historique
 * se lit comme un journal.
 *
 * @param query Paramètres de lecture (filtres, page).
 * @returns La page de mouvements et ses métadonnées de pagination.
 */
export async function listStockMovements(
  query: MovementListQuery,
): Promise<MovementListResult> {
  const where = buildStockMovementWhere(query);

  const total = await prisma.stockMovement.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize));
  const page = Math.min(query.page, pageCount);
  const offset = (page - 1) * query.pageSize;

  const rows = await prisma.stockMovement.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: offset,
    take: query.pageSize,
    select: {
      id: true,
      productId: true,
      type: true,
      quantity: true,
      unitCost: true,
      reason: true,
      saleId: true,
      createdAt: true,
      product: { select: { name: true, unit: true } },
      user: { select: { name: true } },
      sale: { select: { invoiceNo: true } },
    },
  });

  // Le type est **revalidé** à la lecture : une valeur inconnue (base
  // migrée à la main) est **écartée** plutôt que libellée à tort.
  const items: readonly StockMovementItem[] = rows.flatMap((row) => {
    const type = toMovementTypeKey(row.type);

    if (type === null) {
      return [];
    }

    return [
      {
        id: row.id,
        productId: row.productId,
        productName: row.product.name,
        unit: row.product.unit,
        type,
        quantity: row.quantity,
        unitCost: row.unitCost.toString(),
        reason: row.reason,
        authorName: row.user === null ? null : row.user.name,
        saleId: row.saleId,
        saleReference: row.sale === null ? null : row.sale.invoiceNo,
        createdAt: row.createdAt.toISOString(),
      },
    ];
  });

  return { items, total, page, pageSize: query.pageSize, pageCount };
}

/**
 * Liste les produits proposés par le filtre « produit » — `FCT-506`.
 *
 * @returns Les produits, triés par nom.
 */
export async function listMovementProductOptions(): Promise<
  readonly MovementProductOption[]
> {
  const rows = await prisma.product.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return rows.map((row) => ({ id: row.id, name: row.name }));
}
