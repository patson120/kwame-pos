# Guide de l'administrateur — KWAMÉ POS Super-App

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Guide d'exploitation du **gérant / administrateur** : comptes, permissions, stock, fournisseurs, clients, dépenses, rapports, audit, exploitation |
| **Version** | 1.0 — Version 1 du cahier des charges |
| **Langues** | Français (le poste de caisse et l'interface sont bilingues FR/EN — voir le [guide du caissier](GUIDE_CAISSIER_FR.md)) |
| **Écrans couverts** | les **23** pages servies par `src/app/**/page.tsx` ; ce guide en documente les **16** écrans d'administration et de gestion |
| **Source des libellés** | `locales/fr.json` (interface française) |
| **Mise à jour** | sous-lot **`P13.3`** — *écran « Gérer les caisses »* (**2026-12-24**) : le **§ 12** est **ajouté** (ce qu'est une caisse, création, renommage, désactivation, réactivation, effet sur le poste de caisse, permission `cashRegisters`, traçabilité) et les **§ 13**, **§ 14** et **§ 15** sont **renumérotés** en conséquence. Les **§ 1.2** (onze permissions) et **§ 1.3** (rattachement des routes) sont **recalés** : la permission `cashRegisters` et la route `/admin/registers` sont **documentées**. **Aucun** verdict de critère ni d'exigence n'est modifié ; les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : sous-lot **`P10.5`** — *documentation & clôture de la phase 10* (**2026-12-20**) : les **§ 1.5** (structure livrée des écrans : en-têtes collants, grappes, tuiles KPI, tables à en-tête collant, densité, pastilles de tri), **§ 1.6** (hiérarchie des actions : primaire / secondaire / tertiaire) et **§ 1.7** (réserves propres à l'écran d'administration : navigation hétérogène **pré-existante**, validation perceptive) sont **ajoutés**. **Aucun** verdict de critère ni d'exigence n'est modifié ; les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** |

> **Ce guide décrit l'application telle qu'elle est livrée.** Les points
> signalés « **réserve** » sont des limites **nommées et assumées** : ils sont
> repris tels quels dans le [dossier de sign-off](SIGNOFF.md).

---

## 1. Périmètre et rôles

### 1.1 Les trois rôles

| Rôle | Libellé affiché | Ce qu'il peut faire |
| :--- | :--- | :--- |
| `ADMIN` | « Administrateur » (`users.roles.ADMIN`) | Tout, y compris la gestion des comptes et la matrice des permissions |
| `MANAGER` | « Manager » (`users.roles.MANAGER`) | Validations, rapports, stock, achats ; **lecture seule** sur les comptes |
| `CASHIER` | « Caissier » (`users.roles.CASHIER`) | Caisse et lecture du carnet de dettes |

### 1.2 Les onze permissions

La matrice **rôle × permissions** est pilotée par onze permissions nommées
(`roles.capabilities.*`) :

| Permission | Libellé affiché | Ce qu'elle ouvre |
| :--- | :--- | :--- |
| `checkout` | « Caisse » | Panier, encaissement des ventes et reçu — route `/pos` |
| `debts` | « Dettes clients » | Carnet de dettes clients et relance — routes `/debts` et `/customers` |
| `stock` | « Stock et inventaire » | Produits, lots, mouvements de stock et inventaire — route `/inventory` |
| `purchases` | « Achats et fournisseurs » | Achats, fournisseurs et dettes fournisseurs — route `/suppliers` |
| `discounts` | « Remises » | Remises commerciales, y compris au-delà de 10 % |
| `cashClose` | « Ouverture et fermeture de caisse » | Ouverture et fermeture du tiroir, entrées et sorties — route `/pos/shift` |
| `reports` | « Rapports » | Rapports, Rapport Z et historique — routes `/analytics` et `/reports/shifts` |
| `management` | « Administration » | Accès à l'administration et validation des opérations — routes `/admin/*` |
| `users` | « Gestion des utilisateurs » | Création, modification et désactivation des comptes |
| `settings` | « Paramètres de la boutique » | Paramètres de la boutique et règle de fidélité — route `/admin/settings` |
| `cashRegisters` | « Caisses » | Création, renommage, désactivation et réactivation des caisses — route `/admin/registers` |

> **La permission est le seul critère d'accès.** Aucune liste de rôles n'entre
> en ligne de compte : c'est la **matrice** qui décide. Retirer `debts` au
> rôle `CASHIER` ferme `/debts` **et** `/customers` à ce rôle.

### 1.3 Le rattachement des routes

| Route | Permission requise |
| :--- | :--- |
| `/pos` | `checkout` |
| `/pos/shift` | `cashClose` |
| `/pos/refunds` | `checkout` |
| `/debts` | `debts` |
| `/customers` | `debts` |
| `/inventory` | `stock` |
| `/inventory/movements` | `stock` |
| `/suppliers` | `purchases` |
| `/reports/shifts` | `reports` |
| `/analytics` | `reports` |
| `/analytics/print` | `reports` |
| `/admin/*` | `management` |
| `/admin/settings` | `settings` |
| `/admin/roles` | `users` |
| `/admin/registers` | `cashRegisters` |

> `/admin/roles` est la seule route `/admin/*` qui exige `users` et non
> `management` : elle est réservée à l'administrateur. `/admin/registers`
> suit la même règle : elle exige `cashRegisters` — voir le
> [§ 12](#12-gérer-les-caisses).

### 1.4 Les pages publiques

`/`, `/login` et `/unauthorized` sont accessibles **sans session**. La page
`/unauthorized` affiche « Accès refusé » (`auth.unauthorizedTitle`) et « Votre
rôle ({role}) ne permet pas d'accéder à cette page. »
(`auth.unauthorizedHint`).

### 1.5 La structure des écrans d'administration

> **Ce que cette sous-section décrit.** La **charpente visuelle** livrée par la
> phase 10 (« claymorphic modernisé », `CDC v2.32` § 4.3). Elle est **la même**
> sur tous les écrans : les **grappes**, les **tuiles KPI**, les **en-têtes
> collants**, les **tables à en-tête collant** et la **densité** sont des
> **patterns** du design system, pas des habits d'écran.

| Élément | Ce que c'est | Ce que le gérant y voit |
| :--- | :--- | :--- |
| **En-tête collant** | La barre supérieure du shell (`src/components/shell/app-shell.tsx`) est `sticky top-0`, sur fond `surface-1` translucide | Le nom de l'application, l'**indicateur réseau permanent**, le bouton **Mode ENEO**, le sélecteur de langue et « Changer de caissier » restent **visibles** pendant le défilement |
| **Grappes** (`cluster`) | Un écran est une suite de **cartes** (plan 1, bordure 1 px, `elev-1`) : une carte par **sujet** (comptes, catalogue, dettes, dépenses, journal) | Les blocs sont **séparés par un plan**, plus par une ombre « clay » : la lecture est plus nette |
| **Tuiles KPI** | Une rangée de **tuiles** en tête d'écran : chiffre clé, libellé, **sparkline** et précision. La couleur **redouble** l'information, elle ne la porte jamais seule | Ex. le nombre de **comptes actifs** sur `/admin/users`, les **indicateurs** du tableau de bord `/analytics` |
| **Tables à en-tête collant** | Dans une zone de défilement **bornée** (`max-h-[36rem] overflow-auto`), le `<thead>` est `sticky top-0` sur fond `surface-1` | Les **colonnes** restent lisibles en bas de tableau : journal d'audit, journal d'audit des comptes, rapport d'anomalies, matrice des rôles, comptes, caisses, mouvements de stock, bons de commande, dépenses, remboursements, shifts, Rapport Z — **12** tables |
| **Densité** | Deux densités : `comfortable` (**48 px**) par défaut, `compact` (**36 px**) pour les **lignes de consultation** (journal d'audit, mouvements, shifts, dettes) | Les tableaux de consultation sont **denses**, mais **aucune** cible tactile n'y est servie : les **48 px** sont garantis par le garde-fou |
| **Pastilles de tri** | Les listes triables ne passent **plus** par une liste déroulante mais par des **pastilles** (`aria-pressed`) | Le tri actif est **visible** sans ouvrir un menu — c'est le tri des dettes (`/debts`, `/customers`) et le filtre d'état du stock (`/inventory`) |

### 1.6 La hiérarchie des actions

Les actions d'un écran d'administration sont classées en **trois** niveaux.
Un même écran ne présente **jamais** plus d'**une** action primaire.

| Niveau | Rôle | Aspect | Exemples |
| :--- | :--- | :--- | :--- |
| **Primaire** | L'action **que le gérant vient faire** sur cet écran | bouton **plein**, couleur de marque (`primary`), un seul par écran | « Créer un compte » (`/admin/users`) · « Encaisser un remboursement » (dette non soldée, `/debts`) · « Contre-passer » (dépense, `/admin/expenses`) |
| **Secondaire** | Les actions **de la même nature** que la primaire, mais **équivalentes** | contour (`outline`), fond `surface-1`, bordure 1 px | « Fiche client » · « Relancer sur WhatsApp » · « Modifier » · « Réinitialiser le PIN » |
| **Tertiaire** | Les actions **accessoires**, qui ne changent pas l'état du dossier | discret (`ghost`), pas d'aplat | « Réinitialiser les filtres » · fermer un dialogue · exporter |

> **Règle de lecture.** Une action **tertiaire** n'est jamais celle qu'on
> ouvre l'écran pour faire. Si vous hésitez entre deux niveaux, ce n'est pas
> la primaire : c'est qu'il y en a **deux**.
>
> **Le fil rouge de la phase 10.** L'identité « clay » du projet est
> **conservée** — visuels 3D **WebP**, palette de marque, Mode ENEO OLED.
> Ce qui a changé, c'est le **mécanisme** : la profondeur est portée par le
> **plan** de surface et la **bordure**, plus par l'ombre double à liseré
> blanc interne. C'est ce qui rend l'écran lisible **en plein soleil**. La
> **validation perceptive** de ce rendu reste une **réserve humaine** : voir
> `docs/RECETTE.md` § 4.13.

### 1.7 Les réserves propres à l'écran d'administration

| Réserve | Ce qui reste | Où | Qui |
| :--- | :--- | :--- | :--- |
| **Navigation d'administration hétérogène** — **pré-existante** | La navigation de l'application (barre basse sur mobile, barre latérale sur bureau) porte déjà les **5** entrées d'administration (`/admin/users`, `/admin/roles`, `/admin/expenses`, `/admin/audit`, `/admin/settings`), et la charpente `/admin/**` (`src/app/admin/layout.tsx`) y ajoute **sa propre** barre de **2** entrées (`/admin/users`, `/admin/roles`). Un gérant qui arrive par la barre latérale et un qui arrive par la charpente `/admin/**` ne voient donc **pas** la même liste d'écrans. **La phase 10 n'a rien créé ni supprimé** : cette double navigation existait **déjà** avant la refonte (elle est présente dans l'arbre de référence `P9.8 bis`) | `src/app/admin/layout.tsx` · `src/lib/shell/navigation.ts` | **Architecte** (arbitrage : fusionner les deux navigations, ou expliciter que la charpente `/admin/**` est un **raccourci** et non un menu) |
| **Validation perceptive** de la refonte | Juger le rendu **sur poste réel** (`/pos` et `/inventory`, **en plein soleil** et **en intérieur**) | `docs/RECETTE.md` § 4.13 et § 6 | **Chef de projet** (revue) · **Recetteur** (relevé) |

> **Ces réserves sont des points à valider, pas des défauts bloquants.** La
> première est **pré-existante** à la phase 10 et **n'est pas** une
> régression : elle est **consignée** pour arbitrage. La seconde est
> **structurellement** non simulable (aucun navigateur piloté dans le
> projet). **Aucune** des deux n'est levée par ce guide.

---

## 2. Utilisateurs & employés

**Écran** : `/admin/users` — permission `management` pour **voir**, `users`
pour **modifier**.

- Titre « Utilisateurs / employés » (`users.title`), liste « Comptes »
  (`users.listTitle`).
- Le `MANAGER` voit la liste mais **aucun** bouton de modification :
  « Accès en lecture seule : le rôle Manager ne peut modifier aucun compte. »
  (`users.readOnlyNotice`).

### 2.1 Créer un compte

Bouton « Créer un compte » (`users.createUser`), puis « Créer le compte »
(`users.actions.create`).

| Champ | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Nom | « Nom complet » | `users.fields.name` |
| E-mail | « Adresse e-mail » | `users.fields.email` |
| Téléphone | « Téléphone » | `users.fields.phone` |
| Rôle | « Rôle » | `users.fields.role` |
| Langue | « Langue de l'interface » | `users.fields.language` |
| Code PIN | « Code PIN » | `users.fields.pin` |
| Mot de passe | « Mot de passe » | `users.fields.password` |

Règles :

- Le **code PIN est obligatoire** et compte **4 à 6 chiffres** ; il est
  **stocké haché** et n'est jamais relu ni journalisé (« 4 à 6 chiffres —
  stocké haché, jamais affiché ni journalisé. », `users.fields.pinHint`).
- Le **mot de passe** est obligatoire pour les rôles **Administrateur** et
  **Manager** (« Obligatoire : le rôle « Administrateur » ou « Manager »
  exige un mot de passe pour la connexion par e-mail. »,
  `users.fields.passwordRequiredHint`), 8 caractères minimum
  (`users.fields.passwordHint`).
- L'e-mail est **facultatif** mais doit être **unique**
  (`users.fields.emailHint`).
- Un changement de rôle ou de langue **ne prend effet qu'à la prochaine
  connexion** de la personne concernée : « Un changement de rôle ou de langue
  prend effet à la prochaine connexion de la personne concernée. »
  (`users.dialogs.editDescription`).

### 2.2 Modifier, réinitialiser, désactiver

| Action | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Modifier | « Modifier le compte » | `users.actions.edit` |
| Réinitialiser le PIN | « Réinitialiser le PIN » | `users.actions.resetPin` |
| Réinitialiser le mot de passe | « Réinitialiser le mot de passe » | `users.actions.resetPassword` |
| Désactiver | « Désactiver le compte » | `users.actions.deactivate` |
| Réactiver | « Réactiver le compte » | `users.actions.reactivate` |

- Le compte désactivé **ne peut plus se connecter** et **sa session en cours
  est invalidée** : « La personne ne pourra plus se connecter et sa session en
  cours sera invalidée. » (`users.dialogs.deactivateDescription`).
- L'historique du compte est **conservé** : « Le compte conserve son
  historique de ventes et de sessions de caisse. »
  (`users.dialogs.deactivateWarning`).

### 2.3 Les garde-fous d'auto-protection

| Garde-fou | Message | Clé i18n |
| :--- | :--- | :--- |
| L'`ADMIN` ne peut pas désactiver son propre compte | « Vous ne pouvez pas désactiver votre propre compte. » | `users.errors.selfDeactivation` |
| Le **dernier** `ADMIN` actif ne peut pas être rétrogradé | « Impossible : ce compte est le dernier administrateur actif. » | `users.errors.lastAdmin` |
| L'e-mail doit être unique | « Cette adresse e-mail est déjà utilisée. » | `users.errors.duplicateEmail` |

### 2.4 La traçabilité

Chaque action sensible est écrite dans le journal d'audit : `USER_CREATE`,
`USER_UPDATE`, `USER_DEACTIVATE`, `USER_REACTIVATE`, `USER_PIN_RESET`,
`USER_PASSWORD_RESET` (`users.audit.actions.*`). Le journal affiché sous la
liste est **append-only** : « Journal append-only : chaque action sensible y
est tracée avec son auteur et son horodatage. Aucune entrée ne peut être
modifiée ni supprimée. » (`users.audit.description`).

---

## 3. Matrice des permissions

**Écran** : `/admin/roles` — permission `users`, donc **réservé à
l'`ADMIN`**.

- Titre « Permissions des rôles » (`roles.title`), tableau « Matrice rôle ×
  permissions » (`roles.matrixTitle`).
- Chaque case **accorde ou retire** un droit métier. La colonne « Routes
  concernées » (`roles.columns.routes`) rappelle la route ouverte par la
  permission ; une permission sans route dédiée affiche « Aucune route
  dédiée » (`roles.noRoute`).
- La modification est réservée à l'administrateur : « Lecture seule : la
  modification de la matrice est réservée à l'administrateur. »
  (`roles.readOnlyNotice`).

### 3.1 Effet d'une modification

« Une modification prend effet à la prochaine connexion des utilisateurs
concernés : une session déjà ouverte conserve les permissions de sa
connexion. » (`roles.nextLoginNotice`).

Concrètement : après avoir retiré `debts` au rôle `CASHIER`, il faut **reconnecter**
un caissier pour que l'accès à `/debts` soit refusé.

### 3.2 L'auto-protection de l'Administrateur

Le rôle `ADMIN` doit conserver les permissions **« Administration »** et
**« Gestion des utilisateurs »**. Sinon la modification est refusée : « Refus :
le rôle Administrateur doit conserver les permissions « Administration » et
« Gestion des utilisateurs », sinon l'application deviendrait ingérable. »
(`roles.errors.lastAdminPermission`).

### 3.3 La traçabilité

Chaque octroi ou retrait est inscrit au journal (`ROLE_PERMISSION_UPDATE`),
avec l'auteur, le rôle, la permission et le nouvel état : « Accordée »
(`roles.audit.granted`) ou « Retirée » (`roles.audit.revoked`). Le journal est
append-only (`roles.audit.description`).

---

## 4. Stock et inventaire

**Écrans** : `/inventory` (permission `stock`) et `/inventory/movements`.

### 4.1 Le catalogue

- Titre « Produits » (`products.title`), liste « Catalogue »
  (`products.listTitle`).
- Recherche par nom ou code-barres (`products.filters.searchHint`), filtre
  par catégorie (`products.filters.category`), filtre d'état de stock
  (« Stock faible », « En rupture » — `products.filters.lowStock`,
  `products.filters.outOfStock`).
- Chaque produit porte son prix d'achat (`products.columns.costPrice`), son
  prix de vente (`products.columns.sellPrice`) et sa marge
  (`products.columns.margin`).
- Le **prix de gros** est signalé : « Gros : {price} à partir de {quantity} »
  (`products.wholesale.indicator`).
- Le **carton** est signalé : « Carton de {size} → {child} »
  (`products.pack.indicator`).

### 4.2 La décomposition carton → détail

- Écran « Cartons et décomposition » (`packs.title`), bouton « Décomposer »
  (`packs.action`).
- Le dialogue annonce l'effet : « « {name} » sera décomposé en {size} unités
  « {child} ». » (`packs.dialog.description`) et précise que l'opération est
  **irréversible** : « Opération irréversible : le carton est consommé, les
  unités sont ajoutées au stock du détail, et deux mouvements PACK_BREAKDOWN
  sont enregistrés par carton. » (`packs.dialog.warning`).
- La **décomposition automatique** au moment de la vente (quand le détail est
  en rupture) est un mécanisme distinct : elle ne demande aucune confirmation.

### 4.3 Les lots et la péremption (FEFO)

- **Alertes de péremption (J-30)** (`batches.alerts.title`) : « Lots non
  soldés dont la péremption tombe dans les 30 jours. La remise proposée est
  indicative : elle n'est jamais appliquée automatiquement. »
  (`batches.alerts.subtitle`).
- Chaque lot affiche « J-{days} » (`batches.badge.days`), la quantité et la
  date de péremption (`batches.alerts.expiration`).
- La **remise conseillée** est chiffrée : « Remise conseillée : -{rate} % —
  prix conseillé {price} » (`batches.alerts.discount`). Si le prix conseillé
  passerait sous le prix d'achat, l'application le dit : « Remise non
  rentable : le prix conseillé descendrait sous le prix d'achat. »
  (`batches.alerts.notProfitable`).
- Les **sorties de stock** consomment les lots **FEFO** (péremption la plus
  proche d'abord) : « Produit suivi en lots : la sortie consomme les lots par
  péremption la plus proche (FEFO). » (`batches.loss.batchesHint`).

### 4.4 La réception de lot

- Écran « Réception de lot » (`batches.receipt.title`) : produit, quantité
  reçue, **numéro de lot** (`batches.receipt.batchNumber`), **date de
  péremption** (`batches.receipt.expirationDate`) et motif facultatif
  (`batches.receipt.reason`).
- Si le produit a du stock mais **aucun lot**, un **lot d'ouverture** est
  créé à la date saisie : « Ce produit a encore du stock et aucun lot : un
  lot d'ouverture est créé avec cette date. » (`batches.receipt.openingExpirationHint`).

### 4.5 Les pertes

- Écran « Sorties par perte » (`batches.loss.title`) : produit, **type de
  sortie** (`batches.loss.type`), quantité perdue et **motif obligatoire**
  (« Le motif est obligatoire : il est enregistré dans le journal d'audit. »,
  `batches.loss.reasonHint`).
- Les types sont : « Péremption », « Abîmé (coupure ENEO) », « Vol »
  (`batches.lossTypes.*`).
- La perte est **valorisée au prix d'achat** et affichée : « Perte valorisée
  au prix d'achat : {amount} » (`batches.loss.resultAmount`).
- Le résultat confirme la trace : « Trace d'audit enregistrée (STOCK_ADJUST). »
  (`batches.loss.resultAudit`).

### 4.6 L'inventaire physique

- Écran « Inventaire physique » (`stocktake.title`).
- On saisit la **quantité réellement comptée** — « Saisissez la quantité
  trouvée en rayon, et non l'écart : le calcul est fait par le serveur. »
  (`stocktake.countedQuantityHint`).
- Le **motif de l'écart est obligatoire** (`stocktake.reasonHint`).
- Si le compté **dépasse** le stock en base, la **date de péremption du
  surplus** est obligatoire : « Obligatoire si le compté dépasse le stock en
  base : le surplus est versé dans un lot d'ouverture. »
  (`stocktake.surplusExpirationDateHint`).
- L'écart est **valorisé au prix d'achat** : « Valorisé au prix d'achat :
  {amount} » (`stocktake.result.value`).

### 4.7 L'historique des mouvements

**Écran** : `/inventory/movements` — « Historique des mouvements »
(`movements.title`) : « Toutes les entrées et sorties de stock, produit par
produit : traçabilité complète du grand livre du stock. »
(`movements.subtitle`).

Les types de mouvement sont : « Entrée en stock », « Sortie (vente) », «
Perte (péremption) », « Perte (casse) », « Perte (vol) », « Décomposition
carton », « Ajustement d'inventaire » (`movements.types.*`).

---

## 5. Fournisseurs et achats

**Écran** : `/suppliers` — permission `purchases`.

### 5.1 Les fournisseurs

- Titre « Fournisseurs » (`suppliers.suppliers.title`), bouton « Nouveau
  fournisseur » (`suppliers.suppliers.create`).
- Champs : nom, téléphone (**non unique** — `suppliers.suppliers.phoneHint`),
  société, adresse.
- Le **solde impayé** total est affiché (« Solde impayé »,
  `suppliers.suppliers.balance`) ; la saisie l'ajuste, et l'écart est porté
  par la **dette d'ouverture** : « Dette totale du fournisseur. La saisie
  ajuste le solde impayé total : l'écart est porté par la dette d'ouverture,
  les dettes de bons de commande ne sont jamais modifiées. »
  (`suppliers.suppliers.balanceHint`).
- La suppression est **refusée** si le fournisseur porte des bons de commande,
  des produits ou une dette non soldée (`suppliers.suppliers.deleteDescription`).

### 5.2 Les bons de commande

- Écran « Bons de commande » (`suppliers.orders.title`) : « Création, réception
  (stock et lots) et suivi payé/impayé. » (`suppliers.orders.subtitle`).
- Chaque ligne porte produit, quantité et **coût unitaire**
  (`suppliers.orders.unitCost`) ; le catalogue rappelle le prix d'achat
  courant (« Prix d'achat du catalogue : {amount} »,
  `suppliers.orders.catalogPrice`).
- La **réception** demande, pour chaque ligne, le **numéro de lot** et la
  **date de péremption** : « Saisissez le numéro de lot et la date de
  péremption de chaque ligne du bon {reference}. »
  (`suppliers.orders.receiveDescription`).
- Les bons impayés sont comptés par fournisseur (« {count} bon impayé »,
  `suppliers.suppliers.unpaidOrders`).

---

## 6. Clients, fidélité et dettes

**Écrans** : `/customers` et `/customers/[id]` (carnet), `/debts` (vue
dettes) — permission `debts`.

### 6.1 Le carnet clients

- « Carnet clients » (`customers.title`), recherche par nom ou téléphone
  (`customers.search.hint`).
- Bouton « Nouveau client » (`customers.list.create`) : nom, téléphone
  (**unique**, format camerounais — `customers.form.phoneHint`), quartier,
  **langue préférée** et **plafond de crédit** (`customers.form.creditLimit`).
- La langue préférée est le **critère de choix de la langue des relances** :
  « Langue du client : elle sert à la langue des relances WhatsApp, jamais à
  celle de l'interface. » (`customers.form.preferredLangHint`).
- Les points de fidélité **se gagnent par les ventes** et ne sont jamais
  saisis : « Les points de fidélité se gagnent par les ventes et ne sont
  jamais saisis. » (`customers.form.editDescription`).
- La suppression est **refusée** si le client porte un historique : « Ce
  client porte un historique (ventes ou dettes) : sa suppression sera refusée
  et le refus sera tracé. » (`customers.list.delete` /
  `customers.delete.historyWarning`).

### 6.2 La vue dettes

Deux écrans portent la vue dettes :

| Écran | Contenu |
| :--- | :--- |
| `/debts` | La vue dettes **avec** l'**encaissement d'un remboursement** : liste triable, jauge du plafond, relance WhatsApp, lien « Fiche client », **un bouton « Encaisser un remboursement » par dette non soldée** |
| `/customers` | La **même** vue — **y compris** le bouton d'encaissement d'un remboursement |

- La liste est triable : « Urgentes en tête (plus de 30 jours) », « Par
  statut », « Par montant », « Par échéance », « Par client »
  (`customers.debts.sort.*`).
- Les niveaux de retard sont : « En cours », « Échéance proche », « En
  retard » (`customers.debts.level.*`) ; l'urgence est marquée « Urgente »
  (`customers.debts.urgent`).
- La **jauge du plafond** indique « Plafond peu consommé », « Plafond presque
  atteint », « Plafond atteint ou dépassé » (`customers.gauge.level.*`), et
  « Consommé {consumed} sur {limit} » (`customers.gauge.detail`).
- Un client sans plafond affiche « Aucun plafond » (`customers.gauge.noLimit`).

> **Encaissement d'un remboursement — sur les deux écrans.** Depuis l'onglet
> « Dettes » (`/debts`) comme depuis le carnet (`/customers`), un bouton
> « Encaisser un remboursement » (`customers.refund.action`) permet
> d'encaisser un remboursement de dette client (`FCT-704`) : le bouton est
> proposé **une fois par dette non soldée**. L'action est **la même** des deux
> côtés : elle est portée par un module `"use server"` **dédié**
> (`src/server/customers/debt-payment-actions.ts`), importé par les **pages**
> (composants serveur) et injecté dans le carnet — **aucun** composant client
> n'importe un module `"use server"`, ce qui évite l'extraction du manifeste
> d'actions dans un chunk partagé. La permission requise reste **`debts`**,
> celle qui protège déjà `/debts` : l'accès n'est **pas élargi**. Le service
> revérifie côté serveur l'auteur, la caisse ouverte, le mode de paiement, le
> motif et le **bornage** du montant au solde restant dû (`NFR-03`). La fiche
> `/customers/[id]`, elle, reste **en lecture**.

### 6.3 La relance WhatsApp

- Bouton « Relancer par WhatsApp » (`customers.reminder.action`) : **un
  clic**, le lien `wa.me` ouvre WhatsApp avec le message **déjà rempli** —
  « Ce lien ouvre WhatsApp avec le message déjà rempli : rien n'est envoyé
  automatiquement. » (`customers.reminder.hint`).
- Le message est **en lecture seule** (« Message en lecture seule : c'est
  exactement ce que le client lira. », `customers.reminder.readOnly`) et il
  est rédigé **dans la langue du client** : « Message rédigé en {language} —
  la langue du client. » (`customers.reminder.clientLanguage`).
- Deux modèles existent : « Rappel » (`customers.reminder.kindReminder`) et
  « Relance urgente » (`customers.reminder.kindUrgent`).
- Si le téléphone est illisible, **aucun lien** n'est produit.

### 6.4 L'encaissement d'un remboursement de dette

Bouton « Encaisser un remboursement » (`customers.refund.action`) :

| Élément | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Montant | « Montant remboursé » | `customers.refund.dialog.amount` |
| Mode | « Mode de paiement » | `customers.refund.dialog.method` |
| Référence | « Référence de transaction » | `customers.refund.dialog.reference` |
| Action | « Encaisser » | `customers.refund.dialog.submit` |

Règles :

- Le montant est **borné au solde restant dû** : « Le montant dépasse le
  solde restant dû : un surpaiement est refusé. »
  (`customers.refund.errors.amountExceedsBalance`).
- Un remboursement est un **mode unique** : « Espèces, MTN MoMo ou Orange
  Money : un remboursement est un mode unique. Le crédit ne rembourse pas une
  dette. » (`customers.refund.dialog.methodHint`).
- Le **crédit ne rembourse pas** une dette : « Le crédit ne rembourse pas une
  dette : une dette ne s'éteint pas en s'endettant. »
  (`customers.refund.errors.creditNotAllowed`).
- La **référence de transaction** est obligatoire pour MoMo et Orange Money
  (`customers.refund.errors.referenceRequired`).
- Une **caisse ouverte** est obligatoire (`customers.refund.errors.shiftClosed`).

### 6.5 L'historique client

**Écran** : `/customers/[id]` — en **lecture**.

- « Historique client » (`customers.history.title`) : achats, dettes,
  remboursements et points de fidélité.
- La synthèse affiche le total des achats, le total remboursé, l'encours, le
  remboursé par le client, les points gagnés, convertis et le solde de points
  (`customers.history.summary.*`).
- Les **tickets suspendus** et les **ventes annulées** ne sont pas comptés
  dans l'historique (`customers.history.summary.excludedOpen`,
  `customers.history.summary.excludedCancelled`).
- Les ventes y portent leur badge de tarification : « Prix gros »
  (`customers.history.sales.badgeWholesale`) ou « Prix détail sur dérogation »
  (`customers.history.sales.badgeDetailPrice`).

---

## 7. Dépenses et contre-passation

**Écran** : `/admin/expenses` — permission `management`.

- Titre « Dépenses » (`expenses.title`) : « Charges de la boutique : loyer,
  ENEO, Camwater, transport, ration, salaires, divers. »
  (`expenses.subtitle`).
- Saisie : titre, catégorie, montant, date, description facultative
  (`expenses.form.*`).
- Les **charges fixes** (loyer, ENEO, Camwater) **alimentent le seuil de
  rentabilité mensuel** : « Les charges fixes (loyer, ENEO, Camwater)
  alimentent le seuil de rentabilité mensuel. » (`expenses.form.categoryHint`).

### 7.1 La contre-passation

Une dépense **ne se modifie ni ne se supprime jamais**. Elle s'annule par une
**écriture contraire**, qui reste visible dans le registre :

- Bouton « Contre-passer » (`expenses.counterpass.action`), badge
  « contre-passée » (`expenses.counterpass.badge`).
- Le dialogue l'explique : « La dépense « {title} » ne sera ni modifiée ni
  supprimée : elle sera annulée par une écriture qui reste visible dans le
  registre. » (`expenses.counterpass.dialogDescription`).
- Le **motif de l'annulation** est obligatoire : « Au moins 3 caractères : le
  motif explique pourquoi la dépense est annulée. »
  (`expenses.counterpass.reasonHint`).
- L'écriture porte son auteur et sa date (`expenses.counterpass.entryAuthor`,
  `expenses.counterpass.entryDate`).
- Une dépense contre-passée est **exclue** des charges, du seuil de
  rentabilité et du bénéfice net : « Dépense exclue des charges, du seuil de
  rentabilité et du bénéfice net. » (`expenses.counterpass.excluded`).

---

## 8. Tableau de bord et exports

**Écrans** : `/analytics` et `/analytics/print` — permission `reports`.

### 8.1 Les indicateurs

| Bloc | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Chiffre d'affaires | « Chiffre d'affaires » | `analytics.revenue.title` |
| Marge brute | « Marge brute » | `analytics.revenue.grossMargin` |
| Marge nette | « Marge nette » | `analytics.revenue.netMargin` |
| Pertes par cause | « Pertes par cause » | `analytics.losses.title` |
| Seuil de rentabilité | « Seuil de rentabilité mensuel » | `analytics.breakEven.title` |
| Bénéfice net | « Bénéfice net du mois » | `analytics.netProfit.title` |
| Dettes | « Dettes » | `analytics.debts.title` |
| Écarts de caisse | « Écarts de caisse récents » | `analytics.cash.title` |
| Top produits | « Top 5 produits par marge » | `analytics.topProducts.title` |

### 8.2 La marge nette réelle

- La formule affichée est explicite : « Marge nette = chiffre d'affaires −
  coût de revient. » (`analytics.revenue.marginHint`).
- Le bénéfice net du mois : « Bénéfice net = marge nette − pertes −
  dépenses. » (`analytics.netProfit.hint`).
- Les **remises de ticket** sont réparties au prorata des lignes
  (`analytics.topProducts.hint`).
- Le chiffre d'affaires **inclut les ventes à crédit** ; l'encaissement est
  suivi par la caisse et le Rapport Z (« Le chiffre d'affaires inclut les
  ventes à crédit ; l'encaissement est suivi par la caisse et le Rapport Z. »,
  `analytics.revenue.creditNote`).
- Les dettes clients et les dettes fournisseurs sont **comptées séparément**
  (`analytics.debts.separate`) et les dettes clients **ne sont pas** de la
  trésorerie disponible (`analytics.debts.hint`).

### 8.3 Le seuil de rentabilité

« Seuil = charges fixes ÷ taux de marge brute. » (`analytics.breakEven.hint`).
Le seuil ne couvre que les charges fixes ; les charges variables sont
déduites du bénéfice net (`analytics.breakEven.scopeHint`).

### 8.4 Les exports

- « Exporter en CSV » (`analytics.exports.csv`) et « Imprimer / Enregistrer en
  PDF » (`analytics.exports.print`).
- L'écran d'impression est `/analytics/print` : « Rapport du tableau de bord »
  (`analytics.print.title`), arrêté au moment de l'impression
  (`analytics.print.generatedAt`).
- L'export est **non bloquant** : s'il échoue, « L'export n'a pas pu être
  produit. » (`analytics.exports.failed`) — l'écran reste utilisable.

---

## 9. Rapports de caisse et Rapport Z

**Écrans** : `/reports/shifts` et `/reports/shifts/[id]` — permission
`reports`.

### 9.1 L'historique des shifts

- « Historique des shifts » (`pos.report.history.title`), filtres : caisse,
  caissier, dates (`pos.report.history.filters.*`), export « Exporter en CSV »
  (`pos.report.history.export`).
- Colonnes : caisse, caissier, ouverture, clôture, ventes, CA, écart, statut,
  actions (`pos.report.history.columns.*`).

### 9.2 Le Rapport Z

**Écran** : `/reports/shifts/[id]` — « Rapport Z » (`pos.report.z.title`),
« Rapport de fin de shift — {shop} » (`pos.report.z.subtitle`).

Les **sept blocs** du modèle de rapport Z sont rendus :

| Bloc | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| 1 | « 1. Identité » | `pos.report.z.blocks.identity` |
| 2 | « 2. Chiffre d'affaires » | `pos.report.z.blocks.revenue` |
| 3 | « 3. Encaissements par mode » | `pos.report.z.blocks.payments` |
| 4 | « 4. Caisse » | `pos.report.z.blocks.cashbox` |
| 5 | « 5. Mouvements de caisse » | `pos.report.z.blocks.movements` |
| 6 | « 6. Dettes du shift » | `pos.report.z.blocks.debts` |
| 7 | « 7. Alertes » | `pos.report.z.blocks.alerts` |

Le bloc « Caisse » donne le **fond initial**, le **montant attendu**, le
**montant compté** et l'**écart** (`pos.report.z.fields.*`) — c'est le seul
endroit où le montant attendu est visible. Le Rapport Z s'exporte en CSV et
s'imprime (`pos.report.z.export`, `pos.report.z.print`).

### 9.3 Les alertes du Rapport Z

Quatre familles d'alertes : « Écart de caisse », « Remise supérieure à 10 % »,
« Vente annulée ou remboursée », « Action sensible tracée »
(`pos.report.z.alerts.*`).

---

## 10. Journal d'audit

**Écran** : `/admin/audit` — permission `management`.

- « Journal d'audit » (`audit.title`) : « Consultation des actions tracées,
  par utilisateur, par action et par période. » (`audit.subtitle`).
- **Lecture seule** : « Consultation en lecture seule : le journal est
  inaltérable (append-only). » (`audit.readOnly`).
- Filtres : utilisateur, action, période (`audit.filters.*`) ; ils sont
  appliqués **côté serveur**, l'URL reste partageable (`audit.filters.hint`).
- Export : « Exporter le journal filtré (CSV) »
  (`audit.exports.journalCsv`) et « Exporter le rapport d'anomalies (CSV) »
  (`audit.exports.anomalyCsv`).

### 10.1 Le rapport hebdomadaire d'anomalies

- « Rapport hebdomadaire des anomalies » (`audit.anomalies.title`), sur une
  fenêtre glissante de 7 jours (`audit.anomalies.period`).
- Trois sections : « Écarts de caisse » (`audit.anomalies.cashTitle`), «
  Annulations par caissier » (`audit.anomalies.cancellationsTitle`), « Remises
  excessives par caissier » (`audit.anomalies.discountsTitle`).
- Un **seuil d'alerte** est affiché (« Seuil d'alerte : {count} occurrences
  sur 7 jours. », `audit.anomalies.threshold`) ; au-delà, le bloc affiche
  « Seuil d'alerte atteint » (`audit.anomalies.frequent`).

