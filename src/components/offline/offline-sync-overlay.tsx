"use client";

import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { useOptionalOfflineSync } from "@/components/offline/offline-sync-provider";
import { formatFCFA } from "@/lib/format";

/**
 * Écran de **synchronisation** des ventes hors-ligne — `FCT-903`, `D5`, `D6`,
 * `D15`.
 *
 * ## L'**écart** est **explicitement** rapporté au caissier (`D5`)
 *
 * Une vente enregistrée **partiellement** — une ligne refusée parce que le
 * stock a été modifié pendant la coupure — laisse le caissier avec de
 * l'argent encaissé pour un article qui n'a pas été vendu. L'écart est donc
 * **chiffré** et **affiché** : il n'est jamais absorbé en silence.
 *
 * ## L'information ne dépend **pas** de la couleur (`NFR-07`)
 *
 * Chaque état porte son **libellé** et son **signe** : la couleur ne fait
 * que redoubler l'information.
 *
 * ## Les refus sont **nommés**
 *
 * Une vente refusée par le serveur n'est **plus rejouée** (`D6`) : le
 * caissier doit donc savoir **pourquoi**, et la raison est affichée.
 *
 * ## Le design system — `CDC v2.32` § 4.3
 *
 * L'écran est un **dialogue** : rayon `rounded-dialog` (20 px), plan
 * `surface-raised`, bordure `border-border-subtle`, élévation `shadow-elev-3`
 * — les mêmes valeurs que la primitive `Dialog`. Le voile porte le jeton
 * `overlay` (et non un `black/60` figé). Les **états** portent les jetons
 * de rôle `warning` (rejouables) et `destructive` (refusés) ; les **écarts**
 * sont rendus dans des blocs de rayon `rounded-card`, et les **montants**
 * portent la classe `text-amount` (chiffres tabulaires, `UI-04`).
 */

/**
 * Clés de traduction des motifs de refus — `FCT-903`, `D15`.
 *
 * Un motif **inconnu** est traduit par le motif générique : l'information
 * reste donc **lisible** par le caissier, et n'est jamais un code brut.
 */
const REASON_KEYS = {
  "shift-outside-window": "sync.reasons.shift-outside-window",
  "stock-conflict": "sync.reasons.stock-conflict",
  "credit-not-allowed-offline": "sync.reasons.credit-not-allowed-offline",
  "payment-not-allowed-offline": "sync.reasons.payment-not-allowed-offline",
  "invalid-local-id": "sync.reasons.invalid-local-id",
  "invalid-sold-at": "sync.reasons.invalid-sold-at",
  "server-refused": "sync.reasons.server-refused",
  "network-error": "sync.reasons.network-error",
  "sale-conflict": "sync.reasons.sale-conflict",
  "shift-closed": "sync.reasons.shift-closed",
  unknown: "sync.reasons.unknown",
} as const;

/**
 * Clé de traduction d'un motif de refus — `FCT-903`, `D15`.
 */
type ReasonMessageKey = (typeof REASON_KEYS)[keyof typeof REASON_KEYS];

/**
 * Résout la clé de traduction d'un motif de refus — `FCT-903`, `D15`.
 *
 * Un motif **inconnu** est traduit par le motif générique : le caissier ne
 * lit donc jamais un code brut.
 *
 * @param reason Motif du refus.
 * @returns La clé de traduction.
 */
function reasonMessageKey(reason: string): ReasonMessageKey {
  const known = (REASON_KEYS as Readonly<Record<string, ReasonMessageKey>>)[
    reason
  ];

  return known ?? REASON_KEYS.unknown;
}

/**
 * Écran de synchronisation — `FCT-903`, `D5`.
 *
 * @returns L'écran, ou `null` s'il n'y a rien à rapporter.
 */
export function OfflineSyncOverlay() {
  const t = useTranslations("offline");
  const sync = useOptionalOfflineSync();

  const report = sync?.report ?? null;

  const hasSomethingToSay = useMemo(
    (): boolean =>
      report !== null &&
      (report.differences.length > 0 ||
        report.conflictDetails.length > 0 ||
        report.retryable > 0),
    [report],
  );

  if (sync === null || report === null || !hasSomethingToSay) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-overlay backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("sync.title")}
        className="relative z-10 flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg flex-col gap-3 overflow-y-auto rounded-dialog border border-border-subtle bg-surface-raised p-5 shadow-elev-3"
      >
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-3 top-3"
          aria-label={t("sync.close")}
          onClick={sync.dismiss}
        >
          <X aria-hidden="true" />
        </Button>

        <header className="flex flex-col gap-1 pr-10">
          <h3 className="type-title break-words text-foreground">
            {t("sync.title")}
          </h3>

          <p className="type-body text-muted-foreground">
            {t("sync.summary", {
              synced: report.synced,
              partial: report.partial,
              conflicts: report.conflicts,
            })}
          </p>
        </header>

        {report.retryable > 0 ? (
          <p
            role="status"
            className="rounded-control bg-warning-subtle px-4 py-3 type-body font-medium text-warning"
          >
            {t("sync.retryable", { count: report.retryable })}
          </p>
        ) : null}

        {report.differences.map((difference) => (
          <section
            key={difference.localId}
            className="flex flex-col gap-2 rounded-card border border-border-subtle px-4 py-3"
          >
            <p className="flex items-center gap-2 type-heading text-foreground">
              {difference.refusedLines.length > 0 ? (
                <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
              ) : (
                <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
              )}

              {difference.refusedLines.length > 0
                ? t("sync.refusedTitle", {
                    count: difference.refusedLines.length,
                  })
                : t("sync.priceTitle")}
            </p>

            <p className="type-caption text-amount text-muted-foreground">
              {t("sync.offlineAmount", {
                amount: formatFCFA(difference.offlineAmount),
              })}
            </p>

            <p className="type-caption text-amount text-muted-foreground">
              {t("sync.recordedAmount", {
                amount: formatFCFA(difference.recordedAmount),
              })}
            </p>

            <p className="type-body text-amount font-semibold">
              {difference.differenceAmount.startsWith("-")
                ? t("sync.collectDue", {
                    amount: formatFCFA(
                      difference.differenceAmount.replace("-", ""),
                    ),
                  })
                : t("sync.refundDue", {
                    amount: formatFCFA(difference.differenceAmount),
                  })}
            </p>

            <ul className="flex flex-col gap-1 type-caption text-amount text-muted-foreground">
              {difference.refusedLines.map((line) => (
                <li key={`${difference.localId}-${line.productId}`}>
                  {t("sync.refusedLine", {
                    name: line.productName,
                    amount: formatFCFA(line.totalAmount),
                  })}
                </li>
              ))}
            </ul>

            {difference.invoiceNo === null ? null : (
              <p className="type-caption text-muted-foreground">
                {t("sync.invoiceNo", { invoiceNo: difference.invoiceNo })}
              </p>
            )}
          </section>
        ))}

        {report.conflictDetails.map((conflict) => (
          <p
            key={conflict.localId}
            role="alert"
            className="rounded-control bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
          >
            {t("sync.conflict", {
              reason: t(reasonMessageKey(conflict.reason)),
            })}
          </p>
        ))}

        <Button
          variant="accent"
          className="w-full"
          onClick={sync.dismiss}
        >
          {t("sync.closeAction")}
        </Button>
      </div>
    </div>
  );
}
