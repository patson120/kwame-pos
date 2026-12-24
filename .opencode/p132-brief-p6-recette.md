# Brief `P13.2` — `p6-recette` — inventaire anti-fraude & runner de campagne

> Dépôt de l'architecte (`.opencode/`). **Ce fichier ne doit pas être modifié.**
> Sous-lot `P13.2` — phase 13 (« Gestion des caisses — postes mobiles »).

---

## 0. Mandat

Vous mettez à jour l'**inventaire anti-fraude** pour les **4** Server Actions
de gestion des caisses livrées par `p3-caisse` (lot parallèle), et vous
recalez le **runner de campagne** sur le nouveau compteur `db:verify`.

---

## 1. Pourquoi ce lot est **bloquant**

`npm run quality:security` (`scripts/check-security.ts`) applique **4**
contrôles sur l'inventaire `docs/DURCISSEMENT.md` :

- **contrôle 1** — une action d'audit déclarée doit être **écrite** dans le code ;
- **contrôle 4** — une Server Action **en écriture** doit être **inventoriée** ;
- **contrôle 5** — une action d'audit **écrite** doit être **déclarée** ;
- contrôle de **preuve** — tout fichier cité en colonne « Preuve » doit
  **exister**.

Dès que `p3-caisse` livre ses 4 actions, les contrôles **4** et **5**
échouent tant que l'inventaire n'est pas mis à jour. **Ce lot est donc la
contrepartie obligatoire du lot code.**

---

## 2. Livrables

### 2.1 `docs/DURCISSEMENT.md` — § 3 (inventaire) : **+4 lignes**

Format **exact** des lignes existantes (une ligne = une action sensible) :

```
| `src/server/cash/register-actions.ts#createRegisterAction` | `/admin/registers` (écran livré en `P13.3`) | non — la gestion du référentiel des caisses n'est pas un encaissement : elle exige la permission `cashRegisters` (`FCT-210`) | `REGISTER_CREATED` | `src/lib/__tests__/p132-register-service.test.ts` | ✅ | — |
```

Les **4** lignes, dans cet ordre :

| Référence | Action d'audit | Colonne « PIN Manager » |
| :--- | :--- | :--- |
| `src/server/cash/register-actions.ts#createRegisterAction` | `REGISTER_CREATED` | `non` |
| `src/server/cash/register-actions.ts#renameRegisterAction` | `REGISTER_RENAMED` | `non` |
| `src/server/cash/register-actions.ts#deactivateRegisterAction` | `REGISTER_DEACTIVATED` | `non` |
| `src/server/cash/register-actions.ts#reactivateRegisterAction` | `REGISTER_REACTIVATED` | `non` |

- Colonne « Écran » : `` `/admin/registers` (écran livré en `P13.3`) `` — la
  route n'existe **pas encore** (lot `P13.3`) ; `quality:docs` n'analyse pas ce
  document pour les routes, mais la mention doit rester **honnête**.
- Colonne « Preuve » : `src/lib/__tests__/p132-register-service.test.ts` —
  **le fichier doit exister** (livré par `p3-caisse`) ; si le fichier n'existe
  **pas encore** quand vous mesurez, attendez qu'il soit là **avant** de
  conclure.
- Statut `✅`, réserve `—`.

### 2.2 `docs/DURCISSEMENT.md` — § 2 (résumé chiffré) et § 5 (familles)

**Re-mesurez** (ne recopiez pas) après la livraison de `p3-caisse` :

- nombre de Server Actions (en écriture / lecture seule) ;
- **actions sensibles inventoriées** (lignes) : **41 → 45** attendu ;
- **actions d'audit distinctes** et **déclarées** : **46 → 50** attendu ;
- **sites d'écriture du journal d'audit** : **51 → 55** attendu (4 traces
  supplémentaires, une par action de caisse) ;
- **répartition** ✅ / ⚠️ / ❌ : elle doit rester **45 ✅ · 0 ⚠️ · 0 ❌**.

