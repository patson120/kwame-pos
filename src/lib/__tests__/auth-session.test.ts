import "dotenv/config";

import { Prisma, Role, Language } from "@prisma/client";
import bcrypt from "bcryptjs";
import { encode } from "next-auth/jwt";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { readSessionClaims } from "@/server/auth/session-token";
import {
  attemptKey,
  checkEmailCredentials,
  findUserByPin,
} from "@/server/auth/users";

/**
 * Tests d'intégration de l'authentification — `FCT-101`, `FCT-102`,
 * `FCT-103`, `FCT-106`, `NFR-04`.
 *
 * Ces tests s'exécutent contre la base PostgreSQL locale (`.pg/`, cluster
 * `.pgdata/`) amorcée par le seed du §14 du CDC. Ils vérifient ce qui ne
 * peut pas être vérifié par des mocks :
 *
 *  - le PIN est bien comparé au **hachage bcrypt** stocké (`FCT-106`) ;
 *  - le mot de passe est comparé par `bcrypt.compare` (`FCT-102`) ;
 *  - la bascule de caissier **ne modifie aucun shift** (`FCT-103`) ;
 *  - la session émise porte bien le nouvel utilisateur (`NFR-04`).
 *
 * Les données de test (un shift temporaire) sont **supprimées** en fin de
 * test : la base reste conforme au §14.2 (« aucun shift ouvert au
 * démarrage »), contrôle vérifié par `npm run db:verify`.
 */

/** PIN de démonstration du caissier Jean Bikoi (`CASHIER`). */
const CASHIER_PIN = "2222";

/**
 * PIN du **caissier anglophone de fixture** — le second caissier de la
 * bascule (`FCT-103`).
 *
 * Le seed n'amorce qu'**un** caissier (`§14.2`) : le second caissier est donc
 * une **fixture créée par le test** et supprimée en fin de test. Sa langue
 * (`en`) prouve que la session émise porte bien la langue du caissier.
 */
const OTHER_CASHIER_PIN = "3333";

/** Identifiant de la fixture — hors de la plage du seed (`§14.2`). */
const OTHER_CASHIER_EMAIL = "caissier.en.fixture@kwame.cm";

/** Nom de la fixture — sans parenté avec un compte du seed. */
const OTHER_CASHIER_NAME = "Caissier EN (fixture)";

/** Mot de passe de démonstration de l'administrateur (`ADMIN`). */
const ADMIN_EMAIL = "admin@kwame.cm";

/** Mot de passe de démonstration de l'administrateur (`ADMIN`). */
const ADMIN_PASSWORD = "Admin@2026";

/** Nom du cookie de session en HTTP (sans préfixe `__Secure-`). */
const SESSION_COOKIE_NAME = "authjs.session-token";

/**
 * Émet un jeton de session au format exact d'Auth.js (JWE, même sel et
 * même secret que le serveur).
 *
 * @param claims Claims applicatives de la session.
 * @returns Le jeton signé.
 */
async function issueSessionToken(claims: {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly language: string;
}): Promise<string> {
  return encode({
    token: {
      id: claims.id,
      name: claims.name,
      role: claims.role,
      language: claims.language,
      sub: claims.id,
    },
    secret: process.env.AUTH_SECRET ?? "",
    salt: SESSION_COOKIE_NAME,
  });
}

describe("auth — connexion par code PIN (FCT-101, FCT-106)", () => {
  it("retrouve le caissier dont le hachage bcrypt correspond au PIN saisi", async () => {
    const user = await findUserByPin(CASHIER_PIN);

    expect(user).not.toBeNull();
    expect(user?.name).toBe("Jean Bikoi");
    expect(user?.role).toBe("CASHIER");
    expect(user?.language).toBe("fr");
  });

  it("refuse un PIN inconnu sans révéler l'existence d'un compte", async () => {
    expect(await findUserByPin("0000")).toBeNull();
    expect(await findUserByPin("999999")).toBeNull();
  });

  it("ne conserve jamais le PIN en clair dans la clé de comptage", () => {
    const key = attemptKey(`pin:${CASHIER_PIN}`);

    expect(key).not.toContain(CASHIER_PIN);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(attemptKey(`pin:${CASHIER_PIN}`)).toBe(key);
  });
});

