# Décision de l'architecte — **base de comparaison des 2 réserves de terrain** (`AC-01`, `AC-13`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Option A retenue**, sur mandat de l'utilisateur (20/12/2026) : « *fais le meilleur choix pour
> le projet dont tu es un expert* ». Aucune fonctionnalité : **documentation seule**.

## 1. La décision

**Option A** — les **2** réserves de terrain (`AC-01`, `AC-13`) sont **relevées sur la pile
livrée** (`next@16.4.6` + React 19.3.1), et **non** sur la pile abandonnée (`next@14.2.35`).

**L'option B est écartée** (campagne terrain sur l'ancienne pile : checkout `d506a4a` + build +
campagne — un poste, une demi-journée).

## 2. Pourquoi — **3 faits mesurés**

### 2.1 `AC-13` n'a **jamais** eu de « avant » — l'option B n'aurait rien produit

La réserve `AC-13` (« installation PWA + lancement hors-ligne sur poste **Android réel** ») est
**ouverte depuis `P6.1`** (novembre 2026) : le rapport de recette dit « *L'installation réelle
sur un appareil Android et le lancement hors-ligne ne sont pas vérifiables ici : l'outillage ne
comporte **aucun navigateur piloté** » (`docs/RECETTE.md` § 3, `docs/SIGNOFF.md` § 3.2).

➜ Il n'existe **aucune** mesure « avant » sur `next@14.2.35` : l'option B **reproduirait la même
réserve ouverte** sur une pile abandonnée — **coût d'un poste et d'une demi-journée, bénéfice
nul** sur la moitié du sujet.

### 2.2 Pour `AC-01`, le « avant » **utile** existe déjà : c'est le volet **machine**

C'est le **seul** volet que la migration pouvait dégrader. Il est **gelé** (`P9.1`, pile
`next@14.2.35`) et **re-mesuré** à l'identique par la campagne `P9.7` (pile `next@16.4.6`) :

| Mesure (`P38C_TIMING_PROOF`, 5 itérations, catalogue 1 000 produits) | Ancienne pile (10/12/2026) | Nouvelle pile (20/12/2026) | Delta |
| :--- | ---: | ---: | ---: |
| Cycle serveur d'une vente complète — **médiane** | **132,3 ms** | **247,8 ms** | **+115,5 ms** |
| Recherche — médiane (budget `NFR-01` : **200 ms**) | **52,0 ms** | **81,7 ms** | +29,7 ms |
| Budget machine du cycle (seuil : **5 000 ms**) | **TENU** | **TENU** | — |
| **Marge sur le seuil `AC-01`** (30 000 ms), pire cas mesuré | **29 705,4 ms** | **29 445,3 ms** | −260,1 ms |

➜ La migration **n'a pas pu** faire basculer `AC-01` : il lui faudrait que le geste humain de
l'ancienne pile fût à moins de **0,4 %** du seuil (soit du **bruit de mesure**).

### 2.3 Le volet **humain** du geste est **indépendant** de la version du framework

Scan, saisie, terminal MoMo, impression : ce sont les **mêmes gestes**, sur le **même poste**,
avec le **même opérateur**. La version de `next` n'y entre pas. Il doit être mesuré **une fois**,
sur la pile **livrée** — celle qui sera déployée en boutique.

## 3. Ce que tu dois faire (documentation)

### 3.1 `docs/SIGNOFF.md` — la décision et son cadre

§ 3.1 (les **2** réserves `AC-13` et `AC-01`) : la note « *relevé « avant » jamais produit,
décision A/B renvoyée au chef de projet* » devient : **décision prise (option A)**, avec :

- la **décision** et sa **date** (20/12/2026) et son **fondement** (mandat : « *fais le meilleur
  choix pour le projet* ») ;
- les **3 faits** ci-dessus, **chiffrés** (dont le tableau du § 2.2) ;
- la **conséquence** : une **seule** campagne terrain, sur la **pile livrée**, via
  `docs/RECETTE_TERRAIN.md` (protocole déjà écrit) — et le fait que **l'écart de migration sur
  ces 2 points ne sera pas isolable** sur le volet **humain** ;
- ⚠️ le **point de vigilance** : le cycle serveur a progressé de **+87 %** (132,3 → 247,8 ms) —
  **très** en deçà des seuils (recherche **81,7 ms** < 200 ms ; machine **247,8 ms** < 5 000 ms ;
  marge `AC-01` **29,4 s**), mais **à surveiller** : un poste de caisse plus modeste réduirait la
  marge.

§ 3.2 (les **5** réserves d'exigences) : **inchangé** (état, pas verdict).

### 3.2 `docs/RECETTE.md`

§ 4.11 (entrée du 20/12/2026) et § 6 : ajouter la **décision** (option A, date, fondement, les
**3** faits, le **delta machine** mesuré) et le fait que **`AC-13` était déjà en réserve depuis
`P6.1`** — donc **hors** du périmètre de la migration.

### 3.3 `README.md` § 8.1

Si les **2** réserves y sont décrites, **aligne** le libellé sur la décision (option A) — sans
changer le statut (**réserves entières**).

## 4. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier de `src/**`, `prisma/**`, `locales/**`, `tests/**`,
  `scripts/**`, `next.config.mjs`, `tsconfig.json`, `package.json`, ni les fichiers contractuels.
- Tu ne modifies **aucun** verdict des **16 `AC`** ni des **133** exigences : les **2** réserves
  **restent en réserve** (`⚠️`) — la décision porte sur la **méthode de relevé**, pas sur un
  verdict. Le **bloc de signature § 7** de `docs/SIGNOFF.md` reste **INTACT** (aucune case
  cochée, aucun nom, aucune date, aucune signature).
- Tu ne **simule** rien, tu ne **lèves** aucune réserve.
- Tu ne supprimes aucune information ; les relevés datés (10/12/2026) sont **conservés**.
- Tu ne committes pas, tu ne pousses pas.

## 5. Contrôles (rapportés **chiffrés**)

`npm run quality:docs` (**0** anomalie + compteurs re-mesurés) · `npm run quality:all`
(**exit 0**) · `npm test` (**1 423** verts / **0** échec) · `npx tsc --noEmit` (**0**) ·
`npm run lint` (**0**) · `npm run db:verify` (**137/137**).

## 6. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : fait → `fichier:ligne` → avant → après ;
2. **Commandes et résultats chiffrés** ;
3. **Écarts et points à valider** ;
4. **Non fait** : ce qui reste et pourquoi (les **2** réserves restent **entières**).
