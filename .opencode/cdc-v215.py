"""Application de l'amendement **CDC v2.15** (ratifié le 23/11/2026, sous-lot `P3.7`).

Documentation seule : aucune migration, aucun changement de schéma Prisma (v2.9
inchangé), aucune exigence nouvelle, aucun compteur modifié.

Objet : `RG-015` lisait « encours client + **montant vente** > `creditLimit` », ce qui
ne distingue pas le **paiement fractionné** (`FCT-405`) — une vente de 10 000 FCFA payée
2 000 espèces + 8 000 crédit aurait été bloquée à tort (exposition réelle : 8 000).
"""

import io

p = "CAHIER_DES_CHARGES.md"
s = io.open(p, encoding="utf-8").read()

# 1. En-tête et méta
s = s.replace(
    "# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.14 CONSOLIDÉE & COMPLÈTE",
    "# 📘 CAHIER DES CHARGES DE RÉFÉRENCE — VERSION 2.15 CONSOLIDÉE & COMPLÈTE",
    1,
)
s = s.replace(
    "| **Version** | **2.14** — Consolidée, Complète & Valide |",
    "| **Version** | **2.15** — Consolidée, Complète & Valide |",
    1,
)

# 2. `RG-015` — contrôle sur le montant **crédité**
s = s.replace(
    "- **RG-015** : Vente à crédit **bloquée** si `encours client + montant vente > creditLimit`. "
    "Message explicite affiché au caissier.",
    "- **RG-015** : Vente à crédit **bloquée** si `encours client + montant crédité > creditLimit`. "
    "Message explicite affiché au caissier. En cas de paiement fractionné (`FCT-405`), le contrôle "
    "porte sur la **seule part créditée** du plan : la part encaissée en espèces ou en Mobile Money "
    "n'ouvre aucune dette et ne consomme donc aucun plafond. `encours client` = somme des "
    "`totalAmount - paidAmount` des dettes **non soldées** (`PENDING`, `PARTIAL`, `OVERDUE`).",
    1,
)

# 3. `FCT-404` — renvoi explicite
s = s.replace(
    "- **FCT-404** : **Crédit** : sélection client obligatoire + contrôle plafond (`RG-015`) + date d'échéance.",
    "- **FCT-404** : **Crédit** : sélection client obligatoire + contrôle plafond (`RG-015`, sur le "
    "montant crédité) + date d'échéance.",
    1,
)

# 4. Historique des versions
anchor = "| **2.11** | 19/11/2026 | **Numérotation des tickets suspendus et date de vente** |"
i = s.find(anchor)
assert i > 0
j = s.find("\n", s.find("|", s.find("|", i + 1) + 1))
row215 = (
    "\n| **2.15** | 23/11/2026 | **Formulation du contrôle de plafond de crédit** | `RG-015` "
    "(« encours client + **montant vente** > `creditLimit` ») ne distingue pas le **paiement "
    "fractionné** (`FCT-405`) : une vente de 10 000 FCFA payée 2 000 espèces + 8 000 crédit serait "
    "bloquée à tort, alors que l'**exposition réelle** du client n'est que de 8 000 (la part espèces "
    "n'ouvre aucune dette). `RG-015` est reformulé en « **montant crédité** », avec définition "
    "explicite de l'**encours client** (dettes non soldées `PENDING`/`PARTIAL`/`OVERDUE`) — "
    "**documentation seule**, **schéma Prisma inchangé** (v2.9), **aucun compteur** modifié |"
)
s = s[: j + 1] + row215 + s[j + 1 :]

# 5. Section « Corrections appliquées en v2.15 »
anchor = "### 🔧 Corrections appliquées en v2.15"
if anchor not in s:
    k = s.find("\n\n---", s.find("### 🔧 Corrections appliquées en v2.14"))
    assert k > 0
    table = """

### 🔧 Corrections appliquées en v2.15

| # | Défaut constaté en v2.14 | Correctif v2.15 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `RG-015` (« encours client + **montant vente** > `creditLimit` ») ne distingue pas le cas du **paiement fractionné** (`FCT-405`) : sur une vente de 10 000 FCFA payée 2 000 espèces + 8 000 crédit, la formule lirait « montant vente » = 10 000 et **bloquerait à tort** la vente alors que l'exposition réelle du client n'est que de **8 000** (la part espèces n'ouvre aucune dette). `RG-015` vise l'**encours de dette** : la lecture « montant crédité » est la seule cohérente avec ce terme | `RG-015` `FCT-404` `FCT-405` | Reformulation de `RG-015` : le contrôle porte sur le **montant crédité** du plan ; `encours client` est défini comme la somme des `totalAmount - paidAmount` des dettes **non soldées** (`PENDING`, `PARTIAL`, `OVERDUE`). Renvoi explicite dans `FCT-404` — **documentation seule** : **aucune exigence nouvelle**, **aucun compteur** modifié, **schéma Prisma inchangé** (v2.9) | Le plafond de crédit mesure l'**exposition de dette** réelle : un client qui solde une partie en espèces ne se voit pas refuser une vente pour un plafond qu'il n'a pas consommé |"""
    s = s[:k] + table + s[k:]

io.open(p, "w", encoding="utf-8").write(s)
print("ok cdc v2.15")
