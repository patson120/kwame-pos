# Sous-lot `P7.4` — **Propreté de l'inventaire anti-fraude** (faux positif `upsert`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P7.4` — **4ᵉ lot de la phase 7** (Durcissement métier & ergonomie de terrain)
- **Intitulé** : `downloadOfflineCatalogAction` n'est plus classée « en écriture » — l'`upsert` **technique** est isolé
- **Agent responsable** : `p1-socle` (dépôt **`src/server/settings/**`**, accordé par l'architecte — voir `D1`)
- **Anomalie levée** : `AN-P6.2-2` (`docs/DURCISSEMENT.md` § 7)
- **Exigences concernées** : `SEC-01` · `SEC-04` (+ `FCT-702`, `RG-019` pour la non-régression du service des paramètres)
- **Amendement CDC** : **aucun**.

## 2. Le problème, en termes de boutique

Le garde-fou anti-fraude (`npm run quality:security`) classe une Server Action « **en écriture** » quand sa
**clôture transitive d'appels** contient une opération d'écriture Prisma. Or :

```
src/server/offline/actions.ts#downloadOfflineCatalogAction
  → readOfflineCatalogBatch (src/server/offline/catalog.ts)
    → getShopSettings (src/server/settings/service.ts:58)
      → prisma.shopSettings.upsert(…)   ← écriture
```

`downloadOfflineCatalogAction` est une action **de lecture** — elle **télécharge** le catalogue vers le
poste hors-ligne. Mais elle est **classée « en écriture »**, parce que la **lecture** des paramètres de la
boutique **écrit** au passage : `getShopSettings()` fait un `upsert` qui crée la ligne de paramètres au
premier accès.

**Ce que cela coûte, concrètement** :

- le rapport anti-fraude **compte faux** : une action de lecture est comptée parmi les écritures, et son
  inventaire porte une **justification** (« l'écriture constatée est un `upsert` technique et idempotent »)
  — c'est-à-dire une **exception** écrite à la main pour un faux positif ;
- l'**exhaustivité** du contrôle perd de sa lisibilité : une exception documentée à la main peut être
  oubliée, supprimée, ou mal appliquée ;
- et, sur le fond, **une lecture qui écrit est un défaut** : au premier accès de l'application, la boutique
  est **modifiée** sans trace, sans audit et sans action de l'utilisateur. Ce n'est pas un vol, c'est un
  bootstrap — mais un bootstrap **caché** dans une lecture.

**Le geste métier** : le gérant n'a rien à voir là-dedans. La seule correction utile est de **séparer** ce
qui **écrit** (l'action de configuration de la boutique, déjà tracée `SETTINGS_UPDATE`) de ce qui **lit**
(le catalogue, la page des paramètres, le taux de fidélité).

## 3. Ce que tu dois livrer

### 3.1 La séparation — **la lecture n'écrit plus**

- `getShopSettings()` (`src/server/settings/service.ts`) devient **purement lecteur** : il **lit** la ligne de
  paramètres (`findUnique`) et **n'écrit rien**. Si la ligne **n'existe pas**, il renvoie la **vue par
  défaut** — les valeurs **par défaut du schéma** et du CDC :
  `shopName: "KWAME POS"` · `shopArea: null` · `shopPhone: null` · `loyaltyPointValue: 1000` · `currency: "FCFA"`
  (les mêmes que `prisma/schema.prisma` lignes 398-404 et que le seed `§14`).
- La **création** de la ligne de paramètres revient au **chemin qui écrit** : `updateShopSettings()` — qui est
  déjà une action **sensible**, déjà **tracée** (`SETTINGS_UPDATE`) et déjà écrite dans **une seule
  transaction**. Elle doit donc **créer** la ligne si elle est absente (au lieu d'échouer), en conservant :
  la **validation**, le **diff** des champs réellement modifiés, l'**écriture en transaction unique** et la
  **trace** d'audit.
  - Pour que le **diff** soit exact lors d'une **première** configuration, le calcul des champs modifiés doit
    se faire sur la **ligne brute** (absente ⇒ tous les champs sont « modifiés »), **pas** sur la vue
    par défaut — sinon une boutique neuve qui enregistre les valeurs par défaut n tracerait **aucun**
    changement.
- **Aucun autre comportement ne change** : quand la ligne existe (cas normal — le seed `§14` la crée), les
  valeurs lues sont **identiques** à celles d'aujourd'hui.

### 3.2 La conséquence mesurée — **l'inventaire anti-fraude redevient juste**

- `downloadOfflineCatalogAction` doit être **classée « en lecture seule »** par le garde-fou. Mesure attendue
  de `npm run quality:security` : les compteurs « Server Actions : 59 (**38** en écriture · **21** en lecture
  seule) » (au lieu de 39 / 20).
- La **ligne d'inventaire** correspondante (`docs/DURCISSEMENT.md:121`) doit pouvoir être **simplifiée** :
  plus de justification « `upsert` technique », et le statut passe de **⚠️** (réserve) à l'état conforme.
  **`docs/**` est le dépôt de `p6-recette`** : tu **n'y écris pas** — tu **signales** dans ton rapport la
  formulation exacte à y écrire (ligne 121, la réserve `AN-P6.2-2` de la ligne 224, et les **compteurs** du § 2
  et du § 8), et je le délègue à `p6-recette` juste après ton lot.

### 3.3 La preuve — **nouvelle**, avec des dents

`src/lib/__tests__/p74-settings-readonly.test.ts` (dans le style des preuves du dépôt). Elle couvre :

1. **Statique** : la **clôture d'appels** de `downloadOfflineCatalogAction` ne contient **aucune** opération
   d'écriture Prisma (`create` `createMany` `update` `updateMany` `upsert` `delete` `deleteMany`) — analyse
   **auto-portée** dans le fichier de preuve (parcours du graphe d'imports), **sans** dépendre de
   `scripts/check-security.ts` (dépôt `p6-recette`) ;
2. **Exécution — lecture** : sur une base **sans** ligne de paramètres, `getShopSettings()` renvoie les
   **valeurs par défaut** et **ne crée aucune ligne** (`prisma.shopSettings.count()` inchangé) ;
3. **Exécution — écriture** : `updateShopSettings()` sur cette même base **crée** la ligne avec les valeurs
   saisies, écrit la trace `SETTINGS_UPDATE` et **restaure** l'état antérieur ;
4. **Non-régression** : la page des paramètres (`/admin/settings`) et le **taux de fidélité**
   (`loyaltyPointValue = 1000`) restent conformes ; le seed reste la source de la ligne.

**Dents** : prouve par **mutation contrôlée** que la preuve **échoue** si la lecture redevient écrivante
(`upsert` rétabli dans `getShopSettings`) — mutation **temporaire**, **retirée** après constat, `git status`
vérifié.

## 4. Décisions de l'architecte (`D1` → `D8`) — **imprératives**

- **D1 — Tu n'écris que dans tes dépôts**, et j'te **accorde explicitement** `src/server/settings/**` (dépôt
  non attribué dans `AGENTS.md` § 5) pour ce sous-lot, **borné** à `src/server/settings/service.ts` et, si
  nécessaire, à **un** fichier voisin de `src/server/settings/**`. Tu peux aussi écrire dans
  `src/lib/__tests__/**` (ta preuve). Tu **ne modifies pas** `docs/**` · `scripts/**` · `tests/**` ·
  `locales/**` · `prisma/**` · `package.json` · `src/server/offline/**` · `src/server/audit/**` ·
  `src/app/(admin)/**` · `src/app/(inventory)/**` · `src/app/(pos)/**` : si un contrôle l'exige, tu
  **t'arrêtes** et tu le **signales** (fichier, ligne, correction minimale).
- **D2 — Aucun changement de schéma, aucune migration.** Les valeurs par défaut de la vue par défaut sont
  **ceux du schéma** : ils ne sont pas réécrits ailleurs.
- **D3 — La lecture n'écrit plus, jamais.** Pas de `upsert`, pas de `create` « de confort », pas de
  *lazy-create* déplacé : la lecture est une lecture.
- **D4 — Le chemin qui écrit reste intact** : permission `settings`, validation, diff exact, **une seule**
  transaction, trace `SETTINGS_UPDATE` (`SEC-01`), `changedFields` symétrique (`D10`).
- **D5 — Zéro placeholder, zéro `TODO`, zéro `FIXME`, zéro code mort** (`NFR-05`, `AC-14`) · **zéro** nouvelle
  dépendance · TypeScript **strict** · **aucun** `any`.
- **D6 — Aucun fichier contractuel** (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `PLAN.md`,
  `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`).
- **D7 — Zéro commit, zéro push.**
- **D8 — Rapport en 4 parties** (`AGENTS.md` § 4) : ① tableau de traçabilité (`SEC-01` `SEC-04` `FCT-702` →
  `fichier:ligne` → ce qui est implémenté ou **prouvé**) · ② commandes exécutées et résultats **chiffrés** ·
  ③ écarts et points à valider (gravité + propriétaire — notamment ce qu'il faut écrire dans
  `docs/DURCISSEMENT.md`) · ④ non fait.

## 5. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` · `npm run quality:coverage` · `npm run quality:security` · `npm run quality:a11y` ·
`npm run quality:code` · `npm run quality:deadcode` · `npm run quality:docs` · `npm run quality:all` ·
`npm run db:verify` (**137/137**) · **ta preuve** · les preuves de non-régression : `P51_HTTP_PROOF=1`
(catalogue hors-ligne) · `P52_HTTP_PROOF=1` (synchronisation) · `P53_HTTP_PROOF=1` (indicateur réseau) ·
`P62BIS_HTTP_PROOF=1` · `P71_HTTP_PROOF=1`.

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`) ; après **tout**
> `npm run db:reset`, le redémarrer également. **Attention** : ta preuve **supprime** la ligne de paramètres
> puis la **restaure** — `db:verify` doit rester à **137/137** après elle, et le **seed** doit rester
> conforme (`prisma/seed.ts` n'est pas modifié : si le seed crée la ligne, ta preuve doit la **restaurer à
> l'identique**, y compris `updatedAt`).

## 6. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier contractuel, ni `docs/**`, ni `scripts/**`, ni `prisma/seed.ts`.
- Tu ne touches **ni** à `locales/**`, ni à `src/server/offline/**` (le catalogue hors-ligne n'a pas besoin
  d'être modifié : c'est le **paramètre** qui doit cesser d'écrire).
- Tu ne valides **aucun** `AC-xx` et tu ne modifies aucun verdict.
- Tu ne committes pas.
- Tu ne « corriges » pas les **32** composants clients d'autres dépôts qui importent un module
  `"use server"` : chantier transverse, hors périmètre.
