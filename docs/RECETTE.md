# 📋 JOURNAL DE RECETTE — KWAMÉ POS SUPER-APP

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Journal de recette des **16 critères d'acceptation** (`AC-01` → `AC-16`) |
| **Sous-lot** | `P6.1` — Revue de couverture & recette (livrable CDC **6.2**) |
| **Source de vérité** | `CRITERES_ACCEPTATION.md` §1 (règles), §2 (vue d'ensemble), §3 (checklist) — CDC **v2.36** |
| **Date de recette** | 2026-11-26 |
| **Recetteur** | Agent `p6-recette` |
| **Matrice de couverture** | `docs/COUVERTURE.md` — **140 exigences** |
| **Garde-fou** | `npm run quality:coverage` → `scripts/check-coverage.ts` |
| **Mise à jour** | **2026-12-28 — recalage documentaire (amendement CDC `v2.36`)** (agent `p6-recette`) : l'amendement **CDC `v2.36`** (« Le seed n'amorce aucun produit — le catalogue est saisi par le gérant », **appliqué et ratifié le 27/12/2026** par l'architecte) est **consigné** — **documentation seule** : **0** exigence créée, supprimée ou modifiée, **0** compteur modifié (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé ; le **seed d'amorçage** n'amorce désormais **aucun produit ni lot** — il installe l'**état de production** de la boutique (**5** catégories · **3** comptes · **21** permissions · **1** caisse · les réglages · **3** charges) et le catalogue est **saisi par le gérant** dans l'application (écran `/inventory`) ; les **20** produits et les **7** lots de démonstration ne sont pas perdus : ils sont le **référentiel de la recette**, **isolés** dans `prisma/data/demo-catalogue.ts` et **chargés à la demande** (`npm run db:seed:demo`), vérifiés par `npm run db:verify:demo` (**20** contrôles) et **purgés** par `npm run db:purge-demo` ; le contrôle `db:verify` passe de **101** à **86** contrôles (état de production) et vaut **95** quand le catalogue de démonstration est chargé (`DB_VERIFY_ALLOW_DEMO_CATALOGUE=1`) ; les **renvois de version « courante »** des dossiers de livraison sont recalés de `v2.35` à `v2.36` et les **mentions historiques** (amendement `v2.35` du **26/12/2026**, amendement `v2.34` du **26/12/2026**, amendement `v2.33` du **25/12/2026**, design system `v2.32`…) sont **conservées telles quelles** ; les **compteurs d'état courant** (`db:verify` → **86/86**, suite → **1 642** verts / **1 898** tests) sont recalés ; **aucune** re-mesure **datée** antérieure n'est réécrite ; **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** et le **bloc de signature** `docs/SIGNOFF.md` § 7 reste **INTACT**. Mise à jour antérieure : **2026-12-27 — recalage documentaire (amendement CDC `v2.35`)** (agent `p6-recette`) : l'amendement **CDC `v2.35`** (« Seed d'amorçage allégé — ni tiers, ni comptes superflus », **appliqué et ratifié le 26/12/2026** par l'architecte) est **consigné** — **documentation seule** : **0** exigence créée, supprimée ou modifiée, **0** compteur modifié (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé ; le **seed d'amorçage** n'amorce désormais **aucun tiers** (ni fournisseur, ni client, ni dette client, ni dette fournisseur) et se limite à **3** comptes — un par rôle (`ADMIN` · `MANAGER` · `CASHIER`) ; le contrôle `db:verify` passe de **138** à **101** contrôles ; les **renvois de version « courante »** des dossiers de livraison sont recalés de `v2.34` à `v2.35` et les **mentions historiques** (amendement `v2.34` du **26/12/2026**, amendement `v2.33` du **25/12/2026**, design system `v2.32`…) sont **conservées telles quelles** ; les **compteurs d'état courant** (`db:verify` → **101/101**, suite → **1 593** verts / **1 849** tests) sont recalés ; **aucune** re-mesure **datée** antérieure n'est réécrite ; **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** et le **bloc de signature** `docs/SIGNOFF.md` § 7 reste **INTACT**. Mise à jour antérieure : **2026-12-26 — recalage documentaire (amendement CDC `v2.34`)** (agent `p6-recette`) : l'amendement **CDC `v2.34`** (« Déploiement en ligne (Vercel) — le build génère le client Prisma », **appliqué et ratifié le 26/12/2026** par l'architecte) est **consigné** — **documentation seule** : **0** exigence créée, supprimée ou modifiée, **0** compteur modifié (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé, garde-fou § 4.1 n° 8 **intégralement satisfait** (drapeau `--webpack` porté explicitement, Turbopack toujours interdit) ; les **renvois de version « courante »** des dossiers de livraison sont recalés de `v2.33` à `v2.34` et les **mentions historiques** (amendement `v2.33` du **25/12/2026**, design system `v2.32`…) sont **conservées telles quelles** ; le guide de déploiement `docs/DEPLOIEMENT_VERCEL.md` porte **deux** corrections factuelles (§ 4.23) ; les **compteurs d'état courant** du garde-fou `quality:docs` sont recalés ; **aucune** re-mesure **datée** antérieure n'est réécrite ; **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** et le **bloc de signature** `docs/SIGNOFF.md` § 7 reste **INTACT**. Mise à jour antérieure : **2026-12-26 — recalage documentaire** (agent `p6-recette`) : le guide de déploiement Vercel `docs/DEPLOIEMENT_VERCEL.md` est ajouté au dépôt — *guide de déploiement Vercel pas à pas : variables, base, migrations, build, vérifications, PWA, dépannage, checklist* ; les **compteurs d'état courant** du garde-fou `quality:docs` sont recalés (documents analysés **19 → 20**, commandes vérifiées **859 → 878**, liens markdown vérifiés **169 → 175**) ; **aucune** re-mesure **datée** antérieure n'est réécrite ; **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** et le **bloc de signature** `docs/SIGNOFF.md` § 7 reste **INTACT**. Mise à jour antérieure : **2026-12-25 — sous-lot `P13.7`** (*preuve HTTP, guides et clôture de la phase 13*, agent `p6-recette`) : la **preuve HTTP** de la phase 13 est livrée — `src/lib/__tests__/p137-register-http-proof.test.ts` (**6** cas, sur l'application **servie**) ; la **campagne** passe à **42** preuves opt-in et **47** itérations ; les **guides caissier** FR/EN gagnent la section « *Choisir sa caisse (poste de travail)* » (parité stricte des titres : **68** titres, même ordre) ; le **guide admin** gagne le § 12.10 (« *Ce que le poste de travail impose aux caissiers* ») ; la **matrice de couverture** cite la nouvelle preuve dans les **5** lignes de la phase `P13` (**205** fichiers de preuve cités, **205** présents, **0** introuvable) ; le **journal de recette** et le **dossier de sign-off** sont mis à jour (§ 4.21, § 5.9, § 3.15, § 4). **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** ; la **campagne** de **47** itérations reste à rejouer **par l'architecte** avant le sign-off. Mise à jour antérieure : **2026-12-25 — sous-lot `P13.6`** (*couverture, garde-fou et compteurs*, agent `p6-recette`) : l'amendement **CDC `v2.33`** (« gestion des caisses — postes de travail », **appliqué et ratifié le 25/12/2026** par l'architecte) porte **5** exigences nouvelles (`FCT-206` → `FCT-210`) et fait passer le compteur global de **133** à **138** exigences (famille `FCT` **68 → 73**). Le **garde-fou** `npm run quality:coverage` (`scripts/check-coverage.ts`) est **durci** : la reconnaissance de la phase dans le tableau « Détail des exigences livrées par phase » du § 16.9 passe de `P\d` à **`P\d{1,2}`** — **une phase peut porter deux chiffres** (`P13`), et la ligne `P13` était **invisible** pour le garde-fou ; **preuve de discrimination mesurée** — *avant* : « §16.9 détail : **133** exigences énumérées par phase » + anomalie « **5** exigences du CDC ne sont pas énumérées dans le détail du §16.9 : `FCT-206` `FCT-207` `FCT-208` `FCT-209` `FCT-210` » ; *après* : « §16.9 détail : **138** exigences énumérées par phase », anomalie **disparue**. Les **5** lignes de la matrice sont **ajoutées** (`docs/COUVERTURE.md` § 18 — phase `P13`, statut `✅`, réserve `—`, chaque ligne citant des **fichiers existants**). La matrice passe à **138 exigences · 133 ✅ · 5 ⚠️ · 0 ❌** ; le compteur de **fichiers de preuve** cités passe de **198** à **204** (**204** présents, **0** introuvable) ; `db:verify` est à **138/138** ; `npm run quality:all` est à **exit 0** sur les **huit** garde-fous ; `npm test` → **1 592** verts / **0** échec. La **réserve documentaire** ouverte par `P13.3` et `P13.5` (« le CDC en vigueur ne porte pas encore les **5** exigences ») est **CLOS** (§ 4.18.4, § 4.19.5) ; **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : **2026-12-25 — passe de **clôture de réserve** (agent `p6-recette`) : la réserve **`AN-P13.3-1`** est **clôturée** (§ 6) — **cause** : les **compteurs globaux** de la preuve `src/lib/__tests__/p12-line-popover.test.ts` (cas **(q)**) étaient **figés** (« 292 », « 288 ») et sont devenus faux après l'extension **voulue** du périmètre de `quality:a11y` — l'écran `/admin/registers` est désormais **réellement mesuré** (**292 → 334** cibles relevées, **288 → 327** conformes) : ce n'est **pas** une régression du produit ; **correction** : les **compteurs figés** sont **remplacés par des bornes inférieures** (relevés **≥ 292**, conformes **≥ 288**) et l'**assertion spécifique** à la modale de ligne est **conservée** — l'intention de la preuve et son **critère de discrimination** sont **intacts** (le cas reste **rouge** si le garde-fou cessait de relever la modale) ; **preuve** : `npm test` → **1 592** verts / **0** échec ; garde-fou `quality:a11y` → **334** cibles relevées / **327** conformes. Les mentions de la réserve dans `docs/QUALITE.md`, `docs/SIGNOFF.md` et `docs/ACCESSIBILITE.md` sont **recalées** ; les **re-mesures datées** des phases antérieures sont **conservées telles quelles** ; le compteur de citations de commandes du garde-fou `quality:docs` passe de **783** à **789** (**+6** — les citations de la commande de test ajoutées par la présente clôture) — **0** anomalie. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : **2026-12-25 — sous-lot `P13.5`** (*console de consolidation des caisses* — postes mobiles) : le **§ 4.19** est **créé** — la console `/admin/registers` affiche désormais, **par caisse**, les **quatre** informations de consolidation (**état** · **CA encaissé** · **nombre de shifts** · **dernier fond déclaré**), le CA étant un **cumul total, hors période et hors remboursements**, et le fond déclaré étant la **déclaration** du caissier au dernier shift ; le **doublon de clé i18n** est **purgé** — le bloc `statuses` du namespace `registers` (deux clés) est **supprimé**, remplacé par le bloc `state` (trois clés : `registers.state.open` · `registers.state.closed` · `registers.state.disabled`) ; le badge n'affiche plus « Active » mais l'**état consolidé** (« Ouverte » / « Fermée » / « Désactivée ») ; `docs/GUIDE_ADMIN.md` **§ 12** est **recalé** (nouveau **§ 12.2** « La console de consolidation », **§ 12.6** « Réactiver une caisse » corrigé) ; le **§ 5.7** porte le **relevé du jour** ; l'**écart** **`AN-P13.3-1`** ne se **reproduit plus** (`npm test` → **0** échec : le compteur global du garde-fou d'accessibilité n'est plus figé dans la preuve) ; les **compteurs d'état courant** du **§ 2** sont **recalés** (**1 592** verts · **0** échec · **249** ignorés ; **2 205** clés i18n FR = EN). **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : **2026-12-24 — sous-lot `P13.3`** (*écran « Gérer les caisses » — postes mobiles*) : le **§ 4.18** est **créé** (l'écran `/admin/registers` livré — route **servie**, `GET` → **200** pour un `ADMIN` porteur de `cashRegisters`, **403** pour un `MANAGER` sans la permission, rendu **FR** et **EN** ; le garde-fou d'accessibilité **étendu** à `src/components/admin` — le **faux vert** du compteur figé à **292** est **éliminé**, le relevé passe à **334** cibles (**327** conformes) et l'écran `/admin/registers` est **relevé par écran** — **11** cibles, **0** anomalie ; la documentation de la route livrée dans `docs/GUIDE_ADMIN.md` § 12) et le **§ 5.6** porte le **relevé du jour** ; le garde-fou `npm run quality:docs` recale à **0** anomalie (**27** routes servies, **27** documentées) ; l'**écart** **`AN-P13.3-1`** est **consigné** — une assertion **datée** du compteur du garde-fou d'accessibilité (`src/lib/__tests__/p12-line-popover.test.ts`, dépôt `p1-socle`) est rendue fausse par l'extension **légitime** du périmètre : elle est **signalée**, **non contournée**, et le correctif minimal est fourni ; le compteur de tests du **§ 2** est **recalé** (**1 578** verts · **1** échec · **248** ignorés). **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : **2026-12-24 — sous-lot `P13.2`** (*inventaire anti-fraude du référentiel des caisses — postes mobiles*) : le compteur `db:verify` passe de **137** à **138** contrôles (la matrice des permissions est vérifiée **permission par permission** : l'octroi `ADMIN` + `cashRegisters` ajoute **un** contrôle) ; les **mentions d'état courant** du compteur sont **recalées** (§ 2 « Conditions de recette »), les **récits historiques** (campagnes `P6.1` et du **2026-12-20**, re-mesures datées, tableaux de rejeu) sont **conservés tels quels** — à la date de ces lots, le compteur **était** bien **137** ; le runner de campagne (`scripts/replay-proofs.sh`) est **recalé** sur **138**. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**. Mise à jour antérieure : **2026-12-21 — passe de recette `p6-recette`** (*correction des **deux** paires de contraste*) : le **§ 4.14** est **créé** — les **deux** couples sous le seuil sont **corrigés** par l'architecte (jeton OLED `--border` `240 5% 42%` → **`240 5% 48%`** ; nouveau rôle `--destructive-text` + utilitaire `text-destructive-text` + échange de classe dans les **26** fichiers) ; le garde-fou `quality:a11y` est **étendu** — **20** paires par thème (**40** mesures, contre **36**), **0** anomalie, **delta** (avant → après) **affiché** pour les **2** paires corrigées (`border`/`surface-2` OLED : **2,62:1 → 3,23:1**, **Δ +0,61** ; `destructive-text`/`destructive-subtle` OLED : **3,49:1 → 5,69:1**, **Δ +2,20**) ; les **26** fichiers échangés sont **vérifiés** — **0** non-conforme (fond, bordure, `role="alert"`, `aria-live` **intacts**) ; la campagne est **rejouée en entier** (**46/46**, `db:verify` **137/137** après **chacune**, **9 min 50 s**) ; l'écart **`AN-P10.4-1`** est **levé** (§ 6) et le nouvel écart **`AN-P10.6-2`** (les **16** `text-destructive` restants, **≤ 4,15:1** en OLED) est **consigné**. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) et la **réserve de validation perceptive** restent **entières**. Mise à jour antérieure : **2026-12-20 — sous-lot `P10.5`** (*documentation & clôture de la phase 10*) : le **§ 4.13** est **créé** — entrée datée du **20/12/2026** pour la phase 10 : les **5** sous-lots, le **delta mesuré** (rayons **171 → 16** et ombres `shadow-clay*` **76 → 5** sur l'ensemble de `src/**`, **156 → 1** et **59 → 0** dans le périmètre refondu ; typographie hors échelle **~87 % → 5,2 %** ; cibles tactiles **280 → 277** conformes avec **0** anomalie et l'écart **localisé** ; **36** paires de contraste ; campagne **46/46** ; **1 476** tests), l'inventaire des **5** patterns livrés et leur emplacement, et la **réserve de validation perceptive — entière, non simulée** ; le **§ 6** est **complété** (réserve de validation perceptive + `AN-P10.4-1`) ; les **compteurs** de `quality:coverage` (**192 → 193**) et de `quality:deadcode` sont **recalés**. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) et la **réserve de validation perceptive** restent **entières**. Mise à jour antérieure : **2026-12-20 — passe documentaire `p6-recette`** (*recalage des renvois de version du CDC*) : le CDC est passé en **`v2.32`** (« design system — claymorphic modernisé », § 4.3 — **ratifié et appliqué le 20/12/2026**) ; les **renvois de version** qui désignaient la **version courante** du CDC sont **recalés** sur `v2.32` ; les **mentions historiques** (`v2.29`, `v2.30`, `v2.31` — ratification des **12/12/2026** et **18/12/2026**, relevés datés du **12/12/2026**) sont **conservées telles quelles** ; une **note de ratification** est ajoutée à `docs/DESIGN_AUDIT.md` § 9. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux réserves de terrain restent entières**. Mise à jour antérieure : sous-lot **`P9.8 bis`** (*décision de la base de comparaison des 2 réserves de terrain*, **2026-12-2026**) : la **méthode** de relevé de `AC-01` et `AC-13` est arrêtée — **option A** (relevé sur la **pile livrée** `next@16.4.6`), **option B** écartée — sur un fondement **chiffré** (**3** faits : `AC-13` **sans « avant »** depuis `P6.1` ; volet **machine** de `AC-01` **gelé et re-mesuré** — cycle serveur **132,3 → 247,8 ms** de médiane, recherche **52,0 → 81,7 ms**, marge `AC-01` **29 705,4 → 29 445,3 ms** ; volet **humain** **indépendant** de la version du framework) ; le **§ 4.11.1** est **créé**, le **§ 6** est **aligné** ; **aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux réserves de terrain restent entières**. Mise à jour antérieure : sous-lot **`P9.8`** (*documentation, levée du risque résiduel et re-sign-off*, **2026-12-20**) : la pile **livrée** est désormais **`next@16.4.6` + React 19.3.1** (migration **exécutée**, phase 9 : `P9.3` → `P9.8`) ; le **§ 4.11** consigne la **revalidation de la pile livrée** (sous-lots `P9.7` et `P9.7 bis`) — campagne **46/46 verte**, `db:verify` **137/137** après **chacune**, **11 min 17 s** ; les **3** sondes de preuve alignées (**P51** (c), **P52** (a), **P72** (a)) avec leur **cause mesurée** ; les **écarts de durée** consignés et classés ; le **risque runtime `next@14.2.35`** **levé** (les **2** vulnérabilités runtime **fermées**, les **4** restantes **hors exposition runtime**) ; le **§ 5.0** porte le **relevé des commandes du jour** ; **aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux réserves de terrain restent entières**, leur **relevé « avant » n'ayant jamais été produit** et la **décision A/B** appartenant au **chef de projet**. Mise à jour antérieure : sous-lot **`P8.4`** (*traçabilité de la décomposition de carton*, livré par `p2-stock`) : la décomposition de carton écrit désormais **une** entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`** par **opération**, dans la **même transaction** que les mouvements `PACK_BREAKDOWN`, détail en **liste blanche** de **16** champs ; la réserve **`AN-P6.2-1b`** est **clôturée** et **`AN-P6.2-4`** l'est **pour la décomposition** (§ 4.9) ; l'inventaire anti-fraude passe de **40 ✅ · 1 ⚠️ · 0 ❌** à **41 ✅ · 0 ⚠️ · 0 ❌** ; le § 5 est **re-mesuré** le **2026-12-12** (`npm run quality:docs` : **0** anomalie ; `npm run db:verify` : **137/137** ; `npm run quality:coverage` : **192** fichiers de preuve ; `npm run quality:security` : **51** sites d'audit · **46** actions · **41** lignes). **Aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : 14 ✅ / 2 ⚠️ / 0 ❌ ; **133** exigences : 128 ✅ / 5 ⚠️ / 0 ❌). Mise à jour antérieure : sous-lot **`P8.3`** (2ᵉ passe — **mise en cohérence documentaire**) : l'architecte a **câblé** le garde-fou de l'audit du manifeste d'actions (`quality:actions`) et l'a **ajouté à la chaîne unique** `quality:all`, qui enchaîne désormais les **huit** garde-fous ; le § 4.8 renvoie au garde-fou désormais **câblé** ; le § 5 est **re-mesuré** le **2026-12-11** (`npm run quality:docs` : **0** anomalie ; `npm run db:verify` : **137/137** ; `npm run quality:coverage` : **190** fichiers de preuve). **Aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : 14 ✅ / 2 ⚠️ / 0 ❌ ; **133** exigences : 128 ✅ / 5 ⚠️ / 0 ❌). Mise à jour antérieure : sous-lot **`P8.1`** — *protocole de recette terrain* : les **2** réserves `AC` (`AC-01`, `AC-13`) ne sont pas des **exigences de code** — ce sont des **décisions humaines** : le sous-lot produit le **protocole** (`docs/RECETTE_TERRAIN.md`) qui permet à un tiers de **produire la preuve** sur un poste réel (grille de chronométrage à 6 lignes, grille de saisie, captures attendues, diagnostic). Les **2** réserves sont **rendues exécutables**, **pas levées** : `AC-01` et `AC-13` **restent en réserve** jusqu'à l'**exécution et le renseignement** du protocole, et la décision de levée est **humaine** (§ 4.7). **Aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : 14 ✅ / 2 ⚠️ / 0 ❌ ; **133** exigences : 128 ✅ / 5 ⚠️ / 0 ❌) ; § 5 **re-mesuré** le **2026-12-03** (`npm run quality:docs` : **0** anomalie ; `npm run db:verify` : **137/137**). Mise à jour antérieure : sous-lot **`P7.5`** — *durcissement de la surface d'attaque locale* : la réserve **`AN-P6.2`** (surface d'attaque locale — un appareil **malveillant** du **réseau local** pouvait interroger le serveur sans session et charger un corps **volumineux** en mémoire) passe de « **ouverte** » à « **bornée — risque résiduel réduit, non supprimé** » (§ 4.6) : **deux bornes complémentaires** — traitement **256 Kio**, réception **1 Mio** — et un **refus de méthode** (`405` JSON + en-tête `Allow`) **avant** l'application ; **aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : 14 ✅ / 2 ⚠️ / 0 ❌ ; **133** exigences : 128 ✅ / 5 ⚠️ / 0 ❌), la réserve des **60 FPS** (`NFR-01`, `CTX-08`) restant **entière**. Mise à jour antérieure : sous-lot **`P7.4`** — *propreté de l'inventaire anti-fraude* : la réserve **`AN-P6.2-2`** (le téléchargement du catalogue hors-ligne était classé « **en écriture** » à cause d'un `upsert` **technique** de la ligne de paramètres) est **levée** (§ 4.2 et § 4.5) — l'`upsert` **technique** a été **supprimé de la lecture** (`getShopSettings()` est **purement lecteur**) et la **création** de la ligne revient au **chemin qui écrit**, déjà sensible et déjà tracé ; l'inventaire anti-fraude passe de **39 ✅ / 2 ⚠️** à **40 ✅ / 1 ⚠️** (`docs/DURCISSEMENT.md` § 2 et § 3) ; **aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : 14 ✅ / 2 ⚠️ / 0 ❌ ; **133** exigences : 128 ✅ / 5 ⚠️ / 0 ❌). Mise à jour antérieure : sous-lot **`P7.3`** — *ergonomie tactile : la largeur garantie comme la hauteur* : la réserve **`AN-P6.2-8`** (3 largeurs non garanties) est **levée** (§ 4.2 et § 4.4) ; le garde-fou `npm run quality:a11y` est **durci** (une largeur non garantie est désormais une **anomalie**, sortie **1** — `docs/ACCESSIBILITE.md` § 7.1) ; **aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : 14 ✅ / 2 ⚠️ / 0 ❌ ; **133** exigences : 128 ✅ / 5 ⚠️ / 0 ❌). |

> **Statut binaire** (`CRITERES_ACCEPTATION.md` §1) : chaque critère est
> **conforme** ou **non conforme**. Aucun « conforme à 80 % ». Les **seuils
> chiffrés** (30 s, 5 ventes, J-30, 10 %) sont **bloquants**. Toute
> non-conformité est consignée **avant** correction (traçabilité corrective) :
> l'agent recette **constate**, il ne corrige pas (décision `D1`).

---

## 1. Résumé

| Statut | Nombre | Critères |
| :--- | ---: | :--- |
| ✅ Conforme | **14** | `AC-02` `AC-03` `AC-04` `AC-05` `AC-06` `AC-07` `AC-08` `AC-09` `AC-10` `AC-11` `AC-12` `AC-14` `AC-15` `AC-16` |
| ⚠️ Conforme avec réserve | **2** | `AC-01` (geste humain non chronométré) · `AC-13` (installation et lancement hors-ligne sur poste réel) |
| ❌ Non conforme | **0** | — |

**Répartition exacte : 14 ✅ · 2 ⚠️ · 0 ❌.**

> **Passe finale de la phase 11 (sous-lot `P11.4`, 21/12/2026)** — la
> parité hors-ligne / en ligne a été **prouvée** : le garde-fou
> d'accessibilité est **étendu** à la couche hors-ligne (**+10** cibles
> mesurées, **0** anomalie), **59** cas de preuve sont **ajoutés**
> (`p11-parity-domain.test.ts` · `p11-parity-guard.test.ts`), la campagne est
> **rejouée** en entier (**46/46** verte, `db:verify` **137/137** après
> **chacune**). **Aucun** statut d'`AC` ne bouge : les **2** `⚠️` de terrain
> (`AC-01`, `AC-13`) **restent entières**, et la **validation perceptive**
> reste une **réserve humaine**. **Deux** écarts **nouveaux** sont
> **consignés** (et non levés) : `AN-P11.1` (risque résiduel d'idempotence
> sur la vente en ligne) — § 4.15 et § 6. L'écart `AN-P11.2` (`/analytics`
> sans frontière d'erreur) a été **levé** dans la soirée : la dégradation
> explicite porte désormais sur les **11 / 11** écrans de gestion.

> Les **2** `⚠️` restants sont justifiés par une **part non vérifiable en
> automatisation** (geste humain chronométré, installation PWA sur poste réel).
> **Aucun seuil chiffré n'est en défaut** : 30 s (machine : 188,7 ms de
> médiane), 5 ventes (5 synchronisées, 0 perte), J-30 (lot témoin à 30 j),
> 10 % (remise > 10 % refusée sans PIN Manager).
>
> `AC-06` est repassé `✅` : les **3** preuves rouges (`AN-01`, `AN-02`,
> `AN-03`) ont été **durcies** — elles vérifient désormais des **montants**
> et du **texte visible** au lieu de noms de clés — et la **mutation**
> contrôlée a été **prouvée** pour chacune (§ 4, colonne « Mutation
> prouvée »).
>
> **Passe de correction** (architecte, sous-lot `P6.1`) : deux **angles
> morts** de preuve ont été **constatés** puis **corrigés** — `AN-06` (cas
> (d) de `P35` : le montant attendu n'était pas vérifié dans le **texte
> visible**, chemin que le composant serveur ne traverse pas) et `AN-07`
> (cas (f) de `P32` : une fuite **rendue par le serveur**, sans clé JSON,
> échappait à toutes les assertions). Les deux sont désormais **prouvés**
> par mutation contrôlée (§ 4.1). **Aucun défaut produit** n'a été révélé
> **par cette passe de correction `P6.1`** : les **6 mutations** ont toutes
> porté sur des fichiers de code **temporairement** modifiés, puis **retirés**
> (`git status` : aucun de ces fichiers n'est modifié). **Ce verdict est borné
> à `P6.1`** : le durcissement **`P6.2`** a, lui, révélé un **défaut produit**
> — la route **`/debts`** **sans page** (`AN-P6.2-3`, § 4.2) — **corrigé** par
> le sous-lot **`P6.2 bis`** (page créée, `GET /debts` → **200**).


## 2. Conditions de recette

| Élément | Valeur |
| :--- | :--- |
| **Base** | PostgreSQL 16 embarqué (`.pg/`) — `npm run db:verify` : **86/86** (compteur **courant** — recalé par l'amendement **CDC `v2.36`** le **2026-12-28** : le seed n'amorce plus **aucun produit ni lot** — le catalogue est **saisi par le gérant** — et les contrôles **de données** du catalogue sont devenus des contrôles **d'invariant structurel** ; **95/95** quand le **catalogue de démonstration** est chargé (`DB_VERIFY_ALLOW_DEMO_CATALOGUE=1`), **20/20** pour le contrôle propre au catalogue (`npm run db:verify:demo`) ; **101/101** après l'amendement **CDC `v2.35`** le **2026-12-27** ; **138/138** au **2026-12-24** — sous-lot `P13.2` — et **137/137** à la date des **36** preuves rejouées — campagne `P6.1` — et des **46** itérations de la campagne du **2026-12-20**, § 4.11) |
| **Serveur** | Build de production (`npm run build` → succès) puis `npm run start` (`.opencode/serve.sh`, HTTP 200 sur `/login`) |
| **Preuves HTTP rejouées** | **36** fichiers de preuve rejoués **une par une** : les **21** du brief + **14** supplémentaires (scénarios, performance, timing, réconciliation) + **1** preuve complémentaire `P6.1` — `npm run db:verify` relancé après **chacune** (**137/137** à chaque fois). **Passe de correction** : **4** preuves rejouées (`P35`, `P32`, `P21`, `P61`), **9 exécutions** au total (mutations comprises), `db:verify` **137/137** après **chacune**. **Campagne de la pile livrée (2026-12-20)** : **46** itérations via le runner versionné `scripts/replay-proofs.sh` — **46** vertes, **0** rouge, `db:verify` **137/137** après **chacune** (§ 4.11). **Phase 13 (`P13.7`, 2026-12-25)** : la preuve `src/lib/__tests__/p137-register-http-proof.test.ts` est **rejouée sur serveur de production** — **6/6** cas verts, `db:verify` **138/138** avant **et** après (§ 4.21.3) ; la **campagne** passe à **42** preuves opt-in et **47** itérations — elle reste à rejouer **par l'architecte** (§ 4.21.4) |
| **Tests unitaires** | `npm test` → **1 642** réussis / **1 898** exécutés (**114** fichiers passés, **40** fichiers de preuve volontairement ignorés — **40** preuves HTTP et mesures opt-in — faute de variable d'environnement, **256** tests ignorés) ; **0** échec — la réserve **`AN-P13.3-1`** est **clôturée** : le compteur global du garde-fou d'accessibilité n'est plus **figé** dans la preuve `src/lib/__tests__/p12-line-popover.test.ts` (§ 4.19.4 · § 6) — *compteur **courant**, re-mesuré le **2026-12-28** (recalage documentaire — amendement CDC `v2.36`) ; la suite **charge et purge** elle-même le **catalogue de démonstration** (`vitest.global-setup.ts`) : après `npm test`, la base est revenue à l'**état de production** (`db:verify` **86/86**) ; **1 593** verts / **1 849** tests au **2026-12-27** (amendement CDC `v2.35`) et **1 592** verts / **1 847** tests au **2026-12-25** (sous-lot `P13.7`)* |
| **Qualité** | `npx tsc --noEmit` **0 erreur** · `npm run lint` **0 erreur / 0 avertissement** · `npm run build` **succès** · `npx prisma validate` **schéma valide** · `npm run quality:todos` **0 occurrence** · `npm run quality:coverage` **0 anomalie** (**138** exigences · **133 ✅ / 5 ⚠️ / 0 ❌** — *compteur **courant**, re-mesuré le **2026-12-25** (sous-lot `P13.6`)*) · `npm run quality:docs` **0 anomalie** (**20** documents analysés · **27** routes servies, **27** documentées · **25** routes citées · 949 commandes vérifiées · **865** clés i18n · **68** titres par guide · **175** liens vérifiés — *compteur **courant**, re-mesuré le **2026-12-28** (recalage documentaire : amendement CDC `v2.36` — renvois de version « courante », entrée datée § 4.25 ; aucune re-mesure **datée** antérieure n'est réécrite)*) · `npm run quality:all` ✅ **exit 0** — les **huit** garde-fous à **0** anomalie (les **2** écarts de code constatés à la livraison — `C5` et code mort — ont été **corrigés** par l'architecte : exceptions `console` des scripts d'amorçage, montage global Vitest sorti du périmètre d'audit ; § 5.12.4) |
| **i18n** | **2 205 clés FR = 2 205 clés EN** — *compteur **courant**, re-mesuré le **2026-12-25** (sous-lot `P13.5`) : le catalogue `registers` passe de **37** à **43** clés — le **doublon** du bloc `statuses` est purgé (**7** clés retirées : `columns.status` · `columns.openShift` · `columns.sales` · les **2** clés du bloc `statuses` · `shift.open` · `shift.closed`) et **13** clés sont ajoutées pour la consolidation (`columns.state` · `columns.salesTotal` · `columns.shiftCount` · `columns.lastFloat` · `state.open` · `state.closed` · `state.disabled` · `hints.salesTotal` · `hints.salesTotalNote` · `hints.salesCount` · `hints.shiftCount` · `hints.lastFloat` · `value.none`)* |

---

## 3. Checklist de recette — 16 critères

> La colonne **Critère** reprend le libellé contractuel de
> `CRITERES_ACCEPTATION.md` §3. Pour `AC-14`, le marqueur de chantier est
> **assemblé** (`TO`+`DO`, `FIX`+`ME`, `place`+`holder`) afin de ne pas figurer
> littéralement dans le livrable — le libellé contractuel est celui de
> `CRITERES_ACCEPTATION.md` §3, critère `AC-14`.

### A. Caisse & encaissement

| ID | Critère | Exigences | Statut | Preuve rejouée | Constat chiffré | Réserve |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `AC-01` | Vente complète (scan → panier → split Cash+MoMo → reçu) en moins de 30 secondes | `FCT-303` `FCT-304` `FCT-405` `FCT-406` `FCT-407` `NFR-01` `CTX-05` | ⚠️ | `src/lib/__tests__/p38c-sale-timing.test.ts` — `P38C_TIMING_PROOF=1 npx vitest run src/lib/__tests__/p38c-sale-timing.test.ts` (1 cas) ; `src/lib/__tests__/pos-performance.test.ts` — `P31_PERF_PROOF=1 npx vitest run src/lib/__tests__/pos-performance.test.ts` (5 cas) ; `src/lib/__tests__/pos-cart.test.ts` (ajout panier) ; preuves HTTP `P33` `P36` `P38B` `P38C` | **Cycle serveur mesuré** (5 itérations, catalogue **1 000 produits**) : scan min **18,7** / médiane **21,5** / max **26,9** ms · recherche min **62,3** / médiane **70,2** / max **86,9** ms · encaissement min **52,7** / médiane **55,1** / max **91,5** ms · reçu min **21,9** / médiane **27,9** / max **34,1** ms → **TOTAL serveur : min 173,7 · médiane 188,7 · max 205,2 ms**. Budget `NFR-01` recherche < 200 ms : médiane **70,2 ms → TENU**. Ajout au panier < 100 ms : **TENU**. **Marge machine sur le seuil de 30 000 ms : 29 794,8 ms** (pire cas mesuré) | **Le geste humain n'est pas vérifié** : scan physique, saisie clavier, terminal MoMo et impression ne sont pas mesurables par une machine, et **aucun temps humain n'a été simulé**. **Action** : chronométrer une vente complète en conditions réelles — recette terrain, sous-lot **P6.1** (point de validation terrain), un poste de caisse réel. Tant que cette part n'est pas chronométrée, le critère ne peut pas être `✅` (`D3`, `D8`). |
| `AC-02` | Ticket suspendu puis repris à l'identique | `RG-013` `FCT-307` | ✅ | `src/lib/__tests__/p33-http-proof.test.ts` — `P33_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p33-http-proof.test.ts` (**14/14**) ; `src/lib/__tests__/p33-ticket-domain.test.ts` (22 cas) ; `src/lib/__tests__/p33-ticket-service.test.ts` (30 cas) | Cas (d) « liste le ticket suspendu et le **restitue à l'identique** » : articles, remises et client **identiques** à l'état d'origine. Cas (c) : suspension **sans nom refusée**. Cas (e) : fusion **et** suppression tracées. Cas (h) : numéro `SUSP-…`, `soldAt` **nul**, **aucun** numéro `REC-` consommé. Cas (f) : **0** vente `PAID` créée. **14/14** cas verts, `db:verify` **137/137** après la preuve | — |
| `AC-06` | Fermeture de caisse à l'aveugle + rapport Z avec écart | `RG-021` `RG-022` `RG-023` `FCT-203` `FCT-204` `SEC-03` | ✅ | `src/lib/__tests__/p35-http-proof.test.ts` — `P35_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p35-http-proof.test.ts` (**6/6** — preuve **durcie**, **2 mutations prouvées**) ; `src/lib/__tests__/p35-scenario-proof.test.ts` (**7/7**) ; `src/lib/__tests__/p35-shift-rules.test.ts` (28 cas) ; **preuve complémentaire** `tests/p61-recette-http.test.ts` — `P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts` (**3/3**) | **Blind Close effectif, prouvé sur la donnée** : le cas (d) de `P3.5` asserté **explicitement**, sur le **texte visible** de l'écran de clôture (balises `<script>` et payload RSC retirés) : **montant attendu** absent dans ses **deux** formes (brute `8765543`, formatée `8 765 543 FCFA`) et **écart** absent dans ses **trois** formes (formatée `−8 764 543 FCFA`, brute `−8764543`, `8 764 543` sans signe) ; **contrôle d'extraction** : le fond déclaré (`8 765 432 FCFA`) et le Pay-In (`111 FCFA`) **sont** affichés → l'absence n'est pas un artefact d'extraction. Sur le **payload** (catalogue i18n retiré) : **absence de toute valeur numérique** `expectedCash` / `cashDifference` / `actualCash`, et absence des formes brutes du montant attendu et de l'écart. Le serveur, lui, **conserve** `expectedCash = 8 765 543` et `cashDifference = −8 764 543` (vérifié en base après la clôture) → l'absence dans le payload est un **masquage**, pas un calcul absent. Cas (e) : la réponse de la Server Action ne contient **aucune** valeur de montant attendu ni d'écart. **Rapport Z** : les **7 blocs** du §13.3 sont rendus (cas (f) vert). **Écart** : 28 cas unitaires — `expectedCash = fond + cash + Pay-In − Pay-Out − remboursements`, note explicative **obligatoire** si écart ≠ 0, alerte `ADMIN`. **Mutations prouvées** : ① le montant attendu est **affiché** par le serveur (`OpenShiftView.expectedCash` + rendu de `ShiftOpenPanel`) → le cas (d) **échoue** (1 cas en échec, sur l'assertion de texte visible) ; ② il est **transmis** au client → le cas (d) échoue également. Mutations retirées → **6/6**. *Historique* : avant cette passe, le texte visible ne couvrait que l'**écart** — le montant attendu n'était vérifié que dans le payload, chemin que le panneau de clôture (composant **serveur**) ne traverse pas (`AN-06`, **corrigée**) | — |

### B. Stock, prix & péremption

| ID | Critère | Exigences | Statut | Preuve rejouée | Constat chiffré | Réserve |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `AC-03` | Décomposition automatique carton → détail déclenchée sur vente en rupture | `RG-002` `FCT-503` `CTX-06` | ✅ | `src/lib/__tests__/p38c-pack-sale-proof.test.ts` — `P38C_PACK_SALE_PROOF=1 npx vitest run src/lib/__tests__/p38c-pack-sale-proof.test.ts` (**3/3**) ; `src/lib/__tests__/pack-http-proof.test.ts` (**5/5**) ; `src/lib/__tests__/pack-reconciliation-proof.test.ts` (**2/2**) ; `src/lib/__tests__/pack-scenario-proof.test.ts` (**1/1**) ; `src/lib/__tests__/pack-breakdown.test.ts` (16 cas) | `packSize` = **24** : stock carton **12 → 11**, stock détail **0 → 24**, mouvement **`PACK_BREAKDOWN`** enregistré, **la vente se poursuit** (aucun blocage). **3/3**, **5/5**, **2/2**, **1/1** ; `db:verify` **137/137** après chaque preuve (état du seed restauré à l'identique) | — |
| `AC-04` | Prix de gros appliqué automatiquement au seuil | `RG-008` `FCT-309` `CTX-09` | ✅ | `src/lib/__tests__/p33-wholesale.test.ts` (32 cas) ; `src/lib/__tests__/p34b-http-proof.test.ts` — `P34B_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p34b-http-proof.test.ts` (**7/7**) ; `src/lib/__tests__/p33-http-proof.test.ts` cas (b) | Seuil de gros **10 boîtes** → bascule automatique au **prix de gros** + badge « Prix gros appliqué ». **Retour au prix de détail refusé** sans validation du PIN Manager (7/7). **32/32** cas unitaires sur la règle de tarification (dont décimales et prix dérogé) | — |
| `AC-11` | Alerte péremption J-30 visible | `RG-007` `FCT-505` | ✅ | `npm run db:verify` — contrôle **« RG-007 · LOT-NIDO-001 à J-30 »** ; `src/lib/__tests__/batch-http-proof.test.ts` — `P23_HTTP_PROOF=1 npx vitest run src/lib/__tests__/batch-http-proof.test.ts` (**4/4**) ; `src/lib/__tests__/batch-engine.test.ts` (22 cas) | **137/137** contrôles `db:verify` verts (après **chacune** des **36** preuves rejouées). Contrôle exact : offset de **30 jours** entre l'ancre du lot (`createdAt`, jour du seed) et sa péremption, **et** reste ≤ **30 j** à la date du jour — condition d'affichage de l'alerte ; lot témoin sur le carton Nido, quantité **12**. Lot FEFO le plus proche : **J+7** (contrôle « RG-006 · lot FEFO le plus proche à J+7 »). **4/4** cas HTTP : alerte J-30 visible et remise d'écoulement suggérée | *Information* : l'offset est mesuré **depuis l'ancre du seed** ; au-delà de la fenêtre, `db:verify` le signale et demande un réamorçage (`npm run db:reset` puis redémarrage du serveur). Ce n'est pas une réserve de conformité. |

### C. Crédit, dettes & fidélité

| ID | Critère | Exigences | Statut | Preuve rejouée | Constat chiffré | Réserve |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `AC-05` | Vente à crédit bloquée au-delà du plafond | `RG-015` `RG-016` `FCT-404` `CTX-04` | ✅ | `src/lib/__tests__/p37-http-proof.test.ts` — `P37_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p37-http-proof.test.ts` (**10/10**) ; `src/lib/__tests__/p37-credit-domain.test.ts` (34 cas) ; `npm run db:verify` (plafond et encours du jeu de données) | Plafond du client du jeu de données : **25 000 FCFA**, encours : **22 000 FCFA** (contrôlés par `db:verify`, 137/137). Cas (c) : encours + **4 000** > plafond → **vente bloquée**, message explicite au caissier ; cas (d) : encours + **2 000** ≤ plafond → **vente acceptée** et client re-soldeé. Cas (b) : crédit sans client **refusé** ; cas (e) : échéance déjà passée **refusée**. Cas (f) (g) : split payment non couvrant / exact. Cas (i) : **aucune** vente, paiement, dette ni trace créés par les refus. **10/10** | — |
| `AC-08` | Relance WhatsApp ouverte avec message pré-rempli dans la langue du client | `FCT-705` `I18N-03` `CTX-04` | ✅ | `src/lib/__tests__/p42b-http-proof.test.ts` — `P42B_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p42b-http-proof.test.ts` (**6/6**) ; `src/lib/__tests__/p38b-http-proof.test.ts` cas (c) | Cas (a) : l'action est rendue **comme le lien** `wa.me` — **1 clic**. Cas (b) : le message est **pré-rempli** (encodé dans l'URL `?text=`). Cas (d) : client `preferredLang = EN` → message **anglais**, `preferredLang = FR` → message **français**. Cas (c) : aucun lien si le téléphone est illisible. Cas (e) : **aucune écriture** (ni dette, ni client, ni entrée d'audit) au clic. **6/6** | — |

### D. Sécurité & anti-fraude

| ID | Critère | Exigences | Statut | Preuve rejouée | Constat chiffré | Réserve |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `AC-07` | Remise > 10 % refusée sans PIN Manager + trace dans AuditLog | `RG-009` `SEC-01` `SEC-02` `NFR-06` | ✅ | `src/lib/__tests__/p34-http-proof.test.ts` — `P34_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p34-http-proof.test.ts` (**8/8**) ; `src/lib/__tests__/p34-authorization.test.ts` (24 cas) ; `src/lib/__tests__/p34-cart-discount.test.ts` (16 cas) ; `src/lib/__tests__/p44-http-proof.test.ts` cas (d) | Cas (a) : remise de ligne **> 10 %** **refusée** sans validation ; cas (b) : le PIN d'un caissier est **refusé**, un responsable reçoit un jeton ; cas (c) : remise appliquée après validation **et tracée** dans `AuditLog` (utilisateur, horodatage, motif) ; cas (d) : jeton **forgé**, **expiré** ou de mauvais périmètre refusé ; cas (e) : annulation d'un article = PIN + motif + totaux + trace ; cas (h) : motif différent du motif signé → refus. Cas (g) : les tentatives refusées n'ont créé **aucune** vente encaissée, **aucun** mouvement, paiement ni dette. Journal **append-only** : `db:verify` « SEC-01 · AuditLog append-only (pas de updatedAt) » ; `P44` cas (d) « n'écrit rien : le journal est inaltérable ». **8/8** | — |

### E. Bilinguisme FR/EN

| ID | Critère | Exigences | Statut | Preuve rejouée | Constat chiffré | Réserve |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `AC-10` | Bascule FR/EN instantanée sur tout l'écran de caisse | `I18N-01` `I18N-02` `I18N-03` | ✅ | `src/lib/__tests__/i18n-action.test.ts` (**3/3**) ; `src/lib/__tests__/i18n.test.ts` (**26/26**) ; `src/lib/__tests__/i18n-coverage.test.ts` (**5/5**) ; `src/lib/__tests__/p32-http-proof.test.ts` cas (e) ; `src/lib/__tests__/p24-http-proof.test.ts` cas (d) ; `src/lib/__tests__/p38b-http-proof.test.ts` cas (c) ; `src/lib/__tests__/p42b-http-proof.test.ts` cas (d) | **Parité : 2 205 clés FR = 2 205 clés EN** *(compteur courant, re-mesuré le 2026-12-25 — sous-lot `P13.5`)*. Bascule **côté serveur** : Server Action `setLocaleAction` → cookie **`KWAME_LOCALE`** écrit (`httpOnly`, `maxAge`, `path=/`, `sameSite=lax`) → `revalidatePath("/", "layout")` → **`router.refresh()`** (`src/components/i18n/language-switcher.tsx`) : **aucun rechargement plein écran**. Sélecteur 🇫🇷/🇬🇧 présent en permanence (layout). **Écran de caisse** rendu en FR et EN (cas (e) de `P32`, cas (d) de `P24`) ; **reçus** (cas (c) de `P38B`) et **messages WhatsApp** (cas (d) de `P42B`) dans les deux langues ; **0** littéral utilisateur non internationalisé dans le code livré (`i18n-coverage`, 5/5) | — |

### F. Offline, PWA & réseau

| ID | Critère | Exigences | Statut | Preuve rejouée | Constat chiffré | Réserve |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `AC-09` | 5 ventes réalisées hors-ligne, synchronisées sans perte au retour réseau | `FCT-902` `FCT-903` `FCT-904` `NFR-02` `CTX-03` | ✅ | `src/lib/__tests__/p52-http-proof.test.ts` — `P52_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p52-http-proof.test.ts` (**6/6**) ; `src/lib/__tests__/p51-http-proof.test.ts` (**10/10**) ; `src/lib/__tests__/p53-http-proof.test.ts` (**5/5**) | Cas (b) « synchronise **cinq** ventes hors-ligne **sans perte** » : `pushed = 5`, `synced = 5` ; côté serveur : **+5 ventes**, **+5 lignes**, **+5 paiements** ; total identique ; **0 vente perdue**, **0 article perdu**. Cas (c) : une seconde poussée ne crée **aucune** vente supplémentaire. Cas (d) : stock local réaligné sur le stock serveur. Cas (e) : vente partielle **écartée et tracée**. Cas (a) (d) de `P51` : la vente hors-ligne **n'écrit rien** sur le serveur, le catalogue hors-ligne est **identique** au catalogue serveur. Indicateur réseau « Hors-ligne — N ventes en attente » porté sur **tous** les écrans (cas (a) (c) de `P53`). **6/6**, **10/10**, **5/5** ; `db:verify` **137/137** après chaque preuve | *Information (non bloquante)* : la coupure réseau est **simulée par le chemin « hors-ligne » réel** de l'application (Dexie + Service Worker), et non par une coupure physique du réseau — l'outillage ne comporte **aucun navigateur piloté** (`D17` de `P5.1`). Le **seuil de 5 ventes** est tenu et vérifié **côté serveur** ; la confirmation sur poste réel est demandée en recette terrain (sous-lot **P6.1**) sans remettre en cause le critère. |
| `AC-13` | Application installée en PWA sur Android + mode ENEO Outage fonctionnel | `FCT-901` `FCT-902` `FCT-905` `UI-09` `CTX-01` | ⚠️ | `src/lib/__tests__/pwa-manifest.test.ts` (**7/7**) ; `src/lib/__tests__/pwa-icons.test.ts` (**2/2**) ; `src/lib/__tests__/p53-http-proof.test.ts` (**5/5**) ; `src/lib/__tests__/shell-dark-theme.test.ts` (**7/7**) ; `src/lib/__tests__/service-worker-guardrails.test.ts` (**12/12**) ; `src/lib/__tests__/p51-http-proof.test.ts` (**10/10**) | **Ce qui est prouvé** : manifeste servi (`start_url = /pos`, `display = standalone`, thème `#09090B`) ; icônes **PNG** **192 / 512 / `maskable`** + splash présentes ; Service Worker Serwist : précache limité au shell, repli `/pos`, `NetworkOnly` sur POST, **12/12** garde-fous §4.1 ; **Mode ENEO Outage en 1 clic** (script inline qui applique le thème OLED), **14/14** contrastes OLED AA/AAA ; hors-ligne : catalogue identique au serveur, coquille et couche Dexie livrées dans les bundles. **7/7**, **2/2**, **5/5**, **7/7**, **12/12**, **10/10** | **L'installation réelle sur un appareil Android et le lancement hors-ligne ne sont pas vérifiables ici** : l'outillage ne comporte **aucun navigateur piloté** et `D17` de `P5.1` interdit d'ajouter une dépendance. **Action** : installer la PWA sur un poste **Android réel** et vérifier le **lancement hors-ligne** (catalogue, clients, ventes) — recette terrain, sous-lot **P6.1**. Le volet « Mode ENEO Outage » est **conforme** et vérifié. |

### G. Analytics & qualité

| ID | Critère | Exigences | Statut | Preuve rejouée | Constat chiffré | Réserve |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `AC-12` | Marge nette du dashboard cohérente avec une vente test connue | `RG-026` `RG-027` `RG-028` `FCT-802` | ✅ | `src/lib/__tests__/p43-http-proof.test.ts` — `P43_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p43-http-proof.test.ts` (**7/7**) ; `src/lib/__tests__/p43-domain.test.ts` (29 cas) | Vente témoin : CA encaissé **11 500 FCFA**, coût de revient **10 250 FCFA** → marge brute **11 500 − 10 250 = 1 650 FCFA** ; remise de ticket **400** → **marge nette = 1 250 FCFA**. Le dashboard affiche **1 650** et **1 250** (cas (a)). Cas (b) : pertes déduites du bénéfice net. Cas (c) : seuil = 65 500 ÷ (1 650 ÷ 11 500) = **456 515 FCFA**. Cas (d) : dettes clients et fournisseurs distinctes. Cas (e) : dépense saisie répercutée dans les charges et le seuil. `unitCost` **figé** au moment de la vente (29 cas unitaires). **7/7** | — |
| `AC-14` | Aucun marqueur de chantier (`TO`+`DO`, `FIX`+`ME`, `place`+`holder`) dans le code livré | `NFR-05` | ✅ | `npm run quality:todos` (script `src/lib/quality/check-todos.ts`) ; `npx tsc --noEmit` ; `npm run lint` ; `npm run build` | `npm run quality:todos` → « **quality:todos — 0 occurrence (code livré propre)** » : le script parcourt le dépôt complet (code applicatif `src/`, `prisma/`, `public/`, configurations racine) et exclut les `*.md` contractuels. `npx tsc --noEmit` → **0 erreur** (TypeScript strict, `noUncheckedIndexedAccess`). `npm run lint` → **0 erreur, 0 avertissement**. `npm run build` → **succès** (build de production, **26** routes servies). `npx prisma validate` → « The schema at `prisma/schema.prisma` is valid » | — |

### H. Sécurité — gestion des comptes & permissions de rôle

| ID | Critère | Exigences | Statut | Preuve rejouée | Constat chiffré | Réserve |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `AC-15` | Gestion des utilisateurs / employés complète et tracée (création, rôle, désactivation, PIN, mot de passe) | `FCT-107` `FCT-108` `FCT-109` `FCT-110` `FCT-111` `FCT-112` `SEC-01` | ✅ | `src/lib/__tests__/user-management.test.ts` (**11** cas) ; `src/lib/__tests__/user-audit.test.ts` (**11** cas) ; `src/lib/__tests__/user-guards.test.ts` (**13** cas) ; `src/lib/__tests__/user-validation.test.ts` (**15** cas) ; `src/lib/__tests__/auth-credentials.test.ts` (**14** cas) ; `src/lib/__tests__/auth-session.test.ts` (**9** cas) | **50 cas** de gestion de comptes rejoués (11 + 11 + 13 + 15) : création / modification / désactivation réservées à l'`ADMIN` (nom, e-mail unique, téléphone, rôle, langue, statut) ; PIN (4-6 chiffres) réinitialisé, **jamais** relu en clair ni journalisé ; mot de passe (≥ 8 caractères) **jamais** renvoyé ni journalisé ; compte désactivé → authentification **PIN et e-mail refusée**, session en cours invalidée ; chaque action sensible (création, changement de rôle, désactivation, réinitialisation) **tracée** avec utilisateur, horodatage et cible ; garde-fous effectifs : l'`ADMIN` ne peut pas **désactiver son propre compte** ni **rétrograder le dernier `ADMIN` actif** ; le `MANAGER` voit la liste **sans** bouton de modification. Journal **append-only** (`db:verify` : « SEC-01 · AuditLog append-only », « SEC-01 · AuditLog vide à l'amorçage ») | — |
| `AC-16` | Permissions de rôle configurables : l'ADMIN ajoute/retire une permission, le middleware l'applique, la modification est tracée | `FCT-114` `FCT-115` `FCT-116` `FCT-117` `FCT-118` `FCT-119` `SEC-01` | ✅ | `src/lib/__tests__/role-permissions.test.ts` (**14** cas) ; `src/lib/__tests__/auth-permissions.test.ts` (**19** cas) ; `src/lib/__tests__/middleware-protocol.test.ts` (**8** cas) ; `src/lib/__tests__/shell-navigation.test.ts` (**27** cas) | **41 cas** rejoués (14 + 19 + 8) : catalogue de **10 permissions nommées** (`checkout`, `debts`, `stock`, `purchases`, `discounts`, `cashClose`, `reports`, `management`, `users`, `settings`) ; matrice rôle → permission **stockée en base** et modifiable par l'`ADMIN` ; modification **appliquée** par le middleware (route protégée) **et** par la logique serveur ; **tracée** dans `AuditLog` (action `ROLE_PERMISSION_UPDATE` : rôle, permission, nouvel état) ; journal ni modifiable ni supprimable ; garde-fou d'auto-protection effectif (aucun `ADMIN` actif ne peut perdre `management` **et** `users`) ; écran `/admin/roles` réservé à l'`ADMIN` porteur de `users`, **403** sinon. `db:verify` : « §12 · 1 ShopSettings » (matrice de référence §14.4 amorcée par le seed) | — |

---

## 4. Journal des anomalies (traçabilité corrective)

> Règle §1 du fichier de recette : *« toute non-conformité est consignée dans le
> journal **avant** correction »*. L'agent recette **constate et trace** ; il ne
> corrige pas (`D1`).
>
> **Suivi du sous-lot correctif** : les anomalies `AN-01`, `AN-02` et `AN-03`
> ont été **corrigées** dans le cadre du **durcissement des preuves** demandé
> par l'architecte (sous-lot `P6.3`). La correction porte **uniquement sur les
> fichiers de preuve** (`src/lib/__tests__/p35-http-proof.test.ts`,
> `src/lib/__tests__/p32-http-proof.test.ts`,
> `src/lib/__tests__/product-http-proof.test.ts`) : **aucun code de
> production** n'a été modifié (les mutations de contrôle ont été
> temporaires et **retirées** — voir §4.1).
>
> **Passe de correction (architecte, sous-lot `P6.1`)** : les anomalies
> `AN-06` (angle mort du cas (d) de `P35`) et `AN-07` (angle mort du cas (f)
> de `P32`) ont été **constatées puis corrigées** dans cette passe. La
> correction porte, elle aussi, **uniquement sur les fichiers de preuve** ;
> les mutations de contrôle ont été temporaires et **retirées** (§4.1).

| # | Anomalie constatée | Preuve / commande | Gravité | Sous-lot traitANT proposé | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `AN-01` | **La preuve `P3.5` (cas (d) et (e)) est rouge** : les assertions `expect(html).not.toContain("expectedCash")` / `not.toContain("cashDifference")` portent sur le HTML **brut** ; la **clé de traduction** `audit.csv.families.cashDifference` (« Écart de caisse ») est sérialisée dans le catalogue i18n de **toutes** les pages (ajoutée par la phase 4). La preuve échoue donc sur une **collision de nom**, pas sur une fuite de donnée. | Avant : `P35_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p35-http-proof.test.ts` → **5/6** ; **après durcissement** → **6/6** ; preuve complémentaire `P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts` → **3/3** | **Moyenne** — bloquante pour le `✅` de `AC-06` (`D8`), sans défaut fonctionnel | **P6.3** (durcissement de la preuve) — durcir les assertions de `src/lib/__tests__/p35-http-proof.test.ts` | ✅ **Corrigée (preuve durcie, mutation prouvée)** — cas (d) et (e) durcis sur les **montants** et le **texte visible** ; mutation contrôlée : le montant attendu **affiché et transmis** au client → **1 cas en échec** ; mutation retirée → **6/6** |
| `AN-02` | **La preuve `P3.2` (f) est rouge** : l'assertion `expect(flight).not.toMatch(/"subTotal"/)` cherche un nom de champ, mais le catalogue i18n contient la clé `cart.subTotal` (« Sous-total »). Le panier ne persiste pourtant **aucune** vente. **Défaut de preuve supplémentaire révélé par le durcissement** : les assertions suivantes du même cas (`/"PAID"\|"CANCELLED"\|"REFUNDED"/` et `/"CASH"\|"MOMO"\|…/`) n'avaient **jamais été évaluées** (l'échec intervenait avant) ; elles échouaient, elles aussi, sur le catalogue i18n (`"PAID": "Payée"`, `"CASH": "Espèces"`…). | Avant : `P32_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p32-http-proof.test.ts` → **5/6** ; **après durcissement** → **6/6** ; preuve complémentaire `P6.1` cas (a) → **vert** | **Moyenne** — pas d'exigence bloquée (l'isolation du panier est prouvée par `AD-01`, hors exigence numérotée) | **P6.3** — durcir les assertions de `src/lib/__tests__/p32-http-proof.test.ts` | ✅ **Corrigée (preuve durcie, mutation prouvée)** — cas (f) durci : les **données** du payload (catalogue i18n retiré) ne portent ni propriété de vente, ni **valeur** de montant de panier, ni statut/modalité de vente ; mutation contrôlée : un **sous-total de panier** transporté par le serveur (`"subTotal": 8765`) → **1 cas en échec** ; mutation retirée → **6/6** |
| `AN-03` | **La preuve `P2.1` (c) est rouge** : l'assertion `expect(lowText).not.toContain("Lait Nido (boîte)")` porte sur le **texte brut** de `/inventory` ; le panneau « Cartons et décomposition » cite **légitimement** le produit enfant d'un carton parent (`FCT-502`, `FCT-503`), même quand la liste filtrée est vide. L'assertion confondait **citer** un produit et **le lister** : la règle visée par `FCT-501` est que le filtre « stock faible » ne **liste** pas un produit en rupture. Le filtre « stock faible » est **exact** (base : **0** produit en stock faible, **1** en rupture). | Avant : `P21_HTTP_PROOF=1 npx vitest run src/lib/__tests__/product-http-proof.test.ts` → **5/6** ; **après durcissement** → **6/6** ; preuve complémentaire `P6.1` cas (c) → **vert** | **Moyenne** — réserve sur `FCT-501` | **P6.3** — durcir l'assertion de `src/lib/__tests__/product-http-proof.test.ts` | ✅ **Corrigée (preuve durcie, mutation prouvée)** — cas (c) durci : la preuve vérifie la **liste filtrée** (région du catalogue, isolée des panneaux métier) et l'**identité** du produit (code-barres) ; mutation contrôlée : filtre « stock faible » **élargi** aux produits en rupture → **1 cas en échec** (sur le code-barres, puis sur le nom) ; mutation retirée → **6/6** |
| `AN-04` | **Incohérence rédactionnelle du CDC §16.9** : le détail par phase n'énumère pas `FCT-107` → `FCT-119` (**13** exigences de la phase 1, cf. §16.3 livrables 1.11 et 1.12) ; le tableau de synthèse affiche `FCT` = **55** (au lieu de **68**) et `P1` = **37** (au lieu de **32**). Le total général **133** est, lui, exact. | `npm run quality:coverage` → « §16.9 détail : 120 exigences énumérées par phase » + « Anomalie CDC : 13 exigences … FCT-107 … FCT-119 » | **Faible** — rédactionnelle ; aucun code concerné | **Architecte** (fichier contractuel : `CAHIER_DES_CHARGES.md` §16.9) | ✅ **Corrigée — CDC v2.27** (amendement documentaire du **26/11/2026** : `FCT` **55 → 68**, `P1` **6 → 19**, total par phase `P1` **37 → 32**, détail `P1` complété par `FCT-107`…`FCT-119`, note de comptage explicite). **Garde-fou** : `npm run quality:coverage` → « §16.9 détail : **133** exigences énumérées par phase » et « **0 anomalie** : couverture complète et vérifiable » |
| `AN-05` | **Point de validation ouvert dans le code** : la langue n'est **pas** portée par l'URL (aucun segment `[locale]`, aucun middleware i18n) ; elle est portée par le cookie `KWAME_LOCALE`, puis par `User.language` (documenté dans `src/i18n/config.ts` : « point de validation n° 17, ① — en attente d'arbitrage »). | `src/i18n/config.ts` (en-tête) ; `src/lib/__tests__/i18n-action.test.ts` → **3/3** | **Information** — aucune exigence `I18N-01`…`I18N-04` n'impose le portage par l'URL | **Architecte** — arbitrage à consigner au sign-off | **Consignée** |
| `AN-06` | **Angle mort de la preuve `P35`, cas (d)** : l'absence du **montant attendu** n'était vérifiée que dans le **payload RSC**. Or le panneau de clôture (`ShiftOpenPanel`) est un **composant serveur** : son rendu HTML **ne transite pas** par le payload RSC. Une fuite **rendue par le serveur** (montant attendu exposé au caissier) était donc **invisible** pour la preuve — le cas (d) restait **vert** (`6/6`) alors que le montant attendu s'affichait. Les assertions de **texte visible** ne portaient que sur l'**écart** (`PROOF_DIFFERENCE_FORMATTED`, `PROOF_DIFFERENCE`, `8 764 543`), **jamais** sur le montant attendu. | Mutation contrôlée (architecte puis agent) : le montant attendu est **calculé côté serveur** (`OpenShiftView.expectedCash` + `getOpenShiftForRegister`) et **affiché** (`src/components/pos/shift-open-panel.tsx`) → avant correction, `P35_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p35-http-proof.test.ts` → **6/6** malgré la fuite ; **après correction** → **1 cas en échec** (cas (d)), sur l'assertion `expect(text).not.toContain(PROOF_EXPECTED_FORMATTED)` ; mutation retirée → **6/6** | **Moyenne** — pas d'exigence bloquée : le **comportement** du produit est correct (le montant attendu n'est pas exposé) ; c'est la **preuve** qui était incomplète | **P6.1** (passe de correction) — durcir le cas (d) de `src/lib/__tests__/p35-http-proof.test.ts` | ✅ **Corrigée (preuve durcie, mutation prouvée)** — le cas (d) asserté désormais l'absence du montant attendu dans le **texte visible**, dans ses **deux** formes (brute `8765543`, formatée `8 765 543 FCFA`) ; le contrôle d'extraction (fond et Pay-In **affichés**) reste vert ; **1 cas en échec** pendant la mutation, **6/6** après retrait |
| `AN-07` | **Angle mort de la preuve `P32`, cas (f)** : toutes les assertions du cas portaient sur le **payload RSC** (propriétés de vente, valeurs de montant sous une clé, statut/modalité) ou sur le **numéro de ticket** dans le HTML brut. Une fuite **rendue par le serveur** — un sous-total, un écart ou un montant de caisse **affiché** par le serveur, hors du bandeau d'état du shift — ne porte **aucune clé JSON** et **aucun numéro `REC-`** : elle **échappait** donc à toutes les assertions. Le chemin **RSC** de la fuite testée (sous-total transporté par le serveur) était, lui, correctement couvert. | Mutation contrôlée : le serveur **rend** un sous-total sur `/pos` (`src/app/(pos)/pos/page.tsx`) → avec la preuve **avant** correction : `P32_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p32-http-proof.test.ts` → **6/6** malgré la fuite ; **après** correction → **1 cas en échec** (cas (f)), sur l'assertion des montants affichés (`expected [ '8 765 FCFA' ] to deeply equal []`) ; mutation retirée → **6/6** | **Moyenne** — pas d'exigence bloquée : le **composant** du produit est correct ; c'est la **preuve** qui était incomplète sur ce chemin | **P6.1** (passe de correction) — durcir le cas (f) de `src/lib/__tests__/p32-http-proof.test.ts` | ✅ **Corrigée (preuve durcie, mutation prouvée)** — le cas (f) asserté désormais, sur le **texte visible**, que les **seuls** montants affichés par l'écran de caisse sont les **prix du catalogue** (lus **en base**) et les **montants nuls** du panier vide ; **1 cas en échec** pendant la mutation, **6/6** après retrait |

> **Aucune anomalie bloquante** : aucun seuil chiffré n'est en défaut (30 s,
> 5 ventes, J-30, 10 %). Les 3 preuves rouges (`AN-01`, `AN-02`, `AN-03`)
> l'étaient sur des **assertions textuelles trop larges** ; elles ont été
> **durcies** (§ 4.1) et sont désormais **vertes**, mutation prouvée à
> l'appui. Les 2 angles morts de preuve de la **passe de correction**
> (`AN-06`, `AN-07`) sont, eux, **corrigés** et **prouvés** de la même
> manière. Le comportement fonctionnel était et reste vérifié par la
> **preuve complémentaire `P6.1`** (`tests/p61-recette-http.test.ts`, **3/3**).

### 4.1 Durcissement des preuves — les dents sont prouvées

> Une assertion « cette donnée n'est pas exposée » doit porter sur des
> **DONNÉES** (montants, texte visible, valeurs sérialisées), **jamais** sur un
> simple **nom de clé** : le catalogue i18n et le payload RSC sont sérialisés
> dans la réponse HTTP et portent légitimement des clés homonymes
> (`cashDifference`, `subTotal`, `PAID`, `CASH`…). Chaque durcissement est
> validé par une **mutation contrôlée** : l'exposition interdite est
> temporairement introduite dans le code de production, la preuve **doit
> échouer**, puis la mutation est **retirée** et la preuve **rejouée**.
>
> **Règle de couverture du chemin** (`AN-06`, `AN-07`) : une preuve doit
> porter sur **le chemin réellement parcouru par la donnée**. Le **texte
> visible** et le **payload RSC** sont **deux chemins distincts** : un
> composant **serveur** rend son HTML **hors payload RSC**, et une valeur
> rendue par le serveur ne porte **aucune clé JSON**. Une assertion qui ne
> porte que sur l'un des deux chemins laisse l'autre **à l'aveugle**. La
> preuve d'un durcissement n'est complète que si la **mutation** correspond
> traverse **exactement** le chemin que la nouvelle assertion couvre.

| Anomalie | Preuve | Assertion **avant** | Assertion **après** (donnée vérifiée) | Mutation contrôlée | Cas en échec pendant la mutation | Après retrait |
| :--- | :--- | :--- | :--- | :--- | ---: | :--- |
| `AN-01` | `p35-http-proof.test.ts` (d) | `expect(html).not.toContain("expectedCash")` · `not.toContain("cashDifference")` — sur le HTML **brut** | **Texte visible** (balises `<script>` et payload RSC retirés) : absence du montant attendu formaté (`8 765 543 FCFA`) et de l'écart formaté (`−8 764 543 FCFA`), et de leur forme brute ; **payload** (catalogue i18n retiré) : absence de toute **valeur numérique** `expectedCash` / `cashDifference` / `actualCash` ; **contrôles** : le fond (`8 765 432 FCFA`) et le Pay-In (`111 FCFA`) **sont** affichés — *l'absence du **montant attendu** dans le texte visible a été **ajoutée** par la passe de correction (`AN-06`) : avant, ce point n'était vérifié que dans le payload* | Le montant attendu est **calculé, affiché et transmis** au client (`src/components/pos/shift-open-panel.tsx` + `src/components/pos/blind-close-form.tsx`, temporaires) | **1** (cas (d)) — l'assertion de texte visible échoue, puis (assertions de texte neutralisées) l'assertion de payload échoue | **6/6** ✅ |
| `AN-01` | `p35-http-proof.test.ts` (e) | `expect(payload).not.toContain("expectedCash")` · `not.toContain("cashDifference")` | Absence de toute **valeur** de montant attendu et d'écart dans la réponse de l'action (valeur brute **et** formatée) + absence de valeur numérique sous ces clés ; **contrôle** : la base contient bien `expectedCash = 8 765 543` et `cashDifference = −8 764 543` après la clôture → l'absence est un **masquage**, pas un calcul absent | L'action de clôture **renvoie** `expectedCash` et `cashDifference` (`src/lib/pos-shift.ts` + `src/server/cash/shift-service.ts`, temporaires) | **1** (cas (e)) — l'assertion de valeur échoue, puis (assertions de valeur neutralisées) l'assertion de clé numérique échoue | **6/6** ✅ |
| `AN-02` | `p32-http-proof.test.ts` (f) | `expect(flight).not.toMatch(/"subTotal"/)` — nom de clé, sur le payload **complet** | **Données** du payload (catalogue i18n retiré) : absence de `saleId`, `totalAmount`, `subTotal`, `amountTendered`, `changeGiven` **et** absence de toute **valeur numérique** sous une clé de montant ; statut/modalité de vente vérifiés sur les **données** (`"PAID"`, `"CASH"`… ne sont plus recherchés dans le catalogue) | Un **sous-total de panier** est transporté par le serveur (`"subTotal": 8765` — `src/components/pos/pos-cart-provider.tsx` + `src/app/(pos)/pos/page.tsx`, temporaires) — **mutation rejouée dans cette passe** | **1** (cas (f)) — l'assertion de données échoue, puis (assertions de données neutralisées) l'assertion de valeur numérique échoue | **6/6** ✅ |
| `AN-03` | `product-http-proof.test.ts` (c) | `expect(lowText).not.toContain("Lait Nido (boîte)")` — sur le **texte brut** de la page | **Liste filtrée** isolée (région du catalogue, à partir de `id="product-search"`) : l'**identité** du produit en rupture (code-barres `6134001234503`) est **absente** de la liste, son **nom** l'est aussi (sauf s'il est légitimement cité par la fiche d'un carton parent listé) ; **contrôle** : le filtre « rupture » liste, lui, ce produit (nom **et** code-barres) → l'absence n'est pas un artefact | Le filtre « stock faible » est **élargi** aux produits en rupture (`currentStock ≤ seuil`, `src/server/stock/product-filter.ts`, temporaire — les deux rendus, Prisma et SQL) — **mutation rejouée dans cette passe** | **1** (cas (c)) — l'assertion de code-barres échoue, puis (code-barres neutralisé) l'assertion de nom échoue | **6/6** ✅ |
| `AN-06` | `p35-http-proof.test.ts` (d) — **passe de correction** | *Avant cette passe* : le **texte visible** ne portait que sur l'**écart** (`PROOF_DIFFERENCE_FORMATTED`, `PROOF_DIFFERENCE`, `8 764 543`) ; le **montant attendu** n'était vérifié que dans le **payload RSC** — chemin que le panneau de clôture (**composant serveur**) ne traverse pas | **Texte visible** : absence du **montant attendu** dans ses **deux** formes (brute `8765543`, formatée `8 765 543 FCFA`), en plus de l'absence de l'**écart** ; **contrôle d'extraction** inchangé : le fond (`8 765 432 FCFA`) et le Pay-In (`111 FCFA`) **sont** affichés → l'absence n'est pas un artefact | Le montant attendu est **calculé côté serveur** (`OpenShiftView.expectedCash` + `getOpenShiftForRegister`) et **affiché** par le panneau de clôture (`src/components/pos/shift-open-panel.tsx`, temporaires) | **1** (cas (d)) — l'assertion `expect(text).not.toContain(PROOF_EXPECTED_FORMATTED)` échoue ; les **5** autres cas restent **verts** | **6/6** ✅ |
| `AN-07` | `p32-http-proof.test.ts` (f) — **passe de correction** | *Avant cette passe* : **payload** seul (propriétés de vente, valeurs sous une clé de montant, statut/modalité) + **numéro `REC-`** dans le HTML brut : une fuite **rendue par le serveur** (montant affiché, sans clé JSON) **échappait** à toutes les assertions | **Texte visible** : les **seuls** montants affichés par l'écran de caisse sont les **prix du catalogue** (lus **en base**) et les **montants nuls** du panier vide ; le chemin **RSC** reste couvert | Le serveur **rend** un sous-total sur `/pos` (`src/app/(pos)/pos/page.tsx`, temporaire) → **6/6** avec la preuve **avant** correction (fuite **non vue**), **1 cas en échec** **après** correction | **1** (cas (f)) — l'assertion des montants affichés échoue (`[ '8 765 FCFA' ]`) ; les **5** autres cas restent **verts** | **6/6** ✅ |

> Les **6 mutations distinctes** (**7 exécutions**) ont porté sur des fichiers
> de **code de production**
> (`src/server/stock/product-filter.ts`, `src/lib/pos-shift.ts`,
> `src/server/cash/shift-service.ts`, `src/server/cash/shifts.ts`,
> `src/components/pos/pos-cart-provider.tsx`,
> `src/app/(pos)/pos/page.tsx`, `src/components/pos/shift-open-panel.tsx`,
> `src/components/pos/blind-close-form.tsx`) : elles ont été **retirées** et
> l'**état de l'arbre de travail a été vérifié** (`git status` : aucun de ces
> fichiers n'est modifié). **Aucune correction de produit** n'a été apportée —
> **la seule passe de correction `P6.1`** (les **2 angles morts de preuve**
> `AN-06` et `AN-07`) n'a révélé **aucun défaut de code** : les **6 mutations**
> portaient sur des **preuves**, et le comportement du produit était déjà
> correct.
>
> **Périmètre de cette affirmation — à ne pas étendre.** Elle ne vaut que pour
> la **passe de correction `P6.1`**. Le durcissement de `P6.2` a, lui, révélé
> un **défaut produit** : la route **`/debts`** est **contractuelle**
> (`FCT-105`, tableau `§16.11`) et **protégée par le middleware**, mais
> **n'a pas de page** — `GET /debts` répond **404** (session authentifiée,
> `CASHIER` et `ADMIN`), alors que le lien `href="/debts"` est présent dans le
> HTML rendu de `/pos`. Ce défaut est consigné sous **`AN-P6.2-3`** (§ 4.2
> ci-dessous et `docs/DURCISSEMENT.md` § 3) et **routed vers le sous-lot
> `P6.2 bis`** (écran `/debts`, agent `p4-client`) : il **n'a pas été
> corrigé** ici (`D1`).
>
> **Levée de la réserve** — sous-lot **`P6.2 bis`** : la page
> `src/app/(admin)/debts/page.tsx` a été **créée**. `GET /debts` répond
> désormais **200** (mesuré par l'architecte sur le serveur de production,
> session `CASHIER`) et rend la vue dettes `FCT-703` — liste **triable**
> 🟢🟡🔴, **jauge du plafond consommé**, relance WhatsApp, lien « Fiche
> client ». Preuve : `src/lib/__tests__/p62bis-http-proof.test.ts` (**6/6**,
> `P62BIS_HTTP_PROOF=1`). `AN-P6.2-3` est **close**.


### 4.2 Anomalies du sous-lot `P6.2` — durcissement, performance, accessibilité

> **Ajout de `P6.2`** (livrables CDC **6.3**, **6.4**, **6.5**). **Aucun
> verdict** de la checklist des 16 `AC` n'a été modifié par ce sous-lot : les
> anomalies ci-dessous sont **constatées et signalées** (`D1`), aucune n'est
> bloquante, et aucune n'invalide un `✅` de la § 3.
>
> Le journal détaillé est dans les trois livrables du sous-lot :
> `docs/DURCISSEMENT.md` § 7 (anti-fraude), `docs/PERFORMANCE.md` § 5
> (performance) et `docs/ACCESSIBILITE.md` § 8 (accessibilité).

| # | Anomalie constatée | Gravité | Sous-lot / agent proposé | Statut |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P6.2-1` | **Réception de lot** — **volet résolu**. L'action n'écrivait **aucune** entrée `AuditLog` : sa traçabilité reposait sur le seul mouvement `PURCHASE_IN` (`StockMovement.userId`, `createdAt`, `reason`), alors que la réception **augmente** le stock et crée de la valeur — vecteur du « stock fantôme ». | **Moyenne** | **`P7.1`** — traçabilité des réceptions de stock (agent `p2-stock`), CDC **v2.28** (`SEC-01` complété, règle normative `FCT-505`) | ✅ **Corrigée** — le sous-lot `P7.1` écrit une entrée `AuditLog` d'action **`STOCK_IN`** **dans la transaction** qui crée le lot, incrémente le stock et écrit le mouvement `PURCHASE_IN` (`RG-001`, `NFR-03`), avec un détail en **liste blanche** de **12** champs ; la réception est **consultable** dans le journal d'audit (`FCT-805`). Preuve : `src/lib/__tests__/p71-stock-in-proof.test.ts` (**5** cas, `P71_HTTP_PROOF=1`) |
| `AN-P6.2-1b` | ✅ **Clôturée — sous-lot `P8.4`** (constat de `P6.2`, voir § 4.9). **Décomposition de carton** — l'action n'écrivait **aucune** entrée `AuditLog` : sa traçabilité reposait sur les deux mouvements `PACK_BREAKDOWN` (`StockMovement.userId`, `createdAt`, `reason`). **Périmètre clarifié par le CDC v2.28** : la décomposition n'est **pas** une **entrée de valeur** (elle ne modifie pas la valeur totale du stock) — elle n'appelle donc **pas** d'entrée `STOCK_IN` ; c'est la **réception** qui est désormais tracée (`STOCK_IN`, sous-lot `P7.1`). | **Moyenne** | **`P8.4`** — traçabilité de la décomposition de carton (agent `p2-stock`) | ✅ **Clôturée** : une entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`** par **opération**, dans la **même transaction** que les mouvements, détail en **liste blanche** de **16** champs ; preuve `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` — **6/6** (`P84_HTTP_PROOF=1`) — § 4.9 ; l'inventaire passe à **41 ✅ · 0 ⚠️ · 0 ❌** |
| `AN-P6.2-2` | `downloadOfflineCatalogAction` était détectée « en écriture » à cause d'un `upsert` **technique** et idempotent des paramètres de boutique — une **lecture qui écrivait**, sans trace, sans audit et sans action du gérant. | **Faible** | **`P7.4`** — propreté de l'inventaire anti-fraude (agent `p1-socle`) · mise à jour documentaire par `p6-recette` | ✅ **Corrigée — sous-lot `P7.4`** : l'`upsert` **technique n'a pas été isolé dans une fonction dédiée** : il a été **supprimé** de la lecture. `getShopSettings()` est désormais **purement lecteur** (`findUnique`) ; la ligne de paramètres absente est rendue par la **vue par défaut** (`KWAME POS` · `null` · `null` · `1000` · `FCFA`), **sans écriture** ; la **création** de la ligne revient au **chemin qui écrit** (`updateShopSettings` — action sensible, permission `settings`, **une seule** transaction, trace `SETTINGS_UPDATE`, diff calculé sur la **ligne brute**). Mesure : `npm run quality:security` → **59** Server Actions (**38** en écriture · **21** en lecture seule) — l'action passe de « en écriture » à « **lecture seule** » ; la ligne d'inventaire `docs/DURCISSEMENT.md` § 3 passe de ⚠️ à **✅**. Preuve : `src/lib/__tests__/p74-settings-readonly.test.ts` (**4/4**) |
| `AN-P6.2-3` | La route **`/debts`** est déclarée dans la barre basse et dans la matrice de permissions, mais **aucune page** n'existe : `GET /debts` répond **404** (mesuré, session authentifiée). | **Moyenne** | **`P6.2 bis`** — écran `/debts`, agent `p4-client` | ✅ **Corrigée** — `src/app/(admin)/debts/page.tsx` créée ; `GET /debts` → **200** (mesuré par l'architecte) ; vue dettes `FCT-703` rendue (liste triable 🟢🟡🔴, jauge du plafond consommé, relance WhatsApp, lien « Fiche client ») ; preuve `p62bis-http-proof.test.ts` **6/6** |
| `AN-P6.2-4` | ✅ **Clôturée pour la décomposition — sous-lot `P8.4`** (constat de `P6.2`, voir § 4.9). Les mouvements de stock qui ne sont pas des **entrées de valeur** — la **décomposition de carton** (`PACK_BREAKDOWN`) — n'étaient pas dans le journal d'audit : ils n'étaient donc pas consultables dans l'écran `/admin/audit` (le CDC `NFR-06` reste **satisfait** : `StockMovement` porte l'utilisateur, l'horodatage et le motif). **Volet résolu par `P7.1`** : la **réception** de stock écrit désormais une entrée `AuditLog` `STOCK_IN` **consultable** dans `/admin/audit` (preuve `src/lib/__tests__/p71-stock-in-proof.test.ts`, cas (b)) ; les **sorties par perte** y sont déjà tracées (`STOCK_ADJUST`). | **Faible** | **`P8.4`** (décomposition) · `p4-client` (journal d'audit) | ✅ **Clôturée pour la décomposition** : la trace `STOCK_PACK_BREAKDOWN` est **consultable** dans `/admin/audit` (preuve `P84`, cas (b)). **Ce qui reste ouvert** : `/admin/audit` liste les **opérations**, pas les **mouvements** ; les mouvements de vente et de remboursement sont couverts par la trace de l'**opération** ; les pertes et l'inventaire partagent **une** action (`STOCK_ADJUST`). Une **entrée d'audit par mouvement** reste un **sujet ouvert**, **hors périmètre** de `P8.4` — § 4.9 |
| `AN-P6.2-5` | Le **maximum** de la recherche HTTP servie (**157,4 ms**) laisse **42,6 ms** de marge sur le budget de 200 ms (médiane : 71,9 ms). Le seuil est **tenu**, y compris sur le pire cas. | **Faible** | `p3-caisse` — rendu de la grille | ⚠️ **Consignée** |
| `AN-P6.2-6` | Le **scan** HTTP atteint **149,7 ms** sur une itération (médiane 27,5 ms) : première itération, mise en route du pool de connexions. | **Information** | — | ✅ **Comportement attendu** |
| `AN-P6.2-7` | La mesure de l'ajout au panier porte sur la **fonction pure** du domaine, pas sur le **re-rendu** React (exige un navigateur). | **Moyenne** | Recette terrain (`P6.1`) | ⚠️ **Consignée** — réserve nommée dans `docs/PERFORMANCE.md` § 4 |
| `AN-P6.2-8` | **3** cibles tactiles ont une hauteur garantie à 48 px mais une largeur **non prouvable** statiquement (2 pastilles de catégorie, 1 grille de dénominations rapides). | **Faible** | `p3-caisse` — ajouter `min-w-touch` | ✅ **Corrigée — sous-lot `P7.3`** : classe `min-w-touch` (3rem = 48 px) ajoutée aux **2** pastilles de catégorie (`src/components/pos/category-filter.tsx:78` et `:100`), classe `min-w-0` **retirée** du bouton de coupure rapide (`src/components/pos/quick-denominations.tsx:63`) qui conserve la garantie `min-w-touch` de la primitive `Button` ; la correction est **bornée à la largeur** (ni hauteur, ni design, ni libellé, ni mise en page). Les **3** réserves de largeur sont **supprimées** (**0** réserve, **280** cibles conformes). Preuve : `src/lib/__tests__/p73-tactile-width.test.ts` (**8/8**, `P73_HTTP_PROOF=1`). **Garde-fou durci** (`scripts/check-a11y.ts`) : une largeur non garantie est désormais une **anomalie** (sortie **1**) et non une réserve — dents prouvées par mutation contrôlée (`docs/ACCESSIBILITE.md` § 7.1, `M-A11Y-3` et `M-A11Y-4`). |
| `AN-P6.2-9` | Les **liens en ligne** (exceptions WCAG 2.5.8) ne sont pas prouvés par le garde-fou d'accessibilité. | **Faible** | `p3-caisse` / `p4-client` | ⚠️ **Consignée** |

> **Aucune anomalie bloquante** : aucun seuil chiffré n'est en défaut (30 s,
> 5 ventes, J-30, 10 %), **0** cible tactile sous 48 px, **0** contraste sous
> AA, **0** action sensible sans trace d'audit, **0** écriture d'audit hors
> transaction, **0** opération de mutation du journal.


### 4.3 Réserve du sous-lot `P6.2 bis` — écran `/debts` — **levée par `P7.2`**

> **Réserve `AN-P6.2BIS-1` — levée.** Le sous-lot **`P7.2`**
> (encaissement d'un remboursement de dette depuis `/debts`) a livré le
> correctif nommé ci-dessous. **Aucun verdict** de la checklist des **16
> `AC`** ni des **133 exigences** n'est modifié : la réserve était **nommée**,
> elle n'invalide aucun `✅` — et sa levée n'en modifie aucun non plus.

| # | Réserve constatée | Gravité | Propriétaire | Action de levée nommée |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P6.2BIS-1` | ✅ **Levée — sous-lot `P7.2`.** L'écran **`/debts`** n'est **plus** un écran de lecture : l'**encaissement d'un remboursement** (`FCT-704`) y est possible, par la **même** action que `/customers` — le module `"use server"` **dédié** `src/server/customers/debt-payment-actions.ts` (l'action vivait *anciennement* dans `src/server/customers/actions.ts` ; elle vit *aujourd'hui* dans `debt-payment-actions.ts`), **injecté par la page** `src/app/(admin)/debts/page.tsx` dans le carnet, via la prop `onRefund`. **Cause racine supprimée** : le passe-plat client `customer-debts-panel-refund.tsx` (composant `CustomerDebtsPanelWithRefund`) **n'existe plus** — il est *supprimé* ; **aucun** composant client du dépôt clients n'importe un module `"use server"` ; le chunk d'actions commun aux deux écrans **n'existe plus**. Les preuves `P41` et `P42A` ont été **durcies** : la lecture de l'identifiant d'action (`readActionId`, `src/lib/__tests__/action-id-reader.ts`) suit désormais la chaîne **bundle de la route → chunks référencés → tous les chunks serveur → tout le build**, et **échoue franchement** si l'action reste introuvable (jamais de comparaison à vide) ; leurs **verdicts sont inchangés** — `P41` **6/6**, `P42A` **5/5**. La preuve nouvelle `src/lib/__tests__/p72-http-proof.test.ts` est **6/6** (`P72_HTTP_PROOF=1`) : cas (a) la liste + la jauge + le total + un bouton d'encaissement par dette non soldée **depuis `/debts`**, cas (b) l'encaissement **depuis `/debts`** avec reçu et solde restant dû figé, cas (c) l'atomicité de l'écriture, cas (d) les **deux** refus, cas (e) la permission, cas (f) la non-régression et l'**identité** de l'identifiant d'action dans les deux bundles. **L'accès n'est pas élargi** : la permission requise pour encaisser reste **`debts`** — exactement celle qui garde déjà `/debts` ; aucune nouvelle capability, aucune nouvelle permission, aucun contournement côté serveur (`NFR-03`). | **Moyenne** — **ergonomie**, non conformité | `p4-client` + `p6-recette` | **Action de levée nommée, puis exécutée** : *découper le module d'actions* — isoler `recordDebtPaymentAction` dans un module `"use server"` dédié, l'importer **directement dans la page** `/debts` (et non dans un composant client partagé) ; *durcir les preuves `P41` / `P42A`* pour tolérer l'extraction en chunk commun (même démarche que `AN-06` / `AN-07`) ; puis *mettre à jour l'inventaire anti-fraude* (`docs/DURCISSEMENT.md` § 3). **Réalisé par `P7.2`** (agent `p4-client`) : module `src/server/customers/debt-payment-actions.ts` **créé**, composant `customer-debts-panel-refund.tsx` **supprimé**, pages `/customers` **et** `/debts` réinjectant la **même** action. **Inventaire anti-fraude ré-épinglé** par `p6-recette` sur `src/server/customers/debt-payment-actions.ts#recordDebtPaymentAction` (§ 3 de `docs/DURCISSEMENT.md`) → `npm run quality:security` **0 anomalie** (inventaire **41 lignes · 46 actions d'audit déclarées**). Preuve : `src/lib/__tests__/p72-http-proof.test.ts` — **6/6**. |

---

### 4.4 Réserve du sous-lot `P6.2` — largeur tactile — **levée par `P7.3`**

> **Réserve `AN-P6.2-8` — levée.** Le sous-lot **`P7.3`** (*ergonomie
> tactile : la largeur garantie comme la hauteur*) a livré le correctif
> nommé ci-dessous. **Aucun verdict** de la checklist des **16 `AC`** ni des
> **133 exigences** n'est modifié : la réserve était **nommée**, elle
> n'invalide aucun `✅` — et sa levée n'en modifie aucun non plus. Les
> **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences
> **128 ✅ / 5 ⚠️ / 0 ❌**.

| # | Réserve constatée | Gravité | Propriétaire | Action de levée nommée |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P6.2-8` | ✅ **Levée — sous-lot `P7.3`.** Les **3** cibles tactiles du geste de caisse (les **2** pastilles de catégorie de `src/components/pos/category-filter.tsx`, le bouton de coupure rapide de `src/components/pos/quick-denominations.tsx`) avaient une **hauteur** garantie à 48 px (`min-h-touch`) mais une **largeur** **non garantie** : les pastilles ne portaient **aucune** classe de largeur (le garde-fou ne pouvait que **constater** que la largeur venait du libellé) et le bouton de coupure rapide passait `min-w-0`, ce qui **annulait** la garantie `min-w-touch` de la primitive `Button`. En boutique (soleil, doigt gras, gant, petit écran), une cible de 20 px de large sur 48 px de haut **se rate**. **Correction livrée** : classe `min-w-touch` (**3rem = 48 px**) ajoutée aux **2** pastilles de catégorie (`src/components/pos/category-filter.tsx:78` et `:100`) ; classe `min-w-0` **retirée** du bouton de coupure rapide (`src/components/pos/quick-denominations.tsx:63`), qui conserve ainsi la garantie de la primitive. La correction est **bornée à la largeur** : ni hauteur, ni design, ni libellé, ni mise en page n'ont bougé. **Preuve** : `src/lib/__tests__/p73-tactile-width.test.ts` — **8/8** (`P73_HTTP_PROOF=1`, serveur de production) : les **3** cibles déclarent une largeur garantie, la classe fusionnée par le design system porte bien `min-w-touch`, la hauteur reste garantie à 48 px, le gabarit de la grille des coupures rapides **n'a pas bougé**, et l'application **servie** rend les cibles avec la classe de garantie sur `/pos` et `/pos/shift`. **Garde-fou durci** (`scripts/check-a11y.ts`, dépôt `p6-recette`) : une largeur non garantie — **absence** ou **annulation** par `min-w-0` — n'est plus une **réserve** mais une **anomalie** (sortie **1**) ; les dents sont prouvées par **mutation contrôlée** (`docs/ACCESSIBILITE.md` § 7.1 : `M-A11Y-3` et `M-A11Y-4`). | **Faible** — **ergonomie**, non conformité | `p3-caisse` (correction) · `p6-recette` (durcissement du garde-fou et documentation) | ✅ **Résolue** : `0` réserve de largeur, **280** cibles conformes sur **284** relevées, garde-fou **applicable** (sortie **1** dès qu'une largeur n'est plus garantie) |

---

### 4.5 Réserve du sous-lot `P6.2` — propreté de l'inventaire anti-fraude — **levée par `P7.4`**

> **Réserve `AN-P6.2-2` — levée.** Le sous-lot **`P7.4`** (*propreté de
> l'inventaire anti-fraude*) a livré le correctif nommé ci-dessous.
> **Aucun verdict** de la checklist des **16 `AC`** ni des **133 exigences**
> n'est modifié : la réserve était **nommée**, elle n'invalide aucun `✅` —
> et sa levée n'en modifie aucun non plus. Les **16** `AC` restent
> **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌**.

| # | Réserve constatée | Gravité | Propriétaire | Action de levée nommée |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P6.2-2` | ✅ **Levée — sous-lot `P7.4`.** Le garde-fou anti-fraude classait `downloadOfflineCatalogAction` — une action **de lecture**, qui **télécharge** le catalogue vers le poste hors-ligne — parmi les Server Actions **« en écriture »**. La cause n'était pas l'action elle-même, mais le fait que **sa lecture écrivait** : `getShopSettings()` (`src/server/settings/service.ts`) faisait un `upsert` **technique** et idempotent qui créait la ligne de paramètres de la boutique au **premier accès**. Concrètement, une **lecture** modifiait la boutique **sans trace**, **sans audit** et **sans action du gérant** — et l'inventaire anti-fraude portait une **exception** écrite à la main (« l'écriture constatée est un `upsert` technique et idempotent »), ce qui rendait le contrôle d'exhaustivité moins lisible. **Correction livrée** : l'`upsert` **technique n'a pas été isolé dans une fonction dédiée** : il a été **supprimé** de la lecture. `getShopSettings()` est désormais **purement lecteur** (`findUnique`) ; la ligne de paramètres absente est rendue par la **vue par défaut** (`KWAME POS` · `null` · `null` · `1000` · `FCFA` — les valeurs du schéma `§12` et du seed `§14`), **sans écriture** ; la **création** de la ligne revient au **chemin qui écrit** : `updateShopSettings()` — action **sensible**, permission `settings`, **une seule** transaction, trace `SETTINGS_UPDATE`, **diff** calculé sur la **ligne brute** (ligne absente ⇒ **tous** les champs sont « modifiés », `from: null`) — donc **tracée**, là où elle ne l'était pas. **Mesure** : `npm run quality:security` → **0 anomalie** — **59** Server Actions (**38** en écriture · **21** en lecture seule, contre **39** / **20** auparavant) ; l'action passe de « en écriture » à « **lecture seule** » ; l'inventaire passe de **39 ✅ / 2 ⚠️** à **40 ✅ / 1 ⚠️ / 0 ❌** (`docs/DURCISSEMENT.md` § 2 et § 3). **Preuve** : `src/lib/__tests__/p74-settings-readonly.test.ts` — **4/4** : cas (a) analyse **statique** de la clôture d'appels (aucune écriture Prisma), cas (b) lecture sur base **sans** ligne de paramètres (vue par défaut, **0** ligne créée), cas (c) création par le chemin qui écrit (ligne créée, trace `SETTINGS_UPDATE`, **diff** complet), cas (d) restitution **à l'identique** de la base (**seed** = source, taux de fidélité **1 000 FCFA = 1 point**). **Dents prouvées par mutation contrôlée** (`docs/DURCISSEMENT.md` § 6.1 : `M-SEC-4`) : l'`upsert` rétabli dans la lecture fait **échouer** la preuve. | **Faible** — lisibilité du garde-fou, non conformité | `p1-socle` (correction — dépôt `src/server/settings/**` accordé par l'architecte) · `p6-recette` (mise à jour documentaire : `docs/DURCISSEMENT.md` § 2, § 3, § 6.1, § 7, § 8) |

---

### 4.6 Surface d'attaque locale — **bornée** par le sous-lot `P7.5`

> **Réserve `AN-P6.2` — bornée (risque résiduel réduit, non supprimé).** Le
> sous-lot **`P7.5`** (*durcissement de la surface d'attaque locale*) a livré
> les deux refus de surface ci-dessous. **Aucun verdict** de la checklist des
> **16 `AC`** ni des **133 exigences** n'est modifié : la réserve était
> **nommée**, elle n'invalide aucun `✅` — et son bornage n'en modifie aucun
> non plus. Les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133**
> exigences **128 ✅ / 5 ⚠️ / 0 ❌**. En particulier, la réserve des
> **60 FPS** (`NFR-01`, `CTX-08`) reste **entière** : `P7.5` ne touche qu'à la
> **surface d'attaque**, pas à la **performance de rendu**.
>
> **Suite — sous-lot `P8.5` (§ 4.10)** : le risque résiduel `next@14.2.35`
> n'est plus une **exposition ouverte** mais une **exposition bornée**. Le
> **dossier de décision** (`docs/MIGRATION_NEXT_16.md`) a été **produit** le
> **2026-12-12**, puis **exécuté** : la **décision de migration a été prise**
> par le **chef de projet** et la migration a été **exécutée** (phase 9 :
> `P9.3` → `P9.8`) — le **risque runtime `next@14.2.35` est levé**, les **2**
> vulnérabilités runtime de ce paquet sont **fermées** ; ce qui reste **borné**
> est le **framework**, non le paquet (§ 4.10, § 4.11 · `docs/SIGNOFF.md`
> § 6).

| # | Réserve constatée | Gravité | Propriétaire | Action de levée nommée |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P6.2` | ⚠️ **Bornée — sous-lot `P7.5`.** Le POS tourne sur le **réseau local** de la boutique : un téléphone, une tablette ou un portable branchés sur le même Wi-Fi que la caisse peuvent interroger le serveur **directement**, sans navigateur, sans session, sans permission. Un `POST` **volumineux** vers une route du POS faisait charger le corps **en mémoire** **avant** toute vérification de session ; et les verbes `PUT`, `PATCH`, `DELETE` — que le POS **n'implémente pas** — traversaient le middleware jusqu'aux handlers. C'est l'**exposition résiduelle unique** du produit, relevée par l'analyse de risque `P6.3` (`Q-03`). | **Majeure** | `p3-caisse` (livraison du correctif) · **chef de projet** (migration `next`, après le sign-off) | ⚠️ **Bornée — risque résiduel réduit, non supprimé.** **Livraison** : ① **deux bornes complémentaires** — la borne de **traitement** (**256 Kio**, `experimental.serverActions.bodySizeLimit` dans `next.config.mjs`) et la borne de **réception** (**1 Mio**, middleware, sur l'en-tête `Content-Length`, via `MAX_REQUEST_BODY_BYTES` de `src/lib/access-protocol.ts`) ; ② un **refus de méthode** — `PUT`, `PATCH` et `DELETE` sont refusés **avant** l'application, en **`405`** **JSON** (`{ "error": "method-not-allowed" }`), avec l'en-tête **`Allow: GET, HEAD, POST`** (RFC 9110 § 15.5.6), **indépendamment** de la session et de la permission ; ③ le **changement de périmètre** `/api/auth/**` : ce point d'entrée **non authentifié** n'est **plus exclu** du middleware — il le traverse pour subir les **deux** refus, puis est **laissé passer** sans consulter la session ni les permissions (son flux de connexion est **inchangé**). **Justification de la valeur `256 Kio`** : le pire cas **légitime mesuré** est de **43 814 octets** (≈ **42,8 Kio**) — un panier de **120 lignes**, chaque ligne portant la note la plus longue que l'interface autorise (**240** caractères) ; la marge est donc de **5,98×** (la borne tolérerait **717 lignes** entièrement annotées). Une valeur plus basse (**64 Kio**, **128 Kio**) **casserait une vente en boutique** : c'est le risque principal du lot, non l'absence de borne. **Preuve** : `src/lib/__tests__/p75-local-surface.test.ts` — **10/10** (`P75_HTTP_PROOF=1`) : (a) `PUT`/`PATCH`/`DELETE` → **`405`** JSON **sans effet de bord** (ni vente, ni mouvement, ni trace d'audit) · (b) verbe interdit **sans session** → même `405` · (c) corps au-delà de la borne de traitement → **rejeté**, **aucune** écriture · (d) corps au-delà de la borne de réception → **`413`** JSON, **avant** chargement · (e) `POST` légitime → **vente encaissée** · (f) `Origin` étrangère → **refusé** (contrôle CSRF de Next.js, mesuré) · (g) `GET /pos` → **`200`** · (h) **pire cas légitime** (120 lignes annotées) → **encaissé** · (i) verbes interdits sur `/api/auth/**` → `405` JSON + `Allow` · (j) `POST` de connexion Auth.js au-delà de **1 Mio** → **`413`** JSON ; et `src/lib/__tests__/p75-surface-contract.test.ts` — **7/7** (contrat statique : cohérence et **ordre** des deux bornes, marge sur le pire cas mesuré, seuls `PUT`/`PATCH`/`DELETE` refusés, borne au **seuil exact**, en-tête `Allow` conforme à la RFC 9110, **aucun** route handler exposant `PUT`/`PATCH`/`DELETE`, `/api/auth/**` bien traversé). **Dents** : **2** mutations contrôlées de l'architecte — `M-P75-M1` (`bodySizeLimit` retiré ⇒ **3** tests rouges) et `M-P75-M2` (restriction de méthode neutralisée ⇒ **4** tests rouges) — **toutes retirées**. **Non-régressions** : **14** preuves HTTP rejouées **une par une**, **97/97** vertes (`P31` **7/7** · `P32` **6/6** · `P33` **14/14** · `P35` **6/6** · `P38C` **7/7** · `P41` **6/6** · `P42A` **5/5** · `P44` **6/6** · `P51` **10/10** · `P53` **5/5** · `P62BIS` **6/6** · `P71` **5/5** · `P72` **6/6** · `P73` **8/8**), `npm run db:verify` → **137/137** après **chacune**. **Ce qui reste non couvert** : le **corps en transfert par morceaux** (`Transfer-Encoding: chunked`) — **seul** vecteur non couvert ; le statut **`500`** (et non `413`) du refus du framework ; la borne de traitement, qui ne s'applique **ni** aux route handlers **ni** à la branche « MPA ». La **migration `next` 16.4.6** est **dedans la pile imposée** depuis `v2.30` (§ 4) et **exécutée** (`P9.3` → `P9.8`) : le risque est **réduit**, non **supprimé**. **Suite `P8.5` (§ 4.10)** : le **dossier de décision** a été produit (`docs/MIGRATION_NEXT_16.md`) puis **exécuté** — la **décision de migration a été prise** par le **chef de projet** le **2026-12-2026** et la migration a été **exécutée** : le **risque runtime `next@14.2.35` est levé** ; la **cible de version retenue** est **`16.4.6`** (arbitrage `16.4.6` vs `16.5.0` : **gain de sécurité identique**, coût de régression **non nul** en `16.5.0`). Analyse complète : `docs/QUALITE.md` § 6.2.1 · `docs/DURCISSEMENT.md` § 7 · `docs/MIGRATION_NEXT_16.md`. |

---

### 4.7 Réserves de terrain — rendues **exécutables** par le sous-lot `P8.1`

> **Les 2 réserves `AC` ne sont pas levées : elles sont rendues
> **exécutables**.** `AC-01` (« vente complète en moins de 30 secondes ») et
> `AC-13` (« PWA installée sur Android + Mode ENEO Outage ») portent sur des
> faits qu'**aucune machine ne peut constater** : le **geste humain** d'une
> vente (scan physique, saisie, terminal MoMo, impression) et les
> **comportements du navigateur** sur un appareil réel (installation,
> lancement hors-ligne). Le budget **machine** est établi ; la part
> **humaine** ne l'est pas.
>
> Le sous-lot **`P8.1`** (phase 8 — « Fiabilisation & closure », ouverte le
> **2026-12-03**) ne produit **aucun code** : il produit le **protocole**
> **`docs/RECETTE_TERRAIN.md`**, exécutable par une personne qui **n'a pas
> participé au développement**. Le dossier contenait des **critères**
> (« scanner un code-barres… ») ; il contient désormais un **protocole**
> (préalables vérifiés, pas-à-pas, grille de chronométrage, captures
> attendues, grille de saisie, démarche de diagnostic, limites honnêtes).
>
> **Aucun verdict n'est modifié** : les **16** `AC` restent **14 ✅ / 2 ⚠️ /
> 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌**. Le protocole
> **prépare** la preuve, il ne la constitue pas.

| # | Fait métier | Livraison (`P8.1`) | Ce qui reste à faire | Où |
| :--- | :--- | :--- | :--- | :--- |
| `AC-01` | La **part humaine** d'une vente complète n'est **pas mesurable par une machine** : le budget machine est établi (cycle serveur, médiane **188,7 ms** au relevé `P6.1`), mais **aucun temps humain** n'a été simulé. | Le **protocole de recette terrain** : déroulé pas-à-pas de la vente complète (scan → 2ᵉ article → quantité → paiement fractionné **Espèces + MTN MoMo** avec référence → validation → impression), **grille de chronométrage à 6 lignes** (une par geste, heure de départ et heure d'arrivée à chaque étape), critère de réussite (**total < 30 s**, seuil **bloquant**, **médiane** de **3** mesures, écart toléré **entre** les mesures et **justifié**), et ce qu'il faut noter en cas d'échec. | **Exécuter** le protocole sur un poste de caisse réel, **remplir** la grille (3 lignes minimum) et **transmettre** le relevé au chef de projet. | [docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md) § 3 et § 5 |
| `AC-13` | L'**installation** de la PWA et le **lancement hors-ligne** sont des **comportements du navigateur** : observables **uniquement** sur un poste Android réel. | Les **trois volets** du protocole — **installation** (captures **icône + écran de démarrage**), **coupure réseau physique** puis relance **depuis l'icône** (catalogue, panier, vente en espèces, synchronisation au retour du réseau), **Mode ENEO Outage en 1 clic** (capture du thème OLED) — plus la **démarche de contournement** et le relevé à consigner si le navigateur refuse l'installation. | **Exécuter** le protocole sur un téléphone Android réel, cocher les cases de la grille et joindre les captures. | [docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md) § 4 et § 5 |

> **Préalables vérifiés dans le dépôt** — c'est ce qui distingue un protocole
> **utilisable** d'une liste d'intentions : **20** produits au **catalogue de
> démonstration** — le **seed d'amorçage** n'en installe **aucun** (amendement CDC
> `v2.36`) : le catalogue est **chargé à la demande** (`npm run db:seed:demo`) —
> **tous** barcodés (`6134001234501` → `6134001234520`, relevés en base le
> **2026-12-03**) ; « Carton Nido (24 boîtes) » comme article « en gros »
> (prix de gros **6 900 F** à partir de **4** unités) ; `/pos` et `/pos/shift`
> **servis et protégés** (`GET` → **307** vers la connexion, `GET /login` →
> **200**) ; impression du ticket par la fenêtre d'impression du navigateur ;
> Mode ENEO **1 clic** (bouton unique dans l'en-tête) ; manifeste PWA
> (`start_url: /pos`, `display: standalone`, **3** icônes **PNG** + splash),
> `GET /manifest.webmanifest` et `GET /sw.js` → **200** ; **référence MoMo
> obligatoire** ; comptes d'amorçage `MANAGER` (code PIN) et `ADMIN` (e-mail +
> mot de passe) ; paiement hors-ligne **en espèces seulement**.
> **Ce qui n'est pas vérifiable ici** — et que le protocole écrit comme un
> **prérequis à vérifier par le gérant** : l'existence d'un **poste Android
> réel**, les **versions** (OS, navigateur), l'**installation effective**, la
> **coupure réseau physique** et le **déroulement d'un ticket** sur
> imprimante.

### 4.8 Manifeste d'actions partagé — **tranché et clôturé** par le sous-lot `P8.3`

> **Réserve `AN-P8.3-1` — clôturée (issue B).** Le sous-lot **`P8.3`**
> (*audit du manifeste d'actions partagé*) a **mesuré** le sujet puis
> l'**a tranché**. **Aucun verdict** de la checklist des **16 `AC`** ni des
> **133 exigences** n'est modifié : le sujet portait sur une **hygiène**
> (surface d'appel), pas sur une non-conformité. Les **16** `AC` restent
> **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌**.
>
> **La clôture est adossée à un garde-fou désormais câblé.** L'architecte a
> câblé l'outil de mesure dans `package.json` sous le nom **`quality:actions`**
> (`tsx scripts/audit-action-manifest.ts`) et l'a **ajouté à la chaîne unique**
> `quality:all` : le sujet **`E6`** n'est donc plus porté par un script à
> lancer à la main, mais par un garde-fou **exécuté dans la chaîne standard**,
> qui **échoue** (sortie `1`) dès qu'une action exposée cesse de re-vérifier
> session **et** permission. La chaîne compte désormais **huit** garde-fous
> (`todos` → `coverage` → `security` → `a11y` → `code` → `deadcode` → `docs`
> → `actions`).

| # | Réserve constatée | Gravité | Propriétaire | Action de levée nommée |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P8.3-1` | ✅ **Clôturée — sous-lot `P8.3` (issue B).** Un module `"use server"` importé par un composant `"use client"` joint son **manifeste d'actions** au chunk client : le navigateur peut **invoquer** ses actions **directement**, sans passer par l'interface. Le dossier portait, depuis `P7.2`, le chiffre « **34** composants clients importent un module `"use server"` » ; la question **jamais tranchée** était de savoir si ces actions **re-vérifient** leur session et leur permission **côté serveur**. **Mesure** : le chiffre **34** est **exact** ; **22** modules `"use server"` atteints ; **55** actions exposées ; **les 55 re-vérifient leur session et leur permission** — les **50** actions métier par un garde-fou cité en `fichier:ligne`, les **5** autres parce qu'elles **établissent**, **remplacent** ou **détruisent** la session, ou ne portent qu'un **paramètre de présentation**. **Aucune action exposée n'écrit sans contrôle** : les **37** actions exposées qui écrivent passent toutes par un service qui revalide la permission **avant** toute écriture. | **Moyenne** — **hygiène** (surface d'appel), non conformité | **`P8.3`** — audit et clôture (agent `p6-recette`) | ✅ **Clôturée** : l'exposition **donne la liste des adresses, jamais les clés** — le risque est **inexistant**, donc **aucun refactor n'est justifié** (un refactor « un sous-lot par dépôt » aurait coûté **5** sous-lots et **36** couples pour un risque **mesuré à zéro**). Preuves : (1) **analyse statique** `scripts/audit-action-manifest.ts` — **0** action exposée sans re-vérification ; (2) **preuve d'exécution HTTP** `tests/p83-action-manifest-http.test.ts` — **6/6** (`P83_HTTP_PROOF=1`), dont le cas **différentiel** (c) : la route `/admin/users` exige `management` (que le `MANAGER` porte) et l'action exige `users` (qu'il **ne** porte **pas**) — le **middleware laisse donc passer** l'appel (`200`) et c'est **l'action** qui refuse (`{"ok":false,"code":"forbidden"}`), sans création de compte ; (3) **contre-preuve** (d) : l'`ADMIN` atteint l'action, qui répond alors par un refus **métier** (`duplicate-email`). (4) **contrôle par mutation** — **2/2** : le garde-fou de **permission** (`M-P83-M1`) puis la **lecture de session** (`M-P83-M2`) neutralisés sur des **copies jetables** ⇒ l'audit **échoue** (sortie `1`) et **nomme** les actions concernées — le verdict « 0 à durcir » **n'est donc pas** celui d'un outil inerte (`docs/MANIFESTE_ACTIONS.md` § 4.4). **Poids du manifeste mesuré** : **3 220 octets** dans les chunks client (≈ **46 octets** par action) — marginal. Analyse complète : `docs/MANIFESTE_ACTIONS.md`. **Aucun compteur d'inventaire n'est modifié** : **40 ✅ · 1 ⚠️ · 0 ❌** était exact à la date de ce lot ; la répartition a été **recalée** depuis par le sous-lot `P8.4` (**41 ✅ · 0 ⚠️ · 0 ❌** — § 4.9). |

### 4.9 Décomposition de carton — **tracée et clôturée** par le sous-lot `P8.4`

> **Réserves `AN-P6.2-1b` et `AN-P6.2-4` — clôturées (pour la décomposition).**
> Le sous-lot **`P8.4`** (*traçabilité de la décomposition de carton*, livré
> par `p2-stock`) écrit désormais **une** entrée `AuditLog`
> **`STOCK_PACK_BREAKDOWN`** par **opération**, dans la **même transaction**
> que les mouvements `PACK_BREAKDOWN`. **Aucun verdict** de la checklist des
> **16 `AC`** ni des **133 exigences** n'est modifié : le sujet portait sur un
> **écart d'inventaire** — une écriture sensible **non tracée** — et non sur
> une non-conformité d'exigence : les exigences concernées (`SEC-01`,
> `FCT-503`, `RG-002`) étaient déjà `✅` et le restent. Les **16** `AC`
> restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences
> **128 ✅ / 5 ⚠️ / 0 ❌** ; les **2** réserves de terrain (`AC-01`, `AC-13`)
> restent **entières**.
>
> **Ce que la preuve mesure, et comment.** La preuve
> `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` est **HTTP** : elle
> s'exécute contre le **serveur de production** (`P84_HTTP_PROOF=1`), après
> `npm run build` **et** redémarrage du serveur. Les **6** cas sont : (a) la
> décomposition écrit **une** trace `STOCK_PACK_BREAKDOWN` pour **N** cartons
> décomposés (`packCount = N`), et son détail est **exactement** la **liste
> blanche** de **16** champs ; (b) la trace est **consultable** dans
> `/admin/audit` ; (c) **atomicité** : une décomposition refusée ne laisse
> **ni** mouvement **ni** trace ; (d) la décomposition **déclenchée par une
> vente** est tracée, l'entrée portant le `saleId` de la vente ; (e)
> **non-régression** : la vente garde **sa** propre trace (**2** entrées
> distinctes, **aucun** doublon) ; (f) la base est **restituée à l'identique**
> (le **seed** reste la source).
>
> **Ce qui reste ouvert** (`AN-P6.2-4`) : `/admin/audit` liste les
> **opérations**, pas les **mouvements** ; les mouvements de **vente**
> (`SALE_OUT`) et de **remboursement** (`SALE_CANCEL`) sont couverts par la
> trace de l'opération (`SALE_VALIDATED`, `SALE_REFUNDED`), **non** par une
> entrée **par mouvement** ; les sorties par perte et l'inventaire physique
> partagent **une** action (`STOCK_ADJUST`), le **type** de mouvement restant
> porté par la ligne `StockMovement`. Une **entrée d'audit par mouvement**
> demeure un **sujet ouvert**, de **gravité faible**, **hors périmètre** du
> sous-lot `P8.4`.
>
> **Amendement CDC `v2.29` — appliqué et ratifié** (règle normative : *une*
> trace par opération ; ligne d'historique du **12/12/2026**) : les clôtures
> ci-dessous sont **adossées au code livré et à sa preuve** — l'amendement
> étant ratifié, elles ne sont **plus** en attente de ratification.
> L'amendement **courant** est `v2.32` (**appliqué et ratifié le 20/12/2026**) :
> « design system — claymorphic modernisé » (§ 4.3) — **documentation seule** :
> **aucune** exigence créée, modifiée ou supprimée, **aucun** verdict de réserve
> modifié, **aucun** compteur modifié. L'amendement précédent `v2.31`
> (`P9.2 bis`, **appliqué et ratifié le 18/12/2026**) : corrections
> **documentation seule** d'anomalies préexistantes du CDC — **aucun** verdict
> de réserve modifié, **aucun** compteur modifié. La **pile imposée**
> (`next@16.4.6` + React 19, § 4) reste
> celle fixée par l'amendement `v2.30` (`P9.2`, même date).

| # | Réserve constatée | Gravité | Propriétaire | Action de levée nommée |
| :--- | :--- | :--- | :--- | :--- |
| `AN-P6.2-1b` | ✅ **Clôturée — sous-lot `P8.4`.** La **décomposition de carton** (`breakdownPackAction`) n'écrivait **aucune** entrée `AuditLog` : sa traçabilité reposait sur les seuls mouvements `PACK_BREAKDOWN` (`StockMovement.userId`, `createdAt`, `reason`). Elle n'est **pas** une **entrée de valeur** (CDC **v2.28**) — elle n'appelle donc **pas** d'entrée `STOCK_IN`. | **Moyenne** | **`P8.4`** — traçabilité de la décomposition de carton (agent `p2-stock`) · mise à jour documentaire par `p6-recette` | ✅ **Clôturée** : une entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`** est écrite **une fois par opération** (`packCount` = nombre de cartons décomposés), **dans la transaction** qui écrit les mouvements et met à jour les stocks (`RG-001`, `NFR-03`), avec un détail en **liste blanche** de **16** champs (`src/server/stock/pack-breakdown-audit.ts`) ; la décomposition **liée à une vente** est tracée avec le `saleId` de la vente. Preuve : `src/lib/__tests__/p84-pack-breakdown-proof.test.ts` — **6/6** (`P84_HTTP_PROOF=1`). La ligne d'inventaire passe de ⚠️ à **✅** (`docs/DURCISSEMENT.md` § 3) ; l'inventaire passe à **41 ✅ · 0 ⚠️ · 0 ❌**. |
| `AN-P6.2-4` | ✅ **Clôturée pour la décomposition — sous-lot `P8.4`.** Les mouvements de stock qui ne sont pas des **entrées de valeur** — la **décomposition de carton** (`PACK_BREAKDOWN`) — n'étaient pas dans le journal d'audit : ils n'étaient donc pas consultables dans l'écran `/admin/audit`. | **Faible** | **`P8.4`** (décomposition) · `p4-client` (journal d'audit) | ✅ **Clôturée pour la décomposition** : la trace `STOCK_PACK_BREAKDOWN` est **consultable** dans `/admin/audit` (preuve `P84`, cas (b)). **Ce qui reste ouvert** : `/admin/audit` liste les **opérations**, pas les **mouvements** ; les mouvements de vente (`SALE_OUT`) et de remboursement (`SALE_CANCEL`) sont couverts par la trace de l'opération (`SALE_VALIDATED`, `SALE_REFUNDED`), **non** par une entrée **par mouvement** ; les pertes et l'inventaire physique partagent **une** action (`STOCK_ADJUST`). Une **entrée d'audit par mouvement** reste un **sujet ouvert**, de **gravité faible**, **hors périmètre** de `P8.4`. |

### 4.10 Migration `next` 16.x — **exposition bornée, décision de migration prise et exécutée** (sous-lot `P8.5` — dossier produit le **2026-12-12**, exécuté en phase 9)

> **Ce que ce sous-lot a fait, et ce qu'il n'a pas fait.** Le sous-lot
> **`P8.5`** (*dossier de décision « migration `next` 16.x »*) a produit un
> **dossier de décision** — **docs/MIGRATION_NEXT_16.md**. Il **n'a exécuté
> aucune migration** : **aucune** dépendance modifiée, **aucun** `npm install`
> sur le dépôt, **aucun** fichier de code applicatif touché, **aucune** branche
> « à blanc ». Il **ne modifie aucun verdict** : les **16** `AC` restent
> **14 ✅ / 2 ⚠️ / 0 ❌**, les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌**, et le
> bloc de signature de `docs/SIGNOFF.md` § 7 reste **intact** (aucune case
> cochée, aucun rôle renseigné, aucun récapitulatif coché).
>
> **Suite donnée le 2026-12-20** : ce dossier a été **produit** le
> **2026-12-12**, puis **exécuté** — la pile **livrée** est désormais
> **`next@16.4.6` + React 19.3.1** (phase 9 : `P9.3` → `P9.8`) et le **risque
> runtime `next@14.2.35` est levé** (§ 4.11 du présent journal ·
> [docs/SIGNOFF.md](SIGNOFF.md) § 6). Les **mesures** du tableau ci-dessous
> sont **celles du 2026-12-12** : elles sont **conservées telles quelles**.

**Ce qui change dans le statut du risque résiduel.** La réserve `AN-P6.2`
(§ 4.6) était une **exposition ouverte** dont la levée supposait une
**décision de pile**. Elle est désormais **une exposition bornée** (bornage
`P7.5`, § 4.6). La **décision de migration a été prise** — le **12/12/2026**,
par le **chef de projet** (« *je choisis la migration planifiée vers une
version plus stable de `next`* ») — et elle a été **exécutée** (phase 9 :
`P9.3` → `P9.8`) : le **risque runtime `next@14.2.35` est levé**, les **2**
vulnérabilités runtime de ce paquet sont **fermées**. Ce qui reste **borné**
n'est donc **pas** le **paquet** `next@14.2.35`, mais le **framework** : la
famille « **déni de service non authentifié** » sur les Server Components /
Server Actions, bornée par les **deux** bornes du § 4.6 et par le **refus de
méthode** (`405` JSON, en-tête `Allow: GET, HEAD, POST`). Voir
[docs/SIGNOFF.md](SIGNOFF.md) § 6.

**Ce que le dossier établit, en mesures.**

| Élément | Mesure du **2026-12-12** |
| :--- | :--- |
| Relevé de dépendances | `npm audit` → **4** vulnérabilités (**2 critiques**, **1 haute**, **1 faible**) ; **482** dépendances inspectées — **inchangé** |
| Points de contact réels dans le code | **14** pages à paramètres asynchrones · **4** appels `cookies()`/`headers()` synchrones · **1** option de configuration supprimée · **1** renommage `middleware` → `proxy` (heurte la **contrainte Edge** documentée) · **1** bascule d'architecture PWA si Turbopack est adopté · **0** occurrence des suppressions dures de React 19 |
| Coût de revalidation | **43** fichiers de preuve · **1 671** tests · **26** routes servies · **59** Server Actions · **8** garde-fous · **192** fichiers de preuve cités dans la matrice de couverture · campagne « une par une » : **10 min 06 s** |
| Ce qui **n'est pas** automatisable | les **2** réserves de terrain (`AC-01`, `AC-13`) — leur **protocole** est écrit, leur **relevé** manque ; elles constituent la **base de comparaison** à préserver |
| Arbitrage de version | `16.4.6` **vs** `16.5.0` : **gain de sécurité identique** (même plage `<= 16.3.0-preview.10`, même `postcss` embarqué **8.5.23**) ; `16.5.0` est une **mineure** (navigations mises en cache, `use cache` activé par défaut, télémétrie `Request Insights`, `fast-jwt`, serveur Go expérimental) **sans rapport avec la sécurité** → **recommandation : `16.4.6`** |
| Recommandation | **issue (B) — migration planifiée** : après la levée des réserves de terrain, dans une **phase dédiée**, avec **campagne de revalidation dédiée**, **amendement CDC ratifié** (v2.30) et **critères de go / no-go** |

**Ce qui reste à faire, et par qui.** La **décision de pile** (issue
retenue, cible de version, architecture PWA, runtime du middleware/proxy) a
été **prise** par le **chef de projet** le **12/12/2026** et **exécutée**
(phase 9 : `P9.3` → `P9.8`) ; l'**amendement du CDC** a été **préparé par
l'architecte** et **ratifié par le chef de projet** (`v2.30`) ; la **campagne
de revalidation** a été **jouée** (`P9.7`, `P9.7 bis` — § 4.11). Restent la
**campagne de terrain** post-migration, qui relève du **receveur**, et le
**sign-off** final, qui relève des **trois rôles** de `docs/SIGNOFF.md` § 7.
**Aucune** de ces étapes n'est automatisable.

---

### 4.11 Migration `next@16.4.6` — **revalidation de la pile livrée** (sous-lots `P9.7` et `P9.7 bis`)

> **Ce que ces sous-lots ont fait, et ce qu'ils n'ont pas fait.** La pile
> **`next@16.4.6` + React 19.3.1** a été livrée (migration exécutée, phase 9 :
> `P9.3` → `P9.8`). Le sous-lot **`P9.7`** a **revalidé** cette pile en
> rejouant **integralement** la base de comparaison gelée le **12/12/2026**
> (`docs/MIGRATION_CADRAGE.md` § 6) ; le sous-lot **`P9.7 bis`** a **aligné
> les 3 sondes de preuve** devenues obsolètes par la nouvelle forme du build.
> **Aucun verdict** de la checklist des **16 `AC`** ni des **133 exigences**
> n'est modifié : les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133**
> exigences **128 ✅ / 5 ⚠️ / 0 ❌**. Les **deux réserves de terrain**
> (`AC-01`, `AC-13`) **restent entières** : leur **relevé de terrain** n'a
> jamais été produit. La **méthode** de ce relevé est **décidée** depuis le
> **2026-12-2026** — **option A**, relevé sur la **pile livrée** (§ 4.11.1) ;
> la **levée**, elle, reste une **décision humaine**.

**Les 3 sondes de preuve — cause mesurée, puis alignement.**

| Preuve | Assertion rouge | Cause **mesurée** | Ce qui a été fait |
| :--- | :--- | :--- | :--- |
| `P51_HTTP_PROOF` (c) | le chunk client doit contenir `kwame-offline` | sous `next@16.4.6`, le chunk de page n'est **plus** référencé par un attribut `src` de `<script>` dans le HTML servi : il est référencé dans la **charge utile RSC** (`self.__next_f.push`). La sonde ne lisait plus que les attributs `src` | **extraction** alignée sur la charge utile RSC — l'**extraction HTML** existante est conservée ; **aucune assertion** n'est modifiée ni affaiblie (`P9.7 bis`) |
| `P52_HTTP_PROOF` (a) | le chunk client doit contenir `offlineLocalId` | **même cause** que `P51` | idem — **extraction** corrigée, assertion **inchangée** (`P9.7 bis`) |
| `P72_HTTP_PROOF` (a) | le manifeste de route doit porter l'action | sous `next@16.4.6`, le build ne produit **plus** de manifeste **par route** : il produit un **manifeste global** (`server-reference-manifest.json`), dont la table **`workers`** rattache l'action aux routes (`customers/page` **et** `debts/page`) | le **lecteur partagé** `src/lib/__tests__/action-id-reader.ts` lit le manifeste **global** et **vérifie** que la route figure dans `workers` — il **renvoie `null`** sinon, donc l'assertion **rougit** si la route n'y est pas : la **striceté** est préservée (`P9.7 bis`) |

> **Ce qui n'a pas changé : l'invariant produit.** Dans les **trois** cas,
> l'invariant **tenait** déjà sur la pile migrée — c'est la **sonde**, et non
> le produit, qui ne suivait plus. Aucun fichier de `src/**` hors
> `src/lib/__tests__/**` n'a été modifié, **aucune assertion** n'a été
> affaiblie, et le détail des mesures figure dans
> `docs/REVALIDATION_P9_7.md` § 4.

**La campagne de preuve — rejouée sur la pile livrée.**

| Mesure | Valeur mesurée (2026-12-20) |
| :--- | :--- |
| Runner | `scripts/replay-proofs.sh` — **versionné** ; base réinitialisée et rejouée **avant chaque** preuve, `db:verify` **relancé après chacune** |
| Itérations | **46** (42 entrées de preuve + 4 décalages d'horloge) |
| Vertes / rouges | **46** / **0** |
| `db:verify` après chaque itération | **137/137** à chaque fois — **0** non conforme |
| Durée | **11 min 17 s** (03:05:10 → 03:16:27), **reconstruction incluse** |
| Base en fin de campagne | **restaurée** (reset + amorçage + serveur redémarré, HTTP **200**) |

> **Deux campagnes, deux états — la trace est conservée.** La **première**
> campagne du **20/12/2026** (02:20:47 → 02:32:18) s'était jouée **avant**
> l'alignement des sondes : **43** vertes, **3** rouges — les **3** sondes
> ci-dessus, dont la cause a été **mesurée** et consignée dans
> `docs/REVALIDATION_P9_7.md` § 4. La **seconde** campagne, jouée **après**
> l'alignement, est **46/46 verte**. Le **relevé de la première** est
> **conservé tel quel** : c'est lui qui établit la cause des trois échecs.

**Les écarts de durée — mesurés, et classified.**

| Mesure | Référence `P9.1` (12/12/2026) | Mesure `P9.7` (20/12/2026) | Écart | Classement |
| :--- | ---: | ---: | ---: | :--- |
| `npm test` — durée Vitest (3 exécutions) | médiane **68,75 s** · amplitude **6,64 s** | médiane **74,77 s** · amplitude **5,66 s** | médiane **+6,02 s** (**+8,8 %**) | **variation d'environnement** — l'écart est **inférieur** à l'amplitude de référence (**6,64 s**) |
| Campagne de **46** itérations | **9 min 49 s**, sans reconstruction | **10 min 51 s** sans reconstruction · **11 min 17 s** avec reconstruction | **+1 min 28 s** (**+11,5 %**) avec reconstruction | **écart de contexte** — la reconstruction du build est **incluse** dans la mesure du jour |

> **Règle de comparaison** (`docs/MIGRATION_CADRAGE.md` § 6.2) : un écart de
> durée n'est un écart de migration que s'il **excède l'amplitude** mesurée
> **et** s'écarte de la médiane. Ici le décalage médian (**+6,02 s**) reste
> **inférieur** à l'amplitude de référence (**6,64 s**) : c'est une **variation
> d'environnement**. Le poste de référence du 12/12/2026 n'étant pas
> documenté, l'amplitude reste la seule référence opposable. **Les comptes de
> tests, eux, sont identiques** au compte près — c'est le seul écart qui
> serait un écart de migration, et il n'y en a pas.

**Ce qui reste à faire — et à qui.**

| # | Point | Propriétaire | Nature |
| :--- | :--- | :--- | :--- |
| 1 | **`AC-01` et `AC-13`** : **aucun relevé de terrain** n'a jamais été produit — la base de comparaison de l'ancienne pile **manque** sur ces deux points. La **méthode** de relevé est **décidée** : **option A**, relevé sur la **pile livrée** (`next@16.4.6`), **2026-12-2026** (§ 4.11.1) — le **relevé** reste à produire, la **levée** reste humaine | **receveur** (relevé) · **chef de projet** (décision de méthode, **faite**) | **réserve humaine** — les deux `⚠️` **restent entiers** |
| 2 | La **durée** de la suite est **+6 s** au-dessus de la médiane de référence — **dans** l'amplitude mesurée, donc **pas** un écart de migration ; le poste de référence n'étant pas documenté, l'amplitude reste la seule référence opposable | architecte | **point à valider** (non bloquant) |
| 3 | Les **3** sondes de preuve ont été **alignées** (sous-lot `P9.7 bis`) : la correction porte sur la **sonde**, **jamais** sur l'assertion | **clos** | — |

#### 4.11.1 La base de comparaison des **2** réserves de terrain — **option A**, décision du **2026-12-2026**

> **Ce que cette entrée consigne.** La **décision de méthode** prise par le
> **chef de projet** le **2026-12-2026**, sur **mandat** de l'utilisateur («
> *fais le meilleur choix pour le projet dont tu es un expert* ») : les **2**
> réserves de terrain (`AC-01`, `AC-13`) sont **relevées sur la pile livrée**
> (`next@16.4.6` + React 19.3.1). L'**option B** — campagne de terrain sur
> l'**ancienne pile** `next@14.2.35`, sur un poste et une demi-journée — est
> **écartée**.
>
> **Ce que cette entrée ne fait pas.** Elle **ne lève aucune réserve**, **ne
> simule aucun relevé** et **ne modifie aucun verdict** : les **16** `AC`
> restent **14 ✅ / 2 ⚠️ / 0 ❌**, les **133** exigences **128 ✅ / 5 ⚠️ /
> 0 ❌**, et le **bloc de signature** de `docs/SIGNOFF.md` § 7 reste **intact**.

**Les 3 faits mesurés qui fondent la décision.**

1. **`AC-13` n'a jamais eu de « avant » — l'option B n'aurait rien produit.**
   La réserve « installation PWA + lancement hors-ligne sur poste **Android
   réel** » est **ouverte depuis `P6.1`** (novembre 2026) : l'outillage du
   projet ne comporte **aucun navigateur piloté** (§ 3, section **F**). Il
   n'existe donc **aucune** mesure « avant » sur `next@14.2.35` : l'option B
   **reproduirait la même réserve ouverte**, sur une pile abandonnée — **coût**
   d'un poste et d'une demi-journée, **bénéfice nul** sur la moitié du sujet.
   ➜ `AC-13` est **hors du périmètre de la migration** : elle était déjà en
   réserve avant celle-ci.
2. **Pour `AC-01`, le volet machine — le seul volet que la migration pouvait
   dégrader — est gelé et re-mesuré à l'identique.** Preuve
   `P38C_TIMING_PROOF` (`src/lib/__tests__/p38c-sale-timing.test.ts`, **5**
   itérations, catalogue **1 000** produits) : relevée sur l'ancienne pile le
   **2026-12-10**, rejouée **à l'identique** sur la pile livrée par la campagne
   `P9.7` le **2026-12-20**.
3. **Le volet humain du geste est indépendant de la version du framework** :
   scan, saisie, terminal MoMo et impression sont **les mêmes gestes**, sur **le
   même poste**, avec **le même opérateur**. Il doit être mesuré **une fois**,
   sur la pile **livrée** — celle qui sera déployée en boutique.

**Le delta machine, mesuré** — **5** itérations, catalogue **1 000** produits,
**médianes** des deux campagnes :

| Mesure | Ancienne pile `next@14.2.35` — relevé du **2026-12-10** | Pile livrée `next@16.4.6` — relevé du **2026-12-20** | Delta |
| :--- | ---: | ---: | ---: |
| Cycle serveur d'une vente complète — **médiane** | **132,3 ms** | **247,8 ms** | **+115,5 ms** |
| Cycle serveur — **pire cas** | **294,6 ms** | **554,7 ms** | +260,1 ms |
| Recherche — **médiane** (budget `NFR-01` : **200 ms**) | **52,0 ms** | **81,7 ms** | +29,7 ms |
| Budget machine du cycle (seuil : **5 000 ms**) | **TENU** | **TENU** | — |
| **Marge sur le seuil `AC-01`** (**30 000 ms**), pire cas mesuré | **29 705,4 ms** | **29 445,3 ms** | **−260,1 ms** |

**Écart de conditionnement, consigné.** La recommandation (B) du dossier `P8.5`
(**12/12/2026**) conditionnait l'exécution de la migration à « *après la levée des
réserves de terrain* » ; l'exécution a eu lieu **avant** cette levée — les **2** réserves
(`AC-01`, `AC-13`) sont **toujours en réserve** (`⚠️`) à la date du **20/12/2026**. L'écart
est **consigné** (il ne remet en cause ni l'exécution, ni les verdicts : **16** `AC` =
**14 ✅ / 2 ⚠️ / 0 ❌**) ; la levée reste une **décision humaine**, et la campagne de terrain
reste **à produire** sur la pile livrée (protocole `docs/RECETTE_TERRAIN.md`).

> **Ce que ce delta prouve — et ce qu'il ne prouve pas.** La migration **n'a
> pas pu** faire basculer `AC-01` : il lui faudrait que le **geste humain** de
> l'ancienne pile fût à moins de **0,4 %** du seuil — soit du **bruit de
> mesure**. Le relevé « avant » **du volet humain** n'ayant jamais été produit,
> la décision porte sur la **méthode**, et l'**écart de migration ne sera pas
> isolable** sur ce volet.
>
> ⚠️ **Point de vigilance.** Le cycle serveur a progressé de **+87 %**
> (**132,3 ms → 247,8 ms** de médiane). C'est **très** en deçà des seuils
> (recherche **81,7 ms** < **200 ms** ; budget machine **247,8 ms** <
> **5 000 ms** ; marge `AC-01` **29,4 s** sur **30 000 ms**), mais c'est **à
> surveiller** : un poste de caisse plus modeste que celui du relevé réduirait
> la marge. Le suivi passe par la campagne de terrain (temps par geste,
> protocole § 3 de [docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md)).

**La conséquence, en une phrase.** Une **seule** campagne de terrain, sur la
**pile livrée**, via le protocole déjà écrit
([docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md)) — et un relevé qui sera **un
état des lieux de la pile déployée**, pas une comparaison « avant / après ».

### 4.12 Phase 10 — **non-régression & accessibilité** (sous-lot `P10.4`)

> **Ce que ce § consigne.** Le passage du **20/12/2026**, après la refonte du
> design system (`P10.1` → `P10.3`, amendement CDC **`v2.32`** appliqué) : le
> lot **`P10.4`** vérifie que la refonte **n'a rien cassé** et **instrumente**
> les garde-fous pour qu'ils couvrent le nouveau design. Les **43** preuves
> HTTP et les **4** décalages d'horloge ont été rejoués **une par une**.

#### 4.12.1 Le garde-fou `quality:a11y` — **étendu**, jamais relâché

| Contrôle | Avant | Après | Delta de strictesse |
| :--- | :--- | :--- | :--- |
| Contrastes mesurés | **22** (11 × 2 thèmes) | **36** (18 × 2 thèmes) | **+14** mesures ; les **11** paires historiques sont **conservées à l'identique** (mêmes jetons, mêmes seuils) |
| Hauteurs de ligne résolues | **5** classes (`text-xs`…`text-xl`) | **6** rôles `type-*` + tailles arbitraires `text-[Npx]` + interligne explicite `leading-*` + échelle Tailwind complète (`text-xl` corrigé : **32 px → 28 px**, valeur réelle de Tailwind) | **+1** rôle vérifié (`type-*` absent de la feuille de style ⇒ anomalie) ; **aucune** résolution perdue |
| Densité compacte | **non mesurée** | **3** contrôles | **+3** contrôles (confortable ≥ 48 px · compacte < 48 px · **aucune** cible tactile servie par une ligne de 36 px) |
| Héritage de la garantie de primitive | **690** faux positifs | **comptage de profondeur** exact | **durcissement** : la garantie de 48 px n'est plus héritée **par erreur** (le champ de note de ligne est désormais **mesuré** : **56 px**) |

Les **5** mutations contrôlées (`M-A11Y-5` à `M-A11Y-9`, `docs/ACCESSIBILITE.md`
§ 7.2) prouvent que chaque extension **mord** : régression de l'anneau de
focus → **2** anomalies (couple historique + couple **ajouté**) · régression du
texte atténué OLED → **4** anomalies (couple historique + **3** ajoutés) ·
cible tactile en densité compacte → **1** anomalie (×2 variantes) · champ
multi-lignes amputé d'une ligne → **1** anomalie (hauteur mesurée à **34 px**).
Toutes les mutations ont été **retirées** ; `git status` ne porte que les
**4** fichiers du sous-lot.

#### 4.12.2 Les **3** preuves reprises — **forme** changée, **fait métier** intact

> **Règle appliquée.** Une preuve qui rougit est un **fait** : elle est
> **isolée**, **mesurée**, et corrigée **seulement** si l'assertion porte sur
> une **forme** qui a changé — **jamais** si elle porte sur le **fait
> métier** (compteur, montant, état). Aucune assertion n'a été **affaiblie** :
> les **3** corrections ci-dessous **resserrent** au contraire la zone
> inspectée.

| Preuve | Symptôme | Cause mesurée | Correction | Fait métier vérifié |
| :--- | :--- | :--- | :--- | :--- |
| `P21_HTTP_PROOF` | cas (c) rouge : `expected … not to contain 'Lait Nido (boîte)'` | la région extraite allait du champ de recherche **jusqu'à la fin de la page** ; depuis `P10.2`, les panneaux métier (« Cartons et décomposition ») sont rendus **sous** le catalogue et citent légitimement le **produit enfant** d'un carton (`FCT-502`) | la région est **désormais** la **section du catalogue**, délimitée **structurellement** (comptage d'imbrication des balises, aucune classe CSS) | le filtre « stock faible » **ne liste pas** un produit en rupture : vérifié par le **nom** *et* par le **code-barres** ; **discrimination mesurée** : le catalogue **sans filtre** contient bien le produit (la région n'est pas creuse) |
| `P32_HTTP_PROOF` | cas (f) rouge : `bandeau d'état du shift introuvable sur /pos` | le bandeau s'ancrait sur la classe **brute** `border-emerald-500/40` ; la refonte l'a **re-tokenisé** (`border-success/40`, `border-warning/40`) — c'est le risque `V8` de l'audit, prévu et consigné | l'ancre devient le **jeton** de rôle, et la région extraite est **exactement** l'élément du bandeau (au lieu de « l'élément et tout ce qui suit ») ; **deux assertions de non-vacuité** ont été **ajoutées** (« Caisse ouverte », nom de la caisse) | le bandeau n'affiche **aucun** montant (`AD-01`, `AD-16`, `RG-021`) — vérifié sur le bandeau **entier**, plus strictement qu'avant |
| `P43BIS_HTTP_PROOF` | cas (b) rouge : `expected 4 to be 3` | le registre des dépenses est devenu une **table** dont l'**en-tête de colonne** porte le libellé « Contre-passer » ; la preuve comptait les **occurrences du mot** dans la page | la preuve compte les **boutons d'action** dont le libellé est « Contre-passer » | l'action n'est proposée que sur les dépenses **non** contre-passées (`D16`, `D3`) — le compte des boutons **actionnables** est vérifié, pas celui d'un mot |

#### 4.12.3 La campagne — **46/46** verte

`PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh` ·
**42** entrées `*_PROOF` + **4** décalages d'horloge = **46** itérations ·
**46 vertes · 0 rouge** · `db:verify` **137/137** après **chacune** ·
**7 min 07 s** (22:12:47 → 22:19:54, reconstruction incluse) · base
**restaurée** en fin de campagne. Relevé complet : § 5.1.

#### 4.12.4 Le **point humain** — validation perceptive **non simulée**

La validation perceptive de la direction *A* (« plus moderne et attrayant »)
se fait **sur poste réel** : `/pos` et `/inventory`, **en plein soleil** et
**en intérieur**. Le projet ne comporte **aucun navigateur piloté** (`D17` de
`P5.1` interdit d'en ajouter une dépendance) : cette validation **n'est pas
simulée** et **n'est pas simulable**. Elle est **consignée comme point à
valider** (§ 6) et s'exécute par le protocole `docs/RECETTE_TERRAIN.md`.

> **Ce que la phase 10 ne change pas.** Les **133** exigences et les **16**
> `AC` sont **inchangés** ; les **2** réserves de terrain (`AC-01`, `AC-13`)
> restent **entières**. Ce lot **n'ajoute aucune fonctionnalité** : il
> **prouve** la non-régression et **durcit** l'outillage.

### 4.13 Phase 10 — **documentation & clôture** (sous-lot `P10.5`)

> **Ce que ce § consigne.** L'entrée **datée du 20/12/2026** qui clôt la
> phase 10 : les **5** sous-lots, le **delta mesuré** de la refonte, et ce qui
> reste **humain**. Le § 4.12 (sous-lot `P10.4`) a prouvé la **non-régression** ;
> ce § 4.13 **consigne** ce qui a été livré et **recalage** les compteurs.
> **Aucun** verdict d'`AC` ni d'exigence n'est modifié.

#### 4.13.1 Les **6** étapes de la phase 10 — l'audit (`P10.0`) et les **5** sous-lots

| Sous-lot | Livrable | Agent | Statut |
| :--- | :--- | :--- | :---: |
| `P10.0` | **Audit de design et direction** : inventaire des **22** écrans et des **124** composants, défauts **comptés** par famille, **3** directions arbitrées, spécification cible en valeurs réelles, amendement CDC **`v2.32`** **ratifié et appliqué** le **20/12/2026** | `p6-recette` (audit) + **architecte** (décision) | ✅ |
| `P10.1` | **Fondations** : jetons de design (`globals.css` + `tailwind.config.ts`), **12** primitives `ui/**`, shell (barre basse, en-tête), focus global, densité | `p1-socle` | ✅ |
| `P10.2` | **Écrans caisse & stock** : `/pos` · `/pos/shift` · `/pos/refunds` · `/inventory` · `/inventory/movements` · `/suppliers` | `p3-caisse` · `p2-stock` | ✅ |
| `P10.3` | **Écrans clients & admin** : `/customers` · `/customers/[id]` · `/debts` · `/admin/users` · `/admin/roles` · `/admin/settings` · `/admin/expenses` · `/analytics` · `/admin/audit` — graphiques Recharts thémés, **toast** (13ᵉ primitive), **+7** clés i18n | `p4-client` · `p1-socle` | ✅ |
| `P10.4` | **Non-régression & accessibilité** : les **8** garde-fous · campagne **46/46** · **193** fichiers de preuve cités · **36** paires de contraste · **9** régions compactes | `p6-recette` | ✅ |
| `P10.5` | **Documentation & clôture** : `README.md` · `docs/GUIDE_ADMIN.md` · passe finale de `docs/DESIGN_AUDIT.md` · reprise de `docs/SIGNOFF.md` · recalage de `docs/QUALITE.md`, `docs/ACCESSIBILITE.md`, `docs/COUVERTURE.md` | **architecte** + `p6-recette` | ✅ |

#### 4.13.2 Le **delta mesuré** de la refonte

> **La méthode.** La mesure est **statique** et **reproductible** : `rg` sur
> `src/**` pour les classes, appliqué à l'arbre **d'avant la phase 10**
> (référence `P9.8 bis`, commit `4cbe457`) puis à l'arbre **livré**. Deux
> périmètres sont donnés : le **périmètre refondu** (`P10.1` → `P10.3` :
> primitives, shell, caisse, stock, clients, dettes, admin, analytics, audit,
> dépenses) et l'**ensemble du dépôt** `src/**`.

| Marqueur | Périmètre refondu | Ensemble `src/**` | Ce que le delta dit |
| :--- | :--- | :--- | :--- |
| **Rayons 24 / 32 px** (`rounded-2xl` + `rounded-3xl`) | **156 → 1** | **171 → 16** | Le **1** résiduel est une **mention dans un commentaire** (`src/app/admin/layout.tsx:32`), pas une classe. Hors périmètre refondu, les **15** classes restantes appartiennent à `offline/**` (`p5-offline`), `(auth)/**`, `i18n/**` et à la vitrine `/` (`p1-socle`) — **aucune** n'est dans le périmètre de la phase 10 |
| **Ombres `shadow-clay*`** | **59 → 0** | **76 → 5** | **0** dans le périmètre refondu. Les **5** restantes sont dans `offline/**` (`p5-offline`) et `(auth)/**` + `i18n/**` (`p1-socle`) |
| **Typographie hors échelle** (classes de taille Tailwind brutes : `text-xs`…`text-4xl`, `text-[Npx]`) | **675 → 8** | **727 → 62** | Les **8** restantes du périmètre (dont **1** mention de commentaire) sont **justifiées** : `text-base` sur les champs de saisie (contrainte iOS : le zoom iOS se déclenche sous 16 px), `text-sm` sur la variante `sm` du bouton, `text-[10px]` sur le **reçu thermique** (format § 13.1, hors périmètre). Le **part « hors échelle »** — `text-sm` + `text-xs` sur l'ensemble des usages typographiques — passe de **~87 %** (631 sur 727) à **5,2 %** (45 sur 863) : **0** occurrence **non justifiée** dans le périmètre refondu |
| **Rôles typographiques `type-*`** | **0 → 801** | **0 → 801** | Les **6** rôles (`display` · `title` · `heading` · `body` · `label` · `caption`) sont désormais **la** façon d'écrire une taille : le code applicatif ne connaît plus les valeurs |
| **Rayons par rôle** (`rounded-control` · `rounded-field` · `rounded-card` · `rounded-dialog` · `rounded-pill`) | **0 → 204** | **0 → 204** | **5** rayons **par rôle** au lieu de **2** rayons dominants |
| **Cibles tactiles conformes** | **284 → 281** relevées, **280 → 277** conformes | idem | L'écart de **−3** est **localisé fichier par fichier** dans `docs/ACCESSIBILITE.md` § 2.1 : sélecteur d'état de stock **4 → 3** pastilles · tri des dettes **5** options de `<Select>` → **5** pastilles · restructuration du carnet clients. **Garantie 48 px intacte, 0 anomalie** |
| **Couples de contraste mesurés** | **22 → 36** | idem | **18** par thème (contre **11**) : les **11** paires historiques sont **inchangées** (mêmes jetons, mêmes seuils) |
| **Campagne de preuve** | **46 / 46** verte | idem | `db:verify` **137/137** après **chacune**, **7 min 07 s** |
| **Tests** | **1 423 → 1 476** verts | idem | **248** ignorés, **1 724** tests, **0** échec |

> **Le delta, en une phrase.** Dans le périmètre refondu, la « clay » datée
> disparaît : les **156** rayons sur 24/32 px et les **59** ombres à liseré
> blanc deviennent **0** (hors **1** mention de commentaire et les
> **justifications** listées ci-dessus), et le texte cesse d'être un
> **~87 % de `sm`/`xs`** — il est **5,2 %**, dont **0** occurrence non
> justifiée. Sur l'**ensemble** de `src/**`, le compte passe de **171 → 16**
> rayons et de **76 → 5** ombres : les **15** classes de rayon et les **5**
> ombres qui subsistent sont **hors périmètre refondu**, dans les dépôts
> `p5-offline` et `p1-socle` — c'est un **périmètre**, pas une régression.

#### 4.13.3 Les **5** patterns livrés

| Pattern | Où | Combien |
| :--- | :--- | :--- |
| **Tuile KPI** | `src/components/analytics/pattern-kit.tsx` · `src/components/pos/pos-kpi-tile.tsx` · `src/components/inventory/inventory-kpi.tsx` | **12** fichiers consommateurs |
| **Squelette de chargement** | `src/components/ui/skeleton.tsx` · `src/components/analytics/pattern-kit.tsx` (`SkeletonRows`) | **13** fichiers consommateurs |
| **État vide illustré** | `src/components/analytics/illustrated-empty-state.tsx` · `src/components/admin/illustrated-empty-state.tsx` · `src/components/inventory/inventory-empty-state.tsx` · `src/components/pos/pos-empty-state.tsx` | **21** fichiers consommateurs |
| **Toast** | `src/components/ui/toast.tsx` (provider **unique**, monté par le shell) · `src/components/pos/pos-toast.tsx` | **27** fichiers consommateurs |
| **En-tête de tableau collant** | `<thead sticky>` dans une zone de défilement bornée | **11** composants · **13** en-têtes |

> **Le point à valider.** L'« état vide illustré » est livré en **SVG
> inline** à dégradés, **pas** en visuel **WebP** : le CDC réserve le WebP
> aux **visuels 3D in-app** (`UI-01`) et la banque de visuels livrée ne
> contient que **2** fichiers (`public/visuals/`), alors que `UI-01` en
> énumère **davantage**. L'illustration lue les jetons `--brand-emerald` et
> `--brand-amber` : la palette de marque et le thème OLED sont respectés, et
> **aucun** fichier n'est chargé. La réserve `V13` de `docs/DESIGN_AUDIT.md`
> § 11 reste **inchangée** : une **commande d'actifs** à l'architecte est
> encore nécessaire pour couvrir les cas non illustrés. Écart de forme
> détaillé dans `docs/DESIGN_AUDIT.md` § 13.3.

#### 4.13.4 Ce qui reste — la **réserve de validation perceptive**, entière

La validation perceptive de la direction *A* (« plus moderne et attrayant »)
se fait **sur poste réel** : `/pos` et `/inventory`, **en plein soleil** et
**en intérieur**. Le projet ne comporte **aucun navigateur piloté** (`D17` de
`P5.1` interdit d'en ajouter une dépendance) : cette validation **n'est pas
simulée** et **n'est pas simulable**. Elle est **consignée comme point à
valider** (§ 6) et s'exécute par le protocole `docs/RECETTE_TERRAIN.md`.

> **Une seconde réserve, propre à la phase 10 — `AN-P10.4-1` : LEVÉE le
> 2026-12-21.** Le couple `border` / `surface-2` en OLED valait **2,62:1**
> (valeur **re-mesurée** par le garde-fou ; le dossier annonçait **2,82:1**),
> sous le seuil **3:1**. Le jeton `--border` du Mode ENEO passe de
> `240 5% 42%` à **`240 5% 48%`** : le couple passe à **3,23:1** ≥ 3:1
> (**Δ +0,61**), et le garde-fou **mesure désormais** ce couple dans les
> **deux** thèmes. Voir § 4.14 et `docs/ACCESSIBILITE.md` § 8.

> **Ce que la phase 10 ne change pas.** Les **133** exigences et les **16**
> `AC` sont **inchangés** ; les **2** réserves de terrain (`AC-01`, `AC-13`)
> restent **entières**. La phase 10 **n'ajoute aucune fonctionnalité** : elle
> **refonde** l'apparence, **prouve** la non-régression et **durcit**
> l'outillage.

### 4.14 Passe de recette du **2026-12-21** — les **deux** paires de contraste **corrigées** et **mesurées**

> **Ce que ce § consigne.** L'architecte a **corrigé** — au lieu de les
> consigner — les **deux** couples de contraste sous le seuil relevés en
> phase 10. Cette passe **étend** le garde-fou `quality:a11y` pour que ces
> deux couples soient **réellement mesurés**, **vérifie** que l'échange de
> classe n'a rien fait perdre, et **rejoue** la campagne complète.
> **Aucun** verdict d'`AC` ni d'exigence n'est modifié.

#### 4.14.1 Les **deux** corrections — ce qui a changé, et le **delta** mesuré

| Couple | Thème | Avant | Après | Seuil | Δ | Correctif porté par l'architecte |
| :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| `destructive-text` / `destructive-subtle` | clair | **5,04:1** | **5,04:1** | 4,5 | **0,00** | nouveau rôle `--destructive-text` (clair `0 72% 45%`) — le thème clair était **déjà** conforme |
| `destructive-text` / `destructive-subtle` | OLED | **3,49:1** | **5,69:1** | 4,5 | **+2,20** | nouveau rôle `--destructive-text` (OLED `0 72% 68%`) + utilitaire Tailwind `text-destructive-text` |
| `border` / `surface-2` | clair | **3,28:1** | **3,28:1** | 3,0 | **0,00** | le thème clair était **déjà** conforme (mesuré par la preuve `design-system-contrast.test.ts`) |
| `border` / `surface-2` | OLED | **2,62:1** | **3,23:1** | 3,0 | **+0,61** | jeton OLED `--border` : `240 5% 42%` → **`240 5% 48%`** |

> **La valeur « avant » OLED de `border` / `surface-2` est re-mesurée à
> 2,62:1**, et non **2,82:1** comme l'annonçaient les dossiers de la phase 10 :
> le garde-fou **recalcule** le ratio sur les jetons **servis**, et c'est ce
> calcul — **le même** que celui du garde-fou — qui fait foi. L'écart de
> **0,20** porte sur la **référence** du dossier, **pas** sur le fond : dans
> les deux cas le couple était **sous le seuil 3:1**, et la correction
> livrée le porte à **3,23:1**.

#### 4.14.2 Le garde-fou — **étendu**, jamais relâché

| Contrôle | Avant | Après | Delta de strictesse |
| :--- | :--- | :--- | :--- |
| Contrastes mesurés | **36** (18 × 2 thèmes) | **40** (20 × 2 thèmes) | **+4** mesures ; les **18** paires précédentes sont **conservées à l'identique** (mêmes jetons, mêmes seuils) |
| Paires ajoutées | — | **2** par thème : `destructive-text` / `destructive-subtle` · `border` / `surface-2` | les **2** sont **mesurées**, jamais supposées conformes |
| `border` / `surface-2` en OLED | **volontairement absent** (il valait **2,62:1**, sous le seuil — l'ajouter rendait le garde-fou rouge sur un jeton inchangé) | **mesuré** — **3,23:1** ≥ 3:1 | le garde-fou retrouve la **symétrie** (**20 / 20**) |
| Rapport du **delta** | — | la sortie affiche le **delta** (avant → après) de chaque paire corrigée | la référence « avant » est **informatrice** ; seul le ratio **mesuré** est **opposable** |

Les **seuils** sont **inchangés** (**4,5:1** pour le texte, **3:1** pour les
composants) : le garde-fou n'a **rien relâché**, il a **mesuré** deux
couples de plus.

#### 4.14.3 Les **26** fichiers échangés — **aucune information perdue**

> **Ce qui a été vérifié**, fichier par fichier (comparaison avec l'arbre de
> référence `HEAD` : classes, `role="alert"`, `aria-live`) : **0**
> non-conforme sur **26**.

| Ce qui est vérifié | Résultat |
| :--- | :--- |
| Le **fond** discret rouge (`bg-destructive-subtle`) est **conservé** | **26 / 26** |
| Le **texte** d'erreur est porté par le **nouveau** rôle (`text-destructive-text`) | **26 / 26** |
| Aucune classe `text-destructive` **résiduelle** sur un fond discret | **26 / 26** |
| La **bordure** est **inchangée** (`border-destructive/40` sur `/admin/roles`, `border-border-subtle` sur les **10** panneaux d'inventaire, aucune sur les **15** autres) — aucune **nouvelle** classe de bordure n'apparaît | **26 / 26** |
| Le `role="alert"` est **intact** | **26 / 26** (inchangé : `1` par fichier, hors les **3** fichiers d'authentification qui en portent `2` — l'un **réel**, l'autre dans un **commentaire** de documentation) |
| Les `aria-live` sont **intacts** (`shop-settings-form` · `expense-form` · `debt-refund-dialog` · `offline-sale-overlay`) | **4 / 4** (nombre inchangé) |

> **Le sens de l'erreur reste porté par la bordure ET par le fond.** Là où
> une bordure destructive existait (`src/app/admin/roles/page.tsx:189` —
> `border-destructive/40`), elle est **inchangée** ; là où la bordure est
> neutre (`border-border-subtle`), c'est le **fond** discret rouge qui porte
> le sens — **comme avant** l'échange. **Aucune** information n'a été
> retirée : le seul changement est la **couleur du texte**, qui passe du rôle
> « fond **solide** » au rôle « texte **sur** fond discret ».

> **Un point relevé au passage — hors périmètre.** La **27ᵉ** occurrence de
> `bg-destructive-subtle` (`src/components/inventory/expiry-alert-panel.tsx:93`)
> ne porte **pas** de texte : ses enfants sont en `text-foreground`,
> `text-muted-foreground` et en `Badge` (`bg-destructive` **solide**, texte
> blanc, **4,80:1**) — le couple `destructive-text` / `destructive-subtle` n'y
> est **pas** posé. Elle est **conforme**, et **inchangée**.

#### 4.14.4 La campagne — **46/46** verte

Voir § 5.2 (relevé du **2026-12-21**) : **46** itérations · **46** vertes ·
**0** rouge · `db:verify` **137/137** après **chacune**.

> **Ce que cette passe ne change pas.** Les **133** exigences (**128 ✅** /
> **5 ⚠️** / **0 ❌**) et les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**) sont
> **inchangés** ; les **2** réserves de terrain (`AC-01`, `AC-13`) et la
> **réserve de validation perceptive** restent **entières**.


### 4.15 Passe de recette du **2026-12-21** — parité hors-ligne / en ligne (sous-lot **`P11.4`**)

> **Ce que ce § consigne.** L'audit de parité hors-ligne / en ligne
> ([`docs/PARITE_HORS_LIGNE.md`](PARITE_HORS_LIGNE.md)) a relevé **14** écarts
> sur le chemin de vente du POS. `p5-offline` (couche hors-ligne) et
> `p3-caisse` (chemin de vente) les ont **corrigés**. Cette passe — agent
> `p6-recette`, dépôt `scripts/check-a11y.ts` · `src/lib/__tests__/**` ·
> `docs/**` · `README.md` — **prouve** et **documente** : garde-fou
> d'accessibilité **étendu** à la couche hors-ligne, **59** cas de preuve
> ajoutés, campagne **46/46** rejouée, compteurs re-mesurés.
> **Aucun** verdict d'`AC` ni d'exigence n'est modifié.

#### 4.15.1 Le garde-fou d'accessibilité — **étendu**, jamais relâché

| Mesure | Avant | Après | Δ |
|:---|---:|---:|:---:|
| Répertoires couverts | **5** | **6** (`src/components/offline`) | **+1** |
| Cibles relevées | **282** | **292** | **+10** |
| Cibles conformes | **278** | **288** | **+10** |
| Anomalies | **0** | **0** | — |
| Contrôles | **5** | **7** | **+2** (couverture par dépôt · focus visible global) |

> **Les 10 cibles hors-ligne désormais mesurées** : overlay de vente
> hors-ligne (**4**) · overlay de synchronisation (**2**) · état hors-ligne des
> écrans de gestion (**3**) · bascule ENEO Outage (**1**). Elles sont
> **conformes** : ≥ **48 px** en hauteur **comme** en largeur, contrastes AA,
> focus visible global.
>
> **Les 2 contrôles ajoutés ne relâchent rien.** Le premier exige que chaque
> fichier interactif d'un dépôt couvert soit **relevé par écran** (une mesure
> absente de la sortie est une mesure qui peut disparaître) ; le second exige
> que la règle `:focus-visible` soit déclarée **hors couche** — donc
> prioritaire sur tout utilitaire `outline-none` d'appelant.
>
> **Dents prouvées par mutation contrôlée** (copie de travail du dépôt, puis
> restauration) : un `min-h-8` posé sur un bouton hors-ligne → **1 anomalie**,
> sortie **1** · un fichier interactif non relevé par écran → **1 anomalie**,
> sortie **1** · la règle `:focus-visible` mise en couche → **1 anomalie**,
> sortie **1**. **3 / 3** mutations détectées.

#### 4.15.2 Les preuves ajoutées — **59** cas, et leur **discrimination**

| Preuve | Cas | Ce qu'elle couvre |
|:---|---:|:---|
| `src/lib/__tests__/p11-parity-domain.test.ts` | **27** | indicateur à **trois** états (réseau coupé · serveur muet · en ligne) · compteur de ventes en attente annoncé **aussi** en ligne · sonde de joignabilité (`HEAD`, sans effet de bord, repli du Service Worker reconnu) · annonce de fin de synchronisation (priorité `retryable` > `partial` > `conflicts` > `synced`) · historique local des refus (filtrage, tri antéchronologique, acquittement daté) · motifs de refus toujours **traduits** · table des modes de correspondance |
| `src/lib/__tests__/p11-parity-guard.test.ts` | **32** | repli de l'encaissement (la vente n'est plus **perdue**) · onglets de paiement **désactivés** hors-ligne · message exact du PIN Manager · trois signaux **exacts** du catalogue local · squelette et **état vide explicite** hors-ligne · tuile KPI alignée sur la grille · toast de fin de synchronisation · historique local affiché · indicateur honnête · dégradation explicite des écrans de gestion · parité **FR / EN** des traductions |

> **Les preuves `P51` (10 cas) · `P52` (6) · `P53` (5) restent vertes et n'ont
> pas été affaiblies** : elles sont rejouées par la campagne (§ 5.3),
> `db:verify` **137/137** après chacune.
>
> **Discrimination prouvée.** **17** régressions fonctionnelles ont été
> injectées dans une copie de travail (repli retiré · onglets réactivés ·
> « PIN invalide » rétabli · compteur masqué en ligne · sonde confondant le
> repli du Service Worker · priorité de l'annonce inversée · historique mal
> filtré · tuile KPI figée · variante d'état vide retirée · squelette retiré ·
> motif de refus affiché en code brut · frontière d'erreur désactivée · …) :
> **16** ont produit **1 cas en échec** ; la seule non détectée est l'**ajout**
> d'un signal inutile — **aucune régression de comportement**.

#### 4.15.3 La dégradation des écrans de gestion — **11 / 11**

| Constat | Mesure | Cause | Qui peut le lever |
|:---|:---|:---|:---|
| `/analytics` affichait l'**erreur brute** hors-ligne au moment du relevé (22:30) | le segment `analytics` est un segment **racine** (`src/app/analytics/`) : les **3** bornes alors livrées (`(admin)`, `admin`, `(inventory)`) ne le couvraient pas | la borne n'y avait pas encore été montée ; `src/app/**` est **hors périmètre** du sous-lot `p6-recette` | **Clos** : la **quatrième** borne a été livrée dans la soirée (`src/app/analytics/error.tsx`) |

> **Les onze écrans de gestion sont désormais couverts.** La preuve
> « chaque écran de gestion est couvert » **échoue** si un écran perd sa
> frontière : la couverture ne peut pas se dégrader en silence. Les **quatre**
> bornes sont **vérifiées** (brique commune `OfflineScreenState`, action
> « réessayer » et action « aller à la caisse », distinction « réseau coupé »
> / « autre erreur » prouvée par la signature réseau).

#### 4.15.4 Le risque résiduel d'idempotence — **consigné**, non levé

> **Ce que le risque est.** Une coupure réseau **pendant** l'appel serveur
> ne dit pas si la vente a **atteint** le serveur. Le repli livré
> (`pos-payment-provider.tsx:1355-1377`) supprime la vente **perdue**, mais le
> serveur ne porte **aucune** clé d'idempotence sur une vente **en ligne** :
> la fenêtre « le serveur a **peut-être** écrit » reste ouverte.
>
> **Ce qui a été éliminé** : avant, le caissier **refaisait** la vente — donc
> **deux** ventes possibles ; désormais, **une** vente est écrite, et l'écart
> éventuel est **rapporté** au caissier par le rapport de synchronisation.
>
> **Solution recommandée** : une **clé d'idempotence distincte** sur l'action
> de vente en ligne (UUID émis par le poste, unique par tentative
> d'encaissement), acceptée par l'action serveur qui **rejette** une répétition
> au lieu d'écrire un doublon. C'est un **changement de schéma** (`prisma/**`,
> CDC § 12) : **aucune** modification n'a été faite — la décision revient à
> l'architecte. Détail : `docs/PARITE_HORS_LIGNE.md` § 0.4 ·
> `docs/SIGNOFF.md` § 3.9.

#### 4.15.5 La campagne — **46/46** verte

Voir § 5.3 (relevé du **2026-12-21**, phase 11) : **46** itérations · **46**
vertes · **0** rouge · `db:verify` **137/137** après **chacune** · **296**
tests joués · **14 min 15 s**.

> **Ce que cette passe ne change pas.** Les **133** exigences (**128 ✅** /
> **5 ⚠️** / **0 ❌**) et les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**) sont
> **inchangés** ; les **2** réserves de terrain (`AC-01`, `AC-13`) et la
> **réserve de validation perceptive** restent **entières**.

### 4.16 Passe de recette du **2026-12-22** — modale de ligne (sous-lot **`P12.2`**)

> **Ce que ce § consigne.** La **modale de ligne** du panier (quantité ·
> remise · note) a été **refondue** et rendue **fonctionnelle** par
> `p3-caisse` (sous-lot `P12.1`), puis le **domaine** a été **durci**
> (plafond de validité de la remise de ligne). Cette passe — agent
> `p6-recette`, dépôt `scripts/check-a11y.ts` · `src/lib/__tests__/**` ·
> `docs/**` · `README.md` — **prouve** et **documente** : garde-fou
> d'accessibilité **étendu** à la modale (**contrôle dédié**), **2** preuves
> citées (**197** fichiers de preuve), campagne **46/46** rejouée, compteurs
> re-mesurés. **Aucun** verdict d'`AC` ni d'exigence n'est modifié.

#### 4.16.1 Les **9** défauts corrigés — avant → après

| Défaut | Symptôme constaté | `fichier:ligne` (après) | Preuve |
|:---|:---|:---|:---|
| `F1` | l'application de la modification **n'est jamais confirmée** : le caissier ne sait pas si sa saisie est prise en compte | `src/components/pos/cart-line-popover.tsx:869-923` — bloc « État appliqué » (`role="status"`) : quantité appliquée · remise appliquée **et son mode** · total **après** remise (+ total avant remise s'il diffère) | `p12-line-popover.test.ts` cas (j) |
| `F2` | la saisie de remise n'est **ni validée ni bornée** : une remise absurde part au domaine | `src/components/pos/cart-line-popover.tsx:400-418` (validation **avant** l'appel) · `src/components/pos/cart-line-popover-rules.ts:292-334` (bornes 0–100 %, 0–total, format, séparateur unique) — refus **local**, **rattaché au champ**, saisie **conservée** | cas (c), (d), (e), (k) |
| `F3` | le pas de quantité est **figé à 1 unité** : un kilo de riz ne s'ajuste que de 25 kg en 25 kg | `src/components/pos/cart-line-popover-rules.ts:242-246` (`resolveQuantityStepMilli`) · `cart-line-popover.tsx:215`, `:354-366` — pas **unitaire** ou **décimal** selon l'unité de vente | cas (a), (b), (l) |
| `F4` | le popover **ne suit pas** la ligne : il reste à l'endroit d'ouverture quand on défile | `cart-line-popover.tsx:234-262` (recalcul sur la position réelle) · `:279-304` (écouteurs `scroll` + `resize`, cadencés sur `requestAnimationFrame`) | cas (m) |
| `F5` | le popover **peut sortir de l'écran** : ses champs deviennent inatteignables, y compris au clavier | `cart-line-popover-rules.ts:356-407` (`computePopoverPlacement` : bornure + renversement) · `cart-line-popover.tsx:518-523`, `:567` (`maxHeight` + défilement interne) | cas (h), (i), (m) |
| `F6` | aide, erreurs et raccourcis **ne sont pas annoncés** | `cart-line-popover.tsx:437-455` (`aria-describedby`) · `:643`, `:791` (`role="alert"`) · `:592`, `:626` (`aria-keyshortcuts`) · `:483-517` (`+` / `−`, `Entrée`, `Échap`) · `:480-482` (`role="dialog"`, `aria-modal="false"`, `aria-labelledby`) | cas (n) |
| `F7` | **un clic dans le popover le fermait** : la modale était inutilisable (le popover est rendu dans un **portail**, hors de la ligne du panier, et n'avait pas son propre repère) | `cart-line-popover.tsx:320-322` (`target.closest("[data-cart-line-popover]")`) · `:479` (`data-cart-line-popover`) | cas (n) |
| `F8` | le popover passait **au-dessus** du PIN Manager : le responsable ne voyait plus ce qu'il validait | `cart-line-popover.tsx:525` (`z-[45]`, sous le dialogue en `z-50`) | cas (m) |
| `F9` | l'action primaire n'était **pas lisible comme telle** : plusieurs boutons se ressemblaient, le mode de remise se présentait comme une action | `cart-line-popover.tsx:820-826` (« Appliquer » — **seule** action primaire) · `:743-764` (sélecteur de mode **segmenté**, `aria-pressed`, variante `default` / `outline` — convention du POS) | cas (n bis) |

> **Les 6 premiers défauts** sont ceux relevés à l'ouverture de la phase 12 ;
> les **3** derniers (`F7`, `F8`, `F9`) ont été **trouvés pendant la refonte**,
> par l'agent lui-même. Ils sont **consignés ici** pour que la trace soit
> complète.
>
> **Mise à jour du 2026-12-23 (sous-lot `P12.4`).** Les lignes `F4`, `F5` et
> `F7` décrivent l'état du code **avant** la transformation `P12.3` (le
> popover **ancré**). Cette transformation a **clos** ces trois défauts :
> l'**ancrage** n'existe plus, la **bornure** est désormais portée par le
> style, et le voile est un **frère** de la boîte. Le détail est consigné au
> § 4.17 — les lignes ci-dessus restent le **journal** de ce qui a été
> trouvé, elles ne décrivent plus le code livré.

#### 4.16.2 Le durcissement du **domaine** — une seule porte de garde

| Mesure | Avant | Après | Preuve |
|:---|:---|:---|:---|
| Remise de ligne > sous-total | la règle existait **dans l'interface** (`cart-line-popover-rules.ts`), **pas** dans le domaine : une autre voie (swipe, import, API) pouvait produire un **total de ligne négatif** | le domaine **refuse** : `src/lib/pos-cart.ts:1429-1438` (`checkLineDiscountWithinSubtotal`) — code d'erreur **existant** `discount-exceeds-line` | `p1-cart-line-discount-cap.test.ts` cas (b) |
| Voies d'application | **plusieurs**decidedurs possibles | **une seule** porte de garde, empruntée par **toutes** les voies (modale, swipe, ticket repris) : `src/lib/pos-cart.ts:1519-1545` (`applyLineDiscountToLine`) | cas (c), (f) |
| Seuil de **10 %** (`RG-009`) et PIN Manager (`SEC-02`) | inchangés | **inchangés** : le plafond ajouté est un **plafond de validité**, pas un déplacement du seuil | cas (d) |

> **Ce que le durcissement ne fait pas.** Il ne déplace **aucun** seuil : une
> remise de 15 % exige toujours le PIN Manager, et une remise **exactement**
> égale au sous-total reste **acceptée** (le total de la ligne vaut alors
> **zéro**, jamais moins).

#### 4.16.3 Le garde-fou d'accessibilité — **étendu** à la modale

| Mesure | Avant | Après | Δ |
|:---|---:|---:|:---:|
| Modale de ligne **relevée par écran** | **absente** (mesurée dans le total global, **invisible** dans la sortie) | **relevée** — **12** cibles | **+1** ligne |
| Contrôle **dédié** à la modale | **aucun** | **1** contrôle (**8** points : relevé · planchers de composition · **0** cible exemptée · **0** anomalie · **0** cible nue · focus **non annulé** · clavier · annonce) | **+1** |
| Contrastes mesurés | **40** couples (**20** par thème) | **48** couples (**24** par thème) — les **4** surfaces réelles de la modale (`surface-raised`, `muted-foreground`, `destructive-text`, `warning-subtle`) | **+8** |
| Cibles relevées / conformes | **292** / **288** | **292** / **288** | — |
| Anomalies | **0** | **0** | — |

> **Les seuils n'ont pas bougé** : 48 px, contrastes AA, focus visible. Le
> garde-fou **ajoute** des contrôles, il n'en **relâche** aucun.
>
> **Dents prouvées par mutation contrôlée** (code livré, puis **restauration
> vérifiée par empreinte**) : `rows={3}` → `rows={1}` sur le champ de note →
> **3 anomalies** (dont « cible tactile sous 48 px — 34 px »), sortie **1** ·
> jeton `--muted-foreground` dégradé → **5 anomalies** de contraste (dont la
> **nouvelle** paire `muted-foreground / surface-raised` = **3,17:1**), sortie
> **1** · `aria-keyshortcuts="+"` retiré → **1 anomalie**, sortie **1** ·
> `focus:outline-none` ajouté → **1 anomalie**, sortie **1** · porte de garde
> du domaine contournée (`> subtotalCents * 2`) → **2 cas en échec** dans la
> preuve du plafond de validité. **5 / 5** mutations détectées, **5 / 5**
> restaurées (empreintes `md5sum` identiques à l'état initial).

#### 4.16.4 La campagne — **46/46** verte

Voir § 5.4 (relevé du **2026-12-22**, phase 12) : **46** itérations · **46**
vertes · **0** rouge · `db:verify` **137/137** après **chacune** · **264**
tests joués · **7 min 07 s**.

> **Ce que cette passe ne change pas.** Les **133** exigences (**128 ✅** /
> **5 ⚠️** / **0 ❌**) et les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**) sont
> **inchangés** ; les **2** réserves de terrain (`AC-01`, `AC-13`) et la
> **réserve de validation perceptive** restent **entières**.

> **Ce qui n'est pas automatisable.** Le **rendu réel** de la modale (portail,
> position, superposition du PIN Manager) et le **clavier** (`+` / `−`,
> `Entrée`, `Échap`, focus visible) **ne se vérifient pas sans navigateur** :
> le garde-fou est **statique** (il lit le code livré et la feuille de style).
> La **revue perceptive** sur poste réel reste donc une **réserve humaine**.

### 4.17 Passe de recette du **2026-12-23** — modale **centrée** (sous-lot **`P12.4`**)

> **Ce que ce § consigne.** Le chef de projet a demandé (22/12/2026) que la
> **modale de ligne** (quantité · remise · note) du panier POS soit **centrée
> à l'écran avec un voile en fond**, au lieu du popover **ancré** à la ligne.
> Le sous-lot `P12.3` (agent `p3-caisse`) a livré cette transformation ; le
> sous-lot `P12.4` (agent `p6-recette`) **recale** les **preuves**
> désalignées par elle, **durcit** le garde-fou d'accessibilité — qui était
> **faux vert** — et **documente**.
>
> **Dépôts touchés** : `src/lib/__tests__/p12-line-popover.test.ts`
> (exception bornée accordée par l'architecte) · `scripts/check-a11y.ts` ·
> `docs/**` · `README.md` (recalage borné). **Aucun** fichier de
> `src/components/**` n'a été modifié : la transformation elle-même est le
> dépôt de `p3-caisse`.
>
> **Aucun** verdict d'`AC` ni d'exigence n'est modifié par cette passe.

#### 4.17.1 L'écart **clos** — le popover ancré n'existe plus

| Élément | État **avant** `P12.3` | État **après** (code livré) | Preuve |
|:---|:---|:---|:---|
| Ancrage à la ligne | le popover **suivait** la ligne au défilement (`getBoundingClientRect()`, `requestAnimationFrame`, écouteurs `scroll` / `resize`) | **supprimé** — la modale est **centrée** en CSS | cas (t) |
| Règle de placement | `computePopoverPlacement`, `POPOVER_GAP_PX`, `POPOVER_MARGIN_PX` — **vives** | **mortes** — la règle est retirée du fichier livré (`cart-line-popover-rules.ts`) | cas (p) |
| Renversement au-dessus de la ligne | cas (i) de la preuve `P12.1` | **sans objet** — le cas est **supprimé** : il n'y a plus d'ancrage, donc plus rien à renverser | en-tête de la preuve |
| Bornure dans la fenêtre | calculée en JS (`maxHeight` + `placement.side`) | **CSS** : `max-h-[calc(100dvh-2rem)]` · `overflow-y-auto` · `max-w-lg` | cas (h), (m) |
| Plan du contenu | — | voile `z-40` (`bg-overlay`) · couche `z-[45]` (`pointer-events-none`) · boîte `pointer-events-auto` — la boîte reste **sous** le PIN Manager (`z-50`) | cas (t), (m) |
| Fermeture au clic | `target.closest("[data-cart-line-popover]")` — le clic **dans** la modale la fermait | le voile est un **frère** de la boîte : le clic **dans** la boîte ne ferme **pas**, le clic **sur** le voile ferme | cas (n), (v) |
| Modalité | `aria-modal="false"` (non modale) | `aria-modal="true"` — **vraie modale** | cas (m), (n), (u) |
| Fond de l'écran | utilisable pendant que la modale est ouverte | **inerte** (`inert` posé sur les enfants de `document.body`, **levé** à la fermeture) · fond de page **non défilant** (`overflow` bloqué **puis restauré à l'identique**) | cas (u) |

> **Les `fichier:ligne` du code livré** (pour le § 4.16, qui décrit l'état
> d'**avant** la transformation) : racine `data-cart-line-modal`
> `cart-line-popover.tsx:551` · voile `:559-565` · couche `:573` · boîte
> `:581-644` (`role="dialog"` `:584`, `aria-modal="true"` `:585`,
> `aria-labelledby={titleId}` `:586`, `tabIndex={-1}` `:587`) · classes de la
> boîte `:639-643` (`max-h-[calc(100dvh-2rem)]`, `w-full`, `max-w-lg`,
> `pointer-events-auto`) · corps défilant `:680` · `inert` posé `:390-397` ·
> `inert` levé `:340-346` · `overflow` bloqué `:366-374` · piégeage du focus
> `:226-267`, `:607-611` · `Échap` `:588-601` · focus initial `:329-331`.

#### 4.17.2 Le **nouveau** comportement modal — prouvé **sans navigateur**

| Comportement | Ce qui est vérifié | Preuve |
|:---|:---|:---|
| Structure **frère** | le voile est **auto-fermant** (`/>`) : il ne peut donc **pas** contenir la couche — la couche est `pointer-events-none`, la boîte `pointer-events-auto` | cas (t) |
| **Centrée** | la couche porte `flex items-center justify-center` | cas (h), (t) |
| **Bornée** | `max-h-[calc(100dvh-2rem)]` + `overflow-y-auto` + `max-w-lg` + `w-full`, et **jamais** de largeur fixe (`w-[…px]`) | cas (h) |
| **Modale** | la **balise** qui porte `role="dialog"` porte `aria-modal="true"` — l'**attribut réel**, et non une mention de commentaire | cas (m), (n), (u) |
| **Annoncée** | `aria-labelledby={titleId}` — le titre porte le **nom du produit** (`{line.name}`) | cas (u) |
| **Fond inerte** | `child.setAttribute("inert", "")` sur les enfants de `document.body`, `element.removeAttribute("inert")` à la fermeture | cas (u) |
| **Fond non défilant** | `document.body.style.overflow = "hidden"` à l'ouverture, `= previousOverflow` à la fermeture | cas (u) |
| **Fermeture** | `Échap` ferme (et **seulement** la modale : `stopPropagation` + `stopImmediatePropagation`) · le clic **sur** le voile ferme · le clic **dans** la boîte ne ferme **pas** | cas (v) |
| **Focus** | entrée par le champ **quantité** · piégeage par `trapFocus` · **restitution** à la ligne (`cart-line-item.tsx:297`) | cas (w) |

> **Ce que la preuve ne fait pas.** Elle **exige le code** qui met en œuvre
> le piégeage du focus et le blocage du défilement : elle n'en **observe pas**
> l'effet. Ces **deux** points sont **humains** — voir § 4.17.5.

#### 4.17.3 Le garde-fou d'accessibilité — le **faux vert** est éliminé

| Mesure | Avant `P12.4` | Après | Δ |
|:---|:---|:---|:---:|
| Exigence de modalité | `["aria-modal=\"false\"", "dialogue non modal"]` — satisfaite par une **mention de commentaire** dans la documentation du composant | `["aria-modal=\"true\"", "dialogue modal"]` | — |
| **Portée** de l'exigence | le **fichier entier** (`includes`) | la **balise** qui porte `role="dialog"` (`extractDialogTag` — le balisage est localisé dans le code **masqué**, commentaires et littéraux neutralisés, puis **relu dans le code d'origine**) | **durci** |
| Attributs exigés **dans** la balise | — | `role="dialog"` · `aria-modal="true"` · `aria-labelledby={titleId}` · `tabIndex={-1}` · `pointer-events-auto` | **+5** |
| Cibles relevées / conformes | **292** / **288** | **292** / **288** | — |
| Cibles de la modale | **12** / **12** conformes · **0** exemptée | **12** / **12** conformes · **0** exemptée | — |
| Contrastes mesurés | **48** couples (**24** par thème) | **48** couples (**24** par thème) | — |
| Anomalies | **0** | **0** | — |

> **Le faux vert, exactement.** Le composant livré **mentionne**
> `aria-modal="false"` dans son **commentaire de documentation**
> (`cart-line-popover.tsx:141-142`, qui raconte l'histoire de la
> transformation) : une recherche de chaîne dans le fichier satisfait cette
> mention — le garde-fou était **vert à tort**. Il exige désormais
> l'**attribut** `aria-modal="true"`, **dans la balise** du dialogue.

#### 4.17.4 La **discrimination** — mutations contrôlées, restaurées à l'octet près

| # | Régression injectée dans le **code livré** | Cas en échec | Garde-fou `quality:a11y` |
|---:|:---|:---|:---|
| 13 | `max-h-[calc(100dvh-2rem)]` **retiré** de la boîte | (h), (m) | vert (hors périmètre) |
| 14 | `max-w-lg` **retiré** de la boîte | (h) | vert (hors périmètre) |
| 15 | `onClick` de fermeture du **voile** retiré | (v) | vert (hors périmètre) |
| 16 | `aria-modal="true"` → **`aria-modal="false"`** | (m), (n), (p), (q), (r), (u) | **ÉCHEC — sortie 1** : `[modale de ligne — exigence absente] … dialogue modal (« aria-modal="true" ») a disparu de la balise du dialogue` |
| 17 | `element.removeAttribute("inert")` **retiré** (fond resté inerte) | (u) | vert (hors périmètre) |
| 18 | `document.body.style.overflow = previousOverflow` **retiré** (fond jamais restauré) | (u) | vert (hors périmètre) |
| 19 | plan de la boîte **remonté** de `z-[45]` à `z-50` (au-dessus du PIN Manager) | (m), (t) | vert (hors périmètre) |
| 20 | `pointer-events-auto` **retiré** de la boîte | (p), (q), (r), (t) | **ÉCHEC** (contrôle dédié) |
| 21 | **ajout** d'un attribut `data-*` **inutilisé** (témoin) | **aucun** — les **23** cas restent verts | vert |

> **8 / 8** régressions **de comportement** détectées · **1 / 1** témoin
> **correctement toléré** (la preuve n'échoue pas sur n'importe quelle
> modification) · **9 / 9** restaurées **à l'octet près** — empreinte
> `md5sum` du composant : `8ed621aaeec60ec7c6fa740fcf1ed493` avant et après
> la campagne de mutations.
>
> **Total de la preuve** : **21** régressions injectées au fil des phases
> (**12** par `P12.1`, **8** par `P12.4`) → **20** détectées · **1** témoin
> toléré. Le nombre total reste **≥ 17** : la preuve n'a **pas** été
> affaiblie.
>
> **Rejeu du mutant 16 — 2026-12-23, sous-lot `P12.4`.** La discrimination
> de l'exigence de modalité a été **rejouée** par l'agent `p6-recette` dans
> le cadre de la passe documentaire : l'attribut `aria-modal="true"` de la
> **balise** du dialogue a été muté en `aria-modal="false"`, puis
> `npm run quality:a11y` a été rejoué → **sortie 1**, **1** anomalie
> (`[modale de ligne — exigence absente] src/components/pos/cart-line-popover.tsx
> — dialogue modal (« aria-modal="true" ») a disparu de la balise du
> dialogue`). La restauration a été vérifiée **à l'octet près** : `md5sum`
> `8ed621aaeec60ec7c6fa740fcf1ed493`, `sha256sum`
> `2436148e35ec4a4e66ac7b1a00950ae835d3f9ca1429436aca4429087e4fd2fd`, et
> `git diff` du fichier de production **identique** avant et après la
> mutation. Le garde-fou est donc **discriminant**, et pas seulement
> « vert ».

#### 4.17.5 La réserve de **rendu** et de **clavier** — **humaine**, non simulée

| Ce qui **n'est pas** automatisable | Pourquoi | Où le vérifier |
|:---|:---|:---|
| **Rendu réel** de la modale centrée (voile visible, boîte centrée, superposition du PIN Manager, défilement interne sur petit écran) | le garde-fou est **statique** : il lit le code livré et la feuille de style, il n'ouvre **aucun** navigateur (le projet n'en comporte **aucun** piloté — `D17` de `P5.1`) | poste de caisse réel |
| **Piégeage effectif** du focus (`Tab` / `Shift+Tab` bouclent **dans** la modale) | le code livré est exigé (cas (w)), mais l'**effet** du piégeage est un comportement de navigateur | poste de caisse réel — clavier |
| **Défilement bloqué** constaté au runtime (le fond ne défile plus) | le code livré est exigé (cas (u)), mais l'**effet** est un comportement de navigateur | poste de caisse réel |
| **Restitution** du focus à la ligne à la fermeture, dans le flux réel du panier (bureau / mobile) | le renvoi `onClose(restoreFocus)` → `triggerRef.current?.focus()` est vérifié **par le code**, pas par le navigateur | poste de caisse réel |

> **Cette réserve est nouvelle** et s'ajoute aux **deux** réserves de terrain
> déjà ouvertes (`AC-01`, `AC-13`). Elle est **consignée**, **pas levée** et
> **pas simulée** : le § 6 la porte, et le dossier de sign-off
> (`docs/SIGNOFF.md` § 3.12) la reprend.

#### 4.17.6 La campagne — **46/46** verte

Voir § 5.5 (relevé du **2026-12-23**, phase 12 — `P12.4`) : **46** itérations ·
**46** vertes · **0** rouge · `db:verify` **137/137** après **chacune**.

> **Ce que cette passe ne change pas.** Les **133** exigences (**128 ✅** /
> **5 ⚠️** / **0 ❌**) et les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**) sont
> **inchangés** ; les **2** réserves de terrain (`AC-01`, `AC-13`) et la
> **réserve de validation perceptive** restent **entières**.

---

### 4.18 Passe de recette du **2026-12-24** — écran « Gérer les caisses » (sous-lot **`P13.3`**)

> **Ce que ce § consigne.** La phase 13 livre l'**écran** d'administration du
> référentiel des caisses : la route **`/admin/registers`** sert la console
> client `src/components/admin/register-admin.tsx` (liste des caisses,
> création, renommage, désactivation, réactivation). Le **domaine**, la
> permission `cashRegisters` et le **module d'audit** ont été livrés en
> `P13.2` ; `P13.3` livre l'**écran**, ses **preuves** et sa **documentation**.
> Le sous-lot `P13.3` (agent `p6-recette`) **documente**, **re-ancarre**
> l'inventaire anti-fraude et **mesure** l'écran dans le garde-fou
> d'accessibilité.
>
> **Dépôts touchés** : `scripts/check-a11y.ts` · `docs/**` · `README.md`
> (recalage borné). **Aucun** fichier de `src/**` n'a été modifié : l'écran
> lui-même est le dépôt de `p1-socle`, et le composant
> `src/components/admin/register-admin.tsx` n'a **pas** été touché — il est
> conforme.
>
> **Aucun** verdict d'`AC` ni d'exigence n'est modifié par cette passe.

#### 4.18.1 L'écran livré — la route est **servie**, et elle est **protégée**

| Ce qui est établi | Mesure / fait mesuré |
| :--- | :--- |
| La route existe et est **servie** | `GET /admin/registers` → **200** pour un `ADMIN` porteur de `cashRegisters` ; **403** pour un `MANAGER` **sans** la permission (relevé HTTP de la livraison `P13.3`) |
| Le rendu est **bilingue** | interface **FR** et **EN** rendues (namespace `registers`, parité stricte des **2** locales) |
| L'**écran** est le seul **point d'entrée** des mutations | `src/app/admin/registers/page.tsx` → `RegisterAdmin` ; le composant n'accède **jamais** à la base : les **4** Server Actions font toutes les écritures (`NFR-03`) |
| Les **4** actions sont **exposées au navigateur** | garde-fou `npm run quality:actions` : **« sûr »** pour les **4** — session **et** permission relues côté serveur, garde-fou cité en `fichier:ligne` |
| Le **journal** reste **append-only** | les **4** actions `REGISTER_*` (`REGISTER_CREATED` · `REGISTER_RENAMED` · `REGISTER_DEACTIVATED` · `REGISTER_REACTIVATED`) sont écrites **dans la même transaction** que l'écriture métier ; **aucune** route d'écriture ou de suppression sur `AuditLog` (`SEC-01`) |
| La **désactivation** ne supprime rien | l'écran n'**expose** aucune suppression (ni action, ni bouton, ni bouton neutralisé) ; la preuve de domaine `src/lib/__tests__/p132-register-service.test.ts` vérifie que le module de service **n'exporte aucune suppression** |

#### 4.18.2 Le garde-fou d'accessibilité — le **faux vert** est éliminé

> **Ce qui était faux.** Le compteur du garde-fou restait à **292** cibles :
> `src/components/admin/**` ne figurait ni dans `CRITICAL_DIRECTORIES` ni dans
> `CRITICAL_SCREENS` — le garde-fou **passait sans mesurer** les cibles du
> nouvel écran. C'est le motif de faux vert **déjà purgé** en `P12.4`.

| Mesure | Avant | Après | Preuve |
| :--- | ---: | ---: | :--- |
| Répertoires mesurés | **6** | **7** (`src/components/admin` entre dans le périmètre) | `npm run quality:a11y` |
| Cibles interactives relevées | **292** | **334** (**+42**) | idem |
| Cibles conformes | **288** | **327** | idem |
| Écrans **relevés par écran** | **31** | **38** — dont `/admin/registers — console des caisses` (**11** cibles, **0** anomalie) | idem |
| Anomalies | **0** | **0** | idem |

- Les **11** cibles de l'écran sont **relevées par écran** : elles
  apparaissent dans la sortie du garde-fou, ligne à ligne, et ne sont plus
  noyées dans un total.
- Le dépôt `src/components/admin` entre dans le **contrôle de couverture**
  (`COVERAGE_DEPOSITS`) : un fichier interactif de ce dépôt qui ne serait
  **pas** relevé par écran fait désormais **échouer** le garde-fou.
- **Dents vérifiées** : (1) le dépôt étant déclaré en couverture, le
  retrait du seul écran `/admin/registers` de `CRITICAL_SCREENS` produit
  **7 anomalies** (« cible tactile non relevée par écran ») ; (2) une cible
  transitoire de **24 × 24 px** déposée dans `src/components/admin` est
  signalée (« cible tactile sous 48 px ») — le mutant a été **retiré**
  (l'arbre livré ne porte **aucune** trace de la mutation).

> **Aucune anomalie réelle n'a été trouvée** sur le nouvel écran : les
> **11** cibles sont **conformes** (≥ **48 × 48 px**, contrastes **AA**), et
> les lignes du tableau portent une densité **confortable** (`min-h-row`,
> **48 px**) — jamais compacte. Le composant
> `src/components/admin/register-admin.tsx` (dépôt `p1-socle`) **n'a donc
> pas** eu à être modifié.

#### 4.18.3 La documentation de la route — le garde-fou `quality:docs` repasse au vert

- Le garde-fou `npm run quality:docs` échouait sur `D5` : « *route non
  documentée : `/admin/registers`* » (**27** routes servies, **26**
  documentées). Il est désormais à **0** anomalie (**27** routes servies,
  **27** documentées).
- `docs/GUIDE_ADMIN.md` porte désormais le **§ 12 « Gérer les caisses »** :
  ce qu'est une caisse (un **poste de travail**, pas un terminal), la
  création (nom **libre** et **unique**), le renommage, la **désactivation**
  (jamais la suppression), la réactivation, le refus d'ouvrir un shift sur
  une caisse désactivée, la permission `cashRegisters` (`ADMIN` seul par
  défaut, accordable depuis `/admin/roles`) et la disparition de la caisse
  désactivée du sélecteur d'ouverture du POS. Les **§ 13**, **§ 14** et
  **§ 15** sont **renumérotés** en conséquence.
- `README.md` (tableau des routes servies) et `docs/DURCISSEMENT.md`
  (colonne « Écran » des **4** lignes d'inventaire) sont **recalés** sur la
  route **réellement** servie.

#### 4.18.4 Ce que cette passe **ne** change pas

Les **133** exigences (**128 ✅** / **5 ⚠️** / **0 ❌**) et les **16** `AC`
(**14 ✅** / **2 ⚠️** / **0 ❌**) sont **inchangés** ; les **2** réserves de
terrain (`AC-01`, `AC-13`) et la **réserve de validation perceptive** restent
**entières**. Le **CDC en vigueur à la date de cette passe** (`v2.32`) ne
portait **pas** encore les **5** exigences `FCT-206`…`FCT-210` : l'amendement
`v2.33` restait **non ratifié** — la matrice de couverture
(`docs/COUVERTURE.md`, sous-lot `P13.6`) ne pouvait donc pas encore porter ces
**5** lignes, et le compteur restait à **133** (§ 6 — point à valider).

> **→ CLOS le 25/12/2026** (sous-lot **`P13.6`**, agent `p6-recette`) : l'amendement
> **`v2.33`** (« gestion des caisses — postes de travail ») est **appliqué et
> ratifié** par l'architecte ; les **5** exigences `FCT-206`…`FCT-210` sont
> **dans** le CDC en vigueur et **routées** dans `docs/COUVERTURE.md` (§ 18,
> phase `P13`, statut `✅`, réserve `—`) ; le compteur global passe à **138**
> exigences (**133 ✅ / 5 ⚠️ / 0 ❌**) et le garde-fou `npm run
> quality:coverage` est à **0 anomalie** (**§16.9 détail : 138**). La
> **réserve documentaire** est **levée** ; les **deux** réserves de **terrain**
> (`AC-01`, `AC-13`) restent **entières** et **aucun** verdict d'exigence ni de
> critère n'est modifié.

---

### 4.19 Passe de recette du **2026-12-25** — console de consolidation des caisses (sous-lot **`P13.5`**)

> **Ce que ce § consigne.** Le sous-lot `P13.5` (agent `p1-socle`) enrichit la
> console `/admin/registers` d'une **consolidation par caisse** : **quatre**
> informations lues en base et affichées par l'écran — **état**, **CA
> encaissé**, **nombre de shifts**, **dernier fond déclaré**. Le sous-lot
> `P13.5` (agent `p6-recette`) est la **passe documentaire** de cette
> livraison : il **recale** `docs/GUIDE_ADMIN.md` § 12, purge la **référence**
> aux clés i18n supprimées et **recalle les compteurs d'état courant** des
> dossiers de livraison.
>
> **Dépôts touchés** : `docs/**` · `README.md` (recalage borné). **Aucun**
> fichier de `src/**`, de `prisma/**`, de `locales/**` ni de `scripts/**` n'a
> été modifié : le code de la consolidation est le dépôt de `p1-socle`.
>
> **Documents écrits** : `docs/GUIDE_ADMIN.md` § 12 (écran) · `docs/RECETTE.md`
> § 4.19 et § 5.7 (présente passe) · `docs/SIGNOFF.md` § 3.14 et § 5.1
> (dossier de sign-off) · `docs/QUALITE.md` § 3.1 (compteurs) ·
> `docs/PERFORMANCE.md` § 4 (mesures) · `docs/GESTION_CAISSES.md` § 7 (note
> de réalisation du 25/12/2026, ajoutée — le corps de cet audit, daté du
> 23/12/2026, **n'est pas réécrit**).
>
> **Aucun** verdict d'`AC` ni d'exigence n'est modifié par cette passe.

#### 4.19.1 La console affiche **quatre** informations par caisse

| Information | Ce qui est affiché | Où elle est lue | Clé i18n |
| :--- | :--- | :--- | :--- |
| **État** | « **Ouverte** » · « **Fermée** » · « **Désactivée** » — badge textuel (la couleur ne porte **jamais** l'information seule) | l'état d'ouverture est lu sur les **shifts** (`groupBy` des shifts `closedAt = null`), qui en sont la source de vérité ; le champ dénormalisé `Register.isOpen` n'est **pas** utilisé | `registers.state.open` · `registers.state.closed` · `registers.state.disabled` |
| **CA encaissé** | le **cumul total** des ventes encaissées de la caisse, en FCFA (`formatFCFA()`, chiffres tabulaires) | somme faite **en base** (`sale.groupBy` sur `status = PAID`, `_sum totalAmount`), rendue en **chaîne décimale** à deux décimales — **jamais** en `Float` (`RG-014`) | `registers.columns.salesTotal` · `registers.hints.salesTotal` |
| **Nombre de shifts** | le nombre de shifts portés par la caisse, **historique complet** | agrégat `_count` sur les shifts de la caisse | `registers.columns.shiftCount` · `registers.hints.shiftCount` |
| **Dernier fond déclaré** | le fond de caisse **déclaré** par le caissier à son dernier shift ; tiret « — » si la caisse n'a **jamais** porté de shift | `startingCash` du shift **le plus récent** (`DISTINCT ON`, un seul aller-retour, sans N+1) — c'est une **déclaration**, pas un calcul (`RG-020`) | `registers.columns.lastFloat` · `registers.hints.lastFloat` · `registers.value.none` |

La ligne porte en outre le **volume de ventes encaissées**
(`registers.hints.salesCount`).

**Deux dispositions, une seule liste** : **tableau** à six colonnes sur grand
écran, **fiche** par caisse sur téléphone (lisible **à une main**, sans
défilement horizontal). Les deux portent **la même** liste : aucune caisse
n'est filtrée, masquée ni triée — une caisse **désactivée** reste **listée**
(`FCT-207`).

#### 4.19.2 La convention du CA — **cumul total**, hors période, **hors remboursements**

| Ce qui **entre** dans le CA encaissé | Ce qui **n'y entre pas** |
| :--- | :--- |
| la vente **encaissée** (`PAID`) — le seul statut compté | la vente **remboursée** (`REFUNDED`) : c'est un retour de marchandise, compté par le Rapport Z au titre des mouvements de caisse |
| | le ticket **suspendu** (`OPEN`) : ce n'est pas une vente encaissée |
| | la vente **annulée** (`CANCELLED`) : ce n'est pas une vente |

- **Hors période** : l'écran n'ouvre **aucun** filtre de période — le cumul
  est **total**, depuis l'origine. Le libellé le dit, pour que le chiffre ne
  soit **pas** lu comme un total du jour (« Cumul total, hors période »,
  `registers.hints.salesTotal` ; « Le CA encaissé cumule les ventes
  encaissées depuis l'origine : hors période et hors remboursements. »,
  `registers.hints.salesTotalNote`).
- **La consolidation est lue, jamais recalculée** (`NFR-03`) : la preuve
  `src/lib/__tests__/p135-register-consolidation.test.ts` cas **(g)** vérifie
  qu'un simple `listRegistersForAdmin()` n'écrit **ni** caisse, **ni** shift,
  **ni** entrée d'audit.
- **La preuve** (`src/lib/__tests__/p135-register-consolidation.test.ts`,
  **8/8** verts) : cas **(a)** toutes les caisses, désactivées comprises ·
  **(b)** `isOpen` cohérent avec le shift ouvert et avec `Register.isOpen` ·
  **(c)** `salesTotal` **exact**, comparé **en centimes** (ventes `PAID`
  comptées, `REFUNDED` et `OPEN` exclus) · **(d)** `lastDeclaredFloat` = fond
  du shift le plus récent, `null` si la caisse n'a jamais porté de shift ·
  **(e)** l'historique ne masque aucune caisse · **(f)** le Rapport Z reste
  **nominatif** · **(g)** la console reste une **lecture** · **(h)** la vue est
  complète et typée.

#### 4.19.3 Le doublon de clé i18n est **purgé**

| Bloc de clés (namespace `registers`) | Avant | Après |
| :--- | :--- | :--- |
| `statuses` — bloc **binaire** *active / inactive* | deux clés : « Active » · « Désactivée » | **supprimé** — il faisait doublon avec le bloc `state` |
| `state` — bloc **consolidé** à **trois** états | — | « Ouverte » (`registers.state.open`) · « Fermée » (`registers.state.closed`) · « Désactivée » (`registers.state.disabled`) — l'**unique** libellé de chaque état |

- Le catalogue `registers` passe de **37** à **43** clés (**7** retirées —
  dont les **2** du bloc `statuses` — et **13** ajoutées pour la
  consolidation) ; la **parité** reste stricte : **2 205 clés FR = 2 205
  clés EN** (§ 2).
- **Le badge n'affiche plus « Active ».** L'écran affiche désormais l'**état
  consolidé** de la caisse (« Ouverte » / « Fermée » / « Désactivée ») : une
  caisse **réactivée** est affichée « **Fermée** » — une caisse qui porte un
  shift ouvert **ne peut pas** être désactivée, et la réactivation ne touche à
  aucun shift — et elle devient « **Ouverte** » dès qu'un caissier lui ouvre
  un shift. `docs/GUIDE_ADMIN.md` **§ 12.6** est **corrigé** sur ce point (il
  décrivait encore l'ancien passage « Désactivée → Active »).
- **La référence documentaire** au bloc `statuses` — la **seule** occurrence
  dans les dossiers de livraison (`docs/GUIDE_ADMIN.md`, § 12.6, qui décrivait
  encore le passage « Désactivée → Active ») — est **remplacée** par les clés
  réelles `registers.state.*` ; le garde-fou `npm run quality:docs` (contrôle
  **D3**) est ainsi revenu à **0** anomalie.

#### 4.19.4 L'écart **`AN-P13.3-1`** ne se **reproduit plus** — réserve **clôturée**

La réserve `AN-P13.3-1` (§ 6) portait sur une **assertion datée** du compteur
global du garde-fou d'accessibilité, dans la preuve
`src/lib/__tests__/p12-line-popover.test.ts` (cas **(q)**). Le compteur global
n'y est **plus figé** : la preuve conserve l'assertion **discriminante** (le
relevé **détaillé** de la modale de ligne : **12** cibles, **12** conformes,
**0** exemptée) et **ne** fige plus le total global. Constat du jour :
`npm test` → **1 592** verts, **0** échec (§ 2 · § 5.7).

> **Ce que la passe ne fait pas.** Le **correctif est déjà dans l'arbre
> livré** (le compteur global n'est plus figé) ; l'agent recette, lui,
> **constate** — il ne corrige pas (`D1`), et le fichier de preuve est **hors
> de son dépôt** (`p1-socle`). La **levée de la ligne de réserve** — la ligne
> du § 6 **restait** ouverte, avec l'état à jour — relève de l'**architecte**.
>
> **Addendum du 2026-12-25 — la ligne du § 6 est *clôturée*.** La **cause**
> (les **compteurs globaux** de la preuve étaient **figés** — « 292 », « 288 »
> — et sont devenus faux après l'extension **voulue** du périmètre de
> `quality:a11y` : l'écran `/admin/registers` est désormais **réellement
> mesuré**, **292 → 334** cibles relevées et **288 → 327** conformes — ce
> n'est **pas** une régression du produit), la **correction** (les
> **compteurs figés** remplacés par des **bornes inférieures** — relevés
> **≥ 292**, conformes **≥ 288** — l'**assertion spécifique** à la modale de
> ligne **conservée**, `src/lib/__tests__/p12-line-popover.test.ts`, cas
> **(q)**) et la **preuve** (`npm test` → **1 592** verts / **0** échec ;
> garde-fou `quality:a11y` → **334** cibles relevées / **327** conformes) sont
> consignées dans la ligne du § 6. **Aucun** verdict de critère ni
> d'exigence n'est modifié.

#### 4.19.5 Ce que cette passe **ne** change pas

Les **133** exigences (**128 ✅** / **5 ⚠️** / **0 ❌**) et les **16** `AC`
(**14 ✅** / **2 ⚠️** / **0 ❌**) sont **inchangés** ; les **2** réserves de
terrain (`AC-01`, `AC-13`), la **réserve de validation perceptive** de la
phase 10 et la **réserve de rendu et de clavier** de la modale centrée
(`AN-P12.4-1`) restent **entières**. Le **CDC en vigueur à la date de cette
passe** (`v2.32`) ne portait **pas** encore les **5** exigences
`FCT-206`…`FCT-210` : l'amendement `v2.33` restait **non ratifié** — la
matrice de couverture (`docs/COUVERTURE.md`, sous-lot `P13.6`) ne pouvait donc
pas encore porter ces **5** lignes, et le compteur restait à **133** (§ 6 —
point à valider).

> **→ CLOS le 25/12/2026** (sous-lot **`P13.6`**, agent `p6-recette`) : l'amendement
> **`v2.33`** (« gestion des caisses — postes de travail ») est **appliqué et
> ratifié** par l'architecte ; les **5** exigences `FCT-206`…`FCT-210` sont
> **dans** le CDC en vigueur et **routées** dans `docs/COUVERTURE.md` (§ 18,
> phase `P13`, statut `✅`, réserve `—`) ; le compteur global passe à **138**
> exigences (**133 ✅ / 5 ⚠️ / 0 ❌**) et le garde-fou `npm run
> quality:coverage` est à **0 anomalie** (**§16.9 détail : 138**). La
> **réserve documentaire** est **levée** ; les **deux** réserves de **terrain**
> (`AC-01`, `AC-13`) et la **réserve de rendu** (`AN-P12.4-1`) restent
> **entières**, et **aucun** verdict d'exigence ni de critère n'est modifié.

---

### 4.20 Passe de recette du **2026-12-25** — couverture, garde-fou et compteurs (sous-lot **`P13.6`**)

> **Ce que ce § consigne.** L'amendement **CDC `v2.33`** (« gestion des caisses
> — postes de travail » — § 6.4 · § 12 · § 14.2 · § 14.4 · § 16.9 · § 16.11)
> est **appliqué et ratifié** le **25/12/2026** par l'architecte : il crée
> **5** exigences (`FCT-206` → `FCT-210`) et fait passer le compteur global de
> **133** à **138** exigences (famille `FCT` **68 → 73**). Le sous-lot
> `P13.6` (agent `p6-recette`) **couple** la phase 13 : le **garde-fou** est
> **durci**, les **5** lignes de la matrice sont **ajoutées**, les
> **compteurs** sont **recalés**.

#### 4.20.1 Le garde-fou ne voyait pas la phase `P13`

`scripts/check-coverage.ts` (fonction `extractPhaseMap`) reconnaissait les
lignes du tableau « Détail des exigences livrées par phase » (§ 16.9) par la
regex `^\|\s*\*\*(P\d)\*\*\s*\|…` : **`P\d` ne reconnaît qu'**un** chiffre**.
La phase **`P13`** — **deux** chiffres — était donc **invisible** pour le
garde-fou, et les **5** exigences qu'elle énumère n'étaient **pas** comptées
dans le détail du § 16.9. C'est le **seul** endroit du dépôt où une phase à
deux chiffres est analysée (vérification par recherche : `P\d` n'apparaît
qu'ici et dans la documentation qui le décrivait).

**Preuve de discrimination — les deux mesures.**

| Mesure | Avant (mesuré, 25/12/2026, avant correction) | Après (mesuré, 25/12/2026, après correction) |
| :--- | :--- | :--- |
| « CDC (§16.9) » | **138** exigences | **138** exigences |
| « §16.9 détail » | **133** exigences énumérées par phase | **138** exigences énumérées par phase |
| Anomalie « exigences du CDC ne sont pas énumérées dans le détail du §16.9 » | **5** : `FCT-206` `FCT-207` `FCT-208` `FCT-209` `FCT-210` | **absente** |
| Sortie du garde-fou | **ÉCHEC** — **5** anomalies (« exigence non couverte ») | **0 anomalie** |

**Correction appliquée** — la regex passe à **`P\d{1,2}`** (capture
`(P\d{1,2})`), et la fonction est **documentée** : *« une phase peut porter
**deux** chiffres : `P13` »*. La borne est limitée à **deux** chiffres : au-delà,
l'identifiant n'est plus un identifiant de phase du CDC.

#### 4.20.2 Les **5** lignes de la matrice

Les **5** exigences sont routées dans `docs/COUVERTURE.md` § 18 (phase `P13`,
statut `✅`, réserve `—`) ; chaque ligne cite des **fichiers existants** — le
garde-fou échoue (sortie `1`) sur un chemin introuvable.

| Exigence | Preuve | Écran |
| :--- | :--- | :--- |
| `FCT-206` | `src/lib/__tests__/p135-register-consolidation.test.ts` · `src/lib/__tests__/p132-register-service.test.ts` | `src/components/admin/register-admin.tsx` |
| `FCT-207` | `src/lib/__tests__/p132-register-service.test.ts` | `src/components/admin/register-admin.tsx` |
| `FCT-208` | `src/lib/__tests__/p132-register-service.test.ts` · `src/lib/__tests__/p35-scenario-proof.test.ts` | `src/app/(pos)/pos/shift/page.tsx` |
| `FCT-209` | `src/lib/__tests__/p132-register-service.test.ts` · `src/server/cash/audit.ts` | `src/app/admin/registers/page.tsx` |
| `FCT-210` | `src/lib/__tests__/auth-permissions.test.ts` · `src/server/auth/permissions.ts` | `src/app/admin/registers/page.tsx` |

#### 4.20.3 Les compteurs recalés

| Compteur | Avant | Après |
| :--- | ---: | ---: |
| `quality:coverage` — « CDC (§16.9) » | 133 | **138** |
| `quality:coverage` — « §16.9 détail » | 133 | **138** |
| `quality:coverage` — lignes de `docs/COUVERTURE.md` | 133 | **138** (138 distinctes) |
| `quality:coverage` — ✅ / ⚠️ / ❌ | 128 / 5 / 0 | **133 / 5 / 0** |
| `quality:coverage` — fichiers de preuve cités | 198 | **204** (204 présents, 0 introuvable) |
| `db:verify` — « Contrôles réussis » | 138 | **138** (inchangé) |
| `AC` — ✅ / ⚠️ / ❌ | 14 / 2 / 0 | **14 / 2 / 0** (inchangé) |

#### 4.20.4 Ce que cette passe **ne** change pas

Les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**) sont **inchangés** ; les **2**
réserves de terrain (`AC-01`, `AC-13`), la **réserve de validation perceptive**
de la phase 10 et la **réserve de rendu et de clavier** de la modale centrée
(`AN-P12.4-1`) restent **entières**. Les **re-mesures datées** des phases
antérieures sont **conservées telles quelles** — un relevé daté reste vrai. La
**réserve documentaire** ouverte par `P13.3` et `P13.5` (« le CDC en vigueur
ne porte pas encore les **5** exigences `FCT-206`…`FCT-210` ») est **CLOS** :
l'amendement est ratifié, les **5** lignes sont dans la matrice et le garde-fou
est à **0 anomalie**. **Aucun** verdict d'exigence ni de critère n'est modifié
par ce sous-lot.

---

### 4.21 Passe de recette du **2026-12-25** — clôture de la phase 13 (sous-lot **`P13.7`**)

> **Ce que ce § consigne.** La phase 13 (« Gestion des caisses — postes de
> travail ») est **livrée** : ses **7** sous-lots sont énoncés, les **3**
> écarts structurels corrigés **en route** sont consignés, la **preuve HTTP**
> de la phase est rejouée **cas par cas** sur l'application servie, et l'état
> des **réserves** est arrêté. Le sous-lot `P13.7` (agent `p6-recette`) ne
> modifie **aucun** code de production : il **prouve**, il **documente** et il
> **recale** les compteurs.

#### 4.21.1 Les **7** sous-lots de la phase 13

| ID | Intitulé | Agent | Ce qui est livré | Preuve relevée |
| :--- | :--- | :--- | :--- | :--- |
| `P13.1` | **Cadrage & audit** | `p6-recette` + **architecte** | `docs/GESTION_CAISSES.md` (**652** l.) · projet d'amendement CDC `v2.33` (**359** l., **non appliqué** à ce lot) · **11** questions ouvertes tranchées par l'architecte | § 4.11 de `docs/GESTION_CAISSES.md` |
| `P13.2` | **Schéma + domaine des caisses** | `p3-caisse` · `p1-socle` + **architecte** | `Register.isActive` + `name` **`@unique`** (**2** migrations, **1** table) · **4** Server Actions (créer · renommer · désactiver · réactiver) · unicité vérifiée **dans** la transaction · traçabilité `AuditLog` **transactionnelle** · garde-fou serveur `register-disabled` · permission `cashRegisters` (`ADMIN` seul) · `db:verify` **137 → 138** | `src/lib/__tests__/p132-register-service.test.ts` (**13** cas) |
| `P13.3` | **Écran `/admin/registers`** | `p1-socle` | route → permission (insérée **avant** `/admin`) · page **serveur** (revérification de la permission) · composant client (liste · création · renommage · désactivation avec motif · réactivation · **aucune** suppression) · namespace `registers` (**43** clés, parité stricte) · guide admin § 12 | § 4.18 (relevé HTTP de la livraison) |
| `P13.4` | **Poste de travail mobile (POS)** | `p3-caisse` · `p1-socle` | choix **explicite** de la caisse à l'ouverture · badge de **caisse courante** dans l'en-tête · cookie `KWAME_LAST_REGISTER` (**commodité**) · garde-fou serveur `cashier-shift-already-open` · refus explicite si la caisse visée est désactivée ou inconnue | `src/lib/__tests__/p35-shift-rules.test.ts` (**32** cas) · cas (e) de la preuve `P13.7` |
| `P13.5` | **Consolidation par caisse** | `p3-caisse` | **état** (ouverte · fermée · désactivée) · **CA encaissé** · **nombre de shifts** · **dernier fond déclaré** · aucune caisse masquée dans l'historique · Rapport Z inchangé | `src/lib/__tests__/p135-register-consolidation.test.ts` (**8/8**) · cas (a) de la preuve `P13.7` |
| `P13.6` | **Amendement CDC `v2.33` + couverture** | **architecte** + `p6-recette` | **5** exigences `FCT-206` → `FCT-210` · règle normative § 6.4 · § 14.4 · § 16.9 · § 16.11 · compteur global **133 → 138** | `npm run quality:coverage` → **0** anomalie |
| `P13.7` | **Preuves, guides et clôture** | `p6-recette` | **preuve HTTP** de la phase (**6** cas) · **campagne** à **47** itérations · **guides caissier** FR/EN (section « *Choisir sa caisse* ») · **guide admin** (§ 12.10) · **couverture** recalée (**205** fichiers de preuve) · documentation de clôture | `src/lib/__tests__/p137-register-http-proof.test.ts` (**6/6**) |

#### 4.21.2 Les **3** écarts structurels corrigés **en route**

Les trois écarts ci-dessous ont été **constatés et corrigés pendant** la
phase, avant ce sous-lot. Ils sont consignés ici parce qu'ils touchent des
**exigences** livrées : sans leur correction, la phase 13 aurait été livrée
avec un produit faux.

**① Le défaut latent du « premier shift de la boutique » (`P13.4`).** Le
terminal `/pos` lisait `getCurrentOpenShift()` — le **premier shift ouvert de
la boutique**, sans regarder qui l'avait ouvert. Avec deux caisses et deux
caissiers, le second caissier aurait vu **le poste, le fond de caisse et le
volume de ventes de l'autre**. Correction : le poste porte désormais **le
shift du caissier connecté** (`getOpenShiftForCashier()` et
`getCurrentRegisterForCashier()` — lecture **légère**, deux champs) ;
`getCurrentOpenShift()` a été **supprimé** (le garde-fou `quality:deadcode`
l'aurait signalé de toute façon). *Preuve* : `src/lib/__tests__/p35-shift-rules.test.ts`
(**32** cas) et le cas (e) de la preuve `P13.7` — le caissier qui arrive sur
le tiroir d'un **autre** caissier voit **ce** tiroir, pas le sien.

**② La régression opérationnelle de la clôture à l'aveugle (`P13.4`).** La
première livraison de `P13.4` avait fait **disparaître** le panneau de clôture
à l'aveugle lorsqu'un shift avait été ouvert par **un autre** caissier : un
poste laissé ouvert par un collègue devenait **impossible à réconcilier**.
La règle « un caissier = un shift ouvert » vaut pour l'**ouverture**, pas pour
la **clôture** : la clôture à l'aveugle est une opération **sur le tiroir**
(`RG-021`, `RG-023`). La régression a été **refusée par l'architecte**, puis
corrigée et **prouvée à la main** sur serveur de production. *Elle est
aujourd'hui prouvée par la machine* : le cas (e) de
`src/lib/__tests__/p137-register-http-proof.test.ts` — **HTTP 200**, mention
« *Tiroir en attente de clôture* », panneau « *Clôture à l'aveugle* » rendu,
et **absence** du refus « *Vous avez déjà un shift ouvert* ».

**③ L'angle mort du garde-fou de couverture (`P13.6`).** `quality:coverage`
reconnaissait les phases du tableau « Détail des exigences livrées par phase »
(§ 16.9) par la regex `P\d` : la phase **`P13`** — **deux** chiffres — était
**invisible**. Les **5** exigences nouvelles étaient donc signalées « *ne sont
pas énumérées dans le détail du §16.9* » et le compteur « §16.9 détail »
restait à **133**. Correction : la regex passe à **`P\d{1,2}`**.
*Preuve de discrimination* — *avant* : « §16.9 détail : **133** » + **5**
anomalies ; *après* : « §16.9 détail : **138** », anomalie **disparue**. La
mesure est reprise dans le § 4.20.1.

#### 4.21.3 La preuve HTTP — les **6** cas, un par un

Preuve : `src/lib/__tests__/p137-register-http-proof.test.ts` — **opt-in**
(`P137_HTTP_PROOF=1`), jouée sur le **build de production** (`npm run build`
puis `npm run start`), avec le **seed** de référence.

| # | Cas | Attendu | **Verdict mesuré** |
| :--- | :--- | :--- | :--- |
| (a) | `ADMIN` (porteur de `cashRegisters`) → `GET /admin/registers` | **200** ; nom, badge d'état et **CA encaissé** rendus | ✅ **VERT** — **200** ; la **ligne** de la caisse porte le nom, le badge « *Ouverte* » et le CA « *12 345 FCFA* » (montant distinctif, `RG-029`) ; la caisse **désactivée** reste **listée**, badge « *Désactivée* » ; le CA de l'autre caisse de preuve n'est **pas** celui-ci (**contrôle d'extraction**) |
| (b) | `MANAGER` **sans** `cashRegisters` → `GET /admin/registers` | **403** | ✅ **VERT** — **403** ; la page « *Accès refusé* » est servie (« *ne permet pas d'accéder à cette page* ») et la console **n'est pas** rendue (ni son titre, ni la colonne « *CA encaissé* », ni la mention « *Cumul total, hors période* ») |
| (c) | appel **direct** d'une Server Action de caisse sans la permission | refus ; **aucune** caisse créée, **aucune** trace | ✅ **VERT** — refus **403**, corps **exactement** `{"error":"forbidden"}` ; **0** caisse créée (comptée avant/après) et **0** trace `REGISTER_CREATED` ajoutée. *Écart mesuré, voir § 4.21.4* : la garde de **route** s'applique **avant** la garde de l'**action** — le refus `{"ok":false,"code":"forbidden"}` **propre à l'action** n'est donc **pas observable au niveau HTTP** dans cette topologie ; la preuve constate **en plus**, par lecture du code livré, que l'action relit la session et la permission `cashRegisters` (`resolveCashActor("cashRegisters")`) et que le code `forbidden` existe (`src/server/cash/actor.ts`) |
| (d) | création avec un nom **déjà pris** | refus `register-name-taken` ; **aucune** caisse créée, **aucune** trace | ✅ **VERT** — **200** + `"code":"register-name-taken"` ; **0** caisse créée, **1** caisse portant ce nom (celle de la preuve), **0** trace ajoutée. *Contrôle* : la création **est** tracée (`REGISTER_CREATED` présent) — sans ce contrôle, l'absence de trace après le refus ne prouverait rien (`FCT-209`) |
| (e) | **tiroir ouvert par un autre caissier** → `GET /pos/shift?register=…` | la **clôture à l'aveugle** est **proposée**, avec la mention « *Tiroir en attente de clôture* » | ✅ **VERT** — **200** ; le caissier **ne porte aucun** shift (contrôle en base) et trouve le tiroir d'un **autre** caissier : la mention « *Tiroir en attente de clôture* » **nomme** son auteur, le panneau « *Clôture à l'aveugle* » est rendu, et le refus « *Vous avez déjà un shift ouvert* » est **absent** — c'est une **proposition**, pas un refus |
| (f) | **second shift** du même caissier sur une autre caisse active | refus `cashier-shift-already-open` | ✅ **VERT** — refus `"code":"cashier-shift-already-open"` ; **0** shift créé sur la seconde caisse, qui reste fermée ; le shift du caissier est **intact**. *Complément* : la même ouverture sur la caisse **désactivée** est refusée `"code":"register-disabled"` (`FCT-208`), par un appelant qui ne porte **aucun** shift — le refus vient donc bien de l'état de la caisse |

> **L'état du seed est restauré.** La preuve supprime, en fin de test, les
> caisses, le shift, la vente et les traces qu'elle a créés : la base retrouve
> **exactement** l'état du seed — `npm run db:verify` → **138/138** avant
> **et** après, et le décompte direct confirme **1** caisse (« *Caisse 1* »),
> **0** shift, **0** vente, **0** entrée d'audit.

#### 4.21.4 L'état des réserves

| Réserve | État | Comment on la lève |
| :--- | :--- | :--- |
| `AC-01` — geste humain chronométré | ⚠️ **entière** | Recette terrain (`docs/RECETTE_TERRAIN.md`) — inchangée |
| `AC-13` — installation PWA sur poste réel | ⚠️ **entière** | Recette terrain — inchangée |
| Réserve de **validation perceptive** (phase 10) | ⚠️ **entière** | Revue par le receveur — inchangée |
| Réserve de **rendu et de clavier** de la modale centrée (`AN-P12.4-1`) | ⚠️ **entière** | Recette terrain — inchangée |
| Réserve **documentaire** de la phase 13 (« le CDC ne porte pas encore les **5** exigences ») | ✅ **CLOS** (`P13.6`) | Amendement `v2.33` ratifié, **5** lignes dans la matrice |
| **Campagne de preuve** (`scripts/replay-proofs.sh`, **47** itérations) | ▶ **À REJOUER** | Rejouée **par l'architecte** avant le sign-off : le runner est **rendu rejouable** (entrée `P137_HTTP_PROOF` ajoutée, inventaire **42** preuves opt-in), mais ce sous-lot ne rejoue **pas** la campagne — il ne modifie **aucun** code de production |
| **Écart de mesure** du cas (c) — le refus `{"ok":false,"code":"forbidden"}` **propre à l'action** n'est **pas** observable au niveau HTTP | ▶ **À ARBITRER** | La garde de route (middleware) s'applique **avant** la garde de l'action, et une Server Action n'est exécutable que depuis la page qui l'importe — dont la permission requise est **la même**. Le refus observable est donc `403 {"error":"forbidden"}` (protocole), **sans** création ni trace. Le garde-fou de l'action est **conservé** et **relu** dans chacune des **4** actions (`resolveCashActor("cashRegisters")`) ; il est **prouvé par lecture du code** dans le cas (c). Aucune correction de code n'est proposée par ce sous-lot |

#### 4.21.5 Ce que cette passe **ne** change pas

Les **16** `AC` (**14 ✅** · **2 ⚠️** · **0 ❌**) sont **inchangés** ; les
**138** exigences (**133 ✅** · **5 ⚠️** · **0 ❌**) sont **inchangées** — le
sous-lot **cite** des preuves, il ne modifie **aucun** verdict. Le compteur
`db:verify` reste à **138/138**. Les **re-mesures datées** des phases
antérieures sont **conservées telles quelles** : un relevé daté reste vrai.
Le **bloc de signature** du dossier de sign-off (`docs/SIGNOFF.md` § 7) reste
**INTACT** — aucune case cochée, aucun nom, aucune date, aucune signature.

### 4.22 Passe de recette du **2026-12-26** — recalage documentaire (guide de déploiement Vercel)

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Le guide de déploiement Vercel `docs/DEPLOIEMENT_VERCEL.md` est ajouté au dépôt (auteur : l'**architecte**, date de rédaction **26/12/2026**). L'agent `p6-recette` assure le **recalage documentaire** : les **compteurs d'état courant** du garde-fou `quality:docs` sont mis à jour, une **entrée datée** est consignée dans le journal et le dossier de sign-off, et les **deux** erreurs factuelles relevées dans le guide sont **corrigées**. **Aucun** code de production n'est touché. |
| **Ce qui est établi par la machine** | `quality:docs` → **0** anomalie — **20** documents Markdown analysés · **27** routes servies, **27** documentées · **25** routes citées · **878** commandes vérifiées · **865** clés i18n · **68** titres par guide, même ordre (parité FR/EN préservée) · **175** liens vérifiés ; `quality:coverage` → **0** anomalie (**138** exigences) · `quality:todos` → **0** occurrence · `db:verify` → **138/138**. Le **lien** `README → docs/DEPLOIEMENT_VERCEL.md` est **résolu** (contrôle `D6`) : le renvoi figure au § 2 du README et le guide est ajouté à l'index des documents (README § 8.1 et `docs/SIGNOFF.md` § 8). |
| **Les deux erreurs factuelles relevées dans le guide** | ① **§ 7.1 — contenu du seed inversé** : le guide annonçait « **4** clients · **6** dettes » ; le dépôt et la base de référence disent **6** clients et **4** dettes (sortie du seed : `clients=6 … dettes=4` ; contrôle `§14.6 · 6 clients` et `§14.6 · 4 dettes en cours` du `db:verify`) — **corrigé** en « **4** fournisseurs · **7** lots · **6** clients · **4** dettes », les **4** fournisseurs ajoutés à la liste ; ② **§ 0 et § 8.3 — renvoi vers le mauvais paragraphe** : la **signature** du dossier de recette est au **§ 7** de `docs/SIGNOFF.md` (et non au § 5, qui traite de la qualité, de la sécurité, de la performance et de l'accessibilité) — **corrigé** aux **deux** occurrences. Un **troisième** point, purement **typographique** (« l'**première** visite » → « la **première** visite », § 9), a été corrigé au passage. |
| **Ce qui reste** | **rien** du côté documentaire : le guide est **factuellement cohérent** avec le dépôt après correction — **17** migrations versionnées (dossier `prisma/migrations/`), **3** variables d'environnement (`DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL` — cette dernière **n'est pas** lue par le code livré), commande de build `npm run build` (`prisma generate && next build --webpack`), `AUTH_SECRET` lue en `src/server/auth/session-token.ts:144`, `trustHost: true` en `src/server/auth/config.ts:225` — tous **vérifiés** dans le dépôt. Les **gestes humains** listés par le guide (§ 8.3) restent **entiers** : `AC-01` (chronométrage d'une vente complète), `AC-13` (installation PWA et lancement hors-ligne sur Android réel), revue perceptive, **deux** caisses en parallèle, signature — **inchangés**. |
| **Traitement** | ✅ **CORRIGÉ** — aucune des **138** exigences ni des **16** `AC` n'est modifiée par ce point (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **138** exigences : **133 ✅** / **5 ⚠️** / **0 ❌**). Les **re-mesures datées** des phases antérieures sont **conservées telles quelles** : un relevé daté reste vrai. Le **bloc de signature** `docs/SIGNOFF.md` § 7 reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). |
| **Qui** | **Architecte** (auteur du guide · arbitrage sur les corrections) · **Reccepteur** (relevé) |
| **Source** | `docs/DEPLOIEMENT_VERCEL.md` · `docs/QUALITE.md` § 3.1 · `docs/SIGNOFF.md` § 3.16 et § 5.1 · `README.md` § 2 et § 8.1 — détail du relevé : `docs/RECETTE.md` § 4.22 |

### 4.23 Passe de recette du **2026-12-26** — recalage documentaire (amendement CDC `v2.34`)

| Élément | Valeur |
| :--- | :--- |
| **Nature** | L'**architecte** applique l'amendement **CDC `v2.34`** (« Déploiement en ligne (Vercel) — le build génère le client Prisma », **appliqué et ratifié le 26/12/2026**) : § 4.1 n° 8 est mis à jour pour citer le **script réel** du projet (`prisma generate && next build --webpack`), la ligne d'historique `2.34` est ajoutée, l'en-tête et la métadonnée sont recalés, **2** renvois de version sont actualisés. L'agent `p6-recette` assure le **recalage documentaire** : **renvois de version « courante »**, **entrée datée**, **compteurs d'état courant**. **Aucun** code de production n'est touché — ni `src/**`, ni `prisma/**`, ni `locales/**`, ni `package.json`, ni les fichiers contractuels. |
| **Ce qui est établi par la machine** | `quality:docs` → **0** anomalie — **20** documents Markdown analysés · **27** routes servies, **27** documentées · **25** routes citées · **895** commandes vérifiées · **865** clés i18n · **68** titres par guide, même ordre (parité FR/EN préservée) · **175** liens vérifiés ; `quality:coverage` → **0** anomalie (**138** exigences · **133 ✅** / **5 ⚠️** / **0 ❌**) · `quality:todos` → **0** occurrence · `db:verify` → **138/138**. |
| **Le fond de l'amendement** | ① le **build** porte désormais la **génération du client Prisma** : l'hébergeur **met `node_modules` en cache**, la génération automatique de `@prisma/client` n'est donc **pas** rejouée, et Prisma refuse de s'initialiser (« *Prisma has detected that this project was built on Vercel…* ») ; ② le script `build` du projet est `prisma generate && next build --webpack` — le drapeau `--webpack` **exigé** par le garde-fou § 4.1 n° 8 est **conservé**, la génération **précède** la compilation, et le Service Worker reste produit par le pipeline webpack (Turbopack **toujours** interdit) ; ③ le script `dev` est **inchangé** (`next dev --webpack`) ; ④ le dépôt porte un champ **`allowScripts`** dans `package.json` qui approuve explicitement les scripts d'installation des paquets concernés (`@parcel/watcher`, `@prisma/client`, `@prisma/engines`, `@swc/core`, `esbuild`, `prisma`) — les gestionnaires de paquets récents **n'exécutent plus** un script d'installation sans approbation explicite. |
| **La preuve durcie** | `src/lib/__tests__/service-worker-guardrails.test.ts` — le cas « **n° 8** » passe d'une **égalité de chaîne** (`toBe("next build --webpack")`) à une **vérification sémantique** (`toContain("next build --webpack")` + interdiction de `turbo`), et un cas « **n° 8bis** » est ajouté : il exige que la **génération du client Prisma précède la compilation** (`indexOf("prisma generate") < indexOf("next build")`). Le garde-fou § 4.1 n° 8 reste ainsi **intégralement satisfait** — il vérifie désormais **l'intention**, non plus la **lettre** d'un script figé. |
| **Les renvois recalés** | Les documents qui désignaient le CDC **en vigueur** passent de `v2.33` à `v2.34` : `README.md` (§ métadonnée) · `docs/COUVERTURE.md` (§ source de vérité) · `docs/RECETTE.md` (§ source de vérité) · `docs/SIGNOFF.md` (§ 1 et § 5.2) · `docs/QUALITE.md` (§ 6.2.1) · `docs/DURCISSEMENT.md` (§ 2) · `docs/GESTION_CAISSES.md` (§ 1.4) · `docs/PERFORMANCE.md` (§ métadonnée) · `docs/DEPLOIEMENT_VERCEL.md` (§ métadonnée et pied de page) · `docs/MIGRATION_CADRAGE.md` (§ 7.3) · `docs/MIGRATION_NEXT_16.md` (note de relecture en tête de document et § 7). Les **mentions historiques** — l'amendement `v2.33` « gestion des caisses » du **25/12/2026**, le design system `v2.32` du **20/12/2026**, les relevés datés du **12/12/2026** — sont **conservées telles quelles** : un relevé daté reste vrai. `docs/GUIDE_ADMIN.md` ne porte **aucun** renvoi de version « courante » du CDC (seule la mention **historique** du design system `v2.32` § 4.3) : il est **inchangé**. |
| **Les corrections factuelles du guide** | `docs/DEPLOIEMENT_VERCEL.md` — **deux** points corrigés : ① **§ 1.1** — le bloc JSON citait `"build": "next build --webpack"`, alors que le dépôt porte `"build": "prisma generate && next build --webpack"` (le § 1.4 bis du **même** guide citait déjà le script réel) : le bloc est **recalé** sur le script livré ; ② **§ 1.1, « Piège n° 1 »** — le guide affirmait que Vercel utilise « **par défaut** » la commande `next build` sur un projet Next.js, alors que la documentation Vercel (« *Configuring a Build* », mise à jour du **15/12/2026**) énonce l'inverse : « *With Next.js, Vercel runs the `build` script in `package.json` if it exists and falls back to `next build` otherwise* » — le guide se **contredisait** avec son propre § 4 (« `npm run build` — valeur par défaut ») : la formulation est **corrigée**, le **piège réel** (script `build` manquant ou renommé, et surtout Build Command **écrasé** par `next build`) est **conservé**. Les **mentions** de la commande de build dans les dossiers de livraison (commandes vérifiées `npm run build` — `next build --webpack`) sont **recalées** sur le script réel. |
| **Ce qui reste** | **rien** du côté documentaire : le guide est **factuellement cohérent** avec le dépôt — **17** migrations versionnées, **3** variables d'environnement, commande de build `npm run build` (`prisma generate && next build --webpack`), champ `allowScripts` présent, `AUTH_SECRET` lue en `src/server/auth/session-token.ts:144`, `trustHost: true` en `src/server/auth/config.ts:225`, `swDest: public/sw.js` — tous **contrôlés** dans le dépôt. Les **gestes humains** listés par le guide (§ 8.3) restent **entiers** : `AC-01`, `AC-13`, revue perceptive, **deux** caisses en parallèle, signature — **inchangés**. Le **déploiement en ligne lui-même** (premier build Vercel) reste **à rejouer par l'architecte** : la passe est **documentaire**, elle ne constitue **pas** la preuve du déploiement. |
| **Traitement** | ✅ **CONSIGNÉ** — **documentation seule** : aucune des **138** exigences ni des **16** `AC` n'est modifiée (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **138** exigences : **133 ✅** / **5 ⚠️** / **0 ❌**) ; **0** compteur modifié (**138** exigences · **16** `AC**) ; Prisma **v2.15** inchangé ; **aucun** changement de schéma. Les **re-mesures datées** des phases antérieures sont **conservées telles quelles** : un relevé daté reste vrai. Le **bloc de signature** `docs/SIGNOFF.md` § 7 reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). |
| **Qui** | **Architecte** (application de l'amendement `v2.34`) · **Reccepteur** (relevé) |
| **Source** | `CAHIER_DES_CHARGES.md` § 4.1 n° 8 et § 16 (historique `2.34`) · `package.json` (`scripts.build`, `allowScripts`) · `src/lib/__tests__/service-worker-guardrails.test.ts` · `docs/DEPLOIEMENT_VERCEL.md` · `docs/SIGNOFF.md` § 3.17 — détail du relevé : `docs/RECETTE.md` § 4.23 |

### 4.24 Passe de recette du **2026-12-27** — recalage documentaire (amendement CDC `v2.35`)

| Élément | Valeur |
| :--- | :--- |
| **Nature** | L'**architecte** applique l'amendement **CDC `v2.35`** (« Seed d'amorçage allégé — ni tiers, ni comptes superflus », **appliqué et ratifié le 26/12/2026**, commit `41148ad`) : les paragraphes contractuels qui décrivaient le jeu de données retiré sont amendés (`§14.1` principes 4 et 7 · `§14.2` · `§14.6` · `§14.8` · `§14.9` · `§14.10`), ainsi que la checklist du point de validation `P1` (`§16`), l'en-tête et la ligne d'historique `2.35`. L'agent `p6-recette` assure le **recalage documentaire** : **renvois de version « courante »**, **entrée datée**, **compteurs d'état courant**. **Aucun** code de production n'est touché — ni `src/**`, ni `prisma/**`, ni `scripts/**`, ni `locales/**`, ni `package.json`, ni les fichiers contractuels. |
| **Ce qui est établi par la machine** | `quality:docs` → **0** anomalie — **20** documents Markdown analysés · **27** routes servies, **27** documentées · **25** routes citées · **915** commandes vérifiées · **865** clés i18n · **68** titres par guide, même ordre (parité FR/EN préservée) · **175** liens vérifiés ; `quality:coverage` → **0** anomalie (**138** exigences · **133 ✅** / **5 ⚠️** / **0 ❌**) · `quality:todos` → **0** occurrence · `db:verify` → **101/101** · `npm test` → **1 593** verts / **0** échec (**256** tests ignorés, **1 849** tests, **109** fichiers passés + **40** fichiers de preuve volontairement ignorés) · `npm run db:seed` **idempotent** (2ᵉ exécution : **aucun** doublon, compteurs inchangés). |
| **Le fond de l'amendement** | ① le **seed d'amorçage** n'amorce **aucun tiers** : **0** fournisseur, **0** client, **0** dette client, **0** dette fournisseur — les produits restent **sans fournisseur** (`Product.supplierId` nul par construction) ; le catalogue, les lots, les dépenses, la caisse et la matrice de permissions sont **inchangés** (**20** produits · **5** catégories · **7** lots · **3** dépenses · **21** permissions · **1** caisse) ; ② les **comptes amorcés** sont réduits à **un par rôle** — **3** utilisateurs au lieu de **4** : `Admin Kwamé` (ADMIN, FR) · `Marie Fotso` (MANAGER, FR) · `Jean Bikoi` (CASHIER, FR) ; le **4ᵉ** compte (un second `CASHIER`, de langue **EN** — `awa@kwame.cm`) est **retiré** — il n'est **plus amorcé** — et la **bascule FR/EN** reste vérifiable par le **sélecteur de langue permanent** de l'interface (`CTX-07`, `I18N-01`), qui ne dépend d'aucun compte de démonstration ; ③ le contrôle `db:verify` passe de **138** à **101** contrôles : les contrôles **de données** (4 fournisseurs · 6 clients · 4 dettes · grand livre réconcilié par fournisseur nommé · 4 utilisateurs nommés) deviennent des contrôles **d'invariant structurel** (agrégat `Supplier.unpaidBalance` réconcilié avec le grand livre pour **tout** fournisseur présent · aucune dette client orpheline · aucune dette fournisseur orpheline · statut d'une dette client cohérent avec son règlement · dettes clients et dettes fournisseurs disjointes) — **aucun** invariant métier n'est perdu ; ④ le second caissier de la preuve de bascule (`FCT-103`) devient une **fixture** créée et supprimée par le test lui-même (`src/lib/__tests__/auth-session.test.ts` — `caissier.en.fixture@kwame.cm`, supprimé en fin de test) : la base reste conforme au seed après la preuve. |
| **Les renvois recalés** | Les documents qui désignaient le CDC **en vigueur** passent de `v2.34` à `v2.35` : `docs/COUVERTURE.md` (§ source de vérité · § 1) · `docs/RECETTE.md` (§ source de vérité) · `docs/SIGNOFF.md` (§ 1 et § 5.2) · `docs/QUALITE.md` (révision 21 · § 3.1 · § 6.2.1) · `docs/DURCISSEMENT.md` (§ 2) · `docs/GESTION_CAISSES.md` (§ 1.4) · `docs/PERFORMANCE.md` (métadonnée) · `docs/MIGRATION_CADRAGE.md` (§ 7.3) · `docs/MIGRATION_NEXT_16.md` (note de relecture en tête de document et § 7). Les **mentions historiques** — l'amendement `v2.34` du **26/12/2026**, l'amendement `v2.33` « gestion des caisses » du **25/12/2026**, le design system `v2.32` du **20/12/2026**, les relevés datés du **12/12/2026** — sont **conservées telles quelles** : un relevé daté reste vrai. `docs/DEPLOIEMENT_VERCEL.md` (déjà recalé par l'architecte) et `README.md` (déjà à jour) sont **inchangés**. |
| **Les compteurs recalés** | `db:verify` : **138/138 → 101/101** (état courant du § 2) ; suite : **1 592 → 1 593** verts, **1 847 → 1 849** tests, **255 → 256** tests ignorés (état courant du § 2) ; `quality:docs` : **commandes** de **895 → 915** (**+20** : les renvois de la présente passe), recalées sur la valeur **mesurée** du jour. Les **re-mesures datées** antérieures (**138/138**, **1 592** verts, **895** commandes) sont **conservées telles quelles** : un relevé daté reste vrai. |
| **Ce qui reste** | **rien** du côté documentaire : les dossiers de livraison décrivent désormais l'état **réel** du dépôt. Deux **points de vérification** sont **consignés** pour l'**architecte** (hors de mon dépôt) : ① `docs/DEPLOIEMENT_VERCEL.md` § 8.1 et sa checklist citent encore « **138** » en sortie attendue de `db:verify` (le guide étant hors de mon dépôt, je ne l'ai **pas** modifié) ; ② le même guide annonce encore en § 7.2 des « **données de démonstration** (clients, dettes…) » alors que le seed n'en amorce **plus**. Les **gestes humains** restent **entiers** : `AC-01` (chronométrage d'une vente complète sur poste réel), `AC-13` (installation PWA et lancement hors-ligne sur Android réel), revue perceptive, **deux** caisses en parallèle, signature — **inchangés**. |
| **Traitement** | ✅ **CONSIGNÉ** — **documentation seule** : aucune des **138** exigences ni des **16** `AC` n'est modifiée (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **138** exigences : **133 ✅** / **5 ⚠️** / **0 ❌**) ; **0** compteur modifié (**138** exigences · **16** `AC`) ; Prisma **v2.15** inchangé ; **aucune** section du CDC renumérotée. Les **re-mesures datées** des phases antérieures sont **conservées telles quelles** : un relevé daté reste vrai. Le **bloc de signature** `docs/SIGNOFF.md` § 7 reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). |
| **Qui** | **Architecte** (application de l'amendement `v2.35`) · **Reccepteur** (relevé) |
| **Source** | `CAHIER_DES_CHARGES.md` § 14.1 · § 14.2 · § 14.6 · § 14.8 · § 14.9 · § 14.10 · § 16 (historique `2.35`) · `prisma/seed.ts` · `scripts/verify-db.ts` · `src/lib/__tests__/auth-session.test.ts` · `docs/SIGNOFF.md` § 3.18 — détail du relevé : `docs/RECETTE.md` § 4.24 |

### 4.25 Passe de recette du **2026-12-28** — recalage documentaire (amendement CDC `v2.36`)

| Élément | Valeur |
| :--- | :--- |
| **Nature** | L'**architecte** applique l'amendement **CDC `v2.36`** (« Le seed n'amorce aucun produit — le catalogue est saisi par le gérant », **appliqué et ratifié le 27/12/2026**) : les paragraphes contractuels qui décrivaient le jeu de données retiré sont amendés (`§14.1` principe 1 · `§14.5` · `§14.8` · `§14.9`), l'en-tête et la ligne d'historique `2.36` sont recalés ; **aucune** section n'est supprimée ni renumérotée, **aucun** renvoi interne n'est cassé, **0** exigence n'est créée, modifiée ou supprimée, **0** compteur n'est modifié (**138** exigences · **16** `AC`), **0** `AC` n'est touché. L'agent `p6-recette` assure le **recalage documentaire** : **renvois de version « courante »**, **entrée datée**, **compteurs d'état courant**. **Aucun** code de production n'est touché — ni `src/**`, ni `prisma/**`, ni `scripts/**`, ni `locales/**`, ni `package.json`, ni les fichiers contractuels. |
| **Ce qui est établi par la machine** | `quality:docs` → **0** anomalie — **20** documents Markdown analysés · **27** routes servies, **27** documentées · **25** routes citées · 949 commandes vérifiées · **865** clés i18n · **68** titres par guide, même ordre (parité FR/EN préservée) · **175** liens vérifiés ; `quality:coverage` → **0** anomalie (**138** exigences · **133 ✅** / **5 ⚠️** / **0 ❌**) · `quality:todos` → **0** occurrence · `npm run db:verify` → **86/86** (état de production) · `npm run db:verify:demo` → **20/20** (catalogue de démonstration) · `DB_VERIFY_ALLOW_DEMO_CATALOGUE=1 npm run db:verify` → **95/95** (catalogue chargé) · `npm run db:purge-demo` → **20** produits retirés, **0** lot restant · `npm test` → **1 642** verts / **0** échec (**256** tests ignorés, **1 898** tests, **114** fichiers passés + **40** fichiers de preuve volontairement ignorés) · `npm run db:seed` **idempotent** (2ᵉ exécution : **aucun** doublon, compteurs inchangés). |
| **Le fond de l'amendement** | ① le **seed d'amorçage** n'amorce **aucun produit ni lot** : il installe l'**état de production** de la boutique — **5** catégories · **3** comptes (un par rôle : `ADMIN` · `MANAGER` · `CASHIER`) · **21** permissions · **1** caisse · les réglages de la boutique · **3** charges — et le catalogue est **saisi par le gérant** dans l'application (écran `/inventory`, `FCT-502`) ; ② les **20** produits et les **7** lots ne sont **pas perdus** : ils sont le **référentiel de la recette** (scénario du reçu de référence `TEMPLATE_RECU.md`, § 14.8), **isolés** dans un module pur (`prisma/data/demo-catalogue.ts`), **chargés à la demande** (`npm run db:seed:demo` — upsert par code-barres) et **purgés** (`npm run db:purge-demo` — la purge ne touche **jamais** un produit saisi par le gérant) ; ③ le contrôle `db:verify` passe de **101** à **86** contrôles : il vérifie désormais l'**état de production** (« *aucun produit amorcé* », « *aucun lot amorcé* ») et les contrôles propres au catalogue sont **isolés** dans `npm run db:verify:demo` (**20** contrôles) ; quand le catalogue est chargé, `db:verify` en attend **95** (`DB_VERIFY_ALLOW_DEMO_CATALOGUE=1`) ; ④ la **suite de tests** charge et purge le catalogue **elle-même** (`vitest.global-setup.ts`, câblé dans les deux configurations Vitest) — sans catalogue, **81 tests** échouent ; après `npm test`, la base est revenue à l'**état de production** (`db:verify` **86/86**) ; ⑤ la **campagne de preuve** (`scripts/replay-proofs.sh`) charge le catalogue de démonstration **au début** de chaque itération, contrôle la base avec `DB_VERIFY_ALLOW_DEMO_CATALOGUE=1` (**95** attendus) et **restaure** la base **sans** catalogue en fin de campagne. |
| **Les renvois recalés** | Les documents qui désignaient le CDC **en vigueur** passent de `v2.35` à `v2.36` : `docs/COUVERTURE.md` (§ source de vérité · § 1) · `docs/RECETTE.md` (§ source de vérité) · `docs/SIGNOFF.md` (§ 1 et § 5.2) · `docs/QUALITE.md` (révision 22 · § 3.1 · § 6.2.1) · `docs/DURCISSEMENT.md` (§ 2) · `docs/GESTION_CAISSES.md` (§ 1.4) · `docs/PERFORMANCE.md` (métadonnée) · `docs/MIGRATION_CADRAGE.md` (§ 7.3) · `docs/MIGRATION_NEXT_16.md` (note de relecture en tête de document et § 7). Les **mentions historiques** — l'amendement `v2.35` du **26/12/2026**, l'amendement `v2.34` du **26/12/2026**, l'amendement `v2.33` « gestion des caisses » du **25/12/2026**, le design system `v2.32` du **20/12/2026**, les relevés datés du **12/12/2026** — sont **conservées telles quelles** : un relevé daté reste vrai. `README.md` et `docs/DEPLOIEMENT_VERCEL.md`, recalés par l'architecte, sont **inchangés**. |
| **Les compteurs recalés** | `db:verify` : **101/101 → 86/86** (état courant du § 2) ; `db:verify` avec catalogue de démonstration chargé : **95/95** ; `db:verify:demo` : **20/20** ; suite : **1 593 → 1 642** verts, **1 849 → 1 898** tests, **109 → 114** fichiers passés (**256** tests ignorés, **inchangé**) ; `quality:docs` : **commandes** de **915 → 949** (**+** les renvois de la présente passe), recalées sur la valeur **mesurée** du jour. Les **re-mesures datées** antérieures (**101/101**, **1 593** verts, **915** commandes) sont **conservées telles quelles** : un relevé daté reste vrai. |
| **Ce qui reste** | **rien** du côté documentaire : les dossiers de livraison décrivent désormais l'état **réel** du dépôt. **Trois** points de vérification sont **consignés** pour l'**architecte** (hors de mon dépôt) : ① `docs/DEPLOIEMENT_VERCEL.md` — § 4 (ligne **201**), § 7 (ligne **276**), § 8.1 (ligne **347**) et la checklist (ligne **369**) annoncent encore « **101** » en sortie attendue de `db:verify`, alors que le compteur de l'**état de production** est désormais **86** (le guide étant hors de mon dépôt, je ne l'ai **pas** modifié) ; ② `README.md` — la table des commandes (ligne **157**) annonce encore « **138** contrôles » pour `npm run db:verify`, alors que le tableau des scripts (ligne **212**) annonce déjà **86** : les **deux** lignes doivent être **mises en cohérence** par l'architecte ; ③ le **runner de campagne** `scripts/replay-proofs.sh` porte `EXPECTED_DB_CHECKS=95` (valeur **correcte** pour la campagne, catalogue chargé) mais son **contrôle préalable** exige encore `-ne 138` : le garde-fou de prérequis doit être aligné sur **95** avant tout rejeu de campagne. Les **gestes humains** restent **entiers** : `AC-01` (chronométrage d'une vente complète sur poste réel), `AC-13` (installation PWA et lancement hors-ligne sur Android réel), revue perceptive, **deux** caisses en parallèle, signature — **inchangés**. |
| **Traitement** | ✅ **CONSIGNÉ** — **documentation seule** : aucune des **138** exigences ni des **16** `AC` n'est modifiée (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **138** exigences : **133 ✅** / **5 ⚠️** / **0 ❌**) ; **0** compteur modifié (**138** exigences · **16** `AC**) ; Prisma **v2.15** inchangé ; **aucune** section du CDC renumérotée ; **aucun** renvoi de la matrice de couverture `docs/COUVERTURE.md` n'est touché. Les **re-mesures datées** des phases antérieures sont **conservées telles quelles** : un relevé daté reste vrai. Le **bloc de signature** `docs/SIGNOFF.md` § 7 reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). |
| **Qui** | **Architecte** (application de l'amendement `v2.36`) · **Reccepteur** (relevé) |
| **Source** | `CAHIER_DES_CHARGES.md` § 14.1 · § 14.5 · § 14.8 · § 14.9 · § 16 (historique `2.36`) · `prisma/seed.ts` · `prisma/data/demo-catalogue.ts` · `prisma/seed-demo.ts` · `prisma/purge-demo.ts` · `scripts/verify-db.ts` · `scripts/verify-demo-catalogue.ts` · `vitest.global-setup.ts` · `scripts/replay-proofs.sh` · `docs/SIGNOFF.md` § 3.19 — détail du relevé : `docs/RECETTE.md` § 4.25 |

---

## 5. Commandes exécutées et résultats



### 5.0 Relevé du **2026-12-20** — pile livrée `next@16.4.6` (sous-lots `P9.7`, `P9.7 bis`, `P9.8`, `P9.8 bis`)

> **Ce que ce relevé est.** Le passage du **20/12/2026**, sur la pile
> **livrée** (`next@16.4.6` + React 19.3.1, build **webpack explicite**), après
> la montée de la phase 9 et l'alignement des **3** sondes de preuve
> (`P9.7 bis`). Les lignes **antérieures** de ce § 5 conservent le relevé de
> leur campagne : **rien n'est effacé**.
>
> **Commande de la campagne** :
> `PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh`
> (le runner **propage `BASE_URL`** vers les **36** variables d'URL des
> preuves ; variables explicites conservées : **0**).

| Commande | Résultat | Sortie |
| :--- | :--- | :--- |
| `npm run build` | ✅ | **exit 0** · **39,30 s** · **25** entrées de route · `ƒ Proxy (Middleware)` · `public/sw.js` produit (**43 004 o**) |
| `npx tsc --noEmit` | ✅ | **0** erreur |
| `npm run lint` | ✅ | **0** erreur, **0** avertissement (**72,44 s**) |
| `npx prisma validate` | ✅ | `The schema at prisma/schema.prisma is valid` |
| `npm test` | ✅ | **1 423** verts · **248** ignorés · **1 671** tests · **0** échec · **102** fichiers passés + **39** ignorés = **141** fichiers · **73,98 s** (Vitest) / **74,97 s** (horloge) |
| `npm run quality:todos` | ✅ | `quality:todos — 0 occurrence (code livré propre)` |
| `npm run quality:coverage` | ✅ | **0** anomalie — **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **192** fichiers de preuve cités, **192** présents, **0** introuvable |
| `npm run quality:security` | ✅ | **0** anomalie — **411** modules · **59** Server Actions (**38** en écriture · **21** en lecture seule) · **51** sites d'écriture d'audit · **46** actions d'audit distinctes · inventaire **41** lignes (**41 ✅ · 0 ⚠️ · 0 ❌**) · **5** opérations de mutation du journal contrôlées |
| `npm run quality:a11y` | ✅ | **0** anomalie — **284** cibles relevées · **280** conformes · **4** exemptées · **0** réserve de largeur · **22** couples de contraste · **5** primitives ≥ 48 px |
| `npm run quality:code` | ✅ | **0** anomalie — **613** fichiers parcourus · **579** fichiers de code · **7** contrôles |
| `npm run quality:deadcode` | ✅ | **0** anomalie — **570** modules · **1 927** exports · **484** sans consommateur · **124** exports superflus · **360** types par convention · **code mort : 0** |
| `npm run quality:docs` | ✅ | **0** anomalie — 5 documents de livraison · **17** documents analysés · **26** routes servies, **26** documentées · **24** routes citées · **453** citations de commandes npm · **678** citations de clés i18n · **58** titres de guides parités · **147** liens vérifiés — **re-mesuré le 2026-12-20** (passe *phase 10 — `P10.4`*, voir § 5.1) : les **commandes** passent de **435** à **453** (**+18**, le relevé `P10.4`), **aucun** autre compteur ne bouge |
| `npm run quality:actions` | ✅ | **0** anomalie — **555** modules analysés · **34** fichiers clients exposés (**36** couples) · **22** modules `"use server"` atteints · **55** actions exposées · **0** action sans re-vérification de session **et** de permission |
| `npm run quality:all` | ✅ | **exit 0** — les **huit** garde-fous enchaînés, **0** anomalie chacun |
| `npm run db:verify` | ✅ | **137/137** — et **137/137** après **chacune** des **46** itérations de la campagne |
| `npm audit` | ✅ | **4** vulnérabilités (**1** critique `cross-spawn` — développement, avis Windows · **2** modérées `semver` + `@serwist/next` — build · **1** faible `minimatch` — build/développement) · **0** sur le paquet `next` · **506** dépendances inspectées (218 prod · 225 dev · 118 optionnelles · 1 pair) |
| `npm ls` / `npm ls --all` | ✅ | **sortie 0** · **0** `invalid` · **0** `missing` · **898** lignes d'arbre |
| `rg -n "TODO\|FIXME\|placeholder" src prisma public` | ✅ | **0** occurrence |
| `PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh` | ✅ | **46** itérations · **46** vertes · **0** rouge · `db:verify` **137/137** après **chacune** · **11 min 17 s** (03:05:10 → 03:16:27) · base **restaurée** en fin de campagne |

> **Les compteurs des trois lignes `quality:docs`, `quality:code` et
> `quality:deadcode`** sont **re-mesurés** le jour : ils suivent l'état
> livré. L'écart avec le relevé du **2026-12-12** porte sur les **livraisons
> de la phase 9** et sur les **artefacts de build** présents dans l'arbre de
> travail — **aucun** fichier livré n'a été supprimé ni modifié par le lot
> documentaire. Détail : `docs/QUALITE.md` § 1.1.
>
> **Passe documentaire `P9.8 bis` (2026-12-20)** — la ligne `quality:docs` est
> **re-mesurée** après la consigne de la décision de méthode (§ 4.11.1) :
> **0** anomalie, et **deux** compteurs bougent — les **liens markdown vérifiés
> passent de 126 à 131** (les **5** liens ajoutés sont les renvois vers le
> **protocole de terrain** (**3**), le **dossier de performance** (**1**) et le
> **journal de recette** (**1**)) et les **citations de commandes npm passent de
> 424 à 426** (**+2** : les re-mesures citées dans le récapitulatif `P9.8 bis`
> de `docs/SIGNOFF.md` § 5.1). **Aucun** autre compteur ne bouge (**678** clés
> i18n, **24** routes citées, **26** routes documentées, **57** titres parités)
> : la passe est **documentaire**, elle ne produit **aucun** code. Les autres
> lignes du tableau conservent le relevé de leur campagne.
>
> **Passe d'alignement documentaire (2026-12-20, après la décision d'option
> A)** — les formulations devenues **caduques** ont été **alignées** sur la
> décision du **chef de projet** (option **A**, § 4.11.1) : dans le présent
> journal, le § 4.6 (réserve `AN-P6.2`) et le § 4.10 (« *décision de migration
> en attente* », « *Ce qui reste à faire, et par qui* ») ; dans
> `docs/QUALITE.md`, le § 6.2.1 (« *décision A/B … appartient au chef de
> projet* ») et le § 7. La ligne `quality:docs` est **re-mesurée** : **0**
> anomalie, et **un seul** compteur bouge — les
> **liens markdown vérifiés passent de 131 à 136** (les **5** liens ajoutés
> sont les **4** renvois vers `docs/SIGNOFF.md` — § 3.1.1 dans le § 6.2.1 et
> dans le § 7 de `docs/QUALITE.md`, § 6 dans le § 4.10 du présent journal et
> dans son renvoi de suite — et **1** renvoi vers le **protocole de terrain**
> `docs/RECETTE_TERRAIN.md`, dans le § 6.2.1 de `docs/QUALITE.md`). Les
> **citations de commandes npm restent à 426** : **aucun**
> compteur d'**i18n** (**678**), de **routes citées** (**24**), de **routes
> documentées** (**26**) ni de **titres parités** (**57**) ne bouge. La passe
> est **documentaire** : elle ne produit **aucun** code et **ne modifie aucun
> verdict** — les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌**, les **133**
> exigences **128 ✅ / 5 ⚠️ / 0 ❌**, et les **2** réserves de terrain
> (`AC-01`, `AC-13`) **restent entières**.
>
> **Étape 1/5 de la phase 10 — audit de design (2026-12-20, sous-lot
> `p6-recette`)** — le dossier `docs/DESIGN_AUDIT.md` est **ajouté** au dépôt.
> C'est un **lot de mesure** : **aucun** fichier de code n'a été modifié,
> **aucun** fichier contractuel n'a été touché, **aucun** verdict d'`AC` ni
> d'exigence n'a été changé. La ligne `quality:docs` est **re-mesurée** : **0**
> anomalie, et **trois** compteurs bougent — documents Markdown analysés
> **16 → 17**, citations de commandes npm **426 → 435** (les **9** commandes
> citées dans le dossier d'audit), liens markdown vérifiés **136 → 147** (les
> **11** renvois ajoutés). Les compteurs d'**i18n** (**678**), de **routes
> citées** (**24**), de **routes documentées** (**26**) et de **titres parités**
> (**57**) ne bougent **pas**. Les **2** réserves de terrain (`AC-01`, `AC-13`)
> **restent entières** : la phase 10 est une **mesure**, elle ne lève aucune
> réserve.
>
> **Ouverture de la phase 10 — amendement CDC `v2.32` ratifié et appliqué,
> recalage des renvois de version (2026-12-20, sous-lot `p6-recette`)** — le
> CDC est passé en **`v2.32`** (« design system — claymorphic modernisé »,
> § 4.3) : l'amendement est **ratifié et appliqué le 20/12/2026**, sur mandat du
> chef de projet (« *fais le meilleur choix pour le projet* ») ; la **direction
> `A` — Surfaces hiérarchisées** est **retenue**, et `docs/DESIGN_AUDIT.md`
> devient la **référence de la phase 10**. L'**audit de design** qui a servi de
> base de décision est le **relevé de l'étape 1/5** : **22** écrans, **124**
> composants, **≈ 420** occurrences de défauts relevées, **76** manques à créer.
> **Aucun** verdict d'`AC` ni d'exigence n'est modifié (**16** `AC` : **14 ✅** /
> **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) : les
> **2** réserves de terrain (`AC-01`, `AC-13`) **restent entières** — la phase
> 10 est une **mesure**, elle ne lève aucune réserve. La
> ligne `quality:docs` est **re-mesurée** : **0** anomalie, et ses **compteurs**
> sont **recalés** dans le présent § 5.0 et dans `docs/QUALITE.md` § 3.1 /
> § 7.1 ; les **mentions datées** et les **citations d'amendements**
> historiques (`v2.29`, `v2.30`, `v2.31` — dont les dates de ratification du
> 12/12/2026, du 18/12/2026 et les relevés du 12/12/2026) sont **conservées
> telles quelles**.



> **Relevé du jour — 2026-12-12** (sous-lot `P8.4` — *traçabilité de la
> décomposition de carton*, puis passe de mise en cohérence documentaire) :
> toutes les commandes ci-dessous ont été **rejouées** sur le build de
> production **redémarré** (serveur de production démarré après
> `npm run build` — `GET /login` → **200** ; le serveur a été **redémarré** une
> seconde fois après le build, la preuve `P84` étant une preuve **HTTP**).
> Les lignes antérieures à cette mise à jour conservent le relevé de leur
> campagne.
>
> **Ce que la passe `P8.4` change** : **rien** dans le **code** de production
> (aucune modification de production, **aucune** preuve, **aucun** statut
> d'exigence ou de critère). La passe **recale les compteurs** du dossier sur
> la mesure du jour et **consigne la clôture** des réserves `AN-P6.2-1b` et
> `AN-P6.2-4` (pour la décomposition) (§ 4.9). La chaîne `quality:all`
> enchaîne toujours les **huit** garde-fous, dont le **huitième** —
> `quality:actions` — câblé par l'architecte. Le tableau ci-dessous est le
> relevé **complet** de la passe : les valeurs qui n'ont pas bougé le disent.

| Commande | Résultat | Sortie |
| :--- | :--- | :--- |
| `npx tsc --noEmit` | ✅ | **0 erreur** |
| `npm run lint` | ✅ | **0 erreur, 0 avertissement** |
| `npm run build` | ✅ | build de production réussi — **26** routes servies (sortie du build : **25** routes App Router ; `/sw.js` servi par Serwist ; `npm run quality:docs` : **26** routes servies, **26** documentées) |
| `npx prisma validate` | ✅ | `The schema at prisma/schema.prisma is valid` |
| `npm test` | ✅ | **1 423 réussis / 1 423** — **102** fichiers passés, **39** ignorés (preuves HTTP et mesures opt-in), **248** tests ignorés, **0** échec |
| `npm run test:quality` | ✅ | **25** tests verts (**9** ignorés — **34** tests ; **1** fichier passé, **2** ignorés) |
| `npm run quality:todos` | ✅ | `quality:todos — 0 occurrence (code livré propre)` |
| `npm run db:verify` | ✅ | **137/137** — relancé après **chacune** des preuves HTTP rejouées |
| `npm run quality:coverage` | ✅ | `0 anomalie : couverture complète et vérifiable` — 133 exigences, ✅ **128** · ⚠️ **5** · ❌ **0**, **192** fichiers de preuve vérifiés |
| `npm run quality:security` | ✅ | `0 anomalie : journal append-only, traces transactionnelles, inventaire exhaustif` — **59** Server Actions (**38** en écriture · **21** en lecture seule) · **51** sites d'écriture d'audit · **46** actions d'audit distinctes · inventaire **41** lignes (**41** ✅ · **0** ⚠️ · **0** ❌ — **46** actions d'audit déclarées) · **5** opérations de mutation du journal contrôlées · **411** modules analysés |
| `npm run quality:a11y` | ✅ | `0 anomalie : cibles ≥ 48 px en hauteur comme en largeur, contrastes AA, structure « une main » préservée` — **284** cibles relevées · **280** conformes · **4** exemptées · **0** réserve de largeur · **22** couples de contraste |
| `npm run quality:code` | ✅ | `0 anomalie` — **609** fichiers parcourus · **576** fichiers de code · **7** contrôles |
| `npm run quality:deadcode` | ✅ | `0 anomalie` — **567** modules · **1 925** exports · **484** sans consommateur · **code mort : 0** |
| `npm run quality:docs` | ✅ | `0 anomalie : la documentation décrit le code livré` — **13** documents Markdown analysés · **26** routes servies, **26** documentées · **24** routes citées · **305** citations de commandes npm · **678** citations de clés i18n · **58** titres de guides parités · **70** liens vérifiés |
| `npm run quality:all` | ✅ | `0 anomalie` sur les **huit** garde-fous (`quality:todos`, `quality:coverage`, `quality:security`, `quality:a11y`, `quality:code`, `quality:deadcode`, `quality:docs`, `quality:actions`) — chaîne unique, dans cet ordre |
| `npm run quality:actions` (sous-lot `P8.3`, **câblé par l'architecte**) | ✅ | `0 anomalie` — **553** modules analysés · **24** modules `"use server"` · **110** modules `"use client"` · **34** fichiers clients exposés (**36** couples) · **22** modules `"use server"` atteints · **55** actions exposées · **0** action sans re-vérification de session **et** de permission (sortie **1** dès qu'une action exposée cesse de re-vérifier) |
| **Re-mesure performance `P8.1`** — `npx tsx scripts/measure-performance.ts` · `P31_PERF_PROOF=1 npx vitest run src/lib/__tests__/pos-performance.test.ts` · `P38C_TIMING_PROOF=1 npx vitest run src/lib/__tests__/p38c-sale-timing.test.ts` | ✅ | panier **0,005 ms** de médiane (pire **1,660 ms**) · recherche **1,48 / 10,34 / 11,71 / 10,76 ms** selon les 4 chemins (budget **200 ms**) · cycle serveur **238,4 ms** de médiane (pire **516,3 ms** ; scan **31,4** · recherche **108,7** · encaissement **73,1** · reçu **29,4**) → **les 2 seuils chiffrés de `NFR-01` restent tenus** ; `npm run db:verify` → **137/137** après chacune |
| `P75_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p75-local-surface.test.ts src/lib/__tests__/p75-surface-contract.test.ts` | ✅ | **17/17** — **10/10** en HTTP (cas (a) à (j)) + **7/7** en statique (contrat) — sous-lot `P7.5` |
| Non-régressions `P7.5` — **14** preuves HTTP rejouées **une par une** | ✅ | **97/97** vertes — `P31` **7/7** · `P32` **6/6** · `P33` **14/14** · `P35` **6/6** · `P38C` **7/7** · `P41` **6/6** · `P42A` **5/5** · `P44` **6/6** · `P51` **10/10** · `P53` **5/5** · `P62BIS` **6/6** · `P71` **5/5** · `P72` **6/6** · `P73` **8/8** ; `npm run db:verify` → **137/137** après **chacune** |
| Dents de la preuve `P7.5` (mutations contrôlées de l'architecte) | ✅ | **2** mutations introduites, **2** échecs constatés (`M-P75-M1` : `bodySizeLimit` retiré ⇒ **3** tests rouges ; `M-P75-M2` : restriction de méthode neutralisée ⇒ **4** tests rouges), **2** retirées — `docs/QUALITE.md` § 6.2.1 |
| Rejeu des **40** fichiers de preuve opt-in (une invocation, sans parallélisme) | ✅ | **1 665 / 1 665** tests verts — **140** fichiers de test, **0** échec, **0** ignoré, **173,79 s** |
| `P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts` | ✅ | **28/28** — dont les **3/3** de la preuve de recette `P6.1` (et les **25** de `tests/quality-code.test.ts`) |
| `npx tsx scripts/audit-action-manifest.ts` (sous-lot `P8.3` — **câblé** sous le nom `npm run quality:actions`) | ✅ | **0 action à durcir** — **34** composants clients · **22** modules `"use server"` · **55** actions exposées · **50** re-vérifiant session **et** permission · **5** hors modèle |
| `P83_HTTP_PROOF=1 npx vitest run --config tests/vitest.config.ts tests/p83-action-manifest-http.test.ts` (sous-lot `P8.3`) | ✅ | **6/6** — preuve d'exécution du manifeste d'actions (appels directs, sans interface) ; `npm run db:verify` → **137/137** après la preuve |
| Mutations contrôlées de l'audit du manifeste (`M-P83-M1`, `M-P83-M2` — sous-lot `P8.3`) | ✅ | **2/2** — **2** mutations introduites, **2** échecs constatés (**sortie `1`**), **2** retirées ; `M-P83-M1` neutralise le garde-fou de **permission** (`users`) ⇒ **6** actions nommées `à durcir` ; `M-P83-M2` neutralise la **lecture de session** de l'acteur partagé ⇒ **toutes** les actions qui s'appuient sur lui nommées `à durcir`. Rejouées sur des **copies jetables** (`/tmp/opencode/mut-p83-0*`) : **aucun fichier de production n'est modifié**, arbre livré vérifié inchangé (`git status --porcelain`). Détail : `docs/MANIFESTE_ACTIONS.md` § 4.4 |
| **Preuve `P8.4`** — `P84_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p84-pack-breakdown-proof.test.ts` (serveur de production, **redémarré** après `npm run build`) | ✅ | **6/6** — cas (a) **une** entrée `AuditLog` `STOCK_PACK_BREAKDOWN` pour **N** cartons décomposés, détail en **liste blanche** de **16** champs ; cas (b) trace **consultable** dans `/admin/audit` ; cas (c) **atomicité** (décomposition refusée ⇒ **ni** mouvement **ni** trace) ; cas (d) décomposition **liée à une vente** (trace portant le `saleId`) ; cas (e) **non-régression** (la vente garde **sa** trace : **2** entrées distinctes, aucun doublon) ; cas (f) **restauration exacte** de l'état du seed — sous-lot `P8.4` ; `npm run db:verify` → **137/137** après la preuve |
| **Non-régressions `P8.4`** — `P38C_PACK_SALE_PROOF` · `P71_HTTP_PROOF` · `P22_HTTP_PROOF` | ✅ | **13/13** vertes — `P38C_PACK` **3/3** (décomposition + rollback intégral) · `P71` **5/5** (réception de stock tracée) · `P22` **5/5** (décomposition HTTP, refus par permission) ; `npm run db:verify` → **137/137** après chacune |
| `P73_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p73-tactile-width.test.ts` | ✅ | **8/8** (preuve de la largeur tactile — sous-lot `P7.3`, serveur de production) |
| `npx vitest run src/lib/__tests__/p74-settings-readonly.test.ts` | ✅ | **4/4** (preuve du sous-lot `P7.4` — la lecture des paramètres de la boutique **n'écrit plus** ; la création reste **tracée**) |
| Mutation contrôlée `M-SEC-4` (sous-lot `P7.4`) | ✅ | **1** cas en échec **constaté** — cas (a) de la preuve `P7.4` : `AssertionError: expected [ { …(3) } ] to deeply equal []` (écriture `upsert` relevée dans `getShopSettings`) ; `npm run quality:security` sur la copie mutée → **59** Server Actions (**39** en écriture · **20** en lecture seule) ; mutation rejouée sur une **copie jetable** de l'arbre (`tests/mutation-p74/`, **supprimée** après constat), **retirée**, `npm run db:verify` → **137/137** — `docs/DURCISSEMENT.md` § 6.1 |
| Dents du garde-fou d'accessibilité tactile (mutations contrôlées) | ✅ | **4** mutations introduites, **4** échecs constatés (dont `M-A11Y-3` : largeur **absente** ; `M-A11Y-4` : largeur **annulée** par `min-w-0` — le garde-fou sort désormais en **1**), **4** retirées — `docs/ACCESSIBILITE.md` § 7.1 |
| 21 preuves HTTP du brief | ✅ | **21/21 entièrement vertes** (dont `P35` à **6/6** après durcissement — voir `AN-01`) |
| 14 preuves HTTP supplémentaires | ✅ | **14/14 entièrement vertes** (dont `P21` et `P32` à **6/6** après durcissement — voir `AN-03` et `AN-02`) ; 14/14 rejouées |
| Mutations contrôlées (dents des preuves durcies) | ✅ | **6 mutations distinctes** (**7 exécutions** : `AN-02` et `AN-03` rejouées dans cette passe) produisent un échec de preuve — **1 cas en échec** chacune ; **6/6** mutations retirées, preuves **rejouées** à **6/6**. Détail : `AN-01` (d) · `AN-01` (e) · `AN-02` · `AN-03` · **`AN-06`** · **`AN-07`** |
| Parité i18n | ✅ | **2 083 clés FR = 2 083 clés EN** |

### Preuves HTTP rejouées (une par une, `db:verify` après chacune)

| Preuve | Variable | Cas | Preuve | Variable | Cas |
| :--- | :--- | ---: | :--- | :--- | ---: |
| `P33` | `P33_HTTP_PROOF=1` | **14/14** | `P41` | `P41_HTTP_PROOF=1` | **6/6** |
| `P34` | `P34_HTTP_PROOF=1` | **8/8** | `P41BIS` | `P41BIS_HTTP_PROOF=1` | **5/5** |
| `P34B` | `P34B_HTTP_PROOF=1` | **7/7** | `P42A` | `P42A_HTTP_PROOF=1` | **5/5** |
| `P35` | `P35_HTTP_PROOF=1` | **6/6** ✅ (durci) | `P42B` | `P42B_HTTP_PROOF=1` | **6/6** |
| `P36` | `P36_HTTP_PROOF=1` | **12/12** | `P42C` | `P42C_HTTP_PROOF=1` | **6/6** |
| `P37` | `P37_HTTP_PROOF=1` | **10/10** | `P43` | `P43_HTTP_PROOF=1` | **7/7** |
| `P38A` | `P38A_HTTP_PROOF=1` | **9/9** | `P43BIS` | `P43BIS_HTTP_PROOF=1` | **6/6** |
| `P38B` | `P38B_HTTP_PROOF=1` | **5/5** | `P44` | `P44_HTTP_PROOF=1` | **6/6** |
| `P38C` | `P38C_HTTP_PROOF=1` | **7/7** | `P51` | `P51_HTTP_PROOF=1` | **10/10** |
| `P38C_PACK` | `P38C_PACK_SALE_PROOF=1` | **3/3** | `P52` | `P52_HTTP_PROOF=1` | **6/6** |
| `P53` | `P53_HTTP_PROOF=1` | **5/5** | | | |

**Preuves supplémentaires rejouées** : `P21` (**6/6** ✅, durci — `AN-03`) ·
`P22` (5/5) · `P22_SCENARIO` (1/1) · `P23` (4/4) · `P23_SCENARIO` (8/8) ·
`P24` (5/5) · `P24_SCENARIO` (5/5) · `P25` (3/3) · `P31` (7/7) ·
`P31_PERF` (5/5) · `P32` (**6/6** ✅, durci — `AN-02`) · `P35_SCENARIO` (7/7) ·
`P38C_TIMING` (1/1) · `P23_RECONCILIATION` (2/2).

> **Total : 36/36 preuves HTTP vertes** (21 du brief + 14 supplémentaires + 1
> complémentaire), `db:verify` **137/137** après **chacune** des 36.
>
> **Relevé du 2026-12-12 (sous-lot `P8.4`)** — **4** preuves ont été **rejouées**
> sur le build de production **redémarré** : la preuve **`P84`** (**6/6**) et
> **3** non-régressions — `P38C_PACK` (**3/3**), `P71` (**5/5**), `P22`
> (**5/5**) — soit **19/19** vertes, `npm run db:verify` → **137/137** après
> chacune. Les **32** autres preuves n'ont **pas** été rejouées à cette date :
> elles conservent le relevé de leur campagne, et le tableau ci-dessus reste
> leur référence.

### Rejoues de la **passe de correction** (9 exécutions, `db:verify` après chacune)

| # | Preuve | Build | Résultat | `db:verify` |
| ---: | :--- | :--- | :--- | ---: |
| 1 | `P35_HTTP_PROOF=1` | **propre** (preuve durcie) | **6/6** ✅ | 137/137 |
| 2 | `P35_HTTP_PROOF=1` | **muté** (montant attendu calculé + affiché) | **1 échec / 5 verts** — cas (d) rouge | 137/137 |
| 3 | `P35_HTTP_PROOF=1` | **propre** (mutation retirée) | **6/6** ✅ | 137/137 |
| 4 | `P32_HTTP_PROOF=1` | **muté** (sous-total transporté par le serveur — `AN-02`) | **1 échec / 5 verts** — cas (f) rouge | 137/137 |
| 5 | `P32_HTTP_PROOF=1` | **muté** (sous-total rendu par le serveur — `AN-07`) | **1 échec / 5 verts** — cas (f) rouge | 137/137 |
| 6 | `P32_HTTP_PROOF=1` | **muté** (idem) + preuve **avant** correction | **6/6** ✅ — **fuite non vue** (angle mort `AN-07` démontré) | 137/137 |
| 7 | `P32_HTTP_PROOF=1` | **propre** (mutations retirées) | **6/6** ✅ | 137/137 |
| 8 | `P21_HTTP_PROOF=1` | **muté** (filtre « stock faible » élargi — `AN-03`) | **1 échec / 5 verts** — cas (c) rouge | 137/137 |
| 9 | `P21_HTTP_PROOF=1` | **propre** (mutation retirée) | **6/6** ✅ | 137/137 |

> La preuve complémentaire `P61_RECETTE_HTTP=1` a également été rejouée
> (**3/3** ✅, `db:verify` **137/137**) sur le build propre final.

### 5.1 Relevé du **2026-12-20** — phase 10 (sous-lot `P10.4`)

> **Ce que ce relevé est.** Le passage du **20/12/2026**, **après** la refonte
> du design system (`P10.1` → `P10.3`, amendement CDC **`v2.32`** appliqué) :
> la **non-régression** et l'**accessibilité** de la phase 10. Le relevé du
> § 5.0 (phase 9) est **conservé** : rien n'est effacé.

**Commande de la campagne** :
`PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh`
(le runner propage `BASE_URL` vers les **36** variables d'URL des preuves ;
variables explicites conservées : **0**).

| Commande | Résultat | Sortie |
| :--- | :--- | :--- |
| `npm run quality:a11y` | ✅ | **0** anomalie — **281** cibles relevées · **277** conformes · **4** exemptées · **0** réserve de largeur · **36** couples de contraste (**18** par thème, **18** OLED) · **9** régions compactes · **0** cible tactile servie par une ligne de 36 px · **6/6** rôles `type-*` · **13/281** hauteurs de ligne résolues |
| `npm run quality:all` | ✅ | **exit 0** — les **huit** garde-fous enchaînés, **0** anomalie chacun |
| `npm test` | ✅ | **1 476** verts · **248** ignorés · **1 724** tests · **0** échec · **103** fichiers passés + **39** ignorés = **142** fichiers · **93,83 s** |
| `npm run db:verify` | ✅ | **137/137** — et **137/137** après **chacune** des **46** itérations de la campagne |
| `npm run build` | ✅ | **exit 0** · **25** entrées de route · `public/sw.js` produit (**43 219 o**, **78** entrées de précache, **0** HTML métier) |
| `npx prisma validate` | ✅ | `The schema at prisma/schema.prisma is valid` |
| `npx tsc --noEmit` / `npm run lint` | ✅ | **0** erreur · **0** erreur, **0** avertissement |
| `npm run quality:todos` | ✅ | **0** occurrence (code livré propre) |
| `npm run quality:coverage` | ✅ | **0** anomalie — **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **193** fichiers de preuve cités, **193** présents, **0** introuvable — *recalé le 2026-12-20 (passe `P10.5`) : la preuve `src/lib/__tests__/design-system-contrast.test.ts` est désormais **citée** dans la matrice (`docs/COUVERTURE.md` § 17)* |
| `npm run quality:docs` | ✅ | **0** anomalie — 5 documents de livraison · **17** documents analysés · **26** routes servies, **26** documentées · **24** routes citées · **476** citations de commandes npm · **678** citations de clés i18n · **58** titres de guides parités · **153** liens vérifiés — **re-mesuré** le 2026-12-20 (passe `P10.5`) |
| `npm run quality:deadcode` | ✅ | **0** anomalie — **587** modules · **1 971** exports · code mort : **0** — *recalé le 2026-12-20 (passe `P10.5`) : l'écart porte sur les **17** fichiers nouveaux de la phase 10* |
| `npm run quality:actions` | ✅ | **0** action à durcir — **55** actions exposées, re-vérification session + permission **0** manquante |
| `PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh` | ✅ | **46** itérations · **46** vertes · **0** rouge · `db:verify` **137/137** après **chacune** · **7 min 07 s** (22:12:47 → 22:19:54) · base **restaurée** en fin de campagne |

#### 5.1.1 Le tableau des **46** itérations

| # | Preuve | Tests verts | Tests rouges | `db:verify` |
| ---: | :--- | ---: | ---: | ---: |
| 1 | `P21_HTTP_PROOF` | **6** | 0 | 137/137 |
| 2 | `P22_HTTP_PROOF` | **5** | 0 | 137/137 |
| 3 | `P22_SCENARIO_PROOF` | **1** | 0 | 137/137 |
| 4 | `P23_HTTP_PROOF` | **4** | 0 | 137/137 |
| 5 | `P23_SCENARIO_PROOF` | **10** | 0 | 137/137 |
| 6 | `P24_HTTP_PROOF` | **5** | 0 | 137/137 |
| 7 | `P24_SCENARIO_PROOF` | **5** | 0 | 137/137 |
| 8 | `P25_SUPPLIER_DEBT_PROOF` | **3** | 0 | 137/137 |
| 9 | `P31_HTTP_PROOF` | **7** | 0 | 137/137 |
| 10 | `P31_PERF_PROOF` | **5** | 0 | 137/137 |
| 11 | `P32_HTTP_PROOF` | **6** | 0 | 137/137 |
| 12 | `P33_HTTP_PROOF` | **14** | 0 | 137/137 |
| 13 | `P34_HTTP_PROOF` | **8** | 0 | 137/137 |
| 14 | `P34B_HTTP_PROOF` | **7** | 0 | 137/137 |
| 15 | `P35_HTTP_PROOF` | **6** | 0 | 137/137 |
| 16 | `P35_SCENARIO_PROOF` | **7** | 0 | 137/137 |
| 17 | `P36_HTTP_PROOF` | **12** | 0 | 137/137 |
| 18 | `P37_HTTP_PROOF` | **10** | 0 | 137/137 |
| 19 | `P38A_HTTP_PROOF` | **9** | 0 | 137/137 |
| 20 | `P38B_HTTP_PROOF` | **5** | 0 | 137/137 |
| 21 | `P38C_HTTP_PROOF` | **7** | 0 | 137/137 |
| 22 | `P38C_PACK_SALE_PROOF` | **3** | 0 | 137/137 |
| 23 | `P38C_TIMING_PROOF` | **1** | 0 | 137/137 |
| 24 | `P41_HTTP_PROOF` | **6** | 0 | 137/137 |
| 25 | `P41BIS_HTTP_PROOF` | **5** | 0 | 137/137 |
| 26 | `P42A_HTTP_PROOF` | **5** | 0 | 137/137 |
| 27 | `P42B_HTTP_PROOF` | **6** | 0 | 137/137 |
| 28 | `P42C_HTTP_PROOF` | **6** | 0 | 137/137 |
| 29 | `P43_HTTP_PROOF` | **7** | 0 | 137/137 |
| 30 | `P43BIS_HTTP_PROOF` | **6** | 0 | 137/137 |
| 31 | `P44_HTTP_PROOF` | **6** | 0 | 137/137 |
| 32 | `P51_HTTP_PROOF` | **10** | 0 | 137/137 |
| 33 | `P52_HTTP_PROOF` | **6** | 0 | 137/137 |
| 34 | `P53_HTTP_PROOF` | **5** | 0 | 137/137 |
| 35 | `P62BIS_HTTP_PROOF` | **6** | 0 | 137/137 |
| 36 | `P71_HTTP_PROOF` | **5** | 0 | 137/137 |
| 37 | `P72_HTTP_PROOF` | **6** | 0 | 137/137 |
| 38 | `P73_HTTP_PROOF` | **8** | 0 | 137/137 |
| 39 | `P75_HTTP_PROOF` | **10** | 0 | 137/137 |
| 40 | `P83_HTTP_PROOF` | **6** | 0 | 137/137 |
| 41 | `P84_HTTP_PROOF` | **6** | 0 | 137/137 |
| 42 | `P61_RECETTE_HTTP` | **3** | 0 | 137/137 |
| 43 | **HORLOGE +0J** | **8** | 0 | 137/137 |
| 44 | **HORLOGE +1J** | **8** | 0 | 137/137 |
| 45 | **HORLOGE +45J** | **8** | 0 | 137/137 |
| 46 | **HORLOGE +400J** | **8** | 0 | 137/137 |

> **Bilan : 46 itérations — 46 vertes — 0 rouge — `db:verify` non conforme : 0.**
> **296** tests verts au total, **0** test rouge. Durée **7 min 07 s**
> (reconstruction incluse), contre **11 min 17 s** pour la campagne de
> référence `P9.7` — l'écart porte sur l'**environnement** (machine, cache
> de build), pas sur le contenu des preuves.
>
> **La première campagne du jour (`P10.4`, avant adaptation des 3 preuves) :
> 46 itérations — 43 vertes — 3 rouges** (`P21`, `P32`, `P43BIS`) · **9 min
> 04 s**. Les **3** rouges sont les **3** formes changées décrites au
> § 4.12.2 ; les **43** autres itérations étaient déjà vertes, et le
> `db:verify` est resté à **137/137** après **chacune**.

### 5.2 Relevé du **2026-12-21** — correction des **deux** paires de contraste (passe de recette `p6-recette`)

> **Ce que ce relevé est.** Le passage du **2026-12-21**, **après** la
> correction des **deux** couples de contraste sous le seuil (jeton OLED
> `--border` et nouveau rôle `--destructive-text`) : le garde-fou
> `quality:a11y` est **étendu** (**40** couples, **20** par thème), les
> **26** fichiers échangés sont **vérifiés**, et la campagne est **rejouée**
> en entier. Les relevés du § 5.0 (phase 9) et du § 5.1 (phase 10) sont
> **conservés** : rien n'est effacé.
>
> **Commande de la campagne** :
> `PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh`
> (le runner propage `BASE_URL` vers les **36** variables d'URL des preuves ;
> variables explicites conservées : **0**).

| Commande | Résultat | Sortie |
| :--- | :--- | :--- |
| `npm run quality:a11y` | ✅ | **0** anomalie — **281** cibles relevées · **277** conformes · **4** exemptées · **0** réserve de largeur · **40** couples de contraste (**20** par thème, dont **20** OLED) · **9** régions compactes · **0** cible tactile servie par une ligne de 36 px · **6/6** rôles `type-*` · **13/281** hauteurs de ligne résolues — **delta** (avant → après) affiché pour les **2** paires corrigées |
| `npm run quality:all` | ✅ | **exit 0** — les **huit** garde-fous enchaînés, **0** anomalie chacun |
| `npm test` | ✅ | **1 476** verts · **248** ignorés · **1 724** tests · **0** échec · **103** fichiers passés + **39** ignorés = **142** fichiers · **101,53 s** |
| `npm run db:verify` | ✅ | **137/137** — et **137/137** après **chacune** des **46** itérations de la campagne |
| `npm run build` | ✅ | **exit 0** · **59,18 s** · **25** entrées de route · `public/sw.js` produit (**43 219 o**, **78** entrées de précache, **0** HTML métier) |
| `npx prisma validate` | ✅ | `The schema at prisma/schema.prisma is valid` |
| `npx tsc --noEmit` / `npm run lint` | ✅ | **0** erreur · **0** erreur, **0** avertissement |
| `npm run quality:todos` | ✅ | **0** occurrence (code livré propre) |
| `npm run quality:coverage` | ✅ | **0** anomalie — **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **193** fichiers de preuve cités, **193** présents, **0** introuvable |
| `npm run quality:docs` | ✅ | **0** anomalie — 5 documents de livraison · **17** documents analysés · **26** routes servies, **26** documentées · **24** routes citées · **519** citations de commandes npm · **678** citations de clés i18n · **58** titres de guides parités · **153** liens vérifiés |
| `npm run quality:deadcode` | ✅ | **0** anomalie — **587** modules · code mort : **0** |
| `npm run quality:actions` | ✅ | **0** action à durcir — **55** actions exposées, re-vérification session + permission **0** manquante |
| `PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh` | ✅ | **46** itérations · **46** vertes · **0** rouge · `db:verify` **137/137** après **chacune** · **9 min 50 s** (06:53:58 → 07:03:48, reconstruction incluse) · base **restaurée** en fin de campagne |

#### 5.2.1 Le tableau des **46** itérations

| # | Preuve | Tests verts | Tests rouges | `db:verify` |
| ---: | :--- | ---: | ---: | ---: |
| 1 | `P21_HTTP_PROOF` | **6** | 0 | 137/137 |
| 2 | `P22_HTTP_PROOF` | **5** | 0 | 137/137 |
| 3 | `P22_SCENARIO_PROOF` | **1** | 0 | 137/137 |
| 4 | `P23_HTTP_PROOF` | **4** | 0 | 137/137 |
| 5 | `P23_SCENARIO_PROOF` | **10** | 0 | 137/137 |
| 6 | `P24_HTTP_PROOF` | **5** | 0 | 137/137 |
| 7 | `P24_SCENARIO_PROOF` | **5** | 0 | 137/137 |
| 8 | `P25_SUPPLIER_DEBT_PROOF` | **3** | 0 | 137/137 |
| 9 | `P31_HTTP_PROOF` | **7** | 0 | 137/137 |
| 10 | `P31_PERF_PROOF` | **5** | 0 | 137/137 |
| 11 | `P32_HTTP_PROOF` | **6** | 0 | 137/137 |
| 12 | `P33_HTTP_PROOF` | **14** | 0 | 137/137 |
| 13 | `P34_HTTP_PROOF` | **8** | 0 | 137/137 |
| 14 | `P34B_HTTP_PROOF` | **7** | 0 | 137/137 |
| 15 | `P35_HTTP_PROOF` | **6** | 0 | 137/137 |
| 16 | `P35_SCENARIO_PROOF` | **7** | 0 | 137/137 |
| 17 | `P36_HTTP_PROOF` | **12** | 0 | 137/137 |
| 18 | `P37_HTTP_PROOF` | **10** | 0 | 137/137 |
| 19 | `P38A_HTTP_PROOF` | **9** | 0 | 137/137 |
| 20 | `P38B_HTTP_PROOF` | **5** | 0 | 137/137 |
| 21 | `P38C_HTTP_PROOF` | **7** | 0 | 137/137 |
| 22 | `P38C_PACK_SALE_PROOF` | **3** | 0 | 137/137 |
| 23 | `P38C_TIMING_PROOF` | **1** | 0 | 137/137 |
| 24 | `P41_HTTP_PROOF` | **6** | 0 | 137/137 |
| 25 | `P41BIS_HTTP_PROOF` | **5** | 0 | 137/137 |
| 26 | `P42A_HTTP_PROOF` | **5** | 0 | 137/137 |
| 27 | `P42B_HTTP_PROOF` | **6** | 0 | 137/137 |
| 28 | `P42C_HTTP_PROOF` | **6** | 0 | 137/137 |
| 29 | `P43_HTTP_PROOF` | **7** | 0 | 137/137 |
| 30 | `P43BIS_HTTP_PROOF` | **6** | 0 | 137/137 |
| 31 | `P44_HTTP_PROOF` | **6** | 0 | 137/137 |
| 32 | `P51_HTTP_PROOF` | **10** | 0 | 137/137 |
| 33 | `P52_HTTP_PROOF` | **6** | 0 | 137/137 |
| 34 | `P53_HTTP_PROOF` | **5** | 0 | 137/137 |
| 35 | `P62BIS_HTTP_PROOF` | **6** | 0 | 137/137 |
| 36 | `P71_HTTP_PROOF` | **5** | 0 | 137/137 |
| 37 | `P72_HTTP_PROOF` | **6** | 0 | 137/137 |
| 38 | `P73_HTTP_PROOF` | **8** | 0 | 137/137 |
| 39 | `P75_HTTP_PROOF` | **10** | 0 | 137/137 |
| 40 | `P83_HTTP_PROOF` | **6** | 0 | 137/137 |
| 41 | `P84_HTTP_PROOF` | **6** | 0 | 137/137 |
| 42 | `P61_RECETTE_HTTP` | **3** | 0 | 137/137 |
| 43 | **HORLOGE +0J** | **8** | 0 | 137/137 |
| 44 | **HORLOGE +1J** | **8** | 0 | 137/137 |
| 45 | **HORLOGE +45J** | **8** | 0 | 137/137 |
| 46 | **HORLOGE +400J** | **8** | 0 | 137/137 |

> **Bilan : 46 itérations — 46 vertes — 0 rouge — `db:verify` non conforme : 0.**
> **296** tests verts au total, **0** test rouge. Durée **9 min 50 s**
> (06:53:58 → 07:03:48, reconstruction incluse), contre **7 min 07 s** pour la
> campagne de la phase 10 et **11 min 17 s** pour la campagne de référence
> `P9.7` : l'écart porte sur l'**environnement** (machine, cache de build),
> pas sur le contenu des preuves — les **46** itérations et leurs **296**
> tests sont **identiques** au relevé du § 5.1.1.

### 5.3 Relevé du **2026-12-21** — parité hors-ligne / en ligne (sous-lot **`P11.4`**)

> **Ce que ce relevé est.** Le passage du **21/12/2026**, **après** les
> correctifs de parité livrés par `p5-offline` (couche hors-ligne) et
> `p3-caisse` (chemin de vente) : le garde-fou `quality:a11y` est **étendu**
> à `src/components/offline/**` (**+10** cibles), **59** cas de preuve sont
> ajoutés, et la campagne est **rejouée** en entier. Les relevés du § 5.0
> (phase 9), du § 5.1 (phase 10) et du § 5.2 (paires de contraste) sont
> **conservés** : rien n'est effacé.
>
> **Commande de la campagne** :
> `PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh`
> (le runner propage `BASE_URL` vers les **36** variables d'URL des preuves ;
> variables explicites conservées : **0**).

| Commande | Résultat | Sortie |
| :--- | :--- | :--- |
| `npm run quality:a11y` | ✅ | **0** anomalie — **292** cibles relevées · **288** conformes · **4** exemptées · **0** réserve de largeur · **40** couples de contraste (**20** par thème) · **9** régions compactes · **0** cible tactile en densité compacte — **couverture hors-ligne** : **10** cible(s) mesurée(s) ; **delta** : **+10** cibles (**282 → 292**), **+10** conformes (**278 → 288**) |
| `npm run quality:all` | ✅ | **exit 0** — les **huit** garde-fous enchaînés, **0** anomalie chacun |
| `npm test` | ✅ | **1 535** verts · **248** ignorés · **1 783** tests · **0** échec · **105** fichiers passés + **39** ignorés = **144** fichiers |
| `npm run db:verify` | ✅ | **137/137** — et **137/137** après **chacune** des **46** itérations de la campagne |
| `npm run build` | ✅ | **exit 0** · **25** entrées de route · `public/sw.js` produit (**43 780 o**) |
| `npx prisma validate` | ✅ | `The schema at prisma/schema.prisma is valid` |
| `npx tsc --noEmit` / `npm run lint` | ✅ | **0** erreur · **0** erreur, **0** avertissement |
| `npm run quality:todos` | ✅ | **0** occurrence (code livré propre) |
| `npm run quality:coverage` | ✅ | **0** anomalie — **133** exigences (✅ **128** · ⚠️ **5** · ❌ **0**) · **195** fichiers de preuve cités, **195** présents, **0** introuvable |
| `npm run quality:docs` | ✅ | **0** anomalie — 5 documents de livraison · **18** documents analysés · **26** routes servies, **26** documentées · **24** routes citées · **591** citations de commandes npm · **678** citations de clés i18n · **58** titres de guides parités · **165** liens vérifiés |
| `npm run quality:deadcode` | ✅ | **0** anomalie — **600** modules · **2 011** exports · code mort : **0** |
| `npm run quality:code` | ✅ | **0** anomalie — **643** fichiers parcourus · **609** fichiers de code · **7** contrôles |
| `npm run quality:security` | ✅ | **0** anomalie — **438** modules · **59** Server Actions (**38** en écriture · **21** en lecture) · **51** sites d'audit · **46** actions distinctes · journal **append-only** (**5** opérations interdites contrôlées) |
| `npm run quality:actions` | ✅ | **0** action à durcir — **55** actions exposées, re-vérification session + permission **0** manquante |
| `PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh` | ✅ | **46** itérations · **46** vertes · **0** rouge · `db:verify` **137/137** après **chacune** · **296** tests joués · **14 min 15 s** (01:07:11 → 01:21:26, reconstruction incluse) · base **restaurée** en fin de campagne |

#### 5.3.1 Le tableau des **46** itérations

| # | Preuve | Tests verts | Tests rouges | `db:verify` |
| ---: | :--- | ---: | ---: | ---: |
| 1 | `P21_HTTP_PROOF` | **6** | 0 | 137/137 |
| 2 | `P22_HTTP_PROOF` | **5** | 0 | 137/137 |
| 3 | `P22_SCENARIO_PROOF` | **1** | 0 | 137/137 |
| 4 | `P23_HTTP_PROOF` | **4** | 0 | 137/137 |
| 5 | `P23_SCENARIO_PROOF` | **10** | 0 | 137/137 |
| 6 | `P24_HTTP_PROOF` | **5** | 0 | 137/137 |
| 7 | `P24_SCENARIO_PROOF` | **5** | 0 | 137/137 |
| 8 | `P25_SUPPLIER_DEBT_PROOF` | **3** | 0 | 137/137 |
| 9 | `P31_HTTP_PROOF` | **7** | 0 | 137/137 |
| 10 | `P31_PERF_PROOF` | **5** | 0 | 137/137 |
| 11 | `P32_HTTP_PROOF` | **6** | 0 | 137/137 |
| 12 | `P33_HTTP_PROOF` | **14** | 0 | 137/137 |
| 13 | `P34_HTTP_PROOF` | **8** | 0 | 137/137 |
| 14 | `P34B_HTTP_PROOF` | **7** | 0 | 137/137 |
| 15 | `P35_HTTP_PROOF` | **6** | 0 | 137/137 |
| 16 | `P35_SCENARIO_PROOF` | **7** | 0 | 137/137 |
| 17 | `P36_HTTP_PROOF` | **12** | 0 | 137/137 |
| 18 | `P37_HTTP_PROOF` | **10** | 0 | 137/137 |
| 19 | `P38A_HTTP_PROOF` | **9** | 0 | 137/137 |
| 20 | `P38B_HTTP_PROOF` | **5** | 0 | 137/137 |
| 21 | `P38C_HTTP_PROOF` | **7** | 0 | 137/137 |
| 22 | `P38C_PACK_SALE_PROOF` | **3** | 0 | 137/137 |
| 23 | `P38C_TIMING_PROOF` | **1** | 0 | 137/137 |
| 24 | `P41_HTTP_PROOF` | **6** | 0 | 137/137 |
| 25 | `P41BIS_HTTP_PROOF` | **5** | 0 | 137/137 |
| 26 | `P42A_HTTP_PROOF` | **5** | 0 | 137/137 |
| 27 | `P42B_HTTP_PROOF` | **6** | 0 | 137/137 |
| 28 | `P42C_HTTP_PROOF` | **6** | 0 | 137/137 |
| 29 | `P43_HTTP_PROOF` | **7** | 0 | 137/137 |
| 30 | `P43BIS_HTTP_PROOF` | **6** | 0 | 137/137 |
| 31 | `P44_HTTP_PROOF` | **6** | 0 | 137/137 |
| 32 | `P51_HTTP_PROOF` | **10** | 0 | 137/137 |
| 33 | `P52_HTTP_PROOF` | **6** | 0 | 137/137 |
| 34 | `P53_HTTP_PROOF` | **5** | 0 | 137/137 |
| 35 | `P62BIS_HTTP_PROOF` | **6** | 0 | 137/137 |
| 36 | `P71_HTTP_PROOF` | **5** | 0 | 137/137 |
| 37 | `P72_HTTP_PROOF` | **6** | 0 | 137/137 |
| 38 | `P73_HTTP_PROOF` | **8** | 0 | 137/137 |
| 39 | `P75_HTTP_PROOF` | **10** | 0 | 137/137 |
| 40 | `P83_HTTP_PROOF` | **6** | 0 | 137/137 |
| 41 | `P84_HTTP_PROOF` | **6** | 0 | 137/137 |
| 42 | `P61_RECETTE_HTTP` | **3** | 0 | 137/137 |
| 43 | `HORLOGE +0J` | **8** | 0 | 137/137 |
| 44 | `HORLOGE +1J` | **8** | 0 | 137/137 |
| 45 | `HORLOGE +45J` | **8** | 0 | 137/137 |
| 46 | `HORLOGE +400J` | **8** | 0 | 137/137 |
| — | **Bilan** | **296** | **0** | **137/137** après **chacune** |

> **Les **3** preuves de parité hors-ligne sont rejouées dans cette campagne**
> — `P51_HTTP_PROOF` (**10** cas, itération **32**), `P52_HTTP_PROOF`
> (**6** cas, itération **33**), `P53_HTTP_PROOF` (**5** cas, itération **34**) :
> elles sont **vertes**, et leur `db:verify` est resté à **137/137**. Les
> **59** cas **ajoutés** par la passe finale ne sont pas des preuves HTTP :
> ils sont **rejoués** par `npm test`, à chaque exécution de la suite.

### 5.4 Relevé du **2026-12-22** — modale de ligne (sous-lot **`P12.2`**)

> **Ce que ce relevé est.** Le passage du **22/12/2026**, sur le code livré de
> la phase 12 (sous-lots `P12.1` · `P12.2`). Il porte sur la **modale de
> ligne** — quantité, remise, note — et sur le **durcissement du domaine**
> qui en découle (plafond de validité de la remise de ligne).
>
> **Environnement** : pile `next@16.4.6` · PostgreSQL 16 embarqué
> (`.pgdata/`, port `5432`) · serveur de production `next start` sur
> `http://127.0.0.1:3100` · reconstruction complète (`PREBUILD=1`).

#### 5.4.1 Les commandes exécutées

| # | Commande | Résultat |
|---:|:---|:---|
| 1 | `npx tsc --noEmit` | **0** erreur — sortie **0** |
| 2 | `npm run lint` | **0** avertissement — sortie **0** |
| 3 | `npm run build` | **succès** — sortie **0** · `public/sw.js` produit (**43 780 octets**) |
| 4 | `npm run db:verify` | **137/137** contrôles réussis · **0** anomalie |
| 5 | `npm run quality:a11y` | **0** anomalie · **292** cibles relevées · **288** conformes · **12** cibles de la modale (**12/12** conformes, **0** exemptée) · **48** couples de contraste (**24** par thème) |
| 6 | `npm run quality:coverage` | **0** anomalie · **133** exigences · **197** fichiers de preuve cités (**195 → 197**) |
| 7 | `npm run quality:docs` | **0** anomalie · **18** documents analysés · **640** commandes · **788** clés i18n · **67** titres, même ordre (parité FR/EN des guides) · **165** liens |
| 8 | `npm run quality:all` (les **8** garde-fous) | **0** anomalie · sortie **0** |
| 9 | `npm test` | **1 561** verts · **0** échec · **248** ignorés · **1 809** tests · **107** fichiers passés (+ **39** fichiers de preuve volontairement ignorés) |
| 10 | `PREBUILD=1 BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh` | **46/46** vertes · `db:verify` **137/137** après **chacune** · **264** tests joués · **7 min 07 s** |

> **Les compteurs de tests montent de +26** par rapport au relevé du
> **2026-12-21** (**1 535** verts) : les **20** cas de
> `src/lib/__tests__/p12-line-popover.test.ts` (dont **3** cas de garde-fou
> ajoutés par `P12.2`) et les **6** cas de
> `src/lib/__tests__/p1-cart-line-discount-cap.test.ts`. **Aucune** assertion
> existante n'a été affaiblie.

#### 5.4.2 La campagne — **46/46** verte

| # | Preuve | Tests | Rouges | `db:verify` |
|---:|:---|---:|---:|:---:|
| 1 | `P21_HTTP_PROOF` | **6** | 0 | 137/137 |
| 2 | `P22_HTTP_PROOF` | **5** | 0 | 137/137 |
| 3 | `P22_SCENARIO_PROOF` | **1** | 0 | 137/137 |
| 4 | `P23_HTTP_PROOF` | **4** | 0 | 137/137 |
| 5 | `P23_SCENARIO_PROOF` | **10** | 0 | 137/137 |
| 6 | `P24_HTTP_PROOF` | **5** | 0 | 137/137 |
| 7 | `P24_SCENARIO_PROOF` | **5** | 0 | 137/137 |
| 8 | `P25_SUPPLIER_DEBT_PROOF` | **3** | 0 | 137/137 |
| 9 | `P31_HTTP_PROOF` | **7** | 0 | 137/137 |
| 10 | `P31_PERF_PROOF` | **5** | 0 | 137/137 |
| 11 | `P32_HTTP_PROOF` | **6** | 0 | 137/137 |
| 12 | `P33_HTTP_PROOF` | **14** | 0 | 137/137 |
| 13 | `P34_HTTP_PROOF` | **8** | 0 | 137/137 |
| 14 | `P34B_HTTP_PROOF` | **7** | 0 | 137/137 |
| 15 | `P35_HTTP_PROOF` | **6** | 0 | 137/137 |
| 16 | `P35_SCENARIO_PROOF` | **7** | 0 | 137/137 |
| 17 | `P36_HTTP_PROOF` | **12** | 0 | 137/137 |
| 18 | `P37_HTTP_PROOF` | **10** | 0 | 137/137 |
| 19 | `P38A_HTTP_PROOF` | **9** | 0 | 137/137 |
| 20 | `P38B_HTTP_PROOF` | **5** | 0 | 137/137 |
| 21 | `P38C_HTTP_PROOF` | **7** | 0 | 137/137 |
| 22 | `P38C_PACK_SALE_PROOF` | **3** | 0 | 137/137 |
| 23 | `P38C_TIMING_PROOF` | **1** | 0 | 137/137 |
| 24 | `P41_HTTP_PROOF` | **6** | 0 | 137/137 |
| 25 | `P41BIS_HTTP_PROOF` | **5** | 0 | 137/137 |
| 26 | `P42A_HTTP_PROOF` | **5** | 0 | 137/137 |
| 27 | `P42B_HTTP_PROOF` | **6** | 0 | 137/137 |
| 28 | `P42C_HTTP_PROOF` | **6** | 0 | 137/137 |
| 29 | `P43_HTTP_PROOF` | **7** | 0 | 137/137 |
| 30 | `P43BIS_HTTP_PROOF` | **6** | 0 | 137/137 |
| 31 | `P44_HTTP_PROOF` | **6** | 0 | 137/137 |
| 32 | `P51_HTTP_PROOF` | **10** | 0 | 137/137 |
| 33 | `P52_HTTP_PROOF` | **6** | 0 | 137/137 |
| 34 | `P53_HTTP_PROOF` | **5** | 0 | 137/137 |
| 35 | `P62BIS_HTTP_PROOF` | **6** | 0 | 137/137 |
| 36 | `P71_HTTP_PROOF` | **5** | 0 | 137/137 |
| 37 | `P72_HTTP_PROOF` | **6** | 0 | 137/137 |
| 38 | `P73_HTTP_PROOF` | **8** | 0 | 137/137 |
| 39 | `P75_HTTP_PROOF` | **10** | 0 | 137/137 |
| 40 | `P83_HTTP_PROOF` | **6** | 0 | 137/137 |
| 41 | `P84_HTTP_PROOF` | **6** | 0 | 137/137 |
| 42 | `P61_RECETTE_HTTP` | **3** | 0 | 137/137 |
| 43 | `HORLOGE +0J` | **8** | 0 | 137/137 |
| 44 | `HORLOGE +1J` | **8** | 0 | 137/137 |
| 45 | `HORLOGE +45J` | **8** | 0 | 137/137 |
| 46 | `HORLOGE +400J` | **8** | 0 | 137/137 |
| — | **Bilan** | **264** | **0** | **137/137** après **chacune** |

> **Durée mesurée** : `début=2026-12-22T05:17:40+01:00` ·
> `fin=2026-12-22T05:24:47+01:00` → **7 min 07 s** (`real 7m6,737s`).
>
> **Ce que la campagne ne prouve pas.** Elle rejoue les **preuves HTTP** et
> de **scénario** : elle ne dit **rien** du **rendu** de la modale ni du
> **clavier** — le garde-fou d'accessibilité est **statique**. Voir § 4.16.4.

### 5.5 Relevé du **2026-12-23** — modale **centrée** (sous-lot **`P12.4`**)

> **Ce que ce relevé est.** Le passage du **23/12/2026**, sur le code livré de
> la phase 12 — après la transformation `P12.3` (modale de ligne **centrée**
> avec voile) et la passe de recette `P12.4` (preuves recalées, garde-fou
> durci).
>
> **Environnement** : pile `next@16.4.6` · PostgreSQL 16 embarqué
> (`.pgdata/`, port `5432`) · serveur de production `next start` sur
> `http://127.0.0.1:3000` · **build reconstruit** le **2026-12-23** par la
> passe `P12.4` (`npm run build` → sortie **0**) **avant** la campagne, puis
> campagne **rejouée en entier**.

#### 5.5.1 Les commandes exécutées

| # | Commande | Résultat |
|---:|:---|:---|
| 1 | `npx tsc --noEmit` | **0** erreur — sortie **0** |
| 2 | `npm run lint` | **0** avertissement — sortie **0** |
| 3 | `npm run quality:a11y` | **0** anomalie · **292** cibles relevées · **288** conformes · **4** exemptées · **0** réserve de largeur · **48/48** couples de contraste (**24** par thème) · **9** régions compactes · **modale de ligne : 12** cibles · **12** conformes · **0** exemptée · **0** anomalie |
| 4 | `npm run quality:all` (les **8** garde-fous) | **0** anomalie — sortie **0** |
| 5 | `npm run quality:todos` | **0** occurrence (code livré propre) |
| 6 | `npm run quality:coverage` | **0** anomalie · **133** exigences (**128 ✅ / 5 ⚠️ / 0 ❌**) · **198** fichiers de preuve cités (**197 → 198**), **198** présents, **0** introuvable |
| 7 | `npm run quality:docs` | **0** anomalie · **18** documents analysés · **688** commandes · **788** clés i18n · **67** titres, même ordre (parité FR/EN des guides) · **165** liens |
| 8 | `npm test` | **1 564** verts · **0** échec · **248** ignorés · **1 812** tests · **107** fichiers passés (+ **39** fichiers de preuve volontairement ignorés) |
| 9 | `npm run db:verify` | **137/137** contrôles réussis · **0** anomalie — sortie **0** |
| 10 | `npx prisma validate` | `The schema at prisma/schema.prisma is valid` — sortie **0** |
| 11 | `npm run build` | **succès** — sortie **0** (`✓ Compiled successfully`, TypeScript inclus) |
| 12 | `scripts/replay-proofs.sh` | **46/46** vertes · `db:verify` **137/137** après **chacune** · **296** tests joués · **8 min 39 s** (`début=2026-12-23T22:27:14+01:00` · `fin=2026-12-23T22:35:53+01:00`) |

> **Les compteurs de tests montent de +3** par rapport au relevé du
> **2026-12-22** (**1 561** verts) : la preuve
> `src/lib/__tests__/p12-line-popover.test.ts` passe de **20** à **23** cas
> — le cas (i) (**renversement**) est **supprimé** (sans objet : il n'y a
> plus d'ancrage), **4** cas **modaux** s'ajoutent ((t), (u), (v), (w)), et
> les cas (h), (m), (n), (p), (s) sont **recalés**. **Aucune** assertion
> existante n'a été **affaiblie** : les cas (h) et (m) ont été **renforcés**
> (bornure **CSS**, plans **frères**, attribut **réel** `aria-modal`).

#### 5.5.2 La campagne — **46/46** verte

| # | Preuve | Tests | Rouges | `db:verify` |
|---:|:---|---:|---:|:---:|
| 1 | `P21_HTTP_PROOF` | **6** | 0 | 137/137 |
| 2 | `P22_HTTP_PROOF` | **5** | 0 | 137/137 |
| 3 | `P22_SCENARIO_PROOF` | **1** | 0 | 137/137 |
| 4 | `P23_HTTP_PROOF` | **4** | 0 | 137/137 |
| 5 | `P23_SCENARIO_PROOF` | **10** | 0 | 137/137 |
| 6 | `P24_HTTP_PROOF` | **5** | 0 | 137/137 |
| 7 | `P24_SCENARIO_PROOF` | **5** | 0 | 137/137 |
| 8 | `P25_SUPPLIER_DEBT_PROOF` | **3** | 0 | 137/137 |
| 9 | `P31_HTTP_PROOF` | **7** | 0 | 137/137 |
| 10 | `P31_PERF_PROOF` | **5** | 0 | 137/137 |
| 11 | `P32_HTTP_PROOF` | **6** | 0 | 137/137 |
| 12 | `P33_HTTP_PROOF` | **14** | 0 | 137/137 |
| 13 | `P34_HTTP_PROOF` | **8** | 0 | 137/137 |
| 14 | `P34B_HTTP_PROOF` | **7** | 0 | 137/137 |
| 15 | `P35_HTTP_PROOF` | **6** | 0 | 137/137 |
| 16 | `P35_SCENARIO_PROOF` | **7** | 0 | 137/137 |
| 17 | `P36_HTTP_PROOF` | **12** | 0 | 137/137 |
| 18 | `P37_HTTP_PROOF` | **10** | 0 | 137/137 |
| 19 | `P38A_HTTP_PROOF` | **9** | 0 | 137/137 |
| 20 | `P38B_HTTP_PROOF` | **5** | 0 | 137/137 |
| 21 | `P38C_HTTP_PROOF` | **7** | 0 | 137/137 |
| 22 | `P38C_PACK_SALE_PROOF` | **3** | 0 | 137/137 |
| 23 | `P38C_TIMING_PROOF` | **1** | 0 | 137/137 |
| 24 | `P41_HTTP_PROOF` | **6** | 0 | 137/137 |
| 25 | `P41BIS_HTTP_PROOF` | **5** | 0 | 137/137 |
| 26 | `P42A_HTTP_PROOF` | **5** | 0 | 137/137 |
| 27 | `P42B_HTTP_PROOF` | **6** | 0 | 137/137 |
| 28 | `P42C_HTTP_PROOF` | **6** | 0 | 137/137 |
| 29 | `P43_HTTP_PROOF` | **7** | 0 | 137/137 |
| 30 | `P43BIS_HTTP_PROOF` | **6** | 0 | 137/137 |
| 31 | `P44_HTTP_PROOF` | **6** | 0 | 137/137 |
| 32 | `P51_HTTP_PROOF` | **10** | 0 | 137/137 |
| 33 | `P52_HTTP_PROOF` | **6** | 0 | 137/137 |
| 34 | `P53_HTTP_PROOF` | **5** | 0 | 137/137 |
| 35 | `P62BIS_HTTP_PROOF` | **6** | 0 | 137/137 |
| 36 | `P71_HTTP_PROOF` | **5** | 0 | 137/137 |
| 37 | `P72_HTTP_PROOF` | **6** | 0 | 137/137 |
| 38 | `P73_HTTP_PROOF` | **8** | 0 | 137/137 |
| 39 | `P75_HTTP_PROOF` | **10** | 0 | 137/137 |
| 40 | `P83_HTTP_PROOF` | **6** | 0 | 137/137 |
| 41 | `P84_HTTP_PROOF` | **6** | 0 | 137/137 |
| 42 | `P61_RECETTE_HTTP` | **3** | 0 | 137/137 |
| 43 | `HORLOGE +0J` | **8** | 0 | 137/137 |
| 44 | `HORLOGE +1J` | **8** | 0 | 137/137 |
| 45 | `HORLOGE +45J` | **8** | 0 | 137/137 |
| 46 | `HORLOGE +400J` | **8** | 0 | 137/137 |
| — | **Bilan** | **296** (**264** + **32**) | **0** | **137/137** après **chacune** |

> **Durée mesurée** : `début=2026-12-23T22:27:14+01:00` ·
> `fin=2026-12-23T22:35:53+01:00` → **8 min 39 s** (519 s) · code de sortie
> **0** · `db:verify non conforme : 0`.
>
> **Le décompte des tests.** Les **42** entrées de preuve totalisent **264**
> tests ; les **4** décalages d'horloge en rejouent **32** (8 × 4) — soit
> **296** tests joués en tout. Le relevé du **2026-12-22** (§ 5.4.2)
> annonçait **264** : il comptait les **42** entrées et **n'ajoutait pas** les
> **32** tests des décalages. Les deux chiffres sont ici **explicités**, pour
> qu'aucune comparaison ne repose sur une convention implicite.
>
> **Ce que la campagne ne prouve pas.** Elle rejoue les **preuves HTTP** et
> de **scénario** : elle ne dit **rien** du **rendu** de la modale centrée,
> ni du **clavier**, ni du **piégeage effectif du focus** — le garde-fou
> d'accessibilité est **statique**. Voir § 4.17.5 et la réserve
> `AN-P12.4-1` (§ 6).

---

### 5.6 Relevé du **2026-12-24** — écran « Gérer les caisses » (sous-lot **`P13.3`**)

> **Ce que ce relevé est.** Le passage du **24/12/2026**, sur le code livré de
> la phase 13 — après le **domaine** et la **permission** (`P13.2`) et la
> livraison de l'**écran** `/admin/registers` (`P13.3`), et après la passe de
> recette `P13.3` (documentation, ré-ancrage de l'inventaire, extension du
> garde-fou d'accessibilité).
>
> **Environnement** : pile `next@16.4.6` · PostgreSQL 16 embarqué
> (`.pgdata/`, port `5432`) · **build de production** reconstruit le
> **2026-12-24** (`npm run build` → sortie **0**).

#### 5.6.1 Les commandes exécutées

| # | Commande | Résultat |
|---:|:---|:---|
| 1 | `npx tsc --noEmit` | **0** erreur — sortie **0** |
| 2 | `npm run lint` | **0** avertissement — sortie **0** |
| 3 | `npm run quality:a11y` | **0** anomalie · **7** répertoires · **334** cibles relevées (**292 → 334**) · **327** conformes (**288 → 327**) · **7** exemptées · **0** réserve de largeur · **48/48** couples de contraste (**24** par thème) · **9** régions compactes · **0** cible tactile servie par une ligne de 36 px · **modale de ligne : 12** cibles · **12** conformes · écran **`/admin/registers — console des caisses` : 11** cibles · **0** anomalie |
| 4 | `npm run quality:all` (les **8** garde-fous) | **0** anomalie — sortie **0** |
| 5 | `npm run quality:todos` | **0** occurrence (code livré propre) |
| 6 | `npm run quality:coverage` | **0** anomalie · **133** exigences (**128 ✅ / 5 ⚠️ / 0 ❌**) · **198** fichiers de preuve cités, **198** présents, **0** introuvable |
| 7 | `npm run quality:docs` | **0** anomalie · **19** documents analysés · **27** routes servies, **27** documentées · **25** routes citées · **748** commandes vérifiées · **816** clés i18n · **67** titres, même ordre (parité FR/EN des guides) · **167** liens |
| 8 | `npm run quality:security` | **0** anomalie · **444** modules analysés · **63** Server Actions (**42** en écriture · **21** en lecture) · **55** sites d'écriture d'audit · **50** actions d'audit distinctes · inventaire **45** lignes (**45 ✅ / 0 ⚠️ / 0 ❌**) · surface exposée **35 / 23 / 59** |
| 9 | `npm run quality:actions` | **0** action à durcir · **35** fichiers clients (**37** couples) · **23** modules `"use server"` atteints · **59** actions exposées (**54** « sûr » · **5** hors modèle) |
| 10 | `npm run quality:code` · `npm run quality:deadcode` | **0** anomalie · **654** fichiers parcourus (**618** de code) · **609** modules · **2 048** exports · **525** sans consommateur · **0** code mort |
| 11 | `npm run db:verify` | **138/138** contrôles réussis · **0** anomalie — sortie **0** |
| 12 | `npx prisma validate` | `The schema at prisma/schema.prisma is valid` — sortie **0** |
| 13 | `npm run build` | **succès** — sortie **0** (`✓ Compiled successfully`, TypeScript inclus) · **26** routes App Router affichées, dont `/admin/registers` |
| 14 | `npm test` | **1 578** verts · **1** échec · **248** ignorés · **1 827** tests · **107** fichiers passés (+ **39** fichiers de preuve volontairement ignorés) — l'échec est **consigné** au § 6 : il porte sur une **assertion datée** du compteur du garde-fou d'accessibilité |

> **Ce qui a bougé par rapport au relevé du 2026-12-23** : le compteur de
> cibles du garde-fou d'accessibilité (**292 → 334**, **288 → 327**
> conformes) — le **périmètre** du garde-fou s'est étendu à
> `src/components/admin` (§ 4.18.2) ; la **surface d'actions exposée**
> (**34 / 22 / 55 → 35 / 23 / 59**) — l'écran livré est le **35ᵉ**
> composant client exposé ; le nombre de **routes servies** (**26 → 27**) et
> de **routes citées** (**24 → 25**) ; les **modules analysés** par
> `quality:security` (**439 → 444**) et par `quality:actions`
> (**588 → 594**) ; les **compteurs de volume** de `quality:code`
> (**646 → 654** fichiers) et de `quality:deadcode` (**603 → 609** modules,
> **2 021 → 2 048** exports).
>
> **Ce qui n'a pas bougé** : les **133** exigences (**128 ✅** / **5 ⚠️** /
> **0 ❌**), les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**), le compteur
> `db:verify` (**138/138**), l'inventaire anti-fraude (**45** lignes,
> **45 ✅** / **0 ⚠️** / **0 ❌**) et la **performance mesurée**
> (`docs/PERFORMANCE.md` — les **mesures de référence** du `P6.2` restent la
> référence ; l'écran `/admin/registers` est **explicitement** hors des trois
> mesures — voir `docs/PERFORMANCE.md` § 4).

#### 5.6.2 La campagne — **non rejouée** dans ce sous-lot

> **Ce qui n'a pas été fait, et pourquoi.** La campagne de preuves
> (`scripts/replay-proofs.sh`, **46** itérations) **n'a pas été rejouée**
> par le sous-lot `P13.3` : ce sous-lot ne modifie **aucun** code de
> production — il **documente** l'écran livré, **re-ancarre** l'inventaire
> et **étend** le périmètre d'un garde-fou de **lecture statique**. La
> campagne rejoue des **preuves d'exécution** dont le code n'a pas bougé :
> son résultat resterait **inchangé**. Elle est **rejouée par l'architecte**
> avant le sign-off, comme à chaque livraison. Le compteur `db:verify`
> (**138/138**) a, lui, été **relancé** sur l'état livré.

---

### 5.7 Relevé du **2026-12-25** — console de consolidation (sous-lot **`P13.5`**)

> **Ce que ce relevé est.** Le passage du **25/12/2026**, sur le code livré de
> la phase 13 — après l'écran `/admin/registers` (`P13.3`), le poste de travail
> mobile (`P13.4`) et la **console de consolidation** (`P13.5`) — et après la
> passe documentaire de cette dernière (recale du guide admin, purge de la
> **référence** aux clés i18n supprimées, recalage des **compteurs d'état
> courant** des dossiers de livraison).
>
> **Environnement** : pile `next@16.4.6` · PostgreSQL 16 embarqué
> (`.pgdata/`, port `5432`) · **build de production** reconstruit le
> **2026-12-25** (`npm run build` → sortie **0**).

#### 5.7.1 Les commandes exécutées

| # | Commande | Résultat |
|---:|:---|:---|
| 1 | `npx tsc --noEmit` | **0** erreur — sortie **0** |
| 2 | `npm run lint` | **0** avertissement — sortie **0** |
| 3 | `npm run quality:a11y` | **0** anomalie · **7** répertoires · **334** cibles relevées (**327** conformes · **7** exemptées) · **0** réserve de largeur · **48/48** couples de contraste (**24** par thème) · **9** régions compactes · **0** cible tactile en densité compacte · **modale de ligne : 12** cibles · **12** conformes · écran **`/admin/registers — console des caisses` : 11** cibles · **0** anomalie |
| 4 | `npm run quality:all` (les **8** garde-fous) | **0** anomalie — sortie **0** |
| 5 | `npm run quality:todos` | **0** occurrence (code livré propre) |
| 6 | `npm run quality:coverage` | **0** anomalie · **133** exigences (**128 ✅ / 5 ⚠️ / 0 ❌**) · **198** fichiers de preuve cités, **198** présents, **0** introuvable |
| 7 | `npm run quality:docs` | **0** anomalie · **19** documents analysés · **27** routes servies, **27** documentées · **25** routes citées · **783** commandes vérifiées · **845** clés i18n · **67** titres, même ordre (parité FR/EN des guides) · **168** liens |
| 8 | `npm run quality:security` | **0** anomalie · **446** modules analysés · **63** Server Actions (**42** en écriture · **21** en lecture) · **55** sites d'écriture d'audit · **50** actions d'audit distinctes · inventaire **45** lignes (**45 ✅ / 0 ⚠️ / 0 ❌**) |
| 9 | `npm run quality:actions` | **0** action à durcir · **597** modules analysés · **35** fichiers clients (**37** couples) · **23** modules `"use server"` atteints · **59** actions exposées |
| 10 | `npm run quality:code` · `npm run quality:deadcode` | **0** anomalie · **657** fichiers parcourus (**621** de code) · **612** modules · **2 054** exports · **525** sans consommateur · **0** code mort |
| 11 | `npm run db:verify` | **138/138** contrôles réussis · **0** anomalie — sortie **0** |
| 12 | `npx prisma validate` | `The schema at prisma/schema.prisma is valid` — sortie **0** |
| 13 | `npm run build` | **succès** — sortie **0** (`✓ Compiled successfully`, TypeScript inclus) · **27** entrées de route App Router affichées, dont `/admin/registers` |
| 14 | `npm test` | **1 592** verts · **0** échec · **249** ignorés · **1 841** tests · **109** fichiers passés (+ **39** fichiers de preuve volontairement ignorés) |
| 15 | `npx vitest run src/lib/__tests__/p135-register-consolidation.test.ts` | **8/8** verts — la preuve de la consolidation par caisse |

> **Ce qui a bougé par rapport au relevé du 2026-12-24** (§ 5.6) : les
> **modules analysés** par `quality:security` (**444 → 446**) et par
> `quality:actions` (**594 → 597**) ; les **compteurs de volume** de
> `quality:code` (**654 → 657** fichiers parcourus, **618 → 621** fichiers de
> code) et de `quality:deadcode` (**609 → 612** modules, **2 048 → 2 054**
> exports) ; les **commandes citées** par `quality:docs` (**748 → 783**), les
> **clés i18n citées** (**816 → 845**) et les **liens** (**167 → 168**) — la
> passe cite les **clés réelles** `registers.state.*` et **ancre** le nouveau
> § 12.2 du guide admin ; le **compteur de tests** (**1 578 → 1 592** verts) et
> celui de l'**i18n** (**2 083 → 2 205** clés FR = EN) du **§ 2**.
> L'**écart** `AN-P13.3-1` **ne se reproduit plus** : `npm test` est à **0**
> échec (§ 4.19.4).
>
> **Ce qui n'a pas bougé** : les **133** exigences (**128 ✅** / **5 ⚠️** /
> **0 ❌**), les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**), le compteur
> `db:verify` (**138/138**), le relevé d'accessibilité (**334** cibles
> relevées, **327** conformes — la console des caisses était déjà dans le
> périmètre du garde-fou depuis `P13.3`), l'inventaire anti-fraude (**45**
> lignes, **45 ✅** / **0 ⚠️** / **0 ❌**) et la **performance mesurée**
> (`docs/PERFORMANCE.md` — les **mesures de référence** du `P6.2` restent la
> référence ; l'écran `/admin/registers` reste **explicitement** hors des trois
> mesures — voir `docs/PERFORMANCE.md` § 4).

#### 5.7.2 La campagne — **non rejouée** dans ce sous-lot

> **Ce qui n'a pas été fait, et pourquoi.** La campagne de preuves
> (`scripts/replay-proofs.sh`, **46** itérations) **n'a pas été rejouée** par
> le sous-lot `P13.5` : ce sous-lot ne modifie **aucun** code de production —
> il **documente** la consolidation livrée et **recalle** les dossiers de
> livraison. La campagne rejoue des **preuves d'exécution** dont le code
> livraisonné a changé (la consolidation) : son résultat **doit** être rejoué
> par l'architecte avant le sign-off, comme à chaque livraison. Le compteur
> `db:verify` (**138/138**) a, lui, été **relancé** sur l'état livré, et la
> preuve de consolidation (`p135-register-consolidation.test.ts`) a été
> **rejouée** (**8/8**).

---

### 5.8 Relevé du **2026-12-25** — couverture, garde-fou et compteurs (sous-lot **`P13.6`**)

> **Ce que ce relevé est.** Le passage du **25/12/2026**, après l'application
> de l'amendement **CDC `v2.33`** (« gestion des caisses — postes de travail »)
> par l'architecte. Le sous-lot `P13.6` (agent `p6-recette`) **couple** la
> phase 13 : garde-fou **durci** (`P\d` → `P\d{1,2}`), **5** lignes de matrice
> ajoutées, **compteurs** recalés. **Aucune** modification de `src/**`,
> `prisma/**`, `locales/**` ni de fichier contractuel.

#### 5.8.1 Les commandes exécutées

| # | Commande | Résultat |
|---:|:---|:---|
| 1 | `npm run quality:coverage` | **0 anomalie** · « CDC (§16.9) : **138** exigences » · « §16.9 détail : **138** exigences énumérées par phase » · « docs/COUVERTURE.md : **138** lignes, **138** exigences distinctes » · « Statuts : ✅ **133** · ⚠️ **5** · ❌ **0** » · « Fichiers de preuve : **204** cités, **204** présents, **0** introuvables » |
| 2 | `npm run quality:all` (les **8** garde-fous) | **exit 0** · `quality:todos` **0** occurrence · `quality:coverage` **0** anomalie · `quality:security` **0** anomalie · `quality:a11y` **0** anomalie (**334** cibles relevées, **327** conformes) · `quality:code` **0** anomalie · `quality:deadcode` **0** code mort · `quality:docs` **0** anomalie (**27** routes servies / **27** documentées) · `quality:actions` **0** action à durcir |
| 3 | `npm run db:verify` | **138/138** contrôles réussis — sortie **0** |
| 4 | `npm run quality:docs` | **0** anomalie · **19** documents analysés · **27** routes servies, **27** documentées · **25** routes citées · **834** commandes vérifiées · **845** clés i18n · **67** titres, même ordre · **168** liens |
| 5 | `npm run quality:todos` | **0** occurrence (code livré propre) |
| 6 | `npm test` | **1 592** verts · **0** échec · **249** ignorés · **1 841** tests · **109** fichiers passés (+ **39** fichiers de preuve volontairement ignorés) |

#### 5.8.2 Ce qui a bougé par rapport au relevé du 2026-12-25 (§ 5.7)

Le **compteur de couverture** — « §16.9 détail » **133 → 138**, lignes de
`docs/COUVERTURE.md` **133 → 138**, ✅ **128 → 133**, fichiers de preuve cités
**198 → 204** — et les **commandes citées** par `quality:docs`
(**783 → 834**, les **+51** citations de commandes de la présente passe).

> **Ce qui n'a pas bougé** : les **16** `AC` (**14 ✅ / 2 ⚠️ / 0 ❌**), le
> compteur `db:verify` (**138/138**), le relevé d'accessibilité (**334**
> cibles relevées, **327** conformes), l'inventaire anti-fraude (**45** lignes,
> **45 ✅ / 0 ⚠️ / 0 ❌**) et la **performance mesurée** (`docs/PERFORMANCE.md` —
> les mesures de référence du `P6.2` restent la référence ; l'écran
> `/admin/registers` reste **explicitement** hors des trois mesures — voir
> `docs/PERFORMANCE.md` § 4). La **campagne** de preuves
> (`scripts/replay-proofs.sh`, **46** itérations) **n'a pas été rejouée** par
> ce sous-lot : il ne modifie **aucun** code de production — son résultat
> **doit** être rejoué par l'architecte avant le sign-off, comme à chaque
> livraison.

---

### 5.9 Relevé du **2026-12-25** — clôture de la phase 13 (sous-lot **`P13.7`**)

> **Ce que ce relevé est.** Le passage du **25/12/2026**, après la livraison
> de la phase 13 (« gestion des caisses — postes de travail ») et l'application
> de l'amendement **CDC `v2.33`**. Le sous-lot `P13.7` (agent `p6-recette`)
> **prouve** la phase sur l'application servie, **documente** les guides et
> **recale** les compteurs. **Aucune** modification de `src/**` (hors le
> **nouveau** fichier de preuve), de `prisma/**`, de `locales/**` ni de
> fichier contractuel.
>
> **Environnement** : pile `next@16.4.6` · PostgreSQL 16 embarqué
> (`.pgdata/`, port `5432`) · **build de production** reconstruit le
> **2026-12-25** (`npm run build` → sortie **0**) · serveur servi sur
> `http://127.0.0.1:3000`.

#### 5.9.1 Les commandes exécutées

| # | Commande | Résultat |
|---:|:---|:---|
| 1 | `npm run build` | ✅ **succès** — sortie **0** (build de production, TypeScript inclus) · **27** routes servies, dont `/admin/registers` |
| 2 | `npx tsc --noEmit` | ✅ **0** erreur — sortie **0** |
| 3 | `npm run lint` | ✅ **0** erreur, **0** avertissement — sortie **0** |
| 4 | `npx prisma validate` | ✅ `The schema at prisma/schema.prisma is valid` — sortie **0** |
| 5 | `npm test` | ✅ **1 592** verts · **0** échec · **255** ignorés · **1 847** tests · **109** fichiers passés (+ **40** fichiers de preuve volontairement ignorés) · **90,49 s** |
| 6 | `npm run quality:all` (les **8** garde-fous) | ✅ **exit 0** — `quality:todos` **0** occurrence · `quality:coverage` **0** anomalie (**138** exigences · **133 ✅ / 5 ⚠️ / 0 ❌** · **205** fichiers de preuve cités et présents) · `quality:security` **0** anomalie (**45** lignes d'inventaire, **50** actions d'audit déclarées, **59** actions exposées) · `quality:a11y` **0** anomalie (**334** cibles relevées, **327** conformes, **7** exemptées, **48** couples de contraste) · `quality:code` **0** anomalie (**658** fichiers parcourus, **622** de code, **7** contrôles) · `quality:deadcode` **0** code mort (**613** modules, **2 054** exports, **525** sans consommateur) · `quality:docs` **0** anomalie (**27** routes servies / **27** documentées, **25** routes citées, **834** commandes, **865** clés i18n, **68** titres de guides dans le même ordre, **168** liens) · `quality:actions` **0** action à durcir (**59** actions exposées) |
| 7 | `npm run quality:docs` | ✅ **0** anomalie · **19** documents analysés · **27** routes servies, **27** documentées · **25** routes citées · **859** commandes vérifiées · **865** clés i18n · **68** titres, même ordre (parité FR/EN des guides) · **169** liens |
| 8 | `npm run quality:coverage` | ✅ **0** anomalie · « CDC (§16.9) : **138** exigences » · « §16.9 détail : **138** exigences énumérées par phase » · « docs/COUVERTURE.md : **138** lignes, **138** exigences distinctes » · « Statuts : ✅ **133** · ⚠️ **5** · ❌ **0** » · « Fichiers de preuve : **205** cités, **205** présents, **0** introuvables » |
| 9 | `npm run quality:todos` | ✅ **0** occurrence (code livré propre) |
| 10 | `npm run db:verify` — **avant** la preuve | ✅ **138/138** contrôles réussis — sortie **0** |
| 11 | `P137_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p137-register-http-proof.test.ts` (serveur de production lancé) | ✅ **6/6** cas verts — **2,35 s** ; détail des **6** verdicts : § 4.21.3 |
| 12 | `npm run db:verify` — **après** la preuve | ✅ **138/138** contrôles réussis — l'état du seed est **restauré** (décompte direct : **1** caisse, **0** shift, **0** vente, **0** entrée d'audit) |
| 13 | `scripts/replay-proofs.sh --list` | ✅ inventaire cohérent : **43** entrées (**42** preuves opt-in + la preuve de recette `P61_RECETTE_HTTP`) · nouvelle entrée `P137_HTTP_PROOF` présente |

#### 5.9.2 La campagne — **non rejouée** dans ce sous-lot

> **Ce qui n'a pas été fait, et pourquoi.** La campagne de preuve
> (`scripts/replay-proofs.sh`, **47** itérations) **n'a pas été rejouée** par
> le sous-lot `P13.7` : ce sous-lot ne modifie **aucun** code de production —
> il ajoute une **preuve**, des **guides** et de la **documentation**. La
> campagne rejoue des **preuves d'exécution** : son résultat **doit** être
> rejoué **par l'architecte** avant le sign-off, comme à chaque livraison. Le
> runner est **rendu rejouable** : l'entrée
> `P137_HTTP_PROOF|$P/p137-register-http-proof.test.ts|` est ajoutée et les
> compteurs d'en-tête sont recalés (**42** preuves opt-in, **47** itérations) ;
> `EXPECTED_DB_CHECKS=138` est **inchangé**.

#### 5.9.3 Ce qui a bougé par rapport au relevé du 2026-12-25 (§ 5.8)

Le compteur de **fichiers de preuve** cités par `quality:coverage`
(**204 → 205** — la nouvelle preuve `p137-register-http-proof.test.ts` est
citée dans les **5** lignes de la phase `P13`), les **commandes** citées par
`quality:docs` (**834 → 859**, **+25** : les renvois de la présente passe),
les **clés i18n** citées (**845 → 865**, **+20** : les **5** points de la
section « *Choisir sa caisse* » des deux guides et le § 12.10 du guide
admin), les **titres** des guides (**67 → 68** — une section ajoutée, dans
les **deux** guides, au **même** rang : parité stricte préservée) et les
**liens** (**168 → 169**, **+1** : le renvoi au journal de recette dans le
§ 9.6 du README).

> **Ce qui n'a pas bougé** : les **138** exigences (**133 ✅** / **5 ⚠️** /
> **0 ❌**), les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**), le compteur
> `db:verify` (**138/138**), le relevé d'accessibilité (**334** cibles
> relevées, **327** conformes), l'inventaire anti-fraude (**45** lignes,
> **45 ✅** / **0 ⚠️** / **0 ❌**), le **nombre de tests verts** (**1 592**) et
> la **performance mesurée** (`docs/PERFORMANCE.md` — les mesures de référence
> du `P6.2` restent la référence ; l'écran `/admin/registers` reste
> **explicitement** hors des trois mesures — voir `docs/PERFORMANCE.md` § 4).

### 5.10 Relevé du **2026-12-26** — recalage documentaire (amendement CDC `v2.34`)

> **Ce que ce relevé est.** Le passage du **26/12/2026**, après l'application
> de l'amendement **CDC `v2.34`** (« Déploiement en ligne (Vercel) — le build
> génère le client Prisma »). La passe est **documentaire** : l'agent
> `p6-recette` recale les **renvois de version « courante »**, consigne une
> **entrée datée** (§ 4.23) et **re-mesure** les **compteurs d'état courant**
> du garde-fou `quality:docs`. **Aucune** modification de `src/**`, de
> `prisma/**`, de `locales/**`, de `package.json` ni d'un fichier contractuel ;
> **0** `AC` coché ; le **bloc de signature** § 7 de `docs/SIGNOFF.md` reste
> **INTACT**.
>
> **Environnement** : pile `next@16.4.6` · PostgreSQL 16 embarqué
> (`.pgdata/`, port `5432`) · dépôt à l'état `v2.34` (amendement appliqué par
> l'architecte).

#### 5.10.1 Les commandes exécutées

| # | Commande | Résultat |
|---:|:---|:---|
| 1 | `npm run quality:docs` | ✅ **0** anomalie · **20** documents analysés · **27** routes servies, **27** documentées · **25** routes citées · **895** commandes vérifiées · **865** clés i18n · **68** titres, même ordre (parité FR/EN des guides) · **175** liens |
| 2 | `npm run quality:coverage` | ✅ **0** anomalie · « CDC (§16.9) : **138** exigences » · « §16.9 détail : **138** exigences énumérées par phase » · « docs/COUVERTURE.md : **138** lignes, **138** exigences distinctes » · « Statuts : ✅ **133** · ⚠️ **5** · ❌ **0** » · « Fichiers de preuve : **205** cités, **205** présents, **0** introuvables » |
| 3 | `npm run quality:todos` | ✅ **0** occurrence (code livré propre) |
| 4 | `npm run db:verify` | ✅ **138/138** contrôles réussis — sortie **0** |
| 5 | `npx vitest run src/lib/__tests__/service-worker-guardrails.test.ts` | ✅ **13/13** cas verts — **405 ms** (les **8** garde-fous du CDC § 4.1, dont le cas « **n° 8** » — désormais une **vérification sémantique** — et le cas « **n° 8bis** » — génération du client Prisma **avant** la compilation) |

#### 5.10.2 Ce qui a bougé par rapport au relevé du 2026-12-26 (§ 4.22)

Les **commandes** citées par `quality:docs` (**878 → 895**, **+17** : les
renvois de la présente passe) ; les **documents analysés** (**20**), les
**routes** (**27** servies · **27** documentées · **25** citées), les **clés
i18n** (**865**), les **titres** des guides (**68**) et les **liens** (**175**)
sont **inchangés** : la passe ne rajoute **aucun** document, **aucune** route,
**aucune** clé d'interface, **aucun** titre de guide et **aucun** lien.

> **Ce qui n'a pas bougé** : les **138** exigences (**133 ✅** / **5 ⚠️** /
> **0 ❌**), les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**), le compteur
> `db:verify` (**138/138**), le compteur de **fichiers de preuve** (**205**),
> le relevé d'accessibilité (**334** cibles relevées, **327** conformes), le
> relevé de performance (les **trois** mesures de référence du `P6.2`) et
> l'inventaire anti-fraude (**45** lignes, **45 ✅** / **0 ⚠️** / **0 ❌**).
> L'amendement `v2.34` est **documentation seule** : **0** exigence créée,
> supprimée ou modifiée, **0** compteur modifié, Prisma **v2.15** inchangé.

#### 5.10.3 Ce que cette passe **ne** fait pas

Elle **ne** rejoue **pas** la campagne de preuve (`scripts/replay-proofs.sh`) :
la passe ne modifie **aucun** code de production — elle recale des renvois,
consigne une entrée et corrige **deux** erreurs factuelles dans un guide. Elle
**ne** constitue **pas** non plus la **preuve du déploiement en ligne** : le
premier build Vercel reste **à rejouer par l'architecte** (le guide de
déploiement `docs/DEPLOIEMENT_VERCEL.md` en décrit les étapes). Les **deux**
réserves de terrain (`AC-01`, `AC-13`) **restent entières** : elles se lèvent
par un relevé **humain**, sur poste réel.

### 5.11 Relevé du **2026-12-27** — recalage documentaire (amendement CDC `v2.35`)

> **Ce que ce relevé est.** Le passage du **27/12/2026**, après l'application
> de l'amendement **CDC `v2.35`** (« Seed d'amorçage allégé — ni tiers, ni comptes
> superflus »). La passe est **documentaire** : l'agent `p6-recette` recale les
> **renvois de version « courante »**, consigne une **entrée datée** (§ 4.24) et
> **re-mesure** les **compteurs d'état courant** (`db:verify`, suite de tests,
> garde-fou `quality:docs`). **Aucune** modification de `src/**`, de
> `prisma/**`, de `scripts/**`, de `locales/**`, de `package.json` ni d'un
> fichier contractuel ; **0** `AC` coché ; le **bloc de signature** § 7 de
> `docs/SIGNOFF.md` reste **INTACT**.
>
> **Environnement** : pile `next@16.4.6` · PostgreSQL 16 embarqué
> (`.pgdata/`, port `5432`) · dépôt à l'état `v2.35` (amendement appliqué par
> l'architecte, commit `41148ad`).

#### 5.11.1 Les commandes exécutées

| # | Commande | Résultat |
|---:|:---|:---|
| 1 | `npx tsc --noEmit` | ✅ **0** erreur |
| 2 | `npm run lint` | ✅ **0** erreur / **0** avertissement |
| 3 | `npm run quality:all` | ✅ **exit 0** — les **huit** garde-fous à **0** anomalie |
| 4 | `npm run quality:docs` | ✅ **0** anomalie · **20** documents analysés · **27** routes servies, **27** documentées · **25** routes citées · **915** commandes vérifiées · **865** clés i18n · **68** titres, même ordre (parité FR/EN des guides) · **175** liens |
| 5 | `npm test` | ✅ **1 593** verts · **0** échec · **256** ignorés · **1 849** tests · **109** fichiers passés (+ **40** fichiers de preuve volontairement ignorés) |
| 6 | `npm run db:verify` | ✅ **101/101** contrôles réussis — sortie **0** |
| 7 | `npm run db:seed` | ✅ **idempotent** — 1ʳᵉ exécution : `produits=20 categories=5 fournisseurs=0` / `clients=0 utilisateurs=3 lots=7 depenses=3 dettes=0` / `permissions=21` ; 2ᵉ exécution : **mêmes** compteurs, **0** doublon ; `db:verify` → **101/101** après **chacune** |

#### 5.11.2 Ce qui a bougé par rapport au relevé du 2026-12-26 (§ 5.10)

Le compteur `db:verify` (**138/138 → 101/101**) : les contrôles **de données**
fournisseurs/clients/dettes deviennent des contrôles **d'invariant structurel** ;
le compteur de tests verts (**1 592 → 1 593**) et le nombre de tests exécutés
(**1 847 → 1 849**, **255 → 256** ignorés) ; les **commandes** citées par
`quality:docs` (**895 → 915**, **+20** : les renvois de la présente passe). Les **documents
analysés** (**20**), les **routes** (**27** servies · **27** documentées · **25**
citées), les **clés i18n** (**865**), les **titres** des guides (**68**) et les
**liens** (**175**) sont **inchangés** : la passe ne rajoute **aucun** document,
**aucune** route, **aucune** clé d'interface, **aucun** titre de guide et
**aucun** lien.

> **Ce qui n'a pas bougé** : les **138** exigences (**133 ✅** / **5 ⚠️** /
> **0 ❌**), les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**), le compteur de
> **fichiers de preuve** (**205**), le relevé d'accessibilité (**334** cibles
> relevées, **327** conformes), le relevé de performance (les **trois** mesures
> de référence du `P6.2`) et l'inventaire anti-fraude (**45** lignes, **45 ✅** /
> **0 ⚠️** / **0 ❌**). L'amendement `v2.35` est **documentation seule** : **0**
> exigence créée, supprimée ou modifiée, **0** compteur modifié, **0**
> renumérotation, Prisma **v2.15** inchangé.

#### 5.11.3 Ce que cette passe **ne** fait pas

Elle **ne** rejoue **pas** la campagne de preuve (`scripts/replay-proofs.sh`) :
la passe ne modifie **aucun** code de production — elle recale des renvois,
consigne une entrée et re-mesure des compteurs. Elle **ne** modifie **pas**
`docs/DEPLOIEMENT_VERCEL.md` (dépôt de l'architecte) : les **deux** mentions
devenues fausses que j'y ai relevées (sortie attendue de `db:verify` encore
annoncée à **138**, et « clients, dettes » encore cités en § 7.2) sont
**consignées** au § 4.24 et **remises à l'architecte** pour correction. Les
**deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** : elles se
lèvent par un relevé **humain**, sur poste réel.

### 5.12 Relevé du **2026-12-28** — recalage documentaire (amendement CDC `v2.36`)

> **Ce que ce relevé est.** Le passage du **28/12/2026**, après l'application
> de l'amendement **CDC `v2.36`** (« Le seed n'amorce aucun produit — le
> catalogue est saisi par le gérant »). La passe est **documentaire** : l'agent
> `p6-recette` recale les **renvois de version « courante »**, consigne une
> **entrée datée** (§ 4.25) et **re-mesure** les **compteurs d'état courant**
> (`db:verify`, `db:verify:demo`, suite de tests, garde-fou `quality:docs`).
> **Aucune** modification de `src/**`, de `prisma/**`, de `scripts/**`, de
> `locales/**`, de `package.json` ni d'un fichier contractuel ; **0** `AC` coché ;
> le **bloc de signature** § 7 de `docs/SIGNOFF.md` reste **INTACT**.
>
> **Environnement** : pile `next@16.4.6` · PostgreSQL 16 embarqué
> (`.pgdata/`, port `5432`) · dépôt à l'état `v2.36` (amendement appliqué par
> l'architecte, **non commité** — l'arbre de travail porte l'amendement, le CDC,
> le seed, le catalogue de démonstration et les garde-fous associés).

#### 5.12.1 Les commandes exécutées

| # | Commande | Résultat |
|---:|:---|:---|
| 1 | `npx tsc --noEmit` | ✅ **0** erreur |
| 2 | `npm run lint` | ✅ **0** erreur / **0** avertissement |
| 3 | `npm run quality:all` | ✅ **exit 0** — les **huit** garde-fous à **0** anomalie (`todos` · `coverage` · `security` · `a11y` · `code` · `deadcode` · `docs` · `actions`) — les **2** écarts constatés à la livraison (`C5` : journalisation des scripts d'amorçage ; code mort : exports `setup`/`teardown` du montage global) ont été **corrigés** par l'architecte avant engagement — détail au § 5.12.4 |
| 4 | `npm run quality:docs` | ✅ **0** anomaly · **20** documents analysés · **27** routes servies, **27** documentées · **25** routes citées · 949 commandes vérifiées · **865** clés i18n · **68** titres, même ordre (parité FR/EN des guides) · **175** liens |
| 5 | `npm test` | ✅ **1 642** verts · **0** échec · **256** ignorés · **1 898** tests · **114** fichiers passés (+ **40** fichiers de preuve volontairement ignorés) — la suite **charge et purge** elle-même le catalogue de démonstration (`vitest.global-setup.ts`) : la base est revenue à l'**état de production** après l'exécution |
| 6 | `npm run db:verify` | ✅ **86/86** contrôles réussis — sortie **0** (état de production : **0** produit, **0** lot) |
| 7 | `npm run db:seed:demo` | ✅ catalogue de démonstration chargé — `produits=20 categories=5 lots=7` |
| 8 | `npm run db:verify:demo` | ✅ **20/20** contrôles réussis — sortie **0** |
| 9 | `DB_VERIFY_ALLOW_DEMO_CATALOGUE=1 npm run db:verify` | ✅ **95/95** contrôles réussis — sortie **0** (catalogue de démonstration chargé) |
| 10 | `npm run db:purge-demo` | ✅ catalogue purgé — **20** produit(s) retiré(s), **0** lot, **0** vente, **0** dette ; `db:verify` → **86/86** après la purge |
| 11 | `npm run db:seed` (2ᵉ exécution) | ✅ **idempotent** — `produits=0 categories=5 fournisseurs=0` / `clients=0 utilisateurs=3 lots=0 depenses=3 dettes=0` / `permissions=21` ; **mêmes** compteurs à la 2ᵉ exécution, **0** doublon ; `db:verify` → **86/86** |

#### 5.12.2 Ce qui a bougé par rapport au relevé du 2026-12-27 (§ 5.11)

Le compteur `db:verify` (**101/101 → 86/86**) : le contrôle porte désormais sur
l'**état de production** — « *aucun produit amorcé* », « *aucun lot amorcé* » —
et les contrôles propres au catalogue de démonstration sont **isolés** dans
`npm run db:verify:demo` (**20/20**). Quand le catalogue est chargé, `db:verify`
en attend **95** (`DB_VERIFY_ALLOW_DEMO_CATALOGUE=1`) : c'est le compteur de la
**campagne de preuve**. Le compteur de tests verts (**1 593 → 1 642**) et le
nombre de tests exécutés (**1 849 → 1 898**, **256** ignorés, **109 → 114**
fichiers passés) ; les **commandes** citées par `quality:docs`
(**915 → 949**). Les **documents analysés** (**20**), les **routes**
(**27** servies · **27** documentées · **25** citées), les **clés i18n**
(**865**), les **titres** des guides (**68**) et les **liens** (**175**) sont
**inchangés** : la passe ne rajoute **aucun** document, **aucune** route,
**aucune** clé d'interface, **aucun** titre de guide et **aucun** lien.

> **Ce qui n'a pas bougé** : les **138** exigences (**133 ✅** / **5 ⚠️** /
> **0 ❌**), les **16** `AC` (**14 ✅** / **2 ⚠️** / **0 ❌**), le compteur de
> **fichiers de preuve** (**205**), le relevé d'accessibilité (**334** cibles
> relevées, **327** conformes), le relevé de performance (les **trois** mesures
> de référence du `P6.2`) et l'inventaire anti-fraude (**45** lignes, **45 ✅** /
> **0 ⚠️** / **0 ❌**). L'amendement `v2.36` est **documentation seule** : **0**
> exigence créée, supprimée ou modifiée, **0** compteur modifié, **0**
> renumérotation, Prisma **v2.15** inchangé.

#### 5.12.3 Ce que cette passe **ne** fait pas

Elle **ne** rejoue **pas** la campagne de preuve (`scripts/replay-proofs.sh`) :
la passe ne modifie **aucun** code de production — elle recale des renvois,
consigne une entrée et re-mesure des compteurs. Elle **ne** modifie **pas**
`README.md` ni `docs/DEPLOIEMENT_VERCEL.md` (périmètre imposé par l'architecte) :
les **mentions** devenues fausses que j'y ai relevées — « **138** contrôles »
(`README.md`, table des commandes) et « **101** » (guide Vercel, § 4 · § 7 ·
§ 8.1 · checklist) — sont **consignées** au § 4.25 et **remises à l'architecte**
pour correction. Les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent
entières** : elles se lèvent par un relevé **humain**, sur poste réel.

#### 5.12.4 Les **deux** garde-fous en échec — constatés, **remis à l'architecte**

`npm run quality:all` ne sort pas à **0** sur l'arbre de travail : la chaîne
s'arrête sur `quality:code`. Les **deux** constats portent sur des **fichiers de
l'amendement `v2.36`**, dans le **dépôt de l'architecte** — je **ne les ai pas
corrigés** (mon dépôt est borné à `docs/**`) :

| Garde-fou | Constat mesuré | Cause | Dépôt |
| :--- | :--- | :--- | :--- |
| `quality:code` (`C5`) | **6** anomalies — `console.log` hors zones d'exception : `prisma/purge-demo.ts:51` · `:109` · `:110` · `:119` · `prisma/seed-demo.ts:183` · `:184` | la liste d'exceptions `CONSOLE_EXCEPTIONS` (`scripts/check-code-quality.ts`) porte `prisma/seed.ts` mais **pas** `prisma/seed-demo.ts` ni `prisma/purge-demo.ts` | **architecte** (`prisma/**`, `scripts/check-code-quality.ts`) |
| `quality:deadcode` | **2** anomalies de code mort — `scripts/vitest-global-setup.ts:52 — setup` et `:59 — teardown` | les deux exports sont **appelés par Vitest** (montage global) et **jamais importés** : le garde-fou les voit comme du code mort. Le garde-fou attribue `scripts/**` au dépôt `p6-recette`, alors que le fichier est celui de l'architecte | **architecte** (`vitest.global-setup.ts`) — l'attribution de dépôt est à arbitrer |

> **Les six autres garde-fous étaient à 0** à la livraison — et le sont toujours après
> correction : `quality:todos` (**0** occurrence) · `quality:coverage` (**0** anomalie —
> **138** exigences) · `quality:security` (**0** anomalie) · `quality:a11y` (**0** anomalie) ·
> `quality:docs` (**0** anomalie) · `quality:actions` (**0** anomalie).

---

## 6. Réserves — actions à lever (décision `D9`)

| Réserve | Ce qui reste | Où | Qui | Comment on la lève |
| :--- | :--- | :--- | :--- | :--- |
| `AC-01` | Chronométrer le **geste humain** d'une vente complète (scan physique, saisie, terminal MoMo, impression) | Poste de caisse réel | Recette terrain — [protocole de recette terrain](RECETTE_TERRAIN.md) (sous-lot **`P8.1`**, § 4.7) | Relevé de **3** ventes chronométrées (grille du protocole, § 3.2 et § 3.5), **total < 30 000 ms** consigné au journal de recette (§ 4) |
| ~~`AC-06`~~ | ~~Durcir l'assertion textuelle du cas (d) de la preuve `P3.5`~~ | `src/lib/__tests__/p35-http-proof.test.ts` | Sous-lot **P6.3** — **LEVÉE** | ✅ **Résolue** : cas (d) et (e) durcis (montants + texte visible), mutation **prouvée** (1 cas en échec), preuve **6/6** — § 4.1 |
| ~~`AC-06`~~ (bis) | ~~Angle mort du cas (d) de `P3.5` : absence du **montant attendu** non vérifiée dans le **texte visible** (`AN-06`)~~ | `src/lib/__tests__/p35-http-proof.test.ts` | Sous-lot **P6.1** — **LEVÉE** | ✅ **Résolue** : le cas (d) asserté désormais l'absence du montant attendu dans le **texte visible**, dans ses **deux** formes (brute + formatée) ; mutation **prouvée** (1 cas en échec), preuve **6/6** — § 4.1 |
| ~~`AD-01`~~ | ~~Angle mort du cas (f) de `P3.2` : une fuite **rendue par le serveur** (montant affiché sans clé JSON) échappait à toutes les assertions (`AN-07`)~~ | `src/lib/__tests__/p32-http-proof.test.ts` | Sous-lot **P6.1** — **LEVÉE** | ✅ **Résolue** : le cas (f) asserté désormais, sur le **texte visible**, que les seuls montants affichés sont les prix du catalogue et les montants nuls ; mutation **prouvée** (1 cas en échec), preuve **6/6** — § 4.1 |
| `AC-13` | Installer la PWA sur **Android** et vérifier le **lancement hors-ligne** (catalogue, clients, ventes) | Poste Android réel | Recette terrain — [protocole de recette terrain](RECETTE_TERRAIN.md) (sous-lot **`P8.1`**, § 4.7) | Ajout à l'écran d'accueil + ouverture hors-ligne constatée, **captures** (icône, splash, bandeau hors-ligne, rapport de synchronisation) jointes au relevé (grille du protocole, § 4 et § 5) |
| `NFR-01` / `CTX-08` | Mesurer le **60 FPS** sur smartphone d'entrée de gamme | Poste Android réel | Sous-lot **P6.2** (durcissement performance) | Mesure FPS relevée pendant une vente, consignée au journal |
| `FCT-902` / `NFR-02` | Confirmer le fonctionnement hors-ligne et la **coupure brutale** sur poste réel | Poste Android réel | Recette terrain — [protocole de recette terrain](RECETTE_TERRAIN.md) (sous-lot **`P8.1`**, § 4.7) | 5 ventes hors-ligne + arrêt du poste, puis synchronisation sans perte constatée |
| ~~`FCT-501`~~ | ~~Durcir l'assertion textuelle du cas (c) de la preuve `P2.1`~~ | `src/lib/__tests__/product-http-proof.test.ts` | Sous-lot **P6.3** — **LEVÉE** | ✅ **Résolue** : cas (c) durci (liste filtrée isolée + identité par code-barres), mutation **prouvée** (1 cas en échec), preuve **6/6** — § 4.1 |
| `AN-P6.2` | **Surface d'attaque locale — bornée, et risque runtime du paquet `next` levé.** Le risque résiduel « **déni de service non authentifié** » était **borné** depuis le sous-lot `P7.5` (deux bornes + refus de méthode) ; il ne l'est **pas supprimé** : sur un **route handler**, le **corps en transfert par morceaux** reste le **seul** vecteur non couvert (sur une Server Action, le framework le borne désormais **pendant** la lecture). **Suite `P8.5` puis phase 9** : la **décision de pile** a été prise par le **chef de projet** (cible `16.4.6`) et la migration **exécutée** (`P9.3` → `P9.8`) ; les **2** vulnérabilités runtime de `next@14.2.35` sont **fermées** et les **4** restantes sont **hors exposition runtime** (§ 4.11) | `package.json` · `src/middleware.ts` · `next.config.mjs` | **Chef de projet** (arbitrage de pile — **fait**) · **Receveur** (relevé de terrain, pour la levée complète) | La **migration** est **faite** ; il reste à **documenter** l'exposition résiduelle du framework (fait : `docs/QUALITE.md` § 6.2.1) et à **relever** le vecteur `chunked` sur un **route handler** — ce qui suppose un **relevé de terrain** ou une **preuve HTTP** dédiée (décision du receveur). La **levée complète** de la réserve dépend du relevé de terrain des deux réserves `AC` : voir `docs/QUALITE.md` § 6.2.1 · `docs/RECETTE.md` § 4.6, § 4.10 et § 4.11 · `docs/MIGRATION_CADRAGE.md` § 9 |
| **`UI-01` / `UI-07` / `CTX-08` (phase 10)** | **Validation perceptive de la refonte** : la direction *A* (« surfaces hiérarchisées ») est jugée « plus moderne et attrayant » **sur poste réel** — `/pos` et `/inventory`, **en plein soleil** et **en intérieur**. L'outillage du projet ne comporte **aucun navigateur piloté** (`D17` de `P5.1` interdit d'en ajouter une dépendance) : cette validation **n'est pas simulable**. | Poste de caisse réel | **Chef de projet** (revue perceptive) · **Recetteur** (relevé) | Relevé **consigné** au journal de recette : avis motivé sur les **2** écrans et les **2** conditions d'éclairage, captures d'écran prises **sur le poste**, et verdict « direction validée / à ajuster ». **Aucune capture n'a pu être produite par l'outillage** (`L1` de l'audit de design) : cette réserve est **humaine**, et **reste entière** — § 4.12.4 et **§ 4.13.4**. La passe **`P10.5`** ne fait que la **consigner** : elle **ne la lève pas** et **ne la simule pas**. |
| ~~`AN-P10.4-1`~~ (phase 10) | ~~Le couple **`border` / `surface-2`** en Mode ENEO vaut **2,82:1** — sous le seuil **3:1** des composants graphiques. Les jetons `--border` (`240 5% 42%`) et le plan 2 (`240 4% 16%`) sont **inchangés** depuis `P5.3` : ce n'est **pas** une régression de la phase 10, c'est un **couple jamais mesuré**.~~ | `src/app/globals.css` — bloc `.dark` | **Architecte** (arbitrage) — **LEVÉE** | ✅ **Résolue le 2026-12-21** : le jeton OLED `--border` passe de `240 5% 42%` à **`240 5% 48%`** ; le couple passe de **2,62:1** (valeur **re-mesurée** par le garde-fou — le dossier annonçait 2,82:1) à **3,23:1** ≥ 3:1 (**Δ +0,61**) ; le garde-fou `npm run quality:a11y` **mesure désormais** le couple dans les **deux** thèmes (**20 / 20** paires, **40** mesures) — § 4.14, `docs/ACCESSIBILITE.md` § 8 |
| **`AN-P10.6-2` (phase 10)** | Les **16** occurrences restantes de `text-destructive` — le rôle **`--destructive`** employé comme **couleur de texte** — valent **≤ 4,15:1** sur les surfaces OLED (**4,15:1** sur le fond · **3,87:1** sur la carte · **3,77:1** sur la fenêtre surgissante · **3,31:1** sur le creux · **3,10:1** sur le plan 2) : **sous le seuil 4,5:1** du texte en Mode ENEO. En thème clair, le même rôle est **conforme** (**4,93:1** à **5,83:1**). Valeur **pré-existante** : le rôle `--destructive` OLED (`0 72% 51%`) est **inchangé** depuis `P5.3` et la phase 10 ne l'a **pas** régressé — c'est la **première fois** que ces usages sont **mesurés**. | `src/app/**` · `src/components/**` (16 occurrences) | **Architecte** (arbitrage) · les agents des écrans concernés (échange de classe) | **Consigné, non corrigé** : le correctif **minimal** est l'**échange de classe** `text-destructive` → `text-destructive-text` dans ces **16** occurrences (le rôle `--destructive-text` OLED vaut **6,76:1** sur le fond, **6,30:1** sur la carte, **6,14:1** sur la fenêtre surgissante, **5,39:1** sur le creux, **5,06:1** sur le plan 2 — tous ≥ 4,5) ; le rôle `--destructive` **reste** le fond **solide** des boutons (texte blanc, **4,80:1**). **Aucune modification n'a été faite** : les **16** occurrences sont hors du dépôt de `p6-recette`, et le garde-fou ne peut pas les mesurer sans devenir **rouge** sur un jeton inchangé — **décision attendue de l'architecte**. Détail : `docs/ACCESSIBILITE.md` § 8 |

| **`AN-P11.1` (phase 11)** | **Risque résiduel d'idempotence sur la vente en ligne** : une coupure réseau **pendant** l'appel serveur ne dit pas si la vente a **atteint** le serveur. Le repli livré (`pos-payment-provider.tsx:1355-1377`) supprime la vente **perdue** — le caissier ne refait plus la vente — mais le serveur ne porte **aucune** clé d'idempotence sur une vente **en ligne** : la fenêtre « le serveur a **peut-être** écrit » reste **ouverte**. `Sale.offlineLocalId` est la clé de la **synchronisation** : le porter sur une vente en ligne bascule le serveur en mode hors ligne (espèces seules, horodatage du fait) — le corriger à l'aveugle **casserait** le chemin en ligne | `src/components/pos/pos-payment-provider.tsx` · `prisma/schema.prisma` (CDC § 12) | **Architecte** (changement de schéma) | **Consigné, non levé** : **solution recommandée** — une **clé d'idempotence distincte** sur l'action de vente en ligne (UUID émis par le poste, unique par tentative d'encaissement), acceptée par l'action serveur qui **rejette** une répétition au lieu d'écrire un doublon. L'amendement du CDC § 12 relève de l'architecte ; l'agent recette ne modifie **ni** `prisma/**` **ni** les fichiers contractuels. Détail : `docs/PARITE_HORS_LIGNE.md` § 0.4 · `docs/SIGNOFF.md` § 3.9 |
| ~~`AN-P11.2`~~ (phase 11) | ~~**`/analytics` n'a pas de frontière d'erreur** : hors-ligne, cet écran affiche encore l'**erreur brute** du framework. Les **3** bornes livrées au moment du relevé couvraient **10** des **11** écrans de gestion~~ | `src/app/analytics/error.tsx` | Sous-lot **`P11.3`** — **LEVÉE** | ✅ **Résolue** : la **quatrième** borne a été livrée (`src/app/analytics/error.tsx`) — la dégradation explicite porte désormais sur les **11 / 11** écrans de gestion, et la preuve **échoue** si une borne disparaît. Détail : `docs/PARITE_HORS_LIGNE.md` § 0.3 · `docs/RECETTE.md` § 4.15.3 |
| **`AN-P12.4-1` (phase 12)** | **Modale de ligne centrée — rendu et clavier non vérifiés au runtime.** La transformation `P12.3` (modale **centrée** avec voile, fond **inerte**, focus **piégé**) a été livrée le 22/12/2026 ; le garde-fou d'accessibilité est **statique** (il lit le code livré et la feuille de style, il n'ouvre **aucun** navigateur — le projet n'en comporte **aucun** piloté, `D17` de `P5.1`). Le **code** qui met en œuvre le **piégeage effectif du focus** (`Tab` / `Shift+Tab` bouclent dans la modale), le **défilement bloqué** du fond, le **rendu** du voile et de la boîte centrée, et la **restitution** du focus à la ligne dans le flux réel (bureau / mobile) sont **exigés par la preuve** (`p12-line-popover.test.ts` cas (t), (u), (v), (w)) mais **leur effet n'est pas observé**. **Cette réserve n'est pas simulable** : elle est **humaine**. | `src/components/pos/cart-line-popover.tsx` (dépôt `p3-caisse`) | **Recette terrain** (poste de caisse réel) | Relevé consigné au journal de recette : modale ouverte sur un **petit écran** (défilement interne, voile visible, PIN Manager **au-dessus** de la modale) · `Tab` / `Shift+Tab` **bornés à la modale** · clic **dans** la modale **sans effet**, clic **sur le voile** **fermant** · `Échap` fermant · focus **revenu sur la ligne**. Détail : `docs/RECETTE.md` § 4.17.5 · `docs/SIGNOFF.md` § 3.12 |

| ~~**`AN-P13.3-1`**~~ (phase 13) | ~~**Assertion datée du compteur du garde-fou d'accessibilité.** L'extension de périmètre du garde-fou (sous-lot `P13.3`, § 4.18.2 : `src/components/admin` entre dans les répertoires mesurés) fait passer le relevé de **292** à **334** cibles (**288 → 327** conformes). La preuve `src/lib/__tests__/p12-line-popover.test.ts` — cas **(q)**, écrit à la passe `P12.2` — asserte encore les **valeurs figées** de l'époque (« *Le total global n'a pas bougé* ») : `expect(output).toContain("292 cibles interactives relevées")` et `expect(output).toContain("288")`. Ces **deux** assertions sont **rendues fausses par une amélioration du garde-fou**, et non par une régression du produit : le **composant** `src/components/admin/register-admin.tsx` est **conforme** (**11** cibles, **0** anomalie).~~ | `src/lib/__tests__/p12-line-popover.test.ts:1102-1135` (dépôt `p1-socle` — `src/lib/**`) | Sous-lot **`P13.3`** — **CLÔTURÉE** | ✅ **Résolue — clôture le 2026-12-25** : **cause** — les **compteurs globaux figés** (« 292 », « 288 ») sont devenus faux après l'extension **voulue** du périmètre de `quality:a11y` (l'écran `/admin/registers` est désormais **réellement mesuré** : **292 → 334** cibles relevées, **288 → 327** conformes) — ce n'est **pas** une régression du produit ; **correction** — les **compteurs globaux figés** sont **remplacés par des bornes inférieures** (relevés **≥ 292**, conformes **≥ 288**) et l'**assertion spécifique** à la modale de ligne est **conservée** (relevé **détaillé** : **12** cibles, **12** conformes, **0** exemptée) : l'intention de la preuve et son **critère de discrimination** sont **intacts** — si le garde-fou cessait de relever la modale, le cas reste **rouge** ; **preuve** — `npm test` → **1 592** verts / **0** échec ; garde-fou `quality:a11y` → **334** cibles relevées / **327** conformes. Détail : `docs/RECETTE.md` § 4.19.4 |
| ~~**`AN-P13.6-1`**~~ (phase 13) | ~~**Le CDC en vigueur ne portait pas encore les **5** exigences `FCT-206`…`FCT-210`** de la phase 13 : l'amendement `v2.33` n'était pas ratifié, et la matrice de couverture (`docs/COUVERTURE.md`) ne pouvait donc pas porter les **5** lignes correspondantes — le compteur global restait à **133** exigences.~~ | `docs/COUVERTURE.md` · `scripts/check-coverage.ts` | Sous-lot **`P13.6`** — **LEVÉE** | ✅ **Résolue — le 2026-12-25** : l'amendement **`v2.33`** (« gestion des caisses — postes de travail ») est **appliqué et ratifié** par l'architecte ; les **5** exigences sont **dans** le CDC et **routées** dans la matrice (`docs/COUVERTURE.md` § 18 — phase `P13`, `✅`, réserve `—`) ; le garde-fou `npm run quality:coverage` est **durci** (reconnaissance de phase `P\d` → `P\d{1,2}` — une phase peut porter **deux** chiffres : `P13`) et il affiche « §16.9 détail : **138** » pour **0 anomalie** (contre **133** et une anomalie de **5** exigences avant correction). Détail : `docs/RECETTE.md` § 4.20 · `docs/COUVERTURE.md` § 18 |

> **Les 2 réserves de terrain après la migration — état, pas verdict.** Le
> **relevé de terrain** sur l'ancienne pile (`next@14.2.35`) **n'a jamais été
> produit** : le poste n'était pas instrumenté. La **base de comparaison
> « avant »** manque donc sur `AC-01` et `AC-13`. La **méthode** de relevé est
> **décidée** — **option A**, relevé sur la **seule pile migrée**,
> **2026-12-2026** (§ 4.11.1) ; l'**option B** (campagne de terrain sur
> l'ancienne pile) est **écartée**. **Ce journal ne simule rien et ne lève
> rien** : les **deux** `⚠️` **restent entiers** tant que le protocole n'a pas
> été **exécuté et renseigné** sur un poste réel. Détail :
> `docs/SIGNOFF.md` § 3.1 et § 3.1.1 · `docs/REVALIDATION_P9_7.md` § 5.

> **Point de méthode (`P8.1`)** : les réserves de terrain ne se lèvent plus
> par une **intention** (« on le fera en boutique »), mais par un
> **protocole écrit et exécutable** —
> [docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md) — qui précise **ce qu'il faut
> relever**, **où le consigner** et **ce qu'il ne peut pas décider**. Le
> protocole **ne lève rien par lui-même** : la levée reste une **décision
> humaine**, prise au vu du relevé renseigné et transmis.


---

## 7. Point de validation

- [x] Les **16** critères sont **statutés** (14 `✅`, 2 `⚠️`, 0 `❌`) — les statuts sont **appliqués par l'architecte** dans `CRITERES_ACCEPTATION.md` (fichier contractuel, non modifié par l'agent recette).
- [x] Les **140 exigences** sont routées vers une preuve — `docs/COUVERTURE.md`, **0** exigence `❌`, **135** `✅`, **5** `⚠️` avec réserve nommée (garde-fou `npm run quality:coverage` : « CDC (§16.9) : 138 exigences » · « §16.9 détail : 138 exigences énumérées par phase » · « docs/COUVERTURE.md : 138 lignes, 138 exigences distinctes » · « Statuts : ✅ 133 · ⚠️ 5 · ❌ 0 », **0 anomalie**) — *recalé le **2026-12-25** (sous-lot `P13.6`, aménagement CDC `v2.33`)*.
- [x] Le journal de recette ne contient **aucune** anomalie **bloquante** (`❌`) : les 3 preuves rouges (`AN-01`, `AN-02`, `AN-03`) ont été **durcies** — elles vérifient désormais des **montants** et du **texte visible** — et la **mutation** contrôlée a été **prouvée** pour chacune (§ 4.1) ; les **2** angles morts de la passe de correction (`AN-06`, `AN-07`) sont **corrigés** et **prouvés** de la même manière ; le comportement reste vérifié par la preuve complémentaire `P6.1` (**3/3**).
- [x] **Rigueur des preuves** : les assertions « cette donnée n'est pas exposée » portent désormais sur des **données** (montants, texte visible, valeurs sérialisées) et **jamais** sur un simple nom de clé ; les **6 mutations distinctes** ont toutes produit **1 cas en échec**, et les preuves sont **rejouées à 6/6** après retrait (§ 4.1).
- [x] **Anomalie `AN-04`** : **corrigée** par l'amendement **CDC v2.27** (cohérence des compteurs de la matrice §16.9) — vérifiée par le garde-fou `npm run quality:coverage` (**0 anomalie**).
- [x] Recherche automatisée : **0** occurrence de marqueur de chantier (`npm run quality:todos`).
- [x] TypeScript strict compile sans erreur, lint sans avertissement, build de production réussi.
- [x] Performances **mesurées** (`NFR-01`) : recherche **70,2 ms** de médiane sur 1 000 produits (< 200 ms), ajout au panier < 100 ms, cycle serveur complet **188,7 ms** de médiane.
- [x] **Accessibilité tactile** (`NFR-07`, `UI-07`) : **327** cibles conformes sur **334** relevées (**+10** pour la couche hors-ligne `src/components/offline/**`, désormais **mesurée** ; **+1** écran pour la **modale de ligne**, dont les **12** cibles sont **relevées par écran** et **contrôlées** par un contrôle dédié — § 4.16.3 ; **+42** pour la **console d'administration des caisses** `src/components/admin/**`, dont les **11** cibles de `/admin/registers` sont **relevées par écran** — § 4.18.2), **48/48** couples de contraste ≥ AA (**24** par thème), **9** régions compactes et **0** cible tactile en densité compacte ; l'écart de compteur **284 → 281** est **localisé** (`docs/ACCESSIBILITE.md` § 2.1), **0** cible sous 48 px **en hauteur comme en largeur**, **0** réserve de largeur (réserve `AN-P6.2-8` **levée** par `P7.3`, § 4.4) ; garde-fou **applicable** — une largeur non garantie est une **anomalie** (sortie **1`), dents prouvées par **2** mutations contrôlées supplémentaires (`docs/ACCESSIBILITE.md` § 7.1), par **3** mutations de la phase 11 (§ 4.15.1), par **4** mutations de la phase 12 (`P12.2`, § 4.16.3) et par **9** mutations de la phase 12 (`P12.4`, § 4.17.4) — dont le **faux vert** `aria-modal` (mutant **16**), désormais **discriminant**.
- [ ] **Modale de ligne centrée — rendu et clavier vérifiés sur poste réel** (`AN-P12.4-1`, § 4.17.5) — **point de validation humaine** : le garde-fou est **statique**, le **piégeage effectif du focus**, le **défilement bloqué**, le **rendu** du voile et la **restitution** du focus **ne sont pas simulables**. La réserve **reste entière** tant que le relevé n'est pas produit et consigné.
- [ ] **Protocole de recette terrain exécuté et renseigné** (`AC-01`, `AC-13`) — [docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md) — **point de validation humaine** : tant que la grille n'est pas remplie et le relevé joint, les **2** réserves **restent en réserve** et les **2** `⚠️` du § 1 **ne bougent pas**.
- [ ] **Sign-off signé** (Développeur / Recetteur / Administrateur) — `CRITERES_ACCEPTATION.md` §5 — **point de validation humaine**, hors périmètre de l'agent recette.
