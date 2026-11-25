import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import { messageCatalogs } from "@/i18n/messages";
import type { PosLoyaltyErrorCode } from "@/lib/pos-loyalty";
import { SALE_ERROR_CODES } from "@/lib/pos-sale";

/**
 * Preuves du **refus fatal** de la conversion de fidélité — sous-lot
 * `P4.1 bis` (`FCT-702`, `I18N-03`, `C3`, `C4`).
 *
 * ## Ce que le test prouve
 *
 * 1. le **vocabulaire** de la vente porte le code de refus **dédié**
 *    `loyalty-conversion-refused` (`C3`) ;
 * 2. le **panneau d'encaissement** associe ce code à son message — la map
 *    `SALE_ERROR_KEYS` est donc complète, ce que le type
 *    `satisfies Record<SaleErrorCode, string>` garantit **à la compilation** ;
 * 3. le message affiché **nomme la cause** du refus (`insufficient-points`,
 *    `no-customer`…) — en français **et** en anglais : le caissier n'a donc
 *    pas à deviner pourquoi la vente n'est pas encaissée (`I18N-03`).
 *
 * ## Les **catalogues réels** sont utilisés
 *
 * Le message est composé avec le **moteur** de `next-intl` et les
 * **catalogues de production** (`locales/fr.json`, `locales/en.json`) : le
 * texte proof est donc exactement celui que le caissier lit.
 */

/**
 * Traducteur non typé, utilisé pour composer les messages.
 */
type LooseTranslator = (
  key: string,
  values?: Record<string, string>,
) => string;

/**
 * Compose un message avec le **moteur** de `next-intl` et le catalogue réel.
 *
 * @param locale Langue de composition.
 * @returns Le traducteur.
 */
function translatorFor(locale: "fr" | "en"): LooseTranslator {
  const translator = createTranslator({
    locale,
    messages: messageCatalogs[locale],
  });

  return translator as unknown as LooseTranslator;
}

/**
 * Source du panneau d'encaissement — il porte la map `SALE_ERROR_KEYS`.
 */
const PAYMENT_PANEL_SOURCE = readFileSync(
  resolve(import.meta.dirname, "../../components/pos/payment-panel.tsx"),
  "utf8",
);

/**
 * Motifs de refus de la conversion — la **cause** annoncée au caissier.
 */
const REFUSAL_CAUSES: readonly {
  readonly code: PosLoyaltyErrorCode;
  readonly key: string;
  readonly fr: string;
  readonly en: string;
}[] = [
  {
    code: "no-customer",
    key: "pos.sale.loyaltyConversion.errors.noCustomer",
    fr: "aucun client",
    en: "no customer",
  },
  {
    code: "no-points",
    key: "pos.sale.loyaltyConversion.errors.noPoints",
    fr: "aucun point de fidélité",
    en: "no loyalty point",
  },
  {
    code: "insufficient-points",
    key: "pos.sale.loyaltyConversion.errors.insufficientPoints",
    fr: "solde de points",
    en: "point balance",
  },
  {
    code: "invalid-point-value",
    key: "pos.sale.loyaltyConversion.errors.invalidPointValue",
    fr: "valeur du point",
    en: "point value",
  },
  {
    code: "invalid-points",
    key: "pos.sale.loyaltyConversion.errors.invalidPoints",
    fr: "nombre de points",
    en: "number of points",
  },
];

describe("refus de conversion de fidélité — vocabulaire dédié (C3)", () => {
  it("porte le code de refus dédié dans le vocabulaire de la vente", () => {
    expect(SALE_ERROR_CODES).toContain("loyalty-conversion-refused");
  });

  it("conserve le refus par permission, distinct du refus de conversion", () => {
    expect(SALE_ERROR_CODES).toContain("loyalty-conversion-forbidden");
  });

  it("ne porte aucun refus en double", () => {
    expect(new Set(SALE_ERROR_CODES).size).toBe(SALE_ERROR_CODES.length);
  });

  it("associe le code dédié à son message dans le panneau d'encaissement", () => {
    expect(PAYMENT_PANEL_SOURCE).toContain(
      '"loyalty-conversion-refused": "errors.loyaltyConversionRefused"',
    );
  });
});

describe("refus de conversion de fidélité — message explicite (C3, I18N-03)", () => {
  it("compose, en français, un message qui nomme la cause et l'absence d'encaissement", () => {
    const t = translatorFor("fr");

    const message = t("pos.sale.errors.loyaltyConversionRefused", {
      reason: t("pos.sale.loyaltyConversion.errors.insufficientPoints"),
    });

    // La **cause** est nommée.
    expect(message).toContain("solde de points");

    // Le refus est **explicite** : la vente n'a pas été encaissée.
    expect(message).toContain("n'a pas été encaissée");
  });

  it("compose, en anglais, un message qui nomme la cause et l'absence d'encaissement", () => {
    const t = translatorFor("en");

    const message = t("pos.sale.errors.loyaltyConversionRefused", {
      reason: t("pos.sale.loyaltyConversion.errors.insufficientPoints"),
    });

    expect(message).toContain("point balance");
    expect(message).toContain("not cashed in");
  });

  it("compose un message distinct pour chaque cause de refus", () => {
    const messages = new Set<string>();

    for (const cause of REFUSAL_CAUSES) {
      for (const locale of ["fr", "en"] as const) {
        const t = translatorFor(locale);

        const message = t("pos.sale.errors.loyaltyConversionRefused", {
          reason: t(cause.key),
        });

        // La cause est **nommée** dans le message affiché.
        expect(message).toContain(
          locale === "fr" ? cause.fr : cause.en,
        );

        messages.add(message);
      }
    }

    // Les messages sont **distincts** : aucune cause n'est confondue.
    expect(messages.size).toBe(REFUSAL_CAUSES.length * 2);
  });

  it("n'affiche aucun message générique à la place du refus dédié", () => {
    const t = translatorFor("fr");

    const message = t("pos.sale.errors.loyaltyConversionRefused", {
      reason: t("pos.sale.loyaltyConversion.errors.unknown"),
    });

    // Même sans cause connue, le message reste celui du **refus dédié**.
    expect(message).toContain("Conversion de fidélité refusée");
    expect(message).not.toContain("Paiement incomplet");
  });
});

describe("saisie des points — borne annoncée au caissier (C4)", () => {
  it("annonce en français que la saisie est bornée au maximum convertible", () => {
    const t = translatorFor("fr");

    const hint = t("pos.sale.loyaltyConversion.pointsHint", { points: "3" });

    expect(hint).toContain("bornée");
    expect(hint).toContain("3");
  });

  it("annonce en anglais que la saisie est bornée au maximum convertible", () => {
    const t = translatorFor("en");

    const hint = t("pos.sale.loyaltyConversion.pointsHint", { points: "3" });

    expect(hint).toContain("capped");
    expect(hint).toContain("3");
  });

  it("annonce le maximum convertible à part", () => {
    const t = translatorFor("fr");

    expect(
      t("pos.sale.loyaltyConversion.maxPoints", { points: "3" }),
    ).toContain("3");
  });
});
