# Sous-lot `P9.3` — **montée de dépendance** (`next@16.4.6` · React 19)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de `p1-socle`**. Cible **gelée** par le chef de projet le 12/12/2026 : `next@16.4.6`
> (release de correctifs — **même** gain de sécurité que `16.5.0`, **coût de régression nul**).
> Rattachement : `PLAN.md` § Phase 9, sous-lot `P9.3` · cadrage : `docs/MIGRATION_CADRAGE.md`
> · dossier de décision : `docs/MIGRATION_NEXT_16.md`.

## 1. Objectif du lot

**Monter la pile, sans toucher au code applicatif.** Le build est **attendu en échec** : cet
échec est l'**état de départ documenté** (la *baseline* de la migration), pas un défaut à
réparer dans ce lot. La réparation est l'objet des sous-lots `P9.4` (couche requête), `P9.5`
(React 19), `P9.6` (PWA/Serwist).

**Ce que ce lot n'est pas** : il ne « répare » rien. Aucun fichier de `src/**`, `locales/**`,
`prisma/**`, `next.config.mjs`, `vitest.config.ts`, `tests/**`, `scripts/**` ne doit être
modifié.

## 2. Ce que tu dois faire

### 2.1 La montée de dépendance elle-même

Modifier **`package.json`** (et **uniquement** `package.json` + `package-lock.json`) :

| Paquet | Version actuelle | Version cible | Contrainte |
| :--- | :--- | :--- | :--- |
| `next` | `14.2.35` | **`16.4.6`** | **exacte** — version gelée, pas de `^`, pas de `latest` |
| `react` | `18.3.1` | **`19.x`** | dernière **stable** de la série 19 compatible avec `next@16.4.6` |
| `react-dom` | `18.3.1` | **`19.x`** | **même** version que `react` |
| `@types/react` | `18.3.18` | **`19.x`** | aligné sur React 19 |
| `@types/react-dom` | `18.3.5` | **`19.x`** | aligné sur React 19 |

**Les peers sont déjà compatibles** — ne les change pas sans raison, mais **vérifie** et
**rapporte** la résolution :

| Paquet | Version **actuelle** (à ne pas changer sauf raison mesurée) | Peer déclaré |
| :--- | :--- | :--- |
| `next-intl` | `4.15.1` | `next ^12…^16` ✔ · `react … ^19.0.0` ✔ |
| `next-auth` | `5.0.0-beta.32` | `next ^14.0.0-0 \|\| ^15 \|\| ^16` ✔ · `react ^18.2.0 \|\| ^19` ✔ |
| `@serwist/next` | `9.5.15` (dev) | `next >=14.0.0` ✔ · `react >=18.0.0` ✔ |

➜ Si un peer **ne** résout **pas**, ne force rien : **rapporte** le conflit et la version
compatible que tu proposes, et **arrête-toi** pour décision de l'architecte.

