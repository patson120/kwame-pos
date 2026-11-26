# Sous-lot `P4.4` — **Graphiques, exports & journal d'audit**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P4.4` (phase 4 — Clients, dettes, dépenses & analytics) — **dernier lot de la phase 4**
- **Intitulé** : graphiques Recharts, export CSV/PDF des rapports, consultation du journal d'audit + rapport hebdomadaire des anomalies.
- **Agent responsable** : `p4-client`
- **Livrables CDC** : **4.9** (graphiques) · **4.10** (exports) · **4.11** (journal d'audit)
- **Exigences exactes** : `FCT-803` `FCT-804` `FCT-805` `SEC-04` `SEC-01` `RG-029` `I18N-03` `I18N-04` `NFR-03` `NFR-06` `NFR-07`

## 2. Décisions de l'architecte (`D1` → `D16`) — **impératives**

**D1 — Recharts est DÉJÀ installé et épinglé.** `recharts@2.15.4` est en `dependencies` (version
**exacte**,Posée par l'architecte) — **c'est la seule dépendance nouvelle du projet**. **N'ajoute
aucune autre dépendance** : ni `jspdf`, ni `pdfkit`, ni `pdfmake`, ni bibliothèque de graphiques.
Justification de la version : la branche 2.x est la ligne éprouvée avec React 18 / Next 14.

**D2 — Les graphiques sont des composants CLIENTS ; les DONNÉES sont calculées CÔTÉ SERVEUR.**
Chaque graphique Recharts est un composant `"use client"` qui reçoit ses données **en props**, déjà
calculées et sérialisées par le serveur. Aucun composant client ne `fetch`, ne requête la base et
n'écrit quoi que ce soit. Le dashboard reste **0 écriture** (`D4` de `P4.3`) : **la preuve (g) de
`P43` doit rester verte** (0 ligne créée, 0 audit).

**D3 — Trois graphiques, exactement ceux du livrable 4.9.** ① **évolution du CA** (courbe, série
journalière) · ② **répartition des paiements** (par mode de paiement) · ③ **marges par catégorie**
(par catégorie de produit). **Aucun** autre graphique. Le calcul des marges par catégorie réutilise
**le moteur de marge existant** (`src/lib/analytics-margin.ts`) : même prorata de remise, même
`Decimal`, même règle `PAID` uniquement (`D7` de `P4.3`).

**D4 — Le journal d'audit est sur `/admin/audit`.** Le préfixe `/admin/*` exige déjà la permission
**`management`** (§16.11) : **aucun** amendement de routage, **aucune** modification de
`src/server/auth/permissions.ts`, **aucune** modification de `src/middleware.ts`. `/analytics` reste
`reports` (graphiques + exports). Justification : le journal d'audit est un instrument de
**sécurité** et de **gouvernance**, pas un rapport d'exploitation — le §12 le réserve à l'`ADMIN` et
au `MANAGER`, ce que `management` exprime exactement.

**D5 — Le journal est en LECTURE SEULE.** Aucune Server Action d'écriture, aucun `update`, aucun
`delete`, aucun `upsert` sur `AuditLog` (`SEC-01`). La page ne propose **aucune** action de
modification. **0 écriture** au total sur ce lot.

**D6 — Trois filtres, cumulables, appliqués CÔTÉ SERVEUR** : **utilisateur** · **action** ·
**période** (du / au). L'état des filtres est porté dans l'**URL** (partageable ; aucun identifiant
ni secret n'y figure). Le journal reste consultable **sans** filtre.

**D7 — Pagination CÔTÉ SERVEUR** (20 entrées par page), comme le reste du projet.

**D8 — `SEC-04` : le rapport hebdomadaire des anomalies est livré avec le journal.** La page
`/admin/audit` porte, en plus de la consultation, le **rapport des anomalies sur 7 jours
glissants** :
1. **écarts de caisse** — les shifts dont `cashDifference ≠ 0` sur la période ;
2. **annulations fréquentes par caissier** — nombre d'annulations par caissier ;
3. **remises excessives** — nombre de remises validées au-delà du seuil par le PIN Manager.

Le vocabulaire d'audit est celui du CDC v2.12 : les **annulations** sont les actions `CANCEL_SALE`
et `VOID_ITEM` ; les **remises excessives** sont les actions `OVERRIDE_DISCOUNT` (`RG-009` : remise
> 10 % validée par PIN Manager). **Le seuil « fréquent » est une constante documentée et testée** :
`ANOMALY_FREQUENCY_THRESHOLD = 3` occurrences sur 7 jours (précédent : `DEBT_DUE_SOON_DAYS` en
`P4.1`). Au-delà du seuil, le caissier est **signalé** ; en dessous, il apparaît **quand même** dans
la liste complète — **jamais** de silence trompeur (un caissier sous le seuil n'est pas « sain », il
est simplement **en dessous** du seuil d'alerte ; la distinction est **explicite** à l'écran et
lisible **sans la couleur**).

**D9 — L'export CSV est un VRAI FICHIER TÉLÉchargÉ.** Il est produit **côté serveur** (une Server
Action qui renvoie le contenu du fichier), puis téléchargé par le client. Format : **BOM UTF-8** (pour
Excel), séparateur **`;`** (Excel francophone), en-têtes de colonnes, une ligne par enregistrement.
Montants : **FCFA sans décimales**, séparateur de milliers **insécable** (`RG-029`), dans une colonne
montant et une colonne devise séparées. Nom de fichier : `kwame-<rapport>-<AAAA-MM-JJ>.csv`. Le CSV
respecte **exactement** les **filtres actifs** (journal : les filtres de `D6` ; rapport : la période
courante).

**D10 — L'export PDF passe par une VUE D'IMPRESSION.** Page dédiée `/analytics/print` (permission
`reports` **héritée** du préfixe `/analytics` — aucun amendement), affichant le rapport mis en page
pour l'impression, avec un bouton « Imprimer / Enregistrer en PDF » → `window.print()`.
**Aucun** générateur PDF côté serveur, **aucune** police embarquée, **aucune** dépendance
supplémentaire. Justification : un PDF généré côté serveur exige une police avec les accents
français (polices non disponibles hors ligne) et une bibliothèque lourde — pour un rapport que le
gérant veut **transmettre à son comptable**, la voie d'impression du navigateur produit le même
fichier (Android : Imprimer → Enregistrer en PDF) **sans** risque d'encodage. **Arbitrage à ratifier** :
une production PDF_native exigerait un actif police + un écrivain PDF → à traiter en `P6.1`/`P6.2` si
le terrain l'exige.

**D11 — Les graphiques sont étiquetés en clair.** Chaque graphique porte un `aria-label` et un
**résumé textuel** ; les chiffres sont **déjà** dans les cartes numériques de `P4.3` (le graphique
n'est jamais la seule voie d'accès à l'information). L'information reste lisible **sans la couleur**
(`NFR-07`, `D19` de `P4.3`).

**D12 — i18n.** Deux namespaces : `analytics` étendu (graphiques, exports) et **`audit`** (nouveau).
FR/EN **strictement** parallèles. **Format canonique** des deux catalogues **préservé** :
`JSON.stringify(…, null, 2) + "\n"`, LF seul, saut de ligne final, aucune tabulation (un test le
vérifie déjà — ne le casse pas).

**D13 — Périmètre des exports.** Trois exports CSV : le **rapport du tableau de bord** (CA jour /
semaine / mois, marges, pertes, top 5, dettes, écarts de caisse), le **journal d'audit** filtré, et
le **rapport des anomalies**. Aucun autre contenu exporté.

**D14 — Aucune donnée sensible exportée.** Ni PIN, ni mot de passe, ni hash d'identifiant : le
journal ne contient que des détails en **liste blanche** (`SEC-01`).

**D15 — La période du rapport est celle du dashboard.** Le rapport exporté est celui affiché à
l'écran : **jour / semaine / mois** en simultané, plus le **mois courant** pour les charges, les
pertes et le bénéfice net.

**D16 — Aucune régression.** Le dashboard de `P4.3` reste **identique** en valeurs (sa preuve `P43`
**7/7** doit rester verte, y compris le cas (g) « 0 écriture ») ; les preuves `P43BIS`, `P42C`,
`P42A`, `P41`, `P41BIS`, `P38C`, `P38B` restent vertes.

## 3. Tests attendus

- **domaine** (`src/lib/__tests__/p44-domain.test.ts`) : sérialisation **CSV** (échappement des
  séparateurs, guillemets et retours à la ligne ; BOM ; séparateur `;` ; format `RG-029`) ·
  construction de la **série journalière** du CA (bornes, jours sans vente = 0) · agrégation des
  **marges par catégorie** (prorata) · **seuil d'anomalie** (3 occurrences sur 7 jours) · filtres
  du journal (cumulables, bornes de dates).
- **service** (`src/lib/__tests__/p44-service.test.ts`) : lecture du journal **sans écrire**
  (**0** ligne, **0** audit) · pagination serveur · filtres appliqués **côté serveur** · rapport
  d'anomalies (les 3 familles) · agrégats par catégorie · sérialisation CSV **en base** (le serveur
  produit le fichier).
- **preuve HTTP opt-in** `P44_HTTP_PROOF=1` :
  (a) `/admin/audit` répond **200** en `ADMIN`/`MANAGER` et **403** pour un profil sans
  `management` ;
  (b) les **filtres** (utilisateur / action / période) **restringent** réellement la liste ;
  (c) l'export CSV **télécharge** un fichier dont le **contenu** correspond exactement aux
  filtres actifs ;
  (d) le journal est **non modifiable** : **0** écriture, **0** `update`/`delete` sur `AuditLog` ;
  (e) les **3 graphiques** sont présents dans le HTML rendu et leurs **données** sont correctes ;
  (f) `/analytics/print` répond **200** et propose l'impression.
- **non-régression** : `P43` (7/7) · `P43BIS` (6/6) · `P42C` (6/6) · `P42A` (5/5) · `P41` (6/6) ·
  `P41BIS` (5/5) · `P38C` (7/7) · `P38B` (5/5) · reçu de vente **783 octets**.

## 4. Dépendances livrées

`P4.3` (dashboard, agrégats, moteur de marge, `src/server/analytics/**`) · `P4.3 bis`
(contre-passation — les agrégats excluent les dépenses annulées) · `P3.8a`/`P3.8b` (ventes,
`SaleItem.unitCost` figé, `PaymentDetail`) · `P3.5` (shifts, `Shift.cashDifference`) · `P1.4`/`P1.7`
(session, permissions, `AuditLog`).

## 5. Périmètre

**Écriture autorisée** : `src/app/(admin)/admin/audit/**` · `src/app/analytics/**` ·
`src/components/analytics/**` · `src/components/audit/**` · `src/server/analytics/**` ·
`src/server/audit/**` · `src/lib/analytics-*.ts` · `src/lib/audit-*.ts` ·
`src/lib/__tests__/p44-*.test.ts` · `locales/fr.json` et `locales/en.json` (namespaces
**`analytics`** et **`audit`** uniquement).

**Interdit** : `prisma/**` (aucune migration, aucun changement de schéma) · `scripts/**` ·
`src/server/cash/**` · `src/server/sales/**` · `src/server/stock/**` · `src/app/(pos)/**` ·
`src/components/pos/**` · `src/lib/pos-*.ts` · `src/middleware.ts` · `src/server/auth/**` ·
`src/lib/**` hors `analytics-*` / `audit-*` / `customers-*` · `package.json` (Recharts est **déjà**
installé) · documents contractuels · `PLAN.md` · `SUIVI.md` · `AGENTS.md` · `vitest.config.ts`.

**Imports en lecture seule explicitement consentis** : `src/lib/customers-debts.ts`,
`src/lib/format.ts`, `src/server/cash/shifts.ts`, `src/server/expenses/service.ts`.

**Dépôts partagés** : si tu dois modifier `src/lib/shell/navigation.ts`,
`src/components/shell/nav-icons.tsx`, `src/lib/__tests__/shell-navigation.test.ts`,
`src/lib/__tests__/i18n.test.ts` ou `src/lib/__tests__/p41-service.test.ts` — **tu t'arrêtes et tu le
signales** dans ton rapport ; ces dépôts ne sont pas les tiens.

Si tu dois **modifier** un autre fichier : **tu t'arrêtes et tu le signales** (partie 3 du rapport).

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0 occurrence**) · `npm run db:verify` (**137/137** — doit rester
inchangé) · parité i18n (strictement FR = EN) · format **canonique** des deux catalogues ·
preuve `P44` (opt-in) · non-régression (liste du §3).

> **Protocole** : après `npm run build`, **redémarrer le serveur** (`npm run start` en tâche de fond ;
> `.opencode/serve.sh` arrête `next-server` **et** `next start`, puis attend le HTTP 200). Après
> **tout** `npm run db:reset`, **redémarrer le serveur** (le plan cache PostgreSQL est invalidé).
> Les preuves se rejouent **une par une** (elles partagent la base).

## 7. Rapport (4 parties)

1. **Traçabilité** : `FCT-803` `FCT-804` `FCT-805` `SEC-04` `SEC-01` `RG-029` `I18N-03` `I18N-04`
   `NFR-03` `NFR-06` `NFR-07` → `fichier:ligne` → implémentation, + conformité `D1`→`D16` point par
   point.
2. **Commandes exécutées et résultats chiffrés** (dont le déroulé des tests et un **extrait réel**
   du CSV produit).
3. **Écarts et points à valider** restants (ou « aucun ») — en reprenant explicitement les
   arbitrages à ratifier de `D8` (seuil d'anomalie) et `D10` (PDF par la voie d'impression).
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`.
