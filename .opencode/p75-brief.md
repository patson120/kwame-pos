# Sous-lot `P7.5` — **Durcissement de la surface d'attaque locale**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P7.5` — **5ᵉ et dernier lot de la phase 7** (Durcissement métier & ergonomie de terrain)
- **Intitulé** : la surface d'attaque du POS **sur le réseau local de la boutique** est **bornée** et **documentée**
- **Agent responsable** : `p3-caisse` (dépôts `src/app/(pos)/**` · `src/server/sales/**` · `src/server/cash/**` · `src/components/pos/**` · `src/app/api/pos/**`) — **plus**, par **accord explicite de l'architecte** : `src/middleware.ts` · `src/lib/access-protocol.ts` · `next.config.mjs` (voir `D1`)
- **Anomalie levée** : `AN-P6.2` — **risque résiduel** `next@14.2.35` (famille « **déni de service non authentifié sur les Server Actions** », exposition analysée en `P6.3` / `Q-08`)
- **Exigences concernées** : `SEC-01` · `NFR-01`
- **Amendement CDC** : **aucun** — le risque est **assumé et documenté** (CDC v2.27, `Q-08`) ; ce sous-lot en **réduit la surface**, il ne change pas la pile.

## 2. Le problème, en termes de boutique

Le POS tourne sur le **réseau local** de la boutique : un téléphone, une tablette, un ordinateur portable
branchés sur le même Wi-Fi que la caisse. Tout appareil **malveillant** de ce réseau peut donc envoyer des
requêtes **directement** au serveur du POS — sans passer par le navigateur du gérant, sans l'interface, sans
le session du caissier.

L'analyse de risque faite en `P6.3` (`Q-08`) a conclu que la seule exposition résiduelle du produit était un
**déni de service non authentifié sur les Server Actions** : n'importe quel appareil du réseau peut envoyer
un `POST` **volumineux** vers une route du POS, et le serveur le charge en mémoire **avant** même de vérifier
la session. Deux surfaces restent **bornables** :

| Surface | État actuel | Correction attendue |
| :--- | :--- | :--- |
| **Taille du corps accepté par une Server Action** | limite par défaut de Next.js (**1 Mo**) — **implicite**, non maîtrisée par le projet | limite **explicite** et **bornée**, adaptée au volume réel des payloads du POS (`experimental.serverActions.bodySizeLimit`) |
| **Verbes HTTP acceptés par l'application** | l'application n'implémente **que** `GET` (navigation) et `POST` (Server Actions) — mais tout autre verbe traverse le middleware jusqu'aux handlers | les verbes **inutilisés** (`PUT` `PATCH` `DELETE`) sont **refusés explicitement** (**405**), en JSON, **avant** d'atteindre l'application |

### 2.1 Une correction de formulation, actée par l'architecte

Le libellé initial de ce sous-lot dans `PLAN.md` parlait de « restriction de méthode sur **`/api/pos/**`** ».
**Cette route n'existe pas** : le dépôt ne contient qu'un seul *route handler* (`src/app/api/auth/[...nextauth]/route.ts`),
et le POS écrit **exclusivement** par des **Server Actions** invoquées en `POST` sur les URLs de pages
(`/pos`, `/pos/shift`, `/pos/refunds`…). La **surface d'écriture réelle** du POS est donc **les Server Actions
des écrans du POS**, pas un préfixe `/api/pos/**`.

**Le fond du lot est inchangé** : un appareil malveillant du réseau local doit trouver une surface
**minimale**. La restriction de méthode est donc appliquée **là où elle a un sens** — sur les verbes que
l'application n'implémente pas, sur **toutes** les routes — et non sur une famille de routes inexistante.
**Ce changement de libellé est consigné** dans `SUIVI.md` (écart de plan, CDC §16.1 règle 5) ; il ne change
**aucune** exigence, **aucun** compteur.

### 2.2 Ce qui est **déjà** en place (ne pas le casser)

- le contrôle **CSRF des Server Actions** de Next.js est **actif par défaut** : une requête `POST` dont
  l'en-tête `Origin` n'est pas celui de l'application est **refusée**. C'est la protection principale contre
  un appareil du réseau qui tenterait d'invoquer une action depuis un navigateur compromis — **mesure-la**
  dans ta preuve, elle fait partie du résultat.
