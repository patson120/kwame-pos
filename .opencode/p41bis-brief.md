# Sous-lot `P4.1 bis` — **Conversion des points de fidélité en remise, à la caisse**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P4.1 bis` (phase 4 — Clients, dettes, dépenses & analytics)
- **Intitulé** : bouton de conversion des points en remise dans la modale d'encaissement + branchement de `redeemLoyaltyPointsInTransaction` dans la **transaction unique** de la vente + action d'audit dédiée
- **Agent responsable** : `p3-caisse` (dépôts `src/app/(pos)/**`, `src/components/pos/**`, `src/server/sales/**`, `src/lib/pos-*.ts`)
- **Livrable CDC** : **4.2** (Fidélité paramétrable + conversion en remise) — complète `FCT-702`
- **Exigences exactes** : `FCT-702` `FCT-407` `FCT-408` `RG-001` `RG-009` `RG-019` `NFR-03` `I18N-03` `SEC-01`
- **Pourquoi ce sous-lot existe** : `P4.1` a livré la **règle** (domaine pur), le **paramétrage** (valeur du point) et le **service** `redeemLoyaltyPointsInTransaction`, mais **pas** la conversion **à la caisse** — `FCT-702` (« conversion en remise **à la caisse** ») et le livrable 4.2 (« + conversion en remise ») ne seraient donc livrés que **partiellement**.

