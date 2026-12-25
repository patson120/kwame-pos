# Brief `P13.4` — `p1-socle` — vocabulaire & i18n du poste de travail

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Sous-lot `P13.4` — phase 13 (« Gestion des caisses — postes mobiles »).
> Lot **parallèle** de `p3-caisse` (qui livre le garde-fou et l'interface).
> Contrats croisés : voir § 4.

---

## 1. Livrables — dépôts `src/lib/**`, `locales/**`

### 1.1 `src/lib/pos-shift.ts` — vocabulaire

**(a) Nouveau code d'erreur** — ajouter à l'union `ShiftErrorCode` :

```ts
  /**
   * Le caissier porte **déjà** un shift ouvert sur une autre caisse :
   * il doit le clôturer avant d'en ouvrir un autre — un caissier
   * n'encaisse que sur **un** poste à la fois (poste de travail mobile).
   */
  | "cashier-shift-already-open"
```

**(b) Nouveau type de vue sérialisable** (pour l'affichage dans le shell) :

```ts
/**
 * Caisse courante du caissier — affichée dans l'en-tête de l'application
 * (`FCT-201`, CDC v2.33) : le caissier sait **où** il encaisse.
 */
export interface CurrentRegisterView {
  /** Identifiant de la caisse. */
  readonly registerId: string;
  /** Nom de la caisse. */
  readonly registerName: string;
}
```

### 1.2 `locales/fr.json` + `locales/en.json` — libellés

**Parité stricte** (même jeu de clés des deux côtés).

| Clé | FR | EN |
| :--- | :--- | :--- |
| `pos.shift.errors.cashier-shift-already-open` | « Vous avez déjà un shift ouvert : clôturez-le avant d'en ouvrir un autre. » | « You already have an open shift: close it before opening another one. » |
| `pos.shift.opening.register` (libellé existant — **à recaler**) | « Caisse (poste de travail) » | « Cash register (workstation) » |
| `pos.shift.opening.registerPlaceholder` (**nouvelle**) | « — Choisir la caisse — » | « — Choose a register — » |
| `common.currentRegister` (**nouvelle**) | « Caisse : {name} » | « Register: {name} » |

> `pos.shift.errors.register-disabled` **existe déjà** (« Cette caisse est
> désactivée : ouvrez une caisse active. ») : ne le duplique pas.

### 1.3 `src/lib/__tests__/p35-shift-rules.test.ts` — preuve du garde-fou pur

`p3-caisse` fait evolve `checkShiftOpening` (dépôt `src/server/cash/**`) :
un **nouveau champ obligatoire** `cashierHasOpenShift: boolean` est ajouté à
son entrée, et l'ordre des refus devient :

```
register-not-found → register-disabled → shift-already-open → cashier-shift-already-open
```

Ta mission : **adapter** la preuve au contrat (comme tu l'as fait pour
`p35-shift-rules.test.ts` en `P13.2`) et **ajouter** les cas qui prouvent le
nouveau refus :

- les appels existants passent désormais `cashierHasOpenShift: false` ;
- **nouveau cas** : `checkShiftOpening({ registerExists: true, registerIsActive: true, hasOpenShift: false, cashierHasOpenShift: true })`
  ⇒ refus **`cashier-shift-already-open`** ;
- **nouveau cas** : le refus `shift-already-open` (même caisse) reste
  **prioritaire** sur `cashier-shift-already-open` ;
- **nouveau cas** : le refus `register-disabled` reste **prioritaire** sur les
  deux autres.

---

## 2. Contraintes

- TypeScript **strict**, zéro `any` implicite, zéro TODO/FIXME/placeholder.
- Ne modifie **pas** : `src/server/cash/**` · `src/app/**` · `src/components/**`
  (hors `src/lib/**`) · `prisma/**` · `scripts/**` · `docs/**` ·
  `src/lib/__tests__/` **autres** que `p35-shift-rules.test.ts` ·
  les fichiers contractuels (CDC, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`,
  `TEMPLATE_RECU.md`, `PLAN.md`, `SUIVI.md`).
- Aucun commit git.

## 3. Contrôles

```
npx tsc --noEmit   # pour TES fichiers : les erreurs venant de `p3-caisse`
                   # (garde-fou `src/server/cash/guards.ts` pas encore livré)
                   # sont ATTENDUES : signale-les, ne les corrige pas
npm run lint
npm run quality:todos
npx vitest run src/lib/__tests__/p35-shift-rules.test.ts
```

## 4. Contrats croisés (avec `p3-caisse`, en parallèle)

| Symbole | Déposé par | Utilisé par |
| :--- | :--- | :--- |
| `ShiftErrorCode` += `cashier-shift-already-open` | **toi** (`src/lib/pos-shift.ts`) | `p3-caisse` (garde-fou + service) |
| `CurrentRegisterView` | **toi** (`src/lib/pos-shift.ts`) | `p3-caisse` (shell) |
| `checkShiftOpening` + `cashierHasOpenShift` | **`p3-caisse`** (`src/server/cash/guards.ts`) | **toi** (preuve pure) |

## 5. Rapport (les **4** parties, `AGENTS.md` § 4)

1. Traçabilité (`FCT-201`, `FCT-202`, `I18N-01`, `I18N-03`, `I18N-04`) → `fichier:ligne`.
2. Commandes exécutées et résultats réels.
3. Écarts et points à valider.
4. Non fait et raison.
