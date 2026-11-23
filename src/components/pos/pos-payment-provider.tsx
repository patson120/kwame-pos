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
  checkCreditLimit,
  defaultCreditDueDate,
  formatIsoDate,
  isCreditDueDatePast,
  isValidIsoDate,
  type PosCreditCustomer,
} from "@/lib/pos-credit";
import {
  computePaymentFloatIncrements,
  computePaymentPlanTotals,
  findModeOverpayment,
  paymentDigitsToCents,
  validatePaymentEntry,
  validatePaymentPlan,
  type PaymentEntry,
  type PaymentErrorCode,
  type PaymentFloatIncrements,
  type PaymentPlanTotals,
  type PosPlanMethod,
} from "@/lib/pos-payment";
import { searchPosCustomersAction } from "@/server/sales/customer-actions";

import { usePosCart } from "./pos-cart-provider";

/**
 * Fournisseur du **plan de paiement** du terminal POS — `FCT-402`, `FCT-403`,
 * `FCT-404`, `FCT-405`, `RG-011`, `RG-012`, `RG-015`, `RG-016`, `RG-019`,
 * `A1`, `A2`, `A3`, `A4`, `A6`, `A8`.
 *
 * ## Le plan est un **état client** (`A1`, `A9`)
 *
 * Comme le panier, le plan de paiement est un état **client** : il vit dans
 * le navigateur, il est composé par le caissier, et il ne produit **aucune**
 * écriture. La vente, ses lignes de paiement, ses mouvements de stock et la
 * dette sont écrits par `P3.8`, dans **une seule** transaction (`RG-001`).
 *
 * ## Le plan est **validé côté serveur** avant d'être transmis (`A1`, `A2`)
 *
 * Le caissier compose librement (plusieurs lignes, un même mode plusieurs
 * fois — `A6`), mais le **serveur fait foi** : c'est lui qui recalcule le
 * total du ticket sur le catalogue courant, vérifie la complétude du
 * paiement (`RG-011`), **re-resout le client crédité** et contrôle son
 * plafond (`RG-015`), et calcule la monnaie à rendre (`RG-012`).
 *
 * ## La monnaie est affichée **en temps réel** (`RG-012`, `A3`)
 *
 * Les totaux du fournisseur sont recalculés à **chaque** frappe : la monnaie
 * à rendre est donc affichée **avant** toute validation, en centimes
 * entiers, sans jamais passer par un flottant.
 *
 * ## Le **crédit** est **figé** dans le plan (`A2`, `A8`)
 *
 * Dès qu'une ligne de crédit est engagée, le **client** et la **date
 * d'échéance** sont figés dans le plan : ils sont transmis au serveur, qui
 * les relit (`Debt.customerId`, `Debt.dueDate`). Le caissier ne peut donc pas
 * changer de client au milieu d'un plan, ni en changer l'échéance après coup.
 */

/**
 * Ligne de paiement **engagée** dans le plan — `A6`.
 */
export interface PaymentEntryView extends PaymentEntry {
  /** Identifiant local de la ligne (pour sa suppression). */
  readonly id: string;
}

/**
 * Crédit **figé** dans le plan — `FCT-404`, `A2`, `A4`, `A8`.
 */
export interface PosPlanCredit {
  /** Client crédité, avec son encours et son plafond au moment du choix. */
  readonly customer: PosCreditCustomer;
  /** Date d'échéance (`AAAA-MM-JJ`). */
  readonly dueDate: string;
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
    readonly method: PosPlanMethod;
    readonly amountCents: number;
    readonly reference: string | null;
  }[];
  /**
   * Bloc de **crédit** du plan — `FCT-404`, `A2`.
   *
   * Le serveur **re-resout** le client : l'encours et le plafond transmis
   * par le client ne sont jamais repris tels quels (`A8`).
   */
  readonly credit: {
    readonly customerId: string;
    readonly dueDate: string;
  } | null;
}

