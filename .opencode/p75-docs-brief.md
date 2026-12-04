# Tâche d'accompagnement `P7.5` — **mise à jour documentaire du risque résiduel borné**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Ce n'est pas un sous-lot** : c'est une **tâche d'accompagnement** du sous-lot
> `P7.5` (dernier lot de la phase 7), dont le **code est déjà livré et re-contrôlé**.
> Tu n'écris **que** dans `docs/**`.

## 1. Contexte

Le sous-lot `P7.5` (« durcissement de la surface d'attaque locale ») a été livré par
`p3-caisse` et **re-contrôlé par l'architecte** :

- `npx tsc --noEmit` **0** · `npm run lint` **0/0** · `npm run build` **OK (26 routes)** ·
  `npx prisma validate` **valide** · `npm test` **1 397 passés / 0 échec** ·
  les **7** garde-fous `quality:*` à **0 anomalie** · `npm run db:verify` **137/137** ;
- preuve `P7.5` rejouée par l'architecte : **17/17** (10 cas HTTP `P75_HTTP_PROOF=1` +
  7 cas statiques) ;
- **14 non-régressions** rejouées une par une : **97/97** vertes ;
- **dents prouvées** par **2 mutations contrôlées** de l'architecte
  (`M-P75-M1` : `bodySizeLimit` retiré ⇒ 3 tests rouges ; `M-P75-M2` : restriction de
  méthode neutralisée ⇒ 4 tests rouges), **toutes retirées**.

**Ce que la documentation dit encore** : que la famille « déni de service non authentifié »
sur les Server Components / Server Actions est une **exposition ouverte — risque résiduel réel**,
sans mentionner les deux bornes et le refus de méthode désormais en place. **C'est faux depuis
`P7.5`** : le risque est **borné**, pas supprimé. C'est l'objet de ta tâche.

## 2. Ce qui a été livré (les faits exacts à écrire)

### 2.1 Les deux bornes

