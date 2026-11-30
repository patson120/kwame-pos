"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  History,
  Pencil,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";

import { CreditGaugeView } from "@/components/customers/credit-gauge";
import { CustomerDeleteDialog } from "@/components/customers/customer-delete-dialog";
import {
  CustomerFormDialog,
  type CustomerFormMode,
} from "@/components/customers/customer-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { callServerAction } from "@/lib/action-result";
import { buildCustomersHref, type CustomersQueryState } from "@/lib/customers-query";
import { formatFCFA } from "@/lib/format";
import type { CustomerActionResult } from "@/lib/customers-messages";
import {
  CUSTOMER_DEBT_LEVEL_LABEL_KEYS,
  CUSTOMER_LANGUAGE_LABEL_KEYS,
  type CustomerListItem,
} from "@/lib/customers-types";

/**
 * **Liste des clients** — `FCT-701`, `FCT-703`, décisions `D2` et `D12` de
 * l'architecte (sous-lot `P4.1`).
 *
 * ## La recherche et la pagination sont **serveur**
 *
 * L'état vit dans l'**URL** (`?q=…&sort=…&page=…`) : le filtrage, le tri et
 * la pagination sont appliqués **en base**, jamais sur un tableau déjà
 * chargé. La recherche est **différée de 200 ms** — sous le seuil de 250 ms
 * exigé par `D12`.
 *
 * ## Les écritures passent par des Server Actions — `NFR-03`
 *
 * Le panneau n'accède **jamais** à la base : il déclenche les Server Actions
 * du module clients (permissions **revérifiées côté serveur**), puis
 * rafraîchit l'affichage pour refléter l'état réel en base.
 *
 * ## Les actions sont **injectées** par l'écran (`D2`, sous-lot `P7.2`)
 *
 * Le panneau **n'importe aucun module `"use server"`** : les trois actions
 * du carnet lui sont **injectées** par la page `/customers` (composant
 * serveur). Un composant client qui importe un module `"use server"` force
 * Next.js à extraire le manifeste d'actions dans un **chunk commun** aux
 * écrans qui partagent ce composant — c'est ce chunk qui avait fait échouer
 * les preuves `P41` et `P42A` (`AN-P6.2BIS-1`).
 *
 * ## Les points de fidélité sont **en lecture seule** (`D2`)
 *
 * Le solde de points est affiché, mais il n'est **jamais** modifiable : les
 * points se gagnent par les ventes, et une écriture manuelle serait une
 * porte d'entrée à la fraude.
 */

/** Délai de déclenchement de la recherche différée (ms) — `D12`. */
const SEARCH_DEBOUNCE_MS = 200;

/** Propriétés du panneau clients. */
export interface CustomersManagerProps {
  /** Clients de la page demandée. */
  readonly customers: readonly CustomerListItem[];
  /** Nombre total de clients correspondant à la recherche. */
  readonly total: number;
  /** Page courante (1-based). */
  readonly page: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
  /** État de recherche courant (issu de l'URL). */
  readonly state: CustomersQueryState;
  /** `true` si la session peut créer, modifier et supprimer un client. */
  readonly canManage: boolean;
  /**
   * Création d'un client — action **injectée** par l'écran (`D2`).
   *
   * Le panneau **n'importe aucun module `"use server"`** : c'est la page
   * `/customers` (composant serveur) qui porte la référence.
   */
  readonly onCreate: (formData: FormData) => Promise<CustomerActionResult>;
  /**
   * Modification d'un client — action **injectée** par l'écran (`D2`).
   */
  readonly onUpdate: (formData: FormData) => Promise<CustomerActionResult>;
  /**
   * Suppression d'un client — action **injectée** par l'écran (`D2`).
   */
  readonly onDelete: (formData: FormData) => Promise<CustomerActionResult>;
}

