import "dotenv/config";

import { Prisma, TicketStatus } from "@prisma/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import type { ManagerAuthorizationScope } from "@/lib/manager-authorization";
import { buildCartFromSuspendedTicket } from "@/lib/pos-cart";
import type { TicketLineInput } from "@/lib/pos-ticket";
import {
  requestManagerAuthorization,
  signManagerAuthorization,
} from "@/server/sales/manager-authorization";
import { loadResumedTicket, suspendTicket } from "@/server/sales/tickets";

/**
 * Tests du **service** du retour au prix de détail autorisé — sous-lot
 * `P3.4 bis` (`RG-008` dernière clause, `FCT-309`, `SEC-01`, `B4`, `B5`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Il écrit (suspensions) et **nettoie** tout ce qu'il a créé :
 * la base reste dans son état initial.
 */

/** Code-barres du lait Nido du seed (prix de gros dès 10 boîtes). */
const LAIT_BARCODE = "6134001234503";

/** Code PIN du MANAGER du seed (porteur de `discounts` et `management`). */
const MANAGER_PIN = "1111";

/** Nom de la caisse créée par le test. */
const REGISTER_NAME = "Caisse de test P3.4 bis";

/** Identifiant de la caisse créée par le test. */
let registerId = "";

/** Identifiant du shift ouvert créé par le test. */
let shiftId = "";

/**
 * Auteur des opérations du test — un `CASHIER` du seed.
 */
const actor = {
  id: "",
  name: "Jean Bikoi",
  capabilities: ["checkout", "debts"] as const,
};

/**
 * Émet une autorisation du PIN Manager avec le PIN du MANAGER du seed.
 *
 * @param scope Périmètre demandé.
 * @param reason Motif de l'action sensible.
 * @param line Ligne visée (`RG-008`).
 * @returns Le jeton signé, ou `null` si l'émission a échoué.
 */
async function issueToken(
  scope: ManagerAuthorizationScope,
  reason: string,
  line?: { readonly productId: string; readonly quantityMilli: number },
): Promise<string | null> {
  const result = await requestManagerAuthorization({
    pin: MANAGER_PIN,
    scope,
    reason,
    ...(line === undefined ? {} : { line }),
  });

  return result.ok ? result.token : null;
}

/**
 * Lit un produit du catalogue par son code-barres.
 *
 * @param barcode Code-barres du produit.
 * @returns L'identifiant du produit.
 */
async function productId(barcode: string): Promise<string> {
  const product = await prisma.product.findUnique({
    where: { barcode },
    select: { id: true },
  });

  if (product === null) {
    throw new Error(`produit ${barcode} introuvable`);
  }

  return product.id;
}

/**
 * Construit une ligne de panier transmise au serveur.
 *
 * @param productId_ Produit de la ligne.
 * @param quantityMilli Quantité en milli-unités.
 * @param authorization Autorisation de retour au prix de détail (`RG-008`).
 * @returns La ligne transmise.
 */
function line(
  productId_: string,
  quantityMilli: number,
  authorization?: { readonly token: string; readonly reason: string },
): TicketLineInput {
  return {
    productId: productId_,
    quantityMilli,
    discountCents: 0,
    note: "",
    ...(authorization === undefined ? {} : { detailPriceAuthorization: authorization }),
  };
}

