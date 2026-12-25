import { Prisma, TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  toCashMovementType,
  type CashMovementView,
  type CurrentRegisterView,
  type OpenShiftView,
  type RegisterView,
  type ShiftHistoryFilters,
  type ShiftSummaryView,
} from "@/lib/pos-shift";

import { sumCashReceived, type ShiftSaleCashInput } from "./shift-math";

/**
 * Lecture du module **caisse** — `FCT-201`, `FCT-204`, `FCT-205`, `RG-020`,
 * `RG-022`.
 *
 * ## Ce module ne **modifie** rien
 *
 * Toutes les écritures passent par `src/server/cash/shift-service.ts`, appelé
 * **exclusivement** depuis des Server Actions (`NFR-03`). Ce module ne fait
 * que lire.
 *
 * ## Aucune donnée de clôture ne transite vers le caissier
 *
 * Les vues destinées à l'écran de caisse (`OpenShiftView`) ne portent **ni**
 * le montant attendu **ni** l'écart : le caissier ne peut pas les voir, même
 * par un chemin indirect (`RG-021`, `AD-10`). Le Rapport Z, lui, les porte —
 * il est réservé aux porteurs de la permission `reports` (`AD-09`).
 */

/** Nombre maximal de shifts listés par l'historique. */
export const SHIFT_HISTORY_LIMIT = 200;

/**
 * Convertit un mouvement de caisse en vue sérialisable.
 *
 * @param movement Mouvement lu en base.
 * @returns La vue.
 */
function toMovementView(movement: {
  id: string;
  type: string;
  amount: Prisma.Decimal;
  reason: string;
  createdAt: Date;
}): CashMovementView {
  return {
    id: movement.id,
    type: toCashMovementType(movement.type),
    amount: movement.amount.toString(),
    reason: movement.reason,
    createdAt: movement.createdAt.toISOString(),
  };
}

/**
 * Convertit une caisse lue en base en vue sérialisable.
 *
 * @param register Caisse lue en base.
 * @returns La vue.
 */
function toRegisterView(register: {
  id: string;
  name: string;
  isActive: boolean;
  shifts: readonly { readonly id: string }[];
}): RegisterView {
  return {
    id: register.id,
    name: register.name,
    hasOpenShift: register.shifts.length > 0,
    isActive: register.isActive,
  };
}

/**
 * Liste **toutes** les **caisses** de la boutique — `FCT-201`, `AD-15`,
 * `FCT-207`.
 *
 * Chaque caisse indique si un shift y est ouvert : l'interface peut ainsi
 * refuser l'ouverture d'un second shift avant même la transaction.
 *
 * ## Une caisse désactivée **reste visible** (`FCT-207`, `R5`)
 *
 * Cette liste alimente l'**historique des shifts** (`/reports/shifts`) : une
 * caisse qui a servi ne disparaît jamais de l'historique, elle n'est pas
 * réécrite. Le **sélecteur** de caisse de l'écran d'ouverture, lui, utilise
 * {@link listActiveRegisters}.
 *
 * @returns Les caisses, avec leur état d'ouverture et leur état actif.
 */
export async function listRegisters(): Promise<RegisterView[]> {
  const registers = await prisma.register.findMany({
    orderBy: { name: "asc" },
    include: {
      shifts: {
        where: { closedAt: null },
        select: { id: true },
      },
    },
  });

  return registers.map(toRegisterView);
}

/**
 * Liste les **caisses actives** de la boutique — `FCT-201`, `FCT-207`, `R8`.
 *
 * C'est cette liste qui alimente le **sélecteur de caisse de l'écran
 * d'ouverture** (`/pos/shift`) : une caisse désactivée n'y est **jamais**
 * proposée. Le refus reste **serveur** (`register-disabled`) : l'interface
 * n'est qu'un confort, jamais une garantie.
 *
 * @returns Les caisses actives, avec leur état d'ouverture.
 */
