import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

import type { ProductErrorCode } from "@/lib/product-messages";
import { PRODUCT_UNITS, PRODUCT_VISUALS } from "@/lib/product-options";
import {
  parseFcfaAmount,
  parseQuantity,
  validateProductInput,
  type ProductValidationResult,
  type RawProductInput,
} from "@/server/stock/product-validation";

/**
 * Tests de validation d'un produit — `FCT-502`, `RG-014`.
 *
 * ## Ce qui est vérifié
 *
 * 1. la saisie des **montants** : entiers en FCFA, convertis en `Decimal`
 *    **depuis la chaîne** (jamais par un aller-retour par `Float`) ;
 * 2. la cohérence des **prix de gros** (prix de gros ≤ prix de vente, seuil
 *    de gros obligatoire dès qu'un prix de gros existe) ;
 * 3. l'**intégrité du pack** (taille strictement positive, produit détail
 *    distinct du produit lui-même, carton parent ↔ détail) ;
 * 4. la **liste blanche** des unités et des visuels.
 */

/**
 * Construit une saisie produit valide.
 *
 * @param overrides Valeurs à remplacer.
 * @returns La saisie.
 */
function buildInput(overrides: Partial<RawProductInput> = {}): RawProductInput {
  return {
    name: "Riz Dinor 5kg",
    barcode: "6134001234501",
    categoryId: "categorie-epicerie",
    unit: "sac",
    costPrice: "3200",
    sellPrice: "3800",
    wholesalePrice: "",
    wholesaleMinQty: "",
    alertThreshold: "5",
    image3dUrl: "",
    isParentPack: false,
    childProductId: "",
    packSize: "",
    ...overrides,
  };
}

/**
 * Vérifie qu'une saisie est refusée avec le code d'erreur attendu.
 *
 * @param result Résultat de la validation.
 * @param code Code d'erreur attendu.
 */
function expectValidationError(
  result: ProductValidationResult,
  code: ProductErrorCode,
): void {
  expect(result.ok).toBe(false);
  expect(result.ok ? null : result.code).toBe(code);
}

