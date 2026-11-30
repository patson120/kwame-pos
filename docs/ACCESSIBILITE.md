# 👆 ACCESSIBILITÉ TACTILE — KWAMÉ POS SUPER-APP

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Accessibilité tactile des écrans critiques du geste de vente |
| **Sous-lot** | `P6.2` — Durcissement anti-fraude, performance mesurée, accessibilité tactile |
| **Livrable CDC** | **6.5** — Accessibilité tactile (`NFR-07`, `UI-07`) |
| **Date de recette** | 2026-11-27 |
| **Recetteur** | Agent `p6-recette` |
| **Garde-fou** | `npm run quality:a11y` → `scripts/check-a11y.ts` |
| **Mise à jour** | sous-lot **`P7.3`** — *ergonomie tactile : la largeur garantie comme la hauteur*. Les **3** réserves de largeur (`AN-P6.2-8`) sont **levées** (`min-w-touch` sur les deux pastilles de catégorie, classe `min-w-0` retirée du bouton de coupure rapide) et la **règle** devient **bloquante** : une largeur non garantie est désormais une **anomalie** du garde-fou (sortie **1**), et non une réserve. Compteurs **re-mesurés** : **280** cibles conformes, **0** réserve de largeur (§ 2, § 6, § 7.1). |

---

## 1. Méthode — ce qui est **mesuré**, ce qui est **lu**

| Propriété | Méthode | Source |
| :--- | :--- | :--- |
| **Cibles tactiles** | extraction **statique** des éléments interactifs du JSX livré (balises HTML interactives + primitives du design system), puis **calcul** de la taille garantie à partir de l'**échelle Tailwind déclarée** (`touch` = 3rem = 48 px, `n` = n × 4 px, `[Nrem]` = N × 16 px, `[Npx]` = N px) — en **hauteur comme en largeur** | `src/components/**` |
| **Primitives** | la garantie de 48 px est **contrôlée à la source** : `Button`, `Input`, `SelectTrigger`, `Dialog`, `PinPad` doivent porter leur classe tactile | `src/components/ui/**` |
| **Largeur garantie** | une cible interactive doit **garantir** 48 px de largeur : par `min-w-…` ≥ 48 px, par `w-…` ≥ 48 px, par largeur fluide, ou par héritage d'une primitive. Une classe `min-w-0` / `min-w-px` **annule** la garantie : c'est une **anomalie**, pas une réserve | `src/components/**` |
| **Contrastes** | formule **WCAG 2.1** (luminance relative) sur les jetons **réellement servis** par `src/app/globals.css`, dans les **deux** thèmes (clair et OLED) | `src/app/globals.css` |
| **Échelle tactile** | lue dans `tailwind.config.ts` (`spacing`, `minHeight`, `minWidth` → `touch`) : le garde-fou mesure l'échelle **livrée**, pas une valeur supposée | `tailwind.config.ts` |
| **Usage « une main »** | **séparé** : ce que la conception **garantit** (structurel, vérifiable) vs ce qui relève de l'**ergonomie humaine** (non mesurable ici) | § 4 |

> Le garde-fou ne **simule** rien : il relit le code livré et le recalcule.

---

## 2. Résumé

| Mesure | Valeur |
| :--- | ---: |
| Répertoires d'écrans critiques contrôlés | **5** |
| Écrans critiques du geste de vente couverts | **23** |
| Cibles interactives relevées | **284** |
| Cibles **conformes** (≥ 48 px garantis, en hauteur comme en largeur) | **280** |
| Cibles **non-cibles / exemptées** (champ caché, classe dynamique, case à cocher dont la cible est le `<label>`) | **4** |
| **Réserves de largeur** | **0** — une largeur non garantie est désormais une **anomalie bloquante** (sortie **1**), pas une réserve |
| **Cibles < 48 px** (hauteur ou largeur) | **0** |
| Couples texte/fond mesurés | **22** (2 thèmes × 11 paires) |
| Couples sous **AA** | **0** |

**Répartition exacte : 0 ❌** (aucune cible sous 48 px — en hauteur comme en
largeur —, aucun contraste sous AA).

