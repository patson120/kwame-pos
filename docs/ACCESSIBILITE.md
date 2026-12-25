# 👆 ACCESSIBILITÉ TACTILE — KWAMÉ POS SUPER-APP

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Accessibilité tactile des écrans critiques du geste de vente |
| **Sous-lot** | `P6.2` — Durcissement anti-fraude, performance mesurée, accessibilité tactile |
| **Livrable CDC** | **6.5** — Accessibilité tactile (`NFR-07`, `UI-07`) |
| **Date de recette** | 2026-11-27 |
| **Recetteur** | Agent `p6-recette` |
| **Garde-fou** | `npm run quality:a11y` → `scripts/check-a11y.ts` |
| **Mise à jour** | **2026-12-25 — passe de recette `p6-recette`** (*couverture, garde-fou et compteurs*, sous-lot **`P13.6`**) : l'amendement **CDC `v2.33`** (« gestion des caisses — postes de travail », **appliqué et ratifié le 25/12/2026** par l'architecte) porte **5** exigences nouvelles (`FCT-206` → `FCT-210`) : le compteur global passe de **133** à **138** exigences (famille `FCT` **68 → 73**). Le garde-fou `npm run quality:coverage` (`scripts/check-coverage.ts`) est **durci** — reconnaissance de phase `P\d` → **`P\d{1,2}`** (**une phase peut porter deux chiffres** : `P13`) : *avant* « §16.9 détail : **133** » + anomalie « *5 exigences non énumérées dans le détail du §16.9* » ; *après* « §16.9 détail : **138** », anomalie **disparue** ; les **5** lignes sont **routées** dans `docs/COUVERTURE.md` § 18 (phase `P13`, `✅`, réserve `—`), dont l'écran `/admin/registers` — **déjà** relevé par écran (**11** cibles, **0** anomalie). **Le relevé d'accessibilité est inchangé** : **334** cibles relevées, **327** conformes, **48/48** couples ≥ AA (**24** par thème), **0** réserve de largeur, **0** cible tactile en densité compacte — **aucun** seuil n'est relâché. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : **2026-12-24 — passe de recette `p6-recette`** (*écran « Gérer les caisses »*, sous-lot **`P13.3`**) : le garde-fou `npm run quality:a11y` est **étendu** à la **console d'administration des caisses** (`src/components/admin/**`) — les **42** cibles de ce dépôt sont désormais **mesurées** et **conformes** (dont les **11** de l'écran `/admin/registers`, **relevées par écran**) ; le compteur passe de **292** à **334** cibles relevées (**288 → 327** conformes), **0** anomalie ; **1** contrôle **s'ajoute** (couverture par dépôt — `src/components/admin` entre dans `COVERAGE_DEPOSITS`) et **2** mutations contrôlées (`M-A11Y-21` · `M-A11Y-22`) prouvent la **strictesse** de l'extension (§ 7.8). **Aucun** verdict de critère ni d'exigence n'est modifié — les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌**, les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌**, et les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : **2026-12-21 — passe de recette `p6-recette`** (*parité hors-ligne / en ligne*, sous-lot **`P11.4`**) : le garde-fou `npm run quality:a11y` est **étendu** à la **couche hors-ligne** (`src/components/offline/**`) — les **10** cibles de cette couche sont désormais **mesurées** et **conformes** ; le compteur passe de **281** à **292** cibles relevées (**277 → 288** conformes), **0** anomalie ; **2** contrôles **s'ajoutent** (couverture par dépôt · focus visible global), **aucun** seuil n'est relâché, et **3** mutations contrôlées (`M-A11Y-12` · `M-A11Y-13` · `M-A11Y-14`) prouvent la **strictesse** de l'extension (§ 7.5). **Aucun** verdict de critère ni d'exigence n'est modifié — les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌**, les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌**, et les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : **2026-12-21 — passe de recette `p6-recette`** (*correction des deux paires de contraste* — garde-fou étendu, **40** couples) : les **deux** couples sous le seuil sont **corrigés** par l'architecte — le jeton OLED `--border` (`240 5% 42%` → **`240 5% 48%`**) et le **nouveau rôle** `--destructive-text` (texte rouge d'erreur **sur** le fond discret rouge) ; le garde-fou `npm run quality:a11y` **mesure désormais** ces **2** couples dans les **deux** thèmes — **20** paires par thème, **40** mesures (**0** anomalie) — et **rapporte le delta** (avant / après) ; l'écart **`AN-P10.4-1`** est **corrigé** (§ 8) ; le **sens de l'erreur** est **intact** dans les **26** fichiers échangés (fond, bordure, `role="alert"`, `aria-live` — vérifié). **Aucun** verdict de critère ni d'exigence n'est modifié — les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌**, les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌**, et les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : sous-lot **`P10.5`** — *documentation & clôture de la phase 10* (passe documentaire, **2026-12-20**) : **compteurs re-mesurés** et **l'écart de compteur des cibles tactiles localisé fichier par fichier** (§ 2.1 — `284 → 281`, causes : sélecteur d'état de stock **4 → 3** pastilles · tri des dettes **5** options de `<Select>` → **5** pastilles · restructuration du carnet clients ; **garantie 48 px intacte, 0 anomalie**) ; **couche de garantie** du garde-fou décrite en § 7.3 (**36** paires de contraste · **6** rôles typographiques · densité compacte · héritage de garantie corrigé) ; **9** régions compactes (correction du **8** du § 2) ; § 5.1 recalé sur **281 / 277** et **36/36**. **Aucun** verdict de critère ni d'exigence n'est modifié — les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌**, les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌**, et les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : sous-lot **`P10.4`** — *non-régression & accessibilité de la phase 10 (design system « claymorphic modernisé »)*. Le garde-fou est **étendu** (jamais relâché) : **18** paires de contraste **par thème** (**36** mesures, contre **22**), **résolution de la hauteur de ligne** par les **rôles `type-*`** et les **tailles arbitraires** (`text-[15px]`), **contrôle de la densité compacte** (36 px, jamais sur une cible tactile) et **comptage de profondeur** des primitives (la garantie de 48 px n'est plus héritée par erreur). Compteurs **re-mesurés** : **281** cibles relevées · **277** conformes · **36/36** couples ≥ AA (§ 2, § 4, § 7, § 9). La mise à jour précédente (`P7.3`) avait rendu la **largeur** bloquante. |

---

## 1. Méthode — ce qui est **mesuré**, ce qui est **lu**

| Propriété | Méthode | Source |
| :--- | :--- | :--- |
| **Cibles tactiles** | extraction **statique** des éléments interactifs du JSX livré (balises HTML interactives + primitives du design system), puis **calcul** de la taille garantie à partir de l'**échelle Tailwind déclarée** (`touch` = 3rem = 48 px, `n` = n × 4 px, `[Nrem]` = N × 16 px, `[Npx]` = N px) — en **hauteur comme en largeur** | `src/components/**` |
| **Primitives** | la garantie de 48 px est **contrôlée à la source** : `Button`, `Input`, `SelectTrigger`, `Dialog`, `PinPad` doivent porter leur classe tactile ; l'**héritage** de cette garantie est déterminé par un **comptage de profondeur** des balises (`P10.4`) : une balise **auto-fermante** (`<Button … />`) n'ouvre **pas** de primitive | `src/components/ui/**` |
| **Largeur garantie** | une cible interactive doit **garantir** 48 px de largeur : par `min-w-…` ≥ 48 px, par `w-…` ≥ 48 px, par largeur fluide, ou par héritage d'une primitive. Une classe `min-w-0` / `min-w-px` **annule** la garantie : c'est une **anomalie**, pas une réserve | `src/components/**` |
| **Contrastes** | formule **WCAG 2.1** (luminance relative) sur les jetons **réellement servis** par `src/app/globals.css`, dans les **deux** thèmes (clair et OLED) — **20 paires par thème** (`P10.4`, étendue le **2026-12-21**) | `src/app/globals.css` |
| **Hauteur de ligne** | la hauteur d'un champ multi-lignes est **calculée** (`rows` × hauteur de ligne + padding) : la hauteur de ligne est résolue depuis l'**interligne explicite** (`leading-*`), la **taille arbitraire** (`text-[15px]`), l'**échelle Tailwind** (`text-xs` … `text-4xl`) ou le **rôle typographique** du design system (`type-body` → `--leading-body`), lus dans `src/app/globals.css` (`P10.4`) | `src/app/globals.css` |
| **Densité** | la hauteur de ligne **compacte** (36 px) et la **confortable** (48 px) sont lues dans la feuille de style ; **aucune** cible tactile ne peut être servie par une ligne compacte (`P10.4`) | `src/app/globals.css` |
| **Échelle tactile** | lue dans `tailwind.config.ts` (`spacing`, `minHeight`, `minWidth` → `touch`) : le garde-fou mesure l'échelle **livrée**, pas une valeur supposée | `tailwind.config.ts` |
| **Usage « une main »** | **séparé** : ce que la conception **garantit** (structurel, vérifiable) vs ce qui relève de l'**ergonomie humaine** (non mesurable ici) | § 4 |

> Le garde-fou ne **simule** rien : il relit le code livré et le recalcule.

---

## 2. Résumé

| Mesure | Valeur |
| :--- | ---: |
| Répertoires d'écrans critiques contrôlés | **7** (`src/components/offline` est entré dans le périmètre le **2026-12-21** · `src/components/admin` le **2026-12-24**, sous-lot `P13.3`) |
| Écrans critiques du geste de vente couverts | **24** (+ **7** écrans hors-ligne relevés par écran + la **modale de ligne**, relevée par écran le **2026-12-22**) · **+ 7** écrans d'administration relevés par écran le **2026-12-24** (`P13.3`, dont `/admin/registers`) |
| Cibles interactives relevées | **334** (**292 → 334** : les **42** cibles de `src/components/admin/**` entrent dans le périmètre le **2026-12-24**) |
| Cibles **conformes** (≥ 48 px garantis, en hauteur comme en largeur) | **327** (**288 → 327**) |
| Cibles **non-cibles / exemptées** (champ caché, classe dynamique, case à cocher dont la cible est le `<label>`) | **7** |
| **Réserves de largeur** | **0** — une largeur non garantie est une **anomalie bloquante** (sortie **1**), pas une réserve |
| **Cibles < 48 px** (hauteur ou largeur) | **0** |
| **Modale de ligne** (rendue dans un **portail**) | **12** cibles · **12** conformes · **0** exemptée · **0** anomalie — composition **9** `Button` · **2** `Input` · **1** `textarea` — **centrée** et **modale** (`P12.4`) |
| Couples texte/fond mesurés | **48** (2 thèmes × **24** paires) |
| Couples sous **AA** | **0** |
| Régions de **densité compacte** contrôlées | **9** · **0** cible tactile servie par une ligne de 36 px |
| Rôles typographiques (`type-*`) vérifiés | **6 / 6** déclarés dans `src/app/globals.css` |
| Cibles dont la hauteur de ligne est résolue | **13 / 334** |

**Répartition exacte : 0 ❌** (aucune cible sous 48 px — en hauteur comme en
largeur —, aucun contraste sous AA, aucune cible tactile servie par la
densité compacte).

> **Compteurs re-mesurés le 2026-12-21** (passe de recette `p6-recette` —
> *correction des deux paires de contraste*) : `npm run quality:a11y` mesure
> **281** cibles relevées et **277** conformes (inchangé — la correction
> porte sur des **jetons de couleur**, pas sur la géométrie des cibles), et
> **40** couples de contraste (**20** par thème, contre **36**) — **0** sous
> AA. Les **11** paires historiques restent **inchangées** (mêmes jetons,
> mêmes seuils) ; les **2** paires ajoutées par thème sont **mesurées**,
> jamais supposées conformes :
>
> | Couple ajouté | Thème clair | Thème OLED | Seuil | Δ OLED (avant → après) |
> | :--- | ---: | ---: | ---: | ---: |
> | `destructive-text` / `destructive-subtle` (texte) | **5,04:1** | **5,69:1** | 4,5 | **3,49 → 5,69** (**+2,20**) |
> | `border` / `surface-2` (composant) | **3,28:1** | **3,23:1** | 3,0 | **2,62 → 3,23** (**+0,61**) |
>
> Le **delta** est **affiché par le garde-fou** lui-même : la référence
> « avant » est **informatrice**, seul le ratio **mesuré** est opposable.
> Le couple `border` / `surface-2` **n'était pas mesuré** en OLED (il était
> **volontairement absent** de la liste OLED : il valait **2,62:1**, sous le
> seuil, et l'ajouter rendait le garde-fou rouge sur un jeton inchangé) ;
> le jeton `--border` OLED ayant été **corrigé**, il est **désormais
> mesuré** — les deux thèmes sont **symétriques** (**20 / 20**).
>
> **Compteurs re-mesurés le 2026-12-20** (sous-lot **`P10.4`**, après la
> refonte du design system — `CDC v2.32` § 4.3) : `npm run quality:a11y`
> mesure **281** cibles relevées et **277** conformes, là où ce dossier
> annonçait **284** / **280**. L'écart de **−3** porte sur la
> **restructuration des écrans** (`P10.1` → `P10.3`) : le relevé est
> **statique** et suit le JSX livré. Les **21** écrans du § 3 qui n'ont pas
> bougé portent **exactement** le même nombre de cibles qu'au relevé du
> 30/11/2026 ; les **2** écrans clients se compensent (**+1** sur le carnet,
> **−1** sur les dettes, **net 0**) ; l'écart de **−3** vient donc des
> composants **hors tableau** (la bibliothèque `ui/**` et les panneaux
> voisins), dont la structure a changé. Aucun **verdict** n'est modifié :
> **0** cible sous 48 px en hauteur comme en largeur, **0** réserve de
> largeur, **36/36** couples de contraste ≥ AA, structure « une main »
> préservée, **0** cible tactile en densité compacte. Les **11** paires
> historiques sont **conservées à l'identique** (mêmes jetons, mêmes
> seuils) : le garde-fou passe de **22** à **36** mesures, il ne **relâche**
> rien.
>
> ### 2.1 L'écart de compteur des cibles tactiles — **284 → 281**, mesuré fichier par fichier
>
> L'écart de **−3** n'est **pas** une dérive : il est **localisé**, **nommé**
> et **sans effet sur la garantie**. Il a été **re-mesuré** le **2026-12-20**
> en appliquant le **garde-fou actuel** à l'arbre **d'avant la phase 10**
> (référence : `P9.8 bis`, commit `4cbe457`), puis à l'arbre livré. Les deux
> mesures ont été faites avec le **même** garde-fou : l'écart est donc
> imputable au **code**, non à l'outillage.
>
> | Fichier | Avant | Après | Δ | Cause lisible |
> | :--- | ---: | ---: | ---: | :--- |
> | `src/components/inventory/product-filters.tsx` | **9** | **8** | **−1** | **Sélecteur d'état de stock** : la liste déroulante (`SelectTrigger` + `SelectItem` = **4** cibles) devient une **rangée de 3 pastilles** (`RG-003`) — **3** cibles. Le **gain** est sémantique : les trois états sont visibles d'un coup d'œil. |
> | `src/components/customers/customer-debts-panel.tsx` | **4** | **3** | **−1** | **Tri des dettes** : les **5** options de la liste déroulante (`SelectTrigger` + `SelectItem` = **2** cibles statiques) deviennent **5 pastilles** (`Button ghost` 48 px, `aria-pressed`) — **1** cible statique. Le **gain** est sémantique : le tri actif est visible sans ouvrir un menu. |
> | `src/components/customers/customer-history-view.tsx` | **5** | **1** | **−4** | Les **4** boutons de **pagination** (« Précédent » / « Suivant », pour les ventes **et** pour les dettes) **quittent** la vue : la pagination est **extraite** dans un composant dédié. |
> | `src/components/customers/customer-history-pagination.tsx` | **0** | **2** | **+2** | Nouveau composant (extraction de `P10.3`) : la **pagination** de l'historique client — rendu **deux fois** (ventes et dettes), **2** cibles statiques. |
> | `src/components/customers/customers-manager.tsx` | **7** | **8** | **+1** | Le carnet gagne une **action** : le bouton « Créer un compte » est **aussi** proposé par l'**état vide illustré** (pattern de la phase 10) — une cible tactile **supplémentaire**, pas une suppression. |
> | **Total** | **284** | **281** | **−3** | **0** cible sous 48 px · **0** réserve de largeur · **0** anomalie. |
>
> **La garantie de 48 px est intacte.** Les **−3** portent sur la **forme**
> du sélecteur (liste déroulante → pastilles), pas sur sa **taille** : chaque
> pastille porte `min-h-touch` **et** `min-w-touch`, et chaque cible
> conservée l'est aussi. Le garde-fou le **prouve** : **0** cible sous
> **48 px** en hauteur comme en largeur, **0** réserve de largeur, **0**
> anomalie.
>
> **Ce que l'écart n'est pas.** Il n'est **pas** une régression d'accessibilité
> : les **23** écrans critiques du § 3 sont **tous** à **0** anomalie, et les
> **21** écrans qui n'ont pas bougé portent **exactement** le même nombre de
> cibles qu'au relevé du **30/11/2026**. Il n'est **pas** non plus imputable au
> garde-fou : l'**ancien** et le **nouveau** garde-fou rendent **284 / 280**
> sur le même arbre — la correction du **comptage de profondeur** de
> l'héritage de garantie (`P10.4`, **690** faux positifs supprimés) a durci
> le contrôle **sans** déplacer le compteur.
>
> Les relevés antérieurs (30/11/2026, `P6.4` et `P7.3`) sont **conservés**
> ci-après : ils sont **datés** et ne sont pas effacés.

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
| panier — ligne de panier · `src/components/pos/cart-line-item.tsx` | **liste vide** (2 cibles) | idem | ligne `min-h-touch`, modale de ligne **centrée** | ✅ |
| panier — **modale de ligne** (quantité · remise · note) · `src/components/pos/cart-line-popover.tsx` | **liste vide** (**12** cibles — **9** `Button` · **2** `Input` · **1** `textarea` — relevé `P12.2`) | idem — **4** surfaces **mesurées** (`surface-raised` · `muted-foreground` · `destructive-text` · `warning-subtle`) | modale **centrée** et **modale** rendue dans un **portail** : elle est **bornée** par la fenêtre (`100dvh`, défilement interne), son fond est **inerte**, et elle passe **sous** le PIN Manager ; clavier `+` / `−`, `Entrée`, `Échap` | ✅ |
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
| `/customers` — carnet clients · `src/components/customers/customers-manager.tsx` | **liste vide** (**8** cibles — relevé `P10.4`) | idem | liste, filtres, actions | ✅ |
| `/debts` — dettes clients · `src/components/customers/customer-debts-panel.tsx` | **liste vide** (**3** cibles — relevé `P10.4`) | idem | tri de la liste, bouton « Fiche client », **bouton « Encaisser un remboursement »** (par dette non soldée) ; jauge du plafond consommé, relance WhatsApp | ✅ |
| barre basse (tous écrans) · `src/components/shell/bottom-nav.tsx` | **liste vide** (1 cible) | idem | navigation **au bas** de l'écran, `min-h-touch` | ✅ |
| barre latérale (bureau) · `src/components/shell/sidebar-nav.tsx` | **liste vide** (1 cible) | idem | navigation latérale, `min-h-touch` | ✅ |
| `/pos` — overlay de vente hors-ligne · `src/components/offline/offline-sale-overlay.tsx` | **liste vide** (4 cibles) | idem | modale **superposée** (fermeture, impression, téléchargement, action de clôture) | ✅ |
| `/pos` — overlay de synchronisation · `src/components/offline/offline-sync-overlay.tsx` | **liste vide** (2 cibles) | idem | modale **superposée** (fermeture, acquittement) | ✅ |
| `/pos` — historique local des refus · `src/components/offline/offline-sync-history.tsx` | **liste vide** (0 cible) | idem | liste **non interactive** — les refus sont **lus**, pas actionnés | ✅ |
| écrans de gestion — état hors-ligne · `src/components/offline/offline-screen-state.tsx` | **liste vide** (3 cibles) | idem | **réessayer** + **aller à la caisse** — les **deux** sorties sont des primitives `Button` | ✅ |
| en-tête — bascule ENEO Outage · `src/components/offline/eneo-mode-toggle.tsx` | **liste vide** (1 cible) | idem | action unique dans l'en-tête | ✅ |
| en-tête — indicateur réseau · `src/components/offline/network-indicator.tsx` | **liste vide** (0 cible) | idem | **état** (pas une action) — `role="status"`, `aria-live="polite"` | ✅ |
| `/pos` — bandeau réseau · `src/components/offline/offline-network-banner.tsx` | **liste vide** (0 cible) | idem | **état** — aucun geste tactile | ✅ |

