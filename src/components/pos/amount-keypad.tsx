"use client";

import { Delete, Eraser } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

/**
 * Pavé tactile de saisie d'un **montant** — `FCT-201`, `FCT-202`, `FCT-203`,
 * `NFR-07`.
 *
 * ## Ergonomie (`NFR-07`)
 *
 * Le pavé est **giant** : chaque touche mesure au moins 64 px de côté (la
 * contrainte du CDC est de 48 px minimum) et reste utilisable **à une main**,
 * sans clavier physique — condition nécessaire sur un poste de caisse
 * encombré de rayons.
 *
 * ## Un pavé *monétaire*, pas un pavé numérique
 *
 * La saisie ne comporte **ni virgule ni point décimal** : la monnaie
 * courante (`FCFA`) ne s'utilise pas en centimes. La valeur est donc une
 * simple suite de chiffres, dont l'affichage est reformulé par
 * `formatFCFA()` (`RG-029`).
 */

/** Propriétés du {@link AmountKeypad}. */
export interface AmountKeypadProps {
  /** Montant saisi (suite de chiffres). */
  readonly value: string;
  /** Callback appelé à chaque modification de la saisie. */
  readonly onChange: (value: string) => void;
  /** Désactive le pavé (envoi en cours). */
  readonly disabled?: boolean;
}

/**
 * Touches du pavé, dans l'ordre de la grille (3 colonnes).
 */
const KEYS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "clear",
  "0",
  "00",
  "delete",
] as const;

/** Touches de commande (hors chiffres). */
type CommandKey = "clear" | "delete";

/**
 * Indique si une touche est une commande (effacement) plutôt qu'un chiffre.
 *
 * @param key Touche à tester.
 * @returns `true` pour les touches de commande.
 */
function isCommandKey(key: string): key is CommandKey {
  return key === "clear" || key === "delete";
}

/**
 * Pavé tactile de saisie d'un montant.
 *
 * @param props Propriétés du pavé.
 * @returns Le pavé.
 */
export function AmountKeypad({
  value,
  onChange,
  disabled = false,
}: AmountKeypadProps) {
  const t = useTranslations("pos.shift");

  function press(key: string): void {
    if (disabled) {
      return;
    }

    if (isCommandKey(key)) {
      if (key === "clear") {
        onChange("");
        return;
      }

      onChange(value.slice(0, -1));
      return;
    }

    onChange(`${value}${key}`);
  }

  return (
    <div
      role="group"
      aria-label={t("keypad")}
      className="grid grid-cols-3 gap-3"
    >
      {KEYS.map((key) => {
        if (isCommandKey(key)) {
          return (
            <Button
              key={key}
              variant="outline"
              className="h-16 type-title"
              disabled={disabled}
              aria-label={key === "clear" ? t("keypadClear") : t("keypadDelete")}
              onClick={() => {
                press(key);
              }}
            >
              {key === "clear" ? (
                <Eraser aria-hidden="true" />
              ) : (
                <Delete aria-hidden="true" />
              )}
            </Button>
          );
        }

        return (
          <Button
            key={key}
            variant="secondary"
            className="h-16 type-title font-semibold tabular-nums"
            disabled={disabled}
            onClick={() => {
              press(key);
            }}
          >
            {key}
          </Button>
        );
      })}
    </div>
  );
}
