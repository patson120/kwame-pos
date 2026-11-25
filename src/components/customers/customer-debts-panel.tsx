"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";

import { DebtRefundDialog } from "@/components/customers/debt-refund-dialog";
import { DebtWhatsAppReminder } from "@/components/customers/debt-whatsapp-reminder";
import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { callServerAction } from "@/lib/action-result";
import type { DebtRefundActionResult } from "@/lib/customers-debt-refund";
import { buildCustomersHref, type CustomersQueryState } from "@/lib/customers-query";
import { formatFCFA } from "@/lib/format";
import {
  CUSTOMER_DEBT_LEVEL_LABEL_KEYS,
  CUSTOMER_DEBT_SORT_KEYS,
  CUSTOMER_DEBT_SORT_LABEL_KEYS,
  isCustomerDebtSortKey,
  type CustomerDebtView,
} from "@/lib/customers-types";
import type { WhatsAppReminderMap } from "@/lib/customers-whatsapp";
import { recordDebtPaymentAction } from "@/server/customers/actions";

/**
 * **Carnet de dettes** — `FCT-703`, `RG-018`, décision `D7` de l'architecte
 * (sous-lot `P4.1`).
 *
 * ## Les statuts sont **calculés** par le serveur
 *
 * 🟢 en cours · 🟡 échéance proche · 🔴 en retard : le composant ne
 * **re-dérive** rien, il affiche l'état calculé par le serveur à la date du
 * jour d'affaires camerounais (`D7`). Un statut n'est donc **jamais** écrit
 * en base par la simple consultation de l'écran.
 *
 * ## Le tri est **choisi par l'utilisateur**
 *
 * Le tri par défaut place **en tête** les dettes de **plus de 30 jours** de
 * retard (`RG-018`) ; l'utilisateur peut ensuite trier par statut, par
 * montant, par échéance ou par nom. Le tri est appliqué **côté serveur** :
 * l'URL porte l'état, le serveur renvoie la liste ordonnée (`D12`).
 *
 * ## Le carnet ne liste que les dettes **non soldées**
 *
 * Une dette remboursée (`P3.8c`) n'est plus due : elle ne fait plus partie
 * de l'encours (`D6`) ni de ce carnet. Son historique complet est livré par
 * `P4.2`.
 *
 * ## La relance WhatsApp est **composée au rendu** (`FCT-705`, `C1`)
 *
 * Le message et le lien `wa.me` sont produits **par le serveur** et reçus
 * dans `reminders` : le composant n'en calcule **rien**. Une dette **absente**
 * de `reminders` est une dette **non relançable** — son client n'a pas de
 * téléphone exploitable — et l'interface ne rend **rien** pour elle (`D9`).
 */

/** Propriétés du carnet de dettes. */
export interface CustomerDebtsPanelProps {
  /** Dettes non soldées, triées par le serveur. */
  readonly debts: readonly CustomerDebtView[];
  /** Nombre total de dettes non soldées. */
  readonly total: number;
  /** Total des restes dus (chaîne décimale exacte). */
  readonly totalOutstanding: string;
  /** État de recherche courant (issu de l'URL). */
  readonly state: CustomersQueryState;
  /**
   * `true` si la session peut encaisser un remboursement de dette
   * (permission `debts`, `D3`).
   */
  readonly canRefund: boolean;
  /**
   * Relances WhatsApp **composées par le serveur**, indexées par
   * identifiant de dette (`FCT-705`, `C1`).
   *
   * Une dette **absente** de cette table n'est **pas relançable** : son
   * client n'a pas de téléphone exploitable (`D9`).
   */
  readonly reminders: WhatsAppReminderMap;
}

