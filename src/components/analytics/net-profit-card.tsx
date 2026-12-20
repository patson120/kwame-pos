import { getTranslations } from "next-intl/server";

import { Amount } from "@/components/ui/amount";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  ExpensesSummary,
  NetProfitSummary,
} from "@/lib/analytics-types";

/**
 * Carte du **bénéfice net** mensuel — `FCT-802`, `RG-028`, décision `D8` de
 * l'architecte (sous-lot `P4.3`).
 *
 * ```
 * bénéfice net = marge nette − pertes − dépenses de la période
 * ```
 *
 * ## Chaque terme est affiché **séparément** (`D8`)
 *
 * Les quatre lignes — marge nette, pertes, dépenses, bénéfice net — sont
 * affichées côte à côte : le calcul est **vérifiable à l'écran**, terme à
 * terme. Un résultat unique, sans ses termes, serait invérifiable.
 *
 * ## Les dépenses sont **réparties par nature** (`D9`)
 *
 * Les charges **fixes** (loyer, ENEO, Camwater) et **variables** (transport,
 * ration, salaires, divers) sont distinguées : seules les premières
 * alimentent le seuil de rentabilité, mais **toutes** sont déduites du
 * bénéfice net. Les dépenses d'une **catégorie hors liste** sont signalées à
 * part : elles comptent dans le total, jamais dans les charges fixes.
 */

/** Propriétés de la carte du bénéfice net. */
export interface NetProfitCardProps {
  /** Bénéfice net de la période. */
  readonly netProfit: NetProfitSummary;
  /** Charges de la période, par nature. */
  readonly expenses: ExpensesSummary;
}

/**
 * Carte du bénéfice net.
 *
 * @param props Propriétés de la carte.
 * @returns La carte.
 */
export async function NetProfitCard({
  netProfit,
  expenses,
}: NetProfitCardProps) {
  const t = await getTranslations("analytics");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("netProfit.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <dt className="type-body text-muted-foreground">
              {t("netProfit.netMargin")}
            </dt>
            <dd>
              <Amount value={netProfit.netMargin} />
            </dd>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <dt className="type-body text-muted-foreground">
              {t("netProfit.losses")}
            </dt>
            <dd>
              <Amount value={netProfit.losses} />
            </dd>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <dt className="type-body text-muted-foreground">
              {t("netProfit.expenses")}
            </dt>
            <dd>
              <Amount value={netProfit.expenses} />
            </dd>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-3">
            <dt className="type-body font-medium text-foreground">{t("netProfit.netProfit")}</dt>
            <dd>
              <Amount
                value={netProfit.netProfit}
                size="title"
              />
            </dd>
          </div>
        </dl>

        <p className="mt-4 type-caption text-muted-foreground">
          {t("netProfit.hint")}
        </p>

        <div className="mt-5 border-t border-border pt-4">
          <h4 className="type-body font-medium text-foreground">{t("expenses.title")}</h4>
          <dl className="mt-2 flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="type-body text-muted-foreground">
                {t("expenses.fixed")}
              </dt>
              <dd>
                <Amount value={expenses.fixed} />
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="type-body text-muted-foreground">
                {t("expenses.variable")}
              </dt>
              <dd>
                <Amount value={expenses.variable} />
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="type-body text-muted-foreground">
                {t("expenses.other")}
              </dt>
              <dd>
                <Amount value={expenses.other} />
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="type-body font-medium text-foreground">{t("expenses.total")}</dt>
              <dd>
                <Amount value={expenses.total} size="title" />
              </dd>
            </div>
          </dl>
        </div>
      </CardContent>
    </Card>
  );
}
