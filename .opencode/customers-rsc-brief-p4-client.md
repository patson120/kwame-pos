# Brief — `p4-client` — `/customers` : les Server Actions ne doivent pas être réinjectées comme des fonctions

> Livrable hors plan n° 15 — **correction bloquante** (l'écran `/customers` affiche une erreur).
> Dépôt : `src/components/customers/**`, `src/app/(admin)/**`.

## Symptôme (mesuré par l'architecte, serveur de développement lancé)

La page `/customers` répond **200** mais affiche une **erreur** côté navigateur. Le journal du serveur
donne, à chaque rendu :

```
⨯ Error: Event handlers cannot be passed to Client Component props.
  <... canImport={true} onExportBook={function onExportBook} onExportDebts=... onAnalyse=... onApply=...>
```

## Cause — exacte

`src/app/(admin)/customers/page.tsx` (composant **serveur**) passe à `CustomerBookActions`
(composant **client**) des **fonctions ordinaires** :

```tsx
onExportBook={() => exportCustomerCsvAction(new FormData())}
onExportDebts={() => exportCustomerDebtsCsvAction(new FormData())}
```

Une fonction ordinaire **ne franchit pas** la frontière serveur → client : React la refuse
(*Event handlers cannot be passed to Client Component props*). Le composant client est donc rendu
**en erreur** — l'écran est cassé.

Ce défaut est **isolé** : l'application entière ne présente que ces **deux** occurrences (mesuré :
`grep -rn "={() =>" src/app` → 2 lignes, toutes deux dans cette page). Les autres écrans passent
des **références d'action serveur** (légal : une Server Action est sérialisable) ou importent
l'action dans le composant client (`ExpenseCsvActions`, `StockHistoryActions`).

## Correctif demandé — **minimal, et la règle `AN-P6.2BIS-1` est préservée**

1. **`src/app/(admin)/customers/page.tsx`** : passer les **références d'action serveur** elles-mêmes,
   sans flèche ni fonction ordinaire :

   ```tsx
   <CustomerBookActions
     canImport={canManage}
     onExportBook={exportCustomerCsvAction}
     onExportDebts={exportCustomerDebtsCsvAction}
     onAnalyse={analyseCustomerCsvAction}
     onApply={applyCustomerCsvAction}
   />
   ```

2. **`src/components/customers/customer-book-actions.tsx`** : aligner les **types** des props sur la
   signature réelle des actions (elles reçoivent un `FormData`) et les **appeler** avec un
   `FormData` construit **dans le composant client** :

   ```tsx
   readonly onExportBook: (formData: FormData) => Promise<CsvExportResult>;
   // …
   onExport={() => onExportBook(new FormData())}
   ```

   `CustomerImportDialog` attend déjà des actions `(formData: FormData) => Promise<…>` : ses props
   `analyse` / `apply` sont transmises **tel quelles** (références d'action).

3. **La règle `AN-P6.2BIS-1` reste respectée** : le composant client **n'importe aucun** module
   `"use server"` — les actions lui sont **injectées** par la page. Ne passe pas à un import
   direct du module `"use server"` : le manifeste d'actions du module clients ne doit pas être
   exposé au navigateur (`D1` de `P4.2`). Corrige le commentaire du composant qui explique
   aujourd'hui l'injection : il doit dire que les actions sont injectées **par référence**.

4. **Aucune** autre modification : ni l'écran, ni les Server Actions, ni les libellés, ni les
   autres pages.

## Preuve

- Le composant client ne doit plus recevoir de **fonction ordinaire** : le test de la preuve
  structurelle (ou une preuve dédiée) doit vérifier que la page `/customers` ne passe que des
  **références d'action serveur** — par exemple en vérifiant qu'aucune prop de
  `CustomerBookActions` n'est construite par une **arrow function** dans la page.
- Un contrôle **d'exécution** : la page `/customers` doit se rendre **sans erreur** (le journal du
  serveur ne doit plus contenir `Event handlers cannot be passed to Client Component props`).

## Contrôles

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npm run quality:all` (exit 0) ·
`npm test` (0 échec) · `npm run db:verify` (86/86).

> Un serveur de développement tourne déjà sur le **port 3000** (PID connu de l'architecte) : ne le
> démarre pas, ne l'arrête pas. Tu peux **vérifier** la page `/customers` après correction (le
> rechargement à chaud du serveur suffit) — mais ne **touche pas** au processus.

## Rapport (4 parties, `AGENTS.md` § 4)

Traçabilité · commandes et résultats · écarts · non fait. **Aucun commit git.**
