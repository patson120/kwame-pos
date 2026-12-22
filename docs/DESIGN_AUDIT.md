# Dossier d'audit de design — KWAMÉ POS Super-App

> **La référence de la phase 10** — audit visuel et direction de design,
> **puis passe finale** de la spécification telle qu'elle a été **implémentée**.
>
> **Étape 1/5 — audit et direction (`P10.0`)** : ce dossier était alors
> **exclusivement descriptif**. Aucun fichier de code (`src/**`, `locales/**`,
> `prisma/**`, `tests/**`, `scripts/**`, configuration) n'a été modifié, aucun
> fichier contractuel n'a été touché, aucun verdict d'`AC` ni d'exigence n'a été
> changé.
>
> **Étape 5/5 — passe finale (`P10.5`) : le § 13** est **ajouté**. Il décrit la
> **spécification cible telle qu'elle a été implémentée** — et **non** telle
> qu'elle était prévue : **tout écart** entre la spécification du § 6 et le
> **livré** y est signalé. Il donne l'inventaire des **5 patterns** livrés et
> leur **emplacement**, et le **delta réel**, mesuré. Cette passe reste
> **documentaire** : aucun fichier de code, aucun fichier contractuel, aucun
> verdict d'`AC` ni d'exigence n'a été modifié.
>
> **Agent** `p6-recette` · **Dépôt** `docs/**` · **Fichier unique** `docs/DESIGN_AUDIT.md`.
>
> **Objet** : traiter le reproche du chef de projet — « *les designs des interfaces
> n'ont pas été rendus plus moderne et attrayant* » — en produisant la **base de
> décision** de la phase 10 : un inventaire chiffré des **22 écrans**, **3 directions**
> arbitrées, une **spécification cible** en valeurs réelles, l'analyse de **ce qui
> casse**, le **plan de la phase 10** et le **projet d'amendement CDC `v2.32`**
> — **ratifié et appliqué le 20/12/2026** (note de ratification, § 9).
>
> **Aucune capture d'écran n'est produite** : le projet ne comporte **aucun
> navigateur piloté** (ni `jsdom`, ni `happy-dom`, ni Playwright) et `D17` de `P5.1`
> interdit d'ajouter une dépendance. L'analyse porte **sur le code livré et sur les
> jetons** — c'est une limite **assumée et annoncée**, pas un angle mort (§ 2).

---

## Table des matières

