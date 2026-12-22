# Phase 11 — étape 2/4 : **parité du POS hors-ligne** (correctifs)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot `p3-caisse`** (dépôt `src/app/(pos)/**` + `src/components/pos/**`) — correctifs des
> écarts du POS, sur la base de l'audit `docs/PARITE_HORS_LIGNE.md` (531 lignes).

## 1. Rappel du cadre

Le **POS** doit vendre **hors-ligne** (`FCT-902` `NFR-02`, `FCT-903`). L'audit de parité
(`P11.1`) a rendu **13 parités · 5 parités partielles · 2 absentes** sur **20** actes, et **14**
écarts de comblement (**3** critiques, **6** importants, **5** mineurs). **Ta** part : les écarts
qui touchent le **chemin de vente** du POS.

## 2. Les écarts qui te reviennent — par priorité

### 🔴 `E1` — **une coupure réseau pendant l'encaissement perd la vente** (critique)

`src/components/pos/pos-payment-provider.tsx:1315-1319` : le `.catch()` pose
`saleError = "unknown"` et **abandonne** la vente — **ni** écriture serveur, **ni** file locale.
➜ **Correctif** : au lieu d'abandonner, basculer sur `recordOfflineSale()` (l'API existe déjà :
`src/lib/offline/offline-sale.ts` — UUID `offlineLocalId`, horodatage, snapshot du ticket, **écriture dans la
file Dexie**) et **signaler** la vente à l'utilisateur (« vente enregistrée hors-ligne »).
**Contraintes** : la vente **doit** rester **exactement** la même qu'en ligne (mêmes lignes,
mêmes totaux, même reçu § 13.1 — le module `offline-receipt.ts` le fait déjà) ; **ne** crée
**aucune** écriture serveur (garde-fou `D9` de la preuve `P51`) ; **ne** duplique pas la vente si
la requête a **peut-être** abouti (idempotence par `offlineLocalId` — voir `offline-sale.ts`) ;
le message d'erreur ne doit **plus** dire « inconnu ».

### 🟠 `E2` — le multi-modes n'est **pas** désactivé hors-ligne (important)

`src/components/pos/payment-panel.tsx` n'ignore pas l'état réseau : l'onglet MoMo/OM est
**actif** hors-ligne alors que le mode est **refusé** (`offline-sale.ts:139-143`) — l'utilisateur
découvre le refus **après** avoir composé son paiement.
➜ **Correctif** : hors-ligne, **désactiver explicitement** les onglets non pris en charge et
**afficher** la raison (une micro-légende, pas une erreur à l_LAST moment). Même traitement pour
le **crédit** (refusé hors-ligne).

### 🟠 `E3` — le message « PIN invalide » est **faux** hors-ligne (important)

`src/components/pos/pin-manager-provider.tsx:206`, `:249-252` : au-delà de 10 % de remise, le
**PIN Manager** est **impossible** hors-ligne, mais le message dit « PIN invalide » — l'utilisateur
croit avoir tapé un mauvais code alors que le réseau est coupé.
➜ **Correctif** : distinguer les deux causes — hors-ligne, le message doit dire que la remise
**supérieure à 10 %** exige le réseau (la règle `RG-010` / `SEC-02` reste inchangée en ligne).

### 🟡 `E4` — le **ticket suspendu** hors-ligne (mineur, **décidé : non implémenté**)

`pos-tickets-provider.tsx:352` : la suspension est **serveur** ; hors-ligne, le **brouillon**
(`offline-draft-sync.tsx`, `sessionStorage` + miroir `localStorage`) couvre le besoin « vente en
cours ». ➜ **Décision de l'architecte** : le ticket suspendu **n'est pas** requis hors-ligne
(cadrage : le brouillon est l'équivalent hors-ligne) — **tu ne l'implémentes pas** ; **signale-le**
dans ton rapport pour qu'il soit consigné comme écart assumé.

### 🟡 `E5` — le **squelette** de catalogue ne se déclenche jamais hors-ligne (mineur)

`src/components/pos/pos-terminal.tsx:361` ← `offline-catalog-provider.tsx:326-328` : hors-ligne,
le catalogue local est lu **synchronement** depuis Dexie → le squelette (pattern CDC `v2.32`
§ 4.3) ne s'affiche **jamais**. ➜ **Correctif** : déclencher le squelette sur la **lecture
Dexie** (une lecture Dexie est asynchrone : le squelette doit couvrir ce temps).

### 🟡 `E6` — l'**état vide** hors-ligne est **trompeur** (mineur, mais c'est de la deception)

`src/components/pos/product-grid.tsx:114-116` : hors-ligne, un catalogue local **vide** affiche
« *Aucun produit ne correspond à cette recherche* » — alors que la recherche n'a **rien** filtré :
le catalogue local est vide par construction (première visite, ou cache non synchronisé).
➜ **Correctif** : distinguer « *catalogue local indisponible* » de « *aucun résultat pour cette
recherche* » (le **même** état vide illustré, une **variante** de plus) — et proposer l'action
utile (« *synchroniser le catalogue* » / « *reconnecter* »).

### 🟡 `E7` — la tuile KPI « catalogue » est **figée** hors-ligne (mineur)

`src/components/pos/pos-kpi-row.tsx:51` : l'indice est figé sur `matchModes.all` — hors-ligne, la
tuile annonce un total qui ne correspond pas à ce que l'utilisateur voit.
➜ **Correctif** : aligner l'indice sur le **catalogue réellement affiché** (local hors-ligne).

## 3. Ce que tu ne fais pas

- Tu ne modifies **que** `src/app/(pos)/**` et `src/components/pos/**` (dépôt `p3-caisse`).
  **Tu ne modifies pas** `src/lib/offline/**` ni `src/components/offline/**` (dépôt `p5-offline`,
  traité **en parallèle**) : utilise les **API existantes**
  (`recordOfflineSale`, `offline-catalog`, `offline-draft`, `offline-receipt`,
  `useNetworkStatus`) — si un **ajout** d'API est nécessaire, **signale-le** au lieu de
  modifier le module.
- Tu ne modifies **ni** `locales/**` sans raison : les libellés FR/EN **doivent** exister des
  deux côtés (`locales/fr.json` + `locales/en.json`, **parité stricte**) — si tu ajoutes un
  libellé, ajoute-le dans **les deux** catalogues (c'est ton dépôt, avec accord).
- Tu ne modifies **ni** `prisma/**`, `package.json`, `next.config.mjs`, `tsconfig.json`,
  `scripts/**`, `tests/**`, ni les fichiers contractuels. Tu ne modifies **aucune** assertion de
  preuve ; si une preuve doit être **adaptée** (jamais affaiblie), **signale-le**.
- Tu ne changes **aucun** comportement **en ligne** (les **13** actes à parité doivent le rester).
- Tu ne committes pas, tu ne pousses pas.

## 4. Contrôles (rapportés **chiffrés**)

`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm run quality:a11y` (**0** anomalie) ·
`npm run quality:all` (**exit 0**) · `npm run quality:todos` (**0**) ·
`npm run quality:coverage` (**133** exigences) · `npm run quality:i18n`/parité des locales
(**identique**) · `npm test` (**1 476** verts / **0** échec) · `npx prisma validate` (**valide**).

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : écart (`E1`→`E7`) → `fichier:ligne` → avant → après → **comportement
   observable** ;
2. **Commandes et résultats chiffrés** (§ 4) ;
3. **Écarts et points à valider** : tout ce qui n'a **pas** pu être fait dans ton dépôt, et
   l'**API** à ajouter côté `p5-offline` si nécessaire ;
4. **Non fait** : ce qui reste et pourquoi.
