import { describe, expect, it } from "vitest";

import {
  buildMovementHref,
  parseMovementQuery,
  toMovementDateRange,
} from "@/lib/movement-query";
import {
  MOVEMENT_TYPES,
  MOVEMENT_TYPE_LABEL_KEYS,
  isMovementType,
  movementReasonMessageKey,
  toMovementTypeKey,
} from "@/lib/movement-types";
import { BATCH_RECEIPT_REASON_CODE } from "@/lib/batch-reason";
import { PACK_BREAKDOWN_REASON_CODE } from "@/lib/pack-reason";
import {
  PURCHASE_ORDER_RECEIPT_REASON_CODE,
} from "@/lib/movement-types";

/**
 * Preuve de l'**historique des mouvements** — `FCT-506`, `I18N-03`.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | Les **sept** types de mouvement du modèle `StockMovement` (§12) sont couverts, et chacun possède une **clé de traduction** |
 * | (b) | Le `type` lu en base est **revalidé** : une valeur inconnue est **écartée**, jamais castée (`FCT-506`) |
 * | (c) | Les motifs **identifiants** (`BATCH_RECEIPT`, `PACK_BREAKDOWN`, `PURCHASE_ORDER`) sont traduits à la lecture ; un motif **saisi** par l'opérateur est affiché tel quel (`I18N-03`) |
 * | (d) | L'état de recherche vit dans l'**URL** : filtres cumulables, valeurs inconnues rejetées, page normalisée |
 * | (e) | La borne de fin de période couvre **toute la journée** |
 * | (f) | L'URL reconstruite pointe vers la route protégée par la permission `stock` (`/inventory/movements`) |
 */

/** Produit de recette (jamais présent en base). */
const PRODUCT_ID = "produit-de-recette";

describe("historique des mouvements — vocabulaire — FCT-506", () => {
  it("(a) couvre les sept types de mouvement du modele et leur libelle traduit", () => {
    expect(MOVEMENT_TYPES).toHaveLength(7);
    expect([...MOVEMENT_TYPES]).toEqual([
      "PURCHASE_IN",
      "SALE_OUT",
      "LOSS_EXPIRED",
      "LOSS_DAMAGED",
      "LOSS_STOLEN",
      "PACK_BREAKDOWN",
      "ADJUSTMENT",
    ]);

    for (const type of MOVEMENT_TYPES) {
      expect(MOVEMENT_TYPE_LABEL_KEYS[type]).toMatch(/^types\./);
    }
  });

  it("(b) revalide le type lu en base et ecarte toute valeur inconnue", () => {
    expect(isMovementType("ADJUSTMENT")).toBe(true);
    expect(isMovementType("SALE_OUT")).toBe(true);
    expect(isMovementType("INVENTORY_ADJUSTMENT")).toBe(false);
    expect(isMovementType("")).toBe(false);

    expect(toMovementTypeKey("PACK_BREAKDOWN")).toBe("PACK_BREAKDOWN");
    // Une valeur inconnue est **ecartee** : elle ne peut pas etre traduite.
    expect(toMovementTypeKey("VENDOR_ENTRY")).toBeNull();
  });

  it("(c) traduit les motifs identifiants et laisse les motifs saisis tels quels", () => {
    expect(movementReasonMessageKey(BATCH_RECEIPT_REASON_CODE)).toBe(
      "reasons.batchReceipt",
    );
    expect(movementReasonMessageKey(PACK_BREAKDOWN_REASON_CODE)).toBe(
      "reasons.packBreakdown",
    );
    expect(movementReasonMessageKey(PURCHASE_ORDER_RECEIPT_REASON_CODE)).toBe(
      "reasons.purchaseOrder",
    );

    // Un motif saisi par l'operateur n'est pas interprete : il est affiche
    // tel quel (l'application ne le traduit pas).
    expect(movementReasonMessageKey("Coupure ENEO")).toBeNull();
    expect(movementReasonMessageKey("")).toBeNull();
  });
});

describe("historique des mouvements — etat de recherche — FCT-506", () => {
  it("(d) lit l'etat de recherche depuis l'URL et rejette les valeurs invalides", () => {
    const state = parseMovementQuery({
      product: PRODUCT_ID,
      q: "  lait  ",
      type: "ADJUSTMENT",
      from: "2026-01-01",
      to: "2026-01-31",
      page: "3",
    });

    expect(state.productId).toBe(PRODUCT_ID);
    expect(state.search).toBe("lait");
    expect(state.type).toBe("ADJUSTMENT");
    expect(state.from).toBe("2026-01-01");
    expect(state.to).toBe("2026-01-31");
    expect(state.page).toBe(3);

    // Un type inconnu est lu comme « pas de filtre ».
    const unknownType = parseMovementQuery({ type: "VENDOR_ENTRY" });

    expect(unknownType.type).toBeNull();

    // Une date impossible (« 31 fevrier ») est rejetee.
    const invalidDate = parseMovementQuery({ from: "2026-02-31" });

    expect(invalidDate.from).toBeNull();

    // Une page invalide est ramenee a 1.
    expect(parseMovementQuery({ page: "-4" }).page).toBe(1);
    expect(parseMovementQuery({ page: "abc" }).page).toBe(1);

    // Une valeur multiple ne garde que la premiere.
    expect(parseMovementQuery({ product: [PRODUCT_ID, "autre"] }).productId).toBe(
      PRODUCT_ID,
    );

    // Aucun parametre : aucun filtre.
    const empty = parseMovementQuery({});

    expect(empty.productId).toBeNull();
    expect(empty.search).toBe("");
    expect(empty.type).toBeNull();
    expect(empty.from).toBeNull();
    expect(empty.to).toBeNull();
    expect(empty.page).toBe(1);
  });

  it("(e) couvre toute la journee de fin de periode", () => {
    const range = toMovementDateRange(
      parseMovementQuery({ from: "2026-01-01", to: "2026-01-31" }),
    );

    expect(range.from).not.toBeNull();
    expect(range.to).not.toBeNull();
    expect(range.from?.getHours()).toBe(0);
    expect(range.from?.getMinutes()).toBe(0);
    expect(range.to?.getHours()).toBe(23);
    expect(range.to?.getMinutes()).toBe(59);
    expect(range.to?.getSeconds()).toBe(59);
  });

  it("(f) reconstruit une URL vers la route protegee par la permission stock", () => {
    expect(buildMovementHref(parseMovementQuery({}))).toBe(
      "/inventory/movements",
    );

    const href = buildMovementHref(
      parseMovementQuery({
        product: PRODUCT_ID,
        q: "lait",
        type: "ADJUSTMENT",
        from: "2026-01-01",
        to: "2026-01-31",
        page: "2",
      }),
    );

    expect(href.startsWith("/inventory/movements?")).toBe(true);
    expect(href).toContain(`product=${PRODUCT_ID}`);
    expect(href).toContain("q=lait");
    expect(href).toContain("type=ADJUSTMENT");
    expect(href).toContain("from=2026-01-01");
    expect(href).toContain("to=2026-01-31");
    expect(href).toContain("page=2");

    // La page 1 n'est jamais ecrite dans l'URL.
    expect(buildMovementHref(parseMovementQuery({ page: "1" }))).toBe(
      "/inventory/movements",
    );
  });
});
