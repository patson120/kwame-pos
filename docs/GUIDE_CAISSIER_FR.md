# Guide du caissier — KWAMÉ POS Super-App

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Guide d'usage du **caissier**, de la connexion à la clôture de caisse |
| **Version** | 1.0 — Version 1 du cahier des charges |
| **Langues** | Ce guide existe en deux versions **structurellement identiques** : [français](GUIDE_CAISSIER_FR.md) et [anglais](GUIDE_CAISSIER_EN.md) |
| **Écrans couverts** | **22** pages servies par `src/app/**/page.tsx` |
| **Source des libellés** | `locales/fr.json` (interface française) — les libellés cités sont **recopiés**, jamais traduits à la main |

> **À lire une fois, puis à laisser de côté.** Ce guide décrit **le comportement
> réellement livré**, pas un behaviour souhaitable : chaque écran, chaque
> bouton et chaque seuil mentionnés existent dans le code de l'application.
> Les fonctionnalités hors Version 1 sont listées en section 18.

---

## 1. En 10 secondes : le réglage du poste

Au premier démarrage, un seul réglage compte : le **fond de caisse**. Tout le
reste suit.

1. **Ouvrir** l'application : la page d'accueil `/` s'affiche.
2. **Se connecter** avec son **code PIN** (section 2).
3. **Ouvrir sa caisse** avec le montant d'espèces réellement présent dans le
   tiroir (section 4). Sans caisse ouverte, **aucune vente** ne peut être
   enregistrée.
4. **Vendre** : toucher un produit ou scanner son code-barres (section 5).
5. **Encaisser** : choisir le mode de paiement, composer le montant, valider
   (section 9).
6. **Fermer sa caisse** en fin de service, à l'aveugle (section 16).

> **Les 10 secondes ne sont pas un compte à rebours** : c'est le nombre de
> gestes à connaître avant le premier encaissement. Le seuil de 30 secondes
> par vente est un **objectif de performance** (`AC-01`), mesuré côté serveur
> dans `docs/PERFORMANCE.md`.

---

## 2. Se connecter avec son code PIN

**Écran** : `/login`.

| Geste | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Choisir le mode PIN | « Connexion caissier » | `auth.title` |
| Choisir le mode administrateur | « Connexion administrateur » | `auth.adminTitle` |
| Saisir le code | Pavé tactile de 4 à 6 chiffres | `auth.pinPad` |
| Valider | « Valider le code PIN » | `auth.signInWithPin` |

- Le pavé tactile est **entièrement cliquable** : chaque chiffre est une cible
  de 48 px, utilisable à une main, sans clavier virtuel.
- Un PIN valide comporte **4 à 6 chiffres**. L'astuce affichée sous le pavé
  est « Saisissez votre code PIN (4 à 6 chiffres) » (`auth.pinHintRange`).
- Le **mode administrateur** (« Connexion administrateur ») demande une
  **adresse e-mail** (`auth.email`) et un **mot de passe** (`auth.password`,
  8 caractères minimum, `auth.passwordHint`).
- En cas d'échec, le message est explicite : « Code PIN incorrect »
  (`auth.invalidPin`), « Identifiants incorrects » (`auth.invalidCredentials`),
  « Compte verrouillé, contactez l'administrateur » (`auth.accountLocked`).
- Après **plusieurs tentatives**, l'écran affiche « Trop de tentatives.
  Réessayez dans {seconds} secondes. » (`auth.tooManyAttempts`) : attendre la
  fin du compte à rebours.

---

## 3. Changer de caissier

**Écran** : `/switch-cashier`.

- Le bouton « Changer de caissier » (`shell.switchCashier`) est présent dans
  le panneau de session, en haut de l'interface.
- Le nouvel entrant saisit **son** code PIN ; le titre de l'écran est
  « Changer de caissier » (`auth.switchCashierTitle`) et l'explication est
  « Saisissez le code PIN du nouveau caissier. La session de caisse reste
  ouverte. » (`auth.switchCashierHint`).
- La validation se fait avec « Reprendre la caisse » (`auth.switchCashierSubmit`).
- **La caisse ne se referme pas** au changement de caissier : le tiroir, le
  fond de caisse et les ventes déjà enregistrées restent rattachés au shift.

---

## 4. Ouvrir sa caisse (fond de caisse)

**Écran** : `/pos/shift`.

### 4.1 L'ouverture

| Champ | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Titre | « Ouverture de caisse » | `pos.shift.opening.title` |
| Montant | « Fond de caisse » | `pos.shift.opening.amount` |
| Action | « Ouvrir la caisse » | `pos.shift.opening.submit` |

- Le **fond de caisse** est le montant d'espèces présent dans le tiroir au
  moment de l'ouverture : c'est la **référence** du contrôle de clôture.
- Le montant se compose avec le **pavé tactile** (`pos.shift.keypad`) et les
  **coupures rapides** (`pos.shift.quick`).
- L'état de la caisse est affiché en permanence : « Caisse ouverte »
  (`pos.shift.state.open`), « Aucune caisse ouverte »
  (`pos.shift.state.none`) et l'avertissement « Aucune vente ne peut être
  enregistrée tant qu'une caisse n'est pas ouverte. »
  (`pos.shift.state.warning`).

### 4.2 Les mouvements de caisse

Le même écran porte les **entrées et sorties de fonds** (« Mouvements de
caisse », `pos.shift.movement.title`) :

| Action | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Apport | « Pay-In (apport) » | `pos.shift.movement.payIn` |
| Retrait | « Pay-Out (retrait) » | `pos.shift.movement.payOut` |
| Motif | « Motif » | `pos.shift.movement.reason` |
| Validation | « Enregistrer le mouvement » | `pos.shift.movement.submit` |

Le **motif est obligatoire** (« Obligatoire : ration, transport, glace… »,
`pos.shift.movement.reasonHint`). Des motifs rapides sont proposés : «
Ration », « Transport », « Glace », « Complément de fond », « Rendu de
monnaie » (`pos.shift.movement.quickReasons.*`).

### 4.3 La clôture

Voir section 16.

### 4.4 Choisir sa caisse (poste de travail)

**Écran** : `/pos/shift` · en-tête de l'application.

| Élément | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Sélecteur | « Caisse (poste de travail) » | `pos.shift.opening.register` |
| Option vide | « — Choisir la caisse — » | `pos.shift.opening.registerPlaceholder` |
| Caisse courante (en-tête) | « Caisse : {name} » | `common.currentRegister` |

- La **caisse** est le **poste de travail** : un comptoir, un téléphone. Le
  sélecteur propose **toutes** les caisses **actives** de la boutique ; une
  caisse **désactivée** n'y figure **jamais**.
