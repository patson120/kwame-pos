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
import { formatFCFA } from "@/lib/format";
import {
  PRODUCT_ERROR_MESSAGE_KEYS,
  type ProductActionResult,
  type ProductErrorCode,
} from "@/lib/product-messages";
import { PRODUCT_UNITS, PRODUCT_VISUALS } from "@/lib/product-options";
import type {
  ProductCategoryOption,
  ProductChildOption,
  ProductListItem,
} from "@/lib/product-types";

/**
 * Formulaire de création / de modification d'un produit — `FCT-502`.
 *
 * ## Ce que le formulaire ne fait **pas**
 *
 * Il ne valide **rien** de définitif : nom, code-barres, catégorie, unité,
 * prix, seuils, visuel et relation pack → détail sont validés **côté serveur**
 * (`src/server/stock/product-validation.ts` puis `src/server/stock/products.ts`).
 * Le formulaire se contente de **refléter** le code d'erreur renvoyé par la
 * Server Action, traduit dans la langue active (`I18N-03`).
 *
 * ## Les montants — `RG-029`
 *
 * Les prix sont saisis **en FCFA entiers**. À l'ouverture du formulaire sur
 * un produit existant, ils sont affichés avec `formatFCFA()` (séparateur de
 * milliers insécable) : le serveur, lui, relit la saisie et la convertit en
 * `Decimal` **depuis la chaîne** — jamais par un aller-retour par `Float`
 * (`RG-014`).
 *
 * ## L'image 3D — `UI-01`
 *
 * Seuls les visuels **WebP** livrés avec l'application sont proposés
 * (`PRODUCT_VISUALS`) : la liste blanche est la même côté serveur et côté
 * interface, aucune URL extérieure ne peut être enregistrée.
 */

/** Mode du formulaire. */
export type ProductFormMode = "create" | "edit";

/** Valeur sentinelle des sélecteurs « aucun choix ». */
const UNSET = "__unset__";

/** Propriétés du formulaire produit. */
export interface ProductFormDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Mode d'édition. */
  readonly mode: ProductFormMode;
  /** Produit édité (`null` en mode création). */
  readonly product: ProductListItem | null;
  /** Catégories proposées. */
  readonly categories: readonly ProductCategoryOption[];
  /** Produits proposés comme détail d'un carton. */
  readonly childCandidates: readonly ProductChildOption[];
  /** Soumet le formulaire et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<ProductActionResult>;
}

/**
 * Formulaire produit.
 *
 * @param props Propriétés du formulaire.
 * @returns La boîte de dialogue.
 */
