import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  ROLE_PERMISSION_ERROR_MESSAGE_KEYS,
  type RolePermissionErrorCode,
} from "@/lib/role-messages";
import {
  CAPABILITIES,
  DEFAULT_ROLE_CAPABILITIES,
  defaultCapabilitiesFor,
  type Capability,
} from "@/server/auth/capabilities";
import { APP_ROLES, type AppRole } from "@/server/auth/roles";
import {
  buildRolePermissionAuditDetails,
  ROLE_PERMISSION_AUDIT_ACTIONS,
  ROLE_PERMISSION_AUDIT_ACTION_LIST,
} from "@/server/auth/role-permission-audit";
import {
  canEditRoleMatrix,
  checkAdminProtection,
  checkCanEditRoleMatrix,
  checkRoleCapabilityInput,
} from "@/server/auth/role-permission-guards";
import {
  applyRoleCapabilityChange,
  getRoleCapabilities,
  listRoleCapabilityMatrix,
} from "@/server/auth/role-permissions";

/**
 * Tests de la matrice des permissions — `FCT-114` → `FCT-118`.
 *
 * ## Ce qui est vérifié
 *
 * 1. le **catalogue** des permissions est typé et fermé (`FCT-114`) ;
 * 2. la matrice **de référence** reproduit le CDC §14.4 ;
 * 3. le garde-fou d'**auto-protection** refuse de priver le rôle `ADMIN` de
 *    `management` ou de `users` (`FCT-117`) ;
 * 4. le détail d'une entrée de journal est une **liste blanche** de trois
 *    champs (`FCT-118`, `SEC-01`) ;
 * 5. en **intégration** (base PostgreSQL locale amorcée par le seed §14) :
 *    l'octroi et le retrait d'une permission sont **effectifs**, **tracés**,
 *    et le refus du garde-fou **laisse la matrice inchangée**.
 *
 * ## Nettoyage
 *
 * Les données de test (modifications de la matrice et entrées de journal
 * qu'elles ont générées) sont **restituées** en fin de test : la base reste
 * conforme au §14.4 (« matrice de référence ») et le journal reste vide, ce
 * que vérifie ensuite `npm run db:verify`.
 *
 * La suppression des entrées de journal créées par le test est une
 * **fixture de test** : elle n'ouvre aucun chemin applicatif de modification
 * du journal (`SEC-01` — `src/server/auth/role-permission-audit.ts` n'expose
 * qu'un `create`).
 */

/**
 * Identifiant de l'administrateur du seed §14 : les entrées de journal
 * portent l'identifiant de leur auteur (`AuditLog.userId`), l'acteur des
 * tests est donc un **compte réel**.
 */
let adminId = "";

/**
 * Construit un acteur porteur de permissions arbitraires.
 *
 * @param role Rôle de l'acteur.
 * @param capabilities Permissions portées par l'acteur.
 * @returns L'acteur.
 */
function actor(
  role: AppRole,
  capabilities: readonly Capability[],
): {
  readonly id: string;
  readonly role: AppRole;
  readonly capabilities: readonly Capability[];
} {
  return { id: adminId, role, capabilities };
}

/**
 * Restitue la matrice de référence du CDC §14.4 et supprime les entrées de
 * journal créées par le test.
 */
afterAll(async () => {
  for (const role of APP_ROLES) {
    for (const capability of DEFAULT_ROLE_CAPABILITIES[role]) {
      await prisma.rolePermission.upsert({
        where: { role_capability: { role, capability } },
        create: { role, capability, granted: true },
        update: { granted: true },
      });
    }
  }

  const known = new Set(
    APP_ROLES.flatMap((role) =>
      DEFAULT_ROLE_CAPABILITIES[role].map(
        (capability) => `${role}/${capability}`,
      ),
    ),
  );

  const rows = await prisma.rolePermission.findMany({
    select: { role: true, capability: true },
  });

  for (const row of rows) {
    if (!known.has(`${row.role}/${row.capability}`)) {
      await prisma.rolePermission.delete({
        where: {
          role_capability: { role: row.role, capability: row.capability },
        },
      });
    }
  }

  // Les entrées de journal créées par le test (octrois, retraits et refus
  // tracés) sont supprimées : la base doit rester conforme à son état
  // d'amorçage (« AuditLog vide »), contrôle vérifié par `npm run db:verify`.
  await prisma.auditLog.deleteMany({
    where: { action: { in: [...ROLE_PERMISSION_AUDIT_ACTION_LIST] } },
  });
});