1. [Périmètre et méthode](#1-périmètre-et-méthode)
2. [Limites de la mesure](#2-limites-de-la-mesure)
3. [Relevé global — confirmation, corrections et ajouts](#3-relevé-global--confirmation-corrections-et-ajouts)
4. [Inventaire des 22 écrans](#4-inventaire-des-22-écrans)
5. [Les 3 directions possibles — arbitrage chiffré](#5-les-3-directions-possibles--arbitrage-chiffré)
6. [Spécification cible — valeurs réelles](#6-spécification-cible--valeurs-réelles)
7. [Ce qui casse — mécanisme et correctif](#7-ce-qui-casse--mécanisme-et-correctif)
8. [Plan de la phase 10 — 5 sous-lots](#8-plan-de-la-phase-10--5-sous-lots)
9. [Amendement CDC `v2.32` — projet, ratifié et appliqué](#9-amendement-cdc-v232--projet-ratifié-et-appliqué)
10. [Contrôles exécutés et résultats chiffrés](#10-contrôles-exécutés-et-résultats-chiffrés)
11. [Écarts et points à valider](#11-écarts-et-points-à-valider)
12. [Ce que ce dossier **ne** fait pas](#12-ce-que-ce-dossier-ne-fait-pas)
13. [Passe finale — la spécification **telle qu'elle a été implémentée**](#13-passe-finale--la-spécification-telle-quelle-a-été-implémentée)

---

## 1. Périmètre et méthode

### 1.1 Ce qui est mesuré

| Périmètre | Élément | Volume mesuré | Source |
| :--- | :--- | ---: | :--- |
| Écrans | `src/app/**/page.tsx` | **22** | inventaire § 4 |
| Composants | `src/components/**/*.tsx` | **124** | inventaire § 4 |
| Primitives du design system | `src/components/ui/**` | **12** | `button` `card` `input` `select` `dialog` `badge` `label` `separator` `skeleton` `pin-pad` `reveal` `amount` |
| Feuille de style | `src/app/globals.css` | **201** lignes | jetons § 3, § 6 |
| Configuration Tailwind | `tailwind.config.ts` | **134** lignes | échelles § 3, § 6 |
| Preuves lisant le `className` | `src/lib/__tests__/p73-tactile-width.test.ts` | **1** fichier · **3** points d'analyse des classes (lignes 307, 359, 364) | § 7.2 |
| Preuves de contraste OLED | `src/lib/__tests__/shell-dark-theme.test.ts` | **7** cas | § 7.4 |

### 1.2 Méthode — **statique et reproductible**

La mesure est faite **sur le code livré et sur les jetons réellement servis** :

- **comptage** : `rg` sur `src/**` pour les classes, les rayons, les tailles de
  police, les états et les transitions ; `node` (lecture seule) pour le regroupement
  par écran ;
- **regroupement par écran** : pour chaque `page.tsx`, le graphe d'imports de
  `@/components/**` est parcouru sur **2 niveaux** ; les composants **propres** à
  l'écran sont distingués des **primitives partagées** (`ui/**`, `shell/**`), afin
  qu'aucun défaut de primitive ne soit compté **22 fois** ;
- **contraste** : la formule WCAG 2.1 (luminance relative) est **réimplémentée**
  à l'identique de `scripts/check-a11y.ts` (`relativeLuminance` +
  `contrastRatio`, lignes 701-739), et appliquée **au jeu de jetons cible** du § 6
  avant toute proposition ;
- **aucun nombre n'est estimé** : toute valeur chiffrée de ce dossier provient
  d'une exécution rapportée ici.

### 1.3 Ce que ce dossier **n'est** pas

- Ce n'est **pas** une implémentation : aucune classe n'est écrite, aucun
  composant n'est modifié. Le § 6 décrit des **valeurs**, pas du code.
- Ce n'est **pas** une modification du CDC : le § 9 porte le **projet**
  d'amendement `v2.32` que l'architecte a soumis au chef de projet, **ratifié
  et appliqué le 20/12/2026** (note de ratification, § 9) — **ce dossier**, lui,
  n'a modifié **aucun** fichier contractuel.
- Ce n'est **pas** un réexamen des verdicts : les **16 `AC`** et les **133**
  exigences gardent leur statut ; le bloc de signature `docs/SIGNOFF.md` § 7
  reste **intact**.

---

## 2. Limites de la mesure

| # | Limite | Conséquence | Ce qui est fait à la place |
| :--- | :--- | :--- | :--- |
| `L1` | **Aucun navigateur piloté** (ni `jsdom`, ni `happy-dom`, ni Playwright) ; `D17` de `P5.1` interdit d'ajouter une dépendance | **Aucune capture d'écran**, aucun rendu visuel, aucune mesure de décalage (jitter) ni de rendu réel des ombres | L'analyse porte sur **les classes et les jetons**. Les **valeurs** de la spécification cible (§ 6) sont **calculées** (WCAG 2.1) et **applicables**, mais leur **rendu visuel** reste **à valider sur poste réel** |
| `L2` | Les **ombres** ne sont pas rendues | On ne peut pas mesurer la « lourdeur » visuelle perçue | Les ombres sont décomposées **numériquement** (nombre de couches, alphas, présence du liseré blanc interne) — § 3.2 |
| `L3` | Les **textes anglais** sont mesurés sur la **chaîne source** ICU, pas sur le rendu rendu à l'écran | L'écart réel de largeur peut être **supérieur** à la mesure | La mesure est donnée comme un **minimum** ; la règle de fluidité (§ 7.5) est imposée **sans** se fier à la mesure |
| `L4` | Le **défilement**, le **chevauchement** et le **reflow** ne sont pas mesurables | Un débordement en FR/EN ne serait pas vu | La contrainte **« aucune largeur fixe »** est posée **par construction** dans la spécification (§ 7.5) |
| `L5` | Le **FPS** (60 FPS, `NFR-01`) n'est pas mesurable sans navigateur | La fluidité n'est pas quantifiable ici | Le § 6.7 borne le **coût** de rendu (transforms supprimés, transitions limitées aux couleurs et aux bordures) |

> **Conséquence sur le verdict.** Le reproche du chef de projet porte sur
> l'**apparence**. Cet audit mesure les **causes** de l'apparence (jetons, classes,
> échelles, états, patterns) — causes **vérifiables dans le code**. La **validation
> perceptive** (« est-ce plus moderne et attrayant ? ») reste **une décision
> humaine**, à prendre sur poste réel, à l'issue de `P10.2` et `P10.3`.

---

## 3. Relevé global — confirmation, corrections et ajouts

### 3.1 Confirmation du relevé de l'architecte

| Constat (brief § 2) | Verdict | Fait mesuré |
| :--- | :--- | :--- |
| Langage **neumorphique** daté | ✅ **confirmé** | `src/app/globals.css:58-74` : **5** ombres `--shadow-clay*` à **double diffusion + liseré blanc interne** (`inset 0 1px 0 rgba(255,255,255,.7)` à `.8` et `.85` sur les 3 niveaux principaux, `.22`/`.25` sur les ombres de marque). **39** fichiers du code livré portent `shadow-clay*`, **64** occurrences (hors `globals.css` et `tailwind.config.ts`) |
| **Pas de plan de surfaces** | ✅ **confirmé** | `--background` (argile `36 33% 95%`) · `--card` (blanc) · `--popover` (blanc) · `--secondary` (`36 24% 91%`) · `--muted` (`36 24% 92%`) : **5** valeurs, **3** niveaux utiles (`secondary` et `muted` sont à **1** point de luminance d'écart). La séparation se fait **par l'ombre**, pas par la surface |
| **Pas d'échelle typographique** | ✅ **confirmé**, **précisé** | **725** occurrences de taille de police : `text-sm` **374** (51,6 %) · `text-xs` **257** (35,4 %) · `text-lg` **34** · `text-2xl` **23** · `text-base` **21** · `text-xl` **7** · `text-3xl` **7** · `text-4xl` **2**. **86 %** du texte est en `sm`/`xs` : il n'existe **aucun** rôle `display`/`title`/`heading` distinct. `tracking` : **38** `tracking-tight` + **35** `tracking-wide`, **aucun** `tracking-normal` : pas d'échelle d'interlettrage |
| **Rayons homogènes** | ⚠️ **corrigé** — la valeur du brief est **inexacte** | `--radius: 1rem` ⇒ `rounded-2xl` = **24 px** (et non 16 px), `rounded-3xl` = **32 px**. Décompte réel : `rounded-2xl` **147** (24 px) · `rounded-3xl` **24** (32 px) · `rounded-full` **21** · `rounded-xl` **4** (20 px) · `rounded-t-3xl` **2** · `rounded-sm`/`lg`/`b-none` **1** chacun. **171 occurrences sur 2 rayons seulement (24 px et 32 px)** : l'homogénéité est réelle, mais par **deux** rayons très arrondis — c'est le **gonflement « clay »** du reproche, pire qu'un rayon unique |
| **Palette non structurée** | ✅ **confirmé** | HSL bruts en dur dans `globals.css` : **14** triplets (`36 33% 95%`, `240 6% 10%`, `163 94% 24%`…). **Aucune** échelle de neutres, **aucun** rôle de surface nommé. **28** occurrences de couleur Tailwind **brute** (`bg-amber-500`, `text-emerald-900`, `bg-emerald-100`…) dans **10** fichiers, hors jetons : la palette fuit en dur dans les écrans |
| **États peu systématiques** | ✅ **confirmé**, **chiffré** | `hover:` **19** occurrences dans **8** fichiers sur **124** composants ; `disabled:` **10** ; `active:` **3** ; `focus-visible:` **1** (la règle globale `globals.css:171-174`) ; famille `transition*` : **27** occurrences (`transition-colors` **15**, `transition-transform` **5**, `transition` nette **3**, `transition-[…]` arbitraire **3**, `transition-duration` **1**) ; `animate-*` : **7** (`animate-in` **3**, `animate-out` **3**, `animate-pulse` **1**). **0** `focus-visible:` dans les composants : le focus est **global**, donc cohérent, mais **non différencié** (pas de halo, pas d'anneau de marque) |
| **Pas de mode sombre « jour »** | ✅ **confirmé** | Le thème sombre **est** le Mode ENEO : `.dark` → `--background: 240 10% 4%` (`#09090B`). Il **n'existe pas** de mode sombre d'usage courant. Conséquence : **22** écrans, **1** seul thème d'usage ; le Mode ENEO reste un **OLED pur** (`CTX-01`, `UI-09`) |
| **Patterns métier absents** | ✅ **confirmé**, **chiffré** | Tuiles KPI + sparkline : **0** (`rg -i "kpi"` → **0** fichier) · squelettes de chargement : **2** occurrences, **2** fichiers, **tous deux sur la page vitrine `/`** — **0** sur les **21** écrans métier · états vides : **60** garde-fous de liste vide, mais **aucun** état vide **illustré** (WebP) en dehors de `/` · toasts : **0** (aucune bibliothèque, aucun composant ; les messages sont **en ligne**, `role="status"`/`role="alert"` : **73** occurrences) · en-têtes de tableau collants : **0** (les **11** tableaux de **8** écrans n'ont **aucun** `sticky` sur `<thead>`) · mode densité : **0** |

### 3.2 Décomposition numérique de l'« ombre »

| Ombre | Occurrences | Couches | Liseré blanc interne | Alpha max |
| :--- | ---: | :---: | :--- | ---: |
| `shadow-clay` | **19** | 2 diffusions + 1 inset | `rgba(255,255,255,.8)` | 0,28 |
| `shadow-clay-sm` | **16** | 2 diffusions + 1 inset | `rgba(255,255,255,.7)` | 0,16 |
| `shadow-clay-inset` | **26** | 2 insets | `rgba(255,255,255,.7)` | 0,14 |
| `shadow-clay-lg` | **6** | 2 diffusions + 1 inset | `rgba(255,255,255,.85)` | 0,32 |
| `shadow-clay-primary` | **6** | 2 diffusions + 1 inset | `rgba(255,255,255,.22)` | 0,55 |
| `shadow-clay-accent` | **2** | 2 diffusions + 1 inset | `rgba(255,255,255,.25)` | 0,50 |
| **Total** | **64** (+ **12** déclarations) | — | **100 %** des ombres portent un liseré | — |

> **Lecture.** Les **64** occurrences se répartissent sur **6** ombres, dont
> **4** portent le motif « double diffusion + liseré » à l'identique. C'est un
> **langage**, pas une accident : le supprimer revient à **changer d'identité
> visuelle**, ce qui est précisément l'objet de l'amendement § 9.

### 3.3 Décomposition numérique de l'« espace » et de la « densité »

| Échelle | Occurrences | Lecture |
| :--- | ---: | :--- |
| `p-2` (8 px) | **325** | padding « dense » dominante |
| `p-1` (4 px) | **145** | |
| `p-3` (12 px) | **144** | |
| `p-4` (16 px) | **128** | |
| `p-6` (24 px) | **34** | **réservé à la primitive `Card`** — l'« espace » n'est pas un système, c'est un héritage de Shadcn |
| `p-0` / `p-5` / `p-8` / `p-14` / `p-16` / `p-20` | **19** / **13** / **3** / **1** / **1** / **1** | |
| `gap-2` (8 px) | **292** | |
| `gap-1` (4 px) | **131** | |
| `gap-3` (12 px) | **115** | |
| `gap-4` (16 px) | **97** | |
| `gap-6` / `gap-5` / `gap-1.5` / `gap-8` / `gap-0.5` | **24** / **11** / **4** / **3** / **15** | **15** demi-pas de 2 px : l'alignement vertical des cartes n'est pas garanti |

> **Lecture.** **617** occurrences de padding sur **6** valeurs utiles et
> **15** demi-pas de gap : la « densité » n'est pas un réglage, c'est un
> **accident d'écriture**. Le § 6.8 pose une échelle à **4** valeurs.

### 3.4 Les 3 corrections apportées au relevé du brief

| # | Affirmation du brief | Mesure | Correction |
| :--- | :--- | :--- | :--- |
| `C1` | « `rounded-2xl` (**16 px**) partout » | `rounded-2xl` = **24 px** ; `rounded-3xl` = **32 px** ; **171** occurrences sur ces **2** rayons | **Valeur** erronée ; le constat (homogénéité) est **confirmé** et **aggravé** (deux rayons très arrondis, pas un) |
| `C2` | « **39** fichiers, **64** occurrences » de `shadow-clay` | **39** fichiers / **64** occurrences dans `src/**` (hors `globals.css` : 12 déclarations, et `tailwind.config.ts` : 6) ; **82** occurrences sur l'ensemble du dépôt | ✅ **Confirmé** à la lettre ; la décomposition § 3.2 est un ajout |
| `C3` | « les **14/14** contrastes OLED » | `quality:a11y` mesure **11** paires par thème → **11/11** OLED ; `shell-dark-theme.test.ts` ajoute **7** assertions OLED → **18** mesures OLED reproductibles | Le chiffre **14/14** est un **relevé historique** de `P5.3` (SUIVI #122). La mesure **reproductible du jour** est **11 paires** (garde-fou) + **7 assertions** (preuve) = **18**. Le § 6.5.2 conserve les **11** paires **inchangées** |

---

## 4. Inventaire des 22 écrans

### 4.1 Clé de lecture

- **Rôle** : `caisse` · `stock` · `clients` · `admin` · `auth` · `PWA` · `vitrine` · `rapport`.
- **Coût** : `S` (≤ 2 composants, aucune preuve lue) · `M` (3 à 8 composants, ou 1 preuve lue) ·
  `L` (> 8 composants, ou preuve multiple, ou état absent à créer).
- Les **défauts** sont classés par famille : `couleur` · `typographie` · `espace` ·
  `rayon` · `élévation` · `état` · `mouvement` · `pattern` · `densité` ·
  `accessibilité`. Le **comptage** est **mécanique** (§ 4.1.1) : chaque famille a
  **un** marqueur mesurable, et **une seule** unité.
- Les compteurs portent sur les **composants propres à l'écran** ; les défauts des
  primitives partagées (`ui/**`, `shell/**`) sont comptés **une seule fois**, au § 4.3.

#### 4.1.1 Marqueurs mesurés — définition mécanique

| Code | Marqueur (occurrence comptée dans le JSX livré) | Famille |
| :--- | :--- | :--- |
| `S` | `shadow-clay*` (toutes variantes) | `élévation` |
| `C` | classe de palette Tailwind **brute** (`bg-amber-500`, `text-emerald-900`…) | `couleur` |
| `K` | `rounded-2xl` (24 px) ou `rounded-3xl` (32 px) — les **2** rayons dominants | `rayon` |
| `T` | nombre de **tailles de police distinctes** employées, **moins 2** (le jeu minimal `body`/`caption`) | `typographie` |
| `B` | site d'appel `formatFCFA()` **hors** du composant `Amount` → montant **sans** chiffres tabulaires | `typographie` |
| `E` | `hover:` + `disabled:` + `active:` + `focus-visible:` | `état` |
| `M` | `transition*` + `animate-*` | `mouvement` |
| `Card` | `<Card` — la surface est la **carte** (plutôt qu'un plan nommé) | `couleur` / `espace` |
| `Tbl` | `<table` | `pattern` / `densité` |
| `Sk` | `<Skeleton` | `pattern` |
| `St` | `sticky` | `pattern` / `densité` |
| `Vide` / `Ch` / `Err` / `Ok` | garde-fou de liste vide · marqueur de chargement · marqueur d'erreur · marqueur de succès | `état` |

### 4.2 Inventaire

| # | Écran | Rôle | Surfaces | Composants propres | États (vide / charg / err / ok) | Marqueurs mesurés | Contraintes | Coût |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- | :--- | :---: |
| `E01` | `/` (vitrine) | vitrine | fond · carte ×33 · bouton · champ · liste déroulante · dialogue | 2 | 0 / 4 / 1 / 0 | `S1` `C0` `K2` `T4` `B1` `E0` `M0` `Card33` `Tbl0` `Sk2` `St0` | hors geste de vente · **i18n** · PWA | `S` |
| `E02` | `/login` | auth | fond · carte · champ · pavé PIN | 1 | 0 / 0 / 1 / 0 | `S0` `C0` `K1` `T0` `B0` `E0` `M0` `Card5` `Tbl0` `Sk0` `St0` | **48 px** · **AA** · clavier | `S` |
| `E03` | `/switch-cashier` | auth | fond · carte · champ · pavé PIN | 1 | 0 / 0 / 0 / 0 | `S0` `C0` `K0` `T0` `B0` `E0` `M0` `Card5` `Tbl0` `Sk0` `St0` | **48 px** · **AA** | `S` |
| `E04` | `/unauthorized` | auth | fond · carte | 1 | 0 / 0 / 0 / 0 | `S0` `C0` `K0` `T0` `B0` `E0` `M0` `Card5` `Tbl0` `Sk0` `St0` | **48 px** · **AA** | `S` |
| `E05` | `/pos` | caisse | fond · grille de tuiles · panier (panneau + bottom sheet) · modale paiement · modale PIN · bandeau hors-ligne | 17 | 8 / 1 / 3 / 2 | `S8` `C9` `K17` `T3` `B5` `E0` `M2` `Card0` `Tbl0` `Sk0` `St2` | **48 px** (280 cibles) · **AA** · **OLED** · **hors-ligne** · **FR/EN** · **impression** | `L` |
| `E06` | `/pos/shift` | caisse | fond · carte · formulaire · pavé · pavé de coupures | 3 | 2 / 0 / 1 / 1 | `S2` `C0` `K3` `T3` `B0` `E0` `M0` `Card8` `Tbl0` `Sk0` `St0` | **48 px** · **AA** · **horodatage** | `M` |
| `E07` | `/pos/refunds` | caisse | fond · carte · liste · dialogue PIN | 3 | 3 / 0 / 1 / 1 | `S0` `C2` `K4` `T1` `B1` `E0` `M0` `Card8` `Tbl0` `Sk0` `St0` | **48 px** · **AA** · **PIN Manager** | `M` |
| `E08` | `/reports/shifts` | rapport | fond · carte · **tableau** | 2 | 3 / 0 / 0 / 0 | `S3` `C0` `K4` `T1` `B0` `E0` `M0` `Card8` `Tbl1` `Sk0` `St0` | **48 px** · **AA** · **FR/EN** (colonnes) · **impression** | `M` |
| `E09` | `/reports/shifts/[id]` | rapport | fond · carte ×29 · **tableau** | 2 | 3 / 0 / 0 / 0 | `S1` `C2` `K3` `T1` `B2` `E0` `M0` `Card29` `Tbl1` `Sk0` `St0` | **48 px** · **AA** · **FR/EN** · **reçu § 13.1 hors périmètre UI** | `M` |
| `E10` | `/inventory` | stock | fond · carte ×22 · **dialogue** ×6 | 13 | 7 / 3 / 6 / 5 | `S1` `C0` `K20` `T1` `B12` `E0` `M0` `Card22` `Tbl0` `Sk0` `St0` | **48 px** · **AA** · **FEFO / J-30** | `L` |
| `E11` | `/inventory/movements` | stock | fond · carte · **tableau** | 3 | 3 / 3 / 0 / 0 | `S1` `C0` `K1` `T1` `B0` `E1` `M0` `Card4` `Tbl1` `Sk0` `St0` | **48 px** · **AA** · **FR/EN** (colonnes) | `M` |
| `E12` | `/suppliers` | stock | fond · carte ×12 · **dialogue** ×3 | 5 | 5 / 0 / 4 / 0 | `S0` `C0` `K11` `T2` `B12` `E0` `M0` `Card12` `Tbl0` `Sk0` `St0` | **48 px** · **AA** | `M` |
| `E13` | `/customers` | clients | fond · carte ×8 · liste | 8 | 2 / 6 / 3 / 0 | `S1` `C2` `K8` `T3` `B6` `E0` `M0` `Card8` `Tbl0` `Sk0` `St0` | **48 px** · **AA** · **FR/EN** | `M` |
| `E14` | `/customers/[id]` | clients | fond · carte ×16 · **tableau** | 2 | 3 / 0 / 0 / 0 | `S0` `C0` `K2` `T3` `B2` `E0` `M0` `Card16` `Tbl1` `Sk0` `St0` | **48 px** · **AA** · **FR/EN** | `M` |
| `E15` | `/debts` | clients | fond · carte ×4 · jauge | 5 | 1 / 3 / 1 / 0 | `S1` `C2` `K5` `T3` `B5` `E0` `M0` `Card4` `Tbl0` `Sk0` `St0` | **48 px** · **AA** · **plafond** | `M` |
| `E16` | `/admin/users` | admin | fond · carte ×10 · **dialogue** ×6 | 7 | 2 / 0 / 4 / 1 | `S1` `C0` `K7` `T1` `B0` `E0` `M0` `Card10` `Tbl0` `Sk0` `St0` | **48 px** · **AA** · **PIN** | `M` |
| `E17` | `/admin/roles` | admin | fond · **tableau** (matrice) | 2 | 1 / 0 / 1 / 0 | `S3` `C0` `K5` `T2` `B0` `E1` `M1` `Card0` `Tbl1` `Sk0` `St0` | **48 px** · **AA** · **FR/EN** (matrice) | `M` |
| `E18` | `/admin/settings` | admin | fond · carte ×4 · formulaire | 2 | 0 / 0 / 1 / 0 | `S0` `C0` `K1` `T1` `B0` `E0` `M0` `Card4` `Tbl0` `Sk0` `St0` | **48 px** · **AA** · **champ téléphone masqué CDC** | `S` |
| `E19` | `/admin/expenses` | admin | fond · carte ×12 · formulaire | 3 | 2 / 0 / 1 / 0 | `S0` `C0` `K2` `T1` `B0` `E0` `M0` `Card12` `Tbl0` `Sk0` `St0` | **48 px** · **AA** | `M` |
| `E20` | `/admin/audit` | admin | fond · carte ×12 · **tableaux** ×2 | 5 | 6 / 4 / 1 / 0 | `S0` `C0` `K0` `T2` `B0` `E0` `M0` `Card12` `Tbl2` `Sk0` `St0` | **48 px** · **AA** · **append-only (`SEC-01`)** · **FR/EN** | `M` |
| `E21` | `/analytics` | rapport | fond · carte ×44 · **graphiques** ×2 | 12 | 7 / 3 / 1 / 1 | `S0` `C2` `K1` `T3` `B3` `E0` `M0` `Card44` `Tbl2` `Sk0` `St0` | **48 px** · **AA** · **Recharts** · **impression** | `L` |
| `E22` | `/analytics/print` | rapport | **fond blanc, terminal d'impression** | 2 | 2 / 0 / 0 / 0 | `S0` `C0` `K0` `T2` `B0` `E0` `M0` `Card0` `Tbl2` `Sk0` `St0` | **hors périmètre UI** — format **42 colonnes / 42 tirets** (`TEMPLATE_RECU.md`, `FCT-407`) · ne **doit pas** recevoir la refonte | `S` |
| — | **Total (22 écrans)** | — | — | **106** | 60 / 27 / 30 / 11 | `S23` `C19` `K97` `T38` `B49` `E2` `M3` `Card249` `Tbl11` `Sk2` `St2` | — | — |

> **Numérotation.** Les écrans sont numérotés `E01`→`E22` **dans l'ordre du
> périmètre** ; l'identifiant d'un écran ne change pas, même si la liste évolue.
>
> **Lecture des marqueurs.** `E` (états) est **quasi nul** sur les composants
> propres : les états existent, mais **portés par les primitives** (`Button`,
> `Input`, `Select`). C'est la mesure qui fonde le § 6.8 : le travail n'est pas
> d'**ajouter** des états partout, il est de les **répéter** sur les surfaces qui
> n'en ont pas (`Card`, lignes de liste, lignes de tableau).
> `B` (montants sans chiffres tabulaires) est le marqueur le plus **concentré** :
> **49** sites sur les composants propres, pour un total de **70** sur `src/**`.

### 4.3 Les primitives partagées — un seul relevé, pas vingt-deux

| Primitive | Fichier | Rayon | Élévation | États | Mouvement | Familles concernées |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `Button` | `src/components/ui/button.tsx` | `rounded-2xl` (24 px) | `shadow-clay` (+`accent`, `sm`, `inset`, `primary`) | `hover:` ×6 · `disabled:` ×2 · `active:` ×1 · `focus-visible:` **0** (global) | `transition-[transform,box-shadow,background-color,color]` `duration-200` | `rayon` 1 · `élévation` 3 · `état` 2 · `mouvement` 2 · `accessibilité` 1 |
| `Card` | `src/components/ui/card.tsx` | `rounded-3xl` (32 px) | `shadow-clay` | `hover:` **0** · `disabled:` **0** · `focus-visible:` **0** | **aucune** | `rayon` 1 · `élévation` 2 · `état` 2 · `mouvement` 1 |
| `Input` | `src/components/ui/input.tsx` | `rounded-2xl` (24 px) | `shadow-clay-inset` | `disabled:` ×2 · `focus-visible:` **0** | `transition-colors` | `rayon` 1 · `élévation` 1 · `état` 2 · `mouvement` 1 |
| `Select` | `src/components/ui/select.tsx` | `rounded-2xl` / `rounded-xl` | `shadow-clay-inset` / `shadow-clay-lg` | `data-[highlighted]` · `data-[disabled]` | `transition-colors` | `rayon` 2 · `élévation` 2 · `état` 1 |
| `Dialog` | `src/components/ui/dialog.tsx` | `rounded-3xl` (32 px) | `shadow-clay-lg` | Radix `data-[state]` | `animate-in/out` | `rayon` 1 · `élévation` 2 · `mouvement` 1 · `accessibilité` 1 |
| `Badge` | `src/components/ui/badge.tsx` | `rounded-full` | **aucune** | `hover:` **0** | `transition-colors` | `couleur` 4 (variantes Tailwind brutes) · `état` 1 · `mouvement` 1 |
| `Label` | `src/components/ui/label.tsx` | — | — | `peer-disabled:` | — | `typographie` 1 (13/14 px, hors échelle) |
| `Separator` | `src/components/ui/separator.tsx` | — | — | — | — | `couleur` 1 (`bg-border` : **1 px**, sans hiérarchie) |
| `Skeleton` | `src/components/ui/skeleton.tsx` | `rounded-2xl` | `shadow-clay-inset` | — | `animate-pulse` | `mouvement` 1 (non respecté par `prefers-reduced-motion` **au niveau composant**) |
| `PinPad` | `src/components/ui/pin-pad.tsx` | `rounded-3xl` | `shadow-clay` / `shadow-clay-inset` | `disabled:` ×2 · `active:` ×1 | `transition-[transform,box-shadow]` | `rayon` 1 · `élévation` 2 · `mouvement` 1 |
| `Reveal` | `src/components/ui/reveal.tsx` | — | — | — | `framer-motion` **450 ms** | `mouvement` 2 (seul usage de Framer Motion : **1** fichier) |
| `Amount` | `src/components/ui/amount.tsx` | — | — | — | — | `typographie` 1 (`tabular-nums` **ici seulement**) |

### 4.4 Comptage des défauts par famille — **ce qui dimensionne la phase**

> **Règle de comptage.** Chaque famille a **un** marqueur (§ 4.1.1) et **une**
> unité. Les trois dernières lignes sont des **manques** (éléments à **créer**),
> non des occurrences à corriger : elles sont comptées **séparément** et ne sont
> **pas** sommées avec les occurrences.

#### 4.4.1 Occurrences à corriger (unité : **site de code**)

| Famille | Marqueur | Total `src/**` | dont composants propres aux **22** écrans | Sous-lot |
| :--- | :--- | ---: | ---: | :---: |
| `couleur` | `C` — palette Tailwind brute hors jetons | **28** (10 fichiers) | **19** | `P10.1` + `P10.2`/`P10.3` |
| `typographie` | `T` (tailles distinctes − 2) + `B` (sites `formatFCFA()` hors `<Amount>`) | **6 + 70 = 76** | **38 + 49 = 87** | `P10.1` |
| `espace` | valeurs de padding distinctes − 2 + valeurs de gap distinctes − 2 | **5 + 9 = 14** | **2 + 63 = 65** | `P10.1` |
| `rayon` | `K` — `rounded-2xl` / `rounded-3xl` (les 2 rayons dominants) | **171** | **97** | `P10.1` |
| `élévation` | `S` — `shadow-clay*` | **64** (39 fichiers) | **23** | `P10.1` |
| `état` | `E` — `hover:` + `disabled:` + `active:` + `focus-visible:` | **33** (19 + 10 + 3 + 1) | **2** | `P10.1` |
| `mouvement` | `M` — `transition*` + `animate-*` | **27 + 7 = 34** | **3** | `P10.1` |
| | | | | |
| **Total occurrences** | | **≈ 420** | **≈ 300** | |

#### 4.4.2 Manques à créer (unité : **élément absent**)

| Famille | Manque mesuré | Quantité | Sous-lot |
| :--- | :--- | ---: | :---: |
| `pattern` | tuile KPI + sparkline | **0** sur **22** écrans → **22** à créer | `P10.2` / `P10.3` |
| `pattern` | squelette de chargement | **2** (vitrine seule) → **21** écrans métier sans squelette | `P10.2` / `P10.3` |
| `pattern` | toast / notification éphémère | **0** → **1** primitive | `P10.3` |
| `pattern` | en-tête de tableau collant | **0** sur **11** tableaux → **11** | `P10.2` / `P10.3` |
| `pattern` | état vide illustré (WebP) | **0** hors vitrine → **21** | `P10.2` / `P10.3` |
| `densité` | mode compact (36 px) | **0** → **1** système | `P10.1` |
| `densité` | tableau sans en-tête collant | **11** | `P10.2` / `P10.3` |
| `accessibilité` | anneau de focus **différencié** (halo 4 px) | **0** → **1** règle globale à enrichir | `P10.1` |
| `accessibilité` | cible tactile sous 48 px | **0** — **aucun** travail | — |
| `accessibilité` | couple de contraste sous AA | **0** — **aucun** travail | — |

> **Lecture.** Les **≈ 420** occurrences ne sont pas **420** travaux : un défaut de
> primitive (le rayon de `Card`, l'ombre de `Button`) se propage à **tous** les
> écrans qui l'emploient. C'est exactement pourquoi `P10.1` (fondations +
> primitives) est le sous-lot le plus rentable : il traite **la quasi-totalité**
> des occurrences avec **12** fichiers, contre **≈ 300** occurrences réparties sur
> **106** composants d'écran.
>
> **Ordre de grandeur.** `P10.1` : **12** fichiers pour **≈ 200** occurrences.
> `P10.2` + `P10.3` : **≈ 118** fichiers (22 pages + 96 composants propres) pour
> **≈ 100** occurrences restantes et **75** manques à créer. `P10.4` : **0**
> fichier de production, **8** garde-fous
> rejoués. `P10.5` : **4** documents + **1** amendement CDC.

---

## 5. Les 3 directions possibles — arbitrage chiffré

### 5.1 Les trois directions

| | **A — Surfaces hiérarchisées** (recommandée) | **B — Identité clay 3D conservée et raffinée** | **C — Refonte radicale** (type Linear / Shopify Polaris 2025) |
| :--- | :--- | :--- | :--- |
| **Principe** | plans de surfaces (`bg` / `surface-1` / `surface-2` / `raised` / `sunken`), bordures 1 px, **élévation 2 niveaux**, liseré interne **supprimé** ; le clay reste **accent** | on garde les ombres 3D multi-couches, on raffine la palette, la typo, les états | aplats, contraste élevé, bordures nettes, très peu d'ombre |
| **Identité CDC** | **à amender** (le § 4 décrit « ombres 3D multi-couches ») | **intacte** | **à amender** (contredit « Claymorphism 3D ») |
| **Lisibilité sur écran bas** | **excellente** (contraste de surface, pas de dépendance à l'ombre) | **bonne** (sombre et lisible) | **excellente** |

### 5.2 Arbitrage chiffré

| Critère (pondération) | **A** | **B** | **C** |
| :--- | :---: | :---: | :---: |
| **Coût en sous-lots** | **5** (`P10.1`→`P10.5`) | **3** (`P10.1` partiel + `P10.2` + `P10.3` léger) | **5** + une refonte non budgétée |
| **Fichiers de code touchés** | **~140** (12 primitives + 128 écrans/`) | **~40** (12 primitives + tweaks) | **~300** (les **124** composants réécrits) |
| **Occurrences de défauts traitées** | **≈ 420 / ≈ 420** | **≈ 200 / ≈ 420** (l'élévation et le rayon restent) | **≈ 420 / ≈ 420** |
| **Manques à créer traités** | **76 / 76** | **≈ 20 / 76** | **76 / 76** |
| **Écarts de preuve introduits** | **0** (mécanique : § 7) | **0** | **élevé** : **192** preuves à rejouer, **3** preuves de classes à réécrire |
| **Risque sur les 280 cibles tactiles** | **faible** — le mécanisme (`min-h-touch` / `min-w-touch`) est **conservé** | **faible** | **élevé** — chaque primitive réécrite réouvre le calcul de hauteur et de largeur |
| **Risque sur les 22/22 contrastes** | **faible** — les 11 paires sont **recalculées** avant application | **faible** | **moyen** — de nouveaux tokens, donc de nouvelles paires à prouver |
| **Risque OLED (11/11 + 7 assertions)** | **nul** — le thème `.dark` est **inchangé** (§ 6.5.2) | **faible** | **moyen** |
| **Risque i18n FR/EN** | **faible** — la fluidité est imposée par construction | **faible** | **moyen** |
| **Impact sur le précache PWA** | **1 re-génération** (`sw.js`, **75** entrées → nombre de chunks) | **1 re-génération** | **1 re-génération** + chunks entièrement différents |
| **Conformité au CDC** | **amendement `v2.32` requis** | **intacte** | **amendement `v2.32` requis** |
| **Effet sur le reproche du chef de projet** | **direct** — le « clay daté » disparaît, l'**identité** reste (WebP, 3D, marque) | **faible** — l'apparence reste celle d'aujourd'hui | **fort**, mais au prix de l'identité 3D |

### 5.3 Verdict

> **Direction retenue : `A` — Surfaces hiérarchisées.**
>
> **Pourquoi `A` et non `B`** : `B` ne traite qu'environ **la moitié** des
> occurrences et laisse
> en place **exactement** ce qui est reproché — l'ombre double à liseré blanc
> (**64** occurrences, **100 %** avec liseré) et les rayons de **24 / 32 px**
> (**171** occurrences). `B` est un **repli** : c'est la direction à retenir
> **si** le chef de projet refuse l'amendement `v2.32`.
>
> **Pourquoi `A` et non `C`** : `C` traite le même volume de défauts que `A`
> (**≈ 420** occurrences et **76** manques) pour **~2×** le coût, avec un risque
> **élevé** sur les **192**
> fichiers de preuve, les **280** cibles tactiles et les **18** mesures OLED.
> `C` contredit en outre l'identité 3D du CDC (`UI-01`, `UI-02`), qui est un
> **actif de marque** : les visuels WebP, la mascotte, le splash.
>
> **Pourquoi `A` est tenable** : les **deux** invariants les plus sensibles du
> produit — les **280** cibles ≥ 48 px et les contrastes **AA** — sont **portés
> par des mécanismes**, pas par des classes d'apparence : `min-h-touch` /
> `min-w-touch` dans `tailwind.config.ts`, et un **calcul WCAG** dans
> `scripts/check-a11y.ts`. `A` **conserve les deux mécanismes** et ne change que
> l'apparence. C'est le point décisif de l'arbitrage.

---

## 6. Spécification cible — valeurs réelles

> **Compatibilité des jetons.** Les noms de jetons **existants**
> (`background` `card` `popover` `secondary` `muted` `primary` `accent`
> `destructive` `border` `input` `ring`) sont **conservés** comme **couche de
> compatibilité** : `scripts/check-a11y.ts` (lignes 789-801) lit ces **noms
> exacts** pour ses **11** paires de contraste, et `design-system.test.ts`
> (lignes 52-70) lit `--brand-emerald`, `--brand-amber`, `--brand-oled`,
> `--accent`. Les **nouveaux** noms de surfaces (§ 6.1) sont des **alias** des
> jetons existants — **aucun renommage** n'est nécessaire, **aucune preuve**
> ne casse.

### 6.1 Surfaces

| Rôle | Jeton **nouveau** (alias) | Jeton **existant** | Valeur claire | Valeur OLED | Rôle |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Fond d'application | `--surface-bg` | `--background` | `220 25% 97%` → **`#F5F7F9`** | `240 10% 4%` → **`#09090B`** (inchangé) | plan 0 — la toile |
| Surface 1 (élément, carte, liste) | `--surface-1` | `--card` | `0 0% 100%` → **`#FFFFFF`** | `240 5% 8%` → **`#131315`** (inchangé) | plan 1 — **l'élément** |
| Surface 2 (élément secondaire, en-tête de bloc) | `--surface-2` | `--secondary` | `220 20% 95%` → **`#F0F1F5`** | `240 4% 16%` → **`#27272A`** (inchangé) | plan 2 — l'élément **sur** la surface 1 |
| Surface enfoncée (creux, champ, squelette) | `--surface-sunken` | `--muted` | `220 20% 93%` → **`#EAECF1`** | `240 4% 14%` → **`#222225`** (inchangé) | plan 2 inverse — le creux |
| Surface surélevée (popover, dialogue, menu) | `--surface-raised` | `--popover` | `0 0% 100%` → **`#FFFFFF`** | `240 5% 9%` → **`#161618`** (inchangé) | plan 3 — **au-dessus** de tout |
| Voile | `--overlay` | (nouveau) | `240 10% 8%` à **60 %** | `0 0% 0%` à **72 %** | fond de modale |

**Règle de plan (à appliquer par `P10.1`)** : *une surface est identifiée par son
**plan** (0 → 3) et par sa **bordure 1 px**, **jamais** par une ombre*. L'ombre ne
dit plus **quelle** surface on regarde — elle dit **à quelle distance** on est.

### 6.2 Bordures

| Rôle | Jeton | Valeur claire | Hex | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Bordure discrète | `--border-subtle` (nouveau) | `220 13% 88%` | **`#DCDFE4`** | séparateur, filet de tableau, bordure de ligne |
| Bordure par défaut | `--border` | `220 12% 54%` | **`#7C8598`** | bordure de carte, de champ, de bouton `outline` |
| Bordure forte | `--input` | `220 14% 40%` | **`#586174`** | bordure de **champ de saisie** (seuil 1.4.11 : 3:1) |

**Épaisseur : 1 px, partout, sans exception.** Les bordures actuelles font **1 px**
(`border` par défaut Tailwind) : **rien ne change** d'épaisseur, seul le **contraste**
change (l'argile `28 12% 50%` → le slate `220 12% 54%`).

### 6.3 Élévation — **2 niveaux + dialogue**

> **Changement de mécanisme.** Les **6** ombres `shadow-clay*` sont **remplacées**
> par **3** ombres, **sans liseré blanc interne**. Le liseré est la signature
> « neumorphique datée » : il disparaît.

| Jeton | Valeur | Usage | Occurrences |
| :--- | :--- | :--- | ---: |
| `--elev-1` | `0 1px 2px rgba(15,23,42,.06), 0 1px 3px rgba(15,23,42,.10)` | carte, en-tête de bloc, ligne surélevée | ~**249** (`<Card>`) |
| `--elev-2` | `0 4px 12px rgba(15,23,42,.08), 0 2px 4px rgba(15,23,42,.06)` | popover, liste déroulante, bottom sheet, barre basse flottante | ~**12** |
| `--elev-3` | `0 24px 48px -12px rgba(15,23,42,.22), 0 8px 16px -8px rgba(15,23,42,.12)` | dialogue, modale PIN, paiement | ~**9** |

**Règles** :

- **aucun** `inset` — le liseré interne disparaît (**64** occurrences traitées) ;
- **aucune** ombre portée au survol d'une surface (elle ne change pas de plan) ;
- l'ombre est portée **uniquement** par les surfaces **hors plan** (popover, dialogue) ;
- en thème OLED, l'ombre est **réduite** à `0 0 0 .5` (une dalle OLED n'a pas de
  diffusion) — les surfaces se distinguent par la **bordure**, pas par l'ombre.

### 6.4 Rayons — par rôle

| Rôle | Jeton Tailwind | Valeur | Éléments |
| :--- | :--- | ---: | :--- |
| Contrôle (bouton, pastille, chip) | `r-control` | **12 px** | `Button`, `Badge`, pastilles de catégorie, chips de filtre |
| Champ (saisie, select) | `r-field` | **10 px** | `Input`, `SelectTrigger`, `textarea` |
| Carte (bloc, panneau, tuile) | `r-card` | **16 px** | `Card`, tuile produit, fiche produit, panneau |
| Dialogue (modale, feuille basse) | `r-dialog` | **20 px** | `Dialog`, `payment-modal`, `pin-manager-dialog`, bottom sheet |
| Pastille | `r-pill` | **9999 px** | badges, pastilles d'état, indicateurs |

> **Gain :** les **171** occurrences sur 24 / 32 px deviennent des rayons
> **proportionnés au rôle** (10 → 20 px). Le « clay » qui looked « gonflé »
> disparaît — c'est le principal contributeur visuel au reproche.

### 6.5 Couleur

#### 6.5.1 Marque — **conservée** (`UI-03`)

| Jeton | Valeur | Hex | Statut |
| :--- | :--- | :--- | :--- |
| `--brand-emerald` | `5 150 105` | **`#059669`** | ✅ **conservé** — prouvé par `design-system.test.ts:52-55` |
| `--brand-amber` | `245 158 11` | **`#F59E0B`** | ✅ **conservé** — `design-system.test.ts:56-60` (et `--accent` **identique**) |
| `--brand-oled` | `9 9 11` | **`#09090B`** | ✅ **conservé** — `design-system.test.ts:61-64` |

#### 6.5.2 Rôles — **thème clair**

| Rôle | Jeton | HSL | Hex | Blanc/texte dessus |
| :--- | :--- | :--- | :--- | ---: |
| Texte principal | `--foreground` | `222 25% 12%` | `#171C26` | — |
| Texte atténué | `--muted-foreground` | `220 9% 42%` | `#616875` | — |
| Texte sur `surface-2` | `--secondary-foreground` | `222 25% 16%` | `#1F2533` | — |
| Action principale | `--primary` | `163 94% 24%` | `#047756` | **5,56:1** ✅ |
| Alerte / accent | `--accent` | `245 158 11` | `#F59E0B` | **8,70:1** ✅ (inchangé) |
| Destructif | `--destructive` | `0 72% 45%` | `#C52020` | **5,83:1** ✅ |
| Focus | `--ring` | `163 94% 30%` | `#05946C` | — |

> **Sur le rouge destructif.** Le brief propose de « moderniser » le rouge. **Mesure :
> ce n'est pas la teinte qui pose problème, c'est le rôle.** En thème OLED, le
> couple `destructive-foreground / destructive` est à **4,80:1** — c'est la marge
> **la plus faible** des **18** mesures OLED (§ 6.5.4) : **déplacer la teinte
> ferait tomber ce couple sous AA**. La proposition est donc : **teinte inchangée**,
> **rôle explicite** avec **3 variantes** au lieu d'un aplat unique :
> `--destructive` (solide) · `--destructive-hover` · `--destructive-subtle`
> (fond `destructive` à **12 %** + texte `destructive`). La « modernisation » est
> **systématique**, pas chromatique.

#### 6.5.3 Contrastes vérifiés — thème clair (calcul WCAG 2.1, § 6.1-6.2)

| # | Couple | Ratio | Seuil | Verdict |
| :--- | :--- | ---: | ---: | :--- |
| 1 | `foreground` / `surface-bg` | **15,89:1** | 4,5 | ✅ AAA |
| 2 | `foreground` / `surface-1` | **17,07:1** | 4,5 | ✅ AAA |
| 3 | `foreground` / `surface-2` | **15,12:1** | 4,5 | ✅ AAA |
| 4 | `muted-foreground` / `surface-bg` | **5,22:1** | 4,5 | ✅ AA |
| 5 | `muted-foreground` / `surface-1` | **5,61:1** | 4,5 | ✅ AA |
| 6 | `muted-foreground` / `surface-2` | **4,97:1** | 4,5 | ✅ AA |
| 6 bis | `muted-foreground` / `surface-sunken` (= `muted`) | **4,74:1** | 4,5 | ✅ AA |
| 7 | `secondary-foreground` / `surface-2` | **13,57:1** | 4,5 | ✅ AAA |
| 8 | `primary-foreground` / `primary` | **5,56:1** | 4,5 | ✅ AA |
| 9 | `destructive-foreground` / `destructive` | **5,83:1** | 4,5 | ✅ AA |
| 10 | `accent-foreground` / `accent` | **8,70:1** | 4,5 | ✅ AAA |
| 11 | `border-default` / `surface-bg` | **3,45:1** | 3,0 | ✅ (1.4.11) |
| 12 | `border-default` / `surface-1` | **3,71:1** | 3,0 | ✅ (1.4.11) |
| 13 | `border-default` / `surface-2` | **3,28:1** | 3,0 | ✅ (1.4.11) |
| 14 | `border-strong` / `surface-bg` | **5,79:1** | 3,0 | ✅ (1.4.11) |
| 15 | `ring` / `surface-bg` | **3,58:1** | 3,0 | ✅ (focus) |
| 16 | `ring` / `surface-1` | **3,85:1** | 3,0 | ✅ (focus) |
| 17 | `ring` / `surface-2` | **3,41:1** | 3,0 | ✅ (focus) |
| 18 | `ring` / `surface-sunken` | **3,25:1** | 3,0 | ✅ (focus) |
| 19 | `foreground` / `surface-raised` (= `popover`) | **17,07:1** | 4,5 | ✅ AAA |

> **Les 11** paires lues par `scripts/check-a11y.ts` (lignes 789-801) sont **toutes**
> couvertes par le tableau ci-dessus, avec **19** paires au total — **8** de
> plus que le garde-fou n'en contrôle aujourd'hui. `P10.1` **ajoute** ces 8 paires
> au garde-fou (dépôt `p6-recette`) : la marge est **vérifiée**, pas supposée.
>
> **Correspondance avec les paires du garde-fou** (`scripts/check-a11y.ts:789-801`) :
> `fg/fond` → lignes 1 · `carte` → 2 · `popover` → 19 · `primaire` → 8 ·
> `secondaire` → 7 · `atténué` → **6 bis** (`muted-foreground` / `muted` =
> `surface-sunken`) · `accent` → 10 · `destructeur` → 9 · `bordure` → 11 ·
> `champ` → 14 · `focus` → 15. **Aucune** paire du garde-fou n'est laissée sans
> correspondant.

#### 6.5.4 Contrastes vérifiés — thème OLED (Mode ENEO, **inchangé**)

| # | Couple | Ratio | Seuil | Verdict |
| :--- | :--- | ---: | ---: | :--- |
| 1 | `foreground` / `background` | **18,25:1** | 4,5 | ✅ AAA |
| 2 | `card-foreground` / `card` | **17,02:1** | 4,5 | ✅ AAA |
| 3 | `popover-foreground` / `popover` | **16,58:1** | 4,5 | ✅ AAA |
| 4 | `muted-foreground` / `muted` | **7,70:1** | 4,5 | ✅ AAA |
| 5 | `muted-foreground` / `card` | **9,00:1** | 4,5 | ✅ AAA |
| 6 | `muted-foreground` / `secondary` | **7,23:1** | 4,5 | ✅ AAA |
| 7 | `secondary-foreground` / `secondary` | **13,66:1** | 4,5 | ✅ AAA |
| 8 | `primary-foreground` / `primary` | **10,04:1** | 4,5 | ✅ AAA |
| 9 | `destructive-foreground` / `destructive` | **4,80:1** | 4,5 | ✅ AA |
| 10 | `accent-foreground` / `accent` | **8,97:1** | 4,5 | ✅ AAA |
| 11 | `border` / `background` | **3,50:1** | 3,0 | ✅ (1.4.11) |
| 12 | `input` / `background` | **3,78:1** | 3,0 | ✅ (1.4.11) |
| 13 | `ring` / `background` | **10,36:1** | 3,0 | ✅ (focus) |
| 14 | `ring` / `card` | **9,66:1** | 3,0 | ✅ (focus) |
| 15 | `ring` / `secondary` | **7,76:1** | 3,0 | ✅ (focus) |
| 16 | `foreground` / `secondary` | **13,33:1** | 4,5 | ✅ AAA |
| 17 | `foreground` / `muted` | **14,20:1** | 4,5 | ✅ AAA |

> **Le thème OLED ne change pas.** C'est un point fort de la direction `A` : les
> **17** paires OLED ci-dessus sont **les valeurs actuelles** (§ 10, `quality:a11y`).
> Le Mode ENEO reste un **OLED pur** (`CTX-01`) : `--background` reste `#09090B`,
> aucune surface claire n'est introduite, la bascule reste **instantanée**
> (la classe `dark` est appliquée **avant** l'hydratation, script inline).

### 6.6 Typographie

| Rôle | Taille / interligne | Graisse | `tracking` | Classe Tailwind cible | Occurrences actuelles à migrer |
| :--- | :--- | :---: | :--- | :--- | ---: |
| `display` | **30 / 36** | 600 | `-0,02em` | `text-[30px] leading-9 tracking-[-0.02em] font-semibold` | `text-4xl` **2** · `text-3xl` **7** |
| `title` | **20 / 28** | 600 | `-0,01em` | `text-xl leading-7 tracking-[-0.01em] font-semibold` | `text-2xl` **23** |
| `heading` | **16 / 24** | 600 | `0` | `text-base leading-6 font-semibold` | `text-lg` **34** |
| `body` | **15 / 22** | 400 | `0` | `text-[15px] leading-[22px]` | `text-base` **21** · `text-sm` **374** |
| `label` | **13 / 18** | 500 | `+0,01em` | `text-[13px] leading-[18px] font-medium tracking-[0.01em]` | (aucune — `Label` est à `text-sm`) |
| `caption` | **12 / 16** | 400 | `+0,02em` | `text-xs leading-4 tracking-[0.02em]` | `text-xs` **257** |

- **Échelle de type : 1,25** — les six corps sont ceux du tableau ; l'**écart**
  entre deux corps consécutifs est d'environ **1,25** (`caption` 12 → `label` 13 →
  `body` 15 → `heading` 16 → `title` 20 → `display` 30), la progression n'étant
  volontairement **pas** géométrique sur les deux plus petits corps (lisibilité).
- **Interligne** : **1,20 ×** pour `display` (36/30) · **1,40 ×** pour `title`
  (28/20) · **1,50 ×** pour `heading` (24/16) · **1,47 ×** pour `body` (22/15) ·
  **1,38 ×** pour `label` (18/13) · **1,33 ×** pour `caption` (16/12) — soit
  **≥ 1,33 ×** partout, hors `display` (30 px : l'œil suit le bloc).
- **Police** : `font-sans` système — **Inter** est **conservé** (`UI-04`), les deux
  sous-ensembles (`latin` + `latin-ext`) restent en place.
- **Chiffres tabulaires** (`UI-04`) : **généralisés**. Aujourd'hui `tabular-nums` est
  porté par `.text-amount` et appliqué **uniquement** par le composant `Amount`
  (**103** usages dans **34** fichiers). **28** fichiers appellent `formatFCFA()`
  directement (**70** sites) : ces montants **n'ont pas** de chiffres tabulaires.
  ➜ la règle cible est : **tout montant rendu passe par `<Amount>`**, ou porte
  explicitement `.text-amount`.
- **Aucune** police décorative : le reproche porte sur l'atmosphère, pas sur la
  typographie de marque — l'identité reste **Inter**.

### 6.7 Mouvement

| Jeton | Durée | Usage |
| :--- | ---: | :--- |
| `--dur-fast` | **120 ms** | survol, focus, micro-retour |
| `--dur-base` | **180 ms** | apparition de surface, changement d'état |
| `--dur-slow` | **240 ms** | dialogue, bottom sheet, révélation de bloc |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | **unique** courbe d'entrée |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | sortie uniquement |

**Règles** :

1. **Aucune transition de `transform` au survol** — les `active:translate-y-px`
   actuelles (`Button`, `PinPad`) sont **supprimées** : le translation au
   survol/appui est un artefact neumorphique.
2. **Aucune transition de `box-shadow` au survol** — l'ombre ne change pas de plan
   au survol.
3. Les transitions portent sur **`background-color`, `border-color`, `color`,
   `opacity`** — propriétés **peu coûteuses** (compositing GPU) : c'est la garantie
   des **60 FPS** sur smartphone d'entrée de gamme (`NFR-01`).
4. `prefers-reduced-motion: reduce` ⇒ **durée 0 ms** : la règle globale
   `globals.css:192-200` est **conservée** et **complétée** par une règle
   `transition-duration: 0.01ms` sur les classes de mouvement.
5. Framer Motion (`src/components/ui/reveal.tsx`) : **1** seul usage, **450 ms**.
   ➜ soit il est aligné sur `--dur-slow` (240 ms), soit il est **retiré**.
   **Décision d'arbitrage à trancher** (§ 11, `V4`).

### 6.8 États — systématiques

| État | Cible | Traitement |
| :--- | :--- | :--- |
| `hover` | toute surface cliquable | `background-color` **+4 % de luminance** (thème clair) / **+6 %** (OLED) — **jamais** de `transform`, **jamais** d'ombre |
| `active` | toute surface cliquable | **−2 %** de luminance, **durée 120 ms** |
| `focus-visible` | toute cible interactive | **anneau 2 px** `var(--ring)` + **halo 4 px** `rgb(var(--ring) / .25)` ; `outline-offset: 2 px`. La règle globale actuelle (`globals.css:171-174`, `outline: 2px solid`) est **conservée** et **complétée** du halo |
| `disabled` | toute cible | `surface-2` + texte `muted-foreground` + `cursor-not-allowed` + `opacity` **55 %** — **rendu visible**, jamais `opacity-0` |
| `error` | champ invalide | bordure `--destructive` **2 px** + message `role="alert"` (déjà présent : **73** `role="status"/"alert"`) |
| `success` | confirmation | bandeau `role="status"` + icône + libellé (**la couleur n'est jamais seule**) |
| `loading` | contenu en cours | **squelette** (voir § 6.9) — **0** aujourd'hui sur les 21 écrans métier |
| `empty` | liste vide | illustration **WebP** (`UI-01`) + titre + action — **60** garde-fous existent, **0** illustration |
| `read-only` / `selected` | champ / ligne | bordure `border-strong` / fond `surface-2` |

> **Compatibilité.** `focus-visible` est déjà **global** (1 règle) : le système
> est donc **cohérent** mais **non différencié**. `P10.1` ne doit **pas** ajouter
> de `focus-visible:` dans les composants — il doit **enrichir la règle globale**.
> Le gain est de **0 classe** ajoutée sur **124** composants.

### 6.9 Densité

| Mode | Hauteur de ligne | Usage |
| :--- | ---: | :--- |
| `density-comfortable` (défaut) | **48 px** | gestes de caisse, cibles tactiles critiques — **inchangé** |
| `density-compact` | **36 px** | tableaux de consultation (mouvements, audit, shifts, dettes) — **jamais** sur une cible tactile |

**Règle bloquante :** une cible tactile critique reste **≥ 48 px** dans les
**deux** densités. Le mode compact ne s'applique **qu'aux lignes de tableau et aux
lignes de liste non interactives**. Le garde-fou `scripts/check-a11y.ts` mesure
la garantie **statique** des classes : il **ne voit pas** un changement de
densité par variable CSS → **P10.4** doit ajouter un contrôle dédié (voir § 7.1,
`A6`).

### 6.10 Patterns métier à créer

| Pattern | Cible | Contenu | Écrans |
| :--- | :--- | :--- | :--- |
| **Tuile KPI** | chiffre clé + libellé + sparkline + delta | `surface-1` + `border` + `elev-1`, **sans** icône 3D | `E05` `E10` `E21` |
| **Squelette de chargement** | forme de la future donnée | `surface-sunken` + `animate-pulse` (durée 1,2 s, **arrêtée** si `prefers-reduced-motion`) | **21** écrans métier |
| **État vide illustré** | visuel WebP + titre + action | `public/visuals/` (`UI-01`) | **21** écrans métier |
| **Toast / notification éphémère** | confirmation non bloquante | coin bas-droit, `role="status"`, auto-fermeture 4 s, **animé** (`elev-3`) | tous |
| **En-tête de tableau collant** | `thead` `sticky top-0` + `surface-1` + `border` | lisible au défilement | `E08` `E11` `E14` `E17` `E20` `E21` |
| **Panneau d'état vide** | icône + message + action | — | tous |

> **Contrainte d'actifs — mesurée.** La banque de visuels 3D livrée ne contient
> que **2** fichiers : `public/visuals/clay-orb-emerald.webp` et
> `public/visuals/clay-coin-amber.webp`. Ils sont utilisés comme **options de
> visuel produit** (`src/lib/product-options.ts:95-96`) et sur la page vitrine
> (`src/app/page.tsx:449`, `:456`). Le CDC `UI-01` **énumère** des illustrations
> pour les **catégories**, les **états vides** (carton 3D), le **succès** (pièce
> 3D + confettis) et les **dettes** (coffre-fort 3D) : **aucune** de ces
> illustrations n'est produite. ➜ le pattern « état vide illustré » et le pattern
> « tuile KPI » supposent donc **un travail d'actifs** en parallèle du travail de
> code : **WebP pré-rendu**, **sans** moteur 3D temps réel (`UI-02`, `CTX-08`).
> Le format et le poids sont imposés (`§4.1` n° 6 : `CacheFirst`, **60** entrées
> / **30 j**, **jamais** précaché). **Ce travail d'actifs n'est pas du ressort des
> agents `p2`…`p5`** : il doit être **commandé** par l'architecte.

---

## 7. Ce qui casse — mécanisme et correctif

> **Règle de lecture.** Ce chapitre est **l'inverse du plan** : il liste ce qui
> **réagit** à la refonte, **par quel mécanisme**, et **quel correctif** il faut.
> Aucune de ces entrées n'est une raison de **ne pas** refondre : chacune a un
> correctif identifié.

### 7.1 Les **280** cibles tactiles et les **284** relevées

| # | Élément | Mécanisme | Risque | Correctif |
| :--- | :--- | :--- | :--- | :--- |
| `A1` | **280** cibles conformes | `scripts/check-a11y.ts` mesure `min-h-touch` / `min-w-touch` / `w-*` / `h-*` **dans les classes** ; la garantie est portée par `tailwind.config.ts` (`spacing.touch`, `minHeight.touch`, `minWidth.touch` = `3rem`) | **Aucun** si l'échelle `touch` est conservée | **Conserver** `spacing.touch` / `minHeight.touch` / `minWidth.touch` à `3rem` **à l'identique**. Ne **jamais** renommer `touch` |
| `A2` | `min-w-touch` sur les `Button` | `buttonVariants` porte `min-h-touch min-w-touch` sur **toutes** les tailles | **Aucun** si la primitive est refaite en conservant ces deux classes | `P10.1` conserve **exactement** `min-h-touch min-w-touch` dans `buttonVariants` |
| `A3` | Les **2** pastilles de catégorie (`category-filter.tsx`) et le bouton de coupure rapide (`quick-denominations.tsx`) | `min-w-touch` posé **explicitement** ; `min-w-0` **retiré** par `P7.3` | **Régression** si un nouveau `min-w-*` est introduit | **Interdire** `min-w-0` / `min-w-px` sur toute cible ; le garde-fou le détecte déjà (**réserve = anomalie bloquante**) |
| `A4` | `GUARANTEED_PRIMITIVES` | Le garde-fou ne connaît que `Button`, `Input`, `SelectTrigger`, `SelectItem` (`scripts/check-a11y.ts:132-137`) | Si `P10.1` **renomme** une primitive (ex. `Button` → `AppButton`), le garde-fou **cesse de la reconnaître** ⇒ les **280** cibles deviennent **non garanties** | **Interdire le renommage** des 4 primitives, ou **mettre à jour** `GUARANTEED_PRIMITIVES` dans le **même** sous-lot |
| `A5` | La primitive `Dialog` et `PinPad` | Le garde-fou exige `min-h-touch` dans `dialog.tsx` et `min-h-20` dans `pin-pad.tsx` (lignes 859-865) | **Échec** du garde-fou si le `min-h-20` du pavé disparaît | **Conserver** `min-h-touch` (dialog) et `min-h-20` (pavé) |
| `A6` | La **densité compacte** (§ 6.9) | Le garde-fou est **statique** : il lit les classes, il ne calcule **pas** une hauteur issue d'une variable CSS | Les **36 px** du mode compact **passeraient** au garde-fou sans être vus | `P10.4` ajoute un contrôle : toute cible dont la classe déclare un mode de densité doit conserver `min-h-touch` |
| `A7` | Le `textarea` de la note de ligne (`cart-line-popover.tsx:841`) | Le garde-fou calcule la hauteur d'un `textarea` par `rows × lineHeight + padding` ; la hauteur de ligne est lue dans une **table figée** (`scripts/check-a11y.ts:379-390` : `text-xs`→16, `text-sm`→20, `text-base`→24, `text-lg`→28, `text-xl`→28) | ⚠️ **Régression garantie** si l'échelle cible remplace `text-base` par `text-[16px]` **sans** `leading-*` : la table ne résout plus la hauteur ⇒ le `textarea` retombe sous 48 px ⇒ **anomalie bloquante** | `P10.1` **ajoute** `leading-6` explicite **et** `P10.4` **étend** la table du garde-fou aux classes arbitraires (`text-[Npx]` + `leading-[Npx]`) — **phase 12 (`P12.2`) : le contrôle dédié à la modale exige désormais `rows ≥ 2`** (le champ de note est passé de `rows={2}` à `rows={3}`, soit **78 px** mesurés) |
| `A8` | Les **4** exemptions (`284` − `280`) | `notATarget` / `dynamicClass` / `isCheckbox` | **Aucune** | Aucune action ; les exemptions restent justifiées |

### 7.2 Les **3** points d'analyse du `className` des primitives (1 fichier de preuve)

| # | Preuve | Ce qu'elle lit | Risque | Correctif |
| :--- | :--- | :--- | :--- | :--- |
| `B1` | `p73-tactile-width.test.ts:589-610` (cas **a**) | `category-filter.tsx` : **2** `<button>` bruts, `min-h-touch` **et** `min-w-touch` **déclarés** ; la classe **`min-w-touch`** est exigée **nom pour nom** (ligne 608) | ⚠️ **Échec** si la garantie passe de `min-w-touch` à un autre jeton (ex. `min-w-[3rem]`) | **Conserver** le nom de classe `min-w-touch` sur les 2 pastilles. Si un nouveau jeton est introduit, **il doit s'appeler `min-w-touch`** |
| `B2` | `p73-tactile-width.test.ts:612-634` (cas **b**) | `quick-denominations.tsx` : **1** `<Button>` ; la **classe fusionnée** (`cva` + `cn`/`tailwind-merge`) doit porter `min-w-touch` ; `min-w-0` doit être **absent** | ⚠️ **Échec** si `buttonVariants` cesse de porter `min-w-touch`, ou si `tailwind-merge` résout autrement | **Conserver** `min-w-touch` dans `buttonVariants`. ⚠️ **Point d'attention** : `tailwind-merge` déduplique `min-w-*` — si `P10.1` ajoute un `min-w-*` dans le **corps** de la primitive, l'ordre de fusion change : **vérifier** par le test |
| `B3` | `p73-tactile-width.test.ts:636-652` (cas **c**) + `:654-674` (cas **d**) + `:676-710` (cas **d bis**) | `min-h-touch` / `min-w-touch` dans `button.tsx` ; **absence** de `min-w-0` ; **gabarit** de la grille des coupures rapides (`grid grid-cols-2 gap-2 sm:grid-cols-5`) ; arithmétique **272 px ≤ 544 px** | ⚠️ **Échec** si le **gabarit** de la grille change (le cas **d bis** fige la chaîne de classes **et** le calcul) | **Ne pas toucher** au gabarit de la grille des coupures rapides. Si la densité compacte est appliquée à `/pos/shift`, le calcul **272 px ≤ 544 px** doit être **recalculé** et le test **mis à jour** par `P10.2` |
| `B4` | `p73-tactile-width.test.ts:712-735` (cas **e**) | Le **compteur de réserves de largeur** du garde-fou (`réserves de largeur : 0`) | ⚠️ **Échec** si le format de sortie du garde-fou change | **Conserver** la chaîne `réserves de largeur : N` dans `scripts/check-a11y.ts` (dépôt `p6-recette`) |

### 7.3 Les **192** fichiers de preuve

| # | Catégorie | Mécanisme | Risque | Correctif |
| :--- | :--- | :--- | :--- | :--- |
| `C1` | Preuves qui lisent du **texte visible** | `rg` sur le HTML rendu ou sur les catalogues i18n | ⚠️ **Échec** si un libellé change | **Aucun changement de libellé** dans `P10.1`→`P10.3`. La refonte est **visuelle**, non textuelle. Toute modification de libellé passe par `locales/fr.json` + `locales/en.json` (**parité obligatoire**) |
| `C2` | Preuves qui lisent des **rôles ARIA** | `role="status"`, `role="alert"`, `aria-current`, `aria-busy`, `aria-expanded` | ⚠️ **Échec** si un `role` est déplacé | **Préserver** les **73** `role="status"/"alert"`, les `aria-current="page"` de la barre de navigation, les `aria-busy` des zones en chargement |
| `C3` | Preuves qui lisent des **URL** | routes servies (`quality:docs` D1/D5 : **26** routes, **24** citées, **26** documentées) | ⚠️ **Échec** si une route change | **Aucun changement de route** dans la phase 10 |
| `C4` | Preuves qui lisent des **classes** | au-delà des 3 de `P73` : `design-system.test.ts` (`:129-135`, `:137-142`), `shell-dark-theme.test.ts` (`:225-240`), `p53-http-proof.test.ts` | ⚠️ **Échec** | Voir § 7.2 et § 7.4 |
| `C5` | Preuves de **nombre d'éléments** | compteurs d'éléments DOM (ex. nombre de pastilles, de tuiles, de lignes) | ⚠️ **Échec** si un pattern ajoute un nœud | Les **patterns** du § 6.10 (squelettes, KPI, en-têtes collants) **ajoutent** des nœuds : les **comptages** des preuves doivent être **relus** par `P10.4` (le § 8 le rend explicite) |
| `C6` | Preuves de **couverture** | `quality:coverage` — **133** exigences, **192** fichiers cités, **192** présents | **Aucun** | La phase 10 **n'ajoute ni ne supprime** d'exigence : si `v2.32` crée un identifiant, la matrice § 16.9 doit être mise à jour **par l'architecte** |

### 7.4 Le thème OLED (Mode ENEO)

| # | Élément | Mécanisme | Risque | Correctif |
| :--- | :--- | :--- | :--- | :--- |
| `D1` | Les **18** mesures OLED (11 paires du garde-fou + 7 assertions de `shell-dark-theme.test.ts`) | `scripts/check-a11y.ts` lit le bloc `.dark` de `globals.css` ; `shell-dark-theme.test.ts` lit les mêmes jetons | ⚠️ **Échec** si un jeton `.dark` change | **Le bloc `.dark` est inchangé** (§ 6.5.4). Aucune modification n'est proposée sur le thème OLED |
| `D2` | Le **basculement instantané** (`CTX-01`, `UI-09`) | Script **inline** appliqué **avant** l'hydratation (`localStorage` → classe `dark`) | ⚠️ **Flash clair** si une nouvelle règle de thème est introduite côté client | **Aucune** règle de thème côté client. Le thème passe **exclusivement** par la classe `dark` sur `<html>` |
| `D3` | `shell-dark-theme.test.ts:225-240` (« n'utilise aucune couleur codée en dur dans le shell ») | Liste interdite : `bg-white`, `bg-black`, `text-white`, `text-black`, `bg-gray-*`, `text-gray-*`, `bg-slate-*`, `text-slate-*` | ⚠️ **Échec** si le shell introduit une couleur **brute** | **Utiliser** les jetons `--surface-*` **exclusivement**. La nouvelle échelle **slate** passe par des **jetons**, pas par des classes Tailwind brutes — **cohérent** avec cette preuve |
| `D4` | `design-system.test.ts:61-70` | `--brand-amber` et `--brand-oled` identiques dans `:root` **et** `.dark` | **Aucun** | Conservés à l'identique |
| `D5` | `design-system.test.ts:56-60` | `--accent` **doit** valoir `#F59E0B` exactement | **Aucun** | `--accent` **conservé** ; le « ambre modernisé » du § 6.5.2 est **interdit** sur ce jeton |

### 7.5 L'i18n FR/EN — **textes plus longs en anglais**

| # | Mesure | Valeur | Conséquence | Correctif |
| :--- | :--- | ---: | :--- | :--- |
| `E1` | Clés i18n comparables FR/EN | **2 083** | — | — |
| `E2` | Longueur moyenne FR / EN | **32,0** / **29,4** car. | L'anglais est globalement **plus court** en moyenne | — |
| `E3` | Clés où **l'anglais est plus long** | **463** (**22,2 %**) | Le débordement est **minoritaire mais réel** | — |
| `E4` | Écart maximal | **+41 car.** sur `offline.indicator.offline` (`« Hors-ligne — … »` → `« Offline — no sale waiting for synchronization »`) | Le **bandeau permanent** de l'en-tête (`FCT-904`) peut déborder en EN | `max-width` + `truncate` + `title` sur l'indicateur réseau |
| `E5` | Libellés de navigation (`nav.*`) | « Tableau de bord » → « Dashboard » · « Rapports de caisse » → « Cash reports » | Les **barres de navigation** (4 entrées mobiles, N latérales) sont fluides mais les libellés sont **tronqués** (`truncate`, `bottom-nav.tsx:146`) | **Conserver** `truncate` + `min-w-0` ; ne **jamais** fixer de largeur de colonne |
| `E6` | Tableaux | **11** tableaux / **8** écrans | Les en-têtes de colonne (`audit-log-table.tsx:69-79`) sont en `text-xs uppercase tracking-wide` : « Action » est court, mais « Seuil d'alerte atteint » → « Alert threshold reached » ou « Annulations par caissier » → « Cancellations per cashier » ne le sont pas | **Aucune** largeur fixe de colonne ; `whitespace-nowrap` **uniquement** sur les colonnes de dates et de montants ; en-tête collant `sticky` |
| `E7` | Dialogues | `DialogContent` : `w-[calc(100%-2rem)] max-w-lg` | Le libellé EN peut être **plus long** → le bouton de fermeture (`absolute right-3 top-3`, `pr-12` sur l'en-tête) peut **chevaucher** le titre | `DialogHeader` conserve `pr-12` ; le titre passe en `break-words` ; **jamais** de largeur fixe sur le contenu du dialogue |
| `E8` | Boutons | `whitespace-nowrap` sur `buttonVariants` (`button.tsx:17`) | Un libellé EN long **déborde** du bouton au lieu de passer à la ligne | `whitespace-nowrap` **conservé** pour les boutons d'action courte ; pour les libellés > 20 car., le bouton passe en `whitespace-normal` + `text-left` + `h-auto` + `min-h-touch` (**la garantie 48 px reste**) |

> **Règle générale.** **Aucune largeur fixe** sur un élément dont le contenu vient
> d'i18n. Les largeurs fixes ne sont admises que sur les **colonnes de montants**
> (alignement `tabular-nums`) et sur les **visuels**.

### 7.6 Le précache PWA et le Service Worker

| # | Élément | Mesure | Risque | Correctif |
| :--- | :--- | ---: | :--- | :--- |
| `F1` | `public/sw.js` | **43 004 o** | L'empreinte **change à chaque build** (les noms de chunks sont hachés) | **Attendu** : le SW est **re-généré** par le build (`injectManifest` au build, `next build --webpack`). Le garde-fou n° 8 (`service-worker-guardrails.test.ts`) **rejoue** les **12** garde-fous sur le fichier **produit** |
| `F2` | Entrées de précache | **75** | Une refonte qui change le **nombre** de chunks statiques **change** la liste | Le précache reste **borné au shell** (`§4.1` n° 1) : **75** entrées, **0** HTML métier. `P10.1` **ajoute** des classes, **pas** des chunks : le nombre d'entrées ne devrait pas bouger. **Si** il bouge, `P10.4` le **constate** et le consigne |
| `F3` | `cacheId` / caches versionnés | `kwame-<buildId>-navigations` / `-visuals` / `-assets` | — | **Conservé** (`§4.1` n° 5) |
| `F4` | WebP | `CacheFirst`, **60** entrées / **30 j**, **jamais** précaché | Les visuels 3D **restent** WebP (`UI-01`) : la refonte **ne touche pas** aux actifs | **Aucun changement** de format d'asset |
| `F5` | `NetworkOnly` sur `POST`/`PUT`/`PATCH`/`DELETE` | 4 routes | — | **Conservé** (`§4.1` n° 3) — **non négociable** (double encaissement) |

### 7.7 Les graphiques Recharts

| # | Élément | Mécanisme | Risque | Correctif |
| :--- | :--- | :--- | :--- | :--- |
| `G1` | `src/components/analytics/revenue-chart.tsx:63-96` | Les couleurs sont **déjà** prises dans les jetons (`hsl(var(--border))`, `hsl(var(--muted-foreground))`) ; la `Tooltip` a un `contentStyle` **en dur** (`borderRadius: "1rem"`, `1px solid hsl(var(--border))`) | ⚠️ **Écart** : la `Tooltip` ne suit **pas** les jetons de rayon ni d'élévation | `P10.3` : `contentStyle` doit reprendre `var(--r-dialog)` et `var(--elev-3)` ; la **Tooltip** Recharts est un `style` inline, **pas** une classe Tailwind — elle ne peut pas utiliser les classes de rayon. **Correctif** : exposer les rayons comme **variables CSS** (`--r-card`, `--r-dialog`) et les référencer dans `contentStyle` |
| `G2` | `Tick` des axes | `fontSize: 12` **codé en dur** | ⚠️ **Incohérence** avec la nouvelle échelle `caption` (12/16) | `P10.3` : remplacer `fontSize: 12` par la **valeur du jeton** ; le `fill` reste `hsl(var(--muted-foreground))` (ratio **7,70:1** sur `muted` en OLED, **4,97:1** sur `surface-2` en clair — **AA**) |
| `G3` | Le `Line` de série | `stroke` | ⚠️ **Incohérence** si la palette de série n'est pas dérivée des jetons | `P10.3` : série 1 = `--brand-emerald`, série 2 = `--brand-amber`, série 3 = `--ring` ; **3** séries maximum (au-delà, le graphique perd sa lisibilité) |
| `G4` | `quality:coverage` | Le CDC exige la présence des **cartes** et des **graphiques** | **Aucun** | La refonte **conserve** les **2** graphiques et les **44** `Card` de l'écran ; elle ne change ni le nombre, ni les `aria-label`, ni les **sommes textuelles** (`D11`) |

### 7.8 Les autres risques transverses

| # | Élément | Mécanisme | Risque | Correctif |
| :--- | :--- | :--- | :--- | :--- |
| `H1` | Le **terminal d'impression** (`/analytics/print`, `E22`) | Format **42 colonnes / 42 tirets** (`TEMPLATE_RECU.md`, `FCT-407`) | ⚠️ **Rupture** si la refonte touche aux styles d'impression | **Exclu** du périmètre de `P10.2`/`P10.3`. Seule la **navigation** vers cette page est concernée |
| `H2` | Le **format de reçu** (§ 13.1) | `src/lib/pos-receipt.ts` — preuve `P38B` (**783 octets = 783 octets**) | ⚠️ **Rupture** | **Exclu** du périmètre. Aucun changement de la feuille de reçu |
| `H3` | `CTX-08` — **aucune** dépendance 3D | `package.json` ne contient ni `three`, ni `@react-three/*` (`design-system.test.ts:155-161`) | **Aucun** | La refonte **n'ajoute aucune dépendance**. Les visuels restent des **WebP pré-rendus** |
| `H4` | `NFR-05` — **zéro** marqueur de chantier, **zéro** code mort | `quality:todos` (exclut les `.md`) · `quality:code` (7 contrôles) · `quality:deadcode` (**570** modules, **1 927** exports, **code mort : 0**) | ⚠️ **Échec** si un export devient mort après la refonte (ex. un composant `Skeleton` ou `Reveal` devient inutilisé) | `P10.4` rejoue `quality:deadcode` **après** chaque sous-lot ; tout export devenu mort est **supprimé** par son propriétaire |
| `H5` | `SEC-01` — `AuditLog` **append-only** | `quality:security` : **0** `update`/`delete`/`deleteMany` sur `AuditLog` | **Aucun** | La refonte est **purement visuelle** : **aucun** écran admin ne modifie le journal. `E20` reste en **lecture seule** |
| `H6` | `I18N-03` — parité FR/EN | `quality:docs` D3 : **678** citations de clés vérifiées ; les catalogues portent **2 083** clés | ⚠️ **Échec** si une clé est ajoutée d'un seul côté | `P10.1`→`P10.3` : toute clé ajoutée est ajoutée **des deux côtés** dans le même lot |
| `H7` | `NFR-01` — **60 FPS** sur smartphone d'entrée de gamme | Le nombre de couches compositées et de transitions détermine le coût GPU | ⚠️ **Régression** si les transitions sont multipliées | § 6.7 : transitions **bornées** aux couleurs ; `transform` **supprimé** au survol ; Framer Motion **réduit à 1** usage (§ 11, `V4`) |
| `H8` | `quality:code` — contrôle `C5` (pas de `console.log` hors tests/scripts) | La refonte peut introduire un `console.log` de diagnostic | **Échec** | Interdit — `console.warn`/`console.error` restent admis |

---

## 8. Plan de la phase 10 — 5 sous-lots

| # | Sous-lot | Contenu | Agent | Critère de sortie |
| :---: | :--- | :--- | :--- | :--- |
| `P10.1` | **Fondations** | jetons (`globals.css` + `tailwind.config.ts`) · **refonte des 12 primitives** `ui/**` · **shell** (barre basse, en-tête, barre latérale) | `p1-socle` | `tsc` **0** · `lint` **0** · `quality:a11y` **0** (**280** cibles, **≥ 22** couples de contraste) · **1 423** tests verts · `quality:deadcode` **code mort : 0** |
| `P10.2` | **Écrans caisse & stock** | `/pos` · `/pos/shift` · `/pos/refunds` · `/inventory` · `/inventory/movements` · `/suppliers` — états (vide/chargement/succès), tuiles KPI, en-têtes collants, densité | `p3-caisse` · `p2-stock` | idem + relecture des preuves des écrans (`P3x`, `P5x`) |
| `P10.3` | **Écrans clients & admin** | `/customers` · `/customers/[id]` · `/debts` · `/admin/users` · `/admin/roles` · `/admin/settings` · `/admin/expenses` · `/analytics` · `/admin/audit` — graphiques Recharts modernisés, états vides, toasts | `p4-client` · `p1-socle` | idem + relecture des preuves `P41`–`P44` · `P8x` |
| `P10.4` | **Non-régression & accessibilité** | les **8** garde-fous · **campagne 46/46** · **192** preuves · contrastes **AA/AAA** (dont OLED) · **280** cibles · relecture des **22** écrans sur les **2** thèmes | `p6-recette` | **0** régression · garde-fous à **0** · **1 423** tests verts |
| `P10.5` | **Documentation & CDC** | § 4 du CDC amendé (**`v2.32`**) · `docs/GUIDE_ADMIN.md` · `README.md` · dossier de direction | `architecte` + `p6-recette` | CDC **ratifié** · docs cohérentes (`quality:docs` **0**) |

### 8.1 Critères de sortie **renforcés** (proposition `p6-recette`)

| Critère | Valeur actuelle | Valeur cible | Justification |
| :--- | ---: | ---: | :--- |
| Cibles tactiles conformes | **280** / **284** | **280** / **284** (**inchangé**) | `A1`–`A8` |
| Couples de contraste mesurés | **22** (11 × 2 thèmes) | **36** (19 clair + 17 OLED) | § 6.5.3 / § 6.5.4 |
| Contrastes OLED | **11** paires + **7** assertions | **17** paires + **7** assertions | `D1` |
| Squelettes de chargement | **2** (vitrine seule) | **≥ 21** (un par écran métier) | § 6.10 |
| En-têtes de tableau collants | **0** | **11** | § 6.10 |
| Tuiles KPI | **0** | **≥ 3** | § 6.10 |
| Toasts | **0** | **1** primitive | § 6.10 |
| Rayons distincts en usage | **2** dominants (24 / 32 px) sur **171** occurrences | **5** rayons par rôle (§ 6.4) | `rayon` : **171** occurrences |
| Occurrences d'ombre à liseré blanc | **64** | **0** | `élévation` : **64** occurrences |
| `hover:` dans les composants | **19** (8 fichiers) | **≥ 60** | `état` : **33** occurrences |
| `focus-visible:` de composant | **0** | **0** (règle globale enrichie : anneau + halo) | § 6.8 — le focus est **déjà** global |
| Montants sans chiffres tabulaires | **70** sites / **28** fichiers | **0** | `UI-04` : **70** occurrences (typographie) |

### 8.2 Séquencement et points de contrôle

```
P10.1 (fondations)  ──►  P10.2 (caisse & stock)  ──►  P10.4 (non-régression)
        │                            │
        └──────────►  P10.3 (clients & admin)  ─────┘
                                   │
                                   ▼
                          P10.5 (CDC v2.32 + docs)
```

- **`P10.1` est bloquant** : sans lui, `P10.2` et `P10.3` refont le même travail
  sur **22** écrans.
- **`P10.4` est exécuté 3 fois** : après `P10.1`, après `P10.2`/`P10.3`, et en
  **clôture** (campagne **46/46**).
- **`P10.5` dépend de l'amendement ratifié** : les documents ne peuvent pas
  décrire un design system non ratifié.

---

## 9. Amendement CDC `v2.32` — projet, ratifié et appliqué

> **Note de ratification — 20/12/2026.** L'amendement CDC **`v2.32`** (« design
> system — claymorphic modernisé ») est **ratifié et appliqué** le **20/12/2026**,
> sur **mandat** du chef de projet (« *fais le meilleur choix pour le projet* »).
> La **direction `A` — Surfaces hiérarchisées** (§ 5) est **retenue**, et le
> présent dossier `docs/DESIGN_AUDIT.md` devient la **référence de la phase 10**.
> L'amendement appliqué est le **§ 4.3** du CDC : **8** mécanismes opposables et
> **5** patterns d'interface ; **aucune** exigence n'y est créée, modifiée ou
> supprimée (`UI-01`, `UI-03`, `UI-04`, `UI-07`, `UI-09`, `NFR-07`, `CTX-08`
> **conservés**). Les **16** `AC` et les **133** exigences sont **inchangés**, et
> le **bloc de signature § 7** de `docs/SIGNOFF.md` reste **intact**.
>
> **Ce que le présent § 9 est, et ce qu'il n'est pas.** Il porte le **projet**
> d'amendement (`V1` → `V12`) tel que l'architecte l'a soumis au chef de
> projet ; il est **ratifié et appliqué** depuis le **20/12/2026**. Le **présent
> dossier**, lui, n'a modifié **aucun** fichier contractuel (protocole
> `AGENTS.md` § 1 et § 7) : la rédaction et l'application de l'amendement
> relèvent de l'architecte. Les **valeurs opposables** sont celles du **§ 4.3**
> du CDC, qui fait foi.

### 9.1 Ce qui est **conservé** (aucune exigence n'est créée, modifiée ou retirée)

| Élément | Référence | Statut dans `v2.32` |
| :--- | :--- | :--- |
| **Identité 3D** — claymorphism, visuels WebP pré-rendus | `UI-01`, `UI-02`, `CTX-08` | ✅ **conservé à l'identique** |
| **Visuels 3D in-app en WebP** ; **icônes PWA + splash en PNG** | `UI-01`, `FCT-901`, `§4.1` n° 7 | ✅ **conservé** |
| **Aucun moteur 3D temps réel** | `UI-02` | ✅ **conservé** |
| **Palette de marque** `#059669` / `#F59E0B` / `#09090B` | `UI-03` | ✅ **conservé** (les **3** jetons sont inchangés, preuve à l'appui) |
| **Typographie Inter / Plus Jakarta**, chiffres tabulaires pour les montants | `UI-04` | ✅ **conservé** — l'exigence est **élargie**, pas réduite |
| **Cibles tactiles ≥ 48 × 48 px**, utilisable à une main | `NFR-07`, `UI-07` | ✅ **conservé** — **280/280** |
| **Contrastes AA** (4,5:1 texte · 3:1 composants) | `NFR-07`, `UI-07` | ✅ **conservé** — **40** paires mesurées (**20** par thème) |
| **Mode ENEO Outage OLED pur** (`#09090B`), bascule 1 clic, sans flash | `UI-09`, `CTX-01`, `FCT-905` | ✅ **conservé** — le bloc `.dark` est **inchangé** |
| **Mode sombre complet** | `UI-09` | ✅ **conservé** — et **inchangé** : le Mode ENEO reste un **OLED pur**, distinct ; le mode sombre d'usage (`V11`) **n'est pas** repris par l'amendement appliqué (note de lecture ci-dessous) |
| **Précache borné au shell**, `NetworkOnly` sur les écritures, caches versionnés | `§4.1` (8 garde-fous) | ✅ **conservé** |
| **Terminal d'impression** et **format de reçu** § 13.1 (42 colonnes / 42 tirets) | `FCT-407`, `TEMPLATE_RECU.md` | ✅ **conservé** — **hors périmètre** de la phase 10 |
| **Shadcn UI + Lucide Icons** comme base technique | `§4` | ✅ **conservé** |

> **Note de lecture (§ 9.1, ligne « Mode sombre complet »).** La ligne ci-dessus
> reflétait le **projet** d'amendement (`V11`, § 9.2). L'amendement **appliqué**
> (§ 4.3) **n'ajoute pas** de mode sombre d'usage : le Mode ENEO reste un
> **OLED pur** et distinct (`UI-09`, `CTX-01`), et c'est lui qui reste le thème
> sombre du produit. `V11` reste un **arbitrage de périmètre non repris** — voir
> § 11, `V5`.

### 9.2 Ce qui **change** (le mécanisme d'élévation et les plans de surfaces)

| # | Élément | Avant (`v2.31`) | Après (`v2.32`) | Justification |
| :--- | :--- | :--- | :--- | :--- |
| `V1` | **Mécanisme d'élévation** | « ombres 3D multi-couches » — **6** ombres `--shadow-clay*`, **100 %** avec liseré blanc interne | « **élévation à 2 niveaux + ombre de dialogue**, **sans liseré interne** » — `elev-1`, `elev-2`, `elev-3` | Le liseré blanc interne est la signature du neumorphisme **daté** ; c'est le **premier** motif du reproche. La profondeur reste lisible : elle passe par le **plan** (surface + bordure) |
| `V2` | **Plans de surfaces** | `background` / `card` / `popover` / `secondary` / `muted` — **3** niveaux utiles, sans nom de rôle | **6** plans nommés : `bg` · `surface-1` · `surface-2` · `surface-raised` · `surface-sunken` · `overlay` | La hiérarchie doit être **explicite** : elle est lue par le code, pas devinée |
| `V3` | **Bordures** | **1 px**, couleur unique `28 12% 50%` (argile) | **1 px**, **3** rôles : `border-subtle` · `border-default` · `border-strong`, teinte **froide** | La bordure devient le **porteur** de la séparation de plans ; 3 rôles suffisent à couvrir séparateur, composant et champ |
| `V4` | **Palette des neutres** | Argile saturée `36 33% 95%` / `36 24% 91%` | Neutres **froids** (teinte slate `220`) | Le fond « argile chaude » + les dégradés radiaux de marque (`globals.css:141-152`) produisent un halo **jaune** sur l'ensemble de l'application : c'est le second motif du reproche |
| `V5` | **Rayons** | **2** rayons dominants (**24 / 32 px**) sur **171** occurrences | **5** rayons **par rôle** : `r-control` 12 · `r-field` 10 · `r-card` 16 · `r-dialog` 20 · `r-pill` 9999 | Le rayon **gonflé** est le troisième motif du reproche ; un rayon par rôle est plus expressif qu'un rayon unique |
| `V6` | **Échelle typographique** | **aucune** (`text-sm` 51,6 % · `text-xs` 35,4 %) | **6** rôles : `display` 30/36 · `title` 20/28 · `heading` 16/24 · `body` 15/22 · `label` 13/18 · `caption` 12/16, avec `tracking` | La hiérarchie visuelle n'existe pas sans hiérarchie typographique |
| `V7` | **États** | `hover:` **19** / `disabled:` **10** / `focus-visible:` **1** (globale) | États **systématiques** : `hover` (+4 % L) · `active` (−2 % L) · `focus-visible` (anneau 2 px + halo 4 px) · `disabled` (surface-2 + `not-allowed`) | Un composant sans état est un composant **inachevé** |
| `V8` | **Mouvement** | **27** transitions + **7** animations, **2** multi-propriétés ; Framer Motion **450 ms** | **3** durées (**120 / 180 / 240 ms**), **1** courbe d'entrée ; `prefers-reduced-motion` ⇒ **0 ms** | Le mouvement actuel est **accidentel** ; un mouvement borné et unique est **lisible** et **rendu GPU** |
| `V9` | **Densité** | **1** seule densité (48 px) | **2** modes : `comfortable` **48 px** · `compact` **36 px** (jamais sur une cible tactile) | Les **11** tableaux de consultation sont illisibles sur un poste dense ; le **48 px** reste intangible pour les cibles |
| `V10` | **Patterns métier** | **0** tuile KPI · **0** toast · **0** en-tête collant · **0** squelette métier · **0** état vide illustré | **5** patterns : tuile KPI · squelette · état vide illustré · toast · en-tête de tableau collant | C'est le reproche « *pas moderne et attrayant* » : la **densité d'information** et le **feedback** |
| `V11` | **Mode sombre « jour »** | Le thème sombre **est** le Mode ENEO (OLED pur) | Un **2ᵉ** thème sombre **d'usage** est **ajouté** ; le Mode ENEO **reste** l'OLED pur, **inchangé** | `UI-09` exige « mode sombre complet **+** Mode ENEO Outage OLED » : le mode sombre d'usage **manque** aujourd'hui |
| `V12` | **Chiffres tabulaires** | partiels : portés par `<Amount>` seul (**34** fichiers) | **généralisés** à **tout** montant rendu | `UI-04` (« chiffres tabulaires pour les montants ») est aujourd'hui **partiellement** satisfait |

### 9.3 Contraintes de forme de l'amendement

| Contrainte | Règle |
| :--- | :--- |
| **Compteurs** | **133** exigences · **16** `AC` · **0** exigence **créée**, **0** modifiée, **0** retirée. L'amendement **précise** `UI-01`, `UI-03`, `UI-04`, `UI-09` : il **ne crée aucun identifiant** |
| **Matrice § 16.9** | `quality:coverage` doit rester à **0** anomalie : **133** exigences énumérées, **192** fichiers de preuve présents, **0** orphelin |
| **Preuve** | Le projet d'amendement doit citer le présent dossier (`docs/DESIGN_AUDIT.md`) comme **base de mesure** et indiquer le **coût** (`P10.1`→`P10.5`) et le **risque** (0 régression visée) |
| **Textes conservés** | Le § 4 du CDC doit **conserver** : « Claymorphism 3D », « illustrations 3D Claymorphic (WebP) », « 48 px », « contrastes AA », « Mode ENEO Outage OLED noir `#09090B` » |
| **Textes modifiés** | « ombres 3D multi-couches » → « **plans de surfaces + élévation à 2 niveaux, sans liseré interne** » ; « Design system claymorphic » → « **Design system claymorphic à plans de surfaces** » (l'identité est conservée, c'est le **mécanisme** qui change) |
| **Validation** | **ratification par le chef de projet** avant `P10.1` — sans elle, la direction `B` (repli) s'applique |

---

## 10. Contrôles exécutés et résultats chiffrés

> **Rejeu du 2026-12-20**, sur l'arbre de travail livré, **après** la rédaction du
> présent dossier. Aucun de ces contrôles n'a été **affaibli**.

| Commande | Résultat | Sortie |
| :--- | :--- | :--- |
| `npm run quality:all` | ✅ | **exit 0** — les **8** garde-fous enchaînés, **0** anomalie chacun |
| `npm test` | ✅ | **1 423** verts · **248** ignorés · **1 671** tests · **0** échec · **102** fichiers passés + **39** ignorés = **141** fichiers · **92,37 s** |
| `npx tsc --noEmit` | ✅ | **0** erreur |
| `npm run lint` | ✅ | **0** erreur, **0** avertissement |
| `npm run quality:a11y` | ✅ | **0** anomalie — **284** cibles relevées · **280** conformes · **4** exemptées · **0** réserve de largeur · **22** couples de contraste (**11** par thème) · **5** primitives ≥ 48 px |
| `npm run quality:todos` | ✅ | **0** occurrence (code livré propre) |
| `npm run quality:coverage` | ✅ | **0** anomalie — **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **192** fichiers de preuve cités, **192** présents, **0** introuvable |
| `npm run quality:docs` | ✅ | **0** anomalie — 5 documents de livraison · **17** documents analysés · **26** routes servies, **26** documentées · **24** routes citées · **435** citations de commandes npm · **678** citations de clés i18n · **57** titres de guides parités · **147** liens vérifiés |
| `npm run db:verify` | ✅ | **137/137** |
| `npm run build` | ✅ | **succès** — **25** entrées de route · `public/sw.js` produit (**43 004 o**) · **75** entrées de précache |
| `npx prisma validate` | ✅ | `The schema at prisma/schema.prisma is valid` |

### 10.1 Contrastes OLED mesurés — thème clair et thème OLED

```
quality:a11y — garde-fou d'accessibilité tactile
  Écrans critiques      : 5 répertoires · 284 cibles interactives relevées
  Cibles conformes      : 280 · non-cibles / exemptées : 4 · réserves de largeur : 0
  Contrastes mesurés    : 22 couples (2 thèmes × 11 paires)
    thème clair    fg/fond 16.01 · carte 17.72 · popover 17.72 · primaire 5.56 · secondaire 12.48 · atténué 5.19 · accent 8.70 · destructeur 5.83 · bordure 3.52 · champ 3.27 · focus 3.49
    thème OLED     fg/fond 18.25 · carte 17.02 · popover 16.58 · primaire 10.04 · secondaire 13.66 · atténué 7.70 · accent 8.97 · destructeur 4.80 · bordure 3.50 · champ 3.78 · focus 10.36
  Primitives contrôlées : 5 (garantie ≥ 48 px)
```

> **Lecture.** Le **couple le plus faible** de tout le système est
> `destructive-foreground / destructive` en OLED : **4,80:1** — à **0,30** du seuil
> AA. C'est la marge à surveiller en priorité (cf. § 6.5.2).

### 10.2 Compteurs modifiés par la rédaction du présent dossier

| Compteur | Avant | Après | Cause |
| :--- | ---: | ---: | :--- |
| `quality:docs` — documents Markdown analysés | **16** | **17** | ajout de `docs/DESIGN_AUDIT.md` |
| `quality:docs` — citations de commandes npm | **426** | **435** | les **9** commandes citées dans ce dossier |
| `quality:docs` — liens markdown vérifiés | **136** | **147** | les **11** renvois markdown ajoutés dans ce dossier |

> Les compteurs de `docs/QUALITE.md` § 3.1 et § 7.1 et de `docs/RECETTE.md` § 5.0
> ont été **recalés** sur ces valeurs.

---

## 11. Écarts et points à valider

| # | Point | Nature | Ce qui est demandé |
| :--- | :--- | :--- | :--- |
| `V1` | **Aucune capture d'écran** n'a pu être produite (`L1`) : le projet n'a **aucun** navigateur piloté et `D17` de `P5.1` interdit d'ajouter une dépendance | **Limite de mesure** — annoncée | La **validation perceptive** de la direction `A` se fait **sur poste réel**, à l'issue de `P10.2` / `P10.3`. Le chef de projet est invited à **ratifier** la direction sur la base des **valeurs** (§ 6) avant `P10.1` |
| `V2` | Le chiffre « **14/14** contrastes OLED » du brief est un **relevé historique** de `P5.3` (SUIVI #122). La mesure **reproductible** du jour est **11 paires** (garde-fou) + **7 assertions** (`shell-dark-theme.test.ts`) = **18** | **Correction factuelle** (§ 3.4, `C3`) | Prendre acte de la correction. La cible § 6.5.4 porte les **17** paires OLED inchangées |
| `V3` | La valeur « `rounded-2xl` = **16 px** » du brief est **inexacte** : c'est **24 px** (et `rounded-3xl` = **32 px**) | **Correction factuelle** (§ 3.4, `C1`) | Prendre acte de la correction ; la spécification § 6.4 est recalculée sur les **vraies** valeurs |
| `V4` | `src/components/ui/reveal.tsx` est le **seul** usage de Framer Motion (**450 ms**), sur la **page vitrine** uniquement | **Décision** | **Trancher** : (a) aligner sur `--dur-slow` (240 ms), (b) retirer `Reveal` et le remplacer par une transition CSS. La recommandation `p6-recette` est **(b)** : un composant de plus, une dépendance de moins sur le chemin critique du premier écran, et `H7` (`NFR-01`) servi. **Décision de l'architecte** |
| `V5` | Le **mode sombre « jour »** (`V11`) **ajoute** un 3ᵉ jeu de jetons et une bascule | **Arbitrage de périmètre** | Le CDC `v2.31` n'impose pas de mode sombre d'usage. **Recommandation** : l'**ajouter** en `P10.1` (coût marginal : un bloc de jetons + un sélecteur), mais **seulement** si le chef de projet le souhaite — sinon il reste **hors périmètre** de la phase 10 et l'amendement `v2.32` **ne mentionne** que la conservation de `UI-09`. **Décision du chef de projet** — **tranchée le 20/12/2026** : l'amendement **appliqué** (§ 4.3) **n'ajoute pas** de mode sombre d'usage ; le Mode ENEO reste l'**OLED pur** du produit (`UI-09`, `CTX-01`). Le point reste **ouvert** pour la phase 10 : un mode sombre d'usage, s'il est voulu, devra **revenir** par un amendement ultérieur |
| `V6` | La **densité compacte** (36 px) n'est **pas** visible par le garde-fou `quality:a11y`, qui est **statique** | **Écart de garde-fou** | `P10.4` ajoute le contrôle dédié (`A6`). Tant qu'il n'existe pas, la densité compacte **doit** être appliquée **uniquement** à des lignes **non interactives** |
| `V7` | L'échelle typographique cible utilise des **classes arbitraires** (`text-[15px]`), que la **table de hauteurs de ligne** du garde-fou (`scripts/check-a11y.ts:311-327`) ne sait pas résoudre | **Régression prévisible** sur le `textarea` de la note de ligne | `P10.1` pose `leading-*` **explicite** sur toutes les classes arbitraires ; `P10.4` étend la table du garde-fou aux classes arbitraires (`A7`). **Sans** cette double action, `quality:a11y` sort en **1** |
| `V8` | Les **28** occurrences de couleur Tailwind brute (dans **10** fichiers) sont hors jetons ; la preuve `shell-dark-theme.test.ts` interdit déjà les families `gray-*`/`slate-*` **dans le shell** | **Écart** | `P10.2` / `P10.3` remplacent ces **28** occurrences par des **jetons** (`--brand-emerald`, `--destructive`, `--accent`, `--warning`, `--success`). Les **variantes `Badge`** (`bg-emerald-100` / `dark:bg-emerald-500/20`) sont à **re-tokeniser** en priorité (couples non couverts par le garde-fou) |
| `V9` | Les **3** directions ne sont pas **équivalentes** en coût : `A` = **~140** fichiers, `B` = **~40**, `C` = **~300** | **Point d'arbitrage — tranché** | **Tranché le 20/12/2026** : le chef de projet a **ratifié** `A` (sur mandat « *fais le meilleur choix pour le projet* ») ; `B` (repli, sans amendement CDC) et `C` (déconseillée) sont **écartées**. La ratification **conditionne** `P10.1` — désormais **débloqué** |
| `V10` | L'amendement `v2.32` **n'est pas rédigé** : seul le **projet** est fourni (§ 9) | **Règle protocolaire** (`AGENTS.md` § 1 et § 7) | **Clos** : l'amendement a été **rédigé et appliqué par l'architecte** le **20/12/2026**, après ratification par le chef de projet (note de ratification, § 9) ; il est publié au **§ 4.3** du CDC. **Aucun** fichier contractuel n'a été modifié **par ce dossier** |
| `V11` | La perception du « clay » dépend de l'**écran** et de la **lumière** : le rendu des ombres et des dégradés de fond n'est pas mesurable ici (`L2`) | **Limite de mesure** | Une **revue sur poste** (2 écrans cibles : `/pos` et `/inventory`, en plein soleil et en intérieur) est nécessaire **après** `P10.1`, **avant** `P10.2` — c'est le test de sortie de `P10.1` |
| `V12` | Le nombre de **chunks statiques** peut varier après la refonte : le précache (**75** entrées) et l'empreinte de `public/sw.js` (**43 004 o**) **changent** | **Attendu** | `P10.4` **constate** et **consigne** la nouvelle valeur ; le garde-fou n° 8 (`service-worker-guardrails.test.ts`, **12/12**) est rejoué sur le fichier **produit** |
| `V13` | La banque de visuels 3D ne contient que **2** fichiers (`public/visuals/`) ; le CDC `UI-01` en **énumère** bien davantage (catégories, carton 3D vide, pièce de succès, coffre-fort des dettes) | **Manque d'actifs** — pas un manque de code | Les patterns « **état vide illustré** » et « **tuile KPI** » supposent un **travail d'actifs** (WebP pré-rendu, **sans** moteur 3D, `UI-02`/`CTX-08`) **hors** du périmètre des agents `p2`…`p5`. **Commande à passer par l'architecte** avant `P10.2` / `P10.3`, faute de quoi ces deux patterns se dégradent en **aplats sans illustration** |
| `V14` | Le § 4.4.1 compte **≈ 420** occurrences et le § 4.4.2 **76** manques ; l'unité n'est **pas** homogène (sites de code vs éléments absents) et les **≈** sont des arrondis | **Limite de granularité** | Les chiffres sont **reproduisibles** par les marqueurs du § 4.1.1, mais l'ordre de grandeur est un **ordre de grandeur** : il dimensionne la phase, il ne la **chiffre pas au forfait** |

---

## 12. Ce que ce dossier **ne** fait pas

| Ce qui n'est pas fait | Raison |
| :--- | :--- |
| **Aucun fichier de code modifié par ce dossier** (`src/**`, `locales/**`, `prisma/**`, `tests/**`, `scripts/**`, `next.config.mjs`, `tsconfig.json`, `package.json`) | l'étape `P10.0` était une **mesure** ; l'implémentation a été faite par `P10.1`→`P10.3` (**autres dépôts**), et la **passe finale `P10.5`** (§ 13) est **documentaire** : elle ne produit **aucun** code |
| **Aucun fichier contractuel modifié** (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`, `TEMPLATE_RECU.md`) | `AGENTS.md` § 1 et § 7 : les fichiers contractuels appartiennent à l'architecte et ne sont modifiés qu'après validation humaine |
| **Aucun verdict d'`AC` ni d'exigence modifié** ; `docs/SIGNOFF.md` § 7 **intact** | ce dossier est une **base de décision** et un **constat de l'état livré**, pas une décision — la **passe finale `P10.5`** ne modifie **aucun** verdict |
| **Aucun commit, aucun push** | protocole : réservés à l'architecte (`AGENTS.md` § 2 n° 7) |
| **Aucune capture d'écran** | `L1` — aucun navigateur piloté dans le projet |
| **Aucun amendement CDC appliqué par ce dossier** | le § 9 porte le **projet** d'amendement ; sa **rédaction** et son **application** relèvent de l'architecte (`V10` — ratifié et appliqué le **20/12/2026**, hors de ce dossier) |
| **Aucune preuve rejouée contre un serveur** | les preuves HTTP sont **opt-in** et exigent un serveur de production démarré ; elles sont rejouées par la **campagne 46/46** de `P10.4` |

---

---

## 13. Passe finale — la spécification **telle qu'elle a été implémentée**

> **Ce que ce § est.** La spécification du § 6 décrit ce qui **devait** être
> fait. Ce § décrit ce qui **a été fait** — et il **signale tout écart**
> entre les deux. La référence de mesure est l'**arbre livré** (`P10.4`),
> relu le **20/12/2026**. Aucun de ces écarts n'est un **verdict** : ce sont
> des **écarts de forme** ou de **périmètre**, consignés.

### 13.1 Les 3 directions — arbitrage **tranché** et **exécuté**

| | **A — Surfaces hiérarchisées** | **B — Identité clay 3D raffinée** | **C — Refonte radicale** |
| :--- | :--- | :--- | :--- |
| **Statut** | ✅ **retenue** — ratifiée le **20/12/2026**, **exécutée** (`P10.1` → `P10.4`) | ⛔ **écartée** (repli) | ⛔ **écartée** (déconseillée) |
| **Fichiers touchés** | ~**140** annoncés → **mesuré** : **17** fichiers **nouveaux** et **120** fichiers **modifiés** sous `src/components/**` (**144** fichiers modifiés sous `src/**`) | — | — |
| **Amendement CDC** | **`v2.32`** — **ratifié et appliqué** | aucun | aucun |
| **Identité 3D** | **conservée** (`UI-01`, `UI-02`) | conservée | **contre-dite** |

> **Pourquoi `A` et non `B`** : `B` ne traitait qu'environ **la moitié** des
> occurrences et laissait en place **exactement** ce qui était reproché —
> l'ombre double à liseré blanc et les rayons de **24 / 32 px**.
> **Pourquoi `A` et non `C`** : `C` traitait le même volume de défauts pour
> **~2×** le coût, avec un risque **élevé** sur les **193** fichiers de
> preuve, les cibles tactiles et les mesures OLED. Le § 5.3 reste **la**
> justification chiffrée ; le § 13.4 en donne le **résultat mesuré**.

### 13.2 La spécification cible **telle qu'elle a été implémentée**

| # | Objet | **Prévu** (§ 6) | **Livré** | Écart |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Plans de surfaces** | **6** rôles : `bg` · `surface-1` · `surface-2` · `surface-sunken` · `surface-raised` · `overlay`, avec les valeurs `#F5F7F9` · `#FFFFFF` · `#F0F1F5` · `#EAECF1` · `#FFFFFF` · voile **60 %** | **identique** — jetons `--surface-*` dans `src/app/globals.css`, utilitaires `surface-*` dans `tailwind.config.ts` | ✅ **Aucun** sur les **6** plans et leurs valeurs |
| 1 bis | **Alias de rôle** | (non spécifié) | les alias sont **dupliqués**, **pas** chaînés par `var(--x)` | ⚠️ **Écart de forme, assumé et documenté** : le garde-fou analyse le bloc de thème comme du **texte** ; une valeur chaînée y serait réinterprétée. La duplication est **vérifiée** par `src/lib/__tests__/design-system-contrast.test.ts` |
| 1 ter | **États de surface** | `hover` **+4 %** de luminance · `active` **−2 %** | `--surface-2-hover: 220 20% 97%` (**+2** points de clarté) · `--surface-2-active: 220 20% 93%` (**−2** points) | ⚠️ **Écart de formulation** : la livraison raisonne en **points de clarté HSL**, la spécification en **% de luminance**. Effet visuel **équivalent** ; aucun couple de contraste n'est impacté (**40/40** ≥ AA) |
| 2 | **Bordures** | **3** rôles : `border-subtle` `#DCDFE4` · `border-default` `#7C8598` · `border-strong` `#586174` | **identique** — `--border-subtle` · `--border` · `--border-strong`, plus `--input` (alias de `--border-strong`) | ✅ **Aucun** sur les **3** rôles ; un **4ᵉ nom** (`--border-strong`) a été ajouté comme rôle explicite du « champ de saisie » |
| 3 | **Élévation** | **3** niveaux, **sans liseré** : `elev-1` · `elev-2` · `elev-3`, valeurs exactes du § 6.3 | **identique** — les **3** valeurs sont **mot pour mot** celles du § 6.3 | ✅ **Aucun** sur les **3** niveaux |
| 3 bis | **Élévation OLED** | « l'ombre est **réduite** à `0 0 0 .5` » | `elev-1: 0 1px 2px rgba(0,0,0,.45)` · `elev-2: 0 4px 12px rgba(0,0,0,.5)` · `elev-3: 0 24px 48px -12px rgba(0,0,0,.65)` | ⚠️ **Écart de valeur** : une **diffusion sombre** a été conservée au lieu d'une **dalle plate**. Le **liseré** et la **diffusion claire** restent **supprimés** — l'objectif (aucune ombre « clay » en OLED) est **atteint** |
| 3 ter | **Noms `shadow-clay*`** | « les **6** ombres `shadow-clay*` sont **remplacées** » | les **6** noms **subsistent comme alias** (`shadow-clay` → `elev-1`, `shadow-clay-lg` → `elev-3`, les **4** autres → `elev-1`) | ⚠️ **Écart de forme** : le **mécanisme** est atteint (liseré **supprimé**), les **noms** restent pour les écrans non migrés. Les **5** occurrences résiduelles de `shadow-clay*` sont **hors périmètre refondu** (§ 13.4) |
| 4 | **Échelle typographique** | **6** rôles, valeurs **30/36** · **20/28** · **16/24** · **15/22** · **13/18** · **12/16**, avec `tracking` | **identique** sur les **6** rôles et les **6** `tracking` | ✅ **Aucun** sur les **valeurs** |
| 4 bis | **Forme des classes** | classes Tailwind **arbitraires** (`text-[30px] leading-9 tracking-[-0.02em] font-semibold`) | **classes de rôle** `type-display` · `type-title` · `type-heading` · `type-body` · `type-label` · `type-caption`, déclarées dans la **couche `components`** | ⚠️ **Écart de forme, volontaire et documenté dans le code** : `tailwind-merge` classifie un nom de taille **inconnu** (`display`, `title`) comme une **couleur** — l'utilitaire serait supprimé dès que l'appelant passe une classe de couleur. Les classes de rôle sont donc **plus sûres** que prévu |
| 5 | **Rayons par rôle** | **5** : `r-control` **12** · `r-field` **10** · `r-card` **16** · `r-dialog` **20** · `r-pill` **9999** | **identique** — **204** occurrences des 5 utilitaires | ✅ **Aucun** sur les **5** rayons |
| 5 bis | **Échelle historique** | (non spécifié) | `borderRadius` conserve `lg` · `md` · `sm` · `xl` · `2xl` · `3xl`, liés à `--radius: 1rem` | ⚠️ **Écart de forme, assumé** : c'est la raison pour laquelle **15** classes `rounded-2xl` / `rounded-3xl` subsistent **hors périmètre refondu** (§ 13.4) |
| 6 | **États** | `hover` · `active` · `focus-visible` (anneau **2 px** + halo **4 px**, `outline-offset: 2 px`) · `disabled` | **identique** — `:focus-visible` global : `outline: 2px solid hsl(var(--ring))`, `outline-offset: 2px`, `box-shadow: 0 0 0 4px rgb(var(--ring) / 0.25)` | ✅ **Aucun** : anneau, halo et décalage sont **exactement** ceux du § 6.8 |
| 7 | **Mouvement** | **3** durées (**120 / 180 / 240 ms**), **2** courbes (`--ease-out` · `--ease-in`), `prefers-reduced-motion` ⇒ durée nulle | **identique** — `--dur-fast` · `--dur-base` · `--dur-slow`, `--ease-out` · `--ease-in`, règle globale `transition-duration: 0.01ms` | ✅ **Aucun** |
| 7 bis | **Framer Motion** (`V4`) | **à trancher** : aligner `Reveal` sur `--dur-slow` **ou** le retirer | **aligné** — `src/components/ui/reveal.tsx` : durée **240 ms**, courbe `--ease-out`, rendu **sans animation** sous `prefers-reduced-motion` | ✅ **Tranché par le livré** : option **(a)** de `V4`. `Reveal` est **conservé** (la recommandation `p6-recette` était **(b)**) |
| 8 | **Densité** | `comfortable` **48 px** · `compact` **36 px** | **identique** — `--row-height: 3rem` / `2.25rem`, blocs `[data-density="comfortable"]` / `[data-density="compact"]` | ✅ **Aucun** |
| 9 | **Couleurs de rôle** | `foreground` · `muted-foreground` · `secondary-foreground` · `primary` · `accent` · `destructive` · `ring` | **identiques** sur les **7** — y compris la **teinte destructrice inchangée** (`0 72% 45%`) et les **3** jetons de marque `UI-03` | ✅ **Aucun** |
| 9 bis | **Teintes d'état** | `--destructive-hover` et `--destructive-subtle` seulement | **11** jetons ajoutés : `--primary-hover` · `--primary-active` · `--accent-hover` · `--accent-active` · `--destructive-hover` · `--destructive-active` · `--destructive-subtle` · `--success` · `--success-subtle` · `--warning` · `--warning-subtle` | ⚠️ **Ajout, non prévu** : nécessaire aux **états systématiques** du § 6.8. C'est la **re-tokenisation** du bandeau d'état du shift (`border-emerald-500/40` → `border-success/40`) qui a fait rougir la preuve `P32` — **adaptée à la forme**, jamais à son **fait métier** (`docs/RECETTE.md` § 4.12.2) |

### 13.3 Les **5** patterns livrés — inventaire et emplacement

| Pattern | **Spécifié** (§ 6.10) | **Livré** | Où | Verdict |
| :--- | :--- | :--- | :--- | :---: |
| **Tuile KPI** | chiffre clé + libellé + **sparkline** + delta ; `surface-1` + `border` + `elev-1`, **sans** icône 3D | **identique** — `KpiTile` (libellé `type-label`, valeur `type-title`, sparkline `role="img"` à libellé **réel**, précision `type-caption`), plus `pos-kpi-tile.tsx` et `inventory-kpi.tsx` | `src/components/analytics/pattern-kit.tsx` · `src/components/pos/pos-kpi-tile.tsx` · `src/components/inventory/inventory-kpi.tsx` — **12** fichiers consommateurs | ✅ |
| **Squelette de chargement** | forme de la future donnée ; `surface-sunken` + `animate-pulse` borné, **arrêté** sous `prefers-reduced-motion` | **identique** — `Skeleton` (plan du creux) et `SkeletonRows` (lignes de tableau) | `src/components/ui/skeleton.tsx` · `src/components/analytics/pattern-kit.tsx` — **13** fichiers consommateurs | ✅ |
| **État vide illustré** | visuel **WebP** (`UI-01`) + titre + action | **SVG inline** à dégradés, `aria-hidden="true"`, **5** variantes (`customers` · `search` · `debts` · `ledger` · `chart`), `useId` pour l'unicité des `id` SVG | `src/components/analytics/illustrated-empty-state.tsx` · `src/components/admin/illustrated-empty-state.tsx` · `src/components/inventory/inventory-empty-state.tsx` · `src/components/pos/pos-empty-state.tsx` — **21** fichiers consommateurs | ⚠️ **Écart de forme, justifié** : le CDC réserve le **WebP** aux **visuels 3D in-app** (`UI-01`) et la banque de visuels ne contient que **2** fichiers (`V13`). Le SVG lit les jetons `--brand-emerald` / `--brand-amber` : la palette de marque et le thème OLED sont respectés, et **aucun** fichier n'est chargé |
| **Toast** | coin bas-droit, `role="status"`, auto-fermeture **4 s**, **animé** (`elev-3`) | **identique** — `TOAST_DURATION_MS = 4000`, `role="status"` + `aria-live="polite"`, `bg-surface-raised` + `shadow-elev-3`, provider **unique** monté par le shell | `src/components/ui/toast.tsx` · `src/components/pos/pos-toast.tsx` — **27** fichiers consommateurs | ✅ |
| **En-tête de tableau collant** | `thead` `sticky top-0` + `surface-1` + `border` ; lisible au défilement | **identique**, dans une **zone de défilement bornée** (`max-h-[36rem] overflow-auto`) | **11** composants · **13** en-têtes : journal d'audit · journal d'audit des comptes · rapport d'anomalies · matrice des rôles · comptes · mouvements de stock · bons de commande · dépenses · remboursements · shifts · Rapport Z | ✅ |

> **Le « panneau d'état vide »**, listé en 6ᵉ ligne du § 6.10, n'est **pas** un
> pattern distinct : il est **couvert** par le pattern « état vide illustré »
> (l'illustration **est** le panneau). Il n'y a donc **pas** de 6ᵉ pattern
> livré — la liste du CDC `v2.32` en compte **5**, et **5** sont livrés.

### 13.4 Le **delta réel**, mesuré

> **La méthode.** `rg` sur `src/**` (mêmes marqueurs que le § 3 et le § 4),
> appliqué à l'arbre **d'avant la phase 10** (référence `P9.8 bis`, commit
> `4cbe457`) puis à l'arbre **livré**. Deux périmètres : le **périmètre
> refondu** (`P10.1` → `P10.3`) et l'**ensemble de `src/**`**.

| Marqueur | Périmètre refondu | `src/**` | Lecture |
| :--- | ---: | ---: | :--- |
| `rounded-2xl` + `rounded-3xl` (rayons **24 / 32 px**) | **156 → 1** | **171 → 16** | Le **1** du périmètre est une **mention dans un commentaire** (`src/app/admin/layout.tsx:32`). Les **15** autres sont dans `offline/**` (`p5-offline`), `(auth)/**`, `i18n/**` et la vitrine `/` (`p1-socle`) — **hors périmètre** |
| `shadow-clay*` | **59 → 0** | **76 → 5** | **0** dans le périmètre refondu ; les **5** restantes sont hors périmètre (`p5-offline`, `p1-socle`) |
| Classes de taille de police **brutes** | **675 → 8** | **727 → 62** | Les **8** du périmètre (dont **1** commentaire) sont **justifiées** : `text-base` sur les champs (contrainte iOS), `text-sm` sur la variante `sm` du bouton, `text-[10px]` sur le **reçu thermique** (format § 13.1 du CDC, hors périmètre) |
| `text-sm` + `text-xs` (part « hors échelle ») | — | **631 → 45** (sur **863** usages typographiques) | **~87 % → 5,2 %** ; **0** occurrence **non justifiée** dans le périmètre refondu |
| Rôles `type-*` | **0 → 801** | **0 → 801** | les **6** rôles sont désormais **la** façon d'écrire une taille |
| Rayons **par rôle** (`rounded-control` … `rounded-pill`) | **0 → 204** | **0 → 204** | **5** rayons **par rôle** au lieu de **2** dominants |
| Cibles tactiles | **284 → 281** relevées · **280 → 277** conformes | idem | écart **localisé** fichier par fichier (`docs/ACCESSIBILITE.md` § 2.1) ; **0** anomalie |
| Couples de contraste mesurés | **22 → 36 → 40** | idem | **20** par thème (contre **11**, puis **18**) : les **11** paires historiques **inchangées** ; les **2** paires de la correction du **2026-12-21** (`destructive-text`/`destructive-subtle` · `border`/`surface-2`) **ajoutées** dans les **deux** thèmes |
| `public/sw.js` | — | **43 004 → 43 219 o** | **78** entrées de précache (contre **75**), **0** HTML métier — **constaté**, comme prévu par `V12` |
| Tests | — | **1 423 → 1 476** verts | **248** ignorés, **0** échec |
| Campagne de preuve | — | **46 / 46** verte | `db:verify` **137/137** après **chacune** |

#### 13.4.1 Les écarts **résiduels**, et leur cause

| # | Écart | Cause | Nature | Qui peut agir |
| :--- | :--- | :--- | :--- | :--- |
| `R1` | **15** classes `rounded-2xl` / `rounded-3xl` et **5** `shadow-clay*` subsistent **hors périmètre refondu** | `offline/**` (dépôt `p5-offline`) et `(auth)/**` + `i18n/**` + vitrine `/` (dépôt `p1-socle`) : ces écrans n'étaient **pas** dans le périmètre de `P10.1` → `P10.3` | **périmètre**, non régression | `p5-offline` · `p1-socle` — une passe de mise en cohérence de ces écrans ferait passer le compteur global à **0** |
| `R2` | **7** classes de taille de police brutes hors périmètre, dont **1** `text-[10px]` sur le **reçu thermique** | format § 13.1 (`TEMPLATE_RECU.md`, `FCT-407`) : le reçu est **hors périmètre UI** par construction | **justifié** | — |
| `R3` | **3** occurrences de `text-base` / `text-sm` dans les primitives `ui/**` | `text-base` sur les champs de saisie : en dessous de **16 px**, iOS **zoome** la page à la prise de focus ; `text-sm` sur la variante `sm` du bouton | **justifié** | — |
| `R4` | ~~Le couple `border` / `surface-2` en OLED vaut **2,82:1** (seuil **3:1**)~~ | jetons `--border` et plan 2 **inchangés** depuis `P5.3` : couple **jamais mesuré**, donc **hors** régression de la phase 10 | ✅ **CORRIGÉ le 2026-12-21** | **Architecte** — le jeton OLED `--border` passe de `240 5% 42%` à **`240 5% 48%`** ; le couple passe de **2,62:1** (valeur **re-mesurée** par le garde-fou) à **3,23:1** ≥ 3:1 (**Δ +0,61**) ; le garde-fou `quality:a11y` **mesure désormais** ce couple dans les **deux** thèmes (**20 / 20** paires, **40** mesures). La **pureté OLED** (`CTX-01`, `UI-09`) est préservée : **aucune** surface n'est touchée. `AN-P10.4-1` est **levé** — `docs/ACCESSIBILITE.md` § 8, `docs/RECETTE.md` § 4.14 |
| `R5` | L'« état vide illustré » est un **SVG inline**, non un **WebP** | `UI-01` réserve le WebP aux visuels 3D in-app ; la banque de visuels ne compte que **2** fichiers (`V13`) | **justifié**, mais la réserve `V13` **reste ouverte** | **Architecte** — commande d'actifs ; sans elle, le pattern reste un aplat pour les cas non couverts |
| `R6` | La **validation perceptive** n'est pas produite | aucun navigateur piloté dans le projet (`D17` de `P5.1`) | **réserve humaine**, non simulable | **Chef de projet** (revue) · **Recetteur** (relevé) — `docs/RECETTE.md` § 4.13.4 et § 6 |
| `R7` | Les **16** occurrences restantes de `text-destructive` — le rôle `--destructive` employé comme **couleur de texte** — valent **≤ 4,15:1** sur les surfaces OLED : **sous le seuil 4,5:1** du texte. Valeur **pré-existante** (jeton OLED inchangé depuis `P5.3`) : la phase 10 ne l'a **pas** régressée, mais c'est la **première fois** que ces usages sont **mesurés**. | le rôle `--destructive` OLED (`0 72% 51%`) est le **fond solide** des boutons (texte blanc, **4,80:1**) — il n'est **pas** fait pour être un **texte** sur fond sombre | **consigné, non corrigé** — **décision attendue de l'architecte** | **Architecte** (arbitrage) · les agents des écrans concernés — le correctif minimal est l'**échange de classe** `text-destructive` → `text-destructive-text` (OLED : **6,76:1** sur le fond, **5,06:1** sur le plan 2). Détail : `docs/ACCESSIBILITE.md` § 8 (`AN-P10.6-2`), `docs/RECETTE.md` § 6 |

> **Ce que cette passe finale ne fait pas.** Elle ne **corrige** rien : les
> écarts `R1`, `R3`, `R5` sont **consignés**, `R4` a été **corrigé** par
> l'architecte le **2026-12-21** (hors de ce dossier), `R7` est **consigné**
> et **arbitrable** par l'architecte, et `R6` reste **entière**. Elle ne
> modifie **aucun** verdict d'`AC` ni d'exigence, et le **bloc de signature
> § 7** de `docs/SIGNOFF.md` reste **intact**.

### 13.5 Les contrôles du jour — **2026-12-20**, passe `P10.5`

| Commande | Résultat | Sortie |
| :--- | :--- | :--- |
| `npm run quality:docs` | ✅ | **0** anomalie — 5 documents de livraison · **17** documents analysés · **26** routes servies, **26** documentées · **24** routes citées · **476** citations de commandes npm · **678** citations de clés i18n · **57** titres de guides parités · **153** liens vérifiés |
| `npm run quality:all` | ✅ | **exit 0** — les **huit** garde-fous enchaînés, **0** anomalie chacun |
| `npm run quality:coverage` | ✅ | **0** anomalie — **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **193** fichiers de preuve cités, **193** présents, **0** introuvable |
| `npm run quality:a11y` | ✅ | **0** anomalie — **281** cibles relevées · **277** conformes · **4** exemptées · **0** réserve de largeur · **36** couples de contraste (**18** par thème) · **9** régions compactes · **0** cible tactile servie par une ligne de 36 px |
| `npm test` | ✅ | **1 476** verts · **248** ignorés · **1 724** tests · **0** échec · **103** fichiers passés + **39** ignorés = **142** fichiers |
| `npx tsc --noEmit` | ✅ | **0** erreur |
| `npm run lint` | ✅ | **0** erreur, **0** avertissement |
| `npm run db:verify` | ✅ | **137/137** |
| `npm audit` | ✅ | **4** vulnérabilités (**1 critique**, **2 modérées**, **1 faible**) — **0** sur le paquet `next` |
| `public/sw.js` | ✅ | **43 219 o** · **78** entrées de précache · **0** HTML métier |

> **Le § 10** conserve le **relevé du 20/12/2026** de l'étape `P10.0` :
> il est **daté** et n'est **pas** effacé. Les valeurs **du jour** sont
> ci-dessus et, pour le **delta**, au § 13.4.

### 13.6 La passe du **2026-12-21** — les **deux** paires de contraste **corrigées** et **mesurées**

> **Ce que cette passe est.** L'architecte a **corrigé** — au lieu de les
> consigner — les **deux** couples de contraste sous le seuil relevés en
> phase 10. Le garde-fou `quality:a11y` a été **étendu** pour les
> **mesurer**, les **26** fichiers échangés ont été **vérifiés**, et la
> campagne a été **rejouée en entier**. **Aucun** verdict d'`AC` ni
> d'exigence n'est modifié.

| Couple | Avant | Après | Seuil | Δ | Qui |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `destructive-text` / `destructive-subtle` — OLED | **3,49:1** | **5,69:1** | 4,5 | **+2,20** | **architecte** — nouveau rôle `--destructive-text` (`0 72% 68%`) |
| `destructive-text` / `destructive-subtle` — clair | **5,04:1** | **5,04:1** | 4,5 | **0,00** | idem (le thème clair était **déjà** conforme) |
| `border` / `surface-2` — OLED | **2,62:1** | **3,23:1** | 3,0 | **+0,61** | **architecte** — jeton `--border` (`240 5% 42%` → **`240 5% 48%`**) |
| `border` / `surface-2` — clair | **3,28:1** | **3,28:1** | 3,0 | **0,00** | idem (déjà conforme) |

| Contrôle | Résultat | Sortie |
| :--- | :--- | :--- |
| `npm run quality:a11y` | ✅ | **0** anomalie — **281** cibles relevées · **277** conformes · **4** exemptées · **0** réserve de largeur · **40** couples de contraste (**20** par thème) · **9** régions compactes · **0** cible tactile servie par une ligne de 36 px |
| `npm run quality:all` | ✅ | **exit 0** — les **huit** garde-fous enchaînés, **0** anomalie chacun |
| `npm test` | ✅ | **1 476** verts · **248** ignorés · **1 724** tests · **0** échec · **103** fichiers passés + **39** ignorés = **142** fichiers · **101,53 s** |
| `npx tsc --noEmit` / `npm run lint` | ✅ | **0** erreur · **0** erreur, **0** avertissement |
| `npm run db:verify` | ✅ | **137/137** — et après **chacune** des **46** itérations |
| `npm run build` | ✅ | **exit 0** · `public/sw.js` **43 219 o** · **78** entrées de précache · **0** HTML métier |
| `npm run quality:coverage` | ✅ | **0** anomalie — **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **193** fichiers de preuve cités, **193** présents, **0** introuvable |
| `npm run quality:docs` | ✅ | **0** anomalie — 5 documents de livraison · **17** documents analysés · **26** routes servies, **26** documentées · **24** routes citées · **519** citations de commandes npm · **678** citations de clés i18n · **57** titres de guides parités · **153** liens vérifiés |
| Campagne | ✅ | **46** itérations · **46** vertes · **0** rouge · `db:verify` **137/137** après **chacune** · **9 min 50 s** (06:53:58 → 07:03:48) |

> **Ce que cette passe change dans le dossier.** `R4` est **corrigé** (§
> 13.4.1) ; `R7` est **ajouté** — les **16** `text-destructive` restants,
> **≤ 4,15:1** sur les surfaces OLED. Les **compteurs** de contraste
> passent de **36** à **40** mesures (**20** par thème) ; les **seuils** sont
> **inchangés** et les **18** paires précédentes sont **inchangées** : le
> garde-fou est **étendu**, jamais **relâché**. La **validation perceptive**
> (`R6`) reste **entière** et **non simulée**, et le **bloc de signature §
> 7** de `docs/SIGNOFF.md` reste **intact**.

---

*Fin du dossier — lot de mesure `p6-recette`, étape 1/5 de la phase 10 ; passe finale `P10.5` au § 13.*
*Aucun fichier de code n'a été modifié ; seul `docs/DESIGN_AUDIT.md` a été **créé** et les **compteurs** de `docs/QUALITE.md` et `docs/RECETTE.md` ont été **recalés**.*
*Mise à jour du **20/12/2026** (passe documentaire `p6-recette` — *recalage des renvois de version du CDC*) : l'amendement `v2.32` a été **ratifié et appliqué** (§ 9) ; les renvois de version de `docs/**` et de `README.md` ont été **recalés** sur `v2.32` ; les **compteurs** de `docs/QUALITE.md` § 3.1 / § 7.1 et de `docs/RECETTE.md` § 5.0 ont été **re-mesurés**. **Aucun** verdict d'`AC` ni d'exigence n'est modifié, et le **bloc de signature § 7** de `docs/SIGNOFF.md` reste **intact**.*
*Mise à jour du **20/12/2026** (sous-lot **`P10.4`** — *non-régression & accessibilité*) : les **risques** de ce dossier sont **tranchés** par la mesure. `A6` (**densité compacte**) : le garde-fou `quality:a11y` **contrôle désormais** la densité — **9** régions compactes relevées, **0** cible tactile servie par une ligne de **36 px** (dents `M-A11Y-7` et `M-A11Y-8`). `A7` (**classes arbitraires**) : la table des hauteurs de ligne résout désormais les **rôles `type-*`** et les **tailles arbitraires** (`text-[15px]`) — le champ de note de ligne est **mesuré** à **56 px**. `C3`/`C5` (**comptages**) : les **3** preuves rougees ont été **isolées** et **adaptées à la forme** (§ 4.12.2 de `docs/RECETTE.md`) — **aucune** n'affaiblit son fait métier. `D1`/`V2` (**mesures OLED**) : le garde-fou mesure désormais **18** paires OLED (au lieu de **11**) — **18/18** ≥ AA ; le couple `border / surface-2` en OLED (**2,82:1**) reste **hors garde-fou** et est **consigné** (`AN-P10.4-1`, `docs/ACCESSIBILITE.md` § 8). `F2` (**précache**) : le précache passe de **75** à **78** entrées, `public/sw.js` de **43 004** à **43 219 o**, **0** HTML métier — **constaté**, comme prévu par `V12`. La **campagne** est **46/46** verte (`db:verify` **137/137** après **chacune**, **7 min 07 s**). **Aucun** verdict d'`AC` ni d'exigence n'est modifié, et le **bloc de signature § 7** de `docs/SIGNOFF.md` reste **intact**.*
*Mise à jour du **21/12/2026** (passe de recette `p6-recette` — *correction des **deux** paires de contraste*) : les **deux** couples sous le seuil relevés en phase 10 sont **corrigés** par l'architecte — le jeton OLED `--border` (`240 5% 42%` → **`240 5% 48%`**) et le **nouveau rôle** `--destructive-text` (+ utilitaire Tailwind `text-destructive-text` + échange de classe dans les **26** fichiers) ; le garde-fou `quality:a11y` **mesure désormais** ces **2** couples dans les **deux** thèmes — **40** couples (**20** par thème, contre **36**), **0** anomalie, **delta** (avant → après) **affiché** (`border`/`surface-2` OLED **2,62:1 → 3,23:1**, **Δ +0,61** ; `destructive-text`/`destructive-subtle` OLED **3,49:1 → 5,69:1**, **Δ +2,20**) — et **2** dents contrôlées (`M-A11Y-10`, `M-A11Y-11`) prouvent que les **2** couples sont **opposables** ; les **26** fichiers échangés sont **vérifiés** (**0** non-conforme : fond, bordure, `role="alert"`, `aria-live` **intacts**) ; la **campagne** est **46/46** verte (`db:verify` **137/137** après **chacune**, **9 min 50 s**). `R4` est **corrigé** (§ 13.4.1), `R7` est **ajouté** (§ 13.4.1). **Aucun** verdict d'`AC` ni d'exigence n'est modifié — les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌**, les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌**, les **2** réserves de terrain (`AC-01`, `AC-13`) **restent entières**, la **validation perceptive** **reste entière** et **non simulée**, et le **bloc de signature § 7** de `docs/SIGNOFF.md` reste **intact**.*