> **La modale de ligne est entrée dans le périmètre le 2026-12-22**
> (sous-lot `P12.2`) : elle est rendue dans un **portail**, hors du gabarit
> de l'écran, mais son fichier reste dans le périmètre `src/components/pos`.
> Ses **12** cibles sont **mesurées** et **conformes** (≥ **48 px** en
> hauteur **comme** en largeur, contrastes **AA** sur ses **4** surfaces
> réelles, focus **non annulé**) — détail des **4** mutations de l'extension :
> § 7.6.

> **Les écrans hors-ligne sont entrés dans le périmètre le 2026-12-21**
> (sous-lot `P11.4`) : la couche hors-ligne est le **chemin de vente
> hors-ligne** (`FCT-902`), elle ne pouvait pas rester hors du garde-fou. Les
> **10** cibles qu'elle porte sont **conformes** (≥ **48 px** en hauteur
> **comme** en largeur, contrastes **AA**, focus visible global) — détail des
> **3** mutations de l'extension : § 7.5.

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

Les **48** couples (**24** par thème) sont mesurés sur les jetons réellement
servis, dans les **deux** thèmes. Seuils : **4,5:1** pour le texte, **3:1**
pour les composants graphiques (WCAG 1.4.11).

| Couple | Thème clair | Thème OLED | Seuil | Statut |
| :--- | ---: | ---: | ---: | :---: |
| texte principal / fond | **15,89** | **18,25** | 4,5 | ✅ |
| texte de carte / carte | **17,07** | **17,02** | 4,5 | ✅ |
| texte de popover / popover | **17,07** | **16,58** | 4,5 | ✅ |
| texte sur bouton primaire | **5,56** | **10,04** | 4,5 | ✅ |
| texte sur secondaire | **13,57** | **13,66** | 4,5 | ✅ |
| texte atténué / fond atténué | **4,74** | **7,70** | 4,5 | ✅ |
| texte sur accent ambré | **8,70** | **8,97** | 4,5 | ✅ |
| texte sur bouton destructeur | **5,83** | **4,80** | 4,5 | ✅ |
| bordure / fond (composant) | **3,45** | **3,50** | 3,0 | ✅ |
| bordure de champ / fond (composant) | **5,79** | **3,78** | 3,0 | ✅ |
| anneau de focus / fond (composant) | **3,58** | **10,36** | 3,0 | ✅ |
| texte principal / surface 2 | **15,12** | **13,66** | 4,5 | ✅ |
| texte principal / surface enfoncée | **14,44** | **14,55** | 4,5 | ✅ |
| texte atténué / fond | **5,22** | **9,65** | 4,5 | ✅ |
| texte atténué / carte | **5,61** | **9,00** | 4,5 | ✅ |
| texte atténué / surface 2 | **4,97** | **7,23** | 4,5 | ✅ |
| bordure / carte (composant) | **3,71** | — | 3,0 | ✅ |
| anneau de focus / surface enfoncée (composant) | **3,25** | — | 3,0 | ✅ |
| anneau de focus / carte (composant) | — | **9,66** | 3,0 | ✅ |
| anneau de focus / surface 2 (composant) | — | **7,76** | 3,0 | ✅ |
| texte destructif / fond discret rouge | **5,04** | **5,69** | 4,5 | ✅ |
| bordure / surface 2 (composant) | **3,28** | **3,23** | 3,0 | ✅ |
| texte principal / surface surélevée | **17,07** | **16,58** | 4,5 | ✅ |
| texte atténué / surface surélevée | **5,61** | **8,77** | 4,5 | ✅ |
| texte destructif / surface surélevée | **5,83** | **6,14** | 4,5 | ✅ |
| texte principal / fond d'alerte | **15,25** | **12,21** | 4,5 | ✅ |