export async function listActiveRegisters(): Promise<RegisterView[]> {
  const registers = await prisma.register.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    include: {
      shifts: {
        where: { closedAt: null },
        select: { id: true },
      },
    },
  });

  return registers.map(toRegisterView);
}

/**
 * Caisse affichée dans la **console d'administration des caisses**.
 *
 * Elle est **distincte** de {@link RegisterView} : la vue d'écran de caisse ne
 * porte que l'état d'ouverture, la vue d'administration porte en plus les
 * **compteurs** d'activité du poste de travail et sa **consolidation
 * financière** (`P13.5`).
 */
export interface AdminRegisterView {
  /** Identifiant de la caisse. */
  readonly id: string;
  /** Nom de la caisse. */
  readonly name: string;
  /** `false` si la caisse est désactivée (elle reste affichée : `FCT-207`). */
  readonly isActive: boolean;
  /** `true` si un shift est ouvert sur cette caisse. */
  readonly hasOpenShift: boolean;
  /**
   * `true` si la caisse est **ouverte** — elle porte un shift ouvert
   * (`AD-15`), `false` si elle est **fermée**.
   */
  readonly isOpen: boolean;
  /** Nombre de shifts portés par la caisse (historique). */
  readonly shiftCount: number;
  /** **Volume de ventes** de la caisse. */
  readonly salesCount: number;
  /**
   * **CA encaissé** de la caisse — cumul des ventes **encaissées** (`PAID`),
   * en **chaîne décimale exacte** à deux décimales (`RG-014`).
   */
  readonly salesTotal: string;
  /**
   * **Dernier fond déclaré** par la caisse — `startingCash` du shift le plus
   * récent, `null` si la caisse n'a **jamais** porté de shift.
   */
  readonly lastDeclaredFloat: string | null;
}

/**
 * Lit le **dernier fond déclaré** de chaque caisse — `FCT-201`, `RG-020`.
 *
 * ## Pourquoi une requête SQL
 *
 * Le fond déclaré est le `startingCash` du shift **le plus récent** de la
 * caisse : c'est un « dernier par groupe », qu'aucun agrégat (`_count`,
 * `_sum`, `groupBy`) n'exprime. La lecture est donc confiée à PostgreSQL,
 * qui la rend en **un seul aller-retour** par `DISTINCT ON` — sans
 * N+1 (`NFR-01`) et sans charger les shifts en mémoire.
 *
 * La requête est **paramétrée** (`Prisma.sql`) : aucune valeur n'y est
 * concaténée. Elle est **en lecture** : elle n'écrit rien (`NFR-03`).
 *
 * Le montant est rendu par `.toString()` — **exactement** comme
 * {@link getLastStartingCash} : les deux lectures produisent la **même**
 * chaîne pour une même caisse (`RG-014`).
 *
 * @returns Les montants, par identifiant de caisse.
 */
async function readLastDeclaredFloats(): Promise<Map<string, string>> {
  const rows = await prisma.$queryRaw<
    ReadonlyArray<{
      readonly registerId: string;
      readonly startingCash: Prisma.Decimal;
    }>
  >(Prisma.sql`
    SELECT DISTINCT ON ("registerId")
      "registerId",
      "startingCash"
    FROM "Shift"
    ORDER BY "registerId" ASC, "openedAt" DESC, "id" ASC
  `);

  return new Map(rows.map((row) => [row.registerId, row.startingCash.toString()]));
}

