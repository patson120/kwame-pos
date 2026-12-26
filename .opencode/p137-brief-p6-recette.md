# Brief `P13.7` — `p6-recette` — preuves HTTP, guides et clôture de la phase 13

> Dépôt de l'architecte (`.opencode/`). **Ne pas modifier.**
> Sous-lot `P13.7` — **clôture de la phase 13** (« Gestion des caisses — postes mobiles »).

---

## 0. Mandat

Fermer la phase 13 : la **preuve HTTP** de la gestion des caisses, les
**guides** (caissier FR/EN), la **campagne** (entrée de la nouvelle preuve) et
la **documentation de clôture**.

La **campagne complète** (`scripts/replay-proofs.sh`, 47 itérations) est
rejouée **par l'architecte** — ta mission est de la **rendre rejouable** avec
la nouvelle preuve.

---

## 1. Preuve HTTP — `src/lib/__tests__/p137-register-http-proof.test.ts` (**nouveau**)

Modèle : `src/lib/__tests__/p35-http-proof.test.ts` (même squelette : `dotenv`,
`prisma`, `readActionId`, `enabled` sur variable d'environnement,
`BASE_URL`, **opt-in**).

- **Variable d'activation** : `P137_HTTP_PROOF=1` (base : `P137_HTTP_BASE`,
  défaut `http://127.0.0.1:3000`).
- **Condition** : le test est **ignoré** si la variable n'est pas positionnée.

### Cas à prouver (tous **réels**, sur l'application servie)

| # | Cas | Attendu |
| :--- | :--- | :--- |
| (a) | `ADMIN` (porteur de `cashRegisters`) → `GET /admin/registers` | **200** ; la console rend le nom de la caisse, le badge d'état et le **CA encaissé** |
| (b) | `MANAGER` **sans** `cashRegisters` → `GET /admin/registers` | **403** (la permission dédiée ferme la route) |
| (c) | appel **direct** d'une Server Action de caisse sans la permission | refus `{"ok":false,"code":"forbidden"}` et **aucune** caisse créée (compté) |
| (d) | création avec un nom **déjà pris** | refus `register-name-taken` ; **aucune** caisse créée, **aucune** trace |
| (e) | **tiroir ouvert par un autre caissier** : un caissier **sans** shift, sur une caisse dont le shift a été ouvert par **un autre** caissier → `GET /pos/shift?register=<id>` | le panneau de **clôture à l'aveugle** est **proposé** (et **non** un refus), avec la mention « *Tiroir en attente de clôture* » — c'est la **capacité opérationnelle** rétablie en `P13.4` |
| (f) | **second shift** du même caissier sur une autre caisse active | refus `cashier-shift-already-open` (garde-fou **serveur**, règle « un caissier = un shift ouvert ») |

### Exigences de la preuve
- **Nettoyage** : toute donnée créée par la preuve est supprimée en fin de
  test ; l'état du seed est **restauré** (le runner de campagne réinitialise
  la base avant/après — mais la preuve doit **elle-même** laisser la base
  propre).
