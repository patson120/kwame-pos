# Sous-lot `P6.3` — passe de correction finale (révision 3 du dossier de qualité)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Ce que l'architecte a constaté et tranché

La révision 2 de `docs/QUALITE.md` est **exacte sur ses mesures**, mais elle est **périmée sur trois points** que
l'architecte a constatés **en exécution** après sa rédaction :

| # | Constat de l'architecte | Décision |
| :--- | :--- | :--- |
| `A` | `Q-05` (identifiant nommé `any`) : le renommage avait été appliqué dans `src/server/sales/refunds.ts` **seulement**. Un **second** cas subsistait dans `src/server/sales/refund-service.ts` (`findRefundShift`). Il a été **corrigé** par `p3-caisse` (`const any` → `const openShift`, **2 lignes**, aucun changement de comportement). | **`Q-05` est RÉSOLUE** — le dossier doit le constater et le documenter (fichier, ligne, propriétaire). |
| `B` | Le **contrôle `C4`** (`quality:code`) vise la **position de type** et **ne signale pas** un identifiant nommé `any` — comportement voulu (faux positif à éviter, `A3` de la révision 1). Le renommage est donc **stylistique** et **non couvert mécaniquement**. | **Consigné tel quel** : le dossier doit dire explicitement que `C4` **ne** couvre pas ce cas et que la correction relève de la **lecture**, pas du garde-fou. **Aucune extension de `C4` n'est demandée** (elle produirait des faux positifs sur le mot `any` cité dans une chaîne ou un commentaire). |
| `C` | Le §6.3 annonce « **10** auto-corrigées + **2** à la main + **1** manuelle = **13** » pour **12** écarts, et qualifie l'ensemble de « code de production » alors que **4** écarts sont en **code de test** (`Q-08`, `Q-09`). | **Ratification de l'architecte** : la lecture réconciliée fait foi — **12** écarts = **9** réellement auto-corrigées + **3** manuelles (les **2** `void`/`formData`, dont l'auto-correction aurait laissé le paramètre inutilisé, et la **1** déclaration de type explicite de `p41bis-entry.test.ts`, dont l'auto-correction aurait supprimé l'assertion et **cassé le cas `null`** du test) ; **8** écarts en code de production, **4** en code de test. Le dossier doit porter cette ratification **explicitement** (elle transforme `Q-08`/`Q-09` de « à valider » en « **ratifié** »). |

### Autres arbitrages de l'architecte (à consigner dans le dossier)

- **`Q-04`** (périmètre de `C5` — `prisma/seed.ts` utilise `console.log` 4 fois) : **RATIFIÉ**. Le seed est un
  **outil d'amorçage** de base, pas du code applicatif ; son périmètre est une **zone d'exception explicite**, au même
  titre que `scripts/**`. **Aucune modification de `prisma/seed.ts` n'est demandée.**
- **`Q-03`** (2 vulnérabilités résiduelles sur `next@14.2.35`) : **risque assumé** — la majoration vers `16.4.6`
  sort de la pile imposée par le CDC (§ 2). Un **sous-lot de migration** sera proposé au chef de projet **après** le
  sign-off (`P6.4`). Le dossier doit porter cette décision comme **arbitrage de l'architecte**, et non comme un point
  ouvert.
- **`Q-01`** (12 exports morts) : déjà **résolue** — ne change pas.

## 2. Ce que tu dois corriger dans `docs/QUALITE.md`

**Un seul fichier autorisé : `docs/QUALITE.md`** (plus `docs/COUVERTURE.md` si — et seulement si — la couverture
exige d'y refléter un état mesuré qui a changé ; dis-le alors).

1. **En-tête** —Actualise la mention de révision : « **Révision 3** », avec la liste des actions qui l'ont motivée
   (renommage du 2ᵉ `any` par `p3-caisse` ; arbitrage de l'architecte sur `Q-04`, `Q-08`, `Q-09`, `Q-03`).
2. **§ 3.2, cas `A3`** — re-mesure et réécris : le contrôle `C4` **ne signale pas** l'identifiant (faux positif
   évité) ; **les deux** identifiants ont été renommés (`refunds.ts`, `refund-service.ts`) ; il ne reste **plus
   aucun** identifiant nommé `any` dans le code applicatif (le mot ne subsiste que dans un **commentaire JSDoc** et
   dans des **littéraux** — ce qui est **correct**).
3. **§ 3.1, ligne `C4`** — mets à jour le chiffre mesuré.
4. **§ 5** — `Q-05` → **RÉSOLUE** (avec fichier, ligne, propriétaire, date) ; `Q-04` → **RATIFIÉ** ; `Q-08` et `Q-09`
   → **RATIFIÉS** (avec la lecture réconciliée de l'architecte ci-dessus) ; `Q-03` → **arbitrage de l'architecte**
   (risque assumé, migration planifiée après le sign-off).
5. **§ 7 (conclusion)** — mets à jour le verdict et le tableau de rejeu avec les chiffres **re-mesurés** de cette
   révision (notamment le nombre de tests, de fichiers, de preuves).

## 3. Ce que tu dois re-mesurer (tout, sans exception)

Rejoue **en entier** la chaîne de contrôle du § 7 du dossier et **re-measure chaque chiffre** :

```
npx tsc --noEmit && npm run lint && npm run build && npx prisma validate \
  && npm test && npm run test:quality && npm run quality:all && npm run quality:deadcode \
  && npm run db:verify && npm ls && npm ls --all && npm audit
```

**Protocole** : après `npm run build`, redémarrer le serveur (`bash .opencode/serve.sh`) ; après tout
`npm run db:reset`, le redémarrer également. La base doit être démarrée (`scripts/db.sh status`).

**En plus**, et c'est le **cœur de cette passe** : rejoue **la totalité des preuves opt-in** (les **35** fichiers de
preuve HTTP et de performance, ignorés par défaut) contre le serveur de production démarré, en une seule invocation
sans parallélisme entre fichiers :

```bash
env $(grep -rhno "process\.env\[\"[A-Z0-9_]*PROOF[A-Z0-9_]*\"\]" src/lib/__tests__/*.test.ts tests/*.test.ts \
  | sed 's/.*env\["\([^"]*\)"\].*/\1/' | sort -u | sed 's/^/ /;s/$/=1/' | tr -d '\n') \
  npx vitest run --no-file-parallelism
```

Consigne le **nombre exact** de tests passés (attendu : les **1 593**, si et seulement si les **35** fichiers de
preuve sont bien activés) et **le détail** de tout échec. Un fichier de preuve qui échoue est un **défaut** : il est
**interdit** de le laisser en l'état ; diagnose, signale et **n'engagement pas** de commit.

## 4. Interdits (`D1`, `D9`)

- **Tu ne modifies aucun fichier de `src/**`, `prisma/**`, `locales/**`, `package.json`, `package-lock.json`.**
- Tu ne modifies ni `PLAN.md`, ni `SUIVI.md`, ni `AGENTS.md`, ni `CAHIER_DES_CHARGES.md`, ni
  `CRITERES_ACCEPTATION.md`, ni `MASTER_PROMPT.md`, ni `TEMPLATE_RECU.md`.
- Tu ne valides aucun `AC-xx` et tu ne modifies aucun verdict des **16** `AC` ni des **133** exigences.
- Tu ne committe pas.
- **Zéro nouvelle dépendance npm** ; **zéro placeholder**, **zéro `TODO`**, **zéro `FIXME`**, **zéro code mort** dans
  tes apports.
- Les motifs de tes propres scripts doivent rester **assemblés à l'exécution** (non-auto-déclenchement).

## 5. Rapport (4 parties — `AGENTS.md` § 4)

1. **Tableau de traçabilité** : `NFR-05` `AC-14` `I18N-03` `NFR-07` → `fichier:ligne` → ce qui est implémenté ou
   **prouvé**.
2. **Commandes exécutées et résultats chiffrés** (y compris la chaîne complète et les **35** preuves opt-in).
3. **Écarts et points à valider** (gravité + propriétaire) — et l'état final de `git status --porcelain`.
4. **Non fait** : ce qui reste et la raison.
