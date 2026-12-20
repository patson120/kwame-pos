"use client";

import { useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { CategorySharePoint } from "@/lib/analytics-charts";
import { formatFCFA } from "@/lib/format";

/**
 * Graphique des **marges par catégorie** de produit — `FCT-803`, décisions
 * `D2`, `D3` et `D11` de l'architecte (sous-lot `P4.4`), et `CDC v2.32`
 * § 4.3 (phase `P10.3`).
 *
 * ## Un composant **client**, des données **serveur** (`D2`)
 *
 * Ce composant ne `fetch` pas, ne requête pas la base et n'écrit rien : il
 * reçoit les marges **déjà calculées et sérialisées** par le serveur — les
 * marges par catégorie sortent du **même moteur de marge** que le top 5
 * produits (`D3`).
 *
 * ## La couleur ne porte **jamais** seule l'information (`D11`, `NFR-07`)
 *
 * Chaque catégorie est nommée et chiffrée dans le **résumé textuel** rendu
 * par le composant serveur.
 *
 * ## Le thème est **entièrement porté par les jetons** (`P10.3`)
 *
 * La série est la **série 2** du tableau de bord — l'ambre de marque
 * (`--brand-amber`). L'infobulle reprend le rayon `--r-dialog` et l'ombre
 * `--elev-3` ; les axes et la grille lisent `--border-subtle`.
 */

/**
 * Corps des axes — la valeur du jeton `--text-caption` (12 px).
 */
const AXIS_FONT_SIZE = 12;

/** Propriétés du graphique des marges par catégorie. */
export interface CategoryMarginChartProps {
  /** Marges par catégorie de produit. */
  readonly categories: readonly CategorySharePoint[];
}

/**
 * Graphique des marges par catégorie.
 *
 * @param props Propriétés du graphique.
 * @returns Le graphique.
 */
export function CategoryMarginChart({ categories }: CategoryMarginChartProps) {
  const t = useTranslations("analytics");

  const data = categories.map((category) => ({
    label: category.label,
    value: category.value,
  }));

  return (
    <div
      className="h-64 w-full"
      role="img"
      aria-label={t("charts.categoryAriaLabel")}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="hsl(var(--border-subtle))"
          />
          <XAxis
            dataKey="label"
            tick={{
              fontSize: AXIS_FONT_SIZE,
              fill: "hsl(var(--muted-foreground))",
            }}
            stroke="hsl(var(--border-subtle))"
            tickLine={false}
            interval={0}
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
          <Bar
            dataKey="value"
            name={t("charts.categoryAxisAmount")}
            fill="rgb(var(--brand-amber))"
            radius={[8, 8, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