- **Discrimination** : chaque cas doit échouer si le comportement Regression
  (p. ex. cas (b) : le `MANAGER` ne doit **pas** voir la console ; cas (c) :
  l'action ne doit **pas** créer de caisse).
- Aucune assertion affaiblie ; aucun `TODO`.

---

## 2. Campagne — `scripts/replay-proofs.sh`

- Ajoute l'entrée `P137_HTTP_PROOF|$P/p137-register-http-proof.test.ts|` dans
  la liste des preuves (même format que les autres).
- Mets à jour le **commentaire d'en-tête** : le nombre de preuves opt-in
  (**41 → 42**) et le nombre d'itérations (**46 → 47**).
- Le runner **ne fige** pas le nombre d'itérations (`TOTAL` est calculé) : ne
  touche à rien d'autre (notamment `EXPECTED_DB_CHECKS=138`, déjà à jour).

---

## 3. Guides

### 3.1 `docs/GUIDE_CAISSIER_FR.md` + `docs/GUIDE_CAISSIER_EN.md`

Nouvelle section, **parité stricte FR/EN** (le garde-fou `quality:docs`
compare les **titres** des deux guides — même nombre, même ordre) :

- au **choix de la caisse** (poste de travail) à l'ouverture ;
- la **caisse courante** affichée en permanence dans l'en-tête ;
- **un seul shift ouvert** à la fois : pour changer de caisse, on **clôture**
  le shift courant, puis on en ouvre un autre ;
- une caisse **désactivée** ne peut pas être ouverte (message explicite) ;
- le dernier choix est **mémorisé** comme commodité — il ne contraint rien.

### 3.2 `docs/GUIDE_ADMIN.md`

Vérifie que le § 12 (« Gérer les caisses ») est **complet et exact** au
regard du code livré (états, consolidation, permission, désactivation) et
complète-le si besoin.

---

## 4. Documentation de clôture de la phase 13

- `docs/RECETTE.md` : **bilan daté de la phase 13** (les **7** sous-lots, ce
  qui a été livré, ce qui a été **corrigé** en cours de route, les **3**
  écarts structurels — le défaut latent du « premier shift de la boutique »,
  la régression opérationnelle de la clôture à l'aveugle, l'angle mort du
  garde-fou de couverture) et l'état des réserves.
- `docs/SIGNOFF.md` : § 3.x (sous-lot `P13.7`) + § 4 (re-mesure de la phase
  13). **Bloc de signature § 7 laissé INTACT** (aucune case cochée).
- `docs/COUVERTURE.md` : **cite la nouvelle preuve** `p137-register-http-proof.test.ts`
  dans les lignes `FCT-206` → `FCT-210` (le fichier doit **exister**).
- `docs/QUALITE.md` (Révision), `docs/PERFORMANCE.md`, `README.md` : compteurs
  d'**état courant** recalés (preuves citées **204 → 205+**, commandes citées,
  etc.). Les **re-mesures datées** des phases antérieures sont **conservées**.
- `docs/DURCISSEMENT.md` : **rien** à changer (les 4 actions `REGISTER_*` sont
  déjà inventoriées) — **vérifie** seulement.

---

## 5. Contraintes

- Ne modifie **aucun** fichier `src/**` **de production** : la preuve est un
  **nouveau** fichier de test (`src/lib/__tests__/p137-register-http-proof.test.ts`),
  rien d'autre. Ni `prisma/**`, ni `locales/**`, ni `CAHIER_DES_CHARGES.md`,
  ni `CRITERES_ACCEPTATION.md`, ni `MASTER_PROMPT.md`, ni `TEMPLATE_RECU.md`,
  ni `AGENTS.md`, ni `PLAN.md`, ni `SUIVI.md`.
- Aucun commit git. Zéro TODO/FIXME/placeholder.
- **0** `AC` coché, **0** exigence supprimée ou modifiée.

## 6. Contrôles (rapporte les sorties réelles)

```
npm run quality:docs        # 0 anomalie (D4 : parité des titres des 2 guides)
npm run quality:coverage    # 0 anomalie
npm run quality:todos       # 0 occurrence
npm run db:verify           # 138/138
P137_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p137-register-http-proof.test.ts   # tous verts
                            # (serveur de production lancé : `npm run start`,
                            #  ou via `scripts/replay-preuves-http.sh`)
```

## 7. Rapport (les **4** parties, `AGENTS.md` § 4)

1. Traçabilité `ID exigence` → `fichier:ligne` → ce qui est prouvé.
2. Commandes exécutées et résultats réels (+ les **6** cas de la preuve HTTP,
   verdicts un par un).
3. Écarts et points à valider (notamment : la campagne **47** itérations
   reste à rejouer **par l'architecte**).
4. Non fait et raison.
