import { describe, expect, it } from "vitest";

import { CSV_BOM } from "@/lib/audit-csv";
import {
  PURCHASE_ORDER_CSV_HEADERS,
  SUPPLIER_DEBT_CSV_HEADERS,
  buildPurchaseOrderCsv,
  buildSupplierDebtCsv,
  toPurchaseOrderCsvRows,
  toSupplierDebtCsvRows,
} from "@/server/purchase/purchase-reports";
import {
  CATEGORY_CSV_COLUMNS,
  buildCategoryCsvDocument,
  toCategoryCsvFields,
} from "@/server/stock/category-csv";
import {
  SUPPLIER_CSV_COLUMNS,
  buildSupplierCsvDocument,
  toSupplierCsvFields,
} from "@/server/purchase/supplier-csv";
import {
  EXPIRY_ALERT_CSV_HEADERS,
  STOCK_BATCH_CSV_HEADERS,
  STOCK_MOVEMENT_CSV_HEADERS,
  buildExpiryAlertCsv,
  buildStockBatchCsv,
  buildStockMovementCsv,
  toExpiryAlertCsvFields,
  toStockBatchCsvFields,
  toStockMovementCsvFields,
  type StockBatchHistoryRow,
  type StockMovementHistoryRow,
} from "@/server/stock/stock-history";

/**
 * Preuve des **exports CSV** du stock, des achats et du référentiel —
 * `FCT-510`, `FCT-511`, `FCT-604`, `RG-014`, `RG-029`, décision `D4`.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | Chaque export produit un document CSV dont l'**en-tête est stable** et **ordonné** |
 * | (b) | Le contenu suit l'**ordre documenté** des colonnes |
 * | (c) | Les montants sont **formatés** (jamais un `Float` brut) et la devise occupe une **colonne séparée** |
 * | (d) | Les valeurs sont **échappées** (RFC 4180) : un `;` ou un guillemet ne falsifie pas la ligne |
 * | (e) | Le nom de fichier est **daté et slugifié** (`buildCsvFileName`) |
 *
 * ## Méthode
 *
 * Les preuves s'appuient sur l'**exécution** des fonctions de domaine pures
 * (constructeurs de documents CSV) : aucune base n'est requise, et le
 * résultat est **rejouable**.
 */

/** Mouvement de recette — ligne de catalogue exportable. */
const MOVEMENT_ROW: StockMovementHistoryRow = {
  id: "movement-recette",
  createdAt: "2026-12-28T09:30:00.000Z",
  productName: "Riz Dinor 5kg",
  barcode: "6134001234501",
  unit: "sac",
  type: "PURCHASE_IN",
  quantity: 12,
  unitCost: "3200.00",
  amount: "38400.00",
  reason: "BATCH_RECEIPT",
  authorName: "Gestionnaire",
  saleReference: null,
};

/** Lot de recette — ligne de lot exportable. */
const BATCH_ROW: StockBatchHistoryRow = {
  productName: "Lait Nido",
  unit: "carton",
  batchNumber: "LOT-NIDO-001",
  quantity: 12,
  expirationDate: "2027-01-27T00:00:00.000Z",
  daysRemaining: 30,
  status: "EXPIRING",
  discountRate: 10,
  suggestedPrice: "15300.00",
  sellPrice: "17000.00",
  costPrice: "14000.00",
};

