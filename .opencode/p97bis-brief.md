# Sous-lot `P9.7 bis` — **alignement des 3 sondes de preuve** sur `next@16.4.6`

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de `p1-socle`** (dépôt `src/lib/__tests__/**`) — complément du sous-lot `P9.7`.

## 1. Le fait (mesuré par `p6-recette` au rejouement de la campagne `P9.7`)

La campagne complète (**46** itérations) s'est jouée sur la pile migrée : **43** entrées
**strictement identiques** à la référence `P9.1` (mêmes comptes de tests, mêmes verdicts),
`db:verify` **137/137** après **chacune** — et **3** entrées **rouges**, **1** assertion chacune :

| Preuve | Assertion rouge | Cause **mesurée** | L'invariant **produit** tient-il ? |
| :--- | :--- | :--- | :--- |
| `P51_HTTP_PROOF` (c) | `to contain 'kwame-offline'` | la sonde extrait les chunks de page par `/<script[^>]+src="([^"]+)"/g` (`p51-http-proof.test.ts:202`) — sous `next@16`, le chunk de page est référencé dans la **charge utile RSC** (`self.__next_f.push([1,"…/_next/static/chunks/app/(pos)/pos/page-….js"])`), **pas** par un attribut `src` | **oui** — `kwame-offline` est présent dans `chunks/app/(pos)/pos/page-*.js` **et** `chunks/app/layout-*.js`, `pendingSales` **3 + 1** occurrences, et le chunk **est** servi |
| `P52_HTTP_PROOF` (a) | `to contain 'offlineLocalId'` | **même sonde** (`p52-http-proof.test.ts:199`) | **oui** — `offlineLocalId` est dans le chunk de page ; `/pos` contient bien « Synchronisation des ventes hors-ligne » |
| `P72_HTTP_PROOF` (a) | `expected null not to be null` | la sonde stricte cherche `createServerReference(…,"recordDebtPaymentAction")` puis le **manifeste de route** `.next/server/app/(admin)/debts/page/server-reference-manifest.json` — **qui n'existe plus** : le build `next@16` ne produit **qu'un manifeste global**, dont la table `workers` nomme les routes | **oui** — le manifeste global porte `recordDebtPaymentAction` (id `40f71cd4…`, `filename: server/customers/debt-payment-actions.ts`) avec `workers` = {`customers/page`, **`debts/page`**} ⇒ la route `/debts` porte bien l'action ; les **5** autres tests de `P72` (dont l'appel **HTTP** de l'action depuis `/debts`) sont **verts** |

➜ **Ce sont des sondes devenues obsolètes**, pas des régressions produit. Elles doivent être
**alignées sur la pile livrée** — **sans affaiblir la moindre assertion**.

## 2. Ce que tu dois faire

### 2.1 `P51` et `P52` — extraction des chunks de page (dépôt `src/lib/__tests__/**`)

La fonction `listScriptSources(html)` (respectivement `p51-http-proof.test.ts:200-216` et
`p52-http-proof.test.ts:197-…`) ne doit plus être le **seul** moyen de trouver un chunk :
sous `next@16`, les chunks **de page** sont référencés dans la **charge utile RSC** (des
`self.__next_f.push([…])` **inline** dans le HTML), tandis que les chunks **de layout** et
d'**entête** restent, eux, référencés par un attribut `src`.

➜ **Mesure** d'abord (sur un build de production réel, pas une hypothèse) :抓 ce que le HTML
contient réellement sous `next@16` — les **deux** formes de référence — puis **aligne**
l'extraction sur **ce qui existe réellement**, en **conservant** l'extraction HTML existante
(les chunks `src` sont toujours là) et en **ajoutant** la lecture de la charge utile RSC.

⚠️ **L'assertion ne change pas** : elle doit continuer à exiger que le chunk **contienne**
`kwame-offline` (resp. `offlineLocalId`) — c'est l'**extraction** qui est corrigée, pas le
**critère**. Si l'extraction RSC est ambiguë, exige **plus** qu'avant (ex. : exiger que le
chunk soit référencé **et** contienne la chaîne) — **jamais moins**.

### 2.2 `P72` — le manifeste des références serveur

`findActionIdInBundle("recordDebtPaymentAction", DEBTS_BUNDLE)` (`p72-http-proof.test.ts:395-397`)
ne trouve plus rien, parce que le **manifeste de route** n'existe plus sous `next@16`.

➜ Le **lecteur partagé** `src/lib/__tests__/action-id-reader.ts` (même dépôt) doit :
- lire le **manifeste global** (`server-reference-manifest.json`) ;
- vérifier que la route concernée (`debts/page`) figure dans sa table **`workers`** ;
- **renvoyer** l'identifiant de l'action **seulement** dans ce cas.

⚠️ **La striceté doit être préservée** : l'invariant vérifié est « *le manifeste **de la
route** porte l'action* ». Sous `next@16`, l'équivalent exact est « *le manifeste **global**
porte l'action **et** sa table `workers` la rattache à la route `/debts`* ». Si la route **ne**
figure pas dans `workers`, le lecteur doit **renvoyer `null`** (donc l'assertion **rougit**) :
c'est ce qui rend le test **discriminant**.

### 2.3 Contrôle de non-affaiblissement

Contrôle **mécanique** attendu sur les fichiers modifiés :

```
git diff -U0 -- src/lib/__tests__/p51-http-proof.test.ts src/lib/__tests__/p52-http-proof.test.ts src/lib/__tests__/p72-http-proof.test.ts src/lib/__tests__/action-id-reader.ts
```

→ **aucune** ligne `expect(` modifiée, déplacée ni supprimée.

### 2.4 Rejouer les **3** preuves

Rejoue **`P51`**, **`P52`** et **`P72`** via le runner versionné :

```bash
BASE_URL=http://127.0.0.1:3113 scripts/replay-proofs.sh P51 P52 P72
```

Rapporte le résultat **chiffré** de chacune (tests verts / rouges) et `db:verify` après
chacune (**137/137** attendu).

## 3. Ce que tu ne fais pas

- Tu ne modifies **que** `src/lib/__tests__/**`. **Pas** `src/**` hors `__tests__`, **pas**
  `tests/**` (dépôt `p6-recette`), **pas** `scripts/**` (le runner est déjà correct), **pas**
  `package.json`, **ni** `next.config.mjs`, **ni** `tsconfig.json`, **ni** les fichiers
  contractuels. Tu ne committes pas.
- Tu ne modifies **aucune** assertion.
- Tu ne touches **ni** au code applicatif (le produit est conforme : c'est la **sonde** qui est
  périmée), **ni** aux verdicts des `AC` ni aux exigences.
- ⚠️ La campagne **réinitialise la base** : ne fais rien d'autre sur la base pendant le rejeu.

## 4. Contrôles (rapportés **chiffrés**)

`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm test` (**1 423** verts / **0** échec) ·
`npm run quality:all` (**exit 0**) · `npm run db:verify` (**137/137**) · les **3** preuves
rejouées (**chacune verte**, `db:verify` **137/137**).

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : sonde → `fichier:ligne` → avant → après (+ la **mesure** de ce que le
   HTML contient réellement sous `next@16`) ;
2. **Commandes et résultats chiffrés** + les **3** preuves rejouées ;
3. **Écarts et points à valider** ;
4. **Non fait** : ce qui reste et pourquoi.
