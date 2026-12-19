import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db";
import { CUSTOMER_AUDIT_ACTIONS } from "@/lib/customers-messages";
import type { CustomerActor } from "@/server/customers/actor";
import {
  readDebtRefundReceipt,
} from "@/server/customers/debt-refund-receipt";
import { recordDebtPayment } from "@/server/customers/debt-refund-service";
import {
  sumShiftCashMovements,
  sumShiftCashReceived,
} from "@/server/cash/shifts";
import type { Capability } from "@/server/auth/capabilities";

/**
 * Le moteur i18n de `next-intl` n'est pas disponible hors requête Next : le
 * test fournit un traducteur **buildé sur les vrais catalogues** — les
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
 * La lecture des cookies n'a pas lieu ici : la locale est toujours imposée
 * par le test.
 *
 * `cookies()` est **asynchrone** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : le mock renvoie une **Promesse**, comme l'API réelle.
 */
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));

/**
 * Tests du **service serveur** du remboursement de dette client — sous-lot
 * `P4.2a` (`FCT-704`, `RG-017`, `RG-022`, `RG-025`, `CTX-04`, `SEC-01`,
 * `RG-018`, `RG-029`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Les **fixtures** portent des identifiants dédiés
 * (`690000071`…`690000073`) : nul autre test ne les utilise.
 *
 * ## La base est **restituée**
 *
 * Toutes les lignes créées par la preuve (clients, dettes, remboursements,
 * shifts, caisses, mouvements de caisse, traces d'audit) sont supprimées à la
 * fin : le contrôle `db:verify` doit rester à **136/136** après
 * `npm test`.
 */

/** Préfixe des noms de fixture : il permet de nettoyer sans ambiguïté. */
const MARKER = "Preuve P4.2a";

/** Téléphone canonique du client porteur de dettes. */
const PROOF_PHONE = "690000071";

/** Total de la dette de fixture (8 500 FCFA). */
const DEBT_TOTAL = "8500.00";

/** Montant du premier remboursement (3 000 FCFA). */
const FIRST_AMOUNT = "3000.00";

/** Montant du second remboursement (2 500 FCFA). */
const SECOND_AMOUNT = "2500.00";

/** Fond de caisse du shift de fixture. */
const STARTING_CASH = "10000.00";

/** Identifiant du client porteur de dettes. */
let proofCustomerId = "";

/** Identifiant de la dette de fixture. */
let proofDebtId = "";

/** Identifiant de la seconde dette de fixture (permission `debts` seule). */
let cashierDebtId = "";

/** Identifiant du caissier de fixture — un nom **court**, comme le modèle. */
let jeanId = "";

/** Identifiant de la caisse de fixture. */
let registerId = "";

/** Identifiant du shift de fixture. */
let shiftId = "";

/**
 * Construit un acteur de test — l'auteur est **toujours** celui de la
 * session : le service ne reçoit jamais l'auteur de l'appelant (`D3`).
 *
 * @param id Identifiant de l'utilisateur.
 * @param name Nom affiché.
 * @param capabilities Permissions portées par la session.
 * @returns L'acteur.
 */
function actor(
  id: string,
  name: string,
  capabilities: readonly Capability[],
): CustomerActor {
  return { id, name, capabilities };
}

/**
 * Construit une saisie de remboursement.
 *
 * @param overrides Éléments remplacés.
 * @returns La saisie.
 */
function input(
  overrides: Partial<{
    debtId: string;
    amount: string;
    method: string;
    reference: string;
  }> = {},
): {
  debtId: string;
  amount: string;
  method: string;
  reference: string;
} {
  return {
    debtId: proofDebtId,
    amount: FIRST_AMOUNT,
    method: "CASH",
    reference: "",
    ...overrides,
  };
}

