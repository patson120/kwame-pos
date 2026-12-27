# Brief — `p6-recette` — recalage documentaire de l'amendement CDC `v2.35`

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Livrable hors plan n° 2 : **recalage documentaire** après l'amendement CDC `v2.35`.

---

## 0. Mandat

Le **26/12/2026**, le chef de projet a demandé deux simplifications du **seed d'amorçage** :

1. **retirer les données fournisseurs et clients** (données financières fictives) ;
2. **réduire les comptes amorcés à un par rôle** : `ADMIN` · `MANAGER` · `CASHIER`.

L'**architecte** a appliqué le code et l'amendement **CDC `v2.35`** (documentation seule) —
commit **`41148ad`** (`feat(seed): amorçage sans données de tiers et un compte par rôle — FCT-601, FCT-701, FCT-103`).

**Ta tâche** : le **recalage documentaire** de `docs/**` (les dossiers de livraison décrivent
encore l'état du seed d'avant et le CDC `v2.34`).

> **Accord de dépôt explicite de l'architecte** : `docs/**` relève de `p6-recette`.
> **Aucun autre dépôt n'est touché** : ni `prisma/**`, ni `scripts/**`
> (`scripts/verify-db.ts` est le dépôt de l'architecte), ni `src/**`, ni `locales/**`,
> ni `package.json`, ni `PLAN.md`, ni `SUIVI.md`, ni les fichiers contractuels
> (`CAHIER_DES_CHARGES.md` · `CRITERES_ACCEPTATION.md` · `MASTER_PROMPT.md` · `TEMPLATE_RECU.md`).

---

## 1. État de référence (mesuré — ne pas réinventer)

| Élément | Avant | **Après** |
| :--- | :---: | :---: |
| Utilisateurs amorcés | 4 | **3** (`ADMIN` · `MANAGER` · `CASHIER`) |
| Clients amorcés | 6 | **0** |
| Dettes clients amorcées | 4 | **0** |
| Fournisseurs amorcés | 4 | **0** |
| Dettes fournisseurs amorcées | 2 | **0** |
| Contrôles `npm run db:verify` | 138 | **101** |
| Tests `npm test` | 1 593 | **1 593** (inchangé) |
| Produits / catégories / lots / dépenses / caisse / permissions | 20 / 5 / 7 / 3 / 1 / 21 | **inchangés** |

> Le compte `CASHIER` de langue **EN** (`awa@kwame.cm`, PIN `3333`) **n'est plus amorcé** :
> la bascule FR/EN se vérifie par le **sélecteur de langue permanent** (`CTX-07`).

**Amendement CDC `v2.35`** — documentation seule : `§14.1` (principes 4 et 7) · `§14.2` · `§14.6` ·
`§14.8` · `§14.9` · `§14.10` · checklist du point de validation `P1` (`§16`) · en-tête + ligne
d'historique. **0** exigence créée, modifiée ou supprimée · **0** compteur modifié ·
**0** renumérotation · **0** `AC` touché.

---

## 2. Travail demandé (borné à `docs/**`)

### 2.1 Renvois de version « courante » : `v2.34` → `v2.35`

Fichiers concernés (renvoi **courant** uniquement) : `docs/COUVERTURE.md` · `docs/DURCISSEMENT.md` ·
`docs/GESTION_CAISSES.md` · `docs/MIGRATION_CADRAGE.md` · `docs/MIGRATION_NEXT_16.md` ·
`docs/PERFORMANCE.md` · `docs/QUALITE.md` · `docs/RECETTE.md` · `docs/SIGNOFF.md`.

> ⚠️ **Les mentions HISTORIQUES sont conservées telles quelles** : un relevé daté reste vrai.
> Sont **historiques** et **ne bougent pas** : l'amendement `v2.34` lui-même (ligne d'historique du
> CDC, `docs/SIGNOFF.md` § 3.17, `docs/RECETTE.md` § 4.23 et § 5.10, et les récapitulatifs qui
> **racontent** ce recalage), l'amendement `v2.33` (25/12/2026), le design system `v2.32`
> (20/12/2026), les relevés datés du 12/12/2026. Seules les mentions qui désignent le CDC **en
> vigueur** passent à `v2.35`.

### 2.2 Faits de seed devenus faux

Recalcule **explicitement** toute affirmation documentaire qui porte sur :

- le **contenu du seed** (utilisateurs, clients, fournisseurs, dettes) ;
- le **nombre de contrôles `db:verify`** (138 → **101**) ;
- la **liste des comptes de démonstration** (`awa@kwame.cm` n'est plus amorcé) ;
- la **base de comparaison** des tests (relever les compteurs réels, ne pas les supposer) ;
- la **contenu du guide Vercel** déjà recalé par l'architecte (§ 7.1, § 7.2, § 7.3) : **ne pas le
  re-modifier**, seulement le vérifier.

> `README.md`, `docs/DEPLOIEMENT_VERCEL.md`, `AGENTS.md`, `MASTER_PROMPT.md`,
> `CRITERES_ACCEPTATION.md`, `SUIVI.md` et `CAHIER_DES_CHARGES.md` sont **déjà** à jour : **tu n'y
> touches pas**.

### 2.3 Entrées datées à ajouter

- `docs/RECETTE.md` : une nouvelle passe (§ 4.24) et un nouveau relevé (§ 5.11) — en suivant la
  structure et le niveau de détail des entrées **4.23** et **5.10** (ils décrivent l'amendement
  `v2.34` : nature, renvois recalés, qui, source, contrôles).
- `docs/SIGNOFF.md` : une nouvelle entrée § 3.18 — en suivant la structure de la § 3.17
  (« *consigné*, aucune réserve nouvelle »).

### 2.4 Interdits (absolus)

- **Aucun** verdict de critère `AC-xx` n'est modifié : **16** `AC` (**14 ✅** · **2 ⚠️** : `AC-01`,
  `AC-13`) restent **inchangés** — les **deux** réserves de terrain (`AC-01`, `AC-13`) restent
  **entières**.
- Le **bloc de signature § 7** de `docs/SIGNOFF.md` reste **INTACT** (aucune case cochée, aucun nom,
  aucune date, aucune signature).
- **Aucune** exigence (138) n'est créée, supprimée ou modifiée ; **aucun** renvoi de la matrice de
  couverture `docs/COUVERTURE.md` n'est touché (les exigences n'ont pas bougé).
- **Aucune** nouvelle fonctionnalité, **aucun** code de production.
- Zéro TODO/FIXME/placeholder ; TypeScript strict si tu écris du code (tu n'en écris pas).

---

## 3. Contrôles (rapporte les sorties réelles)

```
npx tsc --noEmit        # 0 erreur
npm run lint            # 0 avertissement
npm run quality:all     # exit 0 — les 8 garde-fous à 0
npm run quality:docs    # 0 anomalie
npm test                # 1593 verts / 0 échec
npm run db:verify       # 101/101
npm run db:seed         # idempotent (2e exécution sans doublon)
```

> `npm run db:reset` **rejoue le seed** : la base locale ne contient que les données du seed
> (0 vente, 0 trace d'audit) — c'est sans risque ici.

---

## 4. Rapport (les **4** parties, `AGENTS.md` § 4)

1. **Tableau de traçabilité** : fichier → ligne → fait recalé (avec l'**avant** et l'**après**).
2. **Commandes exécutées et résultats réels** (les 7 commandes ci-dessus).
3. **Écarts et points à valider** (ex. : une mention historique que tu as conservée, un compteur
   que tu as mesuré).
4. **Non fait et raison**.

**Aucun commit git** — l'architecte engage.
