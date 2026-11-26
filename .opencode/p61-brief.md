# Sous-lot `P6.1` — **Revue de couverture & recette des critères**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P6.1` (phase 6 — Recette, durcissement & livraison) — **premier lot de la phase 6**
- **Intitulé** : revue de couverture des **133 exigences** + recette des **16 critères `AC-01`→`AC-16`**.
- **Agent responsable** : `p6-recette`
- **Livrables CDC** : **6.1** (revue de couverture) · **6.2** (recette)
- **Exigences exactes** : `§16.9` (matrice de couverture) + les **16 `AC`** de `CRITERES_ACCEPTATION.md`

### Ce que le projet a DÉJÀ fait pour toi

Tout le code et **toutes** les preuves existent : **33/37 sous-lots validés**, phases 1 à 5 clôturées.
Tu ne construis **aucune** fonctionnalité : tu **recettes**, tu **prouves** et tu **traces**.

## 2. Ce que tu dois produire — **exactement 3 livrables**

### Livrable 1 — `docs/RECETTE.md` : le **journal de recette** (16 critères)

Pour **chacun** des **16 `AC`** de `CRITERES_ACCEPTATION.md` §2 et §3 :

| Colonnes | Contenu |
| :--- | :--- |
| `ID` | `AC-01` … `AC-16` |
| `Critère` | le libellé **contractual**, repris **inchangé** |
| `Exigences` | les identifiants du CDC que le critère fonde (repris de `CRITERES_ACCEPTATION.md` §2) |
| `Statut` | `✅` · `❌` · `⚠️` — **binaire**, jamais de « conforme à 80 % » (§1 du fichier) |
| **Preuve** | **la** preuve qui l'établit : nom du fichier de test, cas de test, ou nom de preuve HTTP + nombre de cas |
| **Constat** | le **chiffre** qui rend le verdict incontestable (ex. « 14/14 », « 11 500 − 10 250 = 1 250 FCFA », « 5 ventes, 5 synchronisées, 0 perte ») |
| **Réserve** | si `⚠️` : ce qui reste à faire, **où** et **par qui** |

**Règle impérative du §1 du fichier de recette** : *« Traçabilité corrective — toute non-conformité est consignée dans le journal **avant** correction »*. Tu constates, tu consignes, tu ne corriges pas (les corrections sont des sous-lots, avec l'architecte).

**Tu ne modifies pas `CRITERES_ACCEPTATION.md`** : tu produis le journal, **l'architecte applique** les statuts au fichier contractuel.

### Livrable 2 — `docs/COUVERTURE.md` : la **matrice de couverture** des 133 exigences

Pour **chacune** des **133 exigences** du CDC (§16.9 liste les identifiants par phase) :

| Colonnes | Contenu |
| :--- | :--- |
| `ID` | l'identifiant (`RG-…`, `FCT-…`, `NFR-…`, `UI-…`, `I18N-…`, `SEC-…`, `CTX-…`) |
| `Phase` | la phase de livraison |
| `Preuve` | le **fichier de test** ou la **preuve HTTP** qui la démontre (chemin + cas) |
| `Écran` | le fichier d'interface qui la rend visible (si applicable) |
| `Statut` | `✅` couverte · `⚠️` couverte **avec réserve** (préciser) · `❌` **non couverte** (préciser) |

**Règle** : **0** exigence `❌` à la fin. Une exigence `⚠️` doit nommer sa réserve. Si tu découvres une exigence réellement non couverte, **signale-la** — c'est une anomalie bloquante, pas un détail de rédaction.

### Livrable 3 — `scripts/check-coverage.ts` : le **garde-fou** de couverture

Un script **automatisé** (dépôt `scripts/`, le tien — sauf `db.sh` et `verify-db.ts`) qui :

1. extrait la liste des **133 identifiants** du CDC (§16.9) ;
2. extrait la liste des identifiants **couverts** par ton `docs/COUVERTURE.md` ;
3. échoue si un identifiant du CDC n'est **pas** couvert, ou si un identifiant couvert **n'existe pas** dans le CDC (typo) ;
4. échoue si un fichier de preuve cité **n'existe pas** ;
5. affiche un résumé chiffré (couverts / totaux) et un code de sortie `0` / `1`.

Ce script est le **garde-fou** : il interdit qu'une couverture « bureaus » sobrevive à la livraison. Ajoute-le à `package.json` sous `npm run quality:coverage` (c'est le **seul** fichier `package.json` que tu touches, et **uniquement** pour cette entrée de script).

## 3. Décisions de l'architecte (`D1` → `D12`) — **impératives**

