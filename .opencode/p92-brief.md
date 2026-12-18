# Sous-lot `P9.2` — **Vérification exhaustive de l'amendement CDC `v2.30`** (avant ratification)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de l'architecte** (le CDC est un fichier **contractuel** : `AGENTS.md` § 2 — *un sous-agent
> ne le modifie jamais*). Ta mission est une **vérification** : produire l'**inventaire définitif**
> des renvois à la pile imposée, afin que l'amendement soit appliqué **sans trou**.

## 1. Contexte

Le sous-lot `P9.1` (✅ le 18/12/2026) a produit le **cadrage** de la migration `next` 16.x
(`docs/MIGRATION_CADRAGE.md`) et le **projet** d'amendement CDC `v2.30`
(`.opencode/p91-cdc-v230-draft.md`, **308** lignes, **5 hunks** + **4 règles normatives**).

L'amendement doit porter la **pile imposée** du § 2 du CDC de `next@14+` à **`next@16.4.6`** +
**React 19** (décision du chef de projet, 12/12/2026).

**Vérification préliminaire de l'architecte** — le projet de `P9.1` a **3 trous** :

| # | Trou constaté | Détail |
| :--- | :--- | :--- |
| `T1` | **Hunk 5 : mauvaise ancre** | le projet indique « lignes **1** et **13** » pour la version ; la ligne `\| **Version** \| **2.29** …` est en réalité la ligne **11** (la ligne **13** est la ligne « Usage ») |
| `T2` | **Hunk manquant** | `CAHIER_DES_CHARGES.md:1558` (§ 16.9, phase `P1`, livrable **1.1**) porte encore « Initialisation **Next.js 14** (App Router) » — le projet ne corrige que la ligne **1772** |
| `T3` | **Point non tranché** | `CAHIER_DES_CHARGES.md:111` (§ 1.10, garde-fou PWA) porte « Or **Next.js 14** recherche `./app` **avant** `./src/app` » — un **énoncé de comportement** lié à la version : à rendre **indépendant de la version** ou à vérifier |

➜ **Ta mission** : établir l'**inventaire exhaustif** de **tous** les endroits où la pile
imposée est citée — dans le CDC **et** dans les fichiers contractuels **et** dans `docs/**` —
et produire la **liste définitive** des hunks à appliquer, **vérifiée** sur le texte réel.

## 2. Ce que tu dois produire

### 2.1 L'inventaire des renvois — **exhaustif**, avec `fichier:ligne`

Cherche **toutes** les mentions de la pile imposée, sur ces axes :

| Axe | Termes à chercher |
| :--- | :--- |
| Framework | `Next.js 14`, `Next.js 14+`, `next@14`, `14.2.35`, `next 14` |
| React | `React 18`, `react@18`, `18.3.1` |
| Runtime | `runtime Edge` (contexte `middleware`), `nodejs` |
| Pile | `Server Actions`, `App Router` (**uniquement** si la mention porte la version) |
| Garde-fous | `build webpack`, `injectManifest`, `--webpack`, Turbopack |

Périmètre : `CAHIER_DES_CHARGES.md` · `CRITERES_ACCEPTATION.md` · `MASTER_PROMPT.md` ·
`AGENTS.md` · `PLAN.md` · `SUIVI.md` · `README.md` · `docs/**` · `src/**` (code : les
**commentaires** qui citent la version) · `next.config.mjs` · `package.json`.

➜ Pour **chaque** occurrence : `fichier:ligne` · l'extrait exact · la **nature** de la
mention · la **décision** attendue :

| Catégorie | Traitement attendu |
| :--- | :--- |
| **(a) Mention de la pile imposée** (le CDC dit 14, il doit dire 16.4.6) | **hunk** dans le CDC, ou renvoi à recaler |
| **(b) Mention de l'état *livré*** (README : « Next.js 14 · React 18 ») | **à ne pas toucher** en `P9.2` : la pile **livrée** reste `14.2.35` jusqu'à `P9.3` — à recaler en `P9.8`, **consigné** |
| **(c) Mention *historique*** (note de recette, journal, historique de révision) | **intacte** — datée, c'est un relevé d'exécution |
| **(d) Commentaire de code** qui désigne un emplacement de la version 14 | **hors `P9.2`** — re-mesuré en `P9.4` (les **12** citations de `node_modules/next` + les **22** mentions de `14.2.35`) — **consigné**, pas touché |
| **(e) Mention fausse après l'amendement** (un document **cite** le CDC en disant « Next.js 14 App Router ») | **renvoi à recaler** — borné, avec l'accord de l'architecte |