describe("retour au prix de détail autorisé — service (RG-008, B4, B5)", () => {
  beforeAll(async () => {
    const cashier = await prisma.user.findFirst({
      where: { role: "CASHIER" },
      select: { id: true, name: true },
    });

    if (cashier === null) {
      throw new Error("caissier du seed introuvable");
    }

    actor.id = cashier.id;
    actor.name = cashier.name;

    const register = await prisma.register.create({
      data: { name: REGISTER_NAME, isOpen: true },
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

  /*
   * Chaque test **efface** ses propres tickets : la base ne conserve donc
   * presque jamais de ligne de vente pendant l'exécution des autres fichiers
   * de test, qui comptent les lignes du panier pour vérifier l'**absence**
   * d'écriture (rollback). La fenêtre de concurrence est ainsi réduite au
   * strict nécessaire.
   */
  afterEach(async () => {
    await prisma.sale.deleteMany({
      where: { shiftId, ticketName: { startsWith: "Preuve" } },
    });
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("applique le prix de gros automatique sans autorisation", async () => {
    const lait = await productId(LAIT_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Preuve sans autorisation",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 10_000)],
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    const sale = await prisma.sale.findUnique({
      where: { id: result.data.saleId },
      include: { items: true },
    });

    expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("320.00");
    expect(sale?.items[0]?.isWholesale).toBe(true);
  });

  it("honore la dérogation autorisée et la trace (RG-008, B4, B5)", async () => {
    const lait = await productId(LAIT_BARCODE);
    const reason = "Accord commercial exceptionnel";

    const token = await issueToken("DETAIL_PRICE", reason, {
      productId: lait,
      quantityMilli: 10_000,
    });

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Preuve dérogation autorisée",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 10_000, { token, reason })],
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    const sale = await prisma.sale.findUnique({
      where: { id: result.data.saleId },
      include: { items: true },
    });

    // La ligne est enregistrée au **prix de détail**, et l'indicateur figé
    // reste **cohérent** avec le prix appliqué (`CDC v2.10`).
    expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("350.00");
    expect(sale?.items[0]?.isWholesale).toBe(false);
    expect(sale?.totalAmount.toFixed(2)).toBe("3500.00");

    // La trace porte le **motif signé** et le responsable (`SEC-01`).
    const audit = await prisma.auditLog.findFirst({
      where: {
        action: "LINE_DETAIL_PRICE_AUTHORIZED",
        details: { contains: result.data.saleId },
      },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.details).toContain(reason);
    expect(audit?.details).toContain('"unitPrice":"350"');
    expect(audit?.details).toContain('"wholesalePrice":"320"');
    expect(audit?.details).not.toContain(MANAGER_PIN);
  });

  it("re-tarifie la ligne au prix de gros quand le jeton est invalide (B4)", async () => {
    const lait = await productId(LAIT_BARCODE);
    const reason = "Essai refusé";

    const forged = signManagerAuthorization(
      {
        sub: "utilisateur-fantome",
        scope: "DETAIL_PRICE",
        jti: "jti-forge",
        exp: 4_102_444_800,
        reason,
        line: { productId: lait, quantityMilli: 10_000 },
      },
      "secret-qui-na-pas-emis-le-jeton",
    );

    const wrongScope = await issueToken("DISCOUNT", reason);

    const candidates: readonly { readonly label: string; readonly token: string }[] =
      [
        { label: "forgé", token: forged },
        ...(wrongScope === null ? [] : [{ label: "mauvais périmètre", token: wrongScope }]),
      ];

    for (const candidate of candidates) {
      const result = await suspendTicket(actor, {
        shiftId,
        ticketName: `Preuve jeton ${candidate.label}`,
        customerId: null,
        sourceSaleId: null,
        lines: [line(lait, 10_000, { token: candidate.token, reason })],
      });

      // La suspension **aboutit** : la dérogation invalide ne fait pas
      // échouer l'opération (`B4`).
      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      const sale = await prisma.sale.findUnique({
        where: { id: result.data.saleId },
        include: { items: true },
      });

      // La ligne est re-tarifiée normalement, sans plantage.
      expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("320.00");
      expect(sale?.items[0]?.isWholesale).toBe(true);
    }
  });

  it("re-tarifie la ligne quand la quantité ne correspond plus (B3)", async () => {
    const lait = await productId(LAIT_BARCODE);
    const reason = "Quantité modifiée après validation";

    const token = await issueToken("DETAIL_PRICE", reason, {
      productId: lait,
      quantityMilli: 10_000,
    });

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    // La ligne est transmise avec une **autre** quantité que celle
    // autorisée : la dérogation ne s'y applique pas.
    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Preuve quantité modifiée",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 12_000, { token, reason })],
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    const sale = await prisma.sale.findUnique({
      where: { id: result.data.saleId },
      include: { items: true },
    });

    expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("320.00");
    expect(sale?.items[0]?.isWholesale).toBe(true);
  });

  it("refuse un jeton rejoué : la dérogation ne s'applique qu'une fois", async () => {
    const lait = await productId(LAIT_BARCODE);
    const reason = "Tentative de rejeu";

    const token = await issueToken("DETAIL_PRICE", reason, {
      productId: lait,
      quantityMilli: 10_000,
    });

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const first = await suspendTicket(actor, {
      shiftId,
      ticketName: "Preuve rejeu — premier usage",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 10_000, { token, reason })],
    });

    expect(first.ok).toBe(true);

    const second = await suspendTicket(actor, {
      shiftId,
      ticketName: "Preuve rejeu — second usage",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 10_000, { token, reason })],
    });

    expect(second.ok).toBe(true);

    if (!second.ok || second.data === null) {
      return;
    }

    const sale = await prisma.sale.findUnique({
      where: { id: second.data.saleId },
      include: { items: true },
    });

    // Le jeton est **consommé** : la seconde suspension retombe sur le prix
    // de gros automatique.
    expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("320.00");
    expect(sale?.items[0]?.isWholesale).toBe(true);
  });

  it("n'a créé aucune vente encaissée, aucun mouvement, aucun paiement", async () => {
    expect(
      await prisma.sale.count({ where: { shiftId, status: TicketStatus.PAID } }),
    ).toBe(0);

    expect(
      await prisma.stockMovement.count({ where: { sale: { shiftId } } }),
    ).toBe(0);

    expect(
      await prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
    ).toBe(0);
  });

  it("fige l'indicateur « prix détail autorisé » à la suspension (CDC v2.13)", async () => {
    const lait = await productId(LAIT_BARCODE);
    const reason = "Accord commercial exceptionnel";

    const token = await issueToken("DETAIL_PRICE", reason, {
      productId: lait,
      quantityMilli: 10_000,
    });

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const derogated = await suspendTicket(actor, {
      shiftId,
      ticketName: "Preuve indicateur figé — ligne dérogée",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 10_000, { token, reason })],
    });

    expect(derogated.ok).toBe(true);

    if (!derogated.ok || derogated.data === null) {
      return;
    }

    const derogatedSale = await prisma.sale.findUnique({
      where: { id: derogated.data.saleId },
      include: { items: true },
    });

    // L'indicateur est **figé** : la ligne dérogée le porte, et elle ne
    // porte **jamais** l'indicateur « prix de gros » (les deux sont
    // exclusifs).
    expect(derogatedSale?.items[0]?.detailPriceAuthorized).toBe(true);
    expect(derogatedSale?.items[0]?.isWholesale).toBe(false);
    expect(derogatedSale?.items[0]?.unitPrice.toFixed(2)).toBe("350.00");

    // Une ligne **non dérogée** porte l'indicateur à `false`.
    const plain = await suspendTicket(actor, {
      shiftId,
      ticketName: "Preuve indicateur figé — ligne ordinaire",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 10_000)],
    });

    expect(plain.ok).toBe(true);

    if (!plain.ok || plain.data === null) {
      return;
    }

    const plainSale = await prisma.sale.findUnique({
      where: { id: plain.data.saleId },
      include: { items: true },
    });

    expect(plainSale?.items[0]?.detailPriceAuthorized).toBe(false);
    expect(plainSale?.items[0]?.isWholesale).toBe(true);
  });

  it("restitue la dérogation et son responsable à la reprise (CDC v2.13)", async () => {
    const lait = await productId(LAIT_BARCODE);
    const reason = "Accord commercial exceptionnel";

    const token = await issueToken("DETAIL_PRICE", reason, {
      productId: lait,
      quantityMilli: 10_000,
    });

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const suspended = await suspendTicket(actor, {
      shiftId,
      ticketName: "Preuve reprise — ligne dérogée",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 10_000, { token, reason })],
    });

    expect(suspended.ok).toBe(true);

    if (!suspended.ok || suspended.data === null) {
      return;
    }

    const resumed = await loadResumedTicket(suspended.data.saleId);

    expect(resumed.ok).toBe(true);

    if (!resumed.ok || resumed.data === null) {
      return;
    }

    const resumedLine = resumed.data.lines[0];

    // La ligne dérogée reste **identifiable** après la reprise, et le
    // responsable est **nommé**.
    expect(resumedLine?.isDetailPriceAuthorized).toBe(true);
    expect(resumedLine?.isWholesale).toBe(false);
    expect(resumedLine?.unitPrice).toBe("350");
    expect(resumedLine?.detailPriceManagerName).not.toBe("");
    expect(resumedLine?.detailPriceReason).toBe(reason);

    // Le panier restitué porte la dérogation : le badge « Prix détail
    // appliqué (autorisé) » est donc restitué dans le panier.
    const cart = buildCartFromSuspendedTicket(resumed.data);
    const cartLine = cart.lines[0];

    expect(cartLine?.detailPriceAuthorization).not.toBeNull();
    expect(cartLine?.detailPriceAuthorization?.managerName).toBe(
      resumedLine?.detailPriceManagerName,
    );
    expect(cartLine?.unitPriceCents).toBe(35_000);
    expect(cartLine?.isWholesale).toBe(false);
  });

  it("conserve la dérogation quand le ticket repris est re-suspendu", async () => {
    const lait = await productId(LAIT_BARCODE);
    const reason = "Accord commercial exceptionnel";

    const token = await issueToken("DETAIL_PRICE", reason, {
      productId: lait,
      quantityMilli: 10_000,
    });

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const suspended = await suspendTicket(actor, {
      shiftId,
      ticketName: "Preuve re-suspension — ligne dérogée",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 10_000, { token, reason })],
    });

    expect(suspended.ok).toBe(true);

    if (!suspended.ok || suspended.data === null) {
      return;
    }

    /*
     * Le ticket repris est réécrit **sans** nouvelle validation du PIN
     * Manager : la dérogation **survit** au ticket (`CDC v2.13`), et la
     * ligne reste au prix de détail.
     */
    const rewritten = await suspendTicket(actor, {
      shiftId,
      ticketName: "Preuve re-suspension — ligne dérogée",
      customerId: null,
      sourceSaleId: suspended.data.saleId,
      lines: [line(lait, 10_000)],
    });

    expect(rewritten.ok).toBe(true);

    if (!rewritten.ok || rewritten.data === null) {
      return;
    }

    const sale = await prisma.sale.findUnique({
      where: { id: rewritten.data.saleId },
      include: { items: true },
    });

    expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("350.00");
    expect(sale?.items[0]?.isWholesale).toBe(false);
    expect(sale?.items[0]?.detailPriceAuthorized).toBe(true);

    // La trace de la dérogation est **reconstituable** : elle porte toujours
    // le motif signé et le responsable, et elle consigne le fait que la
    // ligne est figée comme dérogée.
    const audit = await prisma.auditLog.findFirst({
      where: {
        action: "LINE_DETAIL_PRICE_AUTHORIZED",
        details: { contains: sale?.id ?? "" },
      },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.details).toContain(reason);
    expect(audit?.details).toContain('"detailPriceAuthorized":"true"');
    expect(audit?.details).not.toContain(MANAGER_PIN);
  });
});
