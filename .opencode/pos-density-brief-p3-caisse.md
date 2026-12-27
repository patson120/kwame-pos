# Brief — `p3-caisse` — `/pos` : plus de défilement horizontal + densité mobile

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Livrable hors plan n° 5 : **correction responsive** de la section « grille de produits » de `/pos`.

---

## 0. Mandat

Le chef de projet a demandé (27/12/2026) : « *dans la page dont la route est `/pos` rendre la
section grille de produits responsive de manière à ne pas scroller horizontalement dans la page puis
réduire la taille des textes et boutons lorsqu'on est sur mobile* ».

La passe précédente (`5ba39b4`) a rendu l'écran lisible **en dessous** de 460 px (grille sur une
colonne, tuiles qui se replient). Elle a laissé **deux** choses :

1. la page `/pos` **scrolle encore horizontalement** sur un écran de 360 px ;
2. la **charge typographique** et les **boutons** restent à l'échelle **desktop** sur mobile.

> **Accord de dépôt explicite de l'architecte** : `src/components/pos/**` et `src/app/(pos)/**`
> relèvent de `p3-caisse`. **Aucun autre dépôt n'est touché** : ni `src/app/globals.css` (le design
> system — **déjà modifié par l'architecte**, voir § 3), ni `src/components/shell/**`, ni
> `src/components/ui/**` (sauf **lecture**), ni `locales/**`, ni `prisma/**`, ni `scripts/**`, ni
> `src/server/**` (sauf **lecture**), ni `PLAN.md`, ni `SUIVI.md`, ni les fichiers contractuels.

---

## 1. Les sources du défilement horizontal (mesurées — recalcule-les si elles sont fausses)

Largeur utile du contenu de la section « grille de produits » sur un écran de **360 px** :

```
360 (viewport) − 32 (main px-4) − 2 (bordure de carte) − 48 (CardContent p-6) = 278 px
```

Quatre lignes de la section **dépassent** cette largeur (leur contenu est plus large que la
boîte, et rien ne les contraint) :

| # | Ligne | Fichier | Pourquoi elle déborde |
| :--- | :--- | :--- | :--- |
| 1 | **Saisie manuelle du code-barres** | `src/components/pos/barcode-scanner.tsx` (~l. 374) | `div.flex.gap-2` : un `Input` (`w-full`, mais `min-width: auto` ⇒ largeur intrinsique d'un `<input>` ≈ 160 px) + un `Button` **avec libellé** (`px-6 py-3` ⇒ ≈ 130 px) ⇒ **≈ 298 px > 278 px** |
| 2 | **Pagination** | `src/components/pos/pos-terminal.tsx` (~l. 522) | `nav.flex.justify-between.gap-3` : « Précédent » (≈ 94 px) + « Page 1 of 12 » (≈ 105 px) + « Suivant » (≈ 80 px) + 2 gaps (24 px) ⇒ **≈ 303 px > 278 px** (en anglais : « Previous » ⇒ idem) |
| 3 | **Recherche** | `src/components/pos/pos-terminal.tsx` (~l. 425) | `div.flex.items-center.gap-2` : `Input` (`w-full`, largeur intrinsique ≈ 160 px) + bouton d'effacement (48 px) ⇒ ≈ 216 px — **à la limite** : rien ne contraint l'input de rétrécir (`min-width: auto`) |
| 4 | **Filtres de catégorie** | `src/components/pos/category-filter.tsx` (~l. 69) | `div.flex.gap-2.overflow-x-auto` : le défilement **interne** est correct, mais la ligne doit porter `min-w-0` pour que le geste reste **contenu** et ne pousse pas la page |

> Les **deux** causes structurelles : (a) un élément `flex` **sans** `min-w-0` ne rétrécit pas en
> dessous de sa largeur intrinsèque ; (b) une ligne de boutons **sans** `flex-wrap` déborde au
> lieu de passer à la ligne.

**Objectif mesurable** : sur un écran de **360 px**, `/pos` **ne défile pas horizontalement** —
le contenu de la section « grille de produits » comme le reste de l'écran. Aucun texte n'est
tronqué, aucun bouton n'est coupé.

---

## 2. Ce qui est demandé

### 2.1 Plus de défilement horizontal

- Corrige les **quatre** lignes du tableau § 1 à la **racause** (pas de `overflow-x-hidden`
  cosmétique sur l'écran : ce serait un pansement qui masque le défaut et qui **désactive** le
  défilement horizontal même là où il est légitime, par exemple le bandeau de filtres) :
  - toute ligne `flex` qui contient un `Input` ou un bouton **libellé** porte `min-w-0` (et
    `flex-wrap` si les éléments ne peuvent pas tenir côte à côte) ;
  - la pagination **passe à la ligne** quand la largeur ne suffit pas (`flex-wrap`), et son
    indicateur de page peut **réduire** sa largeur (`min-w-0`) ;
  - le bandeau de filtres conserve son défilement **interne** et le **contient** (`min-w-0`).
- **Aucune** perte de fonction : la saisie manuelle du code-barres reste utilisable (le bouton
  passe sous le champ si nécessaire), la pagination reste utilisable, les filtres restent
  accessibles au doigt.

### 2.2 Textes et boutons **plus petits** sur mobile

Le design system a été étendu par l'architecte (§ 3) : l'écran `/pos` pose
`data-pos-density="compact"` sur sa racine, et l'échelle typographique se **resserre** sous
**768 px** (18 px pour `type-title`, 14 px pour `type-body`, 11 px pour `type-caption`…). **Tu
n'as pas à toucher aux rôles typographiques** : ils se resserrent **seuls**.

Ta part :

- **boutons** : resserre les **marges** et les **hauteurs** des boutons de la section sur mobile —
  par exemple `px-6 py-3` → `px-3 py-2 sm:px-6 sm:py-3`, `h-16` → `h-14 sm:h-16` pour le bouton
  « PAYER » ;
- **champs** : le `Input` de recherche et celui de saisie manuelle gardent leur hauteur
  (**48 px**, `min-h-touch`) mais resserrent leurs **marges** et leur **taille de texte** sur
  mobile ;
- **tuiles produit** : l'image (56 px) et les marges internes peuvent être **resserrées** sur
  mobile — la tuile doit rester comfortable au doigt (cible ≥ 48 px) ;
- **indicateurs** : la rangée KPI (`PosKpiRow`) se resserre sur mobile (valeurs moins hautes) ;
- **puce de stock** : la pastille de rupture de la tuile peut resserrer ses marges.

> ⚠️ **Garde-fou** : les **cibles tactiles** ne descendent **jamais** sous **48 × 48 px**
> (`UI-07`, `NFR-07`) — le garde-fou `quality:a11y` le vérifie et sort en erreur sinon. Seuls
> les **marges**, les **hauteurs au-delà de 48 px** et les **textes** changent.

### 2.3 Ce qui ne change pas

- **Aucun** changement de comportement métier : ni Server Action, ni panier, ni scan, ni
  pagination serveur, ni logique de rupture (`RG-003`).
- **Aucun** changement de l'**échelle normative** du § 4.3 : les rôles typographiques restent
  ce qu'ils sont (c'est l'**override** scopé qui fait la densité mobile).
- Les **jetons sémantiques** du design system uniquement (thème OLED préservé, contrastes AA).
- Aucune nouvelle dépendance ; TypeScript strict ; zéro TODO/FIXME/placeholder ; zéro `any`.

---

## 3. Ce que l'architecte a **déjà** fait (design system)

`src/app/globals.css` — ajout d'une **densité typographique scopée** :

```css
@media (max-width: 767px) {
  [data-pos-density="compact"] {
    --text-title: 18px;    --leading-title: 24px;
    --text-heading: 15px;  --leading-heading: 21px;
    --text-body: 14px;     --leading-body: 20px;
    --text-caption: 11px;  --leading-caption: 15px;
  }
}
```

- Les six rôles lisent `var(--text-*)` : la surcharge est **héritée** par toute la descendance de
  l'élément qui porte l'attribut.
- Il te suffit de poser **`data-pos-density="compact"`** sur la **racine** de l'écran `/pos**
  (`src/app/(pos)/pos/page.tsx`) : toute la section « grille de produits » se resserre sous
  768 px, et **retrouve** l'échelle normative au-delà.
- Vérifie que l'override est **effectif** (build + inspection du CSS compilé : les variables
  `--text-title: 18px` doivent être présentes dans le CSS généré).

