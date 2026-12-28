import { buildCsvFileName, formatCsvAmount, type CsvFile } from "@/lib/audit-csv";
import { prisma } from "@/lib/db";
import {
  aggregateCustomerDebtLevel,
  computeCustomerOutstandingCents,
  computeDebtLevel,
  toCameroonCivilDate,
  type CustomerDebtLevel,
} from "@/lib/customers-debts";
import { centsToDecimalString, parseCents } from "@/lib/pos-cart";
import type { CustomerDebtView } from "@/lib/customers-types";

import {
  buildCustomerCsvDocument,
  buildCustomerDebtCsvDocument,
} from "./customer-csv";

/**
 * **Export CSV** du carnet clients et du carnet de dettes — `FCT-707`,
 * `RG-014`, `RG-029`, décisions `D4` à `D6` de l'architecte.
 *
 * ## Le carnet **entier** est exporté
 *
 * L'export ne porte **pas** la page affichée : il porte **tout** le carnet,
 * dans un ordre **stable** (nom, puis téléphone). Un carnet exporté puis
 * réimporté produit donc **le même carnet**.
 *
 * ## Le fichier est produit **côté serveur**
 *
 * Le carnet complet ne transite donc jamais par une page : la Server Action
 * renvoie le contenu du fichier, et le client ne fait que le télécharger.
 *
 * ## Les montants sont **formatés**, jamais flottants
 *
 * Les montants sont des `Decimal` (`RG-014`) : ils sont mis en forme par
 * `formatCsvAmount()` (FCFA sans décimales, séparateur de milliers
 * insécable). Aucune valeur ne transite par un `Float`.
 *
 * ## L'export est une **lecture** (`D5`)
 *
 * Aucun AuditLog n'est écrit : l'export ne produit **aucune** trace.
 */

/** Slug du rapport, utilisé dans le nom du fichier (`D4`). */
const CUSTOMER_CSV_SLUG = "carnet-clients";

/** Slug du rapport, utilisé dans le nom du fichier (`D4`). */
const CUSTOMER_DEBT_CSV_SLUG = "dettes-clients";

/**
 * Nombre maximal de clients exportés — garde-fou mémoire.
 *
 * Un rapport CSV est chargé **en mémoire** (il est ensuite téléchargé par le
 * client) : la lecture est donc bornée. La borne est très largement
 * supérieure au volume d'un carnet de boutique.
 */
const CUSTOMER_CSV_EXPORT_LIMIT = 10_000;

/** Ligne du carnet clients exportée en CSV. */
export interface CustomerCsvRow {
  /** Nom du client, tel que stocké. */
  readonly name: string;
  /** Téléphone canonique. */
  readonly phone: string;
  /** Quartier (`null` si non renseigné). */
  readonly address: string | null;
  /** Langue préférée du client (`FR` ou `EN`). */
  readonly preferredLang: string;
  /** Plafond de crédit (chaîne décimale exacte). */
  readonly creditLimit: string;
  /** Points de fidélité courants (lecture seule). */
  readonly loyaltyPoints: number;
  /** Encours du client (chaîne décimale exacte). */
  readonly outstanding: string;
  /** Nombre de dettes non soldées du client. */
  readonly debtCount: number;
  /** Statut agrégé des dettes du client (`null` si aucune dette). */
  readonly debtLevel: CustomerDebtLevel | null;
  /** Date de création du client (date civile `AAAA-MM-JJ`). */
  readonly createdAt: string;
}

/** Ligne du carnet de dettes exportée en CSV. */
export interface CustomerDebtCsvRow {
  /** Nom du client débiteur. */
  readonly customerName: string;
  /** Téléphone canonique du client. */
  readonly customerPhone: string;
  /** Échéance (date civile `AAAA-MM-JJ`). */
  readonly dueDate: string;
  /** Montant total de la dette (chaîne décimale exacte). */
  readonly totalAmount: string;
  /** Montant déjà réglé (chaîne décimale exacte). */
  readonly paidAmount: string;
  /** Reste dû (chaîne décimale exacte). */
  readonly remainingAmount: string;
  /** Nombre de jours de retard. */
  readonly daysLate: number;
  /** Statut calculé de la dette. */
  readonly level: CustomerDebtLevel;
  /** Encours total du client débiteur (chaîne décimale exacte). */
  readonly outstanding: string;
  /** Plafond de crédit du client débiteur (chaîne décimale exacte). */
  readonly creditLimit: string;
}

/**
 * Sérialise un montant `Decimal(12, 2)` en **chaîne décimale canonique**.
 *
 * @param value Montant de la base.
 * @returns La chaîne décimale canonique (`"50000.00"`).
 */
function toDecimalString(value: { toFixed: (digits: number) => string }): string {
  return value.toFixed(2);
}

/**
 * Convertit un montant `Decimal(12, 2)` en **centimes entiers**.
 *
 * Un montant illisible ne doit **jamais** faire disparaître un client du
 * carnet : il vaut alors **zéro** centime, et la ligne est **conservée**.
 *
 * @param value Montant de la base.
 * @returns Le montant en centimes.
 */
function toCents(value: { toFixed: (digits: number) => string }): number {
  return parseCents(toDecimalString(value)) ?? 0;
}

/**
 * Convertit une ligne du carnet clients en **champs CSV**, dans l'ordre
 * canonique des colonnes.
 *
 * @param row Ligne du carnet.
 * @returns Les champs CSV.
 */
