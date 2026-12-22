# Phase 12 — lot `P12.1` : **refonte et conformité fonctionnelle** du popover de ligne (quantité · remise · note)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de `p3-caisse`** (dépôt `src/components/pos/**` + `src/app/(pos)/**`) — premier lot de la
> phase 12 (« Modale de ligne »), ouverte le 22/12/2026 sur demande du chef de projet.

## 1. La demande

« *fais aussi la refonte du formulaire de modification de la quantité commandé et remise puis rends
cette modale complètement fonctionnelle* ».

Le composant visé est **`src/components/pos/cart-line-popover.tsx`** (**499** lignes) — le popover
de **ligne de panier** : il porte la **quantité**, la **remise de ligne** (FCFA ou %) et la
**note libre** (`FCT-305`, `RG-014`, `RG-009`, `AD-06`). C'est l'écran que le caissier ouvre
en **tapant une ligne du panier** : c'est le geste le plus fréquent après le scan.

**État mesuré** : la refonte **visuelle** est déjà **partiellement** faite (jetons `rounded-dialog`,
`surface-raised`, `elev-2`, `type-*`, `border-subtle` — donc le nouveau design system est
appliqué), mais la modale n'est **pas** complètement fonctionnelle : **6** défauts sont
identifiables dans le code livré, sans interprétation.

## 2. Les **6** défauts fonctionnels à corriger

### `F1` — l'application **n'est jamais confirmée** à l'écran

`commitQuantity` (`:191-199`) et `commitDiscount` (`:208-214`) appliquent la modification **sans
rien afficher** : le popover ne montre ni la **quantité réellement appliquée**, ni la **remise
appliquée** (`line.discount` — `CartLineDiscount`, disponible dans le contexte), ni le **total
de la ligne après remise**. Le caissier ne sait pas si sa saisie a été **prise en compte**.

➜ **Correctif** : afficher un **bloc de confirmation** lisant l'état **appliqué** (quantité
normalisée, remise appliquée et son mode, total de la ligne **après** remise), et distinguer
« *saisie en cours* » de « *état appliqué* » (par exemple : la valeur du champ reste modifiable,
mais un encadré « *appliqué* » montre ce qui est réellement en vigueur).

### `F2` — la saisie de la remise n'est **ni validée ni bornée** avant l'appel

`:426-434` : `discountValue` est une **chaîne libre** ; `commitDiscount` appelle `applyDiscount`
sans lire le résultat. Le domaine sait pourtant refusener (`invalid-discount`,
`discount-exceeds-line`, `discount-requires-pin` — `src/lib/pos-cart.ts:391-407`) et le popover
affiche l'erreur **du contexte** (`lineError` → `CartErrorAlert`), mais **seulement après**
l'échec, et l'utilisateur a dû Discover la faute.

➜ **Correctif** : **validation locale avant l'appel** (bornes : **0 % ≤ x ≤ 100 %** ; en FCFA :
**0 ≤ x ≤ total de la ligne** ; format : virgule décimale acceptée, un seul séparateur) —
message d'erreur **clair et local** ; puis, en cas de refus du domaine, **conserver** la saisie
et afficher l'erreur **de l'état appliqué** (jamais de perte de saisie).

### `F3` — le **pas** de la quantité est figé à **1 unité** (`:274`, `:311`)

`line.quantityMilli ± 1000` : pour un produit **vendu au poids** (unité `kg` — l'huile 5 L, le riz
parfumé 25 kg, les pommes de terre), un pas de **1 kg** est **inutilisable** : la boutique vend
au kilo. Le pas doit être **adapté à l'unité** de la ligne (`line.unit`).

➜ **Correctif** : pas **unitaire** pour les unités **décomptables** (`pièce`, `botteille`, `bidon`,
`pot`, `boîte`, `carton`, `sac`, `paquet`, `bouteille`…), pas **décimal** (0,1) pour les unités de
**masse** (`kg`, `g`) — la règle est **documentée** dans le composant et **testée**. Le pas doit
rester **un multiple** de la **précision de saisie** admise (`RG-014` : décimales autorisées).

### `F4` — le popover **ne suit pas** la ligne : il reste **figé** au défilement

Le popover est positionné en ** absolu** (`position.top/left`, `:245-250`) : au défilement de la
liste du panier, la **ligne se déplace** mais le popover **reste à sa position initiale** — il
pointe alors vers **rien** (ou vers une autre ligne). C'est un défaut **d'usage**, visible dès la
première tentative.

➜ **Correctif** : **repositionner** le popover sur les événements de **défilement** et de
**redimensionnement** (et sur tout changement de la ligne ciblée), en mesurant la position
**réelle** de la ligne au moment du rendu.

### `F5` — le popover peut **sortir de l'écran**

Aucune **bornure** : sur un petit écran (ou une ligne basse du panier), le popover peut
dépasser sous le bord inférieur / à droite → des champs **hors d'atteinte**, y compris avec le
clavier.

➜ **Correctif** : **bornure** dans la fenêtre (hauteur et largeur disponibles), avec un
**renversement** de l'ancre si la place manque (au-dessus / à gauche), et un **défilement
interne** si la hauteur disponible est insuffisante.

### `F6` — l'**aide** et les **états** ne sont pas annoncés

