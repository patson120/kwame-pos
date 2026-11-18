import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Configuration Vitest (runner des tests unitaires du sous-lot P1.1).
 *
 * Les tests unitaires vivent dans `src/lib/__tests__/` (le dossier `tests/**` est
 * réservé à l'agent recette).
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    reporters: ["default"],
  },
});
