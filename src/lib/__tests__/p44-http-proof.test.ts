import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { readActionId } from "@/lib/__tests__/action-id-reader";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { formatFCFA } from "@/lib/format";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P4.4` — `FCT-803`, `FCT-804`,
 * `FCT-805`, `SEC-01`, `SEC-04`, `RG-026`, `RG-029`, `I18N-03`, `NFR-03`,
 * `NFR-06`, `NFR-07`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) le journal d'audit répond **200** à l'`ADMIN` et au `MANAGER`, et
 *   **403** à un profil sans `management` (`D4`, `FCT-116`) ;
 * - (b) les **filtres** (utilisateur / action / période) **restringent**
 *   réellement la liste (`D6`) ;
 * - (c) l'**export CSV** produit un fichier dont le **contenu** correspond
 *   exactement aux filtres actifs (`D9`) ;
 * - (d) le journal est **non modifiable** : **0** écriture, **0**
 *   `update`/`delete` sur `AuditLog` (`D5`, `SEC-01`) ;
 * - (e) les **3 graphiques** sont présents dans le HTML rendu et leurs
 *   **données** sont correctes (`D3`, `D11`) ;
 * - (f) `/analytics/print` répond **200** et propose l'impression (`D10`) ;
 * - (g) la **fixture** elle-même est saine : le nom de la caisse de fixture
 *   ne contient **pas** le marqueur (auto-vérification anti-contamination).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P44_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P44_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p44-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P44_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P44_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

/** Code PIN du MANAGER du seed. */
const MANAGER_PIN = "1111";

/** Code PIN du CASHIER du seed. */
const CASHIER_PIN = "2222";

/**
 * Marqueur de l'**entrée de journal** de fixture.
 *
 * ## Le marqueur n'apparaît que dans l'entrée de journal
 *
 * Depuis `P13.4`, l'en-tête de l'application affiche en permanence le nom
 * de la **caisse courante** (badge « Caisse : … ») : ce nom figure donc dans
 * le **texte de toute page**, y compris hors de la liste du journal.
 *
 * Le marqueur est ainsi **strictement réservé** à l'entrée de journal
 * (`details: { marker: MARKER }`) : le **nom de la caisse de fixture** ne
 * doit **pas** le contenir (voir {@link FIXTURE_REGISTER_NAME}), sinon le
 * cas (b) — qui vérifie que la liste **filtrée** ne contient plus le
 * marqueur — porterait sur le **texte de la page** et non sur la liste.
 */
const MARKER = "Preuve HTTP P4.4";

/**
 * Nom de la **caisse de fixture**.
 *
 * ## Ce nom ne contient **volontairement pas** le {@link MARKER}
 *
 * Le nom de la caisse est affiché dans l'**en-tête** de l'application
 * (badge « Caisse : … », `P13.4`) : il est donc présent dans le texte de
 * **toutes** les pages. S'il contenait le marqueur, l'assertion
 * `not.toContain(MARKER)` du cas (b) échouerait **à tort** — le filtre
 * restreignant bien la liste, mais le marqueur restant lisible dans la
 * chrome de la page.
 *
 * Ce nom n'est utilisé **que** comme libellé : le nettoyage passe par
 * l'**identifiant** (`registerId`), la vente et le shift par le même
 * identifiant. Aucune assertion de la preuve ne porte sur ce libellé.
 */
const FIXTURE_REGISTER_NAME = "Caisse fixture audit P4.4";

/** Action d'annulation des fixtures. */
const FIXTURE_ACTION = "TICKET_ITEM_CANCELLED";

/** Numéro de reçu de la vente témoin. */
const PAID_INVOICE = "REC-P44-HTTP-PAID-0001";

/** Identifiant de la caisse créée par la preuve. */
let registerId = "";

/** Identifiant du shift créé par la preuve. */
let shiftId = "";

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
    callbackUrl: `${BASE_URL}/admin/audit`,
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
 * @param fields Champs du formulaire.
 * @returns Le corps et le type MIME.
 */
function multipart(fields: Readonly<Record<string, string>>): {
  body: Buffer;
  contentType: string;
} {
  const boundary = "----kwameproof0044";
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
 * Appelle une Server Action d'export du journal.
 *
 * @param session Session authentifiée.
 * @param fields Filtres transmis au serveur.
 * @returns Le statut et le corps brut de la réponse.
 */
async function callExportAction(
  session: Session,
  fields: Readonly<Record<string, string>>,
): Promise<{ status: number; body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}/admin/audit`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": readActionId(
        "exportAuditJournalCsvAction",
        ".next/server/app/(admin)/admin/audit/page.js",
      ),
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
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/g, " ");
}

