"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import { useOptionalPosCatalog } from "@/components/offline/offline-catalog-provider";
import { useNetworkStatus } from "@/components/offline/use-network-status";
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
import {
  loyaltyPointValueCents,
  maxRedeemablePoints,
  type PosLoyaltyErrorCode,
} from "@/lib/pos-loyalty";
import { playPosFeedback } from "@/lib/pos-feedback";
import { readPosPreferences } from "@/lib/pos-preferences";
import { searchOfflineCustomers } from "@/lib/offline/offline-customers";
import { getOfflineStore } from "@/lib/offline/offline-database";
import { recordOfflineSale as recordOfflineSaleLocally } from "@/lib/offline/offline-sale-service";
import type { OfflineSaleRefusal } from "@/lib/offline/offline-sale";
import type { OfflineLocalSale } from "@/lib/offline/offline-types";
import type {
  SaleErrorCode,
  SaleLineInput,
  ValidatedSaleData,
} from "@/lib/pos-sale";
import { searchPosCustomersAction } from "@/server/sales/customer-actions";
import { validatePosSaleAction } from "@/server/sales/sale-actions";

import { usePosCart } from "./pos-cart-provider";

/**
 * Fournisseur du **plan de paiement** du terminal POS — `FCT-402`, `FCT-403`,
 * `FCT-404`, `FCT-405`, `FCT-406`, `FCT-310`, `RG-001`, `RG-011`, `RG-012`,
 * `RG-015`, `RG-016`, `RG-019`, `A1`, `A2`, `A3`, `A4`, `A6`, `A8`.
 *
 * ## Le plan est un **état client** (`A1`, `A9`)
 *
 * Comme le panier, le plan de paiement est un état **client** : il vit dans
 * le navigateur, il est composé par le caissier, et il ne produit **aucune**
 * écriture. La vente, ses lignes de paiement, ses mouvements de stock et la
 * dette sont écrits par `P3.8a`, dans **une seule** transaction (`RG-001`).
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
 *
 * ## Le **client** est **optionnel** (`FCT-310`)
 *
 * Le client sélectionné est celui **du ticket** : il est associé à la vente
 * (et rapporte donc des points de fidélité), et il devient le **client
 * crédité** dès qu'une ligne de crédit est engagée. Une vente **sans**
 * client reste valide.
 *
 * ## La **vente** est validée en **une seule** transaction (`RG-001`)
 *
 * Le bouton de validation appelle l'action serveur : la vente, le stock, les
 * paiements, la dette, la fidélité et les flottants sont écrits **ensemble**,
 * ou **pas du tout**. L'écran « Cha-Ching » est affiché après l'écriture,
 * jamais avant.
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
  /**
   * Client associé au ticket (`null` si aucun) — `FCT-310`.
   *
   * Le serveur en a besoin pour **relire le solde de points** du client et
   * vérifier la faisabilité de la conversion (`D2`) : le total annoncé au
   * caissier est donc celui du ticket **réduit** (`D6`).
   */
  readonly customerId: string | null;
  /**
   * Points de fidélité à **convertir** en remise — `FCT-702`, `D2`.
   *
   * Ce n'est **pas** un montant : le serveur **recalcule** la remise.
   */
  readonly loyaltyPointsToRedeem: number;
}

/**
 * Requête de **vente** transmise au serveur — `A1`, `A2`.
 *
 * ## Ce qu'elle **ne** porte pas
 *
 * Elle ne porte **aucun** montant de vente : ni total, ni sous-total, ni
 * prix. Le serveur relit le catalogue, retarife chaque ligne et recalcule
 * les totaux (`AD-17.2`) : un total erroné ne peut donc pas faire passer une
 * vente.
 */
