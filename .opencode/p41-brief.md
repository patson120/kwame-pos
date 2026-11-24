# Sous-lot `P4.1` — **Clients, fidélité paramétrable & carnet de dettes**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P4.1` (1ᵉʳ sous-lot de la **phase 4** — Clients, dettes, dépenses & analytics)
- **Intitulé** : CRUD client, fidélité paramétrable, vue dettes triable 🟢🟡🔴 + jauge de plafond, > 30 j en tête
- **Livrables CDC** : §4.1 (CRUD client), §4.2 (fidélité paramétrable), §4.3 (vue dettes + jauge)
- **Exigences exactes** : `FCT-701`, `FCT-702`, `FCT-703`, `RG-018`, `RG-029`, `NFR-03`, `SEC-01`
- **Dépendances livrées** : `P3.7` (crédit, `Debt`, plafond contrôlé par `RG-015`) · `P3.8a` (fidélité créditée à la vente, `Sale.loyaltyPointsEarned`, `Sale.loyaltyPointsBalanceAfter`) · `P3.8c` (dette soldée au remboursement) · `P1.4`/`P1.7` (rôles + matrice de permissions modifiable) · `P1.6` (écran `/admin/users`, motif d'écran admin) · `P2.4` (grand livre des dettes fournisseurs, précédent de carnet)

Texte CDC :
- `FCT-701` : « CRUD clients : nom, téléphone (unique), quartier, langue préférée, plafond de crédit. »
- `FCT-702` : « **Fidélité** : règle paramétrable (défaut : 1 000 FCFA = 1 point) ; conversion en remise à la caisse. »
- `FCT-703` : « Vue dettes : liste triable par statut 🟢 En cours / 🟡 Échéance proche / 🔴 En retard ; jauge visuelle du plafond consommé. »
- `RG-018` : « Dette non soldée après échéance → `OVERDUE` 🔴. > 30 jours → urgente, remontée en tête de liste. »

## 2. Amendement CDC v2.20 — déjà appliqué par l'architecte

- `§16.11` : **2 lignes** ajoutées — `/customers` → **`debts`** · `/admin/settings` → **`settings`** (le catalogue `FCT-114` possède déjà ces permissions).
- Version **v2.20**, renvois à jour. **Documentation seule**, **aucune migration**, **aucun compteur** modifié.

## 3. Décisions de l'architecte (`D1` → `D14`) — **impératives**

**D1 — Deux écrans.**
- **`/customers`** (permission `debts`) : liste des clients (recherche nom/téléphone), **CRUD**, **vue dettes** et **jauge de plafond**.
- **`/admin/settings`** (permission `settings`) : nom de la boutique, quartier, téléphone de la boutique, **valeur du point de fidélité** (`ShopSettings.loyaltyPointValue`, défaut **1 000 FCFA = 1 point**).

**D2 — CRUD client (`FCT-701`).** Champs : `name` (obligatoire, ≥ 2 caractères), `phone` (**unique**), `address` (quartier), `preferredLang` (`FR`/`EN`), `creditLimit` (`Decimal`, ≥ 0). Points de fidélité : **lecture seule** (les points se gagnent par les ventes — **aucune écriture manuelle**, risque de fraude). **Suppression** : refusée si le client a un historique (ventes ou dettes) — précédent `FCT-601` (fournisseur) ; sinon suppression effective. Le plafond de crédit est modifiable ; l'encours ne l'est pas (il se déduit des dettes).

**D3 — Normalisation du téléphone.** Format **canonique local camerounais** : **9 chiffres** commençant par `6` (mobile) ou `2` (fixe), **sans** espaces, points, tirets ni `+`. La saisie accepte les formes courantes (`+237 6…`, `00237 6…`, `6 78 12 34 56`, `678123456`) et les **normalise** avant écriture ; toute autre forme est **refusée** avec un message explicite (« numéro camerounais attendu : 9 chiffres commençant par 6 ou 2 »). L'unicité (`Customer.phone @unique`) est donc **réelle** : deux saisies du même numéro normalisé aboutissent au **même** client (contrôle d'unicité sur la valeur normalisée, message dédié). **Le seed §14 n'est pas modifié** : ses numéros sont déjà canoniques. Le lien `wa.me` continue d'utiliser `normalizeReceiptPhone` (E.164 `237…`) — **ne change pas** ce comportement.