| Borne | Porteur | Ce qu'elle arrête | Valeur |
| :--- | :--- | :--- | :---: |
| **Traitement** | `experimental.serverActions.bodySizeLimit` (`next.config.mjs`) | le corps qu'une Server Action accepte de **traiter** | **256 Kio** (262 144 o) |
| **Réception** | middleware (`src/middleware.ts`, sur l'en-tête `Content-Length`, via `MAX_REQUEST_BODY_BYTES` de `src/lib/access-protocol.ts`) | le corps que le serveur accepte de **charger en mémoire** | **1 Mio** (1 048 576 o) |

Les deux bornes sont **complémentaires**, pas redondantes : la borne de réception arrête la
requête **avant** la lecture du corps, la borne de traitement arrête l'**exécution** de l'action.
L'ordre est **intentionnel** : une borne de réception **sous** la borne de traitement rendrait
celle-ci inatteignable et deviendrait une déclaration morte.

### 2.2 La justification de la valeur `256 Kio`

Le pire cas **légitime mesuré** est de **43 814 octets** (≈ 42,8 Kio) : un panier de
**120 lignes**, chaque ligne portant la note la plus longue que l'interface autorise
(240 caractères). La marge est donc de **5,98×**. La borne tolérerait **717 lignes**
entièrement annotées. Une valeur plus basse (64 Kio, 128 Kio) **casserait une vente en
boutique** — c'est le risque principal du lot, pas l'absence de borne.

Les mesures sont **rejouables** : la preuve `P7.5`, cas (h), recalcule les mêmes corps à partir
des mêmes formes d'arguments et vérifie la marge.

### 2.3 Le refus de méthode

Les verbes que l'application **n'implémente pas** — `PUT`, `PATCH`, `DELETE` — sont refusés
**avant** l'application, en **`405`**, en **JSON** (`{ "error": "method-not-allowed" }`), avec
l'en-tête **`Allow: GET, HEAD, POST`** (RFC 9110 §15.5.6).

- Le refus est **indépendant de la session et de la permission** : c'est une restriction de
  **surface**, pas une permission — un utilisateur authentifié **et** autorisé obtient le même
  refus qu'un visiteur anonyme.
- Le dépôt ne contient qu'**un seul** route handler (`src/app/api/auth/[...nextauth]/route.ts`,
  qui n'exporte que `GET` et `POST`) et **aucune** Server Action invoquée autrement qu'en `POST` :
  le refus ne peut donc rien casser. C'est **prouvé statiquement** par
  `src/lib/__tests__/p75-surface-contract.test.ts`, cas (f).

### 2.4 Les points d'entrée Auth.js — un changement de périmètre à signaler

`/api/auth/**` **n'est plus exclu** du middleware : il le traverse pour subir les deux refus de
surface, puis est **laissé passer** sans consulter la session ni les permissions (son flux de
connexion est **inchangé**). Raison : c'est le point d'entrée **non authentifié** du projet, et
`next@14.2.35` ne pose **aucune** borne de corps sur un route handler — le handler d'Auth.js lit
le corps de la requête de connexion **entièrement** et **sans limite** (`@auth/core`, `getBody`).
Sans ce passage, un `POST /api/auth/callback/credentials` volumineux resterait à découvert.

### 2.5 Ce qui **reste** non couvert (à écrire tel quel — ne le minimise pas)

- **Le transfert par morceaux** (`Transfer-Encoding: chunked`) ne déclare pas de longueur : il
  **échappe** à la borne de réception. Sur une Server Action, le framework la refuse ensuite,
  mais **après** lecture. Sur un route handler (Auth.js), **aucune** autre borne n'existe : c'est
  **le seul vecteur non couvert** par le sous-lot.
- La borne de traitement compare une **longueur de caractères** (UTF-16), non un nombre
  d'octets : en octets, elle est plus permissive (≈ 512 Kio pour des caractères latins accentués).
- Le refus du framework est **effectif** (l'action n'est pas exécutée, aucune écriture) mais son
  statut HTTP est **`500`**, pas `413` (`next@14.2.35` ne propage pas l'`ApiError(413)` sur le
  chemin d'une Server Action en `POST`).
- La borne de traitement ne s'applique **ni aux route handlers**, **ni** à la branche « MPA »
  (un `<form action>` sans JavaScript, sans en-tête `Next-Action`) : le POS n'emploie pas ce chemin.
- `experimental.serverActions.allowedOrigins` reste **volontairement vide** : cette option
  **contourne** le contrôle CSRF de Next.js, elle ne le restreint pas. Le contrôle CSRF reste
  celui du framework — actif par défaut.
- **La migration `next` 16.4.6** reste **hors pile imposée** par le CDC § 2, **planifiée après
  le sign-off** : le risque est **réduit**, pas **supprimé**.

### 2.6 Les preuves

| Fichier | Nature | Volumétrie |
| :--- | :--- | :---: |
| `src/lib/__tests__/p75-local-surface.test.ts` | preuve **HTTP** (opt-in `P75_HTTP_PROOF=1`) — cas (a) à (j) | **10/10** |
| `src/lib/__tests__/p75-surface-contract.test.ts` | preuve **statique** (contract) — cas (a) à (g) | **7/7** |

Cas HTTP : (a) `PUT`/`PATCH`/`DELETE` → `405` JSON **sans effet de bord** (ni vente, ni mouvement,
ni trace d'audit) · (b) verbe interdit **sans session** → même `405` · (c) corps au-delà de la
borne de traitement → **rejeté**, aucune écriture · (d) corps au-delà de la borne de réception →
`413` JSON, **avant** chargement · (e) `POST` légitime → **vente encaissée** (le POS n'est pas
cassé) · (f) `Origin` étrangère → **refusé** (CSRF de Next.js, mesuré) · (g) `GET /pos` → **200**,
navigation intacte · (h) **pire cas légitime mesuré** (120 lignes annotées) → **encaissé** ·
(i) verbes interdits sur `/api/auth/**` → `405` JSON + `Allow` · (j) `POST` de connexion Auth.js
au-delà de 1 Mio → `413` JSON.

Cas statiques : (a) cohérence et **ordre** des deux bornes · (b) marge sur le pire cas mesuré ·
(c) seuls `PUT`/`PATCH`/`DELETE` sont refusés (`GET`, `HEAD`, `POST`, `OPTIONS` ne le sont
**jamais**) · (d) borne de réception appliquée **au seuil exact** · (e) en-tête `Allow` conforme
à la RFC 9110 · (f) **aucun** route handler n'expose `PUT`/`PATCH`/`DELETE` · (g) `/api/auth/**`
traverse bien le middleware.

## 3. Ce que tu dois écrire — périmètre **strictement borné**

| Fichier | Intervention attendue |
| :--- | :--- |
| `docs/QUALITE.md` | § 6.2.1 : la ligne « **Déni de service non authentifié** » passe de « **exposition ouverte — risque résiduel réel** » à une **exposition bornée** : cite les **deux bornes** (256 Kio / 1 Mio), le **refus de méthode** (`405` JSON + `Allow`), la justification des **43 814 o**, et le **vecteur non couvert** (transfert par morceaux). Re-measure les compteurs **périmés** de ce tableau (§ 6.2.1 cite « **24** routes », « **39** en écriture, **20** en lecture ») → valeurs **du jour**. § 7.1 (tableau de rejeu) : re-mesurer les compteurs cités. |
| `docs/DURCISSEMENT.md` | § 2 (résumé) et § 3 (inventaire) : le sous-lot `P7.5` ajoute **deux refus de surface** qui ne sont pas des actions d'audit (ils n'écrivent **rien**) — indique-le explicitement pour que l'inventaire reste **exact** (ne crée **aucune** action d'audit, ne modifie **aucun** compteur d'actions). § 7 (anomalies) : la réserve `AN-P6.2` (surface d'attaque locale) passe de « ouverte » à « **bornée — risque résiduel réduit, non supprimé** ». § 8 (état final) : re-mesurer. |
| `docs/RECETTE.md` | § 4 : ajoute la section du sous-lot `P7.5` — dans le style des sections **4.1**→**4.5** existantes (`P7.1`…`P7.4` y sont déjà traitées) : fait métier, livraison, preuve, **dents**, non-régressions. § 5 : relevé du jour (commandes et résultats). § 6 : si la réserve `AN-P6.2` y figure, la mettre à jour. |
| `docs/COUVERTURE.md` | Cite les **deux** preuves `P7.5` dans la colonne « Preuve » des lignes **`SEC-01`** et **`NFR-01`**, et ajoute une **ligne** dans le tableau des preuves (§ où `p74-settings-readonly.test.ts` est listé). Re-meure le compteur « fichiers de preuve » (**185** au moment de la mesure ; **+2** attendu). |
| `docs/SIGNOFF.md` | § 6 (risque résiduel accepté) : le risque est désormais **borné** — ajoute les deux bornes et le refus de méthode, et énonce **explicitement** ce qui **reste** non couvert (le transfert par morceaux) et que la migration reste **planifiée après le sign-off**. § 3.3 / § 5.4 : re-mesurer les compteurs. **Ne modifie ni le bloc de signature (§ 7), ni le récapitulatif, ni aucun verdict d'`AC` ou d'exigence.** |
| `docs/GUIDE_ADMIN.md` | Le tableau des risques (§ « `next@14.2.35` — **2 vulnérabilités** assumées ») : mentionne que la surface est **bornée** depuis `P7.5` et que la migration reste à arbitrer. **Reste borné à ce tableau.** |

### 3.1 Ce que tu ne touches **pas**

- **Aucun** verdict d'`AC-xx` : le décompte reste **14 ✅ / 2 ⚠️ / 0 ❌**.
- **Aucun** verdict d'exigence : le décompte reste **128 ✅ / 5 ⚠️ / 0 ❌** (`NFR-01` garde sa
  réserve — la mesure des 60 FPS reste **non mesurable ici** ; `P7.5` ne change **rien** à cette
  réserve, il ne touche qu'à la **surface d'attaque**, pas à la **performance de rendu**).
