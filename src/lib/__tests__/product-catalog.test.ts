import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { formatFCFA } from "@/lib/format";
import { INVENTORY_PAGE_SIZE } from "@/lib/inventory-query";
import { PRODUCT_AUDIT_ACTIONS } from "@/lib/product-messages";
import type { ProductListQuery } from "@/lib/product-types";
import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
  type ProductActor,
} from "@/server/stock/products";

/**
 * Tests du catalogue produit — `FCT-501`, `FCT-502`, `RG-003`, `SEC-01`.
 *
 * ## Périmètre
 *
 * Ces tests s'exécutent contre la base PostgreSQL locale amorcée par le seed
 * du §14 du CDC et couvrent :
 *
 * 1. la **lecture** du catalogue : recherche (nom, code-barres), filtres
 *    (catégorie, stock faible, rupture), tri par **rentabilité** et badges
 *    `RG-003` ;
 * 2. l'**équivalence de filtrage** entre le rendu Prisma et le rendu SQL du
 *    filtre (le tri par marge étant appliqué par PostgreSQL) ;
 * 3. l'**écriture** : création, traçabilité des changements de prix
 *    (`SEC-01`), **rollback** transactionnel et suppression (refusée si le
 *    produit possède un historique).
 *
 * ## Nettoyage
 *
 * Le produit de recette et les entrées de journal qu'il a générées sont
 * **supprimés** en fin de test : la base reste conforme au §14 (« 20
 * produits », « `AuditLog` vide à l'amorçage »), contrôle vérifié par
 * `npm run db:verify`.
 *
 * La suppression des entrées de journal créées par le test est une **fixture
 * de test** : elle n'ouvre aucun chemin applicatif de modification du journal
 * (`SEC-01` — `src/server/stock/product-audit.ts` n'expose qu'un `create`).
 */

/** Code-barres du produit de recette. */
const TEST_BARCODE = "9990001112223";

/** Nom du produit de recette. */
const TEST_NAME = "Produit de recette P2.1";

/** Identifiant du produit de recette (renseigné après création). */
let testProductId: string | null = null;

/** Auteur des écritures de recette. */
let actor: ProductActor;

/**
 * Construit une requête de lecture par défaut.
 *
 * @param overrides Valeurs à remplacer.
 * @returns La requête de lecture.
 */
function buildQuery(
  overrides: Partial<ProductListQuery> = {},
): ProductListQuery {
  return {
    search: "",
    categoryId: null,
    stockFilter: "all",
    sort: "name-asc",
    page: 1,
    pageSize: INVENTORY_PAGE_SIZE,
    locale: "fr",
    ...overrides,
  };
}

/**
 * Nombre de tentatives de lecture avant de conclure à une divergence.
 *
 * Les deux lectures comparées par les tests ci-dessous ne sont **pas
 * atomiques** : les fichiers de test sont exécutés **en parallèle** sur la
 * même base, et un autre fichier peut créer ou supprimer un produit
 * **entre** les deux lectures. Les ensembles comparés diffèrent alors —
 * sans que le filtrage soit en cause.
 */
const FILTER_EQUIVALENCE_ATTEMPTS = 3;

/**
 * Instantané d'une lecture du catalogue — total et identifiants retenus.
 */
interface CatalogSnapshot {
  /** Nombre de produits retenus par le filtre. */
  readonly total: number;
  /** Identifiants retenus, triés (l'ordre de tri n'est pas comparé). */
  readonly ids: readonly string[];
}

/**
 * Lit le catalogue et restitue son total et ses identifiants triés.
 *
 * @param query Requête de lecture.
 * @returns L'instantané du catalogue.
 */
async function readCatalog(query: ProductListQuery): Promise<CatalogSnapshot> {
  const result = await listProducts(query);

  return {
    total: result.total,
    ids: result.items.map((item) => item.id).sort(),
  };
}

/**
 * Compare deux instantanés du catalogue.
 *
 * @param left Premier instantané.
 * @param right Second instantané.
 * @returns `true` si les deux instantanés désignent le même ensemble.
 */
function sameSnapshot(left: CatalogSnapshot, right: CatalogSnapshot): boolean {
  return (
    left.total === right.total &&
    left.ids.length === right.ids.length &&
    left.ids.every((id, index) => id === right.ids[index])
  );
}