- Tant qu'aucune caisse n'est choisie, l'action « Ouvrir la caisse »
  (`pos.shift.opening.submit`) reste **désactivée** : le système ne choisit
  **jamais** à la place du caissier.
- La **caisse courante** — celle sur laquelle le caissier encaisse — est
  affichée **en permanence** dans l'en-tête de l'application
  (`common.currentRegister`), sur **tous** les écrans. Tant que le caissier
  n'a aucun shift ouvert, ce badge ne s'affiche pas.
- Un caissier n'encaisse que sur **un** poste à la fois : « Vous avez déjà un
  shift ouvert : clôturez-le avant d'en ouvrir un autre. »
  (`pos.shift.errors.cashier-shift-already-open`). Pour changer de caisse, on
  **clôture** le shift courant, puis on en ouvre un autre.
- Une caisse **désactivée** ne peut pas être ouverte : « Cette caisse est
  désactivée : ouvrez une caisse active. »
  (`pos.shift.errors.register-disabled`). Le refus est **serveur** : il ne
  dépend d'aucun état d'interface.
- Le **dernier choix** est **mémorisé** sur le poste : il **pré-sélectionne**
  le sélecteur au prochain écran d'ouverture. C'est une **commodité** — il ne
  **contraint jamais** l'ouverture : une autre caisse reste ouvrable.
- Un tiroir laissé ouvert par un **autre** caissier est annoncé : « Tiroir en
  attente de clôture : le shift de cette caisse a été ouvert par {name}.
  Clôturez-le pour réconcilier le tiroir. » (`pos.shift.state.pendingClose`) —
  la clôture à l'aveugle est alors **proposée**, et non refusée (section 16).

---

## 5. Trouver un produit : grille, recherche, scan

**Écran** : `/pos`.

### 5.1 La grille de produits

- La grille est titrée « Grille des produits » (`pos.grid.label`) et son
  compteur affiche « {count} produits » (`pos.grid.count`).
- Un produit sans correspondance affiche « Aucun produit ne correspond à
  cette recherche. » (`pos.grid.empty`).
- Chaque vignette porte son **état de stock** : « En stock »
  (`pos.stock.inStock`), « Stock limite » (`pos.stock.lowStock`), « Rupture »
  (`pos.stock.outOfStock`).

### 5.2 Le filtre par catégorie

- Le filtre est libellé « Filtrer par catégorie » (`pos.categories.label`) et
  sa position « Toutes les catégories » (`pos.categories.all`).

### 5.3 La recherche

| Élément | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Champ | « Rechercher un produit » | `pos.search.label` |
| Aide | « Recherche par début de nom ou par code-barres. » | `pos.search.hint` |
| Effacer | « Effacer la recherche » | `pos.search.clear` |

La recherche accepte **le début du nom** ou **le code-barres**. L'application
indique le mode de correspondance qui a servi : « Tout le catalogue », «
Code-barres reconnu », « Correspondance par le début du nom »,
« Correspondance sur le nom ou le code-barres » (`pos.matchModes.*`).

### 5.4 Le scan

| Élément | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Démarrer | « Scanner » | `pos.scan.start` |
| Arrêter | « Arrêter le scanner » | `pos.scan.stop` |
| Saisie manuelle | « Saisir le code-barres » | `pos.scan.manualLabel` |
| Valider la saisie | « Valider le code » | `pos.scan.manualSubmit` |

- **La caméra ne démarre que sur demande** : « La caméra ne s'active qu'à
  votre demande. » (`pos.scan.cameraHint`).
- Si la caméra est refusée ou indisponible, **la saisie manuelle reste
  disponible** : « Accès à la caméra refusé : la saisie manuelle reste
  disponible. » (`pos.scan.cameraDenied`), « Caméra indisponible sur ce poste
  : la saisie manuelle reste disponible. » (`pos.scan.cameraUnavailable`).
- Une **douchette USB** fonctionne sans activation : « La douchette USB
  fonctionne sans activation : scannez directement le code. »
  (`pos.scan.dongleHint`).
- Un code inconnu affiche « Code-barres inconnu : aucun produit ne
  correspond. » (`pos.scan.unknownCode`) ; un code mal saisi affiche
  « Code-barres invalide. » (`pos.scan.invalidCode`).
- Après un scan réussi, une confirmation « Produit scanné »
  (`pos.scan.resultTitle`) s'affiche.

---

## 6. Le panier

**Écran** : `/pos` — panneau « Panier » (`pos.cart.label`).

### 6.1 Ajouter une ligne

- Touchez une vignette de la grille : la ligne s'ajoute **immédiatement**,
  avec un retour sonore et une vibration.
- La quantité se règle avec « Augmenter la quantité »
  (`pos.cart.quantityIncrease`) et « Diminuer la quantité »
  (`pos.cart.quantityDecrease`).
- La **quantité décimale** est acceptée (par exemple 1,5 kg) : le champ est
  étiqueté « Quantité » (`pos.cart.quantity`), et l'unité de vente est
  rappelée par « Unité de vente : {unit} » (`pos.cart.quantityUnit`).
- Une ligne se retire avec « Retirer la ligne du panier » (`pos.cart.remove`).
  Sur écran étroit, le panier s'ouvre en **feuille basse** : on ne quitte
  jamais l'écran de caisse.

### 6.2 La remise de ligne

1. Ouvrir le détail de la ligne.
2. Choisir « Type de remise » (`cart.discountMode`), puis « Remise en % »
   (`cart.discountPercent`) ou « Remise en FCFA » (`cart.discountAmount`).
3. Saisir la valeur dans « Valeur de la remise » (`cart.discountValue`).
4. Valider avec « Appliquer la remise » (`cart.applyDiscount`).

Deux raccourcis existent : « Remise −5 % » (`pos.cart.quickDiscountFive`) et
« Remise −10 % » (`pos.cart.quickDiscountTen`).

La **modale de ligne** — sa validation, ses refus et ce qu'elle confirme —
est décrite au § 6.6 « Modifier une ligne ».

### 6.3 La note de ligne

Le champ « Note » (`pos.cart.note`) sert à écrire une information libre sur
la ligne — livraison, préférence, embargo. L'aide est « Note libre :
livraison, préférence, embargo… » (`pos.cart.noteHint`).

La saisie de la note dans la **modale de ligne** est décrite au § 6.6
« Modifier une ligne ».

### 6.4 La remise de ticket

Le bouton « Remise ticket » (`pos.cart.ticketDiscount.button`) ouvre la
remise **globale** du ticket. Elle s'applique **après** les remises de ligne
et elle est **bornée au total du ticket**. La limite est annoncée dans
l'écran : « Sans validation du responsable, la remise est limitée à 10 % du
total. » (`pos.cart.ticketDiscount.limitHint`).

