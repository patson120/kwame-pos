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
 *
 * ## La lecture locale est **exacte** (`FCT-902`)
 *
 * Le fournisseur expose **trois** signaux distincts, et non un seul :
 *
 * | Signal | Signification |
 * | :--- | :--- |
 * | `isLocalLoading` | la lecture est **en cours** — l'écran affiche un **squelette** |
 * | `isLocalUnavailable` | la base locale est **inaccessible** — l'écran affiche un **état vide spécifique** |
 * | `isLocalCatalogEmpty` | la base locale a été lue et elle est **vide** — le catalogue n'a jamais été téléchargé |
 *
 * Le signal unique `isLocal` confondait les deux premiers cas : un écran
 * devait donc patienter (délai borné) pour savoir s'il lisait ou s'il
 * échouait. Les trois signaux sont désormais **exacts** : le squelette et
 * l'état vide ne peuvent plus mentir sur la cause de l'absence de produits.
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
  /**
   * `true` pendant la **lecture** de la base locale, avant tout résultat.
   *
   * Ce signal est **exacts** : il distingue la lecture **en cours** de la
   * lecture **échouée** (`isLocalUnavailable`). Un écran de garde peut donc
   * afficher un **squelette** pendant la lecture, et un **état vide
   * spécifique** quand la base est inaccessible — sans les confondre, et sans
   * recourir à un délai borné (`FCT-902`).
   */
  readonly isLocalLoading: boolean;
  /**
   * `true` si la base locale est **inaccessible** (navigation privée, quota
   * atteint) : le catalogue local **n'existe pas** pour ce poste.
   */
  readonly isLocalUnavailable: boolean;
  /**
   * `true` si la base locale a été lue et qu'elle **ne contient aucun
   * produit** (catalogue jamais téléchargé, ou cache vidé).
   *
   * C'est un état **distinct** d'une recherche sans résultat : le caissier
   * ne doit pas conclure que l'article n'existe pas (`FCT-902`).
   */
  readonly isLocalCatalogEmpty: boolean;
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
 * État de la **lecture** du catalogue local — `FCT-902`.
 *
 * | État | Signification |
 * | :--- | :--- |
 * | `idle` | la lecture n'a **pas** commencé |
 * | `loading` | la lecture est **en cours** |
 * | `ready` | le catalogue local est **disponible** |
 * | `unavailable` | la base locale est **inaccessible** |
 *
 * Les deux cas que le signal unique `isLocal` confondait — « la lecture
 * n'est pas finie » et « la lecture a échoué » — sont donc **distincts** :
 * l'écran peut afficher un **squelette** dans le premier cas, et un **état
 * vide spécifique** dans le second.
 */
type LocalCatalogStatus = "idle" | "loading" | "ready" | "unavailable";

/**
 * État courant de la lecture du catalogue local — `FCT-902`.
 */
interface LocalCatalogState {
  /** Avancement de la lecture. */
  readonly status: LocalCatalogStatus;
  /** Catalogue lu (`null` tant qu'aucun catalogue n'est disponible). */
  readonly catalog: LocalCatalog | null;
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
  const [localCatalog, setLocalCatalog] = useState<LocalCatalogState>({
    status: "idle",
    catalog: null,
  });
  const [localQuery, setLocalQuery] = useState<PosQueryState>(state);

  /*
   * L'état local suit l'état du serveur **tant que le poste est en ligne** :
   * le passage hors ligne ne doit donc pas perdre la vue en cours. Hors
   * ligne, l'état local ne bouge que par la navigation locale.
   */
  useEffect(() => {
    if (!isOnline) {
      return;
    }

    setLocalQuery((current) =>
      isSamePosQueryState(current, state) ? current : state,
    );
  }, [isOnline, state]);

  /**
   * Recharge la base locale — `D6`, `D11`.
   */
  const reloadLocal = useCallback(async (): Promise<void> => {
    /*
     * La lecture est **annoncée** : tant qu'aucun catalogue n'est disponible,
     * l'écran affiche un **squelette** — et non le catalogue du dernier rendu
     * en ligne, qui n'est pas le catalogue local (`FCT-902`).
     */
    setLocalCatalog((current) =>
      current.catalog === null
        ? { status: "loading", catalog: null }
        : current,
    );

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

      setLocalCatalog({
        status: "ready",
        catalog: {
          products,
          categories: categoriesRows,
          reserved: computeOfflineReservedQuantities(pendingSales),
          pendingCount,
        },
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
       * le poste reste utilisable en ligne. Aucun refus n'est levé : la
       * coupure ne doit pas arrêter la boutique.
       *
       * Un catalogue **déjà lu** est **conservé** : une panne passagère ne
       * doit pas vider la grille du caissier. L'absence n'est donc signalée
       * (`isLocalUnavailable`) que lorsqu'aucun catalogue n'est disponible.
       */
      setLocalCatalog((current) =>
        current.catalog === null
          ? { status: "unavailable", catalog: null }
          : { status: "ready", catalog: current.catalog },
      );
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
        setLocalQuery(next);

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
    if (isOnline || localCatalog.catalog === null) {
      return null;
    }

    const result = searchOfflineCatalog(localCatalog.catalog.products, {
      search: localQuery.search,
      categoryId: localQuery.categoryId,
      page: localQuery.page,
      pageSize: POS_PAGE_SIZE,
    });

    return {
      ...result,
      items: applyOfflineStockToTiles(
        result.items,
        localCatalog.catalog.reserved,
      ),
    };
  }, [isOnline, localCatalog.catalog, localQuery]);

  const effectiveState = useMemo(
    (): PosQueryState => ({
      search: isOnline ? state.search : localQuery.search,
      categoryId: isOnline ? state.categoryId : localQuery.categoryId,
      page: isOnline ? state.page : localQuery.page,
    }),
    [isOnline, localQuery, state],
  );

  const value = useMemo(
    (): PosCatalogContextValue => ({
      items: localPage === null ? items : localPage.items,
      total: localPage === null ? total : localPage.total,
      page: localPage === null ? page : localPage.page,
      pageCount: localPage === null ? pageCount : localPage.pageCount,
      matchMode: localPage === null ? matchMode : localPage.matchMode,
      categories:
        localPage === null || localCatalog.catalog === null
          ? categories
          : localCatalog.catalog.categories,
      state: effectiveState,
      isOnline,
      isLocal: localPage !== null,
      /*
       * Les trois signaux de la lecture locale sont **exacts** et
       * **distincts** (`FCT-902`) : « en cours », « inaccessible » et « lu
       * mais vide » ne sont jamais confondus.
       */
      isLocalLoading:
        localCatalog.status === "idle" || localCatalog.status === "loading",
      isLocalUnavailable: localCatalog.status === "unavailable",
      isLocalCatalogEmpty:
        localCatalog.status === "ready" &&
        localCatalog.catalog !== null &&
        localCatalog.catalog.products.length === 0,
      pendingCount:
        localCatalog.catalog === null ? 0 : localCatalog.catalog.pendingCount,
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
      localCatalog.catalog,
      localCatalog.status,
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
