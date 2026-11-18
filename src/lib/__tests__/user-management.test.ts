import "dotenv/config";

import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { defaultCapabilitiesFor } from "@/server/auth/capabilities";
import { checkEmailCredentials, findUserByPin } from "@/server/auth/users";
import type { AppRole } from "@/server/auth/permissions";
import {
  createUser,
  reactivateUser,
  resetUserPassword,
  updateUser,
  type UserActor,
} from "@/server/users/service";
import { USER_AUDIT_ACTIONS } from "@/lib/user-types";

/**
 * Tests de gestion des comptes — `FCT-107`, `FCT-109`, `FCT-111`, `FCT-112`.
 *
 * ## Périmètre
 *
 * Ces tests s'exécutent contre la base PostgreSQL locale amorcée par le seed
 * du §14 du CDC et couvrent les deux corrections arbitrées :
 *
 *  1. la **réactivation** d'un compte désactivé (`FCT-107`), réservée à
 *     l'`ADMIN`, tracée dans `AuditLog` (`FCT-111`) ;
 *  2. la **promotion de rôle sans mot de passe** : un compte promu vers un
 *     rôle qui exige un mot de passe (`ADMIN`, `MANAGER`) sans en fournir est
 *     **refusé** (`password-required`), et la même promotion **réussit** si le
 *     mot de passe est fourni dans la même action (`FCT-109`).
 *
 * ## Nettoyage
 *
 * Les données de test (un compte de recette et les entrées de journal qu'il a
 * générées) sont **supprimées** en fin de test : la base reste conforme au
 * §14.2 (« 4 utilisateurs », « `AuditLog` vide à l'amorçage »), contrôle
 * vérifié par `npm run db:verify`.
 *
 * La suppression des entrées de journal créées par le test est une **fixture
 * de test** : elle n'ouvre aucun chemin applicatif de modification du journal
 * (`SEC-01` — `src/server/users/audit.ts` n'expose qu'un `create`).
 */

/** Adresse e-mail du compte de recette. */
const TEST_EMAIL = "test.promotion@kwame.cm";

/** Code PIN du compte de recette. */
const TEST_PIN = "8642";

/** Mot de passe attribué lors de la promotion. */
const TEST_PASSWORD = "Promu@2026";

/** Actions du journal d'audit susceptibles d'être produites par le test. */
const TEST_AUDIT_ACTIONS: readonly string[] = [
  USER_AUDIT_ACTIONS.CREATE,
  USER_AUDIT_ACTIONS.UPDATE,
  USER_AUDIT_ACTIONS.DEACTIVATE,
  USER_AUDIT_ACTIONS.REACTIVATE,
  USER_AUDIT_ACTIONS.PIN_RESET,
  USER_AUDIT_ACTIONS.PASSWORD_RESET,
];

/** Identifiant du compte de recette (null avant sa création). */
let testUserId: string | null = null;

/**
 * Construit un acteur de test à partir d'un utilisateur du seed.
 *
 * @param email Adresse e-mail de l'utilisateur.
 * @param role Rôle attribué à l'acteur.
 * @returns L'acteur.
 */
async function seedActor(email: string, role: AppRole): Promise<UserActor> {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });

  return {
    id: user.id,
    name: user.name,
    role,
    capabilities: defaultCapabilitiesFor(role),
  };
}

/** Saisie brute d'un compte de recette. */
const BASE_INPUT = {
  name: "Compte de recette",
  email: TEST_EMAIL,
  phone: "699000099",
  role: "CASHIER",
  language: "FR",
  pin: TEST_PIN,
  password: "",
} as const;

/**
 * Supprime les données créées par le test.
 */
afterAll(async () => {
  const userId = testUserId;

  if (userId === null) {
    return;
  }

  const entries = await prisma.auditLog.findMany({
    where: { action: { in: [...TEST_AUDIT_ACTIONS] } },
    select: { id: true, details: true },
  });

  const created = entries.filter((entry) => entry.details.includes(userId));

  await prisma.auditLog.deleteMany({
    where: { id: { in: created.map((entry) => entry.id) } },
  });

  await prisma.user.deleteMany({ where: { id: userId } });
});

describe("gestion des comptes — réactivation (FCT-107, FCT-111, FCT-112)", () => {
  beforeAll(async () => {
    const admin = await seedActor("admin@kwame.cm", "ADMIN");

    const created = await createUser(admin, { ...BASE_INPUT });
    expect(created.ok).toBe(true);

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: TEST_EMAIL },
    });
    testUserId = user.id;
  });

  it("refuse la réactivation à un MANAGER (lecture seule)", async () => {
    const manager = await seedActor("marie@kwame.cm", "MANAGER");

    const result = await reactivateUser(manager, testUserId ?? "");

    expect(result.ok).toBe(false);
    expect(result.code).toBe("forbidden");

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: testUserId ?? "" },
    });
    expect(user.active).toBe(true);
  });

  it("désactive puis réactive le compte avec l'ADMIN et trace USER_REACTIVATE", async () => {
    const admin = await seedActor("admin@kwame.cm", "ADMIN");

    const deactivated = await updateUser(admin, testUserId ?? "", {
      ...BASE_INPUT,
    });
    expect(deactivated.ok).toBe(true);

    await prisma.user.update({
      where: { id: testUserId ?? "" },
      data: { active: false },
    });

    const result = await reactivateUser(admin, testUserId ?? "");

    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: testUserId ?? "" },
    });
    expect(user.active).toBe(true);

    const entries = await prisma.auditLog.findMany({
      where: { action: USER_AUDIT_ACTIONS.REACTIVATE },
    });

    expect(entries.length).toBe(1);
    expect(entries[0]?.userId).toBe(admin.id);
    expect(entries[0]?.details).toContain(testUserId ?? "");
    expect(entries[0]?.details).not.toContain(TEST_PIN);
  });

  it("refuse la réactivation d'un compte déjà actif", async () => {
    const admin = await seedActor("admin@kwame.cm", "ADMIN");

    const result = await reactivateUser(admin, testUserId ?? "");

    expect(result.ok).toBe(false);
    expect(result.code).toBe("already-active");
  });

  it("rétablit la connexion par PIN du compte réactivé", async () => {
    const found = await findUserByPin(TEST_PIN);

    expect(found).not.toBeNull();
    expect(found?.id).toBe(testUserId);
  });
});

