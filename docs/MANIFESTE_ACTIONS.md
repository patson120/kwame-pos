# 🧾 AUDIT DU MANIFESTE D'ACTIONS PARTAGÉ — KWAMÉ POS SUPER-APP

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Audit de la **surface d'actions exposée au navigateur** et de sa re-vérification côté serveur |
| **Sous-lot** | `P8.3` — 3ᵉ lot de la phase 8 (« Fiabilisation & closure ») |
| **Risque traité** | `E6` — *« 34 composants clients importent un module `"use server"` »* (chiffre mesuré en `P7.2`) |
| **Exigences concernées** | `SEC-01` `SEC-04` `NFR-05` — et, en appui : `SEC-05` `FCT-105` `FCT-116` `NFR-03` |
| **Date de recette** | 2026-12-10 |
| **Recetteur** | Agent `p6-recette` |
| **Outil de mesure** | `scripts/audit-action-manifest.ts` — statique, reproductible (`--markdown` pour le tableau de décision) |
| **Preuve d'exécution** | `tests/p83-action-manifest-http.test.ts` (`P83_HTTP_PROOF=1`) — **6/6** |
| **Décision** | **Issue B — clôture du sujet** — **adossée à un garde-fou désormais câblé** par l'architecte (`npm run quality:actions`, dans `quality:all`) |
| **Mise à jour** | **2026-12-25** — passe de **couverture, garde-fou et compteurs** du sous-lot **`P13.6`** (agent `p6-recette`) : le compteur global des exigences passe de **133** à **138** (amendement **CDC `v2.33`** — « gestion des caisses — postes de travail », **appliqué et ratifié le 25/12/2026** par l'architecte : **5** exigences nouvelles `FCT-206` → `FCT-210`, famille `FCT` **68 → 73**) ; le garde-fou `npm run quality:coverage` est **durci** (reconnaissance de phase `P\d` → **`P\d{1,2}`** : **une phase peut porter deux chiffres**, `P13`) et affiche « §16.9 détail : **138** » pour **0 anomalie** (contre **133** et une anomalie de **5** exigences avant correction) ; les **5** lignes correspondantes sont **routées** dans `docs/COUVERTURE.md` § 18 (phase `P13`, `✅`, réserve `—`). **Les compteurs propres à cet audit sont ceux de son relevé daté** (sous-lot `P8.3`, **2026-12-12**) et sont **conservés tels quels** — un relevé daté reste vrai ; l'**inventaire anti-fraude** est **inchangé** (**45** lignes · **45 ✅** · **0 ⚠️** · **0 ❌**) et `npm run quality:actions` est à **0** anomalie. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : **2026-12-24** — passe de **mise en cohérence documentaire** du sous-lot `P13.2` (*inventaire anti-fraude du référentiel des caisses*) : les **4** Server Actions de gestion des caisses (`src/server/cash/register-actions.ts`) sont **inventoriées** dans `docs/DURCISSEMENT.md` § 3 avec leurs **4** actions d'audit `REGISTER_*` — inventaire **41 → 45** lignes, actions d'audit **46 → 50**, sites d'écriture **51 → 55**, Server Actions **59 → 63** ; le compteur `db:verify` passe de **137** à **138** et le runner de campagne (`scripts/replay-proofs.sh`) est **recalé** sur **138**. Le tableau « avant / après » du § 7 est **conservé tel quel** — il mesure le relevé de l'audit `P8.3` (**2026-12-10** → **2026-12-12**) ; les valeurs **courantes** sont celles de `docs/DURCISSEMENT.md` § 2 et § 8. Mise à jour antérieure : **2026-12-12** — passe de **mise en cohérence documentaire** du sous-lot `P8.4` (*traçabilité de la décomposition de carton*) : le tableau « avant / après » du § 7 est **recalé** sur la répartition **du jour** (**41 ✅ · 0 ⚠️ · 0 ❌**) ; **la distinction est explicite** : le sujet **Clos** par ce lot est **`E6`** (le manifeste d'actions partagé), **pas** l'inventaire — l'inventaire n'a été recalé que par le sous-lot `P8.4`, qui a livré l'action d'audit `STOCK_PACK_BREAKDOWN` (réserve `AN-P6.2-1b` **clôturée**). § 10 (commandes) **rejoué et re-mesuré**. **Aucun verdict** (ni `AC`, ni exigence, ni ligne d'inventaire **ajoutée par cet audit**) n'est modifié : les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌**. Mise à jour antérieure : **2026-12-11** — passe de **mise en cohérence documentaire** : `V-1` **tranché** par l'architecte (garde-fou **câblé**), `V-4` et `V-6` **clos** ; § 10 (commandes) **rejoué et re-mesuré** ; § 7, § 8 et § 9 **mis à jour**. **Aucun verdict** (ni `AC`, ni exigence, ni ligne d'inventaire) n'est modifié : l'inventaire était alors à **41 lignes · 40 ✅ · 1 ⚠️ · 0 ❌** |

---

## 1. La question posée

Quand un module `"use server"` est importé par un **composant client**, Next.js
joint au chunk client le **manifeste des actions** de ce module : le navigateur
reçoit alors la **liste des actions serveur** de ce module et peut les
**invoquer directement**, sans passer par l'interface.

Ce n'est **pas**, en soi, une faille : une Server Action reste une Server
Action — elle s'exécute **côté serveur**. La question **jamais tranchée**,
que ce sous-lot tranche, est la suivante :

> **Chaque action exposée dans un chunk client re-vérifie-t-elle sa session et
> sa permission côté serveur ?**

- **oui** → l'exposition est un problème d'**hygiène** (surface d'appel, poids
  de bundle), **pas** une faille → le sujet peut être **clôturé** ;
- **non** ou **partiellement** → il y a une **vraie** surface d'attaque → le
  sujet ne peut pas être clôturé, et il faudrait un **refactor** découpé un
  sous-lot par dépôt.

**Verdict : `oui`, sans exception métier.** → **Issue B**.

---

## 2. La méthode — quatre niveaux de preuve

| # | Niveau | Ce qu'il apporte | Comment il est rejoué |
| :--- | :--- | :--- | :--- |
| `M-A` | **Analyse statique** du code livré | la liste **exacte** des clients exposés, des modules atteints, des actions exportées, des routes rendues et des permissions exigées ; la **clôture transitive** du graphe d'appels donne, pour chaque action, le **garde-fou** qui la protège (`fichier:ligne`) | `npx tsx scripts/audit-action-manifest.ts` |
| `M-B` | **Lecture du code source** | la confirmation, ligne à ligne, que le garde-fou trouvé **refuse** (et pas qu'il ne fait que *lire*) | les extraits cités dans le tableau de décision § 4 |
| `M-C` | **Exécution HTTP** sur l'application **servie** (build de production) | la preuve qu'un **appel direct** de l'action, sans passer par l'interface, est **refusé** — et que le refus vient bien de l'action quand le middleware laisse passer | `P83_HTTP_PROOF=1 npx vitest run --config tests/vitest.config.ts tests/p83-action-manifest-http.test.ts` |
| `M-D` | **Contrôle par mutation** | la preuve que l'outil de mesure **n'est pas vacuous** : dès qu'un garde-fou disparaît, l'audit **échoue** (sortie `1`) et **nomme** les actions concernées | § 4.4 — deux mutations rejouées sur des **copies jetables**, hors arbre livré |

### 2.1 Ce que l'analyse statique fait — et ne fait pas

L'analyse statique (`M-A`) est **statique** : elle ne simule rien et ne
« suppose » rien. Elle :

- construit le **programme TypeScript** depuis `tsconfig.json` (les mêmes
  fichiers que `npx tsc --noEmit`) et résout les imports avec le **checker**
  officiel, alias `@/*` compris ;
- lit la **directive** (`"use client"` / `"use server"`) dans le **prologue**
  du module — une mention ultérieure dans le corps ne vaut pas ;
- suit la **propagation par ré-export** : un « barillet » qui ré-exporte un
  module `"use server"` transporte le même manifeste ;
- reconstruit la **clôture transitive** du graphe d'appels de chaque action
  et en retient le **garde-fou** atteint : l'appel `auth()` (session) et le
  contrôle `capabilities.includes("…")` (permission), avec leur **ligne**.

**Elle ne se substitue pas à la lecture** : c'est la raison pour laquelle les
deux autres niveaux (`M-B`, `M-C`) sont menés. Le tableau de décision § 4
porte, pour **chaque** ligne, la **méthode** qui l'a établie.

### 2.2 Le contrôle de la mesure par le **build**

La mesure statique est **confrontée au build de production** : les
**identifiants d'action** n'existent que dans le build.

| Mesure | Valeur | Source |
| :--- | ---: | :--- |
| Modules `"use server"` du code livré | **24** | analyse statique |
| Modules `"use client"` du code livré | **110** | analyse statique |
| **Actions exposées au client** (identifiants distincts dans les chunks client) | **55** | build de production (`.next/static/chunks/**`) |
| Actions exposées (analyse statique) | **55** | analyse statique |
| **Écart** entre les deux mesures | **0** | les deux mesures **concordent** |

> Le poids du manifeste est, lui, **mesuré** : **70 références** d'action
> dans **19 chunks client**, pour **3 220 octets** au total (≈ **46 octets**
> par action). Le « poids de bundle » du sujet est donc **marginal** — c'est
> une donnée, pas une intuition.

---

## 3. La mesure

### 3.1 Qui est concerné — `M1` — les composants clients exposés

Le chiffre du dossier — **« 34 composants clients importent un module
`"use server"` »** (mesuré en `P7.2`) — est **exact à ce jour** : la mesure
en relève **34**, répartis sur **36 couples** (client, module) — deux
composants importent **deux** modules.

| Dépôt (`AGENTS.md` § 5) | Composants clients exposés | Fichiers |
| :--- | ---: | :--- |
| `architecte (hors dépôt attribué)` | **7** | `src/components/analytics/dashboard-export-button.tsx`<br>`src/components/audit/audit-export-buttons.tsx`<br>`src/components/expenses/expense-counterpass.tsx`<br>`src/components/expenses/expense-form.tsx`<br>`src/components/i18n/language-switcher.tsx`<br>`src/components/settings/shop-settings-form.tsx`<br>`src/components/shell/sign-out-button.tsx` |
| `p1-socle` | **5** | `src/app/(auth)/login/login-form.tsx`<br>`src/app/(auth)/switch-cashier/switch-cashier-form.tsx`<br>`src/app/(auth)/unauthorized/sign-out-button.tsx`<br>`src/components/admin/roles/role-matrix.tsx`<br>`src/components/admin/users/users-manager.tsx` |
| `p2-stock` | **8** | `src/components/inventory/batch-receipt-panel.tsx`<br>`src/components/inventory/inventory-manager.tsx`<br>`src/components/inventory/loss-panel.tsx`<br>`src/components/inventory/pack-breakdown-panel.tsx`<br>`src/components/inventory/purchase-order-manager.tsx`<br>`src/components/inventory/stocktake-panel.tsx`<br>`src/components/inventory/supplier-debts-panel.tsx`<br>`src/components/inventory/supplier-manager.tsx` |
| `p3-caisse` | **12** | `src/components/pos/blind-close-form.tsx`<br>`src/components/pos/cash-movement-panel.tsx`<br>`src/components/pos/loyalty-conversion.tsx`<br>`src/components/pos/payment-panel.tsx`<br>`src/components/pos/pin-manager-provider.tsx`<br>`src/components/pos/pos-cart-provider.tsx`<br>`src/components/pos/pos-payment-provider.tsx`<br>`src/components/pos/pos-terminal.tsx`<br>`src/components/pos/pos-tickets-provider.tsx`<br>`src/components/pos/receipt-panel.tsx`<br>`src/components/pos/refund-manager.tsx`<br>`src/components/pos/shift-opening-form.tsx` |
| `p5-offline` | **2** | `src/components/offline/offline-catalog-sync.ts`<br>`src/lib/offline/offline-sync-client.ts` |
| **Total** | **34** | — |

> **Lecture** : le dépôt `p4-client` n'apparaît **pas** — c'est le **résultat
> direct** de la correction `P7.2` : le module `"use server"` du carnet
> clients a été isolé dans `src/server/customers/debt-payment-actions.ts` et
> est désormais **injecté par les pages** `/customers` et `/debts` ;
> **aucun** composant client du dépôt clients n'importe un module
> `"use server"`.

### 3.2 Quelle est la surface exposée — `M2` — les actions exportées

| Module `"use server"` | Actions exportées | Écriture / lecture | Permissions exigées |
| :--- | ---: | :--- | :--- |
| `src/i18n/actions.ts` | **1** | **0** écriture · **1** lecture | `—` |
| `src/server/analytics/actions.ts` | **1** | **0** écriture · **1** lecture | `reports` |
| `src/server/audit/actions.ts` | **2** | **0** écriture · **2** lecture | `management` |
| `src/server/auth/actions.ts` | **4** | **0** écriture · **4** lecture | `—` |
| `src/server/auth/role-permissions-actions.ts` | **1** | **1** écriture · **0** lecture | `users` |
| `src/server/cash/actions.ts` | **3** | **3** écriture · **0** lecture | `cashClose` |
| `src/server/expenses/actions.ts` | **2** | **2** écriture · **0** lecture | `management` |
| `src/server/offline/actions.ts` | **2** | **0** écriture · **2** lecture | `checkout` |
| `src/server/purchase/actions.ts` | **7** | **7** écriture · **0** lecture | `purchases` |
| `src/server/sales/actions.ts` | **1** | **0** écriture · **1** lecture | `checkout` |
| `src/server/sales/customer-actions.ts` | **2** | **0** écriture · **2** lecture | `checkout` |
| `src/server/sales/detail-price-actions.ts` | **1** | **1** écriture · **0** lecture | `checkout` |
| `src/server/sales/loyalty-actions.ts` | **1** | **0** écriture · **1** lecture | `checkout` |
| `src/server/sales/manager-actions.ts` | **1** | **1** écriture · **0** lecture | `checkout` |
| `src/server/sales/payment-actions.ts` | **1** | **0** écriture · **1** lecture | `checkout` |
| `src/server/sales/receipt-actions.ts` | **1** | **0** écriture · **1** lecture | `checkout` |
| `src/server/sales/refund-actions.ts` | **1** | **1** écriture · **0** lecture | `checkout` |
| `src/server/sales/sale-actions.ts` | **1** | **1** écriture · **0** lecture | `checkout` |
| `src/server/sales/ticket-actions.ts` | **8** | **6** écriture · **2** lecture | `checkout`, `management` |
| `src/server/settings/actions.ts` | **1** | **1** écriture · **0** lecture | `settings` |
| `src/server/stock/actions.ts` | **7** | **7** écriture · **0** lecture | `stock` |
| `src/server/users/actions.ts` | **6** | **6** écriture · **0** lecture | `users` |
| **Total** | **55** | **37** écriture · **18** lecture | — |

Le détail action par action (55 actions) :

- **`src/i18n/actions.ts`** — 1 action(s) :
  - `setLocaleAction(…)` — lecture — permission `—` — verdict **hors modèle**
- **`src/server/analytics/actions.ts`** — 1 action(s) :
  - `exportDashboardReportCsvAction(…)` — lecture — permission `reports` — verdict **sûr**
- **`src/server/audit/actions.ts`** — 2 action(s) :
  - `exportAuditJournalCsvAction(…)` — lecture — permission `management` — verdict **sûr**
  - `exportAnomalyReportCsvAction(…)` — lecture — permission `management` — verdict **sûr**
- **`src/server/auth/actions.ts`** — 4 action(s) :
  - `signInWithPinAction(…)` — lecture — permission `—` — verdict **hors modèle**
  - `signInWithEmailAction(…)` — lecture — permission `—` — verdict **hors modèle**
  - `switchCashierAction(…)` — lecture — permission `—` — verdict **hors modèle**
  - `signOutAction(…)` — lecture — permission `—` — verdict **hors modèle**
- **`src/server/auth/role-permissions-actions.ts`** — 1 action(s) :
  - `updateRolePermissionAction(…)` — écrit — permission `users` — verdict **sûr**
- **`src/server/cash/actions.ts`** — 3 action(s) :
  - `openShiftAction(…)` — écrit — permission `cashClose` — verdict **sûr**
  - `recordCashMovementAction(…)` — écrit — permission `cashClose` — verdict **sûr**
  - `closeShiftBlindAction(…)` — écrit — permission `cashClose` — verdict **sûr**
- **`src/server/expenses/actions.ts`** — 2 action(s) :
  - `recordExpenseAction(…)` — écrit — permission `management` — verdict **sûr**
  - `counterpassExpenseAction(…)` — écrit — permission `management` — verdict **sûr**
- **`src/server/offline/actions.ts`** — 2 action(s) :
  - `downloadOfflineCatalogAction(…)` — lecture — permission `checkout` — verdict **sûr**
  - `downloadOfflineCustomersAction(…)` — lecture — permission `checkout` — verdict **sûr**
- **`src/server/purchase/actions.ts`** — 7 action(s) :
  - `createSupplierAction(…)` — écrit — permission `purchases` — verdict **sûr**
  - `updateSupplierAction(…)` — écrit — permission `purchases` — verdict **sûr**
  - `deleteSupplierAction(…)` — écrit — permission `purchases` — verdict **sûr**
  - `createPurchaseOrderAction(…)` — écrit — permission `purchases` — verdict **sûr**
  - `receivePurchaseOrderAction(…)` — écrit — permission `purchases` — verdict **sûr**
  - `payPurchaseOrderAction(…)` — écrit — permission `purchases` — verdict **sûr**
  - `paySupplierDebtAction(…)` — écrit — permission `purchases` — verdict **sûr**
- **`src/server/sales/actions.ts`** — 1 action(s) :
  - `resolvePosBarcodeAction(…)` — lecture — permission `checkout` — verdict **sûr**
- **`src/server/sales/customer-actions.ts`** — 2 action(s) :
  - `searchPosCustomersAction(…)` — lecture — permission `checkout` — verdict **sûr**
  - `readPosCustomerAction(…)` — lecture — permission `checkout` — verdict **sûr**
- **`src/server/sales/detail-price-actions.ts`** — 1 action(s) :
  - `authorizePosLineDetailPriceAction(…)` — écrit — permission `checkout` — verdict **sûr**
- **`src/server/sales/loyalty-actions.ts`** — 1 action(s) :
  - `readPosLoyaltySettingsAction(…)` — lecture — permission `checkout` — verdict **sûr**
- **`src/server/sales/manager-actions.ts`** — 1 action(s) :
  - `requestPosManagerAuthorizationAction(…)` — écrit — permission `checkout` — verdict **sûr**
- **`src/server/sales/payment-actions.ts`** — 1 action(s) :
  - `validatePosPaymentPlanAction(…)` — lecture — permission `checkout` — verdict **sûr**
- **`src/server/sales/receipt-actions.ts`** — 1 action(s) :
  - `readPosReceiptAction(…)` — lecture — permission `checkout` — verdict **sûr**
- **`src/server/sales/refund-actions.ts`** — 1 action(s) :
  - `refundSaleAction(…)` — écrit — permission `checkout` — verdict **sûr**
- **`src/server/sales/sale-actions.ts`** — 1 action(s) :
  - `validatePosSaleAction(…)` — écrit — permission `checkout` — verdict **sûr**
- **`src/server/sales/ticket-actions.ts`** — 8 action(s) :
  - `suspendPosTicketAction(…)` — écrit — permission `checkout` — verdict **sûr**
  - `previewPosTicketSuspendAction(…)` — écrit — permission `checkout` — verdict **sûr**
  - `listPosTicketsAction(…)` — lecture — permission `checkout` — verdict **sûr**
  - `resumePosTicketAction(…)` — écrit — permission `checkout` — verdict **sûr**
  - `mergePosTicketsAction(…)` — écrit — permission `checkout` — verdict **sûr**
  - `deletePosTicketAction(…)` — écrit — permission `management` — verdict **sûr**
  - `previewPosTicketMergeAction(…)` — lecture — permission `checkout` — verdict **sûr**
  - `cancelPosTicketItemAction(…)` — écrit — permission `checkout` — verdict **sûr**
- **`src/server/settings/actions.ts`** — 1 action(s) :
  - `updateShopSettingsAction(…)` — écrit — permission `settings` — verdict **sûr**
- **`src/server/stock/actions.ts`** — 7 action(s) :
  - `createProductAction(…)` — écrit — permission `stock` — verdict **sûr**
  - `updateProductAction(…)` — écrit — permission `stock` — verdict **sûr**
  - `deleteProductAction(…)` — écrit — permission `stock` — verdict **sûr**
  - `breakdownPackAction(…)` — écrit — permission `stock` — verdict **sûr**
  - `receiveBatchAction(…)` — écrit — permission `stock` — verdict **sûr**
  - `recordLossAction(…)` — écrit — permission `stock` — verdict **sûr**
  - `recordStocktakeAction(…)` — écrit — permission `stock` — verdict **sûr**
- **`src/server/users/actions.ts`** — 6 action(s) :
  - `createUserAction(…)` — écrit — permission `users` — verdict **sûr**
  - `updateUserAction(…)` — écrit — permission `users` — verdict **sûr**
  - `deactivateUserAction(…)` — écrit — permission `users` — verdict **sûr**
  - `reactivateUserAction(…)` — écrit — permission `users` — verdict **sûr**
  - `resetUserPinAction(…)` — écrit — permission `users` — verdict **sûr**
  - `resetUserPasswordAction(…)` — écrit — permission `users` — verdict **sûr**

### 3.3 Quelles sont les routes à risque — `M3`

| # | Composant client (`"use client"`) | Module `"use server"` atteint | Route(s) rendue(s) | Permission de la route |
| ---: | :--- | :--- | :--- | :--- |
| 1 | `src/app/(auth)/login/login-form.tsx` | `src/server/auth/actions.ts` | /login | `—` |
| 2 | `src/app/(auth)/switch-cashier/switch-cashier-form.tsx` | `src/server/auth/actions.ts` | /switch-cashier | `—` |
| 3 | `src/app/(auth)/unauthorized/sign-out-button.tsx` | `src/server/auth/actions.ts` | /unauthorized | `—` |
| 4 | `src/components/admin/roles/role-matrix.tsx` | `src/server/auth/role-permissions-actions.ts` | /admin/roles | `users` |
| 5 | `src/components/admin/users/users-manager.tsx` | `src/server/users/actions.ts` | /admin/users | `management` |
| 6 | `src/components/analytics/dashboard-export-button.tsx` | `src/server/analytics/actions.ts` | /analytics | `reports` |
| 7 | `src/components/audit/audit-export-buttons.tsx` | `src/server/audit/actions.ts` | /admin/audit | `management` |
| 8 | `src/components/expenses/expense-counterpass.tsx` | `src/server/expenses/actions.ts` | /admin/expenses | `management` |
| 9 | `src/components/expenses/expense-form.tsx` | `src/server/expenses/actions.ts` | /admin/expenses | `management` |
| 10 | `src/components/i18n/language-switcher.tsx` | `src/i18n/actions.ts` | ** (shell — toutes les routes) | `—` |
| 11 | `src/components/inventory/batch-receipt-panel.tsx` | `src/server/stock/actions.ts` | /inventory | `stock` |
| 12 | `src/components/inventory/inventory-manager.tsx` | `src/server/stock/actions.ts` | /inventory | `stock` |
| 13 | `src/components/inventory/loss-panel.tsx` | `src/server/stock/actions.ts` | /inventory | `stock` |
| 14 | `src/components/inventory/pack-breakdown-panel.tsx` | `src/server/stock/actions.ts` | /inventory | `stock` |
| 15 | `src/components/inventory/purchase-order-manager.tsx` | `src/server/purchase/actions.ts` | /suppliers | `purchases` |
| 16 | `src/components/inventory/stocktake-panel.tsx` | `src/server/stock/actions.ts` | /inventory | `stock` |
| 17 | `src/components/inventory/supplier-debts-panel.tsx` | `src/server/purchase/actions.ts` | /suppliers | `purchases` |
| 18 | `src/components/inventory/supplier-manager.tsx` | `src/server/purchase/actions.ts` | /suppliers | `purchases` |
| 19 | `src/components/offline/offline-catalog-sync.ts` | `src/server/offline/actions.ts` | /pos | `checkout` |
| 20 | `src/components/pos/blind-close-form.tsx` | `src/server/cash/actions.ts` | /pos/shift | `cashClose` |
| 21 | `src/components/pos/cash-movement-panel.tsx` | `src/server/cash/actions.ts` | /pos/shift | `cashClose` |
| 22 | `src/components/pos/loyalty-conversion.tsx` | `src/server/sales/loyalty-actions.ts` | /pos | `checkout` |
| 23 | `src/components/pos/payment-panel.tsx` | `src/server/sales/payment-actions.ts` | /pos | `checkout` |
| 24 | `src/components/pos/pin-manager-provider.tsx` | `src/server/sales/manager-actions.ts` | /pos, /pos/refunds | `checkout` |
| 25 | `src/components/pos/pos-cart-provider.tsx` | `src/server/sales/detail-price-actions.ts` | /pos | `checkout` |
| 26 | `src/components/pos/pos-payment-provider.tsx` | `src/server/sales/customer-actions.ts` | /pos | `checkout` |
| 27 | `src/components/pos/pos-payment-provider.tsx` | `src/server/sales/sale-actions.ts` | /pos | `checkout` |
| 28 | `src/components/pos/pos-terminal.tsx` | `src/server/sales/actions.ts` | /pos | `checkout` |
| 29 | `src/components/pos/pos-tickets-provider.tsx` | `src/server/sales/customer-actions.ts` | /pos | `checkout` |
| 30 | `src/components/pos/pos-tickets-provider.tsx` | `src/server/sales/ticket-actions.ts` | /pos | `checkout` |
| 31 | `src/components/pos/receipt-panel.tsx` | `src/server/sales/receipt-actions.ts` | /pos | `checkout` |
| 32 | `src/components/pos/refund-manager.tsx` | `src/server/sales/refund-actions.ts` | /pos/refunds | `checkout` |
| 33 | `src/components/pos/shift-opening-form.tsx` | `src/server/cash/actions.ts` | /pos/shift | `cashClose` |
| 34 | `src/components/settings/shop-settings-form.tsx` | `src/server/settings/actions.ts` | /admin/settings | `settings` |
| 35 | `src/components/shell/sign-out-button.tsx` | `src/server/auth/actions.ts` | ** (shell — toutes les routes) | `—` |
| 36 | `src/lib/offline/offline-sync-client.ts` | `src/server/sales/sale-actions.ts` | /pos | `checkout` |

> **Lecture de la colonne « Permission de la route »** : elle est **lue** dans
> `src/server/auth/permissions.ts` (`ROUTE_PERMISSIONS`), la source de vérité
> du § 16.11 du CDC — elle n'est **jamais recopiée**. La mention `—` signifie
> « la route n'exige **aucune** permission métier » : c'est le cas de
> `/login`, `/switch-cashier` et `/unauthorized` (routes **publiques** ou
> « dans le shell », qui exigent **une session**, pas une capability), et des
> composants du **shell** (`language-switcher`, `sign-out-button`), rendus
> par le **layout racine**, donc par **toutes** les routes.
>
> **Une permission d'action peut être plus stricte que celle de sa route** :
> `/admin/users` exige `management` (route) mais l'action exige `users`
> (`FCT-112`). C'est la **défense en profondeur** — et c'est cette
> différence qui rend la preuve d'exécution § 4.3 décisive.

---

## 4. Le tableau de décision — `M4`

### 4.1 La grille de lecture

| Verdict | Signification |
| :--- | :--- |
| **sûr** | l'action relit la **session** *et* la **permission** côté serveur, et **refuse** explicitement ; la preuve est citée en `fichier:ligne` |
| **hors modèle** | l'action **établit**, **remplace** ou **détruit** la session, ou ne porte qu'un **paramètre de présentation** : exiger d'elle une session ou une permission serait une **contradiction** (justification détaillée en § 5) |
| **à durcir** | l'action écrit ou lit une donnée métier **sans** relire la session ou la permission : **finding bloquant** — **0** relevé |

**Méthode** : `M-A` (analyse statique, garde-fou cité en `fichier:ligne`) pour
**toutes** les lignes ; `M-B` (lecture du code source) a confirmé chaque
garde-fou cité ; `M-C` (exécution HTTP) s'ajoute aux **6** cas du § 4.3.
Aucune ligne n'est « présumée saine ».

### 4.2 Le tableau — **une ligne par action exposée** (55/55)

<!--
  Tableau de décision — produit par `npx tsx scripts/audit-action-manifest.ts --markdown`.
  Ne pas éditer à la main : toute retouche doit être faite dans le code livré.
-->

| `src/i18n/actions.ts#setLocaleAction` | ** (shell — toutes les routes) | `—` | non | non | hors modèle | — · — |
| `src/server/analytics/actions.ts#exportDashboardReportCsvAction` | /analytics | `reports` | **oui** | **oui** | sûr | `src/server/analytics/actions.ts:40` · `src/server/analytics/actions.ts:52` |
| `src/server/audit/actions.ts#exportAuditJournalCsvAction` | /admin/audit | `management` | **oui** | **oui** | sûr | `src/server/audit/actor.ts:32` · `src/server/audit/actions.ts:82` |
| `src/server/audit/actions.ts#exportAnomalyReportCsvAction` | /admin/audit | `management` | **oui** | **oui** | sûr | `src/server/audit/actor.ts:32` · `src/server/audit/actions.ts:124` |
| `src/server/auth/actions.ts#signInWithPinAction` | ** (shell — toutes les routes), /login, /switch-cashier, /unauthorized | `—` | non | non | hors modèle | — · — |
| `src/server/auth/actions.ts#signInWithEmailAction` | ** (shell — toutes les routes), /login, /switch-cashier, /unauthorized | `—` | non | non | hors modèle | — · — |
| `src/server/auth/actions.ts#switchCashierAction` | ** (shell — toutes les routes), /login, /switch-cashier, /unauthorized | `—` | **oui** | non | hors modèle | `src/server/auth/actions.ts:161` · — |
| `src/server/auth/actions.ts#signOutAction` | ** (shell — toutes les routes), /login, /switch-cashier, /unauthorized | `—` | non | non | hors modèle | — · — |
| `src/server/auth/role-permissions-actions.ts#updateRolePermissionAction` | /admin/roles | `users` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/auth/role-permission-guards.ts:71` |
| `src/server/cash/actions.ts#openShiftAction` | /pos/shift | `cashClose` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/cash/actor.ts:52` |
| `src/server/cash/actions.ts#recordCashMovementAction` | /pos/shift | `cashClose` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/cash/actor.ts:52` |
| `src/server/cash/actions.ts#closeShiftBlindAction` | /pos/shift | `cashClose` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/cash/actor.ts:52` |
| `src/server/expenses/actions.ts#recordExpenseAction` | /admin/expenses | `management` | **oui** | **oui** | sûr | `src/server/expenses/actor.ts:41` · `src/server/expenses/guards.ts:33` |
| `src/server/expenses/actions.ts#counterpassExpenseAction` | /admin/expenses | `management` | **oui** | **oui** | sûr | `src/server/expenses/actor.ts:41` · `src/server/expenses/guards.ts:33` |
| `src/server/offline/actions.ts#downloadOfflineCatalogAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/offline/actions.ts:55` |
| `src/server/offline/actions.ts#downloadOfflineCustomersAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/offline/actions.ts:83` |
| `src/server/purchase/actions.ts#createSupplierAction` | /suppliers | `purchases` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/purchase/actor.ts:50` |
| `src/server/purchase/actions.ts#updateSupplierAction` | /suppliers | `purchases` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/purchase/actor.ts:50` |
| `src/server/purchase/actions.ts#deleteSupplierAction` | /suppliers | `purchases` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/purchase/actor.ts:50` |
| `src/server/purchase/actions.ts#createPurchaseOrderAction` | /suppliers | `purchases` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/purchase/actor.ts:50` |
| `src/server/purchase/actions.ts#receivePurchaseOrderAction` | /suppliers | `purchases` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/purchase/actor.ts:50` |
| `src/server/purchase/actions.ts#payPurchaseOrderAction` | /suppliers | `purchases` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/purchase/actor.ts:50` |
| `src/server/purchase/actions.ts#paySupplierDebtAction` | /suppliers | `purchases` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/purchase/actor.ts:50` |
| `src/server/sales/actions.ts#resolvePosBarcodeAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/actions.ts:57` |
| `src/server/sales/customer-actions.ts#searchPosCustomersAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/customer-actions.ts:51` |
| `src/server/sales/customer-actions.ts#readPosCustomerAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/customer-actions.ts:108` |
| `src/server/sales/detail-price-actions.ts#authorizePosLineDetailPriceAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/detail-price-actions.ts:47` |
| `src/server/sales/loyalty-actions.ts#readPosLoyaltySettingsAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/loyalty-actions.ts:64` |
| `src/server/sales/manager-actions.ts#requestPosManagerAuthorizationAction` | /pos, /pos/refunds | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/manager-actions.ts:109` |
| `src/server/sales/payment-actions.ts#validatePosPaymentPlanAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/payment-actions.ts:78` |
| `src/server/sales/receipt-actions.ts#readPosReceiptAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/receipt-actions.ts:86` |
| `src/server/sales/refund-actions.ts#refundSaleAction` | /pos/refunds | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/refund-actions.ts:59` |
| `src/server/sales/sale-actions.ts#validatePosSaleAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/sale-actions.ts:104` |
| `src/server/sales/ticket-actions.ts#suspendPosTicketAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/ticket-actions.ts:69` |
| `src/server/sales/ticket-actions.ts#previewPosTicketSuspendAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/ticket-actions.ts:69` |
| `src/server/sales/ticket-actions.ts#listPosTicketsAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/ticket-actions.ts:69` |
| `src/server/sales/ticket-actions.ts#resumePosTicketAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/ticket-actions.ts:69` |
| `src/server/sales/ticket-actions.ts#mergePosTicketsAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/ticket-actions.ts:69` |
| `src/server/sales/ticket-actions.ts#deletePosTicketAction` | /pos | `management` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/tickets.ts:2653` |
| `src/server/sales/ticket-actions.ts#previewPosTicketMergeAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/ticket-actions.ts:69` |
| `src/server/sales/ticket-actions.ts#cancelPosTicketItemAction` | /pos | `checkout` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/sales/ticket-actions.ts:69` |
| `src/server/settings/actions.ts#updateShopSettingsAction` | /admin/settings | `settings` | **oui** | **oui** | sûr | `src/server/customers/actor.ts:40` · `src/server/settings/guards.ts:27` |
| `src/server/stock/actions.ts#createProductAction` | /inventory | `stock` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/stock/stock-actor.ts:47` |
| `src/server/stock/actions.ts#updateProductAction` | /inventory | `stock` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/stock/stock-actor.ts:47` |
| `src/server/stock/actions.ts#deleteProductAction` | /inventory | `stock` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/stock/stock-actor.ts:47` |
| `src/server/stock/actions.ts#breakdownPackAction` | /inventory | `stock` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/stock/stock-actor.ts:47` |
| `src/server/stock/actions.ts#receiveBatchAction` | /inventory | `stock` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/stock/stock-actor.ts:47` |
| `src/server/stock/actions.ts#recordLossAction` | /inventory | `stock` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/stock/stock-actor.ts:47` |
| `src/server/stock/actions.ts#recordStocktakeAction` | /inventory | `stock` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/stock/stock-actor.ts:47` |
| `src/server/users/actions.ts#createUserAction` | /admin/users | `users` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/users/guards.ts:64` |
| `src/server/users/actions.ts#updateUserAction` | /admin/users | `users` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/users/guards.ts:64` |
| `src/server/users/actions.ts#deactivateUserAction` | /admin/users | `users` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/users/guards.ts:64` |
| `src/server/users/actions.ts#reactivateUserAction` | /admin/users | `users` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/users/guards.ts:64` |
| `src/server/users/actions.ts#resetUserPinAction` | /admin/users | `users` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/users/guards.ts:64` |
| `src/server/users/actions.ts#resetUserPasswordAction` | /admin/users | `users` | **oui** | **oui** | sûr | `src/server/users/actor.ts:26` · `src/server/users/guards.ts:64` |

**Décompte : 50 `sûr` · 5 `hors modèle` · 0 `à durcir`.**

### 4.3 La preuve d'exécution — `M-C` — **6/6**

La preuve `tests/p83-action-manifest-http.test.ts` interroge l'application
**réellement servie** (build de production, `npm run start`) et appelle les
actions **directement**, par le protocole React des Server Actions
(`POST` + en-tête `next-action` + corps `multipart/form-data`), **sans passer
par l'interface**.

| Cas | Appel | Session | Résultat **mesuré** | Écriture |
| :--- | :--- | :--- | :--- | :---: |
| (a) | `createProductAction` sur `/inventory` | **aucune** | `403` · `{"error":"unauthorized"}` | **0** |
| (b) | `createProductAction` sur `/inventory` | `CASHIER` (`checkout`, `debts` — **pas** `stock`) | `403` · `{"error":"forbidden"}` | **0** |
| (c) | `createUserAction` sur `/admin/users` | `MANAGER` (`management` ✔ — **`users` ✘**) | `200` · `{"ok":false,"code":"forbidden"}` | **0** |
| (d) | `createUserAction` sur `/admin/users` | `ADMIN` (`users` ✔) — **contrôle** de (c) | `200` · `{"ok":false,"code":"duplicate-email"}` | **0** |
| (e) | `exportAnomalyReportCsvAction` sur `/admin/audit` (`SEC-04`) | **aucune** | `403` · `{"error":"unauthorized"}` — **aucun** contenu de rapport | **0** |
| (f) | `setLocaleAction` sur `/login` | **aucune** | `200` · `{"ok":true,"locale":"en"}` — **seul** effet : le cookie `KWAME_LOCALE` de l'appelant | **0** |

**Pourquoi le cas (c) est le cas décisif.** Dans (a), (b) et (e), le refus
peut venir du **middleware** : il refuse, en `403` JSON, toute requête
non-`GET` sur une route protégée sans session ou sans permission
(`src/middleware.ts:258-278`). Le cas (c) **distingue** les deux sources de
refus : la route `/admin/users` exige `management`, que le `MANAGER` **porte**
— le middleware **laisse donc passer** l'appel (`200`) — et c'est
**l'action** qui refuse, avec le code `forbidden` de `FCT-112`
(`src/server/users/guards.ts:64`). Le cas (d) apporte la **contre-preuve** :
l'`ADMIN`, qui porte `users`, **atteint** bien l'action — elle répond alors
par un refus **métier** (`duplicate-email`) et non par un refus de permission.
Sans (d), on ne pourrait pas dire si le `forbidden` de (c) venait de l'action
ou du middleware.

**Le cas (f) mesure le comportement « hors modèle »** : l'action **s'exécute**
sans session (c'est sa raison d'être), et son effet **mesuré** se limite au
cookie de présentation de l'appelant (`KWAME_LOCALE=en; HttpOnly; SameSite=Lax`)
— **aucune** donnée métier n'est lue ni écrite (`products`, `users`, `sales` et
`auditLog` comparés **avant/après** : **identiques**).

> `npm run db:verify` → **137/137** après la preuve.

---

### 4.4 Le contrôle par mutation — `M-D` — **2/2**

> **Pourquoi cette section existe.** Un audit qui conclut « tout va bien »
> ne prouve rien, tant qu'on n'a pas montré qu'il **saurait** dire le
> contraire. Les deux mutations ci-dessous **retirent un garde-fou réel** du
> code livré et vérifient que l'audit le **remarque**. Sans elles, le verdict
> « 0 à durcir » serait **indistinguable** d'un outil qui ne détecterait
> jamais rien.

Les mutations sont rejouées sur des **copies jetables** de l'arbre
(`/tmp/opencode/mut-p83-0*`) : **aucun fichier de production n'est modifié**,
et l'arbre livré est vérifié inchangé après coup (`git status --porcelain`).

| Mutation | Ce qui est neutralisé | Résultat **mesuré** |
| :--- | :--- | :--- |
| `M-P83-M1` | le contrôle de permission `users` du service de gestion des comptes (`src/server/users/guards.ts` — `capabilities.includes("users")` → `true`) | **exit `1`** — l'audit classe **6** actions `à durcir` : `createUserAction`, `updateUserAction`, `deactivateUserAction`, `reactivateUserAction`, `resetUserPinAction`, `resetUserPasswordAction` (permission « `—` », session toujours relue) |
| `M-P83-M2` | la **lecture de session** de l'acteur partagé (`src/server/users/actor.ts` — `await auth()` remplacé par une session fabriquée) | **exit `1`** — l'audit classe **à durcir** les **44** actions dont la session transite par cet acteur partagé : `src/server/stock/actions.ts` (**7**), `src/server/purchase/actions.ts` (**7**), `src/server/users/actions.ts` (**6**), `src/server/sales/ticket-actions.ts` (**8**), `src/server/cash/actions.ts` (**3**), et les **13** autres modules de `src/server/sales/`. Les **6** actions restantes (`analytics` **1**, `audit` **2**, `expenses` **2**, `settings` **1**) lisent la session par leur **propre** résolveur (`auth()` direct) et sont donc **hors** de la mutation — ce qui **démontre** que la détection suit le **graphe d'appels**, et non un simple motif lexical. |

**Ce que cela établit** : le verdict « 0 à durcir » **n'est pas** le produit
d'un outil inerte. L'outil détecte **aussi bien** la disparition du contrôle de
**permission** (`M-P83-M1`) que celle du contrôle de **session** (`M-P83-M2`) —
c'est-à-dire les **deux** dimensions de la question posée par le sous-lot.

> **Note de méthode** : les mutations sont **volontairesment**
> « sémantiquement folles » (une session fabriquée). Elles servent à
> **prouver la sensibilité de l'outil**, pas à caricaturer le code livré : le
> garde-fou du code livré est **relu ligne à ligne** en `M-B`.

## 5. Les **5** actions « hors modèle » — et pourquoi elles ne sont pas des failles

Ces cinq actions sont les **seules** du code livré dont la raison d'être est
d'**établir**, de **remplacer** ou de **détruire** la session, ou de porter un
**paramètre de présentation**. La liste est **explicite et revue** dans
`scripts/audit-action-manifest.ts` (`OUT_OF_MODEL_ACTIONS`) : toute nouvelle
action qui n'y figure pas est **refusée** par l'outil (verdict `à durcir`).

| Action | Ce qu'elle fait | Garde-fou réel | Pourquoi « hors modèle » |
| :--- | :--- | :--- | :--- |
| `signInWithPinAction` | **crée** la session | bcrypt (`FCT-106`) · limiteur de tentatives (**5** / **60 s**, `src/server/auth/rate-limit.ts`) · compte inactif refusé (`FCT-110`) · `sanitizeCallbackUrl` (anti-redirect ouverte) | exiger une session serait **circulaire** : c'est elle qui l'établit (`FCT-101`) |
| `signInWithEmailAction` | **crée** la session | idem, flux e-mail + mot de passe | idem (`FCT-102`) |
| `switchCashierAction` | **remplace** la session | **relit la session existante** (`auth()`, `src/server/auth/actions.ts:161`) → `unauthenticated` si absente ; puis re-authentification par PIN | elle **relit** bien la session ; elle n'exige **aucune** capability parce que la route `/switch-cashier` n'en exige **aucune** (`README.md` : permission « session ») |
| `signOutAction` | **détruit** la session | `signOut()` d'Auth.js — invalide le cookie de l'appelant | l'effet est **auto-ciblé** : il ne vise aucun autre utilisateur |
| `setLocaleAction` | écrit le **cookie de langue** | locale validée (`selectLocale` → `normalizeLocale`) : **aucune** locale arbitraire n'est injectable ; cookie `httpOnly`, `SameSite=Lax` | aucun effet métier, aucune élévation de privilège (`I18N-02`) |

**Le point de mesure le plus fin de ce lot** — `revalidatePath("/", "layout")`
appelé par `setLocaleAction` : mesuré sur le serveur de production, l'en-tête
`x-action-revalidated` vaut `[[],1,1]` — la **liste des chemins invalidés est
vide**, et l'application est **entièrement dynamique** (les **26** routes sont
marquées `ƒ` par le build) : il n'existe donc **aucun cache de routes** à
vider. **L'impact mesuré est nul** dans le build livré. Ce point reste une
**dépendance à l'état du framework** (une future activation de l'ISR le
rendrait non nul) — voir § 8, point à valider.

