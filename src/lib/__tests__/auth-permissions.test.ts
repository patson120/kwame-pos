import { describe, expect, it } from "vitest";

import {
  CAPABILITIES,
  defaultCapabilitiesFor,
  isCapability,
} from "@/server/auth/capabilities";
import {
  ALL_ROLES,
  APP_ROLES,
  findRoutePermission,
  isAppRole,
  isPublicPath,
  resolveAccess,
  ROUTE_PERMISSIONS,
} from "@/server/auth/permissions";

/**
 * Tests unitaires de la carte des permissions — `FCT-104`, `FCT-105`,
 * `FCT-114`, `FCT-116`, `SEC-05`.
 *
 * La carte vit dans des modules **purs** (`src/server/auth/permissions.ts`,
 * `src/server/auth/capabilities.ts`) : elle est donc testable sans base de
 * données, sans serveur HTTP et sans Edge Runtime. Le middleware s'y fie
 * pour décider de l'accès.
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
});

describe("auth — catalogue des permissions (FCT-114)", () => {
  it("déclare les onze permissions métier du CDC", () => {
    expect([...CAPABILITIES]).toEqual([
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
    ]);
  });

  it("reconnaît les permissions du catalogue et rejette tout le reste", () => {
    expect(isCapability("checkout")).toBe(true);
    expect(isCapability("settings")).toBe(true);

    expect(isCapability("admin")).toBe(false);
    expect(isCapability("/pos")).toBe(false);
    expect(isCapability(null)).toBe(false);
    expect(isCapability(7)).toBe(false);
  });

  it("reproduit la matrice de référence du CDC §14.4", () => {
    expect(defaultCapabilitiesFor("ADMIN")).toEqual([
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
    ]);
    expect(defaultCapabilitiesFor("MANAGER")).toEqual([
      "checkout",
      "debts",
      "stock",
      "purchases",
      "discounts",
      "cashClose",
      "reports",
      "management",
    ]);
    expect(defaultCapabilitiesFor("CASHIER")).toEqual(["checkout", "debts"]);
  });
});

describe("auth — routes protégées (FCT-105, FCT-116)", () => {
  it("protège exactement les routes énumérées par le CDC", () => {
    expect(
      ROUTE_PERMISSIONS.map((permission) => permission.prefix).sort(),
    ).toEqual([
      "/admin",
      "/admin/registers",
      "/admin/roles",
      "/admin/settings",
      "/analytics",
      "/customers",
      "/debts",
      "/inventory",
      "/pos",
      "/pos/shift",
      "/reports",
      "/reports/shifts",
      "/suppliers",
    ]);
  });

  it("rattache les écrans clients et paramètres (CDC v2.20, §16.11)", () => {
    // Le carnet clients exige `debts`, les paramètres de boutique exigent
    // `settings` (`FCT-701`, `FCT-702`, `FCT-703`).
    expect(findRoutePermission("/customers")?.capability).toBe("debts");
    expect(findRoutePermission("/admin/settings")?.capability).toBe("settings");

    // La règle la plus spécifique l'emporte : `/admin/settings` n'est pas
    // résolu en `management` (la règle générique `/admin`).
    expect(findRoutePermission("/admin/settings")?.capability).not.toBe(
      "management",
    );

    // Les sous-routes suivent le préfixe de leur écran.
    expect(findRoutePermission("/customers/12")?.capability).toBe("debts");
    expect(findRoutePermission("/admin/settings/loyalty")?.capability).toBe(
      "settings",
    );
  });

  it("applique `debts` et `settings` aux écrans clients et paramètres", () => {
    const cashier = defaultCapabilitiesFor("CASHIER");
    const manager = defaultCapabilitiesFor("MANAGER");
    const admin = defaultCapabilitiesFor("ADMIN");

    // Le caissier porte `debts` par défaut (§14.4) : le carnet clients lui
    // est ouvert, les paramètres lui sont fermés (il ne porte pas
    // `settings`).
    expect(resolveAccess("/customers", cashier)).toBe("allowed");
    expect(resolveAccess("/admin/settings", cashier)).toBe("forbidden");

    // Le manager porte `debts` mais pas `settings` par défaut (§14.4).
    expect(resolveAccess("/customers", manager)).toBe("allowed");
    expect(resolveAccess("/admin/settings", manager)).toBe("forbidden");

    // L'ADMIN porte les deux permissions.
    expect(resolveAccess("/customers", admin)).toBe("allowed");
    expect(resolveAccess("/admin/settings", admin)).toBe("allowed");

    // Retirer la permission ferme l'écran, sans redéploiement (`FCT-115`,
    // `FCT-116`).
    const managerWithoutDebts = manager.filter(
      (capability) => capability !== "debts",
    );

    expect(resolveAccess("/customers", managerWithoutDebts)).toBe("forbidden");
    expect(resolveAccess("/pos", managerWithoutDebts)).toBe("allowed");
  });

  it("rattache les écrans de caisse et de rapports (CDC v2.8, §16.11)", () => {
    // La caisse exige `cashClose`, les rapports exigent `reports`.
    expect(findRoutePermission("/pos/shift")?.capability).toBe("cashClose");
    expect(findRoutePermission("/reports/shifts")?.capability).toBe("reports");
    // Toute la famille `/reports` exige `reports` (journal des ventes,
    // `FCT-312`) : le middleware protège la route, pas seulement l'écran.
    expect(findRoutePermission("/reports/sales")?.capability).toBe("reports");

    // La règle la plus spécifique l'emporte : `/pos/shift` n'est pas un
    // simple `/pos` (permission `checkout`).
    expect(findRoutePermission("/pos/shift")?.capability).not.toBe("checkout");
  });

  it("exige `cashClose` pour la caisse et `reports` pour les rapports", () => {
    const cashier = defaultCapabilitiesFor("CASHIER");
    const manager = defaultCapabilitiesFor("MANAGER");

    // Le caissier n'a pas `cashClose` par défaut (§14.4) : la caisse lui est
    // fermée, et `/pos` lui reste ouvert.
    expect(resolveAccess("/pos/shift", cashier)).toBe("forbidden");
    expect(resolveAccess("/pos", cashier)).toBe("allowed");
    expect(resolveAccess("/reports/shifts", cashier)).toBe("forbidden");

    // Le manager porte les deux permissions.
    expect(resolveAccess("/pos/shift", manager)).toBe("allowed");
    expect(resolveAccess("/reports/shifts", manager)).toBe("allowed");

    // L'ADMIN peut être privé de `cashClose` : la route se ferme sans
    // redéploiement (matrice configurable, `FCT-115`).
    const adminWithoutCashClose = defaultCapabilitiesFor("ADMIN").filter(
      (capability) => capability !== "cashClose",
    );

    expect(resolveAccess("/pos/shift", adminWithoutCashClose)).toBe("forbidden");
    expect(resolveAccess("/pos", adminWithoutCashClose)).toBe("allowed");
  });

  it("rattache chaque route à la permission du CDC §16.11", () => {
    expect(findRoutePermission("/pos")?.capability).toBe("checkout");
    expect(findRoutePermission("/debts")?.capability).toBe("debts");
    expect(findRoutePermission("/admin")?.capability).toBe("management");
    expect(findRoutePermission("/analytics")?.capability).toBe("reports");
    expect(findRoutePermission("/inventory")?.capability).toBe("stock");
    expect(findRoutePermission("/suppliers")?.capability).toBe("purchases");
    expect(findRoutePermission("/admin/roles")?.capability).toBe("users");
    expect(findRoutePermission("/admin/registers")?.capability).toBe(
      "cashRegisters",
    );
  });

  it("rattache la console des caisses à `cashRegisters` (FCT-210)", () => {
    // La règle la plus spécifique l'emporte : `/admin/registers` n'est pas
    // résolu en `management` (la règle générique `/admin`), et l'ordre de
    // `ROUTE_PERMISSIONS` est significatif.
    expect(findRoutePermission("/admin/registers")?.capability).not.toBe(
      "management",
    );

    // Les sous-routes suivent le préfixe de leur écran.
    expect(findRoutePermission("/admin/registers/abc")?.capability).toBe(
      "cashRegisters",
    );

    const cashier = defaultCapabilitiesFor("CASHIER");
    const manager = defaultCapabilitiesFor("MANAGER");
    const admin = defaultCapabilitiesFor("ADMIN");

    // La permission est **dédiée** : le `MANAGER` porte `management` et
    // `cashClose`, mais pas `cashRegisters` (§14.4) : la console lui reste
    // fermée.
    expect(resolveAccess("/admin/registers", cashier)).toBe("forbidden");
    expect(resolveAccess("/admin/registers", manager)).toBe("forbidden");
    expect(resolveAccess("/admin/registers", admin)).toBe("allowed");

    // L'ADMIN peut être privé de `cashRegisters` : la route se ferme sans
    // redéploiement (matrice configurable, `FCT-115`).
    const adminWithoutCashRegisters = defaultCapabilitiesFor("ADMIN").filter(
      (capability) => capability !== "cashRegisters",
    );

    expect(resolveAccess("/admin/registers", adminWithoutCashRegisters)).toBe(
      "forbidden",
    );
    expect(resolveAccess("/admin", adminWithoutCashRegisters)).toBe("allowed");
  });

  it("applique la frontière de segment (le préfixe ne capture pas un homonyme)", () => {
    expect(findRoutePermission("/admin")).not.toBeNull();
    expect(findRoutePermission("/admin/utilisateurs")).not.toBeNull();
    expect(findRoutePermission("/administration")).toBeNull();
    expect(findRoutePermission("/pos")).not.toBeNull();
    expect(findRoutePermission("/pos-archives")).toBeNull();
  });

  it("reproduit FCT-105 avec la matrice de référence §14.4", () => {
    // `/pos` et `/debts` : tous les rôles authentifiés.
    for (const role of ALL_ROLES) {
      expect(resolveAccess("/pos", defaultCapabilitiesFor(role))).toBe(
        "allowed",
      );
      expect(resolveAccess("/debts", defaultCapabilitiesFor(role))).toBe(
        "allowed",
      );
    }

    // `/admin/*`, `/analytics`, `/inventory`, `/suppliers` : Admin et Manager.
    const managementRoutes = [
      "/admin",
      "/admin/utilisateurs",
      "/analytics",
      "/inventory",
      "/suppliers",
    ];

    for (const route of managementRoutes) {
      expect(
        resolveAccess(route, defaultCapabilitiesFor("ADMIN")),
      ).toBe("allowed");
      expect(
        resolveAccess(route, defaultCapabilitiesFor("MANAGER")),
      ).toBe("allowed");
      expect(
        resolveAccess(route, defaultCapabilitiesFor("CASHIER")),
      ).toBe("forbidden");
    }
  });

  it("applique la permission retirée de la matrice (FCT-116)", () => {
    // Le caissier perd `debts` : `/debts` devient inaccessible, `/pos` reste
    // ouvert.
    const cashier = defaultCapabilitiesFor("CASHIER").filter(
      (capability) => capability !== "debts",
    );

    expect(resolveAccess("/debts", cashier)).toBe("forbidden");
    expect(resolveAccess("/pos", cashier)).toBe("allowed");
  });

  it("n'exige que la permission : la matrice est le SEUL critère (FCT-116)", () => {
    // Accorder `stock` au caissier ouvre `/inventory` : le rôle n'intervient
    // pas dans la décision d'accès.
    const cashierWithStock: readonly (
      | "checkout"
      | "debts"
      | "stock"
      | "purchases"
      | "discounts"
      | "cashClose"
      | "reports"
      | "management"
      | "users"
      | "settings"
      | "cashRegisters"
    )[] = [...defaultCapabilitiesFor("CASHIER"), "stock"];

    expect(resolveAccess("/inventory", cashierWithStock)).toBe("allowed");
    expect(resolveAccess("/inventory", defaultCapabilitiesFor("CASHIER"))).toBe(
      "forbidden",
    );

    // Retirer `checkout` au caissier ferme `/pos`, sans toucher `/debts`.
    const cashierWithoutCheckout = defaultCapabilitiesFor("CASHIER").filter(
      (capability) => capability !== "checkout",
    );

    expect(resolveAccess("/pos", cashierWithoutCheckout)).toBe("forbidden");
    expect(resolveAccess("/debts", cashierWithoutCheckout)).toBe("allowed");
  });

  it("réserve `/admin/roles` à un porteur de la permission users", () => {
    expect(resolveAccess("/admin/roles", defaultCapabilitiesFor("ADMIN"))).toBe(
      "allowed",
    );
    expect(resolveAccess("/admin/roles", defaultCapabilitiesFor("MANAGER"))).toBe(
      "forbidden",
    );
  });

  it("exige une session sur toute route non publique", () => {
    expect(resolveAccess("/pos", null)).toBe("unauthenticated");
    expect(resolveAccess("/admin", null)).toBe("unauthenticated");
    expect(resolveAccess("/inventory", null)).toBe("unauthenticated");
  });

  it("laisse passer les routes publiques, authentifiées ou non", () => {
    expect(resolveAccess("/", null)).toBe("public");
    expect(resolveAccess("/login", null)).toBe("public");
    expect(resolveAccess("/unauthorized", null)).toBe("public");
    expect(resolveAccess("/login", ["checkout"])).toBe("public");
  });

  it("reconnaît les routes publiques et leurs sous-routes", () => {
    expect(isPublicPath("/")).toBe(true);
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/unauthorized")).toBe(true);
    expect(isPublicPath("/logged-out")).toBe(false);
    expect(isPublicPath("/logins")).toBe(false);
  });
});
