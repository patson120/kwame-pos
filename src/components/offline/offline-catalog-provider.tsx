"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import type { ReactNode } from "react";

import { getOfflineStore } from "@/lib/offline/offline-database";
import { searchOfflineCatalog } from "@/lib/offline/offline-catalog";
import { publishPendingSalesCount } from "@/lib/offline/pending-sales-count";
import {
  applyOfflineStockToTiles,
  computeOfflineReservedQuantities,
} from "@/lib/offline/offline-stock";
import type {
  OfflineCategoryRow,
  OfflineProductRow,
} from "@/lib/offline/offline-types";
import { POS_PAGE_SIZE, buildPosHref, type PosQueryState } from "@/lib/pos-query";
import type {
  PosCategoryOption,
  PosProductTile,
  PosSearchMatchMode,
} from "@/lib/pos-types";

import { refreshOfflineCatalog } from "./offline-catalog-sync";
import { useNetworkStatus } from "./use-network-status";

/**
 * Fournisseur du **catalogue** du terminal — `D6`, `FCT-302`, `D16`.
 *
 * ## UNE source, qui bascule — `D6`
 *
 * | État | Source | Données |
 * | :--- | :--- | :--- |
 * | **en ligne** | le **serveur** | les props de la page, **à l'identique** |
 * | **hors ligne** | la **base locale** | le catalogue mis en cache |
 *
 * En ligne, le fournisseur ne fait **rien** de plus que renvoyer les props
 * de la page : le chemin en ligne est donc **strictement inchangé** (`D16`).
 * Hors ligne, il bascule **sans rechargement** de la page (`D15`).
 *
 * ## La recherche hors ligne suit les **mêmes règles** que le serveur (`D7`)
 *
 * Le module pur `src/lib/offline/offline-catalog.ts` applique les règles de
 * la grille (`FCT-302`) : code-barres exact, préfixe du nom, repli «
 * contient », tri par nom et pagination à `POS_PAGE_SIZE`.
 *
 * ## Le stock affiché est **décrémenté localement** (`D11`)
 *
 * Les ventes **en attente** consomment du stock : le poste le décompte
 * lui-même, sinon il pourrait vendre plus que ce qui reste en rayon.
 */

/**
 * Valeur exposée par le contexte du catalogue — `D6`.
 */
export interface PosCatalogContextValue {
  /** Produits de la page affichée. */
  readonly items: readonly PosProductTile[];
  /** Nombre total de produits correspondant aux filtres. */
  readonly total: number;
  /** Page affichée (1-based). */
  readonly page: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
  /** Mode de correspondance appliqué. */
  readonly matchMode: PosSearchMatchMode;
  /** Catégories proposées par le filtre. */
  readonly categories: readonly PosCategoryOption[];
  /** État de recherche **effectif** (URL en ligne, local hors ligne). */
  readonly state: PosQueryState;
  /** `true` si le poste est en ligne (`D15`). */
  readonly isOnline: boolean;
  /** `true` si la source du catalogue est la **base locale**. */
  readonly isLocal: boolean;
  /** Nombre de ventes **en attente** de synchronisation (`D9`). */
  readonly pendingCount: number;
  /** `true` pendant une navigation. */
  readonly isNavigating: boolean;
  /**
   * Résout un **code-barres** dans le catalogue **local** — `D7`, `FCT-303`.
   *
   * Le scan est une fonction **hors ligne** de la caisse complète (§5.6) :
   * hors ligne, le code-barres est donc cherché dans la base locale, avec
   * la **même** règle qu'en ligne (correspondance **exacte**).
   *
   * @param code Code-barres lu (caméra, douchette ou saisie manuelle).
   * @returns La tuile du produit, ou `null` si le code est inconnu.
   */
  readonly resolveLocalBarcode: (code: string) => Promise<PosProductTile | null>;
  /**
   * Change l'état de recherche — `D6`.
   *
   * En ligne, l'URL est réécrite (le serveur filtre) ; hors ligne, l'état
   * est **local** : aucune requête n'est émise.
   */
  readonly navigate: (next: PosQueryState) => void;
  /** Recharge la base locale (catalogue, clients, ventes en attente). */
  readonly reloadLocal: () => Promise<void>;
}

const PosCatalogContext = createContext<PosCatalogContextValue | null>(null);

/**
 * Propriétés du {@link OfflineCatalogProvider}.
 */
