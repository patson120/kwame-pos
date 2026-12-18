# Sous-lot `P9.2` — **Passe documentaire bornée** (renvois devenus faux après l'amendement CDC `v2.30`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Passe d'accompagnement** du sous-lot `P9.2` (architecte) : l'amendement CDC `v2.30` est
> **appliqué et ratifié** (18/12/2026) ; ta mission est de **recaler** les renvois de `docs/**`
> que cet amendement a rendus **faux**.

## 1. Le fait

Le CDC est passé en **`v2.30`** (18/12/2026) : la **pile imposée** est désormais
**`next@16.4.6` + React 19** (§ 4, § 4.1 n° 8, § 17, nouvelle sous-section **§ 4.2** —
**4 règles normatives**).

**Conséquence à énoncer partout** : la **pile imposée** est `next@16.4.6` ; la **pile livrée**
reste `next@14.2.35` jusqu'à la montée de dépendance (`P9.3`). Un document qui dit « le CDC
impose `next@14` » est désormais **faux** ; un document qui décrit la pile **livrée** reste
**exact**.

## 2. Ce que tu dois recaler — **liste fermée**

### 2.1 Les renvois **faux** (la mention elle-même est fausse) — **à corriger**

| Fichier:ligne | Ce qui est faux | Cible |
| :--- | :--- | :--- |
| `docs/QUALITE.md:1027`-`:1028` | « le CDC impose la pile « **Next.js 14 App Router** » (§ 2 de la pile imposée) ; le tableau des technologies mentionne « Next.js 14+ » » | pile imposée = **`next@16.4.6` + React 19** ; **§ 4** (le § 2 est le **glossaire**) ; préciser « **pile imposée** (CDC `v2.30`) vs **pile livrée** (`next@14.2.35`, migration en cours — `P9.3`) » |
| `docs/QUALITE.md:794`, `:898` | « la majoration vers `16.4.6` est **hors pile CDC** (Next.js 14 App Router, § 2) » | **dedans** la pile CDC depuis `v2.30` ; § **4** |
| `docs/GUIDE_ADMIN.md:729` | « Migration vers `next@16.4.6` (**hors pile CDC**) **à arbitrer** après le sign-off » | décision **prise** (12/12/2026) : cible gelée `16.4.6`, migration **planifiée** (`P9.3`→`P9.8`) ; plus « à arbitrer » |
| `docs/MIGRATION_NEXT_16.md:670` | « Le CDC est en **v2.29** ; le § 2 impose `next@14` + React 18 » | CDC en **`v2.30`** ; § **4** impose **`next@16.4.6` + React 19** — et signaler que le dossier est un **relevé daté du 12/12/2026** (il décrit l'état **avant** l'amendement) |
| `docs/MIGRATION_NEXT_16.md:40`, `:494`, `:518`, `:541` | « le **§ 2** impose `next@14` » · « la pile imposée du **§ 2** » | renvoi de section : **§ 4** (le § 2 est le glossaire) |
| `docs/RECETTE.md:448`, `docs/DURCISSEMENT.md:112`, `docs/COUVERTURE.md:460`, `docs/SIGNOFF.md:316` | « **Amendement CDC v2.29 en préparation** — ratification en attente » | l'amendement `v2.29` est **appliqué** et ratifié : **retirer** la mention « en préparation » ; l'amendement **courant** est `v2.30` (`P9.2`) |

### 2.2 `docs/MIGRATION_CADRAGE.md` — **2 emplacements**

