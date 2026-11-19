/**
 * Référence **déterministe et lisible** d'un bon de commande — `FCT-602`.
 *
 * Module **pur et partagé** (serveur + client) : il ne dépend ni de Prisma,
 * ni de `next-intl`.
 *
 * ## La référence est **écrite**, plus dérivée
 *
 * Le modèle `PurchaseOrder` porte le champ `reference String @unique`
 * (amendement CDC v2.7, schéma Prisma v2.5) : la référence du bon est
 * **écrite une fois** à la création, puis **gelée**. Elle est donc :
 *
 * - **stable** : la création d'un bon ultérieur ne peut plus faire basculer
 *   la référence d'un bon déjà créé ;
 * - **unique** : l'unicité est garantie par la **base** (index unique), et
 *   non par un calcul ;
 * - **source de vérité unique** : le libellé de la `SupplierDebt` rattachée
 *   au bon, l'affichage du bon et le journal d'audit reprennent **exactement**
 *   cette valeur — le grand livre et l'affichage ne peuvent plus diverger.
 *
 * Ce module ne fournit plus que le **format** de la référence et le **jour
 * d'affaires** : l'allocation du rang du jour est faite **à la création**,
 * en base (`src/server/purchase/order-reference.ts`).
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

