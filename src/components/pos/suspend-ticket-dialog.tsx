"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";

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
import { formatFCFA } from "@/lib/format";
import { formatQuantityMilli } from "@/lib/pos-cart";
import {
  validateTicketName,
  type SuspendedPriceChange,
  type TicketErrorCode,
  type TicketSuspendPreviewOutcome,
} from "@/lib/pos-ticket";

import { usePosTickets } from "./pos-tickets-provider";

/**
 * Boîte de dialogue de **suspension** d'un ticket — `FCT-307`.
 *
 * ## Le nommage est **obligatoire**
 *
 * Le CDC impose un bouton « Suspendre » **avec nommage obligatoire** : un
 * ticket suspendu sans nom serait impossible à retrouver dans la liste
 * « Tickets (N) ». La saisie est donc **exigée**, et un nom trop court est
 * **refusé** avec un message explicite — jamais un silence.
 *
 * ## Aucun refus n'est **muet**
 *
 * Une suspension refusée par le serveur — panier vide, caisse fermée, remise
 * supérieure à 10 % (`RG-009`) — est **affichée** dans la boîte de dialogue,
 * avec le message correspondant. Le bouton « Suspendre » n'est jamais
 * désactivé (`AD-08`) : c'est la tentative qui produit le refus.
 *
 * ## Le prix qui sera **enregistré** est connu **avant** la confirmation
 * (correction `D1`)
 *
 * À l'**ouverture** de la boîte, le client interroge le serveur et affiche
 * le **tarif qui sera enregistré** : prix unitaire appliqué, badge « prix de
 * gros », total de ligne et totaux du ticket. Si ce tarif diffère du prix
 * affiché dans le panier, l'écart est **signifié explicitement** (« le tarif
 * a changé : prix appliqué X ») **avant** que le caissier ne confirme.
 *
 * L'avertissement est **informationnel** : la suspension reste possible — le
 * serveur fait foi — mais le caissier **voit** l'écart. L'aperçu est
 * **en lecture seule** : il n'écrit rien, ne trace rien, et **ne bloque
 * jamais** la vente. Pendant son chargement, le bouton « Suspendre » reste
 * **actionnable**.
 *
 * Le signal « après suspension » reste **complémentaire** : il confirme le
 * résultat **réel** de l'opération, y compris un écart survenu entre-temps.
 *
 * ## Accessibilité — `NFR-07`
 *
 * - la boîte est **fermable au clavier** (`Échap` par la primitive `Dialog`) ;
 * - le champ est **associé** à son libellé par `htmlFor` / `id` ;
 * - le message d'erreur est annoncé par `role="alert"` ;
 * - les cibles tactiles font au moins **48 × 48 px** (`min-h-touch`).
 */

/** Clés de traduction des refus du module tickets (namespace `pos`). */
const TICKET_ERROR_MESSAGE_KEYS = {
  unauthenticated: "tickets.errors.unauthenticated",
  forbidden: "tickets.errors.forbidden",
  "shift-required": "tickets.errors.shift-required",
  "shift-closed": "tickets.errors.shift-closed",
  "ticket-name-required": "tickets.errors.ticket-name-required",
  "empty-cart": "tickets.errors.empty-cart",
  "ticket-not-found": "tickets.errors.ticket-not-found",
  "ticket-not-resumable": "tickets.errors.ticket-not-resumable",
  "ticket-merge-invalid": "tickets.errors.ticket-merge-invalid",
  "invalid-quantity": "tickets.errors.invalid-quantity",
  "invalid-discount": "tickets.errors.invalid-discount",
  "discount-requires-pin": "tickets.errors.discount-requires-pin",
  "detail-price-requires-pin": "tickets.errors.detail-price-requires-pin",
  "detail-price-authorization-invalid":
    "tickets.errors.detail-price-authorization-invalid",
  "unknown-product": "tickets.errors.unknown-product",
  "unknown-customer": "tickets.errors.unknown-customer",
  "ticket-delete-forbidden": "tickets.errors.ticket-delete-forbidden",
  "ticket-merge-total-increase": "tickets.errors.ticket-merge-total-increase",
  "ticket-number-conflict": "tickets.errors.ticket-number-conflict",
  "manager-authorization-invalid": "tickets.errors.manager-authorization-invalid",
  "reason-required": "tickets.errors.reason-required",
  "ticket-item-not-found": "tickets.errors.ticket-item-not-found",
  "sale-cancellation-requires-refund":
    "tickets.errors.sale-cancellation-requires-refund",
  "invalid-ticket-discount": "tickets.errors.invalid-ticket-discount",
  unknown: "tickets.errors.unknown",
} as const satisfies Record<TicketErrorCode, string>;