`:328-330` (indice d'unité), `:459-462` (indice de la remise) sont des `<p>` décoratifs non
annoncés ; les erreurs sont un `CartErrorAlert` sans association programmatique ; les boutons
`−` / `+` n'ont **aucun** raccourci clavier.

➜ **Correctif** : `aria-describedby` sur les champs qui portent un indice ; messages d'erreur
**rattachés** (`role="alert"` + `aria-describedby`) ; **raccourcis clavier** `+` / `−`
(donc `Ctrl`+`+` ? non : les touches `+`/`-` du pavé numérique, avec `aria-keyshortcuts`) et
`Entrée` pour valider, `Échap` pour fermer (déjà présent).

## 3. La **refonte visuelle** — dans le design system livré

Structure cible (cohérente avec les autres écrans refondus) :

| Bloc | Traitement |
|:---|:---|
| **En-tête** | nom du produit en `type-title` + **sous-titre** (quantité × prix unitaire) en `type-caption` ; bouton de fermeture `ghost` |
| **Quantité** | `type-heading` + pavé `−` / `+` (≥ **48 px**) + champ `type-body` en `text-amount` ; pas **adapté à l'unité** ; **indice d'unité** annoncé |
| **Prix / gros** | bloc `surface-2` + `rounded-card` + `border-border-subtle` ; badge « prix gros » + action « retour au prix détail » (`outline`) ; **dérogation invalidée** signalée (`role="alert"`) |
| **Remise** | `type-heading` + **sélecteur de mode segmenté** (`%` / `FCFA`, `aria-pressed`) + champ + **raccourcis −5 % / −10 %** (`outline`) + **action primaire** « Appliquer » ; **bloc « remise appliquée »** (mode, valeur, montant) |
| **Note** | `type-heading` + `textarea` `rounded-field` + `type-body` ; `rows` ajusté |
| **Total de ligne** | bloc `surface-2` : **total après remise** en `type-title` `text-amount` (tabulaire) ; **total avant remise** en `type-caption` si elle diffère |
| **Erreurs** | `role="alert"`, `text-destructive-text` (rôle **texte**, lisible en OLED — cf. `AN-P10.6-2`) |

Contraintes de conception :
- **une seule action primaire** par modale (« Appliquer » pour la remise) ; les autres sont
  `outline` / `ghost` ;
- **≥ 48 px** sur toutes les cibles (le garde-fou `quality:a11y` le vérifie — le popover est dans
  un **portail**, hors du périmètre `src/app/**` : vérifie que ses cibles sont bien couvertes) ;
- le **Mode ENEO** reste un **OLED pur** ; la palette de marque est inchangée ;
- **aucune largeur fixe** (libellés EN plus longs) ; `truncate` / `min-w-0` si besoin ;
- **zéro** littéral utilisateur dans le JSX (tout par `useTranslations`) — FR **et** EN.

## 4. Ce que tu ne fais pas

- Tu ne modifies **que** `src/components/pos/**` (et `src/app/(pos)/**` si nécessaire) **+**
  `locales/fr.json` + `locales/en.json` (**parité stricte**) **+** **un** fichier de preuve dans
  `src/lib/__tests__/**` (**accord de l'architecte** pour ce dépôt, qui est celui de `p1-socle`).
- Tu ne modifies **ni** `src/lib/pos-cart.ts` (le **domaine** est correct : les codes d'erreur
  existent, `line.discount` est exposé), **ni** `src/components/pos/pos-cart-provider.tsx`
  (**déjà** conforme), **ni** `src/lib/offline/**`, `src/components/offline/**`, `scripts/**`,
  `tests/**`, `prisma/**`, `package.json`, `next.config.mjs`, `tsconfig.json`, ni les fichiers
  contractuels.
- **Aucune** assertion de preuve affaiblie ; **aucun** comportement métier modifié (le **domaine**
  décide, la modale ne fait que le présenter) — la modale **ne tranche rien** par elle-même.
- Tu ne committes pas, tu ne pousses pas.

## 5. Contrôles (rapportés **chiffrés**)

`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm run quality:a11y` (**0** anomalie —
**y compris** les cibles du popover) · `npm run quality:all` (**exit 0**) ·
`npm run quality:todos` (**0**) · `npm run quality:coverage` (**133** exigences) · parité des
locales (**identique**) · `npm test` (**1 535** verts / **0** échec) · `npm run db:verify`
(**137/137**) · `npx prisma validate` (**valide**).

## 6. Preuve attendue

Un fichier `src/lib/__tests__/p12-line-popover.test.ts` couvrant, en **règles pures** (le
composant est un client React : on teste ce qui est **calculable** sans DOM) :
- le **pas** de quantité **par unité** (unitaire vs décimal) et son **arrondi** ;
- la **validation** de la remise (bornes **0–100 %**, **0–total de ligne**, format, un seul
  séparateur) ;
- le **calcul** du total de la ligne **après** remise (arrondi **centimes**, `BigInt`, jamais de
  `Float`) ;
- la **position** du popover **bornée** dans la fenêtre (renversement si la place manque) ;
- **17** régressions injectées → **16** détectées, comme les autres lots de la phase 11 (la
  preuve doit rester **discriminante**).

## 7. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : `F1`→`F6` → `fichier:ligne` → avant → après → **comportement observable** ;
2. **Commandes et résultats chiffrés** (§ 5) ;
3. **Écarts et points à valider** : ce qui n'a pas pu être fait dans ton dépôt, et pourquoi ;
4. **Non fait** : ce qui reste et pourquoi.
