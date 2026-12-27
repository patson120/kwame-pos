"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { History, Package, PackagePlus, Pencil, Trash2 } from "lucide-react";

import { ExpiryBadge } from "@/components/inventory/expiry-badge";
import { StockLevelBadge } from "@/components/inventory/stock-level-badge";
import { Amount } from "@/components/ui/amount";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatFCFA } from "@/lib/format";
import type { ProductListItem } from "@/lib/product-types";
import { cn } from "@/lib/utils";

/**
 * Fiche d'un produit dans le catalogue — `FCT-501`.
 *
 * La fiche présente :
 *
 * - le **nom tel que stocké** (`I18N-04`) et le **libellé de catégorie** dans
 *   la langue active ;
 * - le **badge d'état de stock** (`RG-003`) ;
 * - le **badge de péremption** « J-XX » du lot le plus proche (`RG-007`) ;
 * - les **prix** en FCFA (`RG-029`), la **marge unitaire** et son **taux** ;
 * - des indicateurs **neutres** : prix de gros (le badge « prix de gros
 *   appliqué » relève de la caisse, `P3.3`) et configuration du pack.
 *
 * ## Le stock est **coloré par seuil** — `RG-003`
 *
 * La quantité affichée prend la couleur de son état (vert / ambre / rouge) :
 * le gérant repère une rupture **sans lire** le badge. La couleur ne porte
 * jamais l'information **seule** : le badge textuel reste présent, et il est
 * le seul élément réellement annoncé (`NFR-07`).
 *
 * ## Les gestes sont **discrets**
 *
 * La fiche porte quatre gestes — **entrer du stock**, historique,
 * modification, suppression. Aucun n'est **primaire** : l'action primaire de
 * l'écran (« Nouveau produit ») est portée par l'en-tête de la section
 * « Catalogue ». La suppression est destructive : elle est demandée par un
 * **dialogue de confirmation**, et sa couleur destructrice est le seul indice
 * (le libellé reste explicite).
 *
 * ## « Entrer du stock » — le geste qui manquait
 *
 * Le produit n'a **pas** de champ « stock » (`FCT-502` : ni le formulaire ni
 * le modèle ne portent de quantité en stock) : le stock entre par un
 * **mouvement**. Le geste « Entrer du stock » ouvre donc la **réception de
 * lot** (`FCT-505`) avec le produit **déjà sélectionné** : l'administrateur
 * n'a plus à choisir le produit, il n'a plus qu'à saisir la quantité, le
 * numéro de lot et la date de péremption.
 *
 * Le geste est **secondaire** (`outline`), comme les trois autres, et il est
 * **annoncé** (`aria-label` nommant le produit) : plusieurs fiches sont
 * affichées sur la même page, l'action doit donc dire de quel produit elle
 * parle (`NFR-07`, `I18N-03`).
 */

/** Couleur du stock selon son état — `RG-003`. */
const STOCK_TONE_CLASS: Readonly<
  Record<ProductListItem["stockLevel"], string>
> = {
  "in-stock": "text-success",
  "low-stock": "text-warning",
  "out-of-stock": "text-destructive-text",
};

/** Propriétés d'une fiche produit. */
export interface ProductCardProps {
  /** Produit affiché. */
  readonly product: ProductListItem;
  /** Demande l'ouverture du formulaire de modification. */
  readonly onEdit: (product: ProductListItem) => void;
  /** Demande l'ouverture de la confirmation de suppression. */
  readonly onDelete: (product: ProductListItem) => void;
  /**
   * Demande l'ouverture de la **réception de lot** sur ce produit.
   *
   * Le stock entre par un mouvement (`FCT-505`) : ce geste n'ouvre pas un
   * formulaire de stock, il ouvre la réception **pré-sélectionnée** sur le
   * produit affiché.
   */
  readonly onReceive: (product: ProductListItem) => void;
}

