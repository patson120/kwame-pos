import "dotenv/config";

import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Tests du **service** de la conversion de fidélité à la caisse — sous-lot
 * `P4.1 bis` (`FCT-702`, `FCT-408`, `RG-001`, `RG-009`, `RG-019`, `SEC-01`,
 * `D2`, `D3`, `D5`, `D7`, `D8`, `D10`, `D11`, `D12`, `D15`).
 *
 * ## Ce que le test s'exécute dans un **schéma PostgreSQL isolé**
 *
 * Le fichier écrit dans un **schéma dédié**, dont les tables sont créées par
 * les migrations du projet : le client Prisma du schéma isolé **remplace** le
 * client partagé (`@/lib/db`) pour la seule durée de ce fichier — aucun code
 * de production n'est modifié.
 *
 * ## Les **cinq** preuves du sous-lot
 *
 * | # | Objet | Test |
 * | :--- | :--- | :--- |
 * | 1 | la conversion s'applique : débit, remise, points figés, solde figé, audit | `(1)` |
 * | 2 | le **rollback** est **intégral** si l'écriture échoue | `(2)` |
 * | 3 | le refus **sans permission** ⇒ **0** écriture | `(3)` |
 * | 4 | le remboursement restitue les points **consommés** | `(4)` |
 * | 5 | la **suspension** ne débite **aucun** point | `(5)` |
 */

/**
 * Client Prisma du schéma isolé et URL de connexion correspondante.
 */
const { testDatabaseUrl } = vi.hoisted(() => {
  const base = new URL(
    process.env["DATABASE_URL"] ??
      "postgresql://kwame:kwame_dev_2026@127.0.0.1:5432/kwame?schema=public",
  );

  base.searchParams.set("schema", "p41bis_isolated");

  return { testDatabaseUrl: base.toString() };
});

/**
 * Le client du schéma isolé **remplace** le client partagé pour ce fichier.
 */
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");

  return {
    prisma: new PrismaClient({ datasourceUrl: testDatabaseUrl }),
  };
});

/**
 * Le moteur i18n de `next-intl` n'est pas disponible hors requête Next :
 * le test fournit un traducteur **buildé sur les vrais catalogues** — les
 * libellés testés sont donc bien ceux de l'application.
 */
vi.mock("next-intl/server", async () => {
  const { messageCatalogs } = await import("@/i18n/messages");

  return {
    getTranslations: ({
      locale,
      namespace,
    }: {
      readonly locale: string;
      readonly namespace: string;
    }) => {
      const catalog = messageCatalogs[
        locale === "en" ? "en" : "fr"
      ] as unknown as Record<string, unknown>;

      return (key: string, values?: Record<string, string>): string => {
        let node: unknown = catalog;
        let message = "";

        for (const part of [namespace, ...key.split(".")]) {
          node = (node as Record<string, unknown>)[part];
        }

        message = String(node);

        for (const [name, replacement] of Object.entries(values ?? {})) {
          message = message.replaceAll(`{${name}}`, replacement);
        }

        return message;
      };
    },
  };
});

/**
 * La lecture des cookies n'a pas lieu ici : la locale est toujours
 * imposée par le test.
 *
 * `cookies()` est **asynchrone** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : le mock renvoie une **Promesse**, comme l'API réelle.
 */
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));

const { prisma: testClient } = await import("@/lib/db");
const { formatIsoDate } = await import("@/lib/pos-credit");
const { requestManagerAuthorization } = await import(
  "@/server/sales/manager-authorization"
);
const { validatePosSale } = await import("@/server/sales/sale-service");
const { readPosReceipt } = await import("@/server/sales/receipt");
const { refundSale } = await import("@/server/sales/refund-service");
const { suspendTicket } = await import("@/server/sales/tickets");

/** Type de la vente transmise au service de validation. */
type ValidateSaleInput = Parameters<typeof validatePosSale>[1];

/** Code PIN du responsable (porteur de `management`). */
const MANAGER_PIN = "1111";

