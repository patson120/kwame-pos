# PLAN.md — Plan de réalisation KWAMÉ POS Super-App

> Plan d'exécution derived du CDC v2.32 (`CAHIER_DES_CHARGES.md` §16). **82 sous-lots** répartis
> sur 13 phases, chacun validé explicitement avant de passer au suivant.
> **Phase 12 prolongée le 22/12/2026** sur demande du chef de projet (« *je veux que cette modale
> pour la remise et quantité soit centrée à l'écran avec un overlay en background* ») : **2**
> sous-lots supplémentaires (`P12.3` · `P12.4`) — la modale de ligne cesse d'être un **popover
> ancré** et devient une **vraie modale centrée**.
> **La phase 9** (« Migration `next` 16.x ») est ouverte le **12/12/2026** sur mandat du chef de
> projet : **8** sous-lots supplémentaires, **17** engagés à ce jour (`P9.1` ✅ · `P9.2` ✅ · `P9.2 bis` ✅ le 18/12/2026 · `P9.3` ✅ · `P9.4` ✅ · `P9.5` ✅ · `P9.6` ✅ · `P9.7` ✅ · `P9.7 bis` ✅ · `P9.8` ✅ le 20/12/2026 · **phase 10 clôturée** : `P10.0`…`P10.6` ✅ les 21/12/2026 — **phase 9 clôturée**.
> La **phase 8** (« Fiabilisation & closure ») a été ouverte le **03/12/2026** sur mandat du
> chef de projet, après la **clôture de la gate P7** : le plan d'exécution produit étant
> **entièrement livré (43/43)**, elle traite ce qui reste **hors périmètre d'un sous-lot
> produit** — réserves de recette terrain, décision de migration de pile, fraîcheur de la
> suite de tests, audit du risque transverse, dernier écart de l'inventaire anti-fraude.
> La **phase 7** (« Durcissement métier & ergonomie de terrain ») a été ouverte le **30/11/2026**
> sur mandat du chef de projet : elle traite les anomalies **réserves** relevées en recette,
> triées par **impact d'exploitation** réel pour une boutique.
> L'avancement opérationnel est tenu dans `SUIVI.md` (propriété de l'architecte).

---

## 1. Règles de conduite

| # | Règle | Source |
| :--- | :--- | :--- |
| 1 | **Un sous-lot à la fois.** Chaque sous-lot a un agent responsable unique et une validation humaine explicite | CDC §16.1 |
| 2 | Le projet reste **buildable à chaque sous-lot** (`npm run build` sans erreur) | CDC §16.1 |
| 3 | **Zéro placeholder, zéro `// TODO`, zéro `FIXME`** dans le code livré | `NFR-05`, `AC-14` |
| 4 | Chaque exigence livrée est **traçable** : identifiant `RG-`/`FCT-`/`NFR-`/`UI-`/`I18N-`/`SEC-`/`CTX-` cité dans le rapport du sous-lot | CDC §16.1 |
| 5 | Toute divergence avec le CDC est **remontée avant implémentation** | CDC §16.1, `MASTER_PROMPT` |
| 6 | **Zéro commit** sans validation humaine du sous-lot | protocole projet |

## 2. Équipe

| Agent | Rôle | Sous-lots | dont phase 7 | Exigences |
| :--- | :--- | :---: | :---: | :---: |
| `architecte` | Orchestration, arbitrage, contrôle conformité, gates, commits | **0** (les **48** sont livrés par les agents de phase ; `P8.5` est **co-piloté**) | — | 133 (transverse) |
| `p1-socle` | Socle technique, base de données, i18n, auth, PWA, gestion des utilisateurs, permissions de rôle | **9** | `P7.4` | 32 |
| `p2-stock` | Inventaire, stock, lots FEFO, fournisseurs | **7** | `P7.1` · `P8.2` `P8.4` | 19 |
| `p3-caisse` | Terminal POS, caisse, encaissement, shifts, rapports | **17** | `P7.3` `P7.5` | 50 |
| `p4-client` | Clients, dettes, fidélité, dépenses, analytics | **9** | `P7.2` | 22 |
| `p5-offline` | Offline, synchronisation, PWA runtime, Mode ENEO | **3** | — | 10 |
| `p6-recette` | Couverture, recette, durcissement, qualité, livraison | **10** | `P8.1` `P8.3` `P8.5` · `P9.7` `P9.8` | 120 (revue) |
| **Total** | — | **82** (48 + 10 en phase 9 + 7 en phase 10 + 4 en phase 11 + 6 en phase 12 + 7 en phase 13) | **10** | **133** |

> La **propriété des répertoires** (anti-conflit d'écriture) est définie dans `AGENTS.md` §5.

## 3. Protocole de validation étape par étape

```
architecte                    sous-agent                       utilisateur
    │                                                                │
    ├─ 1. sélection du 1er sous-lot ☐ dont les dépendances sont ✅     │
    ├─ 2. délégation (task) ────────────────────────────────────────► │
    │                              implémentation + rapport 4 parties  │
    │◄──────────────────────────────────────────────────────────────┤ │
    ├─ 3. contrôles : tsc · lint · build · prisma validate · 0 TODO  │
    ├─ 4. vérification traçabilité + conformité CDC                   │
    ├─ 5. mise à jour SUIVI.md                                         │
    ├─ 6. POINT DE VALIDATION ───────────────────────────────────────►│
    │                              « Validez-vous ce sous-lot ? »      │
    │◄──────────────────────────────────────────────────────────────┤ │
    ├─ 7a. si OUI : ☐→✅ dans PLAN.md + SUIVI.md + 1 commit git       │
    └─ 7b. si NON : correction déléguée, retour à l'étape 3           │
```

- Commandes de contrôle (à exécuter par l'architecte **et** par le sous-agent) :
  `npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
  `npm run quality:todos` → **0 occurrence**.
> `npm run quality:todos` parcourt le **code livré** (`src`, `prisma`, `public`, configs
> racine) et exclut les `*.md` contractuels — qui *énoncent* la règle sans contenir de code —
> ainsi que `node_modules`, `.git`, `.next`, `.pg`, `.pgdata`, `coverage`, `.opencode`.
> Décision humaine du 18/11/2026 (voir `SUIVI.md` #10) : `AC-14` vise « le code source
> livré », le périmètre de recherche est donc restreint au code.
> **Preuves HTTP** : après **tout** `npm run db:reset`, **redémarrer le serveur** de
> production (`npm run start`) avant de rejouer une preuve — le reset recrée la base et
> invalide le *plan cache* PostgreSQL des connexions ouvertes (`SUIVI.md` #69).
- Format de commit : `feat(P3.2): <intitulé court> — <FCT-xxx>, <RG-xxx>` (jamais de `push`).
- Commandes raccourcies : `/lot` (démarrer le prochain sous-lot), `/valider` (contrôler et
  présenter le point de validation).

---

## 4. Plan par phase

### Phase 1 — Socle technique & fondations (37 exigences) · agent `p1-socle`

| ID | Intitulé | Livrables CDC | Exigences | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `P1.1` | Init Next.js 14 + TS strict + Tailwind/Shadcn/Lucide, design system claymorphic, `formatFCFA()` | 1.1, 1.3, 1.5 | `§4` `RG-029` `UI-01` `UI-03` `UI-04` `NFR-07` `NFR-05` | — | ✅ |
| `P1.2` | Schéma Prisma **v2.2** (puis **v2.3** — amendement CDC v2.4) + migration initiale + seed idempotent (§14) | 1.2 | `§12` `§14` | `P1.1` | ✅ |
| `P1.3` | i18n `next-intl` : `/locales/fr.json` + `en.json` + `LanguageSwitcher` 🇫🇷/🇬🇧 | 1.4 | `I18N-01` `I18N-02` `I18N-04` | `P1.1` | ✅ |
| `P1.4` | Auth : PIN 4-6 chiffres bcrypt + email/mot de passe Admin + session JWT + rôles + middleware + bascule ≤ 2 s | 1.6, 1.7, 1.8 | `FCT-101`…`FCT-106` `NFR-04` `SEC-05` | `P1.2` `P1.3` | ✅ |
| `P1.6` | **Gestion des utilisateurs / employés** : CRUD, rôle, désactivation, PIN, mot de passe, `AuditLog`, auto-protection du dernier `ADMIN` — **prioritaire sur `P1.5`** (demande du chef de projet, 18/11/2026) | 1.11 | `FCT-107`…`FCT-113` `SEC-01` | `P1.3` `P1.4` | ✅ |
| `P1.7` | **Permissions de rôle configurables** : catalogue de permissions, matrice rôle → permission **modifiable par l'ADMIN**, application via la session JWT + middleware, garde-fou d'auto-protection, `AuditLog`, écran `/admin/roles` — **prioritaire sur `P1.5`** (demande du chef de projet, 18/11/2026) | 1.12 | `FCT-114`…`FCT-119` `SEC-01` | `P1.4` `P1.6` | ✅ |
| `P1.5` | Shell responsive (Bottom Nav mobile + dual-panel desktop) + PWA Serwist (manifest, icônes PNG, splash) + **bouton « Changer de caissier »** (`FCT-103`) + **câblage du module d'authentification dans le layout racine** (garantie de la locale de session) + **entrée de navigation « Utilisateurs » → `/admin/users`** (`ADMIN`/`MANAGER`, `FCT-107`) | 1.9, 1.10 | `UI-07` `UI-08` `UI-09` `FCT-901` `CTX-07` `FCT-103` `I18N-01` | `P1.1` `P1.3` `P1.4` | ✅ |

**Gate P1** — ✅ **clôturée le 18/11/2026** (validée par l'utilisateur) — [x] `npm run build` sans erreur, `npm run lint` sans avertissement, `tsc --noEmit` = 0 ·
[x] `npx prisma validate` = 0 erreur ; migration appliquée ; seed rejoué 3 fois sans doublon ·
[x] Connexion PIN fonctionnelle pour les 4 utilisateurs du seed, en FR et en EN ·
[ ] Bascule FR↔EN instantanée sans rechargement · [ ] Application installable sur Android (icône + splash) ·
[x] Cibles tactiles ≥ 48 px, contrastes AA · [x] CRUD utilisateurs (création, rôle, désactivation, PIN, mot de passe) opérationnel et **tracé** dans `AuditLog` (`FCT-107`…`FCT-113`), garde-fous d'auto-protection effectifs · [x] Matrice rôle → permission **modifiable** par l'ADMIN et **appliquée** par le middleware, garde-fou d'auto-protection effectif, chaque modification **tracée** (`FCT-114`…`FCT-119`)

### Phase 2 — Inventaire, stock & prix (19 exigences) · agent `p2-stock`

| ID | Intitulé | Livrables CDC | Exigences | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `P2.1` | CRUD produit complet, badges 🟢🟡🔴, recherche / filtres / tri par rentabilité | 2.1, 2.10 | `FCT-502` `FCT-501` `RG-003` | `P1.2` | ✅ |
| `P2.2` | Pack ↔ détail, **décomposition automatique** (`PACK_BREAKDOWN`), mouvements transactionnels | 2.2, 2.3, 2.4 | `FCT-503` `RG-002` `CTX-06` `RG-001` `NFR-03` | `P2.1` | ✅ |
| `P2.3` | Lots **FEFO**, alerte **J-30** + suggestion de remise, pertes typées valorisées au prix d'achat | 2.5, 2.6 | `RG-005` `RG-006` `RG-007` `FCT-505` `FCT-504` `RG-004` `CTX-02` | `P2.2` | ✅ |
| `P2.4` | Historique des mouvements, inventaire physique (`ADJUSTMENT`), fournisseurs + bons de commande + dettes | 2.7, 2.8, 2.9 | `FCT-506` `FCT-507` `FCT-601` `FCT-602` `FCT-603` `RG-030` | `P2.3` | ✅ |

**Gate P2** — ✅ **clôturée le 24/11/2026** — [x] La vente d'un produit en rupture décompose le carton parent et la vente se poursuit
*(établi par l'**exécution** en `P3.8c` : preuve `p38c-pack-sale-proof` **3/3** — détail en rupture (stock 0), vente de **3** unités ⇒ décomposition du carton parent (**12 → 11**, `PACK_BREAKDOWN` **−1**), détail **0 → 21** (`PACK_BREAKDOWN` **+24** puis `SALE_OUT` **−3**), vente **`PAID`** `REC-…` total **1 050 FCFA**, **3** mouvements portant le **même `saleId`**, stock réconcilié et invariant « Σ lots = `currentStock` » vrai, **0** vente orpheline, **rollback intégral** si la décomposition échoue — `db:verify` **132/132** après chacune des exécutions)* ·
[x] Stock, vente et mouvement écrits dans **une seule transaction** (rollback vérifié)
*(cœur transactionnel prouvé : décomposition `P2.2`, perte `P2.3`, inventaire physique et
réception de bon `P2.4` — rollback intégral vérifié)* ·
[x] Consommation **FEFO** (lot le plus proche soldé en premier) · [x] Alerte **J-30** visible sur
`LOT-NIDO-001` · [x] Toute sortie par perte exige un motif et est valorisée au prix d'achat

### Phase 3 — Terminal POS, caisse & encaissement (50 exigences) · agent `p3-caisse`

| ID | Intitulé | Livrables CDC | Exigences | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `P3.1` | Grille produits 3D, filtres catégories, recherche instantanée, scan code-barres + douchette | 3.1, 3.2 | `FCT-302` `FCT-303` `CTX-08` `UI-05` `UI-06` | `P1.5` `P2.1` | ✅ |
| `P3.2` | Panier (ajout, incrément, quantité décimale, remise ligne, note), gestes swipe, Bottom Sheet / dual-panel | 3.3, 3.4, 3.5 | `FCT-304` `FCT-305` `FCT-306` `FCT-301` `RG-014` `UI-07` `UI-08` | `P3.1` | ✅ |
| `P3.5` | Shift + fond de caisse, Pay-In/Out, **Blind Close**, **Rapport Z**, historique shifts | 3.10→3.14 | `RG-020`…`RG-024` `FCT-201`…`FCT-205` `SEC-03` | `P3.2` | ✅ |
| `P3.3` | Prix de gros automatique + badge, retour prix détail sous PIN Manager, tickets suspendus | 3.6, 3.7 | `RG-008` `FCT-309` `CTX-09` `RG-013` `FCT-307` | `P3.2` `P3.5` `P2.2` | ✅ |
| `P3.4` | Remise ticket, **PIN Manager** superposé, `AuditLog`, annulation article/vente | 3.8, 3.9 | `RG-009` `RG-010` `FCT-308` `SEC-01` `SEC-02` `NFR-06` | `P3.3` | ✅ |
| `P3.4 bis` | **Retour au prix détail autorisé** (PIN Manager, portée `DETAIL_PRICE`) + trace — complète `RG-008` (« le caissier peut revenir au prix détail **uniquement** avec validation PIN Manager ») | 3.6 | `RG-008` `FCT-309` `SEC-01` | `P3.4` | ✅ |
| `P3.6` | Encaissement **Cash** (coupures 500→10 000, monnaie avant validation) + **MoMo/OM** + flottants séparés + bouton géant « PAYER » ouvrant la modale (`FCT-401`, CDC v2.14) | 3.15, 3.16 | `RG-011` `RG-012` `FCT-401` `FCT-402` `FCT-403` `RG-025` `CTX-05` | `P3.4` `P3.5` | ✅ |
| `P3.7` | Encaissement **Crédit** (client + plafond + échéance) + **Split Payment** | 3.17, 3.18 | `RG-015` `RG-016` `FCT-404` `FCT-405` `CTX-04` `RG-019` | `P3.6` | ✅ |
| `P3.8a` | **Validation « Cha-Ching » + transaction unique** (vente + stock + paiement + dette + fidélité) + client optionnel | 3.19, 3.21 | `FCT-406` `FCT-310` `RG-001` `RG-020` `RG-025` `RG-026` `I18N-03` `NFR-03` `SEC-01` | `P3.7` | ✅ |
| `P3.8b` | **Reçu ESC/POS 42 colonnes** (format `§13.1`) + partage **WhatsApp** en 1 clic | 3.19 | `FCT-407` `I18N-03` `RG-029` | `P3.8a` | ✅ |
| `P3.8c` | **Remboursement** d'une vente (`REFUNDED`) : PIN Manager + réintégration du stock + `AuditLog` | 3.20 | `FCT-408` `SEC-01` `SEC-02` `RG-001` `RG-019` `RG-025` | `P3.8a` | ✅ |

**Gate P3** — ✅ **clôturée le 24/11/2026** — [~] **Vente complète en moins de 30 secondes** (scan → panier → split Cash+MoMo → reçu) — **budget machine établi** : cycle serveur complet **180–225 ms** de médiane (max **275 ms**) sur catalogue de **1 000 produits** (recherche **71–88 ms** < 200 ms exigé par `NFR-01`), soit une marge de **29 725 ms** sur le seuil `AC-01` ; le **geste humain** (scan physique, saisie, terminal MoMo, impression) n'est **pas** mesurable par une machine et reste à **chronométrer en recette terrain** (`P6.1`/`P6.2`) — *réserve assumée, aucun temps humain simulé* · [x] Ticket suspendu repris à l'identique (articles, remises, client) — `P33` **14/14** · [x] Prix de gros automatique + badge visible — `P33` **14/14**, `P34b` **7/7** · [x] Remise > 10 % **refusée** sans PIN Manager et **tracée** — `P34` **8/8**, `P34b` **7/7** · [x] À la clôture le caissier **ne voit pas** le montant attendu ; Rapport Z Admin avec écart — `P35` **6/6** · [x] Écart ⇒ note explicative + alerte Admin — `P35` **6/6** · [x] Crédit au-delà du plafond **bloqué** avec message explicite — `P37` **10/10** · [x] Reçu imprimé **identique** à `TEMPLATE_RECU.md` — `P38B` **5/5** (**783 octets = 783 octets**, revérifié par l'architecte) · [x] **0 TODO / 0 placeholder** sur les fichiers de la phase — `quality:todos` **0 occurrence**

### Phase 4 — Clients, dettes, dépenses & analytics (22 exigences) · agent `p4-client`

| ID | Intitulé | Livrables CDC | Exigences | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `P4.1` | CRUD client, fidélité paramétrable, vue dettes triable 🟢🟡🔴 + jauge de plafond, > 30 j en tête | 4.1, 4.2, 4.3 | `FCT-701` `FCT-702` `FCT-703` `RG-029` `RG-018` | `P3.8` | ✅ |
| `P4.1 bis` | **Conversion des points en remise à la caisse** : bouton dans la modale d'encaissement + branchement de `redeemLoyaltyPointsInTransaction` dans la **transaction unique** de la vente + action d'audit dédiée — complète `FCT-702` (« conversion en remise **à la caisse** », non livrée en `P4.1` qui ne fournit que la règle et le service) | 4.2 | `FCT-702` `RG-001` `SEC-01` | `P4.1` `P3.8a` | ✅ |
| `P4.2a` | **Remboursements partiels de dette** : paiement échelonné, mode de paiement, till + flottants, **reçu de remboursement** (`§13.4`), audit — **complète `FCT-704`** | 4.4 | `RG-017` `FCT-704` `CTX-04` `SEC-01` `RG-025` | `P4.1` | ✅ |
| `P4.2b` | **Relance WhatsApp** 1 clic : lien `wa.me` pré-rempli, message **dans la langue du client** (`§13.2`), déclencheur Rappel / Urgent | 4.5 | `FCT-705` `I18N-03` `CTX-04` `RG-018` | `P4.1` | ✅ |
| `P4.2c` | **Historique complet par client** : achats, dettes, remboursements, points | 4.6 | `FCT-706` | `P4.2a` | ✅ |
| `P4.3` | Dépenses, dashboard Admin (CA, **marge nette réelle**, pertes par cause, seuil de rentabilité, dettes) | 4.7, 4.8 | `FCT-801` `FCT-802` `RG-026` `RG-027` `RG-028` `RG-030` | `P4.1` | ✅ |
| `P4.3 bis` | **Contre-passation d'une dépense** : annulation **append-only** d'une erreur de saisie (motif + auteur figé), dépense contre-passée **exclue** des charges / seuil / bénéfice net, écriture originale **consistante** au registre — complète `FCT-801` (« les dépenses sont des **pièces comptables** ») — **amendement CDC v2.25** (schéma Prisma v2.15) | 4.7 | `FCT-801` `SEC-01` `RG-027` `RG-028` | `P4.3` | ✅ |
| `P4.4` | Graphiques Recharts, exports CSV/PDF, consultation du journal d'audit (lecture seule) | 4.9, 4.10, 4.11 | `FCT-803` `FCT-804` `FCT-805` `SEC-04` | `P4.3` | ✅ |

**Gate P4** — ✅ **6/6** *(clôturée le 26/11/2026)* — [x] Crédit `encours + montant > creditLimit` **bloqué** avec message explicite
*(établi en `P3.7` — preuve `P37` **(c)** « refuse un crédit au-delà du plafond », **10/10**)* ·
[x] Remboursement partiel ⇒ statut `PARTIAL`, dette **absente** de la trésorerie disponible
*(établi en `P4.2a` — preuve `P42A` **(b)** : `Debt.status = PARTIAL`, solde restant dû **figé** ;
dette jamais comptée en caisse, `RG-019` — preuve `P37` **(h)**)* ·
[x] Relance WhatsApp pré-remplie, **en français** pour un client FR et **en anglais** pour un
client EN *(établi en `P4.2b` — preuve `P42B` **6/6** : lien `wa.me` **identique** à l'action
(**1 clic**), message en français pour le client FR et en anglais pour le client EN dans une
interface française, lien absent pour un client sans téléphone exploitable)* · [x] Marge nette du dashboard **identique** au calcul manuel (vente témoin :
**1 250 FCFA**) *(établi en `P4.3` — preuve `P43` **7/7** : marge brute **1 650**, remise de ticket
répartie au prorata (reliquat à la ligne la plus longue), marge nette **1 250** ; contrôle croisé
**11 500 − 10 250 = 1 250**, `AC-12`)* · [x] Seuil de rentabilité affiché et recalculé sur charges réelles
*(établi en `P4.3` — charges fixes ÷ taux de marge brute, **282 273 FCFA** sur le mois du seed ; CA nul →
seuil **indéfini** avec raison explicite ; **total des charges du mois affiché à côté** du seuil pour que le
gérant ne surestime pas son point mort)* · [x] Journal d'audit consultable et **non modifiable / non supprimable**
*(établi en `P4.4` — preuve `P44` **6/6** : `/admin/audit` **200** en ADMIN/MANAGER et **403** sans
`management` ; les **3** filtres (utilisateur / action / période) **restringent** réellement la liste ;
**0** écriture et **0** `update`/`delete` sur `AuditLog` ; export CSV conforme aux filtres actifs ;
**rapport hebdomadaire des anomalies** (`SEC-04`) : écarts de caisse, annulations par caissier,
remises excessives)*

### Phase 5 — Offline, PWA & synchronisation (10 exigences) · agent `p5-offline`

| ID | Intitulé | Livrables CDC | Exigences | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `P5.1` | BDD locale Dexie.js (catalogue, clients, ventes), persistance immédiate, caisse complète hors-ligne | 5.1, 5.6 | `FCT-902` `NFR-02` `CTX-03` | `P3.8` | ✅ |
| `P5.2` | File de synchronisation horodatée + résolution de conflit « dernier horodatage gagne » | 5.2, 5.3 | `FCT-903` | `P5.1` | ✅ |
| `P5.3` | Indicateur réseau permanent 🌐/⚠️ + **Mode ENEO Outage** OLED en 1 clic | 5.4, 5.5 | `FCT-904` `FCT-905` `UI-09` `CTX-01` | `P5.2` | ✅ |

**Gate P5** — ✅ **4/5 pleinement prouvés** (le 5ᵉ en réserve terrain) — [x] **5 ventes complètes**
hors-ligne synchronisées **sans perte** *(établi en `P5.2` — preuve `P52` **6/6** : `pushed = 5`,
`synced = 5`, `partial = 0`, `conflicts = 0` ; **+5** ventes serveur, **+5** `SaleItem`, **+5**
`PaymentDetail` ; **total serveur = total hors-ligne** pour chacune ; **idempotence** prouvée :
seconde poussée = **+0** vente, les ventes d'origine **inchangées**)* · [x] Conflit de stock tranché
par « dernier horodatage gagne » *(établi en `P5.2` — la **dernière écriture de stock** du produit est
comparée à l'instant de la vente hors-ligne ; **postérieur ⇒ ligne refusée** ; comparaison faite
**avant** toute écriture ; exception documentée : un mouvement produit par la synchronisation d'un
fait **antérieur** n'est pas un conflit, sans quoi la poussée chronologique serait contradictoire)* ·
[x] Indicateur réseau reflète l'état réel et le nombre de ventes en attente *(établi en `P5.3` —
indicateur **permanent** dans l'en-tête : 🌐 « En ligne » / ⚠️ « Hors-ligne — N ventes en attente »,
`N` **exact*, pluriel exact, compteur **inconnu** tant qu'il n'est pas lu — jamais de « 0 » ni
d'`undefined`)* · [x] Mode ENEO Outage atteint en **1 clic**, OLED noir lisible *(établi en `P5.3` —
bascule de la classe `dark` existante, **1 clic** prouvé de bout en bout ; **14/14** paires de
contrastes OLED mesurées **AA/AAA** ; préférence persistée et appliquée **avant** l'hydratation par un
script inline **robuste** — aucun **flash** clair au rechargement)* · [ ] Application toujours
installable et **lançable hors-ligne** *(installabilité ✅ en `P1.5` ; le **lancement hors-ligne**
— repli du Service Worker sur le shell `/pos` mis en cache après une visite en ligne — est un
comportement **du navigateur**, non observable par une requête HTTP, et l'outillage du projet ne
comporte **aucun navigateur piloté** : **réserve assumée**, renvoyée à la **recette terrain** `P6.1`/
`P6.2` sur un poste réel — ouvrir `/pos` en ligne, couper le réseau, recharger)*

### Phase 6 — Recette, durcissement & livraison (120 exigences revues) · agent `p6-recette`

| ID | Intitulé | Livrables CDC | Exigences | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `P6.1` | Revue de couverture des **133 exigences** + recette des **16 critères** `AC-01`→`AC-16` | 6.1, 6.2 | `§16.9` + 16 `AC-xx` | `P4.4` `P5.3` | ✅ |
| `P6.2` | Durcissement anti-fraude, **performance mesurée**, accessibilité tactile | 6.3, 6.4, 6.5 | `SEC-01`…`SEC-05` `NFR-06` `NFR-01` `CTX-08` `NFR-07` `UI-07` | `P6.1` | ✅ |
| `P6.2 bis` | **Écran `/debts`** — route contractuelle **sans page** (`GET /debts` → **404**) : création de `src/app/(admin)/debts/page.tsx` rendant la vue dettes (liste triable 🟢🟡🔴 + jauge de plafond) en réutilisant le composant de dettes existant — **corrige `AN-P6.2-3`** (`FCT-105` `FCT-703` `UI-07` `SEC-04`) — **agent `p4-client`** (dépôt phase 4 : `src/app/(admin)/**` + `src/server/customers/**`) | 4.3, 1.6 | `FCT-105` `FCT-703` `UI-07` | `P6.2` | ✅ |
| `P6.3` | Contrôle qualité : **0 TODO/FIXME/placeholder**, `tsc`/lint/build au vert | 6.6, 6.7 | `NFR-05` `AC-14` | `P6.2` | ✅ |
| `P6.4` | Documentation (guide caissier FR/EN, guide admin, README) + dossier de sign-off | 6.8, 6.9 | `§3.1` `CRITERES_ACCEPTATION.md` §5 | `P6.3` | ✅ |

**Gate P6** — [~] Les **5** sous-lots de la phase 6 sont **livrés et validés** ; les **16** `AC-01`→`AC-16` sont **recettés** dans `CRITERES_ACCEPTATION.md` — **14 ✅ / 2 ⚠️ / 0 ❌** · [x] Journal de recette sans anomalie bloquante (`❌`) — `docs/RECETTE.md` · [x] Recherche automatisée : **0**
occurrence de `TODO`, `FIXME`, `placeholder` · [x] TypeScript strict compile, lint sans
avertissement, build réussi · [x] Performances **mesurées** conformes à `NFR-01` (recherche **70,2 ms** < 200 ms ; cycle serveur **188,7 ms** de médiane ; **60 FPS** sur smartphone réel en réserve terrain) ·
[x] **Durcissement anti-fraude** (`P6.2` ✅) : **3** garde-fous automatisés (`quality:security`, `quality:a11y`, `quality:coverage`) — **0 anomalie** ; **41** actions sensibles inventoriées (**38 ✅ / 3 ⚠️ / 0 ❌**), **49** sites d'écriture d'audit **tous** en transaction, journal **append-only** ; **283** cibles tactiles, **0** sous 48 px, **22/22** couples ≥ AA · [x] **1 défaut produit détecté et routé** (`AN-P6.2-3` : route `/debts` contractuelle **sans page** → **404**) → **`P6.2 bis`** ✅ **livré** : la page `/debts` existe (`GET /debts` → **200**, mesuré en exécution) et rend la vue dettes `FCT-703` — liste triable 🟢🟡🔴 + **jauge du plafond consommé** ·
[ ] Sign-off signé (Développeur / Recetteur / Administrateur) — `CRITERES_ACCEPTATION.md` §5 · **2 réserves de recette terrain** : `AC-01` (geste humain d'une vente complète) et `AC-13` (installation PWA + lancement hors-ligne sur poste Android réel)

---

### Phase 7 — Durcissement métier & ergonomie de terrain (réserves de recette) · à partir de `p2-stock`

> **Ouverte le 30/11/2026 sur mandat du chef de projet** (« fais les modifications nécessaires
> en tant qu'expert du domaine »). Cette phase ne crée **aucune fonctionnalité nouvelle** : elle
> ferme les **réserves** relevées en recette (`docs/RECETTE.md` § 4) et les **amendements CDC**
> qu'elles impliquent. **Tri métier** : ne sont retenues que les corrections dont l'absence
> coûte réellement de l'argent ou du temps en boutique.

| ID | Intitulé | Anomalie levée | Agent | Exigences | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `P7.1` | **Traçabilité des réceptions de stock** : la réception de lot (hors bon de commande) augmente le stock **sans** laisser de trace dans `AuditLog` — c'est le seul chemin d'**entrée de valeur** non tracé, et le vecteur classique du « stock fantôme ». Trace `STOCK_IN` écrite **dans la même transaction** que le mouvement, détails en **liste blanche**, réception **consultable** dans `/admin/audit` — **amendement CDC v2.28** (`SEC-01` complété, `FCT-505` complété) | `AN-P6.2-1` | `p2-stock` | `SEC-01` `FCT-505` `FCT-504` `RG-004` `NFR-03` | `P6.3` | ✅ |
| `P7.2` | **Encaissement d'un remboursement de dette depuis `/debts`** : l'écran du carnet de dettes est en **lecture** — enregistrer un remboursement impose de rejoindre `/customers`, ce qui casse le geste du gérant. Découpage du module d'actions (`"use server"` dédié), import **direct** dans la page `/debts`, durcissement des preuves `P41`/`P42A`, mise à jour de l'inventaire anti-fraude | `AN-P6.2BIS-1` | `p4-client` | `FCT-703` `FCT-704` `RG-017` `SEC-01` | `P6.2 bis` | ✅ |
| `P7.3` | **Ergonomie tactile** : **3** cibles ont une hauteur garantie à 48 px mais une **largeur non garantie** (pastilles de catégorie, dénominations rapides) — gant, doigt gras, soleil : la largeur doit être garantie comme la hauteur | `AN-P6.2-8` | `p3-caisse` | `NFR-07` `UI-07` | `P6.2` | ✅ |
| `P7.4` | **Propreté de l'inventaire anti-fraude** : `downloadOfflineCatalogAction` est classée « en écriture » à cause d'un `upsert` **technique** et idempotent des paramètres de boutique — un faux positif dans le rapport de sécurité ; l'`upsert` est isolé | `AN-P6.2-2` | `p1-socle` | `SEC-01` `SEC-04` | `P6.2` | ✅ |
| `P7.5` | **Durcissement de la surface d'attaque locale** : `serverActions.bodySizeLimit` borné (**256 Kio**) + restriction de méthode (**405** JSON sur les verbes non implémentés, **413** sur un corps trop volumineux) — le POS tourne sur le **réseau local** de la boutique : un appareil malveillant du réseau doit trouver une surface minimale — *libellé rectifié : la route `/api/pos/**` **n'existe pas** (le POS écrit par Server Actions en `POST`) ; la restriction est appliquée **là où elle a un sens**, sur **toutes** les routes* | `AN-P6.2` (risque résiduel `next@14.2.35`) | `p3-caisse` | `SEC-01` `NFR-01` | `P6.3` | ✅ |

**Gate P7** — ✅ **5/5** — [x] Toute **entrée de stock** est **tracée** et **consultable** dans `/admin/audit`
(*`P7.1` — action `STOCK_IN` écrite **dans la transaction** du mouvement `PURCHASE_IN`, détail en **liste
blanche** de 12 champs ; preuve HTTP **5/5** — unicité · consultation dans `/admin/audit` (filtre **dérivé des
données**) · **atomicité** (réception refusée ⇒ **ni** mouvement **ni** trace) · sortie **non** tracée ·
bon de commande **sans doublon** ; dents prouvées par **2 mutations contrôlées*) · [x] Un remboursement de dette est **encaissable depuis `/debts`**, sans
quitter l'écran (*`P7.2` — preuve HTTP **6/6** : bouton par dette non soldée · encaissement **depuis `/debts`**
(dette `PARTIAL`, solde **figé**, reçu `§13.4`) · **atomicité** (2 refus ⇒ **ni** paiement **ni** mouvement **ni**
trace) · **permission** `debts` inchangée (403 + refus service) · **non-régression** ; la **cause racine** —
module `"use server"` **dédié** + injection **serveur**, donc **0** chunk client ne porte le manifeste — est
**supprimée* ) · [x] **0** cible tactile dont la largeur n'est pas
garantie (*`P7.3` — les **3** cibles corrigées : `min-w-touch` sur les **2** pastilles de catégorie, `min-w-0`
retirée des coupures rapides ; **280** conformes (était **277**), **0** réserve (était **3**) ; le garde-fou
`quality:a11y` traite désormais une largeur non garantie comme une **anomalie bloquante* ) · [x] **0** faux positif dans l'inventaire anti-fraude (*`P7.4` — la lecture des paramètres **n'écrit plus** : l'`upsert` technique a été **supprimé** de la lecture, la création revient au chemin qui écrit, déjà tracé ; l'action de téléchargement du catalogue repasse de « en écriture » à « **lecture seule** » : **38** écritures / **21** lectures (contre 39/20) ; inventaire **40 ✅ · 1 ⚠️ · 0 ❌***) · [x] Surface
d'attaque locale **bornée** et **documentée** (*`P7.5` — **deux bornes complémentaires** : **traitement**
`256 Kio` (`experimental.serverActions.bodySizeLimit`) et **réception** `1 Mio` (middleware, sur l'en-tête
`Content-Length`, donc **avant** chargement) · valeur **calée sur le volume réel** : pire cas légitime mesuré
**43 814 o** ⇒ marge **5,98×** · **refus de méthode** `405` JSON + en-tête `Allow` (**indépendant** de la
session et de la permission) · `/api/auth/**` désormais **borné** (il est le point d'entrée non authentifié) ·
preuve **17/17** (10/10 HTTP + 7/7 statique) · **ce qui reste non couvert** consigné tel quel : le transfert
par morceaux et le statut `500` du framework*) · [x] **0** régression : suite complète
(**1 397** tests, **0** échec), **7** garde-fous à **0**, `db:verify` **137/137** · [x] **1 397/1 397** tests et
les **40** fichiers de preuve rejoués (**14** non-régressions vertes une par une)

> **Non retenus en phase 7** (décision de l'architecte, motivée) : **migration `next` 16.4.6**
> (sortie de la pile imposée par le CDC § 4 : React 19, rupture `next-intl`/`next-auth`/Serwist —
> **à planifier après** le sign-off, avec revalidation complète) · **`AN-P6.2-5`** (marge de la
> recherche HTTP : seuil **tenu**, et le **code-barres** — le geste réel du caissier — est en
> O(1) à ~1,4 ms) · **`AN-P6.2-9`** (liens en ligne : hors périmètre du garde-fou d'accessibilité) ·
> **`AN-05`** (langue non portée par l'URL : `I18N-01`…`I18N-04` sont satisfaits, et la langue suit
> le caissier connecté) · **tranchement de la licence** (décision du maître d'ouvrage).

---

### Phase 8 — Fiabilisation & closure (43 sous-lots livrés) · à partir de `p6-recette`

> **Ouverte le 03/12/2026 sur mandat du chef de projet** (« reprends les activités avec toute
> ton équipe »), après la **clôture de la gate P7** (**5/5**). Le plan d'exécution étant
> **entièrement livré et validé (43/43)**, cette phase ne crée **aucune fonctionnalité** :
> elle traite ce qui reste **hors du périmètre d'un sous-lot produit** — les **réserves de
> recette terrain**, la **décision de migration de pile**, la **fraîcheur de la suite de
> tests**, l'**audit du risque transverse** et le **dernier écart ouvert** de l'inventaire
> anti-fraude.

| ID | Intitulé | Réserve / écart traité | Agent | Exigences | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| `P8.1` | **Protocole de recette terrain** des **2** réserves (`AC-01` geste humain d'une vente complète · `AC-13` installation PWA + lancement hors-ligne sur Android réel) : grille **exécutable** sur poste réel (préalables, pas-à-pas, chronométrage, captures attendues, section de saisie), **dossier de sign-off** remis **prêt à signer** (valeurs du jour, bloc de signature inchangé) — `docs/RECETTE_TERRAIN.md` (**créé**) · `docs/SIGNOFF.md` § 3.5 + § 3.5.1 · `docs/RECETTE.md` § 4.7 | `AC-01` `AC-13` | `p6-recette` | `AC-01` `AC-13` `FCT-901` `FCT-905` `NFR-01` `UI-09` `CTX-01` | `P7.5` | ✅ |
| `P8.2` | **Ancrage temporel des preuves** : la preuve `batch-scenario-proof.test.ts` asserte `daysRemaining === 30` alors que le **seed est relatif** (`inDays(30)`) ⇒ la suite devient **rouge par vieillissement**, pas par défaut produit. Assertions rendues **indépendantes du jour** (ancrage sur la **date de péremption stockée**) + **balayage** de tout le dépôt pour les autres assertions datées | fraîcheur de la suite | `p2-stock` | `RG-005` `NFR-05` `AC-14` | `P7.5` | ✅ |
| `P8.3` | **Audit du manifeste d'actions partagé** : **34** composants clients importent un module `"use server"` (risque mesuré en `P7.2`, `E6`) — **mesure** du risque réel (fragments client concernés, surface exposed, routes à risque), **ordre de priorité**, et **décision argumentée** : refactor justifié, ou **clôture du sujet** | `E6` (différé en `P7.2`) | `p6-recette` | `SEC-01` `SEC-04` `NFR-05` | `P7.5` | ✅ |
| `P8.4` | **Traçabilité de la décomposition de carton** (`STOCK_PACK_BREAKDOWN`) — dernier **⚠️** de l'inventaire anti-fraude : le mouvement de stock existe, la **trace d'audit** non — **amendement CDC v2.29** (documentation seule, symétrique de `P7.1`) | `AN-P6.2-1b` | `p2-stock` | `SEC-01` `FCT-503` `RG-002` `RG-001` `NFR-03` | `P8.2` | ✅ |
| `P8.5` | **Dossier de décision « migration `next` 16.x »** : ce qui casse (React 19 · `next-intl` · `next-auth` · Serwist), coût de la revalidation (**43** sous-lots de preuve), calendrier, arbitrage **`16.4.6` vs `16.5.0`** — **décision du chef de projet**, **aucune** migration exécutée | `Q-03` (risque `next@14.2.35`) | **architecte** + `p6-recette` | `SEC-01` `NFR-01` | `P8.3` | ✅ |

**Gate P8** — ✅ **5/5** — [x] Les **2** réserves de recette terrain sont **exécutables** par un tiers, sur un poste réel
(*`P8.1` — `docs/RECETTE_TERRAIN.md` (**347** lignes) : **10** préalables (chacun avec « où c'est vérifié »),
grille de chronométrage **6 lignes** (seuil **30 s bloquant**, médiane de **3**), grille de saisie **vide**,
captures attendues, **démarche de contournement** si le navigateur refuse l'installation, et **§ 7** qui
énonce ce que le protocole **ne peut pas** décider (`NFR-01` 60 FPS · `NFR-02` 5 ventes) ; dossier de sign-off
**§ 3.5** + **§ 3.5.1** (**9** préalables vérifiés), **bloc de signature intact** ; **aucun** verdict modifié*) ·
[ ] Le dossier de sign-off est **prêt à signer** (valeurs du jour, aucun verdict modifié) — **la signature
humaine** reste à faire (le § 7 est **prêt**, il n'est **pas** coché) · [x] La suite de tests ne peut plus devenir rouge
**par vieillissement** (*`P8.2` — la preuve `P23` est **ancrée sur les données** (ancre = `createdAt` des lots
du seed, **la même ancre que `npm run db:verify`**) ; **4** exécutions à horloge décalée (today, +1 j, +45 j,
+400 j) **4 vertes** ; la neutralisation de l'ancrage rend la preuve **rouge** (dente) ; **8** mutations
contrôlées des garde-fous (`R1`→`R6`, `G1`→`G5`) ; **balayage** de **142** fichiers de test → **1** cassé
(corrigé), **8** relisant le seed (sains), **1** sain par construction ; **aucun** code de production touché*) ·
[x] Le risque du manifeste d'actions partagé est **mesuré** et **tranché** (*`P8.3` — **issue B : clôture** —
le chiffre « **34** » du dossier est **exact** (**22** modules `"use server"` atteints, **36** couples,
**55** actions exposées, **50 sûr** · **5 hors modèle** · **0 à durcir**) ; les **37** actions exposées qui
écrivent revalident toutes la permission avant l'écriture ; preuve d'exécution **différentielle** **6/6** ;
la clôture est **adossée à un garde-fou câblé** — `quality:actions`, **8ᵉ** garde-fou de `quality:all`,
**sortie 1** dès qu'une action exposée cesse de re-vérifier (mutation reproduite par l'architecte) ; **aucun
refactor** justifié — l'exposition est une **surface d'appel**, pas une **surface d'accès***) ·
[x] L'inventaire anti-fraude est à **41 ✅ · 0 ⚠️ · 0 ❌** (*`P8.4` — la **décomposition de carton** est désormais
**tracée** : action **`STOCK_PACK_BREAKDOWN`**, **une** trace par **opération** (`packCount` = N), écrite
**dans la transaction** de l'appelant — action **manuelle** *et* décomposition **déclenchée par une
vente** (trace portant le `saleId`) — détail en **liste blanche** de **16** champs ; preuve `P84`
**6/6** (liste blanche · consultation `/admin/audit` · **atomicité** · vente liée · non-régression ·
restauration) ; **amendement CDC v2.29 ratifié** — `SEC-01` complété, `FCT-503`/`RG-002` complétés,
**aucun** changement de schéma, **aucune** exigence nouvelle*) · [x] Le dossier de décision `next` est
**remis** au chef de projet (*`P8.5` — `docs/MIGRATION_NEXT_16.md` (**680** lignes) : **état des lieux**
sourcé (12/12/2026) **et** mesuré, **coût de revalidation** mesuré (**1 671** tests · **192** fichiers
de preuve · campagne **10 min 06 s**), **arbitrage** `16.4.6` vs `16.5.0` (**même** gain de sécurité,
**gain de sécurité nul** pour `16.5.0` et coût de régression non nul) ; **décision du chef de projet :
issue (B) — migration planifiée, cible `next@16.4.6`** ; **aucune** migration exécutée*) · [x] **0**
régression : suite complète (**1 423 / 0 échec**), **8** garde-fous à **0**, `db:verify` **137/137** —
*vérifié le 12/12/2026*

> **Décision du chef de projet (12/12/2026)** : **migration planifiée** vers **`next@16.4.6`**
> (release de correctifs — **gain de sécurité identique** à `16.5.0`, **coût de régression nul**).
> ➜ La **phase 9** (« Migration `next` 16.x ») est ouverte **sur ce mandat** : elle est décrite au § 4.1
> et **chaque sous-lot sera validé explicitement**, comme les 48 précédents. **Aucune** dépendance n'est
> montée tant que le plan n'est pas validé.

> **Engagement de toute l'équipe** : `p2-stock` (`P8.2`, `P8.4`) · `p6-recette` (`P8.1`, `P8.3`, `P8.5`) ·
> `p1-socle`, `p3-caisse`, `p4-client`, `p5-offline` — mobilisés **par `P8.3`** : si l'audit conclut que
> le refactor « use server » est justifié, il se découpe **un sous-lot par dépôt** (les **34**
> composants sont répartis entre eux) ; sinon l'audit **clôt le sujet** et leur contribution est
> consignée « aucune action requise ». **Aucun sous-lot artificiel n'est créé.**

---

### Phase 9 — Migration `next` 16.x · ouverte le 12/12/2026 sur mandat du chef de projet

> **Ouverte le 12/12/2026** sur décision du chef de projet : « *je choisis la migration planifiée vers
> une version plus stable de `next`* ». **Cible gelée : `next@16.4.6`** (release de correctifs —
> **même** gain de sécurité que `16.5.0`, coût de régression **nul** ; `16.5.1` est le `latest` npm mais
> sort de la cible). **Dossier de décision : `docs/MIGRATION_NEXT_16.md`** (**680** lignes, `P8.5`).
>
> **Deux principes non négociables**, hérités du dossier et des preuves :
> ① **la pile du CDC § 4 change** ⇒ la phase commence par un **amendement CDC ratifié** (`v2.30`) —
> aucune montée de dépendance **avant** cette ratification ; ② **la base de comparaison ne doit pas
> disparaître** ⇒ les **2** réserves de terrain (`AC-01`, `AC-13`) sont **relevées sur la pile
> actuelle** *avant* la bascule, et **relevées** sur la nouvelle pile — sans quoi la revalidation
> n'aurait **aucune** base de comparaison.
>
> **Aucun** sous-lot n'est engagé sans validation humaine explicite, comme les **48** précédents.

| ID | Intitulé | Agent | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- |
| `P9.1` | **Cadrage d'exécution et gel des invariants** : relevé **exhaustif** des points de contact (les **14** pages à paramètres asynchrones, les **4** appels `cookies()`/`headers()`, l'option de config supprimée, les **12** citations `node_modules/next` **du code** — le décompte « **19** » du dossier du 12/12/2026 incluait **7** chemins de paquets de `package-lock.json`, les **8** `<Context.Provider>`, les **9** `forwardRef`, les **3** `startTransition`), **arbitrage `webpack` vs `Turbopack`** (décision : **garder webpack** — `next build --webpack` ; le pipeline PWA `injectManifest` est **au build** et Turbopack le déplacerait en route handler, ce qui casserait **2** fichiers de preuve et rouvrirait `AC-13`), **arbitrage `middleware` → `proxy`** (décision : **later** — `next@16` déprécie sans supprimer et prescrit de conserver `middleware` pour rester en runtime `edge` ; la contrainte d'imports de `SEC-01`/`SEC-05` est préservée), **gel des invariants** de recette (les **8** garde-fous, `db:verify` **137/137**, les **42** entrées de campagne + **4** décalages d'horloge = **46** itérations, toutes vertes) et **projet** de l'amendement CDC `v2.30` (**non appliqué** — ratification en `P9.2`) · **livrables** : `docs/MIGRATION_CADRAGE.md` (**937** l.) · `scripts/replay-proofs.sh` (**590** l., runner versionné de la campagne) | `p1-socle` | `P8.5` ✅ | ✅ |
| `P9.2` | **Amendement CDC v2.30** — la **pile imposée** (§ 4) passe à `next@16.4.6` + **React 19** ; conséquences normatives documentées (**4 règles** : API de requête asynchrone · `middleware` **conservé** / `proxy` **écarté** · dépréciations React 19 · Serwist : pipeline **inchangé**). **Documentation seule** — **aucun** changement de schéma, **aucune** exigence nouvelle, **aucun** compteur modifié (**133** · **16** `AC`) — projet **remis** par `P9.1` (`.opencode/p91-cdc-v230-draft.md`, **5 hunks**) — **vérifié exhaustivement** par `p6-recette` (`.opencode/p92-amendment-hunks.md`, **16 hunks**) puis **appliqué et ratifié** — **ratifié par l'utilisateur** | **architecte** | `P9.1` ✅ | ✅ |
| `P9.2 bis` | **Corrections des anomalies préexistantes du CDC** (`Q-8`) : doublon `AC-15` · « 14 critères » (×2) · « 120 exigences » · « phase 1 = 37 » · Prisma `v2.2` / `v2.5` au sommaire · feuille de route « PHASES 1 → 6 » · phases **7 → 9** absentes du § 16 · désordre de numérotation (`16.11` avant `16.9`, `16.10` vacant) · doublon `14.4` (matrice / fournisseurs) · version de fichier fausse dans l'annexe · en-tête de l'historique · **4** lignes vides dans l'historique — **documentation seule**, **aucune** exigence nouvelle, **aucun** compteur modifié, **0** renvoi cassé — vérifié par `p6-recette` (`.opencode/p92bis-amendment-hunks.md`, **1 418** l., **31** hunks) puis appliqué par l'architecte (CDC **`v2.31`**) | — | `p6-recette` (vérification + passe `docs/**`) + **architecte** (application) | `P9.2` ✅ | ✅ |
| `P9.3` | **Montée de dépendance** : `next@16.4.6` · `react@19.x` · `react-dom@19.x` · peers (`next-intl` · `next-auth` · `@serwist/next`) — **aucun** changement de code applicatif ; le build est **attendu en échec** : c'est l'**état de départ documenté** (baseline de la migration) | `p1-socle` | `P9.2` | ✅ |
| `P9.4` | **Migration Next 16 — couche requête** : `params`/`searchParams` asynchrones (**14** pages) · `cookies()`/`headers()` asynchrones (**4** appels + **3** appelants) · option de config supprimée (`next.config.mjs:263-265`) · `middleware` **conservé** (arbitrage B de `P9.1` : runtime `edge`, contrainte d'imports préservée) · re-mesure des **12** citations `node_modules/next` **du code** + des **22** mentions de `14.2.35` · **5** mocks de `next/headers` alignés | `p1-socle` (+ les agents des écrans concernés) | `P9.3` | ✅ |
| `P9.5` | **Migration React 19** : **re-mesure explicite** du comportement de `startTransition(async …)` (**3** emplacements — seule **sémantique** qui change : `isPending` reste vrai plus longtemps) · `forwardRef` (**9** fichiers / **19** sites) et `<Context.Provider>` (**7** éléments / **10** occurrences) **consignés comme dette** (supportés en React 19, à traiter hors fenêtre de migration) · action de formulaire native (**1**) vérifiée · **aucun** changement de comportement métier | selon les dépôts | `P9.4` | ✅ |
| `P9.6` | **PWA / Serwist** : maintien du pipeline `injectManifest` **au build** (**webpack**, via le drapeau explicite `next build --webpack` — arbitrage A de `P9.1`) · re-contrôle des **12** garde-fous Service Worker (precache borné au shell · `NetworkFirst` + repli `/pos` · `NetworkOnly` sur les écritures · cache versionné par `buildId`) · icônes PNG / manifest Android OLED · **réserve maintenue** : installation + lancement hors-ligne sur poste Android réel (`AC-13`) | `p5-offline` | `P9.5` | ✅ |
| `P9.7` | **Revalidation complète** : les **8** garde-fous · `npm test` (**1 671** tests · **1 423** verts / **248** ignorés) · campagne **complète** via le runner versionné (`scripts/replay-proofs.sh`) : **42** entrées `*_PROOF` + **4** décalages d'horloge = **46** itérations (**9 min 49 s** mesurées) · `db:verify` **137/137** après **chacune** · **base de comparaison** : re-contrôle des **2** réserves de terrain (`AC-01` geste humain · `AC-13` poste Android) — **relevé par le gérant**, **jamais** simulé | `p6-recette` (+ `architecte` pour la campagne) | `P9.4` `P9.5` `P9.6` | ✅ |
| `P9.7 bis` | **Alignement des 3 sondes de preuve** devenues obsolètes par la migration (`P51` (c) · `P52` (a) · `P72` (a)) : chunk de page désormais référencé par la **charge utile RSC** (et non par un attribut `src`) · manifeste des références serveur devenu **global** (table `workers`) — **sondes alignées sur la pile livrée**, **0** assertion affaiblie (`git diff -U0` → **0** ligne `expect(` modifiée), **preuve de discrimination** (mutation du manifeste → assertion rouge → restauration à l'octet près) | — | `p1-socle` | `P9.7` | ✅ |
| `P9.8` | **Documentation, levée du risque résiduel et re-sign-off** : le risque `next@14.2.35` est **levé** (les **2** vulnérabilités runtime) · amendement `v2.30` ratifié et appliqué · dossier de sign-off **repris** avec les valeurs du jour · **bloc de signature § 7 laissé INTACT** (la signature reste **humaine**) | `p6-recette` + **architecte** | `P9.7` | ✅ |
| `P9.8 bis` | **Décision de la base de comparaison des 2 réserves de terrain** (`AC-01` · `AC-13`) — **option A** : le relevé se fait sur la **pile livrée** (`next@16.4.6`), l'option B (campagne terrain sur l'ancienne pile) **écartée** ; fondement **chiffré** : `AC-13` ouverte **depuis `P9.1`/`P6.1`** faute de poste Android instrumenté (donc **aucun** « avant » possible, même en option B) · le volet **machine** de `AC-01` est **gelé et re-mesuré** (cycle serveur **132,3 → 247,8 ms**, marge `AC-01` **29 705,4 → 29 445,3 ms**) · le volet **humain** est **indépendant** de la version du framework · ⚠️ **point de vigilance** : cycle serveur **+87 %** — très en deçà des seuils, mais **à surveiller** sur un poste plus modeste · **les 2 réserves restent EN RÉSERVE** (la décision porte sur la **méthode**, pas sur un verdict) · **documentation seule** (`p6-recette`) | — | `p6-recette` (documentation) + **architecte** (décision) | `P9.8` ✅ | ✅ |

**Gate P9** — ✅ **8/9 lots livrés et validés** — [x] `tsc` **0** · `lint` **0** · build **OK** ·
`prisma validate` **valide** · [x] `npm test` **1 671 / 0 échec** · les **8** garde-fous à **0** ·
`db:verify` **137/137** · [x] campagne **46/46** verte (`scripts/replay-proofs.sh`, `db:verify`
**137/137** après **chaque** itération — **11 min 17 s**, rejouée par l'architecte) · [x] **0**
régression de fonctionnalité (les **133** exigences et les **16** `AC` **inchangés**) · [x]
`public/sw.js` **présent** après build (pipeline `injectManifest` au build, webpack — **43 004 o**) ·
[ ] `AC-01` et `AC-13` **relevées sur la pile livrée** — **humain** (méthode de relevé **décidée : option A**, 20/12/2026 — voir `P9.8 bis` ; la **levée** reste une décision humaine) ·
[ ] **sign-off re-signé** — **humain** (bloc § 7 **intact**, non coché)

> **Ce que la phase 9 ne fait pas** : elle ne crée **aucune fonctionnalité** — elle change la pile et
> **revalide** ce qui existe. Toute **nouvelle** exigence discovered par la migration serait
> **remontée** et traitée **comme un écart**, jamais absorbée dans la migration.

---

### Phase 10 — Modernisation de l'interface (« plus moderne et attrayant ») · ouverte le 20/12/2026

> **Ouverte le 20/12/2026** sur le reproche du chef de projet : « *les designs des interfaces
> n'ont pas été rendus plus moderne et attrayant* ». Reproche **fondé** (constat de l'architecte
> puis audit chiffré de `p6-recette` : `docs/DESIGN_AUDIT.md`, **928** lignes) : le design system
> livré reposait sur un langage **neumorphique daté** — **6** ombres à double diffusion avec
> **liseré blanc interne**, **3** niveaux de surface seulement (la séparation se faisait **par
> l'ombre**), **aucune** échelle typographique, **171** occurrences de **2** rayons, **33** états
> interactionnels dispersionnés et **un seul** `focus-visible`, et **aucun** des **5** patterns
> d'interface attendus d'une caisse (« de classe mondiale ») — tuile KPI, squelette, état vide
> illustré, toast, en-tête collant.
>
> **Principe directeur — moderniser le mécanisme sans dissoudre l'identité** : l'identité
> **claymorphic 3D** (`UI-01`, `UI-02`) et la **palette de marque** (`UI-03`) sont **conservées
> à l'identique** ; c'est le **mécanisme** qui change (plan de surfaces, élévation en **accent**,
> échelle typographique, rayons par rôle, états systématiques, mouvement borné, **2** densités,
> **5** patterns créés). **Direction retenue : `A` — surfaces hiérarchisées** (décision de
> l'architecte, **20/12/2026**, sur mandat du chef de projet : « *fais le meilleur choix pour
> le projet* ») · **amendement CDC `v2.32`** : **ratifié et appliqué** (documentation seule ;
> `UI-01` `UI-03` `UI-04` `UI-07` `UI-09` `NFR-07` `CTX-08` **conservés** ; **mécanisme**
> d'élévation, plan de surfaces, échelles typographique et de rayons, états, mouvement, densités
> et **5** patterns **introduits** ; aucune exigence créée, modifiée ou supprimée).
>
> **Contraintes non négociables** : cibles **≥ 48 px** (`UI-07`, `NFR-07`) · contrastes **AA** ·
> Mode ENEO **OLED pur** (`UI-09`, `CTX-01`) · WebP/PNG (`UI-01`) · **60 FPS** (`CTX-08`) ·
> i18n FR/EN · **0** assertion de preuve affaiblie · **0** régression sur les **133** exigences
> et les **16** `AC**.

| ID | Intitulé | Agent | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- |
| `P10.0` | **Audit de design et direction** : inventaire des **22** écrans et des **124** composants, défauts classés par famille et **comptés** (`couleur` 28 · `typographie` 76 · `espace` 14 · `rayon` 171 · `élévation` 64 · `état` 33 · `mouvement` 34 · `pattern` 0 · `densité` 1) · **3** directions chiffrées (**A** surfaces hiérarchisées ≈ **136** fichiers / **≈ 420** occurrences · **B** clay raffiné ≈ **40** fichiers · **C** refonte ≈ **300** fichiers, **déconseillée**) · **spécification cible** en valeurs réelles (**36** paires de contraste recalculées, toutes ≥ AA) · analyse de **ce qui casse** · plan de la phase · **amendement `v2.32`** préparé puis **ratifié et appliqué** — **documentation seule** (`docs/DESIGN_AUDIT.md`, **928** l.) | — | `p6-recette` (audit) + **architecte** (décision) | `P9.8` ✅ | ✅ |
| `P10.1` | **Fondations** : jetons de design (`globals.css` + `tailwind.config.ts`) · **12 primitives** `ui/**` (button, card, input, select, dialog, badge, separator, label, skeleton, pin-pad, amount, reveal) · **shell** (barre basse, en-tête) · **focus global** · **densité** | `p1-socle` | `P9.8` ✅ | ✅ |
| `P10.2` | **Écrans caisse & stock** : `/pos` · `/pos/shift` · `/pos/refunds` · `/inventory` · `/inventory/movements` · `/suppliers` — tuiles KPI, squelettes, états vides, en-têtes collants | `p3-caisse` · `p2-stock` | `P10.1` | ✅ |
| `P10.3` | **Écrans clients & admin** : `/customers` · `/customers/[id]` · `/debts` · `/admin/users` · `/admin/roles` · `/admin/settings` · `/admin/expenses` · `/analytics` · `/admin/audit` — graphiques Recharts thémés, toasts | `p4-client` · `p1-socle` | `P10.2` | ✅ |
| `P10.4` | **Non-régression & accessibilité** : les **8** garde-fous · **campagne 46/46** · **192** preuves · contrôles a11y **étendus** (densité compacte, `text-[15px]`) · **18** mesures OLED | `p6-recette` | `P10.3` | ✅ |
| `P10.5` | **Documentation & CDC** : CDC **`v2.32`** appliqué · `docs/DESIGN_AUDIT.md` versé · `README.md` · `docs/GUIDE_ADMIN.md` | **architecte** + `p6-recette` | `P10.4` | ✅ |
| `P10.6` | **Reliquat et paires de contraste** : alignement du reliquat mécanique (`src/components/offline/**` · `(auth)/**` · `i18n/**` · vitrine `/`) — rayons 24/32 px **171 → 0** · ombres « clay » **76 → 0** · **correction des 2 paires sous AA** : `border`/`surface-2` en OLED **2,82 → 3,23:1** (jeton `--border` OLED **42 % → 48 %**) · texte destructif sur fond discret rouge en OLED **3,48 → 5,69:1** (nouveau rôle `--destructive-text` + utilitaire `text-destructive-text`, **26** fichiers) — les **2** paires sont désormais **mesurées** par le garde-fou (**40** couples) | — | `p5-offline` · `p1-socle` + **architecte** (jetons) + `p6-recette` (garde-fou) | `P10.5` | ✅ |

**Gate P10** — ✅ **7/7 lots livrés et validés** — [x] `tsc` **0** · `lint` **0** · build **OK** · [x] `quality:a11y` **0** anomalie (**277** cibles conformes, **40** paires de contraste ≥ AA, **9** régions compactes, **0** cible tactile en compact) · [x] les **8** garde-fous à **0** · [x] `npm test` **1 476 / 0 échec** · [x] campagne **46/46** verte (`db:verify` **137/137** après **chaque**, rejouée par l'architecte) · [x] **0** régression de fonctionnalité (**133** exigences et **16** `AC` **inchangés**) · [x] CDC **`v2.32`** ratifié et appliqué · [ ] **revue perceptive humaine** sur poste réel (`/pos` + `/inventory`, plein soleil **et** intérieur) — **humain** · [ ] **sign-off re-signé** — **humain**
(**280** cibles, **36** paires ≥ AA, **18** OLED) · [ ] les **8** garde-fous à **0** ·
[ ] `npm test` **1 423 / 0 échec** · [ ] campagne **46/46** verte · [ ] **0** régression sur les
**133** exigences et les **16** `AC` · [ ] **revue perceptive humaine** sur poste réel
(`/pos` + `/inventory`, plein soleil **et** intérieur) · [ ] CDC **`v2.32`** ratifié et appliqué

---

### Phase 11 — Parité hors-ligne / en ligne · ouverte le 21/12/2026

> **Ouverte le 21/12/2026** sur demande du chef de projet : « *le mode offline doit fonctionner
> aussi bien que le mode online* ». Le **cadre contractuel** est **établi** et ne se négocie pas :
> le **POS** doit vendre **hors-ligne** (`FCT-902` `NFR-02`, `FCT-903`, `FCT-904`/`FCT-905`,
> garde-fou § 4.1 n° 1 : précache **borné** au shell + `/pos`) ; les **écrans de gestion** sont
> hors-ligne **par construction** — ils doivent toutefois **se dégrader proprement** (un message
> clair, pas une erreur brute).
>
> **Fait de départ, mesuré par l'architecte** : la couche hors-ligne n'est consommée que par le
> **POS** · le bandeau réseau n'est monté que sur `/pos` · **aucun** `error.tsx` /
> `global-error.tsx` / `loading.tsx` dans `src/app/**` ⇒ réseau coupé sur un écran de gestion =
> **erreur brute** · seul `pos-payment-provider` consomme `useNetworkStatus()` pour piloter un
> comportement · les preuves `P51` (**10** cas) · `P52` (**6**) · `P53` (**5**) sont vertes mais
> portent sur la **mécanique**, pas sur l'**expérience** — et la refonte du design system
> (`P10.x`) vient de toucher `src/components/offline/**`.
>
> **Objectif** : la parité **mesurée** du POS hors-ligne, la **dégradation explicite** des écrans
> de gestion, et le **retour visible** de la synchronisation.

| ID | Intitulé | Agent | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- |
| `P11.1` | **Audit de parité** : matrice action par action (POS en ligne vs hors-ligne, **20** actes) · expérience hors-ligne après la refonte (les **5** patterns sur le chemin hors-ligne) · **dégradation** des **11** écrans de gestion · **retour** de la synchronisation (file, anomalies, badge) · performance hors-ligne → `docs/PARITE_HORS_LIGNE.md` + **plan de comblement chiffré** | `p5-offline` (audit) | `P10.6` ✅ | ✅ |
| `P11.2` | **Combler les écarts du POS hors-ligne** : les patterns manquants sur le chemin hors-ligne (catalogue Dexie, file de sync, brouillon) et les comportements à parité partielle — **priorité : ce qui fait perdre une vente ou trompe l'utilisateur** | `p5-offline` · `p3-caisse` | `P11.1` | ✅ |
| `P11.3` | **Dégradation explicite** des écrans de gestion hors-ligne : message clair + action vers le POS + conservation de l'état, sur les **11** écrans (`error.tsx` de route ou composant d'état hors-ligne) | selon les dépôts | `P11.1` | ✅ |
| `P11.4` | **Preuves & documentation** : étendre les preuves `P51`/`P52`/`P53` aux cas révélés par l'audit + **garde-fou de parité** (aucun écart en ligne/hors-ligne non couvert) · campagne **46/46** · guide caissier « que faire hors-ligne » | `p6-recette` · `p5-offline` | `P11.2` `P11.3` | ✅ |

**Gate P11** — ✅ **4/4 lots livrés et validés** — [x] `tsc` **0** · `lint` **0** · build **OK** · [x] `quality:a11y` **0** anomalie (**292** cibles, **288** conformes, **40** paires ≥ AA, **10** cibles hors-ligne désormais mesurées) · [x] les **8** garde-fous à **0** · [x] `npm test` **1 535** verts / **0** échec · [x] campagne **46/46** verte · [x] **0** régression sur les **133** exigences et les **16** `AC` (14 ✅ / 2 ⚠️) · [x] **matrice de parité** complète : **16** parités · **2** parités partielles · **2** absentes (**assumées**, documentées) · [x] **dégradation explicite** sur les **11** écrans de gestion · [ ] **rendu et durées hors-ligne** relevés sur poste réel — **humain** (aucun navigateur piloté) · [ ] `AC-01` / `AC-13` — **humain**
[ ] `npm test` **1 476+** verts / **0** échec · [ ] campagne **46/46** verte · [ ] **0** régression
sur les **133** exigences et les **16** `AC` · [ ] **matrice de parité** complète, **aucun** écart
« parité partielle » ou « absent » non traité ou consigné · [ ] **dégradation** explicite sur les
**11** écrans de gestion · [ ] revue perceptive **hors-ligne** (poste réel, réseau coupé) — **humain**

---

### Phase 12 — Modale de ligne (quantité · remise · note) · ouverte le 22/12/2026

> **Ouverte le 22/12/2026** sur demande du chef de projet : « *fais aussi la refonte du formulaire
> de modification de la quantité commandé et remise puis rends cette modale complètement
> fonctionnelle* ». Le composant visé est **`src/components/pos/cart-line-popover.tsx`** — le
> popover de **ligne de panier** (`FCT-305`, `RG-014`, `RG-009`, `AD-06`), ouvert en **tapant une
> ligne** : le geste le plus fréquent après le scan. État mesuré : la refonte **visuelle** est
> **partiellement** faite (jetons du design system déjà appliqués), mais la modale n'est **pas**
> complètement fonctionnelle — **6** défautsAvérables dans le code livré, sans interprétation.
>
> **Prolongation le 22/12/2026** — nouvelle demande du chef de projet : « *je veux que cette modale
> pour la remise et quantité soit centrée à l'écran avec un overlay en background* ». Le composant
> était alors un **popover ancré** à la ligne (positionnement calculé, `aria-modal="false"`, sans
> voile) : `P12.3` en fait une **vraie modale centrée** (voile, `aria-modal="true"`, focus piégé,
> fond `inert`, défilement bloqué) et `P12.4` réaligne les **preuves** et la **documentation**.
> Le cadre contractuel est **inchangé** : `RG-009` (seuil **10 %**) et `SEC-02` (PIN Manager)
> ne bougent pas — c'est un **changement de forme**, pas de règle métier.

| ID | Intitulé | Agent | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- |
| `P12.1` | **Refonte + conformité fonctionnelle** du popover de ligne : ① **confirmation** de l'application (quantité, remise appliquée, total **après** remise) ② **validation locale** de la saisie de remise (bornes **0–100 %** / **0–total**, format) ③ **pas** de quantité **adapté à l'unité** (poids vs pièces) ④ **suivi** de la ligne au défilement ⑤ **bornure** dans la fenêtre ⑥ **aide** et **états** annoncés · refonte visuelle dans le design system livré (une action primaire, grappes, totaux tabulaires) · **preuve** `p12-line-popover.test.ts` | `p3-caisse` | `P11.4` ✅ | ✅ |
| `P12.1 bis` | **Durcissement du domaine** : la remise de ligne n'était **pas** bornée au sous-total ⇒ une remise de 150 % produisait un **total de ligne négatif** ; le domaine **refuse** désormais (`discount-exceeds-line`, code **existant**) et **toutes** les voies (modale, swipe, import, ticket repris) passent par **une seule** porte de garde ; `RG-009` (10 %) et `SEC-02` (PIN Manager) **inchangés** — **plafond de validité**, pas déplacement de seuil ; preuve `p1-cart-line-discount-cap.test.ts` (**6** cas) | `p1-socle` | `P12.1` | ✅ |
| `P12.1 ter` | **Harmonisation** du sélecteur de mode de la remise sur la convention du POS (`default` pour l'état sélectionné, comme les **4** autres sélecteurs segmentés) | `p3-caisse` | `P12.1` | ✅ |

| `P12.2` | **Preuves & documentation** : garde-fou dédié à la modale (cible 48 px, contraste, clavier) · extension de la preuve de parité · campagne **46/46** · guide caissier (FR/EN) « modifier une ligne » | `p6-recette` | `P12.1` | ✅ |
| `P12.3` | **Modale centrée à l'écran, avec voile** (demande du chef de projet, 22/12/2026) : le popover **ancré** à la ligne devient une **vraie modale** — voile `--overlay` `z-40`, boîte centrée `z-[45]`, `role="dialog"` + `aria-modal="true"`, **focus piégé**, focus initial sur la **quantité**, focus **restitué** à la ligne, **défilement bloqué** (puis restauré à l'identique), **fond `inert`**, clic sur le voile = fermer (avec enregistrement de la note), clic dans la boîte ≠ fermer, `Échap` ferme, boîte **bornée** à `100dvh` + **défilement interne** · **ancrage supprimé proprement** (position, `anchorRef`, écouteurs `scroll`/`resize`, règle de placement **morte**) · **6 défauts corrigés à la revue** : plans d'empilement **plafonnés** par la racine `z-50` (le PIN Manager ne passait au-dessus que par l'ordre de montage des portails), feuille basse mobile `z-50` qui **couvrait** la modale, course de la note au clic voile, `Échap` fermant **deux couches**, classe `z-45` inexistante en Tailwind v3, table des plans non documentée | `p3-caisse` | `P12.2` | ✅ |
| `P12.4` | **Preuves & documentation** : preuve `p12-line-popover.test.ts` **réalignée** (cas de **positionnement** retirés, cas **modaux** ajoutés — **23** cas, **≥ 17** régressions injectées) · garde-fou a11y **durci** (exigence portée sur l'**attribut réel** `aria-modal="true"`, plus sur une mention de commentaire — **faux vert** supprimé, discrimination prouvée par mutation puis restauration à l'octet près) · **campagne 46/46** verte (`db:verify` **137/137** après chacune) · documentation (`docs/RECETTE.md` § 4.17 · `docs/COUVERTURE.md` **198** fichiers de preuve · `docs/ACCESSIBILITE.md` · `docs/QUALITE.md` Révision 14 · `docs/SIGNOFF.md` § 3.12 · guide caissier FR/EN § 6.6 · `README.md`) | `p6-recette` | `P12.3` | ✅ |

**Gate P12** — ✅ **6/6 lots livrés et validés** — [x] `tsc` **0** · `lint` **0** · build **OK** · [x] `quality:a11y` **0** anomalie (**292** cibles · **288** conformes · **48/48** paires ≥ AA · **12** cibles de la modale) · [x] les **8** garde-fous à **0** · [x] `npm test` **1 564** verts / **0** échec · [x] campagne **46/46** verte · [x] **0** régression sur les **133** exigences et les **16** `AC` · [x] les **9** défauts fonctionnels (`F1`→`F9`) corrigés et prouvés · [x] la modale est **centrée**, **modale** (voile · `aria-modal="true"` · focus piégé · fond `inert` · défilement bloqué) et **bornée** à la fenêtre · [ ] **rendu et clavier** de la modale relevés sur poste réel — **humain** (aucun navigateur piloté dans l'outillage)
la modale couvertes) · [ ] les **8** garde-fous à **0** · [ ] `npm test` verts / **0** échec ·
[ ] campagne **46/46** verte · [ ] **0** régression · [ ] **6** défauts fonctionnels (`F1`→`F6`) corrigés
et prouvés

---

### Phase 13 — Gestion des caisses (postes mobiles) · ouverte le 23/12/2026

> **Ouverte le 23/12/2026** sur mandat du chef de projet : « *oui il faut ouvrir la gestion de la
> caisse* », précisions : « *les caisses peuvent être des postes mobiles* ».
>
> **État mesuré par l'architecte** : le **modèle** sait déjà faire — `Register` (§12) porte
> `name`, `isOpen`, `shifts`, `sales` ; une caisse ne peut porter qu'**un** shift ouvert
> (`Register.isOpen`) ; `listRegisters()` existe ; `/pos/shift?register=<id>` **sélectionne** déjà
> une caisse ; le **formulaire d'ouverture** porte déjà un **sélecteur** ; le **Rapport Z** affiche
> déjà le **nom de la caisse**. Ce qui **manque** : **aucun écran d'administration** des caisses
> (ni route, ni Server Action) — le seul moyen d'avoir une 2ᵉ caisse est une **insertion directe en
> base** ; le **seed** ne crée que « Caisse 1 ». Aucune exigence du CDC ne le demande : c'est une
> **fonctionnalité à créer**, pas un défaut de livraison.
>
> **Décisions de l'architecte** (arbitrées le **23/12/2026**, confirmées par le chef de projet le
> **24/12/2026** — « *reprends les activités avec toute ton équipe* ») :
> ① **caisse = poste de travail, pas terminal** — une caisse **mobile** n'est **pas** attachée à un
> appareil : la liaison est le **shift** (caisse × caissier × période) ; le choix de caisse est donc
> **explicite** à l'ouverture, le **dernier choix** est mémorisé comme **simple commodité**
> (jamais contraignante) ;
> ② **désactivation, pas suppression** — une caisse portant un shift ouvert **ou** des ventes ne peut
> **pas** être supprimée : elle est **désactivée** (elle reste visible dans l'historique et les
> rapports, la traçabilité comptable ne peut pas être réécrite) ;
> ③ **caisse désactivée = shift impossible** — garde-fou serveur, pas seulement d'interface ;
> ④ **invariant existant conservé** — une caisse = un shift ouvert ; le **nom** est libre
> (« Comptoir A », « Comptoir fruits »), l'unicité du nom est **exigée** ;
> ⑤ **permission dédiée** `cashRegisters` dans la matrice rôle → permission (`FCT-115`) — gérer les
> caisses n'est ni `cashClose` (ouvrir sa caisse) ni `management` (tout l'admin).
>
> **Changement de schéma — mesuré, et l'écart au brief est explicite** : l'audit `P13.1` a établi que
> `Register` (`prisma/schema.prisma:92`) ne porte **ni** champ d'activation **ni** contrainte
> d'unicité ⇒ les décisions ② et ④ **ne sont pas représentables en l'état**. Le brief de la phase
> (« *aucun changement de schéma* ») est donc **rectifié par la mesure** : le changement est **limité à
> `Register`** — `isActive Boolean @default(true)` + `name` en `@unique` — **2** migrations
> (Prisma **v2.14 → v2.15**), **1 seule table** touchée. `AuditLog` reste **append-only** ; `Shift`,
> `Sale`, `Product`, `User`, `RolePermission`, `ShopSettings` sont **intacts**.
>
> **Arbitrages des 11 points ouverts** (audit `P13.1` § 5.6 + projet d'amendement § 8), tranchés par
> l'architecte le **24/12/2026** :
>
> | # | Point ouvert | Arbitrage |
> | :---: | :--- | :--- |
> | Q1 | ordre code / amendement CDC | **code d'abord** — `quality:coverage` dérive l'univers du **texte** du CDC et exige **une ligne de matrice + des preuves existantes** par exigence ⇒ le CDC amendé **seul** fait sortir le garde-fou en erreur (mesuré) · l'amendement descend **avec** les 5 lignes de `docs/COUVERTURE.md` (`P13.6`) |
> | Q2 | option de schéma | **A** — `isActive` + `name @unique` (2 migrations) ; l'option B (préfixe dans le nom) **corromprait** une donnée affichée (Rapport Z `FCT-204`, historique `FCT-205`) et rendrait l'unicité **non testable** |
> | Q3 | `/admin/registers` vs `management` | **règle spécifique** `cashRegisters` **insérée avant** la règle `/admin` (comme `/admin/roles` et `/admin/settings`) — sinon la permission dédiée est **inopérante** |
> | Q4 | le `MANAGER` peut-il gérer les caisses | **non** par défaut (comme `users` et `settings`) ; l'`ADMIN` peut l'accorder depuis `/admin/roles` (`FCT-115`) |
> | Q5 | renommage autorisé | **oui**, avec trace `REGISTER_RENAMED` — sinon la faute de frappe est **définitive** |
> | Q6 | mémorisation du dernier choix | **commodité** (cookie local au poste, `P13.4`), **jamais** contraignante — l'exigence est satisfaite même sans mémorisation |
> | Q7 | emplacement de l'écran | `src/app/admin/registers/**` (`p1-socle`) — à côté de `/admin/roles` et `/admin/users`, les deux écrans de **configuration** de la boutique |
> | Q8 | un `AC` pour la phase 13 | **non** — les 5 exigences sont couvertes par les preuves ; un `AC` est un acte de **validation humaine** |
> | Q9 | étendre la feuille de route `§16` aux phases 10 → 13 | **hors périmètre** — le `§16` s'arrête aux phases 1 → 9 (`§16.10`) ; le détail de la phase 13 reste tenu par `PLAN.md` |
> | Q10 | seed à 2 caisses | **non** — « Caisse 1 » seule (`§14.2`) : une caisse fantôme polluerait l'historique et le Rapport Z de **toutes** les recettes ultérieures |
> | Q11 | filtre « caisses actives » sur l'historique | **non** — le filtre par caisse est un outil d'**audit** ; masquer une caisse qui a servi réécrirait l'historique **à l'affichage** |
>
> **Séquence corrigée par la mesure** : la permission `cashRegisters` (catalogue + 2 tables
> `Record<Capability,…>` exhaustives + libellés `roles.*`) et l'octroi `ADMIN` dans le **seed** sont
> des **prérequis de compilation et de sécurité** des Server Actions de `P13.2` ⇒ ils sont livrés
> **dans `P13.2`**, et `P13.3` ne porte plus que l'**écran** (route · composant · navigation ·
> namespace `registers`).

| ID | Intitulé | Agent | Dépendances | Statut |
| :--- | :--- | :--- | :--- | :--- |
| `P13.1` | **Cadrage & audit** : état réel chiffré (ce qui existe déjà, ce qui manque) · règle de nommage et d'unicité · règles de **désactivation** et de **suppression protégée** · impact **permission** (`cashRegisters`) et **matrice §14.4** · **projet d'amendement CDC `v2.33`** (nouvelles exigences `FCT-xxx`, **documentation seule**, **aucun** changement de schéma, **aucun** compteur d'exigences modifié) → `docs/GESTION_CAISSES.md` (**652** l.) + `.opencode/p131-cdc-v233-draft.md` (**359** l., **non appliqué**) | `p6-recette` (audit) + **architecte** (décisions) | `P12.4` ✅ | ✅ |
| `P13.2` | **Schéma + domaine des caisses** (⚠️ *séquence corrigée par l'audit `P13.1`* : le code **précède** l'amendement CDC, sinon `quality:coverage` passe en erreur — l'univers des exigences est **dérivé du texte du CDC*) : `Register.isActive Boolean @default(true)` + `Register.name` **`@unique`** (**2** migrations, Prisma **v2.14 → v2.15**, **1 seule table** touchée — dépôt `prisma/**` : **architecte**) · Server Actions **créer / renommer / désactiver / réactiver** (`src/server/cash/register-actions.ts` — **4** actions nommées, permission `cashRegisters` relue **côté serveur** dans chacune) · **unicité** du nom vérifiée **dans** la transaction · **aucune suppression** (aucune fonction de suppression n'existe : une caisse se **désactive**) · **tracé `AuditLog`** (**4** actions : `REGISTER_CREATED` · `REGISTER_RENAMED` · `REGISTER_DEACTIVATED` · `REGISTER_REACTIVATED`) écrit **dans la transaction** (`SEC-01`) · garde-fou **serveur** « caisse désactivée ⇒ shift impossible » (code `register-disabled`, relu **dans la transaction** d'ouverture) · **permission** `cashRegisters` au catalogue + `ADMIN` seul par défaut + **seed** + `db:verify` recalés (**137 → 138** contrôles) | `p3-caisse` (code) · `p1-socle` (permission · vocabulaire) · `p6-recette` (inventaire) + **architecte** (schéma · seed · `verify-db`) | `P13.1` ✅ | ✅ |
| `P13.3` | **Écran `/admin/registers`** (la permission `cashRegisters` — catalogue, tables exhaustives, libellés `roles.*`, **seed**, `db:verify` — est **déjà livrée** en `P13.2`, car elle est le **prérequis de compilation et de sécurité** des Server Actions : ce lot ne porte que l'**interface**) : route → permission dans `src/server/auth/permissions.ts` — `/admin/registers` **insérée avant** `/admin` (sinon `management` la rend inopérante) · **écran** `src/app/admin/registers/page.tsx` (revérification **serveur** de la permission) + composant `src/components/admin/register-admin.tsx` (liste : nom · état · shift ouvert · volume de ventes · création · renommage · désactivation / réactivation · **suppression non offerte** — la règle est une **absence d'action**, pas un bouton gris) · **entrée de navigation** (`src/lib/shell/navigation.ts`) · locales (namespace `registers`, **parité stricte** FR/EN) · **guide admin** (FR/EN) — document de livraison, contrôlé par `quality:docs` (`D1`/`D5`) | `p1-socle` | `P13.2` ✅ | ✅ |
| `P13.4` | **Caisse mobile côté POS** : choix **explicite** de la caisse à l'ouverture (**libellé** : « poste de travail », pas « terminal ») · **affichage permanent** de la caisse courante dans le shell (le caissier sait où il encaisse) · **mémorisation** du dernier choix (commodité, non contraignante) · **refus** d'ouvrir un shift sur une caisse désactivée (message explicite) · bascule de caisse possible **entre** deux shifts | `p3-caisse` | `P13.3` ✅ | ✅ |
| `P13.5` | **Consolidation par caisse** : état des caisses pour l'admin (ouvert / fermé / désactivé · **CA encaissé** · nombre de shifts · dernier fond déclaré) · filtre **par caisse** dans l'historique des shifts · **aucune caisse masquée** dans l'historique (masquer une caisse qui a servi réécrirait l'historique à l'affichage) · **Rapport Z** inchangé (déjà nominatif) | `p3-caisse` | `P13.4` ✅ | ✅ |
| `P13.6` | **Amendement CDC `v2.33` + couverture + recalage des compteurs** — **appliqué par l'architecte en même temps** que les **5** lignes de `docs/COUVERTURE.md` (**contrainte mesurée** : `quality:coverage` dérive l'univers du **texte** du CDC et exige **une ligne par exigence + des preuves existantes** ⇒ le CDC seul fait sortir le garde-fou en erreur) : **5** exigences nouvelles (`FCT-206`→`FCT-210`) · règle normative (désactivation vs suppression · unicité · trace · permission `cashRegisters` · garde-fou « désactivée ») · **1** ligne §14.4 (matrice de référence) · **1** ligne §16.11 (route → permission) · **1** colonne `P13` + **1** ligne `FCT` + **1** ligne `Total` dans la matrice §16.9 · **compteur global 133 → 138** (famille `FCT` **68 → 73**) · **version** (en-tête + historique + renvois) · **0** `AC` créé ou coché · **0** exigence supprimée ou modifiée | **architecte** (CDC) + `p6-recette` (couverture + compteurs) | `P13.5` ✅ | ✅ |
| `P13.7` | **Preuves, garde-fous & documentation** : preuve dédiée (CRUD · unicité · absence de suppression · traçabilité · garde-fou « désactivée ») · preuve **HTTP** de l'écran `/admin/registers` (**200** pour un porteur de `cashRegisters`, **403** pour un `MANAGER` sans la permission, refus d'action sans permission) · garde-fou d'**inventaire d'actions** (les nouvelles actions d'audit doivent y être déclarées) · campagne **46/46** · guide caissier + guide admin (FR/EN) | `p6-recette` | `P13.6` ✅ | ✅ |

**Gate P13** — ✅ **7/7 lots livrés et validés** (`P13.1`…`P13.7` — validés par l'utilisateur les 24-26/12/2026) — [x] `tsc` **0** · [x] `lint` **0** · [x] build **OK** · [x] `quality:a11y` **0** anomalie (**334** cibles · **327** conformes) ·
[x] les **8** garde-fous à **0** · [x] `npm test` **1 592** verts / **0** échec · [x] campagne **47/47** verte (`db:verify` **138/138** après **chacune**, rejouée par l'architecte) · [x] `db:verify` **138/138** ·
[x] **0** régression sur les **138** exigences (**133 ✅ · 5 ⚠️** — réserves terrain) et les **16** `AC` (**14 ✅ · 2 ⚠️**) · [x] CDC **`v2.33`** ratifié et appliqué (**5** exigences `FCT-206`→`FCT-210` · **1** règle normative · compteur **133 → 138**) ·
[ ] **manipulation réelle** de 2 caisses en parallèle — **humain** (recette terrain)

---

## 5. Points de validation — récapitulatif

| Gate | Critères cumulés | Sous-lot de clôture | Statut |
| :--- | :--- | :--- | :--- |
| P1 | `tsc` 0 · lint 0 · build OK · `prisma validate` 0 · seed ×3 sans doublon · PIN 4 utilisateurs FR/EN · bascule i18n sans rechargement · installable Android · 48 px + AA · **gestion des utilisateurs (CRUD + PIN + mot de passe + `AuditLog`)** · **permissions de rôle configurables** | `P1.7` | ✅ |
| P2 | décomposition carton→détail · transaction unique + rollback · FEFO · J-30 · pertes motivées et valorisées au prix d'achat | `P2.4` | ✅ — **5/5** (5ᵉ critère établi par l'exécution en `P3.8c`) |
| P3 | vente < 30 s · ticket repris à l'identique · prix de gros + badge · remise > 10 % refusée + auditée · Blind Close + Rapport Z · écart noté + alerte · crédit plafonné bloqué · reçu conforme | `P3.8c` | ✅ — **8/9** pleinement prouvés ; le critère « vente < 30 s » est établi sur le **budget machine** (180–225 ms), la part **humaine** restant à **chronométrer en recette terrain** (`P6.1`/`P6.2`) |
| P4 | plafond bloqué · `PARTIAL` hors trésorerie · WhatsApp FR/EN · marge nette 1 250 · seuil de rentabilité · audit non modifiable | `P4.4` | ✅ — **6/6** (plafond `P3.7` · `PARTIAL` `P4.2a` · WhatsApp `P4.2b` · marge nette `P4.3` · seuil `P4.3` · audit `P4.4`) |
| P5 | 5 ventes synchronisées sans perte · conflit « dernier horodatage » · indicateur exact · ENEO 1 clic · lancement hors-ligne | `P5.3` | ✅ — **4/5** (le 5ᵉ : lancement hors-ligne, réserve terrain) |
| P7 | réception tracée · remboursement depuis `/debts` · largeur tactile garantie · inventaire anti-fraude propre · surface d'attaque bornée | `P7.5` | ✅ — **5/5** (`P7.1` : réception de stock tracée `STOCK_IN` — **amendement CDC v2.28** ratifié · `P7.2` : remboursement de dette encaissable **depuis `/debts`** — cause racine du chunk d'actions commun **supprimée** · `P7.3` : largeur tactile **garantie** comme la hauteur — garde-fou **durci** · `P7.4` : inventaire anti-fraude **propre** — la lecture des paramètres n'écrit plus · `P7.5` : surface d'attaque locale **bornée** — **2** bornes complémentaires (**256 Kio** traitement / **1 Mio** réception) + refus de méthode `405` ; risque **réduit, non supprimé** — migration `next` **planifiée après le sign-off**) |
| P6 | **16/16 `AC`** · journal sans `❌` · 0 TODO/FIXME/placeholder · build vert · perfs mesurées · sign-off | `P6.4` | ▶ — **5/5** (`P6.1` ✅ : **14 ✅ / 2 ⚠** en réserve terrain · `P6.2` ✅ : **3** garde-fous automatisés, **1** défaut produit détecté et routé · `P6.2 bis` ✅ : route `/debts` **servie** (`AN-P6.2-3` close) · `P6.3` ✅ : `quality:code` **7 contrôles / 0 anomalie** · `quality:deadcode` **code mort : 0** · **1 593/1 593** tests (36 fichiers de preuve rejoués) · `P6.4` ✅ : documentation de livraison + **dossier de sign-off** `docs/SIGNOFF.md` · **7ᵉ garde-fou** `quality:docs` · **sign-off en attente de signature humaine**) |
| P8 | réserves terrain **exécutables** · sign-off **prêt à signer** · suite **fraîche** · risque transverse **tranché** · inventaire **0 ⚠️** · dossier `next` **remis** | `P8.5` | ✅ — **5/5** (`P8.1` ✅ : protocole de recette terrain · `P8.2` ✅ : suite ancrée sur les données (4/4 dents vertes) · `P8.3` ✅ : risque du manifeste d'actions partagé mesuré et **clôturé** (garde-fou câblé) · `P8.4` ✅ : décomposition de carton tracée — inventaire **41 ✅ · 0 ⚠️ · 0 ❌** (CDC v2.29 ratifié) · `P8.5` ✅ : dossier de décision `next` 16.x — **décision du chef de projet : migration planifiée, cible `16.4.6`**) — **gate P8 clôturée le 12/12/2026** |
| P10 | design **« claymorphic modernisé »** · **6** plans de surfaces · **3** élévations sans liseré · **6** rôles typographiques · **5** rayons par rôle · **états** systématiques + focus global · **3** durées · **2** densités · **5** patterns (tuile KPI, squelette, état vide illustré, toast, en-tête collant) · **22** écrans restructurés · **40** couples de contraste mesurés | `P10.6` | ✅ — **7/7 lots** (`P10.0` audit + direction `A` + **CDC `v2.32`** · `P10.1` fondations · `P10.2` caisse + stock · `P10.3` clients + admin + analytics + primitive toast · `P10.4` garde-fou **durci** + **campagne 46/46** · `P10.5` documentation · `P10.6` reliquat + **2 paires de contraste corrigées**) · [x] `tsc` **0** · `lint` **0** · build **OK** · [x] `quality:a11y` **0** (**277** conformes, **40** paires ≥ AA, **0** cible tactile en compact) · [x] **8** garde-fous à **0** · [x] `npm test` **1 476 / 0 échec** · [x] campagne **46/46** verte · [x] **0** régression (**133** exigences, **16** `AC` inchangés) · [x] CDC **`v2.32`** ratifié et appliqué · [ ] **revue perceptive humaine** sur poste réel · [ ] **sign-off** — **humains** |
| P11 | parité **mesurée** du POS hors-ligne · dégradation **explicite** des **11** écrans de gestion hors-ligne · retour **visible** de la synchronisation | `P11.4` | ✅ — **4/4** (`P11.1` audit de parité · `P11.2` comblement du POS hors-ligne — la coupure réseau **pendant l'encaissement** ne perd **plus** la vente · `P11.3` dégradation des écrans de gestion · `P11.4` preuves + documentation) · [x] `tsc` **0** · `lint` **0** · build **OK** · [x] `quality:a11y` **0** · [x] les **8** garde-fous à **0** · [x] `npm test` **1 535** verts / **0** échec · [x] campagne **46/46** verte · [x] **0** régression (**133** exigences, **16** `AC` inchangés) · [ ] rendu et durées hors-ligne relevés sur poste réel — **humain** · [ ] `AC-01` / `AC-13` — **humain** |
| P12 | modale de ligne **complètement fonctionnelle** (quantité · remise · note) · **centrée à l'écran** avec voile · **modale** (focus piégé · fond inerte · défilement bloqué) · domaine **plafonné** (0 total négatif) | `P12.4` | ✅ — **6/6** (`P12.1` refonte + conformité fonctionnelle · `P12.1 bis` durcissement du domaine · `P12.1 ter` harmonisation du sélecteur de mode · `P12.2` preuves + documentation · `P12.3` **modale centrée** · `P12.4` réalignement des preuves + documentation) · [x] `tsc` **0** · `lint` **0** · build **OK** · [x] `quality:a11y` **0** anomalie (**12** cibles de la modale, **48/48** paires ≥ AA) · [x] les **8** garde-fous à **0** · [x] `npm test` **1 564** verts / **0** échec · [x] campagne **46/46** verte · [x] **0** régression (**133** exigences, **16** `AC` inchangés) · [ ] rendu et clavier de la modale relevés sur poste réel — **humain** |
| P13 | gestion des caisses (**création · renommage · désactivation jamais suppression · consolidation · poste de travail mobile**) · **5** exigences `FCT-206`→`FCT-210` · CDC **`v2.33`** | `P13.7` | ✅ — **7/7** (`P13.1` cadrage & audit + projet CDC `v2.33` · `P13.2` schéma + domaine + permission + traçabilité · `P13.3` écran `/admin/registers` · `P13.4` poste de travail mobile côté POS · `P13.5` consolidation par caisse · `P13.6` **amendement CDC `v2.33`** + couverture + compteurs · `P13.7` preuves HTTP + guides + clôture) · [x] `tsc` **0** · [x] `lint` **0** · [x] build **OK** · [x] les **8** garde-fous à **0** · [x] `npm test` **1 592** verts / **0** échec · [x] campagne **47/47** verte · [x] `db:verify` **138/138** · [x] **0** régression (**138** exigences · **16** `AC`) · [x] CDC **`v2.33`** ratifié et appliqué · [ ] **manipulation réelle de 2 caisses en parallèle** — **humain** |

## 6. Critères d'arrêt (le projet est bloqué si)

- Un `AC-xx` de `CRITERES_ACCEPTATION.md` est non conforme → correction requise avant livraison.
- Un seuil chiffré (30 s, 5 ventes, J-30, 10 %) n'est pas tenu → le sous-lot est rejaté.
- Un écart au CDC n'a pas été remonté et validé → l'architecte suspend le sous-lot.
- `prisma validate`, `tsc --noEmit`, `npm run lint` ou `npm run build` échoue → sous-lot rejeté.
