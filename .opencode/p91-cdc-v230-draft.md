# Projet d'amendement **CDC v2.30** — *Migration de la pile imposée : `next@16.4.6` + React 19*

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Amendement à ratifier par l'utilisateur** (point de validation du sous-lot
> `P9.2`, architecte).
>
> **Rédacteur du projet** : `p1-socle` (sous-lot `P9.1`) — **il ne l'applique
> pas** : l'architecte l'applique après ratification.
>
> **Documentation seule** : **aucun** changement de schéma, **aucune** exigence
> nouvelle, **aucun** compteur global modifié (**133** exigences · **16** `AC`).
>
> **Base de rédaction** : [docs/MIGRATION_CADRAGE.md](../docs/MIGRATION_CADRAGE.md)
> (relevé vérifié, arbitrages, invariants gelés) ·
> [docs/MIGRATION_NEXT_16.md](../docs/MIGRATION_NEXT_16.md) (dossier de décision
> du **12/12/2026**).

---

## 1. Le fait

Le CDC impose, au **§ 4** (« Stack technique obligatoire »), un framework
**« Next.js 14+ »** ; le **§ 16.9** (détail de la phase `P1`) répète « Stack
imposée : Next.js 14 App Router » ; le **§ 17** — externalisé dans
`MASTER_PROMPT.md` — répète la même phrase.

La pile **réellement** livrée est aujourd'hui `next@14.2.35` (React **18.3.1**) —
la **dernière** version `14.x` jamais publiée. Les **26** avis de sécurité qui
portent sur cette série couvrent la plage `<= 16.3.0-preview.10` : **aucune**
version `14.x` ne la franchit, et **aucun** correctif ne viendra. La pile
imposée est donc, en l'état, **définitivement non corrigeable** — et le CDC ne
peut pas imposer une pile que le fournisseur n'entretient plus.

Le **chef de projet** a tranché le **12/12/2026** : « je choisis la migration
planifiée vers une version plus stable de `next` », cible gelée
**`next@16.4.6`** + **React 19**.

Cet amendement **consigne** ce choix. Il **ne modifie** ni le schéma, ni les
exigences, ni les compteurs, ni **un seul** comportement métier.

### 1.1 Ce que la migration **change** — et qui est **déjà mesuré**

| Point de contact | Portée mesurée (`P9.1`) | Nature |
| :--- | :---: | :--- |
| Pages à `params` / `searchParams` synchrones | **14** fichiers | **compilation** |
| Appels `cookies()` / `headers()` synchrones | **4** appels / **4** fichiers (+ **3** appelants) | **compilation** |
| Option `eslint` de `next.config.mjs` | **1** bloc (`:263-265`) | **validation de configuration** |
| `middleware` → `proxy` | **1** fichier + **1** export + **2** points de couplage de test | **dépréciation** (arbitrage : **conservation**) |
| `startTransition(async …)` | **3** emplacements | **comportement** |
| `forwardRef` | **9** fichiers / **19** sites | **dépréciation** (dette) |
| `<Context.Provider>` | **10** occurrences / **7** fichiers / **7** éléments | **dépréciation** (dette) |
| Suppressions **dures** React 19 | **0** occurrence (13 motifs balayés) | **aucun** |
| `next/image` · `next/font/local` · `bodySizeLimit` · `generateBuildId` | **conservés** | **aucun** |

---

## 2. Les **5 hunks** à appliquer dans `CAHIER_DES_CHARGES.md`

### Hunk 1 — **§ 4**, tableau « Stack technique obligatoire » (ligne **226**)

**Ancre** : la ligne `| Framework | **Next.js 14+** (App Router, Server Actions) | Full-stack, performant, PWA-ready |`.

**Avant** :

```
| Framework | **Next.js 14+** (App Router, Server Actions) | Full-stack, performant, PWA-ready |
```

**Après** :

```
| Framework | **Next.js 16.4.6** (App Router, Server Actions) + **React 19** | Full-stack, performant, PWA-ready — cible de sécurité figée (la série `14.x` ne reçoit plus de correctif) ; les conséquences de la pile sont consignées en `v2.30` |
```

> **Pourquoi la version exacte** : la pile doit être **reproductible**. Une
> consigne « `next@16+` » serait réinterprétée à chaque montée ; `16.4.6` est
> la version **gelée** par le chef de projet.