**D1 — Tu RECETTES, tu ne corriges pas.** Tu constates et tu traces. Une correction de code discovered par la recette est un **sous-lot** : tu la **signales** dans ton rapport, tu ne l'implémentes pas (sauf si elle est **bloquante pour le script de couverture**, et dans ce cas tu t'arrêtes et tu le dis).

**D2 — Tu rejoues les preuves, tu ne cites pas le journal.** Chaque verdict `✅` doit reposer sur une preuve **rejouée par toi**, avec son **nombre de cas** et son **constat chiffré**. Les entrées de `SUIVI.md` sont une **trace d'historique**, **pas** une preuve : elles disent ce qui a été fait, elles ne le prouvent pas.

**D3 — Le statut `AC-01` (vente en moins de 30 s).** Le **budget machine** est établi (cycle serveur complet **180–225 ms** de médiane, **275 ms** au pire, sur catalogue de **1 000 produits** ; recherche **71–88 ms** < 200 ms exigé par `NFR-01`). Le **geste humain** (scan physique, saisie, terminal MoMo, impression) **n'est pas mesurable par une machine** et **aucun temps humain n'a été simulé**. Tu **rejoues** la mesure machine, tu **mesures** ce qui est mesurable, et tu statues `⚠️` avec une réserve **explicite** : *« le geste humain reste à chronométrer en recette terrain »*. Tu ne tires **jamais** un `✅` sur un critère dont la part humaine n'est pas vérifiée.

**D4 — Le statut `AC-13` (PWA installée sur Android + Mode ENEO).** Ce qui est **prouvé** : le manifeste est servi, les icônes **PNG** (192/512/`maskable`) existent, `start_url = /pos`, `display: standalone`, thème `#09090B`, et le Mode ENEO Outage est **1 clic** avec **14/14** contrastes OLED AA/AAA. Ce qui **n'est pas** prouvable ici : l'**installation réelle** sur un appareil Android et le **lancement hors-ligne** — l'outillage ne comporte **aucun navigateur piloté** et `D17` de `P5.1` interdit d'ajouter une dépendance. Statut `⚠️`, réserve : *« installation et lancement hors-ligne à confirmer sur un poste Android réel (recette terrain) »*.

**D5 — Le statut `AC-10` (bascule FR/EN instantanée).** Tu vérifies la bascule **côté serveur** (cookie `KWAME_LOCALE`, Server Action `setLocaleAction`, `router.refresh()`, **aucun rechargement plein écran**) et le **couvrement i18n** de l'écran de caisse (`I18N-03`). Si la preuve est **partielle**, tu dis **quelle part** manque.

**D6 — Les seuils chiffrés sont bloquants** (§1) : **30 s**, **5 ventes**, **J-30**, **10 %**. Un seuil non tenu ⇒ `❌` pour le critère qui le fonde, et tu le **signales** comme anomalie bloquante.

**D7 — Les 16 `AC` couvrent 133 − 17 exigences.** Les exigences **non couvertes** par un `AC` (auth, rôles, stock, fournisseurs, offline partiel, analytics…) doivent **quand même** figurer dans `docs/COUVERTURE.md` avec leur preuve : la couverture des **133** est l'objet du livrable 2, indépendamment des 16 `AC`.

**D8 — Un `AC` ne peut être `✅` que si son **critère contractuel** est entièrement satisfait.** Une réserve sur un **seuil chiffré** ou sur une **part non vérifiable** ⇒ `⚠️`, jamais `✅`.

**D9 — Les réserves sont des **actions**, pas des notes.** Chaque réserve nomme : **ce qui reste**, **où** (fichier, écran, phase), **qui** (recette terrain `P6.1`/`P6.2` ? `P6.3` ?), et **comment on la lève** (une action vérifiable).

**D10 — Tu ne modifies pas** `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`, ni `prisma/**`, ni `src/server/{cash,sales,stock}/**`, ni `src/app/(pos)/**`, ni `src/components/pos/**`, ni `src/middleware.ts`, ni `src/server/auth/**`.

**D11 — Tu ne modifies le code que dans `tests/**` et `docs/**` et `scripts/**`** (hors `db.sh`, `verify-db.ts`). Si une preuve supplémentaire est nécessaire, écris-la dans `tests/**` (dépôt `p6-recette`, hors du périmètre des tests `src/lib/__tests__/**`).

**D12 — Le rapport est la preuve de ton travail** : chaque `✅` et chaque `⚠️` doit être **rejouable** par l'architecte. Donne la **commande exacte** (ou le **fichier + variable d'environnement**) pour chaque preuve.

