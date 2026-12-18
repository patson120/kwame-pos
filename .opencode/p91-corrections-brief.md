# Sous-lot `P9.1` — **Passe de correction bornée** (3 points factuels)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **2ᵉ passe** du sous-lot `P9.1`, sur le **même** agent (`p1-socle`), déclenchée par
> l'architecte après re-contrôle des livrables (`docs/MIGRATION_CADRAGE.md` ·
> `scripts/replay-proofs.sh`).

## 1. Ce qui est déjà acquis — **ne pas le refaire**

Le cadrage est **validé sur le fond** : relevé vérifié, arbitrages A et B tranchés,
invariants gelés, projet d'amendement `v2.30`. **Les contrôles de l'architecte sont
verts** (`tsc` 0 · `lint` 0/0 · build OK · `prisma validate` valide · `npm test`
**1 423 / 248 / 1 671** · `quality:all` exit 0 (les **8** garde-fous) · `db:verify`
**137/137**) et **tous** les chiffres re-mesurés par toi ont été **revérifiés** un à un
par l'architecte et sont **exacts** :

| Fait revérifié par l'architecte | Ton chiffre | Verdict |
| :--- | :---: | :--- |
| citations `node_modules/next` **dans le code** | **12** | ✅ |
| citations `next/dist/…` sans le préfixe | **2** | ✅ |
| mentions de `14.2.35` (code, 6 fichiers) | **22** | ✅ |
| `startTransition(async …)` | **3** emplacements / 3 fichiers | ✅ |
| `forwardRef` | **9** fichiers / **19** sites | ✅ |
| `.Provider` | **10** occurrences / **7** fichiers | ✅ |
| pages à `params`/`searchParams` synchrones | **14** fichiers | ✅ |
| appels `cookies()`/`headers()` | **4** appels / 4 fichiers + **3** appelants | ✅ |
| export `middleware` | `src/middleware.ts:162` | ✅ |
| `<form action=…>` | **1** seul | ✅ |
| runner `scripts/replay-proofs.sh` | rejoué par l'architecte (filtre `P84`) → **1/1 verte**, `db:verify` **137/137**, base restaurée, exit 0 | ✅ |

## 2. Les **3 corrections** à faire — et **rien d'autre**

### Correction 1 — § 8 « Ordre d'exécution proposé » : **recaler sur `PLAN.md`**

Le tableau § 8 attribue aux sous-lots de la phase 9 des **objets qui ne sont pas
ceux du plan** : il fait de `P9.5` le lot « Middleware / proxy », de `P9.6` le lot
« React 19 » et de `P9.8` le lot « Campagne de terrain ». Or `PLAN.md` (§ 4, phase 9)
fixe : `P9.4` = couche requête · `P9.5` = React 19 · `P9.6` = PWA/Serwist ·
`P9.7` = revalidation complète · `P9.8` = documentation + re-sign-off.

➜ **Remplace** le tableau § 8 par celui-ci (mêmes colonnes : étape · sous-lot · objet
· point de contrôle). **Le raisonnement de l'ordre reste le tien** (§ « Pourquoi cet
ordre ») ; seule l'affectation aux sous-lots change :

| Étape | Sous-lot | Objet | **Point de contrôle** (go / no-go) |
| :---: | :--- | :--- | :--- |
| 1 | **`P9.1`** (ce sous-lot) | Cadrage, arbitrages, invariants gelés, projet CDC `v2.30` | le présent document est **approuvé** ; le projet d'amendement est **transmis** |
| 2 | `P9.2` | **Amendement CDC `v2.30` ratifié** par l'utilisateur, puis appliqué (architecte) | CDC versionné **v2.30** ; renvois recalés (`AGENTS.md`, `PLAN.md`, `SUIVI.md`) |
| 3 | `P9.3` | **Montée des dépendances** (`next@16.4.6`, `react@19`, `react-dom@19`, `@types/react`, `@types/react-dom`, peers `next-intl` · `next-auth` · `@serwist/next`) + `package.json` : `"build": "next build --webpack"` (arbitrage A § 4) + adaptation de l'assertion `service-worker-guardrails.test.ts:143` (`"next build"` → `"next build --webpack"`) | `npm ls` sans `invalid` · `public/sw.js` **présent** après build · **mesure du temps de build** (§ 4.3, à compléter) · le build est **attendu en échec** sur le code applicatif (baseline de migration) |
| 4 | `P9.4` | **Couche requête** : **14** pages à paramètres asynchrones · **4** appels `cookies()`/`headers()` + **3** appelants · **5** mocks de `next/headers` · **bloc `eslint` retiré** de `next.config.mjs` (:263-265) · **`middleware` conservé** (arbitrage B § 5 : conservation, aucune écriture dans `src/middleware.ts`) · **re-mesure** des **12** citations `node_modules/next` + des **22** mentions de `14.2.35` | `npx tsc --noEmit` **0** · build **vert** sans renommage · `middleware-protocol.test.ts` et `p75-surface-contract.test.ts` **verts** |
| 5 | `P9.5` | **React 19** : re-mesure **explicite** du comportement de `startTransition(async …)` (**3** emplacements) · `forwardRef` (**9** fichiers) et `<Context.Provider>` (**7** éléments) **consignés comme dette** · **aucun** changement de comportement métier | le **comportement** de l'indicateur d'export est **re-mesuré** et **documenté** · suite verte |
| 6 | `P9.6` | **PWA / Serwist** : pipeline **inchangé** (`@serwist/next` + `injectManifest` au build, `swDest: "public/sw.js"`, `swUrl: "/sw.js"`) · **12** garde-fous Service Worker re-contrôlés · icônes PNG / manifest Android OLED · **réserve `AC-13` maintenue** (poste Android réel) | `public/sw.js` **présent** après build · précache **limité au shell** · les **8** garde-fous SW verts |
| 7 | `P9.7` | **Revalidation complète** : § 6 **de ce document**, intégralement — les **8** garde-fous, la suite, la campagne **46/46** avec `db:verify` **137/137** après **chaque** itération — **plus** le **re-relevé** des **2** réserves de terrain (`AC-01`, `AC-13`) **par le gérant**, **jamais** simulé (§ 6.6) | les **8** garde-fous à **0** ; la suite à **1 423 / 248 / 1 671** ; la campagne **46/46** verte ; les **2** réserves **relevées** sur la pile cible |
| 8 | `P9.8` | **Documentation, levée du risque résiduel et re-sign-off** : mise à jour des **15** documents de `docs/**` · risque `next@14.2.35` **levé** · dossier de sign-off **repris** avec les valeurs du jour · **bloc de signature § 7 de `docs/SIGNOFF.md` laissé INTACT** | `quality:docs` **0 anomalie** · aucun verdict d'`AC` ni d'exigence modifié · signature **humaine** |

