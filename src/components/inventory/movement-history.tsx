"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { History } from "lucide-react";
import { useState } from "react";

import { InventoryEmptyState } from "@/components/inventory/inventory-empty-state";
import { InventorySection } from "@/components/inventory/inventory-section";
import { MovementFilters } from "@/components/inventory/movement-filters";
import { StockHistoryActions } from "@/components/inventory/stock-history-actions";
import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  buildMovementHref,
  type MovementQueryState,
} from "@/lib/movement-query";
import {
  MOVEMENT_TYPE_LABEL_KEYS,
  movementReasonMessageKey,
  type MovementListResult,
  type MovementProductOption,
} from "@/lib/movement-types";

/**
 * Historique des mouvements de stock — `FCT-506`.
 *
 * ## Ce que montre l'historique
 *
 * Chaque ligne porte le **type** du mouvement (les **sept** catégories de
 * `MovementType` sont couvertes), la **quantité signée**, le **coût
 * unitaire**, le **motif**, l'**auteur**, l'**horodatage** et, pour les
 * mouvements de vente, la **référence du ticket** (`saleId` — §16.4,
 * livrable 2.7).
 *
 * ## Les libellés sont **traduits**, les identifiants sont **stables**
 *
 * Le `type` est un **identifiant métier** enregistré en base : il n'est
 * jamais traduit *dans* la base (`I18N-03`, arbitrage `P2.2`). Son libellé
 * humain est **dérivé à la lecture** (`MOVEMENT_TYPE_LABEL_KEYS`). Il en va
 * de même pour les motifs qui sont des identifiants (`BATCH_RECEIPT`,
 * `PACK_BREAKDOWN`, `PURCHASE_ORDER`) ; un motif **saisi** par l'opérateur
 * est affiché tel quel : l'application ne l'interprète pas.
 *
 * ## La pagination est **côté serveur**
 *
 * Le client ne reçoit jamais l'historique complet : il reçoit **une page**.
 * Les liens de pagination reconstruisent l'URL à partir de l'état de
 * recherche, de sorte que la page affichée reste partageable.
 *
 * ## Le tableau est **collant** et **dense**
 *
 * L'en-tête de tableau est **collant** (`sticky top-0`, `surface-1`,
 * bordure basse) : au défilement d'un historique long, le lecteur sait
 * toujours dans quelle colonne il se trouve (`CDC v2.32` § 4.3, pattern
 * « en-tête de tableau collant »). Les lignes sont **alignées** sur la
 * grille de densité (`min-h-row`) et les colonnes numériques sont
 * **alignées à droite** en chiffres **tabulaires** (`UI-04`).
 *
 * ## Densité : **jamais** de compacte sur une cible tactile
 *
 * Le mode `compact` (36 px) est **exclu** de toute cible tactile
 * (`CDC v2.32` § 4.3, n° 8). Chaque ligne porte un **lien** vers la fiche du
 * produit : l'historique reste donc en densité `comfortable` (48 px).
 */
export interface MovementHistoryProps {
  /** Page de mouvements lue en base. */
  readonly result: MovementListResult;
  /** État de recherche courant (issu de l'URL). */
  readonly state: MovementQueryState;
  /** Produits proposés par le filtre « produit ». */
  readonly products: readonly MovementProductOption[];
}

/**
 * Historique des mouvements de stock.
 *
 * @param props Propriétés de l'historique.
 * @returns Le tableau des mouvements.
 */
