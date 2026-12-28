# Amendement CDC — `v2.36` — le seed n'amorce **aucun produit**

> Dépôt de l'architecte (`.opencode/`). **Le CDC n'est PAS modifié** : ces hunks sont
> soumis à **ratification humaine** ; ils ne seront appliqués à `CAHIER_DES_CHARGES.md`
> qu'après validation explicite.

---

## 0. Mandat

Le chef de projet a demandé (27/12/2026) : « *Je veux que tu amorces la base de données en
supprimant tous les produits de la BD car l'admin les ajoutera* ».

**Nature de l'amendement** : documentation seule.
**Aucune** exigence (`RG-`, `FCT-`, `NFR-`, `UI-`, `I18N-`, `SEC-`, `CTX-`) n'est créée, modifiée ou
supprimée · **aucun** compteur d'exigences n'est modifié · **aucun** critère `AC-xx` n'est touché ·
**aucun** changement de schéma (`§12` intact) · **aucune** renumérotation de section.

> ⚠️ **Conséquence de recette à trancher** : le **scénario du reçu de référence**
> (`TEMPLATE_RECU.md`, § 14.8) et les preuves de catalogue reposent sur le **catalogue de
> démonstration**. Ce catalogue **n'est plus amorcé** par le seed : il est **chargé à la
> demande** (`npm run db:seed:demo`) et **purgé** ensuite (`npm run db:purge-demo`).

---

## 1. Hunks

### Hunk 1 — en-tête + historique des révisions

**Avant**

```
# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.35 CONSOLIDÉE & COMPLÈTE
```

```
| **Version** | **2.35** — Consolidée, Complète & Valide |
```

**Après**

```
# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.36 CONSOLIDÉE & COMPLÈTE
```

```
| **Version** | **2.36** — Consolidée, Complète & Valide |
```

**Ligne ajoutée** en tête de l'historique des révisions (6 colonnes, dans l'ordre du tableau) :

```
| **2.36** | 27/12/2026 | **Le seed n'amorce aucun produit — le catalogue est saisi par le gérant** | Le chef de projet a demandé (27/12/2026) : « *je veux que tu amorces la base de données en supprimant tous les produits de la BD car l'admin les ajoutera* ». Le § 14 prescrivait un jeu de démonstration de **20 produits** et **7 lots** : le seed amorçait donc de la **marchandise fictive** dans une base destinée à la production — la même objection qui avait fait retirer les **clients**, les **fournisseurs** et leurs dettes (amendement `v2.35`). Le seed n'amorce désormais **aucun produit** et **aucun lot** : l'amorçage installe l'**état de production** de la boutique (5 catégories, 3 comptes, 21 permissions, 1 caisse, les réglages, 3 charges) et le **catalogue est saisi par le gérant** dans l'application (écran `/inventory`, `FCT-502`). Les **20 produits** et les **7 lots** ne sont pas perdus : ils sont le **référentiel de la recette** (scénario du reçu de référence `TEMPLATE_RECU.md`, § 14.8) et sont **isolés** dans un module pur (`prisma/data/demo-catalogue.ts`), **chargé à la demande** (`npm run db:seed:demo`) et **purgé** ensuite (`npm run db:purge-demo`). Le contrôle `db:verify` vérifie désormais l'**état de production** (**86** contrôles, dont « *aucun produit amorcé* ») ; les contrôles propres au catalogue de démonstration sont **moved** dans `npm run db:verify:demo` (**20** contrôles). Le nombre de contrôles `db:verify` **change** (138 → 86) : c'est le seul compteur du projet qui bouge avec le contenu du seed. Les paragraphes `§14.5`, `§14.8` et `§14.9` sont amendés, ainsi que le principe 1 de `§14.1` — **aucune** section n'est supprimée ni renumérotée, **aucun** renvoi interne n'est cassé | `§14.1` `§14.5` `§14.8` `§14.9` `FCT-502` `FCT-505` `RG-002` `RG-005` `RG-006` `RG-007` | **Documentation seule** — **aucune** exigence nouvelle, modifiée ou supprimée (**138** exigences, **16** `AC` **inchangés**, aucun verdict touché) ; **aucun** changement de schéma (`§12` intact, Prisma **v2.15**, `AuditLog` append-only) ; **aucune** section existante n'est renumérotée ; le **scénario de recette** (`§14.8`) reste jouable — il **charge** le catalogue de démonstration avant de jouer |
```

### Hunk 2 — `§14.1` principe 1

**Avant**

```
| 1 | Le seed reproduit **exactement** le scénario du reçu de référence (`TEMPLATE_RECU.md`, §14.8) |
```

**Après**

```
| 1 | Le seed reproduit **exactement** le scénario du reçu de référence (`TEMPLATE_RECU.md`, §14.8) — **catalogue de démonstration compris** : le seed de production n'amorce **aucun produit** (§14.5) ; le catalogue de démonstration est **chargé à la demande** (`npm run db:seed:demo`) par la recette, puis **purgé** (`npm run db:purge-demo`) |
```

### Hunk 3 — `§14.5` Produits

**Avant**

