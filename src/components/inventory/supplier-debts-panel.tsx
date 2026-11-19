import { getLocale, getTranslations } from "next-intl/server";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFCFA } from "@/lib/format";
import type { SupplierDebtsResult } from "@/lib/purchase-types";

/**
 * Vue des **dettes fournisseurs** — `FCT-603`, `RG-030`.
 *
 * ## La séparation avec les dettes **clients** est **stricte** — `RG-030`
 *
 * Cette vue ne lit que le module **fournisseurs** : aucune donnée du modèle
 * `Debt` (dettes **clients**) n'y figure. Les deux dettes sont donc distinctes
 * **par construction**, et pas seulement par le libellé affiché.
 *
 * ## Les trois montants
 *
 * | Montant | Origine |
 * | :--- | :--- |
 * | **Solde** | dette totale du fournisseur (`Supplier.unpaidBalance`) |
 * | **Bons impayés** | part adossée aux bons de commande **reçus** |
 * | **Solde d'ouverture** | dette initiale (seed) et ajustements manuels tracés |
 *
 * L'invariant de cohérence (`solde ≥ bons impayés`) est appliqué à l'écriture :
 * un solde saisi en dessous du reste dû des bons est **refusé**.
 *
 * ## Les paiements **échelonnés** — `FCT-603`
 *
 * L'historique des paiements provient du **journal d'audit** (append-only,
 * `SEC-01`) : le détail des règlements partiels est donc consultable, et
 * chaque entrée est horodatée.
 */
export interface SupplierDebtsPanelProps {
  /** Situation de dette des fournisseurs. */
  readonly debts: SupplierDebtsResult;
}

/**
 * Panneau des dettes fournisseurs.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export async function SupplierDebtsPanel({ debts }: SupplierDebtsPanelProps) {
  const t = await getTranslations("suppliers");
  const locale = await getLocale();

  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "short" });

  const endented = debts.suppliers.filter((supplier) => supplier.hasDebt);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("debts.title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("debts.subtitle")}</p>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border p-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              {t("debts.totalGlobal")}
            </span>
            <Amount
              value={debts.totalGlobal}
              className="text-xl font-semibold"
            />
          </div>

          <div className="flex flex-col gap-1 text-sm text-muted-foreground">
            <span>
              {t("debts.totalUnpaidOrders", {
                amount: formatFCFA(debts.totalUnpaidOrders, {
                  withCurrency: false,
                }),
              })}
            </span>
            <span>
              {t("debts.totalOpeningBalance", {
                amount: formatFCFA(debts.totalOpeningBalance, {
                  withCurrency: false,
                }),
              })}
            </span>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          {t("debts.distinctionNote")}
        </p>

        {endented.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("debts.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {endented.map((supplier) => (
              <li
                key={supplier.supplierId}
                className="flex flex-col gap-3 rounded-2xl border border-border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="font-semibold text-foreground">
                      {supplier.supplierName}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {supplier.phone}
                      {supplier.company === null
                        ? ""
                        : ` · ${supplier.company}`}
                    </span>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <Amount value={supplier.balance} className="font-semibold" />
                    <span className="text-xs text-muted-foreground">
                      {t("debts.unpaidOrders", {
                        count: supplier.unpaidOrderCount,
                        amount: formatFCFA(supplier.unpaidOrderTotal, {
                          withCurrency: false,
                        }),
                      })}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t("debts.openingBalance", {
                        amount: formatFCFA(supplier.openingBalance, {
                          withCurrency: false,
                        }),
                      })}
                    </span>
                  </div>
                </div>

                {supplier.payments.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t("debts.noPayments")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {supplier.payments.map((payment) => (
                      <li
                        key={`${payment.purchaseOrderId}-${payment.createdAt}`}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
                      >
                        <span>
                          {payment.purchaseOrderReference} —{" "}
                          {dateFormat.format(new Date(payment.createdAt))}
                        </span>
                        <span className="font-medium text-foreground">
                          <Amount value={payment.amount} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col gap-2">
          <Badge variant="outline">{t("debts.scopeBadge")}</Badge>
        </div>
      </CardContent>
    </Card>
  );
}
