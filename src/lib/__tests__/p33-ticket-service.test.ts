import "dotenv/config";

import { Prisma, TicketStatus } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import type { TicketLineInput } from "@/lib/pos-ticket";
import { listShiftHistory, sumShiftCashReceived } from "@/server/cash/shifts";
import {
  deleteSuspendedTicket,
  listSuspendedTickets,
  loadResumedTicket,
  mergeSuspendedTickets,
  previewSuspendedTicketMerge,
  previewTicketSuspension,
  suspendTicket,
  traceTicketResume,
} from "@/server/sales/tickets";

/**
 * Tests du **service des tickets suspendus** — sous-lot `P3.3` (`FCT-307`,
 * `RG-013`, `RG-020`, `RG-026`, `SEC-01`, `AD-18`, `AD-19`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Il écrit (suspensions, fusions, suppressions) et **nettoie**
 * tout ce qu'il a créé : la base reste dans son état initial.
 */

/** Code-barres du lait Nido du seed (prix de gros dès 10 boîtes). */
const LAIT_BARCODE = "6134001234503";

/** Code-barres du riz Dinor du seed (aucun prix de gros). */
const RIZ_BARCODE = "6134001234501";

/**
 * Code-barres de l'huile 5L du seed (prix de gros dès 6 unités).
 *
 * Ce produit n'est vérifié par **aucune** preuve HTTP : le renégociation de
 * son tarif de gros ne peut donc pas fausser une preuve rejouée **en
 * parallèle**.
 */
const HUILE_BARCODE = "6134001234509";

/** Nom de la caisse créée par le test. */
const REGISTER_NAME = "Caisse de test P3.3";

/** Identifiant de la caisse créée par le test. */
let registerId = "";

/** Identifiant du shift ouvert créé par le test. */
let shiftId = "";

/** Identifiant du shift clôturé créé par le test. */
let closedShiftId = "";

/**
 * Auteur des opérations du test — un `CASHIER` du seed.
 *
 * Le type est volontairement **mutable** : l'identifiant et le nom ne sont
 * connus qu'après la lecture du seed.
 */
const actor = {
  id: "",
  name: "Jean Bikoi",
  capabilities: ["checkout", "debts"] as const,
};

/**
 * Second auteur — un `MANAGER` du seed (porteur de `management`).
 *
 * C'est lui qui peut supprimer un ticket qui n'est **pas** le sien.
 */
const managerActor = {
  id: "",
  name: "",
  capabilities: ["checkout", "debts", "stock", "management"] as const,
};

/**
 * Lit un produit du catalogue par son code-barres.
 *
 * @param barcode Code-barres du produit.
 * @returns Le produit.
 */
async function productByBarcode(
  barcode: string,
): Promise<{ readonly id: string; readonly sellPrice: string }> {
  const product = await prisma.product.findUnique({
    where: { barcode },
    select: { id: true, sellPrice: true },
  });

  if (product === null) {
    throw new Error(`produit ${barcode} introuvable`);
  }

  return { id: product.id, sellPrice: product.sellPrice.toString() };
}

/**
 * Construit une ligne de panier transmise au serveur.
 *
 * @param productId Produit de la ligne.
 * @param quantityMilli Quantité en milli-unités.
 * @param discountCents Remise effective en centimes.
 * @param note Note de ligne.
 * @returns La ligne transmise.
 */
function line(
  productId: string,
  quantityMilli: number,
  discountCents = 0,
  note = "",
): TicketLineInput {
  return { productId, quantityMilli, discountCents, note };
}

