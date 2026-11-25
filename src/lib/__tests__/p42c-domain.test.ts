import { describe, expect, it } from "vitest";

import { formatFCFA } from "@/lib/format";
import {
  classifyCustomerHistorySales,
  computeCustomerHistoryAggregates,
  computeHistoryDebtStatus,
  CUSTOMER_HISTORY_PAGE_SIZE,
  formatHistoryCivilDate,
  formatHistoryInstant,
  formatHistoryQuantity,
  historyCentsToDecimalString,
  historyDecimalToCents,
  paginateCustomerHistory,
  type CustomerHistorySaleGroup,
} from "@/lib/customers-history";

/**
 * Tests du **domaine** de l'historique client — sous-lot `P4.2c`
 * (`FCT-706`, `RG-018`, `RG-019`, `RG-029`, `I18N-03`, `I18N-04`, `SEC-01`,
 * `CTX-04`, décisions `D2` à `D18`).
 *
 * ## Ce que le test prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | les montants sont sérialisés en **chaîne décimale exacte** et s'affichent avec l'**espace insécable** (`RG-029`) |
 * | (b) | les dates sont formatées **FR** et **EN**, sur le **jour d'affaires camerounais** |
 * | (c) | les **quantités** sont formatées **localement** (`RG-014`) |
 * | (d) | les agrégats portent sur le **jeu mixte** `PAID` / `REFUNDED` / `OPEN` (`D3`) |
 * | (e) | le statut d'une dette est **calculé** (`D6`) |
 * | (f) | le déclencheur d'**urgence** suit `RG-018` (0 / 30 / 31 jours) |
 * | (g) | les tickets **`OPEN`** sont **exclus** des achats, mais **comptés** (`D3`) |
 * | (h) | la pagination est **bornée** (`D9`) |
 */

/** Séparateur de milliers : **espace insécable** (`RG-029`). */
const NBSP = "\u00A0";

/** Date de référence des preuves (jour d'affaires). */
const TODAY = "2026-06-01";

/**
 * Construit un groupe de ventes pour la preuve.
 *
 * @param status Statut des ventes.
 * @param count Nombre de ventes.
 * @param totalCents Somme des montants, en centimes.
 * @returns Le groupe.
 */
function group(
  status: string,
  count: number,
  totalCents: number,
): CustomerHistorySaleGroup {
  return { status, count, totalCents };
}

