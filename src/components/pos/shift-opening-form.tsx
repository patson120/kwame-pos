"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { callServerAction } from "@/lib/action-result";
import { formatFCFA } from "@/lib/format";
import type { RegisterView, ShiftErrorCode } from "@/lib/pos-shift";
import { toKeypadDigits } from "@/lib/pos-shift";
import { openShiftAction } from "@/server/cash/actions";

import { AmountKeypad } from "./amount-keypad";
import { usePosToast } from "./pos-toast";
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
 *
 * ## Le choix est **explicite** (`R2`, `P13.1`)
 *
 * Tant qu'aucune caisse n'est choisie, le sélecteur affiche une **option
 * vide** qui l'annonce, et l'action primaire « Ouvrir » reste
 * **désactivée** : le système ne choisit jamais une caisse à la place du
 * caissier quand plusieurs caisses sont actives. Le dernier choix mémorisé
 * sur le poste pré-sélectionne le sélecteur, mais il ne **contraint** jamais
 * l'ouverture (`R3`).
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
  const { notify } = usePosToast();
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

    /*
     * La caisse est ouverte : la confirmation est **éphémère** (toast), pas
     * un bandeau qui resterait à l'écran (`CDC v2.32` § 4.3, pattern
     * « toast »).
     */
    notify("success", t("state.open"));

    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("opening.title")}</CardTitle>
        <p className="type-body text-muted-foreground">
          {t("opening.description")}
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="shift-register">{t("opening.register")}</Label>
          {/*
            Le sélecteur ne propose que des caisses **actives** (`FCT-207`).
            L'option vide porte le **libellé d'invite** : elle dit
            explicitement qu'aucune caisse n'est encore choisie — l'action
            primaire reste désactivée tant que le caissier n'a pas fait son
            choix.
          */}
          <select
            id="shift-register"
            className="min-h-touch w-full rounded-control border border-input bg-surface-1 px-4 py-3 type-body"
            value={selectedRegisterId ?? ""}
            onChange={(event) => {
              const next = event.target.value;
              router.push(
                next.length === 0 ? "/pos/shift" : `/pos/shift?register=${next}`,
              );
            }}
          >
            <option value="">{t("opening.registerPlaceholder")}</option>

            {registers.map((register) => (
              <option key={register.id} value={register.id}>
                {register.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="shift-starting-cash">{t("opening.amount")}</Label>

          {/*
            Le montant saisi est **le** point de lecture : il est affiché en
            chiffres tabulaires, sur une surface **enfoncée** (le creux, pas
            l'élément), au format FCFA (`RG-029`).
          */}
          <div
            className="flex min-h-16 items-center justify-center rounded-card border border-border-subtle bg-surface-sunken px-4 py-4"
            role="status"
            aria-live="polite"
          >
            {/*
              Le montant est le **bonheur d'entrée** de l'écran : il porte
              le rôle `display` (30/36) et des chiffres **tabulaires** —
              `UI-04`.
            */}
            <span className="type-display text-amount text-foreground">
              {formatFCFA(amount)}
            </span>
          </div>

          <p className="type-body text-muted-foreground">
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
          <p
            role="alert"
            className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
          >
            {t(`errors.${error}`)}
          </p>
        ) : null}

        {/*
          L'action **primaire** de l'état « aucune caisse ouverte » : ouvrir
          la caisse. Elle est la seule action principale de cet état
          (`RG-020`).
          *
          * Elle reste **désactivée** tant qu'aucune caisse n'est choisie :
          * l'ouverture exige un choix **explicite** de la caisse (`R2`),
          * et le serveur refuserait de toute façon un identifiant vide.
        */}
        <Button
          className="min-h-touch"
          disabled={pending || selectedRegisterId === null}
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
