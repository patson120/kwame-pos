# Brief `P13.2` — `p1-socle` — socle permission & vocabulaire du module caisse

> Dépôt de l'architecte (`.opencode/`). **Ce fichier ne doit pas être modifié.**
> Sous-lot `P13.2` — phase 13 (« Gestion des caisses — postes mobiles »).
> Audit de référence : `docs/GESTION_CAISSES.md` (652 l.) · projet d'amendement
> CDC `v2.33` : `.opencode/p131-cdc-v233-draft.md` (non appliqué).

---

## 0. Mandat

Vous livrez **le socle** de la gestion des caisses : la permission métier
`cashRegisters`, ses tables de libellés, le vocabulaire d'audit et les codes
d'erreur du module caisse, les libellés i18n.

**Vous ne livrez pas** l'écran `/admin/registers` (sous-lot `P13.3`), ni le
domaine métier des caisses (`p3-caisse`), ni les migrations (`architecte`).

---

## 1. Contexte mesuré (ne pas refaire l'audit)

- `Register` (`prisma/schema.prisma`) porte **désormais** `isActive Boolean
  @default(true)` et `name String @unique` — **2 migrations déjà appliquées**
  par l'architecte (`20261224061000_add_register_is_active`,
  `20261224062000_add_register_name_unique`). **Ne touchez pas** à `prisma/**`.
