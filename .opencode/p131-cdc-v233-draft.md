# Projet d'amendement CDC `v2.33` — **gestion des caisses** (phase 13)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Rédigé par l'agent `p6-recette`** (sous-lot `P13.1`), sur la base de l'audit
> `docs/GESTION_CAISSES.md` (23/12/2026).
> **NON APPLIQUÉ** : le CDC n'est modifié qu'**après ratification humaine**
> (`CDC §16.1` règle 1) **et** après le code de `P13.2` — voir § 7 (contrainte
> d'ordre bloquante, mesurée sur `scripts/check-coverage.ts`).
> Les repères `ligne N` renvoient au CDC en vigueur (**v2.32**), fichier
> `CAHIER_DES_CHARGES.md`.

---

## 0. Avertissement — **un écart au brief, mesuré**

Le brief de la phase 13 demande de mentionner « **aucun changement de schéma
Prisma** (`Register` existe déjà) ». **Cette mention serait fausse** : la
mesure de `prisma/schema.prisma:92-98` montre que le modèle `Register` ne porte
**ni** champ d'activation, **ni** contrainte d'unicité sur le nom. Les décisions
de l'architecte **n° 2** (désactivation, jamais suppression) et **n° 4** (nom
libre **et unique**) sont donc **impossibles à réaliser** sans **deux** ajustements
de schéma.

Le présent projet énonce donc la version **exacte** :

> **Changement de schéma : limité à `Register`** — `Register.isActive
> Boolean @default(true)` et `Register.name` en `@unique`. **Aucune autre table
> n'est touchée** (`AuditLog`, `Shift`, `Sale`, `Product`, `User`,
> `RolePermission`, `ShopSettings` sont **intacts**). Schéma Prisma **v2.14 →
> v2.15**, **2** migrations.

Le détail et l'option de repli sont exposés au § 6 de ce projet.

---

## 1. Ce que l'amendement change — et ce qu'il ne change pas

### 1.1 Ce qui est **CONSERVÉ** à l'identique

| Élément | Conserve |
|:---|:---|
| `FCT-201`…`FCT-205` | l'ouverture de shift, le Pay-In/Out, la fermeture à l'aveugle, le Rapport Z, l'historique — **inchangés** |
| `RG-020`…`RG-025` | les règles de caisse — **inchangées** |
| `Register.isOpen` | l'invariant « une caisse = un shift ouvert » — **inchangé** (aucun ajustement de ce projet) |
| `Shift.registerId` · `Sale.registerId` | la liaison par le **shift** — **inchangée** |
| `FCT-114`…`FCT-119` | catalogue, matrice rôle → permission, application, auto-protection, traçabilité, `/admin/roles` — **inchangés** |
| `SEC-01` · `SEC-04` · `SEC-05` | journal **append-only**, traçabilité, vérification serveur — **inchangés** |
| `FCT-407` · `FCT-408` · `§13.1` · `§13.3` · `§13.4` · `TEMPLATE_RECU.md` | formats de documents — **inchangés** |
| `§3.2` | « Multi-boutiques / réseau de franchises » **exclu** — **inchangé** : la phase 13 ne porte que le **référentiel des caisses d'une boutique** |
| `AC-01` → `AC-16` | **aucun** critère coché, **aucun** créé, **aucun** verdict modifié |
| `AuditLog` | **append-only** — aucune route d'écriture ni de suppression — **inchangé** |

### 1.2 Ce qui **CHANGE**

| # | Élément | Avant | Après |
|:---:|:---|:---|:---|
| 1 | **Catalogue de permissions** (`FCT-114`) | **10** permissions | **11** permissions — ajout de `cashRegisters` |
| 2 | **Matrice de référence** (`§14.4`) | **10** lignes | **11** lignes — `cashRegisters` : `ADMIN` ✔, `MANAGER` —, `CASHIER` — |
| 3 | **Rattachement route → permission** (`§16.11`) | **11** lignes de route | **12** lignes — `/admin/registers` → `cashRegisters` |
| 4 | **Exigences** | **133** | **138** — ajout de `FCT-206`…`FCT-210` |
| 5 | **Modèle `Register`** (`§12`) | `name`, `isOpen`, `shifts`, `sales`, `createdAt` | `+ isActive Boolean @default(true)` · `name` en `@unique` — **2** migrations, Prisma **v2.15** |
| 6 | **Règle normative** | — | **1** règle normative « gestion des caisses » (§ 3 du présent projet) |
| 7 | **Historique des révisions** | dernière ligne `2.32` | ajout d'une ligne **`2.33`** |

