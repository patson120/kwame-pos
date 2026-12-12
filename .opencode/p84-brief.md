# Sous-lot `P8.4` — **Traçabilité de la décomposition de carton** (dernier ⚠️ de l'inventaire anti-fraude)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **4ᵉ lot de la phase 8** (« Fiabilisation & closure »), ouverte le 03/12/2026.

## 1. Identité du sous-lot

- **ID** : `P8.4` — 4ᵉ lot de la phase 8
- **Intitulé** : la **décomposition de carton** (`PACK_BREAKDOWN`) écrit ses **mouvements de
  stock** mais **aucune trace d'audit** → c'est le **dernier ⚠️** de l'inventaire anti-fraude
- **Agent responsable** : `p2-stock` (auteur de `P2.2` — la décomposition)
- **Réserve traitée** : `AN-P6.2-1b` (réserve **maintenue**) · `AN-P6.2-4` (mouvements non
  consultables dans `/admin/audit`)
- **Exigences concernées** : `SEC-01` `FCT-503` `RG-002` `RG-001` `NFR-03`
- **Dépendances** : `P8.2` ✅
- **Amendement CDC** : **v2.29** — **documentation seule**, symétrique de `P7.1` (v2.28) —
  **le texte est préparé par l'architecte** (§ 3) et **ratifié par l'utilisateur** ; ce n'est
  **pas** toi qui l'écris, et `CAHIER_DES_CHARGES.md` est **hors de ton dépôt**.

## 2. Le fait, en termes de boutique

Le gérant vend du **carton de Nido** ; le client achète une **boîte**. Le stock de boîtes est
à zéro, le carton est là : l'application **décompose** le carton (1 carton → 24 boîtes) et la
vente se poursuit. C'est `RG-002`, c'est automatique, c'est vital.

Mais la décomposition **déplace** de la marchandise : 1 carton devient 24 boîtes, dans **un autre
lot**, avec **un autre stock**. Si le comptage de fin de mois ne colle pas, le gérant doit pouvoir
demander : *« qui a décomposé quoi, quand, et pourquoi ? »*

Aujourd'hui, la réponse est : **personne ne sait**. Les mouvements `PACK_BREAKDOWN` portent bien
l'auteur et l'horodatage, mais ils **n'apparaissent pas** dans le **journal d'audit** — l'écran
`/admin/audit`, qui est la seule source de réponse à cette question. C'est le **dernier écart**
de l'inventaire anti-fraude : toutes les autres opérations sensibles sont tracées.

**Symétrie avec `P7.1`** : `P7.1` a tracé la **réception** de stock (action `STOCK_IN`, détail en
liste blanche, écrite **dans la transaction** du mouvement). `P8.4` trace la **décomposition**, de
la même manière : une action d'audit **dédiée**, un détail en **liste blanche**, une écriture
**atomique** avec les mouvements.

## 3. L'amendement CDC v2.29 — **projet prepared par l'architecte** (à ratifier)

> **Documentation seule.** Aucun changement de schéma (`AuditLog.action` est un `String` libre —
> `CDC v2.12`), **aucune exigence nouvelle** (`SEC-01`, `FCT-503` et `RG-002` sont *complétés*, pas
> étendus — même démarche que `v2.25` qui a complété `FCT-801`), **aucun compteur global modifié**
> (133 exigences · 16 `AC`).

**Règles normatives à implémenter :**

1. **`SEC-01` est complété** — la journalisation inaltérable couvre désormais aussi la
   « **décomposition de carton** » : toute opération qui transforme la **composition** du stock
   est tracée.
2. **`FCT-503` / `RG-002` reçoivent une règle normative** : toute décomposition de carton est
   tracée dans `AuditLog` **dans la même transaction** que les mouvements `PACK_BREAKDOWN` qu'elle
   produit (`RG-001`, `NFR-03`), et elle est **consultable** dans le journal d'audit (`FCT-805`) —
   « une décomposition n'est **jamais** une transformation de stock silencieuse ».
3. **Précision de périmètre (v2.28 maintenue)** : la décomposition n'est **pas** une **entrée de
   valeur** — elle ne modifie pas la valeur totale du stock ; elle n'appelle donc **pas** d'entrée
   `STOCK_IN`. Elle porte **sa propre** action : **`STOCK_PACK_BREAKDOWN`**.
