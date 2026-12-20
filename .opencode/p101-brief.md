# Sous-lot `P10.1` — **fondations du design system** (jetons + primitives + shell)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de `p1-socle`** — 1ᵉʳ lot **implémentatif** de la phase 10 (« Modernisation de l'interface »).
> Source : `docs/DESIGN_AUDIT.md` (§ 3 les 3 directions, **§ 6 la spécification cible**, § 5 « ce qui
> casse ») · contrat : **CDC `v2.32`**, § 4.3 « *Design system — claymorphic modernisé* » (appliqué).

## 1. Ce que tu dois livrer

### 1.1 Les **jetons** — `src/app/globals.css` + `tailwind.config.ts`

Applique la **spécification cible** de l'audit (§ 6), à l'identique :

| Famille | Jetons | Valeurs |
|:---|:---|:---|
| **Surfaces** (thème clair) | `bg` · `surface-1` · `surface-2` · `surface-sunken` · `surface-raised` · `overlay` | `220 25% 97%` **#F5F7F9** · `0 0% 100%` **#FFFFFF** · `220 20% 95%` **#F0F1F5** · `220 20% 93%` **#EAECF1** · `0 0% 100%` **#FFFFFF** · `240 10% 8%` @ **60 %** |
| **Surfaces** (thème OLED) | idem | **INCHANGÉ** (`#09090B`, `#131315`, `#27272A`, `#222225`, `#161618`) — le Mode ENEO reste un **OLED pur** (`UI-09`) |
| **Bordures** | `border-subtle` · `border-default` · `border-strong` | **#DCDFE4** · **#7C8598** · **#586174** — 1 px, teinte froide `220` |
| **Élévation** | `elev-1` · `elev-2` · `elev-3` | `0 1px 2px rgba(15,23,42,.06), 0 1px 3px rgba(15,23,42,.10)` · `0 4px 12px rgba(15,23,42,.08), 0 2px 4px rgba(15,23,42,.06)` · `0 24px 48px -12px rgba(15,23,42,.22), 0 8px 16px -8px rgba(15,23,42,.12)` — **AUCUN** `inset` |
| **Rayons** | `r-control` · `r-field` · `r-card` · `r-dialog` · `r-pill` | **12** · **10** · **16** · **20** · **9999** px |
| **Typographie** | `display` · `title` · `heading` · `body` · `label` · `caption` | 30/36 (600, −0,02em) · 20/28 (600, −0,01em) · 16/24 (600) · 15/22 (400) · 13/18 (500, +0,01em) · 12/16 (400, +0,02em) |
| **Mouvement** | `--dur-fast` · `--dur-base` · `--dur-slow` · `--ease-out` | **120** · **180** · **240** ms · `cubic-bezier(0.16,1,0.3,1)` · `prefers-reduced-motion` ⇒ **0 ms** |
| **Densité** | `comfortable` · `compact` | **48 px** · **36 px** — `compact` **exclu** de toute cible tactile |
| **Marque** | `brand-emerald` · `brand-amber` · `brand-oled` | **#059669** · **#F59E0B** · **#09090B** — **inchangés** (`UI-03`) |

⚠️ **Contraintes du garde-fou** (`scripts/check-a11y.ts`) :
- les **36** paires de contraste (19 clair + 17 OLED) doivent rester **≥ AA** — **mesure** avec
  `npm run quality:a11y` (il **recalcule** les paires à partir des jetons CSS) ;
- les **280** cibles tactiles doivent rester **≥ 48 px** en hauteur **comme** en largeur ;
- le garde-fou lit la hauteur de ligne via une **table de classes** : `text-xs` 16 · `text-sm` 20 ·
  `text-base` 24 · `text-lg` 28 · `text-xl` 32 — **utilise ces classes** pour la mise en page
  (une taille **hors table** — `text-[15px]`, `text-3xl`… — rend la hauteur **inconnue** et
  **bascule** un élément en anomalie). Pour un élément dont la hauteur dépend de `rows`, porte
  une hauteur **explicite** (`min-h-touch`) ;
- **les classes `min-h-touch` / `min-w-touch` / `h-touch` / `w-touch` sont un MÉCANISME** :
  elles portent la garantie des 48 px et sont lues par le garde-fou **et** par la preuve
  `src/lib/__tests__/p73-tactile-width.test.ts` (qui **analyse le `className` des primitives**) —
  **ne les supprime pas, ne les renomme pas**.

### 1.2 Les **12 primitives** — `src/components/ui/**`

`button` · `card` · `input` · `select` · `dialog` · `badge` · `separator` · `label` · `skeleton`
· `pin-pad` · `amount` · `reveal` — chacune **restylée** selon la spécification :