---

## 6. La décision argumentée

### 6.1 L'issue recommandée : **B — clôture du sujet**

Les **deux** critères de l'arbitrage sont réunis :

1. **Aucune action exposée ne dispense de re-vérification** — **50** actions
   sur **50** re-vérifient **session et permission** côté serveur, avec un
   garde-fou **cité en `fichier:ligne`** et un **refus** effectif ; les **5**
   restantes sont hors modèle **par construction**, avec un garde-fou réel
   (§ 5) ;
2. **Aucune action exposée n'écrit sans contrôle** — **37** actions exposées
   écrivent en base ; **toutes** passent par un service qui revalide la
   permission **avant** toute écriture (`checkCanManageUsers`,
   `canEditSettings`, `canManageExpenses`, `resolveStockActor`,
   `resolveCashActor`, `resolvePurchaseActor`, `capabilities.includes(…)`).

Il n'y a donc **aucune surface d'attaque** créée par l'exposition du
manifeste : l'exposition **donne la liste des adresses**, jamais les **clés**.

> **La clôture est adossée à un garde-fou désormais câblé.** L'architecte a
> câblé l'outil de mesure dans `package.json` sous le nom **`quality:actions`**
> (`tsx scripts/audit-action-manifest.ts`) et l'a **ajouté à la chaîne unique**
> `quality:all`, qui enchaîne désormais les **huit** garde-fous du dépôt
> (`todos` → `coverage` → `security` → `a11y` → `code` → `deadcode` → `docs`
> → `actions`). **L'issue B n'est donc pas un verdict qu'il faudrait
> re-déclencher à la main** : le garde-fou **échoue** (sortie `1`) dès qu'une
> action exposée cesse de re-vérifier session **et** permission, et il est
> **exécuté dans la chaîne standard** — donc à chaque contrôle. C'est ce qui
> permet de **clore** le sujet `E6` : la cause est **établie**, **consignée**
> et **gardée**.

