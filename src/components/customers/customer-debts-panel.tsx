"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useTransition } from "react";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { buildCustomersHref, type CustomersQueryState } from "@/lib/customers-query";
import { formatFCFA } from "@/lib/format";
import {
  CUSTOMER_DEBT_LEVEL_LABEL_KEYS,
  CUSTOMER_DEBT_SORT_KEYS,
  CUSTOMER_DEBT_SORT_LABEL_KEYS,
  isCustomerDebtSortKey,
  type CustomerDebtView,
} from "@/lib/customers-types";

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
}: CustomerDebtsPanelProps) {
  const t = useTranslations("customers");
  const format = useFormatter();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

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
          {debts.map((debt) => (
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
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