**D4 — Fidélité paramétrable (`FCT-702`).** `ShopSettings.loyaltyPointValue` est modifiable par un porteur de `settings`. **Effet sur les ventes futures uniquement** : les points sont calculés **au moment de la vente** avec la valeur en vigueur ; **aucun rétrofit** des ventes passées (`Sale.loyaltyPointsEarned` et `Sale.loyaltyPointsBalanceAfter` sont des faits figés, CDC v2.18). La valeur doit être **≥ 1** ; le téléphone de la boutique, s'il est renseigné, doit respecter le format de `D3` (il sert au lien `wa.me` du reçu, `B12`).

**D5 — Conversion des points en remise.** `FCT-702` mentionne « conversion en remise à la caisse ». **Périmètre de ce sous-lot** : le **règle de conversion** doit être implémentée comme **domaine pur** (points → montant de remise, en appliquant la valeur du point en vigueur, arrondi au multiple de **1 000 FCFA** — la valeur d'un point, donc **exact**, jamais de centimes) + **service** exposant le calcul et l'**action serveur** d'application. **Le bouton de conversion dans la modale d'encaissement n'est PAS dans ce sous-lot** : il touche le flux de vente validé (`src/server/sales/**`, `src/components/pos/**` — dépôt `p3-caisse`) et fera l'objet d'un sous-lot dédié **`P4.1 bis`** (précédent `P3.4 bis`). Le service doit donc être conçu pour être **branché** tel quel par `P4.1 bis` : API claire, entrées/sorties typées, aucun effet de bord.

**D6 — Encours.** Encours d'un client = Σ des dettes **non soldées** (`PENDING`, `PARTIAL`, `OVERDUE`) — cohérent avec l'arbitrage `RG-015`/`#70` (une dette échue reste due). Les dettes `PAID` sont exclues. **Une vente remboursée** (`P3.8c`) a soldé sa dette : elle n'apparaît donc plus dans l'encours.

**D7 — Vue dettes (`FCT-703`) et statuts.** Statuts calculés **côté serveur**, à la date du jour (jour d'affaires Cameroun `UTC+01:00`) :
- 🟢 **En cours** : dette non soldée, `dueDate` ≥ aujourd'hui ;
- 🟡 **Échéance proche** : dette non soldée, `dueDate` dans les **7 jours** (seuil fixé par l'architecte — le CDC ne le fixe pas ; à documenter) ;
- 🔴 **En retard** : dette non soldée, `dueDate` **<** aujourd'hui → statut `OVERDUE` (`RG-018`).
Un client peutcumuler plusieurs dettes : son statut affiché est le **plus défavorable** (🔴 > 🟡 > 🟢). Le **tri** est au choix de l'utilisateur (statut, montant, échéance, nom) et **le tri par défaut** place **en tête** les dettes **> 30 jours** (`RG-018` : « > 30 jours → urgente, remontée en tête de liste »), puis par échéance croissante. La **conversion** des statuts en `DebtStatus` persisté (`OVERDUE`) n'écrit **rien** en base à chaque consultation : c'est un **état calculé** ; le statut `OVERDUE` du modèle reste disponible pour les écritures ultérieures (`P4.2`).

**D8 — Jauge du plafond.** Jauge visuelle du **plafond consommé** = encours / `creditLimit`, avec : part consommée en pourcentage, **couleurs** 🟢 < 75 % · 🟡 75–99 % · 🔴 ≥ 100 % (au-delà, le crédit est **bloqué** — `RG-015`). Les trois états doivent être **visuellement distincts** (pas seulement une couleur : libellé + motif), contrastes AA, cibles ≥ 48 px, et l'information doit être **lisible sans la couleur** (accessibilité). Le cas « plafond = 0 » doit être géré (pas de division par zéro).

**D9 — Écritures.** Uniquement via **Server Actions** (`NFR-03`), auteur résolu **depuis la session**, permissions revérifiées **côté serveur** (défense en profondeur) : `/customers` exige `debts` ; la **création/modification/suppression** d'un client et la **modification des paramètres** exigent en plus `management` / `settings`. Aucune écriture SQL artisanale. Aucun montant en `Float` (`Decimal`).

**D10 — Audit (`SEC-01`).** Actions distinctes et en **liste blanche** : `CUSTOMER_CREATE`, `CUSTOMER_UPDATE`, `CUSTOMER_DELETE`, `SETTINGS_UPDATE` (le refus de suppression est tracé avec le **motif** du refus). Jamais de donnée sensible. `AuditLog` **append-only** : **0** `update`/`delete`/`deleteMany`. Une écriture d'audit pour la création ou la modification d'un client est effectuée dans la **même transaction** que l'écriture métier.

**D11 — i18n (`I18N-03`).** Tout texte utilisateur via `useTranslations`/`getTranslations`. Nouveau namespace **`customers`** (FR/EN **strictement symétriques**) + `settings` si nécessaire ; les **noms de clients** sont rendus **tels que stockés** (`I18N-04`, seul le nom de **catégorie** est traduit). Le nom **du produit** et le nom **du client** ne sont jamais traduits.

**D12 — Ergonomie.** Recherche instantanée (≤ 250 ms de délai, filtrage **côté serveur**), pagination **serveur**, états vides explicites (« aucun client », « aucune dette »), aucune donnée sensible dans l'URL, cibles ≥ 48 px, `aria-live` sur les états de mise à jour, **aucun bouton désactivé** hors opération en cours (`AD-08`).

**D13 — Tests et preuve.** `src/lib/__tests__/p41-*.test.ts` : CRUD + validations · unicité du téléphone **normalisé** (même numéro, deux formats ⇒ refus du doublon) · refus de suppression avec historique · **encours** = dettes non soldées (et **exclusion** des `PAID` et des ventes remboursées) · statuts 🟢🟡🔴 calculés sur des dates de référence **injectées** (pas de dépendance à « aujourd'hui » dans les tests) · **> 30 j en tête** du tri par défaut · jauge : 3 états + plafond 0 + cohérence `encours / plafond` · paramétrage du point de fidélité (effet **futur**, **aucun** rétrofit) · conversion des points (arrondi exact au multiple de la valeur du point) · audit (liste blanche, append-only) · preuve HTTP opt-in `P41_HTTP_PROOF=1` (écran `/customers` servi, carnet rendu, jauge présente, refus d'écriture sans permission).

**D14 — Périmètre.** **Écriture autorisée** : `src/app/(admin)/**` (y compris les routes `/customers` et `/admin/settings`) · `src/components/customers/**` · `src/components/settings/**` · `src/server/customers/**` · `src/server/settings/**` · `src/lib/customers-*.ts` · `src/lib/settings-*.ts` · `src/lib/__tests__/p41-*.test.ts` · `locales/fr.json` et `locales/en.json` (namespaces **`customers`**, **`settings`**, `nav`).
**Interdit** : `prisma/**` · `scripts/**` · `src/app/(pos)/**` · `src/components/pos/**` · `src/server/sales/**` · `src/server/cash/**` · `src/server/stock/**` · `src/server/purchase/**` · `src/server/analytics/**` (hors périmètre de ce lot : le dashboard est `P4.3`) · `src/lib/**` hors `customers-*` et `settings-*` · `src/components/shell/**` (sauf accord explicite ci-dessous) · `src/middleware.ts` · documents contractuels · `PLAN.md` · `SUIVI.md` · `vitest.config.ts` · aucune dépendance npm nouvelle.

**Accords ponctuels accordés par l'architecte pour ce sous-lot** :
- `src/lib/shell/navigation.ts` + `src/components/shell/nav-icons.tsx` : ajout de l'entrée « Clients » → `/customers` (capability `debts`) — périmètre **strictement** limité à cette entrée (barre basse mobile inchangée, `UI-07`) ;
- `locales/fr.json` / `en.json` : namespaces `customers`, `settings` et la clé `nav.clients`.

## 4. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` · `npm run quality:todos` (**0**) · `npm run db:reset` puis `npm run db:verify` (**132/132**) · parité i18n · preuve `P41` (opt-in) · **non-régression phase 3**, une par une : `P38C` (7/7), `P38C_PACK_SALE` (3/3), `P38B` (5/5), `P38A` (9/9), `P37` (10/10), `P36` (12/12), `P33` (14/14), `P34` (8/8), `P34b` (7/7), `P35` (6/6).

> **Règle de protocole (`PLAN.md` §3)** : après **tout** `npm run db:reset`, **redémarrer le server** (`npm run start`, en tâche de fond) avant de rejouer une preuve HTTP. Les preuves se rejouent **une par une**.

## 5. Rapport (4 parties)

1. **Traçabilité** : `FCT-701`, `FCT-702`, `FCT-703`, `RG-018`, `RG-029`, `NFR-03`, `SEC-01` → `fichier:ligne` → implémentation (+ `D1`→`D14`).
2. **Commandes exécutées et résultats chiffrés** (dont le déroulé des tests de `D13`).
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** et pourquoi (attendu : bouton de conversion dans la modale d'encaissement → **`P4.1 bis`** ; remboursement **partiel** et relance WhatsApp → `P4.2` ; historique complet client → `P4.2` ; dashboard → `P4.3` ; exports → `P4.4`).

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`/`SUIVI.md`.
