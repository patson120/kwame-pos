# Revalidation `P9.7` — pile `next@16.4.6` + React 19.3.1

> **Ce que ce document est** : le **relevé de revalidation** du sous-lot `P9.7`,
> mené le **20/12/2026** sur la pile migrée (`next@16.4.6`, `react@19.3.1`,
> build webpack explicite).
>
> **Ce qu'il n'est pas** : un verdict. Les **16** critères `AC` et les **133**
> exigences gardent **le verdict qu'ils portaient** ; le **bloc de signature**
> [`docs/SIGNOFF.md`](SIGNOFF.md) § 7 reste **intact** (non coché). Ce document
> **constate** : il ne corrige pas, il ne valide rien à la place d'un humain.
>
> **Suite du 2026-12-20 (sous-lot `P9.7 bis` puis `P9.8`)** : ce document est
> un **relevé daté du 20/12/2026** — il est **conservé tel quel**, **rien n'y
> est effacé**. Les **3** sondes rouges qu'il constate (§ 4) ont été **alignées**
> sur la pile livrée par le sous-lot **`P9.7 bis`** (`P51` (c), `P52` (a),
> `P72` (a)) — **sans affaiblir la moindre assertion** ; la **cause** de
> chacune est celle mesurée au § 4. La **campagne complète a ensuite été
> rejouée** sur la pile livrée : **46** itérations, **46** vertes, **0** rouge,
> `db:verify` **137/137** après **chacune**, **11 min 17 s** (03:05:10 →
> 03:16:27), base **restaurée** en fin de campagne. **Aucun verdict** d'`AC` ni
> d'exigence n'a été modifié, et le **bloc de signature**
> [`docs/SIGNOFF.md`](SIGNOFF.md) § 7 reste **intact**. Les **2** réserves de
> terrain (`AC-01`, `AC-13`) **restent entières** : leur **relevé « avant »**
> n'a jamais été produit, et la **décision A/B** (relevé sur la pile migrée
> seule / campagne de terrain sur l'ancienne pile) **appartient au chef de
> projet**.
>
> **La base de comparaison** : le cadrage
> [`docs/MIGRATION_CADRAGE.md`](MIGRATION_CADRAGE.md) § 6 — les invariants
> gelés le **12/12/2026** sur la pile `next@14.2.35` (sous-lot `P9.1`).

---

## § 1 — Les invariants gelés, mesurés un par un