### 2.2 La **liste définitive des hunks** — prête à appliquer

Pour chaque hunk : le **fichier**, la **ligne exacte** (relevée sur le fichier réel, pas reprise
du projet), l'**ancre** (texte de recherche, unique), le **avant**, le **après**, et la
**justification** (quelle règle normative du projet d'amendement il porte).

➜ **Vérifie** les **5** hunks du projet `P9.1` un par un : **ancre**, **numéro de ligne**,
**texte « avant »** — et **distingue** ce qui est **exact**, ce qui est **décalé** et ce qui
**manque**. Tu dois pouvoir dire, pour chacun : « conforme » ou « à corriger : … ».

➜ **Propose** les hunks **manquants** (dont `T1`, `T2`, `T3` ci-dessus), et **tout** ce que ton
inventaire révèle de plus.

### 2.3 Le **contrôle de cohérence** de l'amendement

Vérifie, et **rapporte chiffré** :

- **aucun** compteur global modifié : **133** exigences · **16** `AC` · détail par phase du
  § 16.9 (famille `P1` = **19**) ;
- **aucun** changement de schéma : § 12 intact, Prisma **v2.14**, `AuditLog` append-only ;
- **aucun** exigence nouvelle : `SEC-01`, `SEC-05`, `NFR-01`, `NFR-05` **invoquées**, pas modifiées ;
- **aucun** renvoi interne cassé : les **§** et les **tableaux** du CDC restent cohérents après
  application (notamment la numérotation des lignes du § 16.9 et le tableau d'historique) ;
- le **projet** de règle normative **§ 4.1 n° 8** (« build webpack ») reste-t-il **vérifiable** ?
  (le projet ajoute le drapeau `--webpack` — la garantie devient-elle **explicite** plutôt que
  **implicite** ? argumente) ;
- la **version** du CDC passe de **2.29** à **2.30** : y a-t-il **3** occurrences à recaler
  (titre ligne 1 · ligne « Version » ligne 11 · **autre** ?) — **recense-les toutes**.

### 2.4 Le **fichier de sortie**

- **`.opencode/p92-amendment-hunks.md`** (**créé**) — l'inventaire, la liste définitive des hunks
  et le contrôle de cohérence, dans un format **directement applicable** par l'architecte.
- **Rapport** (4 parties, `AGENTS.md` § 4) : traçabilité · commandes et résultats · écarts et
  points à valider · non fait.

## 3. Ce que tu ne fais pas

- Tu **ne modifies aucun** fichier **contractuel** (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`) — **le CDC ne s'applique qu'après ratification humaine**, par l'architecte.
- Tu **ne modifies aucun** fichier de `src/**`, `prisma/**`, `locales/**`, `next.config.mjs`,
  `package.json`, `package-lock.json`.
- Tu **n'appliques** pas l'amendement, même partiellement — **rien** n'est écrit dans le CDC.
- Tu ne modifies **aucun** verdict des **16 `AC`** ni des **133** exigences.
- Tu ne modifies **pas** `docs/QUALITE.md` dans ce lot : la mise à jour des citations du CDC
  dans `docs/**` se fera **après** l'application de l'amendement, dans une passe **bornée**
  dédiée (accord séparé, à demander à l'architecte).
- Tu ne committes pas, tu ne pousses pas.

## 4. Accord de dépôt demandé

| Dépôt | Titulaire | Accord demandé |
| :--- | :--- | :--- |
| `.opencode/p92-amendment-hunks.md` (**création**) | `architecte` | **accordé** : **création** du fichier d'inventaire et de hunks — périmètre **strictement borné** à ce fichier |

## 5. Contrôles à exécuter (rapportés **chiffrés**)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:all` (les **8** garde-fous) · `npm run db:verify` (**137/137**) ·
`npm run quality:docs` — **tes** recherches `rg` sont également **rapportées** (commandes
exactes + sorties), pour que l'inventaire soit **reproductible** par un tiers.
