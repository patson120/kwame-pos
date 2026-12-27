"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useState, useTransition } from "react";

import { Amount } from "@/components/ui/amount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { centsToDecimalString, formatCartFCFA } from "@/lib/pos-cart";
import { formatIsoDate, remainingCreditCents } from "@/lib/pos-credit";
import type { PosLoyaltyErrorCode } from "@/lib/pos-loyalty";
import type { PaymentErrorCode, PosPlanMethod } from "@/lib/pos-payment";
import type { SaleErrorCode } from "@/lib/pos-sale";
import { validatePosPaymentPlanAction } from "@/server/sales/payment-actions";

import { AmountKeypad } from "./amount-keypad";
import { PosCustomerPicker } from "./pos-customer-picker";
import { usePosPayment } from "./pos-payment-provider";
import { QuickDenominations } from "./quick-denominations";

/**
 * Panneau d'**encaissement** du terminal POS — `FCT-402`, `FCT-403`,
 * `FCT-404`, `FCT-405`, `FCT-406`, `FCT-310`, `RG-001`, `RG-011`, `RG-012`,
 * `RG-015`, `RG-016`, `RG-019`, `CTX-04`, `NFR-07`.
 *
 * ## Ce que le panneau permet
 *
 * - de composer un paiement **en espèces** avec les **coupures
 *   camerounaises** `500 / 1 000 / 2 000 / 5 000 / 10 000 FCFA` et une
 *   **saisie libre** (`FCT-402`) ;
 * - de composer un paiement **MTN MoMo** ou **Orange Money**, avec sa
 *   **référence de transaction** (`FCT-403`, `CTX-05`) ;
 * - d'**associer un client** à la vente — facultatif — avec ses **points de
 *   fidélité** et son **encours** affichés (`FCT-310`) ; ce client devient le
 *   **client crédité** dès qu'une ligne de crédit est engagée (`FCT-404`,
 *   `RG-015`, `RG-016`) ;
 * - de composer une vente à **crédit** : **client obligatoire**, **date
 *   d'échéance** obligatoire (`FCT-404`, `RG-015`, `RG-016`) ;
 * - de **voir la couverture du total en temps réel** : la somme des modes
 *   est affichée, et le contrôle de **couverture exacte** est visible avant
 *   toute validation (`FCT-405`) ;
 * - de **voir la monnaie à rendre en temps réel**, avant toute validation
 *   (`RG-012`, `A3`) ;
 * - de **vérifier le plan côté serveur** : le serveur recalcule le total du
 *   ticket sur le catalogue courant, **re-resout le client crédité** et
 *   vérifie que le paiement est complet (`RG-011`, `A1`) ;
 * - de **valider la vente** : la vente, le stock, les paiements, la dette,
 *   les points de fidélité et les flottants sont écrits dans **une seule**
 *   transaction, puis l'écran « Cha-Ching » s'affiche (`FCT-406`, `RG-001`).
 *
 * ## Vérifier, puis valider
 *
 * La **vérification** est une opération **en lecture seule** : elle annonce
 * le total et la monnaie que le serveur retient, sans rien écrire. La
 * **validation** est l'opération qui écrit : elle est **atomique** — la
 * vente est validée ou refusée **entièrement** (`RG-001`).
 *
 * ## Les flottants sont affichés **séparément** (`RG-025`, `A4`)
 *
 * Le panneau montre les trois soldes côte à côte — espèces, flottant MoMo,
 * flottant Orange Money — pour que le caissier voie qu'un paiement mobile
 * n'entre **jamais** dans le tiroir de la caisse, et qu'un **crédit**
 * n'y entre pas davantage (`RG-019`).
 */

/**
 * Modes de paiement proposés par le panneau, dans l'ordre d'affichage.
 */
const MODES: readonly PosPlanMethod[] = [
  "CASH",
  "MOMO",
  "ORANGE_MONEY",
  "CREDIT",
];

/**
 * Clés de traduction des libellés de mode — `FCT-402`, `FCT-403`, `FCT-404`.
 */
const MODE_LABEL_KEYS = {
  CASH: "modes.cash",
  MOMO: "modes.momo",
  ORANGE_MONEY: "modes.orange",
  CREDIT: "modes.credit",
} as const satisfies Record<PosPlanMethod, string>;

