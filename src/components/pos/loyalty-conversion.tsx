"use client";

import { Gift } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCartFCFA } from "@/lib/pos-cart";
import {
  boundLoyaltyPointsInput,
  isLoyaltyConversionAvailable,
} from "@/lib/pos-loyalty";
import { readPosLoyaltySettingsAction } from "@/server/sales/loyalty-actions";

import { usePosPayment } from "./pos-payment-provider";

/**
 * Entrée de **conversion des points de fidélité** en remise — `FCT-702`,
 * `D1`, `D2`, `D3`, `D13`, `D14`.
 *
 * ## Où vit le bouton (`D1`)
 *
 * L'entrée est rendue dans la **section client** de la **modale
 * d'encaissement** : le caissier l'aperçoit là où il choisit le client, donc
 * au moment où il sait de combien de points le client dispose.
 *
 * ## Quand l'entrée est-elle affichée (`D1`)
 *
 * Elle n'est affichée que si **les trois** conditions sont réunies :
 *
 * 1. un **client est sélectionné** ;
 * 2. son **solde de points est supérieur à zéro** ;
 * 3. la **valeur du point en vigueur est supérieure à zéro**.
 *
 * Ce qui n'est pas applicable **n'est pas rendu** : aucun bouton désactivé
 * hors opération en cours (`AD-08`).
 *
 * ## Le client ne transmet **jamais** un montant (`D2`)
 *
 * Le caissier saisit un **nombre de points** : le serveur **recalcule** la
 * remise, dans la transaction de la vente, à partir du catalogue, du solde du
 * client et de la valeur du point en vigueur. L'interface n'affiche qu'une
 * **estimation**, bornée par le solde et par le total du ticket (`D3`).
 *
 * ## La saisie est **bornée** (`C4`)
 *
 * Le nombre de points saisi ne peut pas dépasser le **maximum convertible**
 * annoncé (borne par le **solde** du client et par le **total du ticket**) :
 * le caissier ne tombe donc pas dans un refus du serveur pour une saisie
 * impossible, et le bouton « maximum » reste cohérent avec cette borne. Le
 * serveur reste **seul maître** (`D2`) : cette borne est une ergonomie, pas
 * une règle métier.
 *
 * ## La conversion n'est **pas** validée par le PIN Manager (`D4`)
 *
 * Les points sont un avantage **déjà acquis** par le client : la remise
 * n'exige donc **aucune** validation de responsable. Elle est en revanche
 * **tracée** par le serveur.
 */
export function LoyaltyConversionEntry() {
  const t = useTranslations("pos.sale.loyaltyConversion");
  const payment = usePosPayment();
  /*
   * Le client du ticket : c'est **lui** qui porte les points convertis. Le
   * plan de crédit n'est qu'une **figée** de ce même client : il ne peut donc
   * jamais le remplacer.
   */
  const customer = payment.customer ?? payment.planCredit?.customer ?? null;
  const [draft, setDraft] = useState("");

  /*
   * La **valeur du point** et le **droit de convertir** sont lus par le
   * serveur : l'interface ne les devine jamais (`D1`, `D2`, `D12`).
   *
   * Le rappel est **stable** : les paramètres ne sont lus qu'une fois, au
   * montage de l'entrée.
   */
  const setLoyaltySettings = payment.setLoyaltySettings;

  const refreshPointValue = useCallback((): void => {
    void readPosLoyaltySettingsAction().then((result) => {
      if (result.ok) {
        setLoyaltySettings({
          pointValue: result.pointValue,
          canConvert: result.canConvert,
        });
      }
    });
  }, [setLoyaltySettings]);

  useEffect(() => {
    refreshPointValue();
  }, [refreshPointValue]);

  /*
   * Les trois conditions d'affichage (`D1`) : client sélectionné, solde
   * **strictement positif**, valeur du point **strictement positive**. Elles
   * sont appliquées par la **règle du domaine** : l'interface ne décide
   * jamais seule de ce qui est applicable.
   *
   * S'y ajoute le **droit de convertir** (`D12`) : la conversion exige les
   * permissions `checkout` **et** `discounts`. L'entrée n'est donc **pas**
   * proposée à un profil qui ne pourrait pas l'appliquer — ce qui évite un
   * bouton qui mènerait à un refus.
   */
  if (!payment.loyaltyConversionAllowed) {
    return null;
  }

  if (
    !isLoyaltyConversionAvailable({
      customerId: customer?.id ?? null,
      customerPoints: customer?.loyaltyPoints ?? 0,
      pointValue: payment.loyaltyPointValue,
    })
  ) {
    return null;
  }

  const pointValueCents = (payment.loyaltyPointValue ?? 0) * 100;
  const appliedPoints = payment.loyaltyPointsToRedeem;
  const maxPoints = payment.maxLoyaltyPoints;

  /**
   * Applique la conversion demandée — `FCT-702`.
   *
   * @param points Nombre de points à convertir.
   */
  const apply = (points: number): void => {
    payment.setLoyaltyPointsToRedeem(points);
    setDraft("");
  };

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border-subtle p-3">
      <p className="flex items-center gap-2 type-body font-semibold">
        <Gift aria-hidden="true" className="size-4" />
        {t("title")}
      </p>

      <p className="type-caption text-muted-foreground">{t("description")}</p>

      <p className="type-caption text-amount text-muted-foreground">
        {t("pointValue", { amount: formatCartFCFA(pointValueCents) })}
      </p>

      <p className="type-caption text-muted-foreground">
        {t("balance", { points: customer?.loyaltyPoints ?? 0 })}
      </p>

      <p className="type-caption text-muted-foreground">
        {t("maxPoints", { points: maxPoints })}
      </p>

      <div className="flex flex-col gap-1">
        <Label htmlFor="pos-loyalty-points">{t("pointsLabel")}</Label>
        <Input
          id="pos-loyalty-points"
          inputMode="numeric"
          autoComplete="off"
          value={draft}
          aria-describedby="pos-loyalty-points-hint"
          onChange={(event) => {
            setDraft(
              boundLoyaltyPointsInput({
                value: event.target.value,
                maxPoints,
              }),
            );
          }}
        />
        <p id="pos-loyalty-points-hint" className="type-caption text-muted-foreground">
          {t("pointsHint", { points: maxPoints })}
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          variant="secondary"
          onClick={() => {
            apply(Number.parseInt(draft, 10) || 0);
          }}
        >
          {t("applyButton")}
        </Button>

        <Button
          variant="outline"
          onClick={() => {
            apply(maxPoints);
          }}
        >
          {t("maxButton")}
        </Button>
      </div>

      {/*
        La conversion **appliquée** : la remise est rappelée, et le total à
        payer est annoncé — c'est le caissier qui doit voir l'effet de son
        geste avant d'encaisser (`D14`).
      */}
      {appliedPoints > 0 ? (
        <div
          aria-live="polite"
          className="flex flex-col gap-2 rounded-control bg-surface-2 px-4 py-3"
        >
          <p className="type-body font-medium text-amount">
            {t("applied", {
              amount: formatCartFCFA(payment.loyaltyDiscountCents),
              points: appliedPoints,
            })}
          </p>
          <p className="type-body font-semibold text-amount">
            {t("appliedOnTicket", {
              amount: formatCartFCFA(payment.payableTotalCents),
            })}
          </p>
          <Button
            variant="ghost"
            onClick={() => {
              apply(0);
            }}
          >
            {t("removeButton")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
