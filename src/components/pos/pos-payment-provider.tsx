"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import {
  computeCartTicketDiscountCents,
  lineDiscountCents,
} from "@/lib/pos-cart";
import {
  computePaymentFloatIncrements,
  computePaymentPlanTotals,
  findMobileOverpayment,
  paymentDigitsToCents,
  validatePaymentEntry,
  validatePaymentPlan,
  type PaymentEntry,
  type PaymentErrorCode,
  type PaymentFloatIncrements,
  type PaymentPlanTotals,
  type PosPaymentMethod,
} from "@/lib/pos-payment";

import { usePosCart } from "./pos-cart-provider";

/**
 * Fournisseur du **plan de paiement** du terminal POS — `FCT-402`, `FCT-403`,
 * `RG-011`, `RG-012`, `RG-025`, `A1`, `A6`.
 *
 * ## Le plan est un **état client** (`A1`, `A7`)
 *
 * Comme le panier, le plan de paiement est un état **client** : il vit dans
 * le navigateur, il est composé par le caissier, et il ne produit **aucune**
 * écriture. La vente, ses lignes de paiement et ses mouvements de stock sont
 * écrits par `P3.8`, dans **une seule** transaction (`RG-001`).
 *
 * ## Le plan est **validé côté serveur** avant d'être transmis (`A1`, `A2`)
 *
 * Le caissier compose librement (plusieurs lignes, un même mode plusieurs
 * fois — `A6`), mais le **serveur fait foi** : c'est lui qui recalcule le
 * total du ticket sur le catalogue courant, vérifie la complétude du
 * paiement (`RG-011`) et calcule la monnaie à rendre (`RG-012`).
 *
 * ## La monnaie est affichée **en temps réel** (`RG-012`, `A3`)
 *
 * Les totaux du fournisseur sont recalculés à **chaque** frappe : la monnaie
 * à rendre est donc affichée **avant** toute validation, en centimes
 * entiers, sans jamais passer par un flottant.
 */

/**
 * Ligne de paiement **engagée** dans le plan — `A6`.
 */
export interface PaymentEntryView extends PaymentEntry {
  /** Identifiant local de la ligne (pour sa suppression). */
  readonly id: string;
}

/**
 * Requête de validation transmise au serveur — `A1`.
 */
export interface PaymentPlanRequestView {
  /** Lignes du panier (données seules : le serveur retarifie). */
  readonly lines: readonly {
    readonly productId: string;
    readonly quantityMilli: number;
    readonly discountCents: number;
  }[];
  /** Remise globale du ticket, en centimes. */
  readonly ticketDiscountCents: number;
  /** Lignes de paiement, telles que composées par le caissier. */
  readonly entries: readonly {
    readonly method: PosPaymentMethod;
    readonly amountCents: number;
    readonly reference: string | null;
  }[];
}

/** Valeur exposée par le contexte du plan de paiement. */
export interface PosPaymentContextValue {
  /** Lignes de paiement engagées dans le plan. */
  readonly entries: readonly PaymentEntryView[];
  /** Mode de paiement en cours de composition. */
  readonly draftMethod: PosPaymentMethod;
  /** Montant en cours de saisie (suite de chiffres). */
  readonly draftAmountDigits: string;
  /** Référence de transaction en cours de saisie. */
  readonly draftReference: string;
  /** Montant en cours de saisie, en centimes (`0` si vide ou illisible). */
  readonly draftAmountCents: number;
  /** Dernier refus du plan (`null` si aucun). */
  readonly error: PaymentErrorCode | null;
  /**
   * Refus **calculé** du plan engagé (`null` si le plan est acceptable).
   *
   * Il porte les refus que le caissier ne peut pas ignorer : caisse fermée
   * (`RG-020`), panier vide (`RG-011`) et surpaiement mobile (`G1`). Le
   * paiement simplement incomplet est, lui, porté par le rappel affiché sous
   * les totaux.
   */
  readonly planError: PaymentErrorCode | null;
  /** `true` si une caisse (shift) est ouverte (`RG-020`). */
  readonly shiftOpen: boolean;
  /** Totaux du plan **engagé** (hors saisie en cours). */
  readonly committedTotals: PaymentPlanTotals;
  /** Totaux du plan **complet** (engagé + saisie en cours). */
  readonly totals: PaymentPlanTotals;
  /** Répartition des flottants du plan complet — `RG-025`, `A4`. */
  readonly floatIncrements: PaymentFloatIncrements;
  /** Change le mode de paiement en cours de composition. */
  readonly setDraftMethod: (method: PosPaymentMethod) => void;
  /** Remplace le montant en cours de saisie. */
  readonly setDraftAmountDigits: (value: string) => void;
  /** Remplace la référence en cours de saisie. */
  readonly setDraftReference: (value: string) => void;
  /** Engage la ligne en cours de composition dans le plan. */
  readonly commitDraft: () => void;
  /** Retire une ligne du plan. */
  readonly removeEntry: (id: string) => void;
  /** Vide le plan. */
  readonly clearEntries: () => void;
  /** Efface le refus courant. */
  readonly dismissError: () => void;
  /** Construit la requête de validation serveur. */
  readonly buildRequest: () => PaymentPlanRequestView;
}

