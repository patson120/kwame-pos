import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { buildManifest } from "@/lib/pwa/manifest";

/**
 * Contrôle du **manifeste d'installation** — `FCT-901`, garde-fou §4.1 n° 7.
 *
 * Les valeurs vérifiées ici sont celles imposées par le CDC (§4.1 n° 7) :
 *
 * | Propriété | Valeur attendue |
 * | :--- | :--- |
 * | `start_url` | `/pos` |
 * | `display` | `standalone` |
 * | `theme_color` / `background_color` | `#09090B` |
 * | `icons` | PNG 192 / 512 + `maskable` |
 * | `lang` / `dir` | `fr` / `ltr` |
 */

/** Libellés de test (le nom est identique en français et en anglais). */
const LABELS = {
  name: "KWAMÉ POS",
  description: "KWAMÉ POS Super-App — application de point de vente.",
} as const;

/** Racine du projet. */
const PROJECT_ROOT = resolve(import.meta.dirname, "../../..");

describe("PWA — manifeste d'installation (FCT-901, §4.1 n° 7)", () => {
  it("ouvre l'application sur l'écran de caisse", () => {
    expect(buildManifest(LABELS).start_url).toBe("/pos");
  });

  it("s'installe en application autonome", () => {
    expect(buildManifest(LABELS).display).toBe("standalone");
  });

  it("applique le thème OLED #09090B", () => {
    const manifest = buildManifest(LABELS);

    expect(manifest.theme_color).toBe("#09090B");
    expect(manifest.background_color).toBe("#09090B");
  });

  it("déclare les icônes PNG 192, 512 et maskable", () => {
    const icons = buildManifest(LABELS).icons ?? [];

    expect(
      icons.map((icon) => ({
        src: icon.src,
        sizes: icon.sizes,
        type: icon.type,
        purpose: icon.purpose,
      })),
    ).toEqual([
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ]);
  });

  it("déclare la langue officielle et le sens d'écriture", () => {
    const manifest = buildManifest(LABELS);

    expect(manifest.lang).toBe("fr");
    expect(manifest.dir).toBe("ltr");
  });

  it("reprend le nom et la description traduits", () => {
    const manifest = buildManifest(LABELS);

    expect(manifest.name).toBe("KWAMÉ POS");
    expect(manifest.short_name).toBe("KWAMÉ POS");
    expect(manifest.description).toBe(LABELS.description);
  });

  it("pointe vers des icônes réellement livrées", () => {
    const icons = buildManifest(LABELS).icons ?? [];

    for (const icon of icons) {
      expect(
        existsSync(resolve(PROJECT_ROOT, "public", icon.src.replace(/^\//, ""))),
      ).toBe(true);
    }
  });
});
