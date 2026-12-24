# Brief `P13.2` — `p3-caisse` — domaine des caisses (création, renommage, désactivation)

> Dépôt de l'architecte (`.opencode/`). **Ce fichier ne doit pas être modifié.**
> Sous-lot `P13.2` — phase 13 (« Gestion des caisses — postes mobiles »).
> Audit de référence : `docs/GESTION_CAISSES.md` · projet d'amendement CDC
> `v2.33` : `.opencode/p131-cdc-v233-draft.md` (non appliqué).

---

## 0. Mandat

Vous livrez **le domaine** de la gestion des caisses : création, renommage,
désactivation, réactivation — avec **unicité du nom**, **traçabilité
`AuditLog`**, **atomicité**, **absence de toute suppression**, et le
**garde-fou serveur « caisse désactivée ⇒ shift impossible »**.

Vous ne livrez **pas** l'écran `/admin/registers` (lot `P13.3`).

---

## 1. Ce qui est **déjà livré** (n'aspiriez pas à le refaire)

| Élément | État |
| :--- | :--- |
| `Register.isActive Boolean @default(true)` + `Register.name String @unique` | **appliqué** (2 migrations : `20261224061000_add_register_is_active`, `20261224062000_add_register_name_unique`) |
| Octroi `ADMIN` + `cashRegisters` dans le seed | **appliqué** (`prisma/seed.ts`) |
| Permission `cashRegisters` au catalogue + `ADMIN` seul par défaut | **livré** par `p1-socle` (`src/server/auth/capabilities.ts`) |
| `RegisterView.isActive` | **livré** (`src/lib/pos-shift.ts`) |
| `REGISTER_AUDIT_ACTIONS` (`REGISTER_CREATED` · `REGISTER_RENAMED` · `REGISTER_DEACTIVATED` · `REGISTER_REACTIVATED`) + type `RegisterAuditAction` | **livré** (`src/lib/pos-shift.ts`) |
| Codes d'erreur `register-disabled` · `register-name-required` · `register-name-taken` · `register-state-unchanged` · `register-has-open-shift` (dans `ShiftErrorCode`) | **livrés** (`src/lib/pos-shift.ts`) |

> ⚠️ `src/lib/pos-shift.ts` et `src/server/auth/**` sont le dépôt de `p1-socle` :
> **importez-les, ne les modifiez pas.**

---

## 2. Les **5 décisions** de l'architecte (cadre contractuel intangible)

1. **Caisse = poste de travail**, pas terminal : la liaison est le **shift**.
2. **Désactivation, jamais suppression** : une caisse qui a servi se
   **désactive** ; elle reste visible dans l'historique et le Rapport Z.
3. **Caisse désactivée ⇒ shift impossible**, refus **côté serveur**.
4. **Nom libre** (« Comptoir A », « Comptoir fruits ») mais **unique**.
5. **Permission dédiée `cashRegisters`** (ni `cashClose`, ni `management`).

---

## 3. Livrables — dépôt `src/server/cash/**`, `src/app/(pos)/**`, `src/components/pos/**`

### 3.1 `src/server/cash/register-guards.ts` — **nouveau** — module **pur**

Fonctions pures, sans base ni session, testables unitairement :

| Fonction | Règle | Code de refus |
| :--- | :--- | :--- |
| `checkRegisterName(name)` | nom **trimé** non vide | `register-name-required` |
| `checkRegisterDeactivation({ isActive, hasOpenShift })` | déjà désactivée / shift ouvert | `register-state-unchanged` / `register-has-open-shift` |
| `checkRegisterActivation({ isActive })` | déjà active | `register-state-unchanged` |

Réutilise le type `GuardResult` de `src/server/cash/guards.ts` (mêmes
conventions : `{ ok: true }` / `{ ok: false; code }`).