export interface SaleRequestView {
  /** Shift courant (`RG-020`). */
  readonly shiftId: string;
  /** Ticket repris dont le panier est issu (`null` si aucun). */
  readonly sourceTicketId: string | null;
  /** Client associé à la vente (`null` si aucun) — `FCT-310`. */
  readonly customerId: string | null;
  /** Lignes du panier (données seules : le serveur retarifie). */
  readonly lines: readonly SaleLineInput[];
  /** Remise globale du ticket, en centimes. */
  readonly ticketDiscountCents: number;
  /** Lignes de paiement, telles que composées par le caissier. */
  readonly entries: readonly {
    readonly method: PosPlanMethod;
    readonly amountCents: number;
    readonly reference: string | null;
  }[];
  /** Bloc de **crédit** du plan (`null` si la vente n'est pas créditée). */
  readonly credit: {
    readonly customerId: string;
    readonly dueDate: string;
  } | null;
  /**
   * Autorisations du **PIN Manager** présentées pour les remises au-delà du
   * seuil de `RG-009` — `A1`.
   */
  readonly managerAuthorizations: readonly {
    readonly token: string;
    readonly reason: string;
  }[];
  /**
   * Points de fidélité à **convertir** en remise — `FCT-702`, `D2`.
   *
   * Ce n'est **pas** un montant : le serveur **recalcule** la remise dans la
   * transaction, à partir du catalogue, du solde du client et de la valeur du
   * point en vigueur.
   */
  readonly loyaltyPointsToRedeem: number;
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
  readonly customerSearchTerm: string;
  /** Clients proposés par la recherche — `A8`. */
  readonly customerResults: readonly PosCreditCustomer[];
  /** `true` pendant une recherche de client. */
  readonly customerSearchPending: boolean;
  /** `true` si une recherche a déjà été menée (le vide est alors signifié). */
  readonly customerSearched: boolean;
  /** Client **sélectionné** pour le crédit (saisie en cours) — `A2`. */
  readonly customer: PosCreditCustomer | null;
  /** Date d'échéance en cours de saisie (`AAAA-MM-JJ`) — `A4`. */
  readonly creditDueDate: string;
  /** Crédit **figé** dans le plan (`null` si le plan n'est pas crédité) — `A2`. */
  readonly planCredit: PosPlanCredit | null;
  /**
   * Valeur du point de fidélité en vigueur, en FCFA (`FCT-702`, `D1`).
   *
   * Elle est **lue par le serveur** : l'interface ne la devine jamais.
   */
  readonly loyaltyPointValue: number | null;
  /**
   * `true` si le profil **peut** convertir des points en remise (`D12`).
   *
   * La conversion exige les permissions **`checkout`** **et** **`discounts`** :
   * l'entrée n'est donc **pas** proposée à un profil qui ne pourrait pas
   * l'appliquer.
   */
  readonly loyaltyConversionAllowed: boolean;
  /**
   * Points de fidélité demandés pour la **conversion** en remise (`FCT-702`).
   *
   * La valeur **zéro** signifie « aucune conversion demandée ».
   */
  readonly loyaltyPointsToRedeem: number;
  /**
   * Remise obtenue par la conversion demandée, en **centimes entiers**.
   *
   * Elle est bornée par le total du ticket **et** par le solde du client
   * (`D3`) : c'est donc une **estimation** — le serveur fait foi (`D2`).
   */
  readonly loyaltyDiscountCents: number;
  /**
   * Nombre **maximal** de points convertibles sur ce ticket (`D3`).
   *
   * Il est borné par le **solde** du client et par le **total du ticket**.
   */
  readonly maxLoyaltyPoints: number;
  /**
   * Total **à payer**, en centimes : le total du ticket **diminué** de la
   * remise de fidélité (`D6`).
   */
  readonly payableTotalCents: number;
  /**
   * Renseigne les **paramètres de fidélité** lus par le serveur (`D1`).
   *
   * @param settings Valeur du point et droit de convertir.
   */
  readonly setLoyaltySettings: (settings: {
    readonly pointValue: number;
    readonly canConvert: boolean;
  }) => void;
  /**
   * Demande la **conversion** de `points` points en remise (`FCT-702`).
   *
   * `0` retire la conversion. Le plan de paiement est **remis à zéro** : il
   * a été composé pour un autre total.
   */
  readonly setLoyaltyPointsToRedeem: (points: number) => void;
  /** Change le mode de paiement en cours de composition. */
  readonly setDraftMethod: (method: PosPlanMethod) => void;
  /** Remplace le montant en cours de saisie. */
  readonly setDraftAmountDigits: (value: string) => void;
  /** Remplace la référence en cours de saisie. */
  readonly setDraftReference: (value: string) => void;
  /** Remplace le terme de recherche du client. */
  readonly setCustomerSearchTerm: (value: string) => void;
  /** Recherche un client par nom ou par téléphone — `A8`. */
  readonly searchCustomers: () => void;
  /**
   * Sélectionne le client du ticket — `FCT-310`, `A2`.
   *
   * `null` **retire** le client : la vente reste alors valable, sans client
   * (`FCT-310`).
   */
  readonly selectCustomer: (customer: PosCreditCustomer | null) => void;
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
  /**
   * Requête de **vente** transmise au serveur — `A1`, `A2`.
   *
   * Elle ne porte **aucun** montant calculé par le client : le serveur
   * relit le catalogue et recalcule tout (`AD-17.2`).
   */
  readonly buildSaleRequest: () => SaleRequestView;
  /** `true` pendant l'écriture de la vente (`RG-001`). */
  readonly isValidating: boolean;
  /**
   * `true` si le poste est **en ligne** (`D15`).
   *
   * Hors ligne, les modes de paiement qui exigent le **réseau** (MTN MoMo,
   * Orange Money) et le **crédit** sont indisponibles (`D12`) : le panneau
   * d'encaissement le dit **avant** toute saisie, et non au moment de
   * valider (`E2`).
   */
  readonly isOnline: boolean;
  /** Dernier refus de la validation de vente (`null` si aucun) — `A11`. */
  readonly saleError: SaleErrorCode | null;
  /**
   * Cause du **refus de conversion de fidélité** (`null` si le refus n'en est
   * pas un) — `C3`.
   *
   * Elle est **transportée par le serveur** : le caissier reçoit la **vraie**
   * cause du refus (solde de points insuffisant, valeur du point invalide…)
   * au lieu d'un refus de paiement trompeur.
   */
  readonly saleLoyaltyRefusal: PosLoyaltyErrorCode | null;
  /** Vente validée (`null` si aucune vente n'a été validée) — `FCT-406`. */
  readonly sale: ValidatedSaleData | null;
  /**
   * Vente **hors ligne** enregistrée sur le poste (`null` si aucune).
   *
   * Elle est **écrite localement** (`D9`) : aucune écriture serveur n'a été
   * produite, et la vente sera synchronisée au retour du réseau (`P5.2`).
   */
  readonly offlineSale: OfflineLocalSale | null;
  /**
   * Refus d'une vente **hors ligne** (`null` si aucun).
   *
   * Les refus hors ligne sont **distincts** des refus du serveur : ils
   * portent sur les règles propres au mode hors ligne (`D11`, `D12`).
   */
  readonly offlineError: OfflineSaleRefusal | null;
  /** Valide la vente — transaction unique (`RG-001`). */
  readonly validateSale: () => void;
  /** Ferme l'écran de succès et prépare la vente suivante. */
  readonly dismissSale: () => void;
  /** Ferme l'écran de confirmation hors ligne. */
  readonly dismissOfflineSale: () => void;
  /** Efface le refus hors ligne. */
  readonly dismissOfflineError: () => void;
}

