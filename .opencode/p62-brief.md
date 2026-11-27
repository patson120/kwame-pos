# Sous-lot `P6.2` — **Durcissement anti-fraude, performance mesurée, accessibilité tactile**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P6.2` (phase 6 — Recette, durcissement & livraison) — **2ᵉ lot de la phase 6**
- **Intitulé** : durcissement anti-fraude, **performance mesurée**, accessibilité tactile
- **Agent responsable** : `p6-recette`
- **Livrables CDC** : **6.3** (durcissement anti-fraude) · **6.4** (performance) · **6.5** (accessibilité tactile)
- **Exigences exactes** : `SEC-01` `SEC-02` `SEC-03` `SEC-04` `SEC-05` `NFR-06` `NFR-01` `CTX-08` `NFR-07` `UI-07`
- **Dépendances** : `P6.1` ✅ (commit `fe810f0`) · `P4.4` ✅ · `P5.3` ✅

### Ce que le projet a DÉJÀ fait pour toi

- **34/37** sous-lots validés ; phases 1 à 5 clôturées ; gate P5 **4/5** (le 5ᵉ : lancement hors-ligne, réserve terrain).
- `P6.1` ✅ : journal de recette `docs/RECETTE.md` (**16 `AC` : 14 ✅ / 2 ⚠️ / 0 ❌**), matrice de couverture `docs/COUVERTURE.md` (**133 exigences : 128 ✅ / 5 ⚠️ / 0 ❌**), garde-fou `npm run quality:coverage` (**0 anomalie**).
- `SEC-01`→`SEC-05` sont **déjà implémentés et validés** dans les phases 1 à 5 (`P1.7`, `P3.4`, `P3.5`, `P3.4 bis`, `P3.8c`, `P4.3 bis`, `P4.4`, `P5.2`). `NFR-01` est **mesuré côté serveur** (`P6.1` : recherche **70,2 ms** < 200 ms, panier < 100 ms, cycle serveur **188,7 ms** de médiane). `NFR-07`/`UI-07` (cibles 48 px, contrastes AA) sont vérifiés par tests unitaires sur le design system et sur les écrans déjà livrés.

**Ton travail n'est donc pas de construire : c'est de **durcir**, de **mesurer**, et de **prouver** — et de fermer les trous que tu constates.**

## 2. Ce que tu dois produire — exactement **5 livrables**

### Livrable 1 — `docs/DURCISSEMENT.md` : l'**inventaire anti-fraude**

Une **tableau exhaustif** des actions **sensibles** du produit. Pour **chacune** :

| Colonnes | Contenu |
| :--- | :--- |
| `Action` | l'action sensible (ex. « remise de ligne > 10 % », « annulation d'un article », « Pay-Out de caisse », « contre-passation d'une dépense », « octroi d'une permission ») |
| `Écran` | le fichier d'interface et la route |
| `PIN Manager` | **oui** (portée nommée) / **non** — et **pourquoi** (le CDC n'impose le PIN que pour les actions sensibles visées) |
| `AuditLog` | l'action d'audit **exacte** écrite (ex. `TICKET_DISCOUNT_APPLIED`) |
| `Preuve` | le fichier de test / la preuve HTTP qui le démontre (**chemin + cas**) |
| `Statut` | ✅ / ⚠️ (réserve nommée) / ❌ (manque — **anomalie**) |

**Règles** :
- L'inventaire est **dérivé du code**, pas d'une liste que l'architecte te fournit : parcours les **29 fichiers de Server Actions** (`src/server/**/actions.ts` — `grep -rln '"use server"' src/`) et relève **toute** action qui écrit en base.
- **Zéro** `❌` toléré à la fin du travail : toute action sensible **sans** trace d'audit est une **anomalie bloquante**, que tu **consignes** (et, si elle est dans ton périmètre, que tu **corriges**).
- Le CDC `SEC-01` liste les actions sensibles : annulation article/vente, remise > 10 %, ouverture manuelle du tiroir, ajustement de stock, modification de prix, remboursement. **Les phases 4-5 en ont ajouté d'autres** (utilisateurs, permissions, contre-passation de dépense, vente hors-ligne partielle) : **recherche-les**, ne te fie pas à cette liste.

### Livrable 2 — `scripts/check-security.ts` → `npm run quality:security` : le **garde-fou anti-fraude**

Un script **automatisé** qui échoue si la sécurité **régresse** :

1. vérifie que **toutes** les actions d'audit attendues (celles de l'inventaire) sont **effectivement écrites** dans le code livré (pas seulement déclarées) ;
2. vérifie qu'**aucune** action d'audit n'est écrite hors d'une **transaction** métier (détection par lecture du code) ;
3. vérifie que le journal `AuditLog` reste **append-only** : **0** `update` / `delete` / `deleteMany` / `upsert` sur `AuditLog` dans le code applicatif (hors tests) ;
4. vérifie qu'**aucune** action de Server Action qui **écrit** en base n'est **hors inventaire** (une nouvelle action sensible non déclarée = régression) ;
5. affiche un résumé chiffré et sort en `0` / `1`.

