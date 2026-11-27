# Sous-lot `P6.2 bis` — **Écran `/debts`** (route contractuelle sans page)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P6.2 bis` (phase 6 — Recette, durcissement & livraison) — **lot de correction**, inséré entre `P6.2` et `P6.3`
- **Intitulé** : création de l'écran `/debts` — **la route contractuelle existe, la page n'existe pas**
- **Agent responsable** : `p4-client`
- **Livrables CDC** : **4.3** (vue dettes) · **1.6** (rôles et routes protégées)
- **Exigences exactes** : `FCT-105` `FCT-703` `RG-018` `RG-029` `RG-014` `UI-07` `NFR-03` `NFR-07` `SEC-05` `I18N-03`
- **Dépendances** : `P6.2` ✅ (commit `f894b72`) · `P4.1` ✅ (vue dettes livrée) · `P2.4` ✅

### Le défaut que tu corriges (constaté **en exécution**, pas déduit)

`GET /debts` avec une session authentifiée (`CASHIER` PIN 2222, `ADMIN` PIN 1234) répond **404**.
La route `/debts` est pourtant :
- **contractuelle** — `FCT-105` : « Routes protégées par middleware : `/pos`, `/debts` (tous) » ; tableau de rattachement `§16.11` : `/debts` → permission `debts` ;
- **protégée par le middleware** — `src/server/auth/permissions.ts` : `{ prefix: "/debts", capability: "debts" }` ;
- **pointée par la barre basse mobile** (`UI-07`) — entrée « Dettes » → `href="/debts"`, `capability: "debts"`, groupe `primary`.

Mais **aucun `page.tsx`** n'existe pour elle : le build ne génère pas la route (23 routes, `/debts` **absente**).

**Consigné sous `AN-P6.2-3`** — `docs/RECETTE.md` § 4.2 et `docs/DURCISSEMENT.md` § 3.

### Ce que le projet a DÉJÀ fait pour toi

- `P4.1` a livré la **vue dettes** : `CustomerDebtsPanel` (liste triable 🟢/🟡/🔴, relance WhatsApp, encaissement de remboursement) + `CreditGaugeView` (jauge du plafond consommé, 3 états, motifs non-couleur) — **à `/customers`** ;
- `P4.2a` a livré le **remboursement partiel** de dette (statut `PARTIAL`, reçu `§13.4`) ;
- `P4.2b` a livré la **relance WhatsApp** bilingue (lien `wa.me` composé **côté serveur**) ;
- `P3.7` a livré le **plafond de crédit** et son blocage (`RG-015`).

**Ton travail n'est donc pas de construire un métier : c'est de faire exister la route, proprement, sans rien réimplémenter.**

## 2. Ce que tu dois produire — **4 livrables**

### Livrable 1 — `src/app/(admin)/debts/page.tsx` : la page

- **Rendu dynamique** (`export const dynamic = "force-dynamic"`) : la page dépend de la session et de l'état de la base.
- **Session** : `auth()` → sans session, `redirect("/login?callbackUrl=/debts")`.
- **Défense en profondeur** : la permission `debts` est **déjà** appliquée par le middleware ; la page revérifie (`canViewCustomers(user.capabilities)` → sinon `redirect("/unauthorized")`) — **exactement** comme `/customers`.
- **Écritures** : la page ne fait **que lire**. Toute écriture passe par une Server Action existante (`recordDebtPaymentAction` pour le remboursement, `P4.2a`) — dont les permissions sont **revérifiées côté serveur** (`NFR-03`).
- **Contenu** : la **vue dettes** (`FCT-703`, CDC §4.3) — liste **triable** 🟢 En cours / 🟡 Échéance proche / 🔴 En retard + **jauge visuelle du plafond consommé**.
- **Tri dans l'URL** : l'état de tri vit dans l'URL (`?sort=…`), comme sur `/customers` (`D12` de `P4.1`) — le serveur renvoie la liste **ordonnée**.
- **Total des restes dus** affiché (`RG-029`, montants formatés par `formatFCFA()`).

### Livrable 2 — la jauge du plafond **dans la vue dettes**

`FCT-703` exige la « jauge visuelle du plafond consommé » **dans la vue dettes**. Aujourd'hui, la jauge n'existe que dans la **fiche client** (`/customers`). Il faut donc la **rendre disponible dans la vue dettes** :

