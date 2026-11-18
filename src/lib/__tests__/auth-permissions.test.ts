import { describe, expect, it } from "vitest";

import {
  ALL_ROLES,
  APP_ROLES,
  can,
  findRoutePermission,
  isAppRole,
  isPublicPath,
  resolveAccess,
  ROLE_CAPABILITIES,
  ROUTE_PERMISSIONS,
} from "@/server/auth/permissions";

/**
 * Tests unitaires de la carte des permissions — `FCT-104`, `FCT-105`,
 * `SEC-05`.
 *
 * La carte vit dans un module **pur** (`src/server/auth/permissions.ts`) :
 * elle est donc testable sans base de données, sans serveur HTTP et sans
 * Edge Runtime. Le middleware s'y fie pour décider de l'accès.
 */
describe("auth — rôles (FCT-104)", () => {
  it("déclare exactement les trois rôles du CDC", () => {
    expect([...APP_ROLES]).toEqual(["ADMIN", "MANAGER", "CASHIER"]);
  });

  it("reconnaît les rôles valides et rejette tout le reste", () => {
    expect(isAppRole("ADMIN")).toBe(true);
    expect(isAppRole("MANAGER")).toBe(true);
    expect(isAppRole("CASHIER")).toBe(true);

    expect(isAppRole("admin")).toBe(false);
    expect(isAppRole("SUPERADMIN")).toBe(false);
    expect(isAppRole(null)).toBe(false);
    expect(isAppRole(undefined)).toBe(false);
    expect(isAppRole(42)).toBe(false);
  });

  it("confère à l'administrateur toutes les capacités", () => {
    expect(ROLE_CAPABILITIES.ADMIN).toContain("checkout");
    expect(ROLE_CAPABILITIES.ADMIN).toContain("debts");
    expect(ROLE_CAPABILITIES.ADMIN).toContain("management");
  });

  it("confère au manager les validations, les rapports, la caisse et les dettes", () => {
    expect(can("MANAGER", "management")).toBe(true);
    expect(can("MANAGER", "checkout")).toBe(true);
    expect(can("MANAGER", "debts")).toBe(true);
  });

  it("confère au caissier la caisse et les dettes, et rien d'autre", () => {
    expect(can("CASHIER", "checkout")).toBe(true);
    expect(can("CASHIER", "debts")).toBe(true);
    expect(can("CASHIER", "management")).toBe(false);
  });
});

describe("auth — routes protégées (FCT-105)", () => {
  it("protège exactement les routes énumérées par le CDC", () => {
    expect(
      ROUTE_PERMISSIONS.map((permission) => permission.prefix).sort(),
    ).toEqual(["/admin", "/analytics", "/debts", "/inventory", "/pos", "/suppliers"]);
  });

  it("applique la frontière de segment (le préfixe ne capture pas un homonyme)", () => {
    expect(findRoutePermission("/admin")).not.toBeNull();
    expect(findRoutePermission("/admin/utilisateurs")).not.toBeNull();
    expect(findRoutePermission("/administration")).toBeNull();
    expect(findRoutePermission("/pos")).not.toBeNull();
    expect(findRoutePermission("/pos-archives")).toBeNull();
  });

  it("laisse tous les rôles authentifiés accéder à la caisse et aux dettes", () => {
    for (const role of ALL_ROLES) {
      expect(resolveAccess("/pos", role)).toBe("allowed");
      expect(resolveAccess("/debts", role)).toBe("allowed");
    }
  });

  it("réserve l'administration, les analytics, le stock et les fournisseurs", () => {
    const managementRoutes = ["/admin", "/admin/utilisateurs", "/analytics", "/inventory", "/suppliers"];

    for (const route of managementRoutes) {
      expect(resolveAccess(route, "ADMIN")).toBe("allowed");
      expect(resolveAccess(route, "MANAGER")).toBe("allowed");
      expect(resolveAccess(route, "CASHIER")).toBe("forbidden");
    }
  });

  it("exige une session sur toute route non publique", () => {
    expect(resolveAccess("/pos", null)).toBe("unauthenticated");
    expect(resolveAccess("/admin", null)).toBe("unauthenticated");
    expect(resolveAccess("/stock", null)).toBe("unauthenticated");
  });

  it("laisse passer les routes publiques, authentifiées ou non", () => {
    expect(resolveAccess("/", null)).toBe("public");
    expect(resolveAccess("/login", null)).toBe("public");
    expect(resolveAccess("/unauthorized", null)).toBe("public");
    expect(resolveAccess("/login", "CASHIER")).toBe("public");
  });

  it("reconnaît les routes publiques et leurs sous-routes", () => {
    expect(isPublicPath("/")).toBe(true);
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/unauthorized")).toBe(true);
    expect(isPublicPath("/logged-out")).toBe(false);
    expect(isPublicPath("/logins")).toBe(false);
  });
});
