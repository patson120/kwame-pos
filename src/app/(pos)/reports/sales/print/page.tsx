import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { Amount } from "@/components/ui/amount";
import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { sumDecimalStrings } from "@/components/pos/pos-decimal-sum";
import { formatCameroonDateTime } from "@/lib/audit-types";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { auth } from "@/server/auth/config";
import { listCashiers, listRegisters } from "@/server/cash/shifts";
import { listSalesJournal } from "@/server/sales/sales-journal";
import {
  SALES_JOURNAL_PRINT_LIMIT,
  parseSalesJournalQuery,
  salesJournalPaymentMethodLabelKey,
  salesJournalStatusLabelKey,
} from "@/server/sales/sales-journal-domain";

/**
 * **Vue d'impression** du journal des ventes — `FCT-312`, décisions `D1`,
 * `D2` et `D3` de l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * La page affiche le journal **mis en page pour l'impression**, et le bouton
 * « Imprimer / Enregistrer en PDF » appelle `window.print()`. Aucun
 * générateur PDF côté serveur, aucune police embarquée, aucune dépendance
 * supplémentaire : le fichier produit par le navigateur porte donc les
 * accents français sans aucun risque d'encodage.
 *
 * ## La feuille est **noir sur blanc** (`D2`)
 *
 * Le Mode ENEO est un **OLED pur** (`UI-09`, `CTX-01`) : le texte y est
 * **clair** et le fond **noir**. Imprimer cette feuille telle quelle
 * produirait un document **illisible**. La feuille porte donc sa propre règle
 * d'impression — `.print-sheet` force le **noir sur blanc** et annule les
 * fonds de surface.
 *
 * ## Le bouton est **masqué à l'impression** (`D3`)
 *
 * Il est un outil, pas une donnée du document.
 *
 * ## Le document porte **les filtres de l'écran** (`D6`)
 *
 * La vue d'impression lit les **mêmes** paramètres d'URL que l'écran : le
 * document montre donc exactement les ventes qui ont été consultées. Le
 * journal imprimé est **complet** (et non la seule page affichée), dans la
 * limite de `SALES_JOURNAL_PRINT_LIMIT` — au-delà, la page l'annonce.
 *
 * ## La page est **purement lecteur** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log.
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page.
 */
interface SalesJournalPrintPageProps {
  /** Paramètres d'URL de la requête courante. */
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Vue d'impression du journal des ventes.
 *
 * @param props Propriétés de la page.
 * @returns La vue d'impression.
 */
export default async function SalesJournalPrintPage({
  searchParams,
}: SalesJournalPrintPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/reports/sales/print");
  }

  // Défense en profondeur : la permission `reports` protège les rapports.
  if (!user.capabilities.includes("reports")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("pos.report.sales");
  const tPrint = await getTranslations("pos.report.print");
  const resolvedSearchParams = await searchParams;
  const state = parseSalesJournalQuery(resolvedSearchParams);

  const [rows, registers, cashiers] = await Promise.all([
    listSalesJournal({
      filters: state,
      page: 1,
      pageSize: SALES_JOURNAL_PRINT_LIMIT,
    }),
    listRegisters(),
    listCashiers(),
  ]);

  const registerName =
    registers.find((register) => register.id === state.registerId)?.name ?? null;
  const cashierName =
    cashiers.find((cashier) => cashier.id === state.cashierId)?.name ?? null;

  const filters: string[] = [];

  if (state.from !== null || state.to !== null) {
    filters.push(
      `${t("filters.from")} ${state.from ?? "…"} — ${t("filters.to")} ${state.to ?? "…"}`,
    );
  }

  if (registerName !== null) {
    filters.push(`${t("filters.register")} : ${registerName}`);
  }

  if (cashierName !== null) {
    filters.push(`${t("filters.cashier")} : ${cashierName}`);
  }

  if (state.paymentMethod !== null) {
    filters.push(
      `${t("filters.payment")} : ${t(salesJournalPaymentMethodLabelKey(state.paymentMethod))}`,
    );
  }

  if (state.status !== null) {
    filters.push(
      `${t("filters.status")} : ${t(salesJournalStatusLabelKey(state.status))}`,
    );
  }

  const total = sumDecimalStrings(rows.items.map((row) => row.totalAmount));

  return (
    <PrintSheet>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="type-title text-foreground">{t("print.title")}</h2>

          <PrintButton label={tPrint("button")} />
        </div>

        <p className="type-body text-muted-foreground">
          {tPrint("generatedAt", { date: cameroonBusinessDate() })}
        </p>

        <p className="type-body text-muted-foreground">
          {tPrint("filters")} :{" "}
          {filters.length === 0 ? tPrint("none") : filters.join(" · ")}
        </p>
      </div>

      {rows.items.length === 0 ? (
        <p className="type-body text-muted-foreground">{t("print.empty")}</p>
      ) : (
        <>
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("print.title")}</caption>
            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("columns.invoiceNo")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("columns.occurredAt")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("columns.register")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("columns.cashier")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("columns.customer")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("columns.total")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("columns.payment")}
                </th>
                <th scope="col" className="py-2 type-label text-muted-foreground">
                  {t("columns.status")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.items.map((row) => (
                <tr key={row.id} className="border-b border-border-subtle">
                  <td className="py-2 pr-3 type-body">{row.invoiceNo}</td>
                  <td className="py-2 pr-3 type-body">
                    {formatCameroonDateTime(new Date(row.occurredAt))}
                  </td>
                  <td className="py-2 pr-3 type-body">{row.registerName}</td>
                  <td className="py-2 pr-3 type-body">{row.cashierName}</td>
                  <td className="py-2 pr-3 type-body">
                    {row.customerName ?? t("methods.none")}
                  </td>
                  <td className="py-2 pr-3 text-right">
                    <Amount value={row.totalAmount} />
                  </td>
                  <td className="py-2 pr-3 type-body">
                    {t(salesJournalPaymentMethodLabelKey(row.paymentMethod))}
                  </td>
                  <td className="py-2 type-body">
                    {t(salesJournalStatusLabelKey(row.status))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {rows.total > rows.items.length ? (
            <p className="type-caption text-muted-foreground">
              {t("print.truncated", { count: rows.items.length })}
            </p>
          ) : null}

          <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
            <dt className="type-body font-medium text-foreground">
              {t("print.total", { count: rows.items.length })}
            </dt>
            <dd className="text-right">
              <Amount value={total} size="title" />
            </dd>
          </dl>
        </>
      )}

      <p className="type-caption text-muted-foreground">{tPrint("footer")}</p>
    </PrintSheet>
  );
}
