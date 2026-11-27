import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  aggregateCustomerDebtLevel,
  cameroonBusinessDate,
  computeCreditGauge,
  computeCustomerOutstandingCents,
  computeDebtDaysLate,
  computeDebtLevel,
  isUrgentDebt,
  type CreditGauge,
  type OutstandingDebtSnapshot,
} from "@/lib/customers-debts";
import {
  CUSTOMER_AUDIT_ACTIONS,
  type CustomerActionResult,
  type CustomerDeletionRefusalReason,
} from "@/lib/customers-messages";
import {
  extractPhoneDigits,
  normalizeCameroonPhoneOrNull,
} from "@/lib/customers-phone";
import type {
  CustomerDebtListResult,
  CustomerDebtSortKey,
  CustomerDebtView,
  CustomerListItem,
  CustomerListResult,
} from "@/lib/customers-types";
import { centsToDecimalString, parseCents } from "@/lib/pos-cart";

import { appendCustomerAuditEntry, type CustomerAuditChange } from "./audit";
import { canManageCustomers } from "./guards";
import {
  validateCustomerInput,
  type NormalizedCustomer,
  type RawCustomerInput,
} from "./validation";
import type { CustomerActor } from "./actor";

/**
 * Service du **carnet clients** — `FCT-701`, `FCT-702`, `FCT-703`, `RG-018`,
 * `RG-029`, décisions `D2`, `D3`, `D6`, `D7`, `D8`, `D9` et `D10` de
 * l'architecte (sous-lot `P4.1`).
 *
 * ## Règles d'architecture
 *
 * - **toutes** les écritures passent par ce module, appelé **exclusivement**
 *   depuis des Server Actions (`NFR-03`) : aucun composant client n'accède à
 *   la base, aucun SQL n'est écrit à la main ;
 * - chaque écriture métier et son entrée de journal sont **atomiques** : elles
 *   partagent la même transaction Prisma (`SEC-01`, `D10`) ;
 * - les permissions sont revérifiées **ici**, côté serveur : l'interface ne
 *   fait que refléter ces règles (`D9`) ;
 * - les montants ne transitent **jamais** par un `Float` : ils sont lus et
 *   écrits en `Decimal` (`RG-014`), et manipulés en centimes entiers entre le
 *   domaine et la base.
 *
 * ## Le serveur est l'**autorité** (`D6`, `D7`)
 *
 * L'encours, le statut d'une dette et la jauge du plafond sont **recalculés**
 * à chaque lecture, à partir des dettes **non soldées** et de la date du
 * jour : le client ne peut donc pas annoncer un encours favorable.
 *
 * ## La suppression est **refusée** si le client a un historique (`D2`)
 *
 * Un client qui porte des **ventes** ou des **dettes** n'est pas supprimé :
 * la traçabilité commerciale doit rester intacte (précédent `FCT-601`, même
 * règle pour les fournisseurs). Le refus est **tracé** avec son motif
 * (`D10`).
 */

/**
 * Taille de page de la **liste des clients** — `D12`.
 */
export const CUSTOMER_PAGE_SIZE = 20;

/**
 * Construit une réponse d'échec.
 *
 * @param code Code d'erreur applicatif.
 * @param targetId Identifiant du client visé (`null` si inconnu).
 * @returns La réponse d'échec.
 */
function failure(
  code: CustomerActionResult["code"],
  targetId: string | null = null,
): CustomerActionResult {
  return { ok: false, code, targetId };
}

/**
 * Vérifie si une erreur Prisma correspond à une violation d'unicité.
 *
 * @param error Erreur capturée.
 * @returns `true` si l'erreur est une violation de contrainte unique (`P2002`).
 */
function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Construit le filtre de **recherche** des clients — `D12`.
 *
 * La recherche porte sur le **nom** (insensible à la casse) et sur le
 * **téléphone** : les chiffres de la saisie sont comparés à la valeur
 * stockée (qui ne contient que des chiffres), et la forme **normalisée** du
 * numéro est également recherchée — `678123456` et `+237 6 78 12 34 56`
 * désignent donc le même client.
 *
 * @param search Terme recherché.
 * @returns Le filtre Prisma, ou `null` si aucun filtre n'est nécessaire.
 */