**Aucun couple sous le seuil.** Le thème OLED (Mode ENEO, `UI-09`) est
**contrôlé au même niveau** que le thème clair.

> **Les 7 paires ajoutées par thème (`P10.4`).** Les **11** paires
> historiques sont **conservées à l'identique** (mêmes jetons, mêmes seuils) :
> le garde-fou **ajoute** **7** paires par thème — le texte principal sur les
> plans **2** et **enfoncé**, le texte atténué sur les **trois** surfaces, la
> bordure et l'**anneau de focus** sur les surfaces où ils sont réellement
> posés. L'**union** du garde-fou et de la preuve
> `src/lib/__tests__/design-system-contrast.test.ts` (**19** clair + **17**
> OLED) couvre les **24** couples distincts de la spécification ; le
> garde-fou en couvre **23** à lui seul.
>
> **Les 2 paires ajoutées par thème le 2026-12-21.** Le garde-fou passe de
> **18** à **20** paires par thème (**40** mesures) : le **texte destructif**
> sur le **fond discret rouge** et la **bordure** sur le **plan 2**. Ces
> deux couples étaient **sous le seuil** et sont **désormais corrigés** par
> l'architecte (§ 8) — le garde-fou les **mesure** désormais, il ne les
> supposait pas conformes :
>
> | Couple | Thème clair | Thème OLED | Seuil | Avant (OLED) | Δ (OLED) |
> | :--- | ---: | ---: | ---: | ---: | ---: |
> | `destructive-text` / `destructive-subtle` | **5,04:1** | **5,69:1** | 4,5 | **3,49:1** | **+2,20** |
> | `border` / `surface-2` | **3,28:1** | **3,23:1** | 3,0 | **2,62:1** | **+0,61** |
>
> **Le couple `border / surface-2` n'est plus hors garde-fou.** Il en était
> **volontairement absent** de la liste OLED : mesuré, il valait **2,62:1**
> (sous le seuil **3:1**), et l'ajouter rendait le garde-fou rouge sur un
> jeton **inchangé** du Mode ENEO — il était **consigné** comme écart
> `AN-P10.4-1` (§ 8). Le jeton `--border` OLED ayant été **corrigé**
> (`240 5% 42%` → `240 5% 48%`), le couple est **désormais mesuré** dans
> **les deux** thèmes : le garde-fou retrouve sa **symétrie** (**20 / 20**).
>
> Les valeurs de ce tableau sont celles **du jour** (`P10.4` + correction du
> **2026-12-21** + extension de la phase 12 du **2026-12-22**) : les jetons du
> thème clair ont été **re-tokenisés** par `P10.1` (neutres froids, `220`),
> d'où l'écart avec le relevé du 30/11/2026.
>
> **Les 4 paires ajoutées par thème le 2026-12-22 (phase 12 — `P12.2`).**
> Le garde-fou passe de **20** à **24** paires par thème (**48** mesures) :
> ce sont les **surfaces réelles** de la **modale de ligne** du panier — le
> panneau (`surface-raised`), les **aides** qui le traversent
> (`muted-foreground`), les **refus de saisie** (`destructive-text`) et le
> bandeau de **dérogation invalidée** (`warning-subtle`). Le contraste de la
> modale n'était **pas** mesuré : il était **supposé**.
>
> | Couple | Thème clair | Thème OLED | Seuil |
> | :--- | ---: | ---: | ---: |
> | `foreground` / `surface-raised` | **17,07:1** | **16,58:1** | 4,5 |
> | `muted-foreground` / `surface-raised` | **5,61:1** | **8,77:1** | 4,5 |
> | `destructive-text` / `surface-raised` | **5,83:1** | **6,14:1** | 4,5 |
> | `foreground` / `warning-subtle` | **15,25:1** | **12,21:1** | 4,5 |
>
> Les **20** paires précédentes sont **conservées à l'identique** (mêmes
> jetons, mêmes seuils) : le garde-fou **ajoute**, il ne **relâche** rien.

