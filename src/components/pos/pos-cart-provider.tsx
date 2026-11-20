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

import {
  applyLineDiscount,
  applyQuickPercentDiscount,
  applyTicketDiscount as applyTicketDiscountToCart,
  addProductToCart,
  buildCartFromSuspendedTicket,
  cartAfterSuspension,
  computeCartTotals,
  EMPTY_CART,
  parseCents,
  parseQuantityMilli,
  removeLineFromCart,
  removeTicketDiscount,
  requestDetailUnitPrice,
  setLineNote,
  setLineQuantity,
  setLineStockLevel,
  type CartDiscountInput,
  type CartError,
  type CartMutationResult,
  type CartProductInput,
  type CartState,
  type CartTotals,
  type PinManagerAuthorization,
} from "@/lib/pos-cart";
import {
  readCart,
  readCartGesturesEnabled,
  writeCart,
  writeCartGesturesEnabled,
} from "@/lib/pos-cart-storage";
import type { PosSelection } from "@/lib/pos-selection";
import type { ResumedTicket, TicketManagerAuthorization } from "@/lib/pos-ticket";
import { toWholesaleMinQtyMilli } from "@/lib/pos-wholesale";
import type { StockLevel } from "@/lib/stock-level";
import { authorizePosLineDetailPriceAction } from "@/server/sales/detail-price-actions";

import { usePinManager } from "./pin-manager-provider";
import { usePosSelection } from "./pos-selection-provider";

/**
 * Fournisseur du **panier** du terminal POS — `FCT-301`, `FCT-304`,
 * `FCT-305`, `FCT-306`, `RG-014`, `AD-01`, `AD-03`, `AD-04`, `AD-05`.
 *
 * ## Le panier est un **état client** (`AD-01`)
 *
 * Aucune écriture en base n'est possible depuis ce module : ni `Sale`, ni
 * `SaleItem`, ni `StockMovement`, ni `AuditLog`. Le panier survit à un
 * rechargement grâce au `sessionStorage` (voir `src/lib/pos-cart-storage.ts`).
 *
 * ## Le contrat de sélection de `P3.1` est la seule entrée
 *
 * La grille émet un événement de sélection (`src/lib/pos-selection.ts`) ; le
 * panier s'y abonne et décide : **ajout** d'une nouvelle ligne, ou
 * **incrémentation** si le produit est déjà présent (`FCT-304`).
 *
 * ## Les refus sont **explicites**
 *
 * Une remise de ligne **supérieure à 10 %** est refusée (`RG-009`, `AD-04`) :
 * l'erreur est exposée par le contexte (`error`) et affichée à l'écran. Aucun
 * refus n'est silencieux.
 */

/** Valeur exposée par le contexte du panier. */
export interface PosCartContextValue {
  /** Panier courant. */
  readonly state: CartState;
  /** Totaux du panier (sous-total, remises, total, nombre de lignes). */
  readonly totals: CartTotals;
  /** Dernière erreur du panier (`null` si aucune). */
  readonly error: CartError | null;
  /** `true` si les gestes swipe sont activés (`FCT-306`). */
  readonly gesturesEnabled: boolean;
  /** Efface l'erreur courante. */
  readonly dismissError: () => void;
  /** Ajoute (ou incrémente) un produit dans le panier. */
  readonly addProduct: (product: CartProductInput) => void;
  /** Modifie la quantité d'une ligne (milli-unités). */
  readonly setQuantity: (productId: string, quantityMilli: number) => void;
  /**
   * Valide une quantité **saisie** — `FCT-305`, `RG-014`.
   *
   * Une saisie illisible est **refusée** explicitement (`invalid-quantity`) :
   * le refus est affiché, jamais silencieux.
   */
  readonly setQuantityText: (productId: string, raw: string) => void;
  /** Applique une remise de ligne (FCFA ou %). */
  readonly applyDiscount: (
    productId: string,
    input: CartDiscountInput,
  ) => Promise<void>;
  /**
   * Applique une remise **globale** au ticket — `FCT-308`, `RG-009`.
   *
   * Sans validation du PIN Manager, la remise est **limitée à 10 %** du
   * total : au-delà, le PIN Manager est demandé et la remise est appliquée
   * dès que le responsable l'a validée.
   */
  readonly applyTicketDiscount: (input: CartDiscountInput) => Promise<void>;
  /** Retire la remise **globale** du ticket. */
  readonly clearTicketDiscount: () => void;
  /**
   * Autorisations du **PIN Manager** à présenter au serveur — `A1`.
   *
   * Elles ne sont **jamais** persistées : elles vivent le temps du panier et
   * sont consommées (usage unique) au moment de l'écriture.
   */
  readonly managerAuthorizations: readonly TicketManagerAuthorization[];
  /** Applique une remise rapide en pourcentage (swipe droit). */
  readonly applyQuickDiscount: (productId: string, basisPoints: number) => void;
  /** Renseigne la note libre d'une ligne. */
  readonly setNote: (productId: string, note: string) => void;
  /** Retire une ligne du panier. */
  readonly removeLine: (productId: string) => void;
  /**
   * Demande le **retour au prix de détail** d'une ligne — `RG-008`.
   *
   * Le parcours est encadré : le **PIN Manager** est demandé (portée
   * `DETAIL_PRICE`, **liée à la ligne**), puis le serveur **vérifie** le
   * jeton et renvoie le prix de détail courant. La ligne n'est dérogée
   * qu'après ces deux étapes : sans validation du responsable, la demande
   * est **refusée** et l'erreur est affichée.
   */
  readonly requestDetailPrice: (productId: string) => Promise<void>;
  /** Vide le panier (après suspension d'un ticket). */
  readonly clearCart: () => void;
  /**
   * Restaure un **ticket suspendu** dans le panier — `RG-013`, `AD-21`.
   *
   * @param ticket Ticket suspendu, lu en base.
   */
  readonly restoreTicket: (ticket: ResumedTicket) => void;
  /** Active ou désactive les gestes swipe. */
  readonly setGesturesEnabled: (enabled: boolean) => void;
  /** Renseigne l'état de stock d'un produit (`RG-003`). */
  readonly registerStockLevel: (productId: string, stockLevel: StockLevel) => void;
}

