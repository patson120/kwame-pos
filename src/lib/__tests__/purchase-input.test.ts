import { describe, expect, it } from "vitest";

import { parseMoneyInput } from "@/lib/money-input";
import {
  businessDayBounds,
  comparePurchaseOrderOrder,
  formatPurchaseOrderReference,
} from "@/lib/purchase-reference";
import {
  MAX_PURCHASE_ORDER_LINES,
  readPurchaseOrderForm,
  readPurchaseOrderPaymentForm,
  readPurchaseOrderReceiptForm,
  readSupplierForm,
} from "@/server/purchase/forms";
import { parseCountedQuantity, readStocktakeForm } from "@/server/stock/stocktake-form";

/**
 * Preuve de la **lecture des saisies** du module achats et de l'inventaire
 * physique — `FCT-601`, `FCT-602`, `FCT-503`, `FCT-507`, `RG-014`.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | Un montant saisi est lu comme une **chaîne décimale exacte** : il ne transite **jamais** par un `Float` (`RG-014`) |
 * | (b) | Un montant à plus de **deux décimales** est **refusé** (la base stocke en `Decimal(12, 2)`) |
 * | (c) | La **référence** d'un bon de commande est déterministe, lisible et **sans doublon** (`FCT-602`) |
 * | (d) | Le **jour d'affaires** est celui de **Cameroon** (`UTC+01:00`), indépendamment du fuseau du serveur |
 * | (e) | Les formulaires fournisseur, bon de commande, réception, paiement et inventaire physique sont **relus et validés côté serveur** |
 * | (f) | Le **motif** est **obligatoire** dans l'inventaire physique (`RG-004`) |
 */

/** Nombre de millisecondes par minute. */
const MS_PER_MINUTE = 60_000;

describe("achats — lecture des montants — RG-014", () => {
  it("(a) lit un montant saisi comme chaine decimale exacte", () => {
    expect(parseMoneyInput("15000")).toBe("15000.00");
    expect(parseMoneyInput("15000,50")).toBe("15000.50");
    expect(parseMoneyInput("12.5")).toBe("12.50");
    expect(parseMoneyInput("  125  ")).toBe("125.00");
    expect(parseMoneyInput("0")).toBe("0.00");
  });

  it("(b) refuse une saisie invalide ou trop precise", () => {
    expect(parseMoneyInput("")).toBeNull();
    expect(parseMoneyInput("abc")).toBeNull();
    expect(parseMoneyInput("-5")).toBeNull();
    expect(parseMoneyInput("1.234")).toBeNull();
    expect(parseMoneyInput("1 000")).toBeNull();
    expect(parseMoneyInput("12,34,56")).toBeNull();
  });
});

describe("achats — reference d'un bon de commande — FCT-602", () => {
  it("(c) produit une reference deterministe, lisible et sans doublon", () => {
    expect(formatPurchaseOrderReference("2026-01-19", 3)).toBe(
      "CMD-20260119-003",
    );
    expect(formatPurchaseOrderReference("2026-01-19", 3)).toBe(
      formatPurchaseOrderReference("2026-01-19", 3),
    );
    expect(formatPurchaseOrderReference("2026-01-19", 1)).toBe(
      "CMD-20260119-001",
    );
    // Un rang invalide est ramene a 1 : la reference reste lisible.
    expect(formatPurchaseOrderReference("2026-01-19", 0)).toBe(
      "CMD-20260119-001",
    );
    expect(formatPurchaseOrderReference("2026-01-19", -4)).toBe(
      "CMD-20260119-001",
    );
  });

  it("(d) calcule le jour d'affaires sur le fuseau de Cameroon", () => {
    // 2026-01-19T23h30Z est deja le 20 janvier a Cameroon (UTC+01:00).
    const late = businessDayBounds(new Date("2026-01-19T23:30:00.000Z"));

    expect(late.key).toBe("2026-01-20");
    expect(late.start.toISOString()).toBe("2026-01-19T23:00:00.000Z");
    expect(late.end.toISOString()).toBe("2026-01-20T23:00:00.000Z");

    // 2026-01-19T22h30Z est encore le 19 janvier a Cameroon.
    const early = businessDayBounds(new Date("2026-01-19T22:30:00.000Z"));

    expect(early.key).toBe("2026-01-19");
  });

  it("ordonne deux bons de commande de facon totale", () => {
    const left = { id: "b", createdAt: new Date("2026-01-19T10:00:00.000Z") };
    const right = { id: "a", createdAt: new Date("2026-01-19T10:00:00.000Z") };

    expect(comparePurchaseOrderOrder(left, right)).toBeGreaterThan(0);
    expect(comparePurchaseOrderOrder(right, left)).toBeLessThan(0);
    expect(comparePurchaseOrderOrder(left, left)).toBe(0);
  });
});

