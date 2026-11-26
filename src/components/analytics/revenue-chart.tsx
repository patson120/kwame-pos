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
 * `D2`, `D3` et `D11` de l'architecte (sous-lot `P4.4`).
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
 */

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
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
          <XAxis
            dataKey="date"
            tickFormatter={(value: string) => formatChartDate(value)}
            tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
            stroke="hsl(var(--border))"
          />
          <YAxis
            tickFormatter={(value: number) =>
              formatFCFA(value, { withCurrency: false })
            }
            tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
            stroke="hsl(var(--border))"
            width={72}
          />
          <Tooltip
            formatter={(value) => formatFCFA(Number(value))}
            labelFormatter={(label) => String(label)}
            contentStyle={{
              borderRadius: "1rem",
              border: "1px solid hsl(var(--border))",
              background: "hsl(var(--popover))",
              color: "hsl(var(--popover-foreground))",
            }}
          />
          <Line
            type="monotone"
            dataKey="value"
            name={t("charts.revenueAxisAmount")}
            stroke="hsl(var(--primary))"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
