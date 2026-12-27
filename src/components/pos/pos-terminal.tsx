"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";

import { usePosCatalog } from "@/components/offline/offline-catalog-provider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getOfflineStore } from "@/lib/offline/offline-database";
import { OFFLINE_META_CATALOG_TOTAL } from "@/lib/offline/offline-schema";
import { readOfflineMetaValue } from "@/lib/offline/offline-store";
import { playPosFeedback } from "@/lib/pos-feedback";
import { readPosPreferences } from "@/lib/pos-preferences";
import type { PosBarcodeResolutionCode, PosProductTile } from "@/lib/pos-types";
import { resolvePosBarcodeAction } from "@/server/sales/actions";

import { BarcodeScanner } from "./barcode-scanner";
import { CategoryFilter } from "./category-filter";
import { POS_MATCH_MODE_LABEL_KEYS } from "./pos-match-mode";
import { ProductGrid, type ProductGridEmptyState } from "./product-grid";
import { usePosCart } from "./pos-cart-provider";
import { usePosSelection } from "./pos-selection-provider";
import { StationPreferencesButton } from "./station-preferences";

/**
 * Terminal POS — grille produits, filtres, recherche et scan — `FCT-302`,
 * `FCT-303`, `UI-05`, `UI-06`.
 *
 * ## L'état de recherche vit dans l'URL
 *
 * Le composant ne filtre **rien** lui-même : il réécrit les paramètres
 * d'URL (`?q=…&category=…&page=…`), et le serveur renvoie la page
 * correspondante. La grille reste donc partageable, rechargeable, et le
 * client ne reçoit jamais le catalogue complet.
 *
 * ## Hors ligne, l'état de recherche vit **localement** (`D6`, `D7`)
 *
 * Le fournisseur du catalogue porte la bascule : en ligne, il réécrit l'URL
 * comme avant ; hors ligne, il filtre le **catalogue local** avec les mêmes
 * règles que le serveur. Le terminal lui-même n'a pas à le savoir.
 *
 * ## Hors ligne, le **scan** est résolu **localement** (§5.6, `FCT-303`)
 *
 * Le scan fait partie de la caisse complète hors ligne : le code-barres est
 * donc cherché dans la base locale, avec la **même** règle qu'en ligne
 * (correspondance exacte). L'action serveur n'est jamais appelée hors ligne.
 *
 * ## Le retour sensoriel est déclenché **ici**
 *
 * Le clic sur une tuile et la lecture d'un code-barres déclenchent le bip et
 * la vibration (`UI-05`, `UI-06`), **avant** l'émission de la sélection : le
 * caissier est ainsi certain que l'action a été prise en compte. Les
 * préférences du poste sont relues **à chaque** retour sensoriel : un
 * interrupteur basculé s'applique donc instantanément.
 *
 * ## La sélection part vers le panier (`P3.2`)
 *
 * Le terminal ne construit **aucun** panier : il émet un **événement de
 * sélection** (voir `src/lib/pos-selection.ts`), que le panier s'abonnera.
 */

/** Délai de déclenchement de la recherche différée (ms). */
const SEARCH_DEBOUNCE_MS = 250;

/**
 * Durée maximale d'attente du **catalogue local** hors ligne (ms).
 *
 * La lecture de la base locale est **asynchrone** : le squelette doit
 * couvrir ce temps (`E5`). Au-delà, le catalogue local est considéré comme
 * **indisponible** — la grille affiche alors un **état vide explicite**
 * (`E6`) et non un squelette éternel.
 */
const LOCAL_CATALOG_LOADING_MS = 2500;

/**
 * Terminal POS.
 *
 * ## La grille a **une seule source** (`D6`)
 *
 * Le terminal ne lit **plus** les props de la page : il consomme le
 * **fournisseur du catalogue**, qui sert le catalogue **serveur** en ligne
 * et le catalogue **local** hors ligne. Le comportement en ligne est donc
 * **strictement inchangé** (`D16`).
 *
 * @returns Le terminal.
 */
