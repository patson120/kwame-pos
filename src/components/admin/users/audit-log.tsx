"use client";

import { useTranslations } from "next-intl";

import { AdminEmptyState } from "@/components/admin/illustrated-empty-state";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { USER_AUDIT_ACTION_LABEL_KEYS } from "@/lib/user-messages";
import type { DisplayedAuditEntry } from "@/lib/user-types";

/**
 * Journal d'audit de la gestion des comptes — `FCT-111`, `SEC-01`, et
 * `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Lecture seule
 *
 * Le journal est **append-only** (`SEC-01`) : cette vue n'expose **aucun**
 * contrôle d'édition ni de suppression — ni bouton, ni formulaire. Les
 * entrées sont lues par la Server Action de rafraîchissement et ne peuvent
 * être modifiées que directement en base, ce que l'application n'offre pas.
 *
 * ## La restructuration (`P10.3`)
 *
 * - **en-tête collant** : la colonne d'en-tête reste lisible pendant le
 *   défilement des entrées ;
 * - **densité compacte** : la liste est **non interactive** — aucune cible
 *   tactile n'y vit, et la garantie des 48 px reste intacte (`§ 4.3` n° 8) ;
 * - **état vide illustré** : un journal sans entrée est illustré, pas nu.
 */

/** Propriétés du journal d'audit. */
export interface AuditLogProps {
  /** Entrées du journal (les plus récentes d'abord). */
  readonly entries: readonly DisplayedAuditEntry[];
}

/**
 * Journal d'audit de la gestion des comptes.
 *
 * @param props Propriétés du journal.
 * @returns Le journal.
 */
export function AuditLog({ entries }: AuditLogProps) {
  const t = useTranslations("users");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("audit.title")}</CardTitle>
        <CardDescription>{t("audit.description")}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {entries.length === 0 ? (
          <AdminEmptyState
            variant="employees"
            title={t("audit.title")}
            description={t("audit.empty")}
          />
        ) : (
          <div
            data-density="compact"
            className="max-h-[28rem] overflow-auto rounded-card border border-border-subtle"
          >
            <table className="w-full border-collapse">
              <caption className="sr-only">{t("audit.title")}</caption>

              <thead className="sticky top-0 z-10 bg-surface-1">
                <tr className="border-b border-border-subtle text-left">
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("audit.date")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("audit.action")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("audit.target")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("audit.actor")}
                  </th>
                </tr>
              </thead>

              <tbody>
                {entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="min-h-row border-b border-border-subtle last:border-b-0"
                  >
                    <td className="px-3 py-2 whitespace-nowrap type-caption text-muted-foreground">
                      {entry.createdAtLabel}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant="secondary">
                        {t(USER_AUDIT_ACTION_LABEL_KEYS[entry.action])}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 type-body text-foreground">
                      {entry.targetName ?? t("notProvided")}
                    </td>
                    <td className="px-3 py-2 type-body text-muted-foreground">
                      {entry.actorName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
