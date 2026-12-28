# Brief — `p3-caisse` — **journal des ventes** (`/reports/sales`) + impression de l'historique des shifts

> Livrable hors plan n° 11 — **`FCT-311`** et **`FCT-312`**.
> Dépôt : `src/components/pos/**`, `src/app/(pos)/**`, `src/server/sales/**`, `src/server/cash/**`
> + libellés FR/EN.

LIS D'ABORD : `.opencode/export-matrix.md` (**décisions globales D1→D10** — elles font foi), puis
`AGENTS.md`.

## Mandat

Le chef de projet (27/12/2026) : « *pour toutes les données dont il peut être nécessaire enregistrer
au format PDF, d'importer ou exporter, tu ajoutes ces fonctionnalités* ». Puis : « *où peut-on consulter
les ventes effectuées ?* » — **réponse mesurée** : les ventes n'étaient consultables qu'**agrégées**
(par shift, par jour, par client) ou via leurs **traces d'audit**. Il n'existait **aucun journal des
ventes** : impossible de retrouver « le ticket du 12 à 14h32 », de filtrer par mode de paiement ou
d'exporter la liste des ventes.

### Livrable 1 — `FCT-312` : le **journal des ventes** (nouveau)

1. **Écran `/reports/sales`** : liste des ventes **une par une**, **filtrable** et **paginée** :
   n° de reçu, date/heure, caisse, caissier, client (si.any), montant total, mode de paiement,
   statut (encaissée / remboursée / suspendue). Filtres : **période**, **caisse**, **caissier**,
   **mode de paiement**, **client**, **statut**. L'état des filtres vit dans **l'URL** (comme le
   catalogue et l'historique des shifts : `parsePosQuery`, `parseShiftHistoryFilters`) — la page est
   donc partageable et rechargeable.
2. **Export CSV** du **journal filtré complet** (pas la page affichée) — produit **côté serveur**
   (D6), une Server Action, permission `reports` revérifiée **côté serveur** (`FCT-105`, `FCT-116`,
   `SEC-05`). Lecture seule (D5) → **aucune** trace d'audit.
3. **Vue d'impression** `/reports/sales/print` (D1→D3) : le journal filtré mis en page pour
   l'impression (bouton `print:hidden`, classe `print-sheet`, règle **noir sur blanc**).
4. **Détail d'une vente** `/reports/sales/<id>` : les lignes, les paiements, les remises, le total —
   en **lecture seule**, sans réimpression du reçu ESC/POS (le reçu s'imprime déjà à l'encaissement).

### Livrable 2 — `FCT-311` : impression (PDF) de l'**historique des shifts**

- L'export **CSV** de l'historique des shifts **existe déjà** (`src/components/pos/shift-history-table.tsx`) :
  **ne le refais pas**, ne le modifie pas.
- Le **Rapport Z** est **déjà imprimable** (`src/components/pos/z-report-view.tsx`) : **ne le modifie pas**.
- **À livrer** : une **vue d'impression** de l'**historique des shifts** (D1→D3) — caisse, caissier,
  ouverture, clôture, ventes, CA, écart — avec le bouton `print:hidden`, la classe `print-sheet` et sa
  règle **noir sur blanc**.

## Contraintes

- **Aucun** changement de schéma, **aucune** nouvelle dépendance, TypeScript strict, zéro
  TODO/FIXME/placeholder, zéro `any`.
- **Lecture seule** (D5) : le journal n'écrit rien, ne produit **aucune** trace d'audit, ne modifie
  **aucune** vente ; un remboursement ne se fait que par `/pos/refunds`.
- Les routes `/reports/*` sont **déjà** rattachées à la permission **`reports`** (§16.11) : aucune
  règle de routage n'est à ajouter ; le contrôle **côté serveur** reste une défense en profondeur.
- Réutilise `src/lib/audit-csv.ts` (**lecture seule**) : `escapeCsvValue`, `buildCsvRow`,
  `buildCsvDocument`, `formatCsvAmount`, `buildCsvFileName` — **n'en réécris pas**. Si tu as besoin
  d'un **téléchargement** de CSV côté client, regarde d'abord ce qui existe désormais
  (`src/lib/csv-download.ts`, `src/components/ui/csv-export-button.tsx` — livrés par `p1-socle`,
  **dépôt `p1-socle`** : **réutilise**, ne modifie pas).
- Le **journal des ventes** doit reprendre les **mêmes montants** que le tableau de bord et le
  Rapport Z (une seule source de vérité, `RG-029`) : ne recalcule rien.
- i18n FR/EN (parité stricte), cibles ≥ 48 px, contrastes AA, thème OLED.
- Les **libellés de colonnes** du CSV suivent la langue de l'interface (comme les autres exports en
  lecture seule) — le journal des ventes n'a **pas** d'import en regard.

## Preuve

Dans `src/lib/__tests__/` (accord architecte **accordé**, périmètre borné à tes fichiers) : le journal
**filtre** et **pagine** correctement (la liste rendue correspond au filtre), l'export produit un
en-tête **stable** et **ordonné**, et **aucune** écriture n'est produite (ni vente modifiée, ni trace
d'audit créée).

## Contrôles

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npm run quality:all` (exit 0) ·
`npm test` (0 échec) · `npm run db:verify` (86/86).

## Rapport (4 parties, `AGENTS.md` § 4)

Traçabilité · commandes et résultats réels (+ le format exact du CSV et les filtres du journal) ·
écarts · non fait. **Aucun commit git.**