> **Compteurs re-mesurés le 2026-11-30** (sous-lot `P6.4`, après arbitrage de
> l'architecte) : `npm run quality:a11y` mesure **284** cibles relevées et
> **277** conformes, là où ce dossier annonçait **283** / **276**. *Ce relevé est
> **daté** : les compteurs du jour sont ceux du **§ 2** — **280** conformes et
> **0** réserve depuis `P7.3`.* L'écart de
> **+1** cible porte sur le seul panneau `customer-debts-panel.tsx`
> (**3 → 4** cibles) : le bouton « Fiche client » y a été ajouté par
> `P6.2 bis` (commit `9f2656e`) ; `P6.3` (commit `62fa238`) n'a modifié qu'une
> ré-exportation inutilisée (`ui/dialog.tsx`, `ui/select.tsx`), **aucun**
> élément interactif ; `P7.1`/`P7.2` n'en ont pas ajouté non plus (le
> passe-plat client supprimé par `P7.2` ne portait **aucun** élément
> interactif). **Les verdicts sont inchangés** : **0** cible sous 48 px,
> **22/22** couples de contraste ≥ AA, structure « une main » préservée — les
> **3** réserves de largeur **de cette date** ont été **levées** par `P7.3`
> (relevé du jour ci-après). Seuls les **compteurs** ont été mis à jour ; aucune
> mesure, aucun écart et aucune conclusion de ce dossier n'ont été modifiés.
>
> **Compteurs re-mesurés le 2026-11-30** (sous-lot **`P7.3`**, après la
> correction de la largeur) : `npm run quality:a11y` mesure **284** cibles
> relevées, **280** conformes, **4** exemptées et **0** réserve de largeur.
> L'écart de **+3** conformes porte sur les **3** cibles de l'ancienne § 6
> (les **2** pastilles de catégorie et le bouton de coupure rapide) : la
> **largeur** y est désormais **garantie** (`min-w-touch`), donc la cible
> est comptée conforme au lieu d'être une réserve. Les **verdicts** sont
> inchangés : **0** cible sous 48 px en hauteur comme en largeur, **22/22**
> couples de contraste ≥ AA, structure « une main » préservée ; aucun
> verdict de critère d'acceptation ni d'exigence n'est modifié (§ 8).

---

## 3. Écrans critiques du geste de vente