/**
 * Liste les caisses pour la **console d'administration** — `FCT-206`,
 * `FCT-207`, `FCT-205`.
 *
 * ## Une caisse désactivée **reste visible** (`FCT-207`, `R5`)
 *
 * La console liste **toutes** les caisses de la boutique, désactivées
 * comprises : une caisse qui a servi reste consultable — son historique de
 * shifts et son volume de ventes ne disparaissent jamais. La désactivation
 * retire la caisse du **sélecteur** d'ouverture (cf. {@link listActiveRegisters}),
 * elle ne l'efface pas.
 *
 * ## Les compteurs sont **calculés en base** (`NFR-01`)
 *
 * `shiftCount` et `salesCount` proviennent d'un **comptage en base**
 * (`_count`, agrégation SQL) : le serveur ne charge **jamais** les ventes en
 * mémoire pour les compter. La console reste donc peu coûteuse, quel que
 * soit le nombre de tickets passés par la caisse.
 *
 * ## La consolidation est **exacte** (`RG-014`)
 *
 * - `salesTotal` est le **CA encaissé** de la caisse : le cumul des ventes
 *   **encaissées** (`PAID`), tel que le tableau de bord le calcule
 *   (`src/server/analytics/sales.ts`). La vente **remboursée** (`REFUNDED`)
 *   et le ticket **suspendu** (`OPEN`) sont **exclus** : ce ne sont pas des
 *   ventes encaissées. La somme est faite **en base** (`_sum`) et rendue en
 *   **chaîne décimale exacte** à **deux décimales** — jamais en `Float`.
 * - `lastDeclaredFloat` est le `startingCash` du shift **le plus récent** de
 *   la caisse : c'est une **déclaration** du caissier, jamais un montant
 *   calculé (`RG-020`). `null` si la caisse n'a jamais porté de shift.
 * - `isOpen` dit si la caisse est **ouverte** (elle porte un shift ouvert) ou
 *   **fermée** : l'état est lu sur les **shifts** — la source de vérité — et
 *   non sur le champ dénormalisé `Register.isOpen`, que le domaine maintient
 *   dans la **même transaction** que l'ouverture et la clôture
 *   (`src/server/cash/shift-service.ts`).
 *
 * La période du cumul est **totale** (depuis l'origine) : l'écran de la
 * console n'ouvre pas de filtre de période à ce lot.
 *
 * ## La fonction est **lectrice** (`NFR-03`)
 *
 * Aucune écriture : ni caisse, ni shift, ni journal d'audit n'est touché. La
 * console se contente de lire l'état du référentiel.
 *
 * @returns Les caisses, triées par nom croissant.
 */
export async function listRegistersForAdmin(): Promise<AdminRegisterView[]> {
  const [registers, openShifts, paidSales, lastFloats] = await Promise.all([
    /*
     * Compteurs de la caisse : nombre de shifts portés (historique complet) et
     * volume de ventes **encaissées** (`PAID`). Le ticket suspendu (`OPEN`)
     * et la vente annulée (`CANCELLED`) ne sont pas des ventes : ils n'y
     * entrent pas. La vente remboursée (`REFUNDED`) est un **retour** de
     * marchandise : elle est comptée par le Rapport Z au titre des mouvements
     * de caisse (`REFUND`), pas au titre du volume de ventes — d'où la même
     * convention que le Rapport Z (`FCT-204`) et que l'historique des shifts
     * (`FCT-205`).
     */
    prisma.register.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        isActive: true,
        _count: {
          select: {
            shifts: true,
            sales: { where: { status: TicketStatus.PAID } },
          },
        },
      },
    }),
    /*
     * Shifts **ouverts**, agrégés par caisse : l'état d'ouverture est lu sur
     * les shifts eux-mêmes (source de vérité), et non sur le champ dénormalisé
     * `Register.isOpen`. L'agrégat est calculé **en base** : le serveur ne
     * charge pas les shifts en mémoire.
     */
    prisma.shift.groupBy({
      by: ["registerId"],
      where: { closedAt: null },
      _count: { _all: true },
    }),
    /*
     * **CA encaissé** par caisse : la somme est faite **en base** (`_sum`),
     * sur les seules ventes **encaissées** (`PAID`). Le résultat est un
     * `Decimal` : il n'a jamais transité par un `Float` (`RG-014`).
     */
    prisma.sale.groupBy({
      by: ["registerId"],
      where: { status: TicketStatus.PAID },
      _sum: { totalAmount: true },
    }),
    /*
     * **Dernier fond déclaré** par caisse : un aller-retour unique
     * (`DISTINCT ON`), sans N+1 (`NFR-01`).
     */
    readLastDeclaredFloats(),
  ]);

  const openShiftCounts = new Map(
    openShifts.map((group) => [group.registerId, group._count._all]),
  );

  const salesTotals = new Map(
    paidSales.map((group) => [group.registerId, group._sum.totalAmount]),
  );

  return registers.map((register) => {
    const isOpen = (openShiftCounts.get(register.id) ?? 0) > 0;
    const total = salesTotals.get(register.id) ?? null;

    return {
      id: register.id,
      name: register.name,
      isActive: register.isActive,
      hasOpenShift: isOpen,
      isOpen,
      shiftCount: register._count.shifts,
      salesCount: register._count.sales,
      salesTotal: (total ?? new Prisma.Decimal(0)).toFixed(2),
      lastDeclaredFloat: lastFloats.get(register.id) ?? null,
    };
  });
}

