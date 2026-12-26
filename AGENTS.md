# AGENTS.md — Règles partagées de l'équipe KWAMÉ POS Super-App

> Ce fichier est injecté automatiquement dans **tous** les agents du projet
> (`opencode.json` → `instructions`). Il complète le cahier des charges — il ne le remplace jamais.

---

## 1. Source de vérité

- `CAHIER_DES_CHARGES.md` (**CDC v2.34**) fait **FOI**. Chaque exigence porte un identifiant
  unique : `RG-`, `FCT-`, `NFR-`, `UI-`, `I18N-`, `SEC-`, `CTX-`.
- En cas de doute : **appliquer la règle citée**, jamais une interprétation personnelle.
- Toute divergence avec le CDC est **remontée avant implémentation** (CDC §16.1 règle 5).
- Les fichiers contractuels (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`,
  `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`) ne sont **jamais** modifiés par un sous-agent.
  Toute demande de modification remonte à l'architecte, qui la soumet à validation humaine.
- `PLAN.md` et `SUIVI.md` sont la propriété exclusive de l'architecte.

## 2. Interdits absolus

| # | Interdit | Source |
| :--- | :--- | :--- |
| 1 | **Zéro placeholder**, zéro `// TODO`, zéro `FIXME`, zéro code mort | `NFR-05`, `AC-14` |
| 2 | TypeScript **strict** (`strict: true`, `noUncheckedIndexedAccess`) — aucun `any` implicite | `NFR-05` |
| 3 | Montants **jamais** en `Float` : `Decimal @db.Decimal(12, 2)` — `Float` réservé aux **quantités** | CDC §12 (correction v2.1), `RG-014` |
| 4 | Écritures base **exclusivement** via Server Actions / API routes — jamais de SQL artisanal | `NFR-03` |
| 5 | Opérations vente + stock + paiement dans **une seule transaction** (`$transaction`) | `RG-001`, `NFR-03` |
| 6 | `AuditLog` **append-only** : aucun `update`, aucun `delete`, aucun `deleteMany` sur ce modèle | `SEC-01` |
| 7 | Jamais de `git commit`, `git push`, `git reset --hard`, `rm -rf` — réservés à l'architecte | protocole |
| 8 | Jamais de modification d'un dépôt appartenant à un autre agent sans accord de l'architecte | anti-conflit |

## 3. Conventions techniques

| Sujet | Convention | Source |
| :--- | :--- | :--- |
| Devise | `formatFCFA()` — FCFA **sans décimales**, séparateur de milliers **espace insécable** (`15 000 FCFA`) | `RG-029` |
| i18n | `next-intl`, **fr** par défaut ; tout texte utilisateur via `useTranslations` / `getTranslations` | `I18N-01`…`I18N-03` |
| Catégories | `nameFr` + `nameEn` ; le **nom produit** est rendu tel que stocké (`Product.name`) | `I18N-04`, `§13.1` règle 8 |
| Reçu | Format §13.1 du CDC, **identique** à `TEMPLATE_RECU.md` — **42 colonnes / 42 tirets** | `FCT-407`, `§13.1` |
| Icônes PWA | **PNG** (192/512 + `maskable`) ; visuels 3D in-app en **WebP** | `UI-01`, `FCT-901`, `§4.1` |
| Service Worker | **Serwist** (`injectManifest`) — précache limité au shell, `NetworkFirst` + repli `/pos`, `NetworkOnly` sur POST, cache versionné par `buildId` | `§4.1` |
| Accessibilité | Cibles tactiles **≥ 48×48 px**, contrastes AA, utilisable à une main | `NFR-07` |
| Assets 3D | **WebP uniquement**, aucune illustration 3D comme icône d'installation | `UI-01`, `UI-02` |

## 4. Contrat de livraison d'un sous-agent

Tout sous-agent rend **obligatoirement** un rapport contenant :

1. **Tableau de traçabilité** : `ID exigence` → `fichier:ligne` → ce qui est implémenté.
2. **Commandes exécutées et résultats** : `npx tsc --noEmit`, `npm run lint`, `npm run build`,
   `npx prisma validate`, `npm test`, `npm run quality:todos` (recherche `TODO|FIXME|placeholder`
   sur le **code livré** — les `*.md` contractuels sont exclus : ils énoncent la règle,
   ils ne contiennent pas de code) → **0 occurrence attendue**.
3. **Écarts et points à valider** : tout écart au CDC est listé ici, jamais silently contourné.
4. **Non fait** : ce qui reste et la raison.

Un rapport sans ces 4 parties est rejeté par l'architecte.

## 5. Propriété des répertoires (anti-conflit d'écriture)

| Agent | Dépôts |
| :--- | :--- |
| `p1-socle` | `prisma/**`, `src/lib/**`, `src/i18n/**`, `src/components/ui/**`, `src/components/admin/**`, `src/app/(auth)/**`, `src/app/admin/**`, `src/app/api/auth/**`, `src/server/auth/**`, `src/server/users/**`, `src/middleware.ts`, `public/**`, `src/app/sw.ts`, `src/app/serwist.ts`, `src/app/serwist.json` |
| `p2-stock` | `src/app/(inventory)/**`, `src/server/stock/**`, `src/server/purchase/**`, `src/components/inventory/**` |
| `p3-caisse` | `src/app/(pos)/**`, `src/server/sales/**`, `src/server/cash/**`, `src/components/pos/**`, `src/app/api/pos/**` |
| `p4-client` | `src/app/(admin)/**`, `src/server/customers/**`, `src/server/analytics/**`, `src/app/api/admin/**`, `src/components/analytics/**` |
| `p5-offline` | `src/lib/offline/**`, `src/components/offline/**`, `src/server/offline/**` (+ `app/sw.ts` **sur accord de l'architecte**) |
| `p6-recette` | `tests/**`, `scripts/**` (hors `scripts/db.sh` et `scripts/verify-db.ts`), `docs/**`, `src/components/audit/**` |
| `architecte` | `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `opencode.json`, `.opencode/**`, `scripts/db.sh`, `scripts/verify-db.ts`, `prisma/**` |

> Un dépôt partagé (`app/sw.ts`, `prisma/seed.ts`) ne peut être modifié par un second agent
> **qu'après accord explicite de l'architecte**, consigné dans `SUIVI.md`.
>
> **Complément `P9.2` (18/12/2026)** : `src/components/audit/**` (auteur : `p6-recette`) et
> `src/components/analytics/**` (auteur : `p4-client`) n'étaient attribués à **aucun** dépôt —
> ambiguïté levée avant la phase 9, qui les touche (`P9.5` : `startTransition(async …)`).
>
> **Complément `P9.5` (19/12/2026)** : `src/components/customers/**` · `src/components/expenses/**`
> · `src/components/settings/**` n'étaient attribués à **aucun** dépôt — attribués à
> **`p4-client`** (auteur : phases `P4.1`, `P4.2a`, `P4.3`, `P4.3 bis`), conformément au
> précédent de `P9.1`.

## 6. Base de données locale

PostgreSQL 16 **embarqué** (aucun droit root requis) : binaires dans `.pg/`, cluster dans
`.pgdata/` — les deux sont ignorés par git. La variable `DATABASE_URL` vit dans `.env`
(git-ignoré) ; `.env.example` est la version versionnée.

| Action | Commande |
| :--- | :--- |
| Initialiser le cluster (une seule fois) | `PG_PASSWORD=kwame_dev_2026 scripts/db.sh init` |
| Démarrer le serveur | `scripts/db.sh start` |
| Arrêter le serveur | `scripts/db.sh stop` |
| État du serveur | `scripts/db.sh status` |
| Migrer + amorcer en une fois | `npm run db:up` |
| Appliquer les migrations | `npm run db:deploy` |
| Réamorcer les données | `npm run db:seed` |
| Vérifier la base face au CDC §14 | `npm run db:verify` |
| Explorateur de données | `npm run db:studio` |

- La base `kwame` est créée automatiquement par `prisma migrate dev` / `prisma migrate reset`.
- Le schéma `prisma/schema.prisma` est **verbatim** le bloc Prisma du CDC §12 : toute
  modification passe par une correction du CDC validée, puis une migration.
- Tout agent qui touche au schéma doit fournir une migration Prisma (`prisma/migrations/**`)
  et laisser `prisma validate` à 0 erreur.

## 7. Règle d'or

> Un sous-agent **n'écrit pas** dans `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`,
> `MASTER_PROMPT.md` ou `TEMPLATE_RECU.md`. S'il pense qu'une règle doit changer, il le
> **signale** dans son rapport : l'architecte prépare la modification et la soumet à validation.
