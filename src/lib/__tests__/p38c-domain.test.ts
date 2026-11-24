import { PaymentMethod, Prisma, TicketStatus } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  MANAGER_AUTHORIZATION_SCOPE_BINDINGS,
  MANAGER_AUTHORIZATION_SCOPES,
  buildManagerAuthorizationPayload,
  isManagerAuthorizationPayload,
  isManagerAuthorizationSaleIdentical,
  isManagerAuthorizationSaleBinding,
  isSaleBoundManagerAuthorizationScope,
  managerAuthorizationScopeRequiresSaleBinding,
} from "@/lib/manager-authorization";
import {
  REFUND_BATCH_PREFIX,
  REFUND_ERROR_CODES,
  buildRestockBatchNumber,
  formatRefundCents,
  parseRefundCents,
  validateRefundReason,
  validateRestockExpirationDate,
} from "@/lib/pos-refund";
import {
  computeExpectedCash,
  isCollectedSale,
  isPaidSale,
  saleCashReceived,
  splitPaymentsByMethod,
} from "@/server/cash/shift-math";

/**
 * Tests du **domaine pur** du remboursement — sous-lot `P3.8c`
 * (`FCT-408`, `RG-001`, `RG-022`, `RG-025`, `SEC-01`, `SEC-02`, `NFR-06`).
 *
 * ## Ce que ce fichier prouve, sans base de données
 *
 * - la **portée `REFUND`** existe dans le catalogue unique du PIN Manager et
 *   est la **seule** portée **liée à une vente** (`D2`) ;
 * - la charge utile signée porte **exactement** la vente visée : un jeton
 *   `REFUND` sans vente exploitable est **rejeté** (`D2`) ;
 * - le **numéro de lot de restitution** est **déterministe** (`D5`) ;
 * - la **péremption** du lot de restitution est **obligatoire** et
 *   **validée** (`D5`, `FCT-507`) ;
 * - les **deux agrégats** sont **distincts** : une vente `REFUNDED` reste
 *   comptée dans l'agrégat de **caisse** et **sort** de l'agrégat
 *   **commercial** (`D9`, `RG-022`).
 */

/** Identifiant d'une vente, utilisé dans les liaisons. */
const SALE_ID = "sale-p38c-1";

/** Autre identifiant de vente — pour prouver la liaison. */
const OTHER_SALE_ID = "sale-p38c-2";

