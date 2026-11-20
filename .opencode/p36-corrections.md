# Instructions de correction — sous-lot `P3.6` (passe G1 → G2)

> Depot de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## Contexte

Le sous-lot `P3.6` est **livre**, en attente de validation par l'architecte.
Deux corrections (`G1`, `G2`) restent a appliquer. Les 7 arbitrages `A1`→`A7` du brief
(`.opencode/p36-brief.md`) sont **inchangees**.

## G1 — Le surpaiement mobile doit etre refuse

**Constat (architecte)** : la regle « somme des paiements >= total » accepte un
**surpaiement mobile** (MoMo / Orange Money) : le caissier peut saisir 5 000 FCFA
alors que la vente vaut 3 800. On ne rend pas de monnaie mobile — le client perd
la difference, et aucune ecriture ne la retrace.

**Arbitrage** : un **mode mobile ne peut pas creer de surpaiement**. Seul le
**Cash** peut depasser sa part (c'est la monnaie rendue).

Regle serveur (et client, meme fonction pure) :

- part **cash** : `montant recu >= part cash due` — l'excedent est la **monnaie** ;
- part **mobile** (MoMo / Orange Money) : `montant <= part mobile due` — pas de
  surpaiement mobile ;
- les **lignes mobiles** d'un meme mode s'additionnent avant comparaison ;
- un refus porte un **code applicatif explicite** (par exemple `mobile-overpayment`)
  et son **message i18n** FR/EN (namespace `pos`) ;
- le refus est applique **avant** toute ecriture (le cas reste : `P3.6` n'ecrit rien).

Attention : le **split payment** de `P3.7` devra pouvoir répartir le total entre
Cash et mobile : la regle ci-dessus l'autorise (le mobile ne fait que **combler**).

## G2 — `FCT-401` : bouton geant « PAYER » ouvrant la modale d'encaissement

**Constat (architecte)** : `FCT-401` (« Boutout geant "PAYER - X XXX FCFA"
ouvrant la modale d'encaissement ») etait **rattachee a aucun livrable** du CDC :
elle echappait au plan (CDC **v2.14** : elle est desormais rattachee au livrable
**3.15**, donc a `P3.6`). Tu as livre le panneau d'encaissement en pleine page,
sans bouton PAYER ni modale : l'exigence reste donc **a livrer**.

**Exigence** :

1. Sur `/pos`, un **bouton geant** « **PAYER — X XXX FCFA** » (le montant etant
   le **total du ticket**, formate en FCFA, separateur insecable) ouvre la
   **modale d'encaissement** ; le libelle se met a jour en temps reel avec le total.
2. La modale **contient** l'interface d'encaissement livree en `P3.6`
   (coupures, saisie, monnaie, onglets MoMo/OM, references, flottants) — pas de
   duplication de code : le panneau existant est **compose** dans la modale.
3. La modale est **superposee** (pas de navigation) : le panier, le ticket et
   l'etat de paiement ne sont **pas** perdus ; `Echap` ferme ; focus maitrise ;
   cibles tactiles >= 48 px (bouton geant : cible encore plus large, ~64 px de
   hauteur minimum) ; contrastes AA.
4. Le bouton geant est **actionnable** en permanence (pas de bouton desactive
   hors operation en cours, `AD-08`) : si le panier est vide ou la caisse fermee,
   la modale s'ouvre et le **refus** est affiche **dedans** (message explicite).
5. Le total affiche sur le bouton et celui de la modale sont **le meme** (source
   unique : le total du panier calcule par le domaine).

## Perimetre d'ecriture

**Autorise** : `src/app/(pos)/**` · `src/components/pos/**` · `src/server/sales/**` ·
`src/server/cash/**` · `src/lib/pos-*.ts` · `src/lib/__tests__/p36-*.test.ts` ·
`locales/fr.json` et `locales/en.json` (**namespace `pos` uniquement**, parite stricte).

**Interdit** : `prisma/**` · `scripts/**` · `src/lib/**` hors `pos-*` ·
`src/server/auth/**` · `src/server/users/**` · `src/components/shell/**` ·
autres groupes de routes · `public/**` · `src/middleware.ts` · documents contractuels ·
`PLAN.md` · `SUIVI.md`.

**Interdits absolus** : aucun commit/push/reset · aucun `TODO`/`FIXME`/`placeholder` ·
zero code mort · `AuditLog` append-only · SQL artisanal · `any`/cast non controle ·
aucun bouton desactive hors operation en cours · tout texte utilisateur via i18n ·
montants en centimes entiers.

## Controles a executer (et a rapporter chiffres)

- `npx tsc --noEmit`
- `npm run lint`
- `npm run build`
- `npx prisma validate`
- `npm test`
- `npm run quality:todos` (**0 occurrence**)
- `npm run db:reset` puis `npm run db:verify` (**127/127**)
- parite i18n FR/EN
- preuves HTTP : `P36` (nouvelle, completee par G1 et G2) et non-regression `P33` (14/14),
  `P34` (8/8), `P34b` (7/7) — rejouees **une par une** contre `npm run start` en build de production.

La preuve `P36` doit couvrir en plus :

- **G1** : un surpaiement **mobile** est refuse (code explicite) et **0** ecriture ;
  un exces **cash** est accepte et la **monnaie** est affichee ;
- **G2** : `/pos` sert le bouton geant « PAYER — X XXX FCFA » (montant exact,
  separateur insecable) ; la modale d'encaissement s'ouvre et contient les
  **5 coupures** ; la modale est superposee (le panier reste servi dans la page) ;
  **0** `Sale`, **0** `PaymentDetail`, **0** `StockMovement`, **0** `Debt`, **0** `AuditLog`.

## Rapport (4 parties)

1. **Tracabilite** : `G1`, `G2` → `fichier:ligne` → implementation, plus non-regression
   `RG-011`, `RG-012`, `FCT-402`, `FCT-403`, `RG-025`, `CTX-05`.
2. **Commandes executees et resultats** chiffres.
3. **Ecarts et points a valider** restants (ou « aucun »).
4. **Non fait** et pourquoi.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`/`SUIVI.md`.
