# Sous-lot `P7.3` — **Ergonomie tactile : la largeur garantie comme la hauteur**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P7.3` — **3ᵉ lot de la phase 7** (Durcissement métier & ergonomie de terrain)
- **Intitulé** : toute cible tactile a une **largeur** garantie au même titre que sa **hauteur** (≥ 48 px)
- **Agent responsable** : `p3-caisse` (dépôts `src/app/(pos)/**` · `src/server/sales/**` · `src/server/cash/**` · `src/components/pos/**` · `src/app/api/pos/**`)
- **Anomalie levée** : `AN-P6.2-8` (`docs/RECETTE.md` § 4.2)
- **Exigences concernées** : `NFR-07` · `UI-07` (+ `UI-05` `UI-08`)
- **Amendement CDC** : **aucun** — `NFR-07` exige déjà des cibles utilisables « à une main » ; ce sous-lot **applique** la règle, il ne la crée pas.

## 2. Le problème, en termes de boutique

Le garde-fou `npm run quality:a11y` (`scripts/check-a11y.ts`) relève **284** cibles tactiles et en compte
**277** conformes : la **hauteur** de 48 px est garantie **partout** (classe `min-h-touch`), mais **3** cibles
n'ont pas de **largeur** garantie :

| Cible | Fichier | Situation mesurée par le garde-fou |
| :--- | :--- | :--- |
| Pastille « Toutes les catégories » | `src/components/pos/category-filter.tsx:68` | largeur **portée par le contenu** (le libellé) : non prouvable statiquement |
| Pastille de catégorie | `src/components/pos/category-filter.tsx:89` | largeur **portée par le contenu** (le libellé) : non prouvable statiquement |
| Bouton de coupure rapide | `src/components/pos/quick-denominations.tsx:55` | largeur **non garantie** : la classe `min-w-0` de l'appelant **annule** la garantie `min-w-touch` de la primitive `Button` |

**Pourquoi la largeur compte autant que la hauteur, en boutique** : le caissier tape en plein soleil, avec
un doigt **gras** ou un **gant**, sur un écran **petit**. Une cible de 20 px de large sur 48 px de haut se
rate — et se rate **plus** d'une cible ronde. Les trois cibles en cause sont justement les plus
fréquentes du **geste de caisse** : les **pastilles de catégorie** (le premier filtre qu'on touche pour
retrouver une famille de produits) et les **coupures rapides** (le geste de comptage de la caisse, cinq
fois par jour au minimum).

Les **3** cibles ont été repérées à la **recette** (`AN-P6.2-8`) : c'est un **réserve**, pas un défaut
bloquant — mais le CDC (`NFR-07`) exige des cibles « utilisables à une main », et une largeur non
garantie ne l'est pas.

## 3. Ce que tu dois livrer

### 3.1 La correction — **3 cibles**, un seul principe

- `src/components/pos/category-filter.tsx` — les deux `<button>` (ligne 68 et ligne 89) reçoivent la
  **garantie de largeur** du design system : `min-w-touch` (**3rem = 48 px**), exactement comme
  `min-h-touch` qu'ils portent déjà. **Aucun** `<button>` brut ne reste sans largeur garantie.
- `src/components/pos/quick-denominations.tsx:55` — **retire** la classe `min-w-0` : elle annule la
  garantie `min-w-touch` que la primitive `Button` porte déjà (`src/components/ui/button.tsx:36`). Le
  bouton **conserve** ainsi la garantie de la primitive.
- **Aucun** autre changement : ni hauteur, ni couleurs, ni libellés, ni mise en page, ni icônes. La
  correction est **bornée à la largeur**.
- **Vérifie** que la grille des coupures rapides **tient** avec la garantie : 5 colonnes à 48 px minimum
  plus les écarts doivent rester **inférieurs** à la largeur utile de l'écran le plus étroit que tu
  écran le plus étroit que tu retiennes (mobile `grid-cols-2`, `sm:grid-cols-5`) — **mesure** et **rapporte** (si la garantie
  provoquait un débordement, il faudrait `grid-cols-3` à `sm` : **tranche** et dis-le).

### 3.2 La preuve — **statique + HTTP**, avec des dents

Un fichier **new** : `src/lib/__tests__/p73-tactile-width.test.ts` (dans le style des preuves existantes du
dépôt). Il couvre :

1. **Statique** : les **3** cibles déclarent une **garantie de largeur explicite** (`min-w-touch` ou
   équivalence) et **aucune** classe ne l'annule (`min-w-0`) — la vérification porte sur le **code livré**
   (fichiers `src/components/pos/category-filter.tsx` et `src/components/pos/quick-denominations.tsx`),
   pas sur une copie ;
