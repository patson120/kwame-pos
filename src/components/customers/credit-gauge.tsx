"use client";

import { useTranslations } from "next-intl";

import {
  CREDIT_GAUGE_LEVEL_LABEL_KEYS,
  type CreditGauge,
} from "@/lib/customers-types";
import { cn } from "@/lib/utils";

/**
 * **Jauge du plafond consommé** — `FCT-703`, `RG-015`, décision `D8` de
 * l'architecte (sous-lot `P4.1`).
 *
 * ## Trois états **visuellement distincts**
 *
 * | État | Couleur | Motif | Condition |
 * | :--- | :--- | :--- | :--- |
 * | 🟢 `low` | vert | **uni** | < 75 % |
 * | 🟡 `medium` | ambre | **rayures diagonales** | 75 % ≤ x < 100 % |
 * | 🔴 `high` | rouge | **croisillons** | ≥ 100 % (crédit bloqué) |
 *
 * L'information est **lisible sans la couleur** : le libellé de l'état et le
 * motif de la barre portent l'information, la couleur ne fait que la
 * redoubler (`D8`, `NFR-07`).
 *
 * ## Le cas « plafond = 0 »
 *
 * Un plafond nul rend le ratio **indéfini** : aucune division par zéro
 * n'est effectuée côté domaine, et la jauge affiche « aucun plafond » au
 * lieu d'un pourcentage trompeur.
 *
 * ## Accessibilité
 *
 * La barre est un `progressbar` : elle expose sa valeur, sa valeur textuelle
 * et son étiquette. Les contrastes sont ceux du thème (AA), et la cible
 * tactile du lien associé (le bouton « modifier ») reste ≥ 48 px.
 */

/** Motif de remplissage de la barre, par état. */
const GAUGE_PATTERNS: Readonly<Record<CreditGauge["level"], string>> = {
  low: "none",
  medium:
    "repeating-linear-gradient(45deg, rgb(255 255 255 / 0.55) 0 6px, transparent 6px 12px)",
  high:
    "repeating-linear-gradient(45deg, rgb(255 255 255 / 0.75) 0 4px, transparent 4px 8px), repeating-linear-gradient(135deg, rgb(0 0 0 / 0.28) 0 4px, transparent 4px 8px)",
};

/** Couleur de remplissage de la barre, par état. */
const GAUGE_FILL_CLASSES: Readonly<Record<CreditGauge["level"], string>> = {
  low: "bg-emerald-500",
  medium: "bg-amber-500",
  high: "bg-destructive",
};

/** Propriétés de la jauge de plafond. */
export interface CreditGaugeProps {
  /** Jauge calculée par le serveur (`D8`). */
  readonly gauge: CreditGauge;
  /** Consommation formatée (`RG-029`). */
  readonly consumedLabel: string;
  /** Plafond formaté (`RG-029`). */
  readonly limitLabel: string;
}

/**
 * Jauge du plafond consommé.
 *
 * @param props Propriétés de la jauge.
 * @returns La jauge.
 */
export function CreditGaugeView({
  gauge,
  consumedLabel,
  limitLabel,
}: CreditGaugeProps) {
  const t = useTranslations("customers");

  const levelLabel = t(CREDIT_GAUGE_LEVEL_LABEL_KEYS[gauge.level]);
  const width = Math.min(100, Math.max(0, gauge.percent));

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="font-semibold text-foreground">{levelLabel}</span>
        <span className="text-muted-foreground">
          {gauge.hasLimit
            ? t("gauge.percent", { percent: gauge.percent })
            : t("gauge.noLimit")}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={t("gauge.ariaLabel")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, gauge.percent)}
        aria-valuetext={
          gauge.hasLimit
            ? t("gauge.ariaValue", {
                level: levelLabel,
                percent: gauge.percent,
              })
            : t("gauge.noLimit")
        }
        className="h-3 w-full overflow-hidden rounded-full bg-secondary shadow-clay-inset"
      >
        <div
          className={cn("h-full rounded-full", GAUGE_FILL_CLASSES[gauge.level])}
          style={{
            width: `${String(width)}%`,
            backgroundImage: GAUGE_PATTERNS[gauge.level],
          }}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        {t("gauge.detail", {
          consumed: consumedLabel,
          limit: limitLabel,
        })}
      </p>
    </div>
  );
}
