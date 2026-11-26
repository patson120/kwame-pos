import "dotenv/config";

import { Prisma } from "@prisma/client";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { CSV_BOM } from "@/lib/audit-csv";
import { AUDIT_PAGE_SIZE } from "@/lib/audit-types";
import { buildAnalyticsCharts } from "@/server/analytics/charts";
import { readWeeklyAnomalyReport } from "@/server/audit/anomalies";
import { buildAuditJournalCsv } from "@/server/audit/csv";
import {
  listAuditActionOptions,
  listAuditEntries,
  listAuditEntriesForExport,
  listAuditUserOptions,
} from "@/server/audit/service";

/**
 * Tests du **service serveur** du journal d'audit, du rapport d'anomalies et
 * des graphiques — sous-lot `P4.4` (`FCT-803`, `FCT-804`, `FCT-805`,
 * `SEC-01`, `SEC-04`, `RG-026`, `RG-029`, `SEC-01`, `NFR-03`, `NFR-06`,
 * décisions `D2` à `D13`).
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
 * | (a) | la consultation du journal et le rapport d'anomalies n'écrivent **rien** (`D5`) |
 * | (b) | la **pagination** est **serveur** (20 entrées par page) (`D7`) |
 * | (c) | les **filtres** sont appliqués **côté serveur** et sont cumulables (`D6`) |
 * | (d) | le rapport d'anomalies couvre les **trois familles** (`SEC-04`, `D8`) |
 * | (e) | les **marges par catégorie** sortent du moteur de marge (`D3`) |
 * | (f) | le **CSV** est produit par le serveur à partir des données lues (`D9`) |
 * | (g) | le journal est **inaltérable** : 0 `update` / `delete` / `upsert` (`SEC-01`) |
 */

/** Préfixe des fixtures : il permet de nettoyer sans ambiguïté. */
const MARKER = "Preuve P4.4";

/** Date de référence de la preuve (jour d'affaires). */
const TODAY = "2026-06-15";

/** Action d'annulation réellement écrite par l'application. */
const CANCELLATION_ACTION = "TICKET_ITEM_CANCELLED";

/** Action de remise excessive réellement écrite par l'application. */
const DISCOUNT_ACTION = "TICKET_DISCOUNT_APPLIED";

/** Identifiant de la caisse créée par la preuve. */
let registerId = "";

/** Identifiant du shift créé par la preuve. */
let shiftId = "";

/** Identifiant du shift à écart de caisse créé par la preuve. */
let faultyShiftId = "";

/** Identifiant de l'ADMIN du seed : premier auteur. */
let firstAuthorId = "";

/** Identifiant du MANAGER du seed : second auteur. */
let secondAuthorId = "";

/** Identifiant de la catégorie créée par la preuve. */
let categoryId = "";

/** Identifiant du produit créé par la preuve. */
let productId = "";

/**
 * Liste les fichiers d'un répertoire, récursivement.
 *
 * @param directory Répertoire à parcourir.
 * @returns Les chemins de fichiers.
 */
function listFiles(directory: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);

    if (statSync(path).isDirectory()) {
      files.push(...listFiles(path));
      continue;
    }

    files.push(path);
  }

  return files;
}