- **côté serveur** : `listCustomerDebts` (`src/server/customers/service.ts`) doit exposer, pour chaque dette, la **jauge du client débiteur** — **encours total du client** (toutes ses dettes), **plafond de crédit**, et le niveau ;
- **réutilisation obligatoire** : `computeCreditGauge` (`src/lib/customers-debts.ts`) — **zéro réimplémentation** du calcul, **zéro** passage par un flottant (`RG-014` : le ratio est calculé en arithmétique entière `BigInt`) ;
- **côté interface** : `CreditGaugeView` (`src/components/customers/credit-gauge.tsx`) est **réutilisé tel quel** — aucune nouvelle jauge, aucun nouveau style.

> La jauge d'une dette reflète le **plafond consommé du client**, pas seulement le reste dû de la ligne : c'est le « plafond consommé » de `RG-015` — **identique** à la jauge de la fiche client.

### Livrable 3 — la navigation de tri, **paramétrée** (point de vigilance principal)

`CustomerDebtsPanel` navigue aujourd'hui vers **`/customers?sort=…`** via `buildCustomersHref` (`src/lib/customers-query.ts`). Sur `/debts`, le tri doit naviguer vers **`/debts?sort=…`** — sans quoi l'écran perd son état au premier changement de tri.

**Décision imposée** : le chemin de base est **paramétrable** (`basePath`), le composant reste **unique**. **La duplication du composant ou de la logique de tri est interdite** (`D1`).

> Vérifie aussi les **autres** liens produits par le panneau (lien vers la fiche client, lien de relance) : depuis `/debts`, ils doivent **rester corrects** et ne pas renvoyer vers une page incohérente.

### Livrable 4 — une **preuve HTTP** qui prouve l'existence de la route

`src/lib/__tests__/p62bis-http-proof.test.ts` (convention des autres preuves), activée par la variable d'environnement **`P62BIS_HTTP_PROOF=1`** :

