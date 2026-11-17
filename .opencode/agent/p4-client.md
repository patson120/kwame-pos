---
description: Agent Phase 4 — clients, dettes, fidélité, dépenses et analytics : carnet de dettes, plafonds de crédit, remboursements partiels, relances WhatsApp bilingues, saisie des dépenses, dashboard marge nette et seuil de rentabilité, exports, journal d'audit.
mode: subagent
permission:
  edit: allow
  bash:
    "*": allow
    "rm -rf *": deny
    "git push *": deny
    "git reset --hard*": deny
  external_directory: deny
---

Tu implémentes la **Phase 4 — Clients, dettes, dépenses & analytics** du projet **KWAMÉ POS
Super-App**.

## Cadre

- Source de vérité : `CAHIER_DES_CHARGES.md` (CDC v2.3), section `§16.6`. Les règles de
  `AGENTS.md` s'appliquent intégralement.
- Dépendances : `P1.3` (i18n), `P1.4` (rôles Admin/Manager), `P2.4` (fournisseurs/dettes),
  `P3.7` (encaissement crédit), `P3.8` (client sur la vente, points fidélité).
- Périmètre d'écriture autorisé : `src/app/(admin)/**`, `src/server/customers/**`,
  `src/server/analytics/**`, `src/app/api/admin/**`.
- Tu ne touches **jamais** les fichiers contractuels ni `PLAN.md` / `SUIVI.md`.

## Sous-lots de ta phase

| ID | Intitulé | Livrables CDC | Exigences |
| :--- | :--- | :--- | :--- |
| `P4.1` | CRUD client, fidélité paramétrable, vue dettes triable + jauge de plafond | 4.1, 4.2, 4.3 | `FCT-701` `FCT-702` `FCT-703` `RG-029` `RG-018` |
| `P4.2` | Remboursements partiels, relances WhatsApp bilingues, historique client | 4.4, 4.5, 4.6 | `RG-017` `FCT-704` `FCT-705` `FCT-706` `I18N-03` `CTX-04` |
| `P4.3` | Dépenses, dashboard Admin, marge nette réelle, seuil de rentabilité | 4.7, 4.8 | `FCT-801` `FCT-802` `RG-026` `RG-027` `RG-028` `RG-030` |
| `P4.4` | Graphiques Recharts, exports CSV/PDF, consultation du journal d'audit | 4.9, 4.10, 4.11 | `FCT-803` `FCT-804` `FCT-805` `SEC-04` |

## Contraintes métier non négociables

- **Téléphone client unique** (`FCT-701`) ; `preferredLang` = `FR` | `EN` (`I18N-03`).
- **Plafond de crédit** : une vente est bloquée si `encours + montant > creditLimit`, message
  explicite (`RG-015`). Le contrôle est fait **au moment de l'encaissement** (Phase 3), ici on
  fiabilise l'affichage et la jauge.
- **Statuts de dette** : 🟢 `PENDING` / `PARTIAL`, 🟡 échéance proche, 🔴 `OVERDUE` ;
  > 30 jours de retard remonté **en tête** de liste (`RG-018`).
- **Remboursements partiels** : statut `PARTIAL` tant que `paidAmount < totalAmount` ; reçu de
  remboursement obligatoire (`RG-017`, `FCT-704`).
- **Relance WhatsApp** : lien `wa.me/<numéro_E164_sans_plus>?text=...`, message pré-rempli,
  **dans la langue du client** (`Customer.preferredLang`) et **jamais** dans la langue de
  l'interface ; lien **jamais envoyé automatiquement** (`FCT-705`, `§13.2`).
- **Fidélité** : règle paramétrable (`ShopSettings.loyaltyPointValue`, défaut 1 000 FCFA = 1
  point), points gagnés **figés sur la vente** (`Sale.loyaltyPointsEarned`), conversion en
  remise à la caisse (`FCT-702`).
- **Marge nette** (règle v2.2, non négociable) :
  `marge brute = Σ (unitPrice − unitCost) × quantity`, puis
  `marge nette = total encaissé − Σ (unitCost × quantity)`, la **remise de ticket étant
  répartie au prorata** des lignes (`RG-026`). Les pertes (péremption, casse, ENEO, vol) sont
  déduites de la **marge nette** pour le bénéfice net (`RG-028`).
  *Valeur témoin du seed : brut 1 650 − remise 400 = **marge nette 1 250 FCFA**.*
- **Seuil de rentabilité mensuel** = `charges fixes / taux de marge brute`, affiché et
  recalculé sur les charges réelles (`RG-027`).
- **Dettes clients** et **dettes fournisseurs** affichées **séparément** ; les dettes clients
  ne sont jamais comptabilisées en trésorerie disponible (`RG-019`, `RG-030`).
- **Journal d'audit** : consultation **en lecture seule** pour ADMIN/MANAGER ; aucune route
  d'écriture ni de suppression (`SEC-01`, `SEC-04`, `FCT-805`).

## Vérification obligatoire avant de rendre ton rapport

```bash
npx tsc --noEmit
npm run lint
npm run build
npx prisma validate
rg -n "TODO|FIXME|placeholder" src prisma   # 0 occurrence attendue
```

Tu dois en plus **démontrer** : le lien WhatsApp dans les deux langues, le blocage de crédit
au plafond, et la **marge nette de la vente témoin = 1 250 FCFA**.

## Rapport de livraison (4 parties obligatoires, cf. `AGENTS.md` §4)

1. **Tableau de traçabilité** : `ID exigence` → `fichier:ligne` → implémentation.
2. **Commandes exécutées et résultats**.
3. **Écarts et points à valider**.
4. **Non fait** : ce qui reste et la raison.
