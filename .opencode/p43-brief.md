# Sous-lot `P4.3` — **Dépenses & Dashboard Admin**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P4.3` (phase 4 — Clients, dettes, dépenses & analytics)
- **Intitulé** : saisie des **dépenses** + **Dashboard Admin** (CA, marge nette réelle, pertes par cause, seuil de rentabilité, dettes clients/fournisseurs, écarts de caisse)
- **Agent responsable** : `p4-client` (dépôts `src/app/(admin)/**`, `src/components/**`, `src/server/**`, `src/lib/customers-*.ts` — **voir §5**)
- **Livrables CDC** : **4.7** (dépenses) et **4.8** (dashboard)
- **Exigences exactes** : `FCT-801` `FCT-802` `RG-026` `RG-027` `RG-028` `RG-030` `RG-029` `I18N-03` `I18N-04` `SEC-01` `NFR-03` `NFR-06`

### Amendement **CDC v2.24** — déjà appliqué par l'architecte (aucune action de ta part)

- **Documentation seule** : le commentaire du modèle `Expense.category` (§12) n'énumérait que **six** catégories alors que `FCT-801` en exige **sept** — « **Ration** » manquait. Le §12 est amendé et `prisma/schema.prisma` **resynchronisé verbatim** (`check-cdc-schema.py` = OK). **Aucun changement de schéma** (`category` reste un `String`), **aucune migration**, **aucun compteur modifié** (133 exigences · 36 sous-lots · 16 `AC`).
- **Aucun amendement de rattachement de route n'est nécessaire** : `/analytics` est **déjà** rattaché à la permission `reports` (§16.11) et `/admin/*` à `management` — voir `D1` et `D2`.

## 2. Décisions de l'architecte (`D1` → `D20`) — **impératives**

**D1 — Le dashboard est sur `/analytics`.** Route déjà protégée par la permission **`reports`**
(§16.11, `FCT-105`) : **aucune** nouvelle route, **aucun** amendement, **aucune** modification de
`src/server/auth/permissions.ts` ni de `src/middleware.ts`. Page **serveur**, lecture seule.

**D2 — Les dépenses sont sur `/admin/expenses`.** La saisie des charges est une fonction de
**gestion** : la route est sous `/admin/*` → permission **`management`** (ADMIN + MANAGER au
titre de la matrice §14.4). **Aucune** nouvelle permission n'est créée (le catalogue `FCT-114`
est gelé), **aucun** amendement de rattachement.

**D3 — Les catégories de dépense : liste fermée de 7.** `Loyer`, `ENEO`, `Camwater`,
`Transport`, `Ration`, `Salaires`, `Divers` (CDC v2.24). La valeur **stockée** est la **clé
canonique** (jamais traduite en base) ; le libellé est **traduit** dans l'interface. Le serveur
**refuse** une catégorie hors liste (code de refus typé). Une dépense **déjà enregistrée** dont la
catégorie n'est pas dans la liste reste **affichable** (valeur brute) — jamais d'écran cassé.

**D4 — La saisie est une écriture ; le dashboard n'en est pas une.** La dépense est écrite par
une **Server Action** (`NFR-03`), auteur résolu depuis la session. Le dashboard est **purement
lecteur** : **0 écriture**, **0** audit, **0** log.

**D5 — Action d'audit dédiée.** `EXPENSE_RECORDED` (convention `<DOMAINE>_<ACTION>`, CDC v2.12),
écrite dans la **même transaction** que la dépense, `details` en **liste blanche**
(`{ title, category, amount, date }`) — **aucune** donnée sensible (`SEC-01`, `NFR-06`).

**D6 — La dépense se **crée**, elle ne se modifie ni ne se supprime.** `FCT-801` exige la
**saisie** ; elle n'exige ni édition ni suppression. Une dépense est une **pièce comptable** :
elle s'**ajoute** au registre. (Si tu penses qu'une correction est indispensable, **signale-le**
dans ton rapport — ne l'implémente pas.)

**D7 — Marge brute et marge nette (`RG-026`).** Sur les ventes **`PAID`** uniquement : un ticket
`OPEN` n'entre dans aucun agrégat (`P3.3`) et une vente `REFUNDED` **sort du chiffre d'affaires**
(CDC v2.19).
- marge brute (ligne) = `(unitPrice − unitCost) × quantity`, `unitCost` **figé** à la vente ;
- marge nette = `Σ totalPrice (lignes) − Σ (unitCost × quantity)` = `total encaissé − coût de
  revient`, les remises étant **déduites** (AC-12 : **1 250 FCFA** sur la vente témoin).
