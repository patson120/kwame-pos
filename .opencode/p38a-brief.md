# Sous-lot `P3.8a` — Validation « Cha-Ching » + **transaction unique** + client optionnel

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P3.8a` (1ᵉʳ des 3 sous-lots issus de `P3.8`, scindé par l'architecte — `SUIVI.md` #73)
- **Intitulé** : Validation « Cha-Ching » + **transaction unique** (vente + stock + paiement + dette + fidélité) + client optionnel
- **Livrables CDC** : §3.19 (volet validation), §3.21
- **Exigences exactes** : `FCT-406` (volet validation), `FCT-310`, `RG-001`, `RG-020`, `RG-025`, `RG-026`, `I18N-03` (volet vente), `NFR-03`, `SEC-01`
- **Dépendances livrées** : `P3.7` (commit `d9aad46` — plan de paiement, crédit, split) · `P3.6` (`1e73766` — modale d'encaissement, PAYER) · `P3.5` (`6789888` — shift ouvert, Blind Close, Rapport Z) · `P3.4`/`P3.4 bis` (PIN Manager) · `P3.3` (`b7664a0` — tickets suspendus) · `P2.2`/`P2.3` (décomposition, FEFO — moteur de stock)

Texte CDC :
- `FCT-406` : « Validation → son "Cha-Ching" + animation 3D de succès (pièce/confettis) + génération du reçu. »
- `FCT-310` : « Association optionnelle d'un client (recherche par nom/téléphone) → affichage de ses points fidélité et de son encours. »
- `RG-001` : vente + stock + paiement dans **une seule transaction**.
- `RG-020` : aucune vente sans shift ouvert.
- `RG-025` : espèces et flottants MoMo/OM suivis séparément.
- `RG-026` : coût unitaire **figé** à la vente.
- `SEC-01` : actions sensibles tracées dans `AuditLog` (append-only).

## 2. Périmètre fonctionnel (arbitrages de l'architecte — à respecter)

**A1 — Une seule transaction, tout ou rien.** `prisma.$transaction` (isolation `Serializable`,
reprise sur `P2034`) contenant **toutes** les écritures de la vente : `Sale` (statut `PAID`,
`invoiceNo` `REC-…`, `soldAt`, `paymentMethod`, `amountTendered`, `changeGiven`,
`customerId?`, `loyaltyPointsEarned`, `subTotal`, `discountAmount`, `totalAmount`) · `SaleItem[]`
(prix, coût, note, `isWholesale`, `detailPriceAuthorized` **figés**) · `PaymentDetail[]` (un
par mode) · `StockMovement[]` (`SALE_OUT`, avec lots **FEFO** et décomposition carton → détail)
· `Debt` (si part créditée > 0) · `Customer.loyaltyPoints` (incrément) · `Shift.momoFloat` /
`Shift.orangeFloat` (incrément par mode mobile) · `AuditLog` (action `SALE_VALIDATED`).
**Aucune** écriture hors transaction. Un échec **annule tout** (rollback intégral, prouvé par test).

**A2 — Le total est recalculé côté serveur.** Le client ne transmet **jamais** de montant : le
serveur relit le catalogue (`priceTicketLine` / `pricePlanLines`), recalcule le sous-total,
applique la remise de ticket et les remises de ligne **déjà figées** (elles viennent du ticket
suspendu), et compare au total attendu. Un total erroné transmis par le client **ne peut pas**
faire passer une vente.

**A3 — Numéro de reçu.** `Sale.invoiceNo` passe de `SUSP-YYYYMMDD-XXXX` à
`REC-YYYYMMDD-XXXX` **au moment de la vente** (CDC v2.11 : « le ticket reprend un **nouveau**
numéro de reçu au moment de la vente »). Le rang `REC-` est allocated **dans la transaction**
(rang max du jour + 1, avec le journal d'audit en filet de sécurité, comme `allocateInvoiceNo`
de `P3.3`), et la **séquence des reçus reste contiguë** (un rang n'est jamais relâché).
Reprise sur conflit d'unicité `P2002` bornée, **transaction neuve** à chaque reprise
(leçon de `P2.4`, `SUIVI.md` #39). Le numéro `SUSP-` d'origine **reste dans le journal
d'audit** → il n'est **jamais** réattribué.

**A4 — `Sale.soldAt`** est renseigné à la validation (CDC v2.11) : c'est lui qui porte la date
du reçu, pas `createdAt`.

**A5 — `Sale.paymentMethod`.** `SPLIT` si le plan comporte **plusieurs modes distincts**,
sinon le mode **unique** du plan. Le détail par mode reste dans `PaymentDetail[]`.
`amountTendered` = **espèces reçues** ; `changeGiven` = espèces − part espèces.

**A6 — Dette de crédit.** Si le plan comporte une part créditée : une `Debt` est ouverte
(`customerId`, `saleId`, `totalAmount` = part créditée, `paidAmount` = 0, `dueDate` = échéance
du plan, `status = PENDING`) **dans la même transaction**. Le crédit ne rapporte **rien** au
tiroir ni aux flottants (`RG-019`).

**A7 — Fidélité.** `loyaltyPointsEarned = floor(totalAmount / ShopSettings.loyaltyPointValue)`
(1 000 FCFA = 1 point par défaut, `FCT-702`), et `Customer.loyaltyPoints` est incrémenté du
même montant dans la transaction. La **conversion en remise** de points (`FCT-702`) reste
`P4.1` : `P3.8a` **n'ouvre pas** de remise de fidélité.

**A8 — Client optionnel (`FCT-310`).** La recherche client **existe déjà** (`P3.7` :
`searchPosCustomersAction` / `searchPosCustomers`) : elle est **étendue** pour exposer
`loyaltyPoints` en plus de l'encours et du plafond. L'interface affiche, au moment du choix,
les **points de fidélité** et l'**encours** du client. Le client est **optionnel** : une vente
sans client reste valide. Le `customerId` retenu est **figé** dans la vente ; le serveur le
re-resout.

**A9 — « Cha-Ching » et animation (`FCT-406`).** Retour sensoriel de **succès** : **1 impulsion
de 50 ms** (`UI-05`, déjà livré en `P3.1` — ne pas en créer une seconde implémentation),
son **synthétisé** Web Audio (aucun fichier audio, aucune dépendance), et animation de succès
**CSS 3D** (pièce / confettis) : **`CTX-08` interdit Three.js / WebGL** → **aucune** dépendance
3D, **aucune** bibliothèque d'animation. L'animation est **non bloquante** et respecte
`prefers-reduced-motion`.

**A10 — L'impression est hors périmètre de `P3.8a`.** La **génération du reçu** (texte 42
colonnes + flux ESC/POS) est `P3.8b`. `P3.8a` livre l'**écran de validation** (« Cha-Ching » +
récapitulatif de la vente encaissée) ; l'aperçu du reçu est produit par `P3.8b`.
**Ne pas implémenter de format de reçu dans `P3.8a`** (pas de code mort).

**A11 — Refus explicites, jamais de bouton désactivé** (`AD-08`). Refus **typés** et traduits :
`shift-closed` (aucun shift ouvert — `RG-020`) · `payment-incomplete` · `credit-limit-exceeded`
· `credit-customer-required` · `stock-unavailable` (stock insuffisant au moment de la vente) ·
`sale-conflict` (reprise concurrente).

**A12 — `AuditLog`.** Action `SALE_VALIDATED` (domaine `SALE_*`), `details` en **liste
blanche** : `{ saleId, invoiceNo, total, paymentMethods, credit, customerId, loyaltyPointsEarned,
lineCount }` — **jamais** de PIN, de hash, de référence mobile ni de donnée sensible.
Écrite dans la **même transaction** que la vente. `AuditLog` reste **append-only** : **aucun**
`update` / `delete` / `deleteMany` / `upsert` sur ce modèle.

**A13 — Périmètre de la relecture du stock.** La transaction **revalide** le stock (arbitrage
`P3.2` ⑨) via le moteur de `P2.2` (`ensureAvailableStock`) et l'allocation **FEFO** de `P2.3`
(`allocateFefoBatches`) : coût unitaire **figé** (`RG-026`), décomposition carton → détail
automatique, mouvements signés. Une ligne dont le stock a disparu entre-temps → refus
`stock-unavailable` : **rien** n'est écrit.

**A14 — Périmètre `P3.8b` / `P3.8c` explicitement exclus.** `P3.8b` : format du reçu,
ESC/POS, WhatsApp. `P3.8c` : remboursement (`REFUNDED`), `MovementType.SALE_CANCEL`,
portée PIN `REFUND`. `P3.8a` ne les anticipe **pas** (zéro code mort).

## 3. Périmètre de fichiers

**Écriture autorisée** : `src/app/(pos)/**` · `src/components/pos/**` · `src/server/sales/**` ·
`src/server/cash/**` · `src/lib/pos-*.ts` · `src/lib/__tests__/p38a-*.test.ts` ·
`locales/fr.json` et `locales/en.json` (**namespace `pos` uniquement**, parité stricte FR/EN).

**Interdit** : `prisma/**` · `scripts/**` · `src/lib/**` hors `pos-*` · `src/server/auth/**` ·
`src/server/users/**` · `src/server/{stock,purchase,customers,analytics}/**` ·
`src/components/shell/**` · autres groupes de routes · `public/**` · `src/middleware.ts` ·
documents contractuels · `PLAN.md` · `SUIVI.md`.

**Schéma fourni** : `MovementType.SALE_CANCEL` existe déjà (CDC v2.16, schéma Prisma v2.10,
migration appliquée) — **n'y touche pas**, il est destiné à `P3.8c`.

## 4. Travail attendu

1. **Domaine** (`src/lib/pos-sale.ts` et/ou `src/lib/pos-payment.ts`) : calcul du total
   serveur, points de fidélité, méthode de paiement effective (`SPLIT` ou mode unique),
   validation d'un plan de vente — fonctions **pures**.
2. **Service** (`src/server/sales/sale-service.ts` ou équivalent) : la **transaction unique**,
   l'allocation du numéro `REC-`, la révalidation FEFO du stock, l'ouverture de la dette, les
   flottants, la fidélité, l'`AuditLog`.
3. **Interface** (`src/components/pos/*`) : dans la modale d'encaissement (`P3.6`), le bouton de
   **validation** (24 h de contexte : le caissier valide), l'**écran de succès** « Cha-Ching »
   (son + animation CSS 3D + récapitulatif : articles, total, modes de paiement, monnaie,
   points de fidélité), la **sélection optionnelle du client** (points + encours affichés).
4. **Tests** : `src/lib/__tests__/p38a-*.test.ts` — domaine (total recalculé, fidélité, `SPLIT`),
   service (transaction unique, rollback, dette, flottants, audit, revalidation du stock) et
   **preuve HTTP opt-in** (`P38A_HTTP_PROOF=1`, `P38A_HTTP_BASE`, sur le modèle de `p37`).
   La preuve doit couvrir : vente simple **cash** encaissée · **split** cash + MoMo (float MoMo
   incrémenté, espèces du tiroir **non** augmentées par la part MoMo) · **credit** (dette
   ouverte, dette **absente** de la trésorerie) · **client optionnel** absent puis présent
   (points de fidélité incrémentés) · **remise de ticket** et **prix de gros** persistés ·
   **numéro `REC-`** et `soldAt` renseignés · **rollback intégral** sur stock insuffisant
   (**0** `Sale`, **0** `PaymentDetail`, **0** `Debt`, **0** `StockMovement`).

## 5. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0**) · `npm run db:reset` puis `npm run db:verify` (**130/130**) ·
parité i18n · preuves HTTP `P38A` et non-régression `P37` (10/10), `P36` (12/12), `P33` (14/14),
`P34` (8/8), `P34b` (7/7) — rejouées **une par une**, chacune **après avoir redémarré le
serveur** si un `npm run db:reset` a été fait (règle `PLAN.md` §3 : le reset invalide le plan
cache PostgreSQL du serveur vivant).

## 6. Rapport (4 parties)

1. **Traçabilité** : `FCT-406` (volet validation), `FCT-310`, `RG-001`, `RG-020`, `RG-025`,
   `RG-026`, `I18N-03`, `NFR-03`, `SEC-01` → `fichier:ligne` → implémentation (+ `A1`→`A14`).
2. **Commandes exécutées et résultats** chiffres.
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** et pourquoi (attendu : `P3.8b` — reçu ESC/POS + WhatsApp ; `P3.8c` —
   remboursement ; `P4.1` — CRUD client, carnet de dettes, conversion des points en remise).

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`/`SUIVI.md`.
