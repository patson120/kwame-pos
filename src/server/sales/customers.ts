import { prisma } from "@/lib/db";
import { parseCents } from "@/lib/pos-cart";
import {
  computeOutstandingCents,
  type CustomerDebtSnapshot,
  type PosCreditCustomer,
} from "@/lib/pos-credit";

/**
 * Lecture **read-only** des clients pour la **sélection de crédit** —
 * `FCT-404`, `RG-015`, `A2`, `A8`.
 *
 * ## Ce que ce module fait
 *
 * - il **recherche** un client par **nom** ou par **téléphone** (le
 *   téléphone est unique au §12) — `A8` ;
 * - il **recalcule l'encours** du client sur ses dettes **non soldées**
 *   (`PENDING`, `PARTIAL`, `OVERDUE`) et son **plafond** de crédit — `A3`,
 *   `RG-015` ;
 * - il rend un objet **volontairement mince** : ni adresse, ni points de
 *   fidélité, ni historique. La gestion complète du client (création,
 *   modification, carnet de dettes) appartient à `P4.1`.
 *
 * ## Ce que ce module ne fait pas
 *
 * Il n'écrit **rien** (`A9`) : ni client, ni dette, ni paiement. La dette
 * d'une vente à crédit est créée par `P3.8`, dans la **transaction unique**
 * vente + stock + paiement (`RG-001`).
 *
 * ## Les montants sont ramenés en **centimes entiers** (`RG-014`)
 *
 * La conversion passe par la **représentation décimale textuelle** de
 * Prisma : aucun flottant n'est traversé, et un montant illisible vaut
 * `null` — il n'est jamais arrondi en silence.
 */

/**
 * Nombre maximal de clients renvoyés par une recherche — `A8`.
 *
 * La liste est une **aide à la sélection**, pas un annuaire : elle reste
 * courte pour que le caissier retrouve son client en quelques secondes.
 */
export const POS_CUSTOMER_SEARCH_LIMIT = 10;

/**
 * Nombre minimal de caractères d'une recherche de client — `A8`.
 *
 * En dessous, la recherche rendrait l'essentiel du fichier client : elle est
 * donc refusée côté serveur, et l'interface ne la propose pas.
 */
export const POS_CUSTOMER_SEARCH_MIN_LENGTH = 2;

/**
 * Charge les dettes **non soldées** d'un lot de clients — `A3`.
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
    },
  });

  for (const row of rows) {
    const totalAmountCents = parseCents(row.totalAmount.toString());
    const paidAmountCents = parseCents(row.paidAmount.toString());

    if (totalAmountCents === null || paidAmountCents === null) {
      continue;
    }

    const snapshots = debts.get(row.customerId) ?? [];

    snapshots.push({
      totalAmountCents,
      paidAmountCents,
      status: row.status,
    });

    debts.set(row.customerId, snapshots);
  }

  return debts;
}

/**
 * Construit les fiches clients à partir de leurs dettes — `A3`.
 *
 * @param customers Clients lus en base.
 * @param debts Dettes non soldées, indexées par client.
 * @returns Les fiches clients, dans l'ordre reçu.
 */
function toPosCreditCustomers(
  customers: readonly {
    readonly id: string;
    readonly name: string;
    readonly phone: string;
    readonly creditLimit: { toString: () => string };
    readonly loyaltyPoints: number;
  }[],
  debts: ReadonlyMap<string, readonly CustomerDebtSnapshot[]>,
): PosCreditCustomer[] {
  const result: PosCreditCustomer[] = [];

  for (const customer of customers) {
    const creditLimitCents = parseCents(customer.creditLimit.toString());

    if (creditLimitCents === null) {
      continue;
    }

    result.push({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      creditLimitCents,
      outstandingCents: computeOutstandingCents(
        debts.get(customer.id) ?? [],
      ),
      loyaltyPoints: customer.loyaltyPoints,
    });
  }

  return result;
}

/**
 * Lit un client par son identifiant — `A8`.
 *
 * ## La règle
 *
 * Le serveur **re-resout** le client choisi par le caissier : le client ne
 * peut donc pas déclarer un encours favorable. Un identifiant inconnu rend
 * `null` — l'appelant refuse alors la vente (`unknown-customer`).
 *
 * @param customerId Identifiant du client.
 * @returns La fiche client, ou `null` si le client n'existe pas.
 */
export async function readPosCustomer(
  customerId: string,
): Promise<PosCreditCustomer | null> {
  const trimmed = customerId.trim();

  if (trimmed === "") {
    return null;
  }

  const customer = await prisma.customer.findUnique({
    where: { id: trimmed },
    select: {
      id: true,
      name: true,
      phone: true,
      creditLimit: true,
      loyaltyPoints: true,
    },
  });

  if (customer === null) {
    return null;
  }

  const debts = await loadOutstandingDebts([customer.id]);

  return (
    toPosCreditCustomers([customer], debts)[0] ?? null
  );
}

/**
 * Recherche un client par **nom** ou par **téléphone** — `A8`.
 *
 * ## La règle
 *
 * La recherche porte sur le **nom** (insensible à la casse) et sur le
 * **téléphone** : le caissier peut donc chercher « Marie » comme « 6 77 12
 * 34 56 ». Les résultats sont **bornés** et ne contiennent que ce dont la
 * caisse a besoin : nom, téléphone, encours et plafond.
 *
 * @param term Terme recherché.
 * @returns Les fiches clients correspondantes.
 */
export async function searchPosCustomers(
  term: string,
): Promise<PosCreditCustomer[]> {
  const trimmed = term.trim();

  if (trimmed.length < POS_CUSTOMER_SEARCH_MIN_LENGTH) {
    return [];
  }

  const customers = await prisma.customer.findMany({
    where: {
      OR: [
        { name: { contains: trimmed, mode: "insensitive" } },
        { phone: { contains: trimmed } },
      ],
    },
    select: {
      id: true,
      name: true,
      phone: true,
      creditLimit: true,
      loyaltyPoints: true,
    },
    orderBy: { name: "asc" },
    take: POS_CUSTOMER_SEARCH_LIMIT,
  });

  if (customers.length === 0) {
    return [];
  }

  const debts = await loadOutstandingDebts(
    customers.map((customer) => customer.id),
  );

  return toPosCreditCustomers(customers, debts);
}
