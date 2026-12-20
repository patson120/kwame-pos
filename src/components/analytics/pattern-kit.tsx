import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * **Kit de patterns d'interface** des écrans **clients & admin** — `CDC v2.32`
 * § 4.3, « Patterns d'interface ».
 *
 * ## Ce que le kit porte
 *
 * | Pattern | Composant |
 * | :--- | :--- |
 * | **tuile KPI** (indicateur + sparkline) | {@link KpiTile} · {@link Sparkline} |
 * | **squelette** de chargement | {@link SkeletonRows} |
 *
 * L'**état vide illustré** vit dans un module propre
 * (`illustrated-empty-state.tsx`) : il a besoin d'un `useId` — les `id` de
 * dégradé SVG doivent être uniques — et il est donc un composant **client**.
 *
 * ## Où vit le kit, et pourquoi
 *
 * Le dépôt de l'agent `p4-client` couvre `src/components/{customers,expenses,
 * settings,analytics,audit}/**` : le kit est donc logé dans le dossier
 * **`analytics`**, seul dossier **partagé** du dépôt (les quatre autres sont
 *.attachés à un écran). Il est **agnostique** : il ne connaît ni le métier,
 * ni la base, ni les traductions — chaque libellé lui est **passé** par
 * l'appelant, déjà traduit (`I18N-03`).
 *
 * ## Les règles appliquées
 *
 * - **plans de surfaces** : la tuile est un `Card` (plan 1, bordure
 *   `border-subtle`, élévation `elev-1`) — jamais un aplat posé sur le fond ;
 * - **typographie** : les six rôles `type-*` (`§ 4.3` n° 4) ; aucun `text-*`
 *   n'est employé ici, pour que la taille ne puisse pas être désaccordée ;
 * - **chiffres tabulaires** : les valeurs numériques portent `tabular-nums` —
 *   une tuile qui change de valeur ne doit pas **sauter** (`UI-04`) ;
 * - **états** : le survol ne déplace rien et ne change pas d'ombre — la tuile
 *   est une **surface**, pas un bouton (`§ 4.3` n° 6 et 7) ;
 * - **accessibilité** : la sparkline porte un `role="img"` et un libellé
 *   **réel** — elle ne double jamais une information déjà portée par le texte
 *   (`NFR-07`).
 */

/**
 * Tonalité d'une tuile KPI — la couleur **redouble** l'information, elle ne
 * la porte jamais seule (`NFR-07`).
 */
export type KpiTone = "primary" | "warning" | "destructive" | "neutral";

/**
 * Couleur de trait d'une tonalité — **jetons du design system** uniquement.
 *
 * @param tone Tonalité de la tuile.
 * @returns La couleur CSS du trait.
 */
function toneColor(tone: KpiTone): string {
  if (tone === "warning") {
    return "hsl(var(--warning))";
  }

  if (tone === "destructive") {
    return "hsl(var(--destructive))";
  }

  if (tone === "neutral") {
    return "hsl(var(--muted-foreground))";
  }

  return "hsl(var(--primary))";
}

/** Largeur du repère de la sparkline (unités SVG). */
const SPARK_WIDTH = 100;

/** Hauteur du repère de la sparkline (unités SVG). */
const SPARK_HEIGHT = 28;

/** Marge intérieure du repère de la sparkline (unités SVG). */
const SPARK_PADDING = 2;

/** Propriétés de la {@link Sparkline}. */
interface SparklineProps {
  /** Série de valeurs — l'ordre est celui de l'axe temporel. */
  readonly points: readonly number[];
  /** Libellé accessible du graphique. */
  readonly label: string;
  /** Tonalité du trait. */
  readonly tone?: KpiTone;
  /** Classes supplémentaires. */
  readonly className?: string;
}

/**
 * **Sparkline** — micro-courbe d'évolution d'un indicateur.
 *
 * ## Ce qu'elle est
 *
 * Une courbe **sans axe, sans grille et sans étiquette** : elle donne la
 * **forme** d'une tendance, pas les chiffres. Les chiffres sont dans la tuile,
 * en `tabular-nums`.
 *
 * ## Elle ne déforme pas la donnée
 *
 * L'échelle est **relative** à la série (minimum et maximum de la série) :
 * une série plate est donc rendue **plate**, et non aplatie contre le bas du
 * repère — ce qui donnerait une fausse impression de chute.
 *
 * @param props Propriétés de la sparkline.
 * @returns La sparkline.
 */
