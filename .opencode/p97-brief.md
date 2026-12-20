# Sous-lot `P9.7` — **revalidation complète** sur la pile `next@16.4.6`

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de `p6-recette`** (runner `scripts/**`, `tests/**`, `docs/**`) — l'architecte participe à la
> **lecture des résultats**.

## 1. Contexte

La pile est migrée : `next@16.4.6` + React 19.3.1 (`P9.3` ✅ `P9.4` ✅ `P9.5` ✅ `P9.6` ✅) ·
build **vert** · `tsc` **0** · `lint` **0** · suite **1 423** verts.

Le **cadrage** (`P9.1`) a **gelé les invariants** de revalidation — ce sont eux que tu dois
rejouer :

| Invariant gelé | Valeur de référence |
| :--- | :--- |
| Les **8** garde-fous de qualité | `npm run quality:all` → **exit 0**, **0** anomalie chacun |
| Suite de tests | **1 423** verts · **248** ignorés · **1 671** tests · **0** échec |
| Campagne de preuve | **42** entrées `*_PROOF` + **4** décalages d'horloge = **46** itérations, **toutes vertes**, `db:verify` **137/137** après **chacune** |
| Base de données | `npm run db:verify` → **137/137** |
| Code livré | **0** `TODO` / `FIXME` / `placeholder` · **133** exigences · **16** `AC` |

**La question du lot** : *la pile migrée produit-elle **exactement** le même comportement que la
pile `next@14.2.35` livrée ?* — réponse **mesurée**, pas supposée.

## 2. Ce que tu dois faire

### 2.1 Les **8** garde-fous

`npm run quality:all` → **exit 0**, **0** anomalie sur chacun des **8** (`todos` · `coverage` ·
`security` · `a11y` · `code` · `deadcode` · `docs` · `actions`). Rapporte le **décompte** de
chaque garde-fou (entrées, anomalies) et les **compteurs** qu'ils affichent (ex. `coverage` :
CDC **133** exigences, §16.9 détail **133**, `docs/COUVERTURE.md` **133** lignes ; `a11y` :
**280** cibles conformes, **0** réserve ; `security` : inventaire **41** actions, **0** ⚠️).

### 2.2 La suite de tests

`npm test` → **1 423** verts / **248** ignorés / **1 671** tests / **0** échec. Rapporte la
**durée** (elle sera **comparée** à la référence `P9.1` : médiane **68,75 s**, amplitude
**6,64 s** — la machine peut être plus ou moins rapide : **signale** si la durée sort de
l'amplitude, en mesurant **à Several reprises** si nécessaire).

### 2.3 La **campagne complète** — le cœur du lot

```bash
PREBUILD=1 scripts/replay-proofs.sh
```

- **46** itérations (**42** entrées `*_PROOF` + **4** décalages d'horloge) ;
- `db:verify` **137/137** après **chacune** ;
- **toutes** vertes ;
- **durée** mesurée (référence `P9.1` : **9 min 49 s** — sur la pile migrée, la compilation est
  différente : **mesure**, ne compare pas paroiellier).

⚠️ **Deux précautions** :
1. la campagne **réinitialise la base** à chaque itération (c'est le protocole) : **n'exécute
   aucune autre opération** sur la base pendant qu'elle tourne ;
2. le runner **propage `BASE_URL`** vers les **36** variables d'URL des preuves (variable
   **explicite prioritaire**) : tu peux donc jouer sur un port **≠ 3000** — mais **un seul**
   serveur de production à la fois.

**Rapporte**, pour **chaque** itération : le **nom** de la preuve, le **nombre de tests** verts,
le **nombre** de tests rouges, le résultat de `db:verify` (**137/137** ou non) — sous forme de
**tableau récapitulative**, pas seulement d'un « tout est vert ». Les journaux détaillés sont
produits par le runner dans `$LOG_DIR` (`.opencode`, ignoré par Git) — **conserve-les** et
**cite** les journaux dans ton rapport.

### 2.4 Les **2** réserves de terrain — **NE PAS** les simuler

`AC-01` (geste humain d'une vente complète) et `AC-13` (installation PWA + lancement hors-ligne
sur poste **Android réel**) sont des **réserves humaines** : elles ne sont **pas** mesurables
par une machine et l'outillage du projet **ne comporte aucun navigateur piloté**.

➜ **Interdit** de les « valider » par simulation, par proxy ou par extrapolation.
➜ Ta mission : **préparer la base de comparaison** et **constater** leur état :
- le **protocole** est prêt (`docs/RECETTE_TERRAIN.md` — § 4 : préalables et pas-à-pas ; § 7 :
  « *le protocole ne lève rien, tout seul* ») ;
- la **pile migrée** change-t-elle **quelque chose** au protocole ? (ex. : le build est désormais
  sous webpack **explicite** ; le Service Worker est produit par `npm run build` — **mesure**
  ce qui est **observable** et **consigne** ce qui ne l'est pas) ;
- le **relevé** reste à faire **par le receveur**, sur le poste réel.

### 2.5 La **base de comparaison**

Le dossier de cadrage `docs/MIGRATION_CADRAGE.md` (§ 6) et le dossier de décision
`docs/MIGRATION_NEXT_16.md` portent l'**état de référence** de la pile `next@14.2.35`. Compare
**explicitement** ce que tu observes avec cette référence, **entrée par entrée** :
- **42** entrées de campagne : même **nombre** de tests verts, mêmes **verdicts** ?
- **4** décalages d'horloge : idem ?
- **8** garde-fous : mêmes compteurs ?
- suite : mêmes **1 423** verts ?

**Tout écart** (nombre de tests différent, verdict inversé, compteur modifié) doit être
**isolé et signalé** — c'est le **résultat** de la migration.

## 3. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier de `src/**`, `prisma/**`, `locales/**`,
  `next.config.mjs`, `tsconfig.json`, `package.json` — la revalidation **constate**, elle ne
  **corrige** pas. Si tu constates un défaut, tu le **remontes** (il sera traité dans un lot
  dédié) — tu ne le **caches** pas et tu n'affaiblis **aucune** assertion.
- Tu ne modifies **pas** `scripts/replay-proofs.sh` (sauf **correction d'un défaut de
  fonctionnement** du runner, à **signaler**) ni les fichiers de preuve.
- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`) ni les **verdicts** des **16 `AC`** ni des **133** exigences — le **bloc
  de signature § 7** de `docs/SIGNOFF.md` reste **INTACT** (non coché).
- Tu ne committes pas, tu ne pousses pas.

## 4. Contrôles à exécuter (rapportés **chiffrés**)

`npm run quality:all` (**exit 0**) · `npm test` (**1 423** / **0** échec) ·
`PREBUILD=1 scripts/replay-proofs.sh` (**46/46** vertes, `db:verify` **137/137** après chacune) ·
`npm run db:verify` (**137/137**) · `npx tsc --noEmit` (**0**) · `npm run lint` (**0**) ·
`npm run build` (**exit 0**, `public/sw.js` produit) · `npm run quality:todos` (**0**) ·
`npx prisma validate` (**valide**).

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : invariant gelé → **mesure** → **verdict** (identique / écart) ;
2. **Commandes et résultats chiffrés** + le **tableau des 46 itérations** (preuve, tests verts,
   tests rouges, `db:verify`) + la **durée** de la campagne ;
3. **Écarts et points à valider** : tout écart avec la référence `P9.1`, et l'état des **2**
   réserves de terrain ;
4. **Non fait** : ce qui reste et pourquoi.