function buildCustomerSearchFilter(
  search: string,
): Prisma.CustomerWhereInput | null {
  const trimmed = search.trim();

  if (trimmed.length === 0) {
    return null;
  }

  const digits = extractPhoneDigits(trimmed);
  const normalizedPhone = normalizeCameroonPhoneOrNull(trimmed);

  const conditions: Prisma.CustomerWhereInput[] = [
    { name: { contains: trimmed, mode: "insensitive" } },
  ];

  if (digits.length > 0) {
    conditions.push({ phone: { contains: digits } });
  }

  if (normalizedPhone !== null) {
    conditions.push({ phone: normalizedPhone });
  }

  return { OR: conditions };
}

/**
 * Instantanés de dettes d'un client, prêts pour le calcul d'encours.
 */
interface CustomerDebtSnapshot {
  /** Total de la dette, en centimes. */
  readonly totalAmountCents: number;
  /** Déjà réglé, en centimes. */
  readonly paidAmountCents: number;
  /** Statut persistant de la dette. */
  readonly status: OutstandingDebtSnapshot["status"];
  /** Échéance (date civile). */
  readonly dueDate: string;
}

/**
 * Sérialise un montant `Decimal(12, 2)` en **chaîne décimale canonique**
 * (`"50000.00"`).
 *
 * Prisma sérialise un `Decimal` sans zéros inutiles (`"50000"`), alors que
 * la saisie normalisée porte toujours deux décimales (`"50000.00"`) : sans
 * cette canonicalisation, la **comparaison** de l'état courant et de l'état
 * demandé lors d'une modification annoncerait un changement à chaque
 * enregistrement, et la trace d'audit (`D10`) porterait un faux champ
 * modifié.
 *
 * @param value Montant de la base.
 * @returns La chaîne décimale canonique.
 */
function toDecimalString(value: Prisma.Decimal): string {
  return value.toFixed(2);
}

/**
 * Convertit un montant `Decimal(12, 2)` en **centimes entiers**.
 *
 * Un montant illisible ne doit **jamais** faire disparaître une dette du
 * carnet ni un client de la liste : il vaut **zéro** centimes, et la ligne
 * est **conservée**. Le cas est purement défensif — la colonne `Decimal(12,
 * 2)` produit toujours une valeur lisible — mais une disparition silencieuse
 * ferait **sous-estimer l'encours** d'un client, donc **sous-estimer** son
 * risque de crédit (`RG-015`).
 *
 * @param value Montant de la base.
 * @returns Le montant en centimes.
 */
function toCents(value: Prisma.Decimal): number {
  return parseCents(toDecimalString(value)) ?? 0;
}

/**
 * Charge les dettes **non soldées** d'un lot de clients — `D6`.
 *
 * Les dettes `PAID` sont **exclues** : elles ne sont plus dues. Une dette
 * échue reste non soldée : elle continue donc de peser sur l'encours.
 *
 * @param customerIds Identifiants des clients.
 * @returns Les instantanés de dettes, indexés par client.
 */
async function loadOutstandingDebts(
  customerIds: readonly string[],
): Promise<Map<string, readonly CustomerDebtSnapshot[]>> {
  const debts = new Map<string, CustomerDebtSnapshot[]>();

  if (customerIds.length === 0) {
    return debts;
  }

  const rows = await prisma.debt.findMany({
    where: {
      customerId: { in: [...customerIds] },
      status: { not: "PAID" },
    },
    select: {
      customerId: true,
      totalAmount: true,
      paidAmount: true,
      status: true,
      dueDate: true,
    },
  });

  for (const row of rows) {
    const snapshots = debts.get(row.customerId) ?? [];

    snapshots.push({
      totalAmountCents: toCents(row.totalAmount),
      paidAmountCents: toCents(row.paidAmount),
      status: row.status,
      dueDate: cameroonBusinessDate(row.dueDate),
    });

    debts.set(row.customerId, snapshots);
  }

  return debts;
}

/**
 * Construit les fiches clients à partir de leurs dettes — `D6`, `D7`, `D8`.
 *
 * @param customers Clients lus en base.
 * @param debts Dettes non soldées, indexés par client.
 * @param today Date de référence du calcul des statuts (`AAAA-MM-JJ`).
 * @returns Les fiches clients, dans l'ordre reçu.
 */
