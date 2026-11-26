import { describe, expect, it } from "vitest";

import {
  ANOMALY_FREQUENCY_THRESHOLD,
  CANCELLATION_AUDIT_ACTIONS,
  EXCESSIVE_DISCOUNT_AUDIT_ACTIONS,
  computeAnomalyWindow,
  isFrequentAnomaly,
  summarizeUserAnomalies,
} from "@/lib/audit-anomalies";
import {
  CSV_BOM,
  CSV_SEPARATOR,
  buildCsvDocument,
  buildCsvFileName,
  escapeCsvValue,
  formatCsvAmount,
} from "@/lib/audit-csv";
import {
  buildAuditHref,
  paginateAuditJournal,
  parseAuditQuery,
  toAuditFilters,
} from "@/lib/audit-query";
import { formatCameroonDateTime } from "@/lib/audit-types";
import {
  buildDailyRevenueSeries,
  decimalStringToChartNumber,
  findPeakRevenuePoint,
  formatChartDate,
} from "@/lib/analytics-charts";
import {
  accumulateCategoryMargins,
  allocateSaleDiscount,
  computeLineGrossMargin,
} from "@/lib/analytics-margin";

/**
 * Tests du **domaine** du sous-lot `P4.4` — `FCT-803`, `FCT-804`, `FCT-805`,
 * `SEC-04`, `SEC-01`, `RG-026`, `RG-029`, `I18N-03`, `NFR-03`, `NFR-06`,
 * `NFR-07`, décisions `D2` à `D13` de l'architecte.
 *
 * Le test est **pur** : aucune base de données, aucun serveur, aucun
 * navigateur. Il vérifie les règles que le serveur et l'interface appliquent
 * ensuite.
 *
 * ## Ce que le test prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | la **sérialisation CSV** échappe les séparateurs, guillemets et retours à la ligne (RFC 4180), pose le **BOM** et le séparateur `;` (`D9`) |
 * | (b) | les **montants CSV** respectent `RG-029` (FCFA sans décimales, séparateur insécable) |
 * | (c) | la **série journalière** du CA couvre tous les jours, y compris ceux **sans vente** (`D3`) |
 * | (d) | les **marges par catégorie** appliquent le **prorata** de la remise de ticket (`D3`, `RG-026`) |
 * | (e) | le **seuil d'anomalie** vaut 3 occurrences sur 7 jours glissants (`D8`) |
 * | (f) | les **filtres du journal** sont cumulables et bornent les dates (`D6`, `D7`) |
 */

/**
 * Analyse un document CSV — **implémentation indépendante** de celle du
 * code testé (le test ne doit pas réutiliser la fonction qu'il vérifie).
 *
 * @param content Contenu du fichier (BOM éventuel).
 * @returns Les lignes, chacune découpée en champs.
 */
function parseCsv(content: string): string[][] {
  const body = content.startsWith(CSV_BOM) ? content.slice(CSV_BOM.length) : content;
  const lines = body.split("\r\n").filter((line) => line.length > 0);

  return lines.map((line) => {
    const fields: string[] = [];
    let current = "";
    let insideQuotes = false;

    for (let index = 0; index < line.length; index += 1) {
      const character = line[index];

      if (character === '"') {
        if (insideQuotes && line[index + 1] === '"') {
          current += '"';
          index += 1;
          continue;
        }

        insideQuotes = !insideQuotes;
        continue;
      }

      if (character === CSV_SEPARATOR && !insideQuotes) {
        fields.push(current);
        current = "";
        continue;
      }

      current += character ?? "";
    }

    fields.push(current);

    return fields;
  });
}