| Écran / Fichier | Cibles < 48 px | Contrastes AA | Une main | Statut |
| :--- | :--- | :--- | :--- | :---: |
| `/pos` — terminal (recherche, scan) · `src/components/pos/pos-terminal.tsx` | **liste vide** (4 cibles) | thème clair + OLED, tous les couples ≥ AA | barre basse, champ de recherche en pleine largeur | ✅ |
| `/pos` — vignette produit · `src/components/pos/product-tile.tsx` | **liste vide** (1 cible) | idem | vignette `min-h-touch`, grille en colonnes | ✅ |
| `/pos` — filtre catégorie · `src/components/pos/category-filter.tsx` | **liste vide** (2 cibles) | idem | pastilles `min-h-touch` **et** `min-w-touch` (hauteur **et** largeur garanties à 48 px), défilement horizontal | ✅ |
| panier — panneau (bureau) · `src/components/pos/cart-panel.tsx` | **liste vide** (3 cibles) | idem | panneau latéral, actions à droite | ✅ |
| panier — Bottom Sheet (mobile) · `src/components/pos/cart-bottom-sheet.tsx` | **liste vide** (1 cible) | idem | feuille basse `h-[75vh]`, ouverte **sans quitter** `/pos` | ✅ |
| panier — ligne de panier · `src/components/pos/cart-line-item.tsx` | **liste vide** (2 cibles) | idem | ligne `min-h-touch`, popover de ligne | ✅ |
| `/pos` — barre d'actions ticket · `src/components/pos/ticket-actions-bar.tsx` | **liste vide** (2 cibles) | idem | actions regroupées en bas | ✅ |
| `/pos` — modale d'encaissement · `src/components/pos/payment-modal.tsx` | **liste vide** (2 cibles) | idem | modale **superposée**, ne quitte pas la caisse | ✅ |
| `/pos` — modale PIN Manager · `src/components/pos/pin-manager-dialog.tsx` | **liste vide** (4 cibles) | idem | modale **superposée** (`SEC-02`), clavier PIN à **80 px** | ✅ |
| `/pos/refunds` — remboursement · `src/components/pos/refund-manager.tsx` | **liste vide** (8 cibles) | idem | motif obligatoire, validation par le PIN Manager | ✅ |
| `/pos/shift` — ouverture de caisse · `src/components/pos/shift-opening-form.tsx` | **liste vide** (3 cibles) | idem | saisie et fond de caisse en pleine largeur | ✅ |
| `/pos/shift` — Pay-In / Pay-Out · `src/components/pos/cash-movement-panel.tsx` | **liste vide** (5 cibles) | idem | motif obligatoire, montants rapides | ✅ |
| `/pos/shift` — clôture à l'aveugle · `src/components/pos/blind-close-form.tsx` | **liste vide** (3 cibles) | idem | **blind close** : ni montant attendu ni écart affichés | ✅ |
| `/inventory` — catalogue · `src/components/inventory/inventory-manager.tsx` | **liste vide** (1 cible) | idem | grille de vignettes | ✅ |
| `/inventory` — fiche produit · `src/components/inventory/product-card.tsx` | **liste vide** (3 cibles) | idem | actions de la fiche | ✅ |
| `/inventory` — inventaire physique · `src/components/inventory/stocktake-panel.tsx` | **liste vide** (6 cibles) | idem | comptage et motif | ✅ |
| `/inventory` — sortie par perte · `src/components/inventory/loss-panel.tsx` | **liste vide** (7 cibles) | idem | motif et type de perte | ✅ |
| `/inventory` — réception de lot · `src/components/inventory/batch-receipt-panel.tsx` | **liste vide** (8 cibles) | idem | quantité, numéro de lot, péremption | ✅ |
| `/inventory` — décomposition de carton · `src/components/inventory/pack-breakdown-panel.tsx` | **liste vide** (1 cible) | idem | quantité et motif | ✅ |
| `/customers` — carnet clients · `src/components/customers/customers-manager.tsx` | **liste vide** (7 cibles) | idem | liste, filtres, actions | ✅ |
| `/debts` — dettes clients · `src/components/customers/customer-debts-panel.tsx` | **liste vide** (4 cibles) | idem | tri de la liste, bouton « Fiche client », **bouton « Encaisser un remboursement »** (par dette non soldée) ; jauge du plafond consommé, relance WhatsApp | ✅ |
| barre basse (tous écrans) · `src/components/shell/bottom-nav.tsx` | **liste vide** (1 cible) | idem | navigation **au bas** de l'écran, `min-h-touch` | ✅ |
| barre latérale (bureau) · `src/components/shell/sidebar-nav.tsx` | **liste vide** (1 cible) | idem | navigation latérale, `min-h-touch` | ✅ |

> Les écrans `/debts` et `/customers` sont **entièrement conformes** : cibles
> tactiles **≥ 48 px** et contrastes **AA**. La réserve `AN-P6.2-3` (route
> `/debts` **sans page**, `GET /debts` → **404**) est **levée** par le
> sous-lot `P6.2 bis` : la page existe désormais — voir § 5.
>
> **Relevé de `/debts` re-mesuré le 2026-11-30 (sous-lot `P7.2`).** La ligne
> ci-dessus annonçait **3** cibles : la mesure du jour donne **4** — le
> sélecteur de tri (`SelectTrigger` + `SelectItem`), le bouton « Fiche
> client » et le **bouton « Encaisser un remboursement »** (un par dette non
> soldée), rendu **atteignable** depuis `/debts` par `P7.2` (il existait
> dans le panneau depuis `P6.2 bis`, mais l'écran ne l'injectait pas). Les
> **4** cibles sont des primitives du design system (`Button`,
> `SelectTrigger`) : garantie **≥ 48 px** héritée, **0** réserve de largeur,
> **0** cible sous 48 px. Les **compteurs globaux** sont **inchangés** par ce
> sous-lot (**284** relevées / **277** conformes à sa date) : seul le relevé de
> cet écran était périmé. *Les compteurs du jour sont ceux du **§ 2** —
> **280** conformes et **0** réserve depuis `P7.3`.*
>
> **Compteurs globaux au jour du sous-lot `P7.3`** : **284** relevées /
> **280** conformes — l'écart de **+3** vient de la correction de la largeur des
> **3** cibles de l'ancienne § 6 (voir § 6) ; les écrans `/debts` et
> `/customers` sont **inchangés** (**0** cible sous 48 px, **0** réserve de
> largeur).

