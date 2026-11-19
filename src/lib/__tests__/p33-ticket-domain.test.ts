import { describe, expect, it } from "vitest";

import { cartAfterSuspension, CART_MAX_NOTE_LENGTH } from "@/lib/pos-cart";
import {
  checkTicketDiscount,
  computeTicketLineAmounts,
  formatTicketInvoiceNo,
  mergeTicketNames,
  parseTicketInvoiceSequence,
  priceTicketLine,
  TICKET_AUDIT_ACTIONS,
  TICKET_MAX_NOTE_LENGTH,
  TICKET_NAME_MAX_LENGTH,
  TICKET_NAME_MIN_LENGTH,
  ticketBusinessDayKey,
  validateTicketName,
} from "@/lib/pos-ticket";

/**
 * Tests du **domaine des tickets suspendus** — sous-lot `P3.3` (`FCT-307`,
 * `RG-013`, `AD-18`).
 *
 * ## Ce que ces tests verrouillent
 *
 * 1. le **nommage obligatoire** du ticket (`FCT-307`) ;
 * 2. le **format** du numéro `SUSP-YYYYMMDD-XXXX` (ticket suspendu,
 *    `CDC v2.11`) et `REC-YYYYMMDD-XXXX` (vente validée, `P3.8`) ;
 * 3. le **jour d'affaires** de la boutique (Cameroun, `UTC+01:00`) ;
 * 4. le **vocabulaire** des actions d'audit (`SEC-01`).
 */

describe("tickets suspendus — nommage obligatoire (FCT-307)", () => {
  it("refuse un nom vide", () => {
    expect(validateTicketName("")).toEqual({
      ok: false,
      code: "ticket-name-required",
    });
  });

  it("refuse un nom composé uniquement d'espaces", () => {
    expect(validateTicketName("   ").ok).toBe(false);
  });

  it("refuse un nom trop court", () => {
    expect(validateTicketName("A").ok).toBe(false);
    expect(
      validateTicketName("A".repeat(TICKET_NAME_MIN_LENGTH - 1)).ok,
    ).toBe(false);
  });

  it("accepte un nom assez long", () => {
    const result = validateTicketName("Client Marie");

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value).toBe("Client Marie");
  });

  it("normalise les espaces et borne la longueur", () => {
    const result = validateTicketName(`  Client    Marie  ${"x".repeat(200)}`);

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.startsWith("Client Marie ")).toBe(true);
    expect(result.value.length).toBe(TICKET_NAME_MAX_LENGTH);
  });

  it("compose le nom d'un ticket issu d'une fusion", () => {
    expect(mergeTicketNames("Client Marie", "Client Paul")).toBe(
      "Client Marie + Client Paul",
    );
    expect(
      mergeTicketNames("a".repeat(TICKET_NAME_MAX_LENGTH), "b").length,
    ).toBe(TICKET_NAME_MAX_LENGTH);
  });
});

describe("tickets suspendus — numéro de ticket (AD-18.2, CDC v2.11)", () => {
  it("compose un numéro de ticket suspendu au format SUSP-YYYYMMDD-XXXX", () => {
    expect(formatTicketInvoiceNo("2026-01-19", 1)).toBe("SUSP-20260119-0001");
    expect(formatTicketInvoiceNo("2026-01-19", 42)).toBe("SUSP-20260119-0042");
    expect(formatTicketInvoiceNo("2026-01-19", 9_999)).toBe(
      "SUSP-20260119-9999",
    );
  });

  it("compose un numéro de reçu au format REC-YYYYMMDD-XXXX", () => {
    // La séquence `REC-` est celle de la **vente validée** (`P3.8`) : elle
    // est distincte de celle des tickets suspendus (`CDC v2.11`).
    expect(formatTicketInvoiceNo("2026-01-19", 1, "REC")).toBe(
      "REC-20260119-0001",
    );
    expect(formatTicketInvoiceNo("2026-01-19", 42, "REC")).toBe(
      "REC-20260119-0042",
    );
  });

  it("extrait le rang du jour d'un numéro", () => {
    expect(parseTicketInvoiceSequence("SUSP-20260119-0042")).toBe(42);
    expect(parseTicketInvoiceSequence("SUSP-20260119-0042")).not.toBeNull();
  });

  it("n'extrait pas le rang d'un numéro de reçu", () => {
    // Les deux séquences sont **indépendantes** : un numéro `REC-` n'est pas
    // un rang de ticket suspendu.
    expect(parseTicketInvoiceSequence("REC-20260119-0042")).toBeNull();
    expect(parseTicketInvoiceSequence("REC-20260119-0042", "REC")).toBe(42);
  });

  it("rejette un numéro hors format", () => {
    expect(parseTicketInvoiceSequence("SUSP-20260119-42")).toBeNull();
    expect(parseTicketInvoiceSequence("CMD-20260119-0042")).toBeNull();
    expect(parseTicketInvoiceSequence("")).toBeNull();
  });

  it("calcule le jour d'affaires sur le fuseau de la boutique", () => {
    // 23 h 30 UTC du 19 janvier = 00 h 30 du 20 janvier à Yaoundé.
    expect(ticketBusinessDayKey(new Date("2026-01-19T23:30:00.000Z"))).toBe(
      "2026-01-20",
    );
    // 21 h 30 UTC du 19 janvier = 22 h 30 du 19 janvier à Yaoundé.
    expect(ticketBusinessDayKey(new Date("2026-01-19T21:30:00.000Z"))).toBe(
      "2026-01-19",
    );
  });
});

