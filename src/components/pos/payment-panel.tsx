"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useState, useTransition } from "react";

import { Amount } from "@/components/ui/amount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { centsToDecimalString, formatCartFCFA } from "@/lib/pos-cart";
import type { PaymentErrorCode, PosPaymentMethod } from "@/lib/pos-payment";
import { validatePosPaymentPlanAction } from "@/server/sales/payment-actions";

import { AmountKeypad } from "./amount-keypad";
import { usePosPayment } from "./pos-payment-provider";
import { QuickDenominations } from "./quick-denominations";

/**
 * Panneau d'**encaissement** du terminal POS — `FCT-402`, `FCT-403`,
 * `RG-011`, `RG-012`, `RG-025`, `CTX-05`, `NFR-07`.
 *
 * ## Ce que le panneau permet
 *
 * - de composer un paiement **en espèces** avec les **coupures
 *   camerounaises** `500 / 1 000 / 2 000 / 5 000 / 10 000 FCFA` et une
 *   **saisie libre** (`FCT-402`) ;
 * - de composer un paiement **MTN MoMo** ou **Orange Money**, avec sa
 *   **référence de transaction** (`FCT-403`, `CTX-05`) ;
 * - de **voir la monnaie à rendre en temps réel**, avant toute validation
 *   (`RG-012`, `A3`) ;
 * - de **vérifier le plan côté serveur** : le serveur recalcule le total du
 *   ticket sur le catalogue courant et vérifie que le paiement est complet
 *   (`RG-011`, `A1`).
 *
 * ## Ce que le panneau ne fait pas
 *
 * Il **n'encaisse rien** : la vente, ses lignes de paiement et ses
 * mouvements de stock sont écrits par `P3.8`, dans **une seule** transaction
 * (`RG-001`, `A7`). Le panneau prépare et fait **vérifier** le plan ; il ne
 * produit aucune écriture.
 *
 * ## Les flottants sont affichés **séparément** (`RG-025`, `A4`)
 *
 * Le panneau montre les trois soldes côte à côte — espèces, flottant MoMo,
 * flottant Orange Money — pour que le caissier voie qu'un paiement mobile
 * n'entre **jamais** dans le tiroir de la caisse.
 */

/**
 * Modes de paiement proposés par le panneau, dans l'ordre d'affichage.
 */
const MODES: readonly PosPaymentMethod[] = ["CASH", "MOMO", "ORANGE_MONEY"];

/**
 * Clés de traduction des libellés de mode — `FCT-402`, `FCT-403`.
 */
const MODE_LABEL_KEYS = {
  CASH: "modes.cash",
  MOMO: "modes.momo",
  ORANGE_MONEY: "modes.orange",
} as const satisfies Record<PosPaymentMethod, string>;

/**
 * Clés de traduction des refus du plan de paiement — `RG-011`, `FCT-403`.
 */
const ERROR_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "empty-cart": "errors.emptyCart",
  "no-payment": "errors.noPayment",
  "payment-incomplete": "errors.paymentIncomplete",
  "mobile-overpayment": "errors.mobileOverpayment",
  "shift-closed": "errors.shiftClosed",
  "invalid-amount": "errors.invalidAmount",
  "invalid-method": "errors.invalidMethod",
  "reference-required": "errors.referenceRequired",
  "invalid-reference": "errors.invalidReference",
  "unknown-product": "errors.unknownProduct",
  "invalid-quantity": "errors.invalidQuantity",
  "invalid-discount": "errors.invalidDiscount",
  unknown: "errors.unknown",
} as const satisfies Record<PaymentErrorCode, string>;

/**
 * Résultat de la **vérification serveur** du plan — `A1`.
 */
type Verification =
  | { readonly ok: true; readonly change: string; readonly total: string }
  | { readonly ok: false; readonly code: PaymentErrorCode };

/**
 * Panneau d'encaissement.
 *
 * @returns Le panneau.
 */
