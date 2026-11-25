import "dotenv/config";

import { Prisma } from "@prisma/client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { validateExpenseInput } from "@/lib/expenses-validation";
import { EXPENSE_AUDIT_ACTIONS } from "@/lib/expenses-types";
import { mentionsEneo } from "@/server/analytics/losses";
import { buildAnalyticsDashboard } from "@/server/analytics/service";
import type { ExpenseActor } from "@/server/expenses/actor";
import {
  listExpenses,
  recordExpense,
  sumExpensesInPeriod,
} from "@/server/expenses/service";

/**
 * Tests du **service serveur** du tableau de bord et des dépenses — sous-lot
 * `P4.3` (`FCT-801`, `FCT-802`, `RG-026`, `RG-027`, `RG-028`, `RG-030`,
 * `RG-029`, `SEC-01`, `NFR-03`, `NFR-06`, décisions `D3` à `D6`, `D13`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Les **fixtures** sont datées de **juin 2026** — un mois sans
 * donnée du seed — afin que les agrégats du mois soient **entièrement**
 * déterminés par la preuve.
 *
 * ## Ce que le test prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | le tableau de bord est **purement lecteur** : ni ligne, ni audit (`D4`) |
 * | (b) | les agrégats du mois correspondent au **calcul manuel** (`AC-12`) |
 * | (c) | une dépense enregistrée produit **1** ligne + **1** audit (`D5`) |
 * | (d) | les saisies invalides sont **refusées** (montant, catégorie) (`D3`) |
 * | (e) | une session sans `management` est **refusée** (`D4`) |
 * | (f) | une catégorie hors liste reste **affichable**, pas **saisissable** (`D3`) |
 * | (g) | les dettes clients et fournisseurs sont **structurellement** séparées (`D13`) |
 */

/** Préfixe des titres de fixture : il permet de nettoyer sans ambiguïté. */
const MARKER = "Preuve P4.3";

/** Date de référence de la preuve (jour d'affaires). */
const TODAY = "2026-06-15";

/** Numéro de reçu de la vente payée de la preuve. */
const PAID_INVOICE = "REC-P43-SERVICE-PAID-0001";

/** Numéro de reçu de la vente remboursée de la preuve. */
const REFUNDED_INVOICE = "REC-P43-SERVICE-REFUNDED-0001";

/** Numéro de ticket du ticket suspendu de la preuve. */
const OPEN_INVOICE = "SUSP-P43-SERVICE-OPEN-0001";

/** Identifiant de la caisse créée par la preuve. */
let registerId = "";

/** Identifiant du shift créé par la preuve. */
let shiftId = "";

/** Identifiant du caissier (ADMIN du seed). */
let cashierId = "";

/** Identifiant de l'ADMIN du seed : l'auteur des écritures de la preuve. */
let managerId = "";

/** Identifiant du produit emprunté au catalogue du seed. */
let productId = "";

/**
 * Construit l'acteur porteur de la permission `management`.
 *
 * L'acteur est **reconstruit** à chaque appel : son identifiant n'est connu
 * qu'à l'amorçage (il est résolu en base), et il ne doit donc jamais être
 * figé dans une constante.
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

/**
 * Convertit un `Decimal` en centimes entiers, **indépendamment** du module
 * `analytics-money` : le test ne doit pas utiliser la même fonction que le
 * code qu'il vérifie.
 *
 * @param value Montant.
 * @returns Le montant en centimes.
 */
function cents(value: Prisma.Decimal): number {
  return Number(value.toFixed(2)) * 100;
}

