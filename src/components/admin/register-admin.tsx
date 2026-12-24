"use client";

import { Pencil, Plus, Power, PowerOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState, type SubmitEvent } from "react";

import { AdminEmptyState } from "@/components/admin/illustrated-empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { useToast } from "@/components/ui/toast";
import type { ShiftErrorCode } from "@/lib/pos-shift";
import {
  createRegisterAction,
  deactivateRegisterAction,
  reactivateRegisterAction,
  renameRegisterAction,
} from "@/server/cash/register-actions";

/**
 * Console d'administration des **caisses** — `FCT-206`, `FCT-207`, `FCT-208`,
 * `FCT-209`, `FCT-210`, `I18N-01`, `I18N-03`, `NFR-07`, `SEC-05`.
 *
 * ## Ce que fait l'écran
 *
 * L'écran liste les **postes de travail** de la boutique et permet d'en
 * **créer**, de les **renommer**, de les **désactiver** et de les
 * **réactiver**. Le volume de ventes affiché est le nombre de ventes
 * **encaissées** (`PAID`) : c'est la même convention que l'historique des
 * shifts et que le Rapport Z (`FCT-204`, `FCT-205`).
 *
 * ## Une caisse se **désactive**, elle ne se **supprime** jamais (`FCT-207`)
 *
 * L'écran ne propose **aucune** action de suppression : il n'y a donc **ni**
 * bouton de suppression, **ni** bouton grisé qui en tiendrait lieu. La règle
 * est une **absence d'action**, pas un bouton neutralisé — une caisse qui a
 * servi reste visible dans l'historique des shifts et dans le Rapport Z.
 *
 * ## Les écritures passent par les **Server Actions** (`NFR-03`)
 *
 * Le composant n'accède **jamais** à la base : chaque mutation est confiée à
 * l'une des **quatre** Server Actions du référentiel des caisses, qui relit
 * la session et la permission `cashRegisters` avant d'écrire (`SEC-05`).
 *
 * ## Les refus sont **explicites** (`I18N-03`)
 *
 * Une Server Action refusée renvoie un **code** : l'écran le traduit et
 * l'affiche (`role="alert"`). Les messages des codes `register-*` sont lus
 * dans le catalogue `pos.shift.errors` — ils ne sont **pas** dupliqués ici ;
 * seuls les deux refus dont le contexte ne se transpose pas à l'écran
 * (`forbidden`, `reason-required`) portent un message propre à la console.
 *
 * ## Ergonomie tactile (`NFR-07`, `UI-07`)
 *
 * Toutes les actions passent par la primitive `Button` du design system :
 * leur cible est donc d'au moins 48 × 48 px. Les lignes du tableau portent
 * des actions tactiles : leur densité est **confortable**, jamais compacte.
 */

/**
 * Caisse affichée dans la console d'administration.
 *
 * Elle est **distincte** de la vue d'écran de caisse (`RegisterView`) : la
 * console porte en plus l'état d'activation et les compteurs d'activité.
 *
 * ## La source de vérité est le **serveur**
 *
 * La vue équivalente est `AdminRegisterView`
 * (`src/server/cash/shifts.ts`, livrée en `P13.3`) : elle est **recopiée**
 * ici pour que le composant client n'importe **aucun** module serveur — le
 * composant ne fait qu accommoder la vue que la page lui transmet, et il
 * n'écrit jamais en base (`NFR-03`).
 */
export interface AdminRegister {
  /** Identifiant de la caisse. */
  readonly id: string;
  /** Nom de la caisse — **donnée**, jamais traduite. */
  readonly name: string;
  /** `false` si la caisse est désactivée (`FCT-207`). */
  readonly isActive: boolean;
  /** `true` si un shift est ouvert sur cette caisse. */
  readonly hasOpenShift: boolean;
  /** Nombre de shifts portés par la caisse (historique). */
  readonly shiftCount: number;
  /** **Volume de ventes encaissées** de la caisse. */
  readonly salesCount: number;
}

/** Propriétés de la console d'administration des caisses. */
export interface RegisterAdminProps {
  /** Caisses à afficher. */
  readonly registers: readonly AdminRegister[];
  /**
   * `true` si l'utilisateur courant peut administrer les caisses.
   *
   * L'écran **re-vérifie** la permission `cashRegisters` avant d'afficher
   * les actions d'écriture : l'interface n'est jamais la seule garde, le
   * serveur l'est aussi (`SEC-05`).
   */
  readonly canManage: boolean;
}

/**
 * Résultat d'une écriture du référentiel des caisses, vu par l'écran.
 *
 * L'écran ne lit que l'**indicateur** de succès et le **code** de refus :
 * aucune donnée métier ne transite par l'interface (`SEC-05`).
 */
