"use server";

import type { PosCreditCustomer } from "@/lib/pos-credit";
import { resolveActor } from "@/server/users/actor";

import {
  POS_CUSTOMER_SEARCH_MIN_LENGTH,
  readPosCustomer,
  searchPosCustomers,
} from "./customers";

/**
 * Server Action de **recherche de client** pour la vente à **crédit** —
 * `FCT-404`, `RG-015`, `RG-016`, `NFR-03`, `A2`, `A8`.
 *
 * ## Règles
 *
 * - l'action est **en lecture seule** (`A9`) : elle ne crée, ne modifie et
 *   ne supprime **rien** ;
 * - la permission **`checkout`** est exigée : c'est la permission qui protège
 *   la route `/pos` (§16.11), appliquée ici **en défense de profondeur** ;
 * - le serveur **recalcule** l'encours et le plafond de chaque client
 *   (`A3`, `A8`) : le caissier ne peut donc pas annoncer un encours
 *   favorable ;
 * - seuls le **nom**, le **téléphone**, l'**encours** et le **plafond** sont
 *   transmis : la gestion du client appartient à `P4.1`.
 */

/**
 * Résultat de la **recherche de client** — `A8`.
 */
export type PosCustomerSearchResult =
  | { readonly ok: true; readonly customers: readonly PosCreditCustomer[] }
  | { readonly ok: false; readonly code: "unauthenticated" | "forbidden" };

/**
 * Recherche un client par **nom** ou par **téléphone** — `A8`.
 *
 * @param term Terme recherché (au moins deux caractères).
 * @returns Les fiches clients, ou le code de refus.
 */
export async function searchPosCustomersAction(
  term: string,
): Promise<PosCustomerSearchResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden" };
  }

  const customers = await searchPosCustomers(term);

  /*
   * Une recherche trop courte ne rend **rien** : elle ne renvoie pas une
   * erreur, elle ne propose simplement aucun client. Le refus est réservé aux
   * fautes d'accès (`unauthenticated`, `forbidden`).
   */
  if (term.trim().length < POS_CUSTOMER_SEARCH_MIN_LENGTH) {
    return { ok: true, customers: [] };
  }

  return { ok: true, customers };
}

/**
 * Résultat de la **lecture d'un client** — `A8`.
 */
export type PosCustomerReadResult =
  | { readonly ok: true; readonly customer: PosCreditCustomer | null }
  | { readonly ok: false; readonly code: "unauthenticated" | "forbidden" };

/**
 * Lit un client par son **identifiant** — `RG-013`, `A8`.
 *
 * ## Pourquoi cette action existe
 *
 * À la **reprise** d'un ticket suspendu, le client est **conservé**
 * (`RG-013`) : le caissier doit le retrouver — avec ses points de fidélité —
 * sans le resélectionner, et pouvoir ainsi **réappliquer** la conversion de
 * points si son solde le permet (`D10`).
 *
 * ## Les règles
 *
 * - l'action est **en lecture seule** (`A9`) : elle ne crée, ne modifie et
 *   ne supprime **rien** ;
 * - la permission **`checkout`** est exigée, comme pour la recherche ;
 * - le serveur **recalcule** l'encours et le plafond du client (`A3`, `A8`) :
 *   la fiche rendue est donc celle du **moment de la lecture** ;
 * - un client **inexistant** n'est pas une erreur : la fiche est simplement
 *   `null` — l'appelant n'a alors aucun client à re-sélectionner.
 *
 * @param customerId Identifiant du client.
 * @returns La fiche client, ou `null` si le client n'existe pas.
 */
export async function readPosCustomerAction(
  customerId: string,
): Promise<PosCustomerReadResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden" };
  }

  return { ok: true, customer: await readPosCustomer(customerId) };
}
