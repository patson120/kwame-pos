import "dotenv/config";

import { Prisma, TicketStatus } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import type { ManagerAuthorizationScope } from "@/lib/manager-authorization";
import type { TicketLineInput } from "@/lib/pos-ticket";
import { buildManagerAuthorizationPayload } from "@/lib/manager-authorization";
import {
  requestManagerAuthorization,
  signManagerAuthorization,
} from "@/server/sales/manager-authorization";
import { cancelSuspendedTicketItem } from "@/server/sales/ticket-items";
import {
  loadResumedTicket,
  mergeSuspendedTickets,
  suspendTicket,
} from "@/server/sales/tickets";

/**
 * Tests du **service** du PIN Manager, des remises autorisées et de
 * l'annulation d'un article — sous-lot `P3.4` (`RG-009`, `RG-010`,
 * `FCT-308`, `SEC-01`, `SEC-02`, `NFR-06`, `A1`, `A5`, `A6`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Il écrit (suspensions, annulations) et **nettoie** tout ce
 * qu'il a créé : la base reste dans son état initial.
 */

/** Code-barres du lait Nido du seed (prix de gros dès 10 boîtes). */
const LAIT_BARCODE = "6134001234503";

/** Code-barres du riz Dinor du seed (aucun prix de gros). */
const RIZ_BARCODE = "6134001234501";

/** Code PIN du MANAGER du seed (porteur de `discounts` et `management`). */
const MANAGER_PIN = "1111";

/** Nom de la caisse créée par le test. */
const REGISTER_NAME = "Caisse de test P3.4";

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
 * @returns Le jeton signé, ou `null` si l'émission a échoué.
 */
