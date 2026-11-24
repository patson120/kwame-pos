import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildReceiptBlocks,
  buildReceiptWhatsAppLink,
  composeReceiptDateCashierLine,
  formatReceiptAmount,
  formatReceiptDateTime,
  normalizeReceiptPhone,
  renderReceiptEscPos,
  renderReceiptText,
  RECEIPT_MIN_CASHIER_NAME_LENGTH,
  type ReceiptInput,
  type ReceiptLabels,
  type ReceiptWidth,
} from "@/lib/pos-receipt";

/**
 * Tests du **domaine pur** du reçu de vente — `FCT-407`, `I18N-03`,
 * `RG-029`, `§13.1`, `§13.2`, et les décisions `B1` à `B13` (sous-lot
 * `P3.8b`).
 *
 * ## La preuve centrale : le reçu produit est **identique** au modèle
 *
 * Le modèle `TEMPLATE_RECU.md` est la **source unique** du format : le test
 * rend le reçu du modèle (mêmes boutique, mêmes articles, mêmes montants,
 * mêmes points de fidélité) et le compare **octet pour octet** au fichier.
 *
 * ### La comparaison est **sans aucune tolérance**
 *
 * L'amendement `CDC v2.17` a aligné le format de référence sur `RG-029` :
 * les 9 séparateurs de milliers du modèle sont désormais des **espaces
 * insécables** (`U+00A0`), comme ceux du reçu produit. La comparaison est
 * donc **directe** — aucun repli, aucune exception, aucun écart toléré.
 *
 * La **seule** tolérance admise porte sur le **fichier** : le modèle se
 * termine par un retour à la ligne final, que le reçu produit n'a pas. Elle
 * porte donc sur le fichier, **pas** sur le format.
 */

/** Modèle de référence du reçu — `TEMPLATE_RECU.md`. */
const TEMPLATE_PATH = resolve(process.cwd(), "TEMPLATE_RECU.md");

/** Séparateur de milliers du reçu (espace insécable) — `RG-029`. */
const NBSP = "\u00A0";

/** Taille **attendue** du reçu du modèle, en octets UTF-8. */
const MODEL_RECEIPT_BYTES = 783;

/** Nombre **attendu** de lignes du reçu du modèle. */
const MODEL_RECEIPT_LINES = 19;

/**
 * Cas de file pour les contours de la règle de troncature.
 */
interface QueueCase {
  /** Quantité affichée. */
  readonly quantity: string;
  /** Prix unitaire, en centimes. */
  readonly unit: bigint;
  /** Total brut de la ligne, en centimes. */
  readonly total: bigint;
}

/**
 * Extrait le **marqueur** porté par une ligne de reçu — `B5`.
 *
 * Le marqueur est le seul groupe de parenthèses de la ligne : la queue
 * (`q x PU = total`) n'en contient pas.
 *
 * @param line Ligne de reçu.
 * @returns Le marqueur, parenthèses comprises, ou `null` s'il est absent.
 */
function extractMarker(line: string): string | null {
  const match = /\(([^()]*)\)/.exec(line);

  return match === null ? null : match[0];
}

/**
 * Vérifie qu'un marqueur est **présent** sur une ligne — jamais écarté.
 *
 * Le marqueur est **entier** ou **tronqué** : dans les deux cas il reste
 * entre parenthèses, et le texte tronqué est un **préfixe** du marqueur
 * complet (l'ellipse remplace le caractère perdu).
 *
 * @param line Ligne de reçu.
 * @param fullMarker Marqueur complet attendu.
 */
function expectMarkerPresent(line: string, fullMarker: string): void {
  const found = extractMarker(line);

  expect(found).not.toBeNull();

  const fullInner = fullMarker.slice(1, -1);
  const foundInner = (found ?? "").slice(1, -1);

  if (foundInner.endsWith("…")) {
    expect(fullInner.startsWith(foundInner.slice(0, -1))).toBe(true);
    expect(foundInner.length).toBeGreaterThanOrEqual(1);

    return;
  }

  expect(foundInner).toBe(fullInner);
}

/**
 * Compose une ligne d'article isolément — contours de la règle de
 * troncature.
 *
 * @param name Nom du produit.
 * @param marker Marqueur rendu (ou `""`).
 * @param quantityLabel Quantité affichée.
 * @param unitPriceCents Prix unitaire, en centimes.
 * @param grossTotalCents Total brut de la ligne, en centimes.
 * @param width Largeur du reçu (42 ou 48 colonnes).
 * @returns La ligne rendue et la queue qu'elle porte.
 */
function composeLine(
  name: string,
  marker: string,
  quantityLabel: string,
  unitPriceCents: bigint,
  grossTotalCents: bigint,
  width: ReceiptWidth = 42,
): { readonly line: string; readonly tail: string } {
  const tail = `${quantityLabel} x ${formatReceiptAmount(unitPriceCents, { withCurrency: false })} = ${formatReceiptAmount(grossTotalCents, { withCurrency: false })}`;

  /*
   * Le marqueur « crédit » vient du **plan de paiement** : la ligne est
   * créditée dès que la vente porte une ligne de crédit qui la couvre.
   */
  const credited = marker === "(Crédit)";

  const line =
    renderReceiptText(
      modelInput({
        width,
        lines: [
          {
            name,
            quantityLabel,
            unitPriceCents,
            grossTotalCents,
            netTotalCents: grossTotalCents,
            isWholesale: marker === "(Prix gros)",
            detailPriceAuthorized: marker === "(Prix détail autorisé)",
          },
        ],
        subTotalCents: grossTotalCents,
        discountCents: 0n,
        totalCents: grossTotalCents,
        payments: [
          {
            method: credited ? "CREDIT" : "CASH",
            amountCents: grossTotalCents,
          },
        ],
        changeCents: 0n,
        loyaltyPointsEarned: 0,
      }),
    ).split("\n")[7] ?? "";

  return { line, tail };
}

/** Libellés du reçu en français — ceux du modèle `TEMPLATE_RECU.md`. */
const FRENCH_LABELS: ReceiptLabels = {
  appName: "KWAMÉ POS SUPER-APP",
  shopLine: "[Quartier] — Tél : [6XX XXX XXX]",
  ticket: "Ticket",
  date: "Date",
  cashier: "Caissier",
  subtotal: "Sous-total",
  discount: "Remise",
  total: "TOTAL",
  payment: "Paiement",
  change: "Rendu",
  loyalty: "Points fidélité",
  loyaltyTotal: "Total : 47",
  wholesalePrice: "Prix gros",
  detailPrice: "Prix détail autorisé",
  creditMarker: "Crédit",
  footer: "Merci de votre visite ! / Thank you!",
  cashMode: "Cash",
  momoMode: "MTN MoMo",
  orangeMode: "Orange Money",
  creditMode: "Crédit",
};

