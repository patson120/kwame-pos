import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { POS_PAGE_SIZE } from "@/lib/pos-query";
import {
  findPosProductByBarcode,
  listPosProducts,
} from "@/server/sales/catalog";

/**
 * Preuve de **performance mesurée** de la recherche du terminal — `NFR-01`,
 * `CTX-08`.
 *
 * ## Ce que le test mesure
 *
 * Le CDC exige une recherche produit **< 200 ms sur 1 000 produits**. Ce
 * test construit donc un catalogue de **1 000 produits** et mesure les trois
 * chemins de recherche de la grille :
 *
 * | Chemin | Requête mesurée |
 * | :--- | :--- |
 * | **code-barres** | `findPosProductByBarcode` (index unique, O(1)) |
 * | **préfixe** | `listPosProducts({ search: "Article 04" })` (100 produits) |
 * | **repli « contient »** | `listPosProducts({ search: "042" })` |
 *
 * Chaque chemin est mesuré **après un échauffement** (la première requête
 *includes le temps de planification PostgreSQL, elle ne serait pas
 * représentative), puis **N fois** ; la **médiane** est retenue (plus
 * robuste que la moyenne face à un écart de garbage collector).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il crée 1 000 lignes, il ne s'exécute que si
 * `P31_PERF_PROOF=1` est positionnée. Les produits de recette sont
 * supprimés en fin de test : la base reste conforme au seed.
 *
 * @example
 * P31_PERF_PROOF=1 npx vitest run src/lib/__tests__/pos-performance.test.ts
 */

/** Le test est ignoré si la preuve n'est pas demandée explicitement. */
const enabled = process.env["P31_PERF_PROOF"] === "1";

/** Nombre de produits du catalogue de mesure. */
const FIXTURE_SIZE = 1000;

/** Nombre de mesures par chemin de recherche. */
const MEASURE_RUNS = 20;

/** Budget de temps imparti à la recherche (`NFR-01`). */
const SEARCH_BUDGET_MS = 200;

/** Nom de la catégorie de recette. */
const FIXTURE_CATEGORY = "Recette performance P3.1";

/** Préfixe des code-barres de recette. */
const FIXTURE_BARCODE_PREFIX = "9001";

/**
 * Calcule la médiane d'une série de durées.
 *
 * @param durations Durées mesurées (ms).
 * @returns La médiane.
 */
function median(durations: readonly number[]): number {
  const sorted = [...durations].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);

  return sorted[middle] ?? 0;
}

/**
 * Mesure la durée **médiane** d'un appel répété.
 *
 * @param label Libellé du chemin mesuré.
 * @param run Appel à mesurer.
 * @returns La médiane en millisecondes.
 */
async function measure(label: string, run: () => Promise<unknown>): Promise<number> {
  // Échauffement : la première requête Includes le temps de planification.
  await run();

  const durations: number[] = [];

  for (let index = 0; index < MEASURE_RUNS; index += 1) {
    const startedAt = performance.now();
    await run();
    durations.push(performance.now() - startedAt);
  }

  const middle = median(durations);

  console.log(
    `[P3.1 perf] ${label} — médiane ${middle.toFixed(2)} ms sur ${String(MEASURE_RUNS)} mesures (min ${Math.min(...durations).toFixed(2)} ms, max ${Math.max(...durations).toFixed(2)} ms)`,
  );

  return middle;
}

describe.skipIf(!enabled)("performance de la recherche (NFR-01)", () => {
  let categoryId = "";

  beforeAll(async () => {
    const category = await prisma.category.create({
      data: {
        nameFr: FIXTURE_CATEGORY,
        nameEn: FIXTURE_CATEGORY,
        color: "#059669",
      },
      select: { id: true },
    });

    categoryId = category.id;

    await prisma.product.createMany({
      data: Array.from({ length: FIXTURE_SIZE }, (_, index) => {
        const rank = String(index + 1).padStart(4, "0");

        return {
          name: `Article ${rank}`,
          barcode: `${FIXTURE_BARCODE_PREFIX}${rank}`,
          categoryId,
          unit: "pièce",
          costPrice: "100.00",
          sellPrice: "150.00",
          currentStock: 10,
          alertThreshold: 5,
        };
      }),
    });
  });

  afterAll(async () => {
    await prisma.product.deleteMany({ where: { categoryId } });
    await prisma.category.deleteMany({ where: { id: categoryId } });
    await prisma.$disconnect();
  });

  it("construit bien un catalogue de 1 000 produits", async () => {
    const total = await prisma.product.count({ where: { categoryId } });

    expect(total).toBe(FIXTURE_SIZE);
  });

  it("résout un code-barres en moins de 200 ms", async () => {
    const duration = await measure("code-barres (O(1))", () =>
      findPosProductByBarcode(`${FIXTURE_BARCODE_PREFIX}0500`, "fr"),
    );

    expect(duration).toBeLessThan(SEARCH_BUDGET_MS);
  });

  it("recherche par préfixe en moins de 200 ms", async () => {
    const duration = await measure("préfixe du nom", () =>
      listPosProducts({
        search: "Article 04",
        categoryId: null,
        page: 1,
        pageSize: POS_PAGE_SIZE,
        locale: "fr",
      }),
    );

    expect(duration).toBeLessThan(SEARCH_BUDGET_MS);
  });

  it("replie sur « contient » en moins de 200 ms", async () => {
    const duration = await measure("repli « contient »", () =>
      listPosProducts({
        search: "042",
        categoryId: null,
        page: 1,
        pageSize: POS_PAGE_SIZE,
        locale: "fr",
      }),
    );

    expect(duration).toBeLessThan(SEARCH_BUDGET_MS);
  });

  it("filtre par catégorie en moins de 200 ms", async () => {
    const duration = await measure("catégorie + préfixe", () =>
      listPosProducts({
        search: "Article",
        categoryId,
        page: 1,
        pageSize: POS_PAGE_SIZE,
        locale: "fr",
      }),
    );

    expect(duration).toBeLessThan(SEARCH_BUDGET_MS);
  });
});