describe("portée REFUND — vocabulaire du PIN Manager (D2)", () => {
  it("déclare les quatre portées dans le catalogue unique", () => {
    // Le catalogue est la **seule** source de vérité : il réunit les deux
    // portées de `P3.4`, la portée du retour au prix de détail (`RG-008`) et
    // la portée du remboursement (`FCT-408`, `P3.8c`).
    expect(MANAGER_AUTHORIZATION_SCOPES).toEqual([
      "DISCOUNT",
      "CANCEL_ITEM",
      "DETAIL_PRICE",
      "REFUND",
    ]);
  });

  it("lie la portée REFUND à une vente, et elle seule", () => {
    // `DETAIL_PRICE` est liée à une **ligne**, `REFUND` à une **vente** : les
    // deux liaisons sont **exclusives**.
    expect(managerAuthorizationScopeRequiresSaleBinding("REFUND")).toBe(true);
    expect(managerAuthorizationScopeRequiresSaleBinding("DETAIL_PRICE")).toBe(
      false,
    );
    expect(managerAuthorizationScopeRequiresSaleBinding("DISCOUNT")).toBe(false);
    expect(managerAuthorizationScopeRequiresSaleBinding("CANCEL_ITEM")).toBe(
      false,
    );

    expect(isSaleBoundManagerAuthorizationScope("REFUND")).toBe(true);
    expect(isSaleBoundManagerAuthorizationScope("DISCOUNT")).toBe(false);
  });

  it("garde le catalogue et la table de propriétés synchronisés", () => {
    // La table est typée `satisfies Record<ManagerAuthorizationScope, …>` :
    // le compilateur refuse toute divergence. Le test verrouille la
    // **forme** attendue de cette parité.
    expect(Object.keys(MANAGER_AUTHORIZATION_SCOPE_BINDINGS).sort()).toEqual(
      [...MANAGER_AUTHORIZATION_SCOPES].sort(),
    );
    expect(MANAGER_AUTHORIZATION_SCOPE_BINDINGS["REFUND"]).toEqual({
      requiresLineBinding: false,
      requiresSaleBinding: true,
    });
  });

  it("scelle la vente visée dans la charge utile signée", () => {
    const payload = buildManagerAuthorizationPayload({
      sub: "manager-1",
      scope: "REFUND",
      jti: "jti-p38c-1",
      exp: 1_800_000_000,
      reason: "Marchandise défectueuse",
      sale: { saleId: SALE_ID },
    });

    expect(payload.sale?.saleId).toBe(SALE_ID);
    expect(payload.line).toBeUndefined();
    expect(isManagerAuthorizationPayload(payload)).toBe(true);
  });

  it("rejette une charge utile REFUND sans vente exploitable", () => {
    // Un remboursement ne peut pas viser une vente non identifiée : le
    // système échoue **du côté sûr**.
    expect(
      isManagerAuthorizationPayload({
        sub: "manager-1",
        scope: "REFUND",
        jti: "jti-p38c-2",
        exp: 1_800_000_000,
        reason: "Marchandise défectueuse",
      }),
    ).toBe(false);

    expect(
      isManagerAuthorizationPayload({
        sub: "manager-1",
        scope: "REFUND",
        jti: "jti-p38c-3",
        exp: 1_800_000_000,
        reason: "Marchandise défectueuse",
        sale: { saleId: "" },
      }),
    ).toBe(false);
  });

  it("compare la vente scellée à la vente visée, exactement", () => {
    expect(isManagerAuthorizationSaleBinding({ saleId: SALE_ID })).toBe(true);
    expect(isManagerAuthorizationSaleBinding({ saleId: "" })).toBe(false);
    expect(isManagerAuthorizationSaleBinding(null)).toBe(false);

    // Un jeton émis pour une vente ne peut pas rembourser une autre.
    expect(
      isManagerAuthorizationSaleIdentical({ saleId: SALE_ID }, SALE_ID),
    ).toBe(true);
    expect(
      isManagerAuthorizationSaleIdentical({ saleId: SALE_ID }, OTHER_SALE_ID),
    ).toBe(false);
  });
});

describe("lot de restitution — règles de saisie (D5)", () => {
  it("construit un numéro de lot déterministe", () => {
    expect(buildRestockBatchNumber("REC-20260101-0001", 1)).toBe(
      `${REFUND_BATCH_PREFIX}REC-20260101-0001-1`,
    );
    expect(buildRestockBatchNumber("REC-20260101-0001", 3)).toBe(
      `${REFUND_BATCH_PREFIX}REC-20260101-0001-3`,
    );

    // La fonction est **pure** : deux appels donnent le même numéro.
    expect(buildRestockBatchNumber("REC-20260101-0001", 2)).toBe(
      buildRestockBatchNumber("REC-20260101-0001", 2),
    );
  });

  it("exige une péremption, et la valide", () => {
    // La péremption est **obligatoire** : elle est fournie par l'opérateur.
    expect(validateRestockExpirationDate("")).toEqual({
      ok: false,
      code: "expiration-date-required",
    });

    // Une date **impossible** est refusée.
    expect(validateRestockExpirationDate("2026-02-31")).toEqual({
      ok: false,
      code: "invalid-expiration-date",
    });
    expect(validateRestockExpirationDate("2026-13-01")).toEqual({
      ok: false,
      code: "invalid-expiration-date",
    });
    expect(validateRestockExpirationDate("31/12/2026")).toEqual({
      ok: false,
      code: "invalid-expiration-date",
    });

    // Une date **valide** est acceptée.
    const valid = validateRestockExpirationDate("2026-12-31");

    expect(valid.ok).toBe(true);

    if (!valid.ok) {
      return;
    }

    expect(valid.value.getFullYear()).toBe(2026);
    expect(valid.value.getMonth()).toBe(11);
    expect(valid.value.getDate()).toBe(31);
  });

  it("exige un motif de remboursement", () => {
    expect(validateRefundReason("  ")).toEqual({
      ok: false,
      code: "reason-required",
    });
    expect(validateRefundReason("ab")).toEqual({
      ok: false,
      code: "reason-required",
    });

    const valid = validateRefundReason("  Marchandise   défectueuse  ");

    expect(valid.ok).toBe(true);

    if (!valid.ok) {
      return;
    }

    expect(valid.value).toBe("Marchandise défectueuse");
  });

  it("fige le vocabulaire des refus", () => {
    expect(REFUND_ERROR_CODES).toContain("sale-already-refunded");
    expect(REFUND_ERROR_CODES).toContain("shift-closed");
    expect(REFUND_ERROR_CODES).toContain("manager-authorization-invalid");
    expect(REFUND_ERROR_CODES).toContain("insufficient-momo-float");
    expect(REFUND_ERROR_CODES).toContain("insufficient-orange-float");
    expect(REFUND_ERROR_CODES).toContain("expiration-date-required");
  });

  it("convertit les montants en centimes entiers, sans flottant (RG-014)", () => {
    expect(parseRefundCents("11500.00")).toBe(1_150_000);
    expect(parseRefundCents("11500")).toBe(1_150_000);
    expect(parseRefundCents("0.05")).toBe(5);
    expect(parseRefundCents("abc")).toBeNull();

    expect(formatRefundCents(1_150_000)).toBe("11500.00");
    expect(formatRefundCents(5)).toBe("0.05");
    expect(formatRefundCents(0)).toBe("0.00");
  });
});

