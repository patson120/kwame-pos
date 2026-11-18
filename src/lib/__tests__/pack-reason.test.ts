import { describe, expect, it } from "vitest";

import enCatalog from "../../../locales/en.json";
import frCatalog from "../../../locales/fr.json";
import {
  PACK_BREAKDOWN_REASON_CODE,
  packReasonMessageKey,
} from "@/lib/pack-reason";

/**
 * Motif des mouvements de stock — `FCT-503`, `RG-002`, `I18N-03`.
 *
 * ## Ce qui est prouvé
 *
 * Une trace d'audit métier ne doit **pas** dépendre de la langue de
 * l'interface : deux administrateurs différents ne doivent pas produire deux
 * traces différentes pour la **même** action.
 *
 * | Contenu | Stocké | Langue |
 * | :--- | :--- | :--- |
 * | identifiant métier `PACK_BREAKDOWN` | **oui** | **indépendante** |
 * | libellé humain « Décomposition carton → détail » | **non** | traduite à la lecture |
 * | motif saisi par l'opérateur | **oui**, tel quel | celle de l'opérateur |
 */

describe("motif de mouvement — identifiant métier stable", () => {
  it("expose un identifiant language-indépendant, pas une phrase", () => {
    expect(PACK_BREAKDOWN_REASON_CODE).toBe("PACK_BREAKDOWN");
    expect(PACK_BREAKDOWN_REASON_CODE).toMatch(/^[A-Z0-9_]+$/);
    expect(PACK_BREAKDOWN_REASON_CODE).not.toContain(" ");
  });

  it("dérive le libellé humain de l'identifiant, au lieu de le stocker", () => {
    expect(packReasonMessageKey(PACK_BREAKDOWN_REASON_CODE)).toBe(
      "movementReasons.packBreakdown",
    );
  });

  it("ne traduit pas un motif saisi par l'opérateur", () => {
    expect(packReasonMessageKey("Réapprovisionnement avant la promotion")).toBeNull();
    expect(packReasonMessageKey("")).toBeNull();
  });

  it("traduit le libellé humain à la lecture, dans les deux langues", () => {
    const fr = frCatalog.packs.movementReasons.packBreakdown;
    const en = enCatalog.packs.movementReasons.packBreakdown;

    expect(fr.length).toBeGreaterThan(0);
    expect(en.length).toBeGreaterThan(0);
    expect(fr).not.toBe(en);

    // Le libellé n'est **jamais** stocké : il n'existe que dans les
    // catalogues de messages.
    expect(fr).not.toBe(PACK_BREAKDOWN_REASON_CODE);
    expect(en).not.toBe(PACK_BREAKDOWN_REASON_CODE);
  });
});
