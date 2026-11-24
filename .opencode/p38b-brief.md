# Sous-lot `P3.8b` — **Reçu ESC/POS 42 colonnes** + partage **WhatsApp**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P3.8b` (2ᵉ sous-lot issu de `P3.8`, scindé par l'architecte — `SUIVI.md` #73)
- **Intitulé** : **Reçu ESC/POS 42 colonnes** (format `§13.1`) + partage **WhatsApp** en 1 clic
- **Livrables CDC** : §3.19 (volet reçu), §13.1, §13.2 (règles de lien `wa.me`)
- **Exigences exactes** : `FCT-407`, `I18N-03`, `RG-029`
- **Dépendances livrées** : `P3.8a` (commit `17f56e6` — transaction unique, écran « Cha-Ching », `Sale`/`SaleItem`/`PaymentDetail` écrits) · `P3.7` (`d9aad46` — plan de paiement, crédit, split) · `P3.6` (`1e73766` — modale d'encaissement) · `P3.5` (`6789888` — Rapport Z + impression `window.print()` + `@media print`, **à réutiliser tel quel**) · `P1.3` (`c746ae4` — namespace i18n **`receipt`** déjà livré, **21 clés FR/EN**)

Texte CDC :
- `FCT-407` : « Reçu : impression **ESC/POS** (thermique 58/80 mm Bluetooth/USB) **et** partage **WhatsApp** en 1 clic. »
- `I18N-03` : couverture fonctionnelle des **reçus imprimés** et des **messages WhatsApp**.
- `RG-029` : montants en **FCFA sans décimales**, séparateur de milliers = **espace insécable**.

## 2. Le format — source unique : `TEMPLATE_RECU.md`

Le CDC §13.1 impose une structure « **identique octet pour octet** à `TEMPLATE_RECU.md` ». Voici la **géométrie exacte**, vérifiée colonne par colonne (les colonnes sont numérotées à partir de 1) :

```
 1  ==========================================      42 « = »
 2             KWAMÉ POS SUPER-APP                    30   (centré)
 3       [Quartier] — Tél : [6XX XXX XXX]            37   (centré)
 4  ==========================================      42 « = »
 5  Ticket : REC-20250601-0042                      26   (aligné à gauche)
 6  Date : 01/06/2025 18:34 | Caissier : Marie      42   (aligné à gauche)
 7  ------------------------------------------      42 « - »
 8  Riz Dinor 5kg .......... 2 x 3 800 = 7 600       42   (points de conduite)
 9  Huile 1L ............... 1 x 1 100 = 1 100       42   (points de conduite)
10  Lait Nido (Prix gros) ... 10 x 320 = 3 200       42   (points de conduite)
11  ------------------------------------------      42 « - »
12  Sous-total ................... 11 900 FCFA      42   (points de conduite)
13  Remise ......................... -400 FCFA      42   (points de conduite)
14  TOTAL ........................ 11 500 FCFA      42   (points de conduite)
15  Paiement : Cash 15 000 | Rendu : 3 500          38   (aligné à gauche)
16  Points fidélité : +11 (Total : 47)              34   (aligné à gauche)
17  ------------------------------------------      42 « - »
18     Merci de votre visite ! / Thank you!         39   (centré)
19  ==========================================      42 « = »
```

### Règles de rendu **impratives** (CDC §13.1, les 9 règles)

| # | Règle |
| :--- | :--- |
| 1 | Montants en **FCFA sans décimales**, séparateur de milliers = **espace insécable** (`15 000 FCFA`) — `RG-029`, `formatFCFA()` |
| 2 | Lignes articles et lignes de totaux : **points de conduite** jusqu'à la **colonne 42** (bord droit unique) |
| 3 | Le libellé `Prix gros` est affiché **entre parenthèses** après le nom du produit — `RG-008` |
| 4 | La ligne `TOTAL` est imprimée en **double hauteur / gras** (commande ESC/POS `0x1D 0x21 0x11`) |
| 5 | Les lignes de séparation font **42 tirets** (58 mm) ou **48 tirets** (80 mm) |
| 6 | **En-tête et pied de page bilingues** (identiques FR/EN) |
| 7 | Les **libellés de lignes** (Ticket, Date, Caissier, Sous-total, Remise, TOTAL, Paiement, Rendu, Points fidélité) suivent la **langue de la session** (`User.language`) |
| 8 | Le **nom du produit** est rendu **tel que stocké** (`Product.name`) ; seuls les **libellés** suivent la langue active |
| 9 | L'impression est **non bloquante** : l'échec d'impression **n'annule pas** la vente |

### Précisions de mise en œuvre (décisions de l'architecte)

**B1 — Centrage.** Les lignes 2, 3 et 18 (en-tête ×2, pied de page) sont **centrées** : remplissage à gauche = `floor((42 − longueur) / 2)`, **espaces de droite supprimés** (le modèle a 11 espaces avant « KWAMÉ POS SUPER-APP » de 19 caractères, et 3 avant le pied de page de 36 caractères — c'est exactement `floor((42−19)/2) = 11` et `floor((42−36)/2) = 3`). Toutes les autres lignes sont **alignées à gauche**, sans remplissage.

**B2 — Points de conduite.** Une ligne de forme `label + " " + points + " " + valeur` : la **valeur est alignée à droite sur la colonne 42**, les points de conduite remplissent l'espace entre le libellé et la valeur, avec un **minimum de 3 points**. Vérifié sur le modèle : `Sous-total` (10 car.) + 19 points + `11 900 FCFA` (11 car.) = 42 ; `TOTAL` (5 car.) + 24 points + `11 500 FCFA` = 42.

**B3 — Ligne article.** Format `q x PU = total` aligné à droite sur la colonne 42 (c'est-à-dire que la **queue** `q x PU = total` se termine en colonne 42, quelle que soit la longueur de la quantité). L'espace entre le nom et la queue est rempli de points de conduite (minimum 3). Si le nom est trop long pour tenir, il est **tronqué avec `…`** (U+2026) en conservant au moins 3 points de conduite — le nom reste « tel que stocké » dans la limite de la largeur du papier.

**B4 — Le montant de ligne est le montant BRUT.** `q x PU = total` affiche `total = q × PU` **avant** remise de ligne. La ligne **« Remise »** porte le **total** des remises (remises de ligne + remise de ticket). L'identité arithmétique du reçu est donc : `Σ lignes = sous-total` et `total = sous-total − remise` — vérifiable et conforme au modèle (7 600 + 1 100 + 3 200 = 11 900 ; 11 900 − 400 = 11 500).

**B5 — Ligne créditée.** Une ligne dont la part a été payée en **crédit** porte un marqueur distinct : `(Crédit)` en FR / `(Credit)` en EN, **après** le nom. Une ligne dérogée au **prix détail** (`SaleItem.detailPriceAuthorized`, CDC v2.13) porte `(Prix détail autorisé)` / `(Authorized retail price)`. Une ligne au **prix de gros** porte `(Prix gros)` / `(Wholesale price)`. Les trois marqueurs sont **mutuellement exclusifs** ; le marqueur « prix de gros » est prioritaire sur le marqueur « prix détail autorisé ».

**B6 — Fidélité.** La ligne « Points fidélité » n'est imprimée que si la vente a **produit** des points (`Sale.loyaltyPointsEarned > 0`). Format : `Points fidélité : +11 (Total : 47)` — le **solde** du client après la vente (`Customer.loyaltyPoints`), et non avant. Rappel de la règle arbitrée en `P3.8a` : les points ne se gagnent que sur l'**argent encaissé** ; une vente 100 % créditée vaut **0 point** et n'affiche donc **pas** de ligne de fidélité.

**B7 — La ligne « Paiement ».** Format `Paiement : Cash 15 000 | Rendu : 3 500` : les modes sont énumérés dans l'ordre du plan, séparés par ` | `, avec leur **montant net** ; le **rendu** (monnaie) n'apparaît que s'il est **non nul**. Un plan à un seul mode produit `Paiement : Cash 3 800` (sans « Rendu »). Les libellés de mode sur le reçu sont : `Cash`, `MTN MoMo`, `Orange Money`, `Crédit`/`Credit` — à ajouter au namespace **`receipt`** (le namespace `pos.payment.modes` utilise « Espèces » et sert à l'interface, **pas** au reçu).

**B8 — `{shopName}`.** La ligne 1 porte le **nom de la boutique** (`ShopSettings.shopName`), **centré** ; à défaut de valeur, le repli est `receipt.appName` (« KWAMÉ POS SUPER-APP »). La ligne 3 porte `{shopArea}` et `{shopPhone}` via `receipt.shopLine` (« {area} — Tél : {phone} ») ; si l'un des deux manque, seule la partie présente est imprimée ; si les deux manquent, **la ligne entière est omise**. Le téléphone est imprimé **tel qu'enregistré** (la boutique le formate dans ses paramètres).

**B9 — Deux largeurs.** La fonction de rendu est **paramétrée par la largeur** : **42 colonnes (58 mm, défaut)** et **48 colonnes (80 mm)**. La structure est identique, seule la largeur change (points de conduite et tirets adaptés). Les deux largeurs doivent être testées.

**B10 — Le reçu est une donnée serveur.** La génération du texte est une **fonction pure côté serveur** (`src/lib/pos-receipt.ts`), alimentée par la vente **écrite en base** (`Sale`, `SaleItem` + `Product`, `PaymentDetail`, `User` caissier, `Customer` fidélité, `ShopSettings`). Un reçu **rejouable** (réimpression) et un reçu affiché juste après la vente doivent être **strictement identiques**. Aucun montant n'est transmis par le client.

**B11 — Deux sorties, une seule source.** (a) **Impression** : `window.print()` + `@media print` (imprimeur thermique configuré au niveau de l'OS, Bluetooth ou USB) — **non bloquante** (règle 9) ; (b) **Flux ESC/POS** : produit par une fonction **pure** à partir du **même** texte (initialisation `0x1B 0x40`, gras `0x1B 0x45`, **double hauteur + double largeur pour la ligne `TOTAL`** `0x1D 0x21 0x11`, coupe `0x1D 0x56 0x42`), exposé en **téléchargement** (`REC-….bin`) et **copie dans le presse-papiers**. **Aucune** intégration Web Bluetooth / Web USB dans ce sous-lot (support navigateur non fiable) : le flux est l'artefact ESC/POS exigé par le CDC, prêt à être consommé par une intégration directe ultérieure.

**B12 — Partage WhatsApp.** Lien `wa.me` construit selon les règles du §13.2 : numéro **sans `+` ni espaces**, préfixe `00` converti en `237`, message `encodeURIComponent(message)`, cible `https://wa.me/<numéro>?text=<message>`. Le **numéro** est celui du **client** de la vente ; à défaut de client, celui de la **boutique** (`ShopSettings.shopPhone`) ; à défaut des deux, **pas de lien** — repli sur la **copie dans le presse-papiers**. La **langue** du message : la **langue préférée du client** (`Customer.preferredLang`) si elle diffère de la langue de session, sinon celle de la session (§13.2 : « la langue du message n'est **jamais** celle de l'interface » — le reçu **imprimé**, lui, reste dans la langue de session).

**B13 — Pas de régression de la vente.** Un échec d'impression **n'annule jamais** la vente (règle 9) : la vente est déjà écrite en base par `P3.8a` avant tout affichage d'impression.

## 3. Périmètre de fichiers

**Écriture autorisée** : `src/app/(pos)/**` · `src/components/pos/**` · `src/server/sales/**` · `src/lib/pos-*.ts` · `src/lib/__tests__/p38b-*.test.ts` · `locales/fr.json` et `locales/en.json` (namespaces **`receipt`** et **`pos`**).

**Interdit** : `prisma/**` · `scripts/**` · `src/lib/**` hors `pos-*` · `src/server/auth/**` · `src/server/users/**` · `src/server/{stock,purchase,customers,analytics}/**` · `src/components/shell/**` · autres groupes de routes · `public/**` · `src/middleware.ts` · documents contractuels · `PLAN.md` · `SUIVI.md` · `vitest.config.ts`.

## 4. Travail attendu

1. **Domaine pur** (`src/lib/pos-receipt.ts`) : construction du **texte** du reçu (42 et 48 colonnes) et du **flux ESC/POS** à partir d'une **entrée** (vente, lignes, paiements, boutique, caissier, client, langue) — **aucune** dépendance Prisma, **aucune** dépendance à `next-intl` (les libellés sont **reçus en paramètre** : le serveur résout la locale et passe les textes).
2. **Service** (`src/server/sales/receipt.ts` ou équivalent) : lecture de la vente **en base** + `ShopSettings` + client + caissier → rendu (texte + flux), et la construction du **lien WhatsApp**.
3. **Interface** (`src/components/pos/*`) : dans l'écran de succès « Cha-Ching » (`P3.8a`), les actions **« Imprimer »** (non bloquante), **« Partager WhatsApp »** et **« Télécharger le flux ESC/POS »** ; l'aperçu du reçu affiché à l'écran (monospace, largeur 42) ; **accessibilité** : cibles ≥ 48 px, libellés traduits, `aria-live` sur l'état d'impression.
4. **Tests** : `src/lib/__tests__/p38b-*.test.ts` — domaine (rendu 42 colonnes **comparé octet pour octet** à `TEMPLATE_RECU.md` avec les valeurs du modèle, rendu 48 colonnes, troncature du nom, marqueurs « Prix gros » / « Crédit » / « prix détail autorisé », règle de fidélité, largeur 58/80 mm) · service (reçu relu depuis la base, lien `wa.me`, repli presse-papiers) · **preuve HTTP opt-in** (`P38B_HTTP_PROOF=1`, `P38B_HTTP_BASE`) : vente réelle → reçu servi → **comparaison octet pour octet** avec le reçu attendu ; lien `wa.me` présent et correct ; la vente **reste** encaissée même si l'impression échoue.

## 5. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` · `npm run quality:todos` (**0**) · `npm run db:reset` puis `npm run db:verify` (**130/130**) · parité i18n · preuves HTTP `P38B` et non-régression `P38A` (**9/9**), `P37` (10/10), `P36` (12/12), `P33` (14/14), `P34` (8/8), `P34b` (7/7) — rejouées **une par une**, chacune **après avoir redémarré le serveur** si un `npm run db:reset` a été fait (règle `PLAN.md` §3).

## 6. Rapport (4 parties)

1. **Traçabilité** : `FCT-407`, `I18N-03`, `RG-029` → `fichier:ligne` → implémentation (+ `B1`→`B13`).
2. **Commandes exécutées et résultats** chiffres — dont la **comparaison octet pour octet** avec `TEMPLATE_RECU.md` (quote du texte produit).
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** et pourquoi (attendu : `P3.8c` — remboursement et reçu de remboursement `FCT-704` → `P4.2` ; `P4.1` — conversion des points de fidélité en remise ; intégration directe Bluetooth/USB de l'imprimante).

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`/`SUIVI.md`.
