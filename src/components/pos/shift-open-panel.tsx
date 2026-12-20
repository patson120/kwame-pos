import { getLocale, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFCFA } from "@/lib/format";
import type { OpenShiftView } from "@/lib/pos-shift";
import { formatShiftDateTime } from "@/lib/pos-shift";

import { BlindCloseForm } from "./blind-close-form";
import { CashMovementPanel } from "./cash-movement-panel";
import { PosKpiTile } from "./pos-kpi-tile";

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
 *
 * ## La hiérarchie de l'écran
 *
 * L'identité du shift est le **contexte** : elle tient dans l'en-tête de la
 * carte. Les **totaux du tiroir** — le fond déclaré et le nombre de
 * mouvements — sont des **indicateurs** (tuiles KPI), alignés à droite en
 * chiffres tabulaires. Les deux **actions** de caisse sont ensuite deux
 * grappes distinctes, chacune avec **une** action primaire.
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
  const tc = await getTranslations("common");
  const locale = await getLocale();

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex flex-wrap items-center gap-3">
              {t("state.open")}
              <Badge variant="success">{shift.registerName}</Badge>
            </CardTitle>

            <p className="type-caption text-muted-foreground">
              {t("state.openedAt", {
                date: formatShiftDateTime(
                  shift.openedAt,
                  locale === "en" ? "en" : "fr",
                ),
              })}
            </p>
          </div>
        </CardHeader>

        <CardContent className="grid gap-3 sm:grid-cols-3">
          {/*
            Les **totaux du tiroir** sont des indicateurs : ils sont lus d'un
            coup d'œil, alignés à droite en chiffres **tabulaires**
            (`UI-04`). Aucun de ces montants ne permet de reconstituer le
            montant attendu de la clôture (`RG-021`).
          */}
          <PosKpiTile
            label={t("opening.amount")}
            value={formatFCFA(shift.startingCash)}
          />

          <PosKpiTile
            label={t("movement.listTitle")}
            value={String(shift.movements.length)}
          />

          <div className="flex flex-col gap-1 rounded-card border border-border-subtle bg-surface-1 px-4 py-3">
            <span className="type-label text-muted-foreground">
              {tc("cashier")}
            </span>
            <span className="type-body font-medium text-foreground">
              {shift.cashierName}
            </span>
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