4. **Une seule trace par opération, jamais de doublon** : une décomposition manuelle de **N**
   cartons produit **une** entrée (`packCount = N`), pas N entrées.
5. **La décomposition déclenchée par une vente est tracée elle aussi**, **dans la transaction de
   la vente**, et son détail porte le `saleId` — c'est ce qui permet de relier la décomposition à
   la vente qui l'a provoquée.
6. **Le détail est une liste blanche**, champ par champ (jamais la sérialisation d'un objet
   métier) : aucun secret, aucun champ libre ; les montants, s'il y en a, en **chaînes décimales
   exactes** (`RG-014`).

## 4. Ce que tu dois livrer

### 4.1 Le module d'audit — symétrique de `src/server/stock/stock-in-audit.ts`

Créer `src/server/stock/pack-breakdown-audit.ts` :

- `STOCK_PACK_BREAKDOWN_AUDIT_ACTION = "STOCK_PACK_BREAKDOWN"` (famille `STOCK_*` déjà ouverte —
  `CDC v2.12`) ;
- `PACK_BREAKDOWN_AUDIT_DETAIL_FIELDS` — la **liste blanche**, exportée (elle sera **vérifiée** par
  la preuve) ;
- `buildPackBreakdownAuditDetails(details)` — construit le `details` **champ par champ** ;
- `appendPackBreakdownAuditEntry(tx, actorId, action, details)` — écrit via le **client de
  transaction** fourni par l'appelant (jamais `prisma` global) : c'est ce qui rend l'écriture
  **atomique** avec les mouvements.

**Liste blanche retenue** (16 champs) — à confirmer par ta lecture du domaine, et à **documenter**
si tu en ajoutes un (un champ de plus doit être **justifié**, pas ajouté par confort) :

`parentProductId` · `parentName` · `parentBatchNumber` · `childProductId` · `childName` ·
`childBatchNumber` · `packCount` · `packSize` · `unitsAdded` · `parentStockBefore` ·
`parentStockAfter` · `childStockBefore` · `childStockAfter` · `reason` · `actorId` · `saleId`

### 4.2 Le point d'écriture — **un seul**, dans la transaction

Écris la trace à l'endroit qui garantit **l'atomicité** et la **couverture des deux chemins** :

- `src/server/stock/pack-breakdown.ts` → `breakdownPacks()` est le **point unique** par lequel
  passent **les deux** chemins : l'action manuelle (`breakdownPackAction` → `packs.ts`) **et** la
  décomposition automatique lors d'une vente (`availability.ts`). Une trace **par appel** (donc
  **une** trace pour N cartons décomposés), écrite **dans la transaction** de l'appelant.
- Le `saleId` du contexte de décomposition (`ctx.saleId`) alimente le champ `saleId` de la trace
  (`null` pour une décomposition manuelle).

**Interdit** : écrire la trace **en dehors** de la transaction (elle serait alors écrit quand le
mouvement ne l'est pas — c'est exactement le défaut que `P7.1` a corrigé pour la réception).

### 4.3 La preuve — `src/lib/__tests__/p84-pack-breakdown-proof.test.ts`

**Opt-in** (`P84_HTTP_PROOF=1`), sur le modèle de `src/lib/__tests__/p71-stock-in-proof.test.ts`
(same style : serveur de production réellement servi, cookies de session, identifiants d'actions
extraits du bundle). Cas attendus — **au minimum** :

- **(a)** une décomposition **écrit** une entrée `STOCK_PACK_BREAKDOWN`, **une seule** pour N
  cartons, dont le détail est **exactement** la liste blanche (le test échoue si un champ sort de
  la liste) ;
- **(b)** l'entrée est **consultable** dans `/admin/audit` (session `MANAGER`) et le filtre par
  action — **dérivé des données** — propose `STOCK_PACK_BREAKDOWN` ;
- **(c) atomicité** : une décomposition **échouée** ne laisse **ni** mouvement **ni** trace
  (`RG-001`, `NFR-03`) ;
- **(d)** la décomposition **déclenchée par une vente** est tracée **dans la transaction de la
  vente**, et sa trace porte le `saleId` ;