### Hunk 2 — **§ 16.9**, détail de la phase `P1` (ligne **1772**)

**Ancre** : la ligne `| 2 | Stack imposée : Next.js 14 App Router, TypeScript strict, … |`.

**Avant** :

```
| 2 | Stack imposée : Next.js 14 App Router, TypeScript strict, Tailwind + Shadcn UI, `next-intl` (FR/EN), PostgreSQL + Prisma (schéma `§12`), Dexie.js, `Serwist` (Service Worker), `@zxing/library`, Framer Motion, Web Audio / Vibration API |
```

**Après** :

```
| 2 | Stack imposée : Next.js 16.4.6 App Router (React 19), TypeScript strict, Tailwind + Shadcn UI, `next-intl` (FR/EN), PostgreSQL + Prisma (schéma `§12`), Dexie.js, `Serwist` (Service Worker), `@zxing/library`, Framer Motion, Web Audio / Vibration API |
```

> **Ce hunk ne touche pas** à la somme des totaux par phase : la famille `P1`
> reste à **19** exigences et le total à **133**.

### Hunk 3 — **§ 4.1**, garde-fou n° **8** (ligne **259**)

**Ancre** : la ligne `| 8 | **Build webpack** (pas de Turbopack) pour la génération du Service Worker | `injectManifest` s'exécute au moment du build |`.

**Avant** :

```
| 8 | **Build webpack** (pas de Turbopack) pour la génération du Service Worker | `injectManifest` s'exécute au moment du build |
```

**Après** :

```
| 8 | **Build webpack** (pas de Turbopack) pour la génération du Service Worker — le build de production porte **explicitement** le drapeau `--webpack` (`next build --webpack`), y compris sur `next@16` où Turbopack est le moteur par défaut | `injectManifest` s'exécute au moment du build ; le drapeau `--webpack` est **la** garantie que le Service Worker est bien produit par le pipeline webpack, et non par une route handler Turbopack (`CDC v2.30`) |
```

> **Le CDC ne change pas d'exigence** : le garde-fou reste « build webpack ». Il
> est **précisé**, parce que `next@16` rend Turbopack **par défaut** : sans
> cette précision, la conformité ne serait plus **vérifiable** (le chemin
> Turbopack déplace le Service Worker en route handler et supprime
> `swDest: "public/sw.js"`).

### Hunk 4 — **Historique des révisions** : **nouvelle** ligne `2.30`

**Ancre** : à insérer dans le tableau d'historique, **juste après** la ligne
`| **2.29** | 12/12/2026 | **Traçabilité des décomposition de carton** | … |` (ligne **54**).

