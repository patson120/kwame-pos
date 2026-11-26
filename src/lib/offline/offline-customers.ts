import { parseCents } from "@/lib/pos-cart";
import type { PosCreditCustomer } from "@/lib/pos-credit";
import type { OfflineCustomerRow } from "@/lib/offline/offline-types";

/**
 * Carnet clients **local** — `D14`, `D4`.
 *
 * ## Les règles sont **celles du serveur**
 *
 * La recherche locale applique les mêmes règles que la recherche serveur
 * (`src/server/sales/customers.ts`) : terme d'au moins **deux caractères**,
 * correspondance sur le **nom** (insensible à la casse) **ou** sur le
 * **téléphone**, tri par nom et résultats **bornés**.
 *
 * ## Les montants sont **des instantanés**
 *
 * L'encours et le plafond ont été recalculés par le serveur au moment du
 * téléchargement du carnet (`A8`). Hors ligne, ils ne sont plus recalculés :
 * une vente à crédit est **refusée** hors ligne (`D12`), ils ne servent donc
 * qu'à identifier le client.
 */

/**
 * Nombre minimal de caractères d'une recherche de client — `D14`.
 *
 * La valeur reprend celle du serveur (`POS_CUSTOMER_SEARCH_MIN_LENGTH`) : en
 * dessous, la recherche rendrait l'essentiel du carnet clients.
 */
export const OFFLINE_CUSTOMER_SEARCH_MIN_LENGTH = 2;

/**
 * Nombre maximal de clients proposés par une recherche — `D14`.
 *
 * La valeur reprend celle du serveur (`POS_CUSTOMER_SEARCH_LIMIT`) : la
 * liste est une **aide à la sélection**, pas un annuaire.
 */
export const OFFLINE_CUSTOMER_SEARCH_LIMIT = 10;

/**
 * Compare deux noms de client — tri du serveur (collation `C`).
 *
 * @param left Premier nom.
 * @param right Second nom.
 * @returns Un nombre négatif, nul ou positif.
 */
function compareCustomerNames(left: string, right: string): number {
  if (left < right) {
    return -1;
  }

  if (left > right) {
    return 1;
  }

  return 0;
}

/**
 * Convertit une fiche client **locale** en fiche de caisse — `D14`.
 *
 * @param row Fiche locale.
 * @returns La fiche de caisse, ou `null` si les montants sont illisibles.
 */
export function toPosCreditCustomer(row: OfflineCustomerRow): PosCreditCustomer | null {
  const creditLimitCents = parseCents(row.creditLimit);
  const outstandingCents = parseCents(row.outstanding);

  if (creditLimitCents === null || outstandingCents === null) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    creditLimitCents,
    outstandingCents,
    loyaltyPoints: row.loyaltyPoints,
  };
}

/**
 * Recherche un client dans le **carnet local** — `D14`.
 *
 * @param customers Carnet local (complet).
 * @param term Terme recherché (nom ou téléphone).
 * @returns Les fiches clients correspondantes.
 */
export function searchOfflineCustomers(
  customers: readonly OfflineCustomerRow[],
  term: string,
): PosCreditCustomer[] {
  const trimmed = term.trim();

  if (trimmed.length < OFFLINE_CUSTOMER_SEARCH_MIN_LENGTH) {
    return [];
  }

  const lowered = trimmed.toLowerCase();

  const matched = customers.filter(
    (customer) =>
      customer.name.toLowerCase().includes(lowered) ||
      customer.phone.includes(trimmed),
  );

  matched.sort((left, right) => compareCustomerNames(left.name, right.name));

  const results: PosCreditCustomer[] = [];

  for (const customer of matched) {
    if (results.length >= OFFLINE_CUSTOMER_SEARCH_LIMIT) {
      break;
    }

    const converted = toPosCreditCustomer(customer);

    if (converted !== null) {
      results.push(converted);
    }
  }

  return results;
}