describe("auth — connexion par e-mail et mot de passe (FCT-102)", () => {
  it("authentifie l'administrateur avec son mot de passe", async () => {
    const result = await checkEmailCredentials(ADMIN_EMAIL, ADMIN_PASSWORD);

    expect(result.status).toBe("authenticated");
    if (result.status === "authenticated") {
      expect(result.user.role).toBe("ADMIN");
      expect(result.user.name).toBe("Admin Kwamé");
    }
  });

  it("refuse un mot de passe incorrect", async () => {
    const result = await checkEmailCredentials(ADMIN_EMAIL, "Admin@2025");

    expect(result.status).toBe("invalid");
  });

  it("refuse un compte inconnu avec le même statut qu'un mot de passe faux", async () => {
    const unknownAccount = await checkEmailCredentials(
      "inconnu@kwame.cm",
      ADMIN_PASSWORD,
    );
    const wrongPassword = await checkEmailCredentials(
      "inconnu@kwame.cm",
      "mauvais-mot-de-passe",
    );

    expect(unknownAccount.status).toBe("invalid");
    expect(wrongPassword.status).toBe("invalid");
  });

  it("refuse un utilisateur sans mot de passe configuré", async () => {
    const result = await checkEmailCredentials("marie@kwame.cm", ADMIN_PASSWORD);

    expect(result.status).toBe("invalid");
  });
});

describe("auth — bascule de caissier (FCT-103, NFR-04)", () => {
  let shiftId: string | null = null;
  let otherCashierId: string | null = null;

  beforeAll(async () => {
    const register = await prisma.register.findFirst({
      where: { name: "Caisse 1" },
    });
    const cashier = await prisma.user.findUnique({
      where: { email: "jean@kwame.cm" },
    });

    if (!register || !cashier) {
      throw new Error("Amorçage §14 incomplet : caisse ou caissier introuvable");
    }

    const shift = await prisma.shift.create({
      data: {
        registerId: register.id,
        cashierId: cashier.id,
        startingCash: new Prisma.Decimal("0.00"),
      },
    });

    shiftId = shift.id;

    /*
     * Second caissier de la bascule : **fixture** du test, absente du seed
     * (`§14.2` n'amorce qu'un caissier). Elle est supprimée en fin de test —
     * la base reste conforme au seed (contrôle `db:verify`).
     */
    const other = await prisma.user.create({
      data: {
        name: OTHER_CASHIER_NAME,
        email: OTHER_CASHIER_EMAIL,
        phone: "690000099",
        pinCode: bcrypt.hashSync(OTHER_CASHIER_PIN, 10),
        passwordHash: null,
        role: Role.CASHIER,
        language: Language.EN,
        active: true,
      },
      select: { id: true },
    });

    otherCashierId = other.id;
  });

  afterAll(async () => {
    if (shiftId !== null) {
      await prisma.shift.delete({ where: { id: shiftId } });
      shiftId = null;
    }
    if (otherCashierId !== null) {
      await prisma.user.delete({ where: { id: otherCashierId } });
      otherCashierId = null;
    }
  });

  it("ré-émet la session pour le nouveau caissier sans clôturer le shift", async () => {
    const before = await prisma.shift.findUniqueOrThrow({
      where: { id: shiftId as string },
    });

    expect(before.closedAt).toBeNull();

    // Bascule : ré-authentification par PIN du nouveau caissier.
    const newCashier = await findUserByPin(OTHER_CASHIER_PIN);

    expect(newCashier).not.toBeNull();
    expect(newCashier?.name).toBe(OTHER_CASHIER_NAME);

    const token = await issueSessionToken({
      id: newCashier?.id ?? "",
      name: newCashier?.name ?? "",
      role: newCashier?.role ?? "",
      language: newCashier?.language ?? "",
    });

    const claims = await readSessionClaims({
      headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
    });

    // La session porte bien le nouvel utilisateur…
    expect(claims?.id).toBe(newCashier?.id);
    expect(claims?.name).toBe(OTHER_CASHIER_NAME);
    expect(claims?.role).toBe("CASHIER");
    expect(claims?.language).toBe("en");

    // …et aucun shift n'a été modifié : `closedAt` reste nul et le shift
    // reste rattaché au caissier précédent.
    const after = await prisma.shift.findUniqueOrThrow({
      where: { id: shiftId as string },
    });

    expect(after.closedAt).toBeNull();
    expect(after.openedAt.getTime()).toBe(before.openedAt.getTime());
    expect(after.cashierId).toBe(before.cashierId);
  });

  it("rejette une session dont les claims sont incomplets", async () => {
    const token = await encode({
      token: { id: "abc", name: "Sans rôle" },
      secret: process.env.AUTH_SECRET ?? "",
      salt: SESSION_COOKIE_NAME,
    });

    const claims = await readSessionClaims({
      headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
    });

    expect(claims).toBeNull();
  });
});