**Dents obligatoires** : le garde-fou doit **échouer** quand on lui présente une régression. Prouve-le par **mutation contrôlée** (voir `D4`).

### Livrable 3 — `docs/PERFORMANCE.md` : la performance **mesurée**

- **Mesure** (jamais d'estimation) : ajout au panier, recherche produit sur **1 000 produits**, cycle de vente serveur — **méthode** (jeu de données, nombre d'itérations, **médiane** et **max**, machine), **chiffres**, **comparaison** aux seuils `NFR-01` (< 100 ms panier ; < 200 ms recherche) ;
- rejoue les preuves existantes (`pos-performance.test.ts` — `P31_PERF_PROOF=1`, `p38c-sale-timing.test.ts` — `P38C_TIMING_PROOF=1`) et **consigne** leurs chiffres ;
- **60 FPS sur smartphone d'entrée de gamme** (`CTX-08`, `NFR-01`) : **non mesurable ici** (l'outillage ne comporte **aucun navigateur piloté** et `D17` de `P5.1` interdit d'ajouter une dépendance) → **réserve explicite**, **aucun chiffre inventé**, action de levée nommée (recette terrain, poste Android réel).

### Livrable 4 — `docs/ACCESSIBILITE.md` : l'accessibilité **tactile**

Pour les écrans **critiques du geste de vente** (`/pos`, panier, écran de caisse `/pos/shift`, clôture à l'aveugle, modale d'encaissement, `/inventory`, `/debts`) :

| Colonnes | Contenu |
| :--- | :--- |
| `Écran` / `Fichier` | le composant et son emplacement |
| `Cibles < 48 px` | **liste vide** ou composants fautifs (avec la valeur mesurée) |
| `Contrastes AA` | les paires texte/fond **mesurées** (ratio WCAG) |
| `Une main` | ce qui est garanti par la conception (cibles basses, barre basse, gestes alternatifs) et ce qui relève de l'**ergonomie humaine** |
| `Statut` | ✅ / ⚠️ (réserve nommée) / ❌ |

### Livrable 5 — `scripts/check-a11y.ts` → `npm run quality:a11y` : le garde-fou d'accessibilité

Échoue si une **cible tactile** livrée est < **48×48 px**, ou si un couple texte/fond du design system descend sous **AA**. **Dents obligatoires** (mutation contrôlée).

## 3. Décisions de l'architecte (`D1` → `D12`) — **imprératives**

**D1 — Tu durcis, tu ne réécris pas les autres.** Tes dépôts : `docs/**`, `scripts/**` (hors `db.sh` et `verify-db.ts`), `tests/**`, plus **uniquement** les entrées de script de `package.json`. Si un durcissement exige de modifier du **code de production** d'un autre agent, tu **t'arrêtes** sur ce point, tu le **signales** dans ton rapport (fichier, ligne, correction minimale proposée) et tu le **révèles à l'architecte** : c'est lui qui délègue la correction à l'agent propriétaire. **Exception** : les corrections **de tes propres** livrables (scripts, docs, tests).

**D2 — Mesure, jamais estimation.** Un chiffre non mesuré est un chiffre inventé : c'est la faute la plus grave possible dans une recette. Si tu ne peux pas mesurer, écris « **non mesurable ici** » et nomme l'action de levée.