---

## 4. Contrastes AA — mesures WCAG 2.1

Les **22** couples sont mesurés sur les jetons réellement servis, dans les
**deux** thèmes. Seuils : **4,5:1** pour le texte, **3:1** pour les composants
graphiques (WCAG 1.4.11).

| Couple | Thème clair | Thème OLED | Seuil | Statut |
| :--- | ---: | ---: | ---: | :---: |
| texte principal / fond | **16,01** | **18,25** | 4,5 | ✅ |
| texte de carte / carte | **17,72** | **17,02** | 4,5 | ✅ |
| texte de popover / popover | **17,72** | **16,58** | 4,5 | ✅ |
| texte sur bouton primaire | **5,56** | **10,04** | 4,5 | ✅ |
| texte sur secondaire | **12,48** | **13,66** | 4,5 | ✅ |
| texte atténué / fond atténué | **5,19** | **7,70** | 4,5 | ✅ |
| texte sur accent ambré | **8,70** | **8,97** | 4,5 | ✅ |
| texte sur bouton destructeur | **5,83** | **4,80** | 4,5 | ✅ |
| bordure / fond (composant) | **3,52** | **3,50** | 3,0 | ✅ |
| bordure de champ / fond (composant) | **3,27** | **3,78** | 3,0 | ✅ |
| anneau de focus / fond (composant) | **10,36** | **3,49** | 3,0 | ✅ |

**Aucun couple sous le seuil.** Le thème OLED (Mode ENEO, `UI-09`) est
**contrôlé au même niveau** que le thème clair.

---

## 5. « Utilisable à une main » — ce qui est **garanti**, ce qui relève de l'**ergonomie**

> `D6` : la conception **garantit** ce qui est structurel et vérifiable ;
> l'ergonomie réelle (pouce, posture, fatigue) relève de la **recette
> terrain**.

### 5.1 Ce que la conception **garantit** (vérifiable ici)

| Garantie | Preuve |
| :--- | :--- |
| **Cibles ≥ 48 px en hauteur comme en largeur** sur toute cible interactive livrée | `npm run quality:a11y` → **284** cibles relevées, **280** conformes, **0** sous 48 px, **0** réserve de largeur ; garde-fou `scripts/check-a11y.ts` |
| **Largeur ≥ 48 px garantie explicitement** sur les cibles du geste de caisse (pastilles de catégorie, coupures rapides) | `src/lib/__tests__/p73-tactile-width.test.ts` — **8/8** (`P73_HTTP_PROOF=1`) ; `min-w-touch` sur les **2** pastilles de catégorie, classe `min-w-0` **retirée** du bouton de coupure rapide (la primitive `Button` garde sa garantie) — sous-lot `P7.3` |
| **Échelle tactile déclarée** à 3rem = 48 px (`spacing`, `minHeight`, `minWidth`) | `tailwind.config.ts` — contrôlé par le garde-fou |
| **Navigation au bas** de l'écran (barre basse) sur mobile, cibles `min-h-touch` | `src/components/shell/bottom-nav.tsx` — contrôle structurel du garde-fou |
| **Panier en feuille basse** sur mobile : le panier s'ouvre **sans quitter** l'écran de caisse | `src/components/pos/cart-bottom-sheet.tsx` (`h-[75vh]`) — contrôle structurel du garde-fou |
| **Modale PIN Manager superposée** : le caissier **ne quitte jamais** l'écran de caisse (`SEC-02`) | `src/components/pos/pin-manager-dialog.tsx` — contrôle structurel du garde-fou |
| **Clavier PIN à grandes touches** (80 px de hauteur) | `src/components/ui/pin-pad.tsx` (`min-h-20`) — contrôle structurel du garde-fou |
| **Aucun geste obligatoire** : chaque geste a un **équivalent bouton** | swipe de ligne → bouton de suppression (`src/components/pos/cart-line-item.tsx`) et boutons de remise rapide 5 % / 10 % (`src/components/pos/cart-line-popover.tsx`) ; gestures de ticket → barre d'actions (`src/components/pos/ticket-actions-bar.tsx`) |
| **Contrastes AA** dans les deux thèmes | § 4 — **22/22** couples conformes |
| **Focus visible** au clavier (navigation au clavier) | `src/app/globals.css` — `:focus-visible` avec contour de 2 px |

