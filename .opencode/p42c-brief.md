# Sous-lot `P4.2c` — **Historique complet par client**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P4.2c` (phase 4 — Clients, dettes, dépenses & analytics)
- **Intitulé** : fiche client complète — **achats**, **dettes**, **remboursements**, **points de fidélité**
- **Agent responsable** : `p4-client` (dépôts `src/app/(admin)/**`, `src/components/customers/**`, `src/server/customers/**`, `src/lib/customers-*.ts`)
- **Livrable CDC** : **4.6** (Historique complet par client)
- **Exigences exactes** : `FCT-706` `RG-029` `RG-018` `RG-019` `RG-017` `I18N-03` `I18N-04` `SEC-01` `CTX-04`
- **Texte CDC** : « **FCT-706** : Historique complet par client : achats, dettes, remboursements, points. »

### Aucun amendement CDC n'est nécessaire

La fiche vit sur une **sous-route** de `/customers` (`/customers/[id]`). Le rattachement
structurel route → permission du `§16.11` associe déjà **`/customers` → `debts`** (CDC v2.20),
et `findRoutePermission()` (`src/server/auth/permissions.ts`) couvre **toutes les sous-routes**
d'un préfixe, avec **frontière de segment** (`/customers` protège `/customers/abc`, pas
`/customersabc`). La sous-route est donc **déjà protégée** par le middleware (`FCT-105`,
`FCT-116`).

Conséquences, à respecter :

- **ne modifie pas** `src/server/auth/permissions.ts` (ni `src/middleware.ts`) ;
- **aucun** changement de schéma Prisma (reste **v2.14**) — **aucune** migration ;
- **aucun** compteur modifié (133 exigences · 36 sous-lots · 16 `AC`) ;
- la **vérification serveur** de la permission reste obligatoire (défense en profondeur) : le
  middleware n'est pas une autorisation de page.

## 2. Décisions de l'architecte (`D1` → `D18`) — **impératives**

**D1 — Une route dédiée : `/customers/[id]`.** Page **serveur**
(`src/app/(admin)/customers/[id]/page.tsx`). Le carnet `/customers` (écran de `P4.1`) porte un
lien « Historique » par client (cible 48 px, libellé traduit). Un historique long n'a pas sa
place dans une liste : une route dédiée est partageable (URL) et paginable.

**D2 — Source de vérité : lecture seule.** Tout est relu de `Customer`, `Sale`, `SaleItem`,
`Debt`, `DebtPayment`. **Jamais** de `AuditLog` comme source métier : c'est le journal de
**sécurité** (`SEC-01`), il sera consulté à part en `P4.4` (précédent `Option B` de `P2.4`).

**D3 — Ce qu'est un « achat ».** Une vente **`PAID`** seulement.
- `OPEN` (ticket suspendu) : **exclue** — cohérent avec `P3.3` (« un ticket `OPEN` n'entre dans
  aucun agrégat ») ;
- `REFUNDED` (vente remboursée) : **affichée** avec un **libellé distinct** (« remboursée »),
  mais **exclue du total des achats** — CDC v2.19 : « la vente remboursée **sort du chiffre
  d'affaires** » ;
- les deux exclusions doivent être **visibles** dans l'interface quand elles s'appliquent
  (jamais de silence trompeur).

**D4 — Les agrégats (lecture, `Decimal` uniquement).**
| Agrégat | Source |
| :--- | :--- |
| nombre de ventes `PAID` | `Sale` |
| total des achats | Σ `Sale.totalAmount` des ventes `PAID` |
| total **remboursé au client** | Σ `Sale.totalAmount` des ventes `REFUNDED` |
| **encours** | dettes non soldées — **réutiliser** `computeCustomerOutstandingCents` (`src/lib/customers-debts.ts`) |
| total remboursé **par le client** | Σ `DebtPayment.amount` |
| points gagnés / convertis | Σ `Sale.loyaltyPointsEarned` / Σ `Sale.loyaltyPointsRedeemed` |
| solde de fidélité courant | `Customer.loyaltyPoints` |

**D5 — Le détail d'un achat.** Numéro de reçu (`invoiceNo`), **date de vente `soldAt`** (jamais
`createdAt`, qui porte la date de suspension — CDC v2.11), articles (nom **tel que stocké**,
`I18N-04` ; quantité localisée, `RG-014` ; `unitPrice` ; remise de ligne `discount` ; total de
ligne `totalPrice`), remise du ticket (`discountAmount`), total (`totalAmount`), mode de
paiement, **caissier** (`Sale.cashierId` → `User.name`), badge « Prix gros » si
`SaleItem.isWholesale`, badge « Prix détail sur dérogation » si `SaleItem.detailPriceAuthorized`
(CDC v2.10, v2.13), points gagnés et points convertis de la vente.

