import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { readActionId } from "@/lib/__tests__/action-id-reader";
import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P7.5` — **surface d'attaque
 * locale bornée** — `SEC-01`, `NFR-01`.
 *
 * ## Ce que la preuve démontre
 *
 * Le POS tourne sur le **réseau local** de la boutique : un appareil
 * **malveillant** de ce réseau peut interroger le serveur **directement**,
 * sans navigateur, sans interface, sans session. La preuve interroge
 * l'**application réellement servie** (build de production, `npm run start`)
 * et couvre :
 *
 * - (a) les **verbes que l'application n'implémente pas** (`PUT`, `PATCH`,
 *   `DELETE`) sont **refusés** en `405`, en **JSON**, avec l'en-tête `Allow` —
 *   et **sans aucun effet de bord** (ni écriture, ni mouvement, ni trace
 *   d'audit) ;
 * - (b) le refus est **indépendant de la session** : un visiteur anonyme
 *   reçoit le même `405` sur une route `/api/**` ;
 * - (c) un `POST` de Server Action dont le corps **dépasse** la borne de
 *   traitement (256 Kio) est **rejeté** — statut différent de `200` et
 *   **aucune** écriture : la borne est **effective**, pas déclarative ;
 * - (d) un `POST` dont le corps **dépasse** la borne de réception (1 Mio)
 *   est refusé **en JSON** (`413`), **avant** le chargement du corps ;
 * - (e) un `POST` **légitime** — une vraie vente, dans la limite — aboutit
 *   toujours : le POS n'est **pas** cassé par la borne (`D2`) ;
 * - (f) un `POST` dont l'en-tête `Origin` est **étranger** est **refusé**
 *   par le contrôle CSRF de Next.js — la protection mesurée contre un
 *   appareil du réseau qui tenterait d'invoquer une action ;
 * - (g) la navigation est **intacte** : `GET /pos` répond `200` et rend
 *   l'écran ;
 * - (h) le **pire cas légitime mesuré** — un panier de 120 lignes, chaque
 *   ligne portant la note la plus longue que l'interface autorise — **passe**
 *   et **s'encaisse** : la borne est **adaptée au POS**, pas punitive (`D2`) ;
 * - (i) les points d'entrée **Auth.js** (`/api/auth/**`) subissent le même
 *   refus de verbe — en `405`, **JSON**, avec l'en-tête `Allow` — et leur
 *   flux de connexion reste **intact** ;
 * - (j) le point d'entrée Auth.js **non authentifié** est lui aussi **borné** :
 *   un `POST` de connexion au-delà de 1 Mio est refusé en `413` **JSON**,
 *   alors que `next@16.4.6` ne borne **aucun** corps de route handler.
 *
 * ## Les deux bornes, et pourquoi elles sont deux
 *
 * | Borne | Porteur | Ce qu'elle arrête |
 * | :--- | :--- | :--- |
 * | **256 Kio** | `experimental.serverActions.bodySizeLimit` (`next.config.mjs`) | le **traitement** : le corps qu'une Server Action accepte de traiter |
 * | **1 Mio** | middleware (`src/middleware.ts`, sur `Content-Length`) | la **réception** : le corps que le serveur accepte de charger en mémoire |
 *
 * La borne du framework est vérifiée par `next@16.4.6` **pendant** la
 * lecture du corps — en **octets**, le flux étant interrompu au-delà de la
 * limite (`action-handler.js:647-656`) ; la borne du middleware est vérifiée
 * **avant** toute lecture. Les deux sont donc nécessaires : la seconde
 * protège la mémoire, la première protège le traitement. Un corps entre les
 * deux bornes est refusé par le framework, un corps au-delà est refusé
 * **ici**.
 *
 * ### Le statut observé pour un corps au-delà de la borne de traitement
 *
 * Le framework lève une `ApiError(413)`, mais `next@16.4.6` **ne propage
 * pas** ce statut sur le chemin d'une Server Action appelée en `POST` :
 * l'erreur remonte au rendu, qui répond **`500`**
 * (`node_modules/next/dist/server/app-render/app-render.js:2524`).
 * Le refus est donc **effectif** — l'action **n'est pas exécutée**, aucune
 * écriture n'a lieu — mais son statut HTTP est `500`, et non `413`. La
 * preuve le **mesure** : le cas (c) attend `500`, et le cas (e) — un `POST`
 * dans la limite — attend `200`.
 *
 * ## Les **dents** de la preuve
 *
 * Une preuve qui ne peut pas échouer ne prouve rien. Les deux corrections du
 * sous-lot ont donc été **neutralisées une par une**, par mutation
 * contrôlée, et la preuve a été **rejouée** à chaque fois :
 *
 * | Correction neutralisée | Ce qui se passe alors | Cas qui échoue |
 * | :--- | :--- | :--- |
 * | borne de corps **retirée** (`bodySizeLimit` portée à `10mb`) | le corps surdimensionné est **accepté** et l'action **s'exécute** | **(c)** — statut `200` au lieu de `500` |
 * | restriction de méthode **neutralisée** (`isDisallowedMethod` inerte) | `PUT /pos` rend l'écran (`200`), `PUT /api/pos` répond `401`, `PUT /api/auth/session` répond `405` **sans corps** ni en-tête `Allow` | **(a)**, **(b)** et **(i)** |
 *
 * Les mutations sont **temporaires** et ont été **retirées** : le dépôt ne
 * porte plus aucune trace (constat par `git status` et `git diff`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P75_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P75_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p75-local-surface.test.ts
 *
 * ## Restauration
 *
 * La preuve restaure **exactement** l'état du seed : ventes, mouvements,
 * traces d'audit, produit, lot, shift et caisse de la preuve sont supprimés —
 * `npm run db:verify` doit rester à **137/137** après elle.
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P75_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P75_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Préfixe des noms de fixture. */
const MARKER = "Preuve HTTP P7.5";