```
| **2.30** | 12/12/2026 | **Migration de la pile imposée — `next@16.4.6` + React 19** | Le CDC imposait « Next.js 14+ » au § 4 et « Next.js 14 App Router » au § 16.9 — une pile **définitivement non corrigeable** : `14.2.35` est la **dernière** version `14.x` jamais publiée, et les **26** avis de la série couvrent une plage (`<= 16.3.0-preview.10`) qu'aucune `14.x` ne franchit. Le **chef de projet** a tranché le **12/12/2026** : « je choisis la migration planifiée vers une version plus stable de `next` », cible gelée **`next@16.4.6`** + **React 19**. Le relevé des points de contact réels, les **deux** arbitrages ouverts (`webpack` vs Turbopack · `middleware` vs `proxy`) et les **invariants gelés** de revalidation sont consignés dans [docs/MIGRATION_CADRAGE.md](MIGRATION_CADRAGE.md) ; le dossier de décision est [docs/MIGRATION_NEXT_16.md](MIGRATION_NEXT_16.md) | `NFR-01` `NFR-05` `SEC-01` `SEC-05` §2 §4.1 §16.1 §16.9 | **Documentation seule** — **aucun** changement de schéma (Prisma reste **v2.14** ; `AuditLog` reste append-only) ; **aucune** exigence nouvelle (`NFR-01`, `NFR-05`, `SEC-01`, `SEC-05` sont **invoquées**, pas modifiées) ; **aucun** compteur global modifié (**133** exigences · **16** `AC`) ; **aucun** changement de comportement métier (`RG-001` → `RG-030` intacts) ; **aucun** changement du format de reçu (§ 13.1), du seed (§ 14) ni de la matrice de couverture (§ 16.9). **Conséquences normatives consignées** : ① **API de requête asynchrones** — `params`, `searchParams`, `cookies()`, `headers()` ne sont plus accessibles **synchrone** (la compatibilité temporaire de la 15 est retirée) ; la correction est **obligatoire** à la compilation ; ② **middleware conservé, `proxy` écarté** — `next@16` **déprécie** le nom `middleware` et l'export `middleware` sans les **supprimer**, et son guide prescrit de **conserver `middleware`** pour rester en runtime **`edge`** : le projet conserve `src/middleware.ts` en **Edge**, et la **contrainte d'imports** (« ni Prisma, ni `bcryptjs`, ni la configuration Auth.js ») est **préservée** — la garantie de sécurité de `SEC-01`/`SEC-05` n'est pas affaiblie ; le renommage en `proxy` (runtime `nodejs` **non configurable**) est **écarté** et **consigné** ; ③ **dépréciations React 19** — `forwardRef` (**9** fichiers) et `<Context.Provider>` (**7** éléments) restent **supportés** : leur traitement est une **dette**, pas un blocage ; le **seul** changement de **comportement** est celui de `startTransition(async …)` (**3** emplacements), dont l'indicateur d'« en cours » doit être **re-mesuré** ; ④ **Serwist — pipeline inchangé** — `@serwist/next` + `injectManifest` **au build**, `swDest: "public/sw.js"`, `swUrl: "/sw.js"` : les **8** garde-fous du § 4.1 sont **préservés** tels quels, le garde-fou n° 8 étant désormais garanti par le drapeau explicite `--webpack` ; ⑤ **`experimental.serverActions.bodySizeLimit`** (borne de traitement **256 Kio**) et **`generateBuildId`** (versionnage des caches du Service Worker, garde-fou n° 5) sont **conservés** en 16 ; ⑥ les **suppressions dures** de React 19 (`ReactDOM.render`, `propTypes`, `defaultProps`, `useRef()` sans argument, `element.ref`, `createFactory`, `useFormState`, `string refs`, `react-dom/test-utils`) sont **absentes** du code livré (**0** occurrence mesurée) | La pile imposée devient **corrigeable** et **reproductible** ; la migration est **une opération rejouable et comparable** : les invariants gelés (les **8** garde-fous, la suite, les **42** entrées de campagne re-mesurées une par une, `db:verify` **137/137** après chacune) fournissent la **base de comparaison** de la revalidation, et **aucun** comportement métier n'a bougé |
```

### Hunk 5 — **Version en tête** du document (lignes **1** et **13**)

**Avant** (ligne **1**) :

```
# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.29 CONSOLIDÉE & COMPLÈTE
```

**Après** :

```
# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.30 CONSOLIDÉE & COMPLÈTE
```

**Avant** (ligne **13**) :

```
| **Version** | **2.29** — Consolidée, Complète & Valide |
```

**Après** :

```
| **Version** | **2.30** — Consolidée, Complète & Valide |
```

---

## 3. Les **conséquences normatives** à écrire (texte à insérer)

> **Où** : ces quatre règles sont **à écrire** dans le CDC, à l'emplacement qui
> appartient à l'architecte (`P9.2`). Elles ne constituent pas des exigences
> nouvelles : elles **précisent** le comportement de la pile imposée du § 4 et
> du § 4.1.

### Règle 1 — API de requête asynchrones

> **Règle normative (`CDC v2.30`)** : l'accès aux données de requête
> (`params`, `searchParams`, `cookies()`, `headers()`) est **asynchrone**.
> Toute page, Server Action ou route handler lit ces API par `await`. La
> compatibilité synchrone de la version 15 est **retirée** : l'accès synchrone
> est un **défaut de compilation**, jamais un comportement toléré.

### Règle 2 — `middleware` conservé, `proxy` écarté

> **Règle normative (`CDC v2.30`)** : la protection des routes est assurée par
> `src/middleware.ts`, exécuté en runtime **`edge`**. Le graphe d'imports du
> middleware **ne doit** contenir **ni Prisma, ni `bcryptjs`, ni la
> configuration Auth.js** — garantie de surface de `SEC-01` et `SEC-05`.
> `next@16` **déprécie** le nom `middleware` (renommé `proxy`) sans le
> **supprimer** ; le passage en `proxy` (runtime `nodejs`, **non
> configurable**, **sans** runtime `edge`) est **écarté** tant que le
> fournisseur ne publie pas d'instructions de runtime `edge` pour `proxy`.
> Ce choix est **consigné**, pas subi.

