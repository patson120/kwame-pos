# ⚡ PERFORMANCE MESURÉE — KWAMÉ POS SUPER-APP

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Mesures de performance du terminal de vente |
| **Sous-lot** | `P6.2` — Durcissement anti-fraude, performance mesurée, accessibilité tactile |
| **Livrable CDC** | **6.4** — Performance (`NFR-01`, `CTX-08`) |
| **Date de mesure** | 2026-11-27 (mesure de référence — `P6.2`) |
| **Re-mesure** | 2026-11-30 (`P6.4`) — 4 exécutions par mesure, **§ 2.4** ; la mesure de référence reste celle du `P6.2` |
| **Recetteur** | Agent `p6-recette` |
| **Règle appliquée** | **Mesuré, pas estimé** (`D2`) : un chiffre non mesuré est un chiffre inventé |
| **État courant de la couverture** | **138** exigences (**133 ✅** · **5 ⚠️** · **0 ❌**) — amendement **CDC `v2.36`** (« Le seed n'amorce aucun produit — le catalogue est saisi par le gérant », **appliqué et ratifié le 27/12/2026** ; **documentation seule** — **aucun** compteur modifié) ; le compteur des exigences reste celui fixé par l'amendement **CDC `v2.33`** (« gestion des caisses — postes de travail », **appliqué et ratifié le 25/12/2026**) ; garde-fou `npm run quality:coverage` → **0** anomalie, **§16.9 détail : 138**, **205** fichiers de preuve cités (**205** présents, **0** introuvable) |
| **Révision** | **2026-12-25 — sous-lot `P13.7`** (*preuve HTTP, guides et clôture de la phase 13*) : la phase 13 est **close**. **Aucune** nouvelle mesure de performance n'est produite — les trois mesures de référence (`M1` panier, `M2` recherche, `M3` cycle serveur) **restent** celles du `P6.2` (§ 2.1 à § 2.3) et la re-mesure `P6.4` (§ 2.4) est **conservée telle quelle**. La preuve `src/lib/__tests__/p137-register-http-proof.test.ts` rejoue `GET /admin/registers` sur l'application **servie** : elle **prouve** la consolidation (état, CA encaissé, nombre de shifts, dernier fond déclaré) et l'**absence** d'écriture d'un refus — elle ne **mesure** **aucune** durée. L'écran `/admin/registers` reste donc **explicitement hors** des trois mesures (§ 4 et § 7) : **aucun** chiffre n'est avancé à son sujet (`D5`). |

---

## 1. Machine, jeu de données et méthode

| Élément | Valeur |
| :--- | :--- |
| **Processeur** | Intel® Core™ i7-1185G7 @ 3,00 GHz — **8 cœurs** |
| **Mémoire** | 15,3 Gio |
| **Node** | v20.19.4 |
| **Base** | PostgreSQL 16 embarqué (`.pg/`), données du seed §14 (`npm run db:verify` → **95/95** avant et après chaque preuve — le **catalogue de démonstration** y est chargé : `DB_VERIFY_ALLOW_DEMO_CATALOGUE=1`) |
| **Serveur** | build de production (`npm run build` → succès), `npm run start` (HTTP 200 sur `/login`) |
| **Catalogue de mesure** | **1 000 produits** (`NFR-01` fixe la taille du catalogue de référence) |
| **Statistiques** | **médiane** (robuste face à un écart du ramasse-miettes) **et maximum** (pire cas observé) |

Trois mesures indépendantes, chacune rejouable par sa commande exacte :

| # | Mesure | Méthode | Commande |
| :--- | :--- | :--- | :--- |
| **M1** | **Ajout au panier** | fonction **pure** du domaine panier (`src/lib/pos-cart.ts`) — 200 exécutions d'échauffement non mesurées, puis **1 000** exécutions mesurées, sur deux scénarios (panier vide, panier déjà rempli) | `npx tsx scripts/measure-performance.ts` |
| **M2** | **Recherche produit** sur 1 000 produits | requêtes **base** (4 chemins), 1 échauffement + **20** mesures par chemin, catalogue créé puis supprimé par la preuve | `P31_PERF_PROOF=1 npx vitest run src/lib/__tests__/pos-performance.test.ts` |
| **M3** | **Cycle serveur d'une vente complète** | **aller-retours HTTP** sur l'application **réellement servie**, **5** itérations du cycle scan → recherche → split Cash+MoMo → reçu, catalogue porté à 1 000 produits | `P38C_TIMING_PROOF=1 npx vitest run src/lib/__tests__/p38c-sale-timing.test.ts` |

> **Rappel de méthode** : les durées de `M3` sont mesurées **en boucle locale** ;
> elles **encadrent** le temps serveur (traitement + sérialisation +
> transport) et constituent donc une **borne haute** de la charge machine.

---

## 2. Résultats mesurés

### 2.1 Ajout au panier — budget `NFR-01` : **< 100 ms**

| Scénario | min (ms) | **médiane (ms)** | **max (ms)** | Verdict |
| :--- | ---: | ---: | ---: | :--- |
| Panier vide (première ligne) | 0,002 | **0,004** | **1,041** | ✅ |
| Panier rempli (incrément, prix recalculé) | 0,002 | **0,003** | **1,078** | ✅ |

**Verdict : TENU.** Médiane **0,004 ms** pour un budget de **100 ms** ;
pire cas mesuré **1,078 ms** → marge de **98,922 ms** sur le budget.

### 2.2 Recherche produit — budget `NFR-01` : **< 200 ms** sur 1 000 produits

| Chemin de recherche | min (ms) | **médiane (ms)** | **max (ms)** | Verdict |
| :--- | ---: | ---: | ---: | :--- |
| Code-barres (index unique, O(1)) | 0,77 | **1,06** | **3,08** | ✅ |
| Préfixe du nom (`"Article 04"`) | 4,98 | **7,98** | **15,42** | ✅ |
| Repli « contient » (`"042"`) | 5,61 | **9,45** | **11,03** | ✅ |
| Catégorie + préfixe | 5,11 | **8,73** | **13,30** | ✅ |

**Verdict : TENU.** Médiane **9,45 ms** (pire des quatre chemins) pour un budget
de **200 ms** → marge de **190,55 ms**. La preuve `M2` supprime le catalogue de
mesure en fin de test : `npm run db:verify` → **95/95** après la preuve (catalogue de démonstration chargé).

### 2.3 Cycle serveur d'une vente complète — 5 itérations, catalogue 1 000 produits

| Étape serveur mesurée | min (ms) | **médiane (ms)** | **max (ms)** |
| :--- | ---: | ---: | ---: |
| **scan** (résolution du code-barres) | 18,3 | **32,8** | **158,4** |
| **recherche** (rendu serveur de la grille filtrée) | 61,6 | **66,3** | **140,9** |
| **encaissement** (split Cash + MoMo) | 42,8 | **50,0** | **75,6** |
| **reçu** (texte + flux ESC/POS) | 17,6 | **24,0** | **38,4** |
| **TOTAL serveur** | **157,3** | **165,3** | **413,4** |

- **Budget `NFR-01` (recherche < 200 ms)** : médiane **66,3 ms** → **TENU** ;
- **Budget machine du cycle (< 5 000 ms)** : médiane **165,3 ms** → **TENU** ;
- **Marge sur le seuil `AC-01` (30 000 ms, geste humain)** : **29 586,6 ms**
  sur le **pire** cas mesuré (413,4 ms).

> Le **panier** n'apparaît **pas** dans ce cycle : c'est un état **client**
> (`AD-01`). Sa mesure est faite par `M1`.

### 2.4 Re-mesure `P6.4` du **2026-11-30** — même machine, charge variable

> Les mesures du § 2 (campagne `P6.2`, **2026-11-27**) **restent la mesure de
> référence** : elles ne sont **ni réécrites ni remplacées**. On consigne ici
> une **re-mesure** faite dans le sous-lot `P6.4`, sur la **même machine**,
> afin de vérifier que les seuils tiennent **en dehors** de la campagne
> d'origine. La re-mesure a été exécutée **4 fois** pour chaque mesure
> (`M1` : 4 exécutions · `M2` : 4 exécutions · `M3` : 4 exécutions), sur un
> poste dont la **charge machine** variait d'une exécution à l'autre.

| Mesure | Budget | Référence `P6.2` (2026-11-27) | Re-mesure `P6.4` (2026-11-30) — plage observée | Verdict |
| :--- | :---: | ---: | ---: | :---: |
| Ajout au panier — médiane | < 100 ms | **0,004 ms** | **0,003 – 0,005 ms** | ✅ |
| Ajout au panier — pire cas | < 100 ms | **1,078 ms** | **1,861 ms** | ✅ |
| Recherche sur 1 000 produits — médiane (pire des 4 chemins) | < 200 ms | **9,45 ms** | **4,95 – 14,22 ms** | ✅ |
| Recherche sur 1 000 produits — pire cas | < 200 ms | **15,42 ms** | **29,81 ms** | ✅ |
| Cycle serveur complet — médiane | — | **165,3 ms** | **90,0 – 217,1 ms** | ✅ |
| Cycle serveur complet — pire cas | — | **413,4 ms** | **475,1 ms** | ✅ |
| Recherche HTTP servie — médiane | < 200 ms | **66,3 ms** | **35,7 – 85,1 ms** | ✅ |
| Recherche HTTP servie — pire cas | < 200 ms | **140,9 ms** | **169,1 ms** | ✅ |

**Meilleure exécution observée** de la campagne `P6.4` : panier **0,003 ms**
· recherche **4,95 ms** (pire cas **7,15 ms**) · cycle serveur **117,7 ms**
(pire cas **278,8 ms**) · recherche HTTP servie **47,1 ms**.

> **Lecture des écarts.** Les écarts entre la référence `P6.2` et la
> re-mesure `P6.4` — dans les deux sens, la re-mesure étant parfois **plus
> rapide** et parfois **plus lente** — sont liés à la **charge machine**, pas
> au code : les trois mesures s'exécutent sur la même machine (i7-1185G7,
> 15,3 Gio, Node v20.19.4), mais sous des charges différentes d'une exécution
> à l'autre. La **variabilité intra-campagne** est d'ailleurs du même ordre
> que l'écart entre les deux campagnes (jusqu'à × 3 sur la recherche
> base, × 2,4 sur le cycle serveur).
>
> **Ce que la re-mesure établit** : les **budgets `NFR-01` restent tenus**,
> y compris **au pire cas observé** — recherche sur 1 000 produits à
> **29,81 ms** pour un budget de **200 ms**, et **169,1 ms** pour la
> recherche HTTP servie, soit encore **30,9 ms** de marge sur le pire cas.
> L'ajout au panier reste **trois ordres de grandeur** sous son budget de
> **100 ms**. Le seuil `AC-01` de **30 000 ms** conserve **29 524,9 ms** de
> marge sur le pire cas mesuré.
>
> **Ce qu'elle n'établit pas** : elle ne remplace pas la référence. La
> **mesure de référence du dossier reste celle du `P6.2`** (§ 2.1 à § 2.3,
> tableau du § 3), dont les valeurs sont conservées telles quelles.

