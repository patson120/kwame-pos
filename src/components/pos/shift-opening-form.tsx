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
import type { RegisterView, ShiftErrorCode } from "@/lib/pos-shift";
import { toKeypadDigits } from "@/lib/pos-shift";
import { openShiftAction } from "@/server/cash/actions";

import { AmountKeypad } from "./amount-keypad";
import { QuickDenominations } from "./quick-denominations";

/**
 * Écran d'**ouverture de caisse** — `FCT-201`, `RG-020`, `NFR-07`.
 *
 * ## Le fond de caisse est **obligatoire**
 *
 * `RG-020` : « l'ouverture exige la saisie du fond de caisse ». Le pavé
 * tactile et les coupures rapides rendent cette saisie rapide, mais elle
 * reste **nécessaire** : le montant déclaré est le premier terme du montant
 * attendu (`RG-022`), et sa trace est conservée au journal d'audit
 * (`SEC-01`).
 *
 * ## La caisse se choisit **avant** l'ouverture
 *
 * Le sélecteur de caisse navigue vers `/pos/shift?register=…` : l'état
 * affiché (caisse déjà ouverte ou non) correspond donc toujours à la caisse
 * réellement visée — le serveur reste la source de vérité (`AD-15`).
 */

/** Propriétés du {@link ShiftOpeningForm}. */
export interface ShiftOpeningFormProps {
  /** Caisses disponibles. */
  readonly registers: readonly RegisterView[];
  /** Caisse actuellement sélectionnée. */
  readonly selectedRegisterId: string | null;
  /**
   * Fond de caisse **par défaut** — celui déclaré au shift précédent sur
   * cette caisse (`FCT-201`).
   *
   * La valeur reste une **déclaration** du caissier : elle est pré-remplie
   * pour être corrigée ou confirmée, jamais appliquée à l'insu du caissier
   * (`RG-020`).
   */
  readonly defaultStartingCash: string | null;
}

/**
 * Formulaire d'ouverture de caisse.
 *
 * @param props Propriétés du formulaire.
 * @returns Le formulaire.
 */
export function ShiftOpeningForm({
  registers,
  selectedRegisterId,
  defaultStartingCash,
}: ShiftOpeningFormProps) {
  const t = useTranslations("pos.shift");
  const router = useRouter();
  const [amount, setAmount] = useState(
    defaultStartingCash === null ? "" : toKeypadDigits(defaultStartingCash),
  );
  const [error, setError] = useState<ShiftErrorCode | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(): Promise<void> {
    setPending(true);
    setError(null);

    const formData = new FormData();
    formData.set("registerId", selectedRegisterId ?? "");
    formData.set("startingCash", amount);

    const result = await callServerAction(
      () => openShiftAction(formData),
      { ok: false, code: "access-denied", shiftId: null },
    );

    setPending(false);

    if (!result.ok) {
      setError(result.code);
      return;
    }

    setAmount("");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("opening.title")}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("opening.description")}
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="shift-register">{t("opening.register")}</Label>
          <select
            id="shift-register"
            className="min-h-touch w-full rounded-2xl border border-input bg-card px-4 py-3 text-base shadow-clay-inset"
            value={selectedRegisterId ?? ""}
            onChange={(event) => {
              const next = event.target.value;
              router.push(
                next.length === 0 ? "/pos/shift" : `/pos/shift?register=${next}`,
              );
            }}
          >
            {registers.map((register) => (
              <option key={register.id} value={register.id}>
                {register.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="shift-starting-cash">{t("opening.amount")}</Label>

          <div
            className="flex min-h-16 items-center justify-center rounded-3xl bg-card px-4 py-4 shadow-clay-inset"
            role="status"
            aria-live="polite"
          >
            <Amount
              value={amount}
              className="text-3xl font-semibold tracking-tight"
            />
          </div>

          <p className="text-sm text-muted-foreground">
            {t("opening.amountHint")}
          </p>

          <Input
            id="shift-starting-cash"
            name="startingCash"
            className="sr-only"
            value={amount}
            readOnly
            aria-label={t("opening.amount")}
          />

          <QuickDenominations
            value={amount}
            onChange={setAmount}
            disabled={pending}
          />

          <AmountKeypad
            value={amount}
            onChange={setAmount}
            disabled={pending}
          />
        </div>

        {error !== null ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {t(`errors.${error}`)}
          </p>
        ) : null}

        <Button
          className="min-h-touch"
          disabled={pending}
          onClick={() => {
            void submit();
          }}
        >
          {t("opening.submit")}
        </Button>
      </CardContent>
    </Card>
  );
}
