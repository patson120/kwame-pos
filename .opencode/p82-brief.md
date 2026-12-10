# Sous-lot `P8.2` — **Ancrage temporel des preuves** (la suite ne doit plus rougir par vieillissement)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **2ᵉ lot de la phase 8** (« Fiabilisation & closure »), ouverte le 03/12/2026.

## 1. Identité du sous-lot

- **ID** : `P8.2` — **2ᵉ lot de la phase 8**
- **Intitulé** : la suite de tests ne peut **plus** devenir rouge **par vieillissement** — un écart de preuve doit toujours signifier un **défaut produit**, jamais le passage du temps
- **Agent responsable** : `p2-stock` (auteur de la preuve `P2.3` et du seed des lots)
- **Anomalie traitée** : preuve **date-anchée** — `src/lib/__tests__/batch-scenario-proof.test.ts`, cas (a)
- **Exigences concernées** : `RG-005` (alerte J-30) `RG-006` (échelle de remise) `RG-004` `FCT-504` `NFR-05` `AC-14`

## 2. Le fait, en termes de boutique

Le constat a été fait **pendant la campagne de `P7.5`**, en rejouant les **40** fichiers de preuve : la
preuve `P23` est devenue **rouge** — **sans qu'aucune ligne de code n'ait changé**.

**Pourquoi.** Le `seed` (§ 14 du CDC) crée les dates de péremption **en relatif** :

```
{ productBarcode: "6134001234504", batchNumber: "LOT-NIDO-001",  quantity: 12, expirationOffsetDays: 30 },
{ productBarcode: "6134001234513", batchNumber: "LOT-YAOURT-001", quantity: 22, expirationOffsetDays: 20 },
{ productBarcode: "6134001234514", batchNumber: "LOT-FROMAGE-001", quantity: 9, expirationOffsetDays: 12 },
{ productBarcode: "6134001234515", batchNumber: "LOT-TOMATE-001", quantity: 18, expirationOffsetDays: 7  },
```

→ `prisma/seed.ts:467` : `const expirationDate = inDays(batch.expirationOffsetDays);`

La preuve, elle, asserte des **jours absolus** :

```ts
expect(nido?.daysRemaining).toBe(30);   // ligne 292
expect(yaourt?.daysRemaining).toBe(20); // ligne 310
expect(fromage?.daysRemaining).toBe(12); // ligne 319
expect(tomate?.daysRemaining).toBe(7);  // ligne 328
```

Le stock est donc **J-30 au moment du seed**, et **J-29 le lendemain**. La preuve devient donc rouge
**dès J+1** — et de plus en plus rouge ensuite (à J+8, `LOT-TOMATE-001` n'est plus « `expiring` » mais
« `expired` » : le statut, le taux de remise et le prix suggéré changent tous).

**Ce que cela coûte.** La preuve rouge **interdit de distinguer** deux choses qui doivent l'être :

| Ce que le rouge signifie | Ce qu'il **devrait** signifier |
| :--- | :--- |
| « le stock a été re-amorcé hier » | « le produit est défectueux » |

Un gardefou rouge pour une raison **hors produit** est un gardefou qu'on finit par ignorer : c'est
exactement ce qui rend un dossier de recette **non fiable**. Et la prochaine campagne de recette
terrain (`P8.1`) s'appuiera sur ces preuves : elles doivent **tenir**, pas « tenir sauf le jour où
l'on passe ».

## 3. Ce que tu dois livrer

### 3.1 La preuve `P23` doit devenir **indépendante du jour**

- `src/lib/__tests__/batch-scenario-proof.test.ts`, cas (a) : la référence temporelle doit être
  **ancrée sur les données**, pas sur « maintenant ».
- **Le service le permet déjà** : `computeExpiryAlerts(reference: Date = new Date())`
  (`src/server/stock/expiry.ts:125`) et `computeExpiryBadges(reference: Date = new Date())`
  (`src/server/stock/expiry.ts:207`). C'est le point d'entrée à utiliser.
