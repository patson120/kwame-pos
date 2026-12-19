# Sous-lot `P9.4` — **étape 1/4 : le noyau de la couche requête** (`p1-socle`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de `p1-socle`** — première étape du sous-lot `P9.4` (« Migration Next 16 — couche
> requête »). Les étapes **2 → 4** (les pages des agents `p2-stock`, `p3-caisse`, `p4-client`)
> seront déléguées **après** celle-ci, sur leurs propres dépôts. **Une seule passe pour cette
> étape.**

## 1. Rappel du contexte (mesuré, pas supposé)

La dépendance est montée (`P9.3` ✅) : **`next@16.4.6`** + **React 19.3.1**. L'**état de départ**
est mesuré :

| Constat | Valeur |
| :--- | :--- |
| `npx tsc --noEmit` | **6** erreurs / **5** fichiers |
| `npm run lint` | **37** erreurs (dont **28** dépréciations React 19) |
| `npm run build` / `next build --webpack` | exit **1**, **6** erreurs TS ; `public/sw.js` produit (**43 004 o**) |
| `npm test` | **1 423** verts / **0** échec |

**Les 6 erreurs de type** se répartissent ainsi :

| # | Fichier | Erreur | Lot |
| :--- | :--- | :--- | :--- |
| 1 | `src/app/layout.tsx:217` | `Property 'get' does not exist on type 'Promise<ReadonlyHeaders>'` | **`P9.4`** (étape 1) |
| 2 | `src/i18n/active-locale.ts:48` | `Property 'get' does not exist on type 'Promise<ReadonlyRequestCookies>'` | **`P9.4`** (étape 1) |
| 3 | `src/lib/locale-cookie.ts:38` | idem (`get`) | **`P9.4`** (étape 1) |
| 4 | `src/lib/locale-cookie.ts:48` | `Property 'set' does not exist on type 'Promise<ReadonlyRequestCookies>'` | **`P9.4`** (étape 1) |
| 5 | `src/server/auth/session-locale.ts:45` | `Promise<ReadonlyHeaders>` non assignable à `Record<string, string> \| Headers` | **`P9.4`** (étape 1) |
| 6 | `src/components/pos/cart-line-item.tsx:269` | `RefObject<HTMLButtonElement \| null>` vs `RefObject<HTMLElement>` | **`P9.5`** (types React 19 — **hors de ce lot**) |

## 2. Ce que tu dois faire

### 2.1 La migration de l'API de requête (`next@16`)

En `next@16`, `cookies()`, `headers()` et `draftMode()` de `next/headers` sont **asynchrones**
(la compatibilité synchrone de la 15 est retirée) et `params`/`searchParams` sont des
**Promesses**. Règle normative du CDC `v2.30` § 4.2, **Règle 1** : « l'accès synchrone est un
**défaut de compilation**, jamais un comportement toléré ».

**Fichiers à corriger (dépôt `p1-socle`)** :

