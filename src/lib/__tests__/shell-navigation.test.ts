import { describe, expect, it } from "vitest";

import {
  SHELL_NAV_ENTRIES,
  isShellEntryActive,
  resolveShellNavigation,
} from "@/lib/shell/navigation";
import type { Capability } from "@/server/auth/capabilities";
import { findRoutePermission } from "@/server/auth/permissions";

/**
 * Contrôle du **filtrage de la navigation** par les permissions de la session
 * — `FCT-105`, `FCT-116`.
 *
 * ## Règle
 *
 * Une entrée de navigation n'apparaît que si la session détient la permission
 * requise. Le filtrage est **côté serveur** : ces tests vérifient donc la
 * fonction de résolution, qui est la seule source de vérité de la navigation
 * affichée.
 *
 * | Entrée | Permission |
 * | :--- | :--- |
 * | Caisse (`/pos`) | `checkout` |
 * | Stock (`/inventory`) | `stock` |
 * | Dettes (`/debts`) | `debts` |
 * | Clients (`/customers`) | `debts` |
 * | Paramètres de boutique (`/admin/settings`) | `settings` |
 * | Fournisseurs (`/suppliers`) | `purchases` |
 * | Session de caisse (`/pos/shift`) | `cashClose` |
 * | Rapports de caisse (`/reports/shifts`) | `reports` |
 * | Journal des ventes (`/reports/sales`) | `reports` |
 * | Utilisateurs (`/admin/users`) | `management` |
 * | Permissions des rôles (`/admin/roles`) | `users` |
 * | Caisses (`/admin/registers`) | `cashRegisters` |
 * | Tableau de bord (`/analytics`) | `reports` |
 * | Dépenses (`/admin/expenses`) | `management` |
 */

/** Toutes les permissions du catalogue. */
const ALL_CAPABILITIES: readonly Capability[] = [
  "checkout",
  "debts",
  "stock",
  "purchases",
  "discounts",
  "cashClose",
  "reports",
  "management",
  "users",
  "settings",
  "cashRegisters",
];

