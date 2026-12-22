"use client";

import { Minus, Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { createPortal } from "react-dom";

import { Amount } from "@/components/ui/amount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  centsToDecimalString,
  formatCartFCFA,
  formatQuantityMilli,
  isDetailPriceAuthorizationApplicable,
  lineDiscountCents,
  lineSubtotalCents,
  lineTotalCents,
  parseQuantityMilli,
  type CartError,
  type CartLine,
} from "@/lib/pos-cart";
import { QUICK_DISCOUNT_BASIS_POINTS } from "@/lib/pos-cart-swipe";
import { cn } from "@/lib/utils";

import { CartErrorAlert } from "./cart-error-alert";
import {
  computePopoverPlacement,
  POPOVER_GAP_PX,
  POPOVER_MARGIN_PX,
  POPOVER_MAX_WIDTH_PX,
  resolveQuantityStepMilli,
  stepQuantityMilli,
  validateLineDiscountDraft,
  type LineDiscountDraftError,
  type LineDiscountMode,
  type PopoverPlacement,
} from "./cart-line-popover-rules";
import { usePosCart } from "./pos-cart-provider";

/**
 * Popover de ligne du panier — `FCT-305`, `RG-014`, `RG-009`, `AD-06`.
 *
 * ## Ce que le popover permet
 *
 * - **quantité** — décimales autorisées (`RG-014`), **pas adapté à l'unité**
 *   de la ligne (un kilo de riz s'ajuste par 0,1 kg, une baguette par 1) ;
 * - **remise de ligne** — en **FCFA** ou en **%**, **validée avant l'appel**
 *   au domaine ;
 * - **note libre** — conservée dans le panier client (`AD-06`).
 *
 * ## Le popover **confirme** ce qu'il applique (`F1`)
 *
 * Le champ porte la **saisie en cours** ; un bloc « état appliqué » porte ce
 * qui est **réellement en vigueur** : la quantité normalisée, la remise
 * appliquée (et son mode) et le total de la ligne **après** remise. Sans ce
 * bloc, le caissier ne sait pas si sa saisie a été prise en compte.
 *
 * ## La saisie de remise est **validée avant** l'appel (`F2`)
 *
 * La saisie est bornée (**0–100 %**, **0–total de la ligne**) et son format
 * est vérifié : le refus est **local**, **explicite** et **rattaché au
 * champ**. En cas de refus du **domaine** (remise > 10 %, `RG-009`), la saisie
 * est **conservée** et l'erreur du domaine est affichée.
 *
 * ## Le popover **suit** la ligne et reste **borné** (`F4`, `F5`)
 *
 * Le placement est recalculé au **défilement**, au **redimensionnement** et
 * à chaque changement de la ligne ciblée ; il est **borné** dans la fenêtre
 * et **renversé** (au-dessus de la ligne) quand la place manque sous elle.
 *
 * ## Le prix de gros est visible (`RG-008`)
 *
 * Une ligne au **prix de gros** affiche le montant appliqué et propose le
 * **retour au prix de détail** : la demande est **refusée** tant que le PIN
 * Manager n'a pas validé, et le refus est **affiché** (`AD-17.4`).
 *
 * ## Le garde-fou `RG-009` est visible (`AD-04`)
 *
 * Une remise **supérieure à 10 %** est d'abord **refusée** par le domaine :
 * le panier ouvre alors le **PIN Manager** superposé (`SEC-02`) et réapplique
 * la remise dès que le responsable l'a validée. Le refus reste **affiché**
 * dans le popover (`role="alert"`), il n'est jamais silencieux.
 *
 * ## Accessibilité (`F6`, `NFR-07`)
 *
 * - `role="dialog"` + `aria-modal="false"` : le popover est **non modal**,
 *   il laisse le reste de l'écran accessible ;
 * - `aria-labelledby` : le popover est annoncé par le **nom du produit** ;
 * - les champs portent `aria-describedby` : les **aides** et les **erreurs**
 *   sont annoncées, et les erreurs sont en `role="alert"` ;
 * - les boutons `−` / `+` portent `aria-keyshortcuts` et répondent aux
 *   touches `+` / `−` ; `Entrée` valide, `Échap` ferme ;
 * - le focus **entre** dans le popover (champ quantité) à l'ouverture et
 *   **revient** sur la ligne à la fermeture ;
 * - le popover est rendu dans un **portail** (`document.body`) : il n'est
 *   jamais tronqué par le défilement de la liste du panier.
 */

