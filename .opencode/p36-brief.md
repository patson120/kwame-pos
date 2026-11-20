# Sous-lot `P3.6` — Encaissement Cash + MoMo/OM (consignes de l'architecte)

> Depot de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identite du sous-lot

- **ID** : `P3.6`
- **Intitule** : Encaissement **Cash** (coupures 500 -> 10 000, monnaie avant validation) + **MoMo/OM** + flottants separes
- **Livrables CDC** : §3.15, §3.16
- **Exigences exactes** : `RG-011`, `RG-012`, `FCT-402`, `FCT-403`, `RG-025`, `CTX-05`
- **Dependances livrees** : `P3.4` (commit `3941e4d`, PIN Manager + remises) · `P3.4 bis` (`e984e5f`) ·
  `P3.5` (shift, fond de caisse, Blind Close, Rapport Z) · `P3.3` (tickets suspendus) · `P3.2` (panier)

Texte CDC :
- `RG-011` : « Toute vente doit avoir au moins un article et un paiement complet avant d'etre marquee `PAID`. »
- `RG-012` : « La monnaie a rendre (`changeGiven = amountTendered - totalAmount`) est calculee et affichee **avant** validation. »
- `RG-025` : « Les especes boutique et le **Float MoMo/OM** sont suivis dans des **soldes separes** — jamais fusionnes. »
- `CTX-05` : « Paiements mobiles dominants — MTN MoMo + Orange Money natifs, avec reference de transaction. »
- `FCT-402` : « **Cash** : boutons coupures camerounaises `500 / 1 000 / 2 000 / 5 000 / 10 000 FCFA` + saisie libre + calcul monnaie en temps reel. »
- `FCT-403` : « **MTN MoMo / Orange Money** : champ reference de transaction + mise a jour du Float MoMo/OM. »
- §3.16 : la **verification API** MoMo/OM est **hors perimetre v1** (aucun appel reseau a implementer).

## 2. Perimetre fonctionnel (arbitrages de l'architecte — a respecter)

**A1 — Le plan de paiement est prepare, la vente est ecrite en `P3.8`.**
`P3.6` livre la **composition du paiement** (Cash / MoMo / OM), son **interface**, ses **regles serveur** et le calcul des **flottants**.
La **persistance** de la vente (`Sale`), des `PaymentDetail` et des `StockMovement` reste en `P3.8` (transaction unique vente + stock + paiement).
Consequence : le plan de paiement est un **etat client** (comme le panier) ; il doit etre **valide cote serveur** avant d'etre transmis a `P3.8`.

**A2 — Regles serveur du plan de paiement** (fonction pure, reutilisable par `P3.8`) :
- au moins **un article** (sinon refus `empty-cart`) ;
- somme des paiements **>= total** du ticket (sinon refus `payment-incomplete`) ;
- un mode de paiement a un montant **strictement positif** ;
- **Cash** : montant recu >= part cash du total ; **monnaie** = montant recu - part cash, **jamais negative** ;
- **MoMo / Orange Money** : **reference de transaction obligatoire** (reference non vide, bornee) ;
- aucune devisee : la vente est **uniquement** en FCFA.

**A3 — Monnaie avant validation (`RG-012`).** La monnaie est calculee en **centimes entiers** et **affichee en temps reel** pendant la saisie, **avant** toute validation. Aucun arrondi en `Float`.

**A4 — Flottants separes (`RG-025`).** Le paiement **MoMo** incrementera `Shift.momoFloat`, le paiement **Orange Money** incrementera `Shift.orangeFloat`, et **rien d'autre** : les especes de la caisse ne sont jamais fusionnees avec un flottant mobile. Livrable : la **regle de calcul** et le service pret a etre appele par la transaction de `P3.8`. Le Pay-In/Pay-Out de `P3.5` (especes) ne touche **jamais** un flottant mobile.

**A5 — Reference de transaction.** Champ de saisie pour MoMo et Orange Money ; **obligatoire**, transmise dans `PaymentDetail.reference` ; **jamais** journalisee en clair dans un journal d'audit de securite (elle est une donnee metier, pas une donnee sensible — mais elle ne doit pas apparaitre dans les traces `SEC-01` hors contexte metier).