/**
 * Lit le **dernier fond de caisse déclaré** sur une caisse — `FCT-201`.
 *
 * Ce montant est proposé par défaut à l'ouverture : le caissier retrouve la
 * valeur qu'il avait lui-même déclarée au shift précédent, et la corrige
 * si nécessaire. Il ne s'agit en aucun cas d'un montant calculé par le
 * système : le fond de caisse reste une **déclaration** du caissier
 * (`RG-020`).
 *
 * @param registerId Identifiant de la caisse.
 * @returns Le montant, en chaîne décimale exacte, ou `null` si aucun shift
 *          antérieur n'existe sur cette caisse.
 */
export async function getLastStartingCash(
  registerId: string,
): Promise<string | null> {
  const previous = await prisma.shift.findFirst({
    where: { registerId },
    orderBy: { openedAt: "desc" },
    select: { startingCash: true },
  });

  return previous === null ? null : previous.startingCash.toString();
}

/**
 * Liste les **caissiers** (utilisateurs actifs) — `FCT-205`.
 *
 * @returns Les caissiers, triés par nom.
 */
export async function listCashiers(): Promise<
  readonly { readonly id: string; readonly name: string }[]
> {
  const users = await prisma.user.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return users.map((user) => ({ id: user.id, name: user.name }));
}

/**
 * Lit le shift **ouvert** d'une caisse — `FCT-201`, `AD-15`.
 *
 * @param registerId Identifiant de la caisse.
 * @returns Le shift ouvert, ou `null` si la caisse n'en porte aucun.
 */
export async function getOpenShiftForRegister(
  registerId: string,
): Promise<OpenShiftView | null> {
  const shift = await prisma.shift.findFirst({
    where: { registerId, closedAt: null },
    orderBy: { openedAt: "desc" },
    include: {
      register: { select: { name: true } },
      cashier: { select: { name: true } },
      cashMovements: { orderBy: { createdAt: "asc" } },
    },
  });

  if (shift === null) {
    return null;
  }

  return {
    id: shift.id,
    registerId: shift.registerId,
    registerName: shift.register.name,
    cashierId: shift.cashierId,
    cashierName: shift.cashier.name,
    openedAt: shift.openedAt.toISOString(),
    startingCash: shift.startingCash.toString(),
    movements: shift.cashMovements.map(toMovementView),
  };
}

/**
 * Lit le shift **ouvert du caissier** — `FCT-201`, `AD-15`, `AD-16`.
 *
 * ## C'est le shift **du caissier connecté**
 *
 * Le poste de travail est **mobile** : un caissier encaisse sur une caisse
 * et peut en changer. Le terminal `/pos` doit donc porter **le shift du
 * caissier connecté** — et non « le premier shift ouvert de la boutique ».
 * Sans cette distinction, deux caisses et deux caissiers suffiraient à
 * afficher à l'un le poste, le fond de caisse et le volume de ventes de
 * l'autre.
 *
 * Le shift retourné est le **plus récent** du caissier : il ne peut y en
 * avoir qu'un d'ouvert (le serveur refuse d'en ouvrir un second, cf.
 * `checkShiftOpening`).
 *
 * @param cashierId Identifiant du caissier connecté.
 * @returns Le shift ouvert du caissier, ou `null` s'il n'en porte aucun.
 */
