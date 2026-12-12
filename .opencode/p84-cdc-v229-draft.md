# Projet d'amendement **CDC v2.29** — *Traçabilité de la décomposition de carton*

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **Amendement à ratifier par l'utilisateur** (point de validation du sous-lot `P8.4`).
> **Documentation seule** : **aucun** changement de schéma, **aucune** exigence nouvelle,
> **aucun** compteur global modifié (133 exigences · 16 `AC`).

## 1. Le fait

La **décomposition de carton** (`PACK_BREAKDOWN`) transforme un lot-parent en unités-détail,
dans un **autre** lot, avec **un autre** stock. Les **mouvements** de stock la portent (auteur,
horodatage, motif), mais elle **n'apparaissait pas** dans le **journal d'audit** — l'écran
`/admin/audit`, seule source de réponse à la question « *qui a décomposé quoi, quand et pourquoi ?* ».

C'était le **dernier ⚠️** de l'inventaire anti-fraude : toutes les autres opérations sensibles
étaient tracées, celle-ci seule ne l'était pas. `SEC-01` (complété par `v2.28`) visait les
**sorties**, les **corrections** et la **réception** de stock — la **transformation de la
composition** du stock n'y figurait pas.

`v2.28` avait **précisé** que la décomposition n'est **pas** une **entrée de valeur** : elle ne
modifie pas la valeur totale du stock et n'appelle donc **pas** d'entrée `STOCK_IN`. Cette
précision **reste vraie** — mais elle ne disait rien de la **traçabilité** propre de
l'opération : l'absence de trace n'était **pas** un choix, c'était un **défaut de conception**,
symétrique de celui que `v2.28` a corrigé pour la réception.

## 2. Les **4 hunks** à appliquer dans `CAHIER_DES_CHARGES.md`

### Hunk 1 — `§` tableau des amendements : **nouvelle ligne `2.29`**

À insérer dans le tableau d'historique des amendements, **juste après** la ligne `| **2.28** | 30/11/2026 | ... |` :

```
| **2.29** | 12/12/2026 | **Traçabilité des décomposition de carton** | La décomposition de carton (`PACK_BREAKDOWN`) transforme un lot-parent en unités-détail — dans un autre lot, avec un autre stock — et déplace donc de la marchandise. Ses **mouvements** de stock la portaient (auteur, horodatage, motif), mais elle **n'apparaissait pas** dans le journal d'audit : c'était le **dernier écart** de l'inventaire anti-fraude, symétrique de celui que `v2.28` avait corrigé pour la **réception**. La question du gérant — « qui a décomposé quoi, quand et pourquoi ? » — restait **sans réponse** dans l'écran `/admin/audit`. `FCT-503` et `RG-002` exigeaient la décomposition et son mouvement, sans rien dire de sa **traçabilité** | `SEC-01` `FCT-503` `RG-002` `RG-001` `NFR-03` | **Documentation seule** : ① `SEC-01` est complété — la journalisation inaltérable couvre désormais aussi la « **décomposition de carton** » ; ② `FCT-503` et `RG-002` reçoivent une **règle normative** : toute décomposition est tracée dans `AuditLog` **dans la même transaction** que les mouvements `PACK_BREAKDOWN` qu'elle produit (`RG-001`, `NFR-03`), et elle est **consultable** dans le journal d'audit (`FCT-805`) — « une décomposition n'est **jamais** une transformation de stock silencieuse » ; **une seule** trace par **opération** (jamais de doublon : une décomposition manuelle de **N** cartons produit **une** entrée, `packCount = N`), détail en **liste blanche** ; ③ **précision de périmètre** : la décomposition n'est **pas** une **entrée de valeur** — la précision de `v2.28` **reste vraie**, elle n'appelle donc **pas** d'entrée `STOCK_IN`, mais elle porte **sa propre** action **`STOCK_PACK_BREAKDOWN`** ; ④ la décomposition **déclenchée par une vente** est tracée **dans la transaction de la vente**, et son détail porte le `saleId` — la vente conserve **sa** trace propre (une vente, une trace de vente, **et** sa trace de décomposition) ; ⑤ **aucun changement de schéma** (le vocabulaire des actions d'audit est ouvert, `CDC v2.12` ; `AuditLog.action` reste un `String` libre) · **aucune exigence nouvelle** (`SEC-01`, `FCT-503` et `RG-002` sont *complétés*, pas étendus — même démarche que les amendements `v2.25` et `v2.28`) · **aucun compteur global modifié** (133 exigences · 16 `AC`) · **livré par le sous-lot `P8.4`** (phase 8 — « Fiabilisation & closure », lot `AN-P6.2-1b`) | La **composition** du stock devient **imputable** comme l'est son **entrée** : chaque décomposition porte l'auteur, le motif, les lots et les stocks avant/après, **dans la même transaction** que les mouvements qu'elle produit — un écart de comptage en fin de mois est **imputable** au lieu d'être **constaté** |
```

