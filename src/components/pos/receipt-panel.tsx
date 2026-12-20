"use client";

import { Clipboard, Copy, Download, Printer, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { RECEIPT_WIDTH_58MM } from "@/lib/pos-receipt";
import type { PosReceiptBundle } from "@/server/sales/receipt";
import {
  readPosReceiptAction,
  type PosReceiptErrorCode,
} from "@/server/sales/receipt-actions";

/**
 * Panneau du **reçu de vente** — `FCT-407`, `I18N-03`, `RG-029`, `§13.1`,
 * `§13.2`, `B10`, `B11`, `B12`, `B13`.
 *
 * ## Le reçu vient du **serveur** (`B10`)
 *
 * L'aperçu affiché, le flux ESC/POS téléchargé et le message WhatsApp sont
 * produits par le **même** service, à partir de la vente **écrite en base** :
 * le reçu affiché après la vente et le reçu **réimprimé** plus tard sont donc
 * **strictement identiques**.
 *
 * ## L'impression est **non bloquante** (`B13`, règle 9 de `§13.1`)
 *
 * L'impression passe par `window.print()` et une feuille de style
 * d'impression — le même mécanisme que le Rapport Z de `P3.5`. Un échec
 * d'impression **n'annule jamais** la vente : la vente est déjà écrite, et le
 * panneau se contente de l'annoncer.
 *
 * ## Aucun bouton n'est désactivé hors opération en cours
 *
 * Les actions ne sont neutralisées que **pendant** le chargement du reçu ou
 * une impression : chaque geste reste donc possible, et son issue est
 * annoncée dans une région `aria-live`.
 */

/**
 * Feuille de style d'impression — le reçu seul est imprimé.
 *
 * Le reçu est positionné en `fixed` : il n'est donc **pas** rogné par la
 * modale d'encaissement qui le contient, et il occupe toute la largeur de la
 * page imprimée. Le texte est forcé en **noir** : le thème sombre de
 * l'application ne doit pas produire un reçu blanc sur blanc.
 */
const RECEIPT_PRINT_STYLES = `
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
 * Clés de traduction des refus de lecture du reçu — `I18N-03`.
 */
const FAILURE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "not-found": "errors.notFound",
  unknown: "errors.unknown",
} as const satisfies Record<PosReceiptErrorCode, string>;

/**
 * Largeurs de papier proposées — `B9` (§13.1 : 58 mm et 80 mm).
 */
const RECEIPT_WIDTHS = [
  { columns: 42, label: "width58" },
  { columns: 48, label: "width80" },
] as const satisfies readonly {
  readonly columns: number;
  readonly label: string;
}[];

/**
 * Propriétés du {@link ReceiptPanel}.
 */
export interface ReceiptPanelProps {
  /** Vente dont le reçu est affiché. */
  readonly saleId: string;
}

/**
 * Affiche le **reçu** de la vente encaissée et ses actions.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau du reçu.
 */
export function ReceiptPanel({ saleId }: ReceiptPanelProps) {
  const t = useTranslations("pos.receipt");
  const [receipt, setReceipt] = useState<PosReceiptBundle | null>(null);
  const [failure, setFailure] = useState<PosReceiptErrorCode | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [columns, setColumns] = useState<number>(RECEIPT_WIDTH_58MM);

  useEffect(() => {
    let cancelled = false;

    setIsLoading(true);
    setFailure(null);

    void readPosReceiptAction(saleId, columns)
      .then((result) => {
        if (cancelled) {
          return;
        }

        setIsLoading(false);

        if (!result.ok) {
          setFailure(result.code);

          return;
        }

        if (result.receipt === null) {
          setFailure("not-found");

          return;
        }

        setReceipt(result.receipt);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }

        setIsLoading(false);
        setFailure("unknown");
      });

    return () => {
      cancelled = true;
    };
  }, [columns, saleId]);

  /**
   * Copie un texte dans le presse-papiers — `B12` (repli sans numéro).
   *
   * @param text Texte à copier.
   * @returns `true` si la copie a réussi.
   */
  const copyToClipboard = useCallback(async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);

      return true;
    } catch {
      return false;
    }
  }, []);

  /**
   * Imprime le reçu — `B11` (a), règle 9 de `§13.1` (non bloquant).
   */
  const print = useCallback((): void => {
    setStatus(null);

    try {
      window.print();
      setStatus(t("printDone"));
    } catch {
      setStatus(t("printFailed"));
    }
  }, [t]);

  /**
   * Partage le reçu **sans lien** — `B12`.
   *
   * Sans numéro exploitable (ni client, ni boutique), le message est
   * **copié** dans le presse-papiers : le caissier peut alors le coller dans
   * WhatsApp — c'est le repli prévu par l'architecte.
   */
  const shareWithoutNumber = useCallback((): void => {
    if (receipt === null) {
      return;
    }

    void copyToClipboard(receipt.whatsappMessage ?? receipt.text).then(
      (copied): void => {
        setStatus(copied ? t("whatsappUnavailable") : t("copyFailed"));
      },
    );
  }, [copyToClipboard, receipt, t]);

  /**
   * Copie le reçu dans le presse-papiers.
   */
  const copy = useCallback((): void => {
    if (receipt === null) {
      return;
    }

    void copyToClipboard(receipt.text).then((copied): void => {
      setStatus(copied ? t("copyDone") : t("copyFailed"));
    });
  }, [copyToClipboard, receipt, t]);

  /**
   * Décode le flux ESC/POS servi par le serveur (base64) en **octets**.
   *
   * @param base64 Flux encodé en base64.
   * @returns Les octets du flux.
   */
  const decodeEscPos = useCallback((base64: string): Uint8Array => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);

    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }

    return bytes;
  }, []);

  /**
   * Télécharge le **flux ESC/POS** — `B11` (b).
   *
   * Le fichier est le flux binaire **exactement** produit par le serveur :
   * il est prêt à être consommé par une imprimante thermique.
   */
  const download = useCallback((): void => {
    if (receipt === null) {
      return;
    }

    try {
      const bytes = decodeEscPos(receipt.escPosBase64);
      const blob = new Blob([bytes], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `${receipt.invoiceNo}.bin`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatus(t("downloadDone"));
    } catch {
      setStatus(t("downloadFailed"));
    }
  }, [decodeEscPos, receipt, t]);

  /**
   * Copie le **flux ESC/POS** dans le presse-papiers — `B11` (b).
   *
   * ## Le presse-papiers peut refuser les données **binaires**
   *
   * L'API `Clipboard` n'accepte les données binaires que sur les
   * navigateurs qui les supportent : le repli est alors la copie du flux
   * **encodé en base64**, annoncée comme telle — le caissier n'est jamais
   * trompé sur le contenu du presse-papiers.
   */
  const copyStream = useCallback((): void => {
    if (receipt === null) {
      return;
    }

    try {
      const bytes = decodeEscPos(receipt.escPosBase64);
      const blob = new Blob([bytes], { type: "application/octet-stream" });

      void navigator.clipboard
        .write([new ClipboardItem({ "application/octet-stream": blob })])
        .then(
          (): void => {
            setStatus(t("copyStreamDone"));
          },
          (): void => {
            void copyToClipboard(receipt.escPosBase64).then((copied): void => {
              setStatus(copied ? t("copyStreamBase64") : t("copyStreamFailed"));
            });
          },
        );
    } catch {
      setStatus(t("copyStreamFailed"));
    }
  }, [copyToClipboard, decodeEscPos, receipt, t]);

  if (failure !== null) {
    return (
      <p className="rounded-control bg-surface-2 px-4 py-3 type-body">
        {t(FAILURE_KEYS[failure])}
      </p>
    );
  }

  if (isLoading) {
    return (
      <p className="rounded-control bg-surface-2 px-4 py-3 type-body">
        {t("loading")}
      </p>
    );
  }

  if (receipt === null) {
    return (
      <p className="rounded-control bg-surface-2 px-4 py-3 type-body">
        {t("unavailable")}
      </p>
    );
  }

  return (
    <section aria-label={t("title")} className="flex w-full flex-col gap-3">
      <style>{RECEIPT_PRINT_STYLES}</style>

      <div className="flex items-center justify-between gap-2">
        <h4 className="type-body font-semibold">{t("preview")}</h4>

        {/*
          La **largeur du papier** est choisie par le caissier (`B9`) : le
          reçu est relu en base à la largeur demandée — le texte affiché, le
          flux ESC/POS et le message WhatsApp restent donc **identiques**
          entre eux.
        */}
        <div
          aria-label={t("widthLabel")}
          className="flex items-center gap-1"
          role="group"
        >
          {RECEIPT_WIDTHS.map((width) => (
            <Button
              key={width.columns}
              aria-pressed={columns === width.columns}
              onClick={(): void => {
                setStatus(null);
                setColumns(width.columns);
              }}
              size="sm"
              variant={columns === width.columns ? "default" : "outline"}
            >
              {t(width.label)}
            </Button>
          ))}
        </div>
      </div>

      {/*
        L'aperçu est le **texte du reçu** — celui qui est imprimé et celui qui
        est partagé : il n'est **jamais** recomposé par l'interface.
      */}
      <pre
        aria-label={t("previewLabel", { columns })}
        className="kwame-receipt-print overflow-x-auto rounded-control bg-surface-1 p-3 font-mono text-[10px] leading-tight"
      >
        {receipt.text}
      </pre>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={print}>
          <Printer aria-hidden="true" />
          {t("print")}
        </Button>

        {receipt.whatsappUrl === null ? (
          <Button variant="secondary" onClick={shareWithoutNumber}>
            <Share2 aria-hidden="true" />
            {t("whatsapp")}
          </Button>
        ) : (
          <Button asChild variant="secondary">
            <a
              href={receipt.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(): void => {
                setStatus(t("whatsappOpened"));
              }}
            >
              <Share2 aria-hidden="true" />
              {t("whatsapp")}
            </a>
          </Button>
        )}

        <Button variant="secondary" onClick={download}>
          <Download aria-hidden="true" />
          {t("download")}
        </Button>

        <Button variant="secondary" onClick={copyStream}>
          <Clipboard aria-hidden="true" />
          {t("copyStream")}
        </Button>

        <Button variant="secondary" onClick={copy}>
          <Copy aria-hidden="true" />
          {t("copy")}
        </Button>
      </div>

      <p aria-live="polite" className="min-h-5 type-caption text-muted-foreground">
        {status === null ? t("hint") : status}
      </p>
    </section>
  );
}