Texte CDC (après amendement **v2.21**, déjà appliqué par l'architecte) :

- `FCT-702` : « **Fidélité** : règle paramétrable (défaut : 1 000 FCFA = 1 point) ; **conversion en remise à la caisse**. La conversion s'applique au **ticket en cours** (client identifié) : elle **réduit le total à payer** et constitue une **remise** (`Sale.discountAmount`) ; elle est **bornée** par le total du ticket **et** par le solde de points du client ; elle est **tracée** (`AuditLog`, action `LOYALTY_CONVERSION_APPLIED`) mais **exemptée** de la validation PIN Manager (`RG-009`) — les points sont un avantage **déjà acquis** par le client, non une remise commerciale discrétionnaire ; la **fidélité se gagne sur la valeur réglée** (espèces + modes mobiles + points convertis, **crédit exclu** — `RG-019`) ; les points consommés sont **figés** à la vente (`Sale.loyaltyPointsRedeemed`, CDC v2.21). »
- `FCT-408` : le remboursement restitue les points **gagnés** « **ainsi que les points consommés** par une conversion de fidélité (`Sale.loyaltyPointsRedeemed`, CDC v2.21) ».

## 2. Amendement **CDC v2.21** — déjà appliqué par l'architecte (aucune action schema de ta part)

- **Schéma Prisma v2.12** : `Sale.loyaltyPointsRedeemed Int @default(0)` — points **consommés**, **figés** à la validation (migration `20261124162353_add_sale_loyalty_points_redeemed`, **appliquée**).
- `Sale.loyaltyPointsBalanceAfter` devient le solde du client **après** gain **et** débit (et n'est plus nul dès qu'une conversion a eu lieu).
- `Sale.discountAmount` **inclut** le montant de la conversion (une conversion **est** une remise).
- Reçu `§13.1` : **ligne conditionnelle** « Dont fidélité : -2 points (-2 000 FCFA) », imprimée **entre la ligne `Remise` et la ligne `TOTAL`**, **seulement** si `Sale.loyaltyPointsRedeemed > 0`. Elle **détaille** la ligne `Remise` (elle n'est pas soustraite une seconde fois).
- `TEMPLATE_RECU.md` est **inchangé** (son scénario ne comporte aucune conversion) : la preuve **783 octets = 783 octets** de `P3.8b` doit **tenir**.
- `scripts/verify-db.ts` : **135/135** (3 contrôles « CDC v2.21 » ajoutés).

## 3. Décisions de l'architecte (`D1` → `D15`) — **impératives**

**D1 — Où vit le bouton.** Dans la **modale d'encaissement** de `/pos` (celle de `P3.6`/`P3.7`), dans la section où le **client** est selected (`FCT-310`, recherche nom/téléphone, points + encours + plafond affichés). L'entrée de conversion **n'est affichée que** si : un client est sélectionné **et** son solde de points est **> 0** **et** la valeur du point en vigueur est **> 0**. Aucun bouton désactivé hors opération en cours (`AD-08`) : ce qui n'est pas applicable n'est **pas rendu**.

**D2 — Le serveur fait autorité.** Le client ne transmet **jamais** de montant de remise. La conversion est **recalculée côté serveur**, dans la transaction, à partir de : le catalogue (total de la vente), `Customer.loyaltyPoints` (relu en base) et `ShopSettings.loyaltyPointValue` (**lu avec le `tx` de la vente**, pas avec le client global). Le serveur fait foi sur le nombre de points, sur la valeur du point et sur le montant de la remise.

**D3 — Bornes et arrondis.** La remise **ne peut pas dépasser le total du ticket** ; les points consommés **ne peuvent pas dépasser le solde** du client. Si le caissier demande plus de points que le total ne peut en absorber, le serveur **accorde le maximum possible** et **rapporte le nombre de points effectivement consommés** (aucun point perdu, aucun centime : la remise est un **multiple exact** de la valeur du point). Refus **typés** : pas de client, solde nul, solde insuffisant, valeur du point nulle.

**D4 — Pas de PIN Manager, mais tracé.** La conversion est **exemptée** de la validation PIN Manager de `RG-009` : les points sont un avantage **déjà acquis** par le client (il les a gagnés sur ses ventes précédentes), non une remise commerciale discrétionnaire. En revanche elle est **tracée** : action d'audit dédiée **`LOYALTY_CONVERSION_APPLIED`**, ajoutée à la liste blanche du module vente (`SALE_AUDIT_ACTIONS`, `src/lib/pos-sale.ts` — dépôt `p3-caisse`), écrite dans la **même transaction** que la vente, `details` en **liste blanche** (jamais de secret, jamais de référence mobile).

**D5 — Une seule transaction (`RG-001`).** Dans la **transaction unique** de la vente (`P3.8a`) : le débit de `Customer.loyaltyPoints`, l'augmentation de `Sale.discountAmount`, l'écriture de `Sale.loyaltyPointsRedeemed`, l'écriture de `Sale.loyaltyPointsBalanceAfter` (**solde final**) et l'entrée d'audit. **0** écriture via le client Prisma global. Le service `redeemLoyaltyPointsInTransaction(tx, { customerId, points, pointValue, capabilities })` — livré par `P4.1` — est appelé **avec le `tx` de la vente** ; c'est le **seul** point d'entrée autorisé (le chemin autonome a été supprimé en `P4.1`, Correctif `C1`).

**D6 — Interaction avec le plan de paiement.** La conversion **réduit le total à payer** : le plan de paiement doit donc couvrir le **total réduit**. Le serveur recalcule déjà le total à partir du catalogue (`P3.6`/`P3.7`) : tu appliques la remise **avant** la validation du plan et le serveur **recalcule** l'ensemble (total, part crédit, contrôle de plafond). Aucun montant transmis par le client n'est accepté.

**D7 — Fidélité gagnée sur la valeur réglée.** La règle arbitrée en `P3.8a` (« la fidélité ne se gagne que sur l'argent encaissé ») est **étendue** : les points se gagnent sur la **valeur réglée** = argent encaissé (espèces + MoMo + OM, montants **nets**, monnaie déduite) **+ points convertis**. Le **crédit** reste **exclu** (`RG-019`) : une vente 100 % créditée vaut toujours **0** point. Sans cette extension, un client qui convertit ses points **perdrait** des points sur la même vente (effet pervers : convertir réduirait la fidélité gagnée). ⚠️ `computeLoyaltyPointsEarned` (domaine) et le service de vente doivent être adaptés ; l'invariant « points portés = points réellement crédités » (client **sans** client ⇒ 0 point) est **inchangé**.

**D8 — Crédit.** La part créditée est calculée sur le **total réduit** ; le contrôle de plafond `RG-015` (`encours + montant crédité > creditLimit`) s'applique donc au montant crédité **après** conversion — la logique existante est **inchangée**, elle est simplement recalculée sur le nouveau total.

**D9 — Reçu.** La ligne conditionnelle « Dont fidélité : -2 points (-2 000 FCFA) » est imprimée **entre la ligne `Remise` et la ligne `TOTAL`**, **seulement** si `Sale.loyaltyPointsRedeemed > 0` ; elle **détaille** la ligne `Remise` (elle n'est **pas** soustraite une seconde fois). La ligne « Points fidélité » utilise le solde **figé** (`Sale.loyaltyPointsBalanceAfter`), qui est désormais le solde **après** débit. Libellés **résolus côté serveur** (`getTranslations`, namespace `receipt`) comme le reste du reçu (`P3.8b`). ⚠️ **La comparaison octet pour octet avec `TEMPLATE_RECU.md` (783 octets) doit rester exacte** : le scénario de référence ne comporte aucune conversion.

**D10 — Ticket suspendu (`OPEN`).** La conversion est appliquée **à la validation**, **pas** à la suspension : les points sont débités **uniquement** dans la transaction de vente. Un ticket suspendu **ne porte pas** de conversion ; à la reprise, le client **est** conservé (`RG-013`) et le caissier **réapplique** la conversion si le client a encore des points. Si le solde a été consommé entre-temps, le serveur **refuse** proprement (refus typé, la vente se poursuit sans conversion). Aucune écriture de points à la suspension.

**D11 — Remboursement (`FCT-408`, `P3.8c`).** Le remboursement restitue au client les points **gagnés** (déjà fait) **et** les points **consommés** (`Sale.loyaltyPointsRedeemed`) — sinon le client perdrait des points lors d'un remboursement. La restitution est **exacte** (les points consommés rendus, pas davantage) et le **solde final** est cohérent.

**D12 — Écritures.** Uniquement via Server Actions / API routes (`NFR-03`) ; l'auteur est résolu **depuis la session** ; les permissions sont revérifiées **côté serveur** (défense en profondeur) : la conversion exige `checkout` **et** `discounts` (comme `redeemLoyaltyPointsInTransaction` l'exige). Aucun montant en `Float` (`Decimal`) ; la remise est un multiple exact de la valeur du point.

**D13 — i18n (`I18N-03`).** Tout texte utilisateur via `useTranslations`/`getTranslations`. Namespaces **`pos`** (modale) et **`receipt`** (nouvelle ligne du reçu) — FR/EN **strictement symétriques**. Aucun nom de client ni de produit n'est traduit (`I18N-04`).

**D14 — Ergonomie.** Cibles **≥ 48 px**, pavé tactile, information lisible **sans la couleur**, `aria-live` sur le total recalculé, aucun bouton désactivé hors opération en cours (`AD-08`), aucun secret dans l'URL.

**D15 — Tests et preuve.**
- `src/lib/__tests__/p41bis-*.test.ts` : **domaine** (calcul de la remise, bornes, arrondi au multiple exact, refus : pas de client / solde nul / solde insuffisant / valeur du point nulle ; fidélité gagnée sur la valeur réglée — cas argent seul, points convertis seuls, crédit seul, mixte) · **service** (transaction : débit, remise, `loyaltyPointsRedeemed`, solde figé final, action d'audit ; **rollback intégral** si l'écriture échoue ; refus sans permission ⇒ **0** écriture) · **reçu** (ligne conditionnelle présente/absente ; **comparaison octet pour octet** avec `TEMPLATE_RECU.md` **inchangée**) · **remboursement** (points consommés restitués) · **suspension** (aucun débit de points à la suspension).
- Preuve HTTP opt-in `P41BIS_HTTP_PROOF=1` : la modale affiche l'entrée pour un client ayant des points et **pas** pour un client sans points ; la conversion s'applique ; la vente est enregistrée avec la remise et les points débités ; le reçu serveur contient la ligne conditionnelle ; la preuve vérifie en base le **nombre exact** de points débités et le solde final.

## 4. Dépendances livrées

`P4.1` (service `redeemLoyaltyPointsInTransaction`, `Customer.preferredLang`, écran `/customers`) · `P3.8a` (transaction unique vente + stock + paiement + dette + fidélité) · `P3.8b` (reçu ESC/POS 42 colonnes, service de reçu) · `P3.8c` (remboursement `REFUNDED`, restauration des points) · `P3.6`/`P3.7` (modale d'encaissement, plan de paiement, crédit) · `P3.4` (PIN Manager et son vocabulaire d'actions d'audit) · `P1.4`/`P1.7` (rôles et permissions).

## 5. Périmètre

**Écriture autorisée** : `src/app/(pos)/**` · `src/components/pos/**` · `src/server/sales/**` · `src/lib/pos-*.ts` · `src/lib/__tests__/p41bis-*.test.ts` · `locales/fr.json` et `locales/en.json` (namespaces **`pos`** et **`receipt`** uniquement).

**Interdit** : `prisma/**` · `scripts/**` · `src/app/(admin)/**` · `src/components/customers/**` · `src/components/settings/**` · `src/server/customers/**` · `src/server/settings/**` · `src/server/stock/**` · `src/server/purchase/**` · `src/server/analytics/**` · `src/lib/**` hors `pos-*.ts` · `src/components/shell/**` · `src/middleware.ts` · documents contractuels · `PLAN.md` · `SUIVI.md` · `vitest.config.ts` · aucune dépendance npm nouvelle.

**Accord explicitement consenti par l'architecte** (lecture seule, aucune modification) : tu **importes** `redeemLoyaltyPointsInTransaction` depuis `src/server/customers/loyalty.ts` (dépôt `p4-client`). Si tu as besoin de **modifier** ce fichier, ou `src/server/settings/service.ts`, ou `src/lib/customers-*.ts` : **tu t'arrêtes et tu le signales** dans ton rapport — tu ne réécris pas le dépôt d'un autre agent.

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` · `npm run quality:todos` (**0**) · `npm run db:verify` (**135/135**) · parité i18n · preuve `P41BIS` (opt-in) · **non-régression phase 3, une par une** : `P38C` (7/7), `P38C_PACK_SALE` (3/3), `P38B` (5/5), `P38A` (9/9), `P37` (10/10), `P36` (12/12), `P33` (14/14), `P34` (8/8), `P34b` (7/7), `P35` (6/6) · **comparaison octet pour octet** du reçu de référence avec `TEMPLATE_RECU.md` (**783 octets**).

> **Règle de protocole (`PLAN.md` §3)** : après **tout** `npm run db:reset`, **redémarrer le serveur** (`npm run start`, en tâche de fond) avant de rejouer une preuve HTTP. Les preuves se rejouent **une par une**.

## 7. Rapport (4 parties)

1. **Traçabilité** : `FCT-702` `FCT-407` `FCT-408` `RG-001` `RG-009` `RG-019` `NFR-03` `I18N-03` `SEC-01` → `fichier:ligne` → implémentation (+ conformité `D1`→`D15`).
2. **Commandes exécutées et résultats chiffrés** (dont le déroulé des tests de `D15` et la comparaison octet pour octet du reçu).
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** et pourquoi.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`/`SUIVI.md`.
