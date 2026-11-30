# Sous-lot `P7.2` — **Encaissement d'un remboursement de dette depuis `/debts`**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P7.2` — **2ᵉ lot de la phase 7** (Durcissement métier & ergonomie de terrain)
- **Intitulé** : un remboursement de dette client est **encaissable depuis l'écran `/debts`**, sans quitter l'écran
- **Agent responsable** : `p4-client` (dépôts `src/app/(admin)/**` · `src/server/customers/**` · `src/components/customers/**`)
- **Anomalie levée** : `AN-P6.2BIS-1` (`docs/RECETTE.md` § 4.3)
- **Exigences concernées** : `FCT-703` · `FCT-704` · `RG-017` · `SEC-01` (+ `NFR-03`, `CTX-04`, `RG-001`, `FCT-105`, `FCT-805`)
- **Amendement CDC** : **aucun** — ce sous-lot ne crée **aucune** exigence et ne modifie **aucun** compteur. Il **complète** la livraison de `FCT-704` à l'écran `/debts`.

## 2. Le problème, en termes de boutique

L'écran **`/debts`** — le carnet de dettes — est aujourd'hui un **écran de lecture** : il affiche la liste
triable 🟢🟡🔴, la jauge de plafond et la relance WhatsApp, mais **pas** le bouton d'encaissement. Pour
enregistrer un remboursement, le gérant doit **quitter** cet écran et aller sur `/customers` (le carnet
complet), retrouver le client dans une liste, ouvrir sa fiche, puis encaisser.

**Pourquoi c'est le geste qui coûte du temps en boutique** : le carnet de dettes est l'écran que le gérant
consulte **en fin de journée** (« qui me doit quoi ? »). Chaque encaissement impose un **aller-retour** vers
un autre écran et une **recherche** dans une autre liste — le chemin est ouvert en permanence, mais le
remboursement n'y est pas.

**La cause technique est déjà établie et documentée** (`docs/RECETTE.md` § 4.3) : le carnet de dettes est
rendu par **deux** écrans (`/customers` et `/debts`) ; l'action d'encaissement était importée par un
**composant client** (`src/components/customers/customer-debts-panel-refund.tsx`, `"use client"`) qui
importait le module `"use server"` `src/server/customers/actions.ts`. Next.js **extrait alors le manifeste
d'actions dans un chunk commun** aux deux écrans : le manifeste de `/customers` quittait son bundle, et les
preuves `P41`/`P42A` — qui lisent l'identifiant de l'action **dans le build** — ne pouvaient plus
s'exécuter. Le correctif livré en `P6.2 bis` fut donc un **contournement** : `/debts` est resté en lecture.

**Le correctif de fond** est le découpage du module d'actions : l'action d'encaissement vit dans un module
`"use server"` **dédié**, et l'**injection** se fait **côté serveur** (page), jamais depuis un composant
client. Le client ne reçoit plus d'action : il reçoit une **fonction** d'injection.

## 3. Ce que tu dois livrer

### 3.1 Le découpage — **un module `"use server"` dédié**

- `recordDebtPaymentAction` **quitte** `src/server/customers/actions.ts` pour un module **dédié**, par
  exemple `src/server/customers/debt-payment-actions.ts` (`"use server"`), qui n'exporte que cette action.
- Les trois autres actions du carnet (`createCustomerAction`, `updateCustomerAction`,
  `deleteCustomerAction`) **restent** dans `src/server/customers/actions.ts` : **rien** de ce qui est livré
  ici ne les concerne.
- **Aucun** composant **client** ne doit importer un module `"use server"` : l'injection de l'action se fait
  depuis la **page** (composant serveur), qui passe la fonction au composant client via une prop.
- Conséquence attendue : `src/components/customers/customer-debts-panel-refund.tsx` n'a plus de raison
  d'être (il n'est plus qu'un passe-plat d'injection). **Supprime-le** si plus rien ne le référence, ou
  **transforme-le en composant serveur** qui se contente de relayer la prop — mais **jamais** en composant
  client qui importerait l'action. **Vérifie** qu'aucune autre référence ne subsiste (source, docs, tests) et
  **signale** celles que tu ne peux pas toucher (ex. `docs/`) au lieu de les laisser incohérentes.

### 3.2 L'injection — **les deux écrans**, même action, permissions inchangées

- `/customers` (`src/app/(admin)/customers/page.tsx`) et `/debts` (`src/app/(admin)/debts/page.tsx`)
  injectent **la même** action au carnet.
- `canRefund` est calculé **côté serveur**, à partir de la session (`canRecordDebtPayment(user.capabilities)`)
  — **jamais** décidé par le client.