function toCustomerListItems(
  customers: readonly {
    readonly id: string;
    readonly name: string;
    readonly phone: string;
    readonly address: string | null;
    readonly preferredLang: "FR" | "EN";
    readonly creditLimit: Prisma.Decimal;
    readonly loyaltyPoints: number;
    readonly createdAt: Date;
    readonly _count: { readonly sales: number; readonly debts: number };
  }[],
  debts: ReadonlyMap<string, readonly CustomerDebtSnapshot[]>,
  today: string,
): CustomerListItem[] {
  const items: CustomerListItem[] = [];

  for (const customer of customers) {
    const snapshots = debts.get(customer.id) ?? [];
    const outstandingCents = computeCustomerOutstandingCents(snapshots);
    const creditLimitCents = toCents(customer.creditLimit);

    const levels = snapshots.map((snapshot) =>
      computeDebtLevel(snapshot.dueDate, today),
    );

    items.push({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      preferredLang: customer.preferredLang,
      creditLimit: toDecimalString(customer.creditLimit),
      loyaltyPoints: customer.loyaltyPoints,
      outstanding: centsToDecimalString(outstandingCents),
      debtCount: snapshots.length,
      level: aggregateCustomerDebtLevel(levels),
      gauge: computeCreditGauge({
        consumedCents: outstandingCents,
        limitCents: creditLimitCents,
      }),
      hasHistory: customer._count.sales > 0 || customer._count.debts > 0,
      createdAt: customer.createdAt.toISOString(),
    });
  }

  return items;
}

/**
 * Liste les clients — recherche et pagination **côté serveur** — `D12`.
 *
 * @param params Recherche, page demandée, taille de page et date de
 *                référence du calcul des statuts.
 * @returns La page de clients, avec le nombre total de correspondances.
 */
