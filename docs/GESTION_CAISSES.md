# 🧾 GESTION DES CAISSES — AUDIT & PLAN (phase 13, sous-lot `P13.1`)

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Audit de l'état réel de la gestion des caisses + plan de la fonctionnalité « caisses multiples / postes mobiles » |
| **Sous-lot** | `P13.1` — phase 13 (« Gestion des caisses — postes mobiles ») |
| **Nature** | **Documentaire** — aucun code de production écrit, aucun fichier contractuel modifié |
| **Mandant** | Chef de projet, 23/12/2026 — « *oui il faut ouvrir la gestion de la caisse* » · « *les caisses peuvent être des postes mobiles* » |
| **Date de recette** | 2026-12-23 |
| **Recetteur** | Agent `p6-recette` |
| **Garde-fous rejoués** | `npm run quality:all` (8 garde-fous) · `npm run quality:coverage` · `npm run quality:docs` · `npm run quality:actions` · `npm run db:verify` |
| **Amendement CDC associé** | `.opencode/p131-cdc-v233-draft.md` — projet **`v2.33`**, **non appliqué** (ratification humaine requise) |

> **Ce document ne conclut rien sur un verdict de recette.** Il mesure, propose des
> règles opposables et chiffre un plan. Aucun `AC` n'est coché, aucune exigence
> n'est ajoutée au CDC par ce document.

---

## 0. Synthèse — la réponse en dix lignes

1. Le **modèle** `Register` existe déjà (`prisma/schema.prisma:92`) et il est **déjà
   branché** : lecture (`listRegisters()`), sélection à l'ouverture, affichage dans le
   Rapport Z, filtre de l'historique. **12 exigences** de la matrice de couverture
   en dépendent déjà.
2. Il n'existe **aucun écran d'administration des caisses** : **0** route servie,
   **0** Server Action d'écriture sur `Register`. La seule façon d'obtenir une 2ᵉ
   caisse est aujourd'hui une **insertion directe en base**.
3. Le CDC **n'exige nulle part** qu'un admin gère plusieurs caisses : c'est une
   **fonctionnalité à créer**, pas un défaut de livraison.
4. Les **5 décisions** de l'architecte sont **validées**, à **deux ajustements** —
   la décision 2 (désactivation) et la décision 4 (unicité du nom) **exigent un
   changement de schéma**, mesuré et détaillé au § 5.1.
5. Le coût de l'amendement est **exact** : **5** exigences nouvelles → compteur
   global **133 → 138**, famille `FCT` **68 → 73**, **5** lignes à ajouter à
   `docs/COUVERTURE.md`, **1** ligne à `§14.4`, **1** ligne à `§16.11`, **1** ligne
   de détail à `§16.9`.
6. Le garde-fou `quality:coverage` **échoue** si l'amendement est appliqué **avant**
   le code : l'ordre d'application est une **contrainte bloquante** (§ 3.4).
7. La permission `cashRegisters` a un **coût de propagation** mesuré : elle touche
   **6** fichiers hors du cœur de la fonctionnalité, dont **2** hors de tout dépôt
   d'agent (`prisma/seed.ts`, `scripts/verify-db.ts` — **architecte**).
8. `db:verify` (137/137) porte **2** contrôles sur les caisses (`scripts/verify-db.ts:88`
   et `:94`) qui **deviennent faux** dès qu'une 2ᵉ caisse existe : ils doivent être
   **recalés**, pas contournés.
9. Le seed ne doit **pas** créer de caisse fantôme : il reste à **1** caisse active
   nommée « Caisse 1 » (`prisma/seed.ts:504`, CDC `§14.2` ligne 1412).
10. **Aucune migration n'est nécessaire pour le reste** : ni `AuditLog`, ni `Shift`,
    ni `Sale` ne sont touchés. Le changement de schéma est **limité à `Register`**.

---

## 1. État réel chiffré

### 1.1 Ce qui existe déjà — **à ne pas refaire**

| # | Élément | Emplacement | Mesure / fait mesuré |
| :--- | :--- | :--- | :--- |
| 1 | Modèle `Register` (`name`, `isOpen`, `shifts`, `sales`, `createdAt`) | `prisma/schema.prisma:92-98` | **6** champs, **0** contrainte d'unicité, **0** champ d'activation |
| 2 | Relation `Shift.registerId → Register` | `prisma/schema.prisma:103-106` | `onDelete` par défaut ; **1** shift porte 1 caisse |
| 3 | Lecture des caisses + état « shift ouvert » | `src/server/cash/shifts.ts:66-82` (`listRegisters()`) | **1** fonction, `orderBy name`, `hasOpenShift` calculé en base |
| 4 | Dernier fond de caisse **par caisse** | `src/server/cash/shifts.ts:97-107` (`getLastStartingCash()`) | déjà **par caisse**, pas global |
| 5 | Shift ouvert **d'une caisse** | `src/server/cash/shifts.ts:132-159` (`getOpenShiftForRegister()`) | — |
| 6 | Historique filtrable **par caisse** | `src/server/cash/shifts.ts:241-253` (`where: { registerId }`) | filtre **en base**, pas en mémoire |
| 7 | Invariant « une caisse = un shift ouvert » | `src/server/cash/guards.ts:44-57` (`checkShiftOpening()`) | garde-fou **pur**, testé |
| 8 | Application de l'invariant **en transaction** | `src/server/cash/shift-service.ts:114-135` | relecture base + garde-fou, **avant** création |
| 9 | Mise à jour de `Register.isOpen` | `src/server/cash/shift-service.ts:146` (ouverture), `:420` (clôture) | **seules** écritures prod sur `Register` |
| 10 | **Sélection** de la caisse à l'ouverture | `src/app/(pos)/pos/shift/page.tsx:99-104` | `?register=<id>`, repli sur `registers[0]` |
| 11 | **Sélecteur** de caisse au formulaire d'ouverture | `src/components/pos/shift-opening-form.tsx:120-136` | `<select id="shift-register">`, navigation `?register=` |
| 12 | **Nom** de la caisse dans le Rapport Z | `src/components/pos/z-report-view.tsx:277` (donnée : `src/server/cash/report-z.ts:260`) | le Rapport Z est **déjà** par caisse |
| 13 | **Colonne** « caisse » dans l'historique + filtre | `src/components/pos/shift-history-table.tsx:136,147,204-217,323,383` | filtre **présent** |
| 14 | Type de vue `RegisterView` | `src/lib/pos-shift.ts:376` | `{ id, name, hasOpenShift }` — **pas** d'état actif |
| 15 | Codes d'erreur de caisse | `src/lib/pos-shift.ts:86` (`register-not-found`), `:88` (`shift-already-open`) | **aucun** code « caisse désactivée » |
| 16 | Actions d'audit du module caisse | `src/lib/pos-shift.ts:51-66` (`SHIFT_*`, `CASH_*`) — **5** actions | **aucune** action `REGISTER_*` |
| 17 | Permission `cashClose` (ouverture de caisse) | `src/server/auth/capabilities.ts:36`, `src/server/auth/permissions.ts:101` | portée par `ADMIN` + `MANAGER` (§14.4) |
| 18 | Amorçage : **1** caisse « Caisse 1 » | `prisma/seed.ts:504-507` | idempotent (`findFirst` par nom) |

**Poids du modèle `Register` dans le code livré :** **37** occurrences de `Register`
réparties sur **12** fichiers de `src/**` (2 tests inclus) — la production en compte
**27** sur **9** fichiers. Aucun de ces fichiers n'est en dette : le modèle est
**déjà** le support de la caisse, du shift, du Rapport Z et de l'historique.

**Poids du modèle `Register` dans les preuves :** **12** lignes de
`docs/COUVERTURE.md` en dépendent — `FCT-201`…`FCT-205` (lignes 225-229),
`RG-020`…`RG-025` (lignes 230-235) et `SEC-03` (ligne 263). Le CDC les rattache
à `§16.9` phase `P3`.

### 1.2 Ce qui n'existe pas — **le gap à combler**

