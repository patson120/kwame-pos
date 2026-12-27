/**
 * Géométrie du **chrome fixe** de l'écran `/pos` sur mobile — `UI-07`,
 * `FCT-301`, `FCT-306`, `FCT-401`, `NFR-07`.
 *
 * ## Pourquoi ce module existe
 *
 * L'écran `/pos` empile, du bas vers le haut, **trois** couches fixes :
 *
 * | Couche | Dépôt | Hauteur | Position (du bas) |
 * | :--- | :--- | ---: | :--- |
 * | barre basse de navigation | `p1-socle` (`shell/bottom-nav.tsx`) | 68 px | 0 → 68 px |
 * | bouton « PAYER » | `p3-caisse` (`payment-modal.tsx`) | 56 px | 68 → 124 px |
 * | feuille basse du panier **repliée** | `p3-caisse` (`cart-bottom-sheet.tsx`) | 80 px | 132 → 212 px |
 *
 * Le bouton « PAYER » est donc **posé sur la barre basse de navigation**, et
 * la feuille basse du panier **au-dessus** de lui : dans cet ordre, le bouton
 * n'est **jamais** masqué par la feuille, ni par son voile, et il reste à
 * portée de pouce (`NFR-07`). La feuille basse conserve son comportement :
 * badge du total, glissement pour fermer, `Échap` (`FCT-306`, `UI-07`).
 *
 * ## La hauteur du bouton « PAYER » est **dense sur mobile**
 *
 * Le bouton « PAYER » mesure **56 px** en dessous de 768 px (`h-14`) et
 * **64 px** au-delà (`md:h-16`) : sa cible tactile reste **très** au-dessus
 * de 48 px (`UI-07`), mais le chrome fixe rend **8 px de plus** à la grille
 * sur un écran de 360 px. La géométrie ci-dessous est donc **mobile**
 * (c'est le format qui porte le chrome fixe) : la feuille basse est posée à
 * **132 px** du bas, soit 8 px au-dessus du bouton.
 *
 * Le shell ne réserve que **112 px** (`pb-28`) : le bas de l'écran `/pos`
 * (pagination, dernière rangée de produits) passait **sous** la feuille basse
 * repliée. Ce module est la **source de vérité unique** de cette géométrie :
 * il est lu par l'écran, par le bouton « PAYER », par la feuille basse et par
 * la preuve de non-régression
 * (`src/lib/__tests__/pos-mobile-responsive.test.ts`).
 *
 * ## Les valeurs sont **statiques**
 *
 * Les hauteurs sont celles du design system livré (barre basse : `min-h-touch`
 * + `pt-1` ; feuille repliée : `5rem` visibles ; bouton : `h-14` sous
 * 768 px). Elles ne dépendent d'aucune media query **à l'intérieur** d'un
 * même format : la même valeur vaut sur mobile et sur tablette. La seule
 * partie variable est la **safe-area** du système, traitée par
 * `env(safe-area-inset-bottom, 0px)` dans les classes utilitaires.
 *
 * Le format **tablette** (`≥ 768 px`) est le seul à différer : la barre basse
 * de navigation disparaît, le bouton « PAYER » reprend ses 64 px
 * (`md:h-16`) et la feuille basse se repose à `4.5rem` du bas.
 *
 * @example
 * POS_FIXED_CHROME_HEIGHT_PX; // 212 — chrome fixe mobile
 * POS_CONTENT_RESERVE_PX; // 232 — réserve totale (shell + écran)
 * POS_SCREEN_RESERVE_PX; // 120 — réserve propre à l'écran (= 7.5rem)
 */

/** Encombrement retenu pour la barre basse de navigation (`UI-07`). */
export const POS_BOTTOM_NAV_HEIGHT_PX = 68;

/** Hauteur du bouton « PAYER » sur mobile (`h-14`). */
export const POS_PAYER_BUTTON_HEIGHT_PX = 56;

/**
 * Décalage du bord inférieur du bouton « PAYER » par rapport au bas de la
 * fenêtre : il est posé **juste au-dessus** de la barre basse de navigation.
 */
export const POS_PAYER_BOTTOM_OFFSET_PX = POS_BOTTOM_NAV_HEIGHT_PX;

/**
 * Hauteur **visible** de la feuille basse du panier lorsqu'elle est repliée
 * (`translate-y-[calc(100%_-_5rem)]` → `5rem` restent à l'écran).
 */
export const POS_CART_SHEET_COLLAPSED_HEIGHT_PX = 80;

/**
 * Décalage du bord inférieur de la feuille basse du panier : elle est posée
 * **au-dessus** du bouton « PAYER », avec 8 px de respiration.
 */
