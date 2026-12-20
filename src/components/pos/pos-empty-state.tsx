"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * **État vide illustré** — `CDC v2.32` § 4.3, « Patterns d'interface »
 * (pattern **état vide illustré**).
 *
 * ## Une illustration **SVG inline**, pas un fichier WebP
 *
 * Le CDC réserve le **WebP** aux **visuels 3D in-app** (`UI-01`) : l'état vide
 * est donc rendu en **SVG inline** — dégradés doux, ombre portée, palette de
 * marque. Aucun fichier n'est chargé, aucun moteur 3D n'est lancé (`UI-02`,
 * `CTX-08`) : le coût de rendu est celui d'une `div` (`CTX-08`).
 *
 * ## L'illustration est **décorative**
 *
 * Elle porte `aria-hidden="true"` : l'information utile est le **titre** et la
 * **description**, en texte. L'illustration ne double donc aucun message
 * (`NFR-07`).
 *
 * ## Une seule silhouette par situation
 *
 * Quatre variantes couvrent les listes du périmètre caisse : les **produits**
 * (grille du terminal), le **panier**, la **liste** (remboursements, shifts) et
 * la **recherche** (résultat vide). L'identifiant des dégradés est unique par
 * instance (`useId`) : plusieurs états vides peuvent coexister sur un même
 * écran sans collision d'`id` SVG.
 */

/** Variante de l'illustration d'état vide. */
export type PosEmptyStateVariant = "products" | "cart" | "list" | "search";

/** Propriétés du {@link PosEmptyState}. */
export interface PosEmptyStateProps {
  /** Titre de l'état vide — **déjà traduit** par l'appelant. */
  readonly title: string;
  /** Description de l'état vide — **déjà traduite** par l'appelant. */
  readonly description?: string;
  /** Silhouette illustrée. */
  readonly variant: PosEmptyStateVariant;
  /** Classes supplémentaires de l'état vide. */
  readonly className?: string;
}

/**
 * État vide illustré.
 *
 * @param props Propriétés de l'état vide.
 * @returns L'état vide.
 */
export function PosEmptyState({
  title,
  description,
  variant,
  className,
}: PosEmptyStateProps) {
  /*
   * Les identifiants de dégradé sont **assainis** : un `id` SVG ne doit
   * porter que des caractères sûrs (`[a-zA-Z0-9_-]`), et deux états vides
   * coexistant sur un même écran ne doivent jamais partager le même `id`.
   */
  const rawId = useId();
  const suffix = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const gradientId = `pos-empty-surface-${suffix}`;
  const accentId = `pos-empty-accent-${suffix}`;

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
            {/* Carton ouvert */}
            <path d="M40 54h80v46a6 6 0 0 1-6 6H46a6 6 0 0 1-6-6Z" fill={`url(#${gradientId})`} />
            <path d="M40 54 26 36h108L120 54Z" fill="#0F766E" opacity="0.9" />
            <rect x="66" y="70" width="28" height="22" rx="6" fill={`url(#${accentId})`} />
          </>
        ) : null}

        {variant === "cart" ? (
          <>
            {/* Panier */}
            <path
              d="M44 52h72l-9 46a8 8 0 0 1-8 7H61a8 8 0 0 1-8-7Z"
              fill={`url(#${gradientId})`}
            />
            <path
              d="M58 52c0-14 10-24 22-24s22 10 22 24"
              fill="none"
              stroke="#0F766E"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d="M52 74h56M55 90h50"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.55"
            />
          </>
        ) : null}

        {variant === "list" ? (
          <>
            {/* Feuille de liste */}
            <rect x="44" y="20" width="72" height="84" rx="10" fill="#FFFFFF" />
            <rect x="44" y="20" width="72" height="84" rx="10" fill={`url(#${gradientId})`} opacity="0.14" />
            <rect x="58" y="40" width="44" height="8" rx="4" fill={`url(#${gradientId})`} />
            <rect x="58" y="58" width="30" height="7" rx="3.5" fill="#94A3B8" />
            <rect x="58" y="74" width="36" height="7" rx="3.5" fill="#94A3B8" />
            <circle cx="102" cy="86" r="12" fill={`url(#${accentId})`} />
          </>
        ) : null}

        {variant === "search" ? (
          <>
            {/* Loupe */}
            <rect x="32" y="34" width="58" height="10" rx="5" fill="#CBD5E1" />
            <rect x="32" y="54" width="42" height="10" rx="5" fill="#CBD5E1" />
            <circle cx="96" cy="56" r="24" fill={`url(#${gradientId})`} opacity="0.9" />
            <circle cx="96" cy="56" r="14" fill="#FFFFFF" opacity="0.9" />
            <path
              d="m114 74 16 16"
              stroke="#0F766E"
              strokeWidth="9"
              strokeLinecap="round"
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
