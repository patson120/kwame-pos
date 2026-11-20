import io

p = "CAHIER_DES_CHARGES.md"
s = io.open(p, encoding="utf-8").read()

row214 = (
    "| **2.14** | 19/11/2026 | **Rattachement de `FCT-401` a l'encaissement** | "
    "`FCT-401` (\"Bouton geant \\\"PAYER - X XXX FCFA\\\" ouvrant la modale d'encaissement\") "
    "etait listee dans le Module 4 du CDC mais **n'etait attachee a aucun livrable** de la table "
    "§16.5 : l'exigence restait **hors de tout plan de realisation**. Elle est attachee au livrable "
    "**3.15** (ecran d'encaissement), dont elle fait partie — **aucune exigence nouvelle**, "
    "**aucun compteur** modifie, **schema Prisma inchange** (v2.9) |"
)

lines = s.split("\n")
idx = next(
    i for i, line in enumerate(lines)
    if line.startswith("| **2.9** | 19/11/2026 | **Tickets suspendus")
)
lines.insert(idx + 4, row214)
s = "\n".join(lines)

anchor = "### 🔧 Corrections appliquées en v2.13"
i = s.find(anchor)
assert i > 0
k = s.find("\n\n---", i)
assert k > 0

table = """

### 🔧 Corrections appliquées en v2.14

| # | Défaut constaté en v2.13 | Correctif v2.14 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `FCT-401` (« Bouton géant "PAYER — X XXX FCFA" ouvrant la modale d'encaissement ») était énoncée dans le Module 4 du CDC mais **n'était rattachée à aucun livrable** de la table §16.5 : elle échappait à tout plan de réalisation, et l'écran de caisse pouvait être livré **sans** son entrée principale | `FCT-401` §16.5 | Rattachement explicite de `FCT-401` au livrable **3.15** (écran d'encaissement), aux côtés de `RG-012` et `FCT-402` — **documentation seule** : **aucune exigence nouvelle**, **aucun compteur** modifié, **schéma Prisma inchangé** (v2.9) | Le parcours de caisse — bouton PAYER, modale d'encaissement, validation, reçu — est **entièrement** couvert par le plan, sans zone grise |"""

s = s[:k] + table + s[k:]
io.open(p, "w", encoding="utf-8").write(s)
print("ok cdc v2.14")