```
### 14.5. Produits (20)

> `Coût` = `costPrice`, `Détail` = `sellPrice`, `Gros` = `wholesalePrice`,
> `Seuil` = `wholesaleMinQty`, `Stock` = `currentStock`, `Alerte` = `alertThreshold`.
> Les quantités décimales sont autorisées (`RG-014`) : les produits vendus au kilo sont en `kg`.
```

**Après**

```
### 14.5. Produits (0 amorcés — le catalogue de démonstration est chargé à la demande)

> Le seed d'amorçage n'amarce **aucun produit** : le catalogue de la boutique réelle est
> **saisi par le gérant** dans l'application (`FCT-502`, écran `/inventory`). L'amorçage
> installe l'**état de production** de la boutique — 5 catégories, 3 comptes, 21 permissions,
> 1 caisse, les réglages et 3 charges.
>
> Les **20 produits** et les **7 lots** du tableau ci-dessous sont le **référentiel de la
> recette** : ils sont **isolés** dans un module pur (`prisma/data/demo-catalogue.ts`) et
> **chargés à la demande** — `npm run db:seed:demo` les installe (idempotent, upsert par
> code-barres), `npm run db:purge-demo` les retire (la purge ne touche **jamais** un produit
> saisi par le gérant). Le contrôle propre au catalogue est `npm run db:verify:demo`.
>
> `Coût` = `costPrice`, `Détail` = `sellPrice`, `Gros` = `wholesalePrice`,
> `Seuil` = `wholesaleMinQty`, `Stock` = `currentStock`, `Alerte` = `alertThreshold`.
> Les quantités décimales sont autorisées (`RG-014`) : les produits vendus au kilo sont en `kg`.
```

> Le **tableau des 20 produits**, les **7 lots** et la relation carton → détail sont
> **conservés tels quels** (ils décrivent le catalogue de démonstration).

### Hunk 4 — `§14.8` scénario de démonstration

**Avant** (note déjà ajoutée par l'amendement `v2.35`)

```
> Le scénario suppose **un client** (vente à Points fidélité) : le seed n'en amorce aucun
> (§14.6) — la recette le **crée** au préalable (nom, téléphone, langue préférée, plafond
> de crédit). Les montants, eux, sont **inchangés** : le reçu de référence
> (`TEMPLATE_RECU.md`) reste reproduit au FCFA près.
```

**Après**

```
> Le scénario suppose **un client** (vente à Points fidélité) : le seed n'en amorce aucun
> (§14.6) — la recette le **crée** au préalable (nom, téléphone, langue préférée, plafond
> de crédit). Il suppose aussi le **catalogue de démonstration** : le seed n'amorce aucun
> produit (§14.5) — la recette le **charge** (`npm run db:seed:demo`) avant de jouer le
> scénario, puis le **purge** (`npm run db:purge-demo`). Les montants, eux, sont
> **inchangés** : le reçu de référence (`TEMPLATE_RECU.md`) reste reproduit au FCFA près.
```

### Hunk 5 — `§14.9` comptage

**Avant**

```
| Comptage produits | 20 produits, 5 catégories, **0 fournisseur, 0 client**, **3 utilisateurs** |
```

**Après**

```
| Comptage produits | **0 produit**, 5 catégories, **0 fournisseur, 0 client**, **3 utilisateurs** |
```

> Les contrôles du catalogue de démonstration sont dans `npm run db:verify:demo`
> (**20** produits, 5 catégories, **7** lots) ; `npm run db:verify` contrôle l'état de
> production (**86** contrôles).

---

## 2. Ce que l'amendement **ne** touche pas

| Élément | Statut |
| :--- | :--- |
| `§12` (schéma Prisma v2.15) | **inchangé** |
| `§14.2` utilisateurs · `§14.3` catégories · `§14.4` permissions | **inchangés** |
| `§14.6` clients · `§14.7` dépenses · `§14.10` fournisseurs | **inchangés** |
| `§14.5` tableau des 20 produits, 7 lots, relation carton → détail | **conservés tels quels** (ils décrivent le catalogue de démonstration) |
| `§14.8` montants du reçu de référence | **inchangés** (une note change) |
| `§15` / `CRITERES_ACCEPTATION.md` | **inchangés** — aucun `AC-xx` validé ni coché par l'architecte |
| `§16` feuille de route | **inchangé** |
| Compteurs d'exigences (**138**) et d'`AC` (**16**) | **inchangés** |

---

## 3. Contrôles à rejouer **après** application de l'amendement

```
npx tsc --noEmit          # 0 erreur
npm run lint              # 0 avertissement
npm run build             # build sans erreur
npx prisma validate       # 0 erreur
npm run db:seed           # idempotent, 2e exécution sans doublon
npm run db:verify         # 86/86 — état de production
npm run db:seed:demo      # charge le catalogue de démonstration
npm run db:verify:demo    # 20/20
npm run db:purge-demo     # purge le catalogue de démonstration
npm run db:verify         # 86/86 — retour à l'état de production
npm test                  # 1593 verts / 0 échec
npm run quality:all       # 0 anomalie
```