export async function listCustomers(params: {
  /** Terme recherché (nom ou téléphone). */
  readonly search: string;
  /** Page demandée (1-based). */
  readonly page: number;
  /** Taille de page. */
  readonly pageSize?: number;
  /**
   * Date de référence (`AAAA-MM-JJ`) — par défaut, le jour d'affaires.
   *
   * Elle est **injectée** pour que les tests ne dépendent pas d'« aujourd'hui »
   * (`D13`) : le statut affiché reste toujours celui du jour réel en
   * production.
   */
  readonly today?: string;
}): Promise<CustomerListResult> {
  const pageSize = params.pageSize ?? CUSTOMER_PAGE_SIZE;
  const page = Math.max(1, Math.trunc(params.page));
  const filter = buildCustomerSearchFilter(params.search);
  const today = params.today ?? cameroonBusinessDate();

  const [customers, total] = await Promise.all([
    prisma.customer.findMany({
      where: filter ?? {},
      orderBy: [{ name: "asc" }, { phone: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        phone: true,
        address: true,
        preferredLang: true,
        creditLimit: true,
        loyaltyPoints: true,
        createdAt: true,
        _count: { select: { sales: true, debts: true } },
      },
    }),
    prisma.customer.count({ where: filter ?? {} }),
  ]);

  const debts = await loadOutstandingDebts(customers.map((row) => row.id));

  return {
    items: toCustomerListItems(customers, debts, today),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/**
 * Trie le carnet de dettes — `FCT-703`, `D7`, `RG-018`.
 *
 * ## Le tri **par défaut**
 *
 * Les dettes **urgentes** (plus de 30 jours de retard) sont **remontées en
 * tête** de liste (`RG-018`), puis les autres dettes sont classées par
 * **échéance croissante** : la dette la plus ancienne — donc la plus
 * critique — reste en tête.
 *
 * @param debts Dettes à trier.
 * @param sort Clé de tri demandée.
 * @returns Les dettes triées (copie).
 */
export function sortCustomerDebts(
  debts: readonly CustomerDebtView[],
  sort: CustomerDebtSortKey,
): CustomerDebtView[] {
  const byDueDate = (left: CustomerDebtView, right: CustomerDebtView): number =>
    left.dueDate.localeCompare(right.dueDate) ||
    left.customerName.localeCompare(right.customerName);

  const byAmount = (left: CustomerDebtView, right: CustomerDebtView): number => {
    const leftCents = parseCents(left.remainingAmount) ?? 0;
    const rightCents = parseCents(right.remainingAmount) ?? 0;

    return rightCents - leftCents || byDueDate(left, right);
  };

  const byStatus = (left: CustomerDebtView, right: CustomerDebtView): number => {
    const weight = (level: CustomerDebtView["level"]): number =>
      level === "overdue" ? 0 : level === "dueSoon" ? 1 : 2;

    return weight(left.level) - weight(right.level) || byDueDate(left, right);
  };

  const byName = (left: CustomerDebtView, right: CustomerDebtView): number =>
    left.customerName.localeCompare(right.customerName) || byDueDate(left, right);

  const sorted = [...debts];

  switch (sort) {
    case "status":
      sorted.sort(byStatus);
      break;
    case "amount":
      sorted.sort(byAmount);
      break;
    case "dueDate":
      sorted.sort(byDueDate);
      break;
    case "name":
      sorted.sort(byName);
      break;
    case "default":
      sorted.sort((left, right) => {
        if (left.isUrgent !== right.isUrgent) {
          return left.isUrgent ? -1 : 1;
        }

        return byDueDate(left, right);
      });
      break;
  }

  return sorted;
}

/**
 * Liste le **carnet de dettes** — `FCT-703`, `D7`.
 *
 * ## Le carnet ne liste que les dettes **non soldées**
 *
 * Les trois statuts 🟢🟡🔴 sont définis pour les dettes non soldées : une
 * dette soldée (remboursée, `P3.8c`) n'est plus due, elle ne fait donc plus
 * partie de l'encours (`D6`) ni du carnet. Son **historique** complet est
 * livré par `P4.2`.
 *
 * ## La jauge du plafond consommé est jointe à chaque dette (`FCT-703`)
 *
 * La vue dettes doit porter la **jauge visuelle du plafond consommé** : elle
 * est donc calculée ici, par `computeCreditGauge` — **jamais** recalculée par
 * l'interface. La jauge porte sur l'**encours total du client débiteur**
 * (toutes ses dettes non soldées) et sur son **plafond de crédit** : c'est le
 * « plafond consommé » de `RG-015`, identique à celui de la fiche client.
 *
 * @param params Tri demandé et date de référence (injectée pour les tests).
 * @returns Les dettes triées, et le total des restes dus.
 */
export async function listCustomerDebts(params: {
  /** Clé de tri. */
  readonly sort: CustomerDebtSortKey;
  /** Date de référence (`AAAA-MM-JJ`) — par défaut, le jour d'affaires. */
  readonly today?: string;
}): Promise<CustomerDebtListResult> {
  const today = params.today ?? cameroonBusinessDate();

  const rows = await prisma.debt.findMany({
    where: { status: { not: "PAID" } },
    orderBy: [{ dueDate: "asc" }],
    select: {
      id: true,
      customerId: true,
      totalAmount: true,
      paidAmount: true,
      dueDate: true,
      status: true,
      customer: { select: { name: true, phone: true, creditLimit: true } },
    },
  });

  /*
   * L'**encours total** du client débiteur est calculé à partir de **toutes**
   * ses dettes non soldées — et non du seul reste dû de la ligne : c'est lui
   * qui pèse sur le plafond de crédit (`RG-015`, `FCT-703`).
   */
  const snapshotsByCustomer = new Map<string, OutstandingDebtSnapshot[]>();
  const limitCentsByCustomer = new Map<string, number>();

  for (const row of rows) {
    const snapshots = snapshotsByCustomer.get(row.customerId) ?? [];

    snapshots.push({
      totalAmountCents: toCents(row.totalAmount),
      paidAmountCents: toCents(row.paidAmount),
      status: row.status,
    });

    snapshotsByCustomer.set(row.customerId, snapshots);
    limitCentsByCustomer.set(row.customerId, toCents(row.customer.creditLimit));
  }

  const outstandingCentsByCustomer = new Map<string, number>();
  const gaugeByCustomer = new Map<string, CreditGauge>();

  for (const [customerId, snapshots] of snapshotsByCustomer) {
    const outstandingCents = computeCustomerOutstandingCents(snapshots);

    outstandingCentsByCustomer.set(customerId, outstandingCents);
    gaugeByCustomer.set(
      customerId,
      computeCreditGauge({
        consumedCents: outstandingCents,
        limitCents: limitCentsByCustomer.get(customerId) ?? 0,
      }),
    );
  }

  const debts: CustomerDebtView[] = [];
  let totalOutstandingCents = 0;

  for (const row of rows) {
    const remainingCents = Math.max(
      0,
      toCents(row.totalAmount) - toCents(row.paidAmount),
    );

    if (remainingCents <= 0) {
      continue;
    }

    const dueDate = cameroonBusinessDate(row.dueDate);
    const daysLate = computeDebtDaysLate(dueDate, today);
    const outstandingCents = outstandingCentsByCustomer.get(row.customerId) ?? 0;

    totalOutstandingCents += remainingCents;

    debts.push({
      id: row.id,
      customerId: row.customerId,
      customerName: row.customer.name,
      customerPhone: row.customer.phone,
      totalAmount: toDecimalString(row.totalAmount),
      paidAmount: toDecimalString(row.paidAmount),
      remainingAmount: centsToDecimalString(remainingCents),
      dueDate,
      level: computeDebtLevel(dueDate, today),
      daysLate: daysLate > 0 ? daysLate : 0,
      isUrgent: isUrgentDebt(daysLate),
      persistedStatus: row.status,
      outstanding: centsToDecimalString(outstandingCents),
      creditLimit: toDecimalString(row.customer.creditLimit),
      gauge:
        gaugeByCustomer.get(row.customerId) ??
        computeCreditGauge({ consumedCents: 0, limitCents: 0 }),
    });
  }

  return {
    debts: sortCustomerDebts(debts, params.sort),
    total: debts.length,
    totalOutstanding: centsToDecimalString(totalOutstandingCents),
  };
}

/**
 * Vérifie qu'un téléphone **normalisé** n'est pas déjà porté par un autre
 * client — `D3`.
 *
 * @param phone Téléphone canonique.
 * @param excludeCustomerId Client à exclure de la recherche (modification).
 * @returns `true` si un autre client porte déjà ce téléphone.
 */
async function isPhoneTaken(
  phone: string,
  excludeCustomerId?: string,
): Promise<boolean> {
  const existing = await prisma.customer.findUnique({
    where: { phone },
    select: { id: true },
  });

  return existing !== null && existing.id !== excludeCustomerId;
}

/**
 * Crée un client — `FCT-701`, `D2`, `D3`, `D9`, `D10`.
 *
 * @param actor Auteur de l'action (session).
 * @param input Saisie brute du formulaire.
 * @returns Le résultat de l'opération.
 */
export async function createCustomer(
  actor: CustomerActor,
  input: RawCustomerInput,
): Promise<CustomerActionResult> {
  if (!canManageCustomers(actor.capabilities)) {
    return failure("forbidden");
  }

  const validation = validateCustomerInput(input);

  if (!validation.ok) {
    return failure(validation.code);
  }

  const customer = validation.value;

  if (await isPhoneTaken(customer.phone)) {
    return failure("duplicate-phone");
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.customer.create({
        data: {
          name: customer.name,
          phone: customer.phone,
          address: customer.address,
          preferredLang: customer.preferredLang,
          creditLimit: customer.creditLimit,
        },
        select: { id: true },
      });

      await appendCustomerAuditEntry(
        tx,
        actor.id,
        CUSTOMER_AUDIT_ACTIONS.create,
        {
          targetId: row.id,
          targetName: customer.name,
          changedFields: ["name", "phone", "address", "preferredLang", "creditLimit"],
          changes: {
            name: { from: null, to: customer.name },
            phone: { from: null, to: customer.phone },
            address: { from: null, to: customer.address },
            preferredLang: { from: null, to: customer.preferredLang },
            creditLimit: { from: null, to: customer.creditLimit },
          },
          outcome: "applied",
        },
      );

      return row.id;
    });

    return { ok: true, code: null, targetId: created };
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return failure("duplicate-phone");
    }

    return failure("unknown");
  }
}

