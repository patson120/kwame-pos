# Sous-lot `P9.5` — **complément 2** : format de payload des Server Actions sous React 19 (`p1-socle`)

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Le fait (mesuré par le complément 1)

Le complément 1 a aligné **21** fichiers de preuve sur le lecteur d'identifiant d'action
partagé et **rejoué 19 preuves** contre le serveur de production :

| Preuves | Résultat |
| :--- | :--- |
| **10** (`P21` `P22` `P23` `P24` `P41` `P42A` `P43` `P44` `P71` `P75`) | **entièrement vertes** |
| **9** (`P33` `P34` `P34B` `P35` `P36` `P37` `P38A` `P84` `P72`*) | ** rouges** |

\* `P72` était **déjà** sur le lecteur partagé avant le complément 1 : elle échoue **de la
même manière** → le défaut **n'est pas** le lecteur d'identifiant.

**Symptôme uniforme** des 9 : l'action est **bien trouvée et invoquée**, mais le **payload de
réponse** n'est pas décodé → `expected undefined to be true/false`, `expected null not to be null`.

**Cause** : le **format de payload (flight) des Server Actions** a changé sous
`next@16.4.6` / React 19. Les preuves décodent la réponse par une **regex locale** du type :

```ts
const match = /\d+:(\{.*\})/.exec(payload);   // ex. p33-http-proof.test.ts:291-300
```

➜ ta mission : **établir le format réel** sous React 19, puis **aligner** le décodage.

## 2. Ce que tu dois faire

1. **Reproduis** : démarre le serveur de production (`npm run build` puis `npm run start` sur un
   port libre — tu es le seul agent autorisé à builder dans cette fenêtre) et rejoue **une**
   preuve rouge (`P33_HTTP_PROOF=1`) en **capturant le payload brut** de la réponse d'action.
2. **Établis le format réel** : cite la **source** (React 19 embarqué : `node_modules/react-server-dom-webpack/**`
   ou `node_modules/next/dist/compiled/react-server-dom-webpack/**` — **chemin:ligne**) et
   **explique** la structure des lignes du payload (`0:` `1:` `2:` …, clés `a`/`f`/`b`, ligne de
   résultat, préfixe `$`, etc.).
3. **Compare** avec le décodage attendu par les preuves (ligne « résultat de l'action » du
   format React 18) → **explique** précisément ce qui diffère.
4. **Aligne le décodage** :
   - **de préférence**, crée **un helper partagé** dans `src/lib/__tests__/**` (ex.
     `action-payload-reader.ts`) qui décode le résultat d'action sous React 19, et fais-le
     **utiliser** par les **9** fichiers concernés — **uniformité** (une seule source de vérité) ;
   - si tu modifies les helpers **locaux** de chaque fichier, le code doit être **identique**
     d'un fichier à l'autre ;
   - ⚠️ **aucune assertion** ne doit être affaiblie, déplacée ni supprimée : tu changes le
     **décodage**, pas ce qui est **vérifié**. Un contrôle mécanique : `git diff -U0` ne doit
     montrer **aucune** ligne `expect(` modifiée.
5. **Rejoue les 9 preuves** (`P33` `P34` `P34B` `P35` `P36` `P37` `P38A` `P84` `P72`) contre le
   serveur de prod et **rapporte le résultat chiffré** de chacune.
6. **Restaure la base** (`npm run db:verify` → **137/137**) en fin de lot.

## 3. Ce que tu ne fais pas

- Tu ne modifies **que** `src/lib/__tests__/**` (dépôt `p1-socle`). **Pas** `tests/**`
  (dépôt `p6-recette`), **pas** `src/**` hors `__tests__`, **pas** `scripts/**`, **pas**
  `package.json`, **ni** `next.config.mjs`, **ni** `tsconfig.json`, **ni** les fichiers
  contractuels.
- Tu ne touches **ni** aux dépréciations React 19, **ni** à la dette `forwardRef` /
  `<Context.Provider>`, **ni** au code **applicatif** (les Server Actions themselves sont
  correctes : c'est leur **décodage côté preuve** qui est àjour).
- Tu ne modifies **aucune** assertion. Tu ne committes pas.

## 4. Contrôles (rapportés **chiffrés**)

`npx tsc --noEmit` (**0**) · `npm run lint` (**0**) · `npm test` (**1 423** verts / **0** échec) ·
`npm run quality:all` (**exit 0**) · `npm run db:verify` (**137/137**) · **les 9 preuves rejouées**
avec leur résultat chiffré · **le payload brut** capturé (extrait significatif, anonymisé).

## 5. Rapport final (4 parties, `AGENTS.md` § 4)

1. **Traçabilité** : fichier → avant → après (et le helper partagé, si tu en crées un) ;
2. **Commandes et résultats chiffrés** + **le format réel établi** (citations de source) + les
   **9 preuves rejouées** ;
3. **Écarts et points à valider** : toute preuve qui reste rouge, et **pourquoi** ;
4. **Non fait** : ce qui reste et pourquoi.
