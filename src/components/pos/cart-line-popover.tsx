"use client";

import { Minus, Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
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
  resolveQuantityStepMilli,
  stepQuantityMilli,
  validateLineDiscountDraft,
  type LineDiscountDraftError,
  type LineDiscountMode,
} from "./cart-line-popover-rules";
import { usePosCart } from "./pos-cart-provider";

/**
 * Modale de ligne du panier — `FCT-305`, `RG-014`, `RG-009`, `AD-06`.
 *
 * ## Ce que la modale permet
 *
 * - **quantité** — décimales autorisées (`RG-014`), **pas adapté à l'unité**
 *   de la ligne (un kilo de riz s'ajuste par 0,1 kg, une baguette par 1) ;
 * - **remise de ligne** — en **FCFA** ou en **%**, **validée avant l'appel**
 *   au domaine ;
 * - **note libre** — conservée dans le panier client (`AD-06`).
 *
 * ## La modale est **centrée à l'écran**, avec un **voile** (`P12.3`)
 *
 * La modale est une **vraie modale** : elle est rendue dans un **portail**
 * (`document.body`), **centrée** dans la fenêtre, au-dessus d'un **voile**
 * (`--overlay` du design system). Le voile est le **seul** élément qui
 * ferme la modale au clic : un clic **dans** la boîte ne la ferme pas.
 *
 * ### La structure — deux plans **frères**, jamais emboîtés
 *
 * ```
 * <div data-cart-line-modal>          ← racine **statique** (aucun plan)
 *   ├─ <div data-cart-line-overlay>   ← le VOILE   · fixed inset-0 · z-40
 *   └─ <div>                          ← la COUCHE  · fixed inset-0 · z-[45]
 *        └─ <div role="dialog">       ← la BOÎTE   · pointer-events-auto
 * ```
 *
 * La racine est **statique** : elle ne crée **aucun contexte d'empilement**.
 * Les `z-index` du voile et de la couche sont donc **réels** — ils sont
 * comparés à ceux du **PIN Manager** (`z-50`, `ui/dialog.tsx`) et des
 * **toasts** (`z-60`), et non plafonnés par un plan intermédiaire.
 *
 * ### L'ordre des plans (`P12.3` § 2.1)
 *
 * | Plan | Élément | Rôle |
 * | :---: | :--- | :--- |
 * | `z-40` | le **voile** | fond de la modale — ferme au clic |
 * | `z-40` | la **feuille basse** du panier (mobile) | sous la modale |
 * | `z-[45]` | la **boîte** de la modale | le contenu de la modale |
 * | `z-50` | le **PIN Manager** (`ui/dialog.tsx`) | **au-dessus** de la modale |
 * | `z-60` | **toasts** et **voiles hors-ligne** | au-dessus de tout |
 *
 * Le plan `z-[45]` de la boîte est **délibérément** inférieur à celui du PIN
 * Manager : c'est ce qui rend la remise **supérieure à 10 %** accessible
 * (`RG-009`, `SEC-02`) — le PIN se superpose **à la modale**, il ne passe
 * pas derrière elle. La feuille basse du panier (`cart-bottom-sheet.tsx`)
 * est, pour la même raison, ramenée à `z-40` : sur mobile, elle est le
 * **support** de la modale (c'est elle qui porte les lignes du panier), elle
 * ne doit donc **pas** passer devant elle.
 *
 * ## Le comportement **modal** est complet
 *
 * | Comportement | Mise en œuvre |
 * | :--- | :--- |
 * | **focus piégé** | `Tab` / `Shift+Tab` **bouclent** dans la modale |
 * | **focus initial** | le champ **quantité** |
 * | **focus restitué** | la ligne du panier, à la fermeture |
 * | **défilement bloqué** | `document.body` ne défile plus ; l'état est **restauré** à la fermeture |
 * | **fond inerte** | le contenu de fond porte `inert` : il n'est plus atteignable, ni au pointeur, ni au clavier |
 * | **`Échap`** | ferme la modale |
 *
 * ## La modale **confirme** ce qu'elle applique (`F1`)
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
 * ## La modale **reste dans la fenêtre** (`F5`)
 *
 * La boîte est **bornée** par la hauteur disponible (`100dvh`) : quand le
 * contenu est plus haut que l'écran — un téléphone de 5 pouces en boutique —
 * c'est le **contenu** qui défile, jamais la boîte hors de l'écran.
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
 * dans la modale (`role="alert"`), il n'est jamais silencieux. Le PIN
 * Manager est **au-dessus** de la modale : son plan (`z-50`) est **supérieur**
 * à celui de la boîte (`z-[45]`) — il n'a pas à compter sur l'ordre de montage
 * des portails pour émerger au-dessus du fond.
 *
 * À plan égal (`z-40` : voile et feuille basse), l'**ordre du document**
 * tranche : le voile est rendu dans un **portail**, monté **après** la
 * feuille basse — il est donc au-dessus d'elle.
 *
 * ## Accessibilité (`F6`, `NFR-07`)
 *
 * - `role="dialog"` + `aria-modal="true"` : la modale est **modale** ; avant
 *   `P12.3`, elle était un popover **non modal** (`aria-modal="false"`) ;
 * - `aria-labelledby` : la modale est annoncée par le **nom du produit** ;
 * - les champs portent `aria-describedby` : les **aides** et les **erreurs**
 *   sont annoncées, et les erreurs sont en `role="alert"` ;
 * - les boutons `−` / `+` portent `aria-keyshortcuts` et répondent aux
 *   touches `+` / `−` ; `Entrée` valide, `Échap` ferme ;
 * - le focus **entre** dans la modale (champ quantité) à l'ouverture, il est
 *   **piégé** dedans, et il **revient** sur la ligne à la fermeture ;
 * - la modale est rendue dans un **portail** (`document.body`) : elle n'est
 *   jamais tronquée par le défilement de la liste du panier.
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

/**
 * Sélecteur des éléments **focusables** de la modale — le focus y est
 * **piégé** (`Tab` / `Shift+Tab` y bouclent).
 */
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