- **La référence ancrée** se déduit de la **date de péremption stockée** : la **troncature** au jour
  de `expirationDate(LOT-NIDO-001)` **moins 30 jours** donne la date de référence du seed, et donc
  exactement les décalages **30 / 20 / 12 / 7** — **quand que la preuve s'exécute**. `daysUntil`
  (`src/server/stock/fefo.ts:90`) tronque les deux dates au jour local : la différence est donc
  **exacte**, sans arrondi, et sans dépendre de l'heure du seed.
- **Contrainte forte — la preuve doit rester une preuve.** Interdiction de la dérive
  « on asserts ce que la fonction retourne » : le cas (a) doit continuer à **prouver** la règle
  métier (fenêtre J-30, échelle de remise `≤ 7 j → 30 %` / `≤ 15 j → 20 %` / `≤ 30 j → 10 %`, plancher
  de rentabilité au prix d'achat, aucun lot au-delà de J-30 signalé). En particulier :
  - l'**échelle** doit rester **épinglée par des valeurs absolues** quelque part (par exemple une
    table de test sur `discountRateForDays` : `7 → 30 %`, `15 → 20 %`, `30 → 10 %`, `31 → aucun`) —
    sinon la preuve ne prouve plus l'échelle, elle ne prouve plus que la cohérence ;
  - les assertions de **statut** (`expiring` / `expired`), de **taux** et de **prix suggéré**
    doivent rester **absolues**, ou être recalées **explicitement** sur la valeur ancrée.
- **Verdict attendu du cas (a)** : la preuve passe **à l'identique** aujourd'hui **et** dans **6 mois**,
  et son **contenu métier** est **inchangé** (mêmes numéros de lot, mêmes écarts de jours **relatifs
  à la référence ancrée**, mêmes taux).

### 3.2 Le **balayage** du dépôt — les autres preuves datées

