import { cn } from "@/lib/utils";

/**
 * **Tuile KPI** — `CDC v2.32` § 4.3, « Patterns d'interface » (pattern
 * **tuile KPI**).
 *
 * ## Un chiffre **de premier plan**, pas une carte de plus
 *
 * La tuile porte trois informations, dans cet ordre : le **chiffre** (rôle
 * `title`, chiffres **tabulaires**), le **libellé** (rôle `label`, atténué) et
 * l'**indication** (rôle `caption`, plus discrète encore). L'ordre de lecture
 * suit donc la hiérarchie du design system (§ 6.6 de l'audit de design) : on
 * voit le chiffre avant son unité.
 *
 * ## Elle est **plate**, comme une carte
 *
 * La tuile vit sur `surface-1`, se distingue par sa **bordure** de 1 px et
 * porte `elev-1` : elle applique le même plan de surfaces que le reste de
 * l'écran (§ 4.3, n° 1 et 3). Elle **n'est pas** cliquable : un indicateur
 * n'invite à aucune action, donc elle ne crée **aucune** cible tactile et la
 * garantie des 48 px reste intacte (`NFR-07`).
 *
 * ## Les montants sont **tabulaires**
 *
 * La valeur est rendue en chiffres tabulaires (`text-amount`) : deux tuiles
 * côte à côte alignent leurs colonnes, et la mise à jour d'un chiffre ne
 * décale pas la mise en page (`UI-04`).
 */

/** Tonalité de la tuile KPI. */
export type PosKpiTone = "default" | "success" | "warning";

/** Propriétés du {@link PosKpiTile}. */
export interface PosKpiTileProps {
  /** Libellé de l'indicateur — **déjà traduit** par l'appelant. */
  readonly label: string;
  /** Valeur affichée — **déjà mise en forme** par l'appelant. */
  readonly value: string;
  /** Indication de contexte — **déjà traduite** par l'appelant. */
  readonly hint?: string;
  /** Tonalité de l'indicateur. */
  readonly tone?: PosKpiTone;
  /** Classes supplémentaires de la tuile. */
  readonly className?: string;
}

/**
 * Tuile KPI.
 *
 * @param props Propriétés de la tuile.
 * @returns La tuile.
 */
export function PosKpiTile({
  label,
  value,
  hint,
  tone = "default",
  className,
}: PosKpiTileProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-card border border-border-subtle",
        "bg-surface-1 px-3 py-2 shadow-elev-1 sm:px-4 sm:py-3",
        className,
      )}
    >
      <span className="type-label text-muted-foreground">{label}</span>

      <span
        className={cn(
          "type-title text-amount tabular-nums",
          tone === "success" && "text-success",
          tone === "warning" && "text-warning",
          tone === "default" && "text-foreground",
        )}
      >
        {value}
      </span>

      {hint === undefined ? null : (
        <span className="type-caption text-muted-foreground">{hint}</span>
      )}
    </div>
  );
}