describe("P4.4 — domaine : sérialisation CSV (FCT-804, D9)", () => {
  it("(a) échappe les séparateurs, guillemets et retours à la ligne", () => {
    expect(escapeCsvValue("simple")).toBe("simple");
    expect(escapeCsvValue("avec;point-virgule")).toBe('"avec;point-virgule"');
    expect(escapeCsvValue('avec "guillemets"')).toBe('"avec ""guillemets"""');
    expect(escapeCsvValue("avec\nretour")).toBe('"avec\nretour"');
    expect(escapeCsvValue("avec\r\nretour")).toBe('"avec\r\nretour"');
  });

  it("(b) pose le BOM UTF-8, le séparateur « ; » et les en-têtes", () => {
    const document = buildCsvDocument(
      ["Colonne A", "Colonne B"],
      [["valeur", "autre"]],
    );

    expect(document.startsWith(CSV_BOM)).toBe(true);
    expect(document).toContain(CSV_SEPARATOR);

    const rows = parseCsv(document);

    expect(rows[0]).toEqual(["Colonne A", "Colonne B"]);
    expect(rows[1]).toEqual(["valeur", "autre"]);
  });

  it("(c) garde une ligne par enregistrement, malgré les retours à la ligne", () => {
    /*
     * Le **réflexe** du sous-lot : un titre de dépense (ou un détail de
     * journal) peut contenir un `;`, un `"` ou un retour à la ligne. Le
     * fichier doit rester **relisible** : une ligne par enregistrement.
     */
    const document = buildCsvDocument(
      ["Titre", "Montant"],
      [
        ["Loyer; juin \"2026\"", "25000.00"],
        ["Ration\ndu mois", "12000.00"],
      ],
    );

    const rows = parseCsv(document);

    expect(rows).toHaveLength(3);
    expect(rows[1]?.[0]).toBe('Loyer; juin "2026"');
    expect(rows[2]?.[0]).toBe("Ration\ndu mois");
  });

  it("(d) formate les montants en FCFA sans décimales (RG-029)", () => {
    // Le séparateur de milliers est l'espace **insécable** (U+00A0).
    expect(formatCsvAmount("12500.00")).toBe("12\u00A0500");
    expect(formatCsvAmount("1250.50")).toBe("1\u00A0251");
    expect(formatCsvAmount("-400.00")).toBe("-400");
    expect(formatCsvAmount("0.00")).toBe("0");
  });

  it("(e) nomme le fichier kwame-<rapport>-<date>.csv", () => {
    expect(buildCsvFileName("journal-audit", "2026-06-15")).toBe(
      "kwame-journal-audit-2026-06-15.csv",
    );
    expect(buildCsvFileName("Tableau De Bord", "2026-06-15")).toBe(
      "kwame-tableau-de-bord-2026-06-15.csv",
    );
  });
});

describe("P4.4 — domaine : série journalière du chiffre d'affaires (FCT-803, D3)", () => {
  it("(f) couvre tous les jours, y compris ceux sans vente", () => {
    const totals = new Map<string, string>([
      ["2026-06-01", "11500.00"],
      ["2026-06-03", "2000.00"],
    ]);

    const series = buildDailyRevenueSeries({
      startCivil: "2026-06-01",
      endCivil: "2026-06-04",
      totals,
    });

    expect(series).toHaveLength(4);
    expect(series[0]).toEqual({ date: "2026-06-01", value: 11500 });
    expect(series[1]).toEqual({ date: "2026-06-02", value: 0 });
    expect(series[2]).toEqual({ date: "2026-06-03", value: 2000 });
    expect(series[3]).toEqual({ date: "2026-06-04", value: 0 });
  });

  it("(g) convertit les montants en nombre sans perte de centime", () => {
    expect(decimalStringToChartNumber("1250.25")).toBe(1250.25);
    expect(decimalStringToChartNumber("0.00")).toBe(0);
    expect(decimalStringToChartNumber("-400.00")).toBe(-400);
  });

  it("(h) retient le meilleur jour et formate les dates d'axe", () => {
    const series = buildDailyRevenueSeries({
      startCivil: "2026-06-01",
      endCivil: "2026-06-03",
      totals: new Map<string, string>([
        ["2026-06-01", "1000.00"],
        ["2026-06-03", "9000.00"],
      ]),
    });

    expect(findPeakRevenuePoint(series)?.date).toBe("2026-06-03");
    expect(formatChartDate("2026-06-03")).toBe("03/06");
  });
});

