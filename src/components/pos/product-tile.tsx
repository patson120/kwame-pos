"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";

import { Amount } from "@/components/ui/amount";
import { resolvePosVisual } from "@/lib/pos-visuals";
import type { PosProductTile } from "@/lib/pos-types";
import type { StockLevel } from "@/lib/stock-level";
import { cn } from "@/lib/utils";

/**
 * Tuile produit de la grille du terminal — `FCT-302`, `CTX-08`, `RG-003`.
 *
 * ## Un rendu « claymorphic » **sans moteur 3D**
 *
 * `CTX-08` interdit tout moteur 3D temps réel et impose des assets 3D
 * **légers** (WebP). La tuile est donc :
 *
 * - une **surface claymorphic** CSS (rayon `rounded-card`, élévation
 *   `elev-1` du design system, sans liseré blanc interne) ;
 * - teintée par la **couleur de la catégorie** (`Category.color`) ;
 * - illustrée par le **visuel WebP** du produit (`Product.image3dUrl`) quand
 *   il en porte un ; à défaut, le **visuel générique** du terminal (sphère
 *   claymorphic WebP) est affiché en fond, avec l'**initiale** du produit
 *   par-dessus (`src/lib/pos-visuals.ts`).
 *
 * Aucun `filter`, aucun `backdrop-filter`, aucune ombre **animée** : le coût de
 * composition d'une tuile reste celui d'un `div` (60 FPS garantis sur
 * smartphone d'entrée de gamme).
 *
 * ## Le survol ne déplace **rien**
 *
 * La tuile ne se **translate** pas au survol : elle ne change que de
 * **bordure** et de **couleur** (`CDC v2.32` § 4.3, n° 7). Le déplacement au
 * survol est un artefact du neumorphisme daté.
 *
 * ## Le produit en rupture reste **visible**
 *
 * `RG-003` : le produit en rupture est **visuellement grisé** mais reste
 * présent dans la grille. Le grisé est rendu par l'opacité et la couleur
 * atténuée du texte — **pas** par un filtre CSS (`grayscale`), qui serait
 * coûteux sur des dizaines de tuiles (`CTX-08`).
 *
 * ## Le visuel et l'initiale sont **décoratifs**
 *
 * Les deux sont `aria-hidden` : l'information utile de la tuile est le **nom**
 * du produit (rendu tel que stocké, `I18N-04`), son **prix** (`RG-029`) et
 * son **état de stock** (`RG-003`), tous trois en texte.
 */

/** Emoji décoratif associé à chaque état de stock (`RG-003`). */
const STOCK_EMOJI: Readonly<Record<StockLevel, string>> = {
  "in-stock": "🟢",
  "low-stock": "🟡",
  "out-of-stock": "🔴",
};

/** Clé de traduction du libellé d'état de stock (namespace `pos`). */
const STOCK_LABEL_KEYS = {
  "in-stock": "stock.inStock",
  "low-stock": "stock.lowStock",
  "out-of-stock": "stock.outOfStock",
} as const satisfies Record<StockLevel, string>;

/** Propriétés de {@link ProductTile}. */
export interface ProductTileProps {
  /** Produit affiché. */
  readonly product: PosProductTile;
  /** `true` si le produit est mis en évidence (scan récent). */
  readonly highlighted: boolean;
  /** `true` si la tuile est épinglée en tête de grille (produit scanné). */
  readonly pinned: boolean;
  /** Demande la sélection du produit. */
  readonly onSelect: (product: PosProductTile) => void;
}

/**
 * Tuile produit de la grille.
 *
 * @param props Propriétés de la tuile.
 * @returns La tuile.
 */
export function ProductTile({
  product,
  highlighted,
  pinned,
  onSelect,
}: ProductTileProps) {
  const t = useTranslations("pos");
  const isOutOfStock = product.stockLevel === "out-of-stock";
  const initial = Array.from(product.name)[0]?.toUpperCase() ?? "";
  const hasOwnVisual = product.image3dUrl !== null;
  const visualUrl = resolvePosVisual(product.image3dUrl);

  return (
    <button
      type="button"
      onClick={() => {
        onSelect(product);
      }}
      aria-current={highlighted ? "true" : undefined}
      className={cn(
        "relative flex min-h-touch w-full flex-col gap-1.5 overflow-hidden rounded-card",
        "border border-border-subtle bg-surface-1 p-2 text-left shadow-elev-1 sm:gap-2 sm:p-3",
        "transition-colors duration-fast ease-clay",
        "enabled:hover:border-border enabled:active:border-border-strong",
        highlighted && "border-ring ring-2 ring-ring",
        isOutOfStock && "opacity-70",
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.12]"
        style={{ backgroundColor: product.categoryColor }}
      />

      <span className="relative flex items-center gap-2 sm:gap-3">
        <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-control border border-border-subtle bg-surface-2 sm:size-14">
          {hasOwnVisual ? (
            <Image
              src={visualUrl}
              alt=""
              width={56}
              height={56}
              className="size-12 object-cover sm:size-14"
            />
          ) : (
            <>
              {/*
                Visuel générique claymorphic (WebP) : il donne à la tuile son
                relief « 3D » même quand le produit n'a pas d'illustration
                propre (`FCT-302`, `CTX-08`). Il reste décoratif : l'initiale
                du produit est le repère lisible.
              */}
              <Image
                src={visualUrl}
                alt=""
                width={56}
                height={56}
                aria-hidden="true"
                className="absolute inset-0 size-12 object-cover opacity-30 sm:size-14"
              />
              <span
                aria-hidden="true"
                className="relative type-title text-foreground"
              >
                {initial}
              </span>
            </>
          )}
        </span>

        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 type-body font-medium text-foreground">
            {product.name}
          </span>
          <span className="truncate type-caption text-muted-foreground">
            {product.categoryLabel}
          </span>
        </span>
      </span>

      {/*
        La ligne du **prix** et de l'**état de stock** se **replie** quand la
        tuile est étroite : le badge passe alors sous le prix au lieu d'être
        rogné par la tuile (`NFR-07`). Aucun texte n'est jamais coupé.
      */}
      <span className="relative flex min-w-0 flex-wrap items-end justify-between gap-x-2 gap-y-1">
        <Amount
          value={product.sellPrice}
          size="title"
          className="text-foreground"
        />

        <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-pill border border-border-subtle bg-surface-2 px-1.5 py-0.5 type-caption font-semibold uppercase tracking-wide text-foreground sm:px-2 sm:py-1">
          <span aria-hidden="true" className="shrink-0">
            {STOCK_EMOJI[product.stockLevel]}
          </span>
          {t(STOCK_LABEL_KEYS[product.stockLevel])}
        </span>
      </span>

      {pinned ? (
        <span className="relative inline-flex w-fit items-center rounded-pill bg-primary px-1.5 py-0.5 type-caption font-semibold uppercase tracking-wide text-primary-foreground sm:px-2 sm:py-1">
          {t("scan.resultTitle")}
        </span>
      ) : null}
    </button>
  );
}
