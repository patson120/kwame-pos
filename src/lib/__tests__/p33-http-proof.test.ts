import "dotenv/config";

import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma, TicketStatus } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.3` — `FCT-307`, `FCT-309`,
 * `RG-008`, `RG-013`, `RG-020`, `AD-18`, `AD-19`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) l'écran `/pos` sert les deux boutons imposés par `FCT-307` :
 *   « Suspendre » et « Tickets (N) » ;
 * - (b) la Server Action de suspension crée bien une vente **`OPEN`**, **sans
 *   mode de paiement**, dont les lignes portent le **prix de gros** appliqué
 *   (`RG-008`) et le **coût figé** (`RG-026`) ;
 * - (c) le numéro du ticket est **conforme** (`SUSP-YYYYMMDD-XXXX`,
 *   `CDC v2.11`) et `soldAt` reste **nul** ;
 * - (d) le ticket est **listé** par la liste « Tickets (N) » ;
 * - (e) la **reprise** restitue un état **identique** à la suspension
 *   (`RG-013`, `AD-21`) ;
 * - (f) la suspension **refuse** un ticket sans nom (`FCT-307`) ;
 * - (g) **aucune** vente `PAID` n'est créée : un ticket suspendu n'est pas
 *   encaissé (`CDC v2.9`) ;
 * - (h) **C1** : un ticket suspendu porte `SUSP-…`, `soldAt` est **nul**, et
 *   **aucun** numéro de reçu `REC-` n'est consommé ;
 * - (i) **C2** : l'aperçu de fusion, **calculé par le serveur**, correspond
 *   **exactement** à la fusion réellement exécutée ;
 * - (j) **C3** : la liste « Tickets (N) » expose le **caissier d'origine**, et
 *   la trace de reprise nomme **qui reprend** ;
 * - (k) **C4** : la suspension renvoie les **lignes appliquées** et les
 *   totaux réellement enregistrés ;
 * - (l) **D3** : le droit de suppression suit le **shift**, pas la personne —
 *   un ticket du shift courant est supprimable par tout caissier de la
 *   caisse ;
 * - (m) **D3** : un ticket d'un shift **clôturé** exige un responsable ;
 * - (n) **D1** : la **prévisualisation** annonce, en lecture seule, le tarif
 *   qui sera enregistré — et **exactement** celui que la suspension
 *   enregistrera ;
 * - (o) **D2** : la fusion est **refusée** lorsque le total fusionné
 *   dépasserait la somme des deux tickets, **sans aucune écriture**.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P33_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P33_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p33-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P33_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P33_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Code PIN du MANAGER du seed (porteur de `management`). */
const MANAGER_PIN = "1111";

/** Code-barres du lait Nido du seed (prix de gros dès 10 boîtes). */
const LAIT_BARCODE = "6134001234503";

/** Code-barres du fromage râpé du seed (aucun prix de gros). */
const FROMAGE_BARCODE = "6134001234514";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.3";

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

/** Identifiant du shift **clôturé** créé par la preuve D3. */
let closedShiftId = "";

/** Identifiant de la caisse **clôturée** créée par la preuve D3. */
let closedRegisterId = "";

/**
 * Jour **fictif** porté par le numéro du ticket de la preuve D3.
 *
 * La preuve D3 porte sur un ticket d'un shift **clôturé** : son numéro ne
 *participe à aucune séquence de tickets du jour. Il reste donc conforme au
 * format `SUSP-YYYYMMDD-XXXX` (`CDC v2.11`), mais il est ancré sur une date
 * que **aucun** ticket réel ne porte : il ne peut donc pas entrer en conflit
 * d'unicité avec les tickets créés par la preuve elle-même.
 */
const PROOF_TICKET_DAY = "19990101";

/**
 * Construit un **numéro de ticket unique** pour la preuve D3.
 *
 * ## La preuve doit être **rejouable**
 *
 * Un numéro figé rendrait la preuve **non rejouable** : un second passage,
 * sans `db:reset` intermédiaire, buterait sur le conflit d'unicité de
 * `Sale.invoiceNo`. Le rang du jour est donc tiré **au hasard** à chaque
 * exécution, et l'unicité est **vérifiée en base** avant l'écriture : la
 * preuve passe donc autant de fois que nécessaire.
 *
 * @returns Un numéro `SUSP-YYYYMMDD-XXXX` inexistant en base.
 */
async function buildUniqueProofInvoiceNo(): Promise<string> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const sequence = String(randomInt(0, 10_000)).padStart(4, "0");
    const invoiceNo = `SUSP-${PROOF_TICKET_DAY}-${sequence}`;

    const existing = await prisma.sale.findUnique({
      where: { invoiceNo },
      select: { id: true },
    });

    if (existing === null) {
      return invoiceNo;
    }
  }

  throw new Error("numéro de ticket de preuve introuvable");
}

/**
 * Lit l'identifiant du lait Nido du seed.
 *
 * @returns L'identifiant du produit.
 */
async function laitId(): Promise<string> {
  const lait = await prisma.product.findUnique({
    where: { barcode: LAIT_BARCODE },
    select: { id: true },
  });

  if (lait === null) {
    throw new Error("lait Nido introuvable");
  }

  return lait.id;
}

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
 * Lit l'identifiant d'une Server Action dans le **build** de production.
 *
 * @param actionName Nom exporté de l'action.
 * @returns L'identifiant de l'action.
 */
function readActionId(actionName: string): string {
  const bundle = readFileSync(
    resolve(process.cwd(), ".next/server/app/(pos)/pos/page.js"),
    "utf8",
  );

  /*
   * Le bundle associe chaque identifiant à son action dans un **objet
   * unique** : les entrées sont séparées par des virgules, et l'identifiant
   * n'est cité que lorsqu'il commence par un chiffre (sinon c'est un
   * identifiant JavaScript valide).
   *
   * L'identifiant recherché est donc celui qui **précède** l'action : on
   * part de la position de l'action et on remonte au dernier identifiant
   * rencontré. Une expression régulière tenant compte des virgules se
   *Leave matcher la mauvaise entrée.
   */
  const marker = `.then(e=>e.${actionName})`;
  const index = bundle.indexOf(marker);

  if (index < 0) {
    throw new Error(`action ${actionName} introuvable dans le build`);
  }

  const idPattern = /(?:"([a-f0-9]{40})"|([a-f0-9]{40})):/g;
  let actionId: string | null = null;
  let match: RegExpExecArray | null = idPattern.exec(bundle.slice(0, index));

  while (match !== null) {
    actionId = match[1] ?? match[2] ?? null;
    match = idPattern.exec(bundle.slice(0, index));
  }

  if (actionId === null) {
    throw new Error(`identifiant de l'action ${actionName} introuvable`);
  }

  return actionId;
}

