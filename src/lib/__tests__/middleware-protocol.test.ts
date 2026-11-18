import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionClaims } from "@/server/auth/session-token";

/**
 * Protocole de refus du middleware — `FCT-105`, `FCT-116`, `SEC-05`.
 *
 * ## Ce qui est prouvé
 *
 * Le middleware doit répondre **dans le protocole attendu par l'appelant** :
 *
 * | Requête | Refus | Réponse attendue |
 * | :--- | :--- | :--- |
 * | `GET` (page) | permission insuffisante | réécriture de `/unauthorized` (**403**) |
 * | **non-`GET`** (Server Action, API) | permission insuffisante | **403 JSON** `{ "error": "forbidden" }` |
 * | **non-`GET`** (page) | aucune session | **403 JSON** `{ "error": "unauthorized" }` |
 * | `/api/**` | aucune session | **401 JSON** `{ "error": "unauthorized" }` |
 * | `GET` (page) | aucune session | redirection vers `/login` |
 *
 * Une Server Action attend une **réponse protocolaire** (payload RSC ou JSON) :
 * lui renvoyer une page HTML est un désaccord de protocole. Le test vérifie
 * donc que la réponse refusée **n'est pas** une réécriture de page — l'en-tête
 * `x-middleware-rewrite` est absent, et le corps est du JSON.
 *
 * ## Session simulée
 *
 * Le middleware lit la session dans le **jeton** (Edge Runtime, sans base) :
 * le test remplace cette lecture par un stub, ce qui permet d'éprouver chaque
 * décision sans cookie réel ni connexion à PostgreSQL.
 */

/** Lecture de session simulée — seule source de décision du middleware. */
const { readSessionClaimsMock } = vi.hoisted(() => ({
  readSessionClaimsMock: vi.fn<() => Promise<SessionClaims | null>>(),
}));

vi.mock("@/server/auth/session-token", () => ({
  readSessionClaims: readSessionClaimsMock,
}));

const { middleware } = await import("@/middleware");

/** Session `CASHIER` : permissions `checkout` et `debts`, **sans** `stock`. */
const cashier: SessionClaims = {
  id: "utilisateur-caissier",
  name: "Caissier de recette",
  role: "CASHIER",
  language: "fr",
  capabilities: ["checkout", "debts"],
};

/** Session `MANAGER` : permission `stock` — la route `/inventory` est ouverte. */
const manager: SessionClaims = {
  id: "utilisateur-manager",
  name: "Manager de recette",
  role: "MANAGER",
  language: "fr",
  capabilities: ["stock", "checkout", "debts"],
};

/**
 * Construit une requête Next.js.
 *
 * @param path Chemin de la route.
 * @param method Méthode HTTP.
 * @returns La requête.
 */
function request(path: string, method: string): NextRequest {
  return new NextRequest(`http://localhost${path}`, { method });
}

beforeEach(() => {
  readSessionClaimsMock.mockReset();
  readSessionClaimsMock.mockResolvedValue(null);
});

describe("middleware — refus d'une requête non-GET (JSON direct)", () => {
  it("répond 403 en JSON quand la session ne porte pas la permission", async () => {
    readSessionClaimsMock.mockResolvedValue(cashier);

    const response = await middleware(request("/inventory", "POST"));

    expect(response.status).toBe(403);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(await response.json()).toEqual({ error: "forbidden" });

    // La réponse n'est **pas** un payload RSC : le client React ne trouve
    // donc aucune réponse de vol et résout l'appel avec `undefined` — d'où la
    // normalisation du résultat applicatif (`src/lib/action-result.ts`).
    expect(response.headers.get("content-type")).not.toBe("text/x-component");
  });

  it("répond 403 en JSON quand aucune session n'est présente", async () => {
    const response = await middleware(request("/inventory", "POST"));

    expect(response.status).toBe(403);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });

  it("applique le même refus JSON à PUT, PATCH et DELETE", async () => {
    readSessionClaimsMock.mockResolvedValue(cashier);

    for (const method of ["PUT", "PATCH", "DELETE"]) {
      const response = await middleware(request("/inventory", method));

      expect(response.status).toBe(403);
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
      expect(await response.json()).toEqual({ error: "forbidden" });
    }
  });

  it("préserve le 401 JSON des routes /api/** sans session", async () => {
    const response = await middleware(request("/api/inventory", "POST"));

    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });

  it("laisse passer une requête non-GET autorisée", async () => {
    readSessionClaimsMock.mockResolvedValue(manager);

    const response = await middleware(request("/inventory", "POST"));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("middleware — refus d'une requête GET (page inchangée)", () => {
  it("sert la page /unauthorized avec le statut 403", async () => {
    readSessionClaimsMock.mockResolvedValue(cashier);

    const response = await middleware(request("/inventory", "GET"));

    expect(response.status).toBe(403);
    expect(response.headers.get("x-middleware-rewrite")).toContain(
      "/unauthorized",
    );
  });

  it("redirige vers /login quand aucune session n'est présente", async () => {
    const response = await middleware(request("/inventory", "GET"));

    expect([302, 307]).toContain(response.status);
    expect(response.headers.get("location")).toContain("/login");
  });

  it("laisse passer une requête GET autorisée", async () => {
    readSessionClaimsMock.mockResolvedValue(manager);

    const response = await middleware(request("/inventory", "GET"));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
