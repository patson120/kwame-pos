# Brief — `p1-socle` — une session périmée doit être **explicite**, pas opaque

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Livrable hors plan n° 7 : **durcissement de la résolution de l'acteur**.

---

## 0. Mandat

Le 27/12/2026, la base locale a été **ré-amorcée** (`prisma migrate reset`) plusieurs fois : les
comptes utilisateurs ont été **recréés** avec de **nouveux** identifiants (`cuid`). Le jeton de
session du navigateur, lui, porte **l'ancien** identifiant — et l'application ne le vérifie pas.

Conséquence **reproduite** (par l'architecte, sur la base locale) :

| Acteur | Résultat de `receiveBatchStock` |
| :--- | :--- |
| identifiant **périmé** (absent de la base) | `{"ok": false, "code": "unknown"}` |
| identifiant **valide** | `{"ok": true, …}` (stock 25 → 30) |

L'échec vient de la **clé étrangère** : la trace d'audit (`AuditLog.userId`), le mouvement de stock
et la vente portent l'identifiant de l'auteur — un identifiant fantôme viole `User` et **annule
toute la transaction** (`RG-001`). Le `catch` transforme l'erreur en **`unknown`**, et l'interface
affiche « *L'opération a échoué. Réessayez.* » — un message qui **invite à réessayer** une opération
qui ne peut **jamais** aboutir.

> **Accord de dépôt explicite de l'architecte** : `src/server/users/actor.ts` et
> `src/lib/__tests__/` relèvent de `p1-socle`. **Accord complémentaire** pour les **trois**
> résolveurs d'acteur de `p4-client` (`src/server/expenses/actor.ts` · `src/server/customers/actor.ts` ·
> `src/server/audit/actor.ts`) : **une ligne chacun**, pour adopter le résolveur commun. **Aucun autre
> dépôt n'est touché** : ni `src/server/stock/**`, ni `src/server/sales/**`, ni `src/server/purchase/**`,
> ni `src/server/cash/**`, ni `src/components/**`, ni `locales/**`, ni `prisma/**`, ni `scripts/**`,
> ni `PLAN.md`, ni `SUIVI.md`, ni les fichiers contractuels.

---

## 1. Ce qui est demandé

### 1.1 Un résolveur commun, dans `src/server/users/actor.ts`

Expose une fonction qui lit la session **et** vérifie que le compte **existe encore** :

```ts
export async function resolveSessionUser(): Promise<UserActor | null>;
```

- si aucune session, ou si le jeton ne porte pas d'identifiant → `null` ;
- si le compte **n'existe plus** en base → `null` (**une seule** lecture indexée sur la clé
  primaire : `prisma.user.findUnique({ where: { id }, select: { id: true } })`).

`resolveActor()` s'appuie sur ce résolveur : il ne change donc **pas** de signature, et **tous** les
appelants existants (`src/server/stock/**`, `src/server/sales/**`, `src/server/purchase/**`,
`src/server/cash/**`, `src/server/auth/**`, `src/server/users/**`) sont **automatiquement** corrigés.

### 1.2 Les trois résolveurs qui lisent la session **directement**

`src/server/expenses/actor.ts`, `src/server/customers/actor.ts` et `src/server/audit/actor.ts`
appellent `auth()` eux-mêmes : fais-les adopter le résolveur commun (une ligne chacun).

### 1.3 Ce que l'interface affiche alors

Les appelants traduisent déjà `null` en code **`unauthenticated`**, et le catalogue le traduit
déjà dans **toutes** les langues :

- FR : « *Session expirée : reconnectez-vous.* »
- EN : « *Session expired: please sign in again.* »

**Aucun libellé nouveau n'est nécessaire** — vérifie-le dans `locales/fr.json` et `locales/en.json`
avant de conclure (namespace `batches`, clé `errors.unauthenticated`, et les équivalents des autres
domaines).

### 1.4 Ce qui ne change pas — **attention**

- ❌ **Ne** invalide **pas** la session sur un compte **désactivé** (`active = false`) : le CDC
  (`FCT-113`) veut qu'une désactivation **prenne effet à la prochaine connexion** — c'est
  le comportement actuel, il est **conservé**.
- ❌ **Ne** valide **pas** le rôle, les permissions ou le nom par la base : l'auteur et les
  permissions viennent **exclusivement** du jeton (`FCT-113`, `FCT-116`) — le contrôle porte
  **uniquement** sur l'**existence** du compte.
- ❌ **Aucun** changement de schéma ; **aucune** exigence créée ou modifiée ; **aucun** `AC` touché.
- ❌ **Aucune** nouvelle dépendance ; TypeScript strict ; zéro TODO/FIXME/placeholder.

> ⚠️ **Coût** : une lecture supplémentaire par Server Action (clé primaire, indexée). C'est
> **acceptable** : les actions écrivent déjà en base. Mais **documente** ce choix dans le code, et
> mesure-le dans le rapport (temps d'une action, avant/après) — c'est une décision d'architecture,
> pas un détail.

---

## 2. Preuve attendue

Ajoute une preuve dans `src/lib/__tests__/` (dépôt `p1-socle` — **accord de l'architecte accordé**
pour ce brief, périmètre **strictement borné** aux fichiers de test que tu crées) qui vérifie :

1. un identifiant **absent** de la base → le résolveur renvoie `null` (donc : « *session expirée* ») ;
2. un identifiant **présent** → le résolveur renvoie l'acteur ;
3. les **trois** résolveurs de `p4-client` **utilisent** le résolveur commun (invariant structurel :
   ils n'appellent plus `auth()` directement).

> La suite de tests du dépôt tourne **contre la base PostgreSQL locale** : utilise la base de
> développement habituelle, et **nettoie** ce que tu crées.

---

## 3. Contrôles (rapporte les sorties réelles)

```
npx tsc --noEmit          # 0 erreur
npm run lint              # 0 avertissement
npm run build             # exit 0
npm run quality:all       # exit 0 — les 8 garde-fous à 0
npm test                  # verts / 0 échec (ta preuve s'ajoute)
```

---

## 4. Rapport (les **4** parties, `AGENTS.md` § 4)

1. **Tableau de traçabilité** : `fichier:ligne` → défaut → correctif → exigence concernée
   (`FCT-101`, `FCT-102`, `FCT-113`, `FCT-116`, `SEC-05`, `NFR-04`).
2. **Commandes exécutées et résultats réels** (les 5 ci-dessus) + mesure du coût + preuve.
3. **Écarts et points à valider**.
4. **Non fait et raison**.

**Aucun commit git** — l'architecte engage.