/**
 * Appelle une Server Action du terminal et renvoie son payload brut.
 *
 * Les arguments sont encodés comme le fait le client React : le corps de la
 * requête est le **JSON** des arguments (`[argument…]`), et la référence de
 * l'action voyage dans l'en-tête `Next-Action`.
 *
 * @param session Session authentifiée.
 * @param actionName Nom exporté de l'action.
 * @param args Arguments transmis à l'action.
 * @returns Le corps brut de la réponse.
 */
async function callAction(
  session: Session,
  actionName: string,
  ...args: readonly unknown[]
): Promise<string> {
  const actionId = readActionId(actionName);

  const response = await session.fetch(`${BASE_URL}/pos`, {
    method: "POST",
    headers: {
      "Next-Action": actionId,
      "content-type": "text/plain;charset=UTF-8",
    },
    body: JSON.stringify(args),
  });

  return response.text();
}

/**
 * Extrait le **résultat JSON** d'une réponse de Server Action.
 *
 * La réponse est un flux « flight » : chaque ligne porte un numéro de ligne
 * puis la valeur JSON. Le résultat de l'action est l'objet JSON de la ligne
 * qui suit la ligne d'en-tête.
 *
 * @param payload Corps brut de la réponse.
 * @returns Le résultat de l'action.
 */
function parseActionResult(payload: string): Record<string, unknown> {
  const match = /\d+:(\{.*\})/.exec(payload);

  if (match === null || match[1] === undefined) {
    throw new Error(`résultat d'action illisible : ${payload}`);
  }

  return JSON.parse(match[1]) as Record<string, unknown>;
}

