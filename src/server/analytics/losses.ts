import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  centsToDecimalString,
  decimalToCents,
  toDecimal,
} from "@/lib/analytics-money";
import type {
  LossCauseKey,
  LossCauseSummary,
  LossesSummary,
} from "@/lib/analytics-types";
import type { AnalyticsPeriod } from "@/lib/analytics-periods";

/**
 * Lecture des **pertes** du tableau de bord — `RG-028`, `FCT-802`, `D8` et
 * `D10` de l'architecte (sous-lot `P4.3`).
 *
 * ## Les pertes sont **valorisées au prix d'achat** (`D8`)
 *
 * Une perte ne se calcule pas au prix de vente : ce qui est perdu, c'est la
 * **marchandise**. La valorisation utilise donc le `unitCost` du mouvement
 * (`StockMovement.unitCost`), figé au moment du mouvement.
 *
 * ## Les trois causes **structurées** (`D10`)
 *
 * | Cause | Mouvement |
 * | :--- | :--- |
 * | Péremption | `LOSS_EXPIRED` |
 * | Casse | `LOSS_DAMAGED` |
 * | Vol | `LOSS_STOLEN` |
 *
 * ## « dont ENEO » — le **motif** libre (`D10`)
 *
 * Le schéma ne connaît **aucune** cause ENEO structurée : la perte
 * d'électricité est enregistrée comme une perte dont le **motif** (texte
 * libre) mentionne « ENEO ». La ligne « dont ENEO » est donc calculée sur
 * une **recherche insensible à la casse** dans le motif, et présentée
 * **explicitement** comme telle — elle peut légitimement être vide.
 */

/** Motif recherchant la mention « ENEO » — `D10`. */
const ENEO_REASON_MARKER = "ENEO";

/** Correspondance mouvement de perte → cause affichée — `D10`. */
const LOSS_CAUSE_BY_MOVEMENT: Readonly<Record<string, LossCauseKey>> = {
  LOSS_EXPIRED: "expired",
  LOSS_DAMAGED: "damaged",
  LOSS_STOLEN: "stolen",
};

/**
 * Indique si un motif de perte mentionne « ENEO » — `D10`.
 *
 * @param reason Motif libre du mouvement de perte.
 * @returns `true` si le motif mentionne « ENEO » (insensible à la casse).
 */
export function mentionsEneo(reason: string | null): boolean {
  return (
    reason !== null &&
    reason.toLocaleLowerCase().includes(
      ENEO_REASON_MARKER.toLocaleLowerCase(),
    )
  );
}

/**
 * Lit les **pertes** d'une période — `RG-028`, `D8`, `D10`.
 *
 * @param period Période à couvrir.
 * @returns Les pertes, par cause, et la part « dont ENEO ».
 */
export async function readLosses(
  period: AnalyticsPeriod,
): Promise<LossesSummary> {
  const movements = await prisma.stockMovement.findMany({
    where: {
      type: { in: ["LOSS_EXPIRED", "LOSS_DAMAGED", "LOSS_STOLEN"] },
      createdAt: { gte: period.start, lt: period.end },
    },
    select: {
      type: true,
      quantity: true,
      unitCost: true,
      reason: true,
    },
  });

  const byCause = new Map<
    LossCauseKey,
    { amount: number; occurrences: number; quantity: Prisma.Decimal }
  >();

  let totalCents = 0;
  let eneoCents = 0;
  let eneoOccurrences = 0;

  for (const movement of movements) {
    const cause = LOSS_CAUSE_BY_MOVEMENT[movement.type];

    if (cause === undefined) {
      continue;
    }

    const amountCents = decimalToCents(
      toDecimal(movement.unitCost.toFixed(2)).times(
        toDecimal(String(movement.quantity)),
      ),
    );

    /*
     * La quantité perdue est cumulée en **`Decimal`** : `StockMovement
     * .quantity` est un `Float` (`RG-014` l'autorise — c'est une quantité),
     * mais une somme de `Float` peut deriver (`0.1 + 0.2 = 0.30000000000000004`)
     * et afficher une quantité fausse.
     */
    const quantity = toDecimal(String(movement.quantity));

    totalCents += amountCents;

    const existing = byCause.get(cause);

    if (existing === undefined) {
      byCause.set(cause, {
        amount: amountCents,
        occurrences: 1,
        quantity,
      });
    } else {
      existing.amount += amountCents;
      existing.occurrences += 1;
      existing.quantity = existing.quantity.plus(quantity);
    }

    if (mentionsEneo(movement.reason)) {
      eneoCents += amountCents;
      eneoOccurrences += 1;
    }
  }

  const order: readonly LossCauseKey[] = ["expired", "damaged", "stolen"];

  const causes: LossCauseSummary[] = order.map((cause) => {
    const entry = byCause.get(cause);

    return {
      cause,
      amount: centsToDecimalString(entry?.amount ?? 0),
      occurrences: entry?.occurrences ?? 0,
      quantity: (entry?.quantity ?? new Prisma.Decimal(0)).toString(),
    };
  });

  return {
    total: centsToDecimalString(totalCents),
    byCause: causes,
    eneoAmount: centsToDecimalString(eneoCents),
    eneoOccurrences: eneoOccurrences,
  };
}
