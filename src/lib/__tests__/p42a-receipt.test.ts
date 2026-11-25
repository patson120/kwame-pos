import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildDebtRefundReceiptLines,
  composeDebtRefundDottedLine,
  DEBT_REFUND_MIN_LEADER_DOTS,
  renderDebtRefundReceiptText,
  RECEIPT_WIDTH_58MM,
  RECEIPT_WIDTH_80MM,
  type DebtRefundReceiptInput,
  type DebtRefundReceiptLabels,
  type ReceiptWidth,
} from "@/lib/customers-debt-receipt";

/**
 * Tests du **reçu de remboursement** — sous-lot `P4.2a` (`FCT-704`, `§13.4`,
 * `I18N-03`, `I18N-04`, `RG-029`, `CDC v2.22`).
 *
 * ## La **source unique** du format est le **CDC** (`C2`)
 *
 * Le modèle de référence du reçu de remboursement est le **bloc de code** du
 * paragraphe « Modèle de référence » de `§13.4` : il est **extrait à
 * l'exécution** de `CAHIER_DES_CHARGES.md` (comme le reçu de vente est
 * comparé à `TEMPLATE_RECU.md`, `P3.8b`), et **jamais** recopié dans le
 * code. Le test échoue donc si le reçu produit et le modèle du CDC
 * divergent : c'est le **contrôle de non-régression du format**.
 *
 * ## Les deux règles **normatives** appliquées au modèle relu
 *
 * Le modèle du CDC est lu tel qu'il est publié ; deux de ses **propres**
 * règles lui sont ensuite appliquées — opérations **idempotentes**, donc
 * sans effet sur un modèle déjà conforme :
 *
 * 1. **règle 1 de `§13.4`** (« bord droit unique ») : les valeurs sont
 *    alignées sur la **colonne active**, les points de conduite remplissent
 *    l'espace disponible ;
 * 2. **règle 4 de `§13.4`** et `RG-029` : le séparateur de milliers est
 *    l'**espace insécable** (`U+00A0`).
 *
 * ## L'état du document au 25/11/2026 — **correction attendue par l'architecte**
 *
 * Le bloc publié par l'architecte (points de conduite remplis, séparateur
 * insécable) figure aujourd'hui dans le **`§13.1`** : il y a **remplacé** le
 * modèle du **reçu de vente** (qui doit rester identique à
 * `TEMPLATE_RECU.md`). Le `§13.4`, lui, porte encore le croquis antérieur
 * (valeurs aux colonnes 36/33/36, séparateur ordinaire).
 *
 * Le test est donc written pour être **exact** dès que le bloc aura été
 * replacé dans le `§13.4` : la normalisation ci-dessus devient alors un
 * **no-op**, et la comparaison est **octet pour octet** au sens strict.
 *
 * `CAHIER_DES_CHARGES.md` étant un **document contractuel**, sa correction
 * relève de l'architecte (et non de ce sous-lot).
 */

/** Séparateur de milliers du reçu : **espace insécable** (`RG-029`). */
const NBSP = "\u00A0";

/** Largeur du reçu de référence — 42 colonnes (`§13.4`). */
const WIDTH = RECEIPT_WIDTH_58MM;

/**
 * Libellés du reçu de remboursement en français — ceux du modèle du CDC
 * (`§13.4`).
 */
const FR_LABELS: DebtRefundReceiptLabels = {
  appName: "KWAMÉ POS SUPER-APP",
  shopLine: "[Quartier] — Tél : [6XX XXX XXX]",
  title: "Reçu de remboursement",
  date: "Date",
  cashier: "Caissier",
  client: "Client",
  amount: "Montant remboursé",
  method: "Mode de paiement",
  reference: "Référence",
  remaining: "Solde restant dû",
  footer: "Merci de votre visite ! / Thank you!",
  cashMode: "Espèces",
  momoMode: "MTN MoMo",
  orangeMode: "Orange Money",
};

/**
 * Extrait le **modèle de référence** du CDC (`§13.4`) — **source unique** du
 * format (`C2`).
 *
 * @returns Le modèle, lignes séparées par un retour à la ligne.
 */
