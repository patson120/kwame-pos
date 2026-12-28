# Dossier de décision — migration `next` 16.x

> **Sous-lot `P8.5`** — 5ᵉ et **dernier** lot de la phase 8 (« Fiabilisation &
> closure »). **Rédacteur** : `p6-recette` (mesures, dossier de livraison) ·
> **Arbitrage** : `architecte` · **Décision** : **chef de projet**.
>
> **État de ce document** : **dossier de décision**. **Aucune migration n'a été
> exécutée.** Aucune dépendance n'a été modifiée, aucun fichier de code
> applicatif n'a été touché, aucune branche « à blanc » n'a été ouverte.
>
> **Date des mesures et des consultations** : **12/12/2026**.
>
> **Note de relecture — passe documentaire `P9.2` (18/12/2026)** : ce dossier est
> un **relevé daté du 12/12/2026** : il décrit l'état du CDC **avant**
> l'amendement `v2.30` (**appliqué et ratifié le 18/12/2026**). Les **renvois
> de section** qu'il porte ont été **recalés** — la pile imposée est au **§ 4**
> (le **§ 2** est le glossaire) — ; les **énoncés** qui décrivent la pile
> imposée *au moment du relevé* (`next@14` + React 18) restent **ceux du
> relevé** : l'état **courant** du CDC (`v2.36`) est la pile imposée
> `next@16.4.6` + React 19 (§ 4), la pile **livrée** restant `next@14.2.35`
> jusqu'à la montée de dépendance (`P9.3`).
>
> **Suite du 2026-12-20 (sous-lot `P9.8`)** : ce dossier est un **relevé daté
> du 12/12/2026** — il est **conservé tel quel**, **rien n'y est effacé**.
> La **décision de pile** qu'il portait a été **prise par le chef de projet**
> et la migration a été **exécutée** (phase 9 : `P9.3` → `P9.8`) : la pile
> **livrée** est désormais **`next@16.4.6` + React 19.3.1** (build **webpack
> explicite**), et le **risque runtime** porté par `next@14.2.35` est **levé** —
> les **2** vulnérabilités runtime sont **fermées**. La revalidation complète
> est consignée dans [docs/REVALIDATION_P9_7.md](REVALIDATION_P9_7.md) ; l'état
> courant de l'analyse d'exposition est dans [docs/QUALITE.md](QUALITE.md) § 6.2.
>
> **Relevé vérifié le 12/12/2026** par le sous-lot `P9.1` (cadrage de la
> migration) : les volumes et comptes de ce dossier ont été **contrôlés** sur
> le code courant — un **compte** était faux (**19** → **12** citations
> `node_modules/next` en code, voir l'errata du § 2.1.3), un **point de
> contact** s'était ajouté (`startTransition(async …)` : **2** → **3**
> emplacements) et une **ancre** avait dérivé (contrainte Edge :
> `:124-143` → `:131-144`). Voir [docs/MIGRATION_CADRAGE.md](MIGRATION_CADRAGE.md)
> § 3.
>
> **Renvois** : analyse d'exposition courante — [docs/QUALITE.md](QUALITE.md)
> § 6.2 · réserve `AN-P6.2` — [docs/DURCISSEMENT.md](DURCISSEMENT.md) § 7 ·
> journal de recette — [docs/RECETTE.md](RECETTE.md) § 4.6 · risque résiduel
> accepté — [docs/SIGNOFF.md](SIGNOFF.md) § 6.

---

## 0. Résumé exécutif

Le POS tourne sur `next@14.2.35` (React 18), une version publiée le
**11/12/2025** — soit **12 mois** avant ce dossier — et **dernière version
`14.x` jamais publiée** ; `npm audit` y relève **2 vulnérabilités runtime**
(**1 critique** sur `next` — **26** avis — et **1 haute** sur le `postcss`
embarqué), dont l'exposition résiduelle, **bornée** depuis le sous-lot `P7.5`
(traitement **256 Kio**, réception **1 Mio**, refus de méthode `405`), se
résume à la famille « **déni de service non authentifié** » : le vecteur encore
ouvert est le **corps en transfert par morceaux**. Passer à `next@16`
supposerait **React 19**, donc une **divergence du CDC § 4** (qui impose
`next@14` + React 18), à ratifier comme amendement ; le relevé des points de
contact réels dans ce dépôt est **fiable et borné** — **14** pages à
paramètres asynchrones, **4** appels `cookies()`/`headers()` synchrones,
**1** option de configuration supprimée, **1** renommage de middleware
(`middleware` → `proxy`) qui **heurte la contrainte Edge** documentée du
projet, et **1** bascule d'architecture PWA (`injectManifest` au build →
route handler) si Turbopack est adopté — mais la **revalidation** ne s'|impose
jamais d'elle-même : **43** fichiers de preuve, **1 671** tests, **26** routes,
**59** Server Actions, **8** garde-fous et **~190** fichiers de preuve
adossés aux **133** exigences et aux **16** critères d'acceptation, dont **2**
réserves de terrain (`AC-01`, `AC-13`) qui **ne sont pas automatisables** et
qui constituent la **base de comparaison** à préserver. **Recommandation :
issue (B) — migration planifiée**, après la levée des réserves de terrain,
dans une **phase dédiée** avec **campagne de revalidation dédiée** et
**amendement CDC ratifié** ; **cible de version : `16.4.6`** (et non
`16.5.0`), parce que les deux versions corrigent **exactement la même plage**
de vulnérabilités (`<= 16.3.0-preview.10`) alors que `16.5.0` ajoute une
**mineure** de changements de comportement **sans rapport avec la sécurité** —
le gain de sécurité est nul, le coût de régression n'est pas. **La décision
de migration reste en attente du chef de projet** ; l'exposition est
**bornée**, non supprimée.

---

## 1. Objet, périmètre et méthode

### 1.1 Ce que ce dossier est — et ce qu'il n'est pas

| Ce qu'il est | Ce qu'il n'est **pas** |
| :--- | :--- |
| Une **analyse sourcée et mesurée** de ce qui casse, version par version, brique par brique | Un **essai** de migration — **aucune** dépendance n'a été modifiée, **aucun** `npm install` n'a été exécuté sur le dépôt |
| Une **évaluation de coût** de revalidation, **chiffrée sur ce dépôt** | Un **plan d'exécution** appliqué — le plan du § 6.4 est **proposé**, non exécuté |
| Une **recommandation argumentée** avec ses **conditions** | Une **décision** — la décision de pile appartient au **chef de projet** ; l'amendement du CDC (v2.30) est **préparé par l'architecte** et **ratifié par le chef de projet** |
| Le **renvoi** depuis les documents de livraison vers une décision documentée | Un **verdict** : **aucun** statut des **16 `AC`** ni des **133 exigences** n'est modifié, et le **bloc de signature § 7** de [docs/SIGNOFF.md](SIGNOFF.md) reste **intact** |

### 1.2 Méthode — chaque affirmation est **sourcée** ou **mesurée**

Deux régimes, jamais mélangés :

1. **SOURCÉ** — documentation officielle du fournisseur, citée avec son URL et
   la date de consultation (**12/12/2026**) ;
2. **MESURÉ** — relevé effectué dans **ce** dépôt, citable par
   `fichier:ligne` ou par une **commande** et son **sortie chiffrée**.

Les enregistrements npm (`npm view`, `npm audit`) sont des **mesures** du
registre public au **12/12/2026** : ils ne sont pas de la documentation
officielle, mais ils sont **reproductibles**.

### 1.3 Sources officielles consultées — le **12/12/2026**

| # | Source | URL | Consultée le |
| :--- | :--- | :--- | :--- |
| `S1` | Next.js — « How to upgrade to version 16 » (guide de migration ; `lastUpdated: 2026-12-04`) | <https://nextjs.org/docs/app/guides/upgrading/version-16> | 12/12/2026 |
| `S2` | Next.js — fiche de version `v16.5.0` | <https://github.com/vercel/next.js/releases/tag/v16.5.0> | 12/12/2026 |
| `S3` | Next.js — fiche de version `v16.4.6` | <https://github.com/vercel/next.js/releases/tag/v16.4.6> | 12/12/2026 |
| `S4` | Next.js — fiche de version `v16.5.1` (`latest`) | <https://github.com/vercel/next.js/releases/tag/v16.5.1> | 12/12/2026 |
| `S5` | Next.js — page de configuration `serverActions` (`lastUpdated: 2026-11-11`) | <https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions> | 12/12/2026 |
| `S6` | Next.js — page de configuration `generateBuildId` (`lastUpdated: 2026-10-01`) | <https://nextjs.org/docs/app/api-reference/config/next-config-js/generateBuildId> | 12/12/2026 |
| `S7` | React — « React 19 Upgrade Guide » (25/04/2024) | <https://react.dev/blog/2024/04/25/react-19-upgrade-guide> | 12/12/2026 |
| `S8` | `next-intl` — « Proxy / middleware » (note : « `proxy.ts` was called `middleware.ts` up until Next.js 16 ») | <https://next-intl.dev/docs/routing/middleware> | 12/12/2026 |
| `S9` | `next-intl` — « Getting started » (App Router) | <https://next-intl.dev/docs/getting-started/app-router> | 12/12/2026 |
| `S10` | `next-intl` — liste des versions publiées | <https://github.com/amannn/next-intl/releases> | 12/12/2026 |
| `S11` | Serwist — « Getting started » (`@serwist/next`, **webpack**) | <https://serwist.pages.dev/docs/next/getting-started> | 12/12/2026 |
| `S12` | Serwist — « Turbopack » (`@serwist/turbopack`, **route handler**) | <https://serwist.pages.dev/docs/next/turbo> | 12/12/2026 |

