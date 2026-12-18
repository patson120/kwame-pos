# Sous-lot `P9.2 bis` — **corrections des anomalies préexistantes du CDC** (vérification + liste de hunks)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Lot de l'architecte** (le CDC est un fichier **contractuel** : `AGENTS.md` § 2 — *un sous-agent
> ne le modifie jamais*). Ta mission est une **vérification** : établir la liste **définitive**
> des corrections à apporter au CDC, afin qu'elles soient appliquées **sans trou**.

## 1. Contexte

Le sous-lot `P9.2` (✅ le 18/12/2026) a appliqué et ratifié l'**amendement CDC `v2.30`**
(la pile imposée passe à `next@16.4.6` + React 19). Sa vérification exhaustive
(`.opencode/p92-amendment-hunks.md`, **979** lignes, ton travail) a fait apparaître, en
complément, **10 anomalies préexistantes** du CDC — **héritées**, non créées par `v2.30` :
compteurs périmés, doublon de ligne, versions de schéma périmées, numérotation de section,
feuille de route arrêtée aux phases 1 → 6.

Le chef de projet a tranché (`P9.2`, point `Q-8`) : ces anomalies sont corrigées dans un
**sous-lot distinct** (`P9.2 bis`), **documentation seule**. C'est le lot que tu vérifies.

**État courant (après `P9.2`)** — `CAHIER_DES_CHARGES.md` en **v2.30** ;
`MASTER_PROMPT.md`, `CRITERES_ACCEPTATION.md`, `AGENTS.md`, `PLAN.md` alignés ;
`docs/**` recalé.

## 2. Ce que tu dois produire

### 2.1 L'inventaire des anomalies — **exhaustif**, avec `fichier:ligne`

**Candidats déjà relevés** (numéros de lignes du fichier **courant**, à revérifier) :

| ID | Candidat | Anomalie pressentie |
| :--- | :--- | :--- |
| `A1` | `CAHIER_DES_CHARGES.md:1543` | « **Rappel des 14 critères de recette** » — il y a **16** critères (`AC-01` → `AC-16`) |
| `A2` | `CAHIER_DES_CHARGES.md:~1743` (livrable `6.9`) | détail « **14/14** » — il y a **16** critères |
| `A3` | `CAHIER_DES_CHARGES.md:1567` | « **120 exigences** » — le CDC en compte **133** (`§ 16.9`) |
| `A4` | `CAHIER_DES_CHARGES.md:~1564` | **doublon** : `| AC-15 | … |` apparaît **deux fois** dans le tableau des critères (le tableau doit en compter **16**, pas **17** lignes) |
| `A5` | `CAHIER_DES_CHARGES.md:137` (sommaire) | « 12. Schéma de base de données complet (Prisma **v2.5** ») — le schéma est en **Prisma v2.14** (`§ 12`) |
| `A6` | `CAHIER_DES_CHARGES.md:~1602` (livrable `1.2`) | « Schéma Prisma **v2.2** » — périmé depuis `v2.4` ; le schéma est en **v2.14** |
| `A7` | `CAHIER_DES_CHARGES.md:141` (sommaire) et `:1572` (titre du § 16) | « Feuille de route de développement (PHASES 1 → **6**)」 — le projet est en **phase 9** (`PLAN.md`) |
| `A8` | `CAHIER_DES_CHARGES.md` § 16 | les **phases 7, 8 et 9** (créées sur mandat du chef de projet) sont **absentes** de la feuille de route contractuelle |
| `A9` | `CAHIER_DES_CHARGES.md` § 16 | **numérotation** : `16.11` (rattachement route → permission) est physiquement **placé avant** `16.9` (matrice de couverture) et le **§ 16.10** **n'existe pas** — un numéro est donc vacant |
| `A10` | renvois « **§ 2** » visant la pile | reliquat de renvois (le § 2 est le **glossaire** ; la pile imposée est au **§ 4**) |

➜ Pour **chaque** candidat : `fichier:ligne` · extrait exact · **anomalie confirmée ou infirmée** ·
**correction minimale** proposée (texte « avant » / texte « après », **par ancre unique**) ·
**risque** de la correction (notamment : un renumérotage de section **casse** des renvois — à
**mesurer**, pas à supposer).

➜ **Balayage complémentaire obligatoire** : cherche **tous** les autres compteurs et
références périmés du CDC, sur les axes : `14` / `15` / `120` / `128` (exigences) ·
`Prisma v2.x` · `PHASES 1 →` · `§ 2` (pile) · doublons de ligne `| AC-xx |` ·
`RG-xxx` / `FCT-xxx` / `NFR-xx` / `UI-xx` / `I18N-xx` / `SEC-xx` / `CTX-xx` **dupliqués** ·
sections numérotées **vacantes ou désordonnées**. Chaque trouvaille est une anomalie
**nouvelle** (`A11`, `A12`, …) — ou une **infirmation** que le candidat est déjà traité.

