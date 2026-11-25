/**
 * Lecture et écriture de l'état de **pagination** de l'historique client —
 * `FCT-706`, `D9`.
 *
 * Module **pur** : il ne contient que des fonctions sans effet de bord. Il
 * est donc utilisé **des deux côtés** :
 *
 * - côté **serveur** (`page.tsx`) : les paramètres d'URL sont interprétés en
 *   deux requêtes de lecture (ventes et dettes) ;
 * - côté **rendu** (`customer-history-view.tsx`) : les mêmes paramètres sont
 *   réécrits dans l'URL par les liens de pagination.
 *
 * L'état de l'écran vit donc **dans l'URL** : l'historique est partageable,
 * rechargeable, et le serveur reste la seule source de vérité de la
 * pagination. Les ventes et les dettes ont **deux pagination indépendantes** :
 * un historique long ne doit pas obliger à faire défiler deux listes en
 * même temps.
 */

/**
 * État de pagination de l'historique client.
 */
export interface CustomerHistoryQueryState {
  /** Page des **ventes** demandée (1-based). */
  readonly salesPage: number;
  /** Page des **dettes** demandée (1-based). */
  readonly debtsPage: number;
}

/**
 * Lit la première valeur d'un paramètre d'URL.
 *
 * @param value Valeur brute du paramètre.
 * @returns La première valeur, ou `null`.
 */
function firstValue(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

/**
 * Lit un numéro de page **valide** dans un paramètre d'URL.
 *
 * @param raw Valeur brute du paramètre.
 * @returns Le numéro de page (1-based), ou `1` si la valeur est illisible.
 */
function parsePage(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/**
 * Interprète les paramètres d'URL de l'historique client.
 *
 * @param searchParams Paramètres de la requête.
 * @returns L'état de pagination correspondant.
 */
export function parseCustomerHistoryQuery(
  searchParams: Readonly<Record<string, string | string[] | undefined>>,
): CustomerHistoryQueryState {
  return {
    salesPage: parsePage(firstValue(searchParams["salesPage"])),
    debtsPage: parsePage(firstValue(searchParams["debtsPage"])),
  };
}

/**
 * Construit l'URL de l'historique d'un client pour un état de pagination.
 *
 * @param customerId Identifiant du client.
 * @param state État de pagination.
 * @returns L'URL correspondante (sans les paramètres par défaut).
 */
export function buildCustomerHistoryHref(
  customerId: string,
  state: CustomerHistoryQueryState,
): string {
  const params = new URLSearchParams();

  if (state.salesPage > 1) {
    params.set("salesPage", String(state.salesPage));
  }

  if (state.debtsPage > 1) {
    params.set("debtsPage", String(state.debtsPage));
  }

  const query = params.toString();
  const base = `/customers/${customerId}`;

  return query.length > 0 ? `${base}?${query}` : base;
}