### 5.2 Ce qui relève de l'**ergonomie humaine** (réserve)

| Point | Pourquoi ce n'est **pas** mesurable ici | Action de levée |
| :--- | :--- | :--- |
| **Portée du pouce** : les cibles situées en haut de l'écran sont-elles atteignables au pouce, l'appareil tenu d'une main ? | Aucune donnée anthropométrique n'est livrée par le CDC ; l'atteinte dépend de la taille de l'appareil, de la morphologie et de la posture de l'opérateur. | **Recette terrain** (`P6.1` — point de validation terrain) : faire caisse de 5 ventes sur un poste Android **5,5 pouces** tenu d'une main, puis chronométrer. |
| **Posture et fatigue** sur une journée de caisse | Aucune mesure automatique. | Recette terrain. |
| **Geste (swipe) en conditions réelles** : le geste est-il plus rapide et aussi sûr que le bouton équivalent ? | Le CDC retient « aucun geste obligatoire » — c'est **vérifié** ; la **supériorité** du geste est une question d'usage. | Recette terrain. |
| **60 FPS** et fluidité du rendu | Aucun navigateur piloté (cf. `docs/PERFORMANCE.md` § 4). | Recette terrain sur Android d'entrée de gamme. |

> La **largeur** des cibles du geste de caisse n'est **plus** une réserve
> d'ergonomie : elle est **garantie** par le design system (`min-w-touch`) et
> **contrôlée** par le garde-fou — voir § 6 et § 7.

---

## 6. Réserves de largeur — **0** (les **3** réserves sont **levées** par `P7.3`)

| # | Ancienne réserve | Fichier:ligne | Correction livrée (sous-lot `P7.3`) | Statut |
| :--- | :--- | :--- | :--- | :---: |
| `R-1` | Pastille « Toutes les catégories » — largeur portée par le **libellé** (non prouvable statiquement) | `src/components/pos/category-filter.tsx:71` | classe **`min-w-touch`** ajoutée : la largeur est **garantie** à 48 px (3rem), comme la hauteur (`min-h-touch`) | ✅ levée |
| `R-2` | Pastille de catégorie — idem `R-1` | `src/components/pos/category-filter.tsx:92` | classe **`min-w-touch`** ajoutée | ✅ levée |
| `R-3` | Dénominations rapides (Pay-In / Pay-Out) — l'appelant passait `min-w-0`, ce qui **annulait** la garantie `min-w-touch` de la primitive `Button` | `src/components/pos/quick-denominations.tsx:60` | classe **`min-w-0` retirée** : la cible conserve la garantie de la primitive | ✅ levée |

> **Réserves de largeur : 0.** La correction est **bornée à la largeur** :
> ni hauteur, ni design, ni libellé, ni mise en page n'ont bougé. Preuve :
> `src/lib/__tests__/p73-tactile-width.test.ts` (**8/8**, `P73_HTTP_PROOF=1`).
>
> **La règle est désormais applicable, donc durable** : le garde-fou
> `npm run quality:a11y` ne **consigne** plus une largeur non garantie — il
> **échoue** (voir § 7). Une régression de largeur est donc **bloquante** dès
> la prochaine exécution du garde-fou, et non plus un simple constat.

---

## 7. Le garde-fou — `npm run quality:a11y`

Le script `scripts/check-a11y.ts` échoue si l'accessibilité tactile
**régresse**. Il exécute **quatre** contrôles :

| # | Contrôle | Ce qui le fait échouer |
| :--- | :--- | :--- |
| 1 | **Échelle tactile et primitives** | l'échelle `touch` de `tailwind.config.ts` n'est plus à 3rem, ou une primitive du design system ne porte plus sa garantie |
| 2 | **Cibles tactiles livrées** | une cible interactive ne garantit **pas** 48 px en **hauteur comme en largeur** : dimension **explicite** sous 48 px, largeur **non garantie** (absence de `min-w-…`/`w-…` ≥ 48 px sur une cible non-primitive) ou largeur **annulée** par l'appelant (`min-w-0`) ; ou une primitive voit sa garantie **réduite** par l'appelant |
| 3 | **Contrastes AA** | un couple texte/fond descend sous 4,5:1 (texte) ou 3:1 (composant), dans l'un des deux thèmes |
| 4 | **Structure « une main »** | la barre basse, le Bottom Sheet du panier, le clavier PIN ou la modale PIN Manager disparaissent |

