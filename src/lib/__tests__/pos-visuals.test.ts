import { describe, expect, it } from "vitest";

import { PRODUCT_VISUALS } from "@/lib/product-options";
import {
  POS_FALLBACK_VISUAL_URL,
  isWebpVisual,
  resolvePosVisual,
} from "@/lib/pos-visuals";

/**
 * Tests des visuels 3D du terminal POS — `FCT-302`, `CTX-08`, `UI-01`,
 * `UI-02`.
 *
 * Le terminal ne doit afficher **que** des visuels **WebP** pré-rendus : le
 * module de résolution est donc le point de contrôle de cette garantie.
 */

describe("visuels 3D du terminal (CTX-08, UI-01)", () => {
  it("accepte un visuel WebP", () => {
    expect(isWebpVisual("/visuals/clay-orb-emerald.webp")).toBe(true);
    expect(isWebpVisual("/VISUALS/CLAY-ORB-EMERALD.WEBP")).toBe(true);
  });

  it("refuse tout visuel qui n'est pas un WebP", () => {
    expect(isWebpVisual("/visuals/clay-orb-emerald.png")).toBe(false);
    expect(isWebpVisual("/visuals/clay-orb-emerald.jpg")).toBe(false);
    expect(isWebpVisual("https://exemple.cm/image.webp.exe")).toBe(false);
  });

  it("conserve le visuel stocké quand il est un WebP", () => {
    expect(resolvePosVisual("/visuals/clay-coin-amber.webp")).toBe(
      "/visuals/clay-coin-amber.webp",
    );
  });

  it("replie sur le visuel générique quand aucun visuel n'est stocké", () => {
    expect(resolvePosVisual(null)).toBe(POS_FALLBACK_VISUAL_URL);
    expect(resolvePosVisual(undefined)).toBe(POS_FALLBACK_VISUAL_URL);
    expect(resolvePosVisual("")).toBe(POS_FALLBACK_VISUAL_URL);
  });

  it("replie sur le visuel générique quand le visuel stocké n'est pas un WebP", () => {
    expect(resolvePosVisual("/visuals/ancien.png")).toBe(
      POS_FALLBACK_VISUAL_URL,
    );
    expect(resolvePosVisual("https://exemple.cm/produit.jpg")).toBe(
      POS_FALLBACK_VISUAL_URL,
    );
  });

  it("propose un visuel générique proposé par le formulaire produit", () => {
    // Le terminal et le formulaire produit doivent proposer la **même**
    // liste : le visuel générique ne peut pas être une URL hors whitelist.
    expect(
      PRODUCT_VISUALS.some((visual) => visual.value === POS_FALLBACK_VISUAL_URL),
    ).toBe(true);
  });

  it("ne propose que des visuels WebP", () => {
    for (const visual of PRODUCT_VISUALS) {
      expect(isWebpVisual(visual.value)).toBe(true);
    }
  });
});
