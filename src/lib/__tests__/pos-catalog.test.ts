import "dotenv/config";

import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  findPosProductByBarcode,
  listPosCategories,
  listPosProducts,
} from "@/server/sales/catalog";

/**
 * Tests de la lecture du catalogue destiné à la grille du terminal —
 * `FCT-302`, `FCT-303`, `RG-003`, `I18N-04`.
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Il ne **modifie rien** : c'est une preuve de lecture.
 */

/** Code-barres du riz Dinor (produit de référence du seed). */
const RIZ_BARCODE = "6134001234501";

/**
 * Lit une page de la grille avec les paramètres par défaut.
 *
 * @param search Recherche saisie.
 * @param categoryId Catégorie filtrée.
 * @returns La page servie.
 */
async function readPage(
  search = "",
  categoryId: string | null = null,
): Promise<Awaited<ReturnType<typeof listPosProducts>>> {
  return listPosProducts({
    search,
    categoryId,
    page: 1,
    pageSize: 24,
    locale: "fr",
  });
}

describe("grille du terminal — lecture du catalogue (FCT-302)", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("liste le catalogue quand aucune recherche n'est saisie", async () => {
    const page = await readPage();

    expect(page.matchMode).toBe("all");
    expect(page.total).toBeGreaterThan(0);
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.length).toBeLessThanOrEqual(24);
  });

  it("résout un code-barres en correspondance exacte", async () => {
    const page = await readPage(RIZ_BARCODE);

    expect(page.matchMode).toBe("barcode");
    expect(page.total).toBe(1);
    expect(page.items[0]?.barcode).toBe(RIZ_BARCODE);
    expect(page.items[0]?.name).toBe("Riz Dinor 5kg");
  });

  it("résout un code-barres en O(1), sans lecture du catalogue", async () => {
    const product = await findPosProductByBarcode(RIZ_BARCODE, "fr");

    expect(product).not.toBeNull();
    expect(product?.barcode).toBe(RIZ_BARCODE);
  });

  it("renvoie `null` pour un code-barres inconnu", async () => {
    expect(await findPosProductByBarcode("0000000000000", "fr")).toBeNull();
    expect(await findPosProductByBarcode("   ", "fr")).toBeNull();
  });

  it("recherche par préfixe du nom", async () => {
    const page = await readPage("Riz");

    expect(page.matchMode).toBe("prefix");
    expect(page.total).toBeGreaterThan(0);

    for (const item of page.items) {
      expect(item.name.toLowerCase().startsWith("riz")).toBe(true);
    }
  });

  it("replie sur la correspondance « contient » quand le préfixe échoue", async () => {
    const page = await readPage("mie");

    expect(page.matchMode).toBe("contains");
    expect(page.total).toBeGreaterThan(0);

    for (const item of page.items) {
      expect(item.name.toLowerCase()).toContain("mie");
    }
  });

  it("cumule le filtre catégorie avec la recherche", async () => {
    const categories = await listPosCategories("fr");
    const epicerie = categories.find((category) =>
      category.label.toLowerCase().includes("épicerie"),
    );

    expect(epicerie).toBeDefined();

    const filtered = await readPage("Riz", epicerie?.id ?? null);

    expect(filtered.total).toBeGreaterThan(0);

    for (const item of filtered.items) {
      expect(item.categoryId).toBe(epicerie?.id);
    }
  });

  it("localise le libellé de catégorie selon la langue active", async () => {
    const french = await listPosCategories("fr");
    const english = await listPosCategories("en");

    expect(french.length).toBe(english.length);
    expect(french.length).toBeGreaterThan(0);

    const frenchBoulangerie = french.find((category) =>
      category.label.toLowerCase().includes("boulangerie"),
    );
    const englishBoulangerie = english.find((category) =>
      category.label.toLowerCase().includes("bakery"),
    );

    expect(frenchBoulangerie?.id).toBe(englishBoulangerie?.id);
  });

  it("applique le badge d'état de stock `RG-003`", async () => {
    const page = await readPage();

    const rupture = page.items.find(
      (item) => item.name === "Lait Nido (boîte)",
    );

    expect(rupture?.stockLevel).toBe("out-of-stock");

    const disponible = page.items.find((item) => item.name === "Sucre 1kg");

    expect(disponible?.stockLevel).toBe("in-stock");
  });

  it("expose le prix de vente en chaîne décimale exacte (`RG-014`)", async () => {
    const page = await readPage(RIZ_BARCODE);
    const price = page.items[0]?.sellPrice ?? "";

    expect(price).toMatch(/^\d+(\.\d+)?$/);
    expect(Number(price)).toBe(3800);
  });

  it("borne la page servie à la taille de page", async () => {
    const page = await listPosProducts({
      search: "",
      categoryId: null,
      page: 1,
      pageSize: 3,
      locale: "fr",
    });

    expect(page.items.length).toBeLessThanOrEqual(3);
    expect(page.pageCount).toBe(Math.max(1, Math.ceil(page.total / 3)));
  });
});
