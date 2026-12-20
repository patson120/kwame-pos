"use client";

import { useTranslations } from "next-intl";

import { Amount } from "@/components/ui/amount";
import { Button } from "@/components/ui/button";
import { QUICK_DENOMINATIONS, addDenomination } from "@/lib/pos-shift";

/**
 * **Coupures rapides** — `FCT-201`, `NFR-07`.
 *
 * ## Une composition, pas une substitution
 *
 * Les coupures rapides sont **additives** : le caissier compose le fond de
 * caisse comme il compte les billets et les pièces (`5 000` puis `2 000` puis
 * `1 000`). Les denominations proposées sont les coupures usuelles de la
 * monnaie observable : `500`, `1 000`, `2 000`, `5 000` et `10 000 FCFA`.
 *
 * ## Cibles tactiles
 *
 * Chaque coupure est un bouton de pleine largeur, d'une hauteur de 48 px au
 * minimum (`NFR-07`) : le geste reste fiable sur un poste de caisse.
 *
 * La **largeur** est garantie au même titre que la hauteur : la primitive
 * `Button` porte `min-w-touch` (3rem = 48 px), et l'appelant **ne l'annule
 * plus** (la classe `min-w-0` qui annulait cette garantie a été retirée). Une
 * coupure de 20 px de large sur 48 px de haut se rate en boutique.
 */

/** Propriétés du {@link QuickDenominations}. */
export interface QuickDenominationsProps {
  /** Montant saisi (suite de chiffres). */
  readonly value: string;
  /** Callback appelé à chaque modification de la saisie. */
  readonly onChange: (value: string) => void;
  /** Désactive les boutons (envoi en cours). */
  readonly disabled?: boolean;
}

/**
 * Barre de coupures rapides.
 *
 * @param props Propriétés de la barre.
 * @returns La barre.
 */
export function QuickDenominations({
  value,
  onChange,
  disabled = false,
}: QuickDenominationsProps) {
  const t = useTranslations("pos.shift");

  return (
    <div
      role="group"
      aria-label={t("quick")}
      className="grid grid-cols-2 gap-2 sm:grid-cols-5"
    >
      {QUICK_DENOMINATIONS.map((denomination) => (
        <Button
          key={denomination}
          variant="outline"
          className="h-touch flex-col gap-0 py-1"
          disabled={disabled}
          onClick={() => {
            onChange(addDenomination(value, denomination));
          }}
        >
          <span className="type-body font-semibold">
            <Amount value={denomination} withCurrency={false} />
          </span>
        </Button>
      ))}
    </div>
  );
}
