# Projet d'amendement CDC `v2.32` — **modernisation du design system** (phase 10)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Rédigé par l'architecte, sur la base de l'audit `docs/DESIGN_AUDIT.md` (928 lignes, 20/12/2026).**
> **Non appliqué** : le CDC n'est modifié qu'**après ratification humaine**.

## 1. Ce que l'amendement change — et ce qu'il ne change pas

### 1.1 Ce qui est **CONSERVÉ** (aucune exigence n'est affaiblie)

| Exigence | Conserve |
|:---|:---|
| `UI-01` | Style **Claymorphism 3D** : illustrations **WebP** légères (catégories, produits, états vides) — **inchangé** |
| `UI-02` | **Pas** de moteur 3D temps réel (Three.js interdit) — **inchangé** |
| `UI-03` | Palette de marque : Vert Émeraude `#059669` · Ambre `#F59E0B` · Noir OLED `#09090B` — **inchangé à l'identique** |
| `UI-04` | Chiffres **tabulaires** pour les montants — **élargi** (porté par **tous** les montants, pas seulement `<Amount>`) |
| `UI-07` | Cibles tactiles **≥ 48 px** en hauteur **comme** en largeur — **inchangé**, mécanisme conservé (`min-h-touch` / `min-w-touch`) |
| `UI-08` | Dual-panel bureau / Bottom Sheet mobile — **inchangé** |
| `UI-09` · `CTX-01` | Mode ENEO **OLED pur** (`#09090B`), bascule instantanée, sans flash — **inchangé** |
| `NFR-07` | Contrastes **AA**, cibles **48 px** — **renforcés** (36 paires vérifiées) |
| `CTX-08` | Smartphones d'entrée de gamme, **60 FPS**, assets légers — **inchangé** |

### 1.2 Ce qui **CHANGE** — le **mécanisme**, pas l'identité

| # | Élément | Avant | Après |
|:---:|:---|:---|:---|
| 1 | **Plans de surfaces** | `--background` (argile) + `--card` + `--popover` — **3** niveaux, séparation **par l'ombre** | **6** rôles nommés : `bg` · `surface-1` · `surface-2` · `surface-sunken` · `surface-raised` · `overlay` ; neutres **froids** (teinte `220`), la marque **conservée** |
| 2 | **Élévation** | **5** ombres `--shadow-clay*`, **100 %** avec liseré blanc interne (`inset 0 1px 0 rgba(255,255,255,.7→.85)`) — langage **neumorphique** | **3** élévations `elev-1` / `elev-2` / `elev-3`, **sans** liseré interne ; l'**identité 3D** devient un **accent** (ombres douces + profondeur), non le mécanisme de séparation |
| 3 | **Typographie** | `font-medium` uniforme, pas d'échelle, `text-sm` **51,6 %** / `text-xs` **35,4 %** de **725** occurrences | **6** rôles : `display` 30/36 · `title` 20/28 · `heading` 16/24 · `body` 15/22 · `label` 13/18 · `caption` 12/16 — avec `tracking` et `tabular-nums` **généralisés** |
| 4 | **Rayons** | `rounded-2xl` = **24 px** partout, `rounded-3xl` = **32 px** — **171** occurrences | **5** rayons **par rôle** : `r-control` 12 · `r-field` 10 · `r-card` 16 · `r-dialog` 20 · `r-pill` 9999 px |
| 5 | **Bordures** | **1** seul (`--border`) | **3** rôles : `border-subtle` · `border-default` · `border-strong` — 1 px, teinte froide |
| 6 | **États** | **33** occurrences de `hover:`/`disabled:`/`active:`/`focus-visible:` — **1** seul `focus-visible` | états **systématiques** sur **toutes** les surfaces interactives ; anneau de focus **2 px** + halo **4 px** ; `disabled` standard |
| 7 | **Mouvement** | **27** `transition*` hétérogènes + **7** `animate-*` ; Framer Motion **450 ms** | **3** durées nommées (120 / 180 / 240 ms) + **1** courbe ; `prefers-reduced-motion` ⇒ **0 ms** ; **plus** de `transform` au survol |
| 8 | **Densité** | **1** seule (48 px) | **2** densités : `comfortable` **48 px** · `compact` **36 px** — **compact jamais sur une cible tactile** |

### 1.3 Les **5 patterns** d'interface créés (absents du produit livré)

