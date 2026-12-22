import type { PosSearchMatchMode } from "@/lib/pos-types";

/**
 * Clés de traduction des **modes de correspondance** de la grille — `FCT-302`.
 *
 * ## Une seule table, deux consommateurs
 *
 * Le compteur de la grille (`PosTerminal`) et l'indice de la tuile KPI
 * (`PosKpiRow`) décrivent **le même** mode de correspondance : la table est
 * donc partagée, et la tuile ne peut plus afficher un mode que la grille
 * n'applique pas (`E7`).
 *
 * ## Les clés sont relatives au namespace `pos`
 *
 * Elles sont donc utilisables telles quelles par `useTranslations("pos")`.
 */
export const POS_MATCH_MODE_LABEL_KEYS = {
  all: "matchModes.all",
  barcode: "matchModes.barcode",
  prefix: "matchModes.prefix",
  contains: "matchModes.contains",
} as const satisfies Record<PosSearchMatchMode, string>;
