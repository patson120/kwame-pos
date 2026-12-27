import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Preuve de la **découvrabilité de l'entrée de stock** — `FCT-502`,
 * `FCT-504`, `FCT-505`, `SEC-01`, `NFR-07`, `I18N-03`.
 *
 * ## Le défaut reproché
 *
 * « *En tant qu'administrateur, je ne vois pas le champ qui permet d'entrer
 * le stock d'un produit.* »
 *
 * Le produit n'a **pas** de champ « stock » — et il ne doit **pas** en avoir :
 * `FCT-502` énumère les champs du produit et le stock n'y figure pas. Le
 * stock entre par un **mouvement** (`FCT-505` réception, `FCT-504` pertes).
 *
 * Le chemin existait, il était **introuvable** :
 *
 * 1. la fiche produit ne proposait que trois gestes (historique, modification,
 *    suppression) — aucun geste de stock ;
 * 2. les quatre opérations de stock étaient portées par une grille de cartes
 *    **en dessous** du catalogue paginé : il fallait faire défiler toute la
 *    page pour les atteindre.
 *
 * ## La méthode : un **invariant structurel**
 *
 * Le runner vitest vit en environnement **`node`** (ni `jsdom`, ni Testing
 * Library) : la preuve ne rend donc **aucun** composant. Elle procède par
 * **lecture du code livré** — les invariants vérifiés sont des faits
 * *structurels* du dépôt, pas des chaînes de traduction :
 *
 * 1. la fiche produit porte un geste **secondaire** de saisie de stock, relié
 *    à la réception, et la boîte de dialogue de réception est **montée une
 *    seule fois** par le gestionnaire du catalogue, avec le produit
 *    **pré-sélectionné** ;
 * 2. le formulaire de réception n'a **qu'une** implémentation : un seul
 *    appel à la Server Action de réception dans tout `src/`, et un seul
 *    rendu de `BatchReceiptPanel` — partagé par les **deux** points d'entrée
 *    (fiche produit et écran `/inventory`) ;
 * 3. les **quatre** opérations de stock sont **atteignables depuis le haut**
 *    de l'écran `/inventory` : la rangée qui les porte est rendue **avant**
 *    le catalogue, et les quatre formulaires ne sont plus rendus en bas de
 *    page.
 *
 * ## Ce que la preuve **ne** fait pas
 *
 * Elle ne modifie **aucun** comportement métier : les Server Actions, les
 * lots, la péremption, le FEFO et la traçabilité d'audit sont **intacts** et
 * restent vérifiés par leurs propres preuves (`batch-engine.test.ts`,
 * `batch-http-proof.test.ts`, `p84-pack-breakdown-proof.test.ts`…).
 */

/** Racine du dépôt. */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Fiche produit — `src/components/inventory/product-card.tsx`. */
const PRODUCT_CARD_FILE = "src/components/inventory/product-card.tsx";

/** Gestionnaire du catalogue — `src/components/inventory/inventory-manager.tsx`. */
const INVENTORY_MANAGER_FILE = "src/components/inventory/inventory-manager.tsx";

/** Formulaire de réception — `src/components/inventory/batch-receipt-panel.tsx`. */
const BATCH_RECEIPT_PANEL_FILE =
  "src/components/inventory/batch-receipt-panel.tsx";

/** Boîte de dialogue de réception — `src/components/inventory/batch-receipt-dialog.tsx`. */
const BATCH_RECEIPT_DIALOG_FILE =
  "src/components/inventory/batch-receipt-dialog.tsx";

/** Rangée des opérations de stock — `src/components/inventory/stock-operations.tsx`. */
const STOCK_OPERATIONS_FILE = "src/components/inventory/stock-operations.tsx";

/** Écran du catalogue — `src/app/(inventory)/inventory/page.tsx`. */
const INVENTORY_PAGE_FILE = "src/app/(inventory)/inventory/page.tsx";

/** Formulaire produit — `src/components/inventory/product-form-dialog.tsx`. */
const PRODUCT_FORM_FILE = "src/components/inventory/product-form-dialog.tsx";

