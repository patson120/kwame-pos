# Sous-lot `P9.2 bis` — **passe documentaire bornée** (renvois rendus faux par l'amendement CDC `v2.31`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Passe d'accompagnement** du sous-lot `P9.2 bis` (architecte) : l'amendement CDC `v2.31`
> (corrections des anomalies préexistantes) est **appliqué** ; ta mission est de **recaler** les
> renvois de `docs/**` que cet amendement a rendus **faux**.

## 1. Le fait

Le CDC est passé en **`v2.31`** (18/12/2026, sous-lot `P9.2 bis`) : corrections **documentation
seule** de **10** anomalies **préexistantes** (compteurs `14`/`120`/`37`, doublon `AC-15`,
versions de schéma `v2.2`/`v2.5`, feuille de route « PHASES 1 → 6 », numérotation des § 14 et
§ 16, version de fichier dans l'annexe, en-tête de l'historique). **La pile imposée n'a pas
bougé** : elle reste `next@16.4.6` + React 19 (amendement `v2.30`, ratifié le même jour).

**Deux énoncés à distinguer partout** :
- la **pile imposée** (ce que le CDC exige) = `next@16.4.6` + React 19, § **4** ;
- la **pile livrée** (ce qui tourne) = `next@14.2.35` + React 18.3.1 — **inchangée** jusqu'à la
  montée de dépendance (`P9.3`). **Ne touche pas** aux mentions de la pile **livrée**.

**Conséquence à énoncer** : le CDC est en **`v2.31`** ; les documents qui le citent en `v2.28` /
`v2.29` / `v2.30` doivent être recalés.

## 2. Ce que tu dois recaler — **liste fermée**

### 2.1 Les renvois **faux** — **à corriger**

| Fichier:ligne | Ce qui est faux | Cible |
| :--- | :--- | :--- |
| `docs/COUVERTURE.md:7` | « `CAHIER_DES_CHARGES.md` v2.28 » | **`v2.31`** |
| `docs/QUALITE.md:1027`-`:1028` | « le CDC impose la pile « **Next.js 14 App Router** » (§ 2 de la pile imposée) ; le tableau des technologies mentionne « Next.js 14+ » » | pile imposée = **`next@16.4.6` + React 19** ; **§ 4** (le § 2 est le **glossaire**) ; distinguer **pile imposée** (CDC `v2.31`) et **pile livrée** (`next@14.2.35`, migration en cours — `P9.3`) |
| `docs/QUALITE.md:794`, `:898` | « la majoration vers `16.4.6` est **hors pile CDC** (Next.js 14 App Router, § 2) » | **dedans** la pile CDC depuis `v2.30` ; § **4** |
| `docs/MIGRATION_NEXT_16.md:670` | « Le CDC est en **v2.29** ; le § 2 impose `next@14` + React 18 » | CDC en **`v2.31`** ; § **4** impose **`next@16.4.6` + React 19** — et **signaler** que le dossier est un **relevé daté du 12/12/2026** (il décrit l'état **avant** l'amendement) |
| `docs/MIGRATION_NEXT_16.md:40`, `:494`, `:518`, `:541` | « le **§ 2** impose `next@14` » · « la pile imposée du **§ 2** » | renvoi de section : **§ 4** |
| `docs/DURCISSEMENT.md:112`, `docs/RECETTE.md:448`, `docs/COUVERTURE.md:460` | « **Amendement CDC `v2.29` en préparation** — ratification en attente » | `v2.29` est **appliqué et ratifié** : **retirer** la mention « en préparation » ; l'amendement **courant** est `v2.31` (`P9.2 bis`, 18/12/2026) |
| `docs/SIGNOFF.md:316` | « Amendement CDC `v2.29` — appliqué et ratifié » | recaler sur **`v2.31`** (amendement courant), en conservant la trace de `v2.29` |

### 2.2 Les **versions du CDC** citées dans `docs/**` — **balayage complet**

