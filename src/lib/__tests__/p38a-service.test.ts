import "dotenv/config";

import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Tests du **service** de validation d'une vente — sous-lot `P3.8a`
 * (`FCT-406`, `FCT-310`, `RG-001`, `RG-020`, `RG-025`, `RG-026`, `SEC-01`,
 * `NFR-03`, `A1`, `A2`, `A3`, `A5`, `A6`, `A7`, `A11`, `A12`, `A13`).
 *
 * ## Le test s'exécute dans un **schéma PostgreSQL isolé**
 *
 * Les fichiers de test s'exécutent **en parallèle** sur la même base. Or
 * deux tests de régression vérifient des **comptages globaux** — les reçus
 * `REC-` (`p33-ticket-service`) et les mouvements de stock, paiements et
 * dettes (`p34-ticket-service`). Écrire une vente en parallèle les rendrait
 * **instables** : le test de vente s'exécute donc dans un **schéma
 * dédié**, dont les tables sont créées par les migrations du projet.
 *
 * Le client Prisma du schéma isolé **remplace** le client partagé
 * (`@/lib/db`) pour la seule durée de ce fichier : aucun code de production
 * n'est modifié, et les autres fichiers de test restent **intacts**.
 *
 * ## Les données du test sont **dédiées**
 *
 * Le schéma isolé ne contient que les données créées par ce test : la base
 * de développement reste dans l'état du seed du §14 du CDC.
 */

/**
 * Client Prisma du schéma isolé et URL de connexion correspondante.
 *
 * Le client est instancié **avant** l'import des modules : la connexion est
 * paresseuse, le schéma n'existe donc pas encore — il est créé par les
 * migrations, dans `beforeAll`.
 */
const { testDatabaseUrl } = vi.hoisted(() => {
  const base = new URL(
    process.env["DATABASE_URL"] ??
      "postgresql://kwame:kwame_dev_2026@127.0.0.1:5432/kwame?schema=public",
  );

  base.searchParams.set("schema", "p38a_isolated");

  return { testDatabaseUrl: base.toString() };
});

/**
 * Le client du schéma isolé **remplace** le client partagé pour ce fichier.
 *
 * Tous les modules applicatifs importent `{ prisma }` de `@/lib/db` : le
 * remplacement est donc total, sans modification du code de production.
 */
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");

  return {
    prisma: new PrismaClient({ datasourceUrl: testDatabaseUrl }),
  };
});

const { prisma: testClient } = await import("@/lib/db");
const { formatIsoDate } = await import("@/lib/pos-credit");
const { requestManagerAuthorization } = await import(
  "@/server/sales/manager-authorization"
);
const { validatePosSale } = await import("@/server/sales/sale-service");

/** Type de la vente transmise au service. */
type ValidateSaleInput = Parameters<typeof validatePosSale>[1];

/** Code PIN du responsable créé par le test. */
const MANAGER_PIN = "1111";

/** Nom de la caisse créée par le test. */
const REGISTER_NAME = "Caisse de test P3.8a";

/** Nom du produit vendu par le test. */
const SELLABLE_NAME = "Article de test P3.8a";

/** Nom du produit dont le stock est insuffisant. */
const SHORT_NAME = "Article en rupture P3.8a";

/** Prix de vente du produit vendu, en centimes (3 800 FCFA). */
const SELLABLE_PRICE_CENTS = 380_000;

/** Coût unitaire du produit vendu, en centimes (3 200 FCFA). */
const SELLABLE_COST_CENTS = 320_000;

/** Prix de vente du produit en rupture, en centimes (1 000 FCFA). */
const SHORT_PRICE_CENTS = 100_000;

/** Stock initial du produit vendu. */
const SELLABLE_STOCK = 10;

/** Stock initial du produit en rupture. */
const SHORT_STOCK = 1;

/** Identifiant de la caisse créée par le test. */
let registerId = "";

/** Identifiant du shift ouvert créé par le test. */
let shiftId = "";

/** Identifiant du produit vendu. */
let sellableId = "";

/** Identifiant du produit en rupture. */
let shortId = "";

/** Identifiant du client associé à la vente. */
let customerId = "";

/** Identifiant du client crédité. */
let creditCustomerId = "";

/**
 * Auteur des ventes du test — un caissier créé pour la preuve.
 */
const actor: { id: string; name: string } = { id: "", name: "Caissier P3.8a" };

/**
 * Convertit un montant en centimes entiers en chaîne décimale exacte.
 *
 * @param cents Montant en centimes entiers.
 * @returns La chaîne décimale correspondante.
 */