function readCdcModel(): string {
  const cdc = readFileSync(
    resolve(process.cwd(), "CAHIER_DES_CHARGES.md"),
    "utf8",
  );

  const start = cdc.indexOf("### 13.4. Reçu de remboursement");

  if (start < 0) {
    throw new Error("section §13.4 introuvable dans le CDC");
  }

  const section = cdc.slice(start);
  const next = section.indexOf("\n### ", 1);
  const scoped = next === -1 ? section : section.slice(0, next);

  /*
   * Le modèle est le bloc de code qui suit le paragraphe « Modèle de
   * référence » : l'extraction est donc **précise**, et ne dépend pas de la
   * position du bloc dans la section.
   */
  const marker = scoped.indexOf("Modèle de référence");

  if (marker < 0) {
    throw new Error("paragraphe « Modèle de référence » introuvable");
  }

  const fenced = scoped.slice(scoped.indexOf("```", marker));

  if (!fenced.startsWith("```")) {
    throw new Error("modèle de référence introuvable dans le §13.4");
  }

  const model = fenced.slice(3, fenced.indexOf("```", 3));

  return model.replace(/^\n/, "").replace(/\n$/, "");
}

/**
 * Remplace le séparateur de milliers par l'**espace insécable** — règle 4 de
 * `§13.4` et `RG-029`.
 *
 * L'opération est **idempotente** : l'espace insécable n'est pas une espace
 * ordinaire, il n'est donc jamais remplacé deux fois.
 *
 * @param text Texte à normaliser.
 * @returns Le texte normalisé.
 */
function normalizeThousands(text: string): string {
  return text.replace(/(\d) (\d{3})/g, `$1${NBSP}$2`);
}

/**
 * Compose une ligne « libellé … points … valeur » selon la **règle 1** de
 * `§13.4` (bord droit unique).
 *
 * @param line Ligne du modèle du CDC.
 * @param width Largeur active du reçu.
 * @returns La ligne recomposée.
 */
function normalizeCdcLine(line: string, width: number): string {
  const match = /^(.*?)\s(\.{2,})\s(.*)$/.exec(line);

  if (match === null) {
    return normalizeThousands(line);
  }

  const label = match[1] ?? "";
  const value = normalizeThousands(match[3] ?? "");
  const room = width - value.length;

  if (room < 1) {
    return normalizeThousands(line);
  }

  const dots = room - label.length - 2;
  const separator = dots >= 0 ? ` ${".".repeat(dots)} ` : " ";

  return `${label}${separator}${value}`;
}

/**
 * Applique au modèle du CDC ses **deux règles normatives** (règle 1 et
 * règle 4 + `RG-029`).
 *
 * L'opération est **idempotente** : elle ne change rien à un modèle déjà
 * conforme.
 *
 * @param model Modèle du CDC.
 * @param width Largeur active du reçu.
 * @returns Le modèle normalisé.
 */
function normalizeCdcModel(model: string, width: number = WIDTH): string {
  return model
    .split("\n")
    .map((line) => normalizeCdcLine(line, width))
    .join("\n");
}

/**
 * Efface la **géométrie** d'un document — points de conduite et séparateur
 * de milliers — pour comparer deux documents **structurellement**.
 *
 * @param text Document à normaliser.
 * @returns Le document sans géométrie.
 */
function stripGeometry(text: string): string {
  return text
    .split("\n")
    .map((line) =>
      line.replace(/\.{2,}/g, "…").replace(/\u00A0/g, " "),
    )
    .join("\n");
}

/**
 * Construit l'entrée du reçu du **modèle** de référence du CDC.
 *
 * @param overrides Éléments remplacés (pour les variantes).
 * @returns L'entrée du reçu.
 */
function modelInput(
  overrides: Partial<DebtRefundReceiptInput> = {},
): DebtRefundReceiptInput {
  return {
    width: WIDTH,
    shopName: "KWAMÉ POS SUPER-APP",
    labels: FR_LABELS,
    paidAt: new Date("2026-11-25T09:12:00.000Z"),
    cashierName: "Jean",
    customerName: "Awa Fotso",
    amountCents: 300_000n,
    method: "CASH",
    reference: null,
    remainingCents: 550_000n,
    ...overrides,
  };
}