/** Résultat d'une suspension réussie, affiché après l'opération. */
interface SuspendOutcome {
  /** Numéro du ticket suspendu (`SUSP-YYYYMMDD-XXXX`). */
  readonly invoiceNo: string;
  /** Écarts de tarif constatés entre le panier affiché et l'écriture. */
  readonly priceChanges: readonly SuspendedPriceChange[];
}

/** Propriétés de {@link SuspendTicketDialog}. */
export interface SuspendTicketDialogProps {
  /** État d'ouverture de la boîte de dialogue. */
  readonly open: boolean;
  /** Changement d'état d'ouverture. */
  readonly onOpenChange: (open: boolean) => void;
}

/**
 * Boîte de dialogue de suspension.
 *
 * @param props Propriétés de la boîte de dialogue.
 * @returns La boîte de dialogue.
 */
export function SuspendTicketDialog({
  open,
  onOpenChange,
}: SuspendTicketDialogProps) {
  const t = useTranslations("pos");
  const locale = useLocale();
  const { suspend, previewSuspend, isBusy } = usePosTickets();
  const [name, setName] = useState("");
  const [error, setError] = useState<TicketErrorCode | null>(null);
  const [outcome, setOutcome] = useState<SuspendOutcome | null>(null);
  const [preview, setPreview] = useState<TicketSuspendPreviewOutcome | null>(
    null,
  );
  const [isPreviewing, setIsPreviewing] = useState(false);
  const inputId = useId();

  // La saisie repart à zéro à chaque ouverture : un nom de ticket n'est pas
  // réutilisable d'une suspension à l'autre.
  useEffect(() => {
    if (open) {
      setName("");
      setError(null);
      setOutcome(null);
      setPreview(null);
    }
  }, [open]);

  /**
   * Charge le **tarif qui sera enregistré** — correction `D1`.
   *
   * L'aperçu est demandé **à l'ouverture** de la boîte : le caissier connaît
   * donc le prix appliqué **avant** de confirmer. Un échec de l'aperçu n'est
   * **pas** un refus : la suspension reste possible.
   */
  useEffect(() => {
    if (!open || outcome !== null) {
      return;
    }

    let cancelled = false;

    setIsPreviewing(true);

    void previewSuspend().then((result) => {
      if (cancelled) {
        return;
      }

      setPreview(result);
      setIsPreviewing(false);
    });

    return () => {
      cancelled = true;
    };
  }, [open, outcome, previewSuspend]);

  /**
   * Suspendre le panier courant.
   */
  const handleSubmit = async (): Promise<void> => {
    const validation = validateTicketName(name);

    if (!validation.ok) {
      setError(validation.code);

      return;
    }

    const result = await suspend(validation.value);

    if (!result.ok || result.data === null) {
      setError(result.code ?? "unknown");

      return;
    }

    /*
     * La boîte de dialogue **reste ouverte** : le numéro du ticket et les
     * écarts de tarif éventuels doivent être **vus** par le caissier.
     */
    setOutcome({
      invoiceNo: result.data.invoiceNo,
      priceChanges: result.priceChanges,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {outcome === null
              ? t("tickets.suspend.title")
              : t("tickets.suspend.resultTitle")}
          </DialogTitle>
          <DialogDescription>
            {outcome === null
              ? t("tickets.suspend.description")
              : t("tickets.suspend.resultDescription", {
                  invoiceNo: outcome.invoiceNo,
                })}
          </DialogDescription>
        </DialogHeader>

        {outcome === null ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor={inputId}>{t("tickets.suspend.name")}</Label>
            <Input
              id={inputId}
              value={name}
              autoComplete="off"
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />

            <p className="type-caption text-muted-foreground">
              {t("tickets.suspend.nameHint")}
            </p>

            {error !== null ? (
              <p
                role="alert"
                className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
              >
                {t(TICKET_ERROR_MESSAGE_KEYS[error])}
              </p>
            ) : null}

            {/*
              Aperçu du **tarif enregistré** : il est demandé à l'ouverture de
              la boîte. Son absence ne bloque jamais la vente — le bouton
              « Suspendre » reste actionnable.
            */}
            {isPreviewing ? (
              <p
                className="rounded-control bg-surface-2 px-4 py-3 type-body text-muted-foreground"
                aria-live="polite"
              >
                {t("tickets.suspend.previewLoading")}
              </p>
            ) : null}

            {preview === null ? null : (
              <section className="flex flex-col gap-2 rounded-card border border-border-subtle p-3">
                <p className="type-body font-semibold">
                  {t("tickets.suspend.previewTitle")}
                </p>

                <ul className="flex flex-col gap-2">
                  {preview.preview.lines.map((line) => (
                    <li key={line.productId} className="flex flex-col gap-1 type-body">
                      <span className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-medium">
                          {line.name}
                          {" × "}
                          {formatQuantityMilli(line.quantityMilli, locale)}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatFCFA(line.unitPrice)}
                        </span>
                      </span>

                      {line.isWholesale ? (
                        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-brand-emerald/15 px-2 py-0.5 type-caption font-semibold text-foreground">
                          {t("wholesale.badge", {
                            price: formatFCFA(line.unitPrice),
                          })}
                        </span>
                      ) : null}

                      {/*
                        Badge « Prix détail appliqué (autorisé) » — `RG-008`
                        (dernière clause) : il **remplace** le badge « Prix
                        gros appliqué » — la ligne a été dérogée par un
                        responsable, que l'aperçu **nomme**.
                      */}
                      {line.isDetailPriceAuthorized ? (
                        <span className="inline-flex w-fit flex-col items-start gap-0.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 type-caption font-semibold text-foreground">
                            {t("wholesale.detailPriceBadge", {
                              price: formatFCFA(line.unitPrice),
                            })}
                          </span>

                          {line.detailPriceManagerName === null ||
                          line.detailPriceManagerName === undefined ? null : (
                            <span className="type-caption text-muted-foreground">
                              {t("wholesale.detailPriceAuthorized", {
                                manager: line.detailPriceManagerName,
                              })}
                            </span>
                          )}
                        </span>
                      ) : null}

                      <span className="type-caption text-muted-foreground">
                        {t("tickets.suspend.previewLineTotal", {
                          total: formatFCFA(line.totalAmount),
                        })}
                      </span>
                    </li>
                  ))}
                </ul>

                <dl className="flex flex-col gap-1 type-body">
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-muted-foreground">
                      {t("tickets.suspend.previewSubTotal")}
                    </dt>
                    <dd className="tabular-nums">
                      {formatFCFA(preview.preview.subTotal)}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-muted-foreground">
                      {t("tickets.suspend.previewDiscount")}
                    </dt>
                    <dd className="tabular-nums">
                      {formatFCFA(preview.preview.discountAmount)}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 font-semibold">
                    <dt>{t("tickets.suspend.previewTotal")}</dt>
                    <dd className="tabular-nums">
                      {formatFCFA(preview.preview.totalAmount)}
                    </dd>
                  </div>
                </dl>

                <p className="type-caption text-muted-foreground">
                  {t("tickets.suspend.previewHint")}
                </p>
              </section>
            )}

            {preview !== null && preview.priceChanges.length > 0 ? (
              <section
                role="alert"
                className="flex flex-col gap-2 rounded-control border border-warning/40 bg-warning-subtle px-4 py-3"
              >
                <p className="type-body font-semibold">
                  {t("tickets.suspend.priceChangeTitle")}
                </p>

                <ul className="flex flex-col gap-1">
                  {preview.priceChanges.map((change) => (
                    <li key={change.productId} className="type-body">
                      {t("tickets.suspend.priceChangeLine", {
                        name: change.name,
                        price: formatFCFA(change.appliedUnitPrice),
                        displayed: formatFCFA(change.displayedUnitPrice),
                      })}
                    </li>
                  ))}
                </ul>

                <p className="type-caption text-muted-foreground">
                  {t("tickets.suspend.priceChangeHint")}
                </p>
              </section>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {outcome.priceChanges.length === 0 ? null : (
              <section
                role="alert"
                className="flex flex-col gap-2 rounded-control border border-warning/40 bg-warning-subtle px-4 py-3"
              >
                <p className="type-body font-semibold">
                  {t("tickets.suspend.priceChangeTitle")}
                </p>

                <ul className="flex flex-col gap-1">
                  {outcome.priceChanges.map((change) => (
                    <li key={change.productId} className="type-body">
                      {t("tickets.suspend.priceChangeLine", {
                        name: change.name,
                        price: formatFCFA(change.appliedUnitPrice),
                        displayed: formatFCFA(change.displayedUnitPrice),
                      })}
                    </li>
                  ))}
                </ul>

                <p className="type-caption text-muted-foreground">
                  {t("tickets.suspend.priceChangeHint")}
                </p>
              </section>
            )}
          </div>
        )}

        <DialogFooter>
          {outcome === null ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                {t("tickets.suspend.cancel")}
              </Button>

              <Button
                disabled={isBusy}
                onClick={() => {
                  void handleSubmit();
                }}
              >
                {t("tickets.suspend.submit")}
              </Button>
            </>
          ) : (
            <Button
              onClick={() => {
                onOpenChange(false);
              }}
            >
              {t("tickets.suspend.close")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
