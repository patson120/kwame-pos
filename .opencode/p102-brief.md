# Sous-lot `P10.2` — **écrans caisse & stock** (structure + design)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot `p3-caisse`** (dépôt `src/app/(pos)/**` + `src/components/pos/**`) et **lot `p2-stock`**
> (dépôt `src/app/(inventory)/**` + `src/components/inventory/**`) — **2ᵉ lot implémentatif** de la
> phase 10. Fondations posées en `P10.1` (jetons, **12 primitives**, shell, focus global, densité) :
> **utilise-les**, ne les re-crée pas.

## 1. Ce que tu dois faire — **restyle + restructuration**

### 1.1 Restylage (le reliquat mécanique)

| Levier | Reste à traiter | Périmètre |
|:---|---:|---|
| rayons `rounded-2xl` / `rounded-3xl` | **155** occurrences dans `src/**` (dont **16** déjà traitées en `P10.1`) | tous les fichiers de ton dépôt |
| couleurs Tailwind brutes (`bg-emerald-100`, `text-slate-*`…) | **12** occurrences | idem |
| montants sans `tabular-nums` | **70** sites qui appellent `formatFCFA()` **directement** (au lieu du composant `<Amount>`) | idem |
| états (`hover:` / `disabled:` / `active:`) | à systématiser sur les surfaces interactives | idem |
| typographie | remplacer les `text-sm` / `text-xs` par les **6 rôles** `.type-*` (`type-display` · `type-title` · `type-heading` · `type-body` · `type-label` · `type-caption`) | idem |

⚠️ **Contraintes du garde-fou** : la hauteur de ligne n'est résolue que pour `text-xs` (16) ·
`text-sm` (20) · `text-base` (24) · `text-lg` (28) · `text-xl` (32) — **utilise ces classes**
pour la mise en page, ou porte une hauteur **explicite** (`min-h-touch`) sur tout élément dont
la hauteur dépend de `rows`. Les classes `min-h-touch` / `min-w-touch` / `h-touch` / `w-touch`
sont un **mécanisme** : **ne les supprime pas, ne les renomme pas** (la preuve
`p73-tactile-width.test.ts` analyse le `className` des composants et le garde-fou `quality:a11y`
en déduit la garantie **48 px**).

### 1.2 Restructuration — la dimension demandée par le chef de projet

« *Mieux structurer les écrans tout en rendant le design plus parfait.* » Pour **chaque** écran de
ton périmètre, tu appliques ces **six** règles :

1. **Une action primaire par écran** — l'action principale est **visuellement** première (surface
   `elev-1` + couleur de marque) ; les actions secondaires sont en `ghost`/`outline` ; les
   tertiaires en `ghost` sans bordure. *Exemple : `/pos` → « encaisser » ; `/inventory` →
   « nouveau produit » ; `/pos/shift` → « ouvrir la caisse ».*
2. **Hiérarchie en trois temps** — `type-title` (le titre de l'écran) → `type-heading` (les
   sections) → `type-body`/`type-caption` (le contenu). Une seule `type-display` par écran, au
   Bonheur d'entrée.
3. **Grappes de contenu** — chaque section est une `card` (`surface-1`, `rounded-card`,
   `border-border-subtle`, `elev-1`) avec un **en-tête** (`type-heading` + action à droite) et un
   **pied** optionnel ; **jamais** de contenu qui coule directement sur le fond.
4. **Tableaux lisibles** — `thead` **collant** (`sticky top-0` + `surface-1` + bordure basse),
   lignes `min-h-row` (**48 px**, `comfortable` ; **36 px** en `compact`, **jamais** sur une
   ligne interactive), montants **alignés à droite** en `tabular-nums`, première colonne de
   référence **collante** (`sticky left-0`) quand la grille déborde, **état vide** illustré
   (SVG inline clay) quand la liste est vide, **squelette** pendant le chargement.
5. **Densité** — `comfortable` (**48 px**) par défaut ; `compact` (**36 px**) proposé sur les
   **longues listes** (mouvements, audit) via le `data-density` de la racine ; **jamais** de
   densité compacte sur une cible tactile.
6. **Retour sensoriel et messages** — les actions destructrices demandent une **confirmation**
   (dialogue, pas `window.confirm`) ; les succès/erreurs passent par un **toast** (à créer dans
   `src/components/ui/toast.tsx` — **primitives** : dépôt `p1-socle`, **accord donné** pour ce
   fichier) ; le texte de remplacement des champs vient de la règle CSS globale (ne mets **pas**
   la variante Tailwind `placeholder:` : le garde-fou `quality:todos` interdit le mot).

### 1.3 Les **5 patterns** exigés par le CDC `v2.32` § 4.3

