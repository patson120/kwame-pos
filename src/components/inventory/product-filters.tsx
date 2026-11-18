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
  type ProductStockFilter,
} from "@/lib/product-options";
import type { ProductCategoryOption } from "@/lib/product-types";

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
}

/**
 * Filtres du catalogue produit.
 *
 * @param props Propriétés des filtres.
 * @returns La barre de filtres.
 */
export function ProductFilters({ state, categories }: ProductFiltersProps) {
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
      className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-4 shadow-clay"
      aria-busy={isPending}
    >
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
        <p className="text-xs text-muted-foreground">
          {t("filters.searchHint")}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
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
          <Label htmlFor="product-stock-filter">{t("filters.stock")}</Label>
          <Select
            value={state.stockFilter}
            onValueChange={(value) => {
              navigate({
                ...state,
                stockFilter: value as ProductStockFilter,
                page: 1,
              });
            }}
          >
            <SelectTrigger id="product-stock-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRODUCT_STOCK_FILTERS.map((filter) => (
                <SelectItem key={filter} value={filter}>
                  {t(PRODUCT_STOCK_FILTER_LABEL_KEYS[filter])}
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

      {isFiltered ? (
        <Button
          variant="outline"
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
  );
}
