# Amendement CDC — `v2.35` — seed d'amorçage sans données de tiers

> Dépôt de l'architecte (`.opencode/`). **Le CDC n'est PAS modifié** : ces hunks sont
> soumis à **ratification humaine** ; ils ne seront appliqués à `CAHIER_DES_CHARGES.md`
> qu'après validation explicite.

---

## 0. Mandat

Le chef de projet a demandé (26/12/2026) de **supprimer les données fournisseurs et clients**
du seed d'amorçage. La demande est **appliquée au code** (`prisma/seed.ts`,
`scripts/verify-db.ts`) ; elle touche **4 paragraphes contractuels** du § 14, qui
décrivent encore le jeu de démonstration supprimé.

**Nature de l'amendement** : documentation seule.
**Aucune** exigence (`RG-`, `FCT-`, `NFR-`, `UI-`, `I18N-`, `SEC-`, `CTX-`) n'est créée,
modifiée ou supprimée · **aucun** compteur d'exigences n'est modifié · **aucun** critère
`AC-xx` n'est touché · **aucun** changement de schéma (`§12` intact) · **aucune** renumérotation
de section (les `§14.6` et `§14.10` **restent** en place : ils sont cités ailleurs).

---

## 1. Hunks

### Hunk 1 — en-tête + historique des révisions

**Avant**

```
# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.34 CONSOLIDÉE & COMPLÈTE
```

```
| **Version** | **2.34** — Consolidée, Complète & Valide |
```

**Après**

```
# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.35 CONSOLIDÉE & COMPLÈTE
```

```
| **Version** | **2.35** — Consolidée, Complète & Valide |
```

**Ligne ajoutée** en tête de l'historique des révisions (6 colonnes, dans l'ordre du tableau) :

```
| **2.35** | 26/12/2026 | **Seed d'amorçage sans données de tiers** | Le chef de projet a demandé (26/12/2026) de retirer du **seed d'amorçage** les données **fournisseurs** et **clients** : le jeu de démonstration amorçait 4 fournisseurs (avec leur **solde d'ouverture** en `SupplierDebt`) et 6 clients (avec 4 dettes), c'est-à-dire des **données financières fictives** dans une base destined à la production. Le seed n'amorce désormais **aucun tiers** : ni fournisseur, ni client, ni dette client, ni dette fournisseur — les produits restent sans fournisseur (`Product.supplierId` **nul** par construction) ; le catalogue, les lots, les dépenses, la caisse et la matrice de permissions sont **inchangés**. Le même jour, le chef de projet a demandé de réduire le jeu de comptes à **un compte par rôle** (`ADMIN`, `MANAGER`, `CASHIER`) : le **4ᵉ** compte amorce (un second `CASHIER`, de langue **EN**) est retiré — le seed amorce désormais **3** utilisateurs au lieu de **4**. La **bascule FR/EN** reste vérifiable par le sélecteur de langue permanent (`CTX-07`), et non par un compte de démonstration. Les paragraphes contractuels qui décrivaient le jeu supprimé sont amendés (`§14.1` principe 4 et 7, `§14.2`, `§14.6`, `§14.8`, `§14.9`, `§14.10`) ainsi que la checklist du point de validation `P1` (`§16`) — **aucune** section n'est supprimée ni renumérotée, **aucun** renvoi interne n'est cassé. Le contrôle `db:verify` passe de 138 à **101** contrôles : les contrôles **de données** (4 fournisseurs · 6 clients · 4 dettes · grand livre réconcilié par fournisseur nommé) deviennent des contrôles **d'invariant structurel** (agrégat réconcilié avec le grand livre pour **tout** fournisseur présent · aucune dette orpheline · statut de dette cohérent avec son règlement · dettes clients et dettes fournisseurs disjointes) — **aucun** invariant métier n'est perdu ; le compte `CASHIER` EN retiré est remplacé, dans la preuve de bascule de caissier (`FCT-103`), par une **fixture** créée et supprimée par le test lui-même | `§14.1` `§14.2` `§14.6` `§14.8` `§14.9` `§14.10` `§16` `FCT-101` `FCT-106` `FCT-107` `FCT-601` `FCT-603` `FCT-701` `FCT-704` `FCT-705` `RG-018` `RG-030` `I18N-03` `CTX-07` | **Documentation seule** — **aucune** exigence nouvelle, modifiée ou supprimée (**138** exigences, **16** `AC` **inchangés**, aucun verdict touché) ; **aucun** changement de schéma (`§12` intact, Prisma **v2.15**, `AuditLog` append-only) ; **aucune** section existante n'est renumérotée ; les **deux** paragraphes `§14.6` / `§14.10` **subsistent** (leur contenu change, leur numéro ne bouge pas) ; le **scénario de recette** (`§14.8`) reste jouable : il crée le client dont il a besoin avant de jouer le scénario |
```