/**
 * Lit deux vues d'un même filtrage et **répète** la lecture tant qu'elles
 * divergent.
 *
 * La répétition ne masque **aucun** défaut de filtrage : un filtrage
 * réellement divergent échoue à **chaque** tentative, et l'inégalité
 * résiduelle est alors signalée par l'assertion du test.
 *
 * @param readFirst Lecture de la première vue.
 * @param readSecond Lecture de la seconde vue.
 * @returns Les deux derniers instantanés lus.
 */
async function readStablePair(
  readFirst: () => Promise<CatalogSnapshot>,
  readSecond: () => Promise<CatalogSnapshot>,
): Promise<{ first: CatalogSnapshot; second: CatalogSnapshot }> {
  let first: CatalogSnapshot = { total: 0, ids: [] };
  let second: CatalogSnapshot = { total: 0, ids: [] };

  for (let attempt = 0; attempt < FILTER_EQUIVALENCE_ATTEMPTS; attempt += 1) {
    first = await readFirst();
    second = await readSecond();

    if (sameSnapshot(first, second)) {
      break;
    }
  }

  return { first, second };
}

beforeAll(async () => {
  const admin = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@kwame.cm" },
    select: { id: true, name: true },
  });

  actor = { id: admin.id, name: admin.name };
});

afterAll(async () => {
  // Le produit de recette est supprimé : il n'a pas d'historique, la
  // suppression est donc acceptée.
  if (testProductId !== null) {
    await prisma.product.deleteMany({ where: { id: testProductId } });
    testProductId = null;
  }

  // Les entrées de journal de la recette sont purgées (fixture de test).
  await prisma.auditLog.deleteMany({
    where: { action: { in: Object.values(PRODUCT_AUDIT_ACTIONS) } },
  });

  await prisma.$disconnect();
});

