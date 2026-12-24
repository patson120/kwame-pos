/**
 * Garde-fou d'**accessibilité tactile** — livrable CDC **6.5** (`NFR-07`,
 * `UI-07`).
 *
 * Le script échoue si l'accessibilité tactile **régresse**. Il ne relit pas un
 * rapport : il **rederive** les propriétés exigées par le CDC à partir du code
 * et de la feuille de style livrés.
 *
 * ## Ce que le script contrôle
 *
 * | # | Contrôle | Ce qui le fait échouer |
 * | :--- | :--- | :--- |
 * | 1 | **Primitives du design system** | une primitive interactive livrée ne garantit plus **48 px**, ou l'échelle typographique perd un rôle (`type-*`) |
 * | 2 | **Cibles tactiles livrées** | une cible interactive des écrans critiques ne garantit pas **48 px** en **hauteur comme en largeur**, ou une primitive voit sa garantie **réduite** par l'appelant |
 * | 3 | **Contrastes AA** | un couple texte/fond du design system descend sous **AA** (4,5:1) ou sous **3:1** (composants) — **20 paires par thème**, **40** mesures |
 * | 4 | **Structure « une main »** | la barre basse, le Bottom Sheet du panier, le clavier PIN ou la modale PIN Manager disparaissent |
 * | 5 | **Densité compacte** | une cible tactile est servie par une ligne de densité **compacte** (**36 px**), ou la densité confortable perd ses **48 px** |
 * | 6 | **Couverture par dépôt** | un fichier interactif d'un dépôt couvert n'est **pas** relevé écran par écran (sa mesure serait invisible dans la sortie) |
 * | 7 | **Focus visible global** | la règle `:focus-visible` est absente, ou déclarée **dans une couche** (un `outline-none` d'appelant pourrait alors l'annuler) |
 * | 8 | **Modale de ligne** (`P12.2`) | la modale de ligne n'est pas **relevée par écran**, une de ses **12** cibles disparaît, n'est pas **mesurée**, n'est pas **conforme**, porte une **cible nue** ou annule le **focus**, ou perd un **raccourci clavier** |
 *
 * ## Méthode — la mesure est **statique et reproductible**
 *
 * - les **cibles tactiles** sont extraites du JSX livré (balises interactives
 *   et primitives du design system) ;
 * - la taille garantie est **calculée** à partir de l'échelle Tailwind
 *   déclarée : `touch` = **3rem = 48 px**, `n` = `n × 4 px`,
 *   `[Nrem]` = `N × 16 px`, `[Npx]` = `N px` ;
 * - une primitive (`Button`, `Input`, `SelectTrigger`, `SelectItem`) apporte
 *   une garantie de **48 px** ; l'appelant peut la **réduire** en passant
 *   `min-h-…` / `min-w-…` : le contrôle le détecte ;
 * - les **contrastes** sont calculés par la formule WCAG 2.1 (luminance
 *   relative) sur les jetons réellement servis par
 *   `src/app/globals.css`, dans les **deux** thèmes (clair et OLED) ;
 * - la **hauteur de ligne** est résolue depuis les **rôles typographiques**
 *   (`type-body` → `--leading-body`), les **tailles arbitraires**
 *   (`text-[15px]`) et l'échelle Tailwind par défaut — un champ multi-lignes
 *   (`rows`) dont la hauteur est inconnue est une **anomalie** ;
 * - la **densité** est lue dans la feuille de style : la hauteur de ligne
 *   compacte (36 px) ne peut pas servir une cible tactile.
 *
 * ## Extensions de `P10.4` — ce qu'elles **ajoutent**
 *
 * | Extension | Avant | Après |
 * | :--- | :--- | :--- |
 * | Contrastes mesurés | **11** paires × 2 thèmes = **22** | **18** paires × 2 thèmes = **36** |
 * | Hauteur de ligne | **5** classes (`text-xs`…`text-xl`) | **6** rôles `type-*` + **tailles arbitraires** `text-[Npx]` + **interligne explicite** `leading-*` |
 * | Densité compacte | **non mesurée** | **contrôle dédié** (36 px ≠ cible tactile) |
 *
 * Aucune de ces extensions **relâche** un contrôle : les **11** paires
 * historiques sont **conservées à l'identique** (mêmes jetons, mêmes
 * seuils), les **5** classes de taille historiques sont **conservées**
 * (l'interligne de `text-xl` est **corrigé** de **32 px** à **28 px**, la
 * valeur réelle de Tailwind — un **durcissement**, jamais un relâchement),
 * et le contrôle de densité **s'ajoute** aux contrôles existants.
 *
 * ## Extension du **2026-12-21** — la correction des deux paires de contraste
 *
 * L'architecte a corrigé **deux** couples précédemment sous le seuil :
 *
 * | Couple | Avant | Après | Seuil |
 * | :--- | ---: | ---: | ---: |
 * | `destructive-text` / `destructive-subtle` (thème clair) | **5,04:1** | **5,04:1** | 4,5 |
 * | `destructive-text` / `destructive-subtle` (thème OLED) | **3,49:1** | **5,69:1** | 4,5 |
 * | `border` / `surface-2` (thème clair) | **3,28:1** | **3,28:1** | 3,0 |
 * | `border` / `surface-2` (thème OLED) | **2,62:1** | **3,23:1** | 3,0 |
 *
 * Le garde-fou **mesure** désormais ces couples — il ne les suppose pas
 * conformes : chaque valeur affichée est **recalculée** à partir des jetons
 * **réellement servis** par `src/app/globals.css`. Le **delta** (avant /
 * après) est **rapporté** dans la sortie : la référence « avant » est
 * **informatrice**, elle n'est **jamais** opposée — seul le ratio **mesuré**
 * l'est.
 *
 * | Contrôle | Avant | Après |
 * | :--- | :--- | :--- |
 * | Contrastes mesurés | **18** paires × 2 thèmes = **36** | **20** paires × 2 thèmes = **40** |
 * | Paires **ajoutées** | — | **2** par thème (`destructive-text`/`destructive-subtle` · `border`/`surface-2`) |
 *
 * Le couple `border` / `surface-2` en OLED était **volontairement absent**
 * de la liste OLED : il était mesuré **2,62:1**, sous le seuil **3:1**, et
 * l'ajouter rendait le garde-fou **rouge** sur un jeton **inchangé** du Mode
 * ENEO. Le jeton `--border` OLED ayant été **corrigé** (`240 5% 42%` →
 * `240 5% 48%`), le couple est désormais **mesuré** comme les autres.
 *
 * ## Extension du **2026-12-21** (phase 11 — `P11.4`) — la **couverture**
 *
 * L'audit `docs/PARITE_HORS_LIGNE.md` § 8 n° 13 relevait **7** cibles de la
 * couche hors-ligne **non mesurées** : `src/components/offline/**` n'était
 * pas dans le périmètre du garde-fou. La couche hors-ligne est le **chemin
 * de vente hors-ligne** (`FCT-902`) : elle entre donc dans le périmètre.
 *
 * | Extension | Avant | Après |
 * | :--- | :--- | :--- |
 * | Répertoires couverts | **5** | **6** (`src/components/offline`) |
 * | Cibles relevées | **282** | **292** (**+10** hors-ligne) |
 * | Cibles conformes | **278** | **288** (**+10**) |
 * | Couverture par dépôt | **non mesurée** | **contrôlée** — chaque fichier interactif doit être **relevé par écran** |
 * | Focus visible global | **non contrôlé** | **contrôlé** — la règle `:focus-visible` doit être **hors couche** (donc prioritaire sur tout utilitaire `outline-none`) |
 *
 * Le **delta** est **rapporté** dans la sortie (couverture avant / après) :
 * la référence « avant » est **informatrice**, elle n'est **jamais**
 * opposée — seul le **relevé courant** l'est. Aucune extension ne
 * **relâche** un contrôle : les seuils (48 px, AA) sont **inchangés**, et
 * deux contrôles **s'ajoutent**.
 *
 * ## Extension du **2026-12-22** (phase 12 — `P12.2`) — la **modale de ligne**
 *
 * La modale de ligne du panier (`src/components/pos/cart-line-popover.tsx` —
 * `FCT-305`, `RG-014`, `RG-009`, `AD-06`) est **rendue dans un portail**
 * (`document.body`) : elle est **hors du gabarit** de l'écran, mais son
 * fichier reste dans le périmètre `src/components/pos`. Ses **12** cibles
 * (9 `Button` · 2 `Input` · 1 `textarea`) étaient **mesurées** dans le
 * total global, mais **absentes du relevé par écran** : elles étaient
 * donc **invisibles** dans la sortie — c'est-à-dire **non contrôlées**
 * au sens du contrôle de couverture.
 *
 * | Extension | Avant | Après |
 * | :--- | :--- | :--- |
 * | Relevé par écran | modale **absente** | **1** ligne dédiée (**12** cibles) |
 * | Contrôle dédié à la modale | **aucun** | **1** contrôle (**8** points) |
 * | Contrastes mesurés | **20** paires × 2 thèmes = **40** | **24** paires × 2 thèmes = **48** |
 *
 * Les **4** paires ajoutées par thème sont les **surfaces réelles** de la
 * modale : le panneau (`surface-raised`), les aides (`muted-foreground`),
 * les refus de saisie (`destructive-text`) et le bandeau de dérogation
 * (`warning-subtle`). Elles sont **mesurées**, jamais supposées.
 *
 * Le contrôle dédié est **strict** : les **12** cibles doivent être
 * **mesurées** (aucune **exemptée**), **conformes**, et le fichier ne peut
 * contenir **ni cible nue** (`<button>`, `<input>`…) **ni annulation du
 * focus** (`outline-none`) ; le clavier (`+` / `−`, `Entrée`, `Échap`) et
 * l'annonce du dialogue (`role="dialog"`, `aria-modal="true"`,
 * `aria-labelledby`) sont vérifiés **sur le code livré**.
 *
 * Depuis `P12.4`, l'**attribut** `aria-modal` est exigé dans la **balise**
 * du dialogue — et non dans le fichier entier : le composant **mentionne**
 * `aria-modal="false"` dans son commentaire de documentation, et une
 * recherche de chaîne dans le fichier satisfait cette mention (faux vert
 * constaté et corrigé).
 *
 * Aucune extension ne **relâche** un contrôle : les seuils (48 px, AA)
 * restent identiques, les **20** paires historiques sont **conservées à
 * l'identique**, et **deux** contrôles **s'ajoutent** (relevé par écran de
 * la modale · contrôle dédié à la modale).
 *
 * ## Ce que le script exige — la **largeur** est **bloquante**
 *
 * La largeur d'une cible tactile est une exigence **bloquante**, au même
 * titre que sa hauteur (`NFR-07` : une cible utilisable « à une main » se
 * rate aussi bien en largeur qu'en hauteur). Une cible dont la largeur n'est
 * **pas** garantie est donc une **anomalie** — le script sort en **1** :
 *
 * - **absence** — ni `min-w-…` ≥ 48 px, ni `w-…` ≥ 48 px, ni largeur fluide,
 *   ni garantie héritée d'une primitive ;
 * - **annulation** — l'appelant porte `min-w-0` (ou `min-w-px`) : il
 *   **supprime** la garantie de largeur de la primitive.
 *
 * Seule **exception** : un élément **à l'intérieur** d'une primitive du
 * design system, qui garantit **les deux** dimensions, est compté conforme.
 *
 * ## Sortie
 *
 * Un résumé chiffré est imprimé. Le code de sortie vaut **0** si les huit
 * contrôles passent, **1** sinon (la liste des anomalies est alors imprimée).
 *
 * @example
 * npm run quality:a11y
 */

import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "..");

/** Feuille de style du design system. */
const GLOBAL_STYLES = resolve(ROOT, "src/app/globals.css");