export async function getOpenShiftForCashier(
  cashierId: string,
): Promise<OpenShiftView | null> {
  const shift = await prisma.shift.findFirst({
    where: { cashierId, closedAt: null },
    orderBy: { openedAt: "desc" },
    include: {
      register: { select: { name: true } },
      cashier: { select: { name: true } },
      cashMovements: { orderBy: { createdAt: "asc" } },
    },
  });

  if (shift === null) {
    return null;
  }

  return {
    id: shift.id,
    registerId: shift.registerId,
    registerName: shift.register.name,
    cashierId: shift.cashierId,
    cashierName: shift.cashier.name,
    openedAt: shift.openedAt.toISOString(),
    startingCash: shift.startingCash.toString(),
    movements: shift.cashMovements.map(toMovementView),
  };
}

/**
 * Lit la **caisse courante** du caissier — `FCT-201`, `AD-16`.
 *
 * ## C'est une lecture **légère**
 *
 * L'en-tête de l'application affiche en permanence la caisse sur laquelle le
 * caissier encaisse. Cette lecture est donc faite **à chaque rendu** : elle
 * ne charge que **deux champs** — l'identifiant et le nom de la caisse —
 * **aucun** montant, **aucun** mouvement, **aucune** vente. Le fond de
 * caisse, le solde et le volume de ventes ne sont jamais lus ici.
 *
 * @param cashierId Identifiant du caissier connecté.
 * @returns La caisse courante, ou `null` si le caissier n'a aucun shift
 *          ouvert.
 */
export async function getCurrentRegisterForCashier(
  cashierId: string,
): Promise<CurrentRegisterView | null> {
  const shift = await prisma.shift.findFirst({
    where: { cashierId, closedAt: null },
    orderBy: { openedAt: "desc" },
    select: {
      registerId: true,
      register: { select: { name: true } },
    },
  });

  if (shift === null) {
    return null;
  }

  return {
    registerId: shift.registerId,
    registerName: shift.register.name,
  };
}

/**
 * Convertit une borne de date `YYYY-MM-DD` en instant de début de journée.
 *
 * @param value Date lue.
 * @returns L'instant de début de journée (heure locale du serveur).
 */