/** Prix de vente du produit, en centimes (3 800 FCFA). */
const PRICE_CENTS = 380_000;

/** Coût unitaire du produit, en centimes (3 200 FCFA). */
const COST_CENTS = 320_000;

/** Valeur d'un point de fidélité, en FCFA. */
const POINT_VALUE = 1000;

/** Motif signé utilisé par les tests. */
const REASON = "Fidélité";

/** Permissions du caissier du test : `checkout` **et** `discounts`. */
const CASHIER_CAPABILITIES = ["checkout", "discounts"] as const;

/** Identifiant de la caisse créée par le test. */
let registerId = "";

/** Identifiant du shift ouvert créé par le test. */
let shiftId = "";

/** Identifiant du produit vendu. */
let productId = "";

/** Identifiant du produit en rupture. */
let shortId = "";

/** Identifiant du client fidèle. */
let customerId = "";

/**
 * Auteur des ventes du test — un caissier créé pour la preuve.
 */
const actor: { id: string; name: string } = { id: "", name: "Caissier P4.1 bis" };

/**
 * Capacités de l'acteur des ventes.
 */
const actorCapabilities = [...CASHIER_CAPABILITIES];

/**
 * Garantit que le schéma isolé porte **exactement** les migrations du
 * projet.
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

/**
 * Construit une ligne de panier transmise au serveur.
 *
 * @param productId_ Produit de la ligne.
 * @param quantityMilli Quantité en milli-unités.
 * @returns La ligne transmise.
 */
