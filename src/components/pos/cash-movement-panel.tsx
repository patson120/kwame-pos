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
import { formatFCFA } from "@/lib/format";
import type {
  CashMovementType,
  CashMovementView,
  ShiftErrorCode,
} from "@/lib/pos-shift";
import { formatShiftDateTime } from "@/lib/pos-shift";
import { recordCashMovementAction } from "@/server/cash/actions";

import { AmountKeypad } from "./amount-keypad";
import { PosEmptyState } from "./pos-empty-state";
import { usePosToast } from "./pos-toast";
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
  const { notify } = usePosToast();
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

    /*
     * Le mouvement est enregistré : la confirmation est **éphémère**
     * (`CDC v2.32` § 4.3, pattern « toast »). Le motif reste affiché dans
     * la liste des mouvements, qui est la trace consultable du tiroir.
     */
    notify(
      "success",
      type === "PAY_IN" ? t("movement.payIn") : t("movement.payOut"),
    );

    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("movement.title")}</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {/*
          Le **choix du mouvement** est un sélecteur **segmenté** : les deux
          sens (apport, retrait) sont presented côte à côte, et l'état actif
          est porté par `aria-pressed` **et** par la couleur.
        */}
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
            className="flex min-h-16 items-center justify-center rounded-card border border-border-subtle bg-surface-sunken px-4 py-4"
            role="status"
            aria-live="polite"
          >
            {/*
              Le montant est le **bonheur d'entrée** de l'écran : il porte
              le rôle `display` (30/36) et des chiffres **tabulaires** —
              `UI-04`.
            */}
            <span className="type-display text-amount text-foreground">
              {formatFCFA(amount)}
            </span>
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

          <p className="type-body text-muted-foreground">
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
          <p
            role="alert"
            className="rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
          >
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

        {/*
          La **liste** des mouvements est une liste de consultation : elle est
          donc en **densité compacte** (36 px) — jamais sur une cible tactile
          (`CDC v2.32` § 4.3, n° 8). Les montants sont alignés à droite en
          chiffres tabulaires.
        */}
        <section
          aria-label={t("movement.listTitle")}
          className="flex flex-col gap-2"
          data-density="compact"
        >
          <h4 className="type-heading text-foreground">{t("movement.listTitle")}</h4>

          {movements.length === 0 ? (
            <PosEmptyState variant="list" title={t("movement.empty")} />
          ) : (
            <ul className="flex flex-col gap-2">
              {movements.map((movement) => (
                <li
                  key={movement.id}
                  className="flex min-h-row items-center justify-between gap-3 rounded-card border border-border-subtle bg-surface-1 px-3 py-2"
                >
                  <div className="flex min-w-0 flex-col gap-1">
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

                    <span className="truncate type-body text-foreground">
                      {movement.reason}
                    </span>

                    <span className="type-caption text-muted-foreground">
                      {formatShiftDateTime(
                        movement.createdAt,
                        locale === "en" ? "en" : "fr",
                      )}
                    </span>
                  </div>

                  <Amount value={movement.amount} className="font-semibold" />
                </li>
              ))}
            </ul>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
