# Sous-lot `P4.3 bis` — **Contre-passation d'une dépense**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P4.3 bis` (phase 4 — Clients, dettes, dépenses & analytics)
- **Intitulé** : **contre-passation** d'une dépense — annulation **append-only** d'une erreur de saisie, sans jamais modifier ni supprimer l'écriture originale.
- **Agent responsable** : `p4-client` (dépôts `src/server/expenses/**`, `src/server/analytics/**`, `src/components/expenses/**`, `src/app/(admin)/admin/expenses/**`, `src/lib/expenses-*.ts`, `src/lib/analytics-*.ts`)
- **Livrable CDC** : **4.7** (dépenses)
- **Exigences exactes** : `FCT-801` (complété) `SEC-01` `RG-027` `RG-028` `I18N-03` `I18N-04` `NFR-03` `NFR-06`

### Amendement **CDC v2.25** — **déjà appliqué par l'architecte** (aucune action de ta part)

- **Schéma Prisma v2.15** : le modèle **`ExpenseCounterpass`** est **déjà en base**
  (`expenseId` **unique** · `reason` · `date` · `userId` + relation `user`), contre-relation
  `counterpass` sur `Expense`, contre-relation `expenseCounterpasses` sur `User`.
  Migration `20261125201906_add_expense_counterpass` **appliquée**.
- **Règle normative en 6 points** (portée à `FCT-801`, §7 du CDC) :
  ① une dépense n'est **jamais** modifiée ni supprimée ; ② sa correction est une **écriture
  d'annulation append-only** portant un **motif** ; ③ la contre-passation est **totale** ;
  ④ une dépense contre-passée est **exclue** des charges, du seuil et du bénéfice net ;
  ⑤ l'écriture originale **reste visible** ; ⑥ l'**auteur** est figé et l'action est **tracée**.
- **AUCUNE** migration, **AUCUN** changement de schéma, **AUCUN** compteur modifié
  (133 exigences · 16 `AC` · 37 sous-lots).

## 2. Décisions de l'architecte (`D1` → `D16`) — **impératives**

**D1 — Le mécanisme est une écriture d'annulation, pas une édition.** L'annulation s'écrit dans
`ExpenseCounterpass`. `Expense` n'est **jamais** `update` ni `delete` : l'historique reste
complet et lisible. (Même esprit que les corrections **v2.18** et **v2.22** du CDC : un fait
constaté à la saisie est une pièce comptable.)

**D2 — La contre-passation est TOTALE.** Elle annule **100 %** du montant de la dépense. Il n'existe
**aucune** contre-passation partielle (elle demanderait un modèle de quote-part, hors périmètre).
`ExpenseCounterpass` ne porte d'ailleurs **aucun champ montant** : le montant annulé est celui de
la dépense, qui est figé.

**D3 — Unicité.** `expenseId` est **unique** en base : au plus **une** contre-passation par dépense.
Une dépense déjà contre-passée → refus typé `already-counterpassed`. La **base** et le **service**
refusent tous les deux (défense en profondeur) : ne te contente pas de l'erreur Prisma.

**D4 — Exclusion des agrégats.** Une dépense contre-passée est **exclue** :
- des charges **fixes**, **variables**, **autres** et du **total** (`sumExpensesInPeriod`) ;
- du **seuil de rentabilité** (il est calculé à partir des charges fixes) ;
- du **bénéfice net** (il déduit les dépenses).

La **contre-passation n'est jamais comptée comme une charge** : c'est une annulation, pas une
dépense ; elle ne porte aucun montant et n'entre dans aucun total.

**D5 — Aucune écriture dans la caisse.** Une dépense n'a **jamais** touché la caisse : la
contre-passation n'affecte **ni** un `Shift`, **ni** un `ShiftCashMovement`, **ni** les flottants
MoMo/OM, **ni** le `Report Z`. (Elle n'annule pas de l'argent — elle annule une charge *comptable*.)

**D6 — Motif obligatoire**, **≥ 3 caractères** (comme les motifs du PIN Manager, `NFR-06`). Le
motif est **obligatoire** : il explique l'annulation.