function line(
  productId_: string,
  quantityMilli = 1_000,
): ValidateSaleInput["lines"][number] {
  return {
    productId: productId_,
    quantityMilli,
    discountCents: 0,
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
function sale(overrides: Partial<ValidateSaleInput> = {}): ValidateSaleInput {
  return {
    shiftId,
    sourceTicketId: null,
    customerId: null,
    lines: [line(productId)],
    ticketDiscountCents: 0,
    entries: [{ method: "CASH", amountCents: PRICE_CENTS }],
    credit: null,
    managerAuthorizations: [],
    loyaltyPointsToRedeem: 0,
    ...overrides,
  };
}

/**
 * Compte les écritures de la vente sur le shift du test.
 */
async function countWrites(): Promise<{
  readonly sales: number;
  readonly payments: number;
  readonly movements: number;
  readonly audits: number;
  readonly saleAudits: number;
}> {
  return {
    sales: await testClient.sale.count({ where: { shiftId } }),
    payments: await testClient.paymentDetail.count({
      where: { sale: { shiftId } },
    }),
    movements: await testClient.stockMovement.count({
      where: { sale: { shiftId } },
    }),
    audits: await testClient.auditLog.count({
      where: { action: "LOYALTY_CONVERSION_APPLIED" },
    }),
    saleAudits: await testClient.auditLog.count({
      where: { action: "SALE_VALIDATED" },
    }),
  };
}

/**
 * Émet une autorisation de portée `REFUND` liée à une vente.
 *
 * @param saleId Vente visée.
 * @returns Le jeton signé, ou `null` si l'émission a échoué.
 */
async function issueRefundToken(saleId: string): Promise<string | null> {
  const result = await requestManagerAuthorization({
    pin: MANAGER_PIN,
    scope: "REFUND",
    reason: REASON,
    sale: { saleId },
  });

  return result.ok ? result.token : null;
}

describe("conversion de fidélité à la caisse — service (P4.1 bis)", () => {
  beforeAll(async () => {
    await ensureIsolatedSchema();

    await testClient.auditLog.deleteMany({});
    await testClient.stockMovement.deleteMany({});
    await testClient.paymentDetail.deleteMany({});
    await testClient.debt.deleteMany({});
    await testClient.saleItem.deleteMany({});
    await testClient.sale.deleteMany({});
    await testClient.shiftCashMovement.deleteMany({});
    await testClient.shift.deleteMany({});
    await testClient.register.deleteMany({});
    await testClient.customer.deleteMany({});
    await testClient.productBatch.deleteMany({});
    await testClient.product.deleteMany({});
    await testClient.category.deleteMany({});
    await testClient.shopSettings.deleteMany({});
    await testClient.rolePermission.deleteMany({});
    await testClient.user.deleteMany({});

    const category = await testClient.category.create({
      data: { nameFr: "Preuve P4.1 bis", nameEn: "Proof P4.1 bis" },
      select: { id: true },
    });

    const cashier = await testClient.user.create({
      data: {
        name: actor.name,
        email: "p41bis-cashier@example.test",
        pinCode: bcrypt.hashSync("2222", 10),
        role: "CASHIER",
      },
      select: { id: true },
    });

    actor.id = cashier.id;

    await testClient.user.create({
      data: {
        name: "Responsable de preuve P4.1 bis",
        email: "p41bis-manager@example.test",
        pinCode: bcrypt.hashSync(MANAGER_PIN, 10),
        role: "MANAGER",
      },
      select: { id: true },
    });

    await testClient.rolePermission.createMany({
      data: [
        { role: "CASHIER", capability: "checkout", granted: true },
        { role: "CASHIER", capability: "debts", granted: true },
        { role: "CASHIER", capability: "discounts", granted: true },
        { role: "CASHIER", capability: "management", granted: false },
      ],
    });

    await testClient.shopSettings.create({
      data: {
        id: "shop-default",
        shopName: "KWAMÉ POS Super-App",
        loyaltyPointValue: POINT_VALUE,
      },
      select: { id: true },
    });

    const register = await testClient.register.create({
      data: { name: "Caisse de test P4.1 bis", isOpen: true },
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

    const product = await testClient.product.create({
      data: {
        name: "Article fidèle P4.1 bis",
        barcode: "6999900004001",
        categoryId: category.id,
        unit: "pièce",
        costPrice: new Prisma.Decimal(COST_CENTS).div(100),
        sellPrice: new Prisma.Decimal(PRICE_CENTS).div(100),
        currentStock: 10,
        batches: {
          create: {
            batchNumber: "LOT-P41BIS-001",
            quantity: 10,
            expirationDate: new Date(Date.now() + 180 * 86_400_000),
          },
        },
      },
      select: { id: true },
    });

    productId = product.id;

    const short = await testClient.product.create({
      data: {
        name: "Article en rupture P4.1 bis",
        barcode: "6999900004002",
        categoryId: category.id,
        unit: "pièce",
        costPrice: new Prisma.Decimal("500.00"),
        sellPrice: new Prisma.Decimal("1000.00"),
        currentStock: 1,
        batches: {
          create: {
            batchNumber: "LOT-P41BIS-002",
            quantity: 1,
            expirationDate: new Date(Date.now() + 180 * 86_400_000),
          },
        },
      },
      select: { id: true },
    });

    shortId = short.id;

    const customer = await testClient.customer.create({
      data: {
        name: "Client fidèle P4.1 bis",
        phone: "690000051",
        creditLimit: new Prisma.Decimal("100000.00"),
        loyaltyPoints: 36,
      },
      select: { id: true },
    });

    customerId = customer.id;
  });

  afterAll(async () => {
    await testClient.$disconnect();
  });

  it("(1) la conversion s'applique : débit, remise, points figés, solde figé et audit (D2, D5)", async () => {
    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    const result = await validatePosSale(
      { id: actor.id, name: actor.name, capabilities: actorCapabilities },
      sale({
        customerId,
        loyaltyPointsToRedeem: 2,
        entries: [{ method: "CASH", amountCents: PRICE_CENTS - 200_000 }],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /*
     * La remise de fidélité **réduit** le total à payer : le plan couvre le
     * total **réduit** (`D6`).
     */
    expect(result.data.totalAmount).toBe("1800.00");
    expect(result.data.discountAmount).toBe("2000.00");
    expect(result.data.loyaltyPointsRedeemed).toBe(2);
    expect(result.data.loyaltyConversionAmount).toBe("2000.00");

    /*
     * La **valeur réglée** vaut 1 800 FCFA encaissés + 2 000 FCFA convertis
     * = 3 800 FCFA : la vente rapporte **3** points (`D7`) — le crédit est
     * exclu (`RG-019`).
     */
    expect(result.data.loyaltyPointsEarned).toBe(3);

    const written = await testClient.sale.findUniqueOrThrow({
      where: { id: result.data.saleId },
      select: {
        discountAmount: true,
        totalAmount: true,
        loyaltyPointsRedeemed: true,
        loyaltyPointsEarned: true,
        loyaltyPointsBalanceAfter: true,
      },
    });

    expect(written.discountAmount.toFixed(2)).toBe("2000.00");
    expect(written.totalAmount.toFixed(2)).toBe("1800.00");
    expect(written.loyaltyPointsRedeemed).toBe(2);
    expect(written.loyaltyPointsEarned).toBe(3);

    /*
     * Le solde est **figé** après gain **et** débit (`CDC v2.21`) :
     * 36 − 2 (débit) + 3 (gain) = 37.
     */
    expect(written.loyaltyPointsBalanceAfter).toBe(37);

    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints + 1);
    expect(pointsAfter.loyaltyPoints).toBe(37);

    const entry = await testClient.auditLog.findFirstOrThrow({
      where: {
        action: "LOYALTY_CONVERSION_APPLIED",
        details: { contains: result.data.saleId },
      },
      select: { userId: true, details: true },
    });

    expect(entry.userId).toBe(actor.id);

    const details = JSON.parse(entry.details) as Record<string, unknown>;

    expect(details["loyaltyPointsRedeemed"]).toBe(2);
    expect(details["loyaltyConversionAmount"]).toBe("2000.00");
    expect(details["customerId"]).toBe(customerId);
  });

  it("(2) le rollback est intégral : un échec après le débit annule tout (RG-001, D5)", async () => {
    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    const before = await countWrites();

    const result = await validatePosSale(
      { id: actor.id, name: actor.name, capabilities: actorCapabilities },
      sale({
        customerId,
        loyaltyPointsToRedeem: 2,
        lines: [line(shortId, 5_000)],
        entries: [{ method: "CASH", amountCents: 3_000_000 }],
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("stock-unavailable");

    const after = await countWrites();

    expect(after.sales).toBe(before.sales);
    expect(after.payments).toBe(before.payments);
    expect(after.movements).toBe(before.movements);
    expect(after.audits).toBe(before.audits);

    /*
     * Le **débit** des points est annulé avec le reste : le client n'a rien
     * perdu.
     */
    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);
  });

  it("(3) sans la permission `discounts`, la vente est refusée et rien n'est écrit (D12)", async () => {
    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    const before = await countWrites();

    const result = await validatePosSale(
      { id: actor.id, name: actor.name, capabilities: ["checkout"] },
      sale({
        customerId,
        loyaltyPointsToRedeem: 2,
        entries: [{ method: "CASH", amountCents: PRICE_CENTS - 200_000 }],
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("loyalty-conversion-forbidden");

    const after = await countWrites();

    expect(after.sales).toBe(before.sales);
    expect(after.payments).toBe(before.payments);
    expect(after.movements).toBe(before.movements);
    expect(after.audits).toBe(before.audits);

    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);
  });

  it("(4) le remboursement restitue les points consommés et les points gagnés (FCT-408, D11)", async () => {
    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    const result = await validatePosSale(
      { id: actor.id, name: actor.name, capabilities: actorCapabilities },
      sale({
        customerId,
        loyaltyPointsToRedeem: 2,
        entries: [{ method: "CASH", amountCents: PRICE_CENTS - 200_000 }],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const saleId = result.data.saleId;
    const token = await issueRefundToken(saleId);

    expect(token).not.toBeNull();

    const refund = await refundSale(
      { id: actor.id, name: actor.name },
      {
        saleId,
        reason: REASON,
        token: token ?? "",
        restockExpirations: [
          { productId, expirationDate: "2027-06-30" },
        ],
      },
    );

    expect(refund.ok).toBe(true);

    if (!refund.ok) {
      return;
    }

    expect(refund.data.loyaltyPointsRestored).toBe(3);
    expect(refund.data.loyaltyPointsRedeemedRestored).toBe(2);

    /*
     * Le solde est **restitué** : le client n'a rien perdu, ni les points
     * gagnés, ni les points consommés.
     */
    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);
  });

  it("(5) la suspension ne débite aucun point (D10)", async () => {
    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    const result = await suspendTicket(
      { id: actor.id, name: actor.name, capabilities: actorCapabilities },
      {
        shiftId,
        ticketName: "Ticket fidèle",
        customerId,
        sourceSaleId: null,
        lines: [
          {
            productId,
            quantityMilli: 1_000,
            discountCents: 0,
            note: "",
          },
        ],
        ticketDiscountCents: 0,
        managerAuthorizations: [],
      },
    );

    expect(result.ok).toBe(true);

    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);

    const ticket = await testClient.sale.findFirstOrThrow({
      where: { shiftId, status: "OPEN" },
      select: { loyaltyPointsRedeemed: true },
    });

    // Le ticket suspendu **ne porte aucune** conversion.
    expect(ticket.loyaltyPointsRedeemed).toBe(0);
  });

  it("(6) un solde insuffisant est un refus **fatal** : la vente est refusée et rien n'est écrit (D3, C3)", async () => {
    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    const before = await countWrites();

    const result = await validatePosSale(
      { id: actor.id, name: actor.name, capabilities: actorCapabilities },
      sale({
        customerId,
        loyaltyPointsToRedeem: 10_000,
        entries: [{ method: "CASH", amountCents: PRICE_CENTS - 200_000 }],
      }),
    );

    /*
     * La conversion demandée est **refusée** : le refus est **explicite** et
     * porte un **code dédié** (`C3`). La cause du refus accompagne le code :
     * le caissier sait que le problème est la **fidélité**, et non le
     * règlement.
     */
    expect(result.ok).toBe(false);
    expect(result.code).toBe("loyalty-conversion-refused");

    if (result.ok) {
      return;
    }

    expect(result.loyaltyConversionRefusal).toBe("insufficient-points");

    const after = await countWrites();

    // **Aucune** écriture ne subsiste : ni vente, ni paiement, ni mouvement.
    expect(after.sales).toBe(before.sales);
    expect(after.payments).toBe(before.payments);
    expect(after.movements).toBe(before.movements);

    // **Aucune** trace d'audit : ni de vente, ni de conversion.
    expect(after.audits).toBe(before.audits);
    expect(after.saleAudits).toBe(before.saleAudits);

    // Le **solde du client** est inchangé : aucun point n'a été débité.
    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);
  });

  it("(9) la majoration : un plan qui couvre le total plein n'est pas encaissé au prix plein (C3)", async () => {
    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    const before = await countWrites();

    /*
     * Le plan couvre le **total plein** (3 800 FCFA) alors qu'une conversion
     * a été demandée — et refusée. Avant la correction `C3`, la conversion
     * était annulée **en silence**, le serveur recalculait le total plein et
     * la vente était **encaissée au prix plein** : le client payait le prix
     * annoncé au caissier, sans que personne ne soit informé.
     *
     * Le refus est désormais **fatal** : la vente n'est pas encaissée.
     */
    const result = await validatePosSale(
      { id: actor.id, name: actor.name, capabilities: actorCapabilities },
      sale({
        customerId,
        loyaltyPointsToRedeem: 10_000,
        entries: [{ method: "CASH", amountCents: PRICE_CENTS }],
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("loyalty-conversion-refused");

    if (result.ok) {
      return;
    }

    expect(result.loyaltyConversionRefusal).toBe("insufficient-points");

    const after = await countWrites();

    // **Aucune** vente n'a été écrite : le ticket n'est pas encaissé.
    expect(after.sales).toBe(before.sales);
    expect(after.payments).toBe(before.payments);
    expect(after.movements).toBe(before.movements);
    expect(after.audits).toBe(before.audits);
    expect(after.saleAudits).toBe(before.saleAudits);

    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);
  });

  it("(10) non-régression : une vente sans conversion demandée se comporte comme avant (C3)", async () => {
    const result = await validatePosSale(
      { id: actor.id, name: actor.name, capabilities: actorCapabilities },
      sale({
        customerId,
        loyaltyPointsToRedeem: 0,
        entries: [{ method: "CASH", amountCents: PRICE_CENTS }],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    // La vente est encaissée au **total plein**, sans remise de fidélité.
    expect(result.data.totalAmount).toBe("3800.00");
    expect(result.data.discountAmount).toBe("0.00");
    expect(result.data.loyaltyPointsRedeemed).toBe(0);
    expect(result.data.loyaltyConversionAmount).toBe("0.00");

    // Aucun refus de conversion n'accompagne la vente.
    expect("loyaltyConversionRefusal" in result).toBe(false);
  });

  it("(8) le reçu porte la ligne conditionnelle, et son montant reste figé (D9, CDC v2.21)", async () => {
    const result = await validatePosSale(
      { id: actor.id, name: actor.name, capabilities: actorCapabilities },
      sale({
        customerId,
        loyaltyPointsToRedeem: 2,
        entries: [{ method: "CASH", amountCents: PRICE_CENTS - 200_000 }],
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    const saleId = result.data.saleId;

    /*
     * La boutique **change la valeur du point** après la vente : le reçu
     * **réimprimé** doit néanmoins porter le montant **exactement** appliqué
     * le jour de la vente (`CDC v2.21` : « une réimpression est rigoureusement
     * identique »).
     */
    await testClient.shopSettings.update({
      where: { id: "shop-default" },
      data: { loyaltyPointValue: 2000 },
    });

    try {
      const receipt = await readPosReceipt(saleId, "fr");

      expect(receipt).not.toBeNull();

      if (receipt === null) {
        return;
      }

      const lines = receipt.text.split("\n");
      const discountIndex = lines.findIndex((line) =>
        line.startsWith("Remise"),
      );
      const redeemedIndex = lines.findIndex((line) =>
        line.startsWith("Dont fidélité"),
      );
      const totalIndex = lines.findIndex((line) => line.startsWith("TOTAL"));

      // La ligne est **entre** la remise et le total (`D9`).
      expect(redeemedIndex).toBe(discountIndex + 1);
      expect(totalIndex).toBe(redeemedIndex + 1);

      // Le montant est celui de la vente, **pas** celui de la valeur en vigueur.
      expect(lines[redeemedIndex]).toBe(
        "Dont fidélité : -2 points (-2\u00A0000 FCFA)",
      );
      expect(receipt.text).not.toContain("-4 000 FCFA");
    } finally {
      await testClient.shopSettings.update({
        where: { id: "shop-default" },
        data: { loyaltyPointValue: POINT_VALUE },
      });
    }
  });

  it("(7) le crédit porte sur le total réduit (D8)", async () => {
    const dueDate = formatIsoDate(new Date(Date.now() + 30 * 86_400_000));

    const result = await validatePosSale(
      { id: actor.id, name: actor.name, capabilities: actorCapabilities },
      sale({
        customerId,
        loyaltyPointsToRedeem: 2,
        entries: [{ method: "CREDIT", amountCents: PRICE_CENTS - 200_000 }],
        credit: { customerId, dueDate },
      }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.totalAmount).toBe("1800.00");
    expect(result.data.debt?.amount).toBe("1800.00");

    const debt = await testClient.debt.findUniqueOrThrow({
      where: { saleId: result.data.saleId },
      select: { totalAmount: true, status: true },
    });

    expect(debt.totalAmount.toFixed(2)).toBe("1800.00");
    expect(debt.status).toBe("PENDING");
  });
});
