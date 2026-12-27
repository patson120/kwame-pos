"use client";

import { Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

import { usePosPreferences } from "./use-pos-preferences";

/**
 * Réglages du **poste de caisse** — `UI-05`, `UI-06`.
 *
 * ## Un réglage, pas une administration
 *
 * Le CDC exige un « interrupteur ON/OFF dans les paramètres » pour le retour
 * sonore et haptique. Ce réglage n'est **pas** une administration : il
 * concerne la **machine**, pas le compte. Il est donc accessible à **tous
 * les rôles** qui ouvrent la caisse, et stocké dans le `localStorage` du
 * poste (`src/lib/pos-preferences.ts`).
 *
 * ## Accessibilité — `NFR-07`
 *
 * - chaque interrupteur est un `role="switch"` avec `aria-checked` ;
 * - sa cible tactile fait au moins **48 × 48 px** (`min-h-touch`,
 *   `min-w-touch`) ;
 * - son libellé est **traduit** (`I18N-03`) et associé par `aria-labelledby` ;
 * - le changement est appliqué **instantanément**, sans rechargement.
 *
 * ## Câblage dans le shell
 *
 * Le composant est livré **isolé** : le shell (`src/components/shell/**`)
 * appartient à un autre dépôt. L'architecte pourra poser
 * {@link StationPreferencesButton} dans l'en-tête du shell ; en attendant, le
 * même bouton est disponible dans la barre d'outils de l'écran `/pos`.
 */

/** Propriétés de {@link StationPreferencesDialog}. */
export interface StationPreferencesDialogProps {
  /** État d'ouverture de la boîte de dialogue. */
  readonly open: boolean;
  /** Changement d'état d'ouverture. */
  readonly onOpenChange: (open: boolean) => void;
}

/**
 * Interrupteur accessible (cible ≥ 48 px, `NFR-07`).
 */
interface PreferenceSwitchProps {
  /** Libellé accessible de l'interrupteur. */
  readonly label: string;
  /** État courant. */
  readonly checked: boolean;
  /** Bascule de l'état. */
  readonly onCheckedChange: (checked: boolean) => void;
  /** Identifiant du libellé (association `aria-labelledby`). */
  readonly labelId: string;
}

/**
 * Interrupteur du design system, conforme à `role="switch"`.
 *
 * @param props Propriétés de l'interrupteur.
 * @returns L'interrupteur.
 */
function PreferenceSwitch({
  label,
  checked,
  onCheckedChange,
  labelId,
}: PreferenceSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      onClick={() => {
        onCheckedChange(!checked);
      }}
      className="inline-flex min-h-touch min-w-touch items-center justify-center rounded-control"
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative inline-flex h-7 w-14 items-center rounded-full border px-1",
          "transition-colors duration-200 ease-clay",
          checked
            ? "border-transparent bg-primary"
            : "border-border bg-muted",
        )}
      >
        <span
          className={cn(
            "size-5 rounded-full bg-surface-2",
            "transition-transform duration-200 ease-clay",
            checked ? "translate-x-7" : "translate-x-0",
          )}
        />
      </span>
      <span className="sr-only">{label}</span>
    </button>
  );
}

/**
 * Boîte de dialogue des réglages du poste — `UI-05`, `UI-06`.
 *
 * @param props Propriétés de la boîte de dialogue.
 * @returns La boîte de dialogue.
 */
export function StationPreferencesDialog({
  open,
  onOpenChange,
}: StationPreferencesDialogProps) {
  const t = useTranslations("pos");
  const { preferences, setSoundEnabled, setHapticsEnabled } =
    usePosPreferences();
  const soundLabelId = useId();
  const hapticsLabelId = useId();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("feedback.dialogTitle")}</DialogTitle>
          <DialogDescription>
            {t("feedback.dialogDescription")}
          </DialogDescription>
        </DialogHeader>

        <ul className="flex flex-col gap-3">
          <li className="flex items-center justify-between gap-4 rounded-card border border-border-subtle bg-surface-1 p-3">
            <span className="flex min-w-0 flex-col">
              <span id={soundLabelId} className="font-medium">
                {t("feedback.sound")}
              </span>
              <span className="type-body text-muted-foreground">
                {t("feedback.soundHint")}
              </span>
            </span>
            <PreferenceSwitch
              label={t("feedback.sound")}
              labelId={soundLabelId}
              checked={preferences.soundEnabled}
              onCheckedChange={setSoundEnabled}
            />
          </li>

          <li className="flex items-center justify-between gap-4 rounded-card border border-border-subtle bg-surface-1 p-3">
            <span className="flex min-w-0 flex-col">
              <span id={hapticsLabelId} className="font-medium">
                {t("feedback.haptics")}
              </span>
              <span className="type-body text-muted-foreground">
                {t("feedback.hapticsHint")}
              </span>
            </span>
            <PreferenceSwitch
              label={t("feedback.haptics")}
              labelId={hapticsLabelId}
              checked={preferences.hapticsEnabled}
              onCheckedChange={setHapticsEnabled}
            />
          </li>
        </ul>

        <DialogFooter>
          <Button variant="outline" onClick={() => {
            onOpenChange(false);
          }}>
            {t("feedback.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Bouton d'ouverture des réglages du poste — point d'entrée pour le shell.
 *
 * Le composant est **auto-porté** : il gère son propre état d'ouverture et
 * peut donc être posé tel quel dans l'en-tête du shell par l'architecte.
 *
 * @returns Le bouton et sa boîte de dialogue.
 */
export function StationPreferencesButton() {
  const t = useTranslations("pos");
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        variant="outline"
        className="px-3 py-2 text-sm sm:px-6 sm:py-3 sm:text-base"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        <Settings aria-hidden="true" />
        {t("feedback.settings")}
      </Button>

      <StationPreferencesDialog
        open={isOpen}
        onOpenChange={setIsOpen}
      />
    </>
  );
}
