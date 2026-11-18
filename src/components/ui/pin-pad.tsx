"use client";

import { Delete, Eraser } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

/**
 * Pavé tactile de saisie du code PIN — `FCT-101`, `NFR-07`, `UI-01`.
 *
 * ## Ergonomie
 *
 * Le pavé est **géant** : chaque touche mesure au moins 80 px de côté (la
 * contrainte du CDC est de 48 px minimum) et est utilisable à une main, sans
 * clavier physique. Les chiffres sont rendus en **chiffres tabulaires** pour
 * que la saisie reste stable à l'œil.
 *
 * ## Sécurité
 *
 * Le code saisi n'est **jamais** affiché en clair : seuls des pastilles
 * (« ● ») le représentent. La valeur réelle transite par un champ caché du
 * formulaire, vers la Server Action — elle n'est ni journalisée, ni stockée,
 * ni renvoyée dans une réponse.
 */

/** Propriétés du {@link PinPad}. */
export interface PinPadProps {
  /** Code PIN saisi (uniquement des chiffres). */
  readonly value: string;
  /** Callback appelé à chaque modification de la saisie. */
  readonly onChange: (value: string) => void;
  /** Désactive le pavé (envoi en cours). */
  readonly disabled?: boolean;
  /** Nombre maximal de chiffres acceptés. */
  readonly maxLength?: number;
}

/** Touches du pavé, dans l'ordre de la grille (3 colonnes). */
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
 * Pavé numérique tactile de saisie du code PIN.
 *
 * @param props Propriétés du pavé.
 * @returns Le pavé.
 */
export function PinPad({
  value,
  onChange,
  disabled = false,
  maxLength = 6,
}: PinPadProps) {
  const t = useTranslations("auth");

  function appendDigit(digit: string): void {
    if (value.length >= maxLength) {
      return;
    }

    onChange(`${value}${digit}`);
  }

  function deleteLastDigit(): void {
    onChange(value.slice(0, -1));
  }

  function clear(): void {
    onChange("");
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        role="group"
        aria-label={t("pinPad")}
        className="flex min-h-16 items-center justify-center gap-3 rounded-3xl bg-card px-4 py-4 shadow-clay-inset"
      >
        <span
          role="status"
          aria-live="polite"
          aria-label={
            value.length === 0
              ? t("pinEmpty")
              : t("pinFilled", { count: value.length })
          }
          className="text-4xl font-semibold tracking-[0.35em] text-foreground"
        >
          <span aria-hidden="true">
            {value.length === 0 ? "—" : "●".repeat(value.length)}
          </span>
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {KEYS.map((key) => {
          const isCommand = isCommandKey(key);

          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              aria-label={
                isCommand
                  ? key === "clear"
                    ? t("pinClear")
                    : t("pinDelete")
                  : t("pinDigit", { digit: key })
              }
              onClick={() => {
                if (key === "clear") {
                  clear();
                  return;
                }

                if (key === "delete") {
                  deleteLastDigit();
                  return;
                }

                appendDigit(key);
              }}
              className={cn(
                "flex min-h-20 w-full items-center justify-center rounded-3xl text-3xl font-semibold text-foreground transition-[transform,box-shadow] duration-200 ease-clay active:translate-y-px",
                "disabled:pointer-events-none disabled:opacity-55",
                isCommand
                  ? "bg-secondary text-secondary-foreground shadow-clay-sm"
                  : "bg-card shadow-clay",
              )}
            >
              {isCommand ? (
                key === "clear" ? (
                  <Eraser aria-hidden="true" className="size-7" />
                ) : (
                  <Delete aria-hidden="true" className="size-7" />
                )
              ) : (
                <span className="text-amount">{key}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
