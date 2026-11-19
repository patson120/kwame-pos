"use client";

import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import type { ExpiryBadgeView } from "@/lib/batch-types";

/**
 * Badge de péremption affiché sur la fiche produit — `RG-007`, `FCT-505`.
 *
 * ## Ce que montre le badge
 *
 * | Statut | Affichage |
 * | :--- | :--- |
 * | `expiring` | « J-XX » — les jours restants avant la péremption du **lot le plus proche** |
 * | `expired` | « Périmé » — le lot le plus proche est **dépassé** |
 *
 * ## Le délai est calculé **côté serveur**
 *
 * Le badge ne fait **que** restituer le délai reçu du serveur : il ne
 * redérive jamais la date, et ne peut donc pas diverger de l'alerte J-30
 * affichée dans le panneau dédié (`RG-007`).
 */

/** Propriétés du badge de péremption. */
export interface ExpiryBadgeProps {
  /** Badge calculé côté serveur. */
  readonly badge: ExpiryBadgeView;
}

/**
 * Badge de péremption.
 *
 * @param props Propriétés du badge.
 * @returns Le badge.
 */
export function ExpiryBadge({ badge }: ExpiryBadgeProps) {
  const t = useTranslations("batches");

  if (badge.status === "expired") {
    return <Badge variant="destructive">{t("badge.expired")}</Badge>;
  }

  return (
    <Badge variant="warning">{t("badge.days", { days: badge.daysRemaining })}</Badge>
  );
}
