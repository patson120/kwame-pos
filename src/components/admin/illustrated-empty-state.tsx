"use client";

import { useId } from "react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * **État vide illustré** des écrans d'**administration** — `CDC v2.32` § 4.3,
 * « Patterns d'interface » (pattern **état vide illustré**).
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
 * ## Deux silhouettes, deux situations
 *
 * | Variante | Situation |
 * | :--- | :--- |
 * | `employees` | la liste des employés est vide (`/admin/users`) |
 * | `permissions` | la matrice ou son journal ne portent aucune ligne (`/admin/roles`) |
 * | `registers` | la console des caisses ne porte aucune caisse (`/admin/registers`) |
 *
 * ## L'illustration est **décorative**
 *
 * Elle porte `aria-hidden="true"` : l'information utile est le **titre** et la
 * **description**, en texte. L'illustration ne double donc aucun message
 * (`NFR-07`).
 */

/** Variante de l'illustration d'état vide. */
export type AdminEmptyStateVariant =
  | "employees"
  | "permissions"
  | "registers";

/** Propriétés du {@link AdminEmptyState}. */
export interface AdminEmptyStateProps {
  /** Titre de l'état vide — **déjà traduit** par l'appelant. */
  readonly title: string;
  /** Description de l'état vide — **déjà traduite** par l'appelant. */
  readonly description?: string;
  /** Silhouette illustrée. */
  readonly variant: AdminEmptyStateVariant;
  /** Action proposée — généralement un bouton. */
  readonly action?: ReactNode;
  /** Classes supplémentaires. */
  readonly className?: string;
}

/**
 * État vide illustré des écrans d'administration.
 *
 * @param props Propriétés de l'état vide.
 * @returns L'état vide.
 */
export function AdminEmptyState({
  title,
  description,
  variant,
  action,
  className,
}: AdminEmptyStateProps) {
  /*
   * Les identifiants de dégradé sont **assainis** : un `id` SVG ne doit
   * porter que des caractères sûrs (`[a-zA-Z0-9_-]`), et deux états vides
   * coexistant sur un même écran ne doivent jamais partager le même `id`.
   */
  const rawId = useId();
  const suffix = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const gradientId = `admin-empty-surface-${suffix}`;
  const accentId = `admin-empty-accent-${suffix}`;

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

        {variant === "employees" ? (
          <>
            {/* Fiche employé */}
            <rect x="44" y="20" width="72" height="82" rx="10" fill="#FFFFFF" />
            <rect
              x="44"
              y="20"
              width="72"
              height="82"
              rx="10"
              fill={`url(#${gradientId})`}
              opacity={0.14}
            />
            <circle cx="80" cy="46" r="16" fill={`url(#${gradientId})`} />
            <rect x="56" y="70" width="48" height="8" rx="4" fill="#94A3B8" />
            <rect x="68" y="84" width="24" height="7" rx="3.5" fill="#CBD5E1" />
            <circle cx="108" cy="34" r="11" fill={`url(#${accentId})`} />
          </>
        ) : null}

        {variant === "registers" ? (
          <>
            {/* Caisse — tiroir, affiche et clavier */}
            <rect x="46" y="30" width="68" height="70" rx="10" fill="#FFFFFF" />
            <rect
              x="46"
              y="30"
              width="68"
              height="70"
              rx="10"
              fill={`url(#${gradientId})`}
              opacity={0.12}
            />
            <rect x="58" y="20" width="44" height="24" rx="6" fill="#94A3B8" />
            <rect
              x="58"
              y="20"
              width="44"
              height="24"
              rx="6"
              fill={`url(#${accentId})`}
              opacity={0.35}
            />
            <rect x="58" y="54" width="20" height="14" rx="4" fill="#CBD5E1" />
            <rect x="82" y="54" width="20" height="14" rx="4" fill="#CBD5E1" />
            <rect x="58" y="74" width="20" height="14" rx="4" fill="#CBD5E1" />
            <rect x="82" y="74" width="20" height="14" rx="4" fill="#CBD5E1" />
            <circle cx="112" cy="34" r="12" fill={`url(#${accentId})`} />
          </>
        ) : null}

        {variant === "permissions" ? (
          <>
            {/* Matrice des permissions */}
            <rect x="30" y="26" width="100" height="70" rx="10" fill="#FFFFFF" />
            <rect
              x="30"
              y="26"
              width="100"
              height="70"
              rx="10"
              fill={`url(#${gradientId})`}
              opacity={0.12}
            />
            <rect x="44" y="40" width="28" height="7" rx="3.5" fill="#94A3B8" />
            <rect x="44" y="56" width="28" height="7" rx="3.5" fill="#CBD5E1" />
            <rect x="44" y="72" width="28" height="7" rx="3.5" fill="#CBD5E1" />
            <rect x="88" y="38" width="14" height="14" rx="4" fill={`url(#${gradientId})`} />
            <rect x="108" y="54" width="14" height="14" rx="4" fill="#CBD5E1" />
            <rect x="88" y="70" width="14" height="14" rx="4" fill="#CBD5E1" />
            <circle cx="112" cy="86" r="14" fill={`url(#${accentId})`} />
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
