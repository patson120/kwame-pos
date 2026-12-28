# Brief — `p2-stock` — exports / imports du **stock**, des **achats** et du **référentiel**

> Livrable hors plan n° 12 — **`FCT-510`**, **`FCT-511`**, **`FCT-604`**.
> Dépôt : `src/server/stock/**`, `src/server/purchase/**`, `src/components/inventory/**`,
> `src/app/(inventory)/**` + libellés FR/EN.

LIS D'ABORD : `.opencode/export-matrix.md` (**décisions globales D1→D10** — elles font foi), puis
`.opencode/csv-catalogue-brief-p2-stock.md` (le précédent le plus proche : l'import/export du
catalogue produit — **reutilise ses règles et son code**) et `AGENTS.md`.

## Mandat

Le chef de projet (27/12/2026) : « *pour toutes les données dont il peut être nécessaire enregistrer
au format PDF, d'importer ou exporter, tu ajoutes ces fonctionnalités* ».

Ton périmètre — **quatre livrables** :

1. **`FCT-510` — historique de stock** : export **CSV** + **vue d'impression** des **mouvements de
   stock** (avec les filtres de l'écran : produit, type, période), des **lots** et des **alertes de
   péremption** (`RG-005`, `RG-006`, `RG-007`).
2. **`FCT-511` — référentiel** : export **CSV** + **import CSV** des **catégories** et des
   **fournisseurs** (D7, D8 : l'import **ne crée aucun référentiel** — un nom inconnu **refuse** la
   ligne ; upsert par **nom** pour un fournisseur, par **nom de catégorie** pour une catégorie).
3. **`FCT-604` — achats** : export **CSV** + **vue d'impression** des **fournisseurs**, des **bons de
   commande** et des **dettes fournisseurs** (`FCT-601`, `FCT-602`, `FCT-603`, `RG-030`).

Le **catalogue produit** (export CSV + import) **existe déjà** : `FCT-508`/`FCT-509`
(`src/server/stock/product-csv*.ts`) — **ne le refais pas**, mais **réutilise son vocabulaire** et ses
règles (notamment : le **stock n'est jamais importé**).

## Contraintes

- **Aucun** changement de schéma, **aucune** nouvelle dépendance, TypeScript strict, zéro
  TODO/FIXME/placeholder, zéro `any`.
- Les **exports** sont **en lecture seule** (D5) → **aucune** trace d'audit ; ils respectent la
  **permission du domaine** (`stock`, `purchases`) revérifiée **côté serveur** (`FCT-116`, `SEC-05`).
- Les **imports** suivent D7 : analyse **sans écriture** → application confirmée → **une** transaction
  → **une** trace `AuditLog` dans **la même transaction**, détail en **liste blanche** ; validation
  **celle du formulaire** existant (`src/server/stock/product-validation.ts` et l'équivalent
  fournisseurs) ; **aucun** chemin plus laxiste.
- Un import **n'écrit aucun mouvement de stock** et ne modifie **aucune** dette existante.
- Les **vues d'impression** : route dédiée, `print-sheet`, noir sur blanc, bouton `print:hidden` (D1→D3).
- Réutilise `src/lib/audit-csv.ts` (**lecture seule**) : `escapeCsvValue`, `buildCsvRow`,
  `buildCsvDocument`, `formatCsvAmount`, `buildCsvFileName` — **n'en réécris pas**.
- i18n FR/EN (parité stricte), cibles ≥ 48 px, contrastes AA, thème OLED.

## Preuve

Dans `src/lib/__tests__/` (accord architecte **accordé**, périmètre borné à tes fichiers) : pour chaque
export, un en-tête **stable** et **ordonné** ; pour chaque import, l'analyse **sans écriture**, le
refus **motivé**, l'upsert, et l'absence de **mouvement de stock**.

## Contrôles

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npm run quality:all` (exit 0) ·
`npm test` (0 échec) · `npm run db:verify` (86/86).

## Rapport (4 parties, `AGENTS.md` § 4)

Traçabilité · commandes et résultats réels (+ le format exact de chaque CSV) · écarts · non fait.
**Aucun commit git.**