- **Aucun** fichier de code, **aucun** test, **aucun** script.
- **Aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `PLAN.md`,
  `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`).
- **Aucun** commit, **aucun** push.
- `README.md` : c'est **mon** dépôt — je le mets à jour moi-même, à partir de ton rapport.

## 4. Commandes à exécuter (et à rapporter **chiffrées**)

`npm run quality:coverage` · `npm run quality:security` · `npm run quality:a11y` ·
`npm run quality:code` · `npm run quality:deadcode` · `npm run quality:docs` ·
`npm run quality:all` · `npm run db:verify` (**137/137**) · `npm test` ·
`P75_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p75-local-surface.test.ts src/lib/__tests__/p75-surface-contract.test.ts`
(**17/17**).

> **Protocole** : le serveur de production doit être **redémarré** (`.opencode/serve.sh`)
> après un `npm run build`, et après **tout** `npm run db:reset`.
> Les preuves HTTP **modifient** la base : `npm run db:verify` doit rester à **137/137** après
> ton passage — si une preuve laisse une trace, **restaure** l'état (le `seed` est la source).

## 5. Rapport attendu — **4 parties** (`AGENTS.md` § 4)

1. **Tableau de traçabilité** : `fichier` → `section` → `§` → **ce qui a été écrit**.
2. **Commandes exécutées et résultats chiffrés**.
3. **Écarts et points à valider** (gravité + propriétaire).
4. **Non fait**.

## 6. Décisions de l'architecte — **imprératives**

- **D1** — Tu n'écris que dans `docs/**` (les **6** fichiers listés au § 3). Tu peux **lire** tout
  le dépôt. Tu ne modifies **aucun** code, **aucun** test, **aucun** script, **aucun** fichier
  contractuel.
- **D2** — Tu **n'inventes** aucune mesure : tous les chiffres viennent des commandes que tu
  rejoues. Si un chiffre déjà écrit dans `docs/**` est **périmé**, tu le **re-mesures** et tu le
  corriges — tu ne supposes pas.
- **D3** — Tu ne **minimises** pas le risque résiduel : le vecteur **non couvert** (transfert par
  morceaux) et le statut `500` du framework doivent être écrits **tels quels**.
- **D4** — Zéro placeholder, zéro `TODO`, zéro `FIXME` (`NFR-05`, `AC-14`).
- **D5** — **Aucun** commit, **aucun** push : l'engagement est fait par l'architecte.
- **D6** — **Aucun** verdict d'`AC-xx` ni d'exigence modifié. Si tu constates qu'un verdict
  **devrait** changer, tu le **signales** dans ton rapport — tu ne le changes pas.
