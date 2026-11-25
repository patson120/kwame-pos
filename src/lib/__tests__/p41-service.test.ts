import "dotenv/config";

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  CUSTOMER_AUDIT_ACTION_LIST,
  CUSTOMER_AUDIT_ACTIONS,
} from "@/lib/customers-messages";
import type { CustomerActor } from "@/server/customers/actor";
import { redeemLoyaltyPointsInTransaction } from "@/server/customers/loyalty";
import {
  createCustomer,
  deleteCustomer,
  listCustomerDebts,
  listCustomers,
  sortCustomerDebts,
  updateCustomer,
} from "@/server/customers/service";
import {
  getShopSettings,
  SHOP_SETTINGS_ID,
  updateShopSettings,
} from "@/server/settings/service";
import type { Capability } from "@/server/auth/capabilities";

/**
 * Tests du **service serveur** du carnet clients — sous-lot `P4.1`
 * (`FCT-701`, `FCT-702`, `FCT-703`, `RG-018`, `RG-029`, `NFR-03`, `SEC-01`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Les **fixtures** portent des identifiants dédiés
 * (`690000041`…`690000044`) : nul autre test ne les utilise.
 *
 * ## Les dates de référence sont **injectées**
 *
 * Aucun contrôle ne dépend d'« aujourd'hui » : les dettes de la preuve ont
 * des échéances **fixes** et le service est appelé avec une date de
 * référence explicite (`D7`, `D13`).
 *
 * ## La base est **restituée**
 *
 * Toutes les lignes créées par la preuve (clients, dettes, ventes, shifts,
 * caisses, traces d'audit) sont supprimées à la fin : le contrôle
 * `db:verify` doit rester à **132/132** après `npm test`.
 */

/** Date de référence injectée dans tous les contrôles du carnet. */
const TODAY = "2026-06-15";

/** Préfixe des noms de fixture : il permet de nettoyer sans ambiguïté. */
const MARKER = "Preuve P4.1";

/** Téléphone canonique du client porteur de dettes. */
const PROOF_PHONE = "690000041";

/** Téléphone canonique du client dont la vente a été remboursée. */
const REFUNDED_PHONE = "690000042";

/** Téléphone canonique du client qui porte un historique. */
const HISTORY_PHONE = "690000043";

/** Téléphone canonique du client sans historique. */
const CLEAN_PHONE = "690000044";

/** Plafond de crédit du client porteur de dettes (500 000 FCFA). */
const PROOF_CREDIT_LIMIT = "500000.00";

/** Encours attendu du client porteur de dettes (45 000 FCFA). */
const PROOF_OUTSTANDING = "45000.00";

/** Valeur de point de fidélité utilisée par le contrôle « pas de rétrofit ». */
const NEW_POINT_VALUE = 2_000;

/** Ancienne valeur de point de fidélité (valeur du seed). */
const PREVIOUS_POINT_VALUE = 1_000;

/**
 * Téléphone de la boutique du seed — **repère masqué** du CDC
 * (`§14.4`) : il vaut « non configuré » (`C2`).
 */
const SHOP_PHONE_MASKED = "6XX XXX XXX";

/** Nombre de points gagnés par la vente de.fixture (figé). */
const FIXTURE_POINTS_EARNED = 5;

/** Solde de fidélité figé sur la vente de fixture. */
const FIXTURE_POINTS_BALANCE = 10;

/** Identifiant du client porteur de dettes. */
let proofCustomerId = "";

/** Identifiant du client dont la vente a été remboursée. */
let refundedCustomerId = "";

/** Identifiant du client qui porte un historique. */
let historyCustomerId = "";

/** Identifiant du client sans historique. */
let cleanCustomerId = "";

/** Identifiant de la caisse de la fixture. */
let registerId = "";

/** Identifiant du shift de la fixture. */
let shiftId = "";

/** Identifiant de la vente remboursée de la fixture. */
let refundedSaleId = "";

