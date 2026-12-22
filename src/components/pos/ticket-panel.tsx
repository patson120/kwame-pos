"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatFCFA } from "@/lib/format";
import { formatQuantityMilli } from "@/lib/pos-cart";
import { formatShiftDateTime } from "@/lib/pos-shift";
import type {
  MergePreview,
  SuspendedTicketSummary,
  TicketErrorCode,
} from "@/lib/pos-ticket";

import { usePosTickets } from "./pos-tickets-provider";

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

/**
 * Panneau des **tickets suspendus** — `FCT-307`, `RG-013`, `AD-18`.
 *
 * ## Ce que le panneau propose
 *
 * - la **liste** des tickets en attente : nom, numéro, date, total, nombre de
 *   lignes et **lignes du ticket** — chacune portant son badge « Prix gros
 *   appliqué » lorsqu'elle a été figée au prix de gros (`FCT-309`) ;
 * - la **reprise** d'un ticket : le panier est restauré à l'identique
 *   (`RG-013`) ;
 * - la **fusion** de deux tickets : leurs lignes sont regroupées sur un seul
 *   ticket, l'autre est supprimé ;
 * - la **suppression** d'un ticket, **tracée** dans le journal d'audit
 *   (`AD-18.6`).
 *
 * ## La fiche ticket dit **de qui** et **depuis quand**
 *
 * Le ticket suspendu appartient à la **caisse**, pas à la personne : la liste
 * n'est **pas** filtrée par caissier. Un caissier qui reprend le ticket d'un
 * collègue doit toutefois savoir **de qui** il le reprend et **depuis
 * quand** : la fiche porte donc le nom du caissier d'origine et l'heure de
 * suspension.
 *
 * ## Les deux actions destructrices sont **confirmées**
 *
 * La fusion et la suppression sont irréversibles : chacune passe donc par une
 * **confirmation** explicite, dans une boîte de dialogue **fermable au
 * clavier** (`NFR-07`).
 *
 * ## La fusion est confirmée **avec son récapitulatif**
 *
 * La fusion **cumule** les lignes d'un même produit et **re-tarifie** la ligne
 * cumulée sur le **catalogue courant** (`RG-008`) : valider à l'aveugle
 * reviendrait à faire confiance à un calcul invisible. La confirmation affiche
 * donc le **récapitulatif exact** — calculé par le **serveur**, avec les
 * mêmes règles que la fusion réelle — des lignes résultantes et du total
 * général, ainsi que le total des deux tickets **avant** fusion.
 *
 * ## Un ticket d'un shift clôturé reste **visible**
 *
 * Il n'est plus **reprenable** : l'interface l'explique explicitement
 * (`AD-18.7`).
 */

/** Propriétés de {@link TicketPanel}. */
export interface TicketPanelProps {
  /** État d'ouverture du panneau. */
  readonly open: boolean;
  /** Changement d'état d'ouverture. */
  readonly onOpenChange: (open: boolean) => void;
  /**
   * Notification de la reprise d'un ticket.
   *
   * @param ticket Ticket repris.
   */
  readonly onResumed: (ticket: SuspendedTicketSummary) => void;
}

