# 📊 MATRICE DE COUVERTURE DES EXIGENCES — KWAMÉ POS SUPER-APP

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Matrice de couverture des exigences (`RG-` · `FCT-` · `NFR-` · `UI-` · `I18N-` · `SEC-` · `CTX-`) |
| **Sous-lot** | `P6.1` — Revue de couverture (livrable CDC **6.1**) |
| **Source de vérité** | `CAHIER_DES_CHARGES.md` v2.38 — §16.9 (matrice de couverture) |
| **Périmètre** | **149 exigences** (univers extrait du CDC) |
| **Date de recette** | 2026-11-26 — dernière mise à jour : **2026-12-27** (recalage documentaire — amendement CDC `v2.35`) |
| **Recetteur** | Agent `p6-recette` |
| **Garde-fou** | `npm run quality:coverage` → `scripts/check-coverage.ts` |
| **Mise à jour (amendement CDC `v2.35`)** | **2026-12-27 — recalage documentaire** (agent `p6-recette`) : l'amendement **CDC `v2.35`** (« Seed d'amorçage allégé — ni tiers, ni comptes superflus », **appliqué et ratifié le 26/12/2026** par l'architecte) est **consigné** — **documentation seule** : **0** exigence créée, supprimée ou modifiée, **0** compteur modifié (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé ; le **seed d'amorçage** n'amorce désormais **aucun tiers** (ni fournisseur, ni client, ni dette client, ni dette fournisseur) et **3** comptes au lieu de **4** — un par rôle (`ADMIN` · `MANAGER` · `CASHIER`) ; le contrôle `db:verify` passe de **138** à **101** contrôles (les contrôles **de données** deviennent des contrôles **d'invariant structurel**) ; la **matrice est inchangée** — **138** exigences · **133 ✅** · **5 ⚠️** · **0 ❌**, **205** fichiers de preuve cités et présents — et le garde-fou `quality:coverage` reste à **0** anomalie ; les **renvois de version « courante »** de la matrice passent de `v2.34` à `v2.35`, les **mentions historiques** (amendement `v2.34` du **26/12/2026**) sont **conservées telles quelles** ; **aucun** verdict d'exigence ni de critère n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Détail : `docs/RECETTE.md` § 4.24 · `docs/SIGNOFF.md` § 3.18 |
| **Mise à jour (amendement CDC `v2.34`)** | **2026-12-26 — recalage documentaire** (agent `p6-recette`) : l'amendement **CDC `v2.34`** (« Déploiement en ligne (Vercel) — le build génère le client Prisma », **appliqué et ratifié le 26/12/2026** par l'architecte) est **consigné** — **documentation seule** : **0** exigence créée, supprimée ou modifiée, **0** compteur modifié (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé, garde-fou § 4.1 n° 8 **intégralement satisfait** (drapeau `--webpack` porté explicitement, Turbopack toujours interdit) ; la **matrice est inchangée** — **138** exigences · **133 ✅** · **5 ⚠️** · **0 ❌**, **205** fichiers de preuve cités et présents — et le garde-fou `quality:coverage` reste à **0** anomalie ; les **renvois de version « courante »** de la matrice passent de `v2.33` à `v2.34`, les **mentions historiques** (amendement `v2.33` du **25/12/2026**) sont **conservées telles quelles** ; **aucun** verdict d'exigence ni de critère n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Détail : `docs/RECETTE.md` § 4.23 · `docs/SIGNOFF.md` § 3.17 |
| **Mise à jour (phase 13 — `P13.7`)** | **2026-12-25 — clôture de la phase 13 (gestion des caisses — postes de travail)**, sous-lot **`P13.7`** (*preuve HTTP, guides et clôture*, agent `p6-recette`) : la **preuve HTTP** de la phase 13 est livrée — `src/lib/__tests__/p137-register-http-proof.test.ts` (**6** cas, sur l'application **servie**) : (a) la console `/admin/registers` est servie **200** à un porteur de `cashRegisters` — le **nom**, le **badge d'état** et le **CA encaissé** de la caisse y sont rendus, et la caisse **désactivée** reste **listée** ; (b) **403** pour un `MANAGER` **sans** la permission, et la console n'est **pas** rendue ; (c) l'appel **direct** d'une Server Action de caisse sans la permission est **refusé** — **aucune** caisse créée, **aucune** trace ; (d) un nom **déjà pris** est **refusé** `register-name-taken` — **aucune** caisse créée, **aucune** trace ; (e) le tiroir laissé ouvert par un **autre** caissier est **annoncé** (« Tiroir en attente de clôture ») et la **clôture à l'aveugle** est **proposée**, et non refusée ; (f) un **second** shift du même caissier est **refusé** `cashier-shift-already-open`, et l'ouverture sur une caisse **désactivée** est **refusée** `register-disabled`. Les **5** lignes de la phase `P13` (§ 18) citent désormais cette preuve : le compteur de **fichiers de preuve** cités passe de **204** à **205** (**205** présents, **0** introuvable). La matrice reste à **138 exigences · 133 ✅ · 5 ⚠️ · 0 ❌** ; la campagne passe à **42** preuves opt-in et **47** itérations. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) et la **réserve de validation perceptive** restent **entières** ; les **re-mesures datées** des phases antérieures sont **conservées telles quelles** |
| **Mise à jour (phase 13 — `P13.6`)** | **2026-12-25 — couplage de la phase 13 (gestion des caisses — postes de travail)**, sous-lot **`P13.6`** (*couverture, garde-fou et compteurs*, agent `p6-recette`) : l'amendement **CDC `v2.33`** (« gestion des caisses — postes de travail », **appliqué et ratifié le 25/12/2026** par l'architecte) porte **5** exigences nouvelles (`FCT-206` → `FCT-210`) et fait passer le compteur global de **133** à **138** exigences (famille `FCT` **68 → 73**). Le **garde-fou** `npm run quality:coverage` (`scripts/check-coverage.ts`) est **durci** : la reconnaissance de la phase dans le tableau « Détail des exigences livrées par phase » du §16.9 passe de `P\d` à **`P\d{1,2}`** — une phase peut porter **deux** chiffres, et `P13` était **invisible** pour le garde-fou ; **preuve de discrimination mesurée** — *avant* : « §16.9 détail : **133** exigences énumérées par phase » et anomalie « **5** exigences du CDC ne sont pas énumérées dans le détail du §16.9 : `FCT-206` `FCT-207` `FCT-208` `FCT-209` `FCT-210` » ; *après* : « §16.9 détail : **138** exigences énumérées par phase » et **anomalie disparue**. Les **5** lignes de la matrice correspondant aux exigences nouvelles sont **ajoutées** (§ 18 — phase `P13`, statut `✅`, réserve `—`) ; chaque ligne cite des **fichiers existants** — le garde-fou échoue sur un chemin introuvable. La matrice passe à **138 exigences · 133 ✅ · 5 ⚠️ · 0 ❌** ; le compteur de **fichiers de preuve** cités passe de **198** à **204** (**204** présents, **0** introuvable). **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) et la **réserve de validation perceptive** restent **entières** ; les **re-mesures datées** des phases antérieures sont **conservées telles quelles** |
| **Mise à jour (phase 12 — `P12.4`)** | **2026-12-23 — modale de ligne centrée**, sous-lot **`P12.4`** (*recalage des preuves & durcissement du garde-fou*, agent `p6-recette`) : la transformation `P12.3` (**modale centrée avec voile**, demandée par le chef de projet le 22/12/2026) avait **désaligné** les preuves — la règle de placement (`computePopoverPlacement`) est **morte**, le popover **ancré** n'existe plus. La preuve `src/lib/__tests__/p12-line-popover.test.ts` passe de **20** à **23** cas : le cas (i) — **renversement** — est **supprimé** (sans objet), le cas (h) est **réécrit** en cas **modal** (bornure `100dvh`, défilement interne, largeur bornée `max-w-lg`), les cas (m), (n), (p), (s) sont **recalés**, et **4** cas **modaux** s'ajoutent — (t) structure **frère** voile / couche / boîte · (u) `aria-modal="true"` **réel**, fond **inerte**, `overflow` bloqué **et** restauré · (v) `Échap` fermant, clic **dans** la boîte ≠ fermer, clic **sur** le voile = fermer · (w) focus entrant, piégé, rendu à la ligne. Le garde-fou `npm run quality:a11y` est **durci** : l'exigence `aria-modal` passe de `["aria-modal=\"false\"", "dialogue non modal"]` — satisfaite par une **mention de commentaire**, donc **faux vert** — à `["aria-modal=\"true\"", "dialogue modal"]`, **exigée dans la balise** qui porte `role="dialog"` (et non dans le fichier entier) ; **5** attributs sont désormais exigés dans cette balise. Les renvois de preuve sont recalés pour **`FCT-304`**, **`FCT-305`**, **`RG-009`**, **`RG-014`**, **`SEC-02`**, **`UI-07`**, **`UI-09`** et **`NFR-07`** : le compteur du garde-fou passe de **197** à **198** fichiers de preuve cités, **198** présents, **0** introuvable. **Aucun** seuil n'est relâché et **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) et la **réserve de validation perceptive** restent **entières** ; une **réserve nouvelle** (`AN-P12.4-1` — rendu, clavier et piégeage effectif du focus de la modale centrée) est **consignée** dans `docs/RECETTE.md` § 4.17.5 et `docs/SIGNOFF.md` § 3.12 — elle est **humaine**, et **n'est pas simulée** |
| **Mise à jour (phase 12)** | **2026-12-22 — passe finale de la phase 12**, sous-lot **`P12.2`** (*preuves & documentation de la modale de ligne*, agent `p6-recette`) : les **deux** preuves nouvelles `src/lib/__tests__/p12-line-popover.test.ts` (**20** cas — modale de ligne **fonctionnelle** : confirmation de l'application · validation locale de la remise · pas de quantité **adapté à l'unité** · suivi de la ligne au défilement · **bornure** dans la fenêtre · aides et états **annoncés** · **une seule** action primaire · **3** cas de garde-fou : relevé des **12** cibles, contrastes des surfaces, contrôle dédié câblé) et `src/lib/__tests__/p1-cart-line-discount-cap.test.ts` (**6** cas — **plafond de validité** de la remise de ligne : aucune voie — modale, swipe, ticket repris — ne produit de total de ligne **négatif**, **une seule** porte de garde dans le domaine, seuil de **10 %** et PIN Manager **inchangés**) sont désormais **citées** dans les colonnes « Preuve » des exigences **`FCT-305`**, **`RG-009`**, **`RG-014`** et **`NFR-07`** : le compteur du garde-fou passe de **195** à **197** fichiers de preuve cités, **197** présents, **0** introuvable. Le garde-fou `npm run quality:a11y` est **étendu** à la **modale de ligne** (`src/components/pos/cart-line-popover.tsx` — rendue dans un **portail**, hors du gabarit de l'écran) : elle est désormais **relevée par écran** (**12** cibles — **9** `Button` · **2** `Input` · **1** `textarea` — **12/12** conformes, **0** exemptée, **0** anomalie) et un **contrôle dédié** s'ajoute (cible **48 px**, contraste, clavier `+`/`−`, focus, bornure) ; les **4** paires de contraste des **surfaces réelles** de la modale sont **mesurées** dans les **deux** thèmes (**40** → **48** couples) ; **aucun** seuil n'est relâché. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) et la **réserve de validation perceptive** restent **entières** ; la **réserve de rendu** de la modale (portail, position, clavier — **non automatisable sans navigateur**) est **consignée** dans `docs/SIGNOFF.md` § 3.11 |
| **Mise à jour** | **2026-12-21 — passe finale de la phase 11**, sous-lot **`P11.4`** (*preuves & documentation de la parité hors-ligne / en ligne*, agent `p6-recette`) : les **deux** preuves nouvelles `src/lib/__tests__/p11-parity-domain.test.ts` (**27** cas — domaine de la parité : indicateur à **trois** états, sonde de joignabilité, annonce de fin de synchronisation, historique local des refus, motifs de refus traduits, table des modes de correspondance) et `src/lib/__tests__/p11-parity-guard.test.ts` (**32** cas — code livré : repli de l'encaissement, onglets de paiement désactivés hors-ligne, message exact du PIN Manager, trois signaux exacts du catalogue local, squelette et état vide hors-ligne, tuile KPI alignée, toast de fin de synchronisation, indicateur honnête, dégradation des écrans de gestion, parité FR / EN) sont désormais **citées** dans les colonnes « Preuve » des exigences **`FCT-302`**, **`FCT-902`**, **`FCT-903`**, **`FCT-904`** et **`NFR-07`** : le compteur du garde-fou passe de **193** à **195** fichiers de preuve cités, **195** présents, **0** introuvable — *une preuve qui existe doit être citée : c'est la raison d'être de `npm run quality:coverage`*. Le garde-fou `npm run quality:a11y` est **étendu** à `src/components/offline/**` (**+10** cibles mesurées, **288** conformes sur **292**, **0** anomalie) et **2** contrôles **s'ajoutent** (couverture par dépôt · focus visible global) ; **aucun** seuil n'est relâché. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) et la **réserve de validation perceptive** restent **entières** ; le **risque résiduel d'idempotence** de la vente en ligne et l'écart `/analytics` (frontière d'erreur absente) sont **consigné** dans `docs/PARITE_HORS_LIGNE.md` § 0.4 et `docs/SIGNOFF.md` § 3.9 ; l'écart `AN-P11.2` (`/analytics` sans frontière d'erreur) a été **levé** dans la soirée du **2026-12-21** — la dégradation explicite porte désormais sur les **11 / 11** écrans de gestion. Mise à jour antérieure : **2026-12-20 — passe documentaire `p6-recette`**, sous-lot **`P10.5`** (*documentation & clôture de la phase 10*) : la preuve `src/lib/__tests__/design-system-contrast.test.ts` (**36** paires de contraste recalculées — **19** clair + **17** OLED — plus **12** alias de rôle et **5** surfaces OLED vérifiées inchangées) est désormais **citée** dans les colonnes « Preuve » des exigences **`UI-01`**, **`NFR-07`** et **`UI-09`** (§ 17) : le compteur du garde-fou passe de **192** à **193** fichiers de preuve cités, **193** présents, **0** introuvable — *une preuve qui existe doit être citée : c'est la raison d'être de `npm run quality:coverage`*. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) et la **réserve de validation perceptive** de la phase 10 restent **entières**. Mise à jour antérieure : **2026-12-20 — passe documentaire `p6-recette`** (*recalage des renvois de version du CDC*) : le CDC est passé en **`v2.32`** (« design system — claymorphic modernisé », § 4.3 — **ratifié et appliqué le 20/12/2026**) ; les **renvois de version** qui désignaient la **version courante** du CDC sont **recalés** sur `v2.32` ; les **mentions historiques** (`v2.29`, `v2.30`, `v2.31` — ratification des **12/12/2026** et **18/12/2026**, relevés datés du **12/12/2026**) sont **conservées telles quelles** ; une **note de ratification** est ajoutée à `docs/DESIGN_AUDIT.md` § 9. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux réserves de terrain restent entières**. Mise à jour antérieure : sous-lot **`P8.4`** — *traçabilité de la décomposition de carton* : les cellules « Preuve » des exigences **`SEC-01`**, **`FCT-503`** et **`RG-002`** citent désormais la preuve `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` (**6/6**, `P84_HTTP_PROOF=1`) et l'action d'audit **`STOCK_PACK_BREAKDOWN`** (§ 16) ; la **répartition** de l'inventaire anti-fraude passe de **40 ✅ · 1 ⚠️ · 0 ❌** à **41 ✅ · 0 ⚠️ · 0 ❌** (`docs/DURCISSEMENT.md` § 2). **Aucun verdict n'est modifié** : la matrice reste à **133 exigences · 128 ✅ · 5 ⚠️ · 0 ❌** ; seul le compteur de **fichiers de preuve** cités passe de **190** à **192**. Mise à jour antérieure : sous-lot **`P8.3`** — *audit du manifeste d'actions partagé* : **index** du nouvel audit (§ 15) et **cellules de preuve** complétées pour **`SEC-01`**, **`SEC-04`** et **`NFR-05`** (`scripts/audit-action-manifest.ts`, `tests/p83-action-manifest-http.test.ts` — **6/6**, `docs/MANIFESTE_ACTIONS.md`). **Aucun verdict n'est modifié** : la matrice reste à **133 exigences · 128 ✅ · 5 ⚠️ · 0 ❌** ; seul le compteur de **fichiers de preuve** cités passe de **187** à **190**. |

