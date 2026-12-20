"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  buildInventoryHref,
  type InventoryQueryState,
} from "@/lib/inventory-query";
import {
  DEFAULT_PRODUCT_SORT,
  PRODUCT_SORT_KEYS,
  PRODUCT_SORT_LABEL_KEYS,
  PRODUCT_STOCK_FILTERS,
  PRODUCT_STOCK_FILTER_LABEL_KEYS,
  type ProductSortKey,
} from "@/lib/product-options";
import type { ProductCategoryOption } from "@/lib/product-types";
import { cn } from "@/lib/utils";

/**
 * Recherche, filtres et tri du catalogue produit — `FCT-501`.
 *
 * ## L'état vit dans l'URL
 *
 * Chaque changement de filtre réécrit les **paramètres d'URL** (`?q=…`,
 * `?category=…`, `?stock=…`, `?sort=…`) : le filtrage et le tri sont donc
 * **appliqués par le serveur**, jamais sur un tableau déjà chargé. La liste
 * reste partageable et rechargeable dans le même état.
 *
 * La recherche est **différée** (350 ms) : la frappe reste fluide, et chaque
 * frappe ne provoque qu'une seule requête serveur.
 *
 * ## Les filtres d'état sont des **pastilles**
 *
 * Le filtre d'état du stock est une **rangée de pastilles** et non une liste
 * déroulante : les trois états (`RG-003`) sont donc **visibles d'un coup
 * d'œil**, et le gérant choisit en un geste — sans ouvrir un menu. Chaque
 * pastille est une cible tactile de 48 px (`min-h-touch` / `min-w-touch`) et
 * porte `aria-pressed` : l'état actif n'est jamais porté par la seule
 * couleur (`NFR-07`).
 *
 * ## Ce bloc vit **dans** la carte du catalogue
 *
 * Les filtres ne forment pas une carte à part entière : ils appartiennent à
 * la grappe « Catalogue » et partagent son fond (`surface-1`). Aucun contenu
 * ne flotte sur le fond de l'écran (`CDC v2.32` § 4.3, règle 3).
 */

/** Délai de déclenchement de la recherche différée (ms). */
const SEARCH_DEBOUNCE_MS = 350;

/** Valeur sentinelle du sélecteur de catégorie (« aucune catégorie »). */
const NO_CATEGORY = "none";

/** Propriétés des filtres du catalogue. */
export interface ProductFiltersProps {
  /** État de recherche courant (issu de l'URL). */
  readonly state: InventoryQueryState;
  /** Catégories proposées par le filtre. */
  readonly categories: readonly ProductCategoryOption[];
  /** Signale le début et la fin d'une navigation (squelette de chargement). */
  readonly onPendingChange?: (pending: boolean) => void;
}

/**
 * Filtres du catalogue produit.
 *
 * @param props Propriétés des filtres.
 * @returns La barre de filtres.
 */
export function ProductFilters({
  state,
  categories,
  onPendingChange,
}: ProductFiltersProps) {
  const t = useTranslations("products");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [term, setTerm] = useState(state.search);

  /**
   * Navigue vers une nouvelle URL de catalogue.
   *
   * @param next État de recherche cible.
   */
  const navigate = useCallback(
    (next: InventoryQueryState): void => {
      const href = buildInventoryHref(next);

      startTransition(() => {
        router.push(href);
      });
    },
    [router],
  );

  // Le terme saisi suit l'état de l'URL : une navigation (retour arrière,
  // lien partageable) réaligne le champ sur la recherche affichée.
  useEffect(() => {
    setTerm(state.search);
  }, [state.search]);

  // L'état de navigation est **remonté** au catalogue : celui-ci remplace
  // la grille par un squelette pendant le rechargement (`CDC v2.32` § 4.3,
  // pattern « squelette »).
  useEffect(() => {
    onPendingChange?.(isPending);
  }, [isPending, onPendingChange]);

  // Recherche différée : la frappe ne déclenche qu'une requête, après une
  // courte pause.
  useEffect(() => {
    if (term === state.search) {
      return;
    }

    const timer = setTimeout(() => {
      navigate({ ...state, search: term, page: 1 });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [navigate, state, term]);

  const categoryValue = state.categoryId ?? NO_CATEGORY;
  const isFiltered =
    state.search.length > 0 ||
    state.categoryId !== null ||
    state.stockFilter !== "all" ||
    state.sort !== DEFAULT_PRODUCT_SORT;

  return (
    <div
      className="flex flex-col gap-4"
      aria-busy={isPending}
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-2">
          <Label htmlFor="product-search">{t("filters.search")}</Label>
          <Input
            id="product-search"
            type="search"
            inputMode="search"
            autoComplete="off"
            value={term}
            onChange={(event) => {
              setTerm(event.target.value);
            }}
          />
          <p className="type-caption text-muted-foreground">
            {t("filters.searchHint")}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="product-category">{t("filters.category")}</Label>
          <Select
            value={categoryValue}
            onValueChange={(value) => {
              navigate({
                ...state,
                categoryId: value === NO_CATEGORY ? null : value,
                page: 1,
              });
            }}
          >
            <SelectTrigger id="product-category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_CATEGORY}>
                {t("filters.allCategories")}
              </SelectItem>
              {categories.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="product-sort">{t("filters.sort")}</Label>
          <Select
            value={state.sort}
            onValueChange={(value) => {
              navigate({ ...state, sort: value as ProductSortKey, page: 1 });
            }}
          >
            <SelectTrigger id="product-sort">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRODUCT_SORT_KEYS.map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {t(PRODUCT_SORT_LABEL_KEYS[sort])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/*
        Les **pastilles d'état du stock** (`RG-003`) : les trois états sont
        visibles d'un coup d'œil, et l'état actif est porté par
        `aria-pressed` — jamais par la seule couleur.
      */}
      <div
        role="group"
        aria-label={t("filters.stock")}
        className="flex flex-wrap items-center gap-2"
      >
        <span className="type-label text-muted-foreground">
          {t("filters.stock")}
        </span>

        {PRODUCT_STOCK_FILTERS.map((filter) => {
          const isActive = state.stockFilter === filter;

          return (
            <button
              key={filter}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                navigate({ ...state, stockFilter: filter, page: 1 });
              }}
              className={cn(
                "inline-flex min-h-touch min-w-touch shrink-0 items-center gap-2 rounded-pill border px-4",
                "type-body font-medium transition-colors duration-fast ease-clay",
                isActive
                  ? "border-transparent bg-primary text-primary-foreground"
                  : "border-border-subtle bg-surface-1 text-foreground enabled:hover:bg-surface-2 enabled:active:bg-surface-sunken",
              )}
            >
              {t(PRODUCT_STOCK_FILTER_LABEL_KEYS[filter])}
            </button>
          );
        })}

        {isFiltered ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setTerm("");
              navigate({
                search: "",
                categoryId: null,
                stockFilter: "all",
                sort: DEFAULT_PRODUCT_SORT,
                page: 1,
              });
            }}
          >
            {t("filters.reset")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