/**
 * Identifiants des entrées d'audit **préexistantes** au début des tests de ce
 * fichier.
 *
 * ## Pourquoi ce relevé existe (`p41-service` (r))
 *
 * Le contrôle (r) vérifie que le module clients n'écrit que des actions
 * d'audit de sa **liste blanche**. Il portait une **défaut de périmètre** :
 * il interrogeait **tout** le journal d'audit de la base et exigeait que
 * **chaque** action présente — quelle que soit sa provenance — appartienne à
 * la liste blanche du module clients.
 *
 * Or le journal est **partagé** par tous les domaines (`AuditLog` est le
 * journal de **sécurité** du projet, `SEC-01`) : les entrées des autres
 * domaines — `EXPENSE_RECORDED`, `SALE_REFUNDED`, `USER_CREATE`… — n'ont rien
 * à vérifier ici. Le contrôle ne restait vert que par un accident de
 * calendrier : chaque fichier de test nettoyait **ses** entrées en fin de
 * fichier, et l'ordre d'exécution masquait le problème. Un nouveau domaine
 * écrivant dans le journal — ou un fichier de test dont le tri alphabétique
 * change — suffisait à faire échouer un test **qui n'a rien à voir** avec lui.
 *
 * Le relevé ci-dessous **borne** le contrôle à ce que ce fichier a
 * **réellement** écrit : la cause est traitée à la racine, pas le symptôme.
 */
let auditIdsBeforeTests = new Set<string>();

/** Paramètres de la boutique avant le contrôle (restitués à la fin). */
let previousSettings: {
  readonly shopName: string;
  readonly shopArea: string | null;
  readonly shopPhone: string | null;
  readonly loyaltyPointValue: number;
} | null = null;

/**
 * Construit un acteur de test — l'auteur est **toujours** celui de la
 * session : le service ne reçoit jamais l'auteur de l'appelant (`D9`).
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
 * Crée un client de fixture.
 *
 * @param name Nom du client.
 * @param phone Téléphone canonique.
 * @param creditLimit Plafond de crédit.
 * @param loyaltyPoints Solde de points.
 * @returns L'identifiant du client.
 */
async function createFixtureCustomer(
  name: string,
  phone: string,
  creditLimit: string,
  loyaltyPoints = 0,
): Promise<string> {
  const created = await prisma.customer.create({
    data: {
      name,
      phone,
      creditLimit: new Prisma.Decimal(creditLimit),
      loyaltyPoints,
    },
    select: { id: true },
  });

  return created.id;
}

/**
 * Indique si un fichier source est un module de **Server Actions**.
 *
 * La directive est reconnue **en tête** du fichier : une mention
 * documentary (`aucune directive "use server"`) ne suffit pas.
 *
 * @param content Contenu du fichier.
 * @returns `true` si le fichier porte la directive `"use server"`.
 */
function isServerActionModule(content: string): boolean {
  return content.trimStart().startsWith('"use server";');
}

/**
 * Parcourt les fichiers source du projet (hors tests).
 *
 * @param directory Répertoire à parcourir.
 * @returns La liste des fichiers `.ts` et `.tsx`.
 */
function listSourceFiles(directory: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);

    if (entry === "__tests__" || entry === "node_modules") {
      continue;
    }

    if (statSync(path).isDirectory()) {
      files.push(...listSourceFiles(path));
      continue;
    }

    if (entry.endsWith(".ts") || entry.endsWith(".tsx")) {
      files.push(path);
    }
  }

  return files;
}