| Primitive | Attendu |
|:---|:---|
| `button` | rayon **r-control** · **3** variantes (`default` émeraude, `secondary` surface-2 + bordure, `outline`/`ghost` transparent) + `destructive` · **états** `hover` (+4 % L) · `active` (−2 % L) · `focus-visible` (anneau 2 px + halo 4 px) · `disabled` (`surface-2`, texte `muted`, `cursor-not-allowed`) · **transition** sur couleurs/bordures (**pas** de `transform` au survol) · durées `--dur-fast`/`--dur-base` · `prefers-reduced-motion` ⇒ 0 ms · hauteur **≥ 48 px** (`min-h-touch`) |
| `card` | rayon **r-card** · `surface-1` · bordure `border-subtle` · `elev-1` · **plus** de liseré interne · en-tête/pied/espacement sur l'échelle d'espace |
| `input` / `select` | rayon **r-field** · `surface-1` · bordure `border-default` · focus = bordure `brand` + anneau 2 px + halo 4 px · placeholder `muted-foreground` · hauteur **≥ 48 px** |
| `dialog` | rayon **r-dialog** · `surface-raised` · **overlay** `240 10% 8%` @ 60 % · `elev-3` · **titre** sur `text-title` (coupure `break-words` — les libellés EN sont **plus longs**) |
| `badge` | jetons de surface (`surface-2` / teinte) **au lieu** des `bg-emerald-100` bruts · rayon **r-pill** · typo `text-caption` + `font-medium` |
| `separator` | `border-subtle` |
| `label` | `text-label` · `font-medium` · `tracking` |
| `skeleton` | **surfaces** (`surface-2`) + `animate-pulse` **borné** à `--dur-slow` + `prefers-reduced-motion` ⇒ statique |
| `pin-pad` | pavé tactile : **≥ 48 px** par touche, gaps sur l'échelle, feedback `active` + son/vibration **inchangés** (`UI-05`, `UI-06`) |
| `amount` | `tabular-nums` **partout** (`UI-04`) + `text-body`/`text-title` selon le contexte |
| `reveal` | durée **240 ms** (`--dur-slow`), courbe `--ease-out`, `prefers-reduced-motion` ⇒ **0 ms** (Framer Motion **conservé** — décision `V4`) |

### 1.3 Le **shell** — `src/components/shell/**`

`bottom-nav` (barre basse mobile) · en-tête / `dual-panel` : surfaces hiérarchisées, **`elev-2`**
sur la barre basse (elle flotte au-dessus du contenu), bordure `border-subtle`, **`focus-visible`**
partout, `compact` **exclu** des entrées (≥ 48 px), et le **thème OLED** inchangé (`UI-08`,
`UI-09`).

### 1.4 Le **focus global** et la **densité**

- `focus-visible` : anneau **2 px** + halo **4 px** — posé **globalement** (une seule règle
  dans `globals.css`, pas une classe par composant) ;
- **densité** : une **variable** `--row-height` (**48 px** / **36 px**) + une classe
  `data-density` ; le mode `compact` ne s'applique **qu'à** des lignes **non interactives**.

## 2. Ce que tu ne fais pas

- Tu ne touches **qu'à** : `src/app/globals.css` · `tailwind.config.ts` · `src/components/ui/**`
  · `src/components/shell/**` · les **fichiers de test** de ces dépôts (`src/lib/__tests__/**`)
  **uniquement** s'ils doivent être **adaptés** à la nouvelle API — **jamais** affaiblis.
- Tu ne touches **pas** aux écrans (`src/app/(pos)/**`, `(inventory)`, `(admin)`, `admin/**`) :
  c'est `P10.2` / `P10.3` (dépôts `p3-caisse`, `p2-stock`, `p4-client`).
- Tu ne touches **pas** aux **composants métier** (`src/components/pos/**`, `inventory/**`,
  `customers/**`, `expenses/**`, `settings/**`, `analytics/**`, `audit/**`, `admin/**` — hors
  `ui/**`) : c'est `P10.2` / `P10.3`.
- Tu ne touches **ni** à `locales/**` (aucun libellé ne change), **ni** à `prisma/**`,
  `package.json`, `next.config.mjs`, `tsconfig.json`, `scripts/**`, `tests/**`, ni aux fichiers
  contractuels.
- Tu n'ajoutes **aucune** dépendance ; tu ne supprimes **aucune** icône Lucide existante.
- Tu **n'affaiblis aucune assertion** : si un test de preuve doit être **adapté** à la nouvelle
  API des primitives, **adapte** la **forme** (le constat que la preuve vérifie doit rester
  **strictement le même**) et **signale** chaque adaptation dans ton rapport.
- Tu ne committes pas, tu ne pousses pas.

## 3. Critères de sortie (mesurés)

| Contrôle | Attendu |
|:--- | :---|
| `npx tsc --noEmit` | **0** erreur |
| `npm run lint` | **0** erreur |
| `npm run quality:a11y` | **0** anomalie · **280** cibles conformes · **0** réserve · **36** paires ≥ AA (dont **18** OLED) |
| `npm test` | **1 423** verts / **0** échec (dont `service-worker-guardrails.test.ts` **12/12** et `p73-tactile-width.test.ts` **vert**) |
| `npm run quality:all` | **exit 0** (8 garde-fous) |
| `npm run db:verify` | **137/137** |
| `npm run build` | **exit 0** · `public/sw.js` **produit** (le précache change : **constate** le nouveau compte) |
| `npm run quality:todos` | **0** |

## 4. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : jeton / primitive → `fichier:ligne` → avant → après → **valeur mesurée** ;
2. **Commandes et résultats chiffrés** (§ 3) + le **détail des paires de contraste** (36) + le
   **nombre d'occurrences traitées** (avant/après) ;
3. **Écarts et points à valider** : ce qui n'a **pas** pu être fait conformément à la
   spécification, et pourquoi ;
4. **Non fait** : ce qui reste et pourquoi (les écrans → `P10.2`/`P10.3` ; l'extension du
   garde-fou → `P10.4`).
