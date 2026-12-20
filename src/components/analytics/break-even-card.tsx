import { getTranslations } from "next-intl/server";

import { Amount } from "@/components/ui/amount";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BreakEvenSummary } from "@/lib/analytics-types";

/**
 * Carte du **seuil de rentabilité** mensuel — `FCT-802`, `RG-027`, décision
 * `D9` de l'architecte (sous-lot `P4.3`).
 *
 * ```
 * seuil = charges fixes ÷ taux de marge brute
 * ```
 *
 * ## Les charges fixes sont **les seules** retenues (`D9`)
 *
 * Le seuil est alimenté par les charges **fixes** du mois courant — **Loyer**,
 * **ENEO**, **Camwater**. Les charges **variables** (transport, ration,
 * salaires, divers) en sont **exclues** : une charge variable dans le
 * dénominateur d'un seuil fondé sur le **taux de marge brute** fausserait le
 * seuil. Elles restent déduites du **bénéfice net** (`RG-028`).
 *
 * ## Le **total** des charges est affiché **à côté** du seuil
 *
 * Le seuil ne retient que les charges fixes, mais le mois coûte **plus** que
 * cela : le **total** des charges (fixes + variables + autres) est donc
 * affiché **entre** les charges fixes et le seuil, et une note rappelle que
 * les charges variables sont déduites du bénéfice net. Sans cette ligne, le
 * gérant pourrait **surestimer** son point mort.
 *
 * ## Le seuil **indéfini** est **expliqué** (`D9`)
 *
 * Un chiffre d'affaires **nul** rend le taux de marge brute inexistant, donc
 * le seuil aussi : l'écran affiche « — » **et** la raison. Une marge brute
 * non positive est une **autre** raison, et elle est dite telle : jamais de
 * division par zéro, jamais de seuil trompeur.
 *
 * ## Le calcul est **lisible sans la couleur** (`D19`)
 *
 * Le seuil est un montant positif ou la mention « indéfini » ; rien n'est
 * porté par la seule couleur.
 */

/** Propriétés de la carte du seuil de rentabilité. */
export interface BreakEvenCardProps {
  /** Seuil de rentabilité de la période. */
  readonly breakEven: BreakEvenSummary;
}

/**
 * Carte du seuil de rentabilité.
 *
 * @param props Propriétés de la carte.
 * @returns La carte.
 */
export async function BreakEvenCard({ breakEven }: BreakEvenCardProps) {
  const t = await getTranslations("analytics");

  /*
   * Le taux de marge brute est un **ratio**, pas un montant : il est rendu
   * en pourcentage. La conversion est faite sur la **chaîne décimale** du
   * ratio, jamais sur un montant (`RG-014`).
   */
  const marginRatePercent =
    breakEven.marginRate === null
      ? null
      : Math.round(Number(breakEven.marginRate) * 10_000) / 100;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("breakEven.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="type-body text-muted-foreground">
              {t("breakEven.revenue")}
            </dt>
            <dd>
              <Amount value={breakEven.revenue} />
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <dt className="type-body text-muted-foreground">
              {t("breakEven.grossMargin")}
            </dt>
            <dd>
              <Amount value={breakEven.grossMargin} />
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <dt className="type-body text-muted-foreground">
              {t("breakEven.marginRate")}
            </dt>
            <dd className="type-body tabular-nums text-foreground">
              {marginRatePercent === null
                ? "—"
                : t("breakEven.marginRateValue", {
                    rate: marginRatePercent,
                  })}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3 border-t border-border-subtle pt-2">
            <dt className="type-body text-muted-foreground">
              {t("breakEven.fixedCosts")}
            </dt>
            <dd>
              <Amount value={breakEven.fixedCosts} />
            </dd>
          </div>

          {/*
           * Le **total** des charges du mois est affiché **entre** les charges
           * fixes et le seuil : le seuil ne retient que les charges fixes
           * (`D9`), mais le gérant doit voir l'**ensemble** des charges
           * supportées — les charges variables restant déduites du bénéfice
           * net (`RG-028`).
           */}
          <div className="flex items-baseline justify-between gap-3">
            <dt className="type-body text-muted-foreground">
              {t("breakEven.totalCharges")}
            </dt>
            <dd>
              <Amount value={breakEven.totalCharges} />
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3 border-t border-border-subtle pt-2">
            <dt className="type-body font-medium text-foreground">
              {t("breakEven.threshold")}
            </dt>
            <dd>
              {breakEven.threshold === null ? (
                <span className="type-body text-muted-foreground">
                  {breakEven.undefinedReason === "noMargin"
                    ? t("breakEven.undefinedRate")
                    : t("breakEven.undefined")}
                </span>
              ) : (
                <Amount value={breakEven.threshold} size="title" />
              )}
            </dd>
          </div>
        </dl>

        <p className="mt-4 type-caption text-muted-foreground">
          {t("breakEven.hint")}
        </p>

        <p className="mt-1 type-caption text-muted-foreground">
          {t("breakEven.scopeHint")}
        </p>
      </CardContent>
    </Card>
  );
}
