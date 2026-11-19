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

import type {
  PosSelection,
  PosSelectionHandler,
} from "@/lib/pos-selection";

/**
 * Fournisseur de la **sélection de produit** — contrat d'intégration du
 * panier (`FCT-302`, `FCT-303`, préparation de `FCT-304`).
 *
 * ## Rôle
 *
 * La grille (`P3.1`) **sélectionne** des produits ; le panier (`P3.2`) décide
 * de ce qu'il en fait. Ce fournisseur est le **point de rencontre** des deux :
 *
 * - la grille appelle {@link PosSelectionContextValue.select} ;
 * - le panier s'abonne via {@link PosSelectionContextValue.register}.
 *
 * ## Exemple d'abonnement (sous-lot `P3.2`)
 *
 * ```tsx
 * const { register } = usePosSelection();
 *
 * useEffect(
 *   () => register((selection) => addToCart(selection)),
 *   [register],
 * );
 * ```
 *
 * ## Garanties
 *
 * - l'événement est émis **après** le retour sensoriel : le caissier sait
 *   donc que la sélection a été prise en compte ;
 * - il est émis **une seule fois** par sélection ;
 * - il ne contient **aucune** donnée de panier : `P3.2` reste libre ;
 * - le prix transporté est le **prix de vente unitaire** : le prix de gros
 *   (`RG-008`) appartient à `P3.3`.
 */

/** Valeur exposée par le contexte de sélection. */
export interface PosSelectionContextValue {
  /** Dernière sélection émise (`null` si aucune sélection n'a encore eu lieu). */
  readonly lastSelection: PosSelection | null;
  /**
   * Abonne un gestionnaire à la sélection.
   *
   * @param handler Gestionnaire appelé à chaque sélection.
   * @returns La fonction de désabonnement.
   */
  readonly register: (handler: PosSelectionHandler) => () => void;
  /**
   * Émet une sélection.
   *
   * @param selection Produit sélectionné et origine de la sélection.
   */
  readonly select: (selection: PosSelection) => void;
}

const PosSelectionContext = createContext<PosSelectionContextValue | null>(null);

/** Propriétés du {@link PosSelectionProvider}. */
export interface PosSelectionProviderProps {
  /** Contenu de l'écran. */
  readonly children: ReactNode;
}

/**
 * Fournisseur de la sélection de produit.
 *
 * @param props Contenu de l'écran.
 * @returns L'arbre des enfants, doté du contexte de sélection.
 */
export function PosSelectionProvider({ children }: PosSelectionProviderProps) {
  const handlersRef = useRef<Set<PosSelectionHandler>>(new Set());
  const [lastSelection, setLastSelection] = useState<PosSelection | null>(null);

  const register = useCallback((handler: PosSelectionHandler): (() => void) => {
    handlersRef.current.add(handler);

    return () => {
      handlersRef.current.delete(handler);
    };
  }, []);

  const select = useCallback((selection: PosSelection): void => {
    setLastSelection(selection);

    // Copie : un gestionnaire peut se désabonner pendant l'émission.
    for (const handler of [...handlersRef.current]) {
      handler(selection);
    }
  }, []);

  const value = useMemo(
    (): PosSelectionContextValue => ({
      lastSelection,
      register,
      select,
    }),
    [lastSelection, register, select],
  );

  return (
    <PosSelectionContext.Provider value={value}>
      {children}
    </PosSelectionContext.Provider>
  );
}

/**
 * Accède au contexte de sélection de produit.
 *
 * @returns Le contexte de sélection.
 */
export function usePosSelection(): PosSelectionContextValue {
  const context = useContext(PosSelectionContext);

  if (context === null) {
    throw new Error(
      "usePosSelection doit être utilisé à l'intérieur d'un PosSelectionProvider.",
    );
  }

  return context;
}
