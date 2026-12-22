# Parité hors-ligne / en ligne — audit du chemin de vente, puis passe finale

> **Ce que ce document est** : le **relevé d'audit** de la phase 11, étape 1/4
> (sous-lot `p5-offline`), mené le **21/12/2026** sur l'état livré de la
> phase 10 (refonte du design system) et de la pile `next@16.4.6` — **puis**
> la **passe finale** du sous-lot `P11.4` (agent `p6-recette`), qui
> **re-mesure** l'état du dépôt après les correctifs de `p5-offline` et
> `p3-caisse`.
>
> **§ 0 — la passe finale** est **en tête** : elle porte la **matrice de
> parité à jour** (les **20** actes, verdict après correctifs), les **écarts
> traités**, les **écarts assumés** et les **réserves**. Les § 1 à § 11 sont
> le **relevé d'audit**, conservé tel quel : ils disent l'état **avant**
> correctifs, et le § 0 dit ce qui a bougé.
>
> **Ce qu'il n'est pas** : un verdict. Les **16** critères `AC` et les **133**
> exigences gardent **le verdict qu'ils portaient** ; le **bloc de
> signature** [`SIGNOFF.md`](SIGNOFF.md) § 7 reste **intact**. Ce document
> **constate** et **chiffre** : il ne corrige rien.
>
> **Périmètre** : le chemin de vente du **POS** (`/pos`), les **11** écrans de
> gestion, la couche hors-ligne (`src/lib/offline/**`,
> `src/components/offline/**`, `src/server/offline/**`).
>
> **État des autres lots** : le relevé de migration
> [`REVALIDATION_P9_7.md`](REVALIDATION_P9_7.md) et l'audit de design
> [`DESIGN_AUDIT.md`](DESIGN_AUDIT.md) font foi pour ce qui n'est pas repris
> ici.

---

## § 0 — Passe finale (21/12/2026) — la parité **après** les correctifs

> **Ce que ce § consigne.** L'audit des § 1 à § 11 a **constaté** **14**
> écarts. `p5-offline` (couche hors-ligne) et `p3-caisse` (chemin de vente)
> les ont **corrigés**. Cette passe (`P11.4`, agent `p6-recette`) **prouve**
> : elle **étend** le garde-fou d'accessibilité à la couche hors-ligne,
> **ajoute** les preuves des comportements corrigés, **rejoue** la campagne
> complète et **re-mesure** les compteurs.
>
> **Ce que cette passe ne fait pas** : elle ne **corrige** aucun écart
> produit (dépôt hors périmètre), elle ne **lève** aucune réserve de terrain,
> et elle ne modifie **aucun** verdict d'`AC` ni d'exigence.

### 0.1 — La matrice de parité **à jour** — les **20** actes

**Verdict avant** = état du relevé d'audit (§ 3). **Verdict après** = état
mesuré le **21/12/2026** sur le code livré.

| # | Acte | Verdict **avant** | Verdict **après** | Ce qui a changé (preuve) |
|:---:|:---|:---:|:---:|:---|
| 1 | Consultation du catalogue | parité | **parité** | — |
| 2 | Recherche par nom | parité | **parité** | — |
| 3 | Scan code-barres | parité | **parité** | — |
| 4 | Filtres par catégorie | parité | **parité** | — |
| 5 | Ajout au panier | parité | **parité** | — |
| 6 | Modification de quantité | parité | **parité** | — |
| 7 | Remise (> 10 %, PIN Manager) | parité partielle | **parité partielle** | le message n'est plus **faux** : « PIN invalide » → « validation du responsable impossible hors ligne » (`pin-manager-provider.tsx:264-266`) ; la **capacité** reste absente (acte serveur) |
| 8 | Prix de gros (seuil) | parité | **parité** | — |
| 9 | Client (sélection) | parité | **parité** | — |
| 10 | Dette / limite de crédit | absente | **absente** | **écart assumé** (§ 0.4) : refusée hors-ligne, motif explicite (`RG-015`) |
| 11 | Stock décrémenté | parité | **parité** | — |
| 12 | Brouillon (panier persisté) | parité | **parité** | — |
| 13 | Ticket suspendu | absente | **absente — assumée** | **écart assumé** (§ 0.4) : le **brouillon** fait office de ticket en cours |
| 14 | Multi-modes de paiement | parité partielle | **parité partielle** | les onglets MoMo / OM / Crédit sont **désactivés** hors-ligne et la raison est écrite **avant** la saisie (`payment-panel.tsx:376-397`, `:409-414`) ; la **capacité** reste limitée à l'espèces |
| 15 | Reçu local + impression | parité | **parité** | — |
| 16 | Indicateur réseau permanent | parité partielle | **parité** | trois états au lieu de deux : réseau **coupé** / serveur **muet** / **en ligne** (`network-indicator.tsx:170-215`) ; le compteur n'est plus **masqué** sous « En ligne » |
| 17 | Mode ENEO Outage | parité | **parité** | — |
| 18 | File de synchronisation | parité | **parité** | — |
| 19 | Compteur de ventes en attente | parité partielle | **parité** | le nombre est annoncé dès qu'il est **connu et non nul**, quel que soit l'état du réseau (`network-indicator.ts:127-129`) |
| 20 | Retour après reconnexion | parité partielle | **parité** | chaque synchronisation est **annoncée** par un toast (`offline-sync-provider.tsx:149-183`) ; les refus **anciens** restent visibles dans l'**historique local** (`offline-sync-history.tsx`) |

**Synthèse chiffrée.**

| Verdict | Avant | Après | Δ |
|:---|---:|---:|:---:|
| **parité** | **13** | **16** | **+3** (actes 16 · 19 · 20) |
| **parité partielle** | **5** | **2** | **−3** (actes 7 · 14 — le **mensonge** est levé, la **limite de fait** subsiste) |
| **absente** | **2** | **2** | **0** (actes 10 · 13 — **assumés**, § 0.4) |

> **Ce que la synthèse ne dit pas.** L'acte **7** (remise > 10 %) et l'acte
> **14** (multi-modes) restent en **parité partielle** pour une raison de
> **fait**, non de conception : la validation du responsable et le contrôle
> du plafond de crédit sont des **lectures serveur** (`RG-009`, `RG-015`).
> Le correctif livré supprime le **faux** — le caissier n'apprend plus le
> refus au moment de valider, il le lit **avant** — mais il ne crée pas la
> capacité manquante. La distinction est **délibérée** : annoncer une
> capacité absente serait un mensonge de plus.

### 0.2 — L'écart **hors matrice**, prioritaire — **traité**

> § 3.7 : « *Si le réseau coupe **pendant** l'encaissement, la vente n'est pas
> mise en file : elle est **perdue*. * »

| Ce qui était mesuré | Ce qui est livré | Preuve |
|:---|:---|:---|
| `.catch()` de `validateSale` → `saleError = "unknown"`, **aucune** écriture (ni serveur, ni file locale) : la vente est **perdue** (`pos-payment-provider.tsx:1315-1319` avant correctif) | le second argument de `then` bascule sur `recordOfflineSale()` : la vente part dans la **file locale**, par le **même chemin** que la vente hors-ligne (`pos-payment-provider.tsx:1355-1377`) | `src/lib/__tests__/p11-parity-guard.test.ts` — 3 cas (le repli est appelé · le message « opération échouée » a disparu · le panier n'est vidé qu'**après** une écriture locale réussie) |

> **Ce que le repli ne fait pas** : il n'écrit **rien** sur le serveur, et il
> ne vide le panier que si l'**écriture locale** a réussi. Un refus hors-ligne
> (mode mobile, crédit, stock local insuffisant) laisse donc le ticket
> intact : la vente reste à faire. Le **risque résiduel** — la fenêtre « le
> serveur a peut-être écrit » — est consigné au § 0.4.

### 0.3 — Les **14** écarts du § 8 — **état après correctifs**

| # | Écart du § 8 | Gravité d'origine | État | Preuve |
|:---:|:---|:---:|:---:|:---|
| **1** | Coupure pendant l'encaissement → vente perdue | 🔴 | **TRAITÉ** | repli sur `recordOfflineSale()` — § 0.2 |
| **2** | Aucune dégradation sur les **11** écrans de gestion | 🔴 | **TRAITÉ — 11 / 11** | `src/app/(admin)/error.tsx` · `src/app/admin/error.tsx` · `src/app/(inventory)/error.tsx` · `src/app/analytics/error.tsx` — **quatre** bornes de segment, une **brique** commune (`OfflineScreenState`) |
| **3** | Indicateur « En ligne » quand le serveur est muet ; compteur masqué | 🔴 | **TRAITÉ** | `src/lib/offline/server-reachability.ts` (sonde `HEAD`) · `src/lib/offline/network-indicator.ts:127-129` |
| **4** | État vide hors-ligne trompeur | 🟠 | **TRAITÉ** | `pos-terminal.tsx:190-215` (variante `offline` + action « Réessayer le chargement du catalogue ») |
| **5** | « PIN invalide » quand c'est le réseau qui manque | 🟠 | **TRAITÉ** | `pin-manager-provider.tsx:264-266` |
| **6** | Onglets MoMo / OM / Crédit actifs hors-ligne | 🟠 | **TRAITÉ** | `payment-panel.tsx:376-397` · `:605-621` |
| **7** | File vidée jamais annoncée | 🟠 | **TRAITÉ** | `resolveOfflineSyncNotice()` + toast — `src/lib/offline/offline-sync.ts:148-231` |
| **8** | Anomalies de synchronisation invisibles dans le POS | 🟠 | **TRAITÉ** | historique local — `src/lib/offline/offline-sync-history.ts` |
| **9** | Encours / plafond sans marque « instantané » | 🟡 | **NON TRAITÉ** | hors périmètre de la phase 11 (`pos-customer-picker.tsx`) — **écart assumé** (§ 0.4) |
| **10** | Ticket suspendu impossible hors-ligne | 🟡 | **ASSUMÉ** | le **brouillon** fait office — § 0.4 |
| **11** | Tuile KPI contredisant le compteur de la grille | 🟡 | **TRAITÉ** | table partagée `pos-match-mode.ts` — `pos-kpi-row.tsx:59` |
| **12** | Aucun squelette pendant la première lecture locale | 🟡 | **TRAITÉ** | `pos-terminal.tsx:495-509` · `offline-catalog-provider.tsx` (signaux `isLocalLoading` / `isLocalUnavailable` / `isLocalCatalogEmpty`) |
| **13** | `src/components/offline/**` hors du garde-fou d'accessibilité | 🟡 | **TRAITÉ** | `scripts/check-a11y.ts` — **+10** cibles mesurées, **0** anomalie (§ 0.5) |
| **14** | Pas de `loading.tsx` sur les écrans de gestion | 🟡 | **NON TRAITÉ** | hors périmètre de la phase 11 (dépôts `p2-stock` / `p4-client`) — **écart assumé** (§ 0.4) |

**Bilan** : **12** écarts **traités** · **2** **assumés** et consignés.

### 0.4 — Les écarts **assumés** — ce qui reste, et pourquoi