Fais un **balayage exhaustif** de `docs/**` + `README.md` sur les chaînes :
`v2.27` · `v2.28` · `v2.29` · `v2.30` · `v2.31` · `VERSION 2.` · `CDC v2.` — et **recalle**
**uniquement** les mentions qui désignent **la version courante du CDC** (pas les citations
**historiques** d'un amendement, pas les mentions de la **pile livrée**).

Règle de discernement, à appliquer **une par occurrence** :
- « amendement `v2.29` (daté, appliqué et ratifié le 12/12/2026) » → **conservé** (trace
  historique) ;
- « le CDC est en `v2.29` » / « CDC `v2.28` consolidée » → **recalé sur `v2.31`** ;
- « l'amendement **courant** est `v2.30` » → **recalé sur `v2.31`** ;
- **ne jamais** toucher une date d'exécution ni un relevé daté.

Rapporte la liste complète des occurrences **trouvées** et **traitées** (fichier:ligne), y compris
celles **laissées intactes** et **pourquoi**.

### 2.3 `docs/MIGRATION_CADRAGE.md` — **§ 7**

Le tableau « Ce que l'amendement change » (§ 7.1) décrit l'amendement `v2.30` : il reste
**exact** (la pile imposée n'a pas bougé depuis). ➜ **ajoute** une **mention courte** indiquant
que le CDC est désormais en **`v2.31`** (corrections documentaires des anomalies préexistantes,
18/12/2026 — **ni exigence nouvelle, ni compteur modifié**) — **sans** réécrire les mesures, les
arbitrages ni les invariants. **Rien d'autre** dans ce fichier.

### 2.4 Les compteurs `quality:docs`

Après tes modifications, `npm run quality:docs` **re-mesure** ses compteurs (documents analysés ·
commandes vérifiées · liens vérifiés) : si les valeurs de `docs/QUALITE.md` § 7.1 sont périmées,
**recale-les** sur la valeur **re-mesurée** (c'est le **seul** compteur qui bouge avec la
documentation).

## 3. Ce que tu **ne touches pas** — **strictement**

- **Aucun** fichier **contractuel** : `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`,
  `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`, `TEMPLATE_RECU.md` — **déjà appliqués**
  par l'architecte (`v2.31`).
- **Aucun** fichier de `src/**`, `prisma/**`, `locales/**`, `next.config.mjs`, `package.json`,
  `scripts/**`, `tests/**`.
- **Les mentions de la pile LIVRÉE** — elles restent **exactes** : `README.md` (« Next.js 14 ·
  React 18 »), `docs/SIGNOFF.md`, `docs/QUALITE.md` (`next 14.2.35`, `react 18.3.1`) · les
  mentions du **risque résiduel** `next@14.2.35` → **à recaler en `P9.8`**, quand la pile
  **livrée** aura changé. ➜ **Ne les modifie pas**.
- **Aucun** verdict des **16 `AC`** ni des **133** exigences ; le **bloc de signature § 7** de
  `docs/SIGNOFF.md` reste **INTACT** (non coché) ; le § 7.3 de `docs/SIGNOFF.md` non plus.
- **Aucun** commit, **aucun** push.

## 4. Périmètre de dépôt — autorisé

| Fichier | Action |
| :--- | :--- |
| `docs/QUALITE.md` | les **3** renvois listés (§ 2.1) + les **compteurs** § 7.1 si périmés |
| `docs/GUIDE_ADMIN.md` | les renvois **faux** trouvés par ton balayage (§ 2.2) |
| `docs/MIGRATION_NEXT_16.md` | les **5** renvois listés (§ 2.1) — **sans** toucher à l'**errata** déjà appliqué (les **12** citations), ni au raisonnement, ni aux **recommandations** du dossier (document **daté du 12/12/2026**) |
| `docs/RECETTE.md`, `docs/DURCISSEMENT.md`, `docs/COUVERTURE.md`, `docs/SIGNOFF.md` | les renvois listés (§ 2.1) et ceux trouvés au balayage — **rien d'autre** (notamment **pas** le bloc de signature § 7) |
| `docs/MIGRATION_CADRAGE.md` | la **mention** du § 7.3 — **rien d'autre** |
| `README.md` | **uniquement** la version du CDC citée (`v2.27` → `v2.31`) si elle y figure — **rien d'autre** (notamment **pas** les mentions de la pile livrée) |

## 5. Contrôles à rejouer — **rapportés chiffrés**

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:all` (les **8** garde-fous) · `npm run db:verify` (**137/137**) ·
`npm run quality:docs` (**0** anomalie) · `npm run quality:todos` (**0** occurrence).
La base PostgreSQL locale : `scripts/db.sh start` si elle est arrêtée.

## 6. Ce que je veux lire dans ton rapport

1. Chaque renvoi corrigé : **avant** / **après**, avec sa **ligne** ; et la liste des occurrences
   **laissées intactes** avec le motif.
2. Les **contrôles** rejoués, **chiffrés**.
3. Les **renvois non corrigés** et **pourquoi** (notamment ceux reportés à `P9.8`).
4. Le **non fait** : ce qui reste et pourquoi.
