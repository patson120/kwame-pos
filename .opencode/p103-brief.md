# Sous-lot `P10.3` — **écrans clients & admin** (structure + design)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot `p4-client`** (dépôt `src/app/(admin)/**` + `src/components/{customers,expenses,settings,analytics,audit}/**`) et
> **lot `p1-socle`** (dépôt `src/app/{admin,analytics}/**` + `src/components/admin/**`) — **3ᵉ lot
> implémentatif** de la phase 10. Fondations posées en `P10.1` (jetons, **12 primitives**, shell,
> focus global, densité) : **utilise-les**, ne les re-crée pas.

## 1. Ce que tu dois faire — **restyle + restructuration**

### 1.1 Restylage (le reliquat mécanique)

| Levier | Reste à traiter | Périmètre |
|:---|---:|---|
| rayons `rounded-2xl` / `rounded-3xl` | **155** occurrences dans `src/**` (les **16** de `P10.1` sont faites) | tous les fichiers de ton dépôt |
| couleurs Tailwind brutes (`bg-emerald-100`, `text-slate-*`…) | **12** occurrences | idem |
| montants sans `tabular-nums` | **70** sites qui appellent `formatFCFA()` **directement** | idem |
| états (`hover:` / `disabled:` / `active:`) | à systématiser sur les surfaces interactives | idem |
| typographie | remplacer `text-sm` / `text-xs` par les **6 rôles** `.type-*` (`type-display` · `type-title` · `type-heading` · `type-body` · `type-label` · `type-caption`) | idem |

⚠️ **Contraintes du garde-fou** : la hauteur de ligne n'est résolue que pour `text-xs` (16) ·
`text-sm` (20) · `text-base` (24) · `text-lg` (28) · `text-xl` (32) — **utilise ces classes** pour
la mise en page, ou porte une hauteur **explicite** (`min-h-touch`) sur tout élément dont la
hauteur dépend de `rows`. Les classes `min-h-touch` / `min-w-touch` / `h-touch` / `w-touch` sont
un **mécanisme** : **ne les supprime pas, ne les renomme pas** (la preuve
`p73-tactile-width.test.ts` analyse le `className` des composants ; le garde-fou `quality:a11y`
en déduit la garantie **48 px**).

### 1.2 Restructuration — la dimension demandée par le chef de projet

« *Mieux structurer les écrans tout en rendant le design plus parfait.* » Pour **chaque** écran de
ton périmètre, tu appliques ces **six** règles :

1. **Une action primaire par écran** — l'action principale est **visuellement** première
   (`elev-1` + couleur de marque) ; secondaires en `ghost`/`outline` ; tertiaires en `ghost`.
   *Exemples : `/customers` → « nouveau client » ; `/debts` → « encaisser un remboursement » ;
   `/admin/users` → « nouvel employé » ; `/admin/expenses` → « nouvelle dépense » ;
   `/analytics` → « exporter ».*