### 6.2 Pourquoi l'issue **A** (« refactor justifié ») est **moins** bonne

| Argument | Réponse |
| :--- | :--- |
| « 34 composants clients exposent 55 actions — c'est une surface à réduire. » | C'est une surface **d'appel**, pas une surface **d'accès**. Le navigateur connaît déjà l'existence de ces actions : il **les invoque**, et chacune **refuse** si la session ou la permission manque. Réduire le nombre d'actions visibles **n'ajoute aucune sécurité** : cela rendrait seulement le produit **plus difficile à maintenir** et les preuves **plus fragiles** (cf. `AN-P6.2BIS-1`, `P7.2` : le découpage d'un module a coûté une reprise de deux preuves HTTP). |
| « Un refactor « propre » éviterait que le sujet ne ressuscite. » | Le sujet **ne peut pas** ressusciter si sa **cause** est établie et **consignée** : la cause n'est pas l'exposition, c'est l'**absence de re-vérification** — et il n'y en a pas. Le garde-fou qui le garantit est **livré** : `scripts/audit-action-manifest.ts` **échoue** (sortie `1`) dès qu'une action exposée ne re-vérifie plus session **et** permission. |
| « Au moins, on pourrait isoler les actions d'écriture. » | Une telle isolation **n'existe pas** dans le modèle de Next.js : une Server Action **doit** être importée par son client appelant pour être invocable. Le seul refactor possible — **réinjecter l'action par la page** (le geste de `P7.2`) — coûte un **arbitrage par écran** et **multiplie** les points d'entrée sans rien sécuriser. |
| « On pourrait au moins nettoyer le module `"use server"` de `src/server/auth/actions.ts`. » | Les **4** actions qu'il porte sont **exactement** celles qui **doivent** l'être : le formulaire de connexion, le formulaire de bascule et le bouton de déconnexion **sont** des clients. Les déplacer ne les cacherait pas : `signInWithPinAction` **doit** être appelable depuis le formulaire. |