## 4. Les preuves disponibles (rejoue-les)

Toutes sont **opt-in** : `VAR=1 npx vitest run <fichier>`.

| Preuve | Fichier | Variable | Cas attendus |
| :--- | :--- | :--- | :---: |
| `P33` | `src/lib/__tests__/p33-http-proof.test.ts` | `P33_HTTP_PROOF=1` | 14/14 |
| `P34` | `p34-http-proof.test.ts` | `P34_HTTP_PROOF=1` | 8/8 |
| `P34B` | `p34b-http-proof.test.ts` | `P34B_HTTP_PROOF=1` | 7/7 |
| `P35` | `p35-http-proof.test.ts` | `P35_HTTP_PROOF=1` | 6/6 |
| `P36` | `p36-http-proof.test.ts` | `P36_HTTP_PROOF=1` | 12/12 |
| `P37` | `p37-http-proof.test.ts` | `P37_HTTP_PROOF=1` | 10/10 |
| `P38A` | `p38a-http-proof.test.ts` | `P38A_HTTP_PROOF=1` | 9/9 |
| `P38B` | `p38b-http-proof.test.ts` | `P38B_HTTP_PROOF=1` | 5/5 |
| `P38C` | `p38c-http-proof.test.ts` | `P38C_HTTP_PROOF=1` | 7/7 |
| `P38C_PACK` | `p38c-pack-sale-proof.test.ts` | `P38C_PACK_SALE_PROOF=1` | 3/3 |
| `P41` | `p41-http-proof.test.ts` | `P41_HTTP_PROOF=1` | 6/6 |
| `P41BIS` | `p41bis-http-proof.test.ts` | `P41BIS_HTTP_PROOF=1` | 5/5 |
| `P42A` | `p42a-http-proof.test.ts` | `P42A_HTTP_PROOF=1` | 5/5 |
| `P42B` | `p42b-http-proof.test.ts` | `P42B_HTTP_PROOF=1` | 6/6 |
| `P42C` | `p42c-http-proof.test.ts` | `P42C_HTTP_PROOF=1` | 6/6 |
| `P43` | `p43-http-proof.test.ts` | `P43_HTTP_PROOF=1` | 7/7 |
| `P43BIS` | `p43bis-http-proof.test.ts` | `P43BIS_HTTP_PROOF=1` | 6/6 |
| `P44` | `p44-http-proof.test.ts` | `P44_HTTP_PROOF=1` | 6/6 |
| `P51` | `p51-http-proof.test.ts` | `P51_HTTP_PROOF=1` | 10/10 |
| `P52` | `p52-http-proof.test.ts` | `P52_HTTP_PROOF=1` | 6/6 |
| `P53` | `p53-http-proof.test.ts` | `P53_HTTP_PROOF=1` | 5/5 |

> **Protocole** : après `npm run build`, **redémarrer le serveur** (`.opencode/serve.sh` arrête `next-server`
> **et** `next start`, puis attend le HTTP 200). Après **tout** `npm run db:reset`, **redémarrer le
> serveur**. Les preuves se rejouent **une par une** (elles partagent la base), et
> `npm run db:verify` (**137/137**) est relancé **après chacune**.

**Autres garde-fous déjà en place** (ce sont des preuves, cites-les) : `npm run db:verify`
(**137/137** — dont J-30 et FEFO), `npm run quality:todos` (**0 occurrence**), `npx tsc --noEmit`,
`npm run lint`, `npm run build`, la parité i18n (test `src/lib/__tests__/i18n.test.ts`), le test de
navigation (`src/lib/__tests__/shell-navigation.test.ts`), le test de reçu
(`src/lib/__tests__/p38b-receipt-service.test.ts` — **783 octets**), le test de permissions
(`src/lib/__tests__/auth-permissions.test.ts`), le test du Service Worker (`src/lib/__tests__/…`
— 8 garde-fous §4.1).

## 5. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0**) · `npm run db:verify` (**137/137**) · **`npm run quality:coverage`
(nouveau — doit sortir en `0`)** · les **21** preuves HTTP, **une par une** · parité i18n.

## 6. Rapport (4 parties)

1. **Journal de recette** : les **16** critères, avec statut, preuve rejouée, constat chiffré, réserve.
2. **Couverture** : le résumé chiffré (133 exigences : couvertes / avec réserve / non couvertes) et la **liste des `❌`** s'il y en a.
3. **Anomalies** : toute non-conformité constatée, **consignée avant toute correction** (règle §1 du fichier de recette), avec sa gravité et le sous-lot qui devrait la traiter.
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le projet, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`.
