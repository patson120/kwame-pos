# Dossier de sign-off — KWAMÉ POS Super-App

> **Ce dossier prépare la signature humaine ; il ne la porte pas.**
> Les blocs de signature sont **vides** et le récapitulatif est **non coché** :
> seul le **receveur** coche, après avoir vérifié de son côté.

| Méta-information | Valeur |
| :--- | :--- |
| **Document** | Dossier de sign-off de la recette (CDC livrable **6.9**) |
| **Sous-lot** | `P6.4` — documentation & dossier de sign-off · **mis à jour par `P8.1`** (protocole de recette terrain) · **mis à jour par `P8.3`** (audit du manifeste d'actions partagé + passe de mise en cohérence documentaire) · **mis à jour par `P8.4`** (traçabilité de la décomposition de carton + passe de mise en cohérence documentaire) · **mis à jour par `P9.8`** (documentation, levée du risque résiduel `next@14.2.35` et reprise du dossier de sign-off) · **mis à jour par `P9.8 bis`** (décision de la **base de comparaison** des **2** réserves de terrain — **option A**, **2026-12-2026**) · **mis à jour le 2026-12-26** (recalage documentaire — amendement CDC `v2.34`) · **mis à jour le 2026-12-27** (recalage documentaire — amendement CDC `v2.35`) · **mis à jour le 2026-12-28** (recalage documentaire — amendement CDC `v2.36`) |
| **Projet** | Kwamé POS Super-App — version applicative **1.0.0** (`package.json`) |
| **Cahier des charges de référence** | `CAHIER_DES_CHARGES.md` — **v2.36** consolidée & complète |
| **Critères d'acceptation** | `CRITERES_ACCEPTATION.md` — **16** critères (`AC-01` → `AC-16`) |
| **Commits d'engagement** | `2bd3532` (ouverture de `P6.4`) · `62fa238` (`P6.3`) · `9f2656e` (`P6.2 bis`) · `f894b72` (`P6.2`) · `fe810f0` (`P6.1`) |
| **Date d'établissement** | 2026-11-30 — **dernière mise à jour : 2026-12-28** (recalage documentaire — amendement CDC `v2.36` : renvois de version « courante », entrée datée § 3.19, compteurs d'état courant ; recalage documentaire — amendement CDC `v2.35` : renvois de version « courante », entrée datée § 3.18, compteurs d'état courant ; recalage documentaire — amendement CDC `v2.34` : renvois de version « courante », entrée datée § 3.17, compteurs d'état courant ; puis sous-lot `P13.7` — preuve HTTP, guides et clôture de la phase 13 ; puis sous-lot `P9.8` — documentation, levée du risque résiduel `next@14.2.35` et reprise du dossier de sign-off avec les valeurs du jour ; puis sous-lot `P9.8 bis` — décision de la base de comparaison des **2** réserves de terrain, § 3.1.1) |
| **Mise à jour** | **2026-12-27 — recalage documentaire (amendement CDC `v2.35`)** (agent `p6-recette`) : l'amendement **CDC `v2.35`** (« Seed d'amorçage allégé — ni tiers, ni comptes superflus », **appliqué et ratifié le 26/12/2026** par l'architecte) est **consigné** — **documentation seule** : **0** exigence créée, supprimée ou modifiée, **0** compteur modifié (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé, **aucune** section renumérotée ; le **seed d'amorçage** n'amorce désormais **aucun tiers** (ni fournisseur, ni client, ni dette client, ni dette fournisseur) et se limite à **3** comptes — un par rôle (`ADMIN` · `MANAGER` · `CASHIER`) ; le contrôle `db:verify` passe de **138** à **101** contrôles (les contrôles **de données** deviennent des contrôles **d'invariant structurel**) ; les **renvois de version « courante »** des dossiers de livraison sont recalés de `v2.34` à `v2.35`, les **mentions historiques** (amendement `v2.34` du **26/12/2026**, amendement `v2.33` du **25/12/2026**, design system `v2.32`…) sont **conservées telles quelles** ; les **compteurs d'état courant** (`db:verify` → **101/101**, suite → **1 593** verts) sont recalés ; **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** et le **bloc de signature § 7** reste **INTACT**. Mise à jour antérieure : **2026-12-26 — recalage documentaire (amendement CDC `v2.34`)** (agent `p6-recette`) : l'amendement **CDC `v2.34`** (« Déploiement en ligne (Vercel) — le build génère le client Prisma », **appliqué et ratifié le 26/12/2026** par l'architecte) est **consigné** — **documentation seule** : **0** exigence créée, supprimée ou modifiée, **0** compteur modifié (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé, garde-fou § 4.1 n° 8 **intégralement satisfait** (drapeau `--webpack` porté explicitement, Turbopack toujours interdit) ; les **renvois de version « courante »** des dossiers de livraison sont recalés de `v2.33` à `v2.34`, les **mentions historiques** (amendement `v2.33` du **25/12/2026**, design system `v2.32`…) sont **conservées telles quelles** ; le guide `docs/DEPLOIEMENT_VERCEL.md` porte **deux** corrections factuelles (§ 3.17) ; les **compteurs d'état courant** du garde-fou `quality:docs` sont recalés ; **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** et le **bloc de signature § 7** reste **INTACT**. Mise à jour antérieure : **2026-12-25 — sous-lot `P13.7`** (*preuve HTTP, guides et clôture de la phase 13*, agent `p6-recette`) : la **preuve HTTP** de la phase 13 est livrée — `src/lib/__tests__/p137-register-http-proof.test.ts` (**6/6** cas sur l'application **servie**) ; l'état du seed est **restauré** (`npm run db:verify` → **138/138** avant **et** après) ; la **couverture** cite la nouvelle preuve dans les **5** lignes de la phase `P13` (**205** fichiers de preuve cités, **205** présents, **0** introuvable) ; les **guides caissier** FR/EN gagnent la section « *Choisir sa caisse (poste de travail)* » (parité stricte : **68** titres, même ordre) ; le **guide admin** gagne le § 12.10 (« *Ce que le poste de travail impose aux caissiers* ») ; la **campagne** passe à **42** preuves opt-in et **47** itérations — elle reste à rejouer **par l'architecte** (§ 3.15). **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** ; le **bloc de signature § 7** reste **INTACT**. Mise à jour antérieure : **2026-12-25 — sous-lot `P13.6`** (*couverture, garde-fou et compteurs*, agent `p6-recette`) : l'amendement **CDC `v2.33`** (« gestion des caisses — postes de travail », **appliqué et ratifié le 25/12/2026** par l'architecte) porte **5** exigences nouvelles (`FCT-206` → `FCT-210`) et fait passer le compteur global de **133** à **138** exigences (famille `FCT` **68 → 73**). Le **garde-fou** `npm run quality:coverage` (`scripts/check-coverage.ts`) est **durci** : la reconnaissance de la phase dans le tableau « Détail des exigences livrées par phase » du § 16.9 passe de `P\d` à **`P\d{1,2}`** — **une phase peut porter deux chiffres** (`P13`), qui était **invisible** pour le garde-fou ; **preuve de discrimination mesurée** — *avant* : « §16.9 détail : **133** exigences énumérées par phase » + anomalie « **5** exigences du CDC ne sont pas énumérées dans le détail du §16.9 : `FCT-206` `FCT-207` `FCT-208` `FCT-209` `FCT-210` » ; *après* : « §16.9 détail : **138** », anomalie **disparue**. Les **5** lignes de la matrice sont **ajoutées** (`docs/COUVERTURE.md` § 18 — phase `P13`, `✅`, réserve `—`, chaque ligne citant des **fichiers existants**). La **couverture** passe à **138 / 138** exigences routées vers une preuve — **133 ✅** · **5 ⚠️** · **0 ❌** — et le compteur de **fichiers de preuve** cités passe de **198** à **204** (**204** présents, **0** introuvable) ; `db:verify` est à **138/138** ; `npm run quality:all` est à **exit 0** sur les **huit** garde-fous ; `npm run quality:docs` est à **0** anomalie ; `npm test` → **1 592** verts / **0** échec. La **réserve documentaire** de la phase 13 (« le CDC en vigueur ne porte pas encore les **5** exigences ») est **CLOS** (§ 3.13, § 3.14) — l'amendement est ratifié, les **5** lignes sont dans la matrice et le garde-fou est à **0 anomalie**. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières** ; le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). Mise à jour antérieure : **2026-12-25 — sous-lot `P13.5`** (*console de consolidation des caisses — postes mobiles*) : la console **`/admin/registers`** affiche désormais, **par caisse**, les **quatre** informations de consolidation — **état** (Ouverte · Fermée · Désactivée), **CA encaissé** (cumul total, **hors période** et **hors remboursements**), **nombre de shifts** et **dernier fond déclaré** ; le **doublon de clé i18n** est **purgé** — le bloc `statuses` du namespace `registers` (deux clés : « Active » et « Désactivée ») est **supprimé**, remplacé par le bloc `state` (trois clés : `registers.state.open` · `registers.state.closed` · `registers.state.disabled`) : le badge n'affiche plus « Active » mais l'**état consolidé** ; `docs/GUIDE_ADMIN.md` § 12 est **recalé** (nouveau **§ 12.2** « La console de consolidation », **§ 12.6** « Réactiver une caisse » corrigé) ; le **§ 5.1** est **re-mesuré** et les **compteurs d'état courant** des dossiers de livraison sont **recalés** (`quality:docs` : **0** anomalie — **27** routes servies / **27** documentées ; `quality:security` : **446** modules ; `quality:actions` : **597** modules ; `quality:code` : **657** fichiers ; `quality:deadcode` : **612** modules · **2 054** exports ; i18n : **2 205 clés FR = 2 205 clés EN** ; `npm test` : **1 592** verts, **0** échec). **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**, et le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). Mise à jour antérieure : **2026-12-24 — sous-lot `P13.2`** (*inventaire anti-fraude du référentiel des caisses — postes mobiles*) : le § 5.2 (sécurité & anti-fraude) est **re-mesuré** — les **4** Server Actions de gestion des caisses sont **inventoriées** (`docs/DURCISSEMENT.md` § 3) avec leurs **4** actions d'audit `REGISTER_*` : inventaire **41 → 45** lignes (**45 ✅** · **0 ⚠️** · **0 ❌**), actions d'audit **46 → 50**, sites d'écriture **51 → 55**, Server Actions **59 → 63** ; le compteur `db:verify` passe de **137** à **138** contrôles et le runner de campagne (`scripts/replay-proofs.sh`) est **recalé** sur **138**. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**, et le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). Mise à jour antérieure : **2026-12-21 — passe de recette `p6-recette`** (*correction des **deux** paires de contraste*) : les **deux** couples sous le seuil relevés en phase 10 sont **corrigés** par l'architecte — le jeton OLED `--border` (`240 5% 42%` → **`240 5% 48%`**) et le **nouveau rôle** `--destructive-text` (+ utilitaire Tailwind `text-destructive-text`, échange de classe dans les **26** fichiers) ; le garde-fou `npm run quality:a11y` est **étendu** — **40** couples mesurés (**20** par thème, contre **36**), **0** anomalie, **delta** (avant → après) **affiché** : `border`/`surface-2` OLED **2,62:1 → 3,23:1** (**Δ +0,61**), `destructive-text`/`destructive-subtle` OLED **3,49:1 → 5,69:1** (**Δ +2,20**) ; **2** dents contrôlées (`M-A11Y-10`, `M-A11Y-11`) prouvent que les **2** couples sont **opposables** ; l'écart **`AN-P10.4-1`** est **CORRIGÉ** (§ 3.7) et le nouvel écart **`AN-P10.6-2`** — les **16** `text-destructive` restants, **≤ 4,15:1** sur les surfaces OLED — est **consigné** (§ 3.8) ; campagne **46/46** verte (**9 min 50 s**) · `db:verify` **137/137** · les **8** garde-fous à **0** · `public/sw.js` **43 219 o** (**78** entrées de précache) · **277** cibles tactiles conformes · **1 476** tests verts. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**, la **réserve de validation perceptive** **reste entière**, et le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). Mise à jour antérieure : **2026-12-20 — sous-lot `P10.5`** (*documentation & clôture de la phase 10*) : les **§ 3**, **§ 5.1** et **§ 6** sont **re-mesurés** sur les valeurs du jour — pile `next@16.4.6` + React 19.3.1 · design system « claymorphic modernisé » (`CDC v2.32` § 4.3 : **6** plans de surfaces, **3** élévations, **6** rôles typographiques, **5** rayons, **3** durées, **2** densités, **5** patterns) · campagne **46/46** verte · `db:verify` **137/137** · les **8** garde-fous à **0** · `npm audit` : **4** vulnérabilités (**0** sur `next`) · `public/sw.js` **43 219 o** (**78** entrées de précache) · **277** cibles tactiles conformes · **36/36** paires de contraste ≥ AA ; **2** réserves sont **ajoutées** au § 3 — la **validation perceptive** (§ 3.6, **entière**, non simulée) et l'écart **`AN-P10.4-1`** (§ 3.7, **consigné, non corrigé**) ; les **compteurs de volume** des garde-fous sont **recalés** (`quality:code` **613 → 630**, `quality:deadcode` **570 → 587** modules, `quality:security` **411 → 427**, `quality:actions` **555 → 572** — l'écart porte sur les **17** fichiers **nouveaux** de la phase 10) et `quality:coverage` passe de **192** à **193** fichiers de preuve (la preuve `src/lib/__tests__/design-system-contrast.test.ts` est désormais **citée** dans la matrice). **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent entières**, la **réserve de validation perceptive** **reste entière**, et le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). Mise à jour antérieure : **2026-12-20 — passe documentaire `p6-recette`** (*recalage des renvois de version du CDC*) : le CDC est passé en **`v2.32`** (« design system — claymorphic modernisé », § 4.3 — **ratifié et appliqué le 20/12/2026**) ; les **renvois de version** qui désignaient la **version courante** du CDC sont **recalés** sur `v2.32` ; les **mentions historiques** (`v2.29`, `v2.30`, `v2.31` — ratification des **12/12/2026** et **18/12/2026**, relevés datés du **12/12/2026**) sont **conservées telles quelles** ; une **note de ratification** est ajoutée à `docs/DESIGN_AUDIT.md` § 9. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux réserves de terrain restent entières**. Mise à jour antérieure : sous-lot **`P9.8 bis`** — *décision de la base de comparaison des 2 réserves de terrain* (**2026-12-2026**) : la **méthode** de relevé des **2** réserves `AC-01` et `AC-13` est arrêtée — **option A** (relevé sur la **pile livrée**, `next@16.4.6`), **option B** écartée — sur un fondement **chiffré** (**3** faits : `AC-13` **sans « avant »** depuis `P6.1` ; volet **machine** de `AC-01` **gelé et re-mesuré** — cycle serveur **132,3 → 247,8 ms** de médiane, recherche **52,0 → 81,7 ms**, marge `AC-01` **29 705,4 → 29 445,3 ms** ; volet **humain** **indépendant** de la version du framework) ; § 3.1 **complété** (§ 3.1.1) ; **aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux réserves de terrain restent entières** et le **bloc de signature § 7** reste **intact**. Mise à jour antérieure : sous-lot **`P9.8`** — *documentation, levée du risque résiduel et re-sign-off* : la pile **livrée** est désormais **`next@16.4.6` + React 19.3.1** (migration **exécutée**, phase 9 : `P9.3` → `P9.8` ; build **webpack explicite**), et la pile **imposée** par le CDC depuis `v2.30` (§ 4) est **atteinte** ; le **risque résiduel `next@14.2.35` est LEVÉ** — les **2** vulnérabilités runtime sont **fermées**, et les **4** restantes sont **hors exposition runtime** (§ 6) ; § 3, § 5.1 et § 6 **re-mesurés** le **2026-12-20** (`npm run quality:docs` : **0** anomalie ; `npm run quality:all` : **exit 0** sur les **huit** garde-fous ; `npm test` : **1 423** verts / **0** échec ; `npm run db:verify` : **137/137** ; `npm run build` : **exit 0**, `public/sw.js` **43 004 o** ; `npm audit` : **4** vulnérabilités, **506** dépendances inspectées) ; **aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux réserves de terrain restent entières**, leur **relevé « avant » n'ayant jamais été produit** (§ 3.2). Le **bloc de signature § 7** reste **intact**. Mise à jour antérieure : sous-lot **`P8.4`** — *traçabilité de la décomposition de carton* (livré par `p2-stock`), puis **passe de mise en cohérence documentaire** : la décomposition de carton écrit désormais **une** entrée `AuditLog` **`STOCK_PACK_BREAKDOWN`** par **opération**, dans la **même transaction** que les mouvements `PACK_BREAKDOWN`, détail en **liste blanche** de **16** champs — la réserve **`AN-P6.2-1b`** est **clôturée** et **`AN-P6.2-4`** l'est **pour la décomposition** (`docs/DURCISSEMENT.md` § 7, `docs/RECETTE.md` § 4.9) ; § 4, § 5.1 et § 5.2 **re-mesurés** le **2026-12-12** ; **aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les deux réserves de terrain **restent entières**. **Amendement CDC `v2.29` — appliqué et ratifié** (règle normative : *une* trace par opération ; ligne d'historique du **12/12/2026**). Mise à jour antérieure : sous-lot **`P8.3`** — *audit du manifeste d'actions partagé* puis **passe de mise en cohérence documentaire** : la réserve **`AN-P8.3-1`** (manifeste d'actions partagé) est **clôturée** (issue **B**), et la clôture est **adossée à un garde-fou désormais câblé** par l'architecte (`npm run quality:actions`, intégré à la chaîne unique `quality:all`, qui enchaîne désormais les **huit** garde-fous) ; § 4, § 5.1 et § 6 **re-mesurés** le **2026-12-11** ; **aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les deux réserves de terrain **restent entières**. Mise à jour antérieure : sous-lot **`P8.1`** — *protocole de recette terrain* : les **2** réserves `AC` (`AC-01`, `AC-13`) sont rendues **exécutables** par un tiers, sur un poste réel, grâce à **`docs/RECETTE_TERRAIN.md`** (préalables vérifiés, pas-à-pas chronométré `AC-01` avec sa **grille à 6 lignes**, pas-à-pas `AC-13` avec les **captures attendues**, **grille de saisie**, démarche de diagnostic et **limites honnêtes**) ; un **§ 3.5** renvoie à ce protocole et précise que les deux réserves **ne sont levées que par l'exécution et le renseignement** de celui-ci ; § 4, § 5.1, § 5.2, § 5.3 et § 6 **re-mesurés** le **2026-12-03** ; **aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — les deux réserves **restent entières**. Mise à jour antérieure : sous-lot **`P7.5`** — *durcissement de la surface d'attaque locale* : le **risque résiduel** `next@14.2.35` (§ 6) n'est plus une **exposition ouverte** : il est **borné** par **deux** bornes complémentaires — **traitement** **256 Kio** et **réception** **1 Mio** — et par le **refus de méthode** (`405` JSON + en-tête `Allow`). Le **corps en transfert par morceaux** reste le **seul** vecteur non couvert, et la **migration** reste **planifiée après le sign-off** (§ 6.3). § 4, § 5.1 et § 5.2 **re-mesurés** le **2026-12-03**. **Aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) — la réserve des **60 FPS** (`NFR-01`, `CTX-08`) reste entière. Mise à jour antérieure : sous-lot **`P7.3`** — *ergonomie tactile : la largeur garantie comme la hauteur* : la réserve **`AN-P6.2-8`** est **levée** (§ 3.4) et le garde-fou `npm run quality:a11y` est **durci** — une largeur non garantie est désormais une **anomalie bloquante** (sortie **1**), plus une simple réserve (§ 5.4) ; § 5.4 **re-mesuré** : **280** conformes, **0** réserve de largeur, **22** couples de contraste AA. **Aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** / **0 ❌**) |
| **État de la recette** | **16** critères : **14 ✅** · **2 ⚠️** · **0 ❌** |
| **Couverture des exigences** | **140 / 140** exigences routées vers une preuve — **135 ✅** · **5 ⚠️** · **0 ❌** |

> **Règle de validation appliquée** (`CRITERES_ACCEPTATION.md` §1) : chaque
> critère est **conforme** ou **non conforme** — jamais « conforme à 80 % ».
> Les **seuils chiffrés** (30 s, 5 ventes, J-30, 10 %) sont **bloquants**.
> Les **2** ⚠️ de ce dossier ne sont pas des seuils en défaut : ce sont des
> parties **non vérifiables par une machine**, dont l'action de levée est
> nommée (§ 3).

---

## 1. Identité du projet

| Élément | Valeur |
| :--- | :--- |
| **Nom** | KWAMÉ POS Super-App |
| **Nature** | Application de caisse (POS) hors-ligne, bilingue FR/EN, pour commerce de quartier au Cameroun |
| **Pile technique** | Next.js 16.4.6 (App Router) · React 19.3.1 · TypeScript strict · Prisma 5.22 · PostgreSQL 16 embarqué · Dexie 4 · Serwist 9 · next-intl 4 · next-auth 5 |
| **Design system** | « claymorphic modernisé » (`CDC v2.32` § 4.3, ratifié et appliqué le **20/12/2026**) — **6** plans de surfaces · **3** élévations · **6** rôles typographiques · **5** rayons · **3** durées · **2** densités · **5** patterns ; dossier de référence : `docs/DESIGN_AUDIT.md` (passe finale : § 13) |
| **Base de données** | PostgreSQL 16.16 embarqué (binaires `.pg/`, cluster `.pgdata/`) — aucun service externe, aucun droit `root` |
| **Périmètre** | CDC **§3.1** — les **13** items *inclus* de la Version 1 ; **§3.2** — les **6** items *exclus* assumés |
| **Écrans livrés** | **23** pages servies par `src/app/**/page.tsx`, plus `/api/auth/[...nextauth]`, `/manifest.webmanifest` et `/sw.js` |
| **Documentation de livraison** | `README.md` · `docs/GUIDE_CAISSIER_FR.md` · `docs/GUIDE_CAISSIER_EN.md` · `docs/GUIDE_ADMIN.md` · le présent dossier |

---

## 2. État des 16 critères d'acceptation

> **Recopie fidèle** de `CRITERES_ACCEPTATION.md` § 2 (colonnes « ID »,
> « Critère », « Exigences liées », « Statut »). **Aucun verdict n'est
> modifié, réinterprété ni amélioré** par ce dossier. La colonne « Preuve »
> renvoie au dossier de recette, qui porte le détail et les chiffres.

### 2.1 Les 16 lignes, recopiées de `CRITERES_ACCEPTATION.md` § 2

> Les colonnes « ID », « Critère de recette », « Domaine », « Exigences
> liées » et « Statut » sont une **recopie mot pour mot** du tableau de
> contractualisation. La seule colonne ajoutée est « Preuve rejouée », qui
> renvoie au dossier de recette. **Aucun verdict n'est modifié, réinterprété
> ni improved.**
>
> Pour `AC-14`, le libellé contractuel est celui de `CRITERES_ACCEPTATION.md`
> § 3, critère `AC-14` : le marqueur de chantier y est **assemblé**
> (`TO`+`DO`, `FIX`+`ME`, `place`+`holder`) afin de ne pas figurer
> littéralement dans le livrable — le contrôle automatisé est
> `npm run quality:todos`.

| ID | Critère de recette | Domaine | Exigences liées | Statut | Preuve rejouée |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **AC-01** | Vente complète en moins de 30 secondes | Caisse | `FCT-303` `FCT-405` `FCT-406` `NFR-01` | ⚠️ Conforme avec réserve | `docs/RECETTE.md` § 3.A — `src/lib/__tests__/p38c-sale-timing.test.ts` (5 itérations, catalogue 1 000 produits) · `src/lib/__tests__/pos-performance.test.ts` · preuves HTTP `P33` `P36` `P38B` `P38C` |
| **AC-02** | Ticket suspendu puis repris à l'identique | Caisse | `RG-013` `FCT-307` | ✅ Validé | `docs/RECETTE.md` § 3.A — `src/lib/__tests__/p33-http-proof.test.ts` (**14/14**) · `src/lib/__tests__/p33-ticket-domain.test.ts` (22 cas) · `src/lib/__tests__/p33-ticket-service.test.ts` (30 cas) |
| **AC-03** | Décomposition automatique carton → détail | Stock | `RG-002` `FCT-503` `CTX-06` | ✅ Validé | `docs/RECETTE.md` § 3.B — `src/lib/__tests__/p38c-pack-sale-proof.test.ts` (**3/3**) · `src/lib/__tests__/pack-http-proof.test.ts` (**5/5**) · `src/lib/__tests__/pack-reconciliation-proof.test.ts` (**2/2**) · `src/lib/__tests__/pack-breakdown.test.ts` (16 cas) |
| **AC-04** | Prix de gros appliqué automatiquement au seuil | Stock | `RG-008` `FCT-309` `CTX-09` | ✅ Validé | `docs/RECETTE.md` § 3.B — `src/lib/__tests__/p33-wholesale.test.ts` (32 cas) · `src/lib/__tests__/p34b-http-proof.test.ts` (**7/7**) |
| **AC-05** | Vente à crédit bloquée au-delà du plafond | Crédit | `RG-015` `RG-016` `FCT-404` `CTX-04` | ✅ Validé | `docs/RECETTE.md` § 3.C — `src/lib/__tests__/p37-http-proof.test.ts` (**10/10**) · `src/lib/__tests__/p37-credit-domain.test.ts` (34 cas) · `npm run db:verify` (plafond 25 000 / encours 22 000) |
| **AC-06** | Fermeture à l'aveugle + rapport Z avec écart | Caisse | `RG-021` `RG-023` `FCT-203` `FCT-204` `SEC-03` | ✅ Validé | `docs/RECETTE.md` § 3.A — `src/lib/__tests__/p35-http-proof.test.ts` (**6/6**, **preuve durcie**, 2 mutations prouvées) · `src/lib/__tests__/p35-scenario-proof.test.ts` (**7/7**) · `src/lib/__tests__/p35-shift-rules.test.ts` (28 cas) · `tests/p61-recette-http.test.ts` (**3/3**) |
| **AC-07** | Remise > 10 % refusée sans PIN Manager + AuditLog | Sécurité | `RG-009` `SEC-01` `SEC-02` `NFR-06` | ✅ Validé | `docs/RECETTE.md` § 3.D — `src/lib/__tests__/p34-http-proof.test.ts` (**8/8**) · `src/lib/__tests__/p34-authorization.test.ts` (24 cas) · `src/lib/__tests__/p34-cart-discount.test.ts` (16 cas) · `npm run db:verify` (« SEC-01 · AuditLog append-only ») |
| **AC-08** | Relance WhatsApp pré-remplie dans la langue du client | Crédit | `FCT-705` `I18N-03` `CTX-04` | ✅ Validé | `docs/RECETTE.md` § 3.C — `src/lib/__tests__/p42b-http-proof.test.ts` (**6/6**) · `src/lib/__tests__/p38b-http-proof.test.ts` cas (c) |
| **AC-09** | 5 ventes hors-ligne synchronisées sans perte | Offline & PWA | `FCT-902` `FCT-903` `NFR-02` `CTX-03` | ✅ Validé | `docs/RECETTE.md` § 3.F — `src/lib/__tests__/p52-http-proof.test.ts` (**6/6**) · `src/lib/__tests__/p51-http-proof.test.ts` (**10/10**) · `src/lib/__tests__/p53-http-proof.test.ts` (**5/5**) |
| **AC-10** | Bascule FR/EN instantanée sur tout l'écran de caisse | Bilinguisme | `I18N-01` `I18N-02` `I18N-03` | ✅ Validé | `docs/RECETTE.md` § 3.E — `src/lib/__tests__/i18n-action.test.ts` (**3/3**) · `src/lib/__tests__/i18n.test.ts` (**26/26**) · `src/lib/__tests__/i18n-coverage.test.ts` (**5/5**) · parité **2 205 clés FR = 2 205 clés EN** *(compteur courant, re-mesuré le 2026-12-25 — sous-lot `P13.5`)* |
| **AC-11** | Alerte péremption J-30 visible | Stock | `RG-007` `FCT-505` | ✅ Validé | `docs/RECETTE.md` § 3.B — `npm run db:verify` (contrôle « RG-007 · LOT-NIDO-001 à J-30 ») · `src/lib/__tests__/batch-http-proof.test.ts` (**4/4**) · `src/lib/__tests__/batch-engine.test.ts` (22 cas) |
| **AC-12** | Marge nette du dashboard cohérente avec une vente test | Analytics & Qualité | `RG-026` `RG-028` `FCT-802` | ✅ Validé | `docs/RECETTE.md` § 3.G — `src/lib/__tests__/p43-http-proof.test.ts` (**7/7**) · `src/lib/__tests__/p43-domain.test.ts` (29 cas) |
| **AC-13** | PWA installée sur Android + mode ENEO Outage | Offline & PWA | `FCT-901` `FCT-905` `UI-09` `CTX-01` | ⚠️ Conforme avec réserve | `docs/RECETTE.md` § 3.F — `src/lib/__tests__/pwa-manifest.test.ts` (**7/7**) · `src/lib/__tests__/pwa-icons.test.ts` (**2/2**) · `src/lib/__tests__/service-worker-guardrails.test.ts` (**12/12**) · `src/lib/__tests__/shell-dark-theme.test.ts` (**7/7**) |
| **AC-14** | Aucun marqueur de chantier (`TO`+`DO`, `FIX`+`ME`, `place`+`holder`) dans le code livré | Analytics & Qualité | `NFR-05` | ✅ Validé | `docs/RECETTE.md` § 3.G — `npm run quality:todos` (**0 occurrence**) · `npx tsc --noEmit` (**0 erreur**) · `npm run lint` (**0 erreur / 0 avertissement**) · `npm run build` (**succès**) |
| **AC-15** | Gestion des utilisateurs / employés complète et tracée (création, rôle, désactivation, PIN, mot de passe) | Sécurité | `FCT-107` `FCT-108` `FCT-109` `FCT-110` `FCT-111` `FCT-112` `SEC-01` | ✅ Validé | `docs/RECETTE.md` § 3.H — `src/lib/__tests__/user-management.test.ts` (11) · `user-audit.test.ts` (11) · `user-guards.test.ts` (13) · `user-validation.test.ts` (15) · `auth-credentials.test.ts` (14) · `auth-session.test.ts` (9) |
| **AC-16** | Permissions de rôle configurables : l'ADMIN ajoute/retire une permission à un rôle, le middleware l'applique, la modification est tracée | Sécurité | `FCT-114` `FCT-115` `FCT-116` `FCT-117` `FCT-118` `FCT-119` `SEC-01` | ✅ Validé | `docs/RECETTE.md` § 3.H — `src/lib/__tests__/role-permissions.test.ts` (14) · `auth-permissions.test.ts` (19) · `middleware-protocol.test.ts` (8) · `shell-navigation.test.ts` (27) |

### 2.2 Récapitulatif

| Statut | Nombre | Critères |
| :--- | ---: | :--- |
| ✅ Conforme | **14** | `AC-02` `AC-03` `AC-04` `AC-05` `AC-06` `AC-07` `AC-08` `AC-09` `AC-10` `AC-11` `AC-12` `AC-14` `AC-15` `AC-16` |
| ⚠️ Conforme avec réserve | **2** | `AC-01` (geste humain non chronométré) · `AC-13` (installation PWA et lancement hors-ligne sur poste réel) |
| ❌ Non conforme | **0** | — |

---

## 3. Les réserves — ce qui reste, où, avec quoi, qui

### 3.1 Les 2 réserves `AC`

| Réserve | Ce qui reste à faire | Où | Avec quoi | Qui |
| :--- | :--- | :--- | :--- | :--- |
| **`AC-01`** — vente complète en moins de 30 s | **Chronométrer le geste humain** : scan physique, saisie clavier, choix du terminal MoMo, impression. Aucun temps humain n'a été simulé ; seule la part serveur est mesurée (médiane **165,3 ms**, pire cas **413,4 ms** — campagnes de référence : § 3.1.1) | Poste de caisse réel | Un chronomètre et un relevé de **3 ventes** complètes ; le total doit rester **< 30 000 ms** | **Recette terrain** (campagne de validation sur poste) |
| **`AC-13`** — PWA installée sur Android + mode ENEO Outage | **Installer la PWA** sur un appareil Android (ajout à l'écran d'accueil : icône + splash) et **vérifier le lancement hors-ligne** (couper le réseau, recharger, catalogue/clients/ventes opérationnels). Le **Mode ENEO Outage** est déjà conforme et vérifié | Poste Android réel | Le manifeste `/manifest.webmanifest` et le Service Worker `/sw.js` sont déjà livrés ; il faut un **appareil réel** et un **coupure réseau physique** | **Recette terrain** |

> **État des deux réserves après la migration `next@16.4.6` — la méthode de
> relevé est décidée (2026-12-20), les deux réserves restent entières.** Le
> **relevé de terrain** sur la pile **avant** migration (`next@14.2.35`) **n'a
> jamais été produit** : le poste n'était pas instrumenté, et aucune campagne
> de terrain n'a été jouée avant la fenêtre de migration. La **base de
> comparaison « avant »** manque donc, sur ces **deux** points.
>
> - **Ce qui est établi** : la pile livrée est `next@16.4.6` + React 19.3.1 ;
>   le **protocole** de terrain est écrit et exécutable
>   ([docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md)) ; les **préalables
>   vérifiables par la machine** sont satisfaits sur la pile livrée
>   (manifeste, icônes, Service Worker produit par le build — **43 004 o**,
>   **75** entrées de précache, repli `/pos`, chemins d'API non mis en cache) ; le
>   seuil des **30 000 ms** et les **6** gestes du protocole sont des faits
>   humains, **indépendants de la pile**.
> - **Ce qui n'est pas établi** : la **levée** des deux réserves. Elle exige un
>   **relevé humain**, sur un poste réel : elle **reste entière** (`⚠️`), et ce
>   dossier **ne la simule pas**.
> - **La méthode de relevé, elle, est décidée** (2026-12-2026) : **option A** —
>   les **deux** réserves sont relevées sur la **pile livrée**
>   (`next@16.4.6` + React 19.3.1) ; l'**option B** (campagne de terrain sur
>   l'ancienne pile `next@14.2.35`) est **écartée**. Décision du **chef de
>   projet**, prise sur **mandat** de l'utilisateur ; fondement **chiffré** :
>   **3** faits mesurés — § 3.1.1. Les deux réserves restent **entières**
>   (`⚠️`) jusqu'à ce que le relevé soit **exécuté et renseigné** sur un poste
>   réel — la levée est une **décision humaine**. Relevé de référence :
>   [docs/REVALIDATION_P9_7.md](REVALIDATION_P9_7.md) § 5.

#### 3.1.1 La base de comparaison — **option A**, décision du **2026-12-2026**

> **Ce que cette sous-section consigne.** La **méthode** de relevé des **deux**
> réserves de terrain. Elle **ne lève rien**, **ne simule rien** et **ne change
> aucun verdict** : les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌**, les **133**
> exigences restent **128 ✅ / 5 ⚠️ / 0 ❌**, et le **bloc de signature § 7**
> reste **intact** — aucune case cochée, aucun nom renseigné, aucune date, aucune
> signature.

| Élément | Contenu |
| :--- | :--- |
| **La décision** | **Option A** — les **2** réserves de terrain (`AC-01`, `AC-13`) sont **relevées sur la pile livrée** (`next@16.4.6` + React 19.3.1). **L'option B** — campagne de terrain sur l'**ancienne pile** `next@14.2.35` (un poste, une demi-journée) — est **écartée** |
| **La date** | **2026-12-2026** |
| **Le fondement** | Décision du **chef de projet**, prise sur **mandat** de l'utilisateur : « *fais le meilleur choix pour le projet dont tu es un expert* » |
| **Ce qui ne change pas** | Le **protocole** ([docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md)), le **propriétaire** du relevé (le **receveur**), le **seuil** de `AC-01` (**30 000 ms**, bloquant) et la **levée**, qui reste une **décision humaine** |

**Les 3 faits mesurés qui fondent la décision.**

1. **`AC-13` n'a jamais eu de « avant »** — la réserve est **ouverte depuis
   `P6.1`** (novembre 2026) : l'outillage du projet ne comporte **aucun
   navigateur piloté** (`docs/RECETTE.md` § 3 · `docs/SIGNOFF.md` § 3.2). Il
   n'existe donc **aucune** mesure « avant » sur `next@14.2.35` : l'option B
   **reproduirait la même réserve ouverte**, sur une pile abandonnée — **coût**
   d'un poste et d'une demi-journée, **bénéfice nul** sur la moitié du sujet.
2. **Pour `AC-01`, le volet machine — le seul volet que la migration pouvait
   dégrader — est gelé et re-mesuré à l'identique.** La preuve
   `P38C_TIMING_PROOF` (`src/lib/__tests__/p38c-sale-timing.test.ts`, **5**
   itérations, catalogue **1 000** produits) a été jouée sur l'ancienne pile le
   **2026-12-10**, puis rejouée **à l'identique** sur la pile livrée par la
   campagne `P9.7` le **2026-12-20** — tableau ci-dessous.
3. **Le volet humain du geste est indépendant de la version du framework** :
   scan, saisie, terminal MoMo et impression sont **les mêmes gestes**, sur **le
   même poste**, avec **le même opérateur**. Il doit être mesuré **une fois**,
   sur la pile **livrée** — celle qui sera déployée en boutique.

**Le delta machine, mesuré** — **5** itérations, catalogue **1 000** produits,
**médianes** des campagnes :

| Mesure | Ancienne pile `next@14.2.35` — relevé du **2026-12-10** | Pile livrée `next@16.4.6` — relevé du **2026-12-20** | Delta |
| :--- | ---: | ---: | ---: |
| Cycle serveur d'une vente complète — **médiane** | **132,3 ms** | **247,8 ms** | **+115,5 ms** |
| Cycle serveur — **pire cas** | **294,6 ms** | **554,7 ms** | +260,1 ms |
| Recherche — **médiane** (budget `NFR-01` : **200 ms**) | **52,0 ms** | **81,7 ms** | +29,7 ms |
| Budget machine du cycle (seuil : **5 000 ms**) | **TENU** | **TENU** | — |
| **Marge sur le seuil `AC-01`** (**30 000 ms**), pire cas mesuré | **29 705,4 ms** | **29 445,3 ms** | **−260,1 ms** |

> **Ce que ce tableau prouve — et ce qu'il ne prouve pas.** La migration **n'a
> pas pu** faire basculer `AC-01` : il lui faudrait que le **geste humain** de
> l'ancienne pile fût à moins de **0,4 %** du seuil — soit du **bruit de
> mesure**. Le relevé « avant » **du volet humain** n'ayant jamais été produit,
> la décision porte sur la **méthode**, et l'**écart de migration ne sera pas
> isolable** sur ce volet : le relevé de terrain sera un relevé **de la pile
> livrée**, pas une comparaison.
>
> ⚠️ **Point de vigilance.** Le cycle serveur a progressé de **+87 %**
> (**132,3 ms → 247,8 ms** de médiane). C'est **très** en deçà des seuils
> (recherche **81,7 ms** < **200 ms** ; budget machine **247,8 ms** <
> **5 000 ms** ; marge `AC-01` **29,4 s** sur **30 000 ms**), mais c'est **à
> surveiller** : un poste de caisse plus modeste que celui du relevé réduirait
> la marge. Le suivi passe par la campagne de terrain (temps par geste,
> protocole § 3 de `docs/RECETTE_TERRAIN.md`).
>
> **Ce que ce tableau ne remplace pas.** Les autres relevés de cycle serveur
> consignés dans le dossier ([docs/PERFORMANCE.md](PERFORMANCE.md) § 3 ·
> `docs/RECETTE.md` § 3.A) datent d'**autres campagnes** : ils sont
> **conservés tels quels**, ne sont **ni réécrits ni opposables** à ce tableau,
> qui compare **deux campagnes de même protocole**.

### 3.2 Les 5 réserves d'exigences

| Exigence | Ce qui reste à faire | Où | Avec quoi | Qui |
| :--- | :--- | :--- | :--- | :--- |
| **`NFR-01`** + **`CTX-08`** — 60 FPS | **Mesurer le nombre d'images par seconde** pendant une vente sur un smartphone **d'entrée de gamme** (RAM ≤ 2 Go) : dérouler la grille de 1 000 produits, ouvrir le panier, encaisser | Poste Android réel | Filmage à 60 fps (options développeur Android → « Profile GPU rendering ») ou `adb shell dumpsys gfxinfo`. Seuil retenu : **60 FPS**, sans tolérance | **Recette terrain** |
| **`FCT-901`** — installation PWA | **Installer** l'application sur un poste Android et vérifier l'icône, le splash screen et le `start_url` | Poste Android réel | Navigateur du poste + ajout à l'écran d'accueil | **Recette terrain** |
| **`FCT-902`** — lancement hors-ligne | **Vérifier le fonctionnement hors-ligne** après une **coupure brutale** du réseau (et non un mode simulé) | Poste Android réel | Coupure réseau physique ; le repli du Service Worker sur la coquille `/pos` est déjà livré et testé (12/12 garde-fous) | **Recette terrain** |
| **`NFR-02`** — persistance hors-ligne | **Confirmer 5 ventes hors-ligne** synchronisées sans perte sur poste réel (le seuil est déjà tenu côté serveur : `pushed = 5`, `synced = 5`, 0 perte) | Poste Android réel | 5 ventes complètes en mode hors-ligne, puis rétablissement du réseau | **Recette terrain** |
| **`AC-01`** + **`AC-13`** — recette terrain | **Consigner** les relevés des deux campagnes ci-dessus au journal de recette (`CRITERES_ACCEPTATION.md` § 4) | Journal de recette | Relevés de temps et captures | **Recette terrain** |

> **Les 5 réserves d'exigences sont inchangées** — leur état, leur seuil et
> leur propriétaire sont ceux du tableau ci-dessus. Comme les **2** réserves
> `AC` (§ 3.1), elles **ne peuvent pas être levées par une machine** : elles
> demandent un **geste humain** et un **appareil réel**. Leur **relevé de
> terrain** reste **à produire par le receveur**, sur un poste réel, à partir
> du protocole [docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md) — et, pour les
> **deux** points `AC-01` / `AC-13`, la **base de comparaison « avant »**
> n'ayant jamais été produite (§ 3.1). **Aucun verdict** n'est modifié par ce
> dossier.
>
> **Ce qui est décidé, et ce qui ne l'est pas.** La **méthode** de relevé de
> ces **deux** points `AC-01` / `AC-13` est arrêtée — **option A**, relevé sur
> la **pile livrée**, **2026-12-2026** (§ 3.1.1). Leur **relevé** reste **à
> produire** par le receveur, et leur **levée** reste une **décision humaine** :
> les **5** réserves d'exigences et les **2** réserves `AC` restent **entières**
> (`⚠️`).

### 3.3 La réserve d'ergonomie `AN-P6.2BIS-1` — **levée** par `P7.2` (plus de réserve)

> Ce dossier ne porte que les réserves **ouvertes**. La réserve d'ergonomie
> `AN-P6.2BIS-1` — l'écran `/debts` ne proposait que la lecture des dettes —
> a été **levée** par le sous-lot **`P7.2`** : l'écran `/debts` propose
> désormais l'**encaissement d'un remboursement** (un bouton par dette non
> soldée), par la **même** action que `/customers` (module `"use server"`
> dédié `src/server/customers/debt-payment-actions.ts`, injecté par la
> page) ; la **cause racine** — le chunk d'actions commun aux deux écrans —
> est **supprimée** ; la preuve `P72` est **6/6**
> (`src/lib/__tests__/p72-http-proof.test.ts`, `P72_HTTP_PROOF=1`).
> **Aucun** verdict d'`AC` ni d'exigence n'est modifié par cette levée, et
> **aucune** action n'est demandée au receveur. Trace complète :
> `docs/RECETTE.md` § 4.3.

### 3.4 La réserve d'ergonomie `AN-P6.2-8` — **levée** par `P7.3` (plus de réserve)

> Ce dossier ne porte que les réserves **ouvertes**. La réserve d'ergonomie
> `AN-P6.2-8` — **3** cibles tactiles du geste de caisse (les **2** pastilles
> de catégorie et le bouton de coupure rapide) avaient une **hauteur**
> garantie à 48 px mais une **largeur non garantie** — a été **levée** par
> le sous-lot **`P7.3`** : classe **`min-w-touch`** (3rem = 48 px) ajoutée aux
> **2** pastilles de catégorie
> (`src/components/pos/category-filter.tsx:78` et `:100`), classe
> **`min-w-0`** **retirée** du bouton de coupure rapide
> (`src/components/pos/quick-denominations.tsx:63`), qui conserve ainsi la
> garantie de la primitive `Button` ; la correction est **bornée à la
> largeur** (ni hauteur, ni design, ni libellé, ni mise en page) ; la preuve
> `P73` est **8/8** (`src/lib/__tests__/p73-tactile-width.test.ts`,
> `P73_HTTP_PROOF=1`). Le garde-fou `npm run quality:a11y` est **durci** en
> conséquence : une largeur non garantie est désormais une **anomalie
> bloquante** (sortie **1**) et non plus une simple réserve (§ 5.4).
> **Aucun** verdict d'`AC` ni d'exigence n'est modifié par cette levée, et
> **aucune** action n'est demandée au receveur. Trace complète :
> `docs/RECETTE.md` § 4.4.

### 3.5 Les réserves de terrain — un **protocole** exécutable

> Les **2** réserves `AC` (`AC-01`, `AC-13`) et les **5** réserves d'exigences
> (§ 3.2) ne peuvent pas être levées par une **machine** : elles demandent un
> **geste humain** et un **appareil réel**. Le sous-lot **`P8.1`** (phase 8 —
> « Fiabilisation & closure », ouverte le **2026-12-03**) a produit le
> **protocole** qui rend ces réserves **exécutables** par un tiers, sur un poste
> réel : **`docs/RECETTE_TERRAIN.md`**.

| Ce que le protocole apporte | Contenu |
| :--- | :--- |
| **Les préalables** | Une liste de **10** prérequis, chacun avec la manière de le vérifier **en une minute** — et la mention explicite de ce qui est **déjà vérifié dans le projet** et de ce qui **ne peut être vérifié que par le gérant** |
| **La recette `AC-01`** | Le pas-à-pas de la **vente complète** (scan → 2ᵉ article → quantité → paiement fractionné **Espèces + MTN MoMo** avec référence → validation → impression), la **grille de chronométrage à 6 lignes** (une par geste, heure de départ et heure d'arrivée à chaque étape), le critère de réussite (**total < 30 s**, seuil **bloquant**, **médiane** de **3** mesures) et ce qu'il faut noter en cas d'échec |
| **La recette `AC-13`** | Les **trois volets** — installation (avec les **captures attendues**), **lancement hors-ligne** (coupure réseau physique, vente hors-ligne, synchronisation au retour), **Mode ENEO Outage** en un clic — et la **démarche de contournement** si le navigateur refuse l'installation |
| **La grille de saisie** | Un tableau **réutilisable tel quel**, à **3 lignes minimum** (date · poste · opérateur · résultat `AC-01` en secondes · installé ? hors-ligne ? ENEO ? · observations), aux **cellules vides** |
| **La sortie de secours** | Ce qu'il faut relever (capture, message exact, versions, heure), **où** le consigner (journal de recette, § 4, nouvelle réserve nommée) et ce qu'il ne faut **pas** faire (rien corriger en boutique) |
| **Les limites** | Ce que le protocole **ne peut pas** décider — et le rappel que `AC-01` et `AC-13` **restent en réserve** tant qu'il n'a pas été exécuté **et** renseigné |

> **Ce que le protocole ne fait pas.** Il **ne lève aucune réserve** : il
> **prépare** la preuve, il ne la constitue pas. `AC-01` et `AC-13` **restent
> en réserve** (`⚠️`) tant que le protocole n'a pas été **exécuté sur un poste
> réel** et **renseigné**, et que le relevé n'a pas été joint au dossier. La
> levée est une **décision humaine**, prise au vu du relevé.

#### 3.5.1 Les préalables vérifiés — le protocole est **exécutable**, pas une liste d'intentions

| Prérequis du protocole | Ce qui est vérifié dans le dépôt | Comment |
| :--- | :--- | :--- |
| **3 produits à scanner** au minimum | **20** produits au catalogue d'amorçage, **tous** barcodés (`6134001234501` → `6134001234520`) | requête sur la base amorcée, **2026-12-03** |
| **1 article « en gros »** (variante `RG-008`) | « Carton Nido (24 boîtes) » — prix de gros **6 900 F** à partir de **4** unités (détail **7 200 F**), **12** en stock | idem |
| Les écrans **`/pos`** et **`/pos/shift`** | **servis** et **protégés** : sans session, `GET /pos` et `GET /pos/shift` répondent **307** vers la page de connexion (`GET /login` → **200**) | serveur de production, **2026-12-03** |
| L'**impression du ticket** | bouton « Imprimer le reçu » → fenêtre d'impression du navigateur (`src/components/pos/receipt-panel.tsx`) | lecture du code livré |
| Le **Mode ENEO « 1 clic »** | **bouton unique** dans l'en-tête — ni menu, ni confirmation, ni réglage en plusieurs étapes (`src/components/offline/eneo-mode-toggle.tsx`) | lecture du code livré · preuve `P5.3` |
| L'**installation PWA** (manifeste, icônes) | `start_url: /pos`, `display: standalone`, thème `#09090B`, **3** icônes **PNG** (192×192, 512×512, 512×512 « maskable ») + une image de démarrage **1024×1024** ; `GET /manifest.webmanifest` et `GET /sw.js` → **200** | `src/lib/pwa/manifest.ts`, `public/icons/**`, serveur de production |
| La **référence de transaction MoMo** | **obligatoire** pour MTN MoMo ; **1 à 64** caractères, commençant par une lettre ou un chiffre (`src/lib/pos-payment.ts`) | lecture du code livré |
| Les **sessions `MANAGER` et `ADMIN`** | comptes d'amorçage : un `MANAGER` (**connexion par code PIN**) et un `ADMIN` (**e-mail + mot de passe**) | `prisma/seed.ts` · `README.md` § 4 |
| Le **paiement hors-ligne en espèces seulement** | MTN MoMo, Orange Money et crédit **refusés** hors-ligne — **comportement attendu**, à ne pas compter comme un défaut | règle appliquée par le code livré |

> **Ce qui n'est pas vérifiable ici** — et que le protocole écrit comme un
> **prérequis à vérifier par le gérant**, jamais comme un fait acquis :
> l'existence d'un **poste Android réel**, sa **version d'OS**, la **version du
> navigateur**, l'**installation effective** de l'application, la **coupure
> réseau physique** et le **déroulement d'un ticket sur imprimante**. Ces
> points-là **n'ont jamais été constatés** : c'est précisément ce que la
> campagne de terrain doit établir.

### 3.6 La réserve de **validation perceptive** de la phase 10 — **entière**

| Réserve | Ce qui reste à faire | Où | Avec quoi | Qui |
| :--- | :--- | :--- | :--- | :--- |
| **`UI-01` / `UI-07` / `CTX-08` (phase 10)** — **validation perceptive de la refonte** | Juger la direction *A* (« surfaces hiérarchisées ») — « plus moderne et attrayant » — **sur poste réel** : `/pos` et `/inventory`, **en plein soleil** et **en intérieur**. Le projet ne comporte **aucun navigateur piloté** (`D17` de `P5.1` interdit d'en ajouter une dépendance) : cette validation **n'est pas simulable**. **Aucune** capture n'a pu être produite par l'outillage (`L1` de l'audit de design) | Poste de caisse réel | Avis motivé sur les **2** écrans et les **2** conditions d'éclairage, captures prises **sur le poste**, verdict « direction validée / à ajuster » | **Chef de projet** (revue perceptive) · **Recetteur** (relevé) |

> **Ce que ce dossier ne fait pas.** Il **consigne** la réserve : il ne la
> **lève** pas et ne la **simule** pas. La **levée** est une **décision
> humaine**, prise sur le **relevé**. Détail : `docs/RECETTE.md` § 4.13.4
> et § 6, `docs/ACCESSIBILITE.md` § 8, `docs/DESIGN_AUDIT.md` § 13.4.1
> (`R6`).

### 3.7 L'écart `AN-P10.4-1` — **CORRIGÉ** le 2026-12-21

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Le couple **`border` / `surface-2`** en Mode ENEO valait **2,62:1** (valeur **re-mesurée** par le garde-fou ; les dossiers de la phase 10 annonçaient **2,82:1**) — sous le seuil **3:1** des composants graphiques (WCAG 1.4.11) |
| **Jetons concernés** | `--border: 240 5% 42%` et le plan 2 `--surface-2: 240 4% 16%` — **inchangés** depuis `P5.3` |
| **Qualification** | **Ce n'était pas une régression de la phase 10** : c'était un **couple jamais mesuré**, **volontairement exclu** du contrôle OLED pour ne pas rendre le garde-fou rouge sur un jeton **inchangé** |
| **Traitement** | ✅ **CORRIGÉ le 2026-12-21 par l'architecte** : le jeton OLED `--border` passe de `240 5% 42%` à **`240 5% 48%`** ; le couple passe à **3,23:1** ≥ 3:1 (**Δ +0,61**). La **pureté OLED** (`CTX-01`, `UI-09`) est **préservée** : **aucune** surface n'est touchée. Le garde-fou `npm run quality:a11y` **mesure désormais** ce couple dans les **deux** thèmes — **20** paires par thème, **40** mesures, **0** anomalie — et **rapporte le delta** ; la dent `M-A11Y-11` prouve que le couple est **opposable** |
| **Décision prise** | **Architecte** — le 2026-12-21 : **assombrissement** de `--border` en OLED (le Mode ENEO s'assombrit **un peu** : `42 % → 48 %` de clarté, aucune surface modifiée) |
| **Source** | `docs/ACCESSIBILITE.md` § 8 · `docs/DESIGN_AUDIT.md` § 13.4.1 (`R4`) · `docs/RECETTE.md` § 4.14 |

### 3.8 L'écart `AN-P10.6-2` — **consigné, non corrigé**

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Les **16** occurrences restantes de `text-destructive` — le rôle **`--destructive`** employé comme **couleur de texte** — valent **≤ 4,15:1** sur les surfaces OLED : **4,15:1** sur le fond · **3,87:1** sur la carte · **3,77:1** sur la fenêtre surgissante · **3,31:1** sur le creux · **3,10:1** sur le plan 2 — **sous le seuil 4,5:1** du texte. En thème clair, le même rôle est **conforme** (**4,93:1** à **5,83:1**) |
| **Jetons concernés** | `--destructive: 0 72% 51%` (OLED) — **inchangé** depuis `P5.3`. Le rôle **`--destructive-text`** (`0 72% 68%`, OLED) existe désormais : il mesure **6,76:1** sur le fond, **6,30:1** sur la carte, **6,14:1** sur la fenêtre surgissante, **5,39:1** sur le creux, **5,06:1** sur le plan 2 |
| **Qualification** | **Ce n'est pas une régression de la phase 10** : c'est la **première fois** que ces usages sont **mesurés**. Le rôle `--destructive` est le **fond solide** des boutons (texte blanc, **4,80:1**) — il n'est **pas** fait pour être un **texte** sur fond sombre |
| **Traitement** | **Consigné, non corrigé** — **aucune modification n'a été faite** : les **16** occurrences sont hors du dépôt de `p6-recette`, et le garde-fou ne peut pas les mesurer sans devenir **rouge** sur un jeton inchangé. Le correctif **minimal** est l'**échange de classe** `text-destructive` → `text-destructive-text` dans ces **16** occurrences |
| **Décision attendue** | **Architecte** : autoriser l'échange de classe (les fichiers concernés relèvent de `p1-socle`, `p3-caisse`, `p4-client`) — ou **trancher** que le rôle `--destructive` reste le seul rouge de texte et **ajuster** le seuil |
| **Source** | `docs/ACCESSIBILITE.md` § 8 · `docs/RECETTE.md` § 6 · `docs/DESIGN_AUDIT.md` § 13.4.1 (`R7`) |

### 3.9 Le risque résiduel d'idempotence de la vente en ligne — **consigné** (phase 11)

> **Ce que cette sous-section consigne.** Un **risque résiduel** identifié par
> l'audit de parité hors-ligne / en ligne
> ([`docs/PARITE_HORS_LIGNE.md`](PARITE_HORS_LIGNE.md) § 0.4) et **signalé** par
> le correctif lui-même (`src/components/pos/pos-payment-provider.tsx:1300-1312`).
> Il ne **modifie aucun verdict** : les **16** `AC` restent **14 ✅ / 2 ⚠️ /
> 0 ❌**, les **133** exigences restent **128 ✅ / 5 ⚠️ / 0 ❌**, et le **bloc
> de signature § 7** reste **intact**.

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Une coupure réseau **pendant** l'appel serveur d'un encaissement ne dit pas si la vente a **atteint** le serveur. Avant la phase 11, la vente était **perdue** (ni serveur, ni file locale) et le caissier la **refaisait** — donc **deux** ventes possibles. Le **repli** livré (`pos-payment-provider.tsx:1355-1377`) bascule sur l'**écriture locale** : **une** seule vente est écrite, et l'écart éventuel est **rapporté** au caissier par le rapport de synchronisation |
| **Ce qui reste ouvert** | Le serveur ne porte **aucune** clé d'idempotence sur une vente **en ligne**. `Sale.offlineLocalId` est la clé de la **synchronisation** : le porter sur une vente en ligne bascule le serveur en mode hors-ligne (espèces seules, horodatage du fait) — le corriger à l'aveugle **casserait** le chemin en ligne. La fenêtre « le serveur a **peut-être** écrit » reste donc **ouverte** |
| **Solution recommandée** | Une **clé d'idempotence distincte** sur l'action de vente en ligne : un **UUID** émis par le poste, **unique par tentative d'encaissement**, transmis à l'action serveur, qui **rejette** une répétition au lieu d'écrire un doublon. C'est un **changement de schéma** (`prisma/**`, CDC § 12) |
| **Traitement** | **Consigné, non levé** : l'agent recette ne modifie **ni** `prisma/**` **ni** les fichiers contractuels. La décision revient à l'**architecte** (amendement du CDC § 12, puis migration) |
| **Preuve** | `src/lib/__tests__/p11-parity-guard.test.ts` — le repli est vérifié **dans le code livré** ; le risque, lui, est **par nature** non vérifiable par un test local : il suppose une coupure réseau **au milieu** d'un appel serveur |
| **Source** | `docs/PARITE_HORS_LIGNE.md` § 0.2, § 0.4 · `docs/RECETTE.md` § 4.15.4, § 6 (`AN-P11.1`) |

### 3.10 L'écart `AN-P11.2` — `/analytics` sans frontière d'erreur — **LEVÉ** (phase 11)

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Au moment du relevé de l'audit (21/12/2026, 22:30), les **3** frontières d'erreur livrées (`src/app/(admin)/error.tsx` · `src/app/admin/error.tsx` · `src/app/(inventory)/error.tsx`) couvraient **10** des **11** écrans de gestion : le segment `analytics` est un segment **racine** (`src/app/analytics/`) et n'avait alors reçu **aucune** borne |
| **Traitement** | ✅ **LEVÉ** : la **quatrième** borne a été livrée dans la soirée (`src/app/analytics/error.tsx`) — la dégradation explicite porte désormais sur les **11 / 11** écrans de gestion, par la brique commune `OfflineScreenState` |
| **Preuve** | `src/lib/__tests__/p11-parity-guard.test.ts` — les **quatre** bornes sont vérifiées (brique commune, « réessayer », « aller à la caisse », distinction « réseau coupé » / « autre erreur ») ; le cas « les onze écrans de gestion portent une frontière d'erreur » **échoue** si une borne disparaît : la couverture **ne peut pas** se dégrader en silence |
| **Source** | `docs/PARITE_HORS_LIGNE.md` § 0.3 · `docs/RECETTE.md` § 4.15.3, § 6 |

### 3.11 La réserve de **rendu** de la modale de ligne — **consignée** (phase 12)

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Le garde-fou d'accessibilité est **statique** : il lit le **code livré** et la **feuille de style**, il n'ouvre **aucun** navigateur. La **modale de ligne** est rendue dans un **portail** (`document.body`) : son **positionnement réel**, sa **superposition** vis-à-vis du PIN Manager, le **focus visible** à l'écran et le **clavier** (`+` / `−`, `Entrée`, `Échap`) ne sont donc **pas** vérifiés par l'outillage. Le projet ne comporte **aucun navigateur piloté** (`D17` de `P5.1` interdit d'en ajouter une dépendance) |
| **Ce qui est établi par la machine** | les **12** cibles de la modale sont **mesurées** et **conformes** (≥ **48 px** en hauteur comme en largeur, contrastes AA sur ses **4** surfaces réelles, focus **non annulé**) · le clavier est **exigé** par le code livré (`aria-keyshortcuts`, `role="dialog"`, `aria-modal="true"` — **attribut réel**, porté par la **balise** du dialogue, `aria-describedby`, `role="alert"`) · les **9** défauts fonctionnels sont **prouvés** (`src/lib/__tests__/p12-line-popover.test.ts`, **23** cas) · le **plafond de validité** de la remise de ligne est **prouvé** (`src/lib/__tests__/p1-cart-line-discount-cap.test.ts`, **6** cas) |
| **Ce qui reste** | le **rendu réel** (position, défilement, bornure, superposition) et le **parcours clavier** doivent être **relevés à l'écran**, sur poste réel — ils **portent sur l'ergonomie**, pas sur la conformité |
| **Traitement** | ⚠️ **CONSIGNÉ** — **ce n'est pas une réserve d'exigence** : aucune des **133** exigences ni des **16** `AC` n'est modifiée par ce point. La **revue perceptive** de la phase 10 (§ 3.6) **couvre déjà** ce même geste humain ; elle **reste entière** et n'est **ni simulée ni levée** ici |
| **Qui** | **Recette terrain** / **chef de projet** — le relevé s'ajoute au protocole existant (`docs/RECETTE_TERRAIN.md`) |
| **Source** | `docs/RECETTE.md` § 4.16.4 · `docs/ACCESSIBILITE.md` § 9 · `docs/DESIGN_AUDIT.md` § 9 |

> **Cette réserve est complétée par le § 3.12** : depuis la transformation
> `P12.3`, la modale est **centrée** et **modale** — le **rendu** à vérifier
> a donc changé de nature (voile, fond inerte, focus piégé).

### 3.12 La réserve de **rendu** et de **clavier** de la modale **centrée** — **consignée** (phase 12)

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Le chef de projet a demandé (22/12/2026) que la **modale de ligne** (quantité · remise · note) du panier POS soit **centrée à l'écran**, avec un **voile** en fond, au lieu du popover **ancré** à la ligne. Le sous-lot `P12.3` (agent `p3-caisse`) a livré cette transformation : la modale est désormais une **vraie modale** (`role="dialog"`, `aria-modal="true"`, voile `z-40`, boîte `z-[45]`, fond **inerte**, `document.body.style.overflow` bloqué **puis restauré**, `max-h-[calc(100dvh-2rem)]` + défilement interne, focus **piégé**). Le **rendu réel** de ce comportement et son **parcours clavier** **ne sont pas vérifiables par l'outillage** : le garde-fou d'accessibilité est **statique** (il lit le code livré et la feuille de style, il n'ouvre **aucun** navigateur — le projet n'en comporte **aucun** piloté, `D17` de `P5.1`). |
| **Ce qui est établi par la machine** | la **structure** de la modale est **prouvée** — voile **frère** de la couche (le clic **dans** la boîte ne ferme pas, le clic **sur** le voile ferme), **centrée** en CSS, **bornée** (`max-h-[calc(100dvh-2rem)]` + `overflow-y-auto` + `max-w-lg`), **modale** (`aria-modal="true"` **réel**, dans la **balise** du dialogue), **annoncée** (`aria-labelledby={titleId}`), **fond inerte** (`inert` posé **et** levé), **fond non défilant** (`overflow` bloqué **et** restauré à l'identique), **clavier** (`+` / `−`, `Entrée`, `Échap`) · la **discrimination** du garde-fou est **prouvée** : l'attribut `aria-modal` repassé à `"false"` fait **sortir** `npm run quality:a11y` en **1** (`[modale de ligne — exigence absente] … dialogue modal (« aria-modal="true" ») a disparu de la balise du dialogue`) — le **faux vert** qui satisfait l'exigence par une simple **mention de commentaire** est éliminé · la preuve `src/lib/__tests__/p12-line-popover.test.ts` compte **23** cas, dont **4** de garde-fou · les **12** cibles de la modale sont **mesurées** et **conformes** (≥ **48 px**, contrastes AA sur ses **4** surfaces réelles dans les **2** thèmes) |
| **Ce qui reste** | **quatre** points **humains**, à relever **sur poste de caisse réel** : (1) le **rendu réel** de la modale centrée — voile visible, boîte centrée, superposition du PIN Manager (`z-50`) **au-dessus** de la modale (`z-[45]`), défilement **interne** sur petit écran ; (2) le **piégeage effectif** du focus (`Tab` / `Shift+Tab` bouclent **dans** la modale) ; (3) le **défilement bloqué** du fond, constaté au runtime ; (4) la **restitution** du focus à la ligne à la fermeture, dans le flux réel du panier (bureau / mobile). Ces points portent sur l'**ergonomie**, pas sur la conformité. |
| **Traitement** | ⚠️ **CONSIGNÉ** — **pas simulé, pas levé** : aucune des **133** exigences ni des **16** `AC` n'est modifiée par ce point. La preuve automatisée **exige le code** qui met en œuvre le piégeage du focus et le blocage du défilement ; elle n'en observe **pas** l'effet. La réserve s'ajoute aux **deux** réserves de terrain déjà ouvertes (`AC-01`, `AC-13`) et à la **revue perceptive** de la phase 10 (§ 3.6), qui **reste entière**. |
| **Qui** | **Recette terrain** / **chef de projet** — le relevé s'ajoute au protocole existant (`docs/RECETTE_TERRAIN.md`) |
| **Source** | `docs/RECETTE.md` § 4.17.5 · `docs/ACCESSIBILITE.md` § 7.7 · `docs/COUVERTURE.md` § 0 — détail du relevé attendu : `docs/RECETTE.md` § 4.17.5 |

---

### 3.13 La livraison de la console des caisses (`P13.3`) — **consignée**, aucune réserve nouvelle

| Élément | Valeur |
| :--- | :--- |
| **Nature** | La phase 13 (« Gestion des caisses — postes mobiles ») livre l'**écran** d'administration du référentiel des caisses : la route **`/admin/registers`** (`src/app/admin/registers/page.tsx`) sert la console client `src/components/admin/register-admin.tsx` (liste des caisses, création, renommage, désactivation, réactivation). Le domaine, la permission `cashRegisters` et le module d'audit ont été livrés en `P13.2` ; `P13.3` livre l'**écran** et ses **preuves**. |
| **Ce qui est établi par la machine** | la route est **servie** : `GET /admin/registers` répond **200** à un `ADMIN` porteur de `cashRegisters` et **403** à un `MANAGER` sans la permission ; le rendu est **bilingue** (FR et EN) · les **4** Server Actions du référentiel sont **exposées au navigateur** et le garde-fou `npm run quality:actions` les classe **« sûr »** (session **et** permission relues côté serveur, garde-fou cité en `fichier:ligne`) · le garde-fou d'accessibilité **mesure désormais** l'écran : ses **11** cibles sont **relevées** et **conformes** (≥ **48 × 48 px**, contrastes **AA**, densité **confortable** — jamais compacte), et le compteur global du garde-fou passe de **292** à **334** cibles relevées (**288 → 327** conformes) · la **documentation** de la route est **livrée** (`docs/GUIDE_ADMIN.md` § 12) : le garde-fou `npm run quality:docs` recale à **0** anomalie (**27** routes servies, **27** documentées) · les **4** lignes d'inventaire anti-fraude sont **ré-ancrées** sur l'écran livré (`docs/DURCISSEMENT.md` § 3) |
| **Ce qui reste** | **une** réserve de **documentation** à trancher par l'architecte : le CDC en vigueur **à la date de cette passe** (**v2.32**) ne contenait **pas** encore les **5** exigences `FCT-206`…`FCT-210` de la phase 13 — le projet d'amendement `v2.33` (`.opencode/p131-cdc-v233-draft.md`) reste **non ratifié**. ~~Tant que l'amendement n'est pas appliqué, `docs/COUVERTURE.md` ne peut pas porter les **5** lignes correspondantes (`quality:coverage` échouerait sur des exigences absentes du CDC) : le compteur reste donc à **133** exigences (**128 ✅** · **5 ⚠️** · **0 ❌**).~~ → **CLOS le 25/12/2026** (sous-lot **`P13.6`**, agent `p6-recette`) : l'amendement **`v2.33`** est **appliqué et ratifié** ; les **5** exigences `FCT-206`…`FCT-210` sont **routées** dans `docs/COUVERTURE.md` § 18 (phase `P13`, `✅`, réserve `—`) et le compteur passe à **138** exigences (**133 ✅** · **5 ⚠️** · **0 ❌**) — `npm run quality:coverage` : **0** anomalie. **Aucune** réserve de **terrain** nouvelle n'est ouverte : l'écran est un écran de **gestion**, hors du geste de vente. |
| **Traitement** | ✅ **CONSIGNÉ** — aucune des **133** exigences ni des **16** `AC` n'est modifiée par ce point. La réserve **`AN-P13.3-1`** — **assertion datée** du compteur global du garde-fou d'accessibilité (la preuve `src/lib/__tests__/p12-line-popover.test.ts`, cas **(q)**, **figeait** les compteurs de la passe `P12.2`) — est **clôturée** le **2026-12-25** : **cause** (les **compteurs globaux figés** sont devenus faux après l'extension **voulue** du périmètre de `quality:a11y` — l'écran `/admin/registers` est désormais **réellement mesuré** : **292 → 334** cibles relevées, **288 → 327** conformes — **pas** une régression du produit) · **correction** (**bornes inférieures** : relevés **≥ 292**, conformes **≥ 288** ; l'**assertion spécifique** à la modale de ligne **conservée** — le **critère de discrimination** de la preuve est **intact**) · **preuve** (`npm test` → **1 592** verts / **0** échec ; garde-fou `quality:a11y` → **334** cibles relevées / **327** conformes) — `docs/RECETTE.md` § 6. Le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). |
| **Qui** | **Architecte** (application de l'amendement `v2.33` et de la matrice de couverture — sous-lot `P13.6`) · **Reccepteur** (relevé) |
| **Source** | `docs/RECETTE.md` § 4.18 · `docs/DURCISSEMENT.md` § 2 et § 3 · `docs/GUIDE_ADMIN.md` § 12 · `docs/QUALITE.md` § 3.1 — détail du relevé : `docs/RECETTE.md` § 4.18 |

### 3.14 La console de consolidation des caisses (`P13.5`) — **consignée**, aucune réserve nouvelle

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Le sous-lot `P13.5` (agent `p1-socle`) enrichit la console `/admin/registers` d'une **consolidation par caisse**. Le sous-lot `P13.5` (agent `p6-recette`) est la **passe documentaire** de cette livraison : il **recale** `docs/GUIDE_ADMIN.md` § 12, purge la **référence** aux clés i18n supprimées et **recalle les compteurs d'état courant** des dossiers de livraison. |
| **Ce qui est établi par la machine** | la console affiche, **par caisse**, **quatre** informations lues **en base** : l'**état** (Ouverte · Fermée · Désactivée — lu sur les **shifts**, source de vérité), le **CA encaissé** (cumul des ventes `PAID`, somme faite **en base**, rendue en **chaîne décimale** — **jamais** en `Float`), le **nombre de shifts** (historique complet) et le **dernier fond déclaré** (`startingCash` du shift le plus récent, `DISTINCT ON` — un seul aller-retour, sans N+1) · la preuve `src/lib/__tests__/p135-register-consolidation.test.ts` est **verte** (**8/8**) : périmètre (caisses désactivées comprises), cohérence de `isOpen`, **exactitude** du CA **en centimes** (`PAID` comptées, `REFUNDED` et `OPEN` exclus), fond du shift le plus récent, historique non filtré, Rapport Z nominatif, console **en lecture seule** (aucune écriture), vue complète et typée · le **doublon de clé i18n** est **purgé** : le bloc `statuses` du namespace `registers` est **supprimé**, remplacé par le bloc `state` (`registers.state.open` · `registers.state.closed` · `registers.state.disabled`) ; le catalogue `registers` passe de **37** à **43** clés, la parité reste stricte (**2 205 clés FR = 2 205 clés EN**) · le garde-fou `npm run quality:docs` (contrôle **D3**) est à **0** anomalie après le recalage du guide admin · le badge d'une caisse réactivée affiche désormais l'**état consolidé** (« Fermée » si aucun shift ouvert, « Ouverte » sinon) — et **plus** « Active » |
| **Ce qui reste** | **une** réserve de **documentation** à trancher par l'architecte : le CDC en vigueur **à la date de cette passe** (**v2.32**) ne contenait **pas** encore les **5** exigences `FCT-206`…`FCT-210` de la phase 13 — le projet d'amendement `v2.33` reste **non ratifié**. ~~Tant que l'amendement n'est pas appliqué, `docs/COUVERTURE.md` ne peut pas porter les **5** lignes correspondantes : le compteur reste donc à **133** exigences (**128 ✅** · **5 ⚠️** · **0 ❌**).~~ → **CLOS le 25/12/2026** (sous-lot **`P13.6`**, agent `p6-recette`) : l'amendement **`v2.33`** est **appliqué et ratifié** ; les **5** exigences `FCT-206`…`FCT-210` sont **routées** dans `docs/COUVERTURE.md` § 18 (phase `P13`, `✅`, réserve `—`) et le compteur passe à **138** exigences (**133 ✅** · **5 ⚠️** · **0 ❌**) — `npm run quality:coverage` : **0** anomalie. **Aucune** réserve de **terrain** nouvelle : la console est un écran de **gestion**, hors du geste de vente ; l'écran `/admin/registers` reste **hors** des trois mesures de performance de référence (`docs/PERFORMANCE.md` § 4) — **aucun** chiffre n'est avancé à son sujet. |
| **Traitement** | ✅ **CONSIGNÉ** — aucune des **133** exigences ni des **16** `AC` n'est modifiée par ce point. Le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). |
| **Qui** | **Architecte** (application de l'amendement `v2.33` et de la matrice de couverture — sous-lot `P13.6`) · **Recetteur** (relevé) |
| **Source** | `docs/RECETTE.md` § 4.19 et § 5.7 · `docs/GUIDE_ADMIN.md` § 12 (notamment § 12.2 et § 12.6) · `docs/PERFORMANCE.md` § 4 · `docs/QUALITE.md` § 3.1 · `docs/GESTION_CAISSES.md` § 7 (note de réalisation du 25/12/2026) |

### 3.15 La clôture de la phase 13 (`P13.7`) — **consignée**, aucune réserve nouvelle

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Le sous-lot `P13.7` (agent `p6-recette`) **clôt** la phase 13 (« gestion des caisses — postes de travail ») : il livre la **preuve HTTP** de la phase, les **guides** (caissier FR/EN · admin) et la **documentation de clôture**. Il ne modifie **aucun** code de production : seul un **nouveau** fichier de preuve est ajouté (`src/lib/__tests__/p137-register-http-proof.test.ts`). |
| **Ce qui est établi par la machine** | la **preuve HTTP** est **verte** sur l'application **servie** : **6/6** cas — (a) la console `/admin/registers` est servie **200** à un porteur de `cashRegisters` et rend le **nom**, le **badge d'état** et le **CA encaissé** de la caisse, la caisse **désactivée** restant **listée** ; (b) **403** pour un `MANAGER` **sans** la permission, console non rendue ; (c) l'appel **direct** d'une Server Action de caisse sans la permission est **refusé** (`403`, `{"error":"forbidden"}`) — **0** caisse créée, **0** trace ; (d) un nom **déjà pris** est **refusé** `register-name-taken` — **0** caisse, **0** trace ; (e) le tiroir laissé ouvert par un **autre** caissier est **annoncé** (« *Tiroir en attente de clôture* ») et la **clôture à l'aveugle** est **proposée**, pas refusée ; (f) un **second** shift du même caissier est **refusé** `cashier-shift-already-open`, et l'ouverture sur une caisse **désactivée** est **refusée** `register-disabled` · l'état du seed est **restauré** (`db:verify` **138/138** avant **et** après) · la **couverture** cite la nouvelle preuve dans les **5** lignes de la phase `P13` (**205** fichiers de preuve cités, **205** présents, **0** introuvable) · les **guides caissier** FR/EN gagnent la même section, au même rang (**68** titres, même ordre) · le **guide admin** gagne le § 12.10 · la **campagne** est **rendue rejouable** (**42** preuves opt-in, **47** itérations) |
| **Ce qui reste** | **deux** points **institutionnels**, aucun de code : ① la **campagne** de **47** itérations doit être **rejouée par l'architecte** avant la signature — ce sous-lot ne rejoue **pas** la campagne (il ne modifie **aucun** code de production) ; ② l'**écart de mesure** du cas (c) : le refus `{"ok":false,"code":"forbidden"}` **propre à l'action** n'est **pas observable au niveau HTTP** — la garde de route s'applique **avant** la garde de l'action, et une Server Action n'est exécutable que depuis la page qui l'importe (dont la permission requise est **la même**). Le refus observable est donc `403 {"error":"forbidden"}` (**sans** création ni trace), et le garde-fou de l'action est **conservé** dans les **4** actions et **prouvé par lecture du code**. Aucune correction de code n'est proposée |
| **Traitement** | ✅ **CONSIGNÉ** — aucune des **138** exigences ni des **16** `AC` n'est modifiée par ce point. Le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). |
| **Qui** | **Architecte** (rejeu de la campagne de **47** itérations · arbitrage de l'écart de mesure) · **Reccepteur** (relevé) |
| **Source** | `docs/RECETTE.md` § 4.21 et § 5.9 · `docs/GUIDE_CAISSIER_FR.md` § 4.4 · `docs/GUIDE_CAISSIER_EN.md` § 4.4 · `docs/GUIDE_ADMIN.md` § 12.10 · `docs/COUVERTURE.md` § 18 — détail du relevé : `docs/RECETTE.md` § 4.21 |

### 3.16 Le guide de déploiement Vercel — **consigné**, aucune réserve nouvelle

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Le **26/12/2026**, l'**architecte** ajoute au dépôt le guide `docs/DEPLOIEMENT_VERCEL.md` — *guide de déploiement Vercel pas à pas : variables, base, migrations, build, vérifications, PWA, dépannage, checklist*. L'agent `p6-recette` assure le **recalage documentaire** : les **compteurs d'état courant** du garde-fou `quality:docs` sont mis à jour dans les dossiers de livraison, une **entrée datée** est consignée (§ 3.16 et § 5.1), et les **deux** erreurs factuelles relevées dans le guide sont **corrigées**. **Aucun** code de production n'est modifié. |
| **Ce qui est établi par la machine** | `npm run quality:docs` → **0** anomalie — **20** documents Markdown analysés · **27** routes servies, **27** documentées · **25** routes citées · **878** commandes vérifiées · **865** clés i18n · **68** titres par guide, même ordre · **175** liens vérifiés ; le **lien** `README → docs/DEPLOIEMENT_VERCEL.md` est **résolu** (contrôle `D6`) et le guide figure à l'index des documents (README § 8.1 · § 8 de ce dossier). `npm run quality:coverage` → **0** anomalie (**138** exigences) · `npm run quality:todos` → **0** occurrence · `npm run db:verify` → **138/138**. Les **faits** énoncés par le guide ont été **contrôlés dans le dépôt** : **17** migrations versionnées · commande de build `npm run build` (`prisma generate && next build --webpack`) · `engines` `>=20.11` · **3** variables d'environnement (`DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL` — cette dernière **n'est pas** lue par le code livré) · `AUTH_SECRET` lue en `src/server/auth/session-token.ts:144` · `trustHost: true` en `src/server/auth/config.ts:225` · `swDest: public/sw.js` · contenu du seed (**20** produits · **5** catégories · **4** fournisseurs · **7** lots · **6** clients · **4** dettes · **3** dépenses · **21** permissions · **1** caisse) · **138/138** pour `db:verify`. |
| **Les deux erreurs factuelles corrigées dans le guide** | ① **§ 7.1** — le guide annonçait « **4** clients · **6** dettes » : le dépôt et la base de référence disent **6** clients et **4** dettes — **corrigé** (et les **4** fournisseurs ajoutés à la liste du seed) ; ② **§ 0 et § 8.3** — la **signature** du dossier de recette est au **§ 7** de ce dossier, pas au § 5 — **corrigé** aux **deux** occurrences. Un point **typographique** (« l'**première** visite » → « la **première** visite », § 9) a été corrigé au passage. |
| **Ce qui reste** | les **gestes humains** énumérés par le guide (§ 8.3) restent **entiers** et **humains** : `AC-01` (chronométrage d'une vente complète sur poste réel), `AC-13` (installation PWA et lancement hors-ligne sur Android réel), revue perceptive, **deux** caisses en parallèle, signature du dossier — **inchangés**. Le guide **ne remplace** ni le protocole de recette terrain (`docs/RECETTE_TERRAIN.md`) ni la signature (§ 7 de ce dossier). |
| **Traitement** | ✅ **CONSIGNÉ** — aucune des **138** exigences ni des **16** `AC` n'est modifiée par ce point (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **138** exigences : **133 ✅** / **5 ⚠️** / **0 ❌**). Les **re-mesures datées** des phases antérieures sont **conservées telles quelles** : un relevé daté reste vrai. Le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). |
| **Qui** | **Architecte** (auteur du guide · arbitrage sur les corrections) · **Reccepteur** (relevé) |
| **Source** | `docs/DEPLOIEMENT_VERCEL.md` · `docs/RECETTE.md` § 4.22 · `docs/QUALITE.md` § 3.1 · `README.md` § 2 et § 8.1 — détail du relevé : `docs/RECETTE.md` § 4.22 |

### 3.17 L'amendement CDC `v2.34` — **consigné**, aucune réserve nouvelle

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Le **26/12/2026**, l'**architecte** applique l'amendement **CDC `v2.34`** (« Déploiement en ligne (Vercel) — le build génère le client Prisma ») : § 4.1 n° 8 est mis à jour pour citer le **script réel** du projet, la ligne d'historique `2.34` est ajoutée, l'en-tête et la métadonnée sont recalés et **2** renvois de version sont actualisés. L'agent `p6-recette` assure le **recalage documentaire** : **renvois de version « courante »**, **entrée datée**, **compteurs d'état courant**. **Aucun** code de production n'est modifié. |
| **Ce qui est établi par la machine** | `npm run quality:docs` → **0** anomalie — **20** documents Markdown analysés · **27** routes servies, **27** documentées · **25** routes citées · **895** commandes vérifiées · **865** clés i18n · **68** titres par guide, même ordre · **175** liens vérifiés ; `npm run quality:coverage` → **0** anomalie (**138** exigences · **133 ✅** · **5 ⚠️** · **0 ❌** · **205** fichiers de preuve cités et présents) · `npm run quality:todos` → **0** occurrence · `npm run db:verify` → **138/138**. La preuve `src/lib/__tests__/service-worker-guardrails.test.ts` est **verte** (**13/13** cas) : le cas « **n° 8** » vérifie désormais **l'intention** du garde-fou (`toContain("next build --webpack")` + interdiction de `turbo`) et le cas « **n° 8bis** » exige que la **génération du client Prisma précède la compilation**. |
| **Le fond de l'amendement** | ① le **build** porte désormais la **génération du client Prisma** : l'hébergeur **met `node_modules` en cache**, la génération automatique de `@prisma/client` n'est donc **pas** rejouée, et Prisma refuse de s'initialiser (« *Prisma has detected that this project was built on Vercel…* ») ; ② le script `build` du projet est `prisma generate && next build --webpack` — le drapeau `--webpack` **exigé** par le garde-fou § 4.1 n° 8 est **conservé**, la génération **précède** la compilation, et le Service Worker reste produit par le pipeline webpack (**Turbopack toujours interdit**) ; ③ le script `dev` est **inchangé** (`next dev --webpack`) ; ④ le dépôt porte un champ **`allowScripts`** dans `package.json` qui approuve explicitement les scripts d'installation des paquets concernés (`@parcel/watcher`, `@prisma/client`, `@prisma/engines`, `@swc/core`, `esbuild`, `prisma`) — les gestionnaires de paquets récents **n'exécutent plus** un script d'installation sans approbation explicite. |
| **Les renvois recalés** | Les documents qui désignaient le CDC **en vigueur** passent de `v2.33` à `v2.34` : `README.md` · `docs/COUVERTURE.md` · `docs/RECETTE.md` · le présent dossier (§ 1 et § 5.2) · `docs/QUALITE.md` (§ 6.2.1) · `docs/DURCISSEMENT.md` (§ 2) · `docs/GESTION_CAISSES.md` (§ 1.4) · `docs/PERFORMANCE.md` (métadonnée) · `docs/DEPLOIEMENT_VERCEL.md` (métadonnée et pied de page) · `docs/MIGRATION_CADRAGE.md` (§ 7.3) · `docs/MIGRATION_NEXT_16.md` (note de relecture et § 7). Les **mentions historiques** — l'amendement `v2.33` « gestion des caisses » du **25/12/2026**, le design system `v2.32` du **20/12/2026**, les relevés datés du **12/12/2026** — sont **conservées telles quelles** : un relevé daté reste vrai. |
| **Les corrections factuelles du guide** | `docs/DEPLOIEMENT_VERCEL.md` — **deux** points corrigés : ① **§ 1.1** — le bloc JSON citait `"build": "next build --webpack"`, alors que le dépôt porte `"build": "prisma generate && next build --webpack"` (le § 1.4 bis du **même** guide citait déjà le script réel) : le bloc est **recalé** sur le script livré ; ② **§ 1.1, « Piège n° 1 »** — le guide affirmait que Vercel utilise « **par défaut** » la commande `next build` sur un projet Next.js, alors que la documentation Vercel (« *Configuring a Build* », mise à jour du **15/12/2026**) énonce l'inverse : « *With Next.js, Vercel runs the `build` script in `package.json` if it exists and falls back to `next build` otherwise* » — le guide se **contredisait** avec son propre § 4 (« `npm run build` — valeur par défaut ») : la formulation est **corrigée**, le **piège réel** (script `build` manquant ou renommé, et surtout Build Command **écrasé** par `next build`) est **conservé**. Les **mentions** de la commande de build dans les dossiers de livraison sont **recalées** sur le script réel. |
| **Ce qui reste** | **rien** du côté documentaire : le guide est **factuellement cohérent** avec le dépôt — **17** migrations versionnées, **3** variables d'environnement, commande de build `npm run build` (`prisma generate && next build --webpack`), champ `allowScripts` présent — tous **contrôlés** dans le dépôt. Le **déploiement en ligne lui-même** reste **à rejouer par l'architecte** : la passe est **documentaire**, elle ne constitue **pas** la preuve du déploiement. Les **gestes humains** listés par le guide (§ 8.3) restent **entiers** : `AC-01`, `AC-13`, revue perceptive, **deux** caisses en parallèle, signature — **inchangés**. |
| **Traitement** | ✅ **CONSIGNÉ** — **documentation seule** : aucune des **138** exigences ni des **16** `AC` n'est modifiée (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **138** exigences : **133 ✅** / **5 ⚠️** / **0 ❌**) ; **0** compteur modifié (**138** exigences · **16** `AC`) ; Prisma **v2.15** inchangé ; **aucun** changement de schéma. Les **re-mesures datées** des phases antérieures sont **conservées telles quelles** : un relevé daté reste vrai. Le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). |
| **Qui** | **Architecte** (application de l'amendement `v2.34`) · **Reccepteur** (relevé) |
| **Source** | `CAHIER_DES_CHARGES.md` § 4.1 n° 8 et § 16 (historique `2.34`) · `package.json` (`scripts.build`, `allowScripts`) · `src/lib/__tests__/service-worker-guardrails.test.ts` · `docs/DEPLOIEMENT_VERCEL.md` · `docs/RECETTE.md` § 4.23 et § 5.10 — détail du relevé : `docs/RECETTE.md` § 4.23 |

### 3.18 L'amendement CDC `v2.35` — **consigné**, aucune réserve nouvelle

| Élément | Valeur |
| :--- | :--- |
| **Nature** | Le **26/12/2026**, l'**architecte** applique l'amendement **CDC `v2.35`** (« Seed d'amorçage allégé — ni tiers, ni comptes superflus ») : les paragraphes contractuels qui décrivaient le jeu de données retiré sont amendés (`§14.1` principes 4 et 7 · `§14.2` · `§14.6` · `§14.8` · `§14.9` · `§14.10`), ainsi que la checklist du point de validation `P1` (`§16`), l'en-tête et la ligne d'historique `2.35` ; **aucune** section n'est supprimée ni renumérotée, **aucun** renvoi interne n'est cassé, **0** exigence n'est créée, modifiée ou supprimée, **0** compteur n'est modifié (**138** exigences · **16** `AC`), **0** `AC` n'est touché. L'agent `p6-recette` assure le **recalage documentaire** : **renvois de version « courante »**, **entrée datée**, **compteurs d'état courant**. **Aucun** code de production n'est modifié. |
| **Ce qui est établi par la machine** | `npm run quality:docs` → **0** anomalie — **20** documents Markdown analysés · **27** routes servies, **27** documentées · **25** routes citées · **915** commandes vérifiées · **865** clés i18n · **68** titres par guide, même ordre · **175** liens vérifiés ; `npm run quality:coverage` → **0** anomalie (**138** exigences · **133 ✅** · **5 ⚠️** · **0 ❌** · **205** fichiers de preuve cités et présents) · `npm run quality:todos` → **0** occurrence · `npm run db:verify` → **101/101** · `npm test` → **1 593** verts / **0** échec (**256** ignorés, **1 849** tests) · `npm run db:seed` **idempotent** (2ᵉ exécution sans doublon). |
| **Le fond de l'amendement** | ① le **seed d'amorçage** n'amorce **aucun tiers** : **0** fournisseur, **0** client, **0** dette client, **0** dette fournisseur — les **données financières fictives** sont retirées d'une base destinée à la production ; les produits restent **sans fournisseur** (`Product.supplierId` nul par construction) ; le catalogue, les lots, les dépenses, la caisse et la matrice de permissions sont **inchangés** (**20** produits · **5** catégories · **7** lots · **3** dépenses · **21** permissions · **1** caisse) ; ② les **comptes amorcés** sont réduits à **un par rôle** : **3** utilisateurs au lieu de **4** — `Admin Kwamé` (ADMIN) · `Marie Fotso` (MANAGER) · `Jean Bikoi` (CASHIER) ; le **4ᵉ** compte (un second `CASHIER`, de langue **EN** — `awa@kwame.cm`) est **retiré** : il n'est **plus amorcé** — la **bascule FR/EN** reste vérifiable par le **sélecteur de langue permanent** de l'interface (`CTX-07`, `I18N-01`), qui ne dépend d'aucun compte de démonstration ; ③ le contrôle `db:verify` passe de **138** à **101** contrôles : les contrôles **de données** deviennent des contrôles **d'invariant structurel** — **aucun** invariant métier n'est perdu ; ④ le second caissier de la preuve de bascule (`FCT-103`) devient une **fixture** créée et supprimée par le test lui-même (`src/lib/__tests__/auth-session.test.ts`) : la base reste conforme au seed après la preuve. |
| **Les renvois recalés** | Les documents qui désignaient le CDC **en vigueur** passent de `v2.34` à `v2.35` : `docs/COUVERTURE.md` · `docs/RECETTE.md` · le présent dossier (§ 1 et § 5.2) · `docs/QUALITE.md` · `docs/DURCISSEMENT.md` (§ 2) · `docs/GESTION_CAISSES.md` (§ 1.4) · `docs/PERFORMANCE.md` (métadonnée) · `docs/MIGRATION_CADRAGE.md` (§ 7.3) · `docs/MIGRATION_NEXT_16.md` (note de relecture et § 7). Les **mentions historiques** — l'amendement `v2.34` du **26/12/2026**, l'amendement `v2.33` « gestion des caisses » du **25/12/2026**, le design system `v2.32` du **20/12/2026**, les relevés datés du **12/12/2026** — sont **conservées telles quelles** : un relevé daté reste vrai. `README.md` et `docs/DEPLOIEMENT_VERCEL.md`, déjà recalés par l'architecte, sont **inchangés**. |
| **Les compteurs recalés** | `db:verify` : **138/138 → 101/101** ; suite de tests : **1 592 → 1 593** verts, **1 847 → 1 849** tests, **255 → 256** ignorés ; garde-fou `quality:docs` : **commandes** de **895 → 915** (**+20** : les renvois de la présente passe), recalées sur la valeur **mesurée** du jour. Les **re-mesures datées** antérieures sont **conservées telles quelles**. |
| **Ce qui reste** | **rien** du côté documentaire : les dossiers de livraison décrivent l'état **réel** du dépôt. Deux **mentions** devenues fausses relevées dans `docs/DEPLOIEMENT_VERCEL.md` (dépôt de l'architecte, **non modifiées** par moi) sont **remises à l'architecte** : § 8.1 et la checklist annoncent encore « **138** » en sortie attendue de `db:verify`, et § 7.2 cite encore des « clients, dettes » que le seed n'amorce **plus**. Les **gestes humains** restent **entiers** : `AC-01` (chronométrage d'une vente complète sur poste réel), `AC-13` (installation PWA et lancement hors-ligne sur Android réel), revue perceptive, **deux** caisses en parallèle, signature — **inchangés**. |
| **Traitement** | ✅ **CONSIGNÉ** — **documentation seule** : aucune des **138** exigences ni des **16** `AC` n'est modifiée (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **138** exigences : **133 ✅** / **5 ⚠️** / **0 ❌**) ; **0** compteur modifié (**138** exigences · **16** `AC`) ; Prisma **v2.15** inchangé ; **aucun** changement de schéma. Les **re-mesures datées** des phases antérieures sont **conservées telles quelles** : un relevé daté reste vrai. Le **bloc de signature § 7** reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune signature). |
| **Qui** | **Architecte** (application de l'amendement `v2.35`) · **Reccepteur** (relevé) |
| **Source** | `CAHIER_DES_CHARGES.md` § 14.1 · § 14.2 · § 14.6 · § 14.8 · § 14.9 · § 14.10 · § 16 (historique `2.35`) · `prisma/seed.ts` · `scripts/verify-db.ts` · `src/lib/__tests__/auth-session.test.ts` · `docs/RECETTE.md` § 4.24 et § 5.11 — détail du relevé : `docs/RECETTE.md` § 4.24 |

---

## 4. Couverture des exigences

> **Renvoi — sans recopier la matrice.**

| Élément | Valeur | Source |
| :--- | :--- | :--- |
| **Univers des exigences** | **138** identifiants extraits du CDC | `docs/COUVERTURE.md` § 1 · `npm run quality:coverage` |
| **Exigences couvertes** | **138 / 138** — **aucun angle mort** | `docs/COUVERTURE.md` § 4 |
| **Répartition** | ✅ **133** · ⚠️ **5** · ❌ **0** | `docs/COUVERTURE.md` § 4 |
| **Répartition par phase** | P1 **32** · P2 **19** · P3 **50** · P4 **22** · P5 **10** · P13 **5** | `docs/COUVERTURE.md` § 4 |
| **Preuves citées** | **204** fichiers de preuve vérifiés comme existants | `npm run quality:coverage` |
| **Anomalies de couverture** | **0** | `npm run quality:coverage` |

Les **5** exigences en réserve sont nommées et actionnées en § 3.2.
>
> **Re-mesure phase 13 — clôture (2026-12-25)** — sous-lot `P13.7` (agent
> `p6-recette`, *preuve HTTP, guides et clôture*) : la **preuve HTTP** de la
> phase 13 est livrée (`src/lib/__tests__/p137-register-http-proof.test.ts` —
> **6/6** cas verts sur l'application servie) et l'état du seed est **restauré**
> (`npm run db:verify` → **138/138** avant **et** après). `npm run
> quality:coverage` → **0** anomalie : « CDC (§16.9) : **138** exigences » ·
> « §16.9 détail : **138** exigences énumérées par phase » · « docs/COUVERTURE.md
> : **138** lignes, **138** exigences distinctes » · « Statuts : ✅ **133** ·
> ⚠️ **5** · ❌ **0** » · « Fichiers de preuve : **205** cités, **205** présents,
> **0** introuvables » (**204 → 205** : la nouvelle preuve est citée dans les
> **5** lignes de la phase `P13`). `npm run quality:all` → **exit 0** sur les
> **huit** garde-fous ; `npm run quality:docs` → **0** anomalie (**68** titres
> de guides dans le même ordre — parité FR/EN préservée) ; `npm test` →
> **1 592** verts / **0** échec. **Aucun** verdict de critère ni d'exigence
> n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) ; le **bloc de
> signature § 7** reste **INTACT**. La **campagne** de **47** itérations reste
> à rejouer **par l'architecte** (§ 3.15).
>
> **Re-mesure phase 13 (2026-12-25)** — sous-lot `P13.6` (agent `p6-recette`,
> *couverture, garde-fou et compteurs*) : l'amendement **CDC `v2.33`** (« gestion
> des caisses — postes de travail ») est **appliqué et ratifié** — le compteur
> global passe de **133** à **138** exigences (famille `FCT` **68 → 73**).
> `npm run quality:coverage` → **0** anomalie : « CDC (§16.9) : **138**
> exigences » · « §16.9 détail : **138** exigences énumérées par phase » ·
> « docs/COUVERTURE.md : **138** lignes, **138** exigences distinctes » ·
> « Statuts : ✅ **133** · ⚠️ **5** · ❌ **0** » · « Fichiers de preuve : **204**
> cités, **204** présents, **0** introuvables ». Le garde-fou a été **durci** :
> la reconnaissance de la phase dans le détail du § 16.9 passe de `P\d` à
> **`P\d{1,2}`** — **une phase peut porter deux chiffres** (`P13`), qui était
> **invisible** pour le garde-fou (avant : « §16.9 détail : **133** » et
> anomalie « *5 exigences du CDC ne sont pas énumérées dans le détail du
> §16.9* » ; après : **138**, anomalie **disparue**). Les **5** exigences
> `FCT-206`…`FCT-210` sont **routées** (`docs/COUVERTURE.md` § 18, phase `P13`,
> `✅`, réserve `—`). `npm run db:verify` → **138/138** ; `npm run quality:all`
> → **exit 0** sur les **huit** garde-fous ; `npm run quality:docs` → **0**
> anomalie (**834** commandes vérifiées) ; `npm test` → **1 592** verts / **0**
> échec. **Aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` :
> **14 ✅** / **2 ⚠️** / **0 ❌**) ; le **bloc de signature § 7** reste
> **INTACT**.

> **Re-mesure phase 11 (2026-12-21)** — `npm run quality:coverage` : **133**
> exigences, **128 ✅** · **5 ⚠️** · **0 ❌**, **195** fichiers de preuve cités
> et présents, **0** introuvable, **0** anomalie. Le **+2** par rapport au
> relevé du **2026-12-20** (**193**) est le fait que les **2** preuves de la
> phase 11 (`src/lib/__tests__/p11-parity-domain.test.ts` ·
> `src/lib/__tests__/p11-parity-guard.test.ts`) sont désormais **citées** dans
> les colonnes « Preuve » des exigences `FCT-302`, `FCT-902`, `FCT-903`,
> `FCT-904` et `NFR-07` (§ 17 de `docs/COUVERTURE.md`). **Aucun statut
> d'exigence n'est modifié** : la répartition reste **128 ✅ / 5 ⚠️ / 0 ❌** ;
> les **2** réserves de terrain (`AC-01`, `AC-13`) **restent entières**.
>
> **Re-mesure `P10.5` (2026-12-20)** — `npm run quality:coverage` : **133**
> exigences, **128 ✅** · **5 ⚠️** · **0 ❌**, **193** fichiers de preuve cités
> et présents, **0** introuvable, **0** anomalie. Le **+1** par rapport au
> relevé du **2026-12-12** (**192**) est la preuve
> `src/lib/__tests__/design-system-contrast.test.ts`, désormais **citée** dans
> les colonnes « Preuve » des exigences `UI-01`, `NFR-07` et `UI-09`
> (§ 17 de `docs/COUVERTURE.md`). **Aucun statut d'exigence n'est
> modifié** : la répartition reste **128 ✅ / 5 ⚠️ / 0 ❌** ; les **2**
> réserves de terrain (`AC-01`, `AC-13`) **restent entières**.

> **Re-mesure `P8.4` (2026-12-12)** — `npm run quality:coverage` : **133**
> exigences, **128 ✅** · **5 ⚠️** · **0 ❌**, **192** fichiers de preuve cités
> et présents, **0** introuvable, **0** anomalie. Les **2** fichiers ajoutés par
> rapport au relevé du **2026-12-11** (**190**) sont ceux cités dans les
> cellules « Preuve » des exigences `SEC-01`, `FCT-503` et `RG-002` (§ 16 de
> `docs/COUVERTURE.md` : `src/lib/__tests__/p84-pack-breakdown-proof.test.ts`
> et `src/server/stock/pack-breakdown-audit.ts`). **Aucun statut d'exigence
> n'est modifié** : la répartition reste **128 ✅ / 5 ⚠️ / 0 ❌** ; les **2**
> réserves de terrain (`AC-01`, `AC-13`) **restent entières**.
>
> **Re-mesure `P8.3` (2026-12-11)** — `npm run quality:coverage` : **133**
> exigences, **128 ✅** · **5 ⚠️** · **0 ❌**, **190** fichiers de preuve cités
> et présents, **0** introuvable, **0** anomalie. Les **3** fichiers ajoutés
> par rapport au relevé du **2026-12-03** (**187**) sont ceux ajoutés aux
> cellules « Preuve » des exigences `SEC-01`, `SEC-04` et `NFR-05`
> (§ 15 de `docs/COUVERTURE.md` : `scripts/audit-action-manifest.ts`,
> `tests/p83-action-manifest-http.test.ts`, `docs/MANIFESTE_ACTIONS.md`).
> **Aucun statut d'exigence n'est modifié** : la répartition reste
> **128 ✅ / 5 ⚠️ / 0 ❌**.

---

## 5. Qualité, sécurité, performance, accessibilité

> **Renvois chiffrés aux quatre dossiers — ils ne sont pas recopiés ici.**

### 5.1 Qualité — `docs/QUALITE.md`

> **Re-mesure du 2026-12-27 (amendement CDC `v2.35`)** — recalage documentaire (agent `p6-recette`) : l'amendement **CDC `v2.35`** (« Seed d'amorçage allégé — ni tiers, ni comptes superflus », **appliqué et ratifié le 26/12/2026** par l'architecte) est **consigné** — **documentation seule** : **0** exigence créée, supprimée ou modifiée, **0** compteur modifié (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé, **aucune** section renumérotée ; le **seed d'amorçage** n'amorce **aucun tiers** et se limite à **3** comptes (un par rôle) ; le compteur `db:verify` passe de **138** à **101** contrôles ; les **renvois de version « courante »** sont recalés de `v2.34` à `v2.35` et les **mentions historiques** sont **conservées telles quelles** ; `npm run quality:docs` → **0** anomalie — **20** documents Markdown analysés (**inchangés**), **27** routes servies / **27** documentées, **25** routes citées (**inchangés**), **915** commandes vérifiées (recalées sur la valeur **mesurée** du jour), **865** clés i18n (**inchangées**), **68** titres de guide dans le même ordre (**inchangés** — la parité stricte `D4` est préservée), **175** liens vérifiés (**inchangés**) ; `npm run quality:coverage` → **0** anomalie (**138** exigences · **133 ✅ / 5 ⚠️ / 0 ❌** · **205** fichiers de preuve cités et présents) ; `npm run quality:todos` → **0** occurrence ; `npm run db:verify` → **101/101** ; `npm test` → **1 593** verts / **0** échec ; `npm run db:seed` → **idempotent** (2ᵉ exécution sans doublon) ; **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) ; le **bloc de signature § 7** reste **INTACT**. Les **re-mesures datées** des phases antérieures sont **conservées telles quelles** : un relevé daté reste vrai.

> **Re-mesure du 2026-12-26 (amendement CDC `v2.34`)** — recalage documentaire (agent `p6-recette`) : l'amendement **CDC `v2.34`** (« Déploiement en ligne (Vercel) — le build génère le client Prisma », **appliqué et ratifié le 26/12/2026** par l'architecte) est **consigné** — **documentation seule** : **0** exigence créée, supprimée ou modifiée, **0** compteur modifié (**138** exigences · **16** `AC`), Prisma **v2.15** inchangé, garde-fou § 4.1 n° 8 **intégralement satisfait** (drapeau `--webpack` porté explicitement, Turbopack toujours interdit) ; les **renvois de version « courante »** sont recalés de `v2.33` à `v2.34` et les **mentions historiques** sont **conservées telles quelles** ; le guide `docs/DEPLOIEMENT_VERCEL.md` porte **deux** corrections factuelles ; `npm run quality:docs` → **0** anomalie — **20** documents Markdown analysés (**inchangés**), **27** routes servies / **27** documentées, **25** routes citées (**inchangés**), **895** commandes vérifiées (de **878** à **895** : **+17**, les renvois de la présente passe), **865** clés i18n (**inchangées**), **68** titres de guide dans le même ordre (**inchangés** — la parité stricte `D4` est préservée), **175** liens vérifiés (**inchangés**) ; `npm run quality:coverage` → **0** anomalie (**138** exigences · **133 ✅ / 5 ⚠️ / 0 ❌** · **205** fichiers de preuve cités et présents) ; `npm run quality:todos` → **0** occurrence ; `npm run db:verify` → **138/138** ; la preuve `src/lib/__tests__/service-worker-guardrails.test.ts` est **verte** (**13/13** cas) : le cas « **n° 8** » vérifie désormais **l'intention** du garde-fou et le cas « **n° 8bis** » exige que la **génération du client Prisma précède la compilation** ; **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) ; le **bloc de signature § 7** reste **INTACT**. Les **re-mesures datées** des phases antérieures sont **conservées telles quelles** : un relevé daté reste vrai.

> **Re-mesure du 2026-12-26** — recalage documentaire (agent `p6-recette`) : le
> guide de déploiement Vercel `docs/DEPLOIEMENT_VERCEL.md` est ajouté au dépôt
> (auteur : l'**architecte**) ; `npm run quality:docs` → **0** anomalie —
> **20** documents Markdown analysés (le compteur passe de **19** à **20** : le
> guide est le **20ᵉ** document), **27** routes servies / **27** documentées,
> **25** routes citées, **878** commandes vérifiées (de **859** à **878** :
> **+11** citées par le guide lui-même, **+8** par les renvois de ce recalage),
> **865** clés i18n (**inchangées**), **68** titres de guide dans le même ordre
> (**inchangés** — la parité stricte `D4` est préservée), **175** liens vérifiés
> (de **169** à **175** : **3** liens externes du guide, le renvoi
> `README → docs/DEPLOIEMENT_VERCEL.md` et les **2** renvois d'index ajoutés par
> ce recalage) ; le lien `README → docs/DEPLOIEMENT_VERCEL.md` est **résolu**
> (`D6`) ; les **sept** autres garde-fous sont restés à **0** anomalie
> (`quality:coverage` — **138** exigences · `quality:todos` — **0** occurrence ·
> `quality:security` · `quality:a11y` · `quality:code` · `quality:deadcode` ·
> `quality:actions`) ; `db:verify` → **138/138** ; **aucun** verdict de critère
> ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌**) ; le
> **bloc de signature § 7** reste **INTACT**. Les **re-mesures datées** des
> phases antérieures sont **conservées telles quelles** : un relevé daté reste
> vrai.

> **Re-mesure du 2026-12-25** — passe *couverture, garde-fou et compteurs* (`P13.6`, agent `p6-recette`, **documentaire**) : `npm run quality:coverage` → **0** anomalie — « CDC (§16.9) : **138** exigences » · « §16.9 détail : **138** exigences énumérées par phase » · « docs/COUVERTURE.md : **138** lignes, **138** exigences distinctes » · « Statuts : ✅ **133** · ⚠️ **5** · ❌ **0** » · « Fichiers de preuve : **204** cités, **204** présents, **0** introuvables » ; le garde-fou est **durci** (reconnaissance de phase `P\d` → **`P\d{1,2}`** : **une phase peut porter deux chiffres**, `P13`) — *avant* : « §16.9 détail : **133** » + anomalie « *5 exigences non énumérées dans le détail du §16.9* » ; *après* : **138**, anomalie **disparue** ; `npm run quality:all` → **exit 0** sur les **huit** garde-fous ; `npm run quality:docs` → **0** anomalie (**790** commandes vérifiées) ; `npm run db:verify` → **138/138** ; `npm test` → **1 592** verts / **0** échec ; **aucun** verdict de critère ni d'exigence n'est modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **138** exigences : **133 ✅** / **5 ⚠️** / **0 ❌**) ; le **bloc de signature § 7** reste **INTACT**.
>
> **Re-mesure du 2026-12-25** — passe *console de consolidation* (`P13.5`,
> agent `p6-recette`, **documentaire**) : `npm run quality:docs` → **0** anomalie
> (**19** documents analysés, **27** routes servies / **27** documentées, **25**
> routes citées, **783** commandes, **845** clés i18n, **67** titres de guide dans
> le même ordre, **168** liens) ; `npm run quality:all` → **exit 0**, **0**
> anomalie sur les **huit** garde-fous ; `npm test` → **1 592** verts / **249**
> ignorés / **1 841** tests / **0** échec / **109** fichiers passés + **39**
> ignorés ; `npx tsc --noEmit` → **0** erreur ; `npm run lint` → **0** erreur /
> **0** avertissement ; `npm run db:verify` → **138/138** ;
> `npm run quality:a11y` → **0** anomalie (**334** cibles relevées, **327**
> conformes, **7** exemptées, **0** réserve de largeur, **48/48** couples ≥ AA —
> **24** par thème — **9** régions compactes, **0** cible tactile en densité
> compacte — **modale de ligne : 12** cibles, **12** conformes, **0** exemptée,
> **0** anomalie — écran **`/admin/registers` : 11** cibles, **0** anomalie) ;
> `npm run quality:coverage` → **133** exigences (**128 ✅ / 5 ⚠️ / 0 ❌**),
> **198** fichiers de preuve cités, **198** présents, **0** introuvable ;
> `npm run quality:deadcode` → **612** modules, **2 054** exports, **525** sans
> consommateur, **127** superflus, **398** types par convention, **code mort :
> 0** ; `npm run quality:code` → **657** fichiers parcourus, **621** fichiers de
> code, **7** contrôles ; `npm run quality:security` → **446** modules, **63**
> Server Actions (**42** en écriture · **21** en lecture), **55** sites
> d'écriture d'audit, **50** actions d'audit distinctes, inventaire **45**
> lignes, **5** opérations append-only interdites contrôlées ;
> `npm run quality:actions` → **597** modules analysés, **35** fichiers clients
> (**37** couples), **23** modules `"use server"` atteints, **59** actions
> exposées, **0** sans re-vérification ; `npm run quality:todos` → **0**
> occurrence ; `npx prisma validate` → **valide** ; `npm run build` → **exit 0**
> (**27** entrées de route App Router, dont `/admin/registers`) ;
> `npx vitest run src/lib/__tests__/p135-register-consolidation.test.ts` →
> **8/8** verts (preuve de la consolidation par caisse) ; la **campagne** de
> preuve (`scripts/replay-proofs.sh`, **46** itérations) **n'a pas été rejouée**
> par ce sous-lot **documentaire** : elle est rejouée par l'architecte avant le
> sign-off (§ 3.14).
>
> **Ce qui a bougé, et pourquoi.** Les **compteurs de volume** des garde-fous
> suivent les **fichiers livrés par la phase 13** (console de consolidation et
> preuve associée) : `quality:security` **444 → 446** modules,
> `quality:actions` **594 → 597** modules, `quality:code` **654 → 657**
> fichiers parcourus (**618 → 621** fichiers de code), `quality:deadcode` → **609 → 612** modules (**2 048 → 2 054** exports). Les **compteurs de
> documentation** suivent le **recalage** du guide admin : `quality:docs`
> passe de **748** à **783** commandes citées (**+35**), de **816** à **845**
> clés i18n (**+29** — le § 12 du guide cite désormais les clés réelles
> `registers.state.*` et les quatre informations de la consolidation) et de
> **167** à **168** liens (**+1** — l'ancre du nouveau § 12.2). Le compteur de
> **tests** passe de **1 578** à **1 592** verts, et l'**échec** consigné en
> `P13.3` (`AN-P13.3-1`) **ne se reproduit plus** : **0** échec. La réserve
> **`AN-P13.3-1`** est **clôturée** le **2026-12-25** (`docs/RECETTE.md`
> § 6) : **cause** — les **compteurs globaux** de la preuve
> `src/lib/__tests__/p12-line-popover.test.ts` (cas **(q)**, dépôt `p1-socle`)
> étaient **figés** (« 292 », « 288 ») et sont devenus faux après l'extension
> **voulue** du périmètre de `quality:a11y` — l'écran `/admin/registers` est
> désormais **réellement mesuré** (**292 → 334** cibles relevées, **288 → 327**
> conformes) : ce n'est **pas** une régression du produit ; **correction** —
> les **compteurs figés** sont **remplacés par des bornes inférieures**
> (relevés **≥ 292**, conformes **≥ 288**), l'**assertion spécifique** à la
> modale de ligne est **conservée** (le **critère de discrimination** de la
> preuve est **intact**) ; **preuve** — `npm test` → **1 592** verts /
> **0** échec ; garde-fou `quality:a11y` → **334** cibles relevées /
> **327** conformes ; le compteur de citations de commandes du garde-fou
> `quality:docs` passe de **783** à **789** (**+6** — les citations de la
> commande de test ajoutées par la présente clôture) — **0** anomalie.
>
> **Le seuil de l'i18n n'a pas bougé** : la **parité** stricte est vérifiée
> (**2 205 clés FR = 2 205 clés EN**) ; le **doublon** du bloc `statuses` (namespace
> `registers`) a été purgé au profit du bloc `state` (`registers.state.open` ·
> `registers.state.closed` · `registers.state.disabled`).
>
> **Aucun verdict** de critère ni d'exigence n'est modifié : les **16** `AC`
> restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ /
> 0 ❌** ; les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent
> entières**, la **réserve de validation perceptive** de la phase 10 **reste
> entière** (§ 3.6), la **réserve de rendu et de clavier** de la modale centrée
> (`AN-P12.4-1`) **reste consignée** (§ 3.12) et la **livraison de la console
> de consolidation** est **consignée** (§ 3.14) ; le **bloc de signature § 7**
> reste **intact**.
>
> **Re-mesure du 2026-12-22** — passe *modale de ligne* (`P12.2`, agent
> `p6-recette`) : `npm run quality:docs` → **0** anomalie (**18** documents
> analysés, **640** commandes, **788** clés i18n, **67** titres de guide dans
> le même ordre, **165** liens) ; `npm run quality:all` → **exit 0**, **0**
> anomalie sur les **huit** garde-fous ; `npm test` → **1 561** verts /
> **248** ignorés / **1 809** tests / **0** échec / **107** fichiers passés
> + **39** ignorés ; `npx tsc --noEmit` → **0** erreur ; `npm run lint` →
> **0** erreur / **0** avertissement ; `npm run db:verify` → **137/137** ;
> `npm run quality:a11y` → **0** anomalie (**292** cibles relevées,
> **288** conformes, **4** exemptées, **0** réserve de largeur, **48/48**
> couples ≥ AA — **24** par thème — **9** régions compactes, **0** cible
> tactile en densité compacte — **modale de ligne : 12** cibles, **12**
> conformes, **0** exemptée, **0** anomalie — composition **9** `Button` ·
> **2** `Input` · **1** `textarea`) ; `npm run quality:coverage` → **133**
> exigences (**128 ✅ / 5 ⚠️ / 0 ❌**), **197** fichiers de preuve cités,
> **197** présents, **0** introuvable ; `npm run quality:deadcode` → **603**
> modules, **2 028** exports, **code mort : 0** ; `npm run quality:code` →
> **646** fichiers parcourus, **612** fichiers de code, **7** contrôles ;
> `npm run quality:security` → **439** modules, **59** Server Actions,
> **51** sites d'audit, **46** actions d'audit, inventaire **41** lignes,
> **5** opérations append-only interdites contrôlées ; `npm run
> quality:actions` → **588** modules analysés, **55** actions exposées, **0**
> sans re-vérification ; `npm run quality:todos` → **0** occurrence ;
> `npm run build` → **exit 0** (**25** entrées de route, `public/sw.js`
> **43 780 o**) ; campagne de preuve → **46 / 46** verte (**7 min 07 s**,
> **264** tests), `db:verify` **137/137** après **chacune**.
>
> **Ce qui a bougé, et pourquoi.** **Trois** compteurs, tous **expliqués** :
>
> | Compteur | Avant | Après | Δ | Cause |
> |:---|---:|---:|:---:|:---|
> | Couples de contraste mesurés | **40** (**20** par thème) | **48** (**24** par thème) | **+8** | les **4** surfaces **réelles** de la modale de ligne (`surface-raised` · `muted-foreground` · `destructive-text` · `warning-subtle`), mesurées dans les **deux** thèmes |
> | Tests verts | **1 535** | **1 561** | **+26** | les **20** cas de `p12-line-popover.test.ts` (dont **3** de garde-fou) et les **6** cas de `p1-cart-line-discount-cap.test.ts` |
> | Fichiers de preuve cités | **195** | **197** | **+2** | les **2** nouveaux fichiers de preuve sont **cités** dans la matrice (`docs/COUVERTURE.md`) |
>
> **Le garde-fou d'accessibilité est étendu, jamais relâché.** La **modale de
> ligne** — rendue dans un **portail**, hors du gabarit de l'écran — est
> désormais **relevée par écran** (ses **12** cibles étaient mesurées mais
> **invisibles** dans la sortie) et un **contrôle dédié** s'ajoute (relevé ·
> planchers de composition · **0** cible exemptée · **0** anomalie · **0**
> cible nue · focus **non annulé** · clavier `+` / `−` · annonce). Les
> seuils (**48 px**, AA, focus visible) sont **inchangés**, les **20** paires
> historiques sont **conservées à l'identique**, et **deux** contrôles
> **s'ajoutent**. Les **5** mutations contrôlées de la passe ont produit
> **5** échecs (dents prouvées) et ont été **restaurées** (empreintes
> `md5sum` identiques) — `docs/RECETTE.md` § 4.16.3.
>
> **Aucun verdict** de critère ni d'exigence n'est modifié : les **16** `AC`
> restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ /
> 0 ❌** ; les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent
> entières**, la **réserve de validation perceptive** de la phase 10 **reste
> entière** (§ 3.6), l'écart `AN-P10.4-1` est **corrigé** (§ 3.7), l'écart
> `AN-P10.6-2` est **consigné** (§ 3.8), le **risque résiduel d'idempotence**
> de la phase 11 est **consigné** (§ 3.9) et l'écart `AN-P11.2` est **levé**
> (§ 3.10) ; la **réserve de rendu** de la phase 12 est **consignée**
> (§ 3.11) ; le **bloc de signature § 7** reste **intact**.

> **Re-mesure du 2026-12-23** — passe *modale de ligne centrée* (`P12.4`,
> agent `p6-recette`) : `npm run quality:docs` → **0** anomalie (**18**
> documents analysés, **688** commandes, **788** clés i18n, **67** titres de
> guide dans le même ordre — **parité FR/EN** — **165** liens) ;
> `npm run quality:all` → **exit 0**, **0** anomalie sur les **huit**
> garde-fous ; `npm test` → **1 564** verts / **248** ignorés / **1 812**
> tests / **0** échec / **107** fichiers passés + **39** ignorés ;
> `npx tsc --noEmit` → **0** erreur ; `npm run lint` → **0** erreur /
> **0** avertissement ; `npm run db:verify` → **137/137** ;
> `npm run quality:a11y` → **0** anomalie (**292** cibles relevées,
> **288** conformes, **4** exemptées, **0** réserve de largeur, **48/48**
> couples ≥ AA — **24** par thème — **9** régions compactes, **0** cible
> tactile en densité compacte — **modale de ligne : 12** cibles, **12**
> conformes, **0** exemptée, **0** anomalie) ; `npm run quality:coverage` →
> **133** exigences (**128 ✅ / 5 ⚠️ / 0 ❌**), **198** fichiers de preuve
> cités, **198** présents, **0** introuvable ; `npm run quality:deadcode` →
> **603** modules, **2 021** exports, **520** sans consommateur, **126**
> superflus, **394** types par convention, **code mort : 0** ;
> `npm run quality:code` → **646** fichiers parcourus, **612** fichiers de
> code, **7** contrôles ; `npm run quality:security` → **439** modules,
> **59** Server Actions, **51** sites d'audit, **46** actions d'audit,
> inventaire **41** lignes, **5** opérations append-only interdites
> contrôlées ; `npm run quality:actions` → **588** modules analysés,
> **55** actions exposées, **0** sans re-vérification ;
> `npm run quality:todos` → **0** occurrence ; `npx prisma validate` →
> **valide** ; `npm run build` → **exit 0** (**25** entrées de route,
> `public/sw.js` **43 780 o**) ; campagne de preuve → **46 / 46** verte
> (**8 min 39 s**, **296** tests), `db:verify` **137/137** après **chacune**.
>
> **Ce qui a bougé, et pourquoi.** **Trois** compteurs, tous **expliqués** :
>
> | Compteur | Avant (2026-12-22) | Après (2026-12-23) | Δ | Cause |
> |:---|---:|---:|:---:|:---|
> | Fichiers de preuve cités | **197** | **198** | **+1** | le **faux vert** de la modalité est éliminé : la preuve `src/lib/__tests__/p12-line-popover.test.ts` (**23** cas) est citée dans les cellules « Preuve » de `FCT-305`, `FCT-304`, `RG-014`, `RG-009`, `SEC-02`, `UI-07`, `UI-09` et `NFR-07` (`docs/COUVERTURE.md`) |
> | Tests verts | **1 561** | **1 564** | **+3** | le cas (i) (**renversement**) est **supprimé** (sans objet : il n'y a plus d'ancrage) et **4** cas **modaux** s'ajoutent ((t), (u), (v), (w)) — net **+3** |
> | Commandes vérifiées (`quality:docs`) | **640** | **688** | **+48** | les renvois de la passe `P12.4` (recette, accessibilité, couverture, qualité, sign-off) |
>
> **Le garde-fou d'accessibilité est durci, jamais relâché.** L'exigence de
> modalité exige désormais l'**attribut réel** `aria-modal="true"` **dans la
> balise** qui porte `role="dialog"` — et non plus une mention de
> commentaire, qui suffisait à faire **faux vert**. La discrimination est
> **prouvée** : l'attribut muté en `aria-modal="false"` fait sortir
> `npm run quality:a11y` en **1** (`[modale de ligne — exigence absente] …
> dialogue modal (« aria-modal="true" ») a disparu de la balise du
> dialogue`) ; le composant a été **restauré à l'octet près** (`md5sum`
> `8ed621aaeec60ec7c6fa740fcf1ed493`, `git diff` identique). Les seuils
> (**48 px**, AA, focus visible, **133** exigences, **16** `AC`) sont
> **inchangés**.
>
> **Aucun verdict** de critère ni d'exigence n'est modifié : les **16** `AC`
> restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ /
> 0 ❌** ; les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent
> entières**, la **réserve de validation perceptive** de la phase 10 **reste
> entière** (§ 3.6), et la **réserve de rendu et de clavier** de la modale
> **centrée** (`AN-P12.4-1`) est **consignée** (§ 3.12) — **ni simulée ni
> levée** ; le **bloc de signature § 7** reste **intact**.

> **Re-mesure du 2026-12-21** — passe *parité hors-ligne / en ligne*
> (`P11.4`, agent `p6-recette`) : `npm run quality:docs` → **0** anomalie
> (**18** documents analysés, **591** commandes, **165** liens) ;
> `npm run quality:all` → **exit 0**, **0** anomalie sur les **huit**
> garde-fous ; `npm test` → **1 535** verts / **248** ignorés / **1 783**
> tests / **0** échec / **105** fichiers passés + **39** ignorés ;
> `npx tsc --noEmit` → **0** erreur ; `npm run lint` → **0** erreur /
> **0** avertissement ; `npm run db:verify` → **137/137** ;
> `npm run quality:a11y` → **0** anomalie (**292** cibles relevées,
> **288** conformes, **4** exemptées, **0** réserve de largeur, **40/40**
> couples ≥ AA — **20** par thème — **9** régions compactes, **0** cible
> tactile en densité compacte) ; `npm run quality:coverage` → **133**
> exigences (**128 ✅ / 5 ⚠️ / 0 ❌**), **195** fichiers de preuve cités,
> **195** présents, **0** introuvable ; `npm run quality:deadcode` → **600**
> modules, **2 011** exports, **code mort : 0** ; `npm run quality:code` →
> **643** fichiers parcourus, **609** fichiers de code, **7** contrôles ;
> `npm run quality:security` → **438** modules, **59** Server Actions,
> **51** sites d'audit, **46** actions d'audit, inventaire **41** lignes ;
> `npm run quality:actions` → **585** modules analysés, **55** actions
> exposées, **0** sans re-vérification ; `npm run build` → **exit 0**
> (**25** entrées de route, `public/sw.js` **43 780 o**) ; campagne de preuve
> → **46 / 46** verte (**14 min 15 s**, **296** tests), `db:verify` **137/137**
> après **chacune**.
>
> **Ce qui a bougé, et pourquoi.** **Quatre** compteurs, tous **expliqués** :
>
> | Compteur | Avant | Après | Δ | Cause |
> |:---|---:|---:|:---:|:---|
> | Cibles d'accessibilité relevées | **282** | **292** | **+10** | la couche hors-ligne (`src/components/offline/**`) entre dans le périmètre de `quality:a11y` — les **10** cibles sont **conformes** |
> | Tests verts | **1 476** | **1 535** | **+59** | les **59** cas de la passe finale (`p11-parity-domain.test.ts` · `p11-parity-guard.test.ts`) |
> | Fichiers de preuve cités | **193** | **195** | **+2** | les **2** nouveaux fichiers de preuve sont **cités** dans la matrice (`docs/COUVERTURE.md`) |
> | Modules audités (sécurité · code mort · actions) | **427** · **587** · **572** | **438** · **600** · **585** | **+11** · **+13** · **+13** | les **nouveaux** fichiers livrés par `p5-offline` et `p3-caisse` (couche hors-ligne, écrans de gestion, chemin de vente) |
>
> **Les seuils n'ont pas bougé** : le garde-fou d'accessibilité est **étendu**,
> jamais relâché — **2** contrôles **s'ajoutent** (couverture par dépôt ·
> focus visible global), **0** anomalie, et les **3** mutations de la passe
> ont produit **3** échecs (dents prouvées).
>
> **Aucun verdict** de critère ni d'exigence n'est modifié : les **16** `AC`
> restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ /
> 0 ❌** ; les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent
> entières**, la **réserve de validation perceptive** de la phase 10 **reste
> entière** (§ 3.6), l'écart `AN-P10.4-1` est **corrigé** (§ 3.7), l'écart
> `AN-P10.6-2` est **consigné** (§ 3.8), le **risque résiduel d'idempotence**
> de la phase 11 est **consigné** (§ 3.9) et l'écart `AN-P11.2` est **levé**
> (§ 3.10) ; le **bloc de signature § 7** reste **intact**.
>
> **Re-mesure du 2026-12-21** — passe *correction des **deux** paires de
> contraste* (`p6-recette`) : `npm run quality:docs` → **0** anomalie (**17**
> documents analysés, **519** commandes, **153** liens) ; `npm run quality:all`
> → **exit 0**, **0** anomalie sur les **huit** garde-fous ; `npm test` →
> **1 476** verts / **248** ignorés / **1 724** tests / **0** échec ;
> `npx tsc --noEmit` → **0** erreur ; `npm run lint` → **0** erreur /
> **0** avertissement ; `npm run db:verify` → **137/137** ;
> `npm run quality:a11y` → **0** anomalie (**281** cibles relevées,
> **277** conformes, **4** exemptées, **0** réserve de largeur, **40/40**
> couples ≥ AA — **20** par thème — **9** régions compactes, **0** cible
> tactile en densité compacte) ; `npm run quality:coverage` → **133**
> exigences (**128 ✅ / 5 ⚠️ / 0 ❌**), **193** fichiers de preuve cités,
> **193** présents, **0** introuvable ; `npm run quality:deadcode` → **587**
> modules, **1 971** exports, **code mort : 0** ; `npm run quality:code` →
> **630** fichiers parcourus, **596** fichiers de code, **7** contrôles ;
> `npm run quality:security` → **427** modules, **59** Server Actions,
> **51** sites d'audit, **46** actions d'audit, inventaire **41** lignes ;
> `npm run quality:actions` → **572** modules analysés, **55** actions
> exposées, **0** sans re-vérification ; `npm run build` → **exit 0**
> (**25** entrées de route, `public/sw.js` **43 219 o**, **78** entrées de
> précache, **0** HTML métier) ; campagne de preuve → **46 / 46** verte
> (**9 min 50 s**), `db:verify` **137/137** après **chacune**.
>
> **Ce qui a bougé, et pourquoi.** **Un seul** compteur : le nombre de
> **couples de contraste mesurés** par `quality:a11y` passe de **36** à
> **40** (**20** par thème, contre **18**) — les **2** couples corrigés le
> **2026-12-21** (`destructive-text`/`destructive-subtle` ·
> `border`/`surface-2`) y sont **ajoutés** dans les **deux** thèmes, et la
> sortie **rapporte le delta** (avant → après) de chacun. Les **seuils**
> sont **inchangés**, les **18** paires précédentes sont **inchangées** :
> le garde-fou est **étendu**, jamais **relâché**. La **campagne de preuve**
> est **rejouée en entier** : **46/46** verte, `db:verify` **137/137** après
> **chacune**, en **9 min 50 s** (contre **7 min 07 s** au relevé `P10.4` —
> l'écart porte sur l'**environnement**, pas sur le contenu des preuves :
> les **46** itérations et leurs **296** tests sont **identiques**).
>
> **Aucun verdict** de critère ni d'exigence n'est modifié : les **16** `AC`
> restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ /
> 0 ❌** ; les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent
> entières**, la **réserve de validation perceptive** de la phase 10 **reste
> entière** (§ 3.6), l'écart `AN-P10.4-1` est **corrigé** (§ 3.7) et le
> nouvel écart `AN-P10.6-2` est **consigné** (§ 3.8) ; le
> **bloc de signature § 7** reste **intact**.
>
> **Re-mesure `P10.5` (2026-12-20)** — passe *documentation & clôture de la
> phase 10* : `npm run quality:docs` → **0** anomalie (**17** documents
> analysés, **476** commandes, **153** liens) ; `npm run quality:all` →
> **exit 0**, **0** anomalie sur les **huit** garde-fous ; `npm test` →
> **1 476** verts / **248** ignorés / **1 724** tests / **0** échec ;
> `npx tsc --noEmit` → **0** erreur ; `npm run lint` → **0** erreur /
> **0** avertissement ; `npm run db:verify` → **137/137** ;
> `npm run quality:a11y` → **0** anomalie (**281** cibles relevées,
> **277** conformes, **4** exemptées, **0** réserve de largeur, **36/36**
> couples ≥ AA, **9** régions compactes, **0** cible tactile en densité
> compacte) ; `npm run quality:coverage` → **133** exigences
> (**128 ✅ / 5 ⚠️ / 0 ❌**), **193** fichiers de preuve cités, **193**
> présents, **0** introuvable ; `npm run quality:deadcode` → **587** modules,
> **1 971** exports, **code mort : 0** ; `npm run quality:code` → **630**
> fichiers parcourus, **596** fichiers de code, **7** contrôles ;
> `npm run quality:security` → **427** modules, **59** Server Actions,
> **51** sites d'audit, **46** actions d'audit, inventaire **41** lignes ;
> `npm run quality:actions` → **572** modules analysés, **55** actions
> exposées, **0** sans re-vérification ; `npm run build` → **exit 0**
> (**25** entrées de route, `public/sw.js` **43 219 o**, **78** entrées de
> précache, **0** HTML métier) ; `npm audit` → **4** vulnérabilités
> (**1 critique**, **2 modérées**, **1 faible**), **0** sur le paquet `next`,
> **506** dépendances inspectées ; campagne de preuve → **46 / 46** verte,
> `db:verify` **137/137** après **chacune**.
>
> **Ce qui a bougé, et pourquoi.** Trois **compteurs de volume** n'avaient pas
> été re-mesurés depuis la refonte : ils portaient encore les valeurs
> **d'avant** la phase 10. L'écart porte **entièrement** sur les **17**
> fichiers **nouveux** livrés par la phase 10 (`quality:code` **613 → 630**,
> `quality:deadcode` **570 → 587** modules, `quality:security` **411 → 427**,
> `quality:actions` **555 → 572**). Un seul compteur n'est **pas** un volume :
> `quality:coverage` passe de **192** à **193** fichiers de preuve — la preuve
> `src/lib/__tests__/design-system-contrast.test.ts` est désormais **citée**
> dans la matrice (`docs/COUVERTURE.md` § 17). *Une preuve qui existe doit
> être citée : c'est la raison d'être du garde-fou.*
>
> **Aucun verdict** de critère ni d'exigence n'est modifié : les **16** `AC`
> restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ /
> 0 ❌** ; les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent
> entières**, la **réserve de validation perceptive** de la phase 10 **reste
> entière** (§ 3.6) et l'écart `AN-P10.4-1` **reste consigné** (§ 3.7 — *au
> relevé de cette date ; il a été **corrigé** depuis, le **2026-12-21**, voir
> § 3.7) ; le **bloc de signature § 7** reste **intact**.
>
> **Re-mesure `P9.8 bis` (2026-12-20)** — passe **documentaire** (décision de
> la base de comparaison des **2** réserves de terrain, § 3.1.1) : `npm run
> quality:docs` → **0** anomalie (**16** documents analysés, **426**
> commandes, **131** liens — **+2** commandes et **+5** liens, les renvois et
> re-mesures ajoutés par la passe ; aucun autre compteur ne bouge) ; `npm run
> quality:all` → **exit 0**, **0** anomalie sur les **huit** garde-fous ;
> `npm test` → **1 423** verts / **0** échec ; `npx tsc --noEmit` → **0**
> erreur ; `npm run lint` → **0** erreur / **0** avertissement ; `npm run
> db:verify` → **137/137**. **Aucun verdict**
> de critère ni d'exigence n'est modifié : les **16** `AC` restent **14 ✅ /
> 2 ⚠️ / 0 ❌** et les **133** exigences **128 ✅ / 5 ⚠️ / 0 ❌** ; le **bloc de
> signature § 7** reste **intact**.
>
> **Re-mesure `P9.8` (2026-12-20)** — `npm run quality:todos` → **0
> occurrence** ; `npm run quality:code` → **613** fichiers parcourus, **579**
> fichiers de code, **7** contrôles, **0** anomalie ; `npm run quality:deadcode`
> → **570** modules, **1 927** exports, **484** exports sans consommateur,
> **124** exports superflus, **360** types exportés par convention, **code mort
> : 0** ; `npm run quality:security` → **0** anomalie (**411** modules, **59**
> Server Actions, **51** sites d'écriture d'audit, **46** actions d'audit
> distinctes, inventaire **41** lignes) ; `npm run quality:a11y` → **0**
> anomalie (**284** cibles relevées, **280** conformes, **4** exemptées, **22**
> couples de contraste) ; `npm run quality:coverage` → **133** exigences
> (**128 ✅ / 5 ⚠️ / 0 ❌**), **192** fichiers de preuve ; `npm run
> quality:docs` → **0** anomalie (**16** documents analysés, **426** commandes,
> **136** liens) ; `npm run quality:actions` → **0** action à durcir (**555**
> modules analysés, **55** actions exposées) ; `npm run quality:all` → **exit
> 0**, **0** anomalie sur les **huit** garde-fous ; `npm test` → **1 423**
> verts / **248** ignorés / **1 671** tests, **0** échec ; `npm run build` →
> **exit 0** (**25** entrées de route, `public/sw.js` **43 004 o**) ;
> `npx tsc --noEmit` → **0** erreur ; `npm run lint` → **0** erreur / **0**
> avertissement ; `npx prisma validate` → **valide** ; `npm run db:verify` →
> **137/137** ; `npm audit` → **4** vulnérabilités (**1 critique**, **2
> modérées**, **1 faible**), **506** dépendances inspectées.
>
> **L'écart de volume** par rapport au relevé du **2026-12-12** porte sur les
> **livraisons de la phase 9** (deux fichiers de code nouveaux dans
> `src/lib/__tests__/**` : `action-payload-reader.ts` et
> `chunk-reference-reader.ts`) et sur les **artefacts de build** désormais
> présents dans l'arbre de travail (`.env`, `next-env.d.ts`, `public/sw.js`,
> `tsconfig.tsbuildinfo`). **Aucun fichier livré n'a été supprimé ni
> modifié** par le présent lot, qui est **documentaire**. Le **nombre de
> garde-fous** (**8**) est inchangé ; le **nombre de vulnérabilités** reste
> **4**, mais **leur composition** a changé : les **2** avis runtime de
> `next@14.2.35` sont **fermées** (§ 6).

| Mesure | Valeur |
| :--- | :---: |
| Garde-fous enchaînés par `npm run quality:all` | **8** — `quality:todos` · `quality:coverage` · `quality:security` · `quality:a11y` · `quality:code` · `quality:deadcode` · `quality:docs` · `quality:actions` |
| Contrôles du garde-fou `quality:code` | **7** (`C1` à `C7`) |
| Marqueurs de chantier (`quality:todos`) | **0** occurrence |
| Type dynamique explicite en position de type | **0** |
| Instructions de débogage hors zone d'exception | **0** |
| Fichiers vides ou vides de code | **0** |
| Code mort | **0** — **612** modules, **2 054** exports, **525** exports sans consommateur |
| Manifeste d'actions partagé (`quality:actions`) | **0** action exposée sans re-vérification — **597** modules analysés · **35** composants clients · **23** modules `"use server"` · **59** actions exposées (cf. `docs/MANIFESTE_ACTIONS.md`) |
| Vulnérabilités (`npm audit`) | **4** — **1 critique**, **2 modérées**, **1 faible** — **0** sur le paquet `next` (cf. § 6) |
| Preuves de qualité (`npm run test:quality`) | **25** tests verts |

> **Re-mesure `P8.4` (2026-12-12)** — `npm run quality:todos` → **0
> occurrence** (code livré propre) ; `npm run quality:code` → **609** fichiers
> parcourus, **576** fichiers de code, **7** contrôles, **0** anomalie ;
> `npm run quality:deadcode` → **567** modules, **1 925** exports, **484**
> exports sans consommateur, **code mort : 0** ; `npm run quality:actions` →
> **0** anomalie (**34** clients, **36** couples, **22** modules, **55** actions
> exposées, **0** sans re-vérification) ; `npm run quality:all` → **0** anomalie
> sur les **huit** garde-fous ; `npm run test:quality` → **25** tests verts
> (**9** ignorés — **34** tests) ; `npm audit` → **4** vulnérabilités
> (**2 critiques**, **1 haute**, **1** faible `minimatch` — § 6.1).
> **L'écart de volume** (**565 → 567** modules, **1 919 → 1 925** exports,
> **483 → 484** exports sans consommateur, **607 → 609** fichiers parcourus,
> **574 → 576** fichiers de code, **551 → 553** modules analysés) porte sur les
> **fichiers livrés par le sous-lot `P8.4`** (`src/server/stock/
> pack-breakdown-audit.ts` et `src/lib/__tests__/p84-pack-breakdown-proof.test.ts`) :
> il est **externe** à la passe documentaire — celle-ci ne produit **aucun**
> code. Le **nombre de garde-fous** (**8**) et le **nombre de vulnérabilités**
> (**4**) sont **inchangés**.
>
> **Re-mesure `P8.3` (2026-12-11)** — `npm run quality:todos` → **0
> occurrence** (code livré propre) ; `npm run quality:code` → **607** fichiers
> parcourus, **574** fichiers de code, **7** contrôles, **0** anomalie ;
> `npm run quality:deadcode` → **565** modules, **1 919** exports, **483**
> exports sans consommateur, **code mort : 0** ; `npm run quality:actions` →
> **0** anomalie (**34** clients, **22** modules, **55** actions exposées,
> **0** sans re-vérification) ; `npm run quality:all` → **0** anomalie sur les
> **huit** garde-fous ; `npm run test:quality` → **25** tests verts
> (**9** ignorés — **34** tests) ; `npm audit` → **4** vulnérabilités
> (**2 critiques**, **1 haute**, **1** faible `minimatch` — § 6.1). **Les
> compteurs de volume de ce § 5.1 sont inchangés** par rapport au relevé du
> **2026-12-03** : la passe documentaire ne produit **aucun** code ; seul le
> **nombre de garde-fous** (**7 → 8**) et le **nombre de vulnérabilités**
> (**3 → 4**) ont bougé, pour des raisons **externes** au code livré
> (câblage de l'architecte ; avis de sécurité publié).

### 5.2 Sécurité & anti-fraude — `docs/DURCISSEMENT.md`

| Mesure | Valeur |
| :--- | :---: |
| Server Actions du code livré | **63** — **42** en écriture, **21** en lecture |
| Actions sensibles inventoriées | **45** — **45 ✅**, **0 ⚠️**, **0 ❌** |
| Sites d'écriture du journal d'audit | **55** — **50** actions d'audit distinctes |
| Entrées de journal écrites **hors transaction** | **0** |
| Opérations de mutation du journal (`update` / `delete` / `upsert`) | **0** |
| Surface d'actions exposée au navigateur (manifeste partagé) | **35** composants clients · **23** modules `"use server"` · **59** actions exposées · **0** sans re-vérification de session **et** de permission |

> **Re-mesure `P13.3` (2026-12-24)** — `npm run quality:security` → **0**
> anomalie : **63** Server Actions (**42** en écriture · **21** en lecture
> seule), **55** sites d'écriture d'audit, **50** actions d'audit distinctes,
> inventaire **45** lignes (**45 ✅** · **0 ⚠️** · **0 ❌** — **50** actions
> d'audit déclarées, **sans reste**), **5** opérations de mutation du journal
> contrôlées, **444** modules analysés ; le garde-fou restitue toujours la
> **surface exposée**, désormais **35 / 23 / 59** — les **4** Server Actions
> de gestion des caisses sont **exposées au navigateur** (l'écran
> `/admin/registers` est livré) et le garde-fou `npm run quality:actions` les
> classe **« sûr »** : session **et** permission relues côté serveur,
> garde-fou cité en `fichier:ligne` (**54** actions re-vérifient les deux,
> **5** sont hors modèle, **0** n'en re-vérifie pas).
> **Ce qui a bougé** — la **surface d'actions exposée** (**34 → 35**
> composants clients · **22 → 23** modules `"use server"` · **55 → 59**
> actions exposées) : c'est la **conséquence de l'écran livré** en `P13.3`
> (`src/components/admin/register-admin.tsx` est le **35ᵉ** composant client
> exposé) ; les **4** lignes d'inventaire du référentiel des caisses sont
> **ré-ancrées** sur cet écran (`docs/DURCISSEMENT.md` § 3 : colonne « Écran »
> = `src/components/admin/register-admin.tsx` · `/admin/registers`), la preuve
> `src/lib/__tests__/p132-register-service.test.ts` **reste valable**.
> **Le journal d'audit reste `append-only`** et **aucune** route d'écriture
> ou de suppression sur ce journal n'a été ajoutée. Le compteur `db:verify`
> reste à **138** contrôles. **Aucun verdict** de critère ni d'exigence n'est
> modifié (**16** `AC` : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences :
> **128 ✅** / **5 ⚠️** / **0 ❌**) — les **deux** réserves de terrain
> (`AC-01`, `AC-13`) **restent entières**, et le **bloc de signature § 7**
> reste **INTACT** (aucune case cochée, aucun nom, aucune date, aucune
> signature).

> **Re-mesure `P13.2` (2026-12-24)** — `npm run quality:security` → **0**
> anomalie : **63** Server Actions (**42** en écriture · **21** en lecture
> seule), **55** sites d'écriture d'audit, **50** actions d'audit distinctes,
> inventaire **45** lignes (**45 ✅** · **0 ⚠️** · **0 ❌** — **50** actions
> d'audit déclarées, **sans reste**), **5** opérations de mutation du journal
> contrôlées, **442** modules analysés ; le garde-fou restitue toujours la
> **surface exposée** (**34 / 22 / 55**), re-vérifiée par
> `npm run quality:actions` (**0** action sans re-vérification).
> **Ce qui a bougé** — le sous-lot `P13.1`/`P13.2` a livré le **référentiel des
> caisses** : les **4** Server Actions de gestion des caisses
> (`src/server/cash/register-actions.ts` — `createRegisterAction` ·
> `renameRegisterAction` · `deactivateRegisterAction` · `reactivateRegisterAction`)
> sont **inventoriées** dans `docs/DURCISSEMENT.md` § 3, avec leurs **4** actions
> d'audit `REGISTER_CREATED` · `REGISTER_RENAMED` · `REGISTER_DEACTIVATED` ·
> `REGISTER_REACTIVATED` et la preuve
> `src/lib/__tests__/p132-register-service.test.ts` — d'où les **+4** lignes
> d'inventaire, les **+4** actions d'audit et les **+4** sites d'écriture
> (**41 → 45** lignes, **46 → 50** actions, **51 → 55** sites, **59 → 63**
> Server Actions). Le PIN Manager **n'est pas** exigé sur ces quatre actions :
> la gestion du référentiel des caisses **n'est pas un encaissement**, elle est
> réservée à la permission `cashRegisters` (`FCT-210`). **Le journal d'audit
> reste `append-only`** et **aucune** route d'écriture ou de suppression sur
> ce journal n'a été ajoutée. Le compteur `db:verify` passe de **137** à
> **138** contrôles (la matrice des permissions est vérifiée **permission par
> permission** : l'octroi `ADMIN` + `cashRegisters` ajoute **un** contrôle) —
> le runner de campagne (`scripts/replay-proofs.sh`) est **recalé** sur
> **138**. **Aucun verdict** de critère ni d'exigence n'est modifié (**16** `AC`
> : **14 ✅** / **2 ⚠️** / **0 ❌** ; **133** exigences : **128 ✅** / **5 ⚠️** /
> **0 ❌**) — les **deux** réserves de terrain (`AC-01`, `AC-13`) **restent
> entières**, et le **bloc de signature § 7** reste **INTACT** (aucune case
> cochée, aucun nom, aucune date, aucune signature).

> **Re-mesure `P8.4` (2026-12-12)** — `npm run quality:security` → **0**
> anomalie : **59** Server Actions (**38** en écriture · **21** en lecture
> seule), **51** sites d'écriture d'audit, **46** actions d'audit distinctes,
> inventaire **41** lignes (**41 ✅** · **0 ⚠️** · **0 ❌** — **46** actions
> d'audit déclarées), **5** opérations de mutation du journal contrôlées,
> **411** modules analysés ; le garde-fou restitue toujours la **surface
> exposée** (**34 / 22 / 55**), re-vérifiée par `npm run quality:actions`
> (**0** action sans re-vérification).
> **Deux compteurs ont bougé** — les **sites d'écriture d'audit**
> (**50 → 51**) et les **actions d'audit distinctes** (**45 → 46**) — parce que
> le sous-lot `P8.4` a livré l'action **`STOCK_PACK_BREAKDOWN`** ; la
> **répartition** passe de **40 ✅ · 1 ⚠️ · 0 ❌** à **41 ✅ · 0 ⚠️ · 0 ❌** (la
> réserve **`AN-P6.2-1b`** est **clôturée** — `docs/DURCISSEMENT.md` § 7).
> **Le journal d'audit reste `append-only`** et **aucune** route d'écriture ou
> de suppression sur ce journal n'a été ajoutée ; la preuve `P84`
> (`src/lib/__tests__/p84-pack-breakdown-proof.test.ts` — **6/6**,
> `P84_HTTP_PROOF=1`) vérifie que la nouvelle trace est écrite **dans la même
> transaction** que les mouvements et qu'une décomposition refusée ne laisse
> **ni** mouvement **ni** trace. **Amendement CDC `v2.29` — appliqué et ratifié**
> (ligne d'historique du **12/12/2026**) ; l'amendement **courant** est `v2.36`
> (**appliqué et ratifié le 27/12/2026**) : « Le seed n'amorce aucun produit —
> le catalogue est saisi par le gérant » (§ 14.1 · § 14.5 · § 14.8 · § 14.9 ·
> § 16) — **documentation seule** :
> **aucune** exigence **créée**, modifiée ou supprimée, **aucun** verdict de
> réserve modifié, **aucun** compteur modifié (**138** exigences · **16** `AC`),
> Prisma **v2.15** inchangé ; l'amendement précédent `v2.35` (**appliqué et
> ratifié le 26/12/2026**) : « Seed d'amorçage allégé — ni tiers,
> ni comptes superflus » (§ 14.1 · § 14.2 · § 14.6 · § 14.8 · § 14.9 ·
> § 14.10 · § 16) — **documentation seule** :
> **aucune** exigence **créée**, modifiée ou supprimée, **aucun** verdict de
> réserve modifié, **aucun** compteur modifié (**138** exigences · **16** `AC`),
> Prisma **v2.15** inchangé ; l'amendement précédent `v2.34` (**appliqué et
> ratifié le 26/12/2026**) : « Déploiement en ligne (Vercel) —
> le build génère le client Prisma » (§ 4.1 n° 8) — **documentation seule** :
> **aucune** exigence **créée**, modifiée ou supprimée, **aucun** verdict de
> réserve modifié, **aucun** compteur modifié (**138** exigences · **16** `AC`),
> Prisma **v2.15** inchangé ; l'amendement précédent `v2.33` (**appliqué et
> ratifié le 25/12/2026**) : « gestion des caisses — postes de travail »
> (§ 6.4 · § 12 · § 14.2 · § 14.4 · § 16.9 · § 16.11) — **5**
> exigences **créées** (`FCT-206` → `FCT-210`), **aucune** exigence modifiée ou
> supprimée, **aucun** verdict de réserve modifié ; le compteur global des
> exigences passe de **133** à **138** (famille `FCT` **68 → 73**) ; l'amendement
> antérieur `v2.32` (**appliqué et ratifié le 20/12/2026**) : « design system
> — claymorphic modernisé » (§ 4.3) — **documentation seule** : **aucune**
> exigence créée, modifiée ou supprimée, **aucun** verdict de réserve modifié,
> **aucun** compteur modifié ; l'amendement antérieur `v2.31`
> (`P9.2 bis`, **appliqué et ratifié le 18/12/2026**) : corrections
> **documentation seule** d'anomalies préexistantes du CDC — **aucun** verdict
> de réserve modifié, **aucun** compteur modifié ; le **bloc de signature § 7**
> reste **intact**. La **pile imposée** (`next@16.4.6` + React 19, § 4) reste
> celle fixée par l'amendement `v2.30` (`P9.2`, même date).
>
> **Re-mesure `P8.3` (2026-12-11)** — `npm run quality:security` → **0**
> anomalie : **59** Server Actions (**38** en écriture · **21** en lecture
> seule), **50** sites d'écriture d'audit, **45** actions d'audit distinctes,
> inventaire **41** lignes (**40 ✅** · **1 ⚠️** · **0 ❌**), **5** opérations
> de mutation du journal contrôlées ; le garde-fou restitue désormais la
> **surface exposée** (**34 / 22 / 55**), re-vérifiée par
> `npm run quality:actions` (**0** action sans re-vérification).
> **Tous les compteurs de ce § 5.2 sont inchangés** : la passe documentaire
> **ne touche à aucun code de production** — le journal d'audit reste
> **append-only**, et aucune route d'écriture ou de suppression sur ce
> journal n'a été ajoutée. La réserve **`AN-P8.3-1`** est **clôturée**
> (`docs/MANIFESTE_ACTIONS.md`), **sans ajout de ligne d'inventaire** : le
> manifeste n'est **pas** une action sensible.

### 5.3 Performance — `docs/PERFORMANCE.md`

| Mesure | Seuil | Valeur de référence (`docs/PERFORMANCE.md`, 2026-11-27) | Verdict |
| :--- | :---: | ---: | :---: |
| Ajout au panier (médiane) | < 100 ms | **0,004 ms** | ✅ |
| Ajout au panier (pire cas) | < 100 ms | **1,078 ms** | ✅ |
| Recherche sur 1 000 produits (médiane) | < 200 ms | **9,45 ms** | ✅ |
| Recherche sur 1 000 produits (pire des 4 chemins) | < 200 ms | **15,42 ms** | ✅ |
| Cycle serveur d'une vente complète (médiane) | — | **165,3 ms** (pire **413,4 ms**) | ✅ |
| **60 FPS** sur smartphone d'entrée de gamme | 60 FPS | **non mesurable ici** | ⚠️ **réserve** (§ 3.2) |

> **Re-mesure `P6.4` (2026-11-30)** — les trois mesures ont été **rejouées**
> **4 fois chacune** sur le build de production redémarré, avec les commandes
> exactes du dossier (`npx tsx scripts/measure-performance.ts`,
> `P31_PERF_PROOF=1 npx vitest run src/lib/__tests__/pos-performance.test.ts`,
> `P38C_TIMING_PROOF=1 npx vitest run src/lib/__tests__/p38c-sale-timing.test.ts`),
> `npm run db:verify` → **137/137** après chacune. Le détail est consigné dans
> `docs/PERFORMANCE.md` § 2.4 :
>
> | Mesure rejouée | Seuil | Plage observée (4 exécutions) | Verdict |
> | :--- | :---: | ---: | :---: |
> | Ajout au panier — médiane / pire cas | < 100 ms | **0,003 – 0,005 ms** / **1,861 ms** | ✅ |
> | Recherche sur 1 000 produits — médiane (pire des 4 chemins) / pire cas | < 200 ms | **4,95 – 14,22 ms** / **29,81 ms** | ✅ |
> | Cycle serveur complet — médiane / pire cas | — | **90,0 – 217,1 ms** / **475,1 ms** | ✅ |
> | Recherche HTTP servie — médiane / pire cas | < 200 ms | **35,7 – 85,1 ms** / **169,1 ms** | ✅ |
>
> Les **deux** seuils chiffrés de `NFR-01` sont donc **tenus**, et le sont
> **aussi** à la re-mesure **au pire cas observé** (recherche base à
> **29,81 ms** pour un budget de **200 ms** ; recherche HTTP servie à
> **169,1 ms**, soit encore **30,9 ms** de marge). Les écarts avec la
> campagne `P6.2` vont **dans les deux sens** : ils sont liés à la **charge
> machine**, pas au code. **La mesure de référence reste celle du `P6.2`.**
>
> **Re-mesure `P8.1` (2026-12-03)** — les trois mesures ont été **rejouées**
> sur le build de production **redémarré** (`npx tsx scripts/measure-performance.ts`,
> `P31_PERF_PROOF=1 npx vitest run src/lib/__tests__/pos-performance.test.ts`,
> `P38C_TIMING_PROOF=1 npx vitest run src/lib/__tests__/p38c-sale-timing.test.ts`),
> `npm run db:verify` → **137/137** après chacune :
>
> | Mesure rejouée | Seuil | Valeur mesurée le 2026-12-03 | Verdict |
> | :--- | :---: | :---: | :---: |
> | Ajout au panier — médiane / pire cas | < 100 ms | **0,005 ms** / **1,660 ms** | ✅ |
> | Recherche sur 1 000 produits — médiane des 4 chemins | < 200 ms | **1,48 ms** (code-barres) · **10,34 ms** (préfixe) · **11,71 ms** (contient) · **10,76 ms** (catégorie) | ✅ |
> | Cycle serveur d'une vente complète — médiane / pire cas | — | **238,4 ms** / **516,3 ms** (scan **31,4** · recherche **108,7** · encaissement **73,1** · reçu **29,4**) | ✅ |
>
> Les **deux** seuils chiffrés de `NFR-01` restent **tenus**, y compris au
> **pire cas** observé (recherche HTTP : **179,0 ms** pour un budget de
> **200 ms**). L'écart avec la campagne `P6.2` (médiane **165,3 ms**) va
> **dans le sens défavorable** et porte sur la **charge machine** du poste de
> mesure, **pas sur le code** : **la mesure de référence reste celle du
> `P6.2`**. La réserve des **60 FPS** (`NFR-01`, `CTX-08`) reste **entière** :
> elle **n'est pas mesurable ici**, et le protocole de terrain ne la mesure pas
> davantage.

### 5.4 Accessibilité tactile — `docs/ACCESSIBILITE.md`

| Mesure | Valeur |
| :--- | :---: |
| Cibles interactives relevées | **334** — **327** conformes, **7** exemptées, **0** réserve de largeur — l'écart de compteur **284 → 281** est **localisé fichier par fichier** dans `docs/ACCESSIBILITE.md` § 2.1 (sélecteur d'état de stock **4 → 3** pastilles · tri des dettes **5** options de `<Select>` → **5** pastilles · restructuration du carnet clients) ; le passage de **292** à **334** est l'**extension de périmètre** du **2026-12-24** (sous-lot `P13.3` : la **console d'administration des caisses** — **42** cibles, dont **11** pour `/admin/registers`, **relevées par écran**) ; **garantie 48 px intacte, 0 anomalie** |
| **Cibles < 48 px** | **0** — en hauteur comme en largeur |
| Couples texte/fond mesurés (2 thèmes) | **48** (**24** par thème) — **0** sous AA ; les **11** paires historiques sont **inchangées** ; les **2** couples corrigés le **2026-12-21** (`destructive-text`/`destructive-subtle` · `border`/`surface-2`) y sont **mesurés** |
| Structure « une main » | barre basse ✅ · Bottom Sheet du panier ✅ · modale PIN Manager superposée ✅ · clavier PIN 80 px ✅ |
| Réserves de largeur | **0** — les **3** réserves de l'ancienne `AN-P6.2-8` sont **levées** par le sous-lot `P7.3` |
| **Règle applicable** | La **largeur** d'une cible tactile est garantie **au même titre** que sa **hauteur** (≥ 48 px) : une largeur non garantie est une **anomalie bloquante** du garde-fou (`npm run quality:a11y`, sortie **1**) — et non plus une simple **réserve** |
| **Origine de la règle** | Sous-lot **`P7.3`** — *ergonomie tactile : la largeur garantie comme la hauteur* — qui **lève** la réserve `AN-P6.2-8` ; **preuve** : `src/lib/__tests__/p73-tactile-width.test.ts` (**8/8**, `P73_HTTP_PROOF=1`) |

> **Re-mesuré le 2026-12-24 (sous-lot `P13.3`)** — le garde-fou
> `npm run quality:a11y` est **étendu** à la **console d'administration des
> caisses** (`src/components/admin/**`) : les **42** cibles de ce dépôt sont
> **mesurées** et **conformes**, le dépôt est placé sous **contrôle de
> couverture** (chaque fichier interactif doit être **relevé par écran**)
> et l'écran **`/admin/registers`** est **relevé par écran** (**11** cibles,
> **0** anomalie) ; le compteur passe de **292** à **334** cibles relevées
> (**288 → 327** conformes). **2** mutations contrôlées (`M-A11Y-21` ·
> `M-A11Y-22`) prouvent la **strictesse** de l'extension : le détail est dans
> `docs/ACCESSIBILITE.md` § 7.8. **Aucun seuil n'est relâché** (**48 px**,
> contrastes **AA**) et **aucun verdict** n'est modifié.
>
> **Re-mesuré le 2026-12-20 (sous-lot `P10.4`, puis `P10.5`)** — le
> garde-fou `npm run quality:a11y` a été **étendu**, jamais relâché : **36**
> couples de contraste (**18** par thème, contre **22** au total), résolution
> de la hauteur de ligne par les **rôles `type-*`** et les **tailles
> arbitraires**, **contrôle de la densité compacte** (**9** régions compactes,
> **0** cible tactile servie par une ligne de 36 px) et **comptage de
> profondeur** des primitives (la garantie de 48 px n'est plus héritée par
> erreur : **690** faux positifs supprimés). Le relevé donne **281** cibles
> relevées, **277** conformes, **4** exemptées, **0** réserve de largeur,
> **36/36** couples ≥ AA. **Aucun verdict n'est modifié** : **0** cible sous
> 48 px en hauteur comme en largeur, **0** contraste sous AA, structure « une
> main » préservée. Le détail de l'**écart de compteur** et de la **couche
> de garantie** est dans `docs/ACCESSIBILITE.md` § 2.1 et § 7.3.
>
> **Compteurs re-mesurés le 2026-11-30 (sous-lot `P7.3`) et corrigés.**
> `npm run quality:a11y` mesure **284** cibles relevées, **280** conformes,
> **4** exemptées et **0** réserve de largeur ; **22** couples de contraste
> mesurés (**2** thèmes × **11** paires), **0** sous AA.
>
> L'écart de **+3** conformes par rapport à la mesure de `P6.4` porte sur
> les **3** cibles de l'ancienne réserve `AN-P6.2-8` (les **2** pastilles
> de catégorie et le bouton de coupure rapide) : leur **largeur** est
> désormais **garantie** (`min-w-touch`), donc elles sont comptées
> conformes au lieu d'être des réserves. Le total de **284** cibles
> relevées est, lui, **inchangé** : l'écart de **+1** cible constaté en
> `P6.4` portait sur le seul panneau `customer-debts-panel.tsx`
> (**3 → 4** cibles), le bouton « Fiche client » y ayant été ajouté par
> `P6.2 bis` (commit `9f2656e`) ; `P6.3` (commit `62fa238`) n'a modifié
> qu'une ré-exportation inutilisée (`ui/dialog.tsx`, `ui/select.tsx`),
> **aucun** élément interactif.
>
> **La règle, désormais applicable.** La **largeur** d'une cible tactile est
> garantie **au même titre** que sa **hauteur** (≥ 48 px) : une largeur non
> garantie — **absence** de `min-w-…`/`w-…` ≥ 48 px, ou **annulation** par
> `min-w-0` — est une **anomalie bloquante** du garde-fou
> (`npm run quality:a11y`, sortie **1**), et non plus une simple **réserve**.
> **Origine de la règle** : sous-lot **`P7.3`** — *ergonomie tactile : la
> largeur garantie comme la hauteur* — qui **lève** la réserve
> `AN-P6.2-8` ; **preuve** : `src/lib/__tests__/p73-tactile-width.test.ts`
> (**8/8**, `P73_HTTP_PROOF=1`).
>
> **Aucun verdict n'est modifié** par cette mise à jour : **0** cible sous
> 48 px en hauteur comme en largeur, **22/22** contrastes ≥ AA, structure
> « une main » préservée. Le relevé de l'écran `/debts` reste **aligné** sur
> la même mesure (**4** cibles : tri, bouton « Fiche client », bouton
> « Encaisser un remboursement » rendu atteignable par `P7.2`).

---

## 6. Risque résiduel `next@14.2.35` — **levé** par la migration `next@16.4.6`

> **Ce que ce chapitre décrit, et ce qu'il ne décrit plus.** Jusqu'au
> **2026-12-20**, ce chapitre décrivait un **risque résiduel assumé** et une
> **décision de migration en attente**. La migration décidée par le chef de
> projet a été **exécutée** (phase 9 : `P9.3` → `P9.8`) : la pile **livrée**
> est **`next@16.4.6` + React 19.3.1**, et c'est la pile **imposée** par le CDC
> depuis `v2.30` (§ 4). Le **§ 6.4** conserve, **inchangé**, le dossier de
> décision **daté du 12/12/2026** : c'est la **trace** de la décision, pas son
> état courant.
>
> **Aucun verdict** de critère ni d'exigence n'est modifié par cette mise à
> jour : les **16** `AC` restent **14 ✅ / 2 ⚠️ / 0 ❌** et les **133**
> exigences **128 ✅ / 5 ⚠️ / 0 ❌**. Le **bloc de signature § 7** reste
> **intact** — il n'est ni complété, ni corrigé, ni coché. Son point **3**
> renvoie au risque résiduel *tel qu'il était décrit à l'établissement du
> dossier* : l'état **courant** est celui du présent § 6.

### 6.1 Le constat — `npm audit` du 2026-12-20

> **Re-mesuré le 2026-12-20 (sous-lot `P10.5`)**, sur l'arbre livré :
> `npm audit` → **4 vulnérabilités** (**1 critique**, **2 modérées**,
> **1 faible**), **506** dépendances inspectées — **0** sur le paquet
> `next`. Les **4** avis et leur analyse d'exposition sont **inchangés**
> par la phase 10 : la pile livrée est **inchangée**.

**4 vulnérabilités** : **1 critique** · **2 modérées** · **1 faible**.
**Aucune ne porte sur le paquet `next`** : les **2** vulnérabilités runtime de
`next@14.2.35` sont **fermées** par la montée en `16.4.6` (le `postcss`
embarqué est passé de `8.4.31` à `8.5.23`). Les **4** qui restent sont
**hors exposition runtime** :

| Paquet | Version installée | Gravité | Chemin d'atteinte | Nature | Exposition |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `cross-spawn` | **7.0.6** | **critique** | **développement** — tiré par `eslint` | injection de commande et d'argument sur **Windows** à l'exécution de lots via `spawn` | **sans exposition** — avis **Windows** uniquement, déploiement **Linux** |
| `@serwist/next` | **9.5.15** | **modérée** | **build** — pipeline PWA | dépend d'une version vulnérable de `semver` | **sans exposition runtime** — le paquet n'est **pas** embarqué dans le serveur |
| `semver` (imbriqué dans `@serwist/next`) | **7.x** | **modérée** | **build** — résolution des plages de versions au build | ReDoS dans le parsing d'une plage de versions | **sans exposition runtime** |
| `minimatch` | **11.0.9** | **faible** | **build** (`glob@14.0.6` ← `@serwist/next`) et **développement** (`@typescript-eslint/typescript-estree`) | contournement de la pondération de clé de cache | **sans exposition runtime** — le serveur du POS **n'exécute jamais** de recherche de motifs |

**506** dépendances inspectées (218 production · 225 développement · 118 optionnelles · 1 pair) · `npm ls --all` → **898** lignes, sortie **0**.

### 6.2 L'analyse d'exposition (configuration réelle et mesurée)

| Famille d'avis | Chemin d'atteinte | Exposition |
| :--- | :--- | :--- |
| RCE via l'optimiseur d'images (AVIF, SVG) | exige un fichier `.avif` ou `.svg` servi par l'optimiseur ; **aucun** des deux n'existe dans `public/`, et `next.config.mjs` ne définit **aucune** section `images` | **fermée** |
| RCE non authentifiée sur serveur Windows | cible une installation Windows ; le déploiement est **Linux** | **non applicable** |
| Payload Server Action non borné en runtime Edge | exige une Server Action en `runtime: "edge"` ; **aucune** route n'en déclare | **fermée** |
| Divulgation de points d'accès « Server Function » | fonctionnalité **Next 15+** — **désormais activée**, donc **à considérer** | **couverte** : le point d'accès divulgué est un **identifiant d'action**, et **aucune** action exposée ne s'exécute sans re-vérifier la **session** et la **permission** côté serveur (`npm run quality:actions` : **55** actions exposées, **0** sans re-vérification) ; l'exécution reste en outre **bornée** (§ 6.3) |
| **Déni de service non authentifié** (Server Components / Server Actions) | atteint le serveur Next sans authentification ; **59** Server Actions, **38** en écriture | **bornée — risque résiduel réduit, non supprimé** (bornage § 6.3) |

> **Ce qui a changé pour la famille « Server Function »** : elle n'est plus
> « non applicable » — la pile livrée est en `next@16`. Elle n'est pas non plus
> « ouverte » : ce qui est divulgué est un **identifiant d'action**, et aucune
> action exposée ne s'exécute sans re-vérifier la **session** et la
> **permission** côté serveur.

### 6.3 Le bornage — ce qui reste, et ce qui ne reste plus

| Élément | Contenu |
| :--- | :--- |
| **Ce qui ne reste plus** | Le **risque porté par le paquet `next@14.2.35`** : les **2** vulnérabilités runtime sont **fermées**. Le risque résiduel du § 6.1 ne porte plus sur le paquet `next`. |
| **Ce qui reste borné — et par quoi** | La famille « **déni de service non authentifié** » sur les Server Components / Server Actions, au niveau du **framework**. Elle est **bornée** par **deux bornes complémentaires** : la borne de **traitement** (**256 Kio** = 262 144 o, `experimental.serverActions.bodySizeLimit`) arrête l'**exécution** de l'action ; la borne de **réception** (**1 Mio**, middleware, sur l'en-tête `Content-Length`) arrête la requête **avant** le chargement du corps. S'y ajoute un **refus de méthode** : `PUT`, `PATCH` et `DELETE` sont refusés **avant** l'application, en **`405`** **JSON**, avec l'en-tête **`Allow: GET, HEAD, POST`**, **indépendamment** de la session et de la permission. La borne de traitement est justifiée par le **pire cas légitime mesuré** (**43 814 octets**, marge **5,98×**) : une valeur plus basse **casserait une vente en boutique**. |
| **Ce que la pile livrée change, mesuré** | Sous `next@16.4.6`, la borne de traitement compare une taille **en octets** (`Buffer.byteLength`) et non plus une longueur de caractères ; elle s'applique au **corps brut total**, `multipart` compris, et **pendant** la lecture — le framework **interrompt** le flux. Seuil **exact** : **262 144 o acceptés**, **262 145 o refusés**. Le refus reste **effectif** (aucune écriture) mais son statut HTTP reste **`500`**, non `413`. Les **route handlers** restent **sans aucune borne** : la nouvelle option `experimental.proxyClientMaxBodySize` (une borne *middleware/proxy*) n'est **pas** renseignée. |
| **Ce qui reste non couvert** | Le **corps en transfert par morceaux** (`Transfer-Encoding: chunked`) sur un **route handler** : il ne déclare pas de longueur, il **échappe** à la borne de réception, et le framework ne pose **aucune** borne sur les route handlers. C'est le **seul** vecteur non couvert — et il est **désormais limité aux route handlers** (sur une Server Action, le framework refuse le corps **pendant** la lecture). |
| **Exposition de déploiement** | Le POS tourne **sur le poste du commerçant**, sur un **réseau local** : il **n'est pas exposé à Internet**. L'instance de production n'expose aucune route d'écriture sur le journal d'audit. |
| **Décision — prise et exécutée** | La **décision de pile** a été prise par le **chef de projet** (cible gelée `16.4.6`, `webpack` conservé, `middleware` conservé) et **exécutée** par la phase 9 (`P9.3` → `P9.8`). La revalidation complète est consignée dans [docs/REVALIDATION_P9_7.md](REVALIDATION_P9_7.md). **Aucun verdict** des **16 `AC`** ni des **133 exigences** n'est modifié : les deux réserves de terrain (`AC-01`, `AC-13`) **restent entières** (§ 3.1 et § 3.2). |
| **Ce qui n'appartient pas à ce dossier** | La **levée** des deux réserves de terrain : elle dépend d'un **relevé humain** sur un poste réel, et elle reste une **décision humaine**. La **méthode** de relevé, elle, est **décidée** — **option A**, relevé sur la **seule pile livrée**, **2026-12-2026** (§ 3.1.1) : ce dossier **consigne** la décision et son cadre ; il ne **tranche pas** de la levée. |

### 6.4 Dossier de décision « migration `next` 16.x » — sous-lot `P8.5` *(relevé daté du 2026-12-12 — conservé tel quel)*

> **Suite donnée le 2026-12-20** : ce dossier a été **produit** le
> **2026-12-12**, puis **exécuté**. La pile **livrée** est désormais
> **`next@16.4.6` + React 19.3.1** (phase 9 : `P9.3` → `P9.8`), le risque
> résiduel du paquet `next@14.2.35` est **levé** (§ 6.1) et la revalidation
> complète est consignée dans [docs/REVALIDATION_P9_7.md](REVALIDATION_P9_7.md).
> **Le dossier ci-dessous est conservé inchangé** : il est le **relevé daté**
> de la décision, et son état (« aucune migration exécutée », « décision en
> attente ») décrit la situation **au 12/12/2026**, pas celle du jour.
>
> **État au 12/12/2026** : le risque résiduel `next@14.2.35` n'est **plus une exposition
> ouverte** : il est **borné** (§ 6.3) et sa **décision de migration est en
> attente** d'un arbitrage humain. Le dossier qui porte cet arbitrage est
> **docs/MIGRATION_NEXT_16.md**.

| Élément | Contenu |
| :--- | :--- |
| **Nature** | **Dossier de décision**, pas un essai : **aucune** migration exécutée, **aucune** dépendance modifiée, **aucun** fichier de code applicatif touché, **aucune** branche « à blanc » |
| **État des lieux** | **sourcé** (documentation officielle des fournisseurs, **URL + date de consultation** au § 1.3 du dossier) **et mesuré** (`fichier:ligne`) pour chaque brique : `next` 14 → 16, `react` 18 → 19, `next-intl`, `next-auth`, Serwist |
| **Points de contact réels** | **14** pages à paramètres asynchrones · **4** appels `cookies()`/`headers()` synchrones · **1** option de configuration supprimée · **1** renommage `middleware` → `proxy` qui **heurte la contrainte Edge** documentée · **1** bascule d'architecture PWA si Turbopack est adopté · **0** occurrence des suppressions dures de React 19 |
| **Coût de revalidation — mesuré** | **43** fichiers de preuve · **1 671** tests · **26** routes servies · **59** Server Actions · **8** garde-fous · **192** fichiers de preuve cités dans la matrice de couverture · campagne « une par une » : **10 min 06 s** (mesurée) |
| **Ce qui n'est pas automatisable** | Les **2** réserves de terrain (`AC-01` — geste humain ; `AC-13` — poste Android réel), dont le protocole est écrit mais dont le **relevé** manque : elles constituent la **base de comparaison** à préserver |
| **Arbitrage de version** | `16.4.6` (09/11/2026, correctif de backport) **vs** `16.5.0` (02/12/2026, mineure) : **gain de sécurité identique** (même plage `<= 16.3.0-preview.10`, même `postcss` embarqué **8.5.23**) ; `16.5.0` ajoute une **mineure** de changements de comportement **sans rapport avec la sécurité** → **recommandation : `16.4.6`** |
| **Recommandation** | **Issue (B) — migration planifiée** : après la levée des réserves de terrain, dans une **phase dédiée**, avec **campagne de revalidation dédiée**, **amendement CDC ratifié** (v2.30) et **critères de go / no-go** explicites |
| **Ce que le dossier ne fait pas** | Il **ne décide pas** : il produit des **mesures** et une **recommandation**. La **décision de pile** appartient au chef de projet ; l'amendement du CDC est **préparé par l'architecte** et **ratifié par le chef de projet** |
| **Effet sur les verdicts** | **Aucun** : les **16 `AC`** restent **14 ✅ / 2 ⚠️ / 0 ❌**, les **133 exigences** restent **128 ✅ / 5 ⚠️ / 0 ❌**. Le bloc de signature § 7 reste **intact** — **aucune** case cochée, **aucun** rôle renseigné, **aucun** récapitulatif coché |

> **Re-mesure `P8.5` (2026-12-12)** — `npm audit` → **4** vulnérabilités
> (**2 critiques**, **1 haute**, **1 faible**), **inchangé** ; **482**
> dépendances inspectées. Le point de fond **n'a pas bougé** : `next@14.2.35`
> est publiée du **11/12/2025** et reste la **dernière** version `14.x` jamais
> publiée ; les **26** avis couvrent une plage qu'**aucune** `14.x` ne
> franchit. La passe `P8.5` **ne produit aucun code** : elle **n'apporte
> aucune** réduction du risque résiduel, mais elle **documente** pour la
> première fois le **coût exact** d'une migration, l'**arbitrage** entre les
> deux versions candidates et les **questions** à trancher. La **décision
> reste humaine**.

---

## 7. Bloc de signature préparé

> **Bloc volontairement vide.** Le receveur coche le récapitulatif et
> signe. L'agent qui a produit ce dossier **n'a coché aucun critère** et
> **n'a validé aucun verdict** : il a **recopié** l'état existant.

| Rôle | Nom | Date | Signature | Avis |
| :--- | :--- | :--- | :--- | :--- |
| Développeur | — | — | — | — |
| Testeur / Recetteur | — | — | — | — |
| Administrateur (Manager) | — | — | — | — |

**Récapitulatif :** 14 / 16 critères validés (2 ⚠️ avec réserve nommée : `AC-01`, `AC-13`) — ☐ Oui ☐ Non

> Ce récapitulatif est **non coché** à la production de ce dossier. Il est
> coché **par le receveur**, au moment de la signature, après avoir vérifié
> lui-même les points listés en § 3.

### 7.1 Ce que la signature engage

En signant, le receveur :

1. **engage** la conformité des **14** critères `✅` listés en § 2 — chacun
   adossé à une preuve rejouable (fichier de test + commande) ;
2. **reconnaît** les **2** réserves `⚠️` (`AC-01`, `AC-13`) et les **5**
   réserves d'exigences (§ 3.2), dont l'action de levée est nommée, avec son
   propriétaire ;
3. **accepte** le **risque résiduel** `next@14.2.35` (§ 6), circonscrit à la
   famille « déni de service non authentifié », le poste de caisse n'étant
   **pas exposé à Internet** ;
4. **constate** que la **licence du projet n'est pas tranchée** (§ 9 du
   `README.md`) et que la distribution du dépôt reste, à ce jour, **une
   décision du maître d'ouvrage** ;
5. **constate** que les **comptes de démonstration** (codes PIN et mot de
   passe du seed) doivent être **changés avant toute mise en production**.

---

## 8. Documents de référence

| Question | Document |
| :--- | :--- |
| Ce que fait l'application, installation, commandes | `README.md` |
| **Mise en ligne sur Vercel** (variables, base, migrations, build, vérifications, PWA, dépannage, checklist) | [docs/DEPLOIEMENT_VERCEL.md](DEPLOIEMENT_VERCEL.md) |
| Gestes du caissier | `docs/GUIDE_CAISSIER_FR.md` · `docs/GUIDE_CAISSIER_EN.md` |
| Gestion, exploitation, sauvegardes | `docs/GUIDE_ADMIN.md` |
| Journal de recette, anomalies, réserves | `docs/RECETTE.md` |
| Protocole de recette **terrain** (`AC-01`, `AC-13`) | [docs/RECETTE_TERRAIN.md](RECETTE_TERRAIN.md) |
| Couverture des 138 exigences | `docs/COUVERTURE.md` |
| Actions sensibles et journal append-only | `docs/DURCISSEMENT.md` |
| Mesures de performance | `docs/PERFORMANCE.md` |
| Cibles tactiles et contrastes | `docs/ACCESSIBILITE.md` |
| Contrôles automatisés, code mort, risque résiduel | `docs/QUALITE.md` |
| Audit du **manifeste d'actions partagé** (`SEC-01`, `SEC-04`, `NFR-05`) | `docs/MANIFESTE_ACTIONS.md` |
| **Dossier de décision** « migration `next` 16.x » (`P8.5`) | `docs/MIGRATION_NEXT_16.md` |
| **Cadrage de la migration `next` 16.x** (`P9.1` — relevé daté du 12/12/2026) | [docs/MIGRATION_CADRAGE.md](MIGRATION_CADRAGE.md) |
| **Revalidation de la pile livrée `next@16.4.6`** (`P9.7` — relevé du 20/12/2026) | [docs/REVALIDATION_P9_7.md](REVALIDATION_P9_7.md) |
