# 🛡️ DURCISSEMENT ANTI-FRAUDE — KWAMÉ POS SUPER-APP

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Inventaire **exhaustif** des actions sensibles et garde-fou anti-fraude |
| **Sous-lot** | `P6.2` — Durcissement anti-fraude, performance mesurée, accessibilité tactile |
| **Livrable CDC** | **6.3** — Durcissement anti-fraude (`SEC-01`…`SEC-05`, `NFR-06`) |
| **Date de recette** | 2026-11-27 |
| **Recetteur** | Agent `p6-recette` |
| **Garde-fou** | `npm run quality:security` → `scripts/check-security.ts` |
| **Compléments** | `docs/PERFORMANCE.md` (6.4) · `docs/ACCESSIBILITE.md` (6.5) |
**2026-12-28 — lot d'exports / imports CSV des clients, des dettes clients et des dépenses** (agent `p4-client`) : les **2** Server Actions d'**import CSV** (`src/server/customers/actions.ts#applyCustomerCsvAction` · `src/server/expenses/actions.ts#applyExpenseCsvAction`) sont **inventoriées** au § 3, avec leurs **2** actions d'audit (`CUSTOMER_CSV_IMPORT` · `EXPENSE_CSV_IMPORT`) et la preuve `src/lib/__tests__/p4-client-csv.test.ts`. Chaque import écrit **une seule** entrée `AuditLog`, **dans la même transaction** que les écritures du domaine (`SEC-01`, `RG-001`), détail en **liste blanche** ; l'import **client** ne crée **aucune** dette et ne modifie **aucun** encours, l'import **dépense** n'écrit **aucun** mouvement de stock et n'annule **jamais** une dépense (la contre-passation reste le **seul** chemin de correction, `FCT-801`). Les **exports** CSV (`carnet clients`, `carnet de dettes`, `registre des dépenses`) sont des **lectures** : ils n'écrivent rien et ne produisent **aucune** trace d'audit (`D5`). Mise à jour antérieure : **2026-12-28 — lot d'exports / imports CSV du stock, des achats et du référentiel** (agent `p2-stock`) : les **2** Server Actions d'**import CSV** du référentiel (`src/server/stock/actions.ts#applyCategoryCsvAction` · `src/server/purchase/actions.ts#applySupplierCsvAction`) sont **inventoriées** au § 3, avec leurs **2** actions d'audit (`CATEGORY_CSV_IMPORT` · `SUPPLIER_CSV_IMPORT`) et la preuve `src/lib/__tests__/reference-csv-import.test.ts`. Chaque import écrit **une seule** entrée `AuditLog`, **dans la même transaction** que les écritures du référentiel (`SEC-01`, `RG-001`), détail en **liste blanche** ; l'import **n'écrit aucun mouvement de stock** et **ne modifie aucune dette** (`D8`, `RG-030`). Les **compteurs** du § 2 sont **re-mesurés** sur le code livré à la date du jour (`npm run quality:security` → **80** Server Actions · **45** en écriture · **35** en lecture seule · **58** sites d'écriture d'audit · **53** actions d'audit distinctes · **48** lignes d'inventaire · **48 ✅ · 0 ⚠️ · 0 ❌**) — la mesure inclut les apports **concurrents** des autres lots de la campagne (exports/imports CSV des comptes et de la matrice des permissions, journal des ventes) : elle est donc **rejouable** par le garde-fou, et **l'agent `p6-recette` demeure propriétaire** du présent document. Mise à jour antérieure : | **Mise à jour** | **2026-12-27 — recalage documentaire (amendement CDC `v2.35`)** (agent `p6-recette`) : l'amendement **CDC `v2.35`** (« Seed d'amorçage allégé — ni tiers, ni comptes superflus », **appliqué et ratifié le 26/12/2026** par l'architecte) est **consigné** — **documentation seule** : **0** exigence créée, supprimée ou modifiée, **0** compteur modifié (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé, **aucune** section renumérotée, **0** `AC` touché ; le **seed d'amorçage** n'amorce désormais **aucun tiers** (ni fournisseur, ni client, ni dette client, ni dette fournisseur) et se limite à **3** comptes — un par rôle (`ADMIN` · `MANAGER` · `CASHIER`) ; le contrôle `db:verify` passe de **138** à **101** contrôles (les contrôles **de données** deviennent des contrôles **d'invariant structurel**) ; les **renvois de version « courante »** passent de `v2.34` à `v2.35`, les **mentions historiques** sont **conservées telles quelles** ; **aucun** verdict d'exigence ni de critère n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) restent **entières** ; l'**inventaire anti-fraude** est **inchangé** (**45** lignes · **45 ✅** · **0 ⚠️** · **0 ❌**). Mise à jour antérieure : **2026-12-25 — sous-lot `P13.6`** (*couverture, garde-fou et compteurs*, agent `p6-recette`) : l'amendement **CDC `v2.33`** (« gestion des caisses — postes de travail », **appliqué et ratifié le 25/12/2026** par l'architecte) porte **5** exigences nouvelles (`FCT-206` → `FCT-210`) et fait passer le compteur global de **133** à **138** exigences (famille `FCT` **68 → 73**). Le **garde-fou** `npm run quality:coverage` (`scripts/check-coverage.ts`) est **durci** : la reconnaissance de la phase dans le tableau « Détail des exigences livrées par phase » du § 16.9 passe de `P\d` à **`P\d{1,2}`** — **une phase peut porter deux chiffres** (`P13`), qui était **invisible** pour le garde-fou ; **preuve de discrimination mesurée** — *avant* : « §16.9 détail : **133** exigences énumérées par phase » + anomalie « **5** exigences du CDC ne sont pas énumérées dans le détail du §16.9 : `FCT-206` `FCT-207` `FCT-208` `FCT-209` `FCT-210` » ; *après* : « §16.9 détail : **138** », anomalie **disparue**. Les **5** lignes de la matrice sont **ajoutées** (`docs/COUVERTURE.md` § 18 — phase `P13`, `✅`, réserve `—`) : la couverture passe à **138 exigences · 133 ✅ · 5 ⚠️ · 0 ❌** et le compteur de **fichiers de preuve** cités passe de **198** à **204** (**204** présents, **0** introuvable) ; `npm run db:verify` → **138/138** ; `npm run quality:all` → **exit 0** sur les **huit** garde-fous. **Aucun** verdict d'exigence ni de critère n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) restent **entières** ; l'**inventaire anti-fraude** est **inchangé** (**45** lignes · **45 ✅** · **0 ⚠️** · **0 ❌**) — les **4** Server Actions du référentiel des caisses y sont déjà inventoriées (`P13.2`, `P13.3`). Mise à jour antérieure : **2026-12-24 — sous-lot `P13.3`** (*écran d'administration des caisses — postes mobiles*) : les **4** lignes d'inventaire du référentiel des caisses (`src/server/cash/register-actions.ts#…`) sont **ré-ancrées** sur l'écran **livré** (§ 3) : la colonne « Écran » porte désormais `src/components/admin/register-admin.tsx` · `/admin/registers` — elle portait la mention provisoire « *écran livré en `P13.3`* » ; la preuve `src/lib/__tests__/p132-register-service.test.ts` **reste valable** (elle porte le comportement du domaine : création, unicité du nom, désactivation, réactivation, absence de suppression, refus d'ouvrir un shift sur une caisse désactivée). L'écran est **servi** — `GET /admin/registers` répond **200** à un `ADMIN` porteur de `cashRegisters` et **403** à un `MANAGER` sans la permission — et les **4** Server Actions sont désormais **exposées au navigateur** : le garde-fou `npm run quality:actions` les classe **« sûr »** (session **et** permission relues côté serveur, garde-fou cité en `fichier:ligne`). Les **compteurs du § 2** sont **re-mesurés** (**444** modules analysés · **63** Server Actions · **42** en écriture · **21** en lecture seule · **55** sites d'écriture d'audit · **50** actions d'audit distinctes · **45** lignes d'inventaire · **45 ✅ · 0 ⚠️ · 0 ❌**) et la **surface d'actions exposée** passe de **34 / 22 / 55** à **35 / 23 / 59** (**54** actions re-vérifient session **et** permission, **5** hors modèle, **0** sans re-vérification). **Aucun** verdict d'exigence ni de critère n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) restent **entières**. Mise à jour antérieure : **2026-12-24 — sous-lot `P13.2`** (*inventaire anti-fraude du référentiel des caisses — postes mobiles*) : les **4** Server Actions de gestion des caisses (`src/server/cash/register-actions.ts` — `createRegisterAction` · `renameRegisterAction` · `deactivateRegisterAction` · `reactivateRegisterAction`, livrées par `p3-caisse`) sont **inventoriées** (§ 3) avec leurs **4** actions d'audit `REGISTER_*` et la preuve `src/lib/__tests__/p132-register-service.test.ts` ; les compteurs du § 2 sont **re-mesurés** (**63** Server Actions · **42** en écriture · **21** en lecture seule · **55** sites d'écriture d'audit · **50** actions d'audit distinctes · **45** lignes d'inventaire) et la répartition passe de **41 ✅ · 0 ⚠️ · 0 ❌** à **45 ✅ · 0 ⚠️ · 0 ❌** ; le compteur `db:verify` passe de **137** à **138** contrôles (la matrice des permissions est vérifiée **permission par permission** : l'octroi `ADMIN` + `cashRegisters` ajoute **un** contrôle) et le runner de campagne (`scripts/replay-proofs.sh`) est **recalé** sur **138**. **Aucun** verdict d'exigence ni de critère n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) restent **entières**. Mise à jour antérieure : **2026-12-20 — passe documentaire `p6-recette`** (*recalage des renvois de version du CDC*) : le CDC est passé en **`v2.32`** (« design system — claymorphic modernisé », § 4.3 — **ratifié et appliqué le 20/12/2026**) ; le renvoi « amendement **courant** » du présent dossier pointe désormais sur `v2.32`, et la mention de l'amendement précédent `v2.31` (`P9.2 bis`, **18/12/2026**) est **conservée** — de même que les citations historiques de `v2.28` et `v2.29`. **Aucun** verdict d'exigence ni de critère n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux réserves de terrain restent entières**. Mise à jour antérieure : **2026-12-20 — sous-lot `P9.8`** (*documentation, levée du risque résiduel et re-sign-off*) : la pile **livrée** est désormais **`next@16.4.6` + React 19.3.1** (migration **exécutée**, phase 9 : `P9.3` → `P9.8`) ; le **risque runtime porté par le paquet `next@14.2.35` est LEVÉ** — les **2** vulnérabilités runtime sont **fermées**, et les **4** restantes sont **hors exposition runtime** ; la **sémantique de la borne de corps** est **re-mesurée** sous `next@16.4.6` (comptage en **octets**, `multipart` compris, **pendant** la lecture — seuil **exact** : **262 144 o acceptés** / **262 145 o refusés** ; les corps en **transfert par morceaux** sont désormais **bornés par le framework** ; les **route handlers** restent **sans borne**) ; la réserve `AN-P6.2` **reste ouverte** en tant que réserve de **surface** : sa levée complète dépend du **relevé de terrain**, dont la **décision A/B** (pile migrée seule ou campagne sur l'ancienne pile) **appartient au chef de projet** (§ 7) ; **aucun verdict** d'exigence ni de critère n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**). Mise à jour antérieure : **2026-12-12 — sous-lot `P8.4`** (*traçabilité de la décomposition de carton*, livré par `p2-stock`) : la décomposition de carton écrit désormais **une** entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`** par **opération**, dans la **même transaction** que les mouvements `PACK_BREAKDOWN` (`RG-001`, `NFR-03`), détail en **liste blanche** de **16** champs (`src/server/stock/pack-breakdown-audit.ts`) ; la décomposition **déclenchée par une vente** est tracée elle aussi (elle porte le `saleId` de la vente). Conséquence sur ce document : la **dernière** réserve nommée de l'inventaire — `AN-P6.2-1b` — est **clôturée** (§ 7) et `AN-P6.2-4` l'est **pour la décomposition** (§ 7) ; la **répartition** passe de **40 ✅ · 1 ⚠️ · 0 ❌** à **41 ✅ · 0 ⚠️ · 0 ❌** ; les **compteurs** du § 2 sont **recalés** sur la mesure du jour (**51** sites d'écriture d'audit · **46** actions d'audit distinctes · **46** actions d'audit déclarées · **41** lignes d'inventaire). Preuve : `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` — **6/6** (`P84_HTTP_PROOF=1`) ; garde-fou `npm run quality:security` → **0 anomalie**. **Amendement CDC `v2.29` — appliqué et ratifié** (règle normative : *une* trace par opération, `packCount` = nombre de cartons décomposés ; ligne d'historique du **12/12/2026**) : la clôture consignée ici est **adossée au code livré, à sa preuve et à l'amendement ratifié**. Mise à jour antérieure : sous-lot **`P8.3`** — *audit du manifeste d'actions partagé* : le sujet « *les composants clients importent un module `"use server"` et exposent donc son manifeste d'actions au navigateur* » est **mesuré** puis **tranché** : **34** composants clients (le chiffre du dossier est **exact**), **22** modules `"use server"` atteints, **55** actions exposées — **les 55 re-vérifient leur session et leur permission côté serveur** (les **50** actions métier par un garde-fou cité en `fichier:ligne`, les **5** autres parce qu'elles **établissent**, **remplacent** ou **détruisent** la session, ou ne portent qu'un **paramètre de présentation**) ; **aucune ligne d'inventaire** n'est ajoutée (le manifeste n'est pas une action sensible) et **aucun compteur** n'est modifié ; la réserve **`AN-P8.3-1`** est **clôturée** (§ 7) ; le garde-fou restitue désormais la surface exposée (**34 / 22 / 55**) — analyse `scripts/audit-action-manifest.ts`, preuve d'exécution `tests/p83-action-manifest-http.test.ts` (**6/6**), document `docs/MANIFESTE_ACTIONS.md`. **Mise à jour du 2026-12-11 (2ᵉ passe — mise en cohérence documentaire)** : la clôture est **adossée au garde-fou désormais câblé** par l'architecte — `npm run quality:actions` (`tsx scripts/audit-action-manifest.ts`), **intégré à la chaîne unique** `quality:all` (huitième garde-fou) ; l'**inventaire est inchangé** (**41 lignes**, **40 ✅ · 1 ⚠️ · 0 ❌** — état au **2026-12-11**, recalé depuis par `P8.4`) et **aucun compteur** n'est modifié ; la réserve **`AN-P8.3-1`** reste **clôturée** (§ 7). Mise à jour antérieure : sous-lot **`P7.5`** — *durcissement de la surface d'attaque locale* : le sous-lot ajoute **deux refus de surface** dans le middleware — le **refus de méthode** (`PUT`, `PATCH`, `DELETE` → `405` en JSON, avec l'en-tête `Allow: GET, HEAD, POST`) et le **refus de corps trop volumineux** (au-delà de **1 Mio**, sur l'en-tête `Content-Length` → `413` en JSON) — qui **n'écrivent rien** : ce ne sont donc **pas** des actions d'audit, et **aucune ligne** n'est ajoutée à l'inventaire (§ 3) ; **aucun compteur** d'actions n'est modifié. La réserve **`AN-P6.2`** (surface d'attaque locale) passe de « **ouverte** » à « **bornée — risque résiduel réduit, non supprimé** » (§ 7) : les **deux** bornes et le **refus de méthode** sont en place, mais le **corps en transfert par morceaux** reste le **seul vecteur non couvert**. Mise à jour antérieure : sous-lot **`P7.4`** — **propreté de l'inventaire anti-fraude** : `getShopSettings()` (`src/server/settings/service.ts`) est devenu **purement lecteur** (`findUnique`) ; l'`upsert` **technique** qui créait la ligne de paramètres au premier accès a été **supprimé de la lecture** (la ligne absente est rendue par la **vue par défaut**, **sans écriture**) et la **création** revient au **chemin qui écrit** (`updateShopSettings` — action sensible, permission `settings`, **une seule** transaction, trace `SETTINGS_UPDATE`, diff calculé sur la **ligne brute`). La réserve **`AN-P6.2-2`** est **levée** (§ 7) et la ligne d'inventaire `downloadOfflineCatalogAction` passe de ⚠️ à **✅** (§ 3) ; les **compteurs** du § 2 sont réalignés sur la mesure (`npm run quality:security` → **59** Server Actions : **38** en écriture · **21** en lecture seule). Mise à jour antérieure : sous-lot **`P7.2`** — encaissement d'un remboursement de dette depuis **`/debts`** : l'action `recordDebtPaymentAction` quitte le module `src/server/customers/actions.ts` (*anciennement*) pour le module `"use server"` **dédié** `src/server/customers/debt-payment-actions.ts` (*aujourd'hui*), et l'inventaire (§ 3) est ré-épinglé sur ce module ; la réserve **`AN-P6.2BIS-1`** est **levée** (§ 7). Mise à jour antérieure : sous-lot **`P7.1`** — traçabilité des **réceptions de stock** (action d'audit `STOCK_IN`), CDC **v2.28** (`SEC-01` complété, règle normative `FCT-505`) |

---

## 1. Méthode — l'inventaire est **dérivé du code**, pas recopié du CDC

Le CDC (`SEC-01`) donne une **liste de départ** des actions sensibles. Elle n'est
pas la vérité du code livré : les phases 4, 5 et 7 y ont ajouté d'autres actions
(utilisateurs, permissions de rôle, contre-passation de dépense, vente
hors-ligne partielle, réception de stock), et le code livré en contient d'autres
encore.

La méthode appliquée est donc **statique et rejouable** :

1. **Parcours des Server Actions** — les **87** Server Actions du code livré
   (`grep -rln '"use server"' src/` → **40** fichiers, dont **36** hors tests)
   sont relevées ;
2. **Détection des écritures** — une Server Action est dite **en écriture**
   lorsque la **clôture transitive** de son graphe d'appels contient une
   opération Prisma d'écriture (`create`, `createMany`, `update`,
   `updateMany`, `upsert`, `delete`, `deleteMany`) ;
3. **Relevé des traces** — les **60** sites d'écriture du journal d'audit sont
   repérés (`tx.auditLog.create(…)` et `append…AuditEntry(…)`), et l'action
   d'audit écrite est **résolue jusqu'à sa valeur littérale** (table des
   constantes d'audit du code livré) ;
4. **Confrontation** — la liste obtenue est confrontée à l'inventaire de ce
   document ; toute écriture **hors inventaire** est une anomalie.

> **Ce que ce document n'est pas** : une copie de la liste du CDC. Il décrit
> **l'état réel** du code livré, vérifié par `npm run quality:security`.

---

## 2. Résumé

| Mesure | Valeur |
| :--- | ---: |
| Server Actions du code livré | **87** |
| Server Actions **en écriture** | **47** |
| Server Actions **en lecture seule** | **40** |
| Actions sensibles inventoriées | **50** (47 en écriture + 1 en lecture seule + 2 gated PIN) |
| Actions sensibles **couvertes** (✅) | **50** |
| Actions sensibles **avec réserve nommée** (⚠️) | **0** |
| Actions sensibles **non couvertes** (❌) | **0** |
| Sites d'écriture du journal d'audit | **60** |
| Actions d'audit distinctes écrites | **55** |
| Actions d'audit **déclarées** dans l'inventaire (§ 3) | **55** — les **55** écrites, **sans reste** (mesuré par `npm run quality:security`) |
| Entrées de journal écrites **hors transaction** | **0** |
| Opérations de mutation du journal (`update`/`delete`/`upsert`/…) | **0** |
| Refus de surface ajoutés par `P7.5` (**hors actions d'audit**) | **2** — refus de **méthode** (`405` JSON + `Allow`) et refus de **corps trop volumineux** (`413` JSON) ; **0** écriture, **0** trace d'audit, **0** ligne d'inventaire |
| **Surface d'actions exposée au client** (manifeste partagé, sous-lot `P8.3`) | **35** composants clients · **23** modules `"use server"` · **59** actions exposées — mesuré par `npm run quality:security` **et** par `npm run quality:actions` (alias câblé de `scripts/audit-action-manifest.ts`) : les deux mesures **concordent** |
| Actions exposées **sans** re-vérification de session **et** de permission | **0** — **54** actions re-vérifient les deux, **5** sont **hors modèle** (session établie / remplacée / détruite, ou paramètre de présentation) — garde-fou **`npm run quality:actions`** (`scripts/audit-action-manifest.ts`, **câblé par l'architecte** dans la chaîne `quality:all`), document `docs/MANIFESTE_ACTIONS.md` |

**Répartition exacte : 45 ✅ · 0 ⚠️ · 0 ❌.**

> **Mise à jour — sous-lot `P13.3` (écran d'administration des caisses —
> postes mobiles), 2026-12-24.**
> Les **4** lignes d'inventaire du référentiel des caisses (§ 3) sont
> **ré-ancrées** sur l'écran **livré** : leur colonne « Écran » porte
> désormais `src/components/admin/register-admin.tsx` · `/admin/registers`
> — elle portait la mention provisoire « *écran livré en `P13.3`* ». La
> **preuve** `src/lib/__tests__/p132-register-service.test.ts` **reste
> valable** : elle porte le comportement du domaine (création, unicité du
> nom, désactivation, réactivation, **absence** de suppression, refus
> d'ouvrir un shift sur une caisse désactivée), pas l'affichage.
> L'**écran** est servi : `GET /admin/registers` répond **200** à un `ADMIN`
> porteur de `cashRegisters` et **403** à un `MANAGER` sans la permission ;
> les **4** Server Actions sont désormais **exposées au navigateur** et le
> garde-fou `npm run quality:actions` les classe **« sûr »** — session
> **et** permission relues côté serveur, garde-fou cité en `fichier:ligne`.
> **Compteurs re-mesurés** (`npm run quality:security`) : **444** modules
> analysés · **63** Server Actions (**42** en écriture · **21** en lecture
> seule) · **55** sites d'écriture d'audit · **50** actions d'audit
> distinctes · **45** lignes d'inventaire (**45 ✅ · 0 ⚠️ · 0 ❌**). La
> **surface d'actions exposée** passe de **34 / 22 / 55** à **35 / 23 / 59**
> — **54** actions re-vérifient leur session **et** leur permission, **5**
> sont **hors modèle**, **0** n'en re-vérifie pas.
> **Aucun** verdict d'exigence ni de critère n'est modifié (**16** `AC` :
> **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** /
> **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) restent
> **entières**.

> **Mise à jour — sous-lot `P13.2` (référentiel des caisses — postes mobiles),
> 2026-12-24.**
> Les **4** Server Actions du référentiel des caisses
> (`src/server/cash/register-actions.ts#createRegisterAction`,
> `…#renameRegisterAction`, `…#deactivateRegisterAction`,
> `…#reactivateRegisterAction` — lot parallèle `p3-caisse`) sont **inventoriées**
> au § 3, avec leurs **4** actions d'audit (`REGISTER_CREATED`,
> `REGISTER_RENAMED`, `REGISTER_DEACTIVATED`, `REGISTER_REACTIVATED`) et la
> preuve `src/lib/__tests__/p132-register-service.test.ts`. Chaque opération
> écrit **une seule** entrée `AuditLog`, **dans la même transaction** que
> l'écriture métier (`SEC-01`, `AD-11`) ; le PIN Manager n'est **pas**
> exigé : la gestion du référentiel des caisses **n'est pas un encaissement**,
> elle est réservée à la permission `cashRegisters` (`FCT-210`).
> **Compteurs re-mesurés** (`npm run quality:security`) : **63** Server Actions
> (**42** en écriture · **21** en lecture seule) · **55** sites d'écriture
> d'audit · **50** actions d'audit distinctes · **45** lignes d'inventaire
> (**50** actions d'audit déclarées, **sans reste**) · **45 ✅ · 0 ⚠️ · 0 ❌**.
> Le compteur `db:verify` passe de **137** à **138** contrôles (la matrice des
> permissions est vérifiée **permission par permission** : l'octroi `ADMIN` +
> `cashRegisters` ajoute **un** contrôle) — le runner de campagne
> (`scripts/replay-proofs.sh`) est **recalé** sur **138**.
> **Aucun** verdict d'exigence ni de critère n'est modifié (**16** `AC` :
> **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** /
> **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) restent
> **entières**.

> **Mise à jour — sous-lot `P8.3` (audit du manifeste d'actions partagé),
> puis passe de mise en cohérence documentaire.**
> Le sujet « *les composants clients importent un module `"use server"` et
> exposent donc son manifeste d'actions au navigateur* » a été **mesuré**,
> puis **tranché** : **les 55 actions exposées re-vérifient toutes leur
> session et leur permission côté serveur** — les **50** actions métier par
> un garde-fou cité en `fichier:ligne`, les **5** autres parce qu'elles
> **établissent**, **remplacent** ou **détruisent** la session, ou ne portent
> qu'un **paramètre de présentation**. **Aucune ligne d'inventaire n'est
> ajoutée ni retirée** : le manifeste n'est **pas** une action sensible (il
> ne crée ni écriture, ni trace) — la répartition ci-dessus était donc
> **exacte à cette date** ; elle a été **recalée** depuis par le sous-lot
> `P8.4` (voir le bloc suivant et l'en-tête). La preuve d'exécution
> (`tests/p83-action-manifest-http.test.ts`,
> **6/6**) et l'audit complet sont dans `docs/MANIFESTE_ACTIONS.md` ; la
> **réserve** `AN-P8.3-1` du § 7 consigne la clôture. **La clôture est
> adossée à un garde-fou désormais câblé** : l'architecte a câblé l'outil de
> mesure dans `package.json` sous le nom **`npm run quality:actions`**
> (`tsx scripts/audit-action-manifest.ts`) et l'a **ajouté à la chaîne unique**
> `quality:all`, qui enchaîne désormais les **huit** garde-fous du dépôt —
> le sujet **`E6`** n'est donc plus porté par un script à lancer à la main,
> mais par un garde-fou **exécuté dans la chaîne standard**, qui **échoue**
> (sortie **1**) dès qu'une action exposée cesse de re-vérifier session **et**
> permission.

> **Mise à jour — sous-lot `P8.4` (traçabilité de la décomposition de carton),
> 2026-12-12.**
> Le **dernier** écart de l'inventaire anti-fraude est **levé** : la
> **décomposition de carton** (`src/server/stock/actions.ts#breakdownPackAction`)
> écrit désormais **une** entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`** par
> **opération** (`packCount` = nombre de cartons décomposés), **dans la même
> transaction** que les mouvements `PACK_BREAKDOWN` (`RG-001`, `NFR-03`), avec
> un détail en **liste blanche** de **16** champs
> (`src/server/stock/pack-breakdown-audit.ts`). La décomposition **déclenchée
> par une vente** est tracée elle aussi : l'entrée porte alors le `saleId` de
> la vente, et **les deux** traces (celle de la vente, celle de la
> décomposition) sont **distinctes** — aucun doublon. **Une** décomposition
> refusée ne laisse **ni** mouvement **ni** trace : l'atomicité est prouvée.
> La trace est **consultable** dans `/admin/audit`. Preuve :
> `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` — **6/6**
> (`P84_HTTP_PROOF=1`) : cas (a) liste blanche et **une** trace pour N cartons,
> cas (b) consultation dans `/admin/audit`, cas (c) atomicité, cas (d)
> décomposition liée à une vente, cas (e) non-régression, cas (f) restauration
> exacte de l'état du seed. Le **garde-fou** `npm run quality:security` reste
> à **0 anomalie** et l'**inventaire** compte désormais **41 ✅ · 0 ⚠️ · 0 ❌**
> (état au **2026-12-12**) — il a été **recalé depuis** par le sous-lot
> `P13.2` (**45 ✅ · 0 ⚠️ · 0 ❌**, § 2).
> **Amendement CDC `v2.29` — appliqué et ratifié** (règle normative : *une*
> trace par opération ; ligne d'historique du **12/12/2026**) : la clôture est
> **adossée au code livré et à sa preuve**, comme à l'amendement désormais
> ratifié. L'amendement **courant** est `v2.38` (**appliqué et ratifié le
> 27/12/2026**) : « Exports, impressions et imports pour toutes les données de
> l'application » — **9** exigences **nouvelles** (`FCT-120`, `FCT-311`, `FCT-312`,
> `FCT-510`, `FCT-511`, `FCT-604`, `FCT-707`, `FCT-806`, `FCT-807`), compteur global
> **140 → 149** exigences (famille `FCT` **75 → 84**), **16** `AC` inchangés, Prisma
> **v2.15** inchangé, **aucun** changement de schéma, **aucune** dépendance ajoutée ;
> les **5** règles normatives : **PDF = voie d'impression du navigateur** (aucune
> bibliothèque PDF), **CSV = un seul vocabulaire** (`;`, BOM UTF-8, CRLF, échappement
> RFC 4180), les **exports** sont **en lecture seule** (donc **aucune** trace
> d'audit), les **imports** se déroulent en **deux temps** (analyse sans écriture puis
> application confirmée, **une** transaction, **une** trace `AuditLog` dans **la
> même transaction**), et **ce qui ne s'importe pas** : le stock, les dettes, les bons
> de commande et les règlements. Le rattachement `/reports` → `reports` est ajouté au
> `§16.11`. L'amendement précédent `v2.36` (**appliqué et
> ratifié le 26/12/2026**) : « Seed d'amorçage allégé — ni tiers, ni comptes
> superflus » (§ 14.1 · § 14.2 · § 14.6 · § 14.8 · § 14.9 · § 14.10 · § 16) —
> **documentation seule** : **aucune** exigence créée,
> modifiée ou supprimée, **aucun** compteur modifié (**138** exigences ·
> **16** `AC`), Prisma **v2.15** inchangé, **aucune** section renumérotée.
> L'amendement précédent `v2.34` (**appliqué et ratifié le 26/12/2026**) :
> « Déploiement en ligne (Vercel) — le build génère le client
> Prisma » (§ 4.1 n° 8) — **documentation seule** : **aucune** exigence créée,
> modifiée ou supprimée, **aucun** compteur modifié (**138** exigences ·
> **16** `AC`), Prisma **v2.15** inchangé ; l'amendement précédent `v2.33`
> (**appliqué et ratifié le 25/12/2026**) : « gestion des caisses — postes de
> travail » (§ 6.4 · § 12 · § 14.2 · § 14.4 · § 16.9 · § 16.11) — **5**
> exigences créées (`FCT-206` → `FCT-210`), **aucune** exigence modifiée ou
> supprimée, **aucune** réserve de l'inventaire modifiée ; le compteur global
> des exigences passe de **133** à **138** (famille `FCT` **68 → 73**).
> L'amendement antérieur `v2.32` (**appliqué et ratifié le 20/12/2026**) :
> « design system — claymorphic modernisé » (§ 4.3) — **documentation seule** :
> **aucune** exigence créée,
> modifiée ou supprimée, **aucune** réserve de l'inventaire modifiée, **aucun**
> compteur modifié.
> L'amendement précédent `v2.31` (`P9.2 bis`, **appliqué et ratifié le
> 18/12/2026**) : corrections **documentation seule** d'anomalies
> préexistantes du CDC — **aucune** réserve de l'inventaire modifiée, **aucun**
> compteur modifié. La **pile imposée** (`next@16.4.6` + React 19, § 4) reste
> celle fixée par l'amendement `v2.30` (`P9.2`, même date).

Le **0** ⚠️ : il ne reste **aucune** réserve nommée dans l'inventaire. La
dernière — la **décomposition de carton**, dont la traçabilité reposait sur
`StockMovement` (utilisateur + horodatage + motif) et non sur une entrée
`AuditLog` — est **clôturée** par le sous-lot `P8.4` (action
`STOCK_PACK_BREAKDOWN`, § 3 et § 7).

> **Les refus de surface ne sont pas des actions d'audit** (sous-lot `P7.5`).
> Le middleware refuse désormais **avant** l'application les verbes que le POS
> n'implémente pas (`PUT`, `PATCH`, `DELETE`) et les corps au-delà de **1 Mio**.
> Ces deux refus **n'écrivent rien** : ils ne créent ni vente, ni mouvement, ni
> dette, ni entrée de journal — la preuve `P7.5` (cas (a) et (d)) le vérifie
> par comparaison de l'état de la base **avant** et **après**. Ils ne sont
> donc **pas** des actions sensibles inventoriées : l'inventaire du § 3 reste
> **exact** — **48** lignes, **53** actions d'audit déclarées — et **aucun**
> compteur du présent § 2 n'est modifié par le sous-lot `P7.5`.

> **Évolution depuis la mesure précédente** (sous-lot `P7.4`) : la ligne
> `src/server/offline/actions.ts#downloadOfflineCatalogAction` a quitté la
> colonne « **en écriture** » — la lecture des paramètres de la boutique
> **n'écrit plus** (`getShopSettings()` est **purement lecteur**) — et sa
> réserve (`AN-P6.2-2`) est **levée** (§ 7). Elle reste **consignée** dans
> l'inventaire, au statut **✅**, pour attester que le téléchargement du
> catalogue hors-ligne **n'écrit rien**.

---

## 3. Inventaire des actions sensibles

> **Format (lu par le garde-fou `npm run quality:security`)** — la première
> colonne porte la référence `chemin/fichier.ts#fonction` entre accents
> graves ; la colonne « AuditLog » porte les actions d'audit **exactes** écrites
> dans le code livré ; la colonne « Preuve » cite des fichiers qui **existent**
> (contrôlés par le garde-fou).
>
> **Ce qui n'est pas dans ce tableau — sous-lot `P7.5`.** Le middleware porte
> **deux refus de surface** : le **refus de méthode** (`PUT`, `PATCH`, `DELETE`
> → `405` en JSON, avec l'en-tête `Allow: GET, HEAD, POST`) et le **refus de
> corps trop volumineux** (au-delà de **1 Mio** → `413` en JSON). Ces deux
> refus **n'écrivent rien** : ils ne sont donc **ni** des actions sensibles,
> **ni** des actions d'audit, et **aucune ligne** ne leur est dédiée ici.
> **L'inventaire reste donc exact** : **48** lignes, **53** actions d'audit
> déclarées, **45** actions en écriture et **35** en lecture seule. La preuve
> de ces refus est `src/lib/__tests__/p75-local-surface.test.ts` (HTTP,
> `P75_HTTP_PROOF=1`) et `src/lib/__tests__/p75-surface-contract.test.ts`
> (statique) — voir `docs/QUALITE.md` § 6.2.1 et `docs/RECETTE.md` § 4.6.

| Action | Écran (fichier · route) | PIN Manager | AuditLog | Preuve | Statut | Réserve |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| `src/server/sales/ticket-actions.ts#suspendPosTicketAction` | `src/components/pos/pos-tickets-provider.tsx` · `/pos` | oui — `DISCOUNT` (remise de ligne ou remise globale > 10 %) | `TICKET_SUSPEND` `LINE_DISCOUNT_AUTHORIZED` `TICKET_DISCOUNT_APPLIED` `LINE_DETAIL_PRICE_AUTHORIZED` | `src/lib/__tests__/p33-http-proof.test.ts` — cas (e) ; `src/lib/__tests__/p34-http-proof.test.ts` — cas (c) | ✅ | — |
| `src/server/sales/ticket-actions.ts#cancelPosTicketItemAction` | `src/components/pos/pos-tickets-provider.tsx` · `/pos` | oui — `CANCEL_ITEM` | `TICKET_ITEM_CANCELLED` | `src/lib/__tests__/p34-http-proof.test.ts` — cas (e) | ✅ | — |
| `src/server/sales/ticket-actions.ts#deletePosTicketAction` | `src/components/pos/pos-tickets-provider.tsx` · `/pos` | non — suppression d'un ticket **suspendu** (non encaissé) : aucune sortie de caisse ; le contrôle de droit est le **shift** (permission `management` si le shift est clôturé) | `TICKET_DELETE` | `src/lib/__tests__/p33-http-proof.test.ts` — cas (e) ; `src/lib/__tests__/p33-ticket-service.test.ts` | ✅ | — |
| `src/server/sales/ticket-actions.ts#mergePosTicketsAction` | `src/components/pos/pos-tickets-provider.tsx` · `/pos` | non — fusion de deux tickets **suspendus** : aucune vente encaissée | `TICKET_MERGE` | `src/lib/__tests__/p33-http-proof.test.ts` — cas (e) ; `src/lib/__tests__/p33-ticket-service.test.ts` | ✅ | — |
| `src/server/sales/ticket-actions.ts#resumePosTicketAction` | `src/components/pos/pos-tickets-provider.tsx` · `/pos` | non — reprise d'un ticket suspendu : le ticket est **restitué à l'identique**, aucune valeur n'est modifiée | `TICKET_RESUME` | `src/lib/__tests__/p33-http-proof.test.ts` — cas (d) | ✅ | — |
| `src/server/sales/sale-actions.ts#validatePosSaleAction` | `src/components/pos/pos-payment-provider.tsx` · `/pos` | oui — `DISCOUNT` et `DETAIL_PRICE` | `SALE_VALIDATED` `LINE_DISCOUNT_AUTHORIZED` `TICKET_DISCOUNT_APPLIED` `LINE_DETAIL_PRICE_AUTHORIZED` `LOYALTY_CONVERSION_APPLIED` `OFFLINE_SALE_PARTIAL` | `src/lib/__tests__/p38a-http-proof.test.ts` — cas (b) ; `src/lib/__tests__/p34-http-proof.test.ts` — cas (c) ; `src/lib/__tests__/p38a-service.test.ts` | ✅ | — |
| `src/server/sales/refund-actions.ts#refundSaleAction` | `src/components/pos/refund-manager.tsx` · `/pos/refunds` | oui — `REFUND` (périmètre lié à la vente) | `SALE_REFUNDED` | `src/lib/__tests__/p38c-http-proof.test.ts` ; `src/lib/__tests__/p38c-service.test.ts` | ✅ | — |
| `src/server/sales/detail-price-actions.ts#authorizePosLineDetailPriceAction` | `src/components/pos/pos-cart-provider.tsx` · `/pos` | oui — **émission** du jeton `DETAIL_PRICE` (l'action est le PIN Manager lui-même) | — | `src/lib/__tests__/p34b-http-proof.test.ts` — cas (b) ; `src/lib/__tests__/p34b-detail-price-domain.test.ts` | ✅ | Aucune écriture : l'action **émet** un jeton signé, usage unique. L'écriture est tracée par `validatePosSaleAction` (action `LINE_DETAIL_PRICE_AUTHORIZED`). |
| `src/server/sales/manager-actions.ts#requestPosManagerAuthorizationAction` | `src/components/pos/pin-manager-provider.tsx` · `/pos` | oui — **émission** du jeton du PIN Manager (périmètre demandé : `DISCOUNT`, `CANCEL_ITEM`, `DETAIL_PRICE`, `REFUND`) | — | `src/lib/__tests__/p34-http-proof.test.ts` — cas (b) ; `src/lib/__tests__/p34-authorization.test.ts` | ✅ | Aucune écriture : l'action **émet** un jeton signé et en **consomme** l'usage unique. Le code PIN n'est jamais journalisé. |
| `src/server/cash/actions.ts#openShiftAction` | `src/components/pos/shift-opening-form.tsx` · `/pos/shift` | non — `SEC-01` impose la **trace** de l'ouverture manuelle du tiroir, pas une seconde validation ; l'ouverture exige la permission `cashClose` | `SHIFT_OPEN` | `src/lib/__tests__/p35-http-proof.test.ts` — cas (b) ; `src/lib/__tests__/p35-shift-rules.test.ts` | ✅ | — |
| `src/server/cash/actions.ts#recordCashMovementAction` | `src/components/pos/cash-movement-panel.tsx` · `/pos/shift` | non — Pay-In / Pay-Out : `RG-024` impose le **motif** et la permission `cashClose`, pas le PIN Manager | `CASH_PAY_IN` `CASH_PAY_OUT` | `src/lib/__tests__/p35-http-proof.test.ts` — cas (c) ; `src/lib/__tests__/p35-shift-rules.test.ts` | ✅ | — |
| `src/server/cash/actions.ts#closeShiftBlindAction` | `src/components/pos/blind-close-form.tsx` · `/pos/shift` | non — **Blind Close** (`SEC-03`) : la clôture est **aveugle**, toute validation du PIN Manager y contredirait l'exigence | `SHIFT_CLOSE` `CASH_DIFFERENCE` | `src/lib/__tests__/p35-http-proof.test.ts` — cas (d) ; `src/lib/__tests__/p35-shift-rules.test.ts` | ✅ | — |
| `src/server/stock/actions.ts#createProductAction` | `src/components/inventory/inventory-manager.tsx` · `/inventory` | non — création d'un produit : `SEC-01` range la **modification de prix** et l'**ajustement de stock** parmi les actions sensibles, pas la création | `PRODUCT_CREATE` | `src/lib/__tests__/product-catalog.test.ts` ; `src/lib/__tests__/product-http-proof.test.ts` | ✅ | — |
| `src/server/stock/actions.ts#updateProductAction` | `src/components/inventory/inventory-manager.tsx` · `/inventory` | non — la modification de prix est **tracée** (`PRICE_CHANGE`) et réservée à la permission `stock` ; le CDC n'exige le PIN Manager que pour les remises de vente | `PRODUCT_UPDATE` `PRICE_CHANGE` | `src/lib/__tests__/product-catalog.test.ts` | ✅ | — |
| `src/server/stock/actions.ts#applyProductCatalogueCsvAction` | `src/components/inventory/product-catalogue-import-dialog.tsx` · `/inventory` | non — import du catalogue : le stock n'est **jamais** importé (il entre par un mouvement, `FCT-504`, `FCT-505`) ; l'action exige la permission `stock` et écrit **une** trace `PRODUCT_CSV_IMPORT` **dans la même transaction** que les écritures produit (`RG-001`, `NFR-03`), détail en **liste blanche** | `PRODUCT_CSV_IMPORT` | `src/lib/__tests__/product-csv-catalogue.test.ts` | ✅ | **Tracée** : une entrée `AuditLog` `PRODUCT_CSV_IMPORT` par **import** — lignes analysées, créées, mises à jour, refusées, nom du fichier, auteur ; les lignes **refusées** ne sont **pas** écrites |
| `src/server/stock/actions.ts#applyCategoryCsvAction` | `src/components/inventory/category-csv-actions.tsx` · `/inventory` | non — import du référentiel **catégories** : le stock n'est **jamais** importé (il entre par un mouvement, `FCT-504`, `FCT-505`) et aucune dette n'est écrite ; l'action exige la permission `stock` et écrit **une** trace `CATEGORY_CSV_IMPORT` **dans la même transaction** que les écritures catégorie (`RG-001`, `NFR-03`), détail en **liste blanche** | `CATEGORY_CSV_IMPORT` | `src/lib/__tests__/reference-csv-import.test.ts` | ✅ | **Tracée** : une entrée `AuditLog` `CATEGORY_CSV_IMPORT` par **import** — lignes analysées, créées, mises à jour, refusées, nom du fichier, auteur ; les lignes **refusées** ne sont **pas** écrites |
| `src/server/stock/actions.ts#deleteProductAction` | `src/components/inventory/inventory-manager.tsx` · `/inventory` | non — suppression **refusée** si le produit a un historique ; le refus et la suppression sont tracés | `PRODUCT_DELETE` | `src/lib/__tests__/product-catalog.test.ts` | ✅ | — |
| `src/server/stock/actions.ts#receiveBatchAction` | `src/components/inventory/batch-receipt-panel.tsx` · `/inventory` | non — réception de lot : **entrée** de stock, tracée par l'action `STOCK_IN` écrite **dans la transaction** du mouvement `PURCHASE_IN` (`RG-001`) ; le motif reste obligatoire (`FCT-505`) | `STOCK_IN` | `src/lib/__tests__/batch-engine.test.ts` ; `src/lib/__tests__/batch-http-proof.test.ts` ; `src/lib/__tests__/p71-stock-in-proof.test.ts` | ✅ | — |
| `src/server/stock/actions.ts#recordLossAction` | `src/components/inventory/loss-panel.tsx` · `/inventory` | non — sortie par perte : **motif obligatoire** (`RG-004`), action tracée | `STOCK_ADJUST` | `src/lib/__tests__/batch-engine.test.ts` ; `src/lib/__tests__/stocktake.test.ts` | ✅ | — |
| `src/server/stock/actions.ts#recordStocktakeAction` | `src/components/inventory/stocktake-panel.tsx` · `/inventory` | non — inventaire physique : **motif obligatoire** (`FCT-507`), écart tracé | `STOCK_ADJUST` | `src/lib/__tests__/stocktake.test.ts` | ✅ | — |
| `src/server/stock/actions.ts#breakdownPackAction` | `src/components/inventory/pack-breakdown-panel.tsx` · `/inventory` | non — décomposition d'un carton parent : opération **technique** de stock, motivée et tracée par les mouvements **et** par une entrée de journal | `STOCK_PACK_BREAKDOWN` | `src/lib/__tests__/pack-breakdown.test.ts` ; `src/lib/__tests__/pack-http-proof.test.ts` ; `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` | ✅ | **Tracée** : une entrée `AuditLog` `STOCK_PACK_BREAKDOWN` par **opération** (`packCount` = nombre de cartons décomposés), écrite **dans la même transaction** que les mouvements `PACK_BREAKDOWN` (`RG-001`, `NFR-03`), détail en **liste blanche** (`src/server/stock/pack-breakdown-audit.ts`) ; la décomposition **déclenchée par une vente** est tracée elle aussi, avec le `saleId` de la vente. |
| `src/server/purchase/actions.ts#createSupplierAction` | `src/components/inventory/supplier-manager.tsx` · `/suppliers` | non — création d'un fournisseur : action administrative, permission `purchases` | `SUPPLIER_CREATE` | `src/lib/__tests__/purchase-orders.test.ts` | ✅ | — |
| `src/server/purchase/actions.ts#updateSupplierAction` | `src/components/inventory/supplier-manager.tsx` · `/suppliers` | non — modification d'un fournisseur : action administrative ; l'impact sur le solde est tracé séparément | `SUPPLIER_UPDATE` `SUPPLIER_BALANCE_UPDATE` | `src/lib/__tests__/supplier-debt-ledger.test.ts` | ✅ | — |
| `src/server/purchase/actions.ts#deleteSupplierAction` | `src/components/inventory/supplier-manager.tsx` · `/suppliers` | non — suppression d'un fournisseur sans historique ; le solde reste porté par le grand livre | `SUPPLIER_DELETE` | `src/lib/__tests__/supplier-debt-ledger.test.ts` | ✅ | — |
| `src/server/purchase/actions.ts#createPurchaseOrderAction` | `src/components/inventory/purchase-order-manager.tsx` · `/suppliers` | non — création d'un bon de commande : la commande **ne touche ni** le stock **ni** le solde | `PURCHASE_ORDER_CREATE` | `src/lib/__tests__/purchase-orders.test.ts` | ✅ | — |
| `src/server/purchase/actions.ts#receivePurchaseOrderAction` | `src/components/inventory/purchase-order-manager.tsx` · `/suppliers` | non — réception d'un bon : entrée de stock et de dette, tracées par le mouvement `PURCHASE_IN` et par le grand livre | `PURCHASE_ORDER_RECEIVE` | `src/lib/__tests__/purchase-orders.test.ts` | ✅ | — |
| `src/server/purchase/actions.ts#payPurchaseOrderAction` | `src/components/inventory/purchase-order-manager.tsx` · `/suppliers` | non — règlement d'un bon : action administrative du grand livre, permission `purchases` | `SUPPLIER_PAYMENT` | `src/lib/__tests__/supplier-debt-ledger.test.ts` | ✅ | — |
| `src/server/purchase/actions.ts#paySupplierDebtAction` | `src/components/inventory/supplier-debts-panel.tsx` · `/suppliers` | non — règlement d'une dette fournisseur : action administrative du grand livre, permission `purchases` | `SUPPLIER_PAYMENT` | `src/lib/__tests__/supplier-debt-ledger.test.ts` | ✅ | — |
| `src/server/purchase/actions.ts#applySupplierCsvAction` | `src/components/inventory/supplier-csv-actions.tsx` · `/suppliers` | non — import du référentiel **fournisseurs** : la dette n'est **jamais** importée (elle ne se modifie que par le formulaire fournisseur et par les bons de commande, `FCT-603`, `RG-030`) ; l'action exige la permission `purchases` et écrit **une** trace `SUPPLIER_CSV_IMPORT` **dans la même transaction** que les écritures fournisseur (`RG-001`, `NFR-03`), détail en **liste blanche** | `SUPPLIER_CSV_IMPORT` | `src/lib/__tests__/reference-csv-import.test.ts` | ✅ | **Tracée** : une entrée `AuditLog` `SUPPLIER_CSV_IMPORT` par **import** — lignes analysées, créées, mises à jour, refusées, nom du fichier, auteur, colonne « solde impayé » ignorée ; les lignes **refusées** ne sont **pas** écrites |
| `src/server/customers/actions.ts#createCustomerAction` | `src/components/customers/customers-manager.tsx` · `/customers` | non — création d'un client : action administrative, permission `debts` | `CUSTOMER_CREATE` | `src/lib/__tests__/p41-http-proof.test.ts` | ✅ | — |
| `src/server/customers/actions.ts#updateCustomerAction` | `src/components/customers/customers-manager.tsx` · `/customers` | non — modification d'un client : action administrative | `CUSTOMER_UPDATE` | `src/lib/__tests__/p41-http-proof.test.ts` | ✅ | — |
| `src/server/customers/actions.ts#deleteCustomerAction` | `src/components/customers/customers-manager.tsx` · `/customers` | non — suppression d'un client **sans** historique ; le **refus** de suppression (vente ou dette existante) est lui-même tracé | `CUSTOMER_DELETE` | `src/lib/__tests__/p41-http-proof.test.ts` | ✅ | — |
| `src/server/customers/actions.ts#applyCustomerCsvAction` | `src/components/customers/customer-import-dialog.tsx` · `/customers` | non — import du carnet **clients** : l'import **ne crée aucune dette** et **ne modifie aucun encours** (l'encours se déduit des dettes non soldées, `FCT-703`) ; il exige les permissions `debts` **et** `management` et écrit **une** trace `CUSTOMER_CSV_IMPORT` **dans la même transaction** que les écritures client (`RG-001`, `NFR-03`), détail en **liste blanche** | `CUSTOMER_CSV_IMPORT` | `src/lib/__tests__/p4-client-csv.test.ts` | ✅ | **Tracée** : une entrée `AuditLog` `CUSTOMER_CSV_IMPORT` par **import** — lignes analysées, créées, mises à jour, refusées, nom du fichier, auteur, colonnes ignorées ; les lignes **refusées** ne sont **pas** écrites et l'import ne crée **aucune** dette |
| `src/server/customers/debt-payment-actions.ts#recordDebtPaymentAction` | `src/components/customers/customer-debts-panel.tsx` · `/customers` · `/debts` | non — remboursement d'une dette client : `FCT-704` impose le **motif**, la caisse ouverte et le mode de paiement, pas le PIN Manager | `DEBT_PAYMENT_RECORDED` | `src/lib/__tests__/p72-http-proof.test.ts` — cas (b) ; `src/lib/__tests__/p42a-http-proof.test.ts` — cas (b) ; `src/lib/__tests__/p42a-service.test.ts` | ✅ | — |
| `src/server/expenses/actions.ts#recordExpenseAction` | `src/components/expenses/expense-form.tsx` · `/admin/expenses` | non — saisie d'une dépense : c'est la **contre-passation** (correction) qui est l'action sensible, pas la saisie | `EXPENSE_RECORDED` | `src/lib/__tests__/p43-http-proof.test.ts` | ✅ | — |
| `src/server/expenses/actions.ts#counterpassExpenseAction` | `src/components/expenses/expense-counterpass.tsx` · `/admin/expenses` | non — contre-passation : **écriture d'annulation append-only** portant un **motif** et un **auteur figé** ; elle exige la permission `management` (CDC v2.25) | `EXPENSE_COUNTERPASSED` | `src/lib/__tests__/p43bis-http-proof.test.ts` — cas (b) ; `src/lib/__tests__/p43bis-service.test.ts` | ✅ | — |
| `src/server/expenses/actions.ts#applyExpenseCsvAction` | `src/components/expenses/expense-import-dialog.tsx` · `/admin/expenses` | non — import du registre des **dépenses** : l'import **n'écrit aucun mouvement de stock** et **n'annule jamais** une dépense (la contre-passation reste le **seul** chemin de correction, `FCT-801`) ; il exige la permission `management` et écrit **une** trace `EXPENSE_CSV_IMPORT` **dans la même transaction** que les écritures de dépense (`RG-001`, `NFR-03`), détail en **liste blanche** | `EXPENSE_CSV_IMPORT` | `src/lib/__tests__/p4-client-csv.test.ts` | ✅ | **Tracée** : une entrée `AuditLog` `EXPENSE_CSV_IMPORT` par **import** — lignes analysées, enregistrées, refusées, nom du fichier, auteur, colonne « contre-passee » ignorée ; les lignes **refusées** ne sont **pas** écrites et aucune contre-passation n'est produite |
| `src/server/users/actions.ts#createUserAction` | `src/components/admin/users/users-manager.tsx` · `/admin/users` | non — création d'un compte : action **administrative** réservée à l'`ADMIN` (`FCT-112`) ; `SEC-01` impose la **trace** | `USER_CREATE` | `src/lib/__tests__/user-management.test.ts` ; `src/lib/__tests__/user-audit.test.ts` | ✅ | — |
| `src/server/users/actions.ts#updateUserAction` | `src/components/admin/users/users-manager.tsx` · `/admin/users` | non — changement de rôle, de langue ou d'e-mail : réservé à l'`ADMIN` et tracé | `USER_UPDATE` | `src/lib/__tests__/user-management.test.ts` ; `src/lib/__tests__/user-audit.test.ts` | ✅ | — |
| `src/server/users/actions.ts#deactivateUserAction` | `src/components/admin/users/users-manager.tsx` · `/admin/users` | non — désactivation : réservée à l'`ADMIN`, avec auto-protection du dernier `ADMIN`, et tracée | `USER_DEACTIVATE` | `src/lib/__tests__/user-management.test.ts` ; `src/lib/__tests__/user-guards.test.ts` | ✅ | — |
| `src/server/users/actions.ts#reactivateUserAction` | `src/components/admin/users/users-manager.tsx` · `/admin/users` | non — réactivation : réservée à l'`ADMIN` et tracée | `USER_REACTIVATE` | `src/lib/__tests__/user-management.test.ts` | ✅ | — |
| `src/server/users/actions.ts#resetUserPinAction` | `src/components/admin/users/users-manager.tsx` · `/admin/users` | non — réinitialisation de PIN : action administrative de l'`ADMIN` ; le PIN et son hachage ne sont **jamais** journalisés | `USER_PIN_RESET` | `src/lib/__tests__/user-management.test.ts` ; `src/lib/__tests__/user-audit.test.ts` | ✅ | — |
| `src/server/users/actions.ts#resetUserPasswordAction` | `src/components/admin/users/users-manager.tsx` · `/admin/users` | non — réinitialisation de mot de passe : action administrative de l'`ADMIN` ; le hachage n'est **jamais** journalisé | `USER_PASSWORD_RESET` | `src/lib/__tests__/user-management.test.ts` ; `src/lib/__tests__/user-audit.test.ts` | ✅ | — |
| `src/server/auth/role-permissions-actions.ts#updateRolePermissionAction` | `src/components/admin/roles/role-matrix.tsx` · `/admin/roles` | non — octroi ou retrait d'une permission : réservé à l'`ADMIN` porteur de `users`, avec garde-fou d'auto-protection | `ROLE_PERMISSION_UPDATE` `ROLE_PERMISSION_UPDATE_REJECTED` | `src/lib/__tests__/role-permissions.test.ts` ; `src/lib/__tests__/auth-permissions.test.ts` | ✅ | — |
| `src/server/settings/actions.ts#updateShopSettingsAction` | `src/components/settings/shop-settings-form.tsx` · `/admin/settings` | non — paramètres de la boutique : action administrative, permission `settings` | `SETTINGS_UPDATE` | `src/lib/__tests__/p43bis-domain.test.ts` | ✅ | — |
| `src/server/offline/actions.ts#downloadOfflineCatalogAction` | `src/components/offline/offline-catalog-sync.ts` · `/pos` | non — téléchargement **en lecture** du catalogue : **aucune écriture** (sous-lot `P7.4` — la lecture des paramètres ne crée plus la ligne de boutique) | — | `src/lib/__tests__/p51-http-proof.test.ts` — cas (a) ; `src/lib/__tests__/p51-service.test.ts` ; `src/lib/__tests__/p74-settings-readonly.test.ts` — cas (a) | ✅ | **Lecture seule** : aucune écriture, donc **aucune** trace d'audit n'est requise. La ligne est **consignée** pour attester que le téléchargement du catalogue hors-ligne **n'écrit rien** (sous-lot `P7.4`). |
| `src/server/cash/register-actions.ts#createRegisterAction` | `src/components/admin/register-admin.tsx` · `/admin/registers` | non — la gestion du référentiel des caisses n'est pas un encaissement : elle exige la permission `cashRegisters` (`FCT-210`) | `REGISTER_CREATED` | `src/lib/__tests__/p132-register-service.test.ts` | ✅ | — |
| `src/server/cash/register-actions.ts#renameRegisterAction` | `src/components/admin/register-admin.tsx` · `/admin/registers` | non — renommage d'une caisse : action **administrative** du référentiel, elle exige la permission `cashRegisters` (`FCT-206`, `FCT-210`) ; le nom est une donnée **affichée**, la trace conserve l'ancien nom | `REGISTER_RENAMED` | `src/lib/__tests__/p132-register-service.test.ts` | ✅ | — |
| `src/server/cash/register-actions.ts#deactivateRegisterAction` | `src/components/admin/register-admin.tsx` · `/admin/registers` | non — désactivation d'une caisse : elle exige un **motif** et la permission `cashRegisters` (`FCT-207`, `FCT-210`) ; une caisse se **désactive**, elle ne se supprime jamais (`FCT-207`) | `REGISTER_DEACTIVATED` | `src/lib/__tests__/p132-register-service.test.ts` | ✅ | — |
| `src/server/cash/register-actions.ts#reactivateRegisterAction` | `src/components/admin/register-admin.tsx` · `/admin/registers` | non — réactivation d'une caisse : action **administrative** du référentiel, elle exige la permission `cashRegisters` (`FCT-207`, `FCT-210`) | `REGISTER_REACTIVATED` | `src/lib/__tests__/p132-register-service.test.ts` | ✅ | — |

---

## 4. Les périmètres du PIN Manager

Le CDC (`SEC-02`) impose une **modale de validation PIN Manager superposée**,
sans quitter l'écran de caisse. Le code livré expose **quatre** périmètres,
déclarés dans un **catalogue unique** (`src/lib/manager-authorization.ts`) :

| Périmètre | Action qu'il autorise | Preuve |
| :--- | :--- | :--- |
| `DISCOUNT` | remise de ligne ou de ticket **au-delà de 10 %** (`RG-009`) | `src/lib/__tests__/p34-authorization.test.ts` ; `src/lib/__tests__/p34-http-proof.test.ts` — cas (a) (c) |
| `CANCEL_ITEM` | annulation d'un article **déjà saisi** (`RG-010`) | `src/lib/__tests__/p34-http-proof.test.ts` — cas (e) |
| `DETAIL_PRICE` | retour au **prix de détail** d'une ligne, lié à la ligne (`RG-008`) | `src/lib/__tests__/p34b-http-proof.test.ts` — cas (b) ; `src/lib/__tests__/p34b-detail-price-domain.test.ts` |
| `REFUND` | remboursement **total** d'une vente, lié à la vente (`FCT-408`) | `src/lib/__tests__/p38c-http-proof.test.ts` ; `src/lib/__tests__/p38c-service.test.ts` |

Propriétés **garanties** par le code livré :

- le jeton est **signé** par le serveur (HMAC-SHA256, secret `AUTH_SECRET`) et
  **opaque** pour le client ;
- sa durée de vie est de **5 minutes** (`MANAGER_AUTHORIZATION_TTL_SECONDS`) ;
- son usage est **unique** (`jti` consommé) ;
- le **motif** est **signé** dans la charge utile et **revérifié** côté serveur :
  un motif différent d'une seule lettre fait **refuser** l'action, **sans
  aucune écriture** ;
- un jeton `DISCOUNT` n'autorise **jamais** une annulation, et réciproquement
  (les périmètres sont distincts et vérifiés à chaque usage).

---

## 5. Les actions d'audit écrites par le code livré

**55** actions d'audit distinctes, écrites sur **60** sites, **tous** dans une
transaction métier :

| Famille | Actions |
| :--- | :--- |
| `SHIFT_*` (caisse) | `SHIFT_OPEN` `SHIFT_CLOSE` `CASH_PAY_IN` `CASH_PAY_OUT` `CASH_DIFFERENCE` |
| `REGISTER_*` (référentiel des caisses) | `REGISTER_CREATED` `REGISTER_RENAMED` `REGISTER_DEACTIVATED` `REGISTER_REACTIVATED` |
| `TICKET_*` (tickets) | `TICKET_SUSPEND` `TICKET_RESUME` `TICKET_MERGE` `TICKET_DELETE` `TICKET_DISCOUNT_APPLIED` `TICKET_ITEM_CANCELLED` |
| `LINE_*` (dérogations) | `LINE_DISCOUNT_AUTHORIZED` `LINE_DETAIL_PRICE_AUTHORIZED` |
| `SALE_*` (vente) | `SALE_VALIDATED` `SALE_REFUNDED` `LOYALTY_CONVERSION_APPLIED` `OFFLINE_SALE_PARTIAL` |
| `STOCK_*` / `PRICE_*` | `STOCK_ADJUST` `STOCK_IN` `STOCK_PACK_BREAKDOWN` `PRICE_CHANGE` |
| `PRODUCT_*` | `PRODUCT_CREATE` `PRODUCT_UPDATE` `PRODUCT_DELETE` `PRODUCT_CSV_IMPORT` |
| `CATEGORY_*` (référentiel catalogue) | `CATEGORY_CSV_IMPORT` |
| `USER_*` (comptes) | `USER_CREATE` `USER_UPDATE` `USER_DEACTIVATE` `USER_REACTIVATE` `USER_PIN_RESET` `USER_PASSWORD_RESET` |
| `ROLE_PERMISSION_*` | `ROLE_PERMISSION_UPDATE` `ROLE_PERMISSION_UPDATE_REJECTED` |
| `CUSTOMER_*` / `SETTINGS_*` | `CUSTOMER_CREATE` `CUSTOMER_UPDATE` `CUSTOMER_DELETE` `CUSTOMER_CSV_IMPORT` `DEBT_PAYMENT_RECORDED` `SETTINGS_UPDATE` |
| `EXPENSE_*` | `EXPENSE_RECORDED` `EXPENSE_COUNTERPASSED` `EXPENSE_CSV_IMPORT` |
| `SUPPLIER_*` / `PURCHASE_ORDER_*` | `SUPPLIER_CREATE` `SUPPLIER_UPDATE` `SUPPLIER_DELETE` `SUPPLIER_BALANCE_UPDATE` `SUPPLIER_PAYMENT` `SUPPLIER_CSV_IMPORT` `PURCHASE_ORDER_CREATE` `PURCHASE_ORDER_RECEIVE` |

---

## 6. Le garde-fou — `npm run quality:security`

Le script `scripts/check-security.ts` échoue si la sécurité **régresse**. Il
exécute **six** contrôles :

| # | Contrôle | Comportement attendu |
| :--- | :--- | :--- |
| 1 | **Actions d'audit attendues** | toute action déclarée dans l'inventaire est **effectivement écrite** dans le code livré (résolution jusqu'à la valeur littérale) |
| 2 | **Atomicité de la trace** | **0** entrée de journal écrite **hors transaction** métier |
| 3 | **Journal append-only** (`SEC-01`) | **0** `update` / `updateMany` / `delete` / `deleteMany` / `upsert` sur `AuditLog` dans le code applicatif (tests exclus) |
| 4 | **Exhaustivité de l'inventaire** | **0** Server Action qui écrit en base hors inventaire |
| 5 | **Exhaustivité de la trace** | **0** action d'audit écrite dans le code et absente de l'inventaire |
| 6 | **PIN Manager** | toute action déclarée « PIN Manager : oui » passe par une primitive d'autorisation (`verifyManagerAuthorizations`, `signManagerAuthorization`, `requestManagerAuthorization`) |

Sortie : un **résumé chiffré** et un code de sortie **0** ( conforme) ou **1**
(anomalie).

### 6.1 Les dents du garde-fou — mutations contrôlées

> Une règle (`D4`) : un garde-fou qui ne peut pas échouer n'est pas un
> garde-fou. Les **quatre** mutations ci-dessous ont été **introduites
> temporairement**, l'échec a été **constaté**, puis la mutation a été
> **retirée**. **Aucune mutation ne reste dans l'arbre** (§ 8).

| Mutation | Régression introduite | Contrôle qui doit mordre | Exécution constatée |
| :--- | :--- | :--- | :--- |
| `M-SEC-1` | Une action d'audit **qui n'existe pas** est déclarée dans l'inventaire (`docs/DURCISSEMENT.md`) | Contrôle **1** — *action d'audit non écrite* | `npm run quality:security` → **ÉCHEC**, 2 anomalies : `[action d'audit non écrite] … « SHIFT_OPEN_MUTATION » n'est écrite dans aucun journal du code livré` et `[action d'audit non déclarée] « SHIFT_OPEN » est écrite dans le code livré mais absente de l'inventaire` |
| `M-SEC-2` | Une ligne d'inventaire **retirée** (action sensible non déclarée) | Contrôle **4** — *action sensible hors inventaire* | `npm run quality:security` → **ÉCHEC**, 2 anomalies : `[action sensible hors inventaire] src/server/cash/actions.ts#openShiftAction écrit en base et n'est pas inventoriée dans docs/DURCISSEMENT.md` et `[action d'audit non déclarée] « SHIFT_OPEN » est écrite dans le code livré mais absente de l'inventaire` |
| `M-SEC-3` | Le journal d'audit devient **mutable** : un `auditLog.deleteMany` est inséré dans le code applicatif | Contrôle **3** — *journal non append-only* | `npm run quality:security` → **ÉCHEC**, 1 anomalie : `[journal non append-only] src/server/cash/audit.ts — \`auditLog.deleteMany()\` interdit (SEC-01)` |
| `M-SEC-4` | L'`upsert` **technique** est **rétabli** dans la lecture (`getShopSettings`, `src/server/settings/service.ts`) : la lecture des paramètres **écrit** à nouveau (sous-lot `P7.4`) | La **preuve** `src/lib/__tests__/p74-settings-readonly.test.ts` — cas (a) (analyse **statique** de la clôture d'appels) — et, par ricochet, le **compteur** du garde-fou (`npm run quality:security`), qui repasse de « **38** en écriture » à « **39** en écriture » | `npx vitest run --root tests/mutation-p74 -t "clôture" src/lib/__tests__/p74-settings-readonly.test.ts` → **ÉCHEC**, 1 cas en échec : `AssertionError: expected [ { …(3) } ] to deeply equal []` — l'écriture `upsert` est relevée dans `getShopSettings` ; `npm run quality:security` (sur la même copie) → **59** Server Actions (**39** en écriture · **20** en lecture seule). Mutation **introduite**, échec **constaté**, mutation **retirée** |

**Retour à l'état conforme** : après retrait des **quatre** mutations,
`npm run quality:security` → **0 anomalie** (§ 8).

> **`M-SEC-4` — mode de rejeu** : la mutation a été rejouée par l'agent
> `p6-recette` sur une **copie jetable** de l'arbre livré (répertoire
> `tests/mutation-p74/`, **supprimé** après constat) : l'arbre livré n'a
> **pas** été modifié — `git status --porcelain` ne porte que les fichiers
> **livrés** (`src/server/settings/service.ts` et la preuve
> `src/lib/__tests__/p74-settings-readonly.test.ts`, apportés par le
> sous-lot `P7.4`). `npm run db:verify` → **137/137** après le rejeu.

### 6.2 Rejeu

```bash
npm run quality:security
```

---

## 7. Anomalies et points à valider

> Conformément à `D1`, l'agent recette **constate** et **signale** : il ne
> corrige pas le code de production d'un autre agent. Les corrections
> minimales proposées ci-dessous sont **à déléguer** par l'architecte.

| # | Anomalie | Gravité | Sous-lot / agent proposé | Correction minimale proposée |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P6.2` | **Surface d'attaque locale non bornée** — le POS tourne sur le **réseau local** de la boutique : un téléphone, une tablette ou un portable branchés sur le même Wi-Fi que la caisse peuvent interroger le serveur **directement**, sans navigateur, sans session, sans permission. Un `POST` **volumineux** vers une route du POS faisait charger le corps **en mémoire** **avant** toute vérification de session ; et les verbes `PUT`, `PATCH`, `DELETE` — que le POS **n'implémente pas** — traversaient le middleware jusqu'aux handlers. C'est l'**exposition résiduelle unique** du produit, relevée par l'analyse de risque `P6.3` (`Q-03`, § 6.2 de `docs/QUALITE.md`). | **Majeure** | **`P7.5`** — durcissement de la surface d'attaque locale (agent `p3-caisse`) · documentation par `p6-recette` | ⚠️ **Bornée — risque résiduel réduit, non supprimé (sous-lot `P7.5`)** : **deux bornes complémentaires** sont en place — la borne de **traitement** (**256 Kio**, `experimental.serverActions.bodySizeLimit`) et la borne de **réception** (**1 Mio**, middleware, sur l'en-tête `Content-Length`) — ainsi qu'un **refus de méthode** (`405` en JSON, en-tête `Allow: GET, HEAD, POST`) **indépendant** de la session et de la permission. La borne de traitement est justifiée par le **pire cas légitime mesuré** (**43 814 octets**, marge **5,98×**) : une valeur plus basse **casserait une vente en boutique**. Preuves : `src/lib/__tests__/p75-local-surface.test.ts` (**10/10**, `P75_HTTP_PROOF=1`) et `src/lib/__tests__/p75-surface-contract.test.ts` (**7/7**) ; dents prouvées par **2** mutations contrôlées (`M-P75-M1`, `M-P75-M2`), **toutes retirées**. **Ce qui reste non couvert** : le corps en **transfert par morceaux** (`Transfer-Encoding: chunked`) — **seul** vecteur non couvert — ; le statut **`500`** (et non `413`) du refus du framework ; la borne de traitement, qui ne s'applique **ni** aux route handlers **ni** à la branche « MPA ». La **migration `next` 16.4.6** est **dedans la pile imposée** depuis `v2.30` (§ 4) et a été **exécutée** (phase 9 : `P9.3` → `P9.8`) : le **risque runtime porté par le paquet `next@14.2.35` est LEVÉ** — les **2** vulnérabilités runtime sont **fermées** ; ce qui reste **borné** est le **framework**, non le paquet (la sémantique de la borne de traitement est re-mesurée sous `next@16.4.6` : comptage en **octets** (`Buffer.byteLength`), sur le **corps brut total**, `multipart` compris, et **pendant** la lecture — seuil **exact**, **262 144 o acceptés** / **262 145 o refusés** ; les corps en **transfert par morceaux** sont désormais **bornés par le framework pendant** la lecture ; les **route handlers** restent **sans borne**). **Suite `P8.5`** : le **dossier de décision** a été produit (`docs/MIGRATION_NEXT_16.md`, **relevé daté du 12/12/2026**, conservé tel quel) ; la **décision de pile** a ensuite été prise par le **chef de projet** (cible `16.4.6`) et la migration **exécutée** par la phase 9 (`P9.3` → `P9.8`) : la pile **livrée** est `next@16.4.6` + React 19.3.1, et `npm audit` **ne remonte plus aucun avis** sur le paquet `next` — les **4** vulnérabilités restantes sont **hors exposition runtime** (§ 6.2 de `docs/QUALITE.md`). **Aucun verdict** d'exigence ni de critère n'est modifié : la réserve `AN-P6.2` reste une réserve de **surface**, dont la **levée complète** dépend du relevé de terrain. Analyse complète : `docs/QUALITE.md` § 6.2.1 ; journal : `docs/RECETTE.md` § 4.6 et § 4.10. |
| `AN-P6.2-1` | **Réception de lot** (`receiveBatchAction`) — **volet résolu**. L'action n'écrivait **aucune** entrée `AuditLog` : sa traçabilité reposait sur le seul mouvement `PURCHASE_IN` (`StockMovement.userId`, `createdAt`, `reason`), alors que la réception **augmente** le stock et crée de la valeur — vecteur de fraude classique (« stock fantôme »). | **Moyenne** | **`P7.1`** — traçabilité des réceptions de stock (agent `p2-stock`), CDC **v2.28** (`SEC-01` complété, règle normative `FCT-505`) | ✅ **Corrigée — sous-lot `P7.1`** : une entrée `AuditLog` d'action **`STOCK_IN`** est écrite **dans la transaction** qui crée le lot, incrémente le stock et écrit le mouvement `PURCHASE_IN` (`RG-001`, `NFR-03`), avec un détail en **liste blanche** de **12** champs (`productId`, `productName`, `batchNumber`, `quantity`, `unitCost`, `totalCost`, `expirationDate`, `purchaseOrderId`, `stockBefore`, `stockAfter`, `reason`, `actorId`) ; la réception est **consultable** dans le journal d'audit (`FCT-805`). Preuve : `src/lib/__tests__/p71-stock-in-proof.test.ts` (**5** cas, `P71_HTTP_PROOF=1`). La ligne d'inventaire `src/server/stock/actions.ts#receiveBatchAction` passe de ⚠️ à **✅** (§ 3) ; l'action `STOCK_IN` rejoint la famille `STOCK_*` (§ 5). |
| `AN-P6.2-1b` | **Décomposition de carton** (`breakdownPackAction`) — **volet résolu**. L'action n'écrivait **aucune** entrée `AuditLog` : sa traçabilité reposait sur les deux mouvements `PACK_BREAKDOWN` (`StockMovement.userId`, `createdAt`, `reason`). **Périmètre clarifié par le CDC v2.28** : la décomposition n'est **pas** une **entrée de valeur** (elle ne modifie pas la valeur totale du stock) — elle n'appelle donc **pas** d'entrée `STOCK_IN` ; c'est la **réception** qui est désormais tracée (`STOCK_IN`, sous-lot `P7.1`). | **Moyenne** | **`P8.4`** — traçabilité de la décomposition de carton (agent `p2-stock`), CDC **v2.29** **appliqué et ratifié** (règle normative : *une* trace par opération) | ✅ **Clôturée — sous-lot `P8.4`** : une entrée `AuditLog` d'action **`STOCK_PACK_BREAKDOWN`** est écrite **une fois par opération** (`packCount` = nombre de cartons décomposés), **dans la transaction** qui écrit les mouvements `PACK_BREAKDOWN` et met à jour les stocks (`RG-001`, `NFR-03`), avec un détail en **liste blanche** de **16** champs (`src/server/stock/pack-breakdown-audit.ts`) ; la décomposition **déclenchée par une vente** est tracée elle aussi (l'entrée porte le `saleId` de la vente) ; la trace est **consultable** dans `/admin/audit` (`FCT-805`). Preuve : `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` — **6/6** (`P84_HTTP_PROOF=1`) : cas (a) liste blanche et **une** trace pour N cartons, cas (b) consultation dans `/admin/audit`, cas (c) **atomicité** (décomposition refusée ⇒ **ni** mouvement **ni** trace), cas (d) décomposition **liée à une vente**, cas (e) non-régression (la vente garde **sa** trace : **2** entrées distinctes, aucun doublon), cas (f) restauration exacte de l'état du seed. La ligne d'inventaire `src/server/stock/actions.ts#breakdownPackAction` passe de ⚠️ à **✅** (§ 3) ; l'action `STOCK_PACK_BREAKDOWN` rejoint la famille `STOCK_*` (§ 5). **La clôture est adossée au code livré et à sa preuve**, comme à l'amendement CDC **v2.29** désormais **appliqué et ratifié** (ligne d'historique du **12/12/2026**) ; l'amendement **courant** est `v2.30` (`P9.2`) — **pile imposée** seulement, **aucune** réserve modifiée. |
| `AN-P6.2-2` | `downloadOfflineCatalogAction` était détectée comme **en écriture** à cause d'un `upsert` **technique** et idempotent de la ligne de paramètres (`getShopSettings`, `src/server/settings/service.ts:128`). Ce n'est pas une action sensible, mais elle rendait le contrôle d'exhaustivité moins lisible. | **Faible** | `p6-recette` (documenté) — ou `p1-socle` pour isoler l'`upsert` | ✅ **Levée — sous-lot `P7.4`** : l'`upsert` **technique n'a pas été isolé dans une fonction dédiée** : il a été **supprimé** de la lecture. `getShopSettings()` est désormais **purement lecteur** (`findUnique`) ; la ligne de paramètres absente est rendue par la **vue par défaut** (`KWAME POS` · `null` · `null` · `1000` · `FCFA`), **sans écriture** ; la **création** de la ligne revient au **chemin qui écrit** (`updateShopSettings` — action sensible, permission `settings`, **une seule** transaction, trace `SETTINGS_UPDATE`, diff calculé sur la **ligne brute**). Mesure : `npm run quality:security` → **59** Server Actions (**38** en écriture · **21** en lecture seule) — l'action passe de « en écriture » à « **lecture seule** » ; la ligne d'inventaire § 3 passe de ⚠️ à **✅**. Preuve : `src/lib/__tests__/p74-settings-readonly.test.ts` (**4** cas). |
| `AN-P6.2-3` | La route **`/debts`** est déclarée dans la barre basse (`src/lib/shell/navigation.ts:171`) et dans la matrice de permissions (`src/server/auth/permissions.ts:103`), mais **aucune page** `/debts` n'existe dans `src/app/**` : la cible « Dettes » du geste de vente ne mène nulle part. | **Moyenne** | `p1-socle` (navigation) / `p4-client` (page) | ✅ **Corrigée — sous-lot `P6.2 bis`** : `src/app/(admin)/debts/page.tsx` a été créée ; `GET /debts` répond **200** (mesuré sur le serveur de production, session `CASHIER`) ; l'écran rend la vue dettes `FCT-703` (liste triable 🟢🟡🔴, **jauge du plafond consommé**, relance WhatsApp, lien « Fiche client ») ; preuve `src/lib/__tests__/p62bis-http-proof.test.ts` **6/6** (`P62BIS_HTTP_PROOF=1`). La correction a été **créer la page**, et non re-pointer la navigation vers `/customers` : `/debts` est une route **contractuelle** (`FCT-105`, §16.11) et `/customers` est l'écran du carnet clients (CDC v2.20). |
| `AN-P6.2-4` | Les mouvements de stock qui ne sont pas des **entrées de valeur** — la **décomposition de carton** (`PACK_BREAKDOWN`) — ne sont pas dans le journal d'audit : ils ne sont donc pas consultables dans l'écran `/admin/audit` (le CDC `NFR-06` reste **satisfait** : `StockMovement` porte l'utilisateur, l'horodatage et le motif). **Volet résolu par `P7.1`** : la **réception** de stock écrit désormais une entrée `AuditLog` `STOCK_IN` **consultable** dans `/admin/audit` (preuve `src/lib/__tests__/p71-stock-in-proof.test.ts`, cas (b)) ; les **sorties par perte** y sont déjà tracées (`STOCK_ADJUST`). | **Faible** | **`P8.4`** — traçabilité de la décomposition de carton (agent `p2-stock`) · mise à jour documentaire par `p6-recette` | ✅ **Clôturée pour la décomposition — sous-lot `P8.4`** : la décomposition de carton écrit désormais une entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`**, **une** par opération, **consultable** dans `/admin/audit` (preuve `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` — **6/6**, `P84_HTTP_PROOF=1`, cas (b)). **Ce qui reste ouvert, et n'est pas surclôturé** : (1) `/admin/audit` liste les **opérations**, pas les **mouvements** — le grand livre fin reste `StockMovement` (**une** ligne par mouvement), l'entrée d'audit décrivant l'opération ; (2) les mouvements de **vente** (`SALE_OUT`) et de **remboursement** (`SALE_CANCEL`) ne font pas l'objet d'une entrée d'audit **par mouvement** : ils sont couverts par la trace de l'opération (**`SALE_VALIDATED`**, **`SALE_REFUNDED`**), écrite dans la **même transaction** (`RG-001`) ; (3) les sorties par perte et l'inventaire physique partagent une **seule** action d'audit (`STOCK_ADJUST`) : le **type** de mouvement (`LOSS_EXPIRED`, `LOSS_DAMAGED`, `LOSS_STOLEN`, `ADJUSTMENT`) est porté par la ligne `StockMovement`, **pas** par l'entrée d'audit. Une **entrée d'audit par mouvement** reste donc un **sujet ouvert**, de **gravité faible** et **hors périmètre** du sous-lot `P8.4`. |
| `AN-P6.2BIS-1` | **Inventaire anti-fraude épinglé sur l'ancien module** — l'action d'encaissement `recordDebtPaymentAction` a quitté le module `src/server/customers/actions.ts` (*anciennement*) pour le module `"use server"` **dédié** `src/server/customers/debt-payment-actions.ts` (*aujourd'hui*) — sous-lot `P7.2`. La ligne d'inventaire (§ 3) pointait encore vers l'ancien module : le garde-fou `npm run quality:security` échouait alors sur **3** anomalies — « action introuvable » (fonction non exportée par l'ancien module), « action sensible hors inventaire » et « action d'audit non déclarée (`DEBT_PAYMENT_RECORDED`) ». **Cause unique** : l'inventaire était **périmé**, non le code — aucune modification de code de production n'était nécessaire. | **Moyenne** | **`P7.2`** — encaissement d'un remboursement depuis `/debts` (agent `p4-client`) · correction documentaire par `p6-recette` | ✅ **Corrigée — sous-lot `P7.2`** : la ligne d'inventaire est ré-épinglée sur `src/server/customers/debt-payment-actions.ts#recordDebtPaymentAction`, avec les **deux** écrans (`/customers` **et** `/debts`) en colonne « Écran » et la preuve `src/lib/__tests__/p72-http-proof.test.ts` (cas (b)) en colonne « Preuve ». `npm run quality:security` → **0 anomalie** ; inventaire **45 lignes · 50 actions d'audit déclarées** (§ 2). La levée de la réserve elle-même est consignée dans `docs/RECETTE.md` § 4.3. |

| `AN-P8.3-1` | **Manifeste d'actions partagé** — un module `"use server"` importé par un composant `"use client"` joint son **manifeste d'actions** au chunk client : le navigateur peut alors **invoquer** ses actions **directement**, sans passer par l'interface. Le dossier portait, depuis `P7.2`, le chiffre « **34** composants clients importent un module `"use server"` » ; la question **jamais tranchée** était de savoir si ces actions **re-vérifient** leur session et leur permission **côté serveur**. **Résultat de la mesure** (sous-lot `P8.3`) : le chiffre **34** est **exact** ; **22** modules `"use server"` sont atteints ; **55** actions sont exposées ; **les 55 re-vérifient leur session et leur permission** — les **50** actions métier par un garde-fou cité en `fichier:ligne`, les **5** autres parce qu'elles **établissent**, **remplacent** ou **détruisent** la session, ou ne portent qu'un **paramètre de présentation**. **Aucune action exposée n'écrit sans contrôle** : les **37** actions exposées qui écrivent passent toutes par un service qui revalide la permission **avant** toute écriture. | **Moyenne** — **hygiène** (surface d'appel), non conformité | **`P8.3`** — audit et clôture (agent `p6-recette`) | ✅ **Clôturée — sous-lot `P8.3` (issue B)** : le risque est **inexistant** — l'exposition **donne la liste des adresses, jamais les clés**. Preuves : (1) **analyse statique** `scripts/audit-action-manifest.ts` — **0** action exposée sans re-vérification (sortie `1` dès qu'une action exposée cesse de re-vérifier session **et** permission) — **câblée par l'architecte** sous le nom **`npm run quality:actions`** et **intégrée à la chaîne unique `quality:all`** (huitième garde-fou) : la clôture est donc **adossée à un garde-fou exécuté dans la chaîne standard**, et non plus à un script à lancer à la main ; (2) **preuve d'exécution HTTP** `tests/p83-action-manifest-http.test.ts` — **6/6** (`P83_HTTP_PROOF=1`), dont le cas **différentiel** (c) : la route `/admin/users` exige `management` (que le `MANAGER` porte) et l'action exige `users` (qu'il **ne** porte **pas**) — le **middleware laisse donc passer** l'appel (`200`) et c'est **l'action** qui refuse (`{"ok":false,"code":"forbidden"}`), sans création de compte ; (3) **contre-preuve** (d) : l'`ADMIN` atteint l'action, qui répond alors par un refus **métier** (`duplicate-email`) — le refus de (c) vient donc bien de l'action. **Aucun refactor n'est justifié** : l'exposition ne crée aucune élévation de privilège. Le **poids** du manifeste est **mesuré** à **3 220 octets** dans les chunks client (≈ **46 octets** par action) — marginal. Analyse complète : `docs/MANIFESTE_ACTIONS.md`. **Aucune ligne d'inventaire n'est ajoutée** : le manifeste n'est pas une action sensible — la répartition était **40 ✅ · 1 ⚠️ · 0 ❌** à la date de ce lot ; elle a été **recalée** depuis par le sous-lot `P8.4` (**41 ✅ · 0 ⚠️ · 0 ❌**). Le garde-fou `npm run quality:security` restitue désormais la surface exposée (**34 / 22 / 55**) sans changement de comportement. |

**Aucune anomalie `❌`** : aucune action sensible n'est dépourvue de trace.

---

## 8. État final

| Contrôle | Résultat |
| :--- | :--- |
| `npm run quality:security` | **0 anomalie** — **87** Server Actions · **47** en écriture · **40** en lecture seule · **60** sites d'audit · **55** actions distinctes · **50** lignes d'inventaire (**55** actions d'audit déclarées) — **re-mesuré le 2026-12-28** (lot d'exports/imports CSV du stock, des achats et du référentiel, agent `p2-stock` ; lot d'exports/imports CSV des clients, des dettes et des dépenses, agent `p4-client`) : la répartition passe de **41 ✅ · 0 ⚠️ · 0 ❌** (état au **2026-12-12**, sous-lot `P8.4`) à **50 ✅ · 0 ⚠️ · 0 ❌** |
| Audit `P8.3` (manifeste d'actions partagé) | **0 anomalie** — **34** composants clients · **22** modules `"use server"` · **55** actions exposées · **0** action sans re-vérification de session **et** de permission ; preuve d'exécution **6/6** (`P83_HTTP_PROOF=1`) — **re-mesuré le 2026-12-11** par le garde-fou **`npm run quality:actions`** (câblé par l'architecte, dans la chaîne `quality:all`) ; réserve `AN-P8.3-1` **clôturée** (`docs/MANIFESTE_ACTIONS.md`) |
| Preuve `P8.4` (traçabilité de la décomposition de carton) | **6/6** (`P84_HTTP_PROOF=1`, serveur de production) — `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` : cas (a) **une** trace `STOCK_PACK_BREAKDOWN` pour N cartons décomposés, détail en **liste blanche** de **16** champs ; cas (b) trace **consultable** dans `/admin/audit` ; cas (c) **atomicité** (décomposition refusée ⇒ **ni** mouvement **ni** trace) ; cas (d) décomposition **liée à une vente** (trace portant le `saleId`) ; cas (e) **non-régression** (la vente garde **sa** trace : **2** entrées distinctes, aucun doublon) ; cas (f) **restauration exacte** de l'état du seed — **re-mesuré le 2026-12-12** ; réserve `AN-P6.2-1b` **clôturée**, `AN-P6.2-4` **clôturée pour la décomposition** |
| Mutations contrôlées | **6** introduites, **6** échecs constatés, **6** retirées — **4** sur le garde-fou `quality:security` (historiques) · **2** sur l'audit du manifeste d'actions (`M-P83-M1`, `M-P83-M2`, sous-lot `P8.3` : garde-fou de **permission** puis de **session** neutralisés ⇒ sortie `1` et actions **nommées** ; rejouées sur des **copies jetables** hors arbre livré) |
| Preuve `P7.5` (surface d'attaque locale) | **17/17** — **10/10** en HTTP (`P75_HTTP_PROOF=1`) + **7/7** en statique ; **2** mutations contrôlées de l'architecte (`M-P75-M1`, `M-P75-M2`), **toutes retirées** ; les refus de surface **n'écrivent rien** (base comparée avant/après) |
| `git status --porcelain` | aucune mutation résiduelle — la mutation `M-SEC-4` a été rejouée sur une **copie jetable** (`tests/mutation-p74/`, **supprimée** après constat) ; l'arbre livré ne porte que les fichiers des **livrables** (voir le rapport de livraison) |
| Dossier de décision `P8.5` (migration `next` 16.x) | **Aucune migration exécutée** — aucune dépendance modifiée, aucun code applicatif touché, aucune branche « à blanc » ; **aucun** verdict de la checklist des **16 `AC`** ni des **133 exigences** n'est modifié, et le journal d'audit **append-only** reste **inchangé** (**45** lignes d'inventaire, **0 anomalie**). Le dossier `docs/MIGRATION_NEXT_16.md` documente le **coût de revalidation** (**43** fichiers de preuve, **59** Server Actions, **8** garde-fous) et l'**arbitrage** de version ; la **décision de migration a été prise le 12/12/2026** et **exécutée** (`P9.3` → `P9.8`) — **risque runtime `next@14.2.35` levé** (les **2** vulnérabilités runtime **fermées**) |

> Les autres livrables du sous-lot sont dans `docs/PERFORMANCE.md` (6.4) et
> `docs/ACCESSIBILITE.md` (6.5). Le journal de recette des `16` critères
> (`docs/RECETTE.md`) et la matrice de couverture (`docs/COUVERTURE.md`)
> demeurent les livrables de `P6.1` : leurs verdicts **n'ont pas été modifiés**.
