"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import type { PosProductTile } from "@/lib/pos-types";

import { PosEmptyState, type PosEmptyStateVariant } from "./pos-empty-state";
import { ProductTile } from "./product-tile";

/**
 * Grille produits du terminal — `FCT-302`, `CTX-08`.
 *
 * ## Le nombre de tuiles rendues est **borné**
 *
 * La grille ne rend que la **page** servie par le serveur (24 tuiles par
 * défaut) : c'est le principal levier de la fluidité imposée par `CTX-08`
 * (60 FPS sur smartphone d'entrée de gamme). Aucune animation continue, aucun
 * filtre CSS, aucune ombre animée : la composition d'une tuile reste celle
 * d'un `div`.
 *
 * ## La grille **s'adapte** à la largeur (`NFR-07`)
 *
 * La tuile pose une **image de 56 px** et un **prix** de 20 px à côté du
 * nom : il lui faut au moins 182 px de largeur pour rester lisible. La grille
 * passe donc sur **une colonne** en dessous de 460 px — un écran de 360 px
 * affiche alors des tuiles pleine largeur, dont le nom et le prix sont
 * entièrement lisibles — et retrouve ses deux, trois puis quatre colonnes
 * dès que la place le permet. Aucune tuile n'est jamais rognée.
 *
 * ## Le produit scanné est **mis en évidence**
 *
 * Un produit lu par le scanner (caméra ou douchette) est épinglé **en tête**
 * de grille lorsqu'il n'appartient pas à la page affichée : le caissier voit
 * ainsi toujours le produit qu'il vient de scanner. S'il fait partie de la
 * page, la tuile correspondante est simplement mise en évidence.
 *
 * ## Les **deux patterns** de l'écran
 *
 * - **squelette** (`CDC v2.32` § 4.3) : pendant la navigation, la grille
 *   montre la forme de la future donnée — la page ne « saute » pas au retour
 *   de la requête ;
 * - **état vide illustré** : une recherche sans résultat n'est pas une phrase
 *   grise, c'est une illustration et un message.
 *
 * ## L'état vide est **explicite** (`E6`)
 *
 * Hors ligne, une grille vide ne signifie **pas** « aucun produit ne
 * correspond » : le catalogue local peut être **vide** (jamais téléchargé).
 * L'appelant fournit donc l'état vide à afficher — le message reste
 * **juste**, et l'action proposée est **utile**.
 */

/** Nombre de tuiles de squelette rendues pendant le chargement. */
const SKELETON_TILES = 8;

/**
 * État vide affiché quand la grille ne rend **aucun** produit.
 *
 * L'appelant le décrit : la grille ne décide **ni** du message, **ni** de
 * l'action.
 */
export interface ProductGridEmptyState {
  /** Silhouette illustrée. */
  readonly variant: PosEmptyStateVariant;
  /** Titre — **déjà traduit** par l'appelant. */
  readonly title: string;
  /** Description — **déjà traduite** par l'appelant. */
  readonly description?: string;
  /** Action **facultative** proposée au caissier. */
  readonly action?: ReactNode;
}

/** Propriétés de {@link ProductGrid}. */
export interface ProductGridProps {
  /** Produits de la page servie par le serveur. */
  readonly items: readonly PosProductTile[];
  /** Produit mis en évidence (scan récent), hors page éventuelle. */
  readonly highlighted: PosProductTile | null;
  /** `true` pendant la navigation : la grille affiche un squelette. */
  readonly loading?: boolean;
  /**
   * État vide affiché quand la grille est vide (`E6`).
   *
   * Absent, la grille affiche l'état vide **générique** (« aucun produit ne
   * correspond à cette recherche »).
   */
  readonly emptyState?: ProductGridEmptyState;
  /** Demande la sélection d'un produit. */
  readonly onSelect: (product: PosProductTile) => void;
}

/**
 * Grille produits.
 *
 * @param props Propriétés de la grille.
 * @returns La grille.
 */
export function ProductGrid({
  items,
  highlighted,
  loading = false,
  emptyState,
  onSelect,
}: ProductGridProps) {
  const t = useTranslations("pos");
  const isHighlightedInPage =
    highlighted !== null &&
    items.some((item) => item.id === highlighted.id);

  if (loading) {
    return (
      <ul
        aria-hidden="true"
        className="grid grid-cols-1 min-[460px]:grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4"
      >
        {Array.from({ length: SKELETON_TILES }, (_, index) => (
          <li key={index}>
            <Skeleton className="h-32 w-full sm:h-40" />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-2 sm:gap-3">
      <ul
        aria-label={t("grid.label")}
        className="grid grid-cols-1 min-[460px]:grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4"
      >
        {highlighted !== null && !isHighlightedInPage ? (
          <li className="min-w-0">
            <ProductTile
              product={highlighted}
              highlighted
              pinned
              onSelect={onSelect}
            />
          </li>
        ) : null}

        {items.map((product) => (
          <li key={product.id} className="min-w-0">
            <ProductTile
              product={product}
              highlighted={highlighted !== null && product.id === highlighted.id}
              pinned={false}
              onSelect={onSelect}
            />
          </li>
        ))}
      </ul>

      {items.length === 0 && highlighted === null ? (
        emptyState === undefined ? (
          <PosEmptyState variant="products" title={t("grid.empty")} />
        ) : (
          <PosEmptyState
            variant={emptyState.variant}
            title={emptyState.title}
            description={emptyState.description}
            action={emptyState.action}
          />
        )
      ) : null}
    </div>
  );
}
