import { describe, expect, it, vi } from "vitest";

import { defaultCapabilitiesFor } from "@/server/auth/capabilities";
import { findRoutePermission, resolveAccess } from "@/server/auth/permissions";

/**
 * Tests des **permissions** du module caisse — `FCT-105`, `FCT-116`,
 * `SEC-05`, `AD-09`.
 *
 * ## Deux niveaux de contrôle
 *
 * | Niveau | Emplacement | Objet |
 * | :--- | :--- | :--- |
 * | **page** | `src/server/auth/permissions.ts` (appliqué par le middleware) | la route `/pos/shift` exige `cashClose`, la route `/reports/shifts` exige `reports` |
 * | **action** | `src/server/cash/actor.ts` (défense en profondeur) | chaque Server Action exige la permission de sa route |
 *
 * Les deux niveaux sont vérifiés ici : le middleware seul ne suffirait pas
 * (une Server Action est une requête `POST`, pas une navigation), et la
 * Server Action seule ne suffirait pas (elle ne protège pas la page).
 */

/** Acteur simulé, injecté à la place de la session. */
const actorRef = vi.hoisted(() => ({
  current: null as null | {
    id: string;
    name: string;
    role: "ADMIN" | "MANAGER" | "CASHIER";
    capabilities: readonly (
      | "checkout"
      | "debts"
      | "cashClose"
      | "reports"
    )[];
  },
}));

vi.mock("@/server/users/actor", () => ({
  resolveActor: () => Promise.resolve(actorRef.current),
}));

const { resolveCashActor } = await import("@/server/cash/actor");

describe("caisse — permissions de route (FCT-105, FCT-116, AD-09)", () => {
  it("rattache `/pos/shift` à `cashClose` et `/reports/shifts` à `reports`", () => {
    expect(findRoutePermission("/pos/shift")?.capability).toBe("cashClose");
    expect(findRoutePermission("/reports/shifts")?.capability).toBe("reports");
  });

  it("n'exige que la permission : la matrice reste le seul critère", () => {
    // Le caissier de référence (§14.4) ne porte ni `cashClose` ni `reports`.
    expect(resolveAccess("/pos/shift", defaultCapabilitiesFor("CASHIER"))).toBe(
      "forbidden",
    );
    expect(
      resolveAccess("/reports/shifts", defaultCapabilitiesFor("CASHIER")),
    ).toBe("forbidden");

    // L'ADMIN et le MANAGER portent les deux (§14.4).
    for (const role of ["ADMIN", "MANAGER"] as const) {
      expect(resolveAccess("/pos/shift", defaultCapabilitiesFor(role))).toBe(
        "allowed",
      );
      expect(
        resolveAccess("/reports/shifts", defaultCapabilitiesFor(role)),
      ).toBe("allowed");
    }
  });

  it("laisse `/pos` ouvert au caissier (l'écran de vente n'exige que `checkout`)", () => {
    expect(resolveAccess("/pos", defaultCapabilitiesFor("CASHIER"))).toBe(
      "allowed",
    );
  });

  it("permet à l'ADMIN d'accorder `cashClose` au caissier (FCT-115)", () => {
    const cashierWithCashClose = [
      ...defaultCapabilitiesFor("CASHIER"),
      "cashClose",
    ] as const;

    expect(resolveAccess("/pos/shift", cashierWithCashClose)).toBe("allowed");
  });
});

describe("caisse — permissions des Server Actions (défense en profondeur)", () => {
  it("refuse l'action de caisse à un profil sans `cashClose`", async () => {
    actorRef.current = {
      id: "user-1",
      name: "Caissier de preuve",
      role: "CASHIER",
      capabilities: ["checkout", "debts"],
    };

    const resolution = await resolveCashActor("cashClose");

    expect(resolution.ok).toBe(false);
    expect(!resolution.ok && resolution.code).toBe("forbidden");
  });

  it("autorise l'action de caisse à un profil portant `cashClose`", async () => {
    actorRef.current = {
      id: "user-2",
      name: "Manager de preuve",
      role: "MANAGER",
      capabilities: ["checkout", "cashClose", "reports"],
    };

    const resolution = await resolveCashActor("cashClose");

    expect(resolution.ok).toBe(true);
    expect(
      resolution.ok && resolution.actor.capabilities.includes("cashClose"),
    ).toBe(true);
  });

  it("refuse l'action de rapport à un profil sans `reports`", async () => {
    actorRef.current = {
      id: "user-3",
      name: "Caissier de preuve",
      role: "CASHIER",
      capabilities: ["checkout", "cashClose"],
    };

    const resolution = await resolveCashActor("reports");

    expect(resolution.ok).toBe(false);
    expect(!resolution.ok && resolution.code).toBe("forbidden");
  });

  it("refuse toute action sans session authentifiée", async () => {
    actorRef.current = null;

    const resolution = await resolveCashActor("cashClose");

    expect(resolution.ok).toBe(false);
    expect(!resolution.ok && resolution.code).toBe("unauthenticated");
  });
});
