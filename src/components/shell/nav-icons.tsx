import { Banknote, Boxes, ClipboardList, Contact, FileSearch, LayoutDashboard, Receipt, ScrollText, Settings, ShieldCheck, Truck, Undo2, Users, Wallet, type LucideIcon } from "lucide-react";

import type { ShellNavIcon } from "@/lib/shell/navigation";

/**
 * Icônes de la navigation du shell — `UI-07`, `UI-08`.
 *
 * Les icônes sont **toujours décoratives** (`aria-hidden`) : le libellé textuel
 * de l'entrée (traduit) porte le sens, l'icône ne fait que le repérage
 * visuel — une cible tactile n announces donc jamais deux fois la même
 * information (`NFR-07`).
 */
export const SHELL_NAV_ICONS: Readonly<Record<ShellNavIcon, LucideIcon>> = {
  checkout: Receipt,
  stock: Boxes,
  debts: Wallet,
  customers: Contact,
  suppliers: Truck,
  cashSession: Banknote,
  cashReports: ClipboardList,
  refunds: Undo2,
  adminUsers: Users,
  adminRoles: ShieldCheck,
  dashboard: LayoutDashboard,
  expenses: ScrollText,
  auditLog: FileSearch,
  settings: Settings,
};
