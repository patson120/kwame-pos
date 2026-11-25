import { getTranslations } from "next-intl/server";

import { Amount } from "@/components/ui/amount";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TopProductSummary } from "@/lib/analytics-types";

/**
 * Carte du **top 5 produits rentables** — `FCT-802`, `RG-026`, décision `D12`
 * de l'architecte (sous-lot `P4.3`).
 *
 * ## Le classement est par **marge**, pas par chiffre d'affaires (`D12`)
 *
 * La marge d'un produit est `Σ (unitPrice − unitCost) × quantity`, **diminuée**
 * de la quote-part de remise de ticket qui lui est imputée : la remise de
 * ticket est répartie **au prorata** des lignes de la vente (`RG-026`). Sans
 * ce prorata, deux produits vendus ensemble ne seraient pas comparables.
 *
 * ## Le nom du produit n'est **jamais** traduit (`I18N-04`)
 *
 * Le libellé affiché est celui **stocké** : `Product.name` est une donnée
 * métier, pas un texte d'interface.
 */

/** Propriétés de la carte du top produits. */
export interface TopProductsCardProps {
  /** Produits classés par marge décroissante. */
  readonly products: readonly TopProductSummary[];
}

/**
 * Carte du top 5 produits par marge.
 *
 * @param props Propriétés de la carte.
 * @returns La carte.
 */
export async function TopProductsCard({ products }: TopProductsCardProps) {
  const t = await getTranslations("analytics");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("topProducts.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        {products.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("topProducts.empty")}
          </p>
        ) : (
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">{t("topProducts.title")}</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">
                  {t("topProducts.product")}
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  {t("topProducts.quantity")}
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  {t("topProducts.margin")}
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.productId} className="border-b border-border">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    {product.name}
                  </th>
                  <td className="py-2 pr-3 tabular-nums">{product.quantity}</td>
                  <td className="py-2 text-right">
                    <Amount value={product.margin} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <p className="mt-4 text-xs text-muted-foreground">
          {t("topProducts.hint")}
        </p>
      </CardContent>
    </Card>
  );
}