describe("historique de stock — export CSV (FCT-510)", () => {
  it("produit un en-tête stable et un contenu qui suit l'ordre des colonnes", () => {
    const file = buildStockMovementCsv([MOVEMENT_ROW], "2026-12-28");
    const lines = file.content.split("\r\n");

    expect(file.filename).toBe("kwame-mouvements-stock-2026-12-28.csv");

    /* Le BOM UTF-8, le séparateur point-virgule et les fins de ligne CRLF. */
    expect(file.content.startsWith(CSV_BOM)).toBe(true);
    expect(lines[0]).toBe(
      `${CSV_BOM}${STOCK_MOVEMENT_CSV_HEADERS.join(";")}`,
    );

    /* Le contenu suit l'ordre documenté des colonnes. */
    expect(lines[1]).toBe(
      "2026-12-28T09:30:00.000Z;Riz Dinor 5kg;6134001234501;PURCHASE_IN;12;sac;3\u00A0200;38\u00A0400;FCFA;BATCH_RECEIPT;Gestionnaire;",
    );

    /* Le montant est formaté, jamais un Float brut. */
    expect(toStockMovementCsvFields(MOVEMENT_ROW)[6]).toBe("3\u00A0200");
    expect(toStockMovementCsvFields(MOVEMENT_ROW)[7]).toBe("38\u00A0400");
  });

  it("produit un en-tête stable pour les lots et les alertes", () => {
    const batches = buildStockBatchCsv([BATCH_ROW], "2026-12-28");
    const alerts = buildExpiryAlertCsv([BATCH_ROW], "2026-12-28");

    expect(batches.filename).toBe("kwame-lots-stock-2026-12-28.csv");
    expect(alerts.filename).toBe("kwame-alertes-peremption-2026-12-28.csv");

    expect(batches.content.split("\r\n")[0]).toBe(
      `${CSV_BOM}${STOCK_BATCH_CSV_HEADERS.join(";")}`,
    );
    expect(alerts.content.split("\r\n")[0]).toBe(
      `${CSV_BOM}${EXPIRY_ALERT_CSV_HEADERS.join(";")}`,
    );

    /* Le lot exporté porte son statut, son délai et sa remise conseillée. */
    expect(toStockBatchCsvFields(BATCH_ROW)).toEqual([
      "Lait Nido",
      "carton",
      "LOT-NIDO-001",
      "12",
      "2027-01-27T00:00:00.000Z",
      "30",
      "EXPIRING",
      "10",
      "15\u00A0300",
      "FCFA",
    ]);

    /* L'alerte porte en plus le prix de vente et le prix d'achat. */
    expect(toExpiryAlertCsvFields(BATCH_ROW)).toEqual([
      "Lait Nido",
      "carton",
      "LOT-NIDO-001",
      "12",
      "2027-01-27T00:00:00.000Z",
      "30",
      "EXPIRING",
      "10",
      "15\u00A0300",
      "17\u00A0000",
      "14\u00A0000",
      "FCFA",
    ]);
  });

  it("échappe les valeurs qui contiennent le séparateur ou un guillemet", () => {
    const row: StockMovementHistoryRow = {
      ...MOVEMENT_ROW,
      productName: 'Riz "grand"; 5kg',
    };

    const file = buildStockMovementCsv([row], "2026-12-28");
    const lines = file.content.split("\r\n");

    expect(lines[1]).toContain('"Riz ""grand""; 5kg"');
  });
});