### 6.5 Le prix de gros

Quand la quantité atteint le seuil de gros configuré, le prix bascule
automatiquement et un badge s'affiche : « Prix gros appliqué — {price} »
(`pos.wholesale.badge`). Le prix de détail reste affiché pour information :
« Prix de détail : {price} » (`pos.wholesale.detailPrice`).

Le **retour au prix de détail** est une action sensible : il exige la
validation du PIN Manager (section 8). Après validation, l'écran affiche
« Prix de détail appliqué (autorisé) — {price} »
(`pos.wholesale.detailPriceBadge`).

### 6.6 Modifier une ligne

Toucher une ligne du panier ouvre sa **modale** : quantité, remise, note.
C'est le geste le plus fréquent après le scan — la modale est **centrée à
l'écran**, avec un **voile** en fond, et elle reste **bornée** dans la
fenêtre : quand le contenu est plus haut que l'écran (un petit téléphone en
boutique), c'est le **contenu** qui défile, jamais la modale hors de l'écran.

#### 6.6.1 Ouvrir et fermer la modale

- Toucher la ligne ouvre sa modale ; la ligne porte alors
  `aria-haspopup="dialog"`, et le bouton de suppression de la ligne reste à
  portée.
- La modale est **centrée** dans la fenêtre, au-dessus d'un **voile**
  assombri : elle ne se décale plus de la ligne, et elle reste lisible même
  si le panier est long.
- La modale est **modale** : le fond de l'écran est **inerte** — il n'est
  plus atteignable à la souris ni au clavier tant que la modale est
  ouverte, et le fond de page ne défile plus. Le PIN Manager, lui, passe
  **au-dessus** de la modale : il ne la recouvre jamais.
- Pour la fermer : le bouton « Fermer » (`pos.cart.closePopover`), la touche
  `Échap`, ou un clic **sur le voile**. Un clic **dans** la modale ne la
  ferme pas.
- Le focus **entre** dans la modale (champ quantité), il y reste **piégé**
  (la touche `Tab` boucle dans la modale, sans jamais atteindre le fond),
  et il **revient** sur la ligne à la fermeture.

#### 6.6.2 La quantité

- Le champ « Quantité » (`pos.cart.quantity`) accepte les décimales.
- Le pas des boutons « Diminuer la quantité » (`pos.cart.quantityDecrease`)
  et « Augmenter la quantité » (`pos.cart.quantityIncrease`) **suit l'unité
  de vente** : 0,1 pour un article au poids ou au litre, 1 pour un article à
  l'unité. L'aide l'annonce : « Unité de vente : {unit} — pas de {step}
  {unit}. » (`pos.cart.linePopover.quantityHint`).
- Au clavier : `+` et `−` ajustent la quantité, `Entrée` valide la saisie.
- Une saisie illisible est **refusée** et signalée dans le champ :
  « Quantité refusée : saisissez un nombre supérieur à zéro. »
  (`pos.cart.linePopover.errors.invalidQuantity`).

#### 6.6.3 La remise de ligne (FCFA ou %)

1. Choisir le mode : « Remise en % » (`pos.cart.discountPercent`) ou
   « Remise en FCFA » (`pos.cart.discountAmount`).
2. Saisir la valeur dans « Valeur de la remise » (`pos.cart.discountValue`).
3. « Appliquer » (`pos.cart.linePopover.apply`) est **l'action principale
   unique** de la modale : les autres boutons sont des aides ou des
   raccourcis.
4. Deux raccourcis sont proposés : « Remise −5 % »
   (`pos.cart.quickDiscountFive`) et « Remise −10 % »
   (`pos.cart.quickDiscountTen`).

La saisie est **vérifiée sur place**, avant d'être appliquée — le refus est
**local** et **rattaché au champ** :

- saisie vide : « Saisie refusée : saisissez une remise. »
  (`pos.cart.linePopover.errors.empty`) ;
- saisie illisible : « Saisie refusée : saisissez un nombre, virgule décimale
  acceptée. » (`pos.cart.linePopover.errors.invalidFormat`) ;
- deux séparateurs décimaux : « Saisie refusée : un seul séparateur décimal
  est accepté. » (`pos.cart.linePopover.errors.multipleSeparators`) ;
- pourcentage hors de 0–100 : « Saisie refusée : le pourcentage doit être
  compris entre 0 et 100. »
  (`pos.cart.linePopover.errors.percentOutOfRange`) ;
- montant en FCFA supérieur au total de la ligne : « Saisie refusée : la
  remise ne peut pas dépasser le total de la ligne ({amount}). »
  (`pos.cart.linePopover.errors.exceedsLine`).

Une remise refusée **sur place** laisse la saisie **en place** : il suffit de
la corriger et de réappliquer.

#### 6.6.4 La note

Le champ « Note » (`pos.cart.note`) sert à écrire une information libre sur
la ligne — livraison, préférence, embargo. L'aide est « Note libre :
livraison, préférence, embargo… » (`pos.cart.noteHint`). La note est
**validée à la sortie du champ** : elle n'est jamais tronquée au premier
espace.

#### 6.6.5 Ce que la modale confirme

Un bloc « État appliqué » (`pos.cart.linePopover.appliedTitle`) dit ce qui est
**réellement en vigueur** — et non ce qui est en train d'être saisi :

- « Quantité appliquée : {quantity} {unit} »
  (`pos.cart.linePopover.appliedQuantity`) ;
- « Remise appliquée : {discount} »
  (`pos.cart.linePopover.appliedDiscount`), avec la remise **effective** et
  son mode : « aucune » (`pos.cart.linePopover.discountNone`),
  « −{percent} % ({amount}) » (`pos.cart.linePopover.discountPercentValue`)
  ou « −{amount} » (`pos.cart.linePopover.discountAmountValue`).

Le « Total de la ligne » (`pos.cart.linePopover.totalTitle`) est le total
**après** remise ; le total **avant** remise n'est affiché que s'il diffère :
« Total avant remise : {amount} »
(`pos.cart.linePopover.totalBeforeDiscount`).

#### 6.6.6 Le prix de gros et la dérogation

Dans la modale d'une ligne au **prix de gros**, le badge « Prix gros appliqué
— {price} » (`pos.wholesale.badge`) et le prix de détail
(`pos.wholesale.detailPrice`) restent visibles, et un bouton permet de
**revenir au prix de détail** (`pos.cart.detailPriceButton`) : c'est une
action sensible, elle exige le PIN Manager (section 8) et son refus reste
affiché.

Une fois la dérogation accordée, la modale affiche « Prix de détail
appliqué (autorisé) — {price} » (`pos.wholesale.detailPriceBadge`) et
« Prix de détail autorisé par {manager} »
(`pos.wholesale.detailPriceAuthorized`).