const PosPaymentContext = createContext<PosPaymentContextValue | null>(null);

/**
 * Propriétés du {@link PosPaymentProvider}.
 */
export interface PosPaymentProviderProps {
  /** Enfants (panneau d'encaissement). */
  readonly children: ReactNode;
  /**
   * `true` si une **caisse** (shift) est ouverte (`RG-020`).
   *
   * Sans shift ouvert, aucune vente n'est possible : l'écran d'encaissement
   * affiche alors le refus **dans** la modale (`G2`).
   */
  readonly shiftOpen: boolean;
}

/**
 * Fournisseur du plan de paiement.
 *
 * @param props Propriétés du fournisseur.
 * @returns L'arbre des enfants, doté du contexte du plan de paiement.
 */
export function PosPaymentProvider({
  children,
  shiftOpen,
}: PosPaymentProviderProps) {
  const { state: cartState, totals: cartTotals } = usePosCart();
  const [entries, setEntries] = useState<readonly PaymentEntryView[]>([]);
  const [draftMethod, setDraftMethodState] =
    useState<PosPaymentMethod>("CASH");
  const [draftAmountDigits, setDraftAmountDigits] = useState("");
  const [draftReference, setDraftReference] = useState("");
  const [error, setError] = useState<PaymentErrorCode | null>(null);
  const sequenceRef = useRef(0);

  /**
   * Construit la ligne en cours de composition, si elle est valide.
   */
  const draftEntry = useMemo((): PaymentEntry | null => {
    const amountCents = paymentDigitsToCents(draftAmountDigits);

    if (amountCents === null) {
      return null;
    }

    const validated = validatePaymentEntry({
      method: draftMethod,
      amountCents,
      reference: draftReference,
    });

    return validated.ok ? validated.data : null;
  }, [draftAmountDigits, draftMethod, draftReference]);

  const committedTotals = useMemo(
    (): PaymentPlanTotals =>
      computePaymentPlanTotals(entries, cartTotals.totalCents),
    [cartTotals.totalCents, entries],
  );

  const totals = useMemo((): PaymentPlanTotals => {
    const effective =
      draftEntry === null ? entries : [...entries, draftEntry];

    return computePaymentPlanTotals(effective, cartTotals.totalCents);
  }, [cartTotals.totalCents, draftEntry, entries]);

  const floatIncrements = useMemo(
    (): PaymentFloatIncrements =>
      computePaymentFloatIncrements(
        draftEntry === null ? entries : [...entries, draftEntry],
      ),
    [draftEntry, entries],
  );

  /**
   * Refus **calculé** du plan engagé — `G1`, `G2`, `RG-020`, `RG-011`.
   *
   * Les règles appliquées sont **exactement** celles du domaine pur : le
   * client et le serveur ne peuvent donc pas diverger. Le refus est calculé à
   * chaque frappe, pour que le caissier voie le problème **avant** de
   * composer un plan qui serait refusé.
   */
  const planError = useMemo((): PaymentErrorCode | null => {
    if (!shiftOpen) {
      return "shift-closed";
    }

    if (cartState.lines.length === 0) {
      return "empty-cart";
    }

    if (entries.length === 0) {
      return null;
    }

    const validation = validatePaymentPlan({
      entries: entries.map((entry) => ({
        method: entry.method,
        amountCents: entry.amountCents,
        reference: entry.reference,
      })),
      totalCents: cartTotals.totalCents,
      lineCount: cartState.lines.length,
    });

    if (validation.ok) {
      return null;
    }

    /*
     * Le paiement simplement **incomplet** est rappelé par le message sous
     * les totaux : il ne porte donc pas de refus ici. Le surpaiement mobile,
     * lui, est un refus à part entière (`G1`).
     */
    if (validation.code === "payment-incomplete") {
      return null;
    }

    return validation.code;
  }, [cartState.lines.length, cartTotals.totalCents, entries, shiftOpen]);

  /**
   * Change le mode de paiement en cours de composition.
   *
   * La référence est **effacée** : une référence MTN MoMo n'a pas de sens
   * pour un paiement Orange Money, et inversement (`FCT-403`).
   *
   * ## Le montant du paiement mobile est **proposé**
   *
   * Un paiement mobile couvre d'ordinaire **tout** ce qui reste à encaisser :
   * le montant est donc **pré-rempli** avec le reste à payer, pour éviter une
   * saisie au clavier sur un poste de caisse. Le caissier reste libre de le
   * modifier, et un reste à payer nul ou négatif ne pré-remplit rien.
   *
   * @param method Mode choisi.
   */
  const setDraftMethod = useCallback(
    (method: PosPaymentMethod): void => {
      setDraftMethodState(method);
      setDraftReference("");
      setError(null);

      if (method === "CASH" || draftAmountDigits !== "") {
        return;
      }

      const remainingCents = Math.max(
        0,
        cartTotals.totalCents - committedTotals.receivedCents,
      );

      if (remainingCents === 0) {
        return;
      }

      /*
       * Le montant est exprimé en **centimes entiers** ; il est ramené à
       * l'unité (le FCFA ne s'utilise pas en centimes) par une division
       * entière — un reste de centimes ne peut donc pas être perdu.
       */
      setDraftAmountDigits(String(Math.floor(remainingCents / 100)));
    },
    [cartTotals.totalCents, committedTotals.receivedCents, draftAmountDigits],
  );

  /**
   * Engage la ligne en cours de composition dans le plan.
   *
   * La ligne est validée par les **règles du domaine** : un montant nul ou
   * une référence mobile manquante sont donc **refusés explicitement**, et le
   * refus est affiché (`RG-011`, `FCT-403`).
   */
  const commitDraft = useCallback((): void => {
    const amountCents = paymentDigitsToCents(draftAmountDigits);

    if (amountCents === null) {
      setError("invalid-amount");

      return;
    }

    const validated = validatePaymentEntry({
      method: draftMethod,
      amountCents,
      reference: draftReference,
    });

    if (!validated.ok) {
      setError(validated.code);

      return;
    }

    /*
     * Le **surpaiement mobile** est refusé **avant** que la ligne n'entre dans
     * le plan (`G1`) : on ne rend pas de monnaie mobile, et le client ne doit
     * pas perdre la différence. Le serveur rejoue la même règle lors de la
     * vérification du plan (`A2`).
     */
    if (
      cartState.lines.length > 0 &&
      findMobileOverpayment(
        [...entries, validated.data],
        cartTotals.totalCents,
      ) !== null
    ) {
      setError("mobile-overpayment");

      return;
    }

    sequenceRef.current += 1;

    setEntries((current) => [
      ...current,
      { id: `paiement-${String(sequenceRef.current)}`, ...validated.data },
    ]);
    setDraftAmountDigits("");
    setDraftReference("");
    setError(null);
  }, [
    cartState.lines.length,
    cartTotals.totalCents,
    draftAmountDigits,
    draftMethod,
    draftReference,
    entries,
  ]);

  /**
   * Retire une ligne du plan.
   *
   * @param id Identifiant de la ligne.
   */
  const removeEntry = useCallback((id: string): void => {
    setEntries((current) => current.filter((entry) => entry.id !== id));
    setError(null);
  }, []);

  /**
   * Vide le plan de paiement.
   */
  const clearEntries = useCallback((): void => {
    setEntries([]);
    setDraftAmountDigits("");
    setDraftReference("");
    setError(null);
  }, []);

  /**
   * Construit la requête de validation serveur — `A1`.
   *
   * Le client transmet les **données** du panier, **jamais** les prix : le
   * serveur relit le catalogue et retarifie (`AD-17.2`).
   */
  const buildRequest = useCallback((): PaymentPlanRequestView => {
    return {
      lines: cartState.lines.map((line) => ({
        productId: line.productId,
        quantityMilli: line.quantityMilli,
        discountCents: lineDiscountCents(line),
      })),
      ticketDiscountCents: computeCartTicketDiscountCents(cartState),
      entries: entries.map((entry) => ({
        method: entry.method,
        amountCents: entry.amountCents,
        reference: entry.reference,
      })),
    };
  }, [cartState, entries]);

  const value = useMemo(
    (): PosPaymentContextValue => ({
      entries,
      draftMethod,
      draftAmountDigits,
      draftReference,
      draftAmountCents: paymentDigitsToCents(draftAmountDigits) ?? 0,
      error,
      planError,
      shiftOpen,
      committedTotals,
      totals,
      floatIncrements,
      setDraftMethod,
      setDraftAmountDigits: (value: string) => {
        setDraftAmountDigits(value);
        setError(null);
      },
      setDraftReference: (value: string) => {
        setDraftReference(value);
        setError(null);
      },
      commitDraft,
      removeEntry,
      clearEntries,
      dismissError: () => {
        setError(null);
      },
      buildRequest,
    }),
    [
      buildRequest,
      clearEntries,
      commitDraft,
      committedTotals,
      draftAmountDigits,
      draftMethod,
      draftReference,
      entries,
      error,
      floatIncrements,
      planError,
      removeEntry,
      setDraftMethod,
      shiftOpen,
      totals,
    ],
  );

  return (
    <PosPaymentContext.Provider value={value}>{children}</PosPaymentContext.Provider>
  );
}

/**
 * Accède au contexte du plan de paiement.
 *
 * @returns Le contexte du plan de paiement.
 */
export function usePosPayment(): PosPaymentContextValue {
  const context = useContext(PosPaymentContext);

  if (context === null) {
    throw new Error(
      "usePosPayment doit être utilisé à l'intérieur d'un PosPaymentProvider.",
    );
  }

  return context;
}
