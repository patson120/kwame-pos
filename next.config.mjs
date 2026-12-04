/**
 * Configuration Next.js 14 (App Router).
 *
 * Garde-fous §4.1 du CDC :
 *  - build webpack (comportement par défaut de `next build` sur Next 14 ; Turbopack
 *    n'est jamais activé, aucun flag `--turbo` n'est utilisé dans les scripts npm) ;
 *  - le Service Worker est **compilé** au build par `@serwist/next` en stratégie
 *    `injectManifest` (`src/app/sw.ts`) : le précache est donc maîtrisé, exigence
 *    structurante du garde-fou §4.1 n° 1.
 *
 * `eslint.ignoreDuringBuilds` : le runner ESLint embarqué de Next 14 ne sait pas
 * piloter la configuration *flat* d'ESLint 9 (le projet utilise `eslint.config.js`
 * + `typescript-eslint` `strictTypeChecked`). Le lint est donc exécuté séparément
 * et de façon obligatoire via `npm run lint` (`eslint .`), qui est la commande de
 * référence du projet.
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
 * ## Ce que fait réellement `next@14.2.35` (mesuré, pas supposé)
 *
 * La valeur est lue par le framework à trois endroits :
 *
 * | Emplacement | Effet |
 * | :--- | :--- |
 * | `node_modules/next/dist/server/config.js:429-435` | **validation** de la configuration : la valeur est lue par `parseInt(...)` (ligne 431) et le build **échoue** si elle vaut `NaN` ou `< 1` (lignes 432-433). `"256kb"` → `parseInt` → `256` → **acceptée**. |
 * | `node_modules/next/dist/server/base-server.js:1312` | **remise** de la configuration au rendu : `serverActions: this.nextConfig.experimental.serverActions` — c'est donc bien **cette** valeur qui est lue à l'exécution, et non une valeur par défaut. |
 * | `node_modules/next/dist/server/app-render/action-handler.js:493-494` | **conversion** de la valeur : `require("next/dist/compiled/bytes").parse("256kb")` → **262 144** octets. |
 *
 * > Le message d'erreur de `config.js:433` (« … larger than 1MB ») est
 * > **trompeur** : le contrôle réel est `value < 1` (ligne 432), pas une
 * > plancher de 1 Mio. Une valeur en octets est donc acceptée telle quelle,
 * > et `"256kb"` est **validée** par le build — ce que vérifie la preuve
 * > `P7.5` (le build du projet passe, et `.next/required-server-files.json`
 * > porte exactement `{"bodySizeLimit":"256kb"}`).
 * >
 * > Sans cette option, le framework retombe sur son défaut — la chaîne
 * > `"1 MB"` (`action-handler.js:493`), soit **1 048 576 octets**. La valeur
 * > posée ici **divise donc par quatre** le plafond effectif.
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
 * ## Ce que la borne ne couvre pas (risque résiduel assumé)
 *
 * - Elle ne s'applique qu'aux **Server Actions** : elle ne borne pas le corps
 *   d'une requête de navigation (`GET`).
 * - Elle borne le corps des requêtes **non `multipart`** — c'est-à-dire
 *   **exactement** le protocole des Server Actions du POS (arguments JSON,
 *   `text/plain`) : le corps y est lu **entièrement**, puis sa **longueur de
 *   chaîne** est comparée à la limite
 *   (`action-handler.js:488-495`).
 * - Pour les requêtes **`multipart/form-data`**, elle ne borne que
 *   **chaque champ** (`action-handler.js:412-432` : `busboy` borné par
 *   `fieldSize`) : le volume **total** d'une requête `multipart` n'est donc
 *   **pas** borné par cette option. Les écritures `multipart` du POS
 *   (création de produit, inventaire physique, remboursement de dette) ne
 *   portent que des **champs texte** — aucun fichier n'est téléversé — et
 *   pèsent **moins de 1 Kio**. Elles passent par la branche **`fetch`**
 *   (l'en-tête `Next-Action` est présent), donc par la branche bornée.
 *   La branche dite **« MPA »** — un `<form action={…}>` sans JavaScript,
 *   donc sans en-tête `Next-Action` (`action-handler.js:433-476`) — ne
 *   **connaît aucune** borne de champ : elle convertit le corps en
 *   `FormData` sans limite. **Le POS n'emploie pas ce chemin** : ses
 *   formulaires sont soumis par JavaScript, en appel de Server Action.
 * - **Elle compare une longueur de caractères, pas un nombre d'octets** :
 *   `action-handler.js:492-495` mesure `actionData.length`, la longueur de la
 *   chaîne **décodée** (unités de code UTF-16), et non la taille du corps
 *   reçue. Un corps dont les caractères occupent plusieurs octets est donc
 *   mesuré **plus court** que sa taille réelle : pour des caractères latins
 *   accentués (2 octets) le plafond effectif monte à ≈ **512 Kio**, pour des
 *   caractères hors du plan multilingue de base (4 octets) à ≈ **1 Mio**. La
 *   borne de **réception** du middleware (**1 Mio**, `src/middleware.ts`)
 *   borne, elle, le volume réel de mémoire chargé — **sauf** le corps en
 *   transfert par morceaux, qui échappe à toute borne de réception
 *   (`src/lib/access-protocol.ts`).
 * - Elle est vérifiée **après** lecture du corps en mémoire
 *   (`action-handler.js:488-492` : le corps est lu et concaténé **avant** la
 *   comparaison). La borne qui protège réellement la mémoire est donc celle
 *   du middleware, appliquée **sur l'en-tête `Content-Length`**, donc **avant**
 *   lecture. Les deux bornes sont complémentaires : la première arrête le
 *   **traitement**, la seconde arrête la **réception**.
 * - Elle ne s'applique **qu'aux Server Actions**. Les **route handlers**
 *   n'ont **aucune** borne de corps dans `next@14.2.35` : c'est pourquoi le
 *   middleware en pose une **de son côté** (`src/middleware.ts`), qui couvre
 *   **toutes** les routes servies — y compris les points d'entrée Auth.js,
 *   dont le handler lit le corps **entièrement** et **sans limite**
 *   (`@auth/core`, `getBody`).
 * - Le refus du framework est **effectif** mais son **statut HTTP** est
 *   **`500`**, pas `413` : `next@14.2.35` lève une `ApiError(413)`
 *   (`action-handler.js:495-499`) qu'il ne propage pas sur le chemin d'une
 *   Server Action appelée en `POST` : l'erreur remonte au rendu, qui
 *   **écrase** le statut par `500`
 *   (`node_modules/next/dist/server/app-render/app-render.js:842-844`).
 *   L'action **n'est pas exécutée** : aucune écriture n'a lieu. C'est
 *   **mesuré** par la preuve `P7.5` (cas (c) : statut `500`, zéro écriture ;
 *   cas (e) : un `POST` dans la limite répond `200`).
 * - La migration de `next` vers `16.4.6` — seule façon de **fermer** la
 *   famille d'avis « déni de service non authentifié » — reste **hors pile**
 *   imposée par le CDC § 2 et **planifiée après le sign-off** (`P6.4`) : le
 *   risque résiduel est **assumé et documenté**, cette borne en **réduit** la
 *   surface sans pretendre le supprimer.
 *
 * ## `allowedOrigins` — volontairement **vide**
 *
 * `experimental.serverActions.allowedOrigins` n'est **pas** renseigné, et ne
 * doit pas l'être : cette option **contourne** le contrôle CSRF de Next.js
 * (elle déclare des origines *autorisées à outrepasser* la comparaison entre
 * l'en-tête `Origin` et l'hôte — le point de décision est
 * `node_modules/next/dist/server/app-render/action-handler.js:284-290`, et
 * la comparaison elle-même est faite par
 * `node_modules/next/dist/server/app-render/csrf-protection.js:86-88`),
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
  eslint: {
    ignoreDuringBuilds: true,
  },
  generateBuildId: () => buildId,
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
};

export default withSerwist(withNextIntl(nextConfig));