---

## 4. Preuve attendue

Ajoute une preuve dans `src/lib/__tests__/` (dépôt `p1-socle` — **accord de l'architecte
accordé** pour ce brief, périmètre **strictement borné** aux fichiers de test que tu crées) qui
vérifie au minimum :

1. **aucune** ligne de la section « grille de produits » ne peut déborder : chaque ligne `flex`
   contenant un `Input` ou un bouton libellé porte `min-w-0` (ou `flex-wrap`) ;
2. l'écran `/pos` **pose** `data-pos-density="compact"` ;
3. le CSS compilé porte bien l'override typographique (ou, à défaut, la classe/attribut est
   présent et les variables de densité sont déclarées dans `globals.css`).

> Rappel de méthode : le runner vitest est en environnement **`node`** (ni `jsdom`, ni Testing
> Library, et **aucune** dépendance nouvelle autorisée) : la preuve procède par **invariant
> structurel** (lecture du code livré). Précise la méthode dans le rapport.

---

## 5. Contrôles (rapporte les sorties réelles)

```
npx tsc --noEmit          # 0 erreur
npm run lint              # 0 avertissement
npm run build             # exit 0
npm run quality:all       # exit 0 — les 8 garde-fous à 0 (dont quality:a11y)
npm test                  # verts / 0 échec (ta preuve s'ajoute)
```

> La **base locale** est shared : si un test échoue sur l'**état** de la base (shift, ventes,
> mouvements résiduels), **signale-le** — ne réinitialise pas la base sans le dire.

---

## 6. Rapport (les **4** parties, `AGENTS.md` § 4)

1. **Tableau de traçabilité** : `fichier:ligne` → débordement / taille → correctif → exigence
   concernée (`FCT-301`, `FCT-302`, `FCT-303`, `UI-05`, `UI-07`, `NFR-07`, `I18N-03`).
2. **Commandes exécutées et résultats réels** (les 5 ci-dessus) + preuve du test ajouté.
3. **Écarts et points à valider** (notamment : ce qui reste à vérifier **à l'œil** sur un vrai
   téléphone — la preuve est structurelle, pas visuelle).
4. **Non fait et raison**.

**Aucun commit git** — l'architecte engage.