describe("P4.4 — domaine : marges par catégorie (FCT-803, D3, RG-026)", () => {
  it("(i) répartit la remise de ticket au prorata des lignes", () => {
    /*
     * La **vente témoin** du §14.8 : deux lignes, une remise de 400.
     * La marge de chaque catégorie doit être diminuée de sa quote-part de
     * remise — sinon le classement par marge serait faux (`D3`).
     */
    const lines = [
      {
        productId: "p1",
        productName: "Riz",
        categoryId: "c1",
        categoryNameFr: "Boulangerie",
        categoryNameEn: "Bakery",
        unitPrice: "3800.00",
        unitCost: "3200.00",
        quantity: "2",
      },
      {
        productId: "p2",
        productName: "Huile",
        categoryId: "c2",
        categoryNameFr: "Huiles",
        categoryNameEn: "Oils",
        unitPrice: "1100.00",
        unitCost: "950.00",
        quantity: "1",
      },
    ];

    const margins = accumulateCategoryMargins([
      { discount: "400.00", lines },
    ]);

    expect(margins).toHaveLength(2);

    const bakery = margins.find((margin) => margin.categoryId === "c1");
    const oils = margins.find((margin) => margin.categoryId === "c2");

    // Marge brute : 1 200 et 150 ; quote-parts de remise : 349,43 et 50,57.
    expect(bakery?.margin.toFixed(2)).toBe("850.57");
    expect(oils?.margin.toFixed(2)).toBe("99.43");

    // La somme des marges par catégorie vaut la marge **nette** de la vente.
    const total =
      Number(bakery?.margin.toFixed(2) ?? "0") +
      Number(oils?.margin.toFixed(2) ?? "0");
    expect(total).toBeCloseTo(950, 2);
  });

  it("(j) réutilise les primitives du moteur de marge", () => {
    /*
     * La répartition par catégorie doit produire **exactement** la même
     * quote-part que le moteur de marge : les deux fonctions ne peuvent pas
     * diverger (`D3`).
     */
    const lines = [
      {
        unitPrice: "3800.00",
        unitCost: "3200.00",
        quantity: "2",
      },
    ];

    const allocations = allocateSaleDiscount(lines, "400.00");

    expect(allocations[0]?.share).toBe("400.00");
    const first = lines[0];

    if (first === undefined) {
      throw new Error("ligne de vente absente");
    }

    expect(computeLineGrossMargin(first).toFixed(2)).toBe("1200.00");
  });

  it("(k) retrouve la marge nette 1 250 de la vente témoin (§14.8, AC-12)", () => {
    /*
     * La **vente témoin** du §14.8 du CDC : sous-total 11 900, remise 400,
     * total encaissé 11 500, coût de revient 10 250 — donc marge brute
     * **1 650** et marge nette **1 250** (`AC-12`).
     *
     * Les marges par catégorie doivent **se recomposer** cette marge nette :
     * la somme des quotes-parts de remise vaut exactement la remise, donc
     * aucune marge n'est perdue ni créée (`D3`, `RG-026`).
     */
    const lines = [
      {
        productId: "riz",
        productName: "Riz Dinor 5kg",
        categoryId: "epicerie",
        categoryNameFr: "Épicerie",
        categoryNameEn: "Grocery",
        unitPrice: "3800.00",
        unitCost: "3200.00",
        quantity: "2",
      },
      {
        productId: "huile",
        productName: "Huile Palme 1L",
        categoryId: "epicerie",
        categoryNameFr: "Épicerie",
        categoryNameEn: "Grocery",
        unitPrice: "1100.00",
        unitCost: "950.00",
        quantity: "1",
      },
      {
        productId: "nido",
        productName: "Lait Nido (boîte)",
        categoryId: "frais",
        categoryNameFr: "Frais",
        categoryNameEn: "Fresh Dairy",
        unitPrice: "320.00",
        unitCost: "290.00",
        quantity: "10",
      },
    ];

    const margins = accumulateCategoryMargins([
      { discount: "400.00", lines },
    ]);

    const epicerie = margins.find((margin) => margin.categoryId === "epicerie");
    const frais = margins.find((margin) => margin.categoryId === "frais");

    // Marge brute : 1 200 + 150 = 1 350 (Épicerie) et 300 (Frais) → 1 650.
    // Quote-parts de remise : 292,44 et 107,56.
    expect(epicerie?.margin.toFixed(2)).toBe("1057.56");
    expect(frais?.margin.toFixed(2)).toBe("192.44");

    // La somme des marges par catégorie vaut la **marge nette** : 1 250 FCFA.
    const total =
      Number(epicerie?.margin.toFixed(2) ?? "0") +
      Number(frais?.margin.toFixed(2) ?? "0");

    expect(total).toBe(1250);
  });
});

