"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CUSTOMER_ERROR_MESSAGE_KEYS,
  type CustomerActionResult,
  type CustomerErrorCode,
} from "@/lib/customers-messages";
import {
  CUSTOMER_LANGUAGE_LABEL_KEYS,
  CUSTOMER_PREFERRED_LANGS,
  type CustomerListItem,
} from "@/lib/customers-types";

/**
 * Formulaire de **création** et de **modification** d'un client — `FCT-701`,
 * décisions `D2` et `D3` de l'architecte (sous-lot `P4.1`).
 *
 * ## Ce que le formulaire ne fait **pas**
 *
 * Il ne valide **rien** de définitif : nom, téléphone, quartier, langue et
 * plafond sont validés **côté serveur**. Le formulaire se contente de
 * **refléter** le code d'erreur renvoyé par la Server Action, traduit dans
 * la langue active (`I18N-03`).
 *
 * ## Le téléphone
 *
 * La saisie est **libre** (`+237 6 77 12 23 33`, `00237 6 77 12 23 33`,
 * `6 77 12 23 33`…) : c'est le **serveur** qui la normalise au format
 * canonique (9 chiffres, `6` ou `2`) et qui refuse toute autre forme
 * (`D3`). Le hint affiche le format attendu.
 *
 * ## Les points de fidélité ne sont **pas** saisis (`D2`)
 *
 * Les points se gagnent par les ventes : aucune écriture manuelle n'est
 * possible, et le champ n'existe donc pas dans le formulaire.
 */

/** Mode du formulaire. */
export type CustomerFormMode = "create" | "edit";

/** Propriétés du formulaire client. */
export interface CustomerFormDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Mode d'édition. */
  readonly mode: CustomerFormMode;
  /** Client édité (`null` en mode création). */
  readonly customer: CustomerListItem | null;
  /** Soumet le formulaire et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<CustomerActionResult>;
}

/**
 * Formulaire client.
 *
 * @param props Propriétés du formulaire.
 * @returns La boîte de dialogue.
 */
export function CustomerFormDialog({
  open,
  onOpenChange,
  mode,
  customer,
  onSubmit,
}: CustomerFormDialogProps) {
  const t = useTranslations("customers");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [preferredLang, setPreferredLang] = useState("FR");
  const [creditLimit, setCreditLimit] = useState("");
  const [errorCode, setErrorCode] = useState<CustomerErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isCreate = mode === "create";

  // Le formulaire est (re)rempli à chaque ouverture : aucune saisie d'un
  // client ne subsiste dans un autre.
  useEffect(() => {
    if (!open) {
      return;
    }

    setName(customer?.name ?? "");
    setPhone(customer?.phone ?? "");
    setAddress(customer?.address ?? "");
    setPreferredLang(customer?.preferredLang ?? "FR");
    // Le champ reprend la valeur **exacte** du plafond stocké, et non sa
    // version **formatée** (`formatFCFA`) : une valeur formatée serait
    // **rejetée** à la relecture du formulaire. En création, le champ vaut
    // `0` — un client créé **sans plafond** est un client **sans crédit**
    // (`D8`), et le champ n'est donc jamais dans un état invalide.
    setCreditLimit(customer?.creditLimit ?? "0");
    setErrorCode(null);
  }, [open, customer]);

  /**
   * Soumet le formulaire.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    formData.set("name", name);
    formData.set("phone", phone);
    formData.set("address", address);
    formData.set("preferredLang", preferredLang);
    formData.set("creditLimit", creditLimit);

    if (!isCreate && customer !== null) {
      formData.set("targetId", customer.id);
    }

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await onSubmit(formData);

      if (!result.ok && result.code !== null) {
        setErrorCode(result.code);
        return;
      }

      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isCreate ? t("form.createTitle") : t("form.editTitle")}
          </DialogTitle>
          <DialogDescription>
            {isCreate ? t("form.createDescription") : t("form.editDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="customer-name">{t("form.name")}</Label>
              <Input
                id="customer-name"
                name="name"
                autoComplete="off"
                required
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="customer-address">{t("form.address")}</Label>
              <Input
                id="customer-address"
                name="address"
                autoComplete="off"
                value={address}
                onChange={(event) => {
                  setAddress(event.target.value);
                }}
              />
            </div>

            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="customer-phone">{t("form.phone")}</Label>
              <Input
                id="customer-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                required
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("form.phoneHint")}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="customer-preferred-lang">
                {t("form.preferredLang")}
              </Label>
              <Select
                value={preferredLang}
                onValueChange={(value) => {
                  setPreferredLang(value);
                }}
              >
                <SelectTrigger id="customer-preferred-lang">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CUSTOMER_PREFERRED_LANGS.map((lang) => (
                    <SelectItem key={lang} value={lang}>
                      {t(CUSTOMER_LANGUAGE_LABEL_KEYS[lang])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="type-caption text-muted-foreground">
                {t("form.preferredLangHint")}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="customer-credit-limit">{t("form.creditLimit")}</Label>
              <Input
                id="customer-credit-limit"
                name="creditLimit"
                inputMode="decimal"
                autoComplete="off"
                value={creditLimit}
                onChange={(event) => {
                  setCreditLimit(event.target.value);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("form.creditLimitHint")}
              </p>
            </div>
          </div>

          {errorCode === null ? null : (
            <p
              role="alert"
              className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
            >
              {t(CUSTOMER_ERROR_MESSAGE_KEYS[errorCode])}
            </p>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                onOpenChange(false);
              }}
              disabled={isSubmitting}
            >
              {t("form.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isCreate ? t("form.create") : t("form.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