describe("service clients — carnet, dettes et fidélité (P4.1)", () => {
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

    admin = actor(
      adminUser.id,
      adminUser.name,
      ["checkout", "debts", "stock", "purchases", "discounts", "cashClose", "reports", "management", "users", "settings"],
    );
    cashier = actor(cashierUser.id, cashierUser.name, ["checkout", "debts"]);

    // Caisse et shift de la fixture : ils portent la vente remboursée.
    const register = await prisma.register.create({
      data: { name: `${MARKER} — caisse`, isOpen: true },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId: cashierUser.id,
        startingCash: new Prisma.Decimal("10000.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    proofCustomerId = await createFixtureCustomer(
      `${MARKER} — client endetté`,
      PROOF_PHONE,
      PROOF_CREDIT_LIMIT,
      20,
    );

    refundedCustomerId = await createFixtureCustomer(
      `${MARKER} — client remboursé`,
      REFUNDED_PHONE,
      "100000.00",
    );

    historyCustomerId = await createFixtureCustomer(
      `${MARKER} — client avec historique`,
      HISTORY_PHONE,
      "50000.00",
    );

    cleanCustomerId = await createFixtureCustomer(
      `${MARKER} — client sans historique`,
      CLEAN_PHONE,
      "50000.00",
    );

    /*
     * Les dettes de la fixture : une dette en cours (🟢), une dette
     * partiellement réglée (🟢), une dette **soldée** (exclue de l'encours)
     * et une dette échue de 45 jours (**urgente**, `RG-018`).
     */
    await prisma.debt.createMany({
      data: [
        {
          customerId: proofCustomerId,
          totalAmount: new Prisma.Decimal("20000.00"),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: new Date("2026-06-25T12:00:00.000Z"),
          status: "PENDING",
        },
        {
          customerId: proofCustomerId,
          totalAmount: new Prisma.Decimal("30000.00"),
          paidAmount: new Prisma.Decimal("10000.00"),
          dueDate: new Date("2026-08-24T12:00:00.000Z"),
          status: "PARTIAL",
        },
        {
          customerId: proofCustomerId,
          totalAmount: new Prisma.Decimal("50000.00"),
          paidAmount: new Prisma.Decimal("50000.00"),
          dueDate: new Date("2026-05-01T12:00:00.000Z"),
          status: "PAID",
        },
        {
          customerId: proofCustomerId,
          totalAmount: new Prisma.Decimal("5000.00"),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: new Date("2026-05-01T12:00:00.000Z"),
          status: "PENDING",
        },
        {
          customerId: historyCustomerId,
          totalAmount: new Prisma.Decimal("10000.00"),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: new Date("2026-07-01T12:00:00.000Z"),
          status: "PENDING",
        },
      ],
    });

    /*
     * La vente **remboursée** (`P3.8c`) : sa dette est **soldée** — elle ne
     * doit donc plus peser sur l'encours du client (elle ne l'a jamais
     * pesé, la vente ayant été remboursée). Elle est exclusionnée du carnet
     * comme toute dette soldée.
     */
    const product = await prisma.product.findFirst({
      select: { id: true, costPrice: true },
    });

    if (product === null) {
      throw new Error("produit du seed introuvable");
    }

    const sale = await prisma.sale.create({
      data: {
        invoiceNo: "REC-P41-0001",
        registerId,
        shiftId,
        cashierId: cashierUser.id,
        customerId: refundedCustomerId,
        status: "REFUNDED",
        soldAt: new Date("2026-05-02T10:00:00.000Z"),
        subTotal: new Prisma.Decimal("10000.00"),
        totalAmount: new Prisma.Decimal("10000.00"),
        paymentMethod: "CASH",
        amountTendered: new Prisma.Decimal("10000.00"),
        changeGiven: new Prisma.Decimal("0.00"),
        loyaltyPointsEarned: FIXTURE_POINTS_EARNED,
        loyaltyPointsBalanceAfter: FIXTURE_POINTS_BALANCE,
      },
      select: { id: true },
    });

    refundedSaleId = sale.id;

    // Le mouvement `SALE_CANCEL` accompagne la vente remboursée (`FCT-408`).
    await prisma.stockMovement.create({
      data: {
        productId: product.id,
        saleId: sale.id,
        type: "SALE_CANCEL",
        quantity: 1,
        unitCost: product.costPrice,
        reason: MARKER,
        userId: cashierUser.id,
      },
    });

    await prisma.debt.create({
      data: {
        customerId: refundedCustomerId,
        saleId: sale.id,
        totalAmount: new Prisma.Decimal("10000.00"),
        paidAmount: new Prisma.Decimal("10000.00"),
        dueDate: new Date("2026-06-10T12:00:00.000Z"),
        status: "PAID",
      },
    });

    /*
     * Relevé des entrées d'audit **préexistantes** : le contrôle (r) ne
     * vérifiera que les écritures **réalisées par les tests de ce fichier**.
     */
    auditIdsBeforeTests = new Set(
      (await prisma.auditLog.findMany({ select: { id: true } })).map(
        (entry) => entry.id,
      ),
    );
  });

  afterAll(async () => {
    // Les paramètres de la boutique sont restitués à leur valeur d'origine.
    if (previousSettings !== null) {
      await prisma.shopSettings.update({
        where: { id: SHOP_SETTINGS_ID },
        data: {
          shopName: previousSettings.shopName,
          shopArea: previousSettings.shopArea,
          shopPhone: previousSettings.shopPhone,
          loyaltyPointValue: previousSettings.loyaltyPointValue,
        },
      });
    }

    await prisma.auditLog.deleteMany({
      where: { action: { in: [...CUSTOMER_AUDIT_ACTION_LIST] } },
    });

    await prisma.stockMovement.deleteMany({ where: { saleId: refundedSaleId } });
    await prisma.debt.deleteMany({
      where: { customerId: { in: [proofCustomerId, refundedCustomerId, historyCustomerId, cleanCustomerId] } },
    });
    await prisma.sale.deleteMany({ where: { id: refundedSaleId } });
    await prisma.customer.deleteMany({
      where: {
        id: { in: [proofCustomerId, refundedCustomerId, historyCustomerId, cleanCustomerId] },
      },
    });
    await prisma.customer.deleteMany({ where: { name: { startsWith: MARKER } } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });

    await prisma.$disconnect();
  });

  it("(a) crée un client et normalise son téléphone", async () => {
    const result = await createCustomer(admin, {
      name: `${MARKER} — créé`,
      phone: "+237 6 90 00 00 50",
      address: "Bonapriso",
      preferredLang: "FR",
      creditLimit: "25000",
    });

    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();

    const created = await prisma.customer.findUnique({
      where: { phone: "690000050" },
      select: { id: true, phone: true, creditLimit: true, preferredLang: true },
    });

    expect(created).not.toBeNull();
    expect(created?.creditLimit.toFixed(2)).toBe("25000.00");
    expect(created?.preferredLang).toBe("FR");

    const entry = await prisma.auditLog.findFirst({
      where: { action: CUSTOMER_AUDIT_ACTIONS.create },
      orderBy: { createdAt: "desc" },
      select: { action: true, details: true },
    });

    expect(entry?.action).toBe("CUSTOMER_CREATE");
    expect(entry?.details).toContain("690000050");
  });

  it("(b) refuse un doublon : même numéro, deux formats différents", async () => {
    const result = await createCustomer(admin, {
      name: `${MARKER} — doublon`,
      phone: "690 00 00 50",
      address: "",
      preferredLang: "FR",
      creditLimit: "1000",
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("duplicate-phone");

    // Un seul client porte ce numéro : l'unicité porte bien sur la valeur
    // **normalisée**.
    expect(
      await prisma.customer.count({ where: { phone: "690000050" } }),
    ).toBe(1);
  });

  it("(c) refuse une saisie invalide sans rien écrire", async () => {
    const before = await prisma.customer.count();

    const cases = [
      { input: { name: "A", phone: PROOF_PHONE, address: "", preferredLang: "FR", creditLimit: "0" }, code: "invalid-name" },
      { input: { name: `${MARKER} — x`, phone: "12345", address: "", preferredLang: "FR", creditLimit: "0" }, code: "invalid-phone" },
      { input: { name: `${MARKER} — x`, phone: "690000099", address: "", preferredLang: "ES", creditLimit: "0" }, code: "invalid-language" },
      { input: { name: `${MARKER} — x`, phone: "690000099", address: "", preferredLang: "FR", creditLimit: "-10" }, code: "invalid-credit-limit" },
    ] as const;

    for (const item of cases) {
      const result = await createCustomer(admin, item.input);

      expect(result.ok).toBe(false);
      expect(result.code).toBe(item.code);
    }

    expect(await prisma.customer.count()).toBe(before);
  });

  it("(d) refuse toute écriture à un profil sans `management`", async () => {
    const before = await prisma.customer.count();

    const created = await createCustomer(cashier, {
      name: `${MARKER} — refusé`,
      phone: "690000051",
      address: "",
      preferredLang: "FR",
      creditLimit: "1000",
    });
    const updated = await updateCustomer(cashier, cleanCustomerId, {
      name: `${MARKER} — refusé`,
      phone: CLEAN_PHONE,
      address: "",
      preferredLang: "FR",
      creditLimit: "1000",
    });
    const deleted = await deleteCustomer(cashier, cleanCustomerId);

    expect(created.code).toBe("forbidden");
    expect(updated.code).toBe("forbidden");
    expect(deleted.code).toBe("forbidden");
    expect(await prisma.customer.count()).toBe(before);
  });

  it("(e) modifie un client et ne trace que les champs modifiés", async () => {
    const before = await prisma.auditLog.count({
      where: { action: CUSTOMER_AUDIT_ACTIONS.update },
    });

    const result = await updateCustomer(admin, cleanCustomerId, {
      name: `${MARKER} — renommé`,
      phone: CLEAN_PHONE,
      address: "Akwa",
      preferredLang: "EN",
      creditLimit: "60000",
    });

    expect(result.ok).toBe(true);

    const updated = await prisma.customer.findUnique({
      where: { id: cleanCustomerId },
      select: { name: true, address: true, preferredLang: true, creditLimit: true },
    });

    expect(updated?.name).toBe(`${MARKER} — renommé`);
    expect(updated?.address).toBe("Akwa");
    expect(updated?.preferredLang).toBe("EN");
    expect(updated?.creditLimit.toFixed(2)).toBe("60000.00");

    const entry = await prisma.auditLog.findFirst({
      where: { action: CUSTOMER_AUDIT_ACTIONS.update },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    });

    expect(entry).not.toBeNull();

    const details = JSON.parse(entry?.details ?? "{}") as {
      readonly changedFields?: readonly string[];
      readonly changes?: Readonly<Record<string, unknown>>;
    };

    expect(details.changedFields).toEqual(
      expect.arrayContaining(["name", "address", "preferredLang", "creditLimit"]),
    );
    // La trace est **symétrique** : `changes` ne porte que les champs annoncés.
    expect(Object.keys(details.changes ?? {}).sort()).toEqual(
      [...(details.changedFields ?? [])].sort(),
    );
    expect(
      await prisma.auditLog.count({
        where: { action: CUSTOMER_AUDIT_ACTIONS.update },
      }),
    ).toBe(before + 1);
  });

  it("(f) ne modifie jamais les points de fidélité à la main", async () => {
    const before = await prisma.customer.findUnique({
      where: { id: proofCustomerId },
      select: { loyaltyPoints: true },
    });

    expect(before?.loyaltyPoints).toBe(20);

    await updateCustomer(admin, proofCustomerId, {
      name: `${MARKER} — endetté`,
      phone: PROOF_PHONE,
      address: "Bamboushe",
      preferredLang: "FR",
      creditLimit: PROOF_CREDIT_LIMIT,
    });

    const after = await prisma.customer.findUnique({
      where: { id: proofCustomerId },
      select: { loyaltyPoints: true },
    });

    expect(after?.loyaltyPoints).toBe(20);
  });

  it("(g) refuse la suppression d'un client qui porte un historique", async () => {
    const result = await deleteCustomer(admin, historyCustomerId);

    expect(result.ok).toBe(false);
    expect(result.code).toBe("has-history");

    const still = await prisma.customer.findUnique({
      where: { id: historyCustomerId },
      select: { id: true },
    });

    expect(still).not.toBeNull();

    const entry = await prisma.auditLog.findFirst({
      where: { action: CUSTOMER_AUDIT_ACTIONS.delete },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    });

    const details = JSON.parse(entry?.details ?? "{}") as {
      readonly outcome?: string;
      readonly refusalReason?: string;
    };

    expect(details.outcome).toBe("refused");
    expect(details.refusalReason).toBe("has-debts");
  });

  it("(h) supprime un client sans historique et trace l'opération", async () => {
    const result = await deleteCustomer(admin, cleanCustomerId);

    expect(result.ok).toBe(true);

    const removed = await prisma.customer.findUnique({
      where: { id: cleanCustomerId },
      select: { id: true },
    });

    expect(removed).toBeNull();

    const entry = await prisma.auditLog.findFirst({
      where: { action: CUSTOMER_AUDIT_ACTIONS.delete },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    });

    const details = JSON.parse(entry?.details ?? "{}") as {
      readonly outcome?: string;
    };

    expect(details.outcome).toBe("applied");
  });

  it("(i) calcule l'encours sur les dettes non soldées et exclut les soldées", async () => {
    const page = await listCustomers({
      search: PROOF_PHONE,
      page: 1,
      today: TODAY,
    });

    const item = page.items.find((entry) => entry.id === proofCustomerId);

    expect(item).toBeDefined();
    // 20 000 (PENDING) + 20 000 (PARTIAL restant) + 5 000 (échue) ; la
    // dette soldée (50 000) est exclue.
    expect(item?.outstanding).toBe(PROOF_OUTSTANDING);
    expect(item?.debtCount).toBe(3);
  });

  it("(j) exclut du carnet la vente remboursée et les dettes soldées", async () => {
    const carnet = await listCustomerDebts({ sort: "default", today: TODAY });

    expect(
      carnet.debts.some((debt) => debt.customerId === refundedCustomerId),
    ).toBe(false);
    expect(
      carnet.debts.some(
        (debt) => debt.customerId === proofCustomerId && debt.totalAmount === "50000.00",
      ),
    ).toBe(false);
  });

  it("(k) calcule les statuts 🟢 🟡 🔴 sur la date de référence injectée", async () => {
    const page = await listCustomers({
      search: PROOF_PHONE,
      page: 1,
      today: TODAY,
    });

    const item = page.items.find((entry) => entry.id === proofCustomerId);

    // Le client porte une dette échue de 45 jours : son statut agrégé est
    // le plus défavorable.
    expect(item?.level).toBe("overdue");

    const debts = await prisma.debt.findMany({
      where: { customerId: proofCustomerId, status: { not: "PAID" } },
      select: { dueDate: true },
    });

    expect(debts.length).toBe(3);

    const carnet = await listCustomerDebts({ sort: "dueDate", today: TODAY });
    const levels = carnet.debts
      .filter((debt) => debt.customerId === proofCustomerId)
      .map((debt) => debt.level);

    // Une échéance dans 10 jours est « en cours », une échéance échue est
    // « en retard ».
    expect(levels).toContain("onTrack");
    expect(levels).toContain("overdue");
  });

  it("(l) remonte en tête les dettes de plus de 30 jours (RG-018)", async () => {
    const carnet = await listCustomerDebts({ sort: "default", today: TODAY });

    const first = carnet.debts[0];

    expect(first).toBeDefined();
    expect(first?.customerId).toBe(proofCustomerId);
    expect(first?.isUrgent).toBe(true);
    expect(first?.daysLate).toBe(45);

    // Le tri par défaut place toutes les dettes urgentes avant les autres.
    const firstNotUrgent = carnet.debts.findIndex((debt) => !debt.isUrgent);

    expect(carnet.debts.findIndex((debt) => debt.isUrgent)).toBeLessThan(
      firstNotUrgent === -1 ? carnet.debts.length : firstNotUrgent,
    );
  });

  it("(m) propose un tri par statut, montant, échéance et nom", async () => {
    const carnet = await listCustomerDebts({ sort: "status", today: TODAY });

    const weights = carnet.debts.map((debt) =>
      debt.level === "overdue" ? 0 : debt.level === "dueSoon" ? 1 : 2,
    );

    expect([...weights].sort((left, right) => left - right)).toEqual(weights);

    const byAmount = sortCustomerDebts(carnet.debts, "amount");
    const amounts = byAmount.map((debt) => Number(debt.remainingAmount));

    expect([...amounts].sort((left, right) => right - left)).toEqual(amounts);
  });

  it("(n) expose une jauge cohérente avec l'encours et le plafond", async () => {
    const page = await listCustomers({
      search: PROOF_PHONE,
      page: 1,
      today: TODAY,
    });

    const item = page.items.find((entry) => entry.id === proofCustomerId);

    // 45 000 FCFA d'encours pour un plafond de 500 000 FCFA : 9 %.
    expect(item?.gauge.level).toBe("low");
    expect(item?.gauge.percent).toBe(9);
    expect(item?.gauge.hasLimit).toBe(true);
    expect(item?.gauge.isExceeded).toBe(false);
    expect(item?.gauge.limitCents).toBe(50_000_000);
    expect(item?.gauge.consumedCents).toBe(4_500_000);
    expect(item?.gauge.remainingCents).toBe(45_500_000);
  });

  it("(o) paramètre la valeur du point sans réécrire les ventes passées", async () => {
    const current = await getShopSettings();

    previousSettings = current;

    const before = await prisma.sale.findUnique({
      where: { id: refundedSaleId },
      select: { loyaltyPointsEarned: true, loyaltyPointsBalanceAfter: true },
    });

    expect(before?.loyaltyPointsEarned).toBe(FIXTURE_POINTS_EARNED);
    expect(before?.loyaltyPointsBalanceAfter).toBe(FIXTURE_POINTS_BALANCE);

    /*
     * `C2` : le téléphone du seed (`6XX XXX XXX`) est le **repère
     * masqué** du CDC (`§14.4`) : il n'est pas un numéro, il vaut « non
     * configuré ». Il est **accepté** — et conservé tel quel — : les
     * paramètres du seed restent donc enregistrables, **y compris** la
     * valeur du point de fidélité.
     */
    const seeded = await updateShopSettings(admin, {
      shopName: current.shopName,
      shopArea: current.shopArea ?? "",
      shopPhone: SHOP_PHONE_MASKED,
      loyaltyPointValue: String(PREVIOUS_POINT_VALUE),
    });

    expect(seeded.ok).toBe(true);
    expect((await getShopSettings()).shopPhone).toBe(SHOP_PHONE_MASKED);

    const result = await updateShopSettings(admin, {
      shopName: current.shopName,
      shopArea: current.shopArea ?? "",
      shopPhone: SHOP_PHONE_MASKED,
      loyaltyPointValue: String(NEW_POINT_VALUE),
    });

    expect(result.ok).toBe(true);

    const settings = await getShopSettings();

    expect(settings.loyaltyPointValue).toBe(NEW_POINT_VALUE);
    // Le repère est **conservé tel quel** : jamais normalisé, jamais
    // amputé.
    expect(settings.shopPhone).toBe(SHOP_PHONE_MASKED);

    /*
     * Un numéro **réellement** invalide reste **refusé**, avec le code
     * `invalid-shop-phone` : le repère n'ouvre aucune porte au
     * garbage.
     */
    const invalid = await updateShopSettings(admin, {
      shopName: current.shopName,
      shopArea: current.shopArea ?? "",
      shopPhone: "12345",
      loyaltyPointValue: String(NEW_POINT_VALUE),
    });

    expect(invalid.ok).toBe(false);
    expect(invalid.code).toBe("invalid-shop-phone");
    expect((await getShopSettings()).shopPhone).toBe(SHOP_PHONE_MASKED);

    // **Aucun rétrofit** : les points gagnés par la vente passée sont figés.
    const after = await prisma.sale.findUnique({
      where: { id: refundedSaleId },
      select: { loyaltyPointsEarned: true, loyaltyPointsBalanceAfter: true },
    });

    expect(after?.loyaltyPointsEarned).toBe(FIXTURE_POINTS_EARNED);
    expect(after?.loyaltyPointsBalanceAfter).toBe(FIXTURE_POINTS_BALANCE);

    const entry = await prisma.auditLog.findFirst({
      where: { action: CUSTOMER_AUDIT_ACTIONS.settingsUpdate },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    });

    const details = JSON.parse(entry?.details ?? "{}") as {
      readonly changedFields?: readonly string[];
      readonly changes?: Readonly<
        Record<string, { readonly from: string; readonly to: string }>
      >;
    };

    expect(details.changedFields).toContain("loyaltyPointValue");
    expect(details.changes?.["loyaltyPointValue"]?.from).toBe(
      String(PREVIOUS_POINT_VALUE),
    );
    expect(details.changes?.["loyaltyPointValue"]?.to).toBe(
      String(NEW_POINT_VALUE),
    );
  });

  it("(p) convertit les points dans la transaction fournie par l'appelant", async () => {
    const settings = await getShopSettings();

    const before = await prisma.customer.findUnique({
      where: { id: proofCustomerId },
      select: { loyaltyPoints: true },
    });

    expect(before?.loyaltyPoints).toBe(20);

    /*
     * `C1` : la conversion de points est un **effet de vente**. Elle est
     * donc faite dans une transaction **fournie par l'appelant** — c'est
     * ainsi que `P4.1 bis` la branchera dans la transaction unique de la
     * vente (`RG-001`).
     */
    const result = await prisma.$transaction(async (tx) =>
      redeemLoyaltyPointsInTransaction(tx, {
        customerId: proofCustomerId,
        points: 2,
        pointValue: settings.loyaltyPointValue,
        capabilities: admin.capabilities,
      }),
    );

    expect(result.ok).toBe(true);
    // 2 points × 2 000 FCFA = 4 000 FCFA, un multiple **exact** du point.
    expect(result.ok ? result.discountAmount : "").toBe("4000.00");
    expect(result.ok ? result.remainingPoints : -1).toBe(18);

    const customer = await prisma.customer.findUnique({
      where: { id: proofCustomerId },
      select: { loyaltyPoints: true },
    });

    expect(customer?.loyaltyPoints).toBe(18);
  });

  it("(q) refuse la conversion quand l'appelant n'a pas les permissions requises", async () => {
    const settings = await getShopSettings();

    const result = await prisma.$transaction(async (tx) =>
      redeemLoyaltyPointsInTransaction(tx, {
        customerId: proofCustomerId,
        points: 1,
        pointValue: settings.loyaltyPointValue,
        capabilities: cashier.capabilities,
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.code).toBe("forbidden");

    const customer = await prisma.customer.findUnique({
      where: { id: proofCustomerId },
      select: { loyaltyPoints: true },
    });

    expect(customer?.loyaltyPoints).toBe(18);
  });

  it("(r) n'écrit que des actions d'audit de la liste blanche", async () => {
    const entries = await prisma.auditLog.findMany({
      select: { id: true, action: true },
    });

    /*
     * Seules les écritures **réalisées par ce fichier** sont vérifiées : le
     * journal est partagé par tous les domaines (`SEC-01`) et les actions des
     * autres domaines ne relèvent pas de la liste blanche du module clients.
     */
    const written = entries.filter((entry) => !auditIdsBeforeTests.has(entry.id));

    for (const entry of written) {
      expect(CUSTOMER_AUDIT_ACTION_LIST).toContain(entry.action);
    }
  });

  it("(s) ne modifie ni ne supprime jamais une entrée d'audit (SEC-01)", () => {
    const forbidden = [
      "auditLog.update",
      "auditLog.delete",
      "auditLog.deleteMany",
      "auditLog.upsert",
    ];

    const offenders: string[] = [];

    for (const file of listSourceFiles(join(process.cwd(), "src"))) {
      const content = readFileSync(file, "utf8");

      for (const pattern of forbidden) {
        if (content.includes(pattern)) {
          offenders.push(`${file} → ${pattern}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it("(t) n'expose aucun chemin de débit des points hors transaction de vente", async () => {
    /*
     * `C1` : le module de fidélité n'expose **que** la conversion **in
     * transaction**. Il n'existe donc **aucun** point d'entrée autonome,
     * capable d'ouvrir sa propre transaction et de débiter des points sans
     * acte commercial.
     */
    const loyaltyModule = await import("@/server/customers/loyalty");

    expect(Object.keys(loyaltyModule)).toEqual([
      "redeemLoyaltyPointsInTransaction",
    ]);

    /*
     * L'action serveur autonome de conversion a été **supprimée** : elle
     * n'existe plus dans le dépôt.
     */
    expect(
      existsSync(
        join(process.cwd(), "src/server/customers/loyalty-actions.ts"),
      ),
    ).toBe(false);

    /*
     * Aucune Server Action du module **clients** ni du module **paramètres**
     * ne mentionne la fidélité : aucune d'elles ne peut débiter de points.
     */
    const actionModules = [
      ...listSourceFiles(join(process.cwd(), "src/server/customers")),
      ...listSourceFiles(join(process.cwd(), "src/server/settings")),
    ].filter((file) => isServerActionModule(readFileSync(file, "utf8")));

    expect(actionModules.length).toBeGreaterThan(0);

    for (const file of actionModules) {
      const content = readFileSync(file, "utf8");

      expect(content.toLowerCase()).not.toContain("loyalty");
      expect(content).not.toContain("redeemLoyaltyPointsInTransaction");
    }

    /*
     * Preuve en base : le solde de points du client est **inchangé** et
     * **aucune** trace d'audit ne porte sur les points de fidélité — la
     * traçabilité de la conversion **dans** la vente sera posée par
     * `P4.1 bis` (`SEC-01`, `D10`).
     */
    const customer = await prisma.customer.findUnique({
      where: { id: proofCustomerId },
      select: { loyaltyPoints: true },
    });

    expect(customer?.loyaltyPoints).toBe(18);

    const traces = await prisma.auditLog.findMany({
      where: { action: { in: [...CUSTOMER_AUDIT_ACTION_LIST] } },
      select: { details: true },
    });

    expect(
      traces.some((trace) => trace.details.includes("loyaltyPoints")),
    ).toBe(false);
  });
});