| Pattern | Rôle | Contrainte |
|:---|:---|:---|
| **Tuile KPI** | indicateur + **sparkline** + variation | Recharts, **3 séries max**, thémé sur les jetons |
| **Squelette de chargement** | attente des écrans métier | pas de `layout shift` |
| **État vide illustré** | liste vide | illustration **clay** en **SVG inline** (WebP réservé aux visuels 3D in-app) |
| **Toast** | succès / erreur / info | remplace les alertes en ligne, **sans** perte d'information |
| **En-tête de tableau collant** | longues listes | première colonne lisible, `tabular-nums` |

### 1.4 La **règle normative** proposée (texte à insérer)

> **Règle — design system « claymorphic modernisé ».** L'identité visuelle du produit reste
> **claymorphic 3D** (`UI-01`, `UI-02`) et la palette de marque reste **inchangée** (`UI-03`).
> La **séparation des surfaces** est portée par un **plan de surfaces** (6 rôles) et des
> **bordures** (3 rôles) ; l'**élévation** est un **accent** — **3** niveaux, **sans** liseré
> interne — et non le mécanisme de séparation. La **typographie** suit une **échelle** de **6**
> rôles ; les **montants** sont **tabulaires** partout (`UI-04`). Les **états** (survol, actif,
> focus visible, désactivé) sont **systématiques** sur toute surface interactive, et le **focus
> visible** est un anneau de **2 px** + halo de **4 px**. Le **mouvement** est borné à
> **3** durées (120 / 180 / 240 ms), avec **une** courbe, et **s'annule** sous
> `prefers-reduced-motion`. Les **cibles tactiles** restent **≥ 48 px** en hauteur **comme** en
> largeur (`UI-07`, `NFR-07`) — la densité **compacte** (**36 px**) ne s'applique **qu'à** des
> lignes **non interactives**. Le Mode ENEO reste un **OLED pur** (`UI-09`, `CTX-01`), distinct
> d'un éventuel mode sombre d'usage. Les **contrastes** restent **≥ AA** (`NFR-07`) et sont
> vérifiés **sur chaque paire** de rôles.

### 1.5 Ce qui **n'est pas** touché

Le format du **reçu** (§ 13.1) · le **seed** (§ 14) · la **matrice de couverture** (§ 16.9) ·
les **16** `AC` · les **133** exigences (aucune créée, modifiée ou supprimée) · le **schéma**
Prisma · le **Mode ENEO** · le **pipeline PWA** (hors recomposition du `sw.js`, conséquence
mécanique du rebuild).

## 2. Le ligne d'historique proposée (dans l'« Historique des révisions »)

```
| **2.32** | 20/12/2026 | **Modernisation du design system — surfaces hiérarchisées, élévation 3D en accent** | Le design system livré reposait sur un langage **neumorphique** daté : **6** ombres à double diffusion avec **liseré blanc interne**, **3** niveaux de surface seulement (la séparation se faisait **par l'ombre**), **aucune** échelle typographique (`font-medium` uniforme, `text-sm` et `text-xs` représentant **87 %** des **725** occurrences de taille), **171** occurrences de deux rayons seulement, **33** états interactionnels dispersionnés et **un seul** `focus-visible`, des **mouvements** sans durées nommées, et **aucun** des **5** patterns d'interface attendus sur un produit de caisse (tuile KPI, squelette, état vide illustré, toast, en-tête collant). Le reproche du chef de projet — « *les designs n'ont pas été rendus plus moderne et attrayant* » — était fondé. L'amendement **modernise le mécanisme sans dissoudre l'identité** : l'identité **claymorphic 3D** (`UI-01`, `UI-02`) et la **palette de marque** (`UI-03`) sont **conservées à l'identique** ; c'est le **mécanisme** qui change — **6** plans de surfaces et **3** rôles de bordure (la séparation passe de l'ombre à la **surface**), **3** élévations **sans** liseré interne (l'ombré 3D devient un **accent**, non la séparation), **5** rayons **par rôle**, une **échelle typographique** de **6** rôles avec `tabular-nums` **généralisés**, des **états** systématiques avec un **focus visible** à anneau **2 px** + halo **4 px**, un **mouvement** borné à **3** durées (120 / 180 / 240 ms) annulé sous `prefers-reduced-motion`, **2** densités dont la compacte (**36 px**) **exclue** des cibles tactiles, et les **5** patterns d'interface créés. Les **36** paires de contraste (**19** clair + **17** OLED) ont été **recalculées** : toutes **≥ AA**, le Mode ENEO restant un **OLED pur** (`UI-09`) | `UI-01` `UI-03` `UI-04` `UI-07` `UI-09` `NFR-07` `CTX-08` §4 §4.1 | **Documentation seule** — **aucune** exigence nouvelle, modifiée ou supprimée (les **133** exigences et les **16** `AC` sont **inchangés**) ; **aucun** changement de schéma ; **aucun** changement de comportement métier ; les contraintes **inchangées** : cibles **≥ 48 px**, contrastes **AA**, OLED **pur**, WebP/PNG, **60 FPS**, i18n FR/EN | Le POS gagne en **modernité** et en **lisibilité** sans perdre son identité : la hiérarchie des surfaces se lit sur un écran **bas de gamme** en plein soleil là où une ombre douce ne suffisait pas, et les **5** patterns d'interface manquants font enfin de la caisse un produit « de classe mondiale » |
```