### Hunk 2 — `§14.1` principes 4 et 7

**Avant** (principe 4)

```
| 4 | Les stocks, lots et dettes sont initialisés à des valeurs réalistes pour un quartier au Cameroun |
```

**Après**

```
| 4 | Les stocks et lots sont initialisés à des valeurs réalistes pour un quartier au Cameroun — **aucune dette ni donnée de tiers n'est amorcée** (ni client, ni fournisseur, ni dette client, ni dette fournisseur) : les tiers sont saisis dans l'application (`FCT-601`, `FCT-701`) |
```

**Avant** (principe 7)

```
| 7 | Les **clients ont des langues préférées distinctes** pour tester la relance bilingue (`I18N-03`) |
```

**Après**

```
| 7 | Le **seed n'amorce aucun client** : la relance bilingue (`I18N-03`, `FCT-705`) se vérifie sur un client **créé pour la recette**, dont la langue préférée est choisie à la saisie |
```

### Hunk 3 — `§14.6` Clients

**Avant**

```
### 14.6. Clients (6)

| Nom | Téléphone | Quartier | Langue | Plafond | Points | Dette en cours |
| :--- | :--- | :--- | :---: | ---: | ---: | ---: |
| Marthe Ngo Bassong | 677 11 22 33 | Bamboushe | FR | 50 000 | **36** | 12 000 |
| Jean Tchoumi | 699 44 55 66 | Bonapriso | EN | 100 000 | 12 | 0 |
| Awa Fotso | 678 77 88 99 | Mvan | FR | 30 000 | 3 | 8 500 |
| Paul Etoga | 690 12 34 56 | Bonamoussadi | EN | 80 000 | 25 | 35 000 |
| Clarisse Mengue | 655 00 11 22 | Akwa | FR | 50 000 | 5 | 0 |
| Ibrahim Sali | 694 44 55 66 | Makepe | EN | 25 000 | 0 | 22 000 |

> La moitié des clients ont `preferredLang = EN` → la relance WhatsApp est automatiquement
> rédigée en anglais (`I18N-03`, `FCT-705`).
```

**Après**

```
### 14.6. Clients (0 — aucun client amorcé)

> Le seed d'amorçage ne crée **aucun client** : les clients, leurs plafonds de crédit
> (`FCT-701`), leurs dettes et leurs points de fidélité sont saisis dans l'application.
> La base démarre donc avec **0** client et **0** dette client — le carnet de dettes
> (`FCT-704`) et la relance WhatsApp (`FCT-705`) s'exercent sur les clients **réellement
> enregistrés** par le gérant, dont la langue préférée est choisie à la saisie
> (`I18N-03`).
```

### Hunk 4 — `§14.8` scénario de démonstration (ligne fidélité)

**Avant**

```
| Points fidélité | ⌊11 500 / 1 000⌋ = 11 (client à 36 → 47) | +11 |
```

**Après**

```
| Points fidélité | ⌊11 500 / 1 000⌋ = 11 (client de recette créé pour le scénario : 0 → 11) | +11 |
```

**Après** (note ajoutée en tête du `§14.8`, après la ligne « Le jeu de données est calibré… »)

```
> Le scénario suppose **un client** (vente à Points fidélité) : le seed n'en amorce aucun
> (§14.6) — la recette le **crée** au préalable (nom, téléphone, langue préférée, plafond
> de crédit). Les montants, eux, sont **inchangés** : le reçu de référence
> (`TEMPLATE_RECU.md`) reste reproduit au FCFA près.
```

### Hunk 5 — `§14.9` comptage

**Avant**

```
| Comptage produits | 20 produits, 5 catégories, 4 fournisseurs, 6 clients, 4 utilisateurs |
```

**Après**

```
| Comptage produits | 20 produits, 5 catégories, **0 fournisseur, 0 client**, 4 utilisateurs |
```

### Hunk 6 — `§14.10` Fournisseurs

**Avant**

```
### 14.10. Fournisseurs (4)

| Nom | Téléphone | Contact | Dette initiale |
| :--- | :--- | :--- | ---: |
| Grossiste Épicerie du Centre | 677 00 11 22 | M. Etoga | 0 |
| SODIPRA Distribution | 699 44 55 66 | Mme Kamdem | 125 000 |
| Minoterie de la Sanaga | 678 77 88 99 | M. Tchoupo | 0 |
| Boissons Nyong & Fils | 690 12 34 56 | Mme Eyenga | 48 500 |
```

**Après**

