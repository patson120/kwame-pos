# Brief `P13.5` — `p1-socle` — consolidation par caisse (écran d'administration)

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Sous-lot `P13.5` — phase 13. Lot **parallèle** de `p3-caisse` (la lecture).

---

## 0. Mandat

L'écran `/admin/registers` (livré en `P13.3`) doit devenir la **console de
consolidation par caisse** : l'admin y voit, **pour chaque caisse**, son état,
son **CA encaissé**, son **nombre de shifts** et son **dernier fond déclaré**.

Tu ne livres **pas** la lecture serveur (`p3-caisse`, en parallèle) : tu
consommes le contrat ci-dessous.

---

## 1. Contrat de données (livré par `p3-caisse`, **en parallèle**)

`listRegistersForAdmin()` (`src/server/cash/shifts.ts`) renvoie, par caisse :

| Champ | Type | Signification |
| :--- | :--- | :--- |
| `id` · `name` | `string` | identité |
| `isActive` | `boolean` | caisse **active** ou **désactivée** |
| `hasOpenShift` | `boolean` | un shift est ouvert sur cette caisse |
| `shiftCount` | `number` | nombre de shifts portés par la caisse |
| `salesCount` | `number` | nombre de ventes **encaissées** |
| **`isOpen`** | `boolean` | *(nouveau)* caisse **ouverte** ou **fermée** |
| **`salesTotal`** | `string` | *(nouveau)* **CA encaissé** — cumul des ventes `PAID`, **chaîne décimale exacte** |
| **`lastDeclaredFloat`** | `string \| null` | *(nouveau)* **dernier fond déclaré** (null si la caisse n'a jamais porté de shift) |

> Les montants sont des **chaînes décimales** (`"12500.00"`) : affiche-les
> avec `formatFCFA()` (`src/lib/format.ts`), **jamais** par `Number()` — pas
> de `Float` (`RG-014`). Chiffres **tabulaires** (`tabular-nums`, `UI-04`).

---

## 2. Livrables — dépôts `src/app/admin/**`, `src/components/admin/**`, `locales/**`

### 2.1 `src/components/admin/register-admin.tsx` — la console

Complete la liste des caisses avec les **quatre** consolidation :

| Information | Rendu | Contrainte |
| :--- | :--- | :--- |
| **État** | badge | **ouverte** (shift ouvert) · **fermée** · **désactivée** — l'information **texte** ne repose **jamais** sur la seule couleur (`RG-003`) |
| **CA encaissé** | montant `formatFCFA(salesTotal)` | `tabular-nums` ; cumul **total** (hors période) — le libellé le dit |
| **Nombre de shifts** | nombre | déjà disponible (`shiftCount`) — l'affiche |
| **Dernier fond déclaré** | montant `formatFCFA(lastDeclaredFloat)` | « — » si `null` |

Contraintes :

- le **design system** est respecté (primitives `src/components/ui/**`,
  surfaces et rayons par rôle — `CDC v2.32` § 4.3) ; **une seule** action
  primaire par écran (la création) ;
- **cibles tactiles ≥ 48 × 48 px** (`UI-07`, `NFR-07`) ; contrastes **AA** ;
- **la suppression reste absente** (`FCT-207`) : aucune action de suppression,
  ni bouton grisé ;
- le tri / la liste restent **lisibles** : la console ne doit pas devenir un
  tableau à 8 colonnes illisible sur un téléphone (une boutique est un
  terrain) — pense **carte** sur mobile, **lignes** sur desktop, ou toute
  disposition qui préserve la lecture à une main (`NFR-07`).

### 2.2 `locales/fr.json` + `locales/en.json` — namespace `registers`

**Parité stricte** FR/EN. Clés **nouvelles** attendues :

| Clé | Sens |
| :--- | :--- |
| `registers.columns.*` | les en-têtes de la console (état · CA encaissé · shifts · dernier fond déclaré) |
| `registers.state.open` · `registers.state.closed` · `registers.state.disabled` | les trois états |
| `registers.hints.*` | la précision « cumul total, hors période » et « hors remboursements » |
| `registers.value.none` | le tiret « — » quand il n'y a pas de fond déclaré |

> `p3-caisse` a peut-être besoin d'**une** clé pour le marqueur « désactivée »
> du filtre de l'historique (son dépôt) : **ajoute-la** s'il te la signale
> (c'est ton dépôt `locales/**`) — **parité stricte obligatoire**.

---

## 3. Invariants à **ne pas** casser

- **Le Rapport Z est inchangé** (`FCT-204`, déjà nominatif) — tu n'y touches pas.
- **L'historique des shifts ne masque aucune caisse** : une caisse
  **désactivée** reste listée (elle a servi) — `p3-caisse` s'en charge côté
  serveur ; côté interface, ne filtre **jamais** la liste des caisses par
  état.
- **La route reste protégée** par `cashRegisters` (middleware + revérification
  serveur dans la page) — inchangé.
- Les actions de la console (créer · renommer · désactiver · réactiver)
  passent **exclusivement** par les 4 Server Actions existantes : **aucune**
  nouvelle Server Action, **aucune** écriture directe.

---

## 4. Contraintes

- TypeScript **strict**, zéro `any` implicite, zéro TODO/FIXME/placeholder.
- i18n : **aucun** libellé en dur ; le nom d'une caisse est une **donnée**.
- Ne modifie **pas** : `src/server/cash/**` · `src/app/(pos)/**` ·
  `src/components/pos/**` · `src/components/shell/**` · `src/lib/**` ·
  `src/server/auth/**` · `prisma/**` · `scripts/**` · `docs/**` ·
  les fichiers contractuels (CDC, `CRITERES_ACCEPTATION.md`,
  `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`, `PLAN.md`, `SUIVI.md`).
- Aucun commit git.

## 5. Contrôles

```
npx tsc --noEmit         # les erreurs venant de `p3-caisse` (champs pas encore
                         # livrés) sont ATTENDUES : signale-les, ne les corrige pas
npm run lint
npm run quality:todos
npm run quality:a11y     # 0 anomalie (l'écran entre dans le relevé)
npm run build            # exit 0
```

## 6. Rapport (les **4** parties, `AGENTS.md` § 4)

1. Traçabilité (`FCT-206`, `FCT-207`, `FCT-210`, `UI-04`, `UI-07`, `NFR-07`,
   `RG-029`, `I18N-01`, `I18N-03`) → `fichier:ligne`.
2. Commandes exécutées et résultats réels.
3. Écarts et points à valider.
4. Non fait et raison.