> **Rappel de la règle** : la **migration elle-même** n'est **pas** un sous-lot de la
> phase 9 — les **8** sous-lots la **cadrent**, la **décident**, l'**exécutent** et la
> **revalident**. Le § 8 reste un **ordre d'exécution proposé**, pas un plan appliqué.

### Correction 2 — § 2.8 : le nombre d'éléments `<form>` est **faux**

Le cadrage écrit : « mesuré : **26** éléments `<form>` dans `src/`, dont **1** avec
`action` ». **Mesuré par l'architecte : 23** occurrences de `<form` dans `src/**/*.tsx`
(`rg -o "<form" src -g "*.tsx" | wc -l` → **23** ; **0** dans les `.ts`).

➜ Corrige **26** → **23**, et précise la commande de mesure (elle rend le chiffre
**reproductible** par un tiers).

### Correction 3 — § 3 (`E7`) et § 5.2 : l'ancre de la contrainte Edge est **décalée d'une ligne**

Le cadrage indique la contrainte Edge à `src/middleware.ts:131-144`. **Mesuré** :

- `:130` — `## Edge Runtime — contrainte structurante` (**le titre du bloc**) ;
- `:132-143` — le corps de la contrainte (« son graphe d'imports ne doit contenir **ni
  Prisma, ni `bcryptjs`, ni la configuration Auth.js** ») ;
- `:144` — la fermeture ` */` du bloc de commentaire.

➜ L'ancre exacte du bloc de contrainte est **`:130-144`** (titre + corps + fermeture) ;
le corps de la contrainte, à lui seul, est **`:132-143`**. Corrige **toutes** les
occurrences de l'ancre dans le document (`:131-144` → `:130-144`, ou `:132-143` selon
ce que la phrase désigne) et **ajoute la commande de mesure** (aussi reproductible).

## 3. Ce que tu ne touches pas — **strictement**

- **Aucune** modification de `src/**`, `prisma/**`, `locales/**`, `next.config.mjs`,
  `package.json`, `package-lock.json` — **le code applicatif n'est pas touché**.
- **Aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`,
  `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`).
- **Aucune** modification de `.opencode/p91-cdc-v230-draft.md` (dépôt de l'architecte) :
  le projet d'amendement `v2.30` est **validé sur le fond**, il n'est pas repris.
- **Aucune** modification de `scripts/replay-proofs.sh` : il a été **rejoué par
  l'architecte** (filtre `P84` → 1/1 verte, `db:verify` 137/137, base restaurée,
  exit 0) — il est **bon**.
- **Aucun** verdict des **16 `AC`** ni des **133** exigences · **bloc de signature § 7**
  de `docs/SIGNOFF.md` **intact**.
- **Aucun** commit, **aucun** push.

## 4. Périmètre de dépôt — autorisé

| Fichier | Action |
| :--- | :--- |
| `docs/MIGRATION_CADRAGE.md` | les **3** corrections ci-dessus (§ 8, § 2.8, ancre Edge § 3/§ 5.2) — et **rien d'autre** dans ce fichier |
| `docs/QUALITE.md` | **uniquement** si `npm run quality:docs` déplace les compteurs de la ligne § 7.1 (documents analysés · commandes vérifiées · liens vérifiés) **à la suite de tes corrections** : recale-les sur la valeur **re-mesurée** (l'architecte a déjà porté **370** commandes / **102** liens pour la passe `P9.1` — un **recalcul** après correction est attendu et autorisé) |

## 5. Contrôles à rejouer — **rapportés chiffrés**

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` ·
`npm test` · `npm run quality:all` (les **8** garde-fous) · `npm run db:verify`
(**137/137**) · `npm run quality:docs` (le compte de commandes/liens **re-mesuré**).

## 6. Ce que je veux lire dans ton rapport

1. Les **3 corrections** : avant / après, avec la **commande de mesure** de chaque
   chiffre corrigé.
2. Les **contrôles** rejoués, **chiffrés**.
3. Les **écarts** éventuels (aucun attendu — dis-le si tu en vois un).
4. Le **non fait** : ce qui reste et pourquoi.