| # | Manque | Preuve de l'absence | Conséquence |
| :--- | :--- | :--- | :--- |
| 1 | **Écran** d'administration des caisses | `npm run quality:docs` → **26** routes servies, **aucune** `/admin/registers` | pas de CRUD possible |
| 2 | **Server Actions** sur les caisses | `src/server/cash/actions.ts` n'expose que `openShiftAction` (`:54`), `recordCashMovementAction` (`:75`), `closeShiftBlindAction` (`:102`) | **0** action de création / renommage / désactivation |
| 3 | **Écriture** sur `Register` hors shift | `rg "register\.(create\|update\|delete\|upsert)" src/ prisma/` → `prisma/seed.ts:506` (seed), `shift-service.ts:146,420` (`isOpen` seul) | aucune gestion du référentiel |
| 4 | **Champ d'activation** | `prisma/schema.prisma:92-98` — `name`, `isOpen`, `shifts`, `sales`, `createdAt` | **la « désactivation » n'est pas exprimable en l'état** |
| 5 | **Unicité** du nom de caisse | `prisma/schema.prisma:94` — `name String` **sans** `@unique` | deux caisses peuvent porter le même nom |
| 6 | **Permission** dédiée | `src/server/auth/capabilities.ts:30-41` — **10** permissions, `cashRegisters` **absente** | `cashClose` et `management` ne conviennent pas (voir § 2.5) |
| 7 | **Rattachement** de route | `src/server/auth/permissions.ts:96-120` — **12** règles, aucune `/admin/registers` | la route ne serait pas protégée |
| 8 | **Action d'audit** `REGISTER_*` | `src/lib/pos-shift.ts:51-66` — **5** actions, aucune `REGISTER_*` | création de caisse non tracée |
| 9 | **Libellés i18n** | `locales/fr.json` + `locales/en.json` — namespaces : `admin` existe, pas de namespace `registers` | libellés à créer (parité stricte FR/EN) |
| 10 | **Trace** de la création de caisse | `docs/DURCISSEMENT.md` § 3 — **41** lignes, **46** actions déclarées | aucune ligne « création de caisse » |
| 11 | **Contrôle** `db:verify` sur les caisses | `scripts/verify-db.ts:88` (`1 caisse`), `:94` (`Caisse 1` fermée) | **2** contrôles à recaler |

### 1.3 Mesures brutes du jour

| Mesure | Valeur | Comment elle est obtenue |
| :--- | ---: | :--- |
| Routes servies | **26** | `npm run quality:docs` |
| Routes servies relatives aux caisses | **3** (`/pos/shift`, `/reports/shifts`, `/reports/shifts/[id]`) | idem |
| Server Actions du code livré | **59** (**38** en écriture) | `npm run quality:security` |
| Server Actions portant sur les caisses | **0** | lecture de `src/server/cash/actions.ts` |
| Permissions du catalogue | **10** | `src/server/auth/capabilities.ts:30-41` |
| Règles route → permission | **12** | `src/server/auth/permissions.ts:96-120` |
| Exigences du CDC | **133** | `npm run quality:coverage` |
| Lignes de `docs/COUVERTURE.md` | **133** (✅ **128** · ⚠️ **5** · ❌ **0**) | idem |
| Sites d'écriture d'audit | **51** (**46** actions distinctes) | `npm run quality:security` |
| Lignes de l'inventaire anti-fraude | **41** | idem |
| Surface d'actions exposée au client | **34** composants · **22** modules · **55** actions | `npm run quality:actions` |
| Occurrences `Register` dans `src/**` | **37** sur **12** fichiers | `rg -c "Register" src/` |
| Contrôles `db:verify` | **137 / 137** | `npm run db:verify` |
| Tests | **1 564** passés · **248** ignorés · **0** échec | `npm test` |

### 1.4 Les lignes du CDC concernées

| § | Ligne(s) | Ce qui y est dit | Conséquence pour la phase 13 |
| :--- | :---: | :--- | :--- |
| `§1.2` (glossaire) | 176-183 | `Shift` = « session de caisse d'un caissier, de l'ouverture à la fermeture » | le **shift** est déjà la notion de poste de travail |
| `§3.1` INCLUS | 196-210 | « Gestion des shifts avec fermeture à l'aveugle et rapport Z » | la gestion de caisse est **in**cluse |
| `§3.2` EXCLUS | 211-217 | « Multi-boutiques / réseau de franchises » **exclu** | ⚠️ **à distinguer** : multi-**caisses** ≠ multi-**boutiques**. L'exclusion ne vise pas le multi-postes |
| `§6.4` | 396-402 | `RG-020`…`RG-025` (règles de caisse) | l'ancrage normatif des règles du § 2 |
| `MODULE 2` | 436-441 | `FCT-201`…`FCT-205` | la famille `FCT-2xx` = **MODULE 2 (Shifts & Caisse)** → les nouvelles exigences y sont numérotées |
| `FCT-114`…`FCT-119` | 429-435 | catalogue, matrice, application, auto-protection, traçabilité, interface `/admin/roles` | le **modèle** de la permission dédiée existe |
| `§12` (Prisma) | 648-653 | `model Register` | le modèle existe ; **2 ajouts** sont nécessaires (§ 5.1) |
| `§12.1` | 1008 | correspondance exigence ↔ modèle | `Register` **n'y est pas** rattaché : à refaire en § 12.1 |
| `§13.3` | 1182 | Rapport Z (fin de shift) | le Rapport Z porte déjà le nom de la caisse |
| `§14.2` | 1412 | « `register` : une caisse `Caisse 1` — aucun shift ouvert au démarrage » | le **seed** : 1 caisse, à ne pas multiplier |
| `§14.4` | 1428-1447 | matrice de permissions (10 lignes) | **1 ligne** à ajouter (`cashRegisters`) |
| `§16.5` | 1700-1738 | phase 3 (Modules 2, 3, 4) | les `FCT-2xx` y sont rattachés |
| `§16.9` | 1809-1833 | matrice de couverture des **133** exigences | compteur + 5 lignes de détail |
| `§16.11` | 1863-1881 | rattachement route → permission (**11** lignes de route) | **1 ligne** à ajouter |

> **Fait mesuré — `§3.10` → `§3.14` n'existent pas.** Le § 3 du CDC ne comporte que
> **`§3.1` (INCLUS, ligne 196)** et **`§3.2` (EXCLUS, ligne 211)**. Les sections
> `§3.3` à `§3.14` ne sont **ni présentes ni citées** dans le CDC. Le cadrage
> « périmètre fonctionnel » pertinent est donc **`§3.1` / `§3.2`**, et il est
> **favorable** : la gestion des shifts est **incluse**, et l'exclusion «
> multi-boutiques » ne dit rien des multi-postes. **Point à trancher** : si le
> chef de projet a en tête un § 3.3 → § 3.14 dans une version antérieure du CDC,
> il n'est pas dans le document en vigueur (**v2.33**).

### 1.5 La question « le CDC exige-t-il déjà cela ? » — réponse mesurée

`rg -n "Register" CAHIER_DES_CHARGES.md` → **4** occurrences seulement :
`:648` (bloc Prisma), `:660` (relation `Shift`), `:808` (relation `Sale`),
`:1075` (format du reçu — `{shopName}` / `Register`). **Aucune exigence** ne porte
sur l'**administration** du référentiel des caisses. Conclusion : **fonctionnalité
à créer**, et le CDC doit être **amendé** (projet `v2.33`) avant que le code ne
soit normatif.

---

## 2. Règles retenues — **5 décisions**, converties en règles opposables

Une règle = **une phrase testable**. Chaque règle porte sa justification, tirée du
CDC existant. Les identifiants `R1`…`R12` sont **locaux à ce document** (le CDC
proposé porte les exigences `FCT-206`…`FCT-210`).

### 2.1 Décision 1 — « Caisse = poste de travail, pas terminal »

| Règle | Énoncé testable |
| :--- | :--- |
| **R1** | Une caisse **n'est pas** liée à un appareil, à une session ou à un terminal : la liaison entre une caisse et un poste est **portée par le shift** (caisse × caissier × période). |
| **R2** | L'ouverture d'un shift exige un **choix explicite** de la caisse, opéré par l'utilisateur ; le système **ne choisit jamais** à sa place une caisse « par défaut » quand plusieurs caisses sont actives. |
| **R3** | Le dernier choix de caisse est **mémorisé comme commodité** (pré-remplissage du sélecteur) ; il **ne contraint jamais** l'ouverture, et un caissier qui n'a jamais choisi peut ouvrir un shift sur la caisse proposée. |