Si la **quantité** change, l'autorisation ne vaut **plus** : la ligne revient
au prix de gros automatique et la modale le signale
(`pos.wholesale.detailPriceInvalidated`).

#### 6.6.7 Une remise supérieure à 10 % et le PIN Manager

La limite de **10 %** (`RG-009`) n'est pas tranchée par la modale : une
remise de 15 % est saisie normalement, puis **refusée par le panier**, qui
demande la validation du **PIN Manager** (section 8). Le refus reste
**affiché** dans la modale — il n'est jamais silencieux — et la saisie est
**conservée**.

Une remise ne peut pas non plus rendre le **total de la ligne négatif** :
la remise est bornée au total de la ligne, quelle que soit la voie par
laquelle elle est appliquée (modale, geste, reprise de ticket).

#### 6.6.8 Le geste de coupure et son pendant clavier

Le **swipe** sur une ligne est un chemin **alternatif** — jamais l'unique
chemin :

- **swipe vers la droite** → **remise rapide** : −5 % au premier geste, −10 %
  au second (l'action est annoncée « Remise », `pos.swipe.discountAction`) ;
- **swipe vers la gauche** → **suppression** de la ligne (« Supprimer »,
  `pos.swipe.deleteAction`) ;
- un geste **vertical** n'est jamais un geste : il fait défiler la liste.

Le pendant **clavier** de chaque geste est toujours disponible dans la
modale : les boutons « Diminuer la quantité » / « Augmenter la quantité »
(`pos.cart.quantityDecrease`, `pos.cart.quantityIncrease`) et les boutons de
remise rapide « Remise −5 % » / « Remise −10 % » (`pos.cart.quickDiscountFive`,
`pos.cart.quickDiscountTen`). La suppression, elle, a son propre bouton sur
la ligne. Les gestes peuvent être **désactivés** depuis le panneau du
panier (`pos.cart.gesturesToggle`).

Les raccourcis de la modale sont rappelés en bas de l'écran : « Raccourcis :
+ et − pour la quantité, Entrée pour appliquer, Échap pour fermer. »
(`pos.cart.linePopover.shortcuts`).

---

## 7. Suspendre et reprendre un ticket

### 7.1 Suspendre

1. Bouton « Suspendre » (`pos.tickets.suspend.button`).
2. Le titre est « Suspendre le ticket » (`pos.tickets.suspend.title`) et le
   **nom est obligatoire** : « Deux caractères minimum, par exemple « Client
   Marie ». » (`pos.tickets.suspend.nameHint`).
3. Valider avec « Suspendre le ticket » (`pos.tickets.suspend.submit`).

Le ticket suspendu **conserve ses articles, ses remises et son client** :
« Le ticket suspendu conserve ses articles, ses remises et son client. »
(`pos.tickets.suspend.hint`). L'opération est tracée dans le journal d'audit.

### 7.2 Reprendre, fusionner, supprimer

Le bouton « Tickets ({count}) » (`pos.tickets.panel.button`) ouvre la liste
des tickets en attente. Sur chaque ticket :

| Action | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Reprendre | « Reprendre » | `pos.tickets.panel.resume` |
| Fusionner | « Fusionner » | `pos.tickets.panel.merge` |
| Supprimer | « Supprimer » | `pos.tickets.panel.delete` |
| Annuler un article | « Annuler un article » | `pos.tickets.panel.cancelItem` |

- La **fusion** regroupe les lignes des deux tickets sur un seul ticket et
  supprime l'autre : « Les lignes des deux tickets seront regroupées sur un
  seul ticket, et l'autre ticket sera supprimé. »
  (`pos.tickets.mergeConfirm.description`). Elle **re-tarifie** les lignes
  cumulées sur le catalogue courant (`pos.tickets.mergeConfirm.repricingNotice`).
- L'**annulation d'un article** déjà saisi dans un ticket suspendu exige la
  validation du **PIN Manager** (section 8).
- Un ticket porté par une caisse **clôturée** n'est plus reprenable : « Ticket
  non reprenable : la caisse qui le porte a été clôturée. »
  (`pos.tickets.panel.notResumable`).

---

## 8. La remise : la limite des 10 % et le PIN Manager

**Règle** : une remise **supérieure à 10 %** est **refusée** tant qu'un
responsable ne l'a pas validée. Le refus est explicite : « Remise refusée :
une remise supérieure à 10 % exige la validation du PIN Manager. »
(`pos.cart.errors.discountRequiresPin`).

### 8.1 Le refus

1. Saisissez une remise de ligne ou de ticket **supérieure à 10 %**.
2. L'application refuse : « Remise refusée : une remise supérieure à 10 %
   exige la validation du PIN Manager. » (`pos.cart.errors.discountRequiresPin`).
3. **Rien n'est enregistré** : ni vente, ni mouvement, ni dette.

### 8.2 La validation par le PIN Manager

1. Le refus ouvre la modale « Validation du responsable »
   (`pos.pinManager.scope.discount.title`) : « Cette remise dépasse 10 % : le
   responsable doit la valider. Geste concerné : {context}. »
   (`pos.pinManager.scope.discount.description`).
2. Saisir le **code PIN du responsable** et le **motif**
   (`pos.pinManager.reason`) — le motif est **obligatoire** : « Obligatoire :
   le motif est écrit dans le journal d'audit avec l'action. Ex. « client
   fidèle ». » (`pos.pinManager.reasonHint`).
3. Valider avec « Valider » (`pos.pinManager.submit`) ou abandonner avec
   « Annuler » (`pos.pinManager.cancel`).

Le PIN d'un **caissier** est refusé : seul un profil **responsable** peut
valider. En cas d'échec : « Validation refusée : vérifiez le code PIN et le
motif. » (`pos.pinManager.invalid`). Après plusieurs tentatives : « Trop de
tentatives : patientez une minute avant de réessayer. »
(`pos.pinManager.rateLimited`).

### 8.3 Les autres Périmètres du PIN Manager

| Geste | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Remise > 10 % | « Validation du responsable » | `pos.pinManager.scope.discount.title` |
| Annulation d'un article | « Annulation d'un article » | `pos.pinManager.scope.cancelItem.title` |
| Retour au prix de détail | « Retour au prix de détail » | `pos.pinManager.scope.detailPrice.title` |
| Remboursement d'une vente | « Remboursement d'une vente » | `pos.pinManager.scope.refund.title` |

### 8.4 La trace

Toute remise validée est **écrite dans le journal d'audit** avec l'auteur,
l'horodatage et le motif. Le journal est **append-only** : aucune entrée ne
peut être modifiée ni supprimée. La consultation se fait dans
`/admin/audit` (guide administrateur, section 9).

---

## 9. Encaisser : espèces, MoMo/OM, crédit, paiement fractionné

### 9.1 Ouvrir l'encaissement

Le bouton d'encaissement est libellé « PAYER — {amount} »
(`pos.payment.pay.label`). La modale est titrée « Encaissement »
(`pos.payment.title`) ; son aide précise que « la monnaie à rendre est
calculée et affichée avant toute validation. » (`pos.payment.subtitle`).

### 9.2 Choisir le mode de paiement

| Mode | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Espèces | « Espèces » | `pos.payment.modes.cash` |
| MTN MoMo | « MTN MoMo » | `pos.payment.modes.momo` |
| Orange Money | « Orange Money » | `pos.payment.modes.orange` |
| Crédit | « Crédit » | `pos.payment.modes.credit` |
| Fractionné | « Paiement fractionné » | `pos.payment.modes.split` |

Le bouton d'ajout est « Ajouter le paiement {method} »
(`pos.payment.add`).

### 9.3 Espèces

- Le champ est « Montant reçu en espèces » (`pos.payment.cash.amount`).
- Deux aides sont proposées : les **coupures rapides** et le **pavé tactile**
  (« Composez le montant reçu avec les coupures rapides ou le pavé tactile. »,
  `pos.payment.cash.hint`).
- La **monnaie à rendre** est calculée **en temps réel**, avant toute
  validation : « Total reçu » (`pos.payment.totals.received`) et « Monnaie à
  rendre » (`pos.payment.totals.change`).
- Tant que le plan ne couvre pas le total, l'application le dit : « Le
  paiement est incomplet : le montant reçu est inférieur au total du ticket. »
  (`pos.payment.totals.incomplete`).

### 9.4 MTN MoMo et Orange Money

- Le champ est « Montant reçu » (`pos.payment.mobile.amount`).
- La **référence de transaction est obligatoire** : « Référence de
  transaction » (`pos.payment.mobile.reference`) et « Obligatoire : saisissez
  la référence reçue par SMS (MTN MoMo ou Orange Money). »
  (`pos.payment.mobile.referenceHint`).
- Sans référence : « Référence de transaction obligatoire : saisissez la
  référence reçue par SMS. » (`pos.payment.errors.referenceRequired`).
- Le **surpaiement mobile est refusé** : « Surpaiement mobile refusé : le
  montant reçu par Mobile Money dépasse la part due. Seules les espèces
  peuvent créer de la monnaie. » (`pos.payment.errors.mobileOverpayment`).
- Les **flottants** (solde MTN MoMo, solde Orange Money) sont suivis à part
  de la caisse : « MTN MoMo float » / « Orange Money float »
  (`pos.payment.floats.*`).

> **La vérification automatique des paiements MoMo/OM par API officielle est
> hors Version 1** (section 18) : la référence est saisie manuellement.

### 9.5 Crédit

- Un crédit **exige un client identifié** : « Crédit refusé : une vente à
  crédit exige un client identifié. » (`pos.payment.errors.creditCustomerRequired`).
- La **date d'échéance est obligatoire** : « Date d'échéance »
  (`pos.payment.credit.dueDate`) ; par défaut **trente jours**
  (« Trente jours par défaut. Une date illisible ou déjà passée est refusée. »,
  `pos.payment.credit.dueDateHint`).
- Le **plafond de crédit** est contrôlé : « Crédit refusé : ce client a atteint
  son plafond de crédit. » (`pos.payment.errors.creditLimitExceeded`).
- Le crédit **n'apporte aucun argent** à la caisse : « Le crédit n'apporte
  aucun argent à la caisse : il ouvre une dette client. »
  (`pos.payment.credit.amountHint`).
- Un ticket ne peut créditer qu'**un seul client** : « Crédit refusé : un
  ticket ne peut créditer qu'un seul client. »
  (`pos.payment.errors.creditCustomerMismatch`).

### 9.6 Paiement fractionné (split)

- Le bouton « Paiement fractionné » (`pos.payment.modes.split`) ouvre la
  « Répartition du total » (`pos.payment.split.title`).
- Le plan indique ce qu'il reste : « Total couvert »
  (`pos.payment.split.covered`), « Il manque {amount} à encaisser. »
  (`pos.payment.split.remaining`) ou « Le plan couvre le total : {amount} de
  monnaie à rendre. » (`pos.payment.split.change`).

### 9.7 Vérifier puis valider

1. « Vérifier le plan de paiement » (`pos.payment.validate.button`) : le
   serveur recalcule le total et contrôle que le paiement est complet
   (`pos.payment.validate.hint`).
2. « Valider la vente » (`pos.sale.validate`).
3. « La vente, le stock et le paiement sont enregistrés ensemble : la vente est
   validée ou refusée entièrement. » (`pos.sale.validateHint`).
4. « Nouvelle vente » (`pos.sale.close`) ramène à la grille.

> **Important** : le reçu s'imprime **après** la validation de la vente. Le
> ticket de caisse ne doit être remis qu'une fois la vente encaissée.

---

## 10. La fidélité

### 10.1 Associer un client

- Le champ est « Client (optionnel) » (`pos.sale.customer.label`) ; la
  recherche se fait **par nom ou par téléphone**, avec un minimum de deux
  caractères (`pos.sale.customer.searchHint`).
- « Rechercher un client » (`pos.sale.customer.search`) ouvre la liste des
  clients proposés (`pos.sale.customer.results`).
- Le client sélectionné est confirmé par « Client associé : {name} »
  (`pos.sale.customer.selected`), avec ses « Points de fidélité »
  (`pos.sale.customer.loyalty`), son « Encours » (`pos.sale.customer.outstanding`)
  et son « Plafond » (`pos.sale.customer.limit`).
- Le client se retire avec « Retirer le client associé »
  (`pos.sale.customer.remove`).

### 10.2 Convertir des points

La conversion transforme des points en **remise sur le ticket** : le total à
payer baisse.

1. Ouvrir « Conversion de fidélité » (`pos.sale.loyaltyConversion.title`).
2. « Points à convertir » (`pos.sale.loyaltyConversion.pointsLabel`) — la
   saisie est bornée au maximum convertible (`pos.sale.loyaltyConversion.pointsHint`).
3. « Convertir le maximum » (`pos.sale.loyaltyConversion.maxButton`) ou saisir
   une quantité, puis « Appliquer la conversion »
   (`pos.sale.loyaltyConversion.applyButton`).
4. « Retirer la conversion » (`pos.sale.loyaltyConversion.removeButton`) annule
   l'opération.

La valeur du point est affichée : « 1 point vaut {amount} »
(`pos.sale.loyaltyConversion.pointValue`). Le solde du client est rappelé :
« Points disponibles : {points} » (`pos.sale.loyaltyConversion.balance`).

> **Hors-ligne**, la conversion est refusée : elle est calculée par le
> serveur (« Vente refusée hors-ligne : la conversion de points de fidélité
> est calculée par le serveur… », `offline.errors.loyaltyNotAllowedOffline`).

### 10.3 La remise de fidélité affichée

Une fois appliquée, la remise apparaît sur le ticket : « Remise de fidélité :
−{amount} ({points} points) » (`pos.sale.loyaltyConversion.applied`).

---

## 11. Le reçu et le partage WhatsApp

### 11.1 L'écran de reçu

- Titre : « Reçu de vente » (`pos.receipt.title`), aperçu « Aperçu du reçu »
  (`pos.receipt.preview`).
- La **largeur du papier** se règle : « 58 mm » / « 80 mm »
  (`pos.receipt.width58`, `pos.receipt.width80`).
- L'impression est **non bloquante** : « L'impression est non bloquante : un
  échec n'annule jamais la vente. » (`pos.receipt.hint`). En cas d'échec :
  « L'impression a échoué : la vente reste encaissée. »
  (`pos.receipt.printFailed`).

### 11.2 Les actions du reçu

| Action | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Imprimer | « Imprimer le reçu » | `pos.receipt.print` |
| Partager | « Partager sur WhatsApp » | `pos.receipt.whatsapp` |
| Télécharger le flux | « Télécharger le flux ESC/POS » | `pos.receipt.download` |
| Copier le flux | « Copier le flux ESC/POS » | `pos.receipt.copyStream` |
| Copier le reçu | « Copier le reçu » | `pos.receipt.copy` |

- Si aucun numéro n'est disponible, le reçu est **copié dans le
  presse-papiers** : « Aucun numéro disponible : le reçu a été copié dans le
  presse-papiers. » (`pos.receipt.whatsappUnavailable`).
- Le flux ESC/POS est **copié en base64** si le presse-papiers refuse les
  données binaires : « Flux ESC/POS copié en base64 : le presse-papiers
  refuse les données binaires. » (`pos.receipt.copyStreamBase64`).

### 11.3 Après la vente

L'écran de confirmation affiche « Vente encaissée » (`pos.sale.successTitle`),
le « Reçu {invoiceNo} » (`pos.sale.invoiceNo`), la date « Vendue le {date} »
(`pos.sale.date`), les « Articles vendus » (`pos.sale.lines`), les « Modes de
paiement » (`pos.sale.payments`), la « Monnaie rendue » (`pos.sale.change`)
et les « Points de fidélité gagnés : {count} » (`pos.sale.loyalty`).

Si la vente a été créditée, une ligne dédiée l'annonce : « Dette client
ouverte : {amount}, échue le {date} » (`pos.sale.debt`).

---

## 12. Rembourser une vente

**Écran** : `/pos/refunds`.

1. Rechercher la vente : « Rechercher une vente » (`refunds.searchLabel`),
   par **numéro de reçu, nom ou téléphone** du client
   (`refunds.searchPlaceholder`).
2. La liste ne contient que les **30 derniers jours** (« Ventes remboursables
   (30 derniers jours) », `refunds.listTitle`).
3. Bouton « Rembourser » (`refunds.refund`).

### 12.1 Les conditions

- **Une caisse ouverte est obligatoire** : « Aucun tiroir ouvert : un
  remboursement exige une caisse ouverte, car l'argent doit sortir d'un tiroir
  identifié. » (`refunds.noShift`). L'écran affiche alors « Tiroir de sortie :
  {register} — ouvert le {date} » (`refunds.shiftOpen`).
- Seule une **vente encaissée** est remboursable : « Seule une vente encaissée
  peut être remboursée. » (`refunds.errors.sale-not-refundable`).
- Une vente déjà remboursée est refusée : « Cette vente a déjà été
  remboursée. » (`refunds.errors.sale-already-refunded`).

### 12.2 La confirmation

- Le **motif du remboursement est obligatoire** : « Motif du remboursement »
  (`refunds.dialog.reason`) ; il est écrit dans le journal d'audit avec le
  remboursement (`refunds.dialog.reasonHint`).
- La **péremption du lot de restitution est obligatoire** pour chaque article
  réintégré : « La date est obligatoire : le stock rendu est versé dans un lot
  identifié, pour que « Σ lots = stock » reste vrai. »
  (`refunds.dialog.expirationHint`).
- L'écran récapitule : « Ce qui va être remboursé » (`refunds.dialog.recapTitle`)
  — espèces rendues, MTN MoMo, Orange Money, dette de crédit soldée, points
  de fidélité restitués, articles réintégrés en stock.
- Validation : « Confirmer le remboursement » (`refunds.dialog.confirm`).

### 12.3 Le PIN Manager

Le remboursement d'une vente **exige la validation d'un responsable** : la
modale s'intitule « Remboursement d'une vente »
(`pos.pinManager.scope.refund.title`), avec le contexte « Remboursement de la
vente {invoiceNo} — {total} » (`refunds.dialog.pinContext`).

---

## 13. Le mode ENEO Outage

Ce mode existe pour les **coupures de courant** : il bascule l'interface dans
un thème OLED noir, très lisible et économe.

- Le mode est « Mode ENEO Outage » (`offline.eneo.label`) et son infobulle
  précise « Mode ENEO Outage — thème OLED noir (#09090B) »
  (`offline.eneo.tooltip`).
- L'activation se fait **en un clic** depuis le poste de caisse.
- **Ce mode ne change rien à la logique de vente** : mêmes prix, mêmes règles,
  mêmes traces d'audit. Il ne change que l'affichage.

---

## 14. Travailler hors-ligne

### 14.1 L'indicateur de réseau

L'indicateur est permanent, en haut de l'interface. Il distingue **trois**
états : le réseau du poste, la **réponse du serveur**, et le nombre exact de
ventes qui attendent d'être synchronisées.

| État | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Réseau présent, serveur qui répond | « En ligne » | `offline.indicator.online` |
| Réseau présent, **serveur qui ne répond pas** | « Serveur injoignable — {count} ventes en attente de synchronisation » | `offline.indicator.unreachable` |
| Réseau coupé | « Hors-ligne — {count} ventes en attente » | `offline.indicator.offline` |

> **À quoi sert l'état « Serveur injoignable » ?** Le branchement du poste ne
> dit pas que l'application répond : un serveur arrêté, un tunnel coupé ou un
> DNS mort laissent le réseau « présent ». L'indicateur sonde donc le serveur
> et **annonce la panne** au lieu de laisser croire que tout va bien. Les
> ventes en attente restent **visibles** : elles ne sont **jamais** perdues.

Le nombre de ventes en attente est affiché **dès qu'il est connu et non nul**,
y compris **en ligne** : juste après une reconnexion, la file peut contenir
des ventes qui n'ont pas encore été poussées, et les masquer ferait croire
qu'elles sont perdues (`offline.indicator.onlinePending`).

Le bandeau d'information précise : « Hors-ligne — le catalogue local est
utilisé et les ventes sont enregistrées sur ce poste. »
(`offline.banner.offline`).

### 14.2 Ce qui est possible, ce qui ne l'est pas

- **Espèces uniquement.** « Paiement hors-ligne : espèces uniquement. MTN MoMo
  et Orange Money sont des terminaux réseau, et le crédit exige le contrôle du
  plafond de crédit (serveur) : ces modes sont refusés tant que le réseau est
  coupé. » (`offline.banner.paymentModes`).
- **L'onglet est désactivé avant la saisie.** Hors-ligne, les onglets « MTN
  MoMo », « Orange Money » et « Crédit » sont **grisés** : le caissier le voit
  **avant** de saisir le montant, et non au moment de valider. Le panneau
  affiche alors « Hors-ligne : le paiement se fait en espèces uniquement. »
  (`pos.payment.modes.offlineHint`) et « Ce mode de paiement n'est pas
  disponible hors-ligne : le réseau est coupé. Choisissez le paiement en
  espèces. » (`pos.payment.modes.offlineUnavailable`). Si un plan contient
  déjà un paiement non pris en charge, le panneau le dit aussi
  (`pos.payment.modes.offlinePlanUnsupported`).
- **La vérification du plan est désactivée** : c'est une lecture serveur.
  Le bouton « Vérifier le plan de paiement » est grisé hors-ligne
  (`pos.payment.validate.offlineHint`), et un échec technique est annoncé
  comme tel — « La vérification du plan n'a pas pu aboutir : le serveur n'a
  pas pu être joint. Réessayez. » (`pos.payment.validate.unreachable`).
- **La remise de plus de 10 % ne peut pas être validée** : la validation du
  responsable est un acte serveur. Le message n'est pas « PIN invalide » mais
  « Validation du responsable impossible hors ligne : le réseau est coupé. La
  remise reste limitée à 10 % tant que le réseau est indisponible. »
  (`pos.pinManager.offline`). En ligne, un échec technique est nommé
  « Le serveur n'a pas pu être joint : la validation du responsable n'a pas
  abouti. Réessayez. » (`pos.pinManager.unreachable`).
- Le refus est explicite : « Vente refusée hors-ligne : seuls les paiements en
  espèces sont disponibles… » (`offline.errors.paymentNotAllowedOffline`) et
  « Vente refusée hors-ligne : le crédit exige le contrôle du plafond de
  crédit… » (`offline.errors.creditNotAllowedOffline`).
- La vente enregistrée hors-ligne est confirmée par « Vente enregistrée hors
  ligne » (`offline.sale.title`) : « Vente enregistrée hors-ligne — elle sera
  synchronisée au retour du réseau. » (`offline.sale.message`).

### 14.3 La synchronisation

Au retour du réseau, l'application présente le rapport « Synchronisation des
ventes hors-ligne » (`offline.sync.title`) :

| Élément | Libellé affiché | Clé i18n |
| :--- | :--- | :--- |
| Synthèse | « {synced} ventes enregistrées · {partial} ventes partielles · {conflicts} refus. » | `offline.sync.summary` |
| À rejouer | « {count} ventes n'ont pas pu être poussées : elles seront rejouées. » | `offline.sync.retryable` |
| Articles non repris | « {count} articles non repris : stock modifié pendant la coupure » | `offline.sync.refusedTitle` |
| Écart de prix | « Écart de prix : le serveur a recalculé les prix » | `offline.sync.priceTitle` |

La vente hors-ligne porte un **reçu provisoire** (« Reçu provisoire :
{invoiceNo} », `offline.sale.invoiceNo`) ; le **reçu définitif** est régénéré
par le serveur après synchronisation (« Le reçu définitif sera régénéré par
le serveur après la synchronisation. », `offline.sale.hint`).

En cas de refus, la cause est nommée : la caisse a été clôturée avant la
vente, le stock a été modifié pendant la coupure, le réseau a été coupé, le
serveur a refusé la vente (`offline.sync.reasons.*`).

**Chaque synchronisation est annoncée.** Une bannière brève apparaît et
disparaît seule : « 3 ventes synchronisées. »
(`offline.sync.toast.synced`), « 1 vente refusée par le serveur — le motif est
détaillé dans le rapport. »
(`offline.sync.toast.conflicts`), « 1 vente enregistrée partiellement —
l'écart est détaillé dans le rapport. » (`offline.sync.toast.partial`), « 2
ventes n'ont pas pu être poussées — elles seront rejouées. »
(`offline.sync.toast.retryable`). La vente n'est **jamais** perdue en silence :
un refus **ancien** reste visible dans « Historique local des refus »
(`offline.sync.history.title`), et il **rouvre** l'écran de synchronisation
tant qu'il n'a pas été acquitté.

### 14.4 La coupure **pendant** l'encaissement

> Si le réseau coupe **au moment** de valider, la vente **n'est pas perdue** :
> elle est enregistrée **sur le poste**, comme une vente hors-ligne, et sera
> poussée au retour du réseau.

C'est le comportement livré en phase 11 : avant, la vente disparaissait et le
caissier devait la **refaire**. Le ticket **n'est vidé** que si l'écriture
locale a **réussi** ; si elle est refusée (mode de paiement non disponible,
stock local insuffisant), le ticket **reste intact** et la vente est **à
refaire**.

> **Ce que le caissier doit savoir.** Une coupure réseau ne dit pas si la
> vente a **atteint** le serveur : dans ce cas très rare, le serveur a pu
> enregistrer la vente **et** le poste l'a enregistrée en local. L'écart est
> **rapporté** par le rapport de synchronisation — il n'est jamais absorbé en
> silence. C'est un **risque résiduel connu** du produit, en attente d'une
> clé d'idempotence côté serveur (`docs/PARITE_HORS_LIGNE.md` § 0.4).

---

## 15. Changer la langue de l'interface

- Le sélecteur 🇫🇷 / 🇬🇧 est présent **en permanence** dans l'interface.
- « Passer en français » (`languageSwitcher.switchToFr`) et « Passer en
  anglais » (`languageSwitcher.switchToEn`) ; l'intitulé du sélecteur est
  « Langue de l'interface » (`languageSwitcher.label`).
- La bascule est **instantanée** : elle ne recharge pas la page.
- Elle s'applique à toute l'interface : menus, boutons, messages d'erreur,
  **reçus** et **messages WhatsApp**.

> La langue de l'interface et la **langue préférée du client** sont deux
> choses distinctes. La langue du client sert au message de relance ; elle ne
> change jamais la langue de l'écran (guide administrateur, section 5).

---

## 16. Fermer sa caisse

**Écran** : `/pos/shift`.

1. Ouvrir « Clôture à l'aveugle » (`pos.shift.close.title`).
2. Saisir le **montant compté** : « Montant compté » (`pos.shift.close.counted`).
3. La **note de clôture est obligatoire** : « Note de clôture »
   (`pos.shift.close.note`) ; « Obligatoire : elle explique la clôture et, le
   cas échéant, l'écart de caisse. » (`pos.shift.close.noteHint`).
4. Valider avec « Clôturer la caisse » (`pos.shift.close.submit`).
5. Confirmation : « Caisse clôturée. » (`pos.shift.close.success`).

> **Le montant attendu n'est jamais affiché au caissier.** « Le montant
> attendu reste masqué : seul l'administrateur peut le consulter dans le
> Rapport Z. » (`pos.shift.close.blindNotice`). C'est le principe de la
> **clôture à l'aveugle** : le caissier déclare, l'administrateur contrôle.

Notes rapides proposées : « Clôture normale », « Écart de caisse constaté »,
« Comptage vérifié » (`pos.shift.close.quickNotes.*`).

---

## 17. Dépannage

| Symptôme | Cause | Action |
| :--- | :--- | :--- |
| « Aucune vente ne peut être enregistrée tant qu'une caisse n'est pas ouverte. » (`pos.shift.state.warning`) | Aucune caisse ouverte | Ouvrir la caisse avec le fond de caisse (`/pos/shift`) |
| « La suspension exige une caisse ouverte. » (`pos.tickets.errors.shift-required`) | Tentative de suspension sans caisse | Ouvrir la caisse, puis suspendre |
| « Le nom du ticket est obligatoire. » (`pos.tickets.errors.ticket-name-required`) | Ticket non nommé | Saisir un nom d'au moins deux caractères |
| « Remise refusée : une remise supérieure à 10 % exige la validation du PIN Manager. » (`pos.cart.errors.discountRequiresPin`) | Remise > 10 % sans validation | Demander la validation du responsable (section 8) |
| « Validation refusée : vérifiez le code PIN et le motif. » (`pos.pinManager.invalid`) | PIN ou motif incorrect | Recommencer ; après plusieurs tentatives, attendre une minute (`pos.pinManager.rateLimited`) |
| « Crédit refusé : ce client a atteint son plafond de crédit. » (`pos.payment.errors.creditLimitExceeded`) | Plafond de crédit atteint | Encaisser en espèces, ou faire solder la dette |
| « Crédit refusé : une vente à crédit exige un client identifié. » (`pos.payment.errors.creditCustomerRequired`) | Aucun client associé | Associer un client avant d'encaisser en crédit |
| « Surpaiement mobile refusé… » (`pos.payment.errors.mobileOverpayment`) | Surpaiement par MoMo/OM | Ajuster le montant, ou rendu en espèces |
| « Le paiement est incomplet… » (`pos.payment.totals.incomplete`) | Montant reçu < total | Compléter le plan de paiement |
| « Code-barres inconnu : aucun produit ne correspond. » (`pos.scan.unknownCode`) | Code absent du catalogue | Saisir le code à la main, ou demander la création du produit (guide administrateur) |
| « Caméra indisponible sur ce poste… » (`pos.scan.cameraUnavailable`) | Pas de caméra / permission refusée | Utiliser la saisie manuelle « Saisir le code-barres » (`pos.scan.manualLabel`) |
| « Ticket non reprenable : la caisse qui le porte a été clôturée. » (`pos.tickets.panel.notResumable`) | Shift clôturé | Le ticket reste visible mais n'est plus reprenable ; seul un responsable (permission « management ») peut le supprimer (`pos.tickets.errors.ticket-delete-forbidden`) |
| « Aucun tiroir ouvert : un remboursement exige une caisse ouverte. » (`refunds.noShift`) | Pas de caisse ouverte | Ouvrir une caisse avant de rembourser (`/pos/refunds`) |
| « Session expirée : reconnectez-vous. » (`pos.errors.unauthenticated`) | Session close | Se reconnecter avec le code PIN (`/login`) |
| « Accès refusé : votre profil ne permet pas d'accéder à la caisse. » (`pos.errors.forbidden`) | Permission absente | Demander à l'administrateur de revoir la matrice des rôles (`/admin/roles`) |
| « Vente refusée hors-ligne : seuls les paiements en espèces sont disponibles… » (`offline.errors.paymentNotAllowedOffline`) | Mode de paiement indisponible hors-ligne | Encaisser en espèces, ou attendre le retour du réseau |

> **La page « Accès refusé »** (`/unauthorized`) s'affiche quand la session
> est valide mais la permission manque : « Votre rôle ({role}) ne permet pas
> d'accéder à cette page. » (`auth.unauthorizedHint`).

---

## 18. Ce qui est **hors Version 1**

Ces fonctions ne sont **pas** livrées. Ne les cherchez pas dans l'application.

| Fonction | Statut |
| :--- | :--- |
| Vérification automatique des paiements MoMo/OM par API officielle | Hors Version 1 — la **référence** de transaction est saisie manuellement (section 9.4) |
| Multi-boutiques / réseau de franchises | Hors Version 1 |
| Comptabilité générale complète (bilan, compte de résultat OHADA) | Hors Version 1 |
| Application mobile native | Hors Version 1 — la **PWA** couvre ce besoin |
| E-commerce / vente en ligne avec livraison | Hors Version 1 |
| Gestion de la paie des employés | Hors Version 1 |

---

## Annexe — Où trouver l'information

| Question | Document |
| :--- | :--- |
| Gérer les comptes, les rôles, le stock, les dettes, le tableau de bord | [Guide de l'administrateur](GUIDE_ADMIN.md) |
| État de la recette, preuves, réserves | [Journal de recette](RECETTE.md) |
| Couverture des exigences | [Matrice de couverture](COUVERTURE.md) |
| Sécurité, anti-fraude, journal d'audit | [Durcissement](DURCISSEMENT.md) |
| Mesures de performance | [Performance](PERFORMANCE.md) |
| Cibles tactiles et contrastes | [Accessibilité](ACCESSIBILITE.md) |
| Contrôles automatisés et code mort | [Qualité](QUALITE.md) |
| Installation, commandes, architecture | [README du projet](../README.md) |
