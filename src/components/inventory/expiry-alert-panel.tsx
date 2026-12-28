"use client";

import { useLocale, useTranslations } from "next-intl";
import { CalendarClock } from "lucide-react";

import { InventoryEmptyState } from "@/components/inventory/inventory-empty-state";
import { InventorySection } from "@/components/inventory/inventory-section";
import { StockBatchesActions } from "@/components/inventory/stock-batches-actions";
import { Badge } from "@/components/ui/badge";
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
 *
 * ## La liste est **non interactive** — donc **compacte**
 *
 * Les alertes ne portent **aucune** cible tactile : la liste peut donc
 * adopter la densité `compact` (36 px) de l'audit de design (§ 6.9). Les
 * gestes (sortir le lot périmé) sont faits dans les panneaux voisins.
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
    <InventorySection
      title={t("alerts.title")}
      description={t("alerts.subtitle")}
      icon={<CalendarClock aria-hidden="true" className="size-5 text-primary" />}
    >
      <div className="flex flex-col gap-4">
        {/*
         * Les gestes d'export et d'impression des lots et des alertes
         * (`FCT-510`) : ils portent les mêmes données que les listes
         * ci-dessous — les lots **tous**, les alertes **J-30**.
         */}
        <StockBatchesActions />

        {alerts.length === 0 ? (
          <InventoryEmptyState variant="batches" title={t("alerts.empty")} />
        ) : null}

        {expired.length === 0 ? null : (
          <section className="flex flex-col gap-2">
            <h3 className="type-heading text-destructive-text">
              {t("alerts.expiredTitle")}
            </h3>
            {/*
              La liste est **non interactive** : elle adopte la densité
              `compact` (36 px) — la règle « jamais de densité compacte sur
              une cible tactile » reste donc respectée.
            */}
            <ul data-density="compact" className="flex flex-col gap-2">
              {expired.map((alert) => (
                <li
                  key={`${alert.productId}-${alert.batchNumber}`}
                  className="flex min-h-row flex-col gap-1 rounded-card border border-destructive/40 bg-destructive-subtle px-4 py-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="type-body font-medium text-foreground">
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
                  <span className="type-caption text-muted-foreground">
                    {t("alerts.batch", { batch: alert.batchNumber })}
                  </span>
                  <span className="type-caption text-muted-foreground">
                    {t("alerts.quantity", {
                      quantity: alert.quantity,
                      unit: alert.unit,
                    })}
                  </span>
                  <span className="type-caption text-muted-foreground">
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
            <h3 className="type-heading text-foreground">
              {t("alerts.expiringTitle")}
            </h3>
            <ul data-density="compact" className="flex flex-col gap-2">
              {expiring.map((alert) => (
                <li
                  key={`${alert.productId}-${alert.batchNumber}`}
                  className="flex min-h-row flex-col gap-1 rounded-card border border-border-subtle bg-surface-2 px-4 py-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="type-body font-medium text-foreground">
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
                  <span className="type-caption text-muted-foreground">
                    {t("alerts.batch", { batch: alert.batchNumber })}
                  </span>
                  <span className="type-caption text-muted-foreground">
                    {t("alerts.quantity", {
                      quantity: alert.quantity,
                      unit: alert.unit,
                    })}
                  </span>
                  <span className="type-caption text-muted-foreground">
                    {t("alerts.expiration", {
                      date: dateFormat.format(new Date(alert.expirationDate)),
                    })}
                  </span>

                  {alert.discount === null ? null : alert.discount.isProfitable ? (
                    <span className="type-body font-medium text-amount tabular-nums text-primary">
                      {t("alerts.discount", {
                        rate: alert.discount.rate ?? 0,
                        price: formatFCFA(alert.discount.suggestedPrice),
                      })}
                    </span>
                  ) : (
                    <span className="type-body font-medium text-destructive-text">
                      {t("alerts.notProfitable")}
                    </span>
                  )}

                  {alert.discount === null ? null : (
                    <span className="type-caption text-amount tabular-nums text-muted-foreground">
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
      </div>
    </InventorySection>
  );
}