export function PaymentPanel() {
  const t = useTranslations("pos.payment");
  const payment = usePosPayment();
  const [isPending, startTransition] = useTransition();
  const [verification, setVerification] = useState<Verification | null>(null);

  /**
   * Demande au serveur de **vérifier** le plan — `A1`.
   *
   * L'opération est **en lecture seule** : elle ne crée aucune vente, aucun
   * paiement, aucun mouvement de stock (`A7`).
   */
  const handleVerify = useCallback((): void => {
    startTransition(() => {
      void validatePosPaymentPlanAction(payment.buildRequest()).then(
        (result) => {
          if (!result.ok) {
            setVerification({ ok: false, code: result.code });

            return;
          }

          setVerification({
            ok: true,
            change: formatCartFCFA(result.data.changeCents),
            total: formatCartFCFA(result.data.totalCents),
          });
        },
      );
    });
  }, [payment.buildRequest]);

  const methodLabel = t(MODE_LABEL_KEYS[payment.draftMethod]);
  const isIncomplete =
    payment.totals.receivedCents < payment.totals.totalCents;

  /*
   * Le refus affiché est le plus **grave** des deux : le refus du dernier
   * geste (saisie, montant, référence) primes sur le refus calculé du plan
   * (caisse fermée, panier vide, surpaiement mobile).
   */
  const refusal = payment.error ?? payment.planError;

  /*
   * La monnaie à rendre n'est affichée que si le plan est **complet** : un
   * plan incomplet n'a pas de monnaie (le caissier n'a pas encore reçu la
   * somme due). La valeur reste donc bornée à zéro — jamais négative.
   */
  const changeCents = Math.max(0, payment.totals.changeCents);

  return (
    <section
      aria-label={t("title")}
      className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-4 shadow-clay"
    >
      <header className="flex flex-col gap-1">
        <h3 className="font-display text-lg font-semibold tracking-tight">
          {t("title")}
        </h3>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

      {/*
        Le **total du ticket** est affiché en permanence : le caissier compose
        son paiement en regard de ce qu'il doit encaisser (`RG-011`).
      */}
      <div className="flex items-center justify-between text-base font-semibold">
        <span>{t("total")}</span>
        <Amount value={centsToDecimalString(payment.totals.totalCents)} />
      </div>

      {/*
        Choix du mode de paiement — `FCT-402` (espèces) et `FCT-403` (MTN
        MoMo / Orange Money).
      */}
      <div
        role="group"
        aria-label={t("modes.label")}
        className="grid grid-cols-3 gap-2"
      >
        {MODES.map((mode) => (
          <Button
            key={mode}
            variant={payment.draftMethod === mode ? "default" : "outline"}
            aria-pressed={payment.draftMethod === mode}
            onClick={() => {
              payment.setDraftMethod(mode);
            }}
          >
            {t(MODE_LABEL_KEYS[mode])}
          </Button>
        ))}
      </div>

      {payment.draftMethod === "CASH" ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium">{t("cash.amount")}</p>
            <p className="text-2xl font-semibold tabular-nums">
              <Amount value={centsToDecimalString(payment.draftAmountCents)} />
            </p>
            <p className="text-xs text-muted-foreground">{t("cash.hint")}</p>
          </div>

          {/*
            Coupures camerounaises — `FCT-402`. Les mêmes coupures servent à
            composer le fond de caisse (`P3.5`) : elles sont donc partagées.
          */}
          <QuickDenominations
            value={payment.draftAmountDigits}
            onChange={payment.setDraftAmountDigits}
            disabled={isPending}
          />

          <AmountKeypad
            value={payment.draftAmountDigits}
            onChange={payment.setDraftAmountDigits}
            disabled={isPending}
          />

          <Button
            onClick={() => {
              payment.commitDraft();
            }}
          >
            {t("add", { method: methodLabel })}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="pos-payment-mobile-amount">
              {t("mobile.amount")}
            </Label>
            <Input
              id="pos-payment-mobile-amount"
              inputMode="numeric"
              autoComplete="off"
              value={payment.draftAmountDigits}
              onChange={(event) => {
                payment.setDraftAmountDigits(
                  event.target.value.replace(/\D/g, ""),
                );
              }}
            />
          </div>

          {/*
            **Référence de transaction** — `FCT-403`, `CTX-05`. Elle est
            **obligatoire** : sans elle, le paiement mobile est **refusé**.
          */}
          <div className="flex flex-col gap-1">
            <Label htmlFor="pos-payment-reference">
              {t("mobile.reference")}
            </Label>
            <Input
              id="pos-payment-reference"
              autoComplete="off"
              value={payment.draftReference}
              aria-describedby="pos-payment-reference-hint"
              onChange={(event) => {
                payment.setDraftReference(event.target.value);
              }}
            />
            <p
              id="pos-payment-reference-hint"
              className="text-xs text-muted-foreground"
            >
              {t("mobile.referenceHint")}
            </p>
          </div>

          <Button
            onClick={() => {
              payment.commitDraft();
            }}
          >
            {t("add", { method: methodLabel })}
          </Button>
        </div>
      )}

      {/*
        Le **refus courant** est affiché dans le panneau : il est donc visible
        **dans** la modale d'encaissement (`G2`), que la caisse soit fermée,
        que le panier soit vide ou que le paiement mobile surpaie (`G1`).
      */}
      {refusal !== null ? (
        <p
          role="alert"
          className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          {t(ERROR_KEYS[refusal])}
        </p>
      ) : null}

      {/*
        Le **plan de paiement** : les lignes engagées par le caissier. Plusieurs
        lignes sont possibles, y compris plusieurs fois le même mode (`A6`).
      */}
      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <h4 className="text-sm font-semibold">{t("plan.title")}</h4>

        {payment.entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("plan.empty")}</p>
        ) : (
          <ul aria-label={t("plan.label")} className="flex flex-col gap-2">
            {payment.entries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-border px-3 py-2"
              >
                <div className="flex flex-col">
                  <span className="text-sm font-medium">
                    {t(MODE_LABEL_KEYS[entry.method])}
                  </span>
                  {entry.reference !== null ? (
                    <span className="text-xs text-muted-foreground">
                      {t("plan.reference")} : {entry.reference}
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <Amount value={centsToDecimalString(entry.amountCents)} />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("plan.remove")}
                    onClick={() => {
                      payment.removeEntry(entry.id);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/*
        **Monnaie à rendre** — `RG-012`. Elle est calculée en centimes entiers
        et affichée **en temps réel**, pendant la saisie, **avant** toute
        validation (`A3`).
      */}
      <div
        aria-live="polite"
        className="flex flex-col gap-1 rounded-2xl bg-secondary/60 px-4 py-3"
      >
        <div className="flex items-center justify-between text-base font-semibold">
          <span>{t("totals.received")}</span>
          <Amount value={centsToDecimalString(payment.totals.receivedCents)} />
        </div>
        <div className="flex items-center justify-between text-base font-semibold">
          <span>{t("totals.change")}</span>
          <Amount value={centsToDecimalString(changeCents)} />
        </div>
        <p className="text-xs text-muted-foreground">
          {isIncomplete ? t("totals.incomplete") : t("totals.changeHint")}
        </p>
      </div>

      {/*
        Les **flottants** sont affichés **séparément** des espèces — `RG-025`,
        `A4`. Le caissier voit ainsi qu'un paiement mobile n'entre pas dans le
        tiroir de la caisse.
      */}
      <div className="flex flex-col gap-1 border-t border-border pt-3">
        <h4 className="text-sm font-semibold">{t("floats.title")}</h4>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{t("floats.cash")}</span>
          <Amount
            value={centsToDecimalString(payment.floatIncrements.cashCents)}
          />
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{t("floats.momo")}</span>
          <Amount
            value={centsToDecimalString(payment.floatIncrements.momoCents)}
          />
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{t("floats.orange")}</span>
          <Amount
            value={centsToDecimalString(payment.floatIncrements.orangeCents)}
          />
        </div>

        <p className="text-xs text-muted-foreground">{t("floats.hint")}</p>
      </div>

      {/*
        **Vérification serveur** — `A1`. Le serveur recalcule le total du
        ticket sur le catalogue courant et refuse un paiement incomplet
        (`RG-011`) ou un paiement mobile sans référence (`FCT-403`).
      */}
      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <Button
          variant="accent"
          disabled={isPending}
          onClick={() => {
            handleVerify();
          }}
        >
          {isPending ? t("validate.pending") : t("validate.button")}
        </Button>

        <p className="text-xs text-muted-foreground">{t("validate.hint")}</p>

        {verification !== null ? (
          <p
            role="status"
            className="rounded-2xl bg-secondary/60 px-4 py-3 text-sm font-medium"
          >
            {verification.ok
              ? t("validate.success", {
                  change: verification.change,
                  total: verification.total,
                })
              : t(ERROR_KEYS[verification.code])}
          </p>
        ) : null}
      </div>
    </section>
  );
}