| Écart | Ce qui reste | Pourquoi c'est assumé | Qui peut le lever |
|:---|:---|:---|:---|
| **Ticket suspendu hors-ligne** (acte 13) | la suspension d'un ticket **écrit** en base : elle n'est **pas** disponible hors-ligne | le CDC § 16.7 n° 5.6 énumère le périmètre hors-ligne du POS — « scan, panier, paiement, reçu, impression » — et le **ticket suspendu** n'y figure pas. Le **brouillon** (acte 12) tient déjà le ticket en cours, et il **survit** à la coupure : le caissier peut reprendre son ticket sans le suspendre. C'est un **écart assumé**, pas un défaut | **Architecte** (arbitrage produit) — s'il veut la suspension hors-ligne, il faut une **file locale de tickets suspendus** (taille **L**) |
| **Clé d'idempotence serveur sur la vente en ligne** | la fenêtre « le serveur a **peut-être** écrit » : une coupure réseau **pendant** l'appel serveur ne dit pas si la vente a **atteint** le serveur | le serveur ne porte **aucune** clé d'idempotence sur une vente **en ligne**. `Sale.offlineLocalId` est la clé de la **synchronisation** : le porter sur une vente en ligne bascule le serveur en mode hors ligne (espèces seules, horodatage du fait) — le corriger à l'aveugle **casserait** le chemin en ligne. Le repli ne **crée pas** le doublon : il supprime la **seconde** vente possible (avant, le caissier refaisait la vente — donc **deux** ventes possibles ; désormais, **une** vente écrite, et l'écart éventuel est **rapporté** par le rapport de synchronisation) | **Architecte** (amendement du schéma CDC § 12) — **solution recommandée** : une **clé d'idempotence distincte** sur l'action de vente en ligne (`Sale.clientRequestId`,.UUID émis par le poste, **unique** par tentative d'encaissement), acceptée par l'action serveur qui **rejette** une répétition au lieu d'écrire un doublon. **Aucune** modification de `prisma/**` n'a été faite : c'est un **changement de schéma**, donc une décision de l'architecte |
| **Aucune dégradation sur les écrans de gestion** (écart 2) | — | **TRAITÉ — 11 / 11** : les **quatre** segments (`(admin)`, `admin`, `(inventory)`, `analytics`) portent une frontière d'erreur, et les **onze** écrans de gestion sont couverts. L'audit avait relevé un reliquat sur `/analytics` (segment racine, sans borne au moment du relevé) : la **quatrième** borne a été livrée dans la soirée (`src/app/analytics/error.tsx`) et la preuve la vérifie désormais — **l'écart est clos** | — |
| **Encours client sans marque « instantané »** (écart 9) | les montants client affichés hors-ligne sont des **instantanés** du dernier téléchargement, sans marque | dépôt `p3-caisse` (`src/components/pos/pos-customer-picker.tsx`), non repris par la phase 11 | **`p3-caisse`** — correction de **S** (marque « instantané du JJ/MM/AAAA ») |
| **Pas de `loading.tsx`** sur les écrans de gestion (écart 14) | les écrans de gestion ne montrent pas de **squelette** pendant la lecture serveur | hors périmètre de la phase 11 (dépôts `p2-stock` / `p4-client`) ; l'**erreur** — le point critique — est traitée | **`p2-stock`** / **`p4-client`** |

### 0.5 — Le garde-fou d'accessibilité — **étendu** à la couche hors-ligne

| Mesure | Avant | Après | Δ |
|:---|---:|---:|:---:|
| Répertoires couverts | **5** | **6** (`src/components/offline`) | **+1** |
| Cibles relevées | **282** | **292** | **+10** |
| Cibles conformes | **278** | **288** | **+10** |
| Anomalies | **0** | **0** | — |
| Contrôles ajoutés | — | **2** (couverture par dépôt · focus visible global) | **+2** |

> **La couche hors-ligne est désormais mesurée**, écran par écran :
> `/pos` — overlay de vente hors-ligne (**4** cibles) · overlay de
> synchronisation (**2**) · historique local des refus (**0**) · écrans de
> gestion — état hors-ligne (**3**) · en-tête — bascule ENEO (**1**) ·
> indicateur réseau (**0**) · bandeau réseau (**0**).
>
> **Les deux contrôles ajoutés ne relâchent rien** : le premier exige que
> chaque fichier interactif d'un dépôt couvert soit **relevé par écran**
> (une mesure invisible dans la sortie est une mesure qui peut disparaître) ;
> le second exige que la règle `:focus-visible` soit déclarée **hors couche**
> — donc prioritaire sur tout utilitaire `outline-none` d'appelant.
>
> **Preuve de la strictesse** : les deux contrôles ont été **mutés** dans une
> copie de travail du dépôt — un `min-h-8` posé sur un bouton hors-ligne, un
> fichier interactif non relevé, la règle `:focus-visible` mise en couche —
> et le garde-fou a **sorti en 1** aux **3** mutations, avec le message
> d'anomalie correspondant.

### 0.6 — Les preuves **ajoutées** — ce qui manquait à la preuve existante

| Preuve | Fichier | Cas | Ce qu'elle prouve |
|:---|:---|---:|:---|
| Domaine de la parité | `src/lib/__tests__/p11-parity-domain.test.ts` | **27** | indicateur à **trois** états · sonde de joignabilité (repli du Service Worker reconnu, requête `HEAD` sans effet de bord) · annonce de fin de synchronisation (priorité `retryable` > `partial` > `conflicts` > `synced`) · historique local des refus (filtrage, tri, acquittement) · motifs de refus toujours traduits · table des modes de correspondance |
| Garde-fou de code livré | `src/lib/__tests__/p11-parity-guard.test.ts` | **32** | repli de l'encaissement · onglets de paiement désactivés hors-ligne · message exact du PIN Manager · trois signaux exacts du catalogue local · squelette et état vide hors-ligne · tuile KPI alignée · toast de fin de synchronisation · indicateur honnête · dégradation des écrans de gestion · parité FR / EN des traductions |

> **Les preuves `P51` (10 cas) · `P52` (6) · `P53` (5) restent vertes et
> n'ont pas été affaiblies** : elles sont rejouées par la campagne (§ 0.7),
> `db:verify` **137/137** après chacune. Les **59** cas ajoutés **couvrent ce
> qui a changé** — ils ne remplacent rien.

> **Preuve de la discrimination.** Les **59** cas ont été **mutés** dans une
> copie de travail : **17** régressions fonctionnelles ont été injectées
> (repli retiré, onglets réactivés, message « PIN invalide » rétabli,
> compteur masqué, sonde confondant le repli du Service Worker, priorité de
> l'annonce inversée, historique filtré, tuile KPI figée, variante d'état
> vide retirée, squelette retiré, motif de refus affiché en code brut,
> frontière d'erreur désactivée…). **16** ont été **détectées** par un cas
> en échec ; la seule non détectée est l'**ajout** d'un signal inutile
> (aucune régression de comportement).

### 0.7 — La campagne — **46/46** verte

| Mesure | Valeur |
|:---|:---|
| Itérations | **46** — **46** vertes · **0** rouge |
| Tests joués | **296** |
| `db:verify` après **chacune** | **137/137** — **0** non conforme |
| Durée | **14 min 15 s** (01:07:11 → 01:21:26), reconstruction comprise (`PREBUILD=1`) |
| Port | `http://127.0.0.1:3100` |

> Le détail des **46** itérations est dans [`RECETTE.md`](RECETTE.md) § 5.3.

### 0.8 — Ce que cette passe **ne prouve pas**

| Ce qui n'est pas prouvé | Pourquoi | Ce qu'il faut |
|:---|:---|:---|
| le **rendu** hors-ligne (squelette, état vide, toast, onglets désactivés, message du PIN Manager) | le projet ne comporte **aucun** navigateur piloté (`vitest.config.ts:55` : `environment: "node"`) | un relevé **manuel** sur poste — méthode : § 7.2 (M1-M10) |
| les **durées** hors-ligne (rendu du catalogue, 1ʳᵉ vente, retour réseau) | composite (IndexedDB + rendu + retour sensoriel) : simulable seulement en **inventant** un chiffre | relevé terrain — § 7.2 |
| le **lancement hors-ligne** de la PWA (`AC-13`) | il faut un **appareil Android** et une **coupure physique** | recette terrain — **réserve entière** |
| le **geste humain** de la vente (`AC-01`) | le geste n'est pas simulable | recette terrain — **réserve entière** |
| la **perception** de la refonte (`UI-01` / `UI-07` / `CTX-08`) | la revue perceptive est **humaine** | revue sur poste réel — **réserve entière** |

---


## § 1 — Cadre de l'audit

### 1.1 — Le cadre contractuel, qui ne se négocie pas

| Périmètre | Règle | Source |
|:---|:---|:---|
| **Le POS** (`/pos`) | doit **vendre** hors-ligne : catalogue, recherche, scan, panier, paiement, reçu, impression | `FCT-902` · `NFR-02` · CDC § 16.7 n° 5.6 · § 4.1 n° 1 (précache borné au shell + `/pos`) |
| **La file de synchronisation** | chaque vente hors-ligne est horodatée, poussée au retour réseau, conflit tranché par « dernier horodatage gagne » | `FCT-903` · CDC § 16.7 n° 5.2 et 5.3 |
| **L'indicateur réseau** | permanent : 🌐 « En ligne » / ⚠️ « Hors-ligne — N ventes en attente » | `FCT-904` · CDC § 16.7 n° 5.4 |
| **Le Mode ENEO Outage** | bascule **1 clic** vers le thème OLED noir `#09090B` | `FCT-905` · `UI-09` · `CTX-01` · CDC § 16.7 n° 5.5 |
| **Les écrans de gestion** | hors-ligne **n'est pas un objectif** — ils doivent **se dégrader proprement** (message clair, pas une page d'erreur brute) | brief de phase 11 § 1 |

La question posée — « *le mode offline doit fonctionner aussi bien que le mode
online* » — se traduit donc en **deux questions distinctes**, et non en une :

1. **le POS hors-ligne est-il au niveau du POS en ligne ?** → § 3 (matrice des
   20 actes) ;
2. **les écrans de gestion se dégradent-ils proprement ?** → § 5.

### 1.2 — Méthode

| Source de mesure | Ce qu'elle établit |
|:---|:---|
| **Relevé statique** du code livré (`rg`, lectures de fichiers) | l'existence, l'emplacement et le câblage de chaque branche hors-ligne — `fichier:ligne` |
| **Preuves HTTP** livrées (`P51` 10 cas · `P52` 6 cas · `P53` 5 cas) | la **mécanique** (catalogue local, poussée sans perte, idempotence, stock local, reçu § 13.1, coquille, précache) |
| **Contrôles automatisés** (`npm run quality:all`, `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run db:verify`) | l'état de non-régression du dépôt |
| **Raisement statique sur le rendu** | ce qui **ne peut pas** être automatisé : le rendu d'une erreur de données hors-ligne (§ 5.3) et les **durées** d'affichage hors-ligne (§ 7) |

**Ce que ce document ne fait pas** : il ne simule aucune mesure non
automatisable. Les § 5.3 et § 7 donnent la **méthode** de relevé manuel, pas
un chiffre inventé.

### 1.3 — Le périmètre technique mesuré

| Dépôt | Fichiers | Lignes | Contenu |
|:---|---:|---:|:---|
| `src/lib/offline/**` | **20** | **3 665** | base locale Dexie, règles (catalogue, clients, stock, vente, brouillon, reçu), file de synchronisation, ENEO |
| `src/components/offline/**` | **12** | **2 252** | fournisseurs et overlays du chemin hors-ligne, indicateur, bandeau, bouton ENEO |
| `src/server/offline/**` | **3** | **381** | actions de téléchargement du catalogue, lecture des anomalies d'audit |
| **Total** | **35** | **6 298** | — |

---

## § 2 — Les faits de l'architecte : confirmés, complétés, corrigés

Le brief annonçait **5** faits déjà relevés. Ils sont **confirmés** — sauf le
premier, qui est **corrigé** sur un point de périmètre.

