# Phase 10 — **étape 1/5 : audit visuel et direction de design** (lot de mesure, aucun code modifié)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de `p6-recette`** — **mesure et documentation seules** : **aucun** fichier de code n'est
> modifié dans cette étape. Le rapport produit la **base de décision** de la phase 10.

## 1. Le reproche à traiter

« *Les designs des interfaces n'ont pas été rendus plus moderne et attrayant.* » — le chef de
projet porte ce reproche sur l'ensemble des écrans. L'architecte a fait un **premier relevé**
(ci-dessous) ; ta mission est de le **compléter, le chiffrer** et de proposer une **direction
de design** — pas de coder.

## 2. Le premier relevé de l'architecte (à **confirmer**, **compléter** et **chiffrer**)

| Constat | Fait mesuré |
|:---|:---|
| Langage **neumorphique** daté | `globals.css` : 5 ombres `--shadow-clay*` à **double diffusion + liseré blanc interne** (`inset 0 1px 0 rgba(255,255,255,.7)`) — **39** fichiers du code livré, **64** occurrences |
| **Pas de plan de surfaces** | `--background` (argile `36 33% 95%`) · `--card` (blanc) · `--popover` (blanc) · `--secondary`/`--muted` quasi identiques → **3** niveaux, la séparation se fait **par l'ombre** |
| **Pas d'échelle typographique** | `font-medium` par défaut, pas de Display/Title/Body/Caption, pas de `tracking` ; `tabular-nums` (UI-04) partiel |
| **Rayons homogènes** | `rounded-2xl` (16 px) partout — pas de variation par rôle |
| **Palette non structurée** | HSL bruts en dur (`36 33% 95%`) — pas d'échelle de neutres, pas de rôles de surface |
| **États peu systématiques** | un seul `transition-[transform,box-shadow,background-color,color]` (bouton) ; pas de `focus-visible` visible, pas de `disabled` système, pas de `prefers-reduced-motion` |
| **Pas de mode sombre « jour »** | le thème sombre existe mais est **réservé** au Mode ENEO (dalle OLED `#09090B`) |
| **Patterns métier absents** | pas de tuiles KPI + sparkline, pas de squelettes de chargement, pas d'états vides soignés, pas de toasts (alertes en ligne), pas d'en-têtes de tableau collants, pas de mode densité |

**Périmètre du produit** : **22** écrans (`src/app/**/page.tsx`) · **124** composants
(`src/components/**`) · 3 preuves qui analysent le `className` des primitives
(`p73-tactile-width.test.ts` : `:307`, `:359`, `:364` — **le mécanisme de garantie des 48 px
est porté par les classes** : les renommer casse ce garde-fou).

## 3. Ce que tu dois produire

### 3.1 L'inventaire — **22 écrans**, **chacun**