**Justification CDC.** `RG-020` (« aucune vente possible sans shift ouvert ») et
`FCT-201` (écran d'ouverture : fond de caisse obligatoire) portent déjà la
**liaison par le shift** ; `Shift.registerId` (`prisma/schema.prisma:104`) est
**figé** à l'ouverture et **relu** dans le Rapport Z (`src/server/cash/report-z.ts:260`)
et l'historique. Le CDC ne connaît **aucun** terminal, **aucune** `deviceId`,
**aucun** `posId` : le modèle `Register` n'en porte pas (`prisma/schema.prisma:92-98`).
Le mot « mobile », dans la demande du chef de projet, signifie donc « **poste de
travail transportable** », pas « caisse logicielle attachée à un appareil ».

### 2.2 Décision 2 — « Désactivation, jamais suppression »

| Règle | Énoncé testable |
| :--- | :--- |
| **R4** | Une caisse qui porte **au moins un shift** (ouvert ou clos) **ou au moins une vente** ne peut **jamais** être supprimée : elle est **désactivée**. |
| **R5** | Une caisse désactivée **reste visible** dans l'historique des shifts et dans le Rapport Z ; elle **disparaît** du sélecteur de caisse de l'écran d'ouverture. |
| **R6** | Une caisse désactivée peut être **réactivée** ; la réactivation est **tracée** comme la désactivation. |
| **R7** | Le **supprimé** d'une caisse n'existe pas dans le CDC proposé : aucune route, aucune Server Action et aucun code livré ne supprime une caisse. |

**Justification CDC.** `SEC-01` impose un journal **append-only** et la
**traçabilité** ; `FCT-805` (journal d'audit consultable par l'`Admin`) et le
précédent `v2.25` (dépense : « une pièce comptable se corrige par une écriture
d'annulation, jamais par une réécriture ») établissent la **doctrine de
non-réécriture** de l'historique comptable. Supprimer une caisse qui a servi
effacerait le lien `Shift → Register` de l'historique des shifts (`FCT-205`) et
rendrait le Rapport Z (`FCT-204`) illisible. Le CDC propose donc une **désactivation**,
qui laisse la trace intacte.

### 2.3 Décision 3 — « Caisse désactivée = shift impossible »

| Règle | Énoncé testable |
| :--- | :--- |
| **R8** | L'ouverture d'un shift sur une caisse désactivée est **refusée côté serveur**, avec un **code d'erreur explicite** ; le refus ne dépend **d'aucun** état d'interface. |
| **R9** | Le garde-fou est appliqué **dans la transaction d'ouverture**, après relecture de l'état de la caisse en base — comme l'invariant « une caisse = un shift ouvert » (`src/server/cash/guards.ts:44`). |

**Justification CDC.** `NFR-03` impose que les écritures passent par des Server
Actions / API routes ; `SEC-05` impose une **vérification serveur** des droits ;
le précédent livré (`src/server/cash/shift-service.ts:114-135`) montre que le
garde-fou est un **module pur** (`src/server/cash/guards.ts`) appliqué **avant**
la création, puis revérifié en base. Une désactivation qui ne serait refusée que
dans l'interface laisserait un **trou** : c'est le motif exact de l'écart
`AN-P6.2-2` levé en `P7.4`.

### 2.4 Décision 4 — « Invariant existant conservé, nom libre et unique »

| Règle | Énoncé testable |
| :--- | :--- |
| **R10** | Une caisse porte **au plus un** shift ouvert (`Register.isOpen` conservé tel quel) ; cet invariant **n'est pas modifié**. |
| **R11** | Le nom d'une caisse est **libre** (texte saisi : « Comptoir A », « Comptoir fruits »), **non vide**, et **unique** dans la boutique ; un nom déjà pris est **refusé** avec un message explicite. |

**Justification CDC.** `FCT-201` impose déjà l'ouverture d'un shift sur **une**
caisse identifiée ; le CDC § 13.3 (`Rapport Z`) et `FCT-205` (historique)
identifient le poste par son **nom** — le nom est donc une **donnée affichée**,
pas un identifiant technique : le **libre** est justifié. L'**unicité**, en
revanche, est nécessaire : deux caisses homonymes rendraient l'historique et le
Rapport Z **ambigus** et l'audit `SHIFT_OPEN` (`src/lib/pos-shift.ts:52`)
**indéchiffrable**.

### 2.5 Décision 5 — « Permission dédiée `cashRegisters` »

| Règle | Énoncé testable |
| :--- | :--- |
| **R12** | Gérer les caisses exige la permission **`cashRegisters`**, distincte de `cashClose` (ouvrir **sa** caisse) et de `management` (administrer la boutique) ; la matrice de référence `§14.4` l'accorde à **`ADMIN`** seul par défaut, et l'`ADMIN` peut la **retirer** à tout rôle sans redéploiement (`FCT-115`). |

**Justification CDC.** `FCT-114` (catalogue de permissions nommées) impose des
droits **métier**, jamais des routes ; `FCT-115` (matrice rôle → permission
configurable) et `FCT-119` (écran `/admin/roles`) donnent le **mécanisme** ;
`FCT-117` (garde-fou d'auto-protection) impose qu'aucune matrice ne rende
l'application ingérable — d'où `ADMIN` seul par défaut. `cashClose` ne convient
pas : son droit métier est « Ouverture / fermeture de caisse, Pay-In/Out »
(`§14.4` ligne 1441) — c'est le **tiroir**, pas le **référentiel**. `management`
ne convient pas non plus : son droit métier est « Accès à l'administration
(`/admin/*`), validations » (ligne 1443) — trop large, et il est porté par le
`MANAGER` (ligne 1443), qui ne doit pas pouvoir **recréer** le plan de caisse du
magasin.

---

## 3. Impact

### 3.1 La permission `cashRegisters` — où elle vit, et ce qu'elle entraîne

**Catalogue** — `src/server/auth/capabilities.ts:30-41` (`CAPABILITIES`,
constante typée) et `:87-113` (`DEFAULT_ROLE_CAPABILITIES`, matrice de référence
`§14.4`). Le catalogue **fait autorité** : toute valeur lue en base ou dans un
jeton de session passe par `isCapability()` (`:56-61`).

**Coût de propagation mesuré — l'ajout d'une permission n'est pas local** :

| # | Fichier | Ligne | Nature de l'impact | Dépôt |
| :--- | :--- | ---: | :--- | :--- |
| 1 | `src/server/auth/capabilities.ts` | 30-41, 87-113 | ajout de `"cashRegisters"` au catalogue + `ADMIN` dans la matrice par défaut | `p1-socle` |
| 2 | `src/lib/role-messages.ts` | 105-116, 122-133 | **2** tables `Record<Capability, …>` **exhaustives** → **erreur TypeScript** tant qu'elles ne sont pas complétées | `p1-socle` |
| 3 | `locales/fr.json` · `locales/en.json` | `roles.capabilities` · `roles.capabilityDescriptions` | **2** clés **par locale** (4 au total) — parité stricte FR/EN | `p1-socle` |
| 4 | `prisma/seed.ts` | 137-162 | liste **explicite** `defaultRolePermissions` (≠ `DEFAULT_ROLE_CAPABILITIES`) → **1** ligne à ajouter | **architecte** (fichier partagé) |
| 5 | `scripts/verify-db.ts` | 292-311 | liste **explicite** `expectedPermissions` + contrôle de **longueur** (20 → **21**) | **architecte** (hors dépôt `p6-recette`) |
| 6 | `src/lib/shell/navigation.ts` | 26-33, 233-310 | entrée de navigation `/admin/registers` → `cashRegisters` | `p1-socle` |

> **Point dur.** `prisma/seed.ts` et `scripts/verify-db.ts` **portent la matrice
> en double**, hors de tout dépôt d'agent. Sans mise à jour **simultanée** des
> deux, `npm run db:verify` échoue sur le contrôle « §14.4 · matrice des
> permissions amorcée » (`scripts/verify-db.ts:316-322`).

### 3.2 Table route → permission (`§16.11`)

**Ligne à ajouter au CDC** (proposition, § 16.11, après la ligne `/admin/settings`) :

```
| `/admin/registers` | `cashRegisters` | `FCT-206`, `FCT-210` (CDC v2.33) |
```

**Application dans le code** — `src/server/auth/permissions.ts:96-120`
(`ROUTE_PERMISSIONS`, ordre significatif : la **première** règle satisfaite
l'emporte). La règle `/admin/registers` doit être insérée **avant** la règle
`/admin` (ligne 115) — exactement comme `/admin/roles` (ligne 108) et
`/admin/settings` (ligne 114) le sont. Sans cela, la route exigerait
`management` et la permission dédiée serait **inopérante**.

**Effet de bord attendu** : `/admin/registers` devient une route **`/admin/*`**
qui n'exige pas `management` → le `MANAGER` qui la visite reçoit un **403** s'il
n'a pas `cashRegisters`, et non un accès élargi.

### 3.3 Locales — **parité stricte FR/EN**

| Point | Mesure | Décision proposée |
| :--- | :--- | :--- |
| Namespace | `locales/fr.json` porte **26** namespaces (`admin`, `audit`, `roles`, `pos`, …) ; **aucun** namespace `registers` | **créer** un namespace de premier niveau `registers` (symétrique FR/EN), plutôt que d'étendre `pos` (écran d'ouverture) ou `admin` (écrans de boutique) |
| Clés à créer | `registers.*` | **parité stricte** : le **même** jeu de clés dans `fr.json` et `en.json`, sans clé orpheline d'un côté |
| Clés **réutilisables** | `pos.shift.opening.register` (existe dans les deux locales) | réutilisée pour l'intitulé du sélecteur de caisse de l'écran d'ouverture ; **pas** de doublon |
| Libellé de la permission | `roles.capabilities.cashRegisters` + `roles.capabilityDescriptions.cashRegisters` | **2** clés **par locale** (`src/lib/role-messages.ts` les exige, cf. § 3.1) |
| Garde-fou | `npm run quality:docs` contrôle `D3` (clé citée présente **FR et EN**) mais **uniquement sur les 5 documents de livraison** | la parité stricte **hors** de ces documents n'est **pas** contrôlée par le garde-fou : elle doit être **vérifiée à la main** dans `P13.2` (comparaison des **2** arbres de clés) |
| `I18N-01`/`I18N-03` | tout texte utilisateur passe par `useTranslations` / `getTranslations` | aucun libellé en dur dans l'écran `/admin/registers` |

### 3.4 Le garde-fou `quality:coverage` — **comment il dérive le compteur** (point critique)

`scripts/check-coverage.ts` (400 lignes). Le compteur affiché **n'est pas lu dans
le CDC** : il est **dérivé**. Voici la chaîne exacte.

| Étape | Code | Ce qui se passe |
| :---: | :--- | :--- |
| 1 | `collectIds(cdc)` — `scripts/check-coverage.ts:128-145` | le **CDC entier** est lu ; les plages `FCT-101`…`FCT-106` (poubelle `…`) et `FCT-107`→`FCT-119` (flèche `→`) sont **dépliées** (`RANGE_PATTERN`, `:82-85`) ; le reste est capturé par `ID_PATTERN` (`:76`) |
| 2 | `collectIds` | **tout identifiant** `RG-`/`FCT-`/`NFR-`/`UI-`/`I18N-`/`SEC-`/`CTX-` rencontré **n'importe où** dans le CDC — y compris dans l'**historique des révisions** — entre dans l'univers |
| 3 | `extractPhaseMap(cdc)` — `:153-186` | le tableau « Détail des exigences livrées par phase » du `§16.9` est parsé (regex `^\|\s*\*\*(P\d{1,2})\*\*\s*\|` — **une phase peut porter deux chiffres** : `P13`) pour associer chaque exigence à une phase |
| 4 | `parseMatrix(matrix)` — `:185-238` | les lignes `| \`ID\` | …` de `docs/COUVERTURE.md` sont lues (colonnes : ID, Phase, Preuve, Écran, Statut, Réserve) |
| 5 | contrôle de couverture — `:327-334` | **toute** exigence de l'univers CDC doit avoir **une** ligne dans `docs/COUVERTURE.md` → sinon **échec** (`exit 1`) |
| 6 | contrôle de doublon — `:316-322` | deux lignes pour la même ID → **échec** |
| 7 | contrôle de preuve — `:299-306` | **tout** chemin cité entre accents graves dans « Preuve » ou « Écran » doit **exister** → sinon **échec** (`preuve absente`) |
| 8 | identifiant inconnu — `:308-314` | une ligne de matrice citant un ID **absent du CDC** → **échec** |
| 9 | `notEnumerated` — `:359-361` | une exigence du CDC **non énumérée** dans le détail du `§16.9` → **simple ligne de log**, **pas** un échec |

**Les trois conséquences opérationnelles** :

1. **Le compteur du garde-fou est le nombre d'identifiants présents dans le
   texte du CDC** — pas le nombre annoncé dans le titre du `§16.9`. Passer le CDC
   en `v2.33` avec **5** identifiants nouveaux fait passer la ligne
   « CDC (§16.9) : 133 exigences » à « **138** ».
2. **Le garde-fou échoue si le CDC est amendé avant le code.** L'univers passe à
   **138** alors que `docs/COUVERTURE.md` n'a que **133** lignes → **5**
   « exigences non couvertes » → `exit 1`. **La contrainte est bloquante** :
   l'amendement CDC et les **5** lignes de `docs/COUVERTURE.md` doivent **descendre
   ensemble**, après (ou avec) le code de `P13.2`.
3. **Le contrôle de preuve (étape 7) est indépendant du statut.** Une ligne `⚠️`
   qui cite un fichier **inexistant** échoue **quand même**. On ne peut donc pas
   « amnesty » l'amendement en marquant les lignes `⚠️` : il faut que les
   **fichiers de preuve existent**.

**Le delta exact, une fois l'amendement appliqué** :

| Compteur | Avant (mesuré, 23/12/2026) | Après (v2.33, 5 exigences) | Delta |
| :--- | ---: | ---: | ---: |
| `quality:coverage` — « CDC (§16.9) » | **133** | **138** | +5 |
| `quality:coverage` — « §16.9 détail » | **133** | **138** (si la ligne `P13` est ajoutée) | +5 |
| `quality:coverage` — lignes de `docs/COUVERTURE.md` | **133** | **138** | +5 |
| `quality:coverage` — ✅ / ⚠️ / ❌ | **128 / 5 / 0** | **133 / 5 / 0** | +5 ✅ |
| `quality:coverage` — fichiers de preuve cités | **198** | **198 + N** | +N |
| Titre du `§16.9` | « des **133** exigences » | « des **138** exigences » | — |
| Famille `FCT` du `§16.9` | **68** | **73** | +5 |
| Total par phase (`32+19+50+22+10`) | **133** | **133 + 5 (P13) = 138** | +5 |
| `README.md`, `docs/RECETTE.md`, `docs/COUVERTURE.md` | « **133** exigences » | « **138** exigences » | — |
| `db:verify` — « Contrôles réussis » | **137** | **137** (ou **138+** si un contrôle est ajouté) | 0 ou +N |
| `quality:security` — actions d'audit distinctes | **46** | **46 + 4** (`REGISTER_*`) | +4 |
| `quality:security` — lignes d'inventaire | **41** | **41 + 4** | +4 |
| `quality:actions` — actions exposées | **55** | **55 + N** (actions de caisse) | +N |

> **Note de réalisation — 24/12/2026 (sous-lot `P13.2`).** Le compteur
> `npm run db:verify` est désormais **138 / 138** (et non **137**) : l'octroi de la
> permission `cashRegisters` à l'`ADMIN` ajoute **un** contrôle à la matrice des
> permissions (`§14.4`), vérifiée permission par permission
> (`scripts/verify-db.ts:313`). La prévision de la ligne « `db:verify` » du tableau
> ci-dessus (« **137** (ou **138+** si un contrôle est ajouté) ») est donc
> **confirmée** : c'est bien le cas « **138+** », à **138**. Le runner de campagne
> `scripts/replay-proofs.sh` a été recalé en conséquence (`EXPECTED_DB_CHECKS=138`).

> **Note de réalisation — 25/12/2026 (sous-lot `P13.6`, agent `p6-recette`).**
> L'amendement **`v2.33`** est **appliqué et ratifié** (25/12/2026) : le
> tableau « Le delta exact » ci-dessus est **vérifié par la mesure**. Le
> garde-fou `npm run quality:coverage` est **durci** au passage — la
> reconnaissance de la phase dans le détail du § 16.9 passe de `P\d` à
> **`P\d{1,2}`** (`scripts/check-coverage.ts`, fonction `extractPhaseMap`) :
> **une phase peut porter deux chiffres**, et `P13` était **invisible** pour
> le garde-fou. **Preuve de discrimination (avant → après)** :
> « §16.9 détail : **133** » + anomalie « *5 exigences du CDC ne sont pas
> énumérées dans le détail du §16.9 : `FCT-206` `FCT-207` `FCT-208`
> `FCT-209` `FCT-210`* » → « §16.9 détail : **138** », anomalie **disparue**.
> Mesures du jour : « CDC (§16.9) : **138** », « §16.9 détail : **138** »,
> « docs/COUVERTURE.md : **138** lignes, **138** exigences distinctes »,
> « Statuts : ✅ **133** · ⚠️ **5** · ❌ **0** », « Fichiers de preuve : **204**
> cités, **204** présents, **0** introuvables », **0 anomalie**. Les **5**
> lignes sont dans `docs/COUVERTURE.md` § 18 (phase `P13`, `✅`, réserve `—`).
> `db:verify` : **138/138**. `npm run quality:all` : **exit 0** sur les
> **huit** garde-fous.

> **Piège à éviter (mesuré).** `RANGE_PATTERN` (`scripts/check-coverage.ts:82-85`)
> déplie **toute** plage `X-111`…`X-999` écrite dans le CDC. Il est donc
> **interdit** d'écrire dans le CDC un identifiant **fictif** (par exemple
> `FCT-211` dans un exemple ou une note de bas de page) : il entrerait dans
> l'univers et **ferait échouer** `quality:coverage` sans qu'aucune exigence
> correspondante n'existe. Les **5** identifiants `FCT-206`…`FCT-210` sont les
> **seuls** à mentionner.

### 3.5 Inventaire d'actions d'audit

**Convention** — le vocabulaire est **ouvert**, format `<DOMAINE>_<ACTION>`
(`CDC v2.12`) ; les familles déclarées dans le commentaire du modèle `AuditLog`
(`§12`) doivent être **complétées** : `REGISTER_*` est une **famille nouvelle**.

**Actions à créer — 4** (création, renommage, désactivation, réactivation) :

| Action | Opération | Détail en **liste blanche** (proposition) |
| :--- | :--- | :--- |
| `REGISTER_CREATED` | création d'une caisse | `registerId`, `registerName`, `actorId` |
| `REGISTER_RENAMED` | renommage d'une caisse | `registerId`, `previousName`, `registerName`, `actorId` |
| `REGISTER_DEACTIVATED` | désactivation d'une caisse | `registerId`, `registerName`, `actorId`, `reason` |
| `REGISTER_REACTIVATED` | réactivation d'une caisse | `registerId`, `registerName`, `actorId` |

**Où** :
- constante d'actions : `src/lib/pos-shift.ts:51-66` (`SHIFT_AUDIT_ACTIONS`) —
  **p3-caisse** ;
- écriture : `src/server/cash/audit.ts` (`appendShiftAuditEntry`, liste blanche
  `ShiftAuditDetails` `:43-72`) — **p3-caisse** ; **la liste blanche doit être
  étendue** (`registerId` existe déjà `:45`, `registerName` `:47` ; il faut
  `previousName`, `reason`).

**Ce que le garde-fou exige** — `npm run quality:security`
(`scripts/check-security.ts`) :
- **contrôle 1** (`:1439`) : toute action déclarée à l'inventaire doit être
  **écrite** dans le code → une action déclarée mais non écrite = échec ;
- **contrôle 4** (`:1542-1553`) : toute Server Action **en écriture** doit être
  **inventoriée** dans `docs/DURCISSEMENT.md` → les **4** Server Actions de
  caisse (créer / renommer / désactiver / réactiver) doivent avoir **une ligne
  d'inventaire** chacune ;
- **contrôle 5** (`:1556-1563`) : toute action d'audit écrite doit être
  **déclarée** dans l'inventaire ;
- **contrôle 6** (`:1566`) : les actions « PIN Manager : oui » passent par le PIN
  Manager — **hors sujet** ici (la gestion des caisses n'est pas une action
  d'encaissement), à confirmer dans la colonne correspondante.

**Documents à mettre à jour** :
- `docs/DURCISSEMENT.md` § 3 (inventaire) — **+4 lignes** ;
- `docs/DURCISSEMENT.md` § 2 (résumé chiffré) — **41 → 45 lignes**, **46 → 50
  actions déclarées** ;
- `docs/MANIFESTE_ACTIONS.md` § 7 (tableau « avant / après ») — recalé sur la
  répartition du jour.

### 3.6 `quality:actions` — les actions exposées doivent re-vérifier session **et** permission

`scripts/audit-action-manifest.ts` mesure la **surface d'actions exposée au
navigateur** et exige, pour chaque action atteignable depuis un composant client,
que la **session** (`auth` / `readSessionClaims`) **et** la **permission** soient
relues **côté serveur**, avec un **garde-fou cité en `fichier:ligne`**.

**Contraintes concrètes pour les 4 Server Actions de caisse** :

| Contrainte | Origine | Conséquence |
| :--- | :--- | :--- |
| La permission doit être **contrôlée par un `includes("…")`** | `PERMISSION_PRIMITIVES` (`scripts/audit-action-manifest.ts:~140`) | un garde-fou nommé (`resolveRegisterActor()`) **ne suffit pas** : il doit contenir `capabilities.includes("cashRegisters")` |
| La session doit être relue | `SESSION_PRIMITIVES` = `auth`, `readSessionClaims` | l'action appelle `auth()` (ou passe par un acteur qui l'appelle) |
| Le refus doit être **explicite** | verdict `sûr` | l'action renvoie un refus, elle ne lève pas une exception non typée |
| Liste `OUT_OF_MODEL_ACTIONS` | `scripts/audit-action-manifest.ts:~155` | les 4 actions **ne doivent pas** y être inscrites : ce sont des actions métier |
| Route rendue | `M3` | la route `/admin/registers` doit exister et porter `cashRegisters` dans `ROUTE_PERMISSIONS` — le script lit la carte **dans** `src/server/auth/permissions.ts`, il ne la recopie pas |

**Modèle à copier** — `src/server/users/guards.ts:63-91`
(`canManageUsers` / `checkCanManageUsers` : `capabilities.includes("users")` dans
un module **pur**) et `src/server/users/actions.ts:41` (`resolveActor()`).

### 3.7 Le seed et `db:verify` — **2 contrôles à recaler**

| Contrôle | Emplacement | État | Problème | Recalage proposé |
| :--- | :--- | :--- | :--- | :--- |
| « §14.2 · 1 caisse » | `scripts/verify-db.ts:88` | `registers === 1` | **faux** dès qu'une 2ᵉ caisse existe | `registers ≥ 1` **et** `registers actives ≥ 1` |
| « §14.2 · caisse « Caisse 1 » fermée » | `scripts/verify-db.ts:93-94` | `findFirstOrThrow()` puis `isOpen === false` | `findFirst` **sans `orderBy`** → **non déterministe** dès qu'il y a 2 caisses ; peut viser une autre caisse que « Caisse 1 » | cibler **explicitement** `findFirst({ where: { name: "Caisse 1" } })` |
| « §14.4 · matrice des permissions amorcée » | `scripts/verify-db.ts:292-322` | **20** lignes attendues | faux si `cashRegisters` est ajouté au seed sans recaler la liste | **21** lignes |

**Seed** — `prisma/seed.ts:504-507` : le seed crée **une** caisse « Caisse 1 »,
idempotente. **Il doit le rester** : le CDC `§14.2` (ligne 1412) annonce
« une caisse `Caisse 1` ». Un seed qui créerait 2 ou 3 caisses « de démonstration »
introduirait des **caisses fantômes** dans l'historique et dans le Rapport Z de
toute recette ultérieure. La démonstration « 2ᵉ caisse » doit être **produite par
l'écran**, pas par le seed.

> **Rappel du dépôt.** `prisma/seed.ts` et `scripts/verify-db.ts` sont **hors de
> tout dépôt d'agent** (`AGENTS.md` § 5 : `scripts/db.sh` et
> `scripts/verify-db.ts` appartiennent à l'**architecte**) : leur modification
> exige un **accord explicite de l'architecte**, consigné dans `SUIVI.md`.

### 3.8 Autres points de contact

| Domaine | Fichier | Ce qu'il faut |
| :--- | :--- | :--- |
| Accessibilité | `npm run quality:a11y` | l'écran `/admin/registers` entre dans le **relevé par écran** : cibles **≥ 48 × 48 px** (`UI-07`, `NFR-07`), contrastes **AA**, utilisable à une main (`NFR-07`) |
| i18n | `I18N-01`…`I18N-04` | namespace `registers` en **parité stricte** FR/EN ; le nom de caisse saisi est une **donnée**, pas un libellé : il n'est **pas** traduit |
| Performance | `NFR-01`, `CTX-08` | l'écran liste les caisses : la liste est **bornée** (`SHIFT_HISTORY_LIMIT` = 200 est le précédent : `src/server/cash/shifts.ts:34`) ; le nombre de caisses est faible par nature |
| Audit | `SEC-01`, `FCT-805` | les 4 actions `REGISTER_*` doivent être **consultables** dans `/admin/audit` — vérifier que l'écran `/admin/audit` affiche les actions **hors familles historiques** (`src/server/audit/`) |
| Sécurité | `SEC-05` | le middleware protège `/admin/registers` **et** la page se revérifie côté serveur (défense en profondeur, comme `src/app/(pos)/pos/shift/page.tsx:92-96`) |
| Écritures | `NFR-03` | **toute** mutation de caisse passe par une **Server Action** ; **aucun** `prisma.register.update` hors Server Action |

---

## 4. Plan chiffré par dépôt

### 4.1 `p3-caisse` — le **domaine** caisse

| Fichier (proposé) | Nature | Contenu |
| :--- | :--- | :--- |
| `src/server/cash/registers.ts` | **nouveau** | lecture : `listRegistersForAdmin()` (avec état actif + shift ouvert + nombre de shifts) |
| `src/server/cash/register-service.ts` | **nouveau** | écritures : `createRegister()`, `renameRegister()`, `deactivateRegister()`, `reactivateRegister()` — **une transaction par opération** (`AD-11`), garde-fou **avant** écriture |
| `src/server/cash/register-guards.ts` | **nouveau** | module **pur** : nom non vide, unicité, désactivation, réactivation — testable sans base |
| `src/server/cash/register-actions.ts` | **nouveau** | **4** Server Actions (`"use server"`), chacune re-vérifiant **session + permission** (§ 3.6) |
| `src/server/cash/guards.ts` | **modifié** | `checkShiftOpening()` : ajout du cas « caisse désactivée » → **nouveau code** `register-disabled` dans `src/lib/pos-shift.ts:76-99` |
| `src/server/cash/shift-service.ts` | **modifié** | relecture de l'état actif de la caisse **dans la transaction** d'ouverture (avant `checkShiftOpening()`) |
| `src/server/cash/shifts.ts` | **modifié** | `listRegisters()` : ne plus exposer une caisse désactivée au sélecteur d'ouverture (le filtre se fait **ici**, pas dans le composant) |
| `src/server/cash/audit.ts` | **modifié** | liste blanche étendue (`previousName`, `reason`) |
| `src/lib/pos-shift.ts` | **modifié** | **1** nouveau code d'erreur · **4** actions `REGISTER_*` |

**Surface estimée : 4 fichiers nouveaux, 5 modifiés.**

### 4.2 `p1-socle` — le **socle** (permission, route, écran, i18n)

| Fichier (proposé) | Nature | Contenu |
| :--- | :--- | :--- |
| `src/server/auth/capabilities.ts` | **modifié** | `cashRegisters` au catalogue + `ADMIN` dans la matrice par défaut |
| `src/lib/role-messages.ts` | **modifié** | **2** tables exhaustives complétées |
| `src/server/auth/permissions.ts` | **modifié** | règle `/admin/registers` → `cashRegisters`, **insérée avant** `/admin` |
| `src/app/admin/registers/page.tsx` | **nouveau** | écran d'administration (re-vérification serveur de la permission) |
| `src/components/admin/register-admin.tsx` | **nouveau** | liste + formulaire de création + actions renommer / désactiver / réactiver |
| `src/lib/shell/navigation.ts` | **modifié** | entrée de navigation `/admin/registers` |
| `locales/fr.json` · `locales/en.json` | **modifiés** | namespace `registers` (**parité stricte**) + `roles.capabilities.cashRegisters` + `roles.capabilityDescriptions.cashRegisters` |

**Surface estimée : 3 fichiers nouveaux, 5 modifiés.**

### 4.3 `p6-recette` — les **preuves** et la **documentation**

| Livrable | Contenu |
| :--- | :--- |
| `src/lib/__tests__/p131-register-rules.test.ts` | garde-fous **purs** : nom vide, unicité, désactivation, réactivation (cas nominaux + refus) |
| `src/lib/__tests__/p131-register-service.test.ts` | service : création, renommage, désactivation, réactivation, **absence** de suppression, refus d'ouverture sur caisse désactivée |
| `src/lib/__tests__/p131-register-http-proof.test.ts` | preuve **HTTP** : `/admin/registers` servie **200** à un porteur de `cashRegisters`, **403** à un `MANAGER` sans la permission ; appel direct d'une Server Action sans permission → **refusé** |
| `docs/COUVERTURE.md` | **+5 lignes** (`FCT-206`…`FCT-210`), statuts recalés (**128 → 133** ✅) |
| `docs/DURCISSEMENT.md` | **+4 lignes** d'inventaire + compteurs § 2 |
| `docs/MANIFESTE_ACTIONS.md` | tableau § 7 recalé |
| `docs/RECETTE.md` · `docs/SIGNOFF.md` | compteurs **133 → 138**, mention de la phase 13 |
| `docs/GUIDE_ADMIN.md` | section « gérer les caisses » (le guide admin **est** un document de livraison : `quality:docs` `D1`/`D5` le contrôle) |
| `README.md` | compteur « **133 / 133** » → « **138 / 138** » |

### 4.4 `architecte` — les **fichiers partagés** (accord requis)

| Fichier | Action |
| :--- | :--- |
| `prisma/schema.prisma` | **2** modifications de `Register` (§ 5.1) + **migration** |
| `prisma/seed.ts:137-162` | **+1** ligne : `{ role: Role.ADMIN, capability: "cashRegisters" }` |
| `scripts/verify-db.ts:88, 93-94, 292-322` | recalage des contrôles (§ 3.7) |
| `CAHIER_DES_CHARGES.md` | application du projet `v2.33` **après** ratification **et** après le code |
| `PLAN.md` · `SUIVI.md` | phase 13, sous-lots, accords |

### 4.5 **Hors périmètre** — explicitement exclu

| Exclu | Pourquoi |
| :--- | :--- |
| Multi-boutiques / réseau de franchises | **exclu** par le CDC `§3.2` (ligne 213) — la phase 13 ne touche qu'au **référentiel des caisses d'une boutique** |
| Terminal / appareil lié à une caisse | **aucun** `deviceId` dans le modèle ; la liaison est le **shift** (§ 2.1) |
| Suppression d'une caisse | **interdite** (§ 2.2, règle `R7`) |
| Multi-devises / multi-caisse sur un même shift | **interdit** par l'invariant existant « une caisse = un shift ouvert » (`R10`) |
| Refonte du Rapport Z, de l'historique des shifts, du reçu | **hors périmètre** — ils portent déjà le nom de la caisse ; ils ne sont que **recâblés** si l'état « désactivée » doit y apparaître |
| Migration de `AuditLog`, `Shift`, `Sale`, `Product` | **aucune** — le changement de schéma est **limité à `Register`** |
| Ouverture d'une caisse **second** sur la même caisse | déjà **refusée** (`AD-15`) — **ne pas** toucher |

---

## 5. Risques et points à trancher

### 5.1 **Point le plus important** — la désactivation et l'unicité **exigent un changement de schéma**

Le brief de la phase 13 indique : « **aucun changement de schéma Prisma**
(`Register` existe déjà) ». **La mesure contredit cette phrase** pour **deux** des
cinq décisions :

| Décision | Exigence | Mesure | Verdict |
| :--- | :--- | :--- | :--- |
| D2 — désactivation | `R4`, `R5`, `R6` | `prisma/schema.prisma:92-98` — `Register` porte `id`, `name`, `isOpen`, `shifts`, `sales`, `createdAt`. **Aucun** champ d'activation | ⚠️ **impossible en l'état** : sans champ, « désactivée » n'a **aucune** représentation en base |
| D4 — unicité du nom | `R11` | `prisma/schema.prisma:94` — `name String` **sans** `@unique` ni `@@unique` | ⚠️ **impossible en l'état** : rien n'empêche deux caisses homonymes |

**Les deux seules issues possibles** :

| Option | Contenu | Coût | Conséquence |
| :--- | :--- | --- | :--- |
| **A** — **recommandée** | `Register.isActive Boolean @default(true)` + `Register.name` en `@unique` ; **2 migrations** (`add_register_is_active`, `add_register_name_unique`) | schéma Prisma **v2.14 → v2.15**, **2** migrations, `prisma validate` 0 erreur | la désactivation et l'unicité sont **réellement** implémentables ; `isOpen` **inchangé** ; l'existant « Caisse 1 » est conservé (`isActive = true` par défaut, nom unique) |
| **B** — « zéro changement de schéma » | aucune modification de `Register` ; la « désactivation » est portée par un **préfixe** dans le nom (ex. « `[désactivée] Comptoir A` ») | 0 migration | ❌ **incompatible** avec `R4`/`R5`/`R11` : le nom est une **donnée affichée** (Rapport Z `FCT-204`, historique `FCT-205`) — un préfixe la corrompt ; l'unicité n'est **pas** garantie ; `R11` devient **non testable** |

> **Recommandation** : l'option **A**, et le projet d'amendement `.opencode/p131-cdc-v233-draft.md`
> **rédige l'affirmation de schéma en conséquence** (il énonce « changement de schéma
> **limité à `Register` (2 ajustements)** », et non « aucun changement de schéma »).
> **L'écart avec le brief est explicite et justifié** — il repose sur la mesure
> `prisma/schema.prisma:92-98`, pas sur une interprétation.

### 5.2 Le **coût exact** de l'ajout d'exigences

| Poste | Valeur | Où |
| :--- | ---: | --- |
| Exigences nouvelles | **5** (`FCT-206`…`FCT-210`) | `§16.9` |
| Compteur global | **133 → 138** | titre du `§16.9`, `README.md`, `docs/RECETTE.md`, `docs/COUVERTURE.md`, `docs/RECETTE.md` § 4, `docs/SIGNOFF.md` |
| Famille `FCT` | **68 → 73** | `§16.9` tableau de synthèse |
| Lignes de détail à ajouter | **1** (`| **P13** | \`FCT-206\`…\`FCT-210\` |`) | `§16.9` |
| Colonnes à ajouter | **1** (`P13`) dans le tableau de synthèse | `§16.9` |
| Lignes à ajouter à `docs/COUVERTURE.md` | **5** (chacune citant un fichier **existant**) | `docs/COUVERTURE.md` |
| Lignes à ajouter à `docs/DURCISSEMENT.md` | **4** (inventaire) | `docs/DURCISSEMENT.md` § 3 |
| Actions d'audit distinctes | **46 → 50** | `docs/DURCISSEMENT.md` § 2, `npm run quality:security` |
| Lignes d'inventaire | **41 → 45** | idem |
| Lignes à ajouter au `§14.4` | **1** (`cashRegisters`) | `§14.4` |
| Lignes à ajouter au `§16.11` | **1** (`/admin/registers`) | `§16.11` |
| Entrées de locales | **2 namespaces symétriques** + **4 clés** de permission | `locales/fr.json`, `locales/en.json` |
| Lignes d'octrois de permission | **2** (seed **+** `verify-db`) | `prisma/seed.ts:137`, `scripts/verify-db.ts:292` |
| Contrôles `db:verify` à recaler | **3** (`:88`, `:93-94`, `:292-322`) | `scripts/verify-db.ts` |
| Compteur `db:verify` (constaté) | **137 → 138** | mesuré le **24/12/2026** (`P13.2`) : l'octroi de `cashRegisters` à l'`ADMIN` ajoute **1** contrôle à la matrice `§14.4` — voir la note de réalisation du § 3.4 |
| Migrations Prisma | **2** (option A) | `prisma/migrations/**` |
| `AC` | **0** coché · **0** créé | `CRITERES_ACCEPTATION.md` — **hors périmètre de `P13.1`** |
| Exigences supprimées ou modifiées | **0** | — |

### 5.3 Le sort des caisses **désactivées** dans les rapports

| Rapport | Comportement proposé | Justification |
| :--- | :--- | :--- |
| Rapport Z (`FCT-204`) | le **nom** de la caisse reste affiché **tel quel** (la caisse a servi) | `R5` ; le Rapport Z est une **pièce comptable** (`SEC-01`) : on ne réécrit pas l'historique |
| Historique des shifts (`FCT-205`) | la caisse désactivée **reste listée** dans le filtre par caisse, **grisée** si l'interface le permet | `R5` |
| Sélecteur d'ouverture (`FCT-201`) | la caisse désactivée **n'est pas proposée** | `R8` |
| Compteurs du dashboard | **inchangés** (le CA et les marges ne dépendent pas de l'état de la caisse) | pas de double comptage (`RG-022`) |
| Journal d'audit `/admin/audit` (`FCT-805`) | les **4** actions `REGISTER_*` y sont **consultables** | `SEC-01` |

> **Question ouverte n° 1** : un **filtre « caisses actives seulement »** est-il
> voulu sur l'historique des shifts ? **Recommandation : non** — le filtre par
> caisse est un outil d'**audit**, pas un outil de gestion ; masquer une caisse
> qui a servi serait une **réécriture de l'historique** au niveau de l'affichage.

### 5.4 Le **seed** — pas de caisse fantôme

| Règle | Contenu |
| :--- | :--- |
| `S1` | Le seed crée **exactement 1** caisse, nommée « Caisse 1 », **active**, **fermée** (`isOpen = false`) — conforme à `§14.2` (ligne 1412). |
| `S2` | Le seed ne crée **aucune** caisse supplémentaire, même « de démonstration » : une caisse fantôme polluerait l'historique, le Rapport Z et les `db:verify` de toutes les recettes ultérieures. |
| `S3` | Le seed reste **idempotent** (`prisma/seed.ts:504`) : `findFirst` par nom, `create` seulement si absent. |
| `S4` | Après la migration d'ajout de `isActive`, la caisse existante est **active** par défaut (`@default(true)`) — aucune donnée n'est perdue. |

### 5.5 La **migration**

| Question | Réponse |
| :--- | :--- |
| Migration nécessaire ? | **Oui**, si l'option A est retenue (§ 5.1) : **2** migrations. |
| Quelle version de schéma ? | Prisma **v2.14 → v2.15** (le CDC `§12` annonce « Prisma v2.14 » ; l'amendement `v2.33` portera « v2.15 »). |
| Perte de données ? | **Aucune** : `isActive` a un défaut `true` ; la contrainte d'unicité est satisfaite par l'existant (« Caisse 1 » est unique). |
| `prisma validate` | doit rester à **0 erreur** (contrôle exigé). |
| `db:verify` | les **137** contrôles doivent rester verts après migration et après re-seed. |
| Rétrocompatibilité | `Register.isOpen` **inchangé** ; `Shift.registerId` **inchangé** ; `Sale.registerId` **inchangé** (`prisma/schema.prisma:808`). |

### 5.6 Questions ouvertes qui bloqueraient `P13.2`

| # | Question | Enjeu | Proposition par défaut |
| :--- | :--- | :--- | --- |
| **Q1** | Le CDC est-il amendé **avant** ou **après** le code ? | `quality:coverage` **échoue** si le CDC est amendé seul (§ 3.4) | **après** (ou **avec**) le code ; l'amendement et les **5** lignes de `docs/COUVERTURE.md` descendent **ensemble** |
| **Q2** | Option **A** (schéma) ou **B** (zéro schéma) ? | D2 et D4 **impossibles** en B | **A** (2 migrations) |
| **Q3** | La règle `/admin/registers` remplace-t-elle `management` pour `/admin/*` ? | sinon la permission dédiée est **inopérante** | **oui** — règle spécifique **avant** `/admin`, comme `/admin/roles` et `/admin/settings` |
| **Q4** | Le `MANAGER` peut-il gérer les caisses ? | §14.4 : `ADMIN` seul par défaut (comme `users` et `settings`) | **non** par défaut ; l'`ADMIN` peut **accorder** `cashRegisters` au `MANAGER` depuis `/admin/roles` (`FCT-115`) |
| **Q5** | Le **renommage** d'une caisse est-il autorisé ? | non requis par le chef de projet, mais nécessaire pour corriger une faute de frappe | **oui**, avec trace `REGISTER_RENAMED` — sinon le nom faux est **définitif** |
| **Q6** | Le dernier choix de caisse est-il mémorisé **par utilisateur** ? | commodité (`R3`) : cookie, session, ou rien ? | **cookie local au poste** (`KWAME_LAST_REGISTER`) — **jamais** contraignant ; l'exigence `R3` est satisfaite même sans mémorisation |
| **Q7** | L'écran `/admin/registers` vit-il dans `src/app/admin/**` (`p1-socle`) ou `src/app/(admin)/admin/**` (`p4-client`) ? | **attribution de dépôt** | `src/app/admin/registers/**` (`p1-socle`) — le dossier est **déjà** celui de `/admin/roles` et `/admin/users`, les deux écrans de **configuration** de la boutique |
| **Q8** | Faut-il un **`AC`** de recette pour la gestion des caisses ? | le CDC a **16** `AC` ; la phase 13 n'en propose aucun | **non** — les `5**` exigences sont couvertes par les preuves de `P13.2` ; un `AC` serait un acte de **validation humaine** |

---

## 6. Annexe — relevé de mesures du 23/12/2026

| Commande | Résultat |
| :--- | :--- |
| `npx tsc --noEmit` | **0** erreur |
| `npm run lint` | **0** avertissement |
| `npm run quality:all` | **exit 0** — `quality:todos` 0 · `quality:coverage` **133** exigences, ✅ **128** / ⚠️ **5** / ❌ **0**, 0 anomalie · `quality:security` **51** sites, **46** actions, **41** lignes, 0 anomalie · `quality:a11y` **288** cibles conformes, 0 anomalie · `quality:code` 0 · `quality:deadcode` 0 anomalie (dépôt recette) · `quality:docs` **26** routes servies, 0 anomalie · `quality:actions` **34** composants / **22** modules / **55** actions |
| `npm run quality:todos` | **0** occurrence |
| `npm run quality:docs` | **0** anomalie (le présent document est inclus dans l'analyse) |
| `npm run quality:coverage` | **133** exigences · **133** lignes · **0** anomalie |
| `npm test` | **1 564** tests passés · **248** ignorés · **0** échec (**107** fichiers passés, **39** ignorés) |
| `npm run db:verify` | **137 / 137** |
| `npx prisma validate` | schéma **valide** |
| `npm run build` | **exit 0** (**26** routes servies) |

> **Aucun fichier contractuel n'a été modifié** par ce sous-lot :
> `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`,
> `TEMPLATE_RECU.md`, `PLAN.md` et `SUIVI.md` sont **intacts**. Aucun code de
> production n'a été écrit (`src/**`, `prisma/**`, `locales/**`, `scripts/**`,
> `tests/**` **inchangés**).

---

## 7. Note de réalisation — état atteint au **25/12/2026**

> **Ce que ce paragraphe est.** Le présent document a été écrit le
> **23/12/2026**, **avant** les sous-lots `P13.2` (schéma et domaine des
> caisses) et `P13.5` (console de consolidation). Il **décrit l'état
> d'avant** et il **n'est pas réécrit** : les mesures, questions et coûts
> qu'il contient restent **des relevés datés**. Cette note consigne
> **l'état réalisé** au **25/12/2026**.

| Élément | État réalisé |
| :--- | :--- |
| **Lecture de la console** | `listRegistersForAdmin()` (`src/server/cash/shifts.ts`) expose désormais, **par caisse** : l'**état** ouvert/fermé, le **CA encaissé**, le **nombre de shifts** et le **dernier fond déclaré**. |
| **État** | lu sur les **shifts** — leur source de vérité — et **jamais** sur le champ dénormalisé `Register.isOpen`. |
| **CA encaissé** | **cumul total** des ventes **`PAID`** de la caisse — **hors remboursements** (`REFUNDED`), hors tickets suspendus (`OPEN`) et hors ventes annulées (`CANCELLED`) ; **hors période**, l'écran n'ouvrant **aucun** filtre de dates. La somme est faite **en base**, rendue en **chaîne décimale** à deux décimales — **jamais** en `Float`. |
| **Nombre de shifts** | agrégat **en base**, sur l'**historique complet** de la caisse. |
| **Dernier fond déclaré** | `startingCash` du shift **le plus récent** de la caisse (`DISTINCT ON` — **un seul** aller-retour, sans N+1) ; **aucun** fond déclaré — affiché « — », **jamais** « 0 » — si la caisse n'a **jamais** porté de shift. |
| **Nature de la lecture** | **lectrice** : ni caisse, ni shift, ni journal d'audit n'est écrit par la console. |
| **Badge d'état** | l'écran affiche l'**état consolidé** — « Ouverte » · « Fermée » · « Désactivée » — et **plus** « Active ». |
| **Preuve** | `src/lib/__tests__/p135-register-consolidation.test.ts` — **8/8** verts. |

> **Où lire le détail.** Le comportement de l'écran est décrit dans
> `docs/GUIDE_ADMIN.md` § 12 ; le relevé de recette du jour et ses preuves
> sont dans `docs/RECETTE.md` (§ 4.19 et § 5.7) ; le dossier de sign-off porte
> la même re-mesure dans `docs/SIGNOFF.md` (§ 3.14 et § 5.1).
>
> **Ce qui reste en réserve.** ~~Les **5** exigences `FCT-206`…`FCT-210` ne
> sont **pas encore** dans le CDC en vigueur : le projet d'amendement `v2.33`
> reste **non ratifié** (ratification humaine requise). Le compteur global des
> exigences reste donc à **133** tant que l'amendement n'est pas appliqué —
> aucune exigence ni aucun critère n'est modifié par cette note.~~
> → **CLOS le 25/12/2026** (sous-lot **`P13.6`**, agent `p6-recette`) : l'amendement
> **`v2.33`** (« gestion des caisses — postes de travail ») est **appliqué et
> ratifié** par l'architecte ; les **5** exigences `FCT-206`…`FCT-210` sont
> **dans** le CDC en vigueur et **routées** dans `docs/COUVERTURE.md` (§ 18,
> phase `P13`, statut `✅`) ; le compteur global passe à **138** exigences
> (**133 ✅ / 5 ⚠️ / 0 ❌**) ; `db:verify` est à **138/138** et
> `npm run quality:coverage` à **0 anomalie** (**138** exigences, **§16.9
> détail : 138**). La **réserve documentaire** qui portait ici est **levée** ;
> les **deux** réserves de **terrain** (`AC-01`, `AC-13`) restent **entières**
> et **aucun** verdict d'exigence ni de critère n'est modifié.
