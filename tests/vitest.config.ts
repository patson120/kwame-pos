import { defineConfig } from "vitest/config";

import { fileURLToPath } from "node:url";

/**
 * Configuration Vitest des **preuves de recette** de l'agent `p6-recette`.
 *
 * Les tests du sous-lot `P6.1` vivent dans le répertoire `tests` (dépôt de
 * l'agent recette) : ils ne sont donc pas collectés par la configuration
 * racine (`vitest.config.ts`), qui ne retient que les fichiers de test situés
 * sous `src` — le périmètre des tests unitaires des sous-lots fonctionnels.
 *
 * Ce fichier reproduit l'alias `@` vers `src` de la configuration racine et
 * **désactive le parallélisme entre fichiers** : les preuves de recette
 * écrivent dans la même base de données que les preuves HTTP et se parasitent
 * si elles s'exécutent en parallèle.
 *
 * @example
 * P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    fileParallelism: false,
    globalSetup: ["../vitest.global-setup.ts"],
  },
});
