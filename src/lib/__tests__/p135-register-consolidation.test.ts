import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import type { CashActor } from "@/server/cash/actor";
import { buildZReport } from "@/server/cash/report-z";
import {
  createRegister,
  deactivateRegister,
} from "@/server/cash/register-service";
import {
  listRegisters,
  listRegistersForAdmin,
  type AdminRegisterView,
} from "@/server/cash/shifts";
import { closeShiftBlind, openShift } from "@/server/cash/shift-service";

/**
 * Preuve de la **consolidation par caisse** — sous-lot `P13.5`
 * (`FCT-205`, `FCT-207`, `RG-014`, `RG-020`, `RG-029`, `NFR-01`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Les caisses, les shifts et les ventes de cette preuve portent
 * des **identifiants dédiés** : nul autre test ne les utilise, et ils sont
 * **supprimés** en fin de preuve (la suppression est ici un nettoyage de
 * fixture : le code applicatif, lui, ne supprime **jamais** une caisse).
 *
 * ## Ce qui est prouvé, et comment
 *
 * | Cas | Preuve |
 * | :--- | :--- |
 * | périmètre | la console renvoie **toutes** les caisses, **désactivées comprises** |
 * | `isOpen` | cohérent avec la présence d'un shift ouvert **et** avec le champ `Register.isOpen` |
 * | `salesTotal` | **exact** : ventes `PAID` **comptées**, ventes `REFUNDED` et tickets `OPEN` **exclus** — comparé **en centimes** |
 * | `lastDeclaredFloat` | fond du shift **le plus récent** ; `null` si la caisse n'a jamais porté de shift |
 * | historique | le filtre propose la caisse **désactivée** — aucune caisse n'est masquée |
 * | Rapport Z | reste **nominatif** : le nom de la caisse y figure |
 *
 * ## Les fixtures sont **produites par le domaine**
 *
 * Les caisses et les shifts sont créés par les **Server Actions de service**
 * (`createRegister`, `deactivateRegister`, `openShift`, `closeShiftBlind`) :
 * la cohérence de `Register.isOpen` avec l'ouverture effective du shift est
 * donc celle **réelle** du domaine, pas celle d'une fixture écrite à la main.
 * Seules les **ventes** sont insérées directement : elles portent des statuts
 * (`PAID`, `REFUNDED`, `OPEN`) qu'aucun service ne produit sans encaissement.
 */

/** Suffixe unique de la preuve : les noms de caisse sont uniques en base. */
const RUN = Date.now().toString(36);

/** Jeton de la preuve : il figure dans les noms et dans les traces d'audit. */
const TOKEN = `p13-5-${RUN}`;

/** Nom de la première caisse de la preuve (ouverte). */
const NAME_A = `Caisse de preuve P13.5 A ${TOKEN}`;

/** Nom de la deuxième caisse de la preuve (désactivée). */
const NAME_B = `Caisse de preuve P13.5 B ${TOKEN}`;

/** Nom de la troisième caisse de la preuve (jamais porteuse de shift). */
const NAME_C = `Caisse de preuve P13.5 C ${TOKEN}`;

/** Motif de désactivation de la preuve. */
const REASON = "Caisse de demonstration retiree du poste";

/** Note de clôture de la preuve. */
const NOTE = "Cloture de la preuve P13.5";

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "../../../");

/**
 * Lit un fichier du code livré.
 *
 * @param relativePath Chemin relatif à la racine du dépôt.
 * @returns Le contenu du fichier.
 */
function readSource(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf8");
}

/**
 * Convertit une chaîne décimale en **centimes entiers**.
 *
 * La comparaison se fait **en centimes**, jamais en flottant : un montant
 * comme `"12500.50"` ne traverse donc aucun `Float` (`RG-014`).
 *
 * @param value Montant décimal exact.
 * @returns Les centimes.
 */
function toCents(value: string): bigint {
  const [integerPart = "0", fractionPart = ""] = value.split(".");
  const fraction = fractionPart.slice(0, 2).padEnd(2, "0");

  return BigInt(integerPart) * 100n + BigInt(fraction);
}

/** Auteur des opérations de la preuve — l'`ADMIN` du seed. */
let actor: CashActor;

/** Identifiant de la première caisse de la preuve. */
let registerAId = "";

/** Identifiant de la deuxième caisse de la preuve (désactivée). */
let registerBId = "";

/** Identifiant de la troisième caisse de la preuve (sans shift). */
let registerCId = "";

/** Identifiant du shift **ouvert** de la première caisse. */
let openShiftId = "";

/** Identifiant du shift **clos** de la deuxième caisse. */
let closedShiftId = "";

