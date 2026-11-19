import type { StocktakeErrorCode } from "@/lib/stocktake-messages";

import { parseExpirationDate } from "./batch-form";

/**
 * Lecture du formulaire d'**inventaire physique** — `FCT-507`.
 *
 * ## Règles
 *
 * - la saisie est **réinterprétée** par le serveur : le client ne décide
 *   jamais de la validité d'une donnée métier ;
 * - la quantité comptée est **positive ou nulle** : un stock entièrement
 *   disparu est un écart valide (le compté vaut alors `0`) ;
 * - le **motif est obligatoire** : un écart sans motif n'est pas traçable ;
 * - la date de péremption du **surplus** est lue et validée ici, mais son
 *   caractère **obligatoire** est décidé par le service : il dépend de
 *   l'écart constaté, que seul le serveur connaît.
 */

/** Motif d'une quantité saisie (entier ou décimal, séparateur point ou virgule). */
const QUANTITY_PATTERN = /^\d+(?:[.,]\d+)?$/;

/**
 * Données d'inventaire physique, lues du formulaire.
 */
export interface StocktakeFormInput {
  /** Identifiant du produit inventorié. */
  readonly productId: string;
  /** Quantité comptée par l'opérateur. */
  readonly countedQuantity: number;
  /** Motif — **obligatoire**. */
  readonly reason: string;
  /**
   * Date de péremption du surplus (minuit local), `null` si le champ n'a pas
   * été saisi.
   */
  readonly surplusExpirationDate: Date | null;
}

/**
 * Résultat de la lecture d'un formulaire : données normalisées, ou code
 * d'erreur applicatif.
 */
export type StocktakeFormRead =
  | { readonly ok: true; readonly value: StocktakeFormInput }
  | { readonly ok: false; readonly code: StocktakeErrorCode };

/**
 * Lit un champ texte du formulaire.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns La valeur, réduite (espaces de bord supprimés).
 */
function readText(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value.trim() : "";
}

/**
 * Analyse une quantité comptée saisie (entier ou décimal).
 *
 * @param raw Valeur brute.
 * @returns La quantité, ou `null` si elle est invalide.
 */
export function parseCountedQuantity(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");

  if (!QUANTITY_PATTERN.test(normalized)) {
    return null;
  }

  const value = Number(normalized);

  if (!Number.isFinite(value) || value < 0) {
    return null;
  }

  return value;
}

/**
 * Lit le formulaire d'**inventaire physique** — `FCT-507`.
 *
 * @param formData Données du formulaire.
 * @returns Les données normalisées, ou le code d'erreur correspondant.
 */
export function readStocktakeForm(
  formData: FormData,
): StocktakeFormRead {
  const productId = readText(formData, "productId");

  if (productId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  const countedQuantity = parseCountedQuantity(
    readText(formData, "countedQuantity"),
  );

  if (countedQuantity === null) {
    return { ok: false, code: "invalid-quantity" };
  }

  const reason = readText(formData, "reason");

  if (reason.length === 0) {
    return { ok: false, code: "missing-reason" };
  }

  const surplusRaw = readText(formData, "surplusExpirationDate");
  let surplusExpirationDate: Date | null = null;

  if (surplusRaw.length > 0) {
    const parsed = parseExpirationDate(surplusRaw);

    if (parsed === null) {
      return { ok: false, code: "invalid-surplus-expiration-date" };
    }

    surplusExpirationDate = parsed;
  }

  return {
    ok: true,
    value: { productId, countedQuantity, reason, surplusExpirationDate },
  };
}