2. **Hiérarchie en trois temps** — `type-title` (titre de l'écran) → `type-heading` (sections) →
   `type-body`/`type-caption` (contenu) ; **une** seule `type-display` par écran.
3. **Grappes de contenu** — chaque section est une `card` (`surface-1`, `rounded-card`,
   `border-border-subtle`, `elev-1`) avec **en-tête** (`type-heading` + action à droite) et
   **pied** optionnel ; jamais de contenu coulé sur le fond.
4. **Tableaux lisibles** — `thead` **collant** (`sticky top-0` + `surface-1` + bordure basse),
   lignes `min-h-row` (**48 px**, `comfortable` ; **36 px** en `compact` — **jamais** sur une ligne
   interactive), montants **alignés à droite** en `tabular-nums`, **état vide** illustré (SVG
   inline clay), **squelette** pendant le chargement.
5. **Densité** — `comfortable` (**48 px**) par défaut ; `compact` (**36 px**) sur les **longues
   listes** (journal d'audit, clients) ; **jamais** de densité compacte sur une cible tactile.
6. **Retour sensoriel et messages** — actions destructrices **confirmées** (dialogue) ; succès et
   erreurs par **toast** (`src/components/ui/toast.tsx` — **créé** en `P10.2`, dépôt `p1-socle` :
   **l'importe**, ne le recrée pas) ; le texte de remplacement des champs vient de la règle CSS
   globale (ne mets **pas** la variante Tailwind `placeholder:` — `quality:todos` interdit le mot).

### 1.3 Les **5 patterns** exigés par le CDC `v2.32` § 4.3

| Pattern | Où l'exiger |
|:---|:---|
| **Tuile KPI** | `/customers` (clients · encours · points de fidélité) · `/debts` (dette totale · > 30 j · en cours) · `/analytics` (CA · marge nette · seuil) · `/admin/expenses` (charges du mois · categories) · `/admin/audit` (actions du jour · anomalies) |
| **Squelette** | toutes les listes et tous les graphiques |
| **État vide illustré** | clients · dettes · dépenses · journal d'audit · rôles · employés |
| **Toast** | client créé · dette remboursée · dépense saisie · export terminé · rôle modifié |
| **En-tête collant** | clients · journal d'audit · employés · permissions |

**Rendu des états vides** : illustration **SVG inline** de style clay (dégradés doux, ombre
portée, palette de marque) — **pas** de fichier WebP (réservé aux visuels 3D in-app, `UI-01`),
**pas** de dépendance (aucun moteur 3D, `UI-02`).

### 1.4 Les écrans de ton périmètre

| Écran | Points de structuration attendus |
|:---|:---|
| `/customers` | tuiles KPI (clients · encours · fidélité), recherche + filtres en pastilles, **grille** clients sur `card`, **dette** alignée à droite en `tabular-nums`, points de fidélité en badge `surface-2`, état vide illustré, squelette |
| `/customers/[id]` | ① **onglets** ou sections nettes (achats · dettes · points) ② **fiche d'identité** en tête (surface `elev-1`) ③ historique en **en-tête collant** ④ totaux alignés |
| `/debts` | tuiles KPI (encours total · > 30 j · dossiers en cours), **jauge de plafond** conservée (`FCT-703`), tri + filtres, bouton « encaisser » **primaire** par ligne, état vide illustré |
| `/admin/audit` | tuiles KPI, **filtres** (utilisateur · action · période) en pastilles, table à **en-tête collant** et **densité compacte** proposée (liste longue), export CSV, état vide illustré |
| `/admin/expenses` | tuiles KPI (charges du mois · par catégorie), table des dépenses avec **contre-passation** visible (`FCT-801`), état vide illustré |
| `/analytics` | tuiles KPI **avec sparkline** (CA · marge nette), graphiques Recharts **thémés** (rayons, axes, infobulles, **3 séries max**), sélecteur de période, bouton « exporter » primaire |
| `/admin/users` | tuiles KPI (utilisateurs · par rôle), table des employés (rôle · PIN · état), actions « réinitialiser le PIN » / « désactiver » en `ghost`, état vide illustré |
| `/admin/roles` | matrice des permissions **lisible** (ligne = permission, colonne = rôle), cases à **≥ 48 px**, verrouillage auto-protection **explicite** (`FCT-115`…`FCT-119`) |
| `/admin/settings` | formulaire **groupé** par thème (devise · boutique · stock), valeurs alignées à droite, bouton « enregistrer » primaire, confirmation si modification sensible |
| `/analytics/print` | feuille d'impression : **typographie** lisible, montants `tabular-nums`, noir sur blanc — **hors** du thème OLED |

## 2. Ce que tu ne fais pas

- Tu ne modifies **que** : `src/app/(admin)/**` · `src/app/admin/**` · `src/app/analytics/**` ·
  `src/components/customers/**` · `src/components/expenses/**` · `src/components/settings/**` ·
  `src/components/analytics/**` · `src/components/audit/**` · `src/components/admin/**` ·
  `src/lib/__tests__/**` **uniquement** si une preuve doit être **adaptée** à la nouvelle structure
  (jamais affaiblie).
- Tu ne touches **ni** aux écrans `(pos)/**` et `(inventory)/**`, **ni** aux composants `pos/**` et
  `inventory/**` : c'est `P10.2` (agents en **parallèle**).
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
(**0** anomalie) · `npx prisma validate` (**valide**).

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
