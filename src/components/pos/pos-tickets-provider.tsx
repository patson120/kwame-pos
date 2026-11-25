"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";

import {
  compareAppliedPrices,
  computeCartTicketDiscountCents,
  isDetailPriceAuthorizationApplicable,
  lineDiscountCents,
} from "@/lib/pos-cart";
import type {
  MergePreview,
  SuspendedTicketSummary,
  TicketErrorCode,
  TicketLineInput,
  TicketSuspendOutcome,
  TicketSuspendPreviewOutcome,
} from "@/lib/pos-ticket";
import { readPosCustomerAction } from "@/server/sales/customer-actions";
import {
  cancelPosTicketItemAction,
  deletePosTicketAction,
  listPosTicketsAction,
  mergePosTicketsAction,
  previewPosTicketMergeAction,
  previewPosTicketSuspendAction,
  resumePosTicketAction,
  suspendPosTicketAction,
} from "@/server/sales/ticket-actions";

import { usePinManager } from "./pin-manager-provider";
import { usePosCart } from "./pos-cart-provider";
import { usePosPayment } from "./pos-payment-provider";

/**
 * Fournisseur des **tickets suspendus** — `FCT-307`, `RG-013`, `AD-18`.
 *
 * ## Ce que le fournisseur porte
 *
 * - la **liste** des tickets suspendus du shift courant (et ceux des shifts
 *   clôturés, visibles pour la traçabilité mais non reprenables) ;
 * - les **opérations** : suspendre, reprendre, fusionner, supprimer ;
 * - le **dernier refus** rencontré, traduit par l'interface.
 *
 * ## Le panier reste la source de vérité du contenu
 *
 * La suspension lit le **panier client** (`P3.2`) et lui transmet ses lignes ;
 * la reprise reconstruit le panier à partir de la base. Le fournisseur ne
 * fait que **piloter** ces deux opérations : il ne contient aucun état de
 * vente.
 *
 * ## Aucune donnée sensible ne transite
 *
 * Les seules données renvoyées par le serveur sont des **données
 * affichables** : identifiant du ticket, numéro, nom, date, total, nombre de
 * lignes. Aucun montant de caisse, aucun écart, aucune donnée de paiement.
 */