describe("gestion des comptes — promotion de rôle et mot de passe (FCT-109)", () => {
  it("refuse la promotion vers MANAGER sans mot de passe (password-required)", async () => {
    const admin = await seedActor("admin@kwame.cm", "ADMIN");

    const result = await updateUser(admin, testUserId ?? "", {
      ...BASE_INPUT,
      role: "MANAGER",
      password: "",
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("password-required");

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: testUserId ?? "" },
    });
    expect(user.role).toBe("CASHIER");
    expect(user.passwordHash).toBeNull();
  });

  it("accepte la promotion vers MANAGER avec un mot de passe fourni dans la même action", async () => {
    const admin = await seedActor("admin@kwame.cm", "ADMIN");

    const result = await updateUser(admin, testUserId ?? "", {
      ...BASE_INPUT,
      role: "MANAGER",
      password: TEST_PASSWORD,
    });

    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: testUserId ?? "" },
    });

    expect(user.role).toBe("MANAGER");
    expect(user.passwordHash).not.toBeNull();
    expect(user.passwordHash?.startsWith("$2")).toBe(true);
    expect(user.passwordHash).not.toContain(TEST_PASSWORD);
    expect(bcrypt.compareSync(TEST_PASSWORD, user.passwordHash ?? "")).toBe(
      true,
    );

    // Le journal distingue l'attribution du mot de passe d'une simple
    // retouche : le marqueur est present, et il ne porte aucun secret.
    const entry = await prisma.auditLog.findFirst({
      where: { action: USER_AUDIT_ACTIONS.UPDATE },
      orderBy: { createdAt: "desc" },
    });

    expect(entry?.details).toContain('"passwordSet":true');
    expect(entry?.details).not.toContain(TEST_PASSWORD);
    expect(entry?.details).not.toContain("$2");
  });

  it("permet au compte promu de se connecter par e-mail", async () => {
    const result = await checkEmailCredentials(TEST_EMAIL, TEST_PASSWORD);

    expect(result.status).toBe("authenticated");
    expect(result.status === "authenticated" ? result.user.id : null).toBe(
      testUserId,
    );
  });

  it("ne marque pas l'attribution d'un mot de passe lors d'une edition sans mot de passe", async () => {
    const admin = await seedActor("admin@kwame.cm", "ADMIN");

    const result = await updateUser(admin, testUserId ?? "", {
      ...BASE_INPUT,
      role: "MANAGER",
      password: "",
      phone: "699000098",
    });

    expect(result.ok).toBe(true);

    const entry = await prisma.auditLog.findFirst({
      where: { action: USER_AUDIT_ACTIONS.UPDATE },
      orderBy: { createdAt: "desc" },
    });

    expect(entry?.details).not.toContain("passwordSet");
  });

  it("marque la reinitialisation d'un mot de passe par l'action dediee", async () => {
    const admin = await seedActor("admin@kwame.cm", "ADMIN");

    const result = await resetUserPassword(
      admin,
      testUserId ?? "",
      "Reinitialise@2026",
    );

    expect(result.ok).toBe(true);

    const entry = await prisma.auditLog.findFirst({
      where: { action: USER_AUDIT_ACTIONS.PASSWORD_RESET },
      orderBy: { createdAt: "desc" },
    });

    expect(entry?.details).toContain('"passwordSet":true');
    expect(entry?.details).not.toContain("Reinitialise@2026");
    expect(entry?.details).not.toContain("$2");
  });

  it("ignore un mot de passe transmis pour un compte qui en possède déjà un", async () => {
    const admin = await seedActor("admin@kwame.cm", "ADMIN");

    const before = await prisma.user.findUniqueOrThrow({
      where: { id: testUserId ?? "" },
    });

    const result = await updateUser(admin, testUserId ?? "", {
      ...BASE_INPUT,
      role: "MANAGER",
      password: "AutreMotDePasse@2026",
    });

    expect(result.ok).toBe(true);

    const after = await prisma.user.findUniqueOrThrow({
      where: { id: testUserId ?? "" },
    });

    expect(after.passwordHash).toBe(before.passwordHash);
  });

  it("refuse un mot de passe trop court lors de la promotion", async () => {
    const admin = await seedActor("admin@kwame.cm", "ADMIN");

    await prisma.user.update({
      where: { id: testUserId ?? "" },
      data: { passwordHash: null },
    });

    const result = await updateUser(admin, testUserId ?? "", {
      ...BASE_INPUT,
      role: "MANAGER",
      password: "court",
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("invalid-password");
  });
});
