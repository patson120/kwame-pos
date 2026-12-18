# Sous-lot `P9.2` — **inventaire exhaustif des renvois** & **liste définitive des hunks** pour l'amendement CDC `v2.30`

> **Dépôt de l'architecte** (`.opencode/`) — fichier **créé** par `p6-recette`.
> **Aucune écriture** dans un fichier contractuel : le CDC n'est **pas** modifié.
> Objet : préparer une application **sans trou** de l'amendement `v2.30`
> (`next@16.4.6` + React 19), **avant** ratification humaine.
>
> **Méthode** : relevé effectué **sur le texte réel** (`fichier:ligne`), jamais repris
> du projet `P9.1`. Chaque numéro de ligne ci-dessous est celui du fichier **avant**
> application ; **tous les hunks sont appliqués par ancre** (recherche-remplacement
> sur une chaîne **unique**), jamais par numéro de ligne — l'ordre d'application
> n'altère donc aucune ancre.
>
> **Source** : `.opencode/p91-cdc-v230-draft.md` (projet `P9.1`, **308** lignes) ·
> `docs/MIGRATION_CADRAGE.md` § 7 · `docs/MIGRATION_NEXT_16.md` (dossier de décision
> du 12/12/2026) · `AGENTS.md` § 2, § 4, § 5.
>
> **Contrôles exécutés** : voir § 9 (chiffrés) — `tsc` 0 · `lint` 0/0 · build OK ·
> `prisma validate` valide · `npm test` 1 423 verts · `quality:all` exit 0 (8
> garde-fous) · `db:verify` 137/137 · `quality:docs` 0 anomalie.

---

## 1. Verdict sur les **3 trous** de l'architecte, et les trous supplémentaires

| # | Trou | Verdict | Constat mesuré |
| :--- | :--- | :--- | :--- |
| `T1` | **Hunk 5 : mauvaise ancre** — « lignes 1 et 13 » | ✅ **CONFIRMÉ** — à corriger | La ligne « Version » est la **11** ; la **13** est la ligne « Usage ». `CAHIER_DES_CHARGES.md:11` = `\| **Version** \| **2.29** — Consolidée, Complète & Valide \|` · `:13` = `\| **Usage** \| Référence unique en cas d'incompréhension … \|`. Le projet **Hunk 5** est donc **à corriger** sur ce point (ancre et numéro). |
| `T2` | **Hunk manquant** — `:1558` | ✅ **CONFIRMÉ** — hunk manquant | `CAHIER_DES_CHARGES.md:1558` = `\| 1.1 \| Initialisation Next.js 14 (App Router) + TypeScript strict + Tailwind + Shadcn UI + Lucide \| \`§4\` \| \`strict: true\`, \`noUncheckedIndexedAccess\` \|` — **livrable 1.1 de la phase `P1`**. Aucun hunk du projet `P9.1` ne le couvre. **Correction de libellé du projet** : cette ligne est au **§ 16.3** (PHASE 1), **pas** au § 16.9 — le § 16.9 est la *matrice de couverture* des 133 exigences, qui ne comporte **aucune** mention de la pile. |
| `T3` | **Énoncé de comportement lié à la version** — `:111` | ✅ **CONFIRMÉ** — **tranché** : rendre **indépendant de la version** | `CAHIER_DES_CHARGES.md:111` porte « Or **Next.js 14** recherche `./app` **avant** `./src/app` ». C'est un **énoncé de comportement technique**, pas un relevé d'exécution : il justifie une **règle durable** (« le dossier racine `app/` est **interdit** dans ce projet », colonne « Correctif »). Après l'amendement, « Next.js 14 » y serait une **mention fausse** de la pile imposée. **Traitement retenu** : rendre la mention **neutre** (hunk `H4`), et laisser la justification **versionnée** dans le **code** (`src/app/serwist.ts:19-20`), qui est déjà **programmée pour re-mesure en `P9.4`** (cadrage § 2.4, « Deux citations supplémentaires »). Voir § 2.1, ligne `I-04`. |

### 1.1 Les **trous supplémentaires** trouvés par cet inventaire