### 2.2 La **liste définitive des hunks** — prête à appliquer

Pour chaque hunk : le **fichier**, la **ligne exacte** (relevée sur le fichier réel),
l'**ancre** (texte de recherche, **unique** — vérifie par `rg -cF`), le « avant », le « après »,
la **justification**, et le **contrôle de non-régression** (ce que le hunk ne doit **pas**
casser : un renvoi, un compteur, une exigence).

➜ **Spécificité `A8`** : propose la **forme exacte** de l'ajout des phases 7 → 9 au § 16
(sous-sections `16.10` ? tableau de synthèse ?), **sans renuméroter** les sections existantes
et **sans** casser les renvois en vigueur (`§ 16.9` est cité partout : `AGENTS.md`, `docs/**`,
`scripts/check-coverage.ts`…). Justifie l'emplacement retenu.

➜ **Spécificité `A9`** : propose le **traitement minimal** du désordre `16.11` / `16.9` et du
numéro vacant `16.10` — **rappel** : `FCT-105` et d'autres exigences renvoient à `§ 16.11` :
**mesure** le nombre de renvois à `16.11`, `16.9`, `16.10` dans tout le dépôt avant de
proposer quoi que ce soit.

➜ **Spécificité `A4`** : indique **quelle** des deux lignes `AC-15` est celle à conserver
(celle qui porte la formulation la plus complète et cohérente avec `CRITERES_ACCEPTATION.md`)
et **justifie**.

### 2.3 Le **contrôle de cohérence** — **chiffré**

- **aucun** compteur global modifié : **133** exigences · **16** `AC` · détail par phase du § 16.9 ;
- **aucun** changement de schéma : § 12 intact, Prisma **v2.14**, `AuditLog` append-only ;
- **aucune** exigence nouvelle, modifiée ou supprimée (les **4** anomalies `A1`–`A3` sont des
  **rappels de compteur**, pas des exigences) ;
- **aucun** renvoi interne cassé (sections, lignes du § 16.9, tableau d'historique) ;
- **version** du CDC : le passage `v2.30` → **`v2.31`** est-il **justeifié** ? (corrections
  documentaires sur un document contractuel : quelle ligne d'historique, quelle date ?) Si tu
  estimes que **rien** ne justifie un bump de version, dis-le et dis ce qu'il faut faire à la
  place.

### 2.4 Le **fichier de sortie**

- **`.opencode/p92bis-amendment-hunks.md`** (**créé**) — l'inventaire, la liste définitive des hunks
  et le contrôle de cohérence, dans un format **directement applicable** par l'architecte
  (mêmes conventions que `.opencode/p92-amendment-hunks.md` : ancre unique, « avant »/« après »,
  justification, contrôle de non-régression).
- **Rapport** (4 parties, `AGENTS.md` § 4) : traçabilité · commandes et résultats · écarts et
  points à valider · non fait.

## 3. Ce que tu ne fais pas

- Tu **ne modifies aucun** fichier **contractuel** (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`) — le CDC ne s'applique qu'après **ratification humaine**, par l'architecte.
- Tu **ne modifies aucun** fichier de `src/**`, `prisma/**`, `locales/**`, `next.config.mjs`,
  `package.json`, `package-lock.json`, `scripts/**`, `tests/**`, `docs/**`.
- Tu **n'appliques** pas les corrections, même partiellement — **rien** n'est écrit dans le CDC.
- Tu ne modifies **aucun** verdict des **16 `AC`** ni des **133** exigences.
- Tu ne modifies **pas** `docs/**` : le recalage des renvois `docs/**` rendus faux par ces
  corrections se fera **après** application, dans une passe **bornée** dédiée.
- Tu ne committes pas, tu ne pousses pas.

## 4. Accord de dépôt demandé

| Dépôt | Titulaire | Accord demandé |
| :--- | :--- | :--- |
| `.opencode/p92bis-amendment-hunks.md` (**création**) | `architecte` | **accordé** : **création** du fichier d'inventaire et de hunks — périmètre **strictement borné** à ce fichier |

## 5. Contrôles à exécuter (rapportés **chiffrés**)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:all` (les **8** garde-fous) · `npm run db:verify` (**137/137**) ·
`npm run quality:docs` — tes recherches `rg` sont également **rapportées** (commandes exactes +
sorties), pour que l'inventaire soit **reproductible** par un tiers.

## 6. Ce que je veux lire dans ton rapport

1. Pour **chaque** candidat `A1` → `A10` : **confirmé / infirmé**, avec `fichier:ligne` et la
   **correction minimale** proposée — ou la raison de l'infirmation.
2. Les **anomalies nouvelles** trouvées par ton balayage.
3. Le **contrôle de cohérence chiffré** (§ 2.3).
4. Les **points à trancher** — notamment `A8` (forme de l'ajout des phases 7 → 9), `A9`
   (désordre de numérotation) et la **version** du CDC (`v2.31` ou non).
