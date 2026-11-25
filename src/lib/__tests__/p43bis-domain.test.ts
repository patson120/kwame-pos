import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import enCatalog from "../../../locales/en.json";
import frCatalog from "../../../locales/fr.json";
import {
  computeExpenseCategoryTotals,
  computeExpenseCharges,
} from "@/lib/expenses-charges";
import {
  EXPENSE_AUDIT_ACTIONS,
  EXPENSE_COUNTERPASS_REASON_MIN_LENGTH,
  EXPENSE_ERROR_MESSAGE_KEYS,
  type ExpenseErrorCode,
} from "@/lib/expenses-types";
import {
  isCounterpassable,
  validateCounterpassReason,
} from "@/lib/expenses-validation";
import { buildExpenseAuditDetails } from "@/server/expenses/audit";

/**
 * Domaine de la **contre-passation** d'une dépense — sous-lot `P4.3 bis`
 * (`FCT-801` CDC v2.25, `SEC-01`, `RG-027`, `RG-028`, `I18N-03`, `I18N-04`,
 * `NFR-03`, `NFR-06`).
 *
 * Le test est **pur** : aucune base de données, aucun serveur, aucun rendu.
 * Il verrouille les règles que le service et l'interface ne doivent jamais
 * contourner.
 *
 * ## Ce que le test prouve
 *
 * | # | Preuve | Décision |
 * | :--- | :--- | :--- |
 * | (a) | le **motif** est obligatoire et d'au moins 3 caractères | `D6` |
 * | (b) | une dépense ne porte **qu'une seule** contre-passation | `D3` |
 * | (c) | une dépense **contre-passée** est **exclue** des charges | `D4` |
 * | (d) | la contre-passation n'est **jamais** comptée comme une charge | `D2`, `D4` |
 * | (e) | le vocabulaire d'audit ne gagne **qu'une** action | `D14` |
 * | (f) | chaque refus a un **code typé** et une **traduction** | `D3`, `I18N-03` |
 * | (g) | les deux catalogues sont **strictement parallèles** | `I18N-03` |
 */

/**
 * Collecte les clés d'un arbre de messages, à plat.
 *
 * @param node Noeud du catalogue.
 * @param prefix Préfixe courant.
 * @returns L'ensemble des clés.
 */
function collectKeys(node: unknown, prefix = ""): Set<string> {
  const keys = new Set<string>();

  if (typeof node !== "object" || node === null) {
    return keys;
  }

  for (const [key, value] of Object.entries(node)) {
    const path = prefix === "" ? key : `${prefix}.${key}`;

    keys.add(path);

    for (const child of collectKeys(value, path)) {
      keys.add(child);
    }
  }

  return keys;
}