describe("achats — relecture des formulaires — FCT-601, FCT-602, FCT-507", () => {
  it("(e) relit et valide le formulaire fournisseur", () => {
    const formData = new FormData();
    formData.set("name", "Grossiste du Centre");
    formData.set("phone", "690000000");
    formData.set("company", "Grossiste SARL");
    formData.set("address", "Douala");
    formData.set("unpaidBalance", "125000,50");

    const read = readSupplierForm(formData);

    expect(read.ok).toBe(true);

    if (!read.ok) {
      throw new Error("le formulaire aurait du etre lu");
    }

    expect(read.value.name).toBe("Grossiste du Centre");
    expect(read.value.phone).toBe("690000000");
    expect(read.value.company).toBe("Grossiste SARL");
    expect(read.value.address).toBe("Douala");
    expect(read.value.unpaidBalance).toBe("125000.50");

    // Un nom trop court est refuse.
    const shortName = new FormData();
    shortName.set("name", "A");
    shortName.set("phone", "690000000");
    shortName.set("unpaidBalance", "0");

    const refused = readSupplierForm(shortName);

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      throw new Error("un nom trop court aurait du etre refuse");
    }

    expect(refused.code).toBe("invalid-name");
  });

  it("(e) relit les lignes indexees d'un bon de commande", () => {
    const formData = new FormData();
    formData.set("supplierId", "fournisseur-de-recette");
    formData.set("lineCount", "2");
    formData.set("productId_0", "produit-a");
    formData.set("quantity_0", "3");
    formData.set("unitCost_0", "12.34");
    formData.set("productId_1", "produit-b");
    formData.set("quantity_1", "1");
    formData.set("unitCost_1", "100");

    const read = readPurchaseOrderForm(formData);

    expect(read.ok).toBe(true);

    if (!read.ok) {
      throw new Error("le formulaire aurait du etre lu");
    }

    expect(read.value.lines).toHaveLength(2);
    expect(read.value.lines[0]?.unitCost).toBe("12.34");
    expect(read.value.lines[0]?.quantity).toBe(3);
    expect(read.value.lines[1]?.productId).toBe("produit-b");
    expect(read.value.lines[1]?.unitCost).toBe("100.00");

    // Un bon sans ligne est refuse.
    const empty = new FormData();
    empty.set("supplierId", "fournisseur-de-recette");
    empty.set("lineCount", "0");

    const refused = readPurchaseOrderForm(empty);

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      throw new Error("un bon sans ligne aurait du etre refuse");
    }

    expect(refused.code).toBe("empty-lines");
  });

  it("(e) refuse un bon de commande surdimensionne au lieu de le tronquer", () => {
    const formData = new FormData();
    formData.set("supplierId", "fournisseur-de-recette");
    formData.set("lineCount", String(MAX_PURCHASE_ORDER_LINES + 1));
    formData.set("productId_0", "produit-a");
    formData.set("quantity_0", "1");
    formData.set("unitCost_0", "10.00");

    const read = readPurchaseOrderForm(formData);

    expect(read.ok).toBe(false);

    if (read.ok) {
      throw new Error("un bon surdimensionne aurait du etre refuse");
    }

    expect(read.code).toBe("invalid-line");
  });

  it("(e) relit la reception et le paiement", () => {
    const receipt = new FormData();
    receipt.set("purchaseOrderId", "bon-de-recette");
    receipt.set("lineCount", "1");
    receipt.set("batchNumber_0", "LOT-RECETTE-001");
    receipt.set("expirationDate_0", "2099-01-01");
    receipt.set("openingExpirationDate_0", "2098-12-01");

    const readReceipt = readPurchaseOrderReceiptForm(receipt);

    expect(readReceipt.ok).toBe(true);

    if (!readReceipt.ok) {
      throw new Error("le formulaire aurait du etre lu");
    }

    expect(readReceipt.value.lines[0]?.batchNumber).toBe("LOT-RECETTE-001");
    expect(readReceipt.value.lines[0]?.openingExpirationDate?.getFullYear()).toBe(
      2098,
    );

    // Une date de peremption mal formee est refusee.
    const invalid = new FormData();
    invalid.set("purchaseOrderId", "bon-de-recette");
    invalid.set("lineCount", "1");
    invalid.set("batchNumber_0", "LOT-RECETTE-001");
    invalid.set("expirationDate_0", "2099-02-31");

    const refused = readPurchaseOrderReceiptForm(invalid);

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      throw new Error("une date invalide aurait du etre refusee");
    }

    expect(refused.code).toBe("invalid-expiration-date");

    const payment = new FormData();
    payment.set("purchaseOrderId", "bon-de-recette");
    payment.set("amount", "1250,75");

    const readPayment = readPurchaseOrderPaymentForm(payment);

    expect(readPayment.ok).toBe(true);

    if (!readPayment.ok) {
      throw new Error("le formulaire aurait du etre lu");
    }

    expect(readPayment.value.amount).toBe("1250.75");
  });

  it("(f) relit l'inventaire physique et refuse l'ecart sans motif", () => {
    const formData = new FormData();
    formData.set("productId", "produit-de-recette");
    formData.set("countedQuantity", "12,5");
    formData.set("reason", "Ecart constate en fin de journee");

    const read = readStocktakeForm(formData);

    expect(read.ok).toBe(true);

    if (!read.ok) {
      throw new Error("le formulaire aurait du etre lu");
    }

    expect(read.value.countedQuantity).toBe(12.5);
    expect(read.value.reason).toBe("Ecart constate en fin de journee");
    expect(read.value.surplusExpirationDate).toBeNull();

    // Le motif est **obligatoire** (`RG-004`).
    const withoutReason = new FormData();
    withoutReason.set("productId", "produit-de-recette");
    withoutReason.set("countedQuantity", "12");
    withoutReason.set("reason", "   ");

    const refused = readStocktakeForm(withoutReason);

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      throw new Error("un ecart sans motif aurait du etre refuse");
    }

    expect(refused.code).toBe("missing-reason");

    // Une quantite negative est refusee.
    expect(parseCountedQuantity("-1")).toBeNull();
    expect(parseCountedQuantity("abc")).toBeNull();
    expect(parseCountedQuantity("0")).toBe(0);
  });
});

describe("achats — fuseau du jour d'affaires — FCT-602", () => {
  it("decale le jour d'affaires d'une heure exacte", () => {
    const day = businessDayBounds(new Date("2026-06-15T12:00:00.000Z"));

    expect(day.key).toBe("2026-06-15");
    expect(day.start.getTime()).toBe(
      new Date("2026-06-14T23:00:00.000Z").getTime(),
    );
    expect(day.end.getTime() - day.start.getTime()).toBe(
      24 * 60 * MS_PER_MINUTE,
    );
  });
});