**A6 — Preparation pour le split payment (`P3.7`).** Le plan de paiement doit accepter **plusieurs lignes de paiement** (une par mode), y compris plusieurs fois le meme mode ; `Sale.paymentMethod` (champ unique du §12) sera renseigne en `P3.8` avec le **premier** mode enregistre, la **source de verite restant `PaymentDetail[]`**. Les agregats par mode (Rapport Z, caisses) doivent toujours lire `PaymentDetail`, jamais `Sale.paymentMethod`.

**A7 — Aucune ecriture avant `P3.8`.** `P3.6` n'ecrit **aucune** ligne de base (ni `Sale`, ni `PaymentDetail`, ni `StockMovement`, ni `Debt`) : la transaction unique appartient a `P3.8`.

## 3. Perimetre de fichiers

**Ecriture autorisee** : `src/app/(pos)/**` · `src/components/pos/**` · `src/server/sales/**` ·
`src/server/cash/**` · `src/app/api/pos/**` · `src/lib/pos-*.ts` · `src/lib/__tests__/p36-*.test.ts` ·
`locales/fr.json` et `locales/en.json` (**namespace `pos` uniquement**, parite stricte FR/EN).

**Interdit** : `prisma/**` · `scripts/**` · `src/lib/**` hors `pos-*` · `src/server/auth/**` ·
`src/server/users/**` · `src/components/shell/**` · autres groupes de routes · `public/**` ·
`src/middleware.ts` · documents contractuels · `PLAN.md` · `SUIVI.md`.

**Interdits absolus** : aucun `git commit`/`push`/`reset` · aucun `TODO`/`FIXME`/`placeholder` ·
zero code mort · `AuditLog` append-only · SQL artisanal (ecritures par Server Actions) ·
`any`/cast non controle · aucun bouton desactive hors operation en cours (`AD-08`) ·
tout texte utilisateur via i18n ·-cibles tactiles >= 48 px, contrastes AA · montants en centimes
entiers (`BigInt`), quantites en milli-unites.

## 4. Travail attendu

1. **Domaine** (`src/lib/pos-payment.ts`, nouveau, ou fichier `pos-*` equivalent) : plan de paiement,
   calcul de la monnaie, regles de completude, references, flottants.
2. **Service** (`src/server/sales/payments.ts` ou equivalent) : validation **serveur** du plan
   (memes regles que le client, mais le serveur fait foi), calcul des flottants, regles de repartition
   especes / MoMo / OM.
3. **Interface** (`src/components/pos/*`) : panneau d'encaissement sur `/pos` : boutons coupures
   **500 / 1 000 / 2 000 / 5 000 / 10 000** (reutiliser les constantes de `src/lib/pos-shift.ts` si
   elles conviennent), saisie libre, **monnaie affichee en temps reel**, onglet MoMo / Orange Money avec
   **reference**, total du ticket affiche en permanence.
4. **Tests** : `src/lib/__tests__/p36-*.test.ts` — domaine (monnaie, completude, references, flottants),
   service (validation serveur, refus), et **preuve HTTP opt-in** (`P36_HTTP_PROOF=1`, `P36_HTTP_BASE`,
   sur le modele de `p33`/`p34`/`p34b`).
   La preuve doit couvrir : `/pos` sert le panneau d'encaissement avec les 5 coupures · la monnaie est
   calculee et **affichee avant** validation · un paiement **incomplet** est refuse (et **0** ecriture) ·
   une vente **sans article** est refusee · MoMo **sans reference** est refuse · la reference MoMo est
   enregistree dans le plan · les flottants MoMo / OM sont **distincts** du solde especes · **0** `Sale`,
   **0** `PaymentDetail`, **0** `StockMovement`, **0** `Debt` crees.

## 5. Controles a executer (et a rapporter chiffres)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0**) · `npm run db:reset` puis `npm run db:verify` (**127/127**) ·
parite i18n · preuves HTTP `P33`, `P34`, `P34b` **non-regression** (rejouees une par une) et
`P36` (nouvelle), contre `npm run start` en build de production.

## 6. Rapport (4 parties)

1. **Tracabilite** : `RG-011`, `RG-012`, `FCT-402`, `FCT-403`, `RG-025`, `CTX-05` -> `fichier:ligne`
   -> implementation (+ `A1`->`A7`).
2. **Commandes executees et resultats** chiffres.
3. **Ecarts et points a valider** restants (ou « aucun »).
4. **Non fait** et pourquoi (attendu : `P3.8` — validation de la vente, transaction unique, recu,
   remboursement ; `P3.7` — credit et split payment).

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`/`SUIVI.md`.