/**
 * Calcule les champs modifiés entre l'état stocké et le nouvel état.
 *
 * @param current État stocké du client.
 * @param next Client normalisé demandé.
 * @returns Les champs modifiés, avec leur valeur antérieure et nouvelle.
 */
function buildCustomerChanges(
  current: {
    readonly name: string;
    readonly phone: string;
    readonly address: string | null;
    readonly preferredLang: string;
    readonly creditLimit: string;
  },
  next: NormalizedCustomer,
): Record<string, CustomerAuditChange> {
  const changes: Record<string, CustomerAuditChange> = {};

  if (current.name !== next.name) {
    changes["name"] = { from: current.name, to: next.name };
  }

  if (current.phone !== next.phone) {
    changes["phone"] = { from: current.phone, to: next.phone };
  }

  if (current.address !== next.address) {
    changes["address"] = { from: current.address, to: next.address };
  }

  if (current.preferredLang !== next.preferredLang) {
    changes["preferredLang"] = {
      from: current.preferredLang,
      to: next.preferredLang,
    };
  }

  if (current.creditLimit !== next.creditLimit) {
    changes["creditLimit"] = {
      from: current.creditLimit,
      to: next.creditLimit,
    };
  }

  return changes;
}

/**
 * Modifie un client — `FCT-701`, `D2`, `D3`, `D9`, `D10`.
 *
 * ## Ce qui **n'est pas** modifiable
 *
 * - les **points de fidélité** : ils se gagnent par les ventes, aucune
 *   écriture manuelle n'est possible (`D2`) ;
 * - l'**encours** : il se déduit des dettes non soldées (`D6`).
 *
 * @param actor Auteur de l'action (session).
 * @param targetId Identifiant du client à modifier.
 * @param input Saisie brute du formulaire.
 * @returns Le résultat de l'opération.
 */
