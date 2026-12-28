"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Filter, Printer, RotateCcw } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CsvExportButton } from "@/components/ui/csv-export-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { exportSalesJournalCsvAction } from "@/server/sales/sales-journal-actions";
import {
  SALES_JOURNAL_PAYMENT_METHODS,
  SALES_JOURNAL_STATUSES,
  buildSalesJournalHref,
  buildSalesJournalPrintHref,
  isSalesJournalPaymentMethod,
  isSalesJournalStatus,
  salesJournalPaymentMethodLabelKey,
  salesJournalStatusLabelKey,
  type SalesJournalCustomerOption,
  type SalesJournalQueryState,
} from "@/server/sales/sales-journal-domain";

/**
 * Filtres du **journal des ventes** — `FCT-312`, décisions `D6` et `D7` de
 * l'architecte.
 *
 * ## Les filtres sont **cumulables** et **serveur** (`D6`)
 *
 * L'état vit dans l'**URL** : le composant ne fait que réécrire cette URL.
 * Le filtrage est appliqué **en base** par le serveur — le client ne reçoit
 * jamais la liste complète, mais **une page**.
 *
 * ## L'export porte **les filtres appliqués** (`D6`)
 *
 * Le bouton d'export est produit par la primitive `CsvExportButton` : il
 * déclenche une Server Action qui **rejoue** les filtres côté serveur. Le
 * fichier downloaded contient donc exactement les ventes affichées.
 *
 * ## La vue d'impression porte **les mêmes filtres**
 *
 * Le lien d'impression mène à `/reports/sales/print` avec la même query
 * string : l'imprimé montre donc ce que le lecteur vient de consulter.
 *
 * ## Cibles tactiles **≥ 48 px** (`NFR-07`)
 *
 * Les déclencheurs, champs et boutons s'appuient sur les primitives du
 * design system, dont la taille est garantie par construction.
 */

/** Valeur sentinelle du sélecteur « sans filtre ». */
const ALL_VALUE = "__all__";

/** Propriétés du formulaire de filtres. */
export interface SalesJournalFiltersProps {
  /** État de filtration courant (issu de l'URL). */
  readonly state: SalesJournalQueryState;
  /** Caisses proposées par le filtre « caisse ». */
  readonly registers: readonly {
    readonly id: string;
    readonly name: string;
    readonly isActive: boolean;
  }[];
  /** Caissiers proposés par le filtre « caissier ». */
  readonly cashiers: readonly { readonly id: string; readonly name: string }[];
  /** Clients proposés par le filtre « client ». */
  readonly customers: readonly SalesJournalCustomerOption[];
}

/**
 * Formulaire de filtres du journal des ventes.
 *
 * @param props Propriétés du formulaire.
 * @returns Le formulaire.
 */
