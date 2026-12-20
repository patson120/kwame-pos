# Sous-lot `P9.8` — **documentation, levée du risque résiduel et re-sign-off**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de `p6-recette`** (dépôt `docs/**` + `README.md`) — l'architecte applique les fichiers
> contractuels (`PLAN.md`, `SUIVI.md`) et **engage** le lot.

## 1. Contexte

La migration est **achevée et revalidée** :

| Fait | Valeur mesurée |
| :--- | :--- |
| Pile **livrée** | **`next@16.4.6`** + **React 19.3.1** (build **webpack explicite** : `npm run build` → `next build --webpack`) |
| CDC | **`v2.31`** (amendements `v2.30` et `v2.31` ratifiés le 18/12/2026) |
| Build | **exit 0** · **25** routes · `public/sw.js` **43 004 o** (pipeline `injectManifest` **au build**, garde-fou § 4.1 n° 8 **explicite**) |
| Type / lint | `tsc` **0** · `lint` **0** (les **28** dépréciations React 19 traitées) |
| Suite | **1 423** verts / **248** ignorés / **1 671** tests / **0** échec |
| Campagne | **46/46** itérations vertes, `db:verify` **137/137** après **chacune** (**11 min 17 s**) |
| Garde-fous | `quality:all` → **exit 0**, **0** anomalie sur les **8** |
| Base | `npm run db:verify` → **137/137** |
| Sécurité | `npm audit` : **6 → 4** vulnérabilités ; les **2** runtime de `next@14.2.35` sont **fermées** ; les **4** restantes sont **hors exposition runtime** (`cross-spawn` dev/Windows · `semver` + `@serwist/next` build · `minimatch` dev) |
| Exigences | **133** (**128 ✅ / 5 ⚠️ / 0 ❌**) · **16** `AC` (**14 ✅ / 2 ⚠️ / 0 ❌**) |

**Ce lot ne crée aucune fonctionnalité** : il **recalle** la documentation sur l'état livré et
**reprend** le dossier de sign-off.

## 2. Ce que tu dois faire

### 2.1 La **pile livrée** — les mentions périmées

Recale **toute** mention de la pile **livrée** (`next@14.2.35` / `Next.js 14` / `React 18` /
`react 18.3.1`) : la pile livrée est **`next@16.4.6` + React 19.3.1**. Emplacements relevés
(à revérifier par `rg`, les numéros de ligne sont **indicatifs**) :

| Fichier | Ce qui est périmé | Cible |
| :--- | :--- | :--- |
| `README.md:16` | « Next.js 14 (App Router) · React 18 » | « **Next.js 16.4.6** (App Router) · **React 19** » |
| `README.md:265` | bandeau « Next.js 14 — App Router » | **16.4.6** |
| `README.md:280` | « Framework : Next.js 14, App Router… » | **Next.js 16.4.6** |
| `README.md:12` | « `CAHIER_DES_CHARGES.md` — **v2.27** consolidée » | **v2.31** |
| `README.md:386`-`:389` (§ 8.3) | « **Le risque résiduel `next@14.2.35`** » — **2** vulnérabilités assumées | **risque LEVÉ** : les **2** vulnérabilités runtime sont **fermées** par la montée ; il ne reste que les **4** hors exposition runtime · **titre** de section recalé |
| `docs/GUIDE_ADMIN.md:729` | ligne « `next@14.2.35` — **2 vulnérabilités** assumées » | **risque levé** + mention du **plan de migration exécuté** (`P9.3`→`P9.8`) |

⚠️ **Distingue** ce qui est **historique** (dossier **daté du 12/12/2026** : `docs/MIGRATION_NEXT_16.md`,
`docs/MIGRATION_CADRAGE.md` — ce sont des **relevés** de l'avant-migration : **conserve** leur
date et leur contenu, **ajoute** seulement la mention que la pile **livrée** est désormais
`16.4.6`) de ce qui décrit **l'état courant** (à recaler).

### 2.2 La **sémantique de la borne de corps** — re-mesurée

Sous `next@16.4.6`, la borne de traitement des Server Actions a changé (mesuré en `P9.4`) :
la comparaison se fait en **`Buffer.byteLength`** (**octets**, plus caractères) · la borne
s'applique au **corps brut total**, **`multipart` compris**, et **pendant** la lecture · les
corps en **transfert par morceaux** (sans `Content-Length`) sont désormais bornés par le
framework · seuil **exact** : **262 144 o** accepté / **262 145 o** refusé · statut d'erreur
toujours **500** · route handlers **toujours** sans borne (nouvelle option
`experimental.proxyClientMaxBodySize`, non renseignée) · les **31/31** assertions de `P7.5`
sont **vertes** et **aucun** verdict de preuve n'a changé.

➜ Recale l'analyse d'exposition : `docs/MIGRATION_CADRAGE.md` § 9 (`R3`) · `docs/QUALITE.md`
§ 6.2 / § 6.2.1 · `docs/DURCISSEMENT.md` (ligne `AN-P6.2` : « *risque résiduel borné, non
supprimé* » — le **risque runtime** `next` est désormais **levé** ; ce qui reste borné est le
framework, pas le paquet) · `docs/SIGNOFF.md` § 6.

### 2.3 Les **compteurs** à recaler

