"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { callServerAction } from "@/lib/action-result";
import type {
  CashMovementType,
  CashMovementView,
  ShiftErrorCode,
} from "@/lib/pos-shift";
import { formatShiftDateTime } from "@/lib/pos-shift";
import { recordCashMovementAction } from "@/server/cash/actions";

import { AmountKeypad } from "./amount-keypad";
import { QuickDenominations } from "./quick-denominations";

/**
 * Mouvements de caisse **Pay-In / Pay-Out** — `FCT-202`, `RG-024`.
 *
 * ## Le motif est **obligatoire**
 *
 * `RG-024` : « tout Pay-Out exige un motif (ration, transport, glace…) ».
 * Le motif est donc exigé **côté serveur** (`src/server/cash/guards.ts`), et
 * pas seulement masqué dans l'interface : il est la justification écrite du
 * mouvement, et il figure au Rapport Z (bloc 5).
 *
 * ## Le Pay-Out est déduit de la **trésorerie du shift**
 *
 * Le mouvement entre dans la formule du montant attendu avec un signe
 * négatif (`RG-022`) : il est donc déduit de la caisse du shift. Il n'est
 * **jamais** enregistré comme dépense comptable — le module des dépenses est
 * distinct (`P4.3`) et le double comptage est interdit (`RG-024`).
 *
 * ## Aucun solde n'est affiché
 *
 * L'écran ne montre ni solde, ni total cumulé : ces montants permettraient de
 * reconstituer le montant attendu de la clôture et donc de contourner le
 * Blind Close (`RG-021`, `SEC-03`). Seuls les mouvements **individuels** sont
 * listés.
 */

/** Motifs rapides proposés — `RG-024`. */
const QUICK_REASON_KEYS = [
  "ration",
  "transport",
  "ice",
  "float",
  "change",
] as const;

/** Propriétés du {@link CashMovementPanel}. */
export interface CashMovementPanelProps {
  /** Identifiant du shift. */
  readonly shiftId: string;
  /** Mouvements déjà enregistrés. */
  readonly movements: readonly CashMovementView[];
}

/**
 * Panneau des mouvements de caisse.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function CashMovementPanel({
  shiftId,
  movements,
}: CashMovementPanelProps) {
  const t = useTranslations("pos.shift");
  const locale = useLocale();
  const router = useRouter();
  const [type, setType] = useState<CashMovementType>("PAY_IN");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<ShiftErrorCode | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(): Promise<void> {
    setPending(true);
    setError(null);

    const formData = new FormData();
    formData.set("shiftId", shiftId);
    formData.set("type", type);
    formData.set("amount", amount);
    formData.set("reason", reason);

    const result = await callServerAction(
      () => recordCashMovementAction(formData),
      { ok: false, code: "access-denied", shiftId },
    );

    setPending(false);

    if (!result.ok) {
      setError(result.code);
      return;
    }

    setAmount("");
    setReason("");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("movement.title")}</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div
          role="group"
          aria-label={t("movement.title")}
          className="grid grid-cols-2 gap-2"
        >
          <Button
            variant={type === "PAY_IN" ? "default" : "outline"}
            aria-pressed={type === "PAY_IN"}
            onClick={() => {
              setType("PAY_IN");
            }}
          >
            {t("movement.payIn")}
          </Button>

          <Button
            variant={type === "PAY_OUT" ? "default" : "outline"}
            aria-pressed={type === "PAY_OUT"}
            onClick={() => {
              setType("PAY_OUT");
            }}
          >
            {t("movement.payOut")}
          </Button>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="cash-movement-amount">{t("movement.amount")}</Label>

          <div
            className="flex min-h-16 items-center justify-center rounded-3xl bg-card px-4 py-4 shadow-clay-inset"
            role="status"
            aria-live="polite"
          >
            <Amount
              value={amount}
              className="text-3xl font-semibold tracking-tight"
            />
          </div>

          <QuickDenominations
            value={amount}
            onChange={setAmount}
            disabled={pending}
          />

          <AmountKeypad
            value={amount}
            onChange={setAmount}
            disabled={pending}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="cash-movement-reason">{t("movement.reason")}</Label>

          <Input
            id="cash-movement-reason"
            value={reason}
            maxLength={160}
            disabled={pending}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />

          <p className="text-sm text-muted-foreground">
            {t("movement.reasonHint")}
          </p>

          <div className="flex flex-wrap gap-2">
            {QUICK_REASON_KEYS.map((key) => (
              <Button
                key={key}
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => {
                  setReason(t(`movement.quickReasons.${key}`));
                }}
              >
                {t(`movement.quickReasons.${key}`)}
              </Button>
            ))}
          </div>
        </div>

        {error !== null ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {t(`errors.${error}`)}
          </p>
        ) : null}

        <Button
          className="min-h-touch"
          disabled={pending}
          onClick={() => {
            void submit();
          }}
        >
          {t("movement.submit")}
        </Button>

        <section aria-label={t("movement.listTitle")} className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {t("movement.listTitle")}
          </h4>

          {movements.length === 0 ? (
            <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
              {t("movement.empty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {movements.map((movement) => (
                <li
                  key={movement.id}
                  className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={
                        movement.type === "PAY_IN"
                          ? "success"
                          : movement.type === "REFUND"
                            ? "destructive"
                            : "warning"
                      }
                    >
                      {movement.type === "PAY_IN"
                        ? t("movement.payIn")
                        : movement.type === "REFUND"
                          ? t("movement.refund")
                          : t("movement.payOut")}
                    </Badge>

                    <Amount value={movement.amount} className="font-semibold" />
                  </div>

                  <p className="text-sm">{movement.reason}</p>

                  <p className="text-xs text-muted-foreground">
                    {formatShiftDateTime(
                      movement.createdAt,
                      locale === "en" ? "en" : "fr",
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
