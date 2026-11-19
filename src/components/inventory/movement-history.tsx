import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildMovementHref,
  type MovementQueryState,
} from "@/lib/movement-query";
import {
  MOVEMENT_TYPE_LABEL_KEYS,
  movementReasonMessageKey,
  type MovementListResult,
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
 */
export interface MovementHistoryProps {
  /** Page de mouvements lue en base. */
  readonly result: MovementListResult;
  /** État de recherche courant (issu de l'URL). */
  readonly state: MovementQueryState;
}

/**
 * Historique des mouvements de stock.
 *
 * @param props Propriétés de l'historique.
 * @returns Le tableau des mouvements.
 */
export async function MovementHistory({ result, state }: MovementHistoryProps) {
  const t = await getTranslations("movements");
  const locale = await getLocale();

  const numberFormat = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 3,
  });

  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("count", { count: result.total })}
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {result.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-2 py-3">
                    {t("columns.date")}
                  </th>
                  <th scope="col" className="px-2 py-3">
                    {t("columns.product")}
                  </th>
                  <th scope="col" className="px-2 py-3">
                    {t("columns.type")}
                  </th>
                  <th scope="col" className="px-2 py-3">
                    {t("columns.quantity")}
                  </th>
                  <th scope="col" className="px-2 py-3">
                    {t("columns.unitCost")}
                  </th>
                  <th scope="col" className="px-2 py-3">
                    {t("columns.reason")}
                  </th>
                  <th scope="col" className="px-2 py-3">
                    {t("columns.author")}
                  </th>
                  <th scope="col" className="px-2 py-3">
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
                    <tr key={movement.id} className="border-b border-border/60">
                      <td className="whitespace-nowrap px-2 py-3 text-muted-foreground">
                        {dateFormat.format(new Date(movement.createdAt))}
                      </td>

                      <td className="px-2 py-3">
                        <Link
                          className="font-medium text-foreground underline-offset-2 hover:underline"
                          href={buildMovementHref({
                            ...state,
                            productId: movement.productId,
                            page: 1,
                          })}
                        >
                          {movement.productName}
                        </Link>
                      </td>

                      <td className="px-2 py-3">
                        <Badge variant={isEntry ? "success" : "outline"}>
                          {t(MOVEMENT_TYPE_LABEL_KEYS[movement.type])}
                        </Badge>
                      </td>

                      <td className="px-2 py-3 font-medium tabular-nums">
                        {isEntry ? "+" : ""}
                        {numberFormat.format(movement.quantity)} {movement.unit}
                      </td>

                      <td className="px-2 py-3">
                        <Amount value={movement.unitCost} />
                      </td>

                      <td className="px-2 py-3 text-muted-foreground">
                        {movement.reason === null
                          ? "—"
                          : reasonKey === null
                            ? movement.reason
                            : t(reasonKey)}
                      </td>

                      <td className="px-2 py-3 text-muted-foreground">
                        {movement.authorName ?? t("unknownAuthor")}
                      </td>

                      <td className="px-2 py-3 text-muted-foreground">
                        {movement.saleReference ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {result.pageCount > 1 ? (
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

            <span className="text-sm text-muted-foreground">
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
        ) : null}
      </CardContent>
    </Card>
  );
}