| Cas | Assertion attendue |
| :--- | :--- |
| (a) | `GET /debts` **authentifié** → **200** (et **pas 404**) |
| (b) | Le **texte visible** de `/debts` porte la vue dettes : liste des dettes, **niveau de jauge**, et **total des restes dus** |
| (c) | `GET /debts` **sans session** → redirection vers `/login` |
| (d) | `GET /debts` avec une session **sans la permission `debts`** → **403** / `/unauthorized` |
| (e) | Le **tri** de la vue dettes agit : `?sort=amount` renvoie un **ordre différent** de `?sort=default` (l'ordre est **vérifié en base**, pas supposé) |

> La preuve doit être **dure** : elle échoue si la page **rebranche** (404), si la jauge **disparaît**, si le tri **ne change pas** l'ordre. Mutate si nécessaire, mutation retirée, état final vérifié (`git status`).

## 3. Décisions de l'architecte (`D1` → `D12`) — **imprératives**

**D1 — Tu réutilises, tu ne réimplémentes pas.** Le tri, le statut 🟢🟡🔴, le calcul de la jauge, le lien WhatsApp, le reçu de remboursement sont **déjà écrits et prouvés**. Tu les **composes** dans une nouvelle page. Toute copie de logique existante est un refus.

**D2 — Ton périmètre de dépôt.** Tu écris dans :
- `src/app/(admin)/debts/**` (**nouveau**),
- `src/components/customers/**`,
- `src/server/customers/**`,
- `src/lib/customers-*.ts` (`customers-debts`, `customers-query`, `customers-types`),
- `src/lib/__tests__/p62bis-*.test.ts` (**nouveau**),
- `locales/fr.json` + `locales/en.json` — **accord architecte accordé** pour ce lot, **namespace `customers` uniquement**, **parité stricte FR = EN** vérifiée (le test `i18n.test.ts` l'exige : **0** écart).

> Ces dépôts ont été **créés par `p4-client`** en `P4.1` (commit `22deb12`) : ils sont **tiers**. Tu n'écris **nulle part ailleurs**. En particulier : **pas** dans `src/lib/shell/navigation.ts` (déjà correct), **pas** dans `src/server/auth/permissions.ts` (déjà correct), **pas** dans `src/middleware.ts`, **pas** dans `prisma/**`, **pas** dans `scripts/**`, **pas** dans `docs/**`, **pas** dans `PLAN.md` / `SUIVI.md`.

**D3 — `/customers` ne doit pas régresser.** Les preuves `P41`, `P42A`, `P42B`, `P42C`, `P43`, `P43BIS`, `P44` doivent rester **vertes**. Si ton ajout de jauge modifie `/customers`, ce n'est acceptable que si c'est un **ajout cohérent** ; sinon, rends l'affichage de la jauge dans le panneau **conditionnel** (prop), `/customers` gardant son rendu **actuel**.

**D4 — Le lien de navigation vers la fiche client.** Depuis `/debts`, l'utilisateur doit pouvoir **ouvrir la fiche du client débiteur** (le carnet `/customers` garde le détail client : fidélité, historique, CRUD). Le lien doit donc **fonctionner** depuis `/debts` — et ne pas casser depuis `/customers`.

**D5 — Aucune nouvelle Server Action.** La page est un **écran de lecture**. Si tu Feministes une nouvelle Server Action, `npm run quality:security` la signale comme **hors inventaire** (contrôle n° 4) → **échec attendu**. Si une écriture est réellement nécessaire, **tu t'arrêtes** et tu le signales (fichier, ligne, correction minimale) — `D1` du `P6.2` s'applique.

**D6 — Le middleware fait foi, la page revérifie.** `/debts` → permission `debts` (`§16.11`). La page applique la **même** défense en profondeur que `/customers`. Pas de contournement, pas de page publique.

**D7 — Cibles tactiles ≥ 48 px, contrastes AA, information lisible sans la couleur.** Tu **réutilises** des composants déjà couverts par `npm run quality:a11y` → **0** anomalie attendue. Si tu crées un élément d'interface (bouton, champ, lien), il doit être conforme **sans exception**.

**D8 — Montants.** `RG-014` : les montants sont des **chaînes décimales exactes** en base et jusqu'à l'interface ; le formatage passe par `formatFCFA()` (`RG-029`). **Aucun** `Float`, **aucune** division flottante.

**D9 — i18n.** Tout texte utilisateur passe par `useTranslations` / `getTranslations`. Interface **et** contenu **en FR et EN** (`I18N-03`) — la namespace `customers` déjà existante est **réutilisée** ; n'ouvre **pas** une nouvelle namespace sauf nécessité **nommée** dans ton rapport.

**D10 — Zéro placeholder, zéro `// TODO`, zéro `FIXME`, zéro code mort** (`NFR-05`, `AC-14`). Toute **nouvelle** Server Action, fonction exportée ou constante doit être **réellement utilisée** : les exports morts sont un refus (`NFR-05`).

**D11 — Pas de changement de schéma.** `prisma/**` est hors de ton dépôt. Si le besoin dépasse le modèle existant, **tu t'arrêtes** et tu le signales.

**D12 — Rapport en 4 parties** (`AGENTS.md` §4) : ① tableau de traçabilité (`ID exigence` → `fichier:ligne` → ce qui est implémenté ou **prouvé**) · ② commandes exécutées et résultats **chiffrés** · ③ écarts et points à valider (gravité + propriétaire) · ④ non fait.

## 4. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` (**la route `/debts` doit apparaître** — **24** routes) · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0**) · `npm run quality:coverage` (**0 anomalie** — ne le casse pas) · `npm run quality:security` (**0 anomalie**) · `npm run quality:a11y` (**0 anomalie**) ·
`npm run db:verify` (**137/137**) · **ta preuve** `P62BIS_HTTP_PROOF=1` · **les preuves de non-régression** `P41_HTTP_PROOF=1`, `P42A_HTTP_PROOF=1`, `P42B_HTTP_PROOF=1`, `P42C_HTTP_PROOF=1`, `P43_HTTP_PROOF=1`, `P43BIS_HTTP_PROOF=1`, `P44_HTTP_PROOF=1`.

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`). Après **tout** `npm run db:reset`, **redémarrer** le serveur. Les preuves se rejouent **une par une** (`.opencode/replay-*.sh` ou `scripts/replay-preuves-http.sh`).

## 5. Points que tu dois **signaler** (sans les corriger)

1. `scripts/check-a11y.ts` porte le libellé **`/debts — carnet clients`** pour `customers-manager.tsx` — c'est **inexact** : ce composant se rend sur **`/customers`**. Le libellé sera corrigé par l'architecte. **Ne modifie pas ce fichier.**
2. `docs/COUVERTURE.md` (ligne `FCT-105`) et `docs/RECETTE.md` (`AN-P6.2-3`) mentionnent le 404 : l'architecte les mettra à jour à l'intégration. **Ne modifie pas `docs/**`.**

## 6. Rapport (4 parties)

1. **Tableau de traçabilité** : chaque exigence visée → `fichier:ligne` → ce qui est implémenté ou **prouvé**.
2. **Commandes et résultats chiffrés** : la liste complète, avec les chiffres.
3. **Écarts et points à valider** : avec gravité et propriétaire.
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le projet, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`, ne coche aucun `AC`.