| # | Trou trouvé | Verdict | Détail |
| :--- | :--- | :--- | :--- |
| `T4` | **§ 17 du CDC : la ligne `1772` est mal étiquetée** | ⚠️ **erreur de libellé du projet `P9.1`** | Le **Hunk 2** du projet annonce « **§ 16.9**, détail de la phase `P1`, ligne **1772** ». Or la ligne **1772** est la **contrainte n° 2 du § 17** (« Rappel des contraintes absolues ») — le § 17 commence à la ligne **1762** et le § 16.9 s'achève à **1760**. Le § 16.9 (matrice de couverture, **1734-1760**) ne comporte **aucune** mention de la pile : **la colonne `P1` de la matrice est un tableau de totaux**, pas une pile. **Le hunk est juste, son étiquette est fausse** → renommer en « § 17 — contrainte absolue n° 2 ». |
| `T5` | **§ 17 du CDC : la ligne `1772` n'est mentionnée par le projet que comme un renvoi externe** | 🕳 **hunk non listé** | Le projet `P9.1` (§ 5) traite le § 17 comme « externalisé dans `MASTER_PROMPT.md` » et ne propose **que** l'option `O1`/`O2` sur `MASTER_PROMPT.md:12`. Il **oublie** que le § 17 du CDC **lui-même** porte la même contrainte (ligne **1772**) — les **deux** occurrences doivent être alignées **ensemble**, sinon le CDC reste en désynchronisation avec son propre § 17. → hunk `H5` + `MP2`. |
| `T6` | **2 occurrences de version du CDC sont périmées (`v2.7`) et **jamais recalees** | 🕳 **hunk manquant** | `CAHIER_DES_CHARGES.md:1779` (« Le Cahier des Charges de Référence **v2.7** fait FOI ») et `:1796` (annexe : `\| \`CAHIER_DES_CHARGES.md\` \| Le présent CDC — source de vérité contractuelle \| **v2.7** \|`). Le CDC est en `2.29` : ces deux mentions sont **déjà fausses** avant l'amendement. Or le **précédent interne du CDC** (ligne **89**, corrections `v2.3`) impose : « Version du CDC portée à **v2.3** ; renvois actualisés dans `MASTER_PROMPT.md`, `CRITERES_ACCEPTATION.md` et **l'annexe** ». → hunks `H6`, `H7`, `CA1`, `MP1`. |
| `T7` | **`CRITERES_ACCEPTATION.md:9` porte `v2.3`** — renvoi de version périmé | 🕳 **hunk manquant** | `\| **Source de vérité** \| \`CAHIER_DES_CHARGES.md\` **v2.3** — Consolidée, Complète & Valide \|`. Même renvoi périmé, **explicitement visé** par le précédent `v2.3` (ligne 89). → hunk `CA1`. |
| `T8` | **`MASTER_PROMPT.md:5` porte `v2.25`** ; `AGENTS.md:10` et `PLAN.md:3` portent `CDC v2.29` | 🕳 **hunks manquants** | Renvois de version de la source de vérité : à recaler au même mouvement. → hunks `MP1`, `AG1`, `PL1`. |
| `T9` | **§ 7 du projet `P9.1` est périmé** | ⚠️ **action déjà exécutée — ne pas réappliquer** | Le § 7 (« Mise à jour strictement bornée du dossier de décision », 4 emplacements + 1 ligne de relevé) décrit une modification de `docs/MIGRATION_NEXT_16.md` **déjà appliquée** par la 2ᵉ passe de `P9.1` : les 4 emplacements (`:155`, `:547`, `:572`, `:628`) portent déjà « les **12** citations … **du code** », et le relevé « **Relevé vérifié le 12/12/2026** » est déjà en place (`:13-21`). **Ne pas réappliquer** ; § 6 du présent inventaire le remplace. |
| `T10` | **§ 7.1 du projet `P9.1` / § 7.1 du cadrage : « famille `P1` = 19 »** | ⚠️ **formulation imprécise** | Le total de la phase `P1` dans la matrice § 16.9 est **32** ; c'est la **case `FCT` × `P1`** qui vaut **19** (et le total `P2` vaut aussi **19** — d'où l'ambiguïté). Formulation à écrire : « la colonne `P1` de la matrice § 16.9 reste à **32** (dont **19** pour la famille `FCT`) ». |
| `T11` | **§ 3 du projet : l'emplacement des 4 règles normatives est **imprécis** (« à l'emplacement qui appartient à l'architecte ») | ⚠️ **à trancher** | Un hunk doit avoir un **emplacement exact**. Proposition : une nouvelle sous-section **§ 4.2 « Conséquences normatives de la pile imposée (`CDC v2.30`) »**, insérée entre la fin du tableau § 4.1 et le séparateur `---` qui précède le § 5 (ligne **261**) — **sans renuméroter** la section existante § 4.1, donc **sans casser** les nombreux renvois à `§4.1`. → hunk `H11`. |
| `T12` | **§ 3 du projet, Règle 3 : « `<Context.Provider>` (**10** occurrences / **7** fichiers / **7** éléments) »** | ⚠️ **à préciser** | Mesure reproductible : **10** *lignes* portent `.Provider` (14 correspondances brutes de la chaîne, car 3 lignes portent l'ouverture **et** la fermeture) ; **7** fichiers ; **7** éléments `<X.Provider>`. Formulation à écrire : « **7** éléments (`<X.Provider>`) dans **7** fichiers (**10** lignes) ». `forwardRef` : **9** fichiers / **19** sites ✔ ; `startTransition(async …)` : **3** emplacements ✔. |

> **Aucun** de ces trous ne remet en cause la **décision** du chef de projet (cible
> `next@16.4.6` + React 19) ni les **4 règles normatives** : ils portent sur la
> **couverture** et l'**exactitude** des hunks.

---

## 2. Inventaire **exhaustif** des renvois

### 2.1 Le CDC — `CAHIER_DES_CHARGES.md` (**1 799** lignes)

| ID | `fichier:ligne` | Extrait | Nature | Traitement |
| :--- | :--- | :--- | :--- | :--- |
| `I-01` | `CAHIER_DES_CHARGES.md:1` | `# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.29 CONSOLIDÉE & COMPLÈTE` | **(a)** version du document | **hunk** `H8` → `2.30` |
| `I-02` | `:11` | `\| **Version** \| **2.29** — Consolidée, Complète & Valide \|` | **(a)** version du document | **hunk** `H9` → `2.30` — ⚠️ **ligne 11, pas 13** (`T1`) |
| `I-03` | `:54` | `\| **2.29** \| 12/12/2026 \| **Traçabilité des décomposition de carton** \| …` | **(c)** enregistrement historique de l'amendement `v2.29` | **intact** — c'est la trace datée de l'amendement précédent ; la nouvelle ligne `2.30` s'insère **après** (hunk `H10`) |
| `I-04` | `:111` | `… Or Next.js 14 recherche \`./app\` **avant** \`./src/app\` : un dossier \`app/\` à la racine …` | **(a)** + **(e)** justification technique liée à la version | **hunk** `H4` — **rendre indépendant de la version** (`T3`) |
| `I-05` | `:226` | `\| Framework \| **Next.js 14+** (App Router, Server Actions) \| Full-stack, performant, PWA-ready \|` | **(a)** — **pile imposée** (tableau § 4) | **hunk** `H1` |
| `I-06` | `:259` | `\| 8 \| **Build webpack** (pas de Turbopack) pour la génération du Service Worker \| \`injectManifest\` s'exécute au moment du build \|` | **(a)** — garde-fou § 4.1 n° 8 | **hunk** `H2` — le projet est **conforme** (ligne exacte, ancre unique, texte « avant » exact) |
| `I-07` | `:1558` | `\| 1.1 \| Initialisation Next.js 14 (App Router) + TypeScript strict + Tailwind + Shadcn UI + Lucide \| \`§4\` \| … \|` | **(a)** — livrable 1.1 de la phase `P1` (**§ 16.3**, pas § 16.9) | **hunk** `H3` — **manquant** (`T2`) |
| `I-08` | `:1772` | `\| 2 \| Stack imposée: Next.js 14 App Router, TypeScript strict, … \|` | **(a)** — **§ 17**, contrainte absolue n° 2 (**pas** § 16.9) | **hunk** `H5` — libellé du projet **erroné** (`T4`), hunk **non listé** côté § 17 (`T5`) |
| `I-09` | `:1779` | `> Le Cahier des Charges de Référence v2.7 fait FOI. Chaque exigence y est identifiée` | **(e)** renvoi de version **périmé** | **hunk** `H6` → `v2.30` (`T6`) |
| `I-10` | `:1796` | `\| \`CAHIER_DES_CHARGES.md\` \| Le présent CDC — source de vérité contractuelle \| v2.7 \|` | **(e)** renvoi de version **périmé** (annexe) | **hunk** `H7` → `v2.30` (`T6`) |
| `I-11` | `:286`, `:382`, `:386` | `… **Règle normative (\`CDC v2.29\`)** …` · `… (CDC v2.28, complété par \`CDC v2.29\`) …` | **(c)** citations historiques de l'amendement `v2.29` | **intactes** — ce sont les textes normatifs introduits par `v2.29`, pas un renvoi de version courante |
| `I-12` | `:89` | `\| 2 \| Les renvois de version divergeaient après les corrections v2.2 \| Version du CDC portée à **v2.3** ; renvois actualisés dans \`MASTER_PROMPT.md\`, \`CRITERES_ACCEPTATION.md\` et l'annexe. …` | **(a)** **précédent interne** de recalage des renvois | **référence** — fonde `O1` (§ 4) et la liste `MP1`/`MP2`/`CA1`/`H6`/`H7` |
| `I-13` | `:247` | `> successeur maintenu de l'intégration Workbox/Next.js, stratégie **\`injectManifest\`** : le …` | mention **sans version** | **intacte** — le nom du paquet est commun aux versions |
| `I-14` | `:1554` | `**Objectif** : un projet Next.js fonctionnel, typé, bilingue, …` | mention **sans version** | **intacte** |
| `I-15` | `:254` | `\| 3 \| **Écritures (Server Actions, POST) en \`NetworkOnly\`** …` | garde-fou § 4.1 n° 3 | **intacte** — le mécanisme est conservé en 16 (cadrage § 2.4 : « `injectManifest` au build ») |
| `I-16` | `:467` | `## 1️⃣2️⃣ SCHÉMA DE BASE DE DONNÉES (PRISMA v2.14)` | **schéma** | **intact** — `v2.14` confirmé (§ 5) |

### 2.2 Les fichiers contractuels

| ID | `fichier:ligne` | Extrait | Nature | Traitement |
| :--- | :--- | :--- | :--- | :--- |
| `I-17` | `MASTER_PROMPT.md:12` | `2. Stack imposée : Next.js 14 App Router, TypeScript strict, Tailwind + Shadcn` | **(a)** pile imposée — **externalisation** de `CAHIER_DES_CHARGES.md:1772` | **hunk** `MP2` — **option `O1`** (cf. § 4) |
| `I-18` | `MASTER_PROMPT.md:5` | `SOURCE DE VÉRITÉ : Le Cahier des Charges de Référence v2.25 joint fait FOI.` | **(e)** renvoi de version **périmé** | **hunk** `MP1` → `v2.30` |
| `I-19` | `MASTER_PROMPT.md:13` | `UI, next-intl (FR/EN), PostgreSQL + Prisma (schéma v2.3 fourni), Dexie.js,` | **(e)** version de schéma **périmée** (`v2.3` vs `§12` en `v2.14`) | **à recaler** — même hunk que `MP2` (sinon le § 17 du CDC et son externalisation divergent sur le schéma) |
| `I-20` | `MASTER_PROMPT.md:30` | `RECETTE : Les 14 critères de CRITERES_ACCEPTATION.md sont bloquants — …` | **(e)** compteur **périmé** (`14` vs **16** `AC`) | **à recaler** — même hunk que `MP2` (le CDC dit « 16 critères » en `:1495` et `:1697`/`:1707`) |
| `I-21` | `CRITERES_ACCEPTATION.md:9` | `\| **Source de vérité** \| \`CAHIER_DES_CHARGES.md\` v2.3 — Consolidée, Complète & Valide \|` | **(e)** renvoi de version **périmé** | **hunk** `CA1` → `v2.30` (`T7`) |
| `I-22` | `CRITERES_ACCEPTATION.md:321` | `> Le **risque résiduel** \`next@14.2.35\` est accepté et documenté dans …` | **(b)** état **livré** / risque **résiduel accepté** | **intact en `v2.30`** — le risque n'est **levé** qu'en `P9.8` ; à recaler **en `P9.8`** |
| `I-23` | `AGENTS.md:10` | `- \`CAHIER_DES_CHARGES.md\` (**CDC v2.29**) fait **FOI**. Chaque exigence porte un identifiant` | **(e)** renvoi de version | **hunk** `AG1` → `CDC v2.30` (`T8`) |
| `I-24` | `AGENTS.md:41` | `\| Service Worker \| **Serwist** (\`injectManifest\`) — précache limité au shell, \`NetworkFirst\` + repli \`/pos\`, \`NetworkOnly\` sur POST, cache versionné par \`buildId\` \| \`§4.1\` \|` | mention **sans version** | **intacte** — le pipeline est **inchangé** (règle 4) |
| `I-25` | `PLAN.md:3` | `> Plan d'exécution derived du CDC v2.29 (\`CAHIER_DES_CHARGES.md\` §16). **48 sous-lots** répartis` | **(e)** renvoi de version | **hunk** `PL1` → `v2.30` (`T8`) — dépôt de l'architecte |
| `I-26` | `PLAN.md:87` | `\| \`P1.1\` \| Init Next.js 14 + TS strict + Tailwind/Shadcn/Lucide, design system claymorphic, \`formatFCFA()\` \| 1.1, 1.3, 1.5 \| …` | **(c)** libellé d'un sous-lot **livré** (`P1.1`, 18/11/2026) | **intact** — c'est le **livré**, il ne se réécrit pas ; le CDC amendé décrit la pile **cible** |
| `I-27` | `PLAN.md:232`, `:283` | `… risque résiduel \`next@14.2.35\` …` · `… décision du chef de projet, **aucune** migration exécutée …` | **(c)** journal de plan | **intact** |
| `I-28` | `PLAN.md:355`, `:359` | `\| \`P9.4\` \| **Migration Next 16 — couche requête** …` · `\| \`P9.8\` \| … le risque \`next@14.2.35\` est **levé** …` | **(a)** — **programme** de la phase 9 | **intact** — déjà conforme au projet |
| `I-29` | `PLAN.md:353` | `\| \`P9.2\` \| **Amendement CDC v2.30** — la **pile imposée** (§ 2) passe à \`next@16.4.6\` + **React 19** ; …` | **(e)** renvoi **erroné** : la pile imposée est au **§ 4**, pas au « § 2 » (§ 2 = glossaire) | **à recaler** (hors périmètre `P9.2`, dépôt de l'architecte) — cf. § 6 |
| `I-30` | `TEMPLATE_RECU.md` | — | aucune mention | **intact** |

### 2.3 Les documents de livraison — `README.md` et `docs/**` — **(b) / (c) / (e)**

> **Périmètre `P9.2` :** le brief interdit de modifier `docs/**`. Ces mentions sont
> **consignées** comme **renvois à recaler**, avec le lot et le déclencheur.

| ID | `fichier:ligne` | Extrait | Nature | Traitement |
| :--- | :--- | :--- | :--- | :--- |
| `I-31` | `README.md:16` | `\| **Pile** \| Next.js 14 (App Router) · React 18 · TypeScript strict · Prisma 5 · …` | **(b)** état **livré** | **intact en `P9.2`** ; à recaler **en `P9.8`**, après la migration |
| `I-32` | `README.md:265` | `│  Next.js 14 — App Router                                      │` | **(b)** état livré (ASCII) | idem `I-31` |
| `I-33` | `README.md:280` | `\| **Framework** \| Next.js 14, App Router, Server Components \| Rendu serveur par défaut ; …` | **(b)** état livré | idem `I-31` |
| `I-34` | `README.md:386`, `:389` | `### 8.3 Le risque résiduel \`next@14.2.35\`` · `**2** portées par \`next@14.2.35\` ; la troisième …` | **(b)** risque résiduel **vivant** | **intact** — le risque est levé en `P9.8` |
| `I-35` | `docs/SIGNOFF.md:35` | `\| **Pile technique** \| Next.js 14 (App Router) · React 18 · TypeScript strict · Prisma 5.22 · …` | **(b)** état livré | **intact en `P9.2`** ; recaler en `P9.8` |
| `I-36` | `docs/SIGNOFF.md:434`, `:439`, `:476`, `:482`, `:498`, `:517`, `:555` | risque résiduel `next@14.2.35` accepté / décision « ne pas majorer » | **(b)** + **(c)** | **intact** — décision **assumée** au 12/12/2026, historique et sign-off |
| `I-37` | `docs/SIGNOFF.md:16`, `docs/RECETTE.md:12` | bandeau « Mise à jour » des documents de recette | **(c)** | **intact** |
| `I-38` | `docs/QUALITE.md:818`, `:819` | `\| \`next\` \| 14.2.35 \| **14.2.35** \| **inchangé** — voir §6.2 \|` · `\| \`react\` / \`react-dom\` \| 18.3.1 \| **18.3.1** \| **inchangés** \|` | **(b)** état livré (tableau des dépendances) | **intact en `P9.2`** ; recaler en `P9.3`/`P9.8` |
| `I-39` | `docs/QUALITE.md:64`, `:98`, `:794`, `:859`, `:867`, `:879`, `:898`, `:906`, `:909`, `:924`, `:925`, `:981`, `:999`, `:1024`, `:1165`, `:1167`, `:1184` | analyse d'exposition, `npm audit`, décisions `Q-03` | **(b)** + **(c)** | **intact** — analyse de la pile **livrée** |
| `I-40` | `docs/QUALITE.md:1027`, `:1028` | `les **RSC**. Or le CDC impose la pile « **Next.js 14 App Router** » (§ 2 de la pile imposée ; le tableau des technologies mentionne « Next.js 14+ ») : la` | **(e)** mention **fausse** après l'amendement + **faux renvoi de section** (§ 2 = glossaire, la pile est au § 4) | **renvoi à recaler** (passe bornée `docs/**`, § 6) |
| `I-41` | `docs/GUIDE_ADMIN.md:729` | `\| \`next@14.2.35\` — **2 vulnérabilités** assumées … Migration vers \`next@16.4.6\` (hors pile CDC) **à arbitrer** après le sign-off \|` | **(b)** + **(e)** (« hors pile CDC » devient faux) | **renvoi à recaler** en `P9.8` |
| `I-42` | `docs/RECETTE.md:328` | `> **Suite — sous-lot \`P8.5\` (§ 4.10)** : le risque résiduel \`next@14.2.35\`` | **(c)** journal | **intact** |
| `I-43` | `docs/MIGRATION_CADRAGE.md` (**14** occurrences : `:53`, `:206`, `:256`, `:396`, `:406`, `:452`, `:630`, `:802`, `:803`, `:840`, `:859`, `:863`, `:916`, `:930`) | relevé, arbitrages, tableau du projet d'amendement | **(c)** document de cadrage **daté** | **intact** — il **fonde** l'amendement ; ses § 7.1/§ 7.4 seront **mis à jour** par l'architecte après application (cf. § 6) |
| `I-44` | `docs/MIGRATION_NEXT_16.md` (**25** occurrences) | dossier de décision du 12/12/2026 | **(c)** | **intact** — sauf `:670` ci-dessous |
| `I-45` | `docs/MIGRATION_NEXT_16.md:670` | `\| \`Q6\` \| **L'amendement CDC v2.30 est-il acceptable dans le cycle de gestion ?** \| Le CDC est en **v2.29** ; le § 2 impose \`next@14\` + React 18 \| …` | **(e)** mention **fausse** après l'amendement | **renvoi à recaler** |
| `I-46` | `docs/MIGRATION_NEXT_16.md:494`, `:518`, `:541`, `:40` | « Le CDC § 2 impose \`next@14\` + React 18 » · « la pile imposée du § 2 » | **(e)** **faux renvoi de section** (§ 2 = glossaire ; la pile est au **§ 4**) | **renvoi à recaler** |
| `I-47` | `docs/RECETTE.md:448`, `docs/DURCISSEMENT.md:112`, `docs/COUVERTURE.md:460`, `docs/SIGNOFF.md:316` | `> **Amendement CDC v2.29 en préparation par l'architecte** (règle normative : *une* trace par opération) — **ratification en attente** : …` | **(e)** mention **périmée** — l'amendement `v2.29` est **appliqué** (en-tête `2.29`, historique `:54`) | **renvoi à recaler** (§ 6) — **périmé avant l'amendement**, non causé par lui |
| `I-48` | `SUIVI.md` (**18** occurrences : `:13`, `:25`, `:152`, `:158`, `:172`, `:247`, `:250`, `:283`, `:285`, `:287`, `:289`, `:308`, `:329`, `:334`, `:337`, `:338`, `:341`, `:404`) | journal de livraison | **(c)** | **intact** — journal daté ; l'entrée `P9.2` sera écrite par l'architecte |
| `I-49` | `.opencode/p91-cdc-v230-draft.md`, `.opencode/p91-brief.md`, `.opencode/p91-corrections-brief.md`, `docs/MIGRATION_CADRAGE.md` § 7 | projet d'amendement | **(c)** | **intact** — le projet est **supersédé** par le présent inventaire |

### 2.4 Le code — commentaires qui désignent un emplacement de la version 14 — **(d)**

> **Hors `P9.2`** : ces mentions sont **re-mesurées** en `P9.4` (couche requête) et
> `P9.6` (PWA). Elles sont **consignées**, pas touchées. Le CDC **ne** les mentionne
> pas : aucune de ces lignes ne devient *fausse* du fait de l'amendement, car elles
> décrivent le **comportement mesuré** de la version **installée**.

| ID | `fichier:ligne` | Nature | Traitement |
| :--- | :--- | :--- | :--- |
| `I-50` | `next.config.mjs:2`, `:5`, `:11`, `:83`, `:207`, `:213` | commentaire de configuration — « Next.js 14 », « `next@14.2.35` » | **(d)** — re-mesuré en `P9.4` / `P9.6` |
| `I-51` | `src/middleware.ts:62`, `:78`, `:184`, `:207`, `:299` | comportement de borne de corps | **(d)** — `P9.4` |
| `I-52` | `src/lib/access-protocol.ts:34`, `:216`, `:221`, `:272`, `:294` | idem | **(d)** — `P9.4` |
| `I-53` | `src/app/serwist.ts:19`, `:20` | « Next 14 recherche le dossier \`app\` **à la racine du projet avant** \`src/app\` » + citation `next/dist/lib/find-pages-dir.js` | **(d)** — c'est **ici** que se vérifie le fait que `T3` rend neutre dans le CDC — re-mesuré en `P9.4` |
| `I-54` | `src/app/manifest.ts:11` | « Next 14 sert \`app/manifest.ts\` à l'adresse \`/manifest.webmanifest\` » | **(d)** — `P9.4` |
| `I-55` | `src/lib/__tests__/p75-local-surface.test.ts` (**5**), `p75-surface-contract.test.ts` (**3**), `middleware-protocol.test.ts` (**1**) | justifications de test | **(d)** — `P9.4` |
| `I-56` | `src/lib/quality/check-todos.ts` / `scripts/check-docs.ts:85` | « Next 14 le sert … » | **(d)** — `P9.4` |
| `I-57` | `package.json:54`, `:57`, `:58`, `:68` | `"next": "14.2.35"`, `"react": "18.3.1"`, `"react-dom": "18.3.1"`, `"@types/react": "18.3.18"` | **(b)** état livré | **intact** — la montée est `P9.3` |

### 2.5 Récapitulatif chiffré de l'inventaire

**Motif de recherche canonique** (une seule commande, reproductible) :

```bash
rg -o "Next\.js ?14|Next\.js 14\+|next@14|14\.2\.35|React ?18|react@18|18\.3\.1|next 14|Next 14" \
   --glob '!node_modules' --glob '!.git' --glob '!.next' --glob '!package-lock.json' \
   --glob '!.opencode/**' .
# → 159 occurrences sur 138 lignes, dans 23 fichiers
```

| Fichier | Lignes | Occ. | Axe | Traitement |
| :--- | ---: | ---: | :--- | :--- |
| `docs/MIGRATION_NEXT_16.md` | **25** | 30 | (c) dossier de décision daté · **1** (e) `:670` | intact, sauf `:670` → renvoi à recaler |
| `docs/QUALITE.md` | **21** | 24 | (b) analyse d'exposition de la pile **livrée** · **2** (e) `:1027`-`:1028` | intact, sauf `:1027`-`:1028` → renvoi à recaler |
| `SUIVI.md` | **18** | 29 | (c) journal | intact |
| `docs/MIGRATION_CADRAGE.md` | **14** | 14 | (c) cadrage daté | intact |
| `docs/SIGNOFF.md` | **10** | 11 | (b) pile livrée + risque résiduel | intact → `P9.8` |
| `next.config.mjs` | **6** | 6 | (d) commentaires de configuration | intact → `P9.4` / `P9.6` |
| `src/middleware.ts` | **5** | 5 | (d) comportement de borne | intact → `P9.4` |
| `src/lib/__tests__/p75-local-surface.test.ts` | **5** | 5 | (d) justifications de test | intact → `P9.4` |
| `src/lib/access-protocol.ts` | **5** | 5 | (d) comportement de borne | intact → `P9.4` |
| `README.md` | **5** | 6 | (b) pile livrée + risque résiduel | intact → `P9.8` |
| `PLAN.md` | **5** | 5 | (c) sous-lots livrés · (a) phase 9 | intact (hunk `PL1` seul) |
| `package.json` | **4** | 4 | (b) versions installées | intact → `P9.3` |
| `CAHIER_DES_CHARGES.md` | **4** | 4 | (a) **pile imposée** | **4 hunks** `H1`, `H3`, `H4`, `H5` |
| `src/lib/__tests__/p75-surface-contract.test.ts` | **3** | 3 | (d) | intact → `P9.4` |
| `src/lib/__tests__/middleware-protocol.test.ts` | **1** | 1 | (d) | intact → `P9.4` |
| `src/app/serwist.ts` | **1** | 1 | (d) « Next 14 recherche le dossier `app` … » | intact → `P9.4` (cf. `T3`) |
| `src/app/manifest.ts` | **1** | 1 | (d) | intact → `P9.4` |
| `scripts/check-docs.ts` | **1** | 1 | (d) | intact → `P9.4` |
| `MASTER_PROMPT.md` | **1** | 1 | (a) **pile imposée** | **hunk** `MP2` |
| `docs/RECETTE.md` | **1** | 1 | (c) journal | intact |
| `docs/GUIDE_ADMIN.md` | **1** | 1 | (b) + (e) « hors pile CDC » | intact → renvoi à recaler |
| `CRITERES_ACCEPTATION.md` | **1** | 1 | (b) risque résiduel accepté | intact → `P9.8` |
| `AGENTS.md` | **0** | 0 | — **aucune** mention de la pile | hunk `AG1` (renvoi de **version** `CDC v2.29`, hors motif) |
| `TEMPLATE_RECU.md` | **0** | 0 | — | intact |
| **TOTAL** | **138** | **159** | | **4** hunks CDC + **1** `MP2` + **16** hunks au total |

> **13** lignes portent **2+** correspondances (excédent **21**) : les
> formulations `next@14.2.35` et `Next.js 14 App Router` cumulent 2 motifs.
> Les deux compteurs sont fournis pour que le tiers puisse reproduire **l'un ou
> l'autre** sans se tromper d'interprétation.

| Axe | Lignes | Détail (une **ligne** = un axe dominant ; `(e)` est un **surcouche**) |
| :--- | ---: | :--- |
| **(a)** mention de la **pile imposée** | **6** | CDC **4** (`:111` `:226` `:1558` `:1772`) · `MASTER_PROMPT.md` **1** (`:12`) · `PLAN.md` **1** (`:355`, programme de la phase 9) |
| **(b)** mention de l'état **livré** | **43** | `docs/QUALITE.md` **21** · `docs/SIGNOFF.md` **10** · `README.md` **5** · `package.json` **4** · `docs/GUIDE_ADMIN.md` **1** · `docs/RECETTE.md` **1** · `CRITERES_ACCEPTATION.md` **1** |
| **(c)** mention **historique** (journal, dossier daté, sous-lot livré) | **60** | `docs/MIGRATION_NEXT_16.md` **25** · `SUIVI.md` **18** · `docs/MIGRATION_CADRAGE.md` **14** · `PLAN.md` **3** |
| **(d)** commentaire de code désignant la version 14 | **28** | `next.config.mjs` **6** · `src/middleware.ts` **5** · `src/lib/access-protocol.ts` **5** · `p75-local-surface.test.ts` **5** · `p75-surface-contract.test.ts` **3** · `src/app/serwist.ts` **1** · `src/app/manifest.ts` **1** · `scripts/check-docs.ts` **1** · `middleware-protocol.test.ts` **1** |
| **Reste** | **1** | `PLAN.md:359` (`P9.8` — levée du risque `next@14.2.35`) — **(a)/(b)** |
| **TOTAL** | **138** lignes = **159** occurrences | **6 + 43 + 60 + 28 + 1 = 138** ✔ |
| **(e)** surcouche : renvois **périmés** ou mentions **fausses** après amendement | **11** | CDC **2** (`v2.7` `:1779`, `:1796`) · contractuels **4** (`MASTER_PROMPT.md:5` `v2.25` · `CRITERES_ACCEPTATION.md:9` `v2.3` · `AGENTS.md:10` `CDC v2.29` · `PLAN.md:3` `CDC v2.29`) · `docs/**` **5** (`QUALITE.md:1027`-`:1028` · `GUIDE_ADMIN.md:729` · `MIGRATION_NEXT_16.md:670`) |

> **Aucun** `AGENTS.md` ni `TEMPLATE_RECU.md` ne cite la **pile** : `AGENTS.md` ne
> porte que le renvoi de **version** `CDC v2.29` (hunk `AG1`), `TEMPLATE_RECU.md`
> **0** mention.

---

## 3. Liste **déﬁnitive** des hunks

> **Règle d'application** : chaque hunk est appliqué par **ancre** (chaîne
> **unique**, vérifiée par `rg -cF` = **1** dans son fichier) — **jamais** par
> numéro de ligne. Les numéros de ligne indiqués sont ceux du fichier **avant**
> application (état `v2.29`).
>
> **Ordre** : `H1`→`H9` (substitutions) · `H10`, `H11` (insertions) · `MP1`/`MP2` ·
> `AG1` · `CA1` · `PL1`. L'ordre est **indifférent** (ancres uniques, aucune
> occurrence imbriquée).

### 3.1 Hunks dans `CAHIER_DES_CHARGES.md`

---

#### **H1** — § 4, tableau « Stack technique obligatoire » — ligne **226**

- **Ancre** : `| Framework | **Next.js 14+** (App Router, Server Actions) | Full-stack, performant, PWA-ready |`
- **Vérification projet `P9.1`** : ✅ **conforme** (ligne, ancre, « avant » exacts)

**Avant**
```
| Framework | **Next.js 14+** (App Router, Server Actions) | Full-stack, performant, PWA-ready |
```

**Après**
```
| Framework | **Next.js 16.4.6** (App Router, Server Actions) + **React 19** | Full-stack, performant, PWA-ready — cible de sécurité figée (la série `14.x` ne reçoit plus de correctif) ; les conséquences de la pile sont consignées en `v2.30` |
```

**Justification** — règle normative « **pile imposée reproductible** » : une
consigne « `next@16+` » serait réinterprétée à chaque montée ; `16.4.6` est la
version **gelée** par le chef de projet (12/12/2026). La pile du § 4 est la
**source** de la pile du § 17 et de `MASTER_PROMPT.md` — elle doit donc être
formulée **une seule fois**, de façon **exacte**.

---

#### **H2** — § 4.1, garde-fou n° 8 — ligne **259**

- **Ancre** : `| 8 | **Build webpack** (pas de Turbopack) pour la génération du Service Worker | \`injectManifest\` s'exécute au moment du build |`
- **Vérification projet `P9.1`** : ✅ **conforme** (ligne, ancre, « avant » exacts)

**Avant**
```
| 8 | **Build webpack** (pas de Turbopack) pour la génération du Service Worker | `injectManifest` s'exécute au moment du build |
```

**Après**
```
| 8 | **Build webpack** (pas de Turbopack) pour la génération du Service Worker — le build de production porte **explicitement** le drapeau `--webpack` (`next build --webpack`), y compris sur `next@16` où Turbopack est le moteur par défaut | `injectManifest` s'exécute au moment du build ; le drapeau `--webpack` est **la** garantie que le Service Worker est bien produit par le pipeline webpack, et non par une route handler Turbopack (`CDC v2.30`) |
```

**Justification** — argument de **vérifiabilité** détaillé en § 5.4.

---

#### **H3** — § 16.3, livrable **1.1** (phase `P1`) — ligne **1558** — 🕳 **NOUVEAU** (`T2`)

- **Ancre** : `| 1.1 | Initialisation Next.js 14 (App Router) + TypeScript strict + Tailwind + Shadcn UI + Lucide | \`§4\` | \`strict: true\`, \`noUncheckedIndexedAccess\` |`
- **Vérification projet `P9.1`** : ❌ **absent** — hunk manquant

**Avant**
```
| 1.1 | Initialisation Next.js 14 (App Router) + TypeScript strict + Tailwind + Shadcn UI + Lucide | `§4` | `strict: true`, `noUncheckedIndexedAccess` |
```

**Après**
```
| 1.1 | Initialisation Next.js 16.4.6 (App Router, React 19) + TypeScript strict + Tailwind + Shadcn UI + Lucide | `§4` | `strict: true`, `noUncheckedIndexedAccess` |
```

**Justification** — le livrable **1.1** de la phase `P1` décrit l'**initialisation**
du projet : il porte la **pile** au même titre que le § 4 et le § 17. Laissé en
l'état, il décrirait une initialisation sur `Next.js 14` alors que la pile imposée
devient `16.4.6` — une **incohérence interne** au CDC.

> **Correction de libellé** : cette ligne est au **§ 16.3** (PHASE 1), **pas** au
> § 16.9. Le § 16.9 est la *matrice de couverture* : elle ne comporte **aucune**
> mention de la pile.

---

#### **H4** — § « Corrections appliquées en v2.6 », ligne 3 — ligne **111** — 🕳 **NOUVEAU** (`T3`)

- **Ancre** : `Or Next.js 14 recherche \`./app\` **avant** \`./src/app\``
- **Vérification projet `P9.1`** : ❌ **absent** — point non tranché par l'architecte

**Avant**
```
| 3 | Le livrable 1.10 situait le Service Worker dans `app/sw.ts` (racine). Or Next.js 14 recherche `./app` **avant** `./src/app` : un dossier `app/` à la racine — même ne contenant que le SW — **prend la place de `src/app/`** et supprime **toutes** les routes App Router (constaté empiriquement lors de `P1.5` : le build ne listait plus que la 404 du Pages Router) | Le Service Worker est implanté dans **`src/app/sw.ts`** (avec `src/app/serwist.ts` + `src/app/serwist.json` pour la configuration) ; le dossier racine `app/` est **interdit** dans ce projet | Correction appliquée avant livraison ; la PWA est installée **sans** sacrifier les routes App Router |
```

**Après**
```
| 3 | Le livrable 1.10 situait le Service Worker dans `app/sw.ts` (racine). Or `next` — quelle que soit sa version — recherche `./app` **avant** `./src/app` : un dossier `app/` à la racine — même ne contenant que le SW — **prend la place de `src/app/`** et supprime **toutes** les routes App Router (constaté empiriquement lors de `P1.5` : le build ne listait plus que la 404 du Pages Router) | Le Service Worker est implanté dans **`src/app/sw.ts`** (avec `src/app/serwist.ts` + `src/app/serwist.json` pour la configuration) ; le dossier racine `app/` est **interdit** dans ce projet | Correction appliquée avant livraison ; la PWA est installée **sans** sacrifier les routes App Router |
```

**Justification — arbitrage rendu** : la colonne « Correctif » porte une **règle
durable** (« le dossier racine `app/` est **interdit** dans ce projet ») ; seule la
**justification** de la colonne « Défaut constaté » était liée à une version.
Rendre la mention **neutre** préserve la règle, supprime la mention fausse, et
**transfère** la justification versionnée dans le code (`src/app/serwist.ts:19-20`),
où elle est **déjà programmée pour re-mesure en `P9.4`**. Le CDC ne décrit plus
un détail d'implémentation du framework, mais **l'invariant** du projet.

---

#### **H5** — § 17, contrainte absolue n° 2 — ligne **1772** — ⚠️ **libellé du projet à corriger** (`T4`, `T5`)

- **Ancre** : `| 2 | Stack imposée : Next.js 14 App Router, TypeScript strict,`
- **Vérification projet `P9.1`** : ⚠️ **ligne et texte « avant » exacts**, mais **libellé de section faux** : la ligne **1772** est la contrainte n° 2 du **§ 17** (« Rappel des contraintes absolules », § 17 → lignes **1762**-1790), **pas** le « § 16.9, détail de la phase `P1` ». Le § 16.9 (matrice de couverture, **1734-1760**) ne comporte **aucune** mention de la pile.

**Avant**
```
| 2 | Stack imposée : Next.js 14 App Router, TypeScript strict, Tailwind + Shadcn UI, `next-intl` (FR/EN), PostgreSQL + Prisma (schéma `§12`), Dexie.js, `Serwist` (Service Worker), `@zxing/library`, Framer Motion, Web Audio / Vibration API |
```

**Après**
```
| 2 | Stack imposée : Next.js 16.4.6 App Router (React 19), TypeScript strict, Tailwind + Shadcn UI, `next-intl` (FR/EN), PostgreSQL + Prisma (schéma `§12`), Dexie.js, `Serwist` (Service Worker), `@zxing/library`, Framer Motion, Web Audio / Vibration API |
```

**Justification** — le § 17 est **externalisé** dans `MASTER_PROMPT.md` : les deux
occurrences doivent être modifiées **ensemble** (hunks `H5` + `MP2`), sinon le CDC
renverrait à un contrat d'exécution désynchronisé — et le § 17 pointerait lui-même
vers une pile désynchronisée.

---

#### **H6** — § 17, « Règle de sources » — ligne **1779** — 🕳 **NOUVEAU** (`T6`)

- **Ancre** : `> Le Cahier des Charges de Référence v2.7 fait FOI.`
- **Vérification projet `P9.1`** : ❌ **absent**

**Avant**
```
> Le Cahier des Charges de Référence v2.7 fait FOI. Chaque exigence y est identifiée
```

**Après**
```
> Le Cahier des Charges de Référence v2.30 fait FOI. Chaque exigence y est identifiée
```

**Justification** — renvoi de version **périmé** (`v2.7` alors que le CDC est en
`2.29`) : le § 17 est le **contrat d'exécution** de l'agent ; il doit citer la
version **courante**. Recalé au même mouvement que l'en-tête (§ precedent
interne, ligne **89**).

---

#### **H7** — Annexe « Index des fichiers du projet » — ligne **1796** — 🕳 **NOUVEAU** (`T6`)

- **Ancre** : `| \`CAHIER_DES_CHARGES.md\` | Le présent CDC — source de vérité contractuelle | v2.7 |`
- **Vérification projet `P9.1`** : ❌ **absent**

**Avant**
```
| `CAHIER_DES_CHARGES.md` | Le présent CDC — source de vérité contractuelle | v2.7 |
```

**Après**
```
| `CAHIER_DES_CHARGES.md` | Le présent CDC — source de vérité contractuelle | v2.30 |
```

**Justification** — l'annexe récapitule la **version** de chaque fichier
contractuel ; elle est **explicitement visée** par le précédent interne du CDC
(ligne **89** : « renvois actualisés dans `MASTER_PROMPT.md`,
`CRITERES_ACCEPTATION.md` **et l'annexe** »). `v2.7` est **périmé depuis v2.8**.

---

#### **H8** — Titre du document — ligne **1** — ⚠️ **numéro de ligne du projet erroné** (`T1`)

- **Ancre** : `# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.29 CONSOLIDÉE & COMPLÈTE`
- **Vérification projet `P9.1`** : ⚠️ ligne **1** exacte ; le projet annonce « lignes **1** et **13** » pour les **deux** versions (la 2ᵉ est la **11** — cf. `H9`).

**Avant**
```
# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.29 CONSOLIDÉE & COMPLÈTE
```

**Après**
```
# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.30 CONSOLIDÉE & COMPLÈTE
```

**Justification** — la version en tête est le **premier** identifiant de version du
document ; elle doit correspondre à la ligne « Version » (`H9`) et à l'annexe
(`H7`).

---

#### **H9** — Métadonnée « Version » — ligne **11** — ⚠️ **à corriger : 11, pas 13** (`T1`)

- **Ancre** : `| **Version** | **2.29** — Consolidée, Complète & Valide |`
- **Vérification projet `P9.1`** : ⚠️ **texte « avant » exact**, **numéro de ligne faux** : `2.29` est en **11** ; la ligne **13** est `| **Usage** | Référence unique en cas d'incompréhension … |`.

**Avant**
```
| **Version** | **2.29** — Consolidée, Complète & Valide |
```

**Après**
```
| **Version** | **2.30** — Consolidée, Complète & Valide |
```

**Justification** — métadonnée de version du document (cf. `H8`).

---

#### **H10** — Historique des révisions : **nouvelle** ligne `2.30` — insertion **après** la ligne **54**

- **Ancre** (ligne d'insertion) : `| **2.29** | 12/12/2026 | **Traçabilité des décomposition de carton** |` — **unique** dans le fichier (`rg -cF` = 1)
- **Vérification projet `P9.1`** : ✅ **conforme** (ancre et emplacement exacts)

**Avant** (ligne **54**, inchangée)
```
| **2.29** | 12/12/2026 | **Traçabilité des décomposition de carton** | … |
```

**Après** — **la ligne `2.30` est insérée entre la ligne `2.29` et la ligne vide qui suit**
```
| **2.30** | 12/12/2026 | **Migration de la pile imposée — `next@16.4.6` + React 19** | Le CDC imposait « Next.js 14+ » au § 4 et « Next.js 14 App Router » au § 17 — une pile **définitivement non corrigeable** : `14.2.35` est la **dernière** version `14.x` jamais publiée, et les **26** avis de la série couvrent une plage (`<= 16.3.0-preview.10`) qu'aucune `14.x` ne franchit. Le **chef de projet** a tranché le **12/12/2026** : « je choisis la migration planifiée vers une version plus stable de `next` », cible gelée **`next@16.4.6`** + **React 19**. Le relevé des points de contact réels, les **deux** arbitrages ouverts (`webpack` vs Turbopack · `middleware` vs `proxy`) et les **invariants gelés** de revalidation sont consignés dans [docs/MIGRATION_CADRAGE.md](MIGRATION_CADRAGE.md) ; le dossier de décision est [docs/MIGRATION_NEXT_16.md](MIGRATION_NEXT_16.md) | `NFR-01` `NFR-05` `SEC-01` `SEC-05` §2 §4.1 §16.1 §16.9 | **Documentation seule** — **aucun** changement de schéma (Prisma reste **v2.14** ; `AuditLog` reste append-only) ; **aucune** exigence nouvelle (`NFR-01`, `NFR-05`, `SEC-01`, `SEC-05` sont **invoquées**, pas modifiées) ; **aucun** compteur global modifié (**133** exigences · **16** `AC`) ; **aucun** changement de comportement métier (`RG-001` → `RG-030` intacts) ; **aucun** changement du format de reçu (§ 13.1), du seed (§ 14) ni de la matrice de couverture (§ 16.9). **Conséquences normatives consignées** : ① **API de requête asynchrones** — `params`, `searchParams`, `cookies()`, `headers()` ne sont plus accessibles **synchrone** (la compatibilité temporaire de la 15 est retirée) ; la correction est **obligatoire** à la compilation ; ② **middleware conservé, `proxy` écarté** — `next@16` **déprécie** le nom `middleware` et l'export `middleware` sans les **supprimer**, et son guide prescrit de **conserver `middleware`** pour rester en runtime **`edge`** : le projet conserve `src/middleware.ts` en **Edge**, et la **contrainte d'imports** (« ni Prisma, ni `bcryptjs`, ni la configuration Auth.js ») est **préservée** — la garantie de sécurité de `SEC-01`/`SEC-05` n'est pas affaiblie ; le renommage en `proxy` (runtime `nodejs` **non configurable**) est **écarté** et **consigné** ; ③ **dépréciations React 19** — `forwardRef` (**9** fichiers, **19** sites) et `<Context.Provider>` (**7** éléments dans **7** fichiers) restent **supportés** : leur traitement est une **dette**, pas un blocage ; le **seul** changement de **comportement** est celui de `startTransition(async …)` (**3** emplacements), dont l'indicateur d'« en cours » doit être **re-mesuré** ; ④ **Serwist — pipeline inchangé** — `@serwist/next` + `injectManifest` **au build**, `swDest: "public/sw.js"`, `swUrl: "/sw.js"` : les **8** garde-fous du § 4.1 sont **préservés** tels quels, le garde-fou n° 8 étant désormais garanti par le drapeau explicite `--webpack` ; ⑤ **`experimental.serverActions.bodySizeLimit`** (borne de traitement **256 Kio**) et **`generateBuildId`** (versionnage des caches du Service Worker, garde-fou n° 5) sont **conservés** en 16 ; ⑥ les **suppressions dures** de React 19 (`ReactDOM.render`, `propTypes`, `defaultProps`, `useRef()` sans argument, `element.ref`, `createFactory`, `useFormState`, `string refs`, `react-dom/test-utils`) sont **absentes** du code livré (**0** occurrence mesurée) | La pile imposée devient **corrigeable** et **reproductible** ; la migration est **une opération rejouable et comparable** : les invariants gelés (les **8** garde-fous, la suite, les **42** entrées de campagne re-mesurées une par une, `db:verify` **137/137** après chacune) fournissent la **base de comparaison** de la revalidation, et **aucun** comportement métier n'a bougé |
```

> **Note de rédaction** : la colonne « Exigences / renvois » du projet porte
> `§2` — à **corriger en `§4`** (§ 2 = *glossaire*, la pile imposée est au § 4).
> De même, la colonne « Impact » mentionne « les **42** entrées de campagne » :
> c'est **exact** (42 entrées dans la table de référence, cadrage § 6.3) ; le runner
> `scripts/replay-proofs.sh` exécute **46** itérations (42 + **4** décalages
> d'horloge : `0`, `1`, `45`, `400` jours) — ne pas confondre les deux nombres.

---

#### **H11** — Nouvelle sous-section **§ 4.2** — insertion **avant** la ligne **263** — 🕳 **NOUVEAU** (`T11`)

- **Ancre** (bloc d'insertion, **unique** — `rg -cF` = **1** sur le bloc 3 lignes) :
  ```
  | 8 | **Build webpack** (pas de Turbopack) pour la génération du Service Worker | `injectManifest` s'exécute au moment du build |

  ---
  ```
- **Emplacement** : la sous-section est insérée **entre** la dernière ligne du tableau § 4.1 (ligne **259**) et le séparateur `---` (ligne **261**) — soit **après** la ligne **260** (ligne vide), **avant** la ligne **261**. Le séparateur `---` appartient à la **fin** du § 4 : la sous-section § 4.2 doit donc le **précéder**, et non le suivre.
- **Alternative d'ancrage** (si l'éditeur exige une ancre d'une seule ligne) : `## 5️⃣ CONTRAINTES CONTEXTUELLES CAMEROUN (CTX)` — **unique** (`rg -cF` = 1) — en insérant **avant** elle, puis en **déplaçant** le `---` au-dessus de la sous-section. Le résultat est identique.
- **Vérification projet `P9.1`** : ❌ **absent** — le projet dit « à l'emplacement qui appartient à l'architecte (`P9.2`) », ce qui n'est **pas applicable** par un tiers.

**Avant** (lignes **259**-**263**, pour repère)
```
| 8 | **Build webpack** (pas de Turbopack) pour la génération du Service Worker | `injectManifest` s'exécute au moment du build |

---

## 5️⃣ CONTRAINTES CONTEXTUELLES CAMEROUN (CTX)
```

**Après** — **la sous-section § 4.2 est insérée entre la ligne `| 8 | … |` et le séparateur `---`**
```
| 8 | **Build webpack** (pas de Turbopack) pour la génération du Service Worker | `injectManifest` s'exécute au moment du build |

### 4.2. Conséquences normatives de la pile imposée (`CDC v2.30`)

> Ces quatre règles **précisent** le comportement de la pile imposée du § 4 et du
> § 4.1. Elles ne portent **aucun identifiant d'exigence** (`RG-`, `FCT-`, `NFR-`,
> `UI-`, `I18N-`, `SEC-`, `CTX-`) : le compteur global reste à **133** exigences et
> **16** `AC` — **aucune** exigence n'est créée, étendue ou reformulée.

**Règle 1 — API de requête asynchrones.** L'accès aux données de requête (`params`,
`searchParams`, `cookies()`, `headers()`) est **asynchrone**. Toute page, Server
Action ou route handler lit ces API par `await`. La compatibilité synchrone de la
version 15 est **retirée** : l'accès synchrone est un **défaut de compilation**,
jamais un comportement toléré.

**Règle 2 — `middleware` conservé, `proxy` écarté.** La protection des routes est
assurée par `src/middleware.ts`, exécuté en runtime **`edge`**. Le graphe d'imports
du middleware **ne doit** contenir **ni Prisma, ni `bcryptjs`, ni la configuration
Auth.js** — garantie de surface de `SEC-01` et `SEC-05`. `next@16` **déprécie** le
nom `middleware` (renommé `proxy`) sans le **supprimer**, et son guide prescrit de
**conserver `middleware`** pour rester en runtime `edge` : le projet conserve
`src/middleware.ts` en **Edge**, et la **contrainte d'imports** est **préservée**.
Le passage en `proxy` (runtime `nodejs`, **non configurable**, **sans** runtime
`edge`) est **écarté** tant que le fournisseur ne publie pas d'instructions de
runtime `edge` pour `proxy`. Ce choix est **consigné**, pas subi.

**Règle 3 — dépréciations React 19.** `forwardRef` (**9** fichiers, **19** sites) et
`<Context.Provider>` (**7** éléments dans **7** fichiers) restent **supportés** en
React 19 : leur remplacement par la syntaxe moderne (`ref` en prop ordinaire,
`<Context value={…}>`) est une **dette de code**, à traiter hors fenêtre de
migration. Le **seul** changement de comportement à surveiller est celui de
`startTransition(async …)` (**3** emplacements) : en React 19 la transition **reste
en attente** jusqu'à la résolution de la promesse — l'indicateur d'« en cours »
**doit** être re-mesuré, et son comportement **documenté**.

**Règle 4 — Serwist : pipeline inchangé.** Le pipeline PWA est **inchangé** —
`@serwist/next`, stratégie `injectManifest` **au build**, `swDest: "public/sw.js"`,
`swUrl: "/sw.js"`, précache limité au shell. Le build de production porte
**explicitement** le drapeau `--webpack` : c'est **la** garantie que le Service
Worker est produit par le pipeline webpack et non par une route handler Turbopack.
Le chemin Turbopack — qui déplacerait le Service Worker en route handler,
supprimerait `swDest` et changerait l'URL du Service Worker — est **écarté** pour
cette fenêtre de migration.

---

## 5️⃣ CONTRAINTES CONTEXTUELLES CAMEROUN (CTX)
```

**Justification** — emplacement choisi parce qu'il est **stable** et **non
renumérotant** : § 4.1 est la dernière sous-section de § 4, donc l'ajout de § 4.2
**ne décale aucun renvoi** aux `§4.1` (dont ceux de `AGENTS.md:41`,
`CAHIER_DES_CHARGES.md:1567`, `src/lib/__tests__/service-worker-guardrails.test.ts:16`).
Les 4 règles y portent **aucun identifiant d'exigence** : le compteur des **133**
exigences et des **16** `AC` est donc **structurellement** préservé (§ 5.3).

### 3.2 Hunks dans les fichiers contractuels hors CDC

---

#### **MP1** — `MASTER_PROMPT.md` — ligne **5** — 🕳 **NOUVEAU** (`T8`)

- **Ancre** : `SOURCE DE VÉRITÉ : Le Cahier des Charges de Référence v2.25 joint fait FOI.`
- **Vérification projet `P9.1`** : ❌ **absent** (le projet ne traite que `:12`)

**Avant**
```
SOURCE DE VÉRITÉ : Le Cahier des Charges de Référence v2.25 joint fait FOI.
```

**Après**
```
SOURCE DE VÉRITÉ : Le Cahier des Charges de Référence v2.30 joint fait FOI.
```

**Justification** — renvoi de version **périmé** (`v2.25`), dans le **contrat
d'exécution** lui-même.

---

#### **MP2** — `MASTER_PROMPT.md` — lignes **12**-**14** — ⚠️ **à élargir** (`T5`)

- **Ancre** : `2. Stack imposée : Next.js 14 App Router, TypeScript strict, Tailwind + Shadcn`
- **Vérification projet `P9.1`** : ⚠️ la ligne **12** est exacte ; le projet **ne traite que la seule ligne 12**, alors que la contrainte s'étend sur les lignes **12-14** et porte **deux** mentions périmées supplémentaires.

**Avant** (lignes **12**-**14**)
```
2. Stack imposée : Next.js 14 App Router, TypeScript strict, Tailwind + Shadcn
   UI, next-intl (FR/EN), PostgreSQL + Prisma (schéma v2.3 fourni), Dexie.js,
   Serwist (Service Worker), @zxing/library, Framer Motion, Web Audio/Vibration API.
```

**Après**
```
2. Stack imposée : Next.js 16.4.6 App Router (React 19), TypeScript strict, Tailwind + Shadcn
   UI, next-intl (FR/EN), PostgreSQL + Prisma (schéma §12 fourni), Dexie.js,
   Serwist (Service Worker), @zxing/library, Framer Motion, Web Audio/Vibration API.
```

> **Étendue complémentaire à trancher par l'architecte** (mêmes lignes, hors pile) :
> - **ligne 13** : « (schéma **v2.3** fourni) » → « (schéma **`§12`** fourni) » — le
>   CDC § 12 est en **Prisma v2.14** ; la mention `v2.3` est **périmée** depuis
>   `v2.4` et **contredit** `CAHIER_DES_CHARGES.md:1772` (qui dit déjà « schéma
>   `§12` »). **Aligner sur `§12`** (comme le CDC) est la correction **minimale**
>   et **non ambiguë**.
> - **ligne 30** : « Les **14** critères de CRITERES_ACCEPTATION.md sont bloquants » →
>   « Les **16** critères … » — le CDC dit « **16** critères » (`:1495`, `:1697`,
>   `:1707`) et `CRITERES_ACCEPTATION.md` en compte **16**. **Compteur** : ce n'est
>   pas le compteur des exigences, mais un **renvoi** — il est **périmé** avant
>   l'amendement.

**Justification** — `MASTER_PROMPT.md` est l'**externalisation** du § 17 du CDC
(`CAHIER_DES_CHARGES.md:1762-1765`). Modifier `H5` (CDC) sans modifier `MP2`
(contrat) produirait un CDC dont le § 17 et son externalisation se contredisent.

---

#### **AG1** — `AGENTS.md` — ligne **10** — 🕳 **NOUVEAU** (`T8`)

- **Ancre** : `` - `CAHIER_DES_CHARGES.md` (**CDC v2.29**) fait **FOI**. Chaque exigence porte un identifiant ``
- **Vérification projet `P9.1`** : ❌ **absent**

**Avant** (ligne **10**, les lignes **11**-**12** sont inchangées)
```
- `CAHIER_DES_CHARGES.md` (**CDC v2.29**) fait **FOI**. Chaque exigence porte un identifiant
```

**Après**
```
- `CAHIER_DES_CHARGES.md` (**CDC v2.30**) fait **FOI**. Chaque exigence porte un identifiant
```

**Justification** — `AGENTS.md` § 1 (« Source de vérité ») est le premier renvoi de
version du dépôt pour tout agent : il doit porter la version **courante**.

---

#### **CA1** — `CRITERES_ACCEPTATION.md` — ligne **9** — 🕳 **NOUVEAU** (`T7`)

- **Ancre** : `` | **Source de vérité** | `CAHIER_DES_CHARGES.md` v2.3 — Consolidée, Complète & Valide | ``
- **Vérification projet `P9.1`** : ❌ **absent**

**Avant**
```
| **Source de vérité** | `CAHIER_DES_CHARGES.md` v2.3 — Consolidée, Complète & Valide |
```

**Après**
```
| **Source de vérité** | `CAHIER_DES_CHARGES.md` v2.30 — Consolidée, Complète & Valide |
```

**Justification** — renvoi de version **périmé** (`v2.3`), **explicitement visé**
par le précédent interne du CDC (ligne **89** : « renvois actualisés dans
`MASTER_PROMPT.md`, `CRITERES_ACCEPTATION.md` **et l'annexe** »).

---

#### **PL1** — `PLAN.md` — ligne **3** — 🕳 **NOUVEAU** (`T8`)

- **Ancre** : `` > Plan d'exécution derived du CDC v2.29 (`CAHIER_DES_CHARGES.md` §16). **48 sous-lots** répartis ``
- **Vérification projet `P9.1`** : ❌ **absent**

**Avant**
```
> Plan d'exécution derived du CDC v2.29 (`CAHIER_DES_CHARGES.md` §16). **48 sous-lots** répartis
```

**Après**
```
> Plan d'exécution derived du CDC v2.30 (`CAHIER_DES_CHARGES.md` §16). **48 sous-lots** répartis
```

**Justification** — renvoi de version en tête du plan (dépôt de l'architecte).

### 3.3 Récapitulatif des hunks

| # | Fichier | Ligne | Type | Origine |
| :--- | :--- | ---: | :--- | :--- |
| `H1` | `CAHIER_DES_CHARGES.md` | 226 | substitution | `P9.1` ✔ |
| `H2` | `CAHIER_DES_CHARGES.md` | 259 | substitution | `P9.1` ✔ |
| `H3` | `CAHIER_DES_CHARGES.md` | 1558 | substitution | **nouveau** (`T2`) |
| `H4` | `CAHIER_DES_CHARGES.md` | 111 | substitution | **nouveau** (`T3`) |
| `H5` | `CAHIER_DES_CHARGES.md` | 1772 | substitution | `P9.1` ✔ (libellé § 17 à corriger) |
| `H6` | `CAHIER_DES_CHARGES.md` | 1779 | substitution | **nouveau** (`T6`) |
| `H7` | `CAHIER_DES_CHARGES.md` | 1796 | substitution | **nouveau** (`T6`) |
| `H8` | `CAHIER_DES_CHARGES.md` | 1 | substitution | `P9.1` ✔ |
| `H9` | `CAHIER_DES_CHARGES.md` | 11 | substitution | `P9.1` ⚠️ (ligne **11**, pas 13) |
| `H10` | `CAHIER_DES_CHARGES.md` | après 54 | insertion | `P9.1` ✔ |
| `H11` | `CAHIER_DES_CHARGES.md` | avant 263 | insertion | **nouveau** (`T11`) |
| `MP1` | `MASTER_PROMPT.md` | 5 | substitution | **nouveau** (`T8`) |
| `MP2` | `MASTER_PROMPT.md` | 12-14 | substitution | `P9.1` ✔ (à élargir) |
| `AG1` | `AGENTS.md` | 10 | substitution | **nouveau** (`T8`) |
| `CA1` | `CRITERES_ACCEPTATION.md` | 9 | substitution | **nouveau** (`T7`) |
| `PL1` | `PLAN.md` | 3 | substitution | **nouveau** (`T8`) |
| | | | **16 hunks** | **5** conformes · **1** à corriger · **10** nouveaux |

---

## 4. La décision `O1` / `O2` sur `MASTER_PROMPT.md` — **avis chiffré**

| | `O1` — aligner `MASTER_PROMPT.md` | `O2` — consigner l'écart |
| :--- | :--- | :--- |
| Fichiers contractuels modifiés | CDC + `MASTER_PROMPT.md` + `AGENTS.md` + `CRITERES_ACCEPTATION.md` (+ `PLAN.md`) | CDC seul |
| Renvois restés faux | **0** | **≥ 6** (`MASTER_PROMPT.md:5`/`:12`/`:13`, `CRITERES_ACCEPTATION.md:9`, `AGENTS.md:10`, `PLAN.md:3`) |
| Fondement interne | ✔ **le CDC lui-même l'impose** (ligne **89**, corrections `v2.3` : « renvois actualisés dans `MASTER_PROMPT.md`, `CRITERES_ACCEPTATION.md` et l'annexe ») | — |
| Traçabilité de l'écart | — | ✔ explicite dans l'historique |

> **Avis de l'agent** : **`O1`**, et **élargie** aux **6** hunks listés ci-dessus.
> L'argument n'est pas seulement « deux fichiers doivent être cohérents » : le CDC
> **a lui-même** fixé la règle du recalage des renvois à l'occasion de `v2.3`
> (ligne **89**), et les **6** renvois concernés sont **déjà périmés** — l'écart
> n'est donc pas créé par `v2.30`, il est **hérité** et aggravé par lui.
>
> **Si l'architecte retient `O2`**, alors **6** renvois doivent être **explicitement**
> consignés dans la ligne d'historique `2.30` (hunk `H10`) — y compris les
> **renvois périmés** `v2.3` (`CRITERES_ACCEPTATION.md:9`), `v2.25`
> (`MASTER_PROMPT.md:5`) et `v2.7` (CDC `:1779`, `:1796`), faute de quoi l'amendement
> **laisse** des mentions fausses dans les fichiers contractuels.

---

## 5. Contrôle de cohérence de l'amendement — **chiffré**

### 5.1 Compteurs globaux — **inchangés**

| Compteur | Avant | Après | Source de la mesure |
| :--- | ---: | ---: | :--- |
| Exigences couvertes | **133** | **133** | `CAHIER_DES_CHARGES.md:1745` (« Total \| **133** ») · `npm run quality:coverage` → « CDC (§16.9) : **133** exigences » |
| `AC` | **16** | **16** | `CRITERES_ACCEPTATION.md` : **16** lignes `\| **AC-xx** \|` ; **16** identifiants distincts (`AC-01`…`AC-16`) des deux côtés ; CDC `:1504`-`:1520` : **17** lignes mais **16** identifiants (la ligne **1520** est un **doublon** `AC-15` — anomalie préexistante, cf. § 7) |
| Phase `P1` (colonne du § 16.9) | **32** | **32** | `CAHIER_DES_CHARGES.md:1745` (somme : 1 + 19 + 3 + 4 + 3 + 1 + 1 = **32**) |
| Phase `P1`, case `FCT` | **19** | **19** | `CAHIER_DES_CHARGES.md:1740` — **ambiguïté** avec le total `P2` = **19** (`T10`) |
| Détail par phase (§ 16.9) | **133** énumérées | **133** | `npm run quality:coverage` → « §16.9 détail : **133** exigences énumérées par phase » |
| `docs/COUVERTURE.md` | **133** lignes | **133** | `npm run quality:coverage` → « **133** lignes, **133** exigences distinctes » |
| Statuts | ✅ 128 · ⚠️ 5 · ❌ 0 | **identiques** | `npm run quality:coverage` |
| Sous-lots | **56** | **56** | `PLAN.md` · `SUIVI.md` |

### 5.2 Schéma — **intact**

| Contrôle | Valeur | Source |
| :--- | --- | :--- |
| En-tête § 12 | `SCHÉMA DE BASE DE DONNÉES (PRISMA v2.14)` | `CAHIER_DES_CHARGES.md:467` — **inchangé** par les 16 hunks |
| `AuditLog` | append-only — « aucune route/action applicative ne permet `update` ni `delete` » | `CAHIER_DES_CHARGES.md:885`, `:935` ; `npm run quality:security` → « journal append-only, traces transactionnelles, inventaire exhaustif » → **0 anomalie** |
| Prisma `validate` | **valide** | `npx prisma validate` → « The schema at prisma/schema.prisma is valid 🚀 » |

### 5.3 Exigences — **aucune nouvelle, aucune modifiée**

- Les **4 règles normatives** (hunk `H11`) sont insérées dans une sous-section
  **§ 4.2** **sans identifiant** (`RG-` / `FCT-` / `NFR-` / `UI-` / `I18N-` / `SEC-` /
  `CTX-`) → **structurellement**, elles ne peuvent pas entrer dans le compteur des
  **133** exigences (dont l'univers est extrait par `scripts/check-coverage.ts`).
- `NFR-01`, `NFR-05`, `SEC-01`, `SEC-05` sont **invoquées** (citées), **jamais
  modifiées** : aucune ligne `RG-`/`FCT-`/`NFR-`/`UI-`/`I18N-`/`SEC-`/`CTX-` du CDC
  n'est touchée par les 16 hunks.
- Vérification : les hunks ne touchent que les lignes **1**, **11**, **54**,
  **111**, **226**, **259**, **263**→, **1558**, **1772**, **1779**, **1796** du CDC,
  plus **2** insertions — **aucune** de ces lignes n'est une ligne d'exigence.

### 5.4 Renvois internes — **cohérents après application**

| Renvoi | Vérification |
| :--- | :--- |
| `§4.1` (garde-fous) | **nombreux** renvois (`AGENTS.md:41`, CDC `:1567`, `:1701`, `src/lib/__tests__/service-worker-guardrails.test.ts:16`) — **inchangés** : le hunk `H11` ajoute § 4.2 **après** § 4.1 et **ne renumérote rien**. |
| `§16.9` (matrice) | **inchangé** — aucun hunk ne touche les lignes **1734**-**1760**. Le hunk `H5` touche la ligne **1772**, **hors** § 16.9 (erreur de libellé du projet, `T4`). |
| `§ 16.3` (phase `P1`) | le hunk `H3` touche la ligne **1558** — **dans** § 16.3 (1552-1580) ✔ ; la numérotation des livrables `1.1`…`1.12` est **inchangée**. |
| `§ 12` (schéma) | **inchangé** (`H6`/`H7` ne portent que le numéro de version du CDC). |
| `§ 17` | `H5`/`H6` sont **dans** le § 17 ; l'annexe (`H7`) est **après** le § 17 ✔. |
| Historique des révisions | `H10` insère **après** la ligne `2.29` (**54**) → ordre **2.0 … 2.29, 2.30** conservé ✔. |
| Sommaire (`:125`-`:141`) | **aucune** action : le sommaire ne liste que les **17 sections de premier niveau** (`4.1` n'y figure pas davantage) → l'ajout de § 4.2 **ne crée aucun** renvoi orphelin (cf. `Q-7`). |
| `§ 2` | **inchangé** — aucune correction n'est apportée aux **faux renvois** « § 2 » de `docs/**` et `PLAN.md:353` : ils relèvent de la passe documentaire (§ 6), **pas** de l'amendement. |

### 5.5 Occurrences de la version `2.29` → **recensées toutes**

| Occurrence | `fichier:ligne` | Contenu | Traitement |
| --- | --- | --- | --- |
| 1 | `CAHIER_DES_CHARGES.md:1` | `VERSION 2.29` | **hunk `H8`** → `2.30` |
| 2 | `CAHIER_DES_CHARGES.md:11` | `\| **Version** \| **2.29** \|` | **hunk `H9`** → `2.30` |
| 3 | `CAHIER_DES_CHARGES.md:54` | `\| **2.29** \| 12/12/2026 \| …` | **intacte** — enregistrement historique de l'amendement `v2.29` |
| 4 | `CAHIER_DES_CHARGES.md:286` | `Règle normative (\`CDC v2.29\`)` | **intacte** — citation de l'amendement `v2.29` |
| 5 | `CAHIER_DES_CHARGES.md:382` | `Règle normative (\`CDC v2.29\`)` | **intacte** — idem |
| 6 | `CAHIER_DES_CHARGES.md:386` | `(CDC v2.28, complété par \`CDC v2.29\`)` | **intacte** — idem |
| 7 | `MASTER_PROMPT.md:5` | `v2.25` | **hunk `MP1`** → `v2.30` |
| 8 | `CRITERES_ACCEPTATION.md:9` | `v2.3` | **hunk `CA1`** → `v2.30` |
| 9 | `AGENTS.md:10` | `CDC v2.29` | **hunk `AG1`** → `CDC v2.30` |
| 10 | `PLAN.md:3` | `CDC v2.29` | **hunk `PL1`** → `CDC v2.30` |
| 11 | `CAHIER_DES_CHARGES.md:1779` | `v2.7` (périmé) | **hunk `H6`** → `v2.30` |
| 12 | `CAHIER_DES_CHARGES.md:1796` | `v2.7` (périmé) | **hunk `H7`** → `v2.30` |
| 13 | `docs/MIGRATION_NEXT_16.md:670` | « Le CDC est en **v2.29** » | **renvoi à recaler** (§ 6) |
| 14 | `SUIVI.md` (journal) | multiples | **intact** — journal |

> **Réponse chiffrée à la question du brief** (« y a-t-il **3** occurrences à
> recaler ? ») : **2** occurrences portent `2.29` et doivent être recalees
> (`:1`, `:11`) ; **4** occurrences portent `2.29`/`v2.29` mais sont des
> **citations historiques** de l'amendement `v2.29` (`:54`, `:286`, `:382`, `:386`)
> et **ne doivent pas** être recalees ; **2** occurrences portent un `v2.7`
> **périmé** (`:1779`, `:1796`) et **doivent** être recalees — la réponse est donc
> **4 lignes du CDC à recaler**, pas 3.

### 5.6 Le garde-fou § 4.1 n° 8 reste-t-il **vérifiable** ? — **argument**

**Oui**, et il le devient **plus** qu'avant. Trois raisons, toutes **mesurées** :

1. **Avant** (`next@14.2.35`), la garantie était **implicite** : `next build`
   utilisait webpack **par défaut**, sans que rien ne le dise dans le dépôt. Le
   garde-fou était **vrai par défaut de la bibliothèque**, pas par décision
   explicite — un changement de la valeur par défaut du fournisseur l'aurait
   **cassé silencieusement**.
2. **Après** (`next@16`), Turbopack est le **moteur par défaut** de `next build`
   (cadrage § 4.1, source officielle consultée le 12/12/2026) : le garde-fou
   « build webpack » devient **non.actionnable** sans précision — un lecteur ne
   peut pas savoir si le build a bien produit le Service Worker par webpack.
3. **Le drapeau rend la garantie exécutable** : `package.json` porte
   `"build": "next build --webpack"`, et la preuve
   `src/lib/__tests__/service-worker-guardrails.test.ts` (lignes **136**-**156**)
   contrôle déjà le garde-fou n° 8 par **trois** assertions :
   `swSrc`/`swDest`/`@serwist/next`/`withSerwistInit` (:136-141),
   **absence de `turbo` dans les scripts** + `scripts.build === "next build"`
   (:143-149), et **non-enregistrement** en développement (:151-156).
   ➜ l'assertion `:147` (`expect(packageJson.scripts.build).toBe("next build")`)
   **devient** `toBe("next build --webpack")` en `P9.3`/`P9.6` — c'est une
   **adaptation de la preuve**, pas un contournement : le drapeau `--webpack`
   **est** la garantie, et elle est **vérifiée par le code**.

**Contre-argument écarté** : « `--webpack` n'est pas supporté par `next@14` ».
**Sans objet** — l'amendement décrit la pile **cible** (`16.4.6`), pas la pile
livrée ; et le drapeau n'est **appliqué** qu'en `P9.3`/`P9.6`, après montée de
`next` (`P9.3`).

**Conclusion** : la garantie passe d'**implicite** (défaut de bibliothèque) à
**explicite** (drapeau nommé, vérifié par une assertion) — le hunk `H2` **précise**
le garde-fou, il ne le **change pas**. Le CDC n'exige pas davantage aujourd'hui
(`NFR-05` reste satisfaite : TypeScript strict, zéro placeholder).

---

## 6. Renvois à recaler **après** application (hors `P9.2`)

> Le brief interdit de modifier `docs/**` en `P9.2` : ces renvois sont **consignés**
> pour la passe documentaire **bornée** (accord séparé à demander à l'architecte),
> ou pour le lot `P9.8`.

| Lot | Fichier:ligne | Renvoi | Nature |
| :--- | :--- | :--- | :--- |
| **passe bornée `docs/**`** | `docs/QUALITE.md:1027`, `:1028` | « le CDC impose la pile « Next.js 14 App Router » » + faux renvoi « § 2 » | **(e)** mention **fausse** |
| | `docs/QUALITE.md:794`, `:898` | « la majoration vers `16.4.6` est **hors pile CDC** (Next.js 14 App Router, § 2) » | **(e)** |
| | `docs/GUIDE_ADMIN.md:729` | « Migration vers `next@16.4.6` (**hors pile CDC**) **à arbitrer** après le sign-off » | **(e)** — devient faux |
| | `docs/MIGRATION_NEXT_16.md:670` | « Le CDC est en **v2.29** ; le § 2 impose `next@14` + React 18 » | **(e)** mention **fausse** |
| | `docs/MIGRATION_NEXT_16.md:40`, `:494`, `:518`, `:541` | « le § 2 impose `next@14` » · « la pile imposée du § 2 » | **(e)** faux renvoi de section (§ 2 = glossaire) |
| | `docs/MIGRATION_NEXT_16.md:31`, `:385`, `:445`, `:456`… | dossier de décision **daté** du 12/12/2026 | **(c)** — **intact** |
| | `docs/RECETTE.md:448`, `docs/DURCISSEMENT.md:112`, `docs/COUVERTURE.md:460`, `docs/SIGNOFF.md:316` | « **Amendement CDC v2.29 en préparation** — **ratification en attente** » | **(e)** mention **périmée** (l'amendement `v2.29` est appliqué) |
| | `docs/MIGRATION_CADRAGE.md:802`, `:803`, `:840` | tableau § 7.1 (projet d'amendement) + § 7.4 (`MASTER_PROMPT.md`) | à mettre à jour **par l'architecte** après application |
| **`P9.8`** | `README.md:16`, `:265`, `:280` | « Next.js 14 (App Router) · React 18 » | **(b)** état livré |
| | `docs/SIGNOFF.md:35` | « Next.js 14 (App Router) · React 18 » | **(b)** |
| | `docs/QUALITE.md:818`, `:819` | `next 14.2.35` · `react 18.3.1` | **(b)** |
| | `README.md:386`, `:389` · `docs/SIGNOFF.md:434`…`555` · `docs/RECETTE.md:328` · `docs/QUALITE.md:64`…`:1184` | risque résiduel `next@14.2.35` | **(b)** — levé en `P9.8` |
| | `docs/QUALITE.md:794` (`Q-03`) | arbitrage « hors pile CDC » | à recaler en `P9.8` |
| | `docs/MIGRATION_NEXT_16.md` § 2.1.3 / `C7` / § 6.4 / `G7` | « les **12** citations de `node_modules/next` **du code** » | ✅ **déjà appliqué** (`T9`) — **ne pas réappliquer** |

---

## 7. Anomalies **préexistantes** relevées — **hors périmètre** de `v2.30`

> Ces anomalies sont **antérieures** à l'amendement : elles ne sont **ni causées**
> ni **corrigées** par `v2.30`. Elles sont consignées pour que l'architecte puisse
> décider d'une passe **distincte**.

| # | `fichier:ligne` | Anomalie | Gravité |
| :--- | :--- | :--- | :--- |
| `A-1` | `CAHIER_DES_CHARGES.md:1520` | **doublon** `AC-15` dans le tableau § 15 (17 lignes pour **16** `AC`) | moyenne — le tableau § 15 recopie § 15 sans être un compteur ; mais c'est une **incohérence visible** |
| `A-2` | `CAHIER_DES_CHARGES.md:1500` | « **Rappel des 14 critères de recette** » — le tableau en compte **16** | moyenne |
| `A-3` | `CAHIER_DES_CHARGES.md:1524` | « la **matrice de couverture des 120 exigences** » — le § 16.9 en compte **133** | moyenne |
| `A-4` | `CAHIER_DES_CHARGES.md:1559` | livrable 1.2 : « Schéma Prisma **v2.2** » alors que le § 12 est en **v2.14** | faible |
| `A-4b` | `CAHIER_DES_CHARGES.md:136` (sommaire) | « 12. Schéma de base de données complet (Prisma **v2.5**) » alors que le § 12 est en **v2.14** | faible — **périmé depuis `v2.6`** |
| `A-5` | `CAHIER_DES_CHARGES.md:1779`, `:1796` | renvois `v2.7` **périmés** | **corrigée par `H6`/`H7`** |
| `A-6` | `CRITERES_ACCEPTATION.md:9` · `MASTER_PROMPT.md:5` | renvois `v2.3` / `v2.25` **périmés** | **corrigés par `CA1`/`MP1`** |
| `A-7` | `MASTER_PROMPT.md:30` | « Les **14** critères » (le CDC dit **16**) | à trancher (`MP2`) |
| `A-8` | `CAHIER_DES_CHARGES.md:1690-1713` (livrables **6.1**-**6.9**) | le § 16.8 ne mentionne **pas** la phase 9 (migration) | à trancher : l'amendement ne touche pas § 16.8, mais `PLAN.md` porte `P9.1`-`P9.8` |
| `A-9` | `docs/QUALITE.md:1027`, `docs/MIGRATION_NEXT_16.md:40`/`:494`/`:518`/`:541`/`:670`, `PLAN.md:353` | renvois « **§ 2** » pour la pile imposée — le § 2 est le **glossaire** ; la pile est au **§ 4** | **faux renvoi interne** — à recaler (§ 6) |
| `A-10` | `src/lib/__tests__/service-worker-guardrails.test.ts:31` | l'en-tête du test **paraphrase** le tableau § 4.1 (pas de copie verbatim) → **ne devient pas faux** par `H2` | aucune — **consigné** pour `P9.6` |

---

## 8. Points à valider par l'architecte (et, si nécessaire, par le chef de projet)

| # | Point | Recommandation de l'agent |
| :--- | :--- | :--- |
| `Q-1` | **`O1` ou `O2`** sur `MASTER_PROMPT.md` | **`O1`**, élargie aux **6** renvois (§ 4) — le CDC l'impose lui-même (ligne **89**) |
| `Q-2` | **§ 4.2** comme emplacement des 4 règles normatives | **Accepté** — hunk `H11`, insertion **non renumérotante** (§ 5.4) |
| `Q-3` | **`T3`** : rendre la mention de `:111` neutre | **Approuvé** — la justification versionnée reste dans le code (`src/app/serwist.ts:19-20`, re-mesurée en `P9.4`) |
| `Q-4` | **Étendue de `MP2`** :aligner aussi « schéma `v2.3` » → « `§12` » et « 14 critères » → « 16 » | **Oui** — sinon le § 17 du CDC et son externalisation divergent sur le schéma **et** sur le nombre de `AC` |
| `Q-5` | **Inclusion des hunks `H6`/`H7`/`CA1`/`MP1`/`AG1`/`PL1`** (renvois de version périmés) | **Oui** — c'est le **précédent interne** du CDC (ligne 89) ; ces renvois sont **déjà** faux |
| `Q-6` | **Date de la ligne d'historique `2.30`** | `12/12/2026` (date de la décision du chef de projet), comme dans le projet `P9.1` — à confirmer, la ratification étant postérieure |
| `Q-7` | **Ajout de `4.2` au sommaire** (CDC `:123`-`:143`) | ✅ **tranché, sans action** : le sommaire (`:125`-`:141`) ne liste que les **17 sections de premier niveau** (1. … 17.) et **aucune** sous-section — `4.1` n'y figure pas non plus. L'ajout de § 4.2 **ne requiert donc aucune** mise à jour du sommaire. |
| `Q-8` | **Anomalies préexistantes** `A-1`…`A-4`, `A-7`, `A-8` | **Passe distincte** à proposer (hors `P9.2`), pour ne pas élargir le périmètre de l'amendement |
| `Q-9` | **§ 7 du projet `P9.1`** (mise à jour de `docs/MIGRATION_NEXT_16.md`) | **Déjà appliquée** (`T9`) — **ne pas réappliquer** ; le § 6 du présent document la remplace |

---

## 9. Commandes exécutées et résultats — **reproductibles**

### 9.1 Les contrôles imposés

| Commande | Résultat | Durée |
| :--- | :--- | ---: |
| `npx tsc --noEmit` | **0** erreur | 5,25 s |
| `npm run lint` | **0** erreur · **0** avertissement | 1 min 6,9 s |
| `npm run build` | **OK** — `Next.js 14.2.35`, **24** pages statiques, **25** entrées de route, middleware **39,1 kB** | 59,96 s |
| `npx prisma validate` | **valide** — « The schema at prisma/schema.prisma is valid 🚀 » | < 1 s |
| `npm test` | **1 423** verts · **248** ignorés · **1 671** tests (**102** fichiers passés + **39** ignorés) · **0** échec | 1 min 14,4 s |
| `npm run quality:all` | **exit 0** — les **8** garde-fous : `todos` **0** · `coverage` **0** (133 ex., 192 preuves) · `security` **0** · `a11y` **0** (280 cibles conformes) · `code` **0** (7 contrôles) · `deadcode` **0** · `docs` **0** · `actions` **0** | 38,8 s |
| `npm run db:verify` | **137** contrôles réussis / **137** | 1,45 s |
| `npm run quality:docs` | **0** anomalie — 15 documents, 26 routes servies, 24 routes citées, **369** commandes, **678** clés i18n, **57** titres de guide, **101** liens | 0,53 s |
| `npm run quality:todos` | **0** occurrence sur le code livré | — |
| `rg -n "TODO\|FIXME\|placeholder" src prisma locales scripts tests docs public next.config.mjs package.json` | **1** occurrence — `docs/MANIFESTE_ACTIONS.md:656`, qui **énonce** la règle (`npm run quality:todos` → 0) — **0** occurrence de code | — |

> `npm run quality:todos` reste à **0** : les mentions restantes sont dans des
> fichiers qui **énoncent** l'interdiction (`CRITERES_ACCEPTATION.md:74`/`:264`,
> `CAHIER_DES_CHARGES.md:428`/`:1517`/`:1537`/`:1642`/`:1701`/`:1709`, `PLAN.md`,
> `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md:24`) — aucune n'est du code livré.

### 9.2 Les commandes `rg` **exactes** de l'inventaire

```bash
# R1 — CDC : framework, runtime, versions
rg -n "Next\.js|next@|React 1[89]|react@" CAHIER_DES_CHARGES.md
# → 6 lignes : 111 · 226 · 247 · 1554 · 1558 · 1772

# R2 — CDC : occurrences de version (2.29 / v2.7 / v2.29)
rg -n "2\.29|v2\.7|VERSION" CAHIER_DES_CHARGES.md
# → 2.29 : 1 · 11 · 54 · 286 · 382 · 386   |   v2.7 : 1779 · 1796

# R3 — CDC : pile, App Router, Serwist, garde-fous
rg -n "App Router|Server Actions|webpack|injectManifest|Turbopack|middleware|proxy|runtime.{0,3}[Ee]dge|nodejs" CAHIER_DES_CHARGES.md
# → App Router : 111 · 226 · 1558 · 1772  |  Server Actions : 226 · 254
#   Turbopack : 88 · 244 · 259  |  injectManifest : 234 · 247 · 259 · 1567
#   middleware : 41 · 109 · 333 · 344 · 1162 · 1519 · 1564 · 1576  |  proxy : 0 occurrence
#   runtime Edge / nodejs : 0 occurrence

# R4 — contractuels
rg -n "Next\.js ?14|next@14|14\.2\.35|React ?18|v2\.2[0-9]|v1\.[0-9]" CRITERES_ACCEPTATION.md MASTER_PROMPT.md AGENTS.md TEMPLATE_RECU.md
# → CA:9 · CA:321  |  MP:5 · MP:12  |  AG:10  |  TEMPLATE_RECU: 0

# R5 — plan, README, journal
rg -n "Next\.js ?14|next@14|14\.2\.35|React ?18" PLAN.md README.md
# → PLAN : 87 · 232 · 283 · 355 · 359   |   README : 16 · 265 · 280 · 386 · 389

# R6 — documents de livraison
rg -n "Next\.js ?14|next@14|14\.2\.35|React ?18|react@18|18\.3\.1" docs/
# → MIGRATION_CADRAGE 14 · MIGRATION_NEXT_16 25 · QUALITE 21 · SIGNOFF 10 · GUIDE_ADMIN 1 · RECETTE 1

# R7 — code : mentions de la version installée
rg -n "14\.2\.35" src next.config.mjs scripts tests
# → 22 occurrences dans 6 fichiers (next.config.mjs 3 · middleware.ts 5 · access-protocol.ts 5
#   · p75-local-surface.test.ts 5 · p75-surface-contract.test.ts 3 · middleware-protocol.test.ts 1)

# R8 — code : citations du chemin du paquet
rg -n "node_modules/next" src next.config.mjs scripts tests
# → 12 occurrences dans 4 fichiers  (+ 2 citations `next/dist/` sans le préfixe :
#   src/app/serwist.ts:20 · src/lib/__tests__/p75-surface-contract.test.ts:71)

# R9 — unicité des ancres de hunk (une par ancre)
rg -cF -- '<ancre>' <fichier>       # → 1 pour les 16 ancres retenues

# R10 — compteurs
rg -c "^\| \*\*AC-[0-9]+\*\* \|" CRITERES_ACCEPTATION.md      # → 16
rg -o "AC-[0-9]{2}" CRITERES_ACCEPTATION.md | sort -u | wc -l  # → 16
rg -o "AC-[0-9]{2}" CAHIER_DES_CHARGES.md | sort -u | wc -l    # → 16

# R11 — matrice § 16.9 (lignes 1736-1745)
sed -n '1736,1745p' CAHIER_DES_CHARGES.md
# → Total 133 ; P1 = 32 ; case FCT×P1 = 19 ; P2 = 19

# R12 — détail § 16.9 : 133 énumérées
sed -n '1734,1760p' CAHIER_DES_CHARGES.md

# R13 — schéma et append-only
rg -n "PRISMA v2\.14|append-only|inaltérable" CAHIER_DES_CHARGES.md

# R14 — sommaires / renvois internes (vérifié)
rg -n "^## |^### " CAHIER_DES_CHARGES.md            # → 4.1 est la dernière sous-section de § 4
sed -n '125,141p' CAHIER_DES_CHARGES.md            # → sommaire : 17 sections de 1er niveau, aucune sous-section
rg -n "§4\.1|§ 4\.1" --glob '!node_modules' --glob '!.git' .   # → renvois non renumérotés par H11

# R15 — réactivité React 19 (règle 3)
rg -o "forwardRef" src | wc -l            # → 19
rg -l "forwardRef" src | wc -l            # → 9
rg -n "\.Provider" src                    # → 10 lignes / 7 fichiers / 7 éléments
rg -n "startTransition\(\s*async" src      # → 3 emplacements

# R16 — pipeline Serwist (règle 4)
rg -n "swDest|swUrl" src/app/serwist.ts src/app/serwist.json

# R17 — le garde-fou n° 8 (argument de vérifiabilité)
rg -n "webpack|turbopack|scripts.build|next build|swDest|injectManifest" src/lib/__tests__/service-worker-guardrails.test.ts
# → 3 assertions sur le garde-fou n° 8 (:136-141, :143-149, :151-156) ; :147 = scripts.build === "next build"
```

### 9.3 Les **2** vérifications qui ne sont **pas** automatisables ici

| Vérification | Pourquoi | Qui |
| :--- | :--- | :--- |
| Le comportement de `next@16` (Turbopack par défaut, `--webpack`, `middleware`/`proxy`, runtime `edge`) | exige `next@16.4.6` **installé** — interdit en `P9.2` (aucune montée de dépendance) | `P9.3` (mesure) puis `P9.4`/`P9.6` (application) |
| La **plage** des **26** avis de sécurité et les dates de publication (`14.2.35` = 11/12/2025, `16.4.6` = 09/11/2026) | requiert le registre npm | déjà **vérifiées** par l'architecte le 12/12/2026 (`npm view next time`) — reprise dans `docs/MIGRATION_NEXT_16.md` § 8 |

---

## 10. Ce que ce document **n'est pas**

- Il **n'applique** rien : **aucune** écriture dans `CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`, `src/**`, `prisma/**`, `locales/**`, `next.config.mjs`,
  `package.json`, `package-lock.json`, `docs/**`.
- Il **ne modifie aucun** verdict de `AC` ni d'exigence.
- Il **ne tranche pas** les points `Q-1`…`Q-9` — sauf `Q-7`, **tranché** (le sommaire
  n'énumère que les 17 sections de premier niveau) : il les **documente** et les
  **argumente**.
- Il **ne remplace pas** `docs/MIGRATION_CADRAGE.md` § 7 : il en **vérifie** les
  chiffres (tous confirmés) et en **corrige** les **libellés** (`§ 16.9` → `§ 17`,
  « famille `P1` = 19 » → « colonne `P1` = 32, dont `FCT` = 19 », emplacement des
  règles normatives).