/** Propriétés du {@link PosCartProvider}. */
export interface PosCartProviderProps {
  /** Enfants (grille, panneau de panier, bottom sheet). */
  readonly children: ReactNode;
  /**
   * État de stock connu du serveur, par produit — `RG-003`.
   *
   * Le serveur ne connaît que la **page** affichée : le stock des autres
   * produits est renseigné au fil de l'eau (produit scanné, produit ajouté
   * depuis une autre page).
   */
  readonly initialStockLevels?: Readonly<Record<string, StockLevel>>;
}

const PosCartContext = createContext<PosCartContextValue | null>(null);

/**
 * Fournisseur du panier.
 *
 * @param props Propriétés du fournisseur.
 * @returns L'arbre des enfants, doté du contexte du panier.
 */
export function PosCartProvider({
  children,
  initialStockLevels,
}: PosCartProviderProps) {
  const { register } = usePosSelection();
  const { requestAuthorization } = usePinManager();
  const [state, setState] = useState<CartState>(EMPTY_CART);
  const [error, setError] = useState<CartError | null>(null);
  const [gesturesEnabled, setGesturesEnabled] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [managerAuthorizations, setManagerAuthorizations] = useState<
    readonly TicketManagerAuthorization[]
  >([]);
  const stockLevelsRef = useRef<Map<string, StockLevel>>(
    new Map(Object.entries(initialStockLevels ?? {})),
  );

  // Restauration du panier après rechargement de la page (`AD-01`).
  useEffect(() => {
    setState(readCart());
    setGesturesEnabled(readCartGesturesEnabled());
    setHydrated(true);
  }, []);

  // Persistance : le panier est écrit **à chaque** changement d'état.
  useEffect(() => {
    if (!hydrated) {
      return;
    }

    writeCart(state);
  }, [hydrated, state]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    writeCartGesturesEnabled(gesturesEnabled);
  }, [gesturesEnabled, hydrated]);

  /**
   * Applique le résultat d'une mutation : succès → nouvel état, échec →
   * erreur explicite.
   *
   * @param result Résultat de la mutation.
   * @param productId Ligne concernée.
   */
  const applyResult = useCallback(
    (result: CartMutationResult, productId: string): void => {
      if (result.ok) {
        setState(result.state);
        setError(null);

        return;
      }

      setError({ code: result.error, productId });
    },
    [],
  );

  /**
   * Ajoute un produit au panier — `FCT-304`.
   *
   * @param product Produit ajouté.
   */
  const addProduct = useCallback((product: CartProductInput): void => {
    setState((current) => addProductToCart(current, product));
    setError(null);
  }, []);

  /**
   * Traite une sélection émise par la grille — `FCT-304`, `RG-008`.
   *
   * Le prix de détail et les **données de gros** sont transmis au panier :
   * c'est lui qui applique la règle `RG-008` et qui porte le badge « Prix
   * gros appliqué » (`AD-17.2`).
   *
   * @param selection Sélection émise par la grille.
   */
  const handleSelection = useCallback((selection: PosSelection): void => {
    const unitPriceCents = parseCents(selection.sellPrice);

    if (unitPriceCents === null) {
      setError({ code: "invalid-price", productId: selection.productId });

      return;
    }

    const wholesaleUnitPriceCents =
      selection.wholesalePrice === null
        ? null
        : parseCents(selection.wholesalePrice);

    const stockLevel = stockLevelsRef.current.get(selection.productId) ?? null;

    setState((current) =>
      addProductToCart(current, {
        productId: selection.productId,
        name: selection.name,
        unit: selection.unit,
        barcode: selection.barcode,
        unitPriceCents,
        wholesaleUnitPriceCents,
        wholesaleMinQtyMilli: toWholesaleMinQtyMilli(selection.wholesaleMinQty),
        stockLevel,
      }),
    );
    setError(null);
  }, []);

  // Abonnement au contrat de sélection de la grille (`P3.1`).
  useEffect(() => register(handleSelection), [handleSelection, register]);

  /**
   * Modifie la quantité d'une ligne — `FCT-305`, `RG-014`.
   *
   * @param productId Ligne concernée.
   * @param quantityMilli Nouvelle quantité, en milli-unités.
   */
  const setQuantity = useCallback(
    (productId: string, quantityMilli: number): void => {
      applyResult(setLineQuantity(state, productId, quantityMilli), productId);
    },
    [applyResult, state],
  );

  /**
   * Valide une quantité saisie — `FCT-305`, `RG-014`.
   *
   * @param productId Ligne concernée.
   * @param raw Quantité saisie (texte).
   */
  const changeQuantityText = useCallback(
    (productId: string, raw: string): void => {
      const quantityMilli = parseQuantityMilli(raw);

      if (quantityMilli === null) {
        setError({ code: "invalid-quantity", productId });

        return;
      }

      applyResult(setLineQuantity(state, productId, quantityMilli), productId);
    },
    [applyResult, state],
  );

  /**
   * Demande une autorisation au **PIN Manager** et la mémorise.
   *
   * L'autorisation obtenue est un **jeton signé** : elle est conservée le
   * temps du panier et présentée au serveur au moment de l'écriture. Elle
   * n'est **jamais** persistée : un rechargement de page fait perdre les
   * validations, et le caissier doit alors revalider (le système échoue
   * **du côté sûr**).
   *
   * @param scope Périmètre demandé.
   * @param context Contexte du geste, affiché au responsable.
   * @returns L'autorisation obtenue, ou `null` si la validation a échoué.
   */
  const askManager = useCallback(
    async (
      scope: "DISCOUNT" | "CANCEL_ITEM",
      context: string,
    ): Promise<PinManagerAuthorization | null> => {
      const grant = await requestAuthorization(scope, context);

      if (grant === null) {
        return null;
      }

      setManagerAuthorizations((current) => [
        ...current,
        { token: grant.token, reason: grant.reason },
      ]);

      return {
        managerId: grant.managerName,
        reason: grant.reason,
      };
    },
    [requestAuthorization],
  );

  /**
   * Applique une remise de ligne — `FCT-305`, `RG-009`, `AD-04`.
   *
   * ## Le PIN Manager est demandé **automatiquement**
   *
   * Une remise **supérieure à 10 %** est d'abord refusée par le domaine
   * (`discount-requires-pin`) : le panier demande alors la validation du
   * responsable et **réapplique** la remise avec son autorisation. Le
   * caissier n'a donc jamais à « retenter » sa saisie.
   *
   * @param productId Produit de la ligne.
   * @param input Remise demandée.
   */
  const changeDiscount = useCallback(
    async (productId: string, input: CartDiscountInput): Promise<void> => {
      const probe = applyLineDiscount(state, productId, input, null);

      if (probe.ok) {
        applyResult(probe, productId);

        return;
      }

      if (probe.error !== "discount-requires-pin") {
        applyResult(probe, productId);

        return;
      }

      const line = state.lines.find((entry) => entry.productId === productId);
      const authorization = await askManager(
        "DISCOUNT",
        line?.name ?? productId,
      );

      if (authorization === null) {
        setError({ code: "discount-requires-pin", productId });

        return;
      }

      applyResult(
        applyLineDiscount(state, productId, input, authorization),
        productId,
      );
    },
    [applyResult, askManager, state],
  );

  /**
   * Applique une remise **globale** au ticket — `FCT-308`, `RG-009`.
   *
   * ## Sans PIN, la remise est **limitée à 10 %**
   *
   * Au-delà, le PIN Manager est demandé et la remise est appliquée dès que
   * le responsable l'a validée. La remise est de toute façon **bornée** au
   * total : le total du panier ne peut jamais devenir négatif.
   *
   * @param input Remise demandée (FCFA ou pourcentage).
   */
  const changeTicketDiscount = useCallback(
    async (input: CartDiscountInput): Promise<void> => {
      const probe = applyTicketDiscountToCart(state, input, null);

      if (probe.ok) {
        setState(probe.state);
        setError(null);

        return;
      }

      if (probe.error !== "discount-requires-pin") {
        setError({ code: probe.error, productId: null });

        return;
      }

      const authorization = await askManager("DISCOUNT", "ticket");

      if (authorization === null) {
        setError({ code: "discount-requires-pin", productId: null });

        return;
      }

      const result = applyTicketDiscountToCart(state, input, authorization);

      if (result.ok) {
        setState(result.state);
        setError(null);

        return;
      }

      setError({ code: result.error, productId: null });
    },
    [askManager, state],
  );

  /**
   * Retire la remise **globale** du ticket — `FCT-308`.
   */
  const clearGlobalDiscount = useCallback((): void => {
    setState((current) => removeTicketDiscount(current));
    setError(null);
  }, []);

  /**
   * Applique une remise rapide — `FCT-306` (swipe droit).
   *
   * @param productId Ligne concernée.
   * @param basisPoints Remise en points de base.
   */
  const applyQuickDiscount = useCallback(
    (productId: string, basisPoints: number): void => {
      applyResult(
        applyQuickPercentDiscount(state, productId, basisPoints),
        productId,
      );
    },
    [applyResult, state],
  );

  /**
   * Renseigne la note libre d'une ligne — `FCT-305`.
   *
   * @param productId Ligne concernée.
   * @param note Note saisie.
   */
  const setNote = useCallback(
    (productId: string, note: string): void => {
      setState((current) => setLineNote(current, productId, note));
    },
    [],
  );

  /**
   * Retire une ligne du panier — `FCT-306` (swipe gauche).
   *
   * @param productId Ligne concernée.
   */
  const removeLine = useCallback(
    (productId: string): void => {
      setState((current) => removeLineFromCart(current, productId));
      setError(null);
    },
    [],
  );

  /**
   * Demande le **retour au prix de détail** — `RG-008` (dernière clause).
   *
   * ## Le parcours est **encadré**
   *
   * 1. le **PIN Manager** est demandé : le responsable valide le geste et
   *    saisit le **motif**, qui est scellé dans le jeton signé (`E1`) ;
   * 2. le jeton est **vérifié côté serveur** : la portée `DETAIL_PRICE`
   *    exige que la ligne scellée dans le jeton soit **exactement** la ligne
   *    visée (produit **et** quantité) ;
   * 3. la ligne passe alors au **prix de détail courant** et porte le badge
   *    « Prix détail appliqué (autorisé) ».
   *
   * Sans validation du responsable, la demande est **refusée** avec un code
   * explicite : le prix de gros de la ligne est conservé.
   *
   * @param productId Identifiant du produit de la ligne.
   */
  const changeToDetailPrice = useCallback(
    async (productId: string): Promise<void> => {
      const line = state.lines.find((entry) => entry.productId === productId);

      if (line === undefined) {
        setError({ code: "unknown-line", productId });

        return;
      }

      /*
       * Une ligne qui n'est pas au prix de gros n'a rien à changer : la
       * demande est sans effet (`RG-008`).
       */
      if (!line.isWholesale) {
        return;
      }

      const grant = await requestAuthorization("DETAIL_PRICE", line.name, {
        productId: line.productId,
        quantityMilli: line.quantityMilli,
      });

      if (grant === null) {
        setError({ code: "detail-price-requires-pin", productId });

        return;
      }

      /*
       * Le serveur **vérifie** le jeton et renvoie le **prix de détail
       * courant** : le panier ne l'impose jamais (`AD-17.2`). L'opération
       * est en lecture seule — la trace sera écrite à la suspension.
       */
      const authorization = await authorizePosLineDetailPriceAction({
        productId: line.productId,
        quantityMilli: line.quantityMilli,
        reason: grant.reason,
        token: grant.token,
      });

      if (!authorization.ok || authorization.data === null) {
        setError(
          {
            code:
              authorization.code === "detail-price-requires-pin"
                ? "detail-price-requires-pin"
                : "detail-price-authorization-invalid",
            productId,
          },
        );

        return;
      }

      /*
       * La quantité de la ligne a pu **changer** pendant l'ouverture du PIN
       * Manager : l'autorisation est alors liée à une quantité qui n'est
       * plus celle de la ligne (`RG-008`, `B3`) — la demande est refusée.
       */
      const current = state.lines.find((entry) => entry.productId === productId);

      if (current === undefined || current.quantityMilli !== line.quantityMilli) {
        setError({ code: "detail-price-authorization-invalid", productId });

        return;
      }

      applyResult(
        requestDetailUnitPrice(state, productId, {
          managerId: authorization.data.managerName,
          reason: authorization.data.reason,
          token: grant.token,
          productId: line.productId,
          quantityMilli: line.quantityMilli,
          detailUnitPriceCents: authorization.data.detailUnitPriceCents,
        }),
        productId,
      );
    },
    [applyResult, requestAuthorization, state],
  );

  /**
   * Vide le panier — après la suspension d'un ticket (`FCT-307`).
   *
   * Les autorisations du PIN Manager sont **abandonnées** : elles ont été
   * consommées (usage unique) par l'écriture de la suspension, ou elles ne
   * sont plus utiles.
   */
  const clearCart = useCallback((): void => {
    setState(cartAfterSuspension());
    setManagerAuthorizations([]);
    setError(null);
  }, []);

  /**
   * Restaure un ticket suspendu dans le panier — `RG-013`, `AD-21`.
   *
   * @param ticket Ticket suspendu, lu en base.
   */
  const restoreTicket = useCallback((ticket: ResumedTicket): void => {
    setState({
      ...buildCartFromSuspendedTicket(ticket),
      sourceTicketId: ticket.id,
    });
    setError(null);
  }, []);

  /**
   * Active ou désactive les gestes swipe — `FCT-306`.
   *
   * @param enabled `true` pour activer les gestes.
   */
  const changeGesturesEnabled = useCallback((enabled: boolean): void => {
    setGesturesEnabled(enabled);
  }, []);

  /**
   * Renseigne l'état de stock d'un produit — `RG-003`.
   *
   * @param productId Produit concerné.
   * @param stockLevel État de stock observé.
   */
  const registerStockLevel = useCallback(
    (productId: string, stockLevel: StockLevel): void => {
      stockLevelsRef.current.set(productId, stockLevel);

      setState((current) => {
        const line = current.lines.find(
          (entry) => entry.productId === productId,
        );

        if (line === undefined || line.stockLevel === stockLevel) {
          return current;
        }

        return setLineStockLevel(current, productId, stockLevel);
      });
    },
    [],
  );

  const totals = useMemo(() => computeCartTotals(state), [state]);

  const value = useMemo(
    (): PosCartContextValue => ({
      state,
      totals,
      error,
      gesturesEnabled,
      dismissError: () => {
        setError(null);
      },
      addProduct,
      setQuantity,
      setQuantityText: changeQuantityText,
      applyDiscount: changeDiscount,
      applyTicketDiscount: changeTicketDiscount,
      clearTicketDiscount: clearGlobalDiscount,
      managerAuthorizations,
      applyQuickDiscount,
      setNote,
      removeLine,
      requestDetailPrice: changeToDetailPrice,
      clearCart,
      restoreTicket,
      setGesturesEnabled: changeGesturesEnabled,
      registerStockLevel,
    }),
    [
      addProduct,
      changeDiscount,
      changeGesturesEnabled,
      changeQuantityText,
      changeTicketDiscount,
      changeToDetailPrice,
      clearCart,
      clearGlobalDiscount,
      error,
      gesturesEnabled,
      managerAuthorizations,
      registerStockLevel,
      removeLine,
      restoreTicket,
      setNote,
      setQuantity,
      state,
      totals,
    ],
  );

  return (
    <PosCartContext.Provider value={value}>{children}</PosCartContext.Provider>
  );
}

/**
 * Accède au contexte du panier.
 *
 * @returns Le contexte du panier.
 */
export function usePosCart(): PosCartContextValue {
  const context = useContext(PosCartContext);

  if (context === null) {
    throw new Error(
      "usePosCart doit être utilisé à l'intérieur d'un PosCartProvider.",
    );
  }

  return context;
}