/** Valeur exposée par le contexte du plan de paiement. */
export interface PosPaymentContextValue {
  /** Lignes de paiement engagées dans le plan. */
  readonly entries: readonly PaymentEntryView[];
  /** Mode de paiement en cours de composition. */
  readonly draftMethod: PosPlanMethod;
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
   * (`RG-020`), panier vide (`RG-011`), surpaiement mobile (`G1`), crédit
   * sans client (`RG-016`), échéance absente ou passée (`RG-016`) et
   * plafond de crédit dépassé (`RG-015`). Le paiement simplement incomplet
   * est, lui, porté par le rappel affiché sous les totaux.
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
  /** Terme de recherche du client crédité — `A8`. */
  readonly creditSearchTerm: string;
  /** Clients proposés par la recherche — `A8`. */
  readonly creditResults: readonly PosCreditCustomer[];
  /** `true` pendant une recherche de client. */
  readonly creditSearchPending: boolean;
  /** `true` si une recherche a déjà été menée (le vide est alors signifié). */
  readonly creditSearched: boolean;
  /** Client **sélectionné** pour le crédit (saisie en cours) — `A2`. */
  readonly creditCustomer: PosCreditCustomer | null;
  /** Date d'échéance en cours de saisie (`AAAA-MM-JJ`) — `A4`. */
  readonly creditDueDate: string;
  /** Crédit **figé** dans le plan (`null` si le plan n'est pas crédité) — `A2`. */
  readonly planCredit: PosPlanCredit | null;
  /** Change le mode de paiement en cours de composition. */
  readonly setDraftMethod: (method: PosPlanMethod) => void;
  /** Remplace le montant en cours de saisie. */
  readonly setDraftAmountDigits: (value: string) => void;
  /** Remplace la référence en cours de saisie. */
  readonly setDraftReference: (value: string) => void;
  /** Remplace le terme de recherche du client. */
  readonly setCreditSearchTerm: (value: string) => void;
  /** Recherche un client par nom ou par téléphone — `A8`. */
  readonly searchCreditCustomers: () => void;
  /** Sélectionne le client crédité — `A2`. */
  readonly selectCreditCustomer: (customer: PosCreditCustomer) => void;
  /** Remplace la date d'échéance en cours de saisie — `A4`. */
  readonly setCreditDueDate: (value: string) => void;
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
  const [draftMethod, setDraftMethodState] = useState<PosPlanMethod>("CASH");
  const [draftAmountDigits, setDraftAmountDigits] = useState("");
  const [draftReference, setDraftReference] = useState("");
  const [error, setError] = useState<PaymentErrorCode | null>(null);
  const [creditSearchTerm, setCreditSearchTerm] = useState("");
  const [creditResults, setCreditResults] = useState<
    readonly PosCreditCustomer[]
  >([]);
  const [creditSearchPending, setCreditSearchPending] = useState(false);
  const [creditSearched, setCreditSearched] = useState(false);
  const [creditCustomer, setCreditCustomer] = useState<PosCreditCustomer | null>(
    null,
  );
  const [creditDueDate, setCreditDueDateState] = useState(() =>
    defaultCreditDueDate(formatIsoDate(new Date())),
  );
  const [planCredit, setPlanCredit] = useState<PosPlanCredit | null>(null);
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
   * Refus **calculé** du plan engagé — `G1`, `G2`, `RG-015`, `RG-016`,
   * `RG-020`, `RG-011`.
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
      credit:
        planCredit === null
          ? undefined
          : {
              customerId: planCredit.customer.id,
              dueDate: planCredit.dueDate,
              today: formatIsoDate(new Date()),
              outstandingCents: planCredit.customer.outstandingCents,
              creditLimitCents: planCredit.customer.creditLimitCents,
            },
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
  }, [
    cartState.lines.length,
    cartTotals.totalCents,
    entries,
    planCredit,
    shiftOpen,
  ]);

  /**
   * Change le mode de paiement en cours de composition.
   *
   * La référence est **effacée** : une référence MTN MoMo n'a pas de sens
   * pour un paiement Orange Money, et inversement (`FCT-403`).
   *
   * ## Le montant du paiement mobile ou crédit est **proposé**
   *
   * Un paiement mobile couvre d'ordinaire **tout** ce qui reste à encaisser :
   * le montant est donc **pré-rempli** avec le reste à payer, pour éviter une
   * saisie au clavier sur un poste de caisse. Le caissier reste libre de le
   * modifier, et un reste à payer nul ou négatif ne pré-remplit rien.
   *
   * @param method Mode choisi.
   */
  const setDraftMethod = useCallback(
    (method: PosPlanMethod): void => {
      setDraftMethodState(method);
      setDraftReference("");
      setError(null);

      if (method === "CASH" || draftAmountDigits !== "") {
        return;
      }

      const remainingCents = Math.max(
        0,
        cartTotals.totalCents - committedTotals.coveredCents,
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
    [cartTotals.totalCents, committedTotals.coveredCents, draftAmountDigits],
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

    /*
     * Le **crédit** exige un **client identifié** (`RG-016`, `A2`) et une
     * **date d'échéance** valide et non passée (`RG-016`, `A4`). Le plan ne
     * peut créditer qu'**un** client : une seconde ligne de crédit pour un
     * autre client est refusée (`credit-customer-mismatch`).
     */
    let creditToFreeze: PosPlanCredit | null = null;

    if (draftMethod === "CREDIT") {
      const customer = creditCustomer;

      if (customer === null) {
        setError("credit-customer-required");

        return;
      }

      if (planCredit !== null && planCredit.customer.id !== customer.id) {
        setError("credit-customer-mismatch");

        return;
      }

      const dueDate = (planCredit?.dueDate ?? creditDueDate).trim();
      const today = formatIsoDate(new Date());

      if (dueDate === "") {
        setError("credit-due-date-required");

        return;
      }

      if (!isValidIsoDate(dueDate) || isCreditDueDatePast(dueDate, today)) {
        setError("credit-due-date-invalid");

        return;
      }

      /*
       * Le **plafond** est contrôlé immédiatement, avec la **même** fonction
       * pure que le serveur (`A3`) : le caissier voit donc immédiatement que
       * la vente dépasse le plafond du client. Le serveur refait le contrôle
       * sur l'encours **relu** de la base (`A8`).
       */
      const creditedCents = committedTotals.creditCents + amountCents;
      const limitCustomer = planCredit?.customer ?? customer;

      const withinLimit = checkCreditLimit({
        outstandingCents: limitCustomer.outstandingCents,
        creditLimitCents: limitCustomer.creditLimitCents,
        creditAmountCents: creditedCents,
      });

      if (!withinLimit) {
        setError("credit-limit-exceeded");

        return;
      }

      if (planCredit === null) {
        creditToFreeze = { customer, dueDate };
      }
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
     * Le **surpaiement** est refusé **avant** que la ligne n'entre dans le
     * plan (`G1`, `FCT-405`) : on ne rend pas de monnaie mobile, et le crédit
     * ne peut pas couvrir une part déjà couverte. Le serveur rejoue la même
     * règle lors de la vérification du plan (`A2`).
     */
    if (cartState.lines.length > 0) {
      const overpayment = findModeOverpayment(
        [...entries, validated.data],
        cartTotals.totalCents,
      );

      if (overpayment === "CREDIT") {
        setError("credit-overpayment");

        return;
      }

      if (overpayment !== null) {
        setError("mobile-overpayment");

        return;
      }
    }

    sequenceRef.current += 1;

    setEntries((current) => [
      ...current,
      { id: `paiement-${String(sequenceRef.current)}`, ...validated.data },
    ]);

    /*
     * Le crédit est **figé** dans le plan dès la première ligne de crédit
     * (`A2`, `A4`) : le client et l'échéance transmis au serveur ne
     * changent plus.
     */
    if (creditToFreeze !== null) {
      setPlanCredit(creditToFreeze);
      setCreditDueDateState(creditToFreeze.dueDate);
    }

    setDraftAmountDigits("");
    setDraftReference("");
    setError(null);
  }, [
    cartState.lines.length,
    cartTotals.totalCents,
    committedTotals.creditCents,
    creditCustomer,
    creditDueDate,
    draftAmountDigits,
    draftMethod,
    draftReference,
    entries,
    planCredit,
  ]);

  /**
   * Retire une ligne du plan.
   *
   * Le crédit **figé** est libéré avec sa dernière ligne : une vente sans
   * ligne de crédit n'ouvre aucune dette (`A2`).
   *
   * @param id Identifiant de la ligne.
   */
  const removeEntry = useCallback(
    (id: string): void => {
      const removed = entries.find((entry) => entry.id === id);

      if (removed === undefined) {
        return;
      }

      const remaining = entries.filter((entry) => entry.id !== id);

      setEntries(remaining);

      if (
        removed.method === "CREDIT" &&
        !remaining.some((entry) => entry.method === "CREDIT")
      ) {
        setPlanCredit(null);
        setCreditCustomer(null);
      }

      setError(null);
    },
    [entries],
  );

  /**
   * Vide le plan de paiement.
   */
  const clearEntries = useCallback((): void => {
    setEntries([]);
    setDraftAmountDigits("");
    setDraftReference("");
    setPlanCredit(null);
    setCreditCustomer(null);
    setError(null);
  }, []);

  /**
   * Recherche un client par **nom** ou par **téléphone** — `A8`.
   *
   * La recherche est **en lecture seule** : elle ne crée ni ne modifie
   * aucun client (`A9`).
   */
  const searchCreditCustomers = useCallback((): void => {
    const term = creditSearchTerm.trim();

    if (term.length < 2) {
      setCreditResults([]);
      setCreditSearched(false);

      return;
    }

    setCreditSearchPending(true);

    void searchPosCustomersAction(term).then((result) => {
      setCreditSearchPending(false);

      if (!result.ok) {
        setError(result.code);
        setCreditResults([]);
        setCreditSearched(true);

        return;
      }

      setCreditResults(result.customers);
      setCreditSearched(true);
    });
  }, [creditSearchTerm]);

  /**
   * Sélectionne le client crédité — `A2`.
   *
   * @param customer Client choisi dans la liste des résultats.
   */
  const selectCreditCustomer = useCallback(
    (customer: PosCreditCustomer): void => {
      setCreditCustomer(customer);
      setError(null);
    },
    [],
  );

  /**
   * Remplace la date d'échéance en cours de saisie — `A4`.
   *
   * @param value Date au format `AAAA-MM-JJ`.
   */
  const setCreditDueDate = useCallback((value: string): void => {
    setCreditDueDateState(value);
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
      credit:
        planCredit === null
          ? null
          : {
              customerId: planCredit.customer.id,
              dueDate: planCredit.dueDate,
            },
    };
  }, [cartState, entries, planCredit]);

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
      creditSearchTerm,
      creditResults,
      creditSearchPending,
      creditSearched,
      creditCustomer,
      creditDueDate,
      planCredit,
      setDraftMethod,
      setDraftAmountDigits: (value: string) => {
        setDraftAmountDigits(value);
        setError(null);
      },
      setDraftReference: (value: string) => {
        setDraftReference(value);
        setError(null);
      },
      setCreditSearchTerm: (value: string) => {
        setCreditSearchTerm(value);
        setCreditSearched(false);
        setError(null);
      },
      searchCreditCustomers,
      selectCreditCustomer,
      setCreditDueDate,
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
      creditCustomer,
      creditDueDate,
      creditResults,
      creditSearchPending,
      creditSearched,
      creditSearchTerm,
      draftAmountDigits,
      draftMethod,
      draftReference,
      entries,
      error,
      floatIncrements,
      planCredit,
      planError,
      removeEntry,
      searchCreditCustomers,
      selectCreditCustomer,
      setCreditDueDate,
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
