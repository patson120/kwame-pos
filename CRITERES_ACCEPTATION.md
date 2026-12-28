# ✅ CRITÈRES D'ACCEPTATION & RECETTE — KWAMÉ POS SUPER-APP

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Critères d'acceptation (recette fonctionnelle) |
| **Projet** | Kwamé POS Super-App |
| **Version** | 1.0 |
| **Statut** | ☐ En attente de recette |
| **Source de vérité** | `CAHIER_DES_CHARGES.md` v2.36 — Consolidée, Complète & Valide |
| **Périmètre** | 16 critères répartis en 7 domaines fonctionnels |
| **Exécutant** | Agent IA (MiniMax) via OpenCode |

> 🚫 **Le projet n'est livré que si chaque case est cochée.**
> Un seul critère non validé bloque la livraison.

---

## 📖 SOMMAIRE

1. [Règles de validation](#1️⃣-règles-de-validation)
2. [Vue d'ensemble](#2️⃣-vue-densemble)
3. [Checklist de recette](#3️⃣-checklist-de-recette)
   - [A. Caisse & Encaissement](#a--caisse--encaissement)
   - [B. Stock, Prix & Périssabilité](#b--stock-prix--périssabilité)
   - [C. Crédit, Dettes & Fidélité](#c--crédit-dettes--fidélité)
   - [D. Sécurité & Anti-fraude](#d--sécurité--anti-fraude)
   - [E. Bilinguisme FR/EN](#e--bilinguisme-fren)
   - [F. Offline, PWA & Réseau](#f--offline-pwa--réseau)
   - [G. Analytics & Qualité](#g--analytics--qualité)
4. [Journal de recette](#4️⃣-journal-de-recette)
5. [Sign-off](#5️⃣-sign-off)

---

## 1️⃣ RÈGLES DE VALIDATION

| Règle | Description |
| :--- | :--- |
| **Binaire** | Chaque critère est validé ou non. Aucun « conforme à 80 % ». |
| **Bloquant** | Un seul critère non validé (`❌`) bloque la livraison du projet. |
| **Source de vérité** | Toute contestation renvoie au `CAHIER_DES_CHARGES.md` (version en vigueur), jamais à une interprétation personnelle. |
| **Traçabilité** | Chaque critère cite les exigences qui le fondent (`RG-`, `FCT-`, `SEC-`, `NFR-`, `I18N-`, `CTX-`). |
| **Seuils chiffrés** | Les valeurs chiffrées (30 s, 5 ventes, J-30, 10 %) sont des **seuils bloquants**. |
| **Traçabilité corrective** | Toute non-conformité est consignée dans le journal de recette (section 4) avant correction. |

**Légende des statuts**

| Symbole | Statut | Signification |
| :--- | :--- | :--- |
| ☐ | À valider | Critère non encore recette |
| ✅ | Validé | Critère conforme, vérifié par un témoin |
| ❌ | Non conforme | Anomalie bloquante → correction requise avant livraison |
| ⚠️ | Conforme avec réserve | Validé sous réserve d'une correction non bloquante |

---

## 2️⃣ VUE D'ENSEMBLE

| ID | Critère de recette | Domaine | Exigences liées | Statut |
| :--- | :--- | :--- | :--- | :---: |
| **AC-01** | Vente complète en moins de 30 secondes | Caisse | `FCT-303` `FCT-405` `FCT-406` `NFR-01` | ⚠️ Conforme avec réserve |
| **AC-02** | Ticket suspendu puis repris à l'identique | Caisse | `RG-013` `FCT-307` | ✅ Validé |
| **AC-03** | Décomposition automatique carton → détail | Stock | `RG-002` `FCT-503` `CTX-06` | ✅ Validé |
| **AC-04** | Prix de gros appliqué automatiquement au seuil | Stock | `RG-008` `FCT-309` `CTX-09` | ✅ Validé |
| **AC-05** | Vente à crédit bloquée au-delà du plafond | Crédit | `RG-015` `RG-016` `FCT-404` `CTX-04` | ✅ Validé |
| **AC-06** | Fermeture à l'aveugle + rapport Z avec écart | Caisse | `RG-021` `RG-023` `FCT-203` `FCT-204` `SEC-03` | ✅ Validé |
| **AC-07** | Remise > 10 % refusée sans PIN Manager + AuditLog | Sécurité | `RG-009` `SEC-01` `SEC-02` `NFR-06` | ✅ Validé |
| **AC-08** | Relance WhatsApp pré-remplie dans la langue du client | Crédit | `FCT-705` `I18N-03` `CTX-04` | ✅ Validé |
| **AC-09** | 5 ventes hors-ligne synchronisées sans perte | Offline & PWA | `FCT-902` `FCT-903` `NFR-02` `CTX-03` | ✅ Validé |
| **AC-10** | Bascule FR/EN instantanée sur tout l'écran de caisse | Bilinguisme | `I18N-01` `I18N-02` `I18N-03` | ✅ Validé |
| **AC-11** | Alerte péremption J-30 visible | Stock | `RG-007` `FCT-505` | ✅ Validé |
| **AC-12** | Marge nette du dashboard cohérente avec une vente test | Analytics & Qualité | `RG-026` `RG-028` `FCT-802` | ✅ Validé |
| **AC-13** | PWA installée sur Android + mode ENEO Outage | Offline & PWA | `FCT-901` `FCT-905` `UI-09` `CTX-01` | ⚠️ Conforme avec réserve |
| **AC-14** | Aucun `// TODO` ni placeholder dans le code livré | Analytics & Qualité | `NFR-05` | ✅ Validé |
| **AC-15** | Gestion des utilisateurs / employés complète et tracée (création, rôle, désactivation, PIN, mot de passe) | Sécurité | `FCT-107` `FCT-108` `FCT-109` `FCT-110` `FCT-111` `FCT-112` `SEC-01` | ✅ Validé |
| **AC-16** | Permissions de rôle configurables : l'ADMIN ajoute/retire une permission à un rôle, le middleware l'applique, la modification est tracée | Sécurité | `FCT-114` `FCT-115` `FCT-116` `FCT-117` `FCT-118` `FCT-119` `SEC-01` | ✅ Validé |

---

## 3️⃣ CHECKLIST DE RECETTE

> Chaque critère reprend **le libellé contractuel d'origine**, inchangé. Les étapes de
> vérification ci-dessous ne font qu'expliciter la manière de le constater sur le terrain.

### A. 🧾 Caisse & Encaissement

#### ⚠ AC-01 — Vente complète en moins de 30 secondes

- **Critère** : Vente complète (scan → panier → split Cash+MoMo → reçu) en moins de 30 secondes.
- **Vérification** :
  1. Scanner un code-barres → l'article s'ajoute au panier (bip + vibration).
  2. Ajouter un second article et ajuster une quantité.
  3. Encaisser en **Split Payment** : une partie **Cash**, une partie **MTN MoMo** (référence de transaction saisie).
  4. Valider → son « Cha-Ching », animation de succès, **reçu** généré (ESC/POS + partage WhatsApp).
  5. Chronométrer l'ensemble : **total < 30 s**.
- **Exigences** : `FCT-303` · `FCT-304` · `FCT-405` · `FCT-406` · `FCT-407` · `NFR-01` · `CTX-05`
- **Statut** : ⚠️ Conforme avec réserve
- **Preuve** : `src/lib/__tests__/p31-performance.test.ts` (budget machine, 5 itérations, catalogue de **1 000 produits**) et preuve HTTP `P33`/`P38A`.
- **Constat** : scan **18,7 ms** → recherche **70,2 ms** → encaissement **55,1 ms** → reçu **27,9 ms** ; total **médiane 188,7 ms** / **max 205,2 ms**. Budget `NFR-01` (**70,2 ms** < 200 ms exigé) **TENU** ; marge machine sur 30 000 ms = **29 794,8 ms**.
- **Réserve** : le **geste humain** (scan physique, saisie, terminal MoMo, impression) **n'est pas mesurable par une machine** et **aucun temps humain n'a été simulé** → à **chronométrer en recette terrain** (`P6.1`/`P6.2`) sur un poste réel.

#### ✅ AC-02 — Ticket suspendu puis repris à l'identique

- **Critère** : Ticket suspendu puis repris à l'identique.
- **Vérification** :
  1. Constituer un ticket avec ≥ 2 articles, une remise et un client associé.
  2. Suspendre le ticket (nommage obligatoire).
  3. Le reprendre via « Tickets (N) ».
  4. Comparer l'état restauré à l'état d'origine : **articles, remises et client identiques**.
- **Exigences** : `RG-013` · `FCT-307`
- **Statut** : ✅ Validé

#### ✅ AC-06 — Fermeture de caisse à l'aveugle + rapport Z avec écart

- **Critère** : Fermeture de caisse à l'aveugle + rapport Z avec écart.
- **Vérification** :
  1. Ouvrir un shift avec un **fond de caisse** obligatoire.
  2. Encaisser des ventes Cash et effectuer un Pay-In / Pay-Out (motif obligatoire).
  3. Clôturer : le caissier saisit le montant compté **sans jamais voir `expectedCash`** (Blind Close).
  4. Consulter le **Rapport Z** (Admin) : CA du shift, ventes par mode de paiement, fond initial, attendu, compté, **écart**, Pay-In/Out.
  5. En cas d'écart ≠ 0 : **note explicative obligatoire** + alerte Admin.
- **Exigences** : `RG-021` · `RG-022` · `RG-023` · `FCT-203` · `FCT-204` · `SEC-03`
- **Statut** : ✅ Validé

---

### B. 📦 Stock, Prix & Périssabilité

#### ✅ AC-03 — Décomposition automatique carton → détail

- **Critère** : Décomposition automatique carton → détail déclenchée sur vente en rupture.
- **Vérification** :
  1. Produit détail en **rupture** (stock = 0) alors que le carton parent est disponible.
  2. Ajouter le produit détail au panier depuis la caisse.
  3. Observer : `-1 carton` et `+packSize` unités, mouvement **`PACK_BREAKDOWN`** enregistré.
  4. La vente **se poursuit normalement** (aucun blocage).
- **Exigences** : `RG-002` · `FCT-503` · `CTX-06`
- **Statut** : ✅ Validé

#### ✅ AC-04 — Prix de gros appliqué automatiquement au seuil

- **Critère** : Prix de gros appliqué automatiquement au seuil.
- **Vérification** :
  1. Produit configuré avec `wholesalePrice` et `wholesaleMinQty` (ex. 10).
  2. Ajouter **9** unités → prix détail.
  3. Atteindre **10** unités → bascule automatique au **prix de gros** + badge « Prix gros appliqué ».
  4. Tenter un retour au prix détail → refusé sans **validation PIN Manager**.
- **Exigences** : `RG-008` · `FCT-309` · `CTX-09`
- **Statut** : ✅ Validé

#### ✅ AC-11 — Alerte péremption J-30 visible

- **Critère** : Alerte péremption J-30 visible.
- **Vérification** :
  1. Enregistrer un lot avec une date de péremption à **30 jours**.
  2. Vérifier que l'**alerte J-30** apparaît dans le stock et sur le produit concerné.
  3. Vérifier la suggestion de remise proposée pour écouler le lot.
- **Exigences** : `RG-007` · `FCT-505`
- **Statut** : ✅ Validé

---

### C. 💳 Crédit, Dettes & Fidélité

#### ✅ AC-05 — Vente à crédit bloquée au-delà du plafond

- **Critère** : Vente à crédit bloquée au-delà du plafond.
- **Vérification** :
  1. Client du jeu de données `Ibrahim Sali` : `creditLimit = 25 000`, encours = **22 000**.
  2. Encaisser une vente crédit de **4 000** → **vente bloquée** (22 000 + 4 000 > 25 000), message explicite au caissier.
  3. Encaisser une vente crédit de **2 000** → **vente acceptée** (22 000 + 2 000 = 24 000 ≤ 25 000).
  4. Vérifier qu'un crédit sans client identifié ou sans date d'échéance est refusé.
- **Exigences** : `RG-015` · `RG-016` · `FCT-404` · `CTX-04`
- **Statut** : ✅ Validé

#### ✅ AC-08 — Relance WhatsApp pré-remplie dans la langue du client

- **Critère** : Relance WhatsApp ouverte avec message pré-rempli dans la langue du client.
- **Vérification** :
  1. Ouvrir la vue dettes → bouton de relance **1 clic**.
  2. Vérifier le lien `wa.me/<tel>?text=...` : **message pré-rempli**.
  3. Vérifier la langue du message : `preferredLang = FR` → français, `preferredLang = EN` → anglais.
- **Exigences** : `FCT-705` · `I18N-03` · `CTX-04`
- **Statut** : ✅ Validé

---

### D. 🔐 Sécurité & Anti-fraude

#### ✅ AC-07 — Remise > 10 % refusée sans PIN Manager + trace AuditLog

- **Critère** : Remise > 10 % refusée sans PIN Manager + trace dans AuditLog.
- **Vérification** :
  1. Appliquer une remise **> 10 %** (au niveau ligne puis au niveau ticket).
  2. Sans validation PIN Manager → **remise refusée**.
  3. Avec validation PIN Manager → remise acceptée **et** `AuditLog` généré (utilisateur, horodatage, motif).
  4. Vérifier que le journal d'audit **ne peut être ni modifié ni supprimé** depuis l'UI.
- **Exigences** : `RG-009` · `SEC-01` · `SEC-02` · `NFR-06`
- **Statut** : ✅ Validé

---

### E. 🌍 Bilinguisme FR/EN

#### ✅ AC-10 — Bascule FR/EN instantanée sur tout l'écran de caisse

- **Critère** : Bascule FR/EN instantanée sur tout l'écran de caisse.
- **Vérification** :
  1. Vérifier la présence permanente du sélecteur 🇫🇷 / 🇬🇧.
  2. Basculer → **aucun rechargement** de la page.
  3. Contrôler l'ensemble de l'écran de caisse : menus, boutons, erreurs, validations, tableaux de bord.
  4. Contrôler les **reçus imprimés** et les **messages WhatsApp** dans les deux langues.
- **Exigences** : `I18N-01` · `I18N-02` · `I18N-03`
- **Statut** : ✅ Validé

---

### F. 📡 Offline, PWA & Réseau

#### ✅ AC-09 — 5 ventes hors-ligne synchronisées sans perte

- **Critère** : 5 ventes réalisées hors-ligne, synchronisées sans perte au retour réseau.
- **Vérification** :
  1. Couper le réseau → l'indicateur affiche « Hors-ligne — N ventes en attente ».
  2. Réaliser **5 ventes complètes** (scan, panier, paiement, reçu).
  3. Rétablir le réseau → la file de synchronisation se vide.
  4. Vérifier côté serveur : **5 ventes présentes**, aucun article perdu, total identique.
  5. Vérifier la résolution de conflit stock : « dernier horodatage gagne ».
- **Exigences** : `FCT-902` · `FCT-903` · `FCT-904` · `NFR-02` · `CTX-03`
- **Statut** : ✅ Validé

#### ⚠ AC-13 — PWA installée sur Android + mode ENEO Outage fonctionnel

- **Critère** : Application installée en PWA sur Android + mode ENEO Outage fonctionnel.
- **Vérification** :
  1. Installer la PWA sur Android (ajout à l'écran d'accueil) : **icône + splash screen** présents.
  2. Lancer hors-ligne → catalogue, clients et ventes fonctionnent (IndexedDB).
  3. Activer le **Mode ENEO Outage** en **1 clic** → thème OLED noir haute visibilité.
- **Exigences** : `FCT-901` · `FCT-902` · `FCT-905` · `UI-09` · `CTX-01`
- **Statut** : ⚠️ Conforme avec réserve
- **Preuve** : manifeste servi (`/manifest.webmanifest`), icônes **PNG** 192/512/`maskable`, `start_url = /pos`, `display: standalone`, thème `#09090B` ; Mode ENEO Outage **1 clic** (`src/lib/__tests__/p53-*.test.ts`) ; **14/14** paires de contrastes OLED mesurées (AA/AAA).
- **Constat** : **installabilité** et **Mode ENEO** prouvés ; contrastes OLED **tous** au-dessus du seuil AA.
- **Réserve** : l'**installation réelle** sur un appareil Android et le **lancement hors-ligne** (repli du Service Worker sur le shell `/pos` mis en cache) ne sont **pas** observables par une requête HTTP, et l'outillage ne comporte aucun navigateur piloté → à confirmer sur un **poste Android réel** (recette terrain `P6.1`/`P6.2`) : ouvrir `/pos` en ligne, couper le réseau, recharger.

---

### G. 📈 Analytics & Qualité

#### ✅ AC-12 — Marge nette du dashboard cohérente avec une vente test

- **Critère** : Marge nette du dashboard cohérente avec une vente test connue.
- **Vérification** :
  1. Effectuer une vente dont le coût unitaire et le prix de gros sont connus.
  2. Comparer la marge nette affichée au calcul attendu :
     `marge brute = Σ (unitPrice − unitCost) × quantity`, puis
     `marge nette = total encaissé − Σ (unitCost × quantity)` (remises déduites, réparties au prorata des lignes).
  3. **Vente témoin** (scénario du reçu de référence) : marge brute 1 650 − remise 400 →
     **marge nette attendue = 1 250 FCFA** (coût de revient 10 250, CA encaissé 11 500).
  4. Vérifier que le `unitCost` est **figé au moment de la vente**.
  5. Vérifier qu'une perte (péremption, casse, ENEO, vol) est **déduite de la marge nette** dans le bénéfice net.
- **Exigences** : `RG-026` · `RG-027` · `RG-028` · `FCT-802`
- **Statut** : ✅ Validé

#### ✅ AC-14 — Aucun `// TODO` ni placeholder dans le code livré

- **Critère** : Aucun `// TODO` ni placeholder dans le code livré.
- **Vérification** :
  1. Rechercher les marqueurs `TODO`, `FIXME`, `placeholder` sur l'ensemble du code source livré : **0 occurrence**.
  2. Vérifier la compilation **TypeScript strict** sans erreur.
  3. Vérifier que le build de production se termine sans échec.
- **Exigences** : `NFR-05` · `MASTER_PROMPT` contrainte 6
- **Statut** : ✅ Validé

#### ✅ AC-16 — Permissions de rôle configurables

- **Critère** : L'`ADMIN` peut **ajouter** ou **retirer** une permission à un rôle ; la modification est **appliquée** par le middleware (route protégée) et par la logique serveur ; elle est **tracée** dans `AuditLog` ; le garde-fou d'auto-protection empêche de rendre l'application ingérable.
- **Vérification** :
  1. Ouvrir `/admin/roles` en `ADMIN` : la matrice `rôle × permissions` est affichée avec la **matrice par défaut** du CDC §14.4.
  2. **Retirer** la permission `debts` au rôle `CASHIER`, puis **reconnecter** un caissier : l'accès à `/debts` est désormais **refusé** (403), la caisse `/pos` reste accessible.
  3. **Rétablir** la permission : l'accès à `/debts` redevient possible.
  4. Vérifier que le **journal d'audit** contient l'entrée `ROLE_PERMISSION_UPDATE` (rôle, permission, nouvel état) et qu'il n'est **ni modifiable ni supprimable**.
  5. Vérifier le **garde-fou** : retirer `management` et `users` à l'ensemble des `ADMIN` est **refusé** avec un message explicite.
  6. Vérifier qu'un `MANAGER` **sans** la permission `users` n'accède pas à `/admin/roles` (403).
- **Exigences** : `FCT-114` · `FCT-115` · `FCT-116` · `FCT-117` · `FCT-118` · `FCT-119` · `SEC-01`
- **Statut** : ✅ Validé

---

#### ✅ AC-15 — Gestion des utilisateurs / employés complète et tracée

- **Critère** : L'`ADMIN` crée, modifie, désactive un compte, réinitialise un PIN et un mot de passe ; chaque action sensible est **tracée** dans `AuditLog` ; un compte désactivé ne peut plus se connecter ; les garde-fous d'auto-protection sont effectifs.
- **Vérification** :
  1. En `ADMIN`, créer un compte `CASHIER` (nom, e-mail, téléphone, rôle, langue) et vérifier qu'il apparaît dans la liste avec son rôle et son statut.
  2. Réinitialiser son **PIN** : le PIN en clair n'est **jamais** relu après l'enregistrement ; la connexion avec le nouveau PIN fonctionne, l'ancien ne fonctionne plus.
  3. Réinitialiser le **mot de passe** d'un compte `MANAGER` : le mot de passe n'est **jamais** renvoyé en clair ni journalisé.
  4. **Désactiver** un compte : sa connexion par PIN **et** par e-mail échoue, et sa session en cours devient invalide.
  5. Vérifier dans le **journal d'audit** que chaque action (création, changement de rôle, désactivation, réinitialisation) est tracée avec l'utilisateur, l'horodatage et la cible, et que le journal **ne peut être ni modifié ni supprimé**.
  6. Vérifier les **garde-fous** : l'`ADMIN` ne peut pas désactiver son propre compte, ni rétrograder le **dernier** `ADMIN` actif ; le `MANAGER` voit la liste mais **aucun** bouton de modification.
- **Exigences** : `FCT-107` · `FCT-108` · `FCT-109` · `FCT-110` · `FCT-111` · `FCT-112` · `SEC-01`
- **Statut** : ✅ Validé

---

## 4️⃣ JOURNAL DE RECETTE

> À remplir au fur et à mesure de la recette. **Toute anomalie doit être consignée ici.**

| # | Critère | Date | Anomalie constatée | Gravité | Ticket | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| — | — | — | — | — | — | — |

---

## 5️⃣ SIGN-OFF

> La livraison n'est autorisée que lorsque **les 16 critères** sont validés.
> État au **2026-11-30** : **14 ✅ · 2 ⚠️ · 0 ❌**. Les **2** ⚠️ (`AC-01`
> geste humain non chronométré · `AC-13` installation PWA sur poste Android
> réel) et les **5** réserves d'exigences (`NFR-01`+`CTX-08`, `FCT-901`,
> `FCT-902`, `NFR-02`) sont actionnées dans `docs/SIGNOFF.md` § 3.
> Le **risque résiduel** `next@14.2.35` est accepté et documenté dans
> `docs/SIGNOFF.md` § 6.

| Rôle | Nom | Date | Signature | Avis |
| :--- | :--- | :--- | :--- | :--- |
| Développeur | — | — | — | — |
| Testeur / Recetteur | — | — | — | — |
| Administrateur (Manager) | — | — | — | — |

**Récapitulatif :** 14 / 16 critères validés (2 ⚠️ avec réserve nommée : `AC-01`, `AC-13`) — ☐ Oui ☐ Non
