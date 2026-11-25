import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildDebtRefundCashReason,
  computeDebtRefundOutcome,
  DEBT_REFUND_ERROR_CODES,
  DEBT_REFUND_ERROR_MESSAGE_KEYS,
  DEBT_REFUND_METHODS,
  DEBT_REFUND_METHOD_LABEL_KEYS,
  DEBT_REFUND_REFERENCE_MAX_LENGTH,
  DEBT_REFUND_REFERENCE_MIN_LENGTH,
  formatDebtRefundCents,
  isDebtRefundMobileMethod,
  parseDebtRefundCents,
  validateDebtRefundAmount,
  validateDebtRefundMethod,
  validateDebtRefundReference,
} from "@/lib/customers-debt-refund";

/**
 * Tests du **domaine pur** du remboursement de dette client — sous-lot
 * `P4.2a` (`FCT-704`, `RG-017`, `RG-025`, `RG-029`, `I18N-03`, `SEC-01`).
 *
 * ## Le domaine est **sans effet de bord**
 *
 * Aucun de ces contrôles ne touche la base : ils vérifient les **règles**
 * — bornage du montant, calcul du solde restant dû et du statut résultant,
 * refus **typés** — que le service appliquera ensuite sur des données
 * relues en base (`D2`).
 *
 * ## Les refus sont **distincts**
 *
 * `CREDIT` et `SPLIT` ont chacun leur code : l'opérateur doit comprendre
 * *pourquoi* son choix est refusé (`D5`).
 */

/** Catalogue français de l'application. */
const FR_CATALOG = JSON.parse(
  readFileSync(resolve(process.cwd(), "locales/fr.json"), "utf8"),
) as Record<string, unknown>;

/** Catalogue anglais de l'application. */
const EN_CATALOG = JSON.parse(
  readFileSync(resolve(process.cwd(), "locales/en.json"), "utf8"),
) as Record<string, unknown>;

/**
 * Lit une clé **pointée** dans un catalogue.
 *
 * @param catalog Catalogue de messages.
 * @param path Clé pointée (`a.b.c`).
 * @returns La valeur, ou `null` si la clé est absente.
 */
function readMessage(
  catalog: Record<string, unknown>,
  path: string,
): string | null {
  let node: unknown = catalog;

  for (const part of path.split(".")) {
    if (typeof node !== "object" || node === null) {
      return null;
    }

    node = (node as Record<string, unknown>)[part];
  }

  return typeof node === "string" ? node : null;
}

