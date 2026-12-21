"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { callServerAction } from "@/lib/action-result";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABEL_KEYS,
  EXPENSE_ERROR_MESSAGE_KEYS,
  type ExpenseCategory,
  type ExpenseErrorCode,
} from "@/lib/expenses-types";
import { recordExpenseAction } from "@/server/expenses/actions";

/**
 * Formulaire de **saisie d'une dépense** — `FCT-801`, `D3`, `D4` et `D18` de
 * l'architecte (sous-lot `P4.3`), et `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Ce que le formulaire ne fait **pas**
 *
 * Il ne valide **rien** de définitif : la catégorie doit être dans la
 * **liste fermée** de sept (`D3`) et le montant doit être strictement
 * positif — mais ces règles sont appliquées **par le serveur**. Le formulaire
 * se contente de **refléter** le code d'erreur renvoyé par la Server
 * Action, traduit dans la langue active (`I18N-03`).
 *
 * ## Les écritures passent par une Server Action (`NFR-03`)
 *
 * Le formulaire n'accède **jamais** à la base : il déclenche la Server
 * Action des dépenses, dont la permission `management` est revérifiée
 * **côté serveur** (`D4`).
 *
 * ## La catégorie est un **choix fermé** (`D3`)
 *
 * La liste déroulante ne propose que les sept catégories de `FCT-801` : la
 * valeur envoyée est la **clé canonique**, jamais traduite en base. Le
 * libellé affiché, lui, est traduit.
 *
 * ## La restructuration (`P10.3`)
 *
 * - **grappe** : la saisie est une `card` (plan 1, bordure 1 px, `elev-1`)
 *   dont l'**en-tête** porte le titre ;
 * - **champs en grille** : la saisie tient sur deux colonnes dès la tablette,
 *   ce qui réduit la hauteur de l'écran sans réduire la cible tactile
 *   (48 px garantis par le design system) ;
 * - **action primaire** : « Enregistrer la dépense » est le bouton de marque
 *   de l'écran ;
 * - **erreur explicite** : le refus du serveur est rendu dans un bandeau
 *   `surface` **destructive**, avec un libellé — jamais la couleur seule.
 */

/** Propriétés du formulaire de dépense. */
export interface ExpenseFormProps {
  /** Date du jour d'affaires, pré-remplie dans le champ « date ». */
  readonly today: string;
  /**
   * Appelé **après** l'enregistrement réussi.
   *
   * L'écran qui porte le formulaire s'en sert pour **rafraîchir** le
   * registre dans une transition — et donc pour afficher un **squelette**
   * pendant le rechargement (`P10.3`). Absente, le formulaire rafraîchit
   * lui-même la route.
   */
  readonly onSaved?: () => void;
}

/**
 * Formulaire de saisie d'une dépense.
 *
 * @param props Propriétés du formulaire.
 * @returns Le formulaire.
 */
export function ExpenseForm({ today, onSaved }: ExpenseFormProps) {
  const t = useTranslations("expenses");
  const router = useRouter();
  const toast = useToast();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("Loyer");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [description, setDescription] = useState("");
  const [errorCode, setErrorCode] = useState<ExpenseErrorCode | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Soumet le formulaire de dépense.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    formData.set("title", title);
    formData.set("category", category);
    formData.set("amount", amount);
    formData.set("date", date);
    formData.set("description", description);

    setIsSubmitting(true);
    setErrorCode(null);
    setIsSaved(false);

    try {
      const result = await callServerAction(
        () => recordExpenseAction(formData),
        { ok: false, code: "forbidden", expenseId: null },
      );

      if (!result.ok) {
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setTitle("");
      setAmount("");
      setDescription("");
      setIsSaved(true);
      toast.success(t("form.saved"));

      /*
       * Le rafraîchissement du registre est laissé à l'écran qui porte le
       * formulaire : c'est lui qui sait afficher le **squelette** pendant le
       * rechargement (`P10.3`).
       */
      if (onSaved !== undefined) {
        onSaved();
        return;
      }

      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("form.legend")}</CardTitle>
      </CardHeader>

      <CardContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="expense-title">{t("form.title")}</Label>
              <Input
                id="expense-title"
                name="title"
                autoComplete="off"
                required
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("form.titleHint")}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="expense-category">{t("form.category")}</Label>
              <Select
                value={category}
                onValueChange={(value) => {
                  setCategory(value as ExpenseCategory);
                }}
              >
                <SelectTrigger id="expense-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(EXPENSE_CATEGORY_LABEL_KEYS[value])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="type-caption text-muted-foreground">
                {t("form.categoryHint")}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="expense-amount">{t("form.amount")}</Label>
              <Input
                id="expense-amount"
                name="amount"
                inputMode="decimal"
                autoComplete="off"
                required
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("form.amountHint")}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="expense-date">{t("form.date")}</Label>
              <Input
                id="expense-date"
                name="date"
                type="date"
                autoComplete="off"
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("form.dateHint")}
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="expense-description">
                {t("form.description")}
              </Label>
              <Input
                id="expense-description"
                name="description"
                autoComplete="off"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("form.descriptionHint")}
              </p>
            </div>
          </div>

          {errorCode === null ? null : (
            <p
              role="alert"
              className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
            >
              {t(EXPENSE_ERROR_MESSAGE_KEYS[errorCode])}
            </p>
          )}

          {/*
           * La confirmation reste **en ligne** (`aria-live`) : elle est lue
           * par les lecteurs d'écran et **reste visible** après la fermeture
           * du toast — qui ne vit que quatre secondes.
           */}
          <p aria-live="polite" className="type-body text-muted-foreground">
            {isSaved ? t("form.saved") : ""}
          </p>

          <div>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t("form.saving") : t("form.submit")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
