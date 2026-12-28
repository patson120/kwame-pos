# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.38 CONSOLIDÉE & COMPLÈTE

# 🇨🇲 KWAMÉ POS SUPER-APP

---

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Cahier des Charges Fonctionnel & Technique (CDCFT) |
| **Projet** | Kwamé POS Super-App |
| **Version** | **2.38** — Consolidée, Complète & Valide |
| **Statut** | ✅ Document de référence contractuel |
| **Usage** | Référence unique en cas d'incompréhension — chaque exigence porte un identifiant unique (ex: `RG-012`) citable auprès de l'agent IA |
| **Exécutant** | Agent IA (MiniMax) via OpenCode |
| **Documents liés** | `CRITERES_ACCEPTATION.md` · `MASTER_PROMPT.md` · `TEMPLATE_RECU.md` |

### 🧾 Historique des révisions

| Version | Date | Nature | Détail | Exigences / renvois | Impact |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2.0 | 01/06/2025 | Consolidation | Sections 1 à 12 rédigées. Schéma Prisma fourni **non validé**. Sections 13 à 17 annoncées mais absentes. |
| 2.1 | 01/06/2025 | Complétion & validation | Schéma Prisma **corrigé et validé** (`prisma validate` = 0 erreur, format canonique `prisma format`) · Sections **13, 14, 15, 16, 17** rédigées · Bloc de code Prisma refermé (il ne l'était pas) |
| 2.2 | 17/11/2026 | Corrections de cohérence | 10 corrections de cohérence inter-documents (marge nette, format du reçu, schéma Prisma étendu, domaines, seed, traçabilité) — détail ci-dessous |
| **2.3** | 17/11/2026 | **Stack PWA modernisée** | `next-pwa` (abandonné) remplacé par **`Serwist`** + **garde-fous Service Worker** (`§4.1`) + **périmètre du format WebP** levé (`UI-01`, `FCT-901`) — détail ci-dessous |
| **2.6** | 18/11/2026 | **Permissions de rôle configurables** | `FCT-104`/`FCT-105` fixaient les droits des 3 rôles dans le **code** (matrice statique) : impossible d'ajouter ou de retirer un droit à un rôle sans modifier et redéployer l'application — alors que le métier l'exige (un caissier qui encaisse mais ne gère pas les dettes, un manager qui valide sans gérer le stock…). Ajout de **6 exigences `FCT-114`→`FCT-119`**, du modèle `RolePermission` (schéma Prisma **v2.4**), de la matrice de référence `§14.4` et du critère **`AC-16`** — détail ci-dessous |
| **2.5** | 18/11/2026 | **Module de gestion des utilisateurs/employés** | Le Module 1 s'intitulait « Authentification & **Utilisateurs** » mais ne couvrait que l'authentification (`FCT-101`→`FCT-106`) : aucune exigence ne portait sur la **gestion des comptes** (création, rôle, désactivation, PIN, mot de passe) alors que le seed §14 amorce 4 comptes et que `FCT-104` définit 3 rôles. Ajout de **7 exigences `FCT-107`→`FCT-113`** (sous-lot `P1.6`) et du critère de recette **`AC-15`** — détail ci-dessous |
| **2.4** | 18/11/2026 | **Hachage des mots de passe** | `FCT-102` (connexion Admin par email + mot de passe) et `NFR-04` (« PIN **et mots de passe** hashés (bcrypt) ») exigeaient **deux** identifiants, mais `User` (§12) n'exposait qu'**un** champ de hachage (`pinCode`) : la gate P1 exigeant en outre le **PIN** pour les **4 utilisateurs du seed**, aucun champ unique ne pouvait satisfaire les deux. Ajout du champ nullable **`User.passwordHash`** (schéma Prisma porté à **v2.3**) — détail ci-dessous |
| **2.7** | 19/11/2026 | **Modèle de données des dettes fournisseurs** | `FCT-603` exige un **solde par fournisseur**, des **paiements échelonnés** et un **total global** au dashboard (`RG-030`), mais le schéma `§12` ne prévoyait **aucun** modèle de dette fournisseur : `Debt`/`DebtPayment` sont **clients** et le seul champ fournisseur est `Supplier.unpaidBalance`. L'asymétrie est une **omission**, pas un choix. Ajout des modèles **`SupplierDebt`** et **`SupplierDebtPayment`**, symétriques de `Debt`/`DebtPayment` (schéma Prisma porté à **v2.5**) ; `AuditLog` cesse d'être le support métier des paiements et ne conserve que la **trace** d'action (`SEC-01`) — détail ci-dessous |
| **2.8** | 19/11/2026 | **Rattachement des écrans de caisse et de rapports** | Le tableau de rattachement route → permission `§16.11` ne couvrait que **6 routes**. Les écrans de **caisse** (ouverture de shift, Pay-In/Pay-Out, fermeture à l'aveugle) et de **rapports** (Rapport Z, historique des shifts) — livrés en `P3.5` (`FCT-201`→`FCT-205`, `RG-020`→`RG-024`, `SEC-03`) — n'y figuraient pas : aucune permission ne pouvait leur être rattachée, alors que la matrice de référence `§14.4` leur attribue déjà `cashClose` (« Ouverture / fermeture de caisse, Pay-In/Out ») et `reports` (« Rapports, Rapport Z, historique »). Ajout de **2 lignes** : `/pos/shift` → `cashClose`, `/reports/shifts` → `reports` — détail ci-dessous |
| **2.9** | 19/11/2026 | **Tickets suspendus : note de ligne et mode de paiement nullable** | `FCT-305` exige une **note libre par ligne**, mais `SaleItem` (§12) ne portait **aucun** champ `note` : la note était perdue dès qu'un ticket était persisté. Et `Sale.paymentMethod` était **obligatoire**, alors qu'un ticket **suspendu** (`TicketStatus.OPEN`, `FCT-307`, `RG-013`) n'est **pas encore encaissé** : le mode de paiement n'existe qu'à la validation (`P3.8`). Ajout du champ nullable **`SaleItem.note String?`** et passage de **`Sale.paymentMethod`** en **nullable** — **schéma Prisma porté à v2.6** — détail ci-dessous |
| **2.10** | 19/11/2026 | **Indicateur de prix de gros porté par la ligne de vente** | `RG-008` et `FCT-309` imposent l'application automatique du prix de gros et son **indicateur visuel** « Prix gros appliqué », et §13 (règle 3) impose d'imprimer le libellé « **Prix gros** » **entre parenthèses** après le nom du produit sur le **reçu**. Or le modèle `SaleItem` ne portait **aucun** indicateur : le statut « gros » ne pouvait être que **reconstitué** par comparaison `unitPrice === Product.wholesalePrice` — fragile, car un **changement de tarif du catalogue** entre la suspension et l'impression du reçu ferait **disparaître** l'indicateur d'une vente réellement faite au prix de gros. Ajout du champ **`SaleItem.isWholesale Boolean @default(false)`** — **schéma Prisma porté à v2.7** — détail ci-dessous |
| **2.12** | 19/11/2026 | **Vocabulaire des actions d'audit** | Le commentaire du modèle `AuditLog` (§12) listait six actions (`VOID_ITEM`, `CANCEL_SALE`, `OVERRIDE_DISCOUNT`, `REFUND`, `STOCK_ADJUST`, `PRICE_CHANGE`) comme si c'était une énumération fermée, alors que le champ est un `String` libre et que l'implémentation (validée jusqu'ici) utilise déjà des familles préfixées par domaine (`USER_*`, `ROLE_PERMISSION_*`, `SHIFT_*`, `CASH_*`, `SUPPLIER_*`, `TICKET_*`) | Le vocabulaire des actions d'audit est **ouvert**, avec la convention **`<DOMAINE>_<ACTION>`** ; les familles utilisées sont énumérées dans le commentaire du modèle §12 (`USER_*`, `ROLE_PERMISSION_*`, `SHIFT_*`, `CASH_*`, `STOCK_*`, `PRICE_*`, `SUPPLIER_*`, `TICKET_*`, `LINE_*`) — **schéma Prisma inchangé** (v2.8), **aucune exigence** nouvelle, **aucun compteur** modifié | Le journal d'audit (`SEC-01`, `FCT-805`) reste **lisible et prévisible** : les actions d'un même domaine partagent un préfixe, sans être enfermées dans une liste figée qui serait fausse dès la première évolution métier |
| **2.13** | 19/11/2026 | **Dérogation « prix détail » portée par la ligne de vente** | `RG-008` (« le caissier peut revenir au prix détail **uniquement** avec validation PIN Manager ») suppose qu'une ligne vendue **au prix détail sur dérogation** reste identifiable comme telle après la suspension et la reprise. Or `SaleItem` ne portait qu'un indicateur `isWholesale` : une ligne dérogée (`isWholesale = false`, `unitPrice` = prix détail) était **indiscernable** d'une ligne simplement **sous le seuil** de gros. Ajout du champ **`SaleItem.detailPriceAuthorized Boolean @default(false)`** — **schéma Prisma v2.9** — détail ci-dessous |
| **2.14** | 19/11/2026 | **Rattachement de `FCT-401` à l'encaissement** | `FCT-401` (« Bouton géant "PAYER — X XXX FCFA" ouvrant la modale d'encaissement ») était listée dans le Module 4 du CDC mais **n'était rattachée à aucun livrable** de la table §16.5 : l'exigence restait **hors de tout plan de réalisation**. Elle est rattachée au livrable **3.15** (écran d'encaissement), dont elle fait partie — **aucune exigence nouvelle**, **aucun compteur** modifié, **schéma Prisma inchangé** (v2.9) |
| **2.16** | 23/11/2026 | **Remboursement d'une vente : type de mouvement et effets** | `FCT-408` exige la **réintégration du stock** d'une vente remboursée, mais l'énumération `MovementType` (§12) ne comportait **aucun** type de mouvement de **retour** : `ADJUSTMENT` est réservé à l'**inventaire physique** (motif obligatoire), `SALE_OUT` est la sortie de vente. Un remboursement n'était donc **pas traçable** en stock. Deux corrections : ajout du type **`SALE_CANCEL`** (**schéma Prisma v2.10**) et explicitation des **effets** du remboursement (solde de fidélité restitué, dette de crédit soldée, chaque mode de paiement réintégré dans son solde) — détail ci-dessous |
| **2.17** | 23/11/2026 | **Séparateur de milliers du reçu de référence** | Le format de référence du reçu (`TEMPLATE_RECU.md` et le bloc `§13.1`) portait un **espace ordinaire** comme séparateur de milliers, alors que la règle 1 de `§13.1` et `RG-029` imposent l'**espace insécable** (`U+00A0`) : le reçu produit, lui, appliquait `RG-029`. La comparaison « **identique octet pour octet** » avec le modèle était donc **impossible** sans une exception (9 positions sur 19 lignes). Le code avait  raison ; c'est le **modèle** qui était incohérent avec la règle | `RG-029` `§13.1` `FCT-407` | Le format de référence (`TEMPLATE_RECU.md` **et** le bloc `§13.1`) utilise désormais l'**espace insécable** (`U+00A0`) dans les 9 séparateurs de milliers du modèle — **documentation seule** : aucune exigence nouvelle, aucun compteur modifié, **schéma Prisma inchangé** (v2.10) | Le reçu imprimé est désormais **identique octet pour octet** au modèle, sans aucune tolérance : la règle `RG-029` et le format de référence disent enfin la même chose |
| **2.11** | 19/11/2026 | **Numérotation des tickets suspendus et date de vente** | Le numéro `REC-YYYYMMDD-XXXX` est, d'après §13, le **numéro de reçu** : un ticket **suspendu** (`FCT-307`, statut `OPEN`) n'est pas encaissé et ne peut donc pas consommer un numéro de reçu — sans quoi la séquence des reçus serait **trouée** et le ticket ne pourrait pas être vendu sous le numéro de sa suspension. De plus, `Sale.createdAt`, seule source de la date du reçu (§13), porte la date de **suspension** et non celle de la **vente**. Deux corrections : `Sale.invoiceNo` porte `SUSP-YYYYMMDD-XXXX` tant que le ticket est suspendu et `REC-YYYYMMDD-XXXX` à la validation ; ajout du champ **`Sale.soldAt DateTime?`** — **schéma Prisma v2.8** — détail ci-dessous |
| **2.15** | 23/11/2026 | **Formulation du contrôle de plafond de crédit** | `RG-015` (« encours client + **montant vente** > `creditLimit` ») ne distingue pas le **paiement fractionné** (`FCT-405`) : une vente de 10 000 FCFA payée 2 000 espèces + 8 000 crédit serait bloquée à tort, alors que l'**exposition réelle** du client n'est que de 8 000 (la part espèces n'ouvre aucune dette). `RG-015` est reformulé en « **montant crédité** », avec définition explicite de l'**encours client** (dettes non soldées `PENDING`/`PARTIAL`/`OVERDUE`) — **documentation seule**, **schéma Prisma inchangé** (v2.9), **aucun compteur** modifié |
| **2.18** | 24/11/2026 | **Solde de fidélité figé sur la vente** | Le reçu de `§13.1` imprime le **solde de fidélité du client** (« Points fidélité : +11 (Total : 47) »), mais le modèle `Sale` (§12) ne portait que le **delta** gagné par la vente : le solde ne pouvait être lu qu'**en direct** chez le client. Un reçu **réimprimé** après une autre vente du même client affichait un solde **différent** de celui du jour de la vente. Même raisonnement que **v2.10** (`SaleItem.isWholesale`) et **v2.13** (`SaleItem.detailPriceAuthorized`) : un fait constaté à la vente est **figé**, jamais **reconstitué** | `FCT-407` `FCT-702` `§13.1` `I18N-03` | Ajout du champ **`Sale.loyaltyPointsBalanceAfter Int?`** — **schéma Prisma v2.11** (migration `20261124061500_add_sale_loyalty_points_balance_after`) — **figé à la validation**, dans la **même transaction** que la vente (`RG-001`) ; le reçu lit ce solde **figé**, le solde courant ne servant qu'au carnet (`P4.1`) et au dashboard (`P4.3`) | Un reçu réimprimé est **rigoureusement identique** à celui du jour de la vente ; le total de points acquis par le client à cette date reste **vérifiable en base** |
| **2.19** | 24/11/2026 | **Remboursement : tiroir, agrégats et lot de restitution** | `FCT-408` exige le remboursement **total** d'une vente (`status = REFUNDED`), mais trois grandeurs n'étaient pas fixées : ① le **tiroir** — l'argent rendu sort du **shift courant** (la vente peut dater d'un shift **clôturé**) : un mouvement de caisse de type **`REFUND`** est ajouté à `ShiftCashMovement.type` (`"PAY_IN" | "PAY_OUT" | "REFUND"`) ; ② les **agrégats** — la vente remboursée **sort du chiffre d'affaires** (fait commercial) mais **reste dans l'agrégat de caisse** de son shift d'origine (l'argent y est entré) : `RG-022` est reformulé en `expectedCash = startingCash + ventes Cash + Pay-In − Pay-Out − remboursements Cash` ; ③ le **stock** — la réintégration doit préserver l'invariant « Σ lots = stock » : la marchandise rendue est versée dans un **lot de restitution** à **péremption fournie par l'opérateur** (précedent : le lot d'ouverture du surplus d'inventaire, `FCT-507`). Le **rattachement** de la route `/pos/refunds` est ajouté au `§16.11` (permission `checkout`). Aucun compteur modifié (133 exigences · 33 sous-lots · 16 `AC`) ; **schéma Prisma inchangé** (v2.11) — seul le **commentaire** du champ `ShiftCashMovement.type` est complété | `FCT-408` `RG-022` `RG-025` `RG-001` `SEC-01` | Un remboursement laisse la **caisse**, le **chiffre d'affaires**, le **stock**, la **fidélité** et la **dette** dans un état **vérifiable** : l'argent sorti du tiroir est tracé, le CA ne compte pas une vente remboursée, et le stock rendu est **localisé** dans un lot identifié |
| **2.20** | 24/11/2026 | **Rattachement des écrans clients et paramètres de boutique** | Le tableau de rattachement route → permission `§16.11` ne couvrait pas les écrans de la **phase 4** : le carnet clients et la **fidélité paramétrable** (`FCT-701`, `FCT-702`, `FCT-703`) n'étaient rattachés à aucune permission — ils ne pouvaient donc être ni protégés par le middleware (`FCT-105`, `FCT-116`) ni rendus retirables par l'`ADMIN` (`FCT-115`), alors que le catalogue `FCT-114` possède déjà les permissions `debts` et `settings` | `FCT-701` `FCT-702` `FCT-703` | Ajout de **2 lignes** au `§16.11` : `/customers` → **`debts`** (le carnet de dettes et la fiche client) · `/admin/settings` → **`settings`** (nom de la boutique, quartier, téléphone, valeur du point de fidélité). Le rattachement reste **structurel** : l'`ADMIN` continue d'agir sur la matrice **rôle → permission**, jamais sur le rattachement lui-même — **documentation seule**, **aucune exigence nouvelle**, **aucun compteur** modifié, **schéma Prisma inchangé** (v2.11) | Les écrans clients et paramètres sont protégés par le **middleware** et par une **vérification serveur** (défense en profondeur) ; un `MANAGER` peut se voir retirer `debts` ou `settings` **sans redéploiement** |
| **2.21** | 24/11/2026 | **Conversion de fidélité : points consommés figés à la vente** | `FCT-702` exige « une règle paramétrable (défaut : 1 000 FCFA = 1 point) ; **conversion en remise à la caisse** », mais le modèle `Sale` (§12) ne portait que les points **gagnés** (`loyaltyPointsEarned`) et le solde **figé** (`loyaltyPointsBalanceAfter`, CDC v2.18) : les points **consommés** par une conversion ne pourraient être qu'**reconstitués** (écart entre deux soldes) — exactement le défaut que la correction **v2.18** a supprimé pour le solde, et qu'une **réimpression** du reçu rendrait visible. De plus, `FCT-408` ne précise que la restitution des points **gagnés** : les points **consommés** par une vente remboursée seraient **perdus** | `FCT-702` `FCT-408` `FCT-407` `RG-001` `RG-009` `§13.1` `SEC-01` | Ajout du champ **`Sale.loyaltyPointsRedeemed Int @default(0)`** — **schéma Prisma v2.12** (migration `20261124162353_add_sale_loyalty_points_redeemed`, **appliquée**) — **figé à la validation**, dans la **même transaction** que la vente (`RG-001`) ; le **solde figé** `loyaltyPointsBalanceAfter` devient le solde **après** gain **et** débit (et n'est plus nul dès qu'une conversion a eu lieu) ; `Sale.discountAmount` **inclut** le montant de la conversion (une conversion **est** une remise) ; le reçu `§13.1` gagne une **ligne conditionnelle** « Dont fidélité : -2 points (-2 000 FCFA) », imprimée **seulement** si une conversion a eu lieu — `TEMPLATE_RECU.md` **inchangé** (son scénario ne comporte aucune conversion) et la preuve **783 octets = 783 octets** tient ; `FCT-408` restitue désormais **aussi** les points **consommés** | La conversion de fidélité est **traçable de bout en bout** : le reçu dit exactement **combien** de points ont été consommés, une réimpression est **rigoureusement identique**, et un remboursement **restitue** les points consommés comme les points gagnés |
| **2.22** | 25/11/2026 | **Remboursement de dette client : règles d'exécution, solde figé et reçu** | `FCT-704` exige des « remboursements échelonnés avec mode de paiement + reçu de remboursement » et `RG-017` autorise les remboursements **partiels**, mais ne fixe ni les **conditions** de l'opération (caisse ouverte ? quels modes ? quelle borne ? quel effet sur le **flottant** mobile et sur le **tiroir** ?), ni le **format** du reçu, ni le **sort du solde restant dû** imprimé — trois grandeurs laissées à l'implémentation, alors que l'une touche directement la **caisse** (l'argent du client entre dans un tiroir et doit être **compté** à la clôture), que la deuxième est une **pièce comptable** remise au client, et que la troisième serait **reconstituée** à l'affichage — exactement le défaut que la correction **v2.18** a supprimé pour le solde de fidélité, et qu'une **réimpression** rendrait visible | `FCT-704` `RG-017` `RG-022` `RG-025` `RG-029` `I18N-03` `CTX-04` §13.4 | **Schéma Prisma v2.14** — ajout de **deux champs** sur `DebtPayment` : **`remainingAfter Decimal @default(0) @db.Decimal(12, 2)`** (migration `20261125044151_add_debt_payment_remaining_after`, **appliquée**) : le **solde restant dû** est **figé** à l'écriture du remboursement, donc **relu en base** par le reçu — une réimpression est **rigoureusement identique** · **`userId String` + relation `user`** (migration `20261125061500_add_debt_payment_user`, **appliquée**) : le **caissier** qui a encaissé le remboursement est **figé** sur la pièce comptable, exactement comme `Sale.cashierId` pour le reçu de vente — le reçu ne lit donc **jamais** le journal d'audit (`AuditLog`), qui est le journal de **sécurité** (`SEC-01`) et non la source d'une pièce comptable · **Précisions d'exécution** dans `FCT-704` : caisse **ouverte** obligatoire (shift courant du caissier, à défaut shift ouvert de la boutique) · modes **CASH / MoMo / Orange Money** (le crédit ne rembourse pas une dette) · **référence obligatoire** pour les modes mobiles · montant **borné** par le **solde restant dû** (surpaiement refusé) · statut **`PARTIAL`** / **`PAID`** (`OVERDUE` reste **calculé**, jamais écrit) · **flottant** MoMo/OM incrémenté (`RG-025`) · espèces entrant par un mouvement `PAY_IN` au **motif** nommant client et dette — donc **compté** dans `expectedCash` (`RG-022`) **sans modification de la formule** · action d'audit **`DEBT_PAYMENT_RECORDED`** · **nouveau format de document** : §13.4 « Reçu de remboursement » (42 colonnes, en-tête/pied bilingues, montant + mode + référence + solde restant dû **figé**) — `TEMPLATE_RECU.md` (reçu de **vente**) **inchangé** · **aucun compteur modifié** (133 exigences · 36 sous-lots · 16 `AC`) | Le remboursement d'une dette est **atomique** (dette, paiement, caisse, flottant, audit) et **vérifiable** ; l'argent du client est **compté** à la clôture sans faux écart ; le client repart avec une **pièce comptable** lisible et **immuable**, dans la langue de la boutique |
| **2.23** | 25/11/2026 | **Relance WhatsApp : modèles normatifs et règles de substitution** | `FCT-705` exige une relance WhatsApp « 1 clic » avec un message pré-rempli, et `§13.2` fournit **quatre modèles** (Rappel / Urgent, FR / EN). Mais les modèles n'étaient pas **normatifs** : rien n'imposait que le message produit leur soit identique — un reformulation, un paragraphe ajouté ou une ligne omise seraient passés inaperçus, alors que le message est ce que le client **lit** ; et les **valeurs** à substituer n'étaient pas définies (`{prenom}` alors que le modèle `Customer` ne porte **que** `name` ; `{montant}` — avec ou sans la devise, alors que `FCFA` figure **déjà** dans le modèle ; `{dateEcheance}` — dans quel format, et ambigu en anglais ; `{telephone}` — que faire quand le téléphone de la boutique est le **repère masqué** du jeu de démonstration `§14.4`) | `FCT-705` `I18N-03` `RG-018` `RG-029` `I18N-04` §13.2 | **Documentation seule** : les quatre modèles de `§13.2` deviennent **normatifs** (le message composé doit leur être **identique octet pour octet**, aux seules valeurs substituées près) + une table de **substitutions** (`{prenom}` = premier mot de `Customer.name` ; `{montant}` = solde restant dû **sans** la devise, séparateur de milliers **insécable** ; `{dateEcheance}` = `JJ/MM/AAAA` en FR, `AAAA-MM-JJ` en EN — forme **non ambiguë** ; `{boutique}` = `ShopSettings.shopName` ; `{telephone}` = `ShopSettings.shopPhone` **tel que stocké**, la phrase étant **omise** si le téléphone est absent ou masqué) · **aucun compteur modifié** (133 exigences · 36 sous-lots · 16 `AC`) · **schéma Prisma inchangé** (v2.14) | Le message envoyé au client est **vérifiable** : le test le compare **octet pour octet** au modèle du CDC, extrait **à l'exécution** — une dérive de formulation ou d'omission devient un **échec de test**, et non une surprise en bout de chaîne |
| **2.24** | 25/11/2026 | **Dépenses : catégorie « Ration » manquante au §12** | `FCT-801` exige la saisie des dépenses « **loyer, ENEO, Camwater, transport, ration, salaires, divers** » — **sept** catégories — alors que le commentaire du modèle `Expense` (§12) n'en énumérait que **six** : « Loyer \| ENEO \| Camwater \| Transport \| Salaires \| Divers ». La catégorie **« Ration »** — la ration alimentaire du personnel, dépense courante d'une boutique alimentaire — manquait donc à la seule énumération du modèle : un implémenteur lisant le §12 pouvait la refuser, alors que `FCT-801` l'exige | `FCT-801` `RG-027` §12 | **Documentation seule** : l'énumération du commentaire de `Expense.category` est complétée par « Ration » et rattachée à `FCT-801` — **aucun changement de schéma** (`category` reste un `String` : la base ne porte pas une énumération fermée, ce qui préserve la compatibilité avec les dépenses déjà enregistrées) · **aucun compteur modifié** (133 exigences · 36 sous-lots · 16 `AC`) | La liste des catégories de dépense est **unique** et **exhaustive** dans le CDC : la saisie suit `FCT-801` à la lettre, et le §12 ne peut plus être lu comme une liste plus restrictive que l'exigence |
| **2.25** | 25/11/2026 | **Dépenses : contre-passation d'une écriture erronée (append-only)** | `FCT-801` exige la **saisie** des dépenses, mais ne fixe ni le sort d'une **erreur de saisie** (un montant mal tapé — 25 000 FCFA au lieu de 2 500 FCFA), ni la **traçabilité** de sa correction. Le modèle `Expense` (§12) ne prévoyait **aucun** mécanisme de correction, et le CDC ne fixait **aucune** règle d'**immuabilité** de la dépense — la même famille d'omission que celles corrigées en **v2.18** (solde de fidélité figé) et **v2.22** (solde de dette figé) : un fait constaté à la saisie est une **pièce comptable**, et une pièce comptable se **corrige par une écriture d'annulation**, jamais par une réécriture. L'alternative — **modifier** ou **supprimer** la dépense — aurait été un registre non auditable, en contradiction directe avec l'esprit de `SEC-01` (`AuditLog` append-only) appliqué à `Expense` | `FCT-801` `SEC-01` `RG-027` `RG-028` §12 | **Schéma Prisma v2.15** — ajout du modèle **`ExpenseCounterpass`** (migration `20261125201906_add_expense_counterpass`, **appliquée**) : `expenseId` (**unique** — au plus une contre-passation par dépense), `reason` (motif de l'annulation), `date`, `userId` (**auteur figé**, comme `DebtPayment.userId`) + relation `user` ; contre-relation `expenseCounterpasses` sur `User` ; contre-relation `counterpass` sur `Expense`. **Règle normative** : ① une dépense n'est **jamais** modifiée ni supprimée ; ② sa correction se fait par une **écriture d'annulation append-only** portant le **motif** ; ③ la contre-passation est **totale** (aucune contre-passation partielle) ; ④ une dépense contre-passée est **exclue** des charges (fixes, variables, autres, total), du **seuil de rentabilité** et du **bénéfice net** ; ⑤ l'écriture originale **reste visible** dans le registre, avec son statut « contre-passée », et la contre-passation y est **également affichée** ; ⑥ l'**auteur** est résolu depuis la session et l'action est **tracée** dans `AuditLog` (`EXPENSE_COUNTERPASSED`, détail en **liste blanche**). **Aucune exigence nouvelle** (`FCT-801` est *complété*, pas étendu) · **aucun compteur** modifié (133 exigences · 16 `AC`) | L'**erreur de saisie** devient **corrigeable sans détruire l'historique** : le registre des charges reste **auditable** (chaque ligne et son annulation sont visibles, horodatées, attribuées), et les agrégats du tableau de bord ne sont **jamais** faussés par une écriture annulée |
| **2.26** | 26/11/2026 | **Synchronisation des ventes hors-ligne : clé d'idempotence et règles de conflit** | `FCT-903` exige que « chaque vente offline soit horodatée et poussée au serveur au retour réseau, avec résolution de conflit **« dernier horodatage gagne »** pour le stock » — mais trois grandeurs n'étaient **fixées nulle part** : ① **l'identité** de la vente poussée (sans clé serveur, une poussée **interrompue** après l'écriture du serveur — réponse perdue — créerait un **doublon** de vente et un **double** décrément de stock) ; ② **l'instant** retenu pour arbitrer le conflit (le « dernier horodatage » : celui du poste hors-ligne ou celui du serveur ?) ; ③ le **sort** d'une ligne refusée (la vente entière est refusée, ou la vente est enregistrée **partiellement** ?). C'est la même famille d'omission que les corrections **v2.18** (solde de fidélité figé), **v2.22** (solde de dette figé) et **v2.25** (contre-passation) : un fait constaté à la vente est une pièce comptable, et il est **figé** | `FCT-903` `NFR-02` `RG-001` `RG-003` `SEC-01` §12 | **Schéma Prisma v2.16** — ajout du champ **`Sale.offlineLocalId String? @unique`** (migration `20261126094500_add_sale_offline_local_id`, **appliquée**) : clé d'**idempotence** serveur de la vente hors-ligne, **nullable** (une vente en ligne n'en porte pas) et **unique** (au plus une vente serveur par identifiant local) — le serveur **reconnaît** une vente déjà synchronisée et la **renvoie** au lieu d'en créer une seconde. **Règles normatives** (portées à `FCT-903`) : ① la **clé d'idempotence** est **figée** sur la vente serveur ; ② l'**instant de la vente** est celui de la vente **hors-ligne** (`Sale.soldAt`), et l'**horodatage serveur** de l'enregistrement (`Sale.createdAt`) est celui de la **synchronisation** — les deux faits sont distincts et **tous deux** conservés ; ③ **conflit de stock** : une ligne dont le stock a été modifié **après** l'instant de la vente hors-ligne est **refusée** — le **fait le plus récent** l'emporte, et le serveur est la source de vérité du stock (`RG-003`) ; ④ la vente est enregistrée **partiellement** : les lignes refusées sont **retirées**, l'**écart** entre le montant encaissé hors-ligne et le montant enregistré est **explicitement** rapporté (au caissier **et** tracé dans `AuditLog`, action **`OFFLINE_SALE_PARTIAL`**) — jamais de silence trompeur ; ⑤ une vente hors-ligne dont le shift a été **clos** après l'instant de la vente est **rattachée à ce shift** (la vente a eu lieu pendant l'ouverture) ; ⑥ la vente hors-ligne est **poussée dans l'ordre chronologique** des faits ; ⑦ le **prix** et la **marge** sont **recalculés par le serveur** à partir du catalogue — le poste hors-ligne n'est pas maître des prix ; ⑧ **aucune** vente hors-ligne ne crée de **dette** (le crédit est refusé hors-ligne, `RG-015` exigeant le serveur). **Aucune exigence nouvelle** · **aucun compteur** modifié (133 exigences · 16 `AC` · 37 sous-lots) | La synchronisation est **idempotente** (une coupure réseau ne double pas le chiffre d'affaires) et **honnête** (un conflit de stock est **visible**, chiffré et tracé, jamais absorbé) |
| **2.27** | 26/11/2026 | **Matrice de couverture §16.9 : cohérence des compteurs** | La recette du sous-lot `P6.1` a constaté que la **matrice de couverture des 133 exigences** (§16.9) n'était **plus cohérente** avec elle-même : la famille `FCT` y comptait **55** exigences alors que le détail par phase énumérait les **13** exigences `FCT-107`→`FCT-119` ajoutées par l'amendement **v2.6** (gestion des utilisateurs et permissions de rôle) — ces 13 identifiants n'étaient énumérés **nulle part** dans le §16.9, et la somme des totaux par famille (**120**) ne redevenait pas les **133** annoncés. Le projet dispose désormais d'un **garde-fou automatisé** (`npm run quality:coverage`) qui vérifie que le §16.9 énumère **exactement** les 133 exigences, que chacune est routée vers une preuve **existante**, et qu'aucune exigence n'est orpheline — un tel écart ne peut plus se reproduire | `§16.9` `FCT-107`…`FCT-119` `AC-14` | **Documentation seule** : famille `FCT` **55 → 68** et `P1` **6 → 19** ; total par phase `P1` **37 → 32** (la somme des phases redonne **133** : 32 + 19 + 50 + 22 + 10) ; le détail de la phase `P1` énumère désormais `FCT-107`…`FCT-119` ; **note de comptage** explicite : les **5** identifiants du lot `P1.5` (`UI-07`, `UI-08`, `UI-09`, `FCT-901`, `CTX-07`) figurent dans **deux** lignes de détail (celle de `P1` qui les livre, celle de `P5` qui les recycle) et sont donc comptés **une seule fois** · **aucun changement de schéma** · **aucun compteur global modifié** (133 exigences · 16 `AC`) · **aucune exigence modifiée** | La couverture des exigences est **vérifiable par le code** et non plus seulement par lecture : le garde-fou échoue si une exigence n'est pas routée, si une preuve citée n'existe pas, ou si le CDC et la matrice de couverture divergent |
| **2.28** | 30/11/2026 | **Traçabilité des réceptions de stock** | La liste de `SEC-01` était **fermée** et ne visait que les **sorties** et les **corrections** : annulation, remise > 10 %, ouverture du tiroir, ajustement de stock, modification de prix, remboursement. Une **réception de stock** — l'**entrée** de marchandise dans la boutique — n'y figurait **pas** : elle augmentait le stock et créait de la valeur **sans** laisser de trace dans `AuditLog`, alors que c'est l'opération la plus fréquente en boutique, **saisie à la main** (donc sensible à l'erreur), et l'inverse exact d'une sortie, qui est **intégralement** tracée. L'asymétrie était un **défaut de conception**, pas un oubli : c'est le vecteur du « **stock fantôme** » — un écart de stock constaté en fin de mois est **imputable** si l'entrée est tracée, **inimputable** sinon. `FCT-505`, de son côté, exigeait la réception (n° de lot + péremption + alerte J-30) sans rien dire de sa **traçabilité** | `SEC-01` `FCT-505` `FCT-504` `RG-004` `NFR-03` | **Documentation seule** : ① `SEC-01` est complété — la journalisation inaltérable couvre désormais aussi la « **réception de stock** (entrée de lot ou de bon de commande) » ; ② `FCT-505` reçoit une **règle normative** : toute réception est tracée dans `AuditLog` **dans la même transaction** que le mouvement de stock qu'elle produit (`RG-001`, `NFR-03`), et elle est **consultable** dans le journal d'audit (`FCT-805`) — « une réception n'est **jamais** une augmentation de stock silencieuse » — en **deux cas**, **une seule** trace par réception (jamais de doublon) : **réception manuelle de lot** → action **`STOCK_IN`**, détail en **liste blanche** (produit, n° de lot, quantité, coût unitaire, coût total, péremption, bon de commande le cas échéant, stock avant/après, motif, auteur) ; **réception d'un bon de commande** → action **`PURCHASE_ORDER_RECEIVE`**, **au niveau du bon** et non ligne par ligne ; ③ **précision de périmètre** : la **décomposition** de carton (`PACK_BREAKDOWN`) n'est **pas** une entrée de valeur — elle ne modifie pas la valeur totale du stock et reste tracée par ses mouvements — elle n'appelle donc **pas** d'entrée `STOCK_IN` · **aucun changement de schéma** (le vocabulaire des actions d'audit est ouvert, `CDC v2.12` ; `AuditLog.action` reste un `String` libre) · **aucune exigence nouvelle** (`SEC-01` et `FCT-505` sont *complétés*, pas étendus — même démarche que l'amendement **v2.25** qui a complété `FCT-801`) · **aucun compteur global modifié** (133 exigences · 16 `AC`) · **livré par le sous-lot `P7.1`** (phase 7 — « Durcissement métier & ergonomie de terrain », lot `AN-P6.2-1`) | Le **stock fantôme** devient **imputable** : chaque entrée de marchandise porte l'auteur, la quantité, le coût et le stock avant/après, **dans la même transaction** que l'écriture qu'elle justifie — un inventaire de fin de mois se **rapproche** au lieu de se constater |
| **2.29** | 12/12/2026 | **Traçabilité des décomposition de carton** | La décomposition de carton (`PACK_BREAKDOWN`) transforme un lot-parent en unités-détail — dans un autre lot, avec un autre stock — et déplace donc de la marchandise. Ses **mouvements** de stock la portaient (auteur, horodatage, motif), mais elle **n'apparaissait pas** dans le journal d'audit : c'était le **dernier écart** de l'inventaire anti-fraude, symétrique de celui que `v2.28` avait corrigé pour la **réception**. La question du gérant — « qui a décomposé quoi, quand et pourquoi ? » — restait **sans réponse** dans l'écran `/admin/audit`. `FCT-503` et `RG-002` exigeaient la décomposition et son mouvement, sans rien dire de sa **traçabilité** | `SEC-01` `FCT-503` `RG-002` `RG-001` `NFR-03` | **Documentation seule** : ① `SEC-01` est complété — la journalisation inaltérable couvre désormais aussi la « **décomposition de carton** » ; ② `FCT-503` et `RG-002` reçoivent une **règle normative** : toute décomposition est tracée dans `AuditLog` **dans la même transaction** que les mouvements `PACK_BREAKDOWN` qu'elle produit (`RG-001`, `NFR-03`), et elle est **consultable** dans le journal d'audit (`FCT-805`) — « une décomposition n'est **jamais** une transformation de stock silencieuse » ; **une seule** trace par **opération** (jamais de doublon : une décomposition manuelle de **N** cartons produit **une** entrée, `packCount = N`), détail en **liste blanche** ; ③ **précision de périmètre** : la décomposition n'est **pas** une **entrée de valeur** — la précision de `v2.28` **reste vraie**, elle n'appelle donc **pas** d'entrée `STOCK_IN`, mais elle porte **sa propre** action **`STOCK_PACK_BREAKDOWN`** ; ④ la décomposition **déclenchée par une vente** est tracée **dans la transaction de la vente**, et son détail porte le `saleId` — la vente conserve **sa** trace propre (une vente, une trace de vente, **et** sa trace de décomposition) ; ⑤ **aucun changement de schéma** (le vocabulaire des actions d'audit est ouvert, `CDC v2.12` ; `AuditLog.action` reste un `String` libre) · **aucune exigence nouvelle** (`SEC-01`, `FCT-503` et `RG-002` sont *complétés*, pas étendus — même démarche que les amendements `v2.25` et `v2.28`) · **aucun compteur global modifié** (133 exigences · 16 `AC`) · **livré par le sous-lot `P8.4`** (phase 8 — « Fiabilisation & closure », lot `AN-P6.2-1b`) | La **composition** du stock devient **imputable** comme l'est son **entrée** : chaque décomposition porte l'auteur, le motif, les lots et les stocks avant/après, **dans la même transaction** que les mouvements qu'elle produit — un écart de comptage en fin de mois est **imputable** au lieu d'être **constaté** |
| **2.30** | 18/12/2026 | **Migration de la pile imposée — `next@16.4.6` + React 19** | Le CDC imposait « Next.js 14+ » au § 4 et « Next.js 14 App Router » au § 17 — une pile **définitivement non corrigeable** : `14.2.35` est la **dernière** version `14.x` jamais publiée, et les **26** avis de la série couvrent une plage (`<= 16.3.0-preview.10`) qu'aucune `14.x` ne franchit. Le **chef de projet** a tranché le **12/12/2026** : « je choisis la migration planifiée vers une version plus stable de `next` », cible gelée **`next@16.4.6`** + **React 19**. Le relevé des points de contact réels, les **deux** arbitrages ouverts (`webpack` vs Turbopack · `middleware` vs `proxy`) et les **invariants gelés** de revalidation sont consignés dans [docs/MIGRATION_CADRAGE.md](MIGRATION_CADRAGE.md) ; le dossier de décision est [docs/MIGRATION_NEXT_16.md](MIGRATION_NEXT_16.md) | `NFR-01` `NFR-05` `SEC-01` `SEC-05` §4 §4.1 §16.1 §17 | **Documentation seule** — **aucun** changement de schéma (Prisma reste **v2.14** ; `AuditLog` reste append-only) ; **aucune** exigence nouvelle (`NFR-01`, `NFR-05`, `SEC-01`, `SEC-05` sont **invoquées**, pas modifiées) ; **aucun** compteur global modifié (**133** exigences · **16** `AC`) ; **aucun** changement de comportement métier (`RG-001` → `RG-030` intacts) ; **aucun** changement du format de reçu (§ 13.1), du seed (§ 14) ni de la matrice de couverture (§ 16.9). **Conséquences normatives consignées** : ① **API de requête asynchrones** — `params`, `searchParams`, `cookies()`, `headers()` ne sont plus accessibles **synchrone** (la compatibilité temporaire de la 15 est retirée) ; la correction est **obligatoire** à la compilation ; ② **middleware conservé, `proxy` écarté** — `next@16` **déprécie** le nom `middleware` et l'export `middleware` sans les **supprimer**, et son guide prescrit de **conserver `middleware`** pour rester en runtime **`edge`** : le projet conserve `src/middleware.ts` en **Edge**, et la **contrainte d'imports** (« ni Prisma, ni `bcryptjs`, ni la configuration Auth.js ») est **préservée** — la garantie de sécurité de `SEC-01`/`SEC-05` n'est pas affaiblie ; le renommage en `proxy` (runtime `nodejs` **non configurable**) est **écarté** et **consigné** ; ③ **dépréciations React 19** — `forwardRef` (**9** fichiers, **19** sites) et `<Context.Provider>` (**7** éléments dans **7** fichiers) restent **supportés** : leur traitement est une **dette**, pas un blocage ; le **seul** changement de **comportement** est celui de `startTransition(async …)` (**3** emplacements), dont l'indicateur d'« en cours » doit être **re-mesuré** ; ④ **Serwist — pipeline inchangé** — `@serwist/next` + `injectManifest` **au build**, `swDest: "public/sw.js"`, `swUrl: "/sw.js"` : les **8** garde-fous du § 4.1 sont **préservés** tels quels, le garde-fou n° 8 étant désormais garanti par le drapeau explicite `--webpack` ; ⑤ **`experimental.serverActions.bodySizeLimit`** (borne de traitement **256 Kio**) et **`generateBuildId`** (versionnage des caches du Service Worker, garde-fou n° 5) sont **conservés** en 16 ; ⑥ les **suppressions dures** de React 19 (`ReactDOM.render`, `propTypes`, `defaultProps`, `useRef()` sans argument, `element.ref`, `createFactory`, `useFormState`, `string refs`, `react-dom/test-utils`) sont **absentes** du code livré (**0** occurrence mesurée) | La pile imposée devient **corrigeable** et **reproductible** ; la migration est **une opération rejouable et comparable** : les invariants gelés (les **8** garde-fous, la suite, les **42** entrées de campagne re-mesurées une par une, `db:verify` **137/137** après chacune) fournissent la **base de comparaison** de la revalidation, et **aucun** comportement métier n'a bougé |
| **2.31** | 18/12/2026 | **Correction des compteurs, de la numérotation et de la feuille de route** | Le CDC portait **10** anomalies **préexistantes**, révélées par la vérification exhaustive de l'amendement `v2.30` (`P9.2`) : ① **compteurs périmés** — « Rappel des **14** critères de recette » (§ 15) et « Sign-off de la recette … **14/14** » (livrable `6.9`) alors qu'il existe **16** critères (`AC-01` → `AC-16`) ; « la matrice de couverture des **120** exigences » alors que le § 16.9 en énumère **133** ; et, dans la vue d'ensemble § 16.2, la phase 1 à **37** exigences au lieu de **32** (déjà rectifié au § 16.9 par l'amendement `v2.27`) ; ② **doublon** de ligne `AC-15` dans le tableau du § 15 ; ③ **versions de schéma périmées** — « Prisma **v2.5** » (sommaire) et « Schéma Prisma **v2.2** » (livrable `1.2`) alors que le § 12 est en **Prisma v2.14** ; ④ **feuille de route arrêtée aux phases 1 → 6** alors que le projet est en **phase 9** — les phases **7**, **8** et **9** (ouvertes sur mandat du chef de projet) étaient **absentes** du § 16 ; ⑤ **numérotation** — le § 16.11 était **placé avant** le § 16.9 et le **§ 16.10 était vacant** ; ⑥ **doublon de numérotation** dans le § 14 — `14.4` désignait **deux** contenus (matrice de permissions / fournisseurs) ; ⑦ **version de fichier** fausse dans l'annexe (`CRITERES_ACCEPTATION.md` annoncé en `v1.2`, le fichier se déclarant `v1.0`) ; ⑧ **en-tête** de l'historique des révisions à **4 colonnes** pour des lignes à **6** colonnes | `§12` `§14.4` `§16.2` `§16.9` `§16.10` `§16.11` `§4.1` `AC-15` `AC-16` | **Documentation seule** — **aucune** exigence nouvelle, modifiée ou supprimée (les **133** exigences et les **16** `AC` sont **inchangés**, aucun verdict touché) ; **aucun** changement de schéma (§ 12 intact, Prisma **v2.14**, `AuditLog` append-only) ; **aucun** renvoi cassé — `§ 16.9` (**36** renvois), `§ 16.11` (**116**), `§ 14.4` (**74**), `§ 4.1` (**93**), `§ 12` (**155**) sont **tous préservés** : **aucune section existante n'est renumérotée** (le `16.10`, vacant, est comblé ; le `14.4` est conservé pour la matrice de permissions, seul `14.10` — cité **0** fois — est ajouté) ; la numérotation du § 16 devient **strictement croissante** (`16.1` → `16.11`) et celle du § 14 **dérenkée d'un doublon** (`14.10` pour les fournisseurs) | Le CDC ne se contredit plus : ses **compteurs**, ses **versions de schéma** et sa **feuille de route** disent la même chose que le code livré et que le plan d'exécution ; les renvois internes restent **valides** |
| **2.32** | 20/12/2026 | **Modernisation du design system — surfaces hiérarchisées, élévation 3D en accent** | Le design system livré reposait sur un langage **neumorphique** daté : **6** ombres à double diffusion avec **liseré blanc interne**, **3** niveaux de surface seulement (la séparation se faisait **par l'ombre**), **aucune** échelle typographique (`font-medium` uniforme, `text-sm` et `text-xs` représentant **87 %** des **725** occurrences de taille), **171** occurrences de deux rayons seulement, **33** états interactionnels dispersionnés et **un seul** `focus-visible`, des **mouvements** sans durées nommées, et **aucun** des **5** patterns d'interface attendus sur un produit de caisse (tuile KPI, squelette, état vide illustré, toast, en-tête collant). Le reproche du chef de projet — « *les designs n'ont pas été rendus plus moderne et attrayant* » — était fondé. L'amendement **modernise le mécanisme sans dissoudre l'identité** : l'identité **claymorphic 3D** (`UI-01`, `UI-02`) et la **palette de marque** (`UI-03`) sont **conservées à l'identique** ; c'est le **mécanisme** qui change — **6** plans de surfaces et **3** rôles de bordure (la séparation passe de l'ombre à la **surface**), **3** élévations **sans** liseré interne (l'ombré 3D devient un **accent**, non la séparation), **5** rayons **par rôle**, une **échelle typographique** de **6** rôles avec `tabular-nums` **généralisés**, des **états** systématiques avec un **focus visible** à anneau **2 px** + halo **4 px**, un **mouvement** borné à **3** durées (120 / 180 / 240 ms) annulé sous `prefers-reduced-motion`, **2** densités dont la compacte (**36 px**) **exclue** des cibles tactiles, et les **5** patterns d'interface créés. Les **36** paires de contraste (**19** clair + **17** OLED) ont été **recalculées** : toutes **≥ AA**, le Mode ENEO restant un **OLED pur** (`UI-09`) | `UI-01` `UI-03` `UI-04` `UI-07` `UI-09` `NFR-07` `CTX-08` §4 §4.1 | **Documentation seule** — **aucune** exigence nouvelle, modifiée ou supprimée (les **133** exigences et les **16** `AC` sont **inchangés**) ; **aucun** changement de schéma ; **aucun** changement de comportement métier ; les contraintes **inchangées** : cibles **≥ 48 px**, contrastes **AA**, OLED **pur**, WebP/PNG, **60 FPS**, i18n FR/EN | Le POS gagne en **modernité** et en **lisibilité** sans perdre son identité : la hiérarchie des surfaces se lit sur un écran **bas de gamme** en plein soleil là où une ombre douce ne suffisait pas, et les **5** patterns d'interface manquants font enfin de la caisse un produit « de classe mondiale » |
| **2.33** | 25/12/2026 | **Gestion des caisses — postes de travail (postes mobiles)** | Le chef de projet a demandé (23/12/2026) « *oui il faut ouvrir la gestion de la caisse* » et « *les caisses peuvent être des postes mobiles* ». L'état mesuré est clair : le **modèle** `Register` existe (`§12`) et il est **déjà** branché — sélection à l'ouverture (`FCT-201`), nom dans le Rapport Z (`FCT-204`), filtre de l'historique (`FCT-205`), invariant « une caisse = un shift ouvert » (`Register.isOpen`) ; mais il n'existe **aucun** écran ni **aucune** Server Action d'administration des caisses : la seule façon d'obtenir une 2ᵉ caisse est une **insertion directe en base**, et **aucune** exigence du CDC ne demande à un administrateur de gérer plusieurs caisses. C'est donc une **fonctionnalité à créer**, non un défaut de livraison. L'amendement fixe **5** exigences (`FCT-206` → `FCT-210`) — référentiel des caisses, désactivation **jamais** suppression, refus d'ouverture sur caisse désactivée, traçabilité `AuditLog`, permission dédiée `cashRegisters` — et **1** règle normative (§ 6.4) : la caisse est un **poste de travail**, non un terminal ; la liaison est le **shift** ; le **dernier choix** est une commodité, jamais une contrainte ; le nom est **libre** et **unique** ; la caisse se **désactive** et ne se supprime **jamais** (la traçabilité comptable ne se réécrit pas) ; l'ouverture sur une caisse désactivée est refusée **côté serveur** ; un caissier ne porte qu'**un** shift ouvert ; l'invariant « une caisse = un shift ouvert » est **conservé**. **Changement de schéma limité à `Register`** : `isActive Boolean @default(true)` et `name` en `@unique` — sans ces **deux** ajustements, la désactivation et l'unicité du nom ne seraient **pas** exprimables en base (mesure : `prisma/schema.prisma`, modèle `Register`) ; **2** migrations ; Prisma **v2.14 → v2.15** ; **aucune autre table** touchée (`AuditLog` reste **append-only**, `Shift` et `Sale` inchangés). Le **seed** continue de créer **exactement 1** caisse « Caisse 1 » (`§14.2`) : aucune caisse fantôme. La permission `cashRegisters` est **dédiée** — ni `cashClose` (ouvrir **sa** caisse) ni `management` (administrer la boutique) — accordée à l'`ADMIN` **seul** par défaut (`§14.4`), applicable par le **middleware** (`/admin/registers` → `cashRegisters`, `§16.11`) et **revérifiée côté serveur** par chaque Server Action de gestion des caisses. **Documentation et code** : **0** exigence supprimée ou modifiée, **0** `AC` créé ou coché ; le compteur global passe de **133** à **138** exigences (famille `FCT` **68 → 73**). | `FCT-206` `FCT-207` `FCT-208` `FCT-209` `FCT-210` `FCT-201` `FCT-204` `FCT-205` `FCT-114` `FCT-115` `FCT-116` `SEC-01` `SEC-05` `NFR-03` `RG-014` `RG-020` `RG-029` §4 §6.4 §12 §14.4 §16.9 §16.11 | **Le référentiel des caisses devient gérable** : le gérant crée ses postes de travail (« Comptoir A », « Comptoir fruits »), les renomme, les **désactive** quand un poste ferme — sans jamais effacer son historique — et le caissier sait **en permanence** sur quel poste il encaisse |
| **2.38** | 27/12/2026 | **Exports, impressions et imports pour toutes les données de l'application** | Le chef de projet a demandé (27/12/2026) : « *pour toutes les données dont il peut être nécessaire enregistrer au format PDF, d'importer ou exporter, tu ajoutes ces fonctionnalités* ». **État mesuré** : l'application exportait déjà des **rapports** (`FCT-804` : tableau de bord, journal d'audit, Rapport Z, historique des shifts) et **rien d'autre** — ni le catalogue produit, ni les clients, ni les dépenses, ni les fournisseurs, ni les mouvements de stock, ni les bons de commande, ni les dettes, ni les comptes, ni la matrice des permissions. Surtout, les **ventes n'étaient consultables qu'**agrégées** (par shift, par jour, par client) ou via leurs **traces d'audit** : il n'existait **aucun journal des ventes** — impossible de retrouver « le ticket du 12 à 14h32 », de filtrer par mode de paiement ou d'exporter la liste des ventes. L'amendement crée **9** exigences (`FCT-120`, `FCT-311`, `FCT-312`, `FCT-510`, `FCT-511`, `FCT-604`, `FCT-707`, `FCT-806`, `FCT-807`) et fixe **5** règles normatives. **Décisions normatives** : ① **PDF = voie d'impression du navigateur** — une vue d'impression dédiée + `window.print()`, **aucune** bibliothèque PDF, **aucune** police embarquée, **aucune** dépendance (décision `D10` de l'architecte, déjà appliquée au tableau de bord) ; la feuille porte sa propre règle **noir sur blanc** (le Mode ENEO est un OLED noir : un texte clair sur papier blanc serait illisible) ; ② **CSV = un seul vocabulaire** — séparateur `;`, BOM UTF-8, CRLF, valeurs échappées (RFC 4180), montants sans décimales, nom de fichier daté et slugifié ; un fichier **exporté** est **réimportable tel quel** lorsqu'un import existe en regard ; ③ les **exports** sont **en lecture seule** — ils n'écrivent rien, donc **aucune** trace d'audit (`SEC-01`) ; ④ les **imports** se déroulent en **deux temps** — **analyse sans écriture** (rapport ligne par ligne, avec le **motif** du refus) puis **application confirmée**, en **une seule transaction** (`RG-001`), validation **celle du formulaire** existant, **une** trace `AuditLog` dans **la même transaction** (`SEC-01`) ; ⑤ **ce qui ne s'importe pas** : le **stock** (il entre par un mouvement, `FCT-504`/`FCT-505`), les **dettes** (elles naissent d'une vente ou d'un bon de commande), les **bons de commande** et les **règlements** (ce sont des flux métier tracés) ; un import ne crée **jamais** de référentiel tiers et n'annule **jamais** une pièce comptable existante. **Rattachement de route** : `/reports` → `reports` (§ 16.11) — la famille des rapports (historique des shifts, **journal des ventes**, vues d'impression) exige désormais la permission `reports` **au middleware**, et plus seulement au contrôle serveur. **Aucun changement de schéma** (`§12` intact, Prisma **v2.15**, `AuditLog` append-only) · **aucune** dépendance ajoutée · le compteur global passe de **140** à **149** exigences (famille `FCT` **75 → 84**) · **16** `AC` **inchangés**, aucun verdict touché | `FCT-120` `FCT-311` `FCT-312` `FCT-510` `FCT-511` `FCT-604` `FCT-707` `FCT-806` `FCT-807` `FCT-502` `FCT-601` `FCT-603` `FCT-701` `FCT-703` `FCT-801` `FCT-805` `FCT-804` `FCT-105` `FCT-116` `RG-001` `RG-014` `RG-030` `SEC-01` `SEC-05` `NFR-03` `I18N-03` `NFR-07` `UI-09` §12 §14 §16.9 §16.11 | **Chaque données de l'application se transporte d'un geste** : le gérant exporte son catalogue, ses clients, ses dépenses, ses achats, ses mouvements de stock, ses dettes, ses comptes ; il imprime en PDF ce qu'il remet à son comptable ou à son fournisseur ; il réimporte en un geste un catalogue ou une série de dépenses — et **aucun** de ces gestes ne peut fausser le stock, le chiffre d'affaires ni l'historique, car ils sont **lecture seule** ou **tracés** |
| **2.37** | 27/12/2026 | **Import / export CSV du catalogue produit** | Le chef de projet a demandé (27/12/2026) : « *faire en sorte qu'on puisse importer ou exporter les données des produits au format CSV* ». L'application disposait déjà d'un **vocabulaire CSV** et d'exports de **rapports** (`FCT-804` : rapport Admin, journal d'audit) — `src/lib/audit-csv.ts` (`;` comme séparateur, BOM UTF-8, CRLF, échappement RFC 4180, montants sans décimales) et un téléchargement côté client — mais le **catalogue produit** lui-même n'avait **ni** export **ni** import : le gérant saisissait ses références **une par une** (`FCT-502`), ce qui devient long dès quelques dizaines de produits. C'est donc une **fonctionnalité à créer**, non un défaut de livraison. L'amendement fixe **2** exigences (`FCT-508`, `FCT-509`) et **1** règle normative de **cohérence** : le **stock** n'est **jamais** importé — il entre par un **mouvement** (`FCT-504`, `FCT-505`), jamais par un champ de catalogue (`FCT-502`) ; la colonne de stock d'un fichier exporté est donc **ignorée** à l'import, et le rapport le dit. **Règles normatives** : ① l'export porte des **colonnes stables et ordonnées** — un fichier exporté est **réimportable tel quel** ; ② l'import est un **upsert par code-barres** (création ou mise à jour) et la validation est **celle du formulaire produit** (`FCT-502`) — **aucun** chemin plus laxiste ; ③ l'import se déroule en **deux temps** : **analyse sans écriture** (rapport ligne par ligne, avec le **motif** du refus) puis **application confirmée**, en **une seule transaction** (`RG-001`, `NFR-03`) — les lignes refusées ne sont **pas** écrites ; ④ l'import écrit **une** trace `AuditLog` dans **la même transaction** que les écritures produit (`SEC-01`), détail en **liste blanche** ; ⑤ les **actions sensibles** (création, mise à jour, suppression, **import**) exigent la permission **`stock`**, revérifiée **côté serveur** (`FCT-105`, `FCT-116`, `SEC-05`) ; ⑥ les valeurs sont **échappées** (`escapeCsvValue`) et **jamais** interprétées comme du code — un CSV est un **flux de données**, pas un support d'injection. **Aucun changement de schéma** (`§12` intact, Prisma **v2.15**, `AuditLog` append-only) · **aucun** changement du CRUD produit (`FCT-502`) ni des mouvements de stock · le compteur global passe de **138** à **140** exigences (famille `FCT` **73 → 75**, phase `P2` **19 → 21**) · **16** `AC` **inchangés**, aucun verdict touché | `FCT-508` `FCT-509` `FCT-502` `FCT-504` `FCT-505` `FCT-804` `RG-001` `RG-014` `SEC-01` `SEC-05` `NFR-03` `I18N-03` `UI-07` §12 §14 §16.9 | **Le catalogue d'une boutique se transporte d'un geste** : le gérant exporte son catalogue, le corrige dans Excel (ou le transmet à son fournisseur) et le réimporte — sans jamais saisir ses produits un par un ; et l'import **ne peut pas** fausser le stock, puisqu'il ne l'écrit pas |
| **2.36** | 27/12/2026 | **Le seed n'amorce aucun produit — le catalogue est saisi par le gérant** | Le chef de projet a demandé (27/12/2026) : « *je veux que tu amorces la base de données en supprimant tous les produits de la BD car l'admin les ajoutera* ». Le § 14 prescrivait un jeu de démonstration de **20 produits** et **7 lots** : le seed amorçait donc de la **marchandise fictive** dans une base destinée à la production — la même objection qui avait fait retirer les **clients**, les **fournisseurs** et leurs dettes (amendement `v2.35`). Le seed n'amorce désormais **aucun produit** et **aucun lot** : l'amorçage installe l'**état de production** de la boutique (5 catégories, 3 comptes, 21 permissions, 1 caisse, les réglages, 3 charges) et le **catalogue est saisi par le gérant** dans l'application (écran `/inventory`, `FCT-502`). Les **20 produits** et les **7 lots** ne sont pas perdus : ils sont le **référentiel de la recette** (scénario du reçu de référence `TEMPLATE_RECU.md`, § 14.8) et sont **isolés** dans un module pur (`prisma/data/demo-catalogue.ts`), **chargé à la demande** (`npm run db:seed:demo`) et **purgé** ensuite (`npm run db:purge-demo`). Le contrôle `db:verify` vérifie désormais l'**état de production** (**86** contrôles, dont « *aucun produit amorcé* ») ; les contrôles propres au catalogue de démonstration sont dans `npm run db:verify:demo` (**20** contrôles). Le nombre de contrôles `db:verify` **change** (138 → 86) : c'est le seul compteur du projet qui bouge avec le contenu du seed. Les paragraphes `§14.1` (principe 1), `§14.5`, `§14.8` et `§14.9` sont amendés — **aucune** section n'est supprimée ni renumérotée, **aucun** renvoi interne n'est cassé | `§14.1` `§14.5` `§14.8` `§14.9` `FCT-502` `FCT-505` `RG-002` `RG-005` `RG-006` `RG-007` | **Documentation seule** — **aucune** exigence nouvelle, modifiée ou supprimée (**138** exigences, **16** `AC` **inchangés**, aucun verdict touché) ; **aucun** changement de schéma (`§12` intact, Prisma **v2.15**, `AuditLog` append-only) ; **aucune** section existante n'est renumérotée ; le **scénario de recette** (`§14.8`) reste jouable — il **charge** le catalogue de démonstration avant de jouer |
| **2.35** | 26/12/2026 | **Seed d'amorçage allégé — ni tiers, ni comptes superflus** | Le chef de projet a demandé (26/12/2026) de retirer du **seed d'amorçage** les données **fournisseurs** et **clients** : le jeu de démonstration amorçait **4** fournisseurs (avec leur **solde d'ouverture** porté par une `SupplierDebt` sans bon de commande) et **6** clients (avec **4** dettes) — des **données financières fictives** dans une base destinée à la production. Le seed n'amorce désormais **aucun tiers** : ni fournisseur, ni client, ni dette client, ni dette fournisseur — les produits restent **sans fournisseur** (`Product.supplierId` nul par construction) ; le catalogue, les lots, les dépenses, la caisse et la matrice de permissions sont **inchangés**. Le même jour, le chef de projet a demandé de réduire le jeu de comptes à **un compte par rôle** (`ADMIN` · `MANAGER` · `CASHIER`) : le **4ᵉ** compte amorce (un second `CASHIER`, de langue **EN**) est retiré — le seed amorce dèsormais **3** utilisateurs au lieu de **4** ; la **bascule FR/EN** reste vérifiable par le **sélecteur de langue permanent** de l'interface (`CTX-07`, `I18N-01`), qui ne dépend d'aucun compte de démonstration. Les paragraphes contractuels qui décrivaient le jeu retiré sont amendés (`§14.1` principes 4 et 7 · `§14.2` · `§14.6` · `§14.8` · `§14.9` · `§14.10`), ainsi que la checklist du point de validation `P1` (`§16`) — **aucune** section n'est supprimée ni renumérotée, **aucun** renvoi interne n'est cassé. Le contrôle `db:verify` passe de **138** à **101** contrôles : les contrôles **de données** (4 fournisseurs · 6 clients · 4 dettes · grand livre réconcilié par fournisseur nommé · 4 utilisateurs nommés) deviennent des contrôles **d'invariant structurel** (agrégat `Supplier.unpaidBalance` réconcilié avec le grand livre pour **tout** fournisseur présent · aucune dette client orpheline · aucune dette fournisseur orpheline · statut d'une dette client cohérent avec son règlement · dettes clients et dettes fournisseurs disjointes) — **aucun** invariant métier n'est perdu ; le second caissier de la preuve de bascule (`FCT-103`) devient une **fixture** créée et supprimée par le test lui-même | `§14.1` `§14.2` `§14.6` `§14.8` `§14.9` `§14.10` `§16` `FCT-101` `FCT-106` `FCT-107` `FCT-601` `FCT-603` `FCT-701` `FCT-704` `FCT-705` `RG-018` `RG-030` `I18N-03` `CTX-07` | **Documentation seule** — **aucune** exigence nouvelle, modifiée ou supprimée (**138** exigences · **16** `AC` **inchangés**, aucun verdict touché) ; **aucun** changement de schéma (`§12` intact, Prisma **v2.15**, `AuditLog` append-only) ; **aucune** section existante n'est renumérotée ; les paragraphes `§14.6` / `§14.10` **subsistent** (leur contenu change, leur numéro ne bouge pas) ; le **scénario de recette** (`§14.8`) reste jouable : il crée le client dont il a besoin avant de jouer le scénario ; le **schéma** est inchangé (seul le **commentaire** de `SupplierDebt.purchaseOrderId` est recalé : la dette d'ouverture est portée par la **création du fournisseur**, pas par le seed) |
| **2.34** | 26/12/2026 | **Déploiement en ligne (Vercel) — le build génère le client Prisma** | Le premier déploiement sur Vercel a mis en évidence **deux** faits durcis par le code et le CDC : ① le **build** doit porter la génération du client Prisma **avant** la compilation — l'hébergeur **met `node_modules` en cache**, la génération automatique de `@prisma/client` n'est donc **pas** rejouée, et Prisma **refuse** de s'initialiser (*« Prisma has detected that this project was built on Vercel… »*) ; ② le script `build` du projet est désormais `prisma generate && next build --webpack` — le drapeau `--webpack` **exigé** par le garde-fou §4.1 n° 8 est **conservé**, la génération du client Prisma **précède** la compilation, et le Service Worker reste produit par le pipeline webpack (et non par Turbopack). Le script `dev` est **inchangé** (`next dev --webpack`) : le cycle de développement local ne régénère pas le client à chaque démarrage. Le dépôt porte en outre un champ `allowScripts` (`package.json`) qui **approuve explicitement** les scripts d'installation des paquets concernés (`@prisma/engines`, `@prisma/client`, `prisma`, `esbuild`, `@swc/core`, `@parcel/watcher`) : les gestionnaires de paquets récents **n'exécutent plus** un script d'installation sans approbation explicite. | `NFR-01` `NFR-05` `SEC-05` §4 §4.1 | **Documentation seule** : le **garde-fou** §4.1 n° 8 reste intégralement satisfait (le drapeau `--webpack` est porté explicitement, Turbopack reste interdit) ; **aucune** exigence créée, supprimée ou modifiée ; **aucun** compteur modifié (**138** exigences · **16** `AC`) ; **aucun** changement de schéma (Prisma reste **v2.15**) ; le CDC reste la source de vérité de la construction du Service Worker, qui ne change pas. La ligne de history du § 4.1 n° 8 est mise à jour pour citer le **script réel** du projet, et la preuve `src/lib/__tests__/service-worker-guardrails.test.ts` (cas « n° 8 ») passe d'une **égalité de chaîne** à une **vérification sémantique** (`toContain("next build --webpack")` + interdiction de `turbo`), renforcée par un cas « n° 8bis » qui exige que la génération du client Prisma **précède** la compilation. Le déploiement en ligne est désormais **reproductible** : le build produit le client Prisma, le Service Worker et le bundle applicatif sur **tout** hébergeur, sans réglage propre à un hébergeur. |

### 🔧 Corrections appliquées en v2.1

| # | Défaut constaté en v2.0 | Correctif v2.1 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Le **bloc de code Prisma n'était jamais refermé** (le document s'arrêtait net sur le modèle `AuditLog`) | Fence fermante ajoutée | Tout le contenu inséré après était rendu en code brut |
| 2 | **Enums sur une seule ligne** (`enum Role { ADMIN MANAGER CASHIER }`) → **syntaxe Prisma invalide**, le schéma ne pouvait pas être validé ni migré | Enums réécrits sur plusieurs lignes | Débloque la Phase 1 |
| 3 | Montants en `Float` (arrondis binaires) | `Decimal @db.Decimal(12, 2)` pour tous les montants ; `Float` **conservé pour les quantités** (`RG-014`) | Élimine les écarts de caisse dus à l'arrondi |
| 4 | `Product.childProductId` sans clé étrangère | Relation auto-référencée `Product.childProduct` ↔ `Product.parentPacks` | Intégrité référentielle de la décomposition carton→détail (`RG-002`) |
| 5 | `StockMovement` sans lien vers la vente | `StockMovement.saleId` + contre-relation `Sale.stockMovements` | Traçabilité vente → mouvement de stock (`RG-001`) |
| 6 | `PurchaseOrderItem.productId` sans relation | Relation `Product` ajoutée | Intégrité des lignes de commande d'achat (`FCT-602`) |
| 7 | `AuditLog` mutabilité non documentée | Modèle documenté **append-only** (`SEC-01`) | Clarification de la contrainte anti-fraude |
| 8 | Sections 13 à 17 annoncées mais absentes | Rédaction complète | Le CDC peut enfin servir de feuille de route exécutable |

### 🔧 Corrections appliquées en v2.2

| # | Défaut constaté en v2.1 | Correctif v2.2 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `RG-026` définissait la marge **nette** sans déduction des remises : la marge du dashboard (1 650 FCFA) ne se réconciliait pas avec l'encaissement (11 500 − 10 250 = 1 250 FCFA) | `RG-026` complété (marge brute / marge nette, remise de ticket répartie au prorata des lignes) et `RG-028` aligné ; `AC-12` attend **1 250 FCFA** | Marge nette = total encaissé − coût de revient |
| 2 | `§13.1` règle 8 exigeait `nameFr`/`nameEn` sur le **produit**, champs absents du modèle `Product` | Règle 8 alignée sur le schéma : le nom est rendu **tel que stocké** (`Product.name`) ; `nameFr`/`nameEn` restent propres aux **catégories** (`I18N-04`) | Règle conforme au schéma |
| 3 | Le reçu annonçait 32 colonnes / 32 tirets alors que `TEMPLATE_RECU.md` faisait 40 à 42 caractères (alignement droit 40/41/42) | Format de référence fixé à **42 colonnes / 42 tirets** (58 mm, police condensée) ; séparateurs et bord droit corrigés dans les **deux** fichiers | Reçu imprimable sans retour à la ligne |
| 4 | `§12` était annoncé « complet » mais ne portait aucun support des **flottants MoMo/OM** (`RG-025`, `FCT-403`), des **paramètres boutique** (`§1.3`) ni de la **règle de fidélité** (`FCT-702`) | Ajout de `Shift.momoFloat` / `Shift.orangeFloat` et du modèle `ShopSettings` | Exigences enfin adossées à la base |
| 5 | `StockMovement.userId` et `ShiftCashMovement` (absent) n'avaient **aucune clé étrangère** vers `User`, alors que `NFR-06` exige la trace utilisateur | Relations `User` ⇄ `StockMovement` / `ShiftCashMovement` créées (`onDelete: SetNull`) | Auditabilité des mouvements de stock et de caisse |
| 6 | Les **lots de réception** n'étaient rattachés à aucun bon de commande (`FCT-602`) | `ProductBatch.purchaseOrderId` + contre-relation `PurchaseOrder.batches` | Traçabilité lot ⇄ commande d'achat |
| 7 | Le reçu affiche un delta de fidélité (`+11`) **non stocké** (seul le solde client l'était) | `Sale.loyaltyPointsEarned` ajouté | Delta de fidélité rejouable et auditable |
| 8 | `Sale.taxAmount` existait sans **aucune exigence de taxe** dans le CDC | Champ supprimé du schéma | Zéro champ mort |
| 9 | Les tableaux `AC` annonçaient « 7 domaines » mais listaient **9 libellés** de domaine distincts | Colonne `Domaine` harmonisée sur les **7 sections de checklist** (A → G) dans le CDC et dans `CRITERES_ACCEPTATION.md` | Correspondance exacte §15 ⇄ checklist |
| 10 | `AC-05` exigeait un client `creditLimit 50 000 / encours 40 000` **absent du seed** ; le lot `LOT-NIDO-001` (24 u.) contredisait `currentStock = 0` | Scénario `AC-05` recalé sur `Ibrahim Sali` (25 000 / 22 000) ; lot J-30 porté par `Carton Nido` (12 / 12) + invariant `Σ lots = currentStock` | Recette exécutable sur le jeu de données du seed |

### 🔧 Corrections appliquées en v2.3

| # | Défaut constaté en v2.2 | Correctif v2.3 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | La stack imposée reposait sur `next-pwa` : projet **abandonné** (dernière version 5.6.0, février 2021, conçu pour Next 12), incompatible Turbopack, et surtout **cah-cache agressivement le HTML/RSC** — sur un POS, un shell périmé = logique de prix, de remise et de stock **périmée** | Remplacement par **`Serwist`** (`@serwist/next`, stratégie `injectManifest`) et ajout de la section **`§4.1` — 8 garde-fous Service Worker** (précache limité au shell, `NetworkFirst` + repli `/pos`, `NetworkOnly` sur les écritures, données métier hors SW, cache versionné par `buildId`, WebP en `CacheFirst` borné, manifest Android OLED, build webpack) | Supprime le risque de caisse sur shell périmé et rend la PWA maintenable |
| 2 | Les renvois de version divergeaient après les corrections v2.2 | Version du CDC portée à **v2.3** ; renvois actualisés dans `MASTER_PROMPT.md`, `CRITERES_ACCEPTATION.md` et l'annexe. Le **schéma Prisma reste en v2.2** (aucun changement de modèle) | Traçabilité documentaire |
| 3 | `UI-01` imposait « **WebP uniquement** » sans périmètre → ambiguïté bloquante en Phase 1 : les **icônes d'installation PWA** doivent être en **PNG** (iconset `maskable` Android), les visuels 3D in-app restant en WebP | Périmètre explicitement fixé dans `UI-01`, `FCT-901`, `§4` et `§4.1` (garde-fou 7) : **WebP = visuels 3D in-app uniquement**, **PNG = icônes PWA + splash** | Plus de contradiction à l'implémentation |

### 🔧 Corrections appliquées en v2.4

| # | Défaut constaté en v2.3 | Correctif v2.4 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `FCT-102` (connexion **Admin** par email + mot de passe) et `NFR-04` (« PIN **et mots de passe** hashés (bcrypt) ») imposent **deux** types d'identifiants distincts, mais le modèle `User` (§12) n'exposait qu'**un seul** champ de hachage, `pinCode` (commenté « Hash bcrypt »). Or la gate P1 exige la connexion **PIN** pour les **4 utilisateurs du seed**, dont l'`ADMIN` : il était impossible de stocker les deux hachages dans un champ unique sans casser `FCT-101`/`FCT-106` **ou** `FCT-102` | Ajout du champ **`passwordHash String?`** (**nullable**) au modèle `User` de `§12` : `pinCode` reste le hachage **bcrypt du PIN** (4-6 chiffres, `FCT-101`/`FCT-106`), `passwordHash` ne contient que le hachage **bcrypt du mot de passe**, réservé aux rôles `ADMIN` et `MANAGER`. Aucun autre modèle n'est modifié ; le **schéma Prisma est porté en v2.3**. Le seed `§14.2` documente un mot de passe de démonstration pour l'`ADMIN` | `FCT-102` et `NFR-04` deviennent **implémentables sans compromis** sur `FCT-101`/`FCT-106` ; champ nullable → aucun impact sur les 4 utilisateurs du seed ; la connexion PIN de l'ADMIN est préservée |

### 🔧 Corrections appliquées en v2.5

| # | Défaut constaté en v2.4 | Correctif v2.5 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Le **Module 1** est intitulé « Authentification & **Utilisateurs** » mais ne couvrait que l'**authentification** (`FCT-101`→`FCT-106`) : aucune exigence ne portait sur la **gestion des comptes** (création, modification, désactivation, réinitialisation du PIN et du mot de passe), alors que le seed `§14.2` amorce 4 comptes, que `FCT-104` définit 3 rôles et que `NFR-04` impose le hachage des deux types d'identifiants | Ajout de **7 exigences `FCT-107`→`FCT-113`** dans le Module 1 (« Gestion des utilisateurs / employés »), du **sous-lot `P1.6`** dans le plan `§16`, et du critère de recette **`AC-15`** dans `CRITERES_ACCEPTATION.md`. **Aucun changement de schéma** : `User` (§12, v2.3) suffit | Le Module 1 devient cohérent avec son intitulé ; les 4 comptes du seed deviennent **gérables** en production (création, rôle, désactivation, PIN, mot de passe) au lieu d'être figés |
| 2 | La **gate P1** (phase 1) ne prévoyait aucune preuve sur la gestion des comptes | Ajout à la gate P1 : « CRUD utilisateurs + réinitialisation PIN / mot de passe **tracés** dans `AuditLog` » (`FCT-107`→`FCT-113`, `SEC-01`) | La phase 1 est vérifiable de bout en bout |

### 🔧 Corrections appliquées en v2.6

| # | Défaut constaté en v2.5 | Correctif v2.6 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Les droits des 3 rôles étaient **figés dans le code** (`FCT-104` : 3 rôles, `FCT-105` : routes par rôle) : il était impossible d'**ajouter** ou de **retirer** un droit à un rôle sans modifier le code et redéployer — le gerant d'une boutique doit pouvoir adapter les droits de son personnel | Ajout de **6 exigences `FCT-114`→`FCT-119`** (« Permissions de rôle configurables ») : catalogue de permissions nommées, **matrice rôle → permission stockée en base et modifiable par l'`ADMIN`**, application effective via la session JWT (middleware + logique serveur), **garde-fou d'auto-protection**, traçabilité `AuditLog`, interface `/admin/roles`. `FCT-104`/`FCT-105` deviennent la **matrice par défaut** (matrice de référence `§14.4`), désormais **modifiable** | Les droits deviennent **paramétrables en production**, sans redéploiement ; la matrice par défaut reste conforme au CDC |
| 2 | Aucun support en base pour les droits | Nouveau modèle **`RolePermission`** (clé composite `[role, capability]`, champ `granted`) — **schéma Prisma porté en v2.4**. Le **catalogue** des permissions reste dans le **code** (typé, non dérivable) ; la base ne porte que les **octrois** | Pas de dérive entre le code et la base ; le catalogue reste vérifiable par le compilateur |
| 3 | Le livrable 1.10 situait le Service Worker dans `app/sw.ts` (racine). Or `next` — quelle que soit sa version — recherche `./app` **avant** `./src/app` : un dossier `app/` à la racine — même ne contenant que le SW — **prend la place de `src/app/`** et supprime **toutes** les routes App Router (constaté empiriquement lors de `P1.5` : le build ne listait plus que la 404 du Pages Router) | Le Service Worker est implanté dans **`src/app/sw.ts`** (avec `src/app/serwist.ts` + `src/app/serwist.json` pour la configuration) ; le dossier racine `app/` est **interdit** dans ce projet | Correction appliquée avant livraison ; la PWA est installée **sans** sacrifier les routes App Router |

### 🔧 Corrections appliquées en v2.7

| # | Défaut constaté en v2.6 | Correctif v2.7 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Le schéma `§12` ne prévoyait **aucun** modèle de dette **fournisseur** : `Debt` et `DebtPayment` sont **clients** (`customerId`, `saleId`), et le seul champ fournisseur est `Supplier.unpaidBalance`. Or `FCT-603` exige un **solde par fournisseur**, des **paiements échelonnés** et un **total global** au dashboard, et `RG-030` exige que ces dettes soient **suivies et distinguées** des dettes clients. L'asymétrie est une **omission** (§12 ne donnait de support tableur qu'aux dettes clients) | Ajout de **2 modèles**, strictement symétriques de `Debt`/`DebtPayment` : **`SupplierDebt`** (`supplierId`, `purchaseOrderId?` unique, `label`, `totalAmount`, `paidAmount`, `status`) et **`SupplierDebtPayment`** (`debtId`, `amount`, `method` ∈ `PaymentMethod`, `reference?`). `Supplier.unpaidBalance` est **conservé** (champ `§12`, amorcé par le seed `§14`) et devient l'**agrégat** de la dette du fournisseur ; les **soldes d'ouverture** du seed deviennent une `SupplierDebt` sans bon de commande (`label` = « Solde d'ouverture »). Le **schéma Prisma est porté en v2.5**. Le journal `AuditLog` **cesse** d'être le support métier des paiements : il ne conserve que la **trace** d'action (`SEC-01`, append-only) | `FCT-603` devient adossée à un **grand livre** interrogeable et exportable (analytics `P4.4`), symétrique des dettes clients ; le journal d'audit `FCT-805` n'est plus pollué par des enregistrements métier ; l'agrégat `Supplier.unpaidBalance` devient **vérifiable** par réconciliation contre le grand livre |
| 2 | `PaymentMethod` (`CASH`, `MOMO`, `ORANGE_MONEY`, `CREDIT`, `SPLIT`) était défini pour les **encaissements de vente** et les **paiements de dettes clients** | **Aucun changement d'enum** : `PaymentMethod` est **réutilisé** pour les paiements fournisseurs (`CASH`, `MOMO`, `ORANGE_MONEY`). `CREDIT` (le fournisseur accorde un délai) et `SPLIT` (paiement fractionné d'une vente) **n'ont pas de sens** pour un règlement fournisseur : ils sont **refusés** par la logique serveur, pas exposés | Aucun énumérateur mort ni redondant ; les modes de règlement sont **bornés** au métier |
| 3 | `PurchaseOrder` ne portait **aucune référence** : le numéro du bon était **dérivé** à la volée du rang du bon parmi ceux de son jour d'affaires. Or ce rang **dépend du contexte** : deux bons créés dans la même milliseconde (identifiants inversés) peuvent **changer de rang** après coup. La référence **figée** dans une dette (à la réception) ne correspond alors plus à celle **recalculée** à l'affichage — une ** incohérence visible** constatée en recette, et un risque de collision de référence | Ajout du champ **`PurchaseOrder.reference String @unique`** : la référence (`CMD-AAAAMMJJ-NNN`, ex. `CMD-20261119-001`) est **écrite une fois** à la création, **gelée**, et **unique garantie par la base** (index unique). Elle devient la source de vérité unique : le libellé de la `SupplierDebt` rattachée au bon reprend **exactement** cette valeur | La référence d'un bon ne peut **plus** changer ; le grand livre et l'affichage ne peuvent plus diverger ; l'unicité n'est plus une propriété **calculée** mais une **contrainte de base** ; la double implémentation (calcul à l'écriture / index à la lecture) disparaît au profit d'**une seule** lecture |

---

## 📖 SOMMAIRE

1. Contexte & Vision du projet
2. Glossaire métier (anti-incompréhension)
3. Périmètre du projet (Inclus / Exclus)
4. Stack technique obligatoire
5. Contraintes contextuelles Cameroun
6. Règles de gestion numérotées (RG)
7. Exigences fonctionnelles numérotées (FCT) — 9 modules
8. Exigences non-fonctionnelles (NFR)
9. Exigences UI/UX & 3D (UI)
10. Exigences multilingues (I18N)
11. Exigences de sécurité & anti-fraude (SEC)
12. Schéma de base de données complet (Prisma v2.15)
13. Modèles de documents (reçu, relance WhatsApp, rapport Z)
14. Données d'amorçage (Seed)
15. Critères d'acceptation & recette → `CRITERES_ACCEPTATION.md`
16. Feuille de route de développement (PHASES 1 → 9)
17. Master Prompt d'exécution → `MASTER_PROMPT.md`

---

## 1️⃣ CONTEXTE & VISION DU PROJET

### 1.1. Contexte
Une **boutique d'alimentation de quartier au Cameroun** vendant des produits de première nécessité (riz, huile, lait, Maggi, pain, poulet, boissons, produits ménagers…). Le commerçant fait face à des réalités de terrain que les logiciels occidentaux (Loyverse, Square) ne gèrent pas : **coupures ENEO**, **crédit de quartier (carnet de dettes)**, **paiements Mobile Money**, **vente au détail à partir de cartons**, **bilinguisme FR/EN**.

### 1.2. Vision
> **« Kwamé POS »** = une application PWA de classe mondiale, équivalente à **Loyverse POS** en fonctionnalités, mais **conçue pour le Cameroun**, fonctionnant **100 % hors-ligne**, avec une **interface tactile 3D Claymorphic** ultra-ergonomique.

### 1.3. Nom du projet
- **Nom** : Kwamé POS Super-App
- **Symbolique** : Kwame Nkrumah (autonomie africaine) + Kwame = « né un samedi », jour du grand marché en Afrique de l'Ouest.
- **Avantages** : Bilingue naturel (même prononciation FR/EN), court, mémorisable, pan-africain.
- **Paramétrabilité** : Le nom de la boutique reste modifiable dans les paramètres de l'application.

### 1.4. Objectifs mesurables
| Objectif | Indicateur |
| :--- | :--- |
| Zéro perte de vente par coupure réseau/ENEO | Vente possible 100 % offline |
| Zéro rupture invisible | Alertes stock avant rupture |
| Maîtrise du crédit de quartier | 100 % des dettes tracées + relances WhatsApp |
| Connaissance de la rentabilité | Marge nette réelle calculée à chaque vente |
| Protection anti-fraude | 100 % des annulations/remises auditées |

---

## 2️⃣ GLOSSAIRE MÉTIER (ANTI-INCOMPRÉHENSION)

> ⚠️ **En cas de doute sur un terme, ce glossaire fait foi.**

| Terme | Définition précise |
| :--- | :--- |
| **Ticket ouvert / suspendu** | Vente enregistrée temporairement (nommée) puis reprise plus tard. Équivalent Loyverse « Open Tickets ». |
| **Shift** | Session de caisse d'un caissier, de l'ouverture (fond de caisse) à la fermeture (comptage). |
| **Blind Close** | Fermeture de caisse « à l'aveugle » : le caissier saisit le montant compté **sans voir** le montant théorique attendu. |
| **Rapport Z** | Rapport de fin de shift : ventes, encaissements, écarts de caisse. |
| **Fond de caisse** | Montant en espèces présent au démarrage du shift pour rendre la monnaie. |
| **Pay-In / Pay-Out** | Entrée / sortie exceptionnelle d'espèces en cours de shift (avec motif obligatoire). |
| **Pack Breakdown** | Conversion automatique d'un carton en unités détail (ex : 1 carton Nido = 24 boîtes). |
| **FEFO** | *First Expired, First Out* : les lots les plus proches de la péremption sont vendus en priorité. |
| **Float MoMo** | Solde disponible sur le compte Mobile Money — **séparé** de la caisse espèces. |
| **Split Payment** | Paiement fractionné d'une même vente sur plusieurs modes (ex : 2 000 Cash + 3 000 MoMo). |
| **Prix de gros** | Tarif réduit appliqué automatiquement au-delà d'une quantité seuil. |
| **Seuil d'alerte** | Niveau de stock déclenchant la notification « à réapprovisionner ». |
| **Plafond de crédit** | Montant maximal de dette autorisé par client. |
| **Carnet de dettes** | Registre des crédits clients avec échéances et remboursements échelonnés. |
| **Mode ENEO Outage** | Mode sombre OLED haute visibilité pour économiser la batterie lors des coupures. |
| **Claymorphism** | Style graphique 3D doux, arrondi, aux couleurs pastel (type « pâte à modeler »). |

---

## 3️⃣ PÉRIMÈTRE DU PROJET

### ✅ 3.1. INCLUS (Version 1)
- Caisse POS complète (style Loyverse) : ventes, tickets ouverts, remises, remboursements.
- Gestion des shifts avec fermeture à l'aveugle et rapport Z.
- **Gestion du référentiel des caisses** (postes de travail, y compris **mobiles**) : création, renommage, **désactivation** (jamais suppression), réactivation, traçabilité `AuditLog`, permission dédiée `cashRegisters` — écran `/admin/registers` (`FCT-206` → `FCT-210`, CDC v2.33).
- Stock : multi-unités, décomposition carton→détail, lots & péremption (FEFO), alertes.
- Prix gros/détail automatique.
- Clients : fidélité, carnet de dettes, relances WhatsApp.
- Fournisseurs : commandes d'achat + dettes fournisseurs.
- Paiements : Cash, MTN MoMo, Orange Money, Crédit, Split.
- Dépenses opérationnelles (Loyer, ENEO, Camwater, Transport…).
- Analytics : marge nette réelle, seuil de rentabilité, rapports.
- PWA installable + 100 % offline avec synchronisation.
- Bilinguisme FR/EN + interface tactile 3D responsive.
- Impression thermique ESC/POS + scan code-barres par caméra.
- Journal d'audit anti-fraude.

### ❌ 3.2. EXCLUS (Version 1 — réservé pour évolutions futures)
- Vérification automatique des paiements MoMo/OM via API officielle (la référence est saisie manuellement en v1).
- Multi-boutiques / réseau de franchises.
- Comptabilité générale complète (bilan, compte de résultat OHADA).
- Application mobile native (la PWA couvre ce besoin en v1).
- E-commerce / vente en ligne avec livraison.
- Gestion de la paie des employés.

---

## 4️⃣ STACK TECHNIQUE OBLIGATOIRE

| Couche | Technologie | Justification |
| :--- | :--- | :--- |
| Framework | **Next.js 16.4.6** (App Router, Server Actions) + **React 19** | Full-stack, performant, PWA-ready — cible de sécurité figée (la série `14.x` ne reçoit plus de correctif) ; les conséquences de la pile sont consignées en `v2.30` |
| Langage | **TypeScript strict** | Zéro erreur de typage, code maintenable |
| UI | **Tailwind CSS + Shadcn UI + Lucide Icons** | Design system cohérent et responsive |
| Animations | **Framer Motion** | Transitions fluides 60 FPS |
| Assets visuels | **Illustrations 3D Claymorphic (WebP)** | Légères, modernes, adaptées mobiles d'entrée de gamme — **hors icônes d'installation PWA**, qui restent en PNG (`UI-01`) |
| i18n | **next-intl** | FR/EN natif |
| BDD serveur | **PostgreSQL + Prisma ORM** | Transactions ACID (indispensable pour le stock) |
| BDD locale | **Dexie.js** (IndexedDB) | Mode offline |
| PWA | **Serwist** (`@serwist/next`, Service Worker `injectManifest`) | Installable + hors-ligne — **précache maîtrisé** du shell applicatif |
| Scan | **@zxing/library** | Code-barres via caméra (évite l'achat d'une douchette) |
| Impression | **Web Bluetooth / WebUSB ESC/POS** | Imprimantes thermiques 58/80 mm |
| Audio/Haptique | **Web Audio API + navigator.vibrate** | Retours sensoriels |
| Auth | **NextAuth.js** + PIN hashé | Connexion rapide multi-caissiers |
| Devise | Helper `formatFCFA()` | Format `15 000 FCFA`, sans décimales |

### 4.1. Garde-fous Service Worker (spécificités POS)

> ⚠️ **Pourquoi `next-pwa` a été abandonné** : dernière version **5.6.0 (février 2021)**, conçue
> pour Next 12, non compatible Turbopack, et surtout **cah-cache agressivement le HTML/RSC**. Sur
> un POS, un shell périmé signifie une **logique de prix, de remise et de stock périmée** — c'est
> un risque de caisse, pas un détail technique. Il est remplacé par **`Serwist`** (`@serwist/next`),
> successeur maintenu de l'intégration Workbox/Next.js, stratégie **`injectManifest`** : le
> développeur **contrôle précisément** ce qui est précaché.

| # | Garde-fou | Raison |
| :--- | :--- | :--- |
| 1 | **Précache limité au shell** (`/pos`, layout, chunks) — aucun HTML de page métier | Un shell périmé = logique de caisse périmée |
| 2 | **Navigation** en `NetworkFirst` avec timeout 3 s, puis repli sur le shell `/pos` en cache | Coupure ENEO : l'écran de caisse reste accessible (`CTX-01`) |
| 3 | **Écritures (Server Actions, POST) en `NetworkOnly`** — jamais de cache, jamais de réessai automatique | Pas de double encaissement ; idempotence assurée par `Sale.invoiceNo` unique (`RG-001`) |
| 4 | **Données métier hors Service Worker** (Dexie.js / IndexedDB) | Le SW ne sert que la coquille ; la file de synchronisation reste maître des données (`FCT-903`) |
| 5 | **Cache versionné par `buildId`** + purge des anciens caches au démarrage | Un POS installé ne conserve pas un bundle périmé |
| 6 | **Images 3D WebP** : `CacheFirst`, `maxEntries` ≈ 60, expiration 30 j — **jamais** précachées | Des centaines d'images WebP satureraient le stockage mobile |
| 7 | **Manifest Android** : `start_url: "/pos"`, `display: "standalone"`, `theme_color` / `background_color` `#09090B`, icônes **PNG** 192/512 + `maskable` (le WebP est réservé aux visuels 3D in-app, `UI-01`) | Installabilité + thème OLED du Mode ENEO Outage (`UI-09`, `CTX-01`) |
| 8 | **Build webpack** (pas de Turbopack) pour la génération du Service Worker — le build de production porte **explicitement** le drapeau `--webpack` (`prisma generate && next build --webpack` : la génération du client Prisma **précède** la compilation, contrainte de l'hébergeur qui **met `node_modules` en cache** et ne rejoue donc pas la génération automatique ; sur `next@16`, Turbopack est le moteur par défaut) | `injectManifest` s'exécute au moment du build ; le drapeau `--webpack` est **la** garantie que le Service Worker est bien produit par le pipeline webpack, et non par une route handler Turbopack (`CDC v2.30`) |

### 4.2. Conséquences normatives de la pile imposée (`CDC v2.30`)

> Ces quatre règles **précisent** le comportement de la pile imposée du § 4 et du
> § 4.1. Elles ne portent **aucun identifiant d'exigence** (`RG-`, `FCT-`, `NFR-`,
> `UI-`, `I18N-`, `SEC-`, `CTX-`) : le compteur global reste à **149** exigences et
> **16** `AC` — **aucune** exigence n'est créée, étendue ou reformulée.

**Règle 1 — API de requête asynchrones.** L'accès aux données de requête (`params`,
`searchParams`, `cookies()`, `headers()`) est **asynchrone**. Toute page, Server
Action ou route handler lit ces API par `await`. La compatibilité synchrone de la
version 15 est **retirée** : l'accès synchrone est un **défaut de compilation**,
jamais un comportement toléré.

**Règle 2 — `middleware` conservé, `proxy` écarté.** La protection des routes est
assurée par `src/middleware.ts`, exécuté en runtime **`edge`**. Le graphe d'imports
du middleware **ne doit** contenir **ni Prisma, ni `bcryptjs`, ni la configuration
Auth.js** — garantie de surface de `SEC-01` et `SEC-05`. `next@16` **déprécie** le
nom `middleware` (renommé `proxy`) sans le **supprimer**, et son guide prescrit de
**conserver `middleware`** pour rester en runtime `edge` : le projet conserve
`src/middleware.ts` en **Edge**, et la **contrainte d'imports** est **préservée**.
Le passage en `proxy` (runtime `nodejs`, **non configurable**, **sans** runtime
`edge`) est **écarté** tant que le fournisseur ne publie pas d'instructions de
runtime `edge` pour `proxy`. Ce choix est **consigné**, pas subi.

**Règle 3 — dépréciations React 19.** `forwardRef` (**9** fichiers, **19** sites) et
`<Context.Provider>` (**7** éléments dans **7** fichiers) restent **supportés** en
React 19 : leur remplacement par la syntaxe moderne (`ref` en prop ordinaire,
`<Context value={…}>`) est une **dette de code**, à traiter hors fenêtre de
migration. Le **seul** changement de comportement à surveiller est celui de
`startTransition(async …)` (**3** emplacements) : en React 19 la transition **reste
en attente** jusqu'à la résolution de la promesse — l'indicateur d'« en cours »
**doit** être re-mesuré, et son comportement **documenté**.

**Règle 4 — Serwist : pipeline inchangé.** Le pipeline PWA est **inchangé** —
`@serwist/next`, stratégie `injectManifest` **au build**, `swDest: "public/sw.js"`,
`swUrl: "/sw.js"`, précache limité au shell. Le build de production porte
**explicitement** le drapeau `--webpack` : c'est **la** garantie que le Service
Worker est produit par le pipeline webpack et non par une route handler Turbopack.
Le chemin Turbopack — qui déplacerait le Service Worker en route handler,
supprimerait `swDest` et changerait l'URL du Service Worker — est **écarté** pour
cette fenêtre de migration.

### 4.3. Design system — « claymorphic modernisé » (`CDC v2.32`)

> L'identité visuelle du produit reste **claymorphic 3D** (`UI-01`, `UI-02`) et la palette
> de marque reste **inchangée** (`UI-03` : Vert Émeraude `#059669`, Ambre `#F59E0B`, Noir OLED
> `#09090B`). Ce qui change est le **mécanisme** de séparation des surfaces, refinés en
> **plan de surfaces** et en **bordures** — l'ombré 3D devient un **accent**, il ne porte plus
> la séparation. Les **36** paires de contraste du design system (19 clair + 17 OLED) ont été
> **recalculées** : toutes restent **≥ AA** (`NFR-07`), et le Mode ENEO reste un **OLED pur**
> (`UI-09`, `CTX-01`).

**Règle normative — design system.** Le design system livré expose **les huit** mécanismes
ci-dessous ; ils sont **opposables** (garde-fou `quality:a11y`) :

1. **Plans de surfaces** — **six** rôles nommés : `bg` · `surface-1` · `surface-2` ·
   `surface-sunken` · `surface-raised` · `overlay`. La **séparation** des surfaces est portée
   par le **plan** (et par une **bordure** de 1 px), **pas** par l'ombre seule.
2. **Bordures** — **trois** rôles : `border-subtle` · `border-default` · `border-strong`.
3. **Élévation** — **trois** niveaux (`elev-1` · `elev-2` · `elev-3`), **sans liseré interne** ;
   l'ombre 3D reste un **accent** de profondeur, compatible avec l'identité `UI-01`.
4. **Typographie** — **six** rôles : `display` 30/36 · `title` 20/28 · `heading` 16/24 ·
   `body` 15/22 · `label` 13/18 · `caption` 12/16, avec `tracking` ; les **montants** sont
   **tabulaires** **partout** (`UI-04`), et non par le seul composant de montant.
5. **Rayons** — **cinq** valeurs **par rôle** : contrôle 12 px · champ 10 px · carte 16 px ·
   dialogue 20 px · pilule 9999 px ; un rayon unique n'est **pas** admis sur tous les rôles.
6. **États** — `hover` · `active` · `focus-visible` · `disabled` sont **systématiques** sur
   **toute** surface interactive ; le **focus visible** est un anneau de **2 px** doublé d'un
   halo de **4 px**.
7. **Mouvement** — **trois** durées nommées (**120 / 180 / 240 ms**) et **une** courbe ; sous
   `prefers-reduced-motion`, la durée est **nulle**. Les transitions portent sur les
   **couleurs** et les **bordures** ; le survol **ne déplace** pas l'élément.
8. **Densité** — **deux** densités : `comfortable` (**48 px**) et `compact` (**36 px**) ; la
   densité **compacte** est **exclue** de toute cible tactile — les cibles restent **≥ 48 px**
   en hauteur **comme** en largeur (`UI-07`, `NFR-07`).

**Patterns d'interface.** Cinq patterns sont **exigés** des écrans métier, faute de quoi le
produit reste un formulaire : **tuile KPI** (indicateur + sparkline) · **squelette** de
chargement · **état vide illustré** · **toast** (succès, erreur, information) · **en-tête de
tableau collant**. Les illustrations d'**état vide** sont rendues en **SVG inline** : le format
**WebP** reste réservé aux **visuels 3D in-app** (`UI-01`).

**Ce que cette règle ne change pas.** Le Mode ENEO reste un **OLED pur** et distinct
(`UI-09`, `CTX-01`) : un mode sombre d'usage ne s'y substitue pas. Les **icônes
d'installation** restent en **PNG** (`UI-01`). La **palette de marque** reste celle de `UI-03`.
Les **cibles tactiles** restent **≥ 48 px** (`UI-07`, `NFR-07`) et les **contrastes** restent
**≥ AA** (`NFR-07`). Aucune exigence n'est créée, modifiée ou supprimée par cette règle.

---

## 5️⃣ CONTRAINTES CONTEXTUELLES CAMEROUN (CTX)

| ID | Contrainte | Réponse du système |
| :--- | :--- | :--- |
| **CTX-01** | Coupures électriques ENEO fréquentes | Mode offline 100 % + Mode sombre « ENEO Outage » économisant la batterie |
| **CTX-02** | Décongélation des produits frais lors des coupures | Mouvement de stock dédié `LOSS_DAMAGED` intégré au calcul de rentabilité |
| **CTX-03** | Internet instable | Synchronisation automatique dès retour réseau, sans perte de données |
| **CTX-04** | Crédit de quartier culturel (« note pour moi ») | Carnet de dettes avec plafonds + relances WhatsApp |
| **CTX-05** | Paiements mobiles dominants | MTN MoMo + Orange Money natifs, avec référence de transaction |
| **CTX-06** | Vente au détail depuis des cartons | Décomposition automatique Pack → Unité |
| **CTX-07** | Bilinguisme officiel | Interface et reçus en FR et EN |
| **CTX-08** | Smartphones d'entrée de gamme | Assets 3D légers (WebP), pas de moteur 3D temps réel, 60 FPS garanti |
| **CTX-09** | Clients demandant le « prix de gros » | Double tarification automatique par seuil de quantité |
| **CTX-10** | Risque de vol interne (caissiers) | Blind Close + AuditLog + PIN Manager pour actions sensibles |

---

## 6️⃣ RÈGLES DE GESTION (RG) — LE CŒUR MÉTIER

> ⚠️ **Ces règles sont non négociables. Toute dérogation constatée = bug à corriger.**

### 6.1. Règles de stock
- **RG-001** : Toute vente validée décrémente le stock de manière **transactionnelle** (vente + stock + mouvement = tout ou rien).
- **RG-002** : Si un produit détail est en rupture **mais** qu'un carton parent est disponible → décomposition automatique : `-1 carton`, `+packSize unités`, mouvement `PACK_BREAKDOWN` enregistré, puis la vente se poursuit normalement. **Règle normative (`CDC v2.29`)** : toute décomposition est tracée dans `AuditLog` — action **`STOCK_PACK_BREAKDOWN`** — **dans la même transaction** que les mouvements `PACK_BREAKDOWN` qu'elle produit (`RG-001`, `NFR-03`), **une seule** trace par **opération** (jamais de doublon), détail en **liste blanche**, et **consultation** dans le journal d'audit (`FCT-805`) ; la décomposition **déclenchée par une vente** est tracée **dans la transaction de la vente** et porte le `saleId`.
- **RG-003** : Stock `≤ seuil d'alerte` → badge 🟡 « Stock limite ». Stock `= 0` → badge 🔴 « Rupture » et le produit est visuellement grisé en caisse (mais reste visible).
- **RG-004** : Sorties par type `LOSS_EXPIRED`, `LOSS_DAMAGED`, `LOSS_STOLEN` exigent un **motif obligatoire** et valorisent la perte au **prix d'achat**.
- **RG-005** : À la réception d'une commande fournisseur, chaque lot périssable reçoit un **n° de lot + date de péremption**.
- **RG-006** : Les ventes de produits périssables consomment les lots en **FEFO** (premier périmé, premier sorti).
- **RG-007** : Alerte automatique **30 jours avant péremption** + suggestion de remise pour écouler le lot.

### 6.2. Règles de prix & vente
- **RG-008** : Si `quantité ≥ wholesaleMinQty` → le **prix de gros** s'applique automatiquement à la ligne, avec indicateur visuel « Prix gros appliqué ». Le caissier peut revenir au prix détail uniquement avec **validation PIN Manager**.
- **RG-009** : Une remise > 10 % d'une ligne ou du ticket exige une **validation PIN Manager** et génère un `AuditLog`.
- **RG-010** : Annulation d'un article déjà saisi ou d'une vente validée → **PIN Manager obligatoire** + `AuditLog` avec motif.
- **RG-011** : Toute vente doit avoir au moins un article et un paiement complet avant d'être marquée `PAID`.
- **RG-012** : La monnaie à rendre (`changeGiven = amountTendered - totalAmount`) est calculée et affichée **avant** validation.
- **RG-013** : Un ticket suspendu conserve tous ses articles, remises et client associé. Sa reprise restaure l'état exact.
- **RG-014** : Les quantités décimales sont autorisées (ex : `1.5 kg`, `0.5 L`).

### 6.3. Règles de crédit client
- **RG-015** : Vente à crédit **bloquée** si `encours client + montant crédité > creditLimit`. Message explicite affiché au caissier. En cas de paiement fractionné (`FCT-405`), le contrôle porte sur la **seule part créditée** du plan : la part encaissée en espèces ou en Mobile Money n'ouvre aucune dette et ne consomme donc aucun plafond. `encours client` = somme des `totalAmount - paidAmount` des dettes **non soldées** (`PENDING`, `PARTIAL`, `OVERDUE`).
- **RG-016** : Toute vente à crédit exige un **client identifié** (pas de crédit anonyme) et une **date d'échéance**.
- **RG-017** : Les remboursements sont **partiels autorisés**. `statut = PARTIAL` tant que `paidAmount < totalAmount`.
- **RG-018** : Dette non soldée après échéance → `OVERDUE` 🔴. > 30 jours → urgente, remontée en tête de liste.
- **RG-019** : Le total des dettes clients apparaît dans le tableau de bord et **n'est jamais comptabilisé** dans la trésorerie disponible.

### 6.4. Règles de caisse (Shifts)
- **RG-020** : Aucune vente possible sans shift ouvert. L'ouverture exige la saisie du **fond de caisse**.
- **RG-021** : **Blind Close** : à la fermeture, le caissier saisit le montant compté **sans voir** `expectedCash`. L'écart n'est visible que par l'Admin dans le rapport Z.
- **RG-022** : `expectedCash = startingCash + ventes Cash + Pay-In − Pay-Out − remboursements Cash` (les remboursements sortent du tiroir du shift **courant** — CDC v2.19).
- **RG-023** : Tout écart (`actualCash ≠ expectedCash`) exige une **note explicative obligatoire** et alerte l'Admin.
- **RG-024** : Tout Pay-Out exige un motif (ration, transport, glace…) et est déduit de la trésorerie du shift, **pas** des dépenses comptables (double comptage interdit).
- **RG-025** : Les espèces boutique et le **Float MoMo/OM** sont suivis dans des **soldes séparés** — jamais fusionnés.

> **Règle — gestion des caisses (CDC v2.33).** Une **caisse** est un **poste de travail** de la boutique, et non un terminal :
> elle **n'est liée à aucun appareil ni à aucune session**, et la liaison entre une caisse et un caissier est **portée par le shift**
> (caisse × caissier × période). Le choix de la caisse à l'ouverture est **explicite** ; le **dernier choix** peut être
> **mémorisé** comme **commodité**, mais il ne **contraint jamais** l'ouverture. Un caissier ne porte qu'**un** shift ouvert :
> « basculer de caisse » consiste à **clôturer** le shift courant, puis à en ouvrir un autre. Le **nom** d'une caisse est **libre**
> et **unique** dans la boutique. Une caisse est **désactivée**, jamais **supprimée** : la désactivation préserve la traçabilité
> comptable (historique des shifts, Rapport Z) et la réactivation est toujours possible. L'ouverture d'un shift sur une caisse
> **désactivée** est **refusée côté serveur** (`FCT-208`), dans la transaction d'ouverture, après relecture de l'état de la
> caisse en base. L'invariant « une caisse = **un** shift ouvert » (`Register.isOpen`) est **conservé**. La **clôture à
> l'aveugle** porte sur le **tiroir** : un shift laissé ouvert par un autre caissier reste **clôturable**. Toute création,
> renommage, désactivation ou réactivation de caisse exige la permission **`cashRegisters`** (`FCT-210`), est **revérifiée
> côté serveur** à chaque écriture (`FCT-116`, `SEC-05`) et est **tracée** dans `AuditLog` (`FCT-209`, `SEC-01`).

### 6.5. Règles financières & rentabilité
- **RG-026** : La **marge brute** se calcule au niveau de chaque ligne vendue : `(unitPrice − unitCost) × quantity`. Le `unitCost` est **figé au moment de la vente**. La **remise de ticket** (`Sale.discountAmount`) est répartie **au prorata** des montants de ligne ; la **marge nette** vaut alors `Σ (unitPrice × quantity) − remises − Σ (unitCost × quantity)`, soit **total encaissé − coût de revient**. Sans ce prorata, la marge du dashboard ne serait pas réconciliable avec le total encaissé.
- **RG-027** : Le seuil de rentabilité mensuel = `charges fixes / taux de marge brute`. Affiché en temps réel.
- **RG-028** : Les pertes (péremption, casse, ENEO, vol) sont déduites de la **marge nette** (marge brute − remises) dans le calcul du **bénéfice net**.
- **RG-029** : Tous les montants sont affichés en **FCFA**, sans décimales, avec séparateur de milliers (espace) : `15 000 FCFA`.
- **RG-030** : Les dettes fournisseurs (stock reçu non payé) sont suivies et distinguées des dettes clients.

---

## 7️⃣ EXIGENCES FONCTIONNELLES (FCT) — 9 MODULES

### 🧩 MODULE 1 — Authentification & Utilisateurs
- **FCT-101** : Connexion caissier par **PIN 4-6 chiffres** sur pavé numérique tactile géant.
- **FCT-102** : Connexion Admin par email + mot de passe.
- **FCT-103** : **Bascule rapide** de caissier en ≤ 2 secondes sans fermer la session caisse.
- **FCT-104** : 3 rôles : `ADMIN` (tout), `MANAGER` (validations + rapports), `CASHIER` (caisse + dettes).
- **FCT-105** : Routes protégées par middleware : `/pos`, `/debts` (tous) ; `/admin/*`, `/analytics`, `/inventory`, `/suppliers` (Admin/Manager).
- **FCT-106** : Le PIN est stocké **hashé** (bcrypt), jamais en clair.
- **FCT-107** : **Gestion des utilisateurs / employés** : création, modification et **désactivation** des comptes, réservées à l'`ADMIN` — champs : nom, e-mail (unique), téléphone, rôle (`ADMIN` / `MANAGER` / `CASHIER`), langue (`FR` / `EN`), statut actif/inactif. Aucun identifiant n'est renvoyé en clair après enregistrement.
- **FCT-108** : Attribution et **réinitialisation du PIN** (4 à 6 chiffres) par l'`ADMIN` : le PIN est stocké **hashé** (bcrypt) et n'est **jamais** affiché ni journalisé.
- **FCT-109** : Attribution et **réinitialisation du mot de passe** (≥ 8 caractères) pour les rôles `ADMIN` et `MANAGER` : hachage bcrypt, **jamais** de mot de passe en clair ni en réponse.
- **FCT-110** : Un compte **désactivé** ne peut **plus** s'authentifier (ni par PIN, ni par e-mail) et ses sessions en cours deviennent **invalides**.
- **FCT-111** : Toute action sensible de gestion d'un compte (création, modification de rôle ou de langue, désactivation, réinitialisation de PIN ou de mot de passe) est **tracée** dans `AuditLog`, **append-only** (`SEC-01`).
- **FCT-112** : **Garde-fous d'auto-protection** : l'`ADMIN` ne peut ni désactiver son propre compte, ni retirer le rôle `ADMIN` au **dernier** administrateur actif ; le `MANAGER` dispose d'un accès **en lecture seule** à la liste des utilisateurs.
- **FCT-113** : Une modification de rôle ou de langue prend effet à la **prochaine connexion** de l'utilisateur (la session JWT porte le rôle au moment de son émission).
- **FCT-114** : **Catalogue de permissions** : l'application définit un **catalogue de permissions nommées et typées** — des droits **métier**, jamais des routes : `checkout`, `debts`, `stock`, `purchases`, `discounts`, `cashClose`, `reports`, `management`, `users`, `settings`. Le rattachement **route → permission requise** est **structurel** (§16.11) et n'est pas modifiable par l'utilisateur.
- **FCT-115** : **Matrice rôle → permission configurable** : les permissions accordées à `ADMIN`, `MANAGER` et `CASHIER` sont **stockées en base** et peuvent être **ajoutées ou retirées** par l'`ADMIN` (`FCT-119`). La matrice **par défaut** est celle de `FCT-104`/`FCT-105` (matrice de référence `§14.4`) et reste modifiable.
- **FCT-116** : **Application effective** : les permissions accordées au rôle sont **inscrites dans la session JWT** au moment de la connexion et **appliquées** par le **middleware** (route → permission requise) **et** par la **logique serveur** (opérations sensibles). Un changement de matrice prend effet à la **prochaine connexion** (cohérent avec `FCT-113`).
- **FCT-117** : **Garde-fou d'auto-protection** : la matrice ne peut pas être modifiée de telle sorte qu'aucun `ADMIN` actif ne conserve **à la fois** les permissions `management` **et** `users` — l'application deviendrait ingérable (plus personne ne pourrait administrer les comptes). Refus explicite, **tracé**.
- **FCT-118** : **Traçabilité** : chaque octroi ou retrait de permission est **tracé** dans `AuditLog` (action `ROLE_PERMISSION_UPDATE` : rôle, permission, nouvel état), journal **append-only** (`SEC-01`).
- **FCT-119** : **Interface** : écran **`/admin/roles`** — matrice `rôle × permissions` avec cases à cocher, cibles tactiles ≥ 48 px, libellés **traduits** (`I18N-01`). Accessible à l'`ADMIN` porteur de la permission `users` ; sinon **403**.
- **FCT-120** : **Export et impression des comptes et de la matrice des permissions** : export **CSV** des comptes (nom, e-mail, téléphone, rôle, langue, statut — **jamais** de PIN ni de secret, `NFR-04`) et de la matrice (une ligne par case, état nommé) ; vue d'impression dédiée pour chacun. **Règle normative (`CDC v2.38`)** : ces exports sont **en lecture seule** — ils n'écrivent rien, donc **aucune** trace d'audit (`SEC-01`), et ils ne modifient **jamais** la matrice (`FCT-115`).

### 🧩 MODULE 2 — Shifts & Caisse
- **FCT-201** : Écran d'ouverture : fond de caisse obligatoire (pavé tactile + coupures rapides).
- **FCT-202** : Boutons **Pay-In / Pay-Out** en cours de shift (montant + motif obligatoire).
- **FCT-203** : Fermeture à l'aveugle conforme à `RG-021`/`RG-023`.
- **FCT-204** : Génération du **Rapport Z** : CA du shift, ventes par mode de paiement, fond initial, attendu, compté, écart, liste des Pay-In/Out. Exportable/imprimable.
- **FCT-205** : Historique des shifts consultable par l'Admin.
- **FCT-206** : **Gestion du référentiel des caisses** : l'`ADMIN` porteur de la permission `cashRegisters` dispose d'un écran **`/admin/registers`** qui liste les caisses de la boutique (nom, état actif/désactivé, shift ouvert, nombre de shifts, CA encaissé, dernier fond déclaré) et permet d'**en créer** une nouvelle par un **nom libre** — « Comptoir A », « Comptoir fruits » — **non vide** et **unique** dans la boutique ; un nom déjà pris, ou vide, est **refusé** avec un message explicite. La caisse créée est **fermée** (`isOpen = false`) et n'ouvre aucun shift.
- **FCT-207** : **Désactivation, jamais suppression** : une caisse qui porte au moins un **shift** (ouvert ou clos) ou au moins une **vente** ne peut **jamais** être supprimée : elle est **désactivée**. Une caisse désactivée **reste visible** dans l'historique des shifts et dans le Rapport Z — la traçabilité comptable ne se réécrit pas — mais **disparaît** du sélecteur de caisse de l'écran d'ouverture. Une caisse désactivée peut être **réactivée** ; la réactivation est **tracée** comme la désactivation. Aucune caisse n'est supprimée par l'application.
- **FCT-208** : **Refus d'ouverture sur une caisse désactivée** : l'ouverture d'un shift sur une caisse désactivée est **refusée côté serveur**, avec un **code d'erreur explicite** ; le refus est appliqué **dans la transaction d'ouverture**, après relecture de l'état de la caisse en base, et ne dépend d'aucun état d'interface.
- **FCT-209** : **Traçabilité de la gestion des caisses** : chaque **création**, **renommage**, **désactivation** et **réactivation** de caisse est **tracée** dans `AuditLog` — journal **append-only** (`SEC-01`) — actions `REGISTER_CREATED`, `REGISTER_RENAMED`, `REGISTER_DEACTIVATED`, `REGISTER_REACTIVATED`, détail en **liste blanche** (identifiant de la caisse, nom, ancien nom le cas échéant, motif de désactivation, auteur). Les traces sont **consultables** dans le journal d'audit (`FCT-805`).
- **FCT-210** : **Permission dédiée `cashRegisters`** : la gestion des caisses exige la permission **`cashRegisters`** — distincte de `cashClose` (ouvrir sa **propre** caisse) et de `management` (administrer la boutique). La matrice de référence `§14.4` l'accorde à l'`ADMIN` **seul** par défaut ; l'`ADMIN` peut l'**accorder** ou la **retirer** à tout rôle depuis `/admin/roles` (`FCT-115`). Elle est appliquée par le **middleware** (routage `/admin/registers` → `cashRegisters`, `§16.11`) **et** revérifiée **côté serveur** par chaque Server Action de gestion des caisses (`FCT-116`, `SEC-05`).

### 🧩 MODULE 3 — Terminal POS (Cœur de l'application)
- **FCT-301** : Layout adaptatif : Desktop/Tablette = grille produits (65 %) + panier fixe (35 %) ; Mobile = grille plein écran + **panier en Bottom Sheet** coulissant avec badge du total.
- **FCT-302** : Grille produits avec **visuels 3D Claymorphic**, filtres par catégories colorées 3D, recherche instantanée (nom + code-barres).
- **FCT-303** : Scan code-barres via **caméra** (`@zxing/library`) + compatibilité douchette USB (émulation clavier). Bip sonore + vibration à chaque scan réussi.
- **FCT-304** : Clic produit → ajout au panier (+ vibration 50 ms + bip). Produit déjà présent → incrémentation.
- **FCT-305** : Clic sur une ligne du panier → popover : modifier quantité (décimales OK), remise ligne (FCFA ou %), note libre.
- **FCT-306** : Sur mobile : **Swipe gauche = supprimer**, **Swipe droit = remise rapide** (−5 %, −10 %).
- **FCT-307** : **Tickets ouverts** : bouton « Suspendre » (nommage obligatoire) + bouton « Tickets (N) » listant, reprenant, fusionnant ou supprimant les tickets en attente.
- **FCT-308** : Remise globale ticket (FCFA ou %) selon `RG-009`.
- **FCT-309** : Application automatique du **prix de gros** selon `RG-008` avec badge visuel.
- **FCT-310** : Association optionnelle d'un client (recherche par nom/téléphone) → affichage de ses points fidélité et de son encours.
- **FCT-311** : **Impression (PDF) de l'historique des shifts** : vue d'impression dédiée portant caisse, caissier, ouverture, clôture, nombre de ventes, chiffre d'affaires encaissé et écart de caisse — **la voie d'impression du navigateur** (`CDC v2.38`), le **CSV** existant restant inchangé.
- **FCT-312** : **Journal des ventes** : écran **`/reports/sales`** listant les ventes **une par une** (n° de reçu, date, caisse, caissier, client, montant, mode de paiement, statut), **filtrable** (période, caisse, caissier, mode de paiement, client, statut) et **paginé**, avec l'état des filtres **dans l'URL** ; **export CSV** du journal filtré complet ; **vue d'impression** dédiée ; fiche détaillée d'une vente (lignes, encaissements, remises, totaux). **Règle normative (`CDC v2.38`)** : consultation **en lecture seule** — elle n'écrit rien, ne produit **aucune** trace d'audit, et un remboursement ne se fait que par `/pos/refunds`.

### 🧩 MODULE 4 — Encaissement (Checkout)
- **FCT-401** : Bouton géant « PAYER — X XXX FCFA » ouvrant la modale d'encaissement.
- **FCT-402** : **Cash** : boutons coupures camerounaises `500 / 1 000 / 2 000 / 5 000 / 10 000 FCFA` + saisie libre + calcul monnaie en temps réel (`RG-012`).
- **FCT-403** : **MTN MoMo / Orange Money** : champ référence de transaction + mise à jour du Float MoMo/OM (`RG-025`).
- **FCT-404** : **Crédit** : sélection client obligatoire + contrôle plafond (`RG-015`, sur le montant crédité) + date d'échéance.
- **FCT-405** : **Split Payment** : addition de plusieurs modes avec contrôle que la somme = total exact.
- **FCT-406** : Validation → son « Cha-Ching » + animation 3D de succès (pièce/confettis) + génération du reçu.
- **FCT-407** : Reçu : impression **ESC/POS** (thermique 58/80 mm Bluetooth/USB) **et** partage **WhatsApp** en 1 clic.
- **FCT-408** : Remboursement **total** d'une vente (`status = REFUNDED`) avec PIN Manager (portée `REFUND`) + **réintégration du stock** (mouvement `SALE_CANCEL`) + `AuditLog`. Le remboursement restitue les **points de fidélité** gagnés par la vente **ainsi que les points consommés** par une conversion de fidélité (`Sale.loyaltyPointsRedeemed`, CDC v2.21), **solde la dette de crédit** ouverte par la vente, et réintègre **chaque mode de paiement** dans son solde (espèces du tiroir, `Shift.momoFloat`, `Shift.orangeFloat`). Le **remboursement partiel** d'une dette client relève de `RG-017` et du carnet de dettes (`FCT-704`).
  - **Précisions d'exécution (CDC v2.19)** : le remboursement exige un **shift ouvert** (l'argent sort d'un tiroir identifié) et s'écrit dans **un seul mouvement de caisse** de type `REFUND` sur le shift **courant** ; la vente remboursée **sort du chiffre d'affaires** (agrégat commercial) mais **reste dans l'agrégat de caisse** de son shift d'origine (l'argent y est entré, il en ressort au remboursement) ; la réintégration en stock crée un **lot de restitution** à péremption fournie par l'opérateur, afin que l'invariant « Σ lots = stock » reste vérifiable. Le remboursement restitue les **points de fidélité** gagnés par la vente, **solde la dette de crédit** ouverte par la vente, et réintègre **chaque mode de paiement** dans son solde (espèces du tiroir, `Shift.momoFloat`, `Shift.orangeFloat`). Le **remboursement partiel** d'une dette client relève de `RG-017` et du carnet de dettes (`FCT-704`).

### 🧩 MODULE 5 — Inventaire & Stock
- **FCT-501** : Liste produits : recherche, filtre catégorie, filtre « stock faible », tri par rentabilité. Badges 🟢/🟡/🔴 selon `RG-003`.
- **FCT-502** : CRUD produit complet : nom, code-barres, catégorie, unité, prix achat/vente/gros + seuil gros, seuil d'alerte, image 3D, produit parent/enfant + `packSize`.
- **FCT-503** : Config **Pack → Détail** : liaison parent/enfant (ex : Carton Nido ↔ Boîte Nido, `packSize=24`). **Règle normative (`CDC v2.29`)** : toute décomposition de carton est tracée dans `AuditLog` **dans la même transaction** que les mouvements `PACK_BREAKDOWN` qu'elle produit (`RG-001`, `NFR-03`) — « une décomposition n'est **jamais** une transformation de stock silencieuse » ; **une seule** trace par **opération**, détail en **liste blanche**, **consultable** dans le journal d'audit (`FCT-805`).
- **FCT-504** : Ajustements de stock typés avec motif obligatoire (`RG-004`).
- **FCT-505** : Gestion des **lots FEFO** : réception avec n° de lot + date de péremption ; alerte J-30 (`RG-007`).
  - **Règle de traçabilité de la réception (CDC v2.28)** : toute réception de stock est tracée dans `AuditLog`, **dans la même transaction** que le mouvement de stock qu'elle produit (`RG-001`, `NFR-03`), et la réception est **consultable** dans le journal d'audit (`FCT-805`) — une réception n'est **jamais** une augmentation de stock silencieuse. Deux cas, **une seule** trace par réception (jamais de doublon) : ① **réception manuelle de lot** (panneau « Réception de lot » de `/inventory`) — action **`STOCK_IN`**, détail en **liste blanche** (produit, n° de lot, quantité, coût unitaire, coût total, péremption, bon de commande le cas échéant, stock avant/après, motif, auteur) ; ② **réception d'un bon de commande** — action **`PURCHASE_ORDER_RECEIVE`** (déjà livrée), **au niveau du bon** et non ligne par ligne.
  - **Précision de périmètre (CDC v2.28, complété par `CDC v2.29`)** : la **décomposition** de carton (`PACK_BREAKDOWN`) n'est **pas** une entrée de valeur — elle transforme un lot-parent en lots-enfants **sans** modifier la valeur totale du stock ; elle n'appelle donc **pas** d'entrée `STOCK_IN`. Elle porte en revanche **sa propre** trace d'audit — action **`STOCK_PACK_BREAKDOWN`**, écrite **dans la même transaction** que les mouvements qu'elle produit (`CDC v2.29`).
- **FCT-506** : Historique complet des mouvements par produit (traçabilité).
- **FCT-507** : Inventaire physique : saisie des quantités comptées → écarts générés automatiquement en `ADJUSTMENT`.
- **FCT-508** : **Import CSV du catalogue produit** : fichier CSV (`;`, BOM UTF-8, CRLF — Excel français) analysé **sans écriture** (rapport **ligne par ligne** : créée / mise à jour / refusée + **motif** du refus), puis **application confirmée** en **une seule transaction** (`RG-001`) — **upsert par code-barres**, validation **identique** à celle du formulaire produit (`FCT-502`), lignes refusées **non écrites**, permission **`stock`** revérifiée côté serveur (`FCT-116`, `SEC-05`), **une** trace `AuditLog` dans **la même transaction** (`SEC-01`). **Règle normative (`CDC v2.37`)** : le **stock n'est jamais importé** — il entre par un **mouvement** (`FCT-504`, `FCT-505`) ; la colonne de stock d'un fichier exporté est **ignorée**, et le rapport l'indique. Le **fournisseur** est **facultatif** : une cellule vide laisse le produit **sans fournisseur** ; un nom **inconnu** **refuse** la ligne — le catalogue reste **maître de ses référentiels** (l'import ne crée ni catégorie, ni fournisseur). Les valeurs sont **échappées** et **jamais** interprétées comme du code.
- **FCT-509** : **Export CSV du catalogue produit** : **tout** le catalogue (pas la page affichée), produit **côté serveur**, **colonnes stables et ordonnées** — un fichier exporté est **réimportable tel quel** — au format du projet (`;`, BOM UTF-8, CRLF, montants sans décimales, `RG-014`), valeurs **échappées** (`escapeCsvValue`), nom de fichier **daté et slugifié** (`D9`). **Règle normative (`CDC v2.37`)** : l'export est **en lecture seule** — il n'écrit **rien**, donc il ne produit **aucune** trace d'audit (`SEC-01`).
- **FCT-510** : **Export et impression de l'historique de stock** : export **CSV** et vue d'impression des **mouvements** (avec les filtres de l'écran), des **lots** (triés FEFO, statut de péremption, remise conseillée — `RG-005`, `RG-006`, `RG-007`) et des **alertes J-30**. **Règle normative (`CDC v2.38`)** : lecture seule, **aucune** trace d'audit.
- **FCT-511** : **Export et import CSV du référentiel** : **catégories** et **fournisseurs** exportés dans un format **réimportable**, et importables en **deux temps** (analyse **sans écriture** puis application confirmée, en **une** transaction, **une** trace `AuditLog` — `SEC-01`). **Règles normatives (`CDC v2.38`)** : la validation est **celle du formulaire** existant ; l'import **ne crée aucun référentiel tiers** ; il **n'écrit aucun mouvement de stock** et **ne touche aucune dette**.

### 🧩 MODULE 6 — Fournisseurs & Achats
- **FCT-601** : CRUD fournisseurs (nom, téléphone, société, solde impayé).
- **FCT-602** : **Bons de commande** : création, réception (met à jour le stock + les lots), suivi payé/impayé.
- **FCT-603** : Dettes fournisseurs : solde par fournisseur, paiements échelonnés, total global au dashboard.
- **FCT-604** : **Export et impression des achats** : export **CSV** et vue d'impression des **fournisseurs**, des **bons de commande** (une ligne par ligne de bon) et des **dettes fournisseurs** (le grand livre, distinct des dettes clients — `RG-030`). **Règle normative (`CDC v2.38`)** : lecture seule, **aucune** trace d'audit.

### 🧩 MODULE 7 — Clients, Fidélité & Carnet de Dettes
- **FCT-701** : CRUD clients : nom, téléphone (unique), quartier, langue préférée, plafond de crédit.
- **FCT-702** : **Fidélité** : règle paramétrable (défaut : 1 000 FCFA = 1 point) ; **conversion en remise à la caisse**. La conversion s'applique au **ticket en cours** (client identifié) : elle **réduit le total à payer** et constitue une **remise** (`Sale.discountAmount`) ; elle est **bornée** par le total du ticket **et** par le solde de points du client ; elle est **tracée** (`AuditLog`, action `LOYALTY_CONVERSION_APPLIED`) mais **exemptée** de la validation PIN Manager (`RG-009`) — les points sont un avantage **déjà acquis** par le client, non une remise commerciale discrétionnaire ; la **fidélité se gagne sur la valeur réglée** (espèces + modes mobiles + points convertis, **crédit exclu** — `RG-019`) ; les points consommés sont **figés** à la vente (`Sale.loyaltyPointsRedeemed`, CDC v2.21).
- **FCT-703** : Vue dettes : liste triable par statut 🟢 En cours / 🟡 Échéance proche / 🔴 En retard ; jauge visuelle du plafond consommé.
- **FCT-704** : Remboursements échelonnés (`RG-017`) avec mode de paiement + reçu de remboursement.
  - **Précisions d'exécution (CDC v2.22)** : le remboursement est l'opération par laquelle le **client rend une partie de sa dette** à la boutique (à ne pas confondre avec le **remboursement de vente** `FCT-408`, par lequel la boutique rend de l'argent au client) · il est **partiel** : le client peut rembourser par tranches, le montant est **borné** par le **solde restant dû** (un surpaiement est **refusé**) · il exige une **caisse ouverte** : l'argent encaissé entre dans un **tiroir identifié** (shift courant du caissier, à défaut shift ouvert de la boutique) · les modes admis sont **CASH**, **MoMo** et **Orange Money** — le **crédit ne peut pas rembourser une dette** (une dette ne s'éteint pas en s'endettant) · la **référence de transaction** est **obligatoire** pour les modes mobiles et **facultative** pour les espèces · le **flottant** MoMo / Orange Money du shift est **incrémenté** du montant encaissé sur ces modes (`RG-025`), les **espèces** entrant par un mouvement de caisse `PAY_IN` dont le **motif** nomme le client et la dette (il est donc compté dans le montant attendu, `RG-022`, sans modification de la formule) · le statut de la dette devient **`PARTIAL`** tant que `paidAmount < totalAmount` et **`PAID`** quand elle est soldée — le caractère `OVERDUE` reste **calculé** à la lecture (`RG-018`) et n'est jamais écrit · chaque remboursement est **tracé** (`AuditLog`, action `DEBT_PAYMENT_RECORDED`) · le **reçu de remboursement** suit le format `§13.4`.
- **FCT-705** : **Relance WhatsApp 1 clic** : lien `wa.me/<tel>?text=...` avec message pré-rempli dans la langue du client.
- **FCT-706** : Historique complet par client : achats, dettes, remboursements, points.
- **FCT-707** : **Export, impression et import du carnet clients** : export **CSV** du carnet et des dettes clients, vues d'impression (carnet et fiche client), import **CSV** des clients en **deux temps**. **Règles normatives (`CDC v2.38`)** : upsert par **téléphone** (unique, `FCT-701`) ; l'import ne crée **aucune** dette et ne modifie **aucun** encours ; les points de fidélité ne sont **pas** importés ; lecture seule pour les exports.

### 🧩 MODULE 8 — Dépenses & Analytics
- **FCT-801** : Saisie des dépenses : loyer, ENEO, Camwater, transport, ration, salaires, divers.
  - **Règle d'immuabilité et de contre-passation (CDC v2.25)** : une dépense enregistrée est une **pièce comptable** — elle n'est **jamais** modifiée ni supprimée. Une erreur de saisie est corrigée par une **écriture d'annulation append-only** (`ExpenseCounterpass`), qui porte un **motif** et un **auteur figé** ; la contre-passation est **totale** ; une dépense contre-passée est **exclue** des charges, du **seuil de rentabilité** et du **bénéfice net**, mais **reste visible** dans le registre avec son statut « contre-passée » ; l'action est **tracée** dans `AuditLog` (`SEC-01`).
- **FCT-802** : Dashboard Admin : CA (jour/semaine/mois), **marge nette réelle** (`RG-026`), pertes par cause (dont ENEO), ventes par mode de paiement, top 5 produits rentables, **seuil de rentabilité** (`RG-027`), total dettes clients, total dettes fournisseurs, écarts de caisse récents.
- **FCT-803** : Graphiques (Recharts) : évolution CA, répartition paiements, marges par catégorie.
- **FCT-804** : Export **CSV/PDF** des rapports.
- **FCT-805** : Consultation du **journal d'audit** (filtrable par utilisateur/action/date).
- **FCT-806** : **Export, impression et import du registre des dépenses** : export **CSV** du registre, vue d'impression (registre, totaux, ventilation par catégorie), import **CSV** des dépenses en **deux temps**. **Règles normatives (`CDC v2.38`)** : la contre-passation reste le **seul** chemin de correction d'une dépense (`FCT-801`) — l'import n'annule **jamais** une dépense et n'écrit **aucun** mouvement de stock ; une dépense strictement identique est **refusée** (pièce comptable).
- **FCT-807** : **Impression (PDF) du journal d'audit** : vue d'impression du journal **filtré** et du rapport d'anomalies, par la **voie d'impression du navigateur** (`CDC v2.38`) ; le journal demeure **en lecture seule** (`SEC-01`) : aucune route d'écriture ni de suppression.

### 🧩 MODULE 9 — Offline, PWA & Synchronisation
- **FCT-901** : L'application est **installable** (PWA) sur Android/iOS/Desktop avec icône et splash screen. Les **icônes d'installation** et la **raster de splash** sont en **PNG** (exigées par Android pour l'iconset `maskable`) ; les **visuels 3D in-app** restent en **WebP** (`UI-01`).
- **FCT-902** : Catalogue produits, clients et ventes fonctionnent **100 % hors-ligne** via IndexedDB (Dexie.js).
- **FCT-903** : File de synchronisation : chaque vente offline est horodatée et poussée au serveur au retour réseau, avec résolution de conflit **« dernier horodatage gagne »** pour le stock.
  - **Règles de synchronisation (CDC v2.26)** : ① **clé d'idempotence** : le serveur reconnaît une vente déjà synchronisée et la **renvoie** au lieu d'en créer une seconde (`Sale.offlineLocalId`, **unique**) ; ② l'**instant de la vente** est celui de la vente hors-ligne (`Sale.soldAt`), l'horodatage serveur de l'enregistrement (`Sale.createdAt`) étant celui de la **synchronisation** — les deux faits sont **conservés** ; ③ **conflit de stock** : une ligne dont le stock a été modifié **après** l'instant de la vente hors-ligne est **refusée** (le fait le plus récent l'emporte, `RG-003`) ; ④ la vente est enregistrée **partiellement** et l'**écart** entre le montant encaissé et le montant enregistré est **explicitement** rapporté au caissier et **tracé** dans `AuditLog` (`OFFLINE_SALE_PARTIAL`) ; ⑤ une vente dont le shift a été **clos** après l'instant de la vente est **rattachée à ce shift** ; ⑥ la poussée suit l'**ordre chronologique** des faits ; ⑦ les prix et les marges sont **recalculés par le serveur** ; ⑧ **aucune** dette n'est créée hors-ligne (le crédit est refusé hors-ligne).
- **FCT-904** : Indicateur réseau permanent : 🌐 « En ligne » / ⚠️ « Hors-ligne — N ventes en attente ».
- **FCT-905** : **Mode ENEO Outage** : bascule 1 clic vers thème OLED noir haute visibilité.

---

## 8️⃣ EXIGENCES NON FONCTIONNELLES (NFR)

- **NFR-01** : **Performance** : ajout au panier < 100 ms ; recherche produit < 200 ms sur 1 000 produits ; 60 FPS sur smartphone d'entrée de gamme.
- **NFR-02** : **Fiabilité** : aucune vente perdue, même en coupure brutale (persistance IndexedDB immédiate à chaque ligne).
- **NFR-03** : **Intégrité** : opérations vente + stock + paiement en transaction unique (Prisma `$transaction`).
- **NFR-04** : **Sécurité** : PIN et mots de passe hashés (bcrypt) ; sessions JWT ; aucune donnée sensible en clair côté client.
- **NFR-05** : **Maintenabilité** : TypeScript strict, composants modulaires, **aucun placeholder ni `// TODO`** dans le code livré.
- **NFR-06** : **Auditabilité** : toute action sensible (annulation, remise > seuil, suppression, ajustement stock) trace utilisateur + horodatage + motif.
- **NFR-07** : **Accessibilité tactile** : cibles ≥ 48×48 px, contrastes AA, utilisable à une main sur mobile.

---

## 9️⃣ EXIGENCES UI/UX & 3D (UI)

- **UI-01** : Style visuel : **Claymorphism 3D** — illustrations WebP légères pour catégories (🥖 boulangerie, 🥛 frais, 🌾 épicerie, 🍾 boissons, 🧴 ménage), produits, états vides (carton 3D vide pour rupture), succès (pièce 3D + confettis), dettes (coffre-fort 3D). **Périmètre de la contrainte WebP** : elle s'applique **exclusivement aux visuels 3D in-app** (catégories, produits, états, animations). Les **icônes d'installation PWA** et la **raster de splash** (manifeste) restent en **PNG**, format exigé par Android pour l'iconset `maskable` — aucune illustration 3D n'est utilisée à cet effet.
- **UI-02** : **Pas de moteur 3D temps réel** (Three.js interdit en v1) : uniquement des images 3D pré-rendues pour garantir la fluidité sur smartphones modestes.
- **UI-03** : Palette : Vert Émeraude `#059669` (prospérité), Ambre `#F59E0B` (accent), Noir OLED `#09090B` (mode ENEO).
- **UI-04** : Typographie : Inter ou Plus Jakarta Sans ; chiffres tabulaires pour les montants.
- **UI-05** : **Retour haptique** : vibration 50 ms sur ajout panier ; vibration double sur erreur (crédit refusé).
- **UI-06** : **Retour sonore** : bip scan/ajout, « Cha-Ching » encaissement, alerte erreur — avec interrupteur ON/OFF dans les paramètres.
- **UI-07** : Mobile : Bottom Navigation (`Caisse / Stock / Dettes / Plus`) + Bottom Sheet panier + gestures swipe (`FCT-306`).
- **UI-08** : Tablette/Desktop : dual-panel POS, sidebar admin repliable.
- **UI-09** : Mode sombre complet + **Mode ENEO Outage** OLED.

---

## 🔟 EXIGENCES MULTILINGUES (I18N)

- **I18N-01** : **Français (défaut) + Anglais**, via `next-intl` avec fichiers `/locales/fr.json` et `/locales/en.json`.
- **I18N-02** : `LanguageSwitcher` 🇫🇷/🇬🇧 visible en permanence, bascule instantanée sans rechargement.
- **I18N-03** : Couverture 100 % : menus, boutons, erreurs, validations, tableaux de bord, **reçus imprimés**, **messages WhatsApp** (selon `Customer.preferredLang`).
- **I18N-04** : Catégories stockées en double : `nameFr` + `nameEn` (affichage selon la langue active). Le **nom du produit** (`Product.name`) n'est **pas** traduit : il est rendu tel que stocké, comme dans le reçu de référence.

---

## 1️⃣1️⃣ SÉCURITÉ & ANTI-FRAUDE (SEC)

- **SEC-01** : Journal `AuditLog` inaltérable (pas de suppression/modification possible via l'UI) pour : annulation article/vente, remise > 10 %, ouverture manuelle du tiroir, ajustement stock, modification prix, remboursement, **réception de stock** (entrée de lot ou de bon de commande), **décomposition de carton** (transformation de la composition du stock).
- **SEC-02** : Actions sensibles = modale de **validation PIN Manager** superposée, sans quitter l'écran de caisse.
- **SEC-03** : **Blind Close** systématique (`RG-021`).
- **SEC-04** : Rapport hebdomadaire des anomalies : écarts de caisse, annulations fréquentes par caissier, remises excessives.
- **SEC-05** : Middleware de protection des routes par rôle (`FCT-105`).

---

## 1️⃣2️⃣ SCHÉMA DE BASE DE DONNÉES (PRISMA v2.14)

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum Role {
  ADMIN
  MANAGER
  CASHIER
}

enum Language {
  FR
  EN
}

enum PaymentMethod {
  CASH
  MOMO
  ORANGE_MONEY
  CREDIT
  SPLIT
}

enum MovementType {
  PURCHASE_IN
  SALE_OUT
  SALE_CANCEL
  LOSS_EXPIRED
  LOSS_DAMAGED
  LOSS_STOLEN
  PACK_BREAKDOWN
  ADJUSTMENT
}

enum TicketStatus {
  OPEN
  PAID
  CANCELLED
  REFUNDED
}

enum DebtStatus {
  PENDING
  PARTIAL
  PAID
  OVERDUE
}

// Statut d'une dette fournisseur (FCT-603). Distinct de DebtStatus : une
// dette fournisseur n'a pas d'échéance ni de retard contractuel dans le CDC.
enum SupplierDebtStatus {
  PENDING
  PARTIAL
  PAID
}

model User {
  id                   String               @id @default(cuid())
  name                 String
  email                String?              @unique
  phone                String?
  pinCode              String // Hash bcrypt
  passwordHash         String? // Hash bcrypt (ADMIN/MANAGER) — FCT-102, NFR-04
  role                 Role                 @default(CASHIER)
  language             Language             @default(FR)
  active               Boolean              @default(true)
  shifts               Shift[]
  sales                Sale[]
  auditLogs            AuditLog[]
  stockMovements       StockMovement[]
  shiftCashMovements   ShiftCashMovement[]
  debtPayments         DebtPayment[]
  expenseCounterpasses ExpenseCounterpass[]
  createdAt            DateTime             @default(now())
  updatedAt            DateTime             @updatedAt
}

model RolePermission {
  role       Role
  capability String
  granted    Boolean  @default(true)
  updatedAt  DateTime @updatedAt

  @@id([role, capability])
}

model Register {
  id       String @id @default(cuid())
  name     String @unique // Nom libre et unique dans la boutique (CDC v2.33, FCT-206)
  isOpen   Boolean @default(false) // Invariant "une caisse = un shift ouvert" (AD-15), conserve
  isActive Boolean @default(true) // Une caisse se desactive, elle ne se supprime jamais (CDC v2.33, FCT-207)
  shifts   Shift[]
  sales    Sale[]
  createdAt DateTime @default(now())
}

model Shift {
  id             String              @id @default(cuid())
  registerId     String
  register       Register            @relation(fields: [registerId], references: [id])
  cashierId      String
  cashier        User                @relation(fields: [cashierId], references: [id])
  openedAt       DateTime            @default(now())
  closedAt       DateTime?
  startingCash   Decimal             @db.Decimal(12, 2)
  momoFloat      Decimal             @default(0) @db.Decimal(12, 2) // Float MTN MoMo, separe du cash (RG-025)
  orangeFloat    Decimal             @default(0) @db.Decimal(12, 2) // Float Orange Money, separe du cash (RG-025)
  expectedCash   Decimal?            @db.Decimal(12, 2) // Masqué au caissier (Blind Close)
  actualCash     Decimal?            @db.Decimal(12, 2)
  cashDifference Decimal?            @db.Decimal(12, 2)
  notes          String?
  cashMovements  ShiftCashMovement[]
  sales          Sale[]
}

model ShiftCashMovement {
  id        String   @id @default(cuid())
  shiftId   String
  shift     Shift    @relation(fields: [shiftId], references: [id])
  type      String // "PAY_IN" | "PAY_OUT" | "REFUND" (remboursement, CDC v2.19)
  amount    Decimal  @db.Decimal(12, 2)
  reason    String
  userId    String?
  user      User?    @relation(fields: [userId], references: [id], onDelete: SetNull)
  createdAt DateTime @default(now())
}

model Supplier {
  id             String          @id @default(cuid())
  name           String
  phone          String
  company        String?
  address        String?
  unpaidBalance  Decimal         @default(0) @db.Decimal(12, 2)
  products       Product[]
  purchaseOrders PurchaseOrder[]
  debts          SupplierDebt[]
  createdAt      DateTime        @default(now())
}

model Category {
  id         String    @id @default(cuid())
  nameFr     String
  nameEn     String
  color      String?   @default("#059669")
  image3dUrl String?
  products   Product[]
}

model Product {
  id                 String              @id @default(cuid())
  name               String
  barcode            String?             @unique
  categoryId         String
  category           Category            @relation(fields: [categoryId], references: [id])
  supplierId         String?
  supplier           Supplier?           @relation(fields: [supplierId], references: [id])
  unit               String              @default("pièce") // kg | L | sac | boîte | carton
  costPrice          Decimal             @db.Decimal(12, 2)
  sellPrice          Decimal             @db.Decimal(12, 2)
  wholesalePrice     Decimal?            @db.Decimal(12, 2)
  wholesaleMinQty    Float?              @default(10)
  trackStock         Boolean             @default(true)
  currentStock       Float               @default(0)
  alertThreshold     Float               @default(5)
  image3dUrl         String?
  isParentPack       Boolean             @default(false)
  childProductId     String?
  childProduct       Product?            @relation("PackBreakdown", fields: [childProductId], references: [id], onDelete: SetNull)
  parentPacks        Product[]           @relation("PackBreakdown")
  packSize           Float?
  batches            ProductBatch[]
  movements          StockMovement[]
  saleItems          SaleItem[]
  purchaseOrderItems PurchaseOrderItem[]
  createdAt          DateTime            @default(now())
  updatedAt          DateTime            @updatedAt
}

model ProductBatch {
  id              String         @id @default(cuid())
  productId       String
  product         Product        @relation(fields: [productId], references: [id], onDelete: Cascade)
  purchaseOrderId String?
  purchaseOrder   PurchaseOrder? @relation(fields: [purchaseOrderId], references: [id], onDelete: SetNull)
  batchNumber     String
  quantity        Float
  expirationDate  DateTime
  createdAt       DateTime       @default(now())
}

model StockMovement {
  id        String       @id @default(cuid())
  productId String
  product   Product      @relation(fields: [productId], references: [id])
  saleId    String?
  sale      Sale?        @relation(fields: [saleId], references: [id], onDelete: SetNull)
  type      MovementType
  quantity  Float
  unitCost  Decimal      @db.Decimal(12, 2)
  reason    String?
  userId    String?
  user      User?        @relation(fields: [userId], references: [id], onDelete: SetNull)
  createdAt DateTime     @default(now())
}

model PurchaseOrder {
  id          String              @id @default(cuid())
  supplierId  String
  supplier    Supplier            @relation(fields: [supplierId], references: [id])
  reference   String              @unique
  totalAmount Decimal             @db.Decimal(12, 2)
  paidAmount  Decimal             @default(0) @db.Decimal(12, 2)
  isFullyPaid Boolean             @default(false)
  items       PurchaseOrderItem[]
  batches     ProductBatch[]
  debt        SupplierDebt?
  createdAt   DateTime            @default(now())
}

model PurchaseOrderItem {
  id              String        @id @default(cuid())
  purchaseOrderId String
  purchaseOrder   PurchaseOrder @relation(fields: [purchaseOrderId], references: [id], onDelete: Cascade)
  productId       String
  product         Product       @relation(fields: [productId], references: [id])
  quantity        Float
  unitCost        Decimal       @db.Decimal(12, 2)
}

model Customer {
  id            String   @id @default(cuid())
  name          String
  phone         String   @unique
  address       String?
  preferredLang Language @default(FR)
  loyaltyPoints Int      @default(0)
  creditLimit   Decimal  @default(50000) @db.Decimal(12, 2)
  debts         Debt[]
  sales         Sale[]
  createdAt     DateTime @default(now())
}

model Sale {
  id                        String          @id @default(cuid())
  invoiceNo                 String          @unique // REC-YYYYMMDD-XXXX (vente) ou SUSP-YYYYMMDD-XXXX (ticket suspendu) — CDC v2.11
  registerId                String
  register                  Register        @relation(fields: [registerId], references: [id])
  shiftId                   String
  shift                     Shift           @relation(fields: [shiftId], references: [id])
  cashierId                 String
  cashier                   User            @relation(fields: [cashierId], references: [id])
  customerId                String?
  customer                  Customer?       @relation(fields: [customerId], references: [id])
  status                    TicketStatus    @default(PAID)
  ticketName                String?
  soldAt                    DateTime? // Instant de la vente ; nul tant que le ticket est suspendu (CDC v2.11)
  subTotal                  Decimal         @db.Decimal(12, 2)
  discountAmount            Decimal         @default(0) @db.Decimal(12, 2)
  totalAmount               Decimal         @db.Decimal(12, 2)
  paymentMethod             PaymentMethod? // Nul tant que le ticket n'est pas encaisse (CDC v2.9)
  amountTendered            Decimal         @default(0) @db.Decimal(12, 2)
  changeGiven               Decimal         @default(0) @db.Decimal(12, 2)
  loyaltyPointsEarned       Int             @default(0) // Points gagnes sur cette vente (FCT-702)
  loyaltyPointsRedeemed     Int             @default(0) // Points consommes par conversion en remise sur cette vente, figes (CDC v2.21)
  loyaltyPointsBalanceAfter Int? // Solde de fidelite du client apres cette vente, fige (CDC v2.18)
  offlineLocalId            String?         @unique // Identifiant local de la vente hors-ligne, fige — cle d'idempotence de la synchronisation (CDC v2.26)
  items                     SaleItem[]
  payments                  PaymentDetail[]
  stockMovements            StockMovement[]
  debt                      Debt?
  createdAt                 DateTime        @default(now())
}

model SaleItem {
  id                    String  @id @default(cuid())
  saleId                String
  sale                  Sale    @relation(fields: [saleId], references: [id], onDelete: Cascade)
  productId             String
  product               Product @relation(fields: [productId], references: [id])
  quantity              Float
  unitCost              Decimal @db.Decimal(12, 2) // Figé à la vente (RG-026)
  unitPrice             Decimal @db.Decimal(12, 2) // Détail ou gros appliqué (RG-008)
  discount              Decimal @default(0) @db.Decimal(12, 2)
  totalPrice            Decimal @db.Decimal(12, 2)
  note                  String? // Note libre de la ligne (FCT-305)
  isWholesale           Boolean @default(false) // Prix de gros applique a la suspension (RG-008, CDC v2.10)
  detailPriceAuthorized Boolean @default(false) // Prix detail applique sur autorisation PIN Manager (RG-008, CDC v2.13)
}

model PaymentDetail {
  id        String        @id @default(cuid())
  saleId    String
  sale      Sale          @relation(fields: [saleId], references: [id], onDelete: Cascade)
  method    PaymentMethod
  amount    Decimal       @db.Decimal(12, 2)
  reference String?
}

model Debt {
  id          String        @id @default(cuid())
  customerId  String
  customer    Customer      @relation(fields: [customerId], references: [id])
  saleId      String?       @unique
  sale        Sale?         @relation(fields: [saleId], references: [id])
  totalAmount Decimal       @db.Decimal(12, 2)
  paidAmount  Decimal       @default(0) @db.Decimal(12, 2)
  dueDate     DateTime
  status      DebtStatus    @default(PENDING)
  payments    DebtPayment[]
  createdAt   DateTime      @default(now())
}

model DebtPayment {
  id             String        @id @default(cuid())
  debtId         String
  debt           Debt          @relation(fields: [debtId], references: [id])
  amount         Decimal       @db.Decimal(12, 2)
  method         PaymentMethod
  reference      String?
  /// Solde de la dette restant du apres ce remboursement, fige a l'ecriture (CDC v2.22)
  remainingAfter Decimal       @default(0) @db.Decimal(12, 2)
  /// Caissier qui a encaisse le remboursement, fige sur la piece comptable (CDC v2.22)
  userId         String
  user           User          @relation(fields: [userId], references: [id])
  createdAt      DateTime      @default(now())
}

// Dette FOURNISSEUR (stock reçu non payé) — FCT-603, RG-030.
// Symétrique de Debt/DebtPayment (dettes clients) : un grand livre interrogeable,
// distinct de l'AuditLog, qui ne conserve que la trace d'action (SEC-01).
// `purchaseOrderId` est nul pour une dette d'ouverture (créée à la création
// du fournisseur, `FCT-601`) ; il est unique sinon : une réception de bon
// n'ouvre qu'une dette.
model SupplierDebt {
  id              String                @id @default(cuid())
  supplierId      String
  supplier        Supplier              @relation(fields: [supplierId], references: [id])
  purchaseOrderId String?               @unique
  purchaseOrder   PurchaseOrder?        @relation(fields: [purchaseOrderId], references: [id], onDelete: Restrict)
  label           String
  totalAmount     Decimal               @db.Decimal(12, 2)
  paidAmount      Decimal               @default(0) @db.Decimal(12, 2)
  status          SupplierDebtStatus    @default(PENDING)
  payments        SupplierDebtPayment[]
  createdAt       DateTime              @default(now())
}

model SupplierDebtPayment {
  id        String        @id @default(cuid())
  debtId    String
  debt      SupplierDebt  @relation(fields: [debtId], references: [id], onDelete: Cascade)
  amount    Decimal       @db.Decimal(12, 2)
  method    PaymentMethod
  reference String?
  createdAt DateTime      @default(now())
}

model Expense {
  id          String              @id @default(cuid())
  title       String
  category    String // Loyer | ENEO | Camwater | Transport | Ration | Salaires | Divers (FCT-801)
  amount      Decimal             @db.Decimal(12, 2)
  description String?
  date        DateTime            @default(now())
  counterpass ExpenseCounterpass?
}

// Contre-passation d'une dépense (FCT-801, CDC v2.25) : une dépense n'est
// JAMAIS modifiée ni supprimée. Une erreur de saisie est annulée par une
// écriture d'annulation APPEND-ONLY, qui conserve l'historique. La
// contre-passation est TOTALE ; au plus une par dépense.
model ExpenseCounterpass {
  id        String   @id @default(cuid())
  expenseId String   @unique
  expense   Expense  @relation(fields: [expenseId], references: [id])
  reason    String // Motif de l'annulation (≥ 3 caractères)
  date      DateTime @default(now())
  userId    String
  user      User     @relation(fields: [userId], references: [id])
}

// Journal d'audit INALTÉRABLE (SEC-01) : append-only.
// Contrainte applicative : aucune route / action ne permet update ni delete sur ce modèle.
// La lecture est réservée au rôle ADMIN/MANAGER (FCT-805, SEC-05).
model AuditLog {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id])
  action    String // Vocabulaire ouvert, convention <DOMAINE>_<ACTION> : USER_*, ROLE_PERMISSION_*, SHIFT_*, CASH_*, STOCK_*, PRICE_*, SUPPLIER_*, TICKET_*, LINE_* (CDC v2.12)
  details   String
  createdAt DateTime @default(now())
}

model ShopSettings {
  id                String   @id @default(cuid())
  shopName          String   @default("KWAME POS")
  shopArea          String?
  shopPhone         String?
  loyaltyPointValue Int      @default(1000) // FCFA regles par point de fidelite (FCT-702)
  currency          String   @default("FCFA")
  updatedAt         DateTime @updatedAt
}
```

> ⚠️ **Note de version (v2.1)** — Le schéma ci-dessus a été corrigé et **validé par `prisma validate`**.
> Corrections appliquées :
> 1. **Montants en `Decimal @db.Decimal(12, 2)`** au lieu de `Float` (les `Float` sont conservés **uniquement pour les quantités**, afin de supporter les quantités décimales de `RG-014`). Un `Float` binaire ne peut pas représenter exactement les centimes → risque d'écart de caisse.
> 2. **Enums réécrits** sur plusieurs lignes (la syntaxe `enum Role { ADMIN MANAGER CASHIER }` sur une seule ligne est **invalide** en Prisma : le schéma d'origine échouait à `prisma validate`).
> 3. **Relation parent/enfant** (`Product.childProduct` ↔ `Product.parentPacks`, `onDelete: SetNull`) : `childProductId` n'était qu'une chaîne sans clé étrangère → aucune intégrité référentielle sur la décomposition carton→détail (`RG-002`).
> 4. **`StockMovement.saleId`** ajouté : les mouvements de stock sont désormais rattachés à la vente qui les a disobedés (`RG-001`).
> 5. **`PurchaseOrderItem.productId`** doté de sa relation `Product` (ligne de commande d'achat → article).
> 6. **`AuditLog`** documenté comme **append-only** (`SEC-01`) : aucune route/action applicative ne permet `update` ni `delete`.

> ⚠️ **Note de version (v2.3 du schéma, amendement CDC v2.4)** — Le schéma ci-dessus a été **complété**
> en v2.2 pour porter les exigences qui n'avaient aucun support en base, puis **complété en v2.3**
> par l'amendement v2.4 : `User.passwordHash` (champ **nullable**, hachage bcrypt du mot de passe
> `ADMIN`/`MANAGER`) s'ajoute à `User.pinCode` (hachage bcrypt du PIN). Il reste **valide**
> (`prisma validate` = 0 erreur, format canonique `prisma format`).
> 1. **Flottants MoMo / OM** (`Shift.momoFloat`, `Shift.orangeFloat`) : les soldes Mobile Money
>    sont suivis **séparément** de la caisse espèces (`RG-025`, `FCT-403`).
> 2. **`ShopSettings`** (nouveau modèle, ligne unique) : nom de boutique, quartier, téléphone
>    (`§1.3`, variables `{shopName}` `{shopArea}` `{shopPhone}` du reçu) et **règle de fidélité
>    paramétrable** (`FCT-702` : 1 000 FCFA = 1 point par défaut).
> 3. **`StockMovement.userId`** et **`ShiftCashMovement.userId`** : relations réelles vers `User`
>    (`onDelete: SetNull`) — la trace utilisateur exigée par `NFR-06` est désormais garantie.
> 7. **`RolePermission`** (amendement v2.6) : la matrice des droits accordés aux rôles est stockée
>    en base (`role`, `capability`, `granted`, clé composite `[role, capability]`) ; le catalogue des
>    permissions reste dans le code (`FCT-114`) — la base ne porte que les **octrois**.
> 8. **`SupplierDebt`** et **`SupplierDebtPayment`** (amendement v2.7) : le grand livre des dettes
>    **fournisseurs** (`FCT-603`, `RG-030`), symétrique de `Debt`/`DebtPayment` (dettes clients).
>    `Supplier.unpaidBalance` est **conservé** comme **agrégat** de la dette du fournisseur ;
>    les **soldes d'ouverture** du seed `§14` sont portée par une `SupplierDebt` sans bon de
>    commande (`purchaseOrderId` nul, `label` = « Solde d'ouverture »). Le journal `AuditLog`
>    n'est **plus** le support métier des paiements : il ne conserve que la **trace** d'action
>    (`SEC-01`, append-only). **Schéma Prisma porté en v2.5.**
> 9. **`PurchaseOrder.reference`** (amendement v2.7) : la référence du bon de commande
>    (`CMD-AAAAMMJJ-NNN`, ex. `CMD-20261119-001`) est **écrite** à la création et **unique**
>    (`@unique`), au lieu d'être
>    **dérivée** à la volée — un rang calculé peut **basculer** et faire diverger la référence
>    figée d'une dette de celle affichée sur le bon.
> 4. **`ProductBatch.purchaseOrderId`** : un lot est rattaché au bon de commande qui l'a
>    introduit (`FCT-602`).
> 5. **`Sale.loyaltyPointsEarned`** : le delta de points affiché sur le reçu (`+11`) est stocké
>    avec la vente, et rejouable.
> 6. **`Sale.taxAmount` supprimé** : aucune exigence du CDC n'impose de taxe ; le champ était
>    un champ mort. `totalAmount` reste la seule référence de montant.

### 12.1. Correspondance exigence ↔ modèle

| Exigence | Modèle(s) Prisma | Champ(s) clé |
| :--- | :--- | :--- |
| `RG-001` | `Sale` + `SaleItem` + `StockMovement` | `saleId` |
| `RG-002` | `Product` | `isParentPack`, `childProductId`, `packSize` |
| `RG-006` | `ProductBatch` | `expirationDate` (FEFO) |
| `RG-008` | `Product` | `wholesalePrice`, `wholesaleMinQty` |
| `RG-015` | `Customer` + `Debt` | `creditLimit`, `paidAmount` |
| `RG-019` / `RG-030` | `Debt` + `Supplier` | `unpaidBalance` |
| `RG-021` | `Shift` | `expectedCash` (masqué au caissier) |
| `RG-026` | `SaleItem` + `Sale` | `unitCost` (figé à la vente), `discountAmount` (prorata sur les lignes) |
| `RG-025` | `Shift` | `momoFloat`, `orangeFloat` (soldes séparés de la caisse espèces) |
| `RG-029` | tous montants | `Decimal` + helper `formatFCFA()` |
| `SEC-01` | `AuditLog` | append-only |
| `NFR-06` | `AuditLog` + `StockMovement` + `ShiftCashMovement` | `userId`, `createdAt`, `reason` |
| `FCT-702` | `ShopSettings` | `loyaltyPointValue` (1 000 FCFA = 1 point) |
| `FCT-403` | `Shift` + `PaymentDetail` | `momoFloat`, `orangeFloat`, `reference` |
| `FCT-602` | `ProductBatch` | `purchaseOrderId` (lot ⇄ bon de commande) |
| `§1.3` / `§13.1` | `ShopSettings` | `shopName`, `shopArea`, `shopPhone` |
| `FCT-206` / `FCT-207` | `Register` | `name` (unique), `isActive` (désactivation, jamais suppression) |
| `FCT-208` | `Register` + `Shift` | `isActive` relu dans la transaction d'ouverture |

---

## 1️⃣3️⃣ MODÈLES DE DOCUMENTS (REÇU, RELANCE, RAPPORT Z)

> Ces modèles font foi pour tout ce qui est **imprimé** ou **partagé**. Le format du reçu de
> référence est figé dans `TEMPLATE_RECU.md`.

### 13.1. Reçu de vente — ESC/POS (58 mm / 80 mm)

Le reçu thermique existe en **deux largeurs**. La structure est identique ; seule la largeur de ligne change.

| Largeur | Imprimante | Colonnes max | Usage |
| :--- | :--- | :---: | :--- |
| 58 mm | Thermique standard (police condensée) | 42 | Boutique de quartier (**défaut**) |
| 80 mm | Thermique grand format | 48 | Magasin / comptoir |

**Structure (version 58 mm, 42 colonnes)** — identique octet pour octet à `TEMPLATE_RECU.md` (source unique du format) :

```
==========================================
           KWAMÉ POS SUPER-APP
     [Quartier] — Tél : [6XX XXX XXX]
==========================================
Ticket : REC-20250601-0042
Date : 01/06/2025 18:34 | Caissier : Marie
------------------------------------------
Riz Dinor 5kg .......... 2 x 3 800 = 7 600
Huile 1L ............... 1 x 1 100 = 1 100
Lait Nido (Prix gros) ... 10 x 320 = 3 200
------------------------------------------
Sous-total ................... 11 900 FCFA
Remise ......................... -400 FCFA
TOTAL ........................ 11 500 FCFA
Paiement : Cash 15 000 | Rendu : 3 500
Points fidélité : +11 (Total : 47)
------------------------------------------
   Merci de votre visite ! / Thank you!
==========================================
```

> **Ligne conditionnelle « Dont fidélité »** (CDC v2.21) : lorsqu'une vente comporte une **conversion de fidélité** (`Sale.loyaltyPointsRedeemed > 0`), le reçu imprime **une ligne supplémentaire** — `Dont fidelite : -2 points (-2 000 FCFA)` — **entre la ligne `Remise` et la ligne `TOTAL`**. Cette ligne **détaille** la ligne `Remise` (elle n'est pas soustraite une seconde fois) : le total à payer reste `subTotal − discountAmount`. Elle est **absente** des ventes sans conversion : `TEMPLATE_RECU.md` — dont le scénario ne comporte aucune conversion — reste **inchangé octet pour octet**, et la preuve **783 octets = 783 octets** tient.

**Variables du reçu**

| Variable | Source | Format |
| :--- | :--- | :--- |
| `{shopName}` | `Register` / paramètres boutique | Texte libre, modifiable (`§1.3`) |
| `{shopArea}` | Paramètres boutique | Quartier / adresse |
| `{shopPhone}` | Paramètres boutique | `6XX XXX XXX` |
| `{invoiceNo}` | `Sale.invoiceNo` | `REC-YYYYMMDD-XXXX` (vente validée ; un ticket **suspendu** porte `SUSP-YYYYMMDD-XXXX` — CDC v2.11) |
| `{date}` | `Sale.soldAt` (date de **vente** ; `createdAt` = date de création de la ligne, c'est-à-dire de suspension pour un ticket repris) — CDC v2.11 | `JJ/MM/AAAA HH:MM` |
| `{cashier}` | `User.name` | Texte |
| `{items}` | `SaleItem` + `Product` | `nom .... q x PU = total` |
| `{subTotal}` | `Sale.subTotal` | `11 900 FCFA` (`formatFCFA`) |
| `{discount}` | `Sale.discountAmount` | `-400 FCFA` |
| `{total}` | `Sale.totalAmount` | `11 500 FCFA` |
| `{payments}` | `PaymentDetail[]` | `Cash 15 000`, `MTN MoMo 3 000` |
| `{change}` | `Sale.changeGiven` | `3 500` |
| `{loyalty}` | `Sale.loyaltyPointsEarned` + `Sale.loyaltyPointsBalanceAfter` (solde **figé**, CDC v2.18) | `+11 (Total : 47)` |
| `{loyaltyRedeemed}` | `Sale.loyaltyPointsRedeemed` (points **consommés**, **figés**, CDC v2.21) | `-2 points (-2 000 FCFA)` — ligne **conditionnelle**, absente si aucune conversion |

**Règles de rendu impératives**

| # | Règle | Source |
| :--- | :--- | :--- |
| 1 | Montants en **FCFA sans décimales**, séparateur de milliers = espace insécable (`15 000 FCFA`) | `RG-029` |
| 2 | Lignes articles alignées par **points de conduite** jusqu'à la **colonne 42** (bord droit unique) | `TEMPLATE_RECU.md` |
| 3 | Le libellé `Prix gros` est affiché **entre parenthèses** après le nom du produit | `RG-008` |
| 4 | La ligne `TOTAL` est imprimée en **double hauteur / gras** (commande ESC/POS `0x1D 0x21 0x11`) | — |
| 5 | Les lignes de séparation font **42 tirets** (58 mm) ou **48 tirets** (80 mm) | — |
| 6 | **En-tête et pied de page bilingues** (identiques FR/EN) | `I18N-03` |
| 7 | Les **libellés de lignes** (Ticket, Date, Caissier, Sous-total, Remise, TOTAL, Paiement, Rendu, Points fidélité) suivent la **langue de la session** (`User.language`) | `I18N-01` |
| 8 | Le **nom du produit** est rendu **tel que stocké** (`Product.name`) ; seuls les **libellés** suivent la langue active. Les **catégories** portent `nameFr`/`nameEn` (`Category.nameFr` / `Category.nameEn`) | `I18N-04` |
| 9 | L'impression est **non bloquante** : l'échec d'impression n'annule pas la vente | `FCT-406` |
| 10 | La ligne « Dont fidélité » n'est imprimée **que** si `Sale.loyaltyPointsRedeemed > 0` ; elle **détaille** la ligne `Remise` et n'est **pas** soustraite une seconde fois | `FCT-702`, CDC v2.21 |

### 13.2. Message de relance WhatsApp

**Normativité des modèles** (`CDC v2.23`)

Les quatre modèles ci-dessous sont **normatifs** : le message composé par l'application doit leur être
**identique octet pour octet**, aux seules **valeurs** substituées près. Aucun libellé n'est reformulé,
aucun paragraphe n'est ajouté, aucune ligne n'est omise — la seule variation autorisée est l'omission de la
phrase qui contient `{telephone}` lorsque le téléphone de la boutique est **absent** ou **masqué** (valeur
de remplacement du jeu de démonstration `§14.4`, p. ex. `6XX XXX XXX`).

**Substitutions** (`CDC v2.23`)

| Placeholder | Valeur substituée | Règle |
| :--- | :--- | :--- |
| `{prenom}` / `{firstName}` | **Premier** mot du nom du client (`Customer.name`) | Le modèle `Customer` ne porte **pas** de prénom : c'est le premier mot du nom **tel que stocké** (`I18N-04`) |
| `{montant}` / `{amount}` | Solde **restant dû** sur la dette, **sans la devise** (ex. `5 500`) | La devise `FCFA` est **dans le modèle** ; séparateur de milliers = **espace insécable** (`RG-029`) |
| `{dateEcheance}` / `{dueDate}` | Date d'échéance, `JJ/MM/AAAA` en FR et `AAAA-MM-JJ` en EN | La forme EN est **ISO** : la date reste **non ambiguë** |
| `{boutique}` / `{shop}` | `ShopSettings.shopName` | Nom **tel que stocké** (`I18N-04`) |
| `{telephone}` / `{phone}` | `ShopSettings.shopPhone`, **tel que stocké** | La phrase est **omise** si le téléphone est absent ou masqué |

**Construction du lien** (`FCT-705`)

```
https://wa.me/<numéro_E164_sans_plus>?text=<message_encodé>
```

| Élément | Règle |
| :--- | :--- |
| Numéro | Format international **sans `+` et sans espaces** (ex. `237699887766`) ; le préfixe `00` est converti en `237` |
| Encodage | `encodeURIComponent(message)` → les accents sont émis en UTF-8 (`%C3%A9`) |
| Cible | Ouverture dans l'application WhatsApp (mobile) ou `web.whatsapp.com` (desktop) |
| Langue | `Customer.preferredLang` — **jamais** la langue de l'interface (`I18N-03`) |
| Nombre de chiffres | Le numéro doit être valide au format camerounais `6XXXXXXXX` ou `2XXXXXXXX` |

**Modèle FR — Rappel (avant ou à l'échéance)**

```
Bonjour {prenom},
Nous vous rappelons que votre solde de {montant} FCFA est à régler avant le {dateEcheance}.
Passez à la boutique {boutique} quand vous le pouvez. Merci beaucoup.
```

**Modèle EN — Reminder**

```
Dear {firstName},
A friendly reminder that your balance of {amount} FCFA is due on {dueDate}.
Please drop by {shop} when convenient. Thank you.
```

**Modèle FR — Urgent (dette échue depuis plus de 30 jours)**

```
Bonjour {prenom},
Sauf erreur de notre part, votre dette de {montant} FCFA reste impayée depuis le {dateEcheance}.
Nous vous recontactons pour convenir ensemble d'un remboursement.
Merci de nous joindre au {telephone}. Bonne journée.
```

**Modèle EN — Urgent**

```
Dear {firstName},
Unless we are mistaken, your balance of {amount} FCFA has been outstanding since {dueDate}.
We are reaching out to agree on a repayment plan.
Please contact us on {phone}. Thank you.
```

**Règles de relance**

| # | Règle | Source |
| :--- | :--- | :--- |
| 1 | Le déclencheur « Rappel » s'applique aux dettes `PENDING` / `PARTIAL` **non échues ou échues depuis moins de 30 jours** ; « Urgent » au-delà de 30 jours | `RG-018` |
| 2 | La relance est un **lien pré-rempli en 1 clic** — aucun texte à saisir par le caissier | `FCT-705` |
| 3 | La dette est affichée **au-dessus du seuil de 30 jours** dans la liste, donc relance urgente en priorité | `RG-018` |
| 4 | Un lien de relance **n'est jamais envoyé automatiquement** : c'est le caissier qui l'ouvre et l'envoie | `RG-016` |

### 13.3. Rapport Z (fin de shift)

Rapport **Admin** de fin de shift (`FCT-204`, `RG-021` à `RG-024`). Exportable et imprimable.

| Bloc | Contenu | Visible par |
| :--- | :--- | :--- |
| 1. Identité | Boutique, caisse, nom du caissier, `openedAt` → `closedAt`, identifiant du shift | Admin |
| 2. Chiffre d'affaires | CA total du shift, nombre de ventes, panier moyen | Admin |
| 3. Encaissements par mode | Cash, MTN MoMo, Orange Money, Crédit, Split (sous-total Cash + MoMo + OM) | Admin |
| 4. Caisse | **Fond initial**, **attendu** (`expectedCash`), **compté** (`actualCash`), **écart** (`cashDifference`) | Admin |
| 5. Mouvements de caisse | Liste des Pay-In / Pay-Out avec motif et horodatage | Admin |
| 6. Dettes du shift | Ventes à crédit du shift, avec encours client | Admin |
| 7. Alertes | Écarts de caisse, remises > 10 %, annulations, actions sensibles du shift | Admin |

> 🔒 **Blind Close** : le bloc 4 n'est **jamais** affiché au caissier pendant la clôture (`RG-021`).
> Le caissier saisit uniquement le montant compté. L'écart n'est révélé qu'à l'Admin
> et déclenche une **note explicative obligatoire** (`RG-023`).

**Formule de l'écart**

```
expectedCash = startingCash + Σ(ventes Cash) + Σ(Pay-In) − Σ(Pay-Out)
écart        = actualCash − expectedCash
```

### 13.4. Reçu de remboursement

> **Pièce remise au client** quand il rembourse une partie de sa dette (`FCT-704`).
> Format **distinct** du reçu de vente (`§13.1`) : ce n'est ni une vente, ni un
> encaissement de vente — c'est une **entrée d'argent** de la part du client.
> `TEMPLATE_RECU.md` (reçu de **vente**) reste donc **inchangé**.

**Règles**

| # | Règle | Source |
| :--- | :--- | :--- |
| 1 | Largeur **42 colonnes** (58 mm) ou **48** (80 mm), **bord droit unique** — même primitive de bornage que `§13.1` | `§13.1` |
| 2 | En-tête et pied de page **bilingues** (identiques FR/EN) ; les **libellés** suivent la **langue de session**, le **nom du client** est rendu **tel que stocké** | `I18N-01` `I18N-03` `I18N-04` |
| 3 | Le reçu porte **obligatoirement** : l'identité de la boutique, la mention « Reçu de remboursement » / « Refund receipt », la **date**, le **caissier**, le **client**, le **montant remboursé**, le **mode de paiement**, la **référence** (si mode mobile) et le **solde restant dû** | `FCT-704` `RG-017` |
| 4 | Les montants sont en **FCFA sans décimales**, séparateur de milliers = **espace insécable** | `RG-029` |
| 5 | L'impression est **non bloquante** : l'échec d'impression n'annule pas le remboursement | `FCT-406` |
| 6 | Le **caissier** imprimé est **figé** à l'écriture (`DebtPayment.userId`) : le reçu ne lit **jamais** le journal d'audit, qui est le journal de **sécurité** (`SEC-01`) | `FCT-704`, `CDC v2.22` |
| 7 | Le **solde restant dû** imprimé est **figé** à l'écriture du remboursement (`DebtPayment.remainingAfter`) : une **réimpression** du reçu est **rigoureusement identique**, même si le client a remboursé depuis (même raisonnement que `CDC v2.18` pour le solde de fidélité) | `FCT-704`, `CDC v2.22` |

**Modèle de référence** (42 colonnes, français) — **normatif** : le reçu rendu doit lui être **identique octet pour octet** (à l'exception du retour à la ligne final) ; c'est le **seul** modèle de ce document : `TEMPLATE_RECU.md` reste celui du reçu de **vente**.

```
==========================================
           KWAMÉ POS SUPER-APP
     [Quartier] — Tél : [6XX XXX XXX]
==========================================
Reçu de remboursement
Date : 25/11/2026 10:12 | Caissier : Jean
Client : Awa Fotso
------------------------------------------
Montant remboursé ............. 3 000 FCFA
Mode de paiement ................. Espèces
Solde restant dû .............. 5 500 FCFA
------------------------------------------
   Merci de votre visite ! / Thank you!
==========================================
```

### 🔧 Corrections appliquées en v2.8

| # | Défaut constaté en v2.7 | Correctif v2.8 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Le tableau de rattachement **route → permission** `§16.11` ne couvrait que **6 routes**. Les écrans de **caisse** (ouverture de shift, Pay-In/Pay-Out, fermeture à l'aveugle) et de **rapports** (Rapport Z, historique des shifts) — livrés en `P3.5` (`FCT-201`→`FCT-205`, `RG-020`→`RG-024`, `SEC-03`) — n'y figuraient pas : aucune permission ne pouvait leur être rattachée, alors que la matrice de référence `§14.4` leur attribue **déjà** `cashClose` (« Ouverture / fermeture de caisse, Pay-In/Out ») et `reports` (« Rapports, Rapport Z, historique »). Sans rattachement, ces écrans ne pouvaient être ni protégés par le middleware (`FCT-105`, `FCT-116`) ni rendus retirables par l'`ADMIN` (`FCT-115`) | Ajout de **2 lignes** au tableau `§16.11` : `/pos/shift` → **`cashClose`** · `/reports/shifts` → **`reports`**. Le rattachement reste **structurel** : l'`ADMIN` continue d'agir sur la matrice **rôle → permission** (`FCT-115`), jamais sur le rattachement lui-même | Les écrans de caisse et de rapports sont protégés par le **middleware** et par une **vérification serveur** (défense en profondeur) ; un `MANAGER` peut être privé de `cashClose` ou de `reports` **sans redéploiement**, et un `CASHIER` peut se voir **`cashClose` accordé** depuis `/admin/roles` pour ouvrir et fermer sa propre caisse |

### 🔧 Corrections appliquées en v2.9

| # | Défaut constaté en v2.8 | Correctif v2.9 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `FCT-305` exige une **note libre par ligne** de panier (champ edited dans le popover de ligne), mais le modèle `SaleItem` (§12) ne portait **aucun** champ `note` : la note existait **uniquement en mémoire** et disparaissait dès que le ticket était persisté (ticket **suspendu** `FCT-307` / `RG-013`, ou vente validée `P3.8`). L'exigence était donc **inapplicable** dès qu'un ticket quittait le panier client | Ajout du champ **`SaleItem.note String?`** — **schéma Prisma porté à v2.6** | La note de ligne **survit** au ticket suspendu comme à la vente validée ; elle est **récupérable** dans le reçu (`P3.8`) et exportable (`P4.4`) |
| 2 | `Sale.paymentMethod` (§12) était **obligatoire**, alors que l'énumération `TicketStatus` prévoit `OPEN` — le statut d'un ticket **suspendu** (`FCT-307`). Un ticket suspendu n'est **pas encaissé** : son mode de paiement n'existe qu'à la validation (`P3.8`). La seule façon de respecter le schéma aurait été d'écrire un mode **provisoire** et **faux** (`CASH`) sur chaque ticket ouvert, qui aurait été **agrégé** par toute requête d'analyse ultérieure (`P4.3`, `P4.4`) — pollution silencieuse du chiffre d'affaires | `Sale.paymentMethod` devient **nullable** (`PaymentMethod?`) — **schéma Prisma v2.6**. La contrainte de métier est portée par le **code** : un ticket `PAID` a **toujours** un mode de paiement, un ticket `OPEN` n'en a **aucun** | Plus aucune donnée **fictive** en base ; tout agrégat par mode de paiement ne peut plus compter un ticket non encaissé ; la règle « `PAID` ⇒ mode de paiement présent » est vérifiable en base (`scripts/verify-db.ts`) |


### 🔧 Corrections appliquées en v2.10

| # | Défaut constaté en v2.9 | Correctif v2.10 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `RG-008` (application automatique du prix de gros + indicateur « Prix gros appliqué ») et `FCT-309` imposent un **indicateur visuel** ; §13 (règle 3 de rendu) impose d'imprimer « **Prix gros** » entre parenthèses après le nom du produit sur le **reçu**. Le modèle `SaleItem` ne portait **aucun** indicateur : le statut « gros » ne pouvait être que **reconstitué** par égalité `unitPrice === Product.wholesalePrice`. Cette reconstitution est **fausse** dès que le **tarif du catalogue** change entre la suspension du ticket et l'impression du reçu (cas réel : le gérant renégocie un prix le soir même) — l'indicateur **disparaît** alors sur une vente réellement faite au prix de gros, et l'exigence n'est plus traçable en base | Ajout du champ **`SaleItem.isWholesale Boolean @default(false)`** — **schéma Prisma porté à v2.7**. Le statut est **figé à la suspension**, comme `unitPrice` et `unitCost` (`RG-026`) ; la reconstitution par égalité de prix devient un simple **contrôle de cohérence**, plus le **signalement** | L'indicateur « prix de gros » est **infaillible** et **auditable** ; le reçu (`P3.8`) dispose d'une source **stable**, sans dépendre du catalogue au moment de l'impression ; le contrôle de cohérence (prix appliqué = prix de gros ? si `isWholesale`) est vérifiable en base (`scripts/verify-db.ts`) |


### 🔧 Corrections appliquées en v2.11

| # | Défaut constaté en v2.10 | Correctif v2.11 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Le numéro d'un ticket **suspendu** consommait un numéro de **reçu** (`REC-YYYYMMDD-XXXX`) : la séquence des reçus était **trouée** à chaque suspension, et un ticket vendu plusieurs heures après sa suspension conservait le numéro — et la date — de la suspension. Un ticket suspendu (`status = OPEN`) n'est **pas** une vente encaissée : il ne peut pas immobiliser un numéro de reçu, d'autant que l'unicité de `Sale.invoiceNo` sert d'**idempotence** d'écriture (§4.1, `RG-001`) | `FCT-307` `RG-013` `RG-001` §13 | `Sale.invoiceNo` porte **`SUSP-YYYYMMDD-XXXX`** pour un ticket suspendu (`status = OPEN`) et **`REC-YYYYMMDD-XXXX`** pour une vente validée (`status = PAID`) — la **séquence des reçus reste contiguë** ; le ticket reprend un **nouveau** numéro de reçu au moment de la vente (`P3.8`) | La numérotation des reçus reflète l'ordre **réel** des ventes ; un ticket suspendu n'est **jamais** confondu avec une vente encaissée ; l'unicité de `Sale.invoiceNo` reste garantie |
| 2 | La date du reçu (§13, variable `{date}`) provient de `Sale.createdAt`, qui, pour un ticket repris, porte la date de **suspension** : une vente encaissée à 18 h imprimait « 10 h » sur son reçu | `RG-020` §13 `FCT-406` | Ajout du champ **`Sale.soldAt DateTime?`** — **schéma Prisma v2.8** — **nul** tant que le ticket est suspendu, renseigné à la validation ; le reçu porte `soldAt` | Le reçu porte la **date de la vente** ; la date de suspension reste conservée dans le journal d'audit (`AuditLog`, `SEC-01`) ; les analyses de chiffre d'affaires par jour (`P4.3`) s'appuient sur un **fait de vente**, non sur un horodatage de création de ligne |

### 🔧 Corrections appliquées en v2.12

| # | Défaut constaté en v2.11 | Correctif v2.12 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Le commentaire du modèle `AuditLog` (§12) présentait six valeurs d'action (`VOID_ITEM`, `CANCEL_SALE`, `OVERRIDE_DISCOUNT`, `REFUND`, `STOCK_ADJUST`, `PRICE_CHANGE`) comme une énumération, alors que le champ est un `String` libre et que l'implémentation livrée et validée utilise déjà des familles préfixées par domaine (`USER_*`, `ROLE_PERMISSION_*`, `SHIFT_*`, `CASH_*`, `SUPPLIER_*`, `TICKET_*`, `LINE_*`) | `SEC-01` `FCT-805` §12 | Le vocabulaire est déclaré **ouvert**, avec la convention **`<DOMAINE>_<ACTION>`** ; les familles utilisées sont énumérées dans le commentaire du modèle §12. **Schéma Prisma inchangé** (v2.8) — seul le commentaire evolves | Le journal d'audit reste **lisible** : les actions d'un même domaine partagent un préfixe, et la liste n'est pas figée au point d'être fausse dès la première évolution métier |

### 🔧 Corrections appliquées en v2.13

| # | Défaut constaté en v2.12 | Correctif v2.13 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `RG-008` autorise le caissier à **revenir au prix détail** sous validation PIN Manager, mais `SaleItem` ne portait que l'indicateur `isWholesale` : une ligne vendue **au prix détail sur dérogation** (`isWholesale = false`, `unitPrice` = prix détail) était **indiscernable**, après suspension et reprise, d'une ligne simplement **sous le seuil** de gros. L'indicateur figé ne portait donc qu'**une moitié** de l'information (§13 règle 3 n'imprime « (Prix gros) » que si l'indicateur est vrai) | `RG-008` `FCT-309` `SEC-01` §13 | Ajout du champ **`SaleItem.detailPriceAuthorized Boolean @default(false)`** — **schéma Prisma v2.9**. L'indicateur est **figé à la suspension**, comme `isWholesale`, `unitPrice` et `unitCost` (`RG-026`) : la dérogation **survit** à la suspension et à la reprise, et reste **auditable** ; le contrôle de cohérence en base est vérifiable (`scripts/verify-db.ts`) | Le statut « gros » et le statut « dérogé » sont **tous deux** traçables en base, dans les deux sens ; le reçu (`P3.8`) pourra distinguer une ligne au prix détail **normal** d'une ligne au prix détail **dérogée** |

### 🔧 Corrections appliquées en v2.14

| # | Défaut constaté en v2.13 | Correctif v2.14 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `FCT-401` (« Bouton géant "PAYER — X XXX FCFA" ouvrant la modale d'encaissement ») était énoncée dans le Module 4 du CDC mais **n'était rattachée à aucun livrable** de la table §16.5 : elle échappait à tout plan de réalisation, et l'écran de caisse pouvait être livré **sans** son entrée principale | `FCT-401` §16.5 | Rattachement explicite de `FCT-401` au livrable **3.15** (écran d'encaissement), aux côtés de `RG-012` et `FCT-402` — **documentation seule** : **aucune exigence nouvelle**, **aucun compteur** modifié, **schéma Prisma inchangé** (v2.9) | Le parcours de caisse — bouton PAYER, modale d'encaissement, validation, reçu — est **entièrement** couvert par le plan, sans zone grise |

### 🔧 Corrections appliquées en v2.15

| # | Défaut constaté en v2.14 | Correctif v2.15 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `RG-015` (« encours client + **montant vente** > `creditLimit` ») ne distingue pas le cas du **paiement fractionné** (`FCT-405`) : sur une vente de 10 000 FCFA payée 2 000 espèces + 8 000 crédit, la formule lirait « montant vente » = 10 000 et **bloquerait à tort** la vente alors que l'exposition réelle du client n'est que de **8 000** (la part espèces n'ouvre aucune dette). `RG-015` vise l'**encours de dette** : la lecture « montant crédité » est la seule cohérente avec ce terme | `RG-015` `FCT-404` `FCT-405` | Reformulation de `RG-015` : le contrôle porte sur le **montant crédité** du plan ; `encours client` est défini comme la somme des `totalAmount - paidAmount` des dettes **non soldées** (`PENDING`, `PARTIAL`, `OVERDUE`). Renvoi explicite dans `FCT-404` — **documentation seule** : **aucune exigence nouvelle**, **aucun compteur** modifié, **schéma Prisma inchangé** (v2.9) | Le plafond de crédit mesure l'**exposition de dette** réelle : un client qui solde une partie en espèces ne se voit pas refuser une vente pour un plafond qu'il n'a pas consommé |

### 🔧 Corrections appliquées en v2.16

| # | Défaut constaté en v2.15 | Correctif v2.16 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `FCT-408` exige la **réintégration du stock** d'une vente remboursée, mais l'énumération `MovementType` (§12) ne comportait **aucun** type de mouvement de **retour** : `ADJUSTMENT` est réservé à l'**inventaire physique** (motif obligatoire, `FCT-507`), `SALE_OUT` est la **sortie** de vente (`RG-001`). Le remboursement d'une vente n'était donc **pas traçable** en stock : impossible de distinguer « une vente reprise » d'« une vente remboursée » dans l'historique des mouvements | `FCT-408` `RG-001` `SEC-01` §12 | Ajout du type de mouvement **`SALE_CANCEL`** à l'énumération `MovementType` — **schéma Prisma v2.10** (migration `ALTER TYPE "MovementType" ADD VALUE 'SALE_CANCEL'`). Le mouvement de remboursement est **signé** (quantité **positive** = réintégration), valorisé au **prix d'achat** comme les autres sorties, et rattaché à la vente Concernée | L'historique du stock distingue désormais la **vente** (`SALE_OUT`) de son **remboursement** (`SALE_CANCEL`) ; le solde de stock reste **vérifiable** après un remboursement, et l'audit `SEC-01` peut tracer l'opération |
| 2 | `FCT-408` énonçait le remboursement sans préciser ses **effets** : le sort des **points de fidélité** gagnés par la vente, de la **dette de crédit** ouverte par la vente, et des **soldes de caisse** par mode de paiement n'était écrit nulle part — trois interdictions de corrompre la comptabilité de la boutique que le CDC laissait ouverte | `FCT-408` `FCT-702` `RG-019` `RG-025` | Précision dans `FCT-408` : le remboursement restitue les **points de fidélité** gagnés par la vente, **solde la dette de crédit** ouverte par la vente, et réintègre **chaque mode de paiement** dans son solde (espèces, `Shift.momoFloat`, `Shift.orangeFloat`). Le **remboursement partiel** d'une dette client relève de `RG-017` (`FCT-704`) — **documentation seule**, hors schéma | Un remboursement **ne laisse aucun résidu** dans la fidélité, la dette ni la caisse : les trois grandeurs restent **cohérentes** avec le fait commercial refundé, et le **remboursement partiel** reste dans son périmètre (`P4.2`) |

### 🔧 Corrections appliquées en v2.17

| # | Défaut constaté en v2.16 | Correctif v2.17 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Le format de **référence** du reçu — `TEMPLATE_RECU.md` et le bloc `§13.1` — portait un **espace ordinaire** (`U+0020`) comme séparateur de milliers, alors que la règle 1 de `§13.1` et `RG-029` imposent l'**espace insécable** (`U+00A0`), et que le reçu produit appliquait `RG-029`. Le CDC exigeait pourtant une structure « **identique octet pour octet** à `TEMPLATE_RECU.md` » : la comparaison exigeait une **tolérance** sur 9 positions, et la règle de format contredisait la règle de montant | `RG-029` `§13.1` `FCT-407` | Les 9 séparateurs de milliers du format de référence (`TEMPLATE_RECU.md` **et** bloc `§13.1`) sont des **espaces insécables** (`U+00A0`) — **documentation seule** : **aucune exigence nouvelle**, **aucun compteur** modifié, **schéma Prisma inchangé** (v2.10) | Le reçu imprimé est **identique octet pour octet** au modèle, sans aucune tolérance ; `RG-029` et le format de référence disent enfin **la même chose** |

### 🔧 Corrections appliquées en v2.18

| # | Défaut constaté en v2.17 | Correctif v2.18 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Le reçu de `§13.1` (ligne « Points fidélité : +11 (Total : 47) ») imprime le **solde de fidélité du client**, mais le modèle `Sale` (§12) ne portait que le **delta** gagné par la vente (`Sale.loyaltyPointsEarned`) : le solde affiché ne pouvait être lu que **en direct** chez le client (`Customer.loyaltyPoints`). Un reçu **réimprimé** après une autre vente du même client affichait alors un solde **différent** de celui du jour de la vente — or un reçu est une **pièce comptable** : il doit rester identique à lui-même. Même raisonnement que les corrections **v2.10** (`SaleItem.isWholesale`) et **v2.13** (`SaleItem.detailPriceAuthorized`) : un fait constaté au moment de la vente est **figé**, jamais **reconstitué** | `FCT-407` `FCT-702` `§13.1` `I18N-03` | Ajout du champ **`Sale.loyaltyPointsBalanceAfter Int?`** — **schéma Prisma v2.11** (migration `20261124061500_add_sale_loyalty_points_balance_after`) — **figé à la validation**, dans la **même transaction** que la vente (`RG-001`), au même titre que `loyaltyPointsEarned`. Le reçu imprimé lit ce **solde figé** ; le solde **courant** du client ne sert qu'au **carnet** (`P4.1`) et au **dashboard** (`P4.3`). Le champ est **nul** tant que la vente n'a produit **aucun** point (pas de client, ou fidélité nulle) : la ligne de fidélité n'est de toute façon imprimée que si des points ont été gagnés | Un reçu réimprimé est **rigoureusement identique** à celui du jour de la vente, et le total de points acquis par le client à cette date reste **vérifiable en base** |

### 🔧 Corrections appliquées en v2.19

| # | Défaut constaté en v2.18 | Correctif v2.19 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `FCT-408` exigeait le remboursement d'une vente mais ne fixait ni le **tiroir** (le shift courant ou celui de la vente ?), ni le **traitement dans les agrégats** (une vente remboursée compte-t-elle encore dans le CA ? dans la caisse ?), ni la **destination du stock rendu** (l'invariant « Σ lots = stock » interdisait de réintégrer sans lot) | `FCT-408` `RG-022` `RG-025` `RG-001` `SEC-01` | Trois précisions : ① l'argent rendu sort du **shift courant** via un mouvement `ShiftCashMovement` de type **`REFUND`** ; ② la vente remboursée **sort du chiffre d'affaires** mais **reste dans l'agrégat de caisse** de son shift d'origine ; ③ le stock rendu est versé dans un **lot de restitution** à **péremption fournie par l'opérateur**. Route `/pos/refunds` rattachée à la permission `checkout` (`§16.11`). **Documentation seule** — **aucune exigence nouvelle**, **aucun compteur** modifié, **schéma Prisma inchangé** (v2.11) | Un remboursement est **vérifiable de bout en bout** : la caisse balance, le chiffre d'affaires ne Ment pas, et le stock rendu est **localisé** dans un lot identifié |

### 🔧 Corrections appliquées en v2.20

### 🔧 Corrections appliquées en v2.28

| # | Défaut constaté en v2.27 | Correctif v2.28 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | La liste de `SEC-01` était **fermée** : elle visait les **sorties** (annulation, remise > 10 %, ouverture du tiroir, ajustement de stock, modification de prix, remboursement) mais **pas** l'**entrée** de marchandise. La réception de lot faite à la main augmentait le stock et créait de la valeur **sans** trace dans `AuditLog` — seule **entrée de valeur** non tracée, alors que toutes les sorties l'étaient : l'asymétrie est un **défaut de conception**, vecteur du « **stock fantôme** ». `FCT-505` ne disait rien de la traçabilité de la réception | **Documentation seule** : ① `SEC-01` complété — « **réception de stock** (entrée de lot ou de bon de commande) » ; ② `FCT-505` complété par la **règle normative** : trace `AuditLog` action **`STOCK_IN`**, écrite **dans la même transaction** que le mouvement de stock (`RG-001`, `NFR-03`), détail en **liste blanche**, réception **consultable** dans le journal (`FCT-805`) ; ③ **précision de périmètre** : `PACK_BREAKDOWN` n'est **pas** une entrée de valeur ⇒ **pas** d'entrée `STOCK_IN` · **aucun changement de schéma** · **aucune exigence nouvelle** · **aucun compteur modifié** (133 exigences · 16 `AC`) | Le **stock fantôme** devient **imputable** : chaque entrée porte auteur, quantité, coût et stock avant/après, **dans la transaction** qui l'écrit |

### 🔧 Corrections appliquées en v2.27

| # | Défaut constaté en v2.26 | Correctif v2.27 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | La **matrice de couverture §16.9** n'était plus cohérente avec elle-même : la famille `FCT` comptait **55** exigences (les **13** `FCT-107`→`FCT-119` de l'amendement v2.6 n'y étaient énumérées nulle part) et la somme des totaux par famille (**120**) ne redevenait pas les **133** annoncés — la recette `P6.1` l'a constaté | **Documentation seule** : `FCT` **55 → 68**, `P1` **6 → 19**, total par phase `P1` **37 → 32** (32 + 19 + 50 + 22 + 10 = **133**), détail `P1` complété par `FCT-107`…`FCT-119`, **note de comptage** explicite sur les 5 identifiants de `P1.5` comptés une seule fois · **garde-fou** `npm run quality:coverage` | La couverture des **133 exigences** est **vérifiable par le code** : le CDC et la matrice de couverture ne peuvent plus diverger silencieusement |

### 🔧 Corrections appliquées en v2.26

| # | Défaut constaté en v2.25 | Correctif v2.26 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `FCT-903` exige la poussée des ventes hors-ligne avec résolution de conflit « dernier horodatage gagne », mais ne fixe **ni** l'identité de la vente poussée, **ni** l'instant qui arbitre le conflit, **ni** le sort d'une ligne refusée ; le modèle `Sale` (§12) ne portait **aucune** clé d'idempotence — une poussée **interrompue** (réponse perdue) créait un **doublon** de vente et un **double** décrément de stock | **Schéma Prisma v2.16** — `Sale.offlineLocalId String? @unique` (migration `20261126094500_add_sale_offline_local_id`, **appliquée**) + **8 règles normatives** portées à `FCT-903` : clé d'idempotence **figée** · instant de la vente = `soldAt` (horodatage serveur de la synchronisation conservé **séparément** dans `createdAt`) · conflit de stock tranché par le **fait le plus récent** · vente **partiellement** enregistrée avec **écart explicite** (au caissier + `AuditLog` `OFFLINE_SALE_PARTIAL`) · rattachement au shift clos **après** l'instant de la vente · poussée **chronologique** · prix et marges **recalculés par le serveur** · **aucune** dette locale | La synchronisation est **idempotente** et **honnête** : une coupure réseau ne double pas le chiffre d'affaires, et un conflit de stock est **visible**, chiffré et tracé — jamais absorbé |

### 🔧 Corrections appliquées en v2.25

| # | Défaut constaté en v2.24 | Correctif v2.25 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Le modèle `Expense` (§12) ne prévoyait **aucun** mécanisme de correction d'une **erreur de saisie**, et le CDC ne fixait **aucune** règle d'**immuabilité** de la dépense : une dépenseрегиée à tort (montant erroné) ne pouvait être ni corrigée, ni annulée — le registre devenait faux **définitivement** | **Schéma Prisma v2.15** — ajout du modèle **`ExpenseCounterpass`** (migration `20261125201906_add_expense_counterpass`, **appliquée**) + **règle normative** en 6 points : la dépense n'est **jamais** modifiée ni supprimée ; sa correction est une **écriture d'annulation append-only** portant un **motif** ; la contre-passation est **totale** ; une dépense contre-passée est **exclue** des charges, du seuil et du bénéfice net ; l'écriture originale **reste visible** (statut « contre-passée ») ; l'auteur est **figé** et l'action **tracée** dans `AuditLog` | Une erreur de saisie est **corrigeable** sans **détruire** l'historique : le registre reste **auditable** et les agrégats du tableau de bord ne sont **jamais** faussés par une écriture annulée |

### 🔧 Corrections appliquées en v2.24

| # | Défaut constaté en v2.23 | Correctif v2.24 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | L'énumération des catégories de dépense du §12 (`Expense.category`) ne comptait que **six** valeurs et **ometait « Ration »**, alors que `FCT-801` en exige **sept** — la seule liste du modèle était donc **plus restrictive** que l'exigence | **Documentation seule** : « Ration » ajoutée à l'énumération du commentaire de `Expense.category`, avec rattachement à `FCT-801` — **aucun changement de schéma** | La saisie des dépenses suit `FCT-801` à la lettre ; le §12 ne peut plus être lu comme une restriction non voulue |

### 🔧 Corrections appliquées en v2.23

| # | Défaut constaté en v2.22 | Correctif v2.23 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Les quatre modèles de relance WhatsApp de `§13.2` n'étaient pas **normatifs** (rien n'imposait l'identité octet pour octet du message produit) et les **valeurs** à substituer n'étaient pas définies (`{prenom}` sans champ de prénom dans le modèle, `{montant}` avec ou sans devise, `{dateEcheance}` ambigu en anglais, `{telephone}` face au repère masqué de la boutique) | **Documentation seule** : modèles déclarés **normatifs** (identité octet pour octet, valeurs substituées) + table de **substitutions** et règle d'**omission** de la phrase contenant `{telephone}` quand le téléphone de la boutique est absent ou masqué | Le message est **prouvé** par une comparaison octet pour octet avec le CDC, extrait à l'exécution ; aucune reformulation ni omission ne peut passer inaperçue |


### 🔧 Corrections appliquées en v2.22

| # | Défaut constaté en v2.21 | Correctif v2.22 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `FCT-704` exige des **remboursements échelonnés** « avec mode de paiement + reçu de remboursement » et `RG-017` les autorise **partiels**, mais ne fixe ni les **conditions** de l'opération (caisse ouverte ? modes admis ? borne du montant ? effet sur le **flottant** mobile et sur le **tiroir** ? statut de la dette ? traçabilité ?), ni le **format** du **reçu de remboursement**, ni le **sort du solde restant dû** imprimé — laissé entièrement à l'implémentation, alors que l'opération touche la **caisse** (l'argent du client entre dans un tiroir : il doit être **compté** à la clôture, sinon faux écart), que le reçu est une **pièce comptable** remise au client, et que le solde restant dû, **reconstitué** à l'affichage, rendrait le reçu **faux** après un remboursement ultérieur — le défaut que la correction **v2.18** a supprimé pour le solde de fidélité | **Précisions d'exécution** dans `FCT-704` (caisse **ouverte** ; modes **CASH / MoMo / Orange Money** ; **référence obligatoire** en mode mobile ; montant **borné** par le solde restant dû ; statut `PARTIAL` / `PAID` ; `OVERDUE` **calculé** et jamais écrit ; **flottant** MoMo/OM incrémenté ; espèces par un mouvement `PAY_IN` au **motif** nommant client et dette, donc **compté** dans `expectedCash` **sans modifier la formule** `RG-022` ; action d'audit `DEBT_PAYMENT_RECORDED`) + **nouveau paragraphe `§13.4`** « Reçu de remboursement » (42 colonnes, en-tête et pied **bilingues**, montant + mode + référence + **solde restant dû**) — `TEMPLATE_RECU.md` (reçu de **vente**) **inchangé** + **deux nouveaux champs** sur `DebtPayment` (schéma Prisma **v2.14**, migrations appliquées) : `remainingAfter` — le **solde restant dû** est **figé** à l'écriture, donc **relu en base** ; `userId` + relation `user` — le **caissier** est **figé** sur la pièce comptable (comme `Sale.cashierId`), donc le reçu ne dépend **plus** du journal d'audit | Le remboursement d'une dette est **atomique** (dette + paiement + caisse + flottant + audit dans **une seule transaction**) et **vérifiable** ; l'argent du client est **compté** à la clôture, sans faux écart ; le client repart avec une **pièce comptable** lisible et **immuable** (une réimpression est **rigoureusement identique**) ; la **formule** `RG-022` et le module caisse restent **inchangés** (aucun dépôt d'un autre agent touché) |


### 🔧 Corrections appliquées en v2.21

| # | Défaut constaté en v2.20 | Correctif v2.21 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `FCT-702` exige la **conversion en remise à la caisse**, mais `Sale` (§12) ne portait ni les points **consommés** (reconstituables, donc instables en réimpression — le défaut de la correction **v2.18**) ni l'effet d'un remboursement sur ces points | Ajout de **`Sale.loyaltyPointsRedeemed Int @default(0)`** (**schéma Prisma v2.12**, migration appliquée) — **figé à la validation**, dans la **même transaction** que la vente ; le solde figé `loyaltyPointsBalanceAfter` devient le solde **après** gain **et** débit ; `Sale.discountAmount` inclut la conversion ; `FCT-408` restitue les points consommés ; reçu `§13.1` : **ligne conditionnelle** « Dont fidélité » (`TEMPLATE_RECU.md` inchangé) | La conversion de fidélité est **vérifiable en base** et le reçu **réimprimé est identique** ; un remboursement ne fait **pas perdre** les points consommés |


| # | Défaut constaté en v2.19 | Correctif v2.20 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | Les écrans de la **phase 4** (carnet clients, paramètres de fidélité) n'étaient rattachés à **aucune** permission dans `§16.11` | `FCT-701` `FCT-702` `FCT-703` | Ajout de **2 lignes** : `/customers` → **`debts`** · `/admin/settings` → **`settings`** — **documentation seule**, **aucun compteur** modifié, **schéma Prisma inchangé** (v2.11) |

---

## 1️⃣4️⃣ DONNÉES D'AMORÇAGE (SEED)

> Jeu de données initiales exécuté par `prisma db seed`. **Idempotent** : ré-exécutable sans
> dupliquer les lignes (upsert par code-barres, par téléphone client, par nom de catégorie).

### 14.1. Principes

| # | Principe |
| :--- | :--- |
| 1 | Le seed reproduit **exactement** le scénario du reçu de référence (`TEMPLATE_RECU.md`, §14.8) — **catalogue de démonstration compris** : le seed de production n'amorce **aucun produit** (§14.5) ; le catalogue de démonstration est **chargé à la demande** (`npm run db:seed:demo`) par la recette, puis **purgé** (`npm run db:purge-demo`) |
| 2 | Les **PIN sont hashés en bcrypt** (`FCT-106`) — le tableau ci-dessous ne montre que les PIN en clair, à titre de documentation |
| 3 | ⚠️ **PIN de démonstration** : ils doivent être changés avant toute mise en production |
| 4 | Les stocks et lots sont initialisés à des valeurs réalistes pour un quartier au Cameroun — **aucune dette ni donnée de tiers n'est amorcée** (ni client, ni fournisseur, ni dette client, ni dette fournisseur) : les tiers sont saisis dans l'application (`FCT-601`, `FCT-701`) |
| 5 | Un produit détail volontairement **en rupture** est fourni pour tester la décomposition carton→détail (`RG-002`) |
| 6 | Un lot à **J-30** est fourni pour tester l'alerte de péremption (`RG-007`) |
| 7 | Le **seed n'amorce aucun client** : la relance bilingue (`I18N-03`, `FCT-705`) se vérifie sur un client **créé pour la recette**, dont la langue préférée est choisie à la saisie |

### 14.2. Utilisateurs

| Rôle | Nom | Identifiant | PIN démo | Mot de passe démo | Langue |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `ADMIN` | Admin Kwamé | `admin@kwame.cm` | `1234` | `Admin@2026` | FR |
| `MANAGER` | Marie Fotso | `marie@kwame.cm` | `1111` | — | FR |
| `CASHIER` | Jean Bikoi | `jean@kwame.cm` | `2222` | — | FR |

> Le seed amorce **un compte par rôle** (`ADMIN` · `MANAGER` · `CASHIER`) : les autres employés sont créés dans l'écran « Utilisateurs / employés » (`FCT-107`→`FCT-113`, `§16.11`). La **bascule FR/EN** se vérifie par le sélecteur de langue permanent de l'interface (`CTX-07`, `I18N-01`) — elle ne dépend d'aucun compte de démonstration.

> Le **mot de passe démo** n'existe que pour l'`ADMIN` (rôle `ADMIN`) : c'est l'identifiant de
> connexion par **email + mot de passe** de `FCT-102`. Il est stocké **hashé en bcrypt** dans
> `User.passwordHash` (amendement v2.4) ; le tableau ci-dessus ne montre que la valeur en clair,
> à titre de documentation. ⚠️ **À changer avant toute mise en production** (comme les PIN).

`register` : une caisse `Caisse 1` — **active**, **aucun shift ouvert** au démarrage (le caissier ouvre son shift avec son fond de caisse, `RG-020`). Le seed ne crée **aucune** caisse supplémentaire : une caisse fantôme polluerait l'historique et le Rapport Z (`FCT-206`).

### 14.3. Catégories (5)

| `nameFr` | `nameEn` | Emoji | Couleur | Rôle |
| :--- | :--- | :---: | :--- | :--- |
| Boulangerie | Bakery | 🥖 | `#F59E0B` (Ambre) | Frais de boulangerie |
| Frais | Fresh Dairy | 🥛 | `#10B981` (Émeraude clair) | Chaîne du froid |
| Épicerie | Grocery | 🌾 | `#059669` (Vert Émeraude) | Sec, base de l'épicerie |
| Boissons | Beverages | 🍾 | `#FBBF24` (Ambre clair) | Liquides, sucreries |
| Ménage | Household | 🧴 | `#1E293B` (Ardoise OLED) | Hygiène, entretien |

> Les couleurs de catégorie restent dans la famille de palette définie par `UI-03`
> (Vert Émeraude `#059669`, Ambre `#F59E0B`, Noir OLED `#09090B`) — le Noir OLED `#09090B` est
> réservé au Mode ENEO Outage et ne doit pas être utilisé comme couleur de catégorie.

### 14.4. Matrice de permissions par défaut (rôle → permission)

> Matrice **de référence** issue de `FCT-104` (rôles) et `FCT-105` (routes protégées) — **modifiable** par
> l'`ADMIN` depuis `/admin/roles` (`FCT-115`). Elle est amorcée par le **seed** (§14) et constitue l'état
> initial de la base ; toute modification ultérieure est **tracée** (`FCT-118`).

| Permission | `ADMIN` | `MANAGER` | `CASHIER` | Droit métier |
| :--- | :---: | :---: | :---: | :--- |
| `checkout` | ✔ | ✔ | ✔ | Caisse : panier, encaissement |
| `debts` | ✔ | ✔ | ✔ | Dettes clients et relance |
| `stock` | ✔ | ✔ | — | Produits, lots, inventaire |
| `purchases` | ✔ | ✔ | — | Achats, fournisseurs, dettes fournisseurs |
| `discounts` | ✔ | ✔ | — | Remises (dont > 10 % avec PIN Manager) |
| `cashClose` | ✔ | ✔ | — | Ouverture / fermeture de caisse, Pay-In/Out |
| `reports` | ✔ | ✔ | — | Rapports, Rapport Z, historique |
| `management` | ✔ | ✔ | — | Accès à l'administration (`/admin/*`), validations |
| `users` | ✔ | — | — | Gestion des utilisateurs / employés (écriture) |
| `settings` | ✔ | — | — | Paramètres de la boutique |
| `cashRegisters` | ✔ | — | — | Gestion des caisses (création, renommage, désactivation, réactivation) |

> Lecture de `FCT-104` : `ADMIN` = tout · `MANAGER` = validations + rapports (et caisse/dettes) ·
> `CASHIER` = caisse + dettes. Le `MANAGER` **voit** `/admin/users` (permission `management`) mais n'y
> écrit pas (permission `users` absente) — cohérent avec `FCT-112`.

### 14.5. Produits (0 amorcés — le catalogue de démonstration est chargé à la demande)

> Le seed d'amorçage n'amorce **aucun produit** : le catalogue de la boutique réelle est
> **saisi par le gérant** dans l'application (`FCT-502`, écran `/inventory`). L'amorçage
> installe l'**état de production** de la boutique — 5 catégories, 3 comptes, 21 permissions,
> 1 caisse, les réglages et 3 charges.
>
> Les **20 produits** et les **7 lots** du tableau ci-dessous sont le **référentiel de la
> recette** : ils sont **isolés** dans un module pur (`prisma/data/demo-catalogue.ts`) et
> **chargés à la demande** — `npm run db:seed:demo` les installe (idempotent, upsert par
> code-barres), `npm run db:purge-demo` les retire (la purge ne touche **jamais** un produit
> saisi par le gérant). Le contrôle propre au catalogue est `npm run db:verify:demo`.
>
> `Coût` = `costPrice`, `Détail` = `sellPrice`, `Gros` = `wholesalePrice`,
> `Seuil` = `wholesaleMinQty`, `Stock` = `currentStock`, `Alerte` = `alertThreshold`.
> Les quantités décimales sont autorisées (`RG-014`) : les produits vendus au kilo sont en `kg`.

| # | Produit | Catégorie | Unité | Coût | Détail | Gros | Seuil | Stock | Alerte | Code-barres |
| :--- | :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| 1 | Riz Dinor 5kg | Épicerie | sac | 3 200 | 3 800 | — | 10 | 40 | 5 | 6134001234501 |
| 2 | Huile Palme 1L | Épicerie | L | 950 | 1 100 | 1 050 | 12 | 60 | 8 | 6134001234502 |
| 3 | Lait Nido (boîte) | Frais | boîte | 290 | 350 | 320 | 10 | **0** | 6 | 6134001234503 |
| 4 | Carton Nido (24 boîtes) | Frais | carton | 6 500 | 7 200 | 6 900 | 4 | 12 | 3 | 6134001234504 |
| 5 | Maggi Cube x100 | Épicerie | paquet | 1 800 | 2 100 | — | 10 | 25 | 4 | 6134001234505 |
| 6 | Sucre 1kg | Épicerie | kg | 620 | 750 | 700 | 10 | 35 | 6 | 6134001234506 |
| 7 | Sel de Guérewol 1kg | Épicerie | kg | 280 | 400 | — | 10 | 45 | 8 | 6134001234507 |
| 8 | Riz parfumé 25kg | Épicerie | sac | 14 000 | 16 500 | 15 500 | 4 | 8 | 2 | 6134001234508 |
| 9 | Huile 5L | Épicerie | bidon | 4 500 | 5 400 | 5 100 | 6 | 18 | 3 | 6134001234509 |
| 10 | Baguette de pain | Boulangerie | pièce | 100 | 150 | — | 12 | 60 | 15 | 6134001234510 |
| 11 | Pain de mie 500g | Boulangerie | paquet | 1 250 | 1 600 | 1 500 | 6 | 14 | 4 | 6134001234511 |
| 12 | Croissant | Boulangerie | pièce | 180 | 250 | — | 12 | 30 | 8 | 6134001234512 |
| 13 | Yaourt 500ml | Frais | pot | 300 | 400 | 370 | 10 | 22 | 6 | 6134001234513 |
| 14 | Fromage râpé 200g | Frais | sachet | 1 100 | 1 400 | — | 8 | 9 | 3 | 6134001234514 |
| 15 | Tomates fraîches | Frais | kg | 250 | 400 | — | 10 | 18 | 5 | 6134001234515 |
| 16 | Pommes de terre | Frais | kg | 200 | 320 | — | 10 | 50 | 10 | 6134001234516 |
| 17 | Bière Flag 33cl | Boissons | bouteille | 350 | 500 | 450 | 12 | 48 | 12 | 6134001234517 |
| 18 | Sucrerie 33cl | Boissons | bouteille | 150 | 250 | — | 12 | 60 | 15 | 6134001234518 |
| 19 | Eau 1,5L | Boissons | bouteille | 200 | 300 | — | 12 | 72 | 18 | 6134001234519 |
| 20 | Gaz 12kg | Épicerie | bouteille | 5 200 | 6 500 | 6 200 | 4 | 6 | 2 | 6134001234520 |

**Relation carton → détail (test `RG-002`)**

| Parent | `isParentPack` | `childProductId` | `packSize` | Enfant |
| :--- | :---: | :--- | ---: | :--- |
| Carton Nido (24 boîtes) #4 | `true` | Lait Nido (boîte) #3 | **24** | Lait Nido (boîte) #3 |

> Avec ce jeu de données : ajouter « Lait Nido (boîte) » en caisse, dont le stock est **0**,
> déclenche la décomposition automatique `-1 carton` (lot `LOT-NIDO-001` : 12 → 11) / `+24 unités`
> avec mouvement `PACK_BREAKDOWN`, et la vente se poursuit normalement.

**Lots de départ (`ProductBatch`)**

| Produit | N° de lot | Quantité | Péremption | Effet attendu |
| :--- | :--- | ---: | :--- | :--- |
| Carton Nido (24 boîtes) #4 | `LOT-NIDO-001` | 12 | **J-30** (date du jour + 30 j) | Affiche l'alerte de péremption `RG-007` ; la décomposition carton→détail prélève 1 carton de ce lot |
| Riz Dinor 5kg #1 | `LOT-DINOR-001` | 40 | J+180 | Consommation FEFO normale |
| Huile Palme 1L #2 | `LOT-HUILE-001` | 60 | J+240 | Consommation FEFO normale |
| Yaourt 500ml #13 | `LOT-YAOURT-001` | 22 | J+20 | Consommation FEFO normale |
| Fromage râpé 200g #14 | `LOT-FROMAGE-001` | 9 | J+12 | Consommation FEFO normale |
| Tomates fraîches #15 | `LOT-TOMATE-001` | 18 | J+7 | Consommation FEFO — **lot soldé en premier** |
| Pommes de terre #16 | `LOT-POMME-001` | 50 | J+45 | Consommation FEFO normale |

> **Invariants de stock du jeu d'amorçage**
> 1. Tout produit **portant un lot** vérifie `Σ (quantités des lots) = currentStock`.
> 2. Tout produit **périssable** (catégorie `Frais`) en stock porte **au moins un lot**
>    (`RG-005`) et se vend en **FEFO** (`RG-006`) — le lot le plus proche de la péremption
>    (`LOT-TOMATE-001`, J+7) est donc soldé en premier.
> 3. **Exception documentée** : `Lait Nido (boîte)` #3 est à **0 boîte loose** et ne porte
>    **pas** de lot propre — les 24 boîtes sont physiquement **dans les cartons**, suivies par
>    `LOT-NIDO-001`. La décomposition carton→détail prélève 1 carton sur ce lot et crée
>    **24 unités loose** qui héritent de sa date de péremption.

### 14.6. Clients (0 — aucun client amorcé)

> Le seed d'amorçage ne crée **aucun client** : les clients, leurs plafonds de crédit
> (`FCT-701`), leurs dettes et leurs points de fidélité sont saisis dans l'application.
> La base démarre donc avec **0** client et **0** dette client — le carnet de dettes
> (`FCT-704`) et la relance WhatsApp (`FCT-705`) s'exercent sur les clients **réellement
> enregistrés** par le gérant, dont la langue préférée est choisie à la saisie
> (`I18N-03`).

### 14.7. Dépenses d'amorçage

| Titre | Catégorie | Montant | Date |
| :--- | :--- | ---: | :--- |
| Loyer du shop | Loyer | 25 000 | 1er du mois courant |
| Facture ENEO | ENEO | 12 500 | 5 du mois courant |
| Facture Camwater | Camwater | 3 000 | 5 du mois courant |

> Ces charges fixes alimentent le calcul du **seuil de rentabilité mensuel**
> (`charges fixes / taux de marge brute`, `RG-027`).

### 14.8. Scénario de démonstration (recette)

Le jeu de données est calibré pour reproduire **au FCFA près** le reçu de référence de `TEMPLATE_RECU.md` :

> Le scénario suppose **un client** (vente à Points fidélité) : le seed n'en amorce aucun
> (§14.6) — la recette le **crée** au préalable (nom, téléphone, langue préférée, plafond
> de crédit). Il suppose aussi le **catalogue de démonstration** : le seed n'amorce aucun
> produit (§14.5) — la recette le **charge** (`npm run db:seed:demo`) avant de jouer le
> scénario, puis le **purge** (`npm run db:purge-demo`). Les montants, eux, sont
> **inchangés** : le reçu de référence (`TEMPLATE_RECU.md`) reste reproduit au FCFA près.

| Ligne | Calcul | Montant |
| :--- | :--- | ---: |
| Riz Dinor 5kg | 2 × 3 800 (détail) | 7 600 |
| Huile Palme 1L | 1 × 1 100 (détail) | 1 100 |
| Lait Nido (boîte) | 10 × 320 (**prix gros**, seuil 10 atteint) | 3 200 |
| Décomposition carton→détail | stock Nido = 0 → `-1 carton` (lot `LOT-NIDO-001` 12 → 11) / `+24 unités` (mouvement `PACK_BREAKDOWN`) | — |
| **Sous-total** | | **11 900 FCFA** |
| Remise ticket | −400 (sous le seuil de 10 % → pas de PIN Manager) | −400 |
| **TOTAL** | | **11 500 FCFA** |
| Paiement | Cash 15 000 | 15 000 |
| **Rendu** | 15 000 − 11 500 | **3 500 FCFA** |
| Points fidélité | ⌊11 500 / 1 000⌋ = 11 (client de recette créé pour le scénario : 0 → 11) | +11 |
| **Coût de revient** | 2 × 3 200 + 1 × 950 + 10 × 290 | 10 250 |
| **Marge brute** | (3 800 − 3 200) × 2 + (1 100 − 950) × 1 + (320 − 290) × 10 | 1 650 |
| **Marge nette** | 11 500 − 10 250 (remise de 400 déduite, `RG-026`) | **1 250 FCFA** |

### 14.9. Exécution

```bash
npx prisma db seed        # ou : npm run db:seed
```

| Contrôle | Attendu |
| :--- | :--- |
| Seed rejoué 3 fois | Aucune erreur, aucun doublon (idempotent) |
| Comptage produits | **0 produit**, 5 catégories, **0 fournisseur, 0 client**, **3 utilisateurs** |
| `prisma validate` | 0 erreur |

### 14.10. Fournisseurs (0 — aucun fournisseur amorcé)

> Le seed d'amorçage ne crée **aucun fournisseur** : les fournisseurs (`FCT-601`), leurs
> **soldes d'ouverture** et leurs dettes (`FCT-603`, `RG-030`) sont saisis dans
> l'application. La base démarre donc avec **0** fournisseur et **0** dette fournisseur —
> le grand livre des dettes fournisseurs reste **pleinement fonctionnel** (il se remplit à
> la réception des bons de commande et au règlement des dettes).
>
> Les **produits** amorcés (§14.5) sont **sans fournisseur** (`Product.supplierId` nul) :
> le fournisseur d'un produit est renseigné par le gérant.

---

## 1️⃣5️⃣ CRITÈRES D'ACCEPTATION & RECETTE

> 📄 **Ce document est externalisé dans le fichier `CRITERES_ACCEPTATION.md`** (16 critères,
> 7 domaines, checklist de recette, journal de recette et sign-off).
> Il fait partie intégrante du présent CDC et le complète : le CDC définit **ce qui** doit
> être fait, le fichier de recette définit **comment** on vérifie que c'est fait.

**Rappel des 16 critères de recette**

| ID | Critère | Domaine |
| :--- | :--- | :--- |
| `AC-01` | Vente complète (scan → panier → split Cash+MoMo → reçu) en moins de 30 secondes | Caisse |
| `AC-02` | Ticket suspendu puis repris à l'identique | Caisse |
| `AC-03` | Décomposition automatique carton → détail déclenchée sur vente en rupture | Stock |
| `AC-04` | Prix de gros appliqué automatiquement au seuil | Stock |
| `AC-05` | Vente à crédit bloquée au-delà du plafond | Crédit |
| `AC-06` | Fermeture de caisse à l'aveugle + rapport Z avec écart | Caisse |
| `AC-07` | Remise > 10 % refusée sans PIN Manager + trace dans AuditLog | Sécurité |
| `AC-08` | Relance WhatsApp ouverte avec message pré-rempli dans la langue du client | Crédit |
| `AC-09` | 5 ventes réalisées hors-ligne, synchronisées sans perte au retour réseau | Offline & PWA |
| `AC-10` | Bascule FR/EN instantanée sur tout l'écran de caisse | Bilinguisme |
| `AC-11` | Alerte péremption J-30 visible | Stock |
| `AC-12` | Marge nette du dashboard cohérente avec une vente test connue | Analytics & Qualité |
| `AC-13` | Application installée en PWA sur Android + mode ENEO Outage fonctionnel | Offline & PWA |
| `AC-14` | Aucun `// TODO` ni placeholder dans le code livré | Analytics & Qualité |
| `AC-15` | Gestion des utilisateurs / employés complète et tracée (création, rôle, désactivation, PIN, mot de passe) | Sécurité |
| `AC-16` | Permissions de rôle configurables : ajout/retrait par l'ADMIN, appliqués par le middleware, tracés | Sécurité |

> ⚠️ **Règle de couverture** : ces 16 critères sont le **noyau bloquant** de la recette
> (voir `CRITERES_ACCEPTATION.md` §1). Ils sont complétés par la **matrice de couverture des
> 149 exigences** ci-dessous : une exigence non couverte par `AC-xx` doit être vérifiée
> par le test unitaire ou la démonstration de phase correspondante.

---

## 1️⃣6️⃣ FEUILLE DE ROUTE DE DÉVELOPPEMENT (PHASES 1 → 9)

### 16.1. Règles de conduite

| # | Règle |
| :--- | :--- |
| 1 | **Une phase à la fois.** À la fin de chaque phase : livrable → **point de validation** → **attente de confirmation explicite** avant d'engager la phase suivante |
| 2 | Le projet reste **buildable à chaque phase** (`npm run build` sans erreur) et démontrable |
| 3 | **Zéro placeholder, zéro `// TODO`** dans le code livré (`NFR-05`) |
| 4 | Chaque exigence livrée est **traçable** : identifiant `RG-`/`FCT-`/`NFR-`/`UI-`/`I18N-`/`SEC-`/`CTX-` cité dans le rapport de phase |
| 5 | Toute divergence avec le CDC est **remontée avant implémentation**, jamais interprétée (`MASTER_PROMPT`, SOURCE DE VÉRITÉ) |

### 16.2. Vue d'ensemble

| Phase | Intitulé | Modules FCT | Exigences livrées |
| :--- | :--- | :--- | ---: |
| **1** | Socle technique & fondations | Module 1 | 32 |
| **2** | Inventaire, stock & prix | Modules 5, 6 | 19 |
| **3** | Terminal POS, caisse & encaissement | Modules 2, 3, 4 | 50 |
| **4** | Clients, dettes, dépenses & analytics | Modules 7, 8 | 22 |
| **5** | Offline, PWA & synchronisation | Module 9 | 10 |
| **6** | Recette, durcissement & livraison | Transverse | 133 (revue complète) |
| **7** | Durcissement métier & ergonomie de terrain (réserves de recette) | Transverse | 0 (corrections transverses) |
| **8** | Fiabilisation & closure | Transverse | 0 (corrections transverses) |
| **9** | Migration `next` 16.x | Transverse | 0 (pile imposée — revalidation) |

> **Phases 7 → 9** : ouvertes **après** la livraison des phases 1 → 6, **sur mandat
> explicite du chef de projet** (30/11/2026 · 03/12/2026 · 12/12/2026) — voir
> **§ 16.10**. Elles ne créent **aucune** exigence nouvelle : le compteur global
> reste à **133** exigences et **16** critères `AC`.


### 16.3. PHASE 1 — Socle technique & fondations

**Objectif** : un projet Next.js fonctionnel, typé, bilingue, connecté à PostgreSQL, installable, avec l'authentification opérationnelle et la gestion des utilisateurs/employés.

| # | Livrable | Exigences | Détail |
| :--- | :--- | :--- | :--- |
| 1.1 | Initialisation Next.js 16.4.6 (App Router, React 19) + TypeScript strict + Tailwind + Shadcn UI + Lucide | `§4` | `strict: true`, `noUncheckedIndexedAccess` |
| 1.2 | Schéma Prisma **v2.14** + migration initiale + seed `§14` | `§12` | `prisma validate` = 0 erreur |
| 1.3 | Helper `formatFCFA()` (milliers, espace insécable, sans décimales) | `RG-029` | Utilisé partout |
| 1.4 | i18n `next-intl` : `/locales/fr.json` + `/locales/en.json` + `LanguageSwitcher` 🇫🇷/🇬🇧 | `I18N-01` `I18N-02` `I18N-04` | Bascule sans rechargement |
| 1.5 | Design system claymorphic : tokens, ombres 3D, boutons ≥ 48 px | `UI-01` `UI-03` `UI-04` `NFR-07` | WebP pour les visuels 3D in-app, pas de Three.js (`UI-02`) — icônes PWA en PNG (`UI-01`) |
| 1.6 | Auth : PIN 4-6 chiffres (bcrypt) + email/mot de passe Admin + session JWT | `FCT-101` `FCT-102` `FCT-106` `NFR-04` | Pavé tactile géant |
| 1.7 | Rôles `ADMIN` / `MANAGER` / `CASHIER` + middleware de protection des routes | `FCT-104` `FCT-105` `SEC-05` | `/pos`, `/debts` ; `/admin/*`, `/analytics`, `/inventory`, `/suppliers` |
| 1.8 | Bascule rapide de caissier ≤ 2 s sans fermer la session | `FCT-103` | — |
| 1.9 | Shell responsive : Bottom Navigation mobile + dual-panel desktop | `UI-07` `UI-08` | — |
| 1.10 | PWA : manifest, icône (**PNG** 192/512 + `maskable`), splash (**PNG**), **Serwist** (`@serwist/next`, `src/app/sw.ts` en `injectManifest`) | `FCT-901` `UI-09` | Installable Android/Desktop · garde-fous `§4.1` |
| 1.11 | **Gestion des utilisateurs / employés** (CRUD, rôle, désactivation, PIN, mot de passe, `AuditLog`) | `FCT-107`→`FCT-113` `SEC-01` | Réservée à l'`ADMIN` (`MANAGER` en lecture seule) · auto-protection du dernier `ADMIN` |
| 1.12 | **Permissions de rôle configurables** : catalogue de permissions, matrice rôle → permission stockée en base et modifiable par l'`ADMIN`, application via la session JWT, garde-fou d'auto-protection, `AuditLog`, écran `/admin/roles` | `FCT-114`→`FCT-119` `SEC-01` | Matrice par défaut `§14.4` · route → permission `§16.11` |

**Point de validation P1**
- [ ] `npm run build` sans erreur, `npm run lint` sans avertissement, `tsc --noEmit` = 0 erreur
- [ ] `npx prisma validate` = 0 erreur ; migration appliquée ; seed rejoué 3 fois sans doublon
- [ ] Connexion PIN fonctionnelle pour les 3 utilisateurs du seed (1 `ADMIN` · 1 `MANAGER` · 1 `CASHIER`) · bascule FR/EN vérifiée par le sélecteur de langue (`CTX-07`)
- [ ] CRUD utilisateurs (création, rôle, désactivation, PIN, mot de passe) opérationnel et **tracé** dans `AuditLog` (`FCT-107`→`FCT-113`)
- [ ] Matrice rôle → permission **modifiable** par l'`ADMIN` et **appliquée** par le middleware, garde-fou d'auto-protection effectif, chaque modification **tracée** (`FCT-114`→`FCT-119`)
- [ ] Bascule FR↔EN instantanée sur l'ensemble de l'écran, sans rechargement de page
- [ ] Application installable sur Android (icône + splash screen)
- [ ] Cibles tactiles ≥ 48 px, contrastes AA

### 16.4. PHASE 2 — Inventaire, stock & prix (Modules 5 & 6)

**Objectif** : le stock est fiable, traçable et exploitable (lots, FEFO, alertes, seuils, packs).

| # | Livrable | Exigences | Détail |
| :--- | :--- | :--- | :--- |
| 2.1 | CRUD produit complet (nom, code-barres, catégorie, unité, coûts, seuils, image) | `FCT-502` | `RG-003` badges 🟢🟡🔴 |
| 2.2 | Config Pack → Détail (parent/enfant, `packSize`) | `FCT-503` | `RG-002` |
| 2.3 | **Décomposition automatique** carton → détail sur vente en rupture | `RG-002` `CTX-06` | Mouvement `PACK_BREAKDOWN` |
| 2.4 | Mouvements de stock transactionnels (vente + stock + mouvement = tout ou rien) | `RG-001` `NFR-03` | Prisma `$transaction` |
| 2.5 | Lots + **FEFO** + alerte **J-30** + suggestion de remise | `RG-005` `RG-006` `RG-007` `FCT-505` | `CTX-02` (pertes ENEO) |
| 2.6 | Ajustements de stock typés avec motif obligatoire, valorisés au prix d'achat | `RG-004` `FCT-504` | `LOSS_EXPIRED` `LOSS_DAMAGED` `LOSS_STOLEN` |
| 2.7 | Historique complet des mouvements par produit | `FCT-506` | Traces `saleId` |
| 2.8 | Inventaire physique → écarts générés en `ADJUSTMENT` | `FCT-507` | — |
| 2.9 | Fournisseurs : CRUD, bons de commande, réception (stock + lots), dettes | `FCT-601` `FCT-602` `FCT-603` | `RG-030` |
| 2.10 | **Import CSV du catalogue** : analyse sans écriture (rapport ligne par ligne), puis application en une transaction ; le stock n'est jamais importé | `FCT-508` | `SEC-01` `RG-001` |
| 2.11 | **Export CSV du catalogue** : tout le catalogue, colonnes stables, produit côté serveur | `FCT-509` | `D9` `RG-014` |
| 2.10 | Recherche / filtres / tri par rentabilité | `FCT-501` | — |

**Point de validation P2**
- [ ] La vente d'un produit en rupture décompose automatiquement le carton parent (`-1 carton`, `+packSize`) et la vente se poursuit
- [ ] Le stock, la vente et le mouvement sont écrits dans **une seule transaction** (rollback vérifié)
- [ ] La vente consomme les lots en **FEFO** (lot le plus proche de la péremption soldé en premier)
- [ ] L'alerte **J-30** est visible sur le lot `LOT-NIDO-001`
- [ ] Toute sortie de stock par perte exige un motif et est valorisée au prix d'achat

### 16.5. PHASE 3 — Terminal POS, caisse & encaissement (Modules 2, 3, 4)

**Objectif** : le caissier encaisse vite, sans erreur, et la caisse est incontrôlable par l'Admin.

| # | Livrable | Exigences | Détail |
| :--- | :--- | :--- | :--- |
| 3.1 | Grille produits 3D + filtres catégories + recherche instantanée (nom + code-barres) | `FCT-302` | `CTX-08` (assets WebP, 60 FPS) |
| 3.2 | Scan code-barres caméra (`@zxing/library`) + douchette USB (émulation clavier) | `FCT-303` | Bip + vibration (`UI-05` `UI-06`) |
| 3.3 | Panier : ajout, incrément, modification quantité décimale, remise ligne, note | `FCT-304` `FCT-305` `RG-014` | — |
| 3.4 | Gestes mobile : swipe gauche = supprimer, swipe droite = remise rapide (−5 %, −10 %) | `FCT-306` | — |
| 3.5 | Panier en Bottom Sheet mobile + dual-panel desktop | `FCT-301` `UI-07` `UI-08` | — |
| 3.6 | **Prix de gros automatique** au seuil + badge « Prix gros appliqué » | `RG-008` `FCT-309` `CTX-09` | Retour au prix détail = PIN Manager |
| 3.7 | Tickets suspendus : nommage obligatoire, reprise/ fusion / suppression | `RG-013` `FCT-307` | État restauré à l'identique |
| 3.8 | Remise ticket + **PIN Manager** + `AuditLog` au-delà de 10 % | `RG-009` `FCT-308` `SEC-01` `SEC-02` | `NFR-06` |
| 3.9 | Modale **PIN Manager** superposée (sans quitter l'écran de caisse) | `SEC-02` | Annulation article/vente (`RG-010`) |
| 3.10 | Shift : ouverture avec **fond de caisse** obligatoire | `RG-020` `FCT-201` | Vente impossible sans shift |
| 3.11 | Pay-In / Pay-Out avec motif obligatoire | `FCT-202` `RG-024` | Déduit du shift, pas des dépenses |
| 3.12 | **Blind Close** : montant compté sans afficher `expectedCash` | `RG-021` `FCT-203` `SEC-03` | — |
| 3.13 | **Rapport Z** conforme `§13.3` | `RG-022` `RG-023` `FCT-204` | Écart → note obligatoire + alerte Admin |
| 3.14 | Historique des shifts (Admin) | `FCT-205` | — |
| 3.15 | Écran d'encaissement : bouton géant « PAYER — X XXX FCFA » ouvrant la **modale** + Cash (coupures 500→10 000), monnaie calculée **avant** validation | `RG-012` `FCT-402` `FCT-401` | `RG-011` vente incomplète refusée |
| 3.16 | Encaissement MTN MoMo / Orange Money + référence + Float MoMo séparé | `FCT-403` `RG-025` `CTX-05` | Vérification API **hors périmètre v1** (`§3.2`) |
| 3.17 | Encaissement **Crédit** : client obligatoire + contrôle plafond + échéance | `RG-015` `RG-016` `FCT-404` `CTX-04` | Dettes jamais en trésorerie (`RG-019`) |
| 3.18 | **Split Payment** : plusieurs modes, somme = total exact | `FCT-405` | — |
| 3.19 | Validation : son « Cha-Ching » + animation 3D succès + **reçu** ESC/POS + partage WhatsApp | `FCT-406` `FCT-407` | Format `§13.1` |
| 3.20 | Remboursement (`REFUNDED`) : PIN Manager + réintégration du stock + `AuditLog` | `FCT-408` | — |
| 3.21 | Client optionnel sur la vente (points fidélité + encours affichés) | `FCT-310` | — |

**Point de validation P3**
- [ ] **Vente complète en moins de 30 secondes** (scan → panier → split Cash+MoMo → reçu), chronométrée
- [ ] Ticket suspendu puis repris : articles, remises et client **identiques**
- [ ] Le prix de gros s'applique automatiquement au seuil et le badge est visible
- [ ] Une remise > 10 % est **refusée** sans PIN Manager et **tracée** dans l'AuditLog
- [ ] À la clôture, le caissier **ne voit pas** le montant attendu ; le Rapport Z Admin affiche l'écart
- [ ] Un écart de caisse exige une note explicative et déclenche une alerte Admin
- [ ] Une vente à crédit au-delà du plafond est **bloquée** avec message explicite
- [ ] Le reçu imprimé correspond au format `TEMPLATE_RECU.md` (structure, alignement, FCFA sans décimales)
- [ ] Le compteur d'actions est à **0 TODO / 0 placeholder** sur les fichiers de la phase

### 16.6. PHASE 4 — Clients, dettes, dépenses & analytics (Modules 7 & 8)

**Objectif** : le crédit de quartier est maîtrisé et la rentabilité est connue au franc près.

| # | Livrable | Exigences | Détail |
| :--- | :--- | :--- | :--- |
| 4.1 | CRUD client (nom, tél. unique, quartier, langue, plafond) | `FCT-701` | — |
| 4.2 | Fidélité paramétrable (1 000 FCFA = 1 point par défaut) + conversion en remise | `FCT-702` `RG-029` | — |
| 4.3 | Vue dettes triable 🟢🟡🔴 + jauge du plafond consommé | `FCT-703` `RG-018` | > 30 j remonté en tête |
| 4.4 | Remboursements **partiels** (statut `PARTIAL`) avec reçu de remboursement | `RG-017` `FCT-704` | — |
| 4.5 | **Relance WhatsApp** 1 clic, message pré-rempli **dans la langue du client** | `FCT-705` `I18N-03` | Modèles `§13.2` |
| 4.6 | Historique complet par client (achats, dettes, remboursements, points) | `FCT-706` | — |
| 4.7 | Saisie des dépenses (loyer, ENEO, Camwater, transport, ration, salaires, divers) | `FCT-801` | — |
| 4.8 | Dashboard Admin : CA jour/semaine/mois, **marge nette réelle**, pertes par cause (dont ENEO), ventes par mode, top 5 produits, seuil de rentabilité, dettes clients, dettes fournisseurs, écarts récents | `FCT-802` `RG-026` `RG-027` `RG-028` | `RG-030` |
| 4.9 | Graphiques Recharts (CA, paiements, marges par catégorie) | `FCT-803` | — |
| 4.10 | Export **CSV / PDF** des rapports | `FCT-804` | — |
| 4.11 | Consultation du journal d'audit (filtrable par utilisateur/action/date) | `FCT-805` `SEC-04` | Journal **append-only** |

**Point de validation P4**
- [ ] Une vente à crédit dépassant `encours + montant > creditLimit` est bloquée avec message explicite
- [ ] Un remboursement partiel laisse la dette en `PARTIAL` ; la dette n'apparaît **pas** dans la trésorerie disponible
- [ ] La relance WhatsApp s'ouvre pré-remplie, **en français** pour un client FR et **en anglais** pour un client EN
- [ ] La marge nette du dashboard est **identique au calcul manuel** de la vente test `AC-12`
- [ ] Le seuil de rentabilité mensuel est affiché et recalculé à partir des charges réelles et du taux de marge brute
- [ ] Le journal d'audit est consultable et **non modifiable / non supprimable** depuis l'UI

### 16.7. PHASE 5 — Offline, PWA & synchronisation (Module 9)

**Objectif** : la coupure ENEO n'arrête pas la boutique et ne coûte aucune vente.

| # | Livrable | Exigences | Détail |
| :--- | :--- | :--- | :--- |
| 5.1 | BDD locale **Dexie.js** (IndexedDB) : catalogue, clients, ventes | `FCT-902` `CTX-03` | Persistance à chaque ligne (`NFR-02`) |
| 5.2 | File de synchronisation : chaque vente offline horodatée, poussée au retour réseau | `FCT-903` | — |
| 5.3 | Résolution de conflit stock « **dernier horodatage gagne** » | `FCT-903` | — |
| 5.4 | Indicateur réseau permanent 🌐 « En ligne » / ⚠️ « Hors-ligne — N ventes en attente » | `FCT-904` | — |
| 5.5 | **Mode ENEO Outage** : bascule 1 clic vers thème OLED noir `#09090B` | `FCT-905` `UI-09` `CTX-01` | — |
| 5.6 | Fonctionnement hors-ligne de la **caisse complète** (scan, panier, paiement, reçu, impression) | `NFR-02` `FCT-902` | — |

**Point de validation P5**
- [ ] **5 ventes complètes** réalisées hors-ligne sont synchronisées **sans perte** au retour réseau (contrôle serveur : 5 ventes, même total, aucun article perdu)
- [ ] Le conflit de stock est tranché par « dernier horodatage gagne »
- [ ] L'indicateur réseau reflète l'état réel et le nombre de ventes en attente
- [ ] Le Mode ENEO Outage est atteint en **1 clic** et rend lisible l'ensemble de l'interface en OLED noir
- [ ] L'application reste **installable** et se lance hors-ligne

### 16.8. PHASE 6 — Recette, durcissement & livraison

**Objectif** : prouver la conformité, verrouiller la qualité, livrer.

| # | Livrable | Exigences | Détail |
| :--- | :--- | :--- | :--- |
| 6.1 | Revue de couverture : les **149 exigences** sont routées vers un test, une démo de phase ou une preuve | §16.9 | Aucun angle mort |
| 6.2 | Recette des **16 critères `AC-01` → `AC-16`** | `CRITERES_ACCEPTATION.md` | Journal de recette rempli |
| 6.3 | Durcissement anti-fraude : aucune action sensible sans PIN Manager, AuditLog complet | `SEC-01`…`SEC-05` `NFR-06` | — |
| 6.4 | Performance : ajout panier < 100 ms, recherche < 200 ms sur 1 000 produits, 60 FPS | `NFR-01` `CTX-08` | Mesuré, pas estimé |
| 6.5 | Accessibilité tactile : cibles ≥ 48 px, contrastes AA, utilisable à une main | `NFR-07` `UI-07` | — |
| 6.6 | **0 `// TODO`, 0 `FIXME`, 0 placeholder** dans tout le code livré | `NFR-05` `AC-14` | Recherche automatisée |
| 6.7 | `tsc --noEmit` = 0 erreur, `npm run lint` = 0 avertissement, `npm run build` = succès | `NFR-05` | — |
| 6.8 | Documentation : guide caissier FR/EN, guide admin, README | `§3.1` | — |
| 6.9 | Sign-off de la recette | `CRITERES_ACCEPTATION.md` §5 | 16/16 |

**Point de validation P6**
- [ ] Les 16 critères `AC-01` → `AC-16` sont cochés ✅ dans `CRITERES_ACCEPTATION.md`
- [ ] Le journal de recette ne contient aucune anomalie bloquante (`❌`)
- [ ] Recherche automatisée : **0** occurrence de `TODO`, `FIXME`, `placeholder`
- [ ] TypeScript strict compile sans erreur, lint sans avertissement, build de production réussi
- [ ] Performances mesurées conformes à `NFR-01`
- [ ] Sign-off signé (Développeur / Recetteur / Administrateur)

### 16.9. Matrice de couverture des 149 exigences par phase

| Famille | Total | P1 | P2 | P3 | P4 | P5 | P6 | P13 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `RG` — Règles de gestion | 30 | 1 | 7 | 13 | 9 | — | revue | — |
| `FCT` — Exigences fonctionnelles | 84 | 19 | 14 | 24 | 12 | 5 | revue | 5 |
| `NFR` — Non fonctionnelles | 7 | 3 | — | 3 | — | 1 | revue | — |
| `UI` — UI/UX & 3D | 9 | 4 | — | 4 | — | 1 | revue | — |
| `I18N` — Multilingue | 4 | 3 | — | — | — | 1 | revue | — |
| `SEC` — Sécurité & anti-fraude | 5 | 1 | — | 3 | 1 | — | revue | — |
| `CTX` — Contexte Cameroun | 10 | 1 | 2 | 4 | 1 | 2 | revue | — |
| **Total** | **149** | **32** | **23** | **51** | **23** | **10** | **144 revus** | **5** |

**Détail des exigences livrées par phase**

| Phase | Exigences |
| :--- | :--- |
| **P1** | `FCT-101`…`FCT-106` `FCT-107`…`FCT-119` `FCT-120` · `NFR-04` `NFR-05` `NFR-07` · `UI-01`…`UI-04` · `I18N-01` `I18N-02` `I18N-04` · `SEC-05` · `CTX-07` · `RG-029` |
| **P2** | `FCT-501`…`FCT-507` `FCT-508`…`FCT-511` `FCT-601`…`FCT-604` · `RG-001`…`RG-007` · `CTX-02` `CTX-06` |
| **P3** | `FCT-201`…`FCT-205` `FCT-301`…`FCT-310` `FCT-311` `FCT-312` `FCT-401`…`FCT-408` · `RG-008`…`RG-014` `RG-020`…`RG-025` · `NFR-01` `NFR-03` `NFR-06` · `UI-05`…`UI-08` · `SEC-01` `SEC-02` `SEC-03` · `CTX-05` `CTX-08` `CTX-09` `CTX-10` |
| **P4** | `FCT-701`…`FCT-707` `FCT-801`…`FCT-807` · `RG-015`…`RG-019` `RG-026`…`RG-028` `RG-030` · `SEC-04` · `CTX-04` |
| **P5** | `FCT-901`…`FCT-905` · `NFR-02` · `UI-09` · `I18N-03` · `CTX-01` `CTX-03` |
| **P6** | Revue transversale : les 133 exigences, avec preuve pour chacune |
| **P13** | `FCT-206`…`FCT-210` |

> **Note de comptage (CDC v2.27, complétée par v2.33).** Les **5** identifiants du lot `P1.5` — `UI-07`, `UI-08`, `UI-09`, `FCT-901`, `CTX-07` — figurent dans **deux** lignes de détail (celle de `P1`, qui les livre, et celle de `P5`, qui les recycle) : ils sont donc comptés **une seule fois**, en `P1`. C'est pourquoi le total par phase (32 + 19 + 50 + 22 + 10 + **5** = **138**) ne se lit pas directement comme la somme des lignes de détail, qui énumèrent **138** identifiants **distincts**. Les **5** exigences `FCT-206`…`FCT-210` sont livrées par la phase **13** et sont donc comptées en `P13` — la ligne `P6` conserve son libellé historique (« les 133 exigences »), la revue transverse de la phase 6 ayant été close à ce jour.

### 16.10. PHASES 7 → 9 — correction, fiabilisation et migration (ouvertes sur mandat)

> Ces trois phases ont été ouvertes **après** la livraison des phases 1 → 6, **sur mandat
> explicite du chef de projet** (30/11/2026 · 03/12/2026 · 12/12/2026). Elles ne créent
> **aucune fonctionnalité** et **aucune** exigence : elles ferment des **réserves de
> recette**, fiabilisent la livraison, puis changent la **pile imposée** et revalident
> l'ensemble. Le plan d'exécution détaillé — sous-lots, agents, dépendances, gates — est
> tenu par `PLAN.md` ; le présent § 16 en fixe le **périmètre contractuel**.

| Phase | Intitulé | Ouverture | Nature | Sous-lots | Exigences nouvelles |
| :--- | :--- | :--- | :--- | ---: | ---: |
| **7** | Durcissement métier & ergonomie de terrain | 30/11/2026 | fermeture des réserves de recette | 5 | **0** |
| **8** | Fiabilisation & closure | 03/12/2026 | fiabilisation, traçabilité, dossier de décision | 5 | **0** |
| **9** | Migration `next` 16.x | 12/12/2026 | changement de la pile imposée + revalidation | 8 | **0** |

**Ce que ces phases ne changent pas** — la matrice de couverture du § 16.9 reste la
**source** de la couverture : le compteur global est **inchangé** (**133** exigences ·
**16** critères `AC-01` → `AC-16`), le schéma du § 12 reste en **Prisma v2.14** et
`AuditLog` reste **append-only**, et les **points de validation** des phases 1 → 6
(§ 16.1) restent **applicables**. Les amendements du CDC produits par ces phases
(corrections de compteurs, traçabilité, règles normatives) sont consignés dans
l'**historique des révisions** : ils **complètent** des exigences existantes, ils n'en
créent **aucune**.

**Gates** — chaque phase est close par sa **gate** : `P7` **5/5** · `P8` **5/5** (la
signature humaine du dossier de sign-off **reste à faire**) · `P9` **en cours**. Aucune
phase n'est engagée sans validation humaine explicite (§ 16.1, règle 1).

### 16.11. Rattachement structurel route → permission requise

> Ce rattachement est **structurel** : il décrit **quelle permission** chaque route exige. Ce que
> l'`ADMIN` modifie (`FCT-115`), c'est **quelles permissions chaque rôle possède** — jamais
> le rattachement lui-même.

| Route | Permission requise | Exigence d'origine |
| :--- | :--- | :--- |
| `/pos` | `checkout` | `FCT-105` (tous les rôles) |
| `/debts` | `debts` | `FCT-105` (tous les rôles) |
| `/admin/*` | `management` | `FCT-105` (Admin/Manager) |
| `/analytics` | `reports` | `FCT-105` (Admin/Manager) |
| `/inventory` | `stock` | `FCT-105` (Admin/Manager) |
| `/suppliers` | `purchases` | `FCT-105` (Admin/Manager) |
| `/pos/shift` | `cashClose` | `FCT-201`…`FCT-203`, `RG-020`, `RG-021` (CDC v2.8) |
| `/reports/shifts` | `reports` | `FCT-204`, `FCT-205`, `§13.3` (CDC v2.8) |
| `/reports` | `reports` | `FCT-312` — journal des ventes et vues d'impression (CDC v2.38) |
| `/pos/refunds` | `checkout` | `FCT-408` (CDC v2.19) |
| `/customers` | `debts` | `FCT-701`, `FCT-703` (CDC v2.20) |
| `/admin/settings` | `settings` | `FCT-702` (CDC v2.20) |
| `/admin/registers` | `cashRegisters` | `FCT-206`, `FCT-210` (CDC v2.33) |

---

## 1️⃣7️⃣ MASTER PROMPT D'EXÉCUTION

> 📄 **Ce document est externalisé dans le fichier `MASTER_PROMPT.md`** — il est le contrat
> d'exécution de l'agent IA et fait partie intégrante du présent CDC.

**Rappel des contraintes absolues**

| # | Contrainte |
| :--- | :--- |
| 1 | Respecter **TOUTES** les Règles de Gestion `RG-001` à `RG-030` sans exception |
| 2 | Stack imposée : Next.js 16.4.6 App Router (React 19), TypeScript strict, Tailwind + Shadcn UI, `next-intl` (FR/EN), PostgreSQL + Prisma (schéma `§12`), Dexie.js, `Serwist` (Service Worker), `@zxing/library`, Framer Motion, Web Audio / Vibration API |
| 3 | UI : Claymorphism 3D (**visuels 3D in-app en WebP, icônes d'installation PWA en PNG ; pas de Three.js**), responsive (mobile Bottom Sheet + swipe / tablette-desktop dual-panel), Mode ENEO Outage OLED, cibles tactiles ≥ 48 px |
| 4 | Cameroun : FCFA sans décimales, MTN MoMo + Orange Money + Split, carnet de dettes + relances WhatsApp bilingues, décomposition carton→détail, offline 100 % avec synchro au retour réseau |
| 5 | Anti-fraude : Blind Close, PIN Manager pour annulations/remises > 10 %, AuditLog inaltérable |
| 6 | **ZÉRO placeholder, ZÉRO `// TODO`. Code de production complet uniquement** |

**Règle de sources**
> Le Cahier des Charges de Référence v2.34 fait FOI. Chaque exigence y est identifiée
> (`RG-xxx`, `FCT-xxx`, `NFR-xx`, `UI-xx`, `I18N-xx`, `SEC-xx`, `CTX-xx`).
> En cas de doute, applique **la règle citée**, jamais une interprétation personnelle.

**Ordre d'exécution**
> Suis strictement les **PHASES 1 à 9** de la feuille de route (`§16`). À la fin de chaque
> phase, présente le point de validation correspondant et **attends ma confirmation**
> avant de continuer.

**Point de départ** : `PHASE 1 — Socle technique & fondations` (`§16.3`).

---

## 📎 ANNEXE — Index des fichiers du projet

| Fichier | Contenu | Statut |
| :--- | :--- | :--- |
| `CAHIER_DES_CHARGES.md` | Le présent CDC — source de vérité contractuelle | v2.34 |
| `CRITERES_ACCEPTATION.md` | 16 critères de recette, journal, sign-off | v1.0 — ☐ non validé |
| `MASTER_PROMPT.md` | Contrat d'exécution de l'agent IA | v1.0 |
| `TEMPLATE_RECU.md` | Format de référence du reçu ESC/POS | v1.0 |