/** Libellés du reçu en anglais. */
const ENGLISH_LABELS: ReceiptLabels = {
  appName: "KWAMÉ POS SUPER-APP",
  shopLine: "[Quartier] — Tél : [6XX XXX XXX]",
  ticket: "Ticket",
  date: "Date",
  cashier: "Cashier",
  subtotal: "Subtotal",
  discount: "Discount",
  total: "TOTAL",
  payment: "Payment",
  change: "Change",
  loyalty: "Loyalty points",
  loyaltyTotal: "Total: 47",
  wholesalePrice: "Wholesale price",
  detailPrice: "Authorized retail price",
  creditMarker: "Credit",
  footer: "Merci de votre visite ! / Thank you!",
  cashMode: "Cash",
  momoMode: "MTN MoMo",
  orangeMode: "Orange Money",
  creditMode: "Credit",
};

/**
 * Construit l'entrée du reçu du **modèle** `TEMPLATE_RECU.md`.
 *
 * @param overrides Surcharges de l'entrée (largeur, libellés…).
 * @returns L'entrée du modèle.
 */
function modelInput(overrides: Partial<ReceiptInput> = {}): ReceiptInput {
  return {
    width: 42,
    shopName: "KWAMÉ POS SUPER-APP",
    labels: FRENCH_LABELS,
    invoiceNo: "REC-20250601-0042",
    // 01/06/2025 18:34 sur le fuseau de la boutique (UTC+01:00).
    soldAt: new Date("2025-06-01T17:34:00.000Z"),
    cashierName: "Marie",
    lines: [
      {
        name: "Riz Dinor 5kg",
        quantityLabel: "2",
        unitPriceCents: 380_000n,
        grossTotalCents: 760_000n,
        netTotalCents: 760_000n,
        isWholesale: false,
        detailPriceAuthorized: false,
      },
      {
        name: "Huile 1L",
        quantityLabel: "1",
        unitPriceCents: 110_000n,
        grossTotalCents: 110_000n,
        netTotalCents: 110_000n,
        isWholesale: false,
        detailPriceAuthorized: false,
      },
      {
        name: "Lait Nido",
        quantityLabel: "10",
        unitPriceCents: 32_000n,
        grossTotalCents: 320_000n,
        netTotalCents: 320_000n,
        isWholesale: true,
        detailPriceAuthorized: false,
      },
    ],
    subTotalCents: 1_190_000n,
    discountCents: 40_000n,
    totalCents: 1_150_000n,
    payments: [{ method: "CASH", amountCents: 1_500_000n }],
    changeCents: 350_000n,
    loyaltyPointsEarned: 11,
    /*
     * Le solde est celui **figé sur la vente** (`CDC v2.18`) : il ne bouge
     * plus, même si le client est crédité depuis par une autre vente.
     */
    customerLoyaltyPoints: 47,
    ...overrides,
  };
}

