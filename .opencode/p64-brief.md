# Sous-lot `P6.4` — **Documentation & dossier de sign-off** (dernier sous-lot du projet)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P6.4` — **dernier sous-lot** de la phase 6 (Recette, durcissement & livraison) — **5ᵉ lot de la phase**
- **Intitulé** : documentation (guide caissier FR/EN, guide admin, README) + dossier de sign-off
- **Agent responsable** : `p6-recette`
- **Livrables CDC** : **6.8** (documentation) · **6.9** (sign-off de la recette)
- **Exigences exactes** : **`§3.1`** (CDC — périmètre *INCLUS* de la Version 1) · **`CRITERES_ACCEPTATION.md` §5** (sign-off)
- **Dépendances** : `P6.3` ✅ (commit `62fa238`) · `P6.2 bis` ✅ · `P6.2` ✅ · `P6.1` ✅
- **État du projet à l'ouverture** : **37 / 38** sous-lots validés · **133 / 133** exigences couvertes (**128 ✅ / 5 ⚠️ / 0 ❌**) ·
  **16** `AC` : **14 ✅ / 2 ⚠️ / 0 ❌** · **6** garde-fous automatisés à **0 anomalie** · **1 593 / 1 593** tests verts.

## 2. Ce que tu dois produire — **5 livrables**

### Livrable 1 — `README.md` (racine du dépôt) — **création autorisée**

Le dépôt **n'a pas** de README. Il doit permettre à un tiers de **comprendre, installer, lancer et vérifier** le
projet. Sections attendues :

1. **Qu'est-ce que KWAMÉ POS** — une phrase, le périmètre livré (`CDC §3.1` — les **13** items *INCLUS*), et la
   liste des **exclusions assumées** (`CDC §3.2` — les **6** items *EXCLUS*, avec la mention « hors Version 1 »).
2. **Prérequis** — Node.js, PostgreSQL **embarqué** (`.pg/` + `.pgdata/`, **aucun droit root**), mémoire.
3. **Installation & premier lancement** — commandes **exactes**, dans l'ordre : `scripts/db.sh init` (une seule fois) ·
   `npm run db:up` (migrate + seed) · `npm run build` · `npm run start`. Expliquer le rôle de `scripts/db.sh`
   (`init` · `start` · `stop` · `status`).
4. **Comptes de démonstration** (issus de `prisma/seed.ts` §14.2) — rôle, e-mail, **PIN** : `ADMIN` `admin@kwame.cm`
   PIN `1234` (mot de passe `Admin@2026`) · `MANAGER` `marie@kwame.cm` PIN `1111` · `CASHIER` `jean@kwame.cm` PIN `2222`
   (FR) · `CASHIER` `awa@kwame.cm` PIN `3333` (EN). **Préciser** que ce sont des comptes de **démonstration** et que
   les PIN doivent être changés avant toute mise en production.
5. **Commandes du projet** — table de **tous** les scripts `package.json` : ce qu'ils font, et **quels sont les
   garde-fous de recette** (les **6** : `quality:todos` · `quality:coverage` · `quality:security` · `quality:a11y` ·
   `quality:code` · `quality:deadcode` + la chaîne `quality:all`) — avec la **commande unique** qui rejoue tout.
6. **Architecture en un coup d'œil** — App Router, Server Actions, Prisma/PostgreSQL, Dexie (offline), Serwist (PWA),
   `next-intl` (FR/EN), journal d'audit **append-only**.
7. **Documentation existante** — table des `docs/*.md` déjà livrés (`RECETTE.md` · `COUVERTURE.md` ·
   `DURCISSEMENT.md` · `PERFORMANCE.md` · `ACCESSIBILITE.md` · `QUALITE.md`) + les **2** guides et le dossier de
   sign-off que tu produis : **une phrase de contenu** par document, pas un copier-coller de titre.
8. **Limites connues** — les **5** réserves `⚠️` (recette terrain) et le **risque résiduel** `next@14.2.35` : les
   nommer, sans les maquiller.
9. **Licence / mentions** — si aucune licence n'est décidée : écrire « licence non tranchée à ce jour — à définir
   par le maître d'ouvrage » (**ne pas inventer** de licence).

### Livrable 2 — `docs/GUIDE_CAISSIER_FR.md` et `docs/GUIDE_CAISSIER_EN.md`

**Le guide du caissier**, en **français** et en **anglais**, **structurellement identiques** (mêmes sections, même
ordre, même nombre de titres — ce point sera **vérifié par un script**).

