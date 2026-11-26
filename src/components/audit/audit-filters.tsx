"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Filter, RotateCcw } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { buildAuditHref, type AuditQueryState } from "@/lib/audit-query";
import type { AuditUserOption } from "@/lib/audit-types";

/**
 * Filtres du **journal d'audit** — `FCT-805`, `SEC-04`, décision `D6` de
 * l'architecte (sous-lot `P4.4`).
 *
 * ## Les filtres sont **cumulables** et **serveur** (`D6`)
 *
 * L'état vit dans l'**URL** : le composant ne fait que réécrire cette URL.
 * Le filtrage est appliqué **en base** par le serveur — le client ne reçoit
 * jamais la liste complète, mais **une page**.
 *
 * ## Le journal reste consultable **sans** filtre (`D6`)
 *
 * Les trois filtres sont facultatifs ; la réinitialisation revient à l'URL
 * nue.
 *
 * ## Cibles tactiles **≥ 48 px** (`NFR-07`)
 *
 * Les déclencheurs, champs et boutons respectent la taille minimale
 * imposée par le design system.
 */

/** Valeur sentinelle du sélecteur « sans filtre ». */
const ALL_VALUE = "__all__";

/** Propriétés du formulaire de filtres. */
export interface AuditFiltersProps {
  /** État de filtration courant (issu de l'URL). */
  readonly state: AuditQueryState;
  /** Utilisateurs proposés par le filtre « utilisateur ». */
  readonly users: readonly AuditUserOption[];
  /** Actions proposées par le filtre « action ». */
  readonly actions: readonly string[];
}

/**
 * Formulaire de filtres du journal d'audit.
 *
 * @param props Propriétés du formulaire.
 * @returns Le formulaire.
 */
export function AuditFilters({ state, users, actions }: AuditFiltersProps) {
  const t = useTranslations("audit");
  const router = useRouter();

  const [user, setUser] = useState(state.userId ?? ALL_VALUE);
  const [action, setAction] = useState(state.action ?? ALL_VALUE);
  const [from, setFrom] = useState(state.from ?? "");
  const [to, setTo] = useState(state.to ?? "");

  /**
   * Navigue vers une nouvelle URL du journal.
   *
   * @param next État de filtration cible.
   */
  const navigate = useCallback(
    (next: AuditQueryState): void => {
      router.push(buildAuditHref(next));
    },
    [router],
  );

  /**
   * Applique les filtres saisis.
   */
  function handleApply(): void {
    navigate({
      userId: user === ALL_VALUE ? null : user,
      action: action === ALL_VALUE ? null : action,
      from: from.length === 0 ? null : from,
      to: to.length === 0 ? null : to,
      page: 1,
    });
  }

  /**
   * Efface les filtres et revient à la première page.
   */
  function handleReset(): void {
    setUser(ALL_VALUE);
    setAction(ALL_VALUE);
    setFrom("");
    setTo("");

    navigate({
      userId: null,
      action: null,
      from: null,
      to: null,
      page: 1,
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("filters.title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="audit-filter-user">{t("filters.user")}</Label>
            <Select
              value={user}
              onValueChange={(value) => {
                setUser(value);
              }}
            >
              <SelectTrigger id="audit-filter-user">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>{t("filters.allUsers")}</SelectItem>
                {users.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="audit-filter-action">{t("filters.action")}</Label>
            <Select
              value={action}
              onValueChange={(value) => {
                setAction(value);
              }}
            >
              <SelectTrigger id="audit-filter-action">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>{t("filters.allActions")}</SelectItem>
                {actions.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="audit-filter-from">{t("filters.from")}</Label>
            <Input
              id="audit-filter-from"
              type="date"
              autoComplete="off"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
              }}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="audit-filter-to">{t("filters.to")}</Label>
            <Input
              id="audit-filter-to"
              type="date"
              autoComplete="off"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
              }}
            />
          </div>
        </div>

        <p className="text-xs text-muted-foreground">{t("filters.hint")}</p>

        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              handleApply();
            }}
          >
            <Filter aria-hidden="true" />
            {t("filters.apply")}
          </Button>

          <Button
            variant="outline"
            onClick={() => {
              handleReset();
            }}
          >
            <RotateCcw aria-hidden="true" />
            {t("filters.reset")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