- le middleware protège déjà les routes par permission et répond **en JSON** aux requêtes protocolaires
  (`src/lib/access-protocol.ts`) : un `POST` sans session sur `/pos` est déjà refusé en **403 JSON**.

## 3. Ce que tu dois livrer

### 3.1 La limite de corps — **explicite et bornée**

- `next.config.mjs` : pose `experimental.serverActions.bodySizeLimit` sur une valeur **explicite** et
  **bornée**, alignée sur le volume **réel** des payloads du POS.
  - **Mesure d'abord** le volume réel des requêtes légitimes (le plus gros formulaire du POS : ticket
    suspendu, encaissement, remboursement de dette, inventaire physique) et **justify** la valeur retenue ;
    une valeur trop basse casserait une vente en boutique — c'est le risque principal de ce lot ;
  - **documente** la valeur, sa justification et le **risque résiduel** dans le fichier de configuration
    (commentaire de code : le projet documente ses garde-fous dans le code).
- **N'ajoute rien** à `experimental.serverActions.allowedOrigins` : cette option **contourne** le contrôle
  CSRF, elle ne le restreint pas — l'ajouter **affaiblirait** la protection. Consigne explicite.

### 3.2 La restriction de méthode — **explicite, en JSON, avant l'application**

- `src/middleware.ts` (+ `src/lib/access-protocol.ts` si c'est le bon endroit) : les verbes que
  l'application **n'implémente pas** (`PUT`, `PATCH`, `DELETE`) sont **refusés** avec le statut **405**
  (`Method Not Allowed`) et un corps **JSON** — jamais une page HTML, jamais un 404 trompeur.
- Le refus doit être **indépendant de la session** (une méthode interdite est interdite, même pour un
  utilisateur authentifié et autorisé) : c'est une restriction de **surface**, pas de **permission**.
- **Aucun** changement au comportement de `GET` (navigation) ni de `POST` (Server Actions) : les preuves
  existantes (`P31`…`P38C`, `P41`…`P44`, `P51`…`P53`, `P62BIS`, `P71`…`P73`) doivent rester **vertes**.

### 3.3 La preuve — **nouvelle**, HTTP, avec des dents

`src/lib/__tests__/p75-local-surface.test.ts` (activée par `P75_HTTP_PROOF=1`), dans le style des preuves
existantes. Elle couvre :

1. **verbes refusés** : `PUT`, `PATCH`, `DELETE` sur `/pos` (et sur une route `/api/**`) → **405** + JSON,
   et **aucun** effet de bord (aucune écriture, aucun mouvement, aucune trace d'audit) ;
2. **corps borné** : un `POST` de Server Action dont le corps **dépasse** la limite configurée est
   **rejeté** (statut ≠ 200, et **aucune** écriture) — la borne est donc **effective**, pas déclarative ;
3. **corps légitime accepté** : un `POST` de Server Action **dans** la limite fonctionne toujours (le POS
   n'est pas cassé) ;
4. **origine étrangère** : un `POST` de Server Action avec un en-tête `Origin` **étranger** est **refusé**
   (contrôle CSRF de Next.js) — c'est la protection mesurée contre un appareil du réseau ;
5. **navigation intacte** : `GET /pos` (session authentifiée) répond **200** et rend l'écran.

**Dents** : prouve par **mutation contrôlée** que la preuve **échoue** si la correction est absente — par
exemple : limite de corps **retirée** (le corps surdimensionné est alors accepté) ou restriction de méthode
**neutralisée** (le `PUT` est alors traité comme aujourd'hui). Mutation **temporaire**, **retirée** après
constat, `git status` vérifié.

### 3.4 La documentation du risque — **tu ne l'écris pas**

`docs/DURCISSEMENT.md` · `docs/RECETTE.md` · `docs/SIGNOFF.md` · `README.md` portent la description du
**risque résiduel** `next@14.2.35` (« DoS non authentifié sur les Server Actions », exposition analysée,
décision assumée). Tu **signales** dans ton rapport ce qu'il faut y écrire (valeur de la borne, justification,
surface restante, ce qui reste **non** couvert). `docs/**` est le dépôt de `p6-recette` (que je délègue
juste après ton lot) ; `README.md` est le **mien** (je le mets à jour après ton lot, sur la base de ton
rapport).

## 4. Décisions de l'architecte (`D1` → `D9`) — **imprératives**

- **D1 — Tu n'écris que dans tes dépôts**, et je t'accorde **explicitement**, pour ce sous-lot et **ces
  fichiers seulement** : `next.config.mjs` · `src/middleware.ts` · `src/lib/access-protocol.ts` ·
  `src/lib/__tests__/**` (ta preuve) · `src/app/(pos)/**` · `src/server/sales/**` · `src/server/cash/**` ·
  `src/components/pos/**` · `src/app/api/pos/**`. Tu **peux lire** tout le dépôt. Tu **ne modifies pas**
  `docs/**` · `scripts/**` · `tests/**` · `locales/**` · `prisma/**` · `package.json` · `src/server/auth/**` ·
  `src/server/users/**` · `src/app/sw.ts` · `src/app/serwist.*` · `src/components/ui/**` · `tailwind.config.ts`
  ni aucun fichier contractuel : si un contrôle l'exige, tu **t'arrêtes** et tu le **signales**.
- **D2 — La borne de corps est **adaptée au POS**, pas punitive.** Une valeur trop basse casserait une
  vente : mesure, justifie, et **prouve** qu'un POST légitime passe.
- **D3 — `allowedOrigins` reste **vide**.** Ne l'ajoute pas : l'option **contourne** le contrôle CSRF.
- **D4 — La restriction de méthode est **indépendante de la session** et **avant** l'application.
- **D5 — Aucun changement de comportement** sur `GET` et `POST` : les preuves existantes restent vertes.
- **D6 — Zéro placeholder, zéro `TODO`, zéro `FIXME`, zéro code mort** (`NFR-05`, `AC-14`) · **zéro** nouvelle
  dépendance · TypeScript **strict** · **aucun** `any`.
- **D7 — Aucun changement de schéma, aucun fichier contractuel** (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`).
- **D8 — Zéro commit, zéro push.**
- **D9 — Rapport en 4 parties** (`AGENTS.md` § 4) : ① tableau de traçabilité (`SEC-01` `NFR-01` →
  `fichier:ligne` → ce qui est implémenté ou **prouvé**) · ② commandes exécutées et résultats **chiffrés** ·
  ③ écarts et points à valider (gravité + propriétaire) · ④ non fait.

## 5. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` · `npm run quality:coverage` · `npm run quality:security` · `npm run quality:a11y` ·
`npm run quality:code` · `npm run quality:deadcode` · `npm run quality:docs` · `npm run quality:all` ·
`npm run db:verify` (**137/137**) · **ta preuve** · les preuves de non-régression : `P31_HTTP_PROOF=1` ·
`P32_HTTP_PROOF=1` · `P33_HTTP_PROOF=1` · `P35_HTTP_PROOF=1` · `P38C_HTTP_PROOF=1` · `P41_HTTP_PROOF=1` ·
`P42A_HTTP_PROOF=1` · `P44_HTTP_PROOF=1` · `P51_HTTP_PROOF=1` · `P53_HTTP_PROOF=1` · `P62BIS_HTTP_PROOF=1` ·
`P71_HTTP_PROOF=1` · `P72_HTTP_PROOF=1` · `P73_HTTP_PROOF=1`.

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`) ; après **tout**
> `npm run db:reset`, le redémarrer également.

## 6. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier contractuel, ni `docs/**`, ni `scripts/**`, ni `README.md`.
- Tu ne touches **ni** au schéma Prisma, **ni** à `locales/**`, **ni** au Service Worker (`src/app/sw.ts`).
- Tu ne valides **aucun** `AC-xx` et tu ne modifies aucun verdict.
- Tu ne committes pas.
- Tu ne « corriges » pas les **32** composants clients d'autres dépôts qui importent un module
  `"use server"` : chantier transverse, hors périmètre.
- Tu ne migres pas `next` : la majoration `16.4.6` est **hors pile** imposée par le CDC § 2 et reste
  **planifiée après le sign-off**.
