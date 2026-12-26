# Brief `P13.3` — `p1-socle` — écran `/admin/registers`

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Sous-lot `P13.3` — phase 13 (« Gestion des caisses — postes mobiles »).

---

## 0. Mandat

Livrer **l'écran d'administration des caisses** `/admin/registers` : la pièce
qui manquait depuis l'ouverture de la phase (audit `P13.1` § 1.2 : « le seul
moyen d'avoir une 2ᵉ caisse est aujourd'hui une **insertion directe en base** »).

Vous ne livrez **pas** la fonction de lecture (lot parallèle `p3-caisse`) ni la
documentation (lot parallèle `p6-recette`).

---

## 1. Ce qui est **déjà livré** (à consommer, pas à refaire)

| Élément | Où |
| :--- | :--- |
| **4 Server Actions** : `createRegisterAction` · `renameRegisterAction` · `deactivateRegisterAction` · `reactivateRegisterAction` | `src/server/cash/register-actions.ts` (signature `FormData → RegisterActionResult`) |
| Permission `cashRegisters` au catalogue (`ADMIN` seul par défaut) | `src/server/auth/capabilities.ts` |
| `resolveCashActor("cashRegisters")` — garde-fou serveur | `src/server/cash/actor.ts` |
| `listRegistersForAdmin()` → `{ id, name, isActive, hasOpenShift, shiftCount, salesCount }[]` | `src/server/cash/shifts.ts` (**lot parallèle `p3-caisse`**) |
| Primitives du design system (`button`, `card`, `input`, `dialog`, `badge`, `label`, `toast`, …) | `src/components/ui/**` (phase 10) |
| Modèle d'écran d'administration **de référence** | `src/app/admin/roles/page.tsx` + `src/components/admin/roles-admin.tsx` — **copiez cette structure** (revérification serveur de la permission, liste, actions, i18n, a11y) |

---

## 2. Livrables — dépôts `src/app/admin/**`, `src/components/admin/**`, `src/server/auth/**`, `src/lib/**`, `locales/**`

### 2.1 `src/server/auth/permissions.ts` — le rattachement de route

