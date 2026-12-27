# Brief — `p3-caisse` — `/pos` : responsive mobile

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Livrable hors plan n° 4 : **correction responsive** de l'écran du terminal POS sur mobile.

---

## 0. Mandat

Le chef de projet a demandé (27/12/2026) : « *le design de la route `/pos` doit être bien
responsive sur mobile* ».

L'écran `/pos` (`src/app/(pos)/pos/page.tsx`) est le terminal de caisse : grille produits,
recherche, scan, filtres, panier en **feuille basse**, bouton « PAYER », modale d'encaissement.
Le comportement métier est **correct** ; il s'agit d'un travail d'**ergonomie tactile et de mise en
page**, sans toucher au métier.

> **Accord de dépôt explicite de l'architecte** : `src/components/pos/**` et `src/app/(pos)/**`
> relèvent de `p3-caisse`. **Aucun autre dépôt n'est touché** : ni `src/components/shell/**`
> (la barre basse et la feuille « Plus » font l'objet d'un **autre** brief, `p1-socle`), ni
> `src/components/ui/**` (sauf **lecture**), ni `locales/**`, ni `prisma/**`, ni `scripts/**`, ni
> `src/server/**` (sauf **lecture**), ni `PLAN.md`, ni `SUIVI.md`, ni les fichiers contractuels.

---

## 1. Mesures de référence (relevées dans le code — **recale-les si elles sont fausses**)

Le chrome **fixe** de l'écran `/pos` sur mobile, du bas vers le haut :

| Zone | Repère | Hauteur | Position |
| :--- | :--- | :---: | :--- |
| Barre basse de navigation (`src/components/shell/bottom-nav.tsx`) | `fixed inset-x-0 bottom-0` + `pb-[env(safe-area-inset-bottom)]` | ≈ **68 px** + safe-area | 0 → 68 px |
| Feuille basse du panier **repliée** (`src/components/pos/cart-bottom-sheet.tsx`) | `bottom: calc(4.25rem + env(safe-area-inset-bottom, 0px))`, `translate-y-[calc(100%_-_5rem)]` → **5 rem** visibles | **80 px** | 68 px → **148 px** |
| Bouton « PAYER » (`src/components/pos/payment-modal.tsx`) | `sticky bottom-[10rem]` | 64 px | bord bas à **160 px** |

Et la réserve de défilement du contenu : `src/components/shell/app-shell.tsx` →
`<main className="… pb-28 pt-4 sm:px-6 md:pb-8">` → **112 px** en mobile.

---

## 2. Défauts constatés (à corriger)

### 2.1 Le bas de l'écran est **couvert** par le chrome fixe

`main` réserve **112 px**, mais le chrome fixe mobile de `/pos` occupe **148 px** (barre basse +
feuille basse repliée). Les **36 px** de contenu les plus bas — c'est-à-dire la **pagination**
(« Précédent » / page / « Suivant », dans le `CardFooter` de la grille) et la dernière rangée de
produits — passent **sous** la feuille basse repliée, sur un écran de 640 px de haut.

**Attendu** : sur un écran **360 × 640**, aucun contenu de `/pos` n'est masqué par le chrome fixe,
et la pagination reste **atteignable** au pouce.

### 2.2 Le bouton « PAYER » est **collé** au bord de la feuille basse

`sticky bottom-[10rem]` place son bord bas à **160 px**, soit **12 px** au-dessus du bord supérieur
de la feuille repliée (148 px) : aucune respiration, et le bouton peut être masqué par la feuille
**ouverte** (z-30 contre z-40) sans que le caissier comprenne pourquoi il disparaît.

**Attendu** : le bouton « PAYER » reste **visible et actionnable** sur tous les formats, sans
chevaucher la barre basse de navigation ni la feuille basse du panier.

### 2.3 Audit de l'écran en 360 px de large

Vérifie, et corrige si besoin, **sans changer le métier** :