---

## 5. « Utilisable à une main » — ce qui est **garanti**, ce qui relève de l'**ergonomie**

> `D6` : la conception **garantit** ce qui est structurel et vérifiable ;
> l'ergonomie réelle (pouce, posture, fatigue) relève de la **recette
> terrain**.

### 5.1 Ce que la conception **garantit** (vérifiable ici)

| Garantie | Preuve |
| :--- | :--- |
| **Cibles ≥ 48 px en hauteur comme en largeur** sur toute cible interactive livrée | `npm run quality:a11y` → **334** cibles relevées, **327** conformes, **0** sous 48 px, **0** réserve de largeur ; garde-fou `scripts/check-a11y.ts` — l'écart de compteur **284 → 281** est **localisé** (§ 2.1), la **couche hors-ligne** est **mesurée** (**+10** cibles, § 7.5) et la **console d'administration des caisses** l'est **depuis le 2026-12-24** (**+42** cibles, § 7.8) |
| **Largeur ≥ 48 px garantie explicitement** sur les cibles du geste de caisse (pastilles de catégorie, coupures rapides) | `src/lib/__tests__/p73-tactile-width.test.ts` — **8/8** (`P73_HTTP_PROOF=1`) ; `min-w-touch` sur les **2** pastilles de catégorie, classe `min-w-0` **retirée** du bouton de coupure rapide (la primitive `Button` garde sa garantie) — sous-lot `P7.3` |
| **Échelle tactile déclarée** à 3rem = 48 px (`spacing`, `minHeight`, `minWidth`) | `tailwind.config.ts` — contrôlé par le garde-fou |
| **Navigation au bas** de l'écran (barre basse) sur mobile, cibles `min-h-touch` | `src/components/shell/bottom-nav.tsx` — contrôle structurel du garde-fou |
| **Panier en feuille basse** sur mobile : le panier s'ouvre **sans quitter** l'écran de caisse | `src/components/pos/cart-bottom-sheet.tsx` (`h-[75vh]`) — contrôle structurel du garde-fou |
| **Modale PIN Manager superposée** : le caissier **ne quitte jamais** l'écran de caisse (`SEC-02`) | `src/components/pos/pin-manager-dialog.tsx` — contrôle structurel du garde-fou |
| **Clavier PIN à grandes touches** (80 px de hauteur) | `src/components/ui/pin-pad.tsx` (`min-h-20`) — contrôle structurel du garde-fou |
| **Aucun geste obligatoire** : chaque geste a un **équivalent bouton** | swipe de ligne → bouton de suppression (`src/components/pos/cart-line-item.tsx`) et boutons de remise rapide 5 % / 10 % (`src/components/pos/cart-line-popover.tsx`) ; gestures de ticket → barre d'actions (`src/components/pos/ticket-actions-bar.tsx`) |
| **Contrastes AA** dans les deux thèmes | § 4 — **48/48** couples conformes (**24** par thème) |
| **Focus visible** au clavier (navigation au clavier) | `src/app/globals.css` — `:focus-visible` avec contour de 2 px **et** halo de 4 px (règle globale unique) |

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
**régresse**. Il exécute **cinq** contrôles :

| # | Contrôle | Ce qui le fait échouer |
| :--- | :--- | :--- |
| 1 | **Échelle tactile et primitives** | l'échelle `touch` de `tailwind.config.ts` n'est plus à 3rem, ou une primitive du design system ne porte plus sa garantie, ou un **rôle typographique** (`type-*`) n'est plus déclaré dans la feuille de style |
| 2 | **Cibles tactiles livrées** | une cible interactive ne garantit **pas** 48 px en **hauteur comme en largeur** : dimension **explicite** sous 48 px, hauteur d'un champ multi-lignes (`rows`) **non résolue** ou **sous 48 px**, largeur **non garantie** (absence de `min-w-…`/`w-…` ≥ 48 px sur une cible non-primitive) ou largeur **annulée** par l'appelant (`min-w-0`) ; ou une primitive voit sa garantie **réduite** par l'appelant |
| 3 | **Contrastes AA** | un couple texte/fond descend sous 4,5:1 (texte) ou 3:1 (composant), dans l'un des deux thèmes — **20 paires par thème**, **40** mesures |
| 4 | **Structure « une main »** | la barre basse, le Bottom Sheet du panier, le clavier PIN ou la modale PIN Manager disparaissent |
| 5 | **Densité compacte** (`P10.4`) | la densité **confortable** perd ses 48 px, la densité **compacte** cesse d'être distinguishable de la confortable, ou une **cible tactile** est servie par une ligne **compacte** (36 px) — soit en prenant sa hauteur dans la hauteur de ligne (`h-row` / `min-h-row`), soit sans garantie **propre** de 48 px |

Sortie : un **résumé chiffré** (par écran, par couple de contraste, par
densité) et un code de sortie **0** (conforme) ou **1** (anomalie).

