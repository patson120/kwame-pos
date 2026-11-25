import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { EXPENSE_AUDIT_ACTIONS } from "@/lib/expenses-types";
import { buildAnalyticsDashboard } from "@/server/analytics/service";
import type { ExpenseActor } from "@/server/expenses/actor";
import {
  counterpassExpense,
  listExpenses,
  recordExpense,
  sumExpensesInPeriod,
} from "@/server/expenses/service";

/**
 * Tests du **service serveur** de la contre-passation d'une dépense — sous-lot
 * `P4.3 bis` (`FCT-801` CDC v2.25, `SEC-01`, `RG-027`, `RG-028`, `I18N-03`,
 * `NFR-03`, `NFR-06`, décisions `D1` à `D16`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Les **fixtures** sont datées d'**avril 2026** — un mois sans
 * donnée du seed — afin que les agrégats du mois soient **entièrement**
 * déterminés par la preuve.
 *
 * ## Ce que le test prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | une contre-passation écrit **1** ligne + **1** audit, et **rien** dans la caisse (`D8`, `D5`) |
 * | (b) | une **seconde** contre-passation est refusée, **0** écriture (`D3`) |
 * | (c) | une session sans `management` est refusée, **0** écriture (`D9`) |
 * | (d) | un motif invalide est refusé, **0** écriture (`D6`) |
 * | (e) | une dépense inconnue est refusée (`D3`) |
 * | (f) | les charges, le seuil et le bénéfice net **excluent** la dépense contre-passée (`D4`) |
 * | (g) | l'écriture originale **reste en base** et **reste lisible** (`D11`) |
 * | (h) | l'unicité est garantie **par la base** (`D3`) |
 * | (i) | la contre-passation n'écrit **ni** shift, **ni** mouvement de caisse, **ni** flottant (`D5`) |
 */

/** Préfixe des titres de fixture : il permet de nettoyer sans ambiguïté. */
const MARKER = "Preuve P4.3 bis";

/** Date de référence de la preuve (jour d'affaires). */
const TODAY = "2026-04-15";

/** Numéro de reçu de la vente payée de la preuve. */
const PAID_INVOICE = "REC-P43BIS-SERVICE-PAID-0001";

/** Titre de la dépense contre-passée (loyer de 25 000 FCFA). */
const LOYER_TITLE = `Loyer de preuve ${MARKER}`;

/** Motif de la contre-passation. */
const REASON = "Montant mal saisi : 25 000 au lieu de 2 500";

/** Identifiant de la caisse créée par la preuve. */
let registerId = "";

/** Identifiant du shift créé par la preuve. */
let shiftId = "";

/** Identifiant de l'ADMIN du seed : l'auteur des écritures de la preuve. */
let managerId = "";

/** Nom affiché de l'ADMIN du seed : l'auteur porté par la contre-passation. */
let managerName = "";

/** Identifiant du produit emprunté au catalogue du seed. */
let productId = "";

/** Identifiant de la dépense contre-passée. */
let loyerId = "";

/**
 * Construit l'acteur porteur de la permission `management`.
 *
 * @returns L'acteur de la preuve.
 */
function manager(): ExpenseActor {
  return {
    id: managerId,
    name: "Administrateur",
    capabilities: ["management"],
  };
}

