"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Amount } from "@/components/ui/amount";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { callServerAction } from "@/lib/action-result";
import {
  EXPENSE_COUNTERPASS_REASON_MIN_LENGTH,
  EXPENSE_ERROR_MESSAGE_KEYS,
  type ExpenseErrorCode,
} from "@/lib/expenses-types";
import { counterpassExpenseAction } from "@/server/expenses/actions";

/**
 * Action de **contre-passation** d'une dépense — `FCT-801` (CDC v2.25),
 * `D6`, `D9` et `D16` de l'architecte (sous-lot `P4.3 bis`).
 *
 * ## Ce que l'action fait — et ne fait pas
 *
 * Elle **écrit** une écriture d'annulation append-only : la dépense
 * d'origine n'est **ni modifiée ni supprimée** (`D1`). L'écran ne propose
 * donc **aucune** édition ni suppression de dépense (`D12`).
 *
 * ## Le motif est **obligatoire** (`D6`)
 *
 * Le dialogue ne demande qu'une chose : le **motif** de l'annulation, d'au
 * moins trois caractères. L'indication du minimum est affichée sous le
 * champ.
 *
 * ## Le refus est **explicite** (`D3`)
 *
 * Une dépense déjà contre-passée est refusée par le **serveur**, avec un code
 * typé ; l'interface le traduit (`I18N-03`). Le bouton n'est jamais désactivé
 * hors opération en cours : l'utilisateur peut toujours tenter l'action, et
 * le serveur tranche.
 *
 * ## Le résultat s'affiche **sans rechargement de page** (`D16`)
 *
 * La Server Action révalide le registre ; le client rafraîchit la route :
 * la ligne porte alors son badge « contre-passée », son motif et sa date.
 */

/** Propriétés de l'action de contre-passation. */
export interface ExpenseCounterpassProps {
  /** Identifiant de la dépense à contre-passer. */
  readonly expenseId: string;
  /** Titre de la dépense (rappelé dans le dialogue). */
  readonly expenseTitle: string;
  /** Montant annulé (chaîne décimale exacte). */
  readonly amount: string;
}

/**
 * Action de contre-passation d'une dépense.
 *
 * @param props Propriétés de l'action.
 * @returns L'action et son dialogue de saisie du motif.
 */
export function ExpenseCounterpass({
  expenseId,
  expenseTitle,
  amount,
}: ExpenseCounterpassProps) {
  const t = useTranslations("expenses");
  const router = useRouter();

  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [errorCode, setErrorCode] = useState<ExpenseErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Soumet la contre-passation.
   */
  async function handleSubmit(): Promise<void> {
    const formData = new FormData();
    formData.set("expenseId", expenseId);
    formData.set("reason", reason);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await callServerAction(
        () => counterpassExpenseAction(formData),
        { ok: false, code: "forbidden", counterpassId: null },
      );

      if (!result.ok) {
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setIsOpen(false);
      setReason("");
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {t("counterpass.action")}
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("counterpass.dialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("counterpass.dialogDescription", { title: expenseTitle })}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <p className="type-body text-muted-foreground">
              {t("counterpass.cancelledAmount")}
            </p>
            <Amount value={amount} />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={`counterpass-reason-${expenseId}`}>
              {t("counterpass.reason")}
            </Label>
            <Input
              id={`counterpass-reason-${expenseId}`}
              name="reason"
              autoComplete="off"
              minLength={EXPENSE_COUNTERPASS_REASON_MIN_LENGTH}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
            <p className="type-caption text-muted-foreground">
              {t("counterpass.reasonHint")}
            </p>
          </div>

          {errorCode === null ? null : (
            <p
              role="alert"
              className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
            >
              {t(EXPENSE_ERROR_MESSAGE_KEYS[errorCode])}
            </p>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsOpen(false);
              }}
              disabled={isSubmitting}
            >
              {t("counterpass.cancel")}
            </Button>
            <Button
              onClick={() => {
                void handleSubmit();
              }}
              disabled={isSubmitting}
            >
              {isSubmitting
                ? t("counterpass.submitting")
                : t("counterpass.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
