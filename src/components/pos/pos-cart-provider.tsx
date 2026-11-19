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
  addProductToCart,
  buildCartFromSuspendedTicket,
  cartAfterSuspension,
  computeCartTotals,
  EMPTY_CART,
  parseCents,
  parseQuantityMilli,
  removeLineFromCart,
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
} from "@/lib/pos-cart";
import {
  readCart,
  readCartGesturesEnabled,
  writeCart,
  writeCartGesturesEnabled,
} from "@/lib/pos-cart-storage";
import type { PosSelection } from "@/lib/pos-selection";
import type { ResumedTicket } from "@/lib/pos-ticket";
import { toWholesaleMinQtyMilli } from "@/lib/pos-wholesale";
import type { StockLevel } from "@/lib/stock-level";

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
  readonly applyDiscount: (productId: string, input: CartDiscountInput) => void;
  /** Applique une remise rapide en pourcentage (swipe droit). */
  readonly applyQuickDiscount: (productId: string, basisPoints: number) => void;
  /** Renseigne la note libre d'une ligne. */
  readonly setNote: (productId: string, note: string) => void;
  /** Retire une ligne du panier. */
  readonly removeLine: (productId: string) => void;
  /**
   * Demande le **retour au prix de détail** d'une ligne — `RG-008`.
   *
   * La demande est **refusée** tant que le PIN Manager n'est pas livré
   * (`P3.4`) : l'erreur est exposée par le contexte et affichée à l'écran.
   */
  readonly requestDetailPrice: (productId: string) => void;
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
  const [state, setState] = useState<CartState>(EMPTY_CART);
  const [error, setError] = useState<CartError | null>(null);
  const [gesturesEnabled, setGesturesEnabled] = useState(true);
  const [hydrated, setHydrated] = useState(false);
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
   * Applique une remise de ligne — `FCT-305`, `RG-009`, `AD-04`.
   *
   * @param productId Ligne concernée.
   * @param input Remise demandée.
   */
  const applyDiscount = useCallback(
    (productId: string, input: CartDiscountInput): void => {
      applyResult(applyLineDiscount(state, productId, input), productId);
    },
    [applyResult, state],
  );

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
   * Demande le **retour au prix de détail** — `RG-008`, `AD-17.4`.
   *
   * Le PIN Manager n'est pas encore livré (`P3.4`, `FCT-308`) : aucune
   * autorisation ne peut donc être produite, et la demande est **refusée**
   * avec le message « validation PIN Manager requise ». `P3.4` n'aura qu'à
   * transmettre l'autorisation obtenue au panier : la règle de prix ne
   * change pas.
   *
   * @param productId Identifiant du produit de la ligne.
   */
  const changeToDetailPrice = useCallback(
    (productId: string): void => {
      applyResult(requestDetailUnitPrice(state, productId, null), productId);
    },
    [applyResult, state],
  );

  /**
   * Vide le panier — après la suspension d'un ticket (`FCT-307`).
   */
  const clearCart = useCallback((): void => {
    setState(cartAfterSuspension());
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
      applyDiscount,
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
      applyDiscount,
      applyQuickDiscount,
      changeGesturesEnabled,
      changeQuantityText,
      changeToDetailPrice,
      clearCart,
      error,
      gesturesEnabled,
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
