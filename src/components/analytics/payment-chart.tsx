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
 * `D3` et `D11` de l'architecte (sous-lot `P4.4`), et `CDC v2.32` § 4.3
 * (phase `P10.3`).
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
 *
 * ## La palette est **dérivée des jetons** (`P10.3`)
 *
 * Les parts ne portent plus de teintes **codées en dur** : elles lisent les
 * deux teintes de la **marque** (`--brand-emerald`, `--brand-amber`), en
 * variant leur **opacité** pour rester distinguables. La palette de marque
 * reste **inchangée** (`UI-03`), et le Mode ENEO n'introduit **aucune**
 * couleur claire (`UI-09`).
 */

/**
 * Palette des parts du graphique — **dérivée des jetons de marque**.
 *
 * L'alternance des deux teintes de marque, combinée à la variation
 * d'opacité, distingue les parts **sans** introduire de teinte étrangère :
 * chaque part est nommée et chiffrée dans la légende et le résumé textuel
 * (`D11`).
 */
const PALETTE: readonly string[] = [
  "rgb(var(--brand-emerald))",
  "rgb(var(--brand-amber))",
  "rgb(var(--brand-emerald) / 0.75)",
  "rgb(var(--brand-amber) / 0.75)",
  "rgb(var(--brand-emerald) / 0.5)",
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
            stroke="hsl(var(--surface-1))"
          >
            {data.map((entry, index) => (
              <Cell
                key={entry.name}
                fill={PALETTE[index % PALETTE.length] ?? "rgb(var(--brand-emerald))"}
              />
            ))}
          </Pie>
          <Tooltip
            formatter={(value) => formatFCFA(Number(value))}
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
          <Legend
            verticalAlign="bottom"
            height={36}
            formatter={(value: string) => (
              <span className="type-caption text-foreground">{value}</span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
