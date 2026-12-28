# Brief — `p4-client` — exports / imports des **clients**, des **dépenses** et **PDF du journal d'audit**

> Livrable hors plan n° 13 — **`FCT-707`**, **`FCT-806`**, **`FCT-807`**.
> Dépôt : `src/server/customers/**`, `src/server/expenses/**`, `src/server/analytics/**`,
> `src/server/audit/**`, `src/components/customers/**`, `src/components/expenses/**`,
> `src/components/audit/**`, `src/app/(admin)/**` + libellés FR/EN.

LIS D'ABORD : `.opencode/export-matrix.md` (**décisions globales D1→D10** — elles font foi), puis
`.opencode/csv-catalogue-brief-p2-stock.md` (le précédent le plus proche : l'import/export du
catalogue produit — **reutilise ses règles**) et `AGENTS.md`.

## Mandat

Le chef de projet (27/12/2026) : « *pour toutes les données dont il peut être nécessaire enregistrer
au format PDF, d'importer ou exporter, tu ajoutes ces fonctionnalités* ».

Ton périmètre — **quatre livrables** :

1. **`FCT-707` — carnet clients + dettes clients** : export **CSV** + **vue d'impression** du carnet
   (`FCT-701`, `FCT-703`) et de l'**historique par client** (`FCT-706`) ; **import CSV** des
   **clients** (D7, D8).
2. **`FCT-806` — registre des dépenses** : export **CSV** + **vue d'impression** du registre
   (`FCT-801`) ; **import CSV** des **dépenses** (D7, D8) — une saisie mensuelle récurrente se fait
   ainsi **en une fois**.
3. **`FCT-807` — journal d'audit** : **vue d'impression** (PDF) du journal filtré et du rapport
   d'anomalies (`FCT-805`). Les exports **CSV** **existent déjà**
   (`exportAuditJournalCsvAction`, `exportAnomalyReportCsvAction`) : **ne les refais pas**.

Le tableau de bord (CSV + impression) **existe déjà** : **n'y touche pas**.

## Contraintes

- **Aucun** changement de schéma, **aucune** nouvelle dépendance, TypeScript strict, zéro
  TODO/FIXME/placeholder, zéro `any`.
- Les **exports** sont **en lecture seule** (D5) → **aucune** trace d'audit ; permission du domaine
  (`debts`, `management`, `reports`) revérifiée **côté serveur** (`FCT-116`, `SEC-05`).
- Les **imports** suivent D7 : analyse **sans écriture** → application confirmée → **une** transaction
  → **une** trace `AuditLog` dans **la même transaction**, détail en **liste blanche** ; validation
  **celle des formulaires** existants ; **aucun** chemin plus laxiste.
- Un import de **client** ne crée **aucune** dette et ne modifie **aucun** encours ; un import de
  **dépense** n'écrit **aucun** mouvement de stock et **n'annule jamais** une dépense existante
  (la contre-passation reste le seul chemin de correction, `FCT-801`).
- Les **vues d'impression** : route dédiée, `print-sheet`, noir sur blanc, bouton `print:hidden` (D1→D3).
- Réutilise `src/lib/audit-csv.ts` (**lecture seule**) : `escapeCsvValue`, `buildCsvRow`,
  `buildCsvDocument`, `formatCsvAmount`, `buildCsvFileName` — **n'en réécris pas**.
- i18n FR/EN (parité stricte), cibles ≥ 48 px, contrastes AA, thème OLED.

## Preuve

Dans `src/lib/__tests__/` (accord architecte **accordé**, périmètre borné à tes fichiers) : pour chaque
export, un en-tête **stable** et **ordonné** ; pour chaque import, l'analyse **sans écriture**, le
refus **motivé**, l'upsert, l'absence de **dette** créée par l'import client et l'absence de
**contre-passation** automatique.

## Contrôles

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npm run quality:all` (exit 0) ·
`npm test` (0 échec) · `npm run db:verify` (86/86).

## Rapport (4 parties, `AGENTS.md` § 4)

Traçabilité · commandes et résultats réels (+ le format exact de chaque CSV) · écarts · non fait.
**Aucun commit git.**
