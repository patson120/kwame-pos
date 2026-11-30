# Sous-lot `P7.1` — **Traçabilité des réceptions de stock** (`STOCK_IN`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P7.1` — **1ᵉᵉ lot de la phase 7** (Durcissement métier & ergonomie de terrain)
- **Intitulé** : toute **entrée de stock** est tracée dans `AuditLog` et consultable dans `/admin/audit`
- **Agent responsable** : `p2-stock` (dépôt `src/app/(inventory)/**`, `src/server/stock/**`, `src/server/purchase/**`, `src/components/inventory/**`)
- **Anomalie levée** : `AN-P6.2-1` (`docs/RECETTE.md` § 4.2)
- **Exigences concernées** : `SEC-01` · `FCT-505` · `FCT-504` · `RG-004` · `NFR-03`
- **Amendement CDC** : **v2.28** — préparé par l'architecte (texte exact au § 4), **ratification humaine demandée au point de validation**

## 2. Le problème, en termes de boutique

Aujourd'hui, **toute sortie** de stock est tracée (vente, perte, ajustement, remboursement) et **presque toutes
les entrées** le sont aussi (réception d'un **bon de commande** → `PURCHASE_ORDER_RECEIVE` ; inventaire physique
→ `ADJUSTMENT`). **Mais une réception de lot faite à la main — le geste le plus fréquent en boutique — n'écrit
aucune trace d'audit.**

C'est le chemin : `/inventory` → panneau « Réception de lot » → saisie du **n° de lot**, de la **péremption**, de la
**quantité reçue** et du **coût d'achat**. Le stock **augmente**, la valeur du stock **augmente**, et **aucun
journal** ne dit *qui* a reçu *quoi*, *combien* et *à quel coût*.

**Pourquoi c'est le trou le plus coûteux du produit** (raison métier, à respecter dans l'implémentation) :

- c'est la seule opération qui **crée** de la valeur en stock à partir de l'extérieur de la boutique ;
- elle est **saisie à la main** (donc sensible à l'erreur : un carton reçu pour 12 peut être saisi pour 12
  boîtes) ;
- elle est l'inverse exact d'une **sortie**, qui est, elle, intégralement tracée : l'asymétrie est un **défaut de
  conception**, pas un oubli ;
- c'est le vecteur du **« stock fantôme »** : un écart de stock constaté en fin de mois est **imputable** si l'entrée
  est tracée, **inimputable** sinon.

## 3. Ce que tu dois livrer

### 3.1 Le code — **une seule** action d'audit, `STOCK_IN`

La réception de lot (`src/server/stock/batches.ts`) doit écrire une entrée `AuditLog` **dans la transaction qui
écrit déjà le mouvement `PURCHASE_IN` et le lot** (`tx`), jamais après, jamais ailleurs.

Contraintes :

- **Action** : `STOCK_IN` — la convention `<DOMAINE>_<ACTION>` est déjà ouverte (`CDC v2.12`) et la famille `STOCK_*`
  existe déjà (`STOCK_ADJUST`) ; **aucun** nouveau vocabulaire, **aucune** modification du modèle `AuditLog`
  (schéma **inchangé**, **aucune** migration).
- **Écriture en transaction** : l'entrée d'audit et le mouvement de stock sont écrits dans la **même** transaction
  (`tx`) → si l'une échoue, **les deux** sont annulées. C'est une exigence **bloquante** (`RG-001`, `NFR-03`).
- **Détails en liste blanche** : le contenu de `details` est un **JSON** construit **explicitement**, jamais
  sérialisé à l'aveugle. Champs minimaux et nommés :
  `productId` · `productName` · `batchNumber` · `quantity` · `unitCost` · `totalCost` · `expirationDate` ·
  `purchaseOrderId` (ou `null`) · `stockBefore` · `stockAfter` · `reason` · `actorId`.
  **Aucun** secret, **aucun** champ libre non maîtrisé, **aucune** donnée sensible.