/**
 * Décode les **entités HTML** usuelles.
 *
 * @param html Texte HTML.
 * @returns Le texte décodé.
 */
function decodeEntities(html: string): string {
  return html
    .replaceAll("&#x27;", "'")
    .replaceAll("&apos;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

/**
 * Convertit une date civile (`AAAA-MM-JJ`) en **minuit camerounais**.
 *
 * @param civil Date civile.
 * @returns L'instant correspondant.
 */
function civilToInstant(civil: string): Date {
  const year = Number(civil.slice(0, 4));
  const month = Number(civil.slice(5, 7));
  const day = Number(civil.slice(8, 10));

  return new Date(Date.UTC(year, month - 1, day) - 60 * 60_000);
}

/**
 * Renvoie le **premier jour du mois civil suivant**.
 *
 * @param civil Date civile.
 * @returns Le premier jour du mois suivant.
 */
function firstDayOfNextMonth(civil: string): string {
  const year = Number(civil.slice(0, 4));
  const month = Number(civil.slice(5, 7));

  if (month === 12) {
    return `${String(year + 1)}-01-01`;
  }

  return `${String(year)}-${String(month + 1).padStart(2, "0")}-01`;
}

describe.skipIf(!enabled)(
  "graphiques, exports et journal d'audit — preuve HTTP (P4.4)",
  () => {
    beforeAll(async () => {
      const admin = await prisma.user.findFirst({
        where: { role: "ADMIN" },
        select: { id: true },
      });

      const cashier = await prisma.user.findFirst({
        where: { role: "CASHIER" },
        select: { id: true },
      });

      if (admin === null || cashier === null) {
        throw new Error("ADMIN ou CASHIER du seed introuvable");
      }

      const register = await prisma.register.create({
        data: { name: FIXTURE_REGISTER_NAME, isOpen: false },
        select: { id: true },
      });

      registerId = register.id;

      const shift = await prisma.shift.create({
        data: {
          registerId,
          cashierId: admin.id,
          openedAt: new Date(),
          startingCash: new Prisma.Decimal("0.00"),
        },
        select: { id: true },
      });

      shiftId = shift.id;

      /*
       * La **vente témoin** du §14.8 : sous-total 11 900, remise 400, total
       * encaissé 11 500, coût de revient 10 250 — donc marge brute 1 650 et
       * marge nette 1 250 (`AC-12`). Elle est datée du **jour** : elle entre
       * dans le graphique d'évolution du chiffre d'affaires.
       */
      const products = await prisma.product.findMany({
        where: {
          name: { in: ["Riz Dinor 5kg", "Huile Palme 1L", "Lait Nido (boîte)"] },
        },
        select: { id: true, name: true, category: { select: { nameFr: true } } },
      });

      const riz = products.find((product) => product.name === "Riz Dinor 5kg");
      const huile = products.find(
        (product) => product.name === "Huile Palme 1L",
      );
      const nido = products.find(
        (product) => product.name === "Lait Nido (boîte)",
      );

      if (riz === undefined || huile === undefined || nido === undefined) {
        throw new Error("produits du seed introuvables");
      }

      const sale = await prisma.sale.create({
        data: {
          invoiceNo: PAID_INVOICE,
          registerId,
          shiftId,
          cashierId: admin.id,
          status: "PAID",
          soldAt: new Date(),
          subTotal: new Prisma.Decimal("11900.00"),
          discountAmount: new Prisma.Decimal("400.00"),
          totalAmount: new Prisma.Decimal("11500.00"),
          paymentMethod: "CASH",
          amountTendered: new Prisma.Decimal("15000.00"),
          changeGiven: new Prisma.Decimal("3500.00"),
        },
        select: { id: true },
      });

      await prisma.saleItem.createMany({
        data: [
          {
            saleId: sale.id,
            productId: riz.id,
            quantity: 2,
            unitCost: new Prisma.Decimal("3200.00"),
            unitPrice: new Prisma.Decimal("3800.00"),
            discount: new Prisma.Decimal("0.00"),
            totalPrice: new Prisma.Decimal("7600.00"),
            isWholesale: false,
            detailPriceAuthorized: false,
          },
          {
            saleId: sale.id,
            productId: huile.id,
            quantity: 1,
            unitCost: new Prisma.Decimal("950.00"),
            unitPrice: new Prisma.Decimal("1100.00"),
            discount: new Prisma.Decimal("0.00"),
            totalPrice: new Prisma.Decimal("1100.00"),
            isWholesale: false,
            detailPriceAuthorized: false,
          },
          {
            saleId: sale.id,
            productId: nido.id,
            quantity: 10,
            unitCost: new Prisma.Decimal("290.00"),
            unitPrice: new Prisma.Decimal("320.00"),
            discount: new Prisma.Decimal("0.00"),
            totalPrice: new Prisma.Decimal("3200.00"),
            isWholesale: true,
            detailPriceAuthorized: false,
          },
        ],
      });

      await prisma.paymentDetail.create({
        data: {
          saleId: sale.id,
          method: "CASH",
          amount: new Prisma.Decimal("11500.00"),
        },
      });

      /*
       * Une **entrée de journal** de fixture : elle porte un marqueur
       * reconnaissable, ce qui permet de vérifier que les filtres
       * restreignent **réellement** la liste.
       */
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: FIXTURE_ACTION,
          details: JSON.stringify({ marker: MARKER, outcome: "applied" }),
        },
      });
    });

    afterAll(async () => {
      await prisma.paymentDetail.deleteMany({
        where: { sale: { invoiceNo: PAID_INVOICE } },
      });
      await prisma.saleItem.deleteMany({
        where: { sale: { invoiceNo: PAID_INVOICE } },
      });
      await prisma.sale.deleteMany({ where: { invoiceNo: PAID_INVOICE } });

      /*
       * Le journal d'audit est **append-only** (`SEC-01`) : l'application ne
       * le modifie ni ne le supprime jamais. Un **test**, en revanche, doit
       * restituer la base à l'état qu'il a trouvé : l'entrée de fixture est
       * donc retirée (convention de nettoyage déjà suivie par les preuves des
       * sous-lots antérieurs).
       */
      await prisma.auditLog.deleteMany({
        where: { details: { contains: MARKER } },
      });

      await prisma.shift.deleteMany({ where: { id: shiftId } });
      await prisma.register.deleteMany({ where: { id: registerId } });

      await prisma.$disconnect();
    });

    it("(a) protège le journal : 200 pour ADMIN et MANAGER, 403 sinon (D4)", async () => {
      const admin = await login(ADMIN_PIN);
      const adminResponse = await admin.fetch(`${BASE_URL}/admin/audit`);

      expect(adminResponse.status).toBe(200);

      const adminText = decodeEntities(
        visibleText(await adminResponse.text()),
      );

      // L'écran porte la consultation **et** le rapport d'anomalies
      // (`SEC-04`, `D8`), ainsi que les exports (`D9`, `D13`).
      expect(adminText).toContain("Journal d'audit");
      expect(adminText).toContain("Entrées du journal");
      expect(adminText).toContain("Rapport hebdomadaire des anomalies");
      expect(adminText).toContain("Seuil d'alerte : 3 occurrences sur 7 jours.");
      expect(adminText).toContain("Exporter le journal filtré (CSV)");
      expect(adminText).toContain("Exporter le rapport d'anomalies (CSV)");

      // La lecture est **pure** : la page l'annonce et n'offre aucune
      // action de modification (`D5`).
      expect(adminText).toContain("Consultation en lecture seule");
      expect(adminText).not.toContain("Supprimer");
      expect(adminText).not.toContain("Modifier l'entrée");

      const manager = await login(MANAGER_PIN);
      const managerResponse = await manager.fetch(`${BASE_URL}/admin/audit`);

      expect(managerResponse.status).toBe(200);

      const cashier = await login(CASHIER_PIN);
      const cashierResponse = await cashier.fetch(`${BASE_URL}/admin/audit`);

      expect(cashierResponse.status).toBe(403);

      // La page de refus ne laisse **rien** fuir du journal.
      expect(decodeEntities(visibleText(await cashierResponse.text()))).not.toContain(
        "Entrées du journal",
      );
    });

    it("(b) restreint réellement la liste selon les filtres (D6)", async () => {
      const admin = await login(ADMIN_PIN);

      const unfiltered = await admin.fetch(`${BASE_URL}/admin/audit`);
      const unfilteredText = decodeEntities(visibleText(await unfiltered.text()));

      expect(unfilteredText).toContain(MARKER);

      // Filtre par **action** : l'entrée de fixture est conservée.
      const byAction = await admin.fetch(
        `${BASE_URL}/admin/audit?action=${FIXTURE_ACTION}`,
      );

      expect(byAction.status).toBe(200);
      expect(decodeEntities(visibleText(await byAction.text()))).toContain(MARKER);

      // Filtre par **action** inconnue : l'entrée disparaît.
      const byOtherAction = await admin.fetch(
        `${BASE_URL}/admin/audit?action=ACTION_INEXISTANTE`,
      );

      expect(byOtherAction.status).toBe(200);
      expect(
        decodeEntities(visibleText(await byOtherAction.text())),
      ).not.toContain(MARKER);

      // Filtre par **période** : une borne future exclut l'entrée.
      const byPeriod = await admin.fetch(
        `${BASE_URL}/admin/audit?from=2099-01-01&to=2099-12-31`,
      );

      expect(byPeriod.status).toBe(200);
      expect(
        decodeEntities(visibleText(await byPeriod.text())),
      ).not.toContain(MARKER);

      // Filtre par **utilisateur** : un autre utilisateur exclut l'entrée.
      const other = await prisma.user.findFirst({
        where: { role: "CASHIER" },
        select: { id: true },
      });

      expect(other).not.toBeNull();

      const byUser = await admin.fetch(
        `${BASE_URL}/admin/audit?user=${other?.id ?? ""}`,
      );

      expect(byUser.status).toBe(200);
      expect(decodeEntities(visibleText(await byUser.text()))).not.toContain(
        MARKER,
      );
    });

    it("(c) exporte un CSV conforme aux filtres actifs (D9)", async () => {
      const admin = await login(ADMIN_PIN);

      const action = await callExportAction(admin, {
        action: FIXTURE_ACTION,
      });

      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":true');
      expect(action.body).toContain("kwame-journal-audit-");

      // Le contenu du fichier produit **correspond** aux filtres : l'entrée
      // de fixture y figure, et une action sans fixture n'y figure pas.
      expect(action.body).toContain(MARKER);
      expect(action.body).toContain(FIXTURE_ACTION);

      const filtered = await callExportAction(admin, {
        action: "ACTION_INEXISTANTE",
      });

      expect(filtered.status).toBe(200);
      expect(filtered.body).not.toContain(MARKER);
    });

    it("(d) n'écrit rien : le journal est inaltérable (D5, SEC-01)", async () => {
      const before = await prisma.auditLog.count();

      const admin = await login(ADMIN_PIN);

      await admin.fetch(`${BASE_URL}/admin/audit`);
      await admin.fetch(`${BASE_URL}/admin/audit?action=${FIXTURE_ACTION}`);
      await callExportAction(admin, { action: FIXTURE_ACTION });

      const after = await prisma.auditLog.count();

      expect(after).toBe(before);
    });

    it("(e) affiche les 3 graphiques et leurs données (FCT-803, D3, D11)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/analytics`);

      expect(response.status).toBe(200);

      const text = decodeEntities(visibleText(await response.text()));

      // Les **trois** graphiques du livrable 4.9 sont présents…
      expect(text).toContain("Évolution du chiffre d'affaires");
      expect(text).toContain("Répartition des paiements");
      expect(text).toContain("Marges par catégorie");

      // … avec leur **libellé accessible** (`D11`).
      expect(text).toContain("Courbe du chiffre d'affaires quotidien");
      expect(text).toContain("Répartition des paiements par mode de paiement");
      expect(text).toContain("Histogramme des marges par catégorie");

      /*
       * Les **données** sont correctes : le **meilleur jour** de la série
       * journalière est calculé en base, indépendamment du code testé.
       */
      const today = cameroonBusinessDate();
      const monthStart = civilToInstant(`${today.slice(0, 7)}-01`);
      const monthEnd = civilToInstant(firstDayOfNextMonth(today));

      const sales = await prisma.sale.findMany({
        where: {
          status: "PAID",
          soldAt: { gte: monthStart, lt: monthEnd },
        },
        select: { soldAt: true, totalAmount: true },
      });

      const byDay = new Map<string, number>();

      for (const sale of sales) {
        if (sale.soldAt === null) {
          continue;
        }

        // La date **civile camerounaise** (UTC+1), calculée
        // indépendamment du code testé.
        const day = new Date(sale.soldAt.getTime() + 60 * 60_000)
          .toISOString()
          .slice(0, 10);
        const cents = Number(sale.totalAmount.toFixed(2)) * 100;

        byDay.set(day, (byDay.get(day) ?? 0) + cents);
      }

      let peakDay = "";
      let peakCents = 0;

      for (const [day, cents] of byDay.entries()) {
        if (cents > peakCents) {
          peakDay = day;
          peakCents = cents;
        }
      }

      expect(peakDay).not.toBe("");

      const expectedPeak = formatFCFA((peakCents / 100).toFixed(2));

      expect(text).toContain(`meilleur jour ${peakDay} (${expectedPeak})`);

      /*
       * La **répartition des paiements** reprend les montants du mois : le
       * graphique et la carte affichent les **mêmes** chiffres (`D16`).
       *
       * Le calcul est fait **en base**, avec le repli documenté : une vente
       * payée **sans** détail de paiement est comptée sur son mode
       * principal.
       */
      const paymentRows = await prisma.paymentDetail.findMany({
        where: {
          sale: {
            status: "PAID",
            soldAt: { gte: monthStart, lt: monthEnd },
          },
        },
        select: { method: true, amount: true },
      });

      const salesWithoutDetails = await prisma.sale.findMany({
        where: {
          status: "PAID",
          soldAt: { gte: monthStart, lt: monthEnd },
          payments: { none: {} },
        },
        select: { paymentMethod: true, totalAmount: true },
      });

      const cashCents = paymentRows
        .filter((row) => row.method === "CASH")
        .reduce(
          (total, row) => total + Number(row.amount.toFixed(2)) * 100,
          0,
        );

      const fallbackCashCents = salesWithoutDetails
        .filter((sale) => sale.paymentMethod === "CASH")
        .reduce(
          (total, sale) => total + Number(sale.totalAmount.toFixed(2)) * 100,
          0,
        );

      const expectedCash = formatFCFA(
        ((cashCents + fallbackCashCents) / 100).toFixed(2),
      );

      expect(text).toContain(`Espèces : ${expectedCash}`);
    });

    it("(f) propose la vue d'impression du rapport (FCT-804, D10)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/analytics/print`);

      expect(response.status).toBe(200);

      const text = decodeEntities(visibleText(await response.text()));

      expect(text).toContain("Rapport du tableau de bord");
      expect(text).toContain("Imprimer");
      expect(text).toContain("Seuil de rentabilité");
      expect(text).toContain("Bénéfice net");

      // La vue d'impression est **réservée** aux profils porteur de `reports`.
      const cashier = await login(CASHIER_PIN);
      const cashierResponse = await cashier.fetch(`${BASE_URL}/analytics/print`);

      expect(cashierResponse.status).toBe(403);
    });

    it("(g) garde-fou de fixture : le nom de la caisse ne contient pas le marqueur", async () => {
      /*
       * **Auto-vérification de la fixture** (et non un relâchement) :
       * depuis `P13.4`, l'en-tête affiche en permanence le nom de la
       * **caisse courante** (badge « Caisse : … »). Ce nom est donc présent
       * dans le texte de **toutes** les pages.
       *
       * Si le nom de la caisse de fixture contenait le marqueur, le cas
       * (b) — qui vérifie que la liste **filtrée** ne contient plus le
       * marqueur — porterait sur le **texte de la page** et non sur la
       * liste : la preuve serait **faussement rouge**, alors que le filtre
       * restreint bien la liste.
       *
       * Le nom **persisté** est vérifié (c'est lui que l'en-tête rend) ;
       * la constante de fixture l'est aussi, afin que la régression soit
       * détectée à la source.
       */
      const register = await prisma.register.findUnique({
        where: { id: registerId },
        select: { name: true },
      });

      const persistedName = register?.name ?? "";

      expect(
        persistedName.includes(MARKER) ||
          FIXTURE_REGISTER_NAME.includes(MARKER),
        "le nom de la caisse de fixture ne doit pas contenir le marqueur : le badge de l'en-tête rendrait la preuve faussement rouge",
      ).toBe(false);
    });
  },
);
