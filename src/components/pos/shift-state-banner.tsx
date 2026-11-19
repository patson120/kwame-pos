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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-500/40 bg-amber-500/10 p-4">
        <div className="flex flex-col gap-1">
          <p className="font-semibold">{t("state.none")}</p>
          <p className="text-sm text-muted-foreground">
            {t("state.warning")}
          </p>
        </div>

        {canManage ? (
          <Link
            href="/pos/shift"
            className="inline-flex min-h-touch items-center justify-center rounded-2xl bg-primary px-6 py-3 font-medium text-primary-foreground shadow-clay"
          >
            {t("state.manage")}
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-emerald-500/40 bg-emerald-500/10 p-4">
      <div className="flex flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {t("state.open")}
          <Badge variant="success">{shift.registerName}</Badge>
        </p>

        <p className="text-sm text-muted-foreground">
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
          className="inline-flex min-h-touch items-center justify-center rounded-2xl bg-primary px-6 py-3 font-medium text-primary-foreground shadow-clay"
        >
          {t("state.manage")}
        </Link>
      ) : null}
    </div>
  );
}