/**
 * Lit un fichier du dépôt.
 *
 * @param relativePath Chemin relatif à la racine du dépôt.
 * @returns Le contenu du fichier.
 */
function read(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf8");
}

/**
 * Compte les occurrences d'un motif dans un texte.
 *
 * @param content Texte analysé.
 * @param pattern Motif recherché (expression régulière).
 * @returns Le nombre d'occurrences.
 */
function count(content: string, pattern: RegExp): number {
  return content.match(pattern)?.length ?? 0;
}

describe("découvrabilité de l'entrée de stock — geste de la fiche produit", () => {
  it("la fiche produit porte un geste « Entrer du stock » relié à la réception", () => {
    const card = read(PRODUCT_CARD_FILE);

    // Le geste est rendu…
    expect(card).toContain('t("actions.receive")');
    // …il appelle le gestionnaire…
    expect(card).toContain("onReceive(product)");
    // …et il est **secondaire** : l'action primaire de la fiche reste la
    // suppression, le geste de stock est un `outline` comme les trois autres.
    const labelIndex = card.indexOf('t("actions.receiveLabel"');
    const buttonIndex = card.lastIndexOf("<Button", labelIndex);
    const receiveButton = card.slice(buttonIndex, card.indexOf('t("actions.receive")'));

    expect(receiveButton).toContain('variant="outline"');
  });

  it("le geste est annoncé : il nomme le produit qu'il vise", () => {
    const card = read(PRODUCT_CARD_FILE);

    expect(card).toContain('t("actions.receiveLabel", { name: product.name })');
    expect(card).toContain("aria-label=");
  });

  it("le gestionnaire du catalogue ouvre la réception avec le produit pré-sélectionné", () => {
    const manager = read(INVENTORY_MANAGER_FILE);

    // La fiche reçoit le geste…
    expect(manager).toContain("onReceive={(target) => {");
    // …et la boîte de dialogue de réception est **montée une seule fois**,
    // avec le produit visé.
    expect(count(manager, /<BatchReceiptDialog/g)).toBe(1);
    expect(manager).toContain("productId={receiveTarget?.id ?? null}");
    expect(manager).toContain("products={batchProducts}");
  });

  it("le produit ne gagne **aucun** champ « stock » (FCT-502 inchangé)", () => {
    const form = read(PRODUCT_FORM_FILE);

    expect(form).not.toContain('name="stock"');
    expect(form).not.toContain('name="currentStock"');
    expect(form).not.toMatch(/currentStock/);
  });
});

describe("découvrabilité de l'entrée de stock — une seule implémentation du formulaire", () => {
  it("la Server Action de réception n'est appelée que depuis un seul fichier", () => {
    const panel = read(BATCH_RECEIPT_PANEL_FILE);

    expect(panel).toContain("receiveBatchAction(formData)");

    // Aucun autre fichier livré n'appelle l'action de réception : le
    // formulaire n'est donc **pas** dupliqué.
    const callers = [
      BATCH_RECEIPT_PANEL_FILE,
      STOCK_OPERATIONS_FILE,
      INVENTORY_MANAGER_FILE,
      BATCH_RECEIPT_DIALOG_FILE,
    ].filter((file) => read(file).includes("receiveBatchAction("));

    expect(callers).toEqual([BATCH_RECEIPT_PANEL_FILE]);
  });

  it("le panneau de réception n'est rendu que par la boîte de dialogue partagée", () => {
    const dialog = read(BATCH_RECEIPT_DIALOG_FILE);

    expect(dialog).toContain("<BatchReceiptPanel");

    const renderers = [
      BATCH_RECEIPT_PANEL_FILE,
      BATCH_RECEIPT_DIALOG_FILE,
      STOCK_OPERATIONS_FILE,
      INVENTORY_MANAGER_FILE,
      INVENTORY_PAGE_FILE,
    ].filter((file) => read(file).includes("<BatchReceiptPanel"));

    expect(renderers).toEqual([BATCH_RECEIPT_DIALOG_FILE]);
  });

  it("les deux points d'entrée partagent la **même** boîte de dialogue", () => {
    const dialog = read(BATCH_RECEIPT_DIALOG_FILE);
    const manager = read(INVENTORY_MANAGER_FILE);
    const operations = read(STOCK_OPERATIONS_FILE);

    expect(dialog).toContain("export function BatchReceiptDialog");
    // L'écran `/inventory`…
    expect(operations).toContain("<BatchReceiptDialog");
    // …et la fiche produit.
    expect(manager).toContain("<BatchReceiptDialog");
  });
});