/**
 * Clés de traduction des refus du plan de paiement — `RG-011`, `RG-015`,
 * `RG-016`, `FCT-403`, `FCT-404`.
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
  "credit-customer-required": "errors.creditCustomerRequired",
  "credit-due-date-required": "errors.creditDueDateRequired",
  "credit-due-date-invalid": "errors.creditDueDateInvalid",
  "credit-limit-exceeded": "errors.creditLimitExceeded",
  "credit-overpayment": "errors.creditOverpayment",
  "credit-reference-forbidden": "errors.creditReferenceForbidden",
  "unknown-customer": "errors.unknownCustomer",
  "credit-customer-mismatch": "errors.creditCustomerMismatch",
  unknown: "errors.unknown",
} as const satisfies Record<PaymentErrorCode, string>;

/**
 * Clés de traduction des refus de la **validation de vente** — `A11`.
 *
 * Le vocabulaire est **figé** : chaque code de refus a son message, et aucun
 * geste n'est silencieusement bloqué (`AD-08`).
 */
const SALE_ERROR_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "shift-closed": "errors.shiftClosed",
  "empty-cart": "errors.emptyCart",
  "no-payment": "errors.noPayment",
  "payment-incomplete": "errors.paymentIncomplete",
  "mobile-overpayment": "errors.mobileOverpayment",
  "credit-overpayment": "errors.creditOverpayment",
  "credit-customer-required": "errors.creditCustomerRequired",
  "unknown-customer": "errors.unknownCustomer",
  "credit-customer-mismatch": "errors.creditCustomerMismatch",
  "credit-limit-exceeded": "errors.creditLimitExceeded",
  "credit-due-date-invalid": "errors.creditDueDateInvalid",
  "stock-unavailable": "errors.stockUnavailable",
  "sale-conflict": "errors.saleConflict",
  "invalid-quantity": "errors.invalidQuantity",
  "invalid-discount": "errors.invalidDiscount",
  "invalid-amount": "errors.invalidAmount",
  "invalid-method": "errors.invalidMethod",
  "reference-required": "errors.referenceRequired",
  "invalid-reference": "errors.invalidReference",
  "credit-due-date-required": "errors.creditDueDateRequired",
  "credit-reference-forbidden": "errors.creditReferenceForbidden",
  "discount-requires-pin": "errors.discountRequiresPin",
  "detail-price-requires-pin": "errors.detailPriceRequiresPin",
  "unknown-product": "errors.unknownProduct",
  "ticket-not-found": "errors.ticketNotFound",
  "loyalty-conversion-forbidden": "errors.loyaltyConversionForbidden",
  "loyalty-conversion-refused": "errors.loyaltyConversionRefused",
  unknown: "errors.unknown",
} as const satisfies Record<SaleErrorCode, string>;

/**
 * Clés de traduction des **causes** de refus de la conversion de fidélité —
 * `FCT-702`, `C3`.
 *
 * Le refus de conversion est **explicite** : le message affiché **nomme** la
 * cause du refus (solde de points insuffisant, valeur du point invalide…),
 * et non un refus générique. Aucun de ces motifs ne divulgue de donnée
 * sensible.
 */
