"use client";

import { useLocale, useTranslations } from "next-intl";
import type { CSSProperties } from "react";

import { Amount } from "@/components/ui/amount";
import { Button } from "@/components/ui/button";
import { formatFCFA } from "@/lib/format";
import { formatQuantityMilli } from "@/lib/pos-cart";
import type { SalePaymentMethod, ValidatedSaleData } from "@/lib/pos-sale";
import { formatShiftDateTime } from "@/lib/pos-shift";

import { ReceiptPanel } from "./receipt-panel";

/**
 * Écran de **succès** d'une vente encaissée — `FCT-406` (volet validation),
 * `FCT-310`, `RG-001`, `RG-025`.
 *
 * ## Le « Cha-Ching » est une animation **CSS 3D** (`CTX-08`)
 *
 * Une **pièce** qui bascule sur elle-même et des **confettis** qui tombent :
 * l'animation est écrite en CSS pur, dans une feuille `<style>` **locale** au
 * composant. Il n'y a **aucune** dépendance 3D (Three.js, WebGL) ni
 * **aucune** bibliothèque d'animation : le budget de rendu du terminal reste
 * celui de la grille (`CTX-08`, 60 FPS).
 *
 * ## L'animation est **non bloquante** et respecte le mouvement réduit
 *
 * L'écran de succès s'affiche **après** l'écriture de la vente : il ne
 * bloque jamais la saisie (`A9`). Il respecte enfin la préférence système
 * `prefers-reduced-motion` : l'animation est alors **supprimée**, et l'écran
 * reste pleinement lisible.
 *
 * ## Le **reçu** est produit par le serveur (`FCT-407`)
 *
 * L'écran de succès affiche le **reçu** de la vente : il est relu **en
 * base** par le service `src/server/sales/receipt.ts` et rendu par la
 * fonction pure `src/lib/pos-receipt.ts`. Le texte affiché, le flux ESC/POS
 * téléchargé et le message WhatsApp proviennent donc de la **même** source —
 * un reçu réimprimé est **strictement identique** à celui-ci.
 */

/**
 * Feuille de style de l'animation « Cha-Ching » — **CSS pur** (`CTX-08`).
 *
 * Les animations sont **bornées** (une fois) et **non interactives** :
 * l'écran de succès ne laisse aucun moteur d'animation tourner en
 * permanence.
 */
const SALE_ANIMATION_CSS = `
@keyframes kwame-coin-spin {
  0% { transform: rotateY(0deg) translateY(0); }
  40% { transform: rotateY(200deg) translateY(-14px); }
  75% { transform: rotateY(350deg) translateY(0); }
  100% { transform: rotateY(360deg) translateY(0); }
}
@keyframes kwame-confetti-fall {
  0% { transform: translate3d(0, 0, 0) rotate(0deg); opacity: 1; }
  100% {
    transform: translate3d(var(--kwame-confetti-x, 0px), 140px, 0) rotate(540deg);
    opacity: 0;
  }
}
.kwame-coin { animation: kwame-coin-spin 1.1s cubic-bezier(0.22, 1, 0.36, 1) 1; }
.kwame-confetti {
  animation: kwame-confetti-fall 1.3s ease-out var(--kwame-confetti-delay, 0s) 1 both;
}
@media (prefers-reduced-motion: reduce) {
  .kwame-coin, .kwame-confetti { animation: none !important; opacity: 1; }
}
`;

/**
 * Style d'un confetti — variables CSS **typées**.
 *
 * L'index de signature autorise les propriétés personnalisées `--…` : le
 * style reste donc **entièrement typé**, sans `any` ni cast.
 */
type ConfettiStyle = CSSProperties & Record<`--${string}`, string>;

/**
 * Confettis de l'animation « Cha-Ching » — **décoratifs**.
 *
 * Ils sont purement visuels : ils portent `aria-hidden="true"` et ne sont
 * donc jamais annoncés aux technologies d'assistance (`NFR-07`).
 */
