# Sous-lot `P4.2a` — **Remboursements partiels de dette client**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P4.2a` (phase 4 — Clients, dettes, dépenses & analytics)
- **Intitulé** : paiement échelonné d'une dette client, mode de paiement, intégration **tiroir + flottants**, **reçu de remboursement** (`§13.4`), traçabilité d'audit
- **Agent responsable** : `p4-client` (dépôts `src/app/(admin)/**`, `src/components/customers/**`, `src/server/customers/**`, `src/lib/customers-*.ts`)
- **Livrable CDC** : **4.4** (Remboursements partiels, statut `PARTIAL`, avec reçu de remboursement)
- **Exigences exactes** : `FCT-704` `RG-017` `CTX-04` `SEC-01` `RG-025` `RG-022` (non-régression) `RG-029` `I18N-03` `RG-018` (statut `OVERDUE` calculé)
- **Pourquoi ce sous-lot existe** : `P4.2` (initial) réunissait trois livrables distincts — remboursements partiels **+** relances WhatsApp **+** historique client. La charge était disproportionnée (l'opération touche la **caisse**) : `P4.2` est donc scindé en **`P4.2a`** (ce sous-lot), **`P4.2b`** (relance WhatsApp) et **`P4.2c`** (historique client). Précédent : `P3.8` → `P3.8a`/`P3.8b`/`P3.8c`.
- **À ne pas confondre** : le **remboursement de dette** (le client rend de l'argent à la boutique) et le **remboursement de vente** `FCT-408` (la boutique rend de l'argent au client, `P3.8c`). Deux flux, deux tiroirs, deux sens.

Texte CDC (après amendement **v2.22**, déjà appliqué par l'architecte) :

- `FCT-704` : « Remboursements échelonnés (`RG-017`) avec mode de paiement + reçu de remboursement. **Précisions d'exécution (CDC v2.22)** : … caisse **ouverte** obligatoire … modes **CASH**, **MoMo** et **Orange Money** … **référence obligatoire** pour les modes mobiles … montant **borné** par le **solde restant dû** … statut **`PARTIAL`** / **`PAID`** (`OVERDUE` **calculé**, jamais écrit) · **flottant** MoMo/OM **incrémenté** (`RG-025`) · espèces par un mouvement de caisse `PAY_IN` au **motif** nommant client et dette … action d'audit **`DEBT_PAYMENT_RECORDED`** · reçu de remboursement **`§13.4`**. »
- `RG-017` : « Les remboursements sont **partiels autorisés**. `statut = PARTIAL` tant que `paidAmount < totalAmount`. »
- `§13.4` : format du **reçu de remboursement** (42 colonnes, en-tête et pied bilingues, montant + mode + référence + **solde restant dû figé**), avec un **modèle de référence** à comparer **octet pour octet**.

## 2. Amendement **CDC v2.22** — déjà appliqué par l'architecte (aucune action schéma de ta part)

- **Schéma Prisma v2.13** : nouveau champ **`DebtPayment.remainingAfter Decimal @default(0) @db.Decimal(12, 2)`** — le **solde restant dû** est **figé** à l'écriture du remboursement (migration `20261125044151_add_debt_payment_remaining_after`, **appliquée**). Raison : sans ce champ, le solde restant dû du reçu serait **reconstitué** à l'affichage → une réimpression deviendrait **fausse** après un remboursement ultérieur (exactement le défaut supprimé par `CDC v2.18` pour le solde de fidélité).
- Le bloc Prisma `§12` du CDC est **resynchronisé verbatim** ; `scripts/verify-db.ts` passe à **136/136** (contrôle structurel « `DebtPayment.remainingAfter` présent »).
- `TEMPLATE_RECU.md` (reçu de **vente**) reste **inchangé** : la preuve **783 octets = 783 octets** de `P3.8b` doit **tenir**.

## 3. Décisions de l'architecte (`D1` → `D20`) — **impératives**

**D1 — Où vit l'opération.** Dans le **carnet `/customers`** (écran de `P4.1`), dans le **panneau des dettes** : une action « Encaisser un remboursement » sur chaque dette **non soldée**. **Aucune nouvelle route** : le dialogue est un composant de `/customers` (permission `debts`, `§16.11`).

**D2 — Le serveur fait autorité.** Le client ne transmet **jamais** de montant de dette, de solde restant ni de statut. Le serveur relit la dette **en base**, recalcule le **solde restant dû**, **borne** le montant et déduit le **statut** résultant. Aucun montant d'affichage n'est accepté comme vérité.

**D3 — Permissions.** La permission **`debts`** est exigée (§14.4 : `ADMIN`, `MANAGER` **et** `CASHIER` l'ont), **revérifiée côté serveur** ; l'auteur est résolu **depuis la session** (`NFR-03`, défense en profondeur).

**D4 — Caisse ouverte obligatoire.** L'argent du client entre dans un **tiroir identifié** : un shift **ouvert** est requis. Résolution : **shift courant de l'acteur**, à défaut **shift ouvert de la boutique** (le plus récent) — **même règle** que le remboursement de vente (`P3.8c`). Refus typé `shift-closed` si aucun shift n'est ouvert. Tu peux **importer** `getCurrentOpenShift()` depuis `src/server/cash/shifts.ts` (**lecture seule**) ou résoudre le shift toi-même.

**D5 — Modes admis.** `CASH`, `MOMO`, `ORANGE_MONEY`. **`CREDIT` est refusé** (une dette ne s'éteint pas en s'endettant) et **`SPLIT` est refusé** (un remboursement est un **mode unique** ; le CDC ne prévoit pas de fractionnement sur un remboursement de dette). Refus **typés** et **distincts**.

**D6 — Référence de transaction.** **Obligatoire** pour `MOMO` et `ORANGE_MONEY` (longueur minimale **3** caractères, caractères autorisés — **jamais** de valeur par défaut), **facultative** pour `CASH`. Validation **serveur** ; un refus typé `reference-required` / `invalid-reference`.

**D7 — Borne du montant.** `0 < montant ≤ solde restant dû` (au centime). Un **surpaiement est refusé** : il ne crée **jamais** de « trop-perçu » ni de crédit fantôme. Refus typé `amount-exceeds-balance` (et `invalid-amount` pour un montant illisible, nul ou négatif).

**D8 — Une seule transaction.** Dans **une seule** `prisma.$transaction` : la création de la `DebtPayment` (avec `remainingAfter` figé), la mise à jour de `Debt.paidAmount` **et** `Debt.status`, l'écriture du mouvement de caisse (espèces) ou l'incrément du **flottant** (mobile), et l'entrée d'audit. **0** écriture via le client Prisma global. **Rollback intégral** si une écriture échoue (prouvé par test : ni dette, ni paiement, ni mouvement, ni audit, ni flottant modifiés).

**D9 — Statut de la dette.** **`PARTIAL`** tant que `paidAmount < totalAmount`, **`PAID`** quand elle est soldée. **`OVERDUE` n'est jamais écrit** : il reste **calculé** à la lecture (`RG-018`, `P4.1`) — ne casse pas ce calcul.

**D10 — Espèces : mouvement `PAY_IN`.** L'argent en espèces entre en caisse par un mouvement `ShiftCashMovement` de type **`PAY_IN`**, dont le **motif** nomme le client et la dette (ex. « Remboursement de dette — Awa Fotso »). Ce mouvement est donc **compté** dans le montant attendu (`RG-022`) **sans modification de la formule** et **sans toucher au module caisse** (dépôt `p3-caisse` : `src/server/cash/**` est **interdit**). Le montant et le motif doivent être **acceptés par le module caisse** : **importe** `checkCashMovementInput` depuis `src/server/cash/guards.ts` (**lecture seule**) et utilise-le.

**D11 — Modes mobiles : flottants.** `MOMO` → `Shift.momoFloat` **incrémenté** ; `ORANGE_MONEY` → `Shift.orangeFloat` **incrémenté** (`RG-025`). **Aucun** mouvement de caisse espèces n'est alors créé (l'argent n'entre pas dans le tiroir) et **aucun** flottant n'est touché par un remboursement en espèces. Le remboursement **augmente** le flottant, là où la vente le diminue : le test doit le prouver.

**D12 — Audit.** Action **`DEBT_PAYMENT_RECORDED`** ajoutée à la liste blanche `CUSTOMER_AUDIT_ACTIONS` (`src/lib/customers-messages.ts`), écrite **dans la même transaction** que l'opération, `details` **en liste blanche** : dette, nom du client, montant, mode, **solde restant dû**, shift. **Jamais** de code PIN, de hash, de **référence mobile** ni de **numéro de téléphone** dans le journal (`SEC-01`) : la référence vit dans `DebtPayment.reference`, le journal d'audit reste un journal de **sécurité**. `AuditLog` **append-only** : aucun `update`/`delete`.

**D13 — Reçu de remboursement (`§13.4`).** Format **documenté** dans le CDC `§13.4`, avec un **modèle de référence** à comparer **octet pour octet** (comme `P3.8b` avec `TEMPLATE_RECU.md`) : largeur **42** (58 mm) ou **48** (80 mm), **bord droit unique**, en-tête et pied **bilingues**, **libellés** dans la langue de session, **nom du client tel que stocké** (`I18N-04`), montants en **FCFA sans décimales** avec séparateur de milliers = **espace insécable** (`RG-029`). Le **solde restant dû** imprimé est celui **figé** (`DebtPayment.remainingAfter`) — une **réimpression** est **rigoureusement identique**. Le reçu est une **donnée serveur** (relu **en base**), imprimable (**non bloquant** : l'échec d'impression n'annule pas le remboursement, `FCT-406`). **Le partage WhatsApp n'est PAS exigé ici** (il appartient à `P4.2b`, pour les relances) : n'élargis pas le périmètre. Tu peux **importer** `fitReceiptLine` et `formatReceiptAmount` depuis `src/lib/pos-receipt.ts` (**lecture seule**) pour le bornage et le format des montants ; sinon implémente un équivalent **pur** dans ton dépôt, avec le même ordre de sacrifice — et prouve-le.

**D14 — i18n (`I18N-03`).** Tout texte utilisateur via `useTranslations`/`getTranslations`. Namespaces **`customers`** (écran) et **`receipt`** (lignes du reçu) — **accord explicitement consenti** pour `receipt` (ajout de clés `receipt.debtRefund.*` uniquement, **parité stricte FR/EN**). Aucun nom de client ni de produit n'est traduit (`I18N-04`).

**D15 — Ergonomie.** Cibles **≥ 48 px**, pavé tactile, information lisible **sans la couleur**, `aria-live` sur le **solde restant dû** mis à jour, **aucun bouton désactivé** hors opération en cours (`AD-08`), aucun secret dans l'URL.

**D16 — Saisie du montant.** Pavé numérique (`inputMode="decimal"`), valeur **bornée** au solde restant dû affiché, **solde restant dû** toujours visible, et une action « **solder** » qui propose le solde restant exact (le serveur recalcule de toute façon). Le serveur reste seul maître (`D2`).

**D17 — Non-régression caisse.** Le module caisse n'est **pas** modifié : les preuves `P35` (Blind Close — **6/6**) et le Rapport Z doivent rester verts. Le nouveau mouvement `PAY_IN` **doit** être compté dans le montant attendu (c'est voulu) et apparaître dans le bloc 5 du Rapport Z avec son **motif** — le contrôle `P35` le vérifie.

**D18 — Ce que le sous-lot ne touche pas.** Le **tiroir** n'est modifié que par l'agent qui écrit le mouvement : ici, c'est toi, dans **ta** transaction. Le seuil des **30 jours**, la relance **WhatsApp** et l'**historique client** sont **`P4.2b`** et **`P4.2c`** : hors périmètre.

**D19 — Preuve HTTP opt-in.** `P42A_HTTP_PROOF=1` : la dette ouverte est **visible** dans le carnet ; l'action de remboursement s'ouvre ; le remboursement s'applique ; la vente écrite porte la remise (`PARTIAL` ou `PAID` selon le cas) ; **en base** : le `DebtPayment` existe avec `remainingAfter` **figé**, le `Debt.paidAmount` et le `Debt.status` sont à jour, le mouvement de caisse (espèces) ou le **flottant** (mobile) est **incrémenté** du montant, l'entrée d'audit existe ; le **reçu serveur** contient les lignes attendues ; un **second** remboursement porte le solde restant dû **décroissant** et figé ; un **surpaiement** est **refusé** sans écriture.

**D20 — Tests.** `src/lib/__tests__/p42a-*.test.ts` :
- **domaine** : bornage du montant, calcul du solde restant dû et du statut résultant, refus typés (montant invalide, surpaiement, mode `CREDIT`/`SPLIT`, référence manquante ou invalide, aucune caisse ouverte) ;
- **service** : transaction complète (dette + paiement + caisse/flottant + audit) · **rollback intégral** · refus de permission ⇒ **0 écriture** · statut `PARTIAL` puis `PAID` · `OVERDUE` jamais écrit · flottant incrémenté en mobile et **inchangé** en espèces · mouvement `PAY_IN` **compté** dans le montant attendu ;
- **reçu** : comparaison **octet pour octet** avec le modèle de référence du CDC `§13.4` · ligne du solde restant dû **figée** (une réimpression est identique) · bornage 42/48 ;
- **non-régression** : les tests de `P4.1` et de la phase 3 restent verts.

## 4. Dépendances livrées

`P4.1` (carnet `/customers`, panneau des dettes, `Customer.preferredLang`, `Customer.loyaltyPoints`, jauge de plafond, `OVERDUE` calculé, service de fidélité) · `P3.5` (shift, Pay-In/Out, Blind Close, Rapport Z) · `P3.8c` (remboursement de **vente** : règle de résolution du shift, type de mouvement `REFUND` — **à ne pas confondre**) · `P3.8b` (reçu ESC/POS, primitives de bornage et de format des montants) · `P1.4`/`P1.7` (rôles et permissions).

## 5. Périmètre

**Écriture autorisée** : `src/app/(admin)/**` · `src/components/customers/**` · `src/server/customers/**` · `src/lib/customers-*.ts` · `src/lib/__tests__/p42a-*.test.ts` · `locales/fr.json` et `locales/en.json` (namespaces **`customers`** et **`receipt`** uniquement).

**Interdit** : `prisma/**` · `scripts/**` · `src/server/cash/**` · `src/server/sales/**` · `src/app/(pos)/**` · `src/components/pos/**` · `src/lib/pos-*.ts` · `src/components/shell/**` · `src/middleware.ts` · `src/lib/**` hors `customers-*.ts` · documents contractuels · `PLAN.md` · `SUIVI.md` · `AGENTS.md` · `vitest.config.ts` · aucune dépendance npm nouvelle.

**Import en lecture seule explicitement consenti** : `src/server/cash/guards.ts` (`checkCashMovementInput`), `src/server/cash/shifts.ts` (`getCurrentOpenShift`), `src/lib/pos-receipt.ts` (`fitReceiptLine`, `formatReceiptAmount`). Si tu as besoin de **modifier** l'un de ces fichiers — ou tout autre dépôt d'un autre agent — : **tu t'arrêtes et tu le signales** dans ton rapport (§3). Tu ne réécris pas le dépôt d'un autre agent.

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` · `npm run quality:todos` (**0**) · `npm run db:verify` (**136/136**) · parité i18n · preuve `P42A` (opt-in) · **non-régression, une par une** : `P41` (6/6) · `P41BIS` (5/5) · `P38C` (7/7) · `P38C_PACK_SALE` (3/3) · `P38B` (5/5) · `P38A` (9/9) · `P37` (10/10) · `P36` (12/12) · `P33` (14/14) · `P34` (8/8) · `P34b` (7/7) · `P35` (6/6) · **comparaison octet pour octet** du reçu de **vente** de référence avec `TEMPLATE_RECU.md` (**783 octets**).

> **Règle de protocole (`PLAN.md` §3)** : après **tout** `npm run db:reset`, **redémarrer le serveur** de production (`npm run start`, en tâche de fond) avant de rejouer une preuve HTTP ; après un `npm run build`, **redémarrer le serveur** pour que les preuves lisent le bundle audité. Les preuves se rejouent **une par une** (elles partagent la base).

## 7. Rapport (4 parties)

1. **Traçabilité** : `FCT-704` `RG-017` `CTX-04` `SEC-01` `RG-025` `RG-022` `RG-029` `I18N-03` `RG-018` → `fichier:ligne` → implémentation, + conformité `D1`→`D20` point par point (conforme / corrigé / écart).
2. **Commandes exécutées et résultats chiffrés** (dont le déroulé des tests `D20` et la comparaison octet pour octet du reçu).
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`/`SUIVI.md`.