/** Propriétés de {@link CartLinePopover}. */
export interface CartLinePopoverProps {
  /** Ligne éditée. */
  readonly line: CartLine;
  /**
   * Ferme la modale.
   *
   * @param restoreFocus `true` pour rendre le focus à la ligne d'origine.
   */
  readonly onClose: (restoreFocus: boolean) => void;
}

/**
 * Relève les éléments **focusables** d'un conteneur.
 *
 * Les éléments **masqués** (hauteur nulle) sont écartés : ils ne peuvent
 * pas recevoir le focus, ils ne doivent donc pas figurer dans la boucle.
 *
 * @param container Conteneur de la modale.
 * @returns Les éléments focusables, dans l'ordre du document.
 */
function collectFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((element) => element.getClientRects().length > 0);
}

/**
 * **Piege** le focus dans la modale — `Tab` et `Shift+Tab` y bouclent.
 *
 * @param event Événement clavier (`Tab`).
 * @param container Boîte de la modale.
 */
function trapFocus(
  event: ReactKeyboardEvent<HTMLDivElement>,
  container: HTMLElement | null,
): void {
  if (container === null) {
    return;
  }

  const focusable = collectFocusable(container);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (first === undefined || last === undefined) {
    event.preventDefault();
    container.focus();

    return;
  }

  const active = document.activeElement;

  /*
   * `Shift+Tab` sur le **premier** élément : le focus revient au **dernier**
   * (la boucle est bouclée).
   */
  if (event.shiftKey) {
    if (active === first || active === container) {
      event.preventDefault();
      last.focus();
    }

    return;
  }

  /*
   * `Tab` sur le **dernier** élément : le focus revient au **premier**.
   */
  if (active === last) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Modale de ligne du panier.
 *
 * @param props Propriétés de la modale.
 * @returns La modale (portail dans `document.body`).
 */
export function CartLinePopover({ line, onClose }: CartLinePopoverProps) {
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
  const rootRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inertedRef = useRef<HTMLElement[]>([]);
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
  /*
   * La **dernière saisie** de la note est mémorisée **au fil de la frappe** :
   * la fermeture — par le voile ou par la touche `Échap` — enregistre donc
   * la note **telle qu'elle a été tapée**, sans dépendre du moment où
   * l'effet de rendu s'exécute.
   *
   * La note est par ailleurs validée **à la sortie du champ** : la saisie
   * n'est donc pas tronquée au premier espace (`setLineNote` normalise la
   * note).
   */
  const noteTextRef = useRef(noteText);

  /** Pas de quantité de la ligne — déduit de son unité de vente. */
  const stepMilli = resolveQuantityStepMilli(line.unit);

  // Le focus entre dans la modale : le premier champ est la quantité.
  useEffect(() => {
    quantityInputRef.current?.focus();
  }, []);

  /**
   * Rend le **fond** de nouveau **vivant** — il redevient focusable.
   *
   * L'appel est **synchrone** et précède la fermeture : le focus rendu à la
   * ligne du panier (`cart-line-item.tsx`) ne doit pas tomber sur un élément
   * encore **inerte** — un tel élément ne reçoit pas le focus.
   */
  const releaseBackground = (): void => {
    for (const element of inertedRef.current) {
      element.removeAttribute("inert");
    }

    inertedRef.current = [];
  };

  /**
   * Ferme la modale — la **note** est enregistrée, le fond redevient
   * accessible, puis le focus est rendu à la ligne.
   *
   * @param restoreFocus `true` pour rendre le focus à la ligne d'origine.
   */
  const close = (restoreFocus: boolean): void => {
    setNote(line.productId, noteTextRef.current);
    releaseBackground();
    onClose(restoreFocus);
  };

  /*
   * Le **fond de page ne défile plus** tant que la modale est ouverte : le
   * caissier ne fait pas glisser le ticket derrière la modale. L'état
   * précédent est **restauré** à la fermeture — y compris quand la modale
   * se ferme parce que le panier a été remis à zéro.
   */
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  /*
   * Le **fond est inerte** : il n'est plus atteignable, ni au pointeur, ni au
   * clavier, ni par les technologies d'assistance. Seuls les éléments
   * montés **après** la modale (le portail du PIN Manager, par exemple)
   * échappent à cette règle — ils sont, par construction, **au-dessus**
   * (plan `z-50`, contre `z-[45]` pour la boîte).
   */
  useEffect(() => {
    const root = rootRef.current;

    if (root === null) {
      return;
    }

    for (const child of Array.from(document.body.children)) {
      if (!(child instanceof HTMLElement) || child === root) {
        continue;
      }

      child.setAttribute("inert", "");
      inertedRef.current.push(child);
    }

    return () => {
      releaseBackground();
    };
  }, []);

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
    /*
     * La racine est **statique** : elle ne crée **aucun contexte
     * d'empilement**. Les plans du voile (`z-40`) et de la couche de la boîte
     * (`z-[45]`) sont donc **réels** — ils sont comparés au PIN Manager
     * (`z-50`) et aux toasts (`z-60`), et non plafonnés par un plan
     * intermédiaire. Elle est, en outre, **exclue** du fond inerte : c'est
     * elle qui porte la modale.
     */
    <div ref={rootRef} data-cart-line-modal>
      {/*
        Le **voile** — jeton `--overlay` du design system. Il est le **seul**
        élément qui ferme la modale au clic : il est le **frère** de la
        couche de la boîte, jamais son **ancêtre** — un clic **dans** la
        boîte ne peut donc pas l'atteindre.
      */}
      <div
        data-cart-line-overlay
        aria-hidden="true"
        className="fixed inset-0 z-40 bg-overlay"
        onClick={() => {
          close(true);
        }}
      />

      {/*
        La **couche** de la boîte : elle **centre** la boîte dans la fenêtre
        et la porte **au-dessus** du voile (`z-[45]`). Elle est **transparente**
        au pointeur (`pointer-events-none`) : c'est donc le voile — et lui seul
        — qui reçoit les clics hors de la boîte.
      */}
      <div className="pointer-events-none fixed inset-0 z-[45] flex items-center justify-center p-4">
        {/*
          La **boîte centrée** — elle ne **jamais** dépasse la fenêtre : sa
          hauteur est bornée par la fenêtre (`100dvh`), le contenu défile à
          l'intérieur. Elle reçoit à nouveau les événements (`pointer-events
          -auto`) : les champs y restent atteignables, à la souris comme au
          clavier.
        */}
        <div
          ref={dialogRef}
          data-cart-line-popover
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              /*
               * `Échap` ferme **la modale**, et rien d'autre : la feuille
               * basse du panier (mobile) écoute aussi `Échap` au niveau du
               * document — sans cette coupure, les deux se fermeraient d'un
               * coup et le caissier perdrait son panier d'un coup d'écran.
               */
              event.stopPropagation();
              event.nativeEvent.stopImmediatePropagation();
              close(true);

              return;
            }

            /*
             * Le **focus est piégé** : `Tab` et `Shift+Tab` bouclent dans la
             * modale, le focus n'atteint jamais les éléments du fond.
             */
            if (event.key === "Tab") {
              trapFocus(event, dialogRef.current);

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
          className={cn(
            "pointer-events-auto relative flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col",
            "overflow-hidden rounded-dialog border border-border-subtle",
            "bg-surface-raised shadow-elev-3",
          )}
        >
          {/*
            En-tête : nom du produit (rôle `title`) et sous-titre (quantité ×
            prix unitaire). Le sous-titre est **décoratif** : il répète une
            information déjà portée par les blocs de la modale.
          */}
          <div className="flex shrink-0 items-start justify-between gap-2 border-b border-border-subtle px-4 py-3">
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
                close(true);
              }}
            >
              <X aria-hidden="true" />
            </Button>
          </div>

          {/*
            Corps : le contenu défile **à l'intérieur** de la modale quand la
            hauteur disponible est insuffisante (`F5`) — les champs restent donc
            toujours atteignables, y compris au clavier.
          */}
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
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
              `DETAIL_PRICE`, liée à la ligne), et le refus s'affiche dans la
              modale (`role="alert"`) — jamais en silence.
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
                // La frappe est mémorisée **immédiatement** : la fermeture
                // par le voile enregistre la note telle qu'elle a été tapée.
                noteTextRef.current = event.target.value;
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
        </div>
      </div>
    </div>,
    document.body,
  );
}