### 6.3 Ce que l'issue **A** aurait coûté

Un refactor **un sous-lot par dépôt** (`p1-socle` · `p2-stock` · `p3-caisse` ·
`p4-client` · `p5-offline`), soit **5** sous-lots, portant sur **34**
composants et **36** couples, pour un risque **mesuré à zéro**. Chaque
sous-lot aurait dû : déplacer l'action vers la page, **rejouer** les preuves
HTTP du dépôt (au moins **14** preuves, cf. `docs/RECETTE.md` § 5), et
**re-publier** l'inventaire anti-fraude (`docs/DURCISSEMENT.md` § 3, **41**
lignes). Le rapport coût/bénéfice est **défavorable**, et le CDC impose
d'écrire les actions **par Server Action** (`NFR-03`) — le découpage
« injection par la page » est compatible, mais il **multiplie** les points
d'entrée.

### 6.4 Ce qui reste malgré la clôture — l'**hygiène**

La clôture porte sur le **risque**, pas sur l'**hygiène**. Restent **mesurés**
— et **documentés** — :

- **l'énumération des adresses** : le manifeste donne au navigateur la liste
  des actions du module. Sans clé, sans jeton et sans permission, cet
  énumérateur n'ouvre **rien** ;
- **le poids** : **3 220 octets** de manifeste dans les chunks client
  (**46 octets** par action) — **marginal** ;
