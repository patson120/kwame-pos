"use client";

/*
 * Le runtime JSX est **automatique** : `tsconfig.json` déclare
 * `"jsx": "react-jsx"` et `vitest.config.ts` impose
 * `oxc.jsx.runtime: "automatic"` — le JSX est compilé en `jsx(...)`
 * (et non en `React.createElement`). Aucun import de React n'est donc
 * nécessaire : le rendu par `react-dom/server` s'en passe.
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ENEO_MODE_OLED, type EneoMode } from "@/lib/offline/eneo-mode";

import { useEneoMode } from "./use-eneo-mode";

/**
 * **Bouton du Mode ENEO Outage** — `FCT-905`, `UI-09`, `CTX-01`, `D4`, `D5`,
 * `D6`, `D10`, `D12`, `NFR-07`.
 *
 * ## Un **bouton**, un **clic**
 *
 * Le Mode ENEO Outage est atteint en **un clic** : un bouton unique dans
 * l'en-tête du shell, sans menu, sans confirmation, sans réglage en plusieurs
 * étapes (`D5`). Le clic bascule la classe `dark` sur `<html>` : le thème
 * OLED `#09090B` est **instantané** (`D4`).
 *
 * ## Le bouton est **une action**, l'indicateur est un **état**
 *
 * Le bouton porte `aria-pressed` : il annonce **l'état de la bascule**. Il
 * est donc visuellement et sémantiquement distinct de l'indicateur réseau,
 * qui est un `role="status"` (`D10`).
 *
 * ## L'information ne repose **jamais** sur la seule couleur
 *
 * L'icône (📴 en mode OLED, ☀️ en mode normal) **et** le libellé
 * `aria-label` portent le sens de l'action : l'information reste lisible
 * sans la couleur, et lisible par un lecteur d'écran (`D12`).
 *
 * ## Le mode ne change **rien** à la logique
 *
 * Le bouton ne touche ni aux prix, ni au stock, ni aux règles de gestion :
 * c'est une stricte présentation (`D8`).
 */

/**
 * Icône du mode **normal** (thème clair) — `D5`.
 *
 * L'emoji est celui du brief (`D5`) : il est **décoratif** (`aria-hidden`),
 * le libellé porteur du sens.
 */
const NORMAL_ICON = "☀️";

/**
 * Icône du mode **OLED** (thème noir `#09090B`) — `D5`.
 *
 * L'emoji est celui du brief (`D5`) : il est **décoratif** (`aria-hidden`),
 * le libellé porteur du sens.
 */
const OLED_ICON = "📴";

/**
 * Propriétés du bouton **rendu** — `FCT-905`.
 */
export interface EneoModeToggleViewProps {
  /** Mode courant du poste. */
  readonly mode: EneoMode;
  /** Libellé **déjà traduit** du bouton. */
  readonly label: string;
  /** Info-bulle **déjà traduite** du bouton. */
  readonly tooltip: string;
  /** Action de bascule (un clic). */
  readonly onToggle: () => void;
}

/**
 * Rendu du bouton du Mode ENEO Outage — `FCT-905`, `D5`, `D12`.
 *
 * @param props Propriétés du rendu.
 * @returns Le bouton.
 */
export function EneoModeToggleView({
  mode,
  label,
  tooltip,
  onToggle,
}: EneoModeToggleViewProps) {
  const isOled = mode === ENEO_MODE_OLED;

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-pressed={isOled}
      aria-label={label}
      title={tooltip}
      data-eneo-mode={mode}
      onClick={onToggle}
    >
      <span aria-hidden="true">{isOled ? OLED_ICON : NORMAL_ICON}</span>
    </Button>
  );
}

/**
 * Bouton du Mode ENEO Outage — `FCT-905`, `D5`, `D6`.
 *
 * @returns Le bouton, branché sur l'état du mode.
 */
export function EneoModeToggle() {
  const t = useTranslations("offline");
  const { mode, toggle } = useEneoMode();

  return (
    <EneoModeToggleView
      mode={mode}
      label={t("eneo.label")}
      tooltip={t("eneo.tooltip")}
      onToggle={toggle}
    />
  );
}