Sortie : un **résumé chiffré** (par écran, par couple de contraste) et un code
de sortie **0** (conforme) ou **1** (anomalie).

> **La largeur est bloquante** (sous-lot `P7.3`). Une largeur non garantie
> n'est plus une **réserve** — elle est une **anomalie** : le script sort en
> **1**. Seule **exception** conservée : un élément **à l'intérieur** d'une
> primitive du design system (`Button`, `Input`, `SelectTrigger`,
> `SelectItem`), qui garantit **les deux** dimensions, est compté conforme.

### 7.1 Les dents du garde-fou — mutations contrôlées

| Mutation | Régression introduite | Contrôle qui doit mordre | Exécution constatée |
| :--- | :--- | :--- | :--- |
| `M-A11Y-1` | L'**échelle tactile** déclarée passe de `3rem` à `2rem` (`tailwind.config.ts`) | Contrôle **1** — *échelle tactile hors 48 px* (+ **15** cibles sous 48 px) | `npm run quality:a11y` → **ÉCHEC**, 16 anomalies : `[échelle tactile hors 48 px] tailwind.config.ts — l'échelle « touch » vaut 32 px / 32 px / 32 px (48 px attendus)`, puis 15 `[cible tactile sous 48 px] … garantit une hauteur de 32 px` |
| `M-A11Y-2` | Le **contraste** du texte atténué du thème clair passe sous AA (`src/app/globals.css`, `--muted-foreground` 40 % → 88 %) | Contrôle **3** — *contraste sous AA* | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[contraste sous AA] clair — muted-foreground / muted = 1.13:1 (minimum 4.5:1)` |
| `M-A11Y-3` | La **largeur** n'est plus garantie sur une pastille de catégorie : `min-w-touch` est **retiré** de `src/components/pos/category-filter.tsx:78` | Contrôle **2** — *cible tactile sous 48 px* (largeur **absente**) | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[cible tactile sous 48 px] src/components/pos/category-filter.tsx:71 — <button> garantit une largeur de aucune` |
| `M-A11Y-4` | La garantie de largeur de la primitive est **annulée** : `min-w-0` est **rétabli** sur le bouton de coupure rapide (`src/components/pos/quick-denominations.tsx:63`) | Contrôle **2** — *cible tactile sous 48 px* (largeur **annulée**) | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[cible tactile sous 48 px] src/components/pos/quick-denominations.tsx:60 — <Button> annule sa garantie de largeur (classe « min-w-0 » de l'appelant)` |

**Retour à l'état conforme** : après retrait des quatre mutations,
`npm run quality:a11y` → **0 anomalie** (§ 9). Les mutations `M-A11Y-3` et
`M-A11Y-4` ont porté sur des fichiers de **production** : elles ont été
**retirées** et l'**état de l'arbre de travail a été vérifié** (`git status` :
`src/components/pos/category-filter.tsx` et
`src/components/pos/quick-denominations.tsx` portent **uniquement** les
modifications du sous-lot `P7.3`, inchangées).

> Ces deux mutations **prouvent** que la règle de largeur est **applicable** :
> avant le durcissement, elles ne faisaient **qu'au plus constater** une
> réserve (le contrôle restait **vert**). Elles font désormais **échouer** le
> garde-fou (**sortie 1**).

---

## 8. Anomalies et points à valider

| # | Anomalie | Gravité | Sous-lot / agent proposé | Correction minimale proposée |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P6.2-3` | La route **`/debts`** est déclarée dans la barre basse (`src/lib/shell/navigation.ts:171`) et dans la matrice de permissions (`src/server/auth/permissions.ts:103`), mais **aucune page** n'existe : `GET /debts` répond **404** (mesuré sur le serveur de production, session caissier authentifiée). L'entrée « Dettes » du geste de vente — une cible de **48 px**, conforme — **ne mène nulle part**. | **Moyenne** | `p1-socle` (navigation) / `p4-client` (page) | ✅ **Corrigée — sous-lot `P6.2 bis`** : `src/app/(admin)/debts/page.tsx` a été créée ; `GET /debts` répond **200** (mesuré par l'architecte sur le serveur de production, session `CASHIER`), l'écran rend la vue dettes (`FCT-703`) — liste triable 🟢🟡🔴, **jauge du plafond consommé**, relance WhatsApp, lien « Fiche client » ; **depuis `P7.2`**, l'**encaissement d'un remboursement** y est également proposé (bouton **≥ 48 px**, § 3) ; preuve `src/lib/__tests__/p62bis-http-proof.test.ts` (**6/6**, `P62BIS_HTTP_PROOF=1`). Les écrans `/debts` et `/customers` sont désormais **entièrement conformes** (§ 3). |
| `AN-P6.2-8` | Les **3** cibles de la § 6 ont une hauteur garantie mais une **largeur** non prouvable statiquement. | **Faible** | `p3-caisse` (composants de caisse) | ✅ **Corrigée — sous-lot `P7.3`** : classe **`min-w-touch`** (3rem = 48 px) ajoutée aux **2** pastilles de catégorie (`src/components/pos/category-filter.tsx:78` et `:100`) et classe **`min-w-0` retirée** du bouton de coupure rapide (`src/components/pos/quick-denominations.tsx:63`), qui conserve ainsi la garantie `min-w-touch` de la primitive `Button`. Les **3** réserves de largeur sont **supprimées** (**0** réserve, **280** cibles conformes) ; la correction est **bornée à la largeur** (ni hauteur, ni design, ni libellé, ni mise en page). Preuve : `src/lib/__tests__/p73-tactile-width.test.ts` (**8/8**, `P73_HTTP_PROOF=1`). **Le garde-fou est durci** : une largeur non garantie est désormais une **anomalie** (sortie **1**) et non une réserve — dents prouvées en § 7.1 (`M-A11Y-3`, `M-A11Y-4`). |
| `AN-P6.2-9` | Le **texte des liens en ligne** (par exemple « Retour » dans l'historique client) est **exempté** de la règle des 48 px : c'est l'exception « cible en ligne » de WCAG 2.5.8, mais elle **n'est pas** prouvée par le garde-fou (elle repose sur le style d=inline de l'élément). | **Faible** | `p4-client` / `p3-caisse` (composants concernés) | Si un lien en ligne devait devenir une action tactile, lui appliquer `min-h-touch min-w-touch`. **Aucune action requise** à ce stade : les liens en ligne sont des liens de navigation textuelle, pas des gestes de vente. |

**Aucune anomalie `❌`** : aucune cible tactile sous 48 px — en hauteur comme
en largeur —, aucun contraste sous AA.

---

## 9. État final

| Contrôle | Résultat |
| :--- | :--- |
| `npm run quality:a11y` | **0 anomalie** — 284 cibles relevées · 280 conformes · 4 exemptées · **0** réserve de largeur · 22 couples de contraste tous ≥ AA |
| Relevé de l'écran `/debts` | **4** cibles — sélecteur de tri, bouton « Fiche client », bouton « Encaisser un remboursement » (`P7.2`) — **0** sous 48 px, **0** réserve de largeur |
| Preuve `P7.3` | `src/lib/__tests__/p73-tactile-width.test.ts` — **8/8** (`P73_HTTP_PROOF=1`, serveur de production) |
| Contrôles structurels « une main » | barre basse ✅ · Bottom Sheet du panier ✅ · modale PIN Manager + clavier PIN 80 px ✅ · modale d'encaissement superposée ✅ |
| Mutations contrôlées | **4** introduites, **4** échecs constatés, **4** retirées |
| `git status --porcelain` | aucune mutation résiduelle (voir le rapport de livraison) |

> Les livrables voisins du sous-lot sont dans `docs/DURCISSEMENT.md` (6.3) et
> `docs/PERFORMANCE.md` (6.4). Le journal de recette des `16` critères
> (`docs/RECETTE.md`) et la matrice de couverture (`docs/COUVERTURE.md`)
> demeurent les livrables de `P6.1` : leurs verdicts **n'ont pas été modifiés**.