export const POS_CART_SHEET_BOTTOM_OFFSET_PX =
  POS_PAYER_BOTTOM_OFFSET_PX + POS_PAYER_BUTTON_HEIGHT_PX + 8;

/**
 * Hauteur totale du **chrome fixe** de l'écran `/pos` sur mobile : barre basse
 * de navigation + bouton « PAYER » + feuille basse du panier repliée.
 *
 * C'est le seuil que la **réserve de défilement** de l'écran doit couvrir :
 * en dessous, le dernier contenu de `/pos` passe sous la feuille basse.
 */
export const POS_FIXED_CHROME_HEIGHT_PX =
  POS_CART_SHEET_BOTTOM_OFFSET_PX + POS_CART_SHEET_COLLAPSED_HEIGHT_PX;

/** Marge de sécurité entre le chrome fixe et le dernier contenu de l'écran. */
export const POS_CONTENT_GAP_PX = 20;

/**
 * Réserve de défilement **totale** du contenu de l'écran `/pos` sur mobile :
 * le chrome fixe **plus** la marge de sécurité.
 *
 * C'est la valeur que l'écran doit garantir **au total** (réserve du shell
 * comprise).
 */
export const POS_CONTENT_RESERVE_PX =
  POS_FIXED_CHROME_HEIGHT_PX + POS_CONTENT_GAP_PX;

/**
 * Réserve de défilement déjà apportée par le **shell** sur mobile
 * (`<main className="… pb-28 …">` → `7rem` = 112 px).
 *
 * Le shell appartient au dépôt `p1-socle` : l'écran `/pos` ne peut pas le
 * modifier, il **complète** donc la réserve dans son propre gabarit.
 */
export const POS_SHELL_RESERVE_PX = 112;

/**
 * Réserve de défilement **propre à l'écran** `/pos` sur mobile : elle complète
 * la réserve du shell pour couvrir le chrome fixe.
 *
 * 232 px (réserve totale) − 112 px (réserve du shell) = **120 px**, soit
 * exactement les `7.5rem` portés par {@link POS_SCREEN_RESERVE_CLASS}.
 */
export const POS_SCREEN_RESERVE_PX =
  POS_CONTENT_RESERVE_PX - POS_SHELL_RESERVE_PX;

/**
 * Classe de **réserve de défilement** portée par l'écran `/pos`.
 *
 * - mobile (`< 768 px`) : `7.5rem` (120 px) + safe-area, à quoi s'ajoute les
 *   112 px du shell → 232 px, pour un chrome fixe de 212 px ;
 * - tablette (`≥ 768 px`) : `12.5rem` (200 px) + safe-area, à quoi s'ajoutent
 *   les 32 px (`md:pb-8`) du shell → 232 px ;
 * - desktop (`≥ 1024 px`) : aucune réserve propre — il n'y a plus de chrome
 *   fixe (ni barre basse, ni feuille basse) et le bouton « PAYER » revient
 *   dans le flux.
 */
export const POS_SCREEN_RESERVE_CLASS =
  "pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] md:pb-[calc(12.5rem+env(safe-area-inset-bottom,0px))] lg:pb-0";

/**
 * Classe du **dock** du bouton « PAYER ».
 *
 * - mobile : le bouton est **fixe**, à `4.25rem` (68 px) du bas — donc juste
 *   au-dessus de la barre basse de navigation — et son plan (`z-[45]`) est
 *   **au-dessus** de celui de la feuille basse (`z-40`) : le bouton reste
 *   visible et actionnable, même lorsque le panier est ouvert ;
 * - tablette (`≥ 768 px`) : la barre basse de navigation disparaît, le bouton
 *   se pose donc au bas de l'écran ;
 * - desktop (`≥ 1024 px`) : le bouton retrouve son comportement **collant**
 *   (`sticky bottom-6`), dans le flux de l'écran.
 */
export const POS_PAYER_DOCK_CLASS =
  "fixed inset-x-0 z-[45] px-4 sm:px-6 bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:bottom-[env(safe-area-inset-bottom,0px)] lg:sticky lg:inset-auto lg:bottom-6 lg:px-0";

/**
 * Classe de **position basse** de la feuille basse du panier.
 *
 * - mobile : la feuille est posée à `8.25rem` (132 px) du bas, donc
 *   **au-dessus** du bouton « PAYER » (68 → 124 px) ;
 * - tablette (`≥ 768 px`) : la barre basse de navigation a disparu, la feuille
 *   se pose donc à `4.5rem` (72 px) du bas, au-dessus du bouton.
 */
export const POS_CART_SHEET_BOTTOM_CLASS =
  "bottom-[calc(8.25rem+env(safe-area-inset-bottom,0px))] md:bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))]";
