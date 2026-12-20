"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import type { SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PinPad } from "@/components/ui/pin-pad";
import type { ManagerAuthorizationScope } from "@/lib/manager-authorization";

/**
 * Modale de **validation PIN Manager** — `SEC-02`, `RG-009`, `RG-010`.
 *
 * ## La modale est **superposée** (`SEC-02`)
 *
 * Elle s'ouvre **par-dessus** l'écran de caisse : aucune navigation n'a
 * lieu, le panier et le ticket courant ne sont **pas** perdus. Le caissier
 * valide le geste et **reprend** immédiatement la vente.
 *
 * ## Le message d'échec est **générique** (`A2`, `A3`)
 *
 * Un PIN inconnu, un compte inactif et un compte sans la permission requise
 * produisent **le même** message : l'interface ne divulgue rien sur les
 * comptes existants.
 *
 * ## Le motif est **obligatoire** (`NFR-06`)
 *
 * Il est écrit dans le journal d'audit avec l'action sensible : c'est ce qui
 * rend la trace exploitable. Le champ est donc validé avant l'envoi.
 *
 * ## Le code PIN n'est **jamais** affiché en clair
 *
 * Le pavé tactile ne montre que des pastilles : la valeur réelle transite
 * par un champ **caché**, vers la Server Action — elle n'est ni journalisée,
 * ni stockée, ni renvoyée dans une réponse.
 *
 * ## Accessibilité (`NFR-07`)
 *
 * - le pavé tactile offre des touches d'au moins 80 px de côté ;
 * - le focus entre dans la modale et le champ **motif** est visé en premier ;
 * - la touche **`Échap`** ferme la modale (comportement natif de la boîte de
 *   dialogue).
 */

/**
 * Clés de traduction du **titre** de la modale, par périmètre.
 */
const SCOPE_TITLE_KEYS = {
  DISCOUNT: "pinManager.scope.discount.title",
  CANCEL_ITEM: "pinManager.scope.cancelItem.title",
  DETAIL_PRICE: "pinManager.scope.detailPrice.title",
  REFUND: "pinManager.scope.refund.title",
} as const satisfies Record<ManagerAuthorizationScope, string>;

/**
 * Clés de traduction de la **description** de la modale, par périmètre.
 */
const SCOPE_DESCRIPTION_KEYS = {
  DISCOUNT: "pinManager.scope.discount.description",
  CANCEL_ITEM: "pinManager.scope.cancelItem.description",
  DETAIL_PRICE: "pinManager.scope.detailPrice.description",
  REFUND: "pinManager.scope.refund.description",
} as const satisfies Record<ManagerAuthorizationScope, string>;

/** Propriétés de {@link PinManagerDialog}. */
export interface PinManagerDialogProps {
  /** `true` si la modale est ouverte. */
  readonly open: boolean;
  /** Changement d'état d'ouverture. */
  readonly onOpenChange: (open: boolean) => void;
  /** Périmètre demandé par le geste en cours. */
  readonly scope: ManagerAuthorizationScope;
  /**
   * Contexte du geste — affiché au responsable pour qu'il sache **ce qu'il**
   * **autorise** (ex. « Riz Dinor 5kg »).
   */
  readonly context: string;
  /**
   * Motif **pré-saisi** — repris dans le champ, que le responsable peut
   * modifier (`E1`).
   *
   * Le motif reste **modifiable** : c'est le motif **signé** par le serveur
   * qui fait foi, et il est revérifié à l'usage.
   */
  readonly initialReason?: string;
  /** `true` pendant la validation du PIN. */
  readonly isBusy: boolean;
  /** Code d'erreur du dernier essai (`null` si aucun). */
  readonly error: string | null;
  /**
   * Demande la validation du PIN et du motif.
   *
   * @param pin Code PIN saisi.
   * @param reason Motif de l'action sensible.
   */
  readonly onSubmit: (pin: string, reason: string) => void;
}

/**
 * Modale de validation PIN Manager.
 *
 * @param props Propriétés de la modale.
 * @returns La modale.
 */
export function PinManagerDialog({
  open,
  onOpenChange,
  scope,
  context,
  initialReason = "",
  isBusy,
  error,
  onSubmit,
}: PinManagerDialogProps) {
  const t = useTranslations("pos");
  const [pin, setPin] = useState("");
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const reasonRef = useRef<HTMLInputElement>(null);

  // La saisie repart à zéro à chaque ouverture : un PIN n'est jamais
  // réutilisable d'un geste à l'autre. Le **motif** pré-saisi, lui, est
  // repris : il a été saisi par le demandeur du geste.
  useEffect(() => {
    if (open) {
      setPin("");
      setReason(initialReason);
    }
  }, [open, initialReason]);

  // Le focus entre dans le **motif** : c'est le premier geste attendu du
  // responsable, et il est obligatoire.
  useEffect(() => {
    if (open) {
      reasonRef.current?.focus();
    }
  }, [open]);

  /**
   * Soumet la validation.
   *
   * @param event Événement de soumission du formulaire.
   */
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();

    if (isBusy) {
      return;
    }

    onSubmit(pin, reason);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(SCOPE_TITLE_KEYS[scope])}</DialogTitle>
          <DialogDescription>
            {t(SCOPE_DESCRIPTION_KEYS[scope], { context })}
          </DialogDescription>
        </DialogHeader>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor={reasonId}>{t("pinManager.reason")}</Label>
            <Input
              id={reasonId}
              ref={reasonRef}
              value={reason}
              maxLength={240}
              autoComplete="off"
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
            <p className="type-caption text-muted-foreground">
              {t("pinManager.reasonHint")}
            </p>
          </div>

          {/*
            Le code PIN transite par un champ **caché** : il n'est jamais
            affiché en clair, ni journalisé, ni renvoyé dans une réponse.
          */}
          <input
            type="hidden"
            name="pin"
            value={pin}
            readOnly
            className="sr-only"
          />

          <PinPad value={pin} onChange={setPin} disabled={isBusy} />

          {error !== null ? (
            <p
              role="alert"
              className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
            >
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => {
                onOpenChange(false);
              }}
            >
              {t("pinManager.cancel")}
            </Button>

            <Button type="submit" disabled={isBusy}>
              {t("pinManager.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