| # | Invariant gelé (`MIGRATION_CADRAGE.md` § 6) | Référence `P9.1` | Mesure `P9.7` | Verdict |
| :---: | :--- | :--- | :--- | :---: |
| 1 | `npm run quality:todos` → **exit 0**, **0** occurrence | exit 0 · 0 occurrence | exit **0** · **0** occurrence | **identique** |
| 2 | `npm run quality:coverage` → exit 0, **0** anomalie | **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **192** cités / **192** présents / **0** introuvable | **133** (✅ **128** · ⚠️ **5** · ❌ **0**) · **133**/§16.9/**133** lignes · **192**/**192**/**0** | **identique** |
| 3 | `npm run quality:security` → exit 0, **0** anomalie | **411** modules · **59** Server Actions (**38** écriture · **21** lecture) · **51** sites d'audit (**46** actions) · inventaire **41** · **34** composants clients · **22** modules `"use server"` · **55** actions exposées | **411** · **59** (**38**/**21**) · **51** (**46**) · **41** · **34** · **22** · **55** | **identique** |
| 4 | `npm run quality:a11y` → exit 0, **0** anomalie | **280** conformes · **4** non-cibles · **22** couples · **5** primitives | **284** cibles relevées · **280** conformes · **4** non-cibles · **0** réserve · **22** couples · **5** primitives | **identique** |
| 5 | `npm run quality:code` → exit 0, **0** anomalie | **610** parcourus / **576** de code · **7** contrôles | **612** / **578** · **7** contrôles · **0** anomalie | **écart mineur** (+2 fichiers) |
| 6 | `npm run quality:deadcode` → exit 0, **0** anomalie | **0** anomalie (dépôt de l'agent recette) | **0** anomalie · **569** modules · **1 926** exports · **484** sans consommateur · **0** code mort | **identique** |
| 7 | `npm run quality:docs` → exit 0, **0** anomalie | **5** documents de livraison · **15** analysés · **26** routes servies · **24** routes citées · **369** commandes · **678** clés i18n · **57** titres · **101** liens | **5** documents de livraison · **16** analysés · **26** routes servies · **24** routes citées · **393** commandes · **678** clés i18n · **57** titres · **109** liens | **identique** (les **3** compteurs dependents de `docs/**` ont bougé : voir § 1.2) |
| 8 | `npm run quality:actions` → exit 0 | **59** Server Actions · **46** actions d'audit · inventaire **41** lignes | **59** · **46** · **41** · **554** modules analysés · **55** actions exposées | **identique** |
| — | `npm run quality:all` | exit **0** | exit **0** — les **8** enchaînés, **0** anomalie chacun | **identique** |
| 9 | `npm test` | **1 423** verts · **248** ignorés · **1 671** tests · **0** échec · **102**+**39** fichiers | **1 423** verts · **248** ignorés · **1 671** tests · **0** échec · **102** passés + **39** ignorés = **141** | **identique** |
| 10 | `npm run db:verify` | **137 / 137** | **137 / 137** | **identique** |
| 11 | Campagne de preuve | **46** itérations · **46** vertes · **0** rouge · `db:verify` **137/137** après chacune | **46** itérations · **43** vertes · **3** rouges · `db:verify` **137/137** après **chacune** | **écart** (voir § 3) |
| 12 | `npx tsc --noEmit` | **0** erreur | **0** erreur | **identique** |
| 13 | `npm run lint` | **0** erreur, **0** avertissement | **0** erreur, **0** avertissement | **identique** |
| 14 | `npm run build` | succès · **25** entrées de route | succès · **25** entrées de route · `public/sw.js` produit (**43 004 o**) | **identique** |
| 15 | `npx prisma validate` | valide | valide | **identique** |

### § 1.1 — L'écart de la ligne 5, attribué

Les **deux** fichiers qui expliquent l'écart sont **ajoutés par la phase 9**
entre `P9.1` et le relevé :

| Fichier ajouté | Lot | Nature |
| :--- | :--- | :--- |
| `scripts/measure-start-transition.ts` | `P9.5` |outil de mesure de `startTransition` (React 19) |
| `src/lib/__tests__/action-payload-reader.ts` | `P9.4` |lecteur de charge utile d'action serveur |

Contrôle par **arbre de référence** (commit `d506a4a`, « `P9.1` »), le même
garde-fou rend **606** parcourus / **574** de code dans l'archive du commit et
**612** / **578** dans l'arbre de travail : l'écart est **exactement** celui des
**deux** fichiers ajoutés, plus les artefacts de build (`.env`,
`next-env.d.ts`, `public/sw.js`, `tsconfig.tsbuildinfo`). **Aucun fichier livré
n'a été supprimé ni modifié** dans le périmètre du garde-fou.

### § 1.2 — Les **trois** compteurs qui bougent avec `docs/**`

Le cadrage § 6.4 l'annonce : les **commandes** et les **liens** vérifiés par
`quality:docs` sont **re-mesurés** à chaque modification de `docs/**` ; ce sont
les **seuls** compteurs du tableau qui suivent la rédaction. Le **présent
document** en est lui-même la cause :

| Compteur | `P9.1` (12/12/2026) | `P9.7` (20/12/2026) | Cause |
| :--- | ---: | ---: | :--- |
| Documents Markdown analysés | **15** | **16** | le présent dossier s'ajoute à `docs/**` |
| Commandes `npm run` vérifiées | **369** | **393** | commandes citées dans le présent dossier (§ 6) |
| Liens markdown vérifiés | **101** | **109** | liens relatifs cités dans le présent dossier |

Les **cinq** autres compteurs de `quality:docs` — **5** documents de livraison,
**26** routes servies, **24** routes citées, **678** clés i18n, **57** titres de
guide — sont **identiques** à la référence. Aucun **verdict** n'a bougé : les
**16** `AC` et les **133** exigences gardent leur état.

---

## § 2 — Les durées (elles varient avec la machine)

| Mesure | Référence `P9.1` (12/12/2026) | `P9.7` (20/12/2026) | Écart |
| :--- | ---: | ---: | ---: |
| `npm test` — durée Vitest (3 exécutions) | **63,52** / **68,75** / **70,16 s** · médiane **68,75 s** · amplitude **6,64 s** | **73,53** / **74,77** / **79,19 s** · médiane **74,77 s** · amplitude **5,66 s** | médiane **+6,02 s** (**+8,8 %**) |
| `npm test` — horloge murale | **64,15** / **69,42** / **70,84 s** · médiane **69,42 s** | **74,18** / **75,46** / **79,92 s** · médiane **75,46 s** | médiane **+6,04 s** (**+8,7 %**) |
| Campagne de **46** itérations | **9 min 49 s** (584 s), *sans* reconstruction | **10 min 51 s** (651 s), *sans* reconstruction — **11 min 31 s** (691 s) *avec* `PREBUILD=1` | **+67 s** (**+11,5 %**) |
| `npx tsc --noEmit` | **5,95 s** | **6,31 s** | +0,36 s |
| `npm run lint` | **1 min 10,80 s** | **1 min 10,82 s** | +0,02 s |
| `npm run build` | **50,28 s** puis **47,90 s** | **39,90 s** | **−10 s** |

> **Règle de comparaison** (`MIGRATION_CADRAGE.md` § 6.2) : un écart de durée
> n'est un écart de migration que s'il **excède l'amplitude** mesurée
> (**≈ 7 s**) **et** s'écarte de la médiane — les **deux** à comparer. ici le
> décalage médian (**+6,02 s**) reste **inférieur** à l'amplitude de référence
> (**6,64 s**) : il est donc **classé « variation d'environnement »**, pas
> « écart de migration ». Les **comptes** de tests, eux, sont **identiques** au
> compte près — c'est le seul écart qui serait un écart de migration.
>
> Le poste de mesure : **8** cœurs, **15,6 Go** de RAM, Node **v20.19.4**,
> npm **10.8.2**. Le poste de référence du **12/12/2026** n'est pas documenté :
> l'amplitude est donc la seule référence opposable.

---

## § 3 — La campagne de preuve — **46** itérations, entrée par entrée

Commande : `PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh`
(le runner **propage `BASE_URL` vers les 36 variables d'URL des preuves** ;
variables explicites conservées : **0**).

- début **2026-12-20T02:20:47+01:00** · fin **2026-12-20T02:32:18+01:00** ;
- **46** itérations · **43** vertes · **3** rouges · **0** `db:verify` non conforme ;
- base restaurée en fin de campagne (reset + amorçage + serveur redémarré,
  **HTTP 200**) ;
- journaux : `.opencode/replay-proofs-campaign.log` et
  `.opencode/replay-proof-<preuve>.log` (dossier **ignoré par Git**, à
  conserver avec le poste).

| # | Preuve | Tests `P9.1` | Tests `P9.7` | Rouges `P9.7` | `db:verify` | Verdict |
| :---: | :--- | ---: | ---: | ---: | :---: | :---: |
| 1 | `P21_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 2 | `P22_HTTP_PROOF` | 5 | 5 | 0 | 137/137 | identique |
| 3 | `P22_SCENARIO_PROOF` | 1 | 1 | 0 | 137/137 | identique |
| 4 | `P23_HTTP_PROOF` | 4 | 4 | 0 | 137/137 | identique |
| 5 | `P23_SCENARIO_PROOF` | 10 | 10 | 0 | 137/137 | identique |
| 6 | `P24_HTTP_PROOF` | 5 | 5 | 0 | 137/137 | identique |
| 7 | `P24_SCENARIO_PROOF` | 5 | 5 | 0 | 137/137 | identique |
| 8 | `P25_SUPPLIER_DEBT_PROOF` | 3 | 3 | 0 | 137/137 | identique |
| 9 | `P31_HTTP_PROOF` | 7 | 7 | 0 | 137/137 | identique |
| 10 | `P31_PERF_PROOF` | 5 | 5 | 0 | 137/137 | identique |
| 11 | `P32_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 12 | `P33_HTTP_PROOF` | 14 | 14 | 0 | 137/137 | identique |
| 13 | `P34_HTTP_PROOF` | 8 | 8 | 0 | 137/137 | identique |
| 14 | `P34B_HTTP_PROOF` | 7 | 7 | 0 | 137/137 | identique |
| 15 | `P35_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 16 | `P35_SCENARIO_PROOF` | 7 | 7 | 0 | 137/137 | identique |
| 17 | `P36_HTTP_PROOF` | 12 | 12 | 0 | 137/137 | identique |
| 18 | `P37_HTTP_PROOF` | 10 | 10 | 0 | 137/137 | identique |
| 19 | `P38A_HTTP_PROOF` | 9 | 9 | 0 | 137/137 | identique |
| 20 | `P38B_HTTP_PROOF` | 5 | 5 | 0 | 137/137 | identique |
| 21 | `P38C_HTTP_PROOF` | 7 | 7 | 0 | 137/137 | identique |
| 22 | `P38C_PACK_SALE_PROOF` | 3 | 3 | 0 | 137/137 | identique |
| 23 | `P38C_TIMING_PROOF` | 1 | 1 | 0 | 137/137 | identique |
| 24 | `P41_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 25 | `P41BIS_HTTP_PROOF` | 5 | 5 | 0 | 137/137 | identique |
| 26 | `P42A_HTTP_PROOF` | 5 | 5 | 0 | 137/137 | identique |
| 27 | `P42B_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 28 | `P42C_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 29 | `P43_HTTP_PROOF` | 7 | 7 | 0 | 137/137 | identique |
| 30 | `P43BIS_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 31 | `P44_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 32 | `P51_HTTP_PROOF` | **10** | **9** | **1** | 137/137 | **écart** |
| 33 | `P52_HTTP_PROOF` | **6** | **5** | **1** | 137/137 | **écart** |
| 34 | `P53_HTTP_PROOF` | 5 | 5 | 0 | 137/137 | identique |
| 35 | `P62BIS_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 36 | `P71_HTTP_PROOF` | 5 | 5 | 0 | 137/137 | identique |
| 37 | `P72_HTTP_PROOF` | **6** | **5** | **1** | 137/137 | **écart** |
| 38 | `P73_HTTP_PROOF` | 8 | 8 | 0 | 137/137 | identique |
| 39 | `P75_HTTP_PROOF` | 10 | 10 | 0 | 137/137 | identique |
| 40 | `P83_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 41 | `P84_HTTP_PROOF` | 6 | 6 | 0 | 137/137 | identique |
| 42 | `P61_RECETTE_HTTP` | 3 | 3 | 0 | 137/137 | identique |
| 43 | `HORLOGE +0J` | 8 | 8 | 0 | 137/137 | identique |
| 44 | `HORLOGE +1J` | 8 | 8 | 0 | 137/137 | identique |
| 45 | `HORLOGE +45J` | 8 | 8 | 0 | 137/137 | identique |
| 46 | `HORLOGE +400J` | 8 | 8 | 0 | 137/137 | identique |

**Bilan** : **43** entrées strictement identiques (mêmes comptes de tests,
mêmes verdicts) · **3** entrées en écart (une assertion chacune) ·
`db:verify` **137/137** après les **46** itérations, sans exception.

---

## § 4 — Les **3** proofs rouges : ce qui est rouge, et ce qui ne l'est pas

> **Constat, pas correction.** Aucune assertion n'a été affaiblie, aucun
> fichier de `src/**` n'a été modifié. Ce qui suit **signale** les trois
> écarts et **établit** — par des mesures indépendantes — si l'**invariant
> produit** tient encore sur la pile migrée.

### § 4.1 — Les trois échecs, isolés

| Preuve | Assertion en échec | Message | Nature |
| :--- | :--- | :--- | :--- |
| `P51_HTTP_PROOF` | `(c) livre la couche hors-ligne dans les bundles clients (D3, D4)` | `expected '…"use strict";(self.webpackChunk_N_E=s…' to contain 'kwame-offline'` | **sonde** |
| `P52_HTTP_PROOF` | `(a) livre la synchronisation dans l'application servie (FCT-903, D5)` | `expected '…"use strict";(self.webpackChunk_N_E=s…' to contain 'offlineLocalId'` | **sonde** |
| `P72_HTTP_PROOF` | `(a) rend la liste, la jauge, le total et propose l'encaissement` | `expected null not to be null` | **sonde** |

**Reproduit** : rejeu ciblé par le runner versionné
(`scripts/replay-proofs.sh P51 P52 P72`, base réinitialisée avant chaque
preuve, comme le protocole l'exige) → **3 rouges, 1 assertion rouge chacune,
`db:verify` 137/137 après chacune** : les trois échecs sont **déterministes**,
ce ne sont pas des scintillements d'environnement.

### § 4.2 — Cause commune n° 1 — le **repérage des chunks clients** (`P51`, `P52`)

Les deux sondes lisent la page `/pos` servie, en extraient les URL de scripts
par la expression régulière `/<script[^>]+src="([^"]+)"/`, téléchargent ces
bundles, puis y cherchent une chaîne.

**Ce qui a changé** : sous `next@16.4.6`, le chunk de page
(`/_next/static/chunks/app/(pos)/pos/page-*.js`) **n'est plus** référencé par
un attribut `src` de balise `<script>` dans le HTML servi ; il est référencé
**dans la charge utile RSC** (`self.__next_f.push`), que le runtime lit pour
télécharger le chunk. La sonde ne voit donc plus le chunk de page.

**Ce qui n'a pas changé — l'invariant produit** (mesuré) :

| Mesure | Valeur mesurée | Attendu |
| :--- | :--- | :--- |
| Chunk contenant `kwame-offline` | `.next/static/chunks/app/(pos)/pos/page-93bfcdcc7696b2d2.js` **et** `.next/static/chunks/app/layout-5ebe13b4de2bdbf2.js` | présent |
| Occurrences de `pendingSales` dans ces chunks | **3** (chunk de page) + **1** (layout) | ≥ 1 |
| Chunk contenant `offlineLocalId` | `.next/static/chunks/app/(pos)/pos/page-93bfcdcc7696b2d2.js` | présent |
| Le chunk est-il **servi** au navigateur ? | oui — `/pos` (HTTP 200, session caissier) référence `static/chunks/app/(pos)/pos/page-93bfcdcc7696b2d2.js` dans la charge utile RSC | référencé |
| Contenu servi du SW | **75** entrées de précache : `_next/static/**` + `/icons/*.png` **seulement**, **aucun** HTML de page métier · `POST`/`PUT`/`PATCH`/`DELETE` en `NetworkOnly` · `"/api/"` non mis en cache · `networkTimeoutSeconds:3` | conforme CDC § 4.1 |

**Conclusion** : l'invariant « la couche hors-ligne **et** la synchronisation
sont livrées au navigateur » **tient** sur la pile migrée ; c'est **la sonde**
qui ne sait plus où regarder. **La preuve n'est plus exécutable en l'état** —
elle doit être reprise (lot dédié) pour lire les chunks **référencés par la
charge utile RSC** et non les seuls attributs `src`.

### § 4.3 — Cause commune n° 2 — le **manifeste des références serveur** (`P72`)

L'assertion `(a)` exige que la **route** `/debts` porte **elle-même** le
manifeste de l'action `recordDebtPaymentAction` — l'invariant `AN-P6.2BIS-1`
(aucune Server Action n'est importée par un composant client ; l'action est
injectée par la page). Le lecteur strict
`findActionIdInBundle` cherche : (1) la forme `createServerReference(…,
"recordDebtPaymentAction")` dans le bundle de route, puis (2) le manifeste
**de route** `.next/server/app/(admin)/debts/page/server-reference-manifest.json`.

**Ce qui a changé** : sous `next@16.4.6`, le bundle de route expose l'action
sous son nom **minifié** (`export { recordDebtPaymentAction as 'l' }`) — la
forme lisible n'y est pas — et **le manifeste de route n'existe plus** dans le
build : le build ne produit **qu'un** manifeste global,
`.next/server/server-reference-manifest.json` (**59** entrées `node`).

**Ce qui n'a pas changé — l'invariant produit** (mesuré) :

| Mesure | Valeur mesurée |
| :--- | :--- |
| `recordDebtPaymentAction` dans le manifeste global | identifiant `40f71cd4251eb9c7f89808264848cd6845359e79e7` · `filename: server/customers/debt-payment-actions.ts` · `exportedName: recordDebtPaymentAction` |
| Routes qui **portent** l'action (`workers`) | `app/(admin)/customers/page` **et** `app/(admin)/debts/page` → **la route `/debts` porte bien l'action** |
| Le reste de la preuve `P72` | **5** tests sur **6** verts : l'appel **HTTP** de l'action depuis `/debts` aboutit (`readActionId`, forme non stricte, passe par le manifeste global) |

**Conclusion** : l'invariant `AN-P6.2BIS-1` **tient** (l'action reste
injectée par la route `/debts`, et elle est **appelable**), mais la **sonde
stricte** ne trouve plus l'action là où elle cherche : le build ne produit plus
de manifeste **par route**. La preuve doit être reprise (lot dédié) pour
s'appuyer sur le manifeste global et sur sa table `workers`.

### § 4.4 — Ce que la pile migrée change, en résumé

| Élément | `next@14.2.35` | `next@16.4.6` | Conséquence |
| :--- | :--- | :--- | :--- |
| Référence des chunks de page dans le HTML | attribut `src` de `<script>` | charge utile **RSC** | les sondes « contenu des bundles » doivent suivre la charge utile |
| Identifiant de Server Action dans le build | `.then(e=>e.<action>)` | `createServerReference("<id>", …, "<action>")` | déjàprise en compte par `src/lib/__tests__/action-id-reader.ts` |
| Manifeste des références serveur | **par route** + global | **global seul** (`workers` porte la route) | la sonde stricte de `P72` doit changer de source |
| Forme des pages statiques générées | **24** pages | **2** pages | écart de **sortie de build**, sans effet sur les routes servies (**25** dans les deux cas) |
| Taille du middleware annoncée par le build | **39,1 kB** | non affichée (`ƒ Proxy (Middleware)`) | l'artefact est mesurable : `.next/server/src/middleware.js` = **191 341 o** (**62 069 o** gzip) |
| Convention `middleware` | nominale | **dépréciée** (`proxy` suggéré par Next) | **décision assumée et consignée** (CDC v2.30 § 4.1 n° 8) : `middleware` conservé, `proxy` écarté |

---

## § 5 — Les **2** réserves de terrain — `AC-01` et `AC-13`

> **Elles ne sont ni simulées, ni validées, ni levées.** Le projet n'a aucun
> navigateur piloté : une mesure humaine ne peut pas être produite par la
> machine. Ce que fait ce lot, c'est **préparer la base de comparaison** et
> **constater** ce que la pile migrée change — ou ne change pas — au protocole
> [`docs/RECETTE_TERRAIN.md`](RECETTE_TERRAIN.md) § 4 et § 7.

### § 5.1 — `AC-01` — geste humain d'une vente complète (< 30 s)

| Élément | État sur la pile migrée |
| :--- | :--- |
| Protocole | **inchangé** — [`docs/RECETTE_TERRAIN.md`](RECETTE_TERRAIN.md) § 3 : chronométrage de **3** ventes, **6** gestes, grille de saisie § 5 |
| Ce qui est mesurable par la machine | la **mécanique** de la vente : `P31_HTTP_PROOF` (**7** tests verts) et `P31_PERF_PROOF` (**5** tests verts) ; `P38C_TIMING_PROOF` (**1** test vert) ; l'ajout au panier et la recherche sont mesurés par les performances automatisées |
| Ce qui **ne l'est pas** | le **temps du geste humain** (scan physique, saisie, terminal MoMo, impression) : **aucun** navigateur piloté dans l'outillage |
| Ce que la pile migrée change | **rien de mesurable** : le seuil des **30 000 ms** et les **6** gestes sont des faits humains, indépendants de la pile ; le parcours `/pos` servi est **le même** (routes **25**, catalogue rendu, reçu § 13.1) |
| Verdict | **réserve entière** — `AC-01` reste ⚠️, à relever par le receveur, sur le poste réel |

### § 5.2 — `AC-13` — installation PWA, hors-ligne, **60 FPS**

| Élément | État sur la pile migrée |
| :--- | :--- |
| Protocole | **inchangé** — [`docs/RECETTE_TERRAIN.md`](RECETTE_TERRAIN.md) § 4 : installation, lancement hors-ligne, Mode ENEO Outage |
| Préalables **vérifiables par la machine** (relevés) | manifeste servi : `start_url: /pos` · `scope: /` · `display: standalone` · `theme_color: #09090B` · **3** icônes **PNG** (`192×192` `any`, `512×512` `any`, `512×512` `maskable`) · splash `1024×1024` · `public/sw.js` produit par le build (**43 004 o**, **13 114 o** gzip) · précache du SW : **75** entrées, chunks + icônes **seulement** · `POST`/`PUT`/`PATCH`/`DELETE` en `NetworkOnly` · repli `/pos` · `"/api/"` non mis en cache · `networkTimeoutSeconds:3` |
| Ce qui **reste à relever sur le poste** | l'installation **réelle** sur Android, le **lancement hors-ligne** depuis l'icône, la **coupure brutale** (`FCT-902`, `NFR-02`), les **60 FPS** (`NFR-01`, `CTX-08`) et le **seuil des 5 ventes hors-ligne** (`NFR-02`) |
| Ce que la pile migrée change | le **build** est désormais sous **webpack explicite** (`next build --webpack`) et le Service Worker est **produit par `npm run build`** : c'est **observable** et **conforme** ; la convention `middleware` est **dépréciée** mais **conservée** (décision consignée) ; le **manifeste d'installation** et le **Service Worker** sont **identiques** dans leurs valeurs structurelles |
| Limite du protocole | § 7 : « **le protocole ne lève rien, tout seul** » — `AC-01` et `AC-13` restent en réserve tant qu'il n'a pas été **exécuté et renseigné** |
| Verdict | **réserve entière** — `AC-13` reste ⚠️, à relever par le receveur, sur le poste réel |

### § 5.3 — Ce que le receveur doit faire, et dans quel ordre

1. **Exécuter** le protocole § 3 (`AC-01`) et § 4 (`AC-13`) **sur le poste
   réel**, sur la pile livrée ;
2. **Renseigner** la grille § 5 et joindre les **captures** attendues ;
3. **Consigner** le relevé dans [`docs/RECETTE.md`](RECETTE.md) § 4 et
   [`docs/SIGNOFF.md`](SIGNOFF.md) § 3.5 ;
4. **Décider** — ou non — la levée des deux réserves ;
5. **Cocher** le récapitulatif § 7 de [`docs/SIGNOFF.md`](SIGNOFF.md) et
   **signer**.

> **Séquence imposée** (cadrage § 6.6) : *relever → migrer → rejouer*. Le
> relevé **n'a jamais été produit** (le poste n'a pas été instrumenté) : le
> **relevé de terrain manque donc à la base de comparaison** elle-même. C'est
> le **premier** point à trancher, et il est **humain**.

