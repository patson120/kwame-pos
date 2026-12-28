# Brief — `p2-stock` — import / export **CSV** du catalogue produit

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Livrable hors plan n° 9 : **import/export CSV du catalogue**.

---

## 0. Mandat

Le chef de projet a demandé (27/12/2026) : « *faire en sorte qu'on puisse importer ou exporter les
données des produits au format CSV* ».

État mesuré : l'application possède déjà un **vocabulaire CSV** et des exports de **rapports**
(`FCT-804`) — `src/lib/audit-csv.ts` (`CSV_SEPARATOR = ";"`, `CSV_BOM`, `CSV_LINE_ENDING`,
`escapeCsvValue`, `buildCsvRow`, `buildCsvDocument`, `formatCsvAmount`), le téléchargement côté
client (`src/components/pos/csv-download.ts`) et l'export du tableau de bord
(`src/components/analytics/dashboard-export-button.tsx` → `exportDashboardReportCsvAction`). Mais le
**catalogue produit** n'a **ni** export **ni** import : le gérant saisit son catalogue produit par
produit (`FCT-502`), ce qui est longs dès quelques dizaines de références.

> **Accord de dépôt explicite de l'architecte** : `src/components/inventory/**` et
> `src/server/stock/**` relèvent de `p2-stock`. **Accord complémentaire** pour
> `locales/fr.json` et `locales/en.json` (dépôt `p1-socle`) : **strictement** les libellés des
> nouveaux gestes (parité stricte FR/EN à vérifier). **Aucun autre dépôt n'est touché** : ni
> `src/lib/audit-csv.ts` ni `src/lib/pos-shift.ts` (dépôt `p1-socle` — **lecture seule**), ni
> `src/components/pos/**`, ni `src/components/analytics/**`, ni `src/server/analytics/**`, ni
> `prisma/**`, ni `scripts/**`, ni `package.json`, ni `PLAN.md`, ni `SUIVI.md`, ni les fichiers
> contractuels.

---

## 1. Ce qui est demandé

### 1.1 Export CSV du catalogue — `FCT-509`

Depuis l'écran `/inventory`, un geste **« Exporter le catalogue (CSV) »** produit un fichier
CSV contenant **tout** le catalogue (pas seulement la page affichée).

Contraintes :

- **colonnes stables et documentées** — l'export doit pouvoir être **réimporté** tel quel : les
  en-têtes de colonnes sont donc **fixes** et **dans un ordre fixe** ;
- le contenu reprend **les champs du catalogue** (`FCT-502`) : nom, code-barres, catégorie, unité,
  prix d'achat, prix de vente, prix de gros, seuil de gros, seuil d'alerte, fournisseur, stock,
  parent/détail et `packSize` ;
- le format est celui du projet : **point-virgule**, **BOM UTF-8**, **CRLF** — Excel en français
  (`src/lib/audit-csv.ts`) ; **réutilise** ces helpers, **n'en réécris pas** ;
- les montants sont **formatés** comme le fait `formatCsvAmount` (jamais de `Float` dans le code,
  `RG-014`) ;