> **Le journal n'a aucune route d'écriture ni de suppression.** Toute écriture
> passe par les Server Actions des écrans métier, dans la **même transaction**
> que l'opération métier. C'est une propriété vérifiée automatiquement —
> voir `docs/DURCISSEMENT.md`.

---

## 11. Paramètres de la boutique

**Écran** : `/admin/settings` — permission `settings`.

- « Paramètres de la boutique » (`settings.title`) : nom, quartier, téléphone
  de la boutique et valeur du point de fidélité (`settings.subtitle`).
- Le **téléphone de la boutique** sert au lien WhatsApp du reçu ; la valeur
  masquée `6XX XXX XXX` est acceptée et signifie « non configuré » : elle ne
  produit aucun lien WhatsApp (`settings.form.shopPhoneHint`).
- La **valeur d'un point de fidélité** est un entier en FCFA, 1 000 FCFA par
  défaut : « Montant en FCFA par point (1 000 FCFA = 1 point par défaut). La
  valeur s'applique aux ventes à venir : les points déjà gagnés restent
  figés. » (`settings.form.loyaltyPointValueHint`).
- Action « Enregistrer » (`settings.form.save`) ; confirmation « Paramètres
  enregistrés. » (`settings.form.saved`).

---

## 12. Gérer les caisses