/**
 * Carnet de dettes.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function CustomerDebtsPanel({
  debts,
  total,
  totalOutstanding,
  state,
  canRefund,
  reminders,
}: CustomerDebtsPanelProps) {
  const t = useTranslations("customers");
  const format = useFormatter();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [refunded, setRefunded] = useState<CustomerDebtView | null>(null);
  const [isRefundOpen, setIsRefundOpen] = useState(false);

  /**
   * Navigue vers une nouvelle URL de l'écran clients.
   *
   * @param next État de recherche cible.
   */
  const navigate = useCallback(
    (next: CustomersQueryState): void => {
      startTransition(() => {
        router.push(buildCustomersHref(next));
      });
    },
    [router],
  );

  return (
    <section className="flex flex-col gap-4" aria-busy={isPending}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="font-display text-lg font-semibold tracking-tight">
            {t("debts.title")}
          </h3>
          <p className="text-sm text-muted-foreground">
            {t("debts.summary", {
              count: total,
              amount: formatFCFA(totalOutstanding, { withCurrency: false }),
            })}
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-64">
          <label
            htmlFor="customer-debts-sort"
            className="text-sm font-medium leading-none"
          >
            {t("debts.sortLabel")}
          </label>
          <Select
            value={state.sort}
            onValueChange={(value) => {
              if (!isCustomerDebtSortKey(value)) {
                return;
              }

              navigate({ ...state, sort: value, page: 1 });
            }}
          >
            <SelectTrigger id="customer-debts-sort">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CUSTOMER_DEBT_SORT_KEYS.map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {t(CUSTOMER_DEBT_SORT_LABEL_KEYS[sort])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {debts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col gap-2 py-8 text-center">
            <p className="font-medium">{t("debts.emptyTitle")}</p>
            <p className="text-sm text-muted-foreground">
              {t("debts.emptyDescription")}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {debts.map((debt) => {
            /*
             * La relance est **composée par le serveur** (`C1`) : elle est
             * absente de `reminders` lorsque le client n'a pas de téléphone
             * exploitable (`D9`).
             */
            const reminder = reminders[debt.id];

            return (
              <li key={debt.id}>
                <Card>
                  <CardContent className="flex flex-col gap-3 pt-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <p className="font-semibold">{debt.customerName}</p>
                        <p className="text-sm text-muted-foreground">
                          {debt.customerPhone}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            debt.level === "overdue"
                              ? "destructive"
                              : debt.level === "dueSoon"
                                ? "warning"
                                : "success"
                          }
                        >
                          {t(CUSTOMER_DEBT_LEVEL_LABEL_KEYS[debt.level])}
                        </Badge>
                        {debt.isUrgent ? (
                          <Badge variant="destructive">
                            {t("debts.urgent")}
                          </Badge>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <Amount
                        value={debt.remainingAmount}
                        className="text-base font-semibold"
                      />
                      <p className="text-sm text-muted-foreground">
                        {t("debts.dueOn", {
                          date: format.dateTime(
                            new Date(`${debt.dueDate}T12:00:00`),
                            { dateStyle: "short" },
                          ),
                        })}
                      </p>
                    </div>

                    {debt.daysLate > 0 ? (
                      <p className="text-xs text-destructive">
                        {t("debts.daysLate", { count: debt.daysLate })}
                      </p>
                    ) : null}

                    {/*
                     * L'action de remboursement est portée par **chaque dette
                     * non soldée** (`D1`) : elle est un composant de
                     * `/customers`, et non une nouvelle route.
                     */}
                    {canRefund ? (
                      <div>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setRefunded(debt);
                            setIsRefundOpen(true);
                          }}
                        >
                          {t("refund.action")}
                        </Button>
                      </div>
                    ) : null}

                    {/*
                     * La relance WhatsApp est proposée sur **chaque dette non
                     * soldée** (`FCT-705`, `D1`) — mais **seulement** si le
                     * serveur a pu la composer : une dette **absente** de
                     * `reminders` est celle d'un client dont le téléphone est
                     * inexploitable. Ce qui n'est pas applicable n'est **pas
                     * rendu** (`D9`) : la dette reste visible et relançable par
                     * un autre canal.
                     */}
                    {reminder === undefined ? null : (
                      <DebtWhatsAppReminder reminder={reminder} />
                    )}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {/*
       * Le dialogue de remboursement est un **composant** de l'écran
       * clients (`D1`) : il n'ouvre aucune route et ne transporte aucun
       * secret dans l'URL (`D15`).
       */}
      <DebtRefundDialog
        open={isRefundOpen}
        onOpenChange={(open) => {
          setIsRefundOpen(open);

          if (!open) {
            setRefunded(null);
          }
        }}
        debt={refunded}
        onSubmit={async (formData) => {
          const result = await callServerAction<DebtRefundActionResult>(
            async () => recordDebtPaymentAction(formData),
            {
              ok: false,
              code: "unknown",
              paymentId: null,
              receipt: null,
            },
          );

          if (result.ok) {
            /*
             * Le carnet est **rafraîchi** : le solde restant dû affiché vient
             * alors du **serveur** (`D2`), jamais d'un calcul local.
             */
            startTransition(() => {
              router.refresh();
            });
          }

          return result;
        }}
      />
    </section>
  );
}