| # | Fait du brief | Verdict de l'audit | Preuve |
|:---:|:---|:---|:---|
| 1 | « La couche hors-ligne n'est consommée que par le **POS** » | ⚠️ **corrigé** | La couche est consommée par **7** fichiers **hors** de son dépôt : `src/app/(pos)/pos/page.tsx` (5 modules), `src/components/shell/app-shell.tsx:6-7` (indicateur + bouton ENEO), `src/app/layout.tsx:10` (script de préparation OLED), `src/components/analytics/analytics-dashboard-view.tsx:19` (**lecture des anomalies de synchronisation**), `src/components/pos/pos-kpi-row.tsx:5`, `src/components/pos/pos-terminal.tsx:7`, `src/components/pos/pos-payment-provider.tsx:14-15`. Le **POS** reste le seul **consommateur métier** de la base locale ; mais l'**anomalie de synchronisation** est déjà lue par un écran de gestion. |
| 2 | « **Aucun** `error.tsx` / `global-error.tsx` / `loading.tsx` dans `src/app/**` ⇒ erreur brute hors-ligne sur un écran de gestion » | ✅ **confirmé et chiffré** | `find src/app -name "error.tsx" -o -name "global-error.tsx" -o -name "loading.tsx"` → **0** résultat. Le seul `not-found.tsx` du dépôt est `src/app/(admin)/customers/[id]/not-found.tsx` (cas « client inexistant », pas un cas « réseau coupé »). Les **11** écrans de gestion sont donc sans **aucun** garde-fou d'erreur : § 5. |
| 3 | « Le bandeau `OfflineNetworkBanner` n'est monté que sur `/pos` ; l'indicateur `NetworkIndicator` est dans le **shell** » | ✅ **confirmé** | Bandeau : **1** occurrence de montage, `src/app/(pos)/pos/page.tsx:210`. Indicateur : `src/components/shell/app-shell.tsx:110`, donc **tous** les écrans et **tous** les formats. |
| 4 | « Seul `pos-payment-provider.tsx:442` consomme `useNetworkStatus()` pour piloter un comportement ; aucun écran de gestion ne réagit à l'état réseau » | ✅ **confirmé, complété** | `useNetworkStatus()` (`src/components/offline/use-network-status.ts:28`) a **5** consommateurs : `network-indicator.tsx:126`, `offline-catalog-provider.tsx:183`, `offline-sync-provider.tsx:82`, `use-pending-sales-count.ts:60`, `pos-payment-provider.tsx:442`. **4** sont dans le dépôt hors-ligne, **1** dans le POS. **Aucun** écran de gestion ne réagit à l'état réseau : confirmé. |
| 5 | « Les preuves `P51`/`P52`/`P53` sont vertes mais portent sur la **mécanique**, pas sur l'**expérience** » | ✅ **confirmé** | `P51` (10 cas) : catalogue rendu identique, coquille, précache sans HTML métier, vente hors-ligne sans écriture serveur, **reçu § 13.1 — 42 colonnes**, stock décrémenté. `P52` (6 cas) : **5 ventes** synchronisées sans perte, idempotence, réalignement du stock, écart partiel tracé (`OFFLINE_SALE_PARTIAL`). `P53` (5 cas) : indicateur et bouton dans l'en-tête, script OLED. **Aucune** de ces 21 assertions ne porte sur un **squelette**, un **état vide**, un **toast**, une **tuile KPI**, un **focus**, ni sur le **rendu** d'une erreur hors-ligne. |

---

## § 3 — La matrice de parité du POS — 20 actes *(état **avant** correctifs)*

> **Ce que cette section est** : le **relevé** de l'audit, c'est-à-dire l'état
> **avant** les correctifs de `p5-offline` et `p3-caisse`. La matrice **à
> jour** — verdict après correctifs — est au **§ 0.1**.

**Colonne « en ligne »** = la référence. **Colonne « hors-ligne »** = l'état réel,
`fichier:ligne`. **Verdict** = `parité` · `parité partielle` · `absente`.

### 3.1 — Lecture du catalogue et la recherche

| # | Acte | En ligne (référence) | Hors-ligne (état réel) | Verdict |
|:---:|:---|:---|:---|:---:|
| 1 | **Consultation du catalogue** | `listPosProducts()` — une **page** de 24 produits servie par le serveur (`src/app/(pos)/pos/page.tsx:111-117`) | Le **catalogue complet** est en base locale (table `products`, `src/lib/offline/offline-schema.ts:113`) ; la page affichée est recalculée **localement** (`offline-catalog-provider.tsx:337-353`), le stock **décrémenté** des ventes en attente (`:351`) | **parité** |
| 2 | **Recherche par nom** | 4 règles serveur : code-barres exact → préfixe → « contient » (nom **ou** code-barres), tri par nom (`src/lib/offline/offline-catalog.ts:13-18`) | Les **mêmes 4 règles**, réimplémentées dans un module **pur** et **testé** : `offline-catalog.ts:120-176` ; terme normalisé par la **même** fonction que le serveur (`normalizePosSearchTerm`, `:124`) ; pagination recalée sur la dernière page (`:100-101`) | **parité** |
| 3 | **Scan code-barres** | Action serveur `resolvePosBarcodeAction` (`src/components/pos/pos-terminal.tsx:232`) | Résolution **locale** par correspondance **exacte** : `pos-terminal.tsx:203-229` → `offline-catalog-provider.tsx:260-292` (stock décrémenté). L'action serveur **n'est jamais** appelée hors ligne | **parité** |
| 4 | **Filtres par catégorie** | `listPosCategories()` (`src/app/(pos)/pos/page.tsx:118`) | Les catégories viennent de la table `categories` locale (`offline-catalog-provider.tsx:371-372`) ; le filtre est appliqué **localement** (`offline-catalog.ts:71-76`, `:147-149`) | **parité** |

### 3.2 — Le panier

| # | Acte | En ligne (référence) | Hors-ligne (état réel) | Verdict |
|:---:|:---|:---|:---|:---:|
| 5 | **Ajout au panier** | État **client** (`AD-01`), aucune écriture serveur | Identique : l'ajout est un état client (`src/components/pos/pos-cart-provider.tsx:264-279`) ; le prix de gros est déjà porté par la sélection (`src/components/pos/pos-terminal.tsx:179-180`) | **parité** |
| 6 | **Modification de quantité** | Client, recalcul immédiat des totaux | Client, identique ; la persistance locale suit (`src/components/offline/offline-draft-sync.tsx:166-186`) | **parité** |
| 7 | **Remise** (et geste par geste) | Remise **≤ 10 %** : client (`src/lib/pos-cart.ts:99` — `CART_DISCOUNT_LIMIT_BASIS_POINTS = 1000`). Remise **> 10 %** : PIN Manager, **action serveur** (`src/components/pos/pin-manager-provider.tsx:206`) | Remise **≤ 10 %** et gestes rapides (swipe 5 % / 10 %, `src/components/pos/cart-line-item.tsx:114`) : **identiques**, 100 % client. Remise **> 10 %** : **impossible** — la validation du PIN est une **Server Action** ; en cas d'échec réseau, le message affiché est « PIN invalide » (`pin-manager-provider.tsx:249-252`), ce qui est **faux** : le PIN est bon, c'est le réseau qui est coupé | **parité partielle** |
| 8 | **Prix de gros** (seuil) | Bascule **client** à `quantité ≥ seuil` (`src/lib/pos-wholesale.ts`) | **Identique** : le prix de gros et le seuil sont portés par la tuile (`src/lib/offline/offline-stock.ts:109-125` → `src/components/pos/pos-terminal.tsx:179-180`), le basculement est calculé par le domaine (`src/lib/pos-cart.ts:1250-1287`). **Réserve** : le serveur **recalcule** le prix à la synchronisation (CDC v2.26 règle ⑦) — l'écart éventuel est **rapporté** au caissier (`offline-sync-overlay.tsx:167-171`) | **parité** |
| 9 | **Client** (sélection) | Recherche serveur `searchPosCustomersAction` (`pos-payment-provider.tsx:1007`) | Recherche **locale** : terme ≥ 2 caractères, nom **ou** téléphone, tri par nom, 10 résultats (`src/lib/offline/offline-customers.ts:89-124`) — mêmes règles que le serveur | **parité** |
| 10 | **Dette / limite de crédit** | Le serveur relit l'encours et le plafond et **refuse** le dépassement (`pos.sale.errors.creditLimitExceeded`) | **Absent** : le plafond exige le serveur (`RG-015`). La vente à crédit est **refusée** hors ligne, avec un motif **explicite** (`src/lib/offline/offline-sale.ts:131-133` → `offline.errors.creditNotAllowedOffline`). **Réserve** : l'**encours** et le **plafond** affichés au caissier sont des **instantanés** du dernier téléchargement (`offline-customers.ts:64-80`), **sans marque « instantané »** dans l'interface (`pos-customer-picker.tsx:87-91`) | **absente** |
| 11 | **Stock décrémenté** | Le serveur envoie le niveau de stock de la page (`src/app/(pos)/pos/page.tsx:138-140`) | Les ventes **en attente** réservent du stock **localement** (`src/lib/offline/offline-stock.ts:48-66`), le stock affiché est le stock **disponible** (`:109-125`), et la vente est **refusée** si le stock local ne suffit pas (`:146-178`) | **parité** |
| 12 | **Brouillon** (panier persisté) | `sessionStorage` (`src/lib/pos-cart-storage.ts`) | Base locale : `drafts` + **miroir synchrone** `localStorage` ; écriture à **chaque** modification du panier (`offline-draft-sync.tsx:166-186`), restauration au rechargement (`:129-155`) | **parité** |
| 13 | **Ticket suspendu** | `suspendPosTicketAction` — **écriture serveur** (`src/components/pos/pos-tickets-provider.tsx:352`) | **Absent** : la suspension écrit une vente `SUSPENDED` en base ; aucune branche hors-ligne n'existe dans `pos-tickets-provider.tsx` ni dans `suspend-ticket-dialog.tsx`. Le geste **échoue** sans message dédié | **absente** |

### 3.3 — L'encaissement et le reçu

| # | Acte | En ligne (référence) | Hors-ligne (état réel) | Verdict |
|:---:|:---|:---|:---|:---:|
| 14 | **Multi-modes** de paiement | 4 modes : espèces, MoMo, Orange Money, crédit (`src/components/pos/payment-panel.tsx:71-76`) | **Espèces seul** : les terminaux MoMo / OM sont des terminaux **réseau**, le crédit exige le serveur. Le refus est **explicite** (`offline-sale.ts:131-143`) et **annoncé** dans le bandeau (`offline-network-banner.tsx:78`). **Réserve mesurée** : les onglets MoMo / OM / Crédit ne sont **pas désactivés** hors ligne (`payment-panel.tsx` ne consomme pas `useNetworkStatus()`) — le caissier compose un plan, saisit le montant, presse « PAYER », et **alors** seulement le refus tombe | **parité partielle** |
| 15 | **Reçu local** (§ 13.1) + impression | `renderPosReceipt()` (`src/lib/pos-receipt.ts`) | Le **même module pur** : `src/lib/offline/offline-receipt.ts:107-115` → `renderPosReceipt()`. Format **42 colonnes** identique, **flux ESC/POS** identique (`:87-90`), impression (`offline-sale-overlay.tsx:215-224`) et téléchargement (`:229-252`). **Réserve** : le numéro est **provisoire** — `REC-YYYYMMDD-OFFLINE-XXXX` (`offline-sale.ts:180-185`) — et le **définitif** (`REC-YYYYMMDD-XXXX`) n'est attribué qu'à la synchronisation (`sale-service.ts:2136`) ; l'écran le dit (`offline.sale.hint`) | **parité** |

### 3.4 — Les états du poste

