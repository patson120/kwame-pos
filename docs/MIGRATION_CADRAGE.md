# Cadrage d'exécution et gel des invariants — migration `next` 16.x

> **Sous-lot `P9.1`** — 1ᵉʳ lot de la **phase 9** (« Migration `next` 16.x »),
> ouverte le **12/12/2026** sur mandat du chef de projet (« je choisis la
> migration planifiée vers une version plus stable de `next` »).
>
> **Rédacteur** : `p1-socle` (socle technique) · **Relecture / application** :
> `architecte` · **Décision de pile** : **chef de projet**.
>
> **État de ce document** : **cadrage**. **Aucune migration n'a été exécutée** :
> aucune dépendance n'a été modifiée, aucun fichier de code applicatif n'a été
> touché, aucun `npm install` n'a été lancé, `next.config.mjs`,
> `src/middleware.ts`, `src/app/sw.ts` et `src/app/serwist.ts` sont **inchangés**.
>
> **Cible gelée** : `next@16.4.6` + React 19 (décision du chef de projet).
>
> **Dossier de décision amont** : [MIGRATION_NEXT_16.md](MIGRATION_NEXT_16.md)
> (**680** lignes, mesuré le **12/12/2026**) — **lu, mais revérifié** : le code
> a bougé depuis (`P8.3`, `P8.4`). **Chaque point de contact a été re-mesuré** ;
> les écarts sont listés au § 3.
>
> **Suite du 2026-12-20 (sous-lot `P9.8`)** — ce document est un **relevé
> daté du 12/12/2026** : il décrit l'état **avant** migration et son contenu
> n'est **pas** réécrit. La **décision de pile** qu'il arbitrage a été **prise
> par le chef de projet** et la migration a été **exécutée** (phase 9 :
> `P9.3` → `P9.8`) : la pile **livrée** est désormais **`next@16.4.6` +
> React 19.3.1** (build **webpack explicite**), et la pile **imposée** par le
> CDC `v2.30` (§ 4) est **atteinte**. Les **deux arbitrages** ont été
> **appliqués tels quels** : le build reste en **`webpack`** (§ 4) et
> `src/middleware.ts` est **conservé** en runtime `edge` — la dépréciation de
> `middleware` est **assumée et consignée** (CDC `v2.30` § 4.1 n° 8) (§ 5).
> Le **risque `R3`** (§ 9) a été **re-mesuré** sous `next@16.4.6` : la
> comparaison se fait en **`Buffer.byteLength`** (**octets**), sur le **corps
> brut total**, `multipart` compris, et **pendant** la lecture ; le seuil est
> **exact** — **262 144 o acceptés**, **262 145 o refusés** ; le statut d'erreur
> reste **`500`** ; les route handlers restent **sans borne**
> (`experimental.proxyClientMaxBodySize` non renseignée) ; les corps en
> **transfert par morceaux** sont désormais **bornés par le framework pendant**
> la lecture. La preuve `P7.5` est **verte** (**17/17** cas : **10** en HTTP
> + **7** en contrat) et **aucun verdict de preuve** n'a changé. La
> revalidation complète est consignée dans
> [`docs/REVALIDATION_P9_7.md`](REVALIDATION_P9_7.md) ; l'analyse d'exposition
> courante est dans [`docs/QUALITE.md`](QUALITE.md) § 6.2.
>
> **Documents liés** : [SIGNOFF.md](SIGNOFF.md) (bloc de signature § 7 —
> **intact**) · [RECETTE.md](RECETTE.md) · [RECETTE_TERRAIN.md](RECETTE_TERRAIN.md) ·
> [QUALITE.md](QUALITE.md) · [COUVERTURE.md](COUVERTURE.md) ·
> [MANIFESTE_ACTIONS.md](MANIFESTE_ACTIONS.md) · [DURCISSEMENT.md](DURCISSEMENT.md) ·
> projet d'amendement : `.opencode/p91-cdc-v230-draft.md` (dépôt de l'architecte).

---

## 0. Ce que ce document est — et ce qu'il n'est pas

| Ce qu'il est | Ce qu'il n'est **pas** |
| :--- | :--- |
| Un **relevé vérifié** des points de contact de `next@16` dans **ce** dépôt, avec `fichier:ligne` | Un **essai** de migration — aucune dépendance modifiée, aucun `npm install` |
| Les **deux arbitrages** ouverts, **tranchés** sur mesure | Un **verdict** — aucun statut des **16** `AC` ni des **133** exigences n'est modifié |
| Les **invariants gelés** : la base de comparaison de `P9.7` | Un **plan appliqué** — l'ordre d'exécution est **proposé**, non exécuté |
| Un **projet** d'amendement CDC `v2.30` | Un amendement appliqué — la ratification appartient à l'architecte (`P9.2`) |

**Règle de méthode** — deux régimes, jamais mélangés :

1. **SOURCÉ** — documentation officielle du fournisseur, citée avec son URL et
   la **date de consultation** ;
2. **MESURÉ** — relevé effectué dans **ce** dépôt, citable par `fichier:ligne`
   ou par une **commande** et son **sortie chiffrée**.

**Note d'honnêteté** — ce qui n'a **pas** pu être mesuré est dit comme tel
(§ 4.4, § 5.5) : une estimation n'est jamais présentée comme une mesure.

---

## 1. Résumé exécutif

La migration `next@14.2.35` → `next@16.4.6` est **possible**, et son coût est
**borné et chiffré** : **14** pages à paramètres asynchrones, **4** appels
`cookies()`/`headers()` synchrones, **1** bloc de configuration supprimé,
**3** emplacements `startTransition(async …)`, **1** renommage de middleware
avec **2** points de couplage de test identifiés, **0** occurrence des
**suppressions dures** de React 19.

Les **deux** arbitrages ouverts sont **tranchés** :

- **Arbitrage A — `webpack` vs Turbopack** : **rester sur `webpack`** pour la
  migration (`next build --webpack`). Le pipeline PWA est en `injectManifest`
  **au build** ; Turbopack déplace le Service Worker en **route handler** et
  fait tomber **2** fichiers de preuve automatisés (dont **3** assertions sur
  le garde-fou § 4.1 n° 8) et impose la reprise intégrale de la réserve de
  terrain `AC-13`, qui **n'est pas automatisable**. Le gain de build Turbopack
  sur `next@16.4.6` **n'a pas pu être mesuré** ici (§ 4.4) : il sera mesuré
  en `P9.3`, sur la pile cible.
- **Arbitrage B — `middleware` → `proxy`** : **later**. La documentation
  officielle de `next@16` **déprécie** `middleware` mais **ne l'interdit pas**,
  et prescribe explicitement de **conserver `middleware`** pour rester en
  runtime `edge` — ce que le projet fait, pour une **raison de sécurité**
  documentée (`src/middleware.ts:130-144`). Le renommage est **possible
  plus tard**, sous une condition explicitée (§ 5.4).

Les **invariants gelés** (§ 6) sont **exécutables** : **8** garde-fous, la
suite (**1 423** verts / **248** ignorés / **1 671** tests, **141** fichiers,
médiane **69,42 s**, amplitude **6,69 s** sur **3** exécutions), les **42**
entrées de campagne re-mesurées **une par une** avec leur **compte de tests**,
`db:verify` **137/137** après chacune, et la **campagne complète** jouée en
**9 min 49 s**, **46/46** itérations vertes.

Le **projet d'amendement CDC `v2.30`** (§ 7) est **borné** : il change la
**pile imposée** (`next@16.4.6` + React 19) et **rien d'autre** — **aucun**
changement de schéma, **aucune** exigence nouvelle, **aucun** compteur modifié
(**133** exigences · **16** `AC`), **aucun** changement de comportement métier.

> **Recommandation de l'agent** : la phase 9 peut être ouverte sur la base de
> ce cadrage. **Deux réserves** subsistent — les **réserves de terrain**
> `AC-01` et `AC-13`, qui ne sont **pas** automatisables et constituent la
> base de comparaison de la campagne en boutique (§ 6.6).

---

## 2. Le relevé **vérifié** — 12 familles

**Méthode** : `rg` sur le dépôt, puis lecture du contexte de chaque
occurrence. Chaque ligne de ce chapitre porte un **fait** (`fichier:ligne`),
pas une recopie du dossier du 12/12/2026.

### 2.1 Famille 1 — pages dont `params` / `searchParams` sont synchrones

**Ce qui casse en `next@16`** : l'accès **synchrone** à `params` et
`searchParams` est **supprimé** (la compatibilité temporaire de la 15 est
retirée) — les deux propriétés deviennent des `Promise`.

**Portée mesurée : 14 fichiers de page** — le compte du dossier est **confirmé**.

| `fichier:ligne` | API concernée | Cible de correction | Dépôt propriétaire |
| :--- | :--- | :--- | :--- |
| `src/app/(admin)/admin/audit/page.tsx:56` (type), `:68` (destructuring), `:83` (usage) | `searchParams` | `await props.searchParams` | `p4-client` (`src/app/(admin)/**`) |
| `src/app/(admin)/customers/[id]/page.tsx:62` (`params`), `:67` (`searchParams`), `:79-80`, `:86`, `:95`, `:99` | `params` + `searchParams` | `await props.params` **et** `await props.searchParams` | `p4-client` |
| `src/app/(admin)/customers/page.tsx:76`, `:88`, `:110` | `searchParams` | idem | `p4-client` |
| `src/app/(admin)/debts/page.tsx:77`, `:88`, `:116` | `searchParams` | idem | `p4-client` |
| `src/app/admin/roles/page.tsx:115`, `:117`, `:157` | `searchParams` | idem | `p4-client` |
| `src/app/(auth)/login/page.tsx:28`, `:57`, `:61-62` | `searchParams` | idem | `p1-socle` (`src/app/(auth)/**`) |
| `src/app/(auth)/switch-cashier/page.tsx:34`, `:64`, `:70` | `searchParams` | idem | `p1-socle` |
| `src/app/(inventory)/inventory/movements/page.tsx:54`, `:63`, `:79` | `searchParams` | idem | `p2-stock` (`src/app/(inventory)/**`) |
| `src/app/(inventory)/inventory/page.tsx:83`, `:93`, `:110` | `searchParams` | idem | `p2-stock` |
| `src/app/(pos)/pos/page.tsx:69`, `:84`, `:100`, `:121` | `searchParams` | idem | `p3-caisse` (`src/app/(pos)/**`) |
| `src/app/(pos)/pos/refunds/page.tsx:43`, `:58`, `:74` | `searchParams` | idem | `p3-caisse` |
| `src/app/(pos)/pos/shift/page.tsx:43`, `:76`, `:92` | `searchParams` | idem | `p3-caisse` |
| `src/app/(pos)/reports/shifts/[id]/page.tsx:33` (`params`), `:47`, `:61` | `params` | `await props.params` | `p3-caisse` |
| `src/app/(pos)/reports/shifts/page.tsx:31`, `:46`, `:62` | `searchParams` | idem | `p3-caisse` |