/**
 * Clés de traduction des refus **locaux** de saisie de remise — `FCT-305`.
 *
 * Le refus est **local** : il est produit par l'interface **avant** l'appel
 * au domaine, et il est rattaché au champ (`aria-describedby`).
 */
const DISCOUNT_ERROR_MESSAGE_KEYS = {
  empty: "cart.linePopover.errors.empty",
  "invalid-format": "cart.linePopover.errors.invalidFormat",
  "multiple-separators": "cart.linePopover.errors.multipleSeparators",
  "percent-out-of-range": "cart.linePopover.errors.percentOutOfRange",
  "exceeds-line": "cart.linePopover.errors.exceedsLine",
} as const satisfies Record<LineDiscountDraftError["code"], string>;

/**
 * Codes d'erreur du panier qui concernent la **remise** de la ligne.
 *
 * L'erreur du domaine est ainsi rattachée au **champ** qui l'a provoquée :
 * elle n'est plus un simple bandeau en bas de la modale (`F6`).
 */
const DISCOUNT_ERROR_CODES: ReadonlySet<CartError["code"]> = new Set([
  "discount-requires-pin",
  "discount-exceeds-line",
  "invalid-discount",
]);

/** Propriétés de {@link CartLinePopover}. */
export interface CartLinePopoverProps {
  /** Ligne éditée. */
  readonly line: CartLine;
  /**
   * Élément d'ancrage (la ligne du panier).
   *
   * Depuis React 19, `RefObject<T>` n'est plus nullable : la référence d'un
   * élément pas encore monté reste `null` à l'exécution.
   */
  readonly anchorRef: RefObject<HTMLElement | null>;
  /**
   * Ferme le popover.
   *
   * @param restoreFocus `true` pour rendre le focus à la ligne d'origine.
   */
  readonly onClose: (restoreFocus: boolean) => void;
}

/**
 * Indique si deux placements sont **équivalents** — la comparaison évite une
 * mise à jour d'état inutile (et donc un rendu inutile).
 *
 * @param left Premier placement.
 * @param right Second placement.
 * @returns `true` si les deux placements décrivent la même position.
 */
function samePlacement(left: PopoverPlacement, right: PopoverPlacement): boolean {
  return (
    left.top === right.top &&
    left.left === right.left &&
    left.width === right.width &&
    left.maxHeight === right.maxHeight &&
    left.side === right.side
  );
}

/**
 * Popover de ligne du panier.
 *
 * @param props Propriétés du popover.
 * @returns Le popover (portail dans `document.body`).
 */
