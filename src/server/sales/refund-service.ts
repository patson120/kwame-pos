import { DebtStatus, MovementType, PaymentMethod, Prisma, TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { normalizeManagerAuthorizationReason } from "@/lib/manager-authorization";
import {
  REFUND_AUDIT_ACTIONS,
  buildRestockBatchNumber,
  validateRefundReason,
  validateRestockExpirationDate,
  type RefundErrorCode,
  type RefundSummary,
} from "@/lib/pos-refund";

import {
  readManagerAuthorizationSecret,
  verifyManagerAuthorizations,
} from "./manager-authorization";
import { appendSaleAuditEntry } from "./sale-audit";

/**
 * Service du **remboursement total d'une vente** — `FCT-408`, `RG-001`,
 * `RG-022`, `RG-025`, `SEC-01`, `SEC-02`, `NFR-06` (sous-lot `P3.8c`).
 *
 * ## Une **seule** transaction, tout ou rien (`RG-001`)
 *
 * La vente, le stock réintégré, les lots de restitution, la dette soldée,
 * les points de fidélité restitués, les flottants décrémentés, le mouvement
 * de caisse et la trace d'audit sont écrits dans **une seule**
 * `prisma.$transaction` (isolation `Serializable`). Un échec **annule
 * tout** : aucune écriture partielle ne subsiste.
 *
 * | Écriture | Rôle |
 * | :--- | :--- |
 * | `Sale.status = REFUNDED` | la vente remboursée quitte le chiffre d'affaires |
 * | `Product.currentStock` | le stock **réintégré** (`D5`) |
 * | `StockMovement` (`SALE_CANCEL`) | le mouvement de réintégration, **positif**, au **coût figé** de la vente (`RG-026`) |
 * | `ProductBatch` | le **lot de restitution**, à péremption fournie par l'opérateur (`CDC v2.19`) |
 * | `Debt` (`PAID`) | la dette de crédit **soldée** (`D7`) |
 * | `Customer.loyaltyPoints` | les points **restitués**, au **plancher 0** (`D6`) |
 * | `Shift.momoFloat` / `orangeFloat` | les flottants mobiles décrémentés (`RG-025`) |
 * | `ShiftCashMovement` (`REFUND`) | la **sortie** d'espèces du shift **courant** (`RG-022`) |
 * | `AuditLog` (`SALE_REFUNDED`) | la trace du geste (`SEC-01`) |
 *
 * ## Les **deux** agrégats (`D9`, `RG-022`, `CDC v2.19`)
 *
 * La vente remboursée **sort** du chiffre d'affaires (agrégat commercial) mais
 * **reste** dans l'agrégat de caisse de son shift d'origine : l'argent y est
 * entré. Le remboursement est une **sortie** : un mouvement `REFUND` porté
 * par le shift **courant**. Une vente n'est donc **jamais comptée deux fois**.
 *
 * ## Le PIN Manager est **obligatoire** (`SEC-02`, `FCT-408`)
 *
 * L'autorisation est de portée `REFUND` et **liée à la vente** : un jeton
 * émis pour une vente ne peut pas rembourser une autre vente. Le **motif**
 * est obligatoire, scellé dans la signature (`E1`) et revérifié à l'usage.
 * La validation exige le PIN d'un compte actif portant la permission
 * **`management`** : un caissier ne peut donc pas s'auto-valider.
 */

/** Nombre maximal de tentatives d'écriture du remboursement. */
const REFUND_MAX_ATTEMPTS = 5;

/** Attente (ms) avant une nouvelle tentative d'écriture. */
const REFUND_RETRY_DELAY_MS = 20;

/**
 * Erreur métier du remboursement, porteuse d'un code applicatif.
 *
 * Elle est levée **à l'intérieur** de la transaction : son fait annule
 * l'ensemble des écritures (`RG-001`).
 */
class RefundOperationError extends Error {
  /**
   * @param code Code applicatif renvoyé à l'interface.
   */
  constructor(readonly code: RefundErrorCode) {
    super(code);
    this.name = "RefundOperationError";
  }
}

/** Auteur du remboursement. */
export interface RefundActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/** Péremption du lot de restitution, fournie par l'opérateur. */
export interface RefundRestockExpiration {
  /** Produit réintégré. */
  readonly productId: string;
  /** Péremption du lot (`AAAA-MM-JJ`). */
  readonly expirationDate: string;
}

/** Entrée d'un remboursement. */
export interface RefundSaleInput {
  /** Vente remboursée (`Sale.id`). */
  readonly saleId: string;
  /** Motif du remboursement — **obligatoire** (`NFR-06`). */
  readonly reason: string;
  /** Jeton d'autorisation du PIN Manager (portée `REFUND`). */
  readonly token: string;
  /** Périptions des lots de restitution, **une par produit réintégré**. */
  readonly restockExpirations: readonly RefundRestockExpiration[];
}

/** Résultat d'un remboursement. */
export type RefundSaleResult =
  | { readonly ok: true; readonly code: null; readonly data: RefundSummary }
  | { readonly ok: false; readonly code: RefundErrorCode; readonly data: null };

/**
 * Indique si une exception est un **conflit à rejouer** (`RG-001`).
 *
 * Deux codes sont concernés : `P2002` (violation d'une contrainte unique) et
 * `P2034` (conflit de sérialisation — isolation `Serializable`).
 *
 * @param error Exception capturée.
 * @returns `true` si la transaction peut être rejouée telle quelle.
 */
function isRetryableConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2002" || error.code === "P2034")
  );
}

