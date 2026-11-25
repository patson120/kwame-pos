import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import enCatalog from "../../../locales/en.json";
import frCatalog from "../../../locales/fr.json";
import type { MessageCatalog } from "@/i18n/messages";
import { formatFCFA } from "@/lib/format";
import type {
  AnalyticsPeriod,
  BreakEvenSummary,
  RevenuePeriodSummary,
} from "@/lib/analytics-types";

/**
 * Passe de correction `C1` du sous-lot `P4.3` — **libellés** et **donnée
 * manquante**.
 *
 * ## Ce que ce test verrouille
 *
 * 1. la carte du **seuil de rentabilité** affiche le **total des charges du
 *    mois** — à **côté** du seuil, et non à sa place ;
 * 2. la carte du **chiffre d'affaires** dit explicitement que le chiffre
 *    d'affaires **inclut** les ventes à crédit (`D7`) ;
 * 3. les **libellés** du tableau de bord ne sont plus **ambigus** : « total
 *    encaissé » (faux pour une vente à crédit), « ventes payées » (confondu
 *    avec « argent encaissé ») et « aucun encaissement » (faux pour un mois
 *    sans vente espèces mais avec ventes à crédit) ont disparu du
 *    namespace `analytics`.
 *
 * ## Comment le rendu est obtenu
 *
 * Les cartes sont des **composants serveur asynchrones** : le rendu React
 * classique ne les rend pas directement. Le test les **appelle** donc
 * (`await`), ce qui résout leur arbre d'éléments — déjà **entièrement
 * traduit** — puis le rend en **HTML statique** (`react-dom/server`). Le
 * rendu obtenu est donc celui du serveur de production.
 *
 * Le traducteur est une **doublure** adossée au **vrai catalogue français**
 * (moteur `next-intl`) : les libellés affichés sont ceux du catalogue — le
 * test ne peut pas passer avec un libellé faux.
 *
 * @see `.opencode/p43-brief.md` — décisions `D1` → `D20` (inchangées).
 */

/**
 * Le projet compile le JSX en **mode classique** (`tsconfig.json` : `jsx:
 * "preserve"`, repris par Next.js) : le composant testé référence donc
 * `React` comme variable libre. Le test la publie donc dans l'environnement
 * global — aucun fichier de configuration n'est modifié.
 */
(globalThis as unknown as { React: typeof React }).React = React;

/**
 * Le traducteur serveur est remplacé par le **moteur réel** de `next-intl`
 * branché sur le **catalogue français** : les libellés rendus sont ceux du
 * catalogue livré.
 */
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const { messageCatalogs: catalogs } = await import("@/i18n/messages");

  return {
    getTranslations: (namespace: string) =>
      Promise.resolve(
        createTranslator({
          locale: "fr",
          messages: catalogs.fr,
          namespace: namespace as keyof MessageCatalog,
        }),
      ),
  };
});

const { BreakEvenCard } = await import("@/components/analytics/break-even-card");
const { RevenuePeriodCard } = await import(
  "@/components/analytics/revenue-period-card"
);

/**
 * Décode les **entités HTML** usuelles.
 *
 * @param html Texte HTML.
 * @returns Le texte décodé.
 */