/** Configuration Tailwind du design system (échelle tactile). */
const TAILWIND_CONFIG = resolve(ROOT, "tailwind.config.ts");

/** Échelle tactile déclarée par le design system (3rem). */
const TOUCH_SCALE_PX = 48;

/** Ratio minimal exigé pour un texte (WCAG 2.1 — AA). */
const AA_TEXT_RATIO = 4.5;

/** Ratio minimal exigé pour un composant graphique (WCAG 2.1 — 1.4.11). */
const AA_COMPONENT_RATIO = 3;

/**
 * Répertoires dont les composants sont des **écrans critiques**.
 *
 * `src/components/offline` est entré dans le périmètre le **21/12/2026**
 * (phase 11 — `P11.4`) : la couche hors-ligne est le **chemin de vente**
 * hors-ligne (`FCT-902`), et ses **7** cibles n'étaient **pas** mesurées
 * (audit `docs/PARITE_HORS_LIGNE.md` § 8 n° 13). Le périmètre est donc
 * **étendu**, jamais **relâché** : les seuils restent identiques.
 *
 * `src/components/admin` est entré dans le périmètre le **24/12/2026**
 * (phase 13 — `P13.3`) : l'écran `/admin/registers` (console des caisses)
 * était livré, mais ses cibles n'étaient **pas** mesurées — le garde-fou
 * passait **au vert sans voir** le nouvel écran. Le périmètre est donc
 * **étendu**, jamais **relâché** : les seuils (**48 px**, contrastes **AA**)
 * sont **inchangés**.
 */
const CRITICAL_DIRECTORIES = [
  "src/components/pos",
  "src/components/inventory",
  "src/components/customers",
  "src/components/shell",
  "src/components/ui",
  "src/components/offline",
  "src/components/admin",
];

/**
 * Écrans **critiques du geste de vente** et composants associés.
 *
 * La liste est **explicite** : elle borne le périmètre du garde-fou et
 * restitue, à chaque exécution, le nombre de cibles relevées par écran.
 */
const CRITICAL_SCREENS: readonly (readonly [string, string])[] = [
  ["src/components/pos/pos-terminal.tsx", "/pos — terminal (recherche, scan)"],
  ["src/components/pos/product-tile.tsx", "/pos — vignette produit"],
  ["src/components/pos/category-filter.tsx", "/pos — filtre catégorie"],
  ["src/components/pos/cart-panel.tsx", "panier — panneau (bureau)"],
  ["src/components/pos/cart-bottom-sheet.tsx", "panier — Bottom Sheet (mobile)"],
  ["src/components/pos/cart-line-item.tsx", "panier — ligne de panier"],
  ["src/components/pos/cart-line-popover.tsx", "panier — modale de ligne (qté · remise · note)"],
  ["src/components/pos/ticket-actions-bar.tsx", "/pos — barre d'actions ticket"],
  ["src/components/pos/payment-modal.tsx", "/pos — modale d'encaissement"],
  ["src/components/pos/pin-manager-dialog.tsx", "/pos — modale PIN Manager"],
  ["src/components/pos/refund-manager.tsx", "/pos/refunds — remboursement"],
  ["src/components/pos/shift-opening-form.tsx", "/pos/shift — ouverture de caisse"],
  ["src/components/pos/cash-movement-panel.tsx", "/pos/shift — Pay-In / Pay-Out"],
  ["src/components/pos/blind-close-form.tsx", "/pos/shift — clôture à l'aveugle"],
  ["src/components/inventory/inventory-manager.tsx", "/inventory — catalogue"],
  ["src/components/inventory/product-card.tsx", "/inventory — fiche produit"],
  ["src/components/inventory/stocktake-panel.tsx", "/inventory — inventaire physique"],
  ["src/components/inventory/loss-panel.tsx", "/inventory — sortie par perte"],
  ["src/components/inventory/batch-receipt-panel.tsx", "/inventory — réception de lot"],
  ["src/components/inventory/pack-breakdown-panel.tsx", "/inventory — décomposition de carton"],
  ["src/components/customers/customers-manager.tsx", "/customers — carnet clients"],
  ["src/components/customers/customer-debts-panel.tsx", "/debts — dettes clients"],
  ["src/components/shell/bottom-nav.tsx", "barre basse (tous écrans)"],
  ["src/components/shell/sidebar-nav.tsx", "barre latérale (bureau)"],
  ["src/components/offline/offline-sale-overlay.tsx", "/pos — overlay de vente hors-ligne"],
  ["src/components/offline/offline-sync-overlay.tsx", "/pos — overlay de synchronisation"],
  ["src/components/offline/offline-sync-history.tsx", "/pos — historique local des refus"],
  ["src/components/offline/offline-screen-state.tsx", "écrans de gestion — état hors-ligne"],
  ["src/components/offline/eneo-mode-toggle.tsx", "en-tête — bascule ENEO Outage"],
  ["src/components/offline/network-indicator.tsx", "en-tête — indicateur réseau"],
  ["src/components/offline/offline-network-banner.tsx", "/pos — bandeau réseau"],
  ["src/components/admin/register-admin.tsx", "/admin/registers — console des caisses"],
  ["src/components/admin/roles/role-matrix.tsx", "/admin/roles — matrice des permissions"],
  ["src/components/admin/users/users-manager.tsx", "/admin/users — comptes"],
  ["src/components/admin/users/user-form-dialog.tsx", "/admin/users — formulaire de compte"],
  ["src/components/admin/users/deactivate-dialog.tsx", "/admin/users — désactivation d'un compte"],
  ["src/components/admin/users/password-reset-dialog.tsx", "/admin/users — mot de passe"],
  ["src/components/admin/users/pin-reset-dialog.tsx", "/admin/users — code PIN"],
];

/**
 * Dépôts dont la **couverture** du garde-fou est **contrôlée** et **rapportée**.
 *
 * Un dépôt n'entre dans le périmètre que si **chaque** de ses fichiers
 * interactifs est **relevé par écran** (`CRITICAL_SCREENS`) : la mesure est
 * alors visible dans la sortie, écran par écran, et non noyée dans un total.
 *
 * Le dépôt `src/components/offline` est entré le **21/12/2026** (`P11.4`) :
 * l'audit `docs/PARITE_HORS_LIGNE.md` § 8 n° 13 relevait **7** cibles
 * **non mesurées** — la couche hors-ligne est le **chemin de vente**
 * hors-ligne, elle ne peut pas rester hors du garde-fou.
 *
 * Le dépôt `src/components/admin` est entré le **24/12/2026** (`P13.3`) :
 * l'écran `/admin/registers` est livré, et ses cibles étaient **mesurées
 * mais invisibles** — c'est le faux vert que le contrôle de couverture
 * élimine (mutation `M-A11Y-21`, `docs/ACCESSIBILITE.md` § 7.8).
 */
const COVERAGE_DEPOSITS: readonly (readonly [string, string])[] = [
  ["src/components/offline", "couche hors-ligne (chemin de vente hors-ligne)"],
  ["src/components/admin", "console d'administration des caisses"],
];

/**
 * Fichier de la **modale de ligne** du panier — `FCT-305`, `RG-014`,
 * `RG-009`, `AD-06`.
 *
 * La modale est **rendue dans un portail** (`document.body`) : elle est
 * hors du gabarit de l'écran, mais son fichier reste dans le périmètre
 * du garde-fou (`src/components/pos`).
 */
const LINE_MODAL_FILE = "src/components/pos/cart-line-popover.tsx";

/**
 * Nombre **minimal** de cibles tactiles attendues dans la modale de ligne.
 *
 * Le seuil est un **plancher** : il empêche une cible de **disparaître**
 * du relevé (une suppression Passerait inaperçue si le seuil était
 * pris à l'identique). La valeur relevée est **rapportée** dans la sortie.
 */
const LINE_MODAL_MIN_TARGETS = 12;

/**
 * Composition **minimale** attendue de la modale de ligne.
 *
 * `Button` (fermer · `−` · `+` · prix de détail · `%` · FCFA · −5 % ·
 * −10 % · appliquer) · `Input` (quantité · remise) · `textarea` (note).
 */
const LINE_MODAL_MIN_COMPOSITION: readonly (readonly [string, number])[] = [
  ["Button", 9],
  ["Input", 2],
  ["textarea", 1],
];

/**
 * Affirmations **exigées** par la modale de ligne — clavier et annonce.
 *
 * La modale est le geste le plus fréquent après le scan : elle doit
 * rester **utilisable au clavier** (`NFR-07`) et **annoncée** aux lecteurs
 * d'écran.
 */
const LINE_MODAL_REQUIRED_MARKERS: readonly (readonly [string, string])[] = [
  ["role=\"dialog\"", "rôle de dialogue"],
  ["aria-modal=\"true\"", "dialogue modal"],
  ["aria-labelledby={titleId}", "annonce par le nom du produit"],
  ["aria-keyshortcuts=\"+\"", "raccourci clavier « + »"],
  ["aria-keyshortcuts=\"-\"", "raccourci clavier « − »"],
  ["event.key === \"+\"", "traitement clavier de « + »"],
  ["event.key === \"-\"", "traitement clavier de « − »"],
  ["event.key === \"Enter\"", "validation par « Entrée »"],
  ["event.key === \"Escape\"", "fermeture par « Échap »"],
  ["aria-describedby", "annonce des aides et des erreurs"],
  ["role=\"alert\"", "annonce des refus"],
];

/**
 * Attributs **réels** exigés par la **balise** du dialogue de la modale.
 *
 * ## Pourquoi une **balise**, et non le **fichier**
 *
 * Le composant livré **mentionne** `role="dialog"` et `aria-modal="true"`
 * dans son **commentaire de documentation** : une simple recherche de
 * chaîne dans le fichier entier satisfied donc ces mentions — le garde-fou
 * serait **faux vert** (constat `P12.4`).
 *
 * Le contrôle exige donc l'**attribut porté par la balise qui declare le
 * rôle de dialogue** : la balise est extraite du **code livré**, et c'est
 * elle — et non le fichier — qui est vérifiée.
 */
const LINE_MODAL_DIALOG_ATTRIBUTES: readonly (readonly [string, string])[] = [
  ['role="dialog"', "rôle de dialogue"],
  ['aria-modal="true"', "dialogue modal"],
  ["aria-labelledby={titleId}", "annonce par le nom du produit"],
  ["tabIndex={-1}", "boîte atteignable au clavier"],
  ["pointer-events-auto", "boîte atteignable au pointeur"],
];

/**
 * Relevé **de référence** — état du garde-fou **avant** l'extension de
 * la phase 11 (`P11.4`).
 *
 * Ces deux valeurs sont **informatrices** : elles servent à **rapporter**
 * le **delta** (avant / après) dans la sortie. Elles ne sont **jamais**
 * opposées : seul le **relevé courant** est opposable.
 */
const BASELINE_TARGET_COUNT = 282;
const BASELINE_COMPLIANT_COUNT = 278;


/** Balises JSX interactives (HTML). */
const INTERACTIVE_TAGS = new Set([
  "button",
  "a",
  "input",
  "select",
  "textarea",
]);

/**
 * Primitives du design system dont la taille de cible est **garantie** par
 * construction : le composant impose la classe, l'appelant peut seulement la
 * **réduire** (et le contrôle le voit).
 */
const GUARANTEED_PRIMITIVES = new Set([
  "Button",
  "Input",
  "SelectTrigger",
  "SelectItem",
]);

/**
 * Répertoires dont la **densité** est contrôlée.
 *
 * Le contrôle de densité compacte est **plus large** que le relevé des
 * cibles tactiles : il s'applique à **tous** les composants livrés, car une
 * région compacte mal placée sert une cible tactile sous 48 px quelle que
 * soit sa famille d'écran.
 */
