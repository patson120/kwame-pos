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

import { compareAppliedPrices, lineDiscountCents } from "@/lib/pos-cart";
import type {
  MergePreview,
  SuspendedTicketSummary,
  TicketErrorCode,
  TicketLineInput,
  TicketSuspendOutcome,
  TicketSuspendPreviewOutcome,
} from "@/lib/pos-ticket";
import {
  deletePosTicketAction,
  listPosTicketsAction,
  mergePosTicketsAction,
  previewPosTicketMergeAction,
  previewPosTicketSuspendAction,
  resumePosTicketAction,
  suspendPosTicketAction,
} from "@/server/sales/ticket-actions";

import { usePosCart } from "./pos-cart-provider";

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
  const { state, clearCart, restoreTicket } = usePosCart();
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
   * @returns Les lignes du panier courant.
   */
  const buildTicketLines = useCallback(
    (): readonly TicketLineInput[] =>
      state.lines.map((line) => ({
        productId: line.productId,
        quantityMilli: line.quantityMilli,
        discountCents: lineDiscountCents(line),
        note: line.note,
      })),
    [state.lines],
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
      customerId: state.customerId ?? null,
      lines: buildTicketLines(),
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
  }, [buildTicketLines, state.customerId, state.lines]);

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
        customerId: state.customerId ?? null,
        sourceSaleId: state.sourceTicketId ?? null,
        lines: buildTicketLines(),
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
      buildTicketLines,
      clearCart,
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
    [restoreTicket],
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
    }),
    [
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