> **La largeur est bloquante** (sous-lot `P7.3`). Une largeur non garantie
> n'est plus une **réserve** — elle est une **anomalie** : le script sort en
> **1**. Seule **exception** conservée : un élément **à l'intérieur** d'une
> primitive du design system (`Button`, `Input`, `SelectTrigger`,
> `SelectItem`), qui garantit **les deux** dimensions, est compté conforme.
>
> **Le delta `P10.4` — le garde-fou est étendu, jamais relâché.**
>
> | Contrôle | Avant | Après |
> | :--- | :--- | :--- |
> | Contrastes mesurés | **22** (11 × 2 thèmes) | **36** (18 × 2 thèmes) — les **11** paires historiques sont **inchangées** |
> | Hauteur de ligne | **5** classes (`text-xs`…`text-xl`) | **6** rôles `type-*` + **tailles arbitraires** `text-[Npx]` + **interligne explicite** `leading-*` + l'échelle Tailwind **complète** (`text-xs`…`text-4xl`, `text-xl` corrigé de **32 px** à **28 px**, la valeur réelle de Tailwind) |
> | Densité compacte | **non mesurée** | **3** contrôles (confortable ≥ 48 px · compacte < 48 px · aucune cible tactile en région compacte) |
> | Héritage de la garantie de primitive | **690** faux positifs (une balise auto-fermante `<Button … />` était comptée comme une primitive ouverte) | **comptage de profondeur** exact : la garantie de 48 px n'est plus héritée **par erreur** |
>
> Le dernier point est un **durcissement** : le champ de note de ligne
> (`src/components/pos/cart-line-popover.tsx:841`) n'héritait plus d'une
> garantie qu'il n'a pas ; sa hauteur est désormais **mesurée** —
> **78 px** (3 lignes × 22 px + 12 px de padding), grâce à la résolution du
> rôle `type-body` → `--leading-body`. Le relevé reste à **0 anomalie**.
>
> ### 7.0 Le delta du **2026-12-21** — les deux paires corrigées, **mesurées**
>
> Le garde-fou est **étendu** une seconde fois, après la correction des
> **deux** couples sous le seuil :
>
> | Contrôle | Avant | Après |
> | :--- | :--- | :--- |
> | Contrastes mesurés | **36** (18 × 2 thèmes) | **40** (20 × 2 thèmes) — les **18** paires précédentes sont **inchangées** (mêmes jetons, mêmes seuils) |
> | Paires ajoutées | — | **2** par thème : `destructive-text` / `destructive-subtle` (texte) · `border` / `surface-2` (composant) |
> | `border` / `surface-2` en OLED | **volontairement absent** (mesuré **2,62:1**, sous le seuil) | **mesuré** — **3,23:1** ≥ 3:1 (jeton `--border` OLED corrigé : `240 5% 42%` → `240 5% 48%`) |
> | `destructive-text` / `destructive-subtle` en OLED | **jamais mesuré** (le texte d'erreur était porté par `--destructive` : **3,49:1**) | **mesuré** — **5,69:1** ≥ 4,5 (nouveau rôle `--destructive-text` : `0 72% 68%`) |
> | Rapport du **delta** | — | la sortie affiche le **delta** (avant → après) de chaque paire corrigée ; la référence « avant » est **informatrice**, seul le ratio **mesuré** est **opposable** |
>
> **Le garde-fou n'a pas été relâché** : les seuils sont **inchangés**
> (**4,5:1** pour le texte, **3:1** pour les composants), les **18** paires
> précédentes sont **inchangées**, et les **2** nouvelles paires sont
> **réellement mesurées** sur les jetons **servis** — une régression future
> sur l'un de ces deux couples ferait **sortir le script en 1**.
>
> ### 7.1 Les dents du garde-fou — mutations contrôlées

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

### 7.2 Les dents du garde-fou étendu — mutations contrôlées (`P10.4`)

| Mutation | Régression introduite | Contrôle qui doit mordre | Exécution constatée |
| :--- | :--- | :--- | :--- |
| `M-A11Y-5` | L'**anneau de focus** du thème clair s'éclaircit (`src/app/globals.css`, `--ring` 30 % → 60 %) | Contrôle **3** — *contraste sous AA* | `npm run quality:a11y` → **ÉCHEC**, **2** anomalies : `[contraste sous AA] clair — ring / background = 1.26:1 (minimum 3.0:1)` (couple historique) **et** `[contraste sous AA] clair — ring / surface-sunken = 1.15:1 (minimum 3.0:1)` (**couple ajouté** en `P10.4` : la régression est désormais vue sur le **creux**, pas seulement sur le fond) |
| `M-A11Y-6` | Le **texte atténué** du thème OLED s'assombrit (`src/app/globals.css`, `--muted-foreground` 72 % → 40 %) | Contrôle **3** — *contraste sous AA* | `npm run quality:a11y` → **ÉCHEC**, **4** anomalies : `muted-foreground / muted` (couple historique) **et** `muted-foreground / background`, `… / card`, `… / secondary` (**3 couples ajoutés**) |
| `M-A11Y-7` | Une **cible tactile** est servie par la hauteur de ligne **compacte** : `<button className="min-h-row">` inséré dans une région `data-density="compact"` (`src/components/audit/anomaly-report.tsx`) | Contrôle **5** — *cible tactile servie par la densité compacte* | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[cible tactile servie par la densité compacte] src/components/audit/anomaly-report.tsx:86 — <button> prend sa hauteur dans la hauteur de ligne compacte (36 px < 48 px)` |
| `M-A11Y-8` | Une **cible tactile** est placée dans une région compacte **sans garantie propre** de 48 px : `<button className="px-3">` (même emplacement) | Contrôle **5** — *cible tactile servie par la densité compacte* | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[cible tactile servie par la densité compacte] src/components/audit/anomaly-report.tsx:86 — <button> est dans une région « data-density="compact" » sans garantie propre de 48 px` |
| `M-A11Y-9` | Le champ de note de ligne perd une ligne (`src/components/pos/cart-line-popover.tsx:843`, `rows={3}` → `rows={1}`) | Contrôle **2** — *cible tactile sous 48 px* (la hauteur est désormais **mesurée**, elle n'est plus héritée par erreur) | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[cible tactile sous 48 px] src/components/pos/cart-line-popover.tsx:841 — <textarea> garantit une hauteur de 34 px` (1 ligne × 22 px + 12 px de padding) |

**Retour à l'état conforme** : les **5** mutations ont été **retirées**
(`git status` ne porte que les **4** fichiers du sous-lot : le garde-fou et
les **3** preuves adaptées) et `npm run quality:a11y` → **0 anomalie**.

> Les mutations `M-A11Y-5` à `M-A11Y-9` **prouvent** que les extensions de
> `P10.4` sont **applicables** : sans elles, les régressions `M-A11Y-5`,
> `M-A11Y-6` et `M-A11Y-9` étaient **invisibles** (couples non mesurés,
> hauteur héritée par erreur) et les régressions `M-A11Y-7` et `M-A11Y-8`
> étaient **impossibles** à voir (le garde-fou était **statique** et ne
> calculait aucune densité).

### 7.3 La **couche de garantie** du garde-fou — ce qui est désormais opposable

> **Ce que cette couche est.** Le sous-lot `P10.4` n'a pas **relâché** le
> garde-fou : il l'a **étendu** d'une **couche de garantie**, qui porte sur
> **quatre** objets que le garde-fou **ne voyait** pas avant la refonte. Sans
> elle, la refonte du design system aurait pu **dégrader** l'accessibilité
> **sans que rien ne le voie**.

| # | Objet de la garantie | Ce qui est désormais **opposable** | Contrôle | Dents |
| :--- | :--- | :--- | :--- | :--- |
| `G1` | **Couples de contraste** | **48** paires mesurées (**24** par thème) sur les jetons **réellement servis** — les **11** paires historiques sont **inchangées** (mêmes jetons, mêmes seuils) : le garde-fou **ne relâche rien**, il **ajoute** **37** mesures | Contrôle **3** | `M-A11Y-5` (anneau de focus clair : **2** anomalies, dont un couple **ajouté**) · `M-A11Y-6` (texte atténué OLED : **4** anomalies, dont **3** couples **ajoutés**) · `M-A11Y-10` et `M-A11Y-11` (les **2** couples corrigés le **2026-12-21**, § 7.4) · `M-A11Y-15` (jeton atténué clair dégradé : **5** anomalies, dont la **nouvelle** paire `muted-foreground / surface-raised`, § 7.6) |
| `G2` | **Rôles typographiques** | Les **6** rôles `type-*` (`display` · `title` · `heading` · `body` · `label` · `caption`) doivent être **déclarés** dans `src/app/globals.css`, avec leurs jetons `--text-<rôle>` / `--leading-<rôle>` : un rôle **retiré** du design system fait **échouer** le garde-fou | Contrôle **1** | — (l'absence d'un rôle est un **échec** direct : les **6** anomalies « rôle typographique absent » sont levées en réintroduisant les **6** déclarations) |
| `G3` | **Densité compacte** | La hauteur de ligne **compacte** (36 px) et la **confortable** (48 px) sont lues dans la feuille de style ; **9** régions compactes sont relevées et **aucune** cible tactile ne peut y être servie — ni en prenant sa hauteur dans la hauteur de ligne, ni sans garantie **propre** de 48 px | Contrôle **5** | `M-A11Y-7` (cible servie par la hauteur de ligne compacte) · `M-A11Y-8` (cible en région compacte sans garantie propre) |
| `G4` | **Héritage de la garantie de primitive** | La garantie de 48 px n'est **plus héritée par erreur** : une balise **auto-fermante** (`<Button … />`) n'ouvre **pas** de primitive. Les **690** faux positifs du comptage hereditaire sont **supprimés** ; le champ de note de ligne (`src/components/pos/cart-line-popover.tsx:841`) est désormais **mesuré** — **78 px** | Contrôle **2** | `M-A11Y-9` (champ multi-lignes amputé d'une ligne : hauteur mesurée à **34 px**) |

> **Ce que cette couche ne change pas.** Les **verdicts** restent les mêmes :
> **0** cible sous 48 px en hauteur comme en largeur, **0** réserve de largeur,
> **0** couple sous AA, **0** cible tactile en densité compacte, structure « une
> main » préservée. La couche **ajoute** de la garantie ; elle ne **relâche**
> rien. Et elle est **prouvée** : chacune de ses **4** branches a déjà fait
> **échouer** le garde-fou sur une mutation contrôlée (§ 7.2).
>
> **Extension du 2026-12-21.** `G1` porte désormais **40** paires mesurées
> (**20** par thème) : les **2** couples corrigés y sont **ajoutés** et
> **opposables** (dents `M-A11Y-10` et `M-A11Y-11`, § 7.4). Le reste de la
> couche est **inchangé**.

---

### 7.4 Les dents du garde-fou étendu — mutations contrôlées (2026-12-21)

| Mutation | Régression introduite | Contrôle qui doit mordre | Exécution constatée |
| :--- | :--- | :--- | :--- |
| `M-A11Y-10` | Le **texte destructif** du thème OLED retombe sur l'ancienne valeur (le rôle `--destructive-text` passe de `0 72% 68%` à `0 72% 51%` — `src/app/globals.css`) | Contrôle **3** — *contraste sous AA* (couple **ajouté**) | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[contraste sous AA] OLED — destructive-text / destructive-subtle = 3.49:1 (minimum 4.5:1)` — le couple mesuré **3,49:1** est **exactement** la valeur d'avant la correction : la mesure est **reproductible** |
| `M-A11Y-11` | La **bordure** du thème OLED retombe sur l'ancienne valeur (`--border` passe de `240 5% 48%` à `240 5% 42%` — `src/app/globals.css`) | Contrôle **3** — *contraste sous AA* (couple **ajouté** — il était **volontairement absent** de la liste OLED) | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[contraste sous AA] OLED — border / secondary = 2.62:1 (minimum 3.0:1)` — la valeur d'avant la correction, **reproductible** |

**Retour à l'état conforme** : les **2** mutations ont été **retirées**
(`src/app/globals.css` vérifié **à l'octet près** — empreinte SHA-256
`3bbed2d7…`, identique à l'état d'avant la première mutation) et
`npm run quality:a11y` → **0 anomalie** (§ 9).

> Ces **2** mutations **prouvent** que les **2** couples ajoutés sont
> **opposables** : sans elles, une régression du jeton OLED `--border` ou du
> rôle `--destructive-text` serait **invisible** (couple non mesuré) et le
> garde-fou resterait **vert**. Les **seuils** n'ont pas été abaissés pour
> les faire mordre : ce sont les **couples** qui ont été ajoutés.


### 7.5 Les dents de l'**extension hors-ligne** — mutations contrôlées (2026-12-21, phase 11)

> **Ce que cette extension est.** La couche hors-ligne
> (`src/components/offline/**`) est entrée dans le périmètre du garde-fou le
> **2026-12-21** (sous-lot `P11.4`) : les **10** cibles qu'elle porte sont
> désormais **mesurées**, et **2** contrôles **s'ajoutent** — sans qu'aucun
> seuil ne soit **relâché**.

| Mutation | Régression introduite | Contrôle qui doit mordre | Exécution constatée |
| :--- | :--- | :--- | :--- |
| `M-A11Y-12` | Un bouton de la couche hors-ligne perd sa garantie de hauteur (`min-h-8` posé sur le bouton de fermeture de l'overlay de synchronisation) | Contrôle **2** — *cible tactile sous 48 px* | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[cible tactile sous 48 px] src/components/offline/offline-sync-overlay.tsx:122 — <Button> garantit une hauteur de 32 px` |
| `M-A11Y-13` | Un **nouveau** fichier interactif de la couche hors-ligne n'est **pas** relevé par écran (sa mesure serait invisible dans la sortie) | Contrôle **6** — *couverture par dépôt* | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[cible tactile non relevée par écran] src/components/offline/offline-new-widget.tsx — 1 cible(s) interactive(s) mesurée(s) mais absente(s) du relevé par écran (CRITICAL_SCREENS)` |
| `M-A11Y-14` | La règle `:focus-visible` globale est **mise en couche** (`@layer utilities`) : un utilitaire `outline-none` d'appelant pourrait alors l'annuler | Contrôle **7** — *focus visible neutralisable* | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[focus visible neutralisable] src/app/globals.css — la règle « :focus-visible » est déclarée dans une couche : un utilitaire « outline-none » d'appelant pourrait alors l'annuler` |

**Retour à l'état conforme** : les **3** mutations ont été **retirées**
(copie de travail du dépôt, puis restauration) et `npm run quality:a11y` →
**0** anomalie, **292** cibles relevées, **288** conformes (§ 9).

> Ces **3** mutations prouvent que l'extension est **opposable** : une cible
> hors-ligne qui perd sa garantie de **48 px** — ou un dépôt qui cesse d'être
> **relevé écran par écran** — ou un focus global **neutralisable** font
> désormais **échouer** le garde-fou. Les **seuils** n'ont pas été abaissés
> pour les faire mordre : ce sont les **contrôles** qui ont été **ajoutés**.

### 7.6 La **modale de ligne** — contrôle dédié (2026-12-22, phase 12)

> **Ce que cette extension est.** La **modale de ligne** du panier
> (`src/components/pos/cart-line-popover.tsx` — `FCT-305`, `RG-014`,
> `RG-009`, `AD-06`) est rendue dans un **portail** (`document.body`) : elle
> est **hors du gabarit** de l'écran, mais son fichier reste dans le
> périmètre `src/components/pos`. Ses **12** cibles (9 `Button` · 2 `Input` ·
> 1 `textarea`) étaient **mesurées** dans le total global, mais **absentes
> du relevé par écran** : leur mesure était donc **invisible** — c'est-à-dire
> **non contrôlée** au sens du contrôle de couverture.

| Contrôle | Ce qu'il exige | Conséquence d'un écart |
| :--- | :--- | :--- |
| **8** — *relevé par écran* | la modale figure dans `CRITICAL_SCREENS` | ses **12** cibles redeviennent **invisibles** |
| **8** — *planchers de composition* | **≥ 12** cibles, dont **≥ 9** `Button`, **≥ 2** `Input`, **≥ 1** `textarea` | une cible **disparaît** du relevé |
| **8** — *mesure* | **0** cible **exemptée** | une cible échappe à la mesure |
| **8** — *conformité* | **0** anomalie sur le fichier | une cible sous **48 px** ou sans largeur garantie |
| **8** — *cible nue* | **ni** `<button>`, **ni** `<input>`, **ni** `<select>` | une cible perd la garantie de la primitive |
| **8** — *focus* | **ni** `outline-none` | l'anneau de focus global est **annulé** |
| **8** — *clavier et annonce* | `role="dialog"` · `aria-modal="true"` (**dans la balise** du dialogue) · `aria-labelledby` · `aria-keyshortcuts="+"` / `"-"` · `Entrée` · `Échap` · `aria-describedby` · `role="alert"` | la modale n'est plus **utilisable au clavier** ni **annoncée** |
| **8** — *hauteur du champ de note* | `rows ≥ 2` | la hauteur mesurée retombe sous **48 px** |

| Mutation | Régression introduite | Contrôle qui doit mordre | Exécution constatée |
| :--- | :--- | :--- | :--- |
| `M-A11Y-15` | Le jeton `--muted-foreground` du thème clair est dégradé (`220 9% 42%` → `220 9% 58%`) | Contrôle **3** — *contraste sous AA* | `npm run quality:a11y` → **ÉCHEC**, **5** anomalies, dont `[contraste sous AA] clair — muted-foreground / surface-raised = 3.17:1 (minimum 4.5:1)` — la **nouvelle** paire de la modale |
| `M-A11Y-16` | Le champ de note perd une ligne (`rows={3}` → `rows={1}`) | Contrôle **2** + contrôle **8** | `npm run quality:a11y` → **ÉCHEC**, **3** anomalies : `[cible tactile sous 48 px] src/components/pos/cart-line-popover.tsx:841 — <textarea> garantit une hauteur de 34 px` · `[modale de ligne — cible non conforme]` · `[modale de ligne — hauteur de note insuffisante]` |
| `M-A11Y-17` | Le raccourci clavier `+` est retiré (`aria-keyshortcuts="+"`) | Contrôle **8** — *clavier* | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[modale de ligne — exigence absente] src/components/pos/cart-line-popover.tsx — raccourci clavier « + » (« aria-keyshortcuts="+" ») a disparu` |
| `M-A11Y-18` | Un `focus:outline-none` est ajouté sur un bouton de la modale | Contrôle **8** — *focus* | `npm run quality:a11y` → **ÉCHEC**, 1 anomalie : `[modale de ligne — focus annulé] src/components/pos/cart-line-popover.tsx — « outline-none » : la modale annule l'anneau de focus global` |

**Retour à l'état conforme** : les **4** mutations ont été **retirées** et
**restaurées octet pour octet** (empreinte `md5sum` identique à l'état
initial) ; `npm run quality:a11y` → **0 anomalie**, **292** cibles relevées,
**288** conformes, **12** cibles de la modale **12/12** conformes (§ 9).

> **Ce que ce contrôle ne prouve pas.** Le garde-fou est **statique** : il lit
> le code livré et la feuille de style, il n'ouvre **aucun** navigateur. Le
> **rendu réel** de la modale (positionnement, superposition du PIN Manager,
> focus visible à l'écran) et le **parcours clavier** se relèvent **sur poste
> réel** — ils **portent sur l'ergonomie**, pas sur la conformité. Cette
> réserve est **consignée** (`docs/SIGNOFF.md` § 3.11) et **n'est pas**
> simulée.

### 7.7 La modale **centrée** — le garde-fou durci (2026-12-23, phase 12)

> **Ce que cette extension est.** La transformation `P12.3` (demandée par le
> chef de projet le 22/12/2026) a fait de la modale de ligne une **vraie
> modale** : **centrée** dans la fenêtre, au-dessus d'un **voile**, avec un
> fond **inerte**. Le contrôle dédié du § 7.6 exigeait alors
> `aria-modal="false"` — l'attribut **réel** de l'ancienne version.
>
> **Le faux vert.** L'exigence a été **remplacée** par `aria-modal="true"`,
> mais une simple recherche de chaîne dans le **fichier entier** l'aurait
> satisfaite à tort : le composant livré **mentionne**
> `aria-modal="false"` dans son **commentaire de documentation**
> (`cart-line-popover.tsx:141-142`). Le garde-fou était donc **vert** même
> si l'attribut **réel** avait disparu.

| Contrôle | Ce qu'il exige | Conséquence d'un écart |
| :--- | :--- | :--- |
| **8** — *modalité, dans la **balise*** | la balise qui porte `role="dialog"` porte `aria-modal="true"` — la balise est localisée dans le code **masqué** (commentaires et littéraux neutralisés), puis **relue dans le code d'origine** | la modale redevient **non modale** sans que le garde-fou s'en aperçoive |
| **8** — *rôle, dans la **balise*** | `role="dialog"` dans cette même balise | la modale n'est plus annoncée comme un dialogue |
| **8** — *annonce, dans la **balise*** | `aria-labelledby={titleId}` — le **nom du produit** | la modale n'est plus nommée |
| **8** — *boîte focusable* | `tabIndex={-1}` | la boîte ne peut plus **recevoir** le focus (donc pas le piéger) |
| **8** — *boîte atteignable au pointeur* | `pointer-events-auto` | la boîte devient **inatteignable** — la couche qui la porte est `pointer-events-none` |

| Mutation | Régression introduite | Contrôle qui doit mordre | Exécution constatée |
| :--- | :--- | :--- | :--- |
| `M-A11Y-19` | L'attribut `aria-modal="true"` de la boîte est repassé à `aria-modal="false"` | Contrôle **8** — *modalité* | `npm run quality:a11y` → **ÉCHEC**, sortie **1**, 1 anomalie : `[modale de ligne — exigence absente] src/components/pos/cart-line-popover.tsx — dialogue modal (« aria-modal="true" ») a disparu de la balise du dialogue` — le **faux vert** est levé |
| `M-A11Y-20` | `pointer-events-auto` est retiré de la boîte (la couche qui la porte est `pointer-events-none` : la boîte devient **inatteignable**) | Contrôle **8** — *atteignable au pointeur* | `npm run quality:a11y` → **ÉCHEC**, sortie **1**, 1 anomalie : `[modale de ligne — exigence absente] src/components/pos/cart-line-popover.tsx — boîte atteignable au pointeur (« pointer-events-auto ») a disparu de la balise du dialogue` |

**Retour à l'état conforme** : les **2** mutations ont été **retirées** et
**restaurées octet pour octet** (empreinte `md5sum` du composant :
`8ed621aaeec60ec7c6fa740fcf1ed493` avant et après la campagne de mutations) ;
`npm run quality:a11y` → **0 anomalie**, **292** cibles relevées,
**288** conformes, **12** cibles de la modale **12/12** conformes (§ 9).

> **Ce que ce contrôle ne prouve toujours pas.** Le **piégeage effectif** du
> focus et le **défilement bloqué** constaté au runtime ne sont **pas**
> automatisables : le garde-fou exige le **code** qui les met en œuvre, il
> n'observe pas leur **effet**. La réserve est **consignée**
> (`docs/SIGNOFF.md` § 3.12 · `docs/RECETTE.md` § 4.17.5) et **n'est pas**
> simulée.


---

### 7.8 La console d'administration des caisses — le **faux vert** du périmètre éliminé (2026-12-24, phase 13)

> **Ce que cette extension est.** La phase 13 livre l'écran
> `/admin/registers` (console des caisses). Le garde-fou d'accessibilité
> **mesurait** `src/components/{pos,inventory,customers,shell,ui,offline}` —
> **pas** `src/components/admin/**` : l'écran nouveau n'était donc **pas
> mesuré**, et le garde-fou **passait au vert sans le voir**. C'est le motif
> de faux vert **déjà purgé** en `P11.4` (couche hors-ligne) et en `P12.4`
> (modale de ligne) : il est ici purgé une **troisième** fois.

| Ce qui change | Avant | Après |
| :--- | :--- | :--- |
| Répertoires mesurés | **6** | **7** — `src/components/admin` entre dans `CRITICAL_DIRECTORIES` |
| Cibles relevées | **292** | **334** (**+42**) |
| Cibles conformes | **288** | **327** (**+39**) |
| Écrans **relevés par écran** | **31** | **38** — dont `/admin/registers — console des caisses` (**11** cibles, **0** anomalie) |
| Contrôle de **couverture** du dépôt | — | `src/components/admin` entre dans `COVERAGE_DEPOSITS` : un fichier interactif du dépôt qui n'est **pas** relevé par écran fait **échouer** le garde-fou |

| Mutation | Régression introduite | Contrôle qui doit mordre | Exécution constatée |
| :--- | :--- | :--- | :--- |
| `M-A11Y-21` | L'écran `/admin/registers` est **retiré** du relevé par écran (`CRITICAL_SCREENS`) alors que son dépôt est **déclaré en couverture** | Contrôle **2 bis** — *couverture par dépôt* | `npm run quality:a11y` → **ÉCHEC**, sortie **1**, **7** anomalies : `[cible tactile non relevée par écran] src/components/admin/register-admin.tsx — 11 cible(s) interactive(s) mesurée(s) mais absente(s) du relevé par écran (CRITICAL_SCREENS)` (idem pour les **6** autres fichiers interactifs du dépôt) — le **faux vert** du périmètre est levé |
| `M-A11Y-22` | Une **cible nue** de **24 × 24 px** est déposée dans `src/components/admin/` (`h-6 w-6`) | Contrôle **2** — *cibles tactiles livrées* | `npm run quality:a11y` → **ÉCHEC**, sortie **1**, 1 anomalie : `[cible tactile sous 48 px] src/components/admin/zz-mutant-tmp.tsx:8 — <button> garantit une hauteur de 24 px` |

**Retour à l'état conforme** : les **2** mutations ont été **retirées** — le
fichier transitoire `src/components/admin/zz-mutant-tmp.tsx` a été
**supprimé** et l'entrée correspondante de `CRITICAL_SCREENS` **retirée** ;
`npm run quality:a11y` → **0 anomalie**, **334** cibles relevées,
**327** conformes (§ 9). `git status --porcelain` ne porte **aucune** trace
des mutations.

> **Aucune anomalie réelle n'a été trouvée** sur l'écran livré : les **11**
> cibles de `src/components/admin/register-admin.tsx` sont **conformes** (≥
> **48 × 48 px** en hauteur comme en largeur, contrastes **AA**) et les
> lignes du tableau portent une densité **confortable** (`min-h-row`,
> **48 px**) — jamais compacte. Le composant, qui est le dépôt de
> `p1-socle`, **n'a pas** eu à être modifié.

> **Une assertion datée devenait fausse — puis a été durcie.** La preuve
> `src/lib/__tests__/p12-line-popover.test.ts` (cas **(q)**, dépôt
> `p1-socle`) asserte les compteurs de la passe `P12.2` (« *Le total
> global n'a pas bougé* ») : elle a été **rendue fausse** par cette
> extension **légitime** du périmètre. L'agent recette **ne la contourne
> pas** : l'écart a été **consigné** (`AN-P13.3-1` — `docs/RECETTE.md` § 6 ·
> `docs/SIGNOFF.md` § 3.13) et le **correctif minimal** fourni.
>
> **Résolu le 2026-12-25 — la réserve est *clôturée*.** Les **compteurs
> globaux figés** (« 292 », « 288 ») ont été **remplacés par des bornes
> inférieures** (relevés **≥ 292**, conformes **≥ 288**) et l'**assertion
> spécifique** à la modale de ligne a été **conservée** (relevé **détaillé**
> : **12** cibles, **12** conformes, **0** exemptée) : l'intention de la
> preuve et son **critère de discrimination** sont **intacts** — si le
> garde-fou cessait de relever la modale, le cas reste **rouge**. **Cause** :
> l'extension **voulue** du périmètre de ce garde-fou (l'écran
> `/admin/registers` est désormais **réellement mesuré** : **292 → 334**
> cibles relevées, **288 → 327** conformes) — ce n'est **pas** une
> régression du produit. **Preuve** : `npm test` → **1 592** verts /
> **0** échec ; garde-fou `quality:a11y` → **334** cibles relevées /
> **327** conformes. Détail : `docs/RECETTE.md` § 6.

## 8. Anomalies et points à valider

| # | Anomalie | Gravité | Sous-lot / agent proposé | Correction minimale proposée |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P6.2-3` | La route **`/debts`** est déclarée dans la barre basse (`src/lib/shell/navigation.ts:171`) et dans la matrice de permissions (`src/server/auth/permissions.ts:103`), mais **aucune page** n'existe : `GET /debts` répond **404** (mesuré sur le serveur de production, session caissier authentifiée). L'entrée « Dettes » du geste de vente — une cible de **48 px**, conforme — **ne mène nulle part**. | **Moyenne** | `p1-socle` (navigation) / `p4-client` (page) | ✅ **Corrigée — sous-lot `P6.2 bis`** : `src/app/(admin)/debts/page.tsx` a été créée ; `GET /debts` répond **200** (mesuré par l'architecte sur le serveur de production, session `CASHIER`), l'écran rend la vue dettes (`FCT-703`) — liste triable 🟢🟡🔴, **jauge du plafond consommé**, relance WhatsApp, lien « Fiche client » ; **depuis `P7.2`**, l'**encaissement d'un remboursement** y est également proposé (bouton **≥ 48 px**, § 3) ; preuve `src/lib/__tests__/p62bis-http-proof.test.ts` (**6/6**, `P62BIS_HTTP_PROOF=1`). Les écrans `/debts` et `/customers` sont désormais **entièrement conformes** (§ 3). |
| `AN-P6.2-8` | Les **3** cibles de la § 6 ont une hauteur garantie mais une **largeur** non prouvable statiquement. | **Faible** | `p3-caisse` (composants de caisse) | ✅ **Corrigée — sous-lot `P7.3`** : classe **`min-w-touch`** (3rem = 48 px) ajoutée aux **2** pastilles de catégorie (`src/components/pos/category-filter.tsx:78` et `:100`) et classe **`min-w-0` retirée** du bouton de coupure rapide (`src/components/pos/quick-denominations.tsx:63`), qui conserve ainsi la garantie `min-w-touch` de la primitive `Button`. Les **3** réserves de largeur sont **supprimées** (**0** réserve, **280** cibles conformes) ; la correction est **bornée à la largeur** (ni hauteur, ni design, ni libellé, ni mise en page). Preuve : `src/lib/__tests__/p73-tactile-width.test.ts` (**8/8**, `P73_HTTP_PROOF=1`). **Le garde-fou est durci** : une largeur non garantie est désormais une **anomalie** (sortie **1**) et non une réserve — dents prouvées en § 7.1 (`M-A11Y-3`, `M-A11Y-4`). |
| `AN-P6.2-9` | Le **texte des liens en ligne** (par exemple « Retour » dans l'historique client) est **exempté** de la règle des 48 px : c'est l'exception « cible en ligne » de WCAG 2.5.8, mais elle **n'est pas** prouvée par le garde-fou (elle repose sur le style d=inline de l'élément). | **Faible** | `p4-client` / `p3-caisse` (composants concernés) | Si un lien en ligne devait devenir une action tactile, lui appliquer `min-h-touch min-w-touch`. **Aucune action requise** à ce stade : les liens en ligne sont des liens de navigation textuelle, pas des gestes de vente. |
| `AN-P10.4-1` | Le couple **`border` / `surface-2`** (bordure par défaut sur le plan 2) vaut **3,28:1** en thème clair (✅ 1.4.11) mais **2,62:1** en thème OLED — **sous le seuil 3:1** des composants graphiques (le dossier annonçait **2,82:1** : la valeur **re-mesurée** par le garde-fou fait foi, l'écart de **0,20** portant sur la référence du dossier, pas sur le fond — dans les deux cas le couple était **sous le seuil**). Le jeton `--border` du Mode ENEO (`240 5% 42%`) et le plan 2 (`240 4% 16%`) étaient **inchangés** depuis `P5.3` : ce n'était **pas** une régression de la phase 10, c'était un **couple jamais mesuré**. | **Faible** | `architecte` (arbitrage) / `p1-socle` (jetons) | ✅ **Corrigée — le 2026-12-21, par l'architecte** : le jeton OLED `--border` passe de `240 5% 42%` à **`240 5% 48%`** (`src/app/globals.css`, bloc `.dark`) ; le couple passe de **2,62:1** à **3,23:1** ≥ 3:1 (**Δ +0,61**). Le garde-fou `npm run quality:a11y` **mesure désormais** le couple — il était **volontairement absent** de la liste OLED parce qu'il rendait le garde-fou rouge sur un jeton inchangé ; les **deux** thèmes sont **symétriques** (**20 / 20** paires). La correction porte sur **un seul jeton** : la **pureté OLED** (`CTX-01`, `UI-09`) est préservée (aucune surface n'est touchée). **Vérifié** : `npm run quality:a11y` → **0 anomalie**, **40/40** couples ≥ AA. |
| `AN-P10.6-1` | Le **texte rouge d'erreur** posé sur le **fond discret rouge** (`text-destructive` sur `bg-destructive-subtle`) valait **5,04:1** en thème clair (✅ AA) mais **3,49:1** en thème OLED — **sous le seuil 4,5:1** du texte. Valeur **pré-existante** : la phase 10 ne l'a **pas** régressée (l'ancien `bg-destructive/10` mesurait le même **3,49:1**), mais la règle `CDC v2.32` (**AA**) s'applique. Le rôle `--destructive` (fond **solide** des boutons, texte blanc) reste **intact** : **4,80:1** en OLED. | **Moyenne** | `architecte` (jetons) / `p1-socle` (utilitaire Tailwind) / les agents des écrans concernés (échange de classe) | ✅ **Corrigée — le 2026-12-21, par l'architecte** : **nouveau rôle** `--destructive-text` (thème clair `0 72% 45%`, OLED `0 72% 68%`) + utilitaire Tailwind `text-destructive-text` (`tailwind.config.ts`), puis **échange de classe** dans les **26** fichiers où `text-destructive` coexistait avec `bg-destructive-subtle`. Le couple passe de **3,49:1** à **5,69:1** ≥ 4,5 (**Δ +2,20**) en OLED ; le thème clair reste à **5,04:1**. Le garde-fou **mesure désormais** ce couple dans les **deux** thèmes (il n'existait pas). **Vérifié** : le **sens de l'erreur** est **intact** dans les **26** fichiers (fond `bg-destructive-subtle`, bordure inchangée, `role="alert"` et `aria-live` inchangés — **0** non-conforme). |
| `AN-P10.6-2` | Les **16** occurrences restantes de `text-destructive` — le rôle **`--destructive`** employé comme **couleur de texte** — valent **≤ 4,15:1** sur les surfaces OLED (**4,15:1** sur le fond, **3,87:1** sur la carte, **3,77:1** sur la fenêtre surgissante, **3,31:1** sur le creux, **3,10:1** sur le plan 2) : **sous le seuil 4,5:1** du texte en Mode ENEO. En thème clair, le même rôle est **conforme** (**4,93:1** à **5,83:1**). Valeur **pré-existante** — le rôle `--destructive` OLED (`0 72% 51%`) est **inchangé** depuis `P5.3` et la phase 10 ne l'a **pas** régressé ; c'est la **première fois** que ces usages sont **mesurés**. | **Moyenne** | `architecte` (arbitrage) / les agents des écrans concernés (échange de classe) | **Consigné, non corrigé** — le correctif **minimal** est l'**échange de classe** `text-destructive` → `text-destructive-text` dans ces **16** occurrences (le rôle `--destructive-text` OLED vaut **6,76:1** sur le fond, **6,30:1** sur la carte, **6,14:1** sur la fenêtre surgissante, **5,39:1** sur le creux, **5,06:1** sur le plan 2 — tous ≥ 4,5) : le rôle `--destructive` **reste** le fond **solide** des boutons. **Aucune modification n'a été faite par ce lot** : les **16** occurrences sont hors du dépôt de `p6-recette` (`src/app/**`, `src/components/**`), et le garde-fou ne peut pas les mesurer sans devenir **rouge** sur un jeton inchangé — **décision attendue de l'architecte**. |

**Aucune anomalie `❌`** : aucune cible tactile sous 48 px — en hauteur comme
en largeur —, aucun contraste sous AA, aucune cible tactile servie par la
densité compacte.

> **La validation perceptive reste humaine.** La refonte du design system
> (« plus moderne et attrayant ») se juge **sur poste réel** : `/pos` et
> `/inventory`, **en plein soleil** et **en intérieur**. Le projet ne
> comporte **aucun navigateur piloté** (`D17` de `P5.1` interdit d'en
> ajouter une dépendance) : cette validation **n'est pas simulée** et **reste
> à faire par le chef de projet** — protocole `docs/RECETTE_TERRAIN.md`.

---

## 9. État final

| Contrôle | Résultat |
| :--- | :--- |
| `npm run quality:a11y` | **0 anomalie** — **334** cibles relevées · **327** conformes · **7** exemptées · **0** réserve de largeur · **48/48** couples de contraste ≥ AA (**24** par thème) · **9** régions compactes · **0** cible tactile servie par une ligne de 36 px · **6/6** rôles typographiques déclarés · **couverture hors-ligne** : **10** cibles mesurées · **couverture administration** : **42** cibles mesurées, dont **`/admin/registers` : 11** cibles · **modale de ligne** : **12** cibles · **12** conformes · **0** exemptée · **0** anomalie |
| Relevé de l'écran `/debts` | **3** cibles — sélecteur de tri, bouton « Fiche client », bouton « Encaisser un remboursement » (`P7.2`) — **0** sous 48 px, **0** réserve de largeur |
| Preuve `P7.3` | `src/lib/__tests__/p73-tactile-width.test.ts` — **8/8** (`P73_HTTP_PROOF=1`, serveur de production) |
| Preuve de contraste | `src/lib/__tests__/design-system-contrast.test.ts` — **36** paires recalculées (**19** clair + **17** OLED) + **12** alias de rôle vérifiés |
| Preuve de la modale de ligne | `src/lib/__tests__/p12-line-popover.test.ts` — **23** cas (dont **4** de garde-fou : relevé des **12** cibles, contrastes des surfaces, contrôle dédié câblé, **modalité exigeée dans la balise** du dialogue) |
| Contrôles structurels « une main » | barre basse ✅ · Bottom Sheet du panier ✅ · modale PIN Manager + clavier PIN 80 px ✅ · modale d'encaissement superposée ✅ · **modale de ligne centrée** (`P12.4`) ✅ |
| Mutations contrôlées | **20** introduites, **20** échecs constatés, **20** retirées (**4** historiques `P6.2`/`P7.3` + **5** extensions `P10.4` + **2** extensions du **2026-12-21** · paires de contraste + **3** extensions de la phase 11 + **4** extensions de la phase 12 (`P12.2`) + **2** extensions de la phase 12 (`P12.4`) — § 7.6, § 7.7) |
| Campagne de preuve | **46/46** itérations vertes · **296** tests joués (**264** + **32** décalages d'horloge) · `db:verify` **137/137** après **chacune** · **8 min 39 s** (relevé du **2026-12-23**, phase 12 — `P12.4`) |
| `git status --porcelain` | aucune mutation résiduelle (voir le rapport de livraison) |

> Les livrables voisins du sous-lot sont dans `docs/DURCISSEMENT.md` (6.3) et
> `docs/PERFORMANCE.md` (6.4). Le journal de recette des `16` critères
> (`docs/RECETTE.md`) et la matrice de couverture (`docs/COUVERTURE.md`)
> demeurent les livrables de `P6.1` : leurs verdicts **n'ont pas été modifiés**.
