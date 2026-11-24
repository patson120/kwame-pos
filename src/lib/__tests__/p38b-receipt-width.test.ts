import { describe, expect, it } from "vitest";

import {
  fitReceiptLine,
  formatReceiptAmount,
  RECEIPT_ELLIPSIS,
  RECEIPT_MIN_USEFUL_CHARS,
  RECEIPT_SACRIFICE_ORDER,
  renderReceiptText,
  type ReceiptInput,
  type ReceiptLabels,
  type ReceiptLineSegment,
  type ReceiptPaymentInput,
  type ReceiptWidth,
} from "@/lib/pos-receipt";

/**
 * Durcissement du **reçu ESC/POS** — la **largeur** de ligne.
 *
 * ## Le défaut corrigé
 *
 * La règle 2 de `§13.1` impose un **bord droit unique** : aucune ligne
 * imprimée ne peut dépasser la largeur active (42 colonnes en 58 mm, 48 en
 * 80 mm). Le reçuWas composé ligne par ligne, sans **primitive** de bornage :
 * une ligne trop longue — le nom d'un caissier, un **split payment** à deux
 * modes avec la monnaie, un nom de boutique, un pied de page — **sortait** du
 * papier, et l'imprimante thermique rompait le bord droit du reçu.
 *
 * ## Ce que ce fichier prouve
 *
 * 1. la **primitive unique** `fitReceiptLine` est **pure**, borne toute ligne
 *    à la largeur, supprime les caractères de contrôle et respecte l'**ordre
 *    de sacrifice** documenté ;
 * 2. **l'invariant global** : sur une **matrice** d'entrées (caissiers courts
 *    et longs, produits courts et longs, ventes à 1, 2 ou 3 modes de paiement
 *    avec ou sans monnaie, avec ou sans points de fidélité, avec ou sans
 *    remise, boutique longue ou absente, largeur **42** et **48**, français et
 *    anglais), **aucune** ligne rendue ne dépasse **jamais** la largeur, et
 *    le **bord droit** reste commun.
 *
 * ## Les deux largeurs et les deux langues
 *
 * Les libellés traduits n'ont pas la même longueur (« Caissier » /
 * « Cashier », « Rendu » / « Change », « Points fidélité » / « Loyalty
 * points ») : la matrice couvre donc **les deux langues**, pour que la
 * troncature soit éprouvée sur les deux géométries de libellés.
 */

/** Séparateur de milliers du reçu (espace insécable) — `RG-029`. */
const NBSP = "\u00A0";

/**
 * Caractères de contrôle — interdits sur un reçu imprimé.
 *
 * La règle `no-control-regex` d'ESLint est **désactivée ici à dessein** :
 * c'est précisément l'objet de cette expression — **repérer** les caractères
 * de contrôle pour vérifier leur **absence** sur le reçu rendu.
 */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F\u2028\u2029]/;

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

/** Les deux largeurs du reçu — `§13.1`. */
const WIDTHS: readonly ReceiptWidth[] = [42, 48];

/** Les deux langues du reçu — `I18N-01`, `I18N-03`. */
const LANGUAGES: readonly { readonly locale: string; readonly labels: ReceiptLabels }[] = [
  { locale: "fr", labels: FRENCH_LABELS },
  { locale: "en", labels: ENGLISH_LABELS },
];

/**
 * Un cas de la **matrice** d'entrées.
 */
interface MatrixCase {
  /** Largeur active du reçu. */
  readonly width: ReceiptWidth;
  /** Langue des libellés. */
  readonly locale: string;
  /** Libellés du reçu. */
  readonly labels: ReceiptLabels;
  /** Nom du caissier. */
  readonly cashierName: string;
  /** Nom de la boutique (`null` : le nom de repli de l'application). */
  readonly shopName: string | null;
  /** Nom du produit vendu. */
  readonly productName: string;
  /** Plan de paiement. */
  readonly payments: readonly ReceiptPaymentInput[];
  /** Monnaie rendue, en centimes. */
  readonly changeCents: bigint;
  /** Points de fidélité gagnés. */
  readonly loyaltyPointsEarned: number;
  /** Solde de fidélité figé sur la vente (`null` : aucun solde). */
  readonly customerLoyaltyPoints: number | null;
  /** Remise de ticket, en centimes. */
  readonly discountCents: bigint;
}