/**
 * Fiche produit.
 *
 * @param props Propriétés de la fiche.
 * @returns La fiche.
 */
export function ProductCard({
  product,
  onEdit,
  onDelete,
  onReceive,
}: ProductCardProps) {
  const t = useTranslations("products");

  return (
    <Card className="bg-surface-2">
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          {product.image3dUrl !== null ? (
            <Image
              src={product.image3dUrl}
              alt=""
              width={56}
              height={56}
              className="size-14 shrink-0 rounded-control border border-border-subtle object-cover"
            />
          ) : null}

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="type-heading truncate text-foreground">
              {product.name}
            </span>
            <span className="type-caption truncate text-muted-foreground">
              {product.categoryLabel}
              {product.barcode === null ? null : ` · ${product.barcode}`}
            </span>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <StockLevelBadge level={product.stockLevel} />
            {product.expiry === null ? null : (
              <ExpiryBadge badge={product.expiry} />
            )}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <div className="flex min-w-0 flex-col">
            <dt className="type-label text-muted-foreground">
              {t("columns.stock")}
            </dt>
            <dd
              className={cn(
                "type-body font-medium",
                STOCK_TONE_CLASS[product.stockLevel],
              )}
            >
              {t("stock.quantity", {
                quantity: product.currentStock,
                unit: product.unit,
              })}
            </dd>
            <dd className="type-caption text-muted-foreground">
              {t("stock.threshold", { threshold: product.alertThreshold })}
            </dd>
          </div>

          <div className="flex min-w-0 flex-col">
            <dt className="type-label text-muted-foreground">
              {t("columns.costPrice")}
            </dt>
            <dd className="type-body font-medium text-foreground">
              <Amount value={product.costPrice} />
            </dd>
          </div>

          <div className="flex min-w-0 flex-col">
            <dt className="type-label text-muted-foreground">
              {t("columns.sellPrice")}
            </dt>
            <dd className="type-body font-medium text-foreground">
              <Amount value={product.sellPrice} />
            </dd>
          </div>

          <div className="flex min-w-0 flex-col">
            <dt className="type-label text-muted-foreground">
              {t("columns.margin")}
            </dt>
            <dd className="type-body font-medium text-foreground">
              <Amount value={product.marginAmount} />
            </dd>
            <dd className="type-caption text-muted-foreground">
              {product.marginRate === null
                ? t("margin.unavailable")
                : t("margin.rate", { rate: product.marginRate })}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-2">
          {product.wholesalePrice === null ? null : (
            <span className="rounded-pill border border-border-subtle bg-surface-2 px-3 py-1 type-caption text-amount tabular-nums text-secondary-foreground">
              {t("wholesale.indicator", {
                price: formatFCFA(product.wholesalePrice),
                quantity: product.wholesaleMinQty ?? 0,
              })}
            </span>
          )}

          {product.isParentPack && product.packSize !== null ? (
            <span className="inline-flex items-center gap-1 rounded-pill border border-border-subtle bg-surface-2 px-3 py-1 type-caption text-secondary-foreground">
              <Package aria-hidden="true" className="size-4" />
              {t("pack.indicator", {
                size: product.packSize,
                child:
                  product.childProductName ??
                  t("pack.withoutChild"),
              })}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-label={t("actions.receiveLabel", { name: product.name })}
            onClick={() => {
              onReceive(product);
            }}
          >
            <PackagePlus aria-hidden="true" />
            {t("actions.receive")}
          </Button>

          <Button variant="outline" size="sm" asChild>
            <Link
              href={`/inventory/movements?product=${encodeURIComponent(product.id)}`}
            >
              <History aria-hidden="true" />
              {t("actions.history")}
            </Link>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onEdit(product);
            }}
          >
            <Pencil aria-hidden="true" />
            {t("actions.edit")}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="text-destructive-text"
            onClick={() => {
              onDelete(product);
            }}
          >
            <Trash2 aria-hidden="true" />
            {t("actions.delete")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
