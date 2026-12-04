# PROTOCOLE DE RECETTE TERRAIN — KWAMÉ POS

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Protocole de recette terrain — sous-lot `P8.1` |
| **Objet** | Permettre à un tiers de **produire la preuve** des **2** réserves de recette terrain |
| **Pour qui** | Le **gérant** de la boutique (ou la personne qu'il mandate) — aucune compétence technique requise |
| **Durée prévue** | **30 à 45 minutes** pour les deux réserves (3 mesures de vente + installation et coupure réseau) |
| **Matériel** | Un téléphone **Android** réel, l'imprimante de ticket de la boutique, un chronomètre |
| **Ce que le document est** | Une **grille** : des pas-à-pas, des cases à cocher, des lignes à remplir |
| **Ce que le document n'est pas** | Une **preuve**. Il **ne lève aucune réserve** |
| **Rattachement** | [Dossier de sign-off](SIGNOFF.md) § 3.5 (réserves de terrain) · [Journal de recette](RECETTE.md) § 4.7 (sous-lot `P8.1`) · [Journal de recette](RECETTE.md) § 6 (réserves à lever) |

> **En une phrase** : ce document vous dit **quoi faire, dans quel ordre, et quoi
> noter**, pour que la preuve des deux réserves puisse être produite par
> quelqu'un qui **n'a pas participé au développement**.

> **Deux réserves, deux verdict possibles.** `AC-01` et `AC-13` sont aujourd'hui
> **en réserve** dans le dossier de recette. Tant que ce protocole **n'a pas été
> exécuté et renseigné**, elles **restent en réserve** : ce document **ne les
> valide pas** et ne contient **aucune** promesse de résultat.

---

## § 1 — Ce que ce document mesure

### § 1.1 Les deux réserves, en une phrase chacune

| Réserve | Ce qui est à prouver | Pourquoi une machine **ne peut pas** le prouver |
| :--- | :--- | :--- |
| **`AC-01`** — vente complète en moins de 30 secondes | Une **vente complète** — scan d'un code-barres, ajout d'un second article, ajustement d'une quantité, encaissement **fractionné** (une part **Espèces**, une part **MTN MoMo** avec sa référence), validation, **ticket imprimé** — doit tenir **moins de 30 secondes**. | Le temps que vous mettez à scanner, à taper, à composer le paiement sur le terminal MoMo et à sortir le ticket est un **geste humain**. Aucun programme ne scanne à votre place, ne tape à votre place, ni ne presse « Imprimer » à votre place : la machine qui chronomètrerait le poste ne mesurerait qu'elle-même. |
| **`AC-13`** — application installée sur Android + Mode ENEO Outage | L'application doit **s'installer** sur un téléphone Android (icône + écran de démarrage) et **repartir sans réseau** (catalogue, panier, vente), le **Mode ENEO Outage** devant s'activer **en un clic**. | L'installation et le lancement hors-ligne sont des **comportements du navigateur** : ils ne se voient que sur l'écran d'un **vrai** téléphone. Une requête envoyée au poste peut constater que la fiche d'installation est correcte ; elle **ne peut pas** constater qu'une icône est apparue sur votre écran d'accueil. |

### § 1.2 Ce qui est déjà mesuré, et ce qui ne l'est pas

| Part de la vente | État | Où c'est écrit |
| :--- | :--- | :--- |
| **Part machine** (recherche du produit, encaissement, édition du reçu) | **Mesurée** : médianes de **165,3 ms** et **188,7 ms** selon la campagne — soit **deux dixièmes de seconde** | [Mesures de performance](PERFORMANCE.md) § 2.3 · [Journal de recette](RECETTE.md) § 3.A |
| **Part humaine** (scan, frappe, terminal MoMo, impression) | **Jamais mesurée** : c'est précisément ce que ce protocole demande | — |

> La quasi-totalité des 30 secondes est donc du **geste**, pas de la machine.
> C'est pour cela que la mesure doit être faite **par une personne, sur un
> poste réel** : c'est la seule façon d'obtenir le chiffre qui manque.

### § 1.3 Ce que vous produisez, au juste

Trois choses, et rien d'autre :

1. la **grille de chronométrage** du § 3, remplie (3 mesures de vente complète) ;
2. la **grille de saisie** du § 5, remplie (installée ? hors-ligne ? ENEO ?) ;
3. les **captures d'écran** demandées dans le § 4.

Ces trois pièces constituent le **relevé**. Il est transmis au chef de projet,
qui le joint au dossier de recette. **La décision de lever ou non la réserve
est humaine** : ce document ne la prend pas.

---

## § 2 — Prérequis : ce qu'il faut **avant** de commencer

> La colonne « Où c'est vérifié » distingue ce que **le projet** garantit déjà
> (vérifié dans le code livré et dans la base amorcée) de ce qui **ne peut
> être vérifié que par vous**, sur votre poste.

| # | Prérequis | Comment le vérifier en une minute | Où c'est vérifié |
| ---: | :--- | :--- | :--- |
| 1 | Un **téléphone Android** (pas une tablette, pas un PC). Notez le **modèle** et la **version d'Android**. | Menu du téléphone → *À propos de l'appareil* → notez modèle et version dans la grille du § 5. | **À vérifier par vous** : aucune installation n'a jamais été constatée sur un appareil réel. |
| 2 | Un **navigateur à jour** (Chrome ou le navigateur du fabricant). Notez la **version exacte**. | Menu `⋮` du navigateur → *À propos de* → notez la version dans la grille du § 5. | **À vérifier par vous** : le refus d'installation dépend du navigateur (§ 4.4). |
| 3 | Le **téléphone doit atteindre le poste de caisse** : même Wi-Fi que la caisse, ou partage de connexion par **câble USB**. | Ouvrez l'adresse du poste dans le navigateur du téléphone : la **page de connexion** doit s'afficher. | L'écran de caisse `/pos` est **servi** et **protégé** : sans session, il renvoie vers la page de connexion (mesuré le **2026-12-03** sur le serveur de production). |
| 4 | Une **caisse ouverte** avec un **fond de caisse connu** (le montant d'espèces réellement dans le tiroir). | Connectez-vous en responsable, ouvrez la caisse (`/pos/shift`), saisissez le fond de caisse. **Notez le montant** dans la grille du § 5. | L'ouverture de caisse exige la permission `cashClose` : elle est réservée au `MANAGER` et à l'`ADMIN`. Le fond de caisse est **obligatoire**. |
| 5 | **Au moins 3 produits en stock**, dont un **code-barres** à scanner (douchette USB, ou caméra de l'appareil). | Le catalogue d'amorçage en contient **20**, tous barcodés. | **Vérifié** : 20 produits, codes-barres `6134001234501` → `6134001234520` (base amorcée, relevée le **2026-12-03**). Exemples : *Riz Dinor 5kg* (`6134001234501`), *Baguette de pain* (`6134001234510`), *Croissant* (`6134001234512`). |
| 6 | Un **article vendu en gros**, pour la variante « prix de gros ». | *Carton Nido (24 boîtes)* — code `6134001234504`. | **Vérifié** : prix de gros **6 900 FCFA** à partir de **4 unités** (prix de détail **7 200 FCFA**), **12** en stock. |
| 7 | Un **numéro MTN MoMo de test** + la **référence de transaction** de test (celle reçue par SMS). | Faites un dépôt test de 100 FCFA depuis le numéro de test et notez la référence reçue. | La référence est **obligatoire** pour MTN MoMo : le paiement est refusé sans elle. Format accepté : **1 à 64 caractères**, commençant par une lettre ou un chiffre, puis lettres, chiffres, point, tiret, tiret bas ou barre oblique. |
| 8 | L'**imprimante de ticket** branchée et **reconnue par le poste** (poste de caisse ou téléphone, selon votre installation). | Faites un tirage d'impression d'essai. | L'impression passe par la **fenêtre d'impression du navigateur** (bouton « Imprimer le reçu ») : c'est le navigateur du poste qui parle à l'imprimante. Le ticket lui-même est produit par l'application. |
| 9 | Un **compte `MANAGER`** (connexion par **code PIN**) et un **compte `ADMIN`** (connexion par **e-mail + mot de passe**). | La connexion par code PIN est sur l'écran d'accueil ; la connexion administrateur par e-mail est sur la même page. | Le jeu de démonstration en fournit un de chaque (le `MANAGER` se connecte **par son code PIN**, il n'a pas de mot de passe). Ces codes sont des **valeurs de démonstration** : ils doivent être changés avant la mise en service. |
| 10 | Un **chronomètre** (montre ou téléphone). | Vérifiez qu'il est à l'heure. | — |

> **Si un seul de ces prérequis manque**, la mesure n'est pas exploitable :
> notez-le dans les **observations** de la grille du § 5 et **reportez** la
> séance. Ne dégagez pas un résultat sur un poste qui n'était pas prêt.

---

## § 3 — Recette `AC-01` : chronométrer une vente complète

> **Une vente, six gestes, six lignes à remplir.**
> Faites cette vente **3 fois** (§ 3.5). Une seule personne vend : la même
> personne de la première à la troisième mesure.

### § 3.1 Le déroulé, geste par geste

| # | Geste | Ce que vous faites | Ce qui doit se passer à l'écran |
| ---: | :--- | :--- | :--- |
| 1 | **Scan** | Posez la douchette (ou cadrez la caméra) sur le code-barres du premier article. | Le produit s'ajoute **seul** au panier. |
| 2 | **2ᵉ article** | Touchez le second produit dans la grille (ou scannez-le). | Une **seconde ligne** apparaît dans le panier. |
| 3 | **Quantité** | Montez la quantité de cette seconde ligne (bouton « + » de la ligne). | La quantité et le total du panier se mettent à jour. |
| 4 | **Paiement** | Ouvrez l'encaissement, saisissez une part **Espèces**, puis **ajoutez** une part **MTN MoMo** et sa **référence de transaction**. | Le plan de paiement indique le total reçu et la **monnaie à rendre** ; rien n'est validé tant que le plan ne couvre pas le ticket. |
| 5 | **Validation** | Appuyez sur le bouton de paiement (PAYER). | L'écran de succès s'affiche, avec le **reçu**. |
| 6 | **Impression** | Appuyez sur « **Imprimer le reçu** ». | La fenêtre d'impression du navigateur s'ouvre et le ticket sort. |

> Le reçu peut aussi être **partagé par WhatsApp** (bouton de partage sur
> l'écran du reçu) : ce partage n'est **pas** chronométré ici, il ne fait pas
> partie du geste de vente mesuré.

### § 3.2 La grille de chronométrage — 6 lignes, une par geste

> Notez l'**heure de départ** et l'**heure d'arrivée** de chaque geste (format
> `HH:MM:SS`), puis la durée en secondes. Les cellules sont **vides** : c'est
> vous qui les remplissez.

| # | Geste | Départ | Arrivée | Durée (s) | Remarque (ce qui a été hésitant, message affiché, etc.) |
| ---: | :--- | :--- | :--- | ---: | :--- |
| 1 | Scan du 1ᵉʳ article | | | | |
| 2 | Ajout du 2ᵉ article | | | | |
| 3 | Ajustement de la quantité | | | | |
| 4 | Saisie du paiement (espèces + MoMo + référence) | | | | |
| 5 | Validation de la vente | | | | |
| 6 | Impression du reçu | | | | |
| | **TOTAL des 6 gestes** | | | | |

### § 3.3 Le critère de réussite

| Question | Réponse |
| :--- | :--- |
| **Quel chiffre compte ?** | Le **total des 6 gestes** (somme des 6 durées), en secondes. |
| **Quel seuil ?** | **Strictement inférieur à 30 secondes** (30 000 ms). C'est un **seuil bloquant** : **aucune tolérance** n'est admise en dessous. |
| **Quelle mesure est retenue ?** | La **médiane** des **3** totaux (mesures 1, 2 et 3). |
| **Quel écart est toléré ?** | L'écart **entre les 3 mesures**, pas sur le seuil : si l'écart entre la plus rapide et la plus lente dépasse **5 secondes**, le relevé est jugé **non représentatif** — faites une **4ᵉ** mesure et notez-la. **Justification** : le seuil est bloquant ; une médiane qui masquerait une mesure à 45 s serait trompeuse. Un écart large signale un geste inhabituel (première prise en main, client qui interrompt, ticket qui se bloque) — un contexte à **noter**, pas un défaut de l'application. |
| **Et si le total dépasse 30 s ?** | La réserve **n'est pas levée**. Consignez le relevé **tel quel** (§ 6) et **ne modifiez rien** sur le poste. |

### § 3.4 La variante « prix de gros » (en plus, pas à la place)

Cette variante vérifie au passage la bascule automatique au prix de gros :

1. au lieu d'un 2ᵉ article quelconque, prenez **« Carton Nido (24 boîtes) »** ;
2. montez la quantité à **4** ;
3. le bandeau **« Prix gros appliqué »** doit apparaître, et le prix unitaire doit passer à **6 900 FCFA** ;
4. notez « variante prix de gros : OK » (ou le message exact obtenu) en observation.

Elle **ne remplace pas** le chronométrage : faites d'abord les 3 mesures
normales.

### § 3.5 Les 3 répétitions

| Mesure | Total (s) | Durée de la ligne la plus lente | Commentaire |
| ---: | ---: | ---: | :--- |
| 1 | | | |
| 2 | | | |
| 3 | | | |
| **Médiane** | | | |

> Faites les 3 mesures **sans chercher à être rapide** : c'est le geste
> **normal** qui compte, pas le geste d'une démonstration. Si l'une des
> mesures est perturbée (client, coupure réseau, ticket qui se bloque),
> **notez-le** et refaites-la : une mesure perturbée ne se compte pas.

### § 3.6 Ce qu'il faut noter en cas d'échec ou de temps perdu

| Ce qui s'est passé | Ce que vous notez |
| :--- | :--- |
| Le temps s'est perdu **au scan** | Le code-barres a-t-il été lu du premier coup ? Un second bip ? Une saisie manuelle à la place ? |
| Le temps s'est perdu **à la quantité** | Avez-vous dû ouvrir le détail de la ligne pour chercher le « + » ? |
| Le paiement a été **refusé** | Le **message exact** (par exemple : référence obligatoire, paiement incomplet, surpaiement mobile refusé). |
| Le **plan** ne couvrait pas le ticket | Montant saisi, montant du ticket, écart entre les deux. |
| Le temps s'est perdu **à l'impression** | La fenêtre d'impression a mis du temps à s'ouvrir ? L'imprimante a-t-elle mis du temps à sortir le ticket ? |
| Un **geste inhabituel** a été nécessaire | Décrivez-le : c'est souvent plus utile que la durée. |

---

## § 4 — Recette `AC-13` : installation, hors-ligne, Mode ENEO

> **Trois volets** : l'installation, le lancement sans réseau, le Mode ENEO.
> Faites-les **dans cet ordre** : le hors-ligne suppose l'application déjà
> installée.

### § 4.1 Volet (a) — Installation sur le téléphone

| # | Étape | Ce que vous faites | Ce qui doit se passer |
| ---: | :--- | :--- | :--- |
| 1 | Ouvrir | Sur le téléphone Android, ouvrez l'adresse du poste de caisse dans le navigateur. | La page de connexion s'affiche. |
| 2 | Installer | Menu du navigateur `⋮` → **« Installer l'application »** ou **« Ajouter à l'écran d'accueil »**. | — |
| 3 | Confirmer | Confirmez l'installation. | — |
| 4 | **Capture attendue** | **Capture d'écran** de l'écran d'accueil montrant **l'icône** de l'application. | L'icône est présente. |
| 5 | **Capture attendue** | **Capture d'écran** de l'**écran de démarrage** (splash) au lancement. | L'application s'ouvre **en plein écran**, sans barre de navigateur. |
| 6 | Lancer | Ouvrez l'application **depuis l'icône** (pas depuis le navigateur). | L'écran de caisse s'affiche. |

> **Ce que le projet garantit déjà** : la fiche d'installation annonce une
> ouverture sur l'écran de caisse (`start_url`), un affichage **plein écran**
> (`standalone`), un thème `#09090B`, et **trois icônes PNG** — 192×192,
> 512×512 et 512×512 « maskable » — plus une image de démarrage 1024×1024
> (vérifié le **2026-12-03** dans le dépôt et sur le serveur de production).
> Ce que le protocole vérifie, c'est le **résultat sur votre téléphone**.

### § 4.2 Volet (b) — Lancement hors-ligne

| # | Étape | Ce que vous faites | Ce qui doit se passer |
| ---: | :--- | :--- | :--- |
| 1 | Préparer | **Avant** de couper le réseau : connectez-vous, ouvrez la caisse, et laissez le catalogue se charger. | L'écran de caisse affiche le catalogue. |
| 2 | Couper | Coupez le réseau : **mode avion**, ou **Wi-Fi coupé**. | L'indicateur réseau passe à « **Hors-ligne** ». |
| 3 | Relancer | Fermez l'application, puis rouvrez-la **depuis l'icône** (pas depuis le navigateur). | L'application s'ouvre **malgré** l'absence de réseau. |
| 4 | Catalogue | Faites défiler la grille de produits. | Le catalogue s'affiche (catalogue local). |
| 5 | Panier | Ajoutez un article au panier, modifiez sa quantité. | Le panier fonctionne. |
| 6 | Vente | Encaissez une vente **en espèces**. | La vente est enregistrée **sur le poste**, avec un **reçu provisoire**. |
| 7 | **Capture attendue** | **Capture d'écran** du bandeau « Hors-ligne — le catalogue local est utilisé… ». | — |
| 8 | Rétablir | Remettez le réseau. | La **synchronisation se déclenche seule** au retour du réseau : un rapport s'affiche (ventes enregistrées, ventes partielles, refus). |
| 9 | **Capture attendue** | **Capture d'écran** du **rapport de synchronisation**. | La vente hors-ligne est **au compte** : « 1 vente enregistrée », **0 vente partielle**, **0 refus**. |
| 10 | Contrôler | Vérifiez la vente dans le **tableau de bord** (`/analytics`) : le chiffre d'affaires du jour doit l'inclure. Si votre profil y a accès, le **journal d'audit** (`/admin/audit`) montre aussi la vente. | La vente y figure, avec son **numéro de reçu définitif**. |

> **À savoir** (ce n'est pas un défaut) : **hors-ligne, seuls les paiements en
> espèces** sont acceptés. MTN MoMo, Orange Money et le crédit sont **refusés**
> tant que le réseau est coupé : le crédit exige un contrôle du plafond de
> crédit, qui est une lecture du serveur. C'est le comportement attendu.
>
> **Ce que le projet garantit déjà** : le repli hors-ligne sur l'écran de caisse
> et la synchronisation automatique au retour du réseau sont livrés et testés,
> mais **par des contrôles distincts**, qu'il ne faut pas confondre : les
> **12/12** contrôles portent sur le **fonctionnement de l'application
> installée** (ce qu'elle garde de côté pour fonctionner sans réseau) ; la
> **synchronisation** est vérifiée **séparément** — **10/10** contrôles
> hors-ligne (dont la vente faite sans réseau, qui **n'écrit rien** sur le
> serveur), **6/6** contrôles de synchronisation (**5** ventes reprises
> **sans perte** côté serveur) et **5/5** contrôles de l'indicateur
> « Hors-ligne ». Ce qui n'a **jamais** été fait, c'est une **coupure réseau
> physique** : c'est exactement ce que ce protocole demande.

### § 4.3 Volet (c) — Mode ENEO Outage

| # | Étape | Ce que vous faites | Ce qui doit se passer |
| ---: | :--- | :--- | :--- |
| 1 | Repérer | Sur l'écran de caisse, le bouton du Mode ENEO est **en haut à droite**, à côté de l'indicateur réseau. | — |
| 2 | Un clic | **Un seul clic** sur ce bouton. | L'écran passe en **thème noir OLED**. |
| 3 | **Capture attendue** | **Capture d'écran** de l'écran de caisse en thème noir. | — |
| 4 | Revenir | Un second clic. | Le thème normal revient. |

> **Ce que le projet garantit déjà** : le Mode ENEO Outage est **un bouton
> unique** dans l'en-tête — **ni menu, ni confirmation, ni réglage en
> plusieurs étapes** — et son thème OLED `#09090B` a été mesuré : **14/14**
> paires de contraste au-dessus du seuil AA. Ce que le protocole vérifie, c'est
> que le geste reste **un clic** sur **votre** poste et **votre** écran.

### § 4.4 Si le navigateur refuse l'installation

| Ce qu'il faut relever | Où le consigner |
| :--- | :--- |
| Le **navigateur exact** et sa **version** | Grille du § 5 (colonne « Poste ») + journal de recette |
| Le **message exact** du navigateur (recopié mot pour mot) | Journal de recette (§ 6 de ce document) |
| L'**adresse** utilisée et l'**heure** de la tentative | Journal de recette |
| Une **capture d'écran** du message | Journal de recette |

> **Démarche de contournement** : ouvrez l'application dans le navigateur du
> téléphone, comme d'habitude (l'adresse du poste). **Toutes** les fonctions de
> caisse restent utilisables, y compris le Mode ENEO Outage. En revanche, tant
> que l'application **n'est pas installée**, vous ne pouvez **pas** démontrer
> l'**installation** ni le **lancement hors-ligne depuis l'icône** : la réserve
> `AC-13` **reste entière**, et c'est un fait à consigner, pas une gêne.

---

## § 5 — Grille de saisie

> **Une ligne par séance de mesure.** Faites **au moins 3 lignes** — de
> préférence sur **3 jours différents** ou avec **3 opérateurs différents** :
> c'est la seule façon de voir si le geste tient dans le temps ou s'il tient
> seulement pour la personne qui l'a fait une fois.
>
> Cette grille est **réutilisable telle quelle** : imprimez-la, ou dupliquez
> le tableau. **Ne pré-remplissez rien** : une case cochée ou une durée écrite
> à l'avance fausserait la lecture du dossier.

| Date | Poste (modèle · navigateur · version) | Opérateur | `AC-01` — total en s (médiane des 3) | `AC-13` — installée | `AC-13` — hors-ligne | `AC-13` — ENEO 1 clic | Observations (variante prix de gros, messages d'erreur, contexte, incident) |
| :--- | :--- | :--- | ---: | :---: | :---: | :---: | :--- |
| | | | | ☐ oui ☐ non | ☐ oui ☐ non | ☐ oui ☐ non | |
| | | | | ☐ oui ☐ non | ☐ oui ☐ non | ☐ oui ☐ non | |
| | | | | ☐ oui ☐ non | ☐ oui ☐ non | ☐ oui ☐ non | |
| | | | | ☐ oui ☐ non | ☐ oui ☐ non | ☐ oui ☐ non | |

### § 5.1 Rappel des cases à cocher

| Case | Ce qu'elle doit signifier |
| :--- | :--- |
| `AC-01` — total en s | La **médiane** des 3 totaux du § 3.5, en secondes. Laisser vide si le chronométrage n'a pas pu être fait. |
| `AC-13` — installée | L'icône **et** l'écran de démarrage ont été vus sur le téléphone (volet (a)). |
| `AC-13` — hors-ligne | L'application **relancée depuis l'icône sans réseau** a affiché le catalogue, le panier a fonctionné, une vente a été enregistrée, et la synchronisation au retour du réseau a été constatée (volet (b)). |
| `AC-13` — ENEO 1 clic | Le thème OLED s'est activé **en un seul clic** (volet (c)). |

> **Une case « non » est une information valuable**, pas un échec : elle
> indique que la réserve **reste ouverte** et nomme le point exact à traiter.
> Ne cherchez pas à l'éviter.

---

## § 6 — Que faire si un point échoue

> **Le geste n'est jamais de corriger en boutique.** Le poste sert la boutique :
> une modification faite en cours de service fausse les comptes de la journée.

### § 6.1 Ce qu'il faut relever

| À relever | Comment |
| :--- | :--- |
| Une **capture d'écran** de l'écran fautif | Photo ou capture, **sans** rien rogner autour du message. |
| Le **message exact** | Recopiez-le **mot pour mot**, dans la colonne « Observations ». |
| La **version du navigateur** et la **version de l'OS** | Les deux sont dans la grille du § 5. |
| L'**heure** et le **poste** | Colonne « Date » et « Poste ». |
| Ce qui **marchait** et ce qui **ne marchait pas** | Cochez ce qui est vérifié, laissez non coché ce qui ne l'est pas. |
| La **gravité** perçue | Une vente impossible à enregistrer bloque le service ; un bandeau absent gêne. |

### § 6.2 Où le consigner

1. **Dans ce dossier** : complétez la grille du § 5, et joignez les captures.
2. **Dans le journal de recette** : [Journal de recette](RECETTE.md) § 4 — une **nouvelle réserve nommée**, de la forme `AN-P8.1-1`, avec le même formalisme que les réserves déjà consignées (fait constaté, preuve, gravité, propriétaire).
3. **Transmettre** au chef de projet.

### § 6.3 Ce qu'il ne faut pas faire

| ❌ À ne pas faire | Pourquoi |
| :--- | :--- |
| Modifier la base de données, réamorcer les données, réinstaller le serveur | Le poste est en service ; l'état de la journée doit rester intact. |
| « Améliorer » l'application pour faire passer le test | Le test mesure le produit **tel qu'il est livré**. |
| Remplir une case « oui » sans l'avoir vue de vos yeux | Le dossier repose sur des relevés, pas sur des intentions. |
| Supprimer une capture gênante | Une capture qui dérange **est** l'information. |

---

## § 7 — Ce que ce protocole **ne peut pas** décider

| Limite | Conséquence |
| :--- | :--- |
| Le geste humain **varie** : opérateur, affluence, lumière, taille des doigts, hauteur du comptoir. | Une mesure ne vaut que **pour le poste et l'opérateur testés**. Trois relevés ne font pas une norme : ils indiquent une tendance. |
| Le protocole **ne mesure pas** la fluidité de l'affichage (60 images par seconde — `NFR-01`, `CTX-08`). | Cette réserve **reste entière** : elle demande une autre méthode (options développeur du téléphone, ou mesure d'image par image). |
| Le protocole **ne valide pas** le seuil des **5 ventes hors-ligne** (`NFR-02`) : il en fait **une** vente, en espèces. | Cette réserve **reste entière** : elle demande une campagne dédiée. |
| Le protocole **ne vérifie pas** l'exactitude des montants, la rotation des stocks ou la conformité des prix — ces points sont déjà couverts par les preuves automatisées du dossier de recette. | Ne perdez pas de temps à les recontrôler. |
| **Le protocole ne lève rien, tout seul.** | `AC-01` et `AC-13` **restent en réserve** tant que le protocole n'a pas été **exécuté et renseigné**. Leur levée est une **décision humaine**, prise au vu du relevé. |

---

## § 8 — Après la séance : qui fait quoi

| Étape | Par qui | Quoi |
| :--- | :--- | :--- |
| 1 | **Gérant** | Exécute le protocole, remplit la grille du § 5, rassemble les captures. |
| 2 | **Gérant** | Transmet le relevé (grille + captures) au chef de projet. |
| 3 | **Chef de projet / architecte** | Consigne le relevé dans le [journal de recette](RECETTE.md) § 4.7 et dans le [dossier de sign-off](SIGNOFF.md) § 3.5, et **décide** — ou non — de lever les réserves `AC-01` et `AC-13`. |
| 4 | **Receveur** | Vérifie de son côté, coche le récapitulatif et signe le bloc de signature ([dossier de sign-off](SIGNOFF.md) § 7). |

> **Rien de tout cela n'est coché d'avance.** Ce document est écrit pour être
> imprimé, rempli à la main, et rendu tel quel.

---

*Document produit par le sous-lot `P8.1` (phase 8 — « Fiabilisation & closure »),
le 2026-12-03. Aucune mesure de terrain n'a été produite par ce document : il
prépare la preuve, il ne la constitue pas.*