describe("tickets suspendus — panier vidé (FCT-307, AD-18.3)", () => {
  it("vide le panier une fois la suspension confirmée", () => {
    const cart = cartAfterSuspension();

    expect(cart.lines).toHaveLength(0);
    expect(cart.customerId).toBeNull();
    expect(cart.sourceTicketId).toBeNull();
  });
});

describe("tickets suspendus — note de ligne (FCT-305)", () => {
  it("aligne la borne de note du ticket sur celle du panier", () => {
    // La note est jointe lors d'une fusion de lignes de même produit : la
    // borne du ticket doit rester celle du panier, pour qu'une note
    // restaurée ne soit pas tronquée differently.
    expect(TICKET_MAX_NOTE_LENGTH).toBe(CART_MAX_NOTE_LENGTH);
  });
});

describe("tickets suspendus — tarification partagée (RG-008, D1)", () => {
  it("applique le prix de gros au seuil inclusif", () => {
    const below = priceTicketLine({
      detailUnitPriceCents: 35_000,
      wholesaleUnitPriceCents: 32_000,
      wholesaleMinQtyMilli: 10_000,
      quantityMilli: 9_999,
      discountCents: 0,
    });

    expect(below.isWholesale).toBe(false);
    expect(below.unitPriceCents).toBe(35_000);

    const atThreshold = priceTicketLine({
      detailUnitPriceCents: 35_000,
      wholesaleUnitPriceCents: 32_000,
      wholesaleMinQtyMilli: 10_000,
      quantityMilli: 10_000,
      discountCents: 0,
    });

    expect(atThreshold.isWholesale).toBe(true);
    expect(atThreshold.unitPriceCents).toBe(32_000);
    expect(atThreshold.subTotalCents).toBe(320_000);
    expect(atThreshold.totalCents).toBe(320_000);
  });

  it("ne bascule jamais sans prix de gros", () => {
    const pricing = priceTicketLine({
      detailUnitPriceCents: 38_000,
      wholesaleUnitPriceCents: null,
      wholesaleMinQtyMilli: 10_000,
      quantityMilli: 20_000,
      discountCents: 0,
    });

    expect(pricing.isWholesale).toBe(false);
    expect(pricing.unitPriceCents).toBe(38_000);
  });

  it("calcule les montants en centimes entiers, avec arrondi commercial", () => {
    // 3,35 × 1,5 = 5,025 → 5,03 (demi-supérieur, jamais 5,02).
    const amounts = computeTicketLineAmounts({
      unitPriceCents: 335,
      quantityMilli: 1_500,
      discountCents: 0,
    });

    expect(amounts.subTotalCents).toBe(503);
    expect(amounts.totalCents).toBe(503);
  });

  it("borne la remise au total brut de la ligne", () => {
    const amounts = computeTicketLineAmounts({
      unitPriceCents: 100,
      quantityMilli: 1_000,
      discountCents: 5_000,
    });

    expect(amounts.subTotalCents).toBe(100);
    expect(amounts.discountCents).toBe(100);
    expect(amounts.totalCents).toBe(0);
  });
});

describe("tickets suspendus — remise bornée à 10 % (RG-009)", () => {
  it("accepte une remise exactement égale à 10 %", () => {
    expect(checkTicketDiscount(10_000, 1_000)).toBeNull();
  });

  it("refuse une remise supérieure à 10 %", () => {
    expect(checkTicketDiscount(10_000, 1_001)).toBe("discount-requires-pin");
  });

  it("refuse une remise négative ou supérieure au total brut", () => {
    expect(checkTicketDiscount(10_000, -1)).toBe("invalid-discount");
    expect(checkTicketDiscount(10_000, 10_001)).toBe("invalid-discount");
  });
});

describe("tickets suspendus — vocabulaire d'audit (SEC-01)", () => {
  it("fige les actions du journal", () => {
    expect(TICKET_AUDIT_ACTIONS.SUSPEND).toBe("TICKET_SUSPEND");
    expect(TICKET_AUDIT_ACTIONS.RESUME).toBe("TICKET_RESUME");
    expect(TICKET_AUDIT_ACTIONS.MERGE).toBe("TICKET_MERGE");
    expect(TICKET_AUDIT_ACTIONS.DELETE).toBe("TICKET_DELETE");
  });
});
