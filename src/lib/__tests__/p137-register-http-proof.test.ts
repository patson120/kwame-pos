import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { readActionId } from "@/lib/__tests__/action-id-reader";
import { REGISTER_AUDIT_ACTIONS } from "@/lib/pos-shift";
import type { CashActor } from "@/server/cash/actor";
import { createRegister, deactivateRegister } from "@/server/cash/register-service";
import { openShift } from "@/server/cash/shift-service";

/**
 * Preuve d'exécution **HTTP** de la gestion des caisses — sous-lot `P13.7`.
 *
 * Elle prouve `FCT-206`, `FCT-207`, `FCT-208`, `FCT-209`, `FCT-210`,
 * `FCT-201`, `FCT-203`, `RG-020`, `RG-021`, `SEC-01`, `SEC-05` sur
 * l'**application réellement servie** (build de production, `npm run start`).
 *
 * ## Les six cas
 *
 * | # | Cas | Attendu |
 * | :--- | :--- | :--- |
 * | (a) | `ADMIN` (porteur de `cashRegisters`) → `GET /admin/registers` | **200** ; la console rend le **nom** de la caisse, son **badge d'état** et son **CA encaissé** — et la caisse **désactivée** reste **listée** |
 * | (b) | `MANAGER` **sans** `cashRegisters` → `GET /admin/registers` | **403** ; la console n'est **pas** rendue |
 * | (c) | appel **direct** d'une Server Action de caisse sans la permission | refus ; **aucune** caisse créée, **aucune** trace |
 * | (d) | création avec un nom **déjà pris** | refus `register-name-taken` ; **aucune** caisse créée, **aucune** trace |
 * | (e) | **tiroir ouvert par un autre caissier** → `GET /pos/shift?register=…` | la **clôture à l'aveugle** est **proposée** (et non refusée), avec la mention « *Tiroir en attente de clôture* » |
 * | (f) | **second shift** du même caissier sur une autre caisse active | refus `cashier-shift-already-open` ; **aucun** shift créé — et refus `register-disabled` sur la caisse **désactivée** |
 *
 * ## Les fixtures sont **produites par le domaine**
 *
 * Les trois caisses et le shift de la preuve sont créés par les **services**
 * du domaine (`createRegister`, `deactivateRegister`, `openShift`) : la
 * cohérence de `Register.isOpen` avec l'ouverture effective du shift est donc
 * celle **réelle**, pas celle d'une fixture écrite à la main, et la création
 * est **tracée** comme elle l'est dans l'application. Seule la **vente
 * encaissée** — qui donne son **CA** à la caisse de preuve — est insérée
 * directement : aucun service ne produit une vente `PAID` sans encaissement
 * complet.
 *
 * ## L'état du seed est **restauré**
 *
 * Tout ce que la preuve crée (caisses, shift, vente, traces d'audit) est
 * supprimé en fin de test : la base retrouve **exactement** l'état du seed
 * (`npm run db:verify` → **138/138**).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P137_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P137_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p137-register-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P137_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P137_HTTP_PROOF"] === "1";

/** Code PIN de l'`ADMIN` du seed (porteur de `cashRegisters` et `cashClose`). */
const ADMIN_PIN = "1234";

/**
 * Code PIN du `MANAGER` du seed.
 *
 * Il porte `cashClose` mais **pas** `cashRegisters` : c'est le profil de
 * référence du cas (b) et du cas (c).
 */
const MANAGER_PIN = "1111";

/** Jeton unique de la preuve — il figure dans tous les noms de la preuve. */
const RUN = Date.now().toString(36);

/** Jeton textuel de la preuve — il figure dans les noms **et** dans les traces. */
const TOKEN = `p13-7-${RUN}`;

/** Nom de la caisse de preuve (elle porte un shift ouvert et une vente encaissée). */
const PROOF_REGISTER_NAME = `Caisse de preuve HTTP P13.7 ${TOKEN}`;

/** Nom de la seconde caisse de preuve (cible du refus « second shift »). */
const OTHER_REGISTER_NAME = `Caisse de preuve HTTP P13.7 bis ${TOKEN}`;

/** Nom de la troisième caisse de preuve — celle qui est **désactivée**. */
const DISABLED_REGISTER_NAME = `Caisse de preuve HTTP P13.7 désactivée ${TOKEN}`;