| Pattern | Où l'exiger |
|:---|:---|
| **Tuile KPI** | `/pos` (CA du jour, panier, article le plus vendu) · `/inventory` (produits, ruptures, valeur stock) · `/analytics` · `/admin/expenses` |
| **Squelette** | tous les écrans qui chargent des données (grille produits, listes, graphiques) |
| **État vide illustré** | listes sans donnée (clients, dettes, mouvements, fournisseurs, journal d'audit, exports) |
| **Toast** | confirmation d'action (vente encaissée, produit créé, remboursement traité, fermeture de caisse) |
| **En-tête collant** | tous les tableaux (mouvements, journal d'audit, shifts, produits) |

**Rendu des états vides** : illustration **SVG inline** de style clay (dégradés doux, ombre
portée, palette de marque) — **pas** de fichier WebP (le WebP est réservé aux visuels 3D in-app,
`UI-01`), **pas** de dépendance (aucun moteur 3D, `UI-02`).

### 1.4 Les écrans de ton périmètre

| Écran | Points de structuration attendus |
|:---|:---|
| `/pos` | ① action primaire unique (« encaisser ») ② la **grille produits** passe sur `surface-1` en `card` avec catégories en **pastilles** `rounded-pill` (déjà ≥ 48 px) ③ le **panier** (`aside`) reste lisible sur mobile (Bottom Sheet) ④ totaux en `type-title` + `tabular-nums` ⑤ états vides de la grille ⑥ tuiles KPI **sans** voler de place à la vente |
| `/pos/shift` | états des 3 mouvements de caisse (ouverture, pay-in, pay-out) hiérarchisés, **une** action primaire par état, totaux du tiroir alignés en `tabular-nums` |
| `/pos/refunds` | liste des remboursements : en-tête collant, état vide illustré, **montant** en `tabular-nums` |
| `/reports/shifts` · `/reports/shifts/[id]` | idem (colonnes horaires alignées à droite) |
| `/inventory` | tuiles KPI (produits · ruptures · valeur du stock), filtres en pastilles, grille produits sur `card`, colonne **stock** colorée par seuil d'alerte (`RG-006`), état vide illustré |
| `/inventory/movements` | en-tête collant, **densité compacte** proposée (liste longue), motif + horodatage lisibles, état vide illustré |
| `/suppliers` | idem (dette fournisseur alignée à droite en `tabular-nums`) |

## 2. Ce que tu ne fais pas

- Tu ne modifies **que** : `src/app/(pos)/**` · `src/components/pos/**` · `src/app/(inventory)/**` ·
  `src/components/inventory/**` · **`src/components/ui/toast.tsx`** (**créé**, accord donné) ·
  `src/lib/__tests__/**` **uniquement** si une preuve doit être **adaptée** à la nouvelle
  structure (jamais affaiblie).
- Tu ne touches **ni** aux écrans `(admin)`, `admin/**`, `analytics/**`, **ni** aux composants
  `customers/**`, `expenses/**`, `settings/**`, `analytics/**`, `audit/**`, `admin/**` : c'est
  `P10.3`.
- Tu ne touches **ni** à `locales/**` (aucun libellé ne change), **ni** à `prisma/**`,
  `package.json`, `next.config.mjs`, `tsconfig.json`, `scripts/**`, `tests/**`, ni aux fichiers
  contractuels.
- Tu n'ajoutes **aucune** dépendance ; tu ne supprimes **aucune** icône Lucide.
- **Tu ne lances PAS `npm test`** (les **autres agents** travaillent **en parallèle** sur la même
  base : deux suites simultanées se parasitent) et **tu ne lances PAS `next build`** (deux builds
  simultanés concorderaient sur `.next`) — l'architecte les lance.
- Tu ne committes pas, tu ne pousses pas.

## 3. Contrôles que **tu** lances (rapportés **chiffrés**)

`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm run quality:a11y` (**0** anomalie,
**280** conformes) · `npm run quality:all` (**exit 0**) · `npm run quality:todos` (**0**) ·
`npm run quality:coverage` (**133** exigences, **0** anomalie) · `npm run quality:code`
(**0** anomalie — le contrôle « marqueurs de chantier » est particularly sensible : le mot
`placeholder` est interdit en toutes lettres) · `npx prisma validate` (**valide**).

## 4. Critère de sortie (mesuré par l'architecte)

`tsc` **0** · `lint` **0** · `npm test` **1 476** verts / **0** échec · `quality:all` **exit 0** ·
`db:verify` **137/137** · `build` **exit 0** + `public/sw.js` produit · **0** régression sur les
**192** preuves (campagne **46/46** en `P10.4`).

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : écran → section → avant → après → **mesure** (occurrences traitées, fichiers,
   patterns ajoutés) ;
2. **Commandes et résultats chiffrés** (§ 3) + le **détail par écran** de la restructuration ;
3. **Écarts et points à valider** : ce qui n'a pas pu être fait conformément au brief, et pourquoi ;
4. **Non fait** : ce qui reste et pourquoi.