- La permission `cashRegisters` est **accordée à l'`ADMIN` seul** par défaut
  (décision de l'architecte, `docs/GESTION_CAISSES.md` § 2.5, règle `R12`) :
  le `MANAGER` **ne** la porte pas. L'`ADMIN` peut l'accorder ou la retirer à
  tout rôle depuis `/admin/roles` (`FCT-115`) — **ce n'est pas votre lot**.
- `prisma/seed.ts` et `scripts/verify-db.ts` (dépôt **architecte**) portent
  **déjà** l'octroi `ADMIN` + `cashRegisters` : **ne les modifiez pas**.
- Les **2** Server Actions du module caisse (`src/server/cash/actions.ts`)
  **n'ont pas** le droit d'être modifiées par vous (dépôt `p3-caisse`).

---

## 2. Livrables — dépôt `src/server/auth/**`, `src/lib/**`, `locales/**`

### 2.1 `src/server/auth/capabilities.ts` — le catalogue

1. Ajouter `"cashRegisters"` au tableau `CAPABILITIES` (après `"settings"`).
2. Ajouter `"cashRegisters"` **uniquement** dans la liste `ADMIN` de
   `DEFAULT_ROLE_CAPABILITIES` (ni `MANAGER`, ni `CASHIER`).
3. Compléter le **tableau de documentation** JSDoc de la matrice (§ de
   `DEFAULT_ROLE_CAPABILITIES`) par la ligne :

   ```
   | `cashRegisters` | ✔ | — | — | Gestion des caisses (création, renommage, désactivation, réactivation) |
   ```

   Ce tableau doit rester **exactement** aligné sur le code (il est relu par la
   revue).

> **Attention** — `Capability` est une union de littéraux : `src/lib/role-messages.ts`
> contient **2** tables `Record<Capability, …>` **exhaustives**. Tant qu'elles
> ne sont pas complétées (lot `p1-socle`, ci-dessous), `npx tsc --noEmit`
> échoue. C'est votre travail — **les deux tableaux font partie du lot**.

### 2.2 `src/lib/role-messages.ts` — les libellés de permission

Dans les **2** tables exhaustives, ajouter :

- `ROLE_CAPABILITY_LABEL_KEYS.cashRegisters = "capabilities.cashRegisters"`
- `ROLE_CAPABILITY_DESCRIPTION_KEYS.cashRegisters = "capabilityDescriptions.cashRegisters"`

### 2.3 `src/lib/pos-shift.ts` — vocabulaire du module caisse

Ce fichier est le **vocabulaire** du module caisse (`src/lib/**` est votre
dépôt) ; `p3-caisse` l'**importera** sans le modifier. Contrats **stricts** à
respecter — ils sont repris tels quels dans le code de `p3-caisse` :

**(a) `RegisterView`** — ajouter le champ d'état actif :

```ts
export interface RegisterView {
  readonly id: string;
  readonly name: string;
  readonly hasOpenShift: boolean;
  /** `true` si la caisse est active (désactivable, jamais supprimable — CDC v2.33, FCT-207). */
  readonly isActive: boolean;
}
```

**(b) Nouvelle table d'actions d'audit** — famille nouvelle `REGISTER_*`
(vocabulaire ouvert `<DOMAINE>_<ACTION>`, `CDC v2.12`) :

```ts
export const REGISTER_AUDIT_ACTIONS = {
  /** Création d'une caisse (`FCT-209`, CDC v2.33). */
  REGISTER_CREATED: "REGISTER_CREATED",
  /** Renommage d'une caisse (`FCT-209`, CDC v2.33). */
  REGISTER_RENAMED: "REGISTER_RENAMED",
  /** Désactivation d'une caisse (`FCT-207`, `FCT-209`). */
  REGISTER_DEACTIVATED: "REGISTER_DEACTIVATED",
  /** Réactivation d'une caisse (`FCT-207`, `FCT-209`). */
  REGISTER_REACTIVATED: "REGISTER_REACTIVATED",
} as const;

export type RegisterAuditAction =
  (typeof REGISTER_AUDIT_ACTIONS)[keyof typeof REGISTER_AUDIT_ACTIONS];
```

**(c) Codes d'erreur** — ajouter à l'union `ShiftErrorCode` (mêmes libellés
que ceux retenus par l'architecte) :

| Code | Signification |
| :--- | :--- |
| `register-disabled` | la caisse est désactivée : ni ouverture de shift, ni écriture |
| `register-name-required` | le nom de la caisse est vide |
| `register-name-taken` | le nom de la caisse est déjà pris (unicité) |
| `register-state-unchanged` | l'état demandé est déjà celui de la caisse |
| `register-has-open-shift` | la caisse porte un shift ouvert : la désactiver d'abord |

> `reason-required` **existe déjà** : il sert au **motif obligatoire** de la
> désactivation. Ne le dupliquez pas.

### 2.4 `locales/fr.json` + `locales/en.json` — libellés de la permission

Ajouter **4 clés** (2 par locale) :

| Clé | `fr.json` | `en.json` |
| :--- | :--- | :--- |
| `roles.capabilities.cashRegisters` | « Caisses » | « Cash registers » |
| `roles.capabilityDescriptions.cashRegisters` | « Gérer les caisses (création, renommage, désactivation, réactivation) » | « Manage cash registers (create, rename, deactivate, reactivate) » |

- **Parité stricte FR/EN** : le même jeu de clés des deux côtés, **aucune**
  clé orpheline.
- **Ne touchez pas** au namespace `registers` (écran) : il appartient à `P13.3`.

---

## 3. Interdits (rappel `AGENTS.md`)

- **Zéro** `TODO` / `FIXME` / `placeholder` · **zéro** `any` implicite · TypeScript **strict**.
- **Ne modifiez pas** : `prisma/**` · `scripts/**` · `docs/**` · `src/server/cash/**` ·
  `src/app/**` · `src/components/**` · `locales/**` (hors les 4 clés ci-dessus) ·
  `CAHIER_DES_CHARGES.md` · `CRITERES_ACCEPTATION.md` · `MASTER_PROMPT.md` ·
  `TEMPLATE_RECU.md` · `PLAN.md` · `SUIVI.md`.
- **Aucun** `git commit` / `git push` / `git reset`.

---

## 4. Contrôles à exécuter (rapportez les résultats **exacts**)

```
npx tsc --noEmit          # 0 erreur
npm run lint              # 0 avertissement
npm run quality:todos     # 0 occurrence
```

> `npx tsc --noEmit` peut échouer sur `src/server/cash/**` **tant que**
> `p3-caisse` n'a pas livré son lot : c'est normal et attendu. Dans ce cas,
> signalez-le explicitement dans le rapport (« échecs localisés dans le dépôt
> `p3-caisse`, hors de mon périmètre ») et vérifiez que **aucune** erreur ne
> vient de vos fichiers. La vérification finale est faite par l'architecte.

---

## 5. Rapport de livraison — les **4** parties obligatoires (`AGENTS.md` § 4)

1. **Tableau de traçabilité** : `ID exigence` → `fichier:ligne` → ce qui est
   implémenté. Identifiants de la phase 13 : `FCT-206` (référentiel des
   caisses), `FCT-210` (permission `cashRegisters`), `FCT-209` (traçabilité) ;
   plus `FCT-114` (catalogue), `FCT-115` (matrice), `FCT-119` (écran
   `/admin/roles`), `I18N-01`, `I18N-03`, `SEC-05`.
2. **Commandes exécutées et résultats** (sorties réelles).
3. **Écarts et points à valider** (tout écart au CDC est listé ici, jamais
   contourné).
4. **Non fait** : ce qui reste et la raison.
