# KWAMÉ POS Super-App

> **Point de vente hors-ligne pour commerce de quartier au Cameroun.**
> Caisse tactile bilingue FR/EN, gestion de stock par lots, carnet de dettes
> clients, journal d'audit anti-fraude — le tout dans une PWA installable qui
> fonctionne **sur le réseau local de la boutique**.

| Méta-information | Valeur |
| :--- | :--- |
| **Projet** | Kwamé POS Super-App |
| **Version applicative** | 1.0.0 (`package.json`) |
| **Cahier des charges** | `CAHIER_DES_CHARGES.md` — **v2.38** consolidée |
| **Critères d'acceptation** | `CRITERES_ACCEPTATION.md` — **16** critères (`AC-01` → `AC-16`) |
| **État de la recette** | **14** ✅ · **2** ⚠️ · **0** ❌ — voir [le dossier de sign-off](docs/SIGNOFF.md) |
| **Couverture des exigences** | **149 / 149** exigences routées vers une preuve — **144** ✅ · **5** ⚠️ · **0** ❌ |
| **Pile** | Next.js 16.4.6 (App Router) · React 19.3.1 · TypeScript strict · Prisma 5 · PostgreSQL 16 embarqué · Dexie · Serwist · next-intl |
| **Design system** | « claymorphic modernisé » (`CDC v2.32` § 4.3) — **6** plans de surfaces · **3** élévations · **6** rôles typographiques · **5** rayons · **3** durées · **2** densités · **5** patterns — voir [§ 7](#7-le-design-system--claymorphic-modernisé) |

---

## 1. Qu'est-ce que KWAMÉ POS ?

KWAMÉ POS est une **application de caisse** complète, pensée pour un
commerçant de quartier qui encaisse au téléphone, gère un stock qui expire et
suit les dettes de ses clients réguliers. Elle tourne **sur le poste de la
boutique** : la base de données est locale, la caisse fonctionne **même sans
réseau**, et toutes les actions sensibles sont **tracées**.

### 1.1 Le périmètre livré (CDC §3.1 — les 13 items *inclus*)

| # | Fonctionnalité livrée | Où la voir |
| :--- | :--- | :--- |
| 1 | **Caisse POS complète** : ventes, tickets ouverts, remises, remboursements | `/pos` |
| 2 | **Shifts** avec fermeture à l'aveugle et **Rapport Z** | `/pos/shift` · `/reports/shifts` |
| 3 | **Stock** : multi-unités, décomposition carton → détail, lots et péremption **FEFO**, alertes | `/inventory` |
| 4 | **Prix gros / détail automatique** au seuil configuré | `/inventory` · `/pos` |
| 5 | **Clients** : fidélité, carnet de dettes, relances WhatsApp | `/customers` · `/debts` |
| 6 | **Fournisseurs** : bons de commande et dettes fournisseurs | `/suppliers` |
| 7 | **Paiements** : Cash, MTN MoMo, Orange Money, Crédit, Split | `/pos` |
| 8 | **Dépenses** opérationnelles (loyer, ENEO, Camwater, transport…) | `/admin/expenses` |
| 9 | **Analytics** : marge nette réelle, seuil de rentabilité, rapports | `/analytics` |
| 10 | **PWA installable** + fonctionnement hors-ligne avec synchronisation | `/manifest.webmanifest` · `/sw.js` |
| 11 | **Bilinguisme FR/EN** et interface tactile responsive | toutes les pages |
| 12 | **Impression thermique ESC/POS** et **scan code-barres** par caméra | `/pos` |
| 13 | **Journal d'audit anti-fraude**, en écriture seule | `/admin/audit` |

### 1.2 Les exclusions assumées (CDC §3.2 — les 6 items *exclus*)

Ces fonctions **ne sont pas** livrées en Version 1 et **n'apparaissent nulle
part** dans l'application :

| # | Fonctionnalité exclue | Reportée à |
| :--- | :--- | :--- |
| 1 | Vérification automatique des paiements MoMo/OM via l'API officielle | Évolutions futures — en Version 1, la **référence** est saisie manuellement |
| 2 | Multi-boutiques / réseau de franchises | Évolutions futures |
| 3 | Comptabilité générale complète (bilan, compte de résultat OHADA) | Évolutions futures |
| 4 | Application mobile native | La **PWA** couvre ce besoin en Version 1 |
| 5 | E-commerce / vente en ligne avec livraison | Évolutions futures |
| 6 | Gestion de la paie des employés | Évolutions futures |

---

## 2. Prérequis

| Élément | Exigence | Commentaire |
| :--- | :--- | :--- |
| **Node.js** | **≥ 20.11** (`engines` de `package.json`) | Node **20.19.4** ou 22 LTS. `npm` est fourni avec |
| **PostgreSQL 16** | **embarqué dans le dépôt** | Les binaires sont dans `.pg/` (PostgreSQL 16.16) et le cluster dans `.pgdata/`. **Aucun droit `root` n'est requis** : tout tourne sous l'utilisateur courant |
| **Mémoire** | **2 Go** libres minimum, **4 Go** recommandés | Le poste encaisse en continu ; prévoir une marge pour le navigateur et le Service Worker |
| **Disque** | **~500 Mo** libres | `.pg/` (≈ 60 Mo) + `.pgdata/` (≈ 105 Mo) + `node_modules/` + `.next/` (build de production) |
| **Navigateur** | Tout navigateur récent (Chrome, Edge, Firefox, Safari) | Pour l'installation PWA et le scan code-barres par caméra |
| **Imprimante** | Thermique ESC/POS 58 mm ou 80 mm | Facultative : l'impression n'est jamais bloquante |
| **Douchette** | Lecteur code-barres USB | Facultative : la douchette USB fonctionne sans activation, la saisie manuelle reste disponible |

> **Aucun service externe n'est requis.** Pas de serveur à héberger, pas de
> compte à créer, pas de connexion Internet : la base est locale.
>
> **Pour un déploiement en ligne (hébergement Vercel)** — installation sur un
> poste de caisse distant : le guide pas à pas est
> **[`docs/DEPLOIEMENT_VERCEL.md`](docs/DEPLOIEMENT_VERCEL.md)** (variables
> d'environnement, base PostgreSQL managée, migrations, build command,
> vérifications après mise en service, PWA sur Android, dépannage).

---

## 3. Installation et premier lancement

### 3.1 Préparer le fichier de connexion

```bash
cp .env.example .env
```

Puis remplacer `AUTH_SECRET` par une valeur **aléatoire** (32 octets) :

```bash
openssl rand -base64 32
```

> La valeur fournie dans `.env.example` est un **exemple public** : elle ne
> doit jamais être réutilisée sur un poste de caisse réel.

### 3.2 Initialiser la base (une seule fois)

```bash
PG_PASSWORD=kwame_dev_2026 scripts/db.sh init
```

Cette commande crée le cluster PostgreSQL dans `.pgdata/`. Elle est refusée
si le cluster existe déjà — c'est normal.

### 3.3 Migrer et amorcer les données

```bash
npm run db:up
```

Cette commande enchaîne trois opérations : démarrage du serveur PostgreSQL
local, application des migrations Prisma, puis amorçage de l'**état de
production** de la boutique (`prisma/seed.ts`) : les catégories, les comptes,
les permissions, la caisse, les réglages et les charges — **aucun produit**,
**aucun client**, **aucun fournisseur**. Le catalogue de la boutique est
saisi par le gérant dans l'application (écran `/inventory`).

### 3.4 Construire et lancer

```bash
npm run build
npm run start
```

L'application est alors disponible sur `http://localhost:3000`. La page
`/login` sert l'écran de connexion.

> En développement, `npm run dev` lance le serveur de développement avec
> rechargement à chaud.

### 3.5 Le rôle de `scripts/db.sh`

Le dépôt embarque son propre PostgreSQL : `scripts/db.sh` est le **seul** point
de contact avec le serveur de base.

| Commande | Effet |
| :--- | :--- |
| `scripts/db.sh init` | Crée le cluster PostgreSQL dans `.pgdata/` (une seule fois) |
| `scripts/db.sh start` | Démarre le serveur sur `127.0.0.1:5432` |
| `scripts/db.sh stop` | Arrête le serveur |
| `scripts/db.sh status` | Affiche l'état du serveur |
| `scripts/db.sh reset` | Supprime le cluster (données comprises) — refaire `init` ensuite |

> Après **tout** `npm run db:reset`, le serveur doit être **redémarré** :
> `scripts/db.sh start`, puis `npm run start` si l'application tourne.

### 3.6 Vérifier que tout est en place

```bash
npm run db:verify      # 138 contrôles sur la base, face au CDC §14
npm test                # suite de tests
npm run quality:all    # garde-fous de recette
```

---

## 4. Comptes de démonstration

Ces comptes sont créés par le **seed** (`prisma/seed.ts`). Ils servent à
**découvrir** l'application.

| Rôle | Nom | Identifiant | Code PIN | Mot de passe |
| :--- | :--- | :--- | :---: | :--- |
| `ADMIN` | Admin Kwamé | `admin@kwame.cm` | `1234` | `Admin@2026` |
| `MANAGER` | Marie Fotso | `marie@kwame.cm` | `1111` | — |
| `CASHIER` | Jean Bikoi | `jean@kwame.cm` | `2222` | — |

> ⚠️ **Ce sont des comptes de démonstration.** Les codes PIN et le mot de
> passe **doivent être changés avant toute mise en production** (écran
> `/admin/users`, puis « Réinitialiser le PIN » et « Réinitialiser le mot de
> passe »). Le mot de passe n'existe que pour l'`ADMIN` : c'est l'identifiant
> de connexion par e-mail.
>
> Le seed amorce **un compte par rôle** : les autres employés se créent dans
> `/admin/users` (rôle, PIN, langue).

---

## 5. Les commandes du projet

### 5.1 Application

| Commande | Effet |
| :--- | :--- |
| `npm run dev` | Serveur de développement (rechargement à chaud) — `next dev --webpack` |
| `npm run build` | Build de production — `prisma generate && next build --webpack` (le drapeau **explicite** `--webpack` est imposé par le garde-fou § 4.1 n° 8 du CDC : le Service Worker est produit **au build** ; la génération du client Prisma **précède** la compilation) |
| `npm run start` | Démarre l'application servie par le build de production |
| `npm run lint` | ESLint — doit sortir à **0 erreur / 0 avertissement** |
| `npm run typecheck` | TypeScript strict (`tsc --noEmit`) — doit sortir à **0 erreur** |

### 5.2 Base de données

| Commande | Effet |
| :--- | :--- |
| `npm run db:up` | Démarre PostgreSQL, applique les migrations, amorce les données |
| `npm run db:deploy` | Applique les migrations Prisma |
| `npm run db:migrate` | Crée une migration à partir du schéma |
| `npm run db:generate` | Régénère le client Prisma |
| `npm run db:seed` | (Ré-)amorce l'état de production (sans produit, sans client, sans fournisseur) |
| `npm run db:seed:demo` | Charge le **catalogue de démonstration** (20 produits, 7 lots) — pour la recette |
| `npm run db:purge-demo` | Purge le catalogue de démonstration — retour à l'état de production |
| `npm run db:reset` | Réinitialise la base (migrations + seed) |
| `npm run db:studio` | Explorateur de données Prisma Studio |
| `npm run db:validate` | Valide le schéma Prisma |
| `npm run db:verify` | Contrôle la base face au CDC §14 — **86 contrôles** (état de production) |
| `npm run db:verify:demo` | Contrôle le catalogue de démonstration — **20 contrôles** |

### 5.3 Tests

| Commande | Effet |
| :--- | :--- |
| `npm test` | Suite de tests (Vitest) |
| `npm run test:quality` | Preuves unitaires des règles du garde-fou `quality:code` |

### 5.4 Les garde-fous de recette

Le projet embarque **huit** garde-fous automatisés. Ils échouent avec un code
de sortie **1** dès qu'une règle du cahier des charges régresse.

| Commande | Ce qu'il contrôle |
| :--- | :--- |
| `npm run quality:todos` | **Zéro** marqueur de chantier dans le code livré (`NFR-05`, `AC-14`) |
| `npm run quality:coverage` | Les **138** exigences du CDC sont routées vers une preuve, et chaque fichier cité existe (**205** fichiers de preuve cités, **205** présents) |
| `npm run quality:security` | Actions sensibles, traçabilité d'audit, journal **append-only** (`SEC-01`…`SEC-05`) |
| `npm run quality:a11y` | Cibles tactiles ≥ 48 px, contrastes AA, structure « une main » (`NFR-07`, `UI-07`) |
| `npm run quality:code` | Type dynamique, instructions de débogage, désactivation de règles, code mort résiduel (`NFR-05`) |
| `npm run quality:deadcode` | Audit du code mort : **613** modules, **2 054** exports, **525** sans consommateur, **0** code mort |
| `npm run quality:docs` | **Cette documentation décrit le code livré** : routes citées, commandes, clés d'interface, parité des deux guides, routes servies, liens |
| `npm run quality:actions` | **Manifeste d'actions partagé** : tout composant client exposant un module `"use server"` est audité, et toute action exposée qui n'écrit pas sans relire session et permission **côté serveur** est signalée (`SEC-01`, `SEC-04`) |

> **La chaîne unique qui rejoue tout** — les **huit** garde-fous, dans cet
> ordre :
>
> ```bash
> npm run quality:all
> ```
>
> `quality:all` enchaîne `quality:todos` → `quality:coverage` →
> `quality:security` → `quality:a11y` → `quality:code` →
> `quality:deadcode` → `quality:docs` → `quality:actions`, et sort en **0** si
> — et seulement si — les huit sont au vert. **Aucun garde-fou du dépôt ne
> reste hors de la chaîne.**

### 5.5 Rejouer toute la recette

```bash
npx tsc --noEmit && npm run lint && npm run build && npx prisma validate \
  && npm test && npm run test:quality && npm run quality:all \
  && npm run db:verify && npm ls && npm ls --all && npm audit
```

> **Protocole** : après `npm run build`, redémarrer le serveur
> (`npm run start` dans un autre terminal) ; après tout `npm run db:reset`,
> le redémarrer également. La base doit être démarrée
> (`scripts/db.sh status`).

---

## 6. Architecture en un coup d'œil

```
┌──────────────────────────────────────────────────────────────┐
│  Navigateur — PWA (Serwist)                                  │
│  ├─ Coquille mise en cache (Service Worker, /sw.js)          │
│  ├─ Catalogue local hors-ligne (Dexie / IndexedDB)           │
│  └─ Interface tactile FR/EN (next-intl)                      │
└───────────────┬──────────────────────────────────────────────┘
                │ Server Actions (écritures) / RSC (lectures)
┌───────────────▼──────────────────────────────────────────────┐
│  Next.js 16.4.6 — App Router                                 │
│  ├─ 23 pages servies (src/app/**/page.tsx)                   │
│  ├─ Middleware : route → permission (src/middleware.ts)      │
│  ├─ Journal d'audit append-only (tx.auditLog.create)         │
│  └─ Reçu ESC/POS, relance WhatsApp, exports CSV/PDF          │
└───────────────┬──────────────────────────────────────────────┘
                │ Prisma
┌───────────────▼──────────────────────────────────────────────┐
│  PostgreSQL 16 embarqué (.pg/ + .pgdata/)                    │
│  └─ Vente + stock + paiement dans UNE seule transaction      │
└──────────────────────────────────────────────────────────────┘
```

| Couche | Choix | Pourquoi |
| :--- | :--- | :--- |
| **Framework** | Next.js 16.4.6, App Router, Server Components | Rendu serveur par défaut ; le HTML des pages métier n'est pas mis en cache |
| **Écritures** | **Server Actions** exclusivement | Jamais de SQL artisanal : les règles, les permissions et la trace d'audit passent par un seul chemin |
| **Base** | Prisma 5 + PostgreSQL 16 embarqué | Montants en `Decimal(12, 2)` — jamais en flottant ; base locale, sans serveur à héberger |
| **Hors-ligne** | Dexie (IndexedDB) + Serwist | Catalogue, ventes en attente et synchronisation ; le Service Worker ne sert **que** la coquille |
| **PWA** | Manifeste + icônes PNG 192/512/`maskable` | Installation sur Android, `start_url` sur la caisse, thème OLED |
| **Internationalisation** | next-intl, **français par défaut** | Bascule instantanée par cookie, sans rechargement de page |
| **Sécurité** | Journal d'audit **append-only** | Aucune route d'écriture ni de suppression ; toute action sensible est tracée dans la **même transaction** que l'opération métier |
| **Typographie** | TypeScript `strict` + `noUncheckedIndexedAccess` | Aucun `any` implicite ; le code mort est audité par un garde-fou |

### 6.1 Les routes servies

| Route | Rôle | Permission |
| :--- | :--- | :--- |
| `/` | Accueil public | — |
| `/login` | Connexion par PIN ou e-mail | — |
| `/switch-cashier` | Changement de caissier | session |
| `/unauthorized` | Page « accès refusé » | session |
| `/pos` | Terminal de vente | `checkout` |
| `/pos/shift` | Ouverture, mouvements, clôture à l'aveugle | `cashClose` |
| `/pos/refunds` | Remboursements | `checkout` |
| `/reports/shifts` | Historique des shifts | `reports` |
| `/reports/shifts/[id]` | Rapport Z | `reports` |
| `/reports/shifts/print` | Vue imprimable de l'historique des shifts (PDF par la voie du navigateur) | `reports` |
| `/reports/sales` | Journal des ventes — filtres, pagination, export CSV | `reports` |
| `/reports/sales/[id]` | Fiche d'une vente (lecture seule) | `reports` |
| `/reports/sales/print` | Vue imprimable du journal des ventes (PDF par la voie du navigateur) | `reports` |
| `/inventory` | Produits, lots, packs, pertes, inventaire | `stock` |
| `/inventory/movements` | Grand livre du stock | `stock` |
| `/inventory/movements/print` | Vue imprimable de l'historique des mouvements (PDF par la voie du navigateur) | `stock` |
| `/inventory/batches/print` | Vue imprimable des lots et des alertes de péremption (PDF par la voie du navigateur) | `stock` |
| `/suppliers` | Fournisseurs, bons de commande, dettes | `purchases` |
| `/suppliers/print` | Vue imprimable des fournisseurs, des bons de commande et des dettes (PDF par la voie du navigateur) | `purchases` |
| `/customers` | Carnet clients et dettes | `debts` |
| `/customers/[id]` | Historique client (lecture) | `debts` |
| `/customers/print` | Vue imprimable du carnet clients et des dettes clients (PDF par la voie du navigateur) | `debts` |
| `/customers/[id]/print` | Vue imprimable de l'historique client (PDF par la voie du navigateur) | `debts` |
| `/debts` | Vue dettes + encaissement d'un remboursement | `debts` |
| `/admin/users` | Comptes et employés | `management` (écriture : `users`) |
| `/admin/users/print` | Vue imprimable des comptes (PDF par la voie du navigateur) | `users` |
| `/admin/roles` | Matrice des permissions | `users` |
| `/admin/roles/print` | Vue imprimable de la matrice des permissions (PDF par la voie du navigateur) | `users` |
| `/admin/registers` | Caisses — console de consolidation (état, CA encaissé, shifts, dernier fond déclaré) et création, renommage, désactivation, réactivation | `cashRegisters` |
| `/admin/expenses` | Dépenses et contre-passation | `management` |
| `/admin/expenses/print` | Vue imprimable du registre des dépenses (PDF par la voie du navigateur) | `management` |
| `/admin/audit` | Journal d'audit (lecture seule) | `management` |
| `/admin/audit/print` | Vue imprimable du journal d'audit filtré et du rapport d'anomalies (PDF par la voie du navigateur) | `management` |
| `/admin/settings` | Paramètres de la boutique | `settings` |
| `/analytics` | Tableau de bord | `reports` |
| `/analytics/print` | Rapport imprimable du tableau de bord | `reports` |

Adresses techniques servies : `/api/auth/[...nextauth]` (Auth.js),
`/manifest.webmanifest` (manifeste PWA) et `/sw.js` (Service Worker).

> `[id]` désigne un **segment dynamique** de l'App Router : la route réelle
> se lit `/customers/` suivi de l'identifiant du client.

---

## 7. Le design system « claymorphic modernisé »

> **Ce qu'est cette section.** Le design system livré est celui de l'amendement
> CDC **`v2.32`** (« design system — claymorphic modernisé », § 4.3),
> **ratifié et appliqué le 20/12/2026**. Il **conserve l'identité** du projet —
> « Claymorphism 3D », visuels **WebP** pré-rendus, palette de marque
> `#059669` / `#F59E0B` / `#09090B` — et en **change le mécanisme** : la
> profondeur passe du **plan** et de la **bordure**, plus de l'ombre double à
> liseré blanc interne. Le dossier de référence est
> [`docs/DESIGN_AUDIT.md`](docs/DESIGN_AUDIT.md) ; la passe finale (spécification
> **telle qu'elle a été implémentée**) y est au § 13.

### 7.1 Les huit mécanismes

| # | Mécanisme | Ce qui est livré | Où |
| :--- | :--- | :--- | :--- |
| 1 | **Plans de surfaces** | **6** rôles nommés : `bg` · `surface-1` · `surface-2` · `surface-sunken` · `surface-raised` · `overlay` | `src/app/globals.css` (jetons `--surface-*`) · `tailwind.config.ts` (utilitaires `surface-*`) |
| 2 | **Bordures** | **3** rôles : `border-subtle` · `border-default` · `border-strong`, teinte froide `220`, **1 px** partout | `src/app/globals.css` (jetons `--border-*`) |
| 3 | **Élévation** | **3** niveaux : `elev-1` · `elev-2` · `elev-3` — **aucun** liseré blanc interne | `src/app/globals.css` (jetons `--elev-*`) · `tailwind.config.ts` (`shadow-elev-*`) |
| 4 | **Typographie** | **6** rôles : `display` 30/36 · `title` 20/28 · `heading` 16/24 · `body` 15/22 · `label` 13/18 · `caption` 12/16, avec `tracking` | `src/app/globals.css` (classes `type-*` de la couche `components`) |
| 5 | **Rayons** | **5** valeurs **par rôle** : `r-control` 12 px · `r-field` 10 px · `r-card` 16 px · `r-dialog` 20 px · `r-pill` 9999 px | `src/app/globals.css` (jetons `--r-*`) · `tailwind.config.ts` (`rounded-control` … `rounded-pill`) |
| 6 | **États** | `hover` · `active` · `focus-visible` · `disabled` systématiques ; focus = **anneau 2 px** + **halo 4 px**, en **règle globale unique** | `src/app/globals.css` (`:focus-visible`) |
| 7 | **Mouvement** | **3** durées : `fast` 120 ms · `base` 180 ms · `slow` 240 ms, **une seule** courbe d'entrée ; `prefers-reduced-motion` ⇒ durée nulle | `src/app/globals.css` (jetons `--dur-*`, `--ease-*`) |
| 8 | **Densité** | **2** modes : `comfortable` **48 px** (défaut) · `compact` **36 px** — le mode compact **n'est jamais** appliqué à une cible tactile | `src/app/globals.css` (`[data-density]`) |

### 7.2 Les cinq patterns livrés

| Pattern | Ce que c'est | Où c'est implémenté |
| :--- | :--- | :--- |
| **Tuile KPI** | chiffre clé + libellé + sparkline + précision | `src/components/analytics/pattern-kit.tsx` (`KpiTile`, `Sparkline`) · `src/components/pos/pos-kpi-tile.tsx` · `src/components/inventory/inventory-kpi.tsx` |
| **Squelette de chargement** | forme de la future donnée | `src/components/ui/skeleton.tsx` (`Skeleton`) · `src/components/analytics/pattern-kit.tsx` (`SkeletonRows`) |
| **État vide illustré** | visuel + titre + action | `src/components/analytics/illustrated-empty-state.tsx` · `src/components/admin/illustrated-empty-state.tsx` · `src/components/inventory/inventory-empty-state.tsx` · `src/components/pos/pos-empty-state.tsx` |
| **Toast** | confirmation non bloquante, coin bas-droit, `role="status"`, auto-fermeture | `src/components/ui/toast.tsx` (provider **unique**, monté par le shell) · `src/components/pos/pos-toast.tsx` |
| **En-tête de tableau collant** | `thead` `sticky` dans une zone de défilement bornée | **11** composants : journal d'audit, journal d'audit des comptes, rapport d'anomalies, matrice des rôles, comptes, mouvements de stock, bons de commande, dépenses, remboursements, shifts, Rapport Z |

### 7.3 Les primitives

**12** primitives dans `src/components/ui/**` — `button` · `card` · `input` ·
`select` · `dialog` · `badge` · `separator` · `label` · `skeleton` ·
`pin-pad` · `amount` · `reveal` — auxquelles la phase 10 a ajouté la
**13ᵉ** primitive, `toast` (`src/components/ui/toast.tsx`), en `P10.3`.

> **Les `12` primitives de `P10.1` et la `13ᵉ` de `P10.3` portent toutes les
> mêmes garanties** : `min-h-touch` **et** `min-w-touch` (48 px), états
> systématiques, rayons et plans **par rôle**, chiffres **tabulaires** pour
> les montants (`UI-04`).

### 7.4 Ce qui reste à valider — deux points, non simulés

| Point | Nature | Ce qui est fait | Qui |
| :--- | :--- | :--- | :--- |
| **Validation perceptive** | La refonte se juge « plus moderne et attrayant » **sur poste réel** : `/pos` et `/inventory`, **en plein soleil** et **en intérieur**. Le projet ne comporte **aucun navigateur piloté** (`D17` de `P5.1` interdit d'en ajouter une dépendance) : cette validation **n'est pas simulable** | **Consignée comme réserve entière** — `docs/RECETTE.md` § 4.13 et § 6 · `docs/ACCESSIBILITE.md` § 8 · `docs/SIGNOFF.md` § 3.6 | **Chef de projet** (revue perceptive) · **Recetteur** (relevé) |
| **`AN-P10.6-2`** — les **16** `text-destructive` restants (rouge d'erreur **en texte** sur les surfaces OLED) | **≤ 4,15:1**, sous le seuil **4,5:1** du texte en Mode ENEO (**4,15:1** sur le fond · **3,87:1** sur la carte · **3,10:1** sur le plan 2). En thème clair, le même rôle est **conforme**. Valeur **pré-existante** : le jeton `--destructive` OLED est **inchangé** depuis `P5.3` | **Consigné, non corrigé** : le correctif minimal est l'**échange de classe** `text-destructive` → `text-destructive-text` (le rôle existe depuis le **2026-12-21** : **6,76:1** sur le fond OLED). Hors du périmètre de cette passe — `docs/SIGNOFF.md` § 3.8 | **Architecte** (arbitrage) |

### 7.5 La dette React 19 — supportée, traitée hors fenêtre de migration

Deux constructions de React 18 sont **dépréciées** en React 19 — sans être
**supprimées**, et **sans aucun changement de comportement** ni de résultat de
test. Elles sont **consignées**, pas corrigées : le CDC `v2.30` § 4.2 (règle 3)
les classe en **dette** à traiter hors fenêtre de migration.

| Construction dépréciée | Portée **mesurée** | Où | État |
| :--- | :--- | :--- | :--- |
| `forwardRef` | **9** fichiers | `src/components/ui/**` (`amount`, `badge`, `button`, `card`, `dialog`, `input`, `label`, `select`, `separator`) | **supportée** en React 19 — `ref` y est une prop ordinaire ; le passage à la forme moderne est une **correction facultative**, hors périmètre livré |
| `<Context.Provider>` | **7** éléments distincts | **5** dans `src/components/pos/**` (`pin-manager`, `pos-selection`, `pos-payment`, `pos-cart`, `pos-tickets`) · **2** dans `src/components/offline/**` (`offline-sync`, `offline-catalog`) | **supportée** en React 19 — la forme `<Context value={…}>` est possible ; le passage à la forme moderne est une **correction facultative**, hors périmètre livré |

> **Ce que la migration React 19 a réellement changé** : la **sémantique** de
> `startTransition(async …)` — en React 19, la transition **reste en attente**
> jusqu'à la résolution de la promesse, l'indicateur « en cours » reste donc
> affiché un peu plus longtemps. C'est un **changement d'affichage** mesuré et
> consigné par le sous-lot `P9.5`, pas une régression. Aucun de ces fichiers
> n'a été modifié par la phase 10.

### 7.6 La modale de ligne — ce qui est **prouvé**, ce qui reste **à voir**

> **Ce que cette section est.** La **modale de ligne** du panier (quantité ·
> remise · note) a été **refondue** et rendue **fonctionnelle** en phase 12
> (`P12.1`), puis le **domaine** a été **durci** : la remise de ligne ne peut
> plus produire un **total de ligne négatif**, quelle que soit la voie
> (`P12.2`). Elle est enfin devenue une **vraie modale centrée** — voile en
> fond, fond **inerte**, focus **piégé** (`P12.3`) — et la passe de recette
> `P12.4` a **recalé** les preuves et **durci** le garde-fou d'accessibilité.
> Ce qui suit est **établi** par la machine ; ce qui ne l'est pas
> est **nommé**.

| Point | Ce qui est établi | Ce qui reste |
| :--- | :--- | :--- |
| **Les 9 défauts de la modale** | **9** défauts corrigés et **prouvés** — `src/lib/__tests__/p12-line-popover.test.ts` (**23** cas) : confirmation de l'application · validation locale de la remise · pas de quantité **adapté à l'unité** · **bornure** dans la fenêtre (hauteur `100dvh`, défilement interne) · aides et états **annoncés** · clic dans la modale **ne la ferme plus** · modale **sous** le PIN Manager · **une seule** action primaire · **centrée** et **modale** (`role="dialog"`, `aria-modal="true"`, voile, fond **inerte**, focus **piégé**) | — |
| **Le durcissement du domaine** | une **seule** porte de garde décide de la validité d'une remise de ligne (`src/lib/pos-cart.ts:1429-1438`) : aucune voie — modale, swipe, ticket repris — ne produit de total **négatif**. Le seuil de **10 %** et le PIN Manager sont **inchangés** — `src/lib/__tests__/p1-cart-line-discount-cap.test.ts` (**6** cas) | — |
| **L'accessibilité de la modale** | les **12** cibles (9 `Button` · 2 `Input` · 1 `textarea`) sont **mesurées** et **conformes** (≥ **48 px**, contrastes AA sur les **4** surfaces réelles, focus **non annulé**) ; le clavier (`+` / `−`, `Entrée`, `Échap`) et l'**annonce** du dialogue sont **exigés** par le garde-fou `npm run quality:a11y`, qui exige désormais l'**attribut réel** `aria-modal="true"` **dans la balise** du dialogue (le **faux vert** d'une simple mention de commentaire est éliminé) | le **rendu réel** de la modale **centrée** (voile visible, boîte centrée, superposition du PIN Manager, défilement interne), le **piégeage effectif** du focus et la **restitution** du focus à la ligne se relèvent **sur poste réel** : le projet ne comporte **aucun navigateur piloté** (`D17` de `P5.1`) — réserve `AN-P12.4-1` |

> **Ce n'est pas une réserve de conformité.** Elle porte sur l'**ergonomie**,
> pas sur les seuils : la revue perceptive de la phase 10 (§ 7.4) couvre déjà
> le même geste humain. Détail : `docs/RECETTE.md` § 4.17 ·
> `docs/ACCESSIBILITE.md` § 7.7 · `docs/SIGNOFF.md` § 3.12.

---

## 8. La documentation

### 8.1 Guides d'usage

| Document | Contenu |
| :--- | :--- |
| [Guide du caissier (FR)](docs/GUIDE_CAISSIER_FR.md) | Le parcours complet du caissier : connexion PIN, shift, grille et scan, panier, ticket suspendu, remise > 10 % et PIN Manager, encaissement multi-modes, fidélité, reçu et WhatsApp, remboursement, ENEO, hors-ligne, bascule de langue, dépannage |
| [Guide du caissier (EN)](docs/GUIDE_CAISSIER_EN.md) | Le **même guide en anglais**, structurellement identique — c'est la traduction de la version française, pas un second document |
| [Guide de l'administrateur](docs/GUIDE_ADMIN.md) | Comptes et permissions, stock et lots, fournisseurs, clients et dettes, dépenses, tableau de bord, Rapport Z, journal d'audit, paramètres, exploitation et sauvegardes |
| [Guide de déploiement (Vercel)](docs/DEPLOIEMENT_VERCEL.md) | La mise en ligne pas à pas : variables d'environnement, base PostgreSQL managée (URL directe pour les migrations, URL poolée pour le runtime), **17** migrations, commande de build, amorçage et changement des identifiants par défaut, vérifications après déploiement, installation PWA sur Android, dépannage et checklist de mise en production |

### 8.2 Dossiers de recette

| Document | Contenu |
| :--- | :--- |
| [Journal de recette](docs/RECETTE.md) | L'état des **16** critères `AC-01` → `AC-16`, la preuve rejouée pour chacun, les anomalies constatées et les réserves à lever |
| [Protocole de recette terrain](docs/RECETTE_TERRAIN.md) | La grille **exécutable** à faire remplir sur un poste réel pour produire la preuve des **2** réserves de terrain (`AC-01` geste humain d'une vente · `AC-13` installation PWA et lancement hors-ligne sur Android) |
| [Matrice de couverture](docs/COUVERTURE.md) | Les **138** exigences du CDC, chacune routée vers un fichier de test, une preuve HTTP ou une démonstration de phase |
| [Durcissement](docs/DURCISSEMENT.md) | L'inventaire des **actions sensibles** et de leurs traces d'audit, et le garde-fou `quality:security` |
| [Manifeste d'actions](docs/MANIFESTE_ACTIONS.md) | L'audit du **manifeste d'actions partagé** : les **35** composants clients qui exposent un module `"use server"`, les **59** actions concernées, et la preuve que chacune relit session et permission côté serveur |
| [Performance](docs/PERFORMANCE.md) | Les **mesures** de performance : ajout au panier, recherche sur 1 000 produits, cycle serveur d'une vente — et ce qui n'est pas mesurable ici |
| [Accessibilité](docs/ACCESSIBILITE.md) | Les **334** cibles tactiles relevées (**327** conformes), les **48** couples de contraste mesurés (**24** par thème), et ce qui relève de l'ergonomie humaine |
| [Qualité](docs/QUALITE.md) | Les sept contrôles du garde-fou `quality:code`, l'audit du code mort, l'hygiène des dépendances et l'analyse du risque résiduel |
| [Dossier de design](docs/DESIGN_AUDIT.md) | L'**audit de design** de la phase 10 : les **3** directions arbitrées, la spécification cible, et — au § 13 — la **passe finale** : la spécification **telle qu'elle a été implémentée**, l'inventaire des **5** patterns livrés et le **delta réel** |
| [Dossier de sign-off](docs/SIGNOFF.md) | L'état des **16** critères, les **2** réserves et les **5** réserves terrain, le risque résiduel accepté et le **bloc de signature vide** |
| [Revalidation de la pile livrée](docs/REVALIDATION_P9_7.md) | Le relevé du **20/12/2026** sur la pile `next@16.4.6` : les invariants re-mesurés un par un, la campagne de preuve, et l'état des **2** réserves de terrain |
| [Cadrage de la migration `next` 16.x](docs/MIGRATION_CADRAGE.md) | Le relevé **daté du 12/12/2026** : les deux arbitrages (`webpack` / `middleware`) et les invariants gelés qui ont servi de base de comparaison |
| [Dossier de décision « migration `next` 16.x »](docs/MIGRATION_NEXT_16.md) | Le relevé **daté du 12/12/2026** : ce qui casse, le coût de revalidation mesuré et la recommandation de version |

---

## 9. Limites connues

### 9.1 Les cinq réserves de recette terrain

Ces points **ne sont pas mesurables par une requête HTTP** : l'outillage du
projet ne comporte aucun navigateur piloté. Ils doivent être confirmés **sur
un poste réel**.

| Réserve | Ce qui reste à prouver | Où | Qui |
| :--- | :--- | :--- | :--- |
| `NFR-01` + `CTX-08` | **60 FPS** sur smartphone d'entrée de gamme | Poste Android réel | Recette terrain |
| `FCT-901` | **Installation de la PWA** sur un poste Android réel | Poste Android réel | Recette terrain |
| `FCT-902` | **Lancement hors-ligne** après coupure brutale du réseau | Poste Android réel | Recette terrain |
| `NFR-02` | **Persistance hors-ligne** : 5 ventes synchronisées sans perte, sur poste réel | Poste Android réel | Recette terrain |
| `AC-01` + `AC-13` | **Geste humain** chronométré (< 30 s) et installation PWA | Poste de caisse réel | Recette terrain |

> Les **deux** seuils mesurables de `NFR-01` sont **tenus** : ajout au panier
> < 100 ms (médiane **0,004 ms**) et recherche < 200 ms sur 1 000 produits
> (médiane **9,45 ms**). Ces mesures ont été **rejouées** le **2026-11-30** :
> **0,003 ms** et **4,95 ms** de médiane, pour les mêmes verdicts. Le
> **60 FPS**, lui, ne s'observe que dans un moteur de rendu réel — aucun
> chiffre n'est avancé à ce sujet.
>
> **État des deux réserves `AC` après la migration.** Le **relevé de terrain**
> sur l'ancienne pile (`next@14.2.35`) **n'a jamais été produit** : le poste
> n'était pas instrumenté. La **base de comparaison « avant »** manque donc
> sur `AC-01` et `AC-13`. La **méthode** de relevé est **décidée** depuis le
> **2026-12-2026** : **option A** — les **deux** réserves sont relevées sur la
> **pile livrée** (`next@16.4.6` + React 19.3.1), l'**option B** (campagne de
> terrain sur l'ancienne pile) est **écartée**. Le fondement est **chiffré** :
> `AC-13` n'a jamais eu de « avant » (réserve ouverte depuis `P6.1`), le volet
> **machine** de `AC-01` est **gelé et re-mesuré** (cycle serveur
> **132,3 → 247,8 ms** de médiane, recherche **52,0 → 81,7 ms**, marge `AC-01`
> **29 705,4 → 29 445,3 ms**), et le volet **humain** du geste est
> **indépendant** de la version du framework. Les deux réserves restent
> **entières** — la **levée** reste une **décision humaine**. Voir
> [le dossier de sign-off](docs/SIGNOFF.md) § 3.1 et § 3.1.1, et
> [le journal de recette](docs/RECETTE.md) § 4.11.1.

### 9.2 La réserve d'ergonomie `AN-P6.2BIS-1` — **levée**

L'écran `/debts` **n'est plus** un écran de lecture : l'encaissement d'un
remboursement de dette s'y fait **sans quitter l'écran**, par la **même** action
que le carnet `/customers` (module `"use server"` dédié
`src/server/customers/debt-payment-actions.ts`, **injecté par la page**). La
cause racine — un composant client qui importait le module d'actions, d'où le
chunk d'actions commun entre les deux écrans — est **supprimée** ; l'accès
n'est pas élargi (la permission `debts` reste celle qui garde l'écran).
Réserve **levée** par le sous-lot `P7.2` (preuve `P72` **6/6**). Détail dans
[le guide de l'administrateur](docs/GUIDE_ADMIN.md) et dans
[le journal de recette](docs/RECETTE.md).

### 9.3 Le risque résiduel `next@14.2.35` — **levé** par la migration `next@16.4.6`

> **Ce que ce paragraphe décrit.** Il décrivait, jusqu'au **20/12/2026**, un
> risque **assumé**. La migration de pile décidée par le chef de projet a été
> **exécutée** (phase 9 : `P9.3` → `P9.8`) : la pile **livrée** est désormais
> **`next@16.4.6` + React 19.3.1**, et c'est la pile **imposée** par le CDC
> depuis `v2.30` (§ 4). La revalidation complète est consignée dans
> [le relevé du 20/12/2026](docs/REVALIDATION_P9_7.md).

- **Les 2 vulnérabilités runtime de `next@14.2.35` sont fermées** :
  `npm audit` ne remonte **plus aucun avis** sur le paquet `next`.
- `npm audit` remonte encore **4** vulnérabilités — **aucune n'est exposée à
  l'exécution** : `cross-spawn@7.0.6` (**critique**) est une dépendance de
  **développement** tirée par `eslint`, et son avis ne vise que **Windows**
  (le déploiement est **Linux**) ; `semver` et `@serwist/next@9.5.15`
  (**modérées**) ne sont atteintes qu'au **build** (pipeline PWA) ; et
  `minimatch@11.0.9` (**faible**) n'est atteinte qu'au **build** et par des
  outils de **développement** — le serveur du POS **n'exécute jamais** de
  recherche de motifs.
- **Ce qui reste borné, ce n'est plus le paquet : c'est le framework.** La
  famille « **déni de service non authentifié** » sur les Server Components /
  Server Actions subsiste au niveau du framework, et reste **bornée** par les
  **deux** bornes du § 8.3.1 et par le **refus de méthode** — le risque est
  **réduit**, non **supprimé**.

#### 9.3.1 La surface d'attaque locale est **bornée** (sous-lot `P7.5`, re-mesurée sous `next@16.4.6`)

Le POS tourne sur le **réseau local** de la boutique : un appareil de ce réseau
peut interroger le serveur **directement**, sans navigateur et sans session.
Le sous-lot `P7.5` a donc **borné** cette surface — le risque est **réduit**,
non supprimé :

| Borne | Porteur | Ce qu'elle arrête | Valeur |
| :--- | :--- | :--- | :---: |
| **Traitement** | `experimental.serverActions.bodySizeLimit` (`next.config.mjs`) | le corps qu'une Server Action accepte de **traiter** | **256 Kio** (262 144 o) |
| **Réception** | middleware (`src/middleware.ts`, sur l'en-tête `Content-Length`) | le corps que le serveur accepte de **charger en mémoire** | **1 Mio** |

- Les deux bornes sont **complémentaires** : la borne de réception arrête la
  requête **avant** la lecture du corps, la borne de traitement arrête
  l'**exécution** de l'action. L'ordre est intentionnel — une borne de
  réception *sous* la borne de traitement rendrait celle-ci inatteignable.
- **Ce que la pile livrée change, mesuré sous `next@16.4.6`** : la borne de
  traitement compare désormais une taille **en octets**
  (`Buffer.byteLength`), et non plus une longueur de caractères ; elle
  s'applique au **corps brut total**, `multipart` compris, et **pendant** la
  lecture (le framework **interrompt** le flux). Le seuil est **exact** :
  **262 144 octets acceptés**, **262 145 octets refusés**. Le refus reste
  **effectif** — l'action n'est pas exécutée, aucune écriture n'a lieu — mais
  son statut HTTP est toujours **`500`**, et non `413`.
- Les **route handlers** restent **sans aucune borne** : la nouvelle option
  `experimental.proxyClientMaxBodySize` (une borne *middleware/proxy*) n'est pas
  renseignée. Le point d'entrée non authentifié (le flux de connexion) reste
  donc couvert par la **seule** borne de réception.
- Un corps envoyé en **transfert par morceaux** (`Transfer-Encoding: chunked`)
  échappe à la borne de réception — mais il est désormais **borné par le
  framework pendant** la lecture : ce vecteur, qui était le **seul** non
  couvert, ne l'est plus que sur les **route handlers**.
- La valeur `256 Kio` est **calée sur le volume réel** des requêtes légitimes :
  le pire cas mesuré est de **43 814 octets** (panier de 120 lignes annotées),
  soit une marge de **5,98×**. Une borne plus basse casserait une vente en
  boutique — c'est le risque principal du lot, pas l'absence de borne.
- Les verbes que l'application **n'implémente pas** (`PUT`, `PATCH`, `DELETE`)
  sont **refusés en `405`** avec un corps **JSON** et l'en-tête `Allow` —
  **avant** toute lecture de session, donc **indépendamment** de la session
  et de la permission.
- **Ce qui reste non couvert** : sur un **route handler** — le point d'entrée
  de connexion — **aucune** borne du framework n'existe : un corps en
  **transfert par morceaux** y échappe à la borne de réception et y est lu
  **entièrement**. C'est le **seul vecteur non couvert** par le sous-lot, et il
  est désormais **limité aux route handlers**.

Les **deux** preuves (`p75-local-surface.test.ts` — 10 cas HTTP ;
`p75-surface-contract.test.ts` — 7 cas statiques) et le détail chiffre sont
dans [le journal de recette](docs/RECETTE.md) et
[le dossier de qualité](docs/QUALITE.md).

L'analyse complète, avec les chiffres et les identifiants d'avis, est dans
[le dossier de qualité](docs/QUALITE.md) et reprise dans
[le dossier de sign-off](docs/SIGNOFF.md).

### 9.4 Les réserves propres à la phase 10

| Réserve | Ce qui reste | Où | Qui |
| :--- | :--- | :--- | :--- |
| **Validation perceptive** de la refonte du design system | Juger « plus moderne et attrayant » **sur poste réel** : `/pos` et `/inventory`, **en plein soleil** et **en intérieur**. **Non simulable** — le projet ne comporte aucun navigateur piloté (`D17` de `P5.1`) | `docs/RECETTE.md` § 4.13 et § 6 · `docs/ACCESSIBILITE.md` § 8 | **Chef de projet** (revue) · **Recetteur** (relevé) |
| **`AN-P10.6-2`** — les **16** `text-destructive` restants (**≤ 4,15:1** sur les surfaces OLED, sous le seuil **4,5:1** du texte) | Un **arbitrage** : autoriser l'**échange de classe** `text-destructive` → `text-destructive-text` dans ces **16** occurrences (le rôle `--destructive-text` OLED vaut **6,76:1** sur le fond, **5,06:1** sur le plan 2) **ou** ajuster le seuil. Valeur **pré-existante** : le jeton `--destructive` OLED est **inchangé** depuis `P5.3` — **ce n'est pas une régression** | `docs/ACCESSIBILITE.md` § 8 · `docs/SIGNOFF.md` § 3.8 | **Architecte** |

> **Aucune** de ces réserves n'est levée, et **aucune** n'est simulée :
> ce sont des **décisions humaines**. Les **deux** réserves de terrain
> (`AC-01`, `AC-13`) restent **entières** au même titre.
>
> **L'écart `AN-P10.4-1` n'est plus une réserve** : le couple `border` /
> `surface-2` en OLED a été **corrigé** le **2026-12-21** (jeton `--border`
> OLED `240 5% 42%` → `240 5% 48%` ; le couple passe de **2,62:1** à
> **3,23:1** ≥ 3:1) et le garde-fou `npm run quality:a11y` le **mesure
> désormais** — **40** couples, **20** par thème, **0** anomalie. Il **sort
> donc des limites connues** de ce README (`docs/SIGNOFF.md` § 3.7).

### 9.5 Les limites propres à la **parité hors-ligne / en ligne** (phase 11)

> **Ce que cette section est.** L'audit de parité hors-ligne / en ligne
> ([`docs/PARITE_HORS_LIGNE.md`](docs/PARITE_HORS_LIGNE.md)) a **corrigé** les
> **11** écarts qui **faisaient perdre une vente** ou **trompaient le
> caissier** ; la passe finale (`P11.4`) les a **prouvés** (**59** cas de
> preuve ajoutés, campagne **46/46** verte). Les **limites** qui restent sont
> **consignées** ici — elles ne sont **ni levées** **ni simulées**.

| Limite | Ce qui reste | Pourquoi | Qui |
| :--- | :--- | :--- | :--- |
| **Le hors-ligne est limité au POS** | les **écrans de gestion** (`/customers`, `/debts`, `/inventory`, `/suppliers`, `/admin/*`, `/analytics`) **ne fonctionnent pas** hors-ligne : ils lisent la base au rendu | c'est le **cadre contractuel** : le CDC borne le précache au **shell + `/pos`** (§ 4.1 n° 1) et `FCT-902` ne porte que sur le **POS**. Le hors-ligne est un objectif **du POS**, pas de l'application | **Chef de projet** (si le périmètre change) |
| **La dégradation des écrans de gestion est explicite** | les **11 / 11** écrans de gestion ont une frontière d'erreur explicite (message « réseau indisponible » · **réessayer** · **aller à la caisse**) | le segment `analytics` est un segment **racine** : sa borne a été livrée dans la soirée du **21/12/2026** (`src/app/analytics/error.tsx`) et la preuve **échoue** si une borne disparaît — **écart `AN-P11.2` levé** | — |
| **Le risque résiduel d'idempotence** | une coupure réseau **pendant** l'appel serveur d'un encaissement ne dit pas si la vente a **atteint** le serveur. Le repli livré supprime la vente **perdue** (le caissier ne refait plus la vente), mais le serveur ne porte **aucune** clé d'idempotence sur une vente **en ligne** | `Sale.offlineLocalId` est la clé de la **synchronisation** : la porter sur une vente en ligne casserait le chemin en ligne. **Solution recommandée** : une **clé d'idempotence distincte** sur l'action de vente en ligne (UUID par tentative), qui **rejette** une répétition — c'est un **changement de schéma** (`prisma/**`, CDC § 12) — **écart `AN-P11.1`** | **Architecte** |
| **Le ticket suspendu reste impossible hors-ligne** | la suspension d'un ticket **écrit** en base n'est pas disponible hors-ligne | le CDC (§ 16.7 n° 5.6) énumère le périmètre hors-ligne du POS — « scan, panier, paiement, reçu, impression » — et le ticket suspendu **n'y est pas**. Le **brouillon** tient le ticket en cours et **survit** à la coupure : c'est un **écart assumé**, pas un défaut | **Architecte** (arbitrage produit) |
| **Le rendu et les durées hors-ligne ne sont pas mesurés** | le rendu du squelette, de l'état vide, du toast et des onglets désactivés ; le délai de rendu du catalogue local, de la 1ʳᵉ vente et du retour réseau | le projet ne comporte **aucun** navigateur piloté (`vitest.config.ts` : `environment: "node"`) : ces mesures exigent un **poste réel**. La **méthode de relevé** est écrite | **Recetteur** (relevé terrain) |

> **Ce qui est établi, et qui ne l'est pas.** **Établi** : la mécanique
> hors-ligne (`P51` **10** cas · `P52` **6** · `P53` **5**, rejoués dans la
> campagne **46/46**, `db:verify` **137/137** après **chacune**), le repli de
> l'encaissement, les trois états de l'indicateur, l'annonce de fin de
> synchronisation, l'historique local des refus, la dégradation explicite des
> écrans de gestion, et l'accessibilité tactile de la couche hors-ligne
> (**10** cibles mesurées, **0** anomalie). **Non établi** : le **rendu** et
> les **durées** sur poste réel, le **geste humain** de la vente (`AC-01`) et
> l'**installation PWA** (`AC-13`) — les **deux** restent **entières**.

### 9.6 Les limites propres à la **phase 13** (gestion des caisses)

> **Ce que cette section est.** La phase 13 (« gestion des caisses — postes de
> travail ») est **close** : son **interface**, son **domaine** et sa **preuve
> HTTP** sont livrés. Les **deux** points ci-dessous ne sont **ni levés** **ni
> simulés** — ils sont **institutionnels**, pas des défauts de code.

| Limite | Ce qui reste | Pourquoi | Qui |
| :--- | :--- | :--- | :--- |
| **La campagne de preuve n'est pas rejouée** | la campagne de `scripts/replay-proofs.sh` passe à **42** preuves opt-in et **47** itérations ; elle **doit** être rejouée **en entier** avant la signature | le runner est **rendu rejouable** (entrée `P137_HTTP_PROOF` ajoutée, inventaire recalé), mais le sous-lot de clôture **ne rejoue pas** la campagne : il ne modifie **aucun** code de production | **Architecte** (rejeu de la campagne) |
| **Le refus de l'action n'est pas observable au niveau HTTP** | l'appel **direct** d'une Server Action de caisse sans la permission est **refusé** (`403`, `{"error":"forbidden"}`) — **sans** création ni trace — mais le refus `{"ok":false,"code":"forbidden"}` **propre à l'action** ne l'est **pas** | la garde de **route** (middleware) s'applique **avant** la garde de l'**action**, et une Server Action n'est exécutable que depuis la page qui l'importe — dont la permission requise est **la même**. Le garde-fou de l'action est **conservé** dans les **4** actions et **relu** dans chacune | **Architecte** (arbitrage) |

> **Ce qui est établi par la machine.** La phase 13 est prouvée sur
> l'application **servie** : `src/lib/__tests__/p137-register-http-proof.test.ts`
> — **6/6** cas (console servie **200** et sa consolidation ; **403** sans la
> permission `cashRegisters` ; refus d'un appel **direct** sans la permission ;
> refus `register-name-taken` ; **clôture à l'aveugle proposée** sur le tiroir
> laissé ouvert par un autre caissier ; refus `cashier-shift-already-open` et
> refus `register-disabled`). L'état du seed est **restauré** :
> `npm run db:verify` → **138/138** avant **et** après. Détail :
> [le journal de recette](docs/RECETTE.md) § 4.21.

---

## 10. Licence et mentions

> **Licence non tranchée à ce jour — à définir par le maître d'ouvrage.**

Aucune licence n'a été décidée pour ce dépôt : ni licence logicielle, ni
clause de redistribution, ni tarification. Tant que le maître d'ouvrage n'a
pas tranché, **ce dépôt n'est pas censé être redistribué** et aucune
attribution de licence ne peut être déduite de son contenu.

Éléments factuels, sans interprétation :

- Le cahier des charges (`CAHIER_DES_CHARGES.md`) et les critères d'acceptation
  (`CRITERES_ACCEPTATION.md`) sont des **documents contractuels du projet** :
  ils n'ont pas été modifiés par les agents et ne le seront pas.
- Les comptes de démonstration, les codes PIN et les mots de passe du seed
  sont des **valeurs de démonstration** : ils doivent être changés avant toute
  mise en production.
- Le poste de caisse est déployé **sur le poste du commerçant**, sur un
  **réseau local** : l'application **n'est pas exposée à Internet**.
- Les polices embarquées (Inter) sont distribuées sous la licence SIL Open
  Font License ; leurs mentions sont dans `src/app/fonts/OFL.txt`.
