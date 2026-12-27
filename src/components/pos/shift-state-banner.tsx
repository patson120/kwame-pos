import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { OpenShiftView } from "@/lib/pos-shift";
import { formatShiftDateTime } from "@/lib/pos-shift";

/**
 * Bandeau d'**état du shift** sur l'écran `/pos` — `RG-020`, `AD-16`.
 *
 * ## Lecture seule, par construction
 *
 * Le bandeau affiche l'**état** du shift (ouvert ou non) et son identité
 * (caisse, ouverture, caissier). Il ne propose **ni** ouverture **ni**
 * fermeture : ces opérations exigent la permission `cashClose` et vivent sur
 * `/pos/shift` (`AD-09`). Un caissier sans cette permission voit donc l'état
 * de sa caisse sans pouvoir la piloter.
 *
 * ## Aucun montant
 *
 * Le bandeau ne montre **aucun** montant : ni fond, ni solde, ni attendu. Il
 * ne pourrait donc pas servir à reconstituer le montant attendu de la clôture
 * (`RG-021`).
 *
 * ## Les couleurs sont des **jetons**
 *
 * L'état est porté par les surfaces `success-subtle` et `warning-subtle` du
 * design system : le bandeau suit donc le thème, **Mode ENEO** compris
 * (`UI-09`), et son texte reste lisible dans les deux thèmes.
 */

/** Propriétés du {@link ShiftStateBanner}. */
export interface ShiftStateBannerProps {
  /** Shift ouvert, ou `null` si aucune caisse n'est ouverte. */
  readonly shift: OpenShiftView | null;
  /** `true` si la session porte la permission `cashClose`. */
  readonly canManage: boolean;
}

/**
 * Bandeau d'état du shift.
 *
 * @param props Propriétés du bandeau.
 * @returns Le bandeau.
 */
export async function ShiftStateBanner({
  shift,
  canManage,
}: ShiftStateBannerProps) {
  const t = await getTranslations("pos.shift");
  const locale = await getLocale();

  if (shift === null) {
    return (
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-card border border-warning/40 bg-warning-subtle p-3 sm:gap-3 sm:p-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="type-heading text-foreground">{t("state.none")}</p>
          <p className="type-body text-muted-foreground">
            {t("state.warning")}
          </p>
        </div>

        {canManage ? (
          <Link
            href="/pos/shift"
            className="inline-flex min-h-touch items-center justify-center rounded-control bg-primary px-3 py-2 type-body font-medium text-primary-foreground sm:px-6 sm:py-3"
          >
            {t("state.manage")}
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-card border border-success/40 bg-success-subtle p-3 sm:gap-3 sm:p-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2 type-heading text-foreground">
          {t("state.open")}
          <Badge variant="success">{shift.registerName}</Badge>
        </p>

        <p className="type-body text-muted-foreground">
          {t("state.openedAt", {
            date: formatShiftDateTime(
              shift.openedAt,
              locale === "en" ? "en" : "fr",
            ),
          })}
          {" — "}
          {t("state.cashier", { name: shift.cashierName })}
        </p>
      </div>

      {canManage ? (
        <Link
          href="/pos/shift"
          className="inline-flex min-h-touch items-center justify-center rounded-control bg-primary px-3 py-2 type-body font-medium text-primary-foreground sm:px-6 sm:py-3"
        >
          {t("state.manage")}
        </Link>
      ) : null}
    </div>
  );
}
