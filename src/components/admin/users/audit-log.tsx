"use client";

import { useTranslations } from "next-intl";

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
 * Journal d'audit de la gestion des comptes — `FCT-111`, `SEC-01`.
 *
 * ## Lecture seule
 *
 * Le journal est **append-only** (`SEC-01`) : cette vue n'expose **aucun**
 * contrôle d'édition ni de suppression — ni bouton, ni formulaire. Les
 * entrées sont lues par la Server Action de rafraîchissement et ne peuvent
 * être modifiées que directement en base, ce que l'application n'offre pas.
 */

/** Propriétés du journal d'audit. */
export interface AuditLogProps {
  /** Entrêtes du journal (les plus récentes d'abord). */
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

      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("audit.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-1 rounded-2xl border border-border bg-secondary/40 p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">
                    {t(USER_AUDIT_ACTION_LABEL_KEYS[entry.action])}
                  </Badge>
                  <span className="text-sm font-medium text-foreground">
                    {entry.targetName ?? t("audit.empty")}
                  </span>
                </div>

                <p className="text-xs text-muted-foreground">
                  {t("audit.actor")} : {entry.actorName} · {t("audit.date")} :{" "}
                  {entry.createdAtLabel}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