- la génération est **côté serveur** (une Server Action, comme l'export du tableau de bord) : le
  catalogue complet ne transite pas par une page ;
- le nom du fichier est **daté** et.slugifié (convention `buildCsvFileName`, `D9`).

### 1.2 Import CSV du catalogue — `FCT-508`

Depuis l'écran `/inventory`, un geste **« Importer un catalogue (CSV) »** permet de choisir un
fichier et de l'appliquer.

**Le parcours est en deux temps — c'est le point non négociable :**

1. **Analyse (dry-run)** : le fichier est analysé **sans rien écrire**. L'écran affiche un
   **rapport ligne par ligne** : pour chaque ligne, son état (**valide**, **créée**, **mise à
   jour**) ou son **motif de refus** (colonne manquante, prix invalide, code-barres déjà utilisé
   par un autre produit, catégorie inconnue, lot parent incohérent…). Un **récapitulatif** (X
   lignes analysées, Y valides, Z refusées) précède le rapport.
2. **Application** : le gérant **confirme** ; les lignes valides sont écrites **en une seule
   transaction** (`RG-001`, `NFR-03`) ; les lignes refusées **ne sont pas écrites** et restent
   listées dans le rapport final.

Contraintes :

- **l'import est un upsert par code-barres** : un code-barres existant → **mise à jour** ; un
  code-barres nouveau → **création** ;
- **la validation est celle du formulaire produit** (`src/server/stock/product-validation.ts`) :
  l'import **ne passe pas** par une validation plus laxiste ;
- **le stock n'est jamais importé** : le stock est un **mouvement** (`FCT-504`, `FCT-505`), jamais
  un champ modifiable par catalogue (`FCT-502`). Si le fichier contient une colonne de stock, elle
  est **ignorée** — et le rapport le dit ;
- **permission `stock`** exigée, revérifiée **côté serveur** (`FCT-105`, `FCT-116`, `SEC-05`) ;
- **traçabilité** : l'import écrit **une** trace `AuditLog` (`SEC-01`) dans **la même transaction**
  que les écritures produit, avec le **détail** en **liste blanche** (nombre de lignes,创建的,
  mis à jour, refusées, nom du fichier, auteur) — sur le modèle de la trace de réception
  (`STOCK_IN`, `SEC-01`, amendement `v2.28`) ;
- **aucun** import ne touche les **ventes**, **mouvements**, **lots** ou **dettes** ;
- **taille bornée** : le fichier est limité (la borne de traitement Next.js fait foi — voir
  `experimental.serverActions.bodySizeLimit`) et l'analyse **refuse** un fichier trop volumineux
  avec un message explicite.

### 1.3 Ce qui ne change pas

- **Aucun** changement de schéma ; **aucun** changement du comportement du CRUD produit
  (`FCT-502`) ni des mouvements de stock.
- Le stock reste un **mouvement** : l'import ne crée **aucun** mouvement de stock.
- Aucune nouvelle dépendance ; TypeScript strict ; zéro TODO/FIXME/placeholder ; zéro `any`.
- Jetons sémantiques du design system ; cibles tactiles ≥ 48 × 48 px ; contrastes AA ; thème OLED.
- Le CSV est **un flux de données**, pas un support d'injection : les valeurs sont **échappées**
  (`escapeCsvValue`) et **jamais** interprétées comme du code.

---

## 2. Preuve attendue

Ajoute une preuve dans `src/lib/__tests__/` (dépôt `p1-socle` — **accord de l'architecte accordé**
pour ce brief, périmètre **strictement borné** aux fichiers de test que tu crées) qui vérifie :

1. l'**export** produit un document CSV **dont l'en-tête est stable** et dont le contenu suit
   l'ordre des colonnes documenté ;
2. l'**analyse** d'un CSV **valide** ne **n'écrit rien** en base (dry-run) et rend un rapport
   ligne par ligne ;
3. l'**analyse** d'un CSV **invalide** refuse **la ligne** et rend **le motif** du refus ;
4. l'**application** écrit les lignes valides **et rien d'autre** (upsert par code-barres : création
   + mise à jour) ;
5. l'import **n'écrit aucun mouvement de stock** et **ignore** la colonne de stock.

> Rappel de méthode : le runner vitest est en environnement **`node`** (ni `jsdom`, ni Testing
> Library) : la preuve procède par **invariant structurel** et par **exécution** des fonctions de
> domaine pures (parseur, analyseur) — **précise la méthode dans le rapport**.

---

## 3. Contrôles (rapporte les sorties réelles)

```
npx tsc --noEmit          # 0 erreur
npm run lint              # 0 avertissement
npm run build             # exit 0
npm run quality:all       # exit 0 — les 8 garde-fous à 0 (dont quality:a11y)
npm test                  # verts / 0 échec (ta preuve s'ajoute)
npm run db:verify         # 86/86 — l'état de production (le catalogue de
                          # démonstration est purgé en fin de suite)
```

> La base est **partagée** : si un test échoue sur l'**état** de la base, **signale-le** — ne
> réinitialise pas la base sans le dire.

---

## 4. Rapport (les **4** parties, `AGENTS.md` § 4)

1. **Tableau de traçabilité** : `fichier:ligne` → ce qui est livré → exigence concernée
   (`FCT-502`, `FCT-508`, `FCT-509`, `RG-014`, `RG-001`, `SEC-01`, `SEC-05`, `UI-07`, `NFR-07`,
   `I18N-03`).
2. **Commandes exécutées et résultats réels** (les 6 ci-dessus) + preuve du test ajouté + le
   **format exact** du CSV (en-têtes, exemple de ligne).
3. **Écarts et points à valider**.
4. **Non fait et raison**.

**Aucun commit git** — l'architecte engage.