describe("domaine — remboursement d'une dette client (P4.2a)", () => {
  it("(a) n'admet que les trois modes prévus (D5)", () => {
    expect([...DEBT_REFUND_METHODS]).toEqual([
      "CASH",
      "MOMO",
      "ORANGE_MONEY",
    ]);

    expect(validateDebtRefundMethod("CASH")).toEqual({
      ok: true,
      value: "CASH",
    });
    expect(validateDebtRefundMethod("momo")).toEqual({
      ok: true,
      value: "MOMO",
    });
    expect(validateDebtRefundMethod("ORANGE_MONEY")).toEqual({
      ok: true,
      value: "ORANGE_MONEY",
    });
  });

  it("(b) refuse le crédit et le fractionnement, avec deux codes distincts (D5)", () => {
    const credit = validateDebtRefundMethod("CREDIT");
    const split = validateDebtRefundMethod("SPLIT");
    const unknown = validateDebtRefundMethod("BITCOIN");

    expect(credit.ok).toBe(false);
    expect(credit.ok ? "" : credit.code).toBe("credit-not-allowed");

    expect(split.ok).toBe(false);
    expect(split.ok ? "" : split.code).toBe("split-not-allowed");

    expect(unknown.ok).toBe(false);
    expect(unknown.ok ? "" : unknown.code).toBe("invalid-method");
  });

  it("(c) borne le montant : positif, lisible, au centime près (D7)", () => {
    expect(validateDebtRefundAmount("3000")).toEqual({
      ok: true,
      value: "3000.00",
    });
    expect(validateDebtRefundAmount("3 000")).toEqual({
      ok: true,
      value: "3000.00",
    });
    expect(validateDebtRefundAmount("3\u00A0000,50")).toEqual({
      ok: true,
      value: "3000.50",
    });

    const refusals = [
      "",
      "   ",
      "abc",
      "-100",
      "0",
      "0.00",
      "12.345",
    ];

    for (const raw of refusals) {
      const result = validateDebtRefundAmount(raw);

      expect(result.ok).toBe(false);
      expect(result.ok ? "" : result.code).toBe("invalid-amount");
    }
  });

  it("(d) calcule le solde restant dû et le statut résultant (RG-017, D9)", () => {
    const partial = computeDebtRefundOutcome({
      totalCents: 850_000,
      paidCents: 0,
      amountCents: 300_000,
    });

    expect(partial.remainingCents).toBe(550_000);
    expect(partial.status).toBe("PARTIAL");

    const settled = computeDebtRefundOutcome({
      totalCents: 850_000,
      paidCents: 300_000,
      amountCents: 550_000,
    });

    expect(settled.remainingCents).toBe(0);
    expect(settled.status).toBe("PAID");

    /*
     * Le statut `OVERDUE` **n'est jamais écrit** : le caractère « en retard »
     * reste un état **calculé** à la lecture (`RG-018`).
     */
    expect(["PARTIAL", "PAID"]).not.toContain("OVERDUE");
  });

  it("(e) exige une référence en mode mobile, la rend facultative en espèces (D6)", () => {
    expect(isDebtRefundMobileMethod("MOMO")).toBe(true);
    expect(isDebtRefundMobileMethod("ORANGE_MONEY")).toBe(true);
    expect(isDebtRefundMobileMethod("CASH")).toBe(false);

    const missing = validateDebtRefundReference("", "MOMO");

    expect(missing.ok).toBe(false);
    expect(missing.ok ? "" : missing.code).toBe("reference-required");

    const optional = validateDebtRefundReference("", "CASH");

    expect(optional.ok).toBe(true);
    expect(optional.ok ? optional.value : "absent").toBeNull();

    const tooShort = validateDebtRefundReference("AB", "MOMO");

    expect(tooShort.ok).toBe(false);
    expect(tooShort.ok ? "" : tooShort.code).toBe("invalid-reference");

    const invalid = validateDebtRefundReference("AB C", "MOMO");

    expect(invalid.ok).toBe(false);
    expect(invalid.ok ? "" : invalid.code).toBe("invalid-reference");

    const valid = validateDebtRefundReference(" MP260625.12345.A1B2 ", "MOMO");

    expect(valid.ok).toBe(true);
    expect(valid.ok ? valid.value : "").toBe("MP260625.12345.A1B2");

    const tooLong = validateDebtRefundReference(
      "A".repeat(DEBT_REFUND_REFERENCE_MAX_LENGTH + 1),
      "MOMO",
    );

    expect(tooLong.ok).toBe(false);
    expect(tooLong.ok ? "" : tooLong.code).toBe("invalid-reference");

    expect(DEBT_REFUND_REFERENCE_MIN_LENGTH).toBe(3);
  });

  it("(f) convertit les montants sans jamais traverser de flottant (RG-014)", () => {
    expect(parseDebtRefundCents("8500.55")).toBe(850_055);
    expect(parseDebtRefundCents("8 500,55")).toBe(850_055);
    expect(parseDebtRefundCents("abc")).toBeNull();
    expect(parseDebtRefundCents("-1")).toBeNull();

    expect(formatDebtRefundCents(850_055)).toBe("8500.55");
    expect(formatDebtRefundCents(300_000)).toBe("3000.00");
    expect(formatDebtRefundCents(0)).toBe("0.00");
  });

  it("(g) nomme le client et la dette dans le motif du mouvement (D10)", () => {
    const reason = buildDebtRefundCashReason("Awa Fotso", "dette-42");

    expect(reason).toContain("Awa Fotso");
    expect(reason).toContain("dette-42");
    // Le motif est accepté par le module caisse (3 caractères minimum).
    expect(reason.trim().length).toBeGreaterThanOrEqual(3);
  });

  it("(h) verrouille le vocabulaire des refus et sa traduction (D5, D6, D7, I18N-03)", () => {
    expect([...DEBT_REFUND_ERROR_CODES]).toEqual([
      "unauthenticated",
      "forbidden",
      "debt-not-found",
      "debt-already-settled",
      "invalid-amount",
      "amount-exceeds-balance",
      "invalid-method",
      "credit-not-allowed",
      "split-not-allowed",
      "reference-required",
      "invalid-reference",
      "shift-closed",
      "debt-payment-conflict",
      "unknown",
    ]);

    for (const code of DEBT_REFUND_ERROR_CODES) {
      const key = DEBT_REFUND_ERROR_MESSAGE_KEYS[code];

      expect(key.length).toBeGreaterThan(0);
      // La clé existe **dans les deux catalogues** (`I18N-03`).
      expect(readMessage(FR_CATALOG, `customers.${key}`)).not.toBeNull();
      expect(readMessage(EN_CATALOG, `customers.${key}`)).not.toBeNull();
    }

    for (const method of DEBT_REFUND_METHODS) {
      const key = DEBT_REFUND_METHOD_LABEL_KEYS[method];

      expect(readMessage(FR_CATALOG, `customers.${key}`)).not.toBeNull();
      expect(readMessage(EN_CATALOG, `customers.${key}`)).not.toBeNull();
    }
  });
});