export async function updateCustomer(
  actor: CustomerActor,
  targetId: string,
  input: RawCustomerInput,
): Promise<CustomerActionResult> {
  if (!canManageCustomers(actor.capabilities)) {
    return failure("forbidden");
  }

  const target = await prisma.customer.findUnique({
    where: { id: targetId },
    select: {
      id: true,
      name: true,
      phone: true,
      address: true,
      preferredLang: true,
      creditLimit: true,
    },
  });

  if (target === null) {
    return failure("not-found", targetId);
  }

  const validation = validateCustomerInput(input);

  if (!validation.ok) {
    return failure(validation.code, targetId);
  }

  const customer = validation.value;

  if (await isPhoneTaken(customer.phone, targetId)) {
    return failure("duplicate-phone", targetId);
  }

  const changes = buildCustomerChanges(
    {
      name: target.name,
      phone: target.phone,
      address: target.address,
      preferredLang: target.preferredLang,
      creditLimit: toDecimalString(target.creditLimit),
    },
    customer,
  );

  try {
    await prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id: targetId },
        data: {
          name: customer.name,
          phone: customer.phone,
          address: customer.address,
          preferredLang: customer.preferredLang,
          creditLimit: customer.creditLimit,
        },
      });

      await appendCustomerAuditEntry(
        tx,
        actor.id,
        CUSTOMER_AUDIT_ACTIONS.update,
        {
          targetId: target.id,
          targetName: customer.name,
          changedFields: Object.keys(changes),
          changes,
          outcome: "applied",
        },
      );
    });
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return failure("duplicate-phone", targetId);
    }

    return failure("unknown", targetId);
  }

  return { ok: true, code: null, targetId };
}

/**
 * Supprime un client — `FCT-701`, `D2`, `D10`.
 *
 * ## Le refus
 *
 * Un client qui porte des **ventes** ou des **dettes** n'est **pas**
 * supprimé : sa suppression effacerait une trace commerciale (précédent
 * `FCT-601`). Le refus est **tracé** avec son motif (`D10`), et l'interface
 * affiche un message explicite.
 *
 * @param actor Auteur de l'action (session).
 * @param targetId Identifiant du client à supprimer.
 * @returns Le résultat de l'opération.
 */
export async function deleteCustomer(
  actor: CustomerActor,
  targetId: string,
): Promise<CustomerActionResult> {
  if (!canManageCustomers(actor.capabilities)) {
    return failure("forbidden");
  }

  const target = await prisma.customer.findUnique({
    where: { id: targetId },
    select: {
      id: true,
      name: true,
      _count: { select: { sales: true, debts: true } },
    },
  });

  if (target === null) {
    return failure("not-found", targetId);
  }

  const refusalReason: CustomerDeletionRefusalReason | null =
    target._count.sales > 0
      ? "has-sales"
      : target._count.debts > 0
        ? "has-debts"
        : null;

  if (refusalReason !== null) {
    await prisma.$transaction(async (tx) => {
      await appendCustomerAuditEntry(
        tx,
        actor.id,
        CUSTOMER_AUDIT_ACTIONS.delete,
        {
          targetId: target.id,
          targetName: target.name,
          outcome: "refused",
          refusalReason,
        },
      );
    });

    return failure("has-history", targetId);
  }

  await prisma.$transaction(async (tx) => {
    await tx.customer.delete({ where: { id: targetId } });

    await appendCustomerAuditEntry(
      tx,
      actor.id,
      CUSTOMER_AUDIT_ACTIONS.delete,
      {
        targetId: target.id,
        targetName: target.name,
        outcome: "applied",
      },
    );
  });

  return { ok: true, code: null, targetId };
}
