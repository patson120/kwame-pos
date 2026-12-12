# Sous-lot `P8.3` — **Audit du manifeste d'actions partagé** (mesurer, puis trancher)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **3ᵉ lot de la phase 8** (« Fiabilisation & closure »), ouverte le 03/12/2026.

## 1. Identité du sous-lot

- **ID** : `P8.3` — 3ᵉ lot de la phase 8
- **Intitulé** : **mesurer** le risque réel du manifeste d'actions partagé, puis **trancher** —
  refactor justifié, ou **clôture du sujet**
- **Agent responsable** : `p6-recette` (audit transverse, dépôt `docs/**` + `scripts/**`)
- **Risque traité** : `E6` — **34** composants clients importent un module `"use server"`
  (risque mesuré en `P7.2`)
- **Exigences concernées** : `SEC-01` `SEC-04` `NFR-05`
- **Dépendances** : `P7.5` ✅

## 2. Le fait, en termes de boutique

Quand un module `"use server"` est importé par un **composant client**, Next.js y joint le
**manifeste des actions** : le navigateur reçoit alors la **liste des actions serveur** de ce
module, et peut les **invoquer directement** — sans passer par l'interface.

Ce n'est **pas**, en soi, une faille : une Server Action reste une **Server Action** — elle
s'exécute **côté serveur**, avec **son** contrôle de session et **ses** contrôles de permission.
La question qui n'a **jamais été tranchée** est la suivante :

> **Chaque action exposée dans un chunk client re-vérifie-t-elle sa session et sa permission
> côté serveur ?**