Cherche **toutes** les assertions du dépôt dont la valeur attendue dépend du **jour d'exécution**.
Inclus **au minimum** (liste de départ, mesurée par l'architecte — **à vérifier et à compléter**) :

| Fichier | État pressenti | Ce qu'il faut vérifier |
| :--- | :--- | :--- |
| `src/lib/__tests__/batch-scenario-proof.test.ts` | **cassé** (J+1) | à corriger (§ 3.1) |
| `src/lib/__tests__/batch-engine.test.ts` | **sain** — dates **fixes** (`at30`, `at5`) | à **confirmer** par lecture, et à signaler comme tel |
| `src/lib/__tests__/p37-credit-domain.test.ts` · `p41-domain.test.ts` · `p42c-domain.test.ts` · `p51-domain.test.ts` | à vérifier | aucune occurrence de `daysRemaining` : **à confirmer** par lecture |

Le balayage doit **couvrir** l'ensemble des fichiers de test du dépôt, y compris :
- toute assertion comparant une **date du seed** à « aujourd'hui » ;
- toute assertion sur un **nombre de jours** (`toBe(30)`, `toBe(7)`, `toBeLessThan(…)`) appliquée à une
  valeur calculée par le code à partir de `new Date()` ;
- tout test qui **crée** une donnée dépendante du jour (non seulement ceux qui l'**assertent**) — une
  donnée **créée** relativement à « maintenant » puis relue par une assertion absolue.

**Livrable du balayage** : un **tableau** dans ton rapport, avec une ligne par fichier de test
**concerné** : `fichier` · `cas` · `ce qui dépend du jour` · `action` (corrigé / sain par lecture /
hors périmètre). **Un fichier sain doit être signalé comme sain** : c'est ce qui prouve que le
balayage a été fait, et non deviné.

### 3.3 La **dente** — la preuve doit être **démontrée** insensible au calendrier

C'est le cœur du sous-lot, et c'est ce qui le distingue d'une simple correction de test.

- **Dente principale** : rejouer la preuve `P23` avec l'**horloge décalée** de **+45 jours**
  (`vi.setSystemTime(...)` / `vi.useFakeTimers()` — ou tout autre mécanisme **disponible dans la
  pile actuelle**, **zéro nouvelle dépendance**), et vérifier que la preuve **reste verte**.
  today, `+1 jour`, `+45 jours`, `+400 jours` : **4** exécutions, **4** vertes.
  - Si un décalage d'horloge s'avère **impossible** à obtenir de façon fiable dans la pile actuelle
    (base réelle, `new Date()` dans le service, timers de Vitest), **tu t'arrêtes et tu le signales**
    — ne construis pas une mécanique de test qui ne prouve rien.
- **Dente secondaire** : **neutraliser** l'ancrage (revenir à une référence « maintenant ») et vérifier
  que la preuve **devient rouge** — sinon le correctif ne prouve rien non plus. Mutation
  **temporaire**, **retirée** après constat, `git status` **vérifié**.

### 3.4 Le **gardefou** — la classe de défaut ne doit pas revenir

- Un **contrôle automatisé** qui **échoue** si une assertion **absolue** sur un nombre de jours
  réapparaît **sans** référence ancrée dans les fichiers de preuve concernés.
  Emplacement au choix : `scripts/` (dépôt `p6-recette` — **accord de l'architecte requis**, voir § 5)
  ou un fichier de test sous `src/lib/__tests__/` (dépôt `p1-socle` — **accord de l'architecte
  requis**, voir § 5). **Le choix t'appartient**, mais le contrôle doit être **exécutable par une
  commande** et **citable** dans le rapport.
- Il doit être **spécifique** : il **ne doit pas** signaler les tests **sains** (dates fixes,
  `at30`/`at5`) — un garde-fou qui hurle sur du sain est un garde-fou qu'on désactive.

## 4. Ce que tu ne fais pas

- Tu ne modifies **aucun** code de production (`src/server/**`, `src/app/**`, `src/components/**`) :
  la correction est **dans les preuves**, pas dans le produit. Si le produit a un défaut, tu le
  **signales** — tu ne le corriges pas dans ce sous-lot.
- Tu ne modifies **ni** `prisma/seed.ts` **ni** `prisma/schema.prisma` : le seed **relatif** est
  **voulu** (le stock doit être « frais » à chaque amorçage) ; c'est la **preuve** qui doit s'adapter.
- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`,
  `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`).
- Tu ne modifies **aucun** fichier de `docs/**` (dépôt `p6-recette`) : si un compteur ou une
  affirmation doit changer, tu le **signales** dans ton rapport.
- Tu ne touches pas aux preuves des autres agents sauf **accord explicite** (liste ci-dessous).
- Tu ne committes pas, tu ne pousses pas.

### Accords de dépôt demandés (accord de l'architecte, à consigner au § 5 de `SUIVI.md`)

| Dépôt | Titulaire | Accord demandé pour ce sous-lot |
| :--- | :--- | :--- |
| `src/lib/__tests__/batch-scenario-proof.test.ts` | `p1-socle` (`src/lib/**`) — mais **livrable de `P2.3`** | **accordé** : le fichier est le **livrable de `P2.3`**, dont tu es l'auteur · **périmètre strictement borné à ce fichier** + les **nouveaux** fichiers de test que tu crées pour `P8.2` (noms en `p82-*.test.ts`) |
| `scripts/` | `p6-recette` | **accordé** **si** tu y poses le garde-fou — **strictement borné** au **seul** fichier que tu crées |
| `locales/**` · `prisma/**` · `src/app/**` · `src/server/**` | divers | **aucun** accord, **aucune** écriture |

## 5. Décisions de l'architecte (`D1` → `D6`) — **imprératives**

- **D1 — La preuve doit rester une preuve.** Interdiction de la dérive « on asserte ce que la
  fonction retourne ». L'échelle de remise doit rester **épinglée** par des valeurs **absolues**
  (§ 3.1).
- **D2 — Zéro nouvelle dépendance** (`AGENTS.md` § 2) · TypeScript **strict** · **aucun** `any` ·
  **zéro** placeholder, **zéro** `TODO`, **zéro** `FIXME` (`NFR-05`, `AC-14`).
- **D3 — Le garde-fou doit être **spécifique** et **exécutable** : une commande, un résultat chiffré,
  et il doit **rester vert** sur le dépôt tel qu'il est livré.
- **D4 — La preuve doit **restaurer** l'état du seed** (le fichier le fait déjà : stocks, lots,
  dates de péremption, mouvements, journal) — ta correction **ne doit pas** laisser de trace.
  `npm run db:verify` doit rester à **137/137** après chaque exécution.
- **D5 — Aucun changement de comportement produit** : le correctif est **dans les preuves**.
- **D6 — Zéro commit, zéro push.** L'engagement est fait par l'architecte.

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` · `npm run quality:coverage` · `npm run quality:security` · `npm run quality:a11y` ·
`npm run quality:code` · `npm run quality:deadcode` · `npm run quality:docs` · `npm run quality:all` ·
`npm run db:verify` (**137/137**) · **ta preuve** (`P23_SCENARIO_PROOF=1 npx vitest run
src/lib/__tests__/batch-scenario-proof.test.ts`) · **les 4 exécutions à horloge décalée** (§ 3.3) ·
**le rejeu des 40 fichiers de preuve opt-in** (la preuve `P23` y figure — **elle doit y rester verte**) ·
**les non-régressions** : `P21_HTTP_PROOF=1` · `P23_SCENARIO_PROOF=1` · `P24_HTTP_PROOF=1` ·
`P25_HTTP_PROOF=1` · `P31_HTTP_PROOF=1` · `P32_HTTP_PROOF=1` · `P33_HTTP_PROOF=1` ·
`P34_HTTP_PROOF=1` · `P34B_HTTP_PROOF=1` · `P35_HTTP_PROOF=1` · `P36_HTTP_PROOF=1` ·
`P37_HTTP_PROOF=1` · `P38A_HTTP_PROOF=1` · `P38B_HTTP_PROOF=1` · `P38C_HTTP_PROOF=1` ·
`P41_HTTP_PROOF=1` · `P41BIS_HTTP_PROOF=1` · `P42A_HTTP_PROOF=1` · `P42B_HTTP_PROOF=1` ·
`P42C_HTTP_PROOF=1` · `P43_HTTP_PROOF=1` · `P43BIS_HTTP_PROOF=1` · `P44_HTTP_PROOF=1` ·
`P51_HTTP_PROOF=1` · `P52_HTTP_PROOF=1` · `P53_HTTP_PROOF=1` · `P61_HTTP_PROOF=1` ·
`P62_HTTP_PROOF=1` · `P62BIS_HTTP_PROOF=1` · `P71_HTTP_PROOF=1` · `P72_HTTP_PROOF=1` ·
`P73_HTTP_PROOF=1` · `P75_HTTP_PROOF=1`.

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`) ; après
> **tout** `npm run db:reset`, le redémarrer également. Les preuves **modifient** la base :
> `npm run db:verify` doit rester à **137/137** **après chacune**.

## 7. Ce que je veux lire dans ton rapport

1. **Le tableau de balayage** (§ 3.2) : chaque fichier de test du dépôt, avec son état — **y compris
   les fichiers sains**, dont il faut **prouver** qu'ils le sont.
2. **Les 4 exécutions à horloge décalée**, avec le **résultat chiffré** de chacune, et la **dente**
   (neutralisation de l'ancrage ⇒ preuve **rouge**) : c'est ce qui distingue une correction réelle
   d'un test qui a simplement été réécrit.
3. **La commande du garde-fou** et son **résultat** sur le dépôt livré.
4. **Ce que tu as refusé de faire** parce que la pile actuelle ne le permettait pas proprement.
