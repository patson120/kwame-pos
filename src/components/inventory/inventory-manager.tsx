"use client";

import { Package, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { DeleteProductDialog } from "@/components/inventory/delete-product-dialog";
import { BatchReceiptDialog } from "@/components/inventory/batch-receipt-dialog";
import { CategoryCsvActions } from "@/components/inventory/category-csv-actions";
import { ProductCatalogueCsvActions } from "@/components/inventory/product-catalogue-csv-actions";
import { InventoryEmptyState } from "@/components/inventory/inventory-empty-state";
import { InventorySection } from "@/components/inventory/inventory-section";
import { ProductCard } from "@/components/inventory/product-card";
import { ProductFilters } from "@/components/inventory/product-filters";
import { ProductFormDialog } from "@/components/inventory/product-form-dialog";
import { ProductPagination } from "@/components/inventory/product-pagination";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { callServerAction } from "@/lib/action-result";
import type { BatchProductOption } from "@/lib/batch-types";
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
 *
 * ## La structure de la section (`CDC v2.32` § 4.3)
 *
 * Le catalogue est **une** grappe : filtres, grille des fiches et pagination
 * vivent dans la même carte, et l'**action primaire** de l'écran — « Nouveau
 * produit » — est portée par l'en-tête de la section, à droite du titre.
 * Aucune action secondaire n'est mise en avant : la fiche produit porte ses
 * propres gestes (entrer du stock, historique, modification, suppression) en
 * `outline` et en `destructive`.
 *
 * ## La fiche porte le geste de **saisie du stock** — `FCT-505`
 *
 * Le produit n'a **pas** de champ « stock » (`FCT-502`) : le stock entre par
 * un **mouvement**. La fiche porte donc un geste « Entrer du stock », qui
 * ouvre la **réception de lot** avec le produit **pré-sélectionné**. La boîte
 * de dialogue est **montée une seule fois** ici : elle porte l'état du
 * produit visé, et le formulaire lui-même n'existe qu'en un seul endroit
 * (`batch-receipt-panel.tsx`).
 *
 * ## La confirmation est un **toast** (`CDC v2.32` § 4.3)
 *
 * La création, la modification et la suppression sont confirmées par le
 * **toast** unique du design system (`role="status"`,
 * `aria-live="polite"`) : le message — déjà traduit — est annoncé sans
 * scroller la grille ni déplacer le regard de l'opérateur.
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
  /**
   * Produits proposés à la **réception de lot** (`FCT-505`).
   *
   * Ils servent à **pré-sélectionner** le produit dans le formulaire de
   * réception ouvert depuis la fiche produit : l'administrateur n'a plus à
   * choisir le produit qu'il vient d'ouvrir.
   */
  readonly batchProducts: readonly BatchProductOption[];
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
  batchProducts,
}: InventoryManagerProps) {
  const t = useTranslations("products");
  const tc = useTranslations("common");
  const router = useRouter();
  const toast = useToast();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editedProduct, setEditedProduct] = useState<ProductListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductListItem | null>(null);

  /*
   * Le produit visé par la réception de lot : la boîte de dialogue de
   * réception est **montée une seule fois** (elle porte l'état de la fiche
   * courante), et le produit y est **pré-sélectionné** (`FCT-505`).
   */
  const [receiveTarget, setReceiveTarget] = useState<ProductListItem | null>(
    null,
  );

  /*
   * L'état de navigation est **remonté** par la barre de filtres : pendant
   * une navigation, la grille des fiches est remplacée par un **squelette**
   * (`CDC v2.32` § 4.3, pattern « squelette »).
   */
  const [pending, setPending] = useState(false);

  /**
   * Rafraîchit l'affichage après une écriture réussie.
   *
   * @param message Message de confirmation — **déjà traduit**.
   */
  function refresh(message: string): void {
    toast.success(message);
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
    <>
      <InventorySection
        title={t("listTitle")}
        description={t("count", { count: total })}
        icon={<Package aria-hidden="true" className="size-5 text-primary" />}
        action={
          <Button
            onClick={() => {
              setIsCreateOpen(true);
            }}
          >
            <Plus aria-hidden="true" />
            {t("create")}
          </Button>
        }
        footer={
          pageCount > 1 ? (
            <ProductPagination page={page} pageCount={pageCount} state={state} />
          ) : undefined
        }
      >
        <div className="flex flex-col gap-4">
          {/*
            Les gestes **CSV** du catalogue (`FCT-508`, `FCT-509`) sont
            **secondaires** : ils sont portés par une rangée d'actions
            placées au-dessus des filtres. L'action **primaire** de l'écran
            reste « Nouveau produit », dans l'en-tête de la section.
          */}
          <ProductCatalogueCsvActions />

          {/*
           * Le référentiel du catalogue — les **catégories** — se transporte
           * avec lui : export et import CSV (`FCT-511`).
           */}
          <CategoryCsvActions />

          <ProductFilters
            state={state}
            categories={categories}
            onPendingChange={setPending}
          />

          {pending ? (
            <ProductGridSkeleton label={tc("loading")} />
          ) : items.length === 0 ? (
            <InventoryEmptyState variant="products" title={t("emptyList")} />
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
                    onReceive={(target) => {
                      setReceiveTarget(target);
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </InventorySection>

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

      {/*
        La réception de lot est **montée une seule fois** : la fiche produit
        déclenche l'ouverture, la boîte de dialogue est **pré-sélectionnée**
        sur le produit choisi (`FCT-505`).
      */}
      <BatchReceiptDialog
        open={receiveTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setReceiveTarget(null);
          }
        }}
        products={batchProducts}
        productId={receiveTarget?.id ?? null}
      />
    </>
  );
}

/** Propriétés du {@link ProductGridSkeleton}. */
interface ProductGridSkeletonProps {
  /** Libellé annoncé pendant le chargement. */
  readonly label: string;
}

/**
 * Squelette de chargement de la grille produit — `CDC v2.32` § 4.3, pattern
 * « squelette » : il occupe **la forme de la future donnée** (des fiches),
 * jamais un simple texte.
 *
 * @param props Propriétés du squelette.
 * @returns Le squelette.
 */
function ProductGridSkeleton({ label }: ProductGridSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="grid gap-4 lg:grid-cols-2"
    >
      {[0, 1, 2, 3].map((card) => (
        <div
          key={card}
          aria-hidden="true"
          className="flex flex-col gap-3 rounded-card border border-border-subtle bg-surface-1 p-4"
        >
          <div className="flex items-start gap-3">
            <Skeleton className="size-14 shrink-0 rounded-control" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-2/3 rounded-field" />
              <Skeleton className="h-4 w-1/2 rounded-field" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Skeleton className="h-10 rounded-field" />
            <Skeleton className="h-10 rounded-field" />
            <Skeleton className="h-10 rounded-field" />
            <Skeleton className="h-10 rounded-field" />
          </div>
        </div>
      ))}
    </div>
  );
}