2. **HTTP** : l'application **servie** rend bien ces cibles **avec** la classe de garantie dans le HTML
   (filtre de catégories de `/pos`, barre de coupures rapides de l'écran d'ouverture de caisse
   `/pos/shift`) — la garantie est donc **effective**, pas seulement déclarée ;
3. **non-régression** : la **hauteur** reste garantie (48 px) sur les mêmes cibles, et les **contrastes**
   et la structure « une main » ne changent pas (le garde-fou `npm run quality:a11y` doit rester à **0
   anomalie** et ses **réserves de largeur** doivent tomber de **3** à **0**).

**Dents** : prouve par **mutation contrôlée** que la preuve **échoue** si la garantie est retirée
(`min-w-touch` enlevé, ou `min-w-0` rétabli) — mutation **temporaire**, **retirée** après constat,
`git status` vérifié.

### 3.3 Le durcissement du garde-fou — **tu ne l'écris pas**

`scripts/check-a11y.ts` est le dépôt de `p6-recette` : **tu n'y écris pas**. Tu **signales** dans ton
rapport ce qu'il faut y écrire : une cible dont la **largeur** n'est **pas** garantie doit cesser d'être
une **réserve** et devenir une **anomalie** (sortie **1**) — la règle devient **applicable**, donc
**durable**. Précise : le **seuil** (48 px), la **détection** (`min-w-0` qui annule, absence de
`min-w-*`/`w-*`), le **message** attendu et les **fichiers** concernés. Je le délègue à `p6-recette` juste
après ton lot.

## 4. Décisions de l'architecte (`D1` → `D7`) — **imprératives**

- **D1 — Tu n'écris que dans tes dépôts** : `src/app/(pos)/**` · `src/server/sales/**` · `src/server/cash/**`
  · `src/components/pos/**` · `src/app/api/pos/**` · `src/lib/__tests__/**` (ta preuve). Tu **peux lire** tout
  le dépôt. Tu **ne modifies pas** `docs/**` · `scripts/**` · `tests/**` · `locales/**` · `prisma/**` ·
  `package.json` · `tailwind.config.ts` · `src/components/ui/**` · `src/app/(admin)/**` · `src/app/(inventory)/**` :
  si un contrôle l'exige, tu **t'arrêtes** sur ce point et tu le **signales**.
- **D2 — La correction est **bornée à la largeur**.** Ni hauteur, ni design, ni libellé, ni icône, ni
  mise en page ne bougent.
- **D3 — La garantie est celle du design system** : `min-w-touch` (**3rem**), pas une valeur en pixels
  écrite — `tailwind.config.ts` est hors de ton périmètre : si l'utilitaire n'existait pas, tu le **signales**
  (il existe déjà : `minWidth.touch = 3rem`).
- **D4 — Aucun composant client ne perd sa garantie** : pas de `min-w-0` réintroduit, pas de
  `w-[…]` régressif.
- **D5 — Zéro placeholder, zéro `TODO`, zéro `FIXME`, zéro code mort** (`NFR-05`, `AC-14`) · **aucune**
  nouvelle dépendance · TypeScript **strict**.
- **D6 — Zéro changement de schéma, aucun fichier contractuel** (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`).
- **D7 — Rapport en 4 parties** (`AGENTS.md` § 4) : ① tableau de traçabilité (`NFR-07` `UI-07` →
  `fichier:ligne` → ce qui est implémenté ou **prouvé**) · ② commandes exécutées et résultats **chiffrés** ·
  ③ écarts et points à valider (gravité + propriétaire) · ④ non fait.

## 5. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` · `npm run quality:coverage` · `npm run quality:security` · `npm run quality:a11y`
(**0 anomalie** et **réserves de largeur : 3 → 0**) · `npm run quality:code` · `npm run quality:deadcode` ·
`npm run quality:docs` · `npm run quality:all` · `npm run db:verify` (**137/137**) · **ta preuve** ·
les preuves de non-régression du dépôt `p3-caisse` : `P31_HTTP_PROOF=1` · `P32_HTTP_PROOF=1` ·
`P33_HTTP_PROOF=1` · `P35_HTTP_PROOF=1` · `P38C_HTTP_PROOF=1`.

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`) ; après **tout**
> `npm run db:reset`, le redémarrer également.

## 6. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier contractuel, ni `docs/**`, ni `scripts/**`, ni `tailwind.config.ts`.
- Tu ne touches **ni** au schéma Prisma, **ni** à `locales/**`.
- Tu ne valides **aucun** `AC-xx` et tu ne modifies aucun verdict.
- Tu ne committes pas.
- Tu ne touches **pas** aux **32** composants clients d'autres dépôts qui importent un module
  `"use server"` : c'est un chantier **transverse**, **hors périmètre** (décision de l'architecte).
