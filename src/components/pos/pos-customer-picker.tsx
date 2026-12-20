"use client";

import { UserRound, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCartFCFA } from "@/lib/pos-cart";

import { usePosPayment } from "./pos-payment-provider";
import { LoyaltyConversionEntry } from "./loyalty-conversion";

/**
 * Sélection **optionnelle** du client de la vente — `FCT-310`, `A8`.
 *
 * ## Le client est **optionnel**
 *
 * Une vente sans client reste **valable** : le sélecteur n'impose rien, il
 * **propose**. Le client choisi est celui **du ticket** : il est associé à la
 * vente — et rapporte donc des **points de fidélité** (`FCT-702`) — et il
 * devient le **client crédité** dès qu'une ligne de crédit est engagée
 * (`FCT-404`).
 *
 * ## Le caissier voit ses **points** et son **encours** (`FCT-310`)
 *
 * Les deux valeurs sont **relues par le serveur** à chaque recherche : le
 * caissier décide donc sur des chiffres **exacts**, jamais annoncés par le
 * client (`A8`).
 */
export function PosCustomerPicker() {
  const t = useTranslations("pos.sale.customer");
  const payment = usePosPayment();

  const customer = payment.planCredit?.customer ?? payment.customer;

  return (
    <div className="flex flex-col gap-2 rounded-card border border-border-subtle p-3">
      <p className="type-body font-semibold">{t("label")}</p>

      <Label htmlFor="pos-sale-customer-search">{t("search")}</Label>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="pos-sale-customer-search"
          autoComplete="off"
          value={payment.customerSearchTerm}
          aria-describedby="pos-sale-customer-search-hint"
          onChange={(event) => {
            payment.setCustomerSearchTerm(event.target.value);
          }}
        />
        <Button
          variant="secondary"
          disabled={payment.customerSearchPending}
          onClick={() => {
            payment.searchCustomers();
          }}
        >
          {payment.customerSearchPending ? t("searching") : t("searchButton")}
        </Button>
      </div>

      <p
        id="pos-sale-customer-search-hint"
        className="type-caption text-muted-foreground"
      >
        {t("searchHint")}
      </p>

      {payment.customerResults.length === 0 ? null : (
        <ul aria-label={t("results")} className="flex flex-col gap-2">
          {payment.customerResults.map((result) => (
            <li key={result.id}>
              <Button
                variant="outline"
                className="h-auto w-full flex-col items-start gap-1 py-3 text-left"
                aria-pressed={customer?.id === result.id}
                onClick={() => {
                  payment.selectCustomer(result);
                }}
              >
                <span className="type-body font-medium">{result.name}</span>
                <span className="type-caption text-muted-foreground">
                  {result.phone}
                </span>
                <span className="type-caption text-amount text-muted-foreground">
                  {t("loyalty")} : {result.loyaltyPoints} · {t("outstanding")} :{" "}
                  {formatCartFCFA(result.outstandingCents)} · {t("limit")} :{" "}
                  {formatCartFCFA(result.creditLimitCents)}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      )}

      {payment.customerResults.length === 0 &&
      payment.customerSearched &&
      !payment.customerSearchPending ? (
        <p className="type-body text-muted-foreground">{t("noResults")}</p>
      ) : null}

      {/*
        Le **client retenu** : ses points de fidélité et son encours sont
        affichés au moment du choix (`FCT-310`).
      */}
      {customer === null ? (
        <p className="type-body text-muted-foreground">{t("noCustomer")}</p>
      ) : (
        <div className="flex flex-col gap-1 rounded-control bg-surface-2 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 type-body font-medium">
              <UserRound aria-hidden="true" className="size-4" />
              {t("selected", { name: customer.name })}
            </p>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("remove")}
              onClick={() => {
                payment.selectCustomer(null);
              }}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
          <p className="type-caption text-muted-foreground">{customer.phone}</p>
          <p className="type-caption text-amount text-muted-foreground">
            {t("loyalty")} : {customer.loyaltyPoints} · {t("outstanding")} :{" "}
            {formatCartFCFA(customer.outstandingCents)} · {t("limit")} :{" "}
            {formatCartFCFA(customer.creditLimitCents)}
          </p>

          {/*
            La **conversion des points de fidélité** en remise (`FCT-702`) :
            elle n'est rendue que si elle est **applicable** — client
            sélectionné, solde de points positif, valeur du point positive
            (`D1`).
          */}
          <LoyaltyConversionEntry />
        </div>
      )}
    </div>
  );
}