/** Motif de la désactivation de la caisse de preuve. */
const DISABLE_REASON = "Preuve HTTP P13.7 — poste de travail retiré";

/** Nom de la caisse dont la **création** est refusée (nom déjà pris). */
const TAKEN_REGISTER_NAME = PROOF_REGISTER_NAME;

/** Nom de la caisse dont la création **interdite** est refusée (permission absente). */
const FORBIDDEN_REGISTER_NAME = `Caisse interdite P13.7 ${TOKEN}`;

/** Montant de la vente encaissée de la preuve — c'est le **CA** de la caisse. */
const PROOF_SALE_TOTAL = "12345.00";

/** Séparateur de milliers : **espace insécable** (`RG-029`). */
const NBSP = "\u00A0";

/** CA encaissé de la caisse de preuve, **formaté** (`RG-029`). */
const PROOF_CA_FORMATTED = `12${NBSP}345 FCFA`;

/** Badge d'état d'une caisse **ouverte** (`registers.state.open`). */
const STATE_OPEN = "Ouverte";

/** Badge d'état d'une caisse **désactivée** (`registers.state.disabled`). */
const STATE_DISABLED = "Désactivée";

/** Mention du tiroir laissé ouvert par un autre caissier (`pos.shift.state.pendingClose`). */
const PENDING_CLOSE = "Tiroir en attente de clôture";

/** Titre du panneau de clôture à l'aveugle (`pos.shift.close.title`). */
const BLIND_CLOSE_TITLE = "Clôture à l'aveugle";

/** Refus « un seul shift ouvert à la fois » (`pos.shift.errors.cashier-shift-already-open`). */
const ALREADY_OPEN_REFUSAL = "Vous avez déjà un shift ouvert";

/** Bundle serveur de la console des caisses — il porte les Server Actions du référentiel. */
const REGISTERS_BUNDLE = ".next/server/app/admin/registers/page.js";

/** Bundle serveur de l'écran de caisse — il porte les Server Actions des shifts. */
const SHIFT_BUNDLE = ".next/server/app/(pos)/pos/shift/page.js";

/** Identifiant de l'`ADMIN` du seed. */
let adminId = "";

/** Nom affiché du `MANAGER` du seed (il ouvre le tiroir de la preuve). */
let managerName = "";

/** Identifiant de la caisse de preuve. */
let proofRegisterId = "";

/** Identifiant de la seconde caisse de preuve. */
let otherRegisterId = "";

/** Identifiant de la troisième caisse de preuve — celle qui est **désactivée**. */
let disabledRegisterId = "";

/** Identifiant du shift de la preuve (ouvert par le `MANAGER`). */
let proofShiftId = "";

/**
 * Racine du dépôt — les fichiers lus par la preuve sont lus **relativement**
 * à elle, jamais par un chemin absolu figé.
 */
const ROOT = resolve(import.meta.dirname, "../../../");

/**
 * Lit un fichier du code livré.
 *
 * @param relativePath Chemin relatif à la racine du dépôt.
 * @returns Le contenu du fichier.
 */
