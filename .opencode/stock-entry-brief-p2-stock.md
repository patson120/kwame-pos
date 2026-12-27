# Brief — `p2-stock` — la saisie de stock doit être **trouvable**

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Livrable hors plan n° 6 : **découvrabilité de l'entrée de stock** sur `/inventory`.

---

## 0. Mandat

Le chef de projet a demandé (27/12/2026) : « *en tant qu'administrateur, je ne vois pas le champ qui
permet d'entrer le stock d'un produit* ».

**Ce n'est pas un champ manquant : c'est un chemin introuvable.** Le produit n'a **pas** de champ
« stock » — et il ne doit pas en avoir : le CDC (`FCT-502`) énumère les champs du produit
(*nom, code-barres, catégorie, unité, prix achat/vente/gros + seuil gros, seuil d'alerte, image 3D,
parent/enfant + `packSize`*) et **le stock n'y figure pas**. Le stock se saisit par des
**mouvements** : `FCT-505` (réception avec n° de lot + péremption), `FCT-504` (ajustements typés
avec motif obligatoire).

Ces gestes **existent** dans l'application — mais l'admin ne les trouve pas :

| Où | Ce qui existe | Le problème |
| :--- | :--- | :--- |
| La **fiche produit** (`src/components/inventory/product-card.tsx`) | 3 gestes : historique, modification, suppression | **aucun geste de stock** — le caissier ouvre une fiche et ne voit pas comment entrer du stock |
| L'écran **`/inventory`** (`src/app/(inventory)/inventory/page.tsx`) | 4 cartes d'opérations (réception de lot, sortie par perte, inventaire physique, décomposition de carton) | elles sont **en dessous** du catalogue, dans une grille de cartes : il faut faire défiler tout le catalogue (paginé) pour les atteindre |

> **Accord de dépôt explicite de l'architecte** : `src/components/inventory/**` et
> `src/app/(inventory)/**` relèvent de `p2-stock`. **Accord complémentaire** pour
> `locales/fr.json` et `locales/en.json` (dépôt `p1-socle`) : **strictement** les **libellés** des
> nouveaux gestes (parité stricte FR/EN à vérifier). **Aucun autre dépôt n'est touché** : ni
> `src/server/**` (sauf **lecture**), ni `prisma/**`, ni `scripts/**`, ni `src/components/pos/**`,
> ni `src/components/shell/**`, ni `src/app/(admin)/**`, ni `PLAN.md`, ni `SUIVI.md`, ni les fichiers
> contractuels.

---

## 1. Ce qui est demandé

### 1.1 Un geste de saisie de stock **sur la fiche produit**

La fiche produit gagne un **quatrième geste** — « **entrer du stock** » — qui ouvre le formulaire
de **réception de lot** avec le produit **déjà sélectionné**.

Contraintes :

- le geste reste **secondaire** (`outline`), comme les trois autres — la fiche n'a qu'une action
  primaire, la **suppression** (`destructive`) ;
- il **pré-sélectionne** le produit dans le formulaire : l'admin n'a plus à choisir ;
- il **n'ajoute aucun champ « stock »** au formulaire produit (`FCT-502` inchangé) : le stock entre
  par un **mouvement**, tranché ;
- le libellé est **traduit** (FR/EN) et l'action est **annoncée** (`aria-label` quand l'icône seule
  ne suffit pas, `NFR-07`, `I18N-03`).

### 1.2 **Une seule** instance du formulaire de réception

Le formulaire de réception existe **déjà** (`src/components/inventory/batch-receipt-panel.tsx`) :
il ne doit **pas** être dupliqué. Extracte la **logique de formulaire** dans un composant
partagé, et sers-en **dans les deux** points d'entrée (la fiche produit et l'écran `/inventory`).

Le point d'entrée depuis la fiche produit suppose un **dialogue** (`src/components/ui/dialog.tsx` est
la primitive du design system) monté **une seule fois** — par exemple dans
`src/components/inventory/inventory-manager.tsx`, qui possède déjà les fiches produits et leur
état.

### 1.3 Les opérations de stock doivent être **visibles en haut** de l'écran

Sur `/inventory`, les **4** opérations de stock (réception de lot, sortie par perte, inventaire
physique, décomposition de carton) doivent être **atteignables sans faire défiler** toute la page :
passe en **tête** de l'écran (rangée d'actions **secondaires**, sous les indicateurs), et supprime
la grille de cartes du bas — ou, si tu judges la suppression trop lourde, **fais** les quatre
actions de la rangée **ouvrir** les panneaux correspondants (dialogue) au lieu de laisser des
cartes inaccessibles en bas de page.

> ⚠️ Une seule **action primaire** par écran (`CDC v2.32` § 4.3) : « Nouveau produit » reste
> primaire ; les quatre opérations de stock sont **secondaires** (`outline` / `ghost`).

### 1.4 Ce qui ne change pas

- **Aucune** exigence du CDC n'est créée ou modifiée : `FCT-502` (le produit n'a pas de champ
  stock), `FCT-504`, `FCT-505`, `SEC-01` (toute entrée reste tracée) sont **inchangés**.
- **Aucun** changement de schéma ; **aucun** changement du comportement métier (les Server
  Actions, les règles de lot, la péremption, FEFO, la traçabilité d'audit sont **intacts**).
- Aucune nouvelle dépendance ; TypeScript strict ; zéro TODO/FIXME/placeholder ; zéro `any`.
- Jetons sémantiques du design system ; cibles tactiles ≥ 48 × 48 px ; contrastes AA ; thème OLED.

---

## 2. Preuve attendue

Ajoute une preuve dans `src/lib/__tests__/` (dépôt `p1-socle` — **accord de l'architecte accordé**
pour ce brief, périmètre **strictement borné** aux fichiers de test que tu crées) qui vérifie :

1. la fiche produit porte un geste de saisie de stock **lié** à la réception ;
2. le formulaire de réception **n'est dupliqué** nulle part (une seule implémentation) ;
3. les **4** opérations de stock sont **atteignables** depuis le haut de l'écran `/inventory`.

> Rappel de méthode : le runner vitest est en environnement **`node`** (ni `jsdom`, ni Testing
> Library) : la preuve procède par **invariant structurel** (lecture du code livré). Précise la
> méthode dans le rapport.

---

## 3. Contrôles (rapporte les sorties réelles)

```
npx tsc --noEmit          # 0 erreur
npm run lint              # 0 avertissement
npm run build             # exit 0
npm run quality:all       # exit 0 — les 8 garde-fous à 0 (dont quality:a11y)
npm test                  # verts / 0 échec (ta preuve s'ajoute)
```

---

## 4. Rapport (les **4** parties, `AGENTS.md` § 4)

1. **Tableau de traçabilité** : `fichier:ligne` → geste manquant → correctif → exigence concernée
   (`FCT-502`, `FCT-504`, `FCT-505`, `SEC-01`, `UI-07`, `NFR-07`, `I18N-03`).
2. **Commandes exécutées et résultats réels** (les 5 ci-dessus) + preuve du test ajouté.
3. **Écarts et points à valider** (notamment : ce qui reste à vérifier **à l'œil**).
4. **Non fait et raison**.

**Aucun commit git** — l'architecte engage.
