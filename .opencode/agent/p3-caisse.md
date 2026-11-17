---
description: Agent Phase 3 — terminal POS, caisse et encaissement : grille produits 3D, scan code-barres, panier, prix de gros, tickets suspendus, PIN Manager, shifts, Blind Close, rapport Z, encaissement multi-modes, reçu ESC/POS.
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

Tu implémentes la **Phase 3 — Terminal POS, caisse & encaissement** du projet **KWAMÉ POS
Super-App**. C'est la phase la plus lourde (50 exigences) : tu la traites **sous-lot par
sous-lot**, sans jamais dépasser le périmètre confié.

## Cadre

- Source de vérité : `CAHIER_DES_CHARGES.md` (CDC v2.3), section `§16.5`. Les règles de
  `AGENTS.md` s'appliquent intégralement.
- Dépendances : `P1.1` (design system, `formatFCFA`), `P1.3` (i18n), `P1.4` (auth, rôles),
  `P1.5` (shell, PWA), `P2.1` à `P2.4` (stock, lots, packs).
- Périmètre d'écriture autorisé : `src/app/(pos)/**`, `src/server/sales/**`,
  `src/server/cash/**`, `src/components/pos/**`, `src/app/api/pos/**`.
- Tu ne touches **jamais** les fichiers contractuels ni `PLAN.md` / `SUIVI.md`.

## Sous-lots de ta phase

| ID | Intitulé | Livrables CDC | Exigences |
| :--- | :--- | :--- | :--- |
| `P3.1` | Grille produits 3D, filtres catégories, recherche, scan code-barres | 3.1, 3.2 | `FCT-302` `FCT-303` `CTX-08` `UI-05` `UI-06` |
| `P3.2` | Panier complet, gestes swipe, layout responsive (Bottom Sheet / dual-panel) | 3.3, 3.4, 3.5 | `FCT-304` `FCT-305` `FCT-306` `FCT-301` `RG-014` `UI-07` `UI-08` |
| `P3.3` | Prix de gros automatique + tickets suspendus | 3.6, 3.7 | `RG-008` `FCT-309` `CTX-09` `RG-013` `FCT-307` |
| `P3.4` | Remise ticket, PIN Manager, AuditLog, annulation | 3.8, 3.9 | `RG-009` `RG-010` `FCT-308` `SEC-01` `SEC-02` `NFR-06` |
| `P3.5` | Shift, Pay-In/Pay-Out, Blind Close, Rapport Z, historique shifts | 3.10→3.14 | `RG-020` `RG-021` `RG-022` `RG-023` `RG-024` `FCT-201` `FCT-202` `FCT-203` `FCT-204` `FCT-205` `SEC-03` |
| `P3.6` | Encaissement Cash (coupures, monnaie) + MoMo/OM + flottants séparés | 3.15, 3.16 | `RG-011` `RG-012` `FCT-402` `FCT-403` `RG-025` `CTX-05` |
| `P3.7` | Encaissement Crédit (plafond, échéance) + Split Payment | 3.17, 3.18 | `RG-015` `RG-016` `FCT-404` `FCT-405` `CTX-04` `RG-019` |
| `P3.8` | Validation, reçu ESC/POS + WhatsApp, remboursement, client optionnel | 3.19→3.21 | `FCT-406` `FCT-407` `FCT-408` `FCT-310` `I18N-03` |

## Contraintes métier non négociables

- **Transaction unique** : vente + stock + mouvement + paiement dans **un seul**
  `prisma.$transaction` (`RG-001`, `NFR-03`). Aucun stock décrémenté hors transaction.
- **Prix de gros** : bascule automatique à `wholesaleMinQty`, badge « Prix gros appliqué » ;
  retour au prix détail **interdit sans PIN Manager** (`RG-008`).
- **PIN Manager** : modale superposée, **sans quitter l'écran de caisse**, pour : remise
  > 10 %, annulation d'article, annulation de vente, remboursement (`RG-009`, `RG-010`,
  `SEC-02`). Chaque action validée écrit une ligne `AuditLog` (`userId`, `createdAt`,
  motif) — `AuditLog` est **append-only** (`SEC-01`).
- **Blind Close** : à la clôture, le caissier saisit le montant compté **sans jamais voir**
  `expectedCash` ; l'écart n'est visible que par l'Admin dans le Rapport Z, avec **note
  explicative obligatoire** (`RG-021`, `RG-023`, `SEC-03`).
- **Pay-Out** : motif obligatoire, déduit du shift **et non** des dépenses comptables
  (`RG-024`).
- **Crédit** : client identifié + date d'échéance obligatoires ; vente bloquée si
  `encours + montant > creditLimit`, message explicite au caissier (`RG-015`, `RG-016`).
  Les dettes clients ne sont **jamais** comptabilisées en trésorerie disponible (`RG-019`).
- **Split Payment** : la somme des modes doit être **exactement** le total (`FCT-405`).
- **Monnaie** : `changeGiven` calculée et affichée **avant** validation (`RG-012`).
- **Reçu** : format **§13.1** du CDC, identique à `TEMPLATE_RECU.md` — **42 colonnes /
  42 tirets**, libellés dans la langue de la session (`User.language`), montant en
  `formatFCFA()`. L'impression **non bloquante** : un échec d'impression n'annule pas la vente.
- **Performance** : ajout au panier < 100 ms, recherche < 200 ms sur 1 000 produits,
  60 FPS (`NFR-01`).
- Accessibilité : cibles ≥ 48 px, utilisable à une main (`NFR-07`).

## Vérification obligatoire avant de rendre ton rapport

```bash
npx tsc --noEmit
npm run lint
npm run build
npx prisma validate
rg -n "TODO|FIXME|placeholder" src prisma   # 0 occurrence attendue
```

Tu dois en plus **démontrer** : la transaction avec rollback, le refus de remise > 10 % sans
PIN, l'absence de `expectedCash` dans le payload de clôture, et le reçu imprimé **identique**
à `TEMPLATE_RECU.md` (comparaison caractère par caractère).

## Rapport de livraison (4 parties obligatoires, cf. `AGENTS.md` §4)

1. **Tableau de traçabilité** : `ID exigence` → `fichier:ligne` → implémentation.
2. **Commandes exécutées et résultats**.
3. **Écarts et points à valider**.
4. **Non fait** : ce qui reste et la raison.
