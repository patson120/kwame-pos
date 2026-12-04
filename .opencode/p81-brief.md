# Sous-lot `P8.1` — **Protocole de recette terrain** & dossier de sign-off prêt à signer

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.
> **1ᵉʳ lot de la phase 8** (« Fiabilisation & closure »), ouverte le 03/12/2026.

## 1. Identité du sous-lot

- **ID** : `P8.1` — **1ᵉʳ lot de la phase 8**
- **Intitulé** : les **2** réserves de recette terrain sont **exécutables** par un tiers, sur un poste réel, et le dossier de sign-off est **remis prêt à signer**
- **Agent responsable** : `p6-recette` (dépôt `docs/**`, `scripts/**`, `tests/**`)
- **Réserves traitées** : `AC-01` (geste humain d'une vente complète < 30 s) · `AC-13` (PWA installée sur Android + Mode ENEO Outage)
- **Exigences concernées** : `AC-01` `AC-13` `FCT-901` `FCT-905` `NFR-01` `UI-09` `CTX-01`
- **Amendement CDC** : **aucun** — ce sous-lot ne modifie ni le CDC, ni `CRITERES_ACCEPTATION.md`, ni aucun code de production.

## 2. Le problème, en termes de boutique

Le projet est **entièrement livré** : **43/43** sous-lots, **gate P7** clôturée. Ce qui manque n'est
**pas** du code — c'est de la **décision humaine**, et cette décision est aujourd'hui **difficile à
prendre** :

- **`AC-01`** (« vente complète en moins de 30 secondes ») est en **réserve** parce que le **geste
  humain** (scan physique, saisie, terminal MoMo, impression du reçu) **n'est pas mesurable par une
  machine**. Le budget machine est établi (cycle serveur **180–225 ms** de médiane) ; il reste à
  **chronométrer la partie humaine**, sur un poste réel, avec de vrais produits et de vraies mains.
- **`AC-13`** (« PWA installée sur Android + mode ENEO Outage ») est en **réserve** pour la **même
  raison** : l'installation et le **lancement hors-ligne** sont des comportements **du navigateur**,
  observables **uniquement** sur un poste Android réel.
- Les deux réserves sont **nommées**, **expliquées** et **justifiées** dans `CRITERES_ACCEPTATION.md`
  et `docs/SIGNOFF.md` — mais le dossier **ne contient pas de grille que le gérant puisse exécuter**.
  Il contient des **critères** (« scanner un code-barres… »), pas un **protocole** (avec les
  préalables, les captures attendues, la section de saisie, la marche à suivre quand ça rate).

**Ce que tu livres** : un **protocole de recette terrain** réellement exécutable par une personne
qui **n'a pas participé au développement**, et un **dossier de sign-off** dont il ne manque plus que
les **trois signatures**.

## 3. Ce que tu dois livrer

### 3.1 Le protocole de recette terrain — `docs/RECETTE_TERRAIN.md` (**créé**)

Un document **autonome**, en français, **imprimable**, qui s'adresse au **gérant de la boutique**
(et non au développeur). Il doit permettre à un tiers de **produire la preuve** des deux réserves
sans aucune compétence technique. Structure attendue :

| Section | Contenu |
| :--- | :--- |
| **§ 1 — Ce que ce document mesure** | les **2** réserves, en une phrase chacune ; le fait qu'elles **ne peuvent pas** être mesurées par une machine, et la raison |
| **§ 2 — Prérequis** : ce qu'il faut **avant** de commencer | poste Android **réel** (modèle, version), navigateur **à jour**, **câble USB** ou **même Wi-Fi** que le POS, **caisse ouverte** avec un **fond de caisse** connu, **au moins 3 produits** en stock (dont un **code-barres** scannable), **un article en gros** (pour l'alternative `RG-008`), un **numéro de téléphone MoMo** de test + une **référence de transaction** de test, l'**imprimante** de ticket branchée, le **mot de passe** de la session `MANAGER` et le **PIN** `ADMIN` |
| **§ 3 — Recette `AC-01`** : chronométrage de la vente complète | **pas-à-pas numéroté**, avec **l'heure de départ et l'heure d'arrivée** à consigner à **chaque** étape (le document fournit une **grille de chronométrage** : 6 lignes, l'une par geste) ; la **démarche à tenir** : scan → ajout d'un 2ᵉ article + ajustement de quantité → encaissement **Split Payment** (une part **Cash**, une part **MTN MoMo** avec référence) → impression du **reçu** ; **critère de réussite** : total **< 30 s**, **écart toléré** et sa justification ; **3 répétitions** demandées (le geste varie : on retient la **médiane**) ; **ce qu'il faut noter** en cas d'échec (où le temps s'est perdu, quelle étape a été hésitante) |
| **§ 4 — Recette `AC-13`** : PWA + hors-ligne + ENEO | **pas-à-pas numéroté** : (a) **installation** — ouvrir l'URL sur l'Android, menu → « Ajouter à l'écran d'accueil » ; **capture attendue** : icône + splash · (b) **lancement hors-ligne** — **couper le réseau** (mode avion ou Wi-Fi coupé), **relancer** l'application **depuis l'icône** (pas depuis le navigateur), vérifier catalogue + panier + **vente** + synchronisation au retour réseau ; (c) **Mode ENEO Outage** — **1 clic** depuis l'écran principal, vérifier le thème **OLED noir** · **démarche de contournement** si l'installation est refusée par le navigateur (documenter le navigateur exact et son message) |
| **§ 5 — Grille de saisie** | un **tableau prêt à remplir** : `Date` · `Poste` · `Opérateur` · `Résultat AC-01` (durée en s) · `Résultat AC-13` (installé ? hors-ligne ? ENEO ?) · `Observations` · **3 lignes minimum** ; la grille est **réutilisable telle quelle** par le gérant |
| **§ 6 — Que faire si un point échoue** | la **démarche de diagnostic** : ce qu'il faut relever (capture d'écran, message exact, version du navigateur, version de l'OS), et **où** le consigner (`docs/RECETTE.md` § 4, nouvelle réserve nommée) — le geste **n'est jamais** de corriger en boutique |
| **§ 7 — Ce que ce protocole ne peut pas décider** | les limites **honnêtes** : le geste humain varie selon l'opérateur et l'affluence ; la mesure ne vaut que pour le poste et l'opérateur testés ; `AC-01` et `AC-13` **restent en réserve** tant que le protocole n'a **pas** été exécuté et **renseigné** — le document **ne les valide pas** |