const DENSITY_DIRECTORIES = ["src/components"];

/**
 * Rôles typographiques du design system (`CDC v2.32` § 4.3, n° 4).
 *
 * Les six rôles sont déclarés dans `src/app/globals.css` (`.type-display` …
 * `.type-caption`) ; leurs jetons `--text-<rôle>` / `--leading-<rôle>` portent
 * la taille et l'interligne. Le garde-fou les **rederive** de la feuille de
 * style livrée : il ne les suppose pas.
 */
const TYPE_ROLES = [
  "display",
  "title",
  "heading",
  "body",
  "label",
  "caption",
] as const;

/**
 * Interlignes **Tailwind par défaut** (Tailwind v3), en pixels.
 *
 * La table est reprise de l'échelle `fontSize` livrée par Tailwind : `text-xl`
 * vaut **28 px** (et non 32 px) — la valeur exacte est vérifiée par le
 * contrôle de résolution de hauteur.
 */
const TAILWIND_LINE_HEIGHTS: readonly (readonly [string, number])[] = [
  ["text-xs", 16],
  ["text-sm", 20],
  ["text-base", 24],
  ["text-lg", 28],
  ["text-xl", 28],
  ["text-2xl", 32],
  ["text-3xl", 36],
  ["text-4xl", 40],
];

/**
 * Échelle typographique du design system, derivée de la feuille de style.
 */
interface TypeScale {
  /** Interligne d'un rôle (`type-body` → 22 px). */
  readonly roleLeading: ReadonlyMap<string, number>;
  /** Interligne déduit d'une taille en pixels (`15 px` → 22 px). */
  readonly sizeLeading: ReadonlyMap<number, number>;
}

/** Erreur de contrôle. */
interface Failure {
  /** Nature de l'échec. */
  readonly kind: string;
  /** Détail lisible. */
  readonly detail: string;
  /** Fichier du code livré concerné, lorsque l'anomalie y est localisée. */
  readonly file?: string;
  /** Numéro de ligne concerné, lorsque l'anomalie y est localisée. */
  readonly line?: number;
}

/** Cible interactive relevée dans le JSX livré. */
interface TouchTarget {
  /** Fichier de l'écran. */
  readonly file: string;
  /** Numéro de ligne de l'élément. */
  readonly line: number;
  /** Balise de l'élément. */
  readonly tag: string;
  /** Classes CSS portées par l'élément. */
  readonly classes: readonly string[];
  /** Hauteur **explicite** demandée par l'appelant (`min-h-*`), en pixels. */
  readonly explicitMinHeightPx: number | null;
  /** Largeur **explicite** demandée par l'appelant (`min-w-*`), en pixels. */
  readonly explicitMinWidthPx: number | null;
  /** Hauteur demandée par l'élément lui-même (`h-*`), en pixels. */
  readonly ownHeightPx: number | null;
  /** Largeur demandée par l'élément lui-même (`w-*`), en pixels. */
  readonly ownWidthPx: number | null;
  /** `true` si la largeur est fluide (conteneur ≥ 48 px). */
  readonly fluidWidth: boolean;
  /** `true` si l'appelant a **annulé** la garantie de largeur. */
  readonly unconstrainedWidth: boolean;
  /** `true` si l'élément n'est pas une cible (masqué, champ caché). */
  readonly notATarget: boolean;
  /** `true` si l'élément est une case à cocher (cible = le `<label>`). */
  readonly isCheckbox: boolean;
  /** `true` si la classe est fournie par une variable (taille non statique). */
  readonly dynamicClass: boolean;
  /** `true` si l'élément est imbriqué dans une primitive du design system. */
  readonly insidePrimitive: boolean;
  /** Hauteur de ligne du texte, en pixels (`null` si inconnue). */
  readonly lineHeightPx: number | null;
  /** Padding vertical total, en pixels. */
  readonly verticalPaddingPx: number | null;
  /** Nombre de lignes du champ multi-lignes. */
  readonly rows: number | null;
  /** `true` si l'élément est dans une région `data-density="compact"`. */
  readonly insideCompactDensity: boolean;
  /** `true` si l'élément prend sa hauteur dans la hauteur de ligne (densité). */
  readonly heightFromRow: boolean;
  /** `true` si la hauteur de ligne a été résolue (rôle, taille arbitraire ou échelle). */
  readonly lineHeightResolved: boolean;
}

/**
 * Échelle tactile **déclarée** par la configuration Tailwind, en pixels.
 *
 * La valeur est lue dans `tailwind.config.ts` : le garde-fou mesure donc
 * l'échelle **réellement livrée**, et non une valeur supposée.
 */
let touchScalePx = TOUCH_SCALE_PX;

/**
 * Neutralise le contenu des littéraux et des commentaires, **sans modifier la
 * longueur** du texte.
 *
 * @param code Contenu d'origine.
 * @returns Contenu masqué.
 */
function maskLiterals(code: string): string {
  const output = code.split("");
  const length = code.length;
  let index = 0;

  while (index < length) {
    const character = code[index];

    if (character === "/" && code[index + 1] === "/") {
      let cursor = index;

      while (cursor < length && code[cursor] !== "\n") {
        output[cursor] = " ";
        cursor += 1;
      }

      index = cursor;
      continue;
    }

    if (character === "/" && code[index + 1] === "*") {
      let cursor = index + 2;

      while (
        cursor < length &&
        !(code[cursor] === "*" && code[cursor + 1] === "/")
      ) {
        if (code[cursor] !== "\n") {
          output[cursor] = " ";
        }

        cursor += 1;
      }

      index = cursor + 2;
      continue;
    }

    if (character === '"' || character === "'" || character === "`") {
      const quote = character;
      let cursor = index + 1;

      while (cursor < length) {
        if (code[cursor] === "\\") {
          output[cursor] = " ";
          output[cursor + 1] = " ";
          cursor += 2;
          continue;
        }

        if (code[cursor] === quote) {
          break;
        }

        if (code[cursor] !== "\n") {
          output[cursor] = " ";
        }

        cursor += 1;
      }

      index = cursor + 1;
      continue;
    }

    index += 1;
  }

  return output.join("");
}

/**
 * Convertit un jeton de dimensionnement Tailwind en pixels.
 *
 * @param token Jeton relevé dans une classe CSS.
 * @returns La taille en pixels, `null` si le jeton n'est pas dimensionnel.
 */
function sizeTokenToPx(token: string): number | null {
  if (token === "touch") {
    return touchScalePx;
  }

  if (/^\d+$/.test(token)) {
    return Number(token) * 4;
  }

  const rem = /^\[(\d+(?:\.\d+)?)rem\]$/.exec(token);

  if (rem !== null) {
    return Number(rem[1]) * 16;
  }

  const pixels = /^\[(\d+(?:\.\d+)?)px\]$/.exec(token);

  if (pixels !== null) {
    return Number(pixels[1]);
  }

  return null;
}

/**
 * Rend la hauteur de ligne associée aux classes d'un élément.
 *
 * ## Les quatre sources, dans l'ordre de préséance
 *
 * 1. l'**interligne explicite** (`leading-6`, `leading-[22px]`) ;
 * 2. la **taille arbitraire** (`text-[15px]`) ;
 * 3. l'**échelle Tailwind** (`text-xs` … `text-4xl`) ;
 * 4. le **rôle typographique** du design system (`type-body`).
 *
 * L'utilitaire Tailwind l'emporte sur le rôle : les classes `type-*` sont
 * déclarées dans la **couche `components`**, donc un utilitaire de taille
 * passé par l'appelant les remplace (`docs/DESIGN_AUDIT.md` § 6.6).
 *
 * @param classes Classes de l'élément.
 * @param scale Échelle typographique du design system.
 * @returns Hauteur de ligne en pixels, `null` si inconnue.
 */
function lineHeightFromClasses(
  classes: readonly string[],
  scale: TypeScale,
): number | null {
  for (const className of classes) {
    const explicit = /^leading-(.+)$/.exec(className);

    if (explicit === null) {
      continue;
    }

    const pixels = sizeTokenToPx(explicit[1] ?? "");

    if (pixels !== null) {
      return pixels;
    }
  }

  for (const className of classes) {
    const arbitrary = /^text-\[(\d+(?:\.\d+)?)px\]$/.exec(className);

    if (arbitrary === null) {
      continue;
    }

    const leading = scale.sizeLeading.get(Number(arbitrary[1]));

    if (leading !== undefined) {
      return leading;
    }
  }

  for (const [className, height] of TAILWIND_LINE_HEIGHTS) {
    if (classes.includes(className)) {
      return height;
    }
  }

  for (const role of TYPE_ROLES) {
    if (classes.includes(`type-${role}`)) {
      const leading = scale.roleLeading.get(role);

      if (leading !== undefined) {
        return leading;
      }
    }
  }

  return null;
}

/**
 * Lit la hauteur de ligne d'un mode de densité dans la feuille de style.
 *
 * @param css Contenu de `src/app/globals.css`.
 * @param mode Mode de densité (`comfortable` ou `compact`).
 * @returns Hauteur en pixels, `null` si le mode n'est pas déclaré.
 */
function readRowHeight(css: string, mode: string): number | null {
  const selector = `[data-density="${mode}"]`;
  const start = css.indexOf(`${selector} {`);

  if (start < 0) {
    return null;
  }

  const end = css.indexOf("}", start);
  const block = css.slice(start, end);
  const value = /--row-height\s*:\s*([^;]+);/.exec(block)?.[1]?.trim();

  if (value === undefined) {
    return null;
  }

  const rem = /^(\d+(?:\.\d+)?)rem$/.exec(value)?.[1];

  if (rem !== undefined) {
    return Number(rem) * 16;
  }

  const pixels = /^(\d+(?:\.\d+)?)px$/.exec(value)?.[1];

  return pixels === undefined ? null : Number(pixels);
}

/**
 * Derive l'échelle typographique du design system de la feuille de style.
 *
 * @param css Contenu de `src/app/globals.css`.
 * @returns Interlignes par rôle et par taille.
 */
function readTypeScale(css: string): TypeScale {
  const roleLeading = new Map<string, number>();
  const sizeLeading = new Map<number, number>();
  const tokens = readThemeTokens(css, ":root");

  for (const role of TYPE_ROLES) {
    const size = tokens.get(`text-${role}`);
    const leading = tokens.get(`leading-${role}`);

    if (size === undefined || leading === undefined) {
      continue;
    }

    const sizePx = /^(\d+(?:\.\d+)?)px$/.exec(size)?.[1];
    const leadingPx = /^(\d+(?:\.\d+)?)px$/.exec(leading)?.[1];

    if (sizePx === undefined || leadingPx === undefined) {
      continue;
    }

    roleLeading.set(role, Number(leadingPx));
    sizeLeading.set(Number(sizePx), Number(leadingPx));
  }

  return { roleLeading, sizeLeading };
}

/**
 * Rend le padding vertical total d'une cible, en pixels.
 *
 * @param classes Classes de l'élément.
 * @returns Padding vertical total, `null` si aucune classe de padding.
 */
function verticalPaddingFromClasses(
  classes: readonly string[],
): number | null {
  let padding = 0;
  let found = false;

  for (const className of classes) {
    const match = /^py-(\d+)$/.exec(className);

    if (match !== null) {
      padding += Number(match[1]) * 4;
      found = true;
    }
  }

  return found ? padding : null;
}

/**
 * Trouve la fin de la balise ouvrante d'un élément JSX.
 *
 * @param masked Code masqué.
 * @param start Position du `<`.
 * @returns Position du `>` de fin, `-1` si introuvable.
 */