> **Aucun angle mort** : chaque exigence du CDC est routée vers un **test**
> (fichier + cas), une **preuve HTTP** rejouée, ou une **démonstration de
> phase**. Les exigences marquées `⚠️` sont **couvertes avec réserve** : la
> réserve nomme ce qui reste, où, qui, et comment on la lève.

---

## 1. Méthode de recette

1. **Univers des exigences** — les 140 identifiants sont extraits du CDC par
   `scripts/check-coverage.ts`, **plages déplieries** : `FCT-101`…`FCT-106`
   (poubelle U+2026) et `FCT-107`→`FCT-113` (flèche U+2192).
2. **Preuves rejouées** — **36 fichiers de preuve** ont été rejoués **une par
   une** contre le build de production (`npm run build` + `npm run start`) : les
   **21 preuves HTTP** du brief, **14 preuves supplémentaires** (scénarios,
   performance, timing, réconciliation) et la **preuve complémentaire `P6.1`**.
   `npm run db:verify` a été relancé **après chacune** : **137/137** à chaque
   fois (≈ 60 exécutions, 0 écart).
3. **Preuves unitaires** — les 1 374 tests de `npm test` ont été rejoués
   (96 fichiers passés, **37** fichiers de preuve volontairement ignorés —
   **35** preuves HTTP et **2** mesures opt-in (`p38c-sale-timing`,
   `pos-performance`) — faute de variable d'environnement ; **230** tests
   ignorés).
4. **Statut binaire** — `✅` couvert · `⚠️` couvert **avec réserve nommée** ·
   `❌` non couvert (**0 attendu**).

