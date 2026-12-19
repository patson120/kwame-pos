# Sous-lot `P9.5` — **complément** : alignement des preuves sur le lecteur d'identifiant d'action partagé (`p1-socle`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Le fait (remonté par `p6-recette`, mesuré)

Sous `next@16.4.6`, la **forme** des références de Server Action dans le build serveur a changé :

| | `next@14.2.35` | `next@16.4.6` |
| :--- | :--- | :--- |
| Marqueur dans le build | `.then(e=>e.<action>)` | **`createServerReference("<id>", …, "<action>")`** — le marqueur `.then(e=>e.<action>)` a **complètement disparu** (**0** occurrence dans `.next/server`) |
| Longueur de l'identifiant | **40** caractères hexadécimaux | **42** |
| Action **serveur seule** (jamais importée par un composant client) | visible dans le bundle client | visible **uniquement** dans `.next/server/server-reference-manifest.json` |

Or **beaucoup** de fichiers de preuve de `src/lib/__tests__/**` implémentent **en local** un
lecteur qui ne cherche que la forme `next@14` → **l'action n'est jamais trouvée** → la preuve
échoue sur « *action introuvable dans le build* » **avant** d'atteindre l'action.

**Un lecteur partagé, robuste, existe déjà** : `src/lib/__tests__/action-id-reader.ts`
(exporte `findActionIdInBundle` et `readActionId`) — il connaît les **3** formes (il a été
recalé en `P9.4` étape 1). **4** fichiers l'importent déjà :
`p41-http-proof.test.ts` · `p42a-http-proof.test.ts` · `p72-http-proof.test.ts` ·
`p75-local-surface.test.ts`.

**Preuve de la correction** (faite par `p6-recette` sur `tests/p83-action-manifest-http.test.ts`,
qui utilisait le même lecteur local) : avec le lecteur partagé → **6/6 verts** ; avec
l'ancien lecteur local → **1/6** en échec, sur un **symptôme métier** (`invalid-name` au lieu
de `duplicate-email`) — c'est-à-dire que le `FormData` arrivait **vide**.

## 2. Ce que tu dois faire

**Remplace le lecteur local par le lecteur partagé**, dans **tous** les fichiers de preuve de
`src/lib/__tests__/**` qui en portent un :

1. **Recense** tous les fichiers qui implémentent un lecteur **local** (cherche le marqueur
   `next@14` : `.then(` suivi de `=>v.` ou `=>e.`, ou une constante de forme comparable) — et
   **vérifie** chaque cas : certains fichiers peuventAlready utiliser le lecteur partagé, ou
   ne pas chercher d'action du tout ;
2. pour chacun, **supprime** le lecteur local et **importe** `readActionId` (ou
   `findActionIdInBundle`) depuis `@/lib/__tests__/action-id-reader` — en conservant **exactement**
   la **signature d'appel** attendue par le fichier (le lecteur partagé expose-t-il la même
   signature ? **vérifie**, et adapte l'appel **sans changer le comportement** de la preuve) ;
3. **ne touche à aucune assertion** : ce sont des **preuves** ; tu changes le **moyen** de
   trouver l'identifiant, pas ce qui est vérifié ;
4. **exécute** au moins **2** des preuves corrigées contre un **serveur de production** pour
   prouver que la correction est réelle (et non seulement plausible) : tu peux démarrer le
   serveur de prod (`npm run build` puis `npm run start` — **c'est le seul agent autorisé à
   lancer un build** dans cette fenêtre : les autres étapes sont terminées) et rejouer les
   preuves **opt-in** (variables d'environnement `P24_HTTP_PROOF=1`, `P43_HTTP_PROOF=1`, … ;
   regarde la convention dans les fichiers eux-mêmes et dans `scripts/replay-proofs.sh`) ;
5. **restaure la base** à la fin (`npm run db:verify` → **137/137**) : les preuves écrivent
   parfois en base.

## 3. Ce que tu ne fais pas

- Tu ne modifies **que** les fichiers de `src/lib/__tests__/**` (dépôt `p1-socle`) — **pas**
  `tests/**` (dépôt `p6-recette`), **pas** `src/**` hors `__tests__`, **pas** `scripts/**`,
  **pas** `package.json`, **pas** `next.config.mjs`, **pas** `tsconfig.json`, **pas** les
  fichiers contractuels.
- Tu ne touches **ni** aux dépréciations React 19, **ni** à la dette `forwardRef` /
  `<Context.Provider>` (déjà traités ou consignés).
- Tu ne modifies **aucune** assertion de preuve.
- Tu ne committes pas, tu ne pousses pas.

## 4. Contrôles (rapportés **chiffrés**)

| Commande | Attendu |
| :--- | :--- |
| `npx tsc --noEmit` | **0** erreur |
| `npm run lint` | **0** erreur |
| `npm test` | **1 423** verts / **0** échec |
| `npm run quality:all` | **exit 0** (8 garde-fous) |
| `npm run db:verify` | **137/137** en fin de lot |
| Preuves rejouées | **≥ 2** preuves **exécutées** contre le serveur de prod, avec leur résultat chiffré |

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : fichier → avant (lecteur local) → après (lecteur partagé) ;
2. **Commandes et résultats chiffrés** + les **preuves rejouées** (leur sortie) ;
3. **Écarts et points à valider** (notamment : preuves qui restent **inexécutables** pour une
   autre raison, s'il y en a) ;
4. **Non fait** : ce qui reste et pourquoi.
