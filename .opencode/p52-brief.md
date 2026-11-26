# Sous-lot `P5.2` — **File de synchronisation & résolution de conflit**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P5.2` (phase 5 — Offline, PWA & synchronisation)
- **Intitulé** : file de synchronisation horodatée, poussée des ventes hors-ligne au serveur, résolution de conflit « dernier horodatage gagne » pour le stock.
- **Agent responsable** : `p5-offline`
- **Livrable CDC** : **5.2** (file de synchronisation) · **5.3** (résolution de conflit)
- **Exigences exactes** : `FCT-903` `NFR-02` `RG-001` `RG-003` `SEC-01` `RG-025` `RG-029` `I18N-03` `I18N-04`

### Amendement **CDC v2.26** — **déjà appliqué par l'architecte** (aucune action de ta part)

- **Schéma Prisma v2.16** : le champ **`Sale.offlineLocalId String? @unique`** est **déjà en base**
  (migration `20261126094500_add_sale_offline_local_id`, **appliquée**, `db:verify` **137/137**).
- **8 règles normatives** sont portées à `FCT-903` dans le CDC (lis-les : §7 du CDC, Module 9).
- **AUCUNE** migration supplémentaire, **AUCUN** autre changement de schéma, **AUCUN** compteur modifié.

## 2. Décisions de l'architecte (`D1` → `D16`) — **impératives**

**D1 — La poussée RÉUTILISE le service de vente existant.** Le client appelle l'action de vente
**déjà livrée** (`validatePosSaleAction`) avec le `SaleRequestView` **stocké tel quel** dans
`pendingSales`. **Aucun** nouveau chemin de vente, **aucune** nouvelle logique d'encaissement : le
serveur reste le seul maître (une seule transaction, `RG-001`).

**D2 — La clé d'idempotence est `Sale.offlineLocalId`.** À la poussée, le serveur écrit le
`localId` local sur la vente. Si une vente portant **le même** `offlineLocalId` existe déjà, le
serveur la **renvoie** (`already-synced`) et **n'en crée pas** une seconde. Le contrôle est fait
**dans** la transaction, et l'unicité est garantie par la base (`@unique`).

**D3 — L'instant de la vente est celui de la vente hors-ligne.** Le payload local contient
`createdAt` (instant de la vente, horloge du poste) ; le serveur l'écrit dans **`Sale.soldAt`**.
`Sale.createdAt` reste l'**horodatage serveur de la synchronisation** : les deux faits sont
distincts et **tous deux** conservés. Le service de vente doit donc **accepter** un `soldAt` et un
`offlineLocalId` fournis — **dépôt partagé accordé** (voir §5).

**D4 — Conflit de stock : le fait le plus récent l'emporte.** Pour chaque ligne poussée, le serveur
compare l'instant de la vente **hors-ligne** avec la date de la **dernière écriture de stock** du
produit. Si un mouvement de stock **postérieur** à l'instant de la vente existe, le serveur gagne :
la ligne est **refusée** (`stock-conflict`). Sinon, la ligne est appliquée normalement (FEFO,
décomposition carton). Règle générale : **le stock du serveur est la source de vérité** (`RG-003`).

**D5 — La vente est enregistrée PARTIELLEMENT, l'écart est EXPLICITE.** Les lignes refusées sont
**retirées** de la vente enregistrée ; la vente est donc créée **sans** elles, avec le **total
réellement enregistré**. L'**écart** (montant encaissé hors-ligne − montant enregistré) est :
- **rapporté au caissier** (overlay explicite : « 1 article non repris : stock modifié pendant la
  coupure — 3 500 FCFA à rembourser ») ;
- **tracé** dans `AuditLog` : action **`OFFLINE_SALE_PARTIAL`**, détail en **liste blanche**
  (`{ localId, invoiceNo, tenderedAmount, recordedAmount, differenceAmount, refusedLines }`) ;
