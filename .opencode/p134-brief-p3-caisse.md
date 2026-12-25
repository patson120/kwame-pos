# Brief `P13.4` — `p3-caisse` — le poste de travail mobile côté POS

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Sous-lot `P13.4` — phase 13 (« Gestion des caisses — postes mobiles »).
> Lot **parallèle** de `p1-socle` (qui livre le vocabulaire et les libellés).

---

## 0. Mandat

Le chef de projet : « *les caisses peuvent être des postes mobiles* ». Un poste
mobile, c'est **un caissier qui change de caisse** — donc :

1. le choix de la caisse à l'ouverture est **explicite** ;
2. le caissier sait **en permanence** sur quelle caisse il encaisse ;
3. le dernier choix est **mémorisé** comme commodité, jamais contraignant ;
4. un shift **déjà ouvert** par le caissier empêche d'en ouvrir un autre ;
5. le POS doit porter **le shift du caissier connecté**, pas « le premier shift
   ouvert de la boutique ».

> **Défaut latent mesuré par l'architecte** (le point 5) : `/pos` appelle
> `getCurrentOpenShift()`, qui renvoie le **premier shift ouvert de la
> boutique**, sans regarder le caissier. Avec deux caisses et deux caisseurs,
> le second caissier verrait **le shift de l'autre** : son poste, son fond de
> caisse et son volume de ventes seraient **les mauvais**. C'est **le** point
> bloquant de ce lot.

---

## 1. Décisions de l'architecte (cadre contractuel)

| # | Décision | Justification |
| :--- | :--- | :--- |
| D1 | **Choix explicite** : quand plusieurs caisses sont **actives**, le système **ne choisit jamais** à la place du caissier (pas de « première caisse » par défaut). Avec **une seule** caisse active, elle est présélectionnée (il n'y a pas d'ambiguïté). | règle `R2` de l'audit `P13.1` |
| D2 | **Mémorisation** : le dernier choix est mémorisé dans un **cookie local au poste** (`KWAME_LAST_REGISTER`) et **pré-sélectionne** le sélecteur ; il **ne contraint jamais** l'ouverture. | règle `R3`, arbitrage `Q6` |
| D3 | **Un caissier = un shift ouvert** : ouvrir un shift alors que le caissier en a déjà un ouvert sur **une autre** caisse est **refusé côté serveur**, avec un code explicite. « Basculer de caisse » = **clôturer** le shift courant, puis en ouvrir un autre. | le shift est « *session de caisse d'un caissier, de l'ouverture à la fermeture* » (`CDC §1.2`) ; sans cette règle, le poste courant du caissier est **ambigu** et le POS peut rattacher une vente au mauvais poste |
| D4 | **Le shift courant est celui du caissier connecté** : le POS et l'en-tête portent **son** shift, pas celui de la boutique. | corrige le défaut latent du § 0 |
| D5 | **Message explicite** : si la caisse demandée (`?register=`) est **désactivée**, l'écran d'ouverture affiche un message **clair** (pas un formulaire vide, pas une erreur brute). | `FCT-208` |

> D3 **n'est pas** une nouvelle exigence : c'est l'application de la
> définition existante du shift (`CDC §1.2`) et de la règle « un poste, une
> caisse ». Elle est **consignée** comme décision d'architecte au point de
> validation.

---

## 2. Livrables — dépôts `src/server/cash/**`, `src/app/(pos)/**`, `src/components/pos/**`, `src/components/shell/**`

> **Accord de l'architecte** : `src/components/shell/**` n'est attribué à
> **aucun** agent (`AGENTS.md` § 5) — il te est **attribué pour ce lot**
> (l'en-tête de l'application doit porter la caisse courante). Consigné dans
> `SUIVI.md` par l'architecte.

### 2.1 `src/server/cash/guards.ts` — le garde-fou pur

`checkShiftOpening(input)` gagne un champ **obligatoire** :

```ts
export function checkShiftOpening(input: {
  readonly registerExists: boolean;
  readonly registerIsActive: boolean;   // déjà livré (P13.2)
  readonly hasOpenShift: boolean;
  readonly cashierHasOpenShift: boolean; // NOUVEAU — obligatoire
}): GuardResult
```