**Exigences de forme** : français, ton **opérationnel**, **zéro** jargon de framework, **zéro**
`TODO`/placeholder, **zéro** promesse de résultat, **aucune** affirmation qui n'ait pas été **mesurée**
ou **vérifiée** dans le dépôt (les prerequisites, par exemple, se vérifient : les produits du seed,
les Routes, l'existence de l'impression de ticket, le Mode ENEO **1 clic** — déjà prouvé en `P5.3`).

### 3.2 Le dossier de sign-off — `docs/SIGNOFF.md` (**complété**, **jamais** coché)

- **Re-mesure** des compteurs **périmés** (§ 3.3, § 4, § 5.1, § 5.2, § 6) et **mise à jour** de
  ce qui a bougé depuis `P7.5`.
- **Ajouter** un **§ 3.5** (ou l'équivalent non numéroté) : « **réserves de terrain — protocole de
  recette** », qui renvoie **explicitement** à `docs/RECETTE_TERRAIN.md` et précise que les deux
  réserves **ne sont levées que par l'exécution et le renseignement de ce protocole**.
- **Ne modifie PAS** le **bloc de signature** (§ 7) : ni les cases, ni les noms de rôle, ni le
  récapitulatif. Tu **prépares** le dossier ; l'humain **coche**.
- **Ne modifie AUCUN** verdict d'`AC-xx` ni d'exigence : le décompte reste **16 `AC` → 14 ✅ / 2 ⚠️ /
  0 ❌** et **133 exigences → 128 ✅ / 5 ⚠️ / 0 ❌**. Tu peux en revanche **signaler** qu'un
  protocole exécuté et renseigné **modifiera** `AC-01`/`AC-13` — tu ne le fais pas.

### 3.3 Le journal de recette — `docs/RECETTE.md`

- Ajouter une **section** (§ 4.7) décrivant le **sous-lot `P8.1`** dans le style des sections
  **4.1 → 4.6** : fait métier, livraison, ce qui reste à faire (**l'exécution terrain**), et le lien
  vers `docs/RECETTE_TERRAIN.md`.
- **§ 5** (relevé du jour) : re-mesurer.

### 3.4 Le lien depuis `README.md` — **intervention de l'architecte** (tu ne l'écris pas)

`README.md` est **mon** dépôt : j'ajouterai la ligne « Recette terrain (`AC-01`, `AC-13`) » dans le
tableau des documents. **Tu n'y touches pas** — signale-le dans ton rapport.

## 4. Ce que tu ne fais pas

- Tu ne modifies **aucun** code de production, **aucun** test, **aucun** script de garde-fou.
- Tu ne modifies **aucun** fichier contractuel : `CAHIER_DES_CHARGES.md`, `CRITERES_ACCEPTATION.md`,
  `PLAN.md`, `SUIVI.md`, `AGENTS.md`, `MASTER_PROMPT.md`, `TEMPLATE_RECU.md`.
- Tu ne **coches** **aucun** `AC-xx`, tu ne **valides** **aucune** exigence, tu ne **signes** rien.
- Tu n'exécutes **pas** la recette terrain toi-même (pas de poste Android, pas de chronomètre
  humain) : tu **produis le protocole**, tu ne produis **pas** le résultat.
- Tu ne modifies **pas** `docs/QUALITE.md`, `docs/DURCISSEMENT.md`, `docs/COUVERTURE.md` (déjà à jour
  après `P7.5`) — sauf si tu y constates un **compteur périmé**, auquel cas tu le **signales** dans
  ton rapport (pas de modification hors périmètre).
- Tu ne committes pas.

## 5. Décisions de l'architecte (`D1` → `D7`) — **imprératives**

- **D1 — Tu n'écris que dans `docs/**`** : `docs/RECETTE_TERRAIN.md` (**créé**), `docs/SIGNOFF.md`,
  `docs/RECETTE.md`. Tu peux **lire** tout le dépôt (code, CDC, `CRITERES_ACCEPTATION.md`, `docs/`).
  Tu ne modifies **aucun** autre fichier.
- **D2 — Tu n'inventes aucune mesure.** Tout chiffre écrit dans le document doit être **re-mesuré**
  par une commande que tu rejoues (routes, produits du seed, version du format de reçu, durée de la
  preuve HTTP…). Si tu **n'as pas** mesuré, tu ne l'écris pas.
- **D3 — Le protocole est destiné au **gérant**, pas au développeur** : pas de `next`, pas de
  `Server Action`, pas de `middleware`, pas de « route ». Les noms d'écran (`/pos`, `/pos/shift`) sont
  admis, pour l'orientation.
- **D4 — Tu ne promised pas** : le protocole **prépare** la preuve, il ne la constitue pas. Toute
  formulation qui laisserait croire que la réserve est levée est **interdite**.
- **D5 — Zéro placeholder, zéro `TODO`, zéro `FIXME`** (`NFR-05`, `AC-14`) — y compris dans la grille
  de saisie : les cellules à remplir sont **vides**, pas remplies d'exemples qui pourraient être
  lus comme des résultats.
- **D6 — Zéro commit, zéro push.** L'engagement est fait par l'architecte.
- **D7 — Rapport en 4 parties** (`AGENTS.md` § 4) : ① tableau de traçabilité (`fichier` → `section` →
  `§` → ce qui est écrit) · ② commandes exécutées et résultats **chiffrés** · ③ écarts et points à
  valider (gravité + propriétaire) · ④ non fait.

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:all` (les **7** garde-fous) · `npm run db:verify` (**137/137**) ·
`npm run quality:docs` (**0 anomalie** — c'est le garde-fou qui vérifie que ton document décrit bien le
code livré : routes citées, commandes, liens).

> **Protocole** : après `npm run build`, **redémarrer** le serveur (`.opencode/serve.sh`) ; après
> **tout** `npm run db:reset`, le redémarrer également. Les preuves HTTP **modifient** la base :
> `npm run db:verify` doit rester à **137/137** à la fin de ton passage.

## 7. Ce que je veux lire dans ton rapport

1. **La preuve que le protocole est exécutable** : les **préalables** que tu as **vérifiés** dans le
   dépôt (et **comment** tu les as vérifiés) — c'est ce qui distingue un protocole utilisable d'une
   liste de voids.
2. **La liste exacte** des `AC-xx` et des exigences dont le statut **pourrait** changer **une fois
   le protocole exécuté** (sans les changer).
3. **Ce que tu as refusé d'écrire** parce que tu ne l'as pas mesuré.
