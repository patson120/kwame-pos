"use client";

import { Minus, Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import type { RefObject } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatCartFCFA,
  formatQuantityMilli,
  isDetailPriceAuthorizationApplicable,
  parseQuantityMilli,
  type CartLine,
} from "@/lib/pos-cart";
import { QUICK_DISCOUNT_BASIS_POINTS } from "@/lib/pos-cart-swipe";
import { cn } from "@/lib/utils";

import { CartErrorAlert } from "./cart-error-alert";
import { usePosCart } from "./pos-cart-provider";

/**
 * Popover de ligne du panier — `FCT-305`.
 *
 * ## Ce que le popover permet
 *
 * - **quantité** — décimales autorisées (`RG-014`) ;
 * - **remise de ligne** — en **FCFA** ou en **%** ;
 * - **note libre** — conservée dans le panier client (`AD-06`).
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
 * ## Accessibilité
 *
 * - `role="dialog"` + `aria-modal="false"` : le popover est **non modal**,
 *   il laisse le reste de l'écran accessible ;
 * - `aria-labelledby` : le popover est annoncé par le **nom du produit** ;
 * - le focus **entre** dans le popover (champ quantité) à l'ouverture et
 *   **revient** sur la ligne à la fermeture ;
 * - la touche **`Échap`** ferme le popover ;
 * - le popover est rendu dans un **portail** (`document.body`) : il n'est
 *   jamais tronqué par le défilement de la liste du panier.
 */

/** Modes de remise proposés — `FCT-305` (« FCFA ou % »). */
type DiscountMode = "amount" | "percent";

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
  const discountId = useId();
  const noteId = useId();
  const quantityInputRef = useRef<HTMLInputElement>(null);
  const [quantityText, setQuantityTextState] = useState(
    () => formatQuantityMilli(line.quantityMilli, locale),
  );
  const [discountMode, setDiscountMode] = useState<DiscountMode>("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [noteText, setNoteText] = useState(line.note);
  const noteTextRef = useRef(noteText);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  // Le focus entre dans le popover : le premier champ est la quantité.
  useEffect(() => {
    quantityInputRef.current?.focus();
  }, []);

  // La note est validée **à la sortie du champ** : la saisie n'est donc pas
  // tronquée au premier espace (`setLineNote` normalise la note).
  useEffect(() => {
    noteTextRef.current = noteText;
  }, [noteText]);

  // Positionnement du popover, recalculé au défilement et au redimensionnement.
  useEffect(() => {
    const update = (): void => {
      const anchor = anchorRef.current;

      if (anchor === null) {
        return;
      }

      const rect = anchor.getBoundingClientRect();

      setPosition({
        top: rect.bottom + 8,
        left: rect.left,
        width: rect.width,
      });
    };

    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);

    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [anchorRef]);

  // Clic à l'extérieur : le popover se referme.
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target;

      if (!(target instanceof Element)) {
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
   * Valide la quantité saisie — `FCT-305`, `RG-014`.
   *
   * La saisie est normalisée (`: 1,50` → `1,5`) : le champ affiche donc
   * toujours la quantité **réellement** appliquée à la ligne. Une saisie
   * illisible est **refusée** (erreur explicite), le texte saisi est conservé
   * pour que le caissier puisse le corriger.
   */
  const commitQuantity = (): void => {
    setQuantityText(line.productId, quantityText);

    const parsed = parseQuantityMilli(quantityText);

    if (parsed !== null) {
      setQuantityTextState(formatQuantityMilli(parsed, locale));
    }
  };

  /**
   * Applique la remise saisie — `FCT-305`, `RG-009`, `AD-04`.
   *
   * La remise **supérieure à 10 %** déclenche automatiquement le **PIN
   * Manager** : le panier demande la validation du responsable et réapplique
   * la remise dès qu'elle est accordée (`P3.4`).
   */
  const commitDiscount = (): void => {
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
    applyQuickDiscount(line.productId, basisPoints);
  };

  const lineError = error !== null && error.productId === line.productId ? error : null;

  /*
   * La dérogation « prix détail autorisé » (`RG-008`) : elle est
   * **applicable** tant que la quantité de la ligne est celle qui a été
   * autorisée. Un changement de quantité la rend **inapplicable** — et
   * l'interface le signale.
   */
  const derogation = line.detailPriceAuthorization;
  const derogationApplicable = isDetailPriceAuthorizationApplicable(line);

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          setNote(line.productId, noteTextRef.current);
          onClose(true);
        }
      }}
      style={{
        top: position?.top ?? 0,
        left: position?.left ?? 0,
        width: position?.width ?? 0,
        maxWidth: "26rem",
      }}
      className="fixed z-[60] flex flex-col gap-3 rounded-dialog border border-border-subtle bg-surface-raised p-4 shadow-elev-2"
    >
      <div className="flex items-start justify-between gap-2">
        <p id={titleId} className="type-body font-semibold">
          {line.name}
        </p>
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

      <div className="flex flex-col gap-2">
        <Label htmlFor={quantityId}>{t("cart.quantity")}</Label>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label={t("cart.quantityDecrease")}
            onClick={() => {
              const next = formatQuantityMilli(
                Math.max(0, line.quantityMilli - 1000),
                locale,
              );

              setQuantityTextState(next);
              setQuantityText(line.productId, next);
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
            onClick={() => {
              const next = formatQuantityMilli(
                line.quantityMilli + 1000,
                locale,
              );

              setQuantityTextState(next);
              setQuantityText(line.productId, next);
            }}
          >
            <Plus aria-hidden="true" />
          </Button>
        </div>
        <p className="type-caption text-muted-foreground">
          {t("cart.quantityUnit", { unit: line.unit })}
        </p>
      </div>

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
        La dérogation a été accordée pour une **autre quantité** : elle n'est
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

      <div className="flex flex-col gap-2">
        <Label id={discountId}>{t("cart.discountMode")}</Label>
        <div
          role="group"
          aria-labelledby={discountId}
          className="flex flex-wrap gap-2"
        >
          <Button
            variant={discountMode === "percent" ? "default" : "outline"}
            aria-pressed={discountMode === "percent"}
            onClick={() => {
              setDiscountMode("percent");
            }}
          >
            {t("cart.discountPercent")}
          </Button>
          <Button
            variant={discountMode === "amount" ? "default" : "outline"}
            aria-pressed={discountMode === "amount"}
            onClick={() => {
              setDiscountMode("amount");
            }}
          >
            {t("cart.discountAmount")}
          </Button>
        </div>
        <Input
          value={discountValue}
          inputMode="decimal"
          autoComplete="off"
          aria-label={t("cart.discountValue")}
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
        <p className="type-caption text-muted-foreground">
          {discountMode === "percent"
            ? t("cart.discountPercentHint")
            : t("cart.discountAmountHint")}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="accent"
            onClick={() => {
              commitDiscount();
            }}
          >
            {t("cart.applyDiscount")}
          </Button>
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
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={noteId}>{t("cart.note")}</Label>
        <textarea
          id={noteId}
          rows={2}
          value={noteText}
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
        <p className="type-caption text-muted-foreground">{t("cart.noteHint")}</p>
      </div>

      {lineError !== null ? <CartErrorAlert error={lineError} /> : null}
    </div>,
    document.body,
  );
}
