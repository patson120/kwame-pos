# Sous-lot `P3.7` — Encaissement Credit + Split Payment (consignes de l'architecte)

> Depot de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identite du sous-lot

- **ID** : `P3.7`
- **Intitule** : Encaissement **Credit** (client + plafond + echeance) + **Split Payment**
- **Livrables CDC** : §3.17, §3.18
- **Exigences exactes** : `RG-015`, `RG-016`, `FCT-404`, `FCT-405`, `CTX-04`, `RG-019`
- **Dependances livrees** : `P3.6` (commit `1e73766` — plan de paiement, monnaie, flottants, bouton PAYER) ·
  `P3.4` / `P3.4 bis` (PIN Manager, remises) · `P3.3` (tickets suspendus) · `P3.2` (panier)

Texte CDC :
- `RG-015` : « Vente a credit **bloquee** si `encours client + montant vente > creditLimit`. Message explicite affiche au caissier. »
- `RG-016` : « Toute vente a credit exige un **client identifie** (pas de credit anonyme) et une **date d'echeance**. »
- `RG-019` : « Le total des dettes clients apparait dans le tableau de bord et **n'est jamais comptabilise** dans la tresorerie disponible. »
- `FCT-404` : « **Credit** : selection client obligatoire + controle plafond (`RG-015`) + date d'echeance. »
- `FCT-405` : « **Split Payment** : addition de plusieurs modes avec controle que la somme = total exact. »
- `CTX-04` : « Credit de quartier culturel ("note pour moi") — carnet de dettes avec plafonds + relances WhatsApp. »

Modele §12 utile : `Customer.creditLimit`, `Customer.phone` (unique), `Debt` (`customerId`, `saleId?`,
`totalAmount`, `paidAmount`, `dueDate`, `status`), `DebtPayment`, `Sale.customerId`.

## 2. Perimetre fonctionnel (arbitrages de l'architecte — a respecter)

**A1 — Meme decoupage que `P3.6`.** `P3.7` livre le **plan** de paiement (mode credit + split),
ses **regles serveur** et son **interface**. La **persistance** (`Sale`, `SaleItem`, `PaymentDetail`,
`Debt`, `StockMovement`) et la **transaction unique** vente + stock + paiement restent en **`P3.8`**.
Comme en `P3.6`, **aucune ecriture** en base dans `P3.7`.

**A2 — Credit : client obligatoire.** Une ligne de paiement `CREDIT` exige un **client identifie**
(`customerId`) : pas de credit anonyme. Refus explicite `credit-customer-required`.
La **selection** de client (recherche par nom ou telephone, affichage de l'**encours** et du
**plafond**) est livree ici en **lecture seule** (la CRUD client est `P4.1`) ; le mecanisme sera
reutilise en `P3.8` pour le client optionnel (`FCT-310`).

**A3 — Controle de plafond (`RG-015`), serveur fait foi.**
`encours client + montant credite > Customer.creditLimit` => **blocage** avec message explicite
(code applicatif, ex. `credit-limit-exceeded`, traduction FR/EN).
`encours client` = somme, sur les dettes du client, de `totalAmount - paidAmount` pour les dettes
**non soldees** (statuts `PENDING` et `PARTIAL`) — les dettes `PAID` sont exclues.
Le controle est applique sur le **montant credite du plan** (donc, en split payment, sur la part
credit et non sur le total de la vente).

**A4 — Date d'echeance (`RG-016`).** Obligatoire : valeur par defaut **+30 jours**, modifiable,
refus d'une date **passee** ou invalide (code applicatif dedie). Le champ §12 est `Debt.dueDate` ;
`P3.7` prepare la valeur, `P3.8` l'ecrira dans la meme transaction que la vente.

**A5 — Split payment (`FCT-405`) : couverture exacte.**
Le plan doit **couvrir exactement** le total :
- somme des lignes **non especes** + part especes due = total (exact) ;
- le montant **especes recu** peut depasser sa part : c'est la **monnaie** (`RG-012`), deja gere en `P3.6` ;
- un **sous-paiement** reste refuse (`payment-incomplete`, `P3.6`) ;
- un **surpaiement mobile** reste refuse (`mobile-overpayment`, `P3.6`) ;
- les lignes d'un **meme mode** s'additionnent.
La regle doit etre prouvee par un test : « Cash 2 000 + MoMo 1 800 » sur un total de 3 800 est
**exact** (et `P3.6` doit toujours accepter « Cash 5 000 » seul sur 3 800, monnaie 1 200).

**A6 — Le credit ne rapporte pas d'argent (`RG-019`).**
Une ligne `CREDIT` n'augmente **ni** le solde especes du tiroir, **ni** `Shift.momoFloat`,
**ni** `Shift.orangeFloat`, et ne compte pas dans le total encaisse : le montant credite ouvre une
**dette** (modele `Debt`), creee en `P3.8` dans la transaction unique.
Regle livree ici et **prouvee** : les flottants et la tresorerie restent inchanges apres un plan
comportant une ligne credit.