---

## § 6 — Reproduire ce relevé

```bash
# Les 8 garde-fous
npm run quality:all

# La suite
npm test

# La campagne de 46 itérations (réinitialise la base à chaque itération)
PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh

# Les contrôles isolés
npm run db:verify
npx tsc --noEmit
npm run lint
npm run build
npm run quality:todos
npx prisma validate
```

> **Protocole de la campagne** : ne lancer **aucune autre** opération sur la
> base pendant qu'elle tourne ; **un seul** serveur de production à la fois.

---

## § 7 — Les points à trancher (réserves du présent relevé)

| # | Point | Propriétaire | Nature |
| :--- | :--- | :--- | :--- |
| 1 | **3** sondes de preuve à reprendre (`P51` (c), `P52` (a), `P72` (a)) — les **invariants produits** tiennent (§ 4), les **sondes** ne suivent plus la forme du build `next@16` | architecte (lot dédié) | correction de **fichier de preuve**, sans affaiblissement d'assertion |
| 2 | `docs/QUALITE.md` § 4.3 annonce **125** exports superflus ; le relevé en compte **124** (`EXPIRY_DISCOUNT_SCALE` est consommé par une preuve depuis `P8.2`) — **écart de documentation antérieur** à la migration, non un écart de migration | architecte | mise à jour documentaire |
| 3 | `docs/SIGNOFF.md` § 6 décrit encore le risque résiduel « `next@14.2.35` » — la pile livrée est `next@16.4.6` | architecte | mise à jour documentaire (**le bloc § 7 reste intact**) |
| 4 | `docs/RECETTE.md` § 4 : **aucune** entrée pour le présent lot — les **3** sondes rouges et les écarts de durée doivent y être consignés | architecte | mise à jour documentaire |
| 5 | La **durée** de la suite est **+6 s** au-dessus de la médiane de référence — dans l'amplitude mesurée, donc **pas** un écart de migration ; le poste de référence n'étant pas documenté, l'amplitude reste la seule référence opposable | architecte | point à valider (non bloquant) |
| 6 | `AC-01` et `AC-13` : **aucun relevé de terrain** n'a jamais été produit — la base de comparaison de la pile `next@14.2.35` **manque** sur ces deux points | receveur / chef de projet | **réserve humaine** |
