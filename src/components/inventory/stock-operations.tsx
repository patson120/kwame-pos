"use client";

import { ClipboardCheck, PackageMinus, PackageOpen, PackagePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { BatchReceiptDialog } from "@/components/inventory/batch-receipt-dialog";
import { InventorySection } from "@/components/inventory/inventory-section";
import { LossPanel } from "@/components/inventory/loss-panel";
import { PackBreakdownDialog } from "@/components/inventory/pack-breakdown-dialog";
import { PackBreakdownPanel } from "@/components/inventory/pack-breakdown-panel";
import { StocktakePanel } from "@/components/inventory/stocktake-panel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { callServerAction } from "@/lib/action-result";
import type { BatchProductOption } from "@/lib/batch-types";
import type { PackActionResult } from "@/lib/pack-messages";
import type { PackCandidate } from "@/lib/pack-types";
import type { StocktakeProductOption } from "@/lib/stocktake-types";
import { breakdownPackAction } from "@/server/stock/actions";

/**
 * Opération de stock ouverte dans la boîte de dialogue — `FCT-503`,
 * `FCT-504`, `FCT-505`, `FCT-507`.
 *
 * - `receipt` : réception d'un lot (`FCT-505`) ;
 * - `loss` : sortie par perte (`FCT-504`) ;
 * - `stocktake` : inventaire physique (`FCT-507`) ;
 * - `pack` : choix du carton parent à décomposer (`FCT-503`) ;
 * - `breakdown` : confirmation de la décomposition du carton choisi
 *   (`FCT-503`, `RG-002`).
 */
type StockOperation =
  | "receipt"
  | "loss"
  | "stocktake"
  | "pack"
  | "breakdown";

/** Propriétés de la rangée des opérations de stock. */
export interface StockOperationsProps {
  /** Produits proposés à la réception de lot et à la sortie par perte. */
  readonly batchProducts: readonly BatchProductOption[];
  /** Produits proposés à l'inventaire physique. */
  readonly stocktakeProducts: readonly StocktakeProductOption[];
  /** Cartons parents exploitables. */
  readonly packs: readonly PackCandidate[];
}

/**
 * Rangée des **opérations de stock** — en tête de l'écran `/inventory`.
 *
 * ## Pourquoi elle est **en tête**
 *
 * Le stock n'a **pas** de champ dans le formulaire produit (`FCT-502`) : il
 * entre par un **mouvement**. Le geste qui l'écrit était pourtant porté par
 * une grille de cartes **en dessous** du catalogue paginé : l'administrateur
 * devait faire défiler toute la page pour le trouver. La rangée le rend
 * **atteignable sans défiler** — c'est la réponse directe à la demande « je ne
 * vois pas le champ qui permet d'entrer du stock ».
 *
 * ## Une seule action **primaire** par écran (`CDC v2.32` § 4.3)
 *
 * Les quatre opérations sont **secondaires** (`outline`) : l'action primaire
 * de l'écran reste « Nouveau produit », portée par l'en-tête de la section
 * « Catalogue » (`FCT-501`).
 *
 * ## Le stock entre par un **mouvement**
 *
 * - **réception de lot** (`FCT-505`) : entrée d'un lot, avec son numéro et
 *   sa date de péremption ;
 * - **sortie par perte** (`FCT-504`) : perte typée, motif **obligatoire** ;
 * - **inventaire physique** (`FCT-507`) : quantité comptée → écart ;
 * - **décomposition de carton** (`FCT-503`, `RG-002`) : carton → détail.
 *
 * Chaque opération s'ouvre dans sa **propre** boîte de dialogue : le
 * formulaire est ainsi hors du chemin de lecture du catalogue, et la fiche
 * produit n'a plus qu'**un** geste de stock à présenter (« Entrer du
 * stock »).
 *
 * ## Les écritures passent par des Server Actions — `NFR-03`
 *
 * Ce composant n'accède **jamais** à la base : il déclenche les Server
 * Actions du stock (permission **`stock`** revérifiée côté serveur) puis
 * rafraîchit l'affichage (`router.refresh()`).
 *
 * ## Accessibilité — `NFR-07`, `I18N-03`
 *
 * Les quatre actions sont des **boutons** du design system (cibles ≥ 48 px),
 * regroupés dans un ensemble **nommé** (`role="group"` + `aria-label`
 * traduit) : un lecteur d'écran annonce « Opérations de stock » avant
 * d'énoncer les quatre gestes.
 */
export function StockOperations({
  batchProducts,
  stocktakeProducts,
  packs,
}: StockOperationsProps) {
  const t = useTranslations("stockOperations");
  const tb = useTranslations("batches");
  const ts = useTranslations("stocktake");
  const tp = useTranslations("packs");
  const router = useRouter();

  const [operation, setOperation] = useState<StockOperation | null>(null);
  const [selectedPack, setSelectedPack] = useState<PackCandidate | null>(null);

  /**
   * Ferme l'opération courante et oublie la sélection.
   *
   * @param open `true` si la boîte de dialogue vient d'être ouverte.
   */
  function handleOpenChange(open: boolean): void {
    if (open) {
      return;
    }

    setOperation(null);
    setSelectedPack(null);
  }

  /**
   * Soumet la décomposition et rafraîchit l'affichage.
   *
   * Le refus du middleware (avant exécution de l'action) est converti en
   * résultat applicatif : l'interface affiche alors un message **traduit**,
   * et non une page brute (`FCT-105`, `SEC-05`).
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleBreakdown(
    formData: FormData,
  ): Promise<PackActionResult> {
    const result = await callServerAction(
      () => breakdownPackAction(formData),
      { ok: false, code: "access-denied", outcome: null },
    );

    if (result.ok) {
      router.refresh();
    }

    return result;
  }

  return (
    <>
      <InventorySection
        title={t("title")}
        description={t("subtitle")}
        icon={<PackagePlus aria-hidden="true" className="size-5 text-primary" />}
      >
        <div
          role="group"
          aria-label={t("title")}
          className="flex flex-wrap gap-2"
        >
          <Button
            variant="outline"
            onClick={() => {
              setOperation("receipt");
            }}
          >
            <PackagePlus aria-hidden="true" />
            {t("receipt")}
          </Button>

          <Button
            variant="outline"
            onClick={() => {
              setOperation("loss");
            }}
          >
            <PackageMinus aria-hidden="true" />
            {t("loss")}
          </Button>

          <Button
            variant="outline"
            onClick={() => {
              setOperation("stocktake");
            }}
          >
            <ClipboardCheck aria-hidden="true" />
            {t("stocktake")}
          </Button>

          <Button
            variant="outline"
            onClick={() => {
              setOperation("pack");
            }}
          >
            <PackageOpen aria-hidden="true" />
            {t("pack")}
          </Button>
        </div>
      </InventorySection>

      <BatchReceiptDialog
        open={operation === "receipt"}
        onOpenChange={handleOpenChange}
        products={batchProducts}
      />

      <Dialog open={operation === "loss"} onOpenChange={handleOpenChange}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{tb("loss.title")}</DialogTitle>
            <DialogDescription>{tb("loss.subtitle")}</DialogDescription>
          </DialogHeader>

          <LossPanel products={batchProducts} />
        </DialogContent>
      </Dialog>

      <Dialog open={operation === "stocktake"} onOpenChange={handleOpenChange}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{ts("title")}</DialogTitle>
            <DialogDescription>{ts("subtitle")}</DialogDescription>
          </DialogHeader>

          <StocktakePanel products={stocktakeProducts} />
        </DialogContent>
      </Dialog>

      <Dialog open={operation === "pack"} onOpenChange={handleOpenChange}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{tp("title")}</DialogTitle>
            <DialogDescription>{tp("subtitle")}</DialogDescription>
          </DialogHeader>

          <PackBreakdownPanel
            packs={packs}
            onSelect={(pack) => {
              setSelectedPack(pack);
              setOperation("breakdown");
            }}
          />
        </DialogContent>
      </Dialog>

      <PackBreakdownDialog
        open={operation === "breakdown"}
        onOpenChange={handleOpenChange}
        pack={selectedPack}
        onSubmit={handleBreakdown}
      />
    </>
  );
}
