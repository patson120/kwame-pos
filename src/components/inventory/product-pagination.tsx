"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { Button } from "@/components/ui/button";
import {
  buildInventoryHref,
  type InventoryQueryState,
} from "@/lib/inventory-query";

/**
 * Pagination du catalogue produit — `FCT-501`.
 *
 * La pagination est **serveur** : le nombre de pages est connu du serveur, et
 * le changement de page **réécrit l'URL** (`?page=…`). La liste n'est jamais
 * recalculée dans le client : seule la page demandée est lue en base.
 */

/** Propriétés de la pagination. */
export interface ProductPaginationProps {
  /** Page courante (1-based). */
  readonly page: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
  /** État de recherche courant, transmis dans l'URL. */
  readonly state: InventoryQueryState;
}

/**
 * Pagination du catalogue.
 *
 * @param props Propriétés de la pagination.
 * @returns La barre de pagination.
 */
export function ProductPagination({
  page,
  pageCount,
  state,
}: ProductPaginationProps) {
  const t = useTranslations("products");
  const router = useRouter();

  /**
   * Navigue vers une autre page du catalogue.
   *
   * @param targetPage Page demandée.
   */
  const goToPage = useCallback(
    (targetPage: number): void => {
      router.push(buildInventoryHref({ ...state, page: targetPage }));
    },
    [router, state],
  );

  if (pageCount <= 1) {
    return null;
  }

  return (
    <nav
      aria-label={t("pagination.pageInfo", { page, count: pageCount })}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <Button
        variant="outline"
        disabled={page <= 1}
        onClick={() => {
          goToPage(page - 1);
        }}
      >
        <ChevronLeft aria-hidden="true" />
        {t("pagination.previous")}
      </Button>

      <span className="type-body text-muted-foreground">
        {t("pagination.pageInfo", { page, count: pageCount })}
      </span>

      <Button
        variant="outline"
        disabled={page >= pageCount}
        onClick={() => {
          goToPage(page + 1);
        }}
      >
        {t("pagination.next")}
        <ChevronRight aria-hidden="true" />
      </Button>
    </nav>
  );
}
