import { cameroonBusinessDate } from "@/lib/customers-debts";
import type { CartLine } from "@/lib/pos-cart";
import {
  buildOfflineInvoiceNo,
  buildOfflineLocalSale,
  buildOfflinePendingSale,
  checkOfflinePaymentPlan,
  createOfflineLocalId,
  type OfflineSaleRefusal,
} from "@/lib/offline/offline-sale";
import { OFFLINE_META_INVOICE_SEQUENCE } from "@/lib/offline/offline-schema";
import {
  checkOfflineStockAvailability,
  computeOfflineReservedQuantities,
} from "@/lib/offline/offline-stock";
import {
  addOfflinePendingSale,
  readOfflineMetaValue,
  writeOfflineMetaValue,
  type OfflineStore,
} from "@/lib/offline/offline-store";
import type {
  OfflineLocalSale,
  OfflinePendingSaleRow,
  OfflineSalePayload,
} from "@/lib/offline/offline-types";

/**
 * Service de la **vente hors ligne** — `D9`, `D10`, `D11`, `D12`.
 *
 * ## La vente hors ligne est une **écriture locale**
 *
 * Le service n'ecrit **que** dans la base locale : il n'appelle **aucune**
 * action serveur, et ne produit **aucune** écriture en base. La vente
 * attendra le retour du réseau pour être synchronisée (`P5.2`).
 *
 * ## Les refus sont **explicites** et **explicités**
 *
 * - hors ligne, le paiement est **en espèces seul** (`D12`) ;
 * - le **stock local** doit suffire (`D11`) ;
 * - la **conversion de fidélité** est refusée : sa remise est recalculée par
 *   le serveur ;
 * - les règles de vente du serveur (`RG-011` : panier vide, paiement absent,
 *   paiement incomplet) s'appliquent **également**.
 *
 * Chaque refus porte son **motif** : l'interface l'annonce au caissier.
 */

/**
 * Résultat de l'enregistrement d'une vente **hors ligne** — `D9`.
 */
export type OfflineSaleOutcome =
  | {
      readonly ok: true;
      /** Vente locale, affichée au caissier. */
      readonly sale: OfflineLocalSale;
      /** Ligne écrite dans la file de synchronisation. */
      readonly pending: OfflinePendingSaleRow;
    }
  | {
      readonly ok: false;
      /** Motif du refus. */
      readonly refusal: OfflineSaleRefusal;
    };

/**
 * Attribue le **rang** du prochain reçu provisoire — `D13`.
 *
 * Le rang est porté par un **compteur monotone** de la table `meta` : deux
 * ventes hors ligne ne peuvent donc jamais porter le même numéro de reçu
 * provisoire — même après une synchronisation qui retire une vente de la
 * file, et même si deux ventes sont enregistrées dans la même milliseconde.
 *
 * @param store Base locale.
 * @returns Le rang attribué (1-based).
 */
async function nextOfflineInvoiceSequence(store: OfflineStore): Promise<number> {
  const current = await readOfflineMetaValue<number>(
    store,
    OFFLINE_META_INVOICE_SEQUENCE,
  );

  const base =
    typeof current === "number" &&
    Number.isSafeInteger(current) &&
    current > 0
      ? current
      : 0;

  const next = base + 1;

  await writeOfflineMetaValue(store, OFFLINE_META_INVOICE_SEQUENCE, next);

  return next;
}

/**
 * Enregistre une vente **hors ligne** dans la base locale — `D9`.
 *
 * @param input Données de la vente et base locale.
 * @returns La vente enregistrée, ou le motif du refus.
 */
export async function recordOfflineSale(input: {
  readonly store: OfflineStore;
  readonly payload: OfflineSalePayload;
  readonly lines: readonly CartLine[];
  readonly cashierName: string;
  readonly subTotalCents: number;
  readonly discountCents: number;
  readonly totalCents: number;
  readonly tenderedCents: number;
  readonly changeCents: number;
  readonly now: Date;
}): Promise<OfflineSaleOutcome> {
  const refusal = checkOfflinePaymentPlan({
    entries: input.payload.entries,
    credit: input.payload.credit,
    lineCount: input.payload.lines.length,
    totalCents: input.totalCents,
  });

  if (refusal !== null) {
    return { ok: false, refusal };
  }

  /*
   * La **conversion de fidélité** est refusée hors ligne : la valeur du point
   * et le solde du client sont des faits **serveur**, et le serveur recalcule
   * la remise. Encoder une remise ici pourrait faire payer au client le
   * montant plein.
   */
  if (input.payload.loyaltyPointsToRedeem > 0) {
    return { ok: false, refusal: "loyalty-not-allowed-offline" };
  }

  const [products, pendingSales] = await Promise.all([
    input.store.products.getAll(),
    input.store.pendingSales.getAll(),
  ]);

  const productsById = new Map(products.map((product) => [product.id, product]));

  const stockCheck = checkOfflineStockAvailability(
    input.payload.lines,
    productsById,
    computeOfflineReservedQuantities(pendingSales),
  );

  if (!stockCheck.ok) {
    return { ok: false, refusal: "stock-unavailable" };
  }

  /*
   * L'**écriture locale** : la vente est enregistrée avec son `localId`
   * (UUID), qui est sa clé d'idempotence (`D10`). La clé primaire de la
   * table `pendingSales` étant ce `localId`, réécrire la même vente **met à
   * jour** la ligne au lieu d'en créer une seconde.
   */
  const localId = createOfflineLocalId();
  const soldAt = input.now.toISOString();

  /*
   * Le rang du reçu provisoire est attribué **avant** l'écriture de la
   * vente : un échec de l'écriture de l'état ne laisse donc **aucune** vente
   * à moitié enregistrée dans la file.
   */
  const invoiceNo = buildOfflineInvoiceNo(
    cameroonBusinessDate(input.now),
    await nextOfflineInvoiceSequence(input.store),
  );

  const pending = buildOfflinePendingSale({
    localId,
    payload: input.payload,
    soldAt,
    cashierName: input.cashierName,
    totalCents: input.totalCents,
  });

  await addOfflinePendingSale(input.store, pending);

  const sale = buildOfflineLocalSale({
    localId,
    invoiceNo,
    soldAt,
    cashierName: input.cashierName,
    customerId: input.payload.customerId,
    lines: input.lines,
    subTotalCents: input.subTotalCents,
    discountCents: input.discountCents,
    totalCents: input.totalCents,
    tenderedCents: input.tenderedCents,
    changeCents: input.changeCents,
  });

  return { ok: true, sale, pending };
}
