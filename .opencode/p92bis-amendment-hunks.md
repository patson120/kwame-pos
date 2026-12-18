# Sous-lot `P9.2 bis` — **inventaire vérifié des anomalies préexistantes du CDC** & **liste définitive des hunks**

> **Dépôt de l'architecte** (`.opencode/`) — fichier **créé** par `p6-recette`.
> **Aucune écriture** dans un fichier contractuel : le CDC n'est **pas** modifié.
> Objet : vérifier les **10 anomalies** relevées par `P9.2` et produire la liste
> **définitive** des corrections à apporter au CDC, **sans trou** et **sans casser
> un renvoi**, **avant** ratification humaine.
>
> **Méthode** : relevé effectué **sur le texte réel** (`fichier:ligne`), jamais repris
> du projet `P9.1`. Chaque numéro de ligne ci-dessous est celui du fichier **avant**
> application ; **tous les hunks sont appliqués par ancre** (recherche-remplacement sur
> une chaîne **unique**, vérifiée par `rg -cF` = **1`, ou `rg -U -cF` = **1** pour les
> blocs multi-lignes) — **jamais** par numéro de ligne : l'ordre d'application n'altère
> donc aucune ancre.
>
> **État de référence** : `CAHIER_DES_CHARGES.md` en **v2.30** (**1 842** lignes),
> commit `8999390` · `MASTER_PROMPT.md` (`v2.30` déjà aligné sur la pile) ·
> `CRITERES_ACCEPTATION.md` `v2.30` · `AGENTS.md` `CDC v2.30` · `PLAN.md` `CDC v2.30`.
>
> **Contrôles exécutés** : voir § 7 (chiffrés) — `tsc` **0** · `lint` **0/0** · build **OK** ·
> `prisma validate` **valide** · `npm test` **1 423** verts / **248** ignorés / **0** échec ·
> `quality:all` **exit 0** (les **8** garde-fous) · `db:verify` **137/137** ·
> `quality:docs` **0** anomalie.

---

## 1. Verdict sur les **10 candidats** du brief (`A1` → `A10`)

| ID | Candidat (ligne du brief) | Verdict | `fichier:ligne` réel | Correction proposée |
| :--- | :--- | :--- | :--- | :--- |
| `A1` | « 14 critères » ×1 | ✅ **CONFIRMÉ** | `CAHIER_DES_CHARGES.md:1543` | hunk `H6` — « Rappel des **14** critères » → « **16** » |
| `A2` | « 14/14 » | ✅ **CONFIRMÉ** | `CAHIER_DES_CHARGES.md:1747` | hunk `H13` — `14/14` → `16/16` |
| `A3` | « 120 exigences » | ✅ **CONFIRMÉ** | `CAHIER_DES_CHARGES.md:1567` | hunk `H8` — `120` → `133` |
| `A4` | doublon `AC-15` | ✅ **CONFIRMÉ** — **2 lignes identiques en numéro** | `CAHIER_DES_CHARGES.md:1561` **et** `:1563` | hunk `H7` — **supprimer** `:1563`, **conserver** `:1561` (justifié § 3.1, `H7`) |
| `A5` | sommaire « Prisma v2.5 » | ✅ **CONFIRMÉ** | `CAHIER_DES_CHARGES.md:137` | hunk `H4` — `v2.5` → `v2.14` |
| `A6` | livrable `1.2` « Prisma v2.2 » | ✅ **CONFIRMÉ** | `CAHIER_DES_CHARGES.md:1602` | hunk `H12` — `v2.2` → `v2.14` |
| `A7` | « PHASES 1 → 6 » | ✅ **CONFIRMÉ** — **3 occurrences** dans le CDC (le brief n'en citait que **2**) | `CAHIER_DES_CHARGES.md:141` (sommaire) · `:1572` (titre § 16) · `:1827` (§ 17) | hunks `H5`, `H9`, `H17` → « 1 → **9** » / « 1 à **9** » (+ `MP2` pour `MASTER_PROMPT.md:26`) |
| `A8` | phases 7/8/9 absentes du § 16 | ✅ **CONFIRMÉ** — et **contradiction interne** au CDC | `CAHIER_DES_CHARGES.md` § 16 (`:1572`-`:1803`) : **0** occurrence de `P7.x`/`P8.x`/`P9.x` ; **pourtant** `:53` et `:54` (historique `2.28`/`2.29`) nomment « phase 7 — « Durcissement métier & ergonomie de terrain » » et « phase 8 — « Fiabilisation & closure » » | hunks `H11` (vue d'ensemble § 16.2) + `H15` (nouveau **§ 16.10**) — forme exacte § 3.1, `H15` |
| `A9` | `16.11` avant `16.9`, `16.10` vacant | ✅ **CONFIRMÉ** | `CAHIER_DES_CHARGES.md:1757` (`16.11`) **avant** `:1777` (`16.9`) · `16.10` **inexistant** | hunk `H14` — **déplacement physique** de `16.11` (numéro **conservé**) — **0 renumérotation** |
| `A10` | renvois « § 2 » visant la pile | ⚠️ **CONFIRMÉ pour le dépôt, INFIRMÉ pour le CDC** | **CDC : `0` occurrence** de « § 2 » · hors CDC : `PLAN.md:258`, `PLAN.md:342`, `next.config.mjs:223`, `SUIVI.md:338`, `docs/QUALITE.md:1027`-`:1028`, `docs/MIGRATION_NEXT_16.md:40`/`:494`/`:518`/`:541`/`:670` | **Aucun hunk CDC** — renvois **hors périmètre** : consignés § 6 (`PLAN.md` et `next.config.mjs` = dépôt de l'architecte ; `docs/**` = passe bornée ultérieure) |

> **Point capital sur `A10`** : le CDC lui-même **ne contient plus aucun** renvoi « § 2 »
> pour la pile — l'amendement `v2.30` (sous-lot `P9.2`) a déjà rectifié le **seul**
> renvoi du CDC (la colonne « Exigences / renvois » de la ligne d'historique `2.30`, qui
> portait `§2` → **`§4`**). Les reliquats « § 2 » sont **hors CDC**.

### 1.1 Les anomalies **nouvelles** du balayage complémentaire (`A11` → `A16`)

| ID | Anomalie | Verdict | `fichier:ligne` | Traitement |
| :--- | :--- | :--- | :--- | :--- |
| `A11` | **Version de fichier fausse dans l'annexe** : le CDC annonce `CRITERES_ACCEPTATION.md` en **`v1.2`**, le fichier se déclare **`1.0`** (et l'a toujours déclaré — `git log -p` : **1** seule introduction, `1.0`) | ✅ **CONFIRMÉ** | `CAHIER_DES_CHARGES.md:1840` ↔ `CRITERES_ACCEPTATION.md:7` | hunk `H19` — `v1.2` → `v1.0` — **point à valider `Q-6`** (l'autre option est de faire passer la métadonnée du fichier à `1.2`) |
| `A12` | **Compteur périmé de la vue d'ensemble** : § 16.2 annonce **37** exigences pour la phase 1, alors que le § 16.9 (et l'amendement `v2.27` lui-même, `:1290`) portent **32** — la somme du § 16.2 vaut **138 ≠ 133** | ✅ **CONFIRMÉ** | `CAHIER_DES_CHARGES.md:1588` (contre `:1789` et `:1290`) | hunk `H10` — `37` → `32` |
| `A13` | **Doublon de numérotation dans le § 14** : le numéro `14.4` désigne **deux** contenus (matrice de permissions **et** fournisseurs) ; le `14.4` est en outre **placé avant** le `14.3` | ✅ **CONFIRMÉ** — et **ambiguïté vivante dans le dépôt** : `scripts/verify-db.ts:82` et `:169` renvoient à « § 14.4 » **pour les fournisseurs**, les **72** autres occurrences visent la **matrice** | `CAHIER_DES_CHARGES.md:1370` (`14.4` matrice) · `:1393` (`14.3` Catégories) · `:1407` (`14.4` Fournisseurs) | hunks `H20a`/`H20b` + `VD1`/`VD2` — **74** renvois mesurés, **0** cassé (§ 3.1, `H20b`) |
| `A14` | **Ordre des blocs « Corrections appliquées en v2.x »** : `v2.8`→`v2.20` croissants, puis `v2.28`→`v2.21` **décroissants** | ✅ **CONFIRMÉ** — **purement cosmétique** | `CAHIER_DES_CHARGES.md:1201`-`:1336` | **consigné, aucune action** (§ 6) — **0** renvoi externe vers ces blocs (`rg "Corrections appliquées"` : **3** occurrences hors CDC, aucune normative) |
| `A15` | **En-tête de tableau mal formé** : l'« Historique des révisions » déclare **4 colonnes** (`Version · Date · Nature · Détail`) alors que les lignes depuis `v2.4` en portent **6** (`+ Exigences/renvois · + Impact`) | ✅ **CONFIRMÉ** | `CAHIER_DES_CHARGES.md:19`-`:20` (lignes `2.0`→`2.3` : **4** cellules ; lignes `2.4`→`2.30` : **6** cellules) | hunk `H3` — en-tête et séparateur étendus à **6** colonnes — **0** renvoi, **aucun** contenu modifié |
| `A16` | **Lignes vides à l'intérieur** du tableau « Historique des révisions » : **4** lignes vides (`:46`, `:48`, `:50`, `:52`) **coupent** le tableau en **5** tableaux Markdown distincts | ✅ **CONFIRMÉ** | `CAHIER_DES_CHARGES.md:46`, `:48`, `:50`, `:52` | hunk `H21` — suppression des **4** lignes vides (**0** cellule de données modifiée) |

> **Balayage complémentaire — axes vérifiés, résultat** :
> `14` / `15` / `16` / `120` / `128` (compteurs) · `Prisma v2.x` (versions de schéma) ·
> `PHASES 1 →` / `PHASES 1 à` · `§ 2` (pile) · doublons de ligne `| AC-xx |` ·
> identifiants `RG-`/`FCT-`/`NFR-`/`UI-`/`I18N-`/`SEC-`/`CTX-` **dupliqués** (→ **0** doublon :
> `rg -o "AC-[0-9]{2}" CAHIER_DES_CHARGES.md | sort -u | wc -l` = **16**) ·
> sections numérotées **vacantes ou désordonnées** (§ 14 et § 16 : cf. `A13`, `A9`).
> Le § 12, le § 13, le § 15 et l'ensemble des **133** exigences sont **intacts**.

---

## 2. Inventaire **détaillé** (anomalie → extrait réel → correction → risque)

### 2.1 `A1` — « Rappel des 14 critères de recette »

- **État** : `CAHIER_DES_CHARGES.md:1543` → `**Rappel des 14 critères de recette**`
- **Mesure** : le tableau du § 15 (`:1545`-`:1563`) porte **17** lignes dont **16**
  identifiants distincts (`AC-01`→`AC-16`) ; `CRITERES_ACCEPTATION.md` porte **16**
  lignes `| **AC-xx** |` (`rg -c "^\| \*\*AC-[0-9]+\*\* \|"` = **16**) ;
  le CDC lui-même écrit « **16** critères » en `:1538` (chapeau du § 15) et en `:1740`
  (livrable `6.2`).
- **Correction** : `14` → `16`.
- **Risque** : **nul** — rappel de compteur, ni exigence ni identifiant touché.

### 2.2 `A2` — livrable `6.9` : « 14/14 »

- **État** : `CAHIER_DES_CHARGES.md:1747` → `| 6.9 | Sign-off de la recette | \`CRITERES_ACCEPTATION.md\` §5 | 14/14 |`
- **Mesure** : la recette porte **16** critères (`AC-01`→`AC-16`) ; l'état réel est
  **14 ✅ · 2 ⚠️ · 0 ❌** (`CRITERES_ACCEPTATION.md:317`, `:330`) ; le **point de
  validation P6** du CDC (`:1750`) exige « Les **16** critères `AC-01` → `AC-16`
  sont cochés ✅ ».
- **Correction** : `14/14` → **`16/16`** (la cible du sign-off, alignée sur le point de
  validation P6 et sur le § 15). **Point à valider `Q-5`** : la valeur *factuelle* du
  jour serait `14/16` — mais le livrable `6.9` décrit une **cible**, pas un état.
- **Risque** : **nul** — aucun seuil bloquant n'est modifié ; le **seuil** de recette
  (`CRITERES_ACCEPTATION.md` § 1 : « un seul critère non validé bloque la livraison »)
  reste **inchangé** et **plus exigeant** que `14/14`.

### 2.3 `A3` — « la matrice de couverture des 120 exigences »

- **État** : `CAHIER_DES_CHARGES.md:1567` → `> 120 exigences** ci-dessous : une exigence non couverte par \`AC-xx\` doit être vérifiée`
- **Mesure** : `npm run quality:coverage` → « CDC (§16.9) : **133** exigences » ·
  « §16.9 détail : **133** exigences énumérées par phase » · `docs/COUVERTURE.md` :
  « **133** lignes, **133** exigences distinctes ».
- **Correction** : `120` → **`133`**.
- **Risque** : **nul** — le **129** historique (`:1290`, « la somme des totaux par
  famille (**120**) ») est **conservé** : c'est la trace de l'amendement `v2.27`.

### 2.4 `A4` — doublon `AC-15` : **quelle ligne conserver ?**

| | `:1561` | `:1563` |
| :--- | :--- | :--- |
| libellé | « Gestion des utilisateurs / employés **complète et tracée** (création, rôle, désactivation, PIN, mot de passe) » | « Gestion des utilisateurs / employés : création, rôle, désactivation, PIN et mot de passe **tracés dans `AuditLog`** » |
| `CRITERES_ACCEPTATION.md:75` | **mot pour mot identique** ✔ | absente |

- **Verdict** : **conserver `:1561`**, **supprimer `:1563`**.
- **Justification** (3 motifs, tous vérifiés) : ① `:1561` est **mot pour mot** la
  ligne `AC-15` de `CRITERES_ACCEPTATION.md:75` — les deux fichiers du contrat de
  recette doivent porter le **même** libellé ; ② `:1561` est **antérieur** dans le
  tableau (`AC-15` → `AC-16` → `AC-15` devient `AC-15` → `AC-16` **trié**), donc sa
  suppression **restaure l'ordre croissant** des identifiants ; ③ `:1563` n'apporte
  aucune information absente de `:1561` (elle ne précise que la destination de la
  trace, déjà couverte par le mot « tracée »).
- **Risque** : **nul** — **16** `AC` conservés, **16** identifiants distincts, **0**
  doublon ; **aucun** verdict de critère n'est touché (`AC-15` reste `✅ Validé`).

### 2.5 `A5` / `A6` — versions de schéma périmées

- `A5` : `CAHIER_DES_CHARGES.md:137` (sommaire) → `12. Schéma de base de données complet (Prisma v2.5)` → **`v2.14`**
  (le § 12 s'intitule `SCHÉMA DE BASE DE DONNÉES (PRISMA v2.14)` en `:510`).
- `A6` : `CAHIER_DES_CHARGES.md:1602` (livrable `1.2`) → `| 1.2 | Schéma Prisma **v2.2** + migration initiale + seed \`§14\` | \`§12\` | \`prisma validate\` = 0 erreur |` → **`v2.14`**.
- **Mesure du risque** : `rg -n "Prisma \*?\*?v2\.[0-9]+|PRISMA v2\.[0-9]+"` → **2**
  occurrences périmées (`v2.5`, `v2.2`) contre **1** exacte (`PRISMA v2.14`) ; les
  **autres** mentions de version de schéma dans le CDC sont **historiques**
  (« schéma Prisma porté à **v2.4** », « **v2.5** », « **v2.14** »…) et sont
  **conservées**. Le **schéma n'est pas touché** : `prisma/schema.prisma` reste
  verbatim (§ 12, `Prisma v2.14`, `AuditLog` append-only) — `npx prisma validate` → valide.

### 2.6 `A7` — « PHASES 1 → 6 » : **3** occurrences, pas 2

| `fichier:ligne` | Extrait | Traitement |
| :--- | :--- | :--- |
| `CAHIER_DES_CHARGES.md:141` | `16. Feuille de route de développement (PHASES 1 → 6)` | hunk `H5` → `(PHASES 1 → 9)` |
| `CAHIER_DES_CHARGES.md:1572` | `## 1️⃣6️⃣ FEUILLE DE ROUTE DE DÉVELOPPEMENT (PHASES 1 → 6)` | hunk `H9` → `(PHASES 1 → 9)` |
| `CAHIER_DES_CHARGES.md:1827` | `> Suis strictement les **PHASES 1 à 6** de la feuille de route (\`§16\`). À la fin de chaque` | hunk `H17` → `**PHASES 1 à 9**` |
| `MASTER_PROMPT.md:26` | `EXÉCUTION : Suis strictement les PHASES 1 à 6 de la feuille de route` | hunk `MP2` → `PHASES 1 à 9` |

- **Justification du « 9 »** : `PLAN.md:3` — « **56 sous-lots** répartis sur **9
  phases** » ; `PLAN.md:5`, `:7`, `:12` — phases **9**, **8** et **7** ouvertes sur
  mandat du chef de projet ; `PLAN.md:41` — « **56** (48 + 8 en phase 9) ».
- **Risque** : **nul** — `§ 16.1` (règles de conduite) et `§ 16.2` (vue d'ensemble)
  ne portent aucune borne de phase ; **0** renvoi vers la mention « PHASES 1 à 6 ».
  La ligne `:1827` est l'**externalisation** du § 17 dans `MASTER_PROMPT.md` : les
  **deux** occurrences sont modifiées **ensemble** (comme la pile en `P9.2`).

### 2.7 `A8` — les phases 7, 8 et 9 sont **absentes** du § 16

- **Constat** : le § 16 (`CAHIER_DES_CHARGES.md:1572`-`:1803`) décrit les phases **1**
  à **6** (`16.3` → `16.8`) ; `rg -n "P[789]\.[0-9]" CAHIER_DES_CHARGES.md` → **0**
  occurrence dans le § 16 (les **2** seules occurrences du fichier sont dans
  l'historique, `:53` et `:54`).
- **Contradiction interne** : le CDC nomme lui-même « phase 7 — « Durcissement métier
  & ergonomie de terrain » » (`:53`) et « phase 8 — « Fiabilisation & closure » »
  (`:54`), et « phase 9 » est le **phase en cours** (`P9.2` validé le 18/12/2026).
- **Correction** : hunks `H11` (3 lignes dans la vue d'ensemble § 16.2) + `H15`
  (nouveau § 16.10) — forme exacte § 3.1, `H15`.
- **Risque** : **maîtrisé et vérifié** — le garde-fou `npm run quality:coverage`
  extrait l'**univers** des exigences du **CDC entier** (`collectIds`) et l'exige
  **couvert** dans `docs/COUVERTURE.md` : **toute** mention d'identifiant
  `RG-/FCT-/NFR-/UI-/I18N-/SEC-/CTX-` ajoutée au § 16.10 deviendrait une exigence à
  couvrir. Le § 16.10 proposé **ne cite donc aucun identifiant d'exigence** (il ne cite
  que `AC-01`→`AC-16`, hors familles contrôlées) → l'univers reste à **133**.

### 2.8 `A9` — désordre `16.11` / `16.9` et le `16.10` vacant

- **État mesuré** : `### 16.11.` à la **ligne 1757**, `### 16.9.` à la **ligne 1777**
  → `16.11` est **physiquement avant** `16.9` ; `16.10` **n'existe pas** (§ 16 :
  `16.1`…`16.8`, `16.11`, `16.9`).
- **Renvois mesurés dans tout le dépôt** :

| Renvoi | Occurrences | Conséquence |
| :--- | ---: | :--- |
| `§ 16.11` | **116** | **renumérotation interdite** — elle casserait **116** renvois (dont `src/server/auth/permissions.ts:50`, qui se dit « le **miroir exact** du §16.11 du CDC ») |
| `§ 16.9` | **36** | **renumérotation interdite** |
| `§ 16.10` | **0** | **emplacement libre** — c'est le seul numéro qui peut être的新型sans casser aucun renvoi |
| `§ 4.1` | **93** | intact (aucun hunk de ce lot ne touche le § 4) |
| `§ 12` | **155** | intact (aucun changement de schéma) |

- **Traitement retenu (sans renumérotation)** : **déplacer** le bloc `16.11`
  **physiquement** après le bloc `16.9` (le **numéro** `16.11` est **conservé**) et
  combler le `16.10` vacant par la nouvelle sous-section des phases 7 → 9.
  Ordre final : `16.1` … `16.8` · `16.9` (matrice) · **`16.10` (phases 7 → 9)** ·
  `16.11` (rattachement route → permission) → § 17. **Strictement croissant**, **0**
  renvoi cassé. → hunk `H14` + `H15`.

### 2.9 `A10` — les renvois « § 2 » visant la pile : **reliquats hors CDC**

- **CDC : `0` occurrence** de « § 2 » (`rg -n "§ ?2\b" CAHIER_DES_CHARGES.md` → vide).
- **Dépôt — relevé exhaustif** (le § 2 est le **glossaire** ; la pile imposée est au **§ 4**) :

| `fichier:ligne` | Extrait | Dépôt | Suite |
| :--- | :--- | :--- | :--- |
| `PLAN.md:258` | « sortie de la pile imposée par le CDC § 2 : React 19 … » | architecte | **hunk proposé `PL2a`** (dépôt de l'architecte) |
| `PLAN.md:342` | « ① **la pile du CDC § 2 change** ⇒ … » | architecte | **hunk proposé `PL2b`** |
| `next.config.mjs:223` | « imposée par le CDC § 2 et **planifiée après le sign-off** » | `p1-socle` | **consigné** (§ 6) — code, hors périmètre |
| `SUIVI.md:338` | « la pile **imposée** par le CDC § 2 (`next@14+`) » | architecte | **conservé** — journal daté (trace du 18/12/2026) |
| `docs/QUALITE.md:1027`-`:1028` | « le CDC impose la pile « Next.js 14 App Router » (§ 2 de la pile imposée …) » | `p6-recette` | **consigné** (§ 6) — passe `docs/**` bornée |
| `docs/MIGRATION_NEXT_16.md:40`, `:494`, `:518`, `:541`, `:670` | « le § 2 impose `next@14` + React 18 » | `p6-recette` | **consigné** (§ 6) — dossier **daté** du 12/12/2026 |

- **Verdict** : l'anomalie **existe** mais **hors du CDC**. Correction **propre au CDC** :
  **aucune**. Deux hunks `PLAN.md` sont **proposés** (le plan est la source de la
  numérotation des phases que le § 16.10 reprend).

---

## 3. Liste **définitive** des hunks

> **Règle d'application** : chaque hunk est appliqué par **ancre** (chaîne **unique**,
> vérifiée par `rg -cF` = **1**, ou `rg -U -cF` = **1** pour les blocs) — **jamais** par
> numéro de ligne. Les numéros de ligne indiqués sont ceux du fichier **avant**
> application (état `v2.30`).
>
> **Ordre** : `H1`→`H3` (version + historique) · `H4`→`H13` (compteurs, roadmap) ·
> `H14`→`H15` (déplacement `16.11` + `§ 16.10`) · `H16`→`H20` (renvois de version,
> annexe, § 14) · `MP1`/`MP2` · `CA1` · `AG1` · `PL1`/`PL2a`/`PL2b` · `VD1`/`VD2`.
> L'ordre est **indifférent** (ancres uniques, aucune occurrence imbriquée) — à
> l'exception de `H14`/`H15`, qui doivent être appliqués **ensemble** (voir `H14`).

### 3.1 Hunks dans `CAHIER_DES_CHARGES.md`

---

#### **H1** — Titre du document — ligne **1**

- **Ancre** : `# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.30 CONSOLIDÉE & COMPLÈTE` (`rg -cF` = **1**)

**Avant**
```
# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.30 CONSOLIDÉE & COMPLÈTE
```
**Après**
```
# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.31 CONSOLIDÉE & COMPLÈTE
```

**Justification** — première identification de version du document ; doit
correspondre à la ligne « Version » (`H2`), à la « Règle de sources » du § 17
(`H16`) et à l'annexe (`H18`). Le bump est **justifié** : voir § 5.2.

**Contrôle de non-régression** — ne touche **ni** un identifiant d'exigence, **ni** un
compteur, **ni** un renvoi de section ; les **3** occurrences de `2.29`/`v2.29` qui
sont des **citations historiques** (`:54`, `:286`, `:382`, `:386`) sont **intactes**.

---

#### **H2** — Métadonnée « Version » — ligne **11**

- **Ancre** : `| **Version** | **2.30** — Consolidée, Complète & Valide |` (`rg -cF` = **1**)

**Avant**
```
| **Version** | **2.30** — Consolidée, Complète & Valide |
```
**Après**
```
| **Version** | **2.31** — Consolidée, Complète & Valide |
```

**Justification** — cf. `H1`. (Rappel du précédent `P9.2` : la « ligne Version » est la
**11**, pas la **13** — la **13** est la ligne « Usage ».)

**Contrôle de non-régression** — **0** renvoi cassé : les renvois de version sont
traités **ensemble** par `H16`, `H18`, `MP1`, `CA1`, `AG1`, `PL1`.

---

#### **H3** — En-tête de l'« Historique des révisions » — lignes **19**-**20** — 🕳 **NOUVEAU** (`A15`)

- **Ancre** : `| Version | Date | Nature | Détail |` (`rg -cF` = **1**) — suivi de
  `| :--- | :--- | :--- | :--- |`

**Avant**
```
| Version | Date | Nature | Détail |
| :--- | :--- | :--- | :--- |
```
**Après**
```
| Version | Date | Nature | Détail | Exigences / renvois | Impact |
| :--- | :--- | :--- | :--- | :--- | :--- |
```

**Justification** — le tableau déclare **4** colonnes alors que **les lignes depuis
`v2.4` en portent 6** (les lignes `2.0`→`2.3` en portent 4) : le rendu Markdown
**tronque** les colonnes « Exigences / renvois » et « Impact » des **24** dernières
lignes d'historique. Le tableau est le **journal** du document : ses colonnes doivent
être **déclarées**.

**Contrôle de non-régression** — **aucune** cellule de donnée n'est modifiée : le
**contenu** de l'historique est **strictement identique** ; les lignes `2.0`→`2.3`
comportent **2** cellules vides (rendu Markdown : cellule vide, ce qui est le
comportement attendu). **0** renvoi cassé (`rg "Historique des révisions"` : aucune
occurrence normative hors CDC).

---

#### **H4** — Sommaire, entrée **12** — ligne **137** — `A5`

- **Ancre** : `12. Schéma de base de données complet (Prisma v2.5)` (`rg -cF` = **1**)

**Avant**
```
12. Schéma de base de données complet (Prisma v2.5)
```
**Après**
```
12. Schéma de base de données complet (Prisma v2.14)
```

**Justification** — le sommaire doit refléter le § 12 (`SCHÉMA DE BASE DE DONNÉES
(PRISMA v2.14)`, `:510`). `v2.5` est **périmé depuis `v2.6`**.

**Contrôle de non-régression** — **0** renvoi cassé ; **aucun** changement de schéma ;
le **schéma** (§ 12) est **intact** (`Prisma v2.14`, `AuditLog` append-only).

---

#### **H5** — Sommaire, entrée **16** — ligne **141** — `A7`

- **Ancre** : `16. Feuille de route de développement (PHASES 1 → 6)` (`rg -cF` = **1**)

**Avant**
```
16. Feuille de route de développement (PHASES 1 → 6)
```
**Après**
```
16. Feuille de route de développement (PHASES 1 → 9)
```

**Justification** — cf. `A7` (le projet est en **phase 9** ; `PLAN.md:3` : « **56
sous-lots** répartis sur **9 phases** »). Les phases 7 → 9 sont **consignées** au
nouveau § 16.10 (`H15`).

**Contrôle de non-régression** — **0** renvoi cassé ; le sommaire ne liste que les
**17** sections de premier niveau → l'ajout du § 16.10 **ne crée aucun** renvoi
orphelin (mêmes conclusions que `Q-7` en `P9.2`).

---

#### **H6** — § 15, « Rappel des 14 critères de recette » — ligne **1543** — `A1`

- **Ancre** : `**Rappel des 14 critères de recette**` (`rg -cF` = **1**)

**Avant**
```
**Rappel des 14 critères de recette**
```
**Après**
```
**Rappel des 16 critères de recette**
```

**Justification** — le tableau compte **16** critères (`AC-01`→`AC-16`) ; le CDC
l'écrit lui-même « **16** critères » en `:1538`.

**Contrôle de non-régression** — rappel de compteur : **ni** exigence, **ni** verdict
d'AC touché ; le **seuil** de recette reste inchangé.

---

#### **H7** — § 15, **doublon** `AC-15` — ligne **1563** — `A4` — **SUPPRESSION**

- **Ancre** : `| \`AC-15\` | Gestion des utilisateurs / employés : création, rôle, désactivation, PIN et mot de passe tracés dans \`AuditLog\` | Sécurité |` (`rg -cF` = **1**)

**Avant**
```
| `AC-15` | Gestion des utilisateurs / employés complète et tracée (création, rôle, désactivation, PIN, mot de passe) | Sécurité |
| `AC-16` | Permissions de rôle configurables : ajout/retrait par l'ADMIN, appliqués par le middleware, tracés | Sécurité |
| `AC-15` | Gestion des utilisateurs / employés : création, rôle, désactivation, PIN et mot de passe tracés dans `AuditLog` | Sécurité |
```
**Après**
```
| `AC-15` | Gestion des utilisateurs / employés complète et tracée (création, rôle, désactivation, PIN, mot de passe) | Sécurité |
| `AC-16` | Permissions de rôle configurables : ajout/retrait par l'ADMIN, appliqués par le middleware, tracés | Sécurité |
```

**Justification** — voir § 2.4 : **`:1561`** est **mot pour mot** la ligne `AC-15` de
`CRITERES_ACCEPTATION.md:75` (le libellé du critère **doit** être identique dans les
deux fichiers) ; sa suppression **restaure l'ordre croissant** des identifiants.

**Contrôle de non-régression** — **16** `AC` conservés, **16** identifiants distincts,
**0** doublon ; **aucun** verdict de critère modifié ; le tableau passe de **17** à
**16** lignes, conformément à « ces **16** critères » (`:1538`, `:1565`).
*Note de vérification* : ce hunk est une **suppression** — le bloc « après » est un
**état** (les deux lignes `AC-15`/`AC-16` **déjà voisines** dans le tableau après
suppression de la ligne dupliquée), et non une chaîne absente du fichier ; la
**ligne à supprimer** est, elle, **unique** (`rg -cF` = **1**).

---

#### **H8** — § 15, « la matrice de couverture des 120 exigences » — ligne **1567** — `A3`

- **Ancre** : `> 120 exigences** ci-dessous` (`rg -cF` = **1**)

**Avant**
```
> 120 exigences** ci-dessous : une exigence non couverte par `AC-xx` doit être vérifiée
```
**Après**
```
> 133 exigences** ci-dessous : une exigence non couverte par `AC-xx` doit être vérifiée
```

**Justification** — le § 16.9 en énumère **133** (`npm run quality:coverage` → « CDC
(§16.9) : **133** exigences »).

**Contrôle de non-régression** — le compteur global des **133** exigences est
**inchangé** ; la mention **historique** « la somme des totaux par famille (**120**) »
(`:1290`, amendement `v2.27`) est **conservée**.

---

#### **H9** — Titre du § 16 — ligne **1572** — `A7`

- **Ancre** : `## 1️⃣6️⃣ FEUILLE DE ROUTE DE DÉVELOPPEMENT (PHASES 1 → 6)` (`rg -cF` = **1**)

**Avant**
```
## 1️⃣6️⃣ FEUILLE DE ROUTE DE DÉVELOPPEMENT (PHASES 1 → 6)
```
**Après**
```
## 1️⃣6️⃣ FEUILLE DE ROUTE DE DÉVELOPPEMENT (PHASES 1 → 9)
```

**Justification** — cf. `A7`.

**Contrôle de non-régression** — le **numéro** de la section (`16`) et son **titre**
court sont **inchangés** ; seuls les § 16.1 → 16.11 (numéros **conservés**) sont en
cause.

---

#### **H10** — § 16.2, compteur de la phase **1** — ligne **1588** — 🕳 **NOUVEAU** (`A12`)

- **Ancre** : `| **1** | Socle technique & fondations | Module 1 | 37 |` (`rg -cF` = **1**)

**Avant**
```
| **1** | Socle technique & fondations | Module 1 | 37 |
```
**Après**
```
| **1** | Socle technique & fondations | Module 1 | 32 |
```

**Justification** — le § 16.9 (`:1789`) porte `P1` = **32**, et l'amendement `v2.27`
l'a **déjà** rectifié (« total par phase `P1` **37 → 32** », `:1290`) : la **vue
d'ensemble** avait été **oubliée**. Avec `37`, la somme du tableau vaut **138 ≠ 133**.

**Contrôle de non-régression** — la somme du tableau redevient
**32 + 19 + 50 + 22 + 10 = 133** ✔ ; **aucun** identifiant d'exigence touché.

---

#### **H11** — § 16.2, **ajout des phases 7 → 9** — insertion **après** la ligne **1593** — `A8`

- **Ancre** (ligne d'insertion, **unique**) :
  `| **6** | Recette, durcissement & livraison | Transverse | 133 (revue complète) |` (`rg -cF` = **1**)

**Avant** (lignes **1593**-**1595**, pour repère)
```
| **6** | Recette, durcissement & livraison | Transverse | 133 (revue complète) |

### 16.3. PHASE 1 — Socle technique & fondations
```
**Après** — **3 lignes insérées** entre la ligne `| **6** | … |` et le séparateur `---` implicite
```
| **6** | Recette, durcissement & livraison | Transverse | 133 (revue complète) |
| **7** | Durcissement métier & ergonomie de terrain (réserves de recette) | Transverse | 0 (corrections transverses) |
| **8** | Fiabilisation & closure | Transverse | 0 (corrections transverses) |
| **9** | Migration `next` 16.x | Transverse | 0 (pile imposée — revalidation) |

> **Phases 7 → 9** : ouvertes **après** la livraison des phases 1 → 6, **sur mandat
> explicite du chef de projet** (30/11/2026 · 03/12/2026 · 12/12/2026) — voir
> **§ 16.10**. Elles ne créent **aucune** exigence nouvelle : le compteur global
> reste à **133** exigences et **16** critères `AC`.

### 16.3. PHASE 1 — Socle technique & fondations
```

**Justification** — `A8` : le § 16 doit porter les **9** phases du plan d'exécution
(`PLAN.md:3` — « **56 sous-lots** répartis sur **9 phases** »). La colonne
« Exigences livrées » porte **0** pour les phases 7 → 9 : elles **n'ont créé aucune
exigence** (elles ont *complété* des exigences existantes par des amendements
documentaires) — c'est la **forme exacte** demandée par le brief : la distinction
« exigences livrées » / « exigences nouvelles » est **explicite**.

**Contrôle de non-régression** — **aucun** identifiant d'exigence n'est introduit
(la colonne « Modules FCT » vaut `Transverse`, comme la phase 6) → l'univers de
`quality:coverage` reste à **133** ; la somme du tableau reste **133** (les phases
7 → 9 portent **0**) ; **0** renvoi cassé (la § 16.2 n'est citée que **1** fois dans
le dépôt : `PLAN.md` — `rg "§ ?16\.2"` = **1**).

---

#### **H12** — § 16.3, livrable **1.2** — ligne **1602** — `A6`

- **Ancre** : `| 1.2 | Schéma Prisma **v2.2** + migration initiale + seed \`§14\` | \`§12\` | \`prisma validate\` = 0 erreur |` (`rg -cF` = **1**)

**Avant**
```
| 1.2 | Schéma Prisma **v2.2** + migration initiale + seed `§14` | `§12` | `prisma validate` = 0 erreur |
```
**Après**
```
| 1.2 | Schéma Prisma **v2.14** + migration initiale + seed `§14` | `§12` | `prisma validate` = 0 erreur |
```

**Justification** — `A6` : le § 12 est en **Prisma v2.14** ; `v2.2` est périmé
depuis `v2.3`.

**Contrôle de non-régression** — **aucun** changement de schéma ; la numérotation
des livrables `1.1`…`1.12` est **inchangée** ; le renvoi `§12` (ligne **1592** du
CDC : **155** renvois dans le dépôt) reste **valide**.

---

#### **H13** — § 16.8, livrable **6.9** — ligne **1747** — `A2`

- **Ancre** : `| 6.9 | Sign-off de la recette | \`CRITERES_ACCEPTATION.md\` §5 | 14/14 |` (`rg -cF` = **1**)

**Avant**
```
| 6.9 | Sign-off de la recette | `CRITERES_ACCEPTATION.md` §5 | 14/14 |
```
**Après**
```
| 6.9 | Sign-off de la recette | `CRITERES_ACCEPTATION.md` §5 | 16/16 |
```

**Justification** — `A2` : le sign-off porte sur les **16** critères `AC-01` →
`AC-16` (le point de validation P6, `:1750`, l'exige). **Point à valider `Q-5`** :
`16/16` = la **cible** ; `14/16` = l'**état** du jour (`CRITERES_ACCEPTATION.md:317`).

**Contrôle de non-régression** — **aucun** seuil bloquant modifié : la règle de
`CRITERES_ACCEPTATION.md` § 1 (« un seul critère non validé bloque la livraison »)
reste **inchangée** et **plus exigeante** que `14/14`.

---

#### **H14** — § 16.11 : **déplacement physique** du bloc, **numéro conservé** — `A9`

- **Ancre** (bloc déplacé, **unique** — `rg -U -cF` = **1**) : le bloc `### 16.11. …`
  (ligne **1757**) **jusqu'à** sa ligne vide finale (**1776**).
- **Ancre** (destination, **unique**) : `> **Note de comptage (CDC v2.27).**` (ligne **1801**).

**Avant** — l'ordre physique est `16.8` (`:1733`) · **`16.11`** (`:1757`) · `16.9` (`:1777`) :
```
### 16.11. Rattachement structurel route → permission requise

> Ce rattachement est **structurel** : il décrit **quelle permission** chaque route exige. Ce que
> l'`ADMIN` modifie (`FCT-115`), c'est **quelles permissions chaque rôle possède** — jamais
> le rattachement lui-même.

| Route | Permission requise | Exigence d'origine |
| :--- | :--- | :--- |
| `/pos` | `checkout` | `FCT-105` (tous les rôles) |
| `/debts` | `debts` | `FCT-105` (tous les rôles) |
| `/admin/*` | `management` | `FCT-105` (Admin/Manager) |
| `/analytics` | `reports` | `FCT-105` (Admin/Manager) |
| `/inventory` | `stock` | `FCT-105` (Admin/Manager) |
| `/suppliers` | `purchases` | `FCT-105` (Admin/Manager) |
| `/pos/shift` | `cashClose` | `FCT-201`…`FCT-203`, `RG-020`, `RG-021` (CDC v2.8) |
| `/reports/shifts` | `reports` | `FCT-204`, `FCT-205`, `§13.3` (CDC v2.8) |
| `/pos/refunds` | `checkout` | `FCT-408` (CDC v2.19) |
| `/customers` | `debts` | `FCT-701`, `FCT-703` (CDC v2.20) |
| `/admin/settings` | `settings` | `FCT-702` (CDC v2.20) |

### 16.9. Matrice de couverture des 133 exigences par phase
```
**Après** — le bloc `16.11` est **déplacé** **après** le bloc `16.9` (le **numéro**
`16.11` est **conservé**, **seule** sa position change) :
```
### 16.9. Matrice de couverture des 133 exigences par phase
… (bloc 16.9 inchangé) …

> **Note de comptage (CDC v2.27).** …

### 16.11. Rattachement structurel route → permission requise

> Ce rattachement est **structurel** : il décrit **quelle permission** chaque route exige. Ce que
> l'`ADMIN` modifie (`FCT-115`), c'est **quelles permissions chaque rôle possède** — jamais
> le rattachement lui-même.

| Route | Permission requise | Exigence d'origine |
| :--- | :--- | :--- |
… (les 11 lignes, inchangées) …

---
```

**Justification** — `A9` : `§ 16.11` porte **116** renvois dans le dépôt (dont
`src/server/auth/permissions.ts:50` : « le **miroir exact** du §16.11 du CDC ») et
`§ 16.9` en porte **36** : **aucune renumérotation n'est possible**. Le **seul**
remède non destructif est le **déplacement physique** : le désordre `16.11` → `16.9`
disparaît, le `16.10` vacant est comblé par `H15`, et la numérotation du § 16 devient
**strictement croissante** (`16.1` → `16.11`).

**Contrôle de non-régression** — ① **0 renvoi cassé** : les renvois portent sur le
**numéro** `16.11`, pas sur la position ; ② **aucun** mot positionnel (« ci-dessus »,
« ci-dessous ») n'existe dans le § 16 (`sed -n '1733,1804p' | rg "ci-dessus|ci-dessous"` → **0**) ;
③ le garde-fou `quality:coverage` est **insensible** au déplacement : sa fenêtre de
parsing est `cdc.indexOf("### 16.9.")` → `cdc.indexOf("\n## ", start)` ; les lignes du
tableau `16.11` ne correspondent pas au motif de ligne de phase
`^\|\s*\*\*(P\d)\*\*\s*\|` → **0** identifiant extrait de ce bloc ; ④ **à vérifier après
application** : `npm run quality:coverage` doit rester à « **133** exigences » et
« **133** exigences énumérées par phase ».

---

#### **H15** — Nouveau **§ 16.10** « PHASES 7 → 9 » — insertion **après** la ligne **1802** — `A8`

- **Ancre** (bloc d'insertion, **unique**) : `> **Note de comptage (CDC v2.27).**` (ligne **1801**) —
  l'insertion se fait **après** cette ligne (et sa ligne vide), **avant** le `---` qui
  précède le § 17. En pratique : le § 16.10 est inséré **entre** la fin du § 16.9 et
  le bloc `16.11` déplacé par `H14`.

**Après** — **bloc inséré**
```
### 16.10. PHASES 7 → 9 — correction, fiabilisation et migration (ouvertes sur mandat)

> Ces trois phases ont été ouvertes **après** la livraison des phases 1 → 6, **sur mandat
> explicite du chef de projet** (30/11/2026 · 03/12/2026 · 12/12/2026). Elles ne créent
> **aucune fonctionnalité** et **aucune** exigence : elles ferment des **réserves de
> recette**, fiabilisent la livraison, puis changent la **pile imposée** et revalident
> l'ensemble. Le plan d'exécution détaillé — sous-lots, agents, dépendances, gates — est
> tenu par `PLAN.md` ; le présent § 16 en fixe le **périmètre contractuel**.

| Phase | Intitulé | Ouverture | Nature | Sous-lots | Exigences nouvelles |
| :--- | :--- | :--- | :--- | ---: | ---: |
| **7** | Durcissement métier & ergonomie de terrain | 30/11/2026 | fermeture des réserves de recette | 5 | **0** |
| **8** | Fiabilisation & closure | 03/12/2026 | fiabilisation, traçabilité, dossier de décision | 5 | **0** |
| **9** | Migration `next` 16.x | 12/12/2026 | changement de la pile imposée + revalidation | 8 | **0** |

**Ce que ces phases ne changent pas** — la matrice de couverture du § 16.9 reste la
**source** de la couverture : le compteur global est **inchangé** (**133** exigences ·
**16** critères `AC-01` → `AC-16`), le schéma du § 12 reste en **Prisma v2.14** et
`AuditLog` reste **append-only**, et les **points de validation** des phases 1 → 6
(§ 16.1) restent **applicables**. Les amendements du CDC produits par ces phases
(corrections de compteurs, traçabilité, règles normatives) sont consignés dans
l'**historique des révisions** : ils **complètent** des exigences existantes, ils n'en
créent **aucune**.

**Gates** — chaque phase est close par sa **gate** : `P7` **5/5** · `P8` **5/5** (la
signature humaine du dossier de sign-off **reste à faire**) · `P9` **en cours**. Aucune
phase n'est engagée sans validation humaine explicite (§ 16.1, règle 1).
```

**Justification — forme exacte, et pourquoi ce numéro** — ① **le `16.10` est le seul
emplacement possible** : `§ 16.11` porte **116** renvois et `§ 16.9` **36** → toute
sous-section placée **entre** les deux exigerait de **renuméroter** l'un d'eux
(**proscrit**) ; le `16.10`, **vacant** et cité **0** fois dans le dépôt, est
l'emplacement **non cassant** ; ② **une seule sous-section** plutôt que trois
(`16.10` phase 7, `16.11` phase 8, `16.12` phase 9) : cette dernière forme
**intercalerait** le tableau de rattachement route → permission (`16.11`) **entre** deux
phases, et imposerait une numérotation non continue ; ③ **un tableau de synthèse**
plutôt que des tableaux de livrables : les phases 7 → 9 sont des phases
**d'amendement** (correction, fiabilisation, migration) — leurs livrables sont
détaillés dans `PLAN.md`, et les dupliquer créerait une **seconde source** vouée à
diverger ; le CDC reste le **contrat du périmètre**, `PLAN.md` le **plan d'exécution** ;
④ **placement** : entre le § 16.9 (matrice de couverture, **intacte**) et le § 16.11
(déplacé par `H14`) → ordre final **strictement croissant**.

**Contrôle de non-régression** — ① **0 identifiant d'exigence** introduit (le bloc ne
cite que `AC-01` → `AC-16`, hors des familles contrôlées par `quality:coverage`) →
l'univers reste à **133** ; ② le motif de parsing des lignes de phase du garde-fou est
`^\|\s*\*\*(P\d)\*\*\s*\|` : la colonne « Phase » de la table ci-dessus porte `**7**`,
`**8**`, `**9**` (sans lettre `P`) → **aucune** ligne n'est interprétée comme une
ligne de détail du § 16.9 ; ③ **aucun** renvoi existant n'est modifié ; ④ le § 16.9
(**:1777**-`:1801`) est **strictement inchangé** ; ⑤ **à vérifier après application** :
`npm run quality:coverage` → « **133** exigences » et « **133** exigences énumérées
par phase » ; `npm run quality:docs` → **0** anomalie (le CDC n'est pas analysé par ce
garde-fou : il ne contrôle que `docs/*.md` + `README.md`).

---

#### **H16** — § 17, « Règle de sources » — ligne **1822**

- **Ancre** : `> Le Cahier des Charges de Référence v2.30 fait FOI.` (`rg -cF` = **1**)

**Avant**
```
> Le Cahier des Charges de Référence v2.30 fait FOI. Chaque exigence y est identifiée
```
**Après**
```
> Le Cahier des Charges de Référence v2.31 fait FOI. Chaque exigence y est identifiée
```

**Justification** — le § 17 est le **contrat d'exécution** : il doit citer la version
**courante**. Renvoi **externalisé** dans `MASTER_PROMPT.md:5` → hunk `MP1` (**les
deux** doivent être modifiés **ensemble**).

**Contrôle de non-régression** — **0** renvoi cassé ; aucune exigence touchée.

---

#### **H17** — § 17, « Ordre d'exécution » — ligne **1827** — `A7`

- **Ancre** : `> Suis strictement les **PHASES 1 à 6** de la feuille de route (\`§16\`). À la fin de chaque` (`rg -cF` = **1**)

**Avant**
```
> Suis strictement les **PHASES 1 à 6** de la feuille de route (`§16`). À la fin de chaque
```
**Après**
```
> Suis strictement les **PHASES 1 à 9** de la feuille de route (`§16`). À la fin de chaque
```

**Justification** — `A7` : le plan comporte **9** phases ; les phases 7 → 9 sont
consignées au § 16.10 (`H15`). Renvoi **externalisé** dans `MASTER_PROMPT.md:26` →
hunk `MP2`.

**Contrôle de non-régression** — **0** renvoi cassé ; la règle « une phase à la fois »
(§ 16.1) reste **inchangée**.

---

#### **H18** — Annexe, version du CDC — ligne **1839**

- **Ancre** : `| \`CAHIER_DES_CHARGES.md\` | Le présent CDC — source de vérité contractuelle | v2.30 |` (`rg -cF` = **1**)

**Avant**
```
| `CAHIER_DES_CHARGES.md` | Le présent CDC — source de vérité contractuelle | v2.30 |
```
**Après**
```
| `CAHIER_DES_CHARGES.md` | Le présent CDC — source de vérité contractuelle | v2.31 |
```

**Justification** — l'annexe récapitule la **version** de chaque fichier contractuel ;
elle est **explicitement visée** par le précédent interne du CDC (`:89`, corrections
`v2.3` : « renvois actualisés dans `MASTER_PROMPT.md`, `CRITERES_ACCEPTATION.md` **et
l'annexe** »).

**Contrôle de non-régression** — **0** renvoi cassé ; le renvoi `docs/COUVERTURE.md:7`
(« v2.28 ») est **hors périmètre** → consigné § 6.

---

#### **H19** — Annexe, version de `CRITERES_ACCEPTATION.md` — ligne **1840** — 🕳 **NOUVEAU** (`A11`)

- **Ancre** : `| \`CRITERES_ACCEPTATION.md\` | 16 critères de recette, journal, sign-off | v1.2 — ☐ non validé |` (`rg -cF` = **1**)

**Avant**
```
| `CRITERES_ACCEPTATION.md` | 16 critères de recette, journal, sign-off | v1.2 — ☐ non validé |
```
**Après**
```
| `CRITERES_ACCEPTATION.md` | 16 critères de recette, journal, sign-off | v1.0 — ☐ non validé |
```

**Justification** — `A11` : le fichier se déclare `| **Version** | 1.0 |`
(`CRITERES_ACCEPTATION.md:7`) et **l'a toujours déclaré** (`git log -p --follow` → **1**
seule introduction de la ligne, en `1.0`). L'annexe annonce une version **qui n'a
jamais existé**.

**Contrôle de non-régression** — **0** renvoi cassé ; la mention « **16** critères de
recette » de la même ligne est **exacte** (elle est **conservée**) ; le statut « ☐ non
validé » est **exact** (`CRITERES_ACCEPTATION.md:8` — « ☐ En attente de recette »).
**Point à valider `Q-6`** : l'option inverse (porter la métadonnée du fichier à
`1.2`) impliquerait de modifier un **second** fichier contractuel — **non recommandé**
ici (le lot est borné au CDC).

---

#### **H20** — § 14, doublon `14.4` — **3 hunks groupés** — 🕳 **NOUVEAU** (`A13`)

> **Bloc de référence** — l'état courant du § 14 (ordre physique) :
> `14.1` (`:1342`) · `14.2` (`:1354`) · **`14.4` Matrice** (`:1370`) · **`14.3`
> Catégories** (`:1393`) · **`14.4` Fournisseurs** (`:1407`) · `14.5` Produits
> (`:1416`) · `14.6` Clients (`:1477`) · `14.7` Dépenses (`:1491`) · `14.8` Scénario
> (`:1502`) · `14.9` Exécution (`:1522`).
>
> **Contrainte mesurée** — `§14.4` est cité **74** fois dans le dépôt ; **72** de ces
> occurrences visent la **matrice de permissions**, **2** visent les **fournisseurs**
> (`scripts/verify-db.ts:82` et `:169`). Le numéro `14.4` **ne peut donc pas** être
> réattribué à un autre contenu sans casser des renvois.
>
> **Traitement retenu — 3 hunks, 0 renvoi cassé** :
> **`H20a`** — le bloc **Catégories** (`:1393`-`:1406`) est **déplacé** **avant** le bloc
> **Matrice** (la numérotation `14.3` est **conservée**) ;
> **`H20b`** — le bloc **Fournisseurs** (`:1407`-`:1415`) est **renuméroté** `14.4` →
> **`14.10`** (numéro **libre**, cité **0** fois dans le dépôt) et **déplacé** en **fin**
> de § 14 (après le § 14.9) ;
> **`H20c`** — les **2** libellés de `scripts/verify-db.ts` (`VD1`, `VD2`) qui visaient
> « § 14.4 » pour les **fournisseurs** sont recalés sur `§ 14.10` (dépôt de
> l'architecte).
>
> **État final** : `14.1` · `14.2` · `14.3` Catégories · `14.4` Matrice · `14.5`
> Produits · `14.6` Clients · `14.7` Dépenses · `14.8` Scénario · `14.9` Exécution ·
> **`14.10` Fournisseurs** → **strictement croissant**, **un seul** `14.4`, **0**
> renvoi cassé.

##### **H20a** — déplacement du bloc « Catégories »

- **Ancre** (bloc déplacé, **unique** — `rg -U -cF` = **1**) :
  `### 14.3. Catégories (5)\n\n| \`nameFr\` | \`nameEn\` | Emoji | Couleur | Rôle |`
- **Ancre** (destination, **unique**) : `### 14.4. Matrice de permissions par défaut (rôle → permission)`

**Avant** (ordre courant)
```
### 14.4. Matrice de permissions par défaut (rôle → permission)
… (bloc 14.4 Matrice : 22 lignes) …

### 14.3. Catégories (5)

| `nameFr` | `nameEn` | Emoji | Couleur | Rôle |
| :--- | :--- | :---: | :--- | :--- |
| Boulangerie | Bakery | 🥖 | `#F59E0B` (Ambre) | Frais de boulangerie |
| Frais | Fresh Dairy | 🥛 | `#10B981` (Émeraude clair) | Chaîne du froid |
| Épicerie | Grocery | 🌾 | `#059669` (Vert Émeraude) | Sec, base de l'épicerie |
| Boissons | Beverages | 🍾 | `#FBBF24` (Ambre clair) | Liquides, sucreries |
| Ménage | Household | 🧴 | `#1E293B` (Ardoise OLED) | Hygiène, entretien |

> Les couleurs de catégorie restent dans la famille de palette définie par `UI-03`
> (Vert Émeraude `#059669`, Ambre `#F59E0B`, Noir OLED `#09090B`) — le Noir OLED `#09090B` est
> réservé au Mode ENEO Outage et ne doit pas être utilisé comme couleur de catégorie.

### 14.4. Fournisseurs (4)
```
**Après** — le bloc `14.3` Catégories est **placé avant** le bloc `14.4` Matrice :
```
### 14.3. Catégories (5)
```
*(bloc inchangé, simplement déplacé — 14 lignes)*
```
### 14.4. Matrice de permissions par défaut (rôle → permission)
… (bloc 14.4 Matrice : 22 lignes, inchangé) …
```

**Justification** — le `14.4` (Matrice) était **placé avant** le `14.3` (Catégories) :
la numérotation et l'ordre physique divergeaient. Le déplacement rend l'ordre
**ascendant** sans toucher **aucun** numéro.

**Contrôle de non-régression** — **0** renvoi cassé : `§14.3` est cité **1** fois
(`scripts/verify-db.ts:81` — « § 14.3 · 5 catégories ») et désigne **toujours** les
catégories ; les **72** renvois à `§ 14.4` désignent **toujours** la matrice.

---

##### **H20b** — renumérotation + déplacement du bloc « Fournisseurs »

- **Ancre** (bloc déplacé, **unique** — `rg -U -cF` = **1**) :
  `### 14.4. Fournisseurs (4)\n\n| Nom | Téléphone | Contact | Dette initiale |`
- **Ancre** (destination, **unique**) :
  `| \`prisma validate\` | 0 erreur |\n\n---\n\n## 1️⃣5️⃣ CRITÈRES D'ACCEPTATION & RECETTE`

**Avant**
```
### 14.4. Fournisseurs (4)

| Nom | Téléphone | Contact | Dette initiale |
| :--- | :--- | :--- | ---: |
| Grossiste Épicerie du Centre | 677 00 11 22 | M. Etoga | 0 |
| SODIPRA Distribution | 699 44 55 66 | Mme Kamdem | 125 000 |
| Minoterie de la Sanaga | 678 77 88 99 | M. Tchoupo | 0 |
| Boissons Nyong & Fils | 690 12 34 56 | Mme Eyenga | 48 500 |
```
**Après** — le bloc est **renuméroté `14.10`** et **placé en fin de § 14** :
```
### 14.10. Fournisseurs (4)

| Nom | Téléphone | Contact | Dette initiale |
| :--- | :--- | :--- | ---: |
| Grossiste Épicerie du Centre | 677 00 11 22 | M. Etoga | 0 |
| SODIPRA Distribution | 699 44 55 66 | Mme Kamdem | 125 000 |
| Minoterie de la Sanaga | 678 77 88 99 | M. Tchoupo | 0 |
| Boissons Nyong & Fils | 690 12 34 56 | Mme Eyenga | 48 500 |
```
(inséré **après** la dernière ligne du § 14.9 — `| \`prisma validate\` | 0 erreur |` — et
**avant** le `---` qui précède le § 15)

**Justification** — `A13` : le numéro `14.4` désignait **deux** contenus. La
**matrice** doit **garder** `14.4` (**72** renvois) ; le **fournisseurs** reçoit le
**seul** numéro libre (`14.10`, cité **0** fois) et est **déplacé en fin de section**
pour que l'ordre du § 14 devienne **strictement croissant**.

**Contrôle de non-régression** — **0** renvoi cassé : `§14.5` (**61** renvois),
`§14.6` (**6**), `§14.7` (**2**), `§14.8` (**14**), `§14.9` (**1**), `§14.2` (**13**),
`§14.3` (**1**) sont **inchangés** ; les **2** renvois qui visaient « § 14.4 » pour les
fournisseurs sont **recalés** par `VD1`/`VD2` — **bilan : 0 renvoi cassé**.
**À vérifier après application** : `npm run db:verify` → **137/137** (les libellés
sont des chaînes de contrôle, les **valeurs** vérifiées sont inchangées).

##### **H20c** — libellés `scripts/verify-db.ts` → hunks `VD1` / `VD2` (§ 3.2)

**Variantes possibles** (point à valider `Q-7`) :
- **`S2`** *(recommandé)* — `H20a` + `H20b` + `VD1`/`VD2` : § 14 **strictement
  croissant**, **0** renvoi cassé ; diff ≈ **3** blocs déplacés (**~36** lignes) ;
- **`S3`** — `H20b` + `VD1`/`VD2` **sans** `H20a` : le doublon disparaît, mais l'ordre
  physique reste `14.4` puis `14.3` (désordre **préexistant**, non aggravé) ; diff
  ≈ **1** bloc déplacé (**~10** lignes) ;
- **`S1`** — `H20b` **seule** (Fournisseurs renuméroté `14.10`, **place conservée**) :
  diff minimal (**1** titre), mais l'ordre devient `14.4 · 14.3 · 14.10 · 14.5…` —
  **visuellement dégradé** ;
- **`S0`** — ne rien faire : le doublon `14.4` et l'ambiguïté de **2** renvois
  subsistent.

---

#### **H21** — « Historique des révisions » : **4 lignes vides** internes — lignes **46**, **48**, **50**, **52** — 🕳 **NOUVEAU** (`A16`)

- **Ancres** (les **4** lignes de données qui suivent chacune une ligne vide ; chacune
  est **unique** — `rg -cF` = **1**) :
  ① `| **2.25** | 25/11/2026 | **Dépenses : contre-passation d'une écriture erronée (append-only)** |`
  ② `| **2.26** | 26/11/2026 | **Synchronisation des ventes hors-ligne : clé d'idempotence et règles de conflit** |`
  ③ `| **2.27** | 26/11/2026 | **Matrice de couverture §16.9 : cohérence des compteurs** |`
  ④ `| **2.28** | 30/11/2026 | **Traçabilité des réceptions de stock** |`

**Avant** — la structure est la suivante (les lignes `…` sont **inchangées**) :
```
| **2.24** | 25/11/2026 | **Dépenses : catégorie « Ration » …** | … |
                              ← ligne vide (46)
| **2.25** | 25/11/2026 | **Dépenses : contre-passation d'une écriture erronée (append-only)** | … |
                              ← ligne vide (48)
| **2.26** | 26/11/2026 | **Synchronisation des ventes hors-ligne : clé d'idempotence et règles de conflit** | … |
                              ← ligne vide (50)
| **2.27** | 26/11/2026 | **Matrice de couverture §16.9 : cohérence des compteurs** | … |
                              ← ligne vide (52)
| **2.28** | 30/11/2026 | **Traçabilité des réceptions de stock** | … |
```
**Après** — les **4** lignes vides sont **supprimées** :
```
| **2.24** | 25/11/2026 | **Dépenses : catégorie « Ration » …** | … |
| **2.25** | 25/11/2026 | **Dépenses : contre-passation d'une écriture erronée (append-only)** | … |
| **2.26** | 26/11/2026 | **Synchronisation des ventes hors-ligne : clé d'idempotence et règles de conflit** | … |
| **2.27** | 26/11/2026 | **Matrice de couverture §16.9 : cohérence des compteurs** | … |
| **2.28** | 30/11/2026 | **Traçabilité des réceptions de stock** | … |
```

**Justification** — `A16` : une ligne vide **à l'intérieur** d'un tableau Markdown
**interrompt** le tableau — le « Historique des révisions » est donc rendu comme
**5 tableaux** au lieu d'un seul, et les lignes `2.24`→`2.28` s'affichent **hors
tableau**. C'est le **journal** du document contractuel : il doit être lisible d'un
seul tenant.

**Contrôle de non-régression** — **aucune** cellule de donnée n'est modifiée (**4**
lignes vides supprimées, **0** caractère de contenu touché) ; l'**ordre** des versions
est inchangé (`2.0` → `2.30` → `2.31`) ; **0** renvoi cassé.

### 3.2 Hunks dans les fichiers **hors CDC** (dépôts de l'architecte)

---

#### **MP1** — `MASTER_PROMPT.md` — ligne **5** — version de la source de vérité

- **Ancre** : `SOURCE DE VÉRITÉ : Le Cahier des Charges de Référence v2.30 joint fait FOI.` (`rg -cF` = **1**)

**Avant**
```
SOURCE DE VÉRITÉ : Le Cahier des Charges de Référence v2.30 joint fait FOI.
```
**Après**
```
SOURCE DE VÉRITÉ : Le Cahier des Charges de Référence v2.31 joint fait FOI.
```

**Justification** — renvoi de version dans le **contrat d'exécution** ; il doit être
aligné sur le CDC (`H16` est son externalisation). Le **précédent interne** du CDC
(`:89`) impose le recalage de `MASTER_PROMPT.md`.

**Contrôle de non-régression** — **0** renvoi cassé ; le CDC conserve « Les **16**
critères … » (`:30`) et la pile `next@16.4.6` (`:12`) — **inchangés**.

---

#### **MP2** — `MASTER_PROMPT.md` — ligne **26** — `A7` (externalisation de `H17`)

- **Ancre** : `EXÉCUTION : Suis strictement les PHASES 1 à 6 de la feuille de route` (`rg -cF` = **1**)

**Avant**
```
EXÉCUTION : Suis strictement les PHASES 1 à 6 de la feuille de route
```
**Après**
```
EXÉCUTION : Suis strictement les PHASES 1 à 9 de la feuille de route
```

**Justification** — externalisation du § 17 (`H17`) : les **deux** occurrences doivent
être modifiées **ensemble**.

**Contrôle de non-régression** — **0** renvoi cassé ; la consigne « attends ma
confirmation avant de continuer » est **inchangée**.

---

#### **CA1** — `CRITERES_ACCEPTATION.md` — ligne **9** — version de la source de vérité

- **Ancre** : `| **Source de vérité** | \`CAHIER_DES_CHARGES.md\` v2.30 — Consolidée, Complète & Valide |` (`rg -cF` = **1**)

**Avant**
```
| **Source de vérité** | `CAHIER_DES_CHARGES.md` v2.30 — Consolidée, Complète & Valide |
```
**Après**
```
| **Source de vérité** | `CAHIER_DES_CHARGES.md` v2.31 — Consolidée, Complète & Valide |
```

**Justification** — renvoi de version **explicitement visé** par le précédent interne
du CDC (`:89`).

**Contrôle de non-régression** — **0** renvoi cassé ; **aucun** verdict d'AC n'est
touché (les **16** critères, leurs **statuts** et le récapitulatif « 14 / 16 » de
`:330` sont **inchangés**) — le CDC ne cochant **aucun** `AC-xx`.

---

#### **AG1** — `AGENTS.md` — ligne **10** — version de la source de vérité

- **Ancre** : `` - `CAHIER_DES_CHARGES.md` (**CDC v2.30**) fait **FOI**. Chaque exigence porte un identifiant `` (`rg -cF` = **1**)

**Avant**
```
- `CAHIER_DES_CHARGES.md` (**CDC v2.30**) fait **FOI**. Chaque exigence porte un identifiant
```
**Après**
```
- `CAHIER_DES_CHARGES.md` (**CDC v2.31**) fait **FOI**. Chaque exigence porte un identifiant
```

**Justification** — `AGENTS.md` § 1 (« Source de vérité ») est le **premier** renvoi de
version du dépôt pour tout agent.

**Contrôle de non-régression** — **0** renvoi cassé ; **aucune** règle d'`AGENTS.md`
n'est modifiée.

---

#### **PL1** — `PLAN.md` — ligne **3** — version de la source de vérité

- **Ancre** : `` > Plan d'exécution derived du CDC v2.30 (`CAHIER_DES_CHARGES.md` §16). **56 sous-lots** répartis `` (`rg -cF` = **1**)

**Avant**
```
> Plan d'exécution derived du CDC v2.30 (`CAHIER_DES_CHARGES.md` §16). **56 sous-lots** répartis
```
**Après**
```
> Plan d'exécution derived du CDC v2.31 (`CAHIER_DES_CHARGES.md` §16). **56 sous-lots** répartis
```

**Justification** — renvoi de version en tête du plan (dépôt de l'architecte).

**Contrôle de non-régression** — **0** renvoi cassé ; le nombre de sous-lots (**56**)
et de phases (**9**) est **inchangé**.

---

#### **PL2a** — `PLAN.md` — ligne **258** — `A10` (faux renvoi « § 2 »)

- **Ancre** : `(sortie de la pile imposée par le CDC § 2 : React 19, rupture \`next-intl\`/\`next-auth\`/Serwist —` (`rg -cF` = **1**)

**Avant**
```
> (sortie de la pile imposée par le CDC § 2 : React 19, rupture `next-intl`/`next-auth`/Serwist —
```
**Après**
```
> (sortie de la pile imposée par le CDC § 4 : React 19, rupture `next-intl`/`next-auth`/Serwist —
```

---

#### **PL2b** — `PLAN.md` — ligne **342** — `A10` (faux renvoi « § 2 »)

- **Ancre** : `① **la pile du CDC § 2 change** ⇒ la phase commence par un **amendement CDC ratifié** (\`v2.30\`) —` (`rg -cF` = **1**)

**Avant**
```
> ① **la pile du CDC § 2 change** ⇒ la phase commence par un **amendement CDC ratifié** (`v2.30`) —
```
**Après**
```
> ① **la pile du CDC § 4 change** ⇒ la phase commence par un **amendement CDC ratifié** (`v2.30`) —
```

**Justification** — `A10` : le § 2 est le **glossaire** ; la pile imposée est au **§ 4**
(§ 4.1 pour les garde-fous). Le § 4 est cité **275** fois dans le dépôt → le renvoi
corrigé est **valide** et **non ambigu** (le § 4 ne contient qu'un tableau de pile).

**Contrôle de non-régression** — **0** renvoi cassé ; `PLAN.md:354` (la ligne du
sous-lot `P9.2 bis`) mentionne « faux renvois « § 2 » pour la pile » — c'est une
**description de l'anomalie**, pas un renvoi : **inchangée**.

---

#### **VD1** — `scripts/verify-db.ts` — ligne **82** — compensation de `H20b`

- **Ancre** : `checkEqual("§14.4 · 4 fournisseurs", suppliers, 4);` (`rg -cF` = **1**)

**Avant**
```
  checkEqual("§14.4 · 4 fournisseurs", suppliers, 4);
```
**Après**
```
  checkEqual("§14.10 · 4 fournisseurs", suppliers, 4);
```

---

#### **VD2** — `scripts/verify-db.ts` — ligne **169** — compensation de `H20b`

- **Ancre** : `` checkEqual(`§14.4 · dette ${supplier.name}`, Number(supplier.unpaidBalance), expected.balance); `` (`rg -cF` = **1**)

**Avant**
```
    checkEqual(`§14.4 · dette ${supplier.name}`, Number(supplier.unpaidBalance), expected.balance);
```
**Après**
```
    checkEqual(`§14.10 · dette ${supplier.name}`, Number(supplier.unpaidBalance), expected.balance);
```

**Justification** — ces **2** libellés désignaient « § 14.4 » pour les
**fournisseurs** : après `H20b`, les fournisseurs sont **§ 14.10**. Ce sont des
**chaînes de libellé** (le contrôle porte sur les **valeurs**, pas sur le libellé).

**Contrôle de non-régression** — **aucune** valeur vérifiée n'est modifiée ;
`npm run db:verify` doit rester à **137/137** ; les **2** renvois sont **corrigés**
(et non cassés).

### 3.3 Récapitulatif des hunks

| # | Fichier | Ligne | Type | Origine | Anomalie |
| :--- | :--- | ---: | :--- | :--- | :--- |
| `H1` | `CAHIER_DES_CHARGES.md` | 1 | substitution | **nouveau** | bump de version |
| `H2` | `CAHIER_DES_CHARGES.md` | 11 | substitution | **nouveau** | bump de version |
| `H3` | `CAHIER_DES_CHARGES.md` | 19-20 | substitution | **nouveau** | `A15` — en-tête d'historique |
| `H4` | `CAHIER_DES_CHARGES.md` | 137 | substitution | **nouveau** | `A5` — Prisma `v2.5` |
| `H5` | `CAHIER_DES_CHARGES.md` | 141 | substitution | **nouveau** | `A7` — sommaire |
| `H6` | `CAHIER_DES_CHARGES.md` | 1543 | substitution | **nouveau** | `A1` — « 14 critères » |
| `H7` | `CAHIER_DES_CHARGES.md` | 1563 | **suppression** | **nouveau** | `A4` — doublon `AC-15` |
| `H8` | `CAHIER_DES_CHARGES.md` | 1567 | substitution | **nouveau** | `A3` — « 120 exigences » |
| `H9` | `CAHIER_DES_CHARGES.md` | 1572 | substitution | **nouveau** | `A7` — titre § 16 |
| `H10` | `CAHIER_DES_CHARGES.md` | 1588 | substitution | **nouveau** | `A12` — `37` → `32` |
| `H11` | `CAHIER_DES_CHARGES.md` | après 1593 | insertion | **nouveau** | `A8` — lignes phases 7→9 |
| `H12` | `CAHIER_DES_CHARGES.md` | 1602 | substitution | **nouveau** | `A6` — Prisma `v2.2` |
| `H13` | `CAHIER_DES_CHARGES.md` | 1747 | substitution | **nouveau** | `A2` — « 14/14 » |
| `H14` | `CAHIER_DES_CHARGES.md` | 1757-1776 → après 1802 | **déplacement** | **nouveau** | `A9` — ordre `16.11`/`16.9` |
| `H15` | `CAHIER_DES_CHARGES.md` | après 1802 | insertion | **nouveau** | `A8` — § 16.10 |
| `H16` | `CAHIER_DES_CHARGES.md` | 1822 | substitution | **nouveau** | bump de version |
| `H17` | `CAHIER_DES_CHARGES.md` | 1827 | substitution | **nouveau** | `A7` — « PHASES 1 à 6 » |
| `H18` | `CAHIER_DES_CHARGES.md` | 1839 | substitution | **nouveau** | bump de version |
| `H19` | `CAHIER_DES_CHARGES.md` | 1840 | substitution | **nouveau** | `A11` — annexe `v1.2` |
| `H20a` | `CAHIER_DES_CHARGES.md` | 1393-1406 | **déplacement** | **nouveau** | `A13` — bloc Catégories |
| `H20b` | `CAHIER_DES_CHARGES.md` | 1407-1415 | **déplacement + renumérotation** | **nouveau** | `A13` — bloc Fournisseurs |
| `H21` | `CAHIER_DES_CHARGES.md` | 46, 48, 50, 52 | **suppression** (4 lignes vides) | **nouveau** | `A16` — tableau de l'historique |
| `MP1` | `MASTER_PROMPT.md` | 5 | substitution | **nouveau** | bump de version |
| `MP2` | `MASTER_PROMPT.md` | 26 | substitution | **nouveau** | `A7` |
| `CA1` | `CRITERES_ACCEPTATION.md` | 9 | substitution | **nouveau** | bump de version |
| `AG1` | `AGENTS.md` | 10 | substitution | **nouveau** | bump de version |
| `PL1` | `PLAN.md` | 3 | substitution | **nouveau** | bump de version |
| `PL2a` | `PLAN.md` | 258 | substitution | **nouveau** | `A10` — « § 2 » → « § 4 » |
| `PL2b` | `PLAN.md` | 342 | substitution | **nouveau** | `A10` — « § 2 » → « § 4 » |
| `VD1` | `scripts/verify-db.ts` | 82 | substitution | **nouveau** | compensation `H20b` |
| `VD2` | `scripts/verify-db.ts` | 169 | substitution | **nouveau** | compensation `H20b` |
| | | | **31 hunks** | **31 nouveaux** | **10** anomalies du brief + **6** nouvelles |

---

## 4. Points à trancher par l'architecte (et, si nécessaire, par le chef de projet)

| # | Point | Recommandation de l'agent | Conséquence si l'autre option est retenue |
| :--- | :--- | :--- | :--- |
| `Q-1` | **Forme de l'ajout des phases 7 → 9** (`A8`) | **`H15`** : une seule sous-section **§ 16.10** + un **tableau de synthèse**, placée entre le § 16.9 et le § 16.11 déplacé | **Option B** (3 sous-sections `16.10`/`16.12`/`16.13`) : il faudrait **renuméroter** `16.11` → **116** renvois cassés → **proscrit** |
| `Q-2` | **Traitement du désordre `16.11`/`16.9`** (`A9`) | **`H14`** : **déplacement physique**, **numéro conservé** → § 16 strictement croissant, `16.10` comblé | Renuméroter `16.11` → `16.12` et `16.9` → `16.11` : **116 + 36 = 152** renvois cassés → **proscrit** |
| `Q-3` | **Version du CDC** : `v2.30` → **`v2.31`** ? | **OUI, justifié** (§ 5.2) — **26** amendements bumpent la version, dont **7** « documentation seule » | Ne pas bumper : alors **ne pas** toucher aux renvois de version (`H1`, `H2`, `H16`, `H18`, `MP1`, `CA1`, `AG1`, `PL1`) **ni** à l'annexe (`H19`), et consigner l'ensemble des corrections dans une **note de révision interne** (sans ligne d'historique) — mais le CDC perd alors sa **traçabilité de version** (le tableau « Historique des révisions » ne dit plus ce qui a changé) |
| `Q-4` | **Date de la ligne d'historique `2.31`** | **18/12/2026** (date de la ratification), comme la ligne `2.30` (`P9.2`, même jour) | Une date de ratification postérieure (ex. `19/12/2026`) est à substituer — **1 seule** ligne concernée |
| `Q-5` | **Valeur du livrable `6.9`** (`A2`) | **`16/16`** (la **cible** du sign-off, alignée sur le point de validation P6) | **`14/16`** (l'**état** du jour) : le livrable décrirait un fait et non une cible — à réserver au **journal de recette**, pas au CDC |
| `Q-6` | **Version de `CRITERES_ACCEPTATION.md` dans l'annexe** (`A11`) | **`v1.0`** (`H19`) — le fichier se déclare `1.0` | Faire passer la **métadonnée** du fichier à `1.2` : modifie un **second** fichier contractuel (hors périmètre du lot) |
| `Q-7` | **§ 14 : variante de traitement** (`A13`) | **`S2`** (`H20a` + `H20b` + `VD1`/`VD2`) : § 14 **strictement croissant** | `S3` (diff plus court, désordre `14.4`/`14.3` **préexistant** subsistant) · `S1` (diff minimal, ordre **visuellement dégradé**) · `S0` (rien) |
| `Q-8` | **Traitement des anomalies hors périmètre** (`A10`, `A14`, `docs/**`) | **Consigner** (§ 6) — `docs/**` : passe **bornée** ultérieure ; `next.config.mjs` : dépôt `p1-socle` ; `SUIVI.md` : **journal daté**, conservé | Appliquer dès maintenant : sort du périmètre de `P9.2 bis` (**documentation seule**, dépôt de l'architecte) |

---

## 5. Contrôle de cohérence — **chiffré**

### 5.1 Compteurs globaux — **inchangés**

| Compteur | Avant | Après | Source de la mesure |
| :--- | ---: | ---: | :--- |
| Exigences du CDC | **133** | **133** | `npm run quality:coverage` → « CDC (§16.9) : **133** exigences » · le § 16.10 **n'introduit aucun identifiant** (contrôle `H15`) |
| Exigences énumérées (§ 16.9 détail) | **133** | **133** | « §16.9 détail : **133** exigences énumérées par phase » — le § 16.9 est **strictement inchangé** (`H14`/`H15` ne touchent pas ses lignes) |
| `docs/COUVERTURE.md` | **133** lignes | **133** lignes | « **133** lignes, **133** exigences distinctes » |
| Critères `AC` (CDC § 15) | **17** lignes / **16** identifiants | **16** lignes / **16** identifiants | `H7` supprime le doublon `AC-15` ; `rg -o "AC-[0-9]{2}" CAHIER_DES_CHARGES.md \| sort -u \| wc -l` = **16** |
| `CRITERES_ACCEPTATION.md` | **16** `AC` | **16** `AC` | `rg -c "^\| \*\*AC-[0-9]+\*\* \|"` = **16` — **aucun** verdict modifié |
| Somme de la vue d'ensemble § 16.2 | **138** (incohérente) | **133** | `H10` : `37` → `32` → 32 + 19 + 50 + 22 + 10 = **133** ✔ |
| Statuts de couverture | ✅ 128 · ⚠️ 5 · ❌ 0 | **identiques** | `npm run quality:coverage` |

### 5.2 Le bump de version `v2.30` → **`v2.31`** est-il **justifié** ? — **oui**

| Argument | Vérification |
| :--- | :--- |
| **Le CDC bump sa version à chaque amendement** | l'« Historique des révisions » porte **31** lignes pour les **31** versions `2.0` → `2.30` (`sed -n '21,55p' CAHIER_DES_CHARGES.md \| rg -c "^\| \*{0,2}2\.[0-9]+\*{0,2} \|"` = **31**) : **aucun** amendement n'a été appliqué sans bump |
| **Les amendements « documentation seule » bumpent aussi** | `v2.17` (« **documentation seule** »), `v2.20`, `v2.22`, `v2.23`, `v2.24`, `v2.27` — tous bumpés |
| **Le CDC l'impose lui-même** | `:89` (historique `v2.3`) : « Version du CDC portée à **v2.3** ; renvois actualisés dans `MASTER_PROMPT.md`, `CRITERES_ACCEPTATION.md` et **l'annexe** » |
| **Le contenu modifié est contractuel** | compteurs de la recette (**16** `AC`), compteur de couverture (**133**), versions de schéma (**v2.14`), **feuille de route** (phases 7 → 9), **numérotation** des sections : ce n'est **pas** une note de forme |
| **La ligne d'historique doit porter la trace** | une ligne `2.31` est insérée **après** la ligne `2.30` (ancre : `\| **2.30** \| 18/12/2026 \| **Migration de la pile imposée`, `rg -cF` = **1**) |

> **Texte proposé pour la ligne d'historique `2.31`** (à insérer **après** la ligne `2.30`,
> ligne **55**, avant la ligne vide **56**) :
>
> ```
> | **2.31** | 18/12/2026 | **Correction des compteurs, de la numérotation et de la feuille de route** | Le CDC portait **10** anomalies **préexistantes**, révélées par la vérification exhaustive de l'amendement `v2.30` (`P9.2`) : ① **compteurs périmés** — « Rappel des **14** critères de recette » (§ 15) et « Sign-off de la recette … **14/14** » (livrable `6.9`) alors qu'il existe **16** critères (`AC-01` → `AC-16`) ; « la matrice de couverture des **120** exigences » alors que le § 16.9 en énumère **133** ; et, dans la vue d'ensemble § 16.2, la phase 1 à **37** exigences au lieu de **32** (déjà rectifié au § 16.9 par l'amendement `v2.27`) ; ② **doublon** de ligne `AC-15` dans le tableau du § 15 ; ③ **versions de schéma périmées** — « Prisma **v2.5** » (sommaire) et « Schéma Prisma **v2.2** » (livrable `1.2`) alors que le § 12 est en **Prisma v2.14** ; ④ **feuille de route arrêtée aux phases 1 → 6** alors que le projet est en **phase 9** — les phases **7**, **8** et **9** (ouvertes sur mandat du chef de projet) étaient **absentes** du § 16 ; ⑤ **numérotation** — le § 16.11 était **placé avant** le § 16.9 et le **§ 16.10 était vacant** ; ⑥ **doublon de numérotation** dans le § 14 — `14.4` désignait **deux** contenus (matrice de permissions / fournisseurs) ; ⑦ **version de fichier** fausse dans l'annexe (`CRITERES_ACCEPTATION.md` annoncé en `v1.2`, le fichier se déclarant `v1.0`) ; ⑧ **en-tête** de l'historique des révisions à **4 colonnes** pour des lignes à **6** colonnes | `§12` `§14.4` `§16.2` `§16.9` `§16.10` `§16.11` `§4.1` `AC-15` `AC-16` | **Documentation seule** — **aucune** exigence nouvelle, modifiée ou supprimée (les **133** exigences et les **16** `AC` sont **inchangés**, aucun verdict touché) ; **aucun** changement de schéma (§ 12 intact, Prisma **v2.14**, `AuditLog` append-only) ; **aucun** renvoi cassé — `§ 16.9` (**36** renvois), `§ 16.11` (**116**), `§ 14.4` (**74**), `§ 4.1` (**93**), `§ 12` (**155**) sont **tous préservés** : **aucune section existante n'est renumérotée** (le `16.10`, vacant, est comblé ; le `14.4` est conservé pour la matrice de permissions, seul `14.10` — cité **0** fois — est ajouté) ; la numérotation du § 16 devient **strictement croissante** (`16.1` → `16.11`) et celle du § 14 **dérenkée d'un doublon** (`14.10` pour les fournisseurs) | Le CDC ne se contredit plus : ses **compteurs**, ses **versions de schéma** et sa **feuille de route** disent la même chose que le code livré et que le plan d'exécution ; les renvois internes restent **valides** |
> ```
>
> *(la ligne est insérée **entre** la ligne `2.30` et la ligne vide qui la suit — l'ancre
> d'insertion est le **début** de la ligne `2.30`, unique dans le fichier)*

### 5.3 Schéma — **intact**

| Contrôle | Valeur | Source |
| :--- | :--- | :--- |
| En-tête § 12 | `SCHÉMA DE BASE DE DONNÉES (PRISMA v2.14)` | `CAHIER_DES_CHARGES.md:510` — **inchangé** par les **31** hunks |
| `AuditLog` | **append-only** | `CAHIER_DES_CHARGES.md:885`, `:935` — `npm run quality:security` → « journal append-only, traces transactionnelles, inventaire exhaustif » → **0 anomalie** |
| Prisma `validate` | **valide** | `npx prisma validate` → « The schema at prisma/schema.prisma is valid 🚀 » |
| Migrations | **aucune** | aucun hunk ne touche `prisma/**` |

### 5.4 Exigences — **aucune nouvelle, aucune modifiée, aucune supprimée**

- Les **31** hunks ne touchent **aucune** ligne portant un identifiant
  `RG-`/`FCT-`/`NFR-`/`UI-`/`I18N-`/`SEC-`/`CTX-` **du CDC** : les seuls identifiants
  cités par les hunks sont `AC-15`/`AC-16` (hors familles contrôlées) et des
  **numéros de section** (`§12`, `§14.4`, `§16.9`…).
- Le **§ 16.10** proposé (`H15`) ne cite **aucun** identifiant d'exigence →
  l'univers de `quality:coverage` reste à **133**.
- Les lignes touchées par les hunks : **1**, **11**, **19**-**20**, **46**, **48**,
  **50**, **52** (lignes vides supprimées), **55** (insertion), **137**, **141**,
  **1393**-**1415** (déplacements), **1543**, **1563** (suppression), **1567**,
  **1572**, **1588**, **1593** (insertion), **1602**, **1747**, **1757**-**1776**
  (déplacement), **1802** (insertion), **1822**, **1827**, **1839**, **1840** —
  **aucune** n'est une ligne d'exigence.

### 5.5 Renvois internes — **cohérents après application**

| Renvoi | Occurrences (mesurées) | Effet des hunks |
| :--- | ---: | :--- |
| `§ 16.9` | **36** | **inchangé** — le bloc est déplacé **après** `16.10`, jamais renuméroté |
| `§ 16.11` | **116** | **numéro conservé** — **seule** sa position change (`H14`) |
| `§ 16.10` | **0** | **créé** (`H15`) — aucun renvoi existant ne peut être cassé |
| `§ 14.4` | **74** | **numéro conservé** pour la **matrice** (72 occurrences) ; les **2** occurrences « fournisseurs » sont recalées sur `§ 14.10` (`VD1`/`VD2`) |
| `§ 14.5` · `§ 14.6` · `§ 14.7` · `§ 14.8` · `§ 14.9` | **61** · **6** · **2** · **14** · **1** | **inchangés** |
| `§ 4.1` | **93** | **inchangé** — aucun hunk ne touche le § 4 |
| `§ 12` | **155** | **inchangé** — aucun changement de schéma |
| `§ 2` (pile) | **0** dans le CDC | `H16`/`MP1`/`PL2a`/`PL2b` corrigent les renvois **hors CDC** |
| Sommaire (`:124`-`:143`) | **17** entrées de premier niveau | **inchangé** — le § 16.10 **n'y entre pas** (comme § 4.2 en `P9.2`) |
| Historique des révisions | **31** lignes (+ **4** lignes vides internes) | **+1** ligne (`2.31`) insérée **après** `2.30` → ordre conservé ✔ ; les **4** lignes vides internes sont supprimées (`H21`) → **1** seul tableau |

### 5.6 Bilan des renvois cassés

| Renvoi | Casse ? | Commentaire |
| :--- | :--- | :--- |
| **0** renvoi | ✅ **0 renvoi cassé** | les **31** hunks sont **non destructifs** ; les **2** renvois « § 14.4 → fournisseurs » sont **corrigés** (`VD1`/`VD2`), pas cassés |

---

## 6. Renvois à recaler **après** application (hors périmètre de `P9.2 bis`)

> Le brief interdit de modifier `docs/**`, `src/**`, `scripts/**` (hors `verify-db.ts`,
> dépôt de l'architecte) et `next.config.mjs` dans ce lot : ces renvois sont
> **consignés** pour une passe **bornée** ultérieure, ou pour le lot `P9.8`.

| Lot | `fichier:ligne` | Renvoi | Nature |
| :--- | :--- | :--- | :--- |
| **passe bornée `docs/**`** | `docs/COUVERTURE.md:7` | « `CAHIER_DES_CHARGES.md` v2.28 » | **version périmée** (le CDC est en `v2.30`, puis `v2.31`) |
| | `docs/QUALITE.md:1027`-`:1028` | « le CDC impose la pile « Next.js 14 App Router » (§ 2 de la pile imposée …) » | **mention fausse** + **faux renvoi** « § 2 » |
| | `docs/QUALITE.md:794`, `:898` | « la majoration vers `16.4.6` est **hors pile CDC** (Next.js 14 App Router, § 2) » | **faux renvoi** |
| | `docs/MIGRATION_NEXT_16.md:670` | « Le CDC est en **v2.29** ; le § 2 impose `next@14` + React 18 » | **mention fausse** + **faux renvoi** |
| | `docs/MIGRATION_NEXT_16.md:40`, `:494`, `:518`, `:541` | « le § 2 impose `next@14` » · « la pile imposée du § 2 » | **faux renvoi** |
| | `docs/DURCISSEMENT.md:112`, `docs/RECETTE.md:448`, `docs/COUVERTURE.md:460` | « **Amendement CDC `v2.29` en préparation** — ratification en attente » | **périmé** — `v2.29` est appliqué (et `v2.30` aussi) |
| | `docs/SIGNOFF.md:316` | « Amendement CDC `v2.29` — appliqué et ratifié » | **à recaler** sur `v2.31` |
| | `docs/MIGRATION_CADRAGE.md` § 7 (`:791`-`:863`) | tableau « Avant (CDC `v2.29`) / Après (CDC `v2.30` …) » | **à compléter** par l'architecte après application |
| **dépôt `p1-socle`** | `next.config.mjs:223` | « imposée par le CDC § 2 » | **faux renvoi** (§ 2 = glossaire) |
| **`P9.8`** | `README.md:12` | « `CAHIER_DES_CHARGES.md` — **v2.27** consolidée » | **version périmée** (2 lignes périmées : `v2.27`) |
| | `README.md:16`, `:265`, `:280` · `docs/SIGNOFF.md:35` | « Next.js 14 (App Router) · React 18 » | **état livré** — recaler en `P9.8` |
| **conservé (journal)** | `SUIVI.md:338` | « la pile **imposée** par le CDC § 2 (`next@14+`) » | **journal daté** du 18/12/2026 — **trace**, à ne pas réécrire |
| **résiduel signalé** | `CAHIER_DES_CHARGES.md:44`, `:1069` · `src/lib/settings-phone.ts:3`/`:25`/`:63`/`:91` · `src/server/customers/whatsapp-reminder.ts:156` · `src/server/p41-service.ts:84`/`:807` · `src/server/p41-domain.test.ts:488` · `src/server/p41-http-proof.test.ts:61` | « le repère masqué du jeu de démonstration `§14.4` » (téléphone de la boutique `6XX XXX XXX`) | **faux renvoi de localisation** : le § 14 (`CAHIER_DES_CHARGES.md:1342`-`:1534`) ne documente **aucun** réglage de boutique — le téléphone masqué est créé par `prisma/seed.ts:541`/`:549` mais **n'est décrit** dans **aucune** sous-section ; le renvoi `§14.4` ne désigne donc **aucun** contenu existant, quel que soit le numéro retenu pour « Fournisseurs ». **Non corrigé** : le correctif exigerait d'**ajouter** au § 14 une sous-section décrivant les **paramètres de la boutique** amorcés (contenu **nouveau**, hors du périmètre « corrections d'anomalies ») → **à trancher** par l'architecte |
| **consigné, sans action** | `CAHIER_DES_CHARGES.md:1201`-`:1336` | ordre des blocs « Corrections appliquées en v2.x » (`A14`) | **cosmétique** ; **0** renvoi normatif ; réordonnancer = diff de **~57** lignes sans gain de cohérence |

---

## 7. Commandes exécutées et résultats — **reproductibles**

### 7.1 Les contrôles imposés

| Commande | Résultat | Durée |
| :--- | :--- | ---: |
| `npx tsc --noEmit` | **0** erreur | 6,48 s |
| `npm run lint` | **0** erreur · **0** avertissement | 1 min 23,9 s |
| `npm run build` | **OK** — `Next.js 14.2.35`, **24** pages statiques, middleware **39,1 kB** | 1 min 3,2 s |
| `npx prisma validate` | **valide** — « The schema at prisma/schema.prisma is valid 🚀 » | < 1 s |
| `npm test` | **1 423** verts · **248** ignorés · **1 671** tests (**102** fichiers passés + **39** ignorés) · **0** échec | 1 min 25,3 s |
| `npm run quality:all` | **exit 0** — les **8** garde-fous : `todos` **0** occurrence · `coverage` **0** (**133** ex., **133** énumérées) · `security` **0** · `a11y` **0** (**280** cibles conformes) · `code` **0** (**7** contrôles) · `deadcode` **0** · `docs` **0** · `actions** **0** | 46,2 s |
| `npm run db:verify` | **137** contrôles réussis / **137** | 1,87 s |
| `npm run quality:docs` | **0** anomalie — **15** documents Markdown, **26** routes servies, **24** routes citées, **369** citations de commandes, **678** clés i18n, **57** titres de guide, **101** liens | 0,79 s |
| `npm run quality:todos` | **0** occurrence sur le code livré | — |

> La base PostgreSQL locale **était déjà démarrée** (`scripts/db.sh status` → « server is
> running (PID: 5186) ») ; `scripts/db.sh start` → « PostgreSQL déjà démarré (port 5432) ».

### 7.2 Les commandes `rg` **exactes** de l'inventaire

```bash
# R1 — compteurs de la recette
rg -n "critères de recette|14/14|16/16|les 14 |des 14 " CAHIER_DES_CHARGES.md
# → 1543 (« Rappel des 14 critères ») · 1747 (« 14/14 ») · 1840 (« 16 critères » ✔ correct)

# R2 — compteurs d'exigences
rg -n "[0-9]+ exigences" CAHIER_DES_CHARGES.md
# → 1567 (« 120 exigences ») · 1739 · 1777 · 1799 (« 133 » ✔) · + lignes d'historique

# R3 — versions de schéma
rg -n "Prisma \*?\*?v2\.[0-9]+|PRISMA v2\.[0-9]+|v2\.14" CAHIER_DES_CHARGES.md
# → 137 (v2.5) · 510 (PRISMA v2.14 ✔) · 1602 (v2.2) · + occurrences historiques

# R4 — phases
rg -n -i "phases" CAHIER_DES_CHARGES.md
# → 141 · 1572 · 1827 (les 3 occurrences de « PHASES 1 → 6 / 1 à 6 »)
rg -n "P[789]\.[0-9]" CAHIER_DES_CHARGES.md
# → 53 · 54 (historique uniquement) — 0 occurrence dans le § 16

# R5 — doublon AC-15
rg -n "^\| \`AC-[0-9]{2}\` \|" CAHIER_DES_CHARGES.md
# → 17 lignes (1547…1563) pour 16 identifiants distincts
rg -o "AC-[0-9]{2}" CAHIER_DES_CHARGES.md | sort -u | wc -l
# → 16
rg -c "^\| \*\*AC-[0-9]+\*\* \|" CRITERES_ACCEPTATION.md
# → 16

# R6 — numérotation des sections
rg -n "^#{2,4} " CAHIER_DES_CHARGES.md
# → § 14 : 1342 (14.1) · 1354 (14.2) · 1370 (14.4) · 1393 (14.3) · 1407 (14.4) · 1416 (14.5) …
#   § 16 : 1574 (16.1) … 1733 (16.8) · 1757 (16.11) · 1777 (16.9) — 16.10 vacant

# R7 — renvois (chiffrage de l' blast radius)
for s in 4 12 14.4 16.2 16.8 16.9 16.10 16.11; do rg -o "§ ?$s\b" --glob '!node_modules' --glob '!.git' --glob '!.next' . | wc -l; done
# → §4 : 275 · §12 : 155 · §14.4 : 74 · §16.2 : 1 · §16.8 : 3 · §16.9 : 36 · §16.10 : 0 · §16.11 : 116

# R8 — le « § 2 » de la pile
rg -n "§ ?2\b" CAHIER_DES_CHARGES.md
# → 0 occurrence (le CDC est déjà rectifié)
rg -n "§ ?2\b" --glob '!node_modules' --glob '!.git' --glob '!.next' . | rg -i "pile|stack|next|react"
# → PLAN.md:258 · PLAN.md:342 · next.config.mjs:223 · SUIVI.md:338 · docs/QUALITE.md:1027-1028
#   · docs/MIGRATION_NEXT_16.md:40/494/518/541/670

# R9 — unicité des ancres
rg -cF -- '<ancre>' CAHIER_DES_CHARGES.md          # → 1 pour les 20 ancres de ligne
rg -U -cF -- '<bloc multi-lignes>' CAHIER_DES_CHARGES.md
# → 1 pour les 9 blocs (Catégories · Fournisseurs · Matrice · fin §14 · 16.11 · fin 16.9
#   · histo 2.30 · tableau 16.2 · en-tête historique)

# R10 — versions déclarées
sed -n '7p' CRITERES_ACCEPTATION.md
# → | **Version** | 1.0 |
git log -p --follow -- CRITERES_ACCEPTATION.md | rg -n "^\+\| \*\*Version\*\*"
# → 1 seule introduction : « | **Version** | 1.0 | » → l'annexe « v1.2 » est fausse

# R11 — en-tête de l'historique
sed -n '19,20p' CAHIER_DES_CHARGES.md
# → | Version | Date | Nature | Détail |   /   | :--- | :--- | :--- | :--- |   (4 colonnes)
```

---

### 7.3 La vérification **mécanique** des blocs « avant » / « après »

Chaque bloc « avant »/« après » du présent document a été **confronté au texte réel**,
et non relu à l'œil. Résultat :

```
blocs vérifiés : 51 — conformes : 50 — suppression (H7) : 1 — non conformes : 0
```

- les **50** blocs « avant » sont **présents verbatim** dans leur fichier cible ;
- les **24** blocs « après » sont **absents** du fichier cible (**état d'avant**) ;
- le hunk `H7` est une **suppression** : son bloc « après » est un **état** (les deux
  lignes `AC-15`/`AC-16` déjà voisines après retrait du doublon) et non une chaîne
  absente — sa **ligne à supprimer** est vérifiée **unique** (`rg -cF` = **1**) ;
- les **ancres** de hunk ont été vérifiées **une à une** : `rg -cF` = **1** pour les
  **24** ancres de ligne, `rg -U -cF` = **1** pour les **9** blocs multi-lignes
  (`Catégories` · `Fournisseurs` · `Matrice` · fin du § 14 · bloc `16.11` · fin du
  § 16.9 · ligne d'historique `2.30` · tableau § 16.2 · en-tête de l'historique).

---

## 8. Ce que ce document **n'est pas**

- Il **n'applique** rien : **aucune** écriture dans `CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`, `src/**`, `prisma/**`, `locales/**`, `next.config.mjs`,
  `package.json`, `package-lock.json`, `scripts/**`, `docs/**`, `tests/**`.
  Le **seul** fichier créé est `.opencode/p92bis-amendment-hunks.md`.
- Il **ne modifie aucun** verdict de critère (`AC-xx`) ni d'exigence : les **16** `AC`
  et les **133** exigences sont **inchangés**.
- Il **ne touche aucun** compteur global : **133** exigences · **16** `AC` ·
  § 12 intact (Prisma **v2.14**, `AuditLog` append-only).
- Il **ne renumérote aucune** section existante : le `16.10` **vacant** est comblé, le
  `16.11` est **déplacé** (numéro conservé), le `14.4` est **conservé** pour la
  matrice de permissions, seul `14.10` — cité **0** fois — est ajouté.
- Il **ne tranche pas** les points `Q-1`…`Q-8` : il les **documente**, les **chiffre** et
  **argumente** une recommandation pour chacun.
- Il **ne modifie pas** `docs/**` : les renvois `docs/**` rendus faux par ces
  corrections sont **consignés** (§ 6) pour une passe **bornée** ultérieure.
