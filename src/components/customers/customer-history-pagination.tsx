"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  buildCustomerHistoryHref,
  type CustomerHistoryQueryState,
} from "@/lib/customers-history-query";

/**
 * **Pagination de l'historique client** — `FCT-706`, `D9` de l'architecte
 * (sous-lot `P4.2c`), et `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## La pagination reste **côté serveur** (`D9`)
 *
 * Le client ne reçoit jamais l'historique complet : il reçoit **une page**
 * de ventes et **une page** de dettes. La pagination réécrit l'URL à partir
 * de l'état courant : la page affichée reste **partageable**.
 *
 * ## Le **squelette** couvre le rechargement (`P10.3`)
 *
 * La navigation est faite dans une **transition** React : le composant sait
 * donc que la page suivante est en cours de chargement. Pendant ce temps,
 * les boutons cèdent la place à un **squelette** — la forme de ce qui
 * arrive, et non un texte d'attente.
 *
 * ## Aucun composant client n'atteint la base
 *
 * Le composant ne fait que réécrire l'URL : la lecture reste l'affaire du
 * **serveur** (`NFR-03`).
 */

/** Portée de la pagination — les achats ou les dettes. */
export type CustomerHistoryPaginationScope = "sales" | "debts";

/** Propriétés de la pagination de l'historique. */
export interface CustomerHistoryPaginationProps {
  /** Identifiant du client (`Customer.id`). */
  readonly customerId: string;
  /** État de pagination courant (issu de l'URL). */
  readonly state: CustomerHistoryQueryState;
  /** Page courante (1-based). */
  readonly page: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
  /** Portée de la pagination. */
  readonly scope: CustomerHistoryPaginationScope;
}

/**
 * Pagination de l'historique client.
 *
 * @param props Propriétés de la pagination.
 * @returns La pagination.
 */
export function CustomerHistoryPagination({
  customerId,
  state,
  page,
  pageCount,
  scope,
}: CustomerHistoryPaginationProps) {
  const t = useTranslations("customers");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  /**
   * Navigue vers une autre page de l'historique.
   *
   * @param target Page demandée (1-based).
   */
  function navigate(target: number): void {
    const href =
      scope === "sales"
        ? buildCustomerHistoryHref(customerId, { ...state, salesPage: target })
        : buildCustomerHistoryHref(customerId, { ...state, debtsPage: target });

    startTransition(() => {
      router.push(href);
    });
  }

  if (pageCount <= 1) {
    return null;
  }

  if (isPending) {
    /*
     * Le **squelette** : les deux boutons de navigation cèdent la place à
     * la forme de ce qui arrive.
     */
    return (
      <div
        aria-busy="true"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <Skeleton className="h-touch w-32 rounded-control" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-touch w-32 rounded-control" />
      </div>
    );
  }

  const label =
    scope === "sales"
      ? t("history.pagination.sales", { page, count: pageCount })
      : t("history.pagination.debts", { page, count: pageCount });

  return (
    <nav
      aria-label={label}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      {page > 1 ? (
        <Button
          variant="outline"
          onClick={() => {
            navigate(page - 1);
          }}
        >
          <ChevronLeft aria-hidden="true" />
          {t("history.pagination.previous")}
        </Button>
      ) : (
        <span />
      )}

      <span className="type-body text-muted-foreground">{label}</span>

      {page < pageCount ? (
        <Button
          variant="outline"
          onClick={() => {
            navigate(page + 1);
          }}
        >
          {t("history.pagination.next")}
          <ChevronRight aria-hidden="true" />
        </Button>
      ) : (
        <span />
      )}
    </nav>
  );
}