describe("Reçu de vente — domaine pur (P3.8b)", () => {
  it("(a) rend le reçu du modèle, identique octet pour octet à TEMPLATE_RECU.md", () => {
    const file = readFileSync(TEMPLATE_PATH, "utf8");
    const template = file.replace(/\n$/, "");
    const rendered = renderReceiptText(modelInput());

    /*
     * Le modèle est la **source unique** du format : le reçu produit lui est
     * identique, caractère par caractère — **sans aucune tolérance**.
     */
    expect(rendered).toBe(template);

    /*
     * La **seule** tolérance porte sur le **fichier** : le modèle se termine
     * par un retour à la ligne final, que le reçu produit n'a pas.
     */
    expect(file).toBe(`${rendered}\n`);

    // La taille et la structure attendues sont **figées** : toute dérive est visible.
    expect(Buffer.byteLength(rendered, "utf8")).toBe(MODEL_RECEIPT_BYTES);
    expect(rendered.split("\n")).toHaveLength(MODEL_RECEIPT_LINES);
  });

  it("(b) respecte la géométrie du modèle : 42 colonnes, points de conduite", () => {
    const blocks = buildReceiptBlocks(modelInput());
    const lines = renderReceiptText(modelInput()).split("\n");

    expect(lines).toHaveLength(19);

    // Les séparateurs font 42 tirets ou 42 « = » (`§13.1` règle 5).
    expect(lines[0]).toBe("=".repeat(42));
    expect(lines[6]).toBe("-".repeat(42));
    expect(lines[10]).toBe("-".repeat(42));
    expect(lines[16]).toBe("-".repeat(42));
    expect(lines[18]).toBe("=".repeat(42));

    // Les lignes de points de conduite occupent **toute** la largeur.
    expect(lines[7]?.length).toBe(42);
    expect(lines[11]?.length).toBe(42);
    expect(lines[12]?.length).toBe(42);
    expect(lines[13]?.length).toBe(42);

    // Les lignes alignées à gauche ne portent **aucun** remplissage.
    expect(lines[4]).toBe("Ticket : REC-20250601-0042");
    expect(lines[5]).toBe("Date : 01/06/2025 18:34 | Caissier : Marie");
    expect(lines[14]).toBe(
      `Paiement : Cash 15${NBSP}000 | Rendu : 3${NBSP}500`,
    );
    expect(lines[15]).toBe("Points fidélité : +11 (Total : 47)");

    // Les lignes centrées le sont par un remplissage **à gauche** (`B1`).
    expect(lines[1]).toBe("           KWAMÉ POS SUPER-APP");
    expect(lines[2]).toBe("     [Quartier] — Tél : [6XX XXX XXX]");
    expect(lines[17]).toBe("   Merci de votre visite ! / Thank you!");

    // Le bloc `total` est le seul à porter la double taille (`B11`).
    expect(blocks.filter((block) => block.kind === "total")).toHaveLength(1);
  });

  it("(c) rend le reçu en 48 colonnes (80 mm) sans changer la structure", () => {
    const text = renderReceiptText(modelInput({ width: 48 }));
    const lines = text.split("\n");

    expect(lines).toHaveLength(19);
    expect(lines[0]).toBe("=".repeat(48));
    expect(lines[6]).toBe("-".repeat(48));
    expect(lines[11]?.length).toBe(48);
    expect(lines[13]?.length).toBe(48);

    // Le pied de page reste centré sur la nouvelle largeur.
    expect(lines[17]).toBe(
      " ".repeat(
        Math.floor((48 - "Merci de votre visite ! / Thank you!".length) / 2),
      ) + "Merci de votre visite ! / Thank you!",
    );
  });

  it("(d) affiche le marqueur « Prix gros » entre parenthèses (RG-008, B5)", () => {
    const lines = renderReceiptText(modelInput()).split("\n");

    expect(lines[9]).toBe(`Lait Nido (Prix gros) ... 10 x 320 = 3${NBSP}200`);
  });

  it("(e) marque les lignes dérogées et les lignes créditées (B5)", () => {
    const credited = renderReceiptText(
      modelInput({
        lines: [
          {
            name: "Riz",
            quantityLabel: "2",
            unitPriceCents: 380_000n,
            grossTotalCents: 760_000n,
            netTotalCents: 760_000n,
            isWholesale: false,
            detailPriceAuthorized: false,
          },
          {
            name: "Huile",
            quantityLabel: "1",
            unitPriceCents: 110_000n,
            grossTotalCents: 110_000n,
            netTotalCents: 110_000n,
            isWholesale: false,
            detailPriceAuthorized: true,
          },
        ],
        subTotalCents: 870_000n,
        discountCents: 0n,
        totalCents: 870_000n,
        payments: [
          { method: "CREDIT", amountCents: 760_000n },
          { method: "CASH", amountCents: 110_000n },
        ],
        changeCents: 0n,
        loyaltyPointsEarned: 0,
        customerLoyaltyPoints: 47,
      }),
    ).split("\n");

    /*
     * La première ligne est créditée : elle porte le marqueur « crédit », et
     * son nom n'est **pas** tronqué — le marqueur tient avec 3 points de
     * conduite.
     */
    expect(credited[7]).toBe(
      `Riz (Crédit) ........... 2 x 3${NBSP}800 = 7${NBSP}600`,
    );

    /*
     * La seconde est dérogée au prix de détail : le marqueur **prime** sur
     * le nom **et** sur les points de conduite (règle 3 de `§13.1`,
     * arbitrage de l'architecte) — le nom est sacrifié, les points de
     * conduite descendent (3 → 1), et le marqueur reste **entier**.
     */
    expect(credited[8]).toBe(
      `(Prix détail autorisé) . 1 x 1${NBSP}100 = 1${NBSP}100`,
    );
    expect(credited[8]?.length).toBe(42);

    // Le marqueur reste **présent** : la ligne n'est jamais muette.
    expectMarkerPresent(credited[8] ?? "", "(Prix détail autorisé)");

    // Le plan de paiement est énuméré dans l'ordre du plan.
    expect(credited[13]).toBe(
      `Paiement : Crédit 7${NBSP}600 | Cash 1${NBSP}100`,
    );
  });

  it("(e ter) base la répartition du crédit sur la part RÉELLE de la ligne (B5)", () => {
    /*
     * ## Le cas
     *
     * La première ligne porte une **remise de ligne** : son montant **brut**
     * (affiché) vaut 1 000, mais sa part **réelle** dans le total n'est que de
     * 400. Le crédit de la vente (500) ne peut donc pas être absorbé par la
     * seule première ligne : il déborde sur la seconde, qui porte elle aussi
     * le marqueur « crédit ».
     *
     * Une répartition fondée sur le montant **brut** aurait marqué la seule
     * première ligne — elle lui aurait attribué un crédit **supérieur** à sa
     * contribution réelle au total de la vente.
     *
     * ## La ligne intégralement remisée
     *
     * La troisième ligne est intégralement remisée : sa part réelle est
     * **nulle**. Elle ne peut donc absorber **aucun** crédit : elle reste
     * sans marqueur.
     */
    const lines = renderReceiptText(
      modelInput({
        lines: [
          {
            name: "Riz",
            quantityLabel: "1",
            unitPriceCents: 100_000n,
            grossTotalCents: 100_000n,
            netTotalCents: 40_000n,
            isWholesale: false,
            detailPriceAuthorized: false,
          },
          {
            name: "Huile",
            quantityLabel: "1",
            unitPriceCents: 100_000n,
            grossTotalCents: 100_000n,
            netTotalCents: 100_000n,
            isWholesale: false,
            detailPriceAuthorized: false,
          },
          {
            name: "Sucre",
            quantityLabel: "1",
            unitPriceCents: 100_000n,
            grossTotalCents: 100_000n,
            netTotalCents: 0n,
            isWholesale: false,
            detailPriceAuthorized: false,
          },
        ],
        subTotalCents: 300_000n,
        discountCents: 160_000n,
        totalCents: 140_000n,
        payments: [
          { method: "CREDIT", amountCents: 50_000n },
          { method: "CASH", amountCents: 90_000n },
        ],
        changeCents: 0n,
        loyaltyPointsEarned: 0,
      }),
    ).split("\n");

    // La première ligne absorbe sa part réelle : elle est créditée.
    expect(lines[7]).toContain("(Crédit)");

    // Le crédit déborde sur la seconde : elle est créditée elle aussi.
    expect(lines[8]).toContain("(Crédit)");

    // La ligne intégralement remisée n'absorbe aucun crédit.
    expect(lines[9]).not.toContain("(Crédit)");
  });

  it("(e bis) conserve le marqueur « Prix détail autorisé » ENTIER quand le nom est sacrifié (B3, B5)", () => {
    /*
     * ## L'ordre de sacrifice
     *
     * 1. le **nom** est tronqué (avec `…`) pour que le **marqueur entier**
     *    tienne ;
     * 2. si le nom est **entièrement sacrifié** (plus une seule place pour
     *    lui) et que le marqueur entier ne tient toujours pas : les **points
     *    de conduite** descendent de 3 à 0, puis la **séparation** passe de
     *    deux espaces à un seul ;
     * 3. **ensuite seulement**, le marqueur est **tronqué** (`…`) — il n'est
     *    **jamais** supprimé ;
     * 4. la **queue** n'est **jamais** tronquée ;
     * 5. si même un marqueur **minimal** ne tient pas, la ligne est rendue
     *    **valeur seule**.
     *
     * ## Le cas
     *
     * Nom de **21 caractères** + marqueur `(Prix détail autorisé)` +
     * queue de **16 caractères** : le nom n'a plus une seule place pour
     * lui, mais le marqueur **entier** tient encore (22 caractères pour 25
     * disponibles) — il est donc **conservé**, et ce sont les points de
     * conduite qui cèdent (3 → 2).
     */
    const worst = renderReceiptText(
      modelInput({
        lines: [
          {
            name: "Lait Nido grand format",
            quantityLabel: "10",
            unitPriceCents: 35_000n,
            grossTotalCents: 350_000n,
            netTotalCents: 350_000n,
            isWholesale: false,
            detailPriceAuthorized: true,
          },
        ],
        subTotalCents: 350_000n,
        discountCents: 0n,
        totalCents: 350_000n,
        payments: [{ method: "CASH", amountCents: 350_000n }],
        changeCents: 0n,
        loyaltyPointsEarned: 0,
      }),
    ).split("\n");

    expect(worst[7]).toBe(
      `(Prix détail autorisé) .. 10 x 350 = 3${NBSP}500`,
    );
    expect(worst[7]?.length).toBe(42);

    /*
     * Le marqueur est **entier** — il n'a été ni tronqué, ni écarté : le
     * contrôleur du ticket voit « Prix détail autorisé » en toutes lettres.
     */
    expect(worst[7]).toContain("(Prix détail autorisé)");
    expect(worst[7]).not.toContain("…");
    expectMarkerPresent(worst[7] ?? "", "(Prix détail autorisé)");
  });

  it("(e bis bis) fait passer le marqueur ENTIER avant les points de conduite (arbitrage de l'architecte, B5)", () => {
    /*
     * ## Le cas de référence de l'arbitrage
     *
     * `Huile` + `(Prix détail autorisé)` + une queue de **17 caractères** :
     * il reste 25 colonnes pour le libellé et son séparateur. Le nom n'a
     * plus une seule place pour lui, mais le marqueur **entier** (22
     * caractères) tient encore dans `room − 1` (24) : il est donc
     * **conservé**, et ce sont les **points de conduite** qui cèdent
     * (3 → 1, puis la séparation 2 → 1).
     *
     * Un marqueur **entier** « (Prix détail autorisé) » est **préférable** à
     * un marqueur tronqué « (Prix détail autor…) » : le marqueur porte une
     * information exigible (`RG-008`, règle 3 de `§13.1`, `RG-015`,
     * `RG-019`), les points de conduite ne sont qu'un ornement.
     */
    const { line, tail } = composeLine(
      "Huile",
      "(Prix détail autorisé)",
      "1",
      110_000n,
      110_000n,
    );

    expect(tail.length).toBe(17);
    expect(line).toBe(`(Prix détail autorisé) . ${tail}`);
    expect(line.length).toBe(42);

    // Le marqueur est **entier** : il n'a été ni tronqué, ni écarté.
    expect(line).toContain("(Prix détail autorisé)");
    expect(line).not.toContain("…");

    // Les points de conduite ont cédé : il n'en reste qu'un.
    expect(line).toContain(") . ");
  });

  it("(e ter) ne coupe jamais la queue et conserve le marqueur, même sur une queue exceptionnellement longue (B5)", () => {
    /*
     * ## Une queue **exceptionnellement longue**
     *
     * La queue occupe 32 caractères : il ne reste que 10 pour le libellé et
     * son séparateur. Le marqueur **entier** (22 caractères) **ne peut pas**
     * y cohabiter : il est donc **tronqué** (jamais écarté) sur la place d'un
     * seul caractère séparateur, et la queue, **jamais** amputée : les
     * montants sont intangibles.
     */
    const long = renderReceiptText(
      modelInput({
        lines: [
          {
            name: "Ciment 25 kg",
            quantityLabel: "12,5",
            unitPriceCents: 12_345_678_800n,
            grossTotalCents: 15_432_097_500n,
            netTotalCents: 15_432_097_500n,
            isWholesale: false,
            detailPriceAuthorized: true,
          },
        ],
        subTotalCents: 15_432_097_500n,
        discountCents: 0n,
        totalCents: 15_432_097_500n,
        payments: [{ method: "CASH", amountCents: 15_432_097_500n }],
        changeCents: 0n,
        loyaltyPointsEarned: 0,
      }),
    ).split("\n");

    expect(long[7]).toBe(
      `(Prix d…) 12,5 x 123${NBSP}456${NBSP}788 = 154${NBSP}320${NBSP}975`,
    );
    expect(long[7]?.length).toBe(42);

    // La queue n'est **jamais** amputée : les montants sont intangibles.
    expect(long[7]).toContain(`12,5 x 123${NBSP}456${NBSP}788`);

    // Le marqueur est **présent**, tronqué — il n'a pas été écarté.
    expectMarkerPresent(long[7] ?? "", "(Prix détail autorisé)");
  });

  it("(e quater) ne déborde jamais du papier et n'écarte jamais un marqueur (B2, B3, B5)", () => {
    const markers = ["(Prix gros)", "(Crédit)", "(Prix détail autorisé)"] as const;
    const names = ["Lait Nido", "Lait Nido grand format", "C"] as const;
    const queues: readonly QueueCase[] = [
      { quantity: "1", unit: 35_000n, total: 35_000n },
      { quantity: "10", unit: 350_000n, total: 3_500_000n },
      { quantity: "12,5", unit: 1_250_000n, total: 15_625_000n },
      { quantity: "12,5", unit: 12_345_678_800n, total: 15_432_097_500n },
    ];

    for (const width of [42, 48] as const) {
      for (const marker of markers) {
        for (const name of names) {
          for (const queue of queues) {
            const { line, tail } = composeLine(
              name,
              marker,
              queue.quantity,
              queue.unit,
              queue.total,
              width,
            );

            /*
             * L'**invariant** du rendu : aucune ligne imprimée ne dépasse la
             * largeur du papier (règle 2 de `§13.1` — bord droit unique).
             */
            expect(line.length).toBeLessThanOrEqual(width);

            // La queue n'est **jamais** tronquée.
            expect(line).toContain(tail);

            /*
             * Le marqueur n'est **jamais écarté** : il est entier, ou tronqué
             * — mais **présent**, entre parenthèses.
             */
            expectMarkerPresent(line, marker);

            /*
             * Et le marqueur **entier** est préféré à toute troncature :
             * dès qu'il tient dans `room − 1` — la place d'**un** caractère
             * séparateur — il est rendu **en toutes lettres**.
             */
            if (marker.length <= width - tail.length - 1) {
              expect(line).toContain(marker);
            }
          }
        }
      }
    }
  });

  it("(e quinquies) conserve le marqueur dès qu'il tient sur le papier (B5)", () => {
    const markers = ["(Prix gros)", "(Crédit)", "(Prix détail autorisé)"] as const;

    for (const marker of markers) {
      for (const name of ["Lait Nido", "Huile 1L"]) {
        const { line } = composeLine(name, marker, "1", 11_000n, 11_000n);

        // La queue est courte : le marqueur tient — il est donc **conservé**.
        expect(line).toContain(marker);
        expect(line.length).toBe(42);
      }
    }
  });

  it("(e sexies) conserve le marqueur « Prix gros » entier quand le nom est long (RG-008, B5)", () => {
    /*
     * Le nom est **long** : il est tronqué (`…`) pour faire tenir le
     * marqueur **entier** — la règle 3 de `§13.1` (« le libellé `Prix gros`
     * est affiché entre parenthèses après le nom du produit ») est donc
     * respectée à la lettre.
     */
    const { line, tail } = composeLine(
      "Riz parfumé premium du terroir de la vallée du fleuve",
      "(Prix gros)",
      "2",
      380_000n,
      760_000n,
    );

    expect(line.length).toBe(42);
    expect(line).toContain("(Prix gros)");
    expect(line).toContain("…");
    expect(line).toContain(tail);

    // Les trois points de conduite minimum sont respectés.
    expect(line).toContain(" ... ");
  });

  it("(e septies) conserve le marqueur « Crédit » entier quand le nom est long (RG-015, RG-019, B5)", () => {
    /*
     * Le caractère crédité de la vente doit rester **lisible** sur le reçu :
     * le marqueur « Crédit » est **entier**, seul le nom est tronqué.
     */
    const { line, tail } = composeLine(
      "Riz parfumé premium du terroir de la vallée du fleuve",
      "(Crédit)",
      "2",
      380_000n,
      760_000n,
    );

    expect(line.length).toBe(42);
    expect(line).toContain("(Crédit)");
    expect(line).toContain("…");
    expect(line).toContain(tail);
    expect(line).toContain(" ... ");
  });

  it("(e octies) tronque le marqueur « Prix détail autorisé » au lieu de l'écarter (CDC v2.13, B5)", () => {
    /*
     * La **dérogation** au prix de détail doit rester traçable **sur le reçu
     * imprimé** (`SUIVI.md` #64) : le marqueur est **tronqué** — il reste
     * entre parenthèses et suffixé d'une ellipse — mais il est **présent**.
     *
     * La troncature intervient **après** la réduction des points de conduite :
     * le marqueur occupe donc toute la place restante (la place d'**un**
     * seul caractère séparateur), et il est **plus long** qu'il ne l'était
     * lorsque la cible de troncature était `room − 5`.
     */
    const { line, tail } = composeLine(
      "Riz parfumé premium du terroir de la vallée du fleuve",
      "(Prix détail autorisé)",
      "12,5",
      350_000n,
      4_375_000n,
    );

    expect(line.length).toBe(42);
    expect(line).toContain(tail);
    expectMarkerPresent(line, "(Prix détail autorisé)");

    // Le marqueur tronqué reste **entre parenthèses** et **suffixé d'ellipse**.
    expect(line).toMatch(/\(Prix détail [^)]*…\)/);

    // La cible de troncature est `room − 1` : le marqueur est amputé au strict minimum.
    expect(line).toBe(`(Prix détail autor…) ${tail}`);
  });

  it("(e nonies) ne supprime jamais le marqueur : il est entier ou tronqué (B5)", () => {
    const markers = ["(Prix gros)", "(Crédit)", "(Prix détail autorisé)"] as const;
    const names = [
      "Lait Nido",
      "Riz parfumé premium du terroir de la vallée du fleuve",
      "Ciment 25 kg",
      "X",
    ] as const;
    const queues: readonly QueueCase[] = [
      { quantity: "1", unit: 11_000n, total: 11_000n },
      { quantity: "2", unit: 380_000n, total: 760_000n },
      { quantity: "10", unit: 350_000n, total: 3_500_000n },
      { quantity: "12,5", unit: 1_250_000n, total: 15_625_000n },
      { quantity: "12,5", unit: 12_345_678_800n, total: 15_432_097_500n },
    ];

    for (const width of [42, 48] as const) {
      for (const marker of markers) {
        for (const name of names) {
          for (const queue of queues) {
            const { line, tail } = composeLine(
              name,
              marker,
              queue.quantity,
              queue.unit,
              queue.total,
              width,
            );

            /*
             * **Aucun** cas où le marqueur disparaît : la ligne porte toujours
             * un groupe de parenthèses — le marqueur, entier ou tronqué.
             */
            expect(extractMarker(line)).not.toBeNull();
            expectMarkerPresent(line, marker);
            expect(line.length).toBeLessThanOrEqual(width);

            /*
             * Le marqueur **entier** prime sur les points de conduite :
             * dès qu'il tient dans `room − 1`, il est rendu en toutes
             * lettres.
             */
            if (marker.length <= width - tail.length - 1) {
              expect(line).toContain(marker);
            }
          }
        }
      }
    }
  });

  it("(e decies) rend le marqueur minimal quand la place manque, et la valeur seule au-delà (B2, B5)", () => {
    /*
     * ## La queue **extrêmement** longue
     *
     * La queue occupe 38 caractères : il ne reste que 4 pour le libellé et
     * son séparateur. Le marqueur **minimal** (`(…)` — 3 caractères) tient
     * encore : il est donc rendu sous cette forme, et la ligne reste
     * traçable.
     */
    const minimal = renderReceiptText(
      modelInput({
        lines: [
          {
            name: "Ciment 25 kg",
            quantityLabel: "12,5",
            unitPriceCents: 12_345_678_901_200n,
            grossTotalCents: 154_320_987_600n,
            netTotalCents: 154_320_987_600n,
            isWholesale: false,
            detailPriceAuthorized: true,
          },
        ],
        subTotalCents: 154_320_987_600n,
        discountCents: 0n,
        totalCents: 154_320_987_600n,
        payments: [{ method: "CASH", amountCents: 154_320_987_600n }],
        changeCents: 0n,
        loyaltyPointsEarned: 0,
      }),
    ).split("\n");

    expect(minimal[7]).toBe(
      `(…) 12,5 x 123${NBSP}456${NBSP}789${NBSP}012 = 1${NBSP}543${NBSP}209${NBSP}876`,
    );
    expect(minimal[7]?.length).toBe(42);
    expect(minimal[7]).toContain("(…)");

    /*
     * ## La queue **dégénérée**
     *
     * La queue occupe 39 caractères : il ne reste que 3 — pas même la place
     * du marqueur minimal **et** d'un séparateur. La **géométrie** du papier
     * passe alors avant le libellé (règle 2 de `§13.1`) : la ligne porte la
     * valeur seule. Le cas est **inatteignable** en pratique.
     */
    const degenerate = renderReceiptText(
      modelInput({
        lines: [
          {
            name: "Ciment 25 kg",
            quantityLabel: "12,5",
            unitPriceCents: 12_345_678_901_200n,
            grossTotalCents: 1_543_209_876_000n,
            netTotalCents: 1_543_209_876_000n,
            isWholesale: false,
            detailPriceAuthorized: true,
          },
        ],
        subTotalCents: 1_543_209_876_000n,
        discountCents: 0n,
        totalCents: 1_543_209_876_000n,
        payments: [{ method: "CASH", amountCents: 1_543_209_876_000n }],
        changeCents: 0n,
        loyaltyPointsEarned: 0,
      }),
    ).split("\n");

    expect(degenerate[7]).toBe(
      `12,5 x 123${NBSP}456${NBSP}789${NBSP}012 = 15${NBSP}432${NBSP}098${NBSP}760`,
    );
    expect(degenerate[7]?.length).toBeLessThanOrEqual(42);
  });

  it("(e undecies) n'écarte le marqueur que dans le cas dégénéré où la place manque (B2, B5)", () => {
    /*
     * ## L'invariant énoncé
     *
     * Dès que la place disponible (`largeur − queue`) permet le marqueur
     * **minimal** (`(…)`, 3 caractères) **et** son séparateur (1 caractère),
     * la ligne porte **toujours** le marqueur — entier ou tronqué. Le marqueur
     * ne disparaît que dans le cas **dégénéré** où la queue occupe presque
     * tout le papier : la **géométrie** passe alors avant le libellé
     * (règle 2 de `§13.1`), et l'étape 5 de l'ordre de sacrifice s'applique.
     */
    const markers = ["(Prix gros)", "(Crédit)", "(Prix détail autorisé)"] as const;
    const names = [
      "X",
      "Lait Nido",
      "Riz parfumé premium du terroir de la vallée du fleuve",
      "Ciment 25 kg",
    ] as const;
    const queues: readonly QueueCase[] = [
      { quantity: "1", unit: 11_000n, total: 11_000n },
      { quantity: "2", unit: 380_000n, total: 760_000n },
      { quantity: "12,5", unit: 12_345_678_901_200n, total: 37_037_036_703_600n },
      { quantity: "1", unit: 1_234_567_890_123_456n, total: 3_703_703_670_370_368n },
    ];

    for (const width of [42, 48] as const) {
      for (const marker of markers) {
        for (const name of names) {
          for (const queue of queues) {
            const { line, tail } = composeLine(
              name,
              marker,
              queue.quantity,
              queue.unit,
              queue.total,
              width,
            );

            const room = width - tail.length;

            /*
             * La queue n'est **jamais** amputée **tant qu'elle tient sur le
             * papier** : les montants sont intangibles (`RG-029`).
             *
             * Au-delà — montants hors du schéma `Decimal(12, 2)` de `§12`,
             * donc **inatteignables** en production — c'est la **géométrie**
             * qui passe avant tout : la ligne est tronquée sur son bord
             * droit (règle 2 de `§13.1`).
             */
            if (tail.length <= width) {
              expect(line).toContain(tail);
            }

            if (room >= 4) {
              /*
               * La place suffit : le marqueur est **présent** — il n'est
               * jamais écarté, seulement tronqué.
               */
              expect(extractMarker(line)).not.toBeNull();
              expectMarkerPresent(line, marker);

              // La ligne ne **dépasse jamais** le papier.
              expect(line.length).toBeLessThanOrEqual(width);

              /*
               * Et le marqueur **entier** prime sur les points de conduite :
               * dès qu'il tient dans `room − 1`, il est rendu en toutes
               * lettres.
               */
              if (marker.length <= room - 1) {
                expect(line).toContain(marker);
              }
            } else {
              /*
               * Cas dégénéré : la place est insuffisante — la ligne porte la
               * valeur seule (la géométrie passe avant le libellé).
               */
              if (tail.length <= width) {
                expect(line).toBe(tail);
              } else {
                /*
                 * La valeur seule **déborde** du papier : la **géométrie**
                 * passe alors avant le contenu — la ligne est tronquée sur
                 * son **bord droit** et ne peut plus mesurer plus que la
                 * largeur active.
                 */
                expect(line.length).toBe(width);
                expect(line.endsWith("…")).toBe(true);
              }
            }
          }
        }
      }
    }
  });

  it("(f) n'imprime la ligne de fidélité que si la vente a produit des points (B6)", () => {
    const withoutPoints = renderReceiptText(
      modelInput({ loyaltyPointsEarned: 0, customerLoyaltyPoints: 47 }),
    ).split("\n");

    expect(withoutPoints).toHaveLength(18);
    expect(
      withoutPoints.some((line) => line.includes("Points fidélité")),
    ).toBe(false);

    const withPoints = renderReceiptText(modelInput()).split("\n");

    expect(withPoints[15]).toBe("Points fidélité : +11 (Total : 47)");
  });

  it("(f ter) n'affiche AUCUN solde quand la vente n'en porte pas de figé (CDC v2.18)", () => {
    /*
     * ## L'invariant
     *
     * Le solde de fidélité est un fait **constaté à la vente** : il est
     * **figé** sur la vente (`CDC v2.18`). Une vente qui ne porte **aucun**
     * solde figé affiche donc les seuls points gagnés — **sans** la
     * parenthèse du solde.
     *
     * Aucun solde n'est **reconstitué** ni relu « en direct » chez le client
     * en repli : le reçu resterait alors différent de lui-même.
     */
    const lines = renderReceiptText(
      modelInput({ customerLoyaltyPoints: null }),
    ).split("\n");

    expect(lines).toHaveLength(19);
    expect(lines[15]).toBe("Points fidélité : +11");
    expect(lines[15]).not.toContain("Total");
  });

  it("(f quater) n'affiche aucun solde quand le libellé de solde est absent (CDC v2.18)", () => {
    /*
     * Le serveur ne résout le libellé du solde que s'il existe un solde
     * **figé** : son absence ne peut donc pas produire une parenthèse
     * vide — ni un solde de repli.
     */
    const labels: ReceiptLabels = { ...FRENCH_LABELS, loyaltyTotal: null };

    const lines = renderReceiptText(
      modelInput({ labels, customerLoyaltyPoints: null }),
    ).split("\n");

    expect(lines[15]).toBe("Points fidélité : +11");
  });

  it("(g) tronque un nom trop long en conservant trois points de conduite (B3)", () => {
    const longName = "Riz parfumé premium du terroir de la vallée du fleuve";
    const lines = renderReceiptText(
      modelInput({
        lines: [
          {
            name: longName,
            quantityLabel: "2",
            unitPriceCents: 380_000n,
            grossTotalCents: 760_000n,
            netTotalCents: 760_000n,
            isWholesale: false,
            detailPriceAuthorized: false,
          },
        ],
        subTotalCents: 760_000n,
        discountCents: 0n,
        totalCents: 760_000n,
        payments: [{ method: "CASH", amountCents: 760_000n }],
        changeCents: 0n,
        loyaltyPointsEarned: 0,
      }),
    ).split("\n");

    const line = lines[7] ?? "";

    expect(line.length).toBe(42);
    expect(line).toContain("…");
    expect(line.endsWith(`2 x 3${NBSP}800 = 7${NBSP}600`)).toBe(true);

    // Le nom tronqué laisse au moins trois points de conduite.
    const leader = /(\.{3,}) /.exec(line);

    expect(leader).not.toBeNull();
  });

  it("(h) formate les montants en FCFA sans décimales, espace insécable (RG-029)", () => {
    expect(formatReceiptAmount(1_190_000n)).toBe(`11${NBSP}900 FCFA`);
    expect(formatReceiptAmount(1_190_000n, { withCurrency: false })).toBe(
      `11${NBSP}900`,
    );
    expect(formatReceiptAmount(-40_000n)).toBe("-400 FCFA");
    expect(formatReceiptAmount(0n)).toBe("0 FCFA");
    expect(formatReceiptAmount(380_050n)).toBe(`3${NBSP}801 FCFA`);
    expect(formatReceiptAmount(380_049n)).toBe(`3${NBSP}800 FCFA`);
    expect(formatReceiptAmount(123_456_789n)).toBe(
      `1${NBSP}234${NBSP}568 FCFA`,
    );
  });

  it("(i) compose la date de vente sur le fuseau de la boutique (§13.1)", () => {
    expect(formatReceiptDateTime(new Date("2025-06-01T17:34:00.000Z"))).toBe(
      "01/06/2025 18:34",
    );
    expect(formatReceiptDateTime(new Date("2025-06-01T23:59:00.000Z"))).toBe(
      "02/06/2025 00:59",
    );
  });

  it("(j) dérive le flux ESC/POS du même texte (B11)", () => {
    const stream = renderReceiptEscPos(modelInput());
    const text = renderReceiptText(modelInput());

    // Initialisation (`ESC @`) et coupe (`GS V B`).
    expect(stream[0]).toBe(0x1b);
    expect(stream[1]).toBe(0x40);
    expect(stream[stream.length - 3]).toBe(0x1d);
    expect(stream[stream.length - 2]).toBe(0x56);
    expect(stream[stream.length - 1]).toBe(0x42);

    // La double hauteur / double largeur (`GS ! 0x11`) précède la ligne
    // `TOTAL`, et la taille normale est rétablie juste après.
    const decoded = new TextDecoder().decode(stream);
    const totalIndex = decoded.indexOf("TOTAL");
    const doubleIndex = decoded.indexOf(String.fromCharCode(0x1d, 0x21, 0x11));

    expect(doubleIndex).toBeGreaterThan(-1);
    expect(doubleIndex).toBeLessThan(totalIndex);
    expect(decoded).toContain("TOTAL");

    // Le texte du reçu est **intégralement** présent dans le flux.
    for (const line of text.split("\n")) {
      expect(decoded).toContain(line);
    }
  });

  it("(k) normalise les téléphones et construit le lien wa.me (§13.2, B12)", () => {
    expect(normalizeReceiptPhone("699887766")).toBe("237699887766");
    expect(normalizeReceiptPhone("237 699 887 766")).toBe("237699887766");
    expect(normalizeReceiptPhone("+237 699 887 766")).toBe("237699887766");
    expect(normalizeReceiptPhone("00237699887766")).toBe("237699887766");
    expect(normalizeReceiptPhone("00699887766")).toBe("237699887766");
    expect(normalizeReceiptPhone("299887766")).toBe("237299887766");
    expect(normalizeReceiptPhone("12345")).toBeNull();
    expect(normalizeReceiptPhone(null)).toBeNull();

    /*
     * Un indicatif incomplet ne produit **aucun** lien : le numéro doit
     * valoir exactement `237` + `2XXXXXXXX` ou `6XXXXXXXX` (`§13.2`).
     */
    expect(normalizeReceiptPhone("237")).toBeNull();
    expect(normalizeReceiptPhone("00")).toBeNull();
    expect(normalizeReceiptPhone("00237")).toBeNull();
    expect(normalizeReceiptPhone("2376998877")).toBeNull();

    const link = buildReceiptWhatsAppLink("699887766", "Merci !");

    expect(link).toBe("https://wa.me/237699887766?text=Merci%20!");
    expect(buildReceiptWhatsAppLink("12345", "Merci !")).toBeNull();
  });

  it("(l) suit la langue de la session pour les libellés (I18N-03)", () => {
    const english = renderReceiptText(
      modelInput({ labels: ENGLISH_LABELS }),
    ).split("\n");

    expect(english[11]).toBe(
      `Subtotal ..................... 11${NBSP}900 FCFA`,
    );
    expect(english[12]).toBe(
      `Discount ....................... -400 FCFA`,
    );
    expect(english[13]).toBe(
      `TOTAL ........................ 11${NBSP}500 FCFA`,
    );
    expect(english[14]).toBe(
      `Payment : Cash 15${NBSP}000 | Change : 3${NBSP}500`,
    );
    expect(english[15]).toBe("Loyalty points : +11 (Total: 47)");

    // Le pied de page reste **bilingue** (`§13.1` règle 6).
    expect(english[17]).toBe("   Merci de votre visite ! / Thank you!");
  });

  it("(m) omit la ligne de boutique quand la boutique n'a ni quartier ni téléphone (B8)", () => {
    const labels: ReceiptLabels = { ...FRENCH_LABELS, shopLine: null };
    const lines = renderReceiptText(modelInput({ labels })).split("\n");

    expect(lines).toHaveLength(18);
    expect(lines[1]).toBe("           KWAMÉ POS SUPER-APP");
    expect(lines[2]).toBe("=".repeat(42));
    expect(lines[3]).toBe("Ticket : REC-20250601-0042");
  });
});