### Règle 3 — dépréciations React 19

> **Règle normative (`CDC v2.30`)** : `forwardRef` et `<Context.Provider>`
> restent **supportés** en React 19 : leur remplacement par la syntaxe moderne
> (`ref` en prop ordinaire, `<Context value={…}>`) est une **dette de code**,
> à traiter hors fenêtre de migration. Le **seul** changement de comportement
> à surveiller est celui de `startTransition(async …)` : en React 19 la
> transition **reste en attente** jusqu'à la résolution de la promesse —
> l'indicateur d'« en cours » **doit** être re-mesuré, et son comportement
> **documenté**.

### Règle 4 — Serwist : pipeline inchangé

> **Règle normative (`CDC v2.30`)** : le pipeline PWA est **inchangé** —
> `@serwist/next`, stratégie `injectManifest` **au build**, `swDest:
> "public/sw.js"`, `swUrl: "/sw.js"`, précache limité au shell. Le build de
> production porte **explicitement** le drapeau `--webpack` : c'est la
> garantie que le Service Worker est produit par le pipeline webpack et non
> par une route handler Turbopack. Le chemin Turbopack (qui déplacerait le
> Service Worker en route handler, supprimerait `swDest` et changerait l'URL
> du Service Worker) est **écarté** pour cette fenêtre de migration.

---

## 4. Ce que l'amendement **ne** fait pas

- **aucun** changement de schéma Prisma — `prisma/schema.prisma` reste
  **v2.14** ; `AuditLog` reste **append-only** (`SEC-01`) ;
- **aucune** exigence nouvelle — `NFR-01`, `NFR-05`, `SEC-01`, `SEC-05` sont
  **invoquées**, pas modifiées ; aucune exigence n'est étendue ni reformulée ;
- **aucun** compteur global modifié — **133** exigences · **16** `AC` · le
  détail par phase du § 16.9 reste **inchangé** (famille `P1` : **19**) ;
- **aucun** changement de comportement métier — `RG-001` → `RG-030` intacts ;
  aucun changement de tariff, de stock, de caisse, de dette, de reçu ;
- **aucun** changement du format de référence du reçu (§ 13.1 et
  `TEMPLATE_RECU.md`) — la preuve « **783 octets = 783 octets** » reste la
  référence ;
- **aucun** changement du seed (§ 14) ni de l'invariant `Σ lots = stock` ;
- **aucune** modification de la matrice de couverture des preuves
  (`docs/COUVERTURE.md` — **133** lignes) ;
- **aucune** modification du **bloc de signature § 7** de
  `docs/SIGNOFF.md` — il reste **intact**, **non coché** ;
- **aucune** modification de `CRITERES_ACCEPTATION.md` : les **16** `AC` sont
  **inchangés**, et les **2** réserves de terrain (`AC-01`, `AC-13`) doivent
  être **relevées sur la pile cible** après migration, leur relevé sur la
  pile actuelle constituant la **base de comparaison**.

---

## 5. Point à valider par l'architecte — `MASTER_PROMPT.md`

Le **§ 17** du CDC est **externalisé** dans `MASTER_PROMPT.md` (« Ce document
est externalisé dans le fichier `MASTER_PROMPT.md` — c'est le contrat
d'exécution de l'agent IA »). `MASTER_PROMPT.md` porte **lui-même** la
mention « Stack imposée : Next.js 14 App Router » (**ligne 12**).

Conséquence : un CDC `v2.30` renverrait vers un `MASTER_PROMPT.md` **non
aligné**. `p1-socle` **ne modifie pas** ce fichier — il est **contractuel**
(`AGENTS.md` § 2).

**Deux options** — la décision appartient à l'architecte :

