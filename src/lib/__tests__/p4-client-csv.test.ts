import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  CUSTOMER_CSV_COLUMNS,
  CUSTOMER_DEBT_CSV_COLUMNS,
} from "@/server/customers/customer-csv";
import {
  analyseCustomerCsv,
  applyCustomerCsv,
  buildCustomerImportAuditDetails,
  CUSTOMER_CSV_IMPORT_AUDIT_ACTION,
  loadCustomerReferences,
} from "@/server/customers/customer-csv-import";
import {
  buildCustomerCsv,
  buildCustomerDebtCsv,
  toCustomerCsvFields,
  toCustomerDebtCsvFields,
  type CustomerCsvRow,
  type CustomerDebtCsvRow,
} from "@/server/customers/customer-csv-export";
import { EXPENSE_CSV_COLUMNS } from "@/server/expenses/expense-csv";
import {
  analyseExpenseCsv,
  applyExpenseCsv,
  buildExpenseImportAuditDetails,
  EXPENSE_CSV_IMPORT_AUDIT_ACTION,
  loadExpenseReferences,
} from "@/server/expenses/expense-csv-import";
import {
  buildExpenseCsv,
  toExpenseCsvFields,
  type ExpenseCsvRow,
} from "@/server/expenses/expense-csv-export";

/**
 * Preuve des **exports / imports CSV** du carnet clients, des dettes clients
 * et du registre des dépenses — `FCT-707`, `FCT-806`, `FCT-701`, `FCT-801`,
 * `FCT-703`, `RG-001`, `RG-014`, `SEC-01`.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | L'**export** du carnet clients, du carnet de dettes et du registre des dépenses produit un document CSV dont l'**en-tête est stable** et **ordonné** |
 * | (b) | L'**analyse** d'un CSV **valide** n'**écrit rien** en base (dry-run) et rend un rapport **ligne par ligne** |
 * | (c) | L'**analyse** d'un CSV **invalide** refuse **la ligne** et rend le **motif** du refus |
 * | (d) | L'**application** écrit les lignes valides **et rien d'autre** (upsert par téléphone pour les clients) |
 * | (e) | L'import client **ne crée aucune dette** et **ne modifie aucun encours** |
 * | (f) | L'import de dépense **n'écrit aucun mouvement de stock** et **n'annule jamais** une dépense (aucune contre-passation) |
 * | (g) | L'import écrit **une** trace `AuditLog`, **dans la transaction** de l'écriture (`SEC-01`) |
 *
 * ## Méthode
 *
 * Les preuves s'appuient sur l'**exécution** des fonctions de domaine
 * (`buildCustomerCsv`, `analyseCustomerCsv`, `applyCustomerCsv`,
 * `buildExpenseCsv`, `analyseExpenseCsv`, `applyExpenseCsv`) et sur des
 * **comptages** lus en base : le dry-run est vérifié par le nombre de clients
 * et de dépenses avant et après, l'absence de dette et de contre-passation
 * par le nombre de dettes et d'écritures d'annulation, et la trace d'audit
 * par le nombre d'entrées portant l'action de l'import.
 *
 * ## Fixtures et nettoyage
 *
 * Les clients et les dépenses de recette sont créés pour l'occasion (jamais
 * sur les données du seed) et supprimés en fin de fichier, traces d'audit
 * comprises. La base reste donc conforme au §14 du CDC — contrôle vérifié
 * par `npm run db:verify`.
 */

/** Préfixe des téléphones des clients de recette. */
const FIXTURE_PHONE_PREFIX = "6990000";

/** Téléphone du client de recette **déjà** dans le carnet. */
const EXISTING_PHONE = `${FIXTURE_PHONE_PREFIX}01`;

/** Téléphone du client de recette **créé** par l'import. */
const CREATED_PHONE = `${FIXTURE_PHONE_PREFIX}02`;

/** Téléphone du client de recette **refusé** par l'import. */
const REJECTED_PHONE = `${FIXTURE_PHONE_PREFIX}03`;

/** Préfixe du titre des dépenses de recette. */
const FIXTURE_EXPENSE_TITLE = "Dépense de recette P4";

/** Nom du fichier de recette (présent dans la trace d'audit). */
const FIXTURE_FILE_NAME = "recette-p4-client.csv";