- **la fragilité des preuves** : la preuve `P7.2` (`src/lib/__tests__/
  p72-http-proof.test.ts`) a dû être **durcie** parce que l'extraction du
  manifeste dans un chunk partagé avait cassé la lecture de l'identifiant
  d'action. Le durcissement est livré (`src/lib/__tests__/action-id-reader.ts`,
  recherche en **4** étapes) : **aucune** preuve du projet n'est en échec.

---

## 7. Conséquences sur les compteurs

| Compteur | Valeur avant | Valeur après | Action |
| :--- | :--- | :--- | :--- |
| Actions sensibles inventoriées (`docs/DURCISSEMENT.md` § 3) | **41** lignes | **41** lignes | **inchangé par cet audit** — le manifeste n'est **pas** une action sensible : il ne crée ni écriture, ni trace |
| Répartition **de l'inventaire** | **40 / 1 / 0** (état du **2026-12-11**, à la fin du lot `P8.3`) | **41 / 0 / 0** (état du **2026-12-12**) | **recalée par le sous-lot `P8.4`**, **pas** par cet audit : l'action d'audit `STOCK_PACK_BREAKDOWN` a été livrée par `p2-stock` (réserve `AN-P6.2-1b` **clôturée** — `docs/DURCISSEMENT.md` § 7). **Le sujet clos par cet audit est `E6`** (le manifeste d'actions partagé), **pas** l'inventaire |
| Actions d'audit déclarées | **45** (au **2026-12-11**) | **46** (au **2026-12-12**) | **recalé par le sous-lot `P8.4`** (action `STOCK_PACK_BREAKDOWN`) — **inchangé** par cet audit |
| Server Actions du code livré | **59** | **59** | **inchangé** |
| `npm run quality:security` | **0 anomalie** | **0 anomalie** | **inchangé** |
| Actions exposées **sans** re-vérification | *non mesuré* | **0** | **nouveau** — mesuré par `scripts/audit-action-manifest.ts` |
| Modules analysés (`quality:deadcode`) | **563** | **565** | **+2** — `scripts/audit-action-manifest.ts` et `tests/p83-action-manifest-http.test.ts` ; **aucun** export ajouté (**1 919**, inchangé) |
| Fichiers parcourus (`quality:code`) | **605** | **607** | **+2** — les **mêmes** deux fichiers |
| Documents Markdown analysés (`quality:docs`) | **12** | **13** | **+1** — `docs/MANIFESTE_ACTIONS.md` |
| Exports sans consommateur (`quality:deadcode`) | **483** | **483** | **inchangé** — la dérive **484 → 483** est antérieure à ce lot (sous-lot `P8.2`), et **corrigée** au passage dans `docs/**` |
| Modules analysés (`quality:security`) | **410** | **410** | **inchangé** — les `scripts/**` et `tests/**` sont hors du « code applicatif » |