export interface OfflineCatalogProviderProps {
  /** Produits de la page servie par le serveur. */
  readonly items: readonly PosProductTile[];
  /** Nombre total de produits correspondant aux filtres. */
  readonly total: number;
  /** Page servie (1-based). */
  readonly page: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
  /** Mode de correspondance appliqué par le serveur. */
  readonly matchMode: PosSearchMatchMode;
  /** Catégories proposées par le filtre. */
  readonly categories: readonly PosCategoryOption[];
  /** État de recherche courant (issu de l'URL). */
  readonly state: PosQueryState;
  /** Enfants de l'écran (grille, panier, encaissement). */
  readonly children: ReactNode;
}

/**
 * Catalogue **local** chargé depuis la base locale — `D6`, `D11`.
 */
interface LocalCatalog {
  /** Produits du catalogue local. */
  readonly products: readonly OfflineProductRow[];
  /** Catégories du catalogue local. */
  readonly categories: readonly OfflineCategoryRow[];
  /** Quantités réservées par les ventes en attente, par produit. */
  readonly reserved: ReadonlyMap<string, number>;
  /** Nombre de ventes en attente. */
  readonly pendingCount: number;
}

/**
 * Compare deux états de recherche — `D6`.
 *
 * @param left Premier état.
 * @param right Second état.
 * @returns `true` si les deux états sont identiques.
 */
function isSamePosQueryState(
  left: PosQueryState,
  right: PosQueryState,
): boolean {
  return (
    left.search === right.search &&
    left.categoryId === right.categoryId &&
    left.page === right.page
  );
}

/**
 * Fournisseur du catalogue — `D6`.
 *
 * @param props Propriétés du fournisseur.
 * @returns L'arbre des enfants, doté du contexte du catalogue.
 */