**Fait utile à la migration** : les **22** pages de l'application sont **toutes**
déclarées `async` (`export default async function …`) — la correction est donc
**de niveau type** (`await`), **sans** changement de comportement ni de
structure de composant.

**Point de contrôle** : `npx tsc --noEmit` à **0** erreur après la correction.

### 2.2 Famille 2 — appels `cookies()` / `headers()` synchrones

**Ce qui casse en `next@16`** : `cookies()`, `headers()` et `draftMode()` ne
sont plus accessibles **synchrone** — la compatibilité temporaire de la 15 est
retirée.

**Portée mesurée : 4 appels dans 4 fichiers** — le compte du dossier est
**confirmé** — dont **2** dans des fonctions **non-async** (donc **signature**
à changer, donc **appelants** à ajuster).

| `fichier:ligne` | API | Fonction appelante — nature | Cible de correction | Dépôt |
| :--- | :--- | :--- | :--- | :--- |
| `src/lib/locale-cookie.ts:38` | `cookies().get(...)` | `hasLocaleCookie(): boolean` — **synchrone** (`src/lib/locale-cookie.ts:37`) | fonction → `async`, retour `Promise<boolean>` | `p1-socle` (`src/lib/**`) |
| `src/lib/locale-cookie.ts:48` | `cookies().set(...)` | `writeLocaleCookie(locale): void` — **synchrone** (`src/lib/locale-cookie.ts:47`) | fonction → `async`, retour `Promise<void>` | `p1-socle` |
| `src/i18n/active-locale.ts:48` | `cookies().get(...)` | `resolveActiveLocale(): Promise<Locale>` — **async** (`src/i18n/active-locale.ts:47`) | `await cookies()` | `p1-socle` (`src/i18n/**`) |
| `src/server/auth/session-locale.ts:44` | `headers()` | callback `async` de `setSessionLocaleProvider` (`src/server/auth/session-locale.ts:43`) — l'appel est **synchrone** à l'intérieur | `await headers()` | `p1-socle` (`src/server/auth/**`) |
| `src/app/layout.tsx:217` | `headers().get(...)` | `RootLayout` — **async** (`src/app/layout.tsx:209`) | `await headers()` | `p1-socle` (`src/app/**`) |

**Les 3 appelants à ajuster** (conséquence directe des 2 signatures) :

| `fichier:ligne` | Appel | Nature | Cible |
| :--- | :--- | :--- | :--- |
| `src/server/auth/session-locale.ts:60` | `hasLocaleCookie()` | dans `primeLocaleCookie(language): void` — **synchrone** (`src/server/auth/session-locale.ts:59`) | `primeLocaleCookie` → `async` |
| `src/server/auth/session-locale.ts:64` | `writeLocaleCookie(language)` | idem | idem |
| `src/i18n/actions.ts:59` | `writeLocaleCookie(selection.locale)` | Server Action `setLocaleAction` — **async** (`src/i18n/actions.ts:50`) | `await writeLocaleCookie(...)` |

**Point de contrôle** : les **5** fichiers de test qui mockent `next/headers`
(`src/lib/__tests__/i18n.test.ts:30`, `i18n-action.test.ts:21`,
`p38b-receipt-service.test.ts:107`, `p41bis-service.test.ts:103`,
`p42a-service.test.ts:63`) doivent voir leur mock aligné sur l'API asynchrone.

### 2.3 Famille 3 — option de `next.config.mjs` supprimée en 16

| `fichier:ligne` | API | Ce qui casse en `next@16` | Cible de correction | Dépôt |
| :--- | :--- | :--- | :--- | :--- |
| `next.config.mjs:263-265` | `eslint: { ignoreDuringBuilds: true }` | l'**option `eslint`** est **supprimée** de la configuration Next.js (et `next lint` est retiré ; `next build` ne lance plus le lint) | **supprimer** le bloc | `p1-socle` (`next.config.mjs`) |

**Coût nul côté projet** : le lint est **déjà** séparé et obligatoire
(`npm run lint` → `eslint .`, configuration *flat* `eslint.config.js`) ; le
projet n'emploie **pas** `eslint-config-next`.

### 2.4 Famille 4 — citations de `node_modules/next` (versions 14)

**Ce qui casse en `next@16`** : rien ne casse à la **compilation** — ce sont
des **justifications textuelles** (commentaires) qui **désignent des
emplacements de la version 14**. Elles deviennent **caduques** et doivent être
**re-mesurées** sur la version cible, puis réécrites (condition `C7` du
dossier).

| `fichier:ligne` | Citation | Cible de correction | Dépôt |
| :--- | :--- | :--- | :--- |
| `next.config.mjs:89` | `node_modules/next/dist/server/config.js:429-435` | re-mesurer (validation de `bodySizeLimit`) | `p1-socle` |
| `next.config.mjs:90` | `node_modules/next/dist/server/base-server.js:1312` | re-mesurer (remise de la configuration au rendu) | `p1-socle` |
| `next.config.mjs:91` | `node_modules/next/dist/server/app-render/action-handler.js:493-494` + `next/dist/compiled/bytes` | re-mesurer (conversion `256kb` → octets) | `p1-socle` |
| `next.config.mjs:217` | `node_modules/next/dist/server/app-render/app-render.js:842-844` | re-mesurer (absence de borne sur les route handlers) | `p1-socle` |
| `next.config.mjs:233` | `node_modules/next/dist/server/app-render/action-handler.js:284-290` | re-mesurer (point de décision CSRF) | `p1-socle` |
| `next.config.mjs:235` | `node_modules/next/dist/server/app-render/csrf-protection.js:86-88` | re-mesurer (comparaison des origines) | `p1-socle` |
| `src/middleware.ts:64` | `node_modules/next/dist/server/app-render/action-handler.js:488-499` | re-mesurer (borne appliquée après lecture) | `p1-socle` |
| `src/middleware.ts:186` | idem | re-mesurer | `p1-socle` |
| `src/lib/access-protocol.ts:162` | `node_modules/next/dist/server/base-server.js:1141-1149` | re-mesurer | `p1-socle` |
| `src/lib/access-protocol.ts:213` | `node_modules/next/dist/server/app-render/action-handler.js:493` | re-mesurer | `p1-socle` |
| `src/lib/access-protocol.ts:218` | `node_modules/next/dist/server/app-render/action-handler.js:488-499` | re-mesurer | `p1-socle` |
| `src/lib/__tests__/p75-local-surface.test.ts:67` | `node_modules/next/dist/server/app-render/app-render.js:842-844` | re-mesurer (la preuve est **statique**, elle ne lit pas `node_modules`) | `p1-socle` |

**Deux citations supplémentaires**, hors du décompte du dossier (§ 3, écart
`E4`) :

| `fichier:ligne` | Citation | Cible | Dépôt |
| :--- | :--- | :--- | :--- |
| `src/app/serwist.ts:20` | `next/dist/lib/find-pages-dir.js` | re-mesurer (ordre de recherche du dossier `app`) | `p1-socle` |
| `src/lib/__tests__/p75-surface-contract.test.ts:71` | `next/dist/compiled/bytes` | re-mesurer (multiplicateur de la borne) | `p1-socle` |

**Et 22 mentions de la version `14.2.35`** dans **6** fichiers
(`next.config.mjs` ×3, `src/middleware.ts` ×5, `src/lib/access-protocol.ts` ×5,
`src/lib/__tests__/p75-local-surface.test.ts` ×5,
`src/lib/__tests__/p75-surface-contract.test.ts` ×3,
`src/lib/__tests__/middleware-protocol.test.ts` ×1) — **à re-mesurer** avec le
même hunk.

### 2.5 Famille 5 — `<Context.Provider>` (déprécié en React 19)

**Ce qui change** : la syntaxe `<Context value={…}>` devient possible ;
l'ancienne **reste supportée** — c'est une **dépréciation**, pas une
suppression. **Aucun** changement de comportement.

| `fichier:ligne` | Élément | Cible de correction | Dépôt |
| :--- | :--- | :--- | :--- |
| `src/components/offline/offline-sync-provider.tsx:203` (ouverture) et `:205` (fermeture) | `OfflineSyncContext.Provider` | `<OfflineSyncContext value={value}>` (React 19) — **optionnel** | `p5-offline` |
| `src/components/offline/offline-catalog-provider.tsx:401` | `PosCatalogContext.Provider` | idem | `p5-offline` |
| `src/components/pos/pin-manager-provider.tsx:263` / `:280` | `PinManagerContext.Provider` | idem | `p3-caisse` |
| `src/components/pos/pos-payment-provider.tsx:1466` | `PosPaymentContext.Provider` | idem | `p3-caisse` |
| `src/components/pos/pos-cart-provider.tsx:720` | `PosCartContext.Provider` | idem | `p3-caisse` |
| `src/components/pos/pos-selection-provider.tsx:115` / `:117` | `PosSelectionContext.Provider` | idem | `p3-caisse` |
| `src/components/pos/pos-tickets-provider.tsx:638` | `PosTicketsContext.Provider` | idem | `p3-caisse` |

**Portée mesurée** : **10** occurrences textuelles de `.Provider` dans **7**
fichiers, correspondant à **7** éléments distincts (3 d'entre eux sont écrits
sur **2** lignes : ouverture + fermeture). Le dossier annonçait « **8**
emplacements / **7** fichiers » (§ 3, écart `E5`).

### 2.6 Famille 6 — `forwardRef` (déprécié en React 19)

**Ce qui change** : `ref` devient une **prop ordinaire** ; `forwardRef` reste
**fonctionnel** mais **déprécié**. **Aucun** changement de comportement.

| `fichier` | Occurrences (`fichier:ligne`) | Cible de correction | Dépôt |
| :--- | :--- | :--- | :--- |
| `src/components/ui/amount.tsx` | `:27` | `ref` en prop ordinaire | `p1-socle` (`src/components/ui/**`) |
| `src/components/ui/badge.tsx` | `:38` | idem | `p1-socle` |
| `src/components/ui/button.tsx` | `:56` | idem | `p1-socle` |
| `src/components/ui/card.tsx` | `:9`, `:23`, `:30`, `:41`, `:48`, `:55` (**6**) | idem | `p1-socle` |
| `src/components/ui/dialog.tsx` | `:22`, `:50`, `:101`, `:113` (**4**) | idem | `p1-socle` |
| `src/components/ui/input.tsx` | `:13` | idem | `p1-socle` |
| `src/components/ui/label.tsx` | `:14` | idem | `p1-socle` |
| `src/components/ui/select.tsx` | `:17`, `:41`, `:73` (**3**) | idem | `p1-socle` |
| `src/components/ui/separator.tsx` | `:11` | idem | `p1-socle` |

