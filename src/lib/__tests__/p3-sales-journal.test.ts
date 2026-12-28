import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { FCFA_THOUSANDS_SEPARATOR } from "@/lib/format";
import { buildSalesJournalCsv } from "@/server/sales/sales-journal-csv";
import {
  getSalesJournalEntry,
  listSalesJournal,
  listSalesJournalRows,
} from "@/server/sales/sales-journal";
import {
  buildSalesJournalHref,
  buildSalesJournalPrintHref,
  paginateSalesJournal,
  parseSalesJournalQuery,
  type SalesJournalFilters,
} from "@/server/sales/sales-journal-domain";

/**
 * Preuves du **journal des ventes** — `FCT-312`, `FCT-311`, `RG-029`,
 * `D4`, `D5`, `D6` (`FCT-312` — hors plan n° 11).
 *
 * ## Ce que le test prouve
 *
 * 1. le journal **filtre** et **pagine** correctement : la liste servie
 *    correspond **exactement** aux filtres demandés ;
 * 2. l'export produit un en-tête **stable** et **ordonné**, et un fichier
 *    conforme au vocabulaire du projet (`;`, BOM, CRLF, montants sans
 *    décimales) ;
 * 3. **aucune écriture** n'est produite : ni vente modifiée, ni trace
 *    d'audit créée, ni mouvement de stock écrit (`D5`).
 *
 * ## Les fixtures portent des identifiants **dédiés**
 *
 * Les ventes de la preuve sont créées sur une **caisse dédiée** : le filtre
 * « caisse » les isole donc des ventes des autres preuves, sans que le
 * résultat dépende de l'ordre d'exécution des fichiers de test.
 *
 * ## La base est **restituée**
 *
 * Toutes les lignes créées par la preuve (caisse, shift, client, produit,
 * ventes, lignes, mouvements) sont supprimées à la fin : le contrôle
 * `db:verify` doit rester vert après `npm test`.
 */

/** Préfixe des fixtures : il permet de nettoyer sans ambiguïté. */
const MARKER = "Preuve P3.12";

/** Date de vente de la première fixture (encaissée, espèces). */
const FIRST_SOLD_AT = new Date("2026-03-10T09:00:00.000Z");

/** Date de vente de la deuxième fixture (remboursée, MoMo). */
const SECOND_SOLD_AT = new Date("2026-03-11T09:00:00.000Z");

/** Date de création de la troisième fixture (ticket suspendu). */
const THIRD_CREATED_AT = new Date("2026-03-12T08:00:00.000Z");

/** Téléphone canonique du client de la preuve. */
const PROOF_PHONE = "690000912";

/** Code-barres canonique du produit de la preuve. */
const PROOF_BARCODE = "61340000912";

/**
 * Traducteur de test : il renvoie la **clé** demandée.
 *
 * L'en-tête du CSV est ainsi comparé **clé par clé** — la preuve porte sur
 * l'**ordre** et la **stabilité** des colonnes, pas sur leur libellé.
 *
 * @param key Clé de traduction.
 * @returns La clé, telle quelle.
 */
function keyTranslator(key: string): string {
  return key;
}

/** Filtres de la preuve : la caisse dédiée, et rien d'autre. */
function baseFilters(registerId: string): SalesJournalFilters {
  return {
    from: null,
    to: null,
    registerId,
    cashierId: null,
    paymentMethod: null,
    customerId: null,
    status: null,
  };
}