describe.skipIf(!enabled)("tickets suspendus — preuve HTTP (P3.3)", () => {
  beforeAll(async () => {
    const cashier = await prisma.user.findFirst({
      where: { role: "CASHIER" },
      select: { id: true },
    });

    if (cashier === null) {
      throw new Error("CASHIER du seed introuvable");
    }

    const register = await prisma.register.create({
      data: { name: PROOF_REGISTER_NAME, isOpen: true },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId: cashier.id,
        startingCash: new Prisma.Decimal("10000.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });

    /*
     * Le shift **clôturé** de la preuve D3 est nettoyé lui aussi : une
     * exécution interrompue ne doit pas laisser de ticket derrière elle, et
     * la preuve doit rester **rejouable** sans `db:reset`.
     */
    if (closedShiftId !== "") {
      await prisma.sale.deleteMany({ where: { shiftId: closedShiftId } });
      await prisma.shift.deleteMany({ where: { id: closedShiftId } });
    }

    if (closedRegisterId !== "") {
      await prisma.register.deleteMany({ where: { id: closedRegisterId } });
    }

    await prisma.$disconnect();
  });

  it("(a) sert les boutons « Suspendre » et « Tickets (N) »", async () => {
    const cashier = await login(CASHIER_PIN);
    const response = await cashier.fetch(`${BASE_URL}/pos`);

    expect(response.status).toBe(200);

    const html = await response.text();

    expect(html).toContain("Suspendre");
    expect(html).toContain("Tickets (");
  });

  it("(b) suspend le panier : vente OPEN, sans mode de paiement, au prix de gros", async () => {
    const cashier = await login(CASHIER_PIN);

    const lait = await prisma.product.findUnique({
      where: { barcode: LAIT_BARCODE },
      select: { id: true },
    });

    if (lait === null) {
      throw new Error("lait Nido introuvable");
    }

    const payload = await callAction(cashier, "suspendPosTicketAction", {
      shiftId,
      ticketName: "Client Marie (preuve HTTP)",
      customerId: null,
      sourceSaleId: null,
      lines: [
        {
          productId: lait.id,
          quantityMilli: 10_000,
          discountCents: 0,
          note: "Livraison rue des Aulnes",
        },
      ],
    });

    const result = parseActionResult(payload) as {
      readonly ok: boolean;
      readonly data: { readonly invoiceNo: string } | null;
    };

    expect(result.ok).toBe(true);
    expect(result.data?.invoiceNo).toMatch(/^SUSP-\d{8}-\d{4}$/);

    const invoiceNo = result.data?.invoiceNo ?? "";

    const sale = await prisma.sale.findFirst({
      where: { shiftId, invoiceNo },
      include: { items: true },
    });

    expect(sale?.status).toBe(TicketStatus.OPEN);
    expect(sale?.paymentMethod).toBeNull();
    expect(sale?.ticketName).toBe("Client Marie (preuve HTTP)");
    // La date de **vente** reste nulle tant que le ticket est suspendu.
    expect(sale?.soldAt).toBeNull();
    expect(sale?.items).toHaveLength(1);
    expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("320.00");
    expect(sale?.items[0]?.unitCost.toFixed(2)).toBe("290.00");
    expect(sale?.items[0]?.totalPrice.toFixed(2)).toBe("3200.00");
    expect(sale?.items[0]?.note).toBe("Livraison rue des Aulnes");

    // L'indicateur « prix de gros » est **figé en base** (CDC v2.10).
    expect(sale?.items[0]?.isWholesale).toBe(true);
  });

  it("(c) refuse une suspension sans nom", async () => {
    const cashier = await login(CASHIER_PIN);

    const lait = await prisma.product.findUnique({
      where: { barcode: LAIT_BARCODE },
      select: { id: true },
    });

    if (lait === null) {
      throw new Error("lait Nido introuvable");
    }

    const payload = await callAction(cashier, "suspendPosTicketAction", {
      shiftId,
      ticketName: "  ",
      customerId: null,
      sourceSaleId: null,
      lines: [
        {
          productId: lait.id,
          quantityMilli: 1_000,
          discountCents: 0,
          note: "",
        },
      ],
    });

    const result = parseActionResult(payload) as {
      readonly ok: boolean;
      readonly code: string | null;
    };

    expect(result.ok).toBe(false);
    expect(result.code).toBe("ticket-name-required");
  });

  it("(d) liste le ticket suspendu et le restitue à l'identique", async () => {
    const cashier = await login(CASHIER_PIN);

    const list = await callAction(cashier, "listPosTicketsAction", shiftId);

    expect(list).toContain("Client Marie (preuve HTTP)");

    /*
     * La liste expose les **lignes** du ticket et l'indicateur « prix de
     * gros » **figé** : c'est lui qui porte le badge « Prix gros appliqué »
     * dans le panneau « Tickets (N) » (`FCT-309`).
     */
    expect(list).toContain('"isWholesale":true');
    expect(list).toContain('"quantityMilli":10000');

    const sale = await prisma.sale.findFirst({
      where: { shiftId, ticketName: "Client Marie (preuve HTTP)" },
      select: { id: true, invoiceNo: true },
    });

    if (sale === null) {
      throw new Error("ticket suspendu introuvable");
    }

    const resumed = await callAction(
      cashier,
      "resumePosTicketAction",
      sale.id,
    );

    const result = parseActionResult(resumed) as {
      readonly ok: boolean;
      readonly data: {
        readonly invoiceNo: string;
        readonly ticketName: string;
        readonly lines: readonly {
          readonly quantityMilli: number;
          readonly unitPrice: string;
          readonly discountAmount: string;
          readonly note: string;
          readonly isWholesale: boolean;
          readonly wholesalePrice: string | null;
        }[];
        readonly incoherentLines: number;
      } | null;
    };

    // Le prix **figé** (320) et la quantité (10000 milli-unités) sont
    // restitués : l'état repris est identique à l'état suspendu (`AD-21`).
    expect(result.ok).toBe(true);
    expect(result.data?.invoiceNo).toBe(sale.invoiceNo);
    expect(result.data?.ticketName).toBe("Client Marie (preuve HTTP)");
    expect(result.data?.lines).toHaveLength(1);
    expect(result.data?.lines[0]?.quantityMilli).toBe(10_000);
    expect(result.data?.lines[0]?.unitPrice).toBe("320");
    expect(result.data?.lines[0]?.discountAmount).toBe("0");
    expect(result.data?.lines[0]?.note).toBe("Livraison rue des Aulnes");
    expect(result.data?.lines[0]?.wholesalePrice).toBe("320");

    // L'indicateur **figé** est restitué tel quel (CDC v2.10).
    expect(result.data?.lines[0]?.isWholesale).toBe(true);
    expect(result.data?.incoherentLines).toBe(0);

    // La reprise ne crée **aucune** vente et ne modifie pas le ticket.
    const sales = await prisma.sale.count({ where: { shiftId } });

    expect(sales).toBe(1);
  });

  it("(e) fusionne puis supprime des tickets suspendus, avec trace", async () => {
    const cashier = await login(CASHIER_PIN);

    const lait = await prisma.product.findUnique({
      where: { barcode: LAIT_BARCODE },
      select: { id: true },
    });

    if (lait === null) {
      throw new Error("lait Nido introuvable");
    }

    const suspend = async (ticketName: string): Promise<string> => {
      const payload = await callAction(cashier, "suspendPosTicketAction", {
        shiftId,
        ticketName,
        customerId: null,
        sourceSaleId: null,
        lines: [
          {
            productId: lait.id,
            quantityMilli: 1_000,
            discountCents: 0,
            note: "",
          },
        ],
      });

      const result = parseActionResult(payload) as {
        readonly ok: boolean;
        readonly data: { readonly saleId: string; readonly invoiceNo: string } | null;
      };

      expect(result.ok).toBe(true);

      return result.data?.saleId ?? "";
    };

    const first = await suspend("Ticket fusion A");
    const second = await suspend("Ticket fusion B");

    const merged = parseActionResult(
      await callAction(cashier, "mergePosTicketsAction", first, second),
    ) as {
      readonly ok: boolean;
      readonly data: { readonly invoiceNo: string; readonly lineCount: number } | null;
    };

    expect(merged.ok).toBe(true);
    // Les deux tickets portent le **même produit** : la fusion produit donc
    // **une seule** ligne, dont la quantité est cumulée.
    expect(merged.data?.lineCount).toBe(1);

    // Un seul ticket subsiste : le second a été supprimé par la fusion.
    const remaining = await prisma.sale.findMany({
      where: { shiftId },
      select: { id: true, ticketName: true, totalAmount: true },
    });

    expect(remaining).toHaveLength(2);
    expect(remaining.some((sale) => sale.id === second)).toBe(false);

    const mergedSale = remaining.find((sale) => sale.id === first);

    expect(mergedSale?.ticketName).toBe("Ticket fusion A + Ticket fusion B");
    expect(mergedSale?.totalAmount.toFixed(2)).toBe("700.00");

    // La suppression est tracée dans le journal d'audit (`SEC-01`).
    const deleted = parseActionResult(
      await callAction(cashier, "deletePosTicketAction", first),
    ) as { readonly ok: boolean };

    expect(deleted.ok).toBe(true);

    const removed = await prisma.sale.findUnique({
      where: { id: first },
    });

    expect(removed).toBeNull();

    const audit = await prisma.auditLog.findFirst({
      where: { action: "TICKET_DELETE" },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.details).toContain("Ticket fusion A + Ticket fusion B");
  });

  it("(h) C1 — numéro SUSP-, soldAt nul, aucun numéro REC- consommé", async () => {
    const cashier = await login(CASHIER_PIN);

    const receiptsBefore = await prisma.sale.count({
      where: { invoiceNo: { startsWith: "REC-" } },
    });

    const payload = await callAction(cashier, "suspendPosTicketAction", {
      shiftId,
      ticketName: "Ticket numéroté (preuve C1)",
      customerId: null,
      sourceSaleId: null,
      lines: [
        {
          productId: await laitId(),
          quantityMilli: 1_000,
          discountCents: 0,
          note: "",
        },
      ],
    });

    const result = parseActionResult(payload) as {
      readonly ok: boolean;
      readonly data: { readonly invoiceNo: string } | null;
    };

    expect(result.ok).toBe(true);
    expect(result.data?.invoiceNo).toMatch(/^SUSP-\d{8}-\d{4}$/);

    const sale = await prisma.sale.findFirst({
      where: { shiftId, invoiceNo: result.data?.invoiceNo ?? "" },
      select: { soldAt: true, status: true },
    });

    expect(sale?.status).toBe(TicketStatus.OPEN);
    // La date de vente reste **nulle** : le ticket n'est pas encaissé.
    expect(sale?.soldAt).toBeNull();

    // La séquence des reçus n'est **pas** trouée par la suspension.
    const receiptsAfter = await prisma.sale.count({
      where: { invoiceNo: { startsWith: "REC-" } },
    });

    expect(receiptsAfter).toBe(receiptsBefore);
  });

  it("(i) C2 — l'aperçu de fusion correspond à la fusion réellement exécutée", async () => {
    const cashier = await login(CASHIER_PIN);

    const suspend = async (ticketName: string, quantityMilli: number): Promise<string> => {
      const payload = await callAction(cashier, "suspendPosTicketAction", {
        shiftId,
        ticketName,
        customerId: null,
        sourceSaleId: null,
        lines: [
          {
            productId: await laitId(),
            quantityMilli,
            discountCents: 0,
            note: "",
          },
        ],
      });

      const result = parseActionResult(payload) as {
        readonly ok: boolean;
        readonly data: { readonly saleId: string } | null;
      };

      expect(result.ok).toBe(true);

      return result.data?.saleId ?? "";
    };

    const first = await suspend("Ticket fusion (apercu) A", 10_000);
    const second = await suspend("Ticket fusion (apercu) B", 3_000);

    const preview = parseActionResult(
      await callAction(cashier, "previewPosTicketMergeAction", first, second),
    ) as {
      readonly ok: boolean;
      readonly data: {
        readonly lines: readonly {
          readonly productId: string;
          readonly quantityMilli: number;
          readonly unitPrice: string;
          readonly isWholesale: boolean;
          readonly totalAmount: string;
        }[];
        readonly totalAmount: string;
        readonly combinedTotalAmount: string;
      } | null;
    };

    expect(preview.ok).toBe(true);

    // La fusion **cumule** les lignes d'un même produit.
    expect(preview.data?.lines).toHaveLength(1);

    const previewLine = preview.data?.lines[0];

    expect(previewLine?.quantityMilli).toBe(13_000);
    expect(previewLine?.unitPrice).toBe("320");
    expect(previewLine?.isWholesale).toBe(true);
    expect(previewLine?.totalAmount).toBe("4160");
    expect(preview.data?.combinedTotalAmount).toBe("4250");

    const merged = parseActionResult(
      await callAction(cashier, "mergePosTicketsAction", first, second),
    ) as { readonly ok: boolean };

    expect(merged.ok).toBe(true);

    const stored = await prisma.saleItem.findMany({
      where: { saleId: first },
      select: { productId: true, quantity: true, unitPrice: true, isWholesale: true },
    });

    // L'aperçu et l'exécution ne peuvent **pas** diverger.
    expect(stored).toHaveLength(1);
    expect(stored[0]?.productId).toBe(previewLine?.productId);
    expect(stored[0]?.quantity).toBe(13);
    expect(stored[0]?.unitPrice.toFixed(2)).toBe("320.00");
    expect(stored[0]?.isWholesale).toBe(true);
  });

  it("(j) C3 — la liste expose le caissier d'origine, la trace nomme qui reprend", async () => {
    const cashier = await login(CASHIER_PIN);

    const list = await callAction(cashier, "listPosTicketsAction", shiftId);

    // Le caissier d'origine est exposé : la reprise n'est jamais « à l'aveugle ».
    expect(list).toContain('"cashierName"');

    const sale = await prisma.sale.findFirst({
      where: { shiftId, ticketName: "Client Marie (preuve HTTP)" },
      select: { id: true, invoiceNo: true },
    });

    if (sale === null) {
      throw new Error("ticket suspendu introuvable");
    }

    await callAction(cashier, "resumePosTicketAction", sale.id);

    const audit = await prisma.auditLog.findFirst({
      where: {
        action: "TICKET_RESUME",
        details: { contains: sale.invoiceNo },
      },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    // La trace nomme **qui** reprend (`resumedByName`) et **qui** avait
    // suspendu (`originCashierName`).
    expect(audit?.details).toContain("resumedByName");
    expect(audit?.details).toContain("originCashierName");
  });

  it("(k) C4 — la suspension renvoie les lignes appliquées et les totaux", async () => {
    const cashier = await login(CASHIER_PIN);

    const payload = await callAction(cashier, "suspendPosTicketAction", {
      shiftId,
      ticketName: "Ticket chiffré (preuve C4)",
      customerId: null,
      sourceSaleId: null,
      lines: [
        {
          productId: await laitId(),
          quantityMilli: 10_000,
          discountCents: 0,
          note: "",
        },
      ],
    });

    const result = parseActionResult(payload) as {
      readonly ok: boolean;
      readonly data: {
        readonly lines: readonly {
          readonly productId: string;
          readonly quantityMilli: number;
          readonly unitPrice: string;
          readonly isWholesale: boolean;
          readonly totalAmount: string;
        }[];
        readonly subTotal: string;
        readonly totalAmount: string;
      } | null;
    };

    expect(result.ok).toBe(true);
    expect(result.data?.lines).toHaveLength(1);

    const applied = result.data?.lines[0];

    expect(applied?.quantityMilli).toBe(10_000);
    // Le prix **réellement enregistré** est renvoyé : l'interface peut le
    // comparer au prix affiché et signaler l'écart.
    expect(applied?.unitPrice).toBe("320");
    expect(applied?.isWholesale).toBe(true);
    expect(applied?.totalAmount).toBe("3200");
    expect(result.data?.subTotal).toBe("3200");
    expect(result.data?.totalAmount).toBe("3200");

    const sale = await prisma.sale.findFirst({
      where: { shiftId, ticketName: "Ticket chiffré (preuve C4)" },
      select: { subTotal: true, totalAmount: true },
    });

    expect(sale?.subTotal.toFixed(2)).toBe("3200.00");
    expect(sale?.totalAmount.toFixed(2)).toBe("3200.00");
  });

  it("(l) D3 — le droit de suppression suit le shift, pas la personne", async () => {
    const manager = await login(MANAGER_PIN);

    const suspendPayload = await callAction(manager, "suspendPosTicketAction", {
      shiftId,
      ticketName: "Ticket du manager (preuve D3)",
      customerId: null,
      sourceSaleId: null,
      lines: [
        {
          productId: await laitId(),
          quantityMilli: 1_000,
          discountCents: 0,
          note: "",
        },
      ],
    });

    const suspendResult = parseActionResult(suspendPayload) as {
      readonly ok: boolean;
      readonly data: { readonly saleId: string } | null;
    };

    expect(suspendResult.ok).toBe(true);

    const saleId = suspendResult.data?.saleId ?? "";

    /*
     * Le ticket appartient à la **caisse** : le CASHIER qui travaille dans
     * le shift courant peut le supprimer, même suspendu par un collègue.
     */
    const cashier = await login(CASHIER_PIN);

    const removed = parseActionResult(
      await callAction(cashier, "deletePosTicketAction", saleId),
    ) as { readonly ok: boolean };

    expect(removed.ok).toBe(true);

    const gone = await prisma.sale.findUnique({
      where: { id: saleId },
      select: { id: true },
    });

    expect(gone).toBeNull();

    // La suppression reste **tracée** (`SEC-01`), et la trace nomme l'auteur.
    const audit = await prisma.auditLog.findFirst({
      where: { action: "TICKET_DELETE" },
      orderBy: { createdAt: "desc" },
    });

    expect(audit?.details).toContain("Ticket du manager (preuve D3)");
  });

  it("(m) D3 — un ticket d'un shift clôturé exige un responsable", async () => {
    const register = await prisma.register.create({
      data: { name: "Caisse de preuve D3 (clôturée)", isOpen: true },
      select: { id: true },
    });

    const cashierUser = await prisma.user.findFirst({
      where: { role: "CASHIER" },
      select: { id: true },
    });

    if (cashierUser === null) {
      throw new Error("CASHIER du seed introuvable");
    }

    const closedShift = await prisma.shift.create({
      data: {
        registerId: register.id,
        cashierId: cashierUser.id,
        startingCash: new Prisma.Decimal("0.00"),
        closedAt: new Date(),
        expectedCash: new Prisma.Decimal("0.00"),
        actualCash: new Prisma.Decimal("0.00"),
        cashDifference: new Prisma.Decimal("0.00"),
        notes: "Shift clôturé de la preuve D3",
      },
      select: { id: true },
    });

    closedShiftId = closedShift.id;
    closedRegisterId = register.id;

    const sale = await prisma.sale.create({
      data: {
        invoiceNo: await buildUniqueProofInvoiceNo(),
        registerId: register.id,
        shiftId: closedShift.id,
        cashierId: cashierUser.id,
        customerId: null,
        status: TicketStatus.OPEN,
        ticketName: "Ticket d'un shift clôturé (preuve D3)",
        soldAt: null,
        subTotal: new Prisma.Decimal("350.00"),
        discountAmount: new Prisma.Decimal("0.00"),
        totalAmount: new Prisma.Decimal("350.00"),
        paymentMethod: null,
        amountTendered: new Prisma.Decimal("0.00"),
        changeGiven: new Prisma.Decimal("0.00"),
      },
      select: { id: true, invoiceNo: true },
    });

    // Le numéro du ticket est **conforme** au format `SUSP-YYYYMMDD-XXXX`
    // (`CDC v2.11`), et il est **unique** : la preuve est rejouable.
    expect(sale.invoiceNo).toMatch(/^SUSP-\d{8}-\d{4}$/);

    // Le CASHIER est **refusé** : le ticket n'appartient pas au shift courant.
    const cashier = await login(CASHIER_PIN);

    const refused = parseActionResult(
      await callAction(cashier, "deletePosTicketAction", sale.id),
    ) as { readonly ok: boolean; readonly code: string | null };

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("ticket-delete-forbidden");

    // Le refus n'a **rien écrit** : le ticket existe toujours.
    const stillThere = await prisma.sale.findUnique({
      where: { id: sale.id },
      select: { id: true },
    });

    expect(stillThere).not.toBeNull();

    // Le MANAGER, porteur de `management`, peut le supprimer.
    const manager = await login(MANAGER_PIN);

    const removed = parseActionResult(
      await callAction(manager, "deletePosTicketAction", sale.id),
    ) as { readonly ok: boolean };

    expect(removed.ok).toBe(true);

    const gone = await prisma.sale.findUnique({
      where: { id: sale.id },
      select: { id: true },
    });

    expect(gone).toBeNull();

    await prisma.auditLog.deleteMany({
      where: { details: { contains: closedShift.id } },
    });
    await prisma.sale.deleteMany({ where: { shiftId: closedShift.id } });
    await prisma.shift.deleteMany({ where: { id: closedShift.id } });
    await prisma.register.deleteMany({ where: { id: register.id } });
  });

  it("(n) D1 — la prévisualisation annonce le tarif qui sera enregistré", async () => {
    const cashier = await login(CASHIER_PIN);

    const salesBefore = await prisma.sale.count({ where: { shiftId } });
    const auditsBefore = await prisma.auditLog.count({
      where: { action: "TICKET_SUSPEND", details: { contains: shiftId } },
    });

    const payload = await callAction(
      cashier,
      "previewPosTicketSuspendAction",
      {
        customerId: null,
        lines: [
          {
            productId: await laitId(),
            quantityMilli: 10_000,
            discountCents: 0,
            note: "",
          },
        ],
      },
    );

    const result = parseActionResult(payload) as {
      readonly ok: boolean;
      readonly data: {
        readonly lines: readonly {
          readonly unitPrice: string;
          readonly isWholesale: boolean;
          readonly totalAmount: string;
        }[];
        readonly subTotal: string;
        readonly totalAmount: string;
      } | null;
    };

    expect(result.ok).toBe(true);
    expect(result.data?.lines).toHaveLength(1);

    // Le prix **appliqué** est connu **avant** la suspension.
    expect(result.data?.lines[0]?.unitPrice).toBe("320");
    expect(result.data?.lines[0]?.isWholesale).toBe(true);
    expect(result.data?.lines[0]?.totalAmount).toBe("3200");
    expect(result.data?.subTotal).toBe("3200");
    expect(result.data?.totalAmount).toBe("3200");

    // La prévisualisation est **en lecture seule**.
    expect(await prisma.sale.count({ where: { shiftId } })).toBe(salesBefore);
    expect(
      await prisma.auditLog.count({
        where: { action: "TICKET_SUSPEND", details: { contains: shiftId } },
      }),
    ).toBe(auditsBefore);

    // L'aperçu annonce **exactement** ce que la suspension enregistrera.
    const suspendPayload = await callAction(cashier, "suspendPosTicketAction", {
      shiftId,
      ticketName: "Ticket prévisualisé (preuve D1)",
      customerId: null,
      sourceSaleId: null,
      lines: [
        {
          productId: await laitId(),
          quantityMilli: 10_000,
          discountCents: 0,
          note: "",
        },
      ],
    });

    const suspended = parseActionResult(suspendPayload) as {
      readonly ok: boolean;
      readonly data: {
        readonly lines: readonly {
          readonly unitPrice: string;
          readonly isWholesale: boolean;
          readonly totalAmount: string;
        }[];
        readonly subTotal: string;
        readonly totalAmount: string;
      } | null;
    };

    expect(suspended.ok).toBe(true);
    expect(suspended.data?.lines).toEqual(result.data?.lines);
    expect(suspended.data?.subTotal).toBe(result.data?.subTotal);
    expect(suspended.data?.totalAmount).toBe(result.data?.totalAmount);
  });

  it("(o) D2 — la fusion est refusée si le total dépasserait la somme des deux tickets", async () => {
    const cashier = await login(CASHIER_PIN);

    const fromage = await prisma.product.findUnique({
      where: { barcode: FROMAGE_BARCODE },
      select: { id: true, sellPrice: true },
    });

    if (fromage === null) {
      throw new Error("fromage râpé introuvable");
    }

    const originalPrice = fromage.sellPrice;

    const suspend = async (ticketName: string): Promise<string> => {
      const payload = await callAction(cashier, "suspendPosTicketAction", {
        shiftId,
        ticketName,
        customerId: null,
        sourceSaleId: null,
        lines: [
          {
            productId: fromage.id,
            quantityMilli: 1_000,
            discountCents: 0,
            note: "",
          },
        ],
      });

      const result = parseActionResult(payload) as {
        readonly ok: boolean;
        readonly data: { readonly saleId: string } | null;
      };

      expect(result.ok).toBe(true);

      return result.data?.saleId ?? "";
    };

    const first = await suspend("Ticket fusion D2 A");
    const second = await suspend("Ticket fusion D2 B");

    try {
      // Le tarif du catalogue **augmente** : la ligne cumulée est re-tarifiée
      // au-dessus de la somme des deux tickets.
      await prisma.product.update({
        where: { id: fromage.id },
        data: { sellPrice: originalPrice.mul(2) },
      });

      const preview = parseActionResult(
        await callAction(cashier, "previewPosTicketMergeAction", first, second),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly totalAmount: string;
          readonly combinedTotalAmount: string;
          readonly totalIncreaseDetected: boolean;
        } | null;
      };

      expect(preview.ok).toBe(true);

      // L'aperçu **indique** le dépassement au lieu d'annoncer un total
      // supérieur.
      expect(preview.data?.totalIncreaseDetected).toBe(true);
      expect(preview.data?.totalAmount).toBe("5600");
      expect(preview.data?.combinedTotalAmount).toBe("2800");

      const merged = parseActionResult(
        await callAction(cashier, "mergePosTicketsAction", first, second),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(merged.ok).toBe(false);
      expect(merged.code).toBe("ticket-merge-total-increase");

      // **Aucune** écriture : les deux tickets subsistent, intacts.
      const sales = await prisma.sale.findMany({
        where: { id: { in: [first, second] } },
        select: { id: true, totalAmount: true },
      });

      expect(sales).toHaveLength(2);

      for (const sale of sales) {
        expect(sale.totalAmount.toFixed(2)).toBe("1400.00");
      }
    } finally {
      await prisma.product.update({
        where: { id: fromage.id },
        data: { sellPrice: originalPrice },
      });
    }
  });

  it("(f) n'a créé aucune vente encaissée", async () => {
    const paid = await prisma.sale.count({
      where: { shiftId, status: TicketStatus.PAID },
    });

    // Aucun ticket suspendu n'est encaissé : les tickets restent `OPEN`.
    expect(paid).toBe(0);

    const open = await prisma.sale.count({
      where: { shiftId, status: TicketStatus.OPEN },
    });

    expect(open).toBeGreaterThan(0);
  });
});