**Environnement** : Node **v20.19.4** ≥ `20.9.0` exigé par `next@16` ✔ · npm **10.8.2` ·
PostgreSQL local : `scripts/db.sh start` si besoin.

### 2.2 La **baseline** — l'échec de build **documenté**

C'est le **cœur** du lot. Mesure et consigne **l'échec exact**, de façon **reproductible** :

1. **`npm run build`** (script actuel, tel quel) — capture la sortie **complète** de l'échec
   (première erreur, nombre d'erreurs, type d'erreur).
2. **`npx next build --webpack`** — **la variante cible** : l'arbitrage A du cadrage `P9.1`
   impose de **rester sur webpack** (le pipeline PWA `injectManifest` est **au build** ;
   Turbopack le déplacerait en route handler). Mesure cet échec **aussi**, et **dis-le** :
   c'est lui qui fera la **base de comparaison** de `P9.4`→`P9.8`.
   ⚠️ Le drapeau `--webpack` **n'est pas** dans le script `build` à ce stade : c'est l'objet du
   sous-lot `P9.6` — ici, tu l'invoques **en ligne de commande**, **sans** modifier le script.

Rapporte, pour les **deux** variantes : le **premier message d'erreur**, le **nombre**
d'erreurs, les **fichiers** concernés, et le **temps** de build.

### 2.3 Les mesures d'**avant / après** (l'argument de sécurité)

Le risque `Q-03` portait sur **`next@14.2.35`** (**2** vulnérabilités runtime assumées :
**1** critique · **1** haute). Mesure **avant** (état actuel, avant installation) puis
**après** :

- `npm audit --json` (ou `npm audit`) : **avant** et **après**, avec le **nombre** de
  vulnérabilités et leur **sévérité** ; dis **explicitement** si les **2** vulnérabilités
  runtime de `next@14.2.35` sont **fermées** ;
- `npm ls --all` : **0** entrée `invalid` (le dépôt a déjà eu ce problème — `@types/node`) ;
- la **surface** : nombre de paquets (prod/dev/optional/peer) avant et après.

### 2.4 La suite de tests — le **fait**, pas le correctif

Lance `npm test` **après** la montée. Deux issues possibles :

- **si tout passe** : consigne-le (les tests ne dépendent pas du moteur de build) ;
- **si des tests échouent** (React 19 peut modifier le comportement de rendu, de
  `useTransition`/`startTransition`, des `act`, ou des composants testés) : **consigne le
  décompte exact** (fichiers, tests, message d'erreur) — c'est la **baseline** que `P9.5`
  (migration React 19) devra traiter. **Ne corrige rien** : ce lot ne modifie aucun code.

## 3. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier de `src/**`, `locales/**`, `prisma/**`, `scripts/**`,
  `tests/**`, `docs/**`, `next.config.mjs`, `vitest.config.ts`, `tailwind.config.*`,
  `postcss.config.*`, `eslint.config.*`, `i18n.*` — **seuls** `package.json` et
  `package-lock.json` sont modifiés.
- Tu ne « répares » **pas** le build : aucune correction de code, aucune modification de
  `next.config.mjs` (l'option de config supprimée sera traitée en `P9.4`).
- Tu ne touches pas au **drapeau `--webpack`** du script `build` (sous-lot `P9.6`).
- Tu n'exécutes **pas** `npm audit fix` : tu **mesures** et tu **rapportes** ; un correctif
  hors périmètre (`cross-spawn`, `minimatch`, …) ne fait pas partie de ce lot.
- Tu ne committes pas, tu ne pousses pas.
- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`).

## 4. Dépôts — accord demandé

| Dépôt | Titulaire | Accord demandé |
| :--- | :--- | :--- |
| `package.json` | `architecte` (non attribué dans `AGENTS.md` § 5) | **accordé** pour `P9.3` : **uniquement** les **5** versions listées au § 2.1 — **aucun** autre changement de `package.json` (ni scripts, ni `devDependencies` hors `@types/react*`) |
| `package-lock.json` | `architecte` | **accordé** pour `P9.3` : régénération **conséquence** de la montée |

## 5. Ce que je veux lire dans ton rapport (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : chaque paquet · version **avant** → **après** · raison · contrainte de peer
   vérifiée (`npm ls <paquet>`).
2. **Commandes et résultats, chiffrés** : sortie d'`npm install` (avec les **avertissements**),
   `npm ls --all` (0 `invalid`), `npm run build` (**baseline**, échec complet), `npx next build
   --webpack` (**baseline**, échec complet), `npm test` (résultat exact), `npm audit` **avant /
   après** (le nombre de vulnérabilités **fermées**), `npx prisma validate`.
3. **Écarts et points à valider** : tout ce qui n'a **pas** pu être fait, tout conflit de peer,
   toute hypothèse non vérifiée.
4. **Non fait** : ce qui reste et pourquoi (rattaché à `P9.4` / `P9.5` / `P9.6`).

## 6. Rappel de méthode

- Mesure **avant/après** pour tout : pas d'affirmation non sourcée.
- La **baseline** doit être **rejouable** : donne les **commandes exactes**.
- Si un `npm install` tente de modifier autre chose que les versions visées, **arrête-toi** et
  rapporte (ne force rien).
