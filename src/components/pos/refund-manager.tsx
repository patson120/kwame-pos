"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { SubmitEvent } from "react";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  formatRefundCents,
  parseRefundCents,
  type RefundableSaleView,
  type RefundErrorCode,
} from "@/lib/pos-refund";
import { refundSaleAction } from "@/server/sales/refund-actions";

import { usePinManager } from "./pin-manager-provider";

/**
 * Écran de **remboursement** d'une vente — `FCT-408`, `SEC-02`, `NFR-06`,
 * `NFR-07` (sous-lot `P3.8c`).
 *
 * ## Le parcours
 *
 * 1. le caissier **recherche** la vente (reçu, nom ou téléphone du client) ;
 * 2. il clique sur « Rembourser » : la modale s'ouvre ;
 * 3. il saisit le **motif** et la **péremption** du lot de restitution de
 *    chaque article réintégré ;
 * 4. il **confirme** : la validation du **PIN Manager** (portée `REFUND`,
 *    **liée à la vente**) est demandée — elle est **superposée**, sans
 *    quitter l'écran (`SEC-02`) ;
 * 5. le serveur écrit, en **une seule** transaction, tout le remboursement
 *    (`RG-001`).
 *
 * ## Aucun **reçu** imprimable ici (`P3.8c`)
 *
 * Le reçu de remboursement relève de `P4.2` (`FCT-704`) : l'écran se
 * limite donc à un **récapitulatif** de ce qui a été restitué.
 *
 * ## Le **motif** et le **PIN** ne sont jamais journalisés (`NFR-06`)
 *
 * Le motif saisi ici est **pré-repris** dans la modale du PIN Manager, qui
 * le **scelle** dans la signature du jeton (`E1`) ; le PIN transite par un
 * champ caché et n'est **jamais** renvoyé par une réponse.
 */

/**
 * Clés de traduction des refus du remboursement — `I18N-03`.
 *
 * Le mapping est **explicite** : aucune clé n'est construite dynamiquement,
 * et une clé manquante serait une erreur de compilation.
 */
const ERROR_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "sale-not-found": "errors.sale-not-found",
  "sale-not-refundable": "errors.sale-not-refundable",
  "sale-already-refunded": "errors.sale-already-refunded",
  "shift-closed": "errors.shift-closed",
  "reason-required": "errors.reason-required",
  "expiration-date-required": "errors.expiration-date-required",
  "invalid-expiration-date": "errors.invalid-expiration-date",
  "stock-unavailable": "errors.stock-unavailable",
  "manager-authorization-invalid": "errors.manager-authorization-invalid",
  "insufficient-momo-float": "errors.insufficient-momo-float",
  "insufficient-orange-float": "errors.insufficient-orange-float",
  "refund-conflict": "errors.refund-conflict",
  unknown: "errors.unknown",
} as const satisfies Record<RefundErrorCode, string>;

/** Propriétés du {@link RefundManager}. */
export interface RefundManagerProps {
  /** Ventes remboursables lues par le serveur. */
  readonly sales: readonly RefundableSaleView[];
  /** Recherche courante (`null` si aucune). */
  readonly query: string | null;
  /** Nom du tiroir de sortie (`null` si aucun shift n'est ouvert). */
  readonly registerName: string | null;
  /** Ouverture du tiroir de sortie (ISO 8601, `null` si aucun). */
  readonly shiftOpenedAt: string | null;
}

/**
 * Répartit les paiements d'une vente par mode — récapitulatif **affiché**.
 *
 * Les montants sont manipulés en **centimes entiers** (`RG-014`) : aucun
 * flottant n'est traversé.
 *
 * @param sale Vente lue.
 * @returns Les montants par mode, en centimes.
 */
function breakdownByMethod(sale: RefundableSaleView): {
  readonly cash: number;
  readonly momo: number;
  readonly orange: number;
  readonly credit: number;
} {
  let cash = 0;
  let momo = 0;
  let orange = 0;
  let credit = 0;

  for (const payment of sale.payments) {
    const amount = parseRefundCents(payment.amount) ?? 0;

    switch (payment.method) {
      case "CASH":
        cash += amount;
        break;
      case "MOMO":
        momo += amount;
        break;
      case "ORANGE_MONEY":
        orange += amount;
        break;
      case "CREDIT":
        credit += amount;
        break;
      default:
        break;
    }
  }

  return { cash, momo, orange, credit };
}

