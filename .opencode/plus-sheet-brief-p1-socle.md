# Brief — `p1-socle` — feuille « Plus » : défilement + fermeture à la sélection

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Livrable hors plan n° 3 : **correction ergonomique** de la feuille de navigation « Plus ».

---

## 0. Mandat

Le chef de projet a demandé (27/12/2026) : « *la modale de menus doit pouvoir scroller si
nécessaire et doit se fermer lorsqu'un menu est sélectionné* ».

La « modale de menus » est la **feuille « Plus »** du shell mobile : la quatrième entrée de la
barre basse (`src/components/shell/bottom-nav.tsx`) ouvre un `Dialog` Radix ancré **en bas** de
l'écran, qui liste les destinations d'administration, le panneau de session et la déconnexion.

> **Accord de dépôt explicite de l'architecte** : `src/components/shell/**` relève de `p1-socle`.
> **Aucun autre dépôt n'est touché** : ni `src/components/pos/**`, ni `src/app/**`, ni `locales/**`,
> ni `prisma/**`, ni `scripts/**`, ni `src/components/ui/**` (sauf **lecture**), ni `PLAN.md`,
> ni `SUIVI.md`, ni les fichiers contractuels.

**Fichier cible** : `src/components/shell/bottom-nav.tsx` (et, si nécessaire, un **nouveau** test
dans `src/lib/__tests__/` — dépôt `p1-socle`).

---

## 1. Les deux défauts (mesurés, reproduisibles)

### 1.1 La feuille **ne défile pas**

`DialogContent` est ancré en bas (`bottom-0 left-0 top-auto w-full max-w-none`) et son corps est
`div.flex.flex-col.gap-3.px-6.pb-8.pt-2` — **sans** `max-height` ni `overflow`.

Conséquence : sur un écran **court** (ou avec beaucoup d'entrées d'administration — jusqu'à 8
entrées selon les permissions, plus le panneau de session et la déconnexion), le contenu **déborde
sous le bord inférieur de l'écran** : la déconnexion devient **inaccessible**, et l'écran ne peut
pas défiler.

### 1.2 La feuille **ne se ferme pas** à la sélection

`SheetLink` est un `Link` (navigation cliente Next.js). La navigation cliente **ne démonte pas** le
shell : la feuille reste donc **ouverte par-dessus la page d'arrivée**, tant que l'utilisateur ne
la ferme pas à la main (clic hors / `Échap`).

---

## 2. Correctif demandé (comportement attendu, pas d'implémentation imposée)

1. **Défilement** : la feuille est **bornée à la hauteur de l'écran** et son **corps défile** quand
   le contenu dépasse. Le titre (« Plus ») reste lisible ; le geste de défilement ne doit pas
   fermer la feuille par accident (le `Dialog` Radix n'a pas de geste de fermeture par
   glissement : ne pas en ajouter un).
   - Respecter les contraintes déjà présentes dans le dépôt : **cibles tactiles ≥ 48 px**
     (`min-h-touch`), **contraste AA**, thème OLED (`UI-01`, `UI-09`, `NFR-07`).
   - Le fond de page ne doit pas défiler tant que la feuille est ouverte (comportement déjà en
     place pour les autres modales — s'y conformer si pertinent).
2. **Fermeture à la sélection** : sélectionner une entrée de la feuille **referme** la feuille
   **avant** (ou pendant) la navigation, pour que l'utilisateur arrive sur la page cible avec un
   écran propre. La même règle s'applique à la **déconnexion** (le `SignOutButton`) : la feuille
   doit se refermer.
   - Le bouton « Plus » conserve `aria-expanded` : il doit refléter l'état réel de la feuille.
3. **Aucune** modification de l'**ordre** des entrées, du **filtrage** par permissions (le
   filtrage reste **serveur**, `FCT-116`), ni du contenu de la feuille.
4. **Aucune** nouvelle dépendance ; TypeScript strict ; zéro TODO/FIXME/placeholder.

---

## 3. Preuve attendue

Ajoute un test dans `src/lib/__tests__/` (dépôt `p1-socle`) qui vérifie **au moins** :

- la feuille **se ferme** quand une entrée est sélectionnée (le rendu de `Dialog` passe à `closed`
  — ou l'état `open` du `Dialog` passe à `false`) ;
- le corps de la feuille porte un **défilement** borné (classe d'utilité ou style inline vérifiable
  : `max-height` + `overflow-y`).

> Si le composant ne peut pas être monté hors application (dépendances de contexte Next.js),
> le test peut vérifier l'**invariant structurel** (classes presence / comportement du handler)
> en isolating le composant — **précise la méthode dans le rapport**.

---

## 4. Contrôles (rapporte les sorties réelles)

```
npx tsc --noEmit          # 0 erreur
npm run lint              # 0 avertissement
npm run build             # exit 0
npm run quality:all       # exit 0 — les 8 garde-fous à 0 (dont quality:a11y)
npm test                  # 1593 verts / 0 échec (ta preuve s'ajoute)
```

---

## 5. Rapport (les **4** parties, `AGENTS.md` § 4)

1. **Tableau de traçabilité** : `fichier:ligne` → défaut → correctif → exigence concernée
   (`UI-07`, `NFR-07`, `FCT-105`, `FCT-116`).
2. **Commandes exécutées et résultats réels** (les 5 ci-dessus) + preuve du test ajouté.
3. **Écarts et points à valider**.
4. **Non fait et raison**.

**Aucun commit git** — l'architecte engage.
