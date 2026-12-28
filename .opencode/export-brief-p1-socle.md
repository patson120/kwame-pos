# Brief — `p1-socle` — export / impression des **comptes** et de la **matrice des permissions**

> Livrable hors plan n° 10 — **`FCT-120`**. Dépôt : `src/server/auth/**`, `src/server/users/**`,
> `src/components/admin/**`, `src/app/admin/**` + libellés FR/EN.

LIS D'ABORD : `.opencode/export-matrix.md` (**décisions globales D1→D10** — elles font foi),
puis `.opencode/csv-catalogue-brief-p2-stock.md` (le précédent le plus proche : l'import/export du
catalogue produit) et `AGENTS.md`.

## Mandat

Le chef de projet (27/12/2026) : « *pour toutes les données dont il peut être nécessaire enregistrer
au format PDF, d'importer ou exporter, tu ajoutes ces fonctionnalités* ».

Ton périmètre : les **comptes** (`/admin/users`) et la **matrice des permissions** (`/admin/roles`).

1. **Export CSV des comptes** — nom, e-mail, téléphone, rôle, langue préférée, actif/désactivé.
   Le jeu de données **dépasse une page** (D6) : production **côté serveur**, une Server Action,
   permission `users` revérifiée côté serveur (`FCT-116`, `SEC-05`). Lecture seule → **aucune** trace.
2. **Vue d'impression des comptes** (D1→D3) : route dédiée sous `/admin/users` (donc la permission
   `users` de `/admin/*` s'applique), classe `print-sheet`, noir sur blanc, bouton `print:hidden`.
3. **Export CSV de la matrice des permissions** — rôle × permission × octroi, avec l'état de chaque
   case. **Lecture seule**.
4. **Vue d'impression de la matrice des permissions** (D1→D3).

## Contraintes

- **Aucun** changement de schéma, **aucune** nouvelle dépendance, TypeScript strict, zéro
  TODO/FIXME/placeholder, zéro `any`.
- **Aucune** écriture : ces quatre livrables sont **en lecture seule** (D5) — ne crée **aucune**
  trace d'audit, ne modifie **aucun** compte, ne touche **pas** à la matrice (elle reste
  configurable par l'ADMIN, `FCT-115`).
- **Ne jamais exposer de secret** : ni PIN, ni hachage de mot de passe, ni `AUTH_SECRET` dans le
  CSV (`NFR-04`).
- i18n FR/EN (parité stricte), cibles ≥ 48 px, contrastes AA, thème OLED.
- Réutilise `src/lib/audit-csv.ts` (**lecture seule**) : `escapeCsvValue`, `buildCsvRow`,
  `buildCsvDocument`, `formatCsvAmount`, `buildCsvFileName`, `CSV_BOM`, `CSV_SEPARATOR`,
  `CSV_LINE_ENDING` — **n'en réécris pas**.

## Preuve

Dans `src/lib/__tests__/` (accord architecte **accordé**, périmètre borné à tes fichiers) : l'export
produit un en-tête **stable** et **ordonné**, les valeurs sont **échappées**, et **aucun secret**
n'apparaît dans le fichier.

## Contrôles

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npm run quality:all` (exit 0) ·
`npm test` (0 échec) · `npm run db:verify` (86/86 — l'état de production).

## Rapport (4 parties, `AGENTS.md` § 4)

Traçabilité · commandes et résultats réels (+ le format exact du CSV) · écarts · non fait.
**Aucun commit git.**
