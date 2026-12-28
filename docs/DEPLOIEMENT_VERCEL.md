# 🚀 DÉPLOIEMENT SUR VERCEL — KWAMÉ POS SUPER-APP

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Guide de déploiement pas à pas sur [Vercel](https://vercel.com/) |
| **Version du projet** | CDC **`v2.36`** · Next.js **`16.4.6`** · React **`19.3.1`** · Prisma **`5.22.0`** |
| **Destinataire** | Le responsable du déploiement (maître d'ouvrage ou développeur) |
| **Date de rédaction** | 26/12/2026 |
| **Source** | Faits relevés dans le dépôt livré (dépôt de travail : `prisma/`, `src/`, `scripts/`, `package.json`, `next.config.mjs`) |

> **Ce guide ne se substitue à rien.** Il décrit **exactement** ce que le code livré attend de Vercel. Chaque étape renvoie au **fichier** du dépôt qui la justifie : rien n'y est affirmatif sans preuve.

---

## 0. En résumé

| | |
| :--- | :--- |
| **Ce qu'il faut** | ① un compte Vercel (gratuit suffit pour un test) · ② un dépôt **Git** (GitHub/GitLab/Bitbucket) contenant ce projet · ③ une base **PostgreSQL** managée · ④ **5 minutes** pour le premier déploiement, **20 minutes** pour un déploiement complet et vérifié |
| **Ce qui décide de la réussite** | **3 points** : le **build command** (`npm run build`, pas `next build`), la **base de données** (migrations appliquées **avant** la mise en service), les **variables d'environnement** (3 variables) |
| **Ce que ce guide ne fait pas** | il ne remplace ni la **recette terrain** (`docs/RECETTE_TERRAIN.md`) ni la **signature** du dossier de recette (`docs/SIGNOFF.md` § 7) |

---

## 1. Ce que le projet exige de Vercel (les **4** faits vérifiés)

### 1.1 Le build **doit** passer par `npm run build` — sinon la PWA est cassée

`package.json` impose `--webpack` — et fait générer le client Prisma **avant** la compilation :

```json
"build": "prisma generate && next build --webpack"
```

Pourquoi : le **Service Worker** est compilé **au build** par `@serwist/next` (stratégie `injectManifest`, `src/app/serwist.json` → `swDest: "public/sw.js"`). En `next@16`, `next build` **sans** `--webpack` utilise **Turbopack**, qui **ne supporte pas** `injectManifest` : le fichier `public/sw.js` **n'est pas produit** et l'application **n'est plus installable** (exigence `AC-13`, garde-fou § 4.1 n° 1 et n° 8).

> ⚠️ **Piège n° 1** — sur un projet **Next.js**, Vercel exécute le script `build` du `package.json` **s'il existe**, et **retombe sur `next build`** (donc Turbopack) **sinon** (documentation Vercel, « Configuring a Build », mise à jour du **15/12/2026**). Le piège est donc le **script `build` manquant ou renommé** : le repli sur `next build` produirait une PWA **cassée**. Et surtout : **n'écrasez pas** le Build Command par `next build` (étape 4).

### 1.1 bis Le dépôt Git doit porter **le code livré**

Vercel déploie **le commit que GitHub lui donne**. Si le dépôt Git est en retard sur la version livrée, Vercel construira **l'ancienne version** — et le build échouera avec une pile incohérente.

> 🔴 **Piège n° 0 — vérifiez toujours le commit affiché dans le log Vercel** : la ligne `Cloning github.com/<votre-repo> (Branch: main, Commit: <sha>)` doit correspondre au **dernier commit livré**. Comparez-la à la sortie de `git log --oneline -1` sur votre poste.

### 1.2 Node **≥ 20.11**

`package.json` → `"engines": { "node": ">=20.11" }`. Sur Vercel, **épinglez** la version (étape 4) : `22.x` est le choix sûr.

### 1.3 Une base **PostgreSQL** — et les migrations doivent passer **avant** la mise en service

Le projet utilise **PostgreSQL** (le `datasource` de `prisma/schema.prisma` est `postgresql`) et **17 migrations** versionnées dans `prisma/migrations/`. Le schéma est **appliqué par migration** (`prisma migrate deploy`), jamais par `db push` : c'est ce qui garantit qu'une **base existante** reste cohérente à chaque mise en production.

### 1.4 bis Le client Prisma doit être généré **pendant** le build

`@prisma/client` **refuse** de s'initialiser sur Vercel si son client n'a pas été généré pendant le build — Vercel **met en cache** `node_modules`, la génération automatique n'est donc pas rejouée. L'erreur est explicite :

```
PrismaClientInitializationError: Prisma has detected that this project was built on Vercel,
which caches dependencies. This leads to an outdated Prisma Client because Prisma's
auto-generation isn't triggered. To fix this, make sure to run the `prisma generate`
command during the build process.
```

**Correction** : le dépôt livré porte la correction **côté projet** — le script `build` du `package.json` est

```json
"build": "prisma generate && next build --webpack"
```

La génération du client Prisma **précède** donc la compilation, **sur tout hébergeur**, sans réglage à faire dans l'interface Vercel : le **Build Command** par défaut (`npm run build`) suffit. Le message ci-dessus est exactement celui que Vercel affiche dans le cas le plus fréquent d'échec de déploiement ; il disparaît avec cette correction.

> 🔎 **Contrôle dans le log** : la ligne `> kwame-pos-super-app@1.0.0 build` doit être suivie de `> prisma generate && next build --webpack`, puis de `✔ Generated Prisma Client (v5.22.0)`. Si elle affiche encore `> next build`, le dépôt deployed n'est pas à jour (cf. « Piège n° 0 »).

### 1.4 ter Les scripts d'installation sont **explicitement approuvés**

Les npm récents (**11.x**, celui de Vercel) n'exécutent plus les scripts d'installation d'un paquet sans **approbation explicite**. Le dépôt livré porte donc un champ `allowScripts` dans `package.json` :

```json
"allowScripts": {
  "@parcel/watcher": true,
  "@prisma/client": true,
  "@prisma/engines": true,
  "@swc/core": true,
  "esbuild": true,
  "prisma": true
}
```

Il autorise le `postinstall` de `@prisma/engines` (téléchargement du moteur de requêtes) et de `@prisma/client` — **indispensable** : sans lui, `prisma generate` échoue à son tour avec « *Cannot find the query engine* ».

### 1.4 **3** variables d'environnement, dont **1** secret

| Variable | Obligatoire | Rôle | Où elle est lue |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | ✅ | Connexion PostgreSQL | `prisma/schema.prisma` (datasource) |
| `AUTH_SECRET` | ✅ | Signature des **jetons de session** (et de l'authentification NextAuth) | `src/server/auth/session-token.ts:144` |
| `NEXT_PUBLIC_APP_URL` | ⬜ | URL publique de l'application — **non utilisée par le code livré** (déclarée par confort dans `.env.example`) | — |

> `trustHost: true` est **déjà** positionné dans `src/server/auth/config.ts:225` : aucune variable supplémentaire n'est requise derrière le proxy Vercel.

---

## 2. Étape 1 — Créer le projet Vercel

1. Créez un compte sur [vercel.com](https://vercel.com/) (GitHub pour un import en un clic).
2. Dans le tableau de bord : **Add New… → Project**.
3. **Import Git Repository** → choisissez le dépôt qui contient ce projet.
   - Si le projet est encore sur votre machine : poussez-le d'abord sur GitHub (`git push`), Vercel n'importe que des dépôts Git.
4. Vercel détecte **Next.js** automatiquement et affiche un écran de réglages → **passez à l'étape 2** (base de données) **avant** de cliquer sur *Deploy*.

> ⚠️ Avant le premier déploiement, vérifiez que le **dépôt Git est à jour** : Vercel clone `main` au moment du build. Si votre poste local est en avance, poussez d'abord (`git push origin main`) — sinon Vercel construira **une version ancienne** du projet, et le log affichera un `Commit:` différent de `git log --oneline -1`.

---

## 3. Étape 2 — La base de données

### 3.1 Créer la base

Deux solutions, **toutes deux** valides :

| Option | Avantage | Inconvénient |
| :--- | :--- | :--- |
| **Neon** (recommandé) — onglet *Storage* de Vercel, ou [neon.tech](https://neon.tech/) | Offre **gratuite** généreuse, compatible **serverless**, URLs **poolée** et **directe** | — |
| **Vercel Postgres** | Intégré, très simple | Les URLs se régénèrent parfois ; offre plus petite |

Dans les deux cas, vous obtenez **deux** URLs :

| URL | Rôle | Usage |
| :--- | :--- | :--- |
| **directe** (non-poolée) | `prisma migrate deploy` | **Migrations** (étape 5) |
| **poolée** (`pgbouncer=true`) | exécution de l'application | **Runtime** (étape 4) |

> ⚠️ **Piège n° 2** — Les migrations **ne passent pas** sur une URL **poolée** (`pgbouncer`) : Prisma a besoin d'une connexion directe pour la transaction de migration. Le schéma livré ne déclare **pas** `directUrl` (le CDC § 12 est **verbatim**) : c'est pourquoi l'étape 5 impose de **basculer** `DATABASE_URL` entre les deux moments.

### 3.2 Noter les deux URLs

Conservez-les (elles sont affichées une seule fois) :

```
DIRECTE   : postgresql://user:pass@host/db?sslmode=require
POOLÉE    : postgresql://user:pass@host/db?sslmode=require&pgbouncer=true&connection_limit=1
```

---

## 4. Étape 3 — Les variables d'environnement

Dans Vercel : **Project → Settings → Environment Variables**. Ajoutez les variables **pour les 3 environnements** (Production · Preview · Development), ou au minimum **Production**.

| # | Variable | Valeur | Remarque |
| :--- | :--- | :--- | :--- |
| 1 | `DATABASE_URL` | l'URL **poolée** de l'étape 3.1 | **Runtime** — c'est celle-ci qui reste en production |
| 2 | `AUTH_SECRET` | un secret **aléatoire** de 32 octets | Générez-le : `openssl rand -base64 32` |
| 3 | `NEXT_PUBLIC_APP_URL` | `https://votre-domaine.vercel.app` | Optionnel (non utilisé par le code) |

> 🔒 **Ne réutilisez jamais** la valeur d'exemple de `.env.example` (`exemple-a-remplacer-par-un-secret-aleatoire-de-32-octets`) : elle est **publique** dans le dépôt. Une session se falsifie avec ce secret.

> **Si vous utilisez Neon via le Marketplace Vercel**, Neon **injecte** automatiquement `DATABASE_URL` (poolée) et `DATABASE_URL_UNPOOLED` (directe) dans le projet : il ne reste qu'à **renommer** `DATABASE_URL_UNPOOLED` → `DIRECT_DATABASE_URL` (ou à la noter pour l'étape 5).

---

## 5. Étape 4 — Les réglages du projet Vercel

Dans **Project → Settings → General → Build & Development Settings** :

| Réglage | Valeur | Pourquoi |
| :--- | :--- | :--- |
| **Framework Preset** | `Next.js` | détecté automatiquement |
| **Build Command** | `npm run build` *(valeur par défaut — ne la remplacez pas)* | le script du projet fait déjà les **deux** choses nécessaires : `prisma generate` (client Prisma, § 1.4 bis) puis `next build --webpack` (Service Worker, § 1.1). **Si vous écrasez cette valeur par `next build`, le build échoue** (§ 10). |
| **Install Command** | `npm ci` *(valeur par défaut)* | l'installation est faite ; la génération du client Prisma est **assurée par le build** (voir ci-dessus). |
| **Output Directory** | *(laisser vide / `.next`)* | App Router : Vercel le déduit |
| **Node.js Version** | `22.x` | satisfy `engines >= 20.11` |

Puis **Settings → Functions → Node.js Version** : `22.x` (mêmes raisonnement).

**Région** : **Settings → Functions → Regions**, ou le choix de la région lors de la création du projet. **Alignez la région de la fonction sur celle de la base de données** (ex. fonctions à `Frankfurt` si Neon est à `Frankfurt`) : la latence base↔application est le principal coût de performance d'un POS en boutique.

---

## 6. Étape 5 — Appliquer les migrations **avant** la mise en service

**Ne passez pas à l'étape 6 sans cette étape** : l'application lira un schéma absent et échouera.

### Option A — depuis votre machine (recommandée, aucun risque pour le build)

Sur le poste de développement, avec la même version de Node :

```bash
# 1. Copiez le dépôt (ou travaillez dedans) et installez les dépendances
npm ci

# 2. Préparez le fichier d'environnement — ATTENTION : l'URL **directe**
cat > .env.production <<'EOF'
DATABASE_URL="postgresql://user:pass@host/db?sslmode=require"
AUTH_SECRET="<le secret de l'étape 3>"
EOF

# 3. Appliquez les migrations (17 migrations versionnées)
npx prisma migrate deploy

# 4. Contrôlez la base face au CDC (§ 14) — attendu : 86/86
npx tsx scripts/verify-db.ts
```

### Option B — pendant le build Vercel

Si vous préférez tout piloter depuis Vercel, remplacez le **Build Command** par :

```
npx prisma generate && npx prisma migrate deploy && npm run build
```

…**à condition** que `DATABASE_URL` pointe, **pendant le build**, sur l'URL **directe**. Solution la plus simple : faites le **premier** déploiement avec l'URL **directe** (les migrations s'appliquent au build), puis basculez `DATABASE_URL` sur l'URL **poolée** et redéployez (le second déploiement n'a plus de migration à appliquer).

> 🔴 **Piège n° 3** — Une migration **échouée** ne s'applique **pas** à moitié : Prisma refuse de démarrer si l'historique ne correspond pas. En cas d'échec, lisez le message (`prisma migrate deploy` nomme la migration fautive) et corrigez **avant** de redéployer.

---

## 7. Étape 6 — Amorcer la base et **sécuriser les identifiants**

### 7.1 Choix 1 — une base **de démonstration** (recette, formation,/tests)

```bash
# avec DATABASE_URL = l'URL **directe**
npm run db:seed
```

Le seed est **idempotent** : le rejouer ne crée pas de doublon. Il installe :

| Élément | Détail |
| :--- | :--- |
| 3 utilisateurs | `Admin Kwamé` (ADMIN) · `Marie Fotso` (MANAGER) · `Jean Bikoi` (CASHIER) |
| 5 catégories · 3 dépenses | structure du catalogue et charges — **aucun produit, aucun client, aucun fournisseur** |
| 21 permissions | matrice rôle → permission de référence (§ 14.4) |
| 1 caisse | « Caisse 1 », **active**, fermée, sans shift ouvert |

> Le seed installe l'**état de production** de la boutique : **aucun produit**.
> Le catalogue réel est saisi par le gérant dans l'application (écran
> `/inventory`). Le **catalogue de démonstration** (20 produits, 7 lots) existe
> pour la **recette** seulement : `npm run db:seed:demo` le charge,
> `npm run db:purge-demo` le purge.

### 7.2 Choix 2 — une base **de production** (boutique réelle)

Le seed installe l'**état de production** : catégories, 3 comptes, permissions, caisse, réglages et charges — **aucun produit**, **aucun client**, **aucun fournisseur**. Pour une boutique réelle, le seed est donc **exactement** ce qu'il faut :

1. Appliquez les migrations **et** le seed (étapes 5 et 6) : la base est amorcée **vide de catalogue**.
2. Créez **un seul** compte administrateur, soit :
   - via le seed (3 comptes de démonstration), puis **désactivez** les comptes dont vous ne voulez pas (écran « Utilisateurs / employés ») et **changez** les identifiants (étape 7.3) — **soit** ;
   - en **insérant** l'administrateur à la main dans `User` (nom, e-mail, téléphone, **PIN haché en bcrypt**, rôle `ADMIN`) et la ligne `RolePermission` de la matrice (§ 14.4).
3. Saisissez le **catalogue réel** dans l'application (écran `/inventory`) : produits, lots, prix.
4. Vérifiez avec `npm run db:verify` : le contrat `db:verify` du **CDC § 14** attend **0 produit** et **0 lot** — c'est bien l'état d'une boutique dont le catalogue vient d'être saisi par le gérant.

### 7.3 🔴 Changez **immédiatement** les identifiants par défaut

Le seed installe des identifiants **publics** :

| Compte | PIN | Mot de passe |
| :--- | :--- | :--- |
| `Admin Kwamé` (ADMIN) | `1234` | `Admin@2026` |
| `Marie Fotso` (MANAGER) | `1111` | — |
| `Jean Bikoi` (CASHIER) | `2222` | — |

> 🔴 **Piège n° 4** — Ces valeurs sont **dans le dépôt public**. Anyone qui connaît le projet peut ouvrir votre boutique. **Avant la mise en service** : connectez-vous en `ADMIN` (écran *Utilisateurs / employés* → `/admin/users`), changez **le PIN et le mot de passe** de l'administrateur, puis **désactivez** les comptes de démonstration que vous n'utilisez pas (désactivation = garde-fou d'auto-protection : le dernier `ADMIN` actif ne peut pas être désactivé).

---

## 8. Étape 7 — Vérifications **après** le déploiement

Dans l'ordre. Les deux premières sont **automatisables** en une commande.

### 8.1 Contrôle automatisé de la base

```bash
# DATABASE_URL = l'URL **directe**
npx tsx scripts/verify-db.ts     # attendu : "Contrôles réussis : 101"
```

### 8.2 Contrôles HTTP (dans le navigateur, sur l'URL de production)

| # | Vérification | Attendu |
| :---: | :--- | :--- |
| 1 | `https://votre-domaine.vercel.app/` | **200** — la vitrine |
| 2 | `/login` | l'écran de connexion s'affiche (choix PIN / e-mail) |
| 3 | `/manifest.webmanifest` | **200**, `Content-Type: application/manifest+json` |
| 4 | `/sw.js` | **200** — **le Service Worker est présent** (c'est lui qui rend l'application installable et hors-ligne ; s'il est absent, le build n'est pas passé par `npm run build`) |
| 5 | Connexion **PIN** en `ADMIN` | vous arrivez sur `/pos` |
| 6 | `/admin/registers` | **200** — la console des caisses |
| 7 | `/admin/audit` | **200** — le journal (lecture seule) |
| 8 | Bascule **FR → EN** | l'interface change de langue |
| 9 | `/pos` | la grille produits s'affiche, la caisse courante est visible dans l'en-tête |

### 8.3 Les **5** gestes humans qui restent (ils ne se simulent pas)

| # | Geste | Protocole |
| :---: | :--- | :--- |
| 1 | **Signature** du dossier de recette (3 rôles) | `docs/SIGNOFF.md` § 7 — bloc **intact**, prêt à cocher |
| 2 | **`AC-01`** — chronométrage d'une vente complète | `docs/RECETTE_TERRAIN.md` |
| 3 | **`AC-13`** — installation PWA + lancement **hors-ligne** sur Android réel | `docs/RECETTE_TERRAIN.md` § 4 |
| 4 | **Revue perceptive** sur poste réel (plein soleil + intérieur) | `/pos` et `/inventory` |
| 5 | **Manipulation de 2 caisses en parallèle** | phase 13 |

---

## 9. Étape 8 — Installer l'application sur le téléphone (PWA)

1. Ouvrez l'URL de production dans **Chrome (Android)**.
2. Menu **⋮ → « Installer l'application »** (ou « Ajouter à l'écran d'accueil »).
3. Lancez l'application depuis l'icône : elle s'ouvre **plein écran**, en **thème OLED** si le Mode ENEO est activé.
4. **Testez le hors-ligne** : connectez-vous, ouvrez `/pos`, puis **passez en mode avion** et rechargez : le shell et le catalogue doivent rester accessibles (le catalogue local est synchronisé au préalable).

> Le Service Worker ne s'installe qu'en **HTTPS** — Vercel le fournit automatiquement. Il ne s'installe **pas** en navigation privée, et la **première** visite doit être **en ligne** pour enregistrer le précache.

---

## 10. Dépannage

| Symptôme (dans les logs Vercel ou sur le poste) | Cause probable | Correction |
| :--- | :--- | :--- |
| `PrismaClientInitializationError: Prisma has detected that this project was built on Vercel…` | client Prisma **non généré** pendant le build (Vercel met `node_modules` en cache) | le dépôt livré corrige le **script** (`prisma generate && next build --webpack`, § 1.4 bis) : vérifiez que le `Commit:` du log correspond bien à la version livrée (« Piège n° 0 »). Si vous déployez une version **antérieure**, le correctif est d'ajouter `npx prisma generate &&` devant le Build Command |
| `Cannot find the query engine` pendant `prisma generate` | le `postinstall` de `@prisma/engines` n'a pas été exécuté | le dépôt livré porte `allowScripts` (§ 1.4 ter) : vérifiez le champ dans `package.json`, puis `npm ci` |
| `Module not found: Can't find '@prisma/client'` | génération jamais faite | `npx prisma generate`, puis vérifiez que `node_modules/.prisma/client` existe |
| `P3009` / `Can't reach database server` | `DATABASE_URL` absente ou fausse, ou **région** de la base injoignable | vérifiez la variable et la région (§ 5) |
| `P3018` / `A migration failed to apply` | migration refusée (souvent : URL **poolée**, ou base déjà migrée à moitié) | reprenez l'étape 5 avec l'URL **directe** ; lisez le nom de la migration fautive |
| `error: P3002` / table absente | migrations non appliquées | étape 5 |
| `MissingSecret` / `NO_SECRET` | `AUTH_SECRET` absente | étape 3 |
| `Invalid JWT` / sessions qui « sautent » | `AUTH_SECRET` **change** entre deux déploiements | ne régénérez pas le secret ; s'il est changé, toutes les sessions sont invalidées |
| `/sw.js` renvoie **404** | le build n'est **pas** passé par `npm run build` | corrigez le Build Command (§ 5) et redéployez |
| `TypeError: Cannot read properties of undefined` au démarrage | base vide (aucune migration **et** aucun seed) | étapes 5 et 6 |
| `PrismaClientInitializationError` / `too many connections` | URL **directe** en runtime, beaucoup de fonctions serverless | repassez sur l'URL **poolée** |
| Page blanche / erreur de Chunk | `public/sw.js` obsolète servi après un redéploiement | videz le cache du Service Worker (paramètres du navigateur → « Effacer les données de site ») |
| La **langue** ne suit pas | cookie `KWAME_LOCALE` / `NEXT_LOCALE` absent | le sélecteur de langue se trouve dans l'en-tête ; le cookie est posé à la première connexion |

---

## 11. Mises à jour ultérieures

À chaque nouvelle version déployée :

```bash
# 1. au poste de développement
git pull
npm ci

# 2. migrations éventuelles (avec l'URL **directe**)
npx prisma migrate deploy
npx tsx scripts/verify-db.ts        # attendu : 86/86

# 3. pousse, puis redéploie depuis Vercel (ou `vercel --prod`)
git push
```

**Ordre impératif** : les **migrations d'abord**, le **code ensuite**. Un déploiement qui contient du code attendant une colonne absente échoue à l'exécution (pas au build).

---

## 12. Récapitulatif — la checklist de mise en production

- [x] Dépôt **Git** contenant ce projet, poussé sur GitHub/GitLab/Bitbucket — **et à jour** : le `Commit:` affiché par Vercel doit être celui de `git log --oneline -1`
- [x] Projet **Vercel** importé
- [ ] Base **PostgreSQL** créée (Neon ou Vercel Postgres) — URLs **directe** et **poolée** notées
- [ ] `DATABASE_URL` = URL **poolée** (Production + Preview + Development)
- [ ] `AUTH_SECRET` = secret **aléatoire** de 32 octets (`openssl rand -base64 32`)
- [ ] `NEXT_PUBLIC_APP_URL` = URL publique *(optionnel)*
- [ ] **Build Command** = `npm run build` *(valeur par défaut — le script du projet génère déjà le client Prisma)* ← 🔴 ne pas remplacer par `next build`
- [ ] **Node.js Version** = `22.x`
- [ ] `package.json` porte le champ **`allowScripts`** (livré) — sans lui, le moteur Prisma n'est pas téléchargé
- [ ] **Région** de la fonction = région de la base
- [ ] Migrations appliquées (`prisma migrate deploy`) → `db:verify` **86/86**
- [ ] Base amorcée (`npm run db:seed`) **ou** administrateur créé à la main
- [ ] **PIN et mot de passe** de l'administrateur **changés** · comptes de démonstration **désactivés**
- [ ] Premier déploiement **réussi** (log Vercel : *Build Completed*)
- [ ] `/manifest.webmanifest` **200** · `/sw.js` **200** (le fichier existe)
- [ ] Connexion **PIN** fonctionnelle · `/admin/registers` **200** · `/admin/audit` **200**
- [ ] Bascule FR → EN vérifiée
- [ ] Application **installée** sur le téléphone · **hors-ligne** testé
- [ ] Les **5** gestes humains de la § 8.3 effectués

---

*Guide rédigé à partir du code livré (CDC `v2.36`). Toute divergence entre ce guide et le dépôt est un **défaut du guide** : il doit être corrigé, pas contourné.*
