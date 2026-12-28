import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { Amount } from "@/components/ui/amount";
import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { auth } from "@/server/auth/config";
import {
  listExpiryAlertHistory,
  listStockBatchHistory,
  type StockBatchStatus,
} from "@/server/stock/stock-history";

/**
 * **Vue d'impression** des **lots** et des **alertes de péremption** —
 * `FCT-510`, `RG-005`, `RG-006`, `RG-007`, décisions `D1` à `D3` de
 * l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * La page affiche les lots **mis en page pour l'impression**, et le bouton
 * « Imprimer / Enregistrer en PDF » appelle `window.print()`. Aucun
 * générateur PDF côté serveur, aucune police embarquée, aucune dépendance
 * supplémentaire.
 *
 * ## Deux tableaux, deux usages
 *
 * - le **premier** tableau liste **tous** les lots, triés par **FEFO** (du
 *   plus proche de la péremption au plus lointain) : c'est l'inventaire
 *   physique du stock ;
 * - le **second** ne liste que les **alertes** : lots **non soldés** dont la
 *   péremption tombe dans les **30 jours** (`RG-007`) et lots **déjà
 *   périmés**, avec la **suggestion de remise** calculée **côté serveur**.
 *
 * La suggestion de remise reste un **prix conseillé** : elle n'est jamais
 * appliquée automatiquement (`RG-007`, `RG-008`).
 *
 * ## La permission est **revérifiée** (`FCT-116`, `SEC-05`)
 *
 * La route `/inventory/batches/print` est sous le préfixe `/inventory`,
 * déjà rattaché à la permission **`stock`** par le middleware (`FCT-105`) :
 * le contrôle ci-dessous est une **défense en profondeur**.
 *
 * ## La page est **purement lectrice** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log.
 */
export const dynamic = "force-dynamic";

/**
 * Vue d'impression des lots et des alertes de péremption.
 *
 * @returns La vue d'impression.
 */
export default async function StockBatchesPrintPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/inventory/batches/print");
  }

  // Défense en profondeur : le middleware exige déjà la permission `stock`
  // sur `/inventory` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("stock")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("batches");
  const locale = await getLocale();

  const [batches, alerts] = await Promise.all([
    listStockBatchHistory(),
    listExpiryAlertHistory(),
  ]);

  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  /**
   * Traduit le **statut** stable d'un lot.
   *
   * @param status Statut stable du lot.
   * @returns Le libellé traduit.
   */
  function statusLabel(status: StockBatchStatus): string {
    if (status === "EXPIRED") {
      return t("print.statusExpired");
    }

    if (status === "EXPIRING") {
      return t("print.statusExpiring");
    }

    return t("print.statusOk");
  }

  return (
    <PrintSheet>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="type-title text-foreground">{t("print.title")}</h2>

          {/*
           * Le bouton d'impression **n'est pas imprimé** : il est un outil,
           * pas une donnée du document (`D3`).
           */}
          <div className="print:hidden">
            <PrintButton label={t("print.printButton")} />
          </div>
        </div>

        <p className="type-body text-muted-foreground">
          {t("print.generatedAt", { date: cameroonBusinessDate() })}
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">{t("print.lotsTitle")}</h3>

        <p className="type-caption text-muted-foreground">
          {t("print.count", { count: batches.length })}
        </p>

        {batches.length === 0 ? (
          <p className="type-body text-muted-foreground">{t("print.empty")}</p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("print.lotsTitle")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.product")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.batch")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.quantity")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.expiration")}
                </th>
                <th scope="col" className="py-2 type-label text-muted-foreground">
                  {t("print.columns.status")}
                </th>
              </tr>
            </thead>

            <tbody>
              {batches.map((batch) => (
                <tr
                  key={`${batch.productName}-${batch.batchNumber}`}
                  className="border-b border-border-subtle"
                >
                  <td className="py-2 pr-3 type-body">{batch.productName}</td>

                  <td className="py-2 pr-3 type-body">{batch.batchNumber}</td>

                  <td className="whitespace-nowrap py-2 pr-3 text-right type-body tabular-nums">
                    {batch.quantity} {batch.unit}
                  </td>

                  <td className="whitespace-nowrap py-2 pr-3 type-body text-muted-foreground">
                    {dateFormat.format(new Date(batch.expirationDate))}
                  </td>

                  <td className="py-2 type-body">{statusLabel(batch.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("print.alertsTitle")}
        </h3>

        {alerts.length === 0 ? (
          <p className="type-body text-muted-foreground">
            {t("print.noAlerts")}
          </p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("print.alertsTitle")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.product")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.batch")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.quantity")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.expiration")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.days")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.discount")}
                </th>
                <th
                  scope="col"
                  className="py-2 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.suggestedPrice")}
                </th>
              </tr>
            </thead>

            <tbody>
              {alerts.map((alert) => (
                <tr
                  key={`${alert.productName}-${alert.batchNumber}`}
                  className="border-b border-border-subtle"
                >
                  <td className="py-2 pr-3 type-body">{alert.productName}</td>

                  <td className="py-2 pr-3 type-body">{alert.batchNumber}</td>

                  <td className="whitespace-nowrap py-2 pr-3 text-right type-body tabular-nums">
                    {alert.quantity} {alert.unit}
                  </td>

                  <td className="whitespace-nowrap py-2 pr-3 type-body text-muted-foreground">
                    {dateFormat.format(new Date(alert.expirationDate))}
                  </td>

                  <td className="py-2 pr-3 type-body tabular-nums">
                    {alert.daysRemaining}
                  </td>

                  <td className="py-2 pr-3 type-body">
                    {alert.discountRate === null ? (
                      <span>{t("print.notProfitable")}</span>
                    ) : (
                      t("print.discount", {
                        rate: alert.discountRate,
                        price: alert.suggestedPrice ?? "",
                      })
                    )}
                  </td>

                  <td className="py-2 text-right">
                    <Amount value={alert.suggestedPrice} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </PrintSheet>
  );
}
