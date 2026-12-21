"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { callServerAction } from "@/lib/action-result";
import {
  SETTINGS_ERROR_MESSAGE_KEYS,
  type SettingsErrorCode,
  type ShopSettingsView,
} from "@/lib/settings-types";
import { updateShopSettingsAction } from "@/server/settings/actions";

/**
 * Formulaire des **paramètres de la boutique** — `FCT-702`, `§1.3`,
 * décision `D4` de l'architecte (sous-lot `P4.1`), et `CDC v2.32` § 4.3
 * (phase `P10.3`).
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
 *
 * ## La restructuration (`P10.3`)
 *
 * - **formulaire groupé par thème** : deux grappes — **boutique** (identité)
 *   et **fidélité** (valeur du point) — jamais un bloc unique de quatre
 *   champs ;
 * - **valeurs alignées** : le montant de la valeur du point est **aligné à
 *   droite** et **tabulaire** (`UI-04`) ;
 * - **action primaire** : « Enregistrer » est le bouton de marque de
 *   l'écran ;
 * - **confirmation sur modification sensible** : changer la **valeur du point
 *   de fidélité** demande une confirmation explicite — la modification est
 *   future pour les ventes, mais elle change la valeur des points à venir
 *   (`D4`).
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
  const tCommon = useTranslations("common");
  const tTables = useTranslations("tables");
  const router = useRouter();
  const toast = useToast();

  const [shopName, setShopName] = useState(settings.shopName);
  const [shopArea, setShopArea] = useState(settings.shopArea ?? "");
  const [shopPhone, setShopPhone] = useState(settings.shopPhone ?? "");
  const [loyaltyPointValue, setLoyaltyPointValue] = useState(
    String(settings.loyaltyPointValue),
  );
  const [errorCode, setErrorCode] = useState<SettingsErrorCode | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [pendingFormData, setPendingFormData] = useState<FormData | null>(null);

  // Les champs suivent les paramètres en vigueur : un rafraîchissement de
  // l'écran réaligne le formulaire sur l'état réel de la base.
  useEffect(() => {
    setShopName(settings.shopName);
    setShopArea(settings.shopArea ?? "");
    setShopPhone(settings.shopPhone ?? "");
    setLoyaltyPointValue(String(settings.loyaltyPointValue));
  }, [settings]);

  /**
   * Enregistre les paramètres auprès du serveur.
   *
   * @param formData Données du formulaire.
   */
  async function save(formData: FormData): Promise<void> {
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
      toast.success(t("form.saved"));
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  /**
   * Soumet le formulaire de paramètres.
   *
   * La **valeur du point de fidélité** est une modification **sensible** :
   * elle change la valeur des points à venir, sans toucher aux points déjà
   * gagnés (`D4`). L'écran demande donc une **confirmation explicite**
   * avant d'écrire (`P10.3`).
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

    const isLoyaltyChanged =
      loyaltyPointValue !== String(settings.loyaltyPointValue);

    if (isLoyaltyChanged) {
      setPendingFormData(formData);
      setIsConfirmOpen(true);
      return;
    }

    await save(formData);
  }

  /**
   * Confirme la modification sensible et enregistre les paramètres.
   */
  async function handleConfirm(): Promise<void> {
    if (pendingFormData === null) {
      return;
    }

    const formData = pendingFormData;

    setPendingFormData(null);
    setIsConfirmOpen(false);

    await save(formData);
  }

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
    >
      {/*
       * **Grappe 1 — la boutique** : l'identité de la boutique, dont le
       * téléphone porte le lien `wa.me` du reçu (`B12`).
       */}
      <Card>
        <CardHeader>
          <CardTitle>{tCommon("shop")}</CardTitle>
        </CardHeader>

        <CardContent className="grid gap-4 sm:grid-cols-2">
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

          <div className="flex flex-col gap-2 sm:col-span-2">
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
            <p className="type-caption text-muted-foreground">
              {t("form.shopPhoneHint")}
            </p>
          </div>
        </CardContent>
      </Card>

      {/*
       * **Grappe 2 — la fidélité** : la valeur d'un point, seule règle
       * **paramétrable** de la fidélité (`FCT-702`).
       */}
      <Card>
        <CardHeader>
          <CardTitle>{tTables("customers.loyaltyPoints")}</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-2">
          <Label htmlFor="settings-loyalty-point-value">
            {t("form.loyaltyPointValue")}
          </Label>
          <Input
            id="settings-loyalty-point-value"
            name="loyaltyPointValue"
            inputMode="numeric"
            autoComplete="off"
            required
            className="text-right tabular-nums"
            value={loyaltyPointValue}
            onChange={(event) => {
              setLoyaltyPointValue(event.target.value);
            }}
          />
          <p className="type-caption text-muted-foreground">
            {t("form.loyaltyPointValueHint")}
          </p>
        </CardContent>
      </Card>

      {errorCode === null ? null : (
        <p
          role="alert"
          className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
        >
          {t(SETTINGS_ERROR_MESSAGE_KEYS[errorCode])}
        </p>
      )}

      {/*
       * La confirmation reste **en ligne** (`aria-live`) : elle est lue par
       * les lecteurs d'écran et **reste visible** après la fermeture du
       * toast — qui ne vit que quatre secondes.
       */}
      <p aria-live="polite" className="type-body text-muted-foreground">
        {isSaved ? t("form.saved") : ""}
      </p>

      <div>
        <Button type="submit" disabled={isSubmitting}>
          {t("form.save")}
        </Button>
      </div>

      {/*
       * La **confirmation de modification sensible** (`P10.3`) : la valeur du
       * point de fidélité change la valeur des points à venir. Le dialogue
       * explique la portée exacte du changement.
       */}
      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("form.loyaltyPointValue")}</DialogTitle>
            <DialogDescription>
              {t("form.loyaltyPointValueHint")}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsConfirmOpen(false);
                setPendingFormData(null);
              }}
              disabled={isSubmitting}
            >
              {tCommon("cancel")}
            </Button>
            <Button
              onClick={() => {
                void handleConfirm();
              }}
              disabled={isSubmitting}
            >
              {t("form.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
