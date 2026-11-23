# Proposition d'amendement — **CDC v2.15** (sous-lot `P3.7`)

> Dépôt de l'architecte (`.opencode/`). **Proposition non appliquée** : elle attend la
> **ratification humaine** au point de validation `P3.7` (précédent : v2.4 ratifié en
> `P1.4`, v2.6 en `P1.7`, v2.7 en `P2.4`, v2.8 en `P3.5`, v2.10/v2.11 en `P3.3`,
> v2.12 en `P3.4`, v2.13 en `P3.4 bis`, v2.14 en `P3.6`).

## 1. Objet

**Documentation seule.** Aucun changement de schéma Prisma (v2.9 **inchangé**), aucune
exigence nouvelle, **aucun compteur** modifié (133 exigences · 31 sous-lots · 16 `AC`).

## 2. Le défaut constaté

`RG-015` (CDC §3.17) énonce :

> **RG-015** : Vente à crédit **bloquée** si `encours client + montant vente > creditLimit`.
> Message explicite affiché au caissier.

La formule est **ambiguë** dès qu'un plan de paiement est **fractionné** (`FCT-405`) :

| Cas | « montant vente » | « montant crédité » | Lecture juste |
| :--- | ---: | ---: | :--- |
| Vente 10 000, **100 % créditée** | 10 000 | 10 000 | identiques |
| Vente 10 000, payée **2 000 espèces + 8 000 crédit** | 10 000 | 8 000 | **8 000** |

L'exposition réelle du client sur sa dette est de **8 000** : la part espèces est encaissée
et ne devient jamais une dette. Appliquer « montant vente » **bloquerait** une vente
parfaitement légitime (10 000 > plafond de 9 000 alors que l'exposition n'est que de 8 000) :
c'est-à-dire un refus **faux positif** au guichet.

`RG-015` vise l'**encours de dette** (« encours client »), pas le chiffre d'affaires de la
vente : la lecture « montant crédité » est la seule cohérente avec le terme « encours ».

## 3. Correctif proposé

### 3.1 `RG-015` (CDC §3.17, ligne 284) — reformulation

**Avant**

```
- **RG-015** : Vente à crédit **bloquée** si `encours client + montant vente > creditLimit`. Message explicite affiché au caissier.
```

**Après**

```
- **RG-015** : Vente à crédit **bloquée** si `encours client + montant crédité > creditLimit`. Message explicite affiché au caissier. En cas de paiement fractionné (`FCT-405`), le contrôle porte sur la **seule part créditée** du plan : la part encaissée en espèces ou en Mobile Money n'ouvre aucune dette et ne consomme donc aucun plafond. `encours client` = somme des `totalAmount - paidAmount` des dettes **non soldées** (`PENDING`, `PARTIAL`, `OVERDUE`).
```

### 3.2 `FCT-404` (CDC §3.17, ligne 353) — renvoi explicite

**Avant**

```
- **FCT-404** : **Crédit** : sélection client obligatoire + contrôle plafond (`RG-015`) + date d'échéance.
```

**Après**

```
- **FCT-404** : **Crédit** : sélection client obligatoire + contrôle plafond (`RG-015`, sur le montant crédité) + date d'échéance.
```

### 3.3 Nouvelle section « Corrections appliquées en v2.15 » (après la section v2.14)

```markdown
### 🔧 Corrections appliquées en v2.15

| # | Défaut constaté en v2.14 | Correctif v2.15 | Impact |
| :--- | :--- | :--- | :--- |
| 1 | `RG-015` (« encours client + **montant vente** > `creditLimit` ») ne distingue pas le cas du **paiement fractionné** (`FCT-405`) : sur une vente de 10 000 FCFA payée 2 000 espèces + 8 000 crédit, la formule lirait « montant vente » = 10 000 et **bloquerait** à tort la vente alors que l'exposition réelle du client n'est que de **8 000** (la part espèces n'ouvre aucune dette). `RG-015` vise l'**encours de dette** : la lecture « montant crédité » est la seule cohérente | `RG-015` `FCT-404` `FCT-405` | Reformulation de `RG-015` : le contrôle porte sur le **montant crédité** du plan ; `encours client` est défini comme la somme des `totalAmount - paidAmount` des dettes **non soldées** (`PENDING`, `PARTIAL`, `OVERDUE`). Renvoi explicite dans `FCT-404` — **documentation seule** : **aucune exigence nouvelle**, **aucun compteur** modifié, **schéma Prisma inchangé** (v2.9) | Le plafond de crédit mesure l'**exposition de dette** réelle ; un client qui solde une partie en espèces ne se voit pas refuser une vente pour un plafond qu'il n'a pas consommé |
```

### 3.4 En-tête, méta et historique

| Emplacement | v2.14 | v2.15 |
| :--- | :--- | :--- |
| Titre (ligne 1) | `VERSION 2.14 CONSOLIDÉE & COMPLÈTE` | `VERSION 2.15 CONSOLIDÉE & COMPLÈTE` |
| Méta (ligne 11) | `**2.14** — Consolidée, Complète & Valide` | `**2.15** — Consolidée, Complète & Valide` |
| Historique (après la ligne `**2.14**`) | — | `| **2.15** | 23/11/2026 | **Formulation du contrôle de plafond de crédit** | `RG-015` (« encours client + **montant vente** > `creditLimit` ») ne distingue pas le **paiement fractionné** (`FCT-405`) : une vente de 10 000 FCFA payée 2 000 espèces + 8 000 crédit serait bloquée à tort, alors que l'exposition réelle du client n'est que de **8 000**. `RG-015` est reformulé en « **montant crédité** », avec définition explicite de l'**encours client** (dettes non soldées `PENDING`/`PARTIAL`/`OVERDUE`) — **documentation seule**, **schéma Prisma inchangé** (v2.9), **aucun compteur** modifié |`

### 3.5 Renvois de version dans les documents dérivés

| Fichier | Ligne | v2.14 | v2.15 |
| :--- | --- | :--- | :--- |
| `AGENTS.md` | 10 | `` `CAHIER_DES_CHARGES.md` (**CDC v2.14**) `` | `` `CAHIER_DES_CHARGES.md` (**CDC v2.15**) `` |
| `MASTER_PROMPT.md` | 5 | `Cahier des Charges de Référence v2.14` | `… v2.15` |
| `PLAN.md` | 3 | `derived du CDC v2.14` | `derived du CDC v2.15` |
| `SUIVI.md` | méta | `**v2.14**` | `**v2.15**` |

## 4. Ce que l'amendement ne change pas

- **Aucun** changement de schéma Prisma (v2.9 **inchangé**) → **aucune migration**.
- **Aucune** exigence nouvelle, **aucun** identifiant ajouté ou retiré.
- **Aucun** compteur modifié : 133 exigences · 31 sous-lots · 16 `AC` · 7 phases.
- **Aucun** changement de code : l'implémentation livrée en `P3.7` applique **déjà** la
  lecture « montant crédité » (`checkCreditLimit`, `src/lib/pos-credit.ts:283`) et
  l'encours sur dettes non soldées (`computeOutstandingCents`, `src/lib/pos-credit.ts:133`).
  L'amendement **aligne le CDC sur le code livré**, il ne commande pas de modification.
