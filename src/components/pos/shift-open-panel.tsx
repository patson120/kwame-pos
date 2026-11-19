import { getLocale, getTranslations } from "next-intl/server";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { OpenShiftView } from "@/lib/pos-shift";
import { formatShiftDateTime } from "@/lib/pos-shift";

import { BlindCloseForm } from "./blind-close-form";
import { CashMovementPanel } from "./cash-movement-panel";

/**
 * Panneau du **shift ouvert** — `FCT-201`, `FCT-202`, `FCT-203`, `RG-020`.
 *
 * ## Ce que le caissier voit
 *
 * L'identité du shift (caisse, ouverture, caissier), le **fond déclaré**, les
 * **mouvements** de caisse, et deux panneaux d'action : Pay-In / Pay-Out et
 * clôture à l'aveugle.
 *
 * ## Ce que le caissier ne voit pas
 *
 * Ni le **montant attendu**, ni l'**écart**, ni aucun solde reconstituable :
 * ces données n'existent que côté serveur et ne sont affichées qu'à l'`Admin`,
 * dans le Rapport Z (`RG-021`, `AD-10`).
 */

/** Propriétés du {@link ShiftOpenPanel}. */
export interface ShiftOpenPanelProps {
  /** Shift ouvert affiché. */
  readonly shift: OpenShiftView;
}

/**
 * Panneau du shift ouvert.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export async function ShiftOpenPanel({ shift }: ShiftOpenPanelProps) {
  const t = await getTranslations("pos.shift");
  const locale = await getLocale();

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-3">
            {t("state.open")}
            <Badge variant="success">{shift.registerName}</Badge>
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {t("state.openedAt", {
              date: formatShiftDateTime(shift.openedAt, locale === "en" ? "en" : "fr"),
            })}
          </p>
        </CardHeader>

        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              {t("state.register")}
            </span>
            <span className="font-medium">{shift.registerName}</span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              {t("state.cashier")}
            </span>
            <span className="font-medium">{shift.cashierName}</span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              {t("opening.amount")}
            </span>
            <Amount value={shift.startingCash} className="font-medium" />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <CashMovementPanel shiftId={shift.id} movements={shift.movements} />
        <BlindCloseForm shiftId={shift.id} />
      </div>
    </div>
  );
}
