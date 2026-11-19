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
      "/admin/users",
      "/admin/roles",
    ]);
  });

  it("n'expose que la caisse au caissier", () => {
    const navigation = resolveShellNavigation(["checkout", "debts"]);

    expect(navigation.primary.map((entry) => entry.id)).toEqual([
      "pos",
      "debts",
    ]);
    expect(navigation.admin).toEqual([]);
  });

  it("n'expose pas les entrées d'administration à un caissier", () => {
    const navigation = resolveShellNavigation(["checkout", "debts"]);

    expect(navigation.admin).toEqual([]);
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

    expect(navigation.admin).toEqual([]);
    expect(
      navigation.primary.some((entry) => entry.href === "/suppliers"),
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
      ["/admin/users", "management"],
      ["/admin/roles", "users"],
    ]);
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
