import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buildAuditHref, type AuditQueryState } from "@/lib/audit-query";
import {
  formatCameroonDateTime,
  type AuditPage,
} from "@/lib/audit-types";

/**
 * Table du **journal d'audit** — `FCT-805`, `SEC-01`, décisions `D5`, `D6`,
 * `D7` et `D14` de l'architecte (sous-lot `P4.4`).
 *
 * ## La lecture est **pure** (`D5`)
 *
 * Le composant ne fait qu'**afficher** : aucune écriture, aucun audit, aucun
 * log. Le journal est **append-only** (`SEC-01`).
 *
 * ## La pagination est **serveur** (`D7`)
 *
 * Le composant affiche **une page** de vingt entrées ; les liens de
 * pagination réécrivent l'URL (l'état des filtres est conservé).
 *
 * ## Le détail est affiché **tel quel** (`D14`)
 *
 * Le contenu de l'entrée est une **liste blanche** (`SEC-01`) : ni PIN, ni
 * mot de passe, ni hash d'identifiant n'y figure.
 */

/** Propriétés de la table du journal. */
export interface AuditLogTableProps {
  /** Page du journal à afficher. */
  readonly page: AuditPage;
  /** État de filtration courant (issu de l'URL). */
  readonly state: AuditQueryState;
}

/**
 * Table du journal d'audit.
 *
 * @param props Propriétés de la table.
 * @returns La table.
 */
export async function AuditLogTable({ page, state }: AuditLogTableProps) {
  const t = await getTranslations("audit");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("table.title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t("table.total", { count: page.total })}
        </p>

        {page.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t("table.empty")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">{t("table.title")}</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {t("table.date")}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {t("table.user")}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {t("table.action")}
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    {t("table.details")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((entry) => (
                  <tr key={entry.id} className="border-b border-border align-top">
                    <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
                      {formatCameroonDateTime(new Date(entry.createdAt))}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap font-medium">
                      {entry.userName}
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs">{entry.action}</td>
                    <td className="py-2 font-mono text-xs break-all">
                      {entry.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <nav
          aria-label={t("pagination.info", {
            page: page.page,
            count: page.pageCount,
          })}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          {page.page > 1 ? (
            <Button variant="outline" asChild>
              <Link href={buildAuditHref({ ...state, page: page.page - 1 })}>
                <ChevronLeft aria-hidden="true" />
                {t("pagination.previous")}
              </Link>
            </Button>
          ) : (
            <span />
          )}

          <span className="text-sm text-muted-foreground">
            {t("pagination.info", {
              page: page.page,
              count: page.pageCount,
            })}
          </span>

          {page.page < page.pageCount ? (
            <Button variant="outline" asChild>
              <Link href={buildAuditHref({ ...state, page: page.page + 1 })}>
                {t("pagination.next")}
                <ChevronRight aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      </CardContent>
    </Card>
  );
}
