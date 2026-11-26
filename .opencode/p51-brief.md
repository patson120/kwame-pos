# Sous-lot `P5.1` — **Base locale Dexie.js & caisse hors-ligne**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P5.1` (phase 5 — Offline, PWA & synchronisation) — **premier lot de la phase 5**
- **Intitulé** : base de données locale Dexie.js (catalogue, clients, ventes), persistance immédiate, **caisse complète hors-ligne**.
- **Agent responsable** : `p5-offline`
- **Livrables CDC** : **5.1** (BDD locale) · **5.6** (caisse hors-ligne)
- **Exigences exactes** : `FCT-902` `NFR-02` `CTX-03` `RG-003` `RG-014` `RG-029` `I18N-03` `I18N-04` `FCT-407` `NFR-05` `NFR-07`

### Ce que le projet a DÉJÀ fait pour toi (ne le refais pas)

- **`dexie@4.4.7` est installé** (dépôt `p1-socle`) — **aucune** dépendance à ajouter.
- **Le Service Worker est déjà conçu pour l'offline** (`src/app/sw.ts`, CDC §4.1) : navigation en
  `NetworkFirst` (timeout **3 s**) avec repli sur le shell `/pos` **mis en cache** ; `POST`/`PUT`/
  `PATCH`/`DELETE` en **`NetworkOnly`** (donc **jamais** de double encaissement) ; `/api/**`, payloads
  RSC et préfetchs en `NetworkOnly` (« le Service Worker ne sert que la **coquille**, les données
  métier restent dans **Dexie/IndexedDB** » — `P5`). **Tu ne dois donc pas modifier le Service
  Worker** : la coquille hors-ligne est déjà acquise, **à charge de toi de la prouver**.
- **Le module pur du reçu** est `src/lib/pos-receipt.ts` (dépôt `p3-caisse`) : il contient
  `fitReceiptLine` et le composeur du reçu §13.1. Il est **pur** → utilisable **côté client**.

## 2. Décisions de l'architecte (`D1` → `D18`) — **impératives**

**D1 — Trois dépôts nouveaux, à toi.** `src/lib/offline/**` · `src/components/offline/**` ·
`src/server/offline/**` (ce dernier est **nouveau** : l'architecte l'ajoute à ton périmètre dans
`AGENTS.md` §5).

**D2 — Dépôts partagés : la liste ci-dessous est ACCORDÉE, et rien d'autre.**
`src/app/(pos)/pos/page.tsx` · `src/components/pos/pos-terminal.tsx` ·
`src/components/pos/pos-payment-provider.tsx` · `src/lib/pos-receipt.ts` (lecture seule) ·
`src/lib/pos-query.ts` (lecture seule). Tu y touches **uniquement** pour le câblage offline, et tu
**ne modifies aucun comportement en ligne**. Tout autre fichier d'un autre dépôt → tu t'arrêtes et
tu le signales (rapport §3).

**D3 — Schéma Dexie.** Tables : `products` · `categories` · `customers` · `pendingSales` ·
`drafts` (panier en cours) · `meta` (état de synchronisation). Règles : les **montants** sont des
**chaînes décimales** (jamais des nombres JS — `RG-014`) ; les **quantités** sont des nombres ; les
**dates** sont des chaînes ISO ; les **identifiants** sont des `cuid`/UUID stables.

**D4 — Le cache est COMPLET.** `FCT-902` exige « catalogue produits, clients et ventes fonctionnent
**100 % hors-ligne** ». Le cache local contient donc **tout** le catalogue (produits + catégories) et
**tous** les clients. Le téléchargement passe par une **Server Action** de ton dépôt
(`src/server/offline/**`) qui **réutilise** `listPosProducts` / `listPosCategories` côté serveur
(pagination existante, aucun filtre) — **aucune** requête Prisma dupliquée, **aucune** logique
métier reécrite.

**D5 — Réchauffement et fraîcheur.** Au montage de `/pos`, **en ligne**, le catalogue est téléchargé
s'il est absent ou **périmé**. Fenêtre de fraîcheur : **24 h** (constante documentée et testée) ;
la date de synchronisation est portée par `meta`. Aucun téléchargement si le cache est frais.

**D6 — La grille a UNE source, qui bascule.** Un `OfflineCatalogProvider` (client, `src/components/offline/`)
expose les produits, les catégories, le total, la pagination et le mode de correspondance :
- **en ligne** → les **props du serveur** (comportement actuel, strictement inchangé) ;
- **hors-ligne** → la **base locale**.

`pos-terminal.tsx` consomme ce provider au lieu des props directes. **Aucune régression en ligne** :
les preuves `P33`, `P34`, `P34B`, `P36`, `P37`… doivent rester vertes.