export interface RegisterActionOutcome {
  /** `true` si l'écriture a abouti. */
  readonly ok: boolean;
  /** Code du refus, ou `null` en cas de succès. */
  readonly code: ShiftErrorCode | null;
}

/**
 * Traduit un code de refus en message affiché.
 *
 * ## Les messages sont **réutilisés**, pas recopiés
 *
 * Les messages des codes `register-*` existent déjà dans le catalogue
 * `pos.shift.errors` (livré en `P13.2`) : ils sont lus à cet endroit, jamais
 * dupliqués sous un autre nom. Deux refus ne sont **pas** transposables au
 * contexte de la console — leur message est donc propre à l'écran :
 *
 * | Code | Message | Origine |
 * | :--- | :--- | :--- |
 * | `forbidden` | la session ne porte pas `cashRegisters` | `registers.errors` |
 * | `reason-required` | le motif de **désactivation** est manquant | `registers.errors` |
 * | les autres | message du module caisse | `pos.shift.errors` |
 *
 * @returns La fonction de traduction d'un code de refus.
 */
function useRegisterErrorMessage(): (code: ShiftErrorCode) => string {
  const t = useTranslations("registers");
  const tShiftErrors = useTranslations("pos.shift.errors");

  return (code) => {
    switch (code) {
      case "forbidden":
        return t("errors.forbidden");
      case "reason-required":
        return t("errors.deactivationReasonRequired");
      case "unauthenticated":
        return tShiftErrors("unauthenticated");
      case "register-not-found":
        return tShiftErrors("register-not-found");
      case "register-name-required":
        return tShiftErrors("register-name-required");
      case "register-name-taken":
        return tShiftErrors("register-name-taken");
      case "register-state-unchanged":
        return tShiftErrors("register-state-unchanged");
      case "register-has-open-shift":
        return tShiftErrors("register-has-open-shift");
      default:
        return tShiftErrors("unknown");
    }
  };
}

/** Mode du formulaire de nom. */
type RegisterNameMode = "create" | "rename";

/** Propriétés du formulaire de nom de caisse. */
interface RegisterNameDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Mode du formulaire (création ou renommage). */
  readonly mode: RegisterNameMode;
  /** Caisse visée par le renommage (`null` en création). */
  readonly register: AdminRegister | null;
  /** Soumet le formulaire et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<RegisterActionOutcome>;
}

/**
 * Formulaire de **création** et de **renommage** d'une caisse — `FCT-206`.
 *
 * ## Le nom est une **donnée**, pas un libellé (`I18N-04`)
 *
 * Le nom saisi est renvoyé **tel quel** : il n'est jamais traduit, jamais
 * normalisé au-delà du `trim` appliqué par le serveur, et il apparaît dans
 * l'historique des shifts et dans le Rapport Z exactement comme il a été
 * saisi.
 *
 * ## Le formulaire ne valide **rien** de définitif
 *
 * Le refus « nom vide » et le refus « nom déjà pris » sont décidés **par le
 * serveur** (`register-name-required`, `register-name-taken`) : le formulaire
 * se contente de refléter le code renvoyé.
 */
