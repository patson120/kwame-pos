import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { SHIFT_AUDIT_ACTIONS } from "@/lib/pos-shift";
import {
  closeShiftBlind,
  openShift,
  recordCashMovement,
} from "@/server/cash/shift-service";

/**
 * Preuve d'exécution **base de données** du sous-lot `P3.5` — `FCT-201`,
 * `FCT-202`, `FCT-203`, `RG-020`, `RG-022`, `RG-023`, `RG-024`, `SEC-01`,
 * `SEC-03`, `AD-10`, `AD-11`.
 *
 * ## Les preuves
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | **Ouverture** : le shift est créé, la caisse est marquée ouverte, le fond de caisse est enregistré, la clôture est tracée (`SHIFT_OPEN`) |
 * | (b) | **Unicité** : une seconde ouverture sur la même caisse est **refusée** (`AD-15`) |
 * | (c) | **Pay-In / Pay-Out** : les mouvements sont écrits avec leur motif ; un Pay-Out **sans motif** est **refusé** (`RG-024`) |
 * | (d) | **Formule `RG-022`** : `expectedCash = startingCash + ventes Cash + Pay-In − Pay-Out`, **calculé par le serveur** dans la transaction de clôture |
 * | (e) | **Blind Close** : la réponse de la clôture ne contient **ni** `expectedCash` **ni** `cashDifference** (`AD-10`, `RG-021`) |
 * | (f) | **Écart** : un écart est calculé, tracé (`CASH_DIFFERENCE`) et la clôture **sans note** est **refusée** (`RG-023`) |
 * | (g) | **Clôture unique** : un shift déjà clôturé ne peut être rejoué (`AD-15`) |
 * | (h) | **Poste mobile** : un caissier qui porte **déjà** un shift ouvert ne peut pas en ouvrir un second sur une autre caisse (`cashier-shift-already-open`) |
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si `P35_SCENARIO_PROOF=1` est
 * positionnée. Il modifie les données du seed : il doit donc être exécuté
 * **seul** (`npx vitest run src/lib/__tests__/p35-scenario-proof.test.ts`).
 *
 * ## Le caissier de la preuve est **dédié**
 *
 * Le poste de travail est **mobile** : un caissier ne peut porter qu'**un**
 * shift ouvert. La preuve crée donc **son propre** caissier, et non
 * réutilise un compte du seed : aucun autre test ne peut, par son seul
 * fonctionnement, faire échouer la preuve (ni en être affecté).
 *
 * ## Restauration
 *
 * La preuve crée sa **propre caisse** et restaure exactement l'état initial :
 * shifts, mouvements, ventes, entrées de journal et caissier créés par la
 * preuve sont supprimés. L'état final est vérifié par `npm run db:verify`.
 *
 * ## Vente de preuve
 *
 * Les ventes n'existent pas encore (`P3.8` les écrit) : la preuve crée donc
 * **une** vente payée en espèces pour vérifier la formule `RG-022` avec un
 * compteur de ventes non nul. Elle est supprimée à la fin.
 */

/** Le test est ignoré si la preuve n'est pas demandée explicitement. */
const enabled = process.env["P35_SCENARIO_PROOF"] === "1";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve P3.5";

/** Nom du caissier créé par la preuve. */
const PROOF_CASHIER_NAME = "Caissier de preuve P3.5";

/** Empreinte bcrypt du code PIN du caissier de preuve (jamais utilisé). */
const PROOF_CASHIER_PIN_HASH =
  "$2b$10$C6UzMDM.H6dfI/f/IKcEe.7XyD3Jm5r5v9l1sJd0O2Kq8m2wS3zO";

/** Auteur des écritures de la preuve (caissier **dédié**). */
let actor: {
  id: string;
  name: string;
  capabilities: readonly (
    | "checkout"
    | "debts"
    | "stock"
    | "purchases"
    | "discounts"
    | "cashClose"
    | "reports"
    | "management"
    | "users"
    | "settings"
  )[];
};

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du caissier de preuve. */
let cashierId = "";