/**
 * Écran de remboursement.
 *
 * @param props Propriétés de l'écran.
 * @returns L'écran.
 */
export function RefundManager({
  sales,
  query,
  registerName,
  shiftOpenedAt,
}: RefundManagerProps) {
  const t = useTranslations("refunds");
  const locale = useLocale();
  const router = useRouter();
  const { requestAuthorization } = usePinManager();

  const [search, setSearch] = useState(query ?? "");
  const [selected, setSelected] = useState<RefundableSaleView | null>(null);
  const [reason, setReason] = useState("");
  const [expirations, setExpirations] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const language = locale === "en" ? "en" : "fr";

  const recap = useMemo(
    () => (selected === null ? null : breakdownByMethod(selected)),
    [selected],
  );

  const trackedLines = useMemo(
    () =>
      selected === null
        ? []
        : selected.lines.filter((line) => line.trackStock),
    [selected],
  );

  /**
   * Applique la recherche courante.
   *
   * @param event Événement de soumission du formulaire.
   */
  function applySearch(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();

    const trimmed = search.trim();
    const params = new URLSearchParams();

    if (trimmed.length > 0) {
      params.set("q", trimmed);
    }

    const queryString = params.toString();

    router.push(
      queryString.length === 0 ? "/pos/refunds" : `/pos/refunds?${queryString}`,
    );
  }

  /**
   * Ouvre la modale de remboursement d'une vente.
   *
   * @param sale Vente visée.
   */
  function openRefund(sale: RefundableSaleView): void {
    setSelected(sale);
    setReason("");
    setExpirations({});
    setError(null);
  }

  /**
   * Ferme la modale de remboursement.
   */
  function closeRefund(): void {
    if (isBusy) {
      return;
    }

    setSelected(null);
  }

  /**
   * Demande la validation du responsable, puis demande le remboursement.
   */
  async function confirmRefund(): Promise<void> {
    if (selected === null || isBusy) {
      return;
    }

    setIsBusy(true);
    setError(null);

    const sale = selected;

    const grant = await requestAuthorization(
      "REFUND",
      t("dialog.pinContext", {
        invoiceNo: sale.invoiceNo,
        total: formatFCFA(sale.totalAmount),
      }),
      null,
      { saleId: sale.id },
      reason,
    );

    if (grant === null) {
      setIsBusy(false);

      return;
    }

    const result = await refundSaleAction({
      saleId: sale.id,
      reason: grant.reason,
      token: grant.token,
      restockExpirations: trackedLines.map((line) => ({
        productId: line.productId,
        expirationDate: expirations[line.productId] ?? "",
      })),
    });

    setIsBusy(false);

    if (!result.ok) {
      setError(
        result.code === null
          ? t(ERROR_KEYS.unknown)
          : t(ERROR_KEYS[result.code]),
      );

      return;
    }

    setSelected(null);
    setSuccess(t("state.done", { invoiceNo: sale.invoiceNo }));
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("searchLabel")}</CardTitle>
        </CardHeader>

        <CardContent>
          <form
            className="flex flex-col gap-3 sm:flex-row"
            onSubmit={applySearch}
          >
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="refund-search">{t("searchLabel")}</Label>
              <Input
                id="refund-search"
                autoComplete="off"
                aria-describedby="refund-search-hint"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
              />
              <p id="refund-search-hint" className="text-xs text-muted-foreground">
                {t("searchPlaceholder")}
              </p>
            </div>

            <div className="flex items-end gap-2">
              <Button type="submit">{t("search")}</Button>

              {query === null ? null : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                    router.push("/pos/refunds");
                  }}
                >
                  {t("clear")}
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {registerName === null ? (
        <p
          role="status"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
        >
          {t("noShift")}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("shiftOpen", {
            register: registerName,
            date:
              shiftOpenedAt === null
                ? ""
                : new Intl.DateTimeFormat(
                    language === "en" ? "en-GB" : "fr-FR",
                    { dateStyle: "short", timeStyle: "short" },
                  ).format(new Date(shiftOpenedAt)),
          })}
        </p>
      )}

      {/*
        L'état du geste est **annoncé** (`aria-live`) : le caissier sait ce
        qui vient de se passer, sans avoir à surveiller l'écran (`NFR-07`).
      */}
      <p aria-live="polite" className="text-sm font-medium">
        {success ?? ""}
      </p>

      <Card>
        <CardHeader>
          <CardTitle>{t("listTitle")}</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {sales.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {sales.map((sale) => (
                <li
                  key={sale.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3"
                >
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-sm font-semibold">
                      {sale.invoiceNo}
                    </span>

                    <span className="text-xs text-muted-foreground">
                      {sale.customerName === null
                        ? t("noCustomer")
                        : `${sale.customerName} · ${sale.customerPhone ?? ""}`}
                    </span>

                    <Badge variant="secondary">{sale.paymentMethod}</Badge>
                  </div>

                  <div className="flex items-center gap-3">
                    <Amount value={sale.totalAmount} className="font-semibold" />

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        openRefund(sale);
                      }}
                    >
                      {t("refund")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) {
            closeRefund();
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("dialog.title", {
                invoiceNo: selected?.invoiceNo ?? "",
              })}
            </DialogTitle>
            <DialogDescription>{t("subtitle")}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="refund-reason">{t("dialog.reason")}</Label>
              <Input
                id="refund-reason"
                value={reason}
                maxLength={240}
                onChange={(event) => {
                  setReason(event.target.value);
                }}
              />
              <p className="text-xs text-muted-foreground">
                {t("dialog.reasonHint")}
              </p>
            </div>

            {trackedLines.length === 0 ? null : (
              <div className="flex flex-col gap-3">
                <p className="text-sm font-semibold">
                  {t("dialog.expiration")}
                </p>

                <p className="text-xs text-muted-foreground">
                  {t("dialog.expirationHint")}
                </p>

                {trackedLines.map((line) => (
                  <div
                    key={line.productId}
                    className="flex flex-col gap-2"
                  >
                    <Label htmlFor={`expiration-${line.productId}`}>
                      {line.name}
                    </Label>
                    <Input
                      id={`expiration-${line.productId}`}
                      type="date"
                      value={expirations[line.productId] ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;

                        setExpirations((current) => ({
                          ...current,
                          [line.productId]: value,
                        }));
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
              <p className="text-sm font-semibold">{t("dialog.recapTitle")}</p>

              <RecapRow
                label={t("dialog.cash")}
                value={formatRefundCents(recap?.cash ?? 0)}
              />

              <RecapRow
                label={t("dialog.momo")}
                value={formatRefundCents(recap?.momo ?? 0)}
              />

              <RecapRow
                label={t("dialog.orangeMoney")}
                value={formatRefundCents(recap?.orange ?? 0)}
              />

              <RecapRow
                label={t("dialog.credit")}
                value={formatRefundCents(recap?.credit ?? 0)}
              />

              <RecapRow
                label={t("dialog.points")}
                value={String(selected?.loyaltyPointsEarned ?? 0)}
              />

              <RecapRow
                label={t("dialog.stock")}
                value={String(trackedLines.length)}
              />

              {selected?.hasDebt === true ? (
                <p className="text-xs text-muted-foreground">
                  {t("dialog.debt")}
                </p>
              ) : null}
            </div>

            {error === null ? null : (
              <p
                role="alert"
                className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
              >
                {error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => {
                closeRefund();
              }}
            >
              {t("dialog.cancel")}
            </Button>

            <Button
              type="button"
              disabled={isBusy}
              onClick={() => {
                void confirmRefund();
              }}
            >
              {t("dialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Propriétés du {@link RecapRow}. */
interface RecapRowProps {
  /** Libellé de la ligne. */
  readonly label: string;
  /** Valeur affichée. */
  readonly value: string;
}

/**
 * Ligne « libellé — montant » du récapitulatif.
 *
 * @param props Propriétés de la ligne.
 * @returns La ligne.
 */
function RecapRow({ label, value }: RecapRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <Amount value={value} />
    </div>
  );
}