/** Valeur exposée par le contexte des tickets. */
export interface PosTicketsContextValue {
  /** Tickets suspendus, du plus récent au plus ancien. */
  readonly tickets: readonly SuspendedTicketSummary[];
  /** Nombre de tickets suspendus — le « (N) » du bouton « Tickets (N) ». */
  readonly count: number;
  /** `true` pendant un chargement ou une opération. */
  readonly isBusy: boolean;
  /** Dernier code d'erreur applicatif (`null` si aucun). */
  readonly error: TicketErrorCode | null;
  /** Efface le dernier refus. */
  readonly dismissError: () => void;
  /** Recharge la liste des tickets suspendus. */
  readonly refresh: () => Promise<void>;
  /**
   * Suspendre le panier courant.
   *
   * @param ticketName Nom du ticket — **obligatoire** (`FCT-307`).
   * @returns Le résultat de l'opération, avec les écarts de tarif constatés.
   */
  readonly suspend: (ticketName: string) => Promise<TicketSuspendOutcome>;
  /**
   * **Prévisualiser** la suspension du panier courant — correction `D1`.
   *
   * L'aperçu est **calculé par le serveur**, avec **exactement** les mêmes
   * règles que la suspension réelle : le prix annoncé avant confirmation est
   * donc **exactement** le prix enregistré.
   *
   * L'opération est **en lecture seule** : elle n'écrit rien et ne trace
   * rien, et elle ne **bloque jamais** la vente.
   *
   * @returns L'aperçu et les écarts avec les prix affichés, ou `null` si la
   *   prévisualisation n'a pas pu aboutir.
   */
  readonly previewSuspend: () => Promise<TicketSuspendPreviewOutcome | null>;
  /**
   * Reprendre un ticket suspendu — le panier est restauré à l'identique.
   *
   * @param saleId Identifiant du ticket.
   * @returns `true` si la reprise a abouti.
   */
  readonly resume: (saleId: string) => Promise<boolean>;
  /**
   * Prévisualiser une **fusion** de tickets suspendus.
   *
   * L'aperçu est **calculé par le serveur** : il n'y a donc aucune divergence
   * entre ce que le caissier valide et ce qui est écrit.
   *
   * @param firstSaleId Ticket conservé.
   * @param secondSaleId Ticket fusionné puis supprimé.
   * @returns L'aperçu, ou `null` si la fusion est impossible.
   */
  readonly previewMerge: (
    firstSaleId: string,
    secondSaleId: string,
  ) => Promise<MergePreview | null>;
  /**
   * Fusionner deux tickets suspendus.
   *
   * @param firstSaleId Ticket conservé.
   * @param secondSaleId Ticket fusionné puis supprimé.
   * @returns `true` si la fusion a abouti.
   */
  readonly merge: (firstSaleId: string, secondSaleId: string) => Promise<boolean>;
  /**
   * Supprimer un ticket suspendu.
   *
   * @param saleId Identifiant du ticket.
   * @returns `true` si la suppression a abouti.
   */
  readonly remove: (saleId: string) => Promise<boolean>;
  /**
   * Annuler un **article** d'un ticket suspendu — `RG-010`, `SEC-02`.
   *
   * Le **PIN Manager** est demandé : le responsable valide l'annulation et
   * saisit le **motif**, qui est écrit dans le journal d'audit.
   *
   * @param saleId Identifiant du ticket suspendu.
   * @param productId Produit de la ligne annulée.
   * @param context Nom du produit, affiché au responsable.
   * @returns `true` si l'annulation a abouti.
   */
  readonly cancelItem: (
    saleId: string,
    productId: string,
    context: string,
  ) => Promise<boolean>;
}

/** Propriétés du {@link PosTicketsProvider}. */
export interface PosTicketsProviderProps {
  /** Enfants (panneau du panier, panneau des tickets). */
  readonly children: ReactNode;
  /**
   * Identifiant du shift courant (`null` si aucune caisse n'est ouverte).
   *
   * La suspension **exige** un shift ouvert (`RG-020`) : sans lui, le bouton
   * « Suspendre » est désactivé et l'interface l'explique.
   */
  readonly shiftId: string | null;
}

const PosTicketsContext = createContext<PosTicketsContextValue | null>(null);

/**
 * Fournisseur des tickets suspendus.
 *
 * @param props Propriétés du fournisseur.
 * @returns L'arbre des enfants, doté du contexte des tickets.
 */
