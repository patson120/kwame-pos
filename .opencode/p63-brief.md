# Sous-lot `P6.3` — **Contrôle qualité** : 0 marqueur de chantier, code sans code mort

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P6.3` (phase 6 — Recette, durcissement & livraison) — **4ᵉ lot de la phase 6**
- **Intitulé** : contrôle qualité — **0 TODO/FIXME/placeholder**, `tsc`/lint/build au vert, **zéro code mort**
- **Agent responsable** : `p6-recette`
- **Livrables CDC** : **6.6** (contrôle qualité) · **6.7** (recette qualité)
- **Exigences exactes** : `NFR-05` `AC-14` `I18N-03` `NFR-07`
- **Dépendances** : `P6.2` ✅ (commit `f894b72`) · `P6.2 bis` ✅ (commit `9f2656e`)

### Ce que le projet a DÉJÀ fait pour toi

- `quality:todos` (`src/lib/quality/check-todos.ts`) parcourt **tout** le dépôt livrable et échoue sur les **3** marqueurs de chantier assemblés (`TO`+`DO`, `FIX`+`ME`, `place`+`holder`) — **0 occurrence** aujourd'hui. **Ne le modifie pas** (dépôt `p1-socle`) et **ne le réimplémente pas** : ton garde-fou doit **l'appeler**, pas le copier.
- `quality:coverage` (133 exigences · **128 ✅ / 5 ⚠️ / 0 ❌** · **180** preuves vérifiées), `quality:security` (59 Server Actions · 39 en écriture · 49 sites d'audit · journal append-only), `quality:a11y` (283 cibles · **0** sous 48 px · 22/22 couples ≥ AA) — les **3** sont à **0 anomalie**.
- `tsc` strict, `lint` sans avertissement, `build` de production : **24** routes, **1 374** tests verts.

**Ton travail n'est donc pas de « repasser les contrôles » : c'est de **durcir le contrôle qualité** (marqueurs au-delà des 3, code mort, hygiene) et de **produire le dossier de qualité** qui закры la recette.**

## 2. Ce que tu dois produire — **3 livrables**

### Livrable 1 — `scripts/check-code-quality.ts` → `npm run quality:code` : le **garde-fou qualité élargi**

Un script **automatisé** qui échoue si la qualité **régresse**. Contrôles exigés :

| # | Contrôle | État constaté **au moment du brief** (tu dois **re-measurer**, pas recopier) |
| :--- | :--- | :--- |
| 1 | Les **3** marqueurs de chantier interdits | **0** — contrôle **déjà couvert** par `quality:todos` : ton script doit **l'appeler** (`child_process`) et **agréger** son code de sortie, **pas** dupliquer sa logique |
| 2 | `debugger` (instruction) | **0** attendu |
| 3 | `@ts-ignore` / `@ts-expect-error` | **0** attendu (aucun Currently) — toute occurrence est un **suppression de vérification de type** : à refuser |
| 4 | Le **type** `any` explicite (`: any`, `<any>`, `as any`, `any[]`, `Array<any>`) | **0** attendu — `NFR-05` interdit le `any` implicite ; **attention** : le mot `any` peut être un **nom de variable** (il existe aujourd'hui `const any = …` dans `src/server/sales/refunds.ts`) — ton motif doit viser le **type**, pas le mot |
| 5 | `console.log` / `console.debug` dans le **code applicatif** | **0** attendu hors **tests**, **scripts** et **outils de génération** (`src/lib/quality/**`, `src/lib/pwa/**`, `scripts/**`, `src/lib/__tests__/**`) — `console.warn` / `console.error` restent **autorisés** (diagnostic serveur) |
| 6 | `eslint-disable` | **seulement** avec une **justification** en commentaire sur la ligne même ; aujourd'hui **3** occurrences justifiées (`no-control-regex` ×2, `require-await` ×1) — une occurrence **sans** justification doit faire **échouer** le garde-fou |
| 7 | Fichiers **vides** (0 octet) ou **vides de code** dans le livrable | **0** attendu |

Le script affiche un **résumé chiffré** (fichiers analysés, occurrences par contrôle) et sort en **0** / **1**.

**Dents obligatoires** : prouve par **mutation contrôlée** que le garde-fou **échoue** sur une régression (voir `D4`).

### Livrable 2 — l'**audit du code mort** (`NFR-05` : « zéro code mort »)

`NFR-05` interdit le code mort : un **export jamais importé** en est la forme typique. Produis un **audit reproductible** :

- **méthode** : comment tu détectes un export non consommé (analyse des `export` / `import` du dépôt, en tenant compte des **ré-exports** et des **exports de type**) ;
- **liste exhaustive** des exports suspects, **classés par propriétaire** (le dépôt `AGENTS.md` § 5 qui les porte) ;
- **décision pour chacun** : *mort → à supprimer* (avec le fichier et la ligne) ou *vivant → pourquoi* (entrée Next.js `default`/`metadata`/`generateMetadata`, export consommé par un **test**, export de type, etc.).

**Périmètre de suppression** : tu ne supprimes que dans **tes** dépôts (`scripts/**`, `tests/**`, `docs/**`) et **uniquement** ce qui est **prouvé** mort. Tout export mort situé dans le dépôt d'un **autre** agent est **consigné comme anomalie**, avec le **propriétaire** nommé — **tu ne le supprimes pas** (anti-conflit d'écriture, `AGENTS.md` §5).

### Livrable 3 — `docs/QUALITE.md` : le **dossier de qualité**

Le document de clôture de la recette qualité :

| Section | Contenu |
| :--- | :--- |
| **1. Périmètre** | ce qui est analysé, ce qui est exclu et **pourquoi** (mêmes exclusions que `quality:todos` : `*.md` contractuels, `node_modules`, `.git`, `.next`, `.pg`, `.pgdata`, `coverage`, `.opencode`) |
| **2. Méthode** | comment chaque contrôle est fait, et **comment on le rejoue** (la **commande exacte**) |
| **3. Résultats chiffrés** | le résultat de **chaque** contrôle, avec les chiffres — **0** ou le détail |
| **4. Code mort** | le tableau du livrable 2 |
| **5. Anomalies** | toute non-conformité **consignée**, avec gravité et propriétaire |
| **6. Hygiene des dépendances** | `npm ls` (0 manquant, 0 superflu) et `npm audit` — **les chiffres réels**, sans filtre : si une vulnérabilité existe, elle est **nommée** et routée |
| **7. Conclusion** | le verdict du contrôle qualité, avec la liste **exacte** des commandes qui le rejouent |

## 3. Décisions de l'architecte (`D1` → `D10`) — **imprératives**

**D1 — Tu durcis, tu ne réécris pas.** Tes dépôts : `docs/**`, `scripts/**` (hors `scripts/db.sh` et `scripts/verify-db.ts`), `tests/**`, plus **uniquement** les **entrées de script** de `package.json`. Tu peux **lire** tout le dépôt. Si un contrôle exige de modifier du **code de production** d'un autre agent, tu **t'arrêtes** sur ce point et tu le **signales** (fichier, ligne, correction minimale) — l'architecte délègue ensuite la correction à l'agent propriétaire.

**D2 — Mesure, jamais estimation.** Un chiffre non mesuré est un chiffre inventé. Si tu ne peux pas mesurer, écris « **non mesurable ici** » et nomme l'action de levée.

**D3 — Le contrôle est **dérivé du dépôt réel**, pas d'une liste que je te fournis.** L'état que je donne ci-dessus est un **point de départ** : **re-mesure tout**. Si un chiffre diffère, **le tien fait foi** — et signale l'écart.

**D4 — Les garde-fous ont des dents.** Pour **chaque** garde-fou que tu crées (`quality:code`), prouve qu'il **échoue** sur une régression : introduis la régression **temporairement**, constate l'**échec**, **retire** la mutation, rejoue → **0 anomalie**. Trace les deux exécutions dans ton rapport et dans le document. **Aucune** mutation ne doit rester dans l'arbre à la fin (`git status` vérifié).

**D5 — Zéro nouvelle dépendance npm.** (`D17` de `P5.1`, `D7` de `P6.2`). Tout se fait avec la stack existante (`node`, `tsx`, `vitest`, TypeScript).

**D6 — Zéro placeholder, zéro `// TODO`, zéro `FIXME`, zéro code mort** (`NFR-05`, `AC-14`) — y compris dans **tes** livrables.

**D7 — Un garde-fou qui ne peut pas s'auto-déclencher.** Comme `quality:todos`, les motifs sont **assemblés à l'exécution** : ni le script ni ses messages ne contiennent littéralement les chaînes recherchées.

**D8 — La suite de contrôle doit être **rejouable en une commande.** Ajoute une entrée npm `quality:all` qui enchaîne **tous** les garde-fous (`todos`, `coverage`, `security`, `a11y`, `code`) et sort en **0** seulement si **tous** sont à **0 anomalie**. C'est la commande que l'architecte et le recetteur utiliseront pour la **recette finale**.

**D9 — Tu ne modifies pas** : `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`, `prisma/**`, `src/**` (code de production), ni les fichiers des autres agents.

**D10 — Rapport en 4 parties** (`AGENTS.md` §4) : ① tableau de traçabilité (`ID exigence` → `fichier:ligne` → ce qui est implémenté ou **prouvé**) · ② commandes exécutées et résultats **chiffrés** · ③ écarts et points à valider (gravité + propriétaire) · ④ non fait.

## 4. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0**) · `npm run quality:coverage` (**0 anomalie** — ne le casse pas) ·
`npm run quality:security` (**0 anomalie**) · `npm run quality:a11y` (**0 anomalie**) ·
`npm run quality:code` (**nouveau**, **0 anomalie**) · `npm run quality:all` (**nouveau**, **0**) ·
`npm run db:verify` (**137/137**) · `npm ls` · `npm audit`.

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`). Après **tout** `npm run db:reset`, **redémarrer** le serveur.

## 5. Anomalies **connues** au moment du brief — **vérifie, ne crois pas

| # | Observation de l'architecte | Attendu de toi |
| :--- | :--- | :--- |
| A1 | `console.log` : **63** occurrences, **toutes** dans `src/lib/__tests__/**` (preuves — elles **affichent des mesures**, c'est leur rôle) ; **0** dans le code applicatif hors outils (`src/lib/quality/**`, `src/lib/pwa/**`) | Confirme ou **corrige** le périmètre de l'exclusion ; si un `console.log` subsiste hors tests, il doit **échouer** |
| A2 | `eslint-disable` : **3** occurrences, chacune avec une **justification** sur la ligne (`no-control-regex` ×2, `require-await` ×1) | Vérifie que la règle « justification obligatoire » **tient** (mutation : retire une justification → le garde-fou doit échouer) |
| A3 | `src/server/sales/refunds.ts` utilise `const any = …` comme **nom de variable** — ce n'est **pas** le type `any`, mais c'est une **confusion permanente** dans un fichier de production | Confirme que ton contrôle du type `any` **ne le signale pas** à tort (c'est un faux positif à éviter) ; le **renommage** du variable relève de `p3-caisse` → **consigne** l'anomalie, ne corrige pas |
| A4 | `console.warn` : **4** occurrences en production (`src/server/sales/tickets.ts`, `sale-service.ts`, `src/components/pos/pos-tickets-provider.tsx`) — diagnostic serveur **légitime** | Confirme qu'elles sont **autorisées** par ton contrôle (et que la règle est explicite dans le dossier) |

## 6. Rapport (4 parties)

1. **Tableau de traçabilité** : chaque exigence visée (`NFR-05` `AC-14` `I18N-03` `NFR-07`) → `fichier:ligne` → ce qui est implémenté ou **prouvé**.
2. **Couverture** : résumé chiffré — **combien** de contrôles, **combien** à **0**, **combien** en réserve, et la **liste** des anomalies.
3. **Anomalies** : toute non-conformité **consignée avant toute correction**, avec gravité et propriétaire ; les mutations contrôlées (dents des garde-fous) et les **mutations retirées** ; l'état final de `git status --porcelain`.
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le projet, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`, ne coche aucun `AC`.
