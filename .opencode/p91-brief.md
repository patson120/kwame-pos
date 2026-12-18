# Sous-lot `P9.1` — **Cadrage d'exécution et gel des invariants** (migration `next` 16.x)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **1ᵉʳ lot de la phase 9** (« Migration `next` 16.x »), ouverte le 12/12/2026 sur mandat du
> chef de projet (« je choisis la migration planifiée vers une version plus stable de `next` »).

## 1. Identité du sous-lot

- **ID** : `P9.1` — 1ᵉʳ lot de la phase 9
- **Intitulé** : **cadrer** la migration avant de la toucher — relevé exhaustif et **vérifié** des
  points de contact, **arbitrages** ouverts, **gel des invariants** de recette, **proposition**
  d'amendement CDC
- **Agent responsable** : `p1-socle` (socle technique, `next.config`, middleware, PWA, build)
- **Cible gelée** : **`next@16.4.6`** + React 19 (décision du chef de projet, 12/12/2026)
- **Dossier de décision** : `docs/MIGRATION_NEXT_16.md` (**680** lignes) — **lisible avant de
  commencer**, il contient l'état des lieux sourcé ; **tu le vérifies** (le code a bougé depuis)
- **Dépendances** : `P8.5` ✅
- **Exigences concernées** : `SEC-01` `NFR-01` (les **invariants** à préserver) `NFR-05` · § 2 du CDC
  (la **pile imposée**, qui doit **changer**)

## 2. Le fait, en termes de boutique

On va **changer de moteur** sous une boutique qui tourne : 26 routes, 59 Server Actions, 1 671
tests, 8 garde-fous, 192 fichiers de preuve, un PWA installable et une caisse qui doit **toujours**
encaisser. Le risque n'est pas « est-ce que ça compile » : c'est « **qu'est-ce qui a changé sans
que personne ne le voie** ».

C'est exactement ce que le sous-lot `P8.2` a appris sur les preuves (une assertion dépendait du
jour : elle rougissait sans qu'aucune ligne change) — ici, le même danger, à l'échelle de toute
l'application.

Le cadrage sert à une chose : **que la migration soit une opération rejouable et comparable**, et
non une suite de surprises.

## 3. Ce que tu dois livrer

### 3.1 Le **relevé vérifié** — la liste du dossier, **contrôlée** sur le code actuel

Le dossier `docs/MIGRATION_NEXT_16.md` § 2 donne une première liste. **Elle a été relevée le
12/12/2026** ; le code a bougé depuis (`P8.3`, `P8.4`). ➜ **Tu revérifies chaque point**, et tu
**signales tout écart** (un point disparu, un point nouveau, un compte faux).

Pour **chaque** famille, un tableau : `fichier:ligne` · l'API concernée · ce qui casse en `next@16`
· la **cible** de correction · le **dépôt** propriétaire du fichier.

| # | Famille à recenser | Attendu (à vérifier, pas à recopier) |
| :--- | :--- | :--- |
| 1 | Pages dont `params` / `searchParams` sont **synchrones** | **14** pages → API de requête **asynchrone** |
| 2 | Appels `cookies()` / `headers()` **synchrones** | **4** appels (`src/lib/locale-cookie.ts`, `src/server/auth/session-locale.ts`, `src/i18n/active-locale.ts`, `src/app/layout.tsx`) |
| 3 | Options de `next.config.mjs` **supprimées** en 16 | **1** bloc (`next.config.mjs:263-265`) — **vérifie** de quoi il s'agit |
| 4 | Citations de `node_modules/next` (versions **14**) | **19** occurrences, **4** fichiers → **à re-mesurer** après migration (condition `C7` du dossier) |
| 5 | `<Context.Provider>` (déprécié en React 19) | **8** emplacements / **7** fichiers |
| 6 | `forwardRef` (déprécié) | **9** fichiers |
| 7 | `startTransition(async …)` — **sémantique** de `isPending` | **2** emplacements (`src/components/audit/audit-export-buttons.tsx`) |
| 8 | `action` de formulaire **natif** | **1** (`src/components/admin/roles/role-matrix.tsx`) |
| 9 | `middleware` → `proxy` | `src/middleware.ts:162` + **contrainte Edge documentée** (`src/middleware.ts:124-143`) |
| 10 | Pipeline **PWA / Serwist** | `next.config.mjs:28,51-54` · `src/app/serwist.ts` · `src/app/sw.ts` (**305 l.**) · `src/app/serwist.json` · `src/lib/pwa/service-worker.ts` · `src/middleware.ts:305` |
| 11 | Suppressions **dures** React 19 (`ReactDOM.render`, `propTypes`, `defaultProps`, `useRef()`, `element.ref`, `createFactory`, `useFormState`, `string refs`, `react-dom/test-utils`) | **0** occurrence attendue — **à confirmer par un balayage** |
| 12 | `next/image`, `next/font`, `serverActions.bodySizeLimit`, `generateBuildId` | **conservés** en 16 — **à confirmer** sur la doc officielle et sur le code |