| Fichier | Action |
| :--- | :--- |
| `src/lib/locale-cookie.ts` | `cookies()` → `await cookies()` (`.get` **et** `.set`) ; les fonctions exportées deviennent **asynchrones** |
| `src/i18n/active-locale.ts` | idem (`cookies().get`) ; `resolveActiveLocale` devient **asynchrone** |
| `src/server/auth/session-locale.ts` | `headers()` → `await headers()` ; le fournisseur de locale de session devient **asynchrone** |
| `src/app/layout.tsx` | `headers().get(SHELL_SCOPE_HEADER)` → `await` (dépôt de l'architecte — **accord donné** pour ce fichier dans ce lot) |
| `src/i18n/request.ts` | appelant de `resolveActiveLocale` → **`await`** |
| `src/i18n/actions.ts` | appelant de `writeLocaleCookie` → **`await`** |
| `src/server/auth/config.ts` | câblage du fournisseur de locale de session → adaptation à la nouvelle signature **asynchrone** |
| `src/i18n/session-locale.ts` | le commentaire (`:41`) décrit un appel **synchrone** : **recale** le commentaire sur le comportement réel |

**Contrainte de compilation** : toute fonction dont la signature change (sync → async) doit
propager l'`await` **à tous ses appelants** dans le dépôt — y compris **hors** de ton dépôt
(déposits `p3-caisse`, `p4-client`, `p5-offline`) : **tu ne les modifieras pas** (ils sont
traités aux étapes 2 → 4), mais **tu dois les identifier précisément** et **les lister** dans
ton rapport (fichier:ligne) pour que l'architecte les délègue. Les appelants déjà relevés :
`src/server/sales/receipt.ts:4` · `src/server/customers/debt-refund-receipt.ts:3` ·
`src/server/offline/actions.ts:3` (tous : `resolveActiveLocale`).

**Les 3 pages de ton dépôt** : `src/app/(auth)/login/page.tsx` ·
`src/app/(auth)/switch-cashier/page.tsx` · `src/app/admin/roles/page.tsx` → `searchParams`
devient une **Promesse** : **`await`**-la (les pages sont déjà `async`).

### 2.2 Les **5** mocks de `next/headers` (tests)

`src/lib/__tests__/i18n-action.test.ts:21` · `i18n.test.ts:30` · `p38b-receipt-service.test.ts:107`
· `p41bis-service.test.ts:103` · `p42a-service.test.ts:63` — les implémentations mockées de
`cookies()`/`headers()` doivent désormais **renvoyer une Promesse** (`async () => …`), sinon
les tests simulent une API qui n'existe plus. **Aligne les mocks sur le comportement réel de
`next@16`**, sans affaiblir aucune assertion.

### 2.3 `next.config.mjs` — l'option supprimée + la racine de tracing

- **Supprime** le bloc `eslint: { ignoreDuringBuilds: true }` (lignes **263**-**265**) :
  `next lint` est **retiré** en 16 et la clé produit désormais 2 avertissements
  (« Unrecognized key(s) in object: 'eslint' »). Le lint du projet reste exécuté par
  `npm run lint` (`eslint .`) — **le contrôle ne perd rien**, il change de chemin.
- **Ajoute** `outputFileTracingRoot` pointant sur la **racine du dépôt** : Next 16 ignore le
  `package-lock.json` **parent** (`/home/patson/package-lock.json`) et signale
  « *Next.js ignored package-lock.json … it is outside the current Git repository* » — sans
  cela, le **traçage des fichiers** en production peut être faux. Vérifie la valeur attendue
  (`import.meta.dirname` ou `process.cwd()`) et **justifie** ton choix.
- **Conserve** `experimental.serverActions.bodySizeLimit` (**256 Kio**) et `generateBuildId` :
  ils sont **présents en 16** (le build affiche encore l'experimentation `serverActions`).
  **Vérifie** que `generateBuildId` produit toujours un `buildId` (le cache du Service Worker
  en dépend — garde-fou CDC § 4.1 n° 5) : mesure la valeur **avant** et **après** migration.
- **Re-mesure** les commentaires qui décrivent le comportement de `next@14.2.35` dans ce
  fichier (lignes **83**, **207**, **213** et suivantes) : le texte doit décrire le
  comportement **réellement mesuré** sous `next@16.4.6` (notamment : le traitement du corps
  par le framework et le statut d'erreur). **Mesure**, ne devine pas.

### 2.4 `tsconfig.json` — la mutation de Next 16

`next build` **réécrit** `tsconfig.json` : `"jsx": "preserve"` → `"jsx": "react-jsx"`
(qualifié de *mandatory* par Next 16) et `include` += `".next/dev/types/**/*.ts"`.
**Décision de l'architecte** : **accepter** cette mutation (le runtime automatique est le
comportement attendu de la 16). ➜ **applique-la toi-même** au fichier (une seule fois, à la
main) et **vérifie** que le build ne la modifie plus (diff nul après build).

### 2.5 La **re-mesure** des renvois de version (ton dépôt)

**22** mentions de `14.2.35` et **12** citations de `node_modules/next` (chemins + numéros de
ligne **internes** à Next) existent dans le dépôt. Elles décrivent le **comportement observé**
sous `next@14.2.35` — **elles deviennent fausses** sous `next@16.4.6`.

| Fichier | Contenu | Ce que tu dois faire |
| :--- | :--- | :--- |
| `src/lib/access-protocol.ts` (`:34`, `:162`, `:213`, `:216`, `:218`, `:221`, `:272`, `:294`) | comportement du framework (bornes de corps, comparaison de taille, statut d'erreur) + citations de chemins internes | **re-mesure** sous `next@16.4.6` et **réécris** le commentaire avec les **valeurs mesurées** ; les chemins/numéros de ligne internes de Next **16** doivent être **relevés** (ils ont changé) |
| `src/middleware.ts` (`:62`, `:64`, `:78`, `:184`, `:207`, `:299`) | idem | idem — **dépôt `p1-socle`**, mais l'**accord de l'architecte** est requis pour la **garantie** de la borne de réception (`P7.5`) : **elle est ton dépôt**, tu peux y écrire |
| `src/lib/__tests__/p75-local-surface.test.ts` · `p75-surface-contract.test.ts` · `middleware-protocol.test.ts` | les assertions citent `next@14.2.35` | **re-measure** : si le comportement a changé, **ajuste les assertions** (elles sont des **preuves**, pas des textes) ; si le comportement est **inchangé**, **dis-le** et actualise seulement la mention de version |

⚠️ **Règle absolue** : si une **preuve** (test) change de verdict sous `next@16.4.6`, c'est un
**fait** à remonter — tu **ne** l'**assouplis** pas pour faire passer le test. Si une preuve
devient **faux** (elle l'était déjà : e.g. une borne qui n'existe plus), tu le **signales** et tu
**laisses** le test en échec, avec le motif.

### 2.6 ⚠️ La garantie **Edge** du middleware (`E-P93-6`) — **à instruire en priorité**

Le build (variante webpack) émet **2 avertissements** :

```
./node_modules/jose/dist/webapi/lib/deflate.js
A Node.js API is used (CompressionStream at line: 32) which is not supported in the Edge Runtime.
Import trace for requested module:
./node_modules/jose/dist/webapi/lib/deflate.js → …/jwe_decrypt.js → …/jwt/decrypt.js
→ ./node_modules/@auth/core/jwt.js → ./node_modules/next-auth/jwt.js → ./src/server/auth/session-token.ts
```

Or `src/middleware.ts:18` importe `readSessionClaims` depuis
`src/server/auth/session-token.ts`, qui importe `getToken` de `next-auth/jwt`. **La garantie
Edge du middleware (`SEC-01`, `SEC-05`, arbitrage B du cadrage `P9.1`) est en jeu** : si le
déchiffrement de session (`JWE`) échoue en runtime Edge, **toutes les routes protégées sont
inaccessible** — un défaut **silencieux** (le middleware ne plante pas, il laisse passer ou
refuse tout).

**Ta mission, dans l'ordre** :
1. **Mesurer** : le déchiffrement de session fonctionne-t-il **encore** en runtime `edge` sous
   `next@16.4.6` ? (le middleware lit la session sur **chaque** requête protégée) ;
2. **Vérifier** si l'avertissement existait **déjà** sous `next@14.2.35` (l'arbre
   `jose` n'a pas changé : c'est la **versions de `next`** qui change le traitement Edge) ;
3. Si le déchiffrement **échoue** : **ne change pas** le format de session (changement de
   sécurité) — **rapporte** le fait, propose **2 options** chiffrées (ex. : forbids de
   compression côté `next-auth`, ou lecture de session via une API Edge-compatible) et
   **attends** la décision de l'architecte ;
4. Dans tous les cas : **laisse le code de session intact** si le déchiffrement fonctionne.

### 2.7 La ré-écriture des **22** mentions de `14.2.35` — où ?

| Emplacement | Dépôt | Action |
| :--- | :--- | :--- |
| `src/lib/access-protocol.ts` | `p1-socle` | **tu écris** |
| `src/middleware.ts` | `p1-socle` | **tu écris** |
| `src/lib/__tests__/*.test.ts` | `p1-socle` | **tu écris** |
| `next.config.mjs` | **architecte** | **tu écris** (accord donné pour ce fichier dans ce lot) |

## 3. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier des dépôts `p2-stock`, `p3-caisse`, `p4-client`, `p5-offline`
  (étapes **2 → 4** de ce lot) — **tu les.listes**, tu ne les touches pas. Exception : aucune.
- Tu ne touches **pas** à `src/components/pos/cart-line-item.tsx` (erreur React 19 → **`P9.5`**).
- Tu ne touches **pas** aux **28** dépréciations React 19 (`forwardRef`, `ElementRef`) →
  **`P9.5`**.
- Tu ne modifies **pas** `package.json` / `package-lock.json` (lot `P9.3` ✅).
- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`).
- Tu ne committes pas, tu ne pousses pas.
- Tu ne «.améliores » rien : **aucune** refonte, **aucun** commentaire non lié, **aucun**
  changement de comportement métier.

## 4. Dépôts — accord demandé

| Dépôt | Titulaire | Accord demandé |
| :--- | :--- | :--- |
| `src/app/layout.tsx` | non attribué (`AGENTS.md` § 5) | **accordé** pour `P9.4` étape 1 — **uniquement** la migration de `headers()` |
| `next.config.mjs` | non attribué | **accordé** pour `P9.4` étape 1 — **uniquement** : suppression du bloc `eslint`, ajout de `outputFileTracingRoot`, re-mesure des commentaires de version |
| `tsconfig.json` | non attribué | **accordé** pour `P9.4` étape 1 — **uniquement** la mutation Next 16 (`jsx` → `react-jsx`, `include` += `.next/dev/types`) |

## 5. Critères de sortie (mesurés, et c'est tout)

| Contrôle | Attendu à la fin de l'étape 1 |
| :--- | :--- |
| `npx tsc --noEmit` | **1** erreur — **uniquement** `src/components/pos/cart-line-item.tsx:269` (React 19, `P9.5`) |
| `npm run lint` | **0** erreur hors `no-deprecated` React 19 (≤ **28**) — les 9 autres (`no-unsafe-*`, `no-unnecessary-condition`) doivent être **résolues** |
| `npm run build` | **rouge sur la seule** erreur React 19 (`P9.5`) — `public/sw.js` **produit** |
| `npm test` | **1 423** verts / **0** échec |
| `npm run quality:all` | **exit 0** (8 garde-fous) |
| `npm run db:verify` | **137/137** |
| `npx prisma validate` | valide |

## 6. Ce que je veux lire dans ton rapport (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : chaque exigence (`NFR-01` `NFR-05` `SEC-01` `SEC-05` `I18N-01`…`I18N-04`) →
   `fichier:ligne` → ce qui est fait ; **plus** la liste des **appelants hors dépôt** à traiter
   aux étapes 2 → 4 (`fichier:ligne`).
2. **Commandes et résultats chiffrés** : les **7** contrôles du § 5 ; le **décompte** des
   erreurs de type avant/après ; le **résultat de la vérification Edge** (§ 2.6) ; la
   **re-mesure** des renvois de version (avant/après, avec les **valeurs mesurées** sous
   `next@16.4.6`).
3. **Écarts et points à valider** : en particulier, toute **preuve** dont le verdict change,
   et les **2 options** chiffrées si le déchiffrement de session échoue en Edge.
4. **Non fait** : ce qui reste et pourquoi (rattaché à `P9.5`, `P9.6`, `P9.8` ou aux étapes
   2 → 4).

**Note de méthode** : le CDC `v2.30` § 4.2 **Règle 1** est normative — mais le code livré
reste sous le CDC `v2.31` : **aucune** modification de `CAHIER_DES_CHARGES.md` (et des autres
fichiers contractuels) n'est de ton ressort. Si l'application de la règle révèle une
divergence avec le CDC, **signale-la** dans ton rapport.