> **Note de périmètre.** Les valeurs « avant » ci-dessus sont celles
> **mesurées le 2026-12-10**, immédiatement avant l'ajout des fichiers de ce
> sous-lot. Les valeurs **datant du 2026-12-03** et encore inscrites dans la
> documentation avant ce lot (**560** modules · **602** fichiers) étaient
> **déjà fausses** : elles n'avaient pas été re-mesurées après les sous-lots
> `P8.1` (**+1** document Markdown) et `P8.2` (**+3** fichiers `.ts`). Ce lot
> les **recale** sur la valeur **mesurée** — la correction est donc
> **bornée** aux compteurs, et **signalée** à l'architecte pour la ligne
> `README.md` (§ 222), **hors dépôt** (voir `V-4` et `V-7`).

**Ce qui change dans `docs/**` (dépôt `p6-recette`)** :

- `docs/MANIFESTE_ACTIONS.md` — **créé** (le présent document) ;
- `docs/DURCISSEMENT.md` — § 2 : une ligne de compteur ajoutée ; § 7 : la
  réserve **`AN-P8.3-1`** (clôturée) ; § 8 : l'état final et les mutations
  contrôlées ;
- `docs/RECETTE.md` — § 4.8 : l'entrée de journal du sous-lot ; § 5 : les
  commandes rejouées ;
- `docs/QUALITE.md` — compteurs de volume **re-mesurés** (§ 1.1, § 4.2.3,
  § 7) ;
- `docs/SIGNOFF.md` — compteurs de volume **re-mesurés** (§ 5).

**Passe de mise en cohérence documentaire — 2026-12-11 (2ᵉ passe)** :

- `docs/COUVERTURE.md` — **accord explicite de l'architecte** : § 15
  (**index** du présent audit) et **cellules de preuve** complétées pour
  `SEC-01`, `SEC-04` et `NFR-05` ; **aucun verdict** modifié ;
- `docs/QUALITE.md` — **huit** garde-fous dans la chaîne `quality:all`
  (compteur de modules **565**), compteurs **re-mesurés** le **2026-12-11** ;