export function CartLinePopover({
  line,
  anchorRef,
  onClose,
}: CartLinePopoverProps) {
  const t = useTranslations("pos");
  const locale = useLocale();
  const {
    error,
    setQuantityText,
    applyDiscount,
    applyQuickDiscount,
    requestDetailPrice,
    setNote,
  } = usePosCart();
  const titleId = useId();
  const quantityId = useId();
  const quantityLabelId = useId();
  const quantityHintId = useId();
  const quantityErrorId = useId();
  const discountModeId = useId();
  const discountValueId = useId();
  const discountHintId = useId();
  const discountErrorId = useId();
  const noteId = useId();
  const noteLabelId = useId();
  const noteHintId = useId();
  const cartErrorId = useId();
  const quantityInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [quantityText, setQuantityTextState] = useState(
    () => formatQuantityMilli(line.quantityMilli, locale),
  );
  const [quantityError, setQuantityError] = useState(false);
  const [discountMode, setDiscountMode] = useState<LineDiscountMode>("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [discountError, setDiscountError] = useState<LineDiscountDraftError | null>(
    null,
  );
  const [noteText, setNoteText] = useState(line.note);
  const noteTextRef = useRef(noteText);
  const [placement, setPlacement] = useState<PopoverPlacement | null>(null);

  /** Pas de quantité de la ligne — déduit de son unité de vente. */
  const stepMilli = resolveQuantityStepMilli(line.unit);

  // Le focus entre dans le popover : le premier champ est la quantité.
  useEffect(() => {
    quantityInputRef.current?.focus();
  }, []);

  // La note est validée **à la sortie du champ** : la saisie n'est donc pas
  // tronquée au premier espace (`setLineNote` normalise la note).
  useEffect(() => {
    noteTextRef.current = noteText;
  }, [noteText]);

  /**
   * Recalcule le **placement** du popover — `F4`, `F5`.
   *
   * La position réelle de la ligne est lue au moment du calcul : le popover
   * suit donc la ligne au défilement, et il est borné dans la fenêtre.
   */
  const updatePlacement = useCallback((): void => {
    const anchor = anchorRef.current;

    if (anchor === null) {
      return;
    }

    const anchorRect = anchor.getBoundingClientRect();
    const content = contentRef.current;
    const desiredHeight = content === null ? 0 : content.scrollHeight;

    const next = computePopoverPlacement(
      {
        top: anchorRect.top,
        bottom: anchorRect.bottom,
        left: anchorRect.left,
        width: anchorRect.width,
      },
      { width: window.innerWidth, height: window.innerHeight },
      Math.min(anchorRect.width, POPOVER_MAX_WIDTH_PX),
      desiredHeight,
      POPOVER_GAP_PX,
      POPOVER_MARGIN_PX,
    );

    setPlacement((current) =>
      current !== null && samePlacement(current, next) ? current : next,
    );
  }, [anchorRef]);

  /*
   * Le placement est mesuré **après chaque rendu** : le popover ne clignote
   * jamais à un endroit erroné (la mesure précède le premier affichage), et
   * il suit les changements de contenu (erreur affichée, message ajouté).
   */
  useLayoutEffect(() => {
    updatePlacement();
  });

  /*
   * Le popover **suit** la ligne : le recalcul est relancé au défilement
   * (de la liste du panier comme de la fenêtre) et au redimensionnement. Le
   * recalcul est **cadencé** sur une frame d'animation : le défilement reste
   * fluide (`NFR-01`, 60 FPS).
   */
  useEffect(() => {
    let frame = 0;

    const schedule = (): void => {
      if (frame !== 0) {
        return;
      }

      frame = window.requestAnimationFrame(() => {
        frame = 0;
        updatePlacement();
      });
    };

    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);

    return () => {
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);

      if (frame !== 0) {
        window.cancelAnimationFrame(frame);
      }
    };
  }, [updatePlacement]);

  // Clic à l'extérieur : le popover se referme.
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target;

      if (!(target instanceof Element)) {
        return;
      }

      /*
       * Un clic **dans** le popover ne le ferme pas : le popover est rendu
       * dans un portail, hors de la ligne du panier, il lui faut donc son
       * propre repère.
       */
      if (target.closest("[data-cart-line-popover]") !== null) {
        return;
      }

      if (target.closest("[data-cart-line]") !== null) {
        return;
      }

      setNote(line.productId, noteTextRef.current);
      onClose(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [onClose]);

  /**
   * Quantité de départ d'un pas : la **saisie en cours** si elle est
   * exploitable, sinon la quantité **appliquée**.
   */
  const currentQuantityMilli = (): number => {
    const parsed = parseQuantityMilli(quantityText);

    return parsed !== null && parsed > 0 ? parsed : line.quantityMilli;
  };

  /**
   * Applique un pas de quantité — `F3`.
   *
   * @param direction Sens du pas (`-1` ou `1`).
   */
  const applyQuantityStep = (direction: -1 | 1): void => {
    const next = stepQuantityMilli(
      currentQuantityMilli(),
      stepMilli,
      direction,
    );

    const formatted = formatQuantityMilli(next, locale);

    setQuantityError(false);
    setQuantityTextState(formatted);
    setQuantityText(line.productId, formatted);
  };

  /**
   * Valide la quantité saisie — `FCT-305`, `RG-014`.
   *
   * La saisie est normalisée (`: 1,50` → `1,5`) : le champ affiche donc
   * toujours la quantité **réellement** appliquée à la ligne. Une saisie
   * illisible est **refusée** (erreur explicite, rattachée au champ), le
   * texte saisi est conservé pour que le caissier puisse le corriger.
   */
  const commitQuantity = (): void => {
    const parsed = parseQuantityMilli(quantityText);

    if (parsed === null) {
      setQuantityError(true);

      return;
    }

    setQuantityError(false);
    setQuantityText(line.productId, quantityText);
    setQuantityTextState(formatQuantityMilli(parsed, locale));
  };

  /**
   * Applique la remise saisie — `FCT-305`, `RG-009`, `AD-04`.
   *
   * La saisie est **validée localement** avant l'appel : une saisie hors
   * bornes ou illisible est refusée **sur place**, sans appel au domaine. La
   * remise **supérieure à 10 %** déclenche automatiquement le **PIN
   * Manager** : le panier demande la validation du responsable et réapplique
   * la remise dès qu'elle est accordée (`P3.4`). En cas de refus, la saisie
   * est **conservée**.
   */
  const commitDiscount = (): void => {
    const refusal = validateLineDiscountDraft({
      kind: discountMode,
      value: discountValue,
      lineSubtotalCents: lineSubtotalCents(line),
    });

    if (refusal !== null) {
      setDiscountError(refusal);

      return;
    }

    setDiscountError(null);
    void applyDiscount(line.productId, {
      kind: discountMode,
      value: discountValue,
    });
  };

  /**
   * Applique une remise rapide — `FCT-306` (−5 %, −10 %).
   *
   * @param basisPoints Remise en points de base.
   */
  const commitQuickDiscount = (basisPoints: number): void => {
    setDiscountError(null);
    applyQuickDiscount(line.productId, basisPoints);
  };

  const lineError = error !== null && error.productId === line.productId ? error : null;

  /*
   * Les descriptions rattachées aux champs (`F6`) : l'aide, le refus local et
   * l'erreur du domaine (lorsqu'elle concerne le champ) sont **annoncées
   * ensemble**.
   */
  const quantityDescribedBy = [
    quantityHintId,
    quantityError ? quantityErrorId : null,
    lineError !== null && lineError.code === "invalid-quantity"
      ? cartErrorId
      : null,
  ]
    .filter((id): id is string => id !== null)
    .join(" ");

  const discountDescribedBy = [
    discountHintId,
    discountError !== null ? discountErrorId : null,
    lineError !== null && DISCOUNT_ERROR_CODES.has(lineError.code)
      ? cartErrorId
      : null,
  ]
    .filter((id): id is string => id !== null)
    .join(" ");

  /*
   * La dérogation « prix détail autorisé » (`RG-008`) : elle est
   * **applicable** tant que la quantité de la ligne est celle qui a été
   * autorisée. Un changement de quantité la rend **inapplicable** — et
   * l'interface le signale.
   */
  const derogation = line.detailPriceAuthorization;
  const derogationApplicable = isDetailPriceAuthorizationApplicable(line);

  /** Total brut de la ligne, avant remise. */
  const subtotalCents = lineSubtotalCents(line);
  /** Total net de la ligne, après remise. */
  const totalCents = lineTotalCents(line);
  /** Remise effective de la ligne, en centimes. */
  const discountCents = lineDiscountCents(line);

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      data-cart-line-popover
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          setNote(line.productId, noteTextRef.current);
          onClose(true);

          return;
        }

        /*
         * Raccourcis `+` / `−` : ils agissent sur la quantité quand le focus
         * n'est pas dans un champ de saisie (le pavé numérique du caissier
         * n'a pas de touche `+` utile).
         */
        const target = event.target;

        if (
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement
        ) {
          return;
        }

        if (event.key === "+" || event.key === "=") {
          event.preventDefault();
          applyQuantityStep(1);

          return;
        }

        if (event.key === "-") {
          event.preventDefault();
          applyQuantityStep(-1);
        }
      }}
      style={{
        top: placement?.top ?? 0,
        left: placement?.left ?? 0,
        width: placement?.width,
        maxHeight: placement?.maxHeight,
      }}
      className={cn(
        "fixed z-[45] flex flex-col overflow-hidden rounded-dialog border",
        "border-border-subtle bg-surface-raised shadow-elev-2",
      )}
    >
      {/*
        En-tête : nom du produit (rôle `title`) et sous-titre (quantité ×
        prix unitaire). Le sous-titre est **décoratif** : il répète une
        information déjà portée par les blocs de la modale.
      */}
      <div className="flex items-start justify-between gap-2 border-b border-border-subtle px-4 py-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p id={titleId} className="type-title truncate font-semibold text-foreground">
            {line.name}
          </p>
          <p className="type-caption text-muted-foreground">
            {t("cart.linePopover.subtitle", {
              quantity: formatQuantityMilli(line.quantityMilli, locale),
              price: formatCartFCFA(line.unitPriceCents),
              unit: line.unit,
            })}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("cart.closePopover")}
          onClick={() => {
            setNote(line.productId, noteTextRef.current);
            onClose(true);
          }}
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      {/*
        Corps : le contenu défile **à l'intérieur** du popover quand la
        hauteur disponible est insuffisante (`F5`) — les champs restent donc
        toujours atteignables, y compris au clavier.
      */}
      <div
        ref={contentRef}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3"
      >
        {/*
          Quantité (`FCT-305`, `RG-014`, `F3`). Le pas suit l'**unité** de la
          ligne : 0,1 pour une unité continue (kg), 1 pour une unité
          décomptable.
        */}
        <section className="flex flex-col gap-2">
          {/*
            Le titre du bloc est un **titre** (`type-heading`) : il porte le
            nom accessible du champ (`aria-labelledby`). La primitive `Label`
            impose le rôle `type-label` (13 px) : elle ne peut donc pas servir
            de titre de bloc.
          */}
          <p
            id={quantityLabelId}
            className="type-heading font-semibold text-foreground"
          >
            {t("cart.quantity")}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label={t("cart.quantityDecrease")}
              aria-keyshortcuts="-"
              onClick={() => {
                applyQuantityStep(-1);
              }}
            >
              <Minus aria-hidden="true" />
            </Button>
            <Input
              id={quantityId}
              ref={quantityInputRef}
              value={quantityText}
              inputMode="decimal"
              autoComplete="off"
              aria-labelledby={quantityLabelId}
              aria-describedby={quantityDescribedBy}
              aria-invalid={quantityError}
              className="text-amount"
              onChange={(event) => {
                setQuantityTextState(event.target.value);
              }}
              onBlur={() => {
                commitQuantity();
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitQuantity();
                }
              }}
            />
            <Button
              variant="outline"
              size="icon"
              aria-label={t("cart.quantityIncrease")}
              aria-keyshortcuts="+"
              onClick={() => {
                applyQuantityStep(1);
              }}
            >
              <Plus aria-hidden="true" />
            </Button>
          </div>
          <p id={quantityHintId} className="type-caption text-muted-foreground">
            {t("cart.linePopover.quantityHint", {
              unit: line.unit,
              step: formatQuantityMilli(stepMilli, locale),
            })}
          </p>
          {quantityError ? (
            <p
              id={quantityErrorId}
              role="alert"
              className="type-body font-medium text-destructive-text"
            >
              {t("cart.linePopover.errors.invalidQuantity")}
            </p>
          ) : null}
        </section>

        {/*
          Prix de gros appliqué (`RG-008`, `FCT-309`). Le **retour au prix de
          detail** y est proposé : il est **encadré** par le PIN Manager (portée
          `DETAIL_PRICE`, liée à la ligne), et le refus s'affiche dans le
          popover (`role="alert"`) — jamais en silence.
        */}
        {line.isWholesale ? (
          <div className="flex flex-col gap-2 rounded-card border border-border-subtle bg-surface-2 p-3">
            <p className="type-body font-semibold text-amount">
              {t("wholesale.badge", { price: formatCartFCFA(line.unitPriceCents) })}
            </p>

            <p className="type-caption text-amount text-muted-foreground">
              {t("wholesale.detailPrice", {
                price: formatCartFCFA(line.detailUnitPriceCents),
              })}
            </p>

            <Button
              variant="outline"
              onClick={() => {
                void requestDetailPrice(line.productId);
              }}
            >
              {t("cart.detailPriceButton")}
            </Button>
          </div>
        ) : null}

        {/*
          Prix de détail **autorisé** (`RG-008`, dernière clause) : le badge
          « Prix gros appliqué » est **remplacé** par le badge de la
          dérogation, et la ligne signale qu'elle a été **dérogée** par un
          responsable.
        */}
        {derogationApplicable ? (
          <div className="flex flex-col gap-2 rounded-card border border-border-subtle bg-surface-2 p-3">
            <p className="type-body font-semibold text-amount">
              {t("wholesale.detailPriceBadge", {
                price: formatCartFCFA(line.unitPriceCents),
              })}
            </p>

            <p className="type-caption text-muted-foreground">
              {t("wholesale.detailPriceAuthorized", {
                manager: derogation?.managerName ?? "",
              })}
            </p>
          </div>
        ) : null}

        {/*
          La dérogation a été accordée pour une **autre quantité** : elle est
          donc **plus valable** (`RG-008`). La ligne est revenue au prix de
          gros automatique, et l'interface **le signale**.
        */}
        {derogation !== null && !derogationApplicable ? (
          <p
            role="alert"
            className="rounded-control border border-warning/40 bg-warning-subtle px-4 py-3 type-body font-medium text-foreground"
          >
            {t("wholesale.detailPriceInvalidated")}
          </p>
        ) : null}

        {/*
          Remise de ligne (`FCT-305`, `RG-009`, `F2`). Le mode est **segmenté**
          (`aria-pressed`), la saisie est **validée localement**, et
          « Appliquer » est l'**action primaire unique** de la modale.
        */}
        <section className="flex flex-col gap-2">
          <p
            id={discountModeId}
            className="type-heading font-semibold text-foreground"
          >
            {t("cart.discountMode")}
          </p>
          <div
            role="group"
            aria-labelledby={discountModeId}
            className="flex flex-wrap gap-2"
          >
            {/*
              Le mode **sélectionné** porte la variante `default` (la couleur
              de marque), le mode non sélectionné la variante `outline` : le
              sélecteur **segmenté** suit ainsi la **convention du POS**
              (`ticket-discount-dialog`, `cash-movement-panel`,
              `receipt-panel`, `payment-panel`). L'état est **annoncé** par
              `aria-pressed` — jamais par la seule couleur. Un sélecteur de
              mode n'est pas une **action** : « Appliquer » reste la **seule
              action primaire** de la modale.
            */}
            <Button
              variant={discountMode === "percent" ? "default" : "outline"}
              aria-pressed={discountMode === "percent"}
              onClick={() => {
                setDiscountMode("percent");
                setDiscountValue("");
                setDiscountError(null);
              }}
            >
              {t("cart.discountPercent")}
            </Button>
            <Button
              variant={discountMode === "amount" ? "default" : "outline"}
              aria-pressed={discountMode === "amount"}
              onClick={() => {
                setDiscountMode("amount");
                setDiscountValue("");
                setDiscountError(null);
              }}
            >
              {t("cart.discountAmount")}
            </Button>
          </div>
          <Label htmlFor={discountValueId}>{t("cart.discountValue")}</Label>
          <Input
            id={discountValueId}
            value={discountValue}
            inputMode="decimal"
            autoComplete="off"
            aria-describedby={discountDescribedBy}
            aria-invalid={discountError !== null}
            onChange={(event) => {
              setDiscountValue(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commitDiscount();
              }
            }}
          />
          <p id={discountHintId} className="type-caption text-muted-foreground">
            {discountMode === "percent"
              ? t("cart.discountPercentHint")
              : t("cart.discountAmountHint")}
          </p>
          {discountError !== null ? (
            <p
              id={discountErrorId}
              role="alert"
              className="type-body font-medium text-destructive-text"
            >
              {t(DISCOUNT_ERROR_MESSAGE_KEYS[discountError.code], {
                amount:
                  discountError.maxCents === null
                    ? ""
                    : formatCartFCFA(discountError.maxCents),
              })}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                commitQuickDiscount(QUICK_DISCOUNT_BASIS_POINTS.five);
              }}
            >
              {t("cart.quickDiscountFive")}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                commitQuickDiscount(QUICK_DISCOUNT_BASIS_POINTS.ten);
              }}
            >
              {t("cart.quickDiscountTen")}
            </Button>
            <Button
              onClick={() => {
                commitDiscount();
              }}
            >
              {t("cart.linePopover.apply")}
            </Button>
          </div>
        </section>

        {/*
          Note libre (`FCT-305`, `AD-06`) : la saisie n'est validée qu'à la
          sortie du champ, pour ne pas tronquer la note au premier espace.
        */}
        <section className="flex flex-col gap-2">
          <p
            id={noteLabelId}
            className="type-heading font-semibold text-foreground"
          >
            {t("cart.note")}
          </p>
          <textarea
            id={noteId}
            rows={3}
            value={noteText}
            aria-labelledby={noteLabelId}
            aria-describedby={noteHintId}
            className={cn(
              "w-full rounded-field border border-input bg-surface-1 px-4 py-3",
              "type-body text-foreground",
            )}
            onChange={(event) => {
              setNoteText(event.target.value);
            }}
            onBlur={() => {
              setNote(line.productId, noteText);
            }}
          />
          <p id={noteHintId} className="type-caption text-muted-foreground">
            {t("cart.noteHint")}
          </p>
        </section>

        {/*
          **État appliqué** (`F1`) : ce bloc lit l'état **réellement** en
          vigueur — et non la saisie en cours. Il est annoncé (`role="status"`)
          pour que le caissier sache que la modification est **prise en
          compte**.
        */}
        <div
          role="status"
          className="flex flex-col gap-1 rounded-card border border-border-subtle bg-surface-2 p-3"
        >
          <p className="type-caption text-muted-foreground">
            {t("cart.linePopover.appliedTitle")}
          </p>
          <p className="type-body font-medium text-foreground">
            {t("cart.linePopover.appliedQuantity", {
              quantity: formatQuantityMilli(line.quantityMilli, locale),
              unit: line.unit,
            })}
          </p>
          <p className="type-body font-medium text-foreground">
            {t("cart.linePopover.appliedDiscount", {
              discount:
                line.discount === null
                  ? t("cart.linePopover.discountNone")
                  : line.discount.kind === "percent"
                    ? t("cart.linePopover.discountPercentValue", {
                        percent: formatQuantityMilli(
                          line.discount.basisPoints * 10,
                          locale,
                        ),
                        amount: formatCartFCFA(discountCents),
                      })
                    : t("cart.linePopover.discountAmountValue", {
                        amount: formatCartFCFA(discountCents),
                      }),
            })}
          </p>
        </div>

        {/*
          **Total de la ligne** (`F1`) : le total **après** remise est le point
          de lecture du caissier ; le total **avant** remise n'est affiché que
          s'il diffère.
        */}
        <div className="flex flex-col gap-1 rounded-card border border-border-subtle bg-surface-2 p-3">
          <p className="type-caption text-muted-foreground">
            {t("cart.linePopover.totalTitle")}
          </p>
          <Amount
            value={centsToDecimalString(totalCents)}
            size="title"
            className="text-foreground"
          />
          {subtotalCents !== totalCents ? (
            <p className="type-caption text-muted-foreground">
              {t("cart.linePopover.totalBeforeDiscount", {
                amount: formatCartFCFA(subtotalCents),
              })}
            </p>
          ) : null}
        </div>

        {lineError !== null ? <CartErrorAlert id={cartErrorId} error={lineError} /> : null}

        <p className="type-caption text-muted-foreground">
          {t("cart.linePopover.shortcuts")}
        </p>
      </div>
    </div>,
    document.body,
  );
}