**D7 — Auteur figé.** `userId` est résolu **depuis la session** (jamais fourni par l'appelant),
exactement comme `DebtPayment.userId` en `P4.2a`. La lecture de l'auteur se fait par la
**relation** `user` — **jamais** par l'`AuditLog`.

**D8 — Transaction unique.** La contre-passation **et** l'entrée d'audit sont écrites dans **une
seule** `prisma.$transaction` (`RG-001`). Action d'audit : **`EXPENSE_COUNTERPASSED`** (convention
`<DOMAINE>_<ACTION>`), ajoutée au vocabulaire `EXPENSE_AUDIT_ACTIONS`. Détail en **liste blanche** :
`{ expenseId, expenseTitle, amount, reason, date }` — aucun secret, aucun hash.

**D9 — Permission.** `management` — **identique** à la saisie d'une dépense (§14.4 : l'`ADMIN` et
le `MANAGER`). Revérifiée **côté serveur** dans le service (défense en profondeur), pas seulement
dans l'interface. **Aucune** nouvelle permission (le catalogue `FCT-114` est gelé), **aucun**
amendement de rattachement de route (`/admin/expenses` → `management`).

**D10 — Aucune restriction de période.** On peut contre-passer **toute** dépense, quelle que soit sa
date. Les charges restent imputées à la **période de la dépense d'origine** (la date de la dépense
ne bouge pas) : corriger en avril une dépense de mars corrige donc les chiffres de mars — c'est le
comportement comptable attendu (le mois publié était faux, on le corrige).

**D11 — Visibilité totale.** Le registre `/admin/expenses` affiche :
- la dépense **contre-passée**, avec un badge « contre-passée », son **motif** et la **date** de
  l'annulation ;
- l'**écriture d'annulation**, **également affichée** comme telle (montant annulé, motif, auteur,
  date).

**Aucune** ligne n'est **masquée**, **supprimée** ni seulement **grisée** : l'historique reste
lisible. Le sens est porté par le **libellé** et le **signe**, **jamais** par la seule couleur (`D19`
de `P4.3`).

**D12 — La contre-passation est le SEUL moyen de correction.** Pas d'édition de dépense, pas de
suppression de dépense (règle `D6` de `P4.3`, maintenue).

**D13 — Écritures uniques.** `Expense` : `create` seulement. `ExpenseCounterpass` : `create`
seulement. **Aucun** `update` / `delete` / `deleteMany` / `upsert` sur l'un ou l'autre.

**D14 — Audit.** `EXPENSE_COUNTERPASSED` s'ajoute à `EXPENSE_AUDIT_ACTIONS` (vocabulaire figé,
**une** action de plus — ne réécris pas les autres).

**D15 — i18n.** Le namespace `expenses` est **étendu** (sous-arbre `counterpass.*`), FR/EN
**strictement** parallèles. Le **format canonique** des deux catalogues est **préservé** :
`JSON.stringify(…, null, 2) + "\n"`, LF seul, saut de ligne final, aucune tabulation (un test le
vérifie déjà — ne le casse pas).

**D16 — Écran.** Action « **Contre-passer** » **uniquement** sur les dépenses **non** contre-passées,
dans le registre `/admin/expenses`. Dialogue de saisie du **motif** (≥ 3 caractères, indication du
minimum). Après succès, la ligne affiche badge + motif + date, **sans rechargement de page**
(Server Action + `revalidatePath`). Cible tactile **≥ 48 px**.

## 3. Tests attendus

- **domaine** (`src/lib/__tests__/p43bis-domain.test.ts`) : motif (vide / < 3 car. → refus ;
  ≥ 3 car. → accepté) · unicité (une seule contre-passation par dépense) · exclusion des
  agrégats (dépense contre-passée absente des charges) · la contre-passation n'est **jamais**
  comptée comme une charge.
