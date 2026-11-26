# Sous-lot `P5.3` — **Indicateur réseau permanent & Mode ENEO Outage**

> Dépôt de l'architecte (`.opencode/`). Ne modifie pas ce fichier.

## 1. Identité du sous-lot

- **ID** : `P5.3` (phase 5 — Offline, PWA & synchronisation) — **dernier lot de la phase 5**
- **Intitulé** : indicateur réseau permanent 🌐/⚠️ (avec le nombre exact de ventes en attente) + Mode ENEO Outage OLED en 1 clic.
- **Agent responsable** : `p5-offline`
- **Livrables CDC** : **5.4** (indicateur réseau) · **5.5** (Mode ENEO Outage)
- **Exigences exactes** : `FCT-904` `FCT-905` `UI-09` `CTX-01` `I18N-03` `NFR-07` `NFR-05`

### Ce que le projet a DÉJÀ fait pour toi (ne le refais pas)

- **Le thème OLED existe déjà** : `src/app/globals.css` porte la classe `.dark` (jetons OLED,
  `--brand-oled: 9 9 11` = `#09090B`) et `tailwind.config.ts` est configuré en
  `darkMode: ["class"]`. **Le Mode ENEO Outage = appliquer la classe `dark` sur `<html>`.** Tu ne
  réécris **pas** le design system, tu ne recrées **pas** de thème.
- **Le compteur des ventes en attente existe déjà** : `P5.1` expose `catalog.pendingCount`
  (ventes `pending` de `pendingSales`) et `P5.2` a livré la file de synchronisation.
- **L'état réseau** est déjà observé (`src/components/offline/use-network-status.ts`).
- **Le bandeau hors-ligne existe** (`offline-network-banner.tsx`, livré par `P5.1`) : l'indicateur
  permanent est un **complément** de l'en-tête, pas un doublon du bandeau.

## 2. Décisions de l'architecte (`D1` → `D14`) — **impératives**

**D1 — L'indicateur est PERMANENT, dans l'en-tête du shell.** Il est visible sur **tous** les écrans
(la barre d'en-tête de `src/components/shell/app-shell.tsx`, à côté du sélecteur de langue et du
bouton « Changer de caissier »). « Permanent » = présent en permanence, **pas** seulement quand un
problème survient.

**D2 — Deux états, et l'information est EXACTE.**
- 🌐 **« En ligne »** — état nominal, rendu **discret**.
- ⚠️ **« Hors-ligne — N ventes en attente »** — `N` = nombre **exact** des ventes locales `pending`
  (jamais un « N » approximatif, jamais un pluriel faux).

Si `N = 0`, l'indicateur affiche **« En ligne »** — jamais « En ligne — 0 ventes en attente ».

**D3 — L'indicateur est un composant CLIENT et ne déclenche AUCUNE requête.** L'état réseau est une
donnée du navigateur ; le compteur des ventes en attente vient de la **base locale** (Dexie). Le
composant **lit** la base locale, il n'**écrit** rien, ne **fetch** rien, ne cause **aucune** écriture
serveur.

**D4 — Le Mode ENEO Outage = la classe `dark` sur `<html>`.** Le thème OLED existe déjà
(`globals.css`, `tailwind.config.ts`). Le mode est donc une **bascule de classe** : rien à créer, rien
à réécrire. `FCT-905` exige « bascule **1 clic** vers thème OLED noir `#09090B` ».

**D5 — Le 1 clic est un 1 clic.** Un **bouton unique** dans l'en-tête (📴 hors-ligne / ☀️ en ligne)
qui bascule. **Pas** de menu, **pas** de confirmation, **pas** de réglage en plusieurs étapes, **pas**
de « long-press ». La cible est **≥ 48 px** et le bouton a un `aria-label` **et** `aria-pressed`.

