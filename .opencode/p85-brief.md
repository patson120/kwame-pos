# Sous-lot `P8.5` — **Dossier de décision « migration `next` 16.x »**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **5ᵉ et dernier lot de la phase 8** (« Fiabilisation & closure »), ouverte le 03/12/2026.

## 1. Identité du sous-lot

- **ID** : `P8.5` — 5ᵉ et dernier lot de la phase 8
- **Intitulé** : **décider** (ou **ne pas décider** maintenant) la migration de la pile `next` —
  `next@14.2.35` → **`16.4.6`** ou **`16.5.0`**
- **Agents** : `architecte` (arbitrage, dossier) **+** `p6-recette` (mesures, dossier de livraison)
- **Risque traité** : `Q-03` (risque résiduel `next@14.2.35` — **2 vulnérabilités** runtime assumées)
- **Exigences concernées** : `SEC-01` `NFR-01` (et § 2 du CDC — la pile **imposée**)
- **Dépendances** : `P8.3` ✅
- **Interdit absolu** : **aucune** migration **exécutée**, **aucun** changement de dépendance,
  **aucune** modification de code applicatif. Le livrable est un **dossier de décision**.

## 2. Le fait, en termes de boutique

Le projet est sur **`next@14.2.35`**. Cette version porte **2 vulnérabilités** runtime
(`npm audit` : `next` **critique**, `postcss` **haute** ; les deux autres — `cross-spawn` critique et
`minimatch` faible — sont des dépendances de **développement**). La surface a été **bornée** en
`P7.5` (traitement **256 Kio**, réception **1 Mio**, refus de méthode `405`) : le risque est
**réduit, non supprimé**.

Mais la pile imposée par le **CDC § 2** est `next@14` + **React 18**. Passer à `next@16` suppose
**React 19** — donc une **divergence du cahier des charges**, qui doit être **ratifiée** comme
tout amendement, et surtout une **revalidation complète** : le projet a livré **48 sous-lots**,
**~190 fichiers de preuve**, **8 garde-fous** automatisés, et une campagne de recette de **40
preuves HTTP**. Une migration de pile rejoue **tout**.

La question n'est donc pas « la migration est-elle souhaitable ? » (elle l'est sans doute à terme),
mais « **quand, à quelles conditions, et par qui** ? ».

## 3. Ce que tu dois livrer

### 3.1 L'**état des lieux** — mesuré, pas supposé

1. **Ce qui casse, concrètement**, pour chaque brique de la pile :
   - **`next` 14 → 16** : ce qui est **supprimé** / **déprécié** / **cassé** (Async Request API,
     `cookies()` / `headers()` / `draftMode()` becoming async, middleware, `next.config`,
     `experimental`, `serverActions.bodySizeLimit` — **borné en `P7.5`**, image config,
     `next/font`, Turbopack) ;
   - **`react` 18 → 19** : ce qui change pour le code du dépôt (`use` form, `ref` as prop,
     `forwardRef`, `ReactDOM.render`, hydration, `next/link` `legacyBehavior`, etc.) ;
   - **`next-intl` 4.15.1** : compatibilité `next` 16 / `react` 19 (les versions publiées
     supportent-elles `next@16` ? quelle version ?) ;
   - **`next-auth` 5.0.0-beta.32** : compatibilité `next` 16 / `react` 19 (la bêta **32** est-elle
     compatible ? y a-t-il une bêta plus récente ?) ;
   - **`@serwist/next` 9.5.15** : compatibilité `next` 16 (le plugin Serwist, l'injection du
     Service Worker, `injectManifest`, le precache, `buildId`) ;
   - **`prisma` 5.22 / `@prisma/client` 5.22** : sans effet ;
   - **`vitest` 4 / `eslint` 9 / `typescript` 5.7** : sans effet attendu.
   ➜ **Source** : documentation officielle (notices de version `next` 16.x, guides de migration
   `next-intl`, `next-auth`, Serwist) via `webfetch`, **plus** la lecture du **code du dépôt** pour
   les points de contact réels. Chaque affirmation doit être **sourcée** (URL + date de
   consultation) **ou** **mesurée** sur le dépôt.

2. **Le coût de revalidation — mesuré dans ce dépôt** :
   - combien de **fichiers de preuve** doivent être rejoués (mesure : `npm run quality:coverage`
     → nombre de fichiers de preuve cités ; inventaire des preuves **opt-in** — combien
     d'environnements `*_PROOF=1` existent) ;
   - combien de **temps** la campagne a pris (les journaux `.opencode/proof-campaign-*.log`
     existent — donne un ordre de grandeur **honnête**, en signalant que la machine et la
     campagne varient) ;
   - ce qui est **automatisé** (les **8** garde-fous, `npm test`, `db:verify`, la campagne de
     **40** preuves) et ce qui ne l'est **pas** (les **2** réserves de terrain : geste humain et
     PWA sur Android) ;
   - le **coût caché** : les **48** sous-lots ne sont pas seulement des tests, ce sont des
     **décisions** documentées (arbitrages CDC, réserves, dossiers de recette) — combien de
     **documents** et de **décisions** sont concernés.