/** Date de référence des preuves (fixée : les preuves ne dépendent pas d'« aujourd'hui »). */
const TODAY = "2026-12-28";

/** Auteur de recette (identifiant d'un compte réel). */
let actorId = "";

/** Nom de l'auteur de recette. */
let actorName = "";

/**
 * Construit un document CSV à partir des colonnes canoniques.
 *
 * @param columns Colonnes canoniques.
 * @param rows Lignes de données (dans l'ordre des colonnes canoniques).
 * @returns Le contenu du fichier.
 */
function buildCsv(
  columns: readonly { readonly header: string }[],
  rows: readonly (readonly string[])[],
): string {
  const header = columns.map((column) => column.header).join(";");

  return [header, ...rows.map((row) => row.join(";"))].join("\r\n") + "\r\n";
}

describe("carnet clients — export CSV (FCT-707, RG-014)", () => {
  it("produit un en-tête stable et un contenu qui suit l'ordre des colonnes", () => {
    const row: CustomerCsvRow = {
      name: "Awa Njoya",
      phone: "678123456",
      address: "Bali",
      preferredLang: "FR",
      creditLimit: "50000.00",
      loyaltyPoints: 12,
      outstanding: "12500.00",
      debtCount: 2,
      debtLevel: "overdue",
      createdAt: "2026-12-01",
    };

    const file = buildCustomerCsv([row], TODAY);
    const lines = file.content.split("\r\n");

    expect(file.filename).toBe("kwame-carnet-clients-2026-12-28.csv");

    /* Le BOM UTF-8, le séparateur point-virgule et les fins de ligne CRLF. */
    expect(file.content.startsWith("\uFEFF")).toBe(true);
    expect(lines[0]).toBe(
      "\uFEFFnom;telephone;quartier;langue;plafond-credit;points-fidelite;encours;nombre-dettes;statut-dette;cree-le",
    );

    /* Le contenu suit l'ordre documenté des colonnes. */
    expect(lines[1]).toBe(
      "Awa Njoya;678123456;Bali;FR;50\u00A0000;12;12\u00A0500;2;overdue;2026-12-01",
    );

    /* Le montant est formaté, jamais un Float brut. */
    expect(toCustomerCsvFields(row)[4]).toBe("50\u00A0000");
  });

  it("produit un en-tête stable et ordonné pour le carnet de dettes", () => {
    const row: CustomerDebtCsvRow = {
      customerName: "Awa Njoya",
      customerPhone: "678123456",
      dueDate: "2026-12-15",
      totalAmount: "20000.00",
      paidAmount: "7500.00",
      remainingAmount: "12500.00",
      daysLate: 13,
      level: "overdue",
      outstanding: "12500.00",
      creditLimit: "50000.00",
    };

    const file = buildCustomerDebtCsv([row], TODAY);
    const lines = file.content.split("\r\n");

    expect(file.filename).toBe("kwame-dettes-clients-2026-12-28.csv");
    expect(lines[0]).toBe(
      "\uFEFFclient;telephone;echeance;montant-total;montant-regle;reste-du;jours-retard;statut;encours-client;plafond-credit",
    );

    /* L'ordre des colonnes canoniques est celui du fichier produit. */
    expect(CUSTOMER_DEBT_CSV_COLUMNS.map((column) => column.header)).toEqual(
      lines[0]?.replace("\uFEFF", "").split(";"),
    );

    expect(lines[1]).toBe(
      "Awa Njoya;678123456;2026-12-15;20\u00A0000;7\u00A0500;12\u00A0500;13;overdue;12\u00A0500;50\u00A0000",
    );
    expect(toCustomerDebtCsvFields(row)[3]).toBe("20\u00A0000");
  });

  it("échappe les valeurs qui contiennent le séparateur ou un guillemet", () => {
    const row: CustomerCsvRow = {
      name: 'Awa "Njoya"; JR',
      phone: "678123456",
      address: null,
      preferredLang: "FR",
      creditLimit: "0.00",
      loyaltyPoints: 0,
      outstanding: "0.00",
      debtCount: 0,
      debtLevel: null,
      createdAt: "2026-12-01",
    };

    const file = buildCustomerCsv([row], TODAY);
    const lines = file.content.split("\r\n");

    expect(lines[1]).toBe(
      '"Awa ""Njoya""; JR";678123456;;FR;0;0;0;0;;2026-12-01',
    );
  });
});

