# Sous-lot `P9.6` — PWA / Serwist (p1-socle)


## 0. Contexte (mesuré)

La pile est migrée (`P9.3` ✅ `P9.4` ✅ `P9.5` ✅) : **`next@16.4.6`** + **React 19.3.1**,
build **vert** (`npx next build --webpack` → exit 0, `public/sw.js` = **43 004 o**).

**Le fait central, mesuré** : sous `next@16.4.6`, Turbopack est le **moteur par défaut**.

| Commande | `public/sw.js` produit ? |
| :--- | :--- |
| `npm run build` (= `next build`, moteur **Turbopack**) | ❌ **NON** — `[serwist/next] WARNING: You are using '@serwist/next' with … it doesn't support Turbopack` |
| `npx next build --webpack` | ✅ **OUI** — `✓ (serwist) Bundling the service worker script with the URL '/sw.js' and the scope '/'` |

➜ l'**arbitrage A** du cadrage (`P9.1`) — **rester sur webpack** — doit être appliqué **par le
script npm**, pour que `npm run build` produise le Service Worker **sans intervention
humaine**. C'est l'objet de ce lot.

## 1. Ce que tu dois faire

### 1.1 Le drapeau `--webpack` dans les scripts npm

| Script | Valeur actuelle | Valeur cible | Pourquoi |
| :--- | :--- | :--- | :--- |
| `build` | `next build` | **`next build --webpack`** | le pipeline PWA `injectManifest` est **au build** (CDC § 4.1 n° 8) ; Turbopack ne le produit pas |
| `dev` | `next dev` | **`next dev --webpack`** | Turbopack est **le défaut** en 16, y compris en développement : sans le drapeau, le serveur de dev tourne sous Turbopack et Serwist **avertit** — et le pipeline PWA ne serait **pas** celui du CDC dans l'environnement de travail |

⚠️ **Vérifie** que `next dev --webpack` est **accepté** par `next@16.4.6` (aide en ligne :
`npx next dev --help` ; cite la sortie) — et **mesure** la conséquence : le serveur de
développement démarre-t-il **sans** l'avertissement Serwist/Turbopack ? (démarre-le
quelques secondes, capture la sortie, arrête-le).

### 1.2 Le **re-contrôle des 12 garde-fous** du Service Worker

Le fichier de garde-fous est `src/lib/__tests__/service-worker-guardrails.test.ts` (**12**
`it` : n° 1 à 8 du CDC § 4.1, plus 3 vérifications de non-régression). **Il est hors de ton
dépôt** → l'agent `p1-socle` le met à jour **en parallèle** (il porte les assertions sur les
scripts npm).

**Ta mission** : vérifier que le **comportement** du Service Worker produit par le build
webpack est **inchangé** et que les **12** garde-fous restent **vrais** :

| Garde-fou § 4.1 | Ce que tu dois mesurer |
| :--- | :--- |
| n° 1 | le précache est **borné au shell** + `icons/**/*` (pas les visuels 3D WebP) — vérifie le **manifeste injecté** dans `public/sw.js` (`precache-manifest` : quelles entrées ? combien ?) |
| n° 2 | navigation en **`NetworkFirst`** avec timeout **3 s**, repli hors-ligne sur le **shell en cache** (`/pos`) |
| n° 3 | écritures en **`NetworkOnly`**, sans cache ni réessai |
| n° 4 | **aucune** donnée métier servie depuis le cache |
| n° 5 | caches **versionnés par `buildId`** + purge des anciens caches |
| n° 6 | visuels **WebP** en `CacheFirst`, bornés (**60** entrées / **30** j) |
| n° 7 | `theme_color` / `background_color` `#09090B` (thème OLED), `start_url` `/pos`, `display` `standalone`, icônes **PNG** 192/512 + `maskable` |
| n° 8 | le Service Worker est **produit par webpack** (`swDest: public/sw.js`, `swUrl: /sw.js`, pipeline `injectManifest` **au build**) |

**Méthode attendue** : **mesurer** sur le `public/sw.js` **réellement produit** (build webpack) —
pas supposer. Cite `fichier:ligne` pour chaque constat, et **extrais** le manifeste de précache
et la stratégie de routage **du fichier produit**.

### 1.3 Les **icônes** et le manifeste

