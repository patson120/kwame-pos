"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, Truck } from "lucide-react";
import { useState } from "react";

import { InventoryEmptyState } from "@/components/inventory/inventory-empty-state";
import { InventorySection } from "@/components/inventory/inventory-section";
import {
  SupplierFormDialog,
  type SupplierFormMode,
} from "@/components/inventory/supplier-form-dialog";
import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { callServerAction } from "@/lib/action-result";
import { formatFCFA } from "@/lib/format";
import {
  PURCHASE_ERROR_MESSAGE_KEYS,
  type PurchaseErrorCode,
} from "@/lib/purchase-messages";
import type { SupplierListItem } from "@/lib/purchase-types";
import {
  createSupplierAction,
  deleteSupplierAction,
  updateSupplierAction,
} from "@/server/purchase/actions";

/**
 * Gestion des **fournisseurs** — `FCT-601`.
 *
 * ## Ce que fait l'utilisateur
 *
 * Il **crée**, **modifie** et **supprime** un fournisseur : nom, téléphone,
 * société, adresse et **solde impayé**. Le solde affiché est l'**agrégat** de
 * la dette du fournisseur (`Supplier.unpaidBalance`), vérifiable contre le
 * grand livre des dettes (`FCT-603`, `RG-030`) : la fiche affiche aussi le
 * montant de la **dette d'ouverture**, qui absorbe les variations du solde
 * impayé total.
 *
 * ## Les écritures passent par des Server Actions — `NFR-03`
 *
 * Le panneau n'accède **jamais** à la base : il déclenche les Server Actions
 * du module achats (permission **`purchases`** revérifiée côté serveur) puis
 * rafraîchit l'affichage pour refléter l'état réel en base.
 *
 * ## La suppression est **refusée** quand l'historique l'interdit
 *
 * Un fournisseur qui porte des **bons de commande**, des **produits** ou une
 * **dette non soldée** n'est pas supprimé : la traçabilité des achats et des
 * dettes doit rester intacte (`FCT-602`, `FCT-603`). La suppression est
 * confirmée par un **dialogue** — jamais par une confirmation native.
 *
 * ## La structure de la section (`CDC v2.32` § 4.3)
 *
 * La liste des fournisseurs est **une** grappe : le **solde impayé** est
 * aligné à **droite** en chiffres **tabulaires** (`UI-04`), les gestes de la
 * ligne sont **discrets** (`outline` et `ghost`), et l'**action primaire** de
 * l'écran — « Nouveau fournisseur » — est portée par l'en-tête de la
 * section.
 *
 * ## Accessibilité — `NFR-07`
 *
 * Les cibles tactiles font au moins 48 px, les libellés sont **associés** aux
 * champs et les messages d'erreur sont **traduits** (`I18N-03`).
 */

/** Propriétés du panneau fournisseurs. */
export interface SupplierManagerProps {
  /** Fournisseurs affichés. */
  readonly suppliers: readonly SupplierListItem[];
}

/**
 * Panneau de gestion des fournisseurs.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function SupplierManager({ suppliers }: SupplierManagerProps) {
  const t = useTranslations("suppliers");
  const router = useRouter();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [mode, setMode] = useState<SupplierFormMode>("create");
  const [edited, setEdited] = useState<SupplierListItem | null>(null);
  const [toDelete, setToDelete] = useState<SupplierListItem | null>(null);
  const [errorCode, setErrorCode] = useState<PurchaseErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Ouvre le formulaire de création.
   */
  function openCreate(): void {
    setMode("create");
    setEdited(null);
    setErrorCode(null);
    setIsFormOpen(true);
  }

  /**
   * Ouvre le formulaire de modification.
   *
   * @param supplier Fournisseur à modifier.
   */
  function openEdit(supplier: SupplierListItem): void {
    setMode("edit");
    setEdited(supplier);
    setErrorCode(null);
    setIsFormOpen(true);
  }

  /**
   * Soumet le formulaire fournisseur (création ou modification).
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleSubmit(formData: FormData) {
    const action = mode === "create" ? createSupplierAction : updateSupplierAction;

    const result = await callServerAction(
      () => action(formData),
      { ok: false, code: "access-denied", targetId: null },
    );

    if (result.ok) {
      router.refresh();
    }

    return result;
  }

  /**
   * Supprime le fournisseur sélectionné.
   */
  async function handleDelete(): Promise<void> {
    if (toDelete === null) {
      return;
    }

    const formData = new FormData();
    formData.set("targetId", toDelete.id);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await callServerAction(
        () => deleteSupplierAction(formData),
        { ok: false, code: "access-denied", targetId: null },
      );

      if (!result.ok) {
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setToDelete(null);
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <InventorySection
        title={t("suppliers.title")}
        description={t("suppliers.subtitle")}
        icon={<Truck aria-hidden="true" className="size-5 text-primary" />}
        action={
          <Button
            onClick={openCreate}
          >
            {t("suppliers.create")}
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          {errorCode === null ? null : (
            <p
              role="alert"
              className="rounded-field border border-border-subtle bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
            >
              {t(PURCHASE_ERROR_MESSAGE_KEYS[errorCode])}
            </p>
          )}

          {suppliers.length === 0 ? (
            <InventoryEmptyState variant="suppliers" title={t("suppliers.empty")} />
          ) : (
            <ul className="flex flex-col gap-3">
              {suppliers.map((supplier) => (
                <li
                  key={supplier.id}
                  className="flex flex-col gap-3 rounded-card border border-border-subtle bg-surface-2 p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="type-heading truncate text-foreground">
                      {supplier.name}
                    </span>
                    <span className="type-body truncate text-muted-foreground">
                      {supplier.phone}
                      {supplier.company === null
                        ? ""
                        : ` · ${supplier.company}`}
                    </span>
                    {supplier.address === null ? null : (
                      <span className="type-caption truncate text-muted-foreground">
                        {supplier.address}
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                    <span className="type-label text-muted-foreground">
                      {t("suppliers.balance")}
                    </span>
                    <Amount value={supplier.balance} size="title" />
                    <span className="type-caption text-amount tabular-nums text-muted-foreground">
                      {t("suppliers.openingBalance", {
                        amount: formatFCFA(supplier.openingBalance, {
                          withCurrency: false,
                        }),
                      })}
                    </span>
                    {supplier.unpaidOrderCount > 0 ? (
                      <Badge variant="warning">
                        {t("suppliers.unpaidOrders", {
                          count: supplier.unpaidOrderCount,
                        })}
                      </Badge>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => {
                      openEdit(supplier);
                    }}>
                      <Pencil aria-hidden="true" />
                      {t("actions.edit")}
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive-text"
                      onClick={() => {
                        setErrorCode(null);
                        setToDelete(supplier);
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                      {t("actions.delete")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </InventorySection>

      <SupplierFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        mode={mode}
        supplier={edited}
        onSubmit={handleSubmit}
      />

      <Dialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setToDelete(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("suppliers.deleteTitle")}</DialogTitle>
            <DialogDescription>
              {t("suppliers.deleteDescription", {
                name: toDelete?.name ?? "",
              })}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setToDelete(null);
              }}
              disabled={isSubmitting}
            >
              {t("actions.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                void handleDelete();
              }}
              disabled={isSubmitting}
            >
              {t("actions.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