function findTagEnd(masked: string, start: number): number {
  let index = start;
  let braceDepth = 0;

  while (index < masked.length) {
    const character = masked[index];

    if (character === "{") {
      braceDepth += 1;
    } else if (character === "}") {
      braceDepth -= 1;
    } else if (character === ">" && braceDepth === 0) {
      return index;
    }

    index += 1;
  }

  return -1;
}

/**
 * Extrait la **balise ouvrante réelle** du dialogue de la modale de ligne.
 *
 * ## Pourquoi une **balise**, et non le **fichier**
 *
 * Le composant livré **mentionne** `role="dialog"` et `aria-modal="true"`
 * dans son **commentaire de documentation** : une simple recherche de
 * chaîne dans le fichier entier satisfied ces mentions — le garde-fou
 * serait **faux vert** (constat `P12.4`).
 *
 * La balise est donc localisée dans le code **masqué** — commentaires et
 * littéraux y sont neutralisés — puis **relue dans le code d'origine** :
 * c'est l'**attribut réel** qui est vérifié, pas une mention.
 *
 * @param source Code source du composant livré.
 * @returns La balise ouvrante du dialogue, ou `null` si elle est absente.
 */
function extractDialogTag(source: string): string | null {
  const masked = maskLiterals(source);
  const anchor = masked.indexOf("data-cart-line-popover");

  if (anchor === -1) {
    return null;
  }

  const start = masked.lastIndexOf("<", anchor);

  if (start === -1) {
    return null;
  }

  const end = findTagEnd(masked, start);

  if (end === -1) {
    return null;
  }

  return source.slice(start, end + 1);
}

/**
 * Extrait les chaînes de classe portées par une balise ouvrante.
 *
 * @param code Contenu d'origine.
 * @param masked Code masqué.
 * @param start Position du `<`.
 * @param end Position du `>` de fin.
 * @returns Classes CSS et caractère « dynamique » de l'élément.
 */
function extractClasses(
  code: string,
  masked: string,
  start: number,
  end: number,
): { readonly classes: string[]; readonly dynamic: boolean } {
  const attributes = code.slice(start, end);
  const classes: string[] = [];

  const literal = /className\s*=\s*"([^"]*)"/.exec(attributes);

  if (literal !== null) {
    classes.push(...(literal[1] ?? "").split(/\s+/));
  }

  const expression = /className\s*=\s*\{/.exec(masked.slice(start, end + 1));

  if (expression !== null) {
    const opening =
      start + expression.index + expression[0].length - 1;
    let depth = 0;
    let cursor = opening;

    while (cursor < end) {
      const character = masked[cursor] ?? "";

      if (character === "{") {
        depth += 1;
      } else if (character === "}") {
        depth -= 1;

        if (depth === 0) {
          break;
        }
      }

      cursor += 1;
    }

    const expressionText = code.slice(opening + 1, cursor);
    const literals = [...expressionText.matchAll(/"([^"]*)"/g)];

    for (const literalMatch of literals) {
      classes.push(...(literalMatch[1] ?? "").split(/\s+/));
    }

    /*
     * Une expression de classe **sans aucune chaîne** (un simple identifiant,
     * `className={classes}`) porte une taille qui n'est **pas** statique : la
     * cible est alors laissée au contrôle des primitives.
     */
    if (literals.length === 0) {
      return { classes: [], dynamic: true };
    }
  }

  return {
    classes: classes
      .map((className) => className.trim())
      .filter((className) => className !== ""),
    dynamic: false,
  };
}

/**
 * Relève les dimensions demandées par un élément.
 *
 * @param classes Classes de l'élément.
 * @returns Dimensions demandées.
 */
function measureRequestedSizes(classes: readonly string[]): {
  readonly explicitMinHeightPx: number | null;
  readonly explicitMinWidthPx: number | null;
  readonly ownHeightPx: number | null;
  readonly ownWidthPx: number | null;
  readonly fluidWidth: boolean;
  readonly unconstrainedWidth: boolean;
} {
  let explicitMinHeightPx: number | null = null;
  let explicitMinWidthPx: number | null = null;
  let ownHeightPx: number | null = null;
  let ownWidthPx: number | null = null;
  let fluidWidth = false;
  let unconstrainedWidth = false;

  for (const className of classes) {
    const minHeight = /^min-h-(.+)$/.exec(className);
    const minWidth = /^min-w-(.+)$/.exec(className);
    const height = /^h-(.+)$/.exec(className);
    const width = /^w-(.+)$/.exec(className);

    if (minHeight !== null) {
      const pixels = sizeTokenToPx(minHeight[1] ?? "");

      if (pixels !== null) {
        explicitMinHeightPx = pixels;
      }

      continue;
    }

    if (minWidth !== null) {
      const token = minWidth[1] ?? "";

      /*
       * `min-w-0` **annule** la garantie de largeur de la primitive : la cible
       * n'est alors plus contrainte (largeur portée par la grille ou le
       * contenu). Ce n'est pas une largeur de 0 px : c'est une largeur **non
       * garantie**, qui est donc comptée comme réserve, pas comme anomalie.
       */
      if (token === "0" || token === "px") {
        unconstrainedWidth = true;
        continue;
      }

      const pixels = sizeTokenToPx(token);

      if (pixels !== null) {
        explicitMinWidthPx = pixels;
      }

      continue;
    }

    if (height !== null) {
      const token = height[1] ?? "";

      if (token !== "full" && token !== "screen" && !token.startsWith("calc(")) {
        const pixels = sizeTokenToPx(token);

        if (pixels !== null) {
          ownHeightPx = pixels;
        }
      }

      continue;
    }

    if (width !== null) {
      const token = width[1] ?? "";

      if (
        token === "full" ||
        token === "screen" ||
        token === "auto" ||
        token === "min" ||
        token === "max" ||
        token === "fit" ||
        token.startsWith("calc(")
      ) {
        fluidWidth = true;
        continue;
      }

      const pixels = sizeTokenToPx(token);

      if (pixels !== null) {
        ownWidthPx = pixels;
      }

      continue;
    }

    if (
      className === "flex-1" ||
      className === "grow" ||
      className.startsWith("basis-")
    ) {
      fluidWidth = true;
    }
  }

  return {
    explicitMinHeightPx,
    explicitMinWidthPx,
    ownHeightPx,
    ownWidthPx,
    fluidWidth,
    unconstrainedWidth,
  };
}

/**
 * Indique si un élément est imbriqué dans une primitive du design system.
 *
 * Le design system utilise `asChild` (Radix `Slot`) : l'élément enfant
 * **reçoit** les classes de la primitive. La garantie de 48 px s'applique donc
 * à l'enfant, et l'appelant peut seulement la réduire.
 *
 * ## Pourquoi le comptage est **exact** (extension `P10.4`)
 *
 * La recherche « dernier `<Primitive` ouvert avant l'élément » confondait une
 * balise **auto-fermante** (`<Button … />`) avec une balise **ouverte** : tout
 * ce qui suivait dans le fichier était alors réputé « à l'intérieur » d'une
 * primitive, et hériterait d'une garantie de 48 px **qu'il n'a pas**. Le
 * contrôle est désormais un **comptage de profondeur** (ouverture non
 * auto-fermante ⇒ +1, fermeture ⇒ −1) : seuls les éléments **réellement**
 * imbriqués dans une primitive en héritent.
 *
 * L'effet est un **durcissement** : la garantie n'est plus héritée par
 * erreur. Le relevé reste à **0 anomalie** — le champ de note de ligne, dont
 * la hauteur vient de ses `rows`, est mesuré à **56 px**
 * (2 lignes × 22 px + 12 px de padding), et non plus « inherité ».
 *
 * @param masked Code masqué du fichier.
 * @param position Position de l'élément (`<`).
 * @returns `true` si une primitive englobe l'élément.
 */
function isInsidePrimitive(masked: string, position: number): boolean {
  const events: { readonly pos: number; readonly delta: number }[] = [];

  for (const primitive of GUARANTEED_PRIMITIVES) {
    const opening = new RegExp(`<${primitive}\\b`, "g");

    for (const match of masked.matchAll(opening)) {
      const end = findTagEnd(masked, match.index);

      if (end < 0) {
        continue;
      }

      events.push({
        pos: match.index,
        delta: (masked[end - 1] ?? "") === "/" ? 0 : 1,
      });
    }

    const closing = new RegExp(`</${primitive}>`, "g");

    for (const match of masked.matchAll(closing)) {
      events.push({ pos: match.index, delta: -1 });
    }
  }

  events.sort((left, right) => left.pos - right.pos);

  let depth = 0;

  for (const event of events) {
    if (event.pos >= position) {
      break;
    }

    depth += event.delta;
  }

  return depth > 0;
}

/**
 * Région de densité déclarée par un attribut `data-density`.
 */
interface DensityRegion {
  /** Position de la balise ouvrante. */
  readonly start: number;
  /** Position de fin (balise fermante incluse). */
  readonly end: number;
  /** Balise qui porte l'attribut. */
  readonly tag: string;
}

/**
 * Trouve la balise fermante correspondant à une balise ouvrante.
 *
 * @param masked Code masqué du fichier.
 * @param tag Nom de la balise.
 * @param from Position de fin de la balise ouvrante.
 * @returns Position de la balise fermante (la fin du fichier si elle est absente).
 */
function findMatchingClose(
  masked: string,
  tag: string,
  from: number,
): number {
  const opening = new RegExp(`<${tag}\\b`, "g");
  const closing = new RegExp(`</${tag}>`, "g");
  let depth = 1;
  let cursor = from;

  while (cursor < masked.length) {
    opening.lastIndex = cursor;
    closing.lastIndex = cursor;

    const openMatch = opening.exec(masked);
    const closeMatch = closing.exec(masked);
    const nextOpen = openMatch?.index ?? Number.POSITIVE_INFINITY;
    const nextClose = closeMatch?.index ?? Number.POSITIVE_INFINITY;

    if (nextClose === Number.POSITIVE_INFINITY) {
      return masked.length;
    }

    if (nextOpen < nextClose) {
      const end = findTagEnd(masked, nextOpen);

      if (end >= 0 && (masked[end - 1] ?? "") !== "/") {
        depth += 1;
      }

      cursor = (end >= 0 ? end : nextOpen) + 1;
      continue;
    }

    depth -= 1;

    if (depth === 0) {
      return nextClose;
    }

    cursor = nextClose + (closeMatch?.[0].length ?? 0);
  }

  return masked.length;
}

/**
 * Relève les régions de densité déclarées dans un fichier livré.
 *
 * @param code Contenu d'origine.
 * @param masked Code masqué.
 * @param value Valeur de l'attribut `data-density` recherché.
 * @returns Régions relevées.
 */
function findDensityRegions(
  code: string,
  masked: string,
  value: string,
): DensityRegion[] {
  const regions: DensityRegion[] = [];

  /*
   * L'attribut est cherché dans le code **masqué** : un commentaire qui cite
   * `data-density="compact"` (la documentation de la feuille de style) ne
   * déclare **aucune** région. La valeur est ensuite relue dans le code
   * d'origine, à la même position (le masquage conserve les longueurs).
   */
  const pattern = /data-density\s*=\s*"/g;

  for (const match of masked.matchAll(pattern)) {
    const position = match.index;
    const valueStart = position + match[0].length;
    const valueEnd = code.indexOf('"', valueStart);

    if (valueEnd < 0 || code.slice(valueStart, valueEnd) !== value) {
      continue;
    }

    const tagStart = masked.lastIndexOf("<", position);

    if (tagStart < 0) {
      continue;
    }

    const tag = /^<([a-zA-Z][a-zA-Z0-9]*)/.exec(masked.slice(tagStart))?.[1];

    if (tag === undefined) {
      continue;
    }

    const tagEnd = findTagEnd(masked, tagStart);

    if (tagEnd < 0 || (masked[tagEnd - 1] ?? "") === "/") {
      continue;
    }

    regions.push({
      start: tagStart,
      end: findMatchingClose(masked, tag, tagEnd + 1),
      tag,
    });
  }

  return regions;
}