**Ordre des refus (normatif)** — ne le change pas :

```
register-not-found → register-disabled → shift-already-open → cashier-shift-already-open
```

> L'ordre est **volontaire** : le refus le plus **spécifique** passe d'abord
> (état de la caisse avant état du caissier), et l'existant
> `shift-already-open` reste prioritaire (sa preuve `P3.5` l'attend).

### 2.2 `src/server/cash/shift-service.ts` — l'application serveur

Dans `openShift`, **dans la transaction** d'ouverture, compter les shifts
ouverts du caissier (`tx.shift.count({ where: { cashierId: actor.id, closedAt: null } })`)
et transmettre le résultat au garde-fou. Le refus est **serveur** : il ne
dépend d'aucun état d'interface (`FCT-208`, `NFR-03`).

### 2.3 `src/server/cash/shifts.ts` — les lectures

| Fonction | Contrat |
| :--- | :--- |
| `getOpenShiftForCashier(cashierId: string): Promise<OpenShiftView \| null>` | le shift **ouvert du caissier** (le plus récent s'il y en a plusieurs) |
| `getCurrentRegisterForCashier(cashierId: string): Promise<CurrentRegisterView \| null>` | **léger** : `registerId` + `registerName` **seulement** (aucun montant, aucun mouvement) — pour l'en-tête |
| `getCurrentOpenShift()` | **à supprimer** s'il n'a plus de consommateur : le garde-fou `quality:deadcode` signale le code mort. Le remplacer par `getOpenShiftForCashier`. |

> `CurrentRegisterView` est livré **en parallèle** par `p1-socle`
> (`src/lib/pos-shift.ts`) : importe-le, ne le redéfinis pas.

### 2.4 `src/app/(pos)/pos/page.tsx` — le POS

Remplacer `getCurrentOpenShift()` par `getOpenShiftForCashier(user.id)` : le
POS doit porter **le shift du caissier connecté** (D4). C'est le **correctif
principal** du lot.

### 2.5 `src/app/(pos)/pos/shift/page.tsx` — l'ouverture

Logique de sélection (**explicite**, D1 + D2 + D5), dans cet ordre :

1. `?register=<id>` demandé **explicitement** par l'URL ;
2. sinon, le **dernier choix** (cookie `KWAME_LAST_REGISTER`) s'il figure
   parmi les caisses **actives** ;
3. sinon, l'unique caisse active s'il n'y en a qu'**une** ;
4. sinon **aucune** présélection — le caissier **doit choisir**.

En outre :

- si la caisse demandée par l'URL **existe mais est désactivée** → afficher un
  **message explicite** (D5), pas un formulaire vide ;
- le sélecteur ne propose que des caisses **actives**
  (`listActiveRegisters()` — déjà livré) ;
- le cookie est lu **côté serveur** (`cookies()` — **asynchrone** en
  `next@16`).

### 2.6 `src/server/cash/actions.ts` — la mémorisation (D2)

Après une ouverture **réussie**, `openShiftAction` pose le cookie
`KWAME_LAST_REGISTER` = `registerId` (via `cookies()`, **asynchrone** en
`next@16`) : `path: "/"`, `sameSite: "lax"`, `maxAge` **1 an**. Ce cookie est
une **commodité** : il **ne contraint jamais** l'ouverture.

### 2.7 `src/components/pos/shift-opening-form.tsx` — l'interface

- Libellé de la caisse : « **Caisse (poste de travail)** » (clé `pos.shift.opening.register`, fournie par `p1-socle`) ;
- **placeholder** « — Choisir la caisse — » quand aucune caisse n'est
  présélectionnée (clé `pos.shift.opening.registerPlaceholder`) ;
- l'action primaire « Ouvrir » est **désactivée** tant qu'aucune caisse
  n'est choisie ;
- le message d'erreur reste **explicite** (`t(\`errors.${error}\`)`) : le
  nouveau code `cashier-shift-already-open` s'affiche donc tel quel (clé
  fournie par `p1-socle`).

### 2.8 `src/components/shell/**` — l'en-tête (D4)

- **Nouveau** composant **serveur** `src/components/shell/current-register-badge.tsx` :
  il lit `getCurrentRegisterForCashier(user.id)` et affiche le nom de la
  caisse **courante** du caissier dans l'**en-tête** de l'application ;
- intégré dans `src/components/shell/app-shell.tsx` ;
- **libellé** : `common.currentRegister` (« Caisse : {name} ») — fourni par
  `p1-socle` ;
- si le caissier **n'a aucun** shift ouvert, le badge **n'affiche rien**
  (pas de « aucune caisse » : le silence est le bon état) ;
- **coût** : une requête **légère** par rendu (`select` de 2 champs, aucun
  montant, aucun mouvement) — ne charge pas `movements` ;
- accessibilité : le badge est du **texte**, pas un bouton ; il ne doit pas
  créer de cible tactile < 48 px.

---

## 3. Preuves à adapter (`src/lib/__tests__/**`)

> Tu es l'auteur de ces deux fichiers : adapte-les, sans affaiblir aucune
> assertion.

**(a) `src/lib/__tests__/p35-scenario-proof.test.ts`** — un cas ouvre un
**second** shift (sur une 2ᵉ caisse) **avec le même acteur** alors que le
premier est encore ouvert : sous D3, c'est désormais **refusé**. **Adapte le
scénario** : **clôturer** le premier shift **avant** d'ouvrir celui de la 2ᵉ
caisse (le scénario « Blind Close sur une 2ᵉ caisse » reste couvert), et
**ajouter** un cas prouvant que l'ouverture d'un second shift pour le même
caissier est **refusée** avec `cashier-shift-already-open`.

**(b) `src/lib/__tests__/p132-register-service.test.ts`** — le cas (i) ouvre
un shift sur une caisse **désactivée** et attend `register-disabled` : l'ordre
des refus le **préserve** (état de la caisse avant état du caissier) —
**vérifie** que le cas reste vert, et **ajoute** un cas prouvant le refus
`cashier-shift-already-open` (second shift du même caissier sur une autre
caisse active).

**(c) `src/lib/__tests__/p35-shift-rules.test.ts`** — preuve **pure** du
garde-fou : elle appartient à `p1-socle` (lot parallèle) qui l'adapte. **Ne
la modifie pas** — mais si tu constates qu'elle bloque, signale-le.

---

## 4. Contraintes

- TypeScript **strict**, zéro `any` implicite, zéro TODO/FIXME/placeholder.
- i18n : **aucun** libellé en dur ; tout texte utilisateur via
  `useTranslations` / `getTranslations` (`I18N-01`…`I18N-04`).
- Ne modifie **pas** : `src/lib/pos-shift.ts` · `src/lib/role-messages.ts` ·
  `src/lib/__tests__/p35-shift-rules.test.ts` · `locales/**` ·
  `src/server/auth/**` · `src/app/admin/**` · `src/components/admin/**` ·
  `src/components/ui/**` · `prisma/**` · `scripts/**` · `docs/**` ·
  les fichiers contractuels (CDC, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`,
  `TEMPLATE_RECU.md`, `PLAN.md`, `SUIVI.md`).
- Aucun commit git.
- Aucun changement de **schéma** (aucune migration).

## 5. Contrôles

```
npx tsc --noEmit        # pour TES fichiers ; les erreurs venant de `p1-socle`
                        # (code d'erreur / type de vue / locales pas encore
                        # livrés) sont ATTENDUES : signale-les, ne les corrige pas
npm run lint
npm run quality:todos
npm run quality:a11y    # le badge de l'en-tête entre dans le relevé
npm run quality:deadcode # le code mort doit rester à 0 (getCurrentOpenShift)
npm test                # la suite complète : les preuves adaptées doivent passer
```

## 6. Rapport (les **4** parties, `AGENTS.md` § 4)

1. Traçabilité (`FCT-201`, `FCT-208`, `RG-020`, `AD-15`, `NFR-01`, `NFR-03`,
   `UI-07`, `NFR-07`, `I18N-01`) → `fichier:ligne`.
2. Commandes exécutées et résultats réels.
3. Écarts et points à valider (notamment : les adaptations de preuve, et ce
   que tu as choisi de ne pas faire).
4. Non fait et raison.
