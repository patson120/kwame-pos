import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { PWA_ICONS, renderIcon } from "@/lib/pwa/icons";
import { hasPngSignature, readPngDimensions } from "@/lib/pwa/png";

/**
 * Contrôle des **icônes PNG** de l'application installable — `FCT-901`, `UI-01`.
 *
 * ## Ce qui est vérifié
 *
 *  1. chaque fichier livré est un **PNG valide** (signature PNG) ;
 *  2. chaque fichier a les **dimensions exactes** exigées par la plateforme
 *     (192, 512, `maskable` 512, `apple-touch-icon` 180, splash 1024) ;
 *  3. les fichiers versionnés sont **identiques** à ce que produit le
 *     générateur (`src/lib/pwa/generate-icons.ts`) : la charte graphique
 *     livrée et le code qui la décrit ne peuvent pas diverger.
 *
 * Le format **PNG** est imposé par Android pour l'iconset `maskable` : les
 * visuels 3D in-app, eux, restent en **WebP** (`public/visuals/`).
 */

/** Dossier des icônes versionnées. */
const ICONS_DIRECTORY = resolve(import.meta.dirname, "../../../public/icons");

describe("PWA — icônes d'installation (FCT-901, UI-01)", () => {
  it("déclare les icônes attendues par la plateforme", () => {
    expect(PWA_ICONS.map((icon) => icon.fileName)).toEqual([
      "icon-192.png",
      "icon-512.png",
      "icon-maskable-512.png",
      "apple-touch-icon.png",
      "splash-1024.png",
    ]);
  });

  it.each(PWA_ICONS)(
    "$fileName est un PNG valide de $width × $height pixels",
    (spec) => {
      const buffer = readFileSync(join(ICONS_DIRECTORY, spec.fileName));

      expect(hasPngSignature(buffer)).toBe(true);
      expect(readPngDimensions(buffer)).toEqual({
        width: spec.width,
        height: spec.height,
      });
    },
  );

  it.each(PWA_ICONS)(
    "$fileName est identique à la sortie du générateur",
    (spec) => {
      const buffer = readFileSync(join(ICONS_DIRECTORY, spec.fileName));

      expect(buffer.equals(renderIcon(spec))).toBe(true);
    },
  );

  it("n'embarque aucun visuel 3D WebP parmi les icônes d'installation", () => {
    const pngFiles = PWA_ICONS.map((icon) => icon.fileName);

    expect(pngFiles.every((fileName) => fileName.endsWith(".png"))).toBe(true);
  });
});