export function OfflineCatalogProvider({
  items,
  total,
  page,
  pageCount,
  matchMode,
  categories,
  state,
  children,
}: OfflineCatalogProviderProps) {
  const router = useRouter();
  const isOnline = useNetworkStatus();
  const [isNavigating, startTransition] = useTransition();
  const [local, setLocal] = useState<LocalCatalog | null>(null);
  const [localState, setLocalState] = useState<PosQueryState>(state);

  /*
   * L'état local suit l'état du serveur **tant que le poste est en ligne** :
   * le passage hors ligne ne doit donc pas perdre la vue en cours. Hors
   * ligne, l'état local ne bouge que par la navigation locale.
   */
  useEffect(() => {
    if (!isOnline) {
      return;
    }

    setLocalState((current) =>
      isSamePosQueryState(current, state) ? current : state,
    );
  }, [isOnline, state]);

  /**
   * Recharge la base locale — `D6`, `D11`.
   */
  const reloadLocal = useCallback(async (): Promise<void> => {
    try {
      const store = await getOfflineStore();
      const [products, categoriesRows, pendingSales] = await Promise.all([
        store.products.getAll(),
        store.categories.getAll(),
        store.pendingSales.getAll(),
      ]);

      /*
       * L'indicateur « N ventes en attente » ne compte que les ventes
       * **encore à pousser** (`D14`, `D15`) : une vente déjà synchronisée,
       * partielle ou refusée n'est plus en attente.
       */
      const pendingCount = pendingSales.filter(
        (sale) => sale.status === "pending",
      ).length;

      setLocal({
        products,
        categories: categoriesRows,
        reserved: computeOfflineReservedQuantities(pendingSales),
        pendingCount,
      });

      /*
       * Le compteur est **publié** dans le module partagé : l'indicateur
       * permanent de l'en-tête (`FCT-904`, `P5.3`) consomme donc exactement
       * la même valeur que le contexte du catalogue — une seule source.
       */
      publishPendingSalesCount(pendingCount);
    } catch {
      /*
       * La base locale est indisponible (navigation privée, quota atteint) :
       * le poste reste utilisable en ligne, et la grille locale affichera
       * un catalogue vide. Aucun refus n'est levé : la coupure ne doit pas
       * arrêter la boutique.
       */
      setLocal(null);
    }
  }, []);

  /**
   * Résout un code-barres dans la **base locale** — `D7`, `FCT-303`.
   *
   * La base locale est la **source de vérité** : le code-barres y est cherché
   * par correspondance **exacte**, comme le fait le serveur
   * (`findPosProductByBarcode`). Le stock retourné est **décrémenté** des
   * ventes en attente (`D11`) : le caissier voit donc ce qu'il peut
   * réellement vendre.
   *
   * @param code Code-barres lu.
   * @returns La tuile du produit, ou `null` si le code est inconnu.
   */
  const resolveLocalBarcode = useCallback(
    async (code: string): Promise<PosProductTile | null> => {
      const normalized = code.trim();

      if (normalized.length === 0) {
        return null;
      }

      try {
        const store = await getOfflineStore();
        const [products, pendingSales] = await Promise.all([
          store.products.getAll(),
          store.pendingSales.getAll(),
        ]);

        const found = products.find((product) => product.barcode === normalized);

        if (found === undefined) {
          return null;
        }

        const [tile] = applyOfflineStockToTiles(
          [found],
          computeOfflineReservedQuantities(pendingSales),
        );

        return tile ?? null;
      } catch {
        return null;
      }
    },
    [],
  );

  // Chargement initial de la base locale et téléchargement du catalogue.
  useEffect(() => {
    void reloadLocal();

    if (!isOnline) {
      return;
    }

    void refreshOfflineCatalog()
      .then((refreshed) => {
        if (refreshed) {
          return reloadLocal();
        }

        return undefined;
      })
      .catch(() => undefined);
  }, [isOnline, reloadLocal]);

  /**
   * Change l'état de recherche — `D6`.
   *
   * @param next État cible.
   */
  const navigate = useCallback(
    (next: PosQueryState): void => {
      if (!isOnline) {
        setLocalState(next);

        return;
      }

      startTransition(() => {
        router.push(buildPosHref(next));
      });
    },
    [isOnline, router],
  );

  /*
   * La page **locale** est recalculée à chaque changement d'état hors ligne :
   * la recherche, la catégorie et la pagination sont donc **locales**.
   */
  const localPage = useMemo(() => {
    if (isOnline || local === null) {
      return null;
    }

    const result = searchOfflineCatalog(local.products, {
      search: localState.search,
      categoryId: localState.categoryId,
      page: localState.page,
      pageSize: POS_PAGE_SIZE,
    });

    return {
      ...result,
      items: applyOfflineStockToTiles(result.items, local.reserved),
    };
  }, [isOnline, local, localState]);

  const effectiveState = useMemo(
    (): PosQueryState => ({
      search: isOnline ? state.search : localState.search,
      categoryId: isOnline ? state.categoryId : localState.categoryId,
      page: isOnline ? state.page : localState.page,
    }),
    [isOnline, localState, state],
  );

  const value = useMemo(
    (): PosCatalogContextValue => ({
      items: localPage === null ? items : localPage.items,
      total: localPage === null ? total : localPage.total,
      page: localPage === null ? page : localPage.page,
      pageCount: localPage === null ? pageCount : localPage.pageCount,
      matchMode: localPage === null ? matchMode : localPage.matchMode,
      categories:
        localPage === null || local === null ? categories : local.categories,
      state: effectiveState,
      isOnline,
      isLocal: localPage !== null,
      pendingCount: local === null ? 0 : local.pendingCount,
      isNavigating,
      navigate,
      reloadLocal,
      resolveLocalBarcode,
    }),
    [
      categories,
      effectiveState,
      isOnline,
      isNavigating,
      items,
      local,
      localPage,
      matchMode,
      navigate,
      page,
      pageCount,
      reloadLocal,
      resolveLocalBarcode,
      total,
    ],
  );

  return (
    <PosCatalogContext.Provider value={value}>{children}</PosCatalogContext.Provider>
  );
}

/**
 * Accède au contexte du catalogue — `D6`.
 *
 * @returns Le contexte du catalogue.
 */
export function usePosCatalog(): PosCatalogContextValue {
  const context = useContext(PosCatalogContext);

  if (context === null) {
    throw new Error(
      "usePosCatalog doit être utilisé à l'intérieur d'un OfflineCatalogProvider.",
    );
  }

  return context;
}

/**
 * Accède au contexte du catalogue, s'il est présent — `D6`.
 *
 * Le terminal de paiement est utilisable hors de l'écran `/pos` (dans les
 * tests, ou dans un écran qui n'a pas de grille) : le contexte est donc
 * **optionnel** ici.
 *
 * @returns Le contexte du catalogue, ou `null`.
 */
export function useOptionalPosCatalog(): PosCatalogContextValue | null {
  return useContext(PosCatalogContext);
}