/**
 * Relève les cibles interactives d'un fichier JSX.
 *
 * @param file Chemin absolu du fichier.
 * @param scale Échelle typographique du design system.
 * @returns Cibles relevées.
 */
function extractTouchTargets(
  file: string,
  scale: TypeScale,
): TouchTarget[] {
  const code = readFileSync(file, "utf8");
  const masked = maskLiterals(code);
  const targets: TouchTarget[] = [];
  const pattern = /<([a-zA-Z][a-zA-Z0-9]*)\b/g;
  const compactRegions = findDensityRegions(code, masked, "compact");

  for (const match of masked.matchAll(pattern)) {
    const tag = match[1] ?? "";

    if (!INTERACTIVE_TAGS.has(tag) && !GUARANTEED_PRIMITIVES.has(tag)) {
      continue;
    }

    const start = match.index;
    const end = findTagEnd(masked, start);

    if (end < 0) {
      continue;
    }

    const attributes = code.slice(start, end);
    const extracted = extractClasses(code, masked, start, end);
    const sizes = measureRequestedSizes(extracted.classes);

    const type = /type\s*=\s*"([^"]*)"/.exec(attributes)?.[1] ?? "";
    const rows = /rows\s*=\s*\{?(\d+)/.exec(attributes)?.[1];
    const lineHeightPx = lineHeightFromClasses(extracted.classes, scale);

    targets.push({
      insidePrimitive: isInsidePrimitive(masked, start),
      file: relative(ROOT, file).split(sep).join("/"),
      line: masked.slice(0, start).split("\n").length,
      tag,
      classes: extracted.classes,
      explicitMinHeightPx: sizes.explicitMinHeightPx,
      explicitMinWidthPx: sizes.explicitMinWidthPx,
      ownHeightPx: sizes.ownHeightPx,
      ownWidthPx: sizes.ownWidthPx,
      fluidWidth: sizes.fluidWidth,
      unconstrainedWidth: sizes.unconstrainedWidth,
      notATarget:
        type === "hidden" ||
        extracted.classes.includes("sr-only") ||
        extracted.classes.includes("hidden"),
      isCheckbox: type === "checkbox" || type === "radio",
      dynamicClass: extracted.dynamic,
      lineHeightPx,
      verticalPaddingPx: verticalPaddingFromClasses(extracted.classes),
      rows: rows === undefined ? null : Number(rows),
      insideCompactDensity: compactRegions.some(
        (region) => start >= region.start && start < region.end,
      ),
      heightFromRow:
        extracted.classes.includes("h-row") ||
        extracted.classes.includes("min-h-row"),
      lineHeightResolved: lineHeightPx !== null,
    });
  }

  return targets;
}

/**
 * Convertit une couleur CSS de jeton (`h s% l%` ou `r g b`) en RGB.
 *
 * @param token Valeur du jeton CSS.
 * @returns Le triplet RGB (0-255).
 */
function cssColorToRgb(token: string): readonly [number, number, number] {
  const raw = token.trim();
  const parts = raw
    .split(/\s+/)
    .map((part) => Number.parseFloat(part.replace("%", "")));

  if (!raw.includes("%")) {
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
  }

  const hue = (((parts[0] ?? 0) % 360) + 360) % 360;
  const saturation = (parts[1] ?? 0) / 100;
  const lightness = (parts[2] ?? 0) / 100;

  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const secondary = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const offset = lightness - chroma / 2;

  const table: readonly (readonly [number, number, number])[] = [
    [chroma, secondary, 0],
    [secondary, chroma, 0],
    [0, chroma, secondary],
    [0, secondary, chroma],
    [secondary, 0, chroma],
    [chroma, 0, secondary],
  ];

  const [red, green, blue] = table[Math.floor(hue / 60) % 6] ?? [0, 0, 0];

  return [
    Math.round((red + offset) * 255),
    Math.round((green + offset) * 255),
    Math.round((blue + offset) * 255),
  ];
}

/**
 * Luminance relative d'une couleur RGB (WCAG 2.1).
 *
 * @param rgb Triplet RGB (0-255).
 * @returns La luminance relative (0 → 1).
 */
function relativeLuminance(rgb: readonly [number, number, number]): number {
  const [red, green, blue] = rgb.map((channel) => {
    const normalized = channel / 255;

    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * (red ?? 0) + 0.7152 * (green ?? 0) + 0.0722 * (blue ?? 0);
}

/**
 * Rapport de contraste entre deux couleurs (WCAG 2.1).
 *
 * @param foreground Couleur du texte.
 * @param background Couleur du fond.
 * @returns Le rapport de contraste (1 → 21).
 */
function contrastRatio(
  foreground: readonly [number, number, number],
  background: readonly [number, number, number],
): number {
  const light = Math.max(
    relativeLuminance(foreground),
    relativeLuminance(background),
  );
  const dark = Math.min(
    relativeLuminance(foreground),
    relativeLuminance(background),
  );

  return (light + 0.05) / (dark + 0.05);
}

/**
 * Extrait les jetons d'un bloc CSS (`:root` ou `.dark`).
 *
 * @param css Contenu de la feuille de style.
 * @param selector Sélecteur du bloc.
 * @returns Jeton → valeur.
 */
function readThemeTokens(
  css: string,
  selector: string,
): Map<string, string> {
  const tokens = new Map<string, string>();
  const start = css.indexOf(`${selector} {`);

  if (start < 0) {
    return tokens;
  }

  const end = css.indexOf("}", start);
  const block = css.slice(start, end);

  for (const match of block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];

    if (name !== undefined && value !== undefined) {
      tokens.set(name, value.trim());
    }
  }

  return tokens;
}

/**
 * Paire texte/fond contrôlée, avec le ratio minimal exigé.
 */
interface ContrastPair {
  /** Libellé court du couple. */
  readonly label: string;
  /** Jeton du texte (ou du composant). */
  readonly foreground: string;
  /** Jeton du fond. */
  readonly background: string;
  /** Ratio minimal exigé. */
  readonly minimum: number;
  /**
   * Ratio **de référence** constaté **avant** la correction du jeton.
   *
   * Cette valeur est **strictement informative** : elle est **affichée**
   * (delta) mais **jamais opposée** — seul le ratio **mesuré** l'est. Elle
   * documente ce que le garde-fou **voit** passer d'un état à l'autre, sans
   * jamais pouvoir masquer une régression future.
   */
  readonly baseline?: number;
}

/**
 * Les **11** paires historiques du design system.
 *
 * Elles sont **conservées à l'identique** (mêmes libellés, mêmes jetons, mêmes
 * seuils) : l'extension de `P10.4` **ajoute** des paires, elle n'en retire
 * aucune et n'abaisse aucun seuil.
 */
const HISTORIC_CONTRAST_PAIRS: readonly ContrastPair[] = [
  { label: "fg/fond", foreground: "foreground", background: "background", minimum: AA_TEXT_RATIO },
  { label: "carte", foreground: "card-foreground", background: "card", minimum: AA_TEXT_RATIO },
  { label: "popover", foreground: "popover-foreground", background: "popover", minimum: AA_TEXT_RATIO },
  { label: "primaire", foreground: "primary-foreground", background: "primary", minimum: AA_TEXT_RATIO },
  { label: "secondaire", foreground: "secondary-foreground", background: "secondary", minimum: AA_TEXT_RATIO },
  { label: "atténué", foreground: "muted-foreground", background: "muted", minimum: AA_TEXT_RATIO },
  { label: "accent", foreground: "accent-foreground", background: "accent", minimum: AA_TEXT_RATIO },
  { label: "destructeur", foreground: "destructive-foreground", background: "destructive", minimum: AA_TEXT_RATIO },
  { label: "bordure", foreground: "border", background: "background", minimum: AA_COMPONENT_RATIO },
  { label: "champ", foreground: "input", background: "background", minimum: AA_COMPONENT_RATIO },
  { label: "focus", foreground: "ring", background: "background", minimum: AA_COMPONENT_RATIO },
];

/**
 * Les **9** paires ajoutées au **thème clair**.
 *
 * Elles couvrent les plans et les rôles que les 11 paires historiques ne
 * mesuraient pas : le **texte principal** sur les plans 2 et enfoncé, le
 * **texte atténué** sur les trois surfaces, la **bordure** et l'**anneau de
 * focus** sur la carte et le creux (`docs/DESIGN_AUDIT.md` § 6.5.3), la
 * **bordure** sur le plan 2 et le **texte destructif** sur le fond discret
 * (`docs/ACCESSIBILITE.md` § 4).
 */
const LIGHT_EXTRA_CONTRAST_PAIRS: readonly ContrastPair[] = [
  { label: "fg/surface-2", foreground: "foreground", background: "surface-2", minimum: AA_TEXT_RATIO },
  { label: "fg/creux", foreground: "foreground", background: "surface-sunken", minimum: AA_TEXT_RATIO },
  { label: "atténué/fond", foreground: "muted-foreground", background: "surface-bg", minimum: AA_TEXT_RATIO },
  { label: "atténué/carte", foreground: "muted-foreground", background: "surface-1", minimum: AA_TEXT_RATIO },
  { label: "atténué/surface-2", foreground: "muted-foreground", background: "surface-2", minimum: AA_TEXT_RATIO },
  { label: "bordure/carte", foreground: "border", background: "surface-1", minimum: AA_COMPONENT_RATIO },
  { label: "focus/creux", foreground: "ring", background: "surface-sunken", minimum: AA_COMPONENT_RATIO },
  /* Correction du 2026-12-21 — le couple mesuré, jamais supposé conforme. */
  { label: "destructif/discret", foreground: "destructive-text", background: "destructive-subtle", minimum: AA_TEXT_RATIO, baseline: 5.04 },
  { label: "bordure/surface-2", foreground: "border", background: "surface-2", minimum: AA_COMPONENT_RATIO, baseline: 3.28 },
];

/**
 * Les **9** paires ajoutées au **thème OLED** (Mode ENEO).
 *
 * Elles couvrent, dans le thème OLED, les plans et les rôles que les 11
 * paires historiques ne mesuraient pas : le **texte principal** sur les plans
 * 2 et enfoncé, le **texte atténué** sur les trois surfaces OLED, et l'**anneau
 * de focus** sur la carte et le plan 2 (`docs/DESIGN_AUDIT.md` § 6.5.4).
 *
 * > **Couverture — le couple `border / surface-2` est désormais mesuré.**
 * > Il était **volontairement absent** : mesuré, il valait **2,62:1** en
 * > OLED (seuil composant : **3:1**) et l'ajouter rendrait le garde-fou
 * > **rouge** sur un jeton **inchangé** du Mode ENEO — le couple était
 * > consigné comme écart (`AN-P10.4-1`). Le jeton `--border` OLED ayant été
 * > **corrigé** (`240 5% 42%` → `240 5% 48%`), le couple est **désormais
 * > mesuré** comme les autres : **3,23:1** ≥ 3:1. Le garde-fou **retrouve**
 * > ainsi la symétrie entre les deux thèmes.
 *
 * En OLED, le plan 2 est l'alias de rôle `secondary` (les alias sont
 * **dupliqués**, jamais chaînés — cf. `design-system-contrast.test.ts`) :
 * c'est donc `secondary` qui est mesuré.
 */
const DARK_EXTRA_CONTRAST_PAIRS: readonly ContrastPair[] = [
  { label: "fg/surface-2", foreground: "foreground", background: "secondary", minimum: AA_TEXT_RATIO },
  { label: "fg/creux", foreground: "foreground", background: "muted", minimum: AA_TEXT_RATIO },
  { label: "atténué/fond", foreground: "muted-foreground", background: "background", minimum: AA_TEXT_RATIO },
  { label: "atténué/carte", foreground: "muted-foreground", background: "card", minimum: AA_TEXT_RATIO },
  { label: "atténué/surface-2", foreground: "muted-foreground", background: "secondary", minimum: AA_TEXT_RATIO },
  { label: "focus/carte", foreground: "ring", background: "card", minimum: AA_COMPONENT_RATIO },
  { label: "focus/surface-2", foreground: "ring", background: "secondary", minimum: AA_COMPONENT_RATIO },
  /* Correction du 2026-12-21 — le couple mesuré, jamais supposé conforme. */
  { label: "destructif/discret", foreground: "destructive-text", background: "destructive-subtle", minimum: AA_TEXT_RATIO, baseline: 3.49 },
  { label: "bordure/surface-2", foreground: "border", background: "secondary", minimum: AA_COMPONENT_RATIO, baseline: 2.62 },
];

/**
 * Les **4** paires ajoutées au **thème clair** — phase 12 (`P12.2`).
 *
 * Ce sont les **surfaces réelles** de la modale de ligne : le panneau
 * (`surface-raised`), les **aides** qui le traversent
 * (`muted-foreground`), les **refus de saisie** (`destructive-text`) et le
 * bandeau de **dérogation invalidée** (`warning-subtle`). Elles n'étaient
 * **pas** mesurées : le contraste de la modale était donc **supposé**.
 */
const LIGHT_MODAL_CONTRAST_PAIRS: readonly ContrastPair[] = [
  { label: "fg/surface-raised", foreground: "foreground", background: "surface-raised", minimum: AA_TEXT_RATIO },
  { label: "atténué/surface-raised", foreground: "muted-foreground", background: "surface-raised", minimum: AA_TEXT_RATIO },
  { label: "destructif/surface-raised", foreground: "destructive-text", background: "surface-raised", minimum: AA_TEXT_RATIO },
  { label: "fg/alerte", foreground: "foreground", background: "warning-subtle", minimum: AA_TEXT_RATIO },
];

/**
 * Les **4** paires ajoutées au **thème OLED** — phase 12 (`P12.2`).
 *
 * Mêmes surfaces que le thème clair, mesurées sur les jetons OLED
 * réellement servis : la modale de ligne est un **écran de vente**, il
 * est donc **aussi** mesuré en Mode ENEO.
 */
const DARK_MODAL_CONTRAST_PAIRS: readonly ContrastPair[] = [
  { label: "fg/surface-raised", foreground: "foreground", background: "surface-raised", minimum: AA_TEXT_RATIO },
  { label: "atténué/surface-raised", foreground: "muted-foreground", background: "surface-raised", minimum: AA_TEXT_RATIO },
  { label: "destructif/surface-raised", foreground: "destructive-text", background: "surface-raised", minimum: AA_TEXT_RATIO },
  { label: "fg/alerte", foreground: "foreground", background: "warning-subtle", minimum: AA_TEXT_RATIO },
];

/**
 * Les **24** paires mesurées dans le **thème clair**.
 */
const LIGHT_CONTRAST_PAIRS: readonly ContrastPair[] = [
  ...HISTORIC_CONTRAST_PAIRS,
  ...LIGHT_EXTRA_CONTRAST_PAIRS,
  ...LIGHT_MODAL_CONTRAST_PAIRS,
];

/**
 * Les **24** paires mesurées dans le **thème OLED**.
 */
const DARK_CONTRAST_PAIRS: readonly ContrastPair[] = [
  ...HISTORIC_CONTRAST_PAIRS,
  ...DARK_EXTRA_CONTRAST_PAIRS,
  ...DARK_MODAL_CONTRAST_PAIRS,
];

/**
 * Parcourt un répertoire et rend la liste des fichiers `.tsx`.
 *
 * @param directory Répertoire à parcourir.
 * @returns Chemins absolus des fichiers.
 */
function collectComponentFiles(directory: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectComponentFiles(absolutePath));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(".tsx")) {
      files.push(absolutePath);
    }
  }

  return files.sort();
}

