import { getTranslations } from "next-intl/server";

import { Amount } from "@/components/ui/amount";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CashDifferenceSummary } from "@/lib/analytics-types";

/**
 * Carte des **écarts de caisse** récents — `FCT-802`, décision `D14` de
 * l'architecte (sous-lot `P4.3`).
 *
 * ## Ce qu'est un écart de caisse
 *
 * À la clôture d'une session, le montant **compté** par le caissier est
 * comparé au montant **attendu** : l'écart est leur différence. Un écart
 * **non nul** signale un tiroir qui ne tombe pas juste.
 *
 * ## La liste est **bornée** (`D14`)
 *
 * Dix écarts au maximum, du **plus récent** au plus ancien : l'écran est un
 * tableau de bord, pas un registre exhaustif. La lecture est **stricte** :
 * aucune écriture, aucun changement de statut de session.
 *
 * ## L'écart est lisible **sans la couleur** (`D19`)
 *
 * Le **signe** du montant porte le sens (un écart négatif est un manquant) :
 * la couleur ne fait que le redoubler.
 */

/** Propriétés de la carte des écarts de caisse. */
export interface CashDifferencesCardProps {
  /** Écarts de caisse, du plus récent au plus ancien. */
  readonly differences: readonly CashDifferenceSummary[];
}

/**
 * Carte des écarts de caisse récents.
 *
 * @param props Propriétés de la carte.
 * @returns La carte.
 */
export async function CashDifferencesCard({
  differences,
}: CashDifferencesCardProps) {
  const t = await getTranslations("analytics");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("cash.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        {differences.length === 0 ? (
          <p className="type-body text-muted-foreground">
            {t("cash.empty")}
          </p>
        ) : (
          <div className="flex w-full flex-col gap-3">
            {differences.map((difference) => (
              <div
                key={difference.shiftId}
                className="flex flex-col gap-2 border-b border-border pb-3 last:border-b-0 last:pb-0"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="type-body font-medium text-foreground">{difference.date}</span>
                  <Amount
                    value={difference.difference}
                    size="title"
                  />
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 type-caption sm:grid-cols-4">
                  <div className="flex flex-col">
                    <dt className="text-muted-foreground">
                      {t("cash.register")}
                    </dt>
                    <dd>{difference.registerName}</dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-muted-foreground">
                      {t("cash.cashier")}
                    </dt>
                    <dd>{difference.cashierName}</dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-muted-foreground">
                      {t("cash.expected")}
                    </dt>
                    <dd>
                      {difference.expectedCash === null ? (
                        t("cash.noNote")
                      ) : (
                        <Amount value={difference.expectedCash} />
                      )}
                    </dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-muted-foreground">
                      {t("cash.actual")}
                    </dt>
                    <dd>
                      {difference.actualCash === null ? (
                        t("cash.noNote")
                      ) : (
                        <Amount value={difference.actualCash} />
                      )}
                    </dd>
                  </div>
                </dl>

                {difference.notes === null ? null : (
                  <p className="type-caption text-muted-foreground">
                    {t("cash.notesValue", { note: difference.notes })}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