describe("carnet clients — import CSV (FCT-707, FCT-701, RG-001, SEC-01)", () => {
  beforeAll(async () => {
    const user = await prisma.user.findFirst({
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    });

    actorId = user?.id ?? "";
    actorName = user?.name ?? "";

    await prisma.customer.create({
      data: {
        name: "Client de recette",
        phone: EXISTING_PHONE,
        preferredLang: "FR",
        creditLimit: "10000.00",
      },
    });
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { action: CUSTOMER_CSV_IMPORT_AUDIT_ACTION },
    });

    await prisma.customer.deleteMany({
      where: { phone: { startsWith: FIXTURE_PHONE_PREFIX } },
    });
  });

  /**
   * Construit une ligne CSV de client, dans l'ordre des colonnes
   * canoniques.
   *
   * @param overrides Valeurs à remplacer, par clé de colonne.
   * @returns La ligne.
   */
  function buildRow(
    overrides: Partial<Record<(typeof CUSTOMER_CSV_COLUMNS)[number]["key"], string>> = {},
  ): readonly string[] {
    const values: Record<string, string> = {
      name: "",
      phone: "",
      address: "",
      preferredLang: "",
      creditLimit: "",
      loyaltyPoints: "0",
      outstanding: "0.00",
      debtCount: "0",
      debtLevel: "",
      createdAt: "2026-12-01",
    };

    for (const [key, value] of Object.entries(overrides)) {
      values[key] = value;
    }

    return CUSTOMER_CSV_COLUMNS.map((column) => values[column.key] ?? "");
  }

  it("n'écrit rien en base et rend un rapport ligne par ligne", async () => {
    const csv = buildCsv(CUSTOMER_CSV_COLUMNS, [
      buildRow({ name: "Client créé", phone: CREATED_PHONE }),
      buildRow({ name: "Client mis à jour", phone: EXISTING_PHONE }),
    ]);

    const before = await prisma.customer.count();
    const references = await loadCustomerReferences(prisma);
    const analysis = analyseCustomerCsv(csv, references);
    const after = await prisma.customer.count();

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    /* Le dry-run n'écrit rien : le nombre de clients est inchangé. */
    expect(after).toBe(before);
    expect(analysis.report.summary).toEqual({
      total: 2,
      created: 1,
      updated: 1,
      rejected: 0,
      ignoredColumns: ["points-fidelite", "encours", "nombre-dettes", "statut-dette", "cree-le"],
    });

    /* Le rapport est ligne par ligne, et l'état de chaque ligne est nommé. */
    expect(analysis.report.lines).toHaveLength(2);
    expect(analysis.report.lines[0]).toEqual({
      line: 2,
      name: "Client créé",
      phone: CREATED_PHONE,
      status: "created",
      reason: null,
    });
    expect(analysis.report.lines[1]?.status).toBe("updated");
  });

  it("refuse la ligne invalide et rend le motif du refus", async () => {
    const csv = buildCsv(CUSTOMER_CSV_COLUMNS, [
      buildRow({ name: "Client au téléphone invalide", phone: "123" }),
      buildRow({ name: "", phone: REJECTED_PHONE }),
    ]);

    const references = await loadCustomerReferences(prisma);
    const analysis = analyseCustomerCsv(csv, references);

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    expect(analysis.report.summary.rejected).toBe(2);
    expect(analysis.report.lines[0]?.status).toBe("rejected");
    expect(analysis.report.lines[0]?.reason).toBe("invalid-phone");
    expect(analysis.report.lines[1]?.reason).toBe("invalid-name");
  });

  it("applique les lignes valides et rien d'autre (upsert par téléphone)", async () => {
    const csv = buildCsv(CUSTOMER_CSV_COLUMNS, [
      buildRow({
        name: "Client créé",
        phone: CREATED_PHONE,
        address: "Bamboutos",
        preferredLang: "EN",
        creditLimit: "25000",
      }),
      buildRow({ name: "Client mis à jour", phone: EXISTING_PHONE }),
      buildRow({ name: "Client refusé", phone: "123" }),
    ]);

    const before = await prisma.customer.count();
    const result = await applyCustomerCsv(
      { id: actorId, name: actorName, capabilities: [] },
      csv,
      FIXTURE_FILE_NAME,
    );
    const after = await prisma.customer.count();

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /* Une seule création : la ligne refusée n'est pas écrite. */
    expect(after).toBe(before + 1);

    const created = await prisma.customer.findUnique({
      where: { phone: CREATED_PHONE },
      select: {
        name: true,
        address: true,
        preferredLang: true,
        creditLimit: true,
        loyaltyPoints: true,
      },
    });

    expect(created?.name).toBe("Client créé");
    expect(created?.address).toBe("Bamboutos");
    expect(created?.preferredLang).toBe("EN");
    expect(created?.creditLimit.toString()).toBe("25000");

    /* Les points de fidélité ne sont jamais importés : ils se gagnent par
     * les ventes (`D2` de `P4.1`). */
    expect(created?.loyaltyPoints).toBe(0);

    const updated = await prisma.customer.findUnique({
      where: { phone: EXISTING_PHONE },
      select: { name: true, creditLimit: true },
    });

    expect(updated?.name).toBe("Client mis à jour");

    /* Le rapport final conserve les lignes refusées. */
    expect(result.report.summary.created).toBe(1);
    expect(result.report.summary.updated).toBe(1);
    expect(result.report.summary.rejected).toBe(1);
    expect(result.report.lines[2]?.reason).toBe("invalid-phone");
  });

  it("ne crée aucune dette et ne modifie aucun encours", async () => {
    const csv = buildCsv(CUSTOMER_CSV_COLUMNS, [
      buildRow({ name: "Client sans dette", phone: `${FIXTURE_PHONE_PREFIX}04` }),
    ]);

    const debtsBefore = await prisma.debt.count();
    const result = await applyCustomerCsv(
      { id: actorId, name: actorName, capabilities: [] },
      csv,
      FIXTURE_FILE_NAME,
    );
    const debtsAfter = await prisma.debt.count();

    expect(result.ok).toBe(true);
    expect(debtsAfter).toBe(debtsBefore);
  });

  it("écrit une seule trace d'audit, dans la transaction de l'import", async () => {
    const csv = buildCsv(CUSTOMER_CSV_COLUMNS, [
      buildRow({ name: "Client tracé", phone: `${FIXTURE_PHONE_PREFIX}05` }),
    ]);

    const before = await prisma.auditLog.count({
      where: { action: CUSTOMER_CSV_IMPORT_AUDIT_ACTION },
    });

    const result = await applyCustomerCsv(
      { id: actorId, name: actorName, capabilities: [] },
      csv,
      FIXTURE_FILE_NAME,
    );

    const after = await prisma.auditLog.count({
      where: { action: CUSTOMER_CSV_IMPORT_AUDIT_ACTION },
    });

    expect(result.ok).toBe(true);
    expect(after).toBe(before + 1);

    const entry = await prisma.auditLog.findFirst({
      where: { action: CUSTOMER_CSV_IMPORT_AUDIT_ACTION },
      orderBy: { createdAt: "desc" },
      select: { userId: true, details: true },
    });

    expect(entry?.userId).toBe(actorId);

    const details = JSON.parse(entry?.details ?? "{}") as Record<string, unknown>;

    /* Le détail est celui de la **liste blanche** du module. */
    expect(entry?.details).toBe(
      buildCustomerImportAuditDetails(
        FIXTURE_FILE_NAME,
        { id: actorId, name: actorName, capabilities: [] },
        {
          summary: {
            total: 1,
            created: 1,
            updated: 0,
            rejected: 0,
            ignoredColumns: [
              "points-fidelite",
              "encours",
              "nombre-dettes",
              "statut-dette",
              "cree-le",
            ],
          },
          lines: [],
        },
      ),
    );

    expect(details["fileName"]).toBe(FIXTURE_FILE_NAME);
    expect(details["lineCount"]).toBe(1);
    expect(details["createdCount"]).toBe(1);
    expect(details["authorName"]).toBe(actorName);
  });

  it("réimporte son propre export sans créer de doublon", async () => {
    const references = await loadCustomerReferences(prisma);
    const created = references.find(
      (reference) => reference.phone === CREATED_PHONE,
    );

    expect(created).toBeDefined();

    if (created === undefined) {
      return;
    }

    const file = buildCustomerCsv(
      [
        {
          name: created.name,
          phone: created.phone,
          address: created.address,
          preferredLang: created.preferredLang,
          creditLimit: created.creditLimit,
          loyaltyPoints: 0,
          outstanding: "0.00",
          debtCount: 0,
          debtLevel: null,
          createdAt: "2026-12-01",
        },
      ],
      TODAY,
    );

    const result = await applyCustomerCsv(
      { id: actorId, name: actorName, capabilities: [] },
      file.content,
      "aller-retour.csv",
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /* L'export est réimportable : une mise à jour, aucune création. */
    expect(result.report.summary.created).toBe(0);
    expect(result.report.summary.updated).toBe(1);
    expect(result.report.summary.rejected).toBe(0);
  });
});

