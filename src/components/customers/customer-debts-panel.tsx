"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { History } from "lucide-react";
import { useCallback, useState, useTransition } from "react";

import { CreditGaugeView } from "@/components/customers/credit-gauge";
import { DebtRefundDialog } from "@/components/customers/debt-refund-dialog";
import { DebtWhatsAppReminder } from "@/components/customers/debt-whatsapp-reminder";
import { IllustratedEmptyState } from "@/components/analytics/illustrated-empty-state";
import { SkeletonRows } from "@/components/analytics/pattern-kit";
import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { callServerAction } from "@/lib/action-result";
import type { DebtRefundActionResult } from "@/lib/customers-debt-refund";
import {
  buildCustomersHref,
  CUSTOMERS_BASE_PATH,
  type CustomersQueryState,
} from "@/lib/customers-query";
import { formatFCFA } from "@/lib/format";
import {
  CUSTOMER_DEBT_LEVEL_LABEL_KEYS,
  CUSTOMER_DEBT_SORT_KEYS,
  CUSTOMER_DEBT_SORT_LABEL_KEYS,
  type CustomerDebtView,
} from "@/lib/customers-types";
import type { WhatsAppReminderMap } from "@/lib/customers-whatsapp";

/**
 * **Carnet de dettes** — `FCT-703`, `RG-018`, décision `D7` de l'architecte
 * (sous-lot `P4.1`), et `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Le composant est **unique** (`D1`, sous-lot `P6.2 bis`)
 *
 * Le carnet est rendu par **deux** écrans : `/customers` (carnet complet) et
 * `/debts` (vue dettes). Le composant n'est **pas** dupliqué : le chemin de
 * base du tri est **paramétré** (`basePath`), et la jauge du plafond
 * consommé est **conditionnelle** (`showGauge`) — `/customers` garde son
 * rendu actuel, la vue dettes porte la jauge exigée par `FCT-703`.
 *
 * ## Les **deux** écrans encaissent, par la **même** action (`D4`, `P7.2`)
 *
 * Le composant **n'importe aucun module `"use server"`** : l'action
 * d'encaissement est **injectée par la page** qui porte le carnet
 * (`onRefund`), et l'habilitation est calculée **côté serveur**
 * (`canRefund`). Les deux écrans `/customers` et `/debts` encaissent donc par
 * la **même** action — le module `"use server"` **dédié**
 * `src/server/customers/debt-payment-actions.ts` — et l'accès n'est **pas
 * élargi** : la permission requise reste `debts` (`D3`).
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
 * ### La validation de la clé de tri n'est pas supprimée (`P10.3`)
 *
 * Les tri sont désormais des **pastilles** : leurs clés viennent de la
 * liste typée `CUSTOMER_DEBT_SORT_KEYS`, donc la clé **ne peut pas** être
 * invalide. La **validation d'URL** reste inchangée et **côté serveur** :
 * `parseCustomersQuery()` vérifie la clé reçue avec
 * `isCustomerDebtSortKey()` et retombe sur le tri par défaut si elle est
 * inconnue — la preuve `P41` (`p41-domain.test.ts`) vérifie exactement ce
 * comportement, et il n'a pas été touché.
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
 *
 * ## La restructuration de la section (`P10.3`)
 *
 * - **grappe** : le carnet est une `card` (plan 1, bordure 1 px, `elev-1`)
 *   dont l'en-tête porte le titre et le **tri en pastilles** ;
 * - **tri en pastilles** : les cinq tris sont des **pastilles** (boutons
 *   `ghost` à 48 px, `aria-pressed`) — le tri actif est **visible**, sans
 *   dépendre de la seule couleur ;
 * - **action primaire par ligne** : « Encaisser un remboursement » est le
 *   bouton de marque de la ligne ; « Fiche client » et la relance WhatsApp
 *   restent en `outline` ;
 * - **montants alignés à droite** en chiffres **tabulaires** (`UI-04`) ;
 * - **squelette** pendant le re-tri, **état vide illustré** sinon.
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
   *
   * Elle ne suffit pas : le gestionnaire (`onRefund`) doit être fourni par
   * l'écran. Les deux écrans `/customers` et `/debts` le fournissent (sous-lot
   * `P7.2`, `D4`) ; un écran qui ne le fournit pas reste un **écran de
   * lecture** : ni bouton ni dialogue de remboursement ne sont rendus.
   */
  readonly canRefund?: boolean;
  /**
   * Relances WhatsApp **composées par le serveur**, indexées par
   * identifiant de dette (`FCT-705`, `C1`).
   *
   * Une dette **absente** de cette table n'est **pas relançable** : son
   * client n'a pas de téléphone exploitable (`D9`).
   */
  readonly reminders: WhatsAppReminderMap;
  /**
   * Gestionnaire de l'**encaissement d'un remboursement** — `FCT-704`.
   *
   * Il est **injecté par l'écran** qui porte le carnet, et non importé par le
   * composant : le panneau est ainsi **partagé** par `/customers` et `/debts`
   * sans qu'aucun composant client n'atteigne un module `"use server"`
   * (sous-lot `P7.2`, `D2`, `AN-P6.2BIS-1`).
   *
   * `undefined` ⇒ l'écran est un **écran de lecture** : ni bouton ni
   * dialogue de remboursement ne sont rendus.
   */
  readonly onRefund?: (
    formData: FormData,
  ) => Promise<DebtRefundActionResult>;
  /**
   * Chemin de base de l'écran qui porte le carnet — `/customers` par
   * défaut, `/debts` pour la vue dettes (sous-lot `P6.2 bis`, `D1`).
   *
   * Le tri vit dans l'URL : il doit **revenir sur l'écran qui l'a
   * déclenché**. Le composant reste **unique** : seule la base du chemin
   * change.
   */
  readonly basePath?: string;
  /**
   * `true` si la **jauge du plafond consommé** doit être rendue dans la vue
   * dettes (`FCT-703`, `RG-015`).
   *
   * Elle est **conditionnelle** : sur `/customers`, la jauge est déjà portée
   * par la liste des clients — la rendre de nouveau sous chaque dette y
   * serait redondant (décision `D3` de l'architecte, sous-lot `P6.2 bis`).
   */
  readonly showGauge?: boolean;
  /**
   * `true` si le **titre** de la section doit être rendu.
   *
   * L'écran `/debts` porte son propre titre (`h2`) : le panneau y rend donc
   * son titre de section (`h3`) **une seule fois** (`D3`, sous-lot `P6.2
   * bis`).
   */
  readonly showHeading?: boolean;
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
  canRefund = false,
  reminders,
  onRefund,
  basePath = CUSTOMERS_BASE_PATH,
  showGauge = false,
  showHeading = true,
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
        router.push(buildCustomersHref(next, basePath));
      });
    },
    [basePath, router],
  );

  return (
    <section className="flex flex-col gap-4" aria-busy={isPending}>
      <Card>
        <CardHeader className="flex-col gap-3">
          {showHeading ? (
            <CardTitle>{t("debts.title")}</CardTitle>
          ) : null}

          <p className="type-body tabular-nums text-muted-foreground">
            {t("debts.summary", {
              count: total,
              amount: formatFCFA(totalOutstanding, { withCurrency: false }),
            })}
          </p>

          {/*
           * Le **tri en pastilles** (`P10.3`) : les cinq tris sont des
           * boutons `ghost` de 48 px. L'état actif est porté par
           * `aria-pressed` — l'information ne dépend donc **jamais** de la
           * seule couleur (`NFR-07`).
           */}
          <div
            role="group"
            aria-label={t("debts.sortLabel")}
            className="flex flex-wrap items-center gap-2"
          >
            {CUSTOMER_DEBT_SORT_KEYS.map((sort) => {
              const isActive = state.sort === sort;

              return (
                <Button
                  key={sort}
                  variant="ghost"
                  size="sm"
                  aria-pressed={isActive}
                  className="rounded-pill border border-border-subtle aria-pressed:border-primary aria-pressed:bg-surface-2 aria-pressed:text-foreground"
                  onClick={() => {
                    navigate({ ...state, sort, page: 1 });
                  }}
                >
                  {t(CUSTOMER_DEBT_SORT_LABEL_KEYS[sort])}
                </Button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {isPending ? (
            /*
             * Le **squelette** pendant le re-tri : la forme des lignes
             * attendues est déjà visible, et le carnet ne clignote pas.
             */
            <SkeletonRows rows={3} />
          ) : debts.length === 0 ? (
            <IllustratedEmptyState
              variant="debts"
              title={t("debts.emptyTitle")}
              description={t("debts.emptyDescription")}
            />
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
                    <Card className="flex flex-col gap-3 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-col gap-1">
                          <p className="type-heading truncate text-foreground">
                            {debt.customerName}
                          </p>
                          <p className="type-body truncate text-muted-foreground">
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

                      {/*
                       * Le **reste dû** est **aligné à droite** et tabulaire
                       * (`UI-04`) : les colonnes de montants d'un carnet de
                       * dettes se comparent à l'œil.
                       */}
                      <div className="flex flex-wrap items-baseline justify-between gap-3">
                        <Amount
                          value={debt.remainingAmount}
                          size="title"
                          className="text-foreground"
                        />
                        <p className="type-body text-muted-foreground">
                          {t("debts.dueOn", {
                            date: format.dateTime(
                              new Date(`${debt.dueDate}T12:00:00`),
                              { dateStyle: "short" },
                            ),
                          })}
                        </p>
                      </div>

                      {debt.daysLate > 0 ? (
                        <p className="type-caption text-destructive-text">
                          {t("debts.daysLate", { count: debt.daysLate })}
                        </p>
                      ) : null}

                      {/*
                       * La **jauge du plafond consommé** est rendue dans la vue
                       * dettes (`FCT-703`, `RG-015`) : elle est calculée par le
                       * serveur et rendue **tel quel** par `CreditGaugeView` —
                       * aucune jauge n'est réinventée ici (`D1`).
                       *
                       * Elle est **conditionnelle** : sur `/customers`, la liste
                       * des clients porte déjà la jauge de chaque client
                       * (`D3`, sous-lot `P6.2 bis`).
                       */}
                      {showGauge ? (
                        <CreditGaugeView
                          gauge={debt.gauge}
                          consumedLabel={t("list.outstanding", {
                            amount: formatFCFA(debt.outstanding, {
                              withCurrency: false,
                            }),
                          })}
                          limitLabel={formatFCFA(debt.creditLimit, {
                            withCurrency: false,
                          })}
                        />
                      ) : null}

                      {/*
                       * Les actions de la ligne : « Encaisser un
                       * remboursement » est l'**action primaire** de la ligne
                       * (`P10.3`) ; « Fiche client » et la relance WhatsApp
                       * restent en `outline`.
                       */}
                      <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                        {canRefund && onRefund !== undefined ? (
                          <Button
                            onClick={() => {
                              setRefunded(debt);
                              setIsRefundOpen(true);
                            }}
                          >
                            {t("refund.action")}
                          </Button>
                        ) : null}

                        {/*
                         * Le lien vers la **fiche client** ouvre la route
                         * `/customers/<id>` (`FCT-706`) : elle porte
                         * l'historique, la fidélité et le CRUD du client. Le
                         * lien est donc valide depuis `/customers` **et**
                         * depuis `/debts` (`D4`, sous-lot `P6.2 bis`).
                         */}
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/customers/${debt.customerId}`}>
                            <History aria-hidden="true" />
                            {t("debts.openCustomer")}
                          </Link>
                        </Button>
                      </div>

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
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/*
       * Le dialogue de remboursement est un **composant** de l'écran
       * clients (`D1`) : il n'ouvre aucune route et ne transporte aucun
       * secret dans l'URL (`D15`).
       *
       * Il n'est rendu que si l'écran a **injecté** le gestionnaire : les
       * écrans `/customers` et `/debts` le font tous les deux (sous-lot
       * `P7.2`).
       */}
      {onRefund === undefined ? null : (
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
              async () => onRefund(formData),
              {
                ok: false,
                code: "unknown",
                paymentId: null,
                receipt: null,
              },
            );

            if (result.ok) {
              /*
               * Le carnet est **rafraîchi** : le solde restant dû affiché
               * vient alors du **serveur** (`D2`), jamais d'un calcul local.
               */
              startTransition(() => {
                router.refresh();
              });
            }

            return result;
          }}
        />
      )}
    </section>
  );
}
