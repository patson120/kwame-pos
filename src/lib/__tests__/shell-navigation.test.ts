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
 * | Fournisseurs (`/suppliers`) | `purchases` |
 * | Session de caisse (`/pos/shift`) | `cashClose` |
 * | Rapports de caisse (`/reports/shifts`) | `reports` |
 * | Utilisateurs (`/admin/users`) | `management` |
 * | Permissions des rôles (`/admin/roles`) | `users` |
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
      "/suppliers",
      "/pos/shift",
      "/reports/shifts",
      "/pos/refunds",
      "/admin/users",
      "/admin/roles",
    ]);
  });

  it("n'expose au caissier que la caisse et l'écran de remboursement", () => {
    const navigation = resolveShellNavigation(["checkout", "debts"]);

    expect(navigation.primary.map((entry) => entry.id)).toEqual([
      "pos",
      "debts",
    ]);

    // L'écran de **remboursement** (`FCT-408`, `P3.8c`) est protégé par la
    // permission `checkout` : le caissier qui encaisse peut donc y accéder
    // — le geste lui-même exige en outre la validation d'un responsable
    // (`SEC-02`).
    expect(navigation.admin.map((entry) => entry.id)).toEqual(["refunds"]);
  });

  it("n'expose pas les autres entrées d'administration à un caissier", () => {
    const navigation = resolveShellNavigation(["checkout", "debts"]);

    for (const href of [
      "/suppliers",
      "/pos/shift",
      "/reports/shifts",
      "/admin/users",
      "/admin/roles",
    ]) {
      expect(
        navigation.admin.some((entry) => entry.href === href),
      ).toBe(false);
    }
  });

  it("n'expose « Permissions des rôles » qu'aux porteurs de la permission « users »", () => {
    const navigation = resolveShellNavigation(["management"]);

    expect(navigation.admin.map((entry) => entry.id)).toEqual(["adminUsers"]);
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

    expect(navigation.admin.map((entry) => entry.id)).toEqual(["cashReports"]);
    expect(navigation.admin.map((entry) => entry.href)).toEqual([
      "/reports/shifts",
    ]);
    expect(navigation.primary).toEqual([]);
  });

  it("masque « Rapports de caisse » aux sessions sans la permission « reports »", () => {
    const navigation = resolveShellNavigation(["checkout", "stock", "debts"]);

    expect(
      navigation.admin.some((entry) => entry.href === "/reports/shifts"),
    ).toBe(false);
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
      ["/suppliers", "purchases"],
      ["/pos/shift", "cashClose"],
      ["/reports/shifts", "reports"],
      ["/pos/refunds", "checkout"],
      ["/admin/users", "management"],
      ["/admin/roles", "users"],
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

    const activeOnReport = SHELL_NAV_ENTRIES.filter((entry) =>
      isShellEntryActive("/reports/shifts/cmwnkj4xt0005tdi5gewiuk2w", entry.href),
    ).map((entry) => entry.id);

    expect(activeOnReport).toEqual(["cashReports"]);
  });

  it("laisse inchangées les entrées qui n'ont pas de route plus précise", () => {
    for (const [pathname, id] of [
      ["/inventory", "stock"],
      ["/debts", "debts"],
      ["/suppliers", "suppliers"],
      ["/admin/users", "adminUsers"],
      ["/admin/roles", "adminRoles"],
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