**Écran** : `/admin/registers` — permission `cashRegisters`.

**Ce que l'écran montre** : la **console de consolidation** des caisses — pour
chaque poste de travail, son **état**, son **CA encaissé**, son **nombre de
shifts** et son **dernier fond déclaré** ([§ 12.2](#122-la-console-de-consolidation)) —
et les quatre actions de gestion : **créer**, **renommer**, **désactiver**,
**réactiver**.

### 12.1 Ce qu'est une caisse

Une **caisse** est un **poste de travail** de la boutique : « Comptoir A »,
« Comptoir fruits », « Téléphone du fond de salle ». Ce n'est **ni** un
terminal, **ni** un appareil : une caisse n'est rattachée à aucune machine et
à aucune session. Le lien entre une caisse et le poste physique qui l'utilise
est porté par le **shift** — la session d'ouverture et de fermeture.

| Ce que la caisse **est** | Ce qu'elle **n'est pas** |
| :--- | :--- |
| Un **poste de travail** nommé, unique dans la boutique | Un **terminal** ou un appareil, câblé à une machine |
| L'objet **choisi** à l'ouverture d'un shift (`/pos/shift`) | Un tiroir, un lecteur, une imprimante |
| Une **entrée de l'historique** : Rapport Z et historique des shifts la nomment | Un élément **effaçable** : elle se désactive, elle ne se supprime pas |

> **Une caisse par comptoir, une par téléphone.** L'écran d'ouverture propose
> **toutes** les caisses actives : c'est le caissier qui choisit son poste à
> chaque ouverture.

### 12.2 La console de consolidation

L'écran liste les **postes de travail** de la boutique et affiche, **pour
chaque caisse**, **quatre** informations de consolidation :

| Information | Ce qu'elle dit | Clés i18n |
| :--- | :--- | :--- |
| **L'état** | « Ouverte », « Fermée » ou « Désactivée » | `registers.state.open` · `registers.state.closed` · `registers.state.disabled` |
| **Le CA encaissé** | Le **cumul total** des ventes encaissées de la caisse | `registers.columns.salesTotal` (`registers.hints.salesTotal`) |
| **Le nombre de shifts** | Le nombre de shifts portés par la caisse, tout l'historique | `registers.columns.shiftCount` (`registers.hints.shiftCount`) |
| **Le dernier fond déclaré** | Le fond de caisse déclaré par le caissier à son dernier shift | `registers.columns.lastFloat` (`registers.hints.lastFloat`) |

La ligne de la caisse porte en outre le **volume de ventes encaissées** —
« 12 ventes encaissées » (`registers.hints.salesCount`).

**Les trois états sont exclusifs** :

| État | Quand | Ce que l'écran affiche |
| :--- | :--- | :--- |
| **Désactivée** | la caisse n'est plus active | badge « Désactivée » (`registers.state.disabled`) — la caisse **reste listée** : elle a servi, son historique ne disparaît pas |
| **Ouverte** | la caisse est active **et** porte un shift ouvert | badge « Ouverte » (`registers.state.open`) |
| **Fermée** | la caisse est active **et** ne porte aucun shift ouvert | badge « Fermée » (`registers.state.closed`) |

**La convention du CA encaissé.** Le chiffre est un **cumul total**, **hors
période** et **hors remboursements** : « Cumul total, hors période »
(`registers.hints.salesTotal`), « Le CA encaissé cumule les ventes encaissées
depuis l'origine : hors période et hors remboursements. »
(`registers.hints.salesTotalNote`). Concrètement :

- il ne se lit **pas** comme un total du jour : l'écran n'ouvre **aucun**
  filtre de période, et le libellé le dit ;
- la vente **remboursée** n'y entre pas : c'est un retour de marchandise, compté
  par le Rapport Z au titre des mouvements de caisse — pas au titre des ventes
  encaissées ;
- le ticket **suspendu** n'y entre pas non plus : ce n'est pas une vente
  encaissée.

**Le dernier fond déclaré** est une **déclaration** du caissier, pas un
montant calculé : c'est le fond de caisse qu'il a saisi à l'ouverture de son
dernier shift (« Fond déclaré par le caissier au dernier shift »,
`registers.hints.lastFloat`). Une caisse qui **n'a jamais** porté de shift
n'a **aucun** fond déclaré : elle affiche le tiret « — »
(`registers.value.none`), **jamais** « 0 FCFA », qui serait un chiffre faux.

**Deux dispositions, une seule liste.** Sur **grand écran**, la console est un
tableau à six colonnes (Nom · État · CA encaissé · Shifts · Dernier fond
déclaré · Actions) ; sur **téléphone**, elle devient une **fiche** par caisse,
lisible **à une main**, sans défilement horizontal. Les deux portent **la
même** liste : aucune caisse n'y est filtrée, masquée ni triée.

> **La consolidation est lue, jamais recalculée.** La somme du CA est faite
> **en base** et rendue en **chaîne décimale exacte** (jamais en `Float`) ; le
> fond déclaré est lu sur le shift le plus récent ; l'état d'ouverture est lu
> sur les shifts, qui en sont la source de vérité. L'écran **n'affiche que ce
> que le serveur a constaté** — il ne recalcule ni un cumul, ni un fond, ni un
> état.

> **Où lire le détail de cette console.** L'**audit** de la gestion des
> caisses et la **note de réalisation** du 25/12/2026 sont dans
> `docs/GESTION_CAISSES.md` (§ 7) ; le **relevé de recette** — preuves,
> compteurs et limites — est dans `docs/RECETTE.md` (§ 4.19 et § 5.7 pour la
> consolidation, § 4.21 et § 5.9 pour la **preuve HTTP** de la phase 13).

### 12.3 Créer une caisse

Bouton « Créer la caisse » (`registers.actions.create`), dialogue « Créer une
caisse » (`registers.dialogs.createTitle`).

| Champ | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Nom | « Nom de la caisse » | `registers.fields.name` |

Règles :

- Le **nom est libre** : « Comptoir A », « Comptoir fruits » — il n'est ni
  traduit ni normalisé (« Le nom est libre — « Comptoir A », « Comptoir
  fruits » — et il doit être unique dans la boutique. »,
  `registers.fields.nameHint`).
- Le nom est **obligatoire** : un nom vide est refusé (« Le nom de la caisse
  est obligatoire. », `pos.shift.errors.register-name-required`).
- Le nom est **unique** dans la boutique : un nom déjà pris est refusé (« Ce
  nom de caisse est déjà utilisé. », `pos.shift.errors.register-name-taken`).
- La caisse est créée **active et fermée** : « La caisse est créée active et
  fermée : elle portera son premier shift dès son ouverture. »
  (`registers.dialogs.createDescription`). Confirmation : « La caisse a été
  créée. » (`registers.feedback.created`).

### 12.4 Renommer une caisse

Action « Renommer » (`registers.actions.rename`), dialogue « Renommer la
caisse » (`registers.dialogs.renameTitle`).

- Le nouveau nom remplace l'ancien **dans le sélecteur d'ouverture** et
  **dans le Rapport Z** : « Le nouveau nom remplace l'ancien dans le
  sélecteur d'ouverture et dans le Rapport Z. L'ancien nom reste dans le
  journal d'audit. » (`registers.dialogs.renameDescription`).
- Confirmation : « La caisse a été renommée. » (`registers.feedback.renamed`).

### 12.5 Désactiver une caisse

Action « Désactiver » (`registers.actions.deactivate`), dialogue « Désactiver
la caisse » (`registers.dialogs.deactivateTitle`).

- **Une caisse se désactive, elle ne se supprime jamais.** L'écran ne propose
  **aucune** action de suppression : une caisse qui a servi reste visible dans
  l'historique des shifts et dans le Rapport Z. « La caisse disparaît du
  sélecteur d'ouverture ; son historique de shifts et son volume de ventes
  restent consultables. » (`registers.dialogs.deactivateDescription`).
- Le **motif est obligatoire** : « Motif de la désactivation »
  (`registers.fields.reason`), « Obligatoire : le motif est conservé dans le
  journal d'audit, avec son auteur et son horodatage. »
  (`registers.fields.reasonHint`). Un motif vide est refusé (« Le motif de la
  désactivation est obligatoire. », `registers.errors.deactivationReasonRequired`).
- Une caisse qui porte un **shift ouvert** ne peut pas être désactivée :
  « Une caisse portant un shift ouvert ne peut pas être désactivée :
  clôturez d'abord son shift. » (`registers.dialogs.deactivateWarning`) ; le
  refus serveur est « Cette caisse porte un shift ouvert : clôturez-le avant
  de la désactiver. » (`pos.shift.errors.register-has-open-shift`).
- Confirmation : « La caisse a été désactivée. »
  (`registers.feedback.deactivated`).
- Le **badge d'état** de la caisse passe alors à « Désactivée »
  (`registers.state.disabled`) : la caisse reste **listée** dans la console, et
  sa consolidation — CA encaissé, nombre de shifts, dernier fond déclaré —
  reste **consultable**.

### 12.6 Réactiver une caisse

Action « Réactiver » (`registers.actions.reactivate`), proposée sur la ligne
d'une caisse désactivée. La caisse redevient **active** et **retourne dans le
sélecteur d'ouverture** du poste de caisse.

> **Le badge n'affiche plus « Active ».** L'écran affiche désormais l'**état
> consolidé** de la caisse, qui est l'une des **trois** valeurs de
> `registers.state.*` :
>
> | État après réactivation | Badge affiché | Clé i18n |
> | :--- | :--- | :--- |
> | la caisse ne porte **aucun** shift ouvert | « **Fermée** » | `registers.state.closed` |
> | la caisse porte un **shift ouvert** | « **Ouverte** » | `registers.state.open` |
>
> En pratique, une caisse **réactivée** est **toujours** affichée « **Fermée** » :
> une caisse qui porte un shift ouvert **ne peut pas** être désactivée (§ 12.5),
> et la réactivation ne modifie que l'activation de la caisse — elle ne touche
> à aucun shift. La caisse redevient « **Ouverte** » au moment où un caissier
> lui ouvre un shift.

Confirmation : « La caisse a été réactivée. »
(`registers.feedback.reactivated`).

### 12.7 L'effet sur le poste de caisse

| Situation | Ce qui se passe |
| :--- | :--- |
| La caisse est désactivée | Elle **disparaît** du sélecteur de caisse de l'écran d'ouverture (`/pos/shift`) |
| Tentative d'ouverture d'un shift sur une caisse désactivée | L'ouverture est **refusée côté serveur** : « Cette caisse est désactivée : ouvrez une caisse active. » (`pos.shift.errors.register-disabled`) — le refus ne dépend d'aucun état d'interface |
| Le caissier passe par l'URL plutôt que par le sélecteur | La caisse est relue **dans la transaction** d'ouverture : le refus est le même |

> **La désactivation n'efface rien.** Le volume de ventes encaissées et
> l'historique des shifts de la caisse restent consultables ; ils ne sont
> simplement plus proposés à l'ouverture.

### 12.8 Qui peut gérer les caisses

- L'écran exige la permission **`cashRegisters`** (« Caisses »,
  `roles.capabilities.cashRegisters`) : « Gérer les caisses (création,
  renommage, désactivation, réactivation) »
  (`roles.capabilityDescriptions.cashRegisters`).
- Par défaut, elle est accordée à l'**`ADMIN` seul** — comme `users` et
  `settings`. Un `MANAGER` qui la porte obtient alors l'accès à
  `/admin/registers` ; un `MANAGER` qui ne la porte pas reçoit une **403**.
- L'`ADMIN` peut l'**accorder ou la retirer** à n'importe quel rôle depuis
  `/admin/roles` (matrice rôle × permissions, voir le [§ 3](#3-matrice-des-permissions)).
- Une **modification de la matrice ne s'applique qu'à la prochaine connexion**
  : une session déjà ouverte conserve ses permissions.

### 12.9 La traçabilité

Les quatre opérations sont inscrites au journal d'audit — consultable dans
`/admin/audit` : `REGISTER_CREATED`, `REGISTER_RENAMED`,
`REGISTER_DEACTIVATED`, `REGISTER_REACTIVATED`. Chaque écriture porte
l'auteur, l'horodatage et le détail (ancien nom, motif) ; le journal est
**append-only** : aucune entrée ne peut être modifiée ni supprimée.

### 12.10 Ce que le poste de travail impose aux caissiers

La gestion des caisses ne se résume pas à la console : elle encadre le
**travail** des caissiers. Trois règles sont **serveur** — elles ne dépendent
d'aucun état d'interface.

| Règle | Ce que l'administrateur doit savoir |
| :--- | :--- |
| **Un caissier = un shift ouvert** | Un caissier n'encaisse que sur **un** poste à la fois : « Vous avez déjà un shift ouvert : clôturez-le avant d'en ouvrir un autre. » (`pos.shift.errors.cashier-shift-already-open`). Pour changer de caisse, le caissier **clôture** son shift, puis en ouvre un autre. La règle **gouverne l'ouverture**, pas la clôture. |
| **Le tiroir laissé ouvert par un collègue** | La **clôture à l'aveugle** est une opération **sur le tiroir** : un caissier (ou un gérant) qui arrive sur un poste laissé ouvert par quelqu'un d'autre **peut le clôturer**. L'écran l'annonce : « Tiroir en attente de clôture : le shift de cette caisse a été ouvert par {name}. Clôturez-le pour réconcilier le tiroir. » (`pos.shift.state.pendingClose`). Le panneau de clôture est **proposé**, et non refusé. |
| **La caisse désactivée n'ouvre aucun shift** | « Cette caisse est désactivée : ouvrez une caisse active. » (`pos.shift.errors.register-disabled`) — le refus est **serveur** : il est relu dans la transaction d'ouverture, jamais déduit de l'interface (§ 12.7). |

> **Le dernier choix de caisse est une commodité, pas une règle.** Le poste
> mémorise la dernière caisse choisie et la **pré-sélectionne** au prochain
> écran d'ouverture ; le caissier reste **libre** de choisir une autre caisse
> (`/pos/shift`). La caisse **courante** — celle sur laquelle le caissier
> encaisse — est affichée en permanence dans l'en-tête
> (`common.currentRegister`).

> **Ce que la preuve HTTP établit.** La preuve
> `src/lib/__tests__/p137-register-http-proof.test.ts` rejoue, sur
> l'application servie, les **six** cas de la phase 13 : la console servie à
> un porteur de `cashRegisters`, le refus **403** d'un `MANAGER` sans la
> permission, le refus d'un **appel direct** à une Server Action de caisse
> sans permission (sans création ni trace), le refus `register-name-taken`,
> la **clôture à l'aveugle** proposée sur le tiroir d'un autre caissier, et le
> refus `cashier-shift-already-open`. Détail : `docs/RECETTE.md` § 4.21.

---

## 13. Exploitation de l'application

### 13.1 Installer la PWA

L'application est une **PWA installable** :

1. Ouvrir l'application dans le navigateur du poste (`/pos`).
2. Utiliser la commande d'installation du navigateur (« Installer l'app » /
   « Add to Home screen »).
3. L'icône et l'écran de démarrage sont générés à partir du manifeste
   `/manifest.webmanifest` : icônes **PNG** 192 et 512 px, plus une icône
   `maskable`, `display: standalone`, `start_url: /pos`.

> **Réserve `AC-13` / `FCT-901`** : l'**installation réelle** sur un appareil
> Android et le **lancement hors-ligne** ne sont pas observables par une
> requête HTTP — l'outillage du projet ne comporte aucun navigateur piloté.
> Ils sont à confirmer sur un **poste Android réel** (recette terrain).

### 13.2 Le mode hors-ligne

- Le Service Worker est enregistré automatiquement (`/sw.js`) ; il ne sert que
  la **coquille** de l'application. Les **données métier** ne passent jamais
  par lui : elles vivent dans la base locale du poste (Dexie / IndexedDB).
- Les écritures (POST) ne sont **jamais** mises en cache ni rejouées
  automatiquement : aucun double encaissement n'est possible.
- Hors-ligne, seuls les **espèces** sont acceptés (voir le
  [guide du caissier](GUIDE_CAISSIER_FR.md), section 14).
- **Les écrans de gestion se dégradent explicitement.** Hors-ligne, un écran
  de gestion n'affiche **pas** une page d'erreur brute : il affiche « Réseau
  indisponible », l'explication que l'écran a besoin du réseau, et **deux**
  sorties — « Réessayer » et « Aller à la caisse ». La caisse, elle, continue
  de fonctionner : les ventes restent enregistrées sur le poste et se
  synchroniseront au retour du réseau.
- **Dix des onze écrans de gestion** portent cette frontière. **Exception :
  `/analytics`**, qui est un segment racine et n'a pas encore reçu de borne :
  il peut afficher l'erreur brute du framework hors-ligne — c'est un **écart
  connu**, consigné dans
  [l'audit de parité](PARITE_HORS_LIGNE.md) § 0.4.

### 13.3 La sauvegarde de la base

La base est un **PostgreSQL 16 embarqué** dans le dépôt (binaires dans `.pg/`,
cluster dans `.pgdata/`). Sauvegarder la boutique, c'est sauvegarder le
répertoire `.pgdata/` :

```bash
# 1. arrêter proprement le serveur PostgreSQL
scripts/db.sh stop

# 2. copier le cluster
cp -a .pgdata/ /chemin/vers/sauvegarde/kwame-pgdata-$(date +%F)

# 3. redémarrer
scripts/db.sh start
```

> `.pg/` et `.pgdata/` sont **ignorés par Git** : ils ne sont pas dans le
> dépôt. Une sauvegarde du dépôt **ne suffit pas** : le cluster PostgreSQL
> doit être sauvegardé **séparément**.

### 13.4 Redémarrer les services

```bash
scripts/db.sh status   # état du serveur PostgreSQL
scripts/db.sh start    # démarrer PostgreSQL
scripts/db.sh stop     # arrêter PostgreSQL
npm run start          # démarrer l'application (build de production)
```

En développement : `npm run dev`.

### 13.5 Mettre à jour l'application

```bash
npm install
npm run build
npm run start
```

> Le **build** change l'identifiant de build de Next.js, donc le nom des
> caches du Service Worker : l'ancien cache est purgé automatiquement à
> l'activation du nouveau Service Worker. Il n'y a donc **pas** de cache
> périmé à purger manuellement.

---

## 14. Ce qu'il ne faut **pas** faire

| Interdit | Pourquoi |
| :--- | :--- |
| **Écrire directement en SQL** dans la base | Les écritures passent exclusivement par les Server Actions et les API : c'est le seul chemin qui applique les règles métier, les permissions et la trace d'audit. Une écriture directe échappe à la traçabilité **et** casse l'invariant « Σ lots = stock » |
| **Modifier ou supprimer une entrée de `AuditLog`** | Le journal est **append-only** : aucune route d'écriture ni de suppression n'existe, et le serveur refuse toute mutation. Une correction passe par une **contre-passation** (dépenses) ou une **écriture opposée** |
| **Désactiver le dernier `ADMIN` actif** | L'application deviendrait ingérable : le garde-fou refuse l'opération (« Impossible : ce compte est le dernier administrateur actif. ») |
| **Retirer `management` et `users` au rôle `ADMIN`** | Même garde-fou : le rôle Administrateur doit conserver ces deux permissions |
| **Changer une permission sans prévenir les utilisateurs** | La modification ne s'applique qu'**à la prochaine connexion** : une session déjà ouverte conserve ses anciennes permissions |
| **Imprimer un reçu avant la validation de la vente** | L'impression est **non bloquante** et **postérieure** à l'encaissement : un reçu imprimé avant validation correspond à une vente qui n'existe pas |
| **Compter la caisse par-dessus l'épaule du caissier** | La clôture est **à l'aveugle** : le montant attendu n'est jamais affiché au caissier. Un contrôle a posteriori se fait dans le **Rapport Z** |
| **Utiliser une commande `npm run` qui n'existe pas** | Le garde-fou `npm run quality:docs` échoue si la documentation cite une commande absente de `package.json` |
| **Réécrire un prix d'achat après coup** | Le **coût de revient est figé au moment de la vente** : le modifier fausserait la marge nette et le seuil de rentabilité |

---

## 15. Limites connues et réserves

| Réserve | Ce qui reste | Où | Qui |
| :--- | :--- | :--- | :--- |
| `AC-01` — **geste humain** de la vente (< 30 s) | Chronométrer 3 ventes complètes sur un poste réel | Poste de caisse | Recette terrain |
| `AC-13` / `FCT-901` — **installation PWA** et lancement hors-ligne | Installer sur Android et vérifier le repli hors-ligne | Poste Android | Recette terrain |
| `CTX-08` / `NFR-01` — **60 FPS** sur smartphone d'entrée de gamme | Mesurer le FPS pendant une vente | Poste Android | Recette terrain |
| `FCT-902` / `NFR-02` — **coupure brutale** du réseau | Couper le réseau, vendre, rétablir | Poste Android | Recette terrain |
| `next@14.2.35` — **risque levé** : la pile **livrée** est `next@16.4.6` + React 19.3.1, et `npm audit` **ne remonte plus aucun avis** sur le paquet `next` — les **2** vulnérabilités runtime sont **fermées**. Les **4** vulnérabilités restantes sont **hors exposition runtime** (`cross-spawn` : développement, avis Windows · `semver` + `@serwist/next` : build · `minimatch` : build/développement) | Ce qui reste **borné** est le **framework**, non le paquet : traitement **256 Kio** (compté en **octets**, `multipart` compris, **pendant** la lecture), réception **1 Mio**, refus de méthode — il reste le **corps en transfert par morceaux** sur les **route handlers** pour seul vecteur non couvert. Migration **exécutée** (`P9.3` → `P9.8`) ; revalidation consignée dans `docs/REVALIDATION_P9_7.md` | `package.json` | Architecte (clos) · Receveur (relevé de terrain) |

Le détail chiffré de chaque réserve, et le **risque résiduel accepté**, sont
dans le [dossier de sign-off](SIGNOFF.md).

> **Deux réserves s'ajoutent à celles du tableau ci-dessus** — elles sont
> propres à la phase 10 et détaillées au **§ 1.7** : la **navigation
> d'administration hétérogène** (**pré-existante**, à arbitrer) et la
> **validation perceptive** de la refonte (**humaine**, non simulable). La
> seconde est reprise dans
> [le journal de recette](RECETTE.md) § 4.13 et § 6.

---

## Annexe — Documents de référence

| Question | Document |
| :--- | :--- |
| Gestes du caissier | [Guide du caissier (FR)](GUIDE_CAISSIER_FR.md) · [Guide du caissier (EN)](GUIDE_CAISSIER_EN.md) |
| État de la recette et preuves | [Journal de recette](RECETTE.md) |
| Couverture des 138 exigences | [Matrice de couverture](COUVERTURE.md) |
| Actions sensibles et journal append-only | [Durcissement](DURCISSEMENT.md) |
| Mesures de performance | [Performance](PERFORMANCE.md) |
| Cibles tactiles et contrastes | [Accessibilité](ACCESSIBILITE.md) |
| Contrôles automatisés et code mort | [Qualité](QUALITE.md) |
| Installation, commandes, architecture | [README du projet](../README.md) |
| Dossier de sign-off | [Sign-off](SIGNOFF.md) |
