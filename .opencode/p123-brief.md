# Phase 12 — lot `P12.3` : la modale de ligne **centrée à l'écran, avec overlay**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de `p3-caisse`** (dépôt `src/components/pos/**`) — transformation du popover de ligne en
> **vraie modale centrée**. Demande du chef de projet (22/12/2026) : « *je veux que cette modale
> pour la remise et quantité soit centrée à l'écran avec un overlay en background* ».

## 1. Ce qui change

Le composant `src/components/pos/cart-line-popover.tsx` est aujourd'hui un **popover ancré** à la
ligne du panier : rendu dans un **portail**, positionné en absolu sur la ligne (`position.top/left`),
`role="dialog"` avec **`aria-modal="false"`**, sans voile, et **non modal** (le reste de l'écran
reste accessible).

➜ Il devient une **modale centrée** : voile de fond, boîte centrée, `aria-modal="true"`, focus
**piégé** dedans, défilement de la page **bloqué** tant qu'elle est ouverte.

**Ce qui ne change pas** (tout le travail de `P12.1` est conservé) : le bloc « **État appliqué** »
· la **validation locale** de la remise (bornes **0–100 %** / **0–total**, format) · le **pas** de
quantité **adapté à l'unité** · les raccourcis **clavier** (`+`/`−`, `Entrée`, `Échap`) · le
**focus** qui entre sur le champ quantité et qui **revient** sur la ligne à la fermeture · la
distinction **erreur réseau / autre erreur** · les **libellés** FR/EN · le **design system** livré.

## 2. Ce que tu dois faire

### 2.1 La structure — voile + boîte centrée

```
fixed inset-0 z-40           ← le VOILE (fond)
  └─ backdrop : bg-overlay   ← jeton `--overlay` (240 10% 8% @ 60 %), aria-hidden
  └─ flex items-center justify-center  ← la boîte centrée
       └─ role="dialog" aria-modal="true" aria-labelledby={titreId}
            └─ z-45        ← SOUS le PIN Manager (z-50) : la remise > 10 % doit
                             pouvoir s'enAbove par-dessus
```

⚠️ **Ordre des z-index** (à respecter, sinon la remise > 10 % redevient inaccessible) :
voile **z-40** < boîte **z-45** < **PIN Manager z-50** (Radix Dialog) < toasts/voiles hors-ligne
**z-60**.

### 2.2 Le **comportement modal** — à implémenter (il n'existe pas aujourd'hui)

| # | Exigence | Attendu |
|:---:|:---|:---|
| 1 | **Focus piégé** | `Tab` / `Shift+Tab` **bouclent** dans la modale ; le focus **n'atteint** pas les éléments derrière |
| 2 | **Focus initial** | le champ **quantité** (déjà le cas) |
| 3 | **Focus restitué** | à la fermeture, le focus **revient** sur la ligne (`cart-line-item.tsx:287-296`, déjà en place) |
| 4 | **Défilement bloqué** | le corps de la page ne **défile plus** tant que la modale est ouverte ; il est **restauré** à la fermeture (même si la fermeture vient d'un `reset()` ou d'une erreur) |
| 5 | **Clic sur le voile** = fermer | avec le **même** comportement que le bouton de fermeture (la **note** est enregistrée) |
| 6 | **Clic dans la boîte** ≠ fermer | le défaut `F7`/`D1` (« un clic dans le popover le fermait ») **ne doit pas** revenir : le voile est le seul élément fermant au clic |
| 7 | **`Échap`** | ferme (déjà en place) |
| 8 | **Accessibilité** | `aria-modal="true"` · `aria-labelledby` (titre = nom du produit) · le voile `aria-hidden` · le contenu de fond **inert** pour les technologies d'assistance |
| 9 | **Adapté au mobile** | la boîte ne dépasse **jamais** la fenêtre (hauteur disponible, **défilement interne** si la boîte est plus haute que l'écran — un téléphone de 5″ en boutique) |

### 2.3 L'**ancrage** devient inutile — à **supprimer proprement**

Le popover est ancré à la ligne (`anchorRef`, `position`, les écouteurs `scroll`/`resize`, la
règle `computePopoverPlacement` de `cart-line-popover-rules.ts`, les cas de preuve de
**positionnement**). Une modale centrée **n'a plus** besoin de tout cela : **supprime** le
positionnement, ses écouteurs et la règle devenue morte (et les **cas de preuve** correspondants
seront **mis à jour** par `p6-recette` — **signale-le** dans ton rapport).

⚠️ Le **focus** qui **revient** sur la ligne à la fermeture **reste** (il dépend de la ligne, pas
du popover) — et l'ouverture **continue** de se faire au clic sur la ligne (`cart-line-item.tsx`) :
**ne touche pas** à ce mécanisme d'ouverture, **excepté** le `aria-expanded` / l'annotation
`aria-haspopup` qui doivent dire « modale » (`aria-haspopup="dialog"`).

### 2.4 Le rendu visuel

- **voile** : le jeton `--overlay` du design system (pas un `bg-black/50` nouveau) ;
- **boîte** : `surface-raised` · `rounded-dialog` · `border-border-subtle` · `elev-3` (c'est une
  modale : elle **flotte** au-dessus de tout) · largeur bornée (`max-w`), **jamais** de largeur fixe ;
- **contenu** : inchangé (état appliqué, quantité, prix de gros, remise, note, erreurs) — seule
  la **structure** change ;
- Mode ENEO : le voile et la boîte restent **lisibles** dans le thème OLED (contrastes **AA**).

## 3. Ce que tu ne fais pas

- Tu ne modifies **que** `src/components/pos/**` (et `locales/fr.json` + `locales/en.json` si un
  libellé est nécessaire — **parité stricte**). Ni `src/lib/**`, ni `scripts/**`, ni `tests/**`,
  ni `src/app/**` (hors l'annotation `aria-haspopup` de la ligne, dans `cart-line-item.tsx` —
  qui est ton dépôt), ni `prisma/**`, `package.json`, `next.config.mjs`, `tsconfig.json`, ni les
  fichiers contractuels.
- Tu ne modifies **pas** les preuves (`src/lib/__tests__/**`) : tu **signales** les cas à mettre à
  jour (`p6-recette` s'en charge en parallèle) — mais **tes** règles pures
  (`cart-line-popover-rules.ts`) doivent rester **cohérentes** avec le nouveau contrat.
- Tu ne changes **aucun** comportement métier ; la modale **présente** toujours la décision du
  domaine.
- Tu ne committes pas, tu ne pousses pas.

## 4. Contrôles (rapportés **chiffrés**)

`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm run quality:a11y` (**0** anomalie) ·
`npm run quality:all` (**exit 0**) · `npm run quality:todos` (**0**) ·
`npm run quality:coverage` (**133** exigences) · parité des locales (**identique**) ·
`npm test` (verts / **0** échec) · `npm run db:verify` (**137/137**) · `npx prisma validate`
(**valide**) · `npm run build` (**exit 0**).

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : exigence → `fichier:ligne` → avant (popover ancré) → après (modale centrée) →
   **comportement observable** ;
2. **Commandes et résultats chiffrés** (§ 4) ;
3. **Écarts et points à valider** : notamment la **liste exacte** des cas de preuve à mettre à
   jour (`p6-recette`) et ce qui reste **non automatisable** (le **focus piégé** et le
   **défilement bloqué** ne se vérifient pas sans navigateur piloté) ;
4. **Non fait** : ce qui reste et pourquoi.