### Hunk 2 — exigence `SEC-01` (ligne 458)

**Avant** :

```
- **SEC-01** : Journal `AuditLog` inaltérable (pas de suppression/modification possible via l'UI) pour : annulation article/vente, remise > 10 %, ouverture manuelle du tiroir, ajustement stock, modification prix, remboursement, **réception de stock** (entrée de lot ou de bon de commande).
```

**Après** :

```
- **SEC-01** : Journal `AuditLog` inaltérable (pas de suppression/modification possible via l'UI) pour : annulation article/vente, remise > 10 %, ouverture manuelle du tiroir, ajustement stock, modification prix, remboursement, **réception de stock** (entrée de lot ou de bon de commande), **décomposition de carton** (transformation de la composition du stock).
```

### Hunk 3 — exigence `RG-002` (ligne 285)

**Avant** :

```
- **RG-002** : Si un produit détail est en rupture **mais** qu'un carton parent est disponible → décomposition automatique : `-1 carton`, `+packSize unités`, mouvement `PACK_BREAKDOWN` enregistré, puis la vente se poursuit normalement.
```

**Après** :

```
- **RG-002** : Si un produit détail est en rupture **mais** qu'un carton parent est disponible → décomposition automatique : `-1 carton`, `+packSize unités`, mouvement `PACK_BREAKDOWN` enregistré, puis la vente se poursuit normalement. **Règle normative (`CDC v2.29`)** : toute décomposition est tracée dans `AuditLog` — action **`STOCK_PACK_BREAKDOWN`** — **dans la même transaction** que les mouvements `PACK_BREAKDOWN` qu'elle produit (`RG-001`, `NFR-03`), **une seule** trace par **opération** (jamais de doublon), détail en **liste blanche**, et **consultation** dans le journal d'audit (`FCT-805`) ; la décomposition **déclenchée par une vente** est tracée **dans la transaction de la vente** et porte le `saleId`.
```

### Hunk 4 — exigence `FCT-503` (ligne 381)

**Avant** :

```
- **FCT-503** : Config **Pack → Détail** : liaison parent/enfant (ex : Carton Nido ↔ Boîte Nido, `packSize=24`).
```

**Après** :

```
- **FCT-503** : Config **Pack → Détail** : liaison parent/enfant (ex : Carton Nido ↔ Boîte Nido, `packSize=24`). **Règle normative (`CDC v2.29`)** : toute décomposition de carton est tracée dans `AuditLog` **dans la même transaction** que les mouvements `PACK_BREAKDOWN` qu'elle produit (`RG-001`, `NFR-03`) — « une décomposition n'est **jamais** une transformation de stock silencieuse » ; **une seule** trace par **opération**, détail en **liste blanche**, **consultable** dans le journal d'audit (`FCT-805`).
```

### Hunk 5 (complémentaire) — la « précision de périmètre » de `v2.28` (ligne 385)

**Avant** :

```
  - **Précision de périmètre (CDC v2.28)** : la **décomposition** de carton (`PACK_BREAKDOWN`) n'est **pas** une entrée de valeur — elle transforme un lot-parent en lots-enfants **sans** modifier la valeur totale du stock et reste intégralement tracée par ses mouvements ; elle n'appelle donc **pas** d'entrée `STOCK_IN`.
```

**Après** :

```
  - **Précision de périmètre (CDC v2.28, complété par `CDC v2.29`)** : la **décomposition** de carton (`PACK_BREAKDOWN`) n'est **pas** une entrée de valeur — elle transforme un lot-parent en lots-enfants **sans** modifier la valeur totale du stock ; elle n'appelle donc **pas** d'entrée `STOCK_IN`. Elle porte en revanche **sa propre** trace d'audit — action **`STOCK_PACK_BREAKDOWN`**, écrite **dans la même transaction** que les mouvements qu'elle produit (`CDC v2.29`).
```

## 3. Ce que l'amendement **ne** fait pas

- **aucun** changement de schéma Prisma (`AuditLog.action` est un `String` libre — `CDC v2.12`) ;
- **aucune** exigence nouvelle (`SEC-01`, `FCT-503` et `RG-002` sont *complétés*, pas étendus) ;
- **aucun** compteur global modifié (**133** exigences · **16** `AC` · **48** sous-lots) ;
- **aucune** modification de `FCT-805`, de `RG-001`, de `NFR-03` : ils sont **invoqués**, pas modifiés ;
- **aucun** changement de comportement produit déjà livré : l'amendement **décrit** ce que `P8.4` livre.
