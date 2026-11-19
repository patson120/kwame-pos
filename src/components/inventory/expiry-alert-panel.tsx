"use client";

import { useLocale, useTranslations } from "next-intl";
import { CalendarClock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isOpeningBatchNumber } from "@/lib/batch-opening";
import type { ExpiryAlertView } from "@/lib/batch-types";
import { formatFCFA } from "@/lib/format";

/**
 * Panneau « Alertes de péremption (J-30) » de l'écran `/inventory` — `RG-007`,
 * `FCT-505`.
 *
 * ## Ce que montre le panneau
 *
 * - les lots **non soldés** dont la péremption tombe dans les **30 jours**
 *   (inclus) : délai restant, quantité, et **suggestion de remise** ;
 * - les lots **déjà périmés**, signalés **à part** (statut « périmé ») : ils
 *   se **sortent** du stock (`LOSS_EXPIRED`), ils ne se vendent plus.
 *
 * Les **lots d'ouverture** (le stock déjà en place d'un produit qui ne
 * portait aucun lot) sont signalés par un **badge** dédié : ils se
 * distinguent ainsi d'un lot fournisseur (`FCT-505`).
 *
 * ## Tout est calculé **côté serveur**
 *
 * Le délai restant, le statut et la suggestion de remise sont reçus du
 * serveur : le client ne redérive **ni** la date, **ni** le taux, **ni** le
 * prix conseillé (`RG-007`, `I18N-03`).
 *
 * ## La remise n'est jamais appliquée
 *
 * La suggestion est un **prix de vente conseillé** : son application en
 * caisse relève du sous-lot `P3.4` et de la validation PIN Manager
 * (`RG-008`, `RG-009`). Ce panneau n'écrit donc **rien** : il n'affiche que
 * l'aide à la décision.
 */

/** Propriétés du panneau d'alertes de péremption. */
export interface ExpiryAlertPanelProps {
  /** Alertes calculées côté serveur. */
  readonly alerts: readonly ExpiryAlertView[];
}

/**
 * Panneau des alertes de péremption.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function ExpiryAlertPanel({ alerts }: ExpiryAlertPanelProps) {
  const t = useTranslations("batches");
  const locale = useLocale();
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  const expired = alerts.filter((alert) => alert.status === "expired");
  const expiring = alerts.filter((alert) => alert.status === "expiring");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock aria-hidden="true" />
          {t("alerts.title")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{t("alerts.subtitle")}</p>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("alerts.empty")}</p>
        ) : null}

        {expired.length === 0 ? null : (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-destructive">
              {t("alerts.expiredTitle")}
            </h3>
            <ul className="flex flex-col gap-2">
              {expired.map((alert) => (
                <li
                  key={`${alert.productId}-${alert.batchNumber}`}
                  className="flex flex-col gap-1 rounded-2xl border border-destructive/40 bg-destructive/5 px-4 py-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {alert.productName}
                    </span>
                    <Badge variant="destructive">
                      {t("badge.expired")}
                    </Badge>
                    {isOpeningBatchNumber(alert.batchNumber) ? (
                      <Badge variant="outline">
                        {t("alerts.openingBatch")}
                      </Badge>
                    ) : null}
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {t("alerts.batch", { batch: alert.batchNumber })}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t("alerts.quantity", {
                      quantity: alert.quantity,
                      unit: alert.unit,
                    })}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t("alerts.expiration", {
                      date: dateFormat.format(new Date(alert.expirationDate)),
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {expiring.length === 0 ? null : (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {t("alerts.expiringTitle")}
            </h3>
            <ul className="flex flex-col gap-2">
              {expiring.map((alert) => (
                <li
                  key={`${alert.productId}-${alert.batchNumber}`}
                  className="flex flex-col gap-1 rounded-2xl border border-border bg-card px-4 py-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {alert.productName}
                    </span>
                    <Badge variant="warning">
                      {t("alerts.daysLeft", { days: alert.daysRemaining })}
                    </Badge>
                    {isOpeningBatchNumber(alert.batchNumber) ? (
                      <Badge variant="outline">
                        {t("alerts.openingBatch")}
                      </Badge>
                    ) : null}
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {t("alerts.batch", { batch: alert.batchNumber })}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t("alerts.quantity", {
                      quantity: alert.quantity,
                      unit: alert.unit,
                    })}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t("alerts.expiration", {
                      date: dateFormat.format(new Date(alert.expirationDate)),
                    })}
                  </span>

                  {alert.discount === null ? null : alert.discount.isProfitable ? (
                    <span className="text-sm font-medium text-primary">
                      {t("alerts.discount", {
                        rate: alert.discount.rate ?? 0,
                        price: formatFCFA(alert.discount.suggestedPrice),
                      })}
                    </span>
                  ) : (
                    <span className="text-sm font-medium text-destructive">
                      {t("alerts.notProfitable")}
                    </span>
                  )}

                  {alert.discount === null ? null : (
                    <span className="text-xs text-muted-foreground">
                      {t("alerts.currentPrice", {
                        price: formatFCFA(alert.discount.sellPrice),
                      })}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