async function issueToken(
  scope: ManagerAuthorizationScope,
  reason: string,
): Promise<string | null> {
  const result = await requestManagerAuthorization({
    pin: MANAGER_PIN,
    scope,
    reason,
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
 * @param discountCents Remise effective en centimes.
 * @returns La ligne transmise.
 */
function line(
  productId_: string,
  quantityMilli: number,
  discountCents = 0,
): TicketLineInput {
  return { productId: productId_, quantityMilli, discountCents, note: "" };
}

describe("PIN Manager — émission et usage unique (A1, A2)", () => {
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

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("émet un jeton signé pour un responsable porteur de permission", async () => {
    const result = await requestManagerAuthorization({
      pin: MANAGER_PIN,
      scope: "DISCOUNT",
      reason: "Client fidèle",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.token.split(".")).toHaveLength(3);
    expect(result.managerName).not.toBe("");
    expect(result.expiresAt).not.toBe("");
  });

  it("refuse un PIN de caissier, sans distinguer le motif du refus", async () => {
    const result = await requestManagerAuthorization({
      pin: "2222",
      scope: "DISCOUNT",
      reason: "Client fidèle",
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    // Le refus est **générique** : rien ne distingue un PIN inconnu d'un
    // compte sans permission (`A2`).
    expect(result.code).toBe("manager-pin-invalid");
  });

  it("refuse un PIN mal formé", async () => {
    const result = await requestManagerAuthorization({
      pin: "12",
      scope: "DISCOUNT",
      reason: "Client fidèle",
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("invalid-pin-format");
  });

  it("exige un motif", async () => {
    const result = await requestManagerAuthorization({
      pin: MANAGER_PIN,
      scope: "DISCOUNT",
      reason: "   ",
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("reason-required");
  });
});

describe("remise de ligne au-delà de 10 % (RG-009, A5)", () => {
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

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("refuse la suspension d'une remise supérieure à 10 % sans autorisation", async () => {
    const lait = await productId(LAIT_BARCODE);

    // 1 boîte au prix de détail : 35 000 centimes. 5 250 = 15 %.
    const refused = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket remise excessive",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000, 5_250)],
    });

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("discount-requires-pin");

    // Rien n'a été écrit.
    expect(await prisma.sale.count({ where: { shiftId } })).toBe(0);
  });

  it("accepte la remise avec une autorisation valide et la trace", async () => {
    const lait = await productId(LAIT_BARCODE);
    const token = await issueToken("DISCOUNT", "Client fidèle");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket remise autorisée",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000, 5_250)],
      managerAuthorizations: [{ token, reason: "Client fidèle" }],
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    const sale = await prisma.sale.findUnique({
      where: { id: result.data.saleId },
      include: { items: true },
    });

    expect(sale?.status).toBe(TicketStatus.OPEN);
    expect(sale?.items[0]?.discount.toFixed(2)).toBe("52.50");
    expect(sale?.totalAmount.toFixed(2)).toBe("297.50");

    // La trace porte le **motif** et le **responsable** (`SEC-01`).
    const audit = await prisma.auditLog.findFirst({
      where: { action: "LINE_DISCOUNT_AUTHORIZED" },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.userId).toBe(actor.id);
    expect(audit?.details).toContain("Client fidèle");
    expect(audit?.details).toContain("Lait Nido (boîte)");
    // Ni le PIN ni son hachage ne figurent dans la trace (`SEC-01`).
    expect(audit?.details).not.toContain(MANAGER_PIN);
  });

  it("consomme l'autorisation : un jeton déjà utilisé est refusé", async () => {
    const lait = await productId(LAIT_BARCODE);
    const token = await issueToken("DISCOUNT", "Second essai");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const first = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket remise autorisée (usage 1)",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000, 5_250)],
      managerAuthorizations: [{ token, reason: "Second essai" }],
    });

    expect(first.ok).toBe(true);

    const replay = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket remise autorisée (usage 2)",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000, 5_250)],
      managerAuthorizations: [{ token, reason: "Second essai" }],
    });

    expect(replay.ok).toBe(false);

    if (replay.ok) {
      return;
    }

    expect(replay.code).toBe("discount-requires-pin");
  });

  it("refuse une autorisation de mauvais périmètre", async () => {
    const lait = await productId(LAIT_BARCODE);
    const token = await issueToken("CANCEL_ITEM", "Mauvais périmètre");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const refused = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket mauvais périmètre",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000, 5_250)],
      managerAuthorizations: [{ token, reason: "Mauvais périmètre" }],
    });

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("discount-requires-pin");
  });

  it("refuse une autorisation forgée", async () => {
    const lait = await productId(LAIT_BARCODE);

    const forged = signManagerAuthorization(
      buildManagerAuthorizationPayload({
        sub: actor.id,
        scope: "DISCOUNT",
        jti: "jti-forge",
        exp: 4_102_444_800,
        reason: "Forge",
      }),
      "secret-qui-na-pas-emis-le-jeton",
    );

    const refused = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket jeton forgé",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000, 5_250)],
      managerAuthorizations: [{ token: forged, reason: "Forge" }],
    });

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("discount-requires-pin");
  });
});

describe("remise globale du ticket (FCT-308, A4)", () => {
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

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("applique une remise globale sous 10 % sans autorisation et la conserve", async () => {
    const lait = await productId(LAIT_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket remise globale",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000)],
      ticketDiscountCents: 3_000,
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    expect(result.data.discountAmount).toBe("30");
    expect(result.data.totalAmount).toBe("320");

    const sale = await prisma.sale.findUnique({
      where: { id: result.data.saleId },
      select: { discountAmount: true, totalAmount: true },
    });

    expect(sale?.discountAmount.toFixed(2)).toBe("30.00");
    expect(sale?.totalAmount.toFixed(2)).toBe("320.00");

    // La reprise restitue la remise globale (`RG-013`, `FCT-308`).
    const resumed = await loadResumedTicket(result.data.saleId);

    expect(resumed.ok).toBe(true);

    if (!resumed.ok || resumed.data === null) {
      return;
    }

    expect(resumed.data.ticketDiscountAmount).toBe("30");
  });

  it("refuse une remise globale supérieure à 10 % sans autorisation", async () => {
    const lait = await productId(LAIT_BARCODE);

    const refused = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket remise globale excessive",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000)],
      ticketDiscountCents: 5_250,
    });

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("discount-requires-pin");
  });

  it("accepte la remise globale avec une autorisation et la trace", async () => {
    const lait = await productId(LAIT_BARCODE);
    const token = await issueToken("DISCOUNT", "Geste commercial exceptionnel");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket remise globale autorisée",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000)],
      ticketDiscountCents: 5_250,
      managerAuthorizations: [{ token, reason: "Geste commercial exceptionnel" }],
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    expect(result.data.discountAmount).toBe("52.5");
    expect(result.data.totalAmount).toBe("297.5");

    const audit = await prisma.auditLog.findFirst({
      where: { action: "TICKET_DISCOUNT_APPLIED" },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.details).toContain("Geste commercial exceptionnel");
  });
});

describe("annulation d'un article d'un ticket suspendu (RG-010, A6)", () => {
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

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  /**
   * Suspend un ticket de deux lignes, en vue d'une annulation.
   *
   * @returns L'identifiant du ticket suspendu.
   */
  async function suspendTwoLines(): Promise<string> {
    const lait = await productId(LAIT_BARCODE);
    const riz = await productId(RIZ_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket à annuler",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000), line(riz, 1_000)],
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      throw new Error("suspension impossible");
    }

    return result.data.saleId;
  }

  it("annule l'article, recalcule les totaux et trace l'opération", async () => {
    const saleId = await suspendTwoLines();
    const lait = await productId(LAIT_BARCODE);
    const token = await issueToken("CANCEL_ITEM", "Article incorrectement saisi");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const result = await cancelSuspendedTicketItem(
      { id: actor.id, name: actor.name },
      {
        saleId,
        productId: lait,
        reason: "Article incorrectement saisi",
        token,
      },
    );

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    expect(result.data.removedLines).toBe(1);
    expect(result.data.removedAmount).toBe("350");
    expect(result.data.subTotal).toBe("3800");
    expect(result.data.totalAmount).toBe("3800");

    const sale = await prisma.sale.findUnique({
      where: { id: saleId },
      include: { items: true },
    });

    // La ligne annulée a disparu, l'autre subsiste.
    expect(sale?.items).toHaveLength(1);
    expect(sale?.items[0]?.productId).not.toBe(lait);
    expect(sale?.totalAmount.toFixed(2)).toBe("3800.00");

    // La trace porte le **motif** et le responsable (`SEC-01`, `NFR-06`).
    const audit = await prisma.auditLog.findFirst({
      where: { action: "TICKET_ITEM_CANCELLED" },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.userId).toBe(actor.id);
    expect(audit?.details).toContain("Article incorrectement saisi");
    expect(audit?.details).not.toContain(MANAGER_PIN);
  });

  it("refuse l'annulation sans autorisation du PIN Manager", async () => {
    const saleId = await suspendTwoLines();
    const lait = await productId(LAIT_BARCODE);

    const refused = await cancelSuspendedTicketItem(
      { id: actor.id, name: actor.name },
      {
        saleId,
        productId: lait,
        reason: "Sans autorisation",
        token: "jeton-absent",
      },
    );

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("manager-authorization-invalid");

    // La ligne est toujours là.
    const sale = await prisma.sale.findUnique({
      where: { id: saleId },
      include: { items: true },
    });

    expect(sale?.items).toHaveLength(2);
  });

  it("refuse l'annulation lorsque le motif reçu diffère du motif signé (E1)", async () => {
    const saleId = await suspendTwoLines();
    const lait = await productId(LAIT_BARCODE);
    const token = await issueToken("CANCEL_ITEM", "Motif A");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const auditsBefore = await prisma.auditLog.count({
      where: { action: "TICKET_ITEM_CANCELLED", details: { contains: saleId } },
    });

    // Le jeton a été émis avec le motif « Motif A » : l'action sensible est
    // présentée avec un **autre** motif.
    const refused = await cancelSuspendedTicketItem(
      { id: actor.id, name: actor.name },
      {
        saleId,
        productId: lait,
        reason: "Motif B",
        token,
      },
    );

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("manager-authorization-invalid");

    // **Aucune écriture** : la ligne est toujours là, et aucune trace
    // d'annulation n'a été écrite (`SEC-01`, `E1`).
    const sale = await prisma.sale.findUnique({
      where: { id: saleId },
      include: { items: true },
    });

    expect(sale?.items).toHaveLength(2);

    expect(
      await prisma.auditLog.count({
        where: {
          action: "TICKET_ITEM_CANCELLED",
          details: { contains: saleId },
        },
      }),
    ).toBe(auditsBefore);

    // Le jeton n'a **pas** été consommé par le refus : il reste utilisable
    // avec le motif qu'il a scellé (le système échoue du côté sûr).
    const accepted = await cancelSuspendedTicketItem(
      { id: actor.id, name: actor.name },
      {
        saleId,
        productId: lait,
        reason: "Motif A",
        token,
      },
    );

    expect(accepted.ok).toBe(true);

    // La trace porte le **motif signé** (`E1`).
    const audit = await prisma.auditLog.findFirst({
      where: { action: "TICKET_ITEM_CANCELLED", details: { contains: saleId } },
      orderBy: { createdAt: "desc" },
    });

    expect(audit?.details).toContain("Motif A");
    expect(audit?.details).not.toContain("Motif B");
  });

  it("refuse l'annulation sans motif", async () => {
    const saleId = await suspendTwoLines();
    const lait = await productId(LAIT_BARCODE);
    const token = await issueToken("CANCEL_ITEM", "Motif");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const refused = await cancelSuspendedTicketItem(
      { id: actor.id, name: actor.name },
      {
        saleId,
        productId: lait,
        reason: "   ",
        token,
      },
    );

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("reason-required");
  });

  it("refuse l'annulation d'un article absent du ticket", async () => {
    const saleId = await suspendTwoLines();
    const token = await issueToken("CANCEL_ITEM", "Article absent");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const refused = await cancelSuspendedTicketItem(
      { id: actor.id, name: actor.name },
      {
        saleId,
        productId: "produit-inexistant",
        reason: "Article absent",
        token,
      },
    );

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("ticket-item-not-found");
  });

  it("refuse l'annulation d'une vente encaissée et renvoie à l'encaissement", async () => {
    const saleId = await suspendTwoLines();
    const lait = await productId(LAIT_BARCODE);
    const token = await issueToken("CANCEL_ITEM", "Vente encaissée");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    // La vente est encaissée : elle ne s'annule pas, elle se **rembourse**
    // (`FCT-408`, `P3.8`).
    await prisma.sale.update({
      where: { id: saleId },
      data: { status: TicketStatus.PAID },
    });

    const refused = await cancelSuspendedTicketItem(
      { id: actor.id, name: actor.name },
      {
        saleId,
        productId: lait,
        reason: "Vente encaissée",
        token,
      },
    );

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("sale-cancellation-requires-refund");

    // Rien n'a été supprimé.
    const sale = await prisma.sale.findUnique({
      where: { id: saleId },
      include: { items: true },
    });

    expect(sale?.items).toHaveLength(2);
  });

  it("annule toute l'écriture quand la trace d'audit échoue (rollback)", async () => {
    const saleId = await suspendTwoLines();
    const lait = await productId(LAIT_BARCODE);
    const token = await issueToken("CANCEL_ITEM", "Rollback");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const refused = await cancelSuspendedTicketItem(
      { id: "utilisateur-inexistant", name: "Auteur fantôme" },
      {
        saleId,
        productId: lait,
        reason: "Rollback",
        token,
      },
    );

    expect(refused.ok).toBe(false);

    // La ligne annulée est **toujours** là : la transaction a été annulée.
    const sale = await prisma.sale.findUnique({
      where: { id: saleId },
      include: { items: true },
    });

    expect(sale?.items).toHaveLength(2);
  });

  it("conserve les remises globales à la fusion et préserve l'invariant (A4)", async () => {
    const lait = await productId(LAIT_BARCODE);
    const riz = await productId(RIZ_BARCODE);

    // Ticket A : 1 boîte de lait (350 FCFA) avec 30 FCFA de remise
    // **globale** ; ticket B : 1 sac de riz (3 800 FCFA) sans remise.
    const first = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket fusion A (remise globale)",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait, 1_000)],
      ticketDiscountCents: 3_000,
    });

    const second = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket fusion B",
      customerId: null,
      sourceSaleId: null,
      lines: [line(riz, 1_000)],
    });

    expect(first.ok && second.ok).toBe(true);

    if (
      !first.ok ||
      first.data === null ||
      !second.ok ||
      second.data === null
    ) {
      return;
    }

    const merged = await mergeSuspendedTickets(
      actor,
      first.data.saleId,
      second.data.saleId,
    );

    expect(merged.ok).toBe(true);

    if (!merged.ok || merged.data === null) {
      return;
    }

    const sale = await prisma.sale.findUnique({
      where: { id: first.data.saleId },
      include: { items: true },
    });

    // La remise **globale** du ticket A est **conservée** par la fusion.
    expect(sale?.totalAmount.toFixed(2)).toBe("4120.00");
    expect(sale?.discountAmount.toFixed(2)).toBe("30.00");

    // L'invariant de fusion tient : le total fusionné ne dépasse pas la
    // somme des deux totaux (320 + 3 800 = 4 120).
    const totalA = 320;
    const totalB = 3_800;
    const mergedTotal = Number(sale?.totalAmount.toFixed(2) ?? "0");

    expect(mergedTotal).toBeLessThanOrEqual(totalA + totalB);
    expect(mergedTotal).toBe(4_120);
  });

  it("ne crée ni vente encaissée, ni mouvement de stock, ni paiement, ni dette", async () => {
    const saleId = await suspendTwoLines();
    const lait = await productId(LAIT_BARCODE);
    const token = await issueToken("CANCEL_ITEM", "Vérification des effets");

    expect(token).not.toBeNull();

    if (token === null) {
      return;
    }

    const movementsBefore = await prisma.stockMovement.count();
    const paymentsBefore = await prisma.paymentDetail.count();
    const debtsBefore = await prisma.debt.count();
    const paidBefore = await prisma.sale.count({
      where: { shiftId, status: TicketStatus.PAID },
    });

    await cancelSuspendedTicketItem(
      { id: actor.id, name: actor.name },
      {
        saleId,
        productId: lait,
        reason: "Vérification des effets",
        token,
      },
    );

    expect(await prisma.stockMovement.count()).toBe(movementsBefore);
    expect(await prisma.paymentDetail.count()).toBe(paymentsBefore);
    expect(await prisma.debt.count()).toBe(debtsBefore);
    // Aucune vente **encaissée** n'a été créée par l'annulation.
    expect(
      await prisma.sale.count({ where: { shiftId, status: TicketStatus.PAID } }),
    ).toBe(paidBefore);
  });
});
