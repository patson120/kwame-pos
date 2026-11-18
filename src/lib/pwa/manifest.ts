import type { MetadataRoute } from "next";

/**
 * Construction du **manifeste d'installation** — `FCT-901`, garde-fou §4.1 n° 7.
 *
 * ## Pourquoi un module pur
 *
 * Le manifeste est une donnée **statique** dont les valeurs sont imposées par
 * le CDC : la construction est donc isolée dans une fonction pure, testable
 * sans serveur ni requête. La route de métadonnées (`src/app/manifest.ts`)
 * ne fait qu'y injecter les libellés **traduits** de la langue active.
 *
 * ## Valeurs imposées par le CDC (§4.1 n° 7)
 *
 * | Propriété | Valeur | Raison |
 * | :--- | :--- | :--- |
 * | `start_url` | `/pos` | l'application s'ouvre sur l'écran de caisse |
 * | `display` | `standalone` | application installée, sans barre de navigateur |
 * | `theme_color` / `background_color` | `#09090B` | thème OLED du Mode ENEO (`UI-09`, `CTX-01`) |
 * | `icons` | **PNG** 192 / 512 + `maskable` | installation Android (`UI-01` : le PNG est réservé aux icônes d'installation) |
 * | `lang` / `dir` | `fr` / `ltr` | langue officielle de l'application (`CTX-07`) |
 *
 * Les **visuels 3D in-app** restent en **WebP** (`public/visuals/`) : ils ne
 * sont pas des icônes d'installation et ne figurent donc pas ici.
 */

/** Libellés traduits injectés dans le manifeste. */
export interface ManifestLabels {
  /** Nom de l'application (identique en français et en anglais). */
  readonly name: string;
  /** Description de l'application, dans la langue active. */
  readonly description: string;
}

/**
 * Construit le manifeste d'installation.
 *
 * @param labels Libellés traduits.
 * @returns Le manifeste, prêt à être servi.
 */
export function buildManifest(labels: ManifestLabels): MetadataRoute.Manifest {
  return {
    name: labels.name,
    short_name: labels.name,
    description: labels.description,
    lang: "fr",
    dir: "ltr",
    start_url: "/pos",
    scope: "/",
    display: "standalone",
    orientation: "any",
    theme_color: "#09090B",
    background_color: "#09090B",
    categories: ["business", "finance", "productivity"],
    icons: [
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
    ],
  };
}