describe("P4.3 — service des dépenses et tableau de bord (service)", () => {
  beforeAll(async () => {
    const admin = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true },
    });

    if (admin === null) {
      throw new Error("ADMIN du seed introuvable");
    }

    cashierId = admin.id;
    managerId = admin.id;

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
        cashierId,
        openedAt: new Date("2026-06-01T08:00:00.000Z"),
        startingCash: new Prisma.Decimal("0.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    /*
     * La **vente témoin** du §14.8 du CDC : sous-total 11 900, remise 400,
     * total encaissé 11 500, coût de revient 10 250 — donc marge brute
     * **1 650** et marge nette **1 250** (`AC-12`).
     */
    const paid = await prisma.sale.create({
      data: {
        invoiceNo: PAID_INVOICE,
        registerId,
        shiftId,
        cashierId,
        status: "PAID",
        soldAt: new Date("2026-06-15T10:00:00.000Z"),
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
     * Une vente **remboursée** sort du chiffre d'affaires (CDC v2.19) et un
     * ticket **suspendu** n'est pas encaissé : ni l'un ni l'autre ne doit
     * entrer dans un agrégat (`D7`).
     */
    const refunded = await prisma.sale.create({
      data: {
        invoiceNo: REFUNDED_INVOICE,
        registerId,
        shiftId,
        cashierId,
        status: "REFUNDED",
        soldAt: new Date("2026-06-16T10:00:00.000Z"),
        subTotal: new Prisma.Decimal("9000.00"),
        discountAmount: new Prisma.Decimal("0.00"),
        totalAmount: new Prisma.Decimal("9000.00"),
        paymentMethod: "CASH",
        amountTendered: new Prisma.Decimal("9000.00"),
        changeGiven: new Prisma.Decimal("0.00"),
      },
      select: { id: true },
    });

    await prisma.saleItem.create({
      data: {
        saleId: refunded.id,
        productId,
        quantity: 1,
        unitCost: new Prisma.Decimal("1000.00"),
        unitPrice: new Prisma.Decimal("9000.00"),
        discount: new Prisma.Decimal("0.00"),
        totalPrice: new Prisma.Decimal("9000.00"),
        isWholesale: false,
        detailPriceAuthorized: false,
      },
    });

    await prisma.sale.create({
      data: {
        invoiceNo: OPEN_INVOICE,
        registerId,
        shiftId,
        cashierId,
        status: "OPEN",
        soldAt: null,
        subTotal: new Prisma.Decimal("7000.00"),
        discountAmount: new Prisma.Decimal("0.00"),
        totalAmount: new Prisma.Decimal("7000.00"),
        paymentMethod: null,
        amountTendered: new Prisma.Decimal("0.00"),
        changeGiven: new Prisma.Decimal("0.00"),
      },
    });

    /*
     * Deux pertes valorisées au **prix d'achat** (`D8`) : l'une pour
     * péremption, l'autre pour une panne **ENEO** (motif libre, `D10`).
     */
    await prisma.stockMovement.createMany({
      data: [
        {
          productId,
          type: "LOSS_EXPIRED",
          quantity: 2,
          unitCost: new Prisma.Decimal("1000.00"),
          reason: "Date limite dépassée",
          createdAt: new Date("2026-06-10T08:00:00.000Z"),
        },
        {
          productId,
          type: "LOSS_DAMAGED",
          quantity: 4,
          unitCost: new Prisma.Decimal("500.00"),
          reason: "Coupure ENEO pendant la nuit",
          createdAt: new Date("2026-06-11T08:00:00.000Z"),
        },
      ],
    });

    /*
     * Une dépense portant une catégorie **antérieure** à la liste fermée :
     * elle reste affichable, compte dans le total des charges, mais **jamais**
     * dans les charges fixes (`D3`, `D9`).
     */
    await prisma.expense.create({
      data: {
        title: `Ancienne catégorie ${MARKER}`,
        category: "Électricité",
        amount: new Prisma.Decimal("700.00"),
        date: new Date("2026-06-02T00:00:00.000Z"),
      },
      select: { id: true },
    });
  });

  afterAll(async () => {
    await prisma.paymentDetail.deleteMany({
      where: { sale: { invoiceNo: { in: [PAID_INVOICE, REFUNDED_INVOICE] } } },
    });
    await prisma.saleItem.deleteMany({
      where: { sale: { invoiceNo: { in: [PAID_INVOICE, REFUNDED_INVOICE] } } },
    });
    await prisma.sale.deleteMany({
      where: {
        invoiceNo: { in: [PAID_INVOICE, REFUNDED_INVOICE, OPEN_INVOICE] },
      },
    });
    await prisma.stockMovement.deleteMany({
      where: { reason: { contains: MARKER } },
    });
    await prisma.stockMovement.deleteMany({
      where: {
        OR: [
          { reason: "Date limite dépassée" },
          { reason: "Coupure ENEO pendant la nuit" },
        ],
      },
    });
    await prisma.expense.deleteMany({ where: { title: { contains: MARKER } } });

    /*
     * Le journal d'audit est **append-only** (`SEC-01`) : aucune action de
     * l'application ne le modifie ni ne le supprime. Un **test**, en revanche,
     * doit restituer la base à l'état qu'il a trouvé : l'entrée
     * `EXPENSE_RECORDED` produite par la preuve est donc retirée — sinon elle
     * parasiterait les preuves des autres sous-lots, qui assertent le
     * vocabulaire du journal (convention de nettoyage déjà suivie par
     * `p41-service` et `p42a-service`).
     */
    await prisma.auditLog.deleteMany({
      where: {
        action: EXPENSE_AUDIT_ACTIONS.record,
        details: { contains: MARKER },
      },
    });

    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });

    await prisma.$disconnect();
  });

  it("(a) ne lit qu'en lecture : ni ligne, ni entrée d'audit (D4)", async () => {
    const before = {
      sales: await prisma.sale.count(),
      saleItems: await prisma.saleItem.count(),
      expenses: await prisma.expense.count(),
      debts: await prisma.debt.count(),
      supplierDebts: await prisma.supplierDebt.count(),
      movements: await prisma.stockMovement.count(),
      audits: await prisma.auditLog.count(),
    };

    await buildAnalyticsDashboard({ today: TODAY });
    await buildAnalyticsDashboard({ today: TODAY });

    const after = {
      sales: await prisma.sale.count(),
      saleItems: await prisma.saleItem.count(),
      expenses: await prisma.expense.count(),
      debts: await prisma.debt.count(),
      supplierDebts: await prisma.supplierDebt.count(),
      movements: await prisma.stockMovement.count(),
      audits: await prisma.auditLog.count(),
    };

    expect(after).toEqual(before);
  });

  it("(b) agrège le mois conformément au calcul manuel (AC-12, RG-026)", async () => {
    const dashboard = await buildAnalyticsDashboard({ today: TODAY });

    // Le mois de juin 2026 ne contient que la **vente témoin** : la vente
    // remboursée et le ticket suspendu en sont exclus (`D7`).
    expect(dashboard.month.revenue).toBe("11500.00");
    expect(dashboard.month.saleCount).toBe(1);
    expect(dashboard.month.grossMargin).toBe("1650.00");
    expect(dashboard.month.discount).toBe("400.00");
    expect(dashboard.month.costOfGoods).toBe("10250.00");
    expect(dashboard.month.netMargin).toBe("1250.00");

    // La **journee** du 15 juin contient la même vente.
    expect(dashboard.day.revenue).toBe("11500.00");
    expect(dashboard.day.netMargin).toBe("1250.00");

    // Les pertes sont valorisées au **prix d'achat** (`D8`, `D10`).
    expect(dashboard.losses.total).toBe("4000.00");
    expect(dashboard.losses.eneoAmount).toBe("2000.00");
    expect(dashboard.losses.eneoOccurrences).toBe(1);

    const expired = dashboard.losses.byCause.find(
      (cause) => cause.cause === "expired",
    );
    const damaged = dashboard.losses.byCause.find(
      (cause) => cause.cause === "damaged",
    );

    expect(expired?.amount).toBe("2000.00");
    expect(expired?.occurrences).toBe(1);
    expect(damaged?.amount).toBe("2000.00");

    // Le **top 5** est classé par marge, remise répartie au prorata.
    expect(dashboard.topProducts).toHaveLength(1);
    expect(dashboard.topProducts[0]?.margin).toBe("1250.00");
    expect(dashboard.topProducts[0]?.quantity).toBe("13");

    // Les ventes par mode de paiement viennent des `PaymentDetail` (`D11`).
    expect(dashboard.paymentMethods).toEqual([
      { method: "CASH", amount: "11500.00", count: 1 },
    ]);
  });

  it("(c) enregistre une dépense : une ligne et une entrée d'audit (D5)", async () => {
    const expensesBefore = await prisma.expense.count();
    const auditsBefore = await prisma.auditLog.count();

    const result = await recordExpense(manager(), {
      title: `Loyer de juin ${MARKER}`,
      category: "Loyer",
      amount: "25000",
      description: "Loyer mensuel",
      date: "2026-06-01",
    });

    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();
    expect(result.expenseId).not.toBeNull();

    expect(await prisma.expense.count()).toBe(expensesBefore + 1);
    expect(await prisma.auditLog.count()).toBe(auditsBefore + 1);

    const entry = await prisma.auditLog.findFirst({
      where: { action: "EXPENSE_RECORDED" },
      orderBy: { id: "desc" },
      select: { userId: true, action: true, details: true },
    });

    expect(entry?.userId).toBe(managerId);
    expect(entry?.action).toBe("EXPENSE_RECORDED");

    // Le détail est une **liste blanche** : ni téléphone, ni moyen de
    // paiement, ni identifiant technique (`D5`, `NFR-06`).
    const details = JSON.parse(entry?.details ?? "{}") as Record<string, unknown>;

    expect(Object.keys(details).sort()).toEqual([
      "amount",
      "category",
      "date",
      "title",
    ]);
    expect(details["amount"]).toBe("25000.00");
    expect(details["category"]).toBe("Loyer");
    expect(details["date"]).toBe("2026-06-01");
  });

  it("(d) refuse les saisies invalides : montant et catégorie (D3)", async () => {
    const expensesBefore = await prisma.expense.count();
    const auditsBefore = await prisma.auditLog.count();

    const invalidAmount = await recordExpense(manager(), {
      title: `Montant invalide ${MARKER}`,
      category: "Loyer",
      amount: "0",
      description: "",
      date: "2026-06-01",
    });

    expect(invalidAmount.ok).toBe(false);
    expect(invalidAmount.code).toBe("invalid-amount");

    const negativeAmount = await recordExpense(manager(), {
      title: `Montant négatif ${MARKER}`,
      category: "Loyer",
      amount: "-500",
      description: "",
      date: "2026-06-01",
    });

    expect(negativeAmount.code).toBe("invalid-amount");

    const invalidCategory = await recordExpense(manager(), {
      title: `Catégorie invalide ${MARKER}`,
      category: "Électricité",
      amount: "1000",
      description: "",
      date: "2026-06-01",
    });

    expect(invalidCategory.code).toBe("invalid-category");

    const invalidDate = await recordExpense(manager(), {
      title: `Date invalide ${MARKER}`,
      category: "Loyer",
      amount: "1000",
      description: "",
      date: "15/06/2026",
    });

    expect(invalidDate.code).toBe("invalid-date");

    /*
     * Une description **trop longue** a son propre code : l'interface ne
     * doit pas annoncer un « titre invalide » pour une description refusée.
     */
    const invalidDescription = await recordExpense(manager(), {
      title: `Description invalide ${MARKER}`,
      category: "Loyer",
      amount: "1000",
      description: "x".repeat(301),
      date: "2026-06-01",
    });

    expect(invalidDescription.code).toBe("invalid-description");

    expect(await prisma.expense.count()).toBe(expensesBefore);
    expect(await prisma.auditLog.count()).toBe(auditsBefore);
  });

  it("(e) refuse la saisie à une session sans la permission « management » (D4)", async () => {
    const expensesBefore = await prisma.expense.count();
    const auditsBefore = await prisma.auditLog.count();

    const result = await recordExpense(
      { ...manager(), capabilities: ["checkout"] },
      {
        title: `Refus ${MARKER}`,
        category: "Loyer",
        amount: "1000",
        description: "",
        date: "2026-06-01",
      },
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("forbidden");
    expect(await prisma.expense.count()).toBe(expensesBefore);
    expect(await prisma.auditLog.count()).toBe(auditsBefore);
  });

  it("(f) affiche une catégorie hors liste mais refuse de la saisir (D3)", async () => {
    // La base porte une catégorie antérieure à la liste fermée (fixture
    // créée dans `beforeAll`).
    const listed = await listExpenses({ limit: 100 });

    const view = listed.find((expense) => expense.title.includes(MARKER));

    expect(view).toBeDefined();
    expect(view?.category).toBe("Électricité");
    expect(view?.isKnownCategory).toBe(false);
    expect(view?.amount).toBe("700.00");

    // … mais elle n'est **pas saisissable**.
    const validation = validateExpenseInput(
      {
        title: "Essai",
        category: "Électricité",
        amount: "700",
        description: "",
        date: "2026-06-02",
      },
      { todayCivil: TODAY },
    );

    expect(validation.ok).toBe(false);
  });

  it("(g) sépare structurellement les dettes clients et fournisseurs (D13)", async () => {
    const customerRows = await prisma.debt.findMany({
      select: { totalAmount: true, paidAmount: true, status: true },
    });

    const expectedCustomerCents = customerRows.reduce(
      (total, row) =>
        row.status === "PAID"
          ? total
          : total + Math.max(0, cents(row.totalAmount) - cents(row.paidAmount)),
      0,
    );

    const supplierRows = await prisma.supplierDebt.findMany({
      select: { totalAmount: true, paidAmount: true },
    });

    const expectedSupplierCents = supplierRows.reduce(
      (total, row) =>
        total + Math.max(0, cents(row.totalAmount) - cents(row.paidAmount)),
      0,
    );

    const dashboard = await buildAnalyticsDashboard({ today: TODAY });

    expect(cents(new Prisma.Decimal(dashboard.debts.customerTotal))).toBe(
      expectedCustomerCents,
    );
    expect(cents(new Prisma.Decimal(dashboard.debts.supplierTotal))).toBe(
      expectedSupplierCents,
    );

    // Les deux chiffres portent sur des **modèles différents** : les
    // confondre fausserait le total affiché au gérant (`RG-030`).
    expect(dashboard.debts.customerDebtCount).toBe(customerRows.length);
    expect(dashboard.debts.supplierDebtCount).toBe(
      supplierRows.filter(
        (row) => cents(row.totalAmount) - cents(row.paidAmount) > 0,
      ).length,
    );
  });

  it("(h) n'importe jamais le modèle de l'autre côté de la séparation (D13)", () => {
    const customerSource = readFileSync(
      resolve(process.cwd(), "src/server/analytics/customer-debts.ts"),
      "utf8",
    );
    const supplierSource = readFileSync(
      resolve(process.cwd(), "src/server/analytics/supplier-debts.ts"),
      "utf8",
    );

    // Le lecteur des dettes **clients** ne lit jamais le grand livre
    // fournisseurs…
    expect(customerSource).not.toContain("prisma.supplierDebt");
    expect(customerSource).not.toContain("supplierDebtPayment");
    expect(customerSource).not.toContain('from "./supplier-debts"');

    // … et le lecteur des dettes **fournisseurs** ne lit jamais le carnet
    // clients.
    expect(supplierSource).not.toContain("prisma.debt");
    expect(supplierSource).not.toContain("prisma.debtPayment");
    expect(supplierSource).not.toContain('from "./customer-debts"');
  });

  it("(i) distingue les charges fixes des charges variables (D9)", async () => {
    const dashboard = await buildAnalyticsDashboard({ today: TODAY });

    /*
     * Charges de juin 2026 :
     * - **fixes** : 25 000 (loyer de la fixture) ;
     * - **variables** : 0 (aucune fixture variable) ;
     * - **autres** : 700 (catégorie antérieure à la liste fermée — comptée
     *   dans le total, **jamais** dans les charges fixes).
     */
    expect(dashboard.expenses.fixed).toBe("25000.00");
    expect(dashboard.expenses.variable).toBe("0.00");
    expect(dashboard.expenses.other).toBe("700.00");
    expect(dashboard.expenses.total).toBe("25700.00");

    // Seuil = charges fixes ÷ taux de marge brute = 25 000 ÷ (1 650 / 11 500).
    expect(dashboard.breakEven.threshold).toBe("174242.42");
    expect(dashboard.breakEven.fixedCosts).toBe("25000.00");
    expect(dashboard.breakEven.undefinedReason).toBeNull();

    /*
     * Le **total** des charges du mois est porté par la carte du seuil, à
     * côté des charges fixes : il vaut le **total** (25 000 + 0 + 700), et
     * non les seules charges fixes. Le seuil, lui, ne retient toujours que
     * les charges fixes (`D9`) — les charges variables restant déduites du
     * bénéfice net (`RG-028`).
     */
    expect(dashboard.breakEven.totalCharges).toBe("25700.00");
    expect(dashboard.breakEven.totalCharges).toBe(dashboard.expenses.total);
    expect(dashboard.breakEven.totalCharges).not.toBe(
      dashboard.breakEven.fixedCosts,
    );

    // Bénéfice net = marge nette − pertes − dépenses.
    expect(dashboard.netProfit.netMargin).toBe("1250.00");
    expect(dashboard.netProfit.losses).toBe("4000.00");
    expect(dashboard.netProfit.expenses).toBe("25700.00");
    expect(dashboard.netProfit.netProfit).toBe("-28450.00");
  });

  it("(j) laisse le seuil indéfini quand le chiffre d'affaires du mois est nul", async () => {
    // Mars 2026 ne contient aucune vente : le seuil n'a pas de sens.
    const dashboard = await buildAnalyticsDashboard({ today: "2026-03-10" });

    expect(dashboard.month.revenue).toBe("0.00");
    expect(dashboard.breakEven.threshold).toBeNull();
    expect(dashboard.breakEven.undefinedReason).toBe("noRevenue");
    expect(dashboard.breakEven.marginRate).toBeNull();
  });

  it("(k) reconnaît la mention « ENEO » dans le motif, sans distinction de casse (D10)", () => {
    // La perte d'électricité n'a **aucune** cause structurée : c'est le
    // **motif libre** qui la désigne (`D10`).
    expect(mentionsEneo("Coupure ENEO pendant la nuit")).toBe(true);
    expect(mentionsEneo("coupure eneo")).toBe(true);
    expect(mentionsEneo("Panne En-Eo")).toBe(false);
    expect(mentionsEneo("Date limite dépassée")).toBe(false);
    expect(mentionsEneo(null)).toBe(false);
  });

  it("(l) impute les charges à la période de leur date (D15)", async () => {
    const june = await sumExpensesInPeriod({
      start: new Date("2026-05-31T23:00:00.000Z"),
      end: new Date("2026-06-30T23:00:00.000Z"),
    });

    const july = await sumExpensesInPeriod({
      start: new Date("2026-06-30T23:00:00.000Z"),
      end: new Date("2026-07-31T23:00:00.000Z"),
    });

    expect(june.fixed).toBe("25000.00");
    expect(july.fixed).toBe("0.00");
  });
});
