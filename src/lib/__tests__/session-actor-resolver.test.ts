import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db";
import { auth } from "@/server/auth/config";
import { resolveAuditActor } from "@/server/audit/actor";
import { resolveCustomerActor } from "@/server/customers/actor";
import { resolveExpenseActor } from "@/server/expenses/actor";
import { resolveActor, resolveSessionUser } from "@/server/users/actor";

/**
 * Preuve de la **session périmée** — un compte disparu de la base doit être
 * refusé **explicitement**, et non échouer par une clé étrangère.
 *
 * ## Le défaut
 *
 * Le jeton de session est **auto-porteur** : il conserve l'identifiant de
 * l'utilisateur tel qu'il était au moment de la connexion. Après un
 * ré-amorçage de la base, les comptes sont recréés avec de **nouveaux**
 * identifiants : le jeton porte alors un identifiant **fantôme**. Les
 * écritures qui le reprennent — la trace d'audit (`AuditLog.userId`), le
 * mouvement de stock, la vente — violent la clé étrangère `User`, annulent
 * **toute** la transaction (`RG-001`) et produisent un échec **opaque**
 * (« *L'opération a échoué. Réessayez.* ») — un message qui invite à
 * réessayer une opération qui ne peut jamais aboutir.
 *
 * ## Le correctif
 *
 * Le résolveur commun `resolveSessionUser` (`src/server/users/actor.ts`)
 * vérifie l'**existence** du compte — **une seule** lecture indexée sur la clé
 * primaire — et renvoie `null` quand le compte a disparu : les appelants
 * traduisent déjà `null` par le code **`unauthenticated`**, dont le libellé
 * existe déjà dans les deux catalogues (« *Session expirée :
 * reconnectez-vous.* » / « *Session expired: please sign in again.* »).
 *
 * ## Ce que la preuve vérifie
 *
 * 1. un identifiant **absent** de la base → le résolveur renvoie `null` ;
 * 2. un identifiant **présent** → le résolveur renvoie l'acteur ;
 * 3. les **trois** résolveurs de `p4-client` utilisent le résolveur commun
 *    (invariant **structurel** : ils n'appellent plus `auth()` directement) —
 *    et le vérifient **comportementalement**.
 *
 * La suite s'exécute contre la base PostgreSQL locale : aucune donnée n'est
 * écrite (lecture seule), la base reste conforme au §14.2.
 */

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "../../../");

/*
 * La lecture de session est **simulée** : la preuve porte sur le contrôle
 * d'**existence** du compte, pas sur le décodage du jeton (déjà couvert par
 * `auth-session.test.ts`). Le module de configuration Auth.js n'est donc pas
 * chargé : aucun secret, aucun middleware, aucun état de session réel.
 */
vi.mock("@/server/auth/config", () => ({
  auth: vi.fn(),
}));

/**
 * Lit un fichier du code livré.
 *
 * @param relativePath Chemin relatif à la racine du dépôt.
 * @returns Le contenu du fichier.
 */
function readSource(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf8");
}

/** Identifiant d'un compte **absent** de la base (format `cuid`). */
const STALE_USER_ID = "cm0stale00000000000000000";

/** Adresse e-mail de l'administrateur amorcé par le seed (§14.2). */
const ADMIN_EMAIL = "admin@kwame.cm";

/**
 * Session simulée — la lecture de session est mockée.
 *
 * La surcharge `auth` d'Auth.js accepte aussi un middleware : le type est
 * volontairement réduit à la seule lecture de session.
 */
const authMock = vi.mocked(auth as unknown as () => Promise<unknown>);

/**
 * Construit une session de test — les claims sont ceux que le jeton
 * transporterait.
 *
 * @param id Identifiant porté par le jeton.
 * @returns La session simulée.
 */
function sessionFor(id: string): unknown {
  return {
    user: {
      id,
      name: "Admin Kwamé",
      role: "ADMIN",
      language: "fr",
      capabilities: ["management", "stock"],
    },
    expires: new Date(Date.now() + 3_600_000).toISOString(),
  };
}

/** Résolveurs de `p4-client` — dépôt d'un autre agent, accord de l'architecte. */
const CLIENT_RESOLVERS = [
  { path: "src/server/expenses/actor.ts", resolve: resolveExpenseActor },
  { path: "src/server/customers/actor.ts", resolve: resolveCustomerActor },
  { path: "src/server/audit/actor.ts", resolve: resolveAuditActor },
] as const;

describe("session périmée — un compte disparu est refusé explicitement", () => {
  beforeEach(() => {
    authMock.mockReset();
  });

  it("renvoie null quand le jeton porte un identifiant absent de la base", async () => {
    authMock.mockResolvedValue(sessionFor(STALE_USER_ID));

    expect(await resolveSessionUser()).toBeNull();
    expect(await resolveActor()).toBeNull();
  });

  it("renvoie l'acteur quand le jeton porte un identifiant présent en base", async () => {
    const account = await prisma.user.findUnique({
      where: { email: ADMIN_EMAIL },
      select: { id: true },
    });

    expect(account).not.toBeNull();

    authMock.mockResolvedValue(sessionFor(account?.id ?? ""));

    const actor = await resolveSessionUser();

    expect(actor).not.toBeNull();
    expect(actor?.id).toBe(account?.id);
    // L'auteur vient **exclusivement** du jeton : la base ne valide ni le rôle,
    // ni les permissions, ni le nom (`FCT-113`, `FCT-116`).
    expect(actor?.name).toBe("Admin Kwamé");
    expect(actor?.role).toBe("ADMIN");
    expect(actor?.capabilities).toEqual(["management", "stock"]);
  });

  it("renvoie null quand aucune session n'est active", async () => {
    authMock.mockResolvedValue(null);

    expect(await resolveSessionUser()).toBeNull();
  });

  it("renvoie null quand le jeton ne porte aucun identifiant", async () => {
    vi.mocked(auth).mockResolvedValue(sessionFor("") as never);

    expect(await resolveSessionUser()).toBeNull();
  });
});

describe("session périmée — les trois résolveurs de p4-client", () => {
  beforeEach(() => {
    authMock.mockReset();
  });

  it("n'appellent plus auth() directement (invariant structurel)", () => {
    for (const resolver of CLIENT_RESOLVERS) {
      const source = readSource(resolver.path);

      expect(source).toContain(
        'import { resolveSessionUser } from "@/server/users/actor";',
      );
      expect(source).not.toContain('from "@/server/auth/config"');
      expect(source).not.toContain("await auth()");
    }
  });

  it("refusent explicitement une session périmée (invariant comportemental)", async () => {
    authMock.mockResolvedValue(sessionFor(STALE_USER_ID));

    for (const resolver of CLIENT_RESOLVERS) {
      expect(await resolver.resolve()).toBeNull();
    }
  });

  it("renvoient l'acteur quand le compte existe encore", async () => {
    const account = await prisma.user.findUnique({
      where: { email: ADMIN_EMAIL },
      select: { id: true },
    });

    expect(account).not.toBeNull();

    authMock.mockResolvedValue(sessionFor(account?.id ?? ""));

    for (const resolver of CLIENT_RESOLVERS) {
      const actor = await resolver.resolve();

      expect(actor).not.toBeNull();
      expect(actor?.id).toBe(account?.id);
      expect(actor?.name).toBe("Admin Kwamé");
    }
  });
});