/**
 * Liste des clients.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function CustomersManager({
  customers,
  total,
  page,
  pageCount,
  state,
  canManage,
  onCreate,
  onUpdate,
  onDelete,
}: CustomersManagerProps) {
  const t = useTranslations("customers");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [term, setTerm] = useState(state.search);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [mode, setMode] = useState<CustomerFormMode>("create");
  const [edited, setEdited] = useState<CustomerListItem | null>(null);
  const [toDelete, setToDelete] = useState<CustomerListItem | null>(null);

  /**
   * Navigue vers une nouvelle URL de l'écran clients.
   *
   * @param next État de recherche cible.
   */
  const navigate = useCallback(
    (next: CustomersQueryState): void => {
      startTransition(() => {
        router.push(buildCustomersHref(next));
      });
    },
    [router],
  );

  // Le terme saisi suit l'état de l'URL : une navigation (retour arrière,
  // lien partageable) réaligne le champ sur la recherche affichée.
  useEffect(() => {
    setTerm(state.search);
  }, [state.search]);

  // Recherche différée : la frappe ne déclenche qu'une requête, après une
  // courte pause — le délai reste **sous 250 ms** (`D12`).
  useEffect(() => {
    if (term === state.search) {
      return;
    }

    const timer = setTimeout(() => {
      navigate({ ...state, search: term, page: 1 });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [navigate, state, term]);

  /**
   * Ouvre le formulaire de création.
   */
  function openCreate(): void {
    setMode("create");
    setEdited(null);
    setIsFormOpen(true);
  }

  /**
   * Ouvre le formulaire de modification.
   *
   * @param customer Client à modifier.
   */
  function openEdit(customer: CustomerListItem): void {
    setMode("edit");
    setEdited(customer);
    setIsFormOpen(true);
  }

  /**
   * Soumet le formulaire client (création ou modification).
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleSubmit(formData: FormData): Promise<CustomerActionResult> {
    const action = mode === "create" ? onCreate : onUpdate;

    const result = await callServerAction(
      () => action(formData),
      { ok: false, code: "access-denied", targetId: null },
    );

    if (result.ok) {
      router.refresh();
    }

    return result;
  }

  /**
   * Supprime le client sélectionné.
   *
   * @param formData Données du formulaire (`targetId`).
   * @returns Le résultat de la Server Action.
   */
  async function handleDelete(
    formData: FormData,
  ): Promise<CustomerActionResult> {
    const result = await callServerAction(
      () => onDelete(formData),
      { ok: false, code: "access-denied", targetId: null },
    );

    if (result.ok) {
      router.refresh();
    }

    return result;
  }

  return (
    <section className="flex flex-col gap-4" aria-busy={isPending}>
      <div className="flex flex-col gap-3">
        {canManage ? (
          <div>
            <Button
              onClick={() => {
                openCreate();
              }}
            >
              <UserPlus aria-hidden="true" />
              {t("list.create")}
            </Button>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="customer-search">{t("search.label")}</Label>
          <Input
            id="customer-search"
            type="search"
            inputMode="search"
            autoComplete="off"
            value={term}
            onChange={(event) => {
              setTerm(event.target.value);
            }}
          />
          <p className="text-xs text-muted-foreground">{t("search.hint")}</p>
        </div>
      </div>

      <p aria-live="polite" className="text-sm text-muted-foreground">
        {t("search.resultCount", { count: total })}
      </p>

      {customers.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col gap-2 py-8 text-center">
            <p className="font-medium">{t("empty.title")}</p>
            <p className="text-sm text-muted-foreground">{t("empty.description")}</p>
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {customers.map((customer) => (
            <li key={customer.id}>
              <Card>
                <CardContent className="flex flex-col gap-4 pt-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <p className="font-display text-lg font-semibold">
                        {customer.name}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {customer.phone}
                        {customer.address === null
                          ? ""
                          : ` · ${customer.address}`}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t("list.language", {
                          language: t(
                            CUSTOMER_LANGUAGE_LABEL_KEYS[customer.preferredLang],
                          ),
                        })}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {customer.level === null ? null : (
                        <Badge
                          variant={
                            customer.level === "overdue"
                              ? "destructive"
                              : customer.level === "dueSoon"
                                ? "warning"
                                : "success"
                          }
                        >
                          {t(CUSTOMER_DEBT_LEVEL_LABEL_KEYS[customer.level])}
                        </Badge>
                      )}
                      <Badge variant="outline">
                        {t("list.points", { count: customer.loyaltyPoints })}
                      </Badge>
                    </div>
                  </div>

                  <CreditGaugeView
                    gauge={customer.gauge}
                    consumedLabel={t("list.outstanding", {
                      amount: formatAmount(customer.outstanding),
                    })}
                    limitLabel={formatAmount(customer.creditLimit)}
                  />

                  {/*
                   * L'historique complet du client vit sur une **route
                   * dédiée** (`D1`, `FCT-706`) : le lien y mène, et la page
                   * est partageable. Le lien est proposé à **tous** les
                   * profils qui consultent le carnet : l'historique exige la
                   * permission `debts`, comme la liste.
                   */}
                  <div>
                    <Button variant="outline" asChild>
                      <Link href={`/customers/${customer.id}`}>
                        <History aria-hidden="true" />
                        {t("list.history")}
                      </Link>
                    </Button>
                  </div>

                  {canManage ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        onClick={() => {
                          openEdit(customer);
                        }}
                      >
                        <Pencil aria-hidden="true" />
                        {t("list.edit")}
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => {
                          setToDelete(customer);
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                        {t("list.delete")}
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {pageCount > 1 ? (
        <nav
          aria-label={t("pagination.info", { page, count: pageCount })}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          {page > 1 ? (
            <Button
              variant="outline"
              onClick={() => {
                navigate({ ...state, page: page - 1 });
              }}
            >
              <ChevronLeft aria-hidden="true" />
              {t("pagination.previous")}
            </Button>
          ) : (
            <span />
          )}

          <span className="text-sm text-muted-foreground">
            {t("pagination.info", { page, count: pageCount })}
          </span>

          {page < pageCount ? (
            <Button
              variant="outline"
              onClick={() => {
                navigate({ ...state, page: page + 1 });
              }}
            >
              {t("pagination.next")}
              <ChevronRight aria-hidden="true" />
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}

      <CustomerFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        mode={mode}
        customer={edited}
        onSubmit={handleSubmit}
      />

      <CustomerDeleteDialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setToDelete(null);
          }
        }}
        customer={toDelete}
        onSubmit={handleDelete}
      />
    </section>
  );
}

/**
 * Formate un montant stocké en chaîne décimale pour l'affichage du
 * **montant** seul — `RG-029`.
 *
 * La conversion passe par la **représentation décimale textuelle** : aucun
 * `Float` n'est traversé (`RG-014`).
 *
 * @param value Chaîne décimale exacte.
 * @returns Le montant formaté, sans suffixe de devise.
 */
function formatAmount(value: string): string {
  return formatFCFA(value, { withCurrency: false });
}
