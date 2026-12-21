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
  PURCHASE_ERROR_MESSAGE_KEYS,
  type PurchaseActionResult,
  type PurchaseErrorCode,
} from "@/lib/purchase-messages";
import { formatFCFA } from "@/lib/format";
import type { SupplierListItem } from "@/lib/purchase-types";

/**
 * Formulaire de création / de modification d'un fournisseur — `FCT-601`.
 *
 * ## Ce que le formulaire ne fait **pas**
 *
 * Il ne valide **rien** de définitif : nom, téléphone, société, adresse et
 * solde sont validés **côté serveur** (`src/server/purchase/forms.ts` puis
 * `src/server/purchase/suppliers.ts`). Le formulaire se contente de
 * **refléter** le code d'erreur renvoyé par la Server Action, traduit dans la
 * langue active (`I18N-03`).
 *
 * ## Le solde impayé — `FCT-603`
 *
 * Le champ saisit le **solde impayé total** du fournisseur : c'est
 * l'**agrégat** de sa dette, et non une dette unique. Lorsque l'opérateur le
 * modifie, le serveur **ajuste la dette d'ouverture** du fournisseur pour
 * maintenir l'invariant du grand livre : les dettes adossées aux bons de
 * commande ne sont **jamais** modifiées, et un nouveau total d'ouverture
 * inférieur au montant déjà réglé est **refusé** (`opening-below-paid`).
 * Le montant courant de la dette d'ouverture est affiché sous le champ :
 * l'opérateur voit donc ce qui va être ajusté.
 *
 * ## Les montants — `RG-029`, `RG-014`
 *
 * Le solde est saisi en FCFA et converti **depuis la chaîne** par le serveur :
 * il ne transite jamais par un `Float` (`RG-014`).
 */

/** Mode du formulaire. */
export type SupplierFormMode = "create" | "edit";

/** Propriétés du formulaire fournisseur. */
export interface SupplierFormDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Mode d'édition. */
  readonly mode: SupplierFormMode;
  /** Fournisseur édité (`null` en mode création). */
  readonly supplier: SupplierListItem | null;
  /** Soumet le formulaire et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<PurchaseActionResult>;
}

/**
 * Formulaire fournisseur.
 *
 * @param props Propriétés du formulaire.
 * @returns La boîte de dialogue.
 */
export function SupplierFormDialog({
  open,
  onOpenChange,
  mode,
  supplier,
  onSubmit,
}: SupplierFormDialogProps) {
  const t = useTranslations("suppliers");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [address, setAddress] = useState("");
  const [unpaidBalance, setUnpaidBalance] = useState("");
  const [errorCode, setErrorCode] = useState<PurchaseErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isCreate = mode === "create";

  // Le formulaire est (re)rempli à chaque ouverture : aucune saisie d'un
  // fournisseur ne subsiste dans un autre.
  useEffect(() => {
    if (!open) {
      return;
    }

    setName(supplier?.name ?? "");
    setPhone(supplier?.phone ?? "");
    setCompany(supplier?.company ?? "");
    setAddress(supplier?.address ?? "");

    // Le champ reprend la valeur **exacte** du solde stocké, et non sa
    // version **formatée** (`formatFCFA`) : le formatage FCFA supprime les
    // décimales et insère un séparateur de milliers — une valeur ainsi
    // formatée serait **rejetée** à la relecture du formulaire, et le solde
    // pourrait être modifié silencieusement à l'enregistrement.
    setUnpaidBalance(supplier?.balance ?? "");
    setErrorCode(null);
  }, [open, supplier]);

  /**
   * Soumet le formulaire.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    formData.set("name", name);
    formData.set("phone", phone);
    formData.set("company", company);
    formData.set("address", address);
    formData.set("unpaidBalance", unpaidBalance);

    if (!isCreate && supplier !== null) {
      formData.set("targetId", supplier.id);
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
            {isCreate ? t("suppliers.createTitle") : t("suppliers.editTitle")}
          </DialogTitle>
          <DialogDescription>
            {isCreate
              ? t("suppliers.createDescription")
              : t("suppliers.editDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="supplier-name">{t("suppliers.name")}</Label>
            <Input
              id="supplier-name"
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
            <Label htmlFor="supplier-phone">{t("suppliers.phone")}</Label>
            <Input
              id="supplier-phone"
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
              {t("suppliers.phoneHint")}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="supplier-company">{t("suppliers.company")}</Label>
            <Input
              id="supplier-company"
              name="company"
              autoComplete="off"
              value={company}
              onChange={(event) => {
                setCompany(event.target.value);
              }}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="supplier-address">{t("suppliers.address")}</Label>
            <Input
              id="supplier-address"
              name="address"
              autoComplete="off"
              value={address}
              onChange={(event) => {
                setAddress(event.target.value);
              }}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="supplier-balance">{t("suppliers.balance")}</Label>
            <Input
              id="supplier-balance"
              name="unpaidBalance"
              inputMode="numeric"
              autoComplete="off"
              value={unpaidBalance}
              onChange={(event) => {
                setUnpaidBalance(event.target.value);
              }}
            />
            <p className="type-caption text-muted-foreground">
              {t("suppliers.balanceHint")}
            </p>
            {isCreate ? null : (
              <p className="type-caption text-amount tabular-nums text-muted-foreground">
                {t("suppliers.openingBalanceHint", {
                  amount: formatFCFA(supplier?.openingBalance ?? "0", {
                    withCurrency: false,
                  }),
                })}
              </p>
            )}
          </div>

          {errorCode === null ? null : (
            <p
              role="alert"
              className="rounded-field border border-border-subtle bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
            >
              {t(PURCHASE_ERROR_MESSAGE_KEYS[errorCode])}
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
              {t("actions.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isCreate ? t("actions.create") : t("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