describe("validation produit — montants (RG-029, RG-014)", () => {
  it("accepte un montant entier en FCFA et l'assimile au séparateur de milliers", () => {
    expect(parseFcfaAmount("3 200")).toBe("3200");
    expect(parseFcfaAmount("3\u00A0200")).toBe("3200");
    expect(parseFcfaAmount(" 3800 ")).toBe("3800");
  });

  it("refuse un montant décimal ou non numérique", () => {
    expect(parseFcfaAmount("3200.50")).toBeNull();
    expect(parseFcfaAmount("trois mille")).toBeNull();
    expect(parseFcfaAmount("-100")).toBeNull();
  });

  it("construit le Decimal depuis la chaîne, sans passer par un Float", () => {
    const result = validateProductInput(
      buildInput({ costPrice: "3\u00A0200", sellPrice: "3800" }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.costPrice).toBeInstanceOf(Prisma.Decimal);
    expect(result.value.costPrice.toString()).toBe("3200");
    expect(result.value.sellPrice.toString()).toBe("3800");
  });

  it("refuse un prix d'achat ou de vente non entier", () => {
    expect(validateProductInput(buildInput({ costPrice: "3200.5" })).ok).toBe(
      false,
    );
    expect(validateProductInput(buildInput({ sellPrice: "abc" })).ok).toBe(false);
  });
});

describe("validation produit — prix de gros (FCT-502)", () => {
  it("exige un seuil de gros dès qu'un prix de gros est renseigné", () => {
    const result = validateProductInput(
      buildInput({ wholesalePrice: "3500" }),
    );

    expectValidationError(result, "invalid-wholesale-min-qty");
  });

  it("refuse un prix de gros supérieur au prix de vente", () => {
    const result = validateProductInput(
      buildInput({ wholesalePrice: "3900", wholesaleMinQty: "10" }),
    );

    expectValidationError(result, "wholesale-inconsistent");
  });

  it("accepte un prix de gros cohérent", () => {
    const result = validateProductInput(
      buildInput({ wholesalePrice: "3500", wholesaleMinQty: "10" }),
    );

    expect(result.ok).toBe(true);
    expect(result.ok && result.value.wholesalePrice?.toString()).toBe("3500");
    expect(result.ok && result.value.wholesaleMinQty).toBe(10);
  });
});

describe("validation produit — pack carton → détail (FCT-502, RG-002)", () => {
  it("refuse une taille de pack nulle ou négative", () => {
    const result = validateProductInput(
      buildInput({
        isParentPack: true,
        childProductId: "produit-detail",
        packSize: "0",
      }),
    );

    expectValidationError(result, "invalid-pack-size");
  });

  it("refuse qu'un produit soit son propre détail", () => {
    const result = validateProductInput(
      buildInput({
        isParentPack: true,
        childProductId: "produit-detail",
        packSize: "24",
      }),
      { selfId: "produit-detail" },
    );

    expectValidationError(result, "invalid-child");
  });

  it("exige un détail et une taille pour un carton parent", () => {
    const result = validateProductInput(
      buildInput({ isParentPack: true, childProductId: "produit-detail" }),
    );

    expectValidationError(result, "pack-incomplete");
  });

  it("refuse un détail sur un produit qui n'est pas un carton", () => {
    const result = validateProductInput(
      buildInput({ childProductId: "produit-detail" }),
    );

    expectValidationError(result, "pack-incomplete");
  });

  it("refuse une taille de pack sur un produit qui n'est pas un carton", () => {
    const result = validateProductInput(
      buildInput({ packSize: "24" }),
    );

    expectValidationError(result, "invalid-pack-size");
  });

  it("accepte un carton parent complet", () => {
    const result = validateProductInput(
      buildInput({
        isParentPack: true,
        childProductId: "produit-detail",
        packSize: "24",
      }),
    );

    expect(result.ok).toBe(true);
    expect(result.ok && result.value.isParentPack).toBe(true);
    expect(result.ok && result.value.packSize).toBe(24);
  });
});

describe("validation produit — listes blanches (FCT-502, UI-01)", () => {
  it("refuse une unité hors vocabulaire", () => {
    expect(validateProductInput(buildInput({ unit: "tonne" })).ok).toBe(false);
    expect(validateProductInput(buildInput({ unit: "sac" })).ok).toBe(true);
  });

  it("refuse un visuel hors liste blanche", () => {
    expect(
      validateProductInput(buildInput({ image3dUrl: "/visuels/externe.png" })).ok,
    ).toBe(false);
    expect(
      validateProductInput(
        buildInput({ image3dUrl: PRODUCT_VISUALS[0]?.value ?? "" }),
      ).ok,
    ).toBe(true);
  });

  it("expose un vocabulaire d'unité aligné sur le seed", () => {
    expect(PRODUCT_UNITS.map((unit) => unit.value)).toContain("sac");
    expect(PRODUCT_UNITS.map((unit) => unit.value)).toContain("carton");
    expect(PRODUCT_UNITS.map((unit) => unit.value)).toContain("boîte");
  });
});

describe("validation produit — quantités et nom", () => {
  it("accepte un seuil d'alerte quantitatif", () => {
    expect(parseQuantity("5")).toBe(5);
    expect(parseQuantity("2.5")).toBe(2.5);
    expect(parseQuantity("-1")).toBeNull();
    expect(parseQuantity("abc")).toBeNull();
  });

  it("refuse un nom trop court ou sans lettre", () => {
    expect(validateProductInput(buildInput({ name: "R" })).ok).toBe(false);
    expect(validateProductInput(buildInput({ name: "1234" })).ok).toBe(false);
    expect(validateProductInput(buildInput({ name: "Riz" })).ok).toBe(true);
  });

  it("refuse un code-barres trop court ou déjà invalide", () => {
    expect(validateProductInput(buildInput({ barcode: "12" })).ok).toBe(false);
    expect(validateProductInput(buildInput({ barcode: "" })).ok).toBe(true);
  });
});
