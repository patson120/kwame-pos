import { describe, expect, it } from "vitest";

import { defaultCapabilitiesFor } from "@/server/auth/capabilities";
import {
  canManageUsers,
  canViewUsers,
  checkCanManageUsers,
  checkCanViewUsers,
  checkLastAdmin,
  checkReactivation,
  checkSelfDeactivation,
  guardFailureToErrorCode,
} from "@/server/users/guards";

/**
 * Tests des garde-fous d'auto-protection — `FCT-112`, `FCT-116`.
 *
 * Module **pur** : les règles sont vérifiées sans base de données.
 *
 * Les droits de gestion des comptes sont **portés par la matrice rôle →
 * permission** : les tests utilisent donc les permissions de référence du
 * CDC (§14.4) comme permissions de session.
 */
describe("garde-fous — droits de gestion (FCT-112, FCT-116)", () => {
  it("n'accorde l'écriture qu'aux rôles porteurs de la permission users", () => {
    expect(canManageUsers(defaultCapabilitiesFor("ADMIN"))).toBe(true);
    expect(canManageUsers(defaultCapabilitiesFor("MANAGER"))).toBe(false);
    expect(canManageUsers(defaultCapabilitiesFor("CASHIER"))).toBe(false);
  });

  it("n'accorde la lecture qu'aux rôles porteurs de la permission management", () => {
    expect(canViewUsers(defaultCapabilitiesFor("ADMIN"))).toBe(true);
    expect(canViewUsers(defaultCapabilitiesFor("MANAGER"))).toBe(true);
    expect(canViewUsers(defaultCapabilitiesFor("CASHIER"))).toBe(false);
  });

  it("refuse toute modification à un MANAGER (lecture seule)", () => {
    const decision = checkCanManageUsers(defaultCapabilitiesFor("MANAGER"));

    expect(decision.allowed).toBe(false);
    expect(decision.failure).toBe("forbidden");
    expect(guardFailureToErrorCode("forbidden")).toBe("forbidden");
  });

  it("autorise l'ADMIN", () => {
    const decision = checkCanManageUsers(defaultCapabilitiesFor("ADMIN"));

    expect(decision.allowed).toBe(true);
    expect(decision.failure).toBeNull();
  });

  it("refuse la lecture à un rôle sans la permission management", () => {
    const decision = checkCanViewUsers(defaultCapabilitiesFor("CASHIER"));

    expect(decision.allowed).toBe(false);
    expect(decision.failure).toBe("forbidden");
  });
});

describe("garde-fous — auto-désactivation (FCT-112)", () => {
  it("refuse qu'un administrateur désactive son propre compte", () => {
    const decision = checkSelfDeactivation("user-admin", "user-admin");

    expect(decision.allowed).toBe(false);
    expect(decision.failure).toBe("self-deactivation");
    expect(guardFailureToErrorCode("self-deactivation")).toBe(
      "self-deactivation",
    );
  });

  it("autorise la désactivation d'un autre compte", () => {
    const decision = checkSelfDeactivation("user-admin", "user-cashier");

    expect(decision.allowed).toBe(true);
    expect(decision.failure).toBeNull();
  });
});

describe("garde-fous — dernier administrateur actif (FCT-112)", () => {
  it("refuse de désactiver ou de rétrograder le dernier administrateur actif", () => {
    const decision = checkLastAdmin({
      targetIsActiveAdmin: true,
      otherActiveAdminCount: 0,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.failure).toBe("last-admin");
    expect(guardFailureToErrorCode("last-admin")).toBe("last-admin");
  });

  it("autorise lorsqu'un autre administrateur actif subsiste", () => {
    const decision = checkLastAdmin({
      targetIsActiveAdmin: true,
      otherActiveAdminCount: 1,
    });

    expect(decision.allowed).toBe(true);
    expect(decision.failure).toBeNull();
  });

  it("n'applique pas le garde-fou à un compte non administrateur", () => {
    const decision = checkLastAdmin({
      targetIsActiveAdmin: false,
      otherActiveAdminCount: 0,
    });

    expect(decision.allowed).toBe(true);
  });
});

describe("garde-fous — réactivation (FCT-107, FCT-112)", () => {
  it("autorise la réactivation d'un compte désactivé", () => {
    const decision = checkReactivation(false);

    expect(decision.allowed).toBe(true);
    expect(decision.failure).toBeNull();
  });

  it("refuse la réactivation d'un compte déjà actif (demande sans objet)", () => {
    const decision = checkReactivation(true);

    expect(decision.allowed).toBe(false);
    expect(decision.failure).toBe("already-active");
    expect(guardFailureToErrorCode("already-active")).toBe("already-active");
  });

  it("n'ouvre la réactivation qu'aux rôles porteurs de la permission users", () => {
    expect(checkCanManageUsers(defaultCapabilitiesFor("ADMIN")).allowed).toBe(
      true,
    );
    expect(checkCanManageUsers(defaultCapabilitiesFor("MANAGER")).allowed).toBe(
      false,
    );
    expect(checkCanManageUsers(defaultCapabilitiesFor("MANAGER")).failure).toBe(
      "forbidden",
    );
  });
});
