/**
 * Déclarations de types du plugin ESLint local `kwame`.
 *
 * Le plugin est écrit en JavaScript (`no-untranslated-user-text.mjs`) afin
 * d'être chargeable à la fois par `eslint.config.js` (config flat) et par le
 * test de couverture `I18N-03` (`src/lib/__tests__/i18n-coverage.test.ts`).
 * Ce fichier déclare les types correspondants pour l'analyse TypeScript.
 */

import type { Rule } from "eslint";

/** Règle « no-untranslated-user-text ». */
export declare const rule: Rule.RuleModule;

declare const _default: Rule.RuleModule;
export default _default;