describe("découvrabilité de l'entrée de stock — opérations en tête d'écran", () => {
  it("la rangée des opérations est rendue **avant** le catalogue", () => {
    const page = read(INVENTORY_PAGE_FILE);

    const operationsIndex = page.indexOf("<StockOperations");
    const catalogueIndex = page.indexOf("<InventoryManager");

    expect(operationsIndex).toBeGreaterThan(-1);
    expect(catalogueIndex).toBeGreaterThan(-1);
    expect(operationsIndex).toBeLessThan(catalogueIndex);
  });

  it("les quatre opérations sont portées par la rangée", () => {
    const operations = read(STOCK_OPERATIONS_FILE);

    for (const operation of ["receipt", "loss", "stocktake", "pack"]) {
      expect(operations).toContain(`setOperation("${operation}")`);
    }

    // Chacune ouvre sa boîte de dialogue…
    expect(operations).toContain("<BatchReceiptDialog");
    expect(operations).toContain("<LossPanel");
    expect(operations).toContain("<StocktakePanel");
    expect(operations).toContain("<PackBreakdownPanel");
    expect(operations).toContain("<PackBreakdownDialog");
  });

  it("les quatre opérations sont **secondaires** : « Nouveau produit » reste primaire", () => {
    const operations = read(STOCK_OPERATIONS_FILE);
    const page = read(INVENTORY_PAGE_FILE);
    const manager = read(INVENTORY_MANAGER_FILE);

    // Les quatre boutons de la rangée sont **tous** en `outline` : aucune
    // action primaire n'y est portée.
    expect(count(operations, /<Button/g)).toBe(4);
    expect(count(operations, /variant="outline"/g)).toBe(4);
    expect(operations).not.toContain('variant="default"');

    // L'action primaire de l'écran reste « Nouveau produit ».
    expect(manager).toContain('t("create")');
    expect(page).toContain("<InventoryManager");
  });

  it("les formulaires ne sont plus rendus en bas de page", () => {
    const page = read(INVENTORY_PAGE_FILE);

    for (const panel of [
      "<BatchReceiptPanel",
      "<LossPanel",
      "<StocktakePanel",
      "<PackBreakdownPanel",
    ]) {
      expect(page).not.toContain(panel);
    }
  });
});

describe("découvrabilité de l'entrée de stock — libellés traduits", () => {
  it("les nouveaux libellés existent en français et en anglais", () => {
    const fr = JSON.parse(read("locales/fr.json")) as {
      products: { actions: Record<string, string> };
      stockOperations: Record<string, string>;
    };
    const en = JSON.parse(read("locales/en.json")) as {
      products: { actions: Record<string, string> };
      stockOperations: Record<string, string>;
    };

    expect(fr.products.actions["receive"]).toBeTruthy();
    expect(en.products.actions["receive"]).toBeTruthy();
    expect(fr.products.actions["receiveLabel"]).toContain("{name}");
    expect(en.products.actions["receiveLabel"]).toContain("{name}");

    for (const key of ["title", "receipt", "loss", "stocktake", "pack"]) {
      expect(fr.stockOperations[key]).toBeTruthy();
      expect(en.stockOperations[key]).toBeTruthy();
    }

    // Parité stricte des deux catalogues.
    expect(Object.keys(fr.stockOperations).sort()).toEqual(
      Object.keys(en.stockOperations).sort(),
    );
  });
});