- la **grille produits** (`grid-cols-2 … xl:grid-cols-4`) : pas de débordement horizontal, les
  tuiles restent lisibles et cliquables ;
- la **rangée d'indicateurs** (`PosKpiRow`, `grid-cols-2`) et les **filtres de catégorie**
  (bandeau à défilement horizontal) ;
- la **barre de recherche** (champ + bouton d'effacement) ;
- le **panneau du panier** dans la feuille basse : les totaux et le bouton de remise globale
  restent lisibles, la liste des lignes défile **dans** la feuille et non derrière ;
- la **modale d'encaissement** (`max-h-[90dvh] w-[calc(100%-2rem)]`) : sur 360 px, les raccourcis
  et la saisie de la monnaie ne débordent pas ;
- les **cibles tactiles** restent **≥ 48 × 48 px** (`min-h-touch` / `min-w-touch`) et les libellés
  anglais ne sont pas tronqués (`I18N-03`) ;
- aucun **texte** n'est coupé horizontalement, aucun élément ne déborde de l'écran.

---

## 3. Contraintes

- **Aucun** changement de comportement métier : pas de modification des Server Actions, du panier,
  du scan, de la pagination serveur ni de la logique de rupture (`RG-003`).
- **Aucune** nouvelle dépendance ; TypeScript strict (`strict`, `noUncheckedIndexedAccess`) ; zéro
  TODO/FIXME/placeholder ; **zéro** `any`.
- Les **jetons sémantiques** du design system uniquement (pas de couleur en dur) — thème OLED
  préservé (`UI-09`) ; contrastes AA.
- Les conventions déjà présentes dans les composants POS : `min-h-touch`, `rounded-control`,
  `type-*` pour les rôles typographiques, `duration-fast`/`ease-clay` pour les transitions.
- La feuille basse du panier conserve son comportement : badge du total, glissement pour fermer,
  `Échap` (`FCT-306`, `UI-07`).
- **Si** tu dois introduire une réserve de défilement propre à `/pos` (plutôt que de modifier le
  shell, qui est le dépôt de `p1-socle`), fais-le **dans l'écran** : `src/app/(pos)/pos/page.tsx`
  ou un composant de `src/components/pos/**`.

---

## 4. Preuve attendue

Ajoute une preuve dans `src/lib/__tests__/` (dépôt `p1-socle` — **accords requis** : le dossier
`src/lib/__tests__/` est le dépôt de `p1-socle` ; l'accord de l'architecte est **accordé** pour ce
brief, périmètre **strictement borné** aux fichiers de test que tu crées) qui vérifie au minimum :

- la réserve de défilement de l'écran `/pos` **couvre** le chrome fixe mobile (mesure : la
  hauteur réservée ≥ 148 px sur mobile) ;
- la grille, la rangée KPI et la barre de recherche ne portent **aucune** largeur fixe excédant la
  largeur mobile (ou, à défaut, l'invariant structurel correspondant).

> Si un test ne peut pas être monté hors application, teste l'**invariant structurel** (classes
> d'utilité) et **précise la méthode dans le rapport**.

---

## 5. Contrôles (rapporte les sorties réelles)

```
npx tsc --noEmit          # 0 erreur
npm run lint              # 0 avertissement
npm run build             # exit 0
npm run quality:all       # exit 0 — les 8 garde-fous à 0 (dont quality:a11y)
npm test                  # verts / 0 échec (ta preuve s'ajoute)
```

---

## 6. Rapport (les **4** parties, `AGENTS.md` § 4)

1. **Tableau de traçabilité** : `fichier:ligne` → défaut → correctif → exigence concernée
   (`FCT-301`, `FCT-306`, `UI-05`, `UI-07`, `NFR-07`, `I18N-03`).
2. **Commandes exécutées et résultats réels** (les 5 ci-dessus) + preuve du test ajouté.
3. **Écarts et points à valider**.
4. **Non fait et raison**.

**Aucun commit git** — l'architecte engage.