describe("service — remboursement d'une dette client (P4.2a)", () => {
  let admin: CustomerActor;
  let cashier: CustomerActor;

  beforeAll(async () => {
    const adminUser = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true, name: true },
    });
    const cashierUser = await prisma.user.findFirst({
      where: { role: "CASHIER" },
      select: { id: true, name: true },
    });

    if (adminUser === null || cashierUser === null) {
      throw new Error("utilisateurs du seed introuvables");
    }

    admin = actor(adminUser.id, adminUser.name, [
      "checkout",
      "debts",
      "stock",
      "purchases",
      "discounts",
      "cashClose",
      "reports",
      "management",
      "users",
      "settings",
    ]);
    cashier = actor(cashierUser.id, cashierUser.name, ["checkout", "debts"]);

    const register = await prisma.register.create({
      data: { name: `${MARKER} — caisse`, isOpen: true },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId: cashierUser.id,
        startingCash: new Prisma.Decimal(STARTING_CASH),
        momoFloat: new Prisma.Decimal("1000.00"),
        orangeFloat: new Prisma.Decimal("2000.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    const customer = await prisma.customer.create({
      data: {
        name: `${MARKER} — client endetté`,
        phone: PROOF_PHONE,
        address: "Bamboushe",
        preferredLang: "FR",
        creditLimit: new Prisma.Decimal("100000.00"),
      },
      select: { id: true },
    });

    proofCustomerId = customer.id;

    const debt = await prisma.debt.create({
      data: {
        customerId: proofCustomerId,
        totalAmount: new Prisma.Decimal(DEBT_TOTAL),
        paidAmount: new Prisma.Decimal("0.00"),
        dueDate: new Date("2026-12-20T12:00:00.000Z"),
        status: "PENDING",
      },
      select: { id: true },
    });

    proofDebtId = debt.id;

    /*
     * Une seconde dette, pour le contrôle de la permission `debts` seule
     * (`D3`) : le `CASHIER` la porte, mais pas `management`.
     */
    const cashierDebt = await prisma.debt.create({
      data: {
        customerId: proofCustomerId,
        totalAmount: new Prisma.Decimal("5000.00"),
        paidAmount: new Prisma.Decimal("0.00"),
        dueDate: new Date("2026-12-20T12:00:00.000Z"),
        status: "PENDING",
      },
      select: { id: true },
    });

    cashierDebtId = cashierDebt.id;

    /*
     * Un caissier de fixture au nom **court** : le modèle du CDC (§13.4)
     * porte « Caissier : Jean » — un nom plus long serait tronqué par la
     * primitive de bornage de `§13.1`, comme sur le reçu de vente.
     */
    const jean = await prisma.user.create({
      data: {
        name: "Jean",
        email: "p42a-jean@example.test",
        pinCode: "jean",
        role: "ADMIN",
      },
      select: { id: true },
    });

    jeanId = jean.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { action: CUSTOMER_AUDIT_ACTIONS.debtPayment },
    });
    await prisma.debtPayment.deleteMany({
      where: { debtId: { in: [proofDebtId, cashierDebtId] } },
    });
    await prisma.shiftCashMovement.deleteMany({ where: { shiftId } });
    await prisma.debt.deleteMany({
      where: { id: { in: [proofDebtId, cashierDebtId] } },
    });
    await prisma.customer.deleteMany({ where: { id: proofCustomerId } });
    await prisma.user.deleteMany({ where: { id: jeanId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });

    await prisma.$disconnect();
  });

  it("(a) écrit le remboursement, la dette, la caisse et la trace en une transaction", async () => {
    const result = await recordDebtPayment(admin, input());

    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();
    expect(result.paymentId).not.toBeNull();
    expect(result.debtStatus).toBe("PARTIAL");

    /* Le remboursement porte son **solde restant dû figé** (`CDC v2.22`). */
    const payment = await prisma.debtPayment.findUnique({
      where: { id: result.paymentId ?? "" },
      select: {
        amount: true,
        method: true,
        reference: true,
        remainingAfter: true,
        userId: true,
      },
    });

    expect(payment?.amount.toFixed(2)).toBe(FIRST_AMOUNT);
    expect(payment?.method).toBe("CASH");
    expect(payment?.reference).toBeNull();
    expect(payment?.remainingAfter.toFixed(2)).toBe("5500.00");
    /*
     * Le **caissier** est **figé** sur la pièce comptable : c'est l'auteur
     * de l'opération, résolu depuis la session (`CDC v2.22`).
     */
    expect(payment?.userId).toBe(admin.id);

    /* La dette est **partiellement** réglée (`RG-017`). */
    const debt = await prisma.debt.findUnique({
      where: { id: proofDebtId },
      select: { paidAmount: true, status: true },
    });

    expect(debt?.paidAmount.toFixed(2)).toBe(FIRST_AMOUNT);
    expect(debt?.status).toBe("PARTIAL");

    /*
     * Les **espèces** entrent par un mouvement `PAY_IN` dont le motif nomme
     * le client et la dette (`D10`).
     */
    const movement = await prisma.shiftCashMovement.findFirst({
      where: { shiftId },
      select: { type: true, amount: true, reason: true, userId: true },
    });

    expect(movement?.type).toBe("PAY_IN");
    expect(movement?.amount.toFixed(2)).toBe(FIRST_AMOUNT);
    expect(movement?.reason).toContain(`${MARKER} — client endetté`);
    expect(movement?.reason).toContain(proofDebtId);
    expect(movement?.userId).toBe(admin.id);

    /* La trace est **écrite** (`SEC-01`, `D12`). */
    const entry = await prisma.auditLog.findFirst({
      where: { action: CUSTOMER_AUDIT_ACTIONS.debtPayment },
      orderBy: { createdAt: "desc" },
      select: { action: true, details: true, userId: true },
    });

    expect(entry?.action).toBe("DEBT_PAYMENT_RECORDED");
    expect(entry?.userId).toBe(admin.id);

    const details = JSON.parse(entry?.details ?? "{}") as {
      readonly debtId?: string;
      readonly amount?: string;
      readonly method?: string;
      readonly remainingAfter?: string;
      readonly shiftId?: string;
      readonly targetName?: string;
    };

    expect(details.debtId).toBe(proofDebtId);
    expect(details.amount).toBe(FIRST_AMOUNT);
    expect(details.method).toBe("CASH");
    expect(details.remainingAfter).toBe("5500.00");
    expect(details.shiftId).toBe(shiftId);
    expect(details.targetName).toContain(MARKER);

    /*
     * La trace **ne porte ni** le numéro de téléphone **ni** la référence
     * mobile (`SEC-01`, `D12`).
     */
    expect(entry?.details).not.toContain(PROOF_PHONE);
    expect(entry?.details).not.toContain("reference");
  });

  it("(b) compte le mouvement PAY_IN dans le montant attendu (RG-022)", async () => {
    const movements = await sumShiftCashMovements(shiftId);
    const cashReceived = await sumShiftCashReceived(shiftId);

    /*
     * `expectedCash = startingCash + Σ(ventes Cash) + Σ(Pay-In) − Σ(Pay-Out)`
     * (`RG-022`) : le mouvement `PAY_IN` du remboursement **y est compté**,
     * sans modification de la formule.
     */
    const expectedCash = new Prisma.Decimal(STARTING_CASH)
      .plus(cashReceived)
      .plus(movements.payInTotal)
      .minus(movements.payOutTotal);

    expect(movements.payInTotal.toFixed(2)).toBe(FIRST_AMOUNT);
    expect(movements.refundTotal.toFixed(2)).toBe("0.00");
    expect(expectedCash.toFixed(2)).toBe("13000.00");
  });

  it("(c) laisse les flottants intacts sur un remboursement en espèces (D11)", async () => {
    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    expect(shift?.momoFloat.toFixed(2)).toBe("1000.00");
    expect(shift?.orangeFloat.toFixed(2)).toBe("2000.00");
  });

  it("(d) refuse le surpaiement sans écrire (D7)", async () => {
    const before = await prisma.debtPayment.count();

    const result = await recordDebtPayment(
      admin,
      input({ amount: "9000.00" }),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("amount-exceeds-balance");
    expect(await prisma.debtPayment.count()).toBe(before);

    const debt = await prisma.debt.findUnique({
      where: { id: proofDebtId },
      select: { paidAmount: true, status: true },
    });

    expect(debt?.paidAmount.toFixed(2)).toBe(FIRST_AMOUNT);
    expect(debt?.status).toBe("PARTIAL");
  });

  it("(e) refuse un montant invalide, le crédit et le fractionnement (D5, D7)", async () => {
    const cases = [
      { amount: "0", method: "CASH", code: "invalid-amount" },
      { amount: "-100", method: "CASH", code: "invalid-amount" },
      { amount: "abc", method: "CASH", code: "invalid-amount" },
      { amount: "1000", method: "CREDIT", code: "credit-not-allowed" },
      { amount: "1000", method: "SPLIT", code: "split-not-allowed" },
      { amount: "1000", method: "BITCOIN", code: "invalid-method" },
    ] as const;

    for (const item of cases) {
      const result = await recordDebtPayment(
        admin,
        input({ amount: item.amount, method: item.method }),
      );

      expect(result.ok).toBe(false);
      expect(result.code).toBe(item.code);
    }
  });

  it("(f) refuse un remboursement sans référence en mode mobile (D6)", async () => {
    const missing = await recordDebtPayment(
      admin,
      input({ method: "MOMO", reference: "" }),
    );

    expect(missing.ok).toBe(false);
    expect(missing.code).toBe("reference-required");

    const invalid = await recordDebtPayment(
      admin,
      input({ method: "ORANGE_MONEY", reference: "A B" }),
    );

    expect(invalid.ok).toBe(false);
    expect(invalid.code).toBe("invalid-reference");
  });

  it("(g) incrémente le flottant MoMo et ne crée aucun mouvement de caisse (D11)", async () => {
    const before = await prisma.shiftCashMovement.count({ where: { shiftId } });

    const result = await recordDebtPayment(
      admin,
      input({ amount: "1000.00", method: "MOMO", reference: "MP260625.12345.A1B2" }),
    );

    expect(result.ok).toBe(true);

    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    expect(shift?.momoFloat.toFixed(2)).toBe("2000.00");
    expect(shift?.orangeFloat.toFixed(2)).toBe("2000.00");

    // L'argent n'entre pas dans le tiroir : **aucun** mouvement de caisse.
    expect(await prisma.shiftCashMovement.count({ where: { shiftId } })).toBe(
      before,
    );

    /* La référence vit dans le **paiement**, pas dans le journal (`D12`). */
    const payment = await prisma.debtPayment.findUnique({
      where: { id: result.paymentId ?? "" },
      select: { reference: true, method: true },
    });

    expect(payment?.method).toBe("MOMO");
    expect(payment?.reference).toBe("MP260625.12345.A1B2");

    const entry = await prisma.auditLog.findFirst({
      where: { action: CUSTOMER_AUDIT_ACTIONS.debtPayment },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    });

    expect(entry?.details).not.toContain("MP260625");
  });

  it("(h) fait décroître le solde restant dû et le fige à chaque remboursement (D19)", async () => {
    const before = await prisma.debtPayment.count({
      where: { debtId: proofDebtId },
    });

    const result = await recordDebtPayment(
      admin,
      input({ amount: SECOND_AMOUNT, method: "CASH" }),
    );

    expect(result.ok).toBe(true);
    expect(result.debtStatus).toBe("PARTIAL");

    const payments = await prisma.debtPayment.findMany({
      where: { debtId: proofDebtId },
      orderBy: { createdAt: "asc" },
      select: { amount: true, remainingAfter: true },
    });

    expect(payments.length).toBe(before + 1);
    // Le solde restant dû **décroît** et il est **figé** à chaque écriture.
    expect(payments.map((payment) => payment.remainingAfter.toFixed(2))).toEqual([
      "5500.00",
      "4500.00",
      "2000.00",
    ]);

    const debt = await prisma.debt.findUnique({
      where: { id: proofDebtId },
      select: { paidAmount: true, status: true },
    });

    expect(debt?.paidAmount.toFixed(2)).toBe("6500.00");
    expect(debt?.status).toBe("PARTIAL");
  });

  it("(i) n'écrit jamais le statut OVERDUE (RG-018, D9)", async () => {
    const overdue = await prisma.debt.findMany({
      where: { status: "OVERDUE" },
      select: { id: true },
    });

    expect(overdue).toEqual([]);

    const debt = await prisma.debt.findUnique({
      where: { id: proofDebtId },
      select: { status: true },
    });

    expect(debt?.status).toBe("PARTIAL");
  });

  it("(j) refuse toute écriture à un profil sans la permission debts (D3)", async () => {
    const before = await prisma.debtPayment.count();

    const result = await recordDebtPayment(
      actor("user-sans-permission", "Sans permission", ["checkout"]),
      input(),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("forbidden");
    expect(await prisma.debtPayment.count()).toBe(before);
  });

  it("(k) refuse le remboursement quand aucune caisse n'est ouverte (D4)", async () => {
    /* Tous les shifts ouverts sont refermés le temps du contrôle. */
    const open = await prisma.shift.findMany({
      where: { closedAt: null },
      select: { id: true },
    });

    for (const shift of open) {
      await prisma.shift.update({
        where: { id: shift.id },
        data: { closedAt: new Date() },
      });
    }

    try {
      const before = await prisma.debtPayment.count();

      const result = await recordDebtPayment(admin, input({ amount: "100.00" }));

      expect(result.ok).toBe(false);
      expect(result.code).toBe("shift-closed");
      expect(await prisma.debtPayment.count()).toBe(before);
    } finally {
      for (const shift of open) {
        await prisma.shift.update({
          where: { id: shift.id },
          data: { closedAt: null },
        });
      }
    }
  });

  it("(l) annule toute l'écriture si la trace d'audit échoue (D8)", async () => {
    const before = {
      payments: await prisma.debtPayment.count(),
      movements: await prisma.shiftCashMovement.count({ where: { shiftId } }),
      entries: await prisma.auditLog.count({
        where: { action: CUSTOMER_AUDIT_ACTIONS.debtPayment },
      }),
    };

    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { momoFloat: true },
    });

    /*
     * Un auteur **inexistant** fait échouer l'écriture de la trace
     * (`AuditLog.userId` est une clé étrangère) : la transaction est alors
     * **annulée en entier** — ni dette, ni paiement, ni mouvement, ni
     * flottant, ni trace.
     */
    const result = await recordDebtPayment(
      actor("auteur-inexistant-42", "Auteur inexistant", [
        "checkout",
        "debts",
      ]),
      input({ amount: "100.00", method: "MOMO", reference: "MP260625.99999.X" }),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("unknown");

    expect(await prisma.debtPayment.count()).toBe(before.payments);
    expect(
      await prisma.shiftCashMovement.count({ where: { shiftId } }),
    ).toBe(before.movements);
    expect(
      await prisma.auditLog.count({
        where: { action: CUSTOMER_AUDIT_ACTIONS.debtPayment },
      }),
    ).toBe(before.entries);

    const after = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { momoFloat: true },
    });

    expect(after?.momoFloat.toFixed(2)).toBe(
      shift?.momoFloat.toFixed(2) ?? "",
    );

    const debt = await prisma.debt.findUnique({
      where: { id: proofDebtId },
      select: { paidAmount: true },
    });

    expect(debt?.paidAmount.toFixed(2)).toBe("6500.00");
  });

  it("(m) solde la dette, puis relit le reçu en base : il porte le solde figé (D13)", async () => {
    /*
     * La dette est soldée : le statut passe à `PAID` et le **dernier** solde
     * restant dû est **zéro** (`RG-017`).
     */
    const settled = await recordDebtPayment(
      admin,
      input({ amount: "2000.00", method: "CASH" }),
    );

    expect(settled.ok).toBe(true);
    expect(settled.debtStatus).toBe("PAID");

    const debt = await prisma.debt.findUnique({
      where: { id: proofDebtId },
      select: { paidAmount: true, status: true },
    });

    expect(debt?.paidAmount.toFixed(2)).toBe(DEBT_TOTAL);
    expect(debt?.status).toBe("PAID");

    const payments = await prisma.debtPayment.findMany({
      where: { debtId: proofDebtId },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });

    const first = payments[0];
    const last = payments[payments.length - 1];

    expect(first).toBeDefined();
    expect(last).toBeDefined();

    const receipt = await readDebtRefundReceipt(first?.id ?? "");

    expect(receipt).not.toBeNull();
    expect(receipt?.remaining).toBe("5500.00");
    expect(receipt?.amount).toBe(FIRST_AMOUNT);
    expect(receipt?.customerName).toContain(MARKER);
    expect(receipt?.text).toContain("Reçu de remboursement");
    expect(receipt?.text).toContain("Montant remboursé");
    expect(receipt?.text).toContain("Solde restant dû");
    expect(receipt?.text).toContain("5\u00A0500 FCFA");

    /*
     * La **réimpression** est **rigoureusement identique** : le solde
     * affiché est celui **figé**, pas le solde courant (`CDC v2.22`).
     */
    const reprinted = await readDebtRefundReceipt(first?.id ?? "");

    expect(reprinted?.text).toBe(receipt?.text);

    const lastReceipt = await readDebtRefundReceipt(last?.id ?? "");

    expect(lastReceipt?.remaining).toBe("0.00");
    expect(lastReceipt?.text).not.toBe(receipt?.text);
  });

  it("(n) fige le caissier sur la pièce comptable : celui de l'auteur (C1)", async () => {
    const jean = actor(jeanId, "Jean", ["checkout", "debts"]);

    const result = await recordDebtPayment(
      jean,
      input({ debtId: cashierDebtId, amount: "500.00", method: "CASH" }),
    );

    expect(result.ok).toBe(true);

    const payment = await prisma.debtPayment.findUnique({
      where: { id: result.paymentId ?? "" },
      select: { userId: true },
    });

    // Le caissier est **figé** sur la pièce comptable (`CDC v2.22`).
    expect(payment?.userId).toBe(jeanId);

    const receipt = await readDebtRefundReceipt(result.paymentId ?? "");

    /*
     * Le reçu porte le nom de **l'auteur** du remboursement — et **non** celui
     * du caissier du shift : les deux sont différents dans cette fixture
     * (le shift de fixture est ouvert par le `CASHIER`, le remboursement est
     * enregistré par « Jean »).
     */
    expect(receipt?.text).toContain("Caissier : Jean");
    expect(receipt?.text).not.toContain(`Caissier : ${cashier.name}`);
  });

  it("(o) ne lit jamais le journal d'audit pour composer le reçu (C1, SEC-01)", async () => {
    const payments = await prisma.debtPayment.findMany({
      where: { debtId: proofDebtId },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });

    const first = payments[0];
    const before = await readDebtRefundReceipt(first?.id ?? "");

    expect(before).not.toBeNull();

    /*
     * Le journal d'audit est **purifié** : le reçu doit être **inchangé** —
     * il ne lit donc **jamais** l'`AuditLog`, qui est le journal de
     * **sécurité** (`SEC-01`).
     */
    await prisma.auditLog.deleteMany({
      where: { action: CUSTOMER_AUDIT_ACTIONS.debtPayment },
    });

    const after = await readDebtRefundReceipt(first?.id ?? "");

    expect(after?.text).toBe(before?.text);
  });

  it("(p) ne lit jamais le shift pour composer le reçu (C1)", async () => {
    const payments = await prisma.debtPayment.findMany({
      where: { debtId: proofDebtId },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });

    const first = payments[0];
    const before = await readDebtRefundReceipt(first?.id ?? "");

    /*
     * Le shift de fixture est **clôturé** : le reçu doit être **inchangé** —
     * le caissier affiché est celui **figé** sur le remboursement, et non le
     * caissier du tiroir.
     */
    await prisma.shift.update({
      where: { id: shiftId },
      data: { closedAt: new Date() },
    });

    try {
      const after = await readDebtRefundReceipt(first?.id ?? "");

      expect(after?.text).toBe(before?.text);
    } finally {
      await prisma.shift.update({
        where: { id: shiftId },
        data: { closedAt: null },
      });
    }
  });

  it("(q) refuse un remboursement sur une dette déjà soldée (RG-017)", async () => {
    const result = await recordDebtPayment(admin, input({ amount: "100.00" }));

    expect(result.ok).toBe(false);
    expect(result.code).toBe("debt-already-settled");
  });

  it("(r) laisse un profil porteur de `debts` encaisser un remboursement (D3)", async () => {
    const result = await recordDebtPayment(
      cashier,
      input({ debtId: cashierDebtId, amount: "1000.00", method: "CASH" }),
    );

    expect(result.ok).toBe(true);
    expect(result.debtStatus).toBe("PARTIAL");

    const entry = await prisma.auditLog.findFirst({
      where: { action: CUSTOMER_AUDIT_ACTIONS.debtPayment },
      orderBy: { createdAt: "desc" },
      select: { userId: true, details: true },
    });

    expect(entry?.userId).toBe(cashier.id);
    expect(entry?.details).toContain(cashierDebtId);
  });

  it("(s) refuse une dette inexistante (D2)", async () => {
    const result = await recordDebtPayment(
      admin,
      input({ debtId: "dette-inexistante" }),
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe("debt-not-found");
  });
});