describe("achats — export CSV (FCT-604)", () => {
  it("produit un en-tête stable pour les bons de commande et les dettes", () => {
    const orders = buildPurchaseOrderCsv([], "2026-12-28");
    const debts = buildSupplierDebtCsv([], "2026-12-28");

    expect(orders.filename).toBe("kwame-bons-commande-2026-12-28.csv");
    expect(debts.filename).toBe("kwame-dettes-fournisseurs-2026-12-28.csv");

    expect(orders.content.split("\r\n")[0]).toBe(
      `${CSV_BOM}${PURCHASE_ORDER_CSV_HEADERS.join(";")}`,
    );
    expect(debts.content.split("\r\n")[0]).toBe(
      `${CSV_BOM}${SUPPLIER_DEBT_CSV_HEADERS.join(";")}`,
    );
  });

  it("produit une ligne par ligne de bon, avec les montants du bon", () => {
    const rows = toPurchaseOrderCsvRows([
      {
        id: "order-recette",
        reference: "CMD-2026-0001",
        supplierId: "supplier-recette",
        supplierName: "Grossiste SA",
        totalAmount: "45000.00",
        paidAmount: "15000.00",
        remainingAmount: "30000.00",
        isFullyPaid: false,
        isReceived: true,
        createdAt: "2026-12-20T08:00:00.000Z",
        lines: [
          {
            id: "line-recette",
            productId: "product-recette",
            productName: "Riz Dinor 5kg",
            unit: "sac",
            quantity: 15,
            unitCost: "3000.00",
            lineTotal: "45000.00",
          },
        ],
      },
    ]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual([
      "CMD-2026-0001",
      "Grossiste SA",
      "2026-12-20T08:00:00.000Z",
      "Riz Dinor 5kg",
      "15",
      "3\u00A0000",
      "45\u00A0000",
      "45\u00A0000",
      "15\u00A0000",
      "30\u00A0000",
      "UNPAID",
      "FCFA",
    ]);
  });

  it("nomme la dette d'ouverture et la dette de bon de commande", () => {
    const rows = toSupplierDebtCsvRows({
      suppliers: [
        {
          supplierId: "supplier-recette",
          supplierName: "Grossiste SA",
          phone: "690000000",
          company: null,
          balance: "30000.00",
          unpaidOrderCount: 1,
          unpaidOrderTotal: "30000.00",
          openingBalance: "0",
          hasDebt: true,
          isReconciled: true,
          debts: [
            {
              id: "debt-recette",
              label: "CMD-2026-0001",
              purchaseOrderId: "order-recette",
              purchaseOrderReference: "CMD-2026-0001",
              totalAmount: "30000.00",
              paidAmount: "0.00",
              remainingAmount: "30000.00",
              status: "PENDING",
              isOpening: false,
              isOpen: true,
              payments: [],
            },
          ],
        },
      ],
      totalGlobal: "30000.00",
      totalUnpaidOrders: "30000.00",
      totalOpeningBalance: "0",
    });

    expect(rows[0]).toEqual([
      "Grossiste SA",
      "690000000",
      "",
      "CMD-2026-0001",
      "CMD-2026-0001",
      "PURCHASE_ORDER",
      "30\u00A0000",
      "0",
      "30\u00A0000",
      "PENDING",
      "FCFA",
    ]);
  });
});

describe("référentiel — export CSV réimportable (FCT-511)", () => {
  it("produit un fichier de catégories dont l'en-tête est fixe et ordonné", () => {
    const document = buildCategoryCsvDocument([
      toCategoryCsvFields({
        id: "category-recette",
        nameFr: "Épicerie",
        nameEn: "Groceries",
        color: "#059669",
      }),
    ]);

    const lines = document.split("\r\n");

    expect(lines[0]).toBe(
      `${CSV_BOM}${CATEGORY_CSV_COLUMNS.map((column) => column.header).join(";")}`,
    );
    expect(lines[0]).toBe(`${CSV_BOM}nom-fr;nom-en;couleur`);
    expect(lines[1]).toBe("Épicerie;Groceries;#059669");
  });

  it("produit un fichier de fournisseurs dont l'en-tête est fixe et ordonné", () => {
    const document = buildSupplierCsvDocument([
      toSupplierCsvFields({
        name: "Grossiste SA",
        phone: "690000000",
        company: "Grossiste SARL",
        address: "Douala",
        unpaidBalance: "125000.00",
      }),
    ]);

    const lines = document.split("\r\n");

    expect(lines[0]).toBe(
      `${CSV_BOM}${SUPPLIER_CSV_COLUMNS.map((column) => column.header).join(";")}`,
    );
    expect(lines[0]).toBe(`${CSV_BOM}nom;telephone;societe;adresse;solde-impaye`);

    /* Le solde est formaté, jamais un Float brut. */
    expect(lines[1]).toBe(
      "Grossiste SA;690000000;Grossiste SARL;Douala;125\u00A0000",
    );
  });
});