describe("shell — navigation filtrée par les permissions (FCT-116)", () => {
  it("expose les entrées de la matrice de référence complète", () => {
    const navigation = resolveShellNavigation(ALL_CAPABILITIES);

    expect(navigation.primary.map((entry) => entry.href)).toEqual([
      "/pos",
      "/inventory",
      "/debts",
    ]);
    expect(navigation.admin.map((entry) => entry.href)).toEqual([
      "/customers",
      "/suppliers",
      "/pos/shift",
      "/reports/sales",
      "/reports/shifts",
      "/pos/refunds",
      "/admin/users",
      "/admin/roles",
      "/admin/registers",
      "/analytics",
      "/admin/expenses",
      "/admin/audit",
      "/admin/settings",
    ]);
  });

  it("n'expose au caissier que la caisse, le carnet clients et l'écran de remboursement", () => {
    const navigation = resolveShellNavigation(["checkout", "debts"]);

    expect(navigation.primary.map((entry) => entry.id)).toEqual([
      "pos",
      "debts",
    ]);

    // L'écran de **remboursement** (`FCT-408`, `P3.8c`) est protégé par la
    // permission `checkout` : le caissier qui encaisse peut donc y accéder
    // — le geste lui-même exige en outre la validation d'un responsable
    // (`SEC-02`).
    //
    // L'écran **clients** (`FCT-701`, `FCT-703`, sous-lot `P4.1`) est protégé
    // par la permission `debts` (§16.11, CDC v2.20) : le caissier qui tient
    // le carnet de dettes y accède donc — l'**écriture** du fichier client,
    // elle, exige la permission `management` (`D9`).
    expect(navigation.admin.map((entry) => entry.id)).toEqual([
      "customers",
      "refunds",
    ]);
  });

  it("n'expose pas les autres entrées d'administration à un caissier", () => {
    const navigation = resolveShellNavigation(["checkout", "debts"]);

    for (const href of [
      "/suppliers",
      "/pos/shift",
      "/reports/sales",
      "/reports/shifts",
      "/admin/users",
      "/admin/roles",
      "/admin/registers",
      "/admin/settings",
      "/analytics",
      "/admin/expenses",
      "/admin/audit",
    ]) {
      expect(
        navigation.admin.some((entry) => entry.href === href),
      ).toBe(false);
    }
  });

  it("n'expose « Permissions des rôles » qu'aux porteurs de la permission « users »", () => {
    const navigation = resolveShellNavigation(["management"]);

    expect(navigation.admin.map((entry) => entry.id)).toEqual([
      "adminUsers",
      "expenses",
      "auditLog",
    ]);
  });

  it("expose « Caisses » aux porteurs de la permission « cashRegisters »", () => {
    // La console des caisses (`FCT-206`, `FCT-207`, sous-lot `P13.3`) est
    // protégée par la permission `cashRegisters` — le même rattachement que
    // la route `/admin/registers` (§16.11). La permission est **dédiée** :
    // elle ne vaut ni `management` (administrer la boutique) ni `cashClose`
    // (ouvrir **sa** caisse) — `FCT-210`.
    const navigation = resolveShellNavigation(["cashRegisters"]);

    expect(navigation.admin.map((entry) => entry.id)).toEqual([
      "adminRegisters",
    ]);
    expect(navigation.admin.map((entry) => entry.href)).toEqual([
      "/admin/registers",
    ]);
    expect(navigation.primary).toEqual([]);
  });

  it("masque « Caisses » aux sessions sans la permission « cashRegisters »", () => {
    // Un `MANAGER` porte `management` et `cashClose`, mais **pas**
    // `cashRegisters` : la console des caisses lui reste inaccessible, comme
    // la route elle-même.
    const navigation = resolveShellNavigation([
      "management",
      "cashClose",
      "checkout",
      "debts",
      "stock",
      "purchases",
      "reports",
    ]);

    expect(
      navigation.admin.some((entry) => entry.href === "/admin/registers"),
    ).toBe(false);
  });

  it("expose « Fournisseurs » aux porteurs de la permission « purchases »", () => {
    const navigation = resolveShellNavigation(["purchases"]);

    expect(navigation.admin.map((entry) => entry.id)).toEqual(["suppliers"]);
    expect(navigation.admin.map((entry) => entry.href)).toEqual(["/suppliers"]);
    expect(navigation.primary).toEqual([]);
  });

  it("masque « Fournisseurs » aux sessions sans la permission « purchases »", () => {
    const navigation = resolveShellNavigation(["checkout", "stock", "debts"]);

    expect(
      navigation.admin.some((entry) => entry.href === "/suppliers"),
    ).toBe(false);
  });

  it("garde « Fournisseurs » hors de la barre de navigation basse", () => {
    // `UI-07`, `UI-08` : la barre basse (mobile) reste « Caisse / Stock /
    // Dettes / Plus » ; l'entrée « Fournisseurs » appartient au groupe
    // `admin` (barre latérale « Administration » et feuille « Plus »).
    const navigation = resolveShellNavigation(ALL_CAPABILITIES);

    expect(navigation.primary.map((entry) => entry.id)).toEqual([
      "pos",
      "stock",
      "debts",
    ]);
    expect(
      navigation.admin.find((entry) => entry.id === "suppliers")?.group,
    ).toBe("admin");
  });

  it("expose « Session de caisse » aux porteurs de la permission « cashClose »", () => {
    const navigation = resolveShellNavigation(["cashClose"]);

    expect(navigation.admin.map((entry) => entry.id)).toEqual(["cashSession"]);
    expect(navigation.admin.map((entry) => entry.href)).toEqual(["/pos/shift"]);
    expect(navigation.primary).toEqual([]);
  });

  it("masque « Session de caisse » aux sessions sans la permission « cashClose »", () => {
    const navigation = resolveShellNavigation(["checkout", "stock", "debts"]);

    expect(
      navigation.admin.some((entry) => entry.href === "/pos/shift"),
    ).toBe(false);
  });

  it("expose « Rapports de caisse » aux porteurs de la permission « reports »", () => {
    const navigation = resolveShellNavigation(["reports"]);

    expect(navigation.admin.map((entry) => entry.id)).toEqual([
      "salesJournal",
      "cashReports",
      "dashboard",
    ]);
    expect(navigation.admin.map((entry) => entry.href)).toEqual([
      "/reports/sales",
      "/reports/shifts",
      "/analytics",
    ]);
    expect(navigation.primary).toEqual([]);
  });

  it("expose « Journal des ventes » aux porteurs de la permission « reports »", () => {
    // Le journal des ventes (`FCT-312`) est protégé par la permission
    // `reports` — le même rattachement que la route `/reports` (§16.11,
    // amendement CDC v2.38). L'entrée est déclarée **juste avant** les
    // rapports de caisse : le journal des ventes est le rapport le plus
    // consulté des deux.
    const navigation = resolveShellNavigation(["reports"]);

    expect(
      navigation.admin.find((entry) => entry.id === "salesJournal")?.href,
    ).toBe("/reports/sales");
    expect(
      navigation.admin.find((entry) => entry.id === "salesJournal")?.group,
    ).toBe("admin");
    expect(
      navigation.admin.map((entry) => entry.id).indexOf("salesJournal"),
    ).toBeLessThan(
      navigation.admin.map((entry) => entry.id).indexOf("cashReports"),
    );
  });

  it("masque « Journal des ventes » aux sessions sans la permission « reports »", () => {
    const navigation = resolveShellNavigation(["checkout", "stock", "debts"]);

    expect(
      navigation.admin.some((entry) => entry.href === "/reports/sales"),
    ).toBe(false);
  });

  it("garde « Journal des ventes » hors de la barre de navigation basse", () => {
    // `UI-07`, `UI-08` : la barre basse (mobile) reste « Caisse / Stock /
    // Dettes / Plus » ; l'entrée « Journal des ventes » appartient au groupe
    // `admin` (barre latérale « Administration » et feuille « Plus »).
    const navigation = resolveShellNavigation(ALL_CAPABILITIES);

    expect(navigation.primary.map((entry) => entry.id)).toEqual([
      "pos",
      "stock",
      "debts",
    ]);

    expect(
      navigation.admin.find((entry) => entry.id === "salesJournal")?.group,
    ).toBe("admin");
  });

  it("masque « Rapports de caisse » aux sessions sans la permission « reports »", () => {
    const navigation = resolveShellNavigation(["checkout", "stock", "debts"]);

    expect(
      navigation.admin.some((entry) => entry.href === "/reports/shifts"),
    ).toBe(false);
  });

  it("expose « Paramètres » aux porteurs de la permission « settings »", () => {
    // L'écran des paramètres de la boutique (`FCT-702`, sous-lot `P4.1`) est
    // protégé par la permission `settings` (§16.11, CDC v2.20).
    const navigation = resolveShellNavigation(["settings"]);

    expect(navigation.admin.map((entry) => entry.id)).toEqual(["settings"]);
    expect(navigation.admin.map((entry) => entry.href)).toEqual([
      "/admin/settings",
    ]);
    expect(navigation.primary).toEqual([]);
  });

  it("masque « Paramètres » aux sessions sans la permission « settings »", () => {
    const navigation = resolveShellNavigation(["checkout", "stock", "debts"]);

    expect(
      navigation.admin.some((entry) => entry.href === "/admin/settings"),
    ).toBe(false);
  });

  it("garde « Paramètres » hors de la barre de navigation basse", () => {
    // `UI-07`, `UI-08` : la barre basse (mobile) reste « Caisse / Stock /
    // Dettes / Plus » ; l'entrée « Paramètres » appartient au groupe
    // `admin` (barre latérale « Administration » et feuille « Plus »).
    const navigation = resolveShellNavigation(ALL_CAPABILITIES);

    expect(navigation.primary.map((entry) => entry.id)).toEqual([
      "pos",
      "stock",
      "debts",
    ]);

    expect(
      navigation.admin.find((entry) => entry.id === "settings")?.group,
    ).toBe("admin");
  });

  it("expose « Tableau de bord » aux porteurs de la permission « reports »", () => {
    // Le tableau de bord Admin (`FCT-802`, sous-lot `P4.3`) est protégé par
    // la permission `reports` — le même rattachement que la route
    // `/analytics` (§16.11).
    const navigation = resolveShellNavigation(["reports"]);

    expect(
      navigation.admin.find((entry) => entry.id === "dashboard")?.href,
    ).toBe("/analytics");
    expect(
      navigation.admin.find((entry) => entry.id === "dashboard")?.group,
    ).toBe("admin");
  });

  it("masque « Tableau de bord » aux sessions sans la permission « reports »", () => {
    const navigation = resolveShellNavigation(["checkout", "stock", "debts"]);

    expect(
      navigation.admin.some((entry) => entry.href === "/analytics"),
    ).toBe(false);
  });

  it("expose « Dépenses » aux porteurs de la permission « management »", () => {
    // La saisie des charges (`FCT-801`, sous-lot `P4.3`) est une fonction de
    // gestion : la route `/admin/expenses` est sous `/admin/*`, que le
    // middleware rattache à `management` (§16.11).
    const navigation = resolveShellNavigation(["management"]);

    expect(
      navigation.admin.find((entry) => entry.id === "expenses")?.href,
    ).toBe("/admin/expenses");
    expect(
      navigation.admin.find((entry) => entry.id === "expenses")?.group,
    ).toBe("admin");
  });

  it("masque « Dépenses » aux sessions sans la permission « management »", () => {
    const navigation = resolveShellNavigation(["checkout", "stock", "debts"]);

    expect(
      navigation.admin.some((entry) => entry.href === "/admin/expenses"),
    ).toBe(false);
  });

  it("garde les deux écrans de `P4.3` hors de la barre de navigation basse", () => {
    // `UI-07`, `UI-08` : la barre basse (mobile) reste « Caisse / Stock /
    // Dettes / Plus ». Le tableau de bord et les dépenses rejoignent le
    // groupe `admin`.
    const navigation = resolveShellNavigation(ALL_CAPABILITIES);

    expect(navigation.primary.map((entry) => entry.id)).toEqual([
      "pos",
      "stock",
      "debts",
    ]);

    for (const id of ["dashboard", "expenses"]) {
      expect(
        navigation.admin.find((entry) => entry.id === id)?.group,
      ).toBe("admin");
    }
  });

  it("garde les deux écrans de caisse hors de la barre de navigation basse", () => {
    // `UI-07`, `UI-08` : la barre basse (mobile) reste « Caisse / Stock /
    // Dettes / Plus ». Les écrans de caisse rejoignent le groupe `admin`.
    const navigation = resolveShellNavigation(ALL_CAPABILITIES);

    expect(navigation.primary.map((entry) => entry.id)).toEqual([
      "pos",
      "stock",
      "debts",
    ]);

    for (const id of ["cashSession", "cashReports"]) {
      expect(
        navigation.admin.find((entry) => entry.id === id)?.group,
      ).toBe("admin");
    }
  });

  it("n'expose aucune entrée à une session sans permission", () => {
    const navigation = resolveShellNavigation([]);

    expect(navigation.primary).toEqual([]);
    expect(navigation.admin).toEqual([]);
  });

  it("associe à chaque entrée la permission qui la protège", () => {
    expect(
      SHELL_NAV_ENTRIES.map((entry) => [entry.href, entry.capability]),
    ).toEqual([
      ["/pos", "checkout"],
      ["/inventory", "stock"],
      ["/debts", "debts"],
      ["/customers", "debts"],
      ["/suppliers", "purchases"],
      ["/pos/shift", "cashClose"],
      ["/reports/sales", "reports"],
      ["/reports/shifts", "reports"],
      ["/pos/refunds", "checkout"],
      ["/admin/users", "management"],
      ["/admin/roles", "users"],
      ["/admin/registers", "cashRegisters"],
      ["/analytics", "reports"],
      ["/admin/expenses", "management"],
      ["/admin/audit", "management"],
      ["/admin/settings", "settings"],
    ]);
  });

  it("n'active qu'une seule entrée : la plus spécifique", () => {
    // Une page ne doit jamais être annoncée deux fois (`NFR-07`) : sur
    // `/pos/shift`, l'entrée « Session de caisse » l'emporte sur l'entrée
    // « Caisse » (`/pos`), qui n'en est qu'un préfixe.
    const activeOnShift = SHELL_NAV_ENTRIES.filter((entry) =>
      isShellEntryActive("/pos/shift", entry.href),
    ).map((entry) => entry.id);

    expect(activeOnShift).toEqual(["cashSession"]);

    const activeOnPos = SHELL_NAV_ENTRIES.filter((entry) =>
      isShellEntryActive("/pos", entry.href),
    ).map((entry) => entry.id);

    expect(activeOnPos).toEqual(["pos"]);

    const activeOnReports = SHELL_NAV_ENTRIES.filter((entry) =>
      isShellEntryActive("/reports/shifts", entry.href),
    ).map((entry) => entry.id);

    expect(activeOnReports).toEqual(["cashReports"]);

    // Le **journal des ventes** (`/reports/sales`) est une destination
    // distincte des rapports de caisse (`/reports/shifts`) : la frontière
    // de segment les sépare, aucune des deux entrées ne s'active sur la
    // route de l'autre.
    const activeOnSalesJournal = SHELL_NAV_ENTRIES.filter((entry) =>
      isShellEntryActive("/reports/sales", entry.href),
    ).map((entry) => entry.id);

    expect(activeOnSalesJournal).toEqual(["salesJournal"]);

    expect(isShellEntryActive("/reports/sales", "/reports/shifts")).toBe(false);
    expect(isShellEntryActive("/reports/shifts", "/reports/sales")).toBe(false);

    const activeOnReport = SHELL_NAV_ENTRIES.filter((entry) =>
      isShellEntryActive("/reports/shifts/cmwnkj4xt0005tdi5gewiuk2w", entry.href),
    ).map((entry) => entry.id);

    expect(activeOnReport).toEqual(["cashReports"]);
  });

  it("laisse inchangées les entrées qui n'ont pas de route plus précise", () => {
    for (const [pathname, id] of [
      ["/inventory", "stock"],
      ["/debts", "debts"],
      ["/customers", "customers"],
      ["/suppliers", "suppliers"],
      ["/reports/sales", "salesJournal"],
      ["/admin/users", "adminUsers"],
      ["/admin/roles", "adminRoles"],
      ["/admin/registers", "adminRegisters"],
      ["/analytics", "dashboard"],
      ["/admin/expenses", "expenses"],
      ["/admin/settings", "settings"],
    ] as const) {
      const active = SHELL_NAV_ENTRIES.filter((entry) =>
        isShellEntryActive(pathname, entry.href),
      ).map((entry) => entry.id);

      expect(active).toEqual([id]);
    }
  });

  it("n'active aucune entrée sur une route qui n'existe pas", () => {
    // `/pos/shiftfoo` n'est qu'une approximation de `/pos/shift` : elle ne
    // correspond à aucune page, et ne doit donc surligner ni l'entrée
    // « Session de caisse » ni l'entrée parente « Caisse ».
    expect(isShellEntryActive("/pos/shiftfoo", "/pos")).toBe(false);
    expect(isShellEntryActive("/pos/shiftfoo", "/pos/shift")).toBe(false);

    const active = SHELL_NAV_ENTRIES.filter((entry) =>
      isShellEntryActive("/pos/shiftfoo", entry.href),
    ).map((entry) => entry.id);

    expect(active).toEqual([]);
  });

  it("respecte la frontière de segment pour l'entrée active", () => {
    expect(isShellEntryActive("/pos", "/pos")).toBe(true);
    expect(isShellEntryActive("/pos/123", "/pos")).toBe(true);
    expect(isShellEntryActive("/possession", "/pos")).toBe(false);
    expect(isShellEntryActive("/admin/users", "/admin/users")).toBe(true);
    expect(isShellEntryActive("/admin/roles", "/admin/users")).toBe(false);
  });

  it("vise exactement les routes que le middleware protège", () => {
    // La navigation et le contrôle d'accès doivent viser **la même route**,
    // avec **la même permission** : sinon un utilisateur sans la permission
    // pourrait atteindre la page cible par son URL.
    for (const entry of SHELL_NAV_ENTRIES) {
      expect(findRoutePermission(entry.href)?.capability).toBe(
        entry.capability,
      );
    }
  });
});