**D3 — L'inventaire est derived du code.** Ne recopie pas les listes du CDC : parcours les Server Actions et relève l'état réel. L'inventaire du CDC est un **point de départ**, pas la vérité.

**D4 — Les garde-fous ont des dents.** Pour **chaque** garde-fou (`quality:security`, `quality:a11y`), prouve qu'il **échoue** sur une régression : introduis la régression **temporairement** (mutation contrôlée), constate l'**échec**, **retire** la mutation, rejoue → **0 anomalie**. Trace les deux exécutions dans ton rapport et dans le document concerné. **Aucune** mutation ne doit rester dans l'arbre à la fin (vérifie `git status`).

**D5 — Le 60 FPS est une réserve, pas un échec.** Ne tente pas de le simuler par une extrapolation de temps machine : ce serait une **fausse preuve**. Réserve explicite + action de levée.

**D6 — « Utilisable à une main » est un critère ergonomique humain.** Ce que la conception **garantit** (cibles ≥ 48 px, barre basse, gestes alternatifs, aucun geste obligatoire) tu le **prouves** ; ce qui relève de l'ergonomie réelle (pouce, posture) tu le **réserves** à la recette terrain.

**D7 — Zéro nouvelle dépendance npm** (`D17` de `P5.1`). Tout se fait avec la stack existante (`node`, `tsx`, `vitest`, TypeScript).

**D8 — Tu ne modifies pas** : `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`, `prisma/**`, ni le code de production des autres agents.

**D9 — Le journal de recette `docs/RECETTE.md` et la matrice `docs/COUVERTURE.md` sont des livrables `P6.1` validés** : tu peux les **compléter** (nouvelles lignes de couverture pour tes nouveaux livrables), mais tu ne **modifies pas** leurs verdicts sur les 16 `AC` ni les 133 exigences déjà statutés. Si ton travail révèle une non-conformité sur une exigence déjà couverte, tu la **consignes** comme **anomalie** et tu le signales — tu ne réécris pas le verdict.

**D10 — Zéro placeholder, zéro `// TODO`, zéro `FIXME`** dans tout ce que tu écris (`NFR-05`, `AC-14`).

**D11 — Chaque `✅` et chaque `⚠️` de tes documents doit être rejouable** : donne la **commande exacte** (fichier + variable d'environnement) ou le **fichier + cas de test**.

**D12 — Rapport en 4 parties** (`AGENTS.md` §4) : ① tableau de traçabilité (`ID exigence` → `fichier:ligne` → implémenté) · ② commandes exécutées et résultats chiffrés · ③ écarts et points à valider (avec la **gravité** et le **sous-lot/agent** qui devrait traiter) · ④ non fait.

## 4. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0**) · `npm run quality:coverage` (**0 anomalie** — ne le casse pas) ·
`npm run quality:security` (**nouveau**, **0 anomalie**) · `npm run quality:a11y` (**nouveau**, **0 anomalie**) ·
`npm run db:verify` (**137/137**) · les preuves de performance (`P31_PERF_PROOF=1`, `P38C_TIMING_PROOF=1`).

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`, ou `scripts/replay-preuves-http.sh <VAR> <fichier>` pour une preuve isolée). Après **tout** `npm run db:reset`, **redémarrer** le serveur. Les preuves se rejouent **une par une**.

## 5. Rapport (4 parties)

1. **Tableau de traçabilité** : chaque exigence visée (`SEC-01`…`SEC-05` `NFR-06` `NFR-01` `CTX-08` `NFR-07` `UI-07`) → `fichier:ligne` → ce qui est implémenté ou **prouvé**.
2. **Couverture** : résumé chiffré (actions sensibles inventoriées / couvertes / avec réserve / **non couvertes**) et la **liste des `❌`** s'il y en a.
3. **Anomalies** : toute non-conformité, **consignée avant toute correction**, avec gravité et sous-lot/agent proposé ; les mutations contrôlées (dents des garde-fous) ; les **mutations retirées** et l'état final de `git status --porcelain`.
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le projet, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`, ne coche aucun `AC`.