/** Prix de vente du produit de la preuve, en centimes (100 FCFA). */
const PRICE_CENTS = 10_000;

/** Coût unitaire du produit de la preuve, en centimes (60 FCFA). */
const COST_CENTS = 6_000;

/** Quantité en stock du produit de la preuve. */
const STOCK = 6_000;

/**
 * Taille de la note géante du panier **surdimensionné** — elle porte le
 * corps au-delà de la borne de traitement (256 Kio).
 */
const OVERSIZED_NOTE_LENGTH = 300_000;

/**
 * Longueur maximale d'une note de ligne — `TICKET_MAX_NOTE_LENGTH`
 * (`src/lib/pos-ticket.ts`), la borne du champ dans l'interface.
 */
const MAX_NOTE_LENGTH = 240;

/**
 * Nombre de lignes du **pire cas légitime** mesuré : un panier de 120
 * lignes, chaque ligne portant la note la plus longue que l'interface
 * autorise.
 */
const WORST_CASE_LINE_COUNT = 120;

/**
 * Taille du corps de ce pire cas légitime, **mesurée** (voir
 * `next.config.mjs`) — forme réelle de la charge utile client.
 */
const WORST_CASE_BODY_BYTES = 43_814;

/** Borne de traitement des Server Actions, en octets (`next.config.mjs`). */
const PROCESSING_BOUND_BYTES = 262_144;

/** Borne de réception du middleware, en octets (`src/middleware.ts`). */
const RECEPTION_BOUND_BYTES = 1_048_576;

/** Bundle serveur de l'écran `/pos`. */
const POS_BUNDLE = ".next/server/app/(pos)/pos/page.js";

/** Identifiant de la caisse de fixture. */
let registerId = "";

/** Identifiant du shift de fixture. */
let shiftId = "";

/** Identifiant du produit vendu par la preuve. */
let productId = "";

/**
 * Client HTTP avec bocal à cookies.
 */
class Session {
  /** Bocal de cookies. */
  private readonly cookies = new Map<string, string>();

  /**
   * Enregistre les cookies d'une réponse.
   *
   * @param response Réponse reçue.
   */
  private store(response: Response): void {
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0] ?? "";
      const index = pair.indexOf("=");

      if (index > 0) {
        this.cookies.set(
          pair.slice(0, index).trim(),
          pair.slice(index + 1).trim(),
        );
      }
    }
  }

  /**
   * Construit l'en-tête `Cookie`.
   *
   * @returns L'en-tête.
   */
  private header(): string {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  /**
   * Effectue une requête HTTP avec le bocal à cookies.
   *
   * @param url URL demandée.
   * @param options Options de la requête.
   * @returns La réponse.
   */
  async fetch(url: string, options: RequestInit = {}): Promise<Response> {
    const headers = new Headers(options.headers);
    headers.set("cookie", this.header());

    const response = await fetch(url, {
      ...options,
      redirect: "manual",
      headers,
    });

    this.store(response);

    return response;
  }
}