/**
 * Point d'entrée du contrôle.
 */
function main(): void {
  const failures: Failure[] = [];
  const css = readFileSync(GLOBAL_STYLES, "utf8");

  /* Contrôle 1 — l'échelle tactile déclarée et les primitives du design system. */
  const tailwind = readFileSync(TAILWIND_CONFIG, "utf8");
  const scalePattern = /touch:\s*"([\d.]+)rem"/g;
  const declaredScales = [...tailwind.matchAll(scalePattern)].map(
    (match) => Number(match[1]) * 16,
  );

  if (declaredScales.length > 0) {
    touchScalePx = declaredScales[0] ?? TOUCH_SCALE_PX;
  }

  if (declaredScales.length < 3) {
    failures.push({
      kind: "échelle tactile non déclarée",
      detail:
        "tailwind.config.ts — les trois déclarations « touch » (spacing, minHeight, minWidth) sont attendues",
    });
  } else if (declaredScales.some((value) => value !== TOUCH_SCALE_PX)) {
    failures.push({
      kind: "échelle tactile hors 48 px",
      detail: `tailwind.config.ts — l'échelle « touch » vaut ${declaredScales.map((value) => `${String(value)} px`).join(" / ")} (48 px attendus)`,
    });
  }

  const primitives: readonly (readonly [string, string])[] = [
    ["src/components/ui/button.tsx", "min-h-touch"],
    ["src/components/ui/input.tsx", "min-h-touch"],
    ["src/components/ui/select.tsx", "min-h-touch"],
    ["src/components/ui/dialog.tsx", "min-h-touch"],
    ["src/components/ui/pin-pad.tsx", "min-h-20"],
  ];

  for (const [file, guarantee] of primitives) {
    const code = readFileSync(resolve(ROOT, file), "utf8");

    if (!code.includes(guarantee)) {
      failures.push({
        kind: "primitive sans garantie tactile",
        detail: `${file} — la garantie « ${guarantee} » (≥ 48 px) a disparu`,
      });
    }
  }

  /*
   * Contrôle 1 bis — l'échelle typographique du design system : les six
   * rôles `type-*` et leurs interlignes doivent être déclarés dans la feuille
   * de style livrée. Sans eux, la hauteur de ligne d'un champ multi-lignes
   * devient **inconnue** et le garde-fou ne peut plus vérifier sa hauteur.
   */
  const typeScale = readTypeScale(css);

  for (const role of TYPE_ROLES) {
    if (!typeScale.roleLeading.has(role)) {
      failures.push({
        kind: "rôle typographique absent",
        detail: `src/app/globals.css — le rôle « type-${role} » (jetons « --text-${role} » / « --leading-${role} ») n'est pas déclaré`,
      });
    }
  }

  /* Contrôle 2 — les cibles tactiles livrées. */
  const targets: TouchTarget[] = [];

  for (const directory of CRITICAL_DIRECTORIES) {
    for (const file of collectComponentFiles(resolve(ROOT, directory))) {
      targets.push(...extractTouchTargets(file, typeScale));
    }
  }

  /*
   * Contrôle 2 bis — la **couverture** des dépôts confiés au garde-fou.
   *
   * Un dépôt couvert doit être **relevé écran par écran** : un fichier
   * interactif qui n'apparaît pas dans `CRITICAL_SCREENS` est mesuré, mais
   * **invisible** dans la sortie — c'est le cas de figure qui avait fait
   * passer les **7** cibles hors-ligne hors du relevé.
   */
  const reportedFiles = new Set(CRITICAL_SCREENS.map(([file]) => file));

  for (const [directory] of COVERAGE_DEPOSITS) {
    for (const file of collectComponentFiles(resolve(ROOT, directory))) {
      const relativeFile = relative(ROOT, file).split(sep).join("/");
      const interactive = targets.filter(
        (target) => target.file === relativeFile,
      );

      if (interactive.length === 0) {
        continue;
      }

      if (!reportedFiles.has(relativeFile)) {
        failures.push({
          kind: "cible tactile non relevée par écran",
          detail:
            `${relativeFile} — ${String(interactive.length)} cible(s) interactive(s) ` +
            "mesurée(s) mais absente(s) du relevé par écran (CRITICAL_SCREENS)",
          file: relativeFile,
        });
      }
    }
  }

  /*
   * Contrôle 2 ter — le **focus visible** global.
   *
   * Le focus est **global** (`src/app/globals.css`) : la règle `:focus-visible`
   * doit être déclarée **hors couche** — une règle non mise en couche l'emporte
   * sur les utilitaires Tailwind (qui sont en `@layer utilities`) : c'est ce qui
   * garantit qu'un `outline-none` d'appelant ne peut pas neutraliser
   * l'anneau de focus.
   */
  const focusRule = /:focus-visible\s*\{([^}]*)\}/g;
  let focusFound = false;
  let focusUnlayered = false;

  for (const match of css.matchAll(focusRule)) {
    focusFound = true;

    const position = match.index;
    const before = css.slice(0, position);
    const lastLayerOpen = before.lastIndexOf("@layer");
    const lastLayerClose = before.lastIndexOf("}");

    if (lastLayerOpen < 0 || lastLayerClose > lastLayerOpen) {
      focusUnlayered = true;
    }
  }

  if (!focusFound) {
    failures.push({
      kind: "focus visible absent",
      detail:
        "src/app/globals.css — la règle « :focus-visible » (anneau de focus global) est absente",
    });
  } else if (!focusUnlayered) {
    failures.push({
      kind: "focus visible neutralisable",
      detail:
        "src/app/globals.css — la règle « :focus-visible » est déclarée dans une couche : " +
        "un utilitaire « outline-none » d'appelant pourrait alors l'annuler",
    });
  }

  let compliant = 0;
  let exempt = 0;
  let resolvedLineHeights = 0;

  /*
   * Suivi **par fichier** — le contrôle dédié à la modale de ligne a besoin
   * de savoir, pour ce fichier précis, combien de cibles sont **conformes**
   * et combien sont **exemptées** (donc **non mesurées**).
   */
  const perFile = new Map<string, { compliant: number; exempt: number }>();

  /**
   * Compte une cible pour le fichier qui la porte.
   *
   * @param target Cible relevée.
   * @param kind Nature du compte (« conforme » ou « exemptée »).
   */
  const countForFile = (
    target: TouchTarget,
    kind: "compliant" | "exempt",
  ): void => {
    const current = perFile.get(target.file) ?? { compliant: 0, exempt: 0 };

    if (kind === "compliant") {
      current.compliant += 1;
    } else {
      current.exempt += 1;
    }

    perFile.set(target.file, current);
  };

  for (const target of targets) {
    if (target.lineHeightResolved) {
      resolvedLineHeights += 1;
    }

    if (target.notATarget || target.dynamicClass) {
      exempt += 1;
      countForFile(target, "exempt");
      continue;
    }

    /*
     * Une case à cocher est un **contrôle** : sa cible effective est le
     * `<label>` qui l'enveloppe, dont la classe est vérifiée par le contrôle
     * du `<label>` lui-même.
     */
    if (target.isCheckbox) {
      exempt += 1;
      countForFile(target, "exempt");
      continue;
    }

    const isPrimitive =
      GUARANTEED_PRIMITIVES.has(target.tag) || target.insidePrimitive;
    const primitiveHeight = isPrimitive ? TOUCH_SCALE_PX : null;

    /*
     * Hauteur effective : une classe `min-h-…` de l'appelant **prime** sur la
     * garantie de la primitive (le `cn()` du design system fusionne les
     * classes Tailwind, la dernière l'emportant) ; sinon la garantie de la
     * primitive s'applique ; sinon la hauteur demandée par l'élément.
     */
    const effectiveHeight =
      target.explicitMinHeightPx ??
      primitiveHeight ??
      target.ownHeightPx ??
      null;

    if (effectiveHeight === null) {
      /*
       * Champ multi-lignes : la hauteur se calcule à partir du nombre de
       * lignes, de la **hauteur de ligne résolue** (rôle `type-*`, taille
       * arbitraire ou échelle Tailwind) et du padding vertical.
       */
      const computed =
        target.tag === "textarea" &&
        target.rows !== null &&
        target.lineHeightPx !== null &&
        target.verticalPaddingPx !== null
          ? target.rows * target.lineHeightPx + target.verticalPaddingPx
          : null;

      if (computed !== null && computed >= TOUCH_SCALE_PX) {
        compliant += 1;
        countForFile(target, "compliant");
        continue;
      }

      failures.push({
        kind: "cible tactile sous 48 px",
        detail:
          `${target.file}:${String(target.line)} — <${target.tag}> garantit une hauteur de ` +
          (computed === null ? "aucune" : `${String(computed)} px`),
        file: target.file,
        line: target.line,
      });
      continue;
    }

    if (effectiveHeight < TOUCH_SCALE_PX) {
      failures.push({
        kind: "cible tactile sous 48 px",
        detail:
          `${target.file}:${String(target.line)} — <${target.tag}> garantit une hauteur de ` +
          `${String(effectiveHeight)} px`,
        file: target.file,
        line: target.line,
      });
      continue;
    }

    /*
     * Largeur effective : une classe `min-w-…` de l'appelant **prime** sur la
     * garantie de la primitive (le `cn()` du design system fusionne les
     * classes Tailwind, la dernière l'emportant) ; sinon la garantie de la
     * primitive s'applique ; sinon la largeur demandée par l'élément.
     */
    const effectiveWidth = target.unconstrainedWidth
      ? null
      : (target.explicitMinWidthPx ??
        target.ownWidthPx ??
        (target.fluidWidth || isPrimitive ? TOUCH_SCALE_PX : null));

    if (effectiveWidth !== null && effectiveWidth < TOUCH_SCALE_PX) {
      failures.push({
        kind: "cible tactile sous 48 px",
        detail:
          `${target.file}:${String(target.line)} — <${target.tag}> garantit une largeur de ` +
          `${String(effectiveWidth)} px`,
        file: target.file,
        line: target.line,
      });
      continue;
    }

    if (effectiveWidth === null && target.insidePrimitive) {
      /*
       * L'élément est **à l'intérieur** d'une primitive du design system, qui
       * garantit **les deux** dimensions : la cible est conforme. Cette
       * exception est **conservée** — sans elle, des dizaines d'anomalies
       * légitimes apparaîtraient dans les écrans des autres dépôts.
       */
      compliant += 1;
      countForFile(target, "compliant");
      continue;
    }

    if (effectiveWidth === null) {
      /*
       * La largeur n'est **pas** garantie : c'est une **anomalie**
       * (sortie **1**), pas une simple réserve.
       *
       * - **annulation** — l'appelant porte `min-w-0` (ou `min-w-px`) : il
       *   **supprime** la garantie de largeur de la primitive ;
       * - **absence** — aucune classe de largeur ne garantit 48 px.
       */
      failures.push({
        kind: "cible tactile sous 48 px",
        detail: target.unconstrainedWidth
          ? `${target.file}:${String(target.line)} — <${target.tag}> annule sa garantie de largeur (classe « min-w-0 » de l'appelant)`
          : `${target.file}:${String(target.line)} — <${target.tag}> garantit une largeur de aucune`,
        file: target.file,
        line: target.line,
      });
      continue;
    }

    compliant += 1;
    countForFile(target, "compliant");
  }

  /*
   * Contrôle 2 quater — la **modale de ligne** du panier (`P12.2`).
   *
   * La modale est rendue dans un **portail** : elle est hors du gabarit de
   * l'écran, et son fichier n'était **pas** dans le relevé par écran. Ce
   * contrôle est **strict** — il vérifie que la modale est :
   *
   * 1. **relevée** par écran (sinon sa mesure reste invisible) ;
   * 2. **composée** des **12** cibles attendues (planchers : une cible ne
   *    peut pas disparaître du relevé) ;
   * 3. **entièrement mesurée** — aucune cible **exemptée** ;
   * 4. **conforme** — aucune anomalie sur ce fichier ;
   * 5. **sans cible nue** (toute cible passe par une primitive) ;
   * 6. **sans annulation du focus** (`outline-none`) ;
   * 7. **utilisable au clavier** (`+` / `−`, `Entrée`, `Échap`) ;
   * 8. **annoncée** (`role="dialog"`, `aria-modal="true"`, aide et refus
   *    rattachés au champ) ;
   * 9. **modale** — l'**attribut réel** `aria-modal="true"` est porté par
   *    la **balise** du dialogue, et non par une mention de commentaire
   *    (`P12.4`).
   */
  const modalTargets = targets.filter((target) => target.file === LINE_MODAL_FILE);
  const modalStats = perFile.get(LINE_MODAL_FILE) ?? { compliant: 0, exempt: 0 };
  const modalFailures = failures.filter(
    (failure) => failure.file === LINE_MODAL_FILE,
  ).length;
  const modalSource = readFileSync(resolve(ROOT, LINE_MODAL_FILE), "utf8");

  if (!reportedFiles.has(LINE_MODAL_FILE)) {
    failures.push({
      kind: "modale de ligne absente du relevé par écran",
      detail:
        `${LINE_MODAL_FILE} — la modale de ligne doit figurer dans CRITICAL_SCREENS : ` +
        "ses cibles seraient mesurées mais invisibles dans la sortie",
      file: LINE_MODAL_FILE,
    });
  }

  if (modalTargets.length < LINE_MODAL_MIN_TARGETS) {
    failures.push({
      kind: "modale de ligne incomplète",
      detail:
        `${LINE_MODAL_FILE} — ${String(modalTargets.length)} cible(s) relevée(s) ` +
        `(${String(LINE_MODAL_MIN_TARGETS)} attendues au minimum)`,
      file: LINE_MODAL_FILE,
    });
  }

  for (const [tag, minimum] of LINE_MODAL_MIN_COMPOSITION) {
    const measured = modalTargets.filter((target) => target.tag === tag).length;

    if (measured < minimum) {
      failures.push({
        kind: "modale de ligne incomplète",
        detail:
          `${LINE_MODAL_FILE} — ${String(measured)} <${tag}> relevé(s) ` +
          `(${String(minimum)} attendu(s) au minimum)`,
        file: LINE_MODAL_FILE,
      });
    }
  }

  if (modalStats.exempt > 0) {
    failures.push({
      kind: "modale de ligne — cible non mesurée",
      detail:
        `${LINE_MODAL_FILE} — ${String(modalStats.exempt)} cible(s) exemptée(s) : ` +
        "une cible de la modale doit être mesurée, jamais écartée du relevé",
      file: LINE_MODAL_FILE,
    });
  }

  if (modalFailures > 0) {
    failures.push({
      kind: "modale de ligne — cible non conforme",
      detail:
        `${LINE_MODAL_FILE} — ${String(modalFailures)} anomalie(s) sur les cibles de la modale`,
      file: LINE_MODAL_FILE,
    });
  }

  /*
   * Aucune **cible nue** : toute cible interactive de la modale passe par
   * une primitive du design system, dont la garantie de 48 px est posée
   * une seule fois.
   *
   * **Exception — et une seule** : le champ de **note** est un `<textarea>`
   * brut, car le design system ne livre **pas** de primitive de zone de
   * texte. Sa hauteur n'est donc **pas héritée** : elle est **mesurée**
   * à partir de son nombre de lignes (le contrôle tactile s'applique à elle
   * comme aux autres). C'est pourquoi le nombre de lignes est **exigé**
   * ci-après : sous **2** lignes, la hauteur mesurée retomberait sous
   * 48 px — et le garde-fou le dirait.
   */
  for (const bare of ["<button", "<input", "<select"]) {
    if (modalSource.includes(bare)) {
      failures.push({
        kind: "modale de ligne — cible nue",
        detail:
          `${LINE_MODAL_FILE} — « ${bare} » : une cible tactile de la modale doit ` +
          "passer par une primitive du design system",
        file: LINE_MODAL_FILE,
      });
    }
  }

  const modalRows = /<textarea[\s\S]*?rows=\{(\d+)\}/.exec(modalSource)?.[1];

  if (modalRows === undefined) {
    failures.push({
      kind: "modale de ligne — hauteur de note inconnue",
      detail:
        `${LINE_MODAL_FILE} — le champ de note ne déclare pas « rows » : sa hauteur ` +
        "ne peut pas être mesurée (cible tactile sous 48 px)",
      file: LINE_MODAL_FILE,
    });
  } else if (Number(modalRows) < 2) {
    failures.push({
      kind: "modale de ligne — hauteur de note insuffisante",
      detail:
        `${LINE_MODAL_FILE} — « rows={${modalRows}} » : la hauteur mesurée du champ de ` +
        `note est ${String(Number(modalRows) * 22 + 12)} px (48 px attendus)`,
      file: LINE_MODAL_FILE,
    });
  }

  /*
   * Le **focus visible** ne peut pas être **annulé** dans la modale : la
   * règle `:focus-visible` est globale, un `outline-none` local la
   * neutraliserait.
   */
  if (modalSource.includes("outline-none")) {
    failures.push({
      kind: "modale de ligne — focus annulé",
      detail:
        `${LINE_MODAL_FILE} — « outline-none » : la modale annule l'anneau de focus global`,
      file: LINE_MODAL_FILE,
    });
  }

  for (const [marker, description] of LINE_MODAL_REQUIRED_MARKERS) {
    if (!modalSource.includes(marker)) {
      failures.push({
        kind: "modale de ligne — exigence absente",
        detail: `${LINE_MODAL_FILE} — ${description} (« ${marker} ») a disparu`,
        file: LINE_MODAL_FILE,
      });
    }
  }

  /*
   * Contrôle 2 quinquies — la **modale** est **modale** (`P12.4`).
   *
   * Le composant livré **mentionne** `role="dialog"` et `aria-modal="true"`
   * dans son **commentaire de documentation** : exiger une simple présence
   * de chaîne dans le fichier satisfait ces mentions — le garde-fou serait
   * **faux vert**. Le contrôle porte donc sur la **balise** qui porte le
   * rôle de dialogue : c'est l'**attribut réel** qui est exigé, et lui
   * seul.
   */
  const dialogTag = extractDialogTag(modalSource);

  if (dialogTag === null) {
    failures.push({
      kind: "modale de ligne — exigence absente",
      detail:
        `${LINE_MODAL_FILE} — la balise du dialogue (role="dialog") est introuvable ` +
        "dans le code livré : le comportement modal ne peut pas être vérifié",
      file: LINE_MODAL_FILE,
    });
  } else {
    for (const [attribute, description] of LINE_MODAL_DIALOG_ATTRIBUTES) {
      if (!dialogTag.includes(attribute)) {
        failures.push({
          kind: "modale de ligne — exigence absente",
          detail:
            `${LINE_MODAL_FILE} — ${description} (« ${attribute} ») a disparu ` +
            "de la balise du dialogue",
          file: LINE_MODAL_FILE,
        });
      }
    }
  }

  /* Contrôle 3 — les contrastes AA du design system. */
  const themes: readonly (readonly [string, string, readonly ContrastPair[]])[] = [
    ["clair", ":root", LIGHT_CONTRAST_PAIRS],
    ["OLED", ".dark", DARK_CONTRAST_PAIRS],
  ];

  let contrastChecked = 0;
  const contrastLines = new Map<string, string[]>();
  const contrastCounts = new Map<string, number>();

  for (const [themeName, selector, pairs] of themes) {
    contrastLines.set(themeName, []);
    contrastCounts.set(themeName, 0);

    const tokens = readThemeTokens(css, selector);

    for (const pair of pairs) {
      const foreground = tokens.get(pair.foreground);
      const background = tokens.get(pair.background);

      if (foreground === undefined || background === undefined) {
        failures.push({
          kind: "jeton de contraste absent",
          detail: `${themeName} — « ${pair.foreground} » ou « ${pair.background} » est absent de src/app/globals.css`,
        });
        continue;
      }

      const ratio = contrastRatio(
        cssColorToRgb(foreground),
        cssColorToRgb(background),
      );

      contrastChecked += 1;
      contrastCounts.set(themeName, (contrastCounts.get(themeName) ?? 0) + 1);

      const parts = contrastLines.get(themeName) ?? [];

      /*
       * Le **delta** (avant / après correction du jeton) est **rapporté** :
       * il documente ce que le garde-fou **voit** passer d'un état à l'autre.
       * La référence « avant » est **informatrice** — seul le ratio
       * **mesuré** est opposable (le seuil reste inchangé).
       */
      const difference = Number((ratio - (pair.baseline ?? 0)).toFixed(2));
      const delta =
        pair.baseline === undefined
          ? ""
          : ` (Δ ${difference > 0 ? "+" : difference < 0 ? "−" : ""}${Math.abs(difference).toFixed(2)} vs ${pair.baseline.toFixed(2)} avant correction)`;

      parts.push(`${pair.label} ${ratio.toFixed(2)}${delta}`);
      contrastLines.set(themeName, parts);

      if (ratio < pair.minimum) {
        failures.push({
          kind: "contraste sous AA",
          detail: `${themeName} — ${pair.foreground} / ${pair.background} = ${ratio.toFixed(2)}:1 (minimum ${pair.minimum.toFixed(1)}:1)`,
        });
      }
    }
  }

  /* Contrôle 4 — la structure « une main » est préservée. */
  const structuralRequirements: readonly (readonly [string, string, string])[] = [
    [
      "src/components/shell/bottom-nav.tsx",
      "min-h-touch",
      "barre basse de navigation — cibles tactiles ≥ 48 px",
    ],
    [
      "src/components/pos/cart-bottom-sheet.tsx",
      "min-h-touch",
      "Bottom Sheet du panier — cibles tactiles ≥ 48 px",
    ],
    [
      "src/components/pos/pin-manager-dialog.tsx",
      "PinPad",
      "modale PIN Manager — clavier PIN à grandes touches",
    ],
    [
      "src/app/(pos)/pos/page.tsx",
      "CartPanel",
      "panier — panneau accessible sans quitter l'écran de caisse",
    ],
    [
      "src/app/(pos)/pos/page.tsx",
      "CartBottomSheet",
      "panier — Bottom Sheet mobile (geste de vente à une main)",
    ],
  ];

  for (const [file, guarantee, description] of structuralRequirements) {
    const code = readFileSync(resolve(ROOT, file), "utf8");

    if (!code.includes(guarantee)) {
      failures.push({
        kind: "structure « une main » absente",
        detail: `${file} — ${description} : « ${guarantee} » a disparu`,
      });
    }
  }

  /*
   * Contrôle 5 — la **densité compacte** ne peut pas servir une cible
   * tactile (`CDC v2.32` § 4.3, n° 8 ; `UI-07`, `NFR-07`).
   *
   * Le mode `compact` fixe `--row-height` à **36 px** : il est réservé aux
   * lignes de tableau et aux lignes de liste **non interactives**. Le garde-fou
   * est **statique** : il ne peut pas exécuter le CSS, il vérifie donc que
   *
   * - la densité **confortable** conserve **48 px** (le geste de caisse) ;
   * - la densité **compacte** vaut **moins de 48 px** (sinon la distinction
   *   disparaît) ;
   * - **aucune** cible interactive d'une région compacte ne prend sa hauteur
   *   dans la hauteur de ligne (`h-row` / `min-h-row`) ;
   * - **aucune** cible interactive d'une région compacte ne repose sur la
   *   seule hauteur de ligne : elle doit porter sa **propre** garantie de
   *   48 px (`min-h-touch` ou hauteur explicite ≥ 48 px).
   */
  const comfortableRowHeightPx = readRowHeight(css, "comfortable");
  const compactRowHeightPx = readRowHeight(css, "compact");

  if (comfortableRowHeightPx === null) {
    failures.push({
      kind: "densité confortable non déclarée",
      detail:
        'src/app/globals.css — le bloc « [data-density="comfortable"] » (jeton « --row-height ») est attendu',
    });
  } else if (comfortableRowHeightPx < TOUCH_SCALE_PX) {
    failures.push({
      kind: "densité confortable sous 48 px",
      detail: `src/app/globals.css — la hauteur de ligne confortable vaut ${String(comfortableRowHeightPx)} px (48 px attendus pour le geste de caisse)`,
    });
  }

  if (compactRowHeightPx === null) {
    failures.push({
      kind: "densité compacte non déclarée",
      detail:
        'src/app/globals.css — le bloc « [data-density="compact"] » (jeton « --row-height ») est attendu',
    });
  } else if (compactRowHeightPx >= TOUCH_SCALE_PX) {
    failures.push({
      kind: "densité compacte indistinguable",
      detail: `src/app/globals.css — la hauteur de ligne compacte vaut ${String(compactRowHeightPx)} px : elle doit rester inférieure à 48 px pour que la densité compacte reste distinguishable de la densité confortable`,
    });
  }

  let compactRegions = 0;
  let compactTargets = 0;

  for (const directory of DENSITY_DIRECTORIES) {
    for (const file of collectComponentFiles(resolve(ROOT, directory))) {
      const code = readFileSync(file, "utf8");
      const masked = maskLiterals(code);
      const regions = findDensityRegions(code, masked, "compact");

      compactRegions += regions.length;

      if (regions.length === 0) {
        continue;
      }

      for (const target of extractTouchTargets(file, typeScale)) {
        if (!target.insideCompactDensity) {
          continue;
        }

        if (target.notATarget || target.dynamicClass || target.isCheckbox) {
          continue;
        }

        compactTargets += 1;

        if (
          target.heightFromRow &&
          !target.classes.includes("min-h-touch") &&
          !GUARANTEED_PRIMITIVES.has(target.tag)
        ) {
          failures.push({
            kind: "cible tactile servie par la densité compacte",
            detail:
              `${target.file}:${String(target.line)} — <${target.tag}> prend sa hauteur dans la hauteur de ligne compacte (${String(compactRowHeightPx ?? 36)} px < 48 px)`,
            file: target.file,
            line: target.line,
          });
          continue;
        }

        const guaranteed =
          GUARANTEED_PRIMITIVES.has(target.tag) ||
          target.classes.includes("min-h-touch") ||
          (target.explicitMinHeightPx !== null &&
            target.explicitMinHeightPx >= TOUCH_SCALE_PX) ||
          (target.ownHeightPx !== null && target.ownHeightPx >= TOUCH_SCALE_PX);

        if (!guaranteed) {
          failures.push({
            kind: "cible tactile servie par la densité compacte",
            detail:
              `${target.file}:${String(target.line)} — <${target.tag}> est dans une région « data-density=\\"compact\\" » sans garantie propre de 48 px`,
            file: target.file,
            line: target.line,
          });
        }
      }
    }
  }

  console.log("quality:a11y — garde-fou d'accessibilité tactile");
  console.log(
    `  Écrans critiques      : ${String(CRITICAL_DIRECTORIES.length)} répertoires · ${String(targets.length)} cibles interactives relevées`,
  );

  for (const [file, label] of CRITICAL_SCREENS) {
    const scope = targets.filter((target) => target.file === file);
    const scopeFailures = failures.filter(
      (failure) => failure.file === file,
    ).length;

    console.log(
      `    ${label.padEnd(46)} ${String(scope.length).padStart(3)} cibles · ${String(scopeFailures)} anomalie(s)`,
    );
  }

  console.log(
    `  Cibles conformes      : ${String(compliant)} · non-cibles / exemptées : ${String(exempt)} · réserves de largeur : 0 (largeur non garantie = anomalie bloquante)`,
  );

  /*
   * La modale de ligne est **relevée** comme un écran à part entière : ses
   * **12** cibles sont annoncées avec leur composition, pour qu'une cible
   * disparue ou non mesurée soit **visible** dans la sortie.
   */
  const modalComposition = LINE_MODAL_MIN_COMPOSITION.map(
    ([tag]) =>
      `${String(modalTargets.filter((target) => target.tag === tag).length)} ${tag}`,
  ).join(" · ");

  console.log(
    `  Modale de ligne      : ${String(modalTargets.length)} cible(s) · ${String(modalStats.compliant)} conforme(s) · ${String(modalStats.exempt)} exemptée(s) · ${String(modalFailures)} anomalie(s) · composition ${modalComposition}`,
  );

  /*
   * Le **delta** de couverture est rapporté : la référence « avant »
   * (hors-ligne non mesuré) est **informatrice**, seul le relevé courant est
   * opposable.
   */
  const coverageLines: string[] = [];

  for (const [directory, label] of COVERAGE_DEPOSITS) {
    const scope = targets.filter((target) =>
      target.file.startsWith(`${directory}/`),
    );

    coverageLines.push(
      `${label} : ${String(scope.length)} cible(s) mesurée(s)`,
    );
  }

  const targetDelta = targets.length - BASELINE_TARGET_COUNT;
  const compliantDelta = compliant - BASELINE_COMPLIANT_COUNT;

  console.log(
    `  Couverture (delta)    : ${targetDelta >= 0 ? "+" : ""}${String(targetDelta)} cibles (${String(BASELINE_TARGET_COUNT)} → ${String(targets.length)}) · ${compliantDelta >= 0 ? "+" : ""}${String(compliantDelta)} conformes (${String(BASELINE_COMPLIANT_COUNT)} → ${String(compliant)})`,
  );

  for (const line of coverageLines) {
    console.log(`    ${line}`);
  }

  console.log(
    `  Contrastes mesurés    : ${String(contrastChecked)} couples (${themes.map(([themeName]) => `${themeName} ${String(contrastCounts.get(themeName) ?? 0)}`).join(" · ")})`,
  );

  for (const [themeName, parts] of contrastLines) {
    console.log(`    thème ${themeName.padEnd(8)} ${parts.join(" · ")}`);
  }
  console.log(
    `  Primitives contrôlées : ${String(primitives.length)} (garantie ≥ ${String(TOUCH_SCALE_PX)} px)`,
  );
  console.log(
    `  Hauteurs de ligne     : ${String(resolvedLineHeights)} / ${String(targets.length)} cibles · rôles « type-* » et tailles arbitraires résolus`,
  );
  console.log(
    `  Densité compacte      : ${String(compactRegions)} région(s) compacte(s) · ${String(compactTargets)} cible(s) tactile(s) contrôlée(s) · hauteur de ligne ${String(compactRowHeightPx ?? 36)} px (confortable ${String(comfortableRowHeightPx ?? 48)} px)`,
  );

  if (failures.length > 0) {
    console.error(`quality:a11y — ÉCHEC : ${String(failures.length)} anomalie(s) :`);

    for (const failure of failures) {
      console.error(`  [${failure.kind}] ${failure.detail}`);
    }

    process.exitCode = 1;
    return;
  }

  console.log(
    "quality:a11y — 0 anomalie : cibles ≥ 48 px en hauteur comme en largeur, contrastes AA, structure « une main » préservée, densité compacte exclue des cibles tactiles, modale de ligne relevée et conforme.",
  );
}

main();