- `docs/RECETTE.md` — `quality:all` passe de **7** à **8** garde-fous
  (**liste nominative**), § 5 **re-mesuré** ;
- `docs/SIGNOFF.md` — compteurs **re-mesurés** ; **bloc de signature § 7
  intact** ;
- `docs/DURCISSEMENT.md` — renvois vers `npm run quality:actions` ; réserve
  **`AN-P8.3-1`** **clôturée** ; inventaire **inchangé** (**41 lignes**,
  **40 ✅ · 1 ⚠️ · 0 ❌** — état au **2026-12-11**, recalé depuis par `P8.4`) ;
- `docs/MANIFESTE_ACTIONS.md` — `V-1` **tranché**, § 10 **completé**.

**Passe de mise en cohérence documentaire — 2026-12-12 (sous-lot `P8.4`)** :

- `docs/DURCISSEMENT.md` — répartition **recalée** sur **41 ✅ · 0 ⚠️ · 0 ❌** ;
  réserves **`AN-P6.2-1b`** **clôturée** et **`AN-P6.2-4`** **clôturée pour la
  décomposition** ; compteurs du § 2 **re-mesurés** (**51** sites · **46**
  actions · **46** actions déclarées) ;
- `docs/COUVERTURE.md` — cellules « Preuve » de **`SEC-01`**, **`FCT-503`** et
  **`RG-002`** complétées par la preuve **`P84`** (§ 16) ;
- `docs/RECETTE.md` — § 4.9 (clôtures), § 5 **re-mesuré** ;
- `docs/SIGNOFF.md` — compteurs **re-mesurés** ; **bloc de signature § 7
  intact** ;
