# Sous-lot `P9.5` — migration React 19 (p1-socle)

# Sous-lot `P9.5` — **migration React 19** (`next@16.4.6` · `react@19.3.1`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 0. Contexte (mesuré)

La pile est montée (`P9.3` ✅) et la couche requête migrée (`P9.4` ✅, **build vert**).
Il reste **`30` erreurs de lint**, toutes liées à React 19 :

| Règle | Nombre | Détail |
| :--- | ---: | :--- |
| `@typescript-eslint/no-deprecated` | **28** | **22** × `FormEvent` (« *FormEvent doesn't actually exist* ») · **6** × `ElementRef` (« *Use `ComponentRef<T>` instead* ») |
| `@typescript-eslint/no-unused-vars` | **2** | import `React` devenu inutile (`jsx: "react-jsx"`) |

**Objectif du lot : `npm run lint` à 0 erreur**, sans changer **aucun** comportement.

## 1. Les corrections à faire

### 1.1 `FormEvent` → le type moderne exact (`22` occurrences)

`@types/react@19.3.4` (`node_modules/@types/react/index.d.ts:2171-2178`) indique le remplacement :

> *« @deprecated FormEvent doesn't actually exist. You probably meant to use
> **ChangeEvent**, **InputEvent**, **SubmitEvent**, or just **SyntheticEvent** instead
> depending on the event type. »*

**Règle** : pour **chaque** site, choisis le type qui correspond **réellement** à l'événement :

| Contexte du handler | Type de remplacement |
| :--- | :--- |
| `onSubmit` d'un `<form>` | `SubmitEvent<HTMLFormElement>` (il porte `submitter` et `target` typé) |
| `onChange` d'un `<input>` / `<select>` / `<textarea>` | `ChangeEvent<HTMLInputElement>` / `ChangeEvent<HTMLSelectElement>` / `ChangeEvent<HTMLTextAreaElement>` |
| `onInput` | `InputEvent<…>` |
| handler d'un type quelconque | `SyntheticEvent<…>` |

⚠️ **Le type est effacé à l'exécution** : la correction est **purement typographique**. Tu ne
dois changer **rien** d'autre dans le handler (ni le corps, ni les lectures de `e.target`,
`e.preventDefault()`, `e.currentTarget`).
⚠️ Vérifie que le type remplacé **expose** les propriétés que le handler utilise (par exemple
`e.target.value`) : si `SubmitEvent` ne porte pas `value`, c'est que le handler est en réalité
un `onChange` → prends `ChangeEvent`.

### 1.2 `ElementRef` → `ComponentRef<T>` (`6` occurrences)

`ElementRef` est déprécié au profit de **`ComponentRef<T>`** — même sémantique, même
utilisation. Remplacement **mécanique**, import mis à jour en conséquence.

### 1.3 Les **2** imports `React` inutilisés

`jsx: "react-jsx"` (runtime automatique) rend l'import `import * as React from "react"`
inutilisé : **supprime** l'import **et** recale le **commentaire** qui affirme encore que le
runner compile le JSX en `React.createElement` (runtime classique) — ce commentaire est
**faux** : `vitest.config.ts` impose `oxc.jsx.runtime: "automatic"`.

### 1.4 Le **protocole multipart** des Server Actions (`13` fichiers de preuve)

React 19 (`react-server-dom-webpack` embarqué par `next@16.4.6`) exige un **tiret bas initial**
sur le nom de champ d'un corps `multipart` de Server Action : `name="1_<champ>"` →
**`name="_1_<champ>"`**.

*Constat mesuré par l'étape 1 de `P9.4`* : avec `1_<champ>`, l'entrée est **jetée** côté
serveur (`resolveField` → `appendBackingEntry`, `react-server-dom-webpack-server.node.development.js:4786-4814` :
seule une clé commençant par `_` est retenue ; `parseModelString` (`:5722-5734`) reconstitue
ensuite le `FormData` en filtrant sur le préfixe `_1_`) → l'action reçoit un `FormData`
**vide** → **erreurs métier** là où la preuve attend un succès
(`debt-not-found`, `invalid-name`, `invalid-shop-name`).

*Correctif **prouvé*** : `p42a-http-proof.test.ts` passe de **1/5** à **5/5** avec **un**
caractère par fichier. Le champ `name="0"` (porteur de `["$K1"]`) **reste inchangé**.

➜ Ta mission, sur **tes** fichiers : passer `name="1_` → `name="_1_` (**1** caractère par
occurrence), **et rien d'autre**. Ces fichiers sont des **preuves** : **n'affaiblis aucune
assertion**.

### 1.5 La re-mesure de `startTransition(async …)`

Sous React 19, le comportement de `startTransition(async …)` **change** : c'est la **seule**
sémantique qui bouge (le CDC `v2.30` § 4.2 **Règle 3** le signale : « en React 19 la
transition **reste en attente** jusqu'à la résolution de la promesse — l'indicateur d'« en
cours » **doit** être re-mesuré »).

