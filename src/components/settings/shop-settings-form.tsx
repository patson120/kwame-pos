"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { callServerAction } from "@/lib/action-result";
import {
  SETTINGS_ERROR_MESSAGE_KEYS,
  type SettingsErrorCode,
  type ShopSettingsView,
} from "@/lib/settings-types";
import { updateShopSettingsAction } from "@/server/settings/actions";

/**
 * Formulaire des **paramètres de la boutique** — `FCT-702`, `§1.3`,
 * décision `D4` de l'architecte (sous-lot `P4.1`).
 *
 * ## Ce que le formulaire porte
 *
 * - le **nom** de la boutique ;
 * - son **quartier** ;
 * - son **téléphone** — qui sert au lien `wa.me` du **reçu** (`B12`) : il
 *   admet un **numéro camerounais canonique** ou le **repère masqué**
 *   du CDC (`6XX XXX XXX`), qui vaut « non configuré » (`C2`) ;
 * - la **valeur du point de fidélité** (`ShopSettings.loyaltyPointValue`),
 *   par défaut **1 000 FCFA = 1 point**.
 *
 * ## L'effet est **futur** (`D4`)
 *
 * La valeur du point ne s'applique qu'aux ventes **à venir** : les points
 * gagnés par les ventes passées sont **figés** et ne sont jamais recalculés.
 * Le formulaire le dit explicitement : aucune vente n'est réécrite.
 *
 * ## Les écritures passent par une Server Action — `NFR-03`
 *
 * Le formulaire n'accède **jamais** à la base : il déclenche la Server
 * Action des paramètres, dont la permission `settings` est revérifiée **côté
 * serveur** (`D9`).
 */

/** Propriétés du formulaire de paramètres. */
export interface ShopSettingsFormProps {
  /** Paramètres en vigueur. */
  readonly settings: ShopSettingsView;
}

/**
 * Formulaire des paramètres de la boutique.
 *
 * @param props Propriétés du formulaire.
 * @returns Le formulaire.
 */
export function ShopSettingsForm({ settings }: ShopSettingsFormProps) {
  const t = useTranslations("settings");
  const router = useRouter();

  const [shopName, setShopName] = useState(settings.shopName);
  const [shopArea, setShopArea] = useState(settings.shopArea ?? "");
  const [shopPhone, setShopPhone] = useState(settings.shopPhone ?? "");
  const [loyaltyPointValue, setLoyaltyPointValue] = useState(
    String(settings.loyaltyPointValue),
  );
  const [errorCode, setErrorCode] = useState<SettingsErrorCode | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Les champs suivent les paramètres en vigueur : un rafraîchissement de
  // l'écran réaligne le formulaire sur l'état réel de la base.
  useEffect(() => {
    setShopName(settings.shopName);
    setShopArea(settings.shopArea ?? "");
    setShopPhone(settings.shopPhone ?? "");
    setLoyaltyPointValue(String(settings.loyaltyPointValue));
  }, [settings]);

  /**
   * Soumet le formulaire de paramètres.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    formData.set("shopName", shopName);
    formData.set("shopArea", shopArea);
    formData.set("shopPhone", shopPhone);
    formData.set("loyaltyPointValue", loyaltyPointValue);

    setIsSubmitting(true);
    setErrorCode(null);
    setIsSaved(false);

    try {
      const result = await callServerAction(
        () => updateShopSettingsAction(formData),
        { ok: false, code: "access-denied" },
      );

      if (!result.ok) {
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setIsSaved(true);
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("form.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="settings-shop-name">{t("form.shopName")}</Label>
            <Input
              id="settings-shop-name"
              name="shopName"
              autoComplete="off"
              required
              value={shopName}
              onChange={(event) => {
                setShopName(event.target.value);
              }}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="settings-shop-area">{t("form.shopArea")}</Label>
            <Input
              id="settings-shop-area"
              name="shopArea"
              autoComplete="off"
              value={shopArea}
              onChange={(event) => {
                setShopArea(event.target.value);
              }}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="settings-shop-phone">{t("form.shopPhone")}</Label>
            <Input
              id="settings-shop-phone"
              name="shopPhone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={shopPhone}
              onChange={(event) => {
                setShopPhone(event.target.value);
              }}
            />
            <p className="text-xs text-muted-foreground">
              {t("form.shopPhoneHint")}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="settings-loyalty-point-value">
              {t("form.loyaltyPointValue")}
            </Label>
            <Input
              id="settings-loyalty-point-value"
              name="loyaltyPointValue"
              inputMode="numeric"
              autoComplete="off"
              required
              value={loyaltyPointValue}
              onChange={(event) => {
                setLoyaltyPointValue(event.target.value);
              }}
            />
            <p className="text-xs text-muted-foreground">
              {t("form.loyaltyPointValueHint")}
            </p>
          </div>

          {errorCode === null ? null : (
            <p
              role="alert"
              className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
            >
              {t(SETTINGS_ERROR_MESSAGE_KEYS[errorCode])}
            </p>
          )}

          <p aria-live="polite" className="text-sm text-muted-foreground">
            {isSaved ? t("form.saved") : ""}
          </p>

          <div>
            <Button type="submit" disabled={isSubmitting}>
              {t("form.save")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