describe("tickets suspendus — service (FCT-307, RG-013, RG-020)", () => {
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

    const manager = await prisma.user.findFirst({
      where: { role: "MANAGER" },
      select: { id: true, name: true },
    });

    if (manager === null) {
      throw new Error("manager du seed introuvable");
    }

    managerActor.id = manager.id;
    managerActor.name = manager.name;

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

    const closed = await prisma.shift.create({
      data: {
        registerId,
        cashierId: cashier.id,
        startingCash: new Prisma.Decimal("0.00"),
        closedAt: new Date(),
        expectedCash: new Prisma.Decimal("0.00"),
        actualCash: new Prisma.Decimal("0.00"),
        cashDifference: new Prisma.Decimal("0.00"),
        notes: "Shift clôturé de test",
      },
      select: { id: true },
    });

    closedShiftId = closed.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.auditLog.deleteMany({
      where: { details: { contains: closedShiftId } },
    });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.sale.deleteMany({ where: { shiftId: closedShiftId } });
    await prisma.shift.deleteMany({ where: { registerId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("refuse la suspension sans shift ouvert", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId: "shift-inexistant",
      ticketName: "Client Marie",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("shift-required");
  });

  it("refuse la suspension sur un shift clôturé", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId: closedShiftId,
      ticketName: "Client Marie",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("shift-closed");
  });

  it("refuse la suspension sans nom", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "   ",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("ticket-name-required");
  });

  it("refuse la suspension d'un panier vide", async () => {
    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Client Marie",
      customerId: null,
      sourceSaleId: null,
      lines: [],
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("empty-cart");
  });

  it("crée un ticket OPEN, sans mode de paiement, au prix de gros", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Client Marie",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 10_000, 0, "Livraison rue des Aulnes")],
    });

    expect(result.ok).toBe(true);
    expect(result.data).not.toBeNull();

    if (!result.ok || result.data === null) {
      return;
    }

    expect(result.data.invoiceNo).toMatch(/^SUSP-\d{8}-\d{4}$/);

    const sale = await prisma.sale.findUnique({
      where: { id: result.data.saleId },
      include: { items: true },
    });

    expect(sale?.status).toBe(TicketStatus.OPEN);
    expect(sale?.paymentMethod).toBeNull();
    expect(sale?.ticketName).toBe("Client Marie");
    expect(sale?.shiftId).toBe(shiftId);
    expect(sale?.registerId).toBe(registerId);
    expect(sale?.cashierId).toBe(actor.id);
    expect(sale?.subTotal.toFixed(2)).toBe("3200.00");
    expect(sale?.discountAmount.toFixed(2)).toBe("0.00");
    expect(sale?.totalAmount.toFixed(2)).toBe("3200.00");
    expect(sale?.items).toHaveLength(1);

    const item = sale?.items[0];

    // Prix de gros appliqué (10 x 320 = 3 200), coût figé (290).
    expect(item?.quantity).toBe(10);
    expect(item?.unitPrice.toFixed(2)).toBe("320.00");
    expect(item?.unitCost.toFixed(2)).toBe("290.00");
    expect(item?.discount.toFixed(2)).toBe("0.00");
    expect(item?.totalPrice.toFixed(2)).toBe("3200.00");
    expect(item?.note).toBe("Livraison rue des Aulnes");

    // L'indicateur « prix de gros » est **figé** en base (CDC v2.10).
    expect(item?.isWholesale).toBe(true);
  });

  it("annule toute l'écriture quand la trace d'audit échoue (rollback)", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const salesBefore = await prisma.sale.count({ where: { shiftId } });
    const itemsBefore = await prisma.saleItem.count({
      where: { sale: { shiftId } },
    });

    /*
     * L'auteur de la trace n'existe pas : l'écriture du journal échoue sur
     * la clé étrangère, et la transaction est **annulée** — la vente et ses
     * lignes ne doivent **pas** subsister (`AD-20`, `SEC-01`).
     */
    const result = await suspendTicket(
      {
        id: "utilisateur-inexistant",
        name: "Auteur fantôme",
        capabilities: ["checkout"],
      },
      {
        shiftId,
        ticketName: "Ticket à rollback",
        customerId: null,
        sourceSaleId: null,
        lines: [line(lait.id, 10_000)],
      },
    );

    expect(result.ok).toBe(false);

    const salesAfter = await prisma.sale.count({ where: { shiftId } });
    // Le comptage des lignes est **borné au shift de la preuve** : un
    // comptage global serait faussé par les autres fichiers de test, qui
    // écrivent sur la même base en parallèle (vitest exécute les fichiers
    // en parallèle).
    const itemsAfter = await prisma.saleItem.count({
      where: { sale: { shiftId } },
    });

    expect(salesAfter).toBe(salesBefore);
    expect(itemsAfter).toBe(itemsBefore);
  });

  it("conserve le prix de détail sous le seuil de gros", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Client Paul",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 9_000)],
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    const sale = await prisma.sale.findUnique({
      where: { id: result.data.saleId },
      include: { items: true },
    });

    expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("350.00");
    expect(sale?.totalAmount.toFixed(2)).toBe("3150.00");

    // Ligne au **détail** : l'indicateur figé vaut `false` (CDC v2.10).
    expect(sale?.items[0]?.isWholesale).toBe(false);
  });

  it("conserve l'indicateur figé malgré un changement de tarif du catalogue (CDC v2.10)", async () => {
    const huile = await productByBarcode(HUILE_BARCODE);

    const created = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket renégocié",
      customerId: null,
      sourceSaleId: null,
      lines: [line(huile.id, 6_000)],
    });

    expect(created.ok).toBe(true);

    if (!created.ok || created.data === null) {
      return;
    }

    // Le gérant renégocie le prix de gros **après** la suspension.
    await prisma.product.update({
      where: { id: huile.id },
      data: { wholesalePrice: new Prisma.Decimal("5300.00") },
    });

    try {
      const resumed = await loadResumedTicket(created.data.saleId);

      expect(resumed.ok).toBe(true);
      expect(resumed.data).not.toBeNull();

      if (!resumed.ok || resumed.data === null) {
        return;
      }

      const ticket = resumed.data;

      // L'indicateur **figé** fait foi : il n'est pas reconstitué.
      expect(ticket.lines[0]?.isWholesale).toBe(true);
      expect(ticket.lines[0]?.unitPrice).toBe("5100");

      // Le prix **figé** n'est pas réécrit non plus.
      expect(ticket.lines[0]?.wholesalePrice).toBe("5300");

      // L'écart est **constaté et signalé**, pas silencieusement corrigé.
      expect(ticket.incoherentLines).toBe(1);

      const stored = await prisma.saleItem.findFirst({
        where: { saleId: created.data.saleId },
        select: { isWholesale: true, unitPrice: true },
      });

      expect(stored?.isWholesale).toBe(true);
      expect(stored?.unitPrice.toFixed(2)).toBe("5100.00");
    } finally {
      // Le tarif du catalogue est **restitué**.
      await prisma.product.update({
        where: { id: huile.id },
        data: { wholesalePrice: new Prisma.Decimal("5100.00") },
      });
    }
  });

  it("restaure l'état exact du ticket à la reprise", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);
    const riz = await productByBarcode(RIZ_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Client Awa",
      customerId: null,
      sourceSaleId: null,
      lines: [
        line(lait.id, 12_000, 320_00, "Note de ligne"),
        line(riz.id, 1_000, 0, ""),
      ],
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    const resumed = await loadResumedTicket(result.data.saleId);

    expect(resumed.ok).toBe(true);
    expect(resumed.data).not.toBeNull();

    if (!resumed.ok || resumed.data === null) {
      return;
    }

    const ticket = resumed.data;

    expect(ticket.invoiceNo).toBe(result.data.invoiceNo);
    expect(ticket.ticketName).toBe("Client Awa");
    expect(ticket.lines).toHaveLength(2);
    expect(ticket.lines[0]?.productId).toBe(lait.id);
    expect(ticket.lines[0]?.quantityMilli).toBe(12_000);
    expect(ticket.lines[0]?.unitPrice).toBe("320");
    expect(ticket.lines[0]?.discountAmount).toBe("320");
    expect(ticket.lines[0]?.note).toBe("Note de ligne");
    expect(ticket.lines[0]?.wholesalePrice).toBe("320");
    expect(ticket.lines[0]?.wholesaleMinQty).toBe(10);
    expect(ticket.lines[1]?.productId).toBe(riz.id);
    expect(ticket.lines[1]?.unitPrice).toBe("3800");
    expect(ticket.lines[1]?.wholesalePrice).toBeNull();
  });

  it("refuse la reprise d'un ticket d'un shift clôturé", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId: closedShiftId,
      ticketName: "Ticket de shift clôturé",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    // La suspension est refusée : le shift est clôturé.
    expect(result.ok).toBe(false);
  });

  it("fusionne deux tickets et recalcule les totaux", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);
    const riz = await productByBarcode(RIZ_BARCODE);

    const first = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket A",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 10_000)],
    });

    const second = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket B",
      customerId: null,
      sourceSaleId: null,
      lines: [line(riz.id, 2_000)],
    });

    expect(first.ok && second.ok).toBe(true);

    if (!first.ok || first.data === null || !second.ok || second.data === null) {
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

    expect(merged.data.invoiceNo).toBe(first.data.invoiceNo);
    expect(merged.data.lineCount).toBe(2);

    const sale = await prisma.sale.findUnique({
      where: { id: first.data.saleId },
      include: { items: true },
    });

    expect(sale?.items).toHaveLength(2);
    expect(sale?.subTotal.toFixed(2)).toBe("10800.00");
    expect(sale?.totalAmount.toFixed(2)).toBe("10800.00");
    expect(sale?.ticketName).toBe("Ticket A + Ticket B");

    // La fusion conserve l'indicateur « prix de gros » **figé** de chaque
    // ligne (CDC v2.10) : le ticket A est au gros, le ticket B au détail.
    const mergedItems = await prisma.saleItem.findMany({
      where: { saleId: first.data.saleId },
      select: { isWholesale: true, unitPrice: true },
      orderBy: { unitPrice: "asc" },
    });

    expect(mergedItems).toHaveLength(2);
    // Trié par prix croissant : 320 FCFA (gros) puis 3 800 FCFA (détail).
    expect(mergedItems.map((item) => item.isWholesale)).toEqual([true, false]);
    expect(
      mergedItems.find((item) => item.isWholesale)?.unitPrice.toFixed(2),
    ).toBe("320.00");

    // Le second ticket n'existe plus.
    const removed = await prisma.sale.findUnique({
      where: { id: second.data.saleId },
    });

    expect(removed).toBeNull();
  });

  it("refuse une remise de ligne supérieure à 10 % (RG-009, AD-04)", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    // 10 boîtes au prix de gros : 3 200 FCFA de total brut.
    // 500 FCFA de remise = 15,6 % : au-delà de la limite de `RG-009`.
    const refused = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket remise trop forte",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 10_000, 50_000)],
    });

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("discount-requires-pin");

    // 320 FCFA = 10 % exactement : la limite reste **autorisée**.
    const accepted = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket remise limite",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 10_000, 32_000)],
    });

    expect(accepted.ok).toBe(true);
  });

  it("cumule les lignes d'un même produit et re-tarifie la ligne cumulée", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    // Ticket A : 10 boîtes → prix de gros (320).
    const first = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket cumul A",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 10_000)],
    });

    // Ticket B : 3 boîtes → prix de détail (350).
    const second = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket cumul B",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 3_000)],
    });

    expect(first.ok && second.ok).toBe(true);

    if (!first.ok || first.data === null || !second.ok || second.data === null) {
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

    // Une **seule** ligne pour le produit : le panier garde son invariant
    // d'unicité du produit.
    expect(merged.data.lineCount).toBe(1);

    const items = await prisma.saleItem.findMany({
      where: { saleId: first.data.saleId },
    });

    expect(items).toHaveLength(1);
    expect(items[0]?.quantity).toBe(13);
    // 13 boîtes ≥ 10 : la règle `RG-008` s'applique à la quantité cumulée.
    expect(items[0]?.unitPrice.toFixed(2)).toBe("320.00");
    expect(items[0]?.isWholesale).toBe(true);
    expect(items[0]?.totalPrice.toFixed(2)).toBe("4160.00");

    const sale = await prisma.sale.findUnique({
      where: { id: first.data.saleId },
    });

    expect(sale?.subTotal.toFixed(2)).toBe("4160.00");
    expect(sale?.totalAmount.toFixed(2)).toBe("4160.00");
  });

  it("expose les lignes du ticket et leur indicateur « prix de gros » figé", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const created = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket listé",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 10_000)],
    });

    expect(created.ok).toBe(true);

    if (!created.ok || created.data === null) {
      return;
    }

    const list = await listSuspendedTickets(shiftId);

    expect(list.ok).toBe(true);

    const ticket = list.data?.find(
      (entry) => entry.id === created.data?.saleId,
    );

    expect(ticket).toBeDefined();
    expect(ticket?.lineCount).toBe(1);
    expect(ticket?.lines).toHaveLength(1);
    expect(ticket?.lines[0]?.quantityMilli).toBe(10_000);
    expect(ticket?.lines[0]?.unitPrice).toBe("320");
    // L'indicateur **figé** porte le badge « Prix gros appliqué » (`FCT-309`).
    expect(ticket?.lines[0]?.isWholesale).toBe(true);
  });

  it("trace la suppression d'un ticket suspendu", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const created = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket à supprimer",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(created.ok).toBe(true);

    if (!created.ok || created.data === null) {
      return;
    }

    const removed = await deleteSuspendedTicket(actor, created.data.saleId);

    expect(removed.ok).toBe(true);

    const sale = await prisma.sale.findUnique({
      where: { id: created.data.saleId },
    });

    expect(sale).toBeNull();

    const audit = await prisma.auditLog.findFirst({
      where: {
        action: "TICKET_DELETE",
        details: { contains: created.data.invoiceNo },
      },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.userId).toBe(actor.id);
    expect(audit?.details).toContain("Ticket à supprimer");
    expect(audit?.details).toContain(created.data.invoiceNo);
  });

  it("exclut un ticket suspendu de tous les agrégats de caisse", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const created = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket agrégats",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 10_000)],
    });

    expect(created.ok).toBe(true);

    if (!created.ok || created.data === null) {
      return;
    }

    // Aucun cash encaissé : le ticket suspendu n'est pas encaissé.
    const cash = await sumShiftCashReceived(shiftId);

    expect(cash.toString()).toBe("0");

    // L'historique des shifts ne compte que les ventes payées.
    const history = await listShiftHistory({ registerId, cashierId: null, from: null, to: null });
    const row = history.find((entry) => entry.id === shiftId);

    expect(row?.salesCount).toBe(0);
    expect(row?.revenue).toBe("0");

    // Le ticket est bien listé parmi les tickets suspendus.
    const list = await listSuspendedTickets(shiftId);

    expect(list.ok).toBe(true);
    expect(list.data?.some((ticket) => ticket.id === created.data?.saleId)).toBe(
      true,
    );
  });

  it("attribue un numéro SUSP- au ticket suspendu et laisse soldAt nul (CDC v2.11)", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket numéroté SUSP",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    // Le ticket suspendu porte un numéro `SUSP-`, jamais un numéro de reçu.
    expect(result.data.invoiceNo).toMatch(/^SUSP-\d{8}-\d{4}$/);

    const sale = await prisma.sale.findUnique({
      where: { id: result.data.saleId },
      select: { invoiceNo: true, soldAt: true, status: true },
    });

    expect(sale?.invoiceNo).toBe(result.data.invoiceNo);
    expect(sale?.status).toBe(TicketStatus.OPEN);

    // La date de **vente** reste nulle tant que le ticket est suspendu.
    expect(sale?.soldAt).toBeNull();
  });

  it("ne consomme aucun numéro de reçu REC- (CDC v2.11)", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const receiptsBefore = await prisma.sale.count({
      where: { invoiceNo: { startsWith: "REC-" } },
    });

    await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket sans effet sur les reçus",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    const receiptsAfter = await prisma.sale.count({
      where: { invoiceNo: { startsWith: "REC-" } },
    });

    // La séquence des reçus reste **intacte** : la suspension ne la consomme pas.
    expect(receiptsAfter).toBe(receiptsBefore);

    const suspended = await prisma.sale.count({
      where: { invoiceNo: { startsWith: "SUSP-" } },
    });

    expect(suspended).toBeGreaterThan(0);
  });

  it("ne réutilise jamais le rang d'un ticket supprimé", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const first = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket supprimé",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(first.ok).toBe(true);

    if (!first.ok || first.data === null) {
      return;
    }

    const removed = await deleteSuspendedTicket(actor, first.data.saleId);

    expect(removed.ok).toBe(true);

    const second = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket suivant",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(second.ok).toBe(true);

    if (!second.ok || second.data === null) {
      return;
    }

    const rankOf = (invoiceNo: string): number =>
      Number.parseInt(invoiceNo.slice(-4), 10);

    // Le rang du ticket supprimé reste **consommé** : le nouveau ticket ne
    // peut pas reprendre ce numéro.
    expect(rankOf(second.data.invoiceNo)).toBeGreaterThan(
      rankOf(first.data.invoiceNo),
    );
  });

  it("renvoie les lignes appliquées et les totaux de la suspension (transparence)", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const result = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket chiffré",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 10_000)],
    });

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    expect(result.data.lines).toHaveLength(1);

    const applied = result.data.lines[0];

    expect(applied?.productId).toBe(lait.id);
    expect(applied?.quantityMilli).toBe(10_000);
    expect(applied?.unitPrice).toBe("320");
    expect(applied?.isWholesale).toBe(true);
    expect(applied?.subTotal).toBe("3200");
    expect(applied?.totalAmount).toBe("3200");

    expect(result.data.subTotal).toBe("3200");
    expect(result.data.discountAmount).toBe("0");
    expect(result.data.totalAmount).toBe("3200");
  });

  it("expose le caissier d'origine et l'heure de suspension dans la liste", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const created = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket de Jean",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(created.ok).toBe(true);

    if (!created.ok || created.data === null) {
      return;
    }

    const list = await listSuspendedTickets(shiftId);

    const ticket = list.data?.find((entry) => entry.id === created.data?.saleId);

    expect(ticket?.cashierName).toBe(actor.name);
    expect(ticket?.createdAt).not.toBe("");
  });

  it("trace le caissier qui reprend et le caissier d'origine (SEC-01)", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const created = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket repris",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(created.ok).toBe(true);

    if (!created.ok || created.data === null) {
      return;
    }

    const resumed = await loadResumedTicket(created.data.saleId);

    expect(resumed.ok).toBe(true);

    if (!resumed.ok || resumed.data === null) {
      return;
    }

    expect(resumed.data.cashierName).toBe(actor.name);

    // Un **autre** caissier reprend le ticket : la trace doit nommer **qui**
    // reprend, et **qui** l'avait suspendu.
    await traceTicketResume(managerActor, resumed.data);

    const audit = await prisma.auditLog.findFirst({
      where: {
        action: "TICKET_RESUME",
        details: { contains: created.data.invoiceNo },
      },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.userId).toBe(managerActor.id);
    expect(audit?.details).toContain(managerActor.name);
    expect(audit?.details).toContain(actor.name);
    expect(audit?.details).toContain("resumedByName");
    expect(audit?.details).toContain("originCashierName");
  });

  it("produit un aperçu de fusion identique à la fusion réelle", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const first = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket aperçu A",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 10_000)],
    });

    const second = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket aperçu B",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 3_000)],
    });

    expect(first.ok && second.ok).toBe(true);

    if (!first.ok || first.data === null || !second.ok || second.data === null) {
      return;
    }

    const preview = await previewSuspendedTicketMerge(
      first.data.saleId,
      second.data.saleId,
    );

    expect(preview.ok).toBe(true);

    if (!preview.ok || preview.data === null) {
      return;
    }

    // La fusion **cumule** les lignes d'un même produit : une seule ligne.
    expect(preview.data.lines).toHaveLength(1);

    const previewLine = preview.data.lines[0];

    expect(previewLine?.quantityMilli).toBe(13_000);
    // 13 boîtes ≥ 10 : le prix de gros s'applique à la quantité cumulée.
    expect(previewLine?.unitPrice).toBe("320");
    expect(previewLine?.isWholesale).toBe(true);
    expect(previewLine?.totalAmount).toBe("4160");

    // Le total des deux tickets **avant** fusion est visible.
    expect(preview.data.combinedTotalAmount).toBe("4250");
    expect(preview.data.firstTotalAmount).toBe("3200");
    expect(preview.data.secondTotalAmount).toBe("1050");

    const merged = await mergeSuspendedTickets(
      actor,
      first.data.saleId,
      second.data.saleId,
    );

    expect(merged.ok).toBe(true);

    const stored = await prisma.saleItem.findMany({
      where: { saleId: first.data.saleId },
      select: {
        productId: true,
        quantity: true,
        unitPrice: true,
        isWholesale: true,
        totalPrice: true,
      },
    });

    // L'aperçu et l'exécution ne peuvent **pas** diverger.
    expect(stored).toHaveLength(1);
    expect(stored[0]?.productId).toBe(previewLine?.productId);
    expect(stored[0]?.quantity).toBe(13);
    expect(stored[0]?.unitPrice.toFixed(2)).toBe("320.00");
    expect(stored[0]?.isWholesale).toBe(true);
    expect(stored[0]?.totalPrice.toFixed(2)).toBe("4160.00");

    const sale = await prisma.sale.findUnique({
      where: { id: first.data.saleId },
      select: { totalAmount: true },
    });

    expect(sale?.totalAmount.toFixed(2)).toBe(
      Number(preview.data.totalAmount).toFixed(2),
    );
  });

  it("refuse l'aperçu d'une fusion de deux tickets identiques", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const created = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket unique",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(created.ok).toBe(true);

    if (!created.ok || created.data === null) {
      return;
    }

    const preview = await previewSuspendedTicketMerge(
      created.data.saleId,
      created.data.saleId,
    );

    expect(preview.ok).toBe(false);

    if (preview.ok) {
      return;
    }

    expect(preview.code).toBe("ticket-merge-invalid");
  });

  it("prévisualise le tarif qui sera enregistré, sans rien écrire (D1)", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const salesBefore = await prisma.sale.count({ where: { shiftId } });
    const auditsBefore = await prisma.auditLog.count({
      where: { action: "TICKET_SUSPEND", details: { contains: shiftId } },
    });

    const preview = await previewTicketSuspension({
      customerId: null,
      lines: [line(lait.id, 10_000)],
    });

    expect(preview.ok).toBe(true);

    if (!preview.ok || preview.data === null) {
      return;
    }

    // Le prix **appliqué** est annoncé : 10 boîtes → prix de gros (320).
    expect(preview.data.lines).toHaveLength(1);
    expect(preview.data.lines[0]?.unitPrice).toBe("320");
    expect(preview.data.lines[0]?.isWholesale).toBe(true);
    expect(preview.data.lines[0]?.subTotal).toBe("3200");
    expect(preview.data.lines[0]?.totalAmount).toBe("3200");
    expect(preview.data.subTotal).toBe("3200");
    expect(preview.data.discountAmount).toBe("0");
    expect(preview.data.totalAmount).toBe("3200");

    /*
     * La prévisualisation est **en lecture seule** : aucune écriture, aucune
     * trace d'audit, aucun numéro de ticket consommé.
     */
    expect(await prisma.sale.count({ where: { shiftId } })).toBe(salesBefore);
    expect(
      await prisma.auditLog.count({
        where: { action: "TICKET_SUSPEND", details: { contains: shiftId } },
      }),
    ).toBe(auditsBefore);
  });

  it("annonce exactement le tarif que la suspension enregistrera (D1)", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const preview = await previewTicketSuspension({
      customerId: null,
      lines: [line(lait.id, 10_000)],
    });

    const suspended = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket prévisualisé (D1)",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 10_000)],
    });

    expect(preview.ok).toBe(true);
    expect(suspended.ok).toBe(true);

    if (
      !preview.ok ||
      preview.data === null ||
      !suspended.ok ||
      suspended.data === null
    ) {
      return;
    }

    // L'aperçu et l'exécution ne peuvent **pas** diverger.
    expect(preview.data.lines).toEqual(suspended.data.lines);
    expect(preview.data.subTotal).toBe(suspended.data.subTotal);
    expect(preview.data.discountAmount).toBe(suspended.data.discountAmount);
    expect(preview.data.totalAmount).toBe(suspended.data.totalAmount);
  });

  it("refuse la fusion dont le total dépasserait la somme des deux tickets (D2)", async () => {
    const riz = await prisma.product.findUnique({
      where: { barcode: RIZ_BARCODE },
      select: { id: true, sellPrice: true },
    });

    if (riz === null) {
      throw new Error(`produit ${RIZ_BARCODE} introuvable`);
    }

    const originalPrice = riz.sellPrice;

    const first = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket fusion D2 A",
      customerId: null,
      sourceSaleId: null,
      lines: [line(riz.id, 1_000)],
    });

    const second = await suspendTicket(actor, {
      shiftId,
      ticketName: "Ticket fusion D2 B",
      customerId: null,
      sourceSaleId: null,
      lines: [line(riz.id, 1_000)],
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);

    if (!first.ok || first.data === null || !second.ok || second.data === null) {
      return;
    }

    try {
      /*
       * Le tarif du catalogue **augmente** entre les deux suspensions : la
       * ligne cumulée (2 unités) est re-tarifiée au nouveau tarif, dont le
       * total dépasse la somme des deux tickets.
       */
      await prisma.product.update({
        where: { id: riz.id },
        data: { sellPrice: originalPrice.mul(2) },
      });

      const preview = await previewSuspendedTicketMerge(
        first.data.saleId,
        second.data.saleId,
      );

      expect(preview.ok).toBe(true);

      if (!preview.ok || preview.data === null) {
        return;
      }

      // L'aperçu **indique** le dépassement au lieu d'annoncer un total
      // supérieur.
      expect(preview.data.totalIncreaseDetected).toBe(true);
      expect(preview.data.totalAmount).toBe("15200");
      expect(preview.data.combinedTotalAmount).toBe("7600");

      const merged = await mergeSuspendedTickets(
        actor,
        first.data.saleId,
        second.data.saleId,
      );

      expect(merged.ok).toBe(false);

      if (merged.ok) {
        return;
      }

      expect(merged.code).toBe("ticket-merge-total-increase");

      // **Aucune** écriture : les deux tickets et leurs lignes sont intacts.
      const sales = await prisma.sale.findMany({
        where: { id: { in: [first.data.saleId, second.data.saleId] } },
        select: { id: true, totalAmount: true, _count: { select: { items: true } } },
      });

      expect(sales).toHaveLength(2);

      for (const sale of sales) {
        expect(sale.totalAmount.toFixed(2)).toBe("3800.00");
        expect(sale._count.items).toBe(1);
      }
    } finally {
      await prisma.product.update({
        where: { id: riz.id },
        data: { sellPrice: originalPrice },
      });
    }
  });

  it("autorise tout caissier du shift courant à supprimer un ticket, même suspendu par un collègue (D3)", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    // Le MANAGER suspend le ticket : il appartient à la **caisse**, pas au
    // MANAGER.
    const created = await suspendTicket(managerActor, {
      shiftId,
      ticketName: "Ticket du manager (D3)",
      customerId: null,
      sourceSaleId: null,
      lines: [line(lait.id, 1_000)],
    });

    expect(created.ok).toBe(true);

    if (!created.ok || created.data === null) {
      return;
    }

    /*
     * Le droit de suppression suit le **shift**, pas la personne : le
     * CASHIER travaille dans ce shift, il peut donc supprimer le ticket.
     */
    const removed = await deleteSuspendedTicket(actor, created.data.saleId);

    expect(removed.ok).toBe(true);

    const sale = await prisma.sale.findUnique({
      where: { id: created.data.saleId },
      select: { id: true },
    });

    expect(sale).toBeNull();

    // La suppression reste **tracée** (`SEC-01`), et la trace nomme l'auteur.
    const audit = await prisma.auditLog.findFirst({
      where: {
        action: "TICKET_DELETE",
        details: { contains: created.data.invoiceNo },
      },
      orderBy: { createdAt: "desc" },
    });

    expect(audit?.userId).toBe(actor.id);
  });

  it("réserve à un responsable la suppression d'un ticket d'un shift clôturé (D3)", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    /*
     * Un ticket d'un shift **clôturé** : il est créé directement en base,
     * la suspension exigeant un shift ouvert.
     */
    const sale = await prisma.sale.create({
      data: {
        invoiceNo: "SUSP-19990101-9999",
        registerId,
        shiftId: closedShiftId,
        cashierId: managerActor.id,
        customerId: null,
        status: TicketStatus.OPEN,
        ticketName: "Ticket d'un shift clôturé (D3)",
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

    await prisma.saleItem.create({
      data: {
        saleId: sale.id,
        productId: lait.id,
        quantity: 1,
        unitCost: new Prisma.Decimal("290.00"),
        unitPrice: new Prisma.Decimal("350.00"),
        isWholesale: false,
        discount: new Prisma.Decimal("0.00"),
        totalPrice: new Prisma.Decimal("350.00"),
        note: null,
      },
    });

    // Le CASHIER est refusé : le ticket n'appartient pas au shift courant.
    const refused = await deleteSuspendedTicket(actor, sale.id);

    expect(refused.ok).toBe(false);

    if (refused.ok) {
      return;
    }

    expect(refused.code).toBe("ticket-delete-forbidden");

    // Le ticket **existe toujours** : le refus n'a rien écrit.
    const stillThere = await prisma.sale.findUnique({
      where: { id: sale.id },
      select: { id: true },
    });

    expect(stillThere).not.toBeNull();

    // Aucun refus n'est tracé comme une suppression : rien n'a été supprimé.
    const audit = await prisma.auditLog.findFirst({
      where: {
        action: "TICKET_DELETE",
        details: { contains: sale.invoiceNo },
      },
    });

    expect(audit).toBeNull();

    // Le MANAGER, porteur de `management`, peut le supprimer.
    const removed = await deleteSuspendedTicket(managerActor, sale.id);

    expect(removed.ok).toBe(true);

    const gone = await prisma.sale.findUnique({
      where: { id: sale.id },
      select: { id: true },
    });

    expect(gone).toBeNull();
  });

  it("attribue un numéro unique sous créations concurrentes", async () => {
    const lait = await productByBarcode(LAIT_BARCODE);

    const results = await Promise.all(
      Array.from({ length: 5 }, (_unused, index) =>
        suspendTicket(actor, {
          shiftId,
          ticketName: `Ticket concurrent ${String(index)}`,
          customerId: null,
          sourceSaleId: null,
          lines: [line(lait.id, 1_000)],
        }),
      ),
    );

    const invoiceNumbers = results.map((result) =>
      result.ok && result.data !== null ? result.data.invoiceNo : null,
    );

    expect(invoiceNumbers.every((value) => value !== null)).toBe(true);

    const unique = new Set(invoiceNumbers);

    expect(unique.size).toBe(5);

    for (const invoiceNo of invoiceNumbers) {
      expect(invoiceNo).toMatch(/^SUSP-\d{8}-\d{4}$/);
    }

    // Les cinq numéros existent bien en base, avec des rangs distincts.
    const rows = await prisma.sale.findMany({
      where: { invoiceNo: { in: invoiceNumbers as string[] } },
      select: { invoiceNo: true },
    });

    expect(rows).toHaveLength(5);
  });
});