describe("P4.4 — domaine : rapport d'anomalies (SEC-04, D8)", () => {
  it("(k) fixe le seuil « fréquent » à 3 occurrences sur 7 jours", () => {
    expect(ANOMALY_FREQUENCY_THRESHOLD).toBe(3);
    expect(isFrequentAnomaly(3)).toBe(true);
    expect(isFrequentAnomaly(4)).toBe(true);
    expect(isFrequentAnomaly(2)).toBe(false);
    expect(isFrequentAnomaly(0)).toBe(false);
  });

  it("(l) cadre la fenêtre glissante sur sept jours", () => {
    const window = computeAnomalyWindow("2026-06-15");

    expect(window.startCivil).toBe("2026-06-09");
    expect(window.endCivil).toBe("2026-06-15");
    // La borne droite est **exclusive** : elle couvre le jour entier.
    expect(window.end.toISOString()).toBe("2026-06-15T23:00:00.000Z");
  });

  it("(m) liste les caissiers en dessous du seuil, sans les cacher", () => {
    const summary = summarizeUserAnomalies([
      { userId: "u1", userName: "Awa" },
      { userId: "u1", userName: "Awa" },
      { userId: "u1", userName: "Awa" },
      { userId: "u2", userName: "Béné" },
    ]);

    expect(summary).toHaveLength(2);

    const frequent = summary.find((entry) => entry.userId === "u1");
    const below = summary.find((entry) => entry.userId === "u2");

    expect(frequent?.count).toBe(3);
    expect(frequent?.isFrequent).toBe(true);
    expect(below?.count).toBe(1);
    expect(below?.isFrequent).toBe(false);
  });

  it("(n) retient les actions d'annulation et de remise excessive", () => {
    expect(CANCELLATION_AUDIT_ACTIONS).toContain("CANCEL_SALE");
    expect(CANCELLATION_AUDIT_ACTIONS).toContain("VOID_ITEM");
    expect(CANCELLATION_AUDIT_ACTIONS).toContain("TICKET_ITEM_CANCELLED");
    expect(EXCESSIVE_DISCOUNT_AUDIT_ACTIONS).toContain("OVERRIDE_DISCOUNT");
    expect(EXCESSIVE_DISCOUNT_AUDIT_ACTIONS).toContain(
      "TICKET_DISCOUNT_APPLIED",
    );
    expect(EXCESSIVE_DISCOUNT_AUDIT_ACTIONS).toContain(
      "LINE_DISCOUNT_AUTHORIZED",
    );
  });
});

describe("P4.4 — domaine : filtres et pagination du journal (FCT-805, D6, D7)", () => {
  it("(o) lit les trois filtres depuis l'URL", () => {
    const state = parseAuditQuery({
      user: "user-1",
      action: "EXPENSE_RECORDED",
      from: "2026-06-01",
      to: "2026-06-15",
      page: "3",
    });

    expect(state).toEqual({
      userId: "user-1",
      action: "EXPENSE_RECORDED",
      from: "2026-06-01",
      to: "2026-06-15",
      page: 3,
    });
  });

  it("(p) rejette les dates illisibles et accepte l'absence de filtre", () => {
    const state = parseAuditQuery({
      from: "15/06/2026",
      to: "",
      user: "  ",
      action: "",
      page: "-2",
    });

    expect(state.from).toBeNull();
    expect(state.to).toBeNull();
    expect(state.userId).toBeNull();
    expect(state.action).toBeNull();
    expect(state.page).toBe(1);
  });

  it("(q) ordonne les bornes de période", () => {
    const state = parseAuditQuery({ from: "2026-06-15", to: "2026-06-01" });

    expect(state.from).toBe("2026-06-01");
    expect(state.to).toBe("2026-06-15");
  });

  it("(r) réécrit l'URL sans les paramètres par défaut", () => {
    expect(
      buildAuditHref({
        userId: null,
        action: null,
        from: null,
        to: null,
        page: 1,
      }),
    ).toBe("/admin/audit");

    expect(
      buildAuditHref({
        userId: "user-1",
        action: "EXPENSE_RECORDED",
        from: "2026-06-01",
        to: null,
        page: 2,
      }),
    ).toBe(
      "/admin/audit?user=user-1&action=EXPENSE_RECORDED&from=2026-06-01&page=2",
    );
  });

  it("(s) convertit l'état en filtres de lecture", () => {
    const state = parseAuditQuery({ user: "user-1", action: "X" });

    expect(toAuditFilters(state)).toEqual({
      userId: "user-1",
      action: "X",
      from: null,
      to: null,
    });
  });

  it("(t) borne la page demandée au nombre de pages disponibles", () => {
    const bounds = paginateAuditJournal(45, 99, 20);

    expect(bounds.page).toBe(3);
    expect(bounds.pageCount).toBe(3);
    expect(bounds.offset).toBe(40);
    expect(bounds.limit).toBe(20);

    const empty = paginateAuditJournal(0, 5, 20);

    expect(empty.page).toBe(1);
    expect(empty.pageCount).toBe(1);
    expect(empty.offset).toBe(0);
  });
});

describe("P4.4 — domaine : horodatage camerounais (RG-029)", () => {
  it("(u) affiche l'heure de Douala, et non celle du serveur", () => {
    // 22 h 30 UTC = 23 h 30 à Douala (UTC+1).
    expect(formatCameroonDateTime(new Date("2026-06-15T22:30:00.000Z"))).toBe(
      "2026-06-15 23:30",
    );
    expect(formatCameroonDateTime(new Date("2026-06-15T00:00:00.000Z"))).toBe(
      "2026-06-15 01:00",
    );
  });
});
