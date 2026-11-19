"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { History, Package, Pencil, Trash2 } from "lucide-react";

import { ExpiryBadge } from "@/components/inventory/expiry-badge";
import { StockLevelBadge } from "@/components/inventory/stock-level-badge";
import { Amount } from "@/components/ui/amount";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatFCFA } from "@/lib/format";
import type { ProductListItem } from "@/lib/product-types";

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
 */

/** Propriétés d'une fiche produit. */
export interface ProductCardProps {
  /** Produit affiché. */
  readonly product: ProductListItem;
  /** Demande l'ouverture du formulaire de modification. */
  readonly onEdit: (product: ProductListItem) => void;
  /** Demande l'ouverture de la confirmation de suppression. */
  readonly onDelete: (product: ProductListItem) => void;
}

/**
 * Fiche produit.
 *
 * @param props Propriétés de la fiche.
 * @returns La fiche.
 */
export function ProductCard({ product, onEdit, onDelete }: ProductCardProps) {
  const t = useTranslations("products");

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          {product.image3dUrl !== null ? (
            <Image
              src={product.image3dUrl}
              alt=""
              width={56}
              height={56}
              className="size-14 shrink-0 rounded-2xl border border-border object-cover"
            />
          ) : null}

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="truncate font-semibold text-foreground">
              {product.name}
            </span>
            <span className="truncate text-sm text-muted-foreground">
              {product.categoryLabel}
              {product.barcode === null ? null : ` · ${product.barcode}`}
            </span>
          </div>

          <div className="flex flex-col items-end gap-1">
            <StockLevelBadge level={product.stockLevel} />
            {product.expiry === null ? null : (
              <ExpiryBadge badge={product.expiry} />
            )}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
          <div className="flex flex-col">
            <dt className="text-xs text-muted-foreground">
              {t("columns.stock")}
            </dt>
            <dd className="font-medium text-foreground">
              {t("stock.quantity", {
                quantity: product.currentStock,
                unit: product.unit,
              })}
            </dd>
            <dd className="text-xs text-muted-foreground">
              {t("stock.threshold", { threshold: product.alertThreshold })}
            </dd>
          </div>

          <div className="flex flex-col">
            <dt className="text-xs text-muted-foreground">
              {t("columns.costPrice")}
            </dt>
            <dd className="font-medium text-foreground">
              <Amount value={product.costPrice} />
            </dd>
          </div>

          <div className="flex flex-col">
            <dt className="text-xs text-muted-foreground">
              {t("columns.sellPrice")}
            </dt>
            <dd className="font-medium text-foreground">
              <Amount value={product.sellPrice} />
            </dd>
          </div>

          <div className="flex flex-col">
            <dt className="text-xs text-muted-foreground">
              {t("columns.margin")}
            </dt>
            <dd className="font-medium text-foreground">
              <Amount value={product.marginAmount} />
            </dd>
            <dd className="text-xs text-muted-foreground">
              {product.marginRate === null
                ? t("margin.unavailable")
                : t("margin.rate", { rate: product.marginRate })}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
          {product.wholesalePrice === null ? null : (
            <span className="rounded-full border border-border px-2 py-1">
              {t("wholesale.indicator", {
                price: formatFCFA(product.wholesalePrice),
                quantity: product.wholesaleMinQty ?? 0,
              })}
            </span>
          )}

          {product.isParentPack && product.packSize !== null ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1">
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
            variant="destructive"
            size="sm"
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
