/**
 * Générateur des **icônes PNG** de l'application installable — `FCT-901`.
 *
 * ## Usage
 *
 * ```bash
 * npx tsx src/lib/pwa/generate-icons.ts
 * ```
 *
 * Les fichiers produits sont **versionnés** dans `public/icons/` : ils font
 * partie des livrables de l'installation (Android exige l'iconset `maskable`
 * en PNG, `UI-01`).
 *
 * Le générateur est **idempotent** : le ré-exécuteur réécrit exactement les
 * mêmes fichiers (le rendu est déterministe — aucun aléa, aucune horloge).
 *
 * ## Pourquoi un générateur et pas des fichiers binaires opaque
 *
 * Les icônes sont **tracées par le code** (`src/lib/pwa/icons.ts` +
 * `src/lib/pwa/png.ts`) : la charte graphique (monogramme « K », dégradé de
 * marque, fond OLED de la splash) reste donc lisible, versionnable et
 * vérifiable par un test unitaire, sans dépendance npm supplémentaire.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { PWA_ICONS, renderIcon } from "./icons";

/** Dossier de destination des icônes versionnées. */
const ICONS_DIRECTORY = resolve(import.meta.dirname, "../../../public/icons");

/**
 * Écrit les icônes PNG dans `public/icons/`.
 */
function main(): void {
  mkdirSync(ICONS_DIRECTORY, { recursive: true });

  for (const spec of PWA_ICONS) {
    const target = join(ICONS_DIRECTORY, spec.fileName);
    writeFileSync(target, renderIcon(spec));

    console.log(
      `pwa:icons — ${spec.fileName} (${String(spec.width)}×${String(spec.height)}, ${spec.purpose})`,
    );
  }
}

main();