**D6 — Le détail d'une dette.** Montant total, montant payé, **solde restant dû**, échéance
(`dueDate`), statut **calculé** (`PENDING` / `PARTIAL` / `PAID` / `OVERDUE` — `OVERDUE` est
**calculé**, jamais écrit, `RG-018`), badge d'**urgence** (> 30 j — **réutiliser**
`isUrgentDebt` / `DEBT_URGENT_DAYS`), et la liste de ses **remboursements** : chaque
`DebtPayment` (montant, mode, référence, date, **caissier** via `DebtPayment.userId` →
`User.name`, solde restant dû **figé** `remainingAfter` — CDC v2.22).

**D7 — Le lien vente ↔ dette.** `Debt.saleId` est unique : quand il est renseigné, la dette
affiche le **numéro de reçu** de la vente qui l'a ouverte.

**D8 — Les points sont *figés*, jamais reconstitués.** Les points d'une vente se lisent sur
`Sale.loyaltyPointsEarned`, `Sale.loyaltyPointsRedeemed` et `Sale.loyaltyPointsBalanceAfter`
(CDC v2.18, v2.21). **Ne recalcule rien** : la règle de fidélité vit dans
`src/lib/customers-loyalty.ts` — **la lire**, ne pas la réécrire.

**D9 — Pagination serveur.** Ventes **et** dettes paginées (20 par page), état porté par l'URL
(`?page=`), tri : ventes par date de vente **desc** (récentes d'abord), dettes par échéance puis
création. Aucune liste non bornée (`NFR-01`).

**D10 — Aucune Server Action.** La consultation est **pure** : la page serveur lit et rend.
**0 écriture**, **0** entrée d'audit, **0** log — même discipline que `listDebtReminders`
(`P4.2b`).

**D11 — Accès.** Permission `debts` revérifiée **côté serveur** dans la page (défense en
profondeur). Client **inexistant** → page « client introuvable » (404), **pas** une page vide
ni une erreur brute. Le profil `CASHIER` porte `debts` au titre de la matrice `§14.4`
(« Dettes clients et relance ») : il **peut** consulter l'historique.

**D12 — Ergonomie.** Cibles **≥ 48 px** ; information lisible **sans la couleur** (le statut est
porté par un **libellé**, jamais par une seule teinte) ; i18n dans le namespace **`customers`**
(parité stricte FR/EN) ; tout texte utilisateur via `useTranslations` / `getTranslations` (règle
ESLint `kwame/no-untranslated-user-text`).

**D13 — Montants.** `Decimal` exclusivement, `formatFCFA()` (FCFA sans décimales, séparateur de
milliers **insécable**, `RG-029`). **Jamais** de `Float` pour un montant ; les quantités, elles,
sont en `Float` dans le schéma (`SaleItem.quantity`) → format localisé (`RG-014`).

**D14 — Pas de réimpression de pièce comptable.** Le reçu de vente (`§13.1`) et le reçu de
remboursement (`§13.4`) restent des fonctions de `P3.8b` / `P4.2a`. L'historique affiche les
**données** ; il ne réédite pas de reçu.

**D15 — Pas de lien vers le journal d'audit.** Il appartient à `P4.4` (`FCT-805`, `SEC-04`).

**D16 — Un seul client par écran.** La fiche est celle d'**un** client ; les agrégats ne
mélangent jamais deux clients.

**D17 — Tests** (`src/lib/__tests__/p42c-*.test.ts`) :
- **domaine** : formatage des montants (espace insécable), des dates (FR/EN), des quantités ·
  agrégats sur un jeu mixte `PAID` / `REFUNDED` / `OPEN` · statut de dette **calculé** ·
  déclencheur d'urgence (0 / 30 / 31 j) · exclusion des tickets `OPEN` · bornes de pagination ;
- **service** : la fiche complète (ventes, dettes, remboursements, points) · **0 écriture** (le
  nombre de lignes de chaque table est **inchangé** après l'appel) · **0** entrée d'audit
  créée · client inexistant → refus typé · pagination (page 1, page 2, page hors borne) ;
- **preuve HTTP opt-in** `P42C_HTTP_PROOF=1` : `/customers/<id>` → **200** pour un profil
  portant `debts` ; **403** (ou redirection) pour un profil sans la permission ; client
  inexistant → « introuvable » ; le lien « Historique » est présent dans le carnet ; le **ticket
  suspendu n'apparaît pas** ; les agrégats affichés correspondent au **calcul manuel** (la
  preuve énonce le calcul attendu et le compare à l'affichage).

**D18 — Rapport en 4 parties** (voir §6).

## 3. Dépendances livrées

`P4.1` (carnet `/customers`, panneau des dettes, règles `RG-018` : `computeDebtDaysLate`,
`isUrgentDebt`, `DEBT_URGENT_DAYS`, `computeCustomerOutstandingCents`, `computeDebtLevel`) ·
`P4.1 bis` (points **figés** sur la vente : `loyaltyPointsEarned`, `loyaltyPointsRedeemed`,
`loyaltyPointsBalanceAfter`) · `P4.2a` (remboursements de dette, `DebtPayment` complet avec
`remainingAfter` et `userId`) · `P4.2b` (lecture seule côté serveur, composition au rendu) ·
`P1.3` (i18n) · `P1.4`/`P1.7` (rôles et permissions).

## 4. Périmètre

**Écriture autorisée** : `src/app/(admin)/**` · `src/components/customers/**` ·
`src/server/customers/**` · `src/lib/customers-*.ts` ·
`src/lib/__tests__/p42c-*.test.ts` · `locales/fr.json` et `locales/en.json` (namespace
**`customers`** uniquement).

**Interdit** : `prisma/**` · `scripts/**` · `src/server/cash/**` · `src/server/sales/**` ·
`src/app/(pos)/**` · `src/components/pos/**` · `src/lib/pos-*.ts` ·
`src/components/shell/**` · `src/middleware.ts` · `src/server/auth/**` ·
`src/lib/**` hors `customers-*.ts` · documents contractuels (`CAHIER_DES_CHARGES.md`,
`CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`) · `PLAN.md` · `SUIVI.md` ·
`AGENTS.md` · `vitest.config.ts` · aucune dépendance npm nouvelle.

**Import en lecture seule explicitement consenti** : `src/lib/settings-phone.ts`,
`src/lib/format.ts`, `src/lib/customers-debts.ts`, `src/lib/customers-loyalty.ts`,
`src/lib/customers-types.ts`, `src/lib/customers-debt-refund.ts`, `src/server/cash/shifts.ts`
(pour `getCurrentOpenShift` si nécessaire — en lecture seule).

Si tu dois **modifier** un fichier d'un autre dépôt : **tu t'arrêtes et tu le signales** dans ton
rapport (§6, partie 3).

## 5. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0 occurrence**) · `npm run db:verify` (**137/137** — inchangé : aucun
schéma modifié) · parité i18n (strictement FR = EN) · preuve `P42C` (opt-in) ·
**non-régression, une par une** : `P42B` (6/6) · `P42A` (5/5) · `P41` (6/6) · `P41BIS` (5/5) ·
`P38C` (7/7) · `P38B` (5/5) · `P38A` (9/9) · `P37` (10/10) · `P36` (12/12) · `P33` (14/14) ·
`P34` (8/8) · `P34b` (7/7) · `P35` (6/6) · **comparaison octet pour octet** du reçu de **vente**
avec `TEMPLATE_RECU.md` (**783 octets**) et du reçu de **remboursement** avec le modèle `§13.4`
du CDC.

> **Protocole (`PLAN.md` §3)** : après un `npm run build`, **redémarrer le serveur** de
> production (`npm run start`, en tâche de fond) avant de rejouer une preuve HTTP ; après **tout**
> `npm run db:reset`, **redémarrer le serveur** ; les preuves se rejouent **une par une** (elles
> partagent la base). **Attention** : le processus `next-server` **fils** survit à l'arrêt du
> processus `next start` parent — arrêter **les deux**, puis attendre que le serveur réponde en
> HTTP avant de rejouer une preuve (sinon la preuve porte sur un serveur périmé).

## 6. Rapport (4 parties)

1. **Traçabilité** : `FCT-706` `RG-029` `RG-018` `RG-019` `RG-017` `I18N-03` `I18N-04` `SEC-01`
   `CTX-04` → `fichier:ligne` → implémentation, + conformité `D1`→`D18` point par point
   (conforme / corrigé / écart).
2. **Commandes exécutées et résultats chiffrés** (dont le déroulé des tests `D17`).
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`.