describe("P4.4 — service du journal d'audit et des graphiques (service)", () => {
  beforeAll(async () => {
    const admin = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true },
    });

    const manager = await prisma.user.findFirst({
      where: { role: "MANAGER" },
      select: { id: true },
    });

    if (admin === null || manager === null) {
      throw new Error("ADMIN ou MANAGER du seed introuvable");
    }

    firstAuthorId = admin.id;
    secondAuthorId = manager.id;

    const register = await prisma.register.create({
      data: { name: `Caisse ${MARKER}`, isOpen: false },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId: firstAuthorId,
        openedAt: new Date("2026-06-01T08:00:00.000Z"),
        startingCash: new Prisma.Decimal("0.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    /*
     * Une session **clôturée avec un écart** : l'écart de caisse est l'une
     * des trois familles du rapport hebdomadaire (`SEC-04`, `D8`).
     */
    const faultyShift = await prisma.shift.create({
      data: {
        registerId,
        cashierId: secondAuthorId,
        openedAt: new Date("2026-06-14T08:00:00.000Z"),
        closedAt: new Date("2026-06-14T18:00:00.000Z"),
        startingCash: new Prisma.Decimal("10000.00"),
        expectedCash: new Prisma.Decimal("10000.00"),
        actualCash: new Prisma.Decimal("9500.00"),
        cashDifference: new Prisma.Decimal("-500.00"),
        notes: `Écart de preuve ${MARKER}`,
      },
      select: { id: true },
    });

    faultyShiftId = faultyShift.id;

    /*
     * Une catégorie et un produit **dédiés** : la marge de la catégorie est
     * alors entièrement déterminée par la preuve.
     */
    const category = await prisma.category.create({
      data: { nameFr: `Catégorie ${MARKER}`, nameEn: `Category ${MARKER}` },
      select: { id: true },
    });

    categoryId = category.id;

    const product = await prisma.product.create({
      data: {
        name: `Produit ${MARKER}`,
        categoryId,
        costPrice: new Prisma.Decimal("1000.00"),
        sellPrice: new Prisma.Decimal("1500.00"),
        currentStock: 100,
      },
      select: { id: true },
    });

    productId = product.id;

    /*
     * Une vente validée du mois, avec deux lignes : la marge par catégorie
     * vaut la marge brute (500) **moins** la quote-part de remise.
     */
    const sale = await prisma.sale.create({
      data: {
        invoiceNo: `REC-P44-SERVICE-PAID-0001`,
        registerId,
        shiftId,
        cashierId: firstAuthorId,
        status: "PAID",
        soldAt: new Date("2026-06-15T10:00:00.000Z"),
        subTotal: new Prisma.Decimal("3000.00"),
        discountAmount: new Prisma.Decimal("300.00"),
        totalAmount: new Prisma.Decimal("2700.00"),
        paymentMethod: "CASH",
        amountTendered: new Prisma.Decimal("3000.00"),
        changeGiven: new Prisma.Decimal("300.00"),
      },
      select: { id: true },
    });

    await prisma.saleItem.createMany({
      data: [
        {
          saleId: sale.id,
          productId,
          quantity: 2,
          unitCost: new Prisma.Decimal("1000.00"),
          unitPrice: new Prisma.Decimal("1500.00"),
          discount: new Prisma.Decimal("0.00"),
          totalPrice: new Prisma.Decimal("3000.00"),
          isWholesale: false,
          detailPriceAuthorized: false,
        },
      ],
    });

    await prisma.paymentDetail.create({
      data: {
        saleId: sale.id,
        method: "CASH",
        amount: new Prisma.Decimal("2700.00"),
      },
    });

    /*
     * Les **entrées de journal** de la preuve : trois annulations (au-dessus
     * du seuil d'alerte) et une remise excessive (en dessous).
     */
    await prisma.auditLog.createMany({
      data: [
        ...Array.from({ length: 3 }, () => ({
          userId: firstAuthorId,
          action: CANCELLATION_ACTION,
          details: JSON.stringify({ marker: MARKER, outcome: "applied" }),
          createdAt: new Date("2026-06-14T09:00:00.000Z"),
        })),
        {
          userId: secondAuthorId,
          action: CANCELLATION_ACTION,
          details: JSON.stringify({ marker: MARKER, outcome: "applied" }),
          createdAt: new Date("2026-06-14T10:00:00.000Z"),
        },
        {
          userId: secondAuthorId,
          action: DISCOUNT_ACTION,
          details: JSON.stringify({ marker: MARKER, outcome: "applied" }),
          createdAt: new Date("2026-06-14T11:00:00.000Z"),
        },
        {
          userId: firstAuthorId,
          action: "EXPENSE_RECORDED",
          details: JSON.stringify({ marker: MARKER, title: "Loyer" }),
          createdAt: new Date("2026-06-15T08:00:00.000Z"),
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.paymentDetail.deleteMany({
      where: { sale: { invoiceNo: "REC-P44-SERVICE-PAID-0001" } },
    });
    await prisma.saleItem.deleteMany({
      where: { sale: { invoiceNo: "REC-P44-SERVICE-PAID-0001" } },
    });
    await prisma.sale.deleteMany({
      where: { invoiceNo: "REC-P44-SERVICE-PAID-0001" },
    });

    await prisma.auditLog.deleteMany({
      where: { details: { contains: MARKER } },
    });

    await prisma.shift.deleteMany({ where: { id: { in: [shiftId, faultyShiftId] } } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.product.deleteMany({ where: { id: productId } });
    await prisma.category.deleteMany({ where: { id: categoryId } });

    await prisma.$disconnect();
  });

  it("(a) ne lit qu'en lecture : ni ligne, ni entrée d'audit (D5)", async () => {
    const before = {
      audits: await prisma.auditLog.count(),
      shifts: await prisma.shift.count(),
      sales: await prisma.sale.count(),
      products: await prisma.product.count(),
    };

    await listAuditEntries({ filters: {
      userId: null,
      action: null,
      from: null,
      to: null,
    }, page: 1 });
    await listAuditEntriesForExport({
      filters: { userId: null, action: null, from: null, to: null },
    });
    await readWeeklyAnomalyReport({ today: TODAY });
    await listAuditUserOptions();
    await listAuditActionOptions();

    const after = {
      audits: await prisma.auditLog.count(),
      shifts: await prisma.shift.count(),
      sales: await prisma.sale.count(),
      products: await prisma.product.count(),
    };

    expect(after).toEqual(before);
  });

  it("(b) pagine côté serveur, 20 entrées par page (D7)", async () => {
    const page = await listAuditEntries({
      filters: { userId: null, action: null, from: null, to: null },
      page: 1,
    });

    expect(page.pageSize).toBe(AUDIT_PAGE_SIZE);
    expect(page.items.length).toBeLessThanOrEqual(AUDIT_PAGE_SIZE);
    expect(page.pageCount).toBeGreaterThanOrEqual(1);

    // La page demandée au-delà du dernier folio renvoie le **dernier** folio.
    const last = await listAuditEntries({
      filters: { userId: null, action: null, from: null, to: null },
      page: 999,
    });

    expect(last.page).toBe(last.pageCount);
  });

  it("(c) applique les filtres côté serveur et de façon cumulative (D6)", async () => {
    const all = await listAuditEntries({
      filters: { userId: null, action: null, from: null, to: null },
      page: 1,
    });

    const byAction = await listAuditEntries({
      filters: {
        userId: null,
        action: CANCELLATION_ACTION,
        from: null,
        to: null,
      },
      page: 1,
    });

    expect(byAction.total).toBe(4);
    expect(byAction.total).toBeLessThan(all.total);

    const byUser = await listAuditEntries({
      filters: {
        userId: firstAuthorId,
        action: CANCELLATION_ACTION,
        from: null,
        to: null,
      },
      page: 1,
    });

    expect(byUser.total).toBe(3);
    expect(
      byUser.items.every((entry) => entry.action === CANCELLATION_ACTION),
    ).toBe(true);
    expect(byUser.items.every((entry) => entry.userId === firstAuthorId)).toBe(
      true,
    );

    // La **période** borne l'intervalle : les entrées du 14 et du 15 juin.
    const byPeriod = await listAuditEntries({
      filters: {
        userId: null,
        action: null,
        from: "2026-06-15",
        to: "2026-06-15",
      },
      page: 1,
    });

    expect(byPeriod.total).toBe(1);
    expect(byPeriod.items[0]?.action).toBe("EXPENSE_RECORDED");

    // Une borne de période **hors** de la fenêtre ne renvoie rien.
    const outside = await listAuditEntries({
      filters: {
        userId: null,
        action: null,
        from: "2026-01-01",
        to: "2026-01-31",
      },
      page: 1,
    });

    expect(outside.total).toBe(0);
  });

  it("(d) produit le rapport d'anomalies : les trois familles (SEC-04, D8)", async () => {
    const report = await readWeeklyAnomalyReport({ today: TODAY });

    expect(report.startCivil).toBe("2026-06-09");
    expect(report.endCivil).toBe("2026-06-15");
    expect(report.threshold).toBe(3);

    // 1. Les **écarts de caisse**.
    expect(report.cashDifferences).toHaveLength(1);
    expect(report.cashDifferences[0]?.difference).toBe("-500.00");
    expect(report.cashDifferences[0]?.cashierName).toBeDefined();

    // 2. Les **annulations par caissier** : 3 occurrences (seuil atteint) et
    //    1 occurrence (sous le seuil, mais **listée**).
    expect(report.cancellations).toHaveLength(2);

    const frequent = report.cancellations.find(
      (entry) => entry.userId === firstAuthorId,
    );
    const below = report.cancellations.find(
      (entry) => entry.userId === secondAuthorId,
    );

    expect(frequent?.count).toBe(3);
    expect(frequent?.isFrequent).toBe(true);
    expect(below?.count).toBe(1);
    expect(below?.isFrequent).toBe(false);

    // 3. Les **remises excessives**.
    expect(report.excessiveDiscounts).toHaveLength(1);
    expect(report.excessiveDiscounts[0]?.count).toBe(1);
    expect(report.excessiveDiscounts[0]?.isFrequent).toBe(false);
  });

  it("(e) agrège les marges par catégorie (FCT-803, D3)", async () => {
    const charts = await buildAnalyticsCharts({
      paymentMethods: [],
      locale: "fr",
      today: TODAY,
    });

    const category = charts.categoryMargins.find(
      (point) => point.categoryId === categoryId,
    );

    // Marge brute : (1 500 − 1 000) × 2 = 1 000 ; quote-part de remise : 300.
    expect(category?.label).toBe(`Catégorie ${MARKER}`);
    expect(category?.value).toBe(700);

    // La série journalière couvre **tous** les jours du mois écoulés.
    expect(charts.dailyRevenue).toHaveLength(15);
    expect(charts.dailyRevenue[0]?.date).toBe("2026-06-01");
    expect(charts.dailyRevenue[14]?.date).toBe("2026-06-15");
    expect(charts.dailyRevenue[14]?.value).toBe(2700);
  });

  it("(f) produit le CSV du journal à partir des données lues (D9)", async () => {
    const entries = await listAuditEntriesForExport({
      filters: {
        userId: null,
        action: CANCELLATION_ACTION,
        from: null,
        to: null,
      },
    });

    const file = buildAuditJournalCsv({
      entries,
      t: (key) => key,
      civilDate: TODAY,
    });

    expect(file.filename).toBe("kwame-journal-audit-2026-06-15.csv");
    expect(file.content.startsWith(CSV_BOM)).toBe(true);
    expect(file.content).toContain("csv.headers.date");
    expect(file.content).toContain(CANCELLATION_ACTION);

    // Une ligne par enregistrement filtré, plus la ligne d'en-têtes.
    const lines = file.content
      .slice(CSV_BOM.length)
      .split("\r\n")
      .filter((line) => line.length > 0);

    expect(lines).toHaveLength(entries.length + 1);

    // Le détail JSON contient des guillemets : il est **échappé**.
    expect(file.content).toContain('""marker""');
  });

  it("(g) n'ouvre aucune écriture sur le journal d'audit (SEC-01, D5)", () => {
    const directories = [
      "src/server/audit",
      "src/components/audit",
      "src/app/(admin)/admin/audit",
    ];

    const sources = directories.flatMap((directory) =>
      listFiles(resolve(process.cwd(), directory)).filter((file) =>
        /\.(ts|tsx)$/.test(file),
      ),
    );

    expect(sources.length).toBeGreaterThan(0);

    for (const file of sources) {
      const content = readFileSync(file, "utf8");

      // Ni mise à jour, ni suppression, ni insertion-écriture du journal.
      expect(content).not.toMatch(/auditLog\.(update|updateMany|delete|deleteMany|upsert|create)\b/);
      expect(content).not.toMatch(/prisma\.auditLog\.(update|updateMany|delete|deleteMany|upsert)\b/);
    }

    // La page d'audit ne déclare **aucune** Server Action d'écriture.
    const page = readFileSync(
      resolve(process.cwd(), "src/app/(admin)/admin/audit/page.tsx"),
      "utf8",
    );

    expect(page).not.toContain('"use server"');
    expect(page).not.toMatch(/\bcreate\b.*Action/);
  });
});
