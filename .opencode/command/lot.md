---
description: Démarre le prochain sous-lot non validé du plan KWAMÉ POS en déléguant à l'agent de phase compétent.
agent: architecte
---

Démarre le **prochain sous-lot** du plan KWAMÉ POS.

Contexte à utiliser :
- `PLAN.md` — plan en sous-lots avec dépendances et statuts.
- `SUIVI.md` — tableau de suivi et journal de validation.
- `AGENTS.md` — règles partagées.
- `CAHIER_DES_CHARGES.md` — source de vérité (CDC v2.3).

Procédure attendue :
1. Lis `PLAN.md` et `SUIVI.md`, identifie le **premier sous-lot `☐`** dont toutes les
   dépendances sont `✅`.
2. Si aucun sous-lot n'est éligible, affiche l'état d'avancement et arrête-toi.
3. Affiche la fiche du sous-lot retenu : ID, intitulé, livrables CDC, exigences, agent
   responsable, dépendances.
4. Délègue l'implémentation à l'agent compétent via l'outil `task`, en lui transmettant
   l'ID, l'intitulé, les livrables, les IDs d'exigences, les livrables déjà disponibles et le
   périmètre d'écriture autorisé.
5. Reçois le rapport, exécute les contrôles (`npx tsc --noEmit`, `npm run lint`,
   `npm run build`, `npx prisma validate`, recherche 0 TODO), mets à jour `SUIVI.md`, puis
   **présente le point de validation** et attends la validation explicite de l'utilisateur.

$ARGUMENTS