Exigences de contenu :

- **Un caissier est l'utilisateur le plus fréquent** : le guide part du **préréglage en 10 secondes**, par **captures
  d'écran impossibles** (aucun navigateur piloté dans l'outillage) → **décrire chaque geste en texte**, avec le **libellé
  exact des boutons**, cité depuis `locales/fr.json` / `locales/en.json` (le libellé **anglais** doit être le libellé
  **réellement affiché** en anglais, pas une traduction inventée).
- **Parcours couverts** (dans l'ordre) : connexion par **PIN** · changement de caissier (`/switch-cashier`) ·
  ouverture de caisse avec **fond de caisse** (`/pos/shift`) · **grille produits**, recherche, **scan code-barres** ·
  **panier** (quantité décimale, remise de ligne, note) · **ticket suspendu** / repris · **remise > 10 %** → **refus
  explicite** et **PIN Manager** · **encaissement** : `PAYER`, espèces (coupures, **monnaie à rendre**), **MoMo/OM**
  (référence), **crédit** (client, plafond, échéance), **split payment** · **conversion des points de fidélité** ·
  **reçu** ESC/POS + partage **WhatsApp** · **remboursement** (`/pos/refunds`, PIN Manager) · **Mode ENEO Outage** ·
  **hors-ligne** (indicateur 🌐/⚠️, ventes en attente, synchronisation) · **bascule FR/EN** · **dépannage** (tableau
  symptôme → cause → action).
- **Chiffre exact** : **mesure** le nombre d'écrans/routes réellement livrés (mesure, pas estimation) et **cite** la
  source (`src/app/**`).
- **Aucune affirmation non vérifiée** : chaque écran, bouton, seuil ou règle cité doit exister dans le code. Si une
  fonctionnalité du CDC **n'est pas** livrée, le guide **ne doit pas** la mentionner comme existante.

### Livrable 3 — `docs/GUIDE_ADMIN.md`

**Le guide du gérant / administrateur** (en français). Couvre :

- **Utilisateurs & employés** (`/admin/users`) : création, rôle, désactivation/réactivation, PIN, mot de passe ·
  **auto-protection du dernier `ADMIN`**.
- **Matrice des permissions** (`/admin/roles`) : les **10** permissions nommées, la règle « l'`ADMIN` peut retirer une
  permission à un rôle », l'effet **à la prochaine connexion** (le JWT), et l'auto-protection de l'`ADMIN`.
- **Stock** (`/inventory`) : produits, packs carton→détail, lots **FEFO**, alerte **J-30** + suggestion de remise,
  pertes typées, inventaire physique, mouvements (`/inventory/movements`).
- **Fournisseurs** (`/inventory/suppliers`) : bons de commande, réception de lot, dettes fournisseurs.
- **Clients & dettes** (`/customers`, `/customers/<id>`, `/debts`) : fidélité paramétrable, plafond de crédit,
  remboursements partiels, **relance WhatsApp** dans la langue du client.
- **Dépenses** (`/admin/expenses`) : saisie, **contre-passation** (append-only, motif), exclusion des charges
  contre-passées.
- **Tableau de bord** (`/analytics`, `/analytics/print`) : CA, **marge nette réelle**, seuil de rentabilité, pertes par
  cause, dettes ; **exports** CSV/PDF.
- **Rapports** (`/reports/shifts`, `/reports/shifts/<id>`) : **Rapport Z**, historique des shifts, écart de caisse.
- **Journal d'audit** (`/admin/audit`) : lecture seule, filtres, export, rapport hebdomadaire d'anomalies.
- **Paramètres** (`/admin/settings`) : boutique, fidélité, modes de paiement.
- **Exploitation** : installation **PWA** + **hors-ligne**, **sauvegarde** de la base (PostgreSQL embarqué),
  redémarrage du serveur, mise à jour, **ce qu'il ne faut pas faire** (jamais d'écriture directe en SQL, journal
  d'audit non modifiable, `AuditLog` *append-only*).

### Livrable 4 — `docs/SIGNOFF.md` — **le dossier de sign-off**

Le document qui **prépare** la signature humaine. Il **ne la porte pas** : les blocs de signature restent **vides**.

Contenu :

1. **Identité du projet** — CDC de référence (**v2.27**), version applicative, commits d'engagement, date.
2. **État des 16 critères `AC`** — tableau **repris tel quel** de `CRITERES_ACCEPTATION.md` § 2 (16 lignes : ID,
   critère, exigences liées, statut) **+** pour chacun la **preuve** (`docs/RECETTE.md` §, fichier de test) — **recopie
   fidèle**, aucune relecture « improved ».
3. **Les 2 réserves** (`AC-01` · `AC-13`) et les **5 réserves `⚠️`** d'exigences : pour chacune, **ce qui reste à
   faire**, **où**, **avec quoi**, et **qui** (poste réel, recette terrain).
4. **Couverture des exigences** — renvoi à `docs/COUVERTURE.md` (**133 / 133**, **128 ✅ / 5 ⚠️ / 0 ❌**) — **sans**
   recopier la matrice.
5. **Qualité, sécurité, performance, accessibilité** — renvois chiffrés aux **4** dossiers (`QUALITE.md` ·
   `DURCISSEMENT.md` · `PERFORMANCE.md` · `ACCESSIBILITE.md`).
6. **Risque résiduel accepté** — `next@14.2.35` (**2** vulnérabilités) : l'analyse, l'exposition **fermée** de deux
   chemins, le risque **résiduel** (DoS non authentifié sur les Server Actions), la décision (**assumée**, hors pile
   CDC) et le **sous-lot de migration proposé après le sign-off**.
7. **Bloc de signature préparé** — un tableau **Développeur / Recetteur / Administrateur** (nom · date · signature ·
   avis), **vide**, plus la ligne de récapitulatif « **16 / 16** critères validés — ☐ Oui ☐ Non » **non cochée** :
   c'est le **recepteur** qui coche.
8. **Ce que la signature engage** — engagement du receveur sur les **14** `AC` validés, la connaissance des **2**
   réserves et des **5** réserves terrain, et l'acceptation du risque résiduel.
9. **Propositions de patch pour `CRITERES_ACCEPTATION.md` §5** — **dans le rapport**, pas dans le fichier : le
   paragraphe exact que l'architecte appliquera au moment de l'engagement (ligne de récapitulatif factuelle :
   **14 ✅ / 2 ⚠️**, et la mention des réserves). **Tu ne modifies pas ce fichier.**

### Livrable 5 — `scripts/check-docs.ts` → `npm run quality:docs` (garde-fou de cohérence de la documentation)

Un script **automatisé** qui échoue si la documentation **diverge du code**. Contrôles exigés :

| # | Contrôle |
| :--- | :--- |
| `D1` | **Toute route citée** dans les guides et le README (`/pos`, `/debts`, `/admin/users`, …) **existe** dans l'arborescence `src/app/**` (route de l'App Router) |
| `D2` | **Toute commande `npm run …`** citée existe dans `package.json` |
| `D3` | **Toute clé i18n** citée (`namespace.clé`) existe dans `locales/fr.json` **et** `locales/en.json` |
| `D4` | **Parité structurelle** des deux guides caissier : mêmes sections, même ordre, **même nombre de titres** |
| `D5` | **Zéro route morte** : aucune route **servie** ne reste non documentée (liste fermée des routes dans les guides) |
| `D6` | **Zéro lien cassé** : tout lien markdown relatif pointe vers un fichier **existant** |