- `docs/QUALITE.md` — compteurs **re-mesurés** ;
- `docs/MANIFESTE_ACTIONS.md` — § 7 **recalé** et **distinction explicitée**
  (le sujet clos est **`E6`**, pas l'inventaire).

**Passe de mise en cohérence documentaire — 2026-12-24 (sous-lot `P13.2`)** :

- `docs/DURCISSEMENT.md` — § 1, § 2, § 3, § 5 et § 8 **re-mesurés** et
  **recalés** : les **4** Server Actions du référentiel des caisses
  (`src/server/cash/register-actions.ts` — `createRegisterAction` ·
  `renameRegisterAction` · `deactivateRegisterAction` · `reactivateRegisterAction`)
  sont **inventoriées** (§ 3) avec leurs **4** actions d'audit `REGISTER_*` et
  la preuve `src/lib/__tests__/p132-register-service.test.ts` — inventaire
  **41 → 45** lignes, **46 → 50** actions d'audit, **51 → 55** sites
  d'écriture d'audit, **59 → 63** Server Actions ; répartition
  **45 ✅ · 0 ⚠️ · 0 ❌** ;
- `docs/MANIFESTE_ACTIONS.md` — § 7 : le tableau « avant / après » **n'est pas
  recalé** — il mesure l'écart entre l'état du **2026-12-10** (avant l'audit
  `P8.3`) et l'état du **2026-12-12** (après `P8.4`) ; le recalibrer
  effacerait le **relevé** de cet audit. Les valeurs **courantes** sont celles
  de `docs/DURCISSEMENT.md` § 2 et § 8 (**45** lignes · **50** actions
  d'audit · **55** sites · **63** Server Actions) ;
- `docs/RECETTE.md` · `docs/QUALITE.md` · `docs/SIGNOFF.md` ·
  `docs/PERFORMANCE.md` · `README.md` — compteur `db:verify` **recalé** sur
  **138** (les mentions **historiques** des campagnes et des re-mesures
  datées sont **conservées telles quelles**) ;
- `scripts/replay-proofs.sh` — `EXPECTED_DB_CHECKS` **137 → 138** (point
  **bloquant** de la campagne) ;
- **Aucun** verdict de critère ni d'exigence n'est modifié — le **bloc de
  signature** de `docs/SIGNOFF.md` reste **intact**.

**Ce qui change dans `scripts/check-security.ts` (dépôt `p6-recette`)** : une
**ligne de restitution** dans le résumé printed — le garde-fou y annonce
 désormais la **surface exposée** (composants clients, modules, actions) et son
**état**. Le **comportement** du garde-fou est **inchangé** : mêmes **6**
contrôles, mêmes conditions d'échec, même code de sortie. Le contrôle **7**
(residual) reste **hors** du garde-fou : il vit dans
`scripts/audit-action-manifest.ts`, qui **échoue** (sortie `1`) dès qu'une
action exposée cesse de re-vérifier session **et** permission.

**Ce qui ne change pas** : aucun verdict des **16 `AC`**, aucun verdict des
**133 exigences**, aucun fichier contractuel
(`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `PLAN.md`, `SUIVI.md`,
`AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`), aucun fichier de
`prisma/**`, `locales/**`, `src/**`, aucun verdict des **16 `AC`** ni des
**133 exigences** de `docs/COUVERTURE.md`.

**Ce qui est laissé à l'architecte** : **rien** sur ce sujet. Le `README.md`
(aucune ligne de compteur à corriger, `quality:actions` à y citer, index
documentaire à compléter) et les cellules de preuve de `docs/COUVERTURE.md`
ont été traités : le `README.md` **par l'architecte** lui-même (hors dépôt de
l'agent recette, `AGENTS.md` § 5), `docs/COUVERTURE.md` **par accord
explicite** de l'architecte, le **2026-12-11** (§ 15 de ce document). Voir
`V-1`, `V-4` et `V-6`.

---

## 8. Ce qui reste ouvert — points à valider par l'architecte

| # | Point | Nature | Ce que l'architecte doit décider |
| :--- | :--- | :--- | :--- |
| `V-1` | **Câblage de l'outil de mesure** — `scripts/audit-action-manifest.ts` est **livré** et **utilisable** (`npx tsx scripts/audit-action-manifest.ts`), mais il n'est **pas** câblé dans `package.json` (`quality:actions`) : `package.json` est **hors du dépôt** de l'agent recette (`AGENTS.md` § 5). | **Procédure** | ✅ **Tranché par l'architecte** — **câblé** : `package.json` porte désormais la commande **`quality:actions`** (`tsx scripts/audit-action-manifest.ts`) et `quality:all` l'**inclut en dernière position** : la chaîne enchaîne **huit** garde-fous (`todos` → `coverage` → `security` → `a11y` → `code` → `deadcode` → `docs` → **`actions`**). **Aucun arbitrage supplémentaire n'est requis** ; le `README.md` (**hors dépôt**) a été **corrigé par l'architecte** (§ 5.4 de ce document et `docs/QUALITE.md` § 2.3 citent désormais la commande). La **clôture du sujet `E6`** est ainsi **adossée à un garde-fou exécuté dans la chaîne standard**. |
| `V-2` | **`revalidatePath("/", "layout")` dans `setLocaleAction`** — impact **mesuré nul** sur le build livré (`x-action-revalidated: [[],1,1]`, application **entièrement dynamique**). | **Dépendance framework** | Activer ou non une **réserve** conditionnelle : l'impact est nul tant que les routes restent dynamiques ; il le deviendrait si l'**ISR** était activé. `DECISION RECETTE` : ne pas ouvrir de réserve aujourd'hui, **consigner** la mesure. |
| `V-3` | **Les 7 composants clients hors dépôt attribué** (`src/components/analytics/**`, `audit/**`, `expenses/**`, `settings/**`, `shell/**`, `i18n/**`) — `AGENTS.md` § 5 ne les attribue à personne : ils sont comptés « architecte (hors dépôt attribué) ». | **Gouvernance** | Attribuer ces dossiers (ou acter qu'ils relèvent de l'architecte) — **sans effet** sur la décision : la mesure les couvre déjà. |
| `V-4` | **Le `README.md`** (**hors dépôt**) — il citait **un** compteur rendu faux par ce lot : `npm run quality:deadcode` y était annoncé à « **560** modules, **1 919** exports, **0** code mort » (README § 222). La valeur **mesurée** est **565** modules. | **Correction à faire par l'architecte** | ✅ **Fait par l'architecte** (2026-12-10) : le `README.md` annonce désormais **565** modules et cite la commande `quality:actions` ; l'index documentaire y **figure** désormais : `docs/MANIFESTE_ACTIONS.md`. **Aucune modification n'a été apportée par l'agent recette** à ce fichier — il est **hors dépôt** (`AGENTS.md` § 5). |
| `V-5` | **La preuve `P83`** est **opt-in** (`P83_HTTP_PROOF=1`) et **n'écrit rien** en base. | **Recette** | L'inclure ou non à la **campagne de preuve** de `P8.1` (recette terrain). Elle **rejoue** les refus déjà prouvés : elle est **complémentaire**, non substitutive. |
| `V-6` | **Index documentaire et matrice de couverture** — le `README.md` § 337-343 listait les documents de livraison : `docs/MANIFESTE_ACTIONS.md` (le présent audit) **n'y figurait pas**. De même, `docs/COUVERTURE.md` ne citait **aucune** preuve de `P8.3` dans les cellules de preuve de `SEC-01`, `SEC-04` et `NFR-05`. | **Traçabilité** | ✅ **Tranché par l'architecte** : (1) le `README.md` a été **corrigé par l'architecte** — `docs/MANIFESTE_ACTIONS.md` figure désormais à son index documentaire ; (2) l'architecte a **accordé explicitement** à l'agent recette le fichier `docs/COUVERTURE.md`, qui a été **mis à jour** le **2026-12-11** : **index** du nouvel audit (§ 15 de `docs/COUVERTURE.md`) et **cellules de preuve** complétées pour `SEC-01`, `SEC-04` et `NFR-05` (`scripts/audit-action-manifest.ts`, `tests/p83-action-manifest-http.test.ts`, `docs/MANIFESTE_ACTIONS.md`) — **sans toucher à leurs verdicts** (tous **✅**, inchangés). Le compteur de fichiers de preuve cités passe de **187** à **190**. |
| `V-7` | **Dérive des compteurs de volume héritée des sous-lots `P8.1` / `P8.2`** — les compteurs `quality:code` et `quality:deadcode` de `docs/QUALITE.md` dataient du **2026-12-03** et n'avaient pas été re-mesurés depuis. Le sous-lot `P8.2` avait ajouté **+3** fichiers `.ts`, `P8.1` **+1** document Markdown. | **Hygiène documentaire** | **Corrigé par l'agent recette** dans `docs/QUALITE.md`, `docs/RECETTE.md` et `docs/SIGNOFF.md` (dépôt `p6-recette`) : les compteurs y sont **re-mesurés** et **datés du 2026-12-10**. Seule la ligne `README.md` (§ 222) reste à corriger par l'architecte (voir `V-4`). |
| `V-8` | **Dérive des compteurs de volume par le sous-lot `P8.4`** — les **deux** fichiers livrés par `p2-stock` (`src/server/stock/pack-breakdown-audit.ts` et `src/lib/__tests__/p84-pack-breakdown-proof.test.ts`) font progressed les compteurs : `quality:code` **607 → 609** fichiers parcourus (**574 → 576** fichiers de code), `quality:deadcode` **565 → 567** modules (**1 919 → 1 925** exports, **483 → 484** exports sans consommateur), `quality:security` **410 → 411** modules applicatifs, `quality:actions` **551 → 553** modules analysés, et le compteur de **fichiers de preuve** cités dans `docs/COUVERTURE.md` **190 → 192**. | **Hygiène documentaire** | **Corrigé par l'agent recette** dans `docs/**` (`DURCISSEMENT.md`, `COUVERTURE.md`, `RECETTE.md`, `SIGNOFF.md`, `QUALITE.md`, le présent document) le **2026-12-12**. **Reste hors dépôt** : la ligne `README.md` (§ 222) annonce encore « **565** modules, **1 919** exports » — la valeur mesurée est **567** modules et **1 925** exports ; **l'architecte s'en charge** (`README.md` est **hors dépôt**, `AGENTS.md` § 5). |

---

## 9. Ce que ce sous-lot **n'a pas** fait

- **Aucun refactor** d'un composant des autres dépôts (`p1-socle` ·
  `p2-stock` · `p3-caisse` · `p4-client` · `p5-offline`) : l'objet de ce lot
  est un **audit**, pas une correction ;
- **Aucune création de sous-lot** : `PLAN.md` est la propriété de
  l'architecte, et la création de sous-lots est **décidée par le chef de
  projet** ;
- **Aucune modification** de `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`,
  `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`,
  `README.md`, `package.json`, `prisma/**`, `locales/**`, `src/**` ;
- **Aucun verdict** de `docs/COUVERTURE.md` modifié : la passe de mise en
  cohérence documentaire du **2026-12-11** a **ajouté** l'index de cet audit
  (§ 15) et **complété** les **cellules de preuve** de `SEC-01`, `SEC-04` et
  `NFR-05` — **sans toucher à leur statut** (tous **✅**) ni au **nombre**
  d'exigences (**133**), qui restent **inchangés** ;
- **Aucun verdict** des **16 `AC`** ni des **133 exigences** n'a été modifié ;
- **Aucune dépendance** ajoutée ; **TypeScript strict** respecté ; **zéro**
  `any`, **zéro** `TODO` / `FIXME` / `placeholder` (`npm run quality:todos` →
  **0 occurrence**) ;
- **Aucun commit, aucun push**.

---

## 10. Commandes exécutées

| Commande | Résultat |
| :--- | :--- |
| `npx tsc --noEmit` | **0 erreur** |
| `npm run lint` | **0 avertissement, 0 erreur** |
| `npm run build` | **succès** — 26 routes, toutes dynamiques (`ƒ`) |
| `npx prisma validate` | **schéma valide** (`The schema at prisma/schema.prisma is valid`) |
| `npm test` | **1 423** tests verts, **0** échec — **102** fichiers passés, **39** ignorés (**141** fichiers) |
| `npm run test:quality` | **25** tests verts, **0** échec — **9** ignorés (**34** tests ; **1** fichier passé, **2** ignorés) |
| `npm run quality:todos` | **0 occurrence** |
| `npm run quality:coverage` | **0 anomalie** — 133 exigences, 128 ✅ / 5 ⚠️ / 0 ❌, **192** fichiers de preuve |
| `npm run quality:security` | **0 anomalie** — 59 Server Actions, **51** sites d'audit, **46** actions d'audit distinctes, **41** lignes d'inventaire (**41 ✅ · 0 ⚠️ · 0 ❌**), surface exposée **34 / 22 / 55** |
| `npm run quality:a11y` | **0 anomalie** — 284 cibles relevées, 280 conformes, 0 réserve |
| `npm run quality:code` | **0 anomalie** — **609** fichiers parcourus, **576** fichiers de code, 7 contrôles |
| `npm run quality:deadcode` | **0 anomalie** dans le dépôt de l'agent recette — **567** modules, **1 925** exports, code mort : 0 |
| `npm run quality:docs` | **0 anomalie** — 13 documents analysés, 26 routes servies et documentées |
| `npm run quality:actions` | **0 anomalie** — **553** modules analysés · **24** modules `"use server"` · **110** modules `"use client"` · **34** fichiers clients exposés (**36** couples) · **22** modules `"use server"` atteints · **55** actions exposées · **0** action à durcir |
| `npm run quality:all` | **0 anomalie** — les **huit** garde-fous enchaînés (`todos` → `coverage` → `security` → `a11y` → `code` → `deadcode` → `docs` → `actions`) |
| `npm run db:verify` | **137/137** (avant `npm test`, après `npm test`, et après chaque preuve HTTP rejouée) |
| `npx tsx scripts/audit-action-manifest.ts` | **0 action à durcir** — 34 clients, 22 modules, 55 actions (sortie **0**) |
| `P83_HTTP_PROOF=1 npx vitest run --config tests/vitest.config.ts tests/p83-action-manifest-http.test.ts` | **6/6** — preuve d'exécution HTTP |
| `P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts` | **28/28** (25 de `tests/quality-code.test.ts` + 3 de la preuve de recette `P6.1`) |
| Rejeu des **40** fichiers de preuve opt-in (`env $(...) npx vitest run --no-file-parallelism`) | **1 665 / 1 665** verts, **0** échec, **0** ignoré — **140** fichiers, **173,79 s** |
| `npm ls --all` | sortie **0** — **870** lignes d'arbre, **0** `invalid`, **0** `missing`, **0** `extraneous` |
| `npm audit` | **4** vulnérabilités (**2 critiques**, **1 haute**, **1 faible**) — **482** dépendances inspectées |
| Mutations contrôlées de l'audit (`M-P83-M1`, `M-P83-M2` — § 4.4) | **2/2** — **2** mutations introduites, **2** échecs constatés (sortie `1`), **2** retirées ; rejouées sur des **copies jetables** hors arbre livré |

> **Relevé de la passe de mise en cohérence documentaire — 2026-12-12** (sous-lot
> `P8.4`). Les commandes ci-dessus ont été **rejouées** le **2026-12-12**,
> après `npm run build` et **redémarrage du serveur de production**
> (`GET /login` → **200**), puis après chaque preuve HTTP rejouée pour
> `npm run db:verify` (**137/137** à chaque fois). **Aucun verdict** n'a été
> modifié par cette passe : elle **recale des compteurs** et **renchérit des
> libellés** dans `docs/**`. **Les compteurs de volume** (`quality:code`,
> `quality:deadcode`, `quality:actions`, `quality:security`) ont **progressé**
> du fait des **deux** fichiers livrés par `p8.4`, **pas** de cette passe.
>
> **Relevé de la passe de mise en cohérence documentaire — 2026-12-11.** Les
> commandes ci-dessus ont été **rejouées** le **2026-12-11**, après
> `npm run build` et **redémarrage du serveur de production** (`GET /login` →
> **200**), puis après chaque preuve HTTP rejouée pour `npm run db:verify`
> (**137/137** à chaque fois). **Aucun verdict** n'a été modifié par cette
> passe : elle **recale des compteurs** et **renchérit des libellés** dans
> `docs/**`.

---

> Les autres livrables du projet demeurent inchangés : le journal de recette
> des **16** critères (`docs/RECETTE.md`), la matrice de couverture
> (`docs/COUVERTURE.md`) et l'inventaire anti-fraude
> (`docs/DURCISSEMENT.md`) — **aucun verdict** n'a été modifié par ce lot.