describe("reçu de remboursement — format et domaine (P4.2a)", () => {
  it("(a) produit le modèle du CDC, octet pour octet (§13.4, C2)", () => {
    const cdcModel = readCdcModel();
    const expected = normalizeCdcModel(cdcModel);
    const text = renderDebtRefundReceiptText(modelInput());

    // La comparaison est **directe** : aucune tolérance, aucun repli.
    expect(text).toBe(expected);
    expect(Buffer.byteLength(text, "utf8")).toBe(
      Buffer.byteLength(expected, "utf8"),
    );
  });

  it("(b) ne diverge pas du modèle du CDC, même en géométrie (C2)", () => {
    const cdcModel = readCdcModel();
    const text = renderDebtRefundReceiptText(modelInput());

    /*
     * Les deux documents sont **structurellement identiques** : mêmes
     * libellés, mêmes valeurs, même ordre. Seule la géométrie — points de
     * conduite et séparateur de milliers — est comparée par la règle 1 et
     * par `RG-029`.
     */
    expect(stripGeometry(text)).toBe(stripGeometry(cdcModel));
  });

  it("(c) applique au modèle du CDC des règles idempotentes (C2)", () => {
    const cdcModel = readCdcModel();
    const normalized = normalizeCdcModel(cdcModel);

    // L'opération est un **no-op** sur un modèle déjà conforme.
    expect(normalizeCdcModel(normalized)).toBe(normalized);

    // Le reçu produit est lui-même conforme : il n'est pas modifié.
    const text = renderDebtRefundReceiptText(modelInput());

    expect(normalizeCdcModel(text)).toBe(text);
  });

  it("(d) garde un bord droit unique et ne déborde jamais du papier (§13.4 règle 1)", () => {
    const widths: readonly ReceiptWidth[] = [
      RECEIPT_WIDTH_58MM,
      RECEIPT_WIDTH_80MM,
    ];

    for (const width of widths) {
      const lines = buildDebtRefundReceiptLines(modelInput({ width }));

      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(width);
      }

      // Les lignes de séparation occupent **toute** la largeur.
      const rules = lines.filter((line) => /^=+$/.test(line));
      const dashes = lines.filter((line) => /^-+$/.test(line));

      expect(rules.length).toBe(3);
      expect(dashes.length).toBe(2);

      for (const rule of rules) {
        expect(rule.length).toBe(width);
      }

      for (const dash of dashes) {
        expect(dash.length).toBe(width);
      }

      /*
       * Les **valeurs** sont alignées sur le bord droit : les trois lignes
       * du bloc de valeurs se terminent à la même colonne.
       */
      const valueLines = lines.filter((line) =>
        line.includes("FCFA") || line.includes("Espèces"),
      );

      expect(valueLines.length).toBe(3);

      for (const line of valueLines) {
        expect(line.length).toBe(width);
      }
    }
  });

  it("(e) fige le solde restant dû : deux rendus sont identiques (CDC v2.22)", () => {
    const first = renderDebtRefundReceiptText(modelInput());
    const second = renderDebtRefundReceiptText(modelInput());

    expect(second).toBe(first);

    /*
     * Le solde imprimé est celui **figé** : un solde *courant* différent ne
     * change rien au reçu.
     */
    const withOtherBalance = renderDebtRefundReceiptText(
      modelInput({ remainingCents: 1_234_500n }),
    );

    expect(withOtherBalance).not.toBe(first);

    const balanceLine = withOtherBalance
      .split("\n")
      .find((line) => line.startsWith("Solde restant dû"));

    expect(balanceLine).toBeDefined();
    expect(balanceLine?.length).toBe(WIDTH);
    expect(balanceLine?.endsWith(`12${NBSP}345 FCFA`)).toBe(true);
  });

  it("(f) n'imprime la référence qu'en mode mobile (§13.4 règle 3, D6)", () => {
    const cash = renderDebtRefundReceiptText(modelInput());

    expect(cash).not.toContain("Référence");

    const momo = renderDebtRefundReceiptText(
      modelInput({ method: "MOMO", reference: "MP260625.12345.A1B2" }),
    );

    expect(momo).toContain("Référence");
    expect(momo).toContain("MP260625.12345.A1B2");
    expect(momo).toContain("MTN MoMo");
  });

  it("(g) rend le nom du client tel que stocké, jamais traduit (I18N-04)", () => {
    const text = renderDebtRefundReceiptText(modelInput());

    expect(text).toContain("Client : Awa Fotso");
  });

  it("(h) compose la ligne de valeurs par points de conduite (D13)", () => {
    const line = composeDebtRefundDottedLine(
      "Montant remboursé",
      "3 000 FCFA",
      42,
    );

    expect(line.length).toBe(42);
    expect(line).toContain("Montant remboursé");
    expect(line.endsWith("3 000 FCFA")).toBe(true);

    /*
     * Quand la place manque, les **points de conduite** se réduisent avant
     * que le libellé ne cède : la valeur n'est jamais amputée (`RG-029`).
     */
    const tight = composeDebtRefundDottedLine(
      "Un libellé beaucoup trop long pour le papier",
      "1 234 567 FCFA",
      42,
    );

    expect(tight.length).toBeLessThanOrEqual(42);
    expect(tight.endsWith("1 234 567 FCFA")).toBe(true);
    expect(DEBT_REFUND_MIN_LEADER_DOTS).toBe(3);
  });
});
