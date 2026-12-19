# Sous-lot `P9.5` — **complément 3** : runner de campagne + commentaire périmé (`p6-recette`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Deux faits (mesurés par le complément 1)

### 1.1 Le runner de campagne ne propage pas le port

`scripts/replay-proofs.sh` dérive le port du serveur depuis `BASE_URL`, mais **chaque preuve
lit sa propre variable** `P<NN>_HTTP_BASE` (défaut `3000`). Sur un port **≠ 3000**, **toutes**
les preuves échouent en `ECONNREFUSED` — mesuré : **4 preuves rouges / 0 verte** sur le port
**3100**, puis **100 % vertes** sur **3000**.

➜ Le runner doit **propager** `BASE_URL` vers les variables `P*_HTTP_BASE` (ou **exporter** le
port de manière que les preuves l'obtiennent), **sans casser** l'usage courant
(`P<NN>_HTTP_BASE` explicite doit rester prioritaire).

### 1.2 Un commentaire périmé

`vitest.config.ts:36-37` affirme encore : « *Le `tsconfig.json` du projet déclare
`"jsx": "preserve"`* » — c'est **faux** depuis `P9.4` (`tsconfig.json:23` → `"jsx": "react-jsx"`,
obligé par Next 16). Le **comportement** reste correct (`vitest.config.ts` impose
`oxc.jsx.runtime: "automatic"`), mais la **justification** est périmée.

## 2. Ce que tu dois faire

1. `scripts/replay-proofs.sh` : **propager** `BASE_URL` (ou son port) vers les variables
   `P*_HTTP_BASE` utilisées par les preuves — **sans** casser la priorité de la variable
   explicite ; **documenter** le comportement dans l'en-tête du script.
2. **Prouver** la correction : rejouer **au moins 2 preuves** sur un port **≠ 3000** (par
   exemple **3111**) et montrer qu'elles passent, là où elles échouaient en `ECONNREFUSED`.
3. `vitest.config.ts` : **recale** le commentaire `:36-37` sur la reality (`"jsx": "react-jsx"`),
   **sans** modifier le comportement du runner.

## 3. Ce que tu ne fais pas

- Tu ne modifies **que** `scripts/replay-proofs.sh` et `vitest.config.ts`. **Pas** `src/**`,
  **pas** `tests/**` (hors le fichier déjà aligné par toi), **pas** `package.json` (le script
  `build` reste `next build` → le drapeau `--webpack` est l'objet de `P9.6`), **pas**
  `next.config.mjs`, **pas** `tsconfig.json`, **pas** les fichiers contractuels.
- Tu ne touches **ni** aux dépréciations React 19, **ni** à la dette `forwardRef` /
  `<Context.Provider>`, **ni** aux assertions des preuves.
- Tu ne committes pas, tu ne pousses pas.
- Tu peux lancer `npm run build` / `npm run start` pour tes preuves (les autres étapes sont
  terminées).

## 4. Contrôles (rapportés **chiffrés**)

`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm test` (**1 423** verts / **0** échec) ·
`npm run quality:all` (**exit 0**) · `npm run db:verify` (**137/137**) · **≥ 2 preuves rejouées
sur un port ≠ 3000**, avec leur résultat chiffré.

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : fichier → avant → après ;
2. **Commandes et résultats chiffrés** + les preuves rejouées (port, résultat) ;
3. **Écarts et points à valider** ;
4. **Non fait** : ce qui reste et pourquoi.