### 3.2 L'**arbitrage** `16.4.6` vs `16.5.0`

Pour chaque version : date de publication, contenu de la **fiche de version** (ce qui est corrigé /
ajouté par rapport à l'autre), **vulnérabilités connues** et leur **statut**, et
**compatibilité** avec `next-intl` / `next-auth` / Serwist / React 19 (une version peut être plus
récente **et** moins compatible : c'est souvent le vrai arbitrage).

### 3.3 Le **coût du statu quo** — honnêtement

Ce que la non-migration coûte **concrètement** : les **2** vulnérabilités runtime, ce que
`npm audit` dit **exactement** (la **spécificité** de chaque avis, et si elle est **atteignable**
dans le contexte d'usage du projet : POS en **réseau local**, autohébergé), et le fait que le projet
**s'appuie sur une pile de 2023** — ce qui a un coût de **maintenance** (les correctifs de
sécurité ne sont plus disponibles).

### 3.4 La **recommandation** — argumentée, avec ses **conditions**

- **Recommander** une issue, et dire **pourquoi l'autre est moins bonne**. Issues possibles :
  **(A)** migration **immédiate** · **(B)** migration **planifiée** (phase dédiée, après le
  sign-off, avec une campagne de revalidation dédiée et un budget) · **(C)** **statu quo** assumé
  (le risque résiduel est **borné** par `P7.5` et le CDC est **satisfait**).
- La recommandation doit être **exécutable** : si (B), dire **quand**, **qui**, **avec quoi**
  (campagne de revalidation, critères de **go/no-go**, et la place du **sign-off** humain).
- ➜ **Rappeler explicitement** : le CDC § 2 impose `next@14` + React 18 : une migration est une
  **divergence contractuelle** qui exige un **amendement CDC ratifié** (v2.30) — et le dossier
  **ne l'exécute pas**.

### 3.5 Le **livrable**

Un document **`docs/MIGRATION_NEXT_16.md`** (dépôt `p6-recette`) :
- résumé exécutif (**1 paragraphe**, lisible par un chef de projet) ;
- l'**état des lieux** sourcé et mesuré (§ 3.1) ;
- l'**arbitrage** des deux versions (§ 3.2) ;
- le **coût du statu quo** (§ 3.3) ;
- la **recommandation** et ses **conditions** (§ 3.4) ;
- le **plan de migration** **proposé** (si (B)) : périmètre, étapes, points de contrôle, critères
  de **go/no-go**, **ce qui serait à re-valider** — **sans exécuter quoi que ce soit** ;
- la **liste des questions ouvertes** pour le chef de projet (décision humaine).

Les documents de livraison (`docs/SIGNOFF.md`, `docs/RECETTE.md`, `docs/DURCISSEMENT.md`,
`docs/QUALITE.md`) sont **re-calés** : le risque résiduel `next@14.2.35` passe de « **exposition
ouverte** » à « **exposition bornée, décision de migration en attente** », avec le renvoi vers le
dossier. **Aucun verdict** des **16 `AC`** ni des **133 exigences** n'est modifié ; le **bloc de
signature § 7** de `docs/SIGNOFF.md` reste **INTACT**.

## 4. Ce que tu ne fais pas

- Tu **n'exécutes aucune** migration : pas de `npm install next@16`, pas de modification de
  `package.json` / `package-lock.json`, pas de modification de code applicatif, pas de tentative
  « à blanc » dans une branche.
- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`,
  `TEMPLATE_RECU.md`) : l'amendement éventuel (`v2.30`) est **préparé par l'architecte** et
  **ratifié par le chef de projet**, **après** sa lecture du dossier.
- Tu ne modifies **aucun** fichier de `src/**`, `prisma/**`, `locales/**`, `scripts/**`.
- Tu ne modifies que `docs/**`.
- Tu ne committes pas, tu ne pousses pas.

## 5. Contrôles à exécuter (rapportés **chiffrés**)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:all` (les **8** garde-fous) · `npm run quality:docs` · `npm run quality:coverage` ·
`npm run quality:security` · `npm audit` (**relevé du jour**, avec le détail par avis) ·
`npm run db:verify` (**137/137**).

## 6. Ce que je veux lire dans ton rapport

1. Le **résumé exécutif** (le paragraphe que le chef de projet lira).
2. La **liste des points de contact réels** dans le code du dépôt (`fichier:ligne`) — c'est-à-dire
   **ce qui**, dans **ce** projet, casse ou change.
3. L'**arbitrage** des deux versions, avec les **sources** (URL + date).
4. La **recommandation** et ses **conditions**, et l'argument qui écarte l'autre issue.
5. Le **coût de revalidation mesuré** (fichiers de preuve, campagnes, durée, documents) et ce qui
   **n'est pas automatisable**.
6. Les **points à valider** par le chef de projet, et ce que tu as **refusé de faire**.
