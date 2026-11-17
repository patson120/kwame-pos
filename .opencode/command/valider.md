---
description: Exécute les contrôles de conformité du sous-lot courant et présente le point de validation à l'utilisateur.
agent: architecte
---

Contrôle et présente le **point de validation** du sous-lot courant.

Procédure attendue :
1. Identifie le sous-lot en cours (dernier sous-lot `▶` ou `☐` de `PLAN.md`).
2. Exécute et affiche le résultat de :
   - `npx tsc --noEmit`
   - `npm run lint`
   - `npm run build`
   - `npx prisma validate`
   - `rg -n "TODO|FIXME|placeholder" . --glob '!node_modules' --glob '!.git'` (attendu : 0)
3. Vérifie la **traçabilité** : chaque exigence du sous-lot est couverte par un fichier
   identifié, et le rapport du sous-agent contient les 4 parties du contrat (`AGENTS.md` §4).
4. Vérifie la **conformité au CDC** sur les points sensibles du sous-lot (montants, i18n,
   format du reçu, transaction, append-only de l'`AuditLog`…).
5. Présente un récapitulatif court : sous-lot, exigences couvertes, résultats des contrôles,
   écarts éventuels, puis la question explicite **« Validez-vous ce sous-lot ? »**.
6. **N'engage rien** (ni commit, ni passage au sous-lot suivant) avant la validation.

$ARGUMENTS
