import js from "@eslint/js";
import tseslint from "typescript-eslint";

import kwamePlugin from "./src/lib/quality/no-untranslated-user-text.mjs";

/**
 * Plugin ESLint local du projet.
 *
 * `kwame/no-untranslated-user-text` est le garde-fou automatisé de `I18N-03`
 * (couverture 100 % des textes utilisateur) : tout littéral utilisateur écrit
 * en dur dans le JSX est signalé. La règle est partagée entre le lint
 * (`npm run lint`) et le test unitaire
 * `src/lib/__tests__/i18n-coverage.test.ts` : une seule implémentation, deux
 * points de contrôle.
 */
const kwame = {
  rules: {
    "no-untranslated-user-text": kwamePlugin,
  },
};

export default tseslint.config(
  {
    ignores: ["node_modules/**", ".next/**", ".pg/**", ".pgdata/**", "coverage/**", "next-env.d.ts", "eslint.config.js", "public/sw.js", "public/sw.js.map"],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        // `allowJs: false` (tsconfig.json) exclut les fichiers `.mjs` du projet
        // TypeScript : les deux configurations de build sont donc déclarées
        // comme fichiers du « projet par défaut » du service de projet, afin
        // de rester analysées par ESLint. La règle ESLint locale (`.mjs`)
        // est déclarée de la même manière.
        projectService: {
          allowDefaultProject: [
            "next.config.mjs",
            "postcss.config.mjs",
            "src/lib/quality/no-untranslated-user-text.mjs",
          ],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { prefer: "type-imports" }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "no-console": "off",
    },
  },
  {
    files: ["prisma/seed.ts", "scripts/**/*.ts"],
    rules: {
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-return": "off",
    },
  },
  {
    // La règle ESLint locale est écrite en JavaScript pur : l'analyse
    // TypeScript ne s'y applique pas (le plugin ESLint est en dehors du
    // programme TypeScript, `allowJs: false`).
    files: ["src/lib/quality/*.mjs", "src/lib/quality/*.d.mts"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // Garde-fou `I18N-03` : aucun littéral utilisateur dans le JSX livré.
    files: ["src/**/*.{ts,tsx}"],
    plugins: { kwame },
    rules: {
      "kwame/no-untranslated-user-text": "error",
    },
  },
);