**A7 — Reference de transaction.** Comme en `P3.6`, la reference est obligatoire pour MoMo et
Orange Money, **interdite** pour CREDIT (le lien avec la dette est `Debt.saleId`), et le cash n'en
porte pas.

**A8 — Selection de client.** Recherche par **nom ou telephone** (le telephone est unique au §12) ;
affichage de l'**encours** et du **plafond** ; le client choisi est **fige** dans le plan (le serveur
re-resout ses donnees : le client ne peut pas declarer un encours favorable).

**A9 — Aucune ecriture.** Comme `A7` de `P3.6` : `P3.7` n'ecrit **aucune** ligne (ni `Sale`, ni
`PaymentDetail`, ni `Debt`, ni `DebtPayment`, ni `StockMovement`).

## 3. Perimetre de fichiers

**Ecriture autorisee** : `src/app/(pos)/**` · `src/components/pos/**` · `src/server/sales/**` ·
`src/server/cash/**` · `src/lib/pos-*.ts` · `src/lib/__tests__/p37-*.test.ts` ·
`locales/fr.json` et `locales/en.json` (**namespace `pos` uniquement**, parite stricte FR/EN).

**Interdit** : `prisma/**` · `scripts/**` · `src/lib/**` hors `pos-*` · `src/server/auth/**` ·
`src/server/users/**` · `src/server/{stock,purchase,customers,analytics}/**` ·
`src/components/shell/**` · autres groupes de routes · `public/**` · `src/middleware.ts` ·
documents contractuels · `PLAN.md` · `SUIVI.md`.

**Interdits absolus** : aucun `git commit`/`push`/`reset` · aucun `TODO`/`FIXME`/`placeholder` ·
zero code mort · `AuditLog` append-only · SQL artisanal · `any`/cast non controle ·
aucun bouton desactive hors operation en cours · tout texte utilisateur via i18n ·
cibles tactiles >= 48 px, contrastes AA · montants en centimes entiers (`BigInt`).

## 4. Travail attendu

1. **Domaine** (`src/lib/pos-payment.ts` et/ou `src/lib/pos-credit.ts`) : mode `CREDIT`, couverture
   exacte du split, regles de plafond et d'echeance (fonctions **pures**, sans Prisma).
2. **Service** (`src/server/sales/payments.ts` ou equivalent) : re-resolution **serveur** du client
   (encours, plafond), validation du plan (meme fonctions pures que le client), regle de tresorerie
   (le credit ne rapporte rien).
3. **Interface** (`src/components/pos/*`) : dans la modale d'encaissement (livree en `P3.6`),
   un mode **Credit** (client obligatoire, encours + plafond affiches, selection par nom/telephone,
   date d'echeance) et la **somme** des modes (split) avec le controle de couverture exacte affiche
   en temps reel.
4. **Tests** : `src/lib/__tests__/p37-*.test.ts` — domaine (plafond, echeance, couverture exacte,
   tresorerie), service (encours calcule sur les dettes non soldees, refus), et **preuve HTTP opt-in**
   (`P37_HTTP_PROOF=1`, `P37_HTTP_BASE`, sur le modele de `p36`).
   La preuve doit couvrir : credit **sans client** refuse · credit **au-dela du plafond** refuse
   (message explicite) · credit dans la limite accepte · **echeance obligatoire** (date passee
   refusee) · split **non exact** refuse · split **exact** accepte · **caisse et flottants inchanges**
   avec une ligne credit · **0** `Sale`, **0** `PaymentDetail`, **0** `Debt`, **0** `DebtPayment`,
   **0** `StockMovement`, **0** `AuditLog`.

## 5. Controles a executer (et a rapporter chiffres)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0**) · `npm run db:reset` puis `npm run db:verify` (**127/127**) ·
parite i18n · preuves HTTP `P36` (12/12) et `P37`, plus non-regression `P33` (14/14), `P34` (8/8),
`P34b` (7/7) — rejouees **une par une** contre `npm run start` en build de production.

## 6. Rapport (4 parties)

1. **Tracabilite** : `RG-015`, `RG-016`, `FCT-404`, `FCT-405`, `RG-019`, `CTX-04` ->
   `fichier:ligne` -> implementation (+ `A1`->`A9`).
2. **Commandes executees et resultats** chiffres.
3. **Ecarts et points a valider** restants (ou « aucun »).
4. **Non fait** et pourquoi (attendu : `P3.8` — ecriture de la vente et de la dette dans la
   transaction unique, recu, remboursement ; `P4.1` — CRUD client et carnet de dettes ;
   `P4.3` — affichage du total des dettes au tableau de bord).

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`/`SUIVI.md`.