- **Les garde-fous serveur sont inchangés** : permission `debts` (`canRecordDebtPayment`, appliquée dans le
  service `src/server/customers/debt-refund-service.ts`), **caisse ouverte obligatoire**, modes
  `CASH`/`MoMo`/`Orange Money`, **référence obligatoire** pour les modes mobiles, montant **borné** au solde
  restant dû, statut `PARTIAL`/`PAID`, **flottant** MoMo/OM incrémenté, espèces entrant par un mouvement
  `PAY_IN` (`RG-022`), écriture en **une seule transaction** (dette + paiement + caisse + flottant + audit
  — `RG-001`), reçu `§13.4` **relu en base** (`FCT-704`, CDC v2.22).
  **L'interface n'est jamais le garde-fou** (`NFR-03`) : l'accès à `/debts` ne doit **pas** élargir qui
  peut encaisser — la permission requise est `debts`, celle que porte déjà `/debts`.
- Le dialogue de remboursement reste un **composant** (pas une route) et le reçu reste **imprimable** depuis
  `/debts` (`FCT-406` : l'impression n'est **pas** bloquante).
- Le reste de l'écran `/debts` **ne bouge pas** : liste triable 🟢🟡🔴, jauge de plafond, relance
  WhatsApp, tri appliqué **en base** via `?sort=…`, total des restes dus (`FCT-703`).

### 3.3 Le durcissement des preuves `P41` / `P42A` — **obligatoire**

Les deux preuves lisent l'identifiant de l'action **dans le build** (`readActionId`, qui cherche le marqueur
`.then(e=>e.<action>)` puis l'identifiant hexadécimal qui le précède, dans le **bundle de la route**). C'est
précisément ce qui a cassé.

- **Durcis** `readActionId` : la recherche doit aboutir même si le manifeste d'actions est **extrait dans un
  chunk** (bundle de la route **puis** chunks du serveur référencés par ce bundle, ou à défaut l'ensemble
  des chunks serveur). Une preuve qui casse au prochain réagencement du bundler est une preuve **fragile** :
  rends-la **robuste**, et **échoue** si l'action est introuvable **partout** (l'échec doit rester un échec
  franc, pas une comparaison à vide).
- **Aucun** verdict existant ne change : les cas et assertions de `P41` (6/6) et `P42A` (5/5) restent
  **inchangés** — seule la **robustesse de la localisation** de l'action évolue.

### 3.4 La preuve — **nouvelle**, HTTP, avec des dents

`src/lib/__tests__/p72-http-proof.test.ts`, activée par `P72_HTTP_PROOF=1`, dans le style des preuves
existantes (`P42A`, `P71`). Elle couvre :

1. un remboursement est **encaissable depuis `/debts`** : appel HTTP de la Server Action **depuis la route
   `/debts`** (session `MANAGER` ou `ADMIN`), avec une dette **non soldée** ;
2. la dette passe à `PARTIAL` (ou `PAID`), le **solde restant dû** est **figé** et le **reçu** (`§13.4`) est
   renvoyé par l'action ;
3. l'écriture est **atomique** : mouvement de caisse (`PAY_IN` pour les espèces), **flottant**, paiement et
   trace d'audit `DEBT_PAYMENT_RECORDED` présents **ensemble** ;
4. **atomicité** : un remboursement **refusé** (caisse **fermée**, ou montant **supérieur** au solde dû) ne
   laisse **ni** paiement **ni** mouvement **ni** trace ;
5. **permission** : un profil **sans** la permission `debts` n'accède pas à `/debts` (**403** ou redirection
   vers `/unauthorized`) et l'action **refuse** l'appel sans la permission ;
6. **non-régression** : `/customers` reste **intact** (le carnet, la fiche, la relance WhatsApp) et
   `/debts` rend toujours la **liste**, la **jauge** et le **total**.

**Dents** : prouve par **mutation contrôlée** que la preuve **échoue** si le correctif est absent — par
exemple : l'action n'est plus injectable depuis `/debts` (le bouton disparaît) ou le module `"use server"`
dédié n'est plus importé par la page. Mutation **temporaire**, **retirée** après constat, `git status`
vérifié.

### 3.5 Ce que tu ne touches pas

`docs/**` · `scripts/**` · `tests/**` · `locales/**` · `prisma/**` · `package.json` · `src/server/audit/**` ·
`src/app/(admin)/admin/**` · `src/app/(admin)/debts/**` non — celui-là **est** dans ton périmètre ·
`src/components/admin/**` · `src/middleware.ts` · `src/lib/shell/**`.

