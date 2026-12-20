"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";

import { usePosTickets } from "./pos-tickets-provider";
import { SuspendTicketDialog } from "./suspend-ticket-dialog";
import { TicketPanel } from "./ticket-panel";

/**
 * Barre d'actions des **tickets suspendus** — `FCT-307`.
 *
 * ## Les deux boutons imposés par le CDC
 *
 * - « **Suspendre** » : le nommage est **obligatoire** (`FCT-307`) ;
 * - « **Tickets (N)** » : la liste des tickets en attente, avec reprise,
 *   fusion et suppression.
 *
 * ## Aucun bouton n'est **désactivé** (`AD-08`)
 *
 * Le bouton « Suspendre » n'est jamais désactivé : un panier vide ou une
 * caisse fermée ne produisent pas un bouton inerte, mais un **refus
 * explicite** — le message est affiché dans la boîte de dialogue, et le
 * motif est annoncé par `aria-describedby`. Le seul état désactivant le
 * bouton est l'opération **en cours**, comme dans le reste du terminal.
 */

/**
 * Barre d'actions des tickets suspendus.
 *
 * @returns La barre d'actions.
 */
export function TicketActionsBar() {
  const t = useTranslations("pos");
  const { count, isBusy } = usePosTickets();
  const [isSuspendOpen, setIsSuspendOpen] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);

  /*
   * Le panneau du panier est rendu **deux fois** (colonne de droite et
   * feuille basse) : l'identifiant du libellé descriptif doit donc être
   * **unique** par instance, sous peine d'une référence `aria-describedby`
   * ambiguë.
   */
  const hintId = useId();

  return (
    <div className="flex flex-col gap-2 border-t border-border-subtle pt-3">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={isBusy}
          aria-describedby={hintId}
          onClick={() => {
            setIsSuspendOpen(true);
          }}
        >
          {t("tickets.suspend.button")}
        </Button>

        <Button
          variant="outline"
          onClick={() => {
            setIsPanelOpen(true);
          }}
        >
          {t("tickets.panel.button", { count })}
        </Button>
      </div>

      <p id={hintId} className="type-caption text-muted-foreground">
        {t("tickets.suspend.hint")}
      </p>

      <SuspendTicketDialog
        open={isSuspendOpen}
        onOpenChange={setIsSuspendOpen}
      />

      <TicketPanel
        open={isPanelOpen}
        onOpenChange={setIsPanelOpen}
        onResumed={() => {
          setIsPanelOpen(false);
        }}
      />
    </div>
  );
}