describe("registre des dépenses — export CSV (FCT-806, RG-014)", () => {
  it("produit un en-tête stable et un contenu qui suit l'ordre des colonnes", () => {
    const row: ExpenseCsvRow = {
      date: "2026-12-05",
      title: "Loyer de décembre",
      category: "Loyer",
      amount: "50000.00",
      description: "Loyer mensuel",
      counterpassed: false,
    };

    const file = buildExpenseCsv([row], TODAY);
    const lines = file.content.split("\r\n");

    expect(file.filename).toBe("kwame-registre-depenses-2026-12-28.csv");
    expect(lines[0]).toBe(
      "\uFEFFdate;titre;categorie;montant;description;contre-passee",
    );
    expect(lines[1]).toBe(
      "2026-12-05;Loyer de décembre;Loyer;50\u00A0000;Loyer mensuel;0",
    );
    expect(toExpenseCsvFields(row)[3]).toBe("50\u00A0000");
  });
});

describe("registre des dépenses — import CSV (FCT-806, FCT-801, SEC-01)", () => {
  beforeAll(async () => {
    const user = await prisma.user.findFirst({
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    });

    actorId = user?.id ?? "";
    actorName = user?.name ?? "";
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { action: EXPENSE_CSV_IMPORT_AUDIT_ACTION },
    });

    await prisma.expense.deleteMany({
      where: { title: { startsWith: FIXTURE_EXPENSE_TITLE } },
    });
  });

  /**
   * Construit une ligne CSV de dépense, dans l'ordre des colonnes
   * canoniques.
   *
   * @param overrides Valeurs à remplacer, par clé de colonne.
   * @returns La ligne.
   */
  function buildRow(
    overrides: Partial<Record<(typeof EXPENSE_CSV_COLUMNS)[number]["key"], string>> = {},
  ): readonly string[] {
    const values: Record<string, string> = {
      date: TODAY,
      title: `${FIXTURE_EXPENSE_TITLE} 1`,
      category: "Divers",
      amount: "1000",
      description: "",
      counterpassed: "0",
    };

    for (const [key, value] of Object.entries(overrides)) {
      values[key] = value;
    }

    return EXPENSE_CSV_COLUMNS.map((column) => values[column.key] ?? "");
  }

  it("n'écrit rien en base et rend un rapport ligne par ligne", async () => {
    const csv = buildCsv(EXPENSE_CSV_COLUMNS, [
      buildRow({ title: `${FIXTURE_EXPENSE_TITLE} 1` }),
      buildRow({
        title: `${FIXTURE_EXPENSE_TITLE} 2`,
        amount: "2500",
        counterpassed: "1",
      }),
    ]);

    const before = await prisma.expense.count();
    const references = await loadExpenseReferences(prisma);
    const analysis = analyseExpenseCsv(csv, references, TODAY);
    const after = await prisma.expense.count();

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    /* Le dry-run n'écrit rien : le nombre de dépenses est inchangé. */
    expect(after).toBe(before);
    expect(analysis.report.summary.total).toBe(2);
    expect(analysis.report.summary.created).toBe(2);
    expect(analysis.report.summary.rejected).toBe(0);

    /* La colonne « contre-passee » est nommée comme ignorée. */
    expect(analysis.report.summary.ignoredColumns).toEqual(["contre-passee"]);

    /* Le rapport est ligne par ligne. */
    expect(analysis.report.lines).toHaveLength(2);
    expect(analysis.report.lines[0]).toEqual({
      line: 2,
      title: `${FIXTURE_EXPENSE_TITLE} 1`,
      status: "created",
      reason: null,
    });
  });

  it("refuse la ligne invalide et rend le motif du refus", async () => {
    const csv = buildCsv(EXPENSE_CSV_COLUMNS, [
      buildRow({
        title: `${FIXTURE_EXPENSE_TITLE} catégorie inconnue`,
        category: "Catégorie qui n'existe pas",
      }),
      buildRow({
        title: `${FIXTURE_EXPENSE_TITLE} montant nul`,
        amount: "0",
      }),
    ]);

    const references = await loadExpenseReferences(prisma);
    const analysis = analyseExpenseCsv(csv, references, TODAY);

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    expect(analysis.report.summary.rejected).toBe(2);
    expect(analysis.report.lines[0]?.reason).toBe("invalid-category");
    expect(analysis.report.lines[1]?.reason).toBe("invalid-amount");
  });

  it("enregistre la dépense, n'écrit aucun mouvement de stock et n'annule rien", async () => {
    const csv = buildCsv(EXPENSE_CSV_COLUMNS, [
      buildRow({ title: `${FIXTURE_EXPENSE_TITLE} movements` }),
    ]);

    const movementsBefore = await prisma.stockMovement.count();
    const counterpassBefore = await prisma.expenseCounterpass.count();
    const expensesBefore = await prisma.expense.count();

    const result = await applyExpenseCsv(
      { id: actorId, name: actorName, capabilities: [] },
      csv,
      FIXTURE_FILE_NAME,
      TODAY,
    );

    const movementsAfter = await prisma.stockMovement.count();
    const counterpassAfter = await prisma.expenseCounterpass.count();

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /* La dépense est enregistrée… */
    expect(await prisma.expense.count()).toBe(expensesBefore + 1);

    /* … sans mouvement de stock… */
    expect(movementsAfter).toBe(movementsBefore);

    /* … et sans aucune contre-passation : la contre-passation reste le seul
     * chemin de correction (`FCT-801`). */
    expect(counterpassAfter).toBe(counterpassBefore);
  });

  it("refuse une dépense identique déjà enregistrée (réimport sans doublon)", async () => {
    const csv = buildCsv(EXPENSE_CSV_COLUMNS, [
      buildRow({ title: `${FIXTURE_EXPENSE_TITLE} movements` }),
    ]);

    const references = await loadExpenseReferences(prisma);
    const analysis = analyseExpenseCsv(csv, references, TODAY);

    expect(analysis.ok).toBe(true);

    if (!analysis.ok) {
      return;
    }

    expect(analysis.report.summary.created).toBe(0);
    expect(analysis.report.summary.rejected).toBe(1);
    expect(analysis.report.lines[0]?.reason).toBe("duplicate-expense");
  });

  it("écrit une seule trace d'audit, dans la transaction de l'import", async () => {
    const csv = buildCsv(EXPENSE_CSV_COLUMNS, [
      buildRow({ title: `${FIXTURE_EXPENSE_TITLE} tracée` }),
    ]);

    const before = await prisma.auditLog.count({
      where: { action: EXPENSE_CSV_IMPORT_AUDIT_ACTION },
    });

    const result = await applyExpenseCsv(
      { id: actorId, name: actorName, capabilities: [] },
      csv,
      FIXTURE_FILE_NAME,
      TODAY,
    );

    const after = await prisma.auditLog.count({
      where: { action: EXPENSE_CSV_IMPORT_AUDIT_ACTION },
    });

    expect(result.ok).toBe(true);
    expect(after).toBe(before + 1);

    const entry = await prisma.auditLog.findFirst({
      where: { action: EXPENSE_CSV_IMPORT_AUDIT_ACTION },
      orderBy: { createdAt: "desc" },
      select: { userId: true, details: true },
    });

    expect(entry?.userId).toBe(actorId);

    const details = JSON.parse(entry?.details ?? "{}") as Record<string, unknown>;

    expect(entry?.details).toBe(
      buildExpenseImportAuditDetails(
        FIXTURE_FILE_NAME,
        { id: actorId, name: actorName, capabilities: [] },
        {
          summary: {
            total: 1,
            created: 1,
            rejected: 0,
            ignoredColumns: ["contre-passee"],
          },
          lines: [],
        },
      ),
    );

    expect(details["fileName"]).toBe(FIXTURE_FILE_NAME);
    expect(details["lineCount"]).toBe(1);
    expect(details["createdCount"]).toBe(1);
    expect(details["authorName"]).toBe(actorName);
  });
});