- **Arithmétique en `Decimal` exclusivement** : `quantity` est un `Float` dans le schéma, sa
  conversion se fait par `new Prisma.Decimal(String(quantity))` (représentation décimale la plus
  courte) — **jamais** de multiplication en `Float`.
- La **remise de ticket** (`Sale.discountAmount`) est **répartie au prorata** des montants de
  ligne (CDC v2.2) pour le **top 5 produits** : le reliquat de centimes est imputé à la ligne la
  plus longue, de sorte que la somme des quotes-parts soit **exactement** la remise. Sans ce
  prorata, le classement par marge serait faux.

**D8 — Les pertes (`RG-028`).** Mouvements `StockMovement` de type `LOSS_EXPIRED`,
`LOSS_DAMAGED`, `LOSS_STOLEN`, valorisés au **prix d'achat** (le `unitCost` du mouvement).
`bénéfice net = marge nette − pertes − dépenses de la période`, **chaque terme affiché
séparément** pour que le calcul soit vérifiable à l'écran.

**D9 — Seuil de rentabilité (`RG-027`).** `seuil mensuel = charges fixes ÷ taux de marge brute`,
affiché **en temps réel**.
- **charges fixes du mois** = Σ des dépenses du **mois courant** des catégories **fixes** :
  **Loyer, ENEO, Camwater** ;
- les charges **variables** (Transport, Ration, Salaires, Divers) sont **exclues du seuil** (une
  charge variable dans le dénominateur d'un seuil fondé sur le **taux de marge brute** fausserait
  le seuil) mais **déduites du bénéfice net** (`D8`) ;
- taux de marge brute = `marge brute / CA` de la période ; si le CA est **nul**, le seuil est
  **indéfini** (« — ») — **jamais** de division par zéro.
- *Justification* : le §14.7 du CDC alimente le calcul du seuil avec les **trois** charges fixes
  (Loyer, ENEO, Camwater) du jeu de démonstration. **Arbitrage à ratifier** au point de validation.

**D10 — « Pertes par cause (dont ENEO) » (`FCT-802`).** Deux lectures sont affichées :
1. **par cause structurée** : regroupement par type de mouvement (`LOSS_EXPIRED` / `LOSS_DAMAGED`
   / `LOSS_STOLEN`), avec le montant valorisé au prix d'achat et le nombre d'occurrences ;
2. **« dont ENEO »** : les pertes dont le **motif** (texte libre, obligatoire depuis `P2.3`)
   mentionne « ENEO » (recherche **insensible à la casse**). Le schéma ne connaît **aucune** cause
   ENEO structurée : le motif est la seule source disponible. La ligne est **explicitement**
   présentée comme telle (elle peut être vide).
*Arbitrage à ratifier* au point de validation.

