# Phase 11 — **étape 1/4 : audit de parité hors-ligne / en ligne** (`p5-offline`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de `p5-offline`** (propriétaire de la couche hors-ligne : `src/lib/offline/**`,
> `src/components/offline/**`, `src/server/offline/**`) — **mesure et documentation**, aucun
> correctif dans ce lot.

## 1. Pourquoi ce lot

Le chef de projet demande : « *le mode offline doit fonctionner aussi bien que le mode online* ».
Le **cadre contractuel** est établi et ne se négocie pas :

| Périmètre | État contractuel |
|:---|:---|
| **Le POS** (`/pos`) | doit fonctionner **hors-ligne** — `FCT-902` (`NFR-02` : « coupure brutale du réseau ») · `FCT-903` (synchronisation) · `FCT-904`/`FCT-905` (indicateur réseau · Mode ENEO) · garde-fou CDC § 4.1 n° 1 : le précache est **borné au shell + `/pos`** |
| **Les écrans de gestion** (`/customers`, `/debts`, `/inventory`, `/suppliers`, `/admin/*`, `/analytics`) | **hors-ligne n'est pas un objectif** — ils **doivent** however **se dégrader proprement** : un message clair, pas une page d'erreur brute |

Le lot mesure **l'écart réel** entre ces deux règles et l'état livré, **après** la refonte du
design system (`P10.x`) qui a touché la couche hors-ligne (`src/components/offline/**`).

## 2. Les faits déjà relevés par l'architecte (à confirmer, compléter et **chiffrer**)

| # | Fait mesuré |
|:---:|:---|
| 1 | La couche hors-ligne n'est consommée que par le **POS** : `src/app/(pos)/pos/page.tsx` + `src/components/pos/pos-payment-provider.tsx` + `src/components/offline/**` (modules `offline-catalog`, `offline-customers`, `offline-stock`, `offline-draft`, `offline-sale-service`, `offline-receipt`, `offline-sync-service`) |
| 2 | **Aucun** `error.tsx`, `global-error.tsx` ni `loading.tsx` dans `src/app/**` : une requête de données en échec (réseau coupé) sur un écran de gestion ⇒ **erreur brute** |
| 3 | Le bandeau `OfflineNetworkBanner` n'est monté que sur `/pos` (`src/app/(pos)/pos/page.tsx:210`) ; l'indicateur `NetworkIndicator` est, lui, dans le **shell** (tous écrans) |
| 4 | Seul `pos-payment-provider.tsx:442` consomme `useNetworkStatus()` pour piloter un **comportement** ; aucun écran de gestion ne réagit à l'état réseau |
| 5 | Les preuves hors-ligne sont **vertes** sur la pile migrée : `P51` (**10** cas) · `P52` (**6** cas) · `P53` (**5** cas) — elles portent sur la **mécanique** (catalogue local, push sans perte, idempotence, stock local, reçu § 13.1, coquille, précache), **pas** sur l'**expérience** |

## 3. Ce que tu dois produire — `docs/PARITE_HORS_LIGNE.md` (**créé**, accord de l'architecte pour `docs/**`)

### 3.1 La matrice de parité du **POS** — action par action

Pour **chaque** acte du POS, trois colonnes : **en ligne** (référence) · **hors-ligne** (état réel,
`fichier:ligne`) · **verdict** (**parité** / **parité partielle** / **absente**).

Actes à couvrir : consultation du catalogue · recherche par nom · **scan code-barres** · filtres
par catégorie · ajout au panier · modification de quantité · **remise** (et手势 par geste) ·
**prix de gros** (seuil) · **client** (et dette/limite de crédit) · **stock décrémenté** ·
brouillon / ticket suspendu · **multi-modes** de paiement (Cash + MoMo/OM) · **reçu** local
(format § 13.1) · **indicateur réseau** · **Mode ENEO** · **file de synchronisation** ·
**compteur de ventes en attente** · **retour après reconnexion** (rejet / conflit).

➜ Pour chaque verdict **« parité partielle »** ou **« absente »** : la **cause** mesurée
(fichier:ligne) et le **correctif** proposé (une phrase + le fichier visé).

### 3.2 L'**expérience** hors-ligne après la refonte

