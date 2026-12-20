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
  buildMovementHref,
  type MovementQueryState,
} from "@/lib/movement-query";
import {
  MOVEMENT_TYPES,
  MOVEMENT_TYPE_LABEL_KEYS,
  type MovementProductOption,
  type MovementTypeKey,
} from "@/lib/movement-types";

/**
 * Filtres de l'historique des mouvements — `FCT-506`.
 *
 * ## L'état vit dans l'URL
 *
 * Chaque changement de filtre réécrit les **paramètres d'URL** (`?q=…`,
 * `?product=…&?type=…&?from=…&?to=…`) : le filtrage est donc **appliqué
 * par le serveur**, jamais sur un tableau déjà chargé. La liste reste
 * partageable et rechargeable dans le même état.
 *
 * Les filtres sont **cumulables** : un mouvement n'est affiché que s'il
 * satisfait **tous** les filtres actifs.
 *
 * La recherche est **différée** (350 ms) : la frappe reste fluide, et chaque
 * frappe ne provoque qu'une seule requête serveur.
 *
 * ## La barre vit **dans** la carte de l'historique
 *
 * Les filtres sont la **barre d'outils** du tableau : ils partagent son fond
 * (`surface-1`) et ne forment pas une carte à part entière. Aucun contenu ne
 * flotte sur le fond de l'écran (`CDC v2.32` § 4.3, règle 3).
 */

/** Délai de déclenchement de la recherche différée (ms). */
const SEARCH_DEBOUNCE_MS = 350;

/** Valeur sentinelle des sélecteurs « aucun choix ». */
const NO_SELECTION = "__none__";

/** Propriétés des filtres de l'historique. */
export interface MovementFiltersProps {
  /** État de recherche courant (issu de l'URL). */
  readonly state: MovementQueryState;
  /** Produits proposés par le filtre « produit ». */
  readonly products: readonly MovementProductOption[];
  /** Signale le début et la fin d'une navigation (squelette de chargement). */
  readonly onPendingChange?: (pending: boolean) => void;
}

/**
 * Filtres de l'historique des mouvements.
 *
 * @param props Propriétés des filtres.
 * @returns La barre de filtres.
 */
export function MovementFilters({
  state,
  products,
  onPendingChange,
}: MovementFiltersProps) {
  const t = useTranslations("movements");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [term, setTerm] = useState(state.search);
  const [from, setFrom] = useState(state.from ?? "");
  const [to, setTo] = useState(state.to ?? "");

  /**
   * Navigue vers une nouvelle URL d'historique.
   *
   * @param next État de recherche cible.
   */
  const navigate = useCallback(
    (next: MovementQueryState): void => {
      const href = buildMovementHref(next);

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

  useEffect(() => {
    setFrom(state.from ?? "");
  }, [state.from]);

  useEffect(() => {
    setTo(state.to ?? "");
  }, [state.to]);

  // L'état de navigation est **remonté** à l'historique : celui-ci remplace
  // le tableau par un squelette pendant le rechargement (`CDC v2.32` § 4.3,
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

  const isFiltered =
    state.search.length > 0 ||
    state.productId !== null ||
    state.type !== null ||
    state.from !== null ||
    state.to !== null;

  return (
    <div
      className="flex flex-col gap-4"
      aria-busy={isPending}
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-2">
          <Label htmlFor="movement-search">{t("filters.search")}</Label>
          <Input
            id="movement-search"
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
          <Label htmlFor="movement-product">{t("filters.product")}</Label>
          <Select
            value={state.productId ?? NO_SELECTION}
            onValueChange={(value) => {
              navigate({
                ...state,
                productId: value === NO_SELECTION ? null : value,
                page: 1,
              });
            }}
          >
            <SelectTrigger id="movement-product">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_SELECTION}>
                {t("filters.allProducts")}
              </SelectItem>
              {products.map((product) => (
                <SelectItem key={product.id} value={product.id}>
                  {product.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="movement-type">{t("filters.type")}</Label>
          <Select
            value={state.type ?? NO_SELECTION}
            onValueChange={(value) => {
              navigate({
                ...state,
                type: value === NO_SELECTION ? null : (value as MovementTypeKey),
                page: 1,
              });
            }}
          >
            <SelectTrigger id="movement-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_SELECTION}>{t("filters.allTypes")}</SelectItem>
              {MOVEMENT_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {t(MOVEMENT_TYPE_LABEL_KEYS[type])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="movement-from">{t("filters.from")}</Label>
          <Input
            id="movement-from"
            type="date"
            value={from}
            onChange={(event) => {
              const value = event.target.value;
              setFrom(value);

              navigate({
                ...state,
                from: value.length === 0 ? null : value,
                page: 1,
              });
            }}
          />
        </div>

        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="movement-to">{t("filters.to")}</Label>
          <Input
            id="movement-to"
            type="date"
            value={to}
            onChange={(event) => {
              const value = event.target.value;
              setTo(value);

              navigate({
                ...state,
                to: value.length === 0 ? null : value,
                page: 1,
              });
            }}
          />
        </div>

        {isFiltered ? (
          <Button
            variant="ghost"
            onClick={() => {
              setTerm("");
              setFrom("");
              setTo("");
              navigate({
                productId: null,
                search: "",
                type: null,
                from: null,
                to: null,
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