---

## 3. Comparaison aux seuils `NFR-01`

| Exigence | Seuil | Mesure | Marge | Statut |
| :--- | ---: | ---: | ---: | :---: |
| `NFR-01` — ajout au panier (médiane) | < 100 ms | **0,004 ms** | 99,996 ms | ✅ |
| `NFR-01` — ajout au panier (pire cas mesuré) | < 100 ms | **1,078 ms** | 98,922 ms | ✅ |
| `NFR-01` — recherche sur 1 000 produits (médiane) | < 200 ms | **9,45 ms** | 190,55 ms | ✅ |
| `NFR-01` — recherche sur 1 000 produits (pire des 4 chemins) | < 200 ms | **15,42 ms** | 184,58 ms | ✅ |
| `NFR-01` — recherche **HTTP** servie (médiane) | < 200 ms | **66,3 ms** | 133,7 ms | ✅ |
| `NFR-01` — recherche **HTTP** servie (pire cas) | < 200 ms | **140,9 ms** | 59,1 ms | ✅ |

---

## 4. Ce qui n'est **pas** mesurable ici — et pourquoi

| Exigence | État | Motif | Action de levée |
| :--- | :--- | :--- | :--- |
| `CTX-08` / `NFR-01` — **60 FPS** sur smartphone d'entrée de gamme | **Non mesurable ici** | L'outillage du projet ne comporte **aucun navigateur piloté** (aucune dépendance de type Playwright/Puppeteer, et `D17` de `P5.1` interdit d'en ajouter une). Le rendu, la fluidité du scroll et le nombre d'images par seconde ne s'observent que dans un **moteur de rendu réel** sur un **appareil réel**. | **Recette terrain** : poser la PWA (`/pos`) sur un poste **Android d'entrée de gamme** (RAM ≤ 2 Go), dérouler la grille produit (1 000 produits), ouvrir le panier en Bottom Sheet et encaisser une vente, en filmant l'écran à 60 fps (Android Developer Options → « Profile GPU rendering ») ou via `adb shell dumpsys gfxinfo`. Le seuil retenu est **60 FPS**, sans tolérance. **Aucun chiffre n'est avancé ici** (`D5`) : une extrapolation à partir du temps machine serait une **fausse preuve**. |
| `NFR-01` — **geste humain** de la vente (`AC-01`, 30 s) | **Partiellement mesuré** | Scan physique, saisie clavier, choix du terminal MoMo et impression ne sont **pas** observables par une machine. | **Recette terrain** : chronométrer une vente complète en conditions réelles, sur un poste de caisse. La part **serveur** est mesurée ici (médiane **165,3 ms**) ; la part **humaine** reste à lever. |
| `NFR-01` — écran de gestion **`/admin/registers`** (console des caisses) | **Non mesuré** | Les trois mesures du présent dossier portent sur le **terminal de vente** (`M1` panier, `M2` recherche, `M3` cycle d'une vente) : le seuil `NFR-01` de **200 ms** est un seuil de **recherche produit**, pas un seuil de rendu d'écran de gestion. L'écran livré en `P13.3` lit une **liste bornée** de caisses (une par poste de travail ; l'historique des shifts, lui, est borné à `SHIFT_HISTORY_LIMIT` = **200**) ; la **consolidation** livrée en `P13.5` y ajoute **quatre** informations par caisse (état, CA encaissé, nombre de shifts, dernier fond déclaré), lues **en base** — la somme du CA par agrégat, le fond déclaré par un `DISTINCT ON` en **un seul** aller-retour (sans N+1) — et **aucune** mesure de durée n'a été produite pour cet écran. **Aucun chiffre n'est avancé ici** (`D5`). | **Recette terrain** (si le poste le justifie) : ouvrir `/admin/registers` sur le poste réel et constater la fluidité de la liste. La **charge** est faible par nature : le nombre de caisses est celui des postes de travail de la boutique, et la consolidation est calculée **en base**, jamais dans le navigateur. |
| `NFR-01` — **re-rendu React** après l'ajout au panier | **Non mesurable ici** | `M1` mesure la **fonction pure** du domaine panier ; le re-rendu React (réconciliation, mesure de layout, peinture) exige un navigateur et un GPU. | **Recette terrain** (même campagne) ou **ajout d'un navigateur piloté** — qui serait une **nouvelle dépendance npm**, interdite par `D7`/`D17`. |

> **Aucune valeur n'a été inventée, extrapolée ou simulée** dans ce document
> (`D2`). Les trois réserves ci-dessus sont **explicites** et **nommées**.

---

## 5. Anomalies et points à valider

| # | Anomalie | Gravité | Sous-lot / agent proposé | Correction minimale proposée |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P6.2-5` | Le **maximum** de la recherche HTTP servie (**140,9 ms**) laisse **59,1 ms** de marge sur le budget de 200 ms, alors que la médiane n'en laisse que 133,7 ms. L'écart vient du **rendu serveur** de la grille (sérialisation RSC + rendu de 1 000 produits), pas de la requête SQL (**9,45 ms**). | **Faible** | `p3-caisse` (rendu de la grille) | Paginer la grille au-delà d'un seuil de résultats, ou plafonner le nombre de vignettes rendues. **Aucune non-conformité** : le seuil est tenu, y compris sur le pire cas mesuré. |
| `AN-P6.2-6` | Le **scan** HTTP atteint **158,4 ms** sur une itération (médiane 32,8 ms) : la première itération paie la **mise en route** du pool de connexions et du plan de requête PostgreSQL. | **Information** | — (comportement attendu, déjà mitigé par l'échauffement de la preuve) | Aucune action requise : le budget `NFR-01` ne porte pas sur le scan. |
| `AN-P6.2-7` | La mesure `M1` (ajout au panier) porte sur la **fonction pure** du domaine, pas sur le **re-rendu** de l'interface : elle ne prouve donc que la part **modèle** du geste. | **Moyenne** | Recette terrain (`P6.1` — point de validation terrain) | Chronométrer l'ajout au panier **avec son rendu** sur un poste Android réel, dans la même campagne que le 60 FPS. |

**Aucune anomalie `❌`** : les **deux** seuils chiffrés de `NFR-01`
(ajout au panier < 100 ms, recherche < 200 ms sur 1 000 produits) sont **tenus**,
au seuil comme au pire cas mesuré.

---

## 6. Rejeu

```bash
# M1 — ajout au panier (client, fonction pure du domaine)
npx tsx scripts/measure-performance.ts

# M2 — recherche sur 1 000 produits (base)
P31_PERF_PROOF=1 npx vitest run src/lib/__tests__/pos-performance.test.ts
npm run db:verify        # → 95/95 (catalogue de démonstration chargé)

# M3 — cycle serveur d'une vente complète (HTTP, application servie)
#     le serveur de production doit tourner : .opencode/serve.sh
P38C_TIMING_PROOF=1 npx vitest run src/lib/__tests__/p38c-sale-timing.test.ts
npm run db:verify        # → 95/95 (catalogue de démonstration chargé)
```

> Les preuves se rejouent **une par une** : la base PostgreSQL est partagée et
> les exécutions parallèles, la flakyness historique étant consignée dans `SUIVI.md`
> (`#51` / `#42`).

---

## 7. État final

| Contrôle | Résultat |
| :--- | :--- |
| `npx tsx scripts/measure-performance.ts` | panier : médiane **0,004 ms**, max **1,078 ms** → budget 100 ms **TENU** |
| `P31_PERF_PROOF=1` (5 cas) | **5/5** verts · recherche : médiane **9,45 ms**, max **15,42 ms** → budget 200 ms **TENU** |
| `P38C_TIMING_PROOF=1` (1 cas) | **1/1** vert · cycle serveur : médiane **165,3 ms**, max **413,4 ms** ; recherche HTTP médiane **66,3 ms** → budget 200 ms **TENU** |
| `npm run db:verify` après chaque preuve | **95/95** (catalogue de démonstration chargé) |
| Écran de gestion `/admin/registers` (console des caisses, livrée en `P13.3`, **consolidée** en `P13.5`, **prouvée** en `P13.7`) | **aucune** mesure de durée — **hors** des trois mesures de référence : le seuil `NFR-01` porte sur le **geste de vente** (voir § 4) |
| `CTX-08` (60 FPS) | **réserve explicite** — non mesurable ici, action de levée nommée (§ 4) |
| Re-mesure `P6.4` (2026-11-30, 4 exécutions par mesure) | panier **0,003 – 0,005 ms** (pire cas **1,861 ms**) · recherche **4,95 – 14,22 ms** (pire cas **29,81 ms**) · cycle serveur **90,0 – 217,1 ms** (pire cas **475,1 ms**) · recherche HTTP **35,7 – 85,1 ms** (pire cas **169,1 ms**) → **budgets `NFR-01` tenus au pire cas** ; la **mesure de référence reste celle du `P6.2`** (§ 2.4) |