- **(e) non-régression** : la vente **elle-même** conserve **sa** trace propre — une vente, **une**
  entrée de vente, et la décomposition **sa** entrée (pas de doublon, pas de trace écrasée) ;
- **(f)** **restauration** : la preuve restaure **exactement** l'état du seed (lots, stocks,
  mouvements, journal) ; `npm run db:verify` doit rester à **137/137** après la preuve.

**Dents exigées** (comme en `P7.1` et `P8.2`) : au moins **une mutation contrôlée** — neutraliser
l'écriture de la trace ⇒ la preuve **devient rouge** ; mutation **temporaire**, **retirée** après
constat, `git status` **vérifié**. Sans quoi la preuve ne prouve rien.

### 4.4 L'inventaire anti-fraude — la ligne passe de ⚠️ à ✅

Le garde-fou `npm run quality:security` **dérive** l'inventaire de `docs/DURCISSEMENT.md` et
compare : **contrôle 5**, toute action d'audit **écrite dans le code** doit être **déclarée** dans
l'inventaire. Ton code va donc **faire échouer** `quality:security` tant que la ligne
correspondante n'est pas mise à jour.

**Accord de dépôt explicite** : tu es autorisé à modifier **la seule ligne** de l'inventaire
concernée (la ligne `breakdownPackAction`, dans `docs/DURCISSEMENT.md`) — **statut ⚠️ → ✅**, avec
l'action d'audit et la preuve citées. **Aucune autre** modification de `docs/DURCISSEMENT.md`
(compteurs, autres lignes, historique : **intacts**), et **aucun** autre fichier de `docs/**`.

## 5. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`,
  `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`) : l'amendement
  **v2.29** est **préparé par l'architecte** et **ratifié par l'utilisateur**.
- Tu ne modifies **ni** `prisma/schema.prisma` **ni** `prisma/seed.ts` : **aucun** changement de
  schéma n'est requis (`AuditLog.action` est un `String` libre).
- Tu ne modifies **aucun** autre fichier de `docs/**` que la **seule ligne** d'inventaire visée au
  § 4.4.
- Tu ne modifies **pas** `scripts/check-security.ts` : le garde-fou est **déjà** correct — c'est
  l'inventaire qui doitdeclared la nouvelle action.
- Tu ne touches à **aucun** autre dépôt (`src/app/**`, `src/components/**`, `locales/**`,
  `src/server/users/**`, `src/server/sales/**`…) sans accord.
- Tu ne committes pas, tu ne pousses pas.

## 6. Contrôles à exécuter (et à rapporter **chiffrés**)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` · `npm run quality:coverage` · `npm run quality:security` · `npm run
quality:a11y` · `npm run quality:code` · `npm run quality:deadcode` · `npm run quality:docs` ·
`npm run quality:actions` · `npm run quality:all` · `npm run db:verify` (**137/137**) ·
**ta preuve** (`P84_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p84-pack-breakdown-proof.test.ts`) ·
les **non-régressions** : `P22_SCENARIO_PROOF` · `P23_SCENARIO_PROOF` · `P23_HTTP_PROOF` ·
`P38C_PACK_SALE_PROOF` (la **décomposition pendant la vente** — elle doit rester verte) ·
`P71_HTTP_PROOF` (la réception, symétrique) · `P75_HTTP_PROOF`.

> **Protocole** : après `npm run build`, **redémarrer** le serveur ; après **tout** reset de base,
> le redémarrer également. Les preuves **modifient** la base : `npm run db:verify` doit rester à
> **137/137** **après chacune**.

## 7. Ce que je veux lire dans ton rapport

1. Le **tableau de traçabilité** : `ID exigence` → `fichier:ligne` → ce qui est implémenté.
2. Les **commandes** et leurs **résultats chiffrés**, dont la preuve `P84` (combos), les dents, et
   `db:verify` **137/137** après chacune.
3. La **liste blanche** finale, avec la **justification** de chaque champ (et l'écart, s'il y en a,
   avec la version du § 4.1).
4. Les **écarts et points à valider** — en particulier : la **règle 5** de l'amendement (décomposition
   **liée à une vente** : trace-t-on, et avec quel `saleId` ?), le **doublon** éventuel
   vente + décomposition, et ce que tu as refusé de faire.
5. Ce que tu as **refusé de faire**, et pourquoi.