const CONFETTI: readonly ConfettiStyle[] = [
  { "--kwame-confetti-x": "-72px", "--kwame-confetti-delay": "0s", backgroundColor: "rgb(245 158 11)" },
  { "--kwame-confetti-x": "-48px", "--kwame-confetti-delay": "0.08s", backgroundColor: "rgb(16 185 129)" },
  { "--kwame-confetti-x": "-24px", "--kwame-confetti-delay": "0.16s", backgroundColor: "rgb(59 130 246)" },
  { "--kwame-confetti-x": "0px", "--kwame-confetti-delay": "0.04s", backgroundColor: "rgb(245 158 11)" },
  { "--kwame-confetti-x": "24px", "--kwame-confetti-delay": "0.12s", backgroundColor: "rgb(16 185 129)" },
  { "--kwame-confetti-x": "48px", "--kwame-confetti-delay": "0.2s", backgroundColor: "rgb(244 63 94)" },
  { "--kwame-confetti-x": "72px", "--kwame-confetti-delay": "0s", backgroundColor: "rgb(59 130 246)" },
  { "--kwame-confetti-x": "-36px", "--kwame-confetti-delay": "0.24s", backgroundColor: "rgb(244 63 94)" },
  { "--kwame-confetti-x": "36px", "--kwame-confetti-delay": "0.28s", backgroundColor: "rgb(245 158 11)" },
];

/**
 * Clés de traduction des modes de paiement — `A5`.
 *
 * Le mode `SPLIT` (paiement fractionné) n'a pas d'équivalent dans le plan :
 * il porte donc sa propre clé.
 */
const PAYMENT_MODE_KEYS = {
  CASH: "modes.cash",
  MOMO: "modes.momo",
  ORANGE_MONEY: "modes.orange",
  CREDIT: "modes.credit",
  SPLIT: "modes.split",
} as const satisfies Record<SalePaymentMethod, string>;

/**
 * Propriétés du {@link SaleSuccessOverlay}.
 */
export interface SaleSuccessOverlayProps {
  /** Vente validée — le récapitulatif affiché. */
  readonly sale: ValidatedSaleData;
  /** Referme l'écran et prépare la vente suivante. */
  readonly onClose: () => void;
}

/**
 * Écran de succès d'une vente encaissée.
 *
 * @param props Propriétés de l'écran.
 * @returns L'écran de succès.
 */
