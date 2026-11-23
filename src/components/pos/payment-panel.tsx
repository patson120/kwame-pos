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
import type { PaymentErrorCode, PosPlanMethod } from "@/lib/pos-payment";
import { validatePosPaymentPlanAction } from "@/server/sales/payment-actions";

import { AmountKeypad } from "./amount-keypad";
import { usePosPayment } from "./pos-payment-provider";
import { QuickDenominations } from "./quick-denominations";

/**
 * Panneau d'**encaissement** du terminal POS — `FCT-402`, `FCT-403`,
 * `FCT-404`, `FCT-405`, `RG-011`, `RG-012`, `RG-015`, `RG-016`, `RG-019`,
 * `CTX-04`, `NFR-07`.
 *
 * ## Ce que le panneau permet
 *
 * - de composer un paiement **en espèces** avec les **coupures
 *   camerounaises** `500 / 1 000 / 2 000 / 5 000 / 10 000 FCFA` et une
 *   **saisie libre** (`FCT-402`) ;
 * - de composer un paiement **MTN MoMo** ou **Orange Money**, avec sa
 *   **référence de transaction** (`FCT-403`, `CTX-05`) ;
 * - de composer une vente à **crédit** : **client obligatoire** (recherche
 *   par nom ou par téléphone), **encours** et **plafond** affichés, **date
 *   d'échéance** obligatoire (`FCT-404`, `RG-015`, `RG-016`) ;
 * - de **voir la couverture du total en temps réel** : la somme des modes
 *   est affichée, et le contrôle de **couverture exacte** est visible avant
 *   toute validation (`FCT-405`) ;
 * - de **voir la monnaie à rendre en temps réel**, avant toute validation
 *   (`RG-012`, `A3`) ;
 * - de **vérifier le plan côté serveur** : le serveur recalcule le total du
 *   ticket sur le catalogue courant, **re-resout le client crédité** et
 *   vérifie que le paiement est complet (`RG-011`, `A1`).
 *
 * ## Ce que le panneau ne fait pas
 *
 * Il **n'encaisse rien** : la vente, ses lignes de paiement, ses
 * mouvements de stock et la dette sont écrits par `P3.8`, dans **une seule**
 * transaction (`RG-001`, `A9`). Le panneau prépare et fait **vérifier** le
 * plan ; il ne produit aucune écriture.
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
   * paiement, aucun mouvement de stock, aucune dette (`A9`).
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
    payment.totals.coveredCents < payment.totals.totalCents;

  /*
   * Le refus affiché est le plus **grave** des deux : le refus du dernier
   * geste (saisie, montant, référence, client) primes sur le refus calculé
   * du plan (caisse fermée, panier vide, surpaiement mobile).
   */
  const refusal = payment.error ?? payment.planError;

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
  const creditCustomer = payment.planCredit?.customer ?? payment.creditCustomer;
  const creditRemainingCents =
    creditCustomer === null
      ? null
      : remainingCreditCents({
          outstandingCents: creditCustomer.outstandingCents,
          creditLimitCents: creditCustomer.creditLimitCents,
          creditAmountCents: payment.totals.creditCents,
        });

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
        Choix du mode de paiement — `FCT-402` (espèces), `FCT-403` (MTN
        MoMo / Orange Money) et `FCT-404` (crédit).
      */}
      <div
        role="group"
        aria-label={t("modes.label")}
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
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
      ) : payment.draftMethod === "CREDIT" ? (
        <div className="flex flex-col gap-3">
          {/*
            **Sélection du client** — `FCT-404`, `RG-016`, `A2`, `A8`. La
            recherche porte sur le **nom** ou le **téléphone** ; chaque
            résultat affiche l'**encours** et le **plafond** du client.
          */}
          <div className="flex flex-col gap-2">
            <Label htmlFor="pos-payment-credit-search">
              {t("credit.search")}
            </Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="pos-payment-credit-search"
                autoComplete="off"
                value={payment.creditSearchTerm}
                aria-describedby="pos-payment-credit-search-hint"
                onChange={(event) => {
                  payment.setCreditSearchTerm(event.target.value);
                }}
              />
              <Button
                variant="secondary"
                disabled={payment.creditSearchPending}
                onClick={() => {
                  payment.searchCreditCustomers();
                }}
              >
                {payment.creditSearchPending
                  ? t("credit.searching")
                  : t("credit.searchButton")}
              </Button>
            </div>
            <p
              id="pos-payment-credit-search-hint"
              className="text-xs text-muted-foreground"
            >
              {t("credit.searchHint")}
            </p>
          </div>

          {payment.creditResults.length === 0 ? null : (
            <ul
              aria-label={t("credit.results")}
              className="flex flex-col gap-2"
            >
              {payment.creditResults.map((customer) => (
                <li key={customer.id}>
                  <Button
                    variant="outline"
                    className="h-auto w-full flex-col items-start gap-1 py-3 text-left"
                    aria-pressed={
                      creditCustomer?.id === customer.id &&
                      payment.planCredit === null
                    }
                    onClick={() => {
                      payment.selectCreditCustomer(customer);
                    }}
                  >
                    <span className="text-sm font-medium">{customer.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {customer.phone}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t("credit.outstanding")} :{" "}
                      {formatCartFCFA(customer.outstandingCents)} ·{" "}
                      {t("credit.limit")} :{" "}
                      {formatCartFCFA(customer.creditLimitCents)}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {payment.creditResults.length === 0 &&
          payment.creditSearched &&
          !payment.creditSearchPending ? (
            <p className="text-sm text-muted-foreground">
              {t("credit.noResults")}
            </p>
          ) : null}

          {/*
            **Client sélectionné** — `A2`, `A8`. L'encours, le plafond et le
            crédit restant sont affichés : le caissier voit ce que la vente
            consomme du plafond du client.
          */}
          {creditCustomer === null ? (
            <p className="text-sm text-muted-foreground">
              {t("credit.noCustomer")}
            </p>
          ) : (
            <div className="flex flex-col gap-1 rounded-2xl bg-secondary/60 px-4 py-3">
              <p className="text-sm font-medium">
                {t("credit.selected", { name: creditCustomer.name })}
              </p>
              <p className="text-xs text-muted-foreground">
                {creditCustomer.phone}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("credit.outstanding")} :{" "}
                {formatCartFCFA(creditCustomer.outstandingCents)} ·{" "}
                {t("credit.limit")} :{" "}
                {formatCartFCFA(creditCustomer.creditLimitCents)}
              </p>
              {creditRemainingCents === null ? null : (
                <p className="text-xs font-medium">
                  {t("credit.remaining")} :{" "}
                  {formatCartFCFA(creditRemainingCents)}
                </p>
              )}
            </div>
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
                className="text-xs text-muted-foreground"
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
              className="text-xs text-muted-foreground"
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

        {/*
          Le **crédit figé** dans le ticket — `A2`, `A4`. Le client et
          l'échéance ne changent plus : le serveur les relit de toute façon.
        */}
        {payment.planCredit === null ? null : (
          <p className="text-xs text-muted-foreground">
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
        <h4 className="text-sm font-semibold">{t("split.title")}</h4>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{t("split.cash")}</span>
          <Amount value={centsToDecimalString(payment.totals.cashCents)} />
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{t("split.momo")}</span>
          <Amount value={centsToDecimalString(payment.totals.momoCents)} />
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{t("split.orange")}</span>
          <Amount value={centsToDecimalString(payment.totals.orangeCents)} />
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{t("split.credit")}</span>
          <Amount value={centsToDecimalString(payment.totals.creditCents)} />
        </div>

        <div className="flex items-center justify-between text-base font-semibold">
          <span>{t("split.covered")}</span>
          <Amount value={centsToDecimalString(coveredCents)} />
        </div>

        <p
          aria-live="polite"
          className="text-xs font-medium text-muted-foreground"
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
        className="flex flex-col gap-1 rounded-2xl bg-secondary/60 px-4 py-3"
      >
        <div className="flex items-center justify-between text-base font-semibold">
          <span>{t("totals.received")}</span>
          <Amount value={centsToDecimalString(payment.totals.receivedCents)} />
        </div>

        {/*
          Le **montant crédité** est affiché à part : il ne rapporte aucun
          argent à la caisse (`RG-019`).
        */}
        {payment.totals.creditCents > 0 ? (
          <div className="flex items-center justify-between text-base font-semibold">
            <span>{t("totals.credit")}</span>
            <Amount value={centsToDecimalString(payment.totals.creditCents)} />
          </div>
        ) : null}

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
        tiroir de la caisse, et qu'un crédit n'y entre pas non plus
        (`RG-019`).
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
        ticket sur le catalogue courant, **re-resout le client crédité** et
        refuse un paiement incomplet (`RG-011`), un paiement mobile sans
        référence (`FCT-403`), un crédit sans client ou hors plafond
        (`RG-015`, `RG-016`).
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
