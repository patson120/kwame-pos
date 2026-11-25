# Sous-lot `P4.2b` — **Relance WhatsApp 1 clic, dans la langue du client**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P4.2b` (phase 4 — Clients, dettes, dépenses & analytics)
- **Intitulé** : lien `wa.me` **pré-rempli** en 1 clic, message composé **dans la langue du client**, déclencheur **Rappel** / **Urgent**
- **Agent responsable** : `p4-client` (dépôts `src/app/(admin)/**`, `src/components/customers/**`, `src/server/customers/**`, `src/lib/customers-*.ts`)
- **Livrable CDC** : **4.5** (Relance WhatsApp 1 clic, message pré-rempli dans la langue du client)
- **Exigences exactes** : `FCT-705` `I18N-03` `CTX-04` `RG-018` `RG-029` `I18N-04` `RG-017` (le solde(relance) est le solde restant dû)
- **Pourquoi ce sous-lot existe** : `P4.2` (initial) réunissait trois livrables distincts ; `P4.2a` (remboursements) est livré, `P4.2c` (historique) reste à venir. Ce sous-lot livre la **relance** — la seconde moitié de `CTX-04` (« carnet de dettes avec plafonds + **relances WhatsApp** »).

Texte CDC (après amendement **v2.23**, déjà appliqué par l'architecte) :

- `FCT-705` : « **Relance WhatsApp 1 clic** : lien `wa.me/<tel>?text=...` avec message pré-rempli dans la langue du client. »
- `§13.2` : construction du lien (`https://wa.me/<numéro_E164_sans_plus>?text=<message_encodé>`), nombre international **sans `+` ni espaces**, préfixe `00` converti en `237`, encodage `encodeURIComponent`, langue = **`Customer.preferredLang`** (jamais la langue de l'interface), numéro valide au format camerounais `6XXXXXXXX` ou `2XXXXXXXX` ; **quatre modèles normatifs** (Rappel FR/EN, Urgent FR/EN) + **table de substitutions** ; règles de relance : « Rappel » pour `PENDING`/`PARTIAL` non échues ou échues depuis **moins de 30 jours**, « Urgent » au-delà ; **lien pré-rempli en 1 clic**, aucun texte à saisir ; dette au-dessus du seuil de 30 jours affichée en tête (déjà fait par `P4.1`, `RG-018`) ; « un lien de relance **n'est jamais envoyé automatiquement** : c'est le caissier qui l'ouvre et l'envoie ».

## 2. Amendement **CDC v2.23** — déjà appliqué par l'architecte (aucune action schéma)

- **Documentation seule** : les quatre modèles de `§13.2` sont déclarés **normatifs** (le message produit doit leur être **identique octet pour octet**, aux seules valeurs substituées près) + une **table de substitutions** (`{prenom}` = premier mot de `Customer.name` · `{montant}` = solde restant dû **sans** la devise (le `FCFA` est **dans** le modèle), séparateur de milliers **insécable** · `{dateEcheance}` = `JJ/MM/AAAA` en FR, `AAAA-MM-JJ` en EN (forme **non ambiguë**) · `{boutique}` = `ShopSettings.shopName` · `{telephone}` = `ShopSettings.shopPhone` **tel que stocké**, la phrase étant **omise** si le téléphone est **absent** ou **masqué** (repère `6XX XXX XXX` du jeu de démonstration `§14.4`)).
- **Aucun** changement de schéma : Prisma reste en **v2.14**. Aucun compteur modifié (133 exigences · 36 sous-lots · 16 `AC`).

## 3. Décisions de l'architecte (`D1` → `D16`) — **impératives**

**D1 — Où vit l'action.** Dans le **carnet `/customers`** (écran de `P4.1`), dans le **panneau des dettes** : sur chaque dette **non soldée**, une action « **Relancer par WhatsApp** » (libellé dans la langue de **session**). **Aucune nouvelle route** ; permission **`debts`** (`§16.11`).

**D2 — Le lien est composé côté serveur.** Le navigateur **ne construit jamais** l'URL : une Server Action (lecture seule) renvoie, pour une dette donnée, le **lien** et le **message** composed. Le téléphone, la devise, la date d'échéance, le nom de la boutique et le choix du modèle sont des **règles métier** : ils sont résolus **serveur**, sur des données **relues en base**.

**D3 — Deux langues sur le même écran.** Le **message** est dans la langue du **client** (`Customer.preferredLang`), les **libellés de l'interface** dans la langue de **session** (`I18N-01`). C'est une exigence explicite de `§13.2` : « Langue | `Customer.preferredLang` — **jamais** la langue de l'interface ». Un client anglophone reçoit donc un message **anglais** dans une interface française.

**D4 — Le déclencheur Rappel / Urgent.** Une dette **non soldée** (`PENDING` ou `PARTIAL`, `PENDING`/`PARTIAL`/`OVERDUE` étant calculé à la lecture) déclenche une relance. **Rappel** si elle n'est pas échue, ou échue depuis **moins de 30 jours** ; **Urgent** au-delà de **30 jours** (`RG-018`). Réutilise les règles **existantes** de `P4.1` (`computeDebtDaysLate`, `isUrgentDebt`, `DEBT_URGENT_DAYS`) : **ne réécris pas** cette logique, **réutilise-la** (`src/lib/customers-debts.ts`).

**D5 — Le montant relancé.** Le **solde restant dû sur cette dette** (`totalAmount − paidAmount`), **pas** l'encours total du client, **pas** le total des dettes. Format : **FCFA sans décimales**, séparateur de milliers = **espace insécable** (`RG-029`) ; la devise `FCFA` est **déjà** dans le modèle (§2) — le montant substitué est donc **sans** devise.

**D6 — La date d'échéance.** `JJ/MM/AAAA` en FR, `AAAA-MM-JJ` en EN (forme ISO, **non ambiguë**). Date **civile** (fuseau de la boutique), pas d'heure.

**D7 — Le prénom.** `{prenom}` = **premier mot** de `Customer.name` (le modèle ne porte **pas** de prénom). Le nom du client n'est **jamais** traduit (`I18N-04`).

**D8 — La boutique.** `{boutique}` = `ShopSettings.shopName` **tel que stocké**. `{telephone}` = `ShopSettings.shopPhone` **tel que stocké** ; si le téléphone est **absent** ou **masqué** (repère `6XX XXX XXX`), **la phrase qui le contient est omise** du message — le reste du message est inchangé (§2). Tu peux réutiliser `isMaskedShopPhone` de `src/lib/settings-phone.ts` (**lecture seule**) ou détecter le repère par toi-même.

**D9 — Un client sans téléphone valide : rien n'est rendu.** Si le téléphone du client est absent ou illisible (format camerounais invalide), **l'action n'est pas rendue** : ce qui n'est pas applicable **n'est pas rendu** (`AD-08`) — aucun bouton désactivé, aucune erreur affichée. La dette reste **visible** et **relançable par un autre canal** (téléphone direct).

**D10 — Le lien.** Exactement `https://wa.me/<237 + 9 chiffres canoniques>?text=<encodeURIComponent(message)>` : le numéro est international **sans `+`** ni espaces ; un préfixe `00` est converti en `237` ; le message est encodé en **UTF-8** (`%C3%A9` pour les accents). Le numéro de base est le format **local** canonique (`6XXXXXXXX` ou `2XXXXXXXX`) que produit déjà `normalizeCameroonPhone` (`src/lib/customers-phone.ts`, ton dépôt) : préfixe `237` + valeur canonique.

**D11 — Ouverture, jamais envoi.** Le lien s'ouvre dans WhatsApp (`target="_blank"`, `rel="noopener noreferrer"`). L'application **n'envoie rien** : « un lien de relance **n'est jamais envoyé automatiquement** : c'est le caissier qui l'ouvre et l'envoie » (`§13.2`, règle 4).

**D12 — Aucune écriture, aucune trace.** Composer une relance est une opération de **lecture** : **aucune** écriture en base, **aucune** entrée d'audit, **aucun** log du lien. Le numéro du client n'entre **jamais** dans le journal d'audit (`SEC-01`).

**D13 — Le caissier voit ce qui part.** Le message composé est affiché **en lecture seule** (aucun champ à saisir, aucune modification possible) sous l'action : le caissier sait ce que le client va lire. C'est compatible avec « aucun texte à saisir par le caissier » (il ne **saisit** rien ; il **constate**).

**D14 — i18n (`I18N-03`).** Libellés d'interface et **modèles de message** dans le namespace **`customers`** (ex. `customers.reminder.*`), **parité stricte FR/EN**. Les modèles sont des **chaînes** de traduction contenant les placeholders du CDC (`{prenom}`, `{montant}`, …) : la substitution se fait **après** la résolution de la traduction, et **seulement** sur les placeholders du CDC — une valeur contenant `{` ne doit pas être réinterprétée. Aucun nom de client, de boutique ou de produit n'est traduit (`I18N-04`).

**D15 — Ergonomie.** Cibles **≥ 48 px**, information lisible **sans la couleur** (le caractère urgent est porté par le **libellé**, pas seulement par une couleur), aucun secret dans l'URL de l'application (le lien `wa.me` est un lien **externe** : il n'est ni pushé dans le routeur, ni stocké).

**D16 — Tests.** `src/lib/__tests__/p42b-*.test.ts` :
- **domaine** : construction du lien (E.164 sans `+`, encodage UTF-8, accents en `%C3%A9`) · les **quatre** modèles (Rappel/Urgent × FR/EN) composés **à partir des modèles extraits du CDC** (`§13.2`) et comparés **octet pour octet** · le déclencheur (0 j, 7 j, 29 j → **Rappel** ; 31 j → **Urgent**) · le montant (solde restant dû, sans devise, séparateur insécable) · les dates (FR et EN) · le prénom (premier mot) · l'omission de la phrase `{telephone}` (absent / masqué / présent) · l'absence de lien pour un téléphone invalide ;
- **service** : la Server Action renvoie le lien et le message **pour la langue du client**, quelle que soit la langue de la session ; refus typé si la dette est **soldée** ou **inexistante** ; **0 écriture** en base (le nombre de lignes de la dette est inchangé après l'appel) ; **0** entrée d'audit créée ;
- **preuve HTTP opt-in** `P42B_HTTP_PROOF=1` : le panneau affiche l'action pour un client **avec** téléphone valide, et **ne l'affiche pas** pour un client **sans** téléphone valide ; le lien rendu pointe vers `https://wa.me/` et porte le message **dans la langue du client** (un client **EN** reçoit le message **anglais** dans une interface française) ; le lien du client **FR** et celui du client **EN** diffèrent.

## 4. Dépendances livrées

`P4.1` (carnet `/customers`, panneau des dettes, `Customer.preferredLang`, règles `RG-018` : `computeDebtDaysLate`, `isUrgentDebt`, `DEBT_URGENT_DAYS`, `toCameroonCivilDate`) · `P4.2a` (écrans du module clients, service de reçu côté serveur — **le modèle** du service de reçu : donnée serveur, libellés résolus **côté serveur**) · `§13.2` (modèles et règles) · `P1.3` (i18n `next-intl`) · `P1.4`/`P1.7` (rôles et permissions).

## 5. Périmètre

**Écriture autorisée** : `src/app/(admin)/**` · `src/components/customers/**` · `src/server/customers/**` · `src/lib/customers-*.ts` · `src/lib/__tests__/p42b-*.test.ts` · `locales/fr.json` et `locales/en.json` (namespace **`customers`** uniquement).

**Interdit** : `prisma/**` · `scripts/**` · `src/server/cash/**` · `src/server/sales/**` · `src/app/(pos)/**` · `src/components/pos/**` · `src/lib/pos-*.ts` · `src/components/shell/**` · `src/middleware.ts` · `src/lib/**` hors `customers-*.ts` · documents contractuels · `PLAN.md` · `SUIVI.md` · `AGENTS.md` · `vitest.config.ts` · aucune dépendance npm nouvelle.

**Import en lecture seule explicitement consenti** : `src/lib/settings-phone.ts` (`isMaskedShopPhone`). Si tu as besoin de **modifier** un fichier d'un autre dépôt : **tu t'arrêtes et tu le signales** dans ton rapport (§3).

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` · `npm run quality:todos` (**0**) · `npm run db:verify` (**137/137**) · parité i18n · preuve `P42B` (opt-in) · **non-régression, une par une** : `P42A` (5/5) · `P41` (6/6) · `P41BIS` (5/5) · `P38C` (7/7) · `P38B` (5/5) · `P38A` (9/9) · `P37` (10/10) · `P36` (12/12) · `P33` (14/14) · `P34` (8/8) · `P34b` (7/7) · `P35` (6/6) · **comparaison octet pour octet** du reçu de **vente** avec `TEMPLATE_RECU.md` (**783 octets**) et du reçu de **remboursement** avec le modèle `§13.4` du CDC.

> **Règle de protocole (`PLAN.md` §3)** : après un `npm run build`, **redémarrer le serveur** de production (`npm run start`, en tâche de fond) avant de rejouer une preuve HTTP ; après **tout** `npm run db:reset`, **redémarrer le serveur** ; les preuves se rejouent **une par une** (elles partagent la base).

## 7. Rapport (4 parties)

1. **Traçabilité** : `FCT-705` `I18N-03` `CTX-04` `RG-018` `RG-029` `I18N-04` `RG-017` → `fichier:ligne` → implémentation, + conformité `D1`→`D16` point par point (conforme / corrigé / écart).
2. **Commandes exécutées et résultats chiffrés** (dont le déroulé des tests `D16` et la comparaison octet pour octet des quatre messages avec les modèles du CDC).
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md`/`SUIVI.md`.
