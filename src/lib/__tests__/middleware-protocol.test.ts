import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_REQUEST_BODY_BYTES } from "@/lib/access-protocol";
import type { SessionClaims } from "@/server/auth/session-token";

/**
 * Protocole de refus du middleware — `FCT-105`, `FCT-116`, `SEC-05`,
 * `SEC-01` (sous-lot `P7.5`).
 *
 * ## Ce qui est prouvé
 *
 * Le middleware doit répondre **dans le protocole attendu par l'appelant** :
 *
 * | Requête | Refus | Réponse attendue |
 * | :--- | :--- | :--- |
 * | `GET` (page) | permission insuffisante | réécriture de `/unauthorized` (**403**) |
 * | **`POST`** (Server Action, API) | permission insuffisante | **403 JSON** `{ "error": "forbidden" }` |
 * | **`POST`** (page) | aucune session | **403 JSON** `{ "error": "unauthorized" }` |
 * | `/api/**` | aucune session | **401 JSON** `{ "error": "unauthorized" }` |
 * | `GET` (page) | aucune session | redirection vers `/login` |
 * | **`PUT`/`PATCH`/`DELETE`** | verbe **non implémenté** | **405 JSON** `{ "error": "method-not-allowed" }` + `Allow` |
 * | `POST` | corps au-delà de 1 Mio | **413 JSON** `{ "error": "payload-too-large" }` |
 *
 * Une Server Action attend une **réponse protocolaire** (payload RSC ou JSON) :
 * lui renvoyer une page HTML est un désaccord de protocole. Le test vérifie
 * donc que la réponse refusée **n'est pas** une réécriture de page — l'en-tête
 * `x-middleware-rewrite` est absent, et le corps est du JSON.
 *
 * Le refus de **`405`** (`P7.5`) est un refus de **surface** : il est rendu
 * **avant** toute lecture de session, donc **indépendamment** de la permission
 * — un utilisateur authentifié **et** autorisé reçoit le même refus qu'un
 * visiteur anonyme.
 *
 * Les points d'entrée **Auth.js** (`/api/auth/**`) subissent les **mêmes**
 * refus de surface — ils sont les plus exposés du projet, étant
 * **non authentifiés** — mais leur flux reste **inchangé** : le middleware les
 * laisse passer sans consulter la session ni les permissions.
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
 * @param headers En-têtes additionnels.
 * @returns La requête.
 */
function request(
  path: string,
  method: string,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(`http://localhost${path}`, { method, headers });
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

  it("refuse PUT, PATCH et DELETE en 405 JSON, avant toute permission", async () => {
    /*
     * Sous-lot `P7.5` : les verbes que l'application **n'implémente pas**
     * sont refusés de **surface** — donc **indépendamment** de la session et
     * de la permission. Un utilisateur authentifié **et** autorisé obtient
     * le même refus qu'un visiteur anonyme : `405`, en JSON, avec l'en-tête
     * `Allow` (RFC 9110 §15.5.6).
     */
    readSessionClaimsMock.mockResolvedValue(cashier);

    for (const method of ["PUT", "PATCH", "DELETE"]) {
      const response = await middleware(request("/inventory", method));

      expect(response.status).toBe(405);
      expect(response.headers.get("content-type")).toContain("application/json");
      expect(response.headers.get("allow")).toBe("GET, HEAD, POST");
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
      expect(await response.json()).toEqual({ error: "method-not-allowed" });
    }
  });

  it("refuse un verbe interdit même sans session", async () => {
    /*
     * Le refus de surface ne consulte **jamais** le jeton : il passe avant
     * la lecture de session, donc un visiteur anonyme reçoit le même `405`.
     */
    const response = await middleware(request("/inventory", "DELETE"));

    expect(response.status).toBe(405);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "method-not-allowed" });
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

describe("middleware — surface d'attaque locale (P7.5)", () => {
  it("refuse un verbe interdit sur un point d'entrée Auth.js", async () => {
    /*
     * `/api/auth/**` est le point d'entrée **non authentifié** de
     * l'application. Next.js y refusait déjà les verbes non exportés, mais
     * avec un `405` **sans corps** et **sans** en-tête `Allow` : ni JSON
     * exploitable, ni indication des verbes admis.
     */
    for (const method of ["PUT", "PATCH", "DELETE"]) {
      const response = await middleware(request("/api/auth/session", method));

      expect(response.status).toBe(405);
      expect(response.headers.get("content-type")).toContain("application/json");
      expect(response.headers.get("allow")).toBe("GET, HEAD, POST");
      expect(await response.json()).toEqual({ error: "method-not-allowed" });
    }
  });

  it("borne le corps du point d'entrée Auth.js non authentifié", async () => {
    /*
     * `next@14.2.35` ne pose **aucune** borne de corps sur un route
     * handler : le handler d'Auth.js lit le corps de la requête de
     * connexion **entièrement**. C'est le point d'entrée le plus exposé du
     * projet — il est **non authentifié**.
     */
    const response = await middleware(
      request("/api/auth/callback/credentials", "POST", {
        "content-length": String(MAX_REQUEST_BODY_BYTES + 1),
      }),
    );

    expect(response.status).toBe(413);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "payload-too-large" });
  });

  it("laisse passer les points d'entrée Auth.js habitsuels", async () => {
    /*
     * Les refus de surface ne doivent **rien** changer au flux de connexion :
     * le jeton CSRF et la callback de connexion passent **tels quels**, sans
     * session, sans permission — le handler gère lui-même l'authentification.
     */
    const csrf = await middleware(request("/api/auth/csrf", "GET"));

    expect(csrf.status).toBe(200);
    expect(csrf.headers.get("x-middleware-next")).toBe("1");

    const callback = await middleware(
      request("/api/auth/callback/credentials", "POST", {
        "content-length": "128",
      }),
    );

    expect(callback.status).toBe(200);
    expect(callback.headers.get("x-middleware-next")).toBe("1");
  });

  it("refuse un corps trop volumineux sur une écriture de l'application", async () => {
    const response = await middleware(
      request("/pos", "POST", {
        "content-length": String(MAX_REQUEST_BODY_BYTES + 1),
      }),
    );

    expect(response.status).toBe(413);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "payload-too-large" });
  });

  it("laisse passer un corps sous la borne de réception", async () => {
    readSessionClaimsMock.mockResolvedValue(cashier);

    const response = await middleware(
      request("/pos", "POST", {
        "content-length": String(MAX_REQUEST_BODY_BYTES),
      }),
    );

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