- **Règle d'unicité** : une réception = **une** entrée d'audit. Si le chemin « réception d'un bon de commande »
  (`src/server/purchase/orders.ts`) passe par le même code de réception, **ne** duplique pas la trace : une seule
  entrée, la plus riche. **Mesure** les deux chemins et dis-le dans ton rapport.
- **Lecture** : l'entrée doit apparaître dans l'écran `/admin/audit` **sans** modifier l'écran (le filtre par action
  est **dérivé des données** : vérifie-le et **prouve**-le).

### 3.2 La preuve — obligatoire, et avec des dents

Une preuve HTTP **nouvelle** (`src/lib/__tests__/p71-stock-in-proof.test.ts`, activée par
`P71_HTTP_PROOF=1`, dans le style des preuves existantes) qui couvre :

1. une réception de lot **écrit** bien une entrée `STOCK_IN` (action, détails, champs attendus) ;
2. l'entrée est **consultable** dans `/admin/audit` (session `MANAGER`/`ADMIN`) ;
3. **atomicité** : une réception **échouée** (induite) ne laisse **ni** mouvement **ni** entrée d'audit → preuve de
   **rollback** ;
4. **non-régression** : une **sortie** de stock (perte, ajustement) **n'écrit pas** d'entrée `STOCK_IN` (la trace
   reste spécifique de l'entrée) ; la réception d'un **bon de commande** conserve **sa** trace propre (`PURCHASE_ORDER_RECEIVE`).

**Dents** : prouve par **mutation contrôlée** que la preuve **échoue** si la trace est supprimée (par exemple :
l'entrée d'audit n'est plus écrite, ou est écrite **hors** transaction) — mutation **temporaire**, **retirée** après
constat, `git status` vérifié.

### 3.3 La mise à jour de l'inventaire anti-fraude

Le garde-fou `npm run quality:security` (`scripts/check-security.ts`) inventorie les **actions sensibles** et exige
que chacune soit **tracée** ; l'ajout de `STOCK_IN` doit y être **consigné**, et le tableau `docs/DURCISSEMENT.md`
(§ 3, inventaire) doit être **mis à jour**. Ces deux fichiers sont le dépôt de `p6-recette` : **tu n'y écris pas** —
tu **signales** précisément ce qu'il faut y écrire (action, fichier, ligne, famille) dans ton rapport, et je le
délègue à `p6-recette` juste après ton lot.

## 4. Amendement CDC v2.28 — préparé par l'architecte, **ratification humaine demandée**

**Texte proposé** (à appliquer par l'architecte au moment de l'engagement, après ta livraison et la validation
humaine — **tu ne modifies pas** `CAHIER_DES_CHARGES.md`) :

> **§ 16.1 / `SEC-01` (liste complétée)** : *« Journal `AuditLog` inaltérable (pas de suppression/modification
> possible via l'UI) pour : annulation article/vente, remise > 10 %, ouverture manuelle du tiroir, ajustement stock,
> modification prix, remboursement, **réception de stock** (entrée de lot ou de bon de commande). »*
>
> **Règle normative ajoutée à `FCT-505`** : *« Toute réception de stock est tracée dans `AuditLog` (action
> `STOCK_IN`), **dans la même transaction** que le mouvement de stock qu'elle produit (`RG-001`). La trace porte un
> détail en **liste blanche** (produit, n° de lot, quantité, coût unitaire, coût total, péremption, bon de commande le
> cas échéant, stock avant/après, motif, auteur) et la réception est **consultable** dans le journal d'audit
> (`FCT-805`). Une réception n'est **jamais** une augmentation de stock silencieuse. »*
>
> **Précision de périmètre (à écrire dans le CDC)** : *« La **décomposition** de carton (`PACK_BREAKDOWN`) n'est
> **pas** une entrée de valeur : elle transforme un lot-parent en lots-enfants **sans** modifier la valeur totale du
> stock, et reste intégralement tracée par ses mouvements ; elle n'appelle donc **pas** d'entrée `STOCK_IN`. »*

**Pourquoi cette extension de `SEC-01` est nécessaire** : la liste de `SEC-01` était **fermée** et ne visait que les
**sorties** et les **corrections**. Une **entrée** de stock n'y figurait pas. L'amendement ne crée **aucune
exigence** nouvelle, ne modifie **aucun** compteur (**133 exigences · 16 `AC` · 43 sous-lots**) et ne touche
**aucun** schéma : il **complète** `FCT-505` (comme l'amendement v2.25 a complété `FCT-801` pour la
contre-passation d'une dépense).

## 5. Décisions de l'architecte (`D1` → `D6`) — **imprératives**

**D1 — Tu n'écris que dans tes dépôts** : `src/server/stock/**`, `src/server/purchase/**`,
`src/components/inventory/**`, `src/app/(inventory)/**`, `src/lib/__tests__/**` (ta preuve). Tu **peux lire** tout le
dépôt. Tu **ne modifies pas** `docs/**`, `scripts/**`, `tests/**`, `locales/**`, `prisma/**`, `package.json`,
`src/server/audit/**`, `src/app/(admin)/**` : si un contrôle l'exige, tu **t'arrêtes** sur ce point et tu le
**signales** (fichier, ligne, correction minimale).

**D2 — Une seule entrée par réception.** Pas de doublon, pas de trace « pour le principe ». Si les deux chemins
(bon de commande / réception manuelle) convergent vers le même code, **une** trace.

**D3 — Le détail est une liste blanche**, jamais une sérialisation aveugle. Reprends le modèle de
`src/server/stock/product-audit.ts` (fonctions `buildProductAuditDetails`, `appendProductAuditEntry`) : **fais comme
l'existant**, ne crée pas un deuxième style d'écriture d'audit dans le dépôt.

**D4 — Zéro changement de schéma** (`AuditLog.action` est un `String` libre, vocabulaire ouvert — `CDC v2.12`) :
**aucune** migration, **aucun** changement de modèle.

**D5 — Zéro placeholder, zéro `TODO`, zéro `FIXME`, zéro code mort** (`NFR-05`, `AC-14`) — y compris dans tes
livrables. **Zéro nouvelle dépendance npm.** TypeScript **strict** (`noUncheckedIndexedAccess`).

**D6 — Rapport en 4 parties** (`AGENTS.md` § 4) : ① tableau de traçabilité (`SEC-01` `FCT-505` `FCT-504` `RG-004`
`NFR-03` → `fichier:ligne` → ce qui est implémenté ou **prouvé**) · ② commandes exécutées et résultats **chiffrés** ·
③ écarts et points à valider (gravité + propriétaire) · ④ non fait.

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` · `npm run quality:coverage` · `npm run quality:security` · `npm run quality:a11y` ·
`npm run quality:code` · `npm run quality:deadcode` · `npm run quality:docs` · `npm run quality:all` ·
`npm run db:verify` (**137/137**) · **ta preuve** (`P71_HTTP_PROOF=1`) · les preuves de non-régression
`P24_HTTP_PROOF=1` (réception), `P21_HTTP_PROOF=1`, `P25_SUPPLIER_DEBT_PROOF=1`, `P42A_HTTP_PROOF=1`,
`P62BIS_HTTP_PROOF=1`.

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`) ; après **tout**
> `npm run db:reset`, le redémarrer également. La base doit être démarrée (`scripts/db.sh status`).

## 7. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `PLAN.md`,
  `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`).
- Tu ne touches **ni** au schéma Prisma, **ni** à `prisma/seed.ts`, **ni** à `locales/**` (si un libellé manque,
  signale-le : je demanderai la clé à `p1-socle`).
- Tu ne valides **aucun** `AC-xx` et tu ne modifies aucun verdict.
- Tu ne committes pas.
- Tu n'ajoutes **aucune** trace à la **décomposition** de carton (justifié au § 4).
