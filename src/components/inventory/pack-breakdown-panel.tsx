"use client";

import { PackageOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { PackBreakdownDialog } from "@/components/inventory/pack-breakdown-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { callServerAction } from "@/lib/action-result";
import type { PackActionResult } from "@/lib/pack-messages";
import type { PackCandidate } from "@/lib/pack-types";
import { breakdownPackAction } from "@/server/stock/actions";

/**
 * Panneau « Cartons et décomposition » de l'écran `/inventory` — `FCT-503`,
 * `RG-002`.
 *
 * ## Ce que propose l'écran
 *
 * La liste de tous les **cartons parents** exploitables : pour chacun, le
 * détail associé, la taille du pack, le stock du carton, le stock du détail et
 * le lot qui sera prélevé. Un bouton ouvre le **dialogue de décomposition**,
 * qui exige une confirmation explicite et un motif.
 *
 * ## Les écritures passent par une Server Action — `NFR-03`
 *
 * Le panneau n'accède **jamais** à la base : il déclenche
 * `breakdownPackAction()` (autorisation **`stock`** revérifiée côté serveur)
 * puis rafraîchit l'affichage (`router.refresh()`) pour refléter l'état réel
 * en base.
 */

/** Propriétés du panneau de décomposition. */
export interface PackBreakdownPanelProps {
  /** Cartons parents exploits. */
  readonly packs: readonly PackCandidate[];
}

/**
 * Panneau de décomposition des cartons parents.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function PackBreakdownPanel({ packs }: PackBreakdownPanelProps) {
  const t = useTranslations("packs");
  const router = useRouter();

  const [selected, setSelected] = useState<PackCandidate | null>(null);
  const [isOpen, setIsOpen] = useState(false);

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
  async function handleSubmit(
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PackageOpen aria-hidden="true" />
          {t("title")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {packs.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {packs.map((pack) => (
              <li
                key={pack.id}
                className="flex flex-col gap-2 rounded-2xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="truncate font-semibold text-foreground">
                    {pack.name}
                  </span>
                  <span className="truncate text-sm text-muted-foreground">
                    {t("packSummary", {
                      size: pack.packSize,
                      child: pack.childName,
                    })}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t("parentStock", {
                      stock: pack.parentStock,
                      unit: pack.unit,
                    })}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t("childStock", {
                      stock: pack.childStock,
                      unit: pack.childUnit,
                    })}
                  </span>
                </div>

                <Button
                  variant="outline"
                  onClick={() => {
                    setSelected(pack);
                    setIsOpen(true);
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
      </CardContent>

      <PackBreakdownDialog
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open);

          if (!open) {
            setSelected(null);
          }
        }}
        pack={selected}
        onSubmit={handleSubmit}
      />
    </Card>
  );
}
