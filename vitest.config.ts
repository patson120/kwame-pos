import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Configuration Vitest (runner des tests unitaires du sous-lot P1.1).
 *
 * Les tests unitaires vivent dans `src/lib/__tests__/` (le dossier `tests/**` est
 * réservé à l'agent recette).
 *
 * ## Les fichiers de test s'exécutent **l'un après l'autre**
 *
 * Plusieurs fichiers de recette écrivent dans la **même base de données** et
 * comparent des **comptages globaux** (reçus `REC-`, ventes `PAID`, bons de
 * commande du jour, mouvements de stock, dettes). Exécutés **en parallèle**,
 * ils se parasitent : un fichier peut créer un bon de commande entre le
 * comptage et l'affirmation d'un autre, ou nettoyer une vente pendant qu'un
 * tiers la compte. Le résultat est une suite **instable** — un échec
 * aléatoire qui ne signale aucun défaut du code.
 *
 * Le parallélisme entre **fichiers** est donc **désactivé**
 * (`fileParallelism: false`). Les tests d'un même fichier restent
 * indépendants et rapides ; la base de données, elle, n'est plus partagée
 * entre deux writers simultanés. Le sacrifice porte sur la durée (la suite
 * complète passe de ~15 s à ~1 min), pas sur la couverture.
 *
 * Les preuves HTTP sont, elles, **opt-in** (variables d'environnement) :
 * elles restent rejouables **une par une**, contre un serveur de production.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  /*
   * Le `tsconfig.json` du projet déclare `"jsx": "react-jsx"`
   * (`tsconfig.json:23`) — l'exigence de **Next.js 16** : le JSX est
   * transpilé par le **runtime automatique**, et non par le compilateur de
   * Next. (Avant `P9.4`, la valeur était `"jsx": "preserve"` : le
   * commentaire ci-dessous est recalé sur la valeur **actuelle**.)
   *
   * Vitest n'hérite pas de ce réglage : sans instruction explicite, le JSX
   * des composants importés par les tests n'est pas transpilé et l'analyse
   * d'import échoue.
   *
   * Le runner applique donc lui-même la transformation JSX — avec le
   * runtime automatique, comme Next.js — pour les fichiers `.tsx` des
   * composants. Vite 8 transformant par **oxc** (et non plus par esbuild),
   * l'option se déclare dans `oxc.jsx`.
   */
  oxc: {
    jsx: { runtime: "automatic" },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    reporters: ["default"],
    fileParallelism: false,
    globalSetup: ["./vitest.global-setup.ts"],
  },
});
