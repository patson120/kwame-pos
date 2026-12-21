"use client";

import { Download, Printer, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { usePosPayment } from "@/components/pos/pos-payment-provider";
import { getOfflineStore } from "@/lib/offline/offline-database";
import { renderOfflineReceipt } from "@/lib/offline/offline-receipt";
import { OFFLINE_META_SHOP } from "@/lib/offline/offline-schema";
import { readOfflineMetaValue } from "@/lib/offline/offline-store";
import type { OfflineShopInfo } from "@/lib/offline/offline-types";
import { formatQuantityMilli } from "@/lib/pos-cart";
import type { ReceiptLabels } from "@/lib/pos-receipt";

/**
 * Écran de confirmation d'une vente **hors ligne** — `D9`, `D13`, `D12`.
 *
 * ## Le message est **explicite**
 *
 * La vente a été **écrite sur le poste** : aucune écriture serveur n'a été
 * produite. Le caissier doit donc le savoir — l'écran l'annonce en toutes
 * lettres, avec le nombre de ventes en attente.
 *
 * ## Le reçu est composé par le **même code** que le reçu serveur (`D13`)
 *
 * Le texte affiché et le flux ESC/POS downloadable proviennent du module
 * **pur** `src/lib/pos-receipt.ts` : le format `§13.1` (42 colonnes) est
 * donc **identique** au reçu serveur, sans aucune réimplémentation.
 *
 * ## L'écran est **au-dessus** de la modale d'encaissement
 *
 * La vente est validée **depuis** la modale : la confirmation est donc
 * superposée à celle-ci, pour que le caissier la voie sans avoir à refermer
 * la modale d'abord.
 *
 * ## Le design system — `CDC v2.32` § 4.3
 *
 * L'écran est un **dialogue** : rayon `rounded-dialog` (20 px), plan
 * `surface-raised`, bordure `border-border-subtle`, élévation `shadow-elev-3`
 * — les mêmes valeurs que la primitive `Dialog`. Le voile porte le jeton
 * `overlay` (et non un `black/60` figé), les titres portent le rôle
 * `type-title`, les messages le rôle `type-body`, les mentions le rôle
 * `type-caption`. Les **montants** ne sont pas affichés ici : seul le reçu
 * thermique les porte (format `§ 13.1` du CDC, `text-[10px]` **hors
 * échelle** — voir `docs/DESIGN_AUDIT.md` § 13.4.1, `R2`).
 */

/**
 * Feuille de style d'impression — le reçu seul est imprimé.
 *
 * Le mécanisme est celui du reçu serveur (`B13`) : le reçu est positionné
 * en `fixed`, et le texte est forcé en **noir**.
 */
const OFFLINE_RECEIPT_PRINT_STYLES = `
@media print {
  body * {
    visibility: hidden !important;
  }

  .kwame-receipt-print,
  .kwame-receipt-print * {
    visibility: visible !important;
  }

  .kwame-receipt-print {
    position: fixed !important;
    left: 0 !important;
    top: 0 !important;
    width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    background: #ffffff !important;
    color: #000000 !important;
  }
}
`;

/**
 * Clés de traduction des refus **hors ligne** — `D12`, `D11`, `RG-011`.
 */
const REFUSAL_KEYS = {
  "empty-cart": "errors.emptyCart",
  "no-payment": "errors.noPayment",
  "payment-incomplete": "errors.paymentIncomplete",
  "credit-not-allowed-offline": "errors.creditNotAllowedOffline",
  "payment-not-allowed-offline": "errors.paymentNotAllowedOffline",
  "stock-unavailable": "errors.stockUnavailable",
  "loyalty-not-allowed-offline": "errors.loyaltyNotAllowedOffline",
  unknown: "errors.unknown",
} as const satisfies Record<string, string>;

/**
 * Écran de confirmation hors ligne — `D9`, `D13`.
 *
 * @returns L'écran, ou `null` s'il n'y a ni vente hors ligne ni refus.
 */
export function OfflineSaleOverlay() {
  const t = useTranslations("offline");
  const tReceipt = useTranslations("receipt");
  const locale = useLocale();
  const payment = usePosPayment();
  const [shop, setShop] = useState<OfflineShopInfo | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const sale = payment.offlineSale;
  const refusal = payment.offlineError;

  /*
   * Les paramètres de la boutique sont lus dans la base locale : ils ont
   * été téléchargés avec le catalogue (`D4`). Sans eux, le reçu local
   * porte simplement le nom de l'application.
   */
  useEffect(() => {
    if (sale === null) {
      return;
    }

    let cancelled = false;

    void getOfflineStore()
      .then((store) => readOfflineMetaValue<OfflineShopInfo>(store, OFFLINE_META_SHOP))
      .then((info) => {
        if (cancelled) {
          return;
        }

        setShop(info);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [sale]);

  /**
   * Compose la ligne de boutique du reçu — `B8`.
   *
   * @param info Paramètres de la boutique.
   * @returns La ligne, ou `null` si la boutique n'a ni quartier ni téléphone.
   */
  const buildShopLine = useCallback(
    (info: OfflineShopInfo | null): string | null => {
      if (info === null) {
        return null;
      }

      const area = (info.shopArea ?? "").trim();
      const phone = (info.shopPhone ?? "").trim();

      if (area.length > 0 && phone.length > 0) {
        return tReceipt("shopLine", { area, phone });
      }

      if (phone.length > 0) {
        return tReceipt("shopPhoneLine", { phone });
      }

      if (area.length > 0) {
        return area;
      }

      return null;
    },
    [tReceipt],
  );

  const labels = useMemo(
    (): ReceiptLabels => ({
      appName: tReceipt("appName"),
      shopLine: buildShopLine(shop),
      ticket: tReceipt("ticket"),
      date: tReceipt("date"),
      cashier: tReceipt("cashier"),
      subtotal: tReceipt("subtotal"),
      discount: tReceipt("discount"),
      total: tReceipt("total"),
      payment: tReceipt("payment"),
      change: tReceipt("change"),
      loyalty: tReceipt("loyalty"),
      loyaltyRedeemed: tReceipt("loyaltyRedeemed"),
      loyaltyPointsUnit: tReceipt("loyaltyPointsUnit"),
      loyaltyTotal: null,
      wholesalePrice: tReceipt("wholesalePrice"),
      detailPrice: tReceipt("detailPrice"),
      creditMarker: tReceipt("creditMarker"),
      footer: tReceipt("footer"),
      cashMode: tReceipt("modes.cash"),
      momoMode: tReceipt("modes.momo"),
      orangeMode: tReceipt("modes.orange"),
      creditMode: tReceipt("modes.credit"),
    }),
    [buildShopLine, shop, tReceipt],
  );

  const receipt = useMemo(() => {
    if (sale === null) {
      return null;
    }

    return renderOfflineReceipt({
      sale,
      labels,
      shop: shop ?? { shopName: null, shopArea: null, shopPhone: null },
      formatQuantity: (quantityMilli: number): string =>
        formatQuantityMilli(quantityMilli, locale),
    });
  }, [labels, locale, sale, shop]);

  /**
   * Imprime le reçu local — `B13` (non bloquant).
   */
  const print = useCallback((): void => {
    setStatus(null);

    try {
      window.print();
      setStatus(t("sale.printDone"));
    } catch {
      setStatus(t("sale.printFailed"));
    }
  }, [t]);

  /**
   * Télécharge le flux **ESC/POS** du reçu local — `B11` (b).
   */
  const download = useCallback((): void => {
    if (receipt === null || sale === null) {
      return;
    }

    try {
      const blob = new Blob([receipt.escPos], {
        type: "application/octet-stream",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `${sale.invoiceNo}.bin`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatus(t("sale.downloadDone"));
    } catch {
      setStatus(t("sale.downloadFailed"));
    }
  }, [receipt, sale, t]);

  if (sale === null && refusal === null) {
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
        aria-label={t("sale.title")}
        className="relative z-10 flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg flex-col gap-3 overflow-y-auto rounded-dialog border border-border-subtle bg-surface-raised p-5 shadow-elev-3"
      >
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-3 top-3"
          aria-label={t("sale.close")}
          onClick={() => {
            payment.dismissOfflineSale();
            payment.dismissOfflineError();
          }}
        >
          <X aria-hidden="true" />
        </Button>

        {refusal === null ? null : (
          <p
            role="alert"
            className="rounded-control bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
          >
            {t(REFUSAL_KEYS[refusal])}
          </p>
        )}

        {sale === null ? null : (
          <>
            <header className="flex flex-col gap-1 pr-10">
              <h3 className="type-title break-words text-foreground">
                {t("sale.title")}
              </h3>

              <p className="type-body text-muted-foreground">
                {t("sale.message")}
              </p>

              <p className="type-caption text-muted-foreground">
                {t("sale.invoiceNo", { invoiceNo: sale.invoiceNo })}
              </p>
            </header>

            <pre
              aria-label={t("receipt.title")}
              className="kwame-receipt-print overflow-x-auto rounded-control border border-border-subtle bg-surface-1 p-3 font-mono text-[10px] leading-tight shadow-elev-1"
            >
              {receipt === null ? "" : receipt.text}
            </pre>

            <style>{OFFLINE_RECEIPT_PRINT_STYLES}</style>

            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={print}>
                <Printer aria-hidden="true" />
                {t("sale.print")}
              </Button>

              <Button variant="secondary" onClick={download}>
                <Download aria-hidden="true" />
                {t("sale.download")}
              </Button>
            </div>

            <p
              aria-live="polite"
              className="min-h-5 type-caption text-muted-foreground"
            >
              {status === null ? t("sale.hint") : status}
            </p>
          </>
        )}

        <Button
          variant="accent"
          className="w-full"
          onClick={() => {
            payment.dismissOfflineSale();
            payment.dismissOfflineError();
          }}
        >
          {t("sale.closeAction")}
        </Button>
      </div>
    </div>
  );
}