function fromCentsToString(cents: number): string {
  return new Prisma.Decimal(cents).div(100).toFixed(2);
}

/**
 * Construit une ligne de panier transmise au serveur.
 *
 * @param productId_ Produit de la ligne.
 * @param quantityMilli Quantité en milli-unités.
 * @param discountCents Remise effective en centimes.
 * @returns La ligne transmise.
 */
function line(
  productId_: string,
  quantityMilli = 1_000,
  discountCents = 0,
): ValidateSaleInput["lines"][number] {
  return {
    productId: productId_,
    quantityMilli,
    discountCents,
    note: "",
    detailPriceAuthorization: null,
  };
}

/**
 * Construit une vente transmise au serveur.
 *
 * @param overrides Champs à surcharger.
 * @returns La vente transmise.
 */
function sale(
  overrides: Partial<ValidateSaleInput> = {},
): ValidateSaleInput {
  return {
    shiftId,
    sourceTicketId: null,
    customerId: null,
    lines: [line(sellableId)],
    ticketDiscountCents: 0,
    entries: [{ method: "CASH", amountCents: SELLABLE_PRICE_CENTS }],
    credit: null,
    managerAuthorizations: [],
    ...overrides,
  };
}

/**
 * Émet une autorisation du PIN Manager avec le PIN du responsable du test.
 *
 * @param reason Motif de l'action sensible.
 * @returns Le jeton signé, ou `null` si l'émission a échoué.
 */
async function issueDiscountToken(reason: string): Promise<string | null> {
  const result = await requestManagerAuthorization({
    pin: MANAGER_PIN,
    scope: "DISCOUNT",
    reason,
  });

  return result.ok ? result.token : null;
}

/**
 * Compte les écritures de la vente sur le shift du test.
 */
async function countWrites(): Promise<{
  readonly sales: number;
  readonly payments: number;
  readonly debts: number;
  readonly movements: number;
}> {
  return {
    sales: await testClient.sale.count({ where: { shiftId } }),
    payments: await testClient.paymentDetail.count({
      where: { sale: { shiftId } },
    }),
    debts: await testClient.debt.count({ where: { sale: { shiftId } } }),
    movements: await testClient.stockMovement.count({
      where: { sale: { shiftId } },
    }),
  };
}

/**
 * Garantit que le schéma isolé porte **exactement** les migrations du
 * projet.
 *
 * ## Pourquoi les migrations sont appliquées **à la demande**
 *
 * Les migrations du projet créent les tables du schéma isolé : le schéma est
 * donc exactement le même que celui de l'application, et le test vérifie le
 * comportement réel du code de production.
 *
 * Le moteur de migration est toutefois **lourd** : l'appliquer à chaque
 * exécution slowing down le tests parallèles — et les tests de régression
 * du projet comparent des **comptages globaux** de la base de
 * développement. Le schéma isolé **persiste** entre les exécutions : les
 * migrations ne sont donc appliquées que lorsqu'elles sont **manquantes**.
 */
