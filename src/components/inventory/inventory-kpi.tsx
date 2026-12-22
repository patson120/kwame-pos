import { cn } from "@/lib/utils";

/**
 * **Tuile KPI** des écrans stock — `CDC v2.32` § 4.3, « Patterns
 * d'interface » (pattern **tuile KPI**).
 *
 * ## Un chiffre **de premier plan**, pas une carte de plus
 *
 * La tuile porte trois informations, dans cet ordre : le **chiffre** (rôle
 * `title`, chiffres **tabulaires**), le **libellé** (rôle `label`, atténué) et
 * l'**indication** (rôle `caption`, plus discrète encore). On voit donc le
 * chiffre avant son unité — la hiérarchie du design system (§ 6.6 de l'audit
 * de design).
 *
 * ## Elle est **plate**, comme une carte
 *
 * La tuile vit sur `surface-1`, se distingue par sa **bordure** de 1 px et
 * porte `elev-1` : elle applique le même plan de surfaces que le reste de
 * l'écran (`CDC v2.32` § 4.3, n° 1 et 3). Elle **n'est pas** cliquable : un
 * indicateur n'invite à aucune action, elle ne crée donc **aucune** cible
 * tactile et la garantie des 48 px reste intacte (`NFR-07`).
 *
 * ## Les montants sont **tabulaires**
 *
 * La valeur est rendue en chiffres tabulaires (`text-amount`) : deux tuiles
 * côte à côte alignent leurs colonnes, et la mise à jour d'un chiffre ne
 * décale pas la mise en page (`UI-04`).
 */

/** Tonalité de la tuile KPI. */
export type InventoryKpiTone =
  | "default"
  | "success"
  | "warning"
  | "destructive";

/** Propriétés de la tuile KPI. */
interface InventoryKpiTileProps {
  /** Libellé de l'indicateur — **déjà traduit** par l'appelant. */
  readonly label: string;
  /** Valeur affichée — **déjà mise en forme** par l'appelant. */
  readonly value: string;
  /** Indication de contexte — **déjà traduite** par l'appelant. */
  readonly hint?: string;
  /** Tonalité de l'indicateur. */
  readonly tone?: InventoryKpiTone;
  /** Classes supplémentaires de la tuile. */
  readonly className?: string;
}

/**
 * Tuile KPI.
 *
 * @param props Propriétés de la tuile.
 * @returns La tuile.
 */
function InventoryKpiTile({
  label,
  value,
  hint,
  tone = "default",
  className,
}: InventoryKpiTileProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-card border border-border-subtle",
        "bg-surface-1 px-4 py-3 shadow-elev-1",
        className,
      )}
    >
      <span className="type-label text-muted-foreground">{label}</span>

      <span
        className={cn(
          "type-title text-amount tabular-nums",
          tone === "success" && "text-success",
          tone === "warning" && "text-warning",
          tone === "destructive" && "text-destructive-text",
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

/** Un indicateur de la rangée de tuiles KPI. */
export interface InventoryKpiItem {
  /** Libellé de l'indicateur — **déjà traduit** par l'appelant. */
  readonly label: string;
  /** Valeur affichée — **déjà mise en forme** par l'appelant. */
  readonly value: string;
  /** Indication de contexte — **déjà traduite** par l'appelant. */
  readonly hint?: string;
  /** Tonalité de l'indicateur. */
  readonly tone?: InventoryKpiTone;
}

/** Propriétés du {@link InventoryKpiRow}. */
export interface InventoryKpiRowProps {
  /** Indicateurs affichés. */
  readonly items: readonly InventoryKpiItem[];
  /** Classes supplémentaires de la rangée. */
  readonly className?: string;
}

/**
 * Rangée d'**indicateurs** — une seule ligne compacte, au-dessus du contenu.
 *
 * La rangée est **grille** : elle se replie sur une colonne en dessous de
 * `sm` (mobile d'entrée de gamme, `CTX-08`) et s'aligne sur trois colonnes
 * au-delà de `lg`. Les tuiles sont **lues**, jamais cliquées : la rangée ne
 * crée aucune cible tactile (`NFR-07`).
 *
 * @param props Propriétés de la rangée.
 * @returns La rangée de tuiles KPI.
 */
export function InventoryKpiRow({ items, className }: InventoryKpiRowProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      {items.map((item) => (
        <InventoryKpiTile
          key={item.label}
          label={item.label}
          value={item.value}
          hint={item.hint}
          tone={item.tone}
        />
      ))}
    </div>
  );
}