➜ Chaque ligne doit porter un **fait** (`fichier:ligne`), **pas** un copier-coller du dossier.

### 3.2 Les **deux arbitrages** — tranchés, pas esquissés

**A — `webpack` ou `Turbopack` ?**
`next@16` rend Turbopack **par défaut**. Or le pipeline PWA du projet est en **`injectManifest` au
build** (`@serwist/next` 9.5.15) : Turbopack déplace le Service Worker en **route handler**, ce qui
change l'**architecture** PWA (precache, `NetworkFirst`, `NetworkOnly` sur les écritures, cache
versionné par `buildId` — les **8** garde-fous Service Worker du § 4.1 du CDC).
➜ **Mesure** ce que Turbopack change **concrètement** dans ce dépôt (fichiers touchés, garde-fous
concernés, coût de revalidation), **mesure** ce qu'il apporte (temps de build : **avant / après**,
mesuré), puis **tranche**.
➜ **Recommandation attendue** (à confirmer ou à infirmer par tes mesures) : **rester sur webpack**
pour la migration — on ne change pas de framework **et** d'architecture PWA dans la même fenêtre.

**B — `middleware` → `proxy` ?**
➜ Vérifie **sur la doc officielle** ce qu'`next@16` fait exactement de `middleware.ts` (déprécié ?
supprimé ? renommé ? `proxy.ts` ?) et **quelle** contrainte s'applique au projet (le middleware
s'exécute-t-il sur l'**Edge runtime** ? — voir `src/middleware.ts:124-143`).
➜ Mesure ce que le renommage implique (fichiers, imports, tests qui l'atteignent : la preuve
`P75` — `src/lib/__tests__/p75-local-surface.test.ts` et `p75-surface-contract.test.ts` — teste la
**surface** exposée par le middleware : elle est **directement** concernée).
➜ **Tranche** : renommer maintenant, ou **later** (le CDC § 4.1 ne parle que du Service Worker) ?
➜ Si tu proposes de **later**, dis **ce qui** le permettrait (une option de config ? un warning ?).

### 3.3 Le **gel des invariants** — la base de comparaison

Un document de référence (versionné) qui dit **exactement** ce qui doit être **identique** après la
migration. Sans lui, la revalidation n'a **aucune** base de comparaison.

1. **Les 8 garde-fous** : commande + résultat attendu (`quality:todos` · `coverage` · `security` ·
   `a11y` · `code` · `deadcode` · `docs` · `actions`).