`public/icons/**` : vérifie que les **PNG** d'installation sont bien présents et **valides**
(**192**, **512**, **maskable 512**, **apple-touch-icon**, **splash 1024**) — **dimensions
réelles** lues depuis les fichiers (pas de simple présence) — et que les visuels **3D in-app**
sont bien en **WebP** (`public/visuals/**`) et **absents** des icônes d'installation
(CDC § 4.1 n° 6-7, `UI-01`).

### 1.4 La **réserve `AC-13`** — maintenue, non automatisable

L'installation PWA + le **lancement hors-ligne** sur un poste **Android réel** ne sont **pas**
observables par une requête HTTP (l'outillage du projet n'a **aucun** navigateur piloté) → la
réserve `AC-13` **reste ouverte**. **Ne pretends pas** la lever : **consigne-la** telle quelle,
et **réexplique** en une phrase ce qui reste à mesurer sur le poste réel
(`docs/RECETTE_TERRAIN.md` § 7 fait foi).

## 2. Ce que tu ne fais pas

- Tu ne modifies **que** les fichiers listés dans ton périmètre (§ 4), **plus** `package.json`
  (accord donné, **une seule** ligne de script).
- Tu ne touches **ni** à `src/lib/__tests__/**` (dépôt `p1-socle`, travail **parallèle**), **ni**
  à `src/lib/pwa/**` (dépôt `p1-socle`), **ni** aux fichiers contractuels
  (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`,
  `PLAN.md`, `SUIVI.md`, `TEMPLATE_RECU.md`), **ni** à `next.config.mjs`, **ni** à
  `tsconfig.json`, **ni** à `src/app/(pos)/**` ou aux autres écrans.
- Tu ne touches **ni** à `src/app/sw.ts` ni à `src/app/serwist.ts` **sans raison mesurée** :
  le pipeline est **inchangé** (CDC `v2.30` § 4.2 Règle 4) — s'ils sont **corrects**, tu ne les
  touches **pas** ; si quelque chose est **faux** sous `next@16`, tu le **corriges** et tu le
  **signales**.
- Tu ne committes pas, tu ne pousses pas.

## 3. Ton périmètre

**A. `src/lib/__tests__/service-worker-guardrails.test.ts`** — les **2** assertions qui figent
les scripts npm doivent refléter la décision :

```ts
expect(packageJson.scripts.build).toBe("next build");   // → "next build --webpack"
expect(packageJson.scripts.dev).toBe("next dev");         // → "next dev --webpack"
```

➜ **Justifie** la nouvelle attente : le CDC `v2.30` § 4.2 **Règle 4** et le § 4.1 n° 8 imposent
le pipeline `injectManifest` **au build webpack** ; sous `next@16` Turbopack est le **moteur
par défaut** et **ne produit pas** le Service Worker (mesuré : `[serwist/next] WARNING: … it
doesn't support Turbopack`).

**B. Renforce** le garde-fou n° 8 **sans l'affaiblir** : il doit **continuer** à garantir que
**ni** `turbo` **n'est** actif dans les scripts npm, et **ajoute** (si tu ne le fais pas déjà)
l'assertion que les scripts **portent** bien le drapeau `--webpack` (c'est la garantie
explicite, CDC § 4.1 n° 8 : « le build de production porte **explicitement** le drapeau
`--webpack` »).

⚠️ **Ne modifie aucune autre assertion** : les **12** garde-fous doivent rester **inchangés**
dans leur **intention** (et **vertes**). Contrôle mécanique attendu : `git diff -U0` ne montre
que les lignes de `scripts.build` / `scripts.dev` (et l'assertion ajoutée).

## 4. Contrôles à exécuter (rapportés **chiffrés**)

| Commande | Attendu |
| :--- | :--- |
| `npm run build` | **exit 0** · `public/sw.js` **produit** (taille + empreinte) · **aucun** avertissement Turbopack/Serwist |
| `npx tsc --noEmit` | **0** erreur |
| `npm run lint` | **0** erreur |
| `npm test` | **1 423** verts / **0** échec |
| `npm run quality:all` | **exit 0** (8 garde-fous) |
| `npm run db:verify` | **137/137** |

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : exigence / garde-fou → `fichier:ligne` → ce qui est vérifié (et **la mesure**) ;
2. **Commandes et résultats chiffrés** + les **12** garde-fous (extraits du `public/sw.js` produit) + les dimensions **réelles** des icônes ;
3. **Écarts et points à valider** ;
4. **Non fait** : ce qui reste et pourquoi (notamment la réserve `AC-13`).