describe("catalogue produit — lecture (FCT-501)", () => {
  it("recherche un produit par son nom, sans tenir compte de la casse", async () => {
    const result = await listProducts(buildQuery({ search: "riz dinor" }));

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.name).toBe("Riz Dinor 5kg");
  });

  it("recherche un produit par son code-barres", async () => {
    const result = await listProducts(
      buildQuery({ search: "6134001234515" }),
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.name).toBe("Tomates fraîches");
  });

  it("filtre par catégorie", async () => {
    const category = await prisma.category.findFirstOrThrow({
      where: { nameFr: "Frais" },
      select: { id: true },
    });

    const result = await listProducts(buildQuery({ categoryId: category.id }));

    expect(result.items.length).toBeGreaterThan(0);
    expect(
      result.items.every((item) => item.categoryId === category.id),
    ).toBe(true);
  });

  it("filtre les stocks faibles (0 < stock ≤ seuil d'alerte)", async () => {
    // Le seed ne comporte aucun produit dans cette bande : le contrôle est
    // fait sur un produit de recette dont le stock est aligné sur son seuil.
    const created = await createProduct(actor, {
      name: "Produit stock limite P2.1",
      barcode: "9990001112224",
      categoryId: (
        await prisma.category.findFirstOrThrow({ select: { id: true } })
      ).id,
      unit: "pièce",
      costPrice: "1000",
      sellPrice: "1500",
      wholesalePrice: "",
      wholesaleMinQty: "",
      alertThreshold: "5",
      image3dUrl: "",
      isParentPack: false,
      childProductId: "",
      packSize: "",
    });

    expect(created.ok).toBe(true);

    const product = await prisma.product.findUniqueOrThrow({
      where: { barcode: "9990001112224" },
      select: { id: true },
    });

    await prisma.product.update({
      where: { id: product.id },
      data: { currentStock: 3 },
    });

    const result = await listProducts(buildQuery({ stockFilter: "low" }));

    expect(result.items.map((item) => item.id)).toContain(product.id);
    expect(result.items.find((item) => item.id === product.id)?.stockLevel).toBe(
      "low-stock",
    );

    await prisma.product.deleteMany({ where: { id: product.id } });
  });

  it("filtre les ruptures (stock = 0)", async () => {
    const result = await listProducts(buildQuery({ stockFilter: "out" }));

    expect(result.items.length).toBeGreaterThan(0);
    expect(
      result.items.every((item) => item.currentStock === 0),
    ).toBe(true);
    expect(
      result.items.every((item) => item.stockLevel === "out-of-stock"),
    ).toBe(true);
  });

  it("trie par rentabilité : marge unitaire décroissante", async () => {
    const result = await listProducts(
      buildQuery({ sort: "margin-desc", pageSize: 1000 }),
    );

    const margins = result.items.map((item) => Number(item.marginAmount));

    for (let index = 1; index < margins.length; index += 1) {
      const previous = margins[index - 1];
      const current = margins[index];

      expect(previous).toBeGreaterThanOrEqual(current ?? 0);
    }

    // La marge est bien « prix de vente − prix d'achat » : le Riz parfumé
    // 25 kg (16 500 − 14 000) arrive en tête des marges les plus faibles,
    // l'huile 5 L (5 400 − 4 500) parmi les plus fortes.
    const dinor = result.items.find((item) => item.name === "Riz Dinor 5kg");
    expect(dinor?.marginAmount).toBe("600");
  });

  it("applique le même filtrage par Prisma et par SQL", async () => {
    // Le tri par marge est appliqué par PostgreSQL (prédicat SQL), les autres
    // tris par Prisma : les deux chemins doivent retenir exactement le même
    // ensemble de produits.
    const filters = [
      { search: "huile" },
      { search: "61340012345" },
      { stockFilter: "low" as const },
      { stockFilter: "out" as const },
    ];

    for (const filter of filters) {
      const { first, second } = await readStablePair(
        () =>
          readCatalog(
            buildQuery({ ...filter, sort: "name-asc", pageSize: 1000 }),
          ),
        () =>
          readCatalog(
            buildQuery({ ...filter, sort: "margin-desc", pageSize: 1000 }),
          ),
      );

      expect(second.total).toBe(first.total);
      expect(second.ids).toEqual(first.ids);
    }
  });

  it("cherche le terme de recherche littéralement (jokers SQL retirés)", async () => {
    // `%` et `_` sont des jokers SQL : le terme est normalisé une seule fois,
    // de sorte que le filtre Prisma et le filtre SQL retiennent exactement le
    // même ensemble de produits. « huile% » doit donc retrouver exactement les
    // produits de « huile » — et non tous les produits (ce que ferait un joker
    // `%` non échappé).
    const { first: literal, second: reference } = await readStablePair(
      () =>
        readCatalog(
          buildQuery({ search: "huile%", sort: "name-asc", pageSize: 1000 }),
        ),
      () =>
        readCatalog(
          buildQuery({ search: "huile", sort: "name-asc", pageSize: 1000 }),
        ),
    );

    const { first: viaSql } = await readStablePair(
      () =>
        readCatalog(
          buildQuery({ search: "huile%", sort: "margin-desc", pageSize: 1000 }),
        ),
      () =>
        readCatalog(
          buildQuery({ search: "huile%", sort: "name-asc", pageSize: 1000 }),
        ),
    );

    expect(literal.total).toBe(reference.total);
    expect(literal.total).toBeGreaterThan(0);
    expect(literal.total).toBeLessThan(reference.total + 20);
    expect(literal.ids).toEqual(reference.ids);
    expect(viaSql.total).toBe(literal.total);
    expect(viaSql.ids).toEqual(literal.ids);
  });

  it("calcule les badges d'état de stock selon RG-003", async () => {
    const result = await listProducts(buildQuery({ pageSize: 1000 }));

    const nido = result.items.find((item) => item.name === "Lait Nido (boîte)");
    expect(nido?.currentStock).toBe(0);
    expect(nido?.stockLevel).toBe("out-of-stock");

    const dinor = result.items.find((item) => item.name === "Riz Dinor 5kg");
    expect(dinor?.currentStock).toBe(40);
    expect(dinor?.alertThreshold).toBe(5);
    expect(dinor?.stockLevel).toBe("in-stock");
  });

  it("affiche les montants en FCFA, sans décimales", async () => {
    const result = await listProducts(buildQuery({ search: "Riz Dinor" }));
    const product = result.items[0];

    expect(product?.sellPrice).toBe("3800");
    expect(formatFCFA(product?.sellPrice)).toBe("3\u00A0800 FCFA");
  });
});

