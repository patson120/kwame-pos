import { getTranslations } from "next-intl/server";

import { Amount } from "@/components/ui/amount";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  LOSS_CAUSE_LABEL_KEYS,
  type LossesSummary,
} from "@/lib/analytics-types";

/**
 * Carte des **pertes par cause** — `FCT-802`, `RG-028`, décisions `D8` et
 * `D10` de l'architecte (sous-lot `P4.3`).
 *
 * ## Deux lectures sont affichées (`D10`)
 *
 * 1. **par cause structurée** : péremption, casse, vol — le regroupement suit
 *    le **type de mouvement** (`LOSS_EXPIRED`, `LOSS_DAMAGED`, `LOSS_STOLEN`) ;
 * 2. **« dont ENEO »** : les pertes dont le **motif libre** mentionne « ENEO ».
 *
 * La seconde lecture est présentée **explicitement** comme telle : le schéma
 * ne connaît aucune cause ENEO structurée, le motif libre est donc la seule
 * source disponible, et la ligne peut légitimement être vide.
 *
 * ## La valorisation est le **prix d'achat** (`D8`)
 *
 * Ce qui est perdu, c'est la **marchandise** : la perte est valorisée au
 * `unitCost` du mouvement, jamais au prix de vente.
 */

/** Propriétés de la carte des pertes. */
export interface LossesCardProps {
  /** Pertes de la période. */
  readonly losses: LossesSummary;
}

/**
 * Carte des pertes par cause.
 *
 * @param props Propriétés de la carte.
 * @returns La carte.
 */
export async function LossesCard({ losses }: LossesCardProps) {
  const t = await getTranslations("analytics");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("losses.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <dt className="type-body text-muted-foreground">
              {t("losses.total")}
            </dt>
            <dd>
              <Amount value={losses.total} size="title" />
            </dd>
          </div>

          {losses.byCause.map((cause) => (
            <div
              key={cause.cause}
              className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-2"
            >
              <dt className="type-body text-muted-foreground">
                {t(LOSS_CAUSE_LABEL_KEYS[cause.cause])}
              </dt>
              <dd className="flex items-baseline gap-3">
                <span className="type-caption text-muted-foreground">
                  {t("losses.occurrences", { count: cause.occurrences })}
                </span>
                <Amount value={cause.amount} />
              </dd>
            </div>
          ))}

          <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-2">
            <dt className="type-body font-medium text-foreground">{t("losses.eneo")}</dt>
            <dd className="flex items-baseline gap-3">
              <span className="type-caption text-muted-foreground">
                {t("losses.occurrences", { count: losses.eneoOccurrences })}
              </span>
              <Amount value={losses.eneoAmount} />
            </dd>
          </div>
        </dl>

        <p className="mt-4 type-caption text-muted-foreground">
          {t("losses.eneoHint")}
        </p>
      </CardContent>
    </Card>
  );
}