## 3. Le **plan** de la phase 10 (5 sous-lots) — pour ratification

| # | Sous-lot | Agent | Contenu | Sortie |
|:---:|:---|:---|:---|:---|
| `P10.1` | **Fondations** | `p1-socle` | jetons (`globals.css` + `tailwind.config.ts`) · **12 primitives** `ui/**` · **shell** (barre basse, en-tête) · **focus global** · **densité** | `tsc` 0 · `lint` 0 · `quality:a11y` 0 (**280** cibles, **36** paires) · 1 423 tests verts |
| `P10.2` | **Caisse & stock** | `p3-caisse` · `p2-stock` | `/pos` · `/pos/shift` · `/pos/refunds` · `/inventory` · `/inventory/movements` · `/suppliers` — tuiles KPI, squelettes, états vides, en-têtes collants | idem + preuves `P3x`/`P5x` rejouées |
| `P10.3` | **Clients & admin** | `p4-client` · `p1-socle` | `/customers` · `/customers/[id]` · `/debts` · `/admin/users` · `/admin/roles` · `/admin/settings` · `/admin/expenses` · `/analytics` · `/admin/audit` — graphiques Recharts thémés, toasts | idem + preuves `P41`–`P44`, `P8x` |
| `P10.4` | **Non-régression & accessibilité** | `p6-recette` | les **8** garde-fous · **campagne 46/46** · **192** preuves · contrôles a11y **étendus** (densité compacte, scale `text-[15px]`) · **18** mesures OLED | **0** régression |
| `P10.5` | **Documentation & CDC** | **architecte** + `p6-recette` | CDC **v2.32** appliqué · `docs/DESIGN_AUDIT.md` versé · `README.md` · `docs/GUIDE_ADMIN.md` | CDC **ratifié** · docs cohérentes |

## 4. Décisions de l'architecte sur les points ouverts de l'audit

| Point | Décision | Motif |
|:---|:---|:---|
| `V4` — Framer Motion, `reveal.tsx` | **garder** le composant, **aligner** sa durée sur `--dur-slow` (240 ms) | l'animation d'entrée de la vitrine **contribue** à l'attrait ; la suppression d'une dépendance n'est pas un objectif de design |
| `V5` — mode sombre « jour » | **hors périmètre** de la phase 10 | le sombre existant est le **Mode ENEO OLED** (`UI-09`) : lui définir un frère « jour » dilue la garantie OLED et ajoute un **3ᵉ jeu** de jetons ; la modernize、夜 **peut** revenir sans casser le CDC |
| `V6` — densité compacte invisible au garde-fou | `P10.4` **étend** le garde-fou (contrôle dédié) | tant qu'il n'est pas instrumenté, le mode compact **reste réservé aux lignes non interactives** |
| `V7` — `text-[15px]` vs table de hauteurs | `P10.1` pose des `leading-*` **explicites**, `P10.4` **étend** la table | sinon `quality:a11y` sort en 1 — le garde-fou est ici un **allié** |
| `V13` — banque de visuels 3D (**2** fichiers seulement) | les **états vides** seront illustrés en **SVG inline clay** (WebP réservé aux visuels 3D in-app) | aucun moteur 3D, aucune dépendance — et le WebP reste réservé à son périmètre (`UI-01`) |
| `V1` / `V11` — validation perceptive | **humaine**, sur poste réel, après `P10.1` (revue `/pos` + `/inventory`, **plein soleil** et **intérieur**) | aucun navigateur piloté dans l'outillage : c'est une **limite de mesure**, pas un angle mort |
