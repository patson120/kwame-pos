"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * **État vide illustré** des écrans stock — `CDC v2.32` § 4.3, « Patterns
 * d'interface » (pattern **état vide illustré**).
 *
 * ## Une illustration **SVG inline**, pas un fichier WebP
 *
 * Le CDC réserve le **WebP** aux **visuels 3D in-app** (`UI-01`) : l'état vide
 * est donc rendu en **SVG inline** — dégradés doux, ombre portée, palette de
 * marque (`UI-03`). Aucun fichier n'est chargé, aucun moteur 3D n'est lancé
 * (`UI-02`, `CTX-08`) : le coût de rendu est celui d'une `div`.
 *
 * ## L'illustration est **décorative**
 *
 * Elle porte `aria-hidden="true"` : l'information utile est le **titre** et la
 * **description**, en texte. L'illustration ne double donc aucun message
 * (`NFR-07`).
 *
 * ## Une seule silhouette par situation
 *
 * Cinq variantes couvrent les listes du périmètre stock : le **catalogue**
 * (produits), l'**historique** (mouvements), les **fournisseurs**, les **bons
 * de commande** et les **dettes**. Les identifiants de dégradé sont uniques
 * par instance (`useId`) : plusieurs états vides peuvent coexister sur un même
 * écran sans collision d'`id` SVG.
 */

/** Variante de l'illustration d'état vide. */
export type InventoryEmptyStateVariant =
  | "products"
  | "movements"
  | "suppliers"
  | "orders"
  | "debts"
  | "batches";

/** Propriétés du {@link InventoryEmptyState}. */
export interface InventoryEmptyStateProps {
  /** Titre de l'état vide — **déjà traduit** par l'appelant. */
  readonly title: string;
  /** Description de l'état vide — **déjà traduite** par l'appelant. */
  readonly description?: string;
  /** Silhouette illustrée. */
  readonly variant: InventoryEmptyStateVariant;
  /** Classes supplémentaires de l'état vide. */
  readonly className?: string;
}

/**
 * État vide illustré.
 *
 * @param props Propriétés de l'état vide.
 * @returns L'état vide.
 */
export function InventoryEmptyState({
  title,
  description,
  variant,
  className,
}: InventoryEmptyStateProps) {
  /*
   * Les identifiants de dégradé sont **assainis** : un `id` SVG ne doit
   * porter que des caractères sûrs (`[a-zA-Z0-9_-]`), et deux états vides
   * coexistant sur un même écran ne doivent jamais partager le même `id`.
   */
  const rawId = useId();
  const suffix = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const gradientId = `inventory-empty-surface-${suffix}`;
  const accentId = `inventory-empty-accent-${suffix}`;

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-card border border-border-subtle",
        "bg-surface-sunken px-6 py-8 text-center",
        className,
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 160 120"
        className="h-28 w-40"
        role="presentation"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="100%" stopColor="#0F766E" />
          </linearGradient>

          <linearGradient id={accentId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>

        {/* Ombre portée — l'illustration est posée sur une surface. */}
        <ellipse cx="80" cy="106" rx="46" ry="7" fill="#0F172A" opacity="0.12" />

        {variant === "products" ? (
          <>
            {/* Carton ouvert, vide. */}
            <path
              d="M40 54h80v46a6 6 0 0 1-6 6H46a6 6 0 0 1-6-6Z"
              fill={`url(#${gradientId})`}
            />
            <path d="M40 54 26 36h108L120 54Z" fill="#0F766E" opacity="0.9" />
            <path
              d="M58 66h44v26H58z"
              fill="#FFFFFF"
              opacity="0.85"
            />
          </>
        ) : null}

        {variant === "movements" ? (
          <>
            {/* Grand livre des mouvements. */}
            <rect x="44" y="20" width="72" height="84" rx="10" fill="#FFFFFF" />
            <rect
              x="44"
              y="20"
              width="72"
              height="84"
              rx="10"
              fill={`url(#${gradientId})`}
              opacity="0.14"
            />
            <rect x="58" y="38" width="44" height="8" rx="4" fill={`url(#${gradientId})`} />
            <rect x="58" y="58" width="30" height="7" rx="3.5" fill="#94A3B8" />
            <rect x="58" y="76" width="36" height="7" rx="3.5" fill="#94A3B8" />
            <circle cx="102" cy="88" r="12" fill={`url(#${accentId})`} />
          </>
        ) : null}

        {variant === "suppliers" ? (
          <>
            {/* Camion de livraison. */}
            <rect x="30" y="48" width="62" height="38" rx="8" fill={`url(#${gradientId})`} />
            <path d="M92 60h20l16 16v10H92Z" fill="#0F766E" />
            <rect x="36" y="56" width="26" height="18" rx="4" fill="#FFFFFF" opacity="0.8" />
            <circle cx="54" cy="90" r="11" fill="#27272A" />
            <circle cx="54" cy="90" r="4" fill="#E2E8F0" />
            <circle cx="112" cy="90" r="11" fill="#27272A" />
            <circle cx="112" cy="90" r="4" fill="#E2E8F0" />
          </>
        ) : null}

        {variant === "orders" ? (
          <>
            {/* Bon de commande. */}
            <rect x="46" y="22" width="68" height="82" rx="10" fill="#FFFFFF" />
            <rect
              x="46"
              y="22"
              width="68"
              height="82"
              rx="10"
              fill={`url(#${gradientId})`}
              opacity="0.14"
            />
            <rect x="66" y="14" width="28" height="16" rx="6" fill={`url(#${accentId})`} />
            <rect x="58" y="46" width="44" height="7" rx="3.5" fill={`url(#${gradientId})`} />
            <rect x="58" y="64" width="30" height="7" rx="3.5" fill="#94A3B8" />
            <rect x="58" y="82" width="36" height="7" rx="3.5" fill="#94A3B8" />
          </>
        ) : null}

        {variant === "debts" ? (
          <>
            {/* Coffre-fort — la dette fournisseurs. */}
            <rect x="36" y="34" width="88" height="64" rx="12" fill={`url(#${gradientId})`} />
            <rect
              x="48"
              y="48"
              width="64"
              height="36"
              rx="8"
              fill="#FFFFFF"
              opacity="0.88"
            />
            <circle cx="80" cy="66" r="10" fill={`url(#${accentId})`} />
            <rect x="76" y="72" width="8" height="12" rx="4" fill={`url(#${accentId})`} />
          </>
        ) : null}

        {variant === "batches" ? (
          <>
            {/* Calendrier de péremption. */}
            <rect x="34" y="28" width="92" height="74" rx="12" fill="#FFFFFF" />
            <rect
              x="34"
              y="28"
              width="92"
              height="74"
              rx="12"
              fill={`url(#${gradientId})`}
              opacity="0.12"
            />
            <rect x="34" y="28" width="92" height="20" rx="10" fill={`url(#${gradientId})`} />
            <rect x="54" y="20" width="8" height="18" rx="4" fill={`url(#${accentId})`} />
            <rect x="98" y="20" width="8" height="18" rx="4" fill={`url(#${accentId})`} />
            <circle cx="80" cy="70" r="18" fill={`url(#${accentId})`} />
            <path
              d="M80 58v13l9 6"
              stroke="#7C2D12"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
          </>
        ) : null}
      </svg>

      <p className="type-heading text-foreground">{title}</p>

      {description === undefined ? null : (
        <p className="type-body text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