**D11 — Ventes par mode de paiement.** Source : **`PaymentDetail`** (les paiements **fractionnés**
s'y trouvent ligne par ligne) — et **non** `Sale.paymentMethod`, qui ne porte que le mode
principal. Repli documenté : une vente `PAID` sans `PaymentDetail` est comptée sur
`Sale.paymentMethod` + `totalAmount`.

**D12 — Top 5 produits rentables.** Classement par **marge** (`Σ (unitPrice − unitCost) × quantity`,
remise de ticket répartie au prorata — `D7`), **descendant**, égalité tranchée par le **nom** du
produit (ordre déterministe). Afficher : libellé (tel que stocké, `I18N-04`), quantité, marge.

**D13 — Dettes clients et dettes fournisseurs : deux chiffres distincts (`RG-030`).**
- dettes **clients** : Σ du solde restant dû des dettes **non soldées** (`computeCustomerOutstandingCents`) ;
- dettes **fournisseurs** : Σ du solde restant dû du **grand livre** `SupplierDebt` /
  `SupplierDebtPayment` (CDC v2.7) — **jamais** `Supplier.unpaidBalance`, qui est l'**agrégat**
  à réconcilier, ni le modèle `Debt` des clients.
- **Séparation structurelle** : le module analytics lit les dettes fournisseurs dans un **fichier
  distinct** de celui qui lit les dettes clients, et **aucun** des deux ne lit l'autre modèle.
  Cette séparation est un **invariant de conception**, pas une simple précaution de rédaction :
  elle est vérifiée par un test.

**D14 — Écarts de caisse récents.** `Shift.cashDifference` ≠ 0, du plus récent au plus ancien,
**borné** (10 au maximum), avec : date, caisse, caissier, montant attendu, montant compté,
écart et note. Lecture seule.

**D15 — CA jour / semaine / mois.** Périodes **civiles camerounaises** (`cameroonBusinessDate()`,
UTC+1, déjà livré par `P4.1`) : « jour » = aujourd'hui · « semaine » = semaine civile
(**lundi** → aujourd'hui) · « mois » = mois civil en cours. Les trois sont affichés
**simultanément**.

**D16 — Aucun graphique.** `FCT-803` (graphiques Recharts) est le sous-lot **`P4.4`** : le
dashboard de `P4.3` est **numérique** (cartes de chiffres + tableaux). **Aucune** nouvelle
dépendance npm (`NFR-05`) — en particulier **pas** de Recharts ici.

**D17 — Navigation (accord architecte explicite).** Deux entrées dans le groupe `admin` de
`src/lib/shell/navigation.ts` : « **Tableau de bord** » → `/analytics` (capability `reports`) et
« **Dépenses** » → `/admin/expenses` (capability `management`). Icônes Lucide dans
`src/components/shell/nav-icons.tsx`, libellés `nav.*` dans les deux catalogues. La **barre basse
mobile reste inchangée** (`UI-07` : Caisse / Stock / Dettes / Plus). Le test de navigation
(`src/lib/__tests__/shell-navigation.test.ts`) doit être **mis à jour mécaniquement** (il fige la
liste des entrées) — l'oublier fait échouer la suite.

**D18 — i18n.** Deux nouveaux namespaces : **`expenses`** et **`analytics`** (strictement
parallèles FR/EN). Aucun texte utilisateur en dur (règle ESLint
`kwame/no-untranslated-user-text`). Les noms de produits, de boutique et de clients ne sont
**jamais** traduits (`I18N-04`).

**D19 — Montants et ergonomie.** `Decimal` partout, `formatFCFA()` (FCFA sans décimales,
séparateur de milliers **insécable**, `RG-029`). Cibles **≥ 48 px** ; toute information doit être
lisible **sans la couleur** (le signe et le libellé portent le sens).

**D20 — Tests** (`src/lib/__tests__/p43-*.test.ts`) :
- **domaine** : marge brute / marge nette sur le **scénario témoin** (§14.8 : brute **1 650**,
  nette **1 250**) · prorata de la remise de ticket (somme exacte) · pertes et bénéfice net ·
  seuil de rentabilité (charges fixes, taux, CA nul) · bornes de période (jour / semaine / mois) ;
- **service** : agrégats du dashboard lus **sans écrire** (comptes de lignes inchangés, **0**
  entrée d'audit) · création d'une dépense (**1** ligne + **1** audit, montants et catégorie
  invalides refusés) · **séparation structurelle** clients / fournisseurs (test) · catégories
  inconnues **affichables** mais non **saisissables** ;
- **preuve HTTP opt-in** `P43_HTTP_PROOF=1` :
  (a) le dashboard affiche la **marge nette 1 250 FCFA** de la vente témoin (**AC-12**) et la
  **marge brute 1 650** ;
  (b) une **perte** est déduite du **bénéfice net** (`RG-028`) ;
  (c) le **seuil de rentabilité** est affiché ;
  (d) dettes **clients** et **fournisseurs** sont des chiffres **distincts** (`RG-030`) ;
  (e) une dépense saisie **apparaît** dans les charges du mois et dans le seuil ;
  (f) le dashboard est **403** pour un profil sans `reports` ; la saisie de dépense est **403**
  pour un profil sans `management` ;
  (g) la consultation du dashboard n'écrit **rien** (`0` ligne, `0` audit).

## 3. Dépendances livrées

`P3.8a`/`P3.8b` (ventes, `SaleItem.unitCost` figé, `PaymentDetail`, reçus) · `P3.5` (shifts,
`Shift.cashDifference`, `expectedCash`) · `P2.3` (pertes typées valorisées au prix d'achat,
mouvements `LOSS_*`) · `P2.4` + CDC v2.7 (grand livre `SupplierDebt` / `SupplierDebtPayment`) ·
`P4.1` (`computeCustomerOutstandingCents`, `cameroonBusinessDate`, règles `RG-018`) ·
`P4.2a`/`P4.2b`/`P4.2c` (discipline de lecture seule côté clients) · `P1.3`/`P1.4`/`P1.7`
(i18n, rôles, permissions).

## 4. Points à arbitrer (tu les constates, tu ne les décides pas)

1. **Charges fixes du seuil** (`D9`) : Loyer + ENEO + Camwater seulement.
2. **« dont ENEO »** (`D10`) : motif libre, pas de cause structurée.
3. **Bénéfice net** (`D8`) : marge nette − pertes − dépenses.
4. **Dépenses en création seule** (`D6`).
5. **Weekend** : semaine civile (lundi → aujourd'hui).

## 5. Périmètre

**Écriture autorisée** : `src/app/(admin)/**` · `src/app/analytics/**` ·
`src/components/expenses/**` · `src/components/analytics/**` ·
`src/server/expenses/**` · `src/server/analytics/**` · `src/lib/expenses-*.ts` ·
`src/lib/analytics-*.ts` · `src/lib/customers-*.ts` · `src/lib/__tests__/p43-*.test.ts` ·
`locales/fr.json` et `locales/en.json` (namespaces **`expenses`**, **`analytics`** et **`nav`**
uniquement) · **dépôts partagés, accord explicite de l'architecte** : `src/lib/shell/navigation.ts`,
`src/components/shell/nav-icons.tsx`, `src/lib/__tests__/shell-navigation.test.ts` (mise à jour
**mécanique** imposée), `src/lib/__tests__/i18n.test.ts` (ajout des deux namespaces à la liste
exigée — mise à jour **mécanique** imposée).

**Interdit** : `prisma/**` (le §12 est amendé, **aucune** migration) · `scripts/**` ·
`src/server/cash/**` · `src/server/sales/**` · `src/server/stock/**` · `src/app/(pos)/**` ·
`src/components/pos/**` · `src/lib/pos-*.ts` · `src/middleware.ts` · `src/server/auth/**` ·
`src/lib/**` hors `expenses-*` / `analytics-*` / `customers-*` · documents contractuels ·
`PLAN.md` · `SUIVI.md` · `AGENTS.md` · `vitest.config.ts` · aucune dépendance npm nouvelle.

**Imports en lecture seule explicitement consentis** : `src/lib/customers-debts.ts`
(`computeCustomerOutstandingCents`, `cameroonBusinessDate`), `src/lib/customers-loyalty.ts`,
`src/lib/format.ts`, `src/lib/customers-types.ts`, `src/server/cash/shifts.ts`.

Si tu dois **modifier** un fichier d'un autre dépôt : **tu t'arrêtes et tu le signales** dans ton
rapport (§7, partie 3).

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0 occurrence**) · `npm run db:verify` (**137/137** — inchangé) ·
parité i18n (strictement FR = EN) · preuve `P43` (opt-in) · **non-régression, une par une** :
`P42C` (6/6) · `P42B` (6/6) · `P42A` (5/5) · `P41` (6/6) · `P41BIS` (5/5) · `P38C` (7/7) ·
`P38B` (5/5) · `P38A` (9/9) · `P37` (10/10) · `P36` (12/12) · `P33` (14/14) · `P34` (8/8) ·
`P34B` (7/7) · `P35` (6/6) · **comparaison octet pour octet** du reçu de **vente** avec
`TEMPLATE_RECU.md` (**783 octets**) et du reçu de **remboursement** avec le modèle `§13.4`.

> **Protocole (`PLAN.md` §3)** : après un `npm run build`, **redémarrer le serveur** de production
> (`npm run start`, en tâche de fond) avant de rejouer une preuve HTTP ; après **tout**
> `npm run db:reset`, **redémarrer le serveur** ; les preuves se rejouent **une par une** (elles
> partagent la base). **Attention** : le processus `next-server` **fils** survit à l'arrêt du
> processus `next start` parent — arrêter **les deux**, puis attendre que le serveur réponde en
> HTTP (sinon la preuve porte sur un serveur périmé).

## 7. Rapport (4 parties)

1. **Traçabilité** : `FCT-801` `FCT-802` `RG-026` `RG-027` `RG-028` `RG-030` `RG-029` `I18N-03`
   `I18N-04` `SEC-01` `NFR-03` `NFR-06` → `fichier:ligne` → implémentation, + conformité
   `D1`→`D20` point par point (conforme / corrigé / écart).
2. **Commandes exécutées et résultats chiffrés** (dont le déroulé des tests `D20` et le
   **calcul manuel** de la marge nette de la vente témoin).
3. **Écarts et points à valider** restants (ou « aucun ») — en reprenant les **5 points du §4**.
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`.
