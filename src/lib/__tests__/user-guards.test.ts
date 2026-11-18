import { describe, expect, it } from "vitest";

import {
  canManageUsers,
  checkCanManageUsers,
  checkLastAdmin,
  checkReactivation,
  checkSelfDeactivation,
  guardFailureToErrorCode,
} from "@/server/users/guards";

/**
 * Tests des garde-fous d'auto-protection — `FCT-112`.
 *
 * Module **pur** : les règles sont vérifiées sans base de données.
 */
describe("garde-fous — droits de gestion (FCT-112)", () => {
  it("n'accorde la gestion des comptes qu'à l'ADMIN", () => {
    expect(canManageUsers("ADMIN")).toBe(true);
    expect(canManageUsers("MANAGER")).toBe(false);
    expect(canManageUsers("CASHIER")).toBe(false);
  });

  it("refuse toute modification à un MANAGER (lecture seule)", () => {
    const decision = checkCanManageUsers("MANAGER");

    expect(decision.allowed).toBe(false);
    expect(decision.failure).toBe("forbidden");
    expect(guardFailureToErrorCode("forbidden")).toBe("forbidden");
  });

  it("autorise l'ADMIN", () => {
    const decision = checkCanManageUsers("ADMIN");

    expect(decision.allowed).toBe(true);
    expect(decision.failure).toBeNull();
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

  it("n'ouvre la réactivation qu'à l'ADMIN", () => {
    expect(checkCanManageUsers("ADMIN").allowed).toBe(true);
    expect(checkCanManageUsers("MANAGER").allowed).toBe(false);
    expect(checkCanManageUsers("MANAGER").failure).toBe("forbidden");
  });
});