export function ProductFormDialog({
  open,
  onOpenChange,
  mode,
  product,
  categories,
  childCandidates,
  onSubmit,
}: ProductFormDialogProps) {
  const t = useTranslations("products");

  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [unit, setUnit] = useState<string>(PRODUCT_UNITS[0]?.value ?? "pièce");
  const [costPrice, setCostPrice] = useState("");
  const [sellPrice, setSellPrice] = useState("");
  const [wholesalePrice, setWholesalePrice] = useState("");
  const [wholesaleMinQty, setWholesaleMinQty] = useState("");
  const [alertThreshold, setAlertThreshold] = useState("");
  const [image3dUrl, setImage3dUrl] = useState("");
  const [isParentPack, setIsParentPack] = useState(false);
  const [childProductId, setChildProductId] = useState("");
  const [packSize, setPackSize] = useState("");
  const [errorCode, setErrorCode] = useState<ProductErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isCreate = mode === "create";

  // Le formulaire est (re)rempli à chaque ouverture : aucune saisie d'un
  // produit ne subsiste dans un autre.
  useEffect(() => {
    if (!open) {
      return;
    }

    setName(product?.name ?? "");
    setBarcode(product?.barcode ?? "");
    setCategoryId(product?.categoryId ?? "");
    setUnit(product?.unit ?? PRODUCT_UNITS[0]?.value ?? "pièce");
    setCostPrice(
      product === null ? "" : formatFCFA(product.costPrice, { withCurrency: false }),
    );
    setSellPrice(
      product === null ? "" : formatFCFA(product.sellPrice, { withCurrency: false }),
    );
    setWholesalePrice(
      product === null || product.wholesalePrice === null
        ? ""
        : formatFCFA(product.wholesalePrice, { withCurrency: false }),
    );
    setWholesaleMinQty(
      product === null || product.wholesaleMinQty === null
        ? ""
        : String(product.wholesaleMinQty),
    );
    setAlertThreshold(
      product === null ? "" : String(product.alertThreshold),
    );
    setImage3dUrl(product?.image3dUrl ?? "");
    setIsParentPack(product?.isParentPack ?? false);
    setChildProductId(product?.childProductId ?? "");
    setPackSize(
      product === null || product.packSize === null
        ? ""
        : String(product.packSize),
    );
    setErrorCode(null);
  }, [open, product]);

  // Un produit ne peut pas être son propre détail, et un détail déjà attaché à
  // un autre carton ne peut pas être réutilisé : la liste des candidats est
  // donc restreinte au produit édité lui-même.
  const availableChildren = childCandidates.filter((candidate) => {
    if (candidate.id === product?.id) {
      return false;
    }

    return !candidate.isUsedAsChild || candidate.id === product?.childProductId;
  });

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
    formData.set("categoryId", categoryId);
    formData.set("unit", unit);
    formData.set("costPrice", costPrice);
    formData.set("sellPrice", sellPrice);
    formData.set("wholesalePrice", wholesalePrice);
    formData.set("wholesaleMinQty", wholesaleMinQty);
    formData.set("alertThreshold", alertThreshold);
    formData.set("image3dUrl", image3dUrl);
    formData.set("isParentPack", isParentPack ? "true" : "false");
    formData.set("childProductId", isParentPack ? childProductId : "");
    formData.set("packSize", isParentPack ? packSize : "");

    if (!isCreate && product !== null) {
      formData.set("targetId", product.id);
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
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <fieldset className="flex flex-col gap-4 rounded-card border border-border-subtle bg-surface-2 p-4">
            <legend className="type-label text-muted-foreground">
              {t("form.sectionIdentity")}
            </legend>

            <div className="flex flex-col gap-2">
              <Label htmlFor="product-name">{t("form.name")}</Label>
              <Input
                id="product-name"
                name="name"
                autoComplete="off"
                required
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("form.nameHint")}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="product-barcode">{t("form.barcode")}</Label>
              <Input
                id="product-barcode"
                name="barcode"
                autoComplete="off"
                value={barcode}
                onChange={(event) => {
                  setBarcode(event.target.value);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("form.barcodeHint")}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="product-category">{t("form.category")}</Label>
                <Select
                  value={categoryId.length > 0 ? categoryId : UNSET}
                  onValueChange={(value) => {
                    setCategoryId(value === UNSET ? "" : value);
                  }}
                >
                  <SelectTrigger id="product-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UNSET}>{t("filters.allCategories")}</SelectItem>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="product-unit">{t("form.unit")}</Label>
                <Select
                  value={unit}
                  onValueChange={(value) => {
                    setUnit(value);
                  }}
                >
                  <SelectTrigger id="product-unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRODUCT_UNITS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {t(option.labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="product-visual">{t("form.image")}</Label>
              <Select
                value={image3dUrl.length > 0 ? image3dUrl : UNSET}
                onValueChange={(value) => {
                  setImage3dUrl(value === UNSET ? "" : value);
                }}
              >
                <SelectTrigger id="product-visual">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNSET}>{t("form.imageNone")}</SelectItem>
                  {PRODUCT_VISUALS.map((visual) => (
                    <SelectItem key={visual.value} value={visual.value}>
                      {t(visual.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-4 rounded-card border border-border-subtle bg-surface-2 p-4">
            <legend className="type-label text-muted-foreground">
              {t("form.sectionPricing")}
            </legend>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="product-cost-price">{t("form.costPrice")}</Label>
                <Input
                  id="product-cost-price"
                  name="costPrice"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  value={costPrice}
                  onChange={(event) => {
                    setCostPrice(event.target.value);
                  }}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="product-sell-price">{t("form.sellPrice")}</Label>
                <Input
                  id="product-sell-price"
                  name="sellPrice"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  value={sellPrice}
                  onChange={(event) => {
                    setSellPrice(event.target.value);
                  }}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="product-wholesale-price">
                  {t("form.wholesalePrice")}
                </Label>
                <Input
                  id="product-wholesale-price"
                  name="wholesalePrice"
                  inputMode="numeric"
                  autoComplete="off"
                  value={wholesalePrice}
                  onChange={(event) => {
                    setWholesalePrice(event.target.value);
                  }}
                />
                <p className="type-caption text-muted-foreground">
                  {t("form.wholesalePriceHint")}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="product-wholesale-min-qty">
                  {t("form.wholesaleMinQty")}
                </Label>
                <Input
                  id="product-wholesale-min-qty"
                  name="wholesaleMinQty"
                  inputMode="numeric"
                  autoComplete="off"
                  value={wholesaleMinQty}
                  onChange={(event) => {
                    setWholesaleMinQty(event.target.value);
                  }}
                />
                <p className="type-caption text-muted-foreground">
                  {t("form.wholesaleMinQtyHint")}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="product-alert-threshold">
                {t("form.alertThreshold")}
              </Label>
              <Input
                id="product-alert-threshold"
                name="alertThreshold"
                inputMode="decimal"
                autoComplete="off"
                required
                value={alertThreshold}
                onChange={(event) => {
                  setAlertThreshold(event.target.value);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("form.alertThresholdHint")}
              </p>
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-4 rounded-card border border-border-subtle bg-surface-2 p-4">
            <legend className="type-label text-muted-foreground">
              {t("form.sectionPack")}
            </legend>

            <label className="flex min-h-touch cursor-pointer items-center gap-3 rounded-card border border-border-subtle bg-surface-2 px-4 py-3">
              <input
                type="checkbox"
                name="isParentPack"
                className="size-5 accent-primary"
                checked={isParentPack}
                onChange={(event) => {
                  setIsParentPack(event.target.checked);
                }}
              />
              <span className="flex flex-col gap-1">
                <span className="type-body font-medium text-foreground">
                  {t("form.isParentPack")}
                </span>
                <span className="type-caption text-muted-foreground">
                  {t("form.isParentPackHint")}
                </span>
              </span>
            </label>

            {isParentPack ? (
              <>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-child">{t("form.childProduct")}</Label>
                  <Select
                    value={childProductId.length > 0 ? childProductId : UNSET}
                    onValueChange={(value) => {
                      setChildProductId(value === UNSET ? "" : value);
                    }}
                  >
                    <SelectTrigger id="product-child">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNSET}>
                        {t("form.childProduct")}
                      </SelectItem>
                      {availableChildren.map((candidate) => (
                        <SelectItem key={candidate.id} value={candidate.id}>
                          {candidate.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="type-caption text-muted-foreground">
                    {t("form.childProductHint")}
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-pack-size">{t("form.packSize")}</Label>
                  <Input
                    id="product-pack-size"
                    name="packSize"
                    inputMode="decimal"
                    autoComplete="off"
                    value={packSize}
                    onChange={(event) => {
                      setPackSize(event.target.value);
                    }}
                  />
                  <p className="type-caption text-muted-foreground">
                    {t("form.packSizeHint")}
                  </p>
                </div>
              </>
            ) : null}
          </fieldset>

          {errorCode !== null ? (
            <p
              role="alert"
              className="rounded-field border border-border-subtle bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
            >
              {t(PRODUCT_ERROR_MESSAGE_KEYS[errorCode])}
            </p>
          ) : null}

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
