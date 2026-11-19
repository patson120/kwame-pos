"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Amount } from "@/components/ui/amount";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { callServerAction } from "@/lib/action-result";
import type { ShiftErrorCode } from "@/lib/pos-shift";
import { closeShiftBlindAction } from "@/server/cash/actions";

import { AmountKeypad } from "./amount-keypad";
import { QuickDenominations } from "./quick-denominations";

/**
 * Clôture **à l'aveugle** d'un shift — `FCT-203`, `RG-021`, `RG-023`,
 * `SEC-03`, `AD-10`.
 *
 * ## Ce que cet écran affiche
 *
 * **Uniquement** le montant que le caissier a compté, et la note de clôture.
 * Ni le montant attendu, ni l'écart, ni un solde, ni un historique de
 * comparaison : le composant ne reçoit d'ailleurs **aucune** donnée de
 * clôture — il ne connaît que l'identifiant du shift (`OpenShiftView` ne
 * porte ni `expectedCash` ni `cashDifference`).
 *
 * ## Ce que le serveur fait
 *
 * Il calcule le montant attendu **dans la transaction de clôture** et compare
 * au montant compté (`RG-022`). L'écart éventuel est tracé et visible de
 * l'`Admin` seul, dans le Rapport Z (`AD-09`).
 *
 * ## La note
 *
 * La note est **obligatoire** à chaque clôture : `RG-023` l'exige lorsqu'un
 * écart est constaté, et l'exiger à chaque fois empêche qu'une réponse
 * d'erreur révèle l'existence d'un écart — un oracle qui permettrait de
 * retrouver le montant attendu par essais successifs (`SEC-03`).
 */

/** Notes rapides proposées à la clôture. */
const QUICK_NOTE_KEYS = ["normal", "difference", "count"] as const;

/** Propriétés du {@link BlindCloseForm}. */
export interface BlindCloseFormProps {
  /** Identifiant du shift à clôturer. */
  readonly shiftId: string;
}

/**
 * Formulaire de clôture à l'aveugle.
 *
 * @param props Propriétés du formulaire.
 * @returns Le formulaire.
 */
export function BlindCloseForm({ shiftId }: BlindCloseFormProps) {
  const t = useTranslations("pos.shift");
  const router = useRouter();
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<ShiftErrorCode | null>(null);
  const [closed, setClosed] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(): Promise<void> {
    setPending(true);
    setError(null);

    const formData = new FormData();
    formData.set("shiftId", shiftId);
    formData.set("counted", counted);
    formData.set("note", note);

    const result = await callServerAction(
      () => closeShiftBlindAction(formData),
      { ok: false, code: "access-denied", shiftId },
    );

    setPending(false);

    if (!result.ok) {
      setError(result.code);
      return;
    }

    setClosed(true);
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("close.title")}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("close.description")}
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {closed ? (
          <p
            role="status"
            className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm font-medium"
          >
            {t("close.success")}
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="blind-close-counted">{t("close.counted")}</Label>

          <div
            className="flex min-h-16 items-center justify-center rounded-3xl bg-card px-4 py-4 shadow-clay-inset"
            role="status"
            aria-live="polite"
          >
            <Amount
              value={counted}
              className="text-3xl font-semibold tracking-tight"
            />
          </div>

          <QuickDenominations
            value={counted}
            onChange={setCounted}
            disabled={pending}
          />

          <AmountKeypad
            value={counted}
            onChange={setCounted}
            disabled={pending}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="blind-close-note">{t("close.note")}</Label>

          <Input
            id="blind-close-note"
            value={note}
            maxLength={240}
            disabled={pending}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />

          <p className="text-sm text-muted-foreground">{t("close.noteHint")}</p>

          <div className="flex flex-wrap gap-2">
            {QUICK_NOTE_KEYS.map((key) => (
              <Button
                key={key}
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => {
                  setNote(t(`close.quickNotes.${key}`));
                }}
              >
                {t(`close.quickNotes.${key}`)}
              </Button>
            ))}
          </div>
        </div>

        {error !== null ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {t(`errors.${error}`)}
          </p>
        ) : null}

        <p className="text-xs text-muted-foreground">{t("close.blindNotice")}</p>

        <Button
          className="min-h-touch"
          disabled={pending || closed}
          onClick={() => {
            void submit();
          }}
        >
          {t("close.submit")}
        </Button>
      </CardContent>
    </Card>
  );
}