function readSource(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf8");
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
   * Effectue une requête HTTP avec le bocal de cookies.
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
 * Construit un corps `multipart/form-data` conforme au protocole React des
 * Server Actions (`encodeReply`).
 *
 * Les entrées du formulaire sont encodées sous le nom `_1_<clé>` et la
 * référence de l'action dans le champ `0` (`["$K1"]`) — c'est le format
 * produit par le client React.
 *
 * @param fields Champs du formulaire.
 * @returns Le corps et le type MIME.
 */
function multipart(fields: Readonly<Record<string, string>>): {
  readonly body: Buffer;
  readonly contentType: string;
} {
  const boundary = "----kwameproof137";
  const parts: string[] = [];

  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      `--${boundary}\r\nContent-Disposition: form-data; name="_1_${name}"\r\n\r\n${value}\r\n`,
    );
  }

  parts.push(
    `--${boundary}\r\nContent-Disposition: form-data; name="0"\r\n\r\n["$K1"]\r\n`,
  );
  parts.push(`--${boundary}--\r\n`);

  return {
    body: Buffer.from(parts.join(""), "utf8"),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

/**
 * Appelle une Server Action de la caisse et renvoie son statut et son corps.
 *
 * @param session Session authentifiée.
 * @param actionName Nom exporté de l'action.
 * @param url Route sur laquelle l'action est appelée.
 * @param bundlePath Bundle qui porte l'action.
 * @param fields Champs du formulaire.
 * @returns Le statut et le corps brut de la réponse.
 */
async function callAction(
  session: Session,
  actionName: string,
  url: string,
  bundlePath: string,
  fields: Readonly<Record<string, string>>,
): Promise<{ readonly status: number; readonly body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}${url}`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": readActionId(actionName, bundlePath),
      "next-router-state-tree": "%5B%22__PAGE__%22%2C%7B%7D%2Cnull%2Cnull%5D",
      origin: BASE_URL,
      accept: "text/x-component",
    },
    body,
  });

  return { status: response.status, body: await response.text() };
}

/**
 * Extrait le **texte visible** d'une page HTML (hors charge utile RSC).
 *
 * Les balises `<script>` portent le payload RSC (props des composants
 * clients, catalogue i18n) : elles sont retirées pour que les assertions
 * portent sur ce que l'utilisateur **lit** réellement.
 *
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * Normalise les espaces insécables d'un fragment HTML.
 *
 * Le rendu peut porter l'espace insécable (`U+00A0`) **tel quel** ou sous
 * forme d'entité HTML (`&nbsp;`, `&#xA0;`, `&#160;`) : les trois écritures
 * sont ramenées à la même, pour que l'assertion porte sur le **montant**
 * affiché et non sur son encodage.
 *
 * @param html Fragment HTML.
 * @returns Le fragment normalisé.
 */
function normalizeSpaces(html: string): string {
  return html
    .replace(/&nbsp;/g, NBSP)
    .replace(/&#xA0;/g, NBSP)
    .replace(/&#160;/g, NBSP);
}

/**
 * Relève la **ligne de tableau** d'une caisse dans la console d'administration.
 *
 * La preuve porte sur la **ligne** et non sur la page entière : c'est elle
 * qui associe le nom de la caisse à son état et à son CA. Sans cette
 * extraction, l'absence d'une valeur pourrait être due à une autre ligne.
 *
 * @param html Page HTML de la console.
 * @param name Nom de la caisse visée.
 * @returns La ligne, ou `null` si la caisse n'y figure pas.
 */
function tableRowContaining(html: string, name: string): string | null {
  const rows = html.match(/<tr[\s\S]*?<\/tr>/g) ?? [];

  return rows.find((row) => row.includes(name)) ?? null;
}

describe.skipIf(!enabled)("caisses — preuve HTTP (P13.7)", () => {
  beforeAll(async () => {
    const admin = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true, name: true },
    });

    if (admin === null) {
      throw new Error("ADMIN du seed introuvable");
    }

    const manager = await prisma.user.findFirst({
      where: { role: "MANAGER" },
      select: { id: true, name: true },
    });

    if (manager === null) {
      throw new Error("MANAGER du seed introuvable");
    }

    adminId = admin.id;
    managerName = manager.name;

    const adminActor: CashActor = {
      id: admin.id,
      name: admin.name,
      capabilities: ["cashRegisters", "cashClose"],
    };

    const managerActor: CashActor = {
      id: manager.id,
      name: manager.name,
      capabilities: ["cashClose"],
    };

    /*
     * Les trois caisses de la preuve sont créées **par le domaine** : la
     * création est donc tracée (`REGISTER_CREATED`) et la caisse est créée
     * active et fermée — exactement comme le fait l'écran livré.
     */
    const created = await createRegister(adminActor, {
      name: PROOF_REGISTER_NAME,
    });

    if (!created.ok) {
      throw new Error("création de la caisse de preuve impossible");
    }

    proofRegisterId = created.registerId;

    const other = await createRegister(adminActor, {
      name: OTHER_REGISTER_NAME,
    });

    if (!other.ok) {
      throw new Error("création de la seconde caisse de preuve impossible");
    }

    otherRegisterId = other.registerId;

    /*
     * La troisième caisse est **désactivée** par le domaine : elle reste
     * **listée** dans la console (`FCT-207`) et ne peut **plus** ouvrir de
     * shift (`FCT-208`).
     */
    const disabled = await createRegister(adminActor, {
      name: DISABLED_REGISTER_NAME,
    });

    if (!disabled.ok) {
      throw new Error("création de la caisse désactivée de preuve impossible");
    }

    disabledRegisterId = disabled.registerId;

    const deactivated = await deactivateRegister(adminActor, {
      registerId: disabledRegisterId,
      reason: DISABLE_REASON,
    });

    if (!deactivated.ok) {
      throw new Error("désactivation de la caisse de preuve impossible");
    }

    /*
     * Le shift de la preuve est ouvert **par le `MANAGER`** : c'est lui qui
     * laisse le tiroir ouvert. L'`ADMIN` — le caissier du cas (e) — n'en porte
     * aucun : il arrive donc sur le tiroir d'un **autre** caissier.
     */
    const opened = await openShift(managerActor, {
      registerId: proofRegisterId,
      startingCash: "10000.00",
    });

    if (!opened.ok || opened.shiftId === null) {
      throw new Error("ouverture du shift de preuve impossible");
    }

    proofShiftId = opened.shiftId;

    /*
     * La vente encaissée de la preuve : elle donne son **CA** à la caisse de
     * preuve, et le rend lisible dans la console (montant **distinctif**).
     */
    await prisma.sale.create({
      data: {
        invoiceNo: `REC-P13-7-${RUN}`,
        registerId: proofRegisterId,
        shiftId: proofShiftId,
        cashierId: manager.id,
        status: "PAID",
        soldAt: new Date(),
        subTotal: PROOF_SALE_TOTAL,
        totalAmount: PROOF_SALE_TOTAL,
        paymentMethod: "CASH",
        amountTendered: PROOF_SALE_TOTAL,
        changeGiven: "0.00",
      },
      select: { id: true },
    });
  });

  afterAll(async () => {
    const registerIds = [
      proofRegisterId,
      otherRegisterId,
      disabledRegisterId,
    ].filter((id) => id !== "");

    await prisma.sale.deleteMany({ where: { invoiceNo: { contains: RUN } } });
    await prisma.shift.deleteMany({ where: { registerId: { in: registerIds } } });
    await prisma.register.deleteMany({ where: { id: { in: registerIds } } });

    /*
     * Les traces d'audit de la preuve sont **effacées** : le journal du
     * domaine est **append-only** (`SEC-01`), mais celui de la preuve est un
     * **fixture** — il ne doit pas survivre à la preuve, sans quoi
     * `db:verify` verrait un amorçage non vide.
     */
    await prisma.auditLog.deleteMany({ where: { details: { contains: TOKEN } } });

    await prisma.$disconnect();
  });

  it("(a) sert la console des caisses à un porteur de `cashRegisters`", async () => {
    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(`${BASE_URL}/admin/registers`);

    expect(response.status).toBe(200);

    const html = await response.text();

    /*
     * La ligne de la caisse de preuve porte **trois** informations : son
     * nom, son badge d'état et son **CA encaissé**. Les trois sont relues
     * dans la **ligne** : la preuve ne porte donc pas sur la page entière,
     * mais sur ce qui est associé à *cette* caisse.
     */
    const row = tableRowContaining(html, PROOF_REGISTER_NAME);

    expect(row).not.toBeNull();

    const normalized = normalizeSpaces(row ?? "");

    // Le **nom** de la caisse.
    expect(normalized).toContain(PROOF_REGISTER_NAME);
    // Le **badge d'état** — la caisse porte un shift ouvert.
    expect(normalized).toContain(STATE_OPEN);
    // Le **CA encaissé** — cumul des ventes encaissées, formaté (`RG-029`).
    expect(normalized).toContain(PROOF_CA_FORMATTED);

    /*
     * **Contrôle de l'extraction** : le CA est bien celui de la caisse de
     * preuve, pas celui d'une autre ligne. Le CA du seed est nul : un « 0
     * FCFA » ne peut pas être confondu avec le montant de la preuve.
     */
    const otherRow = tableRowContaining(html, OTHER_REGISTER_NAME);

    expect(otherRow).not.toBeNull();
    expect(normalizeSpaces(otherRow ?? "")).not.toContain(PROOF_CA_FORMATTED);

    /*
     * La caisse **désactivée** reste **listée** (`FCT-207`) : elle a servi,
     * son historique ne disparaît pas. Son badge porte l'état
     * « Désactivée » — et non « Ouverte ».
     */
    const disabledRow = tableRowContaining(html, DISABLED_REGISTER_NAME);

    expect(disabledRow).not.toBeNull();
    expect(normalizeSpaces(disabledRow ?? "")).toContain(STATE_DISABLED);
    expect(normalizeSpaces(disabledRow ?? "")).not.toContain(STATE_OPEN);
  });

  it("(b) refuse la console des caisses à un `MANAGER` sans `cashRegisters`", async () => {
    const manager = await login(MANAGER_PIN);
    const response = await manager.fetch(`${BASE_URL}/admin/registers`);

    expect(response.status).toBe(403);

    const text = visibleText(await response.text());

    /*
     * Le refus est **la page « Accès refusé »** : elle est servie à la place
     * de la console. La console elle-même n'est **pas** rendue — ni son
     * titre, ni sa colonne « CA encaissé », ni la ligne de consolidation.
     */
    expect(text).toContain("ne permet pas d'accéder à cette page");
    expect(text).not.toContain("Caisses de la boutique");
    expect(text).not.toContain("CA encaissé");
    expect(text).not.toContain("Cumul total, hors période");
  });

  it("(c) refuse l'appel direct d'une Server Action de caisse sans permission", async () => {
    const manager = await login(MANAGER_PIN);

    const registersBefore = await prisma.register.count();
    const tracesBefore = await prisma.auditLog.count({
      where: { action: REGISTER_AUDIT_ACTIONS.REGISTER_CREATED },
    });

    /*
     * L'appel est **direct** : il ne passe pas par l'interface — il vise la
     * Server Action elle-même (en-tête `Next-Action`, protocole React), comme
     * le ferait un client forgé sur le réseau local de la boutique.
     */
    const action = await callAction(
      manager,
      "createRegisterAction",
      "/admin/registers",
      REGISTERS_BUNDLE,
      { name: FORBIDDEN_REGISTER_NAME },
    );

    /*
     * Le refus est **protocolaire** : un `403` et un corps JSON — jamais une
     * page, jamais une exception, jamais un code de métier. Le corps porte
     * le code `forbidden` : c'est le refus de la **garde de permission**.
     */
    expect(action.status).toBe(403);
    expect(action.body).toBe('{"error":"forbidden"}');

    // **Aucune** caisse créée, **aucune** trace : le refus n'écrit rien.
    expect(await prisma.register.count()).toBe(registersBefore);
    expect(
      await prisma.register.count({ where: { name: FORBIDDEN_REGISTER_NAME } }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: { action: REGISTER_AUDIT_ACTIONS.REGISTER_CREATED },
      }),
    ).toBe(tracesBefore);

    /*
     * La **deuxième** garde — celle de l'action elle-même — existe et produit
     * le code `forbidden` : chaque action du référentiel relit la session et
     * la permission `cashRegisters` **avant** d'écrire (`SEC-05`).
     *
     * Elle n'est **pas** observable au niveau HTTP dans cette topologie : la
     * garde de route s'applique **avant** l'action, et une action n'est
     * exécutable que depuis la page qui l'importe (`/admin/registers`, dont
     * la permission est la même). La preuve statique ci-dessous constate donc
     * ce que la preuve dynamique ne peut pas atteindre.
     */
    const actions = readSource("src/server/cash/register-actions.ts");

    expect(actions).toContain('resolveCashActor("cashRegisters")');

    const actor = readSource("src/server/cash/actor.ts");

    expect(actor).toContain('code: "forbidden"');
  });

  it("(d) refuse la création d'une caisse dont le nom est déjà pris", async () => {
    const admin = await login(ADMIN_PIN);

    const registersBefore = await prisma.register.count();
    const tracesBefore = await prisma.auditLog.count({
      where: { action: REGISTER_AUDIT_ACTIONS.REGISTER_CREATED },
    });

    /*
     * **Contrôle** : la création d'une caisse **est** tracée (`FCT-209`).
     * Sans ce contrôle, l'absence de trace après le refus ne prouverait rien :
     * elle pourrait être due à une absence de traçabilité, non à un refus
     * qui n'écrit pas.
     */
    const tracesOfProof = await prisma.auditLog.count({
      where: {
        action: REGISTER_AUDIT_ACTIONS.REGISTER_CREATED,
        details: { contains: TOKEN },
      },
    });

    expect(tracesOfProof).toBeGreaterThan(0);

    const action = await callAction(
      admin,
      "createRegisterAction",
      "/admin/registers",
      REGISTERS_BUNDLE,
      { name: TAKEN_REGISTER_NAME },
    );

    expect(action.status).toBe(200);
    expect(action.body).toMatch(/"code"\s*:\s*"register-name-taken"/);

    // **Aucune** caisse créée, **aucune** trace : le nom déjà pris est refusé.
    expect(await prisma.register.count()).toBe(registersBefore);
    expect(
      await prisma.register.count({ where: { name: TAKEN_REGISTER_NAME } }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({
        where: { action: REGISTER_AUDIT_ACTIONS.REGISTER_CREATED },
      }),
    ).toBe(tracesBefore);
  });

  it("(e) propose la clôture à l'aveugle du tiroir laissé ouvert par un autre caissier", async () => {
    /*
     * **Contrôle du cas** : l'`ADMIN` — le caissier de ce cas — ne porte
     * **aucun** shift ouvert. Le tiroir qu'il trouve appartient donc à un
     * **autre** caissier (le `MANAGER`).
     */
    const adminShift = await prisma.shift.findFirst({
      where: { cashierId: adminId, closedAt: null },
      select: { id: true },
    });

    expect(adminShift).toBeNull();

    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(
      `${BASE_URL}/pos/shift?register=${proofRegisterId}`,
    );

    expect(response.status).toBe(200);

    const text = visibleText(await response.text());

    // Le tiroir en attente de clôture est **annoncé**, nominativement.
    expect(text).toContain(PENDING_CLOSE);
    expect(text).toContain(managerName);

    /*
     * La **clôture à l'aveugle** est **proposée** — et non refusée : le
     * panneau de clôture est rendu à l'écran.
     */
    expect(text).toContain(BLIND_CLOSE_TITLE);

    /*
     * Ce n'est **pas** un refus de poste : le caissier ne porte aucun shift,
     * donc le refus « un seul shift ouvert à la fois » ne doit pas s'afficher.
     */
    expect(text).not.toContain(ALREADY_OPEN_REFUSAL);
  });

  it("(f) refuse un second shift du même caissier sur une autre caisse active", async () => {
    const manager = await login(MANAGER_PIN);

    const action = await callAction(
      manager,
      "openShiftAction",
      "/pos/shift",
      SHIFT_BUNDLE,
      { registerId: otherRegisterId, startingCash: "5000.00" },
    );

    expect(action.body).toMatch(/"code"\s*:\s*"cashier-shift-already-open"/);

    // **Aucun** shift créé sur la seconde caisse ; elle reste fermée.
    expect(
      await prisma.shift.count({ where: { registerId: otherRegisterId } }),
    ).toBe(0);

    const other = await prisma.register.findUnique({
      where: { id: otherRegisterId },
      select: { isOpen: true },
    });

    expect(other?.isOpen).toBe(false);

    // Le shift du `MANAGER` — son poste de travail — est **intact**.
    const own = await prisma.shift.findFirst({
      where: { id: proofShiftId },
      select: { closedAt: true, registerId: true },
    });

    expect(own?.closedAt).toBeNull();
    expect(own?.registerId).toBe(proofRegisterId);

    /*
     * Le **même** appel d'ouverture, mais sur la caisse **désactivée** : le
     * refus est `register-disabled` (`FCT-208`). L'appelant est ici l'`ADMIN`,
     * qui ne porte **aucun** shift ouvert : le refus ne peut donc pas venir
     * de la règle « un caissier = un shift ouvert » — il vient bien de l'état
     * de la caisse, relu **dans la transaction d'ouverture**.
     */
    const admin = await login(ADMIN_PIN);

    const disabledCall = await callAction(
      admin,
      "openShiftAction",
      "/pos/shift",
      SHIFT_BUNDLE,
      { registerId: disabledRegisterId, startingCash: "5000.00" },
    );

    expect(disabledCall.body).toMatch(/"code"\s*:\s*"register-disabled"/);

    // **Aucun** shift créé sur la caisse désactivée ; elle reste fermée.
    expect(
      await prisma.shift.count({ where: { registerId: disabledRegisterId } }),
    ).toBe(0);
  });
});
