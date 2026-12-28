"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import type { AuditQueryState } from "@/lib/audit-query";

/**
 * Lien vers la **vue d'impression** du journal d'audit — `FCT-807`,
 * `FCT-805`, décision `D1` de l'architecte.
 *
 * ## Les filtres **voyagent** avec le document
 *
 * Le lien porte les **mêmes filtres** que l'écran : la vue d'impression
 * (`/admin/audit/print`) les **rejoue côté serveur**, et le document imprimé
 * porte donc exactement les entrées que l'écran montrait (`D9`).
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * Le lien ouvre la vue d'impression dédiée : c'est elle qui porte la feuille
 * `print-sheet` et le bouton d'impression (`print:hidden`). Aucune
 * bibliothèque PDF n'est introduite.
 *
 * ## Accessibilité — `NFR-07`, `I18N-03`
 *
 * Le geste est un **bouton** du design system (cible ≥ 48 px) ; son libellé
 * est **traduit**.
 */

/** Propriétés du lien d'impression. */
export interface AuditPrintLinkProps {
  /** État de filtration courant (rejoué côté serveur). */
  readonly state: AuditQueryState;
}

/**
 * Construit l'URL de la vue d'impression pour un état de filtration.
 *
 * @param state État de filtration courant.
 * @returns L'URL de la vue d'impression.
 */
function buildAuditPrintHref(state: AuditQueryState): string {
  const params = new URLSearchParams();

  if (state.userId !== null) {
    params.set("user", state.userId);
  }

  if (state.action !== null) {
    params.set("action", state.action);
  }

  if (state.from !== null) {
    params.set("from", state.from);
  }

  if (state.to !== null) {
    params.set("to", state.to);
  }

  const query = params.toString();

  return query.length > 0 ? `/admin/audit/print?${query}` : "/admin/audit/print";
}

/**
 * Lien vers la vue d'impression du journal d'audit.
 *
 * @param props Propriétés du lien.
 * @returns Le lien.
 */
export function AuditPrintLink({ state }: AuditPrintLinkProps) {
  const t = useTranslations("audit");

  return (
    <Button variant="outline" asChild>
      <Link href={buildAuditPrintHref(state)}>
        <Printer aria-hidden="true" />
        {t("print.action")}
      </Link>
    </Button>
  );
}