describe("journal des ventes — filtrage, pagination, export et lecture seule (FCT-312)", () => {
  let registerId = "";
  let cashierId = "";
  let customerId = "";
  let productId = "";
  let paidSaleId = "";
  let refundedSaleId = "";
  let suspendedSaleId = "";

  beforeAll(async () => {
    const cashierUser = await prisma.user.findFirst({
      where: { role: "CASHIER" },
      select: { id: true },
    });

    const category = await prisma.category.findFirst({
      select: { id: true },
    });

    if (cashierUser === null || category === null) {
      throw new Error("utilisateurs ou catégories du seed introuvables");
    }

    cashierId = cashierUser.id;

    const register = await prisma.register.create({
      data: { name: `${MARKER} — caisse journal`, isOpen: true },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId,
        startingCash: new Prisma.Decimal("10000.00"),
      },
      select: { id: true },
    });

    const customer = await prisma.customer.create({
      data: {
        name: `${MARKER} — client journal`,
        phone: PROOF_PHONE,
        creditLimit: new Prisma.Decimal("100000.00"),
      },
      select: { id: true },
    });

    customerId = customer.id;

    const product = await prisma.product.create({
      data: {
        name: `${MARKER} — produit journal`,
        barcode: PROOF_BARCODE,
        categoryId: category.id,
        costPrice: new Prisma.Decimal("4000.00"),
        sellPrice: new Prisma.Decimal("10000.00"),
        trackStock: false,
      },
      select: { id: true },
    });

    productId = product.id;

    const paidSale = await prisma.sale.create({
      data: {
        invoiceNo: "REC-P312-0001",
        registerId,
        shiftId: shift.id,
        cashierId,
        customerId,
        status: "PAID",
        soldAt: FIRST_SOLD_AT,
        subTotal: new Prisma.Decimal("10000.00"),
        totalAmount: new Prisma.Decimal("10000.00"),
        paymentMethod: "CASH",
        amountTendered: new Prisma.Decimal("10000.00"),
        changeGiven: new Prisma.Decimal("0.00"),
      },
      select: { id: true },
    });

    paidSaleId = paidSale.id;

    await prisma.saleItem.create({
      data: {
        saleId: paidSaleId,
        productId,
        quantity: 1,
        unitCost: new Prisma.Decimal("4000.00"),
        unitPrice: new Prisma.Decimal("10000.00"),
        totalPrice: new Prisma.Decimal("10000.00"),
      },
    });

    const refundedSale = await prisma.sale.create({
      data: {
        invoiceNo: "REC-P312-0002",
        registerId,
        shiftId: shift.id,
        cashierId,
        status: "REFUNDED",
        soldAt: SECOND_SOLD_AT,
        subTotal: new Prisma.Decimal("20000.00"),
        totalAmount: new Prisma.Decimal("20000.00"),
        paymentMethod: "MOMO",
        amountTendered: new Prisma.Decimal("20000.00"),
        changeGiven: new Prisma.Decimal("0.00"),
      },
      select: { id: true },
    });

    refundedSaleId = refundedSale.id;

    /*
     * Le remboursement restitue le stock par un mouvement dédié
     * (`SALE_CANCEL`, `CDC v2.16`) : la base exige qu'une vente
     * remboursée en porte au moins un.
     */
    await prisma.stockMovement.create({
      data: {
        productId,
        saleId: refundedSaleId,
        type: "SALE_CANCEL",
        quantity: 1,
        unitCost: new Prisma.Decimal("4000.00"),
        reason: MARKER,
        userId: cashierId,
      },
    });

    const suspendedSale = await prisma.sale.create({
      data: {
        invoiceNo: "SUSP-P312-0003",
        registerId,
        shiftId: shift.id,
        cashierId,
        status: "OPEN",
        createdAt: THIRD_CREATED_AT,
        subTotal: new Prisma.Decimal("5000.00"),
        totalAmount: new Prisma.Decimal("5000.00"),
        paymentMethod: null,
        amountTendered: new Prisma.Decimal("0.00"),
        changeGiven: new Prisma.Decimal("0.00"),
      },
      select: { id: true },
    });

    suspendedSaleId = suspendedSale.id;
  });

  afterAll(async () => {
    await prisma.stockMovement.deleteMany({
      where: { saleId: { in: [paidSaleId, refundedSaleId, suspendedSaleId] } },
    });
    await prisma.sale.deleteMany({
      where: { id: { in: [paidSaleId, refundedSaleId, suspendedSaleId] } },
    });
    await prisma.product.deleteMany({ where: { id: productId } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await prisma.shift.deleteMany({ where: { registerId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
  });

  it("liste les ventes de la caisse, du plus récent au plus ancien", async () => {
    const page = await listSalesJournal({
      filters: baseFilters(registerId),
      page: 1,
    });

    expect(page.total).toBe(3);
    expect(page.items.map((row) => row.id)).toEqual([
      refundedSaleId,
      paidSaleId,
      suspendedSaleId,
    ]);
    expect(page.pageCount).toBe(1);
  });

  it("filtre par statut, par mode de paiement et par client", async () => {
    const paid = await listSalesJournal({
      filters: { ...baseFilters(registerId), status: "PAID" },
      page: 1,
    });

    expect(paid.items.map((row) => row.id)).toEqual([paidSaleId]);

    const mobile = await listSalesJournal({
      filters: { ...baseFilters(registerId), paymentMethod: "MOMO" },
      page: 1,
    });

    expect(mobile.items.map((row) => row.id)).toEqual([refundedSaleId]);

    const byCustomer = await listSalesJournal({
      filters: { ...baseFilters(registerId), customerId },
      page: 1,
    });

    expect(byCustomer.items.map((row) => row.id)).toEqual([paidSaleId]);

    const suspended = await listSalesJournal({
      filters: { ...baseFilters(registerId), status: "OPEN" },
      page: 1,
    });

    expect(suspended.items.map((row) => row.id)).toEqual([suspendedSaleId]);
  });

  it("filtre par période — le ticket suspendu est daté par sa création", async () => {
    const day = await listSalesJournal({
      filters: { ...baseFilters(registerId), from: "2026-03-10", to: "2026-03-10" },
      page: 1,
    });

    expect(day.items.map((row) => row.id)).toEqual([paidSaleId]);

    const suspendedDay = await listSalesJournal({
      filters: { ...baseFilters(registerId), from: "2026-03-12", to: "2026-03-12" },
      page: 1,
    });

    expect(suspendedDay.items.map((row) => row.id)).toEqual([suspendedSaleId]);
  });

  it("pagine le journal filtré", async () => {
    const first = await listSalesJournal({
      filters: baseFilters(registerId),
      page: 1,
      pageSize: 2,
    });

    expect(first.page).toBe(1);
    expect(first.pageCount).toBe(2);
    expect(first.items).toHaveLength(2);

    const second = await listSalesJournal({
      filters: baseFilters(registerId),
      page: 2,
      pageSize: 2,
    });

    expect(second.page).toBe(2);
    expect(second.items).toHaveLength(1);
    expect(second.items[0]?.id).toBe(suspendedSaleId);

    /* Une page hors bornes renvoie la **dernière** page, jamais une page vide. */
    const beyond = await listSalesJournal({
      filters: baseFilters(registerId),
      page: 99,
      pageSize: 2,
    });

    expect(beyond.page).toBe(2);
    expect(beyond.items).toHaveLength(1);
  });

  it("borne les bornes de page à la taille du journal", () => {
    const bounds = paginateSalesJournal(3, 99, 2);

    expect(bounds.page).toBe(2);
    expect(bounds.pageCount).toBe(2);
    expect(bounds.offset).toBe(2);
    expect(bounds.limit).toBe(2);
  });

  it("lit l'état de consultation dans l'URL et le réécrit à l'identique", () => {
    const state = parseSalesJournalQuery({
      from: "2026-03-01",
      to: "2026-03-31",
      register: "caisse-1",
      cashier: "caissier-1",
      payment: "MOMO",
      customer: "client-1",
      status: "REFUNDED",
      page: "3",
    });

    expect(state).toEqual({
      from: "2026-03-01",
      to: "2026-03-31",
      registerId: "caisse-1",
      cashierId: "caissier-1",
      paymentMethod: "MOMO",
      customerId: "client-1",
      status: "REFUNDED",
      page: 3,
    });

    expect(buildSalesJournalHref(state)).toBe(
      "/reports/sales?from=2026-03-01&to=2026-03-31&register=caisse-1&cashier=caissier-1&payment=MOMO&customer=client-1&status=REFUNDED&page=3",
    );

    /* La vue d'impression porte les mêmes filtres, sans la pagination. */
    expect(buildSalesJournalPrintHref(state)).toBe(
      "/reports/sales/print?from=2026-03-01&to=2026-03-31&register=caisse-1&cashier=caissier-1&payment=MOMO&customer=client-1&status=REFUNDED",
    );
  });

  it("rejette les valeurs d'énumération inconnues et les bornes inversées", () => {
    const state = parseSalesJournalQuery({
      from: "2026-03-31",
      to: "2026-03-01",
      payment: "CARTE BLEUE",
      status: "INCONNU",
      page: "0",
    });

    expect(state.from).toBe("2026-03-01");
    expect(state.to).toBe("2026-03-31");
    expect(state.paymentMethod).toBeNull();
    expect(state.status).toBeNull();
    expect(state.page).toBe(1);
  });

  it("produit un export CSV à en-tête stable et ordonné", async () => {
    const rows = await listSalesJournalRows({
      filters: baseFilters(registerId),
    });

    const file = buildSalesJournalCsv({
      rows,
      t: keyTranslator,
      civilDate: "2026-12-28",
    });

    expect(file.filename).toBe("kwame-journal-ventes-2026-12-28.csv");

    /* BOM UTF-8, puis fins de ligne CRLF (vocabulaire du projet — `D4`). */
    expect(file.content.startsWith("\uFEFF")).toBe(true);
    expect(file.content).toContain("\r\n");

    const lines = file.content.slice(1).split("\r\n");

    expect(lines[0]).toBe(
      "csv.headers.invoiceNo;csv.headers.occurredAt;csv.headers.register;csv.headers.cashier;csv.headers.customer;csv.headers.total;csv.headers.currency;csv.headers.payment;csv.headers.status",
    );

    /* Les lignes suivent l'ordre des ventes lues. */
    expect(lines[1]?.startsWith("REC-P312-0002;")).toBe(true);
    expect(lines[2]?.startsWith("REC-P312-0001;")).toBe(true);
    expect(lines[3]?.startsWith("SUSP-P312-0003;")).toBe(true);

    /* Le montant est sans décimales et la devise occupe sa colonne (`D4`). */
    expect(lines[1]).toContain(`;20${FCFA_THOUSANDS_SEPARATOR}000;FCFA;`);
    expect(lines[2]).toContain(`;10${FCFA_THOUSANDS_SEPARATOR}000;FCFA;`);

    /* L'export est **stable** : deux productions sont identiques. */
    const again = buildSalesJournalCsv({
      rows,
      t: keyTranslator,
      civilDate: "2026-12-28",
    });

    expect(again.content).toBe(file.content);
  });

  it("n'écrit rien : ni vente modifiée, ni trace d'audit, ni mouvement de stock", async () => {
    const auditBefore = await prisma.auditLog.count();
    const movementsBefore = await prisma.stockMovement.count({
      where: { saleId: { in: [paidSaleId, refundedSaleId, suspendedSaleId] } },
    });
    const saleBefore = await prisma.sale.findUniqueOrThrow({
      where: { id: paidSaleId },
      select: { status: true, totalAmount: true, paymentMethod: true },
    });

    await listSalesJournal({ filters: baseFilters(registerId), page: 1 });
    await listSalesJournalRows({ filters: baseFilters(registerId) });
    await getSalesJournalEntry(paidSaleId);
    await getSalesJournalEntry("vente-inexistante");

    const auditAfter = await prisma.auditLog.count();
    const movementsAfter = await prisma.stockMovement.count({
      where: { saleId: { in: [paidSaleId, refundedSaleId, suspendedSaleId] } },
    });
    const saleAfter = await prisma.sale.findUniqueOrThrow({
      where: { id: paidSaleId },
      select: { status: true, totalAmount: true, paymentMethod: true },
    });

    expect(auditAfter).toBe(auditBefore);
    expect(movementsAfter).toBe(movementsBefore);
    expect(saleAfter.status).toBe(saleBefore.status);
    expect(saleAfter.totalAmount.toFixed(2)).toBe(saleBefore.totalAmount.toFixed(2));
    expect(saleAfter.paymentMethod).toBe(saleBefore.paymentMethod);
  });

  it("lit la fiche d'une vente : lignes, encaissements et totaux", async () => {
    const detail = await getSalesJournalEntry(paidSaleId);

    expect(detail).not.toBeNull();
    expect(detail?.invoiceNo).toBe("REC-P312-0001");
    expect(detail?.items).toHaveLength(1);
    expect(detail?.items[0]?.unitPrice).toBe("10000.00");
    expect(detail?.totalAmount).toBe("10000.00");
    expect(detail?.customerName).toContain(MARKER);

    const missing = await getSalesJournalEntry("vente-inexistante");

    expect(missing).toBeNull();
  });
});
