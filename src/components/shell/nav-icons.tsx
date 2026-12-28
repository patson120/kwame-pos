import { Banknote, Boxes, ClipboardList, Contact, FileSearch, LayoutDashboard, NotebookText, Receipt, ScrollText, Settings, ShieldCheck, Truck, Undo2, Users, Wallet, type LucideIcon } from "lucide-react";

import type { ShellNavIcon } from "@/lib/shell/navigation";

/**
 * Icônes de la navigation du shell — `UI-07`, `UI-08`.
 *
 * Les icônes sont **toujours décoratives** (`aria-hidden`) : le libellé textuel
 * de l'entrée (traduit) porte le sens, l'icône ne fait que le repérage
 * visuel — une cible tactile n announces donc jamais deux fois la même
 * information (`NFR-07`).
 *
 * ## Lisibilité
 *
 * Les icônes sont rendues à **20 px** (`size-5`) : leur trait doit rester
 * lisible à cette taille. Elles sont **distinctes** les unes des autres —
 * le journal des ventes (`NotebookText`) ne peut pas se confondre avec les
 * rapports de caisse (`ClipboardList`), ni avec le journal d'audit
 * (`FileSearch`) ou les dépenses (`ScrollText`).
 *
 * ## Thème OLED
 *
 * Aucune icône ne porte de couleur propre : elles héritent de `currentColor`
 * et suivent donc le thème **OLED** comme le reste du texte du shell
 * (`UI-09`).
 */
export const SHELL_NAV_ICONS: Readonly<Record<ShellNavIcon, LucideIcon>> = {
  checkout: Receipt,
  stock: Boxes,
  debts: Wallet,
  customers: Contact,
  suppliers: Truck,
  cashSession: Banknote,
  salesJournal: NotebookText,
  cashReports: ClipboardList,
  refunds: Undo2,
  adminUsers: Users,
  adminRoles: ShieldCheck,
  dashboard: LayoutDashboard,
  expenses: ScrollText,
  auditLog: FileSearch,
  settings: Settings,
};