> **Relevé du jour — 2026-12-25** (couverture, garde-fou et compteurs de la
> phase 13, sous-lot `P13.6`) : `npm test` → **1 592** verts · **0** échec ·
> **249** ignorés · **1 841** tests · **109** fichiers passés + **39** fichiers
> de preuve volontairement ignorés (preuves HTTP et mesures opt-in — faute de
> variable d'environnement). `npm run db:verify` → **138/138**. `npm run
> quality:coverage` → **0** anomalie — **149** exigences (**144 ✅ / 5 ⚠️ /
> 0 ❌**), **§16.9 détail : 149**, **149** lignes, **149** exigences
> distinctes, **204** fichiers de preuve cités, **204** présents, **0**
> introuvable. `npm run quality:all` → **exit 0** sur les **huit** garde-fous
> (`quality:todos` **0** occurrence · `quality:coverage` **0** anomalie ·
> `quality:security` **0** anomalie · `quality:a11y` **0** anomalie — **334**
> cibles relevées, **327** conformes · `quality:code` **0** anomalie ·
> `quality:deadcode` **0** code mort · `quality:docs` **0** anomalie — **27**
> routes servies / **27** documentées · `quality:actions` **0** anomalie).
> Les **16** `AC` (**14 ✅ / 2 ⚠️ / 0 ❌**) sont **inchangés**.

> **Relevé du jour — 2026-12-23** (modale de ligne centrée, sous-lot
> `P12.4`) : `npm test` → **1 564** verts · **0** échec · **248** ignorés ·
> **1 812** tests · **107** fichiers passés + **39** fichiers de preuve
> volontairement ignorés (les **3** cas ajoutés par ce sous-lot — les **4**
> cas modaux moins le cas (i) **supprimé** — sont **inclus** dans les
> **1 564**). La campagne de preuve a été **rejouée en entier** : **46 / 46**
> verte, `db:verify` **137/137** après **chacune**, **296** tests joués
> (**264** pour les **42** entrées de preuve + **32** pour les **4**
> décalages d'horloge), **8 min 39 s**. `npm run quality:a11y` → **0**
> anomalie (**292** cibles relevées, **288** conformes, **48/48** couples ≥ AA
> — **24** par thème — **modale de ligne : 12** cibles, **12** conformes,
> **0** exemptée, **0** anomalie). `npm run quality:coverage` → **133**
> exigences (**128 ✅ / 5 ⚠️ / 0 ❌**), **198** fichiers de preuve cités,
> **198** présents, **0** introuvable. Les **16** `AC` (**14 ✅ / 2 ⚠️ /
> 0 ❌**) et les **133** exigences (**128 ✅ / 5 ⚠️ / 0 ❌**) sont **inchangés**.

> **Relevé du jour — 2026-12-22** (passe finale de la phase 12, sous-lot
> `P12.2`) : `npm test` → **1 561** verts · **0** échec · **248** ignorés ·
> **1 809** tests · **107** fichiers passés + **39** fichiers de preuve
> volontairement ignorés (les **26** cas ajoutés par ce sous-lot sont
> **inclus** dans les **1 561**). La campagne de preuve a été **rejouée en
> entier** : **46 / 46** verte, `db:verify` **137/137** après **chacune**,
> **264** tests joués, **7 min 07 s**. `npm run quality:a11y` → **0**
> anomalie (**292** cibles relevées, **288** conformes, **48/48** couples ≥ AA
> — **24** par thème — **modale de ligne : 12** cibles, **12** conformes,
> **0** exemptée, **0** anomalie). `npm run quality:coverage` → **133**
> exigences (**128 ✅ / 5 ⚠️ / 0 ❌**), **197** fichiers de preuve cités,
> **197** présents, **0** introuvable. Les **16** `AC` (**14 ✅ / 2 ⚠️ /
> 0 ❌**) et les **133** exigences (**128 ✅ / 5 ⚠️ / 0 ❌**) sont **inchangés**.

> **Relevé du jour — 2026-12-21** (passe finale de la phase 11, sous-lot
> `P11.4`) : `npm test` → **1 535** verts · **0** échec · **248** ignorés ·
> **1 783** tests · **105** fichiers passés + **39** fichiers de preuve
> volontairement ignorés (les **59** cas ajoutés par ce sous-lot sont
> **inclus** dans les **1 535**). La campagne de preuve a été **rejouée en
> entier** : **46 / 46** verte, `db:verify` **137/137** après **chacune**,
> **14 min 15 s**. Les **16** `AC` (**14 ✅ / 2 ⚠️ / 0 ❌**) et les **133**
> exigences (**128 ✅ / 5 ⚠️ / 0 ❌**) sont **inchangés**.

> **Relevé du jour — 2026-12-11** (passe de mise en cohérence documentaire du
> sous-lot `P8.3`) : les points **2** et **3** ci-dessus décrivent la
> **campagne `P6.1`** (26/11/2026) et sont conservés comme tels. Le **relevé
> du jour** est le suivant : **1 423** tests verts (`npm test`), **102** fichiers
> passés, **38** fichiers de preuve volontairement ignorés, **242** tests
> ignorés ; **40** fichiers de preuve portants une variable `*_PROOF` rejoués
> **en une seule invocation** → **1 665 / 1 665** verts, **0** échec ; **190**
> fichiers de preuve cités et vérifiés comme existants par
> `npm run quality:coverage` (§ 10). La preuve `P8.3`
> (`tests/p83-action-manifest-http.test.ts`, **6/6**) s'ajoute aux fichiers
> cités (§ 15).

## 2. Anomalie de rédaction du CDC §16.9 (constatée, **corrigée en CDC v2.27**)

| Constat | Détail |
| :--- | :--- |
| **§16.9 « Détail des exigences livrées par phase »** | La ligne **P1** énumérait `FCT-101`…`FCT-106` **seulement** : les **13** exigences `FCT-107` → `FCT-119` (gestion des utilisateurs `FCT-107`→`FCT-113`, permissions de rôle `FCT-114`→`FCT-119`) **n'y figuraient pas**. |
| **Corollaire** | Le tableau de synthèse du §16.9 affichait `FCT` = **55** (au lieu de **68**) et `P1` = **37** (au lieu de **32**) : ses totaux de famille et de phase ne correspondaient pas à son propre total général de **133**. |
| **Référence exacte** | Les 13 exigences sont bien des exigences de la **phase 1** : CDC **§16.3**, livrables **1.11** (`FCT-107`→`FCT-113`) et **1.12** (`FCT-114`→`FCT-119`). |
| **Décision de recette** | L'univers retenu est l'**ensemble des identifiants présents dans le CDC** : **133** à la date du constat, **138** aujourd'hui (amendement `v2.35` en vigueur ; compteur fixé par l'amendement `v2.33`). Les 13 exigences absentes du détail du §16.9 sont **quand même couvertes** ci-dessous (phase **P1**, §16.3). |
| **Suite donnée** | **CDC v2.27** (amendement documentaire appliqué par l'architecte, **26/11/2026**) : famille `FCT` **55 → 68**, `P1` **6 → 19**, total par phase `P1` **37 → 32** (32 + 19 + 50 + 22 + 10 = **133**), détail de la phase `P1` complété par `FCT-107`…`FCT-119`, **note de comptage** explicite. Le garde-fou `npm run quality:coverage` vérifie désormais cette cohérence à chaque exécution : « §16.9 détail : **138** exigences énumérées par phase » et **0 anomalie** (à la date du constat `v2.27` : « §16.9 détail : 133 » ; l'écart de **5** exigences vient de l'amendement **`v2.33`** — phase **`P13`** — dont la ligne de détail était **invisible** pour le garde-fou, dont la reconnaissance de phase a été **durcie** : `P\d` → **`P\d{1,2}`** — voir § 18). |

## 3. Format de la matrice (lu par le garde-fou)

Chaque ligne du tableau est une exigence. Le format est **strict** et
**documenté** — c'est lui que `scripts/check-coverage.ts` analyse :

```markdown
| ID | Phase | Preuve | Écran | Statut | Réserve |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `RG-001` | P2 | `src/lib/__tests__/batch-engine.test.ts` — cas « déstocke » | `src/server/sales/sale-service.ts` | ✅ | — |
```

- la première cellule porte l'identifiant **entre accents graves** ;
- les colonnes **Preuve** et **Écran** citent leurs fichiers **entre accents
  graves** : le garde-fou vérifie que **chaque fichier existe** ;
- la colonne **Statut** ne vaut que `✅`, `⚠️` ou `❌` ;
- la colonne **Réserve** vaut `—` pour une ligne `✅` et **doit** nommer la
  réserve pour une ligne `⚠️` (contrôle automatique).

---

## 4. Synthèse

| Phase | Exigences | ✅ | ⚠️ | ❌ |
| :--- | ---: | ---: | ---: | ---: |
| **P1** — Socle, authentification, utilisateurs, permissions | 32 | 32 | 0 | 0 |
| **P2** — Inventaire, stock, prix, fournisseurs | 19 | 19 | 0 | 0 |
| **P3** — Caisse, encaissement, tickets, reçus, remboursements | 50 | 48 | 2 | 0 |
| **P4** — Clients, dettes, fidélité, dépenses, dashboard | 22 | 22 | 0 | 0 |
| **P5** — Hors-ligne, PWA, Mode ENEO | 10 | 7 | 3 | 0 |
| **P13** — Référentiel des caisses (postes de travail) | 5 | 5 | 0 | 0 |
| **Total** | **149** | **144** | **5** | **0** |

> **5 exigences avec réserve** : `NFR-01` · `CTX-08` (P3 — mesure des 60 FPS
> sur smartphone réel) · `FCT-901` · `FCT-902` · `NFR-02` (P5 — installation
> PWA et hors-ligne sur poste réel) — voir le détail dans les tableaux de
> phase (chaque réserve nomme une action vérifiable, son fichier et son
> sous-lot).
>
> Les **5 exigences** previously en réserve sur une **collision de nom** dans
> une assertion de preuve (`FCT-501` en P2 ; `RG-021`, `FCT-203`, `SEC-03`,
> `CTX-10` en P3) sont désormais **`✅`** : les preuves ont été **durcies**
> (elles vérifient des **montants** et du **texte visible**, non des noms de
> clés) et la **mutation** contrôlée a été **prouvée** pour chacune —
> `docs/RECETTE.md` § 4.1.

---

## 5. Phase 1 — Socle, authentification, utilisateurs, permissions (32)

| ID | Phase | Preuve | Écran | Statut | Réserve |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `RG-029` | P1 | `src/lib/__tests__/format.test.ts` — 21 cas : FCFA sans décimales, séparateur de milliers insécable | `src/lib/format.ts` | ✅ | — |
| `FCT-101` | P1 | `src/lib/__tests__/auth-credentials.test.ts` — 14 cas : PIN 4-6 chiffres, pavé tactile | `src/app/(auth)/login/login-form.tsx` | ✅ | — |
| `FCT-102` | P1 | `src/lib/__tests__/auth-credentials.test.ts` — connexion `ADMIN` par e-mail + mot de passe | `src/app/(auth)/login/login-form.tsx` | ✅ | — |
| `FCT-103` | P1 | `src/lib/__tests__/auth-session.test.ts` — 9 cas : bascule de caissier sans fermer la session | `src/app/(auth)/switch-cashier/page.tsx` | ✅ | — |
| `FCT-104` | P1 | `src/lib/__tests__/auth-permissions.test.ts` — 19 cas : 3 rôles et leur matrice de référence | `src/server/auth/roles.ts` | ✅ | — |
| `FCT-105` | P1 | `src/lib/__tests__/middleware-protocol.test.ts` — 8 cas : routes protégées ; `src/lib/__tests__/shell-navigation.test.ts` — 27 cas ; la route `/debts` est **protégée par le middleware** **et servie** : `src/lib/__tests__/p62bis-http-proof.test.ts` — **6/6** (`P62BIS_HTTP_PROOF=1`) : **200** pour `ADMIN` et `CASHIER`, **403** sans la permission `debts`, redirection `/login` sans session ; `GET /debts` → **200** mesuré sur le serveur de production (sous-lot **`P6.2 bis`**, lève `AN-P6.2-3`) | `src/middleware.ts` · `src/app/(admin)/debts/page.tsx` | ✅ | — |
| `FCT-106` | P1 | `src/lib/__tests__/auth-credentials.test.ts` — PIN stocké hashé (bcrypt), jamais en clair | `src/server/auth/credentials.ts` | ✅ | — |
| `FCT-107` | P1 | `src/lib/__tests__/user-management.test.ts` — 11 cas : CRUD comptes (nom, e-mail, téléphone, rôle, langue, statut) | `src/app/admin/users/page.tsx` | ✅ | — |
| `FCT-108` | P1 | `src/lib/__tests__/user-management.test.ts` + `src/lib/__tests__/user-audit.test.ts` — 11 cas : PIN réinitialisé, jamais relu en clair | `src/components/admin/users/pin-reset-dialog.tsx` | ✅ | — |
| `FCT-109` | P1 | `src/lib/__tests__/user-audit.test.ts` — 11 cas : mot de passe réinitialisé, jamais renvoyé ni journalisé | `src/components/admin/users/password-reset-dialog.tsx` | ✅ | — |
| `FCT-110` | P1 | `src/lib/__tests__/user-guards.test.ts` — 13 cas : compte désactivé ni PIN ni e-mail, session invalidée | `src/app/admin/users/page.tsx` | ✅ | — |
| `FCT-111` | P1 | `src/lib/__tests__/user-audit.test.ts` — chaque action de gestion de compte est tracée (`AuditLog`) | `src/components/admin/users/audit-log.tsx` | ✅ | — |
| `FCT-112` | P1 | `src/lib/__tests__/user-guards.test.ts` — auto-protection : pas d'auto-désactivation, pas de rétrogradation du dernier `ADMIN`, `MANAGER` en lecture seule | `src/components/admin/users/deactivate-dialog.tsx` | ✅ | — |
| `FCT-113` | P1 | `src/lib/__tests__/auth-session.test.ts` — la session JWT porte le rôle au moment de son émission | `src/server/auth/session-token.ts` | ✅ | — |
| `FCT-114` | P1 | `src/lib/__tests__/role-permissions.test.ts` — 14 cas : catalogue des 10 permissions nommées | `src/server/auth/permissions.ts` | ✅ | — |
| `FCT-115` | P1 | `src/lib/__tests__/role-permissions.test.ts` — matrice rôle → permission stockée en base, modifiable par l'`ADMIN` | `src/components/admin/roles/role-matrix.tsx` | ✅ | — |
| `FCT-116` | P1 | `src/lib/__tests__/auth-permissions.test.ts` + `src/lib/__tests__/middleware-protocol.test.ts` — permissions inscrites dans la session, appliquées par le middleware et par la logique serveur | `src/middleware.ts` | ✅ | — |
| `FCT-117` | P1 | `src/lib/__tests__/role-permissions.test.ts` — garde-fou : aucun `ADMIN` actif ne perd `management` **et** `users` | `src/server/auth/role-permission-guards.ts` | ✅ | — |
| `FCT-118` | P1 | `src/lib/__tests__/role-permissions.test.ts` — action `ROLE_PERMISSION_UPDATE` tracée (rôle, permission, nouvel état) | `src/server/auth/role-permission-audit.ts` | ✅ | — |
| `FCT-119` | P1 | `src/lib/__tests__/role-permissions.test.ts` + `src/lib/__tests__/auth-permissions.test.ts` — écran `/admin/roles`, 403 sans la permission `users` | `src/app/admin/roles/page.tsx` | ✅ | — |
| `FCT-120` | P1 | `src/lib/__tests__/admin-exports-csv.test.ts` — 5 cas : export **CSV** des comptes (jamais de PIN ni de secret) et de la matrice (une ligne par case), en-têtes **stables** et **ordonnés**, échappement RFC 4180, **aucune** écriture | `src/app/admin/users/print/page.tsx` | ✅ | — |
| `NFR-04` | P1 | `src/lib/__tests__/auth-session.test.ts` — PIN et mot de passe hashés (bcrypt), session JWT signée | `src/server/auth/credentials.ts` | ✅ | — |
| `NFR-05` | P1 | `npm run quality:todos` → **0 occurrence** ; `npx tsc --noEmit` → **0 erreur** ; `npm run lint` → **0 avertissement** ; `npm run build` → **succès** ; `npm run quality:code` → **0 anomalie** (**7** contrôles) ; `npm run quality:deadcode` → **0** code mort ; `npm run quality:all` → **0** anomalie (**8** garde-fous) ; `npm run quality:actions` → **0** anomalie (**34** composants clients · **22** modules `"use server"` · **55** actions exposées · **0** sans re-vérification de session **et** de permission) ; `scripts/audit-action-manifest.ts` ; `tests/p83-action-manifest-http.test.ts` — **6/6** (`P83_HTTP_PROOF=1`) ; `docs/MANIFESTE_ACTIONS.md` ; `docs/QUALITE.md` | `src/lib/quality/check-todos.ts` | ✅ | — |
| `NFR-07` | P1 | `src/lib/__tests__/design-system.test.ts` — 13 cas : cibles tactiles ≥ 48 px, contrastes AA ; `src/lib/__tests__/p73-tactile-width.test.ts` — **8/8** (`P73_HTTP_PROOF=1`) : **largeur** ≥ 48 px garantie au même titre que la hauteur sur les cibles du geste de caisse (pastilles de catégorie, coupures rapides) ; `src/lib/__tests__/design-system-contrast.test.ts` — **36** paires de contraste recalculées sur la feuille de style livrée (**19** clair + **17** OLED) + **12** alias de rôle vérifiés ; le garde-fou traite une largeur non garantie (absence ou `min-w-0`) comme une **anomalie bloquante** (sortie **1**) et contrôle désormais la **densité compacte** (36 px, jamais sur une cible tactile) ; `docs/ACCESSIBILITE.md` § 3, § 4 et § 7 ; `npm run quality:a11y` — **292** cibles relevées, **288** conformes, **0** sous 48 px, **0** réserve de largeur, **48/48** couples ≥ AA (**24** par thème), **0** cible tactile en densité compacte — **+10** cibles de la couche hors-ligne désormais mesurées (`src/components/offline/**`), **+2** contrôles (couverture par dépôt · focus visible global) ; **phase 12 (`P12.2`)** : la **modale de ligne** est désormais **relevée par écran** (`src/components/pos/cart-line-popover.tsx` — **12** cibles : **9** `Button` · **2** `Input` · **1** `textarea`, **12/12** conformes, **0** exemptée) et un **contrôle dédié** à la modale s'ajoute (cible **48 px**, contraste, clavier `+`/`−`, focus, bornure) ; `src/lib/__tests__/p12-line-popover.test.ts` — cas (p), (q), (r), (s) : les **12** cibles de la modale sont **mesurées** et **contrôlées** ; **phase 12 (`P12.4`)** : la modale est **centrée** et **modale** — cas (t) structure **frère** voile / couche / boîte, cas (u) `aria-modal="true"` **réel** dans la **balise** du dialogue + fond **inerte** + `overflow` bloqué **et** restauré, cas (v) `Échap` fermant et clic **dans** la boîte ≠ fermer, cas (w) focus entrant, piégé et rendu à la ligne ; le garde-fou exige désormais l'**attribut** `aria-modal="true"` **dans la balise** et non plus une **mention de commentaire** (faux vert corrigé — mutant **16** détecté, `scripts/check-a11y.ts` sortie **1**) | `src/app/globals.css` | ✅ | — |
| `UI-01` | P1 | `src/lib/__tests__/design-system.test.ts` + `src/lib/__tests__/pos-visuals.test.ts` — 7 cas : style claymorphic ; `src/lib/__tests__/design-system-contrast.test.ts` — **36** paires de contraste recalculées (**19** clair + **17** OLED) + **12** alias de rôle vérifiés sur les **6** plans de surfaces du design system « claymorphic modernisé » (`CDC v2.32` § 4.3) | `src/app/globals.css` | ✅ | — |
| `UI-02` | P1 | `src/lib/__tests__/design-system.test.ts` — visuels WebP pré-rendus, aucun moteur 3D temps réel | `public/visuals/clay-orb-emerald.webp` | ✅ | — |
| `UI-03` | P1 | `src/lib/__tests__/design-system.test.ts` — palette `#059669` / `#F59E0B` / `#09090B` | `tailwind.config.ts` | ✅ | — |
| `UI-04` | P1 | `src/lib/__tests__/design-system.test.ts` — Inter + chiffres tabulaires pour les montants | `src/app/fonts/Inter-Variable-latin.woff2` | ✅ | — |
| `I18N-01` | P1 | `src/lib/__tests__/i18n.test.ts` — 26 cas : **2 083 clés FR = 2 083 clés EN**, français par défaut | `src/i18n/config.ts` | ✅ | — |
| `I18N-02` | P1 | `src/lib/__tests__/i18n-action.test.ts` — 3 cas : cookie `KWAME_LOCALE` écrit **côté serveur**, `revalidatePath`, puis `router.refresh()` (aucun rechargement plein écran) | `src/components/i18n/language-switcher.tsx` | ✅ | — |
| `I18N-04` | P1 | `src/lib/__tests__/i18n.test.ts` — catégories `nameFr`/`nameEn`, nom produit rendu tel que stocké | `src/lib/category.ts` | ✅ | — |
| `SEC-05` | P1 | `src/lib/__tests__/middleware-protocol.test.ts` — 8 cas : middleware de protection par rôle ; `docs/DURCISSEMENT.md` § 3 — l'octroi ou le retrait d'une permission est tracé (`ROLE_PERMISSION_UPDATE`) | `src/middleware.ts` | ✅ | — |
| `CTX-07` | P1 | `src/lib/__tests__/i18n.test.ts` + `src/lib/__tests__/p38b-receipt-service.test.ts` — 11 cas : interface **et** reçu en FR et EN | `src/lib/pos-receipt.ts` | ✅ | — |

---

## 6. Phase 2 — Inventaire, stock, prix, fournisseurs (19)

| ID | Phase | Preuve | Écran | Statut | Réserve |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `RG-001` | P2 | `src/lib/__tests__/batch-engine.test.ts` — 22 cas : vente + stock + mouvement « tout ou rien » | `src/server/sales/sale-service.ts` | ✅ | — |
| `RG-002` | P2 | `src/lib/__tests__/pack-breakdown.test.ts` — 16 cas ; `src/lib/__tests__/p38c-pack-sale-proof.test.ts` — 3 cas : `−1 carton`, `+packSize` unités, mouvement `PACK_BREAKDOWN` ; `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` — **6/6** (`P84_HTTP_PROOF=1`) : la décomposition est **tracée** par une entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`** (**une** par opération), écrite dans la **même transaction** que les mouvements | `src/server/stock/pack-breakdown.ts` | ✅ | — |
| `RG-003` | P2 | `src/lib/__tests__/product-catalog.test.ts` — 15 cas : badges 🟢 / 🟡 / 🔴 selon le seuil d'alerte | `src/components/inventory/stock-level-badge.tsx` | ✅ | — |
| `RG-004` | P2 | `src/lib/__tests__/batch-engine.test.ts` — pertes `LOSS_EXPIRED` / `LOSS_DAMAGED` / `LOSS_STOLEN` : motif obligatoire, valorisées au prix d'achat | `src/components/inventory/loss-panel.tsx` | ✅ | — |
| `RG-005` | P2 | `src/lib/__tests__/batch-opening.test.ts` — 11 cas : n° de lot + date de péremption à la réception | `src/components/inventory/batch-receipt-panel.tsx` | ✅ | — |
| `RG-006` | P2 | `src/lib/__tests__/batch-engine.test.ts` — consommation FEFO ; `npm run db:verify` — « lot FEFO le plus proche à J+7 » | `src/server/stock/fefo.ts` | ✅ | — |
| `RG-007` | P2 | `npm run db:verify` — « LOT-NIDO-001 à J-30 » (offset 30 j depuis l'ancre du seed) ; `src/lib/__tests__/batch-http-proof.test.ts` — 4 cas : alerte J-30 | `src/components/inventory/expiry-alert-panel.tsx` | ✅ | — |
| `FCT-501` | P2 | `src/lib/__tests__/product-http-proof.test.ts` — cas (c) **6/6** (preuve **durcie**) : recherche, filtres et tri vérifiés sur la **liste filtrée** isolée (région du catalogue) ; filtre « stock faible » = **0** produit, filtre « rupture » = **1** produit (identité vérifiée par le code-barres `6134001234503`) ; `tests/p61-recette-http.test.ts` — cas (c) **3/3** | `src/app/(inventory)/inventory/page.tsx` | ✅ | — |
| `FCT-502` | P2 | `src/lib/__tests__/product-http-proof.test.ts` — 6 cas : création, modification, suppression refusée puis acceptée ; `src/lib/__tests__/product-validation.test.ts` — 19 cas | `src/components/inventory/product-form-dialog.tsx` | ✅ | — |
| `FCT-503` | P2 | `src/lib/__tests__/pack-http-proof.test.ts` — 5 cas ; `src/lib/__tests__/pack-reconciliation-proof.test.ts` — 2 cas : `packSize = 24` ; `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` — **6/6** (`P84_HTTP_PROOF=1`) : la décomposition est **tracée** par une entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`** (**une** par opération, `packCount` = nombre de cartons décomposés), détail en **liste blanche** de **16** champs, **consultable** dans `/admin/audit` | `src/components/inventory/pack-breakdown-panel.tsx` | ✅ | — |
| `FCT-504` | P2 | `src/lib/__tests__/batch-engine.test.ts` — ajustements de stock typés avec motif obligatoire | `src/components/inventory/movement-history.tsx` | ✅ | — |
| `FCT-505` | P2 | `src/lib/__tests__/batch-engine.test.ts` + `src/lib/__tests__/batch-http-proof.test.ts` — lots FEFO, réception, alerte J-30 ; `src/lib/__tests__/p71-stock-in-proof.test.ts` — **5** cas : trace `STOCK_IN` en liste blanche, consultabilité dans `/admin/audit`, atomicité de la réception (CDC **v2.28**) | `src/components/inventory/expiry-badge.tsx` | ✅ | — |
| `FCT-506` | P2 | `src/lib/__tests__/movement-query.test.ts` — 6 cas ; `src/lib/__tests__/p24-http-proof.test.ts` — historique des mouvements | `src/app/(inventory)/inventory/movements/page.tsx` | ✅ | — |
| `FCT-507` | P2 | `src/lib/__tests__/stocktake.test.ts` — 9 cas : écarts d'inventaire générés en `ADJUSTMENT` | `src/components/inventory/stocktake-panel.tsx` | ✅ | — |
| `FCT-508` | P2 | `src/lib/__tests__/product-csv-catalogue.test.ts` — 12 cas : analyse **sans écriture** (rapport ligne par ligne), refus motivé, upsert par code-barres (création + mise à jour), **aucun mouvement de stock**, **une** trace d'audit, aller-retour export → import | `src/components/inventory/product-catalogue-import-dialog.tsx` | ✅ | — |
| `FCT-509` | P2 | `src/lib/__tests__/product-csv-catalogue.test.ts` — 12 cas : en-tête **stable** et **ordonné**, échappement RFC 4180, export du catalogue **entier** produit côté serveur | `src/components/inventory/product-catalogue-export-button.tsx` | ✅ | — |
| `FCT-510` | P2 | `src/lib/__tests__/stock-history-csv.test.ts` — en-tête **stable** et **ordonné** des exports mouvements, lots et alertes J-30 ; montants **formatés** (jamais de `Float`) ; échappement RFC 4180 ; nom de fichier **daté et slugifié** | `src/app/(inventory)/inventory/movements/print/page.tsx` | ✅ | — |
| `FCT-511` | P2 | `src/lib/__tests__/reference-csv-import.test.ts` — 8 cas : analyse **sans écriture** (rapport ligne par ligne), refus **motivé**, upsert par nom, **aucun** mouvement de stock et **aucune** dette écrits, **une** trace d'audit | `src/components/inventory/reference-csv-import-dialog.tsx` | ✅ | — |
| `FCT-601` | P2 | `src/lib/__tests__/purchase-orders.test.ts` — 14 cas ; `src/lib/__tests__/p24-http-proof.test.ts` — CRUD fournisseurs | `src/app/(inventory)/suppliers/page.tsx` | ✅ | — |
| `FCT-602` | P2 | `src/lib/__tests__/p24-scenario-proof.test.ts` — 5 cas : bon de commande, réception, stock + lots | `src/components/inventory/purchase-order-manager.tsx` | ✅ | — |
| `FCT-603` | P2 | `src/lib/__tests__/supplier-debt-ledger.test.ts` — 16 cas ; `src/lib/__tests__/p25-supplier-debt-proof.test.ts` — 3 cas : grand livre des dettes fournisseurs | `src/components/inventory/supplier-debts-panel.tsx` | ✅ | — |
| `FCT-604` | P2 | `src/lib/__tests__/stock-history-csv.test.ts` — exports fournisseurs, bons de commande (une ligne par ligne de bon) et dettes fournisseurs (grand livre, distinct des dettes clients) | `src/app/(inventory)/suppliers/print/page.tsx` | ✅ | — |
| `CTX-02` | P2 | `src/lib/__tests__/batch-engine.test.ts` — mouvement `LOSS_DAMAGED` (décongélation) valorisé | `src/components/inventory/loss-panel.tsx` | ✅ | — |
| `CTX-06` | P2 | `src/lib/__tests__/pack-scenario-proof.test.ts` — 1 cas (scénario §14) ; `src/lib/__tests__/p38c-pack-sale-proof.test.ts` — vente au détail depuis un carton | `src/components/inventory/pack-breakdown-dialog.tsx` | ✅ | — |

---

## 7. Phase 3 — Caisse, encaissement, tickets, reçus, remboursements (50)

| ID | Phase | Preuve | Écran | Statut | Réserve |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `RG-008` | P3 | `src/lib/__tests__/p33-wholesale.test.ts` — 32 cas : prix de gros automatique au seuil + badge | `src/lib/pos-wholesale.ts` | ✅ | — |
| `RG-009` | P3 | `src/lib/__tests__/p34-http-proof.test.ts` — cas (a) « refuse une remise de ligne > 10 % sans PIN Manager » et cas (c) « la trace est écrite » ; `src/lib/__tests__/p34-authorization.test.ts` — 24 cas ; `src/lib/__tests__/p1-cart-line-discount-cap.test.ts` — **6** cas : le **plafond de validité** de la remise de ligne (plafond au sous-total, seuil de **10 %** et PIN Manager **inchangés**, **une seule** porte de garde dans le domaine) ; `src/lib/__tests__/p12-line-popover.test.ts` — cas (e) : la modale **ne tranche pas** le seuil de 10 % ; cas (m), (t) : la modale de ligne est en `z-[45]`, **sous** le PIN Manager (`z-50`) — le PIN se superpose **à** la modale, il ne passe pas derrière elle | `src/components/pos/pin-manager-dialog.tsx` | ✅ | — |
| `RG-010` | P3 | `src/lib/__tests__/p34-http-proof.test.ts` — cas (e) : annulation d'un article = PIN + motif + totaux + trace | `src/components/pos/cart-line-popover.tsx` | ✅ | — |
| `RG-011` | P3 | `src/lib/__tests__/p36-payment-domain.test.ts` — 31 cas : au moins un article et paiement complet avant `PAID` | `src/server/sales/sale-service.ts` | ✅ | — |
| `RG-012` | P3 | `src/lib/__tests__/p36-payment-service.test.ts` — 10 cas : `changeGiven` calculé et affiché **avant** validation | `src/components/pos/payment-modal.tsx` | ✅ | — |
| `RG-013` | P3 | `src/lib/__tests__/p33-http-proof.test.ts` — cas (d) : ticket suspendu restitué à l'identique (articles, remises, client) | `src/components/pos/ticket-panel.tsx` | ✅ | — |
| `RG-014` | P3 | `src/lib/__tests__/pos-cart.test.ts` — quantités décimales ; `src/lib/__tests__/product-validation.test.ts` — 19 cas ; `src/lib/__tests__/p12-line-popover.test.ts` — cas (a), (b), (l) : le pas de quantité **suit l'unité de vente** (0,1 pour une unité continue, 1 pour une unité décomptable) et ne descend jamais sous zéro ; cas (h) : la modale **bornée** (`max-h-[calc(100dvh-2rem)]` + `overflow-y-auto`) garde le champ de quantité décimale **atteignable**, y compris au clavier, sur un écran bas | `src/lib/pos-cart.ts` | ✅ | — |
| `RG-020` | P3 | `src/lib/__tests__/p35-shift-rules.test.ts` — 28 cas : aucune vente sans shift ouvert, fond de caisse obligatoire | `src/components/pos/shift-state-banner.tsx` | ✅ | — |
| `RG-021` | P3 | `src/lib/__tests__/p35-http-proof.test.ts` — cas (d) et (e) **6/6** (preuve **durcie**) : le **montant attendu** (`8 765 543 FCFA`) et l'**écart** (`−8 764 543 FCFA`) sont absents du **texte visible** de l'écran de clôture, et le payload ne porte **aucune valeur numérique** `expectedCash` / `cashDifference` / `actualCash` (catalogue i18n retiré) ; **contrôles** : fond et Pay-In **affichés**, montants **conservés en base** après clôture ; `tests/p61-recette-http.test.ts` — cas (b) **3/3** | `src/components/pos/blind-close-form.tsx` | ✅ | — |
| `RG-022` | P3 | `src/lib/__tests__/p35-scenario-proof.test.ts` — 7 cas : `expectedCash = fond + cash + Pay-In − Pay-Out − remboursements Cash` | `src/server/cash/shift-math.ts` | ✅ | — |
| `RG-023` | P3 | `src/lib/__tests__/p35-shift-rules.test.ts` — écart ≠ 0 ⇒ note explicative obligatoire + alerte `ADMIN` | `src/components/analytics/cash-differences-card.tsx` | ✅ | — |
| `RG-024` | P3 | `src/lib/__tests__/p35-shift-rules.test.ts` — Pay-Out : motif obligatoire, déduit du shift et non des dépenses | `src/components/pos/cash-movement-panel.tsx` | ✅ | — |
| `RG-025` | P3 | `src/lib/__tests__/p36-http-proof.test.ts` — espèces et flottants MoMo / OM suivis dans des soldes **séparés** | `src/components/pos/payment-panel.tsx` | ✅ | — |
| `FCT-201` | P3 | `src/lib/__tests__/p35-http-proof.test.ts` — cas (a) : pavé tactile du fond de caisse et coupures rapides | `src/components/pos/shift-opening-form.tsx` | ✅ | — |
| `FCT-202` | P3 | `src/lib/__tests__/p35-scenario-proof.test.ts` — Pay-In / Pay-Out avec motif obligatoire | `src/components/pos/cash-movement-panel.tsx` | ✅ | — |
| `FCT-203` | P3 | `src/lib/__tests__/p35-http-proof.test.ts` — cas (d) **6/6** (preuve **durcie**, mutation **prouvée**) ; `tests/p61-recette-http.test.ts` — cas (b) **3/3** ; `src/lib/__tests__/p35-shift-rules.test.ts` — 28 cas | `src/components/pos/blind-close-form.tsx` | ✅ | — |
| `FCT-204` | P3 | `src/lib/__tests__/p35-http-proof.test.ts` — cas (f) : les **7 blocs** du Rapport Z (identité, CA, encaissements, caisse, mouvements, dettes, alertes) | `src/components/pos/z-report-view.tsx` | ✅ | — |
| `FCT-205` | P3 | `src/lib/__tests__/p35-http-proof.test.ts` — cas (c) : historique des shifts, filtrable, exportable | `src/app/(pos)/reports/shifts/page.tsx` | ✅ | — |
| `FCT-301` | P3 | `src/lib/__tests__/p32-http-proof.test.ts` — cas (a) (b) (c) : grille 65 % / panier 35 %, Bottom Sheet mobile, état vide explicite ; `tests/p61-recette-http.test.ts` — cas (a) : aucune donnée de vente sérialisée | `src/components/shell/dual-panel.tsx` | ✅ | — |
| `FCT-302` | P3 | `src/lib/__tests__/pos-http-proof.test.ts` — 7 cas : grille produits, visuels 3D, filtres par catégories, recherche instantanée ; `src/lib/__tests__/p11-parity-guard.test.ts` — **32** cas (la tuile KPI et la grille partagent la table des modes de correspondance : la tuile ne contredit plus le compteur) | `src/components/pos/product-grid.tsx` | ✅ | — |
| `FCT-303` | P3 | `src/lib/__tests__/pos-scanner.test.ts` — 17 cas : `@zxing` + douchette clavier, bip et vibration | `src/components/pos/barcode-scanner.tsx` | ✅ | — |
| `FCT-304` | P3 | `src/lib/__tests__/pos-cart.test.ts` — « ajoute au panier en moins de 100 ms » (médiane sur 200 itérations) et incrémentation si produit déjà présent ; `src/lib/__tests__/p12-line-popover.test.ts` — cas (t) : la transformation `P12.3` a **supprimé** le recalcul de position de la modale (`getBoundingClientRect()`, `requestAnimationFrame`, écouteurs `scroll` / `resize`) qui s'exécutait dans la liste du panier à chaque défilement — l'ouverture d'une ligne ne déclenche plus de mesure de mise en page | `src/components/pos/product-tile.tsx` | ✅ | — |
| `FCT-305` | P3 | `src/lib/__tests__/pos-cart.test.ts` — popover de ligne : quantité décimale, remise (FCFA ou %), note libre ; `src/lib/__tests__/p12-line-popover.test.ts` — **23** cas : modale de ligne **centrée** et **modale** (structure **frère** voile `z-40` / couche `z-[45]` / boîte `pointer-events-auto` · **centrée** en CSS · **bornée** `max-h-[calc(100dvh-2rem)]` + `overflow-y-auto` + `max-w-lg`, **jamais** de largeur fixe · `aria-modal="true"` **réel**, porté par la **balise** du dialogue · fond **inerte** — `inert` posé **et** levé · `overflow` du `body` bloqué **et** restauré à l'identique · `Échap` fermant · clic **dans** la boîte ≠ fermer, clic **sur** le voile = fermer · focus entrant par le champ quantité, piégé, rendu à la ligne) + confirmation de l'application, validation locale de la remise, pas de quantité **adapté à l'unité**, aides et états **annoncés**, **une seule** action primaire + **4** cas de garde-fou (cible **48 px**, contraste, clavier `+`/`−`, contrôle dédié **câblé**) ; `src/lib/__tests__/p1-cart-line-discount-cap.test.ts` — **6** cas : le **plafond de validité** de la remise de ligne (aucune voie — modale, swipe, ticket repris — ne produit de total négatif) | `src/components/pos/cart-line-popover.tsx` | ✅ | — |
| `FCT-306` | P3 | `src/lib/__tests__/pos-cart-swipe.test.ts` — 7 cas : swipe gauche = supprimer, swipe droit = remise rapide (−5 %, −10 %) | `src/components/pos/cart-bottom-sheet.tsx` | ✅ | — |
| `FCT-307` | P3 | `src/lib/__tests__/p33-http-proof.test.ts` — cas (a) « Suspendre » et « Tickets (N) », cas (c) nommage obligatoire, cas (e) fusion et suppression | `src/components/pos/ticket-actions-bar.tsx` | ✅ | — |
| `FCT-308` | P3 | `src/lib/__tests__/p34-http-proof.test.ts` — cas (f) : remise de ticket (FCFA ou %) bornée à 10 % sans PIN Manager | `src/components/pos/ticket-discount-dialog.tsx` | ✅ | — |
| `FCT-309` | P3 | `src/lib/__tests__/p33-wholesale.test.ts` — 32 cas ; `src/lib/__tests__/p34b-http-proof.test.ts` — 7 cas : retour au prix de détail refusé sans PIN Manager | `src/lib/pos-wholesale.ts` | ✅ | — |
| `FCT-310` | P3 | `src/lib/__tests__/p38a-http-proof.test.ts` — 9 cas : client optionnel, points de fidélité et encours affichés | `src/components/pos/pos-customer-picker.tsx` | ✅ | — |
| `FCT-311` | P3 | `src/lib/__tests__/p3-sales-journal.test.ts` — vue d'impression de l'historique des shifts (caisse, caissier, ventes, CA, écart) ; le CSV existant reste inchangé | `src/app/(pos)/reports/shifts/print/page.tsx` | ✅ | — |
| `FCT-312` | P3 | `src/lib/__tests__/p3-sales-journal.test.ts` — 10 cas : filtrage et pagination **côté serveur**, état des filtres **dans l'URL**, en-tête CSV **stable** et **ordonné**, **aucune** écriture, fiche d'une vente | `src/app/(pos)/reports/sales/page.tsx` | ✅ | — |
| `FCT-401` | P3 | `src/lib/__tests__/p36-http-proof.test.ts` — bouton « PAYER » ouvrant la modale d'encaissement | `src/components/pos/payment-modal.tsx` | ✅ | — |
| `FCT-402` | P3 | `src/lib/__tests__/p36-http-proof.test.ts` — coupures 500 / 1 000 / 2 000 / 5 000 / 10 000, monnaie en temps réel | `src/components/pos/quick-denominations.tsx` | ✅ | — |
| `FCT-403` | P3 | `src/lib/__tests__/p36-http-proof.test.ts` — référence de transaction obligatoire + flottants MoMo / OM | `src/components/pos/payment-panel.tsx` | ✅ | — |
| `FCT-404` | P3 | `src/lib/__tests__/p37-http-proof.test.ts` — cas (c) (d) : contrôle du plafond sur le montant crédité, date d'échéance | `src/components/pos/payment-modal.tsx` | ✅ | — |
| `FCT-405` | P3 | `src/lib/__tests__/p37-http-proof.test.ts` — cas (f) « refuse un split qui ne couvre pas le total » et (g) « accepte un split exact » | `src/components/pos/payment-modal.tsx` | ✅ | — |
| `FCT-406` | P3 | `src/lib/__tests__/p38c-http-proof.test.ts` — cas (a) : vente réelle de **11 500 FCFA**, reçu généré | `src/components/pos/sale-success-overlay.tsx` | ✅ | — |
| `FCT-407` | P3 | `src/lib/__tests__/p38b-http-proof.test.ts` — 5 cas : impression ESC/POS + partage WhatsApp ; `src/lib/__tests__/p38b-receipt-service.test.ts` — 11 cas, reçu de **783 octets** | `src/components/pos/receipt-panel.tsx` | ✅ | — |
| `FCT-408` | P3 | `src/lib/__tests__/p38c-http-proof.test.ts` — cas (c) (d) : remboursement validé par un responsable, stock réintégré, statut `REFUNDED`, audit | `src/app/(pos)/pos/refunds/page.tsx` | ✅ | — |
| `NFR-01` | P3 | `src/lib/__tests__/pos-performance.test.ts` — 5 cas : recherche sur **1 000 produits**, médiane **11,31 ms** (code-barres 1,48 ms) < 200 ms ; `src/lib/__tests__/pos-cart.test.ts` — ajout au panier < 100 ms ; `src/lib/__tests__/p38c-sale-timing.test.ts` — cycle serveur complet médiane **188,7 ms** ; `docs/PERFORMANCE.md` § 2 et § 3 — mesures rejouées : panier médiane **0,004 ms** (max **1,078 ms**), recherche médiane **9,45 ms** (max **15,42 ms**) sur 1 000 produits, cycle serveur médiane **165,3 ms** ; `src/lib/__tests__/p75-local-surface.test.ts` — cas (h) : le **pire cas légitime mesuré** (**43 814 octets**) est **encaissé** — la borne de corps ne casse pas la vente (`P75_HTTP_PROOF=1`) ; `src/lib/__tests__/p75-surface-contract.test.ts` — **7/7** : la marge de la borne sur ce pire cas est vérifiée | `src/components/pos/pos-terminal.tsx` | ⚠️ | **Réserve** : deux tiers du budget sont **mesurés** (recherche < 200 ms sur 1 000 produits, ajout < 100 ms, cycle serveur 188,7 ms de médiane) ; le troisième — **60 FPS sur smartphone d'entrée de gamme** — n'est **pas mesurable** ici (aucun navigateur piloté, `D17` de `P5.1`). **Action** : mesurer le FPS sur un poste Android réel — recette terrain, sous-lot **P6.2** (durcissement performance). *Les preuves `P7.5` portent sur la **surface d'attaque** du POS, pas sur sa **performance de rendu** : la réserve des **60 FPS** reste entière et inchangée.* |
| `NFR-03` | P3 | `src/lib/__tests__/p38a-service.test.ts` — 14 cas : vente + stock + paiement dans **une seule transaction** (`$transaction`) | `src/server/sales/sale-service.ts` | ✅ | — |
| `NFR-06` | P3 | `src/lib/__tests__/p34-http-proof.test.ts` — cas (c) ; `src/lib/__tests__/p44-http-proof.test.ts` — cas (d) : chaque action sensible est tracée (utilisateur, horodatage, motif) ; `docs/DURCISSEMENT.md` § 3 — chaque action sensible : utilisateur + horodatage + motif, **51/51** sites d'écriture en transaction | `src/components/audit/audit-log-table.tsx` | ✅ | — |
| `UI-05` | P3 | `src/lib/__tests__/pos-feedback.test.ts` — 7 cas : vibration 50 ms à l'ajout, double vibration sur erreur | `src/lib/pos-feedback.ts` | ✅ | — |
| `UI-06` | P3 | `src/lib/__tests__/pos-preferences.test.ts` — 7 cas : bip de scan, « cha-ching », interrupteur ON/OFF | `src/lib/pos-preferences.ts` | ✅ | — |
| `UI-07` | P3 | `src/lib/__tests__/shell-navigation.test.ts` — 27 cas : Bottom Navigation ; `src/lib/__tests__/pos-cart-swipe.test.ts` — Bottom Sheet et gestes ; `src/lib/__tests__/p73-tactile-width.test.ts` — **8/8** (`P73_HTTP_PROOF=1`) : cibles du geste de caisse **≥ 48 px en hauteur comme en largeur** (classe `min-w-touch` rendue dans le HTML de `/pos` et `/pos/shift`) ; `docs/ACCESSIBILITE.md` § 5.1 — barre basse, Bottom Sheet du panier et modale PIN Manager superposée ; aucun geste obligatoire ; **phase 12 (`P12.4`)** : la **modale de ligne** est **centrée** et **modale** — elle est donc **atteignable d'une seule main**, sans avoir à faire défiler la liste du panier pour la rejoindre (`src/lib/__tests__/p12-line-popover.test.ts` cas (t), (v), (w)) | `src/components/shell/bottom-nav.tsx` | ✅ | — |
| `UI-08` | P3 | `src/lib/__tests__/p32-http-proof.test.ts` — cas (a) : dual-panel tablette et desktop | `src/components/shell/dual-panel.tsx` | ✅ | — |
| `SEC-01` | P3 | `src/lib/__tests__/p44-http-proof.test.ts` — cas (d) « n'écrit rien : le journal est inaltérable » ; `src/lib/__tests__/p71-stock-in-proof.test.ts` — **5** cas : réception de stock **tracée** `STOCK_IN` **dans la transaction** du mouvement `PURCHASE_IN` et consultable dans `/admin/audit` (CDC **v2.28**) ; `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` — **6/6** (`P84_HTTP_PROOF=1`) : la **décomposition de carton** est **tracée** par une entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`** (**une** par opération, `packCount` = nombre de cartons décomposés), écrite **dans la même transaction** que les mouvements `PACK_BREAKDOWN` (`RG-001`, `NFR-03`), détail en **liste blanche** de **16** champs (`src/server/stock/pack-breakdown-audit.ts`) et **consultable** dans `/admin/audit` ; **atomicité** prouvée (décomposition refusée ⇒ **ni** mouvement **ni** trace) ; décomposition **liée à une vente** tracée avec le `saleId` de la vente — sous-lot `P8.4` ; `src/lib/__tests__/p75-local-surface.test.ts` — **10/10** (`P75_HTTP_PROOF=1`) et `src/lib/__tests__/p75-surface-contract.test.ts` — **7/7** : la **surface d'attaque locale** est **bornée** — refus de méthode (`405` JSON + en-tête `Allow`) et refus de corps trop volumineux (`413` JSON) **avant** l'application, **indépendamment** de la session ; ces refus **n'écrivent rien** (base comparée avant/après) — sous-lot `P7.5` ; `npm run db:verify` — « AuditLog append-only (pas de updatedAt) » ; `docs/DURCISSEMENT.md` § 3 et § 6 — **inventaire mis à jour par le sous-lot `P7.4`** (la lecture des paramètres de la boutique **n'écrit plus** : la ligne `downloadOfflineCatalogAction` passe de ⚠️ à **✅**, et la réserve `AN-P6.2-2` est **levée** — § 2, § 3, § 7) **et par le sous-lot `P8.4`** (la décomposition de carton passe de ⚠️ à **✅** : la réserve `AN-P6.2-1b` est **clôturée**, et `AN-P6.2-4` l'est **pour la décomposition** — § 2, § 3, § 7) ; `npm run quality:security` — inventaire anti-fraude **41 lignes** (**41** ✅ · **0** ⚠️ · **0** ❌ — **46** actions d'audit déclarées), **59** Server Actions (**38** en écriture · **21** en lecture seule), **51** sites d'écriture d'audit (**46** actions distinctes), journal **append-only** (0 anomalie) ; `npm run quality:actions` → **0 anomalie** — les **55** actions exposées par le **manifeste d'actions partagé** (joint au chunk client par les **34** composants clients) **re-vérifient toutes leur session et leur permission côté serveur** ; `scripts/audit-action-manifest.ts` ; `tests/p83-action-manifest-http.test.ts` — **6/6** (`P83_HTTP_PROOF=1`) ; `docs/MANIFESTE_ACTIONS.md` — sous-lot `P8.3` | `src/app/(admin)/admin/audit/page.tsx` | ✅ | — |
| `SEC-02` | P3 | `src/lib/__tests__/p34-http-proof.test.ts` — cas (b) (d) : modale superposée, jeton à usage unique et périmètre lié à l'action ; `src/lib/__tests__/p12-line-popover.test.ts` — cas (m), (t) : la **modale de ligne** est **centrée** en `z-[45]`, **sous** le PIN Manager (`z-50`) — le responsable voit ce qu'il valide ; `docs/DURCISSEMENT.md` § 4 — **4** périmètres du PIN Manager, usage unique, motif signé | `src/components/pos/pin-manager-dialog.tsx` | ✅ | — |
| `SEC-03` | P3 | `src/lib/__tests__/p35-http-proof.test.ts` — cas (d) et (e) **6/6** (preuve **durcie**, mutation **prouvée**) : aucune valeur de clôture ne transite vers le caissier ; `tests/p61-recette-http.test.ts` — cas (b) **3/3** ; `src/lib/__tests__/p35-shift-rules.test.ts` — 28 cas ; `docs/DURCISSEMENT.md` § 3 — clôture à l'aveugle tracée (`SHIFT_CLOSE`, `CASH_DIFFERENCE`) | `src/components/pos/blind-close-form.tsx` | ✅ | — |
| `CTX-05` | P3 | `src/lib/__tests__/p36-http-proof.test.ts` — MTN MoMo + Orange Money natifs, référence de transaction obligatoire | `src/components/pos/payment-panel.tsx` | ✅ | — |
| `CTX-08` | P3 | `src/lib/__tests__/pos-visuals.test.ts` — 7 cas : visuels **WebP** pré-rendus, aucun moteur 3D temps réel ; `src/lib/__tests__/pos-performance.test.ts` — budget mesuré ; `docs/PERFORMANCE.md` § 4 — réserve **explicite** : 60 FPS non mesurable ici, action de levée nommée | `public/visuals/clay-coin-amber.webp` | ⚠️ | **Réserve** : la contrainte « pas de moteur 3D, images WebP » est **prouvée** ; le **60 FPS garanti** sur smartphone d'entrée de gamme ne l'est pas (mesure impossible hors navigateur piloté). **Action** : mesure de FPS sur un poste Android réel — recette terrain, sous-lot **P6.2**. |
| `CTX-09` | P3 | `src/lib/__tests__/p33-wholesale.test.ts` — 32 cas : double tarification automatique par seuil de quantité | `src/lib/pos-wholesale.ts` | ✅ | — |
| `CTX-10` | P3 | `src/lib/__tests__/p35-shift-rules.test.ts` (Blind Close) + `src/lib/__tests__/p34-authorization.test.ts` (24 cas, PIN Manager) + `src/lib/__tests__/p44-http-proof.test.ts` (`AuditLog`) + `src/lib/__tests__/p35-http-proof.test.ts` cas (d) et (e) **6/6** (preuve **durcie**) | `src/components/pos/pin-manager-dialog.tsx` | ✅ | — |

---

## 8. Phase 4 — Clients, dettes, fidélité, dépenses, dashboard (22)

| ID | Phase | Preuve | Écran | Statut | Réserve |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `RG-015` | P4 | `src/lib/__tests__/p37-http-proof.test.ts` — cas (c) (d) : encours + plafond ; `src/lib/__tests__/p37-credit-domain.test.ts` — 34 cas | `src/components/customers/credit-gauge.tsx` | ✅ | — |
| `RG-016` | P4 | `src/lib/__tests__/p37-http-proof.test.ts` — cas (b) (e) : client obligatoire, échéance obligatoire | `src/components/pos/payment-modal.tsx` | ✅ | — |
| `RG-017` | P4 | `src/lib/__tests__/p42a-http-proof.test.ts` — 5 cas : remboursement partiel, statut `PARTIAL` | `src/components/customers/debt-refund-dialog.tsx` | ✅ | — |
| `RG-018` | P4 | `src/lib/__tests__/p41-http-proof.test.ts` — cas (c) : statut `OVERDUE`, urgence au-delà de 30 jours | `src/components/customers/customer-debts-panel.tsx` | ✅ | — |
| `RG-019` | P4 | `src/lib/__tests__/p41-http-proof.test.ts` + `src/lib/__tests__/p43-http-proof.test.ts` — cas (d) : dettes clients hors trésorerie disponible | `src/components/analytics/debts-card.tsx` | ✅ | — |
| `RG-026` | P4 | `src/lib/__tests__/p43-domain.test.ts` — 29 cas : marge brute `(unitPrice − unitCost) × quantity`, coût figé au moment de la vente | `src/lib/analytics-margin.ts` | ✅ | — |
| `RG-027` | P4 | `src/lib/__tests__/p43-http-proof.test.ts` — cas (c) : seuil = charges fixes ÷ taux de marge brute | `src/components/analytics/break-even-card.tsx` | ✅ | — |
| `RG-028` | P4 | `src/lib/__tests__/p43-http-proof.test.ts` — cas (b) : pertes déduites de la marge nette dans le bénéfice net | `src/components/analytics/net-profit-card.tsx` | ✅ | — |
| `RG-030` | P4 | `src/lib/__tests__/p43-http-proof.test.ts` — cas (d) : dettes fournisseurs distinguées des dettes clients | `src/components/analytics/debts-card.tsx` | ✅ | — |
| `FCT-701` | P4 | `src/lib/__tests__/p41-http-proof.test.ts` — cas (a) (b) (d) (e) : CRUD clients, jauge du plafond | `src/app/(admin)/customers/page.tsx` | ✅ | — |
| `FCT-702` | P4 | `src/lib/__tests__/p41bis-http-proof.test.ts` — 5 cas : règle de fidélité paramétrable, conversion en remise à la caisse ; `src/lib/__tests__/p74-settings-readonly.test.ts` — **4** cas : la lecture des paramètres **n'écrit plus** (vue par défaut, **0** ligne créée) et la **création** reste **tracée** (`SETTINGS_UPDATE`, **diff** complet sur la ligne brute) — sous-lot `P7.4` | `src/components/pos/loyalty-conversion.tsx` | ✅ | — |
| `FCT-703` | P4 | `src/lib/__tests__/p41-http-proof.test.ts` — cas (b) (c) : carnet triable 🟢 / 🟡 / 🔴 + jauge du plafond consommé ; `src/lib/__tests__/p72-http-proof.test.ts` — cas (a) : la vue dettes rend la **liste**, la **jauge** et le **total** depuis `/debts` | `src/components/customers/customer-debts-panel.tsx` | ✅ | — |
| `FCT-704` | P4 | `src/lib/__tests__/p42a-http-proof.test.ts` — 5 cas : remboursement échelonné avec mode de paiement et reçu ; `src/lib/__tests__/p72-http-proof.test.ts` — cas (b) à (e) : encaissement **depuis `/debts`**, **atomicité** de l'écriture (paiement + flottant + trace d'un seul tenant), **permission** requise (`debts`) | `src/components/customers/debt-refund-dialog.tsx` · `src/app/(admin)/debts/page.tsx` | ✅ | — |
| `FCT-705` | P4 | `src/lib/__tests__/p42b-http-proof.test.ts` — 6 cas : lien `wa.me` **pré-rempli**, rédigé dans la langue du client | `src/components/customers/debt-whatsapp-reminder.tsx` | ✅ | — |
| `FCT-706` | P4 | `src/lib/__tests__/p42c-http-proof.test.ts` — 6 cas : historique complet (achats, dettes, remboursements, points) | `src/components/customers/customer-history-view.tsx` | ✅ | — |
| `FCT-707` | P4 | `src/lib/__tests__/p4-client-csv.test.ts` — 15 cas : export du carnet et des dettes, import **sans écriture** puis application (upsert par téléphone), **aucune** dette créée, points de fidélité non importés, **une** trace d'audit | `src/app/(admin)/customers/print/page.tsx` | ✅ | — |
| `FCT-801` | P4 | `src/lib/__tests__/p43-http-proof.test.ts` — cas (e) : dépense saisie → charges du mois et seuil | `src/app/(admin)/admin/expenses/page.tsx` | ✅ | — |
| `FCT-802` | P4 | `src/lib/__tests__/p43-http-proof.test.ts` — cas (a) : marge brute **1 650**, marge nette **1 250** (CA 11 500 − coût 10 250) | `src/app/analytics/page.tsx` | ✅ | — |
| `FCT-803` | P4 | `src/lib/__tests__/p44-http-proof.test.ts` — cas (e) : les 3 graphiques et leurs données | `src/components/analytics/charts-section.tsx` | ✅ | — |
| `FCT-804` | P4 | `src/lib/__tests__/p44-http-proof.test.ts` — cas (f) ; `src/lib/__tests__/p44-domain.test.ts` — 22 cas : export CSV conforme aux filtres | `src/components/analytics/dashboard-export-button.tsx` | ✅ | — |
| `FCT-805` | P4 | `src/lib/__tests__/p44-http-proof.test.ts` — cas (a) (b) (c) : journal filtrable par utilisateur / action / date, export CSV | `src/app/(admin)/admin/audit/page.tsx` | ✅ | — |
| `FCT-806` | P4 | `src/lib/__tests__/p4-client-csv.test.ts` — export du registre des dépenses, import **sans écriture** puis application, **aucun** mouvement de stock et **aucune** contre-passation, doublon strict **refusé** | `src/app/(admin)/admin/expenses/print/page.tsx` | ✅ | — |
| `FCT-807` | P4 | `src/lib/__tests__/p4-client-csv.test.ts` — journal d'audit **en lecture seule** ; la vue d'impression rejoue les filtres de l'écran et porte le rapport d'anomalies | `src/app/(admin)/admin/audit/print/page.tsx` | ✅ | — |
| `SEC-04` | P4 | `src/lib/__tests__/p44-http-proof.test.ts` — rapport hebdomadaire des anomalies (écarts, annulations, remises excessives) ; `docs/DURCISSEMENT.md` § 5 — **45** actions d'audit écrites, **50/50** sites en transaction ; `npm run quality:actions` → **0** action exposée **sans re-vérification de permission** (les **55** actions du manifeste partagé **re-vérifient** toutes leur permission côté serveur, garde-fou cité en `fichier:ligne`) ; `scripts/audit-action-manifest.ts` ; `tests/p83-action-manifest-http.test.ts` — **6/6** (`P83_HTTP_PROOF=1`) ; `docs/MANIFESTE_ACTIONS.md` — sous-lot `P8.3` | `src/components/audit/anomaly-report.tsx` | ✅ | — |
| `CTX-04` | P4 | `src/lib/__tests__/p41-http-proof.test.ts` + `src/lib/__tests__/p42b-http-proof.test.ts` — carnet de dettes avec plafonds et relances WhatsApp | `src/components/customers/customer-debts-panel.tsx` | ✅ | — |

---

## 9. Phase 5 — Hors-ligne, PWA, Mode ENEO (10)

| ID | Phase | Preuve | Écran | Statut | Réserve |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `FCT-901` | P5 | `src/lib/__tests__/pwa-manifest.test.ts` — 7 cas : `start_url = /pos`, `display: standalone`, thème `#09090B` ; `src/lib/__tests__/pwa-icons.test.ts` — 2 cas : icônes **PNG** 192 / 512 / `maskable` + splash | `src/app/manifest.ts` | ⚠️ | **Réserve** : le manifeste et les icônes sont **prouvés** ; l'**installation réelle** sur un appareil Android (ajout à l'écran d'accueil) et le **lancement hors-ligne** ne le sont pas — l'outillage ne comporte aucun navigateur piloté (`D17` de `P5.1`). **Action** : installation et lancement hors-ligne sur un poste Android réel — recette terrain, sous-lot **P6.1** (point de validation terrain). |
| `FCT-902` | P5 | `src/lib/__tests__/p51-http-proof.test.ts` — 10 cas : catalogue hors-ligne identique au serveur, coquille Service Worker, couche Dexie dans les bundles, vente hors-ligne **n'écrit rien** sur le serveur, stock local décrémenté ; `src/lib/__tests__/p11-parity-domain.test.ts` — **27** cas (domaine de la parité) ; `src/lib/__tests__/p11-parity-guard.test.ts` — **32** cas (repli de l'encaissement, onglets de paiement désactivés hors-ligne, message exact du PIN Manager, trois signaux exacts du catalogue local, squelette et état vide hors-ligne) | `src/components/offline/offline-catalog-provider.tsx` | ⚠️ | **Réserve** : le fonctionnement hors-ligne est **prouvé au niveau applicatif** (Dexie + Service Worker + copie hors-ligne) ; le **lancement hors-ligne sur un poste réel**, réseau coupé, reste à confirmer. **Action** : recette terrain sur poste Android réel — sous-lot **P6.1**. |
| `FCT-903` | P5 | `src/lib/__tests__/p52-http-proof.test.ts` — cas (b) : **5 ventes** hors-ligne synchronisées **sans perte** (`pushed = 5`, `synced = 5`, `+5 ventes`, `+5 lignes`, `+5 paiements`) ; cas (c) (d) (e) : idempotence, réalignement du stock, vente partielle tracée ; `src/lib/__tests__/p11-parity-domain.test.ts` — **27** cas (annonce de fin de synchronisation, historique local des refus, motifs de refus traduits) ; `src/lib/__tests__/p11-parity-guard.test.ts` — **32** cas (toast de fin de synchronisation, historique local affiché) | `src/components/offline/offline-sync-provider.tsx` | ✅ | — |
| `FCT-904` | P5 | `src/lib/__tests__/p53-http-proof.test.ts` — cas (a) (c) : indicateur « En ligne » / « Hors-ligne — N ventes en attente » sur tous les écrans ; `src/lib/__tests__/p11-parity-domain.test.ts` — **27** cas (indicateur à **trois** états : réseau coupé · serveur muet · en ligne ; sonde de joignabilité) ; `src/lib/__tests__/p11-parity-guard.test.ts` — **32** cas (indicateur honnête, dégradation des écrans de gestion) | `src/components/offline/network-indicator.tsx` | ✅ | — |
| `FCT-905` | P5 | `src/lib/__tests__/p53-http-proof.test.ts` — cas (b) : script inline applique le thème OLED ; `src/lib/__tests__/shell-dark-theme.test.ts` — 7 cas : bascule **1 clic**, **14/14** contrastes OLED AA/AAA | `src/components/offline/eneo-mode-toggle.tsx` | ✅ | — |
| `NFR-02` | P5 | `src/lib/__tests__/p52-http-proof.test.ts` — cas (b) : 5 ventes, 0 perte ; `src/lib/__tests__/p51-http-proof.test.ts` — cas (i) : stock local décrémenté à chaque ligne | `src/lib/offline/dexie-store.ts` | ⚠️ | **Réserve** : la persistance IndexedDB et la synchronisation **sans perte** sont prouvées ; la **coupure brutale** (arrêt du poste en cours de saisie) n'est pas reproductible en environnement automatisé. **Action** : test de coupure brutale en recette terrain — sous-lot **P6.1**. |
| `UI-09` | P5 | `src/lib/__tests__/shell-dark-theme.test.ts` — 7 cas : mode sombre complet + Mode ENEO OLED ; `src/lib/__tests__/design-system-contrast.test.ts` — **17** paires OLED recalculées sur la feuille de style livrée + **5** surfaces OLED vérifiées **inchangées** (`#09090B` · `#131315` · `#27272A` · `#222225` · `#161618`) ; `scripts/check-a11y.ts` — les **4** surfaces **réelles** de la modale de ligne (`surface-raised` · `muted-foreground` · `destructive-text` · `warning-subtle`) sont **mesurées** dans les **deux** thèmes (`src/lib/__tests__/p12-line-popover.test.ts` cas (r)) | `src/app/globals.css` | ✅ | — |
| `I18N-03` | P5 | `src/lib/__tests__/i18n-coverage.test.ts` — 5 cas : aucun littéral utilisateur non internationalisé dans le code livré ; `src/lib/__tests__/p42b-http-proof.test.ts` — cas (d) : message WhatsApp dans la langue du client ; `src/lib/__tests__/p38b-http-proof.test.ts` — cas (c) : reçu WhatsApp dans la langue du client | `src/components/i18n/language-switcher.tsx` | ✅ | — |
| `CTX-01` | P5 | `src/lib/__tests__/p53-http-proof.test.ts` — cas (b) (d) : Mode ENEO Outage 1 clic, aucune écriture ni audit ; `src/lib/__tests__/shell-dark-theme.test.ts` — 7 cas | `src/components/offline/eneo-mode-toggle.tsx` | ✅ | — |
| `CTX-03` | P5 | `src/lib/__tests__/p51-http-proof.test.ts` + `src/lib/__tests__/p52-http-proof.test.ts` — synchronisation automatique au retour réseau, sans perte, « dernier horodatage gagne » | `src/components/offline/offline-sync-provider.tsx` | ✅ | — |

---

## 10. Contrôle automatisé

```bash
npm run quality:coverage
```

Sortie attendue :

```text
quality:coverage — matrice de couverture des exigences
  CDC (§16.9)          : 149 exigences
  §16.9 détail         : 149 exigences énumérées par phase
  docs/COUVERTURE.md    : 149 lignes, 149 exigences distinctes
  Statuts              : ✅ 133 · ⚠️ 5 · ❌ 0
  Fichiers de preuve   : 204 cités, 204 présents, 0 introuvables
quality:coverage — 0 anomalie : couverture complète et vérifiable.
```

> Le garde-fou **échoue** (code de sortie `1`) si : une exigence du CDC n'est
> pas couverte, si une exigence citée n'existe pas dans le CDC, si un fichier
> de preuve cité n'existe pas, si une ligne `⚠️` ne nomme pas sa réserve, ou
> si une exigence est couverte deux fois.

---

## 11. Garde-fous ajoutés par le sous-lot `P6.2`

> Ajout de `P6.2` (durcissement, performance, accessibilité). **Aucun verdict**
> de la matrice n'a été modifié : seules les colonnes « Preuve » des exigences
> `SEC-01`…`SEC-05`, `NFR-01`, `NFR-06`, `NFR-07`, `CTX-08` et `UI-07` ont été
> **complétées** par les nouvelles preuves.

```bash
npm run quality:security
npm run quality:a11y
```

| Garde-fou | Ce qu'il contrôle | Sortie attendue |
| :--- | :--- | :--- |
| `scripts/check-security.ts` | inventaire anti-fraude exhaustif des actions sensibles, journal `AuditLog` **append-only**, traces **transactionnelles**, épuisement de l'inventaire et des actions d'audit, présence effective du PIN Manager | **0 anomalie** — 59 Server Actions · **38** en écriture · **21** en lecture seule · **51** sites d'audit · **46** actions distinctes · 41 lignes d'inventaire (**41** ✅ · **0** ⚠️ · **0** ❌) |
| `scripts/check-a11y.ts` | échelle tactile déclarée et primitives du design system, cibles tactiles livrées ≥ 48 px **en hauteur comme en largeur**, contrastes AA dans les deux thèmes (**24** paires par thème), structure « une main », **densité compacte** exclue des cibles tactiles, **couverture par dépôt**, **focus visible global** et **modale de ligne** (relevée par écran, composition, mesure, clavier, focus, **modalité exigeée dans la balise du dialogue**) | **0 anomalie** — **292** cibles relevées · **288** conformes · **4** exemptées · **0** réserve de largeur · **48/48** couples ≥ AA · **9** régions compactes · **modale de ligne : 12** cibles · **12** conformes · **0** exemptée · **0** anomalie |

> Les **dents** de ces deux garde-fous sont **prouvées** par mutation contrôlée
> (`D4`) : voir `docs/DURCISSEMENT.md` § 6.1 (3 mutations) et
> `docs/ACCESSIBILITE.md` § 7.1 (**4** mutations, dont `M-A11Y-3` et
> `M-A11Y-4` — largeur non garantie et largeur annulée par `min-w-0`).

---

## 12. Preuve ajoutée par le sous-lot `P7.3`

> Le sous-lot `P7.3` (*ergonomie tactile : la largeur garantie comme la
> hauteur*) a ajouté une **preuve** aux exigences **`NFR-07`** et **`UI-07`**.
> **Aucun statut** de la matrice n'a été modifié : `NFR-07` et `UI-07` étaient
> déjà `✅` et le restent ; la preuve **complète** leur colonne « Preuve ».
> La matrice reste à **128 ✅ / 5 ⚠️ / 0 ❌**.

| Preuve | Cas | Ce qu'elle prouve | Exigences |
| :--- | ---: | :--- | :--- |
| `src/lib/__tests__/p73-tactile-width.test.ts` | **8/8** (`P73_HTTP_PROOF=1`) | les **3** cibles du geste de caisse (pastilles de catégorie, coupure rapide) garantissent **48 px en hauteur comme en largeur** ; aucune classe n'annule la garantie (`min-w-0`) ; la classe fusionnée par le design system porte bien `min-w-touch` ; la hauteur reste garantie ; le gabarit de la grille des coupures rapides n'a pas bougé ; l'application **servie** rend la garantie dans le HTML de `/pos` et `/pos/shift` | `NFR-07` · `UI-07` |

---

## 13. Preuve ajoutée par le sous-lot `P7.4`

> Le sous-lot `P7.4` (*propreté de l'inventaire anti-fraude*) a ajouté une
> **preuve** : la colonne « Preuve » des exigences **`SEC-01`** et
> **`FCT-702`** a été **complétée**. Le sous-lot **concerne** également
> **`SEC-04`** et **`RG-019`** (cadre du sous-lot `P7.4`) : leurs colonnes
> « Preuve » **n'ont pas été modifiées**.
> **Aucun statut** de la matrice n'a été modifié : les exigences concernées
> étaient déjà `✅` et le restent. La matrice reste à **128 ✅ / 5 ⚠️ / 0 ❌**
> et les **16** `AC` à **14 ✅ / 2 ⚠️ / 0 ❌**.

| Preuve | Cas | Ce qu'elle prouve | Exigences |
| :--- | ---: | :--- | :--- |
| `src/lib/__tests__/p74-settings-readonly.test.ts` | **4/4** | cas (a) la **clôture d'appels** de `downloadOfflineCatalogAction` ne contient **aucune** écriture Prisma (analyse statique **auto-portée**) ; cas (b) la **lecture** des paramètres rend la **vue par défaut** et ne crée **aucune** ligne ; cas (c) le **chemin qui écrit** crée la ligne, écrit la trace `SETTINGS_UPDATE` et porte le **diff** complet ; cas (d) la base est **restituée à l'identique** (le **seed** reste la source, taux de fidélité **1 000 FCFA = 1 point**) | `SEC-01` · `FCT-702` (colonnes « Preuve » complétées) |

> **Dents** : la preuve **échoue** si l'`upsert` **technique** est rétabli dans
> la lecture — mutation contrôlée `M-SEC-4` (`docs/DURCISSEMENT.md` § 6.1).
> L'inventaire anti-fraude est **mis à jour** en conséquence
> (`docs/DURCISSEMENT.md` § 2, § 3, § 7, § 8) : la ligne
> `src/server/offline/actions.ts#downloadOfflineCatalogAction` passe de ⚠️ à
> **✅** et la réserve `AN-P6.2-2` est **levée**.

---

## 14. Preuve ajoutée par le sous-lot `P7.5`

> Le sous-lot `P7.5` (*durcissement de la surface d'attaque locale*) a ajouté
> **deux** preuves : la colonne « Preuve » des exigences **`SEC-01`** et
> **`NFR-01`** a été **complétée**. **Aucun statut** de la matrice n'a été
> modifié : les deux exigences étaient déjà `✅` / `⚠️` et le restent — la
> réserve des **60 FPS** (`NFR-01`) est **inchangée**, le sous-lot ne
> touchant qu'à la **surface d'attaque**, pas à la **performance de rendu**.
> La matrice reste à **128 ✅ / 5 ⚠️ / 0 ❌** et les **16** `AC` à
> **14 ✅ / 2 ⚠️ / 0 ❌**. Le compteur de fichiers de preuve passe de **185**
> à **187**.

| Preuve | Cas | Ce qu'elle prouve | Exigences |
| :--- | ---: | :--- | :--- |
| `src/lib/__tests__/p75-local-surface.test.ts` | **10/10** (`P75_HTTP_PROOF=1`) | cas (a) `PUT`/`PATCH`/`DELETE` → **`405`** JSON **sans effet de bord** (ni vente, ni mouvement, ni trace d'audit) ; cas (b) verbe interdit **sans session** → même `405` ; cas (c) corps au-delà de la borne de **traitement** → **rejeté**, **aucune** écriture (statut **`500`** du framework) ; cas (d) corps au-delà de la borne de **réception** → **`413`** JSON, **avant** chargement ; cas (e) `POST` légitime → **vente encaissée** (le POS n'est pas cassé) ; cas (f) `Origin` étrangère → **refusé** (contrôle CSRF de Next.js, mesuré) ; cas (g) `GET /pos` → **`200`**, navigation intacte ; cas (h) **pire cas légitime mesuré** (120 lignes annotées, **43 814 o**) → **encaissé** ; cas (i) verbes interdits sur `/api/auth/**` → `405` JSON + `Allow` ; cas (j) `POST` de connexion Auth.js au-delà de **1 Mio** → **`413`** JSON | `SEC-01` · `NFR-01` (colonnes « Preuve » complétées) |
| `src/lib/__tests__/p75-surface-contract.test.ts` | **7/7** | cas (a) cohérence et **ordre** des deux bornes ; cas (b) **marge** sur le pire cas mesuré ; cas (c) seuls `PUT`/`PATCH`/`DELETE` sont refusés (`GET`, `HEAD`, `POST`, `OPTIONS` ne le sont **jamais**) ; cas (d) borne de réception appliquée **au seuil exact** ; cas (e) en-tête `Allow` conforme à la **RFC 9110** ; cas (f) **aucun** route handler n'expose `PUT`/`PATCH`/`DELETE` ; cas (g) `/api/auth/**` traverse bien le middleware | `SEC-01` · `NFR-01` (colonnes « Preuve » complétées) |

> **Dents** : prouvées par **deux** mutations contrôlées de l'architecte —
> `M-P75-M1` (`bodySizeLimit` retiré ⇒ **3** tests rouges) et `M-P75-M2`
> (restriction de méthode neutralisée ⇒ **4** tests rouges) — **toutes
> retirées**. Le **risque résiduel** est désormais **borné**, non supprimé :
> le **corps en transfert par morceaux** reste le **seul** vecteur non
> couvert (`docs/QUALITE.md` § 6.2.1 · `docs/DURCISSEMENT.md` § 7).

---

## 15. Preuve ajoutée par le sous-lot `P8.3`

> Le sous-lot `P8.3` (*audit du manifeste d'actions partagé*) a ajouté une
> **preuve** : la colonne « Preuve » des exigences **`SEC-01`**, **`SEC-04`**
> et **`NFR-05`** a été **complétée**. **Aucun statut** de la matrice n'a été
> modifié : les trois exigences étaient déjà `✅` et le restent ; le sujet
> portait sur une **hygiène** (surface d'appel), pas sur une non-conformité.
> La matrice reste à **128 ✅ / 5 ⚠️ / 0 ❌** et les **16** `AC` à
> **14 ✅ / 2 ⚠️ / 0 ❌**. Le compteur de fichiers de preuve cités passe de
> **187** à **190** (les **3** fichiers ajoutés sont les **3** lignes de la
> colonne « Preuve » ci-dessous).
>
> **Index documentaire** — l'audit complet est dans
> `docs/MANIFESTE_ACTIONS.md` ; le garde-fou qui le rejoue est
> `npm run quality:actions` (`scripts/audit-action-manifest.ts`), **câblé par
> l'architecte dans la chaîne unique** `quality:all` (huitième garde-fou).

| Preuve | Cas | Ce qu'elle prouve | Exigences |
| :--- | ---: | :--- | :--- |
| `scripts/audit-action-manifest.ts` | **0 action à durcir** (`npm run quality:actions`, **0 anomalie**) | les **55** actions exposées par le **manifeste d'actions partagé** — joint au chunk client par les **34** composants clients qui importent un module `"use server"` (**22** modules atteints, **36** couples) — **re-vérifient toutes leur session et leur permission côté serveur** : les **50** actions métier par un garde-fou **cité en `fichier:ligne`**, les **5** autres parce qu'elles **établissent**, **remplacent** ou **détruisent** la session, ou ne portent qu'un **paramètre de présentation**. Les **37** actions exposées qui écrivent passent toutes par un service qui **revalide la permission avant toute écriture**. Le garde-fou **échoue** (sortie `1`) et **nomme** les actions concernées dès qu'une action exposée cesse de re-vérifier session **et** permission | `SEC-01` · `SEC-04` · `NFR-05` (colonnes « Preuve » complétées) |
| `tests/p83-action-manifest-http.test.ts` | **6/6** (`P83_HTTP_PROOF=1`, serveur de production) | cas (a) un **appel direct** d'une action exposée, sans passer par l'interface, est **refusé** ; cas (b) le refus porte bien sur la **session** ; cas (c) **différentiel** — la route `/admin/users` exige `management` (que le `MANAGER` porte) et l'action exige `users` (qu'il **ne** porte **pas**) : le **middleware laisse passer** l'appel (`200`) et c'est **l'action** qui refuse (`{"ok":false,"code":"forbidden"}`), **sans création de compte** ; cas (d) **contre-preuve** — l'`ADMIN` atteint l'action, qui répond alors par un refus **métier** (`duplicate-email`) : le refus de (c) vient donc bien de l'action ; cas (e) le **rapport d'anomalies** (`SEC-04`) est **refusé** sans session ; cas (f) la **bascule de langue** est exposée mais **sans effet métier** | `SEC-01` · `SEC-04` · `NFR-05` (colonnes « Preuve » complétées) |
| `docs/MANIFESTE_ACTIONS.md` | analyse complète | la **méthode** (quatre niveaux de preuve `M-A` → `M-D`), le **tableau de décision** (**une ligne par action exposée**, 55/55), le **poids mesuré** du manifeste dans les chunks client (**3 220 octets**, ≈ **46 octets** par action) et la **décision argumentée** (issue **B** — clôture du sujet) ; l'analyse complète et le tableau reproductible (`--markdown`) | `SEC-01` · `SEC-04` · `NFR-05` (colonnes « Preuve » complétées) |

> **Dents** : prouvées par **deux** mutations contrôlées (`M-P83-M1` :
> garde-fou de **permission** neutralisé ⇒ **6** actions nommées `à durcir` ;
> `M-P83-M2` : lecture de **session** neutralisée ⇒ toutes les actions qui
> s'appuient sur elle nommées `à durcir`) — **2/2**, sorties en **1**,
> mutations **retirées**, rejouées sur des **copies jetables** hors arbre
> livré (`docs/MANIFESTE_ACTIONS.md` § 4.4). Le verdict « 0 à durcir » n'est
> donc **pas** celui d'un outil inerte.
>
> **Réserve close** : `AN-P8.3-1` (inventaire anti-fraude, § 7 de
> `docs/DURCISSEMENT.md`) est **clôturée** — l'exposition **donne la liste
> des adresses, jamais les clés** ; **aucune ligne d'inventaire** n'est
> ajoutée par ce lot : la répartition est **41 lignes · 41 ✅ · 0 ⚠️ · 0 ❌**
> (recalculée depuis par le sous-lot `P8.4` — voir § 16).

---

## 16. Preuve ajoutée par le sous-lot `P8.4`

> Le sous-lot `P8.4` (*traçabilité de la décomposition de carton*, livré par
> `p2-stock`) a ajouté **une** preuve : la colonne « Preuve » des exigences
> **`SEC-01`**, **`FCT-503`** et **`RG-002`** a été **complétée**.
> **Aucun statut** de la matrice n'a été modifié : les trois exigences étaient
> déjà `✅` et le restent ; la **réserve** qui portait sur la décomposition de
> carton (`AN-P6.2-1b`, § 7 de `docs/DURCISSEMENT.md`) est **clôturée**, ce
> qui est un fait **d'inventaire**, non un **verdict d'exigence**.
> La matrice reste à **128 ✅ / 5 ⚠️ / 0 ❌** et les **16** `AC` à
> **14 ✅ / 2 ⚠️ / 0 ❌**. Le compteur de fichiers de preuve cités passe de
> **190** à **192**.
>
> **Index documentaire** — la mise à jour de l'inventaire anti-fraude est
> dans `docs/DURCISSEMENT.md` (§ 2, § 3, § 7, § 8) ; le garde-fou qui la
> rejoue est `npm run quality:security` (`scripts/check-security.ts`).

| Preuve | Cas | Ce qu'elle prouve | Exigences |
| :--- | ---: | :--- | :--- |
| `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` | **6/6** (`P84_HTTP_PROOF=1`, serveur de production) | cas (a) la décomposition de carton écrit **une** entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`** pour **N** cartons décomposés (`packCount = N`), avec un détail en **liste blanche** de **16** champs — aucun champ **hors** de la liste ; cas (b) l'entrée est **consultable** dans `/admin/audit` ; cas (c) **atomicité** — une décomposition refusée ne laisse **ni** mouvement **ni** trace ; cas (d) la décomposition **déclenchée par une vente** est tracée elle aussi, l'entrée portant le `saleId` de la vente ; cas (e) **non-régression** — la vente garde **sa** propre trace : **2** entrées distinctes, **aucun** doublon ; cas (f) la base est **restituée à l'identique** (le **seed** reste la source) | `SEC-01` · `FCT-503` · `RG-002` (colonnes « Preuve » complétées) |

> **Dents** : la preuve **échoue** si la décomposition n'écrit **pas** de
> trace (assertion `toHaveLength(1)`), si elle en écrit **plusieurs**, si le
> détail sort de la **liste blanche** (comparaison **exacte** des clés), si une
> décomposition **refusée** laisse un mouvement **ou** une trace
> (**atomicité** rompue), ou si la décomposition **liée à une vente** perd son
> `saleId`.
> Le **garde-fou** `npm run quality:security` échoue (sortie **1**) si
> l'action `STOCK_PACK_BREAKDOWN` n'est **pas** déclarée dans l'inventaire,
> si elle est écrite **hors transaction**, ou si le journal cesse d'être
> **append-only** (`SEC-01`).
>
> **Amendement CDC `v2.29` — appliqué et ratifié** (règle normative : *une*
> trace par opération de décomposition ; ligne d'historique du **12/12/2026**) :
> la preuve est **adossée au code livré** et à l'amendement ratifié.
> L'amendement **courant** est `v2.32` (**appliqué et ratifié le 20/12/2026**) :
> « design system — claymorphic modernisé » (§ 4.3) — **documentation seule** :
> **aucune** exigence créée, modifiée ou supprimée, **aucun** compteur modifié,
> **aucun** verdict d'exigence touché. L'amendement précédent `v2.31`
> (`P9.2 bis`, **appliqué et ratifié le 18/12/2026**) : corrections
> **documentation seule** d'anomalies préexistantes du CDC — **aucune**
> exigence nouvelle, **aucun** compteur modifié, **aucun** verdict d'exigence
> touché. La **pile imposée**
> (`next@16.4.6` + React 19, § 4) reste celle fixée par l'amendement `v2.30`
> (`P9.2`, même date).

---

## 17. Preuve ajoutée par le sous-lot `P10.5`

> Le sous-lot `P10.5` (*documentation & clôture de la phase 10*) a ajouté
> **une** preuve à la matrice : le fichier
> `src/lib/__tests__/design-system-contrast.test.ts` est désormais cité dans
> les colonnes « Preuve » des exigences **`UI-01`**, **`NFR-07`** et
> **`UI-09`**.
>
> **Pourquoi cette preuve était absente.** Elle existe dans le dépôt
> (`p1-socle`, phase 10 — `P10.1`) et **rejoue** les **36** paires de
> contraste du design system « claymorphic modernisé » (`CDC v2.32` § 4.3) sur
> la feuille de style **réellement servie** : **19** paires en thème clair et
> **17** paires en thème OLED (Mode ENEO), plus les **12** alias de rôle
> (`--surface-bg`, `--surface-1`, …) vérifiés **deux fois écrits** — et les
> **5** surfaces OLED vérifiées **inchangées**. Elle était déjà citée dans
> `docs/ACCESSIBILITE.md` § 4 et § 9, mais **pas** dans la matrice de
> couverture : la traçabilité « exigence → preuve » était donc **incomplète**
> sur ce point.
>
> **Décision de recette : citer, pas laisser en angle mort.** Une preuve qui
> existe **doit** être citée : c'est la raison d'être du garde-fou
> `npm run quality:coverage`. Le compteur du gate passe donc de **192** à
> **193** fichiers de preuve cités, **193** présents, **0** introuvable.
>
> **Aucun statut n'a été modifié.** `UI-01`, `NFR-07` et `UI-09` étaient déjà
> `✅` et le restent. La matrice reste à **133 exigences · 128 ✅ · 5 ⚠️ ·
> 0 ❌** et les **16** `AC` à **14 ✅ / 2 ⚠️ / 0 ❌**. Les **deux** réserves de
> terrain (`AC-01`, `AC-13`) restent **entières**, et la **réserve de
> validation perceptive** de la phase 10 reste **entière** (§ 4.13 de
> `docs/RECETTE.md`).

| Preuve | Cas | Ce qu'elle prouve | Exigences |
| :--- | ---: | :--- | :--- |
| `src/lib/__tests__/design-system-contrast.test.ts` | **36** paires recalculées (**19** clair + **17** OLED) + **12** alias de rôle + **5** surfaces OLED inchangées | le design system livré respecte le seuil **AA** sur **36** couples texte/fond mesurés **sur la feuille de style servie** (et non sur un rapport) ; les **6** plans de surfaces sont **rôle par rôle** ; le Mode ENEO reste un **OLED pur** (`#09090B` · `#131315` · `#27272A` · `#222225` · `#161618` — inchangés) | `UI-01` · `NFR-07` · `UI-09` (colonnes « Preuve » complétées) |

> **Le couple `border` / `surface-2` en OLED n'est plus hors garde-fou.** Il
> valait **2,62:1** (valeur **re-mesurée** par le garde-fou ; les dossiers de
> la phase 10 annonçaient **2,82:1**) — sous le seuil **3:1** — et le jeton
> `--border` du Mode ENEO était **inchangé** depuis `P5.3`. Il est
> **corrigé** le **2026-12-21** : le jeton passe à `240 5% 48%`, le couple à
> **3,23:1** ≥ 3:1 (**Δ +0,61**), et le garde-fou `npm run quality:a11y` le
> **mesure désormais** dans les **deux** thèmes — **20** paires par thème,
> **40** mesures, **0** anomalie. L'écart `AN-P10.4-1` est **levé**
> (`docs/ACCESSIBILITE.md` § 8, `docs/RECETTE.md` § 4.14).

---

## 18. Phase 13 — Référentiel des caisses (postes de travail) (5)

> **Ce que ce § consigne.** L'amendement **CDC `v2.33`** (« gestion des
> caisses — postes de travail », § 6.4 · § 12 · § 14.2 · § 14.4 · § 16.9 ·
> § 16.11 — **appliqué et ratifié le 25/12/2026** par l'architecte) crée
> **5** exigences : `FCT-206` → `FCT-210`. Elles sont livrées par les
> sous-lots `P13.1` → `P13.5` et **routées** ci-dessous vers une preuve
> existante et un écran livré.
>
> **Le garde-fou ne les voyait pas.** Le tableau « Détail des exigences
> livrées par phase » du § 16.9 identifie les phases par `**P<n>**` : la
> reconnaissance limitée à **un** chiffre (`P\d`) rendait la ligne **`P13`**
> — **deux** chiffres — **invisible**. Les **5** exigences étaient donc
> signalées « *ne sont pas énumérées dans le détail du §16.9* », et le
> compteur « §16.9 détail » restait à **133**. La reconnaissance passe à
> **`P\d{1,2}`** (`scripts/check-coverage.ts` — fonction `extractPhaseMap`) :
> le compteur « §16.9 détail » passe à **138** et l'anomalie **disparaît**.
> *Preuve de discrimination — avant / après : voir l'en-tête de ce document.*
>
> **Aucun statut de réserve n'est ouvert** : les **5** exigences sont `✅`.
> La matrice passe à **138 exigences · 133 ✅ · 5 ⚠️ · 0 ❌** ; les **16**
> `AC` restent à **14 ✅ / 2 ⚠️ / 0 ❌** et les **deux** réserves de terrain
> (`AC-01`, `AC-13`) **restent entières**.

| ID | Phase | Preuve | Écran | Statut | Réserve |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `FCT-206` | P13 | `src/lib/__tests__/p137-register-http-proof.test.ts` — cas (a) : la console **servie** rend le **nom**, le **badge d'état** et le **CA encaissé** de la caisse ; cas (d) : un nom **déjà pris** est **refusé** (`register-name-taken`) — **aucune** caisse créée, **aucune** trace ; `src/lib/__tests__/p135-register-consolidation.test.ts` — cas (a) : la console renvoie **toutes** les caisses, désactivées comprises ; cas (h) : la vue de console est **complète** et **typée** (contrat de l'écran) ; `src/lib/__tests__/p132-register-service.test.ts` — cas (a) : crée une caisse **active** et **fermée**, et la trace ; cas (b) : refuse un nom **vide**, sans créer ni caisse ni trace ; cas (c) : refuse un nom **déjà pris** (unicité vérifiée en transaction) | `src/components/admin/register-admin.tsx` | ✅ | — |
| `FCT-207` | P13 | `src/lib/__tests__/p137-register-http-proof.test.ts` — cas (a) : la caisse **désactivée** reste **listée** dans la console servie, avec le badge « Désactivée » — et **jamais** « Ouverte » ; `src/lib/__tests__/p132-register-service.test.ts` — cas (f) : désactive une caisse (motif **obligatoire**, trace motivée) ; cas (g) : la caisse désactivée **reste visible** mais **quitte le sélecteur** ; cas (j) : la réactivation est **tracée** et la réactivation superflue est refusée ; cas (l) : **n'expose aucune suppression de caisse** | `src/components/admin/register-admin.tsx` | ✅ | — |
| `FCT-208` | P13 | `src/lib/__tests__/p137-register-http-proof.test.ts` — cas (f) : l'ouverture d'un shift sur une caisse **désactivée** est **refusée** `register-disabled` (l'appelant ne porte **aucun** shift ouvert : le refus vient bien de l'état de la caisse, relu **dans la transaction d'ouverture**) ; `src/lib/__tests__/p132-register-service.test.ts` — cas (k) : refuse l'ouverture d'un shift sur une caisse **désactivée**, dans la **transaction d'ouverture** (le libellé du cas renvoie à `FCT-207` — même comportement, exigence voisine) ; `src/lib/__tests__/p35-scenario-proof.test.ts` — cas (b) : refuse une seconde ouverture sur la même caisse (garde de la transaction d'ouverture) | `src/app/(pos)/pos/shift/page.tsx` | ✅ | — |
| `FCT-209` | P13 | `src/lib/__tests__/p137-register-http-proof.test.ts` — cas (d) : la création d'une caisse **est** tracée (contrôle : la trace `REGISTER_CREATED` existe) et le refus `register-name-taken` n'ajoute **aucune** trace ; cas (c) : le refus d'appel **direct** n'écrit **rien** ; `src/lib/__tests__/p132-register-service.test.ts` — cas (a) création, (d) renommage (ancien nom tracé), (f) désactivation (motif), (j) réactivation : chaque opération écrit **une** trace `AuditLog` ; `src/server/cash/audit.ts` — actions `REGISTER_CREATED` · `REGISTER_RENAMED` · `REGISTER_DEACTIVATED` · `REGISTER_REACTIVATED`, détail en **liste blanche** | `src/app/admin/registers/page.tsx` | ✅ | — |
| `FCT-210` | P13 | `src/lib/__tests__/p137-register-http-proof.test.ts` — cas (a) : la console est servie **200** à un porteur de `cashRegisters` ; cas (b) : **403** pour un `MANAGER` **sans** la permission, et la console n'est **pas** rendue ; cas (c) : l'appel **direct** d'une Server Action de caisse sans la permission est **refusé** — **aucune** caisse créée, **aucune** trace ; `src/lib/__tests__/auth-permissions.test.ts` — « rattache la console des caisses à `cashRegisters` » et reproduit la **matrice de référence** du CDC § 14.4 (l'`ADMIN` seul par défaut) ; `src/server/auth/permissions.ts` — permission **dédiée** `cashRegisters`, règle de routage `/admin/registers` → `cashRegisters` (§ 16.11) | `src/app/admin/registers/page.tsx` | ✅ | — |