Ajouter la règle **`/admin/registers` → `cashRegisters`** dans
`ROUTE_PERMISSIONS`, **avant** la règle `/admin` → `management` : l'ordre est
significatif (**la première règle satisfaite l'emporte**). Sans cela la
permission dédiée serait **inopérante** et la route exigerait `management`
(que le `MANAGER` porte).

### 2.2 `src/app/admin/registers/page.tsx` — la page (serveur)

- **Revérification côté serveur** de la permission `cashRegisters` (défense en
  profondeur, comme `/admin/roles` et `/admin/users` — le middleware n'est
  jamais le seul garde).
- Lecture des caisses via `listRegistersForAdmin()` (`@/server/cash/shifts`).
- Rendu du composant client.

### 2.3 `src/components/admin/register-admin.tsx` — l'interface (client)

Contenu de l'écran :

| Élément | Règle |
| :--- | :--- |
| **Liste** des caisses | nom · **état** (active / désactivée) · **shift ouvert** (oui/non) · **volume de ventes** (`salesCount`) |
| **Création** | nom **libre** (« Comptoir A », « Comptoir fruits ») — refus explicite si vide ou déjà pris (`register-name-required` / `register-name-taken`) |
| **Renommage** | action par ligne — refus `register-name-taken` / `register-name-required` |
| **Désactivation** | action par ligne — **motif obligatoire** (`reason-required`) ; refusée si la caisse porte un shift ouvert (`register-has-open-shift`) |
| **Réactivation** | action par ligne — refus `register-state-unchanged` si déjà active |
| **Suppression** | **ABSENTE** — aucune action de suppression, **aucun** bouton (même grisé). La règle est une **absence d'action**, pas un bouton désactivé (`FCT-207`) |
| **Permission** | chaque action passe par la Server Action correspondante ; l'écran **re-vérifie** la permission avant d'afficher les actions d'écriture |

- **Tous** les textes utilisateur passent par `useTranslations("registers")` —
  **aucun** libellé en dur (`I18N-01`/`I18N-03`). Le **nom** d'une caisse est
  une **donnée**, pas un libellé : il n'est **pas** traduit.
- Le nom de la caisse saisi est renvoyé tel quel, **sans** traduction.
- Design system : **primitives** `src/components/ui/**` (bouton, champ,
  carte, badge, dialogue, toast), **jamais** de style « maison » ; cibles
  tactiles **≥ 48 × 48 px** (`UI-07`, `NFR-07`), contrastes **AA**.
- Une **action primaire** par écran (le pattern du design system `v2.32`).

### 2.4 `src/lib/shell/navigation.ts` — l'entrée de navigation

Ajouter `/admin/registers` → permission `cashRegisters`, **visible** par les
porteurs de la permission (comme `/admin/roles` → `users`).

> ⚠️ `src/lib/__tests__/shell-navigation.test.ts` déclare une liste **en dur**
> des capacités : il doit être **recalé** (il est dans **votre** dépôt).

### 2.5 `locales/fr.json` + `locales/en.json` — namespace `registers`

Créer un namespace de premier niveau **`registers`** dans les **deux** locales,
en **parité stricte** (même jeu de clés, **aucune** clé orpheline d'un côté) :
titre · sous-titre · colonnes · libellés des états · libellés des actions ·
messages d'erreur des **codes** du module (`register-name-required`,
`register-name-taken`, `register-state-unchanged`, `register-has-open-shift`,
`reason-required`, `forbidden`, `unauthenticated`) · libellés des champs
(nom, motif) · libellés des toasts.

> Les messages des codes `register-*` **existent déjà** dans
> `pos.shift.errors` (livrés en `P13.2`) : **ne les dupliquez pas** sous un
> autre nom — réutilisez-les si le contexte convient, sinon assumez le
> doublon **dans le namespace `registers`** et dites-le dans le rapport.

---

## 3. Contraintes

- TypeScript **strict**, zéro `any` implicite, zéro TODO/FIXME/placeholder.
- Ne modifie **pas** : `src/server/cash/**` · `src/server/auth/capabilities.ts`
  (déjà livré) · `src/lib/pos-shift.ts` · `src/lib/role-messages.ts` ·
  `prisma/**` · `scripts/**` · `docs/**` (lot `p6-recette`) · `src/app/(pos)/**` ·
  `src/app/(admin)/**` · `src/components/{pos,inventory,analytics,audit,offline,settings,expenses,customers}/**` ·
  les fichiers contractuels (CDC, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`,
  `TEMPLATE_RECU.md`, `PLAN.md`, `SUIVI.md`).
- Aucun commit git.
- **Ne crée pas** de Server Action supplémentaire : les **4** existent.

---

## 4. Contrôles

```
npx tsc --noEmit            # 0 erreur
npm run lint                # 0 avertissement
npm run quality:todos       # 0 occurrence
npm run quality:a11y        # 0 anomalie (le nouvel écran entre dans le relevé)
npm run quality:actions     # les 4 actions deviennent EXPOSÉES : le verdict
                            # « sûr » est exigé (session + permission relues)
npm run build               # exit 0 — la nouvelle route doit être servie
```

> `npm run quality:docs` peut échouer **tant que** `p6-recette` n'a pas
> documenté la route dans `docs/GUIDE_ADMIN.md` (contrôle `D5` : toute route
> servie doit être documentée) — c'est le lot parallèle ; signalez-le, ne
> contournez rien.

---

## 5. Rapport (les **4** parties, `AGENTS.md` § 4)

1. Tableau de traçabilité (`FCT-206`, `FCT-207`, `FCT-210`, `UI-07`, `NFR-07`,
   `I18N-01`, `I18N-03`, `SEC-05`) → `fichier:ligne`.
2. Commandes exécutées et résultats réels.
3. Écarts et points à valider (notamment : doublons i18n éventuels, actions
   exposées et leur verdict).
4. Non fait et raison.
