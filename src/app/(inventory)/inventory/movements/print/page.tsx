import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { Amount } from "@/components/ui/amount";
import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import {
  MOVEMENT_TYPE_LABEL_KEYS,
  movementReasonMessageKey,
} from "@/lib/movement-types";
import { parseMovementQuery, toMovementDateRange } from "@/lib/movement-query";
import { auth } from "@/server/auth/config";
import { listStockMovementHistory } from "@/server/stock/stock-history";

/**
 * **Vue d'impression** de l'historique des mouvements de stock — `FCT-510`,
 * `FCT-506`, décisions `D1` à `D3` de l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * La page affiche l'historique **mis en page pour l'impression**, et le bouton
 * « Imprimer / Enregistrer en PDF » appelle `window.print()`. Aucun
 * générateur PDF côté serveur, aucune police embarquée, aucune dépendance
 * supplémentaire : le fichier produit par le navigateur porte donc les
 * accents français sans aucun risque d'encodage.
 *
 * ## Les filtres de l'écran sont **conservés** (`FCT-510`)
 *
 * La vue d'impression lit **les mêmes paramètres d'URL** que l'écran
 * `/inventory/movements` : le document imprimé porte donc exactement le
 * périmètre affiché, et son URL est partageable.
 *
 * ## La permission est **revérifiée** (`FCT-116`, `SEC-05`)
 *
 * La route `/inventory/movements/print` est sous le préfixe `/inventory`,
 * déjà rattaché à la permission **`stock`** par le middleware (`FCT-105`) :
 * le contrôle ci-dessous est une **défense en profondeur**.
 *
 * ## La page est **purement lectrice** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log.
 *
 * ## La feuille est **noir sur blanc** (`D2`)
 *
 * La feuille porte la classe `print-sheet` et **sa propre** règle
 * d'impression : le Mode ENEO est un OLED noir, et un texte clair sur papier
 * blanc serait illisible (`UI-09`, `CTX-01`).
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page.
 *
 * `searchParams` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1).
 */
interface StockMovementsPrintPageProps {
  /** Paramètres d'URL de la requête courante. */
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Vue d'impression de l'historique des mouvements.
 *
 * @param props Propriétés de la page.
 * @returns La vue d'impression.
 */
export default async function StockMovementsPrintPage({
  searchParams,
}: StockMovementsPrintPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/inventory/movements/print");
  }

  // Défense en profondeur : le middleware exige déjà la permission `stock`
  // sur `/inventory` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("stock")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("movements");
  const locale = await getLocale();

  const state = parseMovementQuery(await searchParams);
  const range = toMovementDateRange(state);

  const movements = await listStockMovementHistory({
    productId: state.productId,
    search: state.search,
    type: state.type,
    from: range.from,
    to: range.to,
  });

  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  });

  const numberFormat = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 3,
  });

  /*
   * Les filtres sont **rappelés** dans le document : une feuille imprimée
   * doit dire ce qu'elle contient, sans dépendre de l'écran qui l'a
   * produite.
   */
  const filters: string[] = [];

  if (state.productId !== null || state.search.length > 0) {
    filters.push(
      t("print.filterProduct", {
        value:
          state.search.length > 0
            ? state.search
            : t("print.filterProductAll"),
      }),
    );
  }

  if (state.type !== null) {
    filters.push(
      t("print.filterType", { value: t(MOVEMENT_TYPE_LABEL_KEYS[state.type]) }),
    );
  }

  if (state.from !== null || state.to !== null) {
    filters.push(
      t("print.filterPeriod", {
        from: state.from ?? "…",
        to: state.to ?? "…",
      }),
    );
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

        <p className="type-caption text-muted-foreground">
          {t("print.filters")} —{" "}
          {filters.length === 0
            ? t("print.filterNone")
            : filters.join(" · ")}
        </p>

        <p className="type-caption text-muted-foreground">
          {t("print.count", { count: movements.length })}
        </p>
      </div>

      {movements.length === 0 ? (
        <p className="type-body text-muted-foreground">{t("print.empty")}</p>
      ) : (
        <table className="w-full border-collapse">
          <caption className="sr-only">{t("print.title")}</caption>

          <thead>
            <tr className="border-b border-border-subtle text-left">
              <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                {t("columns.date")}
              </th>
              <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                {t("columns.product")}
              </th>
              <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                {t("columns.type")}
              </th>
              <th
                scope="col"
                className="py-2 pr-3 text-right type-label text-muted-foreground"
              >
                {t("columns.quantity")}
              </th>
              <th
                scope="col"
                className="py-2 pr-3 text-right type-label text-muted-foreground"
              >
                {t("columns.unitCost")}
              </th>
              <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                {t("columns.reason")}
              </th>
              <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                {t("columns.author")}
              </th>
              <th scope="col" className="py-2 type-label text-muted-foreground">
                {t("columns.sale")}
              </th>
            </tr>
          </thead>

          <tbody>
            {movements.map((movement) => {
              const reasonKey = movementReasonMessageKey(
                movement.reason ?? "",
              );

              const isEntry = movement.quantity > 0;

              return (
                <tr key={movement.id} className="border-b border-border-subtle">
                  <td className="whitespace-nowrap py-2 pr-3 type-body text-muted-foreground">
                    {dateFormat.format(new Date(movement.createdAt))}
                  </td>

                  <td className="py-2 pr-3 type-body">{movement.productName}</td>

                  <td className="py-2 pr-3 type-body">
                    {t(MOVEMENT_TYPE_LABEL_KEYS[movement.type])}
                  </td>

                  <td className="whitespace-nowrap py-2 pr-3 text-right type-body tabular-nums">
                    {isEntry ? "+" : ""}
                    {numberFormat.format(movement.quantity)} {movement.unit}
                  </td>

                  <td className="whitespace-nowrap py-2 pr-3 text-right">
                    <Amount value={movement.unitCost} />
                  </td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {movement.reason === null
                      ? "—"
                      : reasonKey === null
                        ? movement.reason
                        : t(reasonKey)}
                  </td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {movement.authorName ?? t("unknownAuthor")}
                  </td>

                  <td className="py-2 type-body text-muted-foreground">
                    {movement.saleReference ?? "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </PrintSheet>
  );
}