/**
 * Largeur de la ligne « Date … | Caissier … » — `§13.1` (règle 2 : **bord
 * droit unique**), `B3` (troncature avec `…`), `RG-029`.
 *
 * ## Le défaut corrigé
 *
 * La ligne était composée en **texte libre**, sans aucune contrainte de
 * largeur : un nom de caissier plus long que celui du modèle (« Jean Bikoi »
 * contre « Marie ») faisait **sortir** la ligne du bord droit du papier.
 *
 * ## La règle appliquée
 *
 * Le **nom du caissier** — partie droite, la moins structurante — cède en
 * premier, par la **droite**, avec l'ellipse (`…`, `U+2026`) : la date et les
 * libellés (traduits) ne sont **jamais** tronqués.
 */
describe("Ligne « Date … | Caissier … » — largeur de ligne (P3.8b)", () => {
  /** Date de vente du modèle, au format `JJ/MM/AAAA HH:MM`. */
  const MODEL_DATE_TIME = "01/06/2025 18:34";

  /**
   * Rend la ligne « Date … | Caissier … » du reçu rendu.
   *
   * @param cashierName Nom du caissier.
   * @param labels Libellés du reçu.
   * @param width Largeur active du reçu.
   * @returns La ligne rendue.
   */
  function dateCashierLine(
    cashierName: string,
    labels: ReceiptLabels = FRENCH_LABELS,
    width: ReceiptWidth = 42,
  ): string {
    return (
      renderReceiptText(
        modelInput({ labels, width, cashierName }),
      ).split("\n")[5] ?? ""
    );
  }

  /**
   * Rend le **préfixe** de la ligne — celui qui n'est **jamais** tronqué.
   *
   * @param labels Libellés du reçu.
   * @returns Le préfixe.
   */
  function dateCashierPrefix(labels: ReceiptLabels = FRENCH_LABELS): string {
    return `${labels.date} : ${MODEL_DATE_TIME} | ${labels.cashier} : `;
  }

  it("(a) laisse la ligne du modèle INCHANGÉE (42 caractères, identique au modèle)", () => {
    const templateLine = readFileSync(TEMPLATE_PATH, "utf8").split("\n")[5] ?? "";
    const line = dateCashierLine("Marie");

    // La ligne du modèle est **inchangée**, caractère par caractère.
    expect(line).toBe(templateLine);
    expect(line).toBe("Date : 01/06/2025 18:34 | Caissier : Marie");
    expect(line.length).toBe(42);

    // **Octet pour octet** : la comparaison est binaire, pas textuelle.
    expect(Buffer.from(line, "utf8").equals(Buffer.from(templateLine, "utf8"))).toBe(
      true,
    );

    // La fonction pure produit exactement la même ligne.
    expect(
      composeReceiptDateCashierLine(
        "Date",
        MODEL_DATE_TIME,
        "Caissier",
        "Marie",
        42,
      ),
    ).toBe(templateLine);
  });

  it("(b) tronque le nom du caissier : 42 caractères EXACTS, date et libellés intacts", () => {
    const line = dateCashierLine("Jean Bikoi");

    expect(line.length).toBe(42);
    expect(line).toBe("Date : 01/06/2025 18:34 | Caissier : Jean…");

    // La date et les libellés sont **entiers** : seule la partie droite cède.
    expect(line.startsWith(dateCashierPrefix())).toBe(true);
    expect(line).toContain("01/06/2025 18:34");
    expect(line).toContain("Caissier");

    // Le nom est tronqué avec l'ellipse (`U+2026`).
    expect(line).toContain("…");
    expect(line.endsWith("…")).toBe(true);

    // Aucun retour à la ligne, aucun espace de fin.
    expect(line).not.toContain("\n");
    expect(line.endsWith(" ")).toBe(false);
  });

  it("(c) conserve au moins 3 caractères utiles du nom (B3)", () => {
    const line = dateCashierLine("Jean Bikoi");
    const renderedName = line.slice(dateCashierPrefix().length);

    expect(renderedName).toBe("Jean…");
    expect(renderedName.replace("…", "").length).toBeGreaterThanOrEqual(
      RECEIPT_MIN_CASHIER_NAME_LENGTH,
    );
  });

  it("(d) ne déborde jamais, même avec un nom très long (> 30 caractères)", () => {
    const line = dateCashierLine("Jean-Baptiste Bikoi Fotso Njoya Awa");

    expect(line.length).toBe(42);
    expect(line.startsWith(dateCashierPrefix())).toBe(true);
    expect(line).not.toContain("\n");
    expect(line.endsWith(" ")).toBe(false);
  });

  it("(e) recalcule la troncature en 48 colonnes (80 mm)", () => {
    // Le nom du seed tient : la ligne n'est **pas** tronquée.
    const fitting = dateCashierLine("Jean Bikoi", FRENCH_LABELS, 48);

    expect(fitting).toBe("Date : 01/06/2025 18:34 | Caissier : Jean Bikoi");
    expect(fitting.length).toBe(47);
    expect(fitting.length).toBeLessThanOrEqual(48);

    // Un nom plus long est tronqué sur la **nouvelle** largeur.
    const truncated = dateCashierLine("Jean Bikoi Fotso", FRENCH_LABELS, 48);

    expect(truncated).toBe("Date : 01/06/2025 18:34 | Caissier : Jean Bikoi…");
    expect(truncated.length).toBe(48);
  });

  it("(f) tient toujours en largeur avec les libellés anglais (traduction plus longue)", () => {
    const line = dateCashierLine("Jean Bikoi", ENGLISH_LABELS, 42);

    expect(line.length).toBe(42);
    expect(line).toBe("Date : 01/06/2025 18:34 | Cashier : Jean …");
    expect(line.startsWith(dateCashierPrefix(ENGLISH_LABELS))).toBe(true);
    expect(line).not.toContain("\n");
  });

  it("(g) INVARIANT : longueur ≤ largeur, et = largeur dès que le nom est tronqué", () => {
    const names = [
      "Marie",
      "A",
      "Ab",
      "Abc",
      "Jean",
      "Jean Bikoi",
      "Jean Bikoi Fotso",
      "X".repeat(35),
    ];

    for (const width of [42, 48] as const) {
      for (const labels of [FRENCH_LABELS, ENGLISH_LABELS]) {
        for (const name of names) {
          const line = dateCashierLine(name, labels, width);
          const composed = `${dateCashierPrefix(labels)}${name.trim()}`;
          const truncated = line !== composed;

          // **L'invariant** : la ligne ne dépasse jamais le papier.
          expect(line.length).toBeLessThanOrEqual(width);
          expect(line).not.toContain("\n");
          expect(line.endsWith(" ")).toBe(false);

          /*
           * Dès que le nom est tronqué, la ligne occupe **exactement** la
           * largeur : elle ne « flotte » donc pas sur le papier.
           */
          if (truncated) {
            expect(line.length).toBe(width);
          }
        }
      }
    }
  });

  it("(h) cas dégénéré : libellés très longs → troncature stricte sur le bord droit", () => {
    /*
     * Les libellés sont **traduits** et peuvent être très longs : la place
     * restante ne permet alors plus de garder 3 caractères utiles du nom.
     * La ligne est tronquée au **strict nécessaire** sur son bord droit :
     * jamais au-delà de la largeur, jamais de retour à la ligne.
     */
    const labels: ReceiptLabels = {
      ...FRENCH_LABELS,
      cashier: "Caissier de la caisse principale de la boutique",
    };
    const line = dateCashierLine("Jean Bikoi", labels, 42);

    expect(line.length).toBeLessThanOrEqual(42);
    expect(line).not.toContain("\n");
    expect(line.endsWith(" ")).toBe(false);

    // La date reste **entière** : elle n'est jamais tronquée.
    expect(line).toContain("Date : 01/06/2025 18:34");
  });

  it("(i) est une fonction PURE : mêmes entrées, mêmes sorties", () => {
    const first = composeReceiptDateCashierLine(
      "Date",
      MODEL_DATE_TIME,
      "Caissier",
      "Jean Bikoi",
      42,
    );
    const second = composeReceiptDateCashierLine(
      "Date",
      MODEL_DATE_TIME,
      "Caissier",
      "Jean Bikoi",
      42,
    );

    expect(first).toBe(second);
    expect(first).toBe(dateCashierLine("Jean Bikoi"));
  });
});
