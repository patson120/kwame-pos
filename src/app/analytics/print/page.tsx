import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { PrintButton } from "@/components/analytics/print-button";
import { Amount } from "@/components/ui/amount";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { LOSS_CAUSE_LABEL_KEYS } from "@/lib/analytics-types";
import { auth } from "@/server/auth/config";
import { buildAnalyticsDashboard } from "@/server/analytics/service";

/**
 * **Vue d'impression** du rapport du tableau de bord — `FCT-804`, décision
 * `D10` de l'architecte (sous-lot `P4.4`), et `CDC v2.32` § 4.3
 * (phase `P10.3`).
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D10`)
 *
 * La page affiche le rapport **mis en page pour l'impression**, et le bouton
 * « Imprimer / Enregistrer en PDF » appelle `window.print()`. Aucun
 * générateur PDF côté serveur, aucune police embarquée, aucune dépendance
 * supplémentaire : le fichier produit par le navigateur porte donc les
 * accents français sans aucun risque d'encodage.
 *
 * ## La permission est **héritée** (`D10`)
 *
 * La route `/analytics/print` est sous le préfixe `/analytics`, déjà
 * rattaché à la permission **`reports`** (§16.11) : aucun amendement de
 * routage n'est nécessaire. Le contrôle ci-dessous est une **défense en
 * profondeur**.
 *
 * ## La page est **purement lecteur** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log.
 *
 * ## La feuille est **noir sur blanc** (`P10.3`)
 *
 * Le Mode ENEO est un **OLED pur** (`UI-09`, `CTX-01`) : le texte y est
 * **clair** et le fond **noir**. Imprimer cette feuille telle quelle
 * produirait un document **illisible** (texte blanc sur papier blanc). La
 * feuille porte donc sa propre règle d'impression — `.print-sheet` force le
 * **noir sur blanc** et annule les fonds de surface — et elle est **hors du
 * thème OLED** : elle reste lisible dans les deux thèmes.
 *
 * ## Ce qui n'est **pas** concerné
 *
 * Le **format de reçu** du §13.1 (`TEMPLATE_RECU.md`, 42 colonnes / 42
 * tirets, `FCT-407`) est produit par `src/lib/pos-receipt.ts` : cette page
 * est la feuille de **rapport**, et non le ticket de caisse. Aucun de ses
 * fichiers n'est touché (`H1`, `H2` de l'audit de design).
 */
export const dynamic = "force-dynamic";

/**
 * Vue d'impression du rapport.
 *
 * @returns La vue d'impression.
 */