const PosPaymentContext = createContext<PosPaymentContextValue | null>(null);

/**
 * Propriétés du {@link PosPaymentProvider}.
 */
export interface PosPaymentProviderProps {
  /** Enfants (panneau d'encaissement). */
  readonly children: ReactNode;
  /**
   * Identifiant du **shift** courant (`null` si aucune caisse n'est ouverte).
   *
   * Sans shift ouvert, aucune vente n'est possible : l'écran d'encaissement
   * affiche alors le refus **dans** la modale (`G2`). L'identifiant est
   * transmis au serveur, qui **revérifie** que la caisse est bien ouverte
   * (`RG-020`).
   */
  readonly shiftId: string | null;
  /**
   * Nom du **caissier** (`User.name`).
   *
   * Il est porté par la vente **hors ligne** (`D9`) : le reçu local et la
   * file de synchronisation doivent donc nommer leur auteur.
   */
  readonly cashierName: string;
}

/**
 * Fournisseur du plan de paiement.
 *
 * @param props Propriétés du fournisseur.
 * @returns L'arbre des enfants, doté du contexte du plan de paiement.
 */
export function PosPaymentProvider({
  children,
  shiftId,
  cashierName,
}: PosPaymentProviderProps) {
  const shiftOpen = shiftId !== null;
  /*
   * L'état du réseau est **celui du catalogue** (`D6`, `D15`) : la grille et
   * l'encaissement ne peuvent donc pas diverger sur l'état hors ligne. Le
   * hook local n'est qu'un **repli**, pour un terminal utilisé sans le
   * fournisseur du catalogue (tests, écrans isolés).
   */
  const networkOnline = useNetworkStatus();
  const catalog = useOptionalPosCatalog();
  const isOnline = catalog?.isOnline ?? networkOnline;
  const {
    state: cartState,
    totals: cartTotals,
    managerAuthorizations,
    clearCart,
  } = usePosCart();
  const [entries, setEntries] = useState<readonly PaymentEntryView[]>([]);
  const [draftMethod, setDraftMethodState] = useState<PosPlanMethod>("CASH");
  const [draftAmountDigits, setDraftAmountDigits] = useState("");
  const [draftReference, setDraftReference] = useState("");
  const [error, setError] = useState<PaymentErrorCode | null>(null);
  const [customerSearchTerm, setCustomerSearchTerm] = useState("");
  const [customerResults, setCustomerResults] = useState<
    readonly PosCreditCustomer[]
  >([]);
  const [customerSearchPending, setCustomerSearchPending] = useState(false);
  const [customerSearched, setCustomerSearched] = useState(false);
  const [customer, setCustomer] = useState<PosCreditCustomer | null>(
    null,
  );
  const [creditDueDate, setCreditDueDateState] = useState(() =>
    defaultCreditDueDate(formatIsoDate(new Date())),
  );
  const [planCredit, setPlanCredit] = useState<PosPlanCredit | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [saleError, setSaleError] = useState<SaleErrorCode | null>(null);
  /*
   * La **cause** du refus de conversion de fidélité (`C3`) : elle est
   * transportée par le serveur et affichée **explicitement** au caissier.
   */
  const [saleLoyaltyRefusal, setSaleLoyaltyRefusal] =
    useState<PosLoyaltyErrorCode | null>(null);
  const [sale, setSale] = useState<ValidatedSaleData | null>(null);
  /*
   * La vente **hors ligne** (`D9`) : elle est écrite localement, et le
   * caissier est prié de le confirmer explicitement.
   */
  const [offlineSale, setOfflineSale] = useState<OfflineLocalSale | null>(null);
  /* Le refus hors ligne (`D11`, `D12`). */
  const [offlineError, setOfflineError] =
    useState<OfflineSaleRefusal | null>(null);
  /*
   * La **conversion de fidélité** (`FCT-702`, `D1`, `D2`) : le caissier
   * demande un **nombre de points**, jamais un montant. Le serveur
   * recalcule la remise.
   */
  const [loyaltySettings, setLoyaltySettingsState] = useState<{
    readonly pointValue: number | null;
    readonly canConvert: boolean;
  }>({ pointValue: null, canConvert: false });
  const [loyaltyPointsToRedeem, setLoyaltyPointsToRedeemState] = useState(0);
  /*
   * La valeur du point et le droit de convertir sont **lus par le serveur** :
   * l'interface ne les devine jamais (`D1`, `D12`).
   */
  const loyaltyPointValue = loyaltySettings.pointValue;
  const loyaltyConversionAllowed = loyaltySettings.canConvert;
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

  /*
   * La **conversion de fidélité** réduit le total à payer (`FCT-702`, `D6`) :
   * c'est le total **réduit** que le plan de paiement doit couvrir. La
   * remise est ici une **estimation** : le serveur fait foi (`D2`).
   */
  const loyaltyDiscountCents = useMemo((): number => {
    if (loyaltyPointValue === null || loyaltyPointsToRedeem <= 0) {
      return 0;
    }

    const valueCents = loyaltyPointValueCents(loyaltyPointValue);

    if (valueCents === null) {
      return 0;
    }

    return Math.min(
      loyaltyPointsToRedeem * valueCents,
      Math.max(0, cartTotals.totalCents),
    );
  }, [cartTotals.totalCents, loyaltyPointValue, loyaltyPointsToRedeem]);

  const payableTotalCents = Math.max(
    0,
    cartTotals.totalCents - loyaltyDiscountCents,
  );

  /**
   * Le **maximum** de points convertibles : il est borné par le **solde** du
   * client et par le **total du ticket** (`D3`).
   */
  const maxLoyaltyPoints = useMemo((): number => {
    if (loyaltyPointValue === null || customer === null) {
      return 0;
    }

    return maxRedeemablePoints({
      ticketTotalCents: cartTotals.totalCents,
      pointValue: loyaltyPointValue,
      customerPoints: customer.loyaltyPoints,
    });
  }, [cartTotals.totalCents, customer, loyaltyPointValue]);

  const committedTotals = useMemo(
    (): PaymentPlanTotals =>
      computePaymentPlanTotals(entries, payableTotalCents),
    [entries, payableTotalCents],
  );

  const totals = useMemo((): PaymentPlanTotals => {
    const effective =
      draftEntry === null ? entries : [...entries, draftEntry];

    return computePaymentPlanTotals(effective, payableTotalCents);
  }, [draftEntry, entries, payableTotalCents]);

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
      totalCents: payableTotalCents,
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
    entries,
    payableTotalCents,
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
        payableTotalCents - committedTotals.coveredCents,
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
    [committedTotals.coveredCents, draftAmountDigits, payableTotalCents],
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
      const selected = customer;

      if (selected === null) {
        setError("credit-customer-required");

        return;
      }

      if (planCredit !== null && planCredit.customer.id !== selected.id) {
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
      const limitCustomer = planCredit?.customer ?? selected;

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
        creditToFreeze = { customer: selected, dueDate };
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
        payableTotalCents,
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
    payableTotalCents,
    committedTotals.creditCents,
    customer,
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
        setCustomer(null);
      }

      setError(null);
    },
    [entries],
  );

  /**
   * Vide le **plan de paiement** sans perdre le client.
   *
   * Le plan est composé pour **un** total : dès que la conversion de
   * fidélité change, les lignes saisies ne correspondent plus au total à
   * payer (`D6`). Elles sont donc remises à zéro — le caissier compose un
   * plan **adapté** au nouveau total.
   */
  const resetPlan = useCallback((): void => {
    setEntries([]);
    setDraftAmountDigits("");
    setDraftReference("");
    setPlanCredit(null);
    setError(null);
  }, []);

  /**
   * Vide le plan de paiement **et** retire le client.
   *
   * La conversion de fidélité est **retirée** avec lui : les points
   * convertis appartiennent au client du ticket.
   */
  const clearEntries = useCallback((): void => {
    resetPlan();
    setCustomer(null);
    setLoyaltyPointsToRedeemState(0);
  }, [resetPlan]);

  /**
   * Renseigne les **paramètres de fidélité** lus par le serveur (`D1`, `D12`).
   *
   * @param settings Valeur du point et droit de convertir.
   */
  const setLoyaltySettings = useCallback(
    (settings: {
      readonly pointValue: number;
      readonly canConvert: boolean;
    }): void => {
      setLoyaltySettingsState(settings);
    },
    [],
  );

  /*
   * Un **panier vide** ne peut pas être encaissé : le plan de paiement et la
   * conversion de fidélité sont donc remis à zéro. C'est notamment le cas
   * après la **suspension** d'un ticket : la conversion est **appliquée à la
   * validation**, jamais à la suspension (`D10`) — le caissier la réapplique
   * à la reprise.
   */
  useEffect(() => {
    if (cartState.lines.length > 0) {
      return;
    }

    resetPlan();
    setLoyaltyPointsToRedeemState(0);
  }, [cartState.lines.length, resetPlan]);

  /**
   * Demande la **conversion** de `points` points en remise (`FCT-702`).
   *
   * ## Ce que fait la fonction
   *
   * - elle **borne** la demande au maximum convertible — solde du client et
   *   total du ticket (`D3`) ;
   * - elle **remet le plan de paiement à zéro** : il était composé pour un
   *   autre total (`D6`).
   *
   * @param points Nombre de points à convertir (`0` retire la conversion).
   */
  const setLoyaltyPointsToRedeem = useCallback(
    (points: number): void => {
      if (!Number.isSafeInteger(points) || points <= 0) {
        setLoyaltyPointsToRedeemState(0);
        resetPlan();

        return;
      }

      setLoyaltyPointsToRedeemState(Math.min(points, maxLoyaltyPoints));
      resetPlan();
    },
    [maxLoyaltyPoints, resetPlan],
  );

  /**
   * Recherche un client par **nom** ou par **téléphone** — `A8`.
   *
   * La recherche est **en lecture seule** : elle ne crée ni ne modifie
   * aucun client (`A9`).
   *
   * ## Hors ligne, le carnet **local** fait foi (`D14`)
   *
   * Le carnet clients est mis en cache avec le catalogue : hors ligne, la
   * recherche porte donc sur la **base locale**, avec les mêmes règles que
   * le serveur (nom ou téléphone, insensible à la casse, résultats bornés).
   */
  const searchCustomers = useCallback((): void => {
    const term = customerSearchTerm.trim();

    if (term.length < 2) {
      setCustomerResults([]);
      setCustomerSearched(false);

      return;
    }

    if (!isOnline) {
      setCustomerSearchPending(true);

      void getOfflineStore()
        .then((store) => store.customers.getAll())
        .then((customers) => {
          setCustomerSearchPending(false);
          setCustomerResults(searchOfflineCustomers(customers, term));
          setCustomerSearched(true);
        })
        .catch(() => {
          setCustomerSearchPending(false);
          setCustomerResults([]);
          setCustomerSearched(true);
        });

      return;
    }

    setCustomerSearchPending(true);

    void searchPosCustomersAction(term).then((result) => {
      setCustomerSearchPending(false);

      if (!result.ok) {
        setError(result.code);
        setCustomerResults([]);
        setCustomerSearched(true);

        return;
      }

      setCustomerResults(result.customers);
      setCustomerSearched(true);
    });
  }, [customerSearchTerm, isOnline]);

  /**
   * Sélectionne le client du ticket — `FCT-310`, `A2`.
   *
   * @param customer Client choisi dans la liste des résultats, ou `null` pour
   *                 retirer le client associé.
   */
  const selectCustomer = useCallback(
    (customer: PosCreditCustomer | null): void => {
      setCustomer(customer);

      /*
       * Le crédit **figé** est libéré avec son client : une vente sans
       * client ne peut pas être créditée (`RG-016`).
       */
      if (customer === null) {
        setPlanCredit(null);
      }

      /*
       * La **conversion de fidélité** suit le client : les points convertis
       * sont ceux de ce client. Un changement de client annule donc la
       * conversion demandée (`FCT-702`).
       */
      setLoyaltyPointsToRedeemState(0);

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
      /*
       * Le client du ticket : le serveur relit son solde de points pour
       * vérifier la conversion (`D2`), et annonce donc le total **réduit**
       * (`D6`).
       */
      customerId: customer?.id ?? null,
      loyaltyPointsToRedeem,
    };
  }, [cartState, customer, entries, loyaltyPointsToRedeem, planCredit]);

  /**
   * Construit la requête de **vente** transmise au serveur — `A1`, `A2`.
   *
   * ## Ce que le client transmet
   *
   * Les **données** des lignes (produit, quantité, remise, note), le plan de
   * paiement, le client choisi et le ticket repris. **Aucun** montant de
   * vente : le serveur relit le catalogue et recalcule tout (`AD-17.2`).
   *
   * ## Les autorisations du PIN Manager sont jointes
   *
   * Les jetons validés par le responsable (remise au-delà de 10 %) sont
   * transmis avec la vente : le serveur les **vérifie** et les **consomme**
   * (`A1`). Sans jeton valide, la vente est refusée (`RG-009`).
   */
  const buildSaleRequest = useCallback((): SaleRequestView => {
    if (shiftId === null) {
      throw new Error("aucun shift ouvert : la vente ne peut pas être préparée.");
    }

    return {
      shiftId,
      sourceTicketId: cartState.sourceTicketId ?? null,
      customerId: customer?.id ?? null,
      lines: cartState.lines.map((line) => ({
        productId: line.productId,
        quantityMilli: line.quantityMilli,
        discountCents: lineDiscountCents(line),
        note: line.note,
        detailPriceAuthorization:
          line.detailPriceAuthorization === null ||
          line.detailPriceAuthorization.token === null
            ? null
            : {
                token: line.detailPriceAuthorization.token,
                reason: line.detailPriceAuthorization.reason,
              },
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
      managerAuthorizations: managerAuthorizations.map((authorization) => ({
        token: authorization.token,
        reason: authorization.reason,
      })),
      /*
       * Le nombre de points à convertir : le serveur **recalcule** la remise
       * (`D2`). Aucun montant n'est transmis.
       */
      loyaltyPointsToRedeem,
    };
  }, [
    cartState,
    customer,
    entries,
    loyaltyPointsToRedeem,
    managerAuthorizations,
    planCredit,
    shiftId,
  ]);

  /**
   * Enregistre une vente **hors ligne** — `D9`, `D10`, `D11`, `D12`.
   *
   * ## Aucune écriture serveur
   *
   * La vente est **écrite localement**, dans la table `pendingSales` de la
   * base locale. L'action serveur n'est **jamais** appelée : la vente sera
   * synchronisée au retour du réseau (`P5.2`).
   *
   * ## Les règles hors ligne sont **appliquées d'abord**
   *
   * - le paiement est **en espèces seul** (`D12`) : un terminal MoMo /
   *   Orange Money est un terminal réseau, et le crédit exige le contrôle du
   *   plafond de crédit (`RG-015`), qui est une lecture **serveur** ;
   * - le **stock local** doit suffire (`D11`) : le poste ne vend pas ce qui
   *   n'est plus en rayon.
   *
   * Chaque refus est **explicite** : il est affiché, jamais silentieux.
   */
  const recordOfflineSale = useCallback(async (): Promise<void> => {
    setSaleError(null);
    setSaleLoyaltyRefusal(null);
    setOfflineError(null);
    /*
     * La vente précédente est effacée : l'écran ne montre donc **jamais** le
     * reçu d'une vente déjà encaissée **et** le refus de la vente suivante.
     */
    setOfflineSale(null);

    try {
      const request = buildSaleRequest();
      const store = await getOfflineStore();

      const outcome = await recordOfflineSaleLocally({
        store,
        payload: request,
        lines: cartState.lines,
        cashierName,
        subTotalCents: cartTotals.subtotalCents,
        discountCents: cartTotals.discountCents,
        totalCents: payableTotalCents,
        tenderedCents: totals.cashCents,
        changeCents: totals.changeCents,
        now: new Date(),
      });

      if (!outcome.ok) {
        setOfflineError(outcome.refusal);
        playPosFeedback("error", readPosPreferences());

        return;
      }

      setOfflineSale(outcome.sale);
      playPosFeedback("cha-ching", readPosPreferences());

      clearCart();
      clearEntries();

      /*
       * Le stock local et le nombre de ventes en attente changent : le
       * fournisseur du catalogue recharge donc sa base locale.
       */
      await catalog?.reloadLocal();
    } catch {
      setOfflineError("unknown");
      playPosFeedback("error", readPosPreferences());
    }
  }, [
    buildSaleRequest,
    cartState.lines,
    cartTotals.discountCents,
    cartTotals.subtotalCents,
    catalog,
    cashierName,
    clearCart,
    clearEntries,
    payableTotalCents,
    totals.cashCents,
    totals.changeCents,
  ]);

  /**
   * Valide la vente — **transaction unique** (`RG-001`).
   *
   * ## Le retour sensoriel est **unique**
   *
   * La vente encaissée joue le « Cha-Ching » (`FCT-406`, `UI-06`) et une
   * impulsion haptique de 50 ms (`UI-05`) ; un refus joue le motif d'erreur.
   * Le caissier sait donc, sans regarder l'écran, si la vente est passée.
   *
   * ## Après l'écriture
   *
   * Le panier et le plan de paiement sont **vidés** : la vente suivante
   * commence sur un ticket vierge. L'écran de succès reste affiché jusqu'à ce
   * que le caissier le referme.
   *
   * ## Hors ligne, la vente est **écrite localement** (`D9`)
   *
   * L'appel au serveur n'a lieu **qu'en ligne** : hors ligne, la vente est
   * enregistrée dans la base locale et confirmée explicitement au caissier.
   *
   * ## La coupure **pendant** l'appel ne perd **pas** la vente (`E1`)
   *
   * L'état réseau est lu **au moment du clic** : une coupure peut donc
   * survenir **entre** ce clic et l'arrivée de la réponse du serveur. Dans
   * ce cas, l'appel échoue — et la vente ne doit **pas** être abandonnée :
   * elle part dans la **file locale**, par le **même chemin** que la vente
   * hors ligne (`recordOfflineSale`). Le caissier est alors informé par
   * l'écran de confirmation hors ligne (« vente enregistrée hors-ligne »).
   *
   * ## Le repli ne produit **aucune** écriture serveur (`D9`)
   *
   * Le repli appelle le service **local** : il n'appelle aucune action
   * serveur, et la vente sera poussée au retour du réseau (`P5.2`).
   *
   * ## La fenêtre « le serveur a peut-être écrit »
   *
   * Une coupure réseau ne dit pas si l'appel a **atteint** le serveur : la
   * vente a pu être écrite avant que la réponse ne se perde. Le serveur ne
   * porte aujourd'hui **aucune clé d'idempotence** sur une vente **en
   * ligne** — `Sale.offlineLocalId` est la clé de la **synchronisation**,
   * et le porter bascule le serveur en mode hors ligne (espèces seules,
   * horodatage du fait). Ce doublon éventuel ne peut donc pas être exclu
   * **côté client** : il est signalé à l'architecte (phase 11, rapport § 3).
   *
   * L'exposition n'est pas **augmentée** par le repli : avant, la vente était
   * perdue et le caissier la **refaisait** — donc **deux** ventes
   * possibles ; désormais, une seule vente est écrite, et l'écart éventuel
   * est **rapporté** au caissier par le rapport de synchronisation.
   */
  const validateSale = useCallback((): void => {
    if (isValidating || shiftId === null) {
      return;
    }

    if (!isOnline) {
      setIsValidating(true);

      void recordOfflineSale().finally(() => {
        setIsValidating(false);
      });

      return;
    }

    setIsValidating(true);
    setSaleError(null);
    setSaleLoyaltyRefusal(null);

    void validatePosSaleAction(buildSaleRequest()).then(
      (result) => {
        setIsValidating(false);

        if (!result.ok) {
          setSaleError(result.code);
          /*
           * La **cause** du refus de conversion accompagne le refus (`C3`) :
           * elle est affichée **explicitement**, et la vente n'est donc jamais
           * encaissée au prix plein après l'annulation d'une conversion
           * refusée.
           */
          setSaleLoyaltyRefusal(result.loyaltyConversionRefusal ?? null);
          playPosFeedback("error", readPosPreferences());

          return;
        }

        setSale(result.data);
        playPosFeedback("cha-ching", readPosPreferences());

        clearCart();
        clearEntries();
      },
      /*
       * Le réseau a coupé **pendant** l'appel (`E1`) : l'appel a échoué,
       * mais la vente ne doit **pas** être perdue.
       *
       * La vente part donc dans la **file locale** — le chemin hors ligne
       * (`recordOfflineSale`), qui **n'écrit rien sur le serveur** (`D9`)
       * et qui en informe le caissier par l'écran de confirmation
       * (« vente enregistrée hors-ligne »). Le panier et le plan de
       * paiement ne sont vidés que si l'écriture locale a **réussi** : un
       * refus hors ligne (mode mobile, crédit, stock local insuffisant)
       * laisse donc le ticket intact, et la vente reste à faire.
       *
       * ## Le refus est **isolé** du succès
       *
       * Le second argument de `then` ne traite que l'**échec de l'appel** :
       * une exception levée dans le traitement du succès (la vente est
       * alors **écrite** sur le serveur) ne peut donc pas mettre la vente en
       * file locale — elle ne serait pas dupliquée.
       */
      () => {
        void recordOfflineSale().finally(() => {
          setIsValidating(false);
        });
      },
    );
  }, [
    buildSaleRequest,
    clearCart,
    clearEntries,
    isOnline,
    isValidating,
    recordOfflineSale,
    shiftId,
  ]);

  /**
   * Ferme l'écran de succès — la vente suivante peut commencer.
   */
  const dismissSale = useCallback((): void => {
    setSale(null);
    setSaleError(null);
    setSaleLoyaltyRefusal(null);
  }, []);

  /**
   * Ferme la confirmation **hors ligne** — `D9`.
   */
  const dismissOfflineSale = useCallback((): void => {
    setOfflineSale(null);
  }, []);

  /**
   * Efface le refus **hors ligne** — `D11`, `D12`.
   */
  const dismissOfflineError = useCallback((): void => {
    setOfflineError(null);
  }, []);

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
      customerSearchTerm,
      customerResults,
      customerSearchPending,
      customerSearched,
      customer,
      creditDueDate,
      planCredit,
      loyaltyPointValue,
      loyaltyConversionAllowed,
      loyaltyPointsToRedeem,
      loyaltyDiscountCents,
      maxLoyaltyPoints,
      payableTotalCents,
      setLoyaltySettings,
      setLoyaltyPointsToRedeem,
      setDraftMethod,
      setDraftAmountDigits: (value: string) => {
        setDraftAmountDigits(value);
        setError(null);
      },
      setDraftReference: (value: string) => {
        setDraftReference(value);
        setError(null);
      },
      setCustomerSearchTerm: (value: string) => {
        setCustomerSearchTerm(value);
        setCustomerSearched(false);
        setError(null);
      },
      searchCustomers,
      selectCustomer,
      setCreditDueDate,
      commitDraft,
      removeEntry,
      clearEntries,
      dismissError: () => {
        setError(null);
      },
      buildRequest,
      buildSaleRequest,
      isValidating,
      isOnline,
      saleError,
      saleLoyaltyRefusal,
      sale,
      offlineSale,
      offlineError,
      validateSale,
      dismissSale,
      dismissOfflineSale,
      dismissOfflineError,
    }),
    [
      buildRequest,
      buildSaleRequest,
      clearEntries,
      commitDraft,
      committedTotals,
      customer,
      creditDueDate,
      customerResults,
      customerSearchPending,
      customerSearched,
      customerSearchTerm,
      dismissSale,
      dismissOfflineError,
      dismissOfflineSale,
      draftAmountDigits,
      draftMethod,
      draftReference,
      entries,
      error,
      floatIncrements,
      isOnline,
      isValidating,
      loyaltyConversionAllowed,
      loyaltyDiscountCents,
      loyaltyPointValue,
      loyaltyPointsToRedeem,
      maxLoyaltyPoints,
      offlineError,
      offlineSale,
      payableTotalCents,
      planCredit,
      planError,
      removeEntry,
      sale,
      saleError,
      saleLoyaltyRefusal,
      searchCustomers,
      selectCustomer,
      setCreditDueDate,
      setDraftMethod,
      setLoyaltyPointsToRedeem,
      setLoyaltySettings,
      shiftOpen,
      totals,
      validateSale,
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