export function PosTicketsProvider({
  children,
  shiftId,
}: PosTicketsProviderProps) {
  const { state, clearCart, restoreTicket, managerAuthorizations } =
    usePosCart();
  /*
   * Le **client de la vente** est celui de la modale d'encaissement : le
   * ticket suspendu le **conserve** (`RG-013`), et le caissier le retrouve à
   * la reprise — il n'a donc pas à le resélectionner.
   */
  const payment = usePosPayment();
  const { requestAuthorization } = usePinManager();
  const [tickets, setTickets] = useState<readonly SuspendedTicketSummary[]>([]);
  const [error, setError] = useState<TicketErrorCode | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  /**
   * Recharge la liste des tickets suspendus.
   */
  const refresh = useCallback(async (): Promise<void> => {
    const result = await listPosTicketsAction(shiftId);

    if (result.ok && result.data !== null) {
      setTickets(result.data);
      setError(null);

      return;
    }

    setError(result.code);
  }, [shiftId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /**
   * Construit les lignes de panier transmises au serveur.
   *
   * Le client ne transmet que des **données** : le serveur relit le
   * catalogue et applique la règle `RG-008` (`AD-17.2`).
   *
   * ## L'autorisation de retour au prix de détail est **transmise**
   *
   * Elle n'est transmise que lorsqu'elle **vaut encore** : un changement de
   * quantité l'annule (`RG-008`), et la ligne est alors re-tarifiée
   * normalement par le serveur — au prix de gros automatique.
   *
   * @returns Les lignes du panier courant.
   */
  const buildTicketLines = useCallback(
    (): readonly TicketLineInput[] =>
      state.lines.map((line) => {
        const authorization = line.detailPriceAuthorization;

        const detailPriceAuthorization =
          authorization !== null &&
          authorization.token !== null &&
          isDetailPriceAuthorizationApplicable(line)
            ? { token: authorization.token, reason: authorization.reason }
            : null;

        return {
          productId: line.productId,
          quantityMilli: line.quantityMilli,
          discountCents: lineDiscountCents(line),
          note: line.note,
          detailPriceAuthorization,
        };
      }),
    [state.lines],
  );

  /**
   * Remise **globale** du ticket, en centimes entiers — `FCT-308`.
   *
   * Le montant **effectif** est calculé par le domaine : il est borné au
   * total et il s'applique après les remises de ligne. Le serveur le
   * recalcule de son côté : la valeur transmise n'est qu'une demande.
   */
  const buildTicketDiscount = useCallback(
    (): number => computeCartTicketDiscountCents(state),
    [state],
  );

  /**
   * **Prévisualiser** la suspension du panier courant — correction `D1`.
   *
   * ## L'aperçu ne **bloque** rien
   *
   * La prévisualisation est **en lecture seule** : elle n'écrit rien, ne
   * trace rien et ne consomme aucun numéro de ticket. En cas d'échec, elle
   * renvoie `null` : la suspension reste **possible**, seule la comparaison
   * des prix est absente.
   *
   * ## Le drapeau « en cours » n'est **pas** levé
   *
   * La prévisualisation ne lève pas le drapeau d'opération en cours : le
   * bouton « Suspendre » reste donc actionnable pendant le chargement de
   * l'aperçu (`AD-08`).
   *
   * @returns L'aperçu et les écarts de tarif, ou `null`.
   */
  const previewSuspend = useCallback(async (): Promise<
    TicketSuspendPreviewOutcome | null
  > => {
    const result = await previewPosTicketSuspendAction({
      customerId: payment.customer?.id ?? state.customerId ?? null,
      lines: buildTicketLines(),
      ticketDiscountCents: buildTicketDiscount(),
      managerAuthorizations,
      /*
       * Le ticket repris est transmis à l'aperçu **comme** à la suspension :
       * les dérogations figées sont donc les mêmes des deux côtés, et l'aperçu
       * ne peut pas diverger de l'écriture (correction `D1`).
       */
      sourceSaleId: state.sourceTicketId ?? null,
      shiftId,
    });

    if (!result.ok || result.data === null) {
      /*
       * Un échec de la prévisualisation **n'est pas** un refus de la vente :
       * il est simplement **constaté**, et l'avertissement est absent.
       */
      return null;
    }

    return {
      preview: result.data,
      priceChanges: compareAppliedPrices(state.lines, result.data.lines),
    };
  }, [
    buildTicketDiscount,
    buildTicketLines,
    managerAuthorizations,
    payment.customer?.id,
    shiftId,
    state.customerId,
    state.lines,
    state.sourceTicketId,
  ]);

  /**
   * Suspendre le panier courant — `FCT-307`.
   *
   * ## Les écarts de tarif sont **constatés**
   *
   * Le serveur renvoie les lignes **réellement appliquées** : elles sont
   * comparées aux montants **affichés** dans le panier. Un écart — le
   * tarif du catalogue a changé entre l'ajout de la ligne et la suspension —
   * est **signalé explicitement** à l'interface : il ne passe jamais
   * inaperçu.
   *
   * @param ticketName Nom du ticket.
   * @returns Le résultat de l'opération, avec les écarts de tarif constatés.
   */
  const suspend = useCallback(
    async (ticketName: string): Promise<TicketSuspendOutcome> => {
      if (shiftId === null) {
        const failure: TicketSuspendOutcome = {
          ok: false,
          code: "shift-required",
          data: null,
          priceChanges: [],
        };

        setError(failure.code);

        return failure;
      }

      setIsBusy(true);

      const result = await suspendPosTicketAction({
        shiftId,
        ticketName,
        customerId: payment.customer?.id ?? state.customerId ?? null,
        sourceSaleId: state.sourceTicketId ?? null,
        lines: buildTicketLines(),
        ticketDiscountCents: buildTicketDiscount(),
        managerAuthorizations,
      });

      setIsBusy(false);

      if (!result.ok || result.data === null) {
        setError(result.code);

        return {
          ok: false,
          code: result.code,
          data: null,
          priceChanges: [],
        };
      }

      /*
       * Les lignes appliquées sont comparées aux lignes **affichées** : les
       * écarts sont signalés avant que le panier ne soit vidé.
       */
      const priceChanges = compareAppliedPrices(state.lines, result.data.lines);

      // Le panier est vidé : la suspension le prend en charge (`AD-18.3`).
      clearCart();
      await refresh();

      return {
        ok: true,
        code: null,
        data: result.data,
        priceChanges,
      };
    },
    [
      buildTicketDiscount,
      buildTicketLines,
      clearCart,
      managerAuthorizations,
      payment.customer?.id,
      refresh,
      shiftId,
      state.customerId,
      state.lines,
      state.sourceTicketId,
    ],
  );

  /**
   * Reprendre un ticket suspendu — `RG-013`, `AD-21`.
   *
   * @param saleId Identifiant du ticket.
   * @returns `true` si la reprise a abouti.
   */
  const resume = useCallback(
    async (saleId: string): Promise<boolean> => {
      setIsBusy(true);

      const result = await resumePosTicketAction(saleId);

      setIsBusy(false);

      if (!result.ok || result.data === null) {
        setError(result.code);

        return false;
      }

      restoreTicket(result.data);
      setError(null);

      /*
       * Le **client** du ticket suspendu est **conservé** (`RG-013`) : il est
       * relu **côté serveur** (`A8`) et rendu dans la modale d'encaissement.
       * Le caissier retrouve donc ses points de fidélité et peut **réappliquer**
       * la conversion de points si son solde le permet (`D10`).
       */
      if (result.data.customerId !== null) {
        const customer = await readPosCustomerAction(result.data.customerId);

        if (customer.ok && customer.customer !== null) {
          payment.selectCustomer(customer.customer);
        }
      }

      /*
       * **Contrôle de cohérence** (CDC v2.10) : l'indicateur « prix de gros »
       * figé est conservé tel quel, mais un écart avec le tarif courant du
       * catalogue est **signalé** (il s'agit d'un changement de tarif entre la
       * suspension et la reprise). Le panier n'est **jamais** réécrit.
       */
      if (result.data.incoherentLines > 0) {
        console.warn(
          `tickets suspendus — ${String(result.data.incoherentLines)} ligne(s) dont l'indicateur « prix de gros » figé contredit le tarif courant du catalogue (ticket ${result.data.invoiceNo})`,
        );
      }

      return true;
    },
    [payment.selectCustomer, restoreTicket],
  );

  /**
   * Prévisualiser une **fusion** de tickets suspendus — transparence.
   *
   * L'aperçu est **calculé par le serveur**, avec les mêmes règles que la
   * fusion réelle : il n'y a donc aucune divergence possible entre ce que le
   * caissier valide et ce qui est écrit.
   *
   * @param firstSaleId Ticket conservé.
   * @param secondSaleId Ticket fusionné puis supprimé.
   * @returns L'aperçu, ou `null` si la fusion est impossible.
   */
  const previewMerge = useCallback(
    async (
      firstSaleId: string,
      secondSaleId: string,
    ): Promise<MergePreview | null> => {
      setIsBusy(true);

      const result = await previewPosTicketMergeAction(firstSaleId, secondSaleId);

      setIsBusy(false);

      if (!result.ok || result.data === null) {
        setError(result.code);

        return null;
      }

      setError(null);

      return result.data;
    },
    [],
  );

  /**
   * Fusionner deux tickets suspendus — `AD-18.5`.
   *
   * @param firstSaleId Ticket conservé.
   * @param secondSaleId Ticket fusionné puis supprimé.
   * @returns `true` si la fusion a abouti.
   */
  const merge = useCallback(
    async (firstSaleId: string, secondSaleId: string): Promise<boolean> => {
      setIsBusy(true);

      const result = await mergePosTicketsAction(firstSaleId, secondSaleId);

      setIsBusy(false);

      if (!result.ok) {
        setError(result.code);

        return false;
      }

      setError(null);
      await refresh();

      return true;
    },
    [refresh],
  );

  /**
   * Supprimer un ticket suspendu — `AD-18.6`.
   *
   * @param saleId Identifiant du ticket.
   * @returns `true` si la suppression a abouti.
   */
  const remove = useCallback(
    async (saleId: string): Promise<boolean> => {
      setIsBusy(true);

      const result = await deletePosTicketAction(saleId);

      setIsBusy(false);

      if (!result.ok) {
        setError(result.code);

        return false;
      }

      setError(null);
      await refresh();

      return true;
    },
    [refresh],
  );

  /**
   * Annuler un **article** d'un ticket suspendu — `RG-010`, `SEC-02`.
   *
   * ## Le PIN Manager est **demandé**
   *
   * L'annulation d'un article **déjà saisi** est une action sensible : le
   * responsable valide le geste et saisit le **motif**, qui est écrit dans
   * le journal d'audit avec l'annulation (`NFR-06`).
   *
   * @param saleId Identifiant du ticket suspendu.
   * @param productId Produit de la ligne annulée.
   * @param context Nom du produit, affiché au responsable.
   * @returns `true` si l'annulation a abouti.
   */
  const cancelItem = useCallback(
    async (
      saleId: string,
      productId: string,
      context: string,
    ): Promise<boolean> => {
      const grant = await requestAuthorization("CANCEL_ITEM", context);

      if (grant === null) {
        return false;
      }

      setIsBusy(true);

      const result = await cancelPosTicketItemAction({
        saleId,
        productId,
        reason: grant.reason,
        token: grant.token,
      });

      setIsBusy(false);

      if (!result.ok) {
        setError(result.code);

        return false;
      }

      setError(null);
      await refresh();

      return true;
    },
    [refresh, requestAuthorization],
  );

  const value = useMemo(
    (): PosTicketsContextValue => ({
      tickets,
      count: tickets.length,
      isBusy,
      error,
      dismissError: () => {
        setError(null);
      },
      refresh,
      suspend,
      previewSuspend,
      resume,
      previewMerge,
      merge,
      remove,
      cancelItem,
    }),
    [
      cancelItem,
      error,
      isBusy,
      merge,
      previewMerge,
      previewSuspend,
      refresh,
      remove,
      resume,
      shiftId,
      suspend,
      tickets,
    ],
  );

  return (
    <PosTicketsContext.Provider value={value}>{children}</PosTicketsContext.Provider>
  );
}

/**
 * Accède au contexte des tickets suspendus.
 *
 * @returns Le contexte des tickets.
 */
export function usePosTickets(): PosTicketsContextValue {
  const context = useContext(PosTicketsContext);

  if (context === null) {
    throw new Error(
      "usePosTickets doit être utilisé à l'intérieur d'un PosTicketsProvider.",
    );
  }

  return context;
}