> **Décision d'architecte** : **aucune limite de longueur** du nom n'est
> imposée (le CDC n'en impose pas) ; le nom est simplement trimé et non vide.

### 3.2 `src/server/cash/register-service.ts` — **nouveau** — écritures

Quatre fonctions, **chacune dans une seule transaction** (même convention que
`src/server/cash/shift-service.ts` : `prisma.$transaction(..., { isolationLevel:
Prisma.TransactionIsolationLevel.Serializable })`) :

| Fonction | Entrée | Comportement |
| :--- | :--- | :--- |
| `createRegister(actor, { name })` | nom | trim + non vide ; **unicité** vérifiée **dans** la transaction ; création `isOpen: false`, `isActive: true` ; trace `REGISTER_CREATED` **dans la transaction** |
| `renameRegister(actor, { registerId, name })` | nom | caisse introuvable ⇒ `register-not-found` ; unicité vérifiée **hors de la caisse elle-même** ; trace `REGISTER_RENAMED` (avec l'**ancien** nom) |
| `deactivateRegister(actor, { registerId, reason })` | motif | caisse introuvable ⇒ `register-not-found` ; déjà désactivée ⇒ `register-state-unchanged` ; **shift ouvert** ⇒ `register-has-open-shift` ; **motif obligatoire** (trim vide ⇒ `reason-required`) ; `isActive = false` ; trace `REGISTER_DEACTIVATED` (avec le motif) |
| `reactivateRegister(actor, { registerId })` | — | caisse introuvable ⇒ `register-not-found` ; déjà active ⇒ `register-state-unchanged` ; `isActive = true` ; trace `REGISTER_REACTIVATED` |

Contrats :

- **Type de retour** — miroir de `ShiftActionResult` :
  `| { ok: true; code: null; registerId: string } | { ok: false; code: ShiftErrorCode; registerId: null }`
  (déclarez ce type dans le fichier du service, ou dans `src/lib/pos-shift.ts`
  **uniquement si** `p1-socle` l'y ajoute — sinon dans votre fichier).
- **Auteur** — réutilisez `CashActor` (`src/server/cash/actor.ts`) : l'acteur
  **n'est jamais** choisi par l'appelant.
- **Aucune suppression** — il n'existe **aucune** fonction de suppression et
  **aucun** `delete` / `deleteMany` sur `Register` dans le code de production.
  Une caisse ne se supprime **jamais** (`FCT-207`).
- **Traçabilité** — la trace est écrite **dans la même transaction** que
  l'écriture métier (`SEC-01`) : le garde-fou `quality:security` refuse toute
  trace hors transaction.

### 3.3 `src/server/cash/audit.ts` — **modifié**

- Ajouter `previousName?: string` à la liste blanche `ShiftAuditDetails`, **ou**
  (mieux) créer un type dédié `RegisterAuditDetails` + une fonction
  `appendRegisterAuditEntry(tx, actorId, action, details)` dans le **même**
  fichier — la **liste blanche** est stricte : seuls `registerId`,
  `registerName`, `previousName`, `reason`, `actorId` sont acceptés.

### 3.4 `src/server/cash/guards.ts` — **modifié**

`checkShiftOpening(input)` gagne un champ `registerIsActive: boolean` :
si la caisse est **désactivée**, le refus est `register-disabled`
(à placer **après** `register-not-found` et **avant** `shift-already-open`).

### 3.5 `src/server/cash/shift-service.ts` — **modifié**

Dans `openShift`, la relecture de la caisse **dans la transaction** doit
selectionner `isActive` en plus de `id`/`name`, et l'ouverture doit être
refusée avec `register-disabled` si la caisse est désactivée. Le garde-fou
appliqué est **celui de `guards.ts`** (module pur), jamais un `if` suel.

### 3.6 `src/server/cash/shifts.ts` + `src/app/(pos)/pos/shift/page.tsx` — **modifiés**

- `listRegisters()` : renvoie **toutes** les caisses (une caisse désactivée
  **reste visible** — `FCT-207`) et expose désormais `isActive` (le type
  `RegisterView` l'exige déjà : sans ce champ, `tsc` échoue).
- **Nouvelle** fonction `listActiveRegisters()` : ne renvoie que les caisses
  ** actives** (`isActive: true`) — c'est elle qui alimente le **sélecteur de
  caisse de l'écran d'ouverture** (`/pos/shift`), qui doit **ne jamais**
  proposer une caisse désactivée.
- `src/app/(pos)/pos/shift/page.tsx` : bascule sur `listActiveRegisters()`.
- `src/app/(pos)/reports/shifts/page.tsx` : **inchangé** — l'historique
  conserve **toutes** les caisses (une caisse qui a servi ne disparaît pas de
  l'historique).

### 3.7 `src/server/cash/register-actions.ts` — **nouveau** — Server Actions

Module `"use server"` exporting **exactement** ces **4** fonctions (les noms
sont cités dans l'inventaire anti-fraude et dans les preuves) :

```
createRegisterAction(formData: FormData): Promise<RegisterActionResult>
renameRegisterAction(formData: FormData): Promise<RegisterActionResult>
deactivateRegisterAction(formData: FormData): Promise<RegisterActionResult>
reactivateRegisterAction(formData: FormData): Promise<RegisterActionResult>
```

Règles impératives :

- **Permission** — chaque action appelle
  `resolveCashActor("cashRegisters")` (`src/server/cash/actor.ts`) : le
  littéral `"cashRegisters"` doit être **visible dans l'appel** (le garde-fou
  `quality:actions` en déduit la permission exigée). Refus explicite
  `{ ok: false, code: "forbidden" }` — **aucune** exception levée.
- **Session** — l'acteur vient **exclusivement** de la session ; il n'est
  **jamais** accepté en paramètre.
- **Écritures** — les actions ne touchent **jamais** Prisma : elles délèguent
  au service (`NFR-03`).
- **Aucune donnée sensible** en réponse : uniquement un code d'erreur.

---

## 4. Preuve — `src/lib/__tests__/p132-register-service.test.ts` (**nouveau**)

Test **sur la base locale** (même modèle que
`src/lib/__tests__/p37-credit-service.test.ts` : fixtures **dédiées**,
**nettoyage** en fin de test — les fichiers de test sont exclus du garde-fou
`quality:security`).

Cas **minimum** (tous doivent être **réels**, pas simulés) :

1. **Création** — nominale ; caisse créée **active** et **fermée** ; trace
   `REGISTER_CREATED` écrite ; nom **doublé** refusé (`register-name-taken`) ;
   nom **vide** refusé (`register-name-required`) ; **atomicité** — un refus
   ne laisse **ni** caisse **ni** trace.
2. **Renommage** — nominale ; trace `REGISTER_RENAMED` portant l'**ancien**
   nom ; unicité respectée (nom déjà pris par une autre caisse ⇒ refus) ;
   nom vide refusé ; caisse inexistante ⇒ `register-not-found`.
3. **Désactivation** — nominale ; **motif obligatoire** (`reason-required`) ;
   trace `REGISTER_DEACTIVATED` avec le motif ; refus si **déjà désactivée** ;
   refus si **shift ouvert** ; **atomicité** (refus ⇒ **ni** changement
   **ni** trace) ; **la caisse désactivée reste visible** dans
   `listRegisters()` et **disparaît** de `listActiveRegisters()`.
4. **Réactivation** — nominale ; trace `REGISTER_REACTIVATED` ; refus si déjà
   active.
5. **Aucune suppression** — assertion **sur le code livré** : le module de
   service n'exporte **aucune** fonction de suppression et ne contient
   **aucun** `delete` sur `Register`.
6. **Caisse désactivée ⇒ shift impossible** — l'ouverture d'un shift sur une
   caisse désactivée est **refusée** par `openShift` avec le code
   `register-disabled` ; la transaction **ne crée aucun shift**.

> Le fichier doit être **cité** ensuite par l'inventaire
> `docs/DURCISSEMENT.md` (lot `p6-recette`, en parallèle) : son chemin doit
> donc être **exact** : `src/lib/__tests__/p132-register-service.test.ts`.

---

## 5. Interdits (rappel `AGENTS.md`)

- **Zéro** `TODO` / `FIXME` / `placeholder` · TypeScript **strict** · **zéro**
  `any` implicite.
- **Ne modifiez pas** : `prisma/**` · `scripts/**` · `docs/**` ·
  `src/server/auth/**` · `src/lib/pos-shift.ts` · `src/lib/role-messages.ts` ·
  `locales/**` · `src/app/admin/**` · `src/components/admin/**` ·
  `src/app/(admin)/**` · `src/server/users/**` · `src/server/customers/**` ·
  `src/server/analytics/**` · `src/server/sales/**` · `src/server/stock/**` ·
  `src/server/purchase/**` · les fichiers contractuels (CDC,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`,
  `PLAN.md`, `SUIVI.md`).
- **Aucun** `git commit` / `git push` / `git reset`.
- `p1-socle` a modifié `src/app/admin/roles/page.tsx` (son dépôt) et
  `locales/**` : **n'y touche pas**.

---

## 6. Contrôles à exécuter (rapportez les résultats **exacts**)

```
npx tsc --noEmit                 # 0 erreur
npm run lint                     # 0 avertissement
npm run quality:todos            # 0 occurrence
npx vitest run src/lib/__tests__/p132-register-service.test.ts   # tous verts
```

> `npm run quality:security` peut échouer **tant que** `p6-recette` n'a pas
> ajouté les **4** lignes d'inventaire (lot parallèle) : signalez-le
> explicitement, ne contournez rien.

---

## 7. Rapport de livraison — les **4** parties obligatoires (`AGENTS.md` § 4)

1. **Tableau de traçabilité** : `ID exigence` → `fichier:ligne` → ce qui est
   implémenté (`FCT-206`, `FCT-207`, `FCT-208`, `FCT-209`, `FCT-210`,
   `SEC-01`, `SEC-05`, `NFR-03`, `RG-020`, `AD-11`, `AD-15`).
2. **Commandes exécutées et résultats** (sorties réelles).
3. **Écarts et points à valider** (jamais contournés en silence).
4. **Non fait** : ce qui reste et la raison.
