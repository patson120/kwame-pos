"use client";

import { useId } from "react";
import type { ReactNode } from "react";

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
 * `CTX-08`) : le coût de rendu est celui d'une `div`.
 *
 * ## Les couleurs viennent des **jetons**
 *
 * Les dégradés lisent `--brand-emerald` et `--brand-amber` (`UI-03`) : la
 * palette de marque reste **inchangée**, et l'illustration suit le thème
 * **OLED** sans être réécrite.
 *
 * ## L'illustration est **décorative**
 *
 * Elle porte `aria-hidden="true"` : l'information utile est le **titre** et la
 * **description**, en texte. L'illustration ne double donc aucun message
 * (`NFR-07`).
 *
 * ## Une seule silhouette par situation
 *
 * Cinq variantes couvrent les listes du périmètre clients & admin : les
 * **clients**, la **recherche**, le **carnet de dettes**, les **dépenses** et
 * les **graphiques**. L'identifiant des dégradés est unique par instance
 * (`useId`) : plusieurs états vides peuvent coexister sur un même écran sans
 * collision d'`id` SVG.
 */

/** Variante de l'illustration d'état vide. */
export type IllustratedEmptyStateVariant =
  | "customers"
  | "search"
  | "debts"
  | "ledger"
  | "chart";

/** Propriétés du {@link IllustratedEmptyState}. */
export interface IllustratedEmptyStateProps {
  /** Titre de l'état vide — **déjà traduit** par l'appelant. */
  readonly title: string;
  /** Description de l'état vide — **déjà traduite** par l'appelant. */
  readonly description?: string;
  /** Silhouette illustrée. */
  readonly variant: IllustratedEmptyStateVariant;
  /** Action proposée — généralement un bouton. */
  readonly action?: ReactNode;
  /** Classes supplémentaires. */
  readonly className?: string;
}

/**
 * État vide illustré.
 *
 * @param props Propriétés de l'état vide.
 * @returns L'état vide.
 */
export function IllustratedEmptyState({
  title,
  description,
  variant,
  action,
  className,
}: IllustratedEmptyStateProps) {
  /*
   * Les identifiants de dégradé sont **assainis** : un `id` SVG ne doit
   * porter que des caractères sûrs (`[a-zA-Z0-9_-]`), et deux états vides
   * coexistant sur un même écran ne doivent jamais partager le même `id`.
   */
  const rawId = useId();
  const suffix = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const gradientId = `empty-surface-${suffix}`;
  const accentId = `empty-accent-${suffix}`;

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
            <stop offset="0%" style={{ stopColor: "rgb(var(--brand-emerald))" }} />
            <stop offset="100%" style={{ stopColor: "rgb(var(--brand-amber))" }} />
          </linearGradient>

          <linearGradient id={accentId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: "rgb(var(--brand-amber))" }} />
            <stop offset="100%" style={{ stopColor: "rgb(var(--brand-emerald))" }} />
          </linearGradient>
        </defs>

        {/* Ombre portée — l'illustration est posée sur une surface. */}
        <ellipse cx="80" cy="106" rx="46" ry="7" fill="rgb(15 23 42 / 0.14)" />

        {variant === "customers" ? (
          <>
            {/* Fiche client */}
            <rect x="46" y="18" width="68" height="84" rx="10" fill="#FFFFFF" />
            <rect
              x="46"
              y="18"
              width="68"
              height="84"
              rx="10"
              fill={`url(#${gradientId})`}
              opacity={0.16}
            />
            <circle cx="66" cy="42" r="13" fill={`url(#${gradientId})`} />
            <rect x="84" y="34" width="24" height="7" rx="3.5" fill="#94A3B8" />
            <rect x="84" y="46" width="16" height="6" rx="3" fill="#CBD5E1" />
            <rect x="58" y="66" width="44" height="7" rx="3.5" fill="#94A3B8" />
            <rect x="58" y="80" width="30" height="7" rx="3.5" fill="#CBD5E1" />
          </>
        ) : null}

        {variant === "search" ? (
          <>
            {/* Loupe */}
            <rect x="32" y="34" width="58" height="10" rx="5" fill="#CBD5E1" />
            <rect x="32" y="54" width="42" height="10" rx="5" fill="#CBD5E1" />
            <circle cx="96" cy="56" r="24" fill={`url(#${gradientId})`} opacity={0.9} />
            <circle cx="96" cy="56" r="14" fill="#FFFFFF" opacity={0.92} />
            <path
              d="m114 74 16 16"
              stroke="rgb(var(--brand-emerald))"
              strokeWidth="9"
              strokeLinecap="round"
            />
          </>
        ) : null}

        {variant === "debts" ? (
          <>
            {/* Carnet de dettes */}
            <rect x="44" y="20" width="72" height="84" rx="10" fill="#FFFFFF" />
            <rect x="44" y="20" width="72" height="84" rx="10" fill={`url(#${gradientId})`} opacity={0.14} />
            <rect x="58" y="36" width="44" height="8" rx="4" fill={`url(#${gradientId})`} />
            <rect x="58" y="54" width="30" height="7" rx="3.5" fill="#94A3B8" />
            <rect x="58" y="70" width="36" height="7" rx="3.5" fill="#94A3B8" />
            <circle cx="104" cy="86" r="13" fill={`url(#${accentId})`} />
          </>
        ) : null}

        {variant === "ledger" ? (
          <>
            {/* Registre de dépenses */}
            <rect x="38" y="30" width="84" height="70" rx="10" fill="#FFFFFF" />
            <rect x="38" y="30" width="84" height="70" rx="10" fill={`url(#${gradientId})`} opacity={0.12} />
            <rect x="52" y="46" width="34" height="8" rx="4" fill={`url(#${gradientId})`} />
            <rect x="52" y="62" width="26" height="7" rx="3.5" fill="#94A3B8" />
            <rect x="52" y="78" width="30" height="7" rx="3.5" fill="#CBD5E1" />
            <rect x="94" y="60" width="16" height="8" rx="4" fill={`url(#${accentId})`} />
          </>
        ) : null}

        {variant === "chart" ? (
          <>
            {/* Graphique vide */}
            <rect x="30" y="24" width="100" height="76" rx="10" fill="#FFFFFF" />
            <rect x="30" y="24" width="100" height="76" rx="10" fill={`url(#${gradientId})`} opacity={0.1} />
            <path
              d="M44 84h72"
              stroke="#CBD5E1"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M44 76 62 58l16 12 22-26 12 10"
              fill="none"
              style={{ stroke: "rgb(var(--brand-emerald))" }}
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="100" cy="44" r="7" fill={`url(#${accentId})`} />
          </>
        ) : null}
      </svg>

      <p className="type-heading text-foreground">{title}</p>

      {description === undefined ? null : (
        <p className="type-body text-muted-foreground">{description}</p>
      )}

      {action === undefined ? null : <div>{action}</div>}
    </div>
  );
}
