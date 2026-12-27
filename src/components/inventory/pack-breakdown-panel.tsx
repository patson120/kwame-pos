"use client";

import { PackageOpen } from "lucide-react";
import { useTranslations } from "next-intl";

import { InventoryEmptyState } from "@/components/inventory/inventory-empty-state";
import { Button } from "@/components/ui/button";
import type { PackCandidate } from "@/lib/pack-types";

/**
 * Panneau « Cartons et décomposition » — `FCT-503`, `RG-002`.
 *
 * ## Ce que propose le panneau
 *
 * La liste de tous les **cartons parents** exploitables : pour chacun, le
 * détail associé, la taille du pack, le stock du carton, le stock du détail et
 * le lot qui sera prélevé. Un bouton **choisit** le carton : la décomposition
 * elle-même est confirmée dans la boîte de dialogue de décomposition
 * (`pack-breakdown-dialog.tsx`), qui exige une confirmation explicite et un
 * motif.
 *
 * ## Où il est rendu
 *
 * Le panneau est rendu dans la boîte de dialogue ouverte par la rangée des
 * **opérations de stock** (`stock-operations.tsx`), en tête de l'écran
 * `/inventory` : la décomposition est un geste d'exception, mais elle doit
 * être **atteignable** sans faire défiler tout le catalogue.
 *
 * ## La structure de l'action (`CDC v2.32` § 4.3)
 *
 * La décomposition est un geste **d'exception** : son action est donc
 * **secondaire** (`outline`) — l'action primaire de l'écran reste « Nouveau
 * produit » (`FCT-501`).
 */

/** Propriétés du panneau de décomposition. */
export interface PackBreakdownPanelProps {
  /** Cartons parents exploits. */
  readonly packs: readonly PackCandidate[];
  /**
   * Choix d'un carton parent à décomposer.
   *
   * Le panneau **ne** déclenche **pas** la décomposition : il **choisit** le
   * carton, et l'appelant ouvre la boîte de dialogue de confirmation. Les
   * deux boîtes de dialogue restent ainsi **frères** — jamais imbriquées.
   */
  readonly onSelect: (pack: PackCandidate) => void;
}

/**
 * Panneau de décomposition des cartons parents.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function PackBreakdownPanel({ packs, onSelect }: PackBreakdownPanelProps) {
  const t = useTranslations("packs");

  return (
    <div className="flex flex-col gap-3">
      {packs.length === 0 ? (
        <InventoryEmptyState variant="products" title={t("empty")} />
      ) : (
        <ul className="flex flex-col gap-3">
          {packs.map((pack) => (
            <li
              key={pack.id}
              className="flex flex-col gap-3 rounded-card border border-border-subtle bg-surface-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <span className="type-heading truncate text-foreground">
                  {pack.name}
                </span>
                <span className="type-body truncate text-muted-foreground">
                  {t("packSummary", {
                    size: pack.packSize,
                    child: pack.childName,
                  })}
                </span>
                <span className="type-caption text-muted-foreground">
                  {t("parentStock", {
                    stock: pack.parentStock,
                    unit: pack.unit,
                  })}
                </span>
                <span className="type-caption text-muted-foreground">
                  {t("childStock", {
                    stock: pack.childStock,
                    unit: pack.childUnit,
                  })}
                </span>
              </div>

              <Button
                variant="outline"
                onClick={() => {
                  onSelect(pack);
                }}
                disabled={pack.parentStock < 1}
              >
                <PackageOpen aria-hidden="true" />
                {t("action")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