/** Identifiants des shifts créés par la preuve. */
const shiftIds: string[] = [];

/** Numéro de ticket de la vente de preuve. */
const proofInvoiceNo = `REC-P35-PROOF-${String(Date.now())}`;

/**
 * Supprime les traces de la preuve — restauration de l'état initial.
 */
async function cleanup(): Promise<void> {
  for (const shiftId of shiftIds) {
    await prisma.auditLog.deleteMany({
      where: { details: { contains: shiftId } },
    });
    await prisma.shiftCashMovement.deleteMany({ where: { shiftId } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
  }

  if (registerId.length > 0) {
    await prisma.register.deleteMany({ where: { id: registerId } });
  }

  if (cashierId.length > 0) {
    await prisma.auditLog.deleteMany({ where: { userId: cashierId } });
    await prisma.user.deleteMany({ where: { id: cashierId } });
  }
}

describe.skipIf(!enabled)("preuve d'exécution P3.5 — caisse et Blind Close", () => {
  beforeAll(async () => {
    const cashier = await prisma.user.create({
      data: {
        name: PROOF_CASHIER_NAME,
        email: `preuve-p35-${String(Date.now())}@kwame.local`,
        pinCode: PROOF_CASHIER_PIN_HASH,
        role: "CASHIER",
      },
      select: { id: true, name: true },
    });

    cashierId = cashier.id;

    actor = {
      id: cashier.id,
      name: cashier.name,
      capabilities: [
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
      ],
    };

    const register = await prisma.register.create({
      data: { name: PROOF_REGISTER_NAME, isOpen: false },
      select: { id: true },
    });

    registerId = register.id;
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it("(a) ouvre le shift, marque la caisse ouverte et trace l'ouverture", async () => {
    const result = await openShift(actor, {
      registerId,
      startingCash: "10000",
    });

    expect(result.ok).toBe(true);
    expect(result.shiftId).not.toBeNull();

    const shiftId = result.shiftId ?? "";
    shiftIds.push(shiftId);

    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { startingCash: true, closedAt: true },
    });

    expect(shift?.startingCash.toString()).toBe("10000");
    expect(shift?.closedAt).toBeNull();

    const register = await prisma.register.findUnique({
      where: { id: registerId },
      select: { isOpen: true },
    });

    expect(register?.isOpen).toBe(true);

    const audit = await prisma.auditLog.findMany({
      where: { action: SHIFT_AUDIT_ACTIONS.SHIFT_OPEN },
      select: { details: true },
    });

    expect(audit.some((entry) => entry.details.includes(shiftId))).toBe(true);
  });

  it("(b) refuse une seconde ouverture sur la même caisse", async () => {
    const result = await openShift(actor, {
      registerId,
      startingCash: "5000",
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("shift-already-open");
  });

  it("(c) enregistre les Pay-In / Pay-Out et refuse un Pay-Out sans motif", async () => {
    const shiftId = shiftIds[0] ?? "";
    const expensesBefore = await prisma.expense.count();

    const payIn = await recordCashMovement(actor, {
      shiftId,
      type: "PAY_IN",
      amount: "5000",
      reason: "Complément de fond",
    });

    expect(payIn.ok).toBe(true);

    const payOut = await recordCashMovement(actor, {
      shiftId,
      type: "PAY_OUT",
      amount: "2000",
      reason: "Transport du personnel",
    });

    expect(payOut.ok).toBe(true);

    const withoutReason = await recordCashMovement(actor, {
      shiftId,
      type: "PAY_OUT",
      amount: "1000",
      reason: "",
    });

    expect(withoutReason.ok).toBe(false);
    expect(withoutReason.code).toBe("reason-required");

    const movements = await prisma.shiftCashMovement.findMany({
      where: { shiftId },
      select: { type: true, amount: true, reason: true },
      orderBy: { createdAt: "asc" },
    });

    expect(movements).toHaveLength(2);
    expect(movements[0]?.type).toBe("PAY_IN");
    expect(movements[0]?.amount.toString()).toBe("5000");
    expect(movements[1]?.type).toBe("PAY_OUT");
    expect(movements[1]?.reason).toBe("Transport du personnel");

    // Le Pay-Out est déduit de la trésorerie du shift, **jamais** des
    // dépenses comptables : aucune dépense n'est créée (double comptage
    // interdit, `RG-024`).
    expect(await prisma.expense.count()).toBe(expensesBefore);
  });

  it("(d) calcule le montant attendu selon la formule RG-022", async () => {
    const shiftId = shiftIds[0] ?? "";

    // Vente payée en espèces de 15 000 FCFA (écrite par la preuve : les
    // ventes applicatives arrivent en `P3.8`).
    await prisma.sale.create({
      data: {
        invoiceNo: proofInvoiceNo,
        registerId,
        shiftId,
        cashierId: actor.id,
        status: "PAID",
        subTotal: new Prisma.Decimal("15000.00"),
        totalAmount: new Prisma.Decimal("15000.00"),
        paymentMethod: "CASH",
        amountTendered: new Prisma.Decimal("15000.00"),
        changeGiven: new Prisma.Decimal("0.00"),
      },
    });

    const result = await closeShiftBlind(actor, {
      shiftId,
      counted: "28000",
      note: "Clôture de preuve P3.5",
    });

    expect(result.ok).toBe(true);

    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: {
        expectedCash: true,
        actualCash: true,
        cashDifference: true,
        notes: true,
        closedAt: true,
      },
    });

    // 10 000 (fond) + 15 000 (vente cash) + 5 000 (Pay-In) − 2 000 (Pay-Out).
    expect(shift?.expectedCash?.toString()).toBe("28000");
    expect(shift?.actualCash?.toString()).toBe("28000");
    expect(shift?.cashDifference?.toString()).toBe("0");
    expect(shift?.notes).toBe("Clôture de preuve P3.5");
    expect(shift?.closedAt).not.toBeNull();

    const register = await prisma.register.findUnique({
      where: { id: registerId },
      select: { isOpen: true },
    });

    expect(register?.isOpen).toBe(false);
  });

  it("(e) ne renvoie ni montant attendu ni écart au caissier (AD-10)", async () => {
    const shiftId = shiftIds[0] ?? "";

    const payload = JSON.stringify(
      await closeShiftBlind(actor, {
        shiftId,
        counted: "27000",
        note: "Second essai de preuve",
      }),
    );

    expect(payload).not.toContain("expectedCash");
    expect(payload).not.toContain("cashDifference");
    expect(payload).not.toContain("28000");
  });

  it("(f) refuse la clôture sans note et trace l'écart (RG-023)", async () => {
    const register = await prisma.register.create({
      data: { name: `${PROOF_REGISTER_NAME} (écart)`, isOpen: false },
      select: { id: true },
    });

    const secondRegisterId = register.id;

    try {
      /*
       * Le caissier **n'a plus** de shift ouvert : le premier shift a été
       * clôturé au cas (d). Le poste de travail est mobile, mais un caissier
       * n'encaisse que sur **un** poste à la fois : c'est la raison pour
       * laquelle le second shift peut être ouvert.
       */
      const openShifts = await prisma.shift.count({
        where: { cashierId: actor.id, closedAt: null },
      });

      expect(openShifts).toBe(0);

      const opened = await openShift(actor, {
        registerId: secondRegisterId,
        startingCash: "10000",
      });

      expect(opened.ok).toBe(true);

      const shiftId = opened.shiftId ?? "";
      shiftIds.push(shiftId);

      const withoutNote = await closeShiftBlind(actor, {
        shiftId,
        counted: "9000",
        note: "",
      });

      expect(withoutNote.ok).toBe(false);
      expect(withoutNote.code).toBe("note-required");

      const closed = await closeShiftBlind(actor, {
        shiftId,
        counted: "9000",
        note: "Écart de caisse constaté lors de la preuve",
      });

      expect(closed.ok).toBe(true);

      const shift = await prisma.shift.findUnique({
        where: { id: shiftId },
        select: { expectedCash: true, cashDifference: true },
      });

      expect(shift?.expectedCash?.toString()).toBe("10000");
      expect(shift?.cashDifference?.toString()).toBe("-1000");

      const alerts = await prisma.auditLog.findMany({
        where: {
          action: SHIFT_AUDIT_ACTIONS.CASH_DIFFERENCE,
          details: { contains: shiftId },
        },
        select: { details: true },
      });

      expect(alerts).toHaveLength(1);
      expect(alerts[0]?.details).toContain("cashDifference");
      expect(alerts[0]?.details).toContain("Écart de caisse constaté");
    } finally {
      await prisma.auditLog.deleteMany({
        where: { details: { contains: secondRegisterId } },
      });
      await prisma.shiftCashMovement.deleteMany({
        where: { shift: { registerId: secondRegisterId } },
      });
      await prisma.sale.deleteMany({
        where: { registerId: secondRegisterId },
      });
      await prisma.shift.deleteMany({
        where: { registerId: secondRegisterId },
      });
      await prisma.register.deleteMany({ where: { id: secondRegisterId } });
    }
  });

  it("(g) refuse de rejouer la clôture d'un shift déjà clôturé", async () => {
    const shiftId = shiftIds[0] ?? "";

    const result = await closeShiftBlind(actor, {
      shiftId,
      counted: "28000",
      note: "Tentative de rejouement",
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("shift-already-closed");
  });

  it("(h) refuse un second shift pour le même caissier (poste mobile)", async () => {
    /*
     * Le caissier ouvre un shift sur la caisse de preuve : son poste de
     * travail est désormais occupé.
     */
    const opened = await openShift(actor, {
      registerId,
      startingCash: "10000",
    });

    expect(opened.ok).toBe(true);

    const shiftId = opened.shiftId ?? "";
    shiftIds.push(shiftId);

    /*
     * Il tente d'en ouvrir un second sur **une autre** caisse active : le
     * refus est **serveur** (`cashier-shift-already-open`). « Basculer de
     * caisse » consiste à **clôturer** le shift courant, puis à en ouvrir un
     * autre.
     */
    const otherRegister = await prisma.register.create({
      data: { name: `${PROOF_REGISTER_NAME} (poste mobile)`, isOpen: false },
      select: { id: true },
    });

    const otherRegisterId = otherRegister.id;

    try {
      const refused = await openShift(actor, {
        registerId: otherRegisterId,
        startingCash: "10000",
      });

      expect(refused.ok).toBe(false);
      expect(refused.code).toBe("cashier-shift-already-open");

      // Atomicité : **aucun** shift n'a été créé sur la seconde caisse.
      expect(
        await prisma.shift.count({ where: { registerId: otherRegisterId } }),
      ).toBe(0);

      // La seconde caisse n'a pas été marquée ouverte.
      const other = await prisma.register.findUnique({
        where: { id: otherRegisterId },
        select: { isOpen: true },
      });

      expect(other?.isOpen).toBe(false);

      // Le refus n'a écrit **aucune** trace d'ouverture.
      const traces = await prisma.auditLog.findMany({
        where: {
          action: SHIFT_AUDIT_ACTIONS.SHIFT_OPEN,
          details: { contains: otherRegisterId },
        },
        select: { id: true },
      });

      expect(traces).toHaveLength(0);

      // Le shift du caissier est **intact** : le refus ne l'a pas touché.
      const untouched = await prisma.shift.findUnique({
        where: { id: shiftId },
        select: { closedAt: true },
      });

      expect(untouched?.closedAt).toBeNull();
    } finally {
      await prisma.auditLog.deleteMany({
        where: { details: { contains: otherRegisterId } },
      });
      await prisma.shift.deleteMany({
        where: { registerId: otherRegisterId },
      });
      await prisma.register.deleteMany({ where: { id: otherRegisterId } });
    }

    // Le caissier clôt son poste : le tiroir est rendu.
    const closed = await closeShiftBlind(actor, {
      shiftId,
      counted: "10000",
      note: "Clôture du poste de preuve P13.4",
    });

    expect(closed.ok).toBe(true);
  });
});
