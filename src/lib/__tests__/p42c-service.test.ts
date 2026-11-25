import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { getCustomerHistory } from "@/server/customers/history-service";

/**
 * Tests du **service serveur** de l'historique client — sous-lot `P4.2c`
 * (`FCT-706`, `RG-018`, `RG-019`, `RG-029`, `I18N-03`, `I18N-04`, `SEC-01`,
 * `CTX-04`, décisions `D2` à `D18`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * `§14` du CDC. Les **fixtures** portent des identifiants dédiés
 * (`690000111`…) : nul autre test ne les utilise.
 *
 * ## Ce que le test prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | la fiche **complète** : ventes, dettes, remboursements, points |
 * | (b) | la consultation n'écrit **rien** : ni ligne, ni entrée d'audit (`D10`) |
 * | (c) | un client **inexistant** donne un refus **typé** (`null`) |
 * | (d) | la pagination : page 1, page 2, page **hors borne** (`D9`) |
 * | (e) | le ticket **suspendu** (`OPEN`) n'apparaît **pas** dans l'historique (`D3`) |
 */

/** Préfixe des noms de fixture : il permet de nettoyer sans ambiguïté. */
const MARKER = "Preuve P4.2c";

/** Téléphone canonique du client de la preuve. */
const PHONE = "690000111";

/** Date de référence de la preuve (jour d'affaires). */
const TODAY = "2026-06-01";

/** Séparateur de milliers : **espace insécable** (`RG-029`). */
const NBSP = "\u00A0";

/** Identifiant du client de la preuve. */
let customerId = "";

/** Identifiant de la caisse créée par la preuve. */
let registerId = "";

/** Identifiant du shift créé par la preuve. */
let shiftId = "";

/** Identifiant du produit emprunté au catalogue du seed. */
let productId = "";

/** Identifiant du caissier (ADMIN du seed). */
let cashierId = "";

/**
 * Crée une vente de fixture.
 *
 * @param invoiceNo Numéro de reçu unique.
 * @param status Statut de la vente.
 * @param total Montant total de la vente.
 * @param soldAt Date de vente (`null` pour un ticket suspendu).
 * @returns L'identifiant de la vente créée.
 */
async function createSale(
  invoiceNo: string,
  status: "PAID" | "REFUNDED" | "OPEN",
  total: string,
  soldAt: Date | null,
): Promise<string> {
  const sale = await prisma.sale.create({
    data: {
      invoiceNo,
      registerId,
      shiftId,
      cashierId,
      customerId,
      status,
      soldAt,
      subTotal: new Prisma.Decimal(total),
      discountAmount: new Prisma.Decimal("0.00"),
      totalAmount: new Prisma.Decimal(total),
      paymentMethod: status === "OPEN" ? null : "CASH",
      amountTendered: new Prisma.Decimal(total),
      changeGiven: new Prisma.Decimal("0.00"),
      loyaltyPointsEarned: status === "PAID" ? 3 : 0,
      loyaltyPointsRedeemed: status === "PAID" ? 1 : 0,
      loyaltyPointsBalanceAfter: status === "PAID" ? 2 : null,
    },
    select: { id: true },
  });

  if (status !== "OPEN") {
    await prisma.saleItem.create({
      data: {
        saleId: sale.id,
        productId,
        quantity: 2,
        unitCost: new Prisma.Decimal("2900.00"),
        unitPrice: new Prisma.Decimal("3500.00"),
        discount: new Prisma.Decimal("0.00"),
        totalPrice: new Prisma.Decimal(total),
        isWholesale: false,
        detailPriceAuthorized: false,
      },
    });
  }

  return sale.id;
}