describe("catalogue produit — écriture (FCT-502, SEC-01)", () => {
  it("crée un produit et le rend visible avec le badge attendu", async () => {
    const categoryId = (
      await prisma.category.findFirstOrThrow({ select: { id: true } })
    ).id;

    const result = await createProduct(actor, {
      name: TEST_NAME,
      barcode: TEST_BARCODE,
      categoryId,
      unit: "pièce",
      costPrice: "1000",
      sellPrice: "1500",
      wholesalePrice: "",
      wholesaleMinQty: "",
      alertThreshold: "5",
      image3dUrl: "",
      isParentPack: false,
      childProductId: "",
      packSize: "",
    });

    expect(result.ok).toBe(true);

    const created = await prisma.product.findUniqueOrThrow({
      where: { barcode: TEST_BARCODE },
      select: { id: true },
    });

    testProductId = created.id;

    const listed = await listProducts(buildQuery({ search: TEST_NAME }));

    expect(listed.items).toHaveLength(1);
    expect(listed.items[0]?.id).toBe(created.id);
    // Un produit créé n'a pas de stock : il est donc en rupture (badge 🔴).
    expect(listed.items[0]?.stockLevel).toBe("out-of-stock");
    expect(listed.items[0]?.marginAmount).toBe("500");
  });

  it("trace une modification de prix (PRICE_CHANGE) avec l'ancien et le nouveau montant", async () => {
    expect(testProductId).not.toBeNull();

    const categoryId = (
      await prisma.category.findFirstOrThrow({ select: { id: true } })
    ).id;

    const result = await updateProduct(actor, testProductId as string, {
      name: TEST_NAME,
      barcode: TEST_BARCODE,
      categoryId,
      unit: "pièce",
      costPrice: "1200",
      sellPrice: "1800",
      wholesalePrice: "",
      wholesaleMinQty: "",
      alertThreshold: "5",
      image3dUrl: "",
      isParentPack: false,
      childProductId: "",
      packSize: "",
    });

    expect(result.ok).toBe(true);

    const entries = await prisma.auditLog.findMany({
      where: { action: PRODUCT_AUDIT_ACTIONS.PRICE_CHANGE },
      orderBy: { createdAt: "asc" },
    });

    expect(entries.length).toBe(2);

    const details = entries.map((entry) => JSON.parse(entry.details) as {
      productId: string;
      productName: string;
      field: string;
      from: string;
      to: string;
      fromFcfa: string;
      toFcfa: string;
    });

    const costChange = details.find((detail) => detail.field === "costPrice");
    expect(costChange?.from).toBe("1000");
    expect(costChange?.to).toBe("1200");
    expect(costChange?.fromFcfa).toBe("1\u00A0000 FCFA");
    expect(costChange?.toFcfa).toBe("1\u00A0200 FCFA");
    expect(costChange?.productName).toBe(TEST_NAME);

    const sellChange = details.find((detail) => detail.field === "sellPrice");
    expect(sellChange?.from).toBe("1500");
    expect(sellChange?.to).toBe("1800");

    // Aucune donnée sensible dans le journal : ni hachage, ni mot de passe.
    for (const entry of entries) {
      expect(entry.details).not.toContain("password");
      expect(entry.details).not.toContain("pin");
      expect(entry.details).not.toContain("$2");
    }
  });

  it("annule la création quand l'écriture du journal échoue (rollback)", async () => {
    const categoryId = (
      await prisma.category.findFirstOrThrow({ select: { id: true } })
    ).id;

    // L'auteur n'existe pas : l'entrée de journal viole la clé étrangère et
    // la transaction entière doit être annulée — le produit ne doit donc
    // **pas** exister.
    const result = await createProduct(
      { id: "auteur-inexistant-p2-1", name: "Auteur inexistant" },
      {
        name: "Produit annulé P2.1",
        barcode: "9990001112225",
        categoryId,
        unit: "pièce",
        costPrice: "1000",
        sellPrice: "1500",
        wholesalePrice: "",
        wholesaleMinQty: "",
        alertThreshold: "5",
        image3dUrl: "",
        isParentPack: false,
        childProductId: "",
        packSize: "",
      },
    );

    expect(result.ok).toBe(false);

    const orphan = await prisma.product.findUnique({
      where: { barcode: "9990001112225" },
      select: { id: true },
    });

    expect(orphan).toBeNull();
  });

  it("refuse la suppression d'un produit qui possède un historique", async () => {
    // « Riz Dinor 5kg » porte le lot LOT-DINOR-001 : il a un historique.
    const dinor = await prisma.product.findUniqueOrThrow({
      where: { barcode: "6134001234501" },
      select: { id: true },
    });

    const result = await deleteProduct(actor, dinor.id);

    expect(result.ok).toBe(false);
    expect(result.code).toBe("has-history");

    const still = await prisma.product.findUnique({
      where: { id: dinor.id },
      select: { id: true },
    });

    expect(still).not.toBeNull();
  });

  it("supprime un produit sans historique", async () => {
    expect(testProductId).not.toBeNull();

    const result = await deleteProduct(actor, testProductId as string);

    expect(result.ok).toBe(true);

    const removed = await prisma.product.findUnique({
      where: { id: testProductId as string },
      select: { id: true },
    });

    expect(removed).toBeNull();

    testProductId = null;
  });
});
