"use client";

import { useTranslations } from "next-intl";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import type { PaymentSharePoint } from "@/lib/analytics-charts";
import { ANALYTICS_PAYMENT_METHOD_LABEL_KEYS } from "@/lib/analytics-types";
import { formatFCFA } from "@/lib/format";

/**
 * Graphique de la **répartition des paiements** — `FCT-803`, décisions `D2`,
 * `D3` et `D11` de l'architecte (sous-lot `P4.4`).
 *
 * ## Un composant **client**, des données **serveur** (`D2`)
 *
 * Ce composant ne `fetch` pas, ne requête pas la base et n'écrit rien : il
 * reçoit la répartition **déjà calculée et sérialisée** par le serveur.
 *
 * ## La couleur ne porte **jamais** seule l'information (`D11`, `NFR-07`)
 *
 * Chaque mode de paiement est nommé dans la **légende** et chiffré dans le
 * **résumé textuel** rendu par le composant serveur : le graphique n'est
 * jamais la seule voie d'accès à l'information.
 */

/**
 * Palette des parts du graphique.
 *
 * Les teintes sont **secondaires** : chaque part est nommée et chiffrée
 * dans la légende et le résumé textuel (`D11`).
 */
const PALETTE: readonly string[] = [
  "hsl(var(--primary))",
  "hsl(var(--accent))",
  "rgb(var(--brand-emerald))",
  "hsl(210 70% 45%)",
  "hsl(280 55% 55%)",
];

/** Propriétés du graphique des paiements. */
export interface PaymentChartProps {
  /** Répartition des paiements du mois. */
  readonly shares: readonly PaymentSharePoint[];
}

/**
 * Graphique de la répartition des paiements.
 *
 * @param props Propriétés du graphique.
 * @returns Le graphique.
 */
export function PaymentChart({ shares }: PaymentChartProps) {
  const t = useTranslations("analytics");

  const data = shares.map((share) => ({
    name: t(ANALYTICS_PAYMENT_METHOD_LABEL_KEYS[share.method]),
    value: share.value,
  }));

  return (
    <div
      className="h-64 w-full"
      role="img"
      aria-label={t("charts.paymentAriaLabel")}
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={48}
            outerRadius={88}
            paddingAngle={2}
            stroke="hsl(var(--card))"
          >
            {data.map((entry, index) => (
              <Cell
                key={entry.name}
                fill={PALETTE[index % PALETTE.length] ?? "hsl(var(--primary))"}
              />
            ))}
          </Pie>
          <Tooltip
            formatter={(value) => formatFCFA(Number(value))}
            contentStyle={{
              borderRadius: "1rem",
              border: "1px solid hsl(var(--border))",
              background: "hsl(var(--popover))",
              color: "hsl(var(--popover-foreground))",
            }}
          />
          <Legend
            verticalAlign="bottom"
            height={36}
            formatter={(value: string) => (
              <span className="text-xs text-foreground">{value}</span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
