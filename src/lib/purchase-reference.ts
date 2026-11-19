/**
 * Référence **déterministe et lisible** d'un bon de commande — `FCT-602`.
 *
 * Module **pur et partagé** (serveur + client) : il ne dépend ni de Prisma,
 * ni de `next-intl`.
 *
 * ## Pourquoi une référence **dérivée**
 *
 * Le modèle `PurchaseOrder` (§12, figé par le CDC) ne porte **aucun** champ de
 * référence : le numéro du bon de commande ne peut donc pas être **écrit** en
 * base. Il est **dérivé** de données stables :
 *
 * - le **jour d'affaires** de la création (`AAAA-MM-JJ`) ;
 * - le **rang** du bon parmi ceux créés ce jour-là, triés par
 *   `(createdAt, id)`.
 *
 * Le résultat est de la forme `CMD-20260119-003` : lisible par un opérateur,
 * **reproductible** (les mêmes données donnent toujours la même référence) et
 * **sans doublon** (deux bons ne peuvent pas partager le même rang : le tri
 * est total, l'identifiant départage les créations concurrentes).
 *
 * ## Le jour d'affaires est celui de **Cameroon**
 *
 * La boutique est au Cameroun (`UTC+01:00`, sans heure d'été) : le jour
 * d'affaires est donc calculé sur ce fuseau **fixe**, et non sur celui du
 * serveur. Deux serveurs situés à des fuseaux différents produisent donc la
 * **même** référence pour le même bon.
 */

/** Préfixe de la référence d'un bon de commande. */
export const PURCHASE_ORDER_REFERENCE_PREFIX = "CMD";

/**
 * Décalage horaire du **jour d'affaires** (Cameroon, `UTC+01:00`), en
 * minutes.
 *
 * Le Cameroun n'applique pas l'heure d'été : le décalage est constant.
 */
export const BUSINESS_UTC_OFFSET_MINUTES = 60;

/** Nombre de millisecondes par minute. */
const MS_PER_MINUTE = 60_000;

/** Nombre de millisecondes par jour. */
const MS_PER_DAY = 86_400_000;

/**
 * Jour d'affaires d'un instant donné.
 */
export interface BusinessDay {
  /** Clé du jour (format `AAAA-MM-JJ`). */
  readonly key: string;
  /** Début du jour d'affaires (instant UTC, inclus). */
  readonly start: Date;
  /** Fin du jour d'affaires (instant UTC, exclu). */
  readonly end: Date;
}

/**
 * Calcule le jour d'affaires d'un instant.
 *
 * @param date Instant de référence.
 * @returns Le jour d'affaires et ses bornes.
 */
export function businessDayBounds(date: Date): BusinessDay {
  const shifted = new Date(
    date.getTime() + BUSINESS_UTC_OFFSET_MINUTES * MS_PER_MINUTE,
  );

  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();

  const key = `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const start = new Date(
    Date.UTC(year, month, day) - BUSINESS_UTC_OFFSET_MINUTES * MS_PER_MINUTE,
  );

  return { key, start, end: new Date(start.getTime() + MS_PER_DAY) };
}

/**
 * Construit la référence affichée d'un bon de commande.
 *
 * @param dayKey Jour d'affaires (format `AAAA-MM-JJ`).
 * @param sequence Rang du bon parmi ceux du jour (1-based).
 * @returns La référence (par exemple `CMD-20260119-003`).
 */
export function formatPurchaseOrderReference(
  dayKey: string,
  sequence: number,
): string {
  const safeSequence =
    Number.isFinite(sequence) && sequence > 0 ? Math.trunc(sequence) : 1;

  return `${PURCHASE_ORDER_REFERENCE_PREFIX}-${dayKey.replaceAll("-", "")}-${String(safeSequence).padStart(3, "0")}`;
}

/**
 * Compare deux bons de commande pour l'ordre du jour d'affaires.
 *
 * L'ordre est **total** : `createdAt` d'abord, puis l'identifiant — deux
 * bons créés dans la même milliseconde restent donc **distinctement** rangés,
 * et la référence ne peut pas être attribuée deux fois.
 *
 * @param left Premier bon de commande.
 * @param right Second bon de commande.
 * @returns Un nombre négatif, nul ou positif.
 */
export function comparePurchaseOrderOrder(
  left: { readonly createdAt: Date; readonly id: string },
  right: { readonly createdAt: Date; readonly id: string },
): number {
  if (left.createdAt.getTime() !== right.createdAt.getTime()) {
    return left.createdAt.getTime() - right.createdAt.getTime();
  }

  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}
