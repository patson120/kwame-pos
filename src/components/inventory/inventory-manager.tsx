"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { DeleteProductDialog } from "@/components/inventory/delete-product-dialog";
import { ProductCard } from "@/components/inventory/product-card";
import { ProductFilters } from "@/components/inventory/product-filters";
import { ProductFormDialog } from "@/components/inventory/product-form-dialog";
import { ProductPagination } from "@/components/inventory/product-pagination";
import { Button } from "@/components/ui/button";
import { callServerAction } from "@/lib/action-result";
import type { InventoryQueryState } from "@/lib/inventory-query";
import type { ProductActionResult } from "@/lib/product-messages";
import type {
  ProductCategoryOption,
  ProductChildOption,
  ProductListItem,
} from "@/lib/product-types";
import {
  createProductAction,
  deleteProductAction,
  updateProductAction,
} from "@/server/stock/actions";

/**
 * Écran de gestion du catalogue produit — `FCT-501`, `FCT-502`.
 *
 * ## Les écritures passent par des Server Actions — `NFR-03`
 *
 * La création, la modification et la suppression sont des **Server Actions**
 * (`src/server/stock/actions.ts`). Ce composant n'accède **jamais** à la base :
 * il ne fait que déclencher ces actions et **rafraîchir** l'affichage
 * (`router.refresh()`) pour refléter l'état réel en base.
 *
 * ## Les filtres et le tri vivent dans l'URL
 *
 * Le composant ne filtre **rien** lui-même : il réécrit les paramètres d'URL,
 * et le serveur renvoie la page correspondante. La liste reste donc
 * partageable, rechargeable, et le client ne charge jamais le catalogue
 * entier.
 */

/** Propriétés de l'écran de gestion du catalogue. */
export interface InventoryManagerProps {
  /** Produits de la page courante. */
  readonly items: readonly ProductListItem[];
  /** Nombre total de produits correspondant aux filtres. */
  readonly total: number;
  /** Page courante (1-based). */
  readonly page: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
  /** État de recherche courant (issu de l'URL). */
  readonly state: InventoryQueryState;
  /** Catégories proposées par le filtre. */
  readonly categories: readonly ProductCategoryOption[];
  /** Produits proposés comme détail d'un carton. */
  readonly childCandidates: readonly ProductChildOption[];
}

/**
 * Écran de gestion du catalogue produit.
 *
 * @param props Propriétés de l'écran.
 * @returns L'écran.
 */
export function InventoryManager({
  items,
  total,
  page,
  pageCount,
  state,
  categories,
  childCandidates,
}: InventoryManagerProps) {
  const t = useTranslations("products");
  const router = useRouter();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editedProduct, setEditedProduct] = useState<ProductListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductListItem | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  /**
   * Rafraîchit l'affichage après une écriture réussie.
   *
   * @param message Message de confirmation affiché.
   */
  function refresh(message: string): void {
    setFeedback(message);
    router.refresh();
  }

  /**
   * Soumet la création d'un produit.
   *
   * Le refus du middleware (avant exécution de l'action) est converti en
   * résultat applicatif : l'interface affiche alors un message **traduit**,
   * et non une page brute (`FCT-105`, `SEC-05`).
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleCreate(
    formData: FormData,
  ): Promise<ProductActionResult> {
    const result = await callServerAction(
      () => createProductAction(formData),
      { ok: false, code: "access-denied" },
    );

    if (result.ok) {
      refresh(t("feedback.created"));
    }

    return result;
  }

  /**
   * Soumet la modification d'un produit.
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleUpdate(
    formData: FormData,
  ): Promise<ProductActionResult> {
    const result = await callServerAction(
      () => updateProductAction(formData),
      { ok: false, code: "access-denied" },
    );

    if (result.ok) {
      refresh(t("feedback.updated"));
    }

    return result;
  }

  /**
   * Soumet la suppression d'un produit.
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleDelete(
    formData: FormData,
  ): Promise<ProductActionResult> {
    const result = await callServerAction(
      () => deleteProductAction(formData),
      { ok: false, code: "access-denied" },
    );

    if (result.ok) {
      refresh(t("feedback.deleted"));
    }

    return result;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">
          {t("count", { count: total })}
        </span>

        <Button
          onClick={() => {
            setIsCreateOpen(true);
          }}
        >
          <Plus aria-hidden="true" />
          {t("create")}
        </Button>
      </div>

      <ProductFilters state={state} categories={categories} />

      {feedback !== null ? (
        <p
          role="status"
          className="rounded-2xl bg-primary/10 px-4 py-3 text-sm font-medium text-primary"
        >
          {feedback}
        </p>
      ) : null}

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("emptyList")}</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {items.map((product) => (
            <li key={product.id}>
              <ProductCard
                product={product}
                onEdit={(target) => {
                  setEditedProduct(target);
                }}
                onDelete={(target) => {
                  setDeleteTarget(target);
                }}
              />
            </li>
          ))}
        </ul>
      )}

      <ProductPagination page={page} pageCount={pageCount} state={state} />

      <ProductFormDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        mode="create"
        product={null}
        categories={categories}
        childCandidates={childCandidates}
        onSubmit={handleCreate}
      />

      <ProductFormDialog
        open={editedProduct !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditedProduct(null);
          }
        }}
        mode="edit"
        product={editedProduct}
        categories={categories}
        childCandidates={childCandidates}
        onSubmit={handleUpdate}
      />

      <DeleteProductDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        product={deleteTarget}
        onSubmit={handleDelete}
      />
    </div>
  );
}