describe("P4.3 bis — domaine de la contre-passation d'une dépense", () => {
  it("(a) exige un motif d'au moins trois caractères (D6)", () => {
    expect(validateCounterpassReason("").ok).toBe(false);
    expect(validateCounterpassReason("   ").ok).toBe(false);
    expect(validateCounterpassReason("ab").ok).toBe(false);

    const tooShort = validateCounterpassReason("ab");

    expect(tooShort.ok).toBe(false);
    expect(tooShort.ok ? "" : tooShort.code).toBe("invalid-reason");

    const accepted = validateCounterpassReason("Montant mal saisi");

    expect(accepted.ok).toBe(true);
    expect(accepted.ok ? accepted.value : "").toBe("Montant mal saisi");

    // Le motif est **normalisé** : les espaces de bord ne sont pas comptés.
    const trimmed = validateCounterpassReason("  abc  ");

    expect(trimmed.ok).toBe(true);
    expect(trimmed.ok ? trimmed.value : "").toBe("abc");

    // La borne minimale est bien de trois caractères.
    expect(EXPENSE_COUNTERPASS_REASON_MIN_LENGTH).toBe(3);

    const exactly = validateCounterpassReason("abc");

    expect(exactly.ok).toBe(true);

    // Un motif démesuré est refusé : le champ de la base est borné.
    const tooLong = validateCounterpassReason("x".repeat(201));

    expect(tooLong.ok).toBe(false);
    expect(tooLong.ok ? "" : tooLong.code).toBe("invalid-reason");
  });

  it("(b) n'autorise qu'une seule contre-passation par dépense (D3)", () => {
    expect(isCounterpassable(null)).toBe(false);
    expect(isCounterpassable({ id: "exp-1", counterpass: null })).toBe(true);
    expect(
      isCounterpassable({ id: "exp-1", counterpass: { id: "cp-1" } }),
    ).toBe(false);
  });

  it("(c) exclut la dépense contre-passée des charges (D4)", () => {
    const charges = computeExpenseCharges([
      { category: "Loyer", amount: "25000.00", counterpassed: true },
      { category: "ENEO", amount: "12500.00", counterpassed: false },
      { category: "Transport", amount: "5000.00", counterpassed: false },
      { category: "Électricité", amount: "700.00", counterpassed: false },
    ]);

    // Le loyer contre-passé ne compte **plus** : il ne reste que l'ENEO.
    expect(charges.fixed).toBe(1250000);
    expect(charges.variable).toBe(500000);
    expect(charges.other).toBe(70000);
    expect(charges.total).toBe(1820000);

    // Une dépense contre-passée **isolée** ne produit aucune charge.
    const onlyCounterpassed = computeExpenseCharges([
      { category: "Loyer", amount: "25000.00", counterpassed: true },
    ]);

    expect(onlyCounterpassed).toEqual({
      fixed: 0,
      variable: 0,
      other: 0,
      total: 0,
    });

    // Le total est toujours la somme des trois natures.
    expect(charges.total).toBe(charges.fixed + charges.variable + charges.other);

    // Le regroupement par catégorie exclut elle aussi la contre-passée.
    const byCategory = computeExpenseCategoryTotals([
      { category: "Loyer", amount: "25000.00", counterpassed: true },
      { category: "ENEO", amount: "12500.00", counterpassed: false },
      { category: "Électricité", amount: "700.00", counterpassed: false },
    ]);

    expect(byCategory.get("Loyer")).toBeUndefined();
    expect(byCategory.get("ENEO")).toBe(1250000);

    // Seule la catégorie **connue** et non contre-passée est retenue.
    expect(byCategory.size).toBe(1);
  });

  it("(d) ne compte jamais la contre-passation comme une charge (D2, D4)", () => {
    /*
     * Le modèle `ExpenseCounterpass` ne porte **aucun montant** : le schéma
     * est gelé (`D2`). Le montant annulé est celui de la dépense d'origine.
     */
    const schema = readFileSync(
      resolve(process.cwd(), "prisma/schema.prisma"),
      "utf8",
    );

    const model = schema
      .split("model ExpenseCounterpass {")[1]
      ?.split("}")[0]
      ?.trim();

    expect(model).toBeDefined();
    expect(model).not.toContain("amount");
    expect(model).toContain("expenseId");
    expect(model).toContain("reason");
    expect(model).toContain("userId");

    /*
     * Le détail d'audit d'une contre-passation est une **liste blanche** : il
     * porte le montant **annulé** — celui de la dépense — et non un montant
     * de contre-passation.
     */
    const details = JSON.parse(
      buildExpenseAuditDetails({
        expenseId: "exp-1",
        expenseTitle: "Loyer de juin",
        amount: "25000.00",
        reason: "Montant mal saisi",
        date: "2026-04-15",
      }),
    ) as Record<string, unknown>;

    expect(Object.keys(details).sort()).toEqual([
      "amount",
      "date",
      "expenseId",
      "expenseTitle",
      "reason",
    ]);
    expect(details["amount"]).toBe("25000.00");
  });

  it("(e) ajoute une seule action au vocabulaire d'audit (D14)", () => {
    expect(EXPENSE_AUDIT_ACTIONS.record).toBe("EXPENSE_RECORDED");
    expect(EXPENSE_AUDIT_ACTIONS.counterpass).toBe("EXPENSE_COUNTERPASSED");

    expect(Object.keys(EXPENSE_AUDIT_ACTIONS).sort()).toEqual([
      "counterpass",
      "record",
    ]);
  });

  it("(f) donne à chaque refus un code typé et une traduction (D3, I18N-03)", () => {
    const codes: readonly ExpenseErrorCode[] = [
      "unauthenticated",
      "forbidden",
      "invalid-title",
      "invalid-amount",
      "invalid-category",
      "invalid-description",
      "invalid-date",
      "invalid-reason",
      "already-counterpassed",
      "unknown-expense",
      "unknown",
    ];

    for (const code of codes) {
      expect(EXPENSE_ERROR_MESSAGE_KEYS[code]).toBeDefined();
    }

    expect(EXPENSE_ERROR_MESSAGE_KEYS["invalid-reason"]).toBe(
      "errors.invalidReason",
    );
    expect(EXPENSE_ERROR_MESSAGE_KEYS["already-counterpassed"]).toBe(
      "errors.alreadyCounterpassed",
    );
    expect(EXPENSE_ERROR_MESSAGE_KEYS["unknown-expense"]).toBe(
      "errors.unknownExpense",
    );
  });

  it("(g) garde les deux catalogues strictement parallèles (I18N-03)", () => {
    const fr = collectKeys(frCatalog["expenses"]);
    const en = collectKeys(enCatalog["expenses"]);

    expect([...en].sort()).toEqual([...fr].sort());

    // Le sous-arbre de contre-passation existe dans les deux langues.
    for (const key of [
      "counterpass.action",
      "counterpass.badge",
      "counterpass.dialogTitle",
      "counterpass.dialogDescription",
      "counterpass.cancelledAmount",
      "counterpass.reason",
      "counterpass.reasonHint",
      "counterpass.submit",
      "counterpass.submitting",
      "counterpass.cancel",
      "counterpass.entryLabel",
      "counterpass.entryAmount",
      "counterpass.entryReason",
      "counterpass.entryAuthor",
      "counterpass.entryDate",
      "counterpass.excluded",
      "errors.invalidReason",
      "errors.alreadyCounterpassed",
      "errors.unknownExpense",
    ]) {
      expect(fr.has(key)).toBe(true);
      expect(en.has(key)).toBe(true);
    }

    // Le badge porte un **texte** : le sens ne dépend pas de la couleur.
    expect(frCatalog["expenses"]["counterpass"]["badge"]).toBe("contre-passée");
    expect(enCatalog["expenses"]["counterpass"]["badge"]).toBe("counter-passed");
  });
});
