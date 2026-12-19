# Sous-lot `P9.4` — étape : migration `params`/`searchParams` asynchrones (p4-client)

## 0. Rappel du contexte (mesuré)

La pile est montée (`P9.3` ✅) : **`next@16.4.6`** + **React 19.3.1**. En `next@16`,
`params` et `searchParams` des pages sont des **Promesses** : un accès **synchrone**
(`searchParams["pay"]`) renvoie `undefined` **sans lever d'erreur** — les filtres d'URL
deviennent **silencieusement inopérants**. C'est un défaut **invisible** : il ne se voit
qu'en recette.

Règle normative du CDC `v2.30` § 4.2, **Règle 1** : « l'accès aux données de requête
(`params`, `searchParams`) est **asynchrone** … la compatibilité synchrone de la version 15
est **retirée** : l'accès synchrone est un **défaut de compilation**, jamais un comportement
toléré. »

**État courant** (après l'étape 1 du sous-lot `P9.4`, déjà faite) : `tsc` → **1** seule
erreur (`src/components/pos/cart-line-item.tsx:269`, React 19, hors de ce lot) ·
`lint` → **31** erreurs (dont **28** dépréciations React 19) · `npm test` → **1 423** verts /
**0** échec.

## 1. Ce que tu dois faire

## 1. Périmètre strict — dépôt `p4-client` (`src/app/(admin)/**`)

| Fichier | Type de prop | Usages à corriger |
| :--- | :--- | :--- |
| `src/app/(admin)/admin/audit/page.tsx` | `:56` (`searchParams`) | `:68`, `:83` (`parseAuditQuery`) |
| `src/app/(admin)/customers/page.tsx` | `:76` | `:88`, `:110` (`parseCustomersQuery`) |
| `src/app/(admin)/customers/[id]/page.tsx` | `:62` (**`params`**), `:67` (**`searchParams`**) | `:79`, `:80`, `:86` (`params.id`), `:95` |
| `src/app/(admin)/debts/page.tsx` | `:77` | `:88`, `:116` (`parseCustomersQuery`) |

**Rien d'autre.** Les autres fichiers du dépôt `p4-client` (`src/server/customers/**`,
`src/server/analytics/**`, `src/app/api/admin/**`, `src/components/analytics/**`) **ne sont
pas** concernés par la couche requête : **n'y touche pas**. Si tu y constates un besoin,
**signale-le** dans ton rapport au lieu de modifier.

**Le geste, en toute lettres** (exemple générique) :

```tsx
// AVANT (React 18 / next 14) — accès synchrone
export default async function MaPage({ searchParams }: MaPageProps) {
  const state = parseQuery(searchParams);
  const raw = searchParams["pay"];
}

// APRÈS (next 16) — la promesse est résolue par await
export default async function MaPage({ searchParams }: MaPageProps) {
  const resolvedSearchParams = await searchParams;
  const state = parseQuery(resolvedSearchParams);
  const raw = resolvedSearchParams["pay"];
}
```

Et le **type** de la prop change : `readonly searchParams: { … }` →
`readonly searchParams: Promise<{ … }>` (idem pour `params`).

**Règles strictes** :
- **aucun** changement de **comportement** : même parsing, mêmes clés, mêmes valeurs, mêmes
  messages d'erreur, mêmes liens ;
- **aucune** refonte, **aucun** « improvement », **aucun** commentaire ajouté qui ne serve
  pas la migration ;
- le nom de la variable résolue est **libre** (`resolvedSearchParams`, `query`, …) mais
  **cohérent** dans tout le fichier ;
- si une page n'utilise `params`/`searchParams` **que** pour un `redirect`, l'`await` reste
  obligatoire (la lecture doit être résolue avant usage).

## 2. Ce que tu ne fais pas

- Tu ne modifies **aucun** fichier hors de la liste du § 1 (dépôt strict).
- Tu ne touches **pas** aux dépréciations React 19 (`forwardRef`, `ElementRef`) — **`P9.5`**.
- Tu ne modifies **pas** `package.json` / `package-lock.json`, ni `next.config.mjs`, ni
  `tsconfig.json`, ni aucun fichier contractuel (`CAHIER_DES_CHARGES.md`,
  `CRITERES_ACCEPTATION.md`, `MASTER_PROMPT.md`, `AGENTS.md`, `PLAN.md`, `SUIVI.md`,
  `TEMPLATE_RECU.md`).
- Tu ne committes pas, tu ne pousses pas.
- ⚠️ **Tu ne lances PAS `next build`** : l'architecte le lance (les étapes 2 → 4 sont
  **parallèles** et deux builds simultanés concorderaient sur `.next`). Tu peux lancer
  `npx next build --webpack` **seulement** si l'architecte te le demande ensuite.

## 3. Contrôles à exécuter (rapportés **chiffrés**)

| Commande | Attendu |
| :--- | :--- |
| `npx tsc --noEmit` | **0** erreur **hors** celles hors de ton dépôt (cf. § 1) |
| `npm run lint` | **0** nouvelle erreur ; pas de régression |
| `npm test` | **1 423** verts / **0** échec |

Base PostgreSQL locale si nécessaire : `scripts/db.sh start` (`DATABASE_URL` dans `.env`).

## 4. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : chaque page → `fichier:ligne` → « avant » / « après » ;
2. **Commandes et résultats chiffrés** (§ 3) ;
3. **Écarts et points à valider** : tout ce que tu as trouvé et qui n'est pas dans le périmètre ;
4. **Non fait** : ce qui reste et pourquoi.
