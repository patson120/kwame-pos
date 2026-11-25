import { getTranslations } from "next-intl/server";

import { Amount } from "@/components/ui/amount";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DebtsSummary } from "@/lib/analytics-types";

/**
 * Carte des **dettes** — `FCT-802`, `RG-030`, décision `D13` de
 * l'architecte (sous-lot `P4.3`).
 *
 * ## Les deux dettes sont **distinctes** (`RG-030`)
 *
 * Les dettes **clients** (encours non soldé du carnet) et les dettes
 * **fournisseurs** (grand livre `SupplierDebt`) sont deux grandeurs
 * **séparées** : l'écran affiche deux totaux, jamais une somme des deux.
 *
 * ## Les dettes clients ne sont pas de la **trésorerie** (`RG-019`)
 *
 * Un client qui doit 12 000 FCFA n'apporte pas 12 000 FCFA à la boutique :
 * l'encours est une créance, pas de la caisse. L'écran le dit.
 */

/** Propriétés de la carte des dettes. */
export interface DebtsCardProps {
  /** Totaux des dettes clients et fournisseurs. */
  readonly debts: DebtsSummary;
}

/**
 * Carte des dettes clients et fournisseurs.
 *
 * @param props Propriétés de la carte.
 * @returns La carte.
 */
export async function DebtsCard({ debts }: DebtsCardProps) {
  const t = await getTranslations("analytics");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("debts.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <dt className="text-sm text-muted-foreground">
              {t("debts.customers")}
            </dt>
            <dd className="flex flex-wrap items-baseline gap-3">
              <Amount value={debts.customerTotal} className="text-lg font-semibold" />
              <span className="text-xs text-muted-foreground">
                {t("debts.customerCount", { count: debts.customerDebtCount })}
              </span>
            </dd>
          </div>

          <div className="flex flex-col gap-1 border-t border-border pt-3">
            <dt className="text-sm text-muted-foreground">
              {t("debts.suppliers")}
            </dt>
            <dd className="flex flex-wrap items-baseline gap-3">
              <Amount value={debts.supplierTotal} className="text-lg font-semibold" />
              <span className="text-xs text-muted-foreground">
                {t("debts.supplierCount", { count: debts.supplierDebtCount })}
              </span>
            </dd>
          </div>
        </dl>

        <p className="mt-4 text-xs text-muted-foreground">
          {t("debts.separate")}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{t("debts.hint")}</p>
      </CardContent>
    </Card>
  );
}