- **signalé à l'écran** du dashboard par un **badge** d'anomalie (le module analytics de `P4.3` est
  en lecture seule : tu n'ajoutes **que** le badge, pas de nouvelle carte).

**D6 — La vente locale ne part qu'UNE fois.** Le client ne marque la vente `sent` qu'après une
**réponse** réussie. En cas d'échec réseau, elle reste `pending` et sera **rejouée**. En cas de
réponse `already-synced`, `partial` ou `conflict`, elle passe à un état **terminal** et **n'est plus
rejouée**.

**D7 — Ordre chronologique.** Les ventes sont poussées dans l'ordre de leur `createdAt` **croissant**
(les faits dans l'ordre où ils ont eu lieu).

**D8 — Quand pousser.** Au retour du réseau (événement `online`), au **démarrage** de l'application,
et **périodiquement** tant qu'il reste des ventes en attente. **Jamais** deux poussées **concorrentes** :
un verrou simple (drapeau + promesse en cours) suffit.

**D9 — Le shift clos APRÈS la vente n'empêche pas la vente.** Si le shift enregistré a été **clos**
mais que l'instant de la vente est **compris dans sa fenêtre** (`openedAt ≤ soldAt ≤ closedAt`), la
vente est **rattachée à ce shift** (la vente a eu lieu pendant l'ouverture). Si l'instant de la vente
est **hors** de la fenêtre, la vente est **refusée** (`shift-closed`) et reste **pending** côté
client, avec la raison affichée.

**D10 — Les prix et les marges sont RECALCULÉS par le serveur.** Le payload local porte les prix
**vus par le caissier** ; le serveur les **ignore** et recalcule depuis le catalogue (le serveur est
maître des prix et du coût de revient). Si le prix a changé pendant la coupure, c'est le **prix du
serveur** qui s'applique — et l'écart est **visible** dans la vente enregistrée.

**D11 — Le stock local est réaligné après la poussée.** La réponse de la poussée renvoie les
**niveaux de stock** des produits concernés (valeurs **serveur**) ; le client **met à jour** son
cache local. Le stock local suit donc le serveur — jamais l'inverse.

**D12 — Aucune dette hors-ligne.** Le crédit est refusé hors-ligne (`P5.1`) : la synchronisation
n'a donc **aucune** dette à créer ni à réconcilier.

**D13 — Flottants et caisse.** Une vente hors-ligne est encaissée en **espèces** : elle n'affecte
**ni** le flottant MoMo/OM, **ni** un mouvement de caisse à la date de la vente. Elle est en
revanche **comptée** dans le **Rapport Z** du shift à la date de la **synchronisation** (les ventes
sont rattachées au shift et à leur `soldAt`).

**D14 — L'indicateur « N ventes en attente »** lit `pendingSales` où `status = "pending"` — le
compteur est déjà exposé par `P5.1` (`catalog.pendingCount`) ; `P5.3` l'affichera.

**D15 — Un seul état d'avancement par vente locale.** Les états sont : `pending` (à pousser) ·
`sending` (en cours) · `sent` (poussée et enregistrée) · `partial` (poussée, lignes refusées) ·
`conflict` (refusée par le serveur). Le compteur « N ventes en attente » ne compte que `pending`.

**D16 — Aucune régression en ligne.** Le chemin **en ligne** est **strictement** inchangé : une vente
faite avec le réseau disponible ne passe **jamais** par la file locale.

## 3. Tests attendus

- **domaine** (`src/lib/__tests__/p52-domain.test.ts`) : règles de **conflit de stock** (comparaison
  des horodatages : postérieur → refus ; antérieur ou égal → application) · calcul de l'**écart**
  (montant encaissé − montant enregistré) · **état** de la vente locale et ses transitions ·
  **ordre chronologique** de la file · **verrou** de poussée concurrente.
- **service** (`src/lib/__tests__/p52-service.test.ts`) : la poussée crée **exactement une** vente
  serveur · une **seconde** poussée de la même vente locale **ne crée rien** (`already-synced`) et la
  première vente est **inchangée** · le `soldAt` enregistré est l'instant **local**, et le `createdAt`
  est l'instant **serveur** · une ligne en conflit de stock est **refusée** et l'**écart** est
  **tracé** (`OFFLINE_SALE_PARTIAL`) · le shift clos **après** la vente accepte la vente ; un shift
  clos **avant** la vente la refuse (`shift-closed`) · les **flottants** et la **caisse** sont
  **inchangés** par la synchronisation.
- **preuve HTTP opt-in** `P44_HTTP_PROOF=1` inchangée + **preuve `P52_HTTP_PROOF=1`** :
  (a) **5** ventes hors-ligne poussées → **5** ventes serveur, **mêmes totaux**, **aucun** article
  perdu (le critère de la **gate P5**) ; (b) le `db:verify` reste à **137/137** ; (c) une **seconde**
  poussée des mêmes ventes locales ne crée **aucune** vente supplémentaire ; (d) le stock serveur est
  **réaligné** et le cache local suit ; (e) l'**écart** partiel est **affiché** au caissier et
  **tracé**.
- **non-régression** : `P51` (10/10) · `P44` (6/6) · `P43BIS` (6/6) · `P43` (7/7) · `P38C` (7/7) ·
  `P38B` (5/5) · `P38A` (9/9) · `P37` (10/10) · `P36` (12/12) · `P34B` (7/7) · `P34` (8/8) ·
  `P33` (14/14) · reçu de vente **783 octets**.

## 4. Dépendances livrées

`P5.1` (base locale, `pendingSales`, `localId`, `soldAt` local, refus hors-ligne) · `P3.8a`
(`validatePosSaleAction`, transaction unique `RG-001`) · `P2.2`/`P2.3` (décomposition carton, FEFO,
mouvements de stock) · `P3.5` (shifts, `expectedCash`) · `P4.3` (module analytics, pour le badge
d'anomalie).

## 5. Périmètre

**Écriture autorisée** : `src/lib/offline/**` · `src/components/offline/**` · `src/server/offline/**` ·
`src/lib/__tests__/p52-*.test.ts` · `locales/fr.json` et `locales/en.json` (namespaces **`offline`**
et **`analytics`** uniquement).

**Dépôts partagés ACCORDÉS** (liste stricte) : `src/server/sales/sale-service.ts` et
`src/server/sales/sale-actions.ts` (pour accepter `soldAt` et `offlineLocalId` en entrée et
**renvoyer** une vente déjà synchronisée) · `src/server/sales/sale-audit.ts` (nouvelle action
`OFFLINE_SALE_PARTIAL`) · `src/components/analytics/analytics-dashboard-view.tsx` (badge d'anomalie)
· `src/components/offline/**` (déjà à toi).

**Interdit** : `prisma/**` (le champ est **déjà** en place : **aucune** migration) · `scripts/**` ·
`src/app/sw.ts` · `src/server/{cash,stock}/**` · `src/app/(pos)/**` hors `pos/page.tsx` ·
`src/components/pos/**` hors `pos-terminal.tsx` et `pos-payment-provider.tsx` · `src/lib/pos-*.ts`
hors `pos-receipt.ts` et `pos-query.ts` (lecture seule) · `src/middleware.ts` · `src/server/auth/**` ·
`package.json` · documents contractuels · `PLAN.md` · `SUIVI.md` · `AGENTS.md` · `vitest.config.ts`.

Si tu dois **modifier** un autre fichier : **tu t'arrêtes et tu le signales** (rapport §3).

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0 occurrence**) · `npm run db:verify` (**137/137**) · parité i18n ·
format **canonique** des deux catalogues · preuve `P52` (opt-in) · non-régression (liste du §3).

> **Protocole** : après `npm run build`, **redémarrer le serveur** (`.opencode/serve.sh`). Après
> **tout** `npm run db:reset`, **redémarrer le serveur**. Les preuves se rejouent **une par une**,
> et `db:verify` est relancé **après chacune**.

## 7. Rapport (4 parties)

1. **Traçabilité** : `FCT-903` `NFR-02` `RG-001` `RG-003` `SEC-01` `RG-025` `RG-029` `I18N-03`
   `I18N-04` → `fichier:ligne` → implémentation, + conformité `D1`→`D16` point par point.
2. **Commandes exécutées et résultats chiffrés** — dont la **démonstration chiffrée** du critère de
   la **gate P5** : **5 ventes hors-ligne** synchronisées **sans perte** (5 ventes serveur, mêmes
   totaux, aucun article perdu), et la démonstration de l'**idempotence** (seconde poussée = **0**
   vente créée).
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`.