/** Plan de paiement à **un** mode. */
const PLAN_ONE_MODE: readonly ReceiptPaymentInput[] = [
  { method: "CASH", amountCents: 1_500_000n },
];

/** Plan de paiement à **deux** modes — le split payment (`FCT-405`). */
const PLAN_TWO_MODES: readonly ReceiptPaymentInput[] = [
  { method: "CASH", amountCents: 1_500_000n },
  { method: "CREDIT", amountCents: 700_000n },
];

/** Plan de paiement à **trois** modes. */
const PLAN_THREE_MODES: readonly ReceiptPaymentInput[] = [
  { method: "CASH", amountCents: 1_500_000n },
  { method: "MOMO", amountCents: 300_000n },
  { method: "CREDIT", amountCents: 700_000n },
];

/** Noms de caissier — courts et longs. */
const CASHIERS: readonly string[] = [
  "A",
  "Marie",
  "Jean Bikoi",
  "Jean-Baptiste Bikoi Fotso Njoya Awa",
];

/** Noms de boutique — courts, longs, absents. */
const SHOP_NAMES: readonly (string | null)[] = [
  null,
  "Boutique",
  "Boutique Dikodolo Makom Missokeï avec un nom vraiment très long",
];

/** Noms de produit — courts et longs. */
const PRODUCT_NAMES: readonly string[] = [
  "Riz",
  "Riz parfumé premium du terroir de la vallée du fleuve",
  "X".repeat(60),
];

/** Plans de paiement de la matrice. */
const PLANS: readonly (readonly ReceiptPaymentInput[])[] = [
  PLAN_ONE_MODE,
  PLAN_TWO_MODES,
  PLAN_THREE_MODES,
];

/** Totaux de la vente — 1 150 000 FCFA. */
const SUB_TOTAL_CENTS = 1_190_000n;
const TOTAL_CENTS = 1_150_000n;

/**
 * Rend les **lignes de paiement** d'un reçu rendu.
 *
 * Les lignes de paiement sont celles qui suivent la ligne `TOTAL` et précèdent
 * le filet de séparation : leur position est donc **structurelle** — elle ne
 * dépend d'aucun libellé (qui peut être tronqué).
 *
 * La ligne de paiement peut tenir sur **une seule ligne** (le modèle
 * `TEMPLATE_RECU.md`) ou se **répartir** sur plusieurs lignes (split payment à
 * trois modes sur 42 colonnes).
 *
 * @param text Texte du reçu rendu.
 * @returns Les lignes de paiement.
 */
function paymentLinesOf(text: string): string[] {
  const lines = text.split("\n");
  const totalIndex = lines.findIndex((line) => line.includes("TOTAL"));
  const payment: string[] = [];

  for (let index = totalIndex + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? "";

    if (line.startsWith("---")) {
      break;
    }

    payment.push(line);
  }

  return payment;
}

/**
 * Construit l'entrée du reçu d'un cas de la matrice.
 *
 * @param matrixCase Cas de la matrice.
 * @returns L'entrée du reçu.
 */
function matrixInput(matrixCase: MatrixCase): ReceiptInput {
  return {
    width: matrixCase.width,
    shopName: matrixCase.shopName,
    labels: matrixCase.labels,
    invoiceNo: "REC-20250601-0042",
    soldAt: new Date("2025-06-01T17:34:00.000Z"),
    cashierName: matrixCase.cashierName,
    lines: [
      {
        name: matrixCase.productName,
        quantityLabel: "2",
        unitPriceCents: 380_000n,
        grossTotalCents: 760_000n,
        netTotalCents: 760_000n,
        isWholesale: false,
        detailPriceAuthorized: false,
      },
    ],
    subTotalCents: SUB_TOTAL_CENTS,
    discountCents: matrixCase.discountCents,
    totalCents: TOTAL_CENTS,
    payments: matrixCase.payments,
    changeCents: matrixCase.changeCents,
    loyaltyPointsEarned: matrixCase.loyaltyPointsEarned,
    customerLoyaltyPoints: matrixCase.customerLoyaltyPoints,
  };
}