/**
 * Traduit une exception technique en code applicatif.
 *
 * @param error Exception capturée.
 * @returns Le code applicatif correspondant.
 */
function mapRefundError(error: unknown): RefundErrorCode {
  if (error instanceof RefundOperationError) {
    return error.code;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002" || error.code === "P2034") {
      return "refund-conflict";
    }

    if (error.code === "P2025") {
      return "sale-not-found";
    }
  }

  return "unknown";
}

/**
 * Attend un instant — utilisé entre deux tentatives d'écriture.
 *
 * @param ms Durée de l'attente, en millisecondes.
 */
async function delay(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Répartition d'un montant par mode de paiement — `D8`.
 */
interface PaymentBreakdown {
  /** Part espèces. */
  readonly cash: Prisma.Decimal;
  /** Part MTN MoMo. */
  readonly momo: Prisma.Decimal;
  /** Part Orange Money. */
  readonly orange: Prisma.Decimal;
  /** Part crédit (dette). */
  readonly credit: Prisma.Decimal;
}

/**
 * Répartit les lignes de paiement d'une vente par mode.
 *
 * Les montants sont **nets** : la monnaie rendue a déjà été déduite des
 * espèces au moment de la vente (`RG-012`, `FCT-405`).
 *
 * @param payments Lignes de paiement de la vente.
 * @returns La répartition par mode.
 */
function breakdownPayments(
  payments: readonly { readonly method: PaymentMethod; readonly amount: Prisma.Decimal }[],
): PaymentBreakdown {
  let cash = new Prisma.Decimal(0);
  let momo = new Prisma.Decimal(0);
  let orange = new Prisma.Decimal(0);
  let credit = new Prisma.Decimal(0);

  for (const payment of payments) {
    switch (payment.method) {
      case PaymentMethod.CASH:
        cash = cash.plus(payment.amount);
        break;
      case PaymentMethod.MOMO:
        momo = momo.plus(payment.amount);
        break;
      case PaymentMethod.ORANGE_MONEY:
        orange = orange.plus(payment.amount);
        break;
      case PaymentMethod.CREDIT:
        credit = credit.plus(payment.amount);
        break;
      case PaymentMethod.SPLIT:
        break;
    }
  }

  return { cash, momo, orange, credit };
}

/**
 * Formate une quantité de stock en **chaîne décimale** stable.
 *
 * Les quantités sont des `Float` (§12) : elles sont donc rendues avec
 * trois décimales — l'unité du terminal — pour que la trace soit stable.
 *
 * @param quantity Quantité lue.
 * @returns La quantité, en chaîne décimale.
 */
function formatQuantity(quantity: number): string {
  return quantity.toFixed(3);
}

/**
 * Lit la **péremption** demandée pour un produit réintégré.
 *
 * @param expirations Périptions transmises par l'opérateur.
 * @param productId Produit concerné.
 * @returns La date de péremption, ou le code de refus.
 */
function resolveExpiration(
  expirations: readonly RefundRestockExpiration[],
  productId: string,
): { readonly ok: true; readonly value: Date } | { readonly ok: false; readonly code: RefundErrorCode } {
  const found = expirations.find(
    (expiration) => expiration.productId === productId,
  );

  if (found === undefined) {
    return { ok: false, code: "expiration-date-required" };
  }

  return validateRestockExpirationDate(found.expirationDate);
}

/**
 * Rembourse **totalement** une vente — `FCT-408`.
 *
 * ## Ce que fait l'opération
 *
 * 1. le **motif** est normalisé et contrôlé (`NFR-06`) ;
 * 2. la vente est relue : elle doit être **encaissée** (`PAID`), porteuse
 *    d'une date de vente, et **non** déjà remboursée (`D1`) ;
 * 3. un **shift ouvert** est exigé : l'argent sort d'un tiroir identifié
 *    (`CDC v2.19`) ;
 * 4. l'autorisation du **PIN Manager** est vérifiée **côté serveur**
 *    (signature, portée `REFUND`, liaison à la vente, expiration, usage
 *    unique, motif signé) et **consommée** ;
 * 5. la vente, le stock, les lots, la dette, la fidélité, les flottants, le
 *    mouvement de caisse et la trace d'audit sont écrits dans **une seule**
 *    transaction (`RG-001`).
 *
 * @param actor Auteur du remboursement (résolu depuis la session).
 * @param input Vente visée, motif, jeton et péremptions des lots.
 * @returns Le récapitulatif du remboursement, ou le code de refus.
 */
export async function refundSale(
  actor: RefundActor,
  input: RefundSaleInput,
): Promise<RefundSaleResult> {
  const reason = normalizeManagerAuthorizationReason(input.reason);

  const validatedReason = validateRefundReason(reason);

  if (!validatedReason.ok) {
    return { ok: false, code: validatedReason.code, data: null };
  }

  /*
   * La vente est relue **avant** la consommation du jeton : un refus
   * d'éligibilité (vente déjà remboursée, ticket suspendu, aucun shift
   * ouvert) ne consomme donc **jamais** l'autorisation du responsable.
   */
  const sale = await prisma.sale.findUnique({
    where: { id: input.saleId },
    select: {
      id: true,
      invoiceNo: true,
      status: true,
      soldAt: true,
      customerId: true,
      loyaltyPointsEarned: true,
      loyaltyPointsRedeemed: true,
      payments: { select: { method: true, amount: true } },
    },
  });

  if (sale === null) {
    return { ok: false, code: "sale-not-found", data: null };
  }

  if (sale.status === TicketStatus.REFUNDED) {
    return { ok: false, code: "sale-already-refunded", data: null };
  }

  if (sale.status !== TicketStatus.PAID || sale.soldAt === null) {
    return { ok: false, code: "sale-not-refundable", data: null };
  }

  const currentShift = await findRefundShift(actor.id);

  if (currentShift === null) {
    return { ok: false, code: "shift-closed", data: null };
  }

  /*
   * Le PIN Manager est **obligatoire** (`SEC-02`) : le jeton est vérifié
   * **côté serveur** (signature, portée `REFUND`, liaison à la vente,
   * expiration, usage unique) et **consommé**. Le motif est **scellé** dans
   * le jeton (`E1`) : s'il diffère, le remboursement est refusé et **aucune
   * écriture** n'est faite.
   */
  const verification = await verifyManagerAuthorizations({
    entries: [{ token: input.token, reason }],
    scope: "REFUND",
    sale: { saleId: input.saleId },
    consume: true,
    secret: readManagerAuthorizationSecret(),
  });

  const grant = verification.grants[0];

  if (grant === undefined) {
    return { ok: false, code: "manager-authorization-invalid", data: null };
  }

  for (let attempt = 1; attempt <= REFUND_MAX_ATTEMPTS; attempt += 1) {
    try {
      const data = await prisma.$transaction(
        async (tx) => {
          /*
           * La vente est **relu** dans la transaction : elle a pu être
           * remboursée entre la préparation et l'écriture (`D1`).
           */
          const currentSale = await tx.sale.findUnique({
            where: { id: input.saleId },
            select: {
              id: true,
              invoiceNo: true,
              status: true,
              soldAt: true,
              customerId: true,
              loyaltyPointsEarned: true,
              loyaltyPointsRedeemed: true,
              totalAmount: true,
              items: {
                /*
                 * L'ordre des lignes est **explicite** : le numéro du lot de
                 * restitution est indexé sur la position de la ligne
                 * (`REST-<n° de reçu>-<index>`), il doit donc être
                 * **déterministe** (`CDC v2.19`). L'identifiant de ligne est
                 * chronologique : le tri par identifiant restitue l'ordre de
                 * saisie du panier.
                 */
                orderBy: { id: "asc" },
                select: {
                  id: true,
                  productId: true,
                  quantity: true,
                  unitCost: true,
                  unitPrice: true,
                  totalPrice: true,
                  product: { select: { name: true, trackStock: true } },
                },
              },
              payments: { select: { method: true, amount: true } },
              debt: {
                select: { id: true, totalAmount: true, paidAmount: true },
              },
            },
          });

          if (currentSale === null) {
            throw new RefundOperationError("sale-not-found");
          }

          if (currentSale.status === TicketStatus.REFUNDED) {
            throw new RefundOperationError("sale-already-refunded");
          }

          if (
            currentSale.status !== TicketStatus.PAID ||
            currentSale.soldAt === null
          ) {
            throw new RefundOperationError("sale-not-refundable");
          }

          /*
           * Le shift **courant** est relu dans la transaction : il a pu être
           * clôturé entre la préparation et l'écriture (`CDC v2.19`).
           */
          const shift = await tx.shift.findFirst({
            where: { id: currentShift.id, closedAt: null },
            select: { id: true, momoFloat: true, orangeFloat: true },
          });

          if (shift === null) {
            throw new RefundOperationError("shift-closed");
          }

          const breakdown = breakdownPayments(currentSale.payments);

          /*
           * On ne rend pas ce que la caisse n'a pas encaissé (`RG-025`) : un
           * flottant **insuffisant** est un refus **explicite**, jamais une
           * écriture partielle.
           */
          if (breakdown.momo.greaterThan(shift.momoFloat)) {
            throw new RefundOperationError("insufficient-momo-float");
          }

          if (breakdown.orange.greaterThan(shift.orangeFloat)) {
            throw new RefundOperationError("insufficient-orange-float");
          }

          /*
           * Le **stock** est réintégré : incrémentation conditionnelle
           * (jamais de stock négatif), mouvement `SALE_CANCEL` **positif**
           * valorisé au **coût figé** de la vente (`RG-026`), et **lot de
           * restitution** à péremption fournie par l'opérateur (`D5`,
           * `CDC v2.19`).
           */
          let restoredQuantity = 0;

          for (const [index, item] of currentSale.items.entries()) {
            if (!item.product.trackStock) {
              continue;
            }

            const expiration = resolveExpiration(
              input.restockExpirations,
              item.productId,
            );

            if (!expiration.ok) {
              throw new RefundOperationError(expiration.code);
            }

            const restored = await tx.product.updateMany({
              where: { id: item.productId, currentStock: { gte: 0 } },
              data: { currentStock: { increment: item.quantity } },
            });

            if (restored.count === 0) {
              throw new RefundOperationError("stock-unavailable");
            }

            await tx.stockMovement.create({
              data: {
                productId: item.productId,
                saleId: currentSale.id,
                type: MovementType.SALE_CANCEL,
                quantity: item.quantity,
                unitCost: item.unitCost,
                reason: currentSale.invoiceNo,
                userId: actor.id,
              },
              select: { id: true },
            });

            await tx.productBatch.create({
              data: {
                productId: item.productId,
                batchNumber: buildRestockBatchNumber(
                  currentSale.invoiceNo,
                  index + 1,
                ),
                quantity: item.quantity,
                expirationDate: expiration.value,
              },
              select: { id: true },
            });

            restoredQuantity += item.quantity;
          }

          /*
           * Les **points de fidélité** sont restitués, au **plancher 0**
           * (`D6`) : le solde du client ne devient jamais négatif. Les faits
           * de la vente (`loyaltyPointsEarned`, `loyaltyPointsBalanceAfter`)
           * restent **inchangés**.
           */
          let loyaltyPointsRestored = 0;

          if (
            currentSale.customerId !== null &&
            currentSale.loyaltyPointsEarned > 0
          ) {
            const decremented = await tx.customer.updateMany({
              where: {
                id: currentSale.customerId,
                loyaltyPoints: { gte: currentSale.loyaltyPointsEarned },
              },
              data: { loyaltyPoints: { decrement: currentSale.loyaltyPointsEarned } },
            });

            if (decremented.count === 0) {
              /*
               * Le solde du client est **inférieur** aux points gagnés par la
               * vente : il est ramené à **zéro**, jamais en dessous.
               */
              await tx.customer.update({
                where: { id: currentSale.customerId },
                data: { loyaltyPoints: 0 },
              });
            }

            loyaltyPointsRestored = currentSale.loyaltyPointsEarned;
          }

          /*
           * Les points **consommés** par une conversion de fidélité sont
           * **restitués** (`FCT-408`, `CDC v2.21`, `D11`) : sans cela, le
           * client perdrait ses points lors d'un remboursement. La restitution
           * est **exacte** — les points consommés rendus, pas davantage.
           */
          let loyaltyPointsRedeemedRestored = 0;

          if (
            currentSale.customerId !== null &&
            currentSale.loyaltyPointsRedeemed > 0
          ) {
            await tx.customer.update({
              where: { id: currentSale.customerId },
              data: {
                loyaltyPoints: { increment: currentSale.loyaltyPointsRedeemed },
              },
              select: { id: true },
            });

            loyaltyPointsRedeemedRestored = currentSale.loyaltyPointsRedeemed;
          }

          /*
           * La **dette de crédit** ouverte par la vente est **soldée** (`D7`)
           * : elle n'est **jamais supprimée** — l'historique reste lisible —
           * et elle disparaît donc de l'encours du client (`RG-015`).
           */
          if (currentSale.debt !== null) {
            await tx.debt.update({
              where: { id: currentSale.debt.id },
              data: {
                status: DebtStatus.PAID,
                paidAmount: currentSale.debt.totalAmount,
              },
              select: { id: true },
            });
          }

          /*
           * Les **flottants mobiles** sont décrémentés **séparément** des
           * espèces (`RG-025`) : le crédit ne les touche pas (`RG-019`).
           */
          if (breakdown.momo.greaterThan(0)) {
            const decremented = await tx.shift.updateMany({
              where: { id: shift.id, momoFloat: { gte: breakdown.momo } },
              data: { momoFloat: { decrement: breakdown.momo } },
            });

            if (decremented.count === 0) {
              throw new RefundOperationError("insufficient-momo-float");
            }
          }

          if (breakdown.orange.greaterThan(0)) {
            const decremented = await tx.shift.updateMany({
              where: { id: shift.id, orangeFloat: { gte: breakdown.orange } },
              data: { orangeFloat: { decrement: breakdown.orange } },
            });

            if (decremented.count === 0) {
              throw new RefundOperationError("insufficient-orange-float");
            }
          }

          /*
           * La **sortie** d'espèces est portée par un mouvement de caisse de
           * type `REFUND` sur le shift **courant** (`RG-022`, `CDC v2.19`).
           */
          if (breakdown.cash.greaterThan(0)) {
            await tx.shiftCashMovement.create({
              data: {
                shiftId: shift.id,
                type: "REFUND",
                amount: breakdown.cash,
                reason: grant.reason,
                userId: actor.id,
              },
              select: { id: true },
            });
          }

          /*
           * La vente passe à `REFUNDED` : elle **sort** du chiffre
           * d'affaires (agrégat commercial) mais **reste** dans l'agrégat de
           * caisse de son shift d'origine (`D9`).
           */
          await tx.sale.update({
            where: { id: currentSale.id },
            data: { status: TicketStatus.REFUNDED },
            select: { id: true },
          });

          /*
           * La **trace** (`SEC-01`, `D10`) est écrite dans la **même**
           * transaction que l'écriture métier : une trace impossible annule
           * l'opération entière.
           */
          await appendSaleAuditEntry(
            tx,
            actor.id,
            REFUND_AUDIT_ACTIONS.REFUNDED,
            {
              saleId: currentSale.id,
              invoiceNo: currentSale.invoiceNo,
              totalAmount: currentSale.totalAmount.toFixed(2),
              cashAmount: breakdown.cash.toFixed(2),
              momoAmount: breakdown.momo.toFixed(2),
              orangeAmount: breakdown.orange.toFixed(2),
              creditAmount: breakdown.credit.toFixed(2),
              reason: grant.reason,
              loyaltyPointsRestored,
              ...(loyaltyPointsRedeemedRestored > 0
                ? { loyaltyPointsRedeemedRestored }
                : {}),
              stockRestored: formatQuantity(restoredQuantity),
              authorId: actor.id,
              occurredAt: new Date().toISOString(),
            },
          );

          return {
            invoiceNo: currentSale.invoiceNo,
            totalAmount: currentSale.totalAmount.toFixed(2),
            cashAmount: breakdown.cash.toFixed(2),
            momoAmount: breakdown.momo.toFixed(2),
            orangeAmount: breakdown.orange.toFixed(2),
            creditAmount: breakdown.credit.toFixed(2),
            loyaltyPointsRestored,
            loyaltyPointsRedeemedRestored,
            debtSettled: currentSale.debt !== null,
            restockedLines: currentSale.items
              .filter((item) => item.product.trackStock)
              .map((item) => ({
                productId: item.productId,
                name: item.product.name,
                quantity: formatQuantity(item.quantity),
                unitPrice: item.unitPrice.toFixed(2),
                totalAmount: item.totalPrice.toFixed(2),
                trackStock: true,
              })),
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      return { ok: true, code: null, data };
    } catch (error) {
      if (isRetryableConflict(error) && attempt < REFUND_MAX_ATTEMPTS) {
        await delay(REFUND_RETRY_DELAY_MS);
        continue;
      }

      return { ok: false, code: mapRefundError(error), data: null };
    }
  }

  return { ok: false, code: "refund-conflict", data: null };
}

/**
 * Retrouve le **shift courant** du remboursement — `CDC v2.19`.
 *
 * Le shift du **caissier** est préféré : l'argent sort du **tiroir** de
 * celui qui gère la caisse. À défaut, le **premier** shift ouvert de la
 * boutique est retenu — un remboursement exige de toute façon un tiroir
 * identifié.
 *
 * @param cashierId Identifiant du caissier demandeur.
 * @returns Le shift ouvert, ou `null`.
 */
async function findRefundShift(
  cashierId: string,
): Promise<{ readonly id: string } | null> {
  const own = await prisma.shift.findFirst({
    where: { closedAt: null, cashierId },
    orderBy: { openedAt: "desc" },
    select: { id: true },
  });

  if (own !== null) {
    return own;
  }

  const openShift = await prisma.shift.findFirst({
    where: { closedAt: null },
    orderBy: { openedAt: "desc" },
    select: { id: true },
  });

  return openShift;
}