export default async function AnalyticsPrintPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/analytics/print");
  }

  if (!user.capabilities.includes("reports")) {
    redirect("/unauthorized");
  }

  const dashboard = await buildAnalyticsDashboard();
  const t = await getTranslations("analytics");
  const today = cameroonBusinessDate();

  return (
    <section className="print-sheet mx-auto flex max-w-4xl flex-col gap-6 print:gap-4">
      {/*
       * La mise en page pour l'impression : la coquille applicative (barre
       * supérieure, barre latérale, barre basse, panneau de session) est
       * **masquée** à l'impression — le document ne contient que le
       * rapport. Le sélecteur `header` ne vise que la barre supérieure du
       * shell : le bloc de titre du rapport ci-dessous est un `div`.
       *
       * La feuille impose ensuite ses **propres couleurs** : noir sur
       * blanc, quel que soit le thème de l'écran (Mode ENEO compris).
       */}
      <style>{`
        @media print {
          header,
          aside,
          nav {
            display: none !important;
          }

          main {
            padding: 0 !important;
          }

          .print-sheet,
          .print-sheet * {
            color: #000 !important;
            background: transparent !important;
          }

          .print-sheet {
            background: #fff !important;
          }
        }
      `}</style>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="type-title text-foreground">{t("print.title")}</h2>

          {/*
           * Le bouton d'impression **n'est pas imprimé** : il est un outil,
           * pas une donnée du rapport.
           */}
          <div className="print:hidden">
            <PrintButton />
          </div>
        </div>

        <p className="type-body text-muted-foreground">
          {t("print.generatedAt", { date: today })}
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">{t("revenue.title")}</h3>

        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-border-subtle text-left">
              <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                {t("print.period")}
              </th>
              <th scope="col" className="py-2 pr-3 text-right type-label text-muted-foreground">
                {t("revenue.grossMargin")}
              </th>
              <th scope="col" className="py-2 pr-3 text-right type-label text-muted-foreground">
                {t("revenue.netMargin")}
              </th>
              <th scope="col" className="py-2 text-right type-label text-muted-foreground">
                {t("print.salesCount")}
              </th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                [t("revenue.day"), dashboard.day],
                [t("revenue.week"), dashboard.week],
                [t("revenue.month"), dashboard.month],
              ] as const
            ).map(([label, summary]) => (
              <tr key={label} className="border-b border-border-subtle">
                <th scope="row" className="py-2 pr-3 text-left type-body font-medium">
                  {label}
                </th>
                <td className="py-2 pr-3 text-right">
                  <Amount value={summary.grossMargin} />
                </td>
                <td className="py-2 pr-3 text-right">
                  <Amount value={summary.netMargin} />
                </td>
                <td className="py-2 text-right type-body tabular-nums text-muted-foreground">
                  {summary.saleCount}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">{t("breakEven.title")}</h3>

        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt className="type-body text-muted-foreground">{t("expenses.fixed")}</dt>
          <dd className="text-right">
            <Amount value={dashboard.breakEven.fixedCosts} />
          </dd>

          <dt className="type-body text-muted-foreground">{t("expenses.total")}</dt>
          <dd className="text-right">
            <Amount value={dashboard.breakEven.totalCharges} />
          </dd>

          <dt className="type-body font-medium text-foreground">
            {t("breakEven.threshold")}
          </dt>
          <dd className="text-right type-body font-medium">
            {dashboard.breakEven.threshold === null ? (
              <span>{t("breakEven.undefined")}</span>
            ) : (
              <Amount value={dashboard.breakEven.threshold} />
            )}
          </dd>
        </dl>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">{t("netProfit.title")}</h3>

        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt className="type-body text-muted-foreground">{t("netProfit.netMargin")}</dt>
          <dd className="text-right">
            <Amount value={dashboard.netProfit.netMargin} />
          </dd>

          <dt className="type-body text-muted-foreground">{t("netProfit.losses")}</dt>
          <dd className="text-right">
            <Amount value={dashboard.netProfit.losses} />
          </dd>

          <dt className="type-body text-muted-foreground">{t("netProfit.expenses")}</dt>
          <dd className="text-right">
            <Amount value={dashboard.netProfit.expenses} />
          </dd>

          <dt className="type-body font-medium text-foreground">{t("netProfit.netProfit")}</dt>
          <dd className="text-right type-body font-medium">
            <Amount value={dashboard.netProfit.netProfit} />
          </dd>
        </dl>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">{t("losses.title")}</h3>

        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt className="type-body text-muted-foreground">{t("losses.total")}</dt>
          <dd className="text-right">
            <Amount value={dashboard.losses.total} />
          </dd>

          {dashboard.losses.byCause.map((cause) => (
            <div key={cause.cause} className="contents">
              <dt className="type-body text-muted-foreground">
                {t(LOSS_CAUSE_LABEL_KEYS[cause.cause])}
              </dt>
              <dd className="text-right">
                <Amount value={cause.amount} />
                <span className="type-caption tabular-nums text-muted-foreground">
                  {" "}
                  ({cause.occurrences})
                </span>
              </dd>
            </div>
          ))}

          <dt className="type-body text-muted-foreground">{t("losses.eneo")}</dt>
          <dd className="text-right">
            <Amount value={dashboard.losses.eneoAmount} />
          </dd>
        </dl>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">{t("topProducts.title")}</h3>

        {dashboard.topProducts.length === 0 ? (
          <p className="type-body text-muted-foreground">{t("topProducts.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {dashboard.topProducts.map((product) => (
              <li
                key={product.productId}
                className="grid grid-cols-[1fr_auto] gap-x-6 type-body"
              >
                <span>
                  {product.name} — {product.quantity}
                </span>
                <span className="text-right">
                  <Amount value={product.margin} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">{t("debts.title")}</h3>

        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt className="type-body text-muted-foreground">{t("debts.customers")}</dt>
          <dd className="text-right">
            <Amount value={dashboard.debts.customerTotal} />
            <span className="type-caption tabular-nums text-muted-foreground">
              {" "}
              ({dashboard.debts.customerDebtCount})
            </span>
          </dd>

          <dt className="type-body text-muted-foreground">{t("debts.suppliers")}</dt>
          <dd className="text-right">
            <Amount value={dashboard.debts.supplierTotal} />
            <span className="type-caption tabular-nums text-muted-foreground">
              {" "}
              ({dashboard.debts.supplierDebtCount})
            </span>
          </dd>
        </dl>

        <p className="type-caption text-muted-foreground">{t("debts.hint")}</p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">{t("cash.title")}</h3>

        {dashboard.cashDifferences.length === 0 ? (
          <p className="type-body text-muted-foreground">{t("cash.empty")}</p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("cash.date")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("cash.register")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("cash.cashier")}
                </th>
                <th scope="col" className="py-2 pr-3 text-right type-label text-muted-foreground">
                  {t("cash.expected")}
                </th>
                <th scope="col" className="py-2 pr-3 text-right type-label text-muted-foreground">
                  {t("cash.actual")}
                </th>
                <th scope="col" className="py-2 text-right type-label text-muted-foreground">
                  {t("cash.difference")}
                </th>
              </tr>
            </thead>
            <tbody>
              {dashboard.cashDifferences.map((difference) => (
                <tr key={difference.shiftId} className="border-b border-border-subtle">
                  <td className="py-2 pr-3 type-body">{difference.date}</td>
                  <td className="py-2 pr-3 type-body">{difference.registerName}</td>
                  <td className="py-2 pr-3 type-body">{difference.cashierName}</td>
                  <td className="py-2 pr-3 text-right">
                    <Amount value={difference.expectedCash} />
                  </td>
                  <td className="py-2 pr-3 text-right">
                    <Amount value={difference.actualCash} />
                  </td>
                  <td className="py-2 text-right">
                    <Amount value={difference.difference} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}