describe("P4.3 bis — service de la contre-passation d'une dépense (service)", () => {
  beforeAll(async () => {
    const admin = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true, name: true },
    });

    if (admin === null) {
      throw new Error("ADMIN du seed introuvable");
    }

    managerId = admin.id;
    managerName = admin.name;

    const product = await prisma.product.findFirst({
      select: { id: true },
    });

    if (product === null) {
      throw new Error("produit du seed introuvable");
    }

    productId = product.id;

    const register = await prisma.register.create({
      data: { name: `Caisse ${MARKER}`, isOpen: false },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId: managerId,
        openedAt: new Date("2026-04-01T08:00:00.000Z"),
        startingCash: new Prisma.Decimal("0.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    /*
     * La **vente témoin** du §14.8 du CDC : sous-total 11 900, remise 400,
     * total encaissé 11 500, coût de revient 10 250 — donc marge brute
     * **1 650** et marge nette **1 250** (`AC-12`). Elle donne au mois un
     * taux de marge brute, donc un **seuil** défini (`RG-027`).
     */
    const paid = await prisma.sale.create({
      data: {
        invoiceNo: PAID_INVOICE,
        registerId,
        shiftId,
        cashierId: managerId,
        status: "PAID",
        soldAt: new Date("2026-04-15T10:00:00.000Z"),
        subTotal: new Prisma.Decimal("11900.00"),
        discountAmount: new Prisma.Decimal("400.00"),
        totalAmount: new Prisma.Decimal("11500.00"),
        paymentMethod: "CASH",
        amountTendered: new Prisma.Decimal("15000.00"),
        changeGiven: new Prisma.Decimal("3500.00"),
      },
      select: { id: true },
    });

    await prisma.saleItem.createMany({
      data: [
        {
          saleId: paid.id,
          productId,
          quantity: 2,
          unitCost: new Prisma.Decimal("3200.00"),
          unitPrice: new Prisma.Decimal("3800.00"),
          discount: new Prisma.Decimal("0.00"),
          totalPrice: new Prisma.Decimal("7600.00"),
          isWholesale: false,
          detailPriceAuthorized: false,
        },
        {
          saleId: paid.id,
          productId,
          quantity: 1,
          unitCost: new Prisma.Decimal("950.00"),
          unitPrice: new Prisma.Decimal("1100.00"),
          discount: new Prisma.Decimal("0.00"),
          totalPrice: new Prisma.Decimal("1100.00"),
          isWholesale: false,
          detailPriceAuthorized: false,
        },
        {
          saleId: paid.id,
          productId,
          quantity: 10,
          unitCost: new Prisma.Decimal("290.00"),
          unitPrice: new Prisma.Decimal("320.00"),
          discount: new Prisma.Decimal("0.00"),
          totalPrice: new Prisma.Decimal("3200.00"),
          isWholesale: true,
          detailPriceAuthorized: false,
        },
      ],
    });

    await prisma.paymentDetail.create({
      data: {
        saleId: paid.id,
        method: "CASH",
        amount: new Prisma.Decimal("11500.00"),
      },
    });

    /*
     * Les **charges d'avril 2026** de la preuve :
     *
     * - **fixes** : 25 000 (loyer, contre-passé par le test) + 12 500 (ENEO) ;
     * - **variables** : 5 000 (transport) ;
     * - **autres** : 700 (catégorie antérieure à la liste fermée — comptée
     *   dans le total, **jamais** dans les charges fixes).
     */
    const loyer = await prisma.expense.create({
      data: {
        title: LOYER_TITLE,
        category: "Loyer",
        amount: new Prisma.Decimal("25000.00"),
        date: new Date("2026-04-01T00:00:00.000Z"),
      },
      select: { id: true },
    });

    loyerId = loyer.id;

    await prisma.expense.createMany({
      data: [
        {
          title: `ENEO de preuve ${MARKER}`,
          category: "ENEO",
          amount: new Prisma.Decimal("12500.00"),
          date: new Date("2026-04-05T00:00:00.000Z"),
        },
        {
          title: `Transport de preuve ${MARKER}`,
          category: "Transport",
          amount: new Prisma.Decimal("5000.00"),
          date: new Date("2026-04-06T00:00:00.000Z"),
        },
        {
          title: `Ancienne catégorie ${MARKER}`,
          category: "Électricité",
          amount: new Prisma.Decimal("700.00"),
          date: new Date("2026-04-07T00:00:00.000Z"),
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.paymentDetail.deleteMany({
      where: { sale: { invoiceNo: PAID_INVOICE } },
    });
    await prisma.saleItem.deleteMany({
      where: { sale: { invoiceNo: PAID_INVOICE } },
    });
    await prisma.sale.deleteMany({ where: { invoiceNo: PAID_INVOICE } });

    await prisma.expenseCounterpass.deleteMany({
      where: { expense: { title: { contains: MARKER } } },
    });
    await prisma.expense.deleteMany({ where: { title: { contains: MARKER } } });

    /*
     * Le journal d'audit est **append-only** (`SEC-01`) : l'application ne le
     * modifie ni ne le supprime jamais. Un **test**, en revanche, doit
     * restituer la base à l'état qu'il a trouvé : les entrées produites par
     * la preuve — `EXPENSE_RECORDED` **et** `EXPENSE_COUNTERPASSED` — sont
     * donc retirées ; sinon elles parasiterait la preuve `p41-service` (r),
     * qui assertent le vocabulaire du journal (convention de nettoyage déjà
     * suivie par `p43-service`).
     */
    await prisma.auditLog.deleteMany({
      where: {
        action: {
          in: [
            EXPENSE_AUDIT_ACTIONS.record,
            EXPENSE_AUDIT_ACTIONS.counterpass,
          ],
        },
        details: { contains: MARKER },
      },
    });

    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });

    await prisma.$disconnect();
  });

  it("(a) écrit une contre-passation : une ligne, un audit, rien dans la caisse (D8, D5)", async () => {
    const counterpassesBefore = await prisma.expenseCounterpass.count();
    const auditsBefore = await prisma.auditLog.count();
    const shiftsBefore = await prisma.shift.count();
    const movementsBefore = await prisma.shiftCashMovement.count();

    const result = await counterpassExpense(manager(), {
      expenseId: loyerId,
      reason: REASON,
    });

    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();
    expect(result.counterpassId).not.toBeNull();

    // **1** écriture d'annulation, **1** entrée de journal, rien d'autre.
    expect(await prisma.expenseCounterpass.count()).toBe(
      counterpassesBefore + 1,
    );
    expect(await prisma.auditLog.count()).toBe(auditsBefore + 1);

    // La caisse n'est **pas** touchée (`D5`).
    expect(await prisma.shift.count()).toBe(shiftsBefore);
    expect(await prisma.shiftCashMovement.count()).toBe(movementsBefore);

    const counterpass = await prisma.expenseCounterpass.findUnique({
      where: { expenseId: loyerId },
      select: {
        expenseId: true,
        reason: true,
        userId: true,
        date: true,
        user: { select: { name: true } },
      },
    });

    expect(counterpass?.expenseId).toBe(loyerId);
    expect(counterpass?.reason).toBe(REASON);
    expect(counterpass?.userId).toBe(managerId);
    expect(counterpass?.user.name).toBe(managerName);

    // L'auteur est résolu **depuis la session**, jamais fourni par l'appelant.
    const entry = await prisma.auditLog.findFirst({
      where: { action: EXPENSE_AUDIT_ACTIONS.counterpass },
      orderBy: { id: "desc" },
      select: { userId: true, action: true, details: true },
    });

    expect(entry?.action).toBe("EXPENSE_COUNTERPASSED");
    expect(entry?.userId).toBe(managerId);

    // Le détail est une **liste blanche** (`D8`, `NFR-06`).
    const details = JSON.parse(entry?.details ?? "{}") as Record<string, unknown>;

    expect(Object.keys(details).sort()).toEqual([
      "amount",
      "date",
      "expenseId",
      "expenseTitle",
      "reason",
    ]);
    expect(details["expenseId"]).toBe(loyerId);
    expect(details["expenseTitle"]).toBe(LOYER_TITLE);
    expect(details["amount"]).toBe("25000.00");
    expect(details["reason"]).toBe(REASON);
  });

  it("(b) refuse une seconde contre-passation de la même dépense (D3)", async () => {
    const counterpassesBefore = await prisma.expenseCounterpass.count();
    const auditsBefore = await prisma.auditLog.count();

    const result = await counterpassExpense(manager(), {
      expenseId: loyerId,
      reason: "Seconde tentative",
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("already-counterpassed");
    expect(result.counterpassId).toBeNull();

    // **0** écriture : le refus précède la base.
    expect(await prisma.expenseCounterpass.count()).toBe(counterpassesBefore);
    expect(await prisma.auditLog.count()).toBe(auditsBefore);
  });

  it("(c) refuse la contre-passation à une session sans « management » (D9)", async () => {
    const counterpassesBefore = await prisma.expenseCounterpass.count();
    const auditsBefore = await prisma.auditLog.count();

    const other = await prisma.expense.findFirst({
      where: { title: { contains: "ENEO de preuve" } },
      select: { id: true },
    });

    const result = await counterpassExpense(
      { ...manager(), capabilities: ["checkout"] },
      { expenseId: other?.id ?? "", reason: REASON },
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("forbidden");

    expect(await prisma.expenseCounterpass.count()).toBe(counterpassesBefore);
    expect(await prisma.auditLog.count()).toBe(auditsBefore);
  });

  it("(d) refuse un motif invalide (D6)", async () => {
    const counterpassesBefore = await prisma.expenseCounterpass.count();
    const auditsBefore = await prisma.auditLog.count();

    const other = await prisma.expense.findFirst({
      where: { title: { contains: "ENEO de preuve" } },
      select: { id: true },
    });

    const empty = await counterpassExpense(manager(), {
      expenseId: other?.id ?? "",
      reason: "",
    });

    expect(empty.ok).toBe(false);
    expect(empty.code).toBe("invalid-reason");

    const tooShort = await counterpassExpense(manager(), {
      expenseId: other?.id ?? "",
      reason: "ab",
    });

    expect(tooShort.ok).toBe(false);
    expect(tooShort.code).toBe("invalid-reason");

    expect(await prisma.expenseCounterpass.count()).toBe(counterpassesBefore);
    expect(await prisma.auditLog.count()).toBe(auditsBefore);
  });

  it("(e) refuse une dépense qui n'existe pas (D3)", async () => {
    const counterpassesBefore = await prisma.expenseCounterpass.count();
    const auditsBefore = await prisma.auditLog.count();

    const result = await counterpassExpense(manager(), {
      expenseId: "expense-inexistante",
      reason: REASON,
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("unknown-expense");

    expect(await prisma.expenseCounterpass.count()).toBe(counterpassesBefore);
    expect(await prisma.auditLog.count()).toBe(auditsBefore);
  });

  it("(f) exclut la dépense contre-passée des charges, du seuil et du bénéfice net (D4)", async () => {
    const period = {
      start: new Date("2026-03-31T23:00:00.000Z"),
      end: new Date("2026-04-30T23:00:00.000Z"),
    };

    const charges = await sumExpensesInPeriod(period);

    // Le loyer de 25 000 est **exclu** : il ne reste que 12 500 d'ENEO.
    expect(charges.fixed).toBe("12500.00");
    expect(charges.variable).toBe("5000.00");
    expect(charges.other).toBe("700.00");
    expect(charges.total).toBe("18200.00");

    const dashboard = await buildAnalyticsDashboard({ today: TODAY });

    // Le seuil **retombe** : 37 500 ÷ (1 650 ÷ 11 500) = 261 363.64 avant,
    // 12 500 ÷ (1 650 ÷ 11 500) = 87 121.21 après.
    expect(dashboard.breakEven.fixedCosts).toBe("12500.00");
    expect(dashboard.breakEven.totalCharges).toBe("18200.00");
    expect(dashboard.breakEven.threshold).toBe("87121.21");
    expect(dashboard.breakEven.undefinedReason).toBeNull();

    // Le bénéfice net **augmente** de 25 000 : −41 950 → −16 950.
    expect(dashboard.month.netMargin).toBe("1250.00");
    expect(dashboard.netProfit.expenses).toBe("18200.00");
    expect(dashboard.netProfit.netProfit).toBe("-16950.00");
  });

  it("(g) fait disparaître une charge du seuil et remonter le bénéfice net (D4)", async () => {
    /*
     * Une **seconde** charge fixe de 25 000 est saisie : elle porte les
     * charges fixes du mois à 37 500 et le seuil à 261 363.64. Sa
     * contre-passation doit tout **ramener** à l'état antérieur.
     */
    const recorded = await recordExpense(manager(), {
      title: `Loyer de contre-passation ${MARKER}`,
      category: "Loyer",
      amount: "25000",
      description: "Charge fixe à contre-passer",
      date: "2026-04-10",
    });

    expect(recorded.ok).toBe(true);

    const before = await buildAnalyticsDashboard({ today: TODAY });

    expect(before.expenses.fixed).toBe("37500.00");
    expect(before.expenses.variable).toBe("5000.00");
    expect(before.expenses.other).toBe("700.00");
    expect(before.expenses.total).toBe("43200.00");
    expect(before.breakEven.fixedCosts).toBe("37500.00");
    expect(before.breakEven.totalCharges).toBe("43200.00");
    expect(before.breakEven.threshold).toBe("261363.64");
    expect(before.netProfit.netMargin).toBe("1250.00");
    expect(before.netProfit.expenses).toBe("43200.00");
    expect(before.netProfit.netProfit).toBe("-41950.00");

    const counterpassed = await counterpassExpense(manager(), {
      expenseId: recorded.expenseId ?? "",
      reason: REASON,
    });

    expect(counterpassed.ok).toBe(true);

    const after = await buildAnalyticsDashboard({ today: TODAY });

    // Les charges fixes retombent de 37 500 à 12 500.
    expect(after.expenses.fixed).toBe("12500.00");
    expect(after.expenses.total).toBe("18200.00");

    // Le seuil retombe de 261 363.64 à 87 121.21.
    expect(after.breakEven.fixedCosts).toBe("12500.00");
    expect(after.breakEven.threshold).toBe("87121.21");

    // Le bénéfice net remonte de −41 950 à −16 950 : **+25 000**.
    expect(after.netProfit.expenses).toBe("18200.00");
    expect(after.netProfit.netProfit).toBe("-16950.00");
    expect(
      Number(after.netProfit.netProfit) - Number(before.netProfit.netProfit),
    ).toBe(25000);
  });

  it("(h) garde l'écriture originale visible et lisible au registre (D11)", async () => {
    const listed = await listExpenses({ limit: 100 });

    const view = listed.find((expense) => expense.id === loyerId);

    expect(view).toBeDefined();
    expect(view?.title).toBe(LOYER_TITLE);
    expect(view?.amount).toBe("25000.00");
    expect(view?.category).toBe("Loyer");
    expect(view?.date).toBe("2026-04-01");

    // La contre-passation est **incluse** : motif, date et auteur.
    expect(view?.counterpass).not.toBeNull();
    expect(view?.counterpass?.reason).toBe(REASON);
    expect(view?.counterpass?.authorName).toBe(managerName);
    expect(view?.counterpass?.date).toBe(cameroonBusinessDate());

    // L'écriture originale est **intacte** : elle n'a été ni modifiée ni
    // supprimée (`D1`).
    const row = await prisma.expense.findUnique({
      where: { id: loyerId },
      select: { title: true, amount: true, category: true },
    });

    expect(row?.title).toBe(LOYER_TITLE);
    expect(row?.amount.toFixed(2)).toBe("25000.00");
    expect(row?.category).toBe("Loyer");
  });

  it("(i) fait garantir l'unicité par la base (D3)", async () => {
    await expect(
      prisma.expenseCounterpass.create({
        data: {
          expenseId: loyerId,
          reason: "Tentative directe en base",
          userId: managerId,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });

    // La ligne d'origine est **intacte** : le refus n'a rien modifié.
    const counterpass = await prisma.expenseCounterpass.findUnique({
      where: { expenseId: loyerId },
      select: { reason: true },
    });

    expect(counterpass?.reason).toBe(REASON);
  });

  it("(j) n'écrit ni shift, ni mouvement de caisse, ni flottant (D5)", async () => {
    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: {
        momoFloat: true,
        orangeFloat: true,
        startingCash: true,
        expectedCash: true,
        actualCash: true,
        cashDifference: true,
      },
    });

    expect(shift?.momoFloat.toFixed(2)).toBe("0.00");
    expect(shift?.orangeFloat.toFixed(2)).toBe("0.00");
    expect(shift?.startingCash.toFixed(2)).toBe("0.00");
    expect(shift?.expectedCash).toBeNull();
    expect(shift?.actualCash).toBeNull();
    expect(shift?.cashDifference).toBeNull();

    expect(await prisma.shiftCashMovement.count()).toBe(0);
  });
});