- **service** (`src/lib/__tests__/p43bis-service.test.ts`) : **1** écriture + **1** audit ·
  refus `already-counterpassed` · refus `forbidden` sans `management` (**0 écriture**) · refus
  motif invalide (**0 écriture**) · les agrégats (fixes / variables / autres / total), le seuil et
  le bénéfice net **excluent** la dépense contre-passée · l'écriture originale **reste en base**
  et **reste lisible** · **0** écriture sur `Shift` / `ShiftCashMovement` / flottants.
- **preuve HTTP opt-in** `P43BIS_HTTP_PROOF=1`
  (`src/lib/__tests__/p43bis-http-proof.test.ts`, sur le modèle de `p43-http-proof.test.ts`) :
  (a) la dépense contre-passée **disparaît** des charges du mois et du seuil ; (b) le registre
  affiche le badge « contre-passée » et le motif ; (c) une **seconde** contre-passation de la
  même dépense est **refusée** ; (d) la **lecture** du registre n'écrit **rien** ; (e) **403** pour
  un profil sans `management`, **0 écriture** ; (f) l'écriture originale est **toujours** en base
  (**aucune suppression**) et la contre-passation **existe**.
- **non-régression** : la preuve `P43` (7/7) et l'ensemble de la suite doivent rester verts.

## 4. Dépendances livrées

`P4.3` (domaine et service des dépenses, agrégats du dashboard, registre, audit `EXPENSE_RECORDED`)
· `P3.8a` (ventes, `SaleItem.unitCost` figé) · `P1.4`/`P1.7` (session, permissions).

## 5. Périmètre

**Écriture autorisée** : `src/app/(admin)/admin/expenses/**` · `src/components/expenses/**` ·
`src/server/expenses/**` · `src/server/analytics/**` · `src/lib/expenses-*.ts` ·
`src/lib/analytics-*.ts` · `src/lib/__tests__/p43bis-*.test.ts` · `locales/fr.json` et
`locales/en.json` (namespace **`expenses`** uniquement).

**Interdit** : `prisma/**` (le modèle est **déjà** en place : **aucune** migration, **aucun**
changement de schéma) · `scripts/**` · `src/server/cash/**` · `src/server/sales/**` ·
`src/server/stock/**` · `src/app/(pos)/**` · `src/components/pos/**` · `src/lib/pos-*.ts` ·
`src/middleware.ts` · `src/server/auth/**` · `src/lib/**` hors `expenses-*` / `analytics-*` /
`customers-*` · documents contractuels · `PLAN.md` · `SUIVI.md` · `AGENTS.md` ·
`vitest.config.ts` · aucune dépendance npm.

**Imports en lecture seule explicitement consentis** : `src/lib/customers-debts.ts`,
`src/lib/format.ts`, `src/server/cash/shifts.ts`.

Si tu dois **modifier** un fichier d'un autre dépôt : **tu t'arrêtes et tu le signales** dans ton
rapport (partie 3).

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0 occurrence**) · `npm run db:verify` (**137/137** — doit rester
inchangé) · parité i18n (strictement FR = EN) · format **canonique** des deux catalogues ·
preuve `P43BIS` (opt-in) · **non-régression** : `P43` (7/7) · `P42C` (6/6) · `P42A` (5/5) ·
`P41` (6/6) · `P41BIS` (5/5) · `P38C` (7/7) · `P38B` (5/5) · reçu de vente **783 octets**.

> **Protocole** : après `npm run build`, **redémarrer le serveur** (`npm run start` en tâche de fond ;
> `.opencode/serve.sh` arrête `next-server` **et** `next start`, puis attend le HTTP 200). Après
> **tout** `npm run db:reset`, **redémarrer le serveur** (le plan cache PostgreSQL est invalidé).
> Les preuves se rejouent **une par une** (elles partagent la base).

## 7. Rapport (4 parties)

1. **Traçabilité** : `FCT-801` `SEC-01` `RG-027` `RG-028` `I18N-03` `I18N-04` `NFR-03` `NFR-06` →
   `fichier:ligne` → implémentation, + conformité `D1`→`D16` point par point.
2. **Commandes exécutées et résultats chiffrés** (dont le déroulé des tests et la démonstration
   chiffrée de l'**exclusion** des agrégats).
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`.