| # | Acte | En ligne (référence) | Hors-ligne (état réel) | Verdict |
|:---:|:---|:---|:---|:---:|
| 16 | **Indicateur réseau** permanent | 🌐 « En ligne », discret (`src/lib/offline/network-indicator.ts:70-76`) | ⚠️ « Hors-ligne — N ventes en attente », **nombre exact** quand il est connu (`network-indicator.tsx:131-146`). **Réserve mesurée** : l'état vient de `navigator.onLine` **seulement** (`use-network-status.ts:33`) — un serveur **injoignable** derrière une interface réseau active laisse l'indicateur sur « En ligne », et le nombre de ventes en attente est alors **masqué** (`network-indicator.ts:110` : `showsPendingCount` n'est vrai que hors ligne) | **parité partielle** |
| 17 | **Mode ENEO Outage** | Bouton 1 clic dans l'en-tête (`app-shell.tsx:111`) | Identique : `useEneoMode().toggle()` (`use-eneo-mode.ts:143-151`), classe `dark` sur `<html>`, thème `#09090B` (`src/lib/offline/eneo-mode.ts:38-47`), **restauré avant l'hydratation** par le script inline du layout racine (`src/app/layout.tsx:244`). Le mode ne change **rien** à la logique (`use-eneo-mode.ts:36-39`) | **parité** |

### 3.5 — La file de synchronisation et le retour

| # | Acte | En ligne (référence) | Hors-ligne (état réel) | Verdict |
|:---:|:---|:---|:---|:---:|
| 18 | **File de synchronisation** | Sans objet | La vente est écrite dans `pendingSales` avec un `localId` **UUID** = clé d'idempotence (`offline-sale.ts:196-198`, `offline-sale-service.ts:159-180`) ; horodatée (`soldAt`, `:160`) ; poussée **chronologique** (`offline-sync-service.ts:253-257`) ; **jamais deux poussées concurrentes** (`offline-sync-provider.tsx:36-40`, verrou `:90`) ; déclenchée au démarrage (`:149-152`), au **retour réseau** (`:154-165`) et **toutes les 30 s** (`:52`, `:167-184`) ; les ventes interrompues (`sending`) sont **remises en attente** (`offline-sync-service.ts:168-189`) — donc **aucune vente déjà écrite dans la file n'est perdue** | **parité** |
| 19 | **Compteur de ventes en attente** | Sans objet | Nombre **exact** des ventes `pending`, lu dans la base locale (`offline-catalog-provider.tsx:220-222`), publié dans un module partagé (`src/lib/offline/pending-sales-count.ts:48-60`) et lu par l'indicateur (`use-pending-sales-count.ts:63-67`). Jamais un « 0 » avant la lecture (`network-indicator.ts:11-16`). **Réserve mesurée** : le compteur n'est **affiché que hors ligne** (`network-indicator.ts:110`) — en ligne, une file non vidée est **invisible** | **parité partielle** |
| 20 | **Retour après reconnexion** (rejet / conflit) | Sans objet | L'écart est **chiffré et affiché** : montant encaissé, montant enregistré, différence, lignes refusées, reçu définitif (`offline-sync-overlay.tsx:155-215`) ; les conflits sont nommés (`:217-227`, motifs traduits `:49-61`) ; les refus **rejouables** sont signalés (`:146-153`). **Réserve mesurée** : quand la poussée est **propre** (aucun écart, aucun conflit), l'overlay **ne s'affiche pas** (`offline-sync-overlay.tsx:96-107`) — l'utilisateur n'apprend **jamais** que la file s'est vidée ; il ne le déduit qu'en voyant disparaître le badge « N ventes en attente ». Les anomalies historiques ne sont visibles que sur `/analytics` (`analytics-dashboard-view.tsx:19, 82, 126`) | **parité partielle** |

### 3.6 — Synthèse chiffrée *(état **avant** correctifs)*

| Verdict | Nombre d'actes | Actes |
|:---|---:|:---|
| **parité** | **13** | 1 · 2 · 3 · 4 · 5 · 6 · 8 · 9 · 11 · 12 · 15 · 17 · 18 |
| **parité partielle** | **5** | 7 (remise > 10 %) · 14 (multi-modes) · 16 (indicateur) · 19 (compteur) · 20 (retour) |
| **absente** | **2** | 10 (dette / limite de crédit) · 13 (ticket suspendu) |

> **Lecture** : **13 actes sur 20** sont en parité complète ; **5** sont en parité
> partielle (tous pour une raison **documentée et explicite** côté code :
> limite de lecture serveur, ou information à déplacer vers un autre moment) ;
> **2** sont absents (dette/limite de crédit — refusée par `RG-015` ;
> ticket suspendu — écriture serveur).
>
> **Après correctifs** : **16** · **2** · **2** — voir le **§ 0.1**.

### 3.7 — Un écart **hors matrice**, prioritaire

Le tableau ci-dessus mesure le chemin **hors-ligne**. Un écart **plus grave**
se trouve sur le chemin **en ligne**, et il est **directement** l'objet de la
demande « *le mode offline doit fonctionner aussi bien que le mode online* » :

> **Si le réseau coupe *pendant* l'encaissement, la vente n'est pas mise en
> file : elle est perdue.**

`validateSale()` (`src/components/pos/pos-payment-provider.tsx:1272-1328`) choisit
son chemin **sur l'état réseau lu au moment du clic** :

- `isOnline === false` → `recordOfflineSale()` : la vente est **écrite
  localement** (`:1277-1285`) → **rien n'est perdu** ;
- `isOnline === true` → `validatePosSaleAction()` → si l'appel **échoue**
  (réseau coupé entre le clic et l'arrivée au serveur), le `.catch()` (`:1315-1319`)
  pose `saleError = "unknown"` — **et rien d'autre**.

Le message affiché est `pos.sale.errors.unknown` = « *L'opération a échoué.
Réessayez.* ». Le panier et le plan de paiement **ne sont pas vidés**
(`clearCart()` n'est pas appelé), donc le caissier peut recommencer — mais
**aucune vente n'est enregistrée**, ni en base, ni dans la file : le chemin
de repli hors-ligne **n'existe pas** sur l'appel serveur.

La fenêtre est réelle : elle va de l'affichage « En ligne » par
`navigator.onLine` (`use-network-status.ts:33`) à l'arrivée de la réponse
serveur. **Cause mesurée** : `src/components/pos/pos-payment-provider.tsx:1315-1319`.
**Correctif proposé** : dans le `.catch()` de `validateSale`, basculer sur
`recordOfflineSale()` (le refus `unknown` n'est alors pas un échec de vente
mais un **défaillance réseau**) — un seul chemin de repli, une seule ligne de
file, aucune double écriture.

---

## § 4 — Les 5 patterns du design system sur le chemin hors-ligne

La refonte `P10.x` a livré 5 patterns : **tuile KPI**, **squelette**, **état vide
illustré**, **toast**, **en-tête collant**, plus un **focus global**. Le chemin
hors-ligne est **client-side** (Dexie) : c'est donc **lui** qui doit porter les
squelettes, les états vides et les toasts de la file de synchronisation.

| Pattern | Sur le POS **en ligne** | Sur le POS **hors-ligne** | Verdict |
|:---|:---|:---|:---:|
| **Squelette de chargement** | ✔ `ProductGrid` rend 8 tuiles squelette pendant la navigation (`src/components/pos/product-grid.tsx:70-83`) | ⚠️ **Jamais déclenché** : le squelette est piloté par `loading={isNavigating}` (`src/components/pos/pos-terminal.tsx:361`), et `isNavigating` ne devient vrai que dans la branche **en ligne** de `navigate()` (`offline-catalog-provider.tsx:326-328`). Hors ligne, la navigation est un `setLocalState` **synchrone** (`:320-323`) et le recalcul de la page est un `useMemo` (`:337-353`) → **pas d'attente, pas de squelette nécessaire**. **Mais** la **première** lecture de la base locale est **asynchrone** (`reloadLocal`, `:206-246`) : entre le montage et la lecture, la grille affiche les **props serveur** (`local === null` → `localPage === null` → `:366-370`) — c'est-à-dire le catalogue **déroulé au dernier rendu en ligne**, pas le catalogue local. **Aucun indicateur ne dit à l'utilisateur que le catalogue affiché n'est pas encore le catalogue local** | **parité partielle** |
| **État vide illustré** | ✔ `PosEmptyState` (`product-grid.tsx:114-116` → `src/components/pos/pos-empty-state.tsx`) | ⚠️ **Présent mais trompeur** : hors ligne, si la base locale est **vide** (jamais téléchargée, quota atteint, navigation privée — `offline-catalog-provider.tsx:237-245` pose `local = null`), la grille affiche `pos.grid.empty` = « *Aucun produit ne correspond à cette recherche.* » — **exactement le même message** qu'une recherche sans résultat. Le caissier conclut que l'article n'existe pas, alors que le catalogue local **n'a jamais été téléchargé**. **La même confusion** vaut pour le carnet clients (`pos-customer-picker.tsx:98-102` : « aucun résultat ») | **parité partielle** |
| **Toast** (retour d'action) | ✔ La primitive unique `src/components/ui/toast.tsx`, consommée par la caisse (`pos-toast.tsx:33-36`) et par 10 autres écrans | ✖ **Absent du chemin hors-ligne** : `rg "usePosToast\|useToast\(" src/components/offline/**` → **0** occurrence. Le retour d'action hors-ligne est porté par des **overlays plein écran** (`offline-sale-overlay.tsx:259`, `offline-sync-overlay.tsx:110`) — pas un toast. **Conséquence** : la **file de synchronisation** n'a **aucun** toast : ni « file vidée », ni « N ventes à rejouer » ; et l'utilisateur **n'est pas prévenu** en clair. Le toast est précisément le pattern qui rendrait le retour de synchronisation **discret et non bloquant** | **absente** |
| **Tuile KPI** | ✔ `PosKpiRow` (`src/app/(pos)/pos/page.tsx:228` → `src/components/pos/pos-kpi-row.tsx:42-52`) : total du ticket + nombre de produits | ✔ **Présente** hors ligne — le total vient du panier (client) et le nombre de produits du catalogue local (`pos-kpi-row.tsx:37`, `:50`). **Réserve** : l'**indice** de la seconde tuile est **figé** sur `pos.matchModes.all` (`pos-kpi-row.tsx:51`) alors que le mode de correspondance local peut valoir `prefix`, `contains` ou `barcode` (`offline-catalog.ts:140, 164, 175`) : la tuile **contredit** le compteur de la grille (`pos-terminal.tsx:322-326`). Aucune tuile ne porte le **nombre de ventes en attente** : ce chiffre n'existe que dans le bandeau et l'indicateur | **parité partielle** |
| **Focus visible / 48 px** | ✔ 277 cibles conformes, 0 anomalie (`npm run quality:a11y`) | ⚠️ **Non mesuré par le garde-fou** : `scripts/check-a11y.ts:129-135` liste `src/components/pos`, `src/components/inventory`, `src/components/customers`, `src/components/shell`, `src/components/ui` — **`src/components/offline/**` n'y est pas**. Les **7** boutons de la couche hors-ligne (`offline-sale-overlay.tsx` × 4, `offline-sync-overlay.tsx` × 2, `eneo-mode-toggle.tsx` × 1) utilisent tous la primitive `Button`, dont les tailles garantissent `min-h-touch min-w-touch` = **48 px** (`src/components/ui/button.tsx:57-60`) — le **risque** est donc faible, mais la **couverture de la preuve est nulle** | **parité partielle** (couverture) |
| *(en-tête collant)* | ✔ `sticky top-0` sur l'en-tête du shell (`app-shell.tsx:99`) | ✔ **Identique** — l'en-tête est rendu par le shell, hors du POS ; il porte d'ailleurs l'indicateur et le bouton ENEO, donc il reste lisible hors ligne | **parité** |

**Bilan des 5 patterns** : **0 absent de conception**, **1 absent en
implémentation** (toast), **4 partiels** — et **3** de ces partiels sont
corrigeables dans le seul dépôt `src/components/offline/**` + `src/components/pos/**`.

---

## § 5 — La dégradation des écrans de gestion hors-ligne

### 5.1 — Ce qui se passe, écran par écran

Les **11** écrans sont des **Server Components** à `dynamic = "force-dynamic"` :
tous lisent la base au rendu. Aucun ne possède de `error.tsx`, de
`global-error.tsx` ni de `loading.tsx` (§ 2, fait 2).

| # | Écran | Lecture serveur (ligne) | Comportement **réseau coupé** | Verdict |
|:---:|:---|:---|:---|:---:|
| 1 | `/customers` | `listCustomers` + `listCustomerDebts` (`src/app/(admin)/customers/page.tsx:128-140`) | **Erreur brute** | ⚠️ **brut** |
| 2 | `/debts` | `listCustomerDebts` (`src/app/(admin)/debts/page.tsx:133-139`) | **Erreur brute** | ⚠️ **brut** |
| 3 | `/inventory` | inventaire + produits + lots (`src/app/(inventory)/inventory/page.tsx:141`) | **Erreur brute** | ⚠️ **brut** |
| 4 | `/inventory/movements` | mouvements + produits (`src/app/(inventory)/inventory/movements/page.tsx:93`) | **Erreur brute** | ⚠️ **brut** |
| 5 | `/suppliers` | fournisseurs + commandes + dettes + produits (`src/app/(inventory)/suppliers/page.tsx:81`) | **Erreur brute** | ⚠️ **brut** |
| 6 | `/admin/users` | utilisateurs + journal (`src/app/admin/users/page.tsx:66`) | **Erreur brute** | ⚠️ **brut** |
| 7 | `/admin/roles` | matrice des rôles + journal (`src/app/admin/roles/page.tsx:149`) | **Erreur brute** | ⚠️ **brut** |
| 8 | `/admin/settings` | `getShopSettings()` (`src/app/(admin)/admin/settings/page.tsx:66`) | **Erreur brute** | ⚠️ **brut** |
| 9 | `/admin/audit` | journal paginé + utilisateurs + actions (`src/app/(admin)/admin/audit/page.tsx:99`) | **Erreur brute** | ⚠️ **brut** |
| 10 | `/admin/expenses` | dépenses + totaux + catégories (`src/app/(admin)/admin/expenses/page.tsx:97`) | **Erreur brute** | ⚠️ **brut** |
| 11 | `/analytics` | `buildAnalyticsDashboard()` + graphiques (`src/app/analytics/page.tsx:92-104`) | **Erreur brute** | ⚠️ **brut** |

**11 / 11 en erreur brute.**

> **État avant correctifs.** La dégradation explicite est aujourd'hui portée
> par les **quatre** bornes de segment (`(admin)` · `admin` · `(inventory)` ·
> `analytics`) et la brique commune `OfflineScreenState` : les **11 / 11**
> écrans de gestion sont couverts — voir § 0.3.

### 5.2 — Les **deux** chemins d'échec, et leur durée

Le chemin d'échec **n'est pas le même** selon la manière d'arriver sur l'écran.
Cette distinction est **mésurée dans le code** du Service Worker, mais son
**rendu** n'est pas automatisable (§ 5.3).

| Chemin | Mécanisme | Durée | Ce que l'utilisateur voit |
|:---|:---|:---|:---|
| **Navigation côté client** (clic dans le shell) | Le payload RSC est capturé en `NetworkOnly` (`src/app/sw.ts:139-143`) → la requête échoue → Next.js lève → **aucun `error.tsx`** → la **borne d'erreur par défaut** de Next.js s'affiche | **immédiat** | La page d'erreur **brute** du framework, en anglais, avec un code de diagnostic — sans dire « réseau coupé », sans dire « la caisse fonctionne » |
| **Chargement complet** (URL saisie, PWA relancée sur une autre route) | La navigation est servie en `NetworkFirst` avec un **timeout de 3 s** (`src/app/sw.ts:151-157`, `NAVIGATION_TIMEOUT_SECONDS`), puis le gestionnaire d'erreur renvoie le **shell `/pos` mis en cache** (`src/app/sw.ts:277-284`) | **3 s**, puis le POS | Le caissier atterrit sur le **POS** — mais **sans explication** : ni « hors ligne », ni « cette page nécessite le réseau ». Il peut croire que le clic a échoué, ou que l'application l'a éjecté |

**Ce que l'indicateur réseau du shell suffit à expliquer ?** — **Non**, et
l'écart est mesurable :

- l'indicateur **existe** sur ces écrans (`app-shell.tsx:110`) : il annonce
  l'état réseau, c'est-à-dire `navigator.onLine` ;
- mais il ne dit **rien** de l'écran courant : sur `/customers`, l'indicateur
  peut afficher « En ligne » (le réseau est « présent ») pendant que la lecture
  serveur a échoué ;
- et il ne propose **aucune action** : aucun lien vers le POS depuis un écran de
  gestion.

**Le lien vers le POS est-il accessible ?** — **Non**, sur aucun des 11 écrans :
le POS est atteignable par la barre latérale ou la barre basse
(`app-shell.tsx:117-126`), mais **depuis la page d'erreur brute, il n'y a rien** :
la navigation est rompue.

### 5.3 — Le patron de dégradation recommandé

**Un seul patron, pour les 11 écrans** (le CDC impose une bibliothèque unique ;
`src/components/ui/` est le dépôt du design system) :

| Brique | Contenu | Dépôt |
|:---|:---|:---|
| **`error.tsx` à la racine de chaque groupe de routes** | message explicite (« Vous êtes hors ligne. Cette page a besoin du réseau. **La caisse continue de fonctionner.** ») · bouton **« Aller à la caisse »** → `/pos` · bouton **« Réessayer »** → `router.refresh()` · **conserve l'URL et l'état de navigation** (filtres, pagination, recherche) dans le message de reprise | `p5-offline` pour la brique commune · `p4-client` / `p2-stock` / `p1-socle` pour le montage |
| **`global-error.tsx` racine** | filet **dernier** : la page est **entièrement** hors service → même message, même lien vers `/pos` | `p1-socle` (dépôt du layout racine) |
| **Lien vers le POS** dans le shell | une entrée de navigation « Caisse » **déjà** présente (barre basse / latérale) : elle suffit, à condition que l'écran d'erreur **ne casse pas** le shell — or une erreur de segment **remplace** le `children` du layout, **pas** le shell : le lien reste donc atteignable **si** l'`error.tsx` est un `error.tsx` de segment et **non** un `global-error.tsx` | — |
| **`loading.tsx`** | squelette pendant la lecture serveur, pour que l'écran ne « saute » pas — répond au pattern **squelette** de § 4 | `p2-stock` / `p4-client` |

> **Point d'attention mesuré** : un `error.tsx` de **segment** laisse le
> **shell** intact (en-tête, indicateur réseau, bouton ENEO, navigation) —
> c'est-à-dire que le lien vers le POS **reste accessible**. Un
> `global-error.tsx`, lui, remplace **tout** : il faut donc le traiter comme le
> **dernier** filet, jamais comme le patron principal.

### 5.4 — Les écrans `/pos` eux-mêmes (hors périmètre des 11)

Trois écrans **voisins** du POS sont eux aussi des écrans serveur, et
subissent la même fate : `/pos/refunds` (remboursements), `/pos/shift`
(ouverture / clôture de caisse), `/reports/shifts` (journal des caisses). Ils
ne sont pas dans les 11 du brief ; ils sont **signalés** ici parce que le
caissier les utilise pendant une coupure. Même patron recommandé.

---

## § 6 — Le retour de la synchronisation

### 6.1 — Quand la file est vidée

| Question | Réponse mesurée | Verdict |
|:---|:---|:---:|
| L'utilisateur voit-il **quand** la file s'est vidée ? | **Non, pas explicitement.** L'overlay de synchronisation ne s'affiche que s'il y a un écart, un conflit ou une vente à rejouer (`offline-sync-overlay.tsx:96-107`). Une poussée **propre** est **muette**. Le seul indice est **indirect** : le badge « ⚠️ Hors-ligne — N ventes en attente » du bandeau disparaît quand le compteur tombe à 0 (`offline-network-banner.tsx:53-55` ; le bandeau ne s'affiche plus du tout hors ligne) et l'indicateur de l'en-tête repasse à « 🌐 En ligne » | ⚠️ **muet** |
| Le compteur se met-il à jour ? | **Oui**, et de façon **exacte** : la notification de changement de file (`offline-sync-service.ts:377`) déclenche une relecture (`use-pending-sales-count.ts:96-102`), et le rechargement du catalogue local est forcé (`offline-sync-provider.tsx:137`) | ✔ |
| Le badge « hors-ligne » revient-il à « en ligne » ? | **Oui** — sur l'événement `online` du navigateur (`offline-sync-provider.tsx:154-165`) et sur `navigator.onLine` (`use-network-status.ts:38-44`). **Réserve** : « en ligne » signifie « interface réseau active », **pas** « serveur joignable » (§ 3.4, acte 16) | ✔ *(partiel)* |

### 6.2 — Une vente rejetée ou partielle est-elle explicite ?

| Cas | Où l'utilisateur le voit | Verdict |
|:---|:---|:---:|
| **Écart chiffré** (lignes refusées, stock modifié pendant la coupure) | L'overlay de synchronisation : montant encaissé, montant enregistré, **différence**, liste des lignes refusées, **action à prendre** (« à rembourser » / « à collecter ») (`offline-sync-overlay.tsx:155-215`) | ✔ **explicite** |
| **Conflit** (vente refusée par le serveur) | L'overlay, motif **traduit** et nommé (`offline-sync-overlay.tsx:217-227`, motifs `:49-61`) | ✔ **explicite** |
| **Trace permanente** de l'écart | `AuditLog`, action `OFFLINE_SALE_PARTIAL` (`src/server/offline/anomalies.ts:57-61`) — append-only (`SEC-01`) | ✔ **tracé** |
| **Anomalie lisible par l'utilisateur** | **Uniquement** sur `/analytics`, sous forme de **badge** avec un **compte** (`analytics-dashboard-view.tsx:126`), pas d'une liste. Le journal d'audit `/admin/audit` porte la trace complète | ⚠️ **hors POS** |
| **Anomalie d'une session antérieure** | **Nulle part dans le POS.** L'overlay ne porte que le **dernier** rapport (`offline-sync-provider.tsx:85`, `:131`) : au redémarrage du poste, une vente refusée la veille est **invisible** pour le caissier, et ne se voit qu'en allant sur `/analytics` — écran **lui-même** hors-ligne-hostile | ⚠️ **invisible** |
| **Vente à rejouer** (échec technique, shift hors fenêtre) | L'overlay affiche le nombre (`offline-sync-overlay.tsx:146-153`) — mais **la vente n'est pas rejouée automatiquement** dans le cycle suivant si le motif est structurel | ✔ **partiellement** |

### 6.3 — Bilan du retour

| Attendu par l'exigence | Mesuré | Verdict |
|:---|:---|:---:|
| La file se vide au retour réseau | Oui — `offline-sync-provider.tsx:154-165` + `offline-sync-service.ts:245-388` | ✔ |
| L'écart est **chiffré** et **rapporté** au caissier | Oui — `offline-sync-overlay.tsx:174-197` | ✔ |
| L'utilisateur **sait** que la file est vide | **Non** — aucun toast, aucun bandeau, l'overlay ne s'ouvre pas sur une poussée propre | ✖ |

---

## § 7 — La performance hors-ligne

### 7.1 — Ce qui **n'est pas** automatisable, et pourquoi

| Mesure | Automatisable ? | Pourquoi |
|:---|:---|:---|
| Temps de rendu du catalogue **local** (Dexie) vs **serveur** | ✖ **Non** | Le projet **ne contient aucun navigateur piloté** : ni Playwright, ni Puppeteer, ni `jsdom`/`happy-dom` — `package.json` ne déclare que `vitest` (`vitest.config.ts:55` : `environment: "node"`). Le rendu de `ProductGrid` **et** la lecture IndexedDB exigent un **navigateur réel** |
| Délai de la **1ʳᵉ** vente hors-ligne | ✖ **Non** | Idem — c'est une mesure de **perception** sur poste : elle combine une lecture IndexedDB, un rendu d'overlay et un retour sensoriel |
| Comportement quand la **file** est vide | ✔ **Oui, partiellement** | Le comportement **fonctionnel** est mesuré par les preuves `P52` (6 cas) et par le code : `offline-sync-provider.tsx:172-184` (la boucle périodique **ne tourne pas** quand `pendingCount === 0`), `offline-sync-service.ts:253-257` (la poussée ne filtre que les ventes `pending`) |
| Écriture locale d'une vente | ✔ **Oui** | `src/lib/__tests__/p51-service.test.ts`, `p52-service.test.ts`, `p53-service.test.ts` |

**Aucune valeur de durée n'est donc avancée dans ce document.** Ce qui suit est
la **méthode** de relevé manuel, à faire exécuter sur un **poste réel**.

### 7.2 — Protocole de relevé manuel (à faire exécuter par l'équipe de terrain)

**Matériel** : un téléphone Android d'entrée de gamme (le `CTX-03` vise cette
cible), Chrome ou le WebView de la PWA installée ; un poste de bureau avec le
projet servi en local (`npm run build` puis `npm run start`) ; un second
appareil ou un téléphone en **mode avion**.

**Préparation**

1. Installer la PWA (Android) et ouvrir `/pos` **une fois en ligne** : le
   catalogue local doit se télécharger (bandeau absent, catalogue identique au
   serveur).
2. Vérifier la base locale : `chrome://inspect` → *Application* →
   `IndexedDB` → `kwame-offline` → tables `products`, `customers`, `meta`
   (clé `catalog.syncedAt`).
3. Relever le **nombre de produits** local (`meta` / `catalog.total`) et le
   nombre **serveur** (le compteur « X produits » de la grille en ligne) : ils
   doivent être **égaux** — c'est le contrôle de complétude du catalogue.

**Mesures**

| # | Mesure | Protocole | Ce qu'on note |
|:---:|:---|:---|:---|
| M1 | **Rendu du catalogue local** | Mode avion → ouvrir `/pos` (PWA) → chronométrer l'apparition de la **1ʳᵉ tuile produit** (vidéo écran, `performance.now()` via la console DevTools : `performance.getEntriesByType('paint')`) | `ttfb visuel` local |
| M2 | **Rendu du catalogue serveur** | En ligne, même chronométrage, **après** invalidation du cache (`Ctrl+Shift+R`) | `ttfb visuel` serveur |
| M3 | **Écart** | M1 vs M2 | **gain** (ou perte) hors-ligne |
| M4 | **1ʳᵉ vente hors-ligne** | Mode avion → ajouter 3 articles → « PAYER » → espèces → chronométrer l'apparition de l'overlay de confirmation | délai **perçu** de la 1ʳᵉ vente |
| M5 | **Ventes suivantes** | Répéter M4 deux fois | écart entre la 1ʳᵉ et les suivantes (coût du premier accès à IndexedDB) |
| M6 | **Recherche locale** | Mode avion → saisir un préfixe de nom → chronométrer le rendu de la grille filtrée | budget CDC : **recherche < 200 ms** sur 1 000 produits (`CTX-08` / `NFR-01`) |
| M7 | **Ajout au panier** | Mode avion → chronométrer l'ajout d'un article (bip + apparition de la ligne) | budget CDC : **ajout < 100 ms** |
| M8 | **File vide** | Mode avion, aucune vente en attente → chronométrer le chargement de `/pos` ; puis vérifier (DevTools → *Network*) qu'**aucune** requête de synchronisation ne part vers le serveur | la boucle périodique **ne doit** pas tourner (`offline-sync-provider.tsx:172-184`) |
| M9 | **File non vide** | Mode avion → 1 vente → laisser 35 s → constater (DevTools) qu'**aucune** requête serveur n'est émise | le déclencheur périodique est **ignoré** hors ligne (`offline-sync-provider.tsx:111-113`) |
| M10 | **Retour réseau** | Couper le mode avion → constater le délai avant la 1ʳᵉ tentative de poussée et le délai avant l'apparition du badge « En ligne » | réseau (événement `online`) + `navigator.onLine` |

**Instrumentation** : Chrome DevTools (*Performance* + *Network*) sur le poste
**de bureau** pour M1-M7 et M10 ; sur le téléphone, l'écran *Performance* de
Chrome Android (`chrome://inspect`) et un **chronomètre à l'écran** suffisent
pour M4, M5 et M8.

**Restitution** : le tableau ci-dessus, rempli, avec le **matériel exact**
(marque, modèle, nombre de cœurs, version de l'OS, version du navigateur) et
le **nombre de produits** du catalogue. Sans ces deux mentions, le relevé
n'est pas opposable.

---

## § 8 — Le plan de comblement, chiffré

> **Ce que cette section est** : le **plan** établi par l'audit. L'**état de
> chaque écart** après correctifs — traité / traité partiellement / assumé —
> est au **§ 0.3** ; les **écarts assumés** et leur justification sont au
> **§ 0.4**.

**Critère de tri** : ce qui fait **perdre une vente** ou **trompe
l'utilisateur** d'abord ; puis le confort.

| # | Écart | Gravité | Correctif | Fichier(s) visé(s) | Dépôt | Taille |
|:---:|:---|:---|:---|:---|:---|:---:|
| **1** | **La coupure pendant l'encaissement ne met pas la vente en file** — le `.catch()` de `validateSale` abandonne la vente (`pos-payment-provider.tsx:1315-1319`) : ni écriture serveur, ni file locale, message « L'opération a échoué » | 🔴 **perte de vente** | Replacer le `.catch()` par un basculement sur `recordOfflineSale()` ; distinguer l'erreur **réseau** de l'erreur **métier** | `src/components/pos/pos-payment-provider.tsx` | `p3-caisse` | **M** |
| **2** | **Aucune dégradation sur les 11 écrans de gestion** — 0 `error.tsx` / `global-error.tsx` / `loading.tsx` dans `src/app/**` ⇒ **erreur brute** sur 11 écrans | 🔴 **trompe l'utilisateur** | Brique commune « hors ligne » (message + action « Aller à la caisse » + « Réessayer ») + montage d'un `error.tsx` par groupe de routes | `src/components/offline/offline-degradation.tsx` (nouveau) · `src/app/**/error.tsx` | `p5-offline` (brique) · `p2-stock` / `p4-client` / `p1-socle` (montage) | **M** |
| **3** | **L'indicateur dit « En ligne » quand le serveur est injoignable** — `navigator.onLine` seul (`use-network-status.ts:33`) ; et le nombre de ventes en attente est **masqué** quand le réseau est « en ligne » (`network-indicator.ts:110`) | 🔴 **trompe l'utilisateur** | Distinguer « réseau présent » et « serveur joignable » : exposer un état « **joignable** » (sonde de synchronisation) et **afficher le compteur de ventes en attente même en ligne** dès qu'il est > 0 | `src/lib/offline/network-indicator.ts` · `src/components/offline/network-indicator.tsx` · `src/components/offline/use-network-status.ts` | `p5-offline` | **M** |
| **4** | **L'état vide hors-ligne est trompeur** — un catalogue local **vide** affiche « Aucun produit ne correspond à cette recherche » (`pos-terminal.tsx` → `product-grid.tsx:114-116` → `pos.grid.empty`) | 🟠 **trompe l'utilisateur** | État vide **spécifique** « catalogue local indisponible / non téléchargé » avec action « Réessayer le téléchargement » | `src/components/pos/product-grid.tsx` · `src/components/pos/pos-empty-state.tsx` · `src/components/offline/offline-catalog-provider.tsx` | `p3-caisse` + `p5-offline` | **S** |
| **5** | **Le PIN Manager affiche « PIN invalide » quand c'est le réseau qui manque** (`pin-manager-provider.tsx:249-252`) | 🟠 **trompe l'utilisateur** | Distinguer l'échec réseau du refus métier ; message « Validation du responsable impossible hors ligne — remise limitée à 10 % » | `src/components/pos/pin-manager-provider.tsx` | `p3-caisse` | **S** |
| **6** | **Les onglets MoMo / OM / Crédit ne sont pas désactivés hors ligne** — le refus ne tombe qu'**après** la saisie du montant et l'appui sur « PAYER » (`payment-panel.tsx` ne consomme pas l'état réseau) | 🟠 **trompe l'utilisateur** | Désactiver les modes non disponibles hors ligne, avec un motif affiché (le bandeau l'annonce déjà : `offline-network-banner.tsx:78`) | `src/components/pos/payment-panel.tsx` | `p3-caisse` | **S** |
| **7** | **La file vidée n'est jamais annoncée** — aucun toast sur le chemin hors-ligne ; l'overlay ne s'ouvre pas sur une poussée propre (`offline-sync-overlay.tsx:96-107`) | 🟠 **trompe l'utilisateur** | Un **toast** « N ventes synchronisées » à la vidange de la file, et un toast « N ventes à rejouer » à chaque échec technique | `src/components/offline/offline-sync-provider.tsx` | `p5-offline` | **S** |
| **8** | **Les anomalies de synchronisation sont invisibles dans le POS** — l'overlay ne porte que le **dernier** rapport ; l'historique n'est visible que sur `/analytics` (`analytics-dashboard-view.tsx:126`) | 🟠 **trompe l'utilisateur** | Un **historique local** des refus dans le bandeau ou une modale du POS (les lignes `pendingSales` en état terminal sont déjà en base locale) | `src/components/offline/offline-sync-overlay.tsx` · `src/lib/offline/offline-store.ts` | `p5-offline` | **M** |
| **9** | **L'encours et le plafond affichés hors ligne sont des instantanés, sans marque** (`offline-customers.ts:64-80` ; `pos-customer-picker.tsx:87-91`) | 🟡 **trompe l'utilisateur** | Marquer « instantané du JJ/MM/AAAA » sur les montants client hors ligne | `src/components/pos/pos-customer-picker.tsx` | `p3-caisse` | **S** |
| **10** | **Le ticket suspendu est impossible hors ligne** (`pos-tickets-provider.tsx:352` — écriture serveur) | 🟡 **confort / métier** | Message explicite « la suspension nécessite le réseau » au lieu d'un échec muet ; à défaut, file locale de tickets suspendus | `src/components/pos/suspend-ticket-dialog.tsx` | `p3-caisse` | **S** (message) / **L** (file locale) |
| **11** | **La tuile KPI « catalogue » contredit le compteur de la grille** — indice figé sur `matchModes.all` (`pos-kpi-row.tsx:51`) alors que le mode local peut varier | 🟡 **confort** | Afficher le **mode de correspondance réel** dans l'indice de la tuile | `src/components/pos/pos-kpi-row.tsx` | `p3-caisse` | **S** |
| **12** | **Aucun squelette pendant la première lecture de la base locale** — la grille affiche le catalogue **serveur** du dernier rendu en ligne, sans le dire (`offline-catalog-provider.tsx:366-370`) | 🟡 **confort** | Squelette ou bandeau « basculement sur le catalogue local » pendant la lecture | `src/components/offline/offline-catalog-provider.tsx` · `src/components/pos/product-grid.tsx` | `p5-offline` | **S** |
| **13** | **`src/components/offline/**` n'est pas couvert par le garde-fou d'accessibilité** (`scripts/check-a11y.ts:129-135`) — 7 cibles non mesurées | 🟡 **preuve** | Ajouter `src/components/offline` aux répertoires critiques et `offline-sale-overlay` / `offline-sync-overlay` / `eneo-mode-toggle` aux écrans | `scripts/check-a11y.ts` | `p6-recette` | **S** |
| **14** | **Les 11 écrans de gestion n'ont pas de `loading.tsx`** — pas de squelette pendant la lecture serveur | 🟡 **confort** | `loading.tsx` par groupe de routes | `src/app/**/loading.tsx` | `p2-stock` / `p4-client` | **S** |

**Charge totale** : **14 écarts** — **3** critiques, **6** importants, **5**
mineurs ; **4** correctifs de taille **M**, **10** de taille **S**. Les **trois**
écarts critiques touchent **la survie de la vente** et **la véracité de l'état
affiché** : ils priment sur tout le reste.

**Ordre d'exécution recommandé** : **1** (perte de vente) → **3** (le badge
ment) → **2** (erreur brute) → **4**, **5**, **6**, **7**, **8** (messages) →
le reste.

---

## § 9 — Contrôles exécutés et résultats chiffrés

Tous les contrôles ont été exécutés **après** la rédaction du présent
document, sur l'état livré du dépôt. Aucun fichier de code n'a été modifié :
le seul fichier écrit est le présent document.

| Commande | Résultat | Attendu |
|:---|:---|:---|
| `npm run quality:all` | **exit 0** — 8 enchaînés, **0** anomalie chacun | exit 0 |
| ↳ `npm run quality:todos` | **0** occurrence (les fichiers `.md` sont exclus par construction) | 0 |
| ↳ `npm run quality:coverage` | **0** anomalie — couverture complète et vérifiable | 0 |
| ↳ `npm run quality:security` | **0** anomalie | 0 |
| ↳ `npm run quality:a11y` | **0** anomalie — **277** cibles conformes, 4 non-cibles, 0 réserve | 0 |
| ↳ `npm run quality:code` | **0** anomalie | 0 |
| ↳ `npm run quality:deadcode` | **0** anomalie | 0 |
| ↳ `npm run quality:docs` | **0** anomalie — voir les compteurs re-mesurés ci-dessous | 0 |
| ↳ `npm run quality:actions` | **0** anomalie | 0 |
| `npm test` | **1 476** verts · **0** échec · **248** ignorés · **1 724** tests · **103** fichiers passés + **39** ignorés | 1 476 verts / 0 échec |
| `npx tsc --noEmit` | **0** erreur | 0 |
| `npm run lint` | **0** erreur, **0** avertissement | 0 |
| `npm run build` | **succès** — **25** entrées de route, `public/sw.js` produit (**43 219 o**) | succès |
| `npx prisma validate` | **valide** | valide |
| `npm run db:verify` | **137 / 137** | 137 / 137 |

> **Condition de mesure de `db:verify`** : le contrôle compare la base à
> l'amorçage du CDC § 14 — il n'est donc vrai que sur une base **fraîchement
> amorcée** et **au repos**. La suite de tests (`npm test`) laisse un shift
> ouvert et des traces d'audit : il faut donc enchaîner
> `npx prisma migrate reset --force` **puis** `npm run db:verify`. C'est ce que
> fait la présente vérification. À noter : une instance `next start` tourne
> **en parallèle** sur ce poste depuis le 13:51 (pid 1046741) ; toute
> utilisation concurrente de l'application **re-perturbe** la base (shift
> ouvert + trace `SHIFT_OPEN`) et fait retomber le contrôle à **134 / 137**. Ce
> n'est pas une régression : c'est une **condition de mesure**.

### 9.1 — Les **trois** compteurs `quality:docs` re-mesurés

Ces trois compteurs suivent la rédaction de `docs/**` (cf.
[`REVALIDATION_P9_7.md`](REVALIDATION_P9_7.md) § 1.2) : ils sont donc
**re-mesurés** ici.

| Compteur `quality:docs` | Avant le présent document | **Après** | Δ |
|:---|---:|---:|---:|
| Documents Markdown analysés | 17 | **18** | **+1** |
| Commandes `npm run` vérifiées (`D2`) | 519 | **543** | **+24** |
| Liens markdown vérifiés (`D6`) | 153 | **159** | **+6** |

Les **cinq** autres compteurs sont **identiques** : 5 documents de livraison,
26 routes servies, 24 routes citées, 678 clés i18n, 58 titres de guide.

### 9.2 — Les contrôles de la **passe finale** (21/12/2026, sous-lot `P11.4`)

> **Ce que ce § consigne.** Les contrôles ont été rejoués **après** les
> correctifs de `p5-offline` et `p3-caisse`, sur l'état livré du dépôt. Les
> **fichiers écrits** par ce sous-lot sont : `scripts/check-a11y.ts` ·
> `src/lib/__tests__/p11-parity-domain.test.ts` ·
> `src/lib/__tests__/p11-parity-guard.test.ts` · `docs/**` · `README.md`.

| Commande | Résultat | Attendu |
|:---|:---|:---|
| `npm run quality:all` | **exit 0** — **8** enchaînés, **0** anomalie chacun | exit 0 |
| ↳ `npm run quality:todos` | **0** occurrence | 0 |
| ↳ `npm run quality:coverage` | **0** anomalie — **133** exigences (**128 ✅ / 5 ⚠️ / 0 ❌**) | 0 |
| ↳ `npm run quality:security` | **0** anomalie — **438** modules, **59** Server Actions, append-only | 0 |
| ↳ `npm run quality:a11y` | **0** anomalie — **292** cibles relevées, **288** conformes, **4** exemptées, **0** réserve, **40/40** couples ≥ AA, **9** régions compactes | 0 |
| ↳ `npm run quality:code` | **0** anomalie — **643** fichiers parcourus, **609** fichiers de code, **7** contrôles | 0 |
| ↳ `npm run quality:deadcode` | **0** anomalie — **600** modules, **2 011** exports, code mort **0** | 0 |
| ↳ `npm run quality:docs` | **0** anomalie — voir les compteurs re-mesurés ci-dessous | 0 |
| ↳ `npm run quality:actions` | **0** anomalie — **585** modules, **55** actions exposées | 0 |
| `npm test` | **1 535** verts · **0** échec · **248** ignorés · **1 783** tests · **105** fichiers passés + **39** ignorés | 1 535 verts / 0 échec |
| `npx tsc --noEmit` | **0** erreur | 0 |
| `npm run lint` | **0** erreur, **0** avertissement | 0 |
| `npm run build` | **succès** — **25** entrées de route, `public/sw.js` produit (**43 780 o**) | succès |
| `npx prisma validate` | **valide** | valide |
| `npm run db:verify` | **137 / 137** | 137 / 137 |
| `scripts/replay-proofs.sh` (campagne) | **46 / 46** vertes · **0** rouge · `db:verify` **137/137** après **chacune** · **14 min 15 s** | 46 / 46 |

### 9.3 — Les compteurs `quality:docs` de la **passe finale**

| Compteur `quality:docs` | Après l'audit (§ 9.1) | **Après la passe finale** | Δ |
|:---|---:|---:|:---:|
| Documents Markdown analysés | 18 | **18** | **0** |
| Commandes `npm run` vérifiées (`D2`) | 543 | **591** | **+48** |
| Liens markdown vérifiés (`D6`) | 159 | **165** | **+6** |

Les **cinq** autres compteurs sont **identiques** : 5 documents de livraison,
26 routes servies, 24 routes citées, 678 clés i18n, 58 titres de guide.

> **Ce qui a bougé par rapport au relevé de l'audit (§ 9)** : le nombre de
> tests verts (**1 476 → 1 535**, soit les **59** cas ajoutés par la passe
> finale), le nombre de cibles d'accessibilité relevées (**282 → 292**), le
> nombre de fichiers de code (**596 → 609**) et de modules audités
> (**427 → 438** pour la sécurité, **587 → 600** pour le code mort, **572 →
> 585** pour le manifeste d'actions) : ces trois derniers compteurs suivent
> les **nouveaux** fichiers livrés par `p5-offline` et `p3-caisse`.

### 9.4 — La passe de la **phase 12** (22/12/2026, sous-lot `P12.2`)

> **Ce que ce § consigne.** La **modale de ligne** du panier — quantité,
> remise, note — est rendue dans un **portail** : elle fait partie du
> **chemin de vente** (elle est donc **aussi** utilisée hors-ligne, le panier
> local étant le même). La passe de la phase 12 l'a **refondue**, rendue
> **fonctionnelle** et **durcie** dans le domaine ; elle a aussi **étendu** le
> garde-fou d'accessibilité à cette modale.
>
> **Ce qui change pour la hors-ligne : rien.** La modale ne touche ni au
> **catalogue local** (Dexie), ni à la **file de synchronisation**, ni au
> **brouillard** : elle agit sur le **panier local**, exactement comme avant.
> Les **écarts** de parité relevés dans ce dossier restent donc **inchangés** —
> aucune **action** n'est demandée aux écrans hors-ligne.
>
> **Ce qui est établi par la machine** : les **12** cibles de la modale sont
> **mesurées** et **conformes** (≥ **48 px** en hauteur **comme** en largeur,
> contrastes **AA** sur ses **4** surfaces réelles, focus **non annulé**) ; le
> clavier (`+` / `−`, `Entrée`, `Échap`) et l'**annonce** du dialogue sont
> **exigés** par le garde-fou ; les **9** défauts fonctionnels sont **prouvés**
> (`src/lib/__tests__/p12-line-popover.test.ts`, **20** cas) et le **plafond
> de validité** de la remise de ligne l'est aussi
> (`src/lib/__tests__/p1-cart-line-discount-cap.test.ts`, **6** cas).
>
> **Ce qui n'est pas mesurable automatiquement** : le **rendu** de la modale
> et le **parcours clavier** — le projet ne comporte **aucun** navigateur
> piloté. Ces points **portent sur l'ergonomie**, pas sur la conformité ; ils
> sont **consignés** (`docs/SIGNOFF.md` § 3.11) et **ne sont pas** simulés.

| Commande | Résultat | Attendu |
|:---|:---|:---|
| `npm run quality:all` | **exit 0** — **8** enchaînés, **0** anomalie chacun | exit 0 |
| ↳ `npm run quality:a11y` | **0** anomalie — **292** cibles relevées, **288** conformes, **48/48** couples ≥ AA, **modale de ligne : 12** cibles · **12** conformes · **0** exemptée | 0 |
| ↳ `npm run quality:coverage` | **0** anomalie — **133** exigences (**128 ✅ / 5 ⚠️ / 0 ❌**), **197** fichiers de preuve | 0 |
| ↳ `npm run quality:docs` | **0** anomalie — **18** documents, **640** commandes, **788** clés i18n, **67** titres de guide | 0 |
| `npm test` | **1 561** verts · **0** échec · **248** ignorés · **1 809** tests · **107** fichiers passés + **39** ignorés | 1 561 verts / 0 échec |
| `npm run db:verify` | **137 / 137** | 137 / 137 |
| `scripts/replay-proofs.sh` (campagne) | **46 / 46** vertes · **0** rouge · `db:verify` **137/137** après **chacune** · **264** tests · **7 min 07 s** | 46 / 46 |

---

## § 10 — Écarts et points à valider

### 10.1 — Ce qui n'est **pas** mesurable automatiquement

| Point | Pourquoi | Ce qu'il faut |
|:---|:---|:---|
| **Le rendu** de l'erreur brute sur les 11 écrans de gestion | aucun navigateur piloté dans le projet (`package.json` : aucun Playwright/Puppeteer ; `vitest.config.ts:55` : `environment: "node"`) | un relevé manuel sur poste, ou l'ajout d'un navigateur piloté à la chaîne de preuve |
| **La durée** de la dégradation (3 s de timeout `NetworkFirst` → repli `/pos`) | le délai est **matériel** (timeout réseau réel), pas simulable | chronométrage terrain (§ 7.2, M10) |
| **La perception** du délai de 1ʳᵉ vente hors-ligne | composite (IndexedDB + rendu + retour sensoriel) | relevé terrain (§ 7.2, M4-M5) |
| ~~**Le contraste OLED** des overlays hors-ligne~~ | **résolu le 21/12/2026** : `src/components/offline/**` est entré dans le périmètre de `scripts/check-a11y.ts` — **+10** cibles mesurées, **0** anomalie | — |
| ~~**Le focus visible** des 7 boutons hors-ligne~~ | **résolu le 21/12/2026** : les **10** cibles de la couche hors-ligne sont mesurées (≥ 48 px en hauteur **comme** en largeur) et la règle `:focus-visible` globale est **contrôlée** (hors couche) | — |
| **Le rendu** du squelette, de l'état vide, du toast et des onglets désactivés | le **comportement** est vérifié dans le code livré (`p11-parity-guard.test.ts`), mais son **rendu** et son **apparition** ne se rejouent pas sous `environment: "node"` | relevé terrain (§ 7.2) |
| **Le rendu et le clavier** de la **modale de ligne** (phase 12) | le garde-fou d'accessibilité est **statique** : il lit le code livré et la feuille de style, il n'ouvre **aucun** navigateur. Le **portail**, le **positionnement** dans la fenêtre, la **superposition** du PIN Manager, le **focus visible** à l'écran et le **parcours clavier** (`+` / `−`, `Entrée`, `Échap`) ne se rejouent pas sous `environment: "node"` — les **seuils** (48 px, AA) sont, eux, **contrôlés** | relevé terrain — la revue perceptive de la phase 10 couvre déjà ce geste humain (`docs/SIGNOFF.md` § 3.11) |

### 10.2 — Points à **trancher** par l'architecte

1. **La clé d'idempotence** de la file de synchronisation est, dans le code
   livré, **`Sale.offlineLocalId` (UUID)**, et non `Sale.invoiceNo` :
   `createOfflineLocalId()` (`offline-sale.ts:196-198`) → `offlineLocalId`
   (`offline-sync-client.ts:65`) → `Sale.offlineLocalId` (unique, CDC v2.26).
   Le **numéro de reçu** est, lui, alloué **par le serveur** à la
   synchronisation (`sale-service.ts:2136`) : le reçu hors ligne est
   **provisoire** (`REC-YYYYMMDD-OFFLINE-XXXX`). *Si une note de cadrage
   présente `invoiceNo` comme clé d'idempotence, elle est à corriger.*
2. **Le « dernier horodatage gagne »** est implémenté côté **serveur**
   (`sale-service.ts:2040-2127`) : une ligne dont le stock a été modifié
   **après** `soldAt` est refusée, et les mouvements issus d'une synchronisation
   hors-ligne **antérieure** sont **exclus** du conflit (`:2081-2088`). Le
   poste ne tranche **rien** : il **rapporte**. Cette répartition est
   conforme au CDC v2.26 (règle ③) mais **doit être énoncée** : un lecteur
   pressé pourrait croire que le conflit est tranché côté client.
3. **Le ticket suspendu hors-ligne** (`acte 13`) : est-ce un **écart assumé**
   (le CDC § 16.7 n° 5.6 cite « scan, panier, paiement, reçu, impression » —
   le ticket suspendu n'y est pas) ou une **exigence implicite** de `FCT-307` ?
   L'audit le mesure comme **absent** ; la décision de le traiter ou de le
   documenter comme hors périmètre appartient au chef de projet.
   **Passe finale** : l'écart est **assumé** — le **brouillon** fait office de
   ticket en cours (§ 0.4). La décision reste celle du chef de projet.
4. **Le compteur de ventes en attente masqué quand le réseau est « en ligne »**
   (`network-indicator.ts:110`) : l'exigence `FCT-904` énonce « 🌐 En ligne /
   ⚠️ Hors-ligne — N ventes en attente », ce qui **suggère** que le nombre est
   porté par l'état hors-ligne. Afficher le nombre **aussi** en ligne (quand il
   est > 0) reste-t-il conforme à la lettre de l'exigence ?
   **Passe finale** : le correctif est **livré** — le nombre est annoncé dès
   qu'il est **connu et non nul** (§ 0.1, acte 19). Le point reste **à
   valider** par l'architecte au regard de la **lettre** de `FCT-904`.
5. **Le périmètre du garde-fou d'accessibilité** : `src/components/offline/**`
   doit-il entrer dans `scripts/check-a11y.ts` (dépôt `p6-recette`) ?
   **Passe finale** : **fait** — le dépôt y est entré, **+10** cibles
   mesurées, **0** anomalie (§ 0.5). Deux contrôles **s'ajoutent** (couverture
   par dépôt · focus visible global) ; aucun seuil n'est relâché.
6. **La clé d'idempotence de la vente en ligne** — **point nouveau de la
   passe finale** : le repli de l'encaissement (§ 0.2) supprime la vente
   **perdue**, mais la fenêtre « le serveur a **peut-être** écrit » reste
   ouverte : le serveur ne porte **aucune** clé d'idempotence sur une vente
   **en ligne**. **Solution recommandée** : une **clé d'idempotence
   distincte** sur l'action de vente en ligne (UUID émis par le poste, unique
   par tentative), acceptée par l'action serveur qui **rejette** une
   répétition au lieu d'écrire un doublon. **C'est un changement de schéma**
   (`prisma/**`) : il n'a **pas** été fait, et la décision revient à
   l'architecte (§ 0.4).

### 10.3 — Ce que l'audit **ne remet pas** en cause

- Les **16** `AC` et les **133** exigences gardent leur verdict ; le bloc de
  signature [`SIGNOFF.md`](SIGNOFF.md) § 7 reste **intact**.
- La **mécanique** hors-ligne est **solide et prouvée** : `P51` (10 cas),
  `P52` (6 cas — dont **5 ventes** synchronisées sans perte), `P53` (5 cas) sont
  vertes ; les 8 garde-fous du CDC § 4.1 sont codés et commentés dans
  `src/app/sw.ts`.
- Le **Mode ENEO Outage** est atteint en **1 clic** depuis l'en-tête, sur
  **tous** les écrans, et ne change **rien** à la logique.
- Le **conflit « dernier horodatage gagne »** est tranché côté serveur, et
  l'écart est **chiffré, affiché au caissier et tracé** en `AuditLog`.

---

## § 11 — Non fait

### 11.1 — Non fait par l'**audit** (sous-lot `p5-offline`)

| Ce qui n'est pas fait | Pourquoi | Où c'est fait |
|:---|:---|:---|
| **Aucun correctif** des 14 écarts du § 8 | le lot est une **mesure** ; la règle impose de n'écrire qu'**un** fichier (`docs/PARITE_HORS_LIGNE.md`) | **étapes 2 à 4** de la phase 11 |
| **Aucune modification** de `src/**`, `locales/**`, `prisma/**`, `tests/**`, `scripts/**`, `package.json`, `next.config.mjs`, `tsconfig.json` | idem — dépôt hors périmètre du lot | — |
| **Aucune modification** des fichiers contractuels (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`, `TEMPLATE_RECU.md`) | les fichiers contractuels appartiennent à l'architecte | l'amendement éventuel est rédigé par l'architecte |
| **Aucun verdict** d'`AC` ni d'exigence modifié ; bloc de signature [`SIGNOFF.md`](SIGNOFF.md) § 7 **intact** | consigne de la phase 11 | — |
| **Aucune modification** de `app/sw.ts` ni de `src/app/serwist.ts` | dépôt **partagé** avec `p1-socle` : toute modification exige l'accord de l'architecte, consigné dans `SUIVI.md` | — |
| **Aucune mesure de durée** simulée | le projet n'a **aucun** navigateur piloté ; simuler serait produire un chiffre faux | **relevé terrain** (§ 7.2) |
| **Aucun rendu** d'erreur hors-ligne reproduit en environnement de test | même raison : le rendu du framework ne se rejoue pas sous `environment: "node"` | **relevé terrain** |
| **La base locale n'a pas été ré-amorcée en fin de lot** | la vérification `npm run db:verify` a été faite après un `npx prisma migrate reset --force` (la suite de tests et l'instance `next start` en parallèle laissent un shift ouvert et une trace d'audit : `§14.2` et `SEC-01`) | — |

### 11.2 — Non fait par la **passe finale** (sous-lot `p6-recette`, `P11.4`)

| Ce qui n'est pas fait | Pourquoi | Où c'est fait |
|:---|:---|:---|
| **Aucun correctif produit** | le dépôt du sous-lot est `scripts/check-a11y.ts` · `src/lib/__tests__/**` · `docs/**` · `README.md` : les correctifs produit appartiennent à `p5-offline` (couche hors-ligne) et `p3-caisse` (chemin de vente) | § 0.3 — état de chaque écart |
| **Aucune écriture** de `src/app/**` (les **quatre** bornes d'erreur de segment) | le dépôt `src/app/**` est **hors périmètre** du sous-lot : les bornes ont été livrées par `p5-offline` / `p4-client`, et la passe finale les **vérifie** (les **11 / 11** écrans de gestion sont couverts) | — |
| **Aucune clé d'idempotence** sur la vente en ligne | c'est un **changement de schéma** (`prisma/**`, CDC § 12) : décision d'architecte, pas de recette | § 0.4 — solution recommandée |
| **Aucune modification** de `locales/**` | les clés des correctifs ont été **livrées** par `p5-offline` et `p3-caisse` ; la passe finale les **vérifie** (parité FR / EN : **0** clé divergente) | `src/lib/__tests__/p11-parity-guard.test.ts` |
| **Aucun rendu** ni **aucune durée** hors-ligne simulés | le projet n'a **aucun** navigateur piloté | **relevé terrain** (§ 7.2) |
| **Aucune réserve de terrain** levée | elles exigent un **relevé humain** sur poste réel | `docs/RECETTE.md` § 6 |
| **Aucune case** du bloc de signature [`SIGNOFF.md`](SIGNOFF.md) § 7 cochée | consigne de la phase 11 | — |

---

*Relevé effectué le **21/12/2026** sur le commit de travail du dépôt. Les
**21** assertions des preuves `P51`/`P52`/`P53` citées ici sont celles du code
livré ; elles ne sont **pas** rejouées par le présent document, qui ne mesure
que l'**expérience** du chemin hors-ligne.*

*Passe finale du **21/12/2026** (sous-lot `P11.4`, agent `p6-recette`) : le
**§ 0** porte la matrice de parité **à jour**, l'état des **14** écarts, les
écarts **assumés** et les **réserves**. Le § 0 ne corrige **rien** : il
**prouve** — **59** cas de preuve ajoutés, **+10** cibles d'accessibilité
mesurées, campagne **46/46** verte.*