function startOfDay(value: string): Date {
  const date = new Date(`${value}T00:00:00.000`);

  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

/**
 * Convertit une borne de date `YYYY-MM-DD` en instant de fin de journée.
 *
 * @param value Date lue.
 * @returns L'instant de fin de journée (heure locale du serveur).
 */
function endOfDay(value: string): Date {
  const date = new Date(`${value}T23:59:59.999`);

  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

/**
 * Liste l'**historique des shifts** — `FCT-205`.
 *
 * Les filtres (caisse, caissier, période) sont appliqués **en base** ; le
 * serveur ne renvoie que les lignes demandées.
 *
 * @param filters Filtres demandés.
 * @returns Les shifts, du plus récent au plus ancien.
 */
export async function listShiftHistory(
  filters: ShiftHistoryFilters,
): Promise<ShiftSummaryView[]> {
  const openedAt: Prisma.DateTimeFilter | undefined =
    filters.from !== null && filters.to !== null
      ? { gte: startOfDay(filters.from), lte: endOfDay(filters.to) }
      : filters.from !== null
        ? { gte: startOfDay(filters.from) }
        : filters.to !== null
          ? { lte: endOfDay(filters.to) }
          : undefined;

  const shifts = await prisma.shift.findMany({
    where: {
      ...(filters.registerId !== null ? { registerId: filters.registerId } : {}),
      ...(filters.cashierId !== null ? { cashierId: filters.cashierId } : {}),
      ...(openedAt !== undefined ? { openedAt } : {}),
    },
    orderBy: { openedAt: "desc" },
    take: SHIFT_HISTORY_LIMIT,
    include: {
      register: { select: { name: true } },
      cashier: { select: { name: true } },
    },
  });

  if (shifts.length === 0) {
    return [];
  }

  const sales = await prisma.sale.groupBy({
    by: ["shiftId"],
    where: {
      shiftId: { in: shifts.map((shift) => shift.id) },
      status: TicketStatus.PAID,
    },
    _sum: { totalAmount: true },
    _count: { _all: true },
  });

  const salesByShift = new Map(
    sales.map((sale) => [
      sale.shiftId,
      {
        total: sale._sum.totalAmount ?? new Prisma.Decimal(0),
        count: sale._count._all,
      },
    ]),
  );

  return shifts.map((shift) => {
    const aggregated = salesByShift.get(shift.id);

    return {
      id: shift.id,
      registerName: shift.register.name,
      cashierName: shift.cashier.name,
      openedAt: shift.openedAt.toISOString(),
      closedAt: shift.closedAt === null ? null : shift.closedAt.toISOString(),
      salesCount: aggregated?.count ?? 0,
      revenue: (aggregated?.total ?? new Prisma.Decimal(0)).toString(),
      difference:
        shift.cashDifference === null ? null : shift.cashDifference.toString(),
    };
  });
}

/**
 * Somme le **cash encaissé** par les ventes encaissées d'un shift — `RG-022`.
 *
 * ## C'est l'agrégat de **caisse**
 *
 * Les ventes **remboursées** (`REFUNDED`) y sont **comptées** : l'argent
 * est entré dans le tiroir du shift où la vente a eu lieu, il y reste
 * compté. La **sortie** correspondante est portée par le mouvement `REFUND`
 * (`CDC v2.19`).
 *
 * @param shiftId Identifiant du shift.
 * @returns Le total des espèces entrées dans le tiroir.
 */
export async function sumShiftCashReceived(
  shiftId: string,
): Promise<Prisma.Decimal> {
  const sales = await prisma.sale.findMany({
    where: {
      shiftId,
      status: { in: [TicketStatus.PAID, TicketStatus.REFUNDED] },
    },
    select: {
      status: true,
      paymentMethod: true,
      amountTendered: true,
      changeGiven: true,
      payments: { select: { method: true, amount: true } },
    },
  });

  const inputs: ShiftSaleCashInput[] = sales.map((sale) => ({
    status: sale.status,
    paymentMethod: sale.paymentMethod,
    amountTendered: sale.amountTendered,
    changeGiven: sale.changeGiven,
    payments: sale.payments.map((payment) => ({
      method: payment.method,
      amount: payment.amount,
    })),
  }));

  return sumCashReceived(inputs);
}

/**
 * Somme les **mouvements de caisse** d'un shift par type — `RG-022`.
 *
 * Le **remboursement** (`REFUND`, `CDC v2.19`) est une **sortie** : son
 * total est renvoyé à part, pour ne jamais être confondu avec un Pay-Out.
 *
 * @param shiftId Identifiant du shift.
 * @returns Les totaux Pay-In, Pay-Out et remboursement.
 */
export async function sumShiftCashMovements(shiftId: string): Promise<{
  readonly payInTotal: Prisma.Decimal;
  readonly payOutTotal: Prisma.Decimal;
  readonly refundTotal: Prisma.Decimal;
}> {
  const movements = await prisma.shiftCashMovement.findMany({
    where: { shiftId },
    select: { type: true, amount: true },
  });

  const payInTotal = movements
    .filter((movement) => movement.type === "PAY_IN")
    .reduce(
      (total, movement) => total.plus(movement.amount),
      new Prisma.Decimal(0),
    );

  const payOutTotal = movements
    .filter((movement) => movement.type === "PAY_OUT")
    .reduce(
      (total, movement) => total.plus(movement.amount),
      new Prisma.Decimal(0),
    );

  const refundTotal = movements
    .filter((movement) => movement.type === "REFUND")
    .reduce(
      (total, movement) => total.plus(movement.amount),
      new Prisma.Decimal(0),
    );

  return { payInTotal, payOutTotal, refundTotal };
}