function decodeEntities(html: string): string {
  return html
    .replaceAll("&#x27;", "'")
    .replaceAll("&apos;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

/** Séparateur de milliers : **espace insécable** (`RG-029`). */
const NBSP = "\u00A0";

/**
 * Construit une période de test.
 *
 * @param key Identifiant de la période.
 * @returns La période.
 */
function period(key: "day" | "week" | "month"): AnalyticsPeriod {
  return {
    key,
    startCivil: "2026-06-01",
    endCivil: "2026-06-30",
    start: new Date("2026-05-31T23:00:00.000Z"),
    end: new Date("2026-06-30T23:00:00.000Z"),
  };
}

/**
 * Seuil de rentabilité de la **vente témoin** (§14.8 du CDC).
 *
 * Les charges **fixes** (40 500) et le **total** des charges (42 700) sont
 * **volontairement différents** : le test doit prouver que c'est le total —
 * et non les charges fixes — qui est affiché.
 */
const BREAK_EVEN: BreakEvenSummary = {
  revenue: "11500.00",
  grossMargin: "1650.00",
  marginRate: "0.143478",
  fixedCosts: "40500.00",
  totalCharges: "42700.00",
  threshold: "282272.73",
  undefinedReason: null,
};

/** Synthèse de la période mensuelle — vente témoin du §14.8 du CDC. */
const MONTH: RevenuePeriodSummary = {
  period: period("month"),
  revenue: "11500.00",
  saleCount: 1,
  grossMargin: "1650.00",
  discount: "400.00",
  costOfGoods: "10250.00",
  netMargin: "1250.00",
};

describe("P4.3 — correction C1 : libellés et donnée manquante", () => {
  it("(a) affiche le total des charges du mois à côté du seuil (C1-e)", async () => {
    const element = await BreakEvenCard({ breakEven: BREAK_EVEN });
    const html = decodeEntities(renderToStaticMarkup(element));

    // Le libellé est celui du catalogue…
    expect(html).toContain("Total des charges du mois");

    // … et la **valeur** affichée est le **total** des charges (42 700), pas
    // les charges fixes (40 500) : les deux montants sont distincts.
    expect(html).toContain(formatFCFA("42700.00"));
    expect(html).toContain(`42${NBSP}700 FCFA`);
    expect(html).toContain(`40${NBSP}500 FCFA`);

    // Le total est affiché **entre** les charges fixes et le seuil.
    const fixedIndex = html.indexOf("Charges fixes</dt>");
    const totalIndex = html.indexOf("Total des charges du mois</dt>");
    const thresholdIndex = html.indexOf("Seuil de rentabilité</dt>");

    expect(fixedIndex).toBeGreaterThanOrEqual(0);
    expect(totalIndex).toBeGreaterThan(fixedIndex);
    expect(thresholdIndex).toBeGreaterThan(totalIndex);

    // Le seuil reste le **dernier** élément, visuellement dominant.
    expect(html).toContain(formatFCFA("282272.73"));

    // La note rappelle le **périmètre** du seuil (`D9`, `RG-027`).
    expect(html).toContain(
      "Ce seuil couvre les charges fixes ; les charges variables sont déduites du bénéfice net.",
    );
  });

  it("(b) dit que le chiffre d'affaires inclut le crédit (C1-d)", async () => {
    const element = await RevenuePeriodCard({ summary: MONTH });
    const html = decodeEntities(renderToStaticMarkup(element));

    // La formule est dite en « **chiffre d'affaires** », plus en « total
    // encaissé » : une vente à crédit est un chiffre d'affaires sans être
    // encaissée.
    expect(html).toContain(
      "Marge nette = chiffre d'affaires − coût de revient.",
    );
    expect(html).not.toContain("total encaissé");

    // La note de **crédit** est affichée.
    expect(html).toContain(
      "Le chiffre d'affaires inclut les ventes à crédit ; l'encaissement est suivi par la caisse et le Rapport Z.",
    );

    // Le libellé du décompte des ventes n'est plus ambigu.
    expect(html).toContain("1 vente validée");
  });

  it("(c) ne contient plus les libellés ambigus (C1-a, C1-b, C1-c)", () => {
    const frAnalytics = JSON.stringify(frCatalog["analytics"]);
    const enAnalytics = JSON.stringify(enCatalog["analytics"]);

    // Les **nouveaux** libellés, au mot près.
    expect(frCatalog["analytics"]["revenue"]["marginHint"]).toBe(
      "Marge nette = chiffre d'affaires − coût de revient.",
    );
    expect(enCatalog["analytics"]["revenue"]["marginHint"]).toBe(
      "Net margin = revenue − cost of goods.",
    );
    expect(frCatalog["analytics"]["revenue"]["sales"]).toBe(
      "{count, plural, one {# vente validée} other {# ventes validées}}",
    );
    expect(enCatalog["analytics"]["revenue"]["sales"]).toBe(
      "{count, plural, one {# completed sale} other {# completed sales}}",
    );
    expect(frCatalog["analytics"]["paymentMethods"]["empty"]).toBe(
      "Aucune vente sur le mois.",
    );
    expect(enCatalog["analytics"]["paymentMethods"]["empty"]).toBe(
      "No sale this month.",
    );

    // Les **anciens** libellés ont disparu du namespace `analytics`.
    expect(frAnalytics).not.toContain("total encaissé");
    expect(frAnalytics).not.toContain("vente payée");
    expect(frAnalytics).not.toContain("Aucun encaissement");
    expect(enAnalytics).not.toContain("amount collected");
    expect(enAnalytics).not.toContain("paid sale");
    expect(enAnalytics).not.toContain("No cash-in");
  });

  it("(d) porte les trois nouvelles clés, en français et en anglais", () => {
    expect(frCatalog["analytics"]["revenue"]["creditNote"]).toBe(
      "Le chiffre d'affaires inclut les ventes à crédit ; l'encaissement est suivi par la caisse et le Rapport Z.",
    );
    expect(enCatalog["analytics"]["revenue"]["creditNote"]).toBe(
      "Revenue includes sales on credit; cash collection is tracked by the register and the Z report.",
    );

    expect(frCatalog["analytics"]["breakEven"]["totalCharges"]).toBe(
      "Total des charges du mois",
    );
    expect(enCatalog["analytics"]["breakEven"]["totalCharges"]).toBe(
      "Total charges of the month",
    );

    expect(frCatalog["analytics"]["breakEven"]["scopeHint"]).toBe(
      "Ce seuil couvre les charges fixes ; les charges variables sont déduites du bénéfice net.",
    );
    expect(enCatalog["analytics"]["breakEven"]["scopeHint"]).toBe(
      "This threshold covers fixed costs; variable costs are deducted from net profit.",
    );
  });
});