### 1.3 Ce qui n'est **PAS** touché

Le **seed** (`§14.2`, ligne 1412) — il continue de créer **exactement 1** caisse
« Caisse 1 », **active**, fermée. La **matrice de couverture** `docs/COUVERTURE.md`
reçoit **5** lignes (une par nouvelle exigence) — mais **seulement** quand les
fichiers de preuve existent (§ 7). Le **`README.md`**, les **guides**, les
**dossiers de recette** et de **sign-off** sont recalés par l'architecte après
application. La **feuille de route `§16`** n'est **pas** étendue à la phase 13 :
le § 16 s'arrête aux phases 1 → 9 (`§16.10`) ; le détail de la phase 13 reste
tenu par `PLAN.md` (point ouvert **Q9**, § 8).

---

## 2. Les **5** nouvelles exigences

> **Numérotation** — les identifiants `FCT-206` → `FCT-210` sont **libres** dans
> le CDC v2.32 (la famille `FCT-2xx` s'arrête à `FCT-205`) et sont **adjacents** au
> **MODULE 2 — Shifts & Caisse** (lignes 436-441), dont ils prolongent le périmètre.
> **Ce sont les seuls identifiants `FCT-` à mentionner dans cet amendement.**

### HUNK 1 — `MODULE 2 — Shifts & Caisse` (après la ligne 441)

```markdown
- **FCT-206** : **Gestion du référentiel des caisses** : l'`ADMIN` porteur de la
  permission `cashRegisters` dispose d'un écran **`/admin/registers`** qui liste les
  caisses de la boutique (nom, état actif/désactivé, shift ouvert, nombre de shifts) et
  permet d'**en créer** une nouvelle par un **nom libre** — « Comptoir A », « Comptoir
  fruits » — **non vide** et **unique** dans la boutique ; un nom déjà pris, ou vide, est
  **refusé** avec un message explicite. La caisse créée est **fermée** (`isOpen = false`)
  et n'ouvre aucun shift.
- **FCT-207** : **Désactivation, jamais suppression** : une caisse qui porte au moins un
  **shift** (ouvert ou clos) ou au moins une **vente** ne peut **jamais** être supprimée :
  elle est **désactivée**. Une caisse désactivée **reste visible** dans l'historique des
  shifts et dans le Rapport Z — la traçabilité comptable ne se réécrit pas — mais
  **disparaît** du sélecteur de caisse de l'écran d'ouverture. Une caisse désactivée peut
  être **réactivée** ; la réactivation est **tracée** comme la désactivation. Aucune
  caisse n'est supprimée par l'application.
- **FCT-208** : **Refus d'ouverture sur une caisse désactivée** : l'ouverture d'un shift
  sur une caisse désactivée est **refusée côté serveur**, avec un **code d'erreur
  explicite** ; le refus est appliqué **dans la transaction d'ouverture**, après
  relecture de l'état de la caisse en base, et ne dépend d'aucun état d'interface.
- **FCT-209** : **Traçabilité de la gestion des caisses** : chaque **création**,
  **renommage**, **désactivation** et **réactivation** de caisse est **tracée** dans
  `AuditLog` — journal **append-only** (`SEC-01`) — actions `REGISTER_CREATED`,
  `REGISTER_RENAMED`, `REGISTER_DEACTIVATED`, `REGISTER_REACTIVATED`, détail en **liste
  blanche** (identifiant de la caisse, nom, ancien nom le cas échéant, motif de
  désactivation, auteur, horodatage). Les traces sont **consultables** dans le journal
  d'audit (`FCT-805`).
- **FCT-210** : **Permission dédiée `cashRegisters`** : la gestion des caisses exige la
  permission **`cashRegisters`** — distincte de `cashClose` (ouvrir sa **propre** caisse)
  et de `management` (administrer la boutique). La matrice de référence `§14.4` l'accorde
  à l'`ADMIN` **seul** par défaut ; l'`ADMIN` peut l'**accorder** ou la **retirer** à
  tout rôle depuis `/admin/roles` (`FCT-115`). Elle est appliquée par le **middleware**
  (routage `/admin/registers` → `cashRegisters`, `§16.11`) **et** revérifiée **côté
  serveur** par chaque Server Action de gestion des caisses (`FCT-116`, `SEC-05`).
```

### 2.1 Les **5** exigences en une ligne chacune

| ID | Énoncé vérifiable | Preuve attendue en `P13.2` |
|:---|:---|:---|
| `FCT-206` | l'écran `/admin/registers` liste et **crée** les caisses ; nom **libre**, **non vide**, **unique** ; refus explicite sinon | test de service + preuve HTTP (écran servi **200**, nom dupliqué **refusé**) |
| `FCT-207` | une caisse ayant un shift ou des ventes ne peut **pas** être supprimée ; elle est **désactivée**, **visible** dans l'historique et le Rapport Z, **absente** du sélecteur d'ouverture ; réactivable | test de service (absence de route/action de suppression) + test du filtre de l'historique |
| `FCT-208` | l'ouverture sur une caisse désactivée est **refusée côté serveur**, avec **code d'erreur** | test de service (code) + preuve HTTP (action refusée) |
| `FCT-209` | les **4** mutations sont **tracées** dans `AuditLog`, en **liste blanche**, **consultables** | test d'audit (4 actions écrites) + `npm run quality:security` (0 anomalie) |
| `FCT-210` | la permission `cashRegisters` est **distincte**, portée par `ADMIN` seul par défaut, appliquée par le **middleware** **et** revérifiée **par chaque Server Action** | test de permissions (403 sans la permission) + `npm run quality:actions` (verdict `sûr`) |

---

## 3. La **règle normative** proposée (texte à insérer)

> **Règle — gestion des caisses.** Une **caisse** est un **poste de travail** de la
> boutique, et non un terminal : elle **n'est liée à aucun appareil ni à aucune
> session**, et la liaison entre une caisse et un caissier est **portée par le shift**
> (caisse × caissier × période). Le choix de la caisse à l'ouverture est **explicite** ;
> le **dernier choix** peut être **mémorisé** comme **commodité**, mais il ne
> **contraint jamais** l'ouverture. Le **nom** d'une caisse est **libre** et
> **unique** dans la boutique. Une caisse est **désactivée**, jamais **supprimée** :
> la désactivation préserve la traçabilité comptable (historique des shifts, Rapport Z)
> et la réactivation est toujours possible. L'ouverture d'un shift sur une caisse
> **désactivée** est **refusée côté serveur** (`FCT-208`). L'invariant « une caisse =
> **un** shift ouvert » (`Register.isOpen`) est **conservé**. Toute création,
> renommage, désactivation ou réactivation de caisse exige la permission
> **`cashRegisters`** (`FCT-210`), est **revérifiée côté serveur** à chaque écriture
> (`FCT-116`, `SEC-05`) et est **tracée** dans `AuditLog` (`FCT-209`, `SEC-01`).

---

## 4. Hunks — **§14.4** (matrice de permissions par défaut)

> **Emplacement** — `CAHIER_DES_CHARGES.md` ligne **1445** (dernière ligne du
> tableau `§14.4`, juste après `| `settings` | ✔ | — | — | Paramètres de la boutique |`),
> **avant** la ligne 1446 (ligne vide).

```diff
  | `users` | ✔ | — | — | Gestion des utilisateurs / employés (écriture) |
  | `settings` | ✔ | — | — | Paramètres de la boutique |
+| `cashRegisters` | ✔ | — | — | Gestion des caisses (création, renommage, désactivation, réactivation) |
```

> **Rappel** — `cashRegisters` est **distincte** de `cashClose` (« Ouverture /
> fermeture de caisse, Pay-In/Out », ligne 1441) : `cashClose` est le **tiroir**,
> `cashRegisters` est le **référentiel**. Elle est **distincte** de `management`
> (« Accès à l'administration (`/admin/*`), validations », ligne 1443), que le
> `MANAGER` porte par défaut : le `MANAGER` **ne** doit pas pouvoir recréer le plan
> de caisse du magasin.

---

## 5. Hunks — **§16.11** (rattachement structurel route → permission)

> **Emplacement** — `CAHIER_DES_CHARGES.md` ligne **1881** (dernière ligne du
> tableau `§16.11`, juste après `| `/admin/settings` | `settings` | `FCT-702` (CDC v2.20) |`).

```diff
  | `/customers` | `debts` | `FCT-701`, `FCT-703` (CDC v2.20) |
  | `/admin/settings` | `settings` | `FCT-702` (CDC v2.20) |
+| `/admin/registers` | `cashRegisters` | `FCT-206`, `FCT-210` (CDC v2.33) |
```

> **Application dans le code** — `src/server/auth/permissions.ts` : la règle
> `{ prefix: "/admin/registers", capability: "cashRegisters" }` doit être insérée
> **avant** la règle `{ prefix: "/admin", capability: "management" }` (ligne 115 du
> code livré), exactement comme le sont `/admin/roles` (ligne 108) et
> `/admin/settings` (ligne 114) : la **première** règle satisfaite l'emporte.

---

## 6. Hunks — **§16.9** (matrice de couverture) + **compteurs**

### 6.1 Titre et tableau de synthèse

> **Emplacement** — lignes **1809** (titre), **1811-1812** (en-tête du tableau),
> **1814** (famille `FCT`), **1820** (ligne Total), **1831** (détail `P6`),
> **1833** (note de comptage).

```diff
-### 16.9. Matrice de couverture des 133 exigences par phase
+### 16.9. Matrice de couverture des 138 exigences par phase

-| Famille | Total | P1 | P2 | P3 | P4 | P5 | P6 |
-| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
+| Famille | Total | P1 | P2 | P3 | P4 | P5 | P6 | P13 |
+| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
 | `RG` — Règles de gestion | 30 | 1 | 7 | 13 | 9 | — | revue |
-| `FCT` — Exigences fonctionnelles | 68 | 19 | 10 | 23 | 11 | 5 | revue |
+| `FCT` — Exigences fonctionnelles | 73 | 19 | 10 | 23 | 11 | 5 | revue | 5 |
 | `NFR` — Non fonctionnelles | 7 | 3 | — | 3 | — | 1 | revue |
 | `UI` — UI/UX & 3D | 9 | 4 | — | 4 | — | 1 | revue |
 | `I18N` — Multilingue | 4 | 3 | — | — | — | 1 | revue |
 | `SEC` — Sécurité & anti-fraude | 5 | 1 | — | 3 | 1 | — | revue |
 | `CTX` — Contexte Cameroun | 10 | 1 | 2 | 4 | 1 | 2 | revue |
-| **Total** | **133** | **32** | **19** | **50** | **22** | **10** | **133 revus** |
+| **Total** | **138** | **32** | **19** | **50** | **22** | **10** | **133 revus** | **5** |
```

> Les **6** autres lignes de famille conservent **7** colonnes : la colonne `P13`
> est omise (valeur **0**) pour les familles qui ne reçoivent aucune exigence —
> la somme par phase redonne **138** : 32 + 19 + 50 + 22 + 10 + **5**.

### 6.2 Détail des exigences livrées par phase

```diff
  | **P5** | `FCT-901`…`FCT-905` · `NFR-02` · `UI-09` · `I18N-03` · `CTX-01` `CTX-03` |
-| **P6** | Revue transversale : les 133 exigences, avec preuve pour chacune |
+| **P6** | Revue transversale : les 133 exigences, avec preuve pour chacune |
+| **P13** | `FCT-206`…`FCT-210` |
```

### 6.3 Note de comptage

```diff
-> **Note de comptage (CDC v2.27).** Les **5** identifiants du lot `P1.5` — `UI-07`, `UI-08`, `UI-09`, `FCT-901`, `CTX-07` — figurent dans **deux** lignes de détail (celle de `P1`, qui les livre, et celle de `P5`, qui les recycle) : ils sont donc comptés **une seule fois**, en `P1`. C'est pourquoi le total par phase (32 + 19 + 50 + 22 + 10 = **133**) ne se lit pas directement comme la somme des lignes de détail, qui énumèrent **133** identifiants **distincts**.
+> **Note de comptage (CDC v2.27, complétée par v2.33).** Les **5** identifiants du lot `P1.5` — `UI-07`, `UI-08`, `UI-09`, `FCT-901`, `CTX-07` — figurent dans **deux** lignes de détail (celle de `P1`, qui les livre, et celle de `P5`, qui les recycle) : ils sont donc comptés **une seule fois**, en `P1`. C'est pourquoi le total par phase (32 + 19 + 50 + 22 + 10 + **5** = **138**) ne se lit pas directement comme la somme des lignes de détail, qui énumèrent **138** identifiants **distincts**. Les **5** exigences `FCT-206`…`FCT-210` sont livrées par la phase **13** et sont donc comptées en `P13` — la ligne `P6` conserve son libellé historique (« les 133 exigences »), la revue transverse de la phase 6 ayant été close à ce jour.
```

### 6.4 Les **compteurs** à recaler dans le CDC

| Ligne | Texte actuel | Texte après | Nature |
| :---: | :--- | :--- | :--- |
| 1 | `VERSION 2.32 CONSOLIDÉE & COMPLÈTE` | `VERSION 2.33 CONSOLIDÉE & COMPLÈTE` | **en-tête** |
| 11 | `| **Version** | **2.32** — Consolidée, Complète & Valide |` | `| **Version** | **2.33** — Consolidée, Complète & Valide |` | **en-tête** |
| 264 | « le compteur global reste à **133** exigences et … » | « … reste à **138** exigences et … » | renvoi |
| 1610 | « la **matrice de couverture des 133 exigences** ci-dessous » | « … des **138** exigences … » | renvoi |
| 1636 | `| **6** | Recette, durcissement & livraison | Transverse | 133 (revue complète) |` | **inchangé** (la phase 6 a revu **133** exigences — libellé historique) | historique |
| 1644 | « le compteur global reste à **133** exigences et **16** critères `AC` » | **inchangé** (énoncé portant sur les phases 7 → 9 — historique) | historique |
| 1791 | « Revue de couverture : les **133** exigences sont routées … » | « … les **138** exigences … » | renvoi |
| 1851 | « le compteur global est **inchangé** (**133** exigences · **16** critères …) » | **inchangé** (énoncé portant sur les phases 7 → 9 — historique) | historique |
| 1809 | « Matrice de couverture des **133** exigences par phase » | « … des **138** exigences par phase » | renvoi |
| 1820 | `| **Total** | **133** | …` | `| **Total** | **138** | …` | renvoi |
| 1902 | « Le Cahier des Charges de Référence **v2.32** fait FOI. » | « … **v2.33** fait FOI. » | renvoi de version |
| 1919 | « \| `CAHIER_DES_CHARGES.md` \| Le présent CDC — source de vérité contractuel \| **v2.32** \| » | « … \| **v2.33** \| » | renvoi de version |
| 302 | « ### 4.3. Design system — « claymorphic modernisé » (`CDC v2.32`) » | **inchangé** (mention **historique** de l'amendement qui a créé le § 4.3 — précédent `v2.29`/`v2.30`/`v2.31`) | historique |

> **Règle de recalage appliquée** (précédent `v2.32`, consigné dans
> `docs/RECETTE.md` § 4) : les renvois qui désignent la **version courante** du
> CDC sont **recalés** ; les **mentions historiques** d'un amendement antérieur
> sont **conservées telles quelles**.

### 6.5 La ligne d'historique `2.33` (à insérer après la ligne 53)

```markdown
| **2.33** | 23/12/2026 | **Gestion des caisses — postes mobiles** | Le chef de projet a demandé (23/12/2026) « *oui il faut ouvrir la gestion de la caisse* » et « *les caisses peuvent être des postes mobiles* ». L'état mesuré est clair : le **modèle** `Register` existe (`§12`) et il est **déjà** branché — sélection à l'ouverture (`FCT-201`), nom dans le Rapport Z (`FCT-204`), filtre de l'historique (`FCT-205`), invariant « une caisse = un shift ouvert » (`Register.isOpen`) ; mais il n'existe **aucun** écran ni **aucune** Server Action d'administration des caisses : la seule façon d'obtenir une 2ᵉ caisse est une **insertion directe en base**, et **aucune** exigence du CDC ne demande à un administrateur de gérer plusieurs caisses. C'est donc une **fonctionnalité à créer**, non un défaut de livraison. L'amendement fixe **5** exigences (`FCT-206` → `FCT-210`) — référentiel des caisses, désactivation **jamais** suppression, refus d'ouverture sur caisse désactivée, traçabilité `AuditLog`, permission dédiée `cashRegisters` — et **1** règle normative : la caisse est un **poste de travail**, non un terminal ; la liaison est le **shift** ; le **dernier choix** est une commodité, jamais une contrainte ; le nom est **libre** et **unique** ; la caisse se **désactive** et ne se supprime **jamais** (la traçabilité comptable ne se réécrit pas) ; l'ouverture sur une caisse désactivée est refusée **côté serveur** ; l'invariant « une caisse = un shift ouvert » est **conservé**. **Changement de schéma limité à `Register`** : `isActive Boolean @default(true)` et `name` en `@unique` — sans ces **deux** ajustements, la désactivation et l'unicité du nom ne seraient **pas exprimables** en base (mesure : `prisma/schema.prisma:92-98`) ; **2** migrations ; Prisma **v2.14 → v2.15** ; **aucune autre table** touchée (`AuditLog` reste **append-only**, `Shift` et `Sale` inchangés). Le **seed** continue de créer **exactement 1** caisse « Caisse 1 » (`§14.2`) : aucune caisse fantôme. La permission `cashRegisters` est ajoutée au catalogue (`FCT-114`) et à la matrice de référence `§14.4` (`ADMIN` seul par défaut, comme `users` et `settings`), et la route `/admin/registers` est rattachée à `§16.11`. **Compteurs** : **133 → 138** exigences (famille `FCT` **68 → 73**, phase `P13` = **5**) · **aucun** `AC` créé ni coché (**16** `AC` inchangés) · **aucune** exigence supprimée ni modifiée | `FCT-206` `FCT-207` `FCT-208` `FCT-209` `FCT-210` `FCT-201` `FCT-204` `FCT-205` `FCT-114` `FCT-115` `FCT-116` `SEC-01` `SEC-05` `RG-020` `RG-021` `RG-022` `§12` `§14.2` `§14.4` `§16.9` `§16.11` | Une boutique qui a **deux postes de travail** peut les **déclarer**, les **nommer**, les **désactiver** sans jamais perdre la **traçabilité comptable** de ses shifts et de ses ventes ; la **désactivation** — et non la suppression — garantit qu'un Rapport Z ou un historique reste **exact** ; l'ouverture sur un poste retiré est refusée **par le serveur**, pas par l'écran ; et chaque mutation de caisse est **tracée** dans le journal **append-only** |
```

> ⚠️ **Contrainte d'écriture** — la ligne d'historique ci-dessus est la **seule**
> ligne de tout l'amendement où `FCT-206`…`FCT-210` apparaissent **hors** des
> sections normatives. C'est sans effet sur le garde-fou (le même ensemble de
> **5** identifiants est de toute façon enumerated), mais la **cohérence** du
> CDC s'y prête.

---

## 7. La **contrainte d'ordre** — bloquante, mesurée

`scripts/check-coverage.ts` dérive l'univers des exigences **du texte entier du
CDC** (`collectIds`, ligne 128) et exige que **chaque** exigence de cet univers
ait **une** ligne dans `docs/COUVERTURE.md` (ligne 327-334). Le contrôle de
**preuve** (ligne 299-306) exige, en plus, que **tout** fichier cité **existe** —
**indépendamment du statut** (`✅` / `⚠️` / `❌`).

| Séquence | `quality:coverage` | Verdict |
|:---|:---|:---|
| CDC amendé **seul** (138 exigences), `docs/COUVERTURE.md` inchangé (133 lignes) | « exigences non couvertes : `FCT-206` … `FCT-210` » | ❌ **échec**, `exit 1` |
| CDC amendé + **5** lignes de matrice citant des fichiers **inexistants** | « preuve absente » × 5 | ❌ **échec**, `exit 1` |
| Code de `P13.2` livré, **puis** CDC amendé + **5** lignes citant les preuves existantes | « CDC : 138 · §16.9 détail : 138 · 138 lignes · 138 distinctes » | ✅ **0 anomalie** |

**Séquence exigée** :

1. `P13.1` — ce projet + `docs/GESTION_CAISSES.md` (**livré**) ;
2. **ratification humaine** de l'amendement (`CDC §16.1` règle 1) ;
3. `P13.2` — **code** : permission, route, écran, actions, garde-fou serveur, locales,
   **migrations**, tests — **sans** toucher au CDC ;
4. **application** du projet `v2.33` **et** ajout des **5** lignes à
   `docs/COUVERTURE.md` — **dans le même lot** ;
5. recalage des compteurs dans `README.md`, `docs/RECETTE.md`,
   `docs/DURCISSEMENT.md`, `docs/MANIFESTE_ACTIONS.md`, `docs/SIGNOFF.md`,
   `docs/GUIDE_ADMIN.md` ;
6. campagne complète : `npm run quality:all`, `npm test`, `npm run db:verify`,
   `npx prisma validate`, `npm run build`.

### 7.1 Le **coût exact** de cet amendement

| Poste | Valeur |
|:---|---:|
| Exigences créées | **5** |
| Exigences modifiées | **0** |
| Exigences supprimées | **0** |
| `AC` créés / cochés | **0** / **0** |
| Compteur global | **133 → 138** |
| Famille `FCT` | **68 → 73** |
| Colonnes ajoutées au `§16.9` | **1** (`P13`) |
| Lignes ajoutées au `§16.9` | **1** (détail `P13`) + **1** (ligne `FCT` du tableau) + **1** (ligne `Total`) |
| Lignes ajoutées au `§14.4` | **1** |
| Lignes ajoutées au `§16.11` | **1** |
| Lignes ajoutées à `docs/COUVERTURE.md` | **5** |
| Lignes ajoutées à `docs/DURCISSEMENT.md` | **4** (inventaire : `REGISTER_CREATED`, `REGISTER_RENAMED`, `REGISTER_DEACTIVATED`, `REGISTER_REACTIVATED`) |
| Actions d'audit distinctes | **46 → 50** |
| Entrées de locales | **2 namespaces** symétriques (`registers`) + **4 clés** de permission (2 par locale) |
| Lignes d'octrois de permission | **2** (`prisma/seed.ts`, `scripts/verify-db.ts` — **architecte**) |
| Contrôles `db:verify` à recaler | **3** |
| Migrations Prisma | **2** |
| Tables Prisma touchées | **1** (`Register`) |

---

## 8. Points ouverts à trancher par l'architecte

| # | Point | Recommandation |
|:---:|:---|:---|
| **Q1** | Ordre d'application CDC / code | code **puis** CDC, les deux dans le même lot (§ 7) |
| **Q2** | Changement de schéma : **2** ajustements sur `Register` (§ 0) | **Oui** — sans eux, `FCT-207` et l'unicité de `FCT-206` ne sont pas réalisables |
| **Q3** | Le `MANAGER` peut-il gérer les caisses ? | **Non** par défaut (comme `users` et `settings`) ; l'`ADMIN` peut l'accorder depuis `/admin/roles` |
| **Q4** | Le **renommage** est-il autorisé ? | **Oui**, avec trace `REGISTER_RENAMED` — sinon la faute de frappe est définitive |
| **Q5** | Filtrage de l'historique par caisses désactivées | **Non filtré** — masquer une caisse qui a servi réécrirait l'historique à l'affichage |
| **Q6** | Mémorisation du dernier choix de caisse | **Commodité** (cookie local au poste), **jamais** contraignante ; l'exigence est satisfaite même sans mémorisation |
| **Q7** | Emplacement de l'écran | `src/app/admin/registers/**` (`p1-socle`) — à côté de `/admin/roles` et `/admin/users`, les deux écrans de configuration de la boutique |
| **Q8** | Un `AC` de recette pour la phase 13 ? | **Non** — les `5` exigences sont couvertes par les preuves de `P13.2` ; un `AC` est un acte de validation humaine |
| **Q9** | Étendre la feuille de route `§16` aux phases 10 → 13 ? | **Hors périmètre** de cet amendement : le `§16` s'arrête aux phases 1 → 9 (`§16.10`) ; le détail de la phase 13 reste tenu par `PLAN.md`. **À confirmer** |
| **Q10** | Le seed doit-il créer une **2ᵉ** caisse de démonstration ? | **Non** — « Caisse 1 » seule (`§14.2`) : une caisse fantôme polluerait l'historique et le Rapport Z de toutes les recettes ultérieures |

---

## 9. Ce que ce projet **ne** fait pas

- il **ne modifie pas** `CAHIER_DES_CHARGES.md` : le projet ci-dessus est un
  **projet de hunks**, appliqué par l'architecte après ratification ;
- il **ne modifie** ni `CRITERES_ACCEPTATION.md`, ni `MASTER_PROMPT.md`, ni
  `TEMPLATE_RECU.md`, ni `PLAN.md`, ni `SUIVI.md` ;
- il **ne coche** aucun `AC` et n'en **crée** aucun ;
- il **n'écrit** aucun code de production : la phase 13 reste, à ce jour,
  **documentaire** (`docs/GESTION_CAISSES.md` + le présent projet) ;
- il **ne supprime** aucune exigence et n'en **modifie** aucune : les **133**
  exigences du CDC v2.32 sont **inchangées**, les **5** nouvelles s'y **ajoutent** ;
- il **n'étend pas** la feuille de route `§16` aux phases 10 → 13 (point **Q9**).