describe("deux agrégats distincts — caisse et chiffre d'affaires (D9)", () => {
  /** Vente encaissée de 11 500 FCFA en espèces, désormais remboursée. */
  const refundedSale = {
    status: TicketStatus.REFUNDED,
    paymentMethod: PaymentMethod.CASH,
    totalAmount: new Prisma.Decimal("11500.00"),
    amountTendered: new Prisma.Decimal("11500.00"),
    changeGiven: new Prisma.Decimal("0.00"),
    payments: [{ method: PaymentMethod.CASH, amount: new Prisma.Decimal("11500.00") }],
  };

  it("compte la vente remboursée dans l'agrégat de caisse", () => {
    // L'argent de la vente **est entré** dans le tiroir : il y reste
    // compté, même après le remboursement.
    expect(isCollectedSale(refundedSale)).toBe(true);
    expect(saleCashReceived(refundedSale).toFixed(2)).toBe("11500.00");
  });

  it("exclut la vente remboursée de l'agrégat commercial", () => {
    // Une vente remboursée **n'est pas** du chiffre d'affaires.
    expect(isPaidSale(refundedSale)).toBe(false);

    const byMethod = splitPaymentsByMethod([refundedSale]);

    expect(byMethod.cash.toFixed(2)).toBe("0.00");
    expect(byMethod.momo.toFixed(2)).toBe("0.00");
    expect(byMethod.orangeMoney.toFixed(2)).toBe("0.00");
    expect(byMethod.credit.toFixed(2)).toBe("0.00");
  });

  it("neutralise la vente et son remboursement dans un même shift", () => {
    // Même shift : l'encaissement et la sortie se compensent — l'attendu
    // du tiroir est **zéro**, et **jamais** −11 500.
    const expected = computeExpectedCash({
      startingCash: new Prisma.Decimal("0.00"),
      cashReceived: saleCashReceived(refundedSale),
      payInTotal: new Prisma.Decimal("0.00"),
      payOutTotal: new Prisma.Decimal("0.00"),
      refundTotal: new Prisma.Decimal("11500.00"),
    });

    expect(expected.toFixed(2)).toBe("0.00");
  });

  it("sépare les deux shifts quand le remboursement est postérieur", () => {
    // Ancien shift : l'encaissement y reste compté (+11 500).
    const oldExpected = computeExpectedCash({
      startingCash: new Prisma.Decimal("0.00"),
      cashReceived: saleCashReceived(refundedSale),
      payInTotal: new Prisma.Decimal("0.00"),
      payOutTotal: new Prisma.Decimal("0.00"),
      refundTotal: new Prisma.Decimal("0.00"),
    });

    expect(oldExpected.toFixed(2)).toBe("11500.00");

    // Shift courant : la sortie de l'argent (−11 500).
    const newExpected = computeExpectedCash({
      startingCash: new Prisma.Decimal("0.00"),
      cashReceived: new Prisma.Decimal("0.00"),
      payInTotal: new Prisma.Decimal("0.00"),
      payOutTotal: new Prisma.Decimal("0.00"),
      refundTotal: new Prisma.Decimal("11500.00"),
    });

    expect(newExpected.toFixed(2)).toBe("-11500.00");
  });
});