export function MovementHistory({
  result,
  state,
  products,
}: MovementHistoryProps) {
  const t = useTranslations("movements");
  const tc = useTranslations("common");
  const locale = useLocale();

  /*
   * L'état de navigation est **remonté** par la barre de filtres : pendant
   * une navigation, l'historique affiche un **squelette** (`CDC v2.32` § 4.3,
   * pattern « squelette ») au lieu de la page précédente — le lecteur voit
   * que la liste se recharge, sans perte du contexte.
   */
  const [pending, setPending] = useState(false);

  const numberFormat = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 3,
  });

  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  });

  return (
    <InventorySection
      title={t("count", { count: result.total })}
      icon={<History aria-hidden="true" className="size-5 text-primary" />}
      footer={
        result.pageCount > 1 ? (
          <div className="flex items-center justify-between gap-3">
            {result.page > 1 ? (
              <Button variant="outline" asChild>
                <Link href={buildMovementHref({ ...state, page: result.page - 1 })}>
                  {t("pagination.previous")}
                </Link>
              </Button>
            ) : (
              <span />
            )}

            <span className="type-body text-muted-foreground">
              {t("pagination.page", {
                page: result.page,
                pageCount: result.pageCount,
              })}
            </span>

            {result.page < result.pageCount ? (
              <Button variant="outline" asChild>
                <Link href={buildMovementHref({ ...state, page: result.page + 1 })}>
                  {t("pagination.next")}
                </Link>
              </Button>
            ) : (
              <span />
            )}
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {/*
         * Les gestes d'export et d'impression portent les **mêmes filtres**
         * que l'historique affiché : le fichier et le document imprimé
         * décrivent donc exactement le périmètre lu à l'écran (`FCT-510`).
         */}
        <StockHistoryActions state={state} />

        <MovementFilters
          state={state}
          products={products}
          onPendingChange={setPending}
        />

        {pending ? (
          <MovementTableSkeleton label={tc("loading")} />
        ) : result.items.length === 0 ? (
          <InventoryEmptyState variant="movements" title={t("empty")} />
        ) : (
          <div className="max-h-[70dvh] overflow-auto rounded-field border border-border-subtle">
            <table className="w-full min-w-[56rem] border-collapse">
              <thead className="sticky top-0 z-10 bg-surface-1">
                <tr className="border-b border-border-subtle">
                  <th
                    scope="col"
                    className="sticky left-0 z-20 bg-surface-1 px-3 py-3 text-left type-label text-muted-foreground"
                  >
                    {t("columns.date")}
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3 text-left type-label text-muted-foreground"
                  >
                    {t("columns.product")}
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3 text-left type-label text-muted-foreground"
                  >
                    {t("columns.type")}
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3 text-right type-label text-muted-foreground"
                  >
                    {t("columns.quantity")}
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3 text-right type-label text-muted-foreground"
                  >
                    {t("columns.unitCost")}
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3 text-left type-label text-muted-foreground"
                  >
                    {t("columns.reason")}
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3 text-left type-label text-muted-foreground"
                  >
                    {t("columns.author")}
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3 text-left type-label text-muted-foreground"
                  >
                    {t("columns.sale")}
                  </th>
                </tr>
              </thead>

              <tbody>
                {result.items.map((movement) => {
                  const reasonKey = movementReasonMessageKey(
                    movement.reason ?? "",
                  );

                  const isEntry = movement.quantity > 0;

                  return (
                    <tr
                      key={movement.id}
                      className="group h-row border-b border-border-subtle transition-colors duration-fast ease-clay last:border-b-0 hover:bg-surface-2"
                    >
                      <td className="sticky left-0 z-10 whitespace-nowrap bg-surface-1 px-3 py-2 type-body text-muted-foreground group-hover:bg-surface-2">
                        {dateFormat.format(new Date(movement.createdAt))}
                      </td>

                      <td className="max-w-[16rem] px-3 py-2">
                        <Link
                          className="type-body block truncate font-medium text-foreground underline-offset-2 hover:underline"
                          href={buildMovementHref({
                            ...state,
                            productId: movement.productId,
                            page: 1,
                          })}
                        >
                          {movement.productName}
                        </Link>
                      </td>

                      <td className="px-3 py-2">
                        <Badge variant={isEntry ? "success" : "outline"}>
                          {t(MOVEMENT_TYPE_LABEL_KEYS[movement.type])}
                        </Badge>
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 text-right type-body font-medium text-amount tabular-nums">
                        {isEntry ? "+" : ""}
                        {numberFormat.format(movement.quantity)} {movement.unit}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <Amount value={movement.unitCost} />
                      </td>

                      <td className="max-w-[14rem] px-3 py-2 type-body text-muted-foreground">
                        <span className="block truncate">
                          {movement.reason === null
                            ? "—"
                            : reasonKey === null
                              ? movement.reason
                              : t(reasonKey)}
                        </span>
                      </td>

                      <td className="max-w-[10rem] px-3 py-2 type-body text-muted-foreground">
                        <span className="block truncate">
                          {movement.authorName ?? t("unknownAuthor")}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 type-body text-muted-foreground">
                        {movement.saleReference ?? "—"}
                      </td>
                    </tr>
                  );
                })}
                </tbody>
              </table>
          </div>
        )}
      </div>
    </InventorySection>
  );
}

/** Propriétés du {@link MovementTableSkeleton}. */
interface MovementTableSkeletonProps {
  /** Libellé annoncé pendant le chargement. */
  readonly label: string;
}

/**
 * Squelette de chargement de l'historique — `CDC v2.32` § 4.3, pattern
 * « squelette » : il occupe **la forme de la future donnée** (lignes de
 * tableau), jamais un simple texte.
 *
 * @param props Propriétés du squelette.
 * @returns Le squelette.
 */
function MovementTableSkeleton({ label }: MovementTableSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="flex flex-col gap-2 rounded-field border border-border-subtle bg-surface-1 p-3"
    >
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <div key={row} className="flex items-center gap-3" aria-hidden="true">
          <Skeleton className="h-5 w-28 rounded-field" />
          <Skeleton className="h-5 w-40 rounded-field" />
          <Skeleton className="h-5 w-24 rounded-field" />
          <Skeleton className="ml-auto h-5 w-20 rounded-field" />
        </div>
      ))}
    </div>
  );
}