export function PosTerminal() {
  const t = useTranslations("pos");
  const {
    items,
    total,
    page,
    pageCount,
    matchMode,
    categories,
    state,
    isOnline,
    isLocal,
    isNavigating,
    navigate,
    reloadLocal,
    resolveLocalBarcode,
  } = usePosCatalog();
  const { select } = usePosSelection();
  const { registerStockLevel } = usePosCart();
  const [term, setTerm] = useState(state.search);
  const [highlighted, setHighlighted] = useState<PosProductTile | null>(null);
  const [scanIncident, setScanIncident] = useState<
    PosBarcodeResolutionCode | "unknown" | null
  >(null);
  const [isResolving, setIsResolving] = useState(false);
  /*
   * Le **catalogue local** est-il **indisponible** ? La lecture de la base
   * locale est asynchrone : le squelette couvre d'abord ce temps (`E5`), et
   * l'état vide **explicite** ne s'affiche qu'ensuite (`E6`).
   */
  const [isLocalCatalogUnavailable, setIsLocalCatalogUnavailable] =
    useState(false);

  /*
   * Hors ligne, le catalogue affiché est le **catalogue local** : sa lecture
   * est asynchrone, et la grille ne doit donc pas afficher le catalogue
   * **serveur** (le dernier rendu en ligne) pendant ce temps (`E5`).
   *
   * Passé le délai d'attente, le catalogue local est considéré comme
   * indisponible : la grille affiche alors un **état vide explicite** et
   * propose de le recharger (`E6`) — jamais un squelette éternel.
   */
  useEffect(() => {
    if (isOnline || isLocal) {
      setIsLocalCatalogUnavailable(false);

      return;
    }

    const timer = setTimeout(() => {
      setIsLocalCatalogUnavailable(true);
    }, LOCAL_CATALOG_LOADING_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [isLocal, isOnline]);

  /*
   * Le **nombre de produits** du catalogue local (`undefined` : pas encore
   * lu · `null` : absent de la base locale · nombre : produits téléchargés).
   *
   * Il permet de distinguer « le catalogue local est **vide** » de « la
   * recherche ne trouve **rien** » (`E6`) : sans ce chiffre, les deux
   * situations affichent le même message — et le caissier conclut que
   * l'article n'existe pas, alors que le catalogue n'a jamais été
   * téléchargé.
   */
  const [localCatalogSize, setLocalCatalogSize] = useState<number | null | undefined>(
    undefined,
  );

  useEffect(() => {
    if (isOnline || !isLocal) {
      return;
    }

    let cancelled = false;

    void getOfflineStore()
      .then((store) =>
        readOfflineMetaValue<number>(store, OFFLINE_META_CATALOG_TOTAL),
      )
      .then((total) => {
        if (!cancelled) {
          setLocalCatalogSize(total);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLocalCatalogSize(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isLocal, isOnline]);

  /*
   * Le catalogue local **vide** (jamais téléchargé, quota atteint, navigation
   * privée) n'est **pas** un résultat de recherche : le message « aucun
   * produit ne correspond » serait **trompeur** (`E6`). On le distingue
   * donc du **résultat de recherche** par le nombre de produits réellement
   * téléchargés sur le poste.
   */
  const isLocalCatalogEmpty =
    !isOnline &&
    isLocal &&
    total === 0 &&
    localCatalogSize !== undefined &&
    (localCatalogSize === null || localCatalogSize === 0);

  /*
   * Hors ligne, le catalogue local est indisponible : la grille n'affiche
   * alors **ni** produits **ni** squelette, mais un **état vide explicite**
   * (`E6`).
   */
  const showLocalCatalogUnavailable =
    !isOnline && !isLocal && isLocalCatalogUnavailable;

  /**
   * Recharge la base locale — l'action proposée par l'état vide.
   */
  const handleReloadLocalCatalog = useCallback((): void => {
    void reloadLocal();
  }, [reloadLocal]);

  /*
   * L'état vide **hors ligne** : le catalogue local est indisponible (lecture
   * impossible) ou vide (jamais téléchargé). Le message est alors **explicite**
   * — il ne dit pas « aucun produit ne correspond à cette recherche » — et il
   * propose une **action utile** (`E6`).
   */
  const localCatalogEmptyState = useMemo(
    (): ProductGridEmptyState | undefined =>
      showLocalCatalogUnavailable || isLocalCatalogEmpty
        ? {
            variant: "offline",
            title: t("grid.offlineEmpty"),
            description: t("grid.offlineEmptyHint"),
            action: (
              <Button variant="secondary" onClick={handleReloadLocalCatalog}>
                {t("grid.retryCatalog")}
              </Button>
            ),
          }
        : undefined,
    [
      handleReloadLocalCatalog,
      isLocalCatalogEmpty,
      showLocalCatalogUnavailable,
      t,
    ],
  );

  // Le terme saisi suit l'état de la grille : une navigation (retour arrière,
  // lien partageable) réaligne le champ sur la recherche affichée.
  useEffect(() => {
    setTerm(state.search);
  }, [state.search]);

  /*
   * Le produit **scanné** est hors de la page courante : son état de stock
   * n'est donc pas connu du serveur. Il est transmis au panier dès qu'il est
   * résolu, afin que la ligne porte le bon badge (`RG-003`).
   */
  useEffect(() => {
    if (highlighted !== null) {
      registerStockLevel(highlighted.id, highlighted.stockLevel);
    }
  }, [highlighted, registerStockLevel]);

  // Recherche différée : la frappe ne déclenche qu'une requête, après une
  // courte pause.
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
   * Sélectionne un produit : retour sensoriel puis émission de l'événement.
   *
   * ## Un **seul** retour sensoriel par action
   *
   * Le motif joué dépend de l'**origine** de la sélection : un clic sur une
   * tuile joue le bip d'**ajout** (`UI-06`), une lecture de code-barres joue
   * le bip de **scan** (`FCT-303`). Les deux motifs ne se cumulent pas : le
   * caissier entend un signal unique par action, ce qui lui permet de
   * compter les articles ajoutés à l'oreille.
   *
   * @param product Produit sélectionné.
   * @param source Origine de la sélection.
   */
  const handleSelect = useCallback(
    (product: PosProductTile, source: "tile-click" | "barcode-scan"): void => {
      playPosFeedback(
        source === "barcode-scan" ? "scan-success" : "add",
        readPosPreferences(),
      );

      select({
        productId: product.id,
        barcode: product.barcode,
        name: product.name,
        sellPrice: product.sellPrice,
        wholesalePrice: product.wholesalePrice,
        wholesaleMinQty: product.wholesaleMinQty,
        unit: product.unit,
        source,
      });
    },
    [select],
  );

  /**
   * Traite un code-barres lu (caméra, douchette ou saisie manuelle).
   *
   * ## Hors ligne, le code-barres est résolu **localement** (`D7`, §5.6)
   *
   * Le scan fait partie de la caisse **complète** hors ligne : il est donc
   * résolu dans la base locale, avec la même règle qu'en ligne
   * (correspondance exacte). L'action serveur n'est **jamais** appelée hors
   * ligne : un poste hors ligne ne dépend donc d'aucun aller-retour réseau.
   *
   * @param code Code-barres lu.
   */
  const handleCode = useCallback(
    async (code: string): Promise<void> => {
      setScanIncident(null);
      setIsResolving(true);

      if (!isOnline) {
        if (code.trim().length === 0) {
          setIsResolving(false);
          playPosFeedback("error", readPosPreferences());
          setScanIncident("invalid");

          return;
        }

        const product = await resolveLocalBarcode(code);

        setIsResolving(false);

        if (product === null) {
          // Erreur : **double vibration** + alerte sonore (`UI-05`, `UI-06`).
          playPosFeedback("error", readPosPreferences());
          setScanIncident("not-found");

          return;
        }

        setHighlighted(product);

        handleSelect(product, "barcode-scan");

        return;
      }

      try {
        const result = await resolvePosBarcodeAction(code);

        setIsResolving(false);

        if (!result.ok || result.product === null) {
          // Erreur : **double vibration** + alerte sonore (`UI-05`, `UI-06`).
          playPosFeedback("error", readPosPreferences());
          setScanIncident(result.code ?? "unknown");

          return;
        }

        setHighlighted(result.product);

        handleSelect(result.product, "barcode-scan");
      } catch {
        /*
         * Le réseau a **coupé** pendant l'appel : le scan est repris par le
         * chemin local au prochain code lu, et le caissier est averti.
         */
        setIsResolving(false);
        playPosFeedback("error", readPosPreferences());
        setScanIncident("unknown");
      }
    },
    [handleSelect, isOnline, resolveLocalBarcode],
  );

  return (
    <div
      className="flex min-w-0 flex-col gap-3 sm:gap-4"
      aria-busy={
        isNavigating ||
        isResolving ||
        (!isOnline && !isLocal && !isLocalCatalogUnavailable)
      }
    >
      {/*
        La grille vit dans **une** carte (`CDC v2.32` § 4.3, n° 1 et 3) :
        recherche, filtres, scan et produits forment **une** grappe, distincte
        du panier par son **plan** et sa bordure — pas par une ombre.
      */}
      <Card>
        {/*
          L'en-tête et le contenu de la carte se **resserrent** sur mobile :
          lePadding passe de 24 px à 16 px, ce qui rend **32 px** de largeur
          utile au contenu — c'est la moitié du gain de largeur nécessaire
          pour que la section tienne dans 360 px sans défiler
          horizontalement (`FCT-302`, `NFR-07`).
        */}
        <CardHeader className="p-4 sm:p-6">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2 sm:gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <CardTitle>{t("grid.label")}</CardTitle>
              <p className="type-caption text-muted-foreground">
                {t("search.hint")}
              </p>
            </div>

            <StationPreferencesButton />
          </div>
        </CardHeader>

        <CardContent className="flex min-w-0 flex-col gap-3 p-4 pt-0 sm:gap-4 sm:p-6 sm:pt-0">
          <Label htmlFor="pos-search">{t("search.label")}</Label>

          {/*
            La **recherche** ne déborde jamais : la ligne porte `min-w-0` et
            le champ est posé dans un **conteneur** contraint (`min-w-0`),
            faute de quoi la largeur intrinsèque d'un `<input>` (≈ 160 px)
            empêcherait le champ de rétrécir sous 360 px — le bouton
            d'effacement (48 px) et le champ se chevaucheraient alors
            (`NFR-07`).

            ## Le corps du champ est **compact**, mais **pas au focus**

            Le champ passe à 14 px sur mobile (densité de l'écran) : iOS
            zoome la page à la prise de focus d'un champ dont le corps est
            inférieur à 16 px (règle documentée par le design system,
            `src/components/ui/input.tsx`). Le corps remonte donc à 16 px
            **au focus** (`focus:text-base`) : la page ne zoome pas, et le
            champ reste lisible pendant la saisie.
          */}

          <div className="flex min-w-0 items-center gap-2">
            <div className="min-w-0 flex-1">
              <Input
                id="pos-search"
                type="search"
                inputMode="search"
                autoComplete="off"
                value={term}
                onChange={(event) => {
                  setTerm(event.target.value);
                }}
                className="px-3 py-2 text-sm focus:text-base sm:px-4 sm:py-3 sm:text-base"
              />
            </div>
            {/*
              Effacement de la recherche : cible tactile de 48 px (`NFR-07`),
              libellé **traduit** et annoncé par `aria-label` (`I18N-03`).
            */}
            <Button
              variant="outline"
              size="icon"
              disabled={term.length === 0}
              aria-label={t("search.clear")}
              onClick={() => {
                setTerm("");
                navigate({ ...state, search: "", page: 1 });
              }}
            >
              <X aria-hidden="true" />
            </Button>
          </div>

          <CategoryFilter
            categories={categories}
            selectedId={state.categoryId}
            onSelect={(categoryId) => {
              navigate({ ...state, categoryId, page: 1 });
            }}
          />

          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 sm:gap-3">
            <p className="type-caption text-muted-foreground">
              {t("grid.count", { count: total })}
              {" · "}
              {t(POS_MATCH_MODE_LABEL_KEYS[matchMode])}
            </p>
          </div>

          <BarcodeScanner
            onCode={(code) => {
              void handleCode(code);
            }}
          />

          {scanIncident !== null ? (
            <p
              role="alert"
              className="rounded-control border border-destructive/50 bg-surface-1 px-3 py-2 type-body font-medium text-foreground sm:px-4 sm:py-3"
            >
              {scanIncident === "not-found"
                ? t("scan.unknownCode")
                : scanIncident === "invalid"
                  ? t("scan.invalidCode")
                  : scanIncident === "unauthenticated"
                    ? t("errors.unauthenticated")
                    : scanIncident === "forbidden"
                      ? t("errors.forbidden")
                      : t("errors.unknown")}
            </p>
          ) : null}

          {/*
            Pendant la navigation, la grille affiche un **squelette**
            (`CDC v2.32` § 4.3, pattern « squelette ») : la forme de la future
            donnée est déjà là, donc la page ne « saute » pas au retour de la
            requête.

            Hors ligne, le squelette couvre aussi la **lecture du catalogue
            local** (`E5`) : le catalogue affiché est alors le catalogue
            **local**, et non le dernier rendu en ligne.
          */}
          <ProductGrid
            items={showLocalCatalogUnavailable ? [] : items}
            highlighted={showLocalCatalogUnavailable ? null : highlighted}
            loading={
              isNavigating ||
              (!isOnline && !isLocal && !isLocalCatalogUnavailable)
            }
            emptyState={localCatalogEmptyState}
            onSelect={(product) => {
              handleSelect(product, "tile-click");
            }}
          />
        </CardContent>

        <CardFooter className="border-t border-border-subtle p-4 pt-0 sm:p-6 sm:pt-0">
          {/*
            La **pagination** reste **atteignable au pouce** sur un écran de
            360 px : les boutons réduisent leurs marges latérales et leur
            corps sous 640 px, sans jamais descendre sous la cible tactile
            de 48 px (`min-h-touch` / `min-w-touch` sont conservés par la
            primitive).

            ## Les libellés sont **longs** (« Page précédente »)

            Les trois éléments ne tiennent pas sur une ligne à 360 px : la
            ligne porte donc `flex-wrap` (elle **passe à la ligne** au lieu
            de déborder) et l'indicateur de page est repositionné **sous** les
            deux boutons grâce aux classes `order` — l'ordre de lecture
            **visuel** reste « précédent · suivant », et l'ordre du **dom**
            reste inchangé (`FCT-303`, `NFR-07`).
          */}
          <nav
            aria-label={t("pagination.pageInfo", { page, count: pageCount })}
            className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2"
          >
            <Button
              variant="outline"
              className="order-1 px-3 py-2 text-sm sm:px-6 sm:py-3 sm:text-base"
              disabled={page <= 1}
              onClick={() => {
                navigate({ ...state, page: page - 1 });
              }}
            >
              {t("pagination.previous")}
            </Button>

            <Button
              variant="outline"
              className="order-2 px-3 py-2 text-sm sm:order-3 sm:px-6 sm:py-3 sm:text-base"
              disabled={page >= pageCount}
              onClick={() => {
                navigate({ ...state, page: page + 1 });
              }}
            >
              {t("pagination.next")}
            </Button>

            {/*
              L'indicateur de page : il occupe **sa propre ligne** sur
              mobile (`w-full`) et revient **entre** les deux boutons à partir
              de 640 px (`sm:order-2`). Il peut réduire sa largeur
              (`min-w-0`) : aucun texte n'est jamais tronqué.
            */}
            <span className="order-3 w-full min-w-0 text-center type-body text-muted-foreground sm:order-2 sm:w-auto">
              {t("pagination.pageInfo", { page, count: pageCount })}
            </span>
          </nav>
        </CardFooter>
      </Card>
    </div>
  );
}