**Dents obligatoires** (`D4` du protocole général) : prouve par **mutation contrôlée** que le garde-fou **échoue** sur
une régression (route inventée · clé i18n absente · parité rompue · lien cassé) — mutations **temporaires**,
**retirées** après constat, `git status` vérifié.

## 3. Décisions de l'architecte (`D1` → `D8`) — **imprératives**

**D1 — Tu documentes, tu n'inventes pas.** Toute affirmation doit être **vérifiable dans le code** ; cite
`fichier:ligne` dans le rapport (pas forcément dans le guide, qui doit rester lisible par un caissier). Si une
fonctionnalité annoncée par le CDC **n'est pas** livrée, **dis-le** — ne comble pas le trou.

**D2 — Les deux guides caissier sont **une seule documentation traduite**, pas deux documents différents : mêmes
sections, même ordre, même nombre d'étapes. Le seul écart toléré est la **langue**.

**D3 — Les libellés sont **cités**, pas traduits à la main** : reprends-les dans `locales/fr.json` / `locales/en.json`
(langue **de l'interface**, pas celle du guide). Si un libellé n'existe pas dans la locale, **ne l'inventes pas** :
décris l'action.

**D4 — Tu ne modifies pas** : `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`,
`MASTER_PROMPT.md`, `TEMPLATE_RECU.md`, `prisma/**`, `src/**`, `locales/**`, `package.json` (hors **entrées de
script**), `package-lock.json`. Tes dépôts : `docs/**`, `scripts/**` (hors `scripts/db.sh` et `scripts/verify-db.ts`),
`tests/**` — **plus la création du `README.md` à la racine**, expressément autorisée ici.

**D5 — Le sign-off se prépare, il ne se signe pas.** Tu remplis `docs/SIGNOFF.md` ; les blocs de signature restent
**vides** ; le récapitulatif reste **non coché**. Tu proposes le patch de `CRITERES_ACCEPTATION.md` §5 **dans ton
rapport**.

**D6 — Zéro nouvelle dépendance npm** (`D5` de `P6.3`) · **zéro placeholder**, **zéro `TODO`**, **zéro `FIXME`**, **zéro
code mort** (`NFR-05`, `AC-14`) — y compris dans tes livrables. Les motifs de ton script doivent rester **assemblés à
l'exécution** (non-auto-déclenchement).

**D7 — Tu ne valides aucun `AC-xx`** et tu ne modifies aucun verdict des **16** `AC` ni des **133** exigences. Tu
**recopies** l'état existant, tu ne le réinterprètes pas.

**D8 — Rapport en 4 parties** (`AGENTS.md` § 4) : ① tableau de traçabilité (`§3.1` · `CRITERES_ACCEPTATION.md` §5 →
`fichier:ligne` → ce qui est documenté ou **prouvé**) · ② commandes exécutées et résultats **chiffrés** · ③ écarts et
points à valider (gravité + propriétaire) · ④ non fait.

## 4. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` · `npm run quality:coverage` · `npm run quality:security` · `npm run quality:a11y` ·
`npm run quality:code` · `npm run quality:deadcode` · `npm run quality:all` · **`npm run quality:docs` (nouveau)** ·
`npm run db:verify` (**137/137**) · `npm ls` · `npm audit`.

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`) ; après **tout**
> `npm run db:reset`, le redémarrer également.

## 5. Faits établis (à **vérifier**, pas à recopier) — `D3` de `P6.3`

- **6** garde-fous à **0 anomalie** · `quality:all` sort en **0** · **1 593 / 1 593** tests verts (36 fichiers de
  preuve rejoués) · `db:verify` **137/137** · `npm audit` **2** vulnérabilités (`next@14.2.35`).
- **133 / 133** exigences couvertes (**128 ✅ / 5 ⚠️ / 0 ❌**) · **16** `AC` : **14 ✅ / 2 ⚠️ / 0 ❌**
  (`AC-01` geste humain non chronométré · `AC-13` installation PWA sur poste Android réel).
- **5** réserves `⚠️` : `NFR-01` + `CTX-08` (**60 FPS**) · `FCT-901` (installation PWA sur poste réel) ·
  `FCT-902` (lancement hors-ligne) · `NFR-02` (persistance hors-ligne) · `AC-01` / `AC-13` (recette terrain).
- **Réserve nommée** `AN-P6.2BIS-1` : l'écran `/debts` est un **écran de lecture** (l'encaissement du remboursement
  reste au carnet `/customers`) — **cause technique prouvée** (manifeste d'actions extrait en chunk commun par
  Next.js) — **action de levée** nommée : isoler `recordDebtPaymentAction` dans un module `"use server"` dédié.
- **4** dossiers déjà livrés : `docs/RECETTE.md` · `docs/COUVERTURE.md` · `docs/DURCISSEMENT.md` ·
  `docs/PERFORMANCE.md` · `docs/ACCESSIBILITE.md` · `docs/QUALITE.md`.

## 6. Rapport (4 parties)

1. **Tableau de traçabilité** : `§3.1` (les **13** items *INCLUS* → le paragraphe du guide qui les documente) ·
   `CRITERES_ACCEPTATION.md` §5 (→ le paragraphe du dossier de sign-off) · `fichier:ligne` → ce qui est implémenté
   ou **prouvé**.
2. **Couverture** : résumé chiffré — combien de contrôles, combien à **0**, combien en réserve, la **liste** des
   anomalies, et l'**état final** de `git status --porcelain`.
3. **Anomalies** : toute non-conformité **consignée avant toute correction**, avec gravité et propriétaire ; les
   mutations contrôlées (dents) et les **mutations retirées**.
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le projet, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`, ne coche aucun `AC`.