**Mesures de registre** (reproductibles, `12/12/2026`) : `npm audit --json`,
`npm view next@<v> version time dependencies peerDependencies engines`,
`npm view next-intl@<v> peerDependencies time`,
`npm view next-auth@<v> peerDependencies dist-tags`,
`npm view @serwist/next@<v> peerDependencies dist-tags time`.

---

## 2. État des lieux — ce qui casse, concrètement

### 2.1 `next` 14 → 16

#### 2.1.1 Les ruptures **dures** (comportement ou compilation modifié)

| # | Rupture | Source | Point de contact **réel** dans ce dépôt | Portée mesurée |
| :--- | :--- | :--- | :--- | :--- |
| `N1` | **API de requête asynchrones** — l'accès **synchrone** à `cookies()`, `headers()`, `draftMode()`, `params`, `searchParams` est **supprimé** (la compatibilité temporaire de la 15 est retirée) | `S1` | `src/i18n/active-locale.ts:48` (`cookies()`), `src/lib/locale-cookie.ts:38` et `src/lib/locale-cookie.ts:48` (`cookies()`), `src/server/auth/session-locale.ts:44` (`headers()`), `src/app/layout.tsx:217` (`headers()`) | **4** appels dans **4** fichiers ; **2** d'entre eux sont dans des fonctions **non-async** (`hasLocaleCookie`, `writeLocaleCookie` — `src/lib/locale-cookie.ts:37,46`) → signature à changer, donc **2 appelants** à ajuster |
| `N2` | **`params` / `searchParams` synchrones** dans les pages | `S1` | **14** fichiers de page : `src/app/(admin)/admin/audit/page.tsx`, `src/app/(admin)/customers/[id]/page.tsx`, `src/app/(admin)/customers/page.tsx`, `src/app/(admin)/debts/page.tsx`, `src/app/admin/roles/page.tsx`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/switch-cashier/page.tsx`, `src/app/(inventory)/inventory/movements/page.tsx`, `src/app/(inventory)/inventory/page.tsx`, `src/app/(pos)/pos/page.tsx`, `src/app/(pos)/pos/refunds/page.tsx`, `src/app/(pos)/pos/shift/page.tsx`, `src/app/(pos)/reports/shifts/[id]/page.tsx`, `src/app/(pos)/reports/shifts/page.tsx` | **14** fichiers de page, **3** segments dynamiques (`customers/[id]`, `reports/shifts/[id]`, `api/auth/[...nextauth]`) ; les **14** sont des pages à **rendu dynamique** (`ƒ`) |
| `N3` | **`middleware` → `proxy`** — le nom de fichier et l'export `middleware` sont **dépréciés** ; `proxy` s'exécute en runtime **`nodejs`**, **non configurable** ; le runtime **`edge`** n'est **pas** supporté par `proxy` (le guide indique de **conserver `middleware`** pour rester en Edge) | `S1` | `src/middleware.ts:162` (`export async function middleware`) → renommage en `proxy` + runtime `nodejs` **obligatoire** | **POINT DE CONTACT MAJEUR** — le projet **documente** sa contrainte Edge (`src/middleware.ts:124-143`) : le graphe d'imports du middleware **ne doit contenir ni Prisma, ni `bcryptjs`, ni la configuration Auth.js**. Passer en `proxy` (Node) **supprime cette contrainte structurelle** — c'est un **arbitrage de sécurité**, pas une simple adaptation de nom de fichier. Le middleware actuel importe `src/server/auth/permissions.ts` et `src/server/auth/session-token.ts` (`src/middleware.ts:17-18`), tous deux **compatibles Edge** ; l'élargissement au runtime Node est **sans risque** mais **annule une garantie documentée** |
| `N4` | **Option `eslint` supprimée** de `next.config` (et commande `next lint` retirée ; `next build` ne lance plus le lint) | `S1` | `next.config.mjs:263-265` (`eslint: { ignoreDuringBuilds: true }`) | **1 bloc à supprimer**. Le projet a déjà la bonne organisation : le lint est **séparé** (`npm run lint`, script `eslint .`) — aucune perte |
| `N5` | **Turbopack par défaut** pour `next dev` **et** `next build` ; un `webpack` configuré fait **échouer** le build | `S1` | `next.config.mjs:5-9` (le commentaire « build webpack (comportement par défaut de `next build` sur Next 14 ; Turbopack n'est jamais activé ») devient **périmé**) ; `package.json` scripts `dev` / `build` | Le projet **n'a pas** de configuration `webpack` propre, mais **Serwist en injecte une** (§ 2.5) → le build **échouerait** sans option de repli. Le repli documenté est le drapeau `--webpack` |
| `N6` | **`next/image` — nouveaux défauts** : `qualities` → `[75]`, `minimumCacheTTL` 60 s → **4 h**, `imageSizes` sans `16`, `maximumRedirects` → **3**, **blocage des IP locales**, `images.domains` déprécié | `S1` | `src/app/page.tsx:448` et `:455`, `src/components/inventory/product-card.tsx:54`, `src/components/pos/product-tile.tsx:114` et `:129`, `src/components/pos/category-filter.tsx:119` — **5** usages, **tous** en image **locale** | **Aucun impact** : `rg -n "quality=" src/` → **0** occurrence ; `next.config.mjs` ne définit **aucune** section `images` (donc `remotePatterns` vide, `dangerouslyAllowSVG` à `false`) ; **aucune** image `.avif`/`.svg` dans `public/` |
| `N7` | **`revalidateTag(tag)`** exige un second argument (`cacheLife`) ; **`updateTag`** et **`refresh`** apparaissent | `S1` | **Aucun** : `rg -n "next/cache\|revalidateTag\|revalidatePath\|unstable_cache" src/` → **0** occurrence | **Aucun impact** |
| `N8` | **Suppressions diverses** : `serverRuntimeConfig` / `publicRuntimeConfig`, `experimental.dynamicIO`, `experimental.useCache`, `experimental.ppr`, `unstable_rootParams`, `devIndicators.*`, **AMP** | `S1` | **Aucun** : `next.config.mjs` n'expose que `experimental.serverActions` (`next.config.mjs:253-262`) ; `rg -n "next/config" src/` → **0** occurrence | **Aucun impact** |
| `N9` | **Routes parallèles** — tout emplacement exige un `default.js` explicite | `S1` | **Aucune** route parallèle (`@slot`) dans `src/app/**` | **Aucun impact** |
| `N10` | **Node.js ≥ 20.9.0**, **TypeScript ≥ 5.1.0**, navigateurs Chrome/Edge/Firefox ≥ 111, Safari ≥ 16.4 | `S1` ; `npm view next@16.4.6 engines` → `{ "node": ">=20.9.0" }` | `package.json` → `"node": ">=20.11"` ; `typescript` **5.7.3** | **Conforme** : les deux exigences sont **déjà** satisfaites, avec marge |
| `N11` | **`next dev` et `next build`** utilisent des répertoires de sortie séparés (`.next/dev`) + verrou de répertoire | `S1` | `package.json` scripts `dev` / `build` | **Aucun impact** en production ; à surveiller en développement (verrou de répertoire) |
| `N12` | **`generateBuildId`** toujours supporté | `S6` | `next.config.mjs:266` (`generateBuildId: () => buildId`) et `next.config.mjs:267-269` (`env.NEXT_PUBLIC_BUILD_ID`) | **Aucun impact** : le versionnage des caches du Service Worker (garde-fou CDC § 4.1 n° 5) **survit** tel quel |

#### 2.1.2 Ce qui **survit** — et c'est le point rassurant

| Élément | Verdict | Source / mesure |
| :--- | :--- | :--- |
| `experimental.serverActions.bodySizeLimit` | **CONSERVÉ** en 16, y compris la clé `experimental.serverActions` et la valeur par défaut « 1 MB » | `S5` (`lastUpdated: 2026-11-11`, donc **postérieur** à la 16.5.0) |
| ⇒ **la borne de traitement `256kb`** posée par `P7.5` (`next.config.mjs:248,255`) | **survit** à la migration | `S5` + `next.config.mjs:248` |
| `experimental.serverActions.allowedOrigins` (volontairement vide) | **CONSERVÉ** en 16, toujours sous `experimental` | `S5` ; `next.config.mjs:229-238` |
| ⇒ **le contrôle CSRF** du framework reste celui par défaut | **survit** | `S5` |
| `poweredByHeader`, `reactStrictMode`, `env` | **CONSERVÉS** | `next.config.mjs:251,252,267` |
| `next/font/local` | **CONSERVÉ** | `S1` ; `src/app/layout.tsx:2` |
| `metadata` / `manifest.ts` / `viewport` | **CONSERVÉS** | `src/app/manifest.ts`, `src/app/layout.tsx` |

#### 2.1.3 Une **divergence de sémantique** à mesurer, pas à supposer

`S5` décrit, pour la 16, une borne appliquée au **corps HTTP brut** (« the
limit applies to the raw HTTP request body, including the bytes that
`multipart/form-data` adds »). La justification de `P7.5`
(`next.config.mjs:167-205`) repose sur un comportement **mesuré en 14.2.35** :
comparaison de `actionData.length` (longueur de **caractères** UTF-16) **après**
lecture du corps en mémoire (`node_modules/next/dist/server/app-render/action-handler.js:488-499`).

> **Conséquence à assumer** : les **12** citations de `node_modules/next`
> **dans le code** (`next.config.mjs:89,90,91,217,233,235` · `src/middleware.ts:64,186` ·
> `src/lib/access-protocol.ts:162,213,218` ·
> `src/lib/__tests__/p75-local-surface.test.ts:67`) become **caduques** dès la
> majoration : elles **désignent** des emplacements de la version 14. Elles
> doivent être **re-mesurées** sur la version cible, puis réécrites. Ce sont
> des **commentaires de justification**, pas des assertions exécutables — les
> **deux** preuves `P7.5` (`src/lib/__tests__/p75-local-surface.test.ts`,
> `src/lib/__tests__/p75-surface-contract.test.ts`) ne **lisent pas**
> `node_modules/next` : elles ne casseront pas, mais leur **justification
> textuelle** sera inexacte.
>
> **Errata (`P9.1`, 12/12/2026)** : le décompte initial de **19** incluait
> **7** entrées de `package-lock.json` (lignes 5246, 5296, 5323, 5357, 5363,
> 5403, 5411) — des **chemins de paquets**, sans valeur de citation et sans
> version épinglée. Le volume réel à re-mesurer est de **12** citations dans
> **4** fichiers, plus **2** citations de `next/dist/…` sans le préfixe
> `node_modules/` (`src/app/serwist.ts:20`,
> `src/lib/__tests__/p75-surface-contract.test.ts:71`) et **22** mentions de la
> version `14.2.35` dans **6** fichiers. Détail : [docs/MIGRATION_CADRAGE.md](MIGRATION_CADRAGE.md) § 2.4 et § 3.

### 2.2 `react` 18 → 19

**Mesure exhaustive du code livré** (`rg` sur `src/**`) :

| API supprimée en React 19 | Occurrences dans ce dépôt | Verdict |
| :--- | :---: | :--- |
| `ReactDOM.render` / `ReactDOM.hydrate` / `unmountComponentAtNode` / `findDOMNode` | **0** | **Aucun impact** |
| `propTypes` / `defaultProps` (fonctions) | **0** | **Aucun impact** |
| `contextTypes` / `getChildContext` (Context legacy) | **0** | **Aucun impact** |
| `React.createFactory` | **0** | **Aucun impact** |
| `useRef()` sans argument | **0** | **Aucun impact** |
| accès à `element.ref` | **0** | **Aucun impact** (déprécié, pas supprimé) |
| `react-dom/test-utils` | **0** | **Aucun impact** |
| `string refs` | **0** | **Aucun impact** |
| `useFormState` | **0** | **Aucun impact** (l'API devient `useActionState`) |
| `JSX` global / `React.JSX` | **0** | **Aucun impact** |

**Les trois contacts réels** — tous **dépréciés mais supportés**, donc
**non bloquants**, mais à **planifier** :

| # | Contact | Emplacement | Portée | Nature du changement |
| --- | :--- | :--- | :---: | :--- |
| `R1` | `forwardRef` | **9** composants d'interface : `src/components/ui/amount.tsx`, `src/components/ui/select.tsx` (×3), `src/components/ui/card.tsx` (×6), `src/components/ui/badge.tsx`, `src/components/ui/button.tsx`, `src/components/ui/input.tsx`, `src/components/ui/separator.tsx`, `src/components/ui/label.tsx`, `src/components/ui/dialog.tsx` (×4) | **9** fichiers | En React 19, `ref` devient une **prop ordinaire** ; `forwardRef` reste **fonctionnel** mais **déprécié**. Migration possible, **non obligatoire** |
| `R2` | `<Context.Provider>` | `src/components/offline/offline-sync-provider.tsx:203`, `src/components/offline/offline-catalog-provider.tsx:401`, `src/components/pos/pin-manager-provider.tsx:263` et `:280`, `src/components/pos/pos-payment-provider.tsx:1466`, `src/components/pos/pos-cart-provider.tsx:720`, `src/components/pos/pos-selection-provider.tsx:115` et `:117`, `src/components/pos/pos-tickets-provider.tsx:638` | **8** emplacements dans **7** fichiers | Syntaxe `<Context value={…}>` désormais possible ; l'ancienne syntaxe reste **supportée** |
| `R3` | `startTransition(async () => …)` | `src/components/audit/audit-export-buttons.tsx:75` et `src/components/audit/audit-export-buttons.tsx:114` | **2** | **Changement de sémantique** : en React 18, une fonction `async` passée à `startTransition` est traitée comme **synchrone** (la transition se termine au retour de la partie synchrone, `isPending` retombe tôt) ; en React 19, la transition **reste en attente** jusqu'à la résolution de la promesse. L'indicateur « en cours » de l'export d'audit **changera de comportement** — à **re-mesurer** (accessibilité : le retour visuel doit rester exact) |

**Point d'attention supplémentaire** : `src/components/admin/roles/role-matrix.tsx:92`
emploie `<form action={updateRolePermissionAction}>` — c'est-à-dire la branche
**« formulaire natif »**. En React 19, les **actions de formulaire natives**
deviennent le chemin canonique : le comportement de ce formulaire doit être
**vérifié explicitement** (il est aujourd'hui couvert par la preuve
`P8.3`/`P8.4` via le manifeste d'actions partagé, donc **observable**).

`react-dom/server` (`renderToStaticMarkup`) est employé par **3** fichiers de
test (`src/lib/__tests__/p41bis-entry.test.ts`,
`src/lib/__tests__/p43-copy.test.ts`, `src/lib/__tests__/p53-service.test.ts`) :
l'API **reste disponible** en React 19.

### 2.3 `next-intl` 4.15.1

| Question | Réponse | Source |
| :--- | :--- | :--- |
| `next-intl@4.15.1` accepte-t-il `next@16` ? | **Oui** — `peerDependencies.next` = `^12.0.0 \|\| ^13.0.0 \|\| ^14.0.0 \|\| ^15.0.0 \|\| ^16.0.0` | `npm view next-intl@4.15.1 peerDependencies` (12/12/2026) |
| Accepte-t-il React 19 ? | **Oui** — `peerDependencies.react` inclut `^19.0.0` | idem |
| Une version plus récente est-elle requise ? | **Non pour `next@16`** — la version installée suffit formellement. Les versions suivantes existent : `4.15.2` et `4.15.3` (19/11/2026), `4.16.0`…`4.16.4` (23/11 → 07/12/2026), `4.17.0`…`4.17.2` (08 → 10/12/2026) ; leurs notes de version ne mentionnent **aucun** correctif « Next 16 » | `npm view next-intl time` ; `S10` |
| Le plugin `createNextIntlPlugin` change-t-il ? | **Non** — usage identique (`next.config.mjs:29,56`) ; `getRequestConfig(async …)` est déjà **async** (`src/i18n/request.ts:38-45`) | `S9` ; `src/i18n/request.ts` |
| Le middleware `next-intl` est-il concerné par `proxy` ? | **Non** — le projet **n'utilise pas** `createMiddleware` (la langue est portée par un **cookie**, pas par un préfixe d'URL) ; `next-intl` n'a de « middleware » que si le projet en a un | `S8` ; `src/i18n/active-locale.ts`, `src/lib/locale-cookie.ts` |
| **Point de contact réel** | **Le `cookies()` synchrone** de `src/i18n/active-locale.ts:48` — c'est le **seul** point de friction `next-intl`/`next@16` dans ce dépôt | `N1` |

### 2.4 `next-auth` 5.0.0-beta.32

| Question | Réponse | Source |
| :--- | :--- | :--- |
| La bêta 32 accepte-t-elle `next@16` ? | **Oui** — `peerDependencies.next` = `^14.0.0-0 \|\| ^15.0.0 \|\| ^16.0.0` ; `peerDependencies.react` = `^18.2.0 \|\| ^19.0.0` | `npm view next-auth@5.0.0-beta.32 peerDependencies` (12/12/2026) |
| Existe-t-il une bêta plus récente ? | **Non** — `5.0.0-beta.32` est la **dernière** bêta publiée (`dist-tag.beta` = `5.0.0-beta.32` ; `dist-tag.latest` = `4.24.15`, la branche 4 **stable**) | `npm view next-auth dist-tags versions` (12/12/2026) |
| Le handler change-t-il ? | **Non** — `export const { GET, POST } = handlers` (`src/app/api/auth/[...nextauth]/route.ts:21`) reste le contrat ; le fournisseur `Credentials` et `authorize` (`src/server/auth/config.ts:194-326`) sont inchangés | `src/server/auth/config.ts` |
| `auth()` est-il impacté ? | **Non** — appelé dans **20+** emplacements (`src/app/layout.tsx`, `src/app/(admin)/…`, `src/app/(inventory)/…`, `src/app/(pos)/…`, `src/server/*/actor.ts`) ; le contrat de `auth()` est stable | `rg -n "\bauth\(\)" src/` |
| Le renommage `middleware` → `proxy` touche-t-il Auth.js ? | **Non** — le projet **n'exporte pas** `auth` comme middleware ; son middleware est **entièrement maison** (`src/middleware.ts`) | `src/middleware.ts` |

### 2.5 `@serwist/next` 9.5.15 — **le point le plus structurant**

| Question | Réponse | Source |
| :--- | :--- | :--- |
| La contrainte formelle admet-elle `next@16` ? | **Oui** — `peerDependencies` = `next: ">=14.0.0"`, `react: ">=18.0.0"`, `typescript: ">=5.0.0"`, `@serwist/cli: "^9.5.15"` | `npm view @serwist/next@9.5.15 peerDependencies` (12/12/2026) |
| Le guide officiel « webpack » s'applique-t-il encore ? | **Oui, et seulement lui** — le guide « Getting started » commence par : « This quick guide is meant for **webpack**. If you are using Turbopack, head to the Turbopack quick guide » | `S11` |
| Que change le chemin Turbopack ? | **Une architecture différente** : paquet **`@serwist/turbopack`** (et non `@serwist/next`), Service Worker **servi par un route handler** `app/serwist/[path]/route.ts` (et non écrit dans `public/sw.js` au build), `swUrl` = `/serwist/sw.js`, et un composant `<SerwistProvider swUrl="/serwist/sw.js">` dans le layout racine. La note précise : « **Serwist 10 and newer will only support Next.js 15.0.0 and above** » | `S12` |
| Versions disponibles | `latest` = **9.6.0** (25/11/2026) ; `preview` = **10.0.0-preview.14** — la série **10** est celle alignée sur Next 16 | `npm view @serwist/next dist-tags time` (12/12/2026) |

**Conséquence mesurée dans ce dépôt** — l'architecture PWA actuelle est
**entièrement** du « build `injectManifest` » :

| Élément actuel | Emplacement | Ce qu'il faudrait pour passer au chemin Turbopack |
| :--- | :--- | :--- |
| Plugin de build `withSerwistInit` | `next.config.mjs:28,51-54` | Remplacer par `withSerwist` de `@serwist/turbopack` (`S12`) |
| `swSrc: "src/app/sw.ts"` | `src/app/serwist.json` | Inchangé, mais compilé par la route handler |
| `swDest: "public/sw.js"` (écrit au build) | `src/app/serwist.json` | **Disparu** : le SW est servi par la route handler |
| `swUrl: "/sw.js"` | `src/app/serwist.json` | Devient `/serwist/sw.js` |
| `scope: "/"` · `register: true` | `src/app/serwist.json` | À re-vérifier |
| Exclusion du SW du matcher du middleware | `src/middleware.ts:305` (`sw\\.js`, `sw\\.js\\.map`) | **À réécrire** (`/serwist/…`) |
| Source du Service Worker (**305 lignes**) | `src/app/sw.ts` | **Réécrire** : `@serwist/next/worker` → `@serwist/turbopack/worker`, `injectionPoint` |
| Constantes du SW (préfixe de cache, route shell, bornes) | `src/lib/pwa/service-worker.ts` | À recaler |
| Preuve d'installation PWA | `FCT-901`, `FCT-902`, `NFR-02` — **réserves de terrain** `AC-13` | **Non automatisable** : c'est la réserve la plus coûteuse à revalider |

**L'alternative documentée** : rester sur `@serwist/next` 9.5.15 + webpack, en
construisant avec le drapeau `--webpack` (`S1`). C'est **gratuit** côté
Service Worker, mais c'est un **chemin d'exception** dans la 16 (le guide
recommande Turbopack), et le projet perdrait le benefit de la nouvelle chaîne
de build.

### 2.6 Briques **sans effet** — mesuré

| Brique | Version | Effet de la migration | Mesure |
| :--- | :--- | :--- | :--- |
| `prisma` / `@prisma/client` | **5.22.0** | **Aucun** — aucune API Next.js employée | `prisma/schema.prisma` ; `npx prisma validate` → **valide** |
| `vitest` | **4.1.12** | **Aucun** — les tests s'exécutent hors du runtime Next (configuration `tests/vitest.config.ts` dédiée) | `npm test` → **1 423** verts |
| `eslint` | **9.39.5** | **Aucun** — le projet n'emploie **pas** `eslint-config-next` (il a sa **propre** configuration *flat* stricte, `eslint.config.js`) | `npm run lint` → **0/0** |
| `typescript` | **5.7.3** | **Aucun** — **≥ 5.1.0** exigé par la 16 (`N10`) | `npx tsc --noEmit` → **0** |
| `tailwindcss` / `postcss` / `autoprefixer` | 3.4.19 / 8.5.34 / 10.4.20 | **Aucun** — le `postcss` **de premier niveau** n'est **pas** vulnérable (8.5.34 > 8.5.22) ; seule la copie **imbriquée** dans `next` l'est | `npm ls postcss` ; `docs/QUALITE.md` § 6.2 |

### 2.7 Synthèse — les **points de contact réels** dans le code

> Ce tableau est **le** livrable technique de ce dossier : il dit **ce qui**,
> dans **ce** projet, casse ou change. Les volumes sont **mesurés**, pas
> estimés.

| Brique | Points de contact réels | Volume mesuré | Bloquant ? |
| :--- | :--- | :---: | :--- |
| `next` — API de requête | `cookies()` / `headers()` synchrones | **4** appels / **4** fichiers | **Oui** (compilation) |
| `next` — `params`/`searchParams` | pages dynamiques | **14** fichiers de page | **Oui** (compilation) |
| `next` — `middleware` → `proxy` | `src/middleware.ts` | **1** fichier, **1** export | **Oui** (compilation) + **arbitrage** (Edge → Node) |
| `next` — option `eslint` | `next.config.mjs:263-265` | **1** bloc | **Oui** (validation de configuration) |
| `next` — Turbopack par défaut | `next.config.mjs:5-9` + pipeline Serwist | **1** commentaire + **1** bascule d'architecture | **Oui** (build) |
| `next` — `next/image` | **5** usages | **0** impact réel | **Non** |
| `next` — `next/cache` | **0** usage | **0** | **Non** |
| `next` — `serverActions.bodySizeLimit` | `next.config.mjs:248,255` | **conservé** | **Non** |
| `next` — `generateBuildId` | `next.config.mjs:266` | **conservé** | **Non** |
| `react` — suppressions dures | — | **0** occurrence | **Non** |
| `react` — `forwardRef` | composants d'interface | **9** fichiers | **Non** (déprécié) |
| `react` — `<Context.Provider>` | fournisseurs de contexte | **7** fichiers / **8** emplacements | **Non** (déprécié) |
| `react` — `startTransition(async …)` | export d'audit | **2** emplacements | **Oui** (changement de sémantique → à re-mesurer) |
| `next-intl` | — | **1** point réel (le `cookies()`) | **Non** (déjà compatible) |
| `next-auth` | — | **0** point réel | **Non** (déjà compatible) |
| `@serwist/next` | pipeline PWA complet | **8** emplacements + **305** lignes de SW | **Oui** (si Turbopack) |
| `prisma` / `vitest` / `eslint` / `typescript` | — | **0** | **Non** |

---

## 3. Le coût de revalidation — **mesuré dans ce dépôt**

### 3.1 Ce qui est **automatisé** (rejouable sans intervention humaine)

| Poste | Commande | Mesure du **12/12/2026** |
| :--- | :--- | :--- |
| Typage | `npx tsc --noEmit` | **0** erreur |
| Lint | `npm run lint` | **0** erreur, **0** avertissement |
| Build de production | `npm run build` | **succès** — **24** pages statiques générées, **25** entrées de route affichées ; le garde-fou de documentation en dénombre **26** routes servies (le préfixe `/admin` est porté par un `layout.tsx`) |
| Schéma | `npx prisma validate` | **valide** |
| Suite de tests par défaut | `npm test` | **1 423** tests verts / **248** ignorés / **1 671** au total ; **102** fichiers passés + **39** ignorés = **141** fichiers ; **71,39 s** à **73,90 s** (deux exécutions) |
| Rejeu **groupé** des **41** variables `*_PROOF` | `npx vitest run --no-file-parallelism` (variables activées) | **141** fichiers passés, **1 671 / 1 671** tests verts, **0** ignoré ; **172,17 s** (horloge : **173,04 s**) |
| Preuve de recette `P6.1` | `P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts` | **28 / 28** verts ; **2,27 s** |
| Preuve du manifeste d'actions `P8.3` | `P83_HTTP_PROOF=1 npx vitest run --config tests/vitest.config.ts` | **31 / 31** verts ; **1,95 s** |
| Base de données | `npm run db:verify` | **137 / 137** |
| Garde-fous anti-fraude et qualité | `npm run quality:all` | **exit 0** — les **8** garde-fous enchaînés : `todos` **0** · `coverage` **0** (133 exigences, **192** fichiers de preuve cités/présents) · `security` **0** (**411** modules, **59** Server Actions — **38** en écriture, **21** en lecture — **51** sites d'écriture d'audit, **46** actions distinctes, inventaire **41** lignes, **5** opérations append-only interdites contrôlées, **34** composants clients, **22** modules `"use server"`, **55** actions exposées) · `a11y` **0** · `code` **0** · `deadcode` **0** (code mort **0**) · `docs` **0** · `actions` **0** |
| Documentation | `npm run quality:docs` | **0** anomalie — **5** documents de livraison, **14** documents analysés, **26** routes servies, **24** routes citées, **332** commandes vérifiées, **678** clés i18n vérifiées, **57** titres par guide, **85** liens vérifiés |
| Inventaire des preuves opt-in | inventaire `rg` sur `src/lib/__tests__/*.test.ts` et `tests/*.test.ts` | **41** fichiers de preuve dans `src/lib/__tests__/` portant une variable `*_PROOF` (**42** avec `tests/p83-action-manifest-http.test.ts`), + `tests/p61-recette-http.test.ts` → **43** fichiers de preuve ; **41** variables `*_PROOF` distinctes (`P23_SCENARIO_PROOF` couvre **deux** fichiers) + `P61_RECETTE_HTTP` → **42** environnements d'activation |

### 3.2 Ce qui **n'est pas** automatisable — les **deux** réserves de terrain

| Réserve | Ce qu'elle exige | Pourquoi la machine ne peut pas la lever |
| :--- | :--- | :--- |
| `AC-01` — **geste humain** | Chronométrer **3** ventes complètes (scan physique, saisie, terminal MoMo, impression), total **< 30 000 ms**, sur un **poste de caisse réel** | Le protocole existe et est écrit ([docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md)) : c'est la **mesure terrain** qui manque, pas la méthode |
| `AC-13` — **poste Android réel** | Installer la PWA, vérifier le **lancement hors-ligne** (catalogue, clients, ventes), la **coupure brutale** (`FCT-902`, `NFR-02`), et mesurer les **60 FPS** (`NFR-01`, `CTX-08`) | Idem : le protocole est écrit, le **relevé** manque |

> **Conséquence directe pour la décision** : ces **deux** réserves constituent
> la **base de comparaison** de la campagne de terrain. Une migration de pile
> **pendant** leur relevé **invaliderait** la mesure (le relevé porterait sur
> une pile différente de celle qui sera livrée). C'est l'argument le plus
> fort en faveur d'une migration **différée** jusqu'à la levée des réserves.

### 3.3 Le **coût caché** — les **48** sous-lots ne sont pas des tests

| Poste | Mesure | Ce que cela implique pour une migration |
| :--- | :--- | :--- |
| Sous-lots livrés | **48** (le `48ᵉ` est le présent sous-lot `P8.5`) | Chaque sous-lot a produit une **décision** documentée : arbitrages CDC, réserves, dossiers de recette |
| Documents de livraison dans `docs/**` | **13** fichiers avant ce dossier → **14** après ; **6 928** lignes | Chaque document **énonce** un comportement ; une migration peut le rendre **inexact** sans qu'aucun test ne le signale |
| + `README.md` | **1** fichier de référence racine | idem |
| Fichiers Markdown du dépôt (hors `node_modules`, `.git`, `.next`) | **97** | **97** documents sont **potentiellement** à relire |
| Exigences routées | **133** exigences → **192** fichiers de preuve cités (`npm run quality:coverage` : **192** cités, **192** présents, **0** introuvable) | La **matrice de couverture** est **vérifiée automatiquement** — c'est un bon garde-fou de migration : si une preuve casse, `quality:coverage` le signale |
| Critères d'acceptation | **16** `AC` (**14 ✅ / 2 ⚠️ / 0 ❌`) | Les **2 ⚠️** sont les réserves de terrain : **non automatisables** |
| Amendements du CDC | **v2.1 → v2.29** déjà ratified | Une migration exige un **amendement supplémentaire** (v2.30) : c'est une **décision de gestion**, pas une tâche technique |
| Décisions d'arbitrage déjà consignées | `Q-01`…`Q-09` dans [docs/QUALITE.md](QUALITE.md) § 5 | Plusieurs de ces décisions **s'appuient** sur le comportement de `next@14` (notamment `Q-03`) |

### 3.4 La **durée** d'une campagne — mesure honnête

| Campagne | Protocole | Durée **mesurée** |
| :--- | :--- | :--- |
| Rejeu **groupé** (le plus rapide) | Une seule invocation, variables activées, sans parallélisme | **173,04 s** (horloge) |
| Campagne **« une par une »** (protocole `P8.1`, `.opencode/replay-p82bis.sh`) | Pour chaque preuve : arrêt du serveur → `prisma migrate reset --force --skip-seed` → `prisma db seed` → redémarrage → exécution de la preuve → `npm run db:verify` (**137** contrôles) — **45 itérations** (40 preuves opt-in + 1 preuve de recette + **4** décalages d'horloge) | **10 min 06 s** (journaux `.opencode/proof-campaign-*.log` : du **10/12/2026 05:06:10** au **05:16:16**) |

> **Honnêteté de la mesure** : ces durées valent pour **cette machine**, **ce**
> jour, **ce** jeu de données. Un poste de recette de boutique sera
> sensiblement plus lent. Le **protocol** — lui — est reproductible, et c'est
> ce qui compte pour dimensionner un budget.

**Extrapolation honnête pour une migration** (à confirmer en planning, pas
ici) : la campagne « une par une » est **l'unité** ; à **45 itérations** pour
l'état actuel, elle passe à **47** (les deux nouvelles preuves `P83`/`P84`
s'ajoutent) et **chaque** itération devra être rejouée **après** la
migration. Le **coût machine** est faible ; le **coût humain** (arbitrage,
lecture des écarts, décision de sign-off) ne l'est pas.

---

## 4. Arbitrage `16.4.6` vs `16.5.0`

### 4.1 Les deux versions en face

| Critère | **`16.4.6`** | **`16.5.0`** |
| :--- | :--- | :--- |
| **Date de publication** | **09/11/2026** (`npm view next time` → `2026-11-09T20:33:38Z`) | **02/12/2026** (`2026-12-02T16:09:24Z`) |
| **Nature de la version** | **Correctif** (*patch*) — la fiche indique : « This release is **backporting bug fixes**. It does **not** include all pending features/changes on canary » (`S3`) | **Mineure** (*minor*) — **317 commits** depuis `16.4.6` (`S2`) |
| **Contenu de la fiche de version** | **3** changements « Core » : (a) pin de Tailwind `4.3.3` dans `create-next-app` et les tests — **sans effet** ici (le projet n'utilise pas `create-next-app`) ; (b) **compression automatique** des réponses de route handler ; (c) **correctifs Turbopack GC** en développement | **Refonte du routage et de la navigation** : *layout deduplication*, **préchargement incrémental**, **navigations mises en cache** (shell mis en cache, extraction de la « static stage », `fetchStrategy → stage`), `use cache` / **Cache Components** (durabilité activée **par défaut**), **Request Insights** (journal de traces, pause, filtres), **DevTools**, **CLI `next upgrade`** (avec mode `--ci`), **routes Go natives** (expérimental), **serveur de front Go « Switchyard »** (expérimental), `fast-jwt` **au lieu de** `jsonwebtoken`, `turbopackMinifyBeforeChunking` **activé par défaut**, `durableUseCacheEntries` **activé par défaut**, `turbopackGc` activé, suppression de `experimental.lockDistDir` (16.5.0), `experimental.viewTransition` supprimé (16.3.0), `experimental.appNewScrollHandler` supprimé (16.4.0) |
| **Vulnérabilités connues** | **Hors plage** : les **26** avis couvrent la plage `<= 16.3.0-preview.10` — `16.4.6` la franchit. Le `postcss` embarqué est en **8.5.23** (> **8.5.22**, seuil de la plage vulnérable) | **Hors plage**, **exactement la même** : `<= 16.3.0-preview.10` ; `postcss` embarqué **8.5.23** |
| **`postcss` embarqué** | **8.5.23** | **8.5.23** |
| **Autres dépendances embarquées** | `styled-jsx` 5.1.6 · `@swc/helpers` 0.5.23 | `styled-jsx` 5.1.6 · `@swc/helpers` 0.5.24 |
| **`peerDependencies.react`** | `^18.2.0 \|\| 19.0.0-rc-de68d2f4-20241204 \|\| ^19.0.0` | **identique** |
| **`engines.node`** | `>=20.9.0` | `>=20.9.0` |
| **Compatibilité `next-intl`** | `next-intl@4.15.1` déclare `next: … \|\| ^16.0.0` → **compatible** | **compatible** (même plage) |
| **Compatibilité `next-auth`** | `next-auth@5.0.0-beta.32` déclare `next: ^14.0.0-0 \|\| ^15.0.0 \|\| ^16.0.0` → **compatible** | **compatible** (même plage) |
| **Compatibilité React 19** | React 18.2/18.3 **et** React 19 acceptés par le `peerDependencies` de `next` — mais l'App Router de `next@16` embarque **React 19.2** (canary) : React 19 est de fait **obligatoire** | **identique** |
| **Compatibilité Serwist** | `@serwist/next@9.5.15` déclare `next: ">=14.0.0"` → **compatible formellement** ; le chemin webpack reste le guide de référence (`S11`) | **identique** formellement ; mais Turbopack **par défaut** ⇒ c'est la 16.5.0 qui rend le conflit Serwist **actif** si Turbopack est adopté |

### 4.2 Ce que la fiche `16.5.0` change **pour ce projet** — ligne à ligne

| Changement `16.5.0` | Effet **dans ce projet** | Verdict |
| :--- | :--- | :--- |
| Navigations mises en cache, shell mis en cache, préchargement incrémental | Le POS est une application **à usage local**, servie en réseau local, avec un **Service Worker** qui contrôle déjà la navigation (`cacheOnNavigation: false`, `src/app/serwist.json`). Un **deuxième** mécanisme de cache de navigation risquerait d'entrer en conflit avec le Service Worker — **et** de remettre en cause le garde-fou CDC § 4.1 n° 1 (« précache limité au shell », `cacheOnNavigation: false`) | **Risque** — à mesurer |
| `use cache` / **Cache Components** (durabilité **par défaut**) | Le projet **n'utilise aucune** API `next/cache` (`N7`) : l'activation forcée par défaut pourrait **modifier le comportement de rendu** sans que le code ait demandé de cache | **Risque** — à mesurer |
| `Request Insights` (journal de traces, filtres, pause) | Télémétrie **nouvelle** dans un produit **autohébergé** sur réseau local : à vérifier au regard de la politique de confidentialité du projet (aucune mention de télémétrie dans le CDC) | **Point à valider** |
| `DevTools` | Outil de développement ; sans effet en production | **Neutre** |
| CLI `next upgrade` | Sans effet sur le dépôt tant qu'aucune migration n'est exécutée | **Neutre** |
| Routes Go natives / Switchyard (expérimental) | **Expérimental**, non activé par défaut | **Neutre** |
| `fast-jwt` au lieu de `jsonwebtoken` | Le projet lit ses jetons avec **`jose`** (`src/server/auth/session-token.ts`), pas `jsonwebtoken` ; l'impact porterait sur le **handler Auth.js interne** → à vérifier par la preuve de connexion (`P6.1`, `P8.3`) | **Point à valider** |
| `turbopackMinifyBeforeChunking`, `durableUseCacheEntries`, `turbopackGc` **par défaut** | Changements de **build** et de **cache** ; sans effet applicatif attendu, mais non **mesurés** ici | **Risque résiduel** |
| Suppression de `experimental.lockDistDir` | Le projet **n'utilise pas** ce drapeau | **Neutre** |

### 4.3 L'arbitrage, en une phrase

> **Les deux versions corrigent exactement la même plage de vulnérabilités**
> (`<= 16.3.0-preview.10`) et embarquent le **même** `postcss` (**8.5.23**,
> hors plage). La différence entre elles n'est **donc pas** un gain de
> sécurité : c'est **uniquement** une différence de **surface de changement**.
> `16.4.6` est un **correctif** (3 changements, dont **2** sans effet ici) ;
> `16.5.0` est une **mineure** (refonte de la navigation et du cache,
> télémétrie, DevTools, Go natif, changement de bibliothèque JWT). Sur un
> produit dont la justification est la **stabilité en boutique**, la règle
> applicable est : **prendre le correctif, pas la mineure**.

### 4.4 Une complication à assumer explicitement

`npm audit` propose aujourd'hui **`next@16.5.1`** (`dist-tag.latest`, publié
le **07/12/2026** sur npm / **10/12/2026** sur GitHub, `S4`), et non
`16.4.6` ni `16.5.0`. `16.5.1` est un **backport de correctifs** de la série
16.5 (documentation, diagnostic des routes Go, empaquetage du proxy,
`node-file-trace` sur **Ubuntu 26.04**, vérification des modules Go).

> **Conséquence à assumer** : viser `16.4.6`, c'est **sortir** de la série
> `latest` et **rester** sur une série qui ne recevra plus de correctifs. Le
> gain est la **surface minimale** ; la perte est la **fraicheur**. Ce choix
> doit être **conscient** et **consigné** — c'est une question de **chef de
> projet**, pas d'architecte. Le point d'attention `node-file-trace` /
> Ubuntu 26.04 de `16.5.1` est **mesurable** : le poste de recette utilise
> PostgreSQL **embarqué** (`scripts/db.sh`) ; la distribution Linux exacte du
> poste de **déploiement** est **à confirmer** avant de trancher.

---

## 5. Le coût du statu quo — honnêtement

### 5.1 Le relevé `npm audit` **du jour** (12/12/2026)

```
npm audit --json
metadata.vulnerabilities → { info: 0, low: 1, moderate: 0, high: 1, critical: 2, total: 4 }
metadata.dependencies    → { prod: 220, dev: 227, optional: 90, peer: 1, peerOptional: 0, total: 482 }
```

| # | Paquet | Version | Gravité | Nature | Exposition dans ce projet |
| ---: | :--- | :--- | :--- | :--- | :--- |
| 1 | **`next`** (direct) | **14.2.35** | **critique** | **26** avis directs — **3** critiques, **9** hautes, **12** modérées, **2** faibles — couvrant la plage `<= 16.3.0-preview.10` ; **plus** **1** entrée transitive (`postcss`) ; correctif proposé par npm : `next@16.5.1` (**majeur**) | **partiellement ouverte** — la famille « **déni de service non authentifié** » ; les **deux** chemins d'exécution de code à distance sont **fermés** |
| 2 | **`postcss`** (imbriqué dans `next`) | **8.4.31** | **haute** | **4** avis — **2** hautes, **2** modérées — plage `<= 8.5.22` : XSS dans la sérialisation CSS, **lecture arbitraire de fichier** via `sourceMappingURL`, **traversée de chemin**. Le `postcss` **de premier niveau** (`8.5.34`) **n'est pas** vulnérable | **fermée** au premier niveau ; la copie imbriquée suit `next` |
| 3 | **`cross-spawn`** (développement) | **7.0.6** | **critique** | **3** avis — `GHSA-ghv9-86vm-4v8m` (critique), `GHSA-m6qr-m48x-3xhh` et `GHSA-w3gc-668g-rf8f` (hautes) — plage `7.0.0 – 7.1.0` ; correctif publié : **7.1.1** | **sans exposition** — tiré par **`eslint`** (développement) ; les avis ne visent que **Windows** ; le déploiement est **Linux** |
| 4 | **`minimatch`** (build / développement) | **11.0.9** | **faible** | **1** avis — `GHSA-3924-r96c-gp9w` — plage `11.0.6 – 11.0.9` ; correctif publié : **11.0.10** | **sans exposition** — atteint au **build** (via `glob@14.0.6` ← `@serwist/next`) et par les outils de **développement** ; le serveur du POS **n'exécute jamais** de recherche de motifs |

> Les **deux** avis de développement sont **transverses** à `next` : ils
> seraient **inchangés** par une migration de `next` seule. Ils se lèvent par
> une montée d'`eslint` et de `@serwist/next`, **indépendamment**.

### 5.2 Ce que le statu quo coûte **concrètement**

1. **Deux vulnérabilités runtime** sur `next@14.2.35` — **1 critique**
   (**26** avis) et **1 haute** (`postcss` embarqué). Elles **ne seront
   jamais corrigées en `14.x`** : la plage `<= 16.3.0-preview.10` est
   franchie par **toutes** les versions `14.x`, et **`14.2.35` est la
   dernière version `14.x` jamais publiée** (mesuré : `npm view next@14
   version` → `14.2.35` en dernier ; publiée le **11/12/2025`).
2. **Un vecteur encore ouvert** : le **corps en transfert par morceaux**
   (`Transfer-Encoding: chunked`) échappe à la borne de réception
   (`src/lib/access-protocol.ts`) et n'est refusé qu'**après** lecture par la
   borne de traitement. Sur le route handler d'Auth.js — **non authentifié**
   — **aucune** autre borne n'existe. C'est le **seul** vecteur non couvert,
   et il est **documenté** ([docs/QUALITE.md](QUALITE.md) § 6.2.1,
   [docs/DURCISSEMENT.md](DURCISSEMENT.md) § 7, réserve `AN-P6.2`).
3. **Une pile de 2023** : `next@14.2.35` est publiée du **11/12/2025** ;
   React **18.3.1** est de la même veine ; `next-intl@4.15.1` (12/11/2026)
   et `next-auth@5.0.0-beta.32` sont **à jour**, mais `next-auth` est
   **toujours en bêta** — c'est-à-dire **sans garantie de stabilité**.
4. **Un coût de maintenance croissant** : à chaque avis publié, la seule
   réponse possible est « **assumé** ». C'est acceptable **une fois** ; cela
   devient un **arbitrage permanent** si le cycle se prolonge. La pile
   `next@14` ne recevra **plus aucun** correctif de sécurité.
5. **Un coût de décision qui ne décroît pas** : la question devra être
   reposée à chaque montée de dépendance, et le dossier sera **à refaire**.

### 5.3 Ce que le statu quo **ne coûte pas** — honnêteté inverse

- Les **deux** chemins d'exécution de code à distance sont **fermés** dans la
  configuration réelle et mesurée : aucun `.avif` ni `.svg` dans `public/`,
  **aucune** section `images` dans `next.config.mjs` (donc `remotePatterns`
  vide et `dangerouslyAllowSVG` à `false`), déploiement **Linux** (le RCE
  « serveur Windows » est **non applicable**), et **aucune** route en
  runtime `edge` portant une Server Action.
- Le POS **n'est pas exposé à Internet** : il tourne **sur le poste du
  commerçant**, en **réseau local**.
- L'exposition résiduelle est **bornée** depuis `P7.5` : traitement
  **256 Kio**, réception **1 Mio**, refus de méthode `405` **indépendant** de
  la session et de la permission. Le pire cas légitime mesuré est
  **43 814 octets** — marge **5,98×**.
- La pile actuelle est **conforme au CDC § 4**. Le statu quo est donc
  **l'état conforme**, et la migration est **la** divergence.

---

## 6. Recommandation et conditions

### 6.1 Recommandation — **issue (B) : migration planifiée**

> **Ne pas** migrer maintenant, **ne pas** rester indéfiniment sur
> `next@14.2.35` : **planifier** la migration dans une **phase dédiée**,
> **après** la levée des **deux** réserves de terrain (`AC-01`, `AC-13`), avec
> une **campagne de revalidation dédiée**, un **amendement du CDC ratifié**
> et une **cible de version arbitrée**.

**Pourquoi (B) et pas (A) — migration immédiate ?**

- Les **deux** réserves de terrain constituent la **base de comparaison** de
  la campagne en boutique. Migrer **pendant** leur relevé **invaliderait** la
  mesure : le relevé porterait sur une pile qui ne sera pas celle livrée.
- La revalidation est à son **maximum** de coût aujourd'hui : le produit
  n'est pas encore déployé en boutique, la campagne de terrain n'a pas été
  faite, et **38** sous-lots sur **48** sont déjà livrés et documentés —
  chaque migration fait **rejouer** l'ensemble.
- Le CDC § 4 impose `next@14` + React 18 : une migration est une **divergence
  contractuelle** qui exige un **amendement ratifié** — on ne modifie pas une
  pile imposée au milieu d'une campagne de recette.

**Pourquoi (B) et pas (C) — statu quo assumé ?**

- Le statu quo est **conforme** au CDC, mais il est **définitivement non
  corrigeable** en `14.x` : les **26** avis ne recevront **jamais** de
  correctif dans cette série, et `14.2.35` est la **dernière** version
  `14.x` publiée.
- La fenêtre d'exposition **augmente** : chaque jour qui passe sans
  correctif est un jour où un avis **nouveau** peut s'appliquer à la
  configuration réelle du POS.
- Le coût du statu quo **n'est pas nul** : il est **différé**, mais il
  **s'accumule** et il **se paie** en arbitrages répétés, pas en travail.
- Un statu quo « assumé » est défendable **à court terme** ; il ne l'est pas
  comme **position durable**, d'autant que le CDC impose une pile qu'il ne
  peut plus corriger.

### 6.2 Les **conditions** de la recommandation

| # | Condition | Qui | Vérifiable par |
| ---: | :--- | :--- | :--- |
| `C1` | **Amendement du CDC ratifié** (v2.30) : la pile imposée du § 4 passe de « Next.js 14 + React 18 » à « Next.js 16 + React 19 », avec la liste des conséquences assumées | **Architecte** (rédaction) → **chef de projet** (ratification) | CDC versionné, renvois recalés (`AGENTS.md`, `PLAN.md`, `SUIVI.md`) |
| `C2` | **Levée des deux réserves de terrain** `AC-01` et `AC-13` — relevé de campagne **renseigné et transmis** avant toute modification de dépendance | **Recetteur** (décision humaine) | [docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md) renseigné ; [docs/RECETTE.md](RECETTE.md) § 4.7 |
| `C3` | **Arbitrage de version** : `16.4.6` (recommandé) — ou `16.5.1` si un avis propre à la série 16.4 apparaît, ou `16.5.0` si le chef de projet souhaite la série `latest` en assumant la mineure | **Chef de projet** | Ce dossier, § 4 |
| `C4` | **Décision d'architecture PWA** : Serwist **10** + `@serwist/turbopack` (route handler) **ou** conservation de `@serwist/next` 9.5.15 + `--webpack` | **Architecte** (proposition) → **chef de projet** (arbitrage) | Ce dossier, § 2.5 |
| `C5` | **Décision sur le middleware** : conserver `middleware.ts` (déprécié, runtime **Edge** — la contrainte d'imports documentée est **préservée**) ou passer à `proxy.ts` (runtime **Node**, contrainte **supprimée**) | **Architecte** + **chef de projet** | Ce dossier, § 2.1.1 (`N3`) |
| `C6` | **Campagne de revalidation dédiée**, avec le **protocole `P8.1`** et la **campagne « une par une »** (arrêt serveur → reset → seed → redémarrage → preuve → `db:verify` **137/137** après chacune), y compris les **4** décalages d'horloge | **Recetteur** | Journaux de campagne + `npm run db:verify` **137/137** à chaque itération |
| `C7` | **Re-measurement** des **12** citations de `node_modules/next` **du code** (§ 2.1.3) et **réécriture** des justifications concernées | **Architecte** | Commentaires et justifications à jour dans `next.config.mjs`, `src/middleware.ts`, `src/lib/access-protocol.ts` |
| `C8` | **Nouvelle campagne de terrain** après migration : les **deux** réserves de terrain sont **rejouées** sur la pile cible | **Recetteur** | Relevés terrain **post-migration** |
| `C9` | **Sign-off humain** refait sur le dossier mis à jour : les **3** rôles de [docs/SIGNOFF.md](SIGNOFF.md) § 7 | **Développeur · Recetteur · Administrateur** | Bloc de signature § 7 (actuellement **intact**, **non coché**) |

### 6.3 L'argument qui **écarte** chaque autre issue

| Issue écartée | Argument |
| :--- | :--- |
| **(A) Migration immédiate** | Elle **détruirait la base de comparaison** de la campagne de terrain : les **deux** réserves `AC-01` / `AC-13` seraient relevées sur une pile abandonnée, et la revalidation complète devrait être refaite **après** la migration de toute façon. Le surcoût est **certain**, le bénéfice est **différé**. |
| **(C) Statu quo assumé** | Il est **conforme** au CDC, mais **définitivement non corrigeable** : `14.2.35` est la dernière `14.x` publiée et les **26** avis couvrent une plage (`<= 16.3.0-preview.10`) qu'aucune `14.x` ne franchit. Le statu quo n'est pas « gratuit » : c'est un **arbitrage à refaire** à chaque nouvel avis, sur une pile de **12 mois**. |
| **Cible `16.5.0` plutôt que `16.4.6`** | Le **gain de sécurité est nul** — même plage corrigée, même `postcss` embarqué (8.5.23). Le **coût** n'est pas nul : une mineure qui introduit des **navigations mises en cache**, une **durabilité de cache activée par défaut**, une **télémétrie** (`Request Insights`), un **changement de bibliothèque JWT** (`fast-jwt`), un **serveur de front Go expérimental** et une **CLI d'upgrade** — sur un produit de **vente en boutique** dont la seule exigence est la **stabilité**. Le guide lui-même qualifie `16.4.6` de release de **backport de correctifs**, sans nouvelle fonctionnalité. |

### 6.4 Plan de migration **proposé** — **sans exécuter quoi que ce soit**

> **Rien de ce qui suit n'a été exécuté.** C'est une proposition de séquence,
> à faire valider par l'architecte puis par le chef de projet.

**Périmètre** — `package.json` (`next`, `react`, `react-dom`, `@types/react`,
`@types/react-dom`, `next-intl`, `next-auth`, `@serwist/next` ou
`@serwist/turbopack`) · `next.config.mjs` · `src/middleware.ts` → `src/proxy.ts`
(ou conservation) · les **14** pages à paramètres · les **4** appels
`cookies()`/`headers()` · `src/app/sw.ts` + `src/app/serwist.json` +
`src/lib/pwa/service-worker.ts` · les **9** composants `forwardRef` · les
**7** fournisseurs de contexte · les **2** `startTransition(async …)` ·
`src/app/manifest.ts` et `src/app/layout.tsx` (si le chemin Turbopack est
retenu) · les **12** citations de `node_modules/next` **du code** · les **5** fichiers de
test qui mockent `next/headers` (`src/lib/__tests__/i18n.test.ts`,
`src/lib/__tests__/i18n-action.test.ts`,
`src/lib/__tests__/p38b-receipt-service.test.ts`,
`src/lib/__tests__/p41bis-service.test.ts`,
`src/lib/__tests__/p42a-service.test.ts`) · les **2** tests qui importent
`react-dom/server` (inchangés) · `docs/**` (**14** documents) ·
`README.md`.

**Étapes** (dans cet ordre, pour limiter le nombre de variables en jeu) :

1. **Amendement CDC ratifié** (`C1`) — la pile imposée devient `next@16` +
   React 19. *Point de contrôle* : CDC versionné, renvois recalés.
2. **Branche dédiée** — jamais sur `main`. *Point de contrôle* : `git status`
   propre avant.
3. **Montée des dépendances** — `next`, `react`, `react-dom`, `@types/react`,
   `@types/react-dom` ; `next-intl` et `next-auth` **ne nécessitent pas de
   montée** (déjà compatibles, § 2.3 et § 2.4) — à confirmer par le build.
4. **`next.config.mjs`** — supprimer le bloc `eslint` (`N4`) ; arbitrer
   Turbopack **vs** `--webpack` (`C4`) ; vérifier que
   `experimental.serverActions.bodySizeLimit` est toujours pris en compte
   (`S5`).
5. **API de requête asynchrones** — les **4** appels ; les **14** pages ;
   mettre à jour les **5** mocks de `next/headers`. *Point de contrôle* :
   `npx tsc --noEmit` **0** erreur.
6. **Middleware / proxy** — arbitrer (`C5`) ; si `proxy`, vérifier la
   contrainte d'imports et la **supprimer ou la reformuler** dans
   `src/middleware.ts:124-143` ; corriger le matcher (`src/middleware.ts:305`)
   selon l'URL finale du Service Worker.
7. **PWA** — appliquer la décision `C4` : soit Serwist 10 +
   `@serwist/turbopack` + route handler + `SerwistProvider` + nouvelle URL du
   SW, soit `@serwist/next` 9.5.15 + `--webpack`. *Point de contrôle* :
   `public/sw.js` (ou `/serwist/sw.js`) **présent** après build, **précache**
   limité au shell, **manifeste** d'installation served.
8. **React 19** — traiter `R3` (les **2** `startTransition(async …)`) en
   priorité, car c'est le **seul** changement de **comportement** ; `R1` et
   `R2` sont des dépréciations, à traiter si le temps le permet, **sinon à
   consigner**.
9. **Re-measurement** (`C7`) des **12** citations de `node_modules/next` **du code** et
   réécriture des justifications.
10. **Revalidation complète** (`C6`) — la chaîne complète du § 7.3 de
    [docs/QUALITE.md](QUALITE.md), puis la campagne « une par une ».
11. **Campagne de terrain** (`C8`) — rejouer les **deux** réserves.
12. **Mise à jour de la documentation** — les **14** documents de `docs/**`,
    `README.md`, et le bloc de signature § 7 de [docs/SIGNOFF.md](SIGNOFF.md).

**Critères de go / no-go** :

| # | **GO** si… | **NO-GO** si… |
| ---: | :--- | :--- |
| `G1` | `npx tsc --noEmit` **0** erreur · `npm run lint` **0** avertissement · `npm run build` **succès** · `npx prisma validate` **valide** | l'un des quatre échoue |
| `G2` | `npm test` : **1 671** tests verts, **0** échec | **un seul** test rouge |
| `G3` | Rejeu groupé des **41** variables `*_PROOF` : **1 671 / 1 671** verts, **0** ignoré | **un seul** test rouge |
| `G4` | `P61_RECETTE_HTTP` **28/28** · `P83_HTTP_PROOF` **31/31** | l'un des deux échoue |
| `G5` | Campagne « une par une » : **47/47** itérations vertes, `npm run db:verify` **137/137** après **chacune** | **une seule** itération rouge ou un `db:verify` < 137 |
| `G6` | `npm run quality:all` **exit 0** (les **8** garde-fous) | **un seul** garde-fou non nul |
| `G7` | La preuve `P7.5` (`p75-local-surface.test.ts` **10/10** et `p75-surface-contract.test.ts` **7/7**) est **verte**, et les **12** citations de `node_modules/next` **du code** sont **re-mesurées** | la preuve `P7.5` est rouge **ou** les justifications ne sont pas re-mesurées |
| `G8` | Le **manifeste d'actions** (`P8.3`) est **inchangé** : **59** Server Actions, **41** lignes d'inventaire, **55** actions exposées | un compteur bouge sans justification |
| `G9` | La **couverture** reste complète : **133** exigences, **192** fichiers de preuve présents | `npm run quality:coverage` signale une anomalie |
| `G10` | Les **deux** réserves de terrain sont **rejouées** sur la pile cible (`C8`) | elles ne sont pas rejouées — la migration n'est alors **pas** validée |
| `G11` | `npm audit` ne remonte **plus** d'avis sur `next` ni sur `postcss` (hors développement) | un avis `next`/`postcss` subsiste |

### 6.5 La place du **sign-off** humain

Le bloc de signature § 7 de [docs/SIGNOFF.md](SIGNOFF.md) est **intact** dans
le présent dossier : **aucune** case cochée, **aucun** rôle renseigné,
**aucun** récapitulatif coché. Il le reste après la lecture de ce dossier.

La chaîne de décision humaine est, dans l'ordre :

1. **Chef de projet** — lit ce dossier ; tranche l'**issue** ((A) / (B) / (C)),
   la **cible de version** (`C3`), la **décision PWA** (`C4`) et la
   **décision middleware** (`C5`) ;
2. **Architecte** — rédige l'**amendement CDC** (`C1`) sur la base de ces
   arbitrages, et prépare le **sous-lot de migration** ;
3. **Recetteur** — conduit la **campagne de revalidation** (`C6`) et la
   **campagne de terrain** (`C8`) ;
4. **Les trois rôles** — **Développeur · Recetteur · Administrateur** —
   re-signent le dossier de recette mis à jour (`C9`).

> Aucun de ces quatre points n'est **substituable** par une preuve
> automatique. C'est la raison pour laquelle ce dossier **produit** des
> mesures et une recommandation, et **ne produit pas** de verdict.

---

## 7. Questions ouvertes — pour le **chef de projet**

Chaque question est **bloquante** pour l'exécution de la migration, et
**aucune** ne peut être tranchée par l'architecte seul.

| # | Question | Enjeu | Recommandation du rédacteur |
| ---: | :--- | :--- | :--- |
| `Q1` | **Fige-t-on `next@16.4.6`**, ou suit-on `latest` (`16.5.1` au 12/12/2026) ? | Sécurité : **gain nul** entre les deux (même plage corrigée). Maintenance : `16.4.6` est **sortie** de la série `latest` | **`16.4.6`**, en assumant et en consignant le choix |
| `Q2` | **Quel runtime pour le middleware/proxy** ? Conserver `middleware.ts` (déprécié, **Edge** — la contrainte d'imports du § 2.1.1 `N3` est **préservée**) ou passer à `proxy.ts` (**Node** — la contrainte **disparaît**) ? | **Sécurité** : la garantie « ni Prisma, ni `bcryptjs`, ni configuration Auth.js dans le graphe d'imports » est un **garde-fou documenté** | **Conserver `middleware.ts`** tant que la 16 ne l'interdit pas ; c'est une **décision** à consigner dans le CDC |
| `Q3` | **Serwist : Turbopack ou webpack ?** | **Coût** : le chemin Turbopack impose Serwist 10 + `@serwist/turbopack` + une **route handler** + la **réécriture** de `src/app/sw.ts` (**305** lignes) + le **changement d'URL** du SW + la **reprise de la réserve `AC-13`** | **Conserver `@serwist/next` 9.5.15 + `--webpack`** au premier passage (coût nul côté PWA), et **reconsidérer** Turbopack plus tard |
| `Q4` | **La campagne de terrain a-t-elle lieu avant ou après la migration ?** | **Coût** : avant = la campagne serve de **base de comparaison** ; après = il faut **rejouer** les deux réserves | **Avant** — sinon la mesure de `AC-01` / `AC-13` porte sur une pile abandonnée |
| `Q5` | **Qui porte le budget de la phase de migration ?** | Organisation : la revalidation est **mesurée** (≈ **10 min** de rejeu automatisé + **8** garde-fous), mais la **lecture des écarts** et la **décision** ne le sont pas | Chef de projet — **à trancher avant** d'ouvrir la phase |
| `Q6` | **L'amendement CDC v2.30 est-il acceptable dans le cycle de gestion ?** | Le CDC est en **v2.36** ; le § 4 impose `next@16.4.6` + React 19 — *le présent dossier est un relevé daté du 12/12/2026* (cf. la note de relecture en tête de document) | Oui si (B) est retenue : la migration **est** une divergence contractuelle |
| `Q7` | **La télémétrie de `Request Insights` (16.5.0) est-elle acceptable** pour un produit autohébergé en réseau local ? | **Vie privée / exploitation** : le CDC ne mentionne aucune télémétrie | Argument **contre** `16.5.0` ; si `16.5.0` est retenue, le point doit être instruit explicitement |
| `Q8` | **Faut-il traiter `forwardRef` (9 fichiers) et `<Context.Provider>` (7 fichiers) dans la même phase ?** | **Coût** : ce sont des dépréciations **supportées** ; les traiter ajoute du bruit au diff de migration | **Non** — traiter `R3` (les **2** `startTransition(async …)`, seul changement de **comportement**) ; consigner `R1`/`R2` comme **dette** |
| `Q9` | **Quelle est la distribution Linux du poste de déploiement ?** | `16.5.1` corrige `node-file-trace` sur **Ubuntu 26.04** ; le poste utilise PostgreSQL **embarqué** (`scripts/db.sh`) | À confirmer — c'est un **élément** de la décision `Q1` |
| `Q10` | **Faut-il rattacher la montée de `eslint` (`cross-spawn@7.0.6`, critique, avis Windows) à la phase de migration ?** | **Indépendant** de `next` : l'avis ne vise que **Windows** et le déploiement est **Linux** | **Oui, en parallèle** — coût quasi nul, et cela ferme le dernier avis critique du relevé |

---

## 8. Annexe — relevé de commandes du **12/12/2026**

| Commande | Résultat |
| :--- | :--- |
| `npx tsc --noEmit` | **exit 0** — 0 erreur |
| `npm run lint` | **exit 0** — 0 erreur, 0 avertissement |
| `npm run build` | **exit 0** — Next.js 14.2.35 · 24 pages statiques · 25 entrées de route |
| `npx prisma validate` | **valide** |
| `npm test` | **exit 0** — **1 423** verts / **248** ignorés / **1 671** ; **141** fichiers ; **71,39 s** à **73,90 s** |
| `npm run quality:all` | **exit 0** — les **8** garde-fous |
| `npm run quality:coverage` | **0** anomalie — 133 exigences (✅ 128 · ⚠️ 5 · ❌ 0) · **192** preuves citées/présentes |
| `npm run quality:security` | **0** anomalie — 411 modules · 59 Server Actions · 51 sites d'écriture · 46 actions · inventaire 41 lignes · 34 composants clients · 22 modules `"use server"` · 55 actions exposées |
| `npm run quality:docs` | **0** anomalie — 5 documents de livraison · 14 documents analysés · 26 routes servies · 24 routes citées · 332 commandes vérifiées · 678 clés i18n · 57 titres par guide · 85 liens vérifiés |
| `npm run db:verify` | **137 / 137** |
| `npm audit --json` | **4** vulnérabilités — 2 critiques (`next`, `cross-spawn` *développement*) · 1 haute (`postcss` imbriqué) · 1 faible (`minimatch` *build/développement*) · **482** dépendances inspectées |
| Rejeu groupé des **41** `*_PROOF` | **141** fichiers · **1 671 / 1 671** verts · **172,17 s** (horloge **173,04 s**) |
| `P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts` | **28 / 28** verts · **2,27 s** |
| `P83_HTTP_PROOF=1 npx vitest run --config tests/vitest.config.ts` | **31 / 31** verts · **1,95 s** |
| `npm view next time` | `14.2.35` → **2025-12-11** · `16.4.6` → **2026-11-09** · `16.5.0` → **2026-12-02** · `16.5.1` → **2026-12-07** |
| `npm view next@<v> dependencies` | `postcss` embarqué : **8.4.31** (14.2.35) · **8.5.23** (16.4.6, 16.5.0, 16.5.1) |
| `npm view <pkg>@<v> peerDependencies` | `next-intl@4.15.1` → `next: … \|\| ^16.0.0` · `next-auth@5.0.0-beta.32` → `next: ^14.0.0-0 \|\| ^15.0.0 \|\| ^16.0.0` · `@serwist/next@9.5.15` → `next: ">=14.0.0"` |