| Option | Contenu | Effet |
| :--- | :--- | :--- |
| **O1** | aligner `MASTER_PROMPT.md:12` dans le **même** hunk que le § 17 du CDC | cohérence totale ; le fichier contractuel est modifié (autorisation requise) |
| **O2** | consigner l'écart dans l'historique des révisions du CDC `v2.30` (« `MASTER_PROMPT.md` porte encore la mention `Next.js 14` ; l'alignement est différé au lot de mise à jour documentaire ») | aucun fichier contractuel supplémentaire n'est touché ; l'écart est **explicite** et **traçable** |

> **Recommandation de l'agent** : **O1**, dans le **même** hunk que le § 17 —
> un CDC qui renvoie à un contrat d'exécution désynchronisé est une source de
> divergence silencieuse. Mais **O2** reste acceptable si l'architecte préfère
> ne pas étendre le périmètre des fichiers contractuels modifiés.

---

## 6. Renvois à recaler après application

| Fichier | Renvoi | Nature |
| :--- | :--- | :--- |
| `AGENTS.md` | § 3 « Conventions techniques » — mention de la pile imposée | documentation interne |
| `PLAN.md` | sous-lots de la phase **9** (`P9.1` → `P9.8`) — l'amendement conditionne `P9.3` | plan de l'architecte |
| `SUIVI.md` | journal du sous-lot `P9.2` (ratification) et compteurs de phase | journal de l'architecte |
| `README.md` | § « Stack » / prérequis d'installation (`node`, `npm ci`) | documentation de livraison — **gardée par `npm run quality:docs`** |
| `docs/QUALITE.md` | § 7 — « **42** fichiers activés par `*_PROOF` » et durées de suite : à recaler sur les chiffres re-mesurés | document de recette |
| `docs/RECETTE.md` | journal de recette — à recaler sur les chiffres re-mesurés | document de recette |
| `docs/MIGRATION_NEXT_16.md` | § 2.1.3 et § 6.2 (`C7`), § 6.4, `G7` : le décompte des citations `node_modules/next` (**19** → **12** en code) est un **compte faux** | document de décision — voir § 7 |

---

## 7. Mise à jour **strictement bornée** du dossier de décision

`docs/MIGRATION_NEXT_16.md` (dépôt `p6-recette`) a été mesuré le **12/12/2026**
et **revérifié** par `P9.1`. Un **compte** y est faux : le dossier annonce
« **19** citations de `node_modules/next` » alors que le code en compte
**12** — l'écart de **7** correspond aux **chemins de paquets** de
`package-lock.json` (lignes **5246**, **5296**, **5323**, **5357**, **5363**,
**5403**, **5411**), qui ne sont pas des citations et ne portent pas de version.

**Périmètre de la mise à jour (borné)** : **4** emplacements, sans réécriture
du raisonnement ni de la recommandation.

| Emplacement | Avant | Après |
| :--- | :--- | :--- |
| § 2.1.3, paragraphe « Conséquence à assumer » | « les **19** citations de `node_modules/next` dans le dépôt » | « les **12** citations de `node_modules/next` **dans le code** (`4` fichiers) — le décompte antérieur (**19**) y includait **7** chemins de paquets de `package-lock.json`, sans valeur de citation » |
| § 6.2, condition `C7` | « **Re-measurement** des **19** citations de `node_modules/next` (§ 2.1.3) » | « **Re-measurement** des **12** citations de `node_modules/next` **du code** (§ 2.1.3) » |
| § 6.4, périmètre de l'étape 9 | « les **19** citations de `node_modules/next` » | « les **12** citations de `node_modules/next` **du code** » |
| § 6.4, critère `G7` | « les **19** citations de `node_modules/next` sont **re-mesurées** » | « les **12** citations de `node_modules/next` **du code** sont **re-mesurées** » |

> **À ajouter dans le dossier**, en une ligne, sous l'en-tête « Date des
> mesures et des consultations » :
>
> ```
> > **Relevé vérifié le 12/12/2026** par le sous-lot `P9.1` (cadrage de la
> > migration) : les volumes et comptes de ce dossier ont été **contrôlés** sur
> > le code courant — un **compte** était faux (**19** → **12** citations
> > `node_modules/next` en code), un **point de contact** s'était ajouté
> > (`startTransition(async …)` : **2** → **3** emplacements) et une **ancre**
> > avait dérivé (contrainte Edge : `:124-143` → `:131-144`). Voir
> > [docs/MIGRATION_CADRAGE.md](MIGRATION_CADRAGE.md) § 3.
> ```

**Ce qui n'est pas touché** : le **résumé exécutif**, le **§ 4**
(l'arbitrage `16.4.6` vs `16.5.0`), le **§ 5** (coût du statu quo), le **§ 6.3**
(argument d'écart des issues), le **§ 7** (questions ouvertes) et le **§ 8**
(relevé de commandes) : ces contenus restent **valides** au regard des mesures
de `P9.1`.
