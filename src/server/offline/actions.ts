"use server";

import { resolveActiveLocale } from "@/i18n/active-locale";
import { resolveActor } from "@/server/users/actor";

import {
  readOfflineCatalogBatch,
  readOfflineCustomerBatch,
  type OfflineCatalogBatch,
  type OfflineCustomerBatch,
} from "./catalog";

/**
 * Server Actions de **téléchargement** du catalogue local — `D4`, `D5`,
 * `FCT-902`.
 *
 * ## Les actions sont **en lecture seule**
 *
 * Elles ne produisent **aucune** écriture : elles lisent le catalogue et le
 * carnet clients par les fonctions existantes du serveur, et les renvoient
 * au poste, qui les écrit dans sa base locale (IndexedDB).
 *
 * ## L'appelant est **identifié** par sa session
 *
 * L'auteur est résolu **depuis la session** : il ne peut pas être choisi
 * par l'appelant. La permission **`checkout`** est exigée — c'est celle qui
 * protège la route `/pos` (§16.11).
 */

/**
 * Résultat du téléchargement d'un lot — `D4`.
 */
export type OfflineDownloadResult<T> =
  | { readonly ok: true; readonly data: T }
  | {
      readonly ok: false;
      readonly code: "unauthenticated" | "forbidden" | "unknown";
    };

/**
 * Télécharge un **lot du catalogue** — `D4`.
 *
 * @param page Rang du lot (1-based).
 * @returns Le lot, ou le code de refus.
 */
export async function downloadOfflineCatalogAction(
  page: number,
): Promise<OfflineDownloadResult<OfflineCatalogBatch>> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden" };
  }

  try {
    const locale = await resolveActiveLocale();

    return { ok: true, data: await readOfflineCatalogBatch(page, locale) };
  } catch {
    return { ok: false, code: "unknown" };
  }
}

/**
 * Télécharge un **lot de clients** — `D4`, `D14`.
 *
 * @param page Rang du lot (1-based).
 * @returns Le lot, ou le code de refus.
 */
export async function downloadOfflineCustomersAction(
  page: number,
): Promise<OfflineDownloadResult<OfflineCustomerBatch>> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden" };
  }

  try {
    return { ok: true, data: await readOfflineCustomerBatch(page) };
  } catch {
    return { ok: false, code: "unknown" };
  }
}