async function ensureIsolatedSchema(): Promise<void> {
  const migrationsDirectory = resolve(process.cwd(), "prisma/migrations");
  const expected = readdirSync(migrationsDirectory, {
    withFileTypes: true,
  }).filter((entry) => entry.isDirectory()).length;

  let applied = 0;

  try {
    const rows = await testClient.$queryRaw<readonly { readonly count: bigint }[]>(
      Prisma.sql`SELECT count(*)::bigint AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
    );

    applied = Number(rows[0]?.count ?? 0);
  } catch {
    // Le schéma n'existe pas encore : les migrations vont le créer.
    applied = 0;
  }

  if (applied > 0 && applied >= expected) {
    return;
  }

  execFileSync(
    resolve(process.cwd(), "node_modules/.bin/prisma"),
    ["migrate", "deploy"],
    {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: testDatabaseUrl },
      stdio: "ignore",
    },
  );
}

describe("validation d'une vente — transaction unique (P3.8a)", () => {
  beforeAll(async () => {
    await ensureIsolatedSchema();

    // Le schéma est **dédié** : les traces d'un essai précédent sont
    // effacées avant toute assertion.
    await testClient.auditLog.deleteMany({});
    await testClient.stockMovement.deleteMany({});
    await testClient.paymentDetail.deleteMany({});
    await testClient.debt.deleteMany({});
    await testClient.saleItem.deleteMany({});
    await testClient.sale.deleteMany({});
    await testClient.shift.deleteMany({});
    await testClient.register.deleteMany({});
    await testClient.customer.deleteMany({});
    await testClient.product.deleteMany({});
    await testClient.category.deleteMany({});
    await testClient.shopSettings.deleteMany({});
    await testClient.user.deleteMany({});

    const category = await testClient.category.create({
      data: { nameFr: "Preuve P3.8a", nameEn: "Proof P3.8a" },
      select: { id: true },
    });

    const cashier = await testClient.user.create({
      data: {
        name: actor.name,
        email: "p38a-cashier@example.test",
        pinCode: bcrypt.hashSync("2222", 10),
        role: "CASHIER",
      },
      select: { id: true },
    });

    actor.id = cashier.id;

    await testClient.user.create({
      data: {
        name: "Responsable de preuve P3.8a",
        email: "p38a-manager@example.test",
        pinCode: bcrypt.hashSync(MANAGER_PIN, 10),
        role: "MANAGER",
      },
      select: { id: true },
    });

    await testClient.shopSettings.create({
      data: {
        id: "shop-default",
        shopName: "KWAMÉ POS Super-App",
        loyaltyPointValue: 1000,
      },
      select: { id: true },
    });

    const register = await testClient.register.create({
      data: { name: REGISTER_NAME, isOpen: true },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await testClient.shift.create({
      data: {
        registerId,
        cashierId: cashier.id,
        startingCash: new Prisma.Decimal("10000.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    const sellable = await testClient.product.create({
      data: {
        name: SELLABLE_NAME,
        barcode: "6999900000001",
        categoryId: category.id,
        unit: "pièce",
        costPrice: new Prisma.Decimal("3200.00"),
        sellPrice: new Prisma.Decimal("3800.00"),
        currentStock: SELLABLE_STOCK,
        batches: {
          create: {
            batchNumber: "LOT-P38A-001",
            quantity: SELLABLE_STOCK,
            expirationDate: new Date(Date.now() + 180 * 86_400_000),
          },
        },
      },
      select: { id: true },
    });

    sellableId = sellable.id;

    const short = await testClient.product.create({
      data: {
        name: SHORT_NAME,
        barcode: "6999900000002",
        categoryId: category.id,
        unit: "pièce",
        costPrice: new Prisma.Decimal("500.00"),
        sellPrice: new Prisma.Decimal("1000.00"),
        currentStock: SHORT_STOCK,
        batches: {
          create: {
            batchNumber: "LOT-P38A-002",
            quantity: SHORT_STOCK,
            expirationDate: new Date(Date.now() + 180 * 86_400_000),
          },
        },
      },
      select: { id: true },
    });

    shortId = short.id;

    const customer = await testClient.customer.create({
      data: {
        name: "Client de test P3.8a",
        phone: "690000038",
        creditLimit: new Prisma.Decimal("100000.00"),
        loyaltyPoints: 5,
      },
      select: { id: true },
    });

    customerId = customer.id;

    const creditCustomer = await testClient.customer.create({
      data: {
        name: "Client crédité de test P3.8a",
        phone: "690000039",
        creditLimit: new Prisma.Decimal("100000.00"),
        loyaltyPoints: 0,
      },
      select: { id: true },
    });

    creditCustomerId = creditCustomer.id;
  });

  afterAll(async () => {
    await testClient.$disconnect();
  });

  it("écrit la vente, ses lignes, ses paiements et ses mouvements ensemble (RG-001)", async () => {
    const before = await countWrites();

    const result = await validatePosSale(actor, sale());

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.totalAmount).toBe("3800.00");
    expect(result.data.changeGiven).toBe("0.00");
    expect(result.data.amountTendered).toBe("3800.00");
    expect(result.data.paymentMethod).toBe("CASH");

    /*
     * La vente est **sans client** : elle ne crédite **aucun** point, et
     * n'en porte donc **aucun** (`A7` — l'invariant « points portés = points
     * crédités »).
     */
    expect(result.data.customerId).toBeNull();
    expect(result.data.loyaltyPointsEarned).toBe(0);

    const written = await testClient.sale.findUnique({
      where: { id: result.data.saleId },
      select: {
        status: true,
        invoiceNo: true,
        soldAt: true,
        paymentMethod: true,
        amountTendered: true,
        changeGiven: true,
        totalAmount: true,
        loyaltyPointsEarned: true,
        customerId: true,
        items: {
          select: {
            quantity: true,
            unitPrice: true,
            unitCost: true,
            isWholesale: true,
            detailPriceAuthorized: true,
          },
        },
        payments: { select: { method: true, amount: true } },
        stockMovements: { select: { type: true, quantity: true } },
      },
    });

    expect(written?.status).toBe("PAID");
    expect(written?.invoiceNo).toMatch(/^REC-[0-9]{8}-[0-9]{4}$/);
    expect(written?.soldAt).not.toBeNull();
    expect(written?.paymentMethod).toBe("CASH");
    expect(written?.amountTendered.toFixed(2)).toBe("3800.00");
    expect(written?.changeGiven.toFixed(2)).toBe("0.00");
    expect(written?.totalAmount.toFixed(2)).toBe("3800.00");

    // Le **coût unitaire est figé** (`RG-026`) et le prix appliqué est celui
    // du catalogue (`RG-008`).
    expect(written?.items[0]?.unitPrice.toFixed(2)).toBe("3800.00");
    expect(written?.items[0]?.unitCost.toFixed(2)).toBe(
      fromCentsToString(SELLABLE_COST_CENTS),
    );
    expect(written?.items[0]?.isWholesale).toBe(false);
    expect(written?.items[0]?.detailPriceAuthorized).toBe(false);

    // Le paiement est écrit **par mode** (`FCT-405`).
    expect(written?.payments).toHaveLength(1);
    expect(written?.payments[0]?.method).toBe("CASH");
    expect(written?.payments[0]?.amount.toFixed(2)).toBe("3800.00");

    // Le mouvement de sortie porte la quantité **signée** (`SALE_OUT`).
    expect(written?.stockMovements[0]?.type).toBe("SALE_OUT");
    expect(written?.stockMovements[0]?.quantity).toBe(-1);

    const after = await countWrites();

    expect(after.sales).toBe(before.sales + 1);
    expect(after.payments).toBe(before.payments + 1);
    expect(after.movements).toBe(before.movements + 1);
  });

  it("consomme le stock et les lots par FEFO (RG-006, A13)", async () => {
    const stockBefore = await testClient.product.findUniqueOrThrow({
      where: { id: sellableId },
      select: { currentStock: true },
    });
    const batchBefore = await testClient.productBatch.findFirstOrThrow({
      where: { productId: sellableId },
      select: { quantity: true },
    });

    const result = await validatePosSale(actor, sale());

    expect(result.ok).toBe(true);

    const stockAfter = await testClient.product.findUniqueOrThrow({
      where: { id: sellableId },
      select: { currentStock: true },
    });
    const batchAfter = await testClient.productBatch.findFirstOrThrow({
      where: { productId: sellableId },
      select: { quantity: true },
    });

    expect(stockAfter.currentStock).toBe(stockBefore.currentStock - 1);
    expect(batchAfter.quantity).toBe(batchBefore.quantity - 1);
  });

  it("refuse la vente et n'écrit rien quand le stock a disparu (A13)", async () => {
    const before = await countWrites();
    const stockBefore = await testClient.product.findUniqueOrThrow({
      where: { id: shortId },
      select: { currentStock: true },
    });

    const result = await validatePosSale(
      actor,
      sale({
        lines: [line(shortId, 5_000)],
        entries: [{ method: "CASH", amountCents: SHORT_PRICE_CENTS * 5 }],
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("stock-unavailable");

    const after = await countWrites();

    // **Rollback intégral** : aucune écriture n'a survécu.
    expect(after.sales).toBe(before.sales);
    expect(after.payments).toBe(before.payments);
    expect(after.debts).toBe(before.debts);
    expect(after.movements).toBe(before.movements);

    const stockAfter = await testClient.product.findUniqueOrThrow({
      where: { id: shortId },
      select: { currentStock: true },
    });

    expect(stockAfter.currentStock).toBe(stockBefore.currentStock);
  });

  it("refuse une remise supérieure à 10 % sans validation du PIN Manager (RG-009)", async () => {
    const before = await countWrites();

    const result = await validatePosSale(
      actor,
      sale({
        lines: [line(sellableId, 1_000, SELLABLE_PRICE_CENTS / 2)],
        entries: [
          { method: "CASH", amountCents: SELLABLE_PRICE_CENTS / 2 },
        ],
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("discount-requires-pin");

    const after = await countWrites();

    expect(after.sales).toBe(before.sales);
    expect(after.payments).toBe(before.payments);
    expect(after.movements).toBe(before.movements);
  });

  it("accepte une remise supérieure à 10 % validée par le PIN Manager (RG-009)", async () => {
    const token = await issueDiscountToken("Client fidèle");

    expect(token).not.toBeNull();

    const result = await validatePosSale(
      actor,
      sale({
        lines: [line(sellableId, 1_000, SELLABLE_PRICE_CENTS / 2)],
        entries: [
          { method: "CASH", amountCents: SELLABLE_PRICE_CENTS / 2 },
        ],
        managerAuthorizations:
          token === null ? [] : [{ token, reason: "Client fidèle" }],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.totalAmount).toBe("1900.00");
    expect(result.data.discountAmount).toBe("1900.00");
  });

  it("incrémente le flottant MoMo sans toucher aux espèces (RG-025)", async () => {
    const before = await testClient.shift.findUniqueOrThrow({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    const result = await validatePosSale(
      actor,
      sale({
        entries: [
          { method: "CASH", amountCents: 200_000 },
          { method: "MOMO", amountCents: 180_000, reference: "MP-P38A-1" },
        ],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.paymentMethod).toBe("SPLIT");
    expect(result.data.changeGiven).toBe("0.00");

    const after = await testClient.shift.findUniqueOrThrow({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    expect(after.momoFloat.minus(before.momoFloat).toFixed(2)).toBe(
      "1800.00",
    );
    expect(after.orangeFloat.minus(before.orangeFloat).toFixed(2)).toBe("0.00");

    // La **somme** des lignes de paiement vaut exactement le total.
    const written = await testClient.sale.findUniqueOrThrow({
      where: { id: result.data.saleId },
      select: { payments: { select: { method: true, amount: true } } },
    });

    const sum = written.payments.reduce(
      (total, payment) => total + Number(payment.amount.toString()),
      0,
    );

    expect(sum).toBe(3800);
  });

  it("ouvre la dette de crédit sans rien rapporter au tiroir (A6, RG-019)", async () => {
    const shiftBefore = await testClient.shift.findUniqueOrThrow({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: creditCustomerId },
      select: { loyaltyPoints: true },
    });

    const dueDate = formatIsoDate(new Date(Date.now() + 30 * 86_400_000));

    const result = await validatePosSale(
      actor,
      sale({
        customerId: creditCustomerId,
        entries: [{ method: "CREDIT", amountCents: SELLABLE_PRICE_CENTS }],
        credit: { customerId: creditCustomerId, dueDate },
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.paymentMethod).toBe("CREDIT");
    expect(result.data.amountTendered).toBe("0.00");
    expect(result.data.debt?.amount).toBe("3800.00");
    expect(result.data.debt?.dueDate).toBe(dueDate);

    const debt = await testClient.debt.findUniqueOrThrow({
      where: { saleId: result.data.saleId },
      select: {
        customerId: true,
        totalAmount: true,
        paidAmount: true,
        status: true,
        dueDate: true,
      },
    });

    expect(debt.customerId).toBe(creditCustomerId);
    expect(debt.totalAmount.toFixed(2)).toBe("3800.00");
    expect(debt.paidAmount.toFixed(2)).toBe("0.00");
    expect(debt.status).toBe("PENDING");

    const shiftAfter = await testClient.shift.findUniqueOrThrow({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    expect(shiftAfter.momoFloat.toFixed(2)).toBe(
      shiftBefore.momoFloat.toFixed(2),
    );
    expect(shiftAfter.orangeFloat.toFixed(2)).toBe(
      shiftBefore.orangeFloat.toFixed(2),
    );

    /*
     * La fidélité ne se gagne que sur l'argent **encaissé** : une vente
     * **100 % créditée** n'encaisse rien, elle ne produit donc **aucun**
     * point, et n'en crédite aucun au client crédité (`A7`).
     */
    expect(result.data.loyaltyPointsEarned).toBe(0);

    const written = await testClient.sale.findUniqueOrThrow({
      where: { id: result.data.saleId },
      select: { loyaltyPointsEarned: true, totalAmount: true },
    });

    expect(written.loyaltyPointsEarned).toBe(0);
    expect(written.totalAmount.toFixed(2)).toBe("3800.00");

    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: creditCustomerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);
  });

  it("associe le client optionnel et crédite ses points de fidélité (FCT-310, A7)", async () => {
    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    const result = await validatePosSale(actor, sale({ customerId }));

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.customerId).toBe(customerId);

    /*
     * L'invariant `A7` : les points **portés** par la vente sont
     * **exactement** les points **crédités** au client — ici
     * `⌊3 800 FCFA ÷ 1 000 FCFA⌋ = 3` points.
     */
    expect(result.data.loyaltyPointsEarned).toBe(3);

    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints - pointsBefore.loyaltyPoints).toBe(
      result.data.loyaltyPointsEarned,
    );
  });

  it("trace la vente dans le journal d'audit, en liste blanche (SEC-01, A12)", async () => {
    const result = await validatePosSale(actor, sale({ customerId }));

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const entry = await testClient.auditLog.findFirstOrThrow({
      where: {
        action: "SALE_VALIDATED",
        details: { contains: result.data.saleId },
      },
      select: { userId: true, action: true, details: true },
    });

    expect(entry.userId).toBe(actor.id);

    const details = JSON.parse(entry.details) as Record<string, unknown>;

    expect(Object.keys(details).sort()).toEqual([
      "cashierName",
      "credit",
      "customerId",
      "invoiceNo",
      "lineCount",
      "loyaltyPointsEarned",
      "occurredAt",
      "paymentMethods",
      "registerId",
      "registerName",
      "saleId",
      "shiftId",
      "total",
    ]);

    expect(details["invoiceNo"]).toBe(result.data.invoiceNo);
    expect(details["total"]).toBe("3800.00");
    expect(details["paymentMethods"]).toEqual(["CASH"]);
    expect(details["credit"]).toBeNull();
  });

  it("reprend un ticket suspendu : le ticket devient la vente (CDC v2.11)", async () => {
    const ticket = await testClient.sale.create({
      data: {
        invoiceNo: "SUSP-20260101-0001",
        registerId,
        shiftId,
        cashierId: actor.id,
        status: "OPEN",
        soldAt: null,
        subTotal: new Prisma.Decimal("3800.00"),
        discountAmount: new Prisma.Decimal("0"),
        totalAmount: new Prisma.Decimal("3800.00"),
        paymentMethod: null,
        amountTendered: new Prisma.Decimal("0"),
        changeGiven: new Prisma.Decimal("0"),
        items: {
          create: {
            productId: sellableId,
            quantity: 1,
            unitCost: new Prisma.Decimal("3200.00"),
            unitPrice: new Prisma.Decimal("3800.00"),
            totalPrice: new Prisma.Decimal("3800.00"),
          },
        },
      },
      select: { id: true },
    });

    const result = await validatePosSale(
      actor,
      sale({ sourceTicketId: ticket.id }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    // La vente **est** le ticket repris : même ligne, nouveau numéro de reçu
    // et date de vente.
    expect(result.data.saleId).toBe(ticket.id);
    expect(result.data.invoiceNo).toMatch(/^REC-[0-9]{8}-[0-9]{4}$/);

    const written = await testClient.sale.findUniqueOrThrow({
      where: { id: ticket.id },
      select: { status: true, invoiceNo: true, soldAt: true, items: true },
    });

    expect(written.status).toBe("PAID");
    expect(written.soldAt).not.toBeNull();
    expect(written.items).toHaveLength(1);
  });

  it("refuse la vente quand la caisse est clôturée (RG-020)", async () => {
    const before = await countWrites();

    const closed = await testClient.shift.create({
      data: {
        registerId,
        cashierId: actor.id,
        startingCash: new Prisma.Decimal("10000.00"),
        closedAt: new Date(),
      },
      select: { id: true },
    });

    const result = await validatePosSale(actor, sale({ shiftId: closed.id }));

    expect(result.ok).toBe(false);
    expect(result.code).toBe("shift-closed");

    const after = await countWrites();

    expect(after.sales).toBe(before.sales);

    await testClient.auditLog.deleteMany({
      where: { details: { contains: closed.id } },
    });
    await testClient.sale.deleteMany({ where: { shiftId: closed.id } });
    await testClient.shift.deleteMany({ where: { id: closed.id } });
  });

  it("refuse un panier vide (RG-011)", async () => {
    const result = await validatePosSale(actor, sale({ lines: [] }));

    expect(result.ok).toBe(false);
    expect(result.code).toBe("empty-cart");
  });

  it("refuse un paiement incomplet (RG-011)", async () => {
    const result = await validatePosSale(
      actor,
      sale({ entries: [{ method: "CASH", amountCents: 100_000 }] }),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("payment-incomplete");
  });

  it("refuse un crédit sans client (RG-016)", async () => {
    const result = await validatePosSale(
      actor,
      sale({
        entries: [{ method: "CREDIT", amountCents: SELLABLE_PRICE_CENTS }],
        credit: { customerId: null, dueDate: null },
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("credit-customer-required");
  });
});