describe("permissions — catalogue et matrice de référence (FCT-114, FCT-115)", () => {
  it("expose les onze permissions métier du catalogue", () => {
    expect(CAPABILITIES).toHaveLength(11);
    expect(new Set(CAPABILITIES).size).toBe(11);
  });

  it("reproduit la matrice de référence du CDC §14.4", () => {
    expect(DEFAULT_ROLE_CAPABILITIES.ADMIN).toHaveLength(11);
    expect(DEFAULT_ROLE_CAPABILITIES.MANAGER).toHaveLength(8);
    expect(DEFAULT_ROLE_CAPABILITIES.CASHIER).toEqual(["checkout", "debts"]);
  });
});

describe("permissions — garde-fou d'auto-protection (FCT-117)", () => {
  it("refuse de retirer `management` ou `users` au rôle ADMIN", () => {
    for (const capability of ["management", "users"] as const) {
      const decision = checkAdminProtection({
        role: "ADMIN",
        capability,
        requestedGranted: false,
        currentGranted: true,
      });

      expect(decision.allowed).toBe(false);
      expect(decision.failure).toBe("last-admin-permission");
    }
  });

  it("autorise l'octroi de `management` ou `users` au rôle ADMIN", () => {
    for (const capability of ["management", "users"] as const) {
      const decision = checkAdminProtection({
        role: "ADMIN",
        capability,
        requestedGranted: true,
        currentGranted: false,
      });

      expect(decision.allowed).toBe(true);
      expect(decision.failure).toBeNull();
    }
  });

  it("ne contraint ni le MANAGER ni le CAISSIER", () => {
    for (const role of ["MANAGER", "CASHIER"] as const) {
      const decision = checkAdminProtection({
        role,
        capability: "management",
        requestedGranted: false,
        currentGranted: true,
      });

      expect(decision.allowed).toBe(true);
    }
  });

  it("réserve l'édition de la matrice à l'ADMIN porteur de `users`", () => {
    expect(
      canEditRoleMatrix("ADMIN", defaultCapabilitiesFor("ADMIN")),
    ).toBe(true);
    expect(
      canEditRoleMatrix("MANAGER", defaultCapabilitiesFor("MANAGER")),
    ).toBe(false);
    expect(canEditRoleMatrix("ADMIN", ["checkout"])).toBe(false);

    const decision = checkCanEditRoleMatrix("CASHIER", ["users"]);
    expect(decision.allowed).toBe(false);
    expect(decision.failure).toBe("forbidden");
  });

  it("refuse un rôle ou une permission hors catalogue", () => {
    expect(checkRoleCapabilityInput("ADMIN", "checkout").allowed).toBe(true);
    expect(checkRoleCapabilityInput("ROOT", "checkout").failure).toBe(
      "invalid-input",
    );
    expect(checkRoleCapabilityInput("ADMIN", "superpowers").failure).toBe(
      "invalid-input",
    );
  });
});

describe("permissions — traçabilité (FCT-118, SEC-01)", () => {
  it("n'inscrit que le rôle, la permission et l'état dans le journal", () => {
    const details = buildRolePermissionAuditDetails({
      role: "CASHIER",
      capability: "debts",
      granted: false,
    });

    expect(JSON.parse(details)).toEqual({
      role: "CASHIER",
      capability: "debts",
      granted: false,
    });
    expect(Object.keys(JSON.parse(details) as object)).toHaveLength(3);
  });

  it("associe une clé de traduction à chaque code d'erreur", () => {
    const codes: readonly RolePermissionErrorCode[] = [
      "unauthenticated",
      "forbidden",
      "invalid-input",
      "last-admin-permission",
      "unknown",
    ];

    for (const code of codes) {
      expect(ROLE_PERMISSION_ERROR_MESSAGE_KEYS[code]).toMatch(/^errors\./);
    }
  });
});

