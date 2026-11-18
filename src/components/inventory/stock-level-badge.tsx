"use client";

import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import {
  STOCK_LEVEL_LABEL_KEYS,
  type StockLevel,
} from "@/lib/stock-level";

/**
 * Badge d'état de stock — `RG-003`, `FCT-501`.
 *
 * | État | Emoji | Libellé |
 * | :--- | :---: | :--- |
 * | `in-stock` | 🟢 | « En stock » |
 * | `low-stock` | 🟡 | « Stock limite » |
 * | `out-of-stock` | 🔴 | « Rupture » |
 *
 * ## L'emoji est décoratif
 *
 * L'emoji est marqué `aria-hidden="true"` : l'information est portée par le
 * **libellé textuel traduit**, seul element réellement annoncé par les
 * technologies d'assistance. Le badge reste donc lisible par un lecteur
 * d'écran, quelle que soit la langue active (`I18N-03`).
 *
 * L'**état** lui-même est calculé **côté serveur** (`computeStockLevel`) :
 * l'interface ne le redérive jamais.
 */

/** Emoji décoratif associé à chaque état de stock. */
const STOCK_EMOJI: Readonly<Record<StockLevel, string>> = {
  "in-stock": "🟢",
  "low-stock": "🟡",
  "out-of-stock": "🔴",
};

/** Variante visuelle du badge pour chaque état de stock. */
const STOCK_VARIANT: Readonly<
  Record<StockLevel, "success" | "warning" | "destructive">
> = {
  "in-stock": "success",
  "low-stock": "warning",
  "out-of-stock": "destructive",
};

/** Propriétés du badge d'état de stock. */
export interface StockLevelBadgeProps {
  /** État de stock calculé côté serveur (`RG-003`). */
  readonly level: StockLevel;
}

/**
 * Badge d'état de stock.
 *
 * @param props Propriétés du badge.
 * @returns Le badge.
 */
export function StockLevelBadge({ level }: StockLevelBadgeProps) {
  const t = useTranslations("products");

  return (
    <Badge variant={STOCK_VARIANT[level]}>
      <span aria-hidden="true">{STOCK_EMOJI[level]}</span>
      {t(STOCK_LEVEL_LABEL_KEYS[level])}
    </Badge>
  );
}