function RegisterNameDialog({
  open,
  onOpenChange,
  mode,
  register,
  onSubmit,
}: RegisterNameDialogProps) {
  const t = useTranslations("registers");
  const errorMessage = useRegisterErrorMessage();

  const [name, setName] = useState("");
  const [errorCode, setErrorCode] = useState<ShiftErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isCreate = mode === "create";

  // Le formulaire est réinitialisé à chaque ouverture : aucune saisie ne
  // subsiste d'une caisse à l'autre.
  useEffect(() => {
    if (!open) {
      return;
    }

    setName(register?.name ?? "");
    setErrorCode(null);
  }, [open, register]);

  /**
   * Soumet le formulaire.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);

    if (register !== null) {
      formData.set("registerId", register.id);
    }

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await onSubmit(formData);

      if (!result.ok && result.code !== null) {
        setErrorCode(result.code);
        return;
      }

      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isCreate ? t("dialogs.createTitle") : t("dialogs.renameTitle")}
          </DialogTitle>
          <DialogDescription>
            {isCreate
              ? t("dialogs.createDescription")
              : t("dialogs.renameDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="register-name">{t("fields.name")}</Label>
            <Input
              id="register-name"
              name="name"
              autoComplete="off"
              required
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
            <p className="type-caption text-muted-foreground">
              {t("fields.nameHint")}
            </p>
          </div>

          {errorCode !== null ? (
            <p
              role="alert"
              className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
            >
              {errorMessage(errorCode)}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                onOpenChange(false);
              }}
              disabled={isSubmitting}
            >
              {t("actions.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isCreate ? t("actions.create") : t("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Propriétés de la boîte de dialogue de désactivation. */
interface DeactivateRegisterDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Caisse visée (`null` si la boîte est fermée). */
  readonly register: AdminRegister | null;
  /** Soumet le formulaire et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<RegisterActionOutcome>;
}

/**
 * Confirmation de la **désactivation** d'une caisse — `FCT-207`, `FCT-208`.
 *
 * ## Le motif est **obligatoire** (`FCT-208`)
 *
 * Une désactivation sans justification n'est pas traçable : le motif saisi
 * est conservé dans le journal d'audit, avec son auteur et son horodatage
 * (`SEC-01`). Le refus est **décidé par le serveur** (`reason-required`).
 *
 * ## Une caisse **ouverte** ne peut pas être désactivée
 *
 * Désactiver un poste de travail sous le caissier qui y travaille reviendrait
 * à lui retirer sa caisse : le serveur refuse donc la désactivation d'une
 * caisse portant un shift ouvert (`register-has-open-shift`).
 */
function DeactivateRegisterDialog({
  open,
  onOpenChange,
  register,
  onSubmit,
}: DeactivateRegisterDialogProps) {
  const t = useTranslations("registers");
  const errorMessage = useRegisterErrorMessage();

  const [reason, setReason] = useState("");
  const [errorCode, setErrorCode] = useState<ShiftErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setReason("");
    setErrorCode(null);
  }, [open, register]);

  /**
   * Soumet la désactivation.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    formData.set("registerId", register?.id ?? "");

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await onSubmit(formData);

      if (!result.ok && result.code !== null) {
        setErrorCode(result.code);
        return;
      }

      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.deactivateTitle")}</DialogTitle>
          <DialogDescription>
            {t("dialogs.deactivateDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <p className="type-body font-semibold text-foreground">
            {register?.name ?? ""}
          </p>
          <p className="type-caption text-muted-foreground">
            {t("dialogs.deactivateWarning")}
          </p>

          <div className="flex flex-col gap-2">
            <Label htmlFor="register-reason">{t("fields.reason")}</Label>
            <Input
              id="register-reason"
              name="reason"
              autoComplete="off"
              required
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
            <p className="type-caption text-muted-foreground">
              {t("fields.reasonHint")}
            </p>
          </div>

          {errorCode !== null ? (
            <p
              role="alert"
              className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
            >
              {errorMessage(errorCode)}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                onOpenChange(false);
              }}
              disabled={isSubmitting}
            >
              {t("actions.cancel")}
            </Button>
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              {t("actions.deactivate")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Console d'administration des caisses — `FCT-206`, `FCT-207`.
 *
 * ## Une seule action primaire (`CDC v2.32` § 4.3)
 *
 * L'action primaire de l'écran est « Créer une caisse » : les actions de
 * ligne (renommer, désactiver, réactiver) sont en `outline` ou en `ghost`.
 * Tant que la liste est vide, l'action primaire est portée par l'**état vide
 * illustré** : l'écran ne porte donc jamais deux actions primaires.
 *
 * ## Aucune action de suppression (`FCT-207`)
 *
 * L'écran n'**expose** aucune suppression : ni action, ni bouton, ni bouton
 * neutralisé. Une caisse se désactive, elle ne se supprime jamais.
 *
 * @param props Propriétés de l'écran.
 * @returns L'écran.
 */
