"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";

import { resolvePosVisual } from "@/lib/pos-visuals";
import type { PosCategoryOption } from "@/lib/pos-types";
import { cn } from "@/lib/utils";

/**
 * Filtre par catégories de la grille du terminal — `FCT-302`, `I18N-04`.
 *
 * ## Les catégories sont **colorées**
 *
 * Chaque puce porte la **couleur de la catégorie** (`Category.color`) : c'est
 * le repère visuel qui permet au caissier de retrouver une famille de
 * produits d'un coup d'œil, sans lire le libellé. La couleur est reprise
 * **à l'identique** sur la tuile produit : le lien entre la puce et la tuile
 * est donc immédiat.
 *
 * Si la catégorie dispose d'un **visuel 3D** (`Category.image3dUrl`, en
 * **WebP** — `UI-01`, `CTX-08`), la puce affiche ce visuel **en plus** de sa
 * couleur : le filtre est alors « 3D » au sens de `FCT-302`. À défaut, la
 * pastille de couleur fait office de repère.
 *
 * ## Le libellé est **traduit**, le nom du produit ne l'est pas
 *
 * `I18N-04` : le libellé de catégorie suit la langue active (il est résolu
 * côté serveur), tandis que le nom du produit reste **tel que stocké**.
 *
 * ## Accessibilité — `NFR-07`
 *
 * - chaque puce est un bouton de **48 × 48 px minimum** : la **hauteur**
 *   (`min-h-touch`) comme la **largeur** (`min-w-touch`) sont garanties par
 *   l'échelle tactile du design system — une pastille de 20 px de large se
 *   rate en boutique ;
 * - l'état actif est porté par `aria-pressed` (et non par la seule couleur) ;
 * - la pastille de couleur est **décorative** (`aria-hidden`) : l'information
 *   est portée par le libellé textuel.
 */

/** Propriétés de {@link CategoryFilter}. */
export interface CategoryFilterProps {
  /** Catégories proposées par le filtre. */
  readonly categories: readonly PosCategoryOption[];
  /** Catégorie active (`null` = aucune). */
  readonly selectedId: string | null;
  /** Demande le changement de catégorie. */
  readonly onSelect: (categoryId: string | null) => void;
}

/**
 * Filtre par catégories.
 *
 * @param props Propriétés du filtre.
 * @returns La barre de filtres.
 */
export function CategoryFilter({
  categories,
  selectedId,
  onSelect,
}: CategoryFilterProps) {
  const t = useTranslations("pos");

  return (
    <div
      role="group"
      aria-label={t("categories.label")}
      className="flex min-w-0 gap-2 overflow-x-auto pb-1"
    >
      <button
        type="button"
        aria-pressed={selectedId === null}
        onClick={() => {
          onSelect(null);
        }}
        className={cn(
          "inline-flex min-h-touch min-w-touch shrink-0 items-center gap-2 rounded-pill border px-3 sm:px-4",
          "type-body font-medium transition-colors duration-fast ease-clay",
          selectedId === null
            ? "border-transparent bg-primary text-primary-foreground"
            : "border-border-subtle bg-surface-1 text-foreground enabled:hover:bg-surface-2",
        )}
      >
        {t("categories.all")}
      </button>

      {categories.map((category) => {
        const isActive = selectedId === category.id;

        return (
          <button
            key={category.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => {
              onSelect(isActive ? null : category.id);
            }}
            className={cn(
              "inline-flex min-h-touch min-w-touch shrink-0 items-center gap-2 rounded-pill border px-3 sm:px-4",
              "type-body font-medium transition-colors duration-fast ease-clay",
              isActive
                ? "border-transparent bg-primary text-primary-foreground"
                : "border-border-subtle bg-surface-1 text-foreground enabled:hover:bg-surface-2",
            )}
          >
            {category.image3dUrl === null ? (
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-full"
                style={{ backgroundColor: category.color }}
              />
            ) : (
              /*
                Visuel 3D de la catégorie (`Category.image3dUrl`), en **WebP**
                (`UI-01`, `CTX-08`). Il est décoratif : l'information est
                portée par le libellé textuel.
              */
              <Image
                src={resolvePosVisual(category.image3dUrl)}
                alt=""
                aria-hidden="true"
                width={24}
                height={24}
                className="size-5 shrink-0 rounded-control object-cover sm:size-6"
              />
            )}
            {category.label}
          </button>
        );
      })}
    </div>
  );
}