function Sparkline({
  points,
  label,
  tone = "primary",
  className,
}: SparklineProps) {
  if (points.length === 0) {
    return null;
  }

  const minimum = Math.min(...points);
  const maximum = Math.max(...points);
  const span = maximum - minimum;

  const step =
    points.length > 1 ? (SPARK_WIDTH - 2 * SPARK_PADDING) / (points.length - 1) : 0;

  const coordinates = points.map((point, index) => {
    const x = SPARK_PADDING + index * step;
    const ratio = span === 0 ? 0.5 : (point - minimum) / span;
    const y =
      SPARK_PADDING + (1 - ratio) * (SPARK_HEIGHT - 2 * SPARK_PADDING);

    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });

  const line = coordinates.join(" ");
  const area = `0,${String(SPARK_HEIGHT)} ${line} ${String(SPARK_WIDTH)},${String(SPARK_HEIGHT)}`;
  const color = toneColor(tone);

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${String(SPARK_WIDTH)} ${String(SPARK_HEIGHT)}`}
      preserveAspectRatio="none"
      className={cn("h-8 w-full", className)}
    >
      <polygon points={area} style={{ fill: color }} opacity={0.12} />
      <polyline
        points={line}
        fill="none"
        style={{ stroke: color }}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Propriétés de la {@link KpiTile}. */
export interface KpiTileProps {
  /** Libellé de l'indicateur — **déjà traduit** par l'appelant. */
  readonly label: string;
  /** Valeur affichée (montant, nombre, ou contenu JSX). */
  readonly value: ReactNode;
  /** Précision sous la valeur — **déjà traduite** par l'appelant. */
  readonly hint?: string;
  /** Tonalité de la tuile. */
  readonly tone?: KpiTone;
  /** Série de la sparkline (absente ⇒ pas de sparkline). */
  readonly sparkline?: readonly number[];
  /** Libellé accessible de la sparkline — **déjà traduit**. */
  readonly sparklineLabel?: string;
  /** Classes supplémentaires. */
  readonly className?: string;
}

/**
 * **Tuile KPI** — indicateur clé d'un écran.
 *
 * ## Ce que la tuile porte
 *
 * 1. un **libellé** (rôle `type-label`, atténué) ;
 * 2. une **valeur** (rôle `type-title`, chiffres tabulaires) ;
 * 3. une **sparkline** — la forme de la tendance ;
 * 4. une **précision** (rôle `type-caption`) — le contexte qui rend la
 *    valeur vérifiable.
 *
 * ## Ce qu'elle ne porte pas
 *
 * Elle n'est **pas** cliquable : une tuile est une **surface d'information**,
 * jamais un bouton. Aucun `hover:` ne la touche, aucun `transform` ne la
 * déplace — le survol ne change pas de plan (`§ 4.3` n° 3 et 7).
 *
 * @param props Propriétés de la tuile.
 * @returns La tuile.
 */
export function KpiTile({
  label,
  value,
  hint,
  tone = "primary",
  sparkline,
  sparklineLabel,
  className,
}: KpiTileProps) {
  return (
    <Card className={cn("flex flex-col gap-2 p-4", className)}>
      <p className="type-label text-muted-foreground">{label}</p>

      <p className="type-title text-foreground">{value}</p>

      {sparkline === undefined ? null : (
        <Sparkline
          points={sparkline}
          label={sparklineLabel ?? label}
          tone={tone}
        />
      )}

      {hint === undefined ? null : (
        <p className="type-caption tabular-nums text-muted-foreground">{hint}</p>
      )}
    </Card>
  );
}

/** Propriétés du {@link SkeletonRows}. */
export interface SkeletonRowsProps {
  /** Nombre de lignes squelettes. */
  readonly rows?: number;
  /** Classes supplémentaires. */
  readonly className?: string;
}

/**
 * **Squelette de chargement** — la forme de la donnée qui arrive.
 *
 * Le squelette est une **surface enfoncée** (`surface-sunken`) : il occupe le
 * plan du creux, pas celui de l'élément. Sa respiration est bornée par le
 * design system (`--dur-slow`) et arrêtée sous `prefers-reduced-motion`.
 *
 * @param props Propriétés du squelette.
 * @returns Le squelette.
 */
export function SkeletonRows({ rows = 4, className }: SkeletonRowsProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("flex flex-col gap-3", className)}
    >
      {Array.from({ length: rows }, (_unused, index) => (
        <div
          key={index}
          className="flex items-center gap-3 rounded-card border border-border-subtle bg-surface-1 p-4"
        >
          <Skeleton className="size-10 shrink-0 rounded-control" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}
