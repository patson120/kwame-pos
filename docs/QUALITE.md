# Dossier de qualité — KWAMÉ POS Super-App

> **Sous-lot** `P6.3` — contrôle qualité (0 marqueur de chantier, code sans code mort) ·
> **Livrables CDC** 6.6 (contrôle qualité) et 6.7 (recette qualité) ·
> **Exigences** `NFR-05`, `AC-14`, `I18N-03`, `NFR-07` ·
> **Agent** `p6-recette` · **Base de l'audit** : commit `9f2656e` + les apports de `P6.3`.
>
> **Révision 7** — établie par la **passe de mise en cohérence documentaire**
> du sous-lot `P8.4` (*traçabilité de la décomposition de carton*, livrée par
> `p2-stock`) : (1) les **compteurs périmés** de ce dossier ont été
> **re-mesurés** le **2026-12-12** (§ 1.1, § 3.1, § 7.1, § 7.3) — l'écart de
> volume porte sur les **deux** fichiers livrés par `P8.4`
> (`src/server/stock/pack-breakdown-audit.ts` et
> `src/lib/__tests__/p84-pack-breakdown-proof.test.ts`) : **609** fichiers
> parcourus, **576** fichiers de code, **567** modules, **1 925** exports,
> **484** exports sans consommateur, **411** modules applicatifs, **553** modules
> analysés par `quality:actions` ; (2) le compteur des **fichiers de preuve**
> cités passe de **190** à **192** : les cellules « Preuve » de `SEC-01`,
> `FCT-503` et `RG-002` citent désormais la preuve `P84`
> (`docs/COUVERTURE.md` § 16) ; (3) la **répartition** de l'inventaire
> anti-fraude passe de **40 ✅ · 1 ⚠️ · 0 ❌** à **41 ✅ · 0 ⚠️ · 0 ❌** (réserve
> `AN-P6.2-1b` **clôturée** — `docs/DURCISSEMENT.md` § 7).
> **Aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` :
> **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** /
> **0 ❌**) : les **8** garde-fous sont à **0 anomalie**, le **code mort** reste
> à **0**, la **couverture** reste à **133/133**.
>
> **Révision 6** — établie par la **passe de mise en cohérence documentaire**
> du sous-lot `P8.3` (2ᵉ passe, après la livraison de l'audit) : (1)
> l'architecte a **câblé** le garde-fou de l'audit du manifeste d'actions —
> `quality:actions` (`tsx scripts/audit-action-manifest.ts`) — et l'a **ajouté
> à la chaîne unique** `quality:all`, qui enchaîne désormais les **huit**
> garde-fous du dépôt (`todos` → `coverage` → `security` → `a11y` → `code` →
> `deadcode` → `docs` → **`actions`**) ; (2) **tous les compteurs périmés** de
> ce dossier ont été **re-mesurés** le **2026-12-11** (§ 1.1, § 2.3, § 3.1,
> § 7.1, § 7.2, § 7.3) ; (3) `npm audit` remonte aujourd'hui **4**
> vulnérabilités et non **3** : la quatrième (`minimatch@11.0.9`, **faible**)
> est tirée par `glob@14.0.6` (**build** Serwist) et par `@typescript-eslint`
> (**développement**) — **aucune exposition** de runtime : elle est
> **consignée** (§ 6.2) ; (4) le compteur des **fichiers de preuve** cités
> passe de **187** à **190** : les cellules « Preuve » de `SEC-01`, `SEC-04`
> et `NFR-05` citent désormais l'audit du manifeste d'actions
> (`docs/COUVERTURE.md` § 15). **Aucun verdict** de critère ni d'exigence
> n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133**
> exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) : les **8** garde-fous sont à
> **0 anomalie**, le **code mort** reste à **0**, la **couverture** reste à
> **133/133**.
>
> **Révision 5** — établie par la **mise à jour documentaire du sous-lot
> `P7.5`** (*durcissement de la surface d'attaque locale*) : (1) la famille
> « **déni de service non authentifié** » n'est plus une **exposition
> ouverte** : elle est **bornée** par **deux** bornes **complémentaires** — la
> borne de **traitement** (**256 Kio**, `experimental.serverActions.bodySizeLimit`)
> et la borne de **réception** (**1 Mio**, middleware, sur l'en-tête
> `Content-Length`) — et par le **refus de méthode** (`405` JSON + en-tête
> `Allow`) ; le **vecteur non couvert** — le corps en **transfert par morceaux**
> — et le statut **`500`** du framework sont **consignés tels quels** (§ 6.2.1) ;
> (2) **tous les compteurs périmés** de ce dossier ont été **re-mesurés** le
> **2026-12-03** (§ 1.1, § 2.3, § 3.1, § 3.2, § 4, § 5, § 6, § 7.1, § 7.2) ;
> (3) `npm audit` remonte
> aujourd'hui **3** vulnérabilités et non **2** : la troisième
> (`cross-spawn`, **critique**) est une dépendance de **développement**
> (`eslint`) et son avis ne vise que **Windows** — le déploiement est
> **Linux** ; l'analyse d'exposition de `next@14.2.35` est **précisée** sur la
> seule famille « **déni de service non authentifié** » — désormais **bornée**
> (§ 6.2.1) — les autres familles étant **inchangées** (§ 6.2).
> **Aucun verdict** de critère ni d'exigence n'est modifié (**16**
> `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** /
> **5 ⚠️** / **0 ❌**) : les **7** garde-fous de l'époque restent à
> **0 anomalie** — la chaîne en compte **huit** depuis la révision 6 (§ 2.3) —,
> le **code mort** reste à **0**, la **couverture** reste à **133/133**.
>
> **Révision 4** — établie par le sous-lot `P6.4` (documentation & sign-off),
> **après arbitrage de l'architecte** : (1) `quality:all` est devenue la
> **chaîne unique** et enchaîne désormais les **sept** garde-fous du dépôt
> *à cette date* (`todos` → `coverage` → `security` → `a11y` → `code` →
> `deadcode` → `docs`), le garde-fou `quality:docs` — livré par `P6.4` — y
> étant intégré ; (2) les **compteurs de périmètre** ont été **re-mesurés** puis
> mis à jour : **593 → 594** fichiers parcourus, **560 → 561** fichiers de
> code, **551 → 552** modules analysés — l'écart de **+1** sur chacun
> étant la conséquence mécanique de l'ajout de `scripts/check-docs.ts` ;
> (3) le § 2.3 et le § 7 ont été réécrits pour refléter la chaîne à
> **sept** garde-fous *de l'époque* (elle en compte **huit** depuis la
> révision 6). **Aucun verdict de ce dossier n'est modifié** : les
> **7** garde-fous restent à **0 anomalie**, le **code mort reste à 0**, la
> **couverture reste à 133/133**, les **2** vulnérabilités restent **assumées**
> (§ 6.2). Les chiffres de performance, de sécurité et d'accessibilité sont
> inchangés : leurs ré-mesures sont consignées dans leurs propres dossiers
> (`docs/PERFORMANCE.md`, `docs/ACCESSIBILITE.md`).
>
> **Révision 3** — établie **après** la **passe de correction finale**
> diligentuée par l'architecte (`.opencode/p63-corrections.md`) :
> (1) le **renommage du 2ᵉ identifiant** `any` par `p3-caisse`
> (`src/server/sales/refund-service.ts` : `const any` → `const openShift`, 2
> lignes, aucun changement de comportement) ; (2) l'**arbitrage de
> l'architecte** sur `Q-04` (périmètre de `C5`), `Q-08` et `Q-09`
> (arithmétique et qualification des **12** écarts de lint) et `Q-03`
> (vulnérabilités résiduelles sur `next@14.2.35` — risque **assumé**) ;
> (3) la **neutralisation du JSDoc** du contrôle `C4` dans
> `scripts/check-code-quality.ts` (autorisation explicite de l'architecte) :
> le renvoi **périmé** à un chemin de fichier et l'orthographe littérale du nom
> du type interdit ont été retirés — **aucune** modification de logique
> (§ 2.1).
> **Toutes les mesures de ce dossier ont été rejouées** à cette occasion :
> chaîne de contrôle complète (§7) **et** rejeu **intégral** des **35**
> fichiers de preuve opt-in contre le serveur de production démarré.
> Aucun chiffre n'est repris d'une version antérieure.
>
> **Révision 2** — établie après deux actions de l'architecte :
> (1) la **montée des dépendances** de développement (`postcss`, `eslint`,
> `typescript-eslint`, `tsx`, `@types/node`, `vitest`) et (2) la **suppression
> des 12 exports morts** par leurs propriétaires respectifs.

Ce dossier est le **document de clôture de la recette qualité**. Il dit ce qui a
été mesuré, comment, avec quels chiffres, et ce qui reste à faire. Aucun
chiffre n'y est estimé : tout nombre provient d'une exécution rapportée ici.

---

## 1. Périmètre

### 1.1 Ce qui est analysé

| Périmètre | Élément | Volume mesuré |
| :--- | :--- | :---: |
| Garde-fou `quality:code` | fichiers parcourus dans le dépôt livrable | **609** fichiers |
| Garde-fou `quality:code` | fichiers porteurs de code (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.mts`, `.cts`) | **576** fichiers |
| Audit `quality:deadcode` | modules du programme TypeScript (`tsconfig.json`) | **567** modules |
| Audit `quality:deadcode` | exports examinés | **1 925** exports |
| Garde-fou `quality:coverage` | exigences du CDC (§16.9) | **133** exigences |
| Garde-fou `quality:security` | modules applicatifs analysés | **411** modules |
| Audit `npm ls --all` | entrées de l'arbre de dépendances | **870** lignes |
| Audit `npm audit` | dépendances inspectées | **482** (220 production · 227 développement · 90 optionnelles · 1 pair) |

> **Volumes re-mesurés le 2026-12-12** (sous-lot `P8.4` — *traçabilité de la
> décomposition de carton*, puis passe de mise en cohérence documentaire) :
> `quality:code` → **609** fichiers parcourus · **576** fichiers de code ;
> `quality:deadcode` → **567** modules · **1 925** exports ;
> `quality:security` → **411** modules applicatifs ; `npm ls --all` →
> **870** lignes, **0** `invalid`, **0** `missing`, **0** `extraneous` ;
> `npm audit` → **482** dépendances inspectées, **4** vulnérabilités
> (**2 critiques** · **1 haute** · **1 faible** — § 6.2).
>
> **L'écart de volume** porte sur les **deux** fichiers livrés par le sous-lot
> `P8.4` (`src/server/stock/pack-breakdown-audit.ts` et
> `src/lib/__tests__/p84-pack-breakdown-proof.test.ts`) : **+2** fichiers de
> code, **+2** modules, **+6** exports examinés (**1 919 → 1 925**),
> **+1** export « sans consommateur » (**483 → 484**), **+1** module analysé
> par `quality:security` (**410 → 411**). La **passe documentaire** du
> **2026-12-12**, elle, n'ajoute **aucun fichier** de code.
>
> **Volumes re-mesurés le 2026-12-11** (passe de mise en cohérence
> documentaire `P8.3`) :
> `quality:code` → **607** fichiers parcourus · **574** fichiers de code ;
> `quality:deadcode` → **565** modules · **1 919** exports ;
> `quality:security` → **410** modules applicatifs ; `npm ls --all` →
> **870** lignes, **0** `invalid`, **0** `missing`, **0** `extraneous` ;
> `npm audit` → **482** dépendances inspectées, **4** vulnérabilités
> (**2 critiques** · **1 haute** · **1 faible** — § 6.2).
>
> Les volumes `quality:code` et `quality:deadcode` ont **progressé** depuis le
> relevé du 2026-12-03 : **+3** fichiers de code pour le sous-lot `P8.2`
> (trois preuves sous `src/lib/__tests__/`), **+2** pour le sous-lot `P8.3`
> (`scripts/audit-action-manifest.ts`, `tests/p83-action-manifest-http.test.ts`)
> et **+1** document Markdown pour le sous-lot `P8.1`
> (`docs/RECETTE_TERRAIN.md`) puis `P8.3` (`docs/MANIFESTE_ACTIONS.md`).
> **Aucun** export examiné n'a été ajouté : le compteur des **1 919** exports
> est **inchangé**. La passe documentaire du **2026-12-11** n'a ajouté
> **aucun fichier** : les compteurs ci-dessus sont donc **identiques** à ceux
> du relevé du **2026-12-10**.

### 1.2 Ce qui est exclu, et pourquoi

| Exclusion | Raison |
| :--- | :--- |
| `*.md` (documents contractuels et guides) | un document **énonce** la règle sans contenir de code : `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md` et ce dossier sont exclus du comptage des marqueurs. **Ce sont les mêmes exclusions que celles de `quality:todos`** : deux garde-fous ne peuvent pas avoir deux périmètres. |
| `node_modules/`, `.git/` | dépendances installées et dépôt Git : hors livrable. |
| `.next/` | artefacts de build générés. |
| `.pg/`, `.pgdata/` | PostgreSQL embarqué (binaires et cluster). |
| `coverage/` | rapports de couverture de test générés. |
| `.opencode/` | dépôt de l'architecte (briefs, journaux, outillage de recette). |

> Le périmètre est **identique** pour `quality:todos` et `quality:code` : le
> premier reste la référence, le second ne s'y soustrait pas.

### 1.3 Ce que ce dossier **ne** contrôle pas

- La **conformité fonctionnelle** du CDC : elle relève de `P6.1` (recette des
  16 `AC`) et des preuves de chaque sous-lot fonctionnel.
- L'**accessibilité** au sens large : elle relève de `quality:a11y` (`NFR-07`),
  dont le compte rendu figure dans `docs/ACCESSIBILITE.md`.
- La **sécurité** fonctionnelle : elle relève de `quality:security` (`SEC-01`…`SEC-05`),
  dont le compte rendu figure dans `docs/DURCISSEMENT.md`.

Ce dossier **ajoute** trois choses : le contrôle qualité élargi (marqueurs au-delà
des trois, code mort, hygiène), la **preuve que les garde-fous ont des dents**,
et l'**état chiffré** de l'hygiène des dépendances.

---

## 2. Méthode

### 2.1 Le garde-fou `quality:code` — sept contrôles

| # | Contrôle | Méthode | Zone d'exception (explicite) |
| :--- | :--- | :--- | :--- |
| `C1` | marqueurs de chantier | **délégué** : `scripts/check-code-quality.ts` appelle `src/lib/quality/check-todos.ts` en sous-processus (`child_process.spawnSync`) et **agrège son code de sortie**. La logique n'est **pas** dupliquée. | — |
| `C2` | instruction d'arrêt de débogage | motif `\bdebugger\b` appliqué au **code neutralisé** | — |
| `C3` | suppression de vérification de type | recherche des deux directives (`@ts-ignore`, `@ts-expect-error`) dans le **texte brut** (elles vivent dans un commentaire) | — |
| `C4` | type dynamique explicite | **quatre** motifs aimed at la **position de type** : annotation (`valeur: <type>` suivi d'un terminateur), tableau (`<type>[]`), conversion (`as <type>`), argument générique (`<… <type> …>`). Le **mot** seul n'est jamais recherché. | — |
| `C5` | journalisation de débogage dans le code applicatif | recherche de `console.log` / `console.debug` sur le code neutralisé | `src/lib/__tests__/**`, `tests/**`, `scripts/**`, `src/lib/quality/**`, `src/lib/pwa/**`, `prisma/seed.ts` |
| `C6` | désactivation de règle ESLint | une directive est admise **uniquement** si elle porte une justification : commentaire de fin de ligne, **ou** dernière unité de commentaire immédiatement au-dessus, comportant au moins **5 mots significatifs** | — |
| `C7` | fichier vide ou vide de code | fichier de **0 octet**, ou fichier dont le code neutralisé est vide | — |

**La neutralisation.** Un scanner à passage unique remplace, par des espaces, le
contenu des chaînes, des gabarits, des commentaires et des expressions
régulières — la longueur du texte est conservée, donc **la numérotation des
lignes reste exacte**. Ce scanner distingue une apostrophe de citation d'une
apostrophe de texte français, un `//` cité d'un vrai commentaire, et une
division d'une expression régulière. Conséquence : un motif cité **dans une
chaîne** n'est pas signalé, et la ligne signalée porte le **vrai** numéro de
ligne.

**Le non-auto-déclenchement.** Tous les motifs sont **assemblés à l'exécution**
à partir de fragments (`["debug", "ger"].join("")`, `["@ts-", "ignore"].join("")`,
`["an", "y"].join("")`, `["eslint-", "disable"].join("")`, `["console", ".", "log"].join("")`) :
ni `scripts/check-code-quality.ts`, ni les messages qu'il imprime, ne contiennent
littéralement les chaînes recherchées. Le garde-fou ne peut donc pas se signaler
lui-même — ce qui est vérifié par le contrôle `C7` et par le fait que
`quality:code` sort en **0** sur le dépôt qui le contient.

> **Revalidé le 2026-11-30.** L'affirmation ci-dessus était **inexacte** en
> révision 3 : le JSDoc du contrôle `C4` citait **littéralement** le nom du
> type dynamique interdit, à deux endroits (la ligne de règle du tableau de
> tête et la section « `C4` — le *type*, pas le *mot* »), qui citait en outre un
> **chemin de fichier** devenu historique. Le renommage de l'identifiant par
> `p3-caisse` (`Q-05`) avait rendu ce renvoi **périmé**.
>
> Les deux mentions ont été **neutralisées** le **2026-11-30** (autorisation
> explicite de l'architecte) : le JSDoc énonce désormais la règle **sans**
> orthographier le nom du type et **sans** chemin de fichier — « *un
> identifiant portant le nom du type dynamique interdit n'est **pas**
> signalé* », plus la précision que le contrôle couvre la **position de
> type** et non la **lisibilité** d'un nom de variable, correction qui relève
> de la **lecture** et non d'un garde-fou mécanique.
>
> **Aucune modification de logique** : les constantes de motifs
> (`DYNAMIC_TYPE_NAME`, `DYNAMIC_TYPE_PATTERNS`, `DEBUGGER_TOKEN`,
> `TS_SUPPRESSION_TOKENS`, `ESLINT_OFF_TOKEN`, `DEBUG_LOG_METHOD`) sont
> **inchangées**, et leur **assemblage à l'exécution** est préservé. La
> recherche sur le fichier lui-même ne trouve désormais **plus aucune**
> occurrence littérale d'une chaîne recherchée (hors `console.log`, qui est
> dans la **zone d'exception** `C5` de `scripts/**`) : l'affirmation de
> non-auto-déclenchement est redevenue **exacte**. Contrôle : `quality:code`
> → **0** anomalie, `test:quality` → **25** verts, `tsc` → **0**, `lint` →
> **0/0**.

**Le contrat de sortie.** `quality:code` imprime un résumé chiffré (fichiers
parcourus, fichiers de code, nombre de contrôles, anomalies **par contrôle**) et
sort en **0** si aucune anomalie, en **1** sinon (la liste des anomalies est
alors imprimée, avec le contrôle, le fichier, la ligne et l'extrait).

### 2.2 L'audit du code mort — la méthode

1. **Programme TypeScript** construit depuis `tsconfig.json` (exactement les
   mêmes fichiers que `npx tsc --noEmit`) ; les **symboles** sont lus par le
   *checker* officiel de TypeScript — aucune expression régulière ne devine ce
   qu'est un export.
2. **Exports de chaque module** : `getExportsOfModule` retourne les exports
   **locaux** *et* les **ré-exports** (`export { x } from './y'`,
   `export * from './y'`). Un ré-export est donc bien une publication du module
   cible.
3. **Consommateurs** : chaque `import` du dépôt est résolu vers son fichier cible
   (`resolveModuleName`, alias `@/*` compris) ; on en déduit, par module, les
   noms importés, les imports **par défaut** et les imports **espace de noms**.
4. **Barillets** : un ré-export n'est **pas** compté comme un consommateur. Le
   module ré-exporté n'est « vivant » que si le barillet qui le ré-exporte est
   lui-même consommé : la vivacité est donc calculée **récursivement**, avec
   mémoïsation et garde anti-récursion.
5. **Entrées de framework** : les exports consommés par Next.js (`default`,
   `metadata`, `generateMetadata`, `generateStaticParams`, les gestionnaires
   `GET`/`POST`/…, `middleware`, `config`) **ne sont pas** des exports morts :
   ils sont publiés vers le framework, pas vers un `import`. Les fichiers
   d'entrée sont l'arborescence `src/app/**`, `src/middleware.ts`, les
   configurations (`*.config.ts`) et les fichiers **référencés par la
   configuration du build** (`next.config.mjs` → `src/i18n/request.ts`,
   `src/app/serwist.json` → `src/app/sw.ts`) — ces chemins sont **extraits** de
   la configuration, pas recopiés à la main.
6. **Usage interne** : un export non importé ailleurs peut rester **utilisé dans
   son propre fichier**. L'audit distingue donc **code mort** (le symbole n'est
   utilisé nulle part) de **export superflu** (le symbole est utilisé en interne,
   mais publié à personne) et de **type exporté par convention** (type publié
   jamais importé — usage React/TypeScript courant, `export interface XProps`).

### 2.3 Les commandes qui rejouent tout

```bash
npm run quality:todos      # 3 marqueurs de chantier — délégué par quality:code
npm run quality:coverage   # 133 exigences, 192 preuves
npm run quality:security   # journal append-only, inventaire d'audit
npm run quality:a11y       # cibles tactiles, contrastes AA
npm run quality:code       # garde-fou élargi (7 contrôles)
npm run quality:deadcode   # audit du code mort (567 modules, 1 925 exports)
npm run quality:docs       # cohérence documentation ↔ code (6 contrôles)
npm run quality:actions    # manifeste d'actions partagé (34 clients, 22 modules, 55 actions)
npm run quality:all        # enchaîne les huit ci-dessus — sort en 0 si tous sont à 0
npm run test:quality       # preuves unitaires des règles de quality:code
```

> **`quality:all` est la chaîne unique.** Elle enchaîne les **huit**
> garde-fous du dépôt, dans cet ordre : `quality:todos` → `quality:coverage`
> → `quality:security` → `quality:a11y` → `quality:code` → `quality:deadcode`
> → `quality:docs` → `quality:actions`. Elle sort en **0** si — et seulement
> si — les huit sont à **0**. Le principe retenu (`D8` de `P6.3`) est que « la
> suite de contrôle doit être **rejouable en une commande** » : aucun
> garde-fou du dépôt ne reste hors de la chaîne.
>
> Le **huitième** garde-fou — `quality:actions` — est celui du **manifeste
> d'actions partagé** (`scripts/audit-action-manifest.ts`) : il **échoue**
> (sortie `1`) dès qu'une action exposée dans un chunk client cesse de
> re-vérifier **session et permission** côté serveur. Il a été **câblé par
> l'architecte** dans `package.json` et **ajouté à la chaîne** : la clôture du
> sujet `E6` est donc **adossée à un garde-fou exécuté dans la chaîne
> standard**, et non plus à un script à lancer à la main. L'audit complet est
> dans `docs/MANIFESTE_ACTIONS.md`.

Le **rejeu des preuves opt-in** (§7.2) est distinct : il exige un **serveur
de production démarré** et l'activation des **39** variables `*_PROOF` du
répertoire `src/lib/__tests__/` (la **40ᵉ**, `P83_HTTP_PROOF`, concerne le
fichier de preuve de l'audit du manifeste, dans `tests/` — §7.3).

---

## 3. Résultats chiffrés

### 3.1 Chaque contrôle, avec son nombre

| Contrôle | Commande | Résultat mesuré | Anomalie |
| :--- | :--- | :--- | :---: |
| `C1` marqueurs de chantier | `quality:todos` | **0** occurrence | **0** |
| `C2` arrêt de débogage | `quality:code` | **0** instruction | **0** |
| `C3` suppression de vérification de type | `quality:code` | **0** directive | **0** |
| `C4` type dynamique explicite | `quality:code` | **0** occurrence en **position de type** — **0** identifiant nommé `any` dans le code applicatif ; les **14** occurrences brutes du mot sont **13 littéraux** et **1 commentaire** | **0** |
| `C5` journalisation de débogage hors code applicatif | `quality:code` | **0** occurrence hors zones d'exception | **0** |
| `C6` désactivation de règle sans justification | `quality:code` | **3** directives, **3** justifiées | **0** |
| `C7` fichier vide ou vide de code | `quality:code` | **0** fichier | **0** |
| Couverture des exigences | `quality:coverage` | **133** exigences · ✅ **128** · ⚠️ **5** · ❌ **0** · **192** preuves vérifiées | **0** |
| Sécurité | `quality:security` | **410** modules · **59** Server Actions (**38** en écriture · **21** en lecture) · **50** sites d'écriture d'audit | **0** |
| Accessibilité | `quality:a11y` | **284** cibles interactives relevées · **22/22** couples de couleur ≥ AA | **0** |
| Qualité élargie | `quality:code` | **609** fichiers parcourus · **576** fichiers de code · **7** contrôles | **0** |
| Code mort | `quality:deadcode` | **567** modules · **1 925** exports · **484** exports sans consommateur | **0** |
| Documentation | `quality:docs` | **5** documents de livraison · **13** documents analysés · **26** routes servies · **6** contrôles | **0** |
| Manifeste d'actions partagé | `quality:actions` | **553** modules analysés · **24** modules `"use server"` · **110** modules `"use client"` · **34** fichiers clients exposés (**36** couples) · **22** modules `"use server"` atteints · **55** actions exposées · **0** action sans re-vérification de session **et** de permission | **0** |

### 3.2 Vérification des quatre anomalies connues du brief

| # | Observation de l'architecte | Vérification | Verdict |
| :--- | :--- | :--- | :--- |
| `A1` | `console.log` : **63** occurrences, toutes dans `src/lib/__tests__/**` | **mesuré** : **92** occurrences au total, dont **24** dans `src/lib/__tests__/**`, **62** dans `scripts/**`, **4** dans `prisma/seed.ts`, **1** dans `src/lib/quality/`, **1** dans `src/lib/pwa/`, **0** dans `tests/`. Le chiffre **63** de la révision 2 correspondait au total *hors* `prisma/seed.ts` (63 = 24 + 37 + 1 + 1) : l'attribution « toutes dans les tests » était **inexacte**. L'écart de **+16** par rapport à la révision 2 vient des **deux** scripts livrés par ce sous-lot (`scripts/check-code-quality.ts` : **6** · `scripts/check-dead-code.ts` : **10**) ; l'écart de **+9** supplémentaire vient des scripts livrés par la suite (`scripts/check-docs.ts`, `scripts/check-security.ts`, `scripts/check-a11y.ts`, `scripts/check-coverage.ts`). Le total *hors* `prisma/seed.ts` est aujourd'hui **88**. | **corrigé** — la règle porte sur la **zone**, pas sur le compteur ; le périmètre d'exception est explicite (§2.1) et testé (`tests/quality-code.test.ts`). |
| `A2` | `eslint-disable` : **3** occurrences, chacune justifiée | **mesuré** : **3** occurrences — `no-control-regex` ×2 (`src/lib/pos-receipt.ts:497`, `src/lib/__tests__/p38b-receipt-width.test.ts:59`), `require-await` ×1 (`src/i18n/actions.ts:49`) ; chacune porte un bloc de justification | **confirmé** — et la règle est **durcie** : la justification doit être la **dernière unité de commentaire** avant la directive (une documentation voisine ne vaut pas justification), et une mutation sans justification fait désormais **échouer** le garde-fou (§3.3). |
| `A3` | `const any = …` dans `src/server/sales/refunds.ts` | **mesuré** : le contrôle `C4` vise la **position de type** (`annotation`, `tableau`, `conversion`, `argument générique`), **pas** le mot — un identifiant portant ce nom n'est **pas** signalé : c'est exactement le **faux positif** que la révision 1 voulait éviter. Il y avait **deux** cas : `src/server/sales/refunds.ts` (`getRefundShift`, lignes 187-204) **et** `src/server/sales/refund-service.ts` (`findRefundShift`, lignes 713-719). **Les deux ont été renommés** par `p3-caisse` en `const openShift` — **aucun changement de comportement** (`git diff` ne montre que le renommage). **Il ne reste plus aucun identifiant nommé `any`** dans le code applicatif : sur les **576** fichiers de code, les **14** occurrences brutes du mot se répartissent en **13 littéraux** (`"any"` : attribut `step` d'un `<input>`, valeurs `orientation`/`purpose` du manifeste PWA, union `IconPurpose`, nom de la règle ESLint `no-explicit-any`) et **1** commentaire (JSDoc) — **0** occurrence en position de code, **0** en position de type. | **confirmé, aucun faux positif** — `Q-05` est **RÉSOLUE** (§5) ; la correction relève de la **lecture**, pas d'un garde-fou (§5). Le JSDoc du contrôle `C4` dans `scripts/check-code-quality.ts` énonce désormais cette distinction **sans** chemin de fichier (§ 2.1). |
| `A4` | `console.warn` : **4** occurrences en production | **mesuré** : **4** occurrences — `src/server/sales/tickets.ts:1386`, `src/server/sales/tickets.ts:1676`, `src/server/sales/sale-service.ts:2730`, `src/components/pos/pos-tickets-provider.tsx:450` | **confirmé** — `console.warn` et `console.error` sont **autorisés partout** (diagnostic serveur) ; seuls `console.log` et `console.debug` sont interdits hors zones d'exception. La règle est écrite dans le code du garde-fou et prouvée par un test. |

### 3.3 Les dents des garde-fous (mutations contrôlées)

Chaque garde-fou créé par ce sous-lot a été **mis en défaut** : une régression a
été introduite **temporairement**, l'échec a été constaté, la mutation a été
**retirée**, et le contrôle a été rejoué. **Aucune mutation de cette campagne
ne subsiste** dans l'arbre : `git status --porcelain` ne liste plus que les
apports de `P6.3` **et** les actions de l'architecte décrites au §4.2 (nettoyage
du code mort) et au §6.3 (corrections de lint) — **aucune** trace des
mutations temporaires de ce tableau.

| Mutation introduite (temporairement) | Fichier | Garde-fou | Constat | Après retrait |
| :--- | :--- | :--- | :--- | :--- |
| `console.log("sonde")` | `src/lib/format.ts` | `C5` | sortie **1** — `[C5] src/lib/format.ts:232` | sortie **0** — 0 anomalie |
| `const probeTyped: any = 1` | `src/lib/format.ts` | `C4` | sortie **1** — `[C4] src/lib/format.ts:231` | sortie **0** — 0 anomalie |
| `// @ts-ignore` | `src/lib/format.ts` | `C3` | sortie **1** — `[C3] src/lib/format.ts:231` | sortie **0** — 0 anomalie |
| `debugger;` | `src/lib/format.ts` | `C2` | sortie **1** — `[C2] src/lib/format.ts:232` | sortie **0** — 0 anomalie |
| marqueur de chantier en commentaire (`TO`+`DO`, sonde du garde-fou) | `src/lib/format.ts` | `C1` (délégué) | sortie **1** — `[C1] src/lib/quality/check-todos.ts` | sortie **0** — 0 anomalie |
| suppression du bloc de justification | `src/lib/pos-receipt.ts:493` | `C6` | sortie **1** — `[C6] src/lib/pos-receipt.ts:493` | sortie **0** — 0 anomalie |

> Les six mutations ont porté sur des fichiers des dépôts `p1-socle` et
> `p5-offline` : c'était **inévitable** (les zones d'exception de `C5` sont
> les tests, les scripts et les outils, un code applicatif était donc requis).
> Chaque fichier a été **sauvegardé puis restauré octet pour octet** — l'état
> final est vérifié par `git status --porcelain` et par `git diff` (aucune
> différence sur `src/**`).

**Règle testée.** Les 25 preuves unitaires de `tests/quality-code.test.ts`
(testées par `npm run test:quality`) encodent le comportement des sept
contrôles, y compris les trois pièges : un **identifiant** nommé comme le type
interdit n'est pas signalé, une **chaîne** qui contient le motif n'est pas
signalée, la journalisation de débogage est **tolérée** dans les tests, les
scripts et les outils et **refusée** dans le code applicatif.

---

## 4. Code mort

### 4.1 Lecture du tableau

Chaque ligne porte une **décision** :

- **mort** → le symbole n'est utilisé **nulle part** (ni importé, ni utilisé
  dans son fichier) : il doit être **supprimé** ;
- **vivant** → le symbole est utilisé dans son propre fichier ; seul le mot-clé
  `export` est **superflu** (correction **facultative**, sans risque) ;
- **convention** → le symbole est un **type** exporté et jamais importé : c'est
  l'usage React/TypeScript courant (`export interface XProps`) ; **aucune**
  correction n'est proposée.

> **État de la révision 2.** La catégorie **mort** est désormais **vide**
> (§4.2) : les **12** symboles qui la composaient ont été supprimés par leurs
> propriétaires. Les catégories **vivant** (§4.3) et **convention** (§4.4)
> sont inchangées — la dernière a perdu **1** type en cascade (§4.2.2).
>
> **État du jour (2026-12-11) — re-mesuré.** `npm run quality:deadcode` donne
> **567** modules, **1 925** exports, **484** exports sans consommateur,
> **124** exports superflus, **359** types exportés par convention et
> **`code mort : 0`** (§4.2.3 et §4.5). Dans la catégorie « export superflu »,
> la seule **évolution** depuis le relevé de la révision 2 est la **sortie**
> de `buttonVariants` (`src/components/ui/button.tsx:15`) : le symbole est
> désormais **consommé** par la preuve tactile
> `src/lib/__tests__/p73-tactile-width.test.ts` (sous-lot `P7.3`). Le relevé
> détaillé et l'**évolution** depuis le 2026-12-03 sont en § 4.2.3.

### 4.2 Code mort — **12** exports, **TOUS supprimés**

> **État mesuré** : `npm run quality:deadcode` affiche désormais
> **`code mort : 0`** pour l'ensemble du dépôt (§4.2.3). Les **12** exports
> listés ci-dessous ont été **supprimés** par leurs **propriétaires**
> (4 agents, en parallèle) ; les **14** suppressions au total s'expliquent par
> la **cascade** de `src/lib/batch-reason.ts` (§4.2.2).

| # | Fichier:ligne (avant suppression) | Export | Propriétaire | Décision finale |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `src/components/offline/offline-sync-provider.tsx:223` | `useOfflineSync` | **p5-offline** | **supprimé** — déclaration et export retirés |
| 2 | `src/components/ui/dialog.tsx:21` | `DialogClose` | **p1-socle** | **supprimé** — déclaration et export retirés |
| 3 | `src/components/ui/select.tsx:15` | `SelectGroup` | **p1-socle** | **supprimé** — alias `SelectPrimitive.Group` retiré de la liste d'exports |
| 4 | `src/lib/audit-types.ts:73` | `EMPTY_AUDIT_FILTERS` | **p1-socle** | **supprimé** — constante retirée |
| 5 | `src/lib/audit-types.ts:128` | `AuditAnomalyFamily` | **p1-socle** | **supprimé** — type retiré |
| 6 | `src/lib/batch-reason.ts:49` | `batchReasonMessageKey` | **p1-socle** | **supprimé** — fonction retirée (**cascade**, §4.2.2) |
| 7 | `src/lib/locale-cookie.ts:46` | `readLocaleCookie` | **p1-socle** | **supprimé** — fonction retirée |
| 8 | `src/lib/pos-refund.ts:47` | `RefundAuditAction` | **p1-socle** | **supprimé** — type retiré |
| 9 | `src/lib/purchase-messages.ts:211` | `SupplierAuditAction` | **p1-socle** | **supprimé** — type retiré |
| 10 | `src/server/auth/capabilities.ts:134` | `hasCapability` | **p1-socle** | **supprimé** — fonction retirée |
| 11 | `src/server/cash/shifts.ts:391` | `listShiftSales` | **p3-caisse** | **supprimé** — fonction et son import `PaymentMethod` retirés |
| 12 | `src/server/customers/audit.ts:178` | `extractCustomerAuditTargetName` | **p4-client** | **supprimé** — fonction retirée |

**Vérification d'absence (rejouée).** Les **12** identifiants ne sont plus
présents **nulle part** dans `src/` :

```bash
rg -c "\buseOfflineSync\b|\bDialogClose\b|\bSelectGroup\b|\bEMPTY_AUDIT_FILTERS\b|\bAuditAnomalyFamily\b|\breadLocaleCookie\b|\bRefundAuditAction\b|\bSupplierAuditAction\b|\bhasCapability\b|\blistShiftSales\b|\bextractCustomerAuditTargetName\b" src/
# → aucune sortie (0 occurrence)
```

#### 4.2.1 Répartition de la suppression par propriétaire

| Propriétaire | Exports morts supprimés | Fichiers touchés |
| :--- | ---: | ---: |
| `p1-socle` | **9** | 9 |
| `p3-caisse` | **1** | 1 |
| `p4-client` | **1** | 1 |
| `p5-offline` | **1** | 1 |
| `p2-stock` | 0 | 0 |
| `p6-recette` | 0 | 0 |
| **Total** | **12** | **12** |

#### 4.2.2 La cascade de `src/lib/batch-reason.ts` — **14** suppressions pour 12 anomalies

La suppression de `batchReasonMessageKey` (cas n° 6) a rendu **morts en
cascade** deux symboles du **même module**, qui n'étaient pas listés au §4.2
initial parce qu'ils étaient alors **consommés** par la fonction supprimée :

| Symbole | Position avant | Nature | Sortie |
| :--- | :--- | :--- | :--- |
| `batchReasonMessageKey` | `src/lib/batch-reason.ts:49` | fonction | supprimée (l'anomalie n° 6) |
| `BATCH_REASON_MESSAGE_KEYS` | `src/lib/batch-reason.ts:34` | constante | supprimée (**cascade**) |
| `BatchReasonMessageKey` | `src/lib/batch-reason.ts` | type | supprimé (**cascade**) |

> **Équivalent vivant, non concerné.** Le besoin fonctionnel — *associer un
> motif de mouvement stocké à une clé de traduction* — est couvert par
> `src/lib/movement-types.ts` : `MOVEMENT_REASON_MESSAGE_KEYS` (ligne 111) et
> `movementReasonMessageKey` (ligne 134), namespace `movements.reasons.*`
> (`locales/fr.json` § `movements.reasons`, `locales/en.json` §
> `movements.reasons`). Ces deux symboles sont **consommés** par
> `src/components/inventory/movement-history.tsx` (lignes 14 et 116) et
> **prouvés** par `src/lib/__tests__/movement-query.test.ts` (lignes 69-82 :
> `BATCH_RECEIPT`, `PACK_BREAKDOWN`, `PURCHASE_ORDER`, motif inconnu → `null`).
> **Aucune fonctionnalité n'a été perdue** par la cascade.

#### 4.2.3 Résultat mesuré — `quality:deadcode`

> **Deux relevés sont conservés** : celui de la **révision 2** (le moment où
> les **12** exports morts ont été supprimés — il fonde le récit du §4.2) et
> celui du **jour**, rejoué le **2026-12-10** puis le **2026-12-11** (passe
> documentaire `P8.3`) — **valeurs identiques**. Les deux sont **produits par
> la même commande**.

```bash
npm run quality:deadcode
```

**Relevé du jour (rejoué le **2026-12-12** — sous-lot `P8.4` ; la passe
documentaire n'a ajouté **aucun fichier** de code) :**

```
quality:deadcode — audit du code mort (NFR-05)
  Modules analysés          : 567
  Exports examinés          : 1925
  Exports sans consommateur : 484
    code mort               : 0
    export superflu (valeur): 124
    type exporté par convention : 360
  Répartition par propriétaire :
    architecte (dépôt non attribué)...............   0 /   3 /  40
    p1-socle......................................   0 /  76 / 153
    p2-stock......................................   0 /  11 /  59
    p3-caisse.....................................   0 /   9 /  81
    p4-client.....................................   0 /   9 /   8
    p5-offline....................................   0 /  16 /  19
```

> **Évolution depuis le relevé du 2026-12-11** : **+2** modules (**565** →
> **567**), **+6** exports examinés (**1 919** → **1 925**), **+1** export « sans
> consommateur » (**483** → **484**), **+1** type exporté par convention
> (**359** → **360**). Les **+2** modules sont les **deux** fichiers du
> sous-lot `P8.4` (`src/server/stock/pack-breakdown-audit.ts` et
> `src/lib/__tests__/p84-pack-breakdown-proof.test.ts`). **Le code mort reste
> à 0**.
>
> **Évolution depuis le relevé du 2026-12-03** : **+5** modules (**560** →
> **565**), **+0** export examiné (**1 919**, inchangé), **−1** export « sans
> consommateur » (**484** → **483**), **−1** export superflu (**125** → **124**),
> **+0** type exporté par convention (**359**, inchangé). Le **code mort reste
> à 0**. Les **+5** modules se décomposent en **+3** livrés par les sous-lots
> **`P8.1`** (protocole de recette terrain) et **`P8.2`** (ancrage temporel des
> preuves) — entre le 2026-12-03 et le 2026-12-10, **hors** du présent lot —
> et **+2** livrés par le sous-lot **`P8.3`** lui-même
> (`scripts/audit-action-manifest.ts` et
> `tests/p83-action-manifest-http.test.ts`). **Aucun** de ces fichiers
> n'exporte de symbole : le compteur des exports examinés est donc **inchangé**.

**Relevé du 2026-12-03 (état historique conservé) :**

```
quality:deadcode — audit du code mort (NFR-05)
  Modules analysés          : 560
  Exports examinés          : 1919
  Exports sans consommateur : 484
    code mort               : 0
    export superflu (valeur): 125
    type exporté par convention : 359
  Répartition par propriétaire :
    architecte (dépôt non attribué)...............   0 /   3 /  40
    p1-socle......................................   0 /  77 / 153
    p2-stock......................................   0 /  11 /  58
    p3-caisse.....................................   0 /   9 /  81
    p4-client.....................................   0 /   9 /   8
    p5-offline....................................   0 /  16 /  19
```

**Relevé de la révision 2 (état historique conservé) :**

```
quality:deadcode — audit du code mort (NFR-05)
  Modules analysés          : 552
  Exports examinés          : 1906
  Exports sans consommateur : 483
    code mort               : 0
    export superflu (valeur): 126
    type exporté par convention : 357
  Répartition par propriétaire :
    architecte (dépôt non attribué)...............   0 /   3 /  40
    p1-socle......................................   0 /  78 / 152
    p2-stock......................................   0 /  11 /  57
    p3-caisse.....................................   0 /   9 /  81
    p4-client.....................................   0 /   9 /   8
    p5-offline....................................   0 /  16 /  19
```

**`code mort : 0`** — l'anomalie `Q-01` du §5 est **levée**. L'écart entre les
**1 920** exports de la révision 1 et les **1 906** exports de la révision 2
vaut exactement **14** (12 anomalies + 2 suppressions en cascade), de même que
l'écart entre les **497** et les **483** exports « sans consommateur ».

> **Évolution entre les deux relevés** (+**8** modules, +**13** exports
> examinés, +**1** export « sans consommateur », **−1** export superflu,
> **+2** types par convention) : elle est la somme des livraisons des
> sous-lots `P7.1` à `P7.5` (module `src/server/stock/stock-in-audit.ts`,
> module `"use server"` `src/server/customers/debt-payment-actions.ts`,
> preuves `P73`/`P74`/`P75`). **Aucune** de ces livraisons n'a introduit de
> code mort : `code mort : 0` dans les deux relevés.

### 4.3 Exports superflus — **125** occurrences (correction facultative)

> Le mot-clé `export` est **inutile** (le symbole est utilisé dans son propre
> fichier) : ce n'est **pas** du code mort, la correction est **facultative**
> et sans effet sur le comportement. Le décompte est passé de **127** à **126**
> par la suppression de `BATCH_REASON_MESSAGE_KEYS` (§4.2.2), puis de **126** à
> **125** par la **consommation** de `buttonVariants`
> (`src/components/ui/button.tsx:15`) par la preuve tactile
> `src/lib/__tests__/p73-tactile-width.test.ts` (sous-lot `P7.3`) — le
> symbole a quitté cette catégorie, il n'a pas été supprimé. Deux numéros de
> ligne ont glissé à la suite des suppressions du §4.2
> (`src/components/ui/dialog.tsx:23` → `:22`,
> `src/server/cash/shifts.ts:35` → `:34`).

| # | Fichier:ligne | Export | Propriétaire | Décision |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `src/components/offline/offline-draft-sync.tsx:51` | `OFFLINE_DRAFT_MIRROR_KEY` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 2 | `src/components/offline/offline-sync-provider.tsx:52` | `OFFLINE_SYNC_INTERVAL_MS` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 3 | `src/components/pos/station-preferences.tsx:121` | `StationPreferencesDialog` | **p3-caisse** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 4 | `src/components/ui/badge.tsx:12` | `badgeVariants` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 5 | `src/components/ui/card.tsx:55` | `CardFooter` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 6 | `src/components/ui/dialog.tsx:20` | `DialogPortal` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 7 | `src/components/ui/dialog.tsx:22` | `DialogOverlay` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 8 | `src/lib/analytics-money.ts:29` | `CENTS_PER_UNIT` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 9 | `src/lib/analytics-money.ts:38` | `MONEY_INTEGER_DIGITS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 10 | `src/lib/audit-anomalies.ts:43` | `ANOMALY_WINDOW_DAYS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 11 | `src/lib/audit-csv.ts:42` | `CSV_LINE_ENDING` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 12 | `src/lib/audit-csv.ts:94` | `buildCsvRow` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 13 | `src/lib/audit-query.ts:28` | `AUDIT_ACTION_MAX_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 14 | `src/lib/audit-query.ts:31` | `AUDIT_USER_ID_MAX_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 15 | `src/lib/audit-types.ts:25` | `CAMEROON_OFFSET_MINUTES` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 16 | `src/lib/batch-opening.ts:60` | `OPENING_BATCH_PREFIX` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 17 | `src/lib/customers-debts.ts:128` | `CIVIL_DATE_PATTERN` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 18 | `src/lib/customers-phone.ts:58` | `CAMEROUN_PHONE_PATTERN` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 19 | `src/lib/customers-phone.ts:63` | `CAMEROUN_PHONE_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 20 | `src/lib/customers-query.ts:25` | `CUSTOMER_SEARCH_MAX_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 21 | `src/lib/expenses-types.ts:55` | `FIXED_EXPENSE_CATEGORIES` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 22 | `src/lib/expenses-validation.ts:51` | `EXPENSE_TITLE_MIN_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 23 | `src/lib/expenses-validation.ts:54` | `EXPENSE_TITLE_MAX_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 24 | `src/lib/expenses-validation.ts:57` | `EXPENSE_DESCRIPTION_MAX_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 25 | `src/lib/expenses-validation.ts:60` | `EXPENSE_COUNTERPASS_REASON_MAX_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 26 | `src/lib/expiry-discount.ts:72` | `EXPIRY_DISCOUNT_SCALE` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 27 | `src/lib/manager-authorization.ts:281` | `MANAGER_AUTHORIZATION_REASON_MIN_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 28 | `src/lib/manager-authorization.ts:397` | `isManagerAuthorizationScope` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 29 | `src/lib/movement-types.ts:111` | `MOVEMENT_REASON_MESSAGE_KEYS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 30 | `src/lib/offline/offline-customers.ts:29` | `OFFLINE_CUSTOMER_SEARCH_MIN_LENGTH` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 31 | `src/lib/offline/offline-customers.ts:37` | `OFFLINE_CUSTOMER_SEARCH_LIMIT` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 32 | `src/lib/offline/offline-customers.ts:64` | `toPosCreditCustomer` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 33 | `src/lib/offline/offline-receipt.ts:53` | `buildOfflineReceiptInput` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 34 | `src/lib/offline/offline-sale.ts:81` | `OFFLINE_INVOICE_MARKER` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 35 | `src/lib/offline/offline-sale.ts:206` | `buildOfflineSaleLines` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 36 | `src/lib/offline/offline-stock.ts:33` | `OFFLINE_QUANTITY_SCALE` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 37 | `src/lib/offline/offline-stock.ts:75` | `computeOfflineAvailableMilli` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 38 | `src/lib/offline/offline-store.ts:149` | `readOfflineMeta` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 39 | `src/lib/offline/offline-store.ts:165` | `writeOfflineMeta` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 40 | `src/lib/offline/offline-sync-client.ts:47` | `pushOfflineSaleToServer` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 41 | `src/lib/offline/offline-sync-service.ts:168` | `recoverInterruptedOfflineSends` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 42 | `src/lib/offline/offline-sync-service.ts:198` | `applyOfflineStockLevels` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 43 | `src/lib/pack-reason.ts:36` | `PACK_REASON_MESSAGE_KEYS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 44 | `src/lib/pos-cart.ts:79` | `CART_QUANTITY_SCALE` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 45 | `src/lib/pos-cart.ts:82` | `CART_CENTS_PER_UNIT` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 46 | `src/lib/pos-cart.ts:99` | `CART_DISCOUNT_LIMIT_BASIS_POINTS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 47 | `src/lib/pos-cart.ts:721` | `priceCartLine` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 48 | `src/lib/pos-credit.ts:55` | `CREDIT_DUE_DATE_PATTERN` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 49 | `src/lib/pos-feedback.ts:66` | `POS_TONE_RECIPES` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 50 | `src/lib/pos-feedback.ts:123` | `POS_VIBRATION_PATTERNS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 51 | `src/lib/pos-feedback.ts:143` | `toVibrationPattern` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 52 | `src/lib/pos-feedback.ts:218` | `playPosTone` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 53 | `src/lib/pos-feedback.ts:268` | `vibratePos` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 54 | `src/lib/pos-payment.ts:101` | `POS_PAYMENT_METHODS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 55 | `src/lib/pos-payment.ts:118` | `POS_PLAN_METHODS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 56 | `src/lib/pos-payment.ts:136` | `PAYMENT_REFERENCE_MAX_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 57 | `src/lib/pos-payment.ts:148` | `PAYMENT_REFERENCE_PATTERN` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 58 | `src/lib/pos-receipt.ts:69` | `RECEIPT_THOUSANDS_SEPARATOR` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 59 | `src/lib/pos-receipt.ts:74` | `RECEIPT_CURRENCY` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 60 | `src/lib/pos-receipt.ts:80` | `RECEIPT_MIN_LEADER_DOTS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 61 | `src/lib/pos-receipt.ts:89` | `RECEIPT_MIN_MARKER_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 62 | `src/lib/pos-receipt.ts:100` | `RECEIPT_SHOP_UTC_OFFSET_MINUTES` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 63 | `src/lib/pos-receipt.ts:367` | `ESCPOS_INIT` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 64 | `src/lib/pos-receipt.ts:370` | `ESCPOS_BOLD_ON` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 65 | `src/lib/pos-receipt.ts:373` | `ESCPOS_BOLD_OFF` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 66 | `src/lib/pos-receipt.ts:376` | `ESCPOS_DOUBLE_SIZE` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 67 | `src/lib/pos-receipt.ts:379` | `ESCPOS_NORMAL_SIZE` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 68 | `src/lib/pos-receipt.ts:382` | `ESCPOS_CUT` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 69 | `src/lib/pos-scanner.ts:59` | `SCANNER_ENTER_INTERVAL_FACTOR` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 70 | `src/lib/pos-scanner.ts:117` | `SCANNER_TERMINATOR_KEY` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 71 | `src/lib/pos-shift.ts:51` | `SHIFT_AUDIT_ACTIONS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 72 | `src/lib/pos-shift.ts:149` | `CASH_REASON_MIN_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 73 | `src/lib/pos-shift.ts:625` | `CSV_SEPARATOR` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 74 | `src/lib/pos-ticket.ts:99` | `TICKET_QUANTITY_SCALE` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 75 | `src/lib/pos-ticket.ts:270` | `TICKET_AUDIT_ACTIONS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 76 | `src/lib/pos-wholesale.ts:58` | `WHOLESALE_QUANTITY_SCALE` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 77 | `src/lib/purchase-reference.ts:34` | `PURCHASE_ORDER_REFERENCE_PREFIX` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 78 | `src/lib/settings-validation.ts:44` | `SHOP_NAME_MIN_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 79 | `src/lib/settings-validation.ts:49` | `SHOP_NAME_MAX_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 80 | `src/lib/settings-validation.ts:54` | `SHOP_AREA_MAX_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 81 | `src/lib/settings-validation.ts:62` | `LOYALTY_POINT_VALUE_MIN` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 82 | `src/lib/settings-validation.ts:71` | `LOYALTY_POINT_VALUE_MAX` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 83 | `src/server/analytics/cash.ts:34` | `CASH_DIFFERENCE_LIMIT` | **p4-client** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 84 | `src/server/analytics/sales.ts:58` | `TOP_PRODUCTS_LIMIT` | **p4-client** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 85 | `src/server/audit/service.ts:143` | `AUDIT_EXPORT_LIMIT` | **architecte (dépôt non attribué)** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 86 | `src/server/auth/config.ts:70` | `SESSION_MAX_AGE_SECONDS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 87 | `src/server/auth/config.ts:73` | `SESSION_UPDATE_AGE_SECONDS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 88 | `src/server/auth/config.ts:194` | `authConfig` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 89 | `src/server/auth/credentials.ts:24` | `MIN_PASSWORD_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 90 | `src/server/auth/credentials.ts:27` | `PIN_PATTERN` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 91 | `src/server/auth/credentials.ts:30` | `EMAIL_PATTERN` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 92 | `src/server/auth/permissions.ts:130` | `PUBLIC_PATHS` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 93 | `src/server/auth/role-permission-guards.ts:55` | `PROTECTED_ADMIN_CAPABILITIES` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 94 | `src/server/auth/role-permissions.ts:184` | `getRoleCapabilityState` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 95 | `src/server/cash/audit.ts:80` | `buildShiftAuditDetails` | **p3-caisse** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 96 | `src/server/cash/shifts.ts:34` | `SHIFT_HISTORY_LIMIT` | **p3-caisse** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 97 | `src/server/customers/audit.ts:114` | `buildCustomerAuditDetails` | **p4-client** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 98 | `src/server/customers/form.ts:22` | `readFormValue` | **p4-client** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 99 | `src/server/customers/service.ts:77` | `CUSTOMER_PAGE_SIZE` | **p4-client** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 100 | `src/server/customers/validation.ts:35` | `CUSTOMER_NAME_MIN_LENGTH` | **p4-client** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 101 | `src/server/customers/validation.ts:40` | `CUSTOMER_NAME_MAX_LENGTH` | **p4-client** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 102 | `src/server/customers/validation.ts:45` | `CUSTOMER_ADDRESS_MAX_LENGTH` | **p4-client** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 103 | `src/server/customers/validation.ts:52` | `CREDIT_LIMIT_MAX_INTEGER_DIGITS` | **p4-client** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 104 | `src/server/expenses/service.ts:74` | `EXPENSE_LIST_LIMIT` | **architecte (dépôt non attribué)** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 105 | `src/server/offline/anomalies.ts:47` | `OFFLINE_SYNC_ANOMALY_LIMIT` | **p5-offline** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 106 | `src/server/sales/customers.ts:43` | `POS_CUSTOMER_SEARCH_LIMIT` | **p3-caisse** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 107 | `src/server/sales/payments.ts:539` | `planFloatIncrements` | **p3-caisse** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 108 | `src/server/sales/refunds.ts:29` | `REFUNDABLE_SALES_LIMIT` | **p3-caisse** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 109 | `src/server/sales/refunds.ts:32` | `REFUNDABLE_SALES_WINDOW_DAYS` | **p3-caisse** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 110 | `src/server/sales/sale-audit.ts:284` | `buildSaleAuditDetails` | **p3-caisse** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 111 | `src/server/sales/ticket-audit.ts:139` | `buildTicketAuditDetails` | **p3-caisse** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 112 | `src/server/settings/form.ts:20` | `readFormValue` | **architecte (dépôt non attribué)** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 113 | `src/server/stock/availability.ts:110` | `consumeStock` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 114 | `src/server/stock/product-filter.ts:100` | `normalizeSearchTerm` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 115 | `src/server/stock/product-form.ts:21` | `readFormValue` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 116 | `src/server/stock/product-form.ts:34` | `readFormCheckbox` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 117 | `src/server/stock/product-validation.ts:109` | `PRODUCT_NAME_MIN_LENGTH` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 118 | `src/server/stock/product-validation.ts:112` | `PRODUCT_NAME_MAX_LENGTH` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 119 | `src/server/stock/product-validation.ts:115` | `PRODUCT_BARCODE_MIN_LENGTH` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 120 | `src/server/stock/product-validation.ts:118` | `PRODUCT_BARCODE_MAX_LENGTH` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 121 | `src/server/stock/product-validation.ts:193` | `parseWholesaleMinQty` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 122 | `src/server/stock/product-validation.ts:215` | `parseProductName` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 123 | `src/server/stock/product-validation.ts:236` | `parseProductBarcode` | **p2-stock** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 124 | `src/server/users/validation.ts:42` | `NAME_MAX_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |
| 125 | `src/server/users/validation.ts:45` | `NAME_MIN_LENGTH` | **p1-socle** | **vivant** — utilisé dans son fichier ; le mot-clé `export` est superflu (correction facultative) |

### 4.4 Types exportés par convention — **359** occurrences (aucune action)

| Propriétaire | Types exportés par convention |
| :--- | ---: |
| p1-socle | 153 |
| p2-stock | 58 |
| p3-caisse | 81 |
| p4-client | 8 |
| p5-offline | 19 |
| p6-recette | 0 |
| architecte (dépôt non attribué) | 40 |

> Le décompte est passé de **358** à **357** : le type `BatchReasonMessageKey`
> a été supprimé en cascade avec `batchReasonMessageKey` (§4.2.2). Il est
> **re-mesuré à 359** le **2026-12-03** : l'écart **+2** par rapport à la
> révision 2 est la somme des livraisons des sous-lots `P7.1` à `P7.5` —
> notamment le type `StockInAuditDetails`, le détail en liste blanche de
> l'action d'audit `STOCK_IN` (`src/server/stock/stock-in-audit.ts` : type
> **exporté** et **jamais importé**). **Aucun** de ces types n'est du code
> mort : ce sont des **types publiés par convention**, usage React/TypeScript
> courant.

### 4.5 Répartition par propriétaire

| Propriétaire | Code mort | Export superflu | Type par convention |
| :--- | ---: | ---: | ---: |
| p1-socle | **0** | 77 | 153 |
| p2-stock | 0 | 11 | 58 |
| p3-caisse | **0** | 9 | 81 |
| p4-client | **0** | 9 | 8 |
| p5-offline | **0** | 16 | 19 |
| p6-recette | **0** | **0** | **0** |
| architecte (dépôt non attribué) | 0 | 3 | 40 |
| **Total** | **0** | **125** | **359** |

> **Relevé du jour (2026-12-03)** — `npm run quality:deadcode`. Le relevé de
> la révision 2 (§4.2.3) annonçait **78 / 152** pour `p1-socle`, **57** pour
> `p2-stock` et **126 / 357** en total : l'écart vient des livraisons
> `P7.1`→`P7.5` (voir §4.1 et §4.4).

> **Le dépôt de l'agent recette (`scripts/**`, `tests/**`, `docs/**`) est à
> zéro anomalie** : les exports de `scripts/check-code-quality.ts` sont
> consommés par `tests/quality-code.test.ts`, et `scripts/check-dead-code.ts`
> n'exporte rien. `quality:deadcode` sort désormais en **0** sur l'ensemble
> du dépôt : les anomalies des autres dépôts ont été **corrigées** par leurs
> propriétaires (§4.2), et non seulement consignées.

---

## 5. Anomalies

| # | Anomalie | Gravité | Propriétaire | Correction proposée |
| :--- | :--- | :--- | :--- | :--- |
| `Q-01` | ~~**12 exports morts** (§4.2)~~ | **majeure** (`NFR-05` : zéro code mort) | `p1-socle` (9), `p3-caisse` (1), `p4-client` (1), `p5-offline` (1) | **RÉSOLUE** — les **12** exports ont été **supprimés** par leurs propriétaires (§4.2) ; `quality:deadcode` affiche désormais **`code mort : 0`** (§4.2.3). **Closed**. |
| `Q-02` | ~~`npm ls --all` signale `invalid: @types/node@22.10.7`~~ | **mineure** | `architecte` (`package.json`) | **RÉSOLUE** — `@types/node` est passé de `22.10.7` à **`22.20.7`**, qui satisfait la plage `^20.19.0 \|\| >=22.12.0` de `vite@8.4.0`. `npm ls --all` sort désormais en **0**, sans `invalid` (§6.1). **Closed**. |
| `Q-03` | ~~`npm audit` : **16 vulnérabilités**~~ → **3 vulnérabilités** au **2026-12-03**, **4** au **2026-12-11** : **2** sur `next@14.2.35` (**1** critique · **1** haute — `postcss` embarqué), **1** sur `cross-spawn@7.0.6` (**critique**, dépendance de **développement** tirée par `eslint`, avis **Windows** uniquement) et **1** sur `minimatch@11.0.9` (**faible**, **build** Serwist / **développement**) — détail, analyse d'exposition et décision en §6.2 | **majeure** (sur `next` : 1 critique, 1 haute ; le **+1** critique de développement est **hors exposition** — § 6.2) | `architecte` (`package.json`) | **ARBITRAGE DE L'ARCHITECTE — risque assumé** (et non point ouvert) : **résolue pour les dépendances de développement** au moment de l'arbitrage (`vitest`, `tsx`, `eslint`, `typescript-eslint` : **0 vulnérabilité** de sévérité moyenne ou critique). Un **avis** est depuisvenu sur `cross-spawn@7.0.6` (`GHSA-ghv9-86vm-4v8m`) : dépendance de **développement** transitivement tirée par `eslint`, l'avis **ne vise que Windows** — il ne touche **ni** le code livré **ni** le déploiement **Linux**, mais il **reste à suivre** à la prochaine montée d'`eslint`. Un second avis, **faible**, est depuisvenu sur `minimatch@11.0.9` (via `glob@14.0.6` ← `@serwist/next`, **build** ; et `@typescript-eslint/typescript-estree`, **développement**) : le serveur du POS **n'exécute jamais** de recherche de motifs — **hors exposition**, **consigné** (§ 6.2). **Résiduelle sur `next`** : la majoration vers `16.4.6` est **dedans la pile CDC** depuis `v2.30` (§ 4 — pile **imposée** `next@16.4.6` + **React 19** ; la pile **livrée** reste `next@14.2.35`, montée de dépendance **planifiée** en `P9.3`) ; le risque est **documenté et assumé** (§6.2.1) et un **sous-lot de migration** est **prévu** (phase 9 : `P9.3` → `P9.8`). **Closed** — sous réserve du sous-lot de migration. **Suite `P8.5`** : le **dossier de décision** « migration `next` 16.x » est produit (`docs/MIGRATION_NEXT_16.md`) — **aucune migration n'a été exécutée** ; l'exposition est **bornée** et la **décision de migration est en attente** du chef de projet ; la **cible de version recommandée** est **`16.4.6`** (arbitrage `16.4.6` vs `16.5.0` documenté dans le dossier : **gain de sécurité identique**, coût de régression **non nul** en `16.5.0`). |
| `Q-04` | **Périmètre de `C5`** : `prisma/seed.ts` (journal de progression de l'amorçage de base) utilise `console.log` **4 fois** (mesuré). Le périmètre écrit au brief ne cite pas ce fichier ; il est ici traité comme **outil d'amorçage** (zone d'exception), par cohérence avec `scripts/**` | **mineure** (écart de périmètre) | `architecte` (`prisma/**`) | **RATIFIÉ par l'architecte** — le seed est un **outil d'amorçage** de base, pas du code applicatif ; son périmètre est une **zone d'exception explicite**, au même titre que `scripts/**`. **Aucune modification de `prisma/seed.ts` n'est demandée.** **Closed**. |
| `Q-05` | `src/server/sales/refunds.ts:202-204` : l'identifiant `any` (nom de variable) est une **confusion permanente** dans un fichier de production | **mineure** (lisibilité ; le contrôle `C4` ne le signale pas) | `p3-caisse` | **RÉSOLUE** — les **deux** identifiants ont été renommés en `openShift` : `src/server/sales/refunds.ts:187` (`getRefundShift`, renommé par `p3-caisse`) et `src/server/sales/refund-service.ts:713` (`findRefundShift`, renommé par `p3-caisse` — **2 lignes**, aucun changement de comportement). **Il ne reste plus aucun identifiant nommé `any`** dans le code applicatif (§3.2, `A3`). **Closed**. |
| `Q-06` | **125 exports superflus** (§4.3) : le mot-clé `export` est inutile (le symbole est utilisé dans son fichier) | **informationnelle** (ce n'est pas du code mort) | tous | correction facultative ; sans effet sur le comportement. |
| `Q-07` | **359 types exportés par convention** (§4.4) | **informationnelle** | tous | aucune action : usage React/TypeScript courant (`export interface XProps`). |
| `Q-08` | **Arithmétique de la répartition des 12 écarts de lint** (§6.3) : l'architecte annonce « **10** corrigées par `eslint --fix`, **2** à la main, **1** corrigée manuellement dans `p41bis-entry.test.ts` », soit **13** pour **12** écarts mesurés | **informationnelle** (écart de **comptage**, aucun défaut de code) | `architecte` | **RATIFIÉ par l'architecte** — la lecture réconciliée fait foi : les **12** écarts se répartissent en **9** réellement **auto-corrigées** + **3** **manuelles** (les **2** `void`/`formData`, dont l'auto-correction aurait laissé le paramètre inutilisé, et la **1** déclaration de type explicite de `p41bis-entry.test.ts`, dont l'auto-correction aurait supprimé l'assertion et **cassé le cas `null`** du test). Mesure rejouée : ESLint déclare lui-même **10** écarts « *potentially fixable* » et **2** non auto-corrigeables (les deux `no-unnecessary-type-conversion`) — cf. §6.3. **Closed**. |
| `Q-09` | **Répartition « code de production » des 12 écarts de lint** : l'architecte les présente comme « **12 écarts de lint dans du code de production** » ; la mesure établit **8** en code de production et **4** en code de test | **informationnelle** (écart de **qualification**) | `architecte` | **RATIFIÉ par l'architecte** — la lecture réconciliée fait foi : **8** écarts en **code de production** et **4** en **code de test** (`p32-http-proof.test.ts`, `p43bis-http-proof.test.ts`, `pos-cart-storage.test.ts`, `p41bis-entry.test.ts`). Le détail fichier par fichier figure au §6.3. Aucun défaut fonctionnel dans les deux cas. **Closed**. |

---

## 6. Hygiene des dépendances

### 6.1 Versions réelles après la montée, et état de l'arbre

**Montée effectuée par l'architecte** (`package.json`, hors dépôt `p6-recette`) :

| Paquet | Version avant | Version **installée** (mesurée) | Nature de la montée |
| :--- | :--- | :--- | :--- |
| `postcss` | 8.4.49 | **8.5.34** | mineure (8.4 → 8.5) — **hors** de la plage vulnérable (`<= 8.5.22`) |
| `eslint` | 9.18.0 | **9.39.5** | mineure |
| `typescript-eslint` | 8.21.0 | **8.74.0** | mineure |
| `tsx` | 4.19.2 | **4.23.15** | mineure |
| `@types/node` | 22.10.7 | **22.20.7** | patch — **corrige `Q-02`** (§6.1.1) |
| `vitest` | 3.2.7 | **4.1.12** | **majeure** (Vite 8, transformation par `oxc`) |
| `next` | 14.2.35 | **14.2.35** | **inchangé** — voir §6.2 |
| `react` / `react-dom` | 18.3.1 | **18.3.1** | **inchangés** |

> **Adaptation unique imposée par `vitest@4`.** Vite 8 transforme désormais par
> **`oxc`** (et non plus par `esbuild`) : l'option se déclare dans `oxc.jsx`
> (`{ runtime: "automatic" }`). Le `tsconfig.json` déclare `"jsx": "preserve"`
> (exigence Next.js) et Vitest n'en hérite pas. **Le même réglage a été
> ajouté à `tests/vitest.config.ts`** (`p6-recette`), afin que la suite de
> preuves de qualité et la suite principale partagent le même réglage de
> transformation.

#### 6.1.1 État de l'arbre — `npm ls`

| Mesure | Commande | Résultat mesuré |
| :--- | :--- | :--- |
| Dépendances directes | `npm ls` | **sortie 0** — **38** dépendances directes listées (**22** de production, **16** de développement) |
| Arbre complet | `npm ls --all` | **sortie 0** — **0** `invalid`, **0** `missing` (hors dépendances optionnelles de plateforme), **0** `extraneous` — **870** lignes d'arbre |
| Corrections de `Q-02` | `npm ls --all \| rg invalid` | **0** occurrence — `@types/node@22.20.7` satisfait désormais la plage `^20.19.0 \|\| >=22.12.0` de `vite@8.4.0` |

> Les mentions `UNMET OPTIONAL DEPENDENCY` de `npm ls --all` concernent les
> **binaires de plateforme** de `rolldown`/`sass`/`terser`/`yaml` : ce sont des
> dépendances **optionnelles** non installées sur `linux-x64`, et npm les
> signale sans transformer la sortie en erreur (**code de sortie 0**). Elles
> ne constituent pas une anomalie de l'arbre.

**Correction de `Q-02` — vérifiée.** La cause était `@types/node@22.10.7`,
qui ne satisfait pas la plage `^20.19.0 || >=22.12.0` de `vite` (dépendance
transitive de `vitest`). La version **`22.20.7`** satisfait cette plage :
l'entrée `invalid` a disparu et `npm ls --all` sort en **0**. Le **type**
compile par ailleurs sans erreur (`npx tsc --noEmit` → **0**).

### 6.2 `npm audit` — chiffres réels, sans filtre

**4 vulnérabilités** : **0** info · **1** faible · **0** modérée · **1** haute · **2** critique.

> **Évolution mesurée : 16 → 4.** La révision 1 de ce dossier mesurait
> **16 vulnérabilités** (3 critiques, 1 haute, 10 modérées, 2 faibles). Après
> la montée de `postcss`, `eslint`, `typescript-eslint`, `tsx` et `vitest`,
> **plus aucune vulnérabilité de sévérité moyenne ou critique ne subsiste
> dans les dépendances de développement** : `vitest`, `tsx`, `eslint` et
> `typescript-eslint` sont **hors d'atteinte**. Les **2** vulnérabilités
> critiques restantes portent **toutes les deux** sur `next@14.2.35`.
>
> **Évolution du 2026-12-03 : 2 → 3.** Le troisième avis porte sur
> `cross-spawn@7.0.6` (`GHSA-ghv9-86vm-4v8m`, **critique**) — dépendance de
> **développement** tirée transitivement par `eslint` ; l'avis ne vise que
> les **commandes de lots Windows**, et le déploiement du POS est **Linux**
> (`scripts/db.sh`, PostgreSQL embarqué, `AGENTS.md` § 6). Il ne touche
> **aucun** code livré : il est **consigné**, et non une exposition du
> produit. L'analyse d'exposition de `next@14.2.35` est, elle, **inchangée**
> (§ 6.2.1).
>
> **Évolution du 2026-12-11 : 3 → 4.** La quatrième vulnérabilité porte sur
> `minimatch@11.0.9` (**faible**, `GHSA-3924-r96c-gp9w` — *Proto Key Bypasses
> Cache-Key Weighting in minimatch's Shared Matcher Cache*). Elle est tirée
> par **deux** chemins : `glob@14.0.6` (via `@serwist/next` — **build** du
> Service Worker) et `@typescript-eslint/typescript-estree` (**développement**).
> **Aucune exposition de runtime n'est mesurée** : le serveur du POS
> **n'exécute jamais** de recherche de motifs (`minimatch` n'est atteint qu'au
> **build**, par Serwist, ou par des outils de **développement**) ; le correctif
> est publié (`minimatch@11.0.10` et suivants). Elle est **consignée**, sans
> modifier l'analyse d'exposition de `next@14.2.35` (§ 6.2.1), qui reste
> **inchangée**.

**Commande et relevé :**

```bash
npm audit
# → 4 vulnerabilities (1 low, 1 high, 2 critical)
```

**Relevé JSON (extrait mesuré) :**

```
metadata.vulnerabilities → { info: 0, low: 1, moderate: 0, high: 1, critical: 2, total: 4 }
metadata.dependencies    → { prod: 220, dev: 227, optional: 90, peer: 1, peerOptional: 0, total: 482 }
```

| Paquet | Version installée | Gravité | Correctif proposé par npm | Nature | Exposition |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `next` | **14.2.35** | **critique** | `16.5.1` (**majeur**, hors pile **imposée** — la cible gelée par le CDC `v2.30` est **`16.4.6`**, § 4) — la **cible recommandée** par le dossier de décision `P8.5` est **`16.4.6`**, qui corrige la même plage (`docs/MIGRATION_NEXT_16.md` § 4) | **26** avis directs (3 critiques · 9 hautes · 12 modérées · 2 faibles) + **1** entrée transitive (`postcss`) | **partiellement ouverte** — voir ci-dessous |
| `postcss` (**embarqué dans `next`) | **8.4.31** (`next > postcss`) | **haute** | `next@16.5.1` (**majeur**) | **4** avis (2 hautes · 2 modérées) : XSS dans la sérialisation CSS, lecture arbitraire de fichier via `sourceMappingURL`, traversée de chemin | **fermée** pour le `postcss` de premier niveau |
| `cross-spawn` (**dépendance de développement**, `eslint` → `cross-spawn`) | **7.0.6** | **critique** | `cross-spawn` **7.1.1** (la plage vulnérable mesurée par npm est `7.0.0 – 7.1.0` ; les versions **7.1.1**, **7.1.2** et **8.0.0** sont publiées) | **3** avis (`GHSA-ghv9-86vm-4v8m` **critique**, `GHSA-m6qr-m48x-3xhh` et `GHSA-w3gc-668g-rf8f` **hautes**) : injection de commande et injection d'argument sur **Windows** à l'exécution de lots via `spawn` | **sans exposition** — développement seul, avis **Windows** uniquement, déploiement **Linux** |
| `minimatch` (**build** via `glob@14.0.6` ← `@serwist/next` · **développement** via `@typescript-eslint/typescript-estree`) | **11.0.9** | **faible** | `minimatch` **11.0.10** (la plage vulnérable mesurée par npm est `11.0.6 – 11.0.9`) | **1** avis (`GHSA-3924-r96c-gp9w`) : contournement de la pondération de clé de cache dans le cache de correspondance partagé | **sans exposition** — atteinte au **build** (Serwist) et par des outils de **développement** ; le serveur du POS **n'exécute jamais** de recherche de motifs |

> **Le `postcss` de premier niveau n'est plus vulnérable.** `npm ls postcss`
> confirme : `postcss@8.5.34` (racine, `devDependencies`) est **dédupliqué** par
> `autoprefixer`, `tailwindcss` et `vite@8.4.0`. La seule copie vulnérable est
> **`next@14.2.35 > postcss@8.4.31`** (`<= 8.5.22`) : elle est **imbriquée**
> dans `next` et **n'est pas** imputable à la dépendance `postcss` du projet.

#### 6.2.1 Analyse d'exposition — `next@14.2.35`

Les **26** avis couvrent la plage `<= 16.3.0-preview.10` : **aucune version
14.x n'est corrigée**, le correctif exige la **majoration** vers `16.4.6`
(`npm audit` propose aujourd'hui `16.5.1` ; les **deux** versions corrigent la
plage — la cible **`16.4.6`** est celle **recommandée** par le dossier de
décision `P8.5`, `docs/MIGRATION_NEXT_16.md` § 4, et l'**arbitrage** entre les
deux versions candidates est **renvoyé au chef de projet**). L'analyse
ci-dessous porte sur la configuration **réelle et mesurée** de ce projet.

| Famille d'avis | Chemin d'atteinte dans ce projet | **Mesure** | Verdict |
| :--- | :--- | :--- | :--- |
| **RCE via l'optimiseur d'images** (AVIF — `GHSA-2xp9-vwfh-vxw4`, SVG — `GHSA-2464-fhr4-w9xw`) | exige un fichier **`.avif`** ou **`.svg`** servi par l'optimiseur | `find public -type f \| sed 's/.*\.//' \| sort \| uniq -c` → **`5` `.png`, `2` `.webp`, `1` `.js`**, **aucun `.avif`, aucun `.svg`** ; `rg -n "images\|dangerouslyAllowSVG\|remotePatterns\|avif" next.config.mjs` → **aucune sortie** : `next.config.mjs` ne définit **aucune** section `images`, donc `remotePatterns` est **vide** (URL distantes rejetées) et `dangerouslyAllowSVG` reste à **`false`** (défaut). L'optimiseur ne sert donc que des images **locales** en PNG/WebP. | **exposition fermée** |
| **RCE non authentifiée sur serveur Windows** (`GHSA-p293-qw3h-jr36`) | cible une installation **Windows** | déploiement **Linux** (`scripts/db.sh`, PostgreSQL embarqué, `AGENTS.md` § 6) | **non applicable** |
| **Déni de service non authentifié** — famille Server Components / Server Actions (`GHSA-h25m-26qc-wcjf`, `GHSA-q4gf-8mx6-v5v3`, `GHSA-8h8q-6873-q5fj`, `GHSA-m99w-x7hq-7vfj`, `GHSA-p3m5-59mp-jv5r`) | atteint le serveur Next sans authentification | `npm run quality:security` → **59** Server Actions (**38** en écriture, **21** en lecture seule) ; **26** routes servies par `npm run build` ; depuis le sous-lot `P7.5`, **deux bornes** et un **refus de méthode** sont en place — détail ci-dessous | **exposition bornée — risque résiduel réduit, non supprimé** |
| **Payload Server Action non borné en runtime Edge** (`GHSA-4c39-4ccg-62r3`) | exige une route **Server Action** exécutée en **runtime Edge** | `rg -n "runtime\s*[:=]\s*['\"]edge['\"]" src/` → **aucune sortie** : **aucune** route ne déclare `runtime: "edge"`, donc **aucune Server Action ne s'exécute en Edge**. *(Précision : le **middleware** s'exécute bien en Edge Runtime — c'est le **défaut** de Next.js 14 pour `middleware.ts`, et il est documenté comme tel dans `src/middleware.ts:61,67-70` ; mais il ne porte **aucune** Server Action.)* | **exposition fermée** |
| **Divulgation de points d'accès « Server Function »** (`GHSA-955p-x3mx-jcvp`) | fonctionnalité **Next 15+** | le projet est en **Next 14.2.35** | **non applicable** |

**Le risque résiduel est donc circonscrit** à la **famille « déni de service
non authentifié »** (Server Components / Server Actions), plus la
divulgation/SSRF/empoisonnement de cache associés. Les **deux** chemins
d'exécution de code à distance (optimiseur d'images AVIF/SVG, serveur
Windows) sont **fermés** dans la configuration réelle de ce projet.

##### La surface d'attaque locale — ce que le sous-lot `P7.5` a changé

> **Rappel du fait.** Le POS tourne sur le **réseau local** de la boutique :
> un téléphone, une tablette ou un portable branchés sur le même Wi-Fi que la
> caisse peuvent interroger le serveur **directement**, sans navigateur, sans
> session, sans permission. Un `POST` **volumineux** vers une route du POS
> faisait charger le corps **en mémoire** **avant** toute vérification. C'est
> cette exposition — et elle seule — que le sous-lot `P7.5` traite.

**Les deux bornes — complémentaires, pas redondantes.**

| Borne | Porteur | Ce qu'elle arrête | Valeur |
| :--- | :--- | :--- | :---: |
| **Traitement** | `experimental.serverActions.bodySizeLimit` (`next.config.mjs`) | le corps qu'une Server Action accepte de **traiter** | **256 Kio** (262 144 o) |
| **Réception** | middleware (`src/middleware.ts`, sur l'en-tête `Content-Length`, via `MAX_REQUEST_BODY_BYTES` de `src/lib/access-protocol.ts`) | le corps que le serveur accepte de **charger en mémoire** | **1 Mio** (1 048 576 o) |

La borne de **réception** arrête la requête **avant** la lecture du corps ;
la borne de **traitement** arrête l'**exécution** de l'action. L'ordre est
**intentionnel** : une borne de réception **sous** la borne de traitement
rendrait celle-ci **inatteignable** — elle deviendrait une **déclaration
morte**.

**La justification de la valeur `256 Kio`.** Le pire cas **légitime mesuré**
est de **43 814 octets** (≈ **42,8 Kio**) : un panier de **120 lignes**,
chaque ligne portant la note la plus longue que l'interface autorise
(**240** caractères). La marge est donc de **5,98×** : la borne tolérerait
**717 lignes** entièrement annotées. Une valeur plus basse (**64 Kio**,
**128 Kio**) **casserait une vente en boutique** — c'est le risque principal
du lot, non l'absence de borne. Les mesures sont **rejouables** : la preuve
`P7.5`, cas (h), recalcule les mêmes corps à partir des mêmes formes
d'arguments et vérifie la marge.

**Le refus de méthode.** Les verbes que l'application **n'implémente pas** —
`PUT`, `PATCH`, `DELETE` — sont refusés **avant** l'application, en **`405`**,
en **JSON** (`{ "error": "method-not-allowed" }`), avec l'en-tête
**`Allow: GET, HEAD, POST`** (RFC 9110 § 15.5.6). Le refus est
**indépendant de la session et de la permission** : c'est une restriction de
**surface**, non une permission — un utilisateur authentifié **et** autorisé
obtient le même refus qu'un visiteur anonyme. Le dépôt ne contient qu'**un
seul** route handler (`src/app/api/auth/[...nextauth]/route.ts`, qui n'exporte
que `GET` et `POST`) et **aucune** Server Action invoquée autrement qu'en
`POST` : le refus ne peut donc rien casser. C'est **prouvé statiquement** par
`src/lib/__tests__/p75-surface-contract.test.ts`, cas (f).

**Le changement de périmètre `/api/auth/**`.** `/api/auth/**` **n'est plus
exclu** du middleware : il le traverse pour subir les **deux** refus de
surface, puis est **laissé passer** sans consulter la session ni les
permissions (son flux de connexion est **inchangé**). Raison : c'est le point
d'entrée **non authentifié** du projet, et `next@14.2.35` ne pose **aucune**
borne de corps sur un route handler — le handler d'Auth.js lit le corps de la
requête de connexion **entièrement** et **sans limite** (`@auth/core`,
`getBody`). Sans ce passage, un `POST /api/auth/callback/credentials`
volumineux resterait à découvert.

**Ce qui reste non couvert — consigné tel quel, sans atténuation.**

- **Le transfert par morceaux** (`Transfer-Encoding: chunked`) ne déclare pas
  de longueur : il **échappe** à la borne de réception. Sur une Server
  Action, le framework la refuse ensuite, mais **après** lecture. Sur un
  route handler (Auth.js), **aucune** autre borne n'existe : c'est **le seul
  vecteur non couvert** par le sous-lot.
- La borne de traitement compare une **longueur de caractères** (UTF-16), non
  un nombre d'octets : en octets, elle est plus permissive (≈ **512 Kio**
  pour des caractères latins accentués).
- Le refus du framework est **effectif** (l'action n'est pas exécutée, aucune
  écriture) mais son statut HTTP est **`500`**, pas `413`
  (`next@14.2.35` ne propage pas l'`ApiError(413)` sur le chemin d'une Server
  Action en `POST`).
- La borne de traitement ne s'applique **ni aux route handlers**, **ni** à la
  branche « MPA » (un `<form action>` sans JavaScript, sans en-tête
  `Next-Action`) : le POS n'emploie pas ce chemin.
- `experimental.serverActions.allowedOrigins` reste **volontairement vide** :
  cette option **contourne** le contrôle CSRF de Next.js, elle ne le
  restreint pas. Le contrôle CSRF reste celui du framework — actif par
  défaut.
- La migration `next` **16.4.6** est **dedans la pile imposée** par le CDC
  depuis `v2.30` (§ 4), **planifiée** (`P9.3` → `P9.8`) : le risque est
  **réduit**, non **supprimé**. **Suite `P8.5`** : le **dossier de décision**
  est produit
  (`docs/MIGRATION_NEXT_16.md`) — **aucune migration n'a été exécutée** ;
  l'exposition est **bornée** et la **décision de migration est en attente**
  du chef de projet.

**Les preuves** — `src/lib/__tests__/p75-local-surface.test.ts` (preuve
**HTTP**, opt-in `P75_HTTP_PROOF=1`, cas (a) à (j) : **10/10**) et
`src/lib/__tests__/p75-surface-contract.test.ts` (preuve **statique**,
cas (a) à (g) : **7/7**), soit **17/17**. Les **dents** sont prouvées par
**deux** mutations contrôlées de l'architecte (`M-P75-M1` : `bodySizeLimit`
retiré ⇒ **3** tests rouges ; `M-P75-M2` : restriction de méthode
neutralisée ⇒ **4** tests rouges), **toutes retirées**.

**La pile imposée par le CDC (`v2.30`, § 4) est `next@16.4.6` + React 19 ; la
pile livrée reste `next@14.2.35`** — la montée de dépendance est **planifiée**
(phase 9 : `P9.3` → `P9.8`). `next@16.4.6` est **deux versions majeures**
au-dessus de `next@14.2.35` : il emporte **React 19**, change le contrat de
`next-intl`, de `next-auth` et de **Serwist**, et exige de reprendre les
**26** routes, les **1 423** tests, le **middleware** et les **RSC**. La
majoration n'est donc **plus une sortie de la pile imposée** : c'est la
**pile imposée elle-même** qui attend la pile livrée.

**Décision de l'architecte (à acter).** Ne **pas** faire la majoration dans le
cadre de `P6.3` ; **planifier un sous-lot de migration** **après** le
sign-off (`P6.4`), avec **revalidation complète** (build, suite des
**1 423** tests, preuves HTTP, `db:verify`) et **amendement du CDC** si la
migration est retenue. Le risque résiduel est **documenté** et **assumé** :
le POS est déployé **sur le poste du commerçant**, sur un **réseau local**,
et n'est **pas exposé à Internet**.

**Suite `P8.5` — le dossier de décision est produit.** Le sous-lot `P8.5`
(*dossier de décision « migration `next` 16.x »*) a **documenté** ce que la
décision ci-dessus laissait **implicite**. Le dossier
`docs/MIGRATION_NEXT_16.md` :

- **recense les points de contact réels** dans ce dépôt (`fichier:ligne`) :
  **14** pages à paramètres asynchrones, **4** appels `cookies()`/`headers()`
  synchrones, **1** option de configuration supprimée, **1** renommage
  `middleware` → `proxy` qui **heurte la contrainte Edge** documentée de
  `src/middleware.ts`, **1** bascule d'architecture PWA si Turbopack est
  adopté, et **0** occurrence des suppressions dures de React 19 ;
- **mesure le coût de revalidation** : **43** fichiers de preuve,
  **1 671** tests, **26** routes servies, **59** Server Actions, **8**
  garde-fous, **192** fichiers de preuve cités, campagne « une par une »
  **10 min 06 s** ;
- **arbitre** `16.4.6` vs `16.5.0` : **gain de sécurité identique** (même
  plage `<= 16.3.0-preview.10`, même `postcss` embarqué **8.5.23**),
  `16.5.0` étant une **mineure** (navigations mises en cache, `use cache`
  activé par défaut, télémétrie `Request Insights`, `fast-jwt`, serveur Go
  expérimental) **sans rapport avec la sécurité** → **recommandation :
  `16.4.6`** ;
- **recommande** l'issue **(B) — migration planifiée**, avec ses **conditions**
  (amendement CDC ratifié, levée des réserves de terrain, arbitrage de
  version, décision PWA, décision middleware), ses **critères de go / no-go**
  et un **plan de migration proposé** — **non exécuté** ;
- **pose les questions ouvertes** (`Q1`…`Q10`) au chef de projet.

> **Le statut du risque résiduel change de forme, pas de fond.** Il ne s'agit
> **plus** d'une **exposition ouverte** dont la correction dépend d'une
> décision de pile **non instruite** : c'est une **exposition bornée**
> (bornage `P7.5`) **dont la décision de migration est en attente**, et dont
> le **coût** est désormais **chiffré**. La **décision** reste humaine :
> ni l'architecte, ni l'agent recette ne peuvent la prendre à la place du
> chef de projet, et **aucune** migration n'a été exécutée pour la devancer.

#### 6.2.2 Ce qui reste à traiter à court terme (hors majoration)

> **État mesuré le 2026-12-03** : les **deux** premiers leviers ont été
> **actionnés** par le sous-lot `P7.5` ; seul le **troisième** — la
> documentation de l'exposition — reste permanent, et il est fait.

| Levier | Effet | Contrainte | État |
| :--- | :--- | :--- | :--- |
| **Borner la taille des payloads de Server Action** (`serverActions.bodySizeLimit`) | réduit la surface du déni de service non authentifié | `next.config.mjs` — dépôt de l'architecte | ✅ **Fait — sous-lot `P7.5`** : borne de **traitement** à **256 Kio** (262 144 o), valeur justifiée par le pire cas légitime mesuré (**43 814 o**, marge **5,98×**) ; prouvée par la preuve `P7.5` (cas (h) : le pire cas légitime est **encaissé**) |
| **Restreindre la méthode** sur les routes servies | idem, au plus près du terminal | dépôt `p3-caisse` | ✅ **Fait — sous-lot `P7.5`** : `PUT`, `PATCH` et `DELETE` sont refusés **en `405` JSON**, avec l'en-tête **`Allow: GET, HEAD, POST`**, **avant** l'application et **indépendamment** de la session ; la restriction porte sur **toutes** les routes servies, `/api/auth/**` comprise |
| **Borner la réception** du corps (avant chargement en mémoire) | arrête la requête **avant** la lecture du corps — la seule borne qui protège un route handler | dépôt `p3-caisse` (middleware) | ✅ **Fait — sous-lot `P7.5`** : **1 Mio** sur l'en-tête `Content-Length` (`MAX_REQUEST_BODY_BYTES`) ; **incomplet** pour le corps en **transfert par morceaux** (seul vecteur non couvert, § 6.2.1) |
| **Documentation de l'exposition** | trace l'acceptation de risque | fait par ce dossier (§6.2.1) | ✅ **Fait** — dossier de qualité, dossier de durcissement, journal de recette et dossier de sign-off |

### 6.3 Les **12** écarts de lint révélés par la montée d'ESLint

La montée `eslint` 9.18.0 → **9.39.5** (et `typescript-eslint` 8.21.0 →
**8.74.0**) a activé des règles plus récentes. Sur les **21** fichiers
modifiés de l'arbre, **10** fichiers présentaient des écarts : **12** au
total, tous **réels** au sens d'ESLint, et **tous sans effet fonctionnel**.

**Méthode de mesure (rejouable, sans modifier l'arbre).** L'état *avant
correction* des fichiers est relu depuis Git et injecté dans ESLint par
l'entrée standard :

```bash
cd /home/patson/patson-dev/kwame
git diff --name-only src/ | while read -r f; do
  git show "HEAD:$f" | npx eslint --stdin --stdin-filename "$f"
done
```

**Relevé mesuré — 12 écarts, dans 10 fichiers :**

| Règle | Nb | Fichiers et lignes (avant correction) |
| :--- | ---: | :--- |
| `@typescript-eslint/no-unnecessary-type-assertion` | **8** | `src/lib/select-hint.ts:38` · `src/server/analytics/sales.ts:187` et `:201` · `src/server/users/audit.ts:160` · `src/server/customers/audit.ts:186` · `src/server/sales/sale-service.ts:1720` · `src/lib/__tests__/pos-cart-storage.test.ts:104` · `src/lib/__tests__/p41bis-entry.test.ts:46` |
| `@typescript-eslint/no-unnecessary-type-conversion` | **2** | `src/lib/__tests__/p32-http-proof.test.ts:469` (`.toString()` sur une chaîne) · `src/lib/__tests__/p43bis-http-proof.test.ts:533` (`Number()` sur un nombre) |
| `@typescript-eslint/no-meaningless-void-operator` | **2** | `src/server/analytics/actions.ts:40` · `src/server/audit/actions.ts:118` |

| Nature du code | Fichiers | Nb |
| :--- | :--- | ---: |
| **Code de production** | `src/lib/select-hint.ts`, `src/server/analytics/sales.ts` (×2), `src/server/users/audit.ts`, `src/server/customers/audit.ts`, `src/server/sales/sale-service.ts`, `src/server/analytics/actions.ts`, `src/server/audit/actions.ts` | **8** |
| **Code de test** | `src/lib/__tests__/p32-http-proof.test.ts`, `p43bis-http-proof.test.ts`, `pos-cart-storage.test.ts`, `p41bis-entry.test.ts` | **4** |
| **Total** | **10** fichiers | **12** |

**Aucun défaut fonctionnel.** Les **12** écarts sont, par construction, des
**no-ops** : le message d'ESLint le dit lui-même — « *This assertion is
unnecessary since it does not change the type of the expression* » pour les
**8** assertions, « *Calling a string's `.toString()` method does not change
the type or value* » et « *Passing a number to `Number()` does not change the
type or value* » pour les **2** conversions, « *void operator is useless
here* » pour les **2** opérateurs `void`. **Le type était déjà conforme** :
supprimer l'assertion ne change **ni** le type **ni** la valeur à l'exécution.

**Corrections appliquées (par l'architecte) — lecture réconciliée, ratifiée
le 2026-11-30 (`Q-08`).**

| Correction | Nb **retenu** | Détail |
| :--- | ---: | :--- |
| **automatiques** | **9** | **7** corrections produites par `eslint --fix` + **2** corrections mécaniques des conversions de type (`no-unnecessary-type-conversion`), que la règle d'ESLint ne déclare pas auto-corrigeables mais qui sont des **no-ops** de même nature |
| **manuelles** — opérateur `void` + paramètre inutilisé | **2** | `src/server/analytics/actions.ts` et `src/server/audit/actions.ts` : `formData` → **`_formData`** (le paramètre est réellement inutilisé : le rapport porte sur les périodes du tableau de bord, resp. sur la fenêtre glissante de sept jours) et **suppression de l'expression `void formData;`** — l'auto-correction d'ESLint aurait supprimé l'opérateur `void` mais **laissé le paramètre inutilisé** |
| **manuelle** — déclaration de type explicite | **1** | `src/lib/__tests__/p41bis-entry.test.ts` : l'assertion `1000 as number \| null` est signalée comme superflue, mais l'**auto-correction aurait supprimé l'assertion** et fait déduire `number` au lieu de `number \| null` — ce qui aurait **cassé le cas `null`** du test. Correction retenue : **déclaration explicite** du type `number \| null` par une interface `PaymentHarness` |
| **Total retenu** | **12** | = **9** auto-corrigées + **3** manuelles → **12** écarts mesurés |

> **Mesure rejouée (2026-11-30).** La commande du §6.3, rejouée sur l'état
> *avant correction* relu depuis Git, redonne **12** écarts dans **10**
> fichiers, dont **10** déclarés « *potentially fixable with the `--fix`
> option* » par ESLint et **2** non auto-corrigeables (les deux
> `no-unnecessary-type-conversion` de `p32-http-proof.test.ts:469` et
> `p43bis-http-proof.test.ts:533`). La répartition **8** / **4** entre code de
> production et code de test est **inchangée**. Les deux écarts de
> comptabilité signalés par `Q-08` et `Q-09` sont donc **ratifiés** et
> **clos** : aucun code n'en pâtit, le **verdict du §7** n'en dépend pas.

**Suite complète rejouée le 2026-12-11 (§ 7)** : **1 423** tests verts
(**102** fichiers passés, **38** ignorés — **140** fichiers), build **succès**
(**26** routes), `npx tsc --noEmit` → **0** erreur, `npm run lint` → **0**
erreur et **0** avertissement, `npm run quality:all` → **0** sur les **huit**
garde-fous.

---

## 7. Conclusion

**Verdict du contrôle qualité : conforme.** Les deux anomalies qui
conditionnaient ce verdict en révision 1 sont **levées** :

- `Q-01` (**12** exports morts) → **résolue** : les **12** ont été supprimés
  par leurs propriétaires, `quality:deadcode` affiche **`code mort : 0`**
  (§4.2, §4.2.3) ;
- `Q-03` (**16** vulnérabilités de dépendances) → **ramenée à 2** sur
  `next@14.2.35` : plus aucune vulnérabilité dans les dépendances de
  développement au moment de l'arbitrage ; les **2** résiduelles portent sur
  `next@14.2.35` et sont **analysées**, **bornées** et **assumées** (§6.2) —
  **arbitrage de l'architecte**, pas un point ouvert. *(Un **troisième**
  avis est apparu le **2026-12-03** sur `cross-spawn@7.0.6` — dépendance de
  **développement** tirée par `eslint`, avis **Windows** uniquement : il est
  **consigné** et **sans exposition**, §6.2. Un **quatrième**, **faible**, est
  apparu le **2026-12-11** sur `minimatch@11.0.9` — **build** Serwist et
  **développement** : le serveur du POS **n'exécute jamais** de recherche de
  motifs, il est donc **consigné** et **sans exposition**, §6.2.)*

Les quatre points **arbitrés** par l'architecte lors de cette passe sont
consignés au §5 et **clos** : `Q-03` (risque **assumé**, migration planifiée
après le sign-off), `Q-04` (**ratifié** — `prisma/seed.ts` est une zone
d'exception explicite), `Q-05` (**résolue** — les **deux** identifiants ont
été renommés) et `Q-08`/`Q-09` (**ratifiés** — lecture réconciliée de
l'architecte : **9** auto-corrigées + **3** manuelles ; **8** écarts en code
de production, **4** en code de test). Restent consignés au §5 : `Q-06`/`Q-07`
(informationnels, aucune action) et le **risque résiduel** de déni de service
non authentifié sur `next@14.2.35`, dont la migration est **planifiée après**
le sign-off — ce risque est désormais **borné** (deux bornes et refus de
méthode, § 6.2.1) : il est **réduit**, non **supprimé**.

**Suite `P8.5` — le dossier de décision est produit, la décision ne l'est
pas.** Le sous-lot `P8.5` (*dossier de décision « migration `next` 16.x »*) a
**documenté** le risque résiduel `Q-03` au lieu de l'**exécuter** :
`docs/MIGRATION_NEXT_16.md` recense les **points de contact réels** dans ce
dépôt, **mesure** le **coût de revalidation**, **arbitre** `16.4.6` vs
`16.5.0`, **expose** le **coût du statu quo** et **recommande** une issue
**(B) — migration planifiée**, avec ses **conditions** et ses **critères de
go / no-go**. **Aucune migration n'a été exécutée** : le statut du risque
résiduel passe de « **exposition ouverte** » à « **exposition bornée,
décision de migration en attente** ». Le **verdict** reste **humain** :
`Q-03` demeure **clos au titre du risque assumé et borné**, et **ouvert au
titre de la décision de pile**, laquelle appartient au **chef de projet**.

### 7.1 Tableau de rejeu — chiffres re-mesurés le 2026-12-12

| Contrôle | Commande | Sortie | Anomalie |
| :--- | :--- | :---: | ---: |
| Typage | `npx tsc --noEmit` | **0** erreur | 0 |
| Lint | `npm run lint` | **0** erreur, **0** avertissement | 0 |
| Build | `npm run build` | **succès**, **26** routes | 0 |
| Schéma | `npx prisma validate` | **valide** | 0 |
| Tests | `npm test` | **1 423** tests verts (**102** fichiers passés, **39** ignorés — **141** fichiers) | 0 |
| Preuves de qualité | `npm run test:quality` | **25** tests verts (**9** ignorés — **34** tests) | 0 |
| Marqueurs de chantier | `npm run quality:todos` | **0** occurrence | 0 |
| Couverture | `npm run quality:coverage` | **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **192** preuves | 0 |
| Sécurité | `npm run quality:security` | **411** modules · **59** Server Actions (**38** en écriture · **21** en lecture) · **51** sites d'écriture d'audit · **46** actions d'audit distinctes · inventaire **41** lignes (**41 ✅ · 0 ⚠️ · 0 ❌**) | 0 |
| Accessibilité | `npm run quality:a11y` | **284** cibles interactives · **22/22** couples de couleur ≥ AA | 0 |
| Qualité élargie | `npm run quality:code` | **609** fichiers parcourus · **576** fichiers de code · **7** contrôles | 0 |
| Chaîne complète | `npm run quality:all` | **0** — les **huit** garde-fous enchaînés | 0 |
| Code mort | `npm run quality:deadcode` | **567** modules · **1 925** exports · **484** sans consommateur · **code mort : 0** | **0** |
| Documentation | `npm run quality:docs` | **0 anomalie** — 5 documents de livraison · **15** documents analysés · 26 routes servies · 24 routes citées · **369** commandes vérifiées · 678 clés i18n vérifiées · 57 titres par guide · **101** liens vérifiés | 0 |
| Manifeste d'actions | `npm run quality:actions` | **0** action à durcir — **553** modules analysés · **34** fichiers clients exposés · **22** modules `"use server"` atteints · **55** actions exposées | 0 |
| Base | `npm run db:verify` | **137** contrôles réussis (avant **et** après `npm test`, et après **chacune** des preuves HTTP rejouées) | 0 |
| Arbre de dépendances | `npm ls` / `npm ls --all` | sortie **0** · **0** `invalid` · **0** `missing` · **0** `extraneous` · **870** lignes d'arbre | **0** |
| Vulnérabilités | `npm audit` | **4** (2 critiques — `next` et `cross-spawn` (développement, Windows) — 1 haute `postcss` embarqué dans `next` — 1 faible `minimatch` (build/développement)) — **482** dépendances inspectées (220 prod · 227 dev · 90 optionnelles · 1 pair) | **2** (assumées, §6.2) + **2** sans exposition |

> Le compteur des **commandes** et des **liens** vérifiés par `quality:docs`
> (**369** et **101**) est celui de la **passe du 2026-12-12** (sous-lot
> `P9.1`, « cadrage de la migration `next` 16.x » — la passe précédente, sous-lot
> `P8.5`, portait **332** et **85**) : il dépend du contenu des documents
> eux-mêmes, il est donc **re-mesuré** à chaque modification de `docs/**` — c'est
> le **seul** compteur de ce tableau qui bouge avec la documentation. Les **7**
> autres sont des compteurs de **code livré**, insensibles à la rédaction.

### 7.2 Rejeu des **42** fichiers de preuve opt-in

Les **42** fichiers de preuve HTTP et de performance activés par une variable
`*_PROOF` sont **ignorés par défaut** (ils exigent une variable
d'environnement `*_PROOF=1` — **39** d'entre eux sont **intégralement**
ignorés par défaut ; **3** portent des cas toujours exécutés). Ils ont été
**rejoués en une seule invocation**, sans parallélisme entre fichiers, contre
le **serveur de production démarré** (`npm run build` puis
`bash .opencode/serve.sh` — `GET /login` → **200**).

```bash
env $(grep -rhno "process\.env\[\"[A-Z0-9_]*PROOF[A-Z0-9_]*\"\]" src/lib/__tests__/*.test.ts tests/*.test.ts \
  | sed 's/.*env\["\([^"]*\)"\].*/\1/' | sort -u | sed 's/^/ /;s/$/=1/' | tr -d '\n') \
  npx vitest run --no-file-parallelism
```

| Mesure | Résultat — **re-mesuré le 2026-12-12** (sous-lot `P8.5`) |
| :--- | :--- |
| Fichiers de preuve activés | **42** (**41** variables `*_PROOF` distinctes — `P23_SCENARIO_PROOF` porte sur **deux** fichiers) |
| Fichiers de test exécutés | **141** (suite par défaut : **102** fichiers ; + les **39** fichiers de preuve ignorés par défaut) |
| Tests passés | **1 671 / 1 671** |
| Tests échoués | **0** |
| Tests ignorés | **0** |
| Durée | **172,17 s** (horloge : **173,04 s**) |

> Le total de **1 671** est **exactement** celui de `npm test` (**1 423** verts
> + **248** ignorés) : l'activation des fichiers de preuve n'ajoute
> **aucun** test et n'en retire **aucun** — elle transforme les **248** tests
> ignorés en tests **exécutés**, tous verts. **Aucun fichier de preuve n'est
> en défaut.**
>
> **Preuve complémentaire `P6.1`** — le fichier opt-in
> (`tests/p61-recette-http.test.ts`) n'est **pas** couvert par le motif
> `*_PROOF` (il est activé par `P61_RECETTE_HTTP=1`) : il a été rejoué
> séparément contre le même serveur → **28 / 28** tests verts (les **25** de
> `tests/quality-code.test.ts` et les **3** de la preuve de recette `P6.1`).
> **Preuve complémentaire `P8.3`** — le fichier
> (`tests/p83-action-manifest-http.test.ts`) est activé par
> `P83_HTTP_PROOF=1` : il a été rejoué séparément contre le même serveur →
> **31 / 31** tests verts.
>
> **Preuve complémentaire `P8.4`** — le fichier
> (`src/lib/__tests__/p84-pack-breakdown-proof.test.ts`) est activé par
> `P84_HTTP_PROOF=1` : il est **compris** dans le rejeu groupé ci-dessus
> (**6 / 6** verts).
>
> **Aucun fichier de preuve n'est en défaut** — **43 / 43** fichiers de preuve
> du dépôt : **42** activés par une variable `*_PROOF` (**41** dans
> `src/lib/__tests__/` + **1** dans `tests/`) + **1** preuve de recette `P6.1`
> activée par `P61_RECETTE_HTTP=1`. (Un **42ᵉ** fichier de
> `src/lib/__tests__/` — `p75-surface-contract.test.ts` — mentionne « PROOF »
> dans un commentaire mais ne porte **aucune** variable : il est **toujours**
> exécuté et n'est donc pas un fichier opt-in.)
>
> **Campagne « une par une »** (protocole `P8.1`,
> `.opencode/replay-p82bis.sh`) — **45 itérations** (arrêt du serveur →
> `prisma migrate reset --force --skip-seed` → `prisma db seed` →
> redémarrage → preuve → `npm run db:verify` **137/137** après chacune) :
> **10 min 06 s** mesurées (journaux `.opencode/proof-campaign-*.log`, du
> **2026-12-10 05:06:10** au **05:16:16**). C'est cette campagne — et non le
> rejeu groupé — qui constitue **l'unité de coût** d'une revalidation
> complète après une migration de pile (dossier `docs/MIGRATION_NEXT_16.md`
> § 3.4).

### 7.3 Commandes qui rejouent tout

```bash
npx tsc --noEmit && npm run lint && npm run build && npx prisma validate \
  && npm test && npm run test:quality && npm run quality:all \
  && npm run db:verify && npm ls && npm ls --all && npm audit
```

> `npm run quality:all` enchaîne désormais les **huit** garde-fous
> (`todos`, `coverage`, `security`, `a11y`, `code`, `deadcode`, `docs`,
> `actions`) : ni `npm run quality:deadcode` ni
> `npm run quality:actions` n'ont plus à être appelés séparément.

Puis, contre le serveur de production redémarré :

```bash
bash .opencode/serve.sh
env $(grep -rhno "process\.env\[\"[A-Z0-9_]*PROOF[A-Z0-9_]*\"\]" src/lib/__tests__/*.test.ts tests/*.test.ts \
  | sed 's/.*env\["\([^"]*\)"\].*/\1/' | sort -u | sed 's/^/ /;s/$/=1/' | tr -d '\n') \
  npx vitest run --no-file-parallelism
P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts
P75_HTTP_PROOF=1 npx vitest run \
  src/lib/__tests__/p75-local-surface.test.ts src/lib/__tests__/p75-surface-contract.test.ts
```

> **Protocole** : après `npm run build`, redémarrer le serveur
> (`bash .opencode/serve.sh`) ; après tout `npm run db:reset`, le redémarrer
> également. La base doit être démarrée (`scripts/db.sh status`).