export function RegisterAdmin({ registers, canManage }: RegisterAdminProps) {
  const t = useTranslations("registers");
  const router = useRouter();
  const toast = useToast();
  const errorMessage = useRegisterErrorMessage();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<AdminRegister | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<AdminRegister | null>(
    null,
  );

  /**
   * Rafraîchit l'affichage après une écriture réussie.
   *
   * @param message Message de confirmation — **déjà traduit**.
   */
  function refresh(message: string): void {
    toast.success(message);
    router.refresh();
  }

  /**
   * Soumet la création d'une caisse.
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleCreate(
    formData: FormData,
  ): Promise<RegisterActionOutcome> {
    const result = await createRegisterAction(formData);

    if (result.ok) {
      refresh(t("feedback.created"));
    }

    return result;
  }

  /**
   * Soumet le renommage d'une caisse.
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleRename(
    formData: FormData,
  ): Promise<RegisterActionOutcome> {
    const result = await renameRegisterAction(formData);

    if (result.ok) {
      refresh(t("feedback.renamed"));
    }

    return result;
  }

  /**
   * Soumet la désactivation d'une caisse.
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleDeactivate(
    formData: FormData,
  ): Promise<RegisterActionOutcome> {
    const result = await deactivateRegisterAction(formData);

    if (result.ok) {
      refresh(t("feedback.deactivated"));
    }

    return result;
  }

  /**
   * Soumet la réactivation d'une caisse.
   *
   * @param register Caisse à réactiver.
   */
  async function handleReactivate(register: AdminRegister): Promise<void> {
    const formData = new FormData();
    formData.set("registerId", register.id);

    const result = await reactivateRegisterAction(formData);

    if (result.ok) {
      refresh(t("feedback.reactivated"));
      return;
    }

    toast.error(errorMessage(result.code));
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <CardTitle>{t("listTitle")}</CardTitle>
            <CardDescription>{t("listDescription")}</CardDescription>
          </div>

          {canManage && registers.length > 0 ? (
            /*
             * L'**action primaire** de l'écran : « Créer une caisse ». Tant
             * que la liste est vide, l'action est portée par l'état vide
             * illustré : l'écran ne porte donc qu'une action primaire.
             */
            <Button onClick={() => { setIsCreateOpen(true); }}>
              <Plus aria-hidden="true" />
              {t("actions.create")}
            </Button>
          ) : null}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {registers.length === 0 ? (
            <AdminEmptyState
              variant="registers"
              title={t("listTitle")}
              description={t("emptyList")}
              action={
                canManage ? (
                  <Button onClick={() => { setIsCreateOpen(true); }}>
                    <Plus aria-hidden="true" />
                    {t("actions.create")}
                  </Button>
                ) : null
              }
            />
          ) : (
            /*
             * Le **tableau** : l'en-tête est **collant** dans une zone de
             * défilement bornée, les lignes font 48 px (densité confortable —
             * les lignes portent des cibles tactiles, la densité compacte est
             * exclue de toute cible tactile, `§ 4.3` n° 8) et les actions
             * sont alignées à droite.
             */
            <div className="max-h-[36rem] overflow-auto rounded-card border border-border-subtle">
              <table className="w-full min-w-[42rem] border-collapse">
                <caption className="sr-only">{t("listTitle")}</caption>

                <thead className="sticky top-0 z-10 bg-surface-1">
                  <tr className="border-b border-border-subtle text-left">
                    <th
                      scope="col"
                      className="px-3 py-2 type-label text-muted-foreground"
                    >
                      {t("columns.name")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 type-label text-muted-foreground"
                    >
                      {t("columns.status")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 type-label text-muted-foreground"
                    >
                      {t("columns.openShift")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 type-label text-muted-foreground"
                    >
                      {t("columns.sales")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-muted-foreground"
                    >
                      {t("columns.actions")}
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {registers.map((register) => (
                    <tr
                      key={register.id}
                      className="min-h-row border-b border-border-subtle last:border-b-0"
                    >
                      <th
                        scope="row"
                        className="px-3 py-2 text-left font-normal"
                      >
                        <span className="block type-body font-medium text-foreground">
                          {register.name}
                        </span>
                      </th>

                      <td className="px-3 py-2">
                        <Badge
                          variant={register.isActive ? "success" : "destructive"}
                        >
                          {register.isActive
                            ? t("statuses.active")
                            : t("statuses.inactive")}
                        </Badge>
                      </td>

                      <td className="px-3 py-2">
                        <Badge
                          variant={register.hasOpenShift ? "warning" : "secondary"}
                        >
                          {register.hasOpenShift
                            ? t("shift.open")
                            : t("shift.closed")}
                        </Badge>
                      </td>

                      <td className="px-3 py-2 type-body tabular-nums text-foreground">
                        {String(register.salesCount)}
                      </td>

                      {/*
                       * Les actions de ligne : renommer, puis changer l'état
                       * de la caisse. **Aucune action de suppression** n'est
                       * proposée : une caisse se désactive, elle ne se
                       * supprime jamais (`FCT-207`).
                       */}
                      <td className="px-3 py-2">
                        {canManage ? (
                          <span className="flex flex-wrap items-center justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => { setRenameTarget(register); }}
                            >
                              <Pencil aria-hidden="true" />
                              {t("actions.rename")}
                            </Button>

                            {register.isActive ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive-text"
                                onClick={() => { setDeactivateTarget(register); }}
                              >
                                <PowerOff aria-hidden="true" />
                                {t("actions.deactivate")}
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => { void handleReactivate(register); }}
                              >
                                <Power aria-hidden="true" />
                                {t("actions.reactivate")}
                              </Button>
                            )}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <RegisterNameDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        mode="create"
        register={null}
        onSubmit={handleCreate}
      />

      <RegisterNameDialog
        open={renameTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRenameTarget(null);
          }
        }}
        mode="rename"
        register={renameTarget}
        onSubmit={handleRename}
      />

      <DeactivateRegisterDialog
        open={deactivateTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeactivateTarget(null);
          }
        }}
        register={deactivateTarget}
        onSubmit={handleDeactivate}
      />
    </div>
  );
}