- Si **oui** : l'exposition est un problème d'**hygiène** (poids de bundle, surface d'appel),
  pas une faille → le sujet peut être **clôturé**, et le dossier doit le dire clairement.
- Si **non** (ou partiellement) : il y a une **vraie** surface d'attaque, et le sujet ne peut
  **pas** être clôturé : il faut un **refactor**, découpé **un sous-lot par dépôt**.

C'est **exactement** ce que ce sous-lot doit établir, **par des mesures**, pas par des
suppositions.

## 3. Ce que tu dois livrer

### 3.1 La **mesure** — obligatoire, chiffrée, reproductible

1. **Qui est concerné** : la liste **exacte** des **composants clients** (fichiers `"use client"`)
   qui importent un module `"use server"` — **nombres de fichiers et de lignes** par dépôt
   (`p1-socle` · `p2-stock` · `p3-caisse` · `p4-client` · `p5-offline`), avec le **chemin** de
   chaque fichier. Si le nombre **34** du dossier n'est plus exact, **dis-le** : un chiffre faux
   dans le dossier est pire qu'un chiffre absent.
2. **Quelle est la surface exposée** : pour chaque module `"use server"` ainsi importé, la
   **liste des actions** qu'il exporte (nom + signature), et le **nombre** d'actions exposées.
3. **Quelles sont les routes à risque** : pour chaque composant concerné, la **route** qui le
   rend (`/pos`, `/debts`, `/customers`, `/admin/…`…), et donc le **rôle** / la **permission**
   attendue sur cette route.
4. **La question décisive — la re-vérification serveur** : pour **chaque** action exposée,
   dire **explicitement** si elle re-vérifie, côté serveur :
   - la **session** (utilisateur authentifié) ;
   - la **permission / le rôle** requis par la route et par l'action.

   ➜ Produis un **tableau de décision** : `action` · `route` · `session re-vérifiée ?` ·
   `permission re-vérifiée ?` · `verdict` (`sûr` / `à durcir` / `fausse positive`).

   **Méthode attendue** : lecture du **code source** de chaque action (pas de supposition) ;
   le cas échéant, une **exécution** (preuve HTTP ou de service) qui montre le refus
   (`401` / `403` / refus métier) sur un appel **direct** de l'action, sans passer par l'UI.
   ➜ Une action qui **ne** re-vérifie pas **rien** est un **finding bloquant** : elle est
   signalée à l'architecte **avant** toute conclusion.

### 3.2 L'**ordre de priorité** — si et seulement si un refactor est justifié

- Hiérarchisation **argumentée** : par **exposition réelle** × **sévérité** (une action d'écriture
  non re-vérifiée devant une action de lecture déjà protégée), **pas** par ordre alphabétique.
- Pour chaque trouvaille : le **contournement** qu'elle rend possible, **en une phrase**, et
  l'**exploitation** (qui, quoi, quel impact).

### 3.3 La **décision argumentée** — l'objet même du sous-lot

Deux issues, **et une seule** :

| Issue | Ce qu'elle implique |
| :--- | :--- |
| **A — « refactor justifié »** | le sujet **reste ouvert** : tu proposes le **découpage en sous-lots** (un par dépôt concerné), l'**ordre**, et le **périmètre** de chacun. **Tu ne les engages pas** : `PLAN.md` est la propriété de l'architecte, et la création de sous-lots est **décidée par le chef de projet** |
| **B — « clôture du sujet »** | le risque est **inexistant ou déjà couvert** : tu le **prouves**, et tu consignes la clôture dans l'**inventaire anti-fraude** (`quality:security`) et dans le dossier de recette, pour que le sujet ne **ressuscite** pas |

➜ **Arbitrage** : le dossier doit **recommander** une issue, et **expliquer pourquoi l'autre
est moins bonne**. Une décision non motivée est un rapport rejeté.

### 3.4 Le **livrable** documentaire

- Un **document** dans `docs/**` (dépôt `p6-recette`) : le constat, les **tableaux de mesure**,
  la **décision**, ses **conséquences**, et ce qui **reste ouvert** le cas échéant.
- Le fichier de l'**inventaire anti-fraude** (`scripts/check-security.ts` — dépôt `p6-recette`) :
  si la décision est **B**, la ligne correspondante doit être tracée ; si elle est **A**, la
  ligne doit porter le **renvoi** à la décision et le **caractère ouvert** du sujet.
  ➜ Le **compteur** de l'inventaire (`40 ✅ · 1 ⚠️ · 0 ❌` au dernier relevé) doit rester
  **juste** : il est cité dans `docs/**` et dans le `README.md`.
- Si un compteur de `docs/**` ou du `README.md` doit changer, tu le **changes** (dépôts
  `p6-recette` / `architecte` : le `README.md` est **hors** de ton dépôt → **signale-le**,
  l'architecte le corrige).

## 4. Ce que tu ne fais pas

- Tu ne **refactores** **aucun** composant des autres dépôts (`p1-socle` · `p2-stock` ·
  `p3-caisse` · `p4-client` · `p5-offline`) : le refactor éventuel sera **un sous-lot par
  dépôt**, décidé après ton audit et validé par le chef de projet.
- Tu ne modifies **aucun** fichier contractuel (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`,
  `TEMPLATE_RECU.md`) ni aucun fichier de `prisma/**`, `locales/**`, `src/app/**`,
  `src/server/**`, `src/components/**`, `src/lib/**` — **hors** `scripts/check-security.ts`
  et `docs/**`, expressément accordés.
- Tu ne modifies **aucun** verdict des **16 `AC`** ni des **133 exigences** : l'audit
  **documente** un risque, il ne le **règle** pas.
- Tu ne committes pas, tu ne pousses pas.

## 5. Accords de dépôt demandés (accord de l'architecte — consigné au § 5 de `SUIVI.md`)

| Dépôt | Titulaire | Accord demandé pour ce sous-lot |
| :--- | :--- | :--- |
| `docs/**` | `p6-recette` | **accordé** : **création** du document d'audit + mises à jour **strictement bornées** aux compteurs que ton audit rend faux |
| `scripts/check-security.ts` | `p6-recette` | **accordé** : mise à jour **bornée** à la ligne d'inventaire concernée (et à son compteur) — **aucun** autre changement de comportement du garde-fou |
| `src/**` · `prisma/**` · `locales/**` | divers | **aucun** accord, **aucune** écriture |

## 6. Contrôles à exécuter (et à rapporter **chiffrés**)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` · `npm run quality:coverage` · `npm run quality:security` ·
`npm run quality:a11y` · `npm run quality:code` · `npm run quality:deadcode` · `npm run quality:docs` ·
`npm run quality:all` · `npm run db:verify` (**137/137**).

➜ Si ton audit conclut **A** (refactor justifié) : le **rejeu de la campagne de preuve** n'est pas
exigé (tu ne changes aucun produit) ; **rejoue en revanche** toute preuve dont tu as modifié le
**comportement attendu** — a priori **aucune**.

## 7. Ce que je veux lire dans ton rapport

1. Le **tableau de mesure** (§ 3.1) — les **34** (ou le nombre **réel**) composants, par dépôt.
2. Le **tableau de décision** (§ 3.1.4) — `action` × `session` × `permission` × `verdict`, avec
   la **méthode** de vérification (lecture de code **et/ou** exécution) **pour chaque ligne**.
3. Les **constats** (§ 3.3) — l'issue recommandée **et** l'argument qui écarte l'autre.
4. L'**impact sur les compteurs** (inventaire anti-fraude, `docs/**`, `README.md`) — ce qui
   change, ce qui ne change pas, et ce que l'architecte doit corriger **lui-même**.
5. La liste des **points à valider** par l'architecte, et ce que tu as **refusé de faire**
   (et pourquoi).
