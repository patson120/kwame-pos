"use server";

import { getLocale } from "next-intl/server";

import { defaultLocale, isLocale } from "@/i18n/config";
import type { PosBarcodeResolution } from "@/lib/pos-types";
import { resolveActor } from "@/server/users/actor";

import { findPosProductByBarcode } from "./catalog";

/**
 * Server Actions du terminal POS — `FCT-303`, `NFR-03`.
 *
 * ## Un sous-lot en **lecture**
 *
 * `P3.1` ne modifie **rien** en base : la grille ne fait que lire. La seule
 * action exposée est donc une **résolution de code-barres**, demandée par le
 * scanner (caméra ou douchette) : elle interroge le catalogue et renvoie la
 * tuile correspondante.
 *
 * ## Pourquoi une Server Action plutôt qu'une route d'API
 *
 * Le canal client → serveur du projet est la **Server Action** (`NFR-03`) :
 * le client n'a donc jamais besoin de connaître une URL, ni de construire un
 * appel réseau lui-même. L'action est **protégée** par la même permission
 * que la route `/pos` (`checkout`), lue dans la session — une Server Action
 * n'est jamais le seul garde : le middleware protège déjà la route.
 */

/**
 * Résout un code-barres en produit du catalogue — `FCT-303`.
 *
 * ## Règles
 *
 * - l'auteur est résolu **depuis la session** : il ne peut pas être choisi
 *   par l'appelant ;
 * - la permission **`checkout`** est exigée : c'est la permission qui protège
 *   la route `/pos` (§16.11), appliquée ici en défense de profondeur ;
 * - la réponse ne contient que des données **affichables** (pas de donnée
 *   sensible) ;
 * - un code inconnu n'est **pas** une erreur technique : c'est un résultat
 *   applicatif, que l'interface traduit et signale par une vibration double
 *   (`UI-05`).
 *
 * @param barcode Code-barres lu (caméra, douchette ou saisie manuelle).
 * @returns Le produit correspondant, ou le code d'erreur applicatif.
 */
export async function resolvePosBarcodeAction(
  barcode: string,
): Promise<PosBarcodeResolution> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", product: null };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden", product: null };
  }

  const normalized = barcode.trim();

  if (normalized.length === 0) {
    return { ok: false, code: "invalid", product: null };
  }

  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const product = await findPosProductByBarcode(normalized, locale);

  if (product === null) {
    return { ok: false, code: "not-found", product: null };
  }

  return { ok: true, code: null, product };
}