const LOYALTY_REFUSAL_KEYS = {
  "no-customer": "errors.noCustomer",
  "no-points": "errors.noPoints",
  "insufficient-points": "errors.insufficientPoints",
  "invalid-point-value": "errors.invalidPointValue",
  "invalid-points": "errors.invalidPoints",
} as const satisfies Record<PosLoyaltyErrorCode, string>;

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
  const tSale = useTranslations("pos.sale");
  const tCustomer = useTranslations("pos.sale.customer");
  const tLoyalty = useTranslations("pos.sale.loyaltyConversion");
  const payment = usePosPayment();
  const [isPending, startTransition] = useTransition();
  const [verification, setVerification] = useState<Verification | null>(null);
  /*
   * L'échec **technique** de la vérification serveur : le plan n'a pas pu
   * être vérifié (réseau coupé, serveur injoignable). Il est **distinct** d'un
   * refus de plan (`E2`) : le message ne dit pas que le plan est mauvais.
   */
  const [verifyFailure, setVerifyFailure] = useState<string | null>(null);

  /**
   * Demande au serveur de **vérifier** le plan — `A1`.
   *
   * L'opération est **en lecture seule** : elle ne crée aucune vente, aucun
   * paiement, aucun mouvement de stock, aucune dette (`A9`).
   */
  const handleVerify = useCallback((): void => {
    setVerifyFailure(null);

    startTransition(() => {
      void validatePosPaymentPlanAction(payment.buildRequest())
        .then((result) => {
          if (!result.ok) {
            setVerification({ ok: false, code: result.code });

            return;
          }

          setVerification({
            ok: true,
            change: formatCartFCFA(result.data.changeCents),
            total: formatCartFCFA(result.data.totalCents),
          });
        })
        .catch(() => {
          /*
           * L'appel a **échoué** : il n'a pas été **refusé**. La vérification
           * est une lecture **serveur** : hors ligne, elle ne peut pas
           * aboutir (`E2`).
           */
          setVerification(null);
          setVerifyFailure(t("validate.unreachable"));
        });
    });
  }, [payment.buildRequest, t]);

  const methodLabel = t(MODE_LABEL_KEYS[payment.draftMethod]);
  const isIncomplete =
    payment.totals.coveredCents < payment.totals.totalCents;

  /*
   * Hors ligne, seuls les **espèces** sont disponibles (`D12`) : les
   * terminaux MoMo / Orange Money sont des terminaux **réseau**, et le
   * crédit exige le contrôle du plafond de crédit, qui est une lecture
   * **serveur** (`RG-015`).
   *
   * Le panneau **annonce** cette limite **avant** la saisie (`E2`) : le
   * caissier n'apprend donc pas le refus au moment de valider, mais au
   * moment de choisir son mode de paiement.
   */
  const isOffline = !payment.isOnline;
  const isDraftModeAvailable = !isOffline || payment.draftMethod === "CASH";
  const hasOfflineUnsupportedEntry =
    isOffline && payment.entries.some((entry) => entry.method !== "CASH");

  /*
   * Le refus affiché est le plus **grave** des deux : le refus du dernier
   * geste (saisie, montant, référence, client) primes sur le refus calculé
   * du plan (caisse fermée, panier vide, surpaiement mobile).
   */
  const refusal = payment.error ?? payment.planError;

  /*
   * Le **refus de la vente** est rendu par un message **explicite** (`A11`).
   *
   * Le refus de **conversion de fidélité** porte sa **cause** (`C3`) : le
   * message **nomme** la vraie raison du refus — le caissier ne cherche donc
   * pas un problème d'argent quand le problème est la fidélité, et le ticket
   * n'est jamais encaissé au prix plein après l'annulation d'une conversion
   * refusée.
   */
  const saleErrorMessage = ((): string | null => {
    if (payment.saleError === null) {
      return null;
    }

    if (payment.saleError === "loyalty-conversion-refused") {
      const reason =
        payment.saleLoyaltyRefusal === null
          ? tLoyalty("errors.unknown")
          : tLoyalty(LOYALTY_REFUSAL_KEYS[payment.saleLoyaltyRefusal]);

      return tSale(SALE_ERROR_KEYS["loyalty-conversion-refused"], { reason });
    }

    return tSale(SALE_ERROR_KEYS[payment.saleError]);
  })();

  /*
   * La monnaie à rendre n'est affichée que si le plan est **complet** : un
   * plan incomplet n'a pas de monnaie (le caissier n'a pas encore reçu la
   * somme due). La valeur reste donc bornée à zéro — jamais négative.
   */
  const changeCents = Math.max(0, payment.totals.changeCents);

  /*
   * Le **contrôle de couverture exacte** (`FCT-405`) : le plan couvre
   * exactement le total, ou il reste à encaisser, ou il y a de la monnaie à
   * rendre. C'est la **somme des modes** qui est comparée au total.
   */
  const coveredCents = payment.totals.coveredCents;
  const remainingCents = Math.max(0, payment.totals.totalCents - coveredCents);
  const isExact = remainingCents === 0 && changeCents === 0;

  /*
   * Le **crédit restant** du client sélectionné (`A8`) : il est recalculé
   * à chaque frappe, à partir de l'encours et du plafond **relu par le
   * serveur**.
   */
  const customer = payment.planCredit?.customer ?? payment.customer;
  const creditRemainingCents =
    customer === null
      ? null
      : remainingCreditCents({
          outstandingCents: customer.outstandingCents,
          creditLimitCents: customer.creditLimitCents,
          creditAmountCents: payment.totals.creditCents,
        });

  return (
    <section
      aria-label={t("title")}
      className="flex flex-col gap-4 rounded-card border border-border-subtle bg-surface-1 p-4 shadow-elev-1"
    >
      <header className="flex flex-col gap-1">
        <h3 className="type-heading font-semibold ">
          {t("title")}
        </h3>
        <p className="type-body text-muted-foreground">{t("subtitle")}</p>
      </header>

      {/*
        Le **total du ticket** est affiché en permanence : le caissier compose
        son paiement en regard de ce qu'il doit encaisser (`RG-011`).
      */}
      <div
        aria-live="polite"
        className="flex items-center justify-between type-body font-semibold"
      >
        <span>{t("total")}</span>
        <Amount value={centsToDecimalString(payment.totals.totalCents)} />
      </div>

      {/*
        La **remise de fidélité** appliquée : elle est **déduite** du total à
        payer (`FCT-702`, `D6`). Elle n'est affichée que lorsqu'une conversion
        a été demandée.
      */}
      {payment.loyaltyPointsToRedeem > 0 ? (
        <div className="flex items-center justify-between type-body">
          <span className="text-amount text-muted-foreground">
            {tLoyalty("appliedOnTicket", {
              amount: formatCartFCFA(payment.loyaltyDiscountCents),
            })}
          </span>
        </div>
      ) : null}

      {/*
        Le **client** est **optionnel** (`FCT-310`) : le sélecteur affiche
        ses **points de fidélité** et son **encours** au moment du choix. Il
        est aussi le client **crédité** dès qu'une ligne de crédit est
        engagée (`FCT-404`, `RG-016`).
      */}
      <PosCustomerPicker />

      {/*
        Choix du mode de paiement — `FCT-402` (espèces), `FCT-403` (MTN
        MoMo / Orange Money) et `FCT-404` (crédit).

        Les libellés **anglais** (« Orange Money ») sont plus longs que les
        français : les boutons réduisent leurs marges latérales sous 640 px,
        pour qu'aucun libellé ne soit rogné sur un écran de 360 px
        (`I18N-03`, `NFR-07`). La cible tactile de 48 px est conservée.
      */}
      <div
        role="group"
        aria-label={t("modes.label")}
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {MODES.map((mode) => {
          const unavailable = isOffline && mode !== "CASH";

          return (
            <Button
              key={mode}
              variant={payment.draftMethod === mode ? "default" : "outline"}
              className="px-3 sm:px-6"
              aria-pressed={payment.draftMethod === mode}
              disabled={unavailable}
              onClick={() => {
                payment.setDraftMethod(mode);
              }}
            >
              {t(MODE_LABEL_KEYS[mode])}
            </Button>
          );
        })}
      </div>

      {/*
        La **raison** du refus est affichée **ici**, et non au moment de
        valider (`E2`) : le caissier sait donc avant de saisir ce que le
        mode hors ligne permet — et ce qu'il ne permet pas.
      */}
      {isOffline ? (
        <p className="type-caption text-muted-foreground">
          {t("modes.offlineHint")}
        </p>
      ) : null}

      {/*
        Le formulaire du mode choisi. Hors ligne, un mode **non pris en
        charge** n'a pas de formulaire : le refus est **explicite** et le
        caissier revient au paiement en espèces (`E2`).
      */}
      {!isDraftModeAvailable ? (
        <p
          role="alert"
          className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
        >
          {t("modes.offlineUnavailable")}
        </p>
      ) : payment.draftMethod === "CASH" ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <p className="type-body font-medium">{t("cash.amount")}</p>
            <p className="type-title font-semibold tabular-nums">
              <Amount value={centsToDecimalString(payment.draftAmountCents)} />
            </p>
            <p className="type-caption text-muted-foreground">{t("cash.hint")}</p>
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
      ) : payment.draftMethod === "CREDIT" ? (
        <div className="flex flex-col gap-3">
          {/*
            Le **crédit** exige un **client identifié** (`RG-016`) : le
            sélecteur de client — affiché au-dessus du plan de paiement —
            porte ce choix. Son absence est donc signalée ici, dans la
            branche du crédit (`A11`).
          */}
          {customer === null ? (
            <p className="type-body text-muted-foreground">
              {tCustomer("creditRequired")}
            </p>
          ) : creditRemainingCents === null ? null : (
            <p className="type-caption font-medium text-amount">
              {t("credit.remaining")} :{" "}
              {formatCartFCFA(creditRemainingCents)}
            </p>
          )}

          {/*
            **Date d'échéance** — `RG-016`, `A4`. Elle est obligatoire, et
            une date déjà passée est refusée. Dès qu'une ligne de crédit est
            engagée, l'échéance est **figée** dans le ticket : elle est
            alors affichée, plus saisie (`A2`).
          */}
          {payment.planCredit === null ? (
            <div className="flex flex-col gap-1">
              <Label htmlFor="pos-payment-credit-due-date">
                {t("credit.dueDate")}
              </Label>
              <Input
                id="pos-payment-credit-due-date"
                type="date"
                value={payment.creditDueDate}
                min={formatIsoDate(new Date())}
                aria-describedby="pos-payment-credit-due-date-hint"
                onChange={(event) => {
                  payment.setCreditDueDate(event.target.value);
                }}
              />
              <p
                id="pos-payment-credit-due-date-hint"
                className="type-caption text-muted-foreground"
              >
                {t("credit.dueDateHint")}
              </p>
            </div>
          ) : null}

          <div className="flex flex-col gap-1">
            <Label htmlFor="pos-payment-credit-amount">
              {t("credit.amount")}
            </Label>
            <Input
              id="pos-payment-credit-amount"
              inputMode="numeric"
              autoComplete="off"
              value={payment.draftAmountDigits}
              aria-describedby="pos-payment-credit-amount-hint"
              onChange={(event) => {
                payment.setDraftAmountDigits(
                  event.target.value.replace(/\D/g, ""),
                );
              }}
            />
            <p
              id="pos-payment-credit-amount-hint"
              className="type-caption text-muted-foreground"
            >
              {t("credit.amountHint")}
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
              className="type-caption text-muted-foreground"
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
          className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
        >
          {t(ERROR_KEYS[refusal])}
        </p>
      ) : null}

      {/*
        Le **plan de paiement** : les lignes engagées par le caissier. Plusieurs
        lignes sont possibles, y compris plusieurs fois le même mode (`A6`).
      */}
      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <h4 className="type-body font-semibold">{t("plan.title")}</h4>

        {/*
          Une ligne de paiement **hors ligne** a pu être saisie alors que le
          réseau était encore là : elle ne peut plus être enregistrée hors
          ligne (`D12`). Le caissier le sait **avant** de valider (`E2`).
        */}
        {hasOfflineUnsupportedEntry ? (
          <p
            role="alert"
            className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
          >
            {t("modes.offlinePlanUnsupported")}
          </p>
        ) : null}

        {payment.entries.length === 0 ? (
          <p className="type-body text-muted-foreground">{t("plan.empty")}</p>
        ) : (
          <ul aria-label={t("plan.label")} className="flex flex-col gap-2">
            {payment.entries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-card border border-border-subtle px-3 py-2"
              >
                <div className="flex flex-col">
                  <span className="type-body font-medium">
                    {t(MODE_LABEL_KEYS[entry.method])}
                  </span>
                  {entry.reference !== null ? (
                    <span className="type-caption text-muted-foreground">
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

        {/*
          Le **crédit figé** dans le ticket — `A2`, `A4`. Le client et
          l'échéance ne changent plus : le serveur les relit de toute façon.
        */}
        {payment.planCredit === null ? null : (
          <p className="type-caption text-muted-foreground">
            {t("credit.frozen", {
              name: payment.planCredit.customer.name,
              date: payment.planCredit.dueDate,
            })}
          </p>
        )}
      </div>

      {/*
        **Répartition du total** — `FCT-405`. La somme des modes est affichée,
        et le contrôle de **couverture exacte** est visible **en temps réel**,
        avant toute validation.
      */}
      <div className="flex flex-col gap-1 border-t border-border pt-3">
        <h4 className="type-body font-semibold">{t("split.title")}</h4>

        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("split.cash")}</span>
          <Amount value={centsToDecimalString(payment.totals.cashCents)} />
        </div>

        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("split.momo")}</span>
          <Amount value={centsToDecimalString(payment.totals.momoCents)} />
        </div>

        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("split.orange")}</span>
          <Amount value={centsToDecimalString(payment.totals.orangeCents)} />
        </div>

        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("split.credit")}</span>
          <Amount value={centsToDecimalString(payment.totals.creditCents)} />
        </div>

        <div className="flex items-center justify-between type-body font-semibold">
          <span>{t("split.covered")}</span>
          <Amount value={centsToDecimalString(coveredCents)} />
        </div>

        <p
          aria-live="polite"
          className="type-caption font-medium text-amount text-muted-foreground"
        >
          {isExact
            ? t("split.exact")
            : remainingCents > 0
              ? t("split.remaining", {
                  amount: formatCartFCFA(remainingCents),
                })
              : t("split.change", { amount: formatCartFCFA(changeCents) })}
        </p>
      </div>

      {/*
        **Monnaie à rendre** — `RG-012`. Elle est calculée en centimes entiers
        et affichée **en temps réel**, pendant la saisie, **avant** toute
        validation (`A3`).
      */}
      <div
        aria-live="polite"
        className="flex flex-col gap-1 rounded-control bg-surface-2 px-4 py-3"
      >
        <div className="flex items-center justify-between type-body font-semibold">
          <span>{t("totals.received")}</span>
          <Amount value={centsToDecimalString(payment.totals.receivedCents)} />
        </div>

        {/*
          Le **montant crédité** est affiché à part : il ne rapporte aucun
          argent à la caisse (`RG-019`).
        */}
        {payment.totals.creditCents > 0 ? (
          <div className="flex items-center justify-between type-body font-semibold">
            <span>{t("totals.credit")}</span>
            <Amount value={centsToDecimalString(payment.totals.creditCents)} />
          </div>
        ) : null}

        <div className="flex items-center justify-between type-body font-semibold">
          <span>{t("totals.change")}</span>
          <Amount value={centsToDecimalString(changeCents)} />
        </div>
        <p className="type-caption text-muted-foreground">
          {isIncomplete ? t("totals.incomplete") : t("totals.changeHint")}
        </p>
      </div>

      {/*
        Les **flottants** sont affichés **séparément** des espèces — `RG-025`,
        `A4`. Le caissier voit ainsi qu'un paiement mobile n'entre pas dans le
        tiroir de la caisse, et qu'un crédit n'y entre pas non plus
        (`RG-019`).
      */}
      <div className="flex flex-col gap-1 border-t border-border pt-3">
        <h4 className="type-body font-semibold">{t("floats.title")}</h4>

        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("floats.cash")}</span>
          <Amount
            value={centsToDecimalString(payment.floatIncrements.cashCents)}
          />
        </div>

        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("floats.momo")}</span>
          <Amount
            value={centsToDecimalString(payment.floatIncrements.momoCents)}
          />
        </div>

        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("floats.orange")}</span>
          <Amount
            value={centsToDecimalString(payment.floatIncrements.orangeCents)}
          />
        </div>

        <p className="type-caption text-muted-foreground">{t("floats.hint")}</p>
      </div>

      {/*
        **Vérification serveur** — `A1`. Le serveur recalcule le total du
        ticket sur le catalogue courant, **re-resout le client crédité** et
        refuse un paiement incomplet (`RG-011`), un paiement mobile sans
        référence (`FCT-403`), un crédit sans client ou hors plafond
        (`RG-015`, `RG-016`).
      */}
      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <Button
          variant="accent"
          disabled={isPending || isOffline}
          onClick={() => {
            handleVerify();
          }}
        >
          {isPending ? t("validate.pending") : t("validate.button")}
        </Button>

        {/*
          La vérification est une lecture **serveur** : hors ligne, elle ne
          peut pas aboutir. Le bouton est donc **désactivé**, et la raison est
          écrite **sous** le bouton — et non découverte à l'appui (`E2`).
        */}
        <p className="type-caption text-muted-foreground">
          {isOffline ? t("validate.offlineHint") : t("validate.hint")}
        </p>

        {verifyFailure !== null ? (
          <p
            role="alert"
            className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
          >
            {verifyFailure}
          </p>
        ) : null}

        {verification !== null ? (
          <p
            role="status"
            className="rounded-control bg-surface-2 px-4 py-3 type-body font-medium text-amount"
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

      {/*
        **Validation de la vente** — `FCT-406`, `RG-001`. Le bouton n'est
        **jamais désactivé** : un refus est **explicite** et affiché dans le
        panneau (`AD-08`, `A11`). La vente, le stock, les paiements, la
        dette, la fidélité et les flottants sont écrits dans **une seule**
        transaction : elle est donc **entièrement** validée ou **entièrement**
        annulée.
      */}
      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <Button
          variant="accent"
          size="lg"
          disabled={payment.isValidating}
          onClick={() => {
            payment.validateSale();
          }}
        >
          {payment.isValidating
            ? tSale("validating")
            : tSale("validate")}
        </Button>

        <p className="type-caption text-muted-foreground">{tSale("validateHint")}</p>

        {saleErrorMessage === null ? null : (
          <p
            role="alert"
            className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
          >
            {saleErrorMessage}
          </p>
        )}
      </div>
    </section>
  );
}