/**
 * Panneau des tickets suspendus.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function TicketPanel({
  open,
  onOpenChange,
  onResumed,
}: TicketPanelProps) {
  const t = useTranslations("pos");
  const locale = useLocale();
  const {
    tickets,
    count,
    isBusy,
    error,
    dismissError,
    resume,
    previewMerge,
    merge,
    remove,
    cancelItem,
  } = usePosTickets();
  const [mergeSourceId, setMergeSourceId] = useState<string | null>(null);
  const [pendingMerge, setPendingMerge] = useState<{
    readonly first: string;
    readonly second: string;
    readonly preview: MergePreview;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SuspendedTicketSummary | null>(
    null,
  );

  /**
   * Reprend un ticket suspendu.
   *
   * @param ticket Ticket repris.
   */
  const handleResume = async (
    ticket: SuspendedTicketSummary,
  ): Promise<void> => {
    const resumed = await resume(ticket.id);

    if (resumed) {
      onResumed(ticket);
      onOpenChange(false);
    }
  };

  /**
   * Demande l'**aperçu** de la fusion puis ouvre la confirmation.
   *
   * L'aperçu est **calculé par le serveur** : il n'y a donc aucune divergence
   * entre ce qui est affiché et ce qui sera écrit.
   *
   * @param first Ticket conservé.
   * @param second Ticket fusionné puis supprimé.
   */
  const handleRequestMerge = async (
    first: string,
    second: string,
  ): Promise<void> => {
    const preview = await previewMerge(first, second);

    if (preview === null) {
      return;
    }

    setPendingMerge({ first, second, preview });
  };

  /**
   * Confirme la fusion de deux tickets.
   */
  const handleConfirmMerge = async (): Promise<void> => {
    if (pendingMerge === null) {
      return;
    }

    const merged = await merge(pendingMerge.first, pendingMerge.second);

    setPendingMerge(null);
    setMergeSourceId(null);

    if (!merged) {
      return;
    }
  };

  /**
   * Confirme la suppression d'un ticket.
   */
  const handleConfirmDelete = async (): Promise<void> => {
    if (pendingDelete === null) {
      return;
    }

    await remove(pendingDelete.id);
    setPendingDelete(null);
  };

  /**
   * Annule un **article** d'un ticket suspendu — `RG-010`.
   *
   * Le PIN Manager est demandé par le fournisseur des tickets : le
   * responsable valide le geste et saisit le **motif**.
   *
   * @param saleId Identifiant du ticket suspendu.
   * @param line Ligne visée.
   */
  const handleCancelItem = async (
    saleId: string,
    line: SuspendedTicketSummary["lines"][number],
  ): Promise<void> => {
    await cancelItem(saleId, line.productId, line.name);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tickets.panel.title", { count })}</DialogTitle>
            <DialogDescription>{t("tickets.panel.description")}</DialogDescription>
          </DialogHeader>

          {error !== null ? (
            <p
              role="alert"
              className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
            >
              {t(TICKET_ERROR_MESSAGE_KEYS[error])}
            </p>
          ) : null}

          {tickets.length === 0 ? (
            <p className="rounded-card border border-border-subtle bg-surface-1 p-4 type-body text-muted-foreground">
              {t("tickets.panel.empty")}
            </p>
          ) : (
            <ul className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
              {tickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="flex flex-col gap-2 rounded-card border border-border-subtle bg-surface-1 p-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">{ticket.ticketName}</span>
                    <span className="type-body tabular-nums">
                      {formatFCFA(ticket.totalAmount)}
                    </span>
                  </div>

                  {/*
                    Transparence de la reprise : le caissier sait **de qui** il
                    reprend le ticket et **depuis quand** il est suspendu.
                  */}
                  <p className="type-caption text-muted-foreground">
                    {ticket.invoiceNo}
                    {" · "}
                    {t("tickets.panel.suspendedBy", {
                      name: ticket.cashierName,
                    })}
                    {" · "}
                    {formatShiftDateTime(
                      ticket.createdAt,
                      locale === "en" ? "en" : "fr",
                    )}
                    {" · "}
                    {t("tickets.panel.lineCount", { count: ticket.lineCount })}
                  </p>

                  {/*
                    Lignes du ticket suspendu, avec leur badge « Prix gros
                    appliqué » (`FCT-309`). L'indicateur est celui **figé** en
                    base (`SaleItem.isWholesale`, CDC v2.10) : il est jamais
                    reconstitué par comparaison de prix.
                  */}
                  {ticket.lines.length === 0 ? null : (
                    <ul className="flex flex-col gap-1 rounded-xl bg-muted/40 p-2">
                      {ticket.lines.map((line, index) => (
                        <li
                          key={`${line.productId}-${String(index)}`}
                          className="flex flex-col gap-1 type-caption"
                        >
                          <span className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="font-medium text-foreground">
                              {line.name}
                              {" × "}
                              {formatQuantityMilli(line.quantityMilli, locale)}
                            </span>
                            <span className="tabular-nums text-muted-foreground">
                              {formatFCFA(line.unitPrice)}
                            </span>
                          </span>

                          {line.isWholesale ? (
                            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-brand-emerald/15 px-2 py-0.5 font-semibold text-foreground">
                              {t("wholesale.badge", {
                                price: formatFCFA(line.unitPrice),
                              })}
                            </span>
                          ) : null}

                          {/*
                            Badge « Prix détail appliqué (autorisé) » —
                            `RG-008` (dernière clause), `CDC v2.13` : il
                            **remplace** le badge « Prix gros appliqué », et
                            nomme le **responsable** qui a validé la
                            dérogation. L'indicateur est celui **figé** en
                            base (`SaleItem.detailPriceAuthorized`) : il n'est
                            jamais reconstitué par comparaison de prix.
                          */}
                          {line.isDetailPriceAuthorized ? (
                            <span className="inline-flex w-fit flex-col items-start gap-0.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 font-semibold text-foreground">
                                {t("wholesale.detailPriceBadge", {
                                  price: formatFCFA(line.unitPrice),
                                })}
                              </span>

                              {line.detailPriceManagerName === null ||
                              line.detailPriceManagerName === undefined ? null : (
                                <span className="text-muted-foreground">
                                  {t("wholesale.detailPriceAuthorized", {
                                    manager: line.detailPriceManagerName,
                                  })}
                                </span>
                              )}
                            </span>
                          ) : null}

                          {/*
                            Annulation d'un article **déjà saisi** :
                            elle exige la validation du **PIN Manager** et
                            un **motif** (`RG-010`, `SEC-02`, `NFR-06`). Le
                            geste est proposé sur les tickets dont la
                            caisse est encore ouverte : au-delà, le serveur
                            refuse l'annulation.
                          */}
                          {ticket.resumable ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isBusy}
                              className="w-fit"
                              onClick={() => {
                                void handleCancelItem(ticket.id, line);
                              }}
                            >
                              {t("tickets.panel.cancelItem")}
                            </Button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}

                  {ticket.resumable ? null : (
                    <p className="type-caption font-medium text-destructive-text">
                      {t("tickets.panel.notResumable")}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => {
                        void handleResume(ticket);
                      }}
                    >
                      {t("tickets.panel.resume")}
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => {
                        setMergeSourceId((current) =>
                          current === ticket.id ? null : ticket.id,
                        );
                      }}
                    >
                      {t("tickets.panel.merge")}
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => {
                        setPendingDelete(ticket);
                      }}
                    >
                      {t("tickets.panel.delete")}
                    </Button>
                  </div>

                  {mergeSourceId === ticket.id ? (
                    <p className="type-caption font-medium text-foreground">
                      {t("tickets.panel.mergeHint")}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {/*
            Fusion : le premier ticket choisi est « conservé », le second est
            « fusionné puis supprimé ». L'ordre est donc **explicite** dans la
            confirmation.
          */}
          {mergeSourceId !== null ? (
            <div className="flex flex-col gap-2 rounded-card border border-border-subtle p-3">
              <p className="type-body font-medium">
                {t("tickets.panel.mergeSource")}
              </p>

              <ul className="flex flex-col gap-2">
                {tickets
                  .filter(
                    (ticket) =>
                      ticket.id !== mergeSourceId && ticket.resumable,
                  )
                  .map((ticket) => (
                    <li key={ticket.id}>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => {
                          void handleRequestMerge(mergeSourceId, ticket.id);
                        }}
                      >
                        {t("tickets.panel.mergeWith", {
                          name: ticket.ticketName,
                        })}
                      </Button>
                    </li>
                  ))}
              </ul>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMergeSourceId(null);
                }}
              >
                {t("tickets.panel.mergeCancel")}
              </Button>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                dismissError();
                onOpenChange(false);
              }}
            >
              {t("tickets.panel.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/*
        Confirmation de **fusion** : l'action est irréversible (le second
        ticket est supprimé), elle est donc confirmée explicitement — et
        **avec son récapitulatif**, calculé par le serveur.
      */}
      <Dialog
        open={pendingMerge !== null}
        onOpenChange={(next) => {
          if (!next) {
            setPendingMerge(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tickets.mergeConfirm.title")}</DialogTitle>
            <DialogDescription>
              {t("tickets.mergeConfirm.description")}
            </DialogDescription>
          </DialogHeader>

          {pendingMerge === null ? null : (
            <div className="flex flex-col gap-3">
              <p className="type-caption text-muted-foreground">
                {t("tickets.mergeConfirm.cumulative")}
              </p>

              <section className="flex flex-col gap-2">
                <h3 className="type-body font-semibold">
                  {t("tickets.mergeConfirm.resultingLines")}
                </h3>

                <ul className="flex flex-col gap-2 rounded-card border border-border-subtle p-3">
                  {pendingMerge.preview.lines.map((line) => (
                    <li
                      key={line.productId}
                      className="flex flex-col gap-1 type-body"
                    >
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

                      <span className="type-caption text-muted-foreground">
                        {t("tickets.mergeConfirm.lineTotal", {
                          total: formatFCFA(line.totalAmount),
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <dl className="flex flex-col gap-1 type-body">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {t("tickets.mergeConfirm.beforeTotal")}
                  </dt>
                  <dd className="tabular-nums">
                    {formatFCFA(pendingMerge.preview.combinedTotalAmount)}
                  </dd>
                </div>

                <div className="flex items-baseline justify-between gap-2 font-semibold">
                  <dt>{t("tickets.mergeConfirm.total")}</dt>
                  <dd className="tabular-nums">
                    {formatFCFA(pendingMerge.preview.totalAmount)}
                  </dd>
                </div>
              </dl>

              <p className="type-caption text-muted-foreground">
                {t("tickets.mergeConfirm.repricingNotice")}
              </p>

              {/*
                **Invariant de fusion** (correction `D2`) : le total fusionné ne
                peut pas dépasser la somme des deux tickets. L'aperçu — calculé
                par le serveur — **indique** le dépassement : le caissier voit
                alors que la fusion sera refusée, au lieu de valider un total
                impossible.
              */}
              {pendingMerge.preview.totalIncreaseDetected ? (
                <p
                  role="alert"
                  className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
                >
                  {t("tickets.mergeConfirm.totalIncrease", {
                    total: formatFCFA(pendingMerge.preview.totalAmount),
                    combined: formatFCFA(pendingMerge.preview.combinedTotalAmount),
                  })}
                </p>
              ) : null}
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setPendingMerge(null);
              }}
            >
              {t("tickets.mergeConfirm.cancel")}
            </Button>

            <Button
              disabled={isBusy}
              onClick={() => {
                void handleConfirmMerge();
              }}
            >
              {t("tickets.mergeConfirm.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/*
        Confirmation de **suppression** : l'action est irréversible, elle est
        donc confirmée explicitement. La suppression est **tracée** dans le
        journal d'audit (`AD-18.6`).
      */}
      <Dialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) {
            setPendingDelete(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tickets.deleteConfirm.title")}</DialogTitle>
            <DialogDescription>
              {t("tickets.deleteConfirm.description", {
                name: pendingDelete?.ticketName ?? "",
              })}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setPendingDelete(null);
              }}
            >
              {t("tickets.deleteConfirm.cancel")}
            </Button>

            <Button
              variant="destructive"
              disabled={isBusy}
              onClick={() => {
                void handleConfirmDelete();
              }}
            >
              {t("tickets.deleteConfirm.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