**Portée mesurée** : **9 fichiers**, **19** sites d'appel. Le dossier annonçait
« **9** fichiers » — **confirmé**.

### 2.7 Famille 7 — `startTransition(async …)` — **changement de sémantique**

**Ce qui change** : en React 18, une fonction `async` passée à
`startTransition` est traitée comme **synchrone** (la transition se termine
au retour de la partie synchrone, `isPending` retombe **tôt**) ; en React 19,
la transition **reste en attente** jusqu'à la résolution de la promesse.
C'est le **seul** changement de **comportement** de toute la migration.

| `fichier:ligne` | Ce qui est mesuré | Cible de correction | Dépôt |
| :--- | :--- | :--- | :--- |
| `src/components/audit/audit-export-buttons.tsx:75` | `startTransition(async () => { … })` — export d'audit | `await` explicite ou `useTransition` + état d'erreur local : **re-mesurer** l'indicateur « en cours » | `p6-recette` (`src/components/audit/**`) |
| `src/components/audit/audit-export-buttons.tsx:114` | idem | idem | `p6-recette` |
| **`src/components/analytics/dashboard-export-button.tsx:66`** | `startTransition(async () => { … })` — export du tableau de bord — **point apparu depuis le 12/12/2026** | idem | `p4-client` (`src/components/analytics/**`) |

**Portée mesurée** : **3** emplacements dans **3** fichiers. Le dossier
annonçait « **2** emplacements » (§ 3, écart `E6`).

> **Point d'attention métier** : `isPending` reste vrai **plus longtemps** en
> React 19 — l'indicateur d'export reste donc affiché un peu plus longtemps.
> C'est un **changement d'affichage**, pas une régression : il doit être
> **re-mesuré** (accessibilité : le retour visuel reste exact), pas « corrigé »
> au hasard.

### 2.8 Famille 8 — `action` de formulaire natif

**Ce qui change en React 19** : les actions de formulaire **natives** deviennent
le chemin canonique — le comportement du formulaire doit être **vérifié
explicitement**.