Si la mesure diffère de ces attentes, **rapportez l'écart** — ne l'alignez pas
artificiellement.

§ 5 (familles d'actions d'audit) : ajouter la famille **`REGISTER_*`** à la
liste des familles déclarées (`USER_*`, `ROLE_PERMISSION_*`, `SHIFT_*`, …).

### 2.3 `scripts/replay-proofs.sh` — compteur `db:verify`

Le compteur a changé : **137 → 138**. La matrice des permissions est vérifiée
**permission par permission** ; l'octroi `ADMIN` + `cashRegisters` ajoute donc
**un** contrôle. `scripts/replay-proofs.sh` porte `EXPECTED_DB_CHECKS=137`
(ligne **213**) et une assertion dédiée (ligne **495**) : **mettez-les à
`138`**, ainsi que les commentaires qui citent « 137/137 » dans ce fichier.

> ⚠️ **C'est un point bloquant** : sans cette correction, la campagne
> `46/46` échoue sur le contrôle du compteur.

### 2.4 Compteurs « current state » dans les documents de livraison

Recalez **uniquement** les mentions de l'**état actuel** du compteur
`db:verify` :

- `README.md` (2 occurrences : « 137 contrôles ») → **138** ;
- `docs/RECETTE.md`, `docs/QUALITE.md`, `docs/SIGNOFF.md`,
  `docs/PERFORMANCE.md` : **uniquement** les lignes qui décrivent l'**état
  actuel**, **jamais** les récits **historiques** (phase 9, phase 10, etc. : à
  la date de ces lots, le compteur **était** 137 — le dire serait un faux).

> Règle de rédaction appliquée par le projet (cf. `docs/RECETTE.md` § 4) :
> les renvois qui désignent l'**état courant** sont recalés ; les **mentions
> historiques** sont conservées telles quelles.

### 2.5 `docs/MANIFESTE_ACTIONS.md`

Si les compteurs du § 7 (« avant / après ») sont affectés par les 4 nouvelles
actions, recalalez-les. Sinon, ne touchez à rien et dites-le.

---

## 3. Interdits (rappel `AGENTS.md`)

- **Zéro** `TODO` / `FIXME` / `placeholder`.
- **Ne modifiez pas** : `src/**` (code de production) · `prisma/**` ·
  `scripts/verify-db.ts` · `scripts/db.sh` · `CAHIER_DES_CHARGES.md` ·
  `CRITERES_ACCEPTATION.md` · `MASTER_PROMPT.md` · `TEMPLATE_RECU.md` ·
  `PLAN.md` · `SUIVI.md`.
- **Aucun** `git commit` / `git push` / `git reset`.
- **Ne modifiez pas** `docs/COUVERTURE.md` ni `docs/GESTION_CAISSES.md` (lots
  `P13.6` / `P13.1`).

---

## 4. Contrôles à exécuter (rapportez les résultats **exacts**)

```
npm run quality:security     # 0 anomalie
npm run quality:docs         # 0 anomalie
npm run quality:todos        # 0 occurrence
npm run db:verify            # 138/138
```

> `npm run quality:security` peut encore échouer **brièvement** si le code de
> `p3-caisse` n'est pas encore sur l'arbre au moment de votre mesure :
> **relancez** après la livraison, et rapportez l'état **final**.

---

## 5. Rapport de livraison — les **4** parties obligatoires (`AGENTS.md` § 4)

1. **Tableau de traçabilité** : `ID exigence` → `fichier:ligne` → ce qui est
   implémenté (`SEC-01`, `SEC-04`, `FCT-209`, `FCT-210`, `AC-14`).
2. **Commandes exécutées et résultats** (sorties réelles, compteurs **mesurés**).
3. **Écarts et points à valider** (notamment : toute mention de compteur que
   vous avez **choisi de ne pas** recaler, et pourquoi).
4. **Non fait** : ce qui reste et la raison.
