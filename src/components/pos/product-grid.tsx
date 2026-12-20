"use client";

import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";
import type { PosProductTile } from "@/lib/pos-types";

import { PosEmptyState } from "./pos-empty-state";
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
 */

/** Nombre de tuiles de squelette rendues pendant le chargement. */
const SKELETON_TILES = 8;

/** Propriétés de {@link ProductGrid}. */
export interface ProductGridProps {
  /** Produits de la page servie par le serveur. */
  readonly items: readonly PosProductTile[];
  /** Produit mis en évidence (scan récent), hors page éventuelle. */
  readonly highlighted: PosProductTile | null;
  /** `true` pendant la navigation : la grille affiche un squelette. */
  readonly loading?: boolean;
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
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
      >
        {Array.from({ length: SKELETON_TILES }, (_, index) => (
          <li key={index}>
            <Skeleton className="h-40 w-full" />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul
        aria-label={t("grid.label")}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
      >
        {highlighted !== null && !isHighlightedInPage ? (
          <li>
            <ProductTile
              product={highlighted}
              highlighted
              pinned
              onSelect={onSelect}
            />
          </li>
        ) : null}

        {items.map((product) => (
          <li key={product.id}>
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
        <PosEmptyState variant="products" title={t("grid.empty")} />
      ) : null}
    </div>
  );
}