La refonte a livré **5 patterns** (tuile KPI, squelette, **état vide illustré**, toast, en-tête
collant) et un **focus global** · vérifie, **chemin hors-ligne** compris :

| Pattern | Sur le POS **en ligne** | Sur le POS **hors-ligne** | Verdict |
|:---|:---|:---|:---:|
| Squelette de chargement | ✔ | ? | |
| État vide illustré | ✔ | ? | |
| Toast (retour d'action) | ✔ | ? | |
| Tuile KPI | ✔ | ? | |
| Focus visible / 48 px | ✔ | ? | |

➜ Le catalogue hors-ligne est **client-side** (Dexie) : c'est **lui** qui doit porter les
squelettes, les états vides et les toasts de la file de sync.

### 3.3 La **dégradation** des écrans de gestion hors-ligne

Pour **chacun** des écrans `/customers`, `/debts`, `/inventory`, `/inventory/movements`,
`/suppliers`, `/admin/users`, `/admin/roles`, `/admin/settings`, `/admin/audit`,
`/admin/expenses`, `/analytics` : que se passe-t-il **réseau coupé** ?
- l'écran affiche-t-il une **erreur brute** (aucun `error.tsx`) ou une dégradation lisible ?
- l'**indicateur réseau** du shell suffit-il à expliquer la situation ?
- le **lien** vers le POS (l'écran qui, lui, marche) est-il accessible ?

➜ Propose pour chaque écran le **patron de dégradation** recommandé (message explicite + action
vers le POS + conservation de l'état de navigation).

### 3.4 Le **retour** de la synchronisation

- l'utilisateur voit-il **quand** la file s'est vidée ? (compteur de ventes en attente · overlay ·
  toast ?)
- une vente **rejetée** ou **partielle** lui est-elle **explicite** ? (`src/server/offline/anomalies.ts`
  trace les anomalies — sont-elles **visibles** dans l'UI ?)
- le badge « hors-ligne » revient-il à l'état « en ligne » ?

### 3.5 La **performance** hors-ligne

Mesure ou relève : le temps de rendu du catalogue **local** (Dexie) vs celui du catalogue
**serveur** ; le délai de la **1ʳᵉ** vente hors-ligne ; le comportement quand la **file** est
vide. ➜ Si une mesure n'est pas automatisable (pas de navigateur piloté), **dis-le** et
fournis la **méthode** de relevé manuel (protocole), sans simuler.

### 3.6 Le **plan de comblement** — chiffré, par lot

| # | Écart | Correctif | Fichier(s) visé(s) | Dépôt | Taille |
|:---:|:---|:---|:---|:---|:---:|
| 1 | … | … | … | … | S / M / L |

**Critère de tri** : ce qui fait **perdre une vente** ou **trompe l'utilisateur** d'abord
(l Fidelity of the sale), puis le confort.

## 4. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier de code (`src/**`, `locales/**`, `prisma/**`, `tests/**`,
  `scripts/**`, `package.json`, `next.config.mjs`, `tsconfig.json`) : ce lot est une **mesure**.
  Tu écris **un seul** fichier : **`docs/PARITE_HORS_LIGNE.md`** (accord de l'architecte pour
  `docs/**`).
- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`) — l'amendement éventuel sera rédigé par l'architecte.
- Tu ne modifies **aucun** verdict des **16** `AC** ni des **133** exigences ; le **bloc de
  signature § 7** de `docs/SIGNOFF.md` reste **INTACT**.
- Tu ne **simules** aucune mesure non automatisable.
- Tu ne committes pas, tu ne pousses pas.

## 5. Contrôles (rapportés **chiffrés**)

`npm run quality:all` (**exit 0**) · `npm test` (**1 476** verts / **0** échec) ·
`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm run quality:docs` (**0** anomalie —
**recale** les compteurs si ton document les change) · `npm run db:verify` (**137/137**).

## 6. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : action / écran → `fichier:ligne` → état en ligne → état hors-ligne → verdict ;
2. **Commandes et résultats chiffrés** + la **matrice de parité** + le **plan de comblement** ;
3. **Écarts et points à valider** (notamment : ce qui n'est **pas** mesurable automatiquement) ;
4. **Non fait** : ce qui reste et pourquoi (les **correctifs** → étapes 2 → 4).