Pour **chaque** écran : le **rôle** (`caisse` · `stock` · `clients` · `admin` · `auth` · `PWA`) ·
la **surface** (fond / carte / liste / tableau / formulaire / modale) · les **composants** ·
les **états** présents (vide · chargement · erreur · succès · désactivé) · les **défauts**
visuels **observés** (densité, contraste, alignement, hiérarchie, typographie, tactile) ·
les **contraintes** (48 px min, contraste AA, OLED ENEO, FR/EN avec **textes plus longs en
anglais**, terminal d'impression, hors-ligne) · le **coût** de mise à niveau (`S` `M` `L`).

➜ **Classe les défauts** par **famille** : `couleur` · `typographie` · `espace` · `rayon` ·
`élévation` · `état` · `mouvement` · `pattern` · `densité` · `accessibilité` — et **compte-les** :
c'est ce décompte qui dimensionne la phase.

### 3.2 Les **3 directions** possibles, avec un **arbitrage** chiffré

| | **A — Surfaces hiérarchisées** (recommandée) | **B — Identité clay 3D conservée et raffinée** | **C — Refonte radicale** (type Linear / Shopify Polaris 2025) |
|:---|:---|:---|:---|
| Principe | plans de surfaces (`bg` / `surface` / `raised` / `sunken`), bordures 1 px, **élévation 2 niveaux**, liseré interne supprimé ; le clay reste **accent** | on garde les ombres 3D multi-couches, on raffine la palette, la typo, les états | aplats, contraste élevé, bordures nettes, très peu d'ombre |
| Identité CDC | **à amender** (le § 4 décrit « ombres 3D multi-couches ») | **intacte** | **à amender** (contredit « Claymorphism 3D ») |
| Lisibilité sur écran bas | **excellente** (contraste de surface, pas de dépendre de l'ombre) | **bonne** (sombre et lisible) | **excellente** |
| Coût | **M** (jetons + primitives + écrans) | **S** (tokens + primitives) | **L** (réécriture des 124 composants) |
| Risque | les **280** cibles tactiles et les contrastes AA doivent rester verts | faible | **élevé** (régressions sur 192 preuves) |
| Verdict | **recommandée** | repli | **déconseillée** |

➜ **ton arbitrage, argumenté**, avec le **coût chiffré** de chaque direction en sous-lots.

### 3.3 La **spécification cible** — chiffrée et applicable

Le **cœur** du livrable : le **jeu de jetons cible**, en **valeurs réelles** (pas de
« moderniser un peu ») :

| Famille | Jetons | Valeurs proposées (à argumenter) |
|:---|:---|:---|
| **Surfaces** | `bg`, `surface-1`, `surface-2`, `surface-raised`, `surface-sunken`, `overlay` | neutres **froids** (teinte slate), pas d'argile saturée ; `surface-2` = **élément** sur `bg` |
| **Bordures** | `border-subtle`, `border-default`, `border-strong` | 1 px ; `border-default` = `surface-2` + 6 % de luminance |
| **Élévation** | `elev-1`, `elev-2`, `elev-3` (dialog) | **2** niveaux + ombre de dialogue ; **suppression** des liserés blancs internes |
| **Rayons** | `r-control` 12 px · `r-field` 10 px · `r-card` 16 px · `r-dialog` 20 px · `r-pill` 9999 px | par **rôle**, plus une valeur unique |
| **Typographie** | `display` 30/36 · `title` 20/28 · `heading` 16/24 · `body` 15/22 · `label` 13/18 · `caption` 12/16 + `tracking` + `tabular-nums` | échelle **1,25** (type), `font-sans` système, `font-medium` → 600 sur les titres |
| **Couleur de marque** | `brand-emerald` `#059669` · `brand-amber` `#F59E0B` · `brand-oled` `#09090B` | **conservés** (actifs de marque) ; alone le **rouge destructeur** et les **neutres** sont modernisés ; contraste AA **vérifié** sur chaque paire (table de paires + ratios) |
| **Mouvement** | `dur-fast` 120 ms · `dur-base` 180 ms · `dur-slow` 240 ms · `ease-out` | `prefers-reduced-motion` → 0 ms ; **transitions** de surfaces (pas de `transform` au survol) |
| **États** | `hover` (surface +4 % L) · `active` (−2 %) · `focus-visible` (anneau 2 px `brand` + halo 4 px) · `disabled` (surface-2 + texte `muted` + `cursor-not-allowed`) | **systématiques**, y compris sur les surfaces non-bouton |
| **Densité** | `density-comfortable` / `density-compact` (lignes 44 / 36 px) | les deux ≥ **48 px** pour les cibles tactiles critiques (le garde-fou l'exige) |

➜ **Vérifie** chaque valeur contre les **contraintes réelles** : contraste AA (le
`quality:a11y` calculera), **48 px** (le `quality:a11y` aussi), et le **thème OLED** du Mode
ENEO (les **14/14** contrastes OLED doivent rester AA/AAA — le Mode ENEO **reste un OLED pur**,
il n'est **pas** un mode sombre « jour »).

### 3.4 L'analyse de **ce qui casse** — l'inverse du plan

Liste **exhaustive** de ce qui va **réagir** à la refonte, avec le **mécanisme** et le
**correctif** :

- les **280** cibles tactiles (le `quality:a11y` lit les classes `min-h-touch`/`min-w-touch` —
  **mécanisme** à préserver ou à migrer proprement) ;
- les **3** preuves qui analysent le `className` (`p73-tactile-width.test.ts`) ;
- les **192** fichiers de preuve (dont celles qui lisent du texte visible, des rôles ARIA, des
  URL) — **aucune** ne doit être affaiblie ;
- le **thème OLED** (`shell-dark-theme.test.ts`, `p53-http-proof.test.ts` : **14/14** contrastes) ;
- l'**i18n** : les libellés **anglais** sont plus longs → les grilles de tableau, les boutons et
  les dialogues doivent **fluider** (pas de largeur fixe) ;
- le **terminal d'impression** et le **format de reçu** (§ 13.1) : **hors périmètre** de l'UI ;
- le **Mode ENEO** (`UI-09`, `CTX-01`) : bascule OLED **instantanée**, sans flash — à préserver ;
- le **PWA** : `public/sw.js` (43 004 o) et le précache **borné au shell** — une refonte qui
  change le **nombre** de chunks statiques change le précache (le `sw.js` **re-généré**) ;
- les **graphiques** Recharts (`src/components/analytics/**`) : theming à moderniser
  (palette, axes, info-bulles) — **sans** casser `quality:coverage`.

### 3.5 Le **plan de la phase 10** — 5 sous-lots, avec le **critère de sortie** de chacun

| # | Sous-lot | Contenu | Agent | Critère de sortie |
|:---:|:---|:---|:---|:---|
| `P10.1` | **Fondations** | jetons (globals + tailwind) · **refonte des primitives** `ui/**` (button, card, input, select, dialog, badge, separator, label, skeleton, pin-pad) · **shell** (barre basse, en-tête) | `p1-socle` | `tsc` 0 · `lint` 0 · `quality:a11y` 0 (280 cibles, contrastes AA) · 1 423 tests verts |
| `P10.2` | **Écrans caisse & stock** | `/pos` · `/pos/shift` · `/pos/refunds` · `/inventory` · `/inventory/movements` · `/suppliers` — états (vide/chargement/succès), tuiles KPI, en-têtes collants, densité | `p3-caisse` · `p2-stock` | idem + relecture des preuves des écrans (`P3x`, `P5x`) |
| `P10.3` | **Écrans clients & admin** | `/customers` · `/customers/[id]` · `/debts` · `/admin/users` · `/admin/roles` · `/admin/settings` · `/admin/expenses` · `/analytics` · `/admin/audit` — graphiques Recharts modernisés, états vides, toasts | `p4-client` · `p1-socle` | idem + relecture des preuves `P41`–`P44` · `P8x` |
| `P10.4` | **Non-régression & accessibilité** | les **8** garde-fous · **campagne 46/46** · **192** preuves · contrastes **AA/AAA** (dont OLED **14/14**) · **280** cibles · relecture des **22** écrans sur les 2 thèmes | `p6-recette` | **0** régression · garde-fous à 0 |
| `P10.5` | **Documentation & CDC** | § 4 du CDC amendé (**v2.32** : le design systemBw) · `docs/GUIDE_ADMIN.md` · `README.md` · dossier de direction | `architecte` + `p6-recette` | CDC **ratifié** · docs cohérentes |

**Le CDC est-il concerné ?** OUI : le § 4 décrit le design system (« *Claymorphism 3D, ombres
3D multi-couches* ») et `UI-01`…`UI-09` le contraignent. Une **modernisation** qui conserve
l'**identité** (3D, WebP, PNG, 48 px, AA, OLED) n'exige **pas** d'amendement ; une **évolution**
du langage (surfaces hiérarchisées, élévation 2 niveaux) l'exige ⇒ **amendement `v2.32`**,
**ratifié par le chef de projet**, qui doit **préciser** ce qui est **conservé** (l'identité 3D,
les 48 px, les contrastes AA, l'OLED) et ce qui **change** (le mécanisme d'élévation).

## 4. Ce que tu ne fais pas

- Tu **ne modifies aucun** fichier de code (`src/**`, `locales/**`, `prisma/**`, `tests/**`,
  `scripts/**`, `next.config.mjs`, `tsconfig.json`, `package.json`) : cette étape est une
  **mesure**. Tu écris **un seul** fichier : `docs/DESIGN_AUDIT.md` (dépôt `docs/**`, le tien).
- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`) — l'amendement `v2.32` sera **préparé** par l'architecte après la décision.
- Tu ne modifies **aucun** verdict des **16 `AC`** ni des **133** exigences ; le **bloc de
  signature § 7** de `docs/SIGNOFF.md` reste **INTACT**.
- Tu ne **codes** rien : tu **décris** précisément (valeurs, classes, mesures).
- Tu ne committes pas, tu ne pousses pas.

## 5. Contrôles (rapportés **chiffrés**)

`npm run quality:all` (**exit 0**) · `npm test` (**1 423** verts / **0** échec) ·
`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm run quality:a11y` (**0** anomalie,
**280** cibles, **14/14** OLED) · `npm run db:verify` (**137/137**) ·
`npm run quality:docs` (**0** anomalie — **après** ta rédaction, les compteurs bougent :
**recale-les**) · `npm run quality:todos` (**0**).

## 6. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : écran → composant → défaut → famille → correction proposée ;
2. **Commandes et résultats chiffrés** + les **3 directions** chiffrées + la **spécification
   cible** (les tableaux de valeurs) ;
3. **Écarts et points à valider** : ce qui **n'a pas** pu être mesuré, et pourquoi ;
4. **Non fait** : ce qui reste et pourquoi (l'**implémentation** des sous-lots `P10.1` → `P10.5`).
