/**
 * Configuration Next.js 16 (App Router).
 *
 * Garde-fous §4.1 du CDC :
 *  - build webpack (comportement imposé par le script npm `next build --webpack` ;
 *    Turbopack n'est jamais activé, aucun flag `--turbo` n'est utilisé dans les
 *    scripts npm) ;
 *  - le Service Worker est **compilé** au build par `@serwist/next` en stratégie
 *    `injectManifest` (`src/app/sw.ts`) : le précache est donc maîtrisé, exigence
 *    structurante du garde-fou §4.1 n° 1.
 *
 * `eslint.ignoreDuringBuilds` : l'option a été **supprimée** en `next@16`, et
 * `next lint` est **retiré** — la clé produisait désormais deux avertissements
 * (« Unrecognized key(s) in object: 'eslint' »). Le lint du projet reste
 * exécuté séparément et de façon obligatoire via `npm run lint` (`eslint .`),
 * qui est la commande de référence : le contrôle ne perd rien, il change de
 * chemin.
 *
 * `createNextIntlPlugin` (P1.3) : le plugin publie la configuration de requête
 * i18n (`src/i18n/request.ts`) sous l'alias `next-intl/config`, ce qui permet à
 * `getTranslations`, `getLocale`, `getMessages` et `getFormatter` de connaître la
 * langue active et les messages correspondants. Le chemin est explicite pour ne
 * pas dépendre de la détection automatique du plugin.
 *
 * @type {import('next').NextConfig}
 */
import { randomUUID } from "node:crypto";
import process from "node:process";

import withSerwistInit from "@serwist/next";
import createNextIntlPlugin from "next-intl/plugin";

/**
 * Configuration Serwist — source de vérité : `src/app/serwist.json`.
 *
 * Le fichier est importé (et non recopié) parce que `next.config.mjs` est
 * évalué par **Node**, qui ne sait pas importer un module TypeScript : le JSON
 * est le seul format lisible à la fois par Node et par TypeScript, ce qui
 * évite toute duplication de la configuration.
 */
const { default: serwistConfiguration } = await import(
  "./src/app/serwist.json",
  { with: { type: "json" } }
);

/**
 * Intégration Serwist — stratégie `injectManifest` (§4.1 n° 8).
 *
 * Le Service Worker est **désactivé en développement** : en mode `dev`, le
 * bundle est reconstruit à chaque changement et un Service Worker actif
 * servirait un shell périmé — exactement le risque que le CDC veut éviter.
 */