| `fichier:ligne` | Ce qui est mesuré | Cible | Dépôt |
| :--- | :--- | :--- | :--- |
| `src/components/admin/roles/role-matrix.tsx:92` | `<form action={updateRolePermissionAction}>` — **seul** `<form>` du dépôt portant un attribut `action` (mesuré : **23** occurrences de `<form` dans `src/**/*.tsx` — `rg -o "<form" src -g "*.tsx" \| wc -l` → **23** ; **0** occurrence dans les `.ts` — `rg -o "<form" src -g "*.ts" \| wc -l` → **0** ; dont **1** avec `action` — `rg -n "<form[^>]*action" src -g "*.tsx"` → **1** ligne) | vérifier le comportement (le formulaire est déjà couvert par le manifeste d'actions partagé, `P8.3`/`P8.4`) | `p4-client` (`src/components/admin/**`) |

### 2.9 Famille 9 — `middleware` → `proxy`

**Ce que fait `next@16`** : le nom de fichier `middleware` et l'export
`middleware` sont **dépréciés** (renommés `proxy`) ; `proxy` s'exécute en
runtime **`nodejs`**, **non configurable**, et le runtime **`edge`** n'y est
**pas** supporté — la documentation prescribing explicitement de **conserver
`middleware`** pour rester en Edge. **Voir § 5 pour l'arbitrage complet.**

| `fichier:ligne` | API | Ce qui casse en `next@16` | Cible de correction | Dépôt |
| :--- | :--- | :--- | :--- | :--- |
| `src/middleware.ts:162` | `export async function middleware(...)` | l'**export** `middleware` est déprécié (avertissement, **pas** une erreur) | renommer en `proxy` + renommer le fichier — **décision § 5** | `p1-socle` (`src/middleware.ts`) |
| `src/middleware.ts:130-144` | **contrainte Edge documentée** | `proxy` s'exécute en `nodejs` : la garantie « ni Prisma, ni `bcryptjs`, ni configuration Auth.js dans le graphe d'imports » **disparaît** | **conserver `middleware`** (arbitrage § 5) — ou **reformuler** la contrainte | `p1-socle` |
| `src/middleware.ts:304-306` | `config.matcher` (ligne **305**) | l'URL du Service Worker change si Turbopack est adopté (`sw\.js` → `/serwist/…`) | **inchangé** dans l'arbitrage retenu (webpack) | `p1-socle` |

**Les 2 points de couplage de test** (mesurés — c'est le coût réel du
renommage) :

| `fichier:ligne` | Couplage | Conséquence d'un renommage | Dépôt |
| :--- | :--- | :--- | :--- |
| `src/lib/__tests__/middleware-protocol.test.ts:56` | `const { middleware } = await import("@/middleware");` — **seul** fichier de test qui importe le module ; **16** appels à `middleware(...)` dans le fichier ; **14** tests | l'import casse (module et export renommés) → le fichier doit être réécrit | `p6-recette` (`src/lib/__tests__/**`) |
| `src/lib/__tests__/p75-surface-contract.test.ts:65` | `const MIDDLEWARE_PATH = join(ROOT, "src/middleware.ts");` — chemin **codé en dur**, lu à `:290` pour en extraire le `matcher` | lecture du fichier → `ENOENT` → le test **(g)** casse | `p6-recette` |

**Ce qui ne casse pas** : la preuve `P75` HTTP
(`src/lib/__tests__/p75-local-surface.test.ts`, **10** tests) évalue la
**surface HTTP** du middleware contre le serveur en fonctionnement — elle est
**insensible** au nom du fichier.

### 2.10 Famille 10 — pipeline PWA / Serwist

**Ce qui change** : rien **si** l'on reste sur `webpack` (arbitrage § 4) ;
**tout** si Turbopack est adopté (le Service Worker passe en **route
handler**, `swDest` disparaît, l'URL devient `/serwist/sw.js`).

| `fichier:ligne` | Rôle | Cible de correction | Dépôt |
| :--- | :--- | :--- | :--- |
| `next.config.mjs:28` | `import withSerwistInit from "@serwist/next"` | inchangé (webpack) | `p1-socle` |
| `next.config.mjs:51-54` | `withSerwist = withSerwistInit({ …, disable: process.env.NODE_ENV !== "production" })` | inchangé (webpack) | `p1-socle` |
| `src/app/serwist.json` | `swSrc: "src/app/sw.ts"`, `swDest: "public/sw.js"`, `swUrl: "/sw.js"`, `scope: "/"`, `register: true`, `reloadOnOnline: false`, `cacheOnNavigation: false`, `globPublicPatterns: ["icons/**/*"]` | inchangé (webpack) | `p1-socle` |
| `src/app/serwist.ts` (**74** lignes) | configuration typée + source de vérité | inchangé (webpack) | `p1-socle` |
| `src/app/sw.ts` (**305** lignes) | Service Worker : `precacheEntries: self.__SW_MANIFEST` (`:208`), `NetworkFirst` (`:153`), `NetworkOnly` sur `POST`/`PUT`/`PATCH`/`DELETE` (`:128-131`), `CacheFirst` WebP (`:169`), `cacheId: \`${CACHE_PREFIX}${BUILD_ID}\`` | inchangé (webpack) | `p1-socle` |
| `src/lib/pwa/service-worker.ts` (**56** lignes) | constantes partagées (préfixe `kwame-`, shell `/pos`, timeout **3 s**, WebP **60** entrées / **30** j) | inchangé (webpack) | `p1-socle` |
| `src/middleware.ts:305` | exclusion du Service Worker du matcher (`sw\.js`, `sw\.js\.map`) | à réécrire **uniquement** si Turbopack est adopté | `p1-socle` |

**Le garde-fou n° 8 est vérifié par le code** — et c'est ce qui rend
l'arbitrage A mesurable :

| `fichier:ligne` | Assertion automatisée | Effet d'un passage à Turbopack |
| :--- | :--- | :--- |
| `src/lib/__tests__/service-worker-guardrails.test.ts:136` | `swSrc === "src/app/sw.ts"`, `swDest === "public/sw.js"`, `next.config.mjs` contient `@serwist/next` et `withSerwistInit` | **casse** (`swDest` disparaît, `@serwist/turbopack` ≠ `@serwist/next`) |
| `src/lib/__tests__/service-worker-guardrails.test.ts:143` | aucun script npm ne contient `turbo`, `scripts.build === "next build"`, `scripts.dev === "next dev"` | **casse** (`"next build --webpack"` ≠ `"next build"`) |
| `src/lib/__tests__/service-worker-guardrails.test.ts:151` | `disable: process.env.NODE_ENV !== "production"` | inchangé |
| `src/lib/__tests__/p51-http-proof.test.ts:279` | `fetch(\`${BASE_URL}/sw.js\`)` attendu en **200** | **casse** (`/serwist/sw.js` → **404**) |

Le fichier `service-worker-guardrails.test.ts` compte **12** tests au total
(les 8 garde-fous, dont **3** sur le n° 8).

### 2.11 Famille 11 — suppressions **dures** React 19

**Balayage exhaustif** de `src/**` sur **13** motifs — **0** occurrence
chacune. Le compte du dossier est **confirmé**.

| Motif supprimé en React 19 | Occurrences mesurées |
| :--- | :---: |
| `ReactDOM.render` · `ReactDOM.hydrate` · `unmountComponentAtNode` · `findDOMNode` | **0** |
| `propTypes` · `defaultProps` (fonctions) | **0** |
| `contextTypes` · `getChildContext` | **0** |
| `React.createFactory` | **0** |
| `useRef()` sans argument | **0** |
| accès à `element.ref` | **0** |
| `react-dom/test-utils` | **0** |
| `string refs` | **0** |
| `useFormState` | **0** |
| `React.JSX` / JSX global | **0** |

`react-dom/server` (`renderToStaticMarkup`) est employé par **3** fichiers de
test (`src/lib/__tests__/p41bis-entry.test.ts`, `p43-copy.test.ts`,
`p53-service.test.ts`) et par **2** composants
(`src/components/offline/network-indicator.tsx`, `eneo-mode-toggle.tsx`) —
l'API **reste disponible** en React 19.

### 2.12 Famille 12 — `next/image`, `next/font`, `bodySizeLimit`, `generateBuildId`

**Ce qui est conservé en 16** — vérifié sur la documentation officielle **et**
sur le code.

| Élément | Verdict | Source / mesure |
| :--- | :--- | :--- |
| `experimental.serverActions.bodySizeLimit` | **CONSERVÉ** (y compris la clé `experimental.serverActions`) | doc officielle `serverActions` (`lastUpdated: 2026-11-11`) ; code : `next.config.mjs:248` (constante), `:255` (usage) → la **borne de traitement 256 Kio** de `P7.5` **survit** |
| `experimental.serverActions.allowedOrigins` (volontairement vide) | **CONSERVÉ** | doc officielle ; code : `next.config.mjs:229-238` → le **contrôle CSRF** du framework reste celui par défaut |
| `generateBuildId` | **CONSERVÉ** | doc officielle `generateBuildId` ; code : `next.config.mjs:266` + `env.NEXT_PUBLIC_BUILD_ID` (`:267-269`) → le **versionnage des caches du Service Worker** (garde-fou § 4.1 n° 5) **survit tel quel** |
| `next/font/local` | **CONSERVÉ** | code : `src/app/layout.tsx:2` (`localFont`) — **aucun** appel réseau au build |
| `next/image` — **7** usages dans **4** fichiers | **CONSERVÉ**, **aucun impact réel** | `src/app/page.tsx:448` et `:455`, `src/components/inventory/product-card.tsx:54`, `src/components/pos/product-tile.tsx:114` et `:129`, `src/components/pos/category-filter.tsx:119` — **tous** en image **locale** ; `rg -n "quality=" src/` → **0** occurrence (donc le nouveau défaut `qualities: [75]` est sans effet) ; `next.config.mjs` ne définit **aucune** section `images` |
| `next/cache` (`revalidateTag`, `updateTag`, `refresh`) | **aucun impact** | `rg -n "next/cache" src/` → **0** occurrence |
| `serverRuntimeConfig` / `publicRuntimeConfig`, `experimental.dynamicIO`, `experimental.useCache`, `experimental.ppr`, `unstable_rootParams`, `devIndicators.*`, AMP | **aucun impact** | `next.config.mjs` n'expose que `experimental.serverActions` ; `rg -n "next/config" src/` → **0** occurrence |
| Routes parallèles (`@slot`) | **aucun impact** | aucune route parallèle dans `src/app/**` — le build 16 n'exigera aucun `default.js` |
| `Node.js ≥ 20.9.0` · `TypeScript ≥ 5.1.0` | **CONFORME** | `package.json` → `"node": ">=20.11"` ; `typescript` **5.7.3** ; machine de recette : **Node v20.19.4** — les deux exigences sont **déjà** satisfaites, avec marge |

---

## 3. Les écarts avec le dossier du 12/12/2026

Le dossier [MIGRATION_NEXT_16.md](MIGRATION_NEXT_16.md) a été **relevé le
12/12/2026** ; le code a bougé depuis (`P8.3`, `P8.4`). **Chaque point a été
revérifié.** Voici les **écarts** — aucun n'a été silently contourné.

| # | Point | Dossier du 12/12/2026 | **Mesuré le 12/12/2026 (P9.1)** | Portée de l'écart |
| :--- | :--- | :--- | :--- | :--- |
| `E1` | Point de contact **nouveau** | — | **`src/components/analytics/dashboard-export-button.tsx:66`** — `startTransition(async …)` | **+1** changement de **comportement** à re-mesurer (famille 7). Le dossier n'en compte que **2** |
| `E2` | Point de contact **disparu** | `src/app/serwist.ts` cité comme point de contact Serwist | **inchangé** — le fichier existe (**74** lignes) | aucun |
| `E3` | Décompte des citations `node_modules/next` | « **19** citations, 4 fichiers » | **12** citations de code dans **4** fichiers ; le décompte « **19** » = 12 + **7** entrées de `package-lock.json` (lignes 5246, 5296, 5323, 5357, 5363, 5403, 5411) qui sont des **chemins de paquets**, **pas** des citations | **-7** citations réelles ; le travail de re-mesure passe de 19 à **12** (+ **2** citations `next/dist/` sans le préfixe `node_modules/`, + **22** mentions de la version `14.2.35`) |
| `E4` | Citations **non comptées** | — | `src/app/serwist.ts:20` et `src/lib/__tests__/p75-surface-contract.test.ts:71` citent `next/dist/…` **sans** le préfixe `node_modules/` | **+2** emplacements à re-mesurer |
| `E5` | `<Context.Provider>` | « **8** emplacements / **7** fichiers » (la liste du dossier en énumère **9**) | **10** occurrences textuelles dans **7** fichiers = **7** éléments distincts (3 écrits en ouverture + fermeture) | **dénombrement** à clarifier ; périmètre fichier **inchangé** |
| `E6` | `startTransition(async …)` | « **2** emplacements » | **3** emplacements dans **3** fichiers (voir `E1`) | **+1** |
| `E7` | Ligne de la contrainte Edge | `src/middleware.ts:124-143` | **`:130-144`** (le bloc « Edge Runtime — contrainte structurante » : titre `:130` · corps `:132-143` · fermeture `*/` `:144`) — mesuré : `rg -n "Edge Runtime — contrainte structurante" src/middleware.ts` → **`:130`** ; `rg -n "son graphe d'imports ne doit" src/middleware.ts` → **`:132`** ; `sed -n '130,144p' src/middleware.ts` → le bloc complet | **décalage de +6 lignes** au début (`:124` → `:130`) et **+1 ligne** à la fin (`:143` → `:144`) — ancre à corriger dans les documents |
| `E8` | `next/image` | « **5** usages » (la liste en énumère **7** lignes) | **7** usages dans **4** fichiers | **dénombrement** ; aucun impact (tous locaux, aucun `quality=`) |
| `E9` | Points de couplage du renommage `middleware` → `proxy` | la preuve `P75` est mentionnée comme « directement concernée » | **2** points de couplage **précis** : `src/lib/__tests__/middleware-protocol.test.ts:56` (import) et `src/lib/__tests__/p75-surface-contract.test.ts:65` (**chemin codé en dur**) ; la preuve `P75` **HTTP** est **insensible** au nom du fichier | le coût du renommage est **borné à 2 fichiers de test** |
| `E10` | Inventaire des preuves | **41** fichiers de preuve + `p83` + `p61` = **43** fichiers ; **41** variables `*_PROOF` | **confirmé** à l'identique : **41** variables distinctes, **43** fichiers ; + `tests/quality-code.test.ts` (**25** tests, non opt-in) qui explique les comptes `28/28` et `31/31` du dossier | aucun |
| `E11` | Durée de la suite | « **71,39 s** à **73,90 s** (deux exécutions) » | **63,52 s** / **68,75 s** / **70,16 s** (durée Vitest) — **médiane 68,75 s**, amplitude **6,64 s** ; horloge : **64,15 / 69,42 / 70,84 s** | la machine **varie** : la durée est **un ordre de grandeur**, pas une constante |
| `E12` | Durée de la campagne | « **10 min 06 s** » | **9 min 49 s** (**46** itérations, **46** vertes) | cohérent |
| `E13` | Turbopack — mesure de build | non mesurée | **non mesurable en `P9.1`** : `next@14.2.35` **rejette** le drapeau (`error: unknown option '--turbo'`, mesuré) et la mesure sur `next@16.4.6` exige l'installation de la cible — **interdite** par le sous-lot | **à mesurer en `P9.3`** |

---

## 4. Arbitrage A — `webpack` ou Turbopack ?

### 4.1 Ce que `next@16` fait de Turbopack

> **Source** : Next.js — « How to upgrade to version 16 »,
> <https://nextjs.org/docs/app/guides/upgrading/version-16> (`lastUpdated: 2026-12-04`),
> consulté le **12/12/2026**.

- Turbopack est **stable** et utilisé **par défaut** par `next dev` **et**
  `next build` ;
- « If your project has a **custom `webpack` configuration** and you run
  `next build` (which now uses Turbopack by default), the build will **fail**
  to prevent misconfiguration issues » ;
- trois issues : utiliser Turbopack quand même, migrer la configuration, ou
  **conserver webpack via le drapeau `--webpack`** ;
- « **Good to know** : If you see failing builds because a `webpack`
  configuration was found, but you don't define one yourself, it is likely
  that a **plugin is adding a `webpack` option** » — c'est **exactement** le
  cas du projet (`@serwist/next` en injecte une).

### 4.2 Ce que Turbopack change **concrètement** dans ce dépôt — **mesuré**

| Élément | Aujourd'hui (webpack) | Chemin Turbopack | Conséquence |
| :--- | :--- | :--- | :--- |
| Paquet d'intégration | `@serwist/next` **9.5.15** (`package.json`, `devDependencies`) | `@serwist/turbopack` | **nouvelle dépendance** ; `serwist` 10 « will only support Next.js 15.0.0 and above » |
| Livraison du Service Worker | **fichier écrit au build** : `public/sw.js` (**42 714** octets après build, mesuré) | **route handler** `app/serwist/[path]/route.ts`, servi en `/serwist/sw.js` | `swDest` **disparaît** ; l'artefact **n'est plus** un fichier |
| Enregistrement | `swUrl: "/sw.js"` (`src/app/serwist.json`) | `<SerwistProvider swUrl="/serwist/sw.js">` dans le layout racine | **1 composant à introduire** dans `src/app/layout.tsx` |
| Exclusion du matcher | `src/middleware.ts:305` — `sw\.js`, `sw\.js\.map` | `/serwist/…` | **1 motif à réécrire** |
| Preuve automatisée du garde-fou n° 8 | `src/lib/__tests__/service-worker-guardrails.test.ts:136` et `:143` | `swDest`/`withSerwistInit` absents ; `scripts.build` ≠ `"next build"` | **2 tests cassent** (sur 12 dans le fichier) |
| Preuve HTTP de la coquille | `src/lib/__tests__/p51-http-proof.test.ts:279` — `fetch(`${BASE_URL}/sw.js`)` | `/sw.js` → **404** | **1 test casse** |
| `src/app/sw.ts` (**305** lignes) | `import { … } from "serwist"` | `@serwist/turbopack/worker` (`defaultCache`) + `injectionPoint` | **réécriture** du fichier |
| `src/app/serwist.ts` / `src/app/serwist.json` | `swDest` + `swUrl` | `swDest` **supprimé** | **2 fichiers** à modifier |
| Réserve de terrain `AC-13` (poste Android réel) | **relevée** sur la pile actuelle | installation, lancement hors-ligne, coupure brutale, **60 FPS** | **reprise intégrale** — **non automatisable** |

**Total** : **6** fichiers de production + **2** fichiers de preuve + **1**
composant (`SerwistProvider`) à introduire, **8** garde-fous à re-vérifier, et
**1** réserve de terrain à reprendre **à la main**.

### 4.3 Ce que Turbopack apporte — et ce que ça coûte

| Poste | Mesure | Statut |
| :--- | :--- | :--- |
| Temps de build **webpack** (référence « avant ») | **50,28 s** (1ᵉʳ build, horloge) puis **47,90 s** (build de restauration) | **MESURÉ** sur `next@14.2.35` |
| Temps de build **Turbopack** sur `next@16.4.6` | — | **NON MESURÉ** — voir § 4.4 |
| Possibilité de mesurer Turbopack **ici** | `npx next build --turbo` → `error: unknown option '--turbo'` (**mesuré**, sortie en 0,397 s) | le moteur de build actuel **ne sait pas** le faire ; la mesure exigerait `next@16.4.6` installé — **interdit** dans `P9.1` |
| Coût d'un **retour arrière** depuis Turbopack | réécriture de la preuve `service-worker-guardrails` (**3** assertions), de `p51-http-proof` (**1** fetch), de `src/app/sw.ts` (**305** lignes), de `src/app/serwist.json`, du matcher middleware, plus l'ajout du `SerwistProvider` — **sans** benefit de build Demonstré | **coût certain** |

### 4.4 Décision

> **RESTER SUR WEBPACK** pour la migration — `next build --webpack`.

**Argument** (trois faits, tous mesurés) :

1. **On ne change pas de framework *et* d'architecture PWA dans la même
   fenêtre.** Le garde-fou § 4.1 n° 8 du CDC impose **explicitement** « Build
   webpack (pas de Turbopack) pour la génération du Service Worker » ; le
   chemin Turbopack déplace le Service Worker d'un **artefact de build** vers
   une **route handler** — c'est un changement d'**architecture**, pas un
   réglage de build. Le résoudre dans la même fenêtre que la montée de
   framework rendrait **impossible** l'attribution d'une régression : elle
   serait soit de la pile, soit de la PWA — et le protocole de revalidation
   (`P9.7`) exige de pouvoir attribuer chaque écart.
2. **Le garde-fou n° 8 est une exigence du CDC, pas une préférence.** Il est
   vérifié par **3** assertions automatisées
   (`src/lib/__tests__/service-worker-guardrails.test.ts:136`, `:143`, `:151`).
   Adopter Turbopack, c'est **modifier une exigence contractuelle** dans la
   même opération qui en teste la conformité — et rouvrir `AC-13`.
3. **Le bénéfice n'est pas mesuré ; le coût, si.** Le gain de temps de build
   Turbopack **n'a pas pu être mesuré** sur la pile cible (§ 4.3) : il est
   **inconnu**. Le coût, lui, est **compté** : **6** fichiers de production,
   **2** fichiers de preuve, **1** réserve de terrain **non automatisable**.

**Coût de la décision inverse** (adopter Turbopack maintenant) :

- **2** tests automatisés à réécrire **dans le même commit** que la montée de
  framework — donc des écarts de recette **non attribuables** ;
- **1** réserve de terrain (`AC-13`) à reprendre **entièrement**, sur un poste
  Android réel, avec le protocole de [RECETTE_TERRAIN.md](RECETTE_TERRAIN.md) ;
- le CDC § 4.1 n° 8 doit être **amendé** (virement vers « Turbopack ») — donc
  un **deuxième** amendement, dans la même phase ;
- la base de comparaison de la campagne de terrain (`AC-01`, `AC-13`) est
  **indexée sur la pile actuelle** : elle serait **invalide** si l'architecture
  PWA change entre le relevé et la livraison.

**Ce qui permettrait de rouvrir l'arbitrage** (à instruire **après** la
migration, jamais pendant) :

- la **mesure** du temps de build Turbopack sur `next@16.4.6` dans ce dépôt
  (`P9.3`) ;
- la disponibilité de **`@serwist/turbopack` en version stable** alignée sur
  `next@16` (la série 10 est aujourd'hui en *preview*) ;
- un **protocole de revalidation PWA** automatisé qui couvre les **8**
  garde-fous sans intervention humaine — il n'existe pas aujourd'hui.

### 4.5 Ce qu'il faut faire, concrètement, dans `P9.3`

- `package.json` : `"build": "next build --webpack"` (et `"dev": "next dev"`
  inchangé — le build de production est le point critique) ;
- `src/lib/__tests__/service-worker-guardrails.test.ts:143` : l'assertion
  `expect(packageJson.scripts.build).toBe("next build")` doit devenir
  `toBe("next build --webpack")` — **c'est une adaptation, pas un
  contournement** : le garde-fou reste entier (le drapeau `--webpack` **est**
  la garantie) ;
- `next.config.mjs` : **ne rien changer** côté Serwist ; ne retirer que le
  bloc `eslint` (`:263-265`) ;
- `src/app/sw.ts`, `src/app/serwist.ts`, `src/app/serwist.json`,
  `src/middleware.ts` : **inchangés**.

---

## 5. Arbitrage B — `middleware` → `proxy` ?

### 5.1 Ce que dit **la documentation officielle**

> **Source** : Next.js — « How to upgrade to version 16 », section
> « `middleware` to `proxy` »,
> <https://nextjs.org/docs/app/guides/upgrading/version-16> (`lastUpdated: 2026-12-04`),
> consulté le **12/12/2026**.

> « The `middleware` filename is **deprecated**, and has been renamed to
> `proxy` to clarify network boundary and routing focus.
>
> The `edge` runtime is **NOT** supported in `proxy`. The `proxy` runtime is
> `nodejs`, and it **cannot be configured**. **If you want to continue using
> the `edge` runtime, keep using `middleware`.** We will follow up on a minor
> release with further `edge` runtime instructions. »

> « The named export `middleware` is also **deprecated**. Rename your function
> to `proxy`. »

La **checklist de revue** du même guide contient : « Middleware and proxy
changes **preserve the required runtime** and routing behavior. **Edge
middleware is not blindly renamed to proxy.** »

**Verdict factuel** : `middleware.ts` est **déprécié**, **jamais supprimé** ;
`proxy.ts` est le **nom nouveau** ; le runtime **`edge`** est **exclu** de
`proxy`. Le constructeur **recommande** de conserver `middleware` pour rester
en Edge.

### 5.2 Mesure de l'implication

| Poste | Mesuré | Conséquence |
| :--- | :--- | :--- |
| Fichier à renommer | `src/middleware.ts` (**307** lignes) | 1 renommage (`git mv`) |
| Export à renommer | `src/middleware.ts:162` — `export async function middleware(` | 1 export |
| **Contrainte Edge documentée** | `src/middleware.ts:132-143` — corps de la contrainte (« son graphe d'imports ne doit contenir **ni Prisma, ni `bcryptjs`, ni la configuration Auth.js** ») ; bloc complet (titre + corps + fermeture) : `src/middleware.ts:130-144` — mesuré : `rg -n "son graphe d'imports ne doit" src/middleware.ts` → **`:132`** | avec `proxy` (runtime `nodejs`), cette **garantie** disparaît : rien n'empêche plus d'importer Prisma dans le graphe |
| Imports du middleware | `src/middleware.ts:3-18` — `@/lib/access-protocol`, `@/lib/shell/scope`, `@/server/auth/permissions`, `@/server/auth/session-token` (**compatible Edge**, `jose`) | **aucun** import à changer aujourd'hui |
| Preuve automatisée — import | `src/lib/__tests__/middleware-protocol.test.ts:56` — `await import("@/middleware")` (**14** tests, **16** appels à `middleware(...)`) | **casse** → réécriture du chemin **et** du nom d'export |
| Preuve automatisée — chemin codé en dur | `src/lib/__tests__/p75-surface-contract.test.ts:65` — `join(ROOT, "src/middleware.ts")`, lu à `:290` | **casse** (`ENOENT`) |
| Preuve HTTP `P75` | `src/lib/__tests__/p75-local-surface.test.ts` (**10** tests) — évalue la **surface HTTP** | **insensible** au nom du fichier |
| Matcher | `src/middleware.ts:304-306` | inchangé |

**Coût du renommage, mesuré : 2 fichiers de test** (`middleware-protocol.test.ts`,
`p75-surface-contract.test.ts`) + 1 renommage de fichier + 1 renommage
d'export + la **réécriture ou la suppression** de la contrainte Edge
documentée (`src/middleware.ts:130-144`).

### 5.3 Décision

> **LATER** — conserver `src/middleware.ts` et son export `middleware` pour la
> migration `next@16.4.6`, et **consigner** la dépréciation.

**Argument** :

1. **La dépréciation n'est pas une suppression.** La documentation officielle
   de `next@16` **prescrit** de conserver `middleware` pour rester en Edge, et
   sa checklist de revue interdit explicitement de « renommer à l'aveugle » un
   middleware Edge en `proxy`. Le projet fait **exactement** ce que le
   constructeur décrit : un middleware **Edge** (contrainte documentée
   `src/middleware.ts:130-144`).
2. **La contrainte Edge est une garantie de sécurité, pas une préférence.**
   Elle interdit l'entrée de Prisma, de `bcryptjs` et de la configuration
   Auth.js dans le graphe d'imports du middleware. Passer en `proxy` la
   **supprime** — et cette garantie est **au cœur** de `SEC-01` / `SEC-05`
   (`P7.5`). La perdre pour un simple nom de fichier serait une **régression
   de sécurité** compensée par un avertissement de build.
3. **Le CDC § 4.1 ne parle que du Service Worker** : rien, dans le contrat,
   n'impose le nom `proxy.ts`. Renommer n'est donc **pas** rendu nécessaire par
   le contrat — c'est une **convention** de la nouvelle version.

**Coût de la décision inverse** (renommer maintenant) :

- **2** fichiers de test à réécrire **dans la même fenêtre** que la montée de
  framework (donc des écarts non attribuables) ;
- la **garantie Edge documentée** à **supprimer ou reformuler** — ce qui
  allègerait `SEC-01`/`SEC-05` sans contrepartie ;
- un **avertissement de build** persistant sur `next@16` (le nom `middleware`
  et l'export `middleware` sont dépréciés) — bruit récurrent dans les
  journaux de build, à chaque build.

### 5.4 Ce qui permettrait le « later » de **ne plus** tenir

Conditions à surveiller — si **l'une** se réalise, le renommage doit être
rejoué :

| # | Condition | Où la surveiller |
| :--- | :--- | :--- |
| `L1` | `next@16` **supprime** `middleware.ts` (le guide dit « We will follow up on a minor release with further `edge` runtime instructions ») | guide de mise à niveau `next`, notes de version `16.x` |
| `L2` | `next@16` publie des instructions de runtime `edge` pour `proxy` | idem |
| `L3` | le projet **cesse** de s'appuyer sur la contrainte Edge (parce qu'il importe Prisma dans le middleware) | `src/middleware.ts:3-18` |
| `L4` | une **version mineure** de `next` durcit l'avertissement en **erreur** | build de production (`npm run build`) |

**Point de contrôle** : le build de production **doit** rester **vert** sur
`next@16.4.6` avec `src/middleware.ts` inchangé — c'est le **test** de la
décision (critère de go `G1`, § 9).

### 5.5 Ce que la décision implique pour le CDC

Aucun amendement du § 4.1 n'est nécessaire : le CDC ne nomme pas le fichier.
En revanche, l'amendement `v2.30` (§ 7) doit **consigner** le choix
« `middleware` conservé en runtime `edge` » comme une **conséquence
assumée** de la pile cible — sans quoi un lecteur ultérieur pourrait croire
à un oubli.

---

## 6. Les **invariants gelés** — la base de comparaison de `P9.7`

> **Règle** : ce qui suit est **exécutable**. Chaque ligne est une commande,
> son **résultat attendu**, et — si mesuré — son **résultat relevé** le
> **12/12/2026** sur la pile **actuelle** (`next@14.2.35`). C'est cette table
> que `P9.7` rejouera sur la pile cible : **tout écart** est un écart de
> migration, pas une variation d'environnement — à la réserve des durées
> (§ 6.2), qui varient avec la machine.

### 6.1 Les **8** garde-fous

| # | Commande | Résultat attendu | Relevé `P9.1` (12/12/2026) |
| :--- | :--- | :--- | :--- |
| 1 | `npm run quality:todos` | exit `0` — **0** occurrence | exit `0` — **0** occurrence |
| 2 | `npm run quality:coverage` | exit `0` — **0** anomalie ; **133** exigences ; **192** fichiers de preuve cités/présents | exit `0` — **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **192** cités / **192** présents / **0** introuvable |
| 3 | `npm run quality:security` | exit `0` — **0** anomalie | exit `0` — **411** modules · **59** Server Actions (**38** écriture · **21** lecture) · **51** sites d'écriture d'audit (**46** actions) · inventaire **41** lignes · **34** composants clients · **22** modules `"use server"` · **55** actions exposées |
| 4 | `npm run quality:a11y` | exit `0` — **0** anomalie | exit `0` — **280** cibles conformes · **4** non-cibles/exemptées · **22** couples de contraste mesurés · **5** primitives contrôlées (≥ **48 px**) |
| 5 | `npm run quality:code` | exit `0` — **0** anomalie | exit `0` — **610** fichiers parcourus, **576** fichiers de code, **7** contrôles, **0** anomalie |
| 6 | `npm run quality:deadcode` | exit `0` — **0** anomalie | exit `0` — **0** anomalie dans le dépôt de l'agent recette (les anomalies des autres dépôts sont consignées) |
| 7 | `npm run quality:docs` | exit `0` — **0** anomalie | exit `0` — **5** documents de livraison · **15** documents analysés · **26** routes servies · **24** routes citées · **369** commandes vérifiées · **678** clés i18n · **57** titres par guide · **101** liens vérifiés |
| 8 | `npm run quality:actions` | exit `0` — manifeste d'actions conforme | exit `0` — **59** Server Actions · **46** actions d'audit · inventaire **41** lignes |
| — | `npm run quality:all` | exit `0` — les **8** enchaînés | exit `0` |

### 6.2 La suite de tests — **médiane + amplitude** sur **3** exécutions

**Commande** : `npm test` · **Résultat attendu** : **1 423** verts /
**248** ignorés / **1 671** tests · **102** fichiers passés + **39** ignorés =
**141** fichiers · **0** échec.

| Exécution | Durée Vitest | Horloge (`time`) | Vertes / ignorés / total | Fichiers |
| :--- | ---: | ---: | :--- | :--- |
| 1 | **63,52 s** | **64,15 s** | 1 423 / 248 / 1 671 | 102 passés + 39 ignorés (141) |
| 2 | **68,75 s** | **69,42 s** | 1 423 / 248 / 1 671 | 102 passés + 39 ignorés (141) |
| 3 | **70,16 s** | **70,84 s** | 1 423 / 248 / 1 671 | 102 passés + 39 ignorés (141) |

> **Médiane** (durée Vitest) : **68,75 s** · **Amplitude** : **6,64 s**
> (**63,52 s** → **70,16 s**, soit **10,5 %**).
> **Médiane** (horloge) : **69,42 s** · **Amplitude** : **6,69 s**.
>
> **Règle de comparaison** : en `P9.7`, un écart de **durée** n'est un écart de
> migration que s'il dépasse **l'amplitude mesurée ici** (**≈ 7 s**) **ET** le
> rapport à la médiane (**68,75 s**) — les deux à comparer, jamais un seul.

### 6.3 Les **42** entrées de campagne — **une par une**, avec leur compte de tests

**Table de référence de la campagne** — re-mesurée **une par une** le
**12/12/2026** par le runner versionné
[`scripts/replay-proofs.sh`](../scripts/replay-proofs.sh), avec
`npm run db:verify` **137/137** après **chacune**.

| # | Variable | Fichier(s) de preuve | Tests **mesurés** | `db:verify` |
| :---: | :--- | :--- | ---: | :---: |
| 1 | `P21_HTTP_PROOF` | `src/lib/__tests__/product-http-proof.test.ts` | **6** | 137/137 |
| 2 | `P22_HTTP_PROOF` | `src/lib/__tests__/pack-http-proof.test.ts` | **5** | 137/137 |
| 3 | `P22_SCENARIO_PROOF` | `src/lib/__tests__/pack-scenario-proof.test.ts` | **1** | 137/137 |
| 4 | `P23_HTTP_PROOF` | `src/lib/__tests__/batch-http-proof.test.ts` | **4** | 137/137 |
| 5 | `P23_SCENARIO_PROOF` | `src/lib/__tests__/batch-scenario-proof.test.ts` + `src/lib/__tests__/pack-reconciliation-proof.test.ts` | **10** | 137/137 |
| 6 | `P24_HTTP_PROOF` | `src/lib/__tests__/p24-http-proof.test.ts` | **5** | 137/137 |
| 7 | `P24_SCENARIO_PROOF` | `src/lib/__tests__/p24-scenario-proof.test.ts` | **5** | 137/137 |
| 8 | `P25_SUPPLIER_DEBT_PROOF` | `src/lib/__tests__/p25-supplier-debt-proof.test.ts` | **3** | 137/137 |
| 9 | `P31_HTTP_PROOF` | `src/lib/__tests__/pos-http-proof.test.ts` | **7** | 137/137 |
| 10 | `P31_PERF_PROOF` | `src/lib/__tests__/pos-performance.test.ts` | **5** | 137/137 |
| 11 | `P32_HTTP_PROOF` | `src/lib/__tests__/p32-http-proof.test.ts` | **6** | 137/137 |
| 12 | `P33_HTTP_PROOF` | `src/lib/__tests__/p33-http-proof.test.ts` | **14** | 137/137 |
| 13 | `P34_HTTP_PROOF` | `src/lib/__tests__/p34-http-proof.test.ts` | **8** | 137/137 |
| 14 | `P34B_HTTP_PROOF` | `src/lib/__tests__/p34b-http-proof.test.ts` | **7** | 137/137 |
| 15 | `P35_HTTP_PROOF` | `src/lib/__tests__/p35-http-proof.test.ts` | **6** | 137/137 |
| 16 | `P35_SCENARIO_PROOF` | `src/lib/__tests__/p35-scenario-proof.test.ts` | **7** | 137/137 |
| 17 | `P36_HTTP_PROOF` | `src/lib/__tests__/p36-http-proof.test.ts` | **12** | 137/137 |
| 18 | `P37_HTTP_PROOF` | `src/lib/__tests__/p37-http-proof.test.ts` | **10** | 137/137 |
| 19 | `P38A_HTTP_PROOF` | `src/lib/__tests__/p38a-http-proof.test.ts` | **9** | 137/137 |
| 20 | `P38B_HTTP_PROOF` | `src/lib/__tests__/p38b-http-proof.test.ts` | **5** | 137/137 |
| 21 | `P38C_HTTP_PROOF` | `src/lib/__tests__/p38c-http-proof.test.ts` | **7** | 137/137 |
| 22 | `P38C_PACK_SALE_PROOF` | `src/lib/__tests__/p38c-pack-sale-proof.test.ts` | **3** | 137/137 |
| 23 | `P38C_TIMING_PROOF` | `src/lib/__tests__/p38c-sale-timing.test.ts` | **1** | 137/137 |
| 24 | `P41_HTTP_PROOF` | `src/lib/__tests__/p41-http-proof.test.ts` | **6** | 137/137 |
| 25 | `P41BIS_HTTP_PROOF` | `src/lib/__tests__/p41bis-http-proof.test.ts` | **5** | 137/137 |
| 26 | `P42A_HTTP_PROOF` | `src/lib/__tests__/p42a-http-proof.test.ts` | **5** | 137/137 |
| 27 | `P42B_HTTP_PROOF` | `src/lib/__tests__/p42b-http-proof.test.ts` | **6** | 137/137 |
| 28 | `P42C_HTTP_PROOF` | `src/lib/__tests__/p42c-http-proof.test.ts` | **6** | 137/137 |
| 29 | `P43_HTTP_PROOF` | `src/lib/__tests__/p43-http-proof.test.ts` | **7** | 137/137 |
| 30 | `P43BIS_HTTP_PROOF` | `src/lib/__tests__/p43bis-http-proof.test.ts` | **6** | 137/137 |
| 31 | `P44_HTTP_PROOF` | `src/lib/__tests__/p44-http-proof.test.ts` | **6** | 137/137 |
| 32 | `P51_HTTP_PROOF` | `src/lib/__tests__/p51-http-proof.test.ts` | **10** | 137/137 |
| 33 | `P52_HTTP_PROOF` | `src/lib/__tests__/p52-http-proof.test.ts` | **6** | 137/137 |
| 34 | `P53_HTTP_PROOF` | `src/lib/__tests__/p53-http-proof.test.ts` | **5** | 137/137 |
| 35 | `P62BIS_HTTP_PROOF` | `src/lib/__tests__/p62bis-http-proof.test.ts` | **6** | 137/137 |
| 36 | `P71_HTTP_PROOF` | `src/lib/__tests__/p71-stock-in-proof.test.ts` | **5** | 137/137 |
| 37 | `P72_HTTP_PROOF` | `src/lib/__tests__/p72-http-proof.test.ts` | **6** | 137/137 |
| 38 | `P73_HTTP_PROOF` | `src/lib/__tests__/p73-tactile-width.test.ts` | **8** | 137/137 |
| 39 | `P75_HTTP_PROOF` | `src/lib/__tests__/p75-local-surface.test.ts` | **10** | 137/137 |
| 40 | `P83_HTTP_PROOF` | `tests/p83-action-manifest-http.test.ts` | **6** | 137/137 |
| 41 | `P84_HTTP_PROOF` | `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` | **6** | 137/137 |
| 42 | `P61_RECETTE_HTTP` | `tests/p61-recette-http.test.ts` | **3** | 137/137 |

**Les 4 décalages d'horloge** (`P8.2`) — même fichier
(`src/lib/__tests__/batch-scenario-proof.test.ts`), décalage de l'horloge du
runner : **0 j** → **8** tests · **1 j** → **8** · **45 j** → **8** ·
**400 j** → **8** ; `db:verify` **137/137** après **chacune**.

**Total de la campagne** : **46** itérations (42 + 4) · **46** vertes ·
**0** rouge · `db:verify` non conforme : **0**.

**Les deux preuves de recette, jouées sur le dossier `tests/` complet**
(compatibles avec les chiffres du dossier amont) :

| Commande | Résultat mesuré |
| :--- | :--- |
| `P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts` | **28** verts / **6** ignorés (**34**) |
| `P83_HTTP_PROOF=1 npx vitest run --config tests/vitest.config.ts` | **31** verts / **3** ignorés (**34**) |

> **Pourquoi 34 et non 9** : le dossier `tests/` contient **3** fichiers de
> test — `p61-recette-http.test.ts`, `p83-action-manifest-http.test.ts` et
> `quality-code.test.ts` (**25** tests, non opt-in). D'où 3 + 25 = **28** et
> 6 + 25 = **31**.

### 6.4 La base de données

| Commande | Résultat attendu | Relevé `P9.1` |
| :--- | :--- | :--- |
| `npm run db:verify` | **137 / 137** | **137 / 137** |

> **Deux compteurs suivent le contenu de `docs/**`** — les **commandes** et les
> **liens** vérifiés par `quality:docs` (**369** et **101** ci-dessus) : ils
> sont **re-mesurés** à chaque modification de `docs/**`. Les valeurs
> consignées ici sont celles de la passe du **12/12/2026** (sous-lot `P9.1`,
> **après** la création du présent document) ; en `P9.7`, l'écart constaté
> doit être **attribuable** à la seule mise à jour documentaire de la phase 9.

### 6.5 La campagne

| Élément | Attendu | Relevé `P9.1` |
| :--- | :--- | :--- |
| Runner | [`scripts/replay-proofs.sh`](../scripts/replay-proofs.sh) — **versionné**, paramétrable, restaurant la base | conforme |
| Itérations | **46** | **46** |
| Vertes / rouges | **46** / **0** | **46** / **0** |
| `db:verify` après chaque itération | **137/137** à chaque fois | **137/137** à chaque fois |
| Durée | ≈ **10 min** | **9 min 49 s** |
| Base restaurée en fin de campagne | oui | oui — reset + seed + serveur redémarré (**HTTP 200**) |

### 6.6 Les **2** réserves de terrain — la **dépendance** à consigner

| Réserve | Ce qu'elle exige | Automatisable ? | Conséquence pour la migration |
| :--- | :--- | :--- | :--- |
| **`AC-01`** — geste humain | Chronométrer **3** ventes complètes (scan physique, saisie, terminal MoMo, impression), total **< 30 000 ms**, sur un poste de caisse réel ([RECETTE_TERRAIN.md](RECETTE_TERRAIN.md)) | **NON** | **À relever sur la pile actuelle**, **puis** à rejouer sur la pile cible |
| **`AC-13`** — poste Android réel | Installer la PWA, vérifier le **lancement hors-ligne** (catalogue, clients, ventes), la **coupure brutale** (`FCT-902`, `NFR-02`) et mesurer les **60 FPS** (`NFR-01`, `CTX-08`) | **NON** | **À relever sur la pile actuelle**, **puis** à rejouer sur la pile cible |

> **Dépendance à consigner dans le CDC amendé** : ces **deux** réserves
> constituent la **base de comparaison** de la campagne en boutique. Une
> migration de pile **pendant** leur relevé **invaliderait** la mesure (le
> relevé porterait sur une pile abandonnée). Séquence imposée :
> **relever** → **migrer** → **rejouer**.

### 6.7 Les autres commandes de la revalidation

| Commande | Résultat attendu | Relevé `P9.1` |
| :--- | :--- | :--- |
| `npx tsc --noEmit` | **0** erreur | **0** erreur (**5,95 s**) |
| `npm run lint` | **0** erreur, **0** avertissement | **0** / **0** (**1 min 10,80 s**) |
| `npm run build` | succès — **24** pages statiques, **25** entrées de route, middleware **39,1 kB** | succès — **24** pages statiques, **25** entrées de route, middleware **39,1 kB** (**50,28 s** puis **47,90 s**) |
| `npx prisma validate` | schéma valide | valide |
| `npm run quality:all` | exit `0** | exit `0** |

---

## 7. Le **projet** d'amendement CDC `v2.30`

> **Ce n'est pas l'amendement** : c'est le **projet**. Le texte complet,
> applicable, est dans `.opencode/p91-cdc-v230-draft.md` (dépôt de
> l'architecte). Il est **ratifié par l'utilisateur** au sous-lot `P9.2`
> (architecte) ; `p1-socle` **ne l'applique pas**.

### 7.1 Ce que l'amendement change

| # | Élément | Avant (CDC `v2.29`) | Après (CDC `v2.30` — **appliqué et ratifié le 18/12/2026**) |
| :--- | :--- | :--- | :--- |
| 1 | **§ 4 — pile imposée** (tableau, ligne **227**) | `| Framework | **Next.js 14+** (App Router, Server Actions) |` | `| Framework | **Next.js 16.4.6** (App Router, Server Actions) + **React 19** |` |
| 2 | **§ 17 — contrainte absolue n° 2** (ligne **1815**) | « Stack imposée : Next.js 14 App Router, … » | « Stack imposée : Next.js 16.4.6 App Router (React 19), … » |
| 3 | **§ 4.1 — garde-fou n° 8** (ligne **260**) | « **Build webpack** (pas de Turbopack) pour la génération du Service Worker » |Complété : le build **reste** en webpack via le drapeau explicite `--webpack`, **sur `next@16`** |
| 4 | **Historique des révisions** (après la ligne **54**) | dernière ligne `| **2.29** | 12/12/2026 | … |` | **nouvelle** ligne `| **2.30** | 18/12/2026 | **Migration de la pile imposée — `next@16.4.6` + React 19** | … |` |
| 5 | **Version en tête** (lignes **1** et **11**) | `VERSION 2.29` · `| **Version** | **2.29** … |` | `VERSION 2.30` · `| **Version** | **2.30** … |` |

### 7.2 Les **conséquences normatives** à écrire

1. **API de requête asynchrone** — `params`, `searchParams`, `cookies()`,
   `headers()` sont **asynchrones** ; la correction est **obligatoire** à la
   compilation.
2. **`middleware` conservé, `proxy` écarté** — le projet conserve
   `src/middleware.ts` en runtime **`edge`** : la **contrainte d'imports**
   (« ni Prisma, ni `bcryptjs`, ni la configuration Auth.js ») est
   **préservée** ; le renommage en `proxy` (runtime `nodejs` **non
   configurable**) est **écarté**, et **consigné**.
3. **Dépréciations React 19** — `forwardRef` et `<Context.Provider>` sont
   **supportés** : leur traitement est une **dette**, pas un blocage ; le seul
   changement de **comportement** est celui de `startTransition(async …)`, qui
   doit être **re-mesuré**.
4. **Serwist** — le pipeline PWA est **inchangé** : `@serwist/next` +
   `injectManifest` au build, `swDest: "public/sw.js"`, `swUrl: "/sw.js"`.

### 7.3 Ce que l'amendement **ne** change pas

- **aucun** changement de schéma Prisma (`prisma/schema.prisma` reste
  **v2.14**, `AuditLog` reste append-only) ;
- **aucune** exigence nouvelle (`SEC-01`, `NFR-01`, `NFR-05` sont **invoquées**,
  pas modifiées) ;
- **aucun** compteur global modifié — **133** exigences · **16** `AC` ;
- **aucun** changement de comportement métier (`RG-001` → `RG-030` intacts) ;
- **aucun** changement de format de reçu (§ 13.1), de schéma de seed (§ 14) ni
  de matrice de couverture (§ 16.9) ;
- **aucune** modification du **bloc de signature § 7** de [SIGNOFF.md](SIGNOFF.md).

> **Amendement suivant — `v2.31` (`P9.2 bis`, 18/12/2026)** : le CDC est devenu
> en **`v2.31`** — corrections **documentation seule** de **10** anomalies
> **préexistantes** (compteurs périmés, doublon de critère, versions de schéma,
> feuille de route « PHASES 1 → 9 », numérotation des sections 14 et 16, version
> de fichier dans l'annexe, en-tête de l'historique). **Ni exigence nouvelle, ni
> compteur modifié** : les **133** exigences, les **16** critères et le schéma
> (§ 12, Prisma **v2.14**, `AuditLog` append-only) sont **inchangés**. La
> **pile imposée** reste `next@16.4.6` + React 19 (§ 4) : rien de ce que décrit
> ce § 7 n'est modifié.
>
> **Version courante du CDC — `v2.38`** : le CDC est désormais en **`v2.38`**
> (« Exports, impressions et imports pour toutes les données de l'application »,
> **9** exigences nouvelles `FCT-120` · `FCT-311` · `FCT-312` · `FCT-510` ·
> `FCT-511` · `FCT-604` · `FCT-707` · `FCT-806` · `FCT-807`, compteur **149**
> exigences — **appliqué et ratifié le 27/12/2026**) ; l'amendement précédent `v2.37`
> (« Import / export CSV du catalogue produit », **2** exigences nouvelles
> `FCT-508` · `FCT-509`, compteur **140** exigences — **appliqué et ratifié le
> 27/12/2026**) ; l'amendement précédent `v2.36`
> (« Le seed n'amorce aucun produit — le catalogue est saisi par le gérant »,
> § 14.1 · § 14.5 · § 14.8 · § 14.9 · § 16 — **appliqué et ratifié le
> 27/12/2026**) : **documentation seule** —
> **aucune** exigence créée, modifiée ou supprimée, **aucun** compteur modifié
> (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé ; l'amendement
> précédent `v2.35` (« Seed d'amorçage allégé — ni tiers, ni comptes superflus »,
> § 14.1 · § 14.2 · § 14.6 · § 14.8 · § 14.9 · § 14.10 · § 16 — **appliqué et
> ratifié le 26/12/2026**) : **documentation seule** — **aucune** exigence
> créée, modifiée ou supprimée, **aucun** compteur modifié (**138** exigences ·
> **16** `AC`), Prisma **v2.15** inchangé ; l'amendement
> précédent `v2.34` (« Déploiement en ligne (Vercel) — le build génère le
> client Prisma », § 4.1
> n° 8 — **appliqué et ratifié le 26/12/2026**) : **documentation seule** —
> **aucune** exigence créée, modifiée ou supprimée, **aucun** compteur modifié
> (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé ; l'amendement
> précédent `v2.33` (« gestion des caisses — postes de travail », § 6.4 ·
> § 12 · § 14.2 · § 14.4 · § 16.9 · § 16.11 — **appliqué et ratifié le
> 25/12/2026**) : **5** exigences **créées** (`FCT-206` → `FCT-210`), **aucune**
> exigence modifiée ou supprimée, **aucun** verdict touché ; le compteur global
> des exigences passe de **133** à **138** (famille `FCT` **68 → 73**) ; la
> **pile imposée** reste `next@16.4.6` + React 19 (§ 4) — l'amendement
> antérieur `v2.32`
> (« design system — claymorphic modernisé », § 4.3 — **appliqué et ratifié le
> 20/12/2026**) était **documentation seule** : **aucune** exigence créée,
> modifiée ou supprimée, **aucun** compteur modifié, **aucun** verdict touché.

### 7.4 Point à valider par l'architecte — **tranché et appliqué**

`MASTER_PROMPT.md` **externalise** le § 17 du CDC et porte lui-même la
mention « Stack imposée : Next.js 14 App Router » (ligne **12**). Le CDC
amendé pointerait donc vers un `MASTER_PROMPT.md` **non aligné**. Ce fichier
est **contractuel** : `p1-socle` **ne le modifie pas**. **Décision prise et
appliquée** : l'option **`O1`** — aligner `MASTER_PROMPT.md` dans le même
mouvement, comme l'impose le **précédent interne du CDC** (ligne **89** :
« Version du CDC portée à **v2.3** ; renvois actualisés dans
`MASTER_PROMPT.md`, `CRITERES_ACCEPTATION.md` **et l'annexe** »). L'alignement
est **appliqué** — les **6** renvois de l'amendement (`MASTER_PROMPT.md`,
`CRITERES_ACCEPTATION.md`, `AGENTS.md`, `PLAN.md` et l'annexe du CDC) ; l'écart
est **clos**, non consigné.

---

## 8. Ordre d'exécution proposé

> **Proposition** — l'exécution est décidée par l'architecte et le chef de
> projet. Les sous-lots `P9.2` → `P9.8` suivent la numérotation du plan
> (`PLAN.md` § 4, phase 9).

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

**Pourquoi cet ordre** : chaque étape **n'ouvre qu'une** variable à la fois, et
l'ordre place les changements **de compilation** (`P9.4`) avant les changements
**de comportement** (`P9.5`), pour que l'attribution d'un écart soit toujours
possible.

---

## 9. Risques et **points de contrôle**

### 9.1 Risques

| # | Risque | Gravité | Signal | Mitigation |
| :--- | :--- | :--- | :--- | :--- |
| `R1` | Un écart de comportement **non attribué** (framework **et** PWA changés ensemble) | **élevée** | campagne verte mais résultat différent | l'arbitrage A (§ 4) **sépare** les deux ; revalidation par étape |
| `R2` | Perte de la **garantie Edge** du middleware (renommage en `proxy`) | **élevée** | import de Prisma / `bcryptjs` dans `src/middleware.ts` | l'arbitrage B (§ 5) **conserve** `middleware` ; la contrainte `src/middleware.ts:130-144` reste **active** |
| `R3` | La **borne de corps** des Server Actions change de sémantique (la 16 l'applique au **corps HTTP brut**,multipart compris) | **moyenne** | preuve `P75` (h) rouge | `P9.4` re-mesure les **12** citations + `P9.7` rejoue `P75` (**10** tests) ; le pire cas légitime mesuré (**43 814** octets) laisse une marge de **5,98×** |
| `R4` | `isPending` reste vrai **plus longtemps** en React 19 | **moyenne** | indicateur d'export figé | `P9.5` re-mesure **explicite** des **3** emplacements |
| `R5` | Les **5** mocks de `next/headers` ne correspondent plus à l'API asynchrone | **moyenne** | tests i18n rouges | `P9.4` — alignement **simultané** des mocks et des appels |
| `R6` | Une **mineure** de `next@16.5.x` (navigation en cache, `use cache` par défaut) entre dans le périmètre par automatisme (`latest`) | **moyenne** | `npm audit` propose `16.5.1` | la cible est **figée** à `16.4.6` (§ 7) ; toute montée doit être **re-cadrée** |
| `R7` | La réserve `AC-13` est **reprise sans base de comparaison** (relevé post-migration seul) | **moyenne** | écart inexpliqué en boutique | relever `AC-01`/`AC-13` **avant** la migration (§ 6.6) |
| `R8` | Une preuve **opt-in** devient **muette** (variable non activée) au lieu de **rouge** | **faible** | campagne verte à vide | le runner **rejoue chaque preuve isolément** et note son **compte de tests** (§ 6.3) — un compte à **0** est un échec |
| `R9` | La **documentation** devient fausse (les **15** documents de `docs/**` décrivent le comportement) | **faible** | `npm run quality:docs` signale une route ou une commande | `quality:docs` est rejoué ; la mise à jour documentaire est **bornée** à `P9.8` |

### 9.2 Points de contrôle (critères de go / no-go)

| # | **GO** si… | **NO-GO** si… |
| :--- | :--- | :--- |
| `G1` | `npx tsc --noEmit` **0** · `npm run lint` **0** · `npm run build` **succès** · `npx prisma validate` **valide** | l'un des quatre échoue |
| `G2` | `npm test` : **1 423** verts, **0** échec, **141** fichiers | un seul test rouge |
| `G3` | les **8** garde-fous à **0** anomalie (`npm run quality:all` exit `0`) | un seul garde-fou non nul |
| `G4` | `npm run db:verify` **137/137** | un contrôle en échec |
| `G5` | campagne « une par une » : **46/46** itérations vertes, `db:verify` **137/137** après **chacune**, compte de tests **identique** à § 6.3 | une seule itération rouge, un `db:verify` < 137, ou un **compte de tests** différent |
| `G6` | `P61_RECETTE_HTTP` **28** verts · `P83_HTTP_PROOF` **31** verts | l'un des deux échoue |
| `G7` | le manifeste d'actions est **inchangé** : **59** Server Actions, inventaire **41** lignes, **55** actions exposées | un compteur bouge sans justification |
| `G8` | la couverture reste complète : **133** exigences, **192** fichiers de preuve | `npm run quality:coverage` signale une anomalie |
| `G9` | `public/sw.js` **présent** après build, précache **limité au shell**, **8** garde-fous Service Worker verts | le Service Worker n'est pas produit ou le précache déborde |
| `G10` | les **2** réserves de terrain sont **rejouées** sur la pile cible | elles ne le sont pas — la migration n'est alors **pas** validée |
| `G11` | `npm audit` ne remonte **plus** d'avis sur `next` ni sur `postcss` (hors développement) | un avis `next`/`postcss` subsiste |

---

## 10. Annexe — relevé de commandes du **12/12/2026**

| Commande | Résultat |
| :--- | :--- |
| `npx tsc --noEmit` | exit `0` — **0** erreur (**5,95 s**) |
| `npm run lint` | exit `0` — **0** erreur, **0** avertissement (**1 min 10,80 s**) |
| `npm run build` | exit `0` — Next.js **14.2.35** · **24** pages statiques · **25** entrées de route · middleware **39,1 kB** (**50,28 s** ; build de restauration **47,90 s**) |
| `npx prisma validate` | schéma **valide** |
| `npm test` × **3** | **1 423** verts / **248** ignorés / **1 671** tests · **141** fichiers · durées Vitest **63,52 / 68,75 / 70,16 s** (médiane **68,75 s**, amplitude **6,64 s**) · horloge **64,15 / 69,42 / 70,84 s** |
| `npm run quality:todos` | **0** occurrence |
| `npm run quality:coverage` | **0** anomalie — **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **192** fichiers de preuve cités/présents |
| `npm run quality:security` | **0** anomalie — **411** modules · **59** Server Actions · **51** sites d'écriture · **46** actions · inventaire **41** lignes · **34** composants clients · **22** modules `"use server"` · **55** actions exposées |
| `npm run quality:a11y` | **0** anomalie — **280** cibles conformes · **22** contrastes mesurés · **5** primitives ≥ **48 px** |
| `npm run quality:code` | **0** anomalie — **610** fichiers parcourus · **7** contrôles |
| `npm run quality:deadcode` | **0** anomalie dans le dépôt de l'agent recette |
| `npm run quality:docs` | **0** anomalie — **5** documents de livraison · **15** documents analysés · **26** routes servies · **24** routes citées · **369** commandes · **678** clés i18n · **57** titres · **101** liens |
| `npm run quality:actions` | exit `0` — manifeste d'actions conforme |
| `npm run quality:all` | exit `0` — les **8** garde-fous enchaînés |
| `npm run db:verify` | **137 / 137** |
| `scripts/replay-proofs.sh` | **46** itérations · **46** vertes · **0** rouge · `db:verify` **137/137** après **chacune** · **9 min 49 s** · base **restaurée** en fin de campagne |
| `npx next build --turbo` | **erreur** : `unknown option '--turbo'` (mesuré sur `next@14.2.35`) — le build Turbopack **n'est pas mesurable** dans ce sous-lot |
| `P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts` | **28** verts / **6** ignorés (**34**) |
| `P83_HTTP_PROOF=1 npx vitest run --config tests/vitest.config.ts` | **31** verts / **3** ignorés (**34**) |

### Sources officielles consultées le **12/12/2026**

| # | Source | URL |
| :--- | :--- | :--- |
| `S1` | Next.js — « How to upgrade to version 16 » (`lastUpdated: 2026-12-04`) | <https://nextjs.org/docs/app/guides/upgrading/version-16> |
| `S2` | Next.js — page de configuration `serverActions` (`lastUpdated: 2026-11-11`) | <https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions> |
| `S3` | Next.js — page de configuration `generateBuildId` (`lastUpdated: 2026-10-01`) | <https://nextjs.org/docs/app/api-reference/config/next-config-js/generateBuildId> |
| `S4` | Serwist — « Getting started » (**webpack**) | <https://serwist.pages.dev/docs/next/getting-started> |
| `S5` | Serwist — « Turbopack » (**route handler**) | <https://serwist.pages.dev/docs/next/turbo> |