describe("historique client — service serveur (P4.2c)", () => {
  beforeAll(async () => {
    const cashier = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true },
    });

    if (cashier === null) {
      throw new Error("ADMIN du seed introuvable");
    }

    cashierId = cashier.id;

    const product = await prisma.product.findFirst({
      select: { id: true },
    });

    if (product === null) {
      throw new Error("produit du seed introuvable");
    }

    productId = product.id;

    const customer = await prisma.customer.create({
      data: {
        name: `Awa ${MARKER}`,
        phone: PHONE,
        address: "Bamboushe",
        preferredLang: "FR",
        creditLimit: new Prisma.Decimal("100000.00"),
        loyaltyPoints: 2,
      },
      select: { id: true },
    });

    customerId = customer.id;

    const register = await prisma.register.create({
      data: { name: `Caisse ${MARKER}`, isOpen: false },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId,
        openedAt: new Date("2026-05-01T08:00:00.000Z"),
        startingCash: new Prisma.Decimal("0.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    /* Une vente payée, une vente remboursée, un ticket suspendu. */
    await createSale(
      `REC-P42C-PAID-0001`,
      "PAID",
      "15000.00",
      new Date("2026-05-20T10:00:00.000Z"),
    );
    await createSale(
      `REC-P42C-REFUNDED-0001`,
      "REFUNDED",
      "5000.00",
      new Date("2026-05-25T10:00:00.000Z"),
    );
    await createSale(
      `SUSP-P42C-OPEN-0001`,
      "OPEN",
      "9000.00",
      null,
    );

    /* Une dette en attente, et une dette échue partiellement remboursée. */
    await prisma.debt.create({
      data: {
        customerId,
        totalAmount: new Prisma.Decimal("12000.00"),
        paidAmount: new Prisma.Decimal("0.00"),
        dueDate: new Date("2026-06-20T12:00:00.000Z"),
        status: "PENDING",
      },
    });

    const overdue = await prisma.debt.create({
      data: {
        customerId,
        totalAmount: new Prisma.Decimal("8000.00"),
        paidAmount: new Prisma.Decimal("3000.00"),
        dueDate: new Date("2026-05-01T12:00:00.000Z"),
        status: "PARTIAL",
      },
      select: { id: true },
    });

    await prisma.debtPayment.create({
      data: {
        debtId: overdue.id,
        amount: new Prisma.Decimal("3000.00"),
        method: "CASH",
        reference: null,
        remainingAfter: new Prisma.Decimal("5000.00"),
        userId: cashierId,
        createdAt: new Date("2026-05-10T12:00:00.000Z"),
      },
    });
  });

  afterAll(async () => {
    await prisma.saleItem.deleteMany({
      where: { sale: { customerId } },
    });
    await prisma.sale.deleteMany({ where: { customerId } });
    await prisma.debtPayment.deleteMany({
      where: { debt: { customerId } },
    });
    await prisma.debt.deleteMany({ where: { customerId } });
    await prisma.customer.deleteMany({ where: { name: { contains: MARKER } } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });

    await prisma.$disconnect();
  });

  it("(a) renvoie la fiche complète : ventes, dettes, remboursements, points", async () => {
    const result = await getCustomerHistory({
      customerId,
      salesPage: 1,
      debtsPage: 1,
      today: TODAY,
    });

    expect(result).not.toBeNull();

    if (result === null) {
      throw new Error("fiche absente");
    }

    /* Le client. */
    expect(result.customer.id).toBe(customerId);
    expect(result.customer.name).toContain(MARKER);
    expect(result.customer.phone).toBe(PHONE);
    expect(result.customer.creditLimit).toBe("100000.00");

    /* Les agrégats (`D4`). */
    expect(result.aggregates.paidSaleCount).toBe(1);
    expect(result.aggregates.refundedSaleCount).toBe(1);
    expect(result.aggregates.openSaleCount).toBe(1);
    expect(result.aggregates.totalPurchases).toBe("15000.00");
    expect(result.aggregates.totalRefunded).toBe("5000.00");
    // L'encours : 12 000 (en attente) + 5 000 (reste de la dette échue).
    expect(result.aggregates.outstanding).toBe("17000.00");
    expect(result.aggregates.totalDebtPayments).toBe("3000.00");
    expect(result.aggregates.pointsEarned).toBe(3);
    expect(result.aggregates.pointsRedeemed).toBe(1);
    expect(result.aggregates.pointsBalance).toBe(2);

    /* Les ventes : les plus récentes d'abord. */
    expect(result.sales.total).toBe(2);
    expect(result.sales.items).toHaveLength(2);
    expect(result.sales.items[0]?.invoiceNo).toBe("REC-P42C-REFUNDED-0001");
    expect(result.sales.items[0]?.status).toBe("REFUNDED");
    expect(result.sales.items[1]?.invoiceNo).toBe("REC-P42C-PAID-0001");
    expect(result.sales.items[1]?.status).toBe("PAID");
    expect(result.sales.items[1]?.totalAmount).toBe("15000.00");
    expect(result.sales.items[1]?.cashierName.length).toBeGreaterThan(0);
    expect(result.sales.items[1]?.loyaltyPointsEarned).toBe(3);
    expect(result.sales.items[1]?.loyaltyPointsRedeemed).toBe(1);
    expect(result.sales.items[1]?.loyaltyPointsBalanceAfter).toBe(2);
    expect(result.sales.items[1]?.items).toHaveLength(1);
    expect(result.sales.items[1]?.items[0]?.quantity).toBe(2);

    /* Les dettes : par échéance croissante. */
    expect(result.debts.total).toBe(2);
    expect(result.debts.items).toHaveLength(2);
    expect(result.debts.items[0]?.dueDate).toBe("2026-05-01");
    expect(result.debts.items[0]?.status).toBe("OVERDUE");
    expect(result.debts.items[0]?.daysLate).toBe(31);
    expect(result.debts.items[0]?.isUrgent).toBe(true);
    expect(result.debts.items[0]?.remainingAmount).toBe("5000.00");
    expect(result.debts.items[0]?.payments).toHaveLength(1);
    expect(result.debts.items[0]?.payments[0]?.amount).toBe("3000.00");
    // Le solde restant dû est **figé** sur le remboursement (`CDC v2.22`).
    expect(result.debts.items[0]?.payments[0]?.remainingAfter).toBe("5000.00");
    expect(result.debts.items[0]?.payments[0]?.cashierName.length).toBeGreaterThan(
      0,
    );
    expect(result.debts.items[1]?.dueDate).toBe("2026-06-20");
    expect(result.debts.items[1]?.status).toBe("PENDING");
    expect(result.debts.items[1]?.isUrgent).toBe(false);
  });

  it("(b) n'écrit rien : ni ligne, ni entrée d'audit (D10, SEC-01)", async () => {
    const before = {
      sales: await prisma.sale.count({ where: { customerId } }),
      saleItems: await prisma.saleItem.count({
        where: { sale: { customerId } },
      }),
      debts: await prisma.debt.count({ where: { customerId } }),
      payments: await prisma.debtPayment.count({
        where: { debt: { customerId } },
      }),
      customers: await prisma.customer.count({
        where: { name: { contains: MARKER } },
      }),
      audits: await prisma.auditLog.count(),
    };

    await getCustomerHistory({
      customerId,
      salesPage: 1,
      debtsPage: 1,
      today: TODAY,
    });
    await getCustomerHistory({
      customerId,
      salesPage: 1,
      debtsPage: 1,
      today: TODAY,
    });

    const after = {
      sales: await prisma.sale.count({ where: { customerId } }),
      saleItems: await prisma.saleItem.count({
        where: { sale: { customerId } },
      }),
      debts: await prisma.debt.count({ where: { customerId } }),
      payments: await prisma.debtPayment.count({
        where: { debt: { customerId } },
      }),
      customers: await prisma.customer.count({
        where: { name: { contains: MARKER } },
      }),
      audits: await prisma.auditLog.count(),
    };

    expect(after).toEqual(before);

    /* La consultation n'écrit **aucune** entrée d'audit pour ce client. */
    const entries = await prisma.auditLog.findMany({
      where: { details: { contains: customerId } },
      select: { id: true },
    });

    expect(entries).toHaveLength(0);
  });

  it("(c) refuse un client inexistant par un résultat typé (D11)", async () => {
    const result = await getCustomerHistory({
      customerId: "client-inexistant-p42c",
      salesPage: 1,
      debtsPage: 1,
      today: TODAY,
    });

    expect(result).toBeNull();

    const empty = await getCustomerHistory({
      customerId: "   ",
      salesPage: 1,
      debtsPage: 1,
      today: TODAY,
    });

    expect(empty).toBeNull();
  });

  it("(d) pagine les ventes et les dettes (D9)", async () => {
    const first = await getCustomerHistory({
      customerId,
      salesPage: 1,
      debtsPage: 1,
      pageSize: 1,
      today: TODAY,
    });

    expect(first?.sales.items).toHaveLength(1);
    expect(first?.sales.total).toBe(2);
    expect(first?.sales.pageCount).toBe(2);
    expect(first?.sales.items[0]?.invoiceNo).toBe("REC-P42C-REFUNDED-0001");

    const second = await getCustomerHistory({
      customerId,
      salesPage: 2,
      debtsPage: 1,
      pageSize: 1,
      today: TODAY,
    });

    expect(second?.sales.items).toHaveLength(1);
    expect(second?.sales.page).toBe(2);
    expect(second?.sales.items[0]?.invoiceNo).toBe("REC-P42C-PAID-0001");

    /* Les dettes sont paginées **indépendamment** des ventes. */
    const debtsPage2 = await getCustomerHistory({
      customerId,
      salesPage: 1,
      debtsPage: 2,
      pageSize: 1,
      today: TODAY,
    });

    expect(debtsPage2?.debts.items).toHaveLength(1);
    expect(debtsPage2?.debts.items[0]?.dueDate).toBe("2026-06-20");

    /* Une page hors borne est ramenée à la dernière page. */
    const beyond = await getCustomerHistory({
      customerId,
      salesPage: 99,
      debtsPage: 99,
      pageSize: 1,
      today: TODAY,
    });

    expect(beyond?.sales.page).toBe(2);
    expect(beyond?.sales.items).toHaveLength(1);
    expect(beyond?.debts.page).toBe(2);
    expect(beyond?.debts.items).toHaveLength(1);
  });

  it("(e) exclut le ticket suspendu de l'historique, mais le compte (D3)", async () => {
    const result = await getCustomerHistory({
      customerId,
      salesPage: 1,
      debtsPage: 1,
      today: TODAY,
    });

    const invoiceNumbers = (result?.sales.items ?? []).map(
      (sale) => sale.invoiceNo,
    );

    // Le ticket suspendu **n'apparaît pas** dans la liste des ventes.
    expect(invoiceNumbers).not.toContain("SUSP-P42C-OPEN-0001");
    expect(result?.sales.total).toBe(2);

    // Mais il est **compté** : son exclusion est visible à l'écran.
    expect(result?.aggregates.openSaleCount).toBe(1);

    // Et il n'entre dans **aucun** total.
    expect(result?.aggregates.totalPurchases).toBe("15000.00");
    expect(result?.aggregates.totalRefunded).toBe("5000.00");
  });

  it("(f) affiche les montants au format FCFA (RG-029)", async () => {
    const result = await getCustomerHistory({
      customerId,
      salesPage: 1,
      debtsPage: 1,
      today: TODAY,
    });

    // Les montants sont sérialisés en **chaîne décimale exacte** : le
    // séparateur de milliers insécable est ajouté à l'affichage.
    expect(result?.aggregates.totalPurchases).toBe("15000.00");
    expect(result?.aggregates.outstanding).toBe("17000.00");

    const outstanding = result?.aggregates.outstanding ?? "";

    expect(outstanding).not.toContain(NBSP);
  });
});