**D7 — Recherche locale aux MÊMES règles que le serveur.** Nom **ou** code-barres, **insensible à la
casse**, jokers SQL retirés, longueur bornée (`POS_SEARCH_MAX_LENGTH`), tri par **nom**, pagination
locale à `POS_PAGE_SIZE`. Le même module pur est partagé côté serveur et côté client.

**D8 — Persistance immédiate du panier.** `FCT-902` exige la « persistance immédiate » : le panier
en cours est écrit dans Dexie à chaque modification (table `drafts`) et **restauré** au rechargement.
Le ticket suspendu, déjà persisté par `pos-cart-storage.ts`, reste tel quel — **ne le duplique pas**.

**D9 — La vente hors-ligne est une ÉCRITURE LOCALE, pas une vente serveur.** Avant l'appel à
`validatePosSaleAction`, le client vérifie l'état réseau. **Hors-ligne** : la vente est écrite dans
`pendingSales` avec `localId` (UUID), `payload` (le `SaleRequestView` **tel quel**), `createdAt`,
`status: "pending"`, `cashierName`, `total`. **Aucune** écriture serveur, aucun appel à l'action.
L'interface affiche une confirmation **explicite** : « Vente enregistrée hors-ligne — elle sera
synchronisée au retour du réseau ». L'indicateur réseau permanent est `P5.3`, mais ce **message** est
obligatoire dès `P5.1`.

**D10 — Idempotence.** `localId` est la clé d'idempotence de la vente locale : une vente en attente
ne peut être réémise qu'une seule fois. `P5.1` **n'envoie rien** (l'envoi est `P5.2`) : **réserve**
— pour que le serveur puisse **ignorer** un doublon après un envoi interrompu, `P5.2` devra probablement
ajouter un champ d'idempotence à `Sale` (amendement CDC) → à arbitrer en `P5.2`, pas ici.

**D11 — Stock hors-ligne : local,.decrémenté, borné.** Hors-ligne, le stock affiché vient du cache
local et est **décrémenté localement** par les ventes en attente. Une vente dont le stock local est
insuffisant est **refusée** (`stock-unavailable`). La **décomposition carton** et le **FEFO** ne sont
**pas** rejoués hors-ligne (ils exigent le serveur) : la réconciliation se fait à la synchronisation
(« dernier horodatage gagne », `P5.2`).

**D12 — Hors-ligne, le paiement en ESPÈCES seul.** Le terminal MoMo/Orange Money **est** un terminal
réseau : hors-ligne il est indisponible. Le **crédit** est **refusé** hors-ligne : `RG-015` impose le
contrôle du plafond de crédit, qui exige le serveur — le Refuser est la seule lecture **sûre**. Les
modes hors-ligne sont annoncés **explicitement** dans l'interface (et non Proposal silencieusement
absents). *Arbitrage à ratifier.*

**D13 — Le reçu hors-ligne est composé par le MÊME code que le reçu serveur.** Tu réutilises
`src/lib/pos-receipt.ts` (module **pur**, lecture seule pour toi) : le format `§13.1` (42 colonnes)
est donc **identique**, sans aucune réimplémentation. Tu construis l'objet « vente » attendu par le
composeur à partir de la vente locale. Le reçu **définitif** est régénéré par le serveur après
synchronisation.

**D14 — Le client et les debts hors-ligne.** Le carnet clients est servi par la **base locale** hors
ligne. Une vente à crédit hors-ligne est **refusée** (cf. `D12`) : **aucune** dette locale n'est à
gérer en `P5.1`.

**D15 — Le client est seul juge de l'état réseau.** `navigator.onLine` **plus** les événements
`online` / `offline`. Le mode retenu est **explicite** dans l'interface (bandeau), et le source de
vérité du catalogue bascule **sans rechargement**.

**D16 — `0` régression en ligne.** Le chemin **en ligne** doit être **strictement** identique à
aujourd'hui : mêmes props, mêmes requêtes, mêmes résultats. Toute divergence en ligne est un défaut
bloquant.

**D17 — Aucune dépendance supplémentaire.** `dexie` est déjà là. Pas de `idb`, pas de `workbox-window`,
pas de bibliothèque de synchronisation.

**D18 — Tests.** `src/lib/__tests__/p51-*.test.ts` (domaine + service) et une **preuve HTTP opt-in**
`P51_HTTP_PROOF=1` (voir §3).

## 3. Tests attendus

- **domaine** (`p51-domain.test.ts`) : schéma Dexie (tables, index) · **règles de recherche locale**
  (nom **ou** code-barres, casse, jokers, borne de longueur, tri, pagination) · **décrément** local du
  stock · **sérialisation** d'une vente locale (montants en chaînes, dates ISO) · **fraîcheur** du cache
  (24 h) · **idempotence** (`localId` stable, vente en attente émise une seule fois).