**Méthode attendue** (le projet n'a **ni** `jsdom` **ni** `happy-dom` : pas de DOM en test) :
1. **Lecture du code source de React 19** dans `node_modules/react-dom/**` et
   `node_modules/react/**` — cite le **chemin et la ligne** qui déterminent le comportement ;
2. si possible, une **épreuve exécutable** sans DOM (script `node` isolé, ou lecture du
   comportement dans `react-dom/server`) — **sinon dis-le** ;
3. **conclusion** : l'indicateur `isPending` reste-t-il vrai **jusqu'à la résolution de la
   promesse** ? Que faut-il en déduire pour l'**UX** (bouton « export » / « attente ») ?
4. **Effet sur le code** : si le comportement actuel produit un **indicateur faux**
   (`isPending` qui retombe trop tôt → double-clic possible), **corrige-le** de façon
   **minimale** ; sinon **ne touche à rien** et **documente**.

## 2. La **dette** React 19 — tu n'y touches pas

| Dette | Où | Décision |
| :--- | :--- | :--- |
| `forwardRef` | **9** fichiers de `src/components/ui/**` | **supporté** en React 19 · **consigné comme dette** par l'architecte (CDC `v2.30` § 4.2 Règle 3) — **traitement hors fenêtre de migration** |
| `<Context.Provider>` | **7** éléments : **5** dans `src/components/pos/**`, **2** dans `src/components/offline/**` | idem — **aucune** modification |

➜ Ces deux points ne sont **pas** signalés par ESLint (aucune erreur) : **ne modifie rien**
dans ces fichiers au titre de la dette. L'architecte la consigne au journal et en `P9.8`.

## 3. Ce que tu ne fais pas

- Tu ne modifies **que** les fichiers listés dans ton périmètre (§ 4).
- Tu ne touches **ni** aux dépréciations `forwardRef` / `<Context.Provider>` (§ 2).
- Tu ne touches **ni** à `package.json` / `package-lock.json`, ni à `next.config.mjs`, ni à
  `tsconfig.json`, ni aux fichiers contractuels (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`).
- Tu ne committes pas, tu ne pousses pas. Aucun refactor, aucun « nettoyage » opportuniste.
- ⚠️ **Tu ne lances PAS `next build`** : les étapes de ce lot sont **parallèles** et deux builds
  simultanés concorderaient sur `.next` — l'architecte le lance.

## 4. Ton périmètre

**A. Les dépréciations de ton dépôt (13 occurrences / 11 fichiers)**

| Catégorie | Fichiers (lignes current) |
| :--- | :--- |
| `FormEvent` | `src/app/(auth)/login/login-form.tsx:95` · `src/app/(auth)/switch-cashier/switch-cashier-form.tsx:74` · `src/components/admin/users/deactivate-dialog.tsx:75` · `src/components/admin/users/password-reset-dialog.tsx:79` · `src/components/admin/users/pin-reset-dialog.tsx:79` · `src/components/admin/users/user-form-dialog.tsx:140` |
| `ElementRef` → `ComponentRef` | `src/components/ui/dialog.tsx:23`, `:51`, `:102`, `:114` · `src/components/ui/label.tsx:15` · `src/components/ui/select.tsx:18` |

**B. Le protocole multipart (`12` fichiers de preuve de ton dépôt `src/lib/__tests__/**`)**

`src/lib/__tests__/p24-http-proof.test.ts:153` · `p41-http-proof.test.ts:178` ·
`p42a-http-proof.test.ts:184` · `p43-http-proof.test.ts:233` · `p43bis-http-proof.test.ts:239` ·
`p44-http-proof.test.ts:213` · `p71-stock-in-proof.test.ts:193` · `p72-http-proof.test.ts:237` ·
`p84-pack-breakdown-proof.test.ts:281` · `pack-http-proof.test.ts:159` ·
`product-http-proof.test.ts:154` · `batch-http-proof.test.ts:209`

➜ `name="1_` → `name="_1_` (**1** caractère par occurrence). **Rien d'autre** dans ces
fichiers : ce sont des **preuves**, tu n'affaiblis **aucune** assertion.

**C. La re-mesure `startTransition(async …)`** : **aucun** site dans ton dépôt → **sans objet**.

**D. `forwardRef`** : **9** fichiers de `src/components/ui/**` → **dette consignée, tu n'y
touches pas** (§ 2).

## 5. Contrôles à exécuter (rapportés **chiffrés**)

| Commande | Attendu |
| :--- | :--- |
| `npx tsc --noEmit` | **0** erreur |
| `npm run lint` | **0** erreur attributable à ton périmètre (les erreurs restantes sont celles des **autres** agents, traitées en parallèle) |
| `npm test` | **1 423** verts / **0** échec |

Base PostgreSQL locale si nécessaire : `scripts/db.sh start` (`DATABASE_URL` dans `.env`).

## 6. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : exigence → `fichier:ligne` → ce qui est fait (avant/après) ;
2. **Commandes et résultats chiffrés** (§ 5) + les **mesures** demandées (§ 1.4, § 1.5) ;
3. **Écarts et points à valider** ;
4. **Non fait** : ce qui reste et pourquoi.
