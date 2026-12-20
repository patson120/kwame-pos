import { getTranslations } from "next-intl/server";

import { Amount } from "@/components/ui/amount";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ANALYTICS_PAYMENT_METHOD_LABEL_KEYS,
  type PaymentMethodSummary,
} from "@/lib/analytics-types";

/**
 * Carte des **ventes par mode de paiement** — `FCT-802`, décision `D11` de
 * l'architecte (sous-lot `P4.3`).
 *
 * ## La source est `PaymentDetail`, pas `Sale.paymentMethod` (`D11`)
 *
 * `Sale.paymentMethod` ne porte que le mode **principal** : un ticket payé en
 * espèces puis en MoMo n'y figure qu'une fois. Les paiements **fractionnés**
 * sont donc lus **ligne par ligne** dans `PaymentDetail`. Le repli documenté :
 * une vente payée **sans** détail de paiement est comptée sur
 * `Sale.paymentMethod` et son `totalAmount`.
 */

/** Propriétés de la carte des modes de paiement. */
export interface PaymentMethodsCardProps {
  /** Ventes regroupées par mode de paiement. */
  readonly methods: readonly PaymentMethodSummary[];
}

/**
 * Carte des ventes par mode de paiement.
 *
 * @param props Propriétés de la carte.
 * @returns La carte.
 */
export async function PaymentMethodsCard({
  methods,
}: PaymentMethodsCardProps) {
  const t = await getTranslations("analytics");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("paymentMethods.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        {methods.length === 0 ? (
          <p className="type-body text-muted-foreground">
            {t("paymentMethods.empty")}
          </p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("paymentMethods.title")}</caption>
            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                  {t("paymentMethods.method")}
                </th>
                <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                  {t("paymentMethods.countLabel")}
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  {t("paymentMethods.amount")}
                </th>
              </tr>
            </thead>
            <tbody>
              {methods.map((method) => (
                <tr key={method.method} className="border-b border-border-subtle">
                  <th scope="row" className="px-3 py-2 text-left type-body font-medium text-foreground">
                    {t(ANALYTICS_PAYMENT_METHOD_LABEL_KEYS[method.method])}
                  </th>
                  <td className="px-3 py-2 type-body text-muted-foreground">
                    {t("paymentMethods.count", { count: method.count })}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Amount value={method.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
