# Brief — `p6-recette` — recalage documentaire de l'amendement CDC `v2.36`

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Livrable hors plan n° 8 : **recalage documentaire** après l'amendement CDC `v2.36`.

---

## 0. Mandat

Le **27/12/2026**, le chef de projet a demandé : « *je veux que tu amorces la base de données en
supprimant tous les produits de la BD car l'admin les ajoutera* ».

L'**architecte** a appliqué le code et l'amendement **CDC `v2.36`** (documentation seule) — **aucun
commit n'a encore été fait** : les fichiers modifiés sont dans l'arbre de travail.

**Ta tâche** : le **recalage documentaire** de `docs/**` (les dossiers de livraison décrivent encore
l'état du seed d'avant et le CDC `v2.35`).

> **Accord de dépôt explicite de l'architecte** : `docs/**` relève de `p6-recette`.
> **Aucun autre dépôt n'est touché** : ni `prisma/**`, ni `scripts/**` (notamment
> `scripts/verify-db.ts`, `scripts/verify-demo-catalogue.ts`, `scripts/replay-proofs.sh` et
> `scripts/vitest-global-setup.ts` — tous dépôt de l'architecte), ni `src/**`, ni `locales/**`, ni
> `package.json`, ni `vitest.config.ts`, ni `PLAN.md`, ni `SUIVI.md`, ni les fichiers contractuels
> (`CAHIER_DES_CHARGES.md` · `CRITERES_ACCEPTATION.md` · `MASTER_PROMPT.md` · `TEMPLATE_RECU.md`).

---

## 1. État de référence (mesuré — ne pas réinventer)

| Élément | Avant | **Après** |
| :--- | :---: | :---: |
| Produits amorcés par le seed | 20 | **0** |
| Lots amorcés par le seed | 7 | **0** |
| Clients / dettes clients amorcés | 0 | 0 |
| Fournisseurs / dettes fournisseurs | 0 | 0 |
| Utilisateurs amorcés | 3 | 3 |
| Catégories / charges / permissions / caisse | 5 / 3 / 21 / 1 | inchangés |
| Contrôles `npm run db:verify` (état de production) | 138 | **86** |
| Contrôles `npm run db:verify:demo` (catalogue de démonstration) | — (n'existait pas) | **20** |
| Contrôles `db:verify` **pendant** la campagne de preuves (catalogue chargé) | 138 | **95** |
| Tests `npm test` | 1 642 | **1 642** (inchangé) |

**Les 20 produits et les 7 lots ne sont pas perdus** : ils sont le **référentiel de la recette**,
isolés dans `prisma/data/demo-catalogue.ts` et chargés à la demande :

```bash
npm run db:seed:demo     # charge le catalogue de démonstration
npm run db:verify:demo   # le vérifie (20 contrôles)
npm run db:purge-demo    # le purge — retour à l'état de production
```

La suite de tests charge et purge le catalogue **elle-même** (`scripts/vitest-global-setup.ts`,
câblé dans les deux configurations Vitest) : après `npm test`, la base est revenue à l'état de
production (`db:verify` 86/86).

---

## 2. Travail demandé (borné à `docs/**`)

### 2.1 Renvois de version « courante » : `v2.35` → `v2.36`

Fichiers concernés : `docs/COUVERTURE.md` · `docs/DURCISSEMENT.md` · `docs/GESTION_CAISSES.md` ·
`docs/MIGRATION_CADRAGE.md` · `docs/MIGRATION_NEXT_16.md` · `docs/PERFORMANCE.md` ·
`docs/QUALITE.md` · `docs/RECETTE.md` · `docs/SIGNOFF.md`.

> ⚠️ **Les mentions HISTORIQUES sont conservées** : l'amendement `v2.35` lui-même (ligne d'historique
> du CDC, `docs/SIGNOFF.md` § 3.18, `docs/RECETTE.md` § 4.24 et § 5.11), l'amendement `v2.34`
> (26/12/2026), `v2.33` (25/12/2026), `v2.32` (20/12/2026), les relevés datés du 12/12/2026. Seules
> les mentions qui désignent le CDC **en vigueur** passent à `v2.36`.

### 2.2 Faits devenus faux

Recalcule **explicitement** toute affirmation documentaire qui porte sur :

- le **contenu du seed** (produits, lots, clients, fournisseurs) ;
- le **nombre de contrôles `db:verify`** (138 → **86** en production, **95** avec le catalogue de
  démonstration chargé, **20** pour `db:verify:demo`) ;
- l'**amorçage** : le seed installe désormais l'**état de production** ; le catalogue de
  démonstration est **chargé à la demande** ;
- la **campagne de preuves** : `scripts/replay-proofs.sh` charge le catalogue de démonstration au
  début, contrôle la base avec `DB_VERIFY_ALLOW_DEMO_CATALOGUE=1` (**95** contrôles attendus) et
  **restaure** la base en fin de campagne **sans** catalogue (état de production) ;
- les **comptes de démonstration** : ils restent **3** (inchangé) ;
- la **base de comparaison** des tests (relever les compteurs réels, ne pas les supposer).

> `README.md`, `docs/DEPLOIEMENT_VERCEL.md`, `AGENTS.md`, `MASTER_PROMPT.md`,
> `CRITERES_ACCEPTATION.md`, `SUIVI.md` et `CAHIER_DES_CHARGES.md` sont **déjà** à jour : **tu n'y
> touches pas**.

### 2.3 Entrées datées à ajouter

- `docs/RECETTE.md` : une nouvelle passe (§ 4.25) et un nouveau relevé (§ 5.12) — en suivant la
  structure des entrées **4.24** et **5.11**.
- `docs/SIGNOFF.md` : une nouvelle entrée § 3.19 — en suivant la structure de la § 3.18.

### 2.4 Interdits (absolus)

- **Aucun** verdict de critère `AC-xx` n'est modifié : **16** `AC` (**14 ✅** · **2 ⚠️** : `AC-01`,
  `AC-13`) restent **inchangés** — les **deux** réserves de terrain restent **entières**.
- Le **bloc de signature § 7** de `docs/SIGNOFF.md` reste **INTACT** (aucune case cochée, aucun nom,
  aucune date, aucune signature).
- **Aucune** exigence (138) n'est créée, supprimée ou modifiée ; **aucun** renvoi de la matrice de
  couverture `docs/COUVERTURE.md` n'est touché.
- **Aucune** modification de `prisma/**`, `scripts/**`, `src/**`, `locales/**`, `package.json`,
  `vitest.config.ts`, `PLAN.md`, `SUIVI.md` ni des fichiers contractuels.
- Zéro TODO/FIXME/placeholder.

---

## 3. Contrôles (rapporte les sorties réelles)

```
npx tsc --noEmit        # 0 erreur
npm run lint            # 0 avertissement
npm run quality:all     # exit 0 — les 8 garde-fous à 0
npm run quality:docs    # 0 anomalie
npm test                # 1642 verts / 0 échec
npm run db:verify       # 86/86 — état de production (le catalogue est purgé en fin de suite)
```

> La suite **charge et purge** le catalogue de démonstration toute seule : après `npm test`, la base
> est revenue à l'état de production. Ne réinitialise pas la base sans le dire.

---

## 4. Rapport (les **4** parties, `AGENTS.md` § 4)

1. **Tableau de traçabilité** : fichier → ligne → fait recalé (avec l'**avant** et l'**après**).
2. **Commandes exécutées et résultats réels** (les 6 ci-dessus).
3. **Écarts et points à valider** (ex. : une mention historique conservée, un compteur mesuré).
4. **Non fait et raison**.

**Aucun commit git** — l'architecte engage.
