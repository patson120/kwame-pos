import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { IllustratedEmptyState } from "@/components/analytics/illustrated-empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buildAuditHref, type AuditQueryState } from "@/lib/audit-query";
import {
  formatCameroonDateTime,
  type AuditPage,
} from "@/lib/audit-types";

/**
 * Table du **journal d'audit** — `FCT-805`, `SEC-01`, décisions `D5`, `D6`,
 * `D7` et `D14` de l'architecte (sous-lot `P4.4`), et `CDC v2.32` § 4.3
 * (phase `P10.3`).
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
 *
 * ## La restructuration de la table (`P10.3`)
 *
 * - **en-tête collant** : le `thead` est `sticky` dans une zone de défilement
 *   bornée — la colonne d'en-tête reste lisible quand on parcourt les
 *   vingt entrées ;
 * - **densité compacte** : `data-density="compact"` porte la hauteur de ligne
 *   à **36 px** (`§ 4.3` n° 8). La zone est **non interactive** : aucune
 *   cible tactile n'y vit, et la garantie des 48 px reste intacte ;
 * - **typographie** : les en-têtes de colonnes portent le rôle `type-label`,
 *   les cellules le rôle `type-body` ;
 * - **bordures** : le filet de tableau est `border-subtle` (1 px) — il
 *   sépare, il ne souligne pas.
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
        <p className="type-body text-muted-foreground" aria-live="polite">
          {t("table.total", { count: page.total })}
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {page.items.length === 0 ? (
          <IllustratedEmptyState
            variant="ledger"
            title={t("table.title")}
            description={t("table.empty")}
          />
        ) : (
          /*
           * La zone de défilement est **bornée** : le `thead` collant n'a de
           * sens que si la table défile sous son propre en-tête. La densité
           * est **compacte** — 36 px — car aucune ligne n'est une cible
           * tactile (`§ 4.3` n° 8).
           */
          <div
            data-density="compact"
            className="max-h-[36rem] overflow-auto rounded-card border border-border-subtle"
          >
            <table className="w-full border-collapse">
              <caption className="sr-only">{t("table.title")}</caption>
              <thead className="sticky top-0 z-10 bg-surface-1">
                <tr className="border-b border-border-subtle text-left">
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("table.date")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("table.user")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("table.action")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("table.details")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((entry) => (
                  <tr
                    key={entry.id}
                    className="min-h-row border-b border-border-subtle align-top last:border-b-0"
                  >
                    <td className="px-3 py-2 whitespace-nowrap type-body text-muted-foreground">
                      {formatCameroonDateTime(new Date(entry.createdAt))}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap type-body font-medium text-foreground">
                      {entry.userName}
                    </td>
                    <td className="px-3 py-2 font-mono type-caption text-foreground">
                      {entry.action}
                    </td>
                    <td className="px-3 py-2 font-mono type-caption break-all text-muted-foreground">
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

          <span className="type-body text-muted-foreground">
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
