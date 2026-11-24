import type { Prisma } from "@prisma/client";

import {
  computeLoyaltyDiscount,
  type LoyaltyErrorCode,
} from "@/lib/customers-loyalty";
import type { Capability } from "@/server/auth/capabilities";

import { canConvertLoyaltyPoints } from "./guards";

/**
 * Service de la **conversion des points de fidélité** en remise — `FCT-702`,
 * décision `D5` de l'architecte (sous-lot `P4.1`), corrigé `C1`.
 *
 * ## Ce que ce service est
 *
 * Le **règle de conversion** est un **domaine pur**
 * (`src/lib/customers-loyalty.ts`) ; ce module en est le **point d'entrée
 * serveur** : il vérifie le solde de points du client et **consomme** les
 * points convertis, **dans la transaction que lui fournit l'appelant**.
 *
 * ## Ce que ce service n'est **pas** — `C1`
 *
 * Il n'existe **aucun** chemin de consommation de points **hors vente** :
 *
 * - **aucune** fonction autonome n'ouvre sa propre transaction ;
 * - **aucune** Server Action exposée ne débite des points ;
 * - le **seul** point d'entrée est {@link redeemLoyaltyPointsInTransaction},
 *   qui **exige une transaction** fournie par l'appelant.
 *
 * ## Pourquoi (`C1`, `SEC-01`, `SEC-02`, `RG-001`)
 *
 * Une remise de fidélité n'a de sens qu'**appliquée à une vente** : un débit
 * de points effectué **sans** acte commercial (aucune vente, aucun reçu,
 * aucune remise appliquée) est une perte sèche pour le commerçant. La vente
 * est **unique** (`RG-001`) : la consommation des points doit donc y être
 * branchée, dans la **même** transaction que la vente, le stock et le
 * paiement.
 *
 * C'est le rôle du sous-lot **`P4.1 bis`** (dépôt `p3-caisse`), qui
 * appellera {@link redeemLoyaltyPointsInTransaction} **dans** la transaction
 * unique de la vente et y posera la **trace d'audit** de la conversion.
 *
 * ## La remise est **calculée par le serveur**
 *
 * Le client ne déclare jamais le montant de la remise : il demande un
 * nombre de points, et le serveur applique la **valeur du point en
 * vigueur** (`ShopSettings.loyaltyPointValue`) — la remise est donc toujours
 * un multiple **exact** de cette valeur, et ne porte **jamais** de centime.
 */

/**
 * Consomme des points de fidélité **dans une transaction** — `D5`, `C1`.
 *
 * ## Ce que fait la fonction
 *
 * 1. elle vérifie que l'appelant porte les permissions **`checkout`** et
 *    **`discounts`** : la conversion produit une **remise**, elle est donc
 *    réservée (`D5`) ;
 * 2. elle vérifie que le client porte **assez** de points ;
 * 3. elle **décrémente** son solde de points ;
 * 4. elle renvoie la **remise** correspondante — multiple exact de la valeur
 *    du point, jamais de centime.
 *
 * ## Les règles d'appel — **impératives** (`C1`)
 *
 * - la transaction est **fournie par l'appelant** : la fonction n'en ouvre
 *   **jamais** une elle-même, et n'a **aucun effet de bord** en dehors ;
 * - elle **ne doit** être appelée que **depuis une transaction de vente**
 *   (`P4.1 bis`, dépôt `p3-caisse`) : c'est la seule façon d'obtenir une
 *   remise **appliquée** à un ticket ;
 * - l'appelant est **responsable de l'audit** : la fonction n'écrit
 *   **aucune** trace (`SEC-01`, `D10`). La trace de la conversion sera posée
 *   par l'action d'audit dédiée de `P4.1 bis`, **dans la même transaction** ;
 * - la **valeur du point** est fournie par l'appelant, lue dans
 *   `ShopSettings.loyaltyPointValue` (valeur **en vigueur**, `D4`) — la
 *   fonction n'en lit aucune par elle-même, afin de rester sans effet de
 *   bord.
 *
 * @param tx Client de transaction Prisma — **fourni par l'appelant**.
 * @param params Client visé, nombre de points, valeur du point et
 *               permissions de l'appelant.
 * @returns La remise obtenue, ou le motif du refus.
 */
export async function redeemLoyaltyPointsInTransaction(
  tx: Prisma.TransactionClient,
  params: {
    /** Identifiant du client dont les points sont consommés. */
    readonly customerId: string;
    /** Nombre de points à convertir. */
    readonly points: number;
    /** Valeur d'un point, en FCFA. */
    readonly pointValue: number;
    /**
     * Permissions portées par l'appelant : la conversion exige `checkout`
     * **et** `discounts`.
     */
    readonly capabilities: readonly Capability[];
  },
): Promise<
  | {
      readonly ok: true;
      readonly discountCents: number;
      readonly discountAmount: string;
      readonly remainingPoints: number;
      /** Nom du client (pour la trace d'audit de l'appelant). */
      readonly customerName: string;
    }
  | { readonly ok: false; readonly code: LoyaltyErrorCode }
> {
  /*
   * Le refus de permission est **anticipé** : il précède toute lecture et
   * toute écriture. Une conversion refusée ne laisse donc **aucune** trace —
   * ni débit, ni entrée de journal (`SEC-01`).
   */
  if (!canConvertLoyaltyPoints(params.capabilities)) {
    return { ok: false, code: "forbidden" };
  }

  const conversion = computeLoyaltyDiscount(params.points, params.pointValue);

  if (!conversion.ok) {
    return {
      ok: false,
      code:
        conversion.code === "invalid-point-value"
          ? "invalid-point-value"
          : "invalid-points",
    };
  }

  const customer = await tx.customer.findUnique({
    where: { id: params.customerId },
    select: { id: true, name: true, loyaltyPoints: true },
  });

  if (customer === null) {
    return { ok: false, code: "not-found" };
  }

  if (customer.loyaltyPoints < params.points) {
    return { ok: false, code: "insufficient-points" };
  }

  /*
   * La décrémentation est **conditionnelle** : la garde `loyaltyPoints >=
   * points` est ré-évaluée par la base sur la ligne **verrouillée**. Deux
   * conversions concurrentes ne peuvent donc pas partir du même solde : la
   * seconde est refusée (`insufficient-points`) au lieu d'être **perdue** — un
   * « lost update » autoriserait à spent des points que le client n'a plus.
   */
  const updated = await tx.customer.updateMany({
    where: {
      id: params.customerId,
      loyaltyPoints: { gte: params.points },
    },
    data: { loyaltyPoints: { decrement: params.points } },
  });

  if (updated.count !== 1) {
    return { ok: false, code: "insufficient-points" };
  }

  /*
   * Le solde restant est **relu** dans la transaction : c'est la valeur
   * **effective** après la décrémentation conditionnelle, et non la valeur
   * lue avant — une conversion concurrente ne peut donc pas laisser un solde
   * fantôme dans la trace d'audit.
   */
  const refreshed = await tx.customer.findUnique({
    where: { id: params.customerId },
    select: { loyaltyPoints: true },
  });

  const remainingPoints = refreshed?.loyaltyPoints ?? 0;

  return {
    ok: true,
    discountCents: conversion.discountCents,
    discountAmount: conversion.discountAmount,
    remainingPoints,
    customerName: customer.name,
  };
}