/**
 * Se connecte avec un code PIN.
 *
 * @param pin Code PIN de l'utilisateur du seed.
 * @returns La session authentifiée.
 */
async function login(pin: string): Promise<Session> {
  const session = new Session();

  const csrfResponse = await session.fetch(`${BASE_URL}/api/auth/csrf`);
  const payload = (await csrfResponse.json()) as { csrfToken?: string };

  if (typeof payload.csrfToken !== "string") {
    throw new Error("jeton CSRF absent");
  }

  const body = new URLSearchParams({
    csrfToken: payload.csrfToken,
    flow: "pin",
    pin,
    callbackUrl: `${BASE_URL}/pos`,
    json: "true",
  });

  await session.fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  return session;
}

/**
 * Construit une ligne de panier.
 *
 * @param quantityMilli Quantité, en milli-unités entières.
 * @param note Note libre de la ligne.
 * @returns La ligne.
 */
function saleLine(
  quantityMilli: number,
  note = "",
): {
  readonly productId: string;
  readonly quantityMilli: number;
  readonly discountCents: number;
  readonly note: string;
  readonly detailPriceAuthorization: null;
} {
  return {
    productId,
    quantityMilli,
    discountCents: 0,
    note,
    detailPriceAuthorization: null,
  };
}

/**
 * Construit les arguments d'une vente.
 *
 * @param lineCount Nombre de lignes du panier.
 * @param note Note libre portée par chaque ligne.
 * @returns Les arguments, prêts à être sérialisés en JSON.
 */
function saleArguments(
  lineCount: number,
  note = "",
): {
  readonly shiftId: string;
  readonly sourceTicketId: null;
  readonly customerId: null;
  readonly lines: readonly ReturnType<typeof saleLine>[];
  readonly ticketDiscountCents: number;
  readonly entries: readonly {
    readonly method: "CASH";
    readonly amountCents: number;
    readonly reference: null;
  }[];
  readonly credit: null;
  readonly managerAuthorizations: readonly never[];
  readonly loyaltyPointsToRedeem: null;
} {
  /*
   * La charge utile est celle que le **client** envoie réellement
   * (`buildSaleRequest`, `src/components/pos/pos-payment-provider.tsx`) :
   * chaque ligne de paiement y porte sa `reference`, et la vente y porte son
   * `loyaltyPointsToRedeem`. Les mesures de `next.config.mjs` portent donc
   * sur **exactement** cette forme.
   */
  return {
    shiftId,
    sourceTicketId: null,
    customerId: null,
    lines: Array.from({ length: lineCount }, () => saleLine(1_000, note)),
    ticketDiscountCents: 0,
    entries: [
      { method: "CASH", amountCents: PRICE_CENTS * lineCount, reference: null },
    ],
    credit: null,
    managerAuthorizations: [],
    loyaltyPointsToRedeem: null,
  };
}

/**
 * Instantané des **effets de bord** observables — écritures, mouvements et
 * traces d'audit de la preuve.
 */
interface Effects {
  /** Ventes du shift de la preuve. */
  readonly sales: number;
  /** Mouvements de stock du produit de la preuve. */
  readonly stockMovements: number;
  /** Mouvements de caisse du shift de la preuve. */
  readonly cashMovements: number;
  /** Lignes de paiement des ventes du shift de la preuve. */
  readonly payments: number;
  /** Traces d'audit portant le shift de la preuve. */
  readonly auditEntries: number;
}

/**
 * Relit l'état de la base pour mesurer les effets de bord.
 *
 * @returns L'instantané.
 */
async function snapshot(): Promise<Effects> {
  const [
    sales,
    stockMovements,
    cashMovements,
    payments,
    auditEntries,
  ] = await Promise.all([
    prisma.sale.count({ where: { shiftId } }),
    prisma.stockMovement.count({ where: { productId } }),
    prisma.shiftCashMovement.count({ where: { shiftId } }),
    prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
    prisma.auditLog.count({ where: { details: { contains: shiftId } } }),
  ]);

  return { sales, stockMovements, cashMovements, payments, auditEntries };
}