describe("historique client — domaine (P4.2c)", () => {
  it("(a) sérialise les montants en décimal exact et les affiche avec l'espace insécable", () => {
    // La frontière domaine → interface est une **chaîne décimale exacte**.
    expect(historyCentsToDecimalString(1_500_000)).toBe("15000.00");
    expect(historyCentsToDecimalString(0)).toBe("0.00");
    expect(historyCentsToDecimalString(-250_000)).toBe("-2500.00");

    // Aucun montant ne transite par un `Float` : la lecture est exacte.
    expect(historyDecimalToCents("15000.00")).toBe(1_500_000);
    expect(historyDecimalToCents("0.01")).toBe(1);
    expect(historyDecimalToCents("illisible")).toBe(0);

    // L'affichage respecte `RG-029` : séparateur de milliers **insécable**.
    expect(formatFCFA(historyCentsToDecimalString(1_500_000))).toBe(
      `15${NBSP}000 FCFA`,
    );
    expect(formatFCFA(historyCentsToDecimalString(1_234_567_800))).toBe(
      `12${NBSP}345${NBSP}678 FCFA`,
    );
    expect(formatFCFA(historyCentsToDecimalString(1_500_000))).not.toContain(
      "15 000 FCFA",
    );
  });

  it("(b) date les ventes et les échéances dans les deux langues", () => {
    // La date civile : JJ/MM/AAAA en français, AAAA-MM-JJ en anglais.
    expect(formatHistoryCivilDate("2026-06-20", "fr")).toBe("20/06/2026");
    expect(formatHistoryCivilDate("2026-12-31", "fr")).toBe("31/12/2026");
    expect(formatHistoryCivilDate("2026-06-20", "en")).toBe("2026-06-20");

    /*
     * L'instant : l'heure est celle du **jour d'affaires camerounais**
     * (`Africa/Douala`, UTC+01:00) — 10:30 UTC y est 11:30.
     */
    const instant = "2026-06-20T10:30:00.000Z";

    expect(formatHistoryInstant(instant, "fr")).toContain("20 juin 2026");
    expect(formatHistoryInstant(instant, "fr")).toContain("11:30");
    expect(formatHistoryInstant(instant, "en")).toContain("11:30");
  });

  it("(c) formate les quantités localement (RG-014)", () => {
    // Les quantités sont les **seules** valeurs `Float` du modèle.
    expect(formatHistoryQuantity(1.5, "fr")).toBe("1,5");
    expect(formatHistoryQuantity(1.5, "en")).toBe("1.5");
    expect(formatHistoryQuantity(2, "fr")).toBe("2");
    expect(formatHistoryQuantity(0.25, "en")).toBe("0.25");
    expect(formatHistoryQuantity(1.2345, "fr")).toBe("1,235");
  });

  it("(d) agrège un jeu mixte PAID / REFUNDED / OPEN (D3, D4)", () => {
    const bucket = classifyCustomerHistorySales([
      group("PAID", 3, 1_500_000),
      group("REFUNDED", 1, 500_000),
      group("OPEN", 2, 900_000),
    ]);

    expect(bucket.paidSaleCount).toBe(3);
    expect(bucket.refundedSaleCount).toBe(1);
    expect(bucket.openSaleCount).toBe(2);
    expect(bucket.cancelledSaleCount).toBe(0);
    expect(bucket.totalPurchasesCents).toBe(1_500_000);
    expect(bucket.totalRefundedCents).toBe(500_000);

    const aggregates = computeCustomerHistoryAggregates({
      sales: bucket,
      debts: [
        { totalAmountCents: 1_200_000, paidAmountCents: 0, status: "PENDING" },
        {
          totalAmountCents: 800_000,
          paidAmountCents: 300_000,
          status: "PARTIAL",
        },
        { totalAmountCents: 500_000, paidAmountCents: 500_000, status: "PAID" },
      ],
      totalDebtPaymentsCents: 300_000,
      pointsEarned: 12,
      pointsRedeemed: 4,
      pointsBalance: 8,
    });

    // Le total des achats ne porte que sur les ventes `PAID`.
    expect(aggregates.totalPurchases).toBe("15000.00");
    // Le total remboursé est porté **à part**.
    expect(aggregates.totalRefunded).toBe("5000.00");
    // L'encours est celui du carnet de dettes : 12 000 + 5 000, la dette
    // soldée est exclue (`RG-019`).
    expect(aggregates.outstanding).toBe("17000.00");
    expect(aggregates.totalDebtPayments).toBe("3000.00");
    expect(aggregates.paidSaleCount).toBe(3);
    expect(aggregates.refundedSaleCount).toBe(1);
    expect(aggregates.openSaleCount).toBe(2);
    expect(aggregates.pointsEarned).toBe(12);
    expect(aggregates.pointsRedeemed).toBe(4);
    expect(aggregates.pointsBalance).toBe(8);
  });

  it("(e) calcule le statut d'une dette — jamais écrit en base (D6)", () => {
    const base = {
      totalCents: 1_000_000,
      paidCents: 0,
      persistedStatus: "PENDING" as const,
      today: TODAY,
    };

    // Échéance future, rien réglé → en attente.
    expect(
      computeHistoryDebtStatus({ ...base, dueDate: "2026-06-20" }).status,
    ).toBe("PENDING");

    // Partiellement remboursée, échéance future → partielle.
    expect(
      computeHistoryDebtStatus({
        ...base,
        paidCents: 400_000,
        persistedStatus: "PARTIAL",
        dueDate: "2026-06-20",
      }).status,
    ).toBe("PARTIAL");

    // Soldée → soldée.
    expect(
      computeHistoryDebtStatus({
        ...base,
        paidCents: 1_000_000,
        persistedStatus: "PAID",
        dueDate: "2026-06-20",
      }).status,
    ).toBe("PAID");

    // Échéance dépassée → en retard : l'état est **calculé**, jamais écrit.
    expect(
      computeHistoryDebtStatus({ ...base, dueDate: "2026-05-01" }).status,
    ).toBe("OVERDUE");

    // Le retard l'emporte sur le remboursement partiel.
    expect(
      computeHistoryDebtStatus({
        ...base,
        paidCents: 400_000,
        persistedStatus: "PARTIAL",
        dueDate: "2026-05-01",
      }).status,
    ).toBe("OVERDUE");

    // Le solde restant dû est ramené à zéro, jamais négatif.
    expect(
      computeHistoryDebtStatus({
        ...base,
        paidCents: 1_200_000,
        persistedStatus: "PARTIAL",
        dueDate: "2026-06-20",
      }).remainingCents,
    ).toBe(0);
  });

  it("(f) déclenche l'urgence à plus de 30 jours de retard (RG-018)", () => {
    // 0 jour de retard : pas urgent.
    const none = computeHistoryDebtStatus({
      totalCents: 1_000_000,
      paidCents: 0,
      persistedStatus: "PENDING",
      dueDate: "2026-06-01",
      today: TODAY,
    });

    expect(none.daysLate).toBe(0);
    expect(none.isUrgent).toBe(false);

    // Exactement 30 jours : **pas** encore urgent (`RG-018` : « > 30 jours »).
    const thirty = computeHistoryDebtStatus({
      totalCents: 1_000_000,
      paidCents: 0,
      persistedStatus: "PENDING",
      dueDate: "2026-05-02",
      today: TODAY,
    });

    expect(thirty.daysLate).toBe(30);
    expect(thirty.isUrgent).toBe(false);

    // 31 jours : urgent.
    const thirtyOne = computeHistoryDebtStatus({
      totalCents: 1_000_000,
      paidCents: 0,
      persistedStatus: "PENDING",
      dueDate: "2026-05-01",
      today: TODAY,
    });

    expect(thirtyOne.daysLate).toBe(31);
    expect(thirtyOne.isUrgent).toBe(true);
  });

  it("(g) exclut les tickets OPEN des achats, mais les compte (D3)", () => {
    const withOpen = classifyCustomerHistorySales([
      group("PAID", 1, 1_000_000),
      group("OPEN", 1, 7_500_000),
    ]);

    // Le ticket suspendu **n'entre pas** dans le total des achats.
    expect(withOpen.totalPurchasesCents).toBe(1_000_000);

    // Mais il est **compté** : son exclusion est visible à l'écran.
    expect(withOpen.openSaleCount).toBe(1);

    const aggregates = computeCustomerHistoryAggregates({
      sales: withOpen,
      debts: [],
      totalDebtPaymentsCents: 0,
      pointsEarned: 0,
      pointsRedeemed: 0,
      pointsBalance: 0,
    });

    expect(aggregates.totalPurchases).toBe("10000.00");
    expect(aggregates.openSaleCount).toBe(1);
  });

  it("(h) borne la pagination (D9)", () => {
    // La taille de page par défaut est de 20 éléments.
    expect(CUSTOMER_HISTORY_PAGE_SIZE).toBe(20);

    const first = paginateCustomerHistory(45, 1);

    expect(first.page).toBe(1);
    expect(first.pageCount).toBe(3);
    expect(first.offset).toBe(0);
    expect(first.limit).toBe(20);

    const second = paginateCustomerHistory(45, 2);

    expect(second.page).toBe(2);
    expect(second.offset).toBe(20);

    const last = paginateCustomerHistory(45, 3);

    expect(last.page).toBe(3);
    expect(last.offset).toBe(40);

    // Une page **hors borne** est ramenée à la dernière page : l'écran
    // n'affiche jamais une page vide qui laisserait croire à un historique
    // absent.
    const beyond = paginateCustomerHistory(45, 99);

    expect(beyond.page).toBe(3);
    expect(beyond.pageCount).toBe(3);

    // Une page négative ou nulle est ramenée à la première page.
    expect(paginateCustomerHistory(45, 0).page).toBe(1);
    expect(paginateCustomerHistory(45, -5).page).toBe(1);

    // Un historique **vide** reste une page valide.
    const empty = paginateCustomerHistory(0, 1);

    expect(empty.page).toBe(1);
    expect(empty.pageCount).toBe(1);
    expect(empty.offset).toBe(0);
  });
});