export function SalesJournalFilters({
  state,
  registers,
  cashiers,
  customers,
}: SalesJournalFiltersProps) {
  const t = useTranslations("pos.report.sales");
  /*
   * L'état **actif / désactivé** d'une caisse est déjà traduit dans le
   * namespace `registers` (`registers.state.disabled`) : la clé est
   * **réutilisée**, jamais recopiée (parité stricte FR/EN).
   */
  const tRegisters = useTranslations("registers");
  const router = useRouter();
  const [, startFiltering] = useTransition();

  const [register, setRegister] = useState(state.registerId ?? ALL_VALUE);
  const [cashier, setCashier] = useState(state.cashierId ?? ALL_VALUE);
  const [payment, setPayment] = useState(state.paymentMethod ?? ALL_VALUE);
  const [customer, setCustomer] = useState(state.customerId ?? ALL_VALUE);
  const [status, setStatus] = useState(state.status ?? ALL_VALUE);
  const [from, setFrom] = useState(state.from ?? "");
  const [to, setTo] = useState(state.to ?? "");

  /**
   * Navigue vers une nouvelle URL du journal.
   *
   * @param next État de filtration cible.
   */
  function navigate(next: SalesJournalQueryState): void {
    startFiltering(() => {
      router.push(buildSalesJournalHref(next));
    });
  }

  /**
   * Applique les filtres saisis.
   */
  function handleApply(): void {
    navigate({
      registerId: register === ALL_VALUE ? null : register,
      cashierId: cashier === ALL_VALUE ? null : cashier,
      paymentMethod:
        payment === ALL_VALUE || !isSalesJournalPaymentMethod(payment)
          ? null
          : payment,
      customerId: customer === ALL_VALUE ? null : customer,
      status:
        status === ALL_VALUE || !isSalesJournalStatus(status) ? null : status,
      from: from.length === 0 ? null : from,
      to: to.length === 0 ? null : to,
      page: 1,
    });
  }

  /**
   * Efface les filtres et revient à la première page.
   */
  function handleReset(): void {
    setRegister(ALL_VALUE);
    setCashier(ALL_VALUE);
    setPayment(ALL_VALUE);
    setCustomer(ALL_VALUE);
    setStatus(ALL_VALUE);
    setFrom("");
    setTo("");

    navigate({
      registerId: null,
      cashierId: null,
      paymentMethod: null,
      customerId: null,
      status: null,
      from: null,
      to: null,
      page: 1,
    });
  }

  /**
   * Construit les données du formulaire d'export.
   *
   * Les filtres **appliqués** (et non les saisies) sont transmis : le
   * fichier exporté est donc celui que l'écran montre.
   *
   * @returns Les données du formulaire.
   */
  function buildExportFormData(): FormData {
    const formData = new FormData();

    formData.set("from", state.from ?? "");
    formData.set("to", state.to ?? "");
    formData.set("register", state.registerId ?? "");
    formData.set("cashier", state.cashierId ?? "");
    formData.set("payment", state.paymentMethod ?? "");
    formData.set("customer", state.customerId ?? "");
    formData.set("status", state.status ?? "");

    return formData;
  }

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>{t("filters.title")}</CardTitle>

        <div className="flex flex-wrap items-center gap-2">
          {/*
           * « Filtrer » est l'**action primaire** de l'écran ; «
           * Réinitialiser » reste en `ghost` — elle n'écrit rien.
           */}
          <Button
            onClick={() => {
              handleApply();
            }}
          >
            <Filter aria-hidden="true" />
            {t("filters.apply")}
          </Button>

          <Button
            variant="ghost"
            onClick={() => {
              handleReset();
            }}
          >
            <RotateCcw aria-hidden="true" />
            {t("filters.reset")}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="sales-journal-filter-register">
              {t("filters.register")}
            </Label>
            <Select
              value={register}
              onValueChange={(value) => {
                setRegister(value);
              }}
            >
              <SelectTrigger id="sales-journal-filter-register">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>
                  {t("filters.allRegisters")}
                </SelectItem>
                {registers.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.isActive
                      ? option.name
                      : `${option.name} — ${tRegisters("state.disabled")}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="sales-journal-filter-cashier">
              {t("filters.cashier")}
            </Label>
            <Select
              value={cashier}
              onValueChange={(value) => {
                setCashier(value);
              }}
            >
              <SelectTrigger id="sales-journal-filter-cashier">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>
                  {t("filters.allCashiers")}
                </SelectItem>
                {cashiers.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="sales-journal-filter-payment">
              {t("filters.payment")}
            </Label>
            <Select
              value={payment}
              onValueChange={(value) => {
                setPayment(value);
              }}
            >
              <SelectTrigger id="sales-journal-filter-payment">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>
                  {t("filters.allPayments")}
                </SelectItem>
                {SALES_JOURNAL_PAYMENT_METHODS.map((method) => (
                  <SelectItem key={method} value={method}>
                    {t(salesJournalPaymentMethodLabelKey(method))}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="sales-journal-filter-customer">
              {t("filters.customer")}
            </Label>
            <Select
              value={customer}
              onValueChange={(value) => {
                setCustomer(value);
              }}
            >
              <SelectTrigger id="sales-journal-filter-customer">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>
                  {t("filters.allCustomers")}
                </SelectItem>
                {customers.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="sales-journal-filter-status">
              {t("filters.status")}
            </Label>
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value);
              }}
            >
              <SelectTrigger id="sales-journal-filter-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>
                  {t("filters.allStatuses")}
                </SelectItem>
                {SALES_JOURNAL_STATUSES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(salesJournalStatusLabelKey(value))}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="sales-journal-filter-from">{t("filters.from")}</Label>
            <Input
              id="sales-journal-filter-from"
              type="date"
              autoComplete="off"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
              }}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="sales-journal-filter-to">{t("filters.to")}</Label>
            <Input
              id="sales-journal-filter-to"
              type="date"
              autoComplete="off"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
              }}
            />
          </div>
        </div>

        <p className="type-caption text-muted-foreground">{t("filters.hint")}</p>

        <div className="flex flex-wrap items-center gap-3">
          {/*
           * L'export est produit **côté serveur** (`D6`) : le bouton ne fait
           * que déclencher l'action et télécharger le fichier.
           */}
          <CsvExportButton
            label={t("exports.csv")}
            pendingLabel={t("exports.exporting")}
            errorLabel={t("exports.failed")}
            onExport={() => {
              return exportSalesJournalCsvAction(buildExportFormData());
            }}
          />

          {/*
           * La vue d'impression porte **les mêmes filtres** : le lien est
           * construit à partir de l'état appliqué.
           */}
          <Button variant="outline" asChild>
            <Link href={buildSalesJournalPrintHref(state)}>
              <Printer aria-hidden="true" />
              {t("exports.print")}
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