const withSerwist = withSerwistInit({
  ...serwistConfiguration,
  disable: process.env.NODE_ENV !== "production",
});

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Identifiant de **build** de l'application.
 *
 * Il est régénéré à chaque build (comme l'identifiant par défaut de Next.js)
 * et sert à **versionner les caches du Service Worker** (§4.1 n° 5) : un poste
 * de caisse installé ne conserve jamais un bundle périmé.
 *
 * La valeur est exposée au bundle par `env` (inlining par `DefinePlugin`), ce
 * qui la rend lisible dans le Service Worker compilé.
 */
const buildId = randomUUID();

/**
 * Taille maximale du **corps** d'une Server Action — `SEC-01`, `NFR-01`,
 * sous-lot `P7.5` (anomalie `AN-P6.2`, analyse d'exposition `Q-08`).
 *
 * ## Pourquoi cette borne existe
 *
 * Le POS tourne sur le **réseau local** de la boutique. Tout appareil de ce
 * réseau peut envoyer une requête **volumineuse** vers une route du POS :
 * sans borne, le serveur la charge **en mémoire** — et ce **avant** même de
 * vérifier la session. La limite par défaut de Next.js (1 Mio) est
 * **implicite** : le projet ne la maîtrisait pas. Elle est ici **explicite**,
 * et alignée sur le **volume réel** des payloads légitimes.
 *
 * ## Ce que fait réellement `next@16.4.6` (mesuré, pas supposé)
 *
 * La valeur est lue par le framework à quatre endroits :
 *
 * | Emplacement | Effet |
 * | :--- | :--- |
 * | `node_modules/next/dist/server/config.js:635-647` | **validation** de la configuration : la valeur est convertie par `bytes.parse(...)` (ligne 642) et le build **échoue** si elle vaut `null`, `NaN` ou `< 1` (ligne 644). `"256kb"` → **262 144** → **acceptée**. |
 * | `node_modules/next/dist/build/templates/app-page-runtime.js:602` (runtime Node) et `node_modules/next/dist/build/templates/edge-ssr-app.js:179` (runtime Edge) | **remise** de la configuration au rendu : `serverActions: nextConfig.experimental.serverActions` — c'est donc bien **cette** valeur qui est lue à l'exécution, et non une valeur par défaut. Elle est reprise par `node_modules/next/dist/server/app-render/app-render.js:1724` puis `:1786`, et reçue par `handleAction` (`node_modules/next/dist/server/app-render/action-handler.js:376`). |
 * | `node_modules/next/dist/server/app-render/action-handler.js:513-515` | **conversion** de la valeur : `require("next/dist/compiled/bytes").parse("256kb")` → **262 144** octets ; sans option, le framework retombe sur son défaut — la chaîne `"1 MB"` (ligne 513), soit **1 048 576 octets**. La valeur posée ici **divise donc par quatre** le plafond effectif. |
 * | `node_modules/next/dist/server/app-render/action-handler.js:647-656` | **application** de la borne : le corps est traversé par un `Transform` qui cumule `Buffer.byteLength(chunk, encoding)` (ligne 650) et **interrompt la lecture** dès que le cumul dépasse la limite (`ApiError(413)`, ligne 653). |
 *
 * > Le message d'erreur de `config.js:645` (« … larger than 1MB ») est
 * > **trompeur** : le contrôle réel est `value < 1` (ligne 644), pas un
 * > plancher de 1 Mio. Une valeur en octets est donc acceptée telle quelle,
 * > et `"256kb"` est **validée** par le build — ce que vérifie la preuve
 * > `P7.5` (le build du projet passe, et `.next/required-server-files.json`
 * > porte exactement `{"bodySizeLimit":"256kb"}`).
 * >
 * > **Écart avec `next@14.2.35`** : la validation lisait alors la valeur par
 * > `parseInt(...)` — soit **256** pour `"256kb"`, une valeur sans unité, qui
 * > était acceptée par hasard (256 ≥ 1). Sous `next@16.4.6`, la validation
 * > lit la **même** conversion que l'exécution (`bytes.parse`, ligne 642) :
 * > le verdict reste « acceptée », mais l'unité est désormais la bonne.
 *
 * ## Mesure du volume légitime (corps réellement envoyé par le navigateur)
 *
 * Les Server Actions du POS reçoivent leurs arguments en JSON ; le corps
 * envoyé est donc **équivalent** à `JSON.stringify([…])` : c'est aussi ce que
 * produit l'encodeur de React (`encodeReply`) pour une charge utile JSON.
 * Les mesures ci-dessous sont les tailles **réelles** de ce corps,
 * calculées sur les **formes exactes** des arguments des actions livrées
 * (`SaleLineInput`, `TicketLineInput`, `PaymentEntryInput`), avec les
 * identifiants `cuid()` de 25 caractères du schéma Prisma :
 *
 * | Écriture | Lignes | Corps mesuré |
 * | :--- | :--- | ---: |
 * | vente (caisse typique), sans note | 12 | **1 729 o** |
 * | vente (gros ticket), sans note | 60 | **7 633 o** |
 * | vente — note au maximum (240 o, `TICKET_MAX_NOTE_LENGTH`) | 60 | **22 033 o** |
 * | ticket suspendu — note au maximum | 60 | **21 996 o** |
 * | vente — borne haute, sans note | 120 | **15 014 o** |
 * | vente — borne haute, note au maximum | 120 | **43 814 o** |
 * | remboursement de dette (`multipart/form-data`, 4 champs) | — | **< 1 Kio** |
 * | inventaire physique (`multipart/form-data`, 4 champs) | — | **< 1 Kio** |
 * | création de produit (`multipart/form-data`, 12 champs) | — | **< 1 Kio** |
 *
 * Les lignes de vente sont mesurées sur la charge utile **réellement
 * transmise par le client** (`buildSaleRequest`,
 * `src/components/pos/pos-payment-provider.tsx`) : chaque ligne de paiement
 * y porte donc sa `reference`, et la vente y porte son
 * `loyaltyPointsToRedeem` — d'où les quelques octets de plus par rapport à
 * une charge utile « réduite au strict nécessaire ».
 *
 * Le **pire cas légitime** mesuré est donc **43 814 octets** (≈ **42,8 Kio**) :
 * un panier de 120 lignes, chaque ligne portant la note la plus longue que
 * l'interface autorise.
 *
 * > **Le nombre de lignes du panier n'est pas plafonné par le code** : le
 * > panier est borné **ligne par ligne** (quantité, note), pas en nombre de
 * > lignes. Les **120 lignes** retenues ici sont donc une **hypothèse haute**
 * > de terrain — un ticket de 120 lignes est déjà un panier de comptoir
 * > exceptionnel — et **non** une borne du code. La marge de la borne
 * > absorbe très largement cette hypothèse : voir ci-dessous.
 *
 * Ces mesures sont **rejouables** : la preuve `P7.5`
 * (`src/lib/__tests__/p75-local-surface.test.ts`, cas **(h)**) recalcule les
 * mêmes corps à partir des mêmes formes d'arguments et **vérifie** la marge.
 *
 * ## Justification de la valeur retenue
 *
 * `256kb` — soit **262 144 octets** — est retenu parce qu'il laisse **5,98×**
 * de marge sur le pire cas légitime mesuré (43 814 o) : une boutique qui
 * encaisse un panier de 120 lignes, chaque ligne portant une note au maximum
 * autorisé, passe **largement**. En contrepartie, le plafond de mémoire
 * chargé par requête est ramené de **1 Mio à 256 Kio** : la surface exposée
 * au déni de service non authentifié est **divisée par quatre**.
 *
 * La marge absorbe l'hypothèse de terrain : à **43 814 o** pour 120 lignes
 * annotées, la borne tolérerait **717 lignes** entièrement annotées — soit
 * **six fois** le ticket exceptionnel retenu comme référence.
 *
 * Une valeur plus basse (64 Kio, 128 Kio) serait tentante — elle bornerait
 * encore plus — mais elle **fragiliserait la vente** : un panier de 120 lignes
 * annoté (43 814 o) passerait sous une borne de 64 Kio, et le refus de la
 * requête serait **une vente perdue en boutique**. Le risque principal de
 * ce lot n'est pas l'absence de borne, c'est une borne **trop basse**.
 *
 * ## Ce que la borne couvre — et ce qu'elle ne couvre pas
 * (risque résiduel assumé)
 *
 * - Elle ne s'applique qu'aux **Server Actions** : elle ne borne pas le corps
 *   d'une requête de navigation (`GET`).
 * - Elle borne le **corps brut** de la requête, en **octets** — et le
 *   cumule **pendant** la lecture : le corps est traversé par un `Transform`
 *   qui compte `Buffer.byteLength(chunk, encoding)` et **interrompt** la
 *   lecture dès que le cumul dépasse la limite
 *   (`action-handler.js:647-656`). C'est un **changement de sémantique** par
 *   rapport à `next@14.2.35`, qui lisait le corps **entièrement** puis
 *   comparait `actionData.length`.
 * - Elle s'applique **aussi** aux requêtes **`multipart/form-data`** : le
 *   volume **total** est borné, et non plus seulement chaque champ. Mesuré
 *   sous `next@16.4.6` : un `multipart` de **200 206 o** passe la borne et
 *   échoue plus loin sur la charge utile, un `multipart` de **300 206 o** est
 *   refusé **par la borne** (même signature d'erreur que le cas non
 *   `multipart`). En `next@14.2.35`, le volume total d'un `multipart` n'était
 *   **pas** borné (`action-handler.js:412-432` : `busboy` borné par
 *   `fieldSize` seulement).
 * - La branche dite **« MPA »** — un `<form action={…}>` sans JavaScript,
 *   donc sans en-tête `Next-Action` — est également bornée : elle passe par
 *   le même `Transform` (`action-handler.js:692-711`). **Le POS n'emploie pas
 *   ce chemin** : ses formulaires sont soumis par JavaScript, en appel de
 *   Server Action.
 * - Elle s'applique **aussi** aux corps en **transfert par morceaux** : le
 *   cumule porte sur le flux lui-même, indépendamment de l'en-tête
 *   `Content-Length`. Mesuré : un corps de **2 Mio** en `chunked` (donc
 *   **sans** `Content-Length`) est refusé **par la borne du framework**. Sous
 *   `next@14.2.35`, ce vecteur — le seul que le middleware ne peut pas voir —
 *   n'était arrêté qu'**après** lecture complète.
 * - Elle compare un **nombre d'octets**, et non une longueur de caractères :
 *   un corps dont les caractères occupent plusieurs octets est mesuré à sa
 *   **taille réelle**. Mesuré : un corps de **140 375 caractères** (soit
 *   **280 375 octets**, au-delà de la borne en octets, en dessous en
 *   caractères) est **refusé**, tandis qu'un corps de **130 375 caractères**
 *   (**260 375 octets**) est **accepté** et encaisse. `next@14.2.35`, qui
 *   comparait `actionData.length`, aurait **accepté** le premier.
 * - Le seuil est **exact** : mesuré, un corps de **262 144 octets** est
 *   traité (`200`), un corps de **262 145 octets** est refusé.
 * - Elle ne s'applique **qu'aux Server Actions**. Les **route handlers**
 *   n'ont **aucune** borne de corps du framework dans `next@16.4.6` — la
 *   seule option nouvelle, `experimental.proxyClientMaxBodySize` (et son alias
 *   `experimental.middlewareClientMaxBodySize`), est une borne
 *   **middleware/proxy** (elle borne le corps *transmis* par le proxy), et
 *   elle n'est **pas** renseignée. C'est pourquoi le middleware en pose une
 *   **de son côté** (`src/middleware.ts`), qui couvre **toutes** les routes
 *   servies — y compris les points d'entrée Auth.js, dont le handler lit le
 *   corps **entièrement** et **sans limite** (`@auth/core`, `getBody`).
 *   Mesuré : un `POST` de connexion de **1,2 Mio** est refusé en `413` par
 *   le **middleware** (JSON `{"error":"payload-too-large"}`), non par le
 *   framework.
 * - Le refus du framework est **effectif** mais son **statut HTTP** est
 *   **`500`**, pas `413` : `next@16.4.6` lève une `ApiError(413)`
 *   (`action-handler.js:653`) qu'il ne propage pas sur le chemin d'une
 *   Server Action appelée en `POST` : l'erreur remonte au rendu, qui
 *   **écrase** le statut par `500`
 *   (`node_modules/next/dist/server/app-render/app-render.js:2524`).
 *   L'action **n'est pas exécutée** : aucune écriture n'a lieu. C'est
 *   **mesuré** par la preuve `P7.5` (cas (c) : statut `500`, zéro écriture ;
 *   cas (e) : un `POST` dans la limite répond `200`).
 * - Le risque résiduel « déni de service non authentifié » est **assumé et
 *   documenté**, cette borne en **réduit** la surface sans pretendre le
 *   supprimer. La migration vers `next@16.4.6` — seule façon de **fermer**
 *   la famille d'avis « déni de service non authentifié » — a été **faite**
 *   (amendement CDC `v2.30`, ratifié le 18/12/2026) : les **2**
 *   vulnérabilités runtime de `next@14.2.35` sont **closes**.
 *
 * ## `allowedOrigins` — volontairement **vide**
 *
 * `experimental.serverActions.allowedOrigins` n'est **pas** renseigné, et ne
 * doit pas l'être : cette option **contourne** le contrôle CSRF de Next.js
 * (elle déclare des origines *autorisées à outrepasser* la comparaison entre
 * l'en-tête `Origin` et l'hôte — le point de décision est
 * `node_modules/next/dist/server/app-render/action-handler.js:424-457`, et
 * la comparaison elle-même est faite par
 * `node_modules/next/dist/server/app-render/csrf-protection.js:75-85`),
 * elle ne le **restreint** pas. La renseigner **affaiblirait** la protection
 * mesurée contre un appareil du réseau. Le contrôle CSRF reste donc celui de
 * Next.js, actif par défaut.
 *
 * > **Ce que le contrôle CSRF ne couvre pas** : une requête `POST` **sans**
 * > en-tête `Origin` n'est **pas** refusée — Next.js se contente d'avertir
 * > (`action-handler.js:280-283`). La protection utile reste alors
 * > l'**authentification** de l'action (`resolveActor`), qui refuse toute
 * > vente sans session. C'est précisément pourquoi la **borne de corps** est
 * > indispensable : elle borne la mémoire chargée **avant** même ces
 * > contrôles.
 */
const SERVER_ACTIONS_BODY_SIZE_LIMIT = "256kb";

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  /*
   * Racine de **traçage des fichiers** (`outputFileTracingRoot`).
   *
   * `next@16` infère la racine du projet en remontant les **fichiers de lock**
   * depuis le répertoire courant. Le dépôt est imbriqué dans un répertoire qui
   * porte lui-même un `package-lock.json` (`/home/patson/package-lock.json`) :
   * cette inférence s'arrêtait sur la **limite du dépôt Git**, et Next
   * signalait — mesuré sur `next@16.4.6` :
   *
   * > `Warning: Next.js ignored package-lock.json in /home/patson because it is
   * > outside the current Git repository (/home/patson/patson-dev/kwame).`
   *
   * La valeur est donc **posée explicitement** sur la **racine du dépôt** — le
   * répertoire qui contient ce fichier de configuration. `import.meta.dirname`
   * est retenu (et non `process.cwd()`) parce qu'il ne dépend **pas** du
   * répertoire depuis lequel la commande est lancée : `next build` accepte un
   * argument de répertoire, et `process.cwd()` pourrait alors désigner un
   * autre dossier que la racine du dépôt.
   */
  outputFileTracingRoot: import.meta.dirname,
  experimental: {
    serverActions: {
      bodySizeLimit: SERVER_ACTIONS_BODY_SIZE_LIMIT,
      /*
       * `allowedOrigins` reste **absent** — donc vide, comme le défaut : voir
       * la justification ci-dessus, le renseigner **contournerait** le
       * contrôle CSRF au lieu de le restreindre.
       */
    },
  },
  generateBuildId: () => buildId,
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
};

export default withSerwist(withNextIntl(nextConfig));