2. **La suite** : `npm test` → **1 423** verts / **248** ignorés / **1 671** tests, **141** fichiers,
   **durée** mesurée (rejoue **3** fois et donne la **médiane** + l'**amplitude** : la machine varie).
3. **Les 41 preuves opt-in** : la **liste** des variables `*_PROOF=1` (fichier + variable + nombre de
   tests attendu) — **re-measure**-les **une par une** et note le **compte** de chacune.
4. **`db:verify`** → **137/137**.
5. **La campagne** : le script de rejeu existe mais **vit dans `.opencode/replay*.sh`, qui est
   git-ignoré** (`.gitignore:52`) ➜ **livrable** : un **runner versionné** de la campagne, capable de
   rejouer les **41** preuves **une par une**, avec `db:verify` après chacune, et de **restaurer** la
   base à la fin. Emplacement proposé : `scripts/replay-proofs.sh` (dépôt `p6-recette` — **accord
   ci-dessous**). ➜ Ce runner est l'**outil de la migration** : il doit être **rejouable par un
   tiers**, sans environnement caché.
6. **Les 2 réserves de terrain** : `AC-01` (geste humain) et `AC-13` (poste Android) — elles ne sont
   **pas** automatisables : elles doivent être **relevées sur la pile actuelle** (base de
   comparaison) **puis** sur la nouvelle pile. Consigne cette **dépendance** dans le cadrage.

### 3.4 La **proposition** d'amendement CDC **v2.30** (pas l'amendement)

Rédige le **projet** de texte (dans le cadrage, section dédiée) :
- § 2 (la **pile imposée**) : `next@16.4.6` + React 19 — et **ce qui change** pour le projet ;
- les **conséquences normatives** à écrire : API de requête asynchrone · `middleware`/`proxy` ·
  dépréciations React 19 · Serwist (pipeline inchangé) ;
- ce qui **ne change pas** : **aucun** changement de schéma, **aucune** exigence nouvelle,
  **aucun** compteur modifié (**133** exigences · **16** `AC`), **aucun** changement de
  **comportement métier** ;
- le **périmètre** exact des hunks proposed (fichier + ancre + avant/après), comme pour `v2.29`.
➜ **Tu ne l'appliques pas** : l'amendement est **ratifié par l'utilisateur** au sous-lot `P9.2`
(architecte). Tu remets un **projet**, l'architecte l'applique.

### 3.5 Le **livrable**

- **`docs/MIGRATION_CADRAGE.md`** (**créé**) — le cadrage : relevé vérifié, arbitrages A et B,
  invariants gelés, projet d'amendement v2.30, **ordre d'exécution** proposé, **risques** et
  **points de contrôle**.
- **`scripts/replay-proofs.sh`** (**créé**) — le runner versionné de la campagne (§ 3.3.5).
- **Aucune** modification de code applicatif, de `package.json`, de `package-lock.json`.

## 4. Ce que tu ne fais pas

- Tu **n'exécutes aucune** migration : pas de `npm install`, pas de changement de version, pas de
  modification de `next.config.mjs`, pas de renommage de `middleware.ts`, pas de modification de
  `src/app/sw.ts` ou de `src/app/serwist.ts`.
- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`,
  `TEMPLATE_RECU.md`).
- Tu ne modifies **aucun** fichier de `src/**`, `prisma/**`, `locales/**` (déposits d'autres agents).
- Tu ne modifies **aucun** verdict des **16 `AC`** ni des **133 exigences** ; le **bloc de signature
  § 7** de `docs/SIGNOFF.md` reste **INTACT**.
- Tu ne committes pas, tu ne pousses pas.

## 5. Accords de dépôt demandés (accord de l'architecte — à consigner au § 5 de `SUIVI.md`)

| Dépôt | Titulaire | Accord demandé pour ce sous-lot |
| :--- | :--- | :--- |
| `docs/MIGRATION_CADRAGE.md` (**création**) | `p6-recette` | **accordé** : **création** du document de cadrage + mises à jour **strictement bornées** aux compteurs que ton cadrage rend faux (dates, durées, comptes de tests) |
| `scripts/replay-proofs.sh` (**création**) | `p6-recette` | **accordé** : **création** du runner **versionné** de la campagne de preuve — **strictement borné** à ce fichier ; il doit être **exécutable**, **paramétrable** (`BASE_URL`, filtres) et **restaurer** la base en fin de campagne |
| `src/**` · `prisma/**` · `locales/**` · `next.config.mjs` · `package.json` | divers | **aucun** accord, **aucune** écriture |

## 6. Contrôles à exécuter (rapportés **chiffrés**)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` · `npm run quality:coverage` · `npm run quality:security` ·
`npm run quality:a11y` · `npm run quality:code` · `npm run quality:deadcode` · `npm run quality:docs` ·
`npm run quality:actions` · `npm run quality:all` · `npm run db:verify` (**137/137**) ·
**la campagne rejouée « une par une »** avec ton runner versionné, `db:verify` **137/137** après
chaque preuve — et **le compte de tests de chaque preuve** noté dans le cadrage.

➜ **Protocole** : après `npm run build`, **redémarrer** le serveur ; après **tout** reset de base, le
redémarrer également. Les preuves **modifient** la base : `db:verify` doit rester à **137/137** après
chacune.

## 7. Ce que je veux lire dans ton rapport

1. Le **relevé vérifié** — chaque famille, avec les **écarts** par rapport au dossier du 12/12/2026.
2. Les **deux arbitrages** (webpack/Turbopack · middleware/proxy) : la **mesure**, la **décision**,
   l'argument, et le **coût** de la décision inverse.
3. Les **invariants gelés** — la liste **exécutable** (commandes + résultats attendus) qui servira
   de **base de comparaison** en `P9.7`.
4. Le **projet d'amendement v2.30** (hunks, périmètre, ce qui ne change pas).
5. Les **écarts et points à valider**, et ce que tu as **refusé de faire** (et pourquoi).
