"use client";

import { useTranslations } from "next-intl";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  formatChartDate,
  type DailyRevenuePoint,
} from "@/lib/analytics-charts";
import { formatFCFA } from "@/lib/format";

/**
 * Graphique de l'**évolution du chiffre d'affaires** — `FCT-803`, décisions
 * `D2`, `D3` et `D11` de l'architecte (sous-lot `P4.4`), et `CDC v2.32`
 * § 4.3 (phase `P10.3`).
 *
 * ## Un composant **client**, des données **serveur** (`D2`)
 *
 * Ce composant ne `fetch` pas, ne requête pas la base et n'écrit rien : il
 * reçoit la série **déjà calculée et sérialisée** par le serveur. Le
 * tableau de bord reste **0 écriture** (`D4` de `P4.3`).
 *
 * ## L'information ne dépend **pas** de la couleur (`D11`, `NFR-07`)
 *
 * Le graphique porte un `aria-label` et une **somme textuelle** (rendue par
 * le composant serveur) : les chiffres sont déjà dans les cartes numériques
 * du tableau de bord — le graphique n'est jamais la seule voie d'accès à
 * l'information.
 *
 * ## Le thème est **entièrement porté par les jetons** (`P10.3`)
 *
 * | Élément | Avant | Après |
 * | :--- | :--- | :--- |
 * | rayon de l'infobulle | `1rem` codé en dur | `var(--r-dialog)` |
 * | ombre de l'infobulle | aucune | `var(--elev-3)` |
 * | fond de l'infobulle | `hsl(var(--popover))` | `hsl(var(--surface-raised))` |
 * | axe et grille | `hsl(var(--border))` | `hsl(var(--border-subtle))` |
 * | corps des axes | `fontSize: 12` | la valeur du jeton `--text-caption` (12 px) |
 * | série | `hsl(var(--primary))` | `rgb(var(--brand-emerald))` — **série 1** |
 *
 * Le Mode ENEO reste **inchangé** : aucune couleur claire n'est introduite,
 * les surfaces se distinguent par la bordure (`UI-09`).
 */

/**
 * Corps des axes — la valeur du jeton `--text-caption` (12 px).
 *
 * Recharts attend un **nombre**, et non une classe : la valeur est donc
 * reprise ici, avec le renvoi au jeton qui la définit.
 */
const AXIS_FONT_SIZE = 12;

/** Propriétés du graphique du chiffre d'affaires. */
export interface RevenueChartProps {
  /** Série journalière du chiffre d'affaires. */
  readonly points: readonly DailyRevenuePoint[];
}

/**
 * Graphique de l'évolution du chiffre d'affaires.
 *
 * @param props Propriétés du graphique.
 * @returns Le graphique.
 */
export function RevenueChart({ points }: RevenueChartProps) {
  const t = useTranslations("analytics");

  const data = points.map((point) => ({ ...point }));

  return (
    <div
      className="h-64 w-full"
      role="img"
      aria-label={t("charts.revenueAriaLabel")}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="hsl(var(--border-subtle))"
          />
          <XAxis
            dataKey="date"
            tickFormatter={(value: string) => formatChartDate(value)}
            tick={{
              fontSize: AXIS_FONT_SIZE,
              fill: "hsl(var(--muted-foreground))",
            }}
            stroke="hsl(var(--border-subtle))"
            tickLine={false}
          />
          <YAxis
            tickFormatter={(value: number) =>
              formatFCFA(value, { withCurrency: false })
            }
            tick={{
              fontSize: AXIS_FONT_SIZE,
              fill: "hsl(var(--muted-foreground))",
            }}
            stroke="hsl(var(--border-subtle))"
            tickLine={false}
            width={72}
          />
          <Tooltip
            formatter={(value) => formatFCFA(Number(value))}
            labelFormatter={(label) => String(label)}
            contentStyle={{
              borderRadius: "var(--r-dialog)",
              border: "1px solid hsl(var(--border-subtle))",
              background: "hsl(var(--surface-raised))",
              color: "hsl(var(--foreground))",
              boxShadow: "var(--elev-3)",
              fontVariantNumeric: "tabular-nums",
            }}
            labelStyle={{ color: "hsl(var(--muted-foreground))" }}
          />
          <Line
            type="monotone"
            dataKey="value"
            name={t("charts.revenueAxisAmount")}
            stroke="rgb(var(--brand-emerald))"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