- **`docs/DURCISSEMENT.md`**, **`docs/RECETTE.md`**, **`docs/COUVERTURE.md`** sont le dépôt de `p6-recette` :
  tu **n'y écris pas**. Tu **signales** précisément ce qu'il faut y écrire (action, fichier, ligne, famille,
  compteurs, statut de `AN-P6.2BIS-1`) dans ton rapport — je le délègue à `p6-recette` juste après ton lot.
- Si une **clé i18n** manque (le bouton « Rembourser » et le dialogue existent déjà pour `/customers` : tu
  peux **réutiliser** les clés existantes, c'est le bon réflexe), **signale-le** : je demanderai la clé à
  `p1-socle`. Tu n'écris pas dans `locales/**`.

## 4. Décisions de l'architecte (`D1` → `D8`) — **imprératives**

- **D1 — Tu n'écris que dans tes dépôts** : `src/app/(admin)/**` · `src/server/customers/**` ·
  `src/components/customers/**` · `src/lib/__tests__/**` (tes preuves). Tu **peux lire** tout le dépôt. Si un
  contrôle exige d'écrire ailleurs, tu **t'arrêtes** sur ce point et tu le **signales**.
- **D2 — Le module `"use server"` est dédié et l'injection est serveur.** Aucun composant client
  n'importe un module `"use server"`. C'est la **seule** façon de ne pas re-créer le chunk commun qui a
  cassé `P41`/`P42A`.
- **D3 — Permissions inchangées.** `/debts` ne doit **pas** élargir l'accès à l'encaissement : la permission
  requise reste `debts`, vérifiée **dans le service**. Aucune nouvelle capability, aucune nouvelle
  permission.
- **D4 — Une seule action, deux écrans.** `/customers` et `/debts` encaissent **par la même action** : pas de
  doublon, pas de variante « rapide ».
- **D5 — Zéro changement de schéma, zéro nouvelle dépendance, TypeScript strict.** `AuditLog.action` reste
  un `String` libre ; `DEBT_PAYMENT_RECORDED` existe déjà.
- **D6 — Zéro placeholder, zéro `TODO`, zéro `FIXME`, zéro code mort** (`NFR-05`, `AC-14`).
- **D7 — Les preuves existantes restent vertes** : `P41` **6/6** · `P42A` **5/5** · `P42B` **6/6** ·
  `P42C` **6/6** · `P43` **7/7** · `P43BIS` **6/6** · `P44` **6/6** · `P62BIS` **6/6** · `P71` **5/5** · et
  l'ensemble de la suite (`npm test`).
- **D8 — Rapport en 4 parties** (`AGENTS.md` § 4) : ① tableau de traçabilité (`FCT-703` `FCT-704` `RG-017`
  `SEC-01` `NFR-03` → `fichier:ligne` → ce qui est implémenté ou **prouvé**) · ② commandes exécutées et
  résultats **chiffrés** · ③ écarts et points à valider (gravité + propriétaire) · ④ non fait.

## 5. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` · `npm run quality:coverage` · `npm run quality:security` · `npm run quality:a11y` ·
`npm run quality:code` · `npm run quality:deadcode` · `npm run quality:docs` · `npm run quality:all` ·
`npm run db:verify` (**137/137**) · **ta preuve** (`P72_HTTP_PROOF=1`) · les preuves de non-régression
`P41_HTTP_PROOF=1`, `P42A_HTTP_PROOF=1`, `P42B_HTTP_PROOF=1`, `P42C_HTTP_PROOF=1`, `P43_HTTP_PROOF=1`,
`P43BIS_HTTP_PROOF=1`, `P44_HTTP_PROOF=1`, `P62BIS_HTTP_PROOF=1`, `P71_HTTP_PROOF=1`.

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`) ; après **tout**
> `npm run db:reset`, le redémarrer également. La base doit être démarrée (`scripts/db.sh status`).
> **Attention** : les identifiants d'action lus dans le build **changent** quand le code change : ré-extrais-les
> et **mets à jour** les constantes correspondantes des proofs si elles deviennent fausses.

## 6. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `PLAN.md`,
  `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`).
- Tu ne touches **ni** au schéma Prisma, **ni** à `prisma/seed.ts`, **ni** à `locales/**`.
- Tu ne valides **aucun** `AC-xx` et tu ne modifies aucun verdict.
- Tu ne committes pas.
- Tu n'ajoutes **aucune** fonctionnalité en dehors de l'encaissement : pas de recherche, pas de filtres, pas
  d'export, pas de nouveau rapport.