- **service** (`p51-service.test.ts`) : écriture et relecture des tables locales (catalogue, clients,
  ventes en attente, panier) · **persistance immédiate** (chaque modification du panier est
  immédiatement persistée) · **choix de la source** (en ligne → serveur ; hors-ligne → local) ·
  **refus** hors-ligne : stock local insuffisant · paiement non-espèces · crédit · **0 écriture
  serveur** dans le chemin hors-ligne (compteurs de lignes inchangés, **0** audit).
- **preuve HTTP opt-in** `P51_HTTP_PROOF=1` :
  (a) **en ligne**, la page `/pos` rend **exactement** le catalogue serveur (aucune divergence) ;
  (b) la **coquille hors-ligne** est servie (le SW rend `/pos` depuis le cache) ;
  (c) **hors-ligne**, la grille lit la **base locale** (produits du cache rendus) ;
  (d) **hors-ligne**, une vente est **écrite localement** et **jamais** sur le serveur (**0** vente
  créée en base) ;
  (e) le message de confirmation hors-ligne est **présent** ;
  (f) le **reçu local** respecte le format `§13.1` (largeur **42** colonnes) ;
  (g) **en ligne**, tout le comportement antérieur est **intact** (non-régression).
- **non-régression** : `P33` (14/14) · `P34` (8/8) · `P34B` (7/7) · `P36` (12/12) · `P37` (10/10) ·
  `P38A` (9/9) · `P38B` (5/5) · `P38C` (7/7) · `P41BIS` (5/5) · `P43` (7/7) · `P43BIS` (6/6) ·
  `P44` (6/6) · reçu de vente **783 octets**.

## 4. Dépendances livrées

`P3.8a`/`P3.8b` (ventes, `SaleItem.unitCost` figé, reçu §13.1) · `P3.1`/`P3.2` (grille, panier,
scan) · `P3.6`/`P3.7` (modes de paiement) · `P4.1` (carnet clients) · `P1.5` (Service Worker,
`injectManifest`) · `P1.3` (i18n).

## 5. Périmètre

**Écriture autorisée** : `src/lib/offline/**` · `src/components/offline/**` · `src/server/offline/**` ·
`src/lib/__tests__/p51-*.test.ts` · `locales/fr.json` et `locales/en.json` (namespace **`offline`**
uniquement) · **dépôts partagés accordés (`D2`)** : `src/app/(pos)/pos/page.tsx`,
`src/components/pos/pos-terminal.tsx`, `src/components/pos/pos-payment-provider.tsx`.

**Interdit** : `prisma/**` (aucune migration, aucun changement de schéma) · `scripts/**` ·
`src/app/sw.ts` et `src/app/serwist*` (le SW est **déjà** conforme — §1) · `src/server/{cash,sales,stock}/**`
(sauf **lecture** via les fonctions existantes) · `src/app/(pos)/**` hors `pos/page.tsx` ·
`src/components/pos/**` hors les 2 fichiers accordés · `src/lib/pos-*.ts` hors `pos-receipt.ts` et
`pos-query.ts` (lecture seule) · `src/middleware.ts` · `src/server/auth/**` · `package.json` ·
documents contractuels · `PLAN.md` · `SUIVI.md` · `AGENTS.md` · `vitest.config.ts`.

Si tu dois **modifier** un autre fichier : **tu t'arrêtes et tu le signales** (rapport §3).

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0 occurrence**) · `npm run db:verify` (**137/137** — doit rester
inchangé) · parité i18n (strictement FR = EN) · format **canonique** des deux catalogues ·
preuve `P51` (opt-in) · non-régression (liste du §3).

> **Protocole** : après `npm run build`, **redémarrer le serveur** (`npm run start` en tâche de fond ;
> `.opencode/serve.sh` arrête `next-server` **et** `next start`, puis attend le HTTP 200). Après
> **tout** `npm run db:reset`, **redémarrer le serveur**. Les preuves se rejouent **une par une**.

## 7. Rapport (4 parties)

1. **Traçabilité** : `FCT-902` `NFR-02` `CTX-03` `RG-003` `RG-014` `RG-029` `I18N-03` `I18N-04`
   `FCT-407` `NFR-05` `NFR-07` → `fichier:ligne` → implémentation, + conformité `D1`→`D18` point par
   point.
2. **Commandes exécutées et résultats chiffrés** (dont le déroulé des tests et la **preuve
   chiffrée** que le chemin en ligne n'a pas divergé).
3. **Écarts et points à valider** restants (ou « aucun ») — en reprenant explicitement `D12`
   (espèces seul hors-ligne) et `D13` (reçu local par le module pur).
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`.