/**
 * Appelle la Server Action de vente.
 *
 * @param session Session authentifiée.
 * @param body Corps de la requête (JSON des arguments).
 * @param origin Origine annoncée, si elle doit être imparted.
 * @returns Le statut et le corps brut de la réponse.
 */
async function callSale(
  session: Session,
  body: string,
  origin?: string,
): Promise<{ status: number; body: string }> {
  const headers: Record<string, string> = {
    "Next-Action": readActionId("validatePosSaleAction", POS_BUNDLE),
    "content-type": "text/plain;charset=UTF-8",
  };

  if (origin !== undefined) {
    headers["origin"] = origin;
  }

  const response = await session.fetch(`${BASE_URL}/pos`, {
    method: "POST",
    headers,
    body,
  });

  return { status: response.status, body: await response.text() };
}

describe.skipIf(!enabled)(
  "surface d'attaque locale bornée — preuve HTTP (P7.5)",
  () => {
    beforeAll(async () => {
      const cashier = await prisma.user.findFirst({
        where: { role: "CASHIER" },
        select: { id: true },
      });

      if (cashier === null) {
        throw new Error("CASHIER du seed introuvable");
      }

      const category = await prisma.category.findFirst({
        select: { id: true },
      });

      if (category === null) {
        throw new Error("catégorie du seed introuvable");
      }

      const register = await prisma.register.create({
        data: { name: `${MARKER} — caisse`, isOpen: true },
        select: { id: true },
      });

      registerId = register.id;

      const shift = await prisma.shift.create({
        data: {
          registerId,
          cashierId: cashier.id,
          startingCash: new Prisma.Decimal("0.00"),
        },
        select: { id: true },
      });

      shiftId = shift.id;

      const product = await prisma.product.create({
        data: {
          name: `${MARKER} — article`,
          barcode: "6999900075001",
          categoryId: category.id,
          unit: "pièce",
          costPrice: new Prisma.Decimal(COST_CENTS).div(100),
          sellPrice: new Prisma.Decimal(PRICE_CENTS).div(100),
          currentStock: STOCK,
          batches: {
            create: {
              batchNumber: "LOT-P75-HTTP",
              quantity: STOCK,
              expirationDate: new Date(Date.now() + 180 * 86_400_000),
            },
          },
        },
        select: { id: true },
      });

      productId = product.id;
    });

    afterAll(async () => {
      /*
       * L'état du seed est **restitué exactement** : les traces de la preuve
       * portent le shift, les ventes lui aussi ; le produit, son lot, le
       * shift et la caisse sont ensuite supprimés.
       */
      await prisma.auditLog.deleteMany({
        where: { details: { contains: shiftId } },
      });
      await prisma.stockMovement.deleteMany({ where: { productId } });
      await prisma.productBatch.deleteMany({ where: { productId } });
      await prisma.sale.deleteMany({ where: { shiftId } });
      await prisma.shiftCashMovement.deleteMany({ where: { shiftId } });
      await prisma.shift.deleteMany({ where: { id: shiftId } });
      await prisma.register.deleteMany({ where: { id: registerId } });
      await prisma.product.deleteMany({ where: { id: productId } });
      await prisma.$disconnect();
    });

    it("(a) refuse PUT, PATCH et DELETE en 405 JSON, sans effet de bord", async () => {
      const cashier = await login(CASHIER_PIN);
      const before = await snapshot();

      for (const method of ["PUT", "PATCH", "DELETE"]) {
        const response = await cashier.fetch(`${BASE_URL}/pos`, { method });

        // Le statut est **`405`** — pas un `404` trompeur, pas une page.
        expect(response.status).toBe(405);

        // Le corps est du **JSON** — jamais une page HTML.
        expect(response.headers.get("content-type")).toContain("application/json");
        expect(await response.json()).toEqual({ error: "method-not-allowed" });

        // L'en-tête `Allow` est **obligatoire** dans une réponse `405`
        // (RFC 9110 §15.5.6) : il dit ce que l'appelant peut tenter.
        expect(response.headers.get("allow")).toBe("GET, HEAD, POST");
      }

      // **Aucun** effet de bord : ni vente, ni mouvement, ni trace d'audit.
      expect(await snapshot()).toEqual(before);
    });

    it("(b) refuse un verbe interdit même sans session", async () => {
      const anonymous = new Session();
      const before = await snapshot();

      // Une route `/api/**` : le refus ne dépend **ni** de la session, **ni**
      // de la permission, **ni** de la route.
      const response = await anonymous.fetch(`${BASE_URL}/api/pos`, {
        method: "PUT",
      });

      expect(response.status).toBe(405);
      expect(response.headers.get("content-type")).toContain("application/json");
      expect(await response.json()).toEqual({ error: "method-not-allowed" });

      expect(await snapshot()).toEqual(before);
    });

    it("(c) rejette un corps au-delà de la borne de traitement", async () => {
      const cashier = await login(CASHIER_PIN);
      const before = await snapshot();

      /*
       * Le corps est **valide** : une vente d'une ligne dont la note est
       * démesurée. Si la borne était retirée, la vente serait **encaissée**
       * (la preuve le voit donc échouer, et non passer).
       */
      const body = JSON.stringify([
        saleArguments(1, "x".repeat(OVERSIZED_NOTE_LENGTH)),
      ]);

      // Le corps dépasse bien la borne de traitement (256 Kio).
      expect(Buffer.byteLength(body, "utf8")).toBeGreaterThan(
        PROCESSING_BOUND_BYTES,
      );

      const action = await callSale(cashier, body);

      expect(action.status).not.toBe(200);

      /*
       * Le statut **mesuré** : `next@16.4.6` lève une `ApiError(413)` mais
       * **ne propage pas** ce statut sur le chemin d'une Server Action
       * appelée en `POST` — l'erreur remonte au rendu, qui répond `500`.
       * Ce que la preuve atteste est le refus **effectif** : l'action
       * n'est pas exécutée, donc rien n'est écrit.
       */
      expect(action.status).toBe(500);
      expect(action.body).not.toContain('"ok":true');

      // **Aucune** écriture : ni vente, ni mouvement, ni trace d'audit.
      expect(await snapshot()).toEqual(before);
    });

    it("(d) rejette en JSON un corps au-delà de la borne de réception", async () => {
      const cashier = await login(CASHIER_PIN);
      const before = await snapshot();

      // Au-delà de 1 Mio : le middleware refuse **avant** le chargement.
      const body = JSON.stringify([
        saleArguments(1, "x".repeat(OVERSIZED_NOTE_LENGTH)),
      ]).padEnd(1_200_000, " ");

      const action = await callSale(cashier, body);

      expect(action.status).toBe(413);
      expect(action.body).toContain("payload-too-large");

      expect(await snapshot()).toEqual(before);
    });

    it("(e) encaisse toujours un POST légitime dans la limite", async () => {
      const cashier = await login(CASHIER_PIN);
      const before = await snapshot();

      const body = JSON.stringify([saleArguments(1)]);

      // Le corps d'une vente réelle est **très** en deçà de la borne.
      expect(Buffer.byteLength(body, "utf8")).toBeLessThan(
        PROCESSING_BOUND_BYTES,
      );

      const action = await callSale(cashier, body);

      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":true');

      // La vente est **écrite** : le POS n'est pas cassé par la borne.
      const after = await snapshot();

      expect(after.sales).toBe(before.sales + 1);
      expect(after.stockMovements).toBe(before.stockMovements + 1);
      expect(after.payments).toBe(before.payments + 1);
      expect(after.auditEntries).toBe(before.auditEntries + 1);

      /*
       * Une **vente** n'écrit **aucun** mouvement de caisse : l'argent
       * encaissé est porté par les lignes de paiement de la vente, et les
       * mouvements de caisse du shift sont réservé aux **remboursements**,
       * **pay-ins** et **pay-outs** (`RG-022`).
       */
      expect(after.cashMovements).toBe(before.cashMovements);
    });

    it("(f) refuse un POST dont l'origine est étrangère", async () => {
      const cashier = await login(CASHIER_PIN);
      const before = await snapshot();

      const body = JSON.stringify([saleArguments(1)]);

      // L'en-tête `Origin` ne correspond pas à l'hôte : c'est le contrôle
      // CSRF de Next.js qui refuse, **avant** l'exécution de l'action.
      const action = await callSale(
        cashier,
        body,
        "http://appareil-inconnu.local",
      );

      expect(action.status).not.toBe(200);

      // **Aucune** écriture : l'action n'a pas été exécutée.
      expect(await snapshot()).toEqual(before);
    });

    it("(g) garde la navigation intacte : GET /pos rend l'écran", async () => {
      const cashier = await login(CASHIER_PIN);

      const response = await cashier.fetch(`${BASE_URL}/pos`);

      expect(response.status).toBe(200);

      const html = await response.text();

      // L'écran de caisse est bien rendu (la grille de produits).
      expect(html).toContain("/pos");
      expect(html.length).toBeGreaterThan(1_000);
    });

    it("(h) encaisse le pire cas légitime mesuré (120 lignes annotées)", async () => {
      /*
       * `D2` — la borne est **adaptée au POS**, pas punitive : le **pire
       * cas légitime** doit passer. Le pire cas mesuré est un panier de 120
       * lignes, chaque ligne portant la note la plus longue que l'interface
       * autorise (240 caractères).
       */
      const cashier = await login(CASHIER_PIN);
      const before = await snapshot();

      const body = JSON.stringify([
        saleArguments(WORST_CASE_LINE_COUNT, "x".repeat(MAX_NOTE_LENGTH)),
      ]);

      const bytes = Buffer.byteLength(body, "utf8");

      // Le corps mesuré est celui annoncé dans `next.config.mjs`.
      expect(bytes).toBe(WORST_CASE_BODY_BYTES);

      // Il reste **très** en deçà de la borne de traitement : la marge est
      // large, la vente n'est pas menacée.
      expect(bytes).toBeLessThan(PROCESSING_BOUND_BYTES);

      const action = await callSale(cashier, body);

      // La vente **aboutit** : le POS n'est pas cassé par la borne.
      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":true');

      const after = await snapshot();

      expect(after.sales).toBe(before.sales + 1);
      expect(after.stockMovements).toBeGreaterThan(before.stockMovements);
    });

    it("(i) refuse les verbes interdits sur le point d'entrée Auth.js", async () => {
      /*
       * `/api/auth/**` est le point d'entrée **non authentifié** de
       * l'application : c'est là que le risque du sous-lot est le plus net.
       *
       * Ce cas ne peut être prouvé qu'en **HTTP** : il démontre que le
       * middleware **s'exécute** sur ces routes. Next.js y refusait déjà les
       * verbes non exportés, mais avec un `405` **sans corps** et **sans**
       * en-tête `Allow` — donc ni JSON exploitable, ni indication des verbes
       * admis.
       */
      const anonymous = new Session();

      for (const method of ["PUT", "PATCH", "DELETE"]) {
        const response = await anonymous.fetch(`${BASE_URL}/api/auth/session`, {
          method,
        });

        expect(response.status).toBe(405);
        expect(response.headers.get("content-type")).toContain("application/json");
        expect(response.headers.get("allow")).toBe("GET, HEAD, POST");
        expect(await response.json()).toEqual({ error: "method-not-allowed" });
      }

      // Le flux de connexion reste **intact** : le jeton CSRF est servi.
      const csrf = await anonymous.fetch(`${BASE_URL}/api/auth/csrf`);

      expect(csrf.status).toBe(200);
    });

    it("(j) borne le corps du point d'entrée Auth.js non authentifié", async () => {
      /*
       * `next@16.4.6` ne pose **aucune** borne de corps sur un route
       * handler : le handler d'Auth.js (`@auth/core`, `getBody`) lit le
       * corps de la requête de connexion **entièrement** et **sans limite**.
       * Un `POST` volumineux sur ce point d'entrée était donc le vecteur
       * exact du sous-lot — il est **non authentifié**, donc atteignable
       * par n'importe quel appareil du réseau local.
       */
      const anonymous = new Session();

      const body = `pin=2222&csrfToken=${"a".repeat(1_200_000)}`;

      expect(Buffer.byteLength(body, "utf8")).toBeGreaterThan(
        RECEPTION_BOUND_BYTES,
      );

      const response = await anonymous.fetch(
        `${BASE_URL}/api/auth/callback/credentials`,
        {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body,
        },
      );

      expect(response.status).toBe(413);
      expect(response.headers.get("content-type")).toContain("application/json");
      expect(await response.json()).toEqual({ error: "payload-too-large" });

      // Le refus n'a **pas** cassé la connexion : elle fonctionne toujours.
      const csrf = await anonymous.fetch(`${BASE_URL}/api/auth/csrf`);

      expect(csrf.status).toBe(200);
    });
  },
);