export function SaleSuccessOverlay({ sale, onClose }: SaleSuccessOverlayProps) {
  const t = useTranslations("pos.sale");
  const tPayment = useTranslations("pos.payment");
  const tLoyalty = useTranslations("pos.sale.loyaltyConversion");
  const locale = useLocale();
  const language = locale === "en" ? "en" : "fr";

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative flex flex-col items-center gap-4 overflow-hidden rounded-dialog border border-border-subtle bg-surface-1 p-6 shadow-elev-3"
    >
      <style>{SALE_ANIMATION_CSS}</style>

      {/*
        La **pièce** : une animation **CSS 3D** (`rotateY`), sans aucune
        dépendance 3D (`CTX-08`).
      */}
      <div aria-hidden="true" className="relative h-24 w-24">
        {CONFETTI.map((confetti, index) => (
          <span
            key={index}
            className="kwame-confetti absolute left-1/2 top-1/2 h-2 w-1.5 rounded-sm"
            style={confetti}
          />
        ))}

        <div className="kwame-coin flex h-24 w-24 items-center justify-center rounded-full bg-accent type-title text-accent-foreground shadow-elev-2">
          <span>₣</span>
        </div>
      </div>

      <header className="flex flex-col items-center gap-1 text-center">
        <h3 className="type-title font-semibold ">
          {t("successTitle")}
        </h3>
        <p className="type-body text-muted-foreground">
          {t("invoiceNo", { invoiceNo: sale.invoiceNo })}
        </p>
        <p className="type-caption text-muted-foreground">
          {t("date", {
            date: formatShiftDateTime(sale.soldAt, language),
          })}
        </p>
      </header>

      {/*
        Les **articles** de la vente, tels qu'ils ont été enregistrés : le
        caissier vérifie donc ce qui a été **vendu**, pas ce qui était
        affiché avant la validation.
      */}
      <ul aria-label={t("lines")} className="flex w-full flex-col gap-1">
        {sale.lines.map((line) => (
          <li
            key={line.productId}
            className="flex items-center justify-between gap-2 type-body"
          >
            <span className="truncate">
              {line.name} × {formatQuantityMilli(line.quantityMilli, locale)}
            </span>
            <Amount value={line.totalAmount} />
          </li>
        ))}
      </ul>

      <div className="flex w-full flex-col gap-1 border-t border-border pt-3">
        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("subTotal")}</span>
          <Amount value={sale.subTotal} />
        </div>

        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("discount")}</span>
          <Amount value={sale.discountAmount} />
        </div>

        <div className="flex items-center justify-between type-body font-semibold">
          <span>{t("total")}</span>
          <Amount value={sale.totalAmount} />
        </div>
      </div>

      {/*
        Les **modes de paiement** de la vente : le caissier voit ce qui est
        entré dans le tiroir, ce qui est parti en MoMo et ce qui est parti en
        Orange Money (`RG-025`).
      */}
      <div className="flex w-full flex-col gap-1 border-t border-border pt-3">
        <h4 className="type-body font-semibold">{t("payments")}</h4>

        {sale.payments.map((payment, index) => (
          <div
            key={`${payment.method}-${String(index)}`}
            className="flex items-center justify-between type-body"
          >
            <span className="text-muted-foreground">
              {tPayment(PAYMENT_MODE_KEYS[payment.method])}
            </span>
            <Amount value={payment.amount} />
          </div>
        ))}

        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("change")}</span>
          <Amount value={sale.changeGiven} />
        </div>
      </div>

      {/*
        La **dette** ouverte par une vente à crédit : elle est rappelée ici
        pour que le caissier voie ce qui a été **ajouté** au carnet du
        client (`RG-016`).
      */}
      {sale.debt === null ? null : (
        <p className="w-full rounded-control bg-surface-2 px-4 py-3 type-body">
          {t("debt", {
            amount: sale.debt.amount,
            date: sale.debt.dueDate,
          })}
        </p>
      )}

      {/*
        Les **points de fidélité** gagnés : ils ne sont dus que si un client
        est associé à la vente (`FCT-702`).
      */}
      {sale.customerId !== null && sale.loyaltyPointsEarned > 0 ? (
        <p className="w-full rounded-control bg-surface-2 px-4 py-3 type-body font-medium">
          {t("loyalty", { count: sale.loyaltyPointsEarned })}
        </p>
      ) : null}

      {/*
        La **conversion de fidélité** appliquée : les points consommés et la
        remise obtenue sont rappelés au caissier (`FCT-702`, `CDC v2.21`).
      */}
      {sale.loyaltyPointsRedeemed > 0 ? (
        <p className="w-full rounded-control bg-surface-2 px-4 py-3 type-body font-medium text-amount">
          {tLoyalty("applied", {
            amount: formatFCFA(sale.loyaltyConversionAmount),
            points: sale.loyaltyPointsRedeemed,
          })}
        </p>
      ) : null}

      {/*
        Le **reçu** de la vente : il est relu en base et rendu par le serveur
        (`FCT-407`). L'impression est **non bloquante** — un échec n'annule
        jamais la vente, déjà écrite.
      */}
      <ReceiptPanel saleId={sale.saleId} />

      <Button variant="accent" className="w-full" onClick={onClose}>
        {t("close")}
      </Button>
    </div>
  );
}