/**
 * Construit la **matrice complète** des cas.
 *
 * @returns Tous les cas de la matrice.
 */
function buildMatrix(): MatrixCase[] {
  const cases: MatrixCase[] = [];

  for (const width of WIDTHS) {
    for (const language of LANGUAGES) {
      for (const cashierName of CASHIERS) {
        for (const shopName of SHOP_NAMES) {
          for (const productName of PRODUCT_NAMES) {
            for (const payments of PLANS) {
              for (const changeCents of [0n, 350_000n] as const) {
                for (const loyalty of [
                  { earned: 0, balance: null },
                  { earned: 11, balance: null },
                  { earned: 11, balance: 47 },
                ] as const) {
                  for (const discountCents of [0n, 40_000n] as const) {
                    cases.push({
                      width,
                      locale: language.locale,
                      labels: language.labels,
                      cashierName,
                      shopName,
                      productName,
                      payments,
                      changeCents,
                      loyaltyPointsEarned: loyalty.earned,
                      customerLoyaltyPoints: loyalty.balance,
                      discountCents,
                    });
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  return cases;
}

describe("Primitive de bornage — `fitReceiptLine` (P3.8b)", () => {
  it("(a) rend une chaîne VIDE pour une largeur nulle, négative ou invalide", () => {
    expect(fitReceiptLine("Paiement : Cash 15 000", 0)).toBe("");
    expect(fitReceiptLine("Paiement : Cash 15 000", -12)).toBe("");
    expect(fitReceiptLine("Paiement : Cash 15 000", Number.NaN)).toBe("");
    expect(fitReceiptLine("Paiement : Cash 15 000", Number.POSITIVE_INFINITY)).toBe(
      "",
    );
  });

  it("(b) ne modifie PAS une ligne qui tient dans la largeur", () => {
    expect(fitReceiptLine("Ticket : REC-20250601-0042", 42)).toBe(
      "Ticket : REC-20250601-0042",
    );
    expect(fitReceiptLine("Paiement : Cash 15 000", 42)).toBe(
      "Paiement : Cash 15 000",
    );
  });

  it("(c) tronque à la largeur, avec l'ellipse `…` (U+2026)", () => {
    const fitted = fitReceiptLine("0123456789", 5);

    expect(fitted).toBe("0123…");
    expect(fitted).toHaveLength(5);
    expect(fitted.endsWith(RECEIPT_ELLIPSIS)).toBe(true);
  });

  it("(d) supprime les caractères de contrôle — jamais de retour à la ligne", () => {
    const fitted = fitReceiptLine("Riz\nDinor\t5kg\r", 42);

    expect(fitted).toBe("RizDinor5kg");
    expect(fitted).not.toContain("\n");
    expect(fitted).not.toContain("\r");
    expect(fitted).not.toContain("\t");
    expect(CONTROL_CHARACTERS.test(fitted)).toBe(false);
  });

  it("(e) supprime les caractères de contrôle des SEGMENTS, pas seulement du texte simple", () => {
    const segments: readonly ReceiptLineSegment[] = [
      { text: "Riz\n", priority: "product" },
      { text: "Dinor", priority: "product" },
    ];

    expect(fitReceiptLine(segments, 42)).toBe("RizDinor");
  });

  it("(f) respecte l'ORDRE DE SACRIFICE : variable, puis produit, puis libellé", () => {
    /*
     * La place manque de 10 caractères : le segment **variable** cède
     * d'abord, puis le **nom du produit**, et seulement ensuite le libellé
     * traduit. Les montants (priorité `value`) ne cèdent **jamais**.
     */
    const segments: readonly ReceiptLineSegment[] = [
      { text: "Paiement : ", priority: "label" },
      { text: "Cash", priority: "variable" },
      { text: " 15 000", priority: "value" },
      { text: " | ", priority: "value" },
      { text: "Crédit", priority: "variable" },
      { text: " 7 000", priority: "value" },
    ];

    const fitted = fitReceiptLine(segments, 32);

    // Les **montants** sont intacts : ils ne sont jamais sacrifiés.
    expect(fitted).toContain("15 000");
    expect(fitted).toContain("7 000");

    // Le libellé de mode a cédé (variable) — il est tronqué.
    expect(fitted).toContain(RECEIPT_ELLIPSIS);
    expect(fitted).not.toContain("Crédit");
  });

  it("(g) ne sacrifie JAMAIS un segment plus court que le minimum utile", () => {
    const segments: readonly ReceiptLineSegment[] = [
      { text: "AB", priority: "variable" },
      { text: "0123456789", priority: "label" },
    ];

    const fitted = fitReceiptLine(segments, 10);

    // « AB » est protégé (moins de 3 caractères utiles) : c'est le libellé qui
    // cède.
    expect(fitted.startsWith("AB")).toBe(true);
    expect(fitted).toContain(RECEIPT_ELLIPSIS);
    expect(fitted.length).toBe(10);
  });

  it("(h) conserve au moins 3 caractères UTILES par segment tronqué", () => {
    const segments: readonly ReceiptLineSegment[] = [
      { text: "Jean Bikoi", priority: "variable" },
    ];

    const fitted = fitReceiptLine(segments, 6);

    /*
     * Le segment est amputé **par la droite** et suffixé de l'ellipse : il
     * occupe **exactement** la place disponible, et conserve **au moins**
     * 3 caractères utiles.
     */
    expect(fitted).toBe("Jean …");
    expect(fitted.length).toBe(6);
    expect(fitted.replace(RECEIPT_ELLIPSIS, "").trim().length).toBeGreaterThanOrEqual(
      RECEIPT_MIN_USEFUL_CHARS,
    );
  });

  it("(i) applique le repli FINAL sur le bord droit quand rien ne peut céder", () => {
    /*
     * Aucun segment n'est sacrifiable (tous sont `value`) : le repli final
     * tronque la ligne sur son **bord droit** — la géométrie du papier passe
     * alors avant le contenu (règle 2 de `§13.1`).
     */
    const segments: readonly ReceiptLineSegment[] = [
      { text: "0123456789", priority: "value" },
    ];

    const fitted = fitReceiptLine(segments, 5);

    expect(fitted).toBe("0123…");
    expect(fitted.length).toBe(5);
  });

  it("(j) est une fonction PURE : mêmes entrées, mêmes sorties", () => {
    const segments: readonly ReceiptLineSegment[] = [
      { text: "Paiement : ", priority: "label" },
      { text: "Cash", priority: "variable" },
      { text: " 15 000", priority: "value" },
    ];

    expect(fitReceiptLine(segments, 20)).toBe(fitReceiptLine(segments, 20));
    expect(fitReceiptLine("abc", 2)).toBe(fitReceiptLine("abc", 2));
  });

  it("(k) n'ajoute AUCUN espace en fin de ligne", () => {
    expect(fitReceiptLine("Riz   ", 42)).toBe("Riz");
    expect(fitReceiptLine("Riz   ", 4)).toBe("Riz…");
  });

  it("(l) déclare l'ordre de sacrifice documenté", () => {
    expect(RECEIPT_SACRIFICE_ORDER).toEqual(["variable", "product", "label"]);

    /*
     * La priorité `value` — montants, dates, références — n'est **jamais**
     * sacrifiée par la boucle : elle ne cède qu'au repli final.
     */
    expect(RECEIPT_SACRIFICE_ORDER).not.toContain("value");
  });
});

describe("Invariant global de largeur du reçu (P3.8b)", () => {
  it("(a) ne fait JAMAIS déborder une ligne, sur toute la matrice", () => {
    const matrix = buildMatrix();

    /*
     * La matrice est **figée** : un cas qui disparaît ne doit pas passer
     * inaperçu.
     */
    expect(matrix).toHaveLength(5184);

    let linesChecked = 0;
    let maxObserved = 0;

    /*
     * Les **violations** sont **collectées** plutôt qu'affirmées ligne à
     * ligne : la matrice compte 88 992 lignes, et le rapport d'échec doit
     * nommer la ligne fautive — pas le nombre d'affirmations.
     */
    const violations: string[] = [];

    for (const matrixCase of matrix) {
      const lines = renderReceiptText(matrixInput(matrixCase)).split("\n");

      for (const line of lines) {
        linesChecked += 1;

        /*
         * **L'invariant** : aucune ligne ne dépasse la largeur active — la
         * règle 2 de `§13.1` (bord droit unique).
         */
        if (line.length > matrixCase.width) {
          violations.push(
            `débordement (${String(line.length)} > ${String(matrixCase.width)}) : ${line}`,
          );
        }

        // Jamais de retour à la ligne, jamais de caractère de contrôle.
        if (CONTROL_CHARACTERS.test(line)) {
          violations.push(`caractère de contrôle : ${JSON.stringify(line)}`);
        }

        // Jamais d'espace en fin de ligne.
        if (line.endsWith(" ")) {
          violations.push(`espace de fin : ${JSON.stringify(line)}`);
        }

        maxObserved = Math.max(maxObserved, line.length);
      }

      /*
       * Le **bord droit est commun** : les lignes de points de conduite
       * occupent **toute** la largeur, et le reçu porte au moins une ligne
       * qui atteint la colonne de droite.
       */
      const dotted = lines.filter((line) => line.includes(".."));

      for (const line of dotted) {
        if (line.length !== matrixCase.width) {
          violations.push(
            `bord droit dysharmonique (${String(line.length)} != ${String(matrixCase.width)}) : ${line}`,
          );
        }
      }

      const widest = Math.max(...lines.map((line) => line.length));

      if (widest !== matrixCase.width) {
        violations.push(`bord droit absent (${String(widest)} != ${String(matrixCase.width)})`);
      }
    }

    expect(violations).toEqual([]);

    /* La largeur maximale observée reste **bornée** par la plus large. */
    expect(maxObserved).toBeLessThanOrEqual(48);
    expect(maxObserved).toBe(48);

    /*
     * La matrice a bien été **parcourue** : chaque cas a produit au moins une
     * ligne contrôlée.
     */
    expect(linesChecked).toBeGreaterThanOrEqual(matrix.length * 17);
  }, 30_000);
  it("(b) ne sacrifie JAMAIS un montant : les sommes restent lisibles", () => {
    const matrix = buildMatrix();

    const total = formatReceiptAmount(TOTAL_CENTS);
    const subTotal = formatReceiptAmount(SUB_TOTAL_CENTS);
    const tail = `2 x ${formatReceiptAmount(380_000n, { withCurrency: false })} = ${formatReceiptAmount(760_000n, { withCurrency: false })}`;
    const violations: string[] = [];

    for (const matrixCase of matrix) {
      const text = renderReceiptText(matrixInput(matrixCase));

      // Le total de la vente est **intact** sur le reçu.
      if (!text.includes(total)) {
        violations.push(`total absent : ${matrixCase.locale}/${String(matrixCase.width)}`);
      }

      if (!text.includes(subTotal)) {
        violations.push(
          `sous-total absent : ${matrixCase.locale}/${String(matrixCase.width)}`,
        );
      }

      // La queue de l'article (`q x PU = total`) est **intacte**.
      if (!text.includes(tail)) {
        violations.push(`queue absente : ${matrixCase.locale}/${String(matrixCase.width)}`);
      }
    }

    expect(violations).toEqual([]);
  });

  it("(c) borne la ligne de paiement d'un SPLIT PAYMENT à deux modes avec monnaie", () => {
    /*
     * ## Le défaut corrigé
     *
     * La ligne « Paiement : Cash 15 000 | Crédit 7 000 | Rendu : 3 500 »
     * fait **53 caractères** : elle **déborde** de 11 colonnes sur un reçu de
     * 42.
     */
    const text = renderReceiptText(
      matrixInput({
        width: 42,
        locale: "fr",
        labels: FRENCH_LABELS,
        cashierName: "Marie",
        shopName: "KWAMÉ POS SUPER-APP",
        productName: "Riz Dinor 5kg",
        payments: PLAN_TWO_MODES,
        changeCents: 350_000n,
        loyaltyPointsEarned: 0,
        customerLoyaltyPoints: null,
        discountCents: 0n,
      }),
    );

    const paymentLines = paymentLinesOf(text);

    expect(paymentLines.length).toBeGreaterThan(0);

    for (const line of paymentLines) {
      expect(line.length).toBeLessThanOrEqual(42);
      expect(line).not.toContain("\n");
    }

    /*
     * Les **montants** restent lisibles en toutes lettres : la ligne se
     * **répartit** sur plusieurs lignes plutôt que d'amputer un montant.
     */
    const payment = paymentLines.join(" ");

    expect(payment).toContain(`15${NBSP}000`);
    expect(payment).toContain(`7${NBSP}000`);
    expect(payment).toContain(`3${NBSP}500`);
  });

  it("(d) borne la ligne de paiement d'un plan à TROIS modes", () => {
    const text = renderReceiptText(
      matrixInput({
        width: 42,
        locale: "fr",
        labels: FRENCH_LABELS,
        cashierName: "Marie",
        shopName: "KWAMÉ POS SUPER-APP",
        productName: "Riz Dinor 5kg",
        payments: PLAN_THREE_MODES,
        changeCents: 350_000n,
        loyaltyPointsEarned: 0,
        customerLoyaltyPoints: null,
        discountCents: 0n,
      }),
    );

    const paymentLines = paymentLinesOf(text);

    expect(paymentLines.length).toBeGreaterThan(0);

    for (const line of paymentLines) {
      expect(line.length).toBeLessThanOrEqual(42);
    }

    const payment = paymentLines.join(" ");

    expect(payment).toContain(`15${NBSP}000`);
    expect(payment).toContain(`3${NBSP}000`);
    expect(payment).toContain(`7${NBSP}000`);
    expect(payment).toContain(`3${NBSP}500`);
  });

  it("(e) borne l'en-tête de boutique et le pied de page", () => {
    for (const width of WIDTHS) {
      const text = renderReceiptText(
        matrixInput({
          width,
          locale: "fr",
          labels: FRENCH_LABELS,
          cashierName: "Marie",
          shopName:
            "Boutique Dikodolo Makom Missokeï avec un nom vraiment très long",
          productName: "Riz",
          payments: PLAN_ONE_MODE,
          changeCents: 0n,
          loyaltyPointsEarned: 0,
          customerLoyaltyPoints: null,
          discountCents: 0n,
        }),
      );

      const lines = text.split("\n");

      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(width);
      }

      // Le nom de boutique trop long est **tronqué**, jamais rogné au bord.
      expect(lines[1]).toContain(RECEIPT_ELLIPSIS);
      expect(lines[1]?.length).toBe(width);
    }
  });

  it("(f) borne la ligne de fidélité quand le solde est très long", () => {
    const text = renderReceiptText(
      matrixInput({
        width: 42,
        locale: "fr",
        labels: FRENCH_LABELS,
        cashierName: "Marie",
        shopName: "KWAMÉ POS SUPER-APP",
        productName: "Riz",
        payments: PLAN_ONE_MODE,
        changeCents: 0n,
        loyaltyPointsEarned: 987_654_321,
        customerLoyaltyPoints: 987_654_321,
        discountCents: 0n,
      }),
    );

    const loyaltyLine = text
      .split("\n")
      .find((line) => line.includes("fidélité")) ?? "";

    expect(loyaltyLine.length).toBeLessThanOrEqual(42);
    expect(loyaltyLine).toContain("+987654321");
  });

  it("(g) borne la ligne du numéro de reçu", () => {
    const text = renderReceiptText(
      matrixInput({
        width: 42,
        locale: "fr",
        labels: FRENCH_LABELS,
        cashierName: "Marie",
        shopName: "KWAMÉ POS SUPER-APP",
        productName: "Riz",
        payments: PLAN_ONE_MODE,
        changeCents: 0n,
        loyaltyPointsEarned: 0,
        customerLoyaltyPoints: null,
        discountCents: 0n,
      }),
    );

    const ticketLine = text.split("\n").find((line) => line.includes("REC-")) ?? "";

    expect(ticketLine).toBe("Ticket : REC-20250601-0042");
    expect(ticketLine.length).toBeLessThanOrEqual(42);
  });
});