```
### 14.10. Fournisseurs (0 — aucun fournisseur amorcé)

> Le seed d'amorçage ne crée **aucun fournisseur** : les fournisseurs (`FCT-601`), leurs
> **soldes d'ouverture** et leurs dettes (`FCT-603`, `RG-030`) sont saisis dans
> l'application. La base démarre donc avec **0** fournisseur et **0** dette fournisseur —
> le grand livre des dettes fournisseurs reste **pleinement fonctionnel** (il se remplit à la
> réception des bons de commande et au règlement des dettes).
>
> Les **produits** amorcés (§14.5) sont **sans fournisseur** (`Product.supplierId` nul) :
> le fournisseur d'un produit est renseigné par le gérant.
```

### Hunk 6 bis — `§14.2` utilisateurs (3 comptes, un par rôle)

**Avant**

```
| Rôle | Nom | Identifiant | PIN démo | Mot de passe démo | Langue |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `ADMIN` | Admin Kwamé | `admin@kwame.cm` | `1234` | `Admin@2026` | FR |
| `MANAGER` | Marie Fotso | `marie@kwame.cm` | `1111` | — | FR |
| `CASHIER` | Jean Bikoi | `jean@kwame.cm` | `2222` | — | FR |
| `CASHIER` | Awa Njoya | `awa@kwame.cm` | `3333` | — | EN |
```

**Après**

```
| Rôle | Nom | Identifiant | PIN démo | Mot de passe démo | Langue |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `ADMIN` | Admin Kwamé | `admin@kwame.cm` | `1234` | `Admin@2026` | FR |
| `MANAGER` | Marie Fotso | `marie@kwame.cm` | `1111` | — | FR |
| `CASHIER` | Jean Bikoi | `jean@kwame.cm` | `2222` | — | FR |
```

**Note ajoutée** après le tableau

```
> Le seed amorce **un compte par rôle** (`ADMIN` · `MANAGER` · `CASHIER`) : les autres
> employés sont créés dans l'écran « Utilisateurs / employés » (`FCT-107`→`FCT-113`, §16.11).
> La **bascule FR/EN** se vérifie par le sélecteur de langue permanent de l'interface
> (`CTX-07`, `I18N-01`) — elle ne dépend d'aucun compte de démonstration.
```

### Hunk 5 bis — `§14.9` comptage (utilisateurs)

**Avant**

```
| Comptage produits | 20 produits, 5 catégories, 4 fournisseurs, 6 clients, 4 utilisateurs |
```

**Après**

```
| Comptage produits | 20 produits, 5 catégories, **0 fournisseur, 0 client**, **3 utilisateurs** |
```

### Hunk 8 — `§16` point de validation `P1` (checklist)

**Avant**

```
- [ ] Connexion PIN fonctionnelle pour les 4 utilisateurs du seed, en FR et en EN
```

**Après**

```
- [ ] Connexion PIN fonctionnelle pour les 3 utilisateurs du seed (1 `ADMIN` · 1 `MANAGER` · 1 `CASHIER`) · bascule FR/EN vérifiée par le sélecteur de langue (`CTX-07`)
```

### Hunk 7 (borné) — commentaire de schéma `§12`

`prisma/schema.prisma` est le **verbatim** du bloc Prisma de `§12` : le commentaire
suivant y est présent **deux fois** (CDC et schéma).

**Avant**

```
// `purchaseOrderId` est nul pour un solde d'ouverture (seed §14) ; il est
// unique sinon : une réception de bon n'ouvre qu'une dette.
```

**Après**

```
// `purchaseOrderId` est nul pour une dette d'ouverture (créée à la création
// du fournisseur, `FCT-601`) ; il est unique sinon : une réception de bon
// n'ouvre qu'une dette.
```

> Modification **commentaire seule** : **aucune** migration, **aucun** changement de
> schéma (`prisma validate` reste à 0 erreur).

---

## 2. Ce que l'amendement **ne** touche pas

| Élément | Statut |
| :--- | :--- |
| `§12` (schéma Prisma v2.15) | **inchangé** (hors commentaire, hunk 7) |
| `§14.3` catégories · `§14.4` permissions | **inchangés** |
| `§14.5` produits (20) et lots (7) | **inchangés** (seule la **mention** `§14.10` change : les produits sont sans fournisseur) |
| `§14.7` dépenses (3) | **inchangé** |
| `§14.8` montants du reçu de référence | **inchangés** (une seule ligne de commentaire change) |
| `§14.2` utilisateurs | **amendé** — **3** comptes au lieu de **4** (un par rôle) — le **4ᵉ** compte (`CASHIER` EN) est retiré ; les exigences `FCT-101`→`FCT-113` sont **inchangées** |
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
npm run db:verify         # 101/101
npm test                  # 1593/1593
npm run quality:all       # 0 anomalie
```