describe("permissions — application effective en base (FCT-115, FCT-117, FCT-118)", () => {
  beforeAll(async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@kwame.cm" },
      select: { id: true },
    });

    adminId = admin.id;
  });

  it("lit la matrice amorcée par le seed §14.4", async () => {
    const matrix = await listRoleCapabilityMatrix();

    expect(matrix.ADMIN).toHaveLength(11);
    expect(matrix.MANAGER).toHaveLength(8);
    expect(matrix.CASHIER).toEqual(
      expect.arrayContaining(["checkout", "debts"]),
    );
    expect(await getRoleCapabilities("CASHIER")).toContain("debts");
  });

  it("retire puis réaccorde une permission, en tracant chaque opération", async () => {
    const revoked = await applyRoleCapabilityChange(
      actor("ADMIN", defaultCapabilitiesFor("ADMIN")),
      "CASHIER",
      "debts",
      false,
    );

    expect(revoked.ok).toBe(true);
    expect(await getRoleCapabilities("CASHIER")).not.toContain("debts");

    const revokedEntry = await prisma.auditLog.findFirst({
      where: { action: ROLE_PERMISSION_AUDIT_ACTIONS.UPDATE },
      orderBy: { createdAt: "desc" },
      select: { action: true, details: true },
    });

    expect(revokedEntry?.action).toBe(ROLE_PERMISSION_AUDIT_ACTIONS.UPDATE);
    expect(JSON.parse(revokedEntry?.details ?? "{}")).toEqual({
      role: "CASHIER",
      capability: "debts",
      granted: false,
    });

    const granted = await applyRoleCapabilityChange(
      actor("ADMIN", defaultCapabilitiesFor("ADMIN")),
      "CASHIER",
      "debts",
      true,
    );

    expect(granted.ok).toBe(true);
    expect(await getRoleCapabilities("CASHIER")).toContain("debts");
  });

  it("refuse de priver l'ADMIN de `management` et laisse la matrice inchangée", async () => {
    const before = await getRoleCapabilities("ADMIN");

    const decision = await applyRoleCapabilityChange(
      actor("ADMIN", defaultCapabilitiesFor("ADMIN")),
      "ADMIN",
      "management",
      false,
    );

    expect(decision.ok).toBe(false);
    expect(decision.code).toBe("last-admin-permission");
    expect(await getRoleCapabilities("ADMIN")).toEqual(before);

    // Le refus est tracé avec une action **distincte** : il ne doit jamais
    // se confondre avec un octroi (`FCT-117`, `FCT-118`).
    const rejectedEntry = await prisma.auditLog.findFirst({
      where: { action: ROLE_PERMISSION_AUDIT_ACTIONS.REJECTED },
      orderBy: { createdAt: "desc" },
      select: { action: true, details: true },
    });

    expect(rejectedEntry?.action).toBe(
      ROLE_PERMISSION_AUDIT_ACTIONS.REJECTED,
    );
    expect(JSON.parse(rejectedEntry?.details ?? "{}")).toEqual({
      role: "ADMIN",
      capability: "management",
      granted: true,
    });
  });

  it("distingue le refus de l'octroi dans le journal (FCT-117, FCT-118)", async () => {
    const entries = await prisma.auditLog.findMany({
      where: { action: { in: [...ROLE_PERMISSION_AUDIT_ACTION_LIST] } },
      orderBy: { createdAt: "asc" },
      select: { action: true, details: true },
    });

    // Les octrois et retraits effectifs portent l'action d'octroi…
    const updates = entries.filter(
      (entry) => entry.action === ROLE_PERMISSION_AUDIT_ACTIONS.UPDATE,
    );

    // …et les refus du garde-fou celle de refus.
    const rejections = entries.filter(
      (entry) => entry.action === ROLE_PERMISSION_AUDIT_ACTIONS.REJECTED,
    );

    expect(updates.length).toBeGreaterThan(0);
    expect(rejections.length).toBeGreaterThan(0);

    for (const entry of entries) {
      const details = JSON.parse(entry.details) as Record<string, unknown>;

      // Liste blanche fermée : ni rôle, ni permission, ni état ne sont
      // absents — et rien d'autre n'y figure.
      expect(Object.keys(details).sort()).toEqual([
        "capability",
        "granted",
        "role",
      ]);
    }
  });

  it("refuse toute modification à un acteur non habilité", async () => {
    const decision = await applyRoleCapabilityChange(
      actor("MANAGER", defaultCapabilitiesFor("MANAGER")),
      "CASHIER",
      "checkout",
      false,
    );

    expect(decision.ok).toBe(false);
    expect(decision.code).toBe("forbidden");
  });
});
