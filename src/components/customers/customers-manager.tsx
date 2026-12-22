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
import { IllustratedEmptyState } from "@/components/analytics/illustrated-empty-state";
import { SkeletonRows } from "@/components/analytics/pattern-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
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
 * l'architecte (sous-lot `P4.1`), et `CDC v2.32` § 4.3 (phase `P10.3`).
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
 *
 * ## La restructuration de la section (`P10.3`)
 *
 * - **grappe** : la liste est une `card` (plan 1, bordure 1 px, `elev-1`)
 *   dont l'**en-tête** porte le titre de la section et l'**action primaire**
 *   (« Nouveau client ») ;
 * - **action primaire unique** : « Nouveau client » est le **seul** bouton de
 *   marque de l'écran ; « Historique » est en `outline`, « Modifier » et
 *   « Supprimer » en `ghost` ;
 * - **squelette** : la liste affiche un **squelette** pendant la navigation
 *   (recherche différée, changement de page) — le contenu ne clignote pas ;
 * - **état vide illustré** : une liste vide est **illustrée** (SVG inline),
 *   avec l'action qui la fait apparaître ;
 * - **grille** : les fiches clients sont posées en **grille** (deux colonnes
 *   dès la tablette) et non en pile : la densité de l'écran augmente sans
 *   réduire la cible tactile ;
 * - **dette alignée** : l'encours reste **aligné à droite** en chiffres
 *   tabulaires (`UI-04`), la jauge porte le **plafond** (`FCT-703`).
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
  const tTables = useTranslations("tables");
  const tToast = useTranslations("toast");
  const router = useRouter();
  const toast = useToast();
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
    const isCreate = mode === "create";
    const action = isCreate ? onCreate : onUpdate;

    const result = await callServerAction(
      () => action(formData),
      { ok: false, code: "access-denied", targetId: null },
    );

    if (result.ok) {
      /*
       * La **création** est confirmée par un **toast** : c'est la seule
       * écriture qui ouvre une fiche nouvelle, et l'opérateur en a besoin
       * immédiatement — y compris quand la fiche est déjà hors champ.
       */
      if (isCreate) {
        toast.success(tToast("clientSaved"));
      }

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
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle>{tTables("customers.title")}</CardTitle>
            <p aria-live="polite" className="type-caption text-muted-foreground">
              {t("search.resultCount", { count: total })}
            </p>
          </div>

          {/*
           * L'**action primaire unique** de l'écran (`P10.3`) : « Nouveau
           * client ». C'est le **seul** bouton de marque — les actions de
           * fiche restent en `outline` ou en `ghost`.
           */}
          {canManage ? (
            <Button
              onClick={() => {
                openCreate();
              }}
            >
              <UserPlus aria-hidden="true" />
              {t("list.create")}
            </Button>
          ) : null}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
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
            <p className="type-caption text-muted-foreground">{t("search.hint")}</p>
          </div>

          {isPending ? (
            /*
             * Le **squelette** remplace la liste pendant la navigation : la
             * forme de la donnée qui arrive est déjà visible, et le contenu
             * ne clignote pas (`P10.3`).
             */
            <SkeletonRows rows={3} />
          ) : customers.length === 0 ? (
            <IllustratedEmptyState
              variant="customers"
              title={t("empty.title")}
              description={t("empty.description")}
              action={
                canManage ? (
                  <Button
                    onClick={() => {
                      openCreate();
                    }}
                  >
                    <UserPlus aria-hidden="true" />
                    {t("list.create")}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {customers.map((customer) => (
                <li key={customer.id}>
                  <Card className="flex h-full flex-col gap-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-col gap-1">
                        <p className="type-heading truncate text-foreground">
                          {customer.name}
                        </p>
                        <p className="type-body truncate text-muted-foreground">
                          {customer.phone}
                          {customer.address === null
                            ? ""
                            : ` · ${customer.address}`}
                        </p>
                        <p className="type-caption truncate text-muted-foreground">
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
                        <Badge variant="secondary">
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
                     * Les actions de fiche : « Historique » en `outline`
                     * (navigation), « Modifier » et « Supprimer » en `ghost`.
                     * La suppression est **confirmée** par un dialogue
                     * (`FCT-701`) : aucun bouton n'est désactivé hors
                     * opération en cours (`AD-08`).
                     */}
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/customers/${customer.id}`}>
                          <History aria-hidden="true" />
                          {t("list.history")}
                        </Link>
                      </Button>

                      {canManage ? (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              openEdit(customer);
                            }}
                          >
                            <Pencil aria-hidden="true" />
                            {t("list.edit")}
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive-text enabled:hover:text-destructive-text"
                            onClick={() => {
                              setToDelete(customer);
                            }}
                          >
                            <Trash2 aria-hidden="true" />
                            {t("list.delete")}
                          </Button>
                        </>
                      ) : null}
                    </div>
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

              <span className="type-body text-muted-foreground">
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
        </CardContent>
      </Card>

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