/** Identifiants des ventes créées par la preuve. */
const saleIds: string[] = [];

describe("consolidation par caisse — console d'administration (P13.5)", () => {
  beforeAll(async () => {
    const admin = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true, name: true },
    });

    if (admin === null) {
      throw new Error("ADMIN du seed introuvable");
    }

    actor = {
      id: admin.id,
      name: admin.name,
      capabilities: ["cashRegisters", "cashClose"],
    };

    const createdA = await createRegister(actor, { name: NAME_A });

    if (!createdA.ok) {
      throw new Error("création de la caisse de preuve A impossible");
    }

    registerAId = createdA.registerId;

    const createdB = await createRegister(actor, { name: NAME_B });

    if (!createdB.ok) {
      throw new Error("création de la caisse de preuve B impossible");
    }

    registerBId = createdB.registerId;

    const createdC = await createRegister(actor, { name: NAME_C });

    if (!createdC.ok) {
      throw new Error("création de la caisse de preuve C impossible");
    }

    registerCId = createdC.registerId;

    /*
     * Un shift **ouvert** puis **clos** sur la première caisse : la caisse
     * porte ainsi **deux** shifts, et le fond déclaré le plus récent n'est pas
     * le premier. Le domaine (`openShift` / `closeShiftBlind`) maintient
     * `Register.isOpen` dans la **même transaction** que le shift.
     */
    const firstShift = await openShift(actor, {
      registerId: registerAId,
      startingCash: "5000.00",
    });

    if (!firstShift.ok || firstShift.shiftId === null) {
      throw new Error("ouverture du premier shift impossible");
    }

    const closedFirst = await closeShiftBlind(actor, {
      shiftId: firstShift.shiftId,
      counted: "5000.00",
      note: NOTE,
    });

    if (!closedFirst.ok) {
      throw new Error("clôture du premier shift impossible");
    }

    const secondShift = await openShift(actor, {
      registerId: registerBId,
      startingCash: "2500.00",
    });

    if (!secondShift.ok || secondShift.shiftId === null) {
      throw new Error("ouverture du shift de la deuxième caisse impossible");
    }

    closedShiftId = secondShift.shiftId;

    const closedSecond = await closeShiftBlind(actor, {
      shiftId: secondShift.shiftId,
      counted: "2500.00",
      note: NOTE,
    });

    if (!closedSecond.ok) {
      throw new Error("clôture du shift de la deuxième caisse impossible");
    }

    /*
     * La deuxième caisse est **désactivée** : elle a servi, elle reste donc
     * visible partout — dans la console comme dans l'historique des shifts.
     */
    const deactivated = await deactivateRegister(actor, {
      registerId: registerBId,
      reason: REASON,
    });

    if (!deactivated.ok) {
      throw new Error("désactivation de la caisse de preuve B impossible");
    }

    /*
     * Le shift **ouvert** de la première caisse : il est le plus **récent**
     * de la caisse — son fond déclaré est donc celui attendu par la console.
     */
    const latest = await openShift(actor, {
      registerId: registerAId,
      startingCash: "10000.00",
    });

    if (!latest.ok || latest.shiftId === null) {
      throw new Error("ouverture du shift ouvert impossible");
    }

    openShiftId = latest.shiftId;

    /*
     * Les ventes de la preuve : deux ventes **encaissées**, une vente
     * **remboursée** et un ticket **suspendu** sur la première caisse, une
     * vente encaissée sur la deuxième. Les deux dernières **ne sont pas** des
     * ventes encaissées : elles ne doivent donc **pas** entrer dans le CA.
     */
    const sales = await prisma.$transaction(async (tx) => {
      const paidOne = await tx.sale.create({
        data: {
          invoiceNo: `REC-P13-5-${RUN}-A1`,
          registerId: registerAId,
          shiftId: openShiftId,
          cashierId: actor.id,
          status: "PAID",
          soldAt: new Date(),
          subTotal: "10000.00",
          totalAmount: "10000.00",
          paymentMethod: "CASH",
          amountTendered: "10000.00",
          changeGiven: "0.00",
        },
        select: { id: true },
      });

      const paidTwo = await tx.sale.create({
        data: {
          invoiceNo: `REC-P13-5-${RUN}-A2`,
          registerId: registerAId,
          shiftId: openShiftId,
          cashierId: actor.id,
          status: "PAID",
          soldAt: new Date(),
          subTotal: "2500.50",
          totalAmount: "2500.50",
          paymentMethod: "CASH",
          amountTendered: "2500.50",
          changeGiven: "0.00",
        },
        select: { id: true },
      });

      const refunded = await tx.sale.create({
        data: {
          invoiceNo: `REC-P13-5-${RUN}-AR`,
          registerId: registerAId,
          shiftId: openShiftId,
          cashierId: actor.id,
          status: "REFUNDED",
          soldAt: new Date(),
          subTotal: "500.00",
          totalAmount: "500.00",
          paymentMethod: "CASH",
          amountTendered: "500.00",
          changeGiven: "0.00",
        },
        select: { id: true },
      });

      const suspended = await tx.sale.create({
        data: {
          invoiceNo: `SUSP-P13-5-${RUN}-A1`,
          registerId: registerAId,
          shiftId: openShiftId,
          cashierId: actor.id,
          status: "OPEN",
          soldAt: null,
          subTotal: "3000.00",
          totalAmount: "3000.00",
          paymentMethod: null,
          amountTendered: "0.00",
          changeGiven: "0.00",
        },
        select: { id: true },
      });

      const paidOnB = await tx.sale.create({
        data: {
          invoiceNo: `REC-P13-5-${RUN}-B1`,
          registerId: registerBId,
          shiftId: closedShiftId,
          cashierId: actor.id,
          status: "PAID",
          soldAt: new Date(),
          subTotal: "7000.00",
          totalAmount: "7000.00",
          paymentMethod: "CASH",
          amountTendered: "7000.00",
          changeGiven: "0.00",
        },
        select: { id: true },
      });

      return [
        paidOne.id,
        paidTwo.id,
        refunded.id,
        suspended.id,
        paidOnB.id,
      ];
    });

    saleIds.push(...sales);
  });

  afterAll(async () => {
    const registerIds = [registerAId, registerBId, registerCId].filter(
      (id) => id !== "",
    );

    await prisma.sale.deleteMany({ where: { id: { in: saleIds } } });
    await prisma.shift.deleteMany({ where: { registerId: { in: registerIds } } });
    await prisma.register.deleteMany({ where: { id: { in: registerIds } } });

    /*
     * Les traces d'audit de la preuve sont **effacées** : le journal
     * d'audit du domaine est **append-only** (`SEC-01`), mais celui de la
     * preuve est un **fixture** — il ne doit pas survivre à la preuve, sans
     * quoi `db:verify` verrait un amorçage non vide.
     */
    await prisma.auditLog.deleteMany({ where: { details: { contains: TOKEN } } });

    await prisma.$disconnect();
  });

  it("(a) renvoie toutes les caisses, désactivées comprises (FCT-207, R5)", async () => {
    const view = await listRegistersForAdmin();
    const names = view.map((register) => register.name);

    expect(names).toContain(NAME_A);
    expect(names).toContain(NAME_B);
    expect(names).toContain(NAME_C);

    // La caisse **désactivée** est bien dans la console, marquée comme telle.
    const disabled = view.find((register) => register.id === registerBId);

    expect(disabled).toBeDefined();
    expect(disabled?.isActive).toBe(false);

    /*
     * Le **tri par nom** est celui de la base : les trois caisses de la
     * preuve apparaissent dans l'ordre de leur nom.
     */
    const order = view
      .map((register) => register.name)
      .filter((name) => name.startsWith("Caisse de preuve P13.5"));

    expect(order).toEqual([NAME_A, NAME_B, NAME_C]);
  });

  it("(b) `isOpen` est cohérent avec le shift ouvert et avec la caisse (AD-15)", async () => {
    const view = await listRegistersForAdmin();
    const open = view.find((register) => register.id === registerAId);
    const closed = view.find((register) => register.id === registerBId);

    expect(open?.isOpen).toBe(true);
    expect(open?.hasOpenShift).toBe(true);
    expect(closed?.isOpen).toBe(false);
    expect(closed?.hasOpenShift).toBe(false);

    /*
     * Cohérence **de la boutique entière** : l'état d'ouverture affiché par
     * la console est celui du domaine — il coïncide avec le champ
     * `Register.isOpen`, maintained dans la même transaction que le shift.
     */
    const registers = await prisma.register.findMany({
      select: { id: true, isOpen: true },
    });

    for (const register of registers) {
      const entry = view.find((candidate) => candidate.id === register.id);

      expect(entry).toBeDefined();
      expect(entry?.isOpen).toBe(register.isOpen);
      expect(entry?.hasOpenShift).toBe(entry?.isOpen);
    }
  });

  it("(c) `salesTotal` est exact : les ventes encaissées, et elles seules (RG-014)", async () => {
    const view = await listRegistersForAdmin();
    const open = view.find((register) => register.id === registerAId);
    const disabled = view.find((register) => register.id === registerBId);
    const neverUsed = view.find((register) => register.id === registerCId);

    // 10 000.00 + 2 500.50 : la vente remboursée et le ticket suspendu sont exclus.
    expect(toCents(open?.salesTotal ?? "")).toBe(12_500_50n);
    expect(toCents(disabled?.salesTotal ?? "")).toBe(7_000_00n);
    expect(toCents(neverUsed?.salesTotal ?? "")).toBe(0n);

    /*
     * Le cumul est **le même** que celui du tableau de bord : la vente
     * remboursée (`REFUNDED`) et le ticket suspendu (`OPEN`) n'y entrent pas.
     */
    const counted = await prisma.sale.aggregate({
      where: { registerId: registerAId, status: "PAID" },
      _sum: { totalAmount: true },
    });

    expect(toCents(open?.salesTotal ?? "")).toBe(
      toCents(counted._sum.totalAmount?.toString() ?? "0"),
    );
  });

  it("(d) `lastDeclaredFloat` est le fond du shift le plus récent (RG-020)", async () => {
    const view = await listRegistersForAdmin();
    const open = view.find((register) => register.id === registerAId);
    const disabled = view.find((register) => register.id === registerBId);
    const neverUsed = view.find((register) => register.id === registerCId);

    // Le shift **ouvert** est le plus récent : son fond déclaré est le sien.
    expect(open?.lastDeclaredFloat).toBe("10000");
    expect(disabled?.lastDeclaredFloat).toBe("2500");

    // Une caisse qui n'a **jamais** porté de shift n'a pas de fond déclaré.
    expect(neverUsed?.lastDeclaredFloat).toBeNull();

    const latest = await prisma.shift.findFirst({
      where: { registerId: registerAId },
      orderBy: { openedAt: "desc" },
      select: { startingCash: true },
    });

    /*
     * La console lit **exactement** le fond déclaré du shift le plus récent :
     * c'est la même chaîne que celle rendue par `getLastStartingCash()`.
     */
    expect(open?.lastDeclaredFloat).toBe(latest?.startingCash.toString());
  });

  it("(e) l'historique ne masque aucune caisse, désactivée comprise (FCT-205, R5)", async () => {
    const all = await listRegisters();
    const listed = all.find((register) => register.id === registerBId);

    expect(listed).toBeDefined();
    expect(listed?.isActive).toBe(false);

    // Le filtre de l'historique est alimenté par le référentiel **complet**.
    const page = readSource("src/app/(pos)/reports/shifts/page.tsx");

    expect(page).toContain("listRegisters()");

    // Le filtre **marque** la caisse désactivée sans jamais la retirer.
    const table = readSource("src/components/pos/shift-history-table.tsx");

    expect(table).toContain('useTranslations("registers")');
    expect(table).toContain('state.disabled');
    expect(table).toContain("register.isActive");
  });

  it("(f) le Rapport Z reste nominatif : le nom de la caisse y figure (FCT-204)", async () => {
    const report = await buildZReport(openShiftId);

    expect(report).not.toBeNull();
    expect(report?.identity.registerName).toBe(NAME_A);

    // Le Rapport Z n'a **pas** été modifié par la consolidation.
    const source = readSource("src/server/cash/report-z.ts");

    expect(source).toContain("registerName: shift.register.name");
  });

  it("(g) la console reste une lecture : aucune écriture (NFR-03)", async () => {
    const before = await prisma.register.count();
    const shiftsBefore = await prisma.shift.count();
    const logsBefore = await prisma.auditLog.count();

    await listRegistersForAdmin();

    expect(await prisma.register.count()).toBe(before);
    expect(await prisma.shift.count()).toBe(shiftsBefore);
    expect(await prisma.auditLog.count()).toBe(logsBefore);
  });

  it("(h) la vue de console est complète et typée (contrat de l'écran)", async () => {
    const view: readonly AdminRegisterView[] = await listRegistersForAdmin();

    for (const register of view) {
      expect(typeof register.id).toBe("string");
      expect(typeof register.name).toBe("string");
      expect(typeof register.isActive).toBe("boolean");
      expect(typeof register.isOpen).toBe("boolean");
      expect(typeof register.hasOpenShift).toBe("boolean");
      expect(typeof register.shiftCount).toBe("number");
      expect(typeof register.salesCount).toBe("number");
      expect(typeof register.salesTotal).toBe("string");
      expect(
        register.lastDeclaredFloat === null ||
          typeof register.lastDeclaredFloat === "string",
      ).toBe(true);
    }
  });
});