- **§ 7.1** (tableau « ce que l'amendement change ») : les lignes 2 et 3 décrivent l'amendement
  comme **projet** (« Avant (CDC `v2.29`) » / « Après (projet `v2.30`) ») et la ligne 4 renvoie à
  « l'historique des révisions (après la ligne 54) », la ligne 5 aux « lignes 1 et 13 » →
  **ligne 11**. ➜ passe à « **appliqué et ratifié le 18/12/2026** » ; corriger la ligne de version
  (§ **4** et non « § 2 ») et l'ancre de la ligne « Version » (**11**, pas 13).
- **§ 7.4** (« Point à valider par l'architecte » sur `MASTER_PROMPT.md`) : le point est
  **tranché** — **`O1`**, alignement appliqué (les **6** renvois). ➜ passer de « décision attendue »
  à « décision **prise** et **appliquée** », en citant le précédent interne du CDC (ligne **89** :
  « renvois actualisés dans `MASTER_PROMPT.md`, `CRITERES_ACCEPTATION.md` **et l'annexe** »).

### 2.3 Les compteurs `quality:docs`

Après tes modifications, `npm run quality:docs` **re-mesure** ses compteurs (documents analysés ·
commandes vérifiées · liens vérifiés) : si les valeurs de `docs/QUALITE.md` § 7.1 sont périmées,
**recale-les** sur la valeur **re-mesurée** (c'est le **seul** compteur qui bouge avec la
documentation).

## 3. Ce que tu **ne touches pas** — **strictement**

- **Aucun** fichier **contractuel** : `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`,
  `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`, `TEMPLATE_RECU.md` — **déjà appliqués**
  par l'architecte.
- **Aucun** fichier de `src/**`, `prisma/**`, `locales/**`, `next.config.mjs`, `package.json`,
  `scripts/**`, `tests/**`.
- **Les mentions de la pile LIVRÉE** — elles restent **exactes** : `README.md:16`, `:265`, `:280`
  (« Next.js 14 · React 18 ») · `docs/SIGNOFF.md:35` · `docs/QUALITE.md:818`-`:819`
  (`next 14.2.35`, `react 18.3.1`) · les mentions du **risque résiduel** `next@14.2.35`
  (`README.md:386`, `:389` · `docs/SIGNOFF.md:434`…`:555` · `docs/RECETTE.md:328` ·
  `docs/QUALITE.md:64`…`:1184`) → **à recaler en `P9.8`**, quand la pile **livrée** aura changé.
  ➜ **Ne les modifie pas**, mais **consigne**-les comme « à recaler en `P9.8` » si elles portent
  une mention de la pile **imposée** (et non de la pile livrée).
- **Aucun** verdict des **16 `AC`** ni des **133** exigences ; le **bloc de signature § 7** de
  `docs/SIGNOFF.md` reste **INTACT** (non coché) ; le § 7.3 de `docs/SIGNOFF.md` non plus.
- **Aucun** commit, **aucun** push.

## 4. Périmètre de dépôt — autorisé

| Fichier | Action |
| :--- | :--- |
| `docs/QUALITE.md` | les **3** renvois listés (§ 2.1) + les **compteurs** § 7.1 si périmés |
| `docs/GUIDE_ADMIN.md` | **1** ligne (§ 2.1) |
| `docs/MIGRATION_NEXT_16.md` | les **5** renvois listés (§ 2.1) — **sans** toucher à l'**errata** déjà appliqué (les **12** citations), ni au raisonnement, ni aux **recommandations** du dossier (c'est un document **daté du 12/12/2026**) |
| `docs/RECETTE.md`, `docs/DURCISSEMENT.md`, `docs/COUVERTURE.md`, `docs/SIGNOFF.md` | **1** mention chacun (§ 2.1) — **rien d'autre** (notamment **pas** le bloc de signature § 7) |
| `docs/MIGRATION_CADRAGE.md` | les **2** emplacements du § 2.2 — **rien d'autre** (ni les mesures, ni les arbitrages, ni les invariants) |

## 5. Contrôles à rejouer — **rapportés chiffrés**

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:all` (les **8** garde-fous) · `npm run db:verify` (**137/137**) ·
`npm run quality:docs` (**0** anomalie) · `npm run quality:todos` (**0** occurrence).

## 6. Ce que je veux lire dans ton rapport

1. Chaque renvoi corrigé : **avant** / **après**, avec sa **ligne**.
2. Les **contrôles** rejoués, **chiffrés**.
3. Les **renvois non corrigés** et **pourquoi** (notamment ceux reportés à `P9.8`).
4. Le **non fait** : ce qui reste et pourquoi.
