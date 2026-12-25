# Brief `P13.5` — `p3-caisse` — consolidation par caisse (serveur)

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Sous-lot `P13.5` — phase 13. Lot **parallèle** de `p1-socle` (l'écran).

---

## 0. Mandat

Fournir à l'**admin** l'état consolidé **par caisse** : une caisse porte son
état (ouverte / fermée / désactivée), son **CA encaissé**, son **nombre de
shifts** et son **dernier fond déclaré**.

Tu ne livres **pas** l'écran (`p1-socle`, en parallèle) : tu livres la
**lecture** qu'il consomme, et tu **garantis** deux invariants d'affichage.

---

## 1. Livrable principal — `src/server/cash/shifts.ts`

`listRegistersForAdmin()` : **enrichir** le type `AdminRegisterView` (déjà
livré en `P13.3`) avec **trois** champs :

| Champ | Type | Contenu | Source |
| :--- | :--- | :--- | :--- |
| `isOpen` | `boolean` | caisse **ouverte** (un shift y est ouvert) ou **fermée** | `Register.isOpen` (invariant `AD-15`) |
| `salesTotal` | `string` | **CA encaissé** de la caisse — **cumul** des ventes **encaissées** | `_sum` des ventes `PAID` |
| `lastDeclaredFloat` | `string \| null` | **dernier fond déclaré** par la caisse | `startingCash` du shift le plus récent |

Règles **strictes** :

- **Montants en `Decimal`, jamais en `Float`** (`RG-014`) : la somme est faite
  **en base** (`_sum`), le résultat est rendu en **chaîne décimale exacte**
  (`.toString()`), jamais converti en `number` ; l'affichage se fait par
  `formatFCFA()` (`src/lib/format.ts`), qui accepte une chaîne.
- **Convention « CA encaissé »** : cumul des ventes de statut **`PAID`**
  (ventes **encaissées**). Les ventes **remboursées** (`REFUNDED`) et les
  tickets **suspendus** (`OPEN`) sont **exclus** — c'est la convention déjà
  appliquée par le tableau de bord (`src/server/analytics/sales.ts` :
  `revenueCents += decimalToCents(sale.totalAmount)` sur les ventes `PAID`).
  **Période** : le cumul est **total** (depuis l'origine) — l'écran n'a pas
  de filtre de période à ce lot ; le dire dans le libellé (livré par
  `p1-socle`).
- **Dernier fond déclaré** : le `startingCash` du shift **le plus récent** de
  la caisse (`openedAt` décroissant) — même convention que
  `getLastStartingCash(registerId)` déjà livré ; `null` si la caisse n'a
  **jamais** porté de shift.
- **Toutes** les caisses sont renvoyées, y compris les **désactivées**
  (`FCT-207`) ; tri par **nom**.
- **Aucune écriture** : fonction **lectrice** pure.
- **Performance** : pas de N+1 par caisse — utilise les agrégats
  (`_count`, `_sum`, `groupBy`) ; le nombre de caisses est faible par nature.

---

## 2. Invariants d'affichage à **garantir** (pas à réécrire)

**(a) L'historique des shifts ne masque aucune caisse.**
Le filtre « caisse » de `/reports/shifts` doit proposer **toutes** les
caisses, y compris les **désactivées** : masquer une caisse qui a servi
réécrirait l'historique **à l'affichage**. Vérifie-le sur le code livré
(`listRegisters()` renvoie déjà toutes les caisses) et, si le filtre
n'indique pas l'état, **ajoute** le marqueur « désactivée » (i18n) — dépôt
`src/components/pos/**` (le tien).

**(b) Le Rapport Z reste inchangé.**
`FCT-204` : le Rapport Z est **déjà** nominatif (il porte le nom de la
caisse) et **n'est pas** modifié par ce lot. Vérifie-le, ne le touche pas.

---

## 3. Preuve — `src/lib/__tests__/p135-register-consolidation.test.ts` (**nouveau**)

Sur la base locale (même modèle que `p132-register-service.test.ts` : fixtures
dédiées, **nettoyage** en fin de test) :

1. la console renvoie **toutes** les caisses, désactivées comprises ;
2. `isOpen` est cohérent avec la présence d'un shift ouvert ;
3. `salesTotal` est **exact** : ventes `PAID` de la caisse **comptées**,
   ventes **`REFUNDED`** et tickets **`OPEN`** **exclus** — le montant est
   comparé **en centimes** (jamais en flottant) ;
4. `lastDeclaredFloat` = fond du shift **le plus récent** ; `null` si aucun ;
5. le filtre de l'historique propose la caisse **désactivée** ;
6. le **Rapport Z** reste nominatif (le nom de la caisse y figure).

> Tu es l'auteur des preuves de la phase 13 : ce fichier est le tien.

---

## 4. Contraintes

- TypeScript **strict**, zéro `any` implicite, zéro TODO/FIXME/placeholder.
- **Ne modifie pas** : `src/app/admin/**` · `src/components/admin/**` ·
  `src/components/shell/**` · `src/server/auth/**` · `src/lib/pos-shift.ts` ·
  `src/lib/role-messages.ts` · `locales/**` · `prisma/**` · `scripts/**` ·
  `docs/**` · les fichiers contractuels (CDC, `CRITERES_ACCEPTATION.md`,
  `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`, `PLAN.md`, `SUIVI.md`).
  (`p1-socle` modifie `locales/**` **en parallèle** : si tu as besoin d'une
  clé i18n pour le marqueur « désactivée » du filtre, **signale-la** dans ton
  rapport au lieu de toucher `locales/**`.)
- Aucun commit git. Aucun changement de schéma.

## 5. Contrôles

```
npx tsc --noEmit            # 0 erreur pour TES fichiers
npm run lint                # 0 avertissement
npm run quality:todos       # 0 occurrence
npx vitest run src/lib/__tests__/p135-register-consolidation.test.ts
npm run db:verify           # 138/138 (ta preuve doit restaurer l'état)
```

## 6. Rapport (les **4** parties, `AGENTS.md` § 4)

1. Traçabilité (`FCT-204`, `FCT-205`, `FCT-207`, `RG-014`, `RG-029`, `NFR-01`)
   → `fichier:ligne`.
2. Commandes exécutées et résultats réels.
3. Écarts et points à valider (notamment : la clé i18n manquante, si besoin).
4. Non fait et raison.