| Compteur | Annoncé | Mesuré | Où |
| :--- | ---: | ---: | :--- |
| exports superflus | **125** | **124** | `docs/QUALITE.md` § 4.3 (écart **antérieur** à la migration — `EXPIRY_DISCOUNT_SCALE` est consommé par une preuve depuis `P8.2`) |
| documents analysés / commandes / liens (`quality:docs`) | 15 / 369 / 101 | **16 / 393 / 109** | `docs/QUALITE.md` § 7.1 |
| vulnérabilités `npm audit` | **4** (au 11/12) / **6** (relevé `P9.3`) | **4** | `docs/QUALITE.md` § 6.2 · `docs/SIGNOFF.md` § 6 |
| fichiers parcourus par `quality:code` | 610 / 576 | **612 / 578** | `docs/QUALITE.md` (les **2** fichiers de la phase 9) |

➜ **Re-mesure** chaque compteur **avant** de l'écrire (le garde-fou `quality:docs` **re-mesure**
ses propres compteurs : `npm run quality:docs`).

### 2.4 La **dette React 19** — à consigner

Supportée en React 19, **traitée hors fenêtre de migration** (CDC `v2.30` § 4.2 Règle 3) :
`forwardRef` — **9** fichiers de `src/components/ui/**` · `<Context.Provider>` — **7** éléments
(**5** `src/components/pos/**`, **2** `src/components/offline/**`).
➜ Consigne-la **explicitement** dans le dossier de livraison (section « limites connues » du
`README.md` et/ou `docs/QUALITE.md`) — **ne modifie aucun** de ces fichiers.

### 2.5 Le **journal de recette** — l'entrée du jour

`docs/RECETTE.md` § 4 : **ajoute** une entrée datée du **20/12/2026** pour le lot `P9.7` :
campagne **46/46** verte · `db:verify` **137/137** après **chacune** · les **3** sondes
périmées alignées (`P51` (c) · `P52` (a) · `P72` (a)) avec leur **cause mesurée** · écarts de
durée (+**6,02 s** sur la suite, +**1 min 28 s** sur la campagne, reconstruction incluse) ·
**aucun** verdict d'AC ni d'exigence modifié.

### 2.6 Le **dossier de sign-off** — repris avec les valeurs du jour

`docs/SIGNOFF.md` : reprends les **valeurs du jour** (§ 3 : pile, audit, campagne, garde-fous,
`db:verify`, build, Service Worker) · **§ 6** : risque `next@14.2.35` **levé** (les **2**
vulnérabilités runtime **fermées** ; les **4** restantes **hors exposition runtime**, avec leur
nature) · **§ 3.2** : les **5** réserves d'exigences et les **2** réserves `AC-01`/`AC-13` — état
inchangé, **rappel** que leur **relevé de terrain** reste à produire **par le receveur**.

⚠️ **Le bloc de signature § 7 reste INTACT** : **aucune** case cochée, **aucun** verdict
d'`AC-xx` coché ou décoché, **aucun** nom, **aucune** date, **aucune** signature. Le récapitulatif
« 14 / 16 critères validés » et les **2** `⚠️` restent **tels quels**. Tu **recopies** l'état
existant, tu ne le valides pas.

### 2.7 Les **2** réserves de terrain — état, pas verdict

La **base de comparaison** « avant » **n'existe pas** pour `AC-01` et `AC-13` : le relevé de
terrain sur la pile `next@14.2.35` **n'a jamais été produit**. La **décision** (A : relevé sur
la pile migrée seule · B : campagne terrain sur l'ancienne pile) **appartient au chef de
projet** et **n'est pas prise**.
➜ **Consigne** ce fait tel quel dans le dossier de sign-off (état, **pas** verdict) et dans
`docs/RECETTE.md` — **ne tranche pas**, **ne simule pas**, **ne prétends pas** que la réserve
est levée.

## 3. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier de `src/**`, `prisma/**`, `locales/**`, `tests/**`,
  `scripts/**`, `next.config.mjs`, `tsconfig.json`, `package.json` — ce lot est **documentaire**.
- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`) — l'architecte les applique.
- Tu ne modifies **aucun** verdict des **16 `AC`** ni des **133** exigences · le **bloc de
  signature § 7** de `docs/SIGNOFF.md` reste **INTACT** · le § 7.3 aussi.
- Tu ne supprimes **aucune** information : un document périmé se **recale**, il ne s'efface pas —
  conserve les **relevés datés** (ils sont la trace).
- Tu ne committes pas, tu ne pousses pas.

## 4. Contrôles à exécuter (rapportés **chiffrés**)

`npm run quality:docs` (**0** anomalie ; **ses compteurs re-mesurés** après tes modifications) ·
`npm run quality:all` (**exit 0**) · `npm test` (**1 423** verts / **0** échec) ·
`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm run db:verify` (**137/137**) ·
`npm run build` (**exit 0**, `public/sw.js` **43 004 o**) · `npx prisma validate` (**valide**) ·
`npm run quality:todos` (**0**) · `rg -n "TODO|FIXME|placeholder" src prisma public` (**0**).

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : exigence / fait → `fichier:ligne` → avant → après ;
2. **Commandes et résultats chiffrés** + les **compteurs re-mesurés** ;
3. **Écarts et points à valider** (notamment : ce qui **n'a pas** pu être recalé et pourquoi) ;
4. **Non fait** : ce qui reste et pourquoi (notamment : les **2** réserves de terrain et la
   **décision** attendue du chef de projet).