**D6 — La préparation est PERSISTÉE et appliquée AVANT l'hydratation.** Le choix est conservé
(`localStorage`, clé **versionnée**) et **restauré au démarrage** par un **script inline** dans le
layout racine (`src/app/layout.tsx`), **avant** l'hydratation. Sans cela, l'écran **flashe** en thème
clair à chaque rechargement — exactement ce qu'on ne veut pas en coupure ENEO (le noir OLED est
précisément ce qui **économise la batterie** sur un écran OLED, `CTX-01`). Le script inline doit
être **minimal** et **robuste** (une erreur de lecture du `localStorage` ne doit pas empêcher
l'application de démarrer).

**D7 — Le mode ENEO est accessible sur TOUS les écrans.** Il est dans l'en-tête, donc partout.

**D8 — Le mode ENEO ne change RIEN à la logique.** C'est une **présentation** : stock, caisse, prix,
règles de gestion, permissions, écritures — **inchangés**. Le mode est **par poste** (il suit le
téléphone), pas par compte.

**D9 — Lisibilité OLED vérifiée.** `UI-09` exige que le shell soit en **jetons sémantiques** (déjà le
cas). Tu **vérifies** — et tu le **prouves par un test** — que les écrans clés restent lisibles en
thème OLED : **contrastes AA**, aucun texte qui disparaît, aucune information portée par la seule
couleur. Si une correction de jeton est nécessaire, elle est **dans `globals.css` / `tailwind.config.ts`**
(dépôt `p1-socle`) → **accord architecte** pour ces deux fichiers, et **rien d'autre**.

**D10 — L'indicateur d'état et le bouton de thème sont DISTINCTS.** L'un est un **état**, l'autre une
**action**. Ils ne doivent pas pouvoir être confondus (ni visuellement, ni pour un lecteur d'écran).

**D11 — i18n.** Namespace `offline` **étendu** (libellés de l'indicateur et du mode ENEO), FR/EN
**strictement** parallèles. Aucun texte utilisateur en dur (règle ESLint
`kwame/no-untranslated-user-text`).

**D12 — Accessibilité.** `aria-label` + `aria-pressed` sur le bouton ; l'information est lisible
**sans la couleur** (l'icône **et** le libellé portent le sens) ; cibles **≥ 48 px** (`NFR-07`).

**D13 — Zéro écriture, zéro requête.** Ce lot est **purement présentationnel** : ni base, ni réseau,
ni audit.

**D14 — Aucun changement de schéma, aucune dépendance npm.** `package.json` **inchangé**.

## 3. Tests attendus

- **domaine** (`src/lib/__tests__/p53-domain.test.ts`) : libellé de l'indicateur selon l'état réseau
  **et** le nombre de ventes en attente (0, 1, 7, pluriel FR/EN) · clé de persistance **versionnée** ·
  calcul de l'état du thème (OLED ↔ normal) · **garde-fou** : un `localStorage` illisible ne lève pas.
- **service** (`src/lib/__tests__/p53-service.test.ts`) : le composant rend les **deux** états
  (🌐 « En ligne » / ⚠️ « Hors-ligne — N ventes en attente ») · le bouton porte `aria-pressed` et
  change d'état au clic · **0** écriture et **0** requête pendant le rendu.
- **preuve HTTP opt-in** `P53_HTTP_PROOF=1` :
  (a) l'en-tête rendu contient l'**indicateur** et le **bouton** ENEO ;
  (b) le **script inline** de préparation est présent dans le HTML et applique la classe `dark` quand
  le mode OLED est persisté ;
  (c) le mode ENEO est **présent** sur un **autre** écran que `/pos` (il est permanent) ;
  (d) **0** écriture et **0** audit produits par la consultation.
- **non-régression** : `P51` (10/10) · `P52` (6/6) · `P44` (6/6) · `P43` (7/7) · `P38B` (5/5) ·
  `P33` (14/14) · reçu de vente **783 octets**.

## 4. Dépendances livrées

`P5.1` (bandeau hors-ligne, `use-network-status`, `catalog.pendingCount`) · `P5.2` (file de
synchronisation, états `pending`/`sent`/`partial`/`conflict`) · `P1.5` (shell, en-tête, thème OLED
existant) · `P1.1` (design system claymorphic + thème OLED).

## 5. Périmètre

**Écriture autorisée** : `src/lib/offline/**` · `src/components/offline/**` ·
`src/server/offline/**` · `src/lib/__tests__/p53-*.test.ts` · `locales/fr.json` et `locales/en.json`
(namespace **`offline`** uniquement).

**Dépôts partagés ACCORDÉS** (liste stricte) : `src/components/shell/app-shell.tsx` (montage dans
l'en-tête) · `src/app/layout.tsx` (script inline de préparation du thème) ·
`src/app/globals.css` et `tailwind.config.ts` (**uniquement** si une correction de jeton OLED est
**indispensable** — sinon, n'y touche pas).

**Interdit** : `prisma/**` · `scripts/**` · `src/app/sw.ts` et `src/app/serwist*` ·
`src/server/{cash,sales,stock}/**` · `src/app/(pos)/**` · `src/components/pos/**` ·
`src/lib/pos-*.ts` · `src/middleware.ts` · `src/server/auth/**` · `package.json` ·
documents contractuels · `PLAN.md` · `SUIVI.md` · `AGENTS.md` · `vitest.config.ts`.

Si tu dois **modifier** un autre fichier : **tu t'arrêtes et tu le signales** (rapport §3).

## 6. Contrôles à exécuter (et à rapporter chiffrés)

`npx tsc --noEmit` · `npm run lint` · `npm run build` · `npx prisma validate` · `npm test` ·
`npm run quality:todos` (**0 occurrence**) · `npm run db:verify` (**137/137**) · parité i18n ·
format **canonique** des deux catalogues · preuve `P53` (opt-in) · non-régression (liste du §3).

> **Protocole** : après `npm run build`, **redémarrer le serveur** (`.opencode/serve.sh`). Après
> **tout** `npm run db:reset`, **redémarrer le serveur**. Les preuves se rejouent **une par une**, et
> `db:verify` est relancé **après chacune**.

## 7. Rapport (4 parties)

1. **Traçabilité** : `FCT-904` `FCT-905` `UI-09` `CTX-01` `I18N-03` `NFR-07` `NFR-05` →
   `fichier:ligne` → implémentation, + conformité `D1`→`D14` point par point.
2. **Commandes exécutées et résultats chiffrés** — dont la **vérification chiffrée des contrastes en
   thème OLED** (ratio de contraste mesuré pour les écrans clés) et la **preuve que le 1 clic est
   tenu**.
3. **Écarts et points à valider** restants (ou « aucun »).
4. **Non fait** : ce qui reste et la raison.

Ne valide pas le sous-lot, ne committe pas, ne modifie pas `PLAN.md` / `SUIVI.md`.