export function toCustomerCsvFields(row: CustomerCsvRow): readonly string[] {
  return [
    row.name,
    row.phone,
    row.address ?? "",
    row.preferredLang,
    formatCsvAmount(row.creditLimit),
    String(row.loyaltyPoints),
    formatCsvAmount(row.outstanding),
    String(row.debtCount),
    row.debtLevel ?? "",
    row.createdAt,
  ];
}

/**
 * Convertit une ligne du carnet de dettes en **champs CSV**, dans l'ordre
 * canonique des colonnes.
 *
 * @param row Ligne du carnet de dettes.
 * @returns Les champs CSV.
 */
export function toCustomerDebtCsvFields(
  row: CustomerDebtCsvRow,
): readonly string[] {
  return [
    row.customerName,
    row.customerPhone,
    row.dueDate,
    formatCsvAmount(row.totalAmount),
    formatCsvAmount(row.paidAmount),
    formatCsvAmount(row.remainingAmount),
    String(row.daysLate),
    row.level,
    formatCsvAmount(row.outstanding),
    formatCsvAmount(row.creditLimit),
  ];
}

/**
 * Construit le **fichier CSV** du carnet clients à partir de ses lignes.
 *
 * @param rows Lignes du carnet.
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export function buildCustomerCsv(
  rows: readonly CustomerCsvRow[],
  civilDate: string,
): CsvFile {
  return {
    filename: buildCsvFileName(CUSTOMER_CSV_SLUG, civilDate),
    content: buildCustomerCsvDocument(
      rows.map((row) => toCustomerCsvFields(row)),
    ),
  };
}

/**
 * Construit le **fichier CSV** du carnet de dettes à partir de ses lignes.
 *
 * @param rows Lignes du carnet de dettes.
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export function buildCustomerDebtCsv(
  rows: readonly CustomerDebtCsvRow[],
  civilDate: string,
): CsvFile {
  return {
    filename: buildCsvFileName(CUSTOMER_DEBT_CSV_SLUG, civilDate),
    content: buildCustomerDebtCsvDocument(
      rows.map((row) => toCustomerDebtCsvFields(row)),
    ),
  };
}

/**
 * Convertit une vue de dette du domaine en ligne de carnet exportable.
 *
 * @param debt Dette lue par le service des dettes.
 * @returns La ligne exportable.
 */
export function toCustomerDebtCsvRow(debt: CustomerDebtView): CustomerDebtCsvRow {
  return {
    customerName: debt.customerName,
    customerPhone: debt.customerPhone,
    dueDate: debt.dueDate,
    totalAmount: debt.totalAmount,
    paidAmount: debt.paidAmount,
    remainingAmount: debt.remainingAmount,
    daysLate: debt.daysLate,
    level: debt.level,
    outstanding: debt.outstanding,
    creditLimit: debt.creditLimit,
  };
}

/**
 * Lit le carnet clients **entier**.
 *
 * ## L'encours est **recalculé** ici
 *
 * Il est déduit des dettes **non soldées** au moment de la lecture : la fiche
 * ne peut donc pas porter un encours plus favorable que la réalité.
 *
 * @param today Date de référence du calcul des statuts (`AAAA-MM-JJ`).
 * @returns Les lignes du carnet.
 */
export async function listCustomerCsvRows(
  today: string,
): Promise<CustomerCsvRow[]> {
  const customers = await prisma.customer.findMany({
    orderBy: [{ name: "asc" }, { phone: "asc" }],
    take: CUSTOMER_CSV_EXPORT_LIMIT,
    select: {
      id: true,
      name: true,
      phone: true,
      address: true,
      preferredLang: true,
      creditLimit: true,
      loyaltyPoints: true,
      createdAt: true,
    },
  });

  const debts = await prisma.debt.findMany({
    where: { status: { not: "PAID" } },
    select: {
      customerId: true,
      totalAmount: true,
      paidAmount: true,
      status: true,
      dueDate: true,
    },
  });

  /** Dettes non soldées, indexées par client. */
  const debtsByCustomer = new Map<
    string,
    {
      readonly totalAmountCents: number;
      readonly paidAmountCents: number;
      readonly status: "PENDING" | "PARTIAL" | "PAID" | "OVERDUE";
      readonly dueDate: string;
    }[]
  >();

  for (const debt of debts) {
    const snapshots = debtsByCustomer.get(debt.customerId) ?? [];

    snapshots.push({
      totalAmountCents: toCents(debt.totalAmount),
      paidAmountCents: toCents(debt.paidAmount),
      status: debt.status,
      dueDate: toCameroonCivilDate(debt.dueDate),
    });

    debtsByCustomer.set(debt.customerId, snapshots);
  }

  return customers.map((customer) => {
    const snapshots = debtsByCustomer.get(customer.id) ?? [];
    const outstandingCents = computeCustomerOutstandingCents(snapshots);
    const levels = snapshots.map((snapshot) =>
      computeDebtLevel(snapshot.dueDate, today),
    );

    return {
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      preferredLang: customer.preferredLang,
      creditLimit: toDecimalString(customer.creditLimit),
      loyaltyPoints: customer.loyaltyPoints,
      outstanding: centsToDecimalString(outstandingCents),
      debtCount: snapshots.length,
      debtLevel: aggregateCustomerDebtLevel(levels),
      createdAt: toCameroonCivilDate(customer.createdAt),
    };
  });
}

/**
 * Lit le carnet clients **entier** et produit son fichier CSV.
 *
 * @param today Date de référence du calcul des statuts (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export async function exportCustomerCsv(today: string): Promise<CsvFile> {
  const rows = await listCustomerCsvRows(today);

  return buildCustomerCsv(rows, today);
}
